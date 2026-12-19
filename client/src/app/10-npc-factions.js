function queueMissTileEffect(state, row, col) {
  state.pendingMissTileKeys = [
    ...(state.pendingMissTileKeys || []),
    getTileKey(row, col),
  ];
}

function queueFlareTileEffect(state, row, col) {
  state.pendingFlareTileKeys = [
    ...(state.pendingFlareTileKeys || []),
    getTileKey(row, col),
  ];
}

function consumeAircraftFlareIfNeeded(state, target, incomingDamage) {
  if (!target?.isAircraft || !target?.flareLoaded || incomingDamage <= 0 || target.hp > incomingDamage) {
    return false;
  }

  target.flareLoaded = false;
  queueFlareTileEffect(state, target.row, target.col);
  state.log.push(`Player ${target.owner} ${target.type} deployed flares and avoided destruction.`);
  return true;
}

function getBattleshipModeTargets(nextState, attacker, primaryTarget, attackMode) {
  const mode = getBattleshipResolvedAttackMode(attackMode);
  if (mode === BATTLESHIP_ATTACK_MODES.unit) {
    return [primaryTarget, primaryTarget, primaryTarget];
  }

  if (mode === BATTLESHIP_ATTACK_MODES.convoy) {
    const tileTargets = getEligibleBattleshipSplashTargets(nextState, attacker, primaryTarget.row, primaryTarget.col);
    const ordered = [primaryTarget, ...tileTargets.filter((candidate) => candidate.id !== primaryTarget.id)];
    return ordered.slice(0, 3);
  }

  const offsets = mode === BATTLESHIP_ATTACK_MODES.vertical
    ? [{ row: -1, col: 0 }, { row: 1, col: 0 }]
    : [{ row: 0, col: -1 }, { row: 0, col: 1 }];

  const targets = [primaryTarget];
  offsets.forEach((offset) => {
    const splashTarget = getRandomBattleshipSplashTarget(
      nextState,
      attacker,
      primaryTarget.row + offset.row,
      primaryTarget.col + offset.col,
    );
    if (splashTarget) {
      targets.push(splashTarget);
    }
  });
  return targets;
}

/** The weapon a unit fires at this target (its name and the projectile drawn). */
function getUnitBasicWeapon(attacker, target, state = currentGameState) {
  const targetOnLand = Boolean(state?.grid && target && state.grid[target.row]?.[target.col] === 1);
  return NavalExtras.getBasicAttackWeapon(attacker, target, { targetOnLand });
}

function getNormalAttackProjectileType(attacker, target, state = currentGameState) {
  return getUnitBasicWeapon(attacker, target, state).projectile;
}

function queueProjectileAnimation(state, projectile) {
  if (!state || !projectile) {
    return;
  }

  state.pendingProjectileAnimations = [
    ...(state.pendingProjectileAnimations || []),
    projectile,
  ];
}

function queueNormalAttackProjectiles(state, attackers, primaryAttacker, primaryTarget, requestedAttackMode) {
  if (!state || !primaryAttacker || !primaryTarget) {
    return;
  }

  if (primaryAttacker.type === 'battleship') {
    const totalBattleshipDice = getUnitAttackDice(primaryAttacker, primaryTarget, state);
    const projectileTargets = requestedAttackMode === BATTLESHIP_ATTACK_MODES.unit
      ? Array.from({ length: totalBattleshipDice }, () => primaryTarget)
      : (() => {
        const splashTargets = getBattleshipModeTargets(state, primaryAttacker, primaryTarget, requestedAttackMode);
        const extraPrimaryDice = Math.max(0, totalBattleshipDice - (currentUnitRules?.[primaryAttacker.type]?.attackDice || 0));
        return [
          ...splashTargets,
          ...Array.from({ length: extraPrimaryDice }, () => primaryTarget),
        ];
      })();

    projectileTargets.forEach((modeTarget, index) => {
      queueProjectileAnimation(state, {
        type: 'railgun',
        attackerRow: primaryAttacker.row,
        attackerCol: primaryAttacker.col,
        targetRow: modeTarget.row,
        targetCol: modeTarget.col,
        attackerOwner: primaryAttacker.owner,
        targetOwner: modeTarget.owner,
        sequenceIndex: index,
        sequenceCount: projectileTargets.length,
      });
    });
    // Ships firing alongside the battleship still show their own shots.
    attackers = (attackers || []).filter((attacker) => attacker.id !== primaryAttacker.id);
    if (attackers.length === 0) {
      return;
    }
  }

  if (primaryAttacker.type === 'stealth_bomber') {
    const bomberTargets = getStealthBomberModeTargets(state, primaryAttacker, primaryTarget);
    bomberTargets.forEach((modeTarget, index) => {
      queueProjectileAnimation(state, {
        type: 'bomb',
        attackerRow: primaryAttacker.row,
        attackerCol: primaryAttacker.col,
        targetRow: modeTarget.row,
        targetCol: modeTarget.col,
        attackerOwner: primaryAttacker.owner,
        targetOwner: modeTarget.owner,
        sequenceIndex: index,
        sequenceCount: bomberTargets.length,
      });
    });
    return;
  }

  const attackProjectiles = (attackers || []).flatMap((attacker) => {
    const type = getNormalAttackProjectileType(attacker, primaryTarget, state);
    const projectilesPerDie = NavalExtras.getProjectilesPerDie(type);
    return Array.from(
      { length: Math.max(0, getUnitAttackDice(attacker, primaryTarget, state)) * projectilesPerDie },
      () => ({ attacker, type }),
    );
  });
  attackProjectiles.forEach(({ attacker, type }, index) => {
    queueProjectileAnimation(state, {
      type,
      attackerRow: attacker.row,
      attackerCol: attacker.col,
      targetRow: primaryTarget.row,
      targetCol: primaryTarget.col,
      attackerOwner: attacker.owner,
      targetOwner: primaryTarget.owner,
      sequenceIndex: index,
      sequenceCount: attackProjectiles.length,
    });
  });
}

function canUnitCounterattackAgainst(defender, attacker, state = currentGameState) {
  const rule = currentUnitRules?.[defender.type];
  if (!rule || getCounterattackDice(defender) === 0) {
    return false;
  }

  const attackerRule = currentUnitRules?.[attacker.type];
  const attackerStealthStrippedByDrone =
    !!state &&
    !!attackerRule?.stealthAdjacentOnly &&
    hasAlliedSeaGuardianCoverageAtTile(state, defender.owner, attacker.row, attacker.col);

  // Aircraft on a cruiser's radar lose their immunity to return fire.
  const attackerOnCruiserRadar = !!state && isAircraftUnderCruiserRadar(state, defender.owner, attacker);

  if ((attackerRule?.immuneToCounterattack || attackerRule?.stealthAdjacentOnly) && !attackerStealthStrippedByDrone && !attackerOnCruiserRadar) {
    return false;
  }

  if (attacker.isAircraft && rule.counterattackVsAircraft === false) {
    return false;
  }

  // F-22: fires back only at aircraft.
  if (!attacker.isAircraft && rule.counterattackAircraftOnly) {
    return false;
  }

  return true;
}

/** Can the defender hit back? Next door on the grid, or (world map) from its own or a bordering territory. */
function isInCounterReach(attacker, defender, state = currentGameState) {
  return isOrthogonallyAdjacent(attacker, defender) ||
    Boolean(state && WorldMap.getTerritoryAttackRange(defender, attacker, state) !== null);
}

function isOrthogonallyAdjacent(unitA, unitB) {
  return Math.abs(unitA.row - unitB.row) + Math.abs(unitA.col - unitB.col) === 1;
}

function clearAdmiralConvoyBonuses(state, owner) {
  state.units.forEach((unit) => {
    if (unit.owner === owner) {
      unit.convoyAttackBonus = false;
    }
  });
}

function removeDestroyedUnits(state) {
    const destroyedUnitIds = new Set(
      state.units
        .filter((unit) => unit.hp <= 0)
        .map((unit) => unit.id),
    );
    const destroyedUnits = state.units.filter(
      (unit) =>
        unit.hp <= 0 ||
        (unit.dockedOnCarrierId && destroyedUnitIds.has(unit.dockedOnCarrierId)) ||
        (unit.type === 'flag_bridge' && unit.bridgeForUnitId && destroyedUnitIds.has(unit.bridgeForUnitId)),
    );

    if (destroyedUnits.length > 0) {
      state.pendingHitTileKeys = [
        ...(state.pendingHitTileKeys || []),
        ...destroyedUnits.map((unit) => getTileKey(unit.row, unit.col)),
      ];
    }

    destroyedUnits
      .filter((unit) => (unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded)
      .forEach((unit) => {
        state.log.push(`Player ${unit.owner}'s Admiral was lost with the ${unit.type}.`);
        unit.admiralLoaded = false;
        clearAdmiralConvoyBonuses(state, unit.owner);
      });

    destroyedUnits
      .filter((unit) => unit.type === 'flag_bridge')
      .forEach((unit) => {
        const carrier = unit.bridgeForUnitId
          ? state.units.find((candidate) => candidate.id === unit.bridgeForUnitId)
          : undefined;
        if (carrier?.admiralLoaded) {
          carrier.admiralLoaded = false;
          clearAdmiralConvoyBonuses(state, carrier.owner);
          state.log.push(`Player ${carrier.owner}'s Flag Bridge was destroyed and the Admiral was lost.`);
        }
      });

    destroyedUnits
      .filter((unit) => unit.cargo > 0)
      .forEach((unit) => {
        const existingPile = state.droppedResources.find(
          (pile) => pile.row === unit.row && pile.col === unit.col,
        );

      if (existingPile) {
        existingPile.amount += unit.cargo;
      } else {
        state.droppedResources.push({
          row: unit.row,
          col: unit.col,
          amount: unit.cargo,
        });
      }

        state.log.push(`${unit.cargo} resources dropped at (${unit.row}, ${unit.col}).`);
      });

    destroyedUnits
      .filter((unit) => unit.carryingFlagOwner)
      .forEach((unit) => {
        const droppedFlag = getFlagForOwner(state, unit.carryingFlagOwner);
        if (!droppedFlag) {
          return;
        }

        droppedFlag.row = unit.row;
        droppedFlag.col = unit.col;
        droppedFlag.carriedByUnitId = undefined;
        state.log.push(`Player ${droppedFlag.owner}'s flag was dropped at (${unit.row}, ${unit.col}).`);
        unit.carryingFlagOwner = undefined;
      });

    destroyedUnits
      .filter((unit) => unit.carryingSealTeamId)
      .forEach((unit) => {
        const droppedSeal = state.units.find((candidate) => candidate.id === unit.carryingSealTeamId);
        if (!droppedSeal) {
          return;
        }

        droppedSeal.transportedByUnitId = undefined;
        droppedSeal.row = unit.row;
        droppedSeal.col = unit.col;
        unit.carryingSealTeamId = undefined;
        state.log.push(`Player ${unit.owner}'s SEAL Team was dropped at (${unit.row}, ${unit.col}).`);
      });

    state.units
      .filter((unit) => unit.transportedByUnitId && destroyedUnitIds.has(unit.transportedByUnitId))
      .forEach((unit) => {
        unit.transportedByUnitId = undefined;
        if (unit.type === 'marine' || unit.type === 'marine_raider') {
          if (isMarineCoastalWaterTile(state, unit.row, unit.col)) {
            state.log.push(`Player ${unit.owner}'s ${unit.type === 'marine_raider' ? 'Marine Raiders' : 'Marine Squad'} was dropped at (${unit.row}, ${unit.col}).`);
          } else {
            unit.hp = 0;
            state.log.push(`Player ${unit.owner}'s ${unit.type === 'marine_raider' ? 'Marine Raiders' : 'Marine Squad'} was lost at sea when its transport sank.`);
          }
        }
      });

    destroyedUnits.forEach((unit) => {
      if (unit.type !== 'dock' && unit.type !== 'tower') {
        return;
      }

      const island = getIslandAtCell(state, unit.row, unit.col);

      if (!island) {
        return;
      }

      if (unit.type === 'dock' && WorldMap.isWorldState(state)) {
        // World map: the income stops, but the land stays with whoever holds it.
        island.hasDock = false;
        island.storedResources = 0;
      } else if (unit.type === 'dock') {
        island.hasDock = false;
        island.hasTower = false;
        island.owner = null;
        island.storedResources = 0;
        state.units.forEach((candidate) => {
          if (
            candidate.hp > 0 &&
            candidate.type === 'tower' &&
            candidate.row === unit.row &&
            candidate.col === unit.col
          ) {
            candidate.hp = 0;
          }
        });
      } else {
        island.hasTower = false;
      }
    });

    state.units = state.units.filter(
      (unit) =>
        unit.hp > 0 &&
        !(unit.dockedOnCarrierId && destroyedUnitIds.has(unit.dockedOnCarrierId)) &&
        !(unit.type === 'flag_bridge' && unit.bridgeForUnitId && destroyedUnitIds.has(unit.bridgeForUnitId)),
    );

    if (isZombieMode(state)) {
      updateWinner(state);
    }
  }

const GAUNTLET_WAVES = [
  ['destroyer', 'helicopter'],
  ['destroyer', 'destroyer', 'frigate'],
  ['amphibious', 'marine', 'marine', 'marine', 'helicopter', 'drone'],
  ['stealth_bomber', 'stealth_bomber', 'stealth_bomber', 'stealth_bomber', 'destroyer'],
  ['submarine', 'submarine', 'submarine', 'submarine'],
  ['swcc', 'swcc', 'swcc', 'seal', 'seal', 'seal', 'drone'],
  ['carrier', 'plane', 'plane', 'plane', 'plane', 'plane', 'destroyer'],
  ['carrier', 'f35', 'f35', 'f35', 'f35', 'f35', 'destroyer', 'destroyer'],
  ['battleship', 'destroyer', 'destroyer', 'helicopter', 'helicopter'],
  ['carrier', 'f35', 'f35', 'f35', 'f35', 'f35', 'destroyer', 'destroyer', 'battleship', 'destroyer', 'destroyer', 'helicopter', 'helicopter'],
];

function isGauntletShipType(type) {
  return [
    'carrier',
    'battleship',
    'swcc',
    'destroyer',
    'frigate',
    'submarine',
    'amphibious',
  ].includes(type);
}

function getRandomGauntletSpawnTile(state, excludedTileKeys = new Set(), preferredTiles = []) {
  const occupiedTiles = new Set(
    state.units
      .filter((unit) => unit.hp > 0 && !unit.dockedOnCarrierId && !unit.transportedByUnitId)
      .map((unit) => `${unit.row},${unit.col}`),
  );
  const shipyardTiles = new Set((state.shipyards || []).map((shipyard) => `${shipyard.row},${shipyard.col}`));
  const waterTiles = [];
  const openWaterTiles = [];

  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      const tileKey = `${row},${col}`;
      if (state.grid[row][col] !== 0 || shipyardTiles.has(tileKey) || excludedTileKeys.has(tileKey)) {
        continue;
      }

      const tile = { row, col };
      waterTiles.push(tile);
      if (!occupiedTiles.has(tileKey)) {
        openWaterTiles.push(tile);
      }
    }
  }

  const preferredKeys = new Set(preferredTiles.map((tile) => `${tile.row},${tile.col}`));
  const preferredOpenWaterTiles = openWaterTiles.filter((tile) => preferredKeys.has(`${tile.row},${tile.col}`));
  const preferredWaterTiles = waterTiles.filter((tile) => preferredKeys.has(`${tile.row},${tile.col}`));
  const candidates = preferredOpenWaterTiles.length > 0
    ? preferredOpenWaterTiles
    : preferredWaterTiles.length > 0
      ? preferredWaterTiles
      : openWaterTiles.length > 0
        ? openWaterTiles
        : waterTiles;
  return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
}

function getHarborTownGuardSpawnTiles(state) {
  if (state.objectiveMode !== 'harbor_town') return [];
  const harborCells = (state.islands || [])
    .filter((island) => island.isHarborTown)
    .flatMap((island) => island.cells?.length ? island.cells : [{ row: island.row, col: island.col }]);
  const candidates = [];
  const seen = new Set();

  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      const key = `${row},${col}`;
      if (state.grid[row][col] !== 0 || seen.has(key)) continue;
      const distance = harborCells.reduce(
        (best, cell) => Math.min(best, getDistance(row, col, cell.row, cell.col)),
        Number.POSITIVE_INFINITY,
      );
      if (distance <= 3) {
        candidates.push({ row, col, distance });
        seen.add(key);
      }
    }
  }

  return candidates
    .sort((a, b) => a.distance - b.distance || a.row - b.row || a.col - b.col)
    .map(({ row, col }) => ({ row, col }));
}

function getGauntletSpawnTilesForWave(state, wave, round = state.gauntletRound || 1) {
  const preferredTiles = state.objectiveMode === 'harbor_town' && (round === 1 || round === 3)
    ? getHarborTownGuardSpawnTiles(state)
    : [];
  const firstTile = getRandomGauntletSpawnTile(state, new Set(), preferredTiles);
  if (!firstTile) return [];

  const shipCount = wave.filter(isGauntletShipType).length;
  if (shipCount <= 3) return [firstTile];

  const secondTile = getRandomGauntletSpawnTile(state, new Set([`${firstTile.row},${firstTile.col}`]), preferredTiles);
  return secondTile ? [firstTile, secondTile] : [firstTile];
}

function syncCarriedUnitToHost(carriedUnit, host) {
  carriedUnit.row = host.row;
  carriedUnit.col = host.col;
}

function spawnGauntletWave(state, round = state.gauntletRound || 1) {
  if (!isGauntletMode(state) || !GAUNTLET_WAVES[round - 1]) return;
  if (state.objectiveMode === 'gauntlet') {
    state.shipyards = (state.shipyards || []).filter((shipyard) => !(state.gauntletEnemyPlayers || []).includes(shipyard.player));
  }
  const waveLabel = getWaveLogLabel(state, round);
  (state.gauntletEnemyPlayers || []).forEach((owner) => {
    const wave = GAUNTLET_WAVES[round - 1];
    const spawnTiles = getGauntletSpawnTilesForWave(state, wave, round);
    if (!spawnTiles.length) {
      state.log.push(`${waveLabel} could not deploy Player ${owner}'s wave because no water tile was available.`);
      return;
    }
    const created = new Map();
    let shipIndex = 0;
    wave.forEach((type) => {
      const spawnTile = isGauntletShipType(type)
        ? spawnTiles[shipIndex % spawnTiles.length]
        : spawnTiles[0];
      if (isGauntletShipType(type)) shipIndex += 1;
      const unit = createUnitFromRules(state, owner, type, spawnTile.row, spawnTile.col, false);
      state.units.push(unit);
      created.set(type, [...(created.get(type) || []), unit]);
    });
    const carrier = created.get('carrier')?.[0];
    const battleship = created.get('battleship')?.[0];
    const amphibious = created.get('amphibious')?.[0];
    if (round === 10 && carrier) {
      carrier.admiralLoaded = true;
      state.units.push(createFlagBridgeForCarrier(state, carrier));
    }
    if ((round === 9 || round === 10) && battleship) {
      battleship.admiralLoaded = true;
      state.units.push(createFlagBridgeForCarrier(state, battleship));
    }
    const dock = (type, host, count) => (created.get(type) || []).filter((unit) => !unit.dockedOnCarrierId).slice(0, count).forEach((unit) => {
      unit.dockedOnCarrierId = host?.id;
      if (host) syncCarriedUnitToHost(unit, host);
    });
    dock('plane', carrier, 5);
    dock('f35', carrier, 5);
    const helicopterHosts = [
      ...(amphibious ? [{ unit: amphibious, capacity: 3 }] : []),
      ...(battleship ? [{ unit: battleship, capacity: 2 }] : []),
      ...(created.get('destroyer') || []).map((unit) => ({ unit, capacity: 1 })),
      ...(carrier ? [{ unit: carrier, capacity: 5 }] : []),
    ];
    const helicopters = created.get('helicopter') || [];
    let helicopterIndex = 0;
    helicopterHosts.forEach(({ unit, capacity }) => {
      helicopters.slice(helicopterIndex, helicopterIndex + capacity).forEach((helicopter) => {
        helicopter.dockedOnCarrierId = unit.id;
        syncCarriedUnitToHost(helicopter, unit);
      });
      helicopterIndex += capacity;
    });
    (created.get('marine') || []).forEach((unit) => {
      unit.transportedByUnitId = amphibious?.id;
      if (amphibious) syncCarriedUnitToHost(unit, amphibious);
    });
    (created.get('seal') || []).forEach((unit, index) => {
      const host = created.get('swcc')?.[index];
      unit.transportedByUnitId = host?.id;
      if (host) syncCarriedUnitToHost(unit, host);
    });
  });
  state.log.push(`${waveLabel} enemy wave deployed.`);
  if (state.objectiveMode === 'harbor_town') {
    state.harborTownRoundTurnCounts = {};
  }
}

/**
 * The fleets a Harbor Town round waits on before its next wave: the seats still in the game (as the
 * turn rotation counts them). A fleet wiped out, or a wave fleet sunk, takes no more turns, so waiting
 * for it to finish five would hold the round forever.
 */
function getHarborTownRoundPlayers(state, playerNumbers = getPlayerNumbersFromState(state)) {
  const playing = playerNumbers.filter((playerNumber) => (state.units || []).some((unit) =>
    unit.owner === playerNumber &&
    unit.type !== 'flag_bridge' &&
    !unit.dockedOnCarrierId &&
    !unit.transportedByUnitId));
  return playing.length ? playing : playerNumbers;
}

function updateHarborTownShipyardControl(state) {
  if (!isHarborTownMode(state) || !state.shipyards?.length) return;
  const harborShipyard = state.shipyards[0];
  const occupyingShip = state.units.find((unit) =>
    isHumanPlayerOwner(unit.owner) &&
    isNavalShipType(unit) &&
    !unit.dockedOnCarrierId &&
    !unit.transportedByUnitId &&
    unit.hp > 0 &&
    unit.row === harborShipyard.row &&
    unit.col === harborShipyard.col
  );
  if (!occupyingShip || harborShipyard.player === occupyingShip.owner) return;

  harborShipyard.player = occupyingShip.owner;
  if ((state.gauntletFriendlyPlayers || [1]).includes(occupyingShip.owner)) {
    if (!state.harborTownCaptured) {
      state.harborTownCaptured = true;
      state.gauntletRound = Math.max(state.gauntletRound || 4, 4);
      state.log.push(`HARBOR TOWN: Player ${occupyingShip.owner}'s team captured the central shipyard.`);
    } else {
      state.log.push(`HARBOR TOWN: Player ${occupyingShip.owner}'s team retook the central shipyard.`);
    }
  } else {
    state.log.push(`HARBOR TOWN: Player ${occupyingShip.owner}'s fleet controls the central shipyard.`);
  }
}

/**
 * Carrier games: a side is in while its carrier floats. A mission fleet built without one
 * (state.carrierlessPlayers, Wolfpack) is in while any of its ships or aircraft is left.
 * Mirrors isStillInCarrierGame in server/gameEngine.ts.
 */
function isStillInCarrierGame(state, playerNumber) {
  if (state.units.some((unit) => unit.owner === playerNumber && unit.type === 'carrier')) return true;
  if (!(state.carrierlessPlayers || []).includes(playerNumber)) return false;
  return state.units.some((unit) => unit.owner === playerNumber && unit.hp > 0 &&
    !['dock', 'tower', 'flag_bridge', 'mine', 'iceberg'].includes(unit.type));
}

function updateWinner(state) {
  updateHarborTownShipyardControl(state);
  const playerNumbers = getPlayerNumbersFromState(state);
  // World map: holding every territory always wins, whatever the mode.
  if (WorldMap.isWorldState(state)) {
    // Games started before modes worked here keep "territories or wipe-out".
    if (WorldMap.usesLegacyWorldRules(state)) {
      state.winner = WorldMap.getConquestWinner(state, playerNumbers);
      return;
    }
    const territoryWinner = WorldMap.getTerritoryWinner(state, playerNumbers);
    if (territoryWinner) {
      state.winner = territoryWinner;
      return;
    }
  }
  // Domination: the last side with anything left on the board wins.
  if (state.objectiveMode === 'domination') {
    state.winner = WorldMap.getAnnihilationWinner(state, playerNumbers);
    return;
  }
  const getSinglePointWinner = (scoreRecord, pointsToWin) => {
    const contenders = playerNumbers
      .map((playerNumber) => ({ playerNumber, points: scoreRecord?.[playerNumber] ?? 0 }))
      .filter(({ points }) => points >= pointsToWin)
      .sort((a, b) => b.points - a.points);

    if (contenders.length === 1) {
      return contenders[0].playerNumber;
    }

    if (contenders.length > 1 && contenders[0].points > contenders[1].points) {
      return contenders[0].playerNumber;
    }

    if (contenders.length > 1) {
      const topPoints = contenders[0].points;
      const topContenders = contenders.filter(({ points }) => points === topPoints);
      if (
        topContenders.length > 1 &&
        topContenders.every(({ playerNumber }) => areOwnersAllied(state, playerNumber, topContenders[0].playerNumber))
      ) {
        return topContenders[0].playerNumber;
      }
    }

    return null;
  };

  if (isGauntletMode(state)) {
    const friendlyPlayers = state.gauntletFriendlyPlayers || [1];
    const enemyPlayers = state.gauntletEnemyPlayers || playerNumbers.filter((player) => !friendlyPlayers.includes(player));
    const isCombatUnit = (unit) => !['flag_bridge', 'dock', 'tower', 'mine', 'iceberg'].includes(unit.type);
    if (!state.units.some((unit) => friendlyPlayers.includes(unit.owner) && isCombatUnit(unit))) {
      state.winner = enemyPlayers[0] || null;
      return;
    }
    if (state.units.some((unit) => enemyPlayers.includes(unit.owner) && isCombatUnit(unit))) {
      state.winner = null;
      return;
    }
    if (isHarborTownMode(state) && !state.harborTownCaptured) {
      state.winner = null;
      return;
    }
    if ((state.gauntletRound || 1) >= 10) {
      state.winner = friendlyPlayers[0] || 1;
      return;
    }
    state.gauntletPendingRound = state.gauntletPendingRound || (isHarborTownMode(state) && (state.gauntletRound || 1) < 5 ? 5 : (state.gauntletRound || 1) + 1);
    state.winner = null;
    return;
  }

  if (isPirateKillerMode(state)) {
    const pointsToWin = 10;
    state.winner = getSinglePointWinner(state.piratePoints, pointsToWin);
    return;
  }

  if (isKingOfTheHillMode(state)) {
    const hillPointsToWin = state.hill?.pointsToWin ?? 5;
    state.winner = getSinglePointWinner(state.hillPoints, hillPointsToWin);
    return;
  }

  if (isSmearEngineerMode(state)) {
    const pointsToWin = 5;
    state.winner = getSinglePointWinner(state.flagPoints, pointsToWin);
    return;
  }

  if (isCaptureFlagMode(state)) {
    return;
  }

  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    if (zombiePlayers.length === 0) {
      state.winner = null;
      return;
    }

    const zombieFleetAlive = state.units.some(
      (unit) => zombiePlayers.includes(unit.owner) && (isNavalShipType(unit) || unit.isAircraft),
    );
    if (!zombieFleetAlive) {
      const survivingHumans = playerNumbers.filter((playerNumber) => !zombiePlayers.includes(playerNumber));
      state.winner = survivingHumans[0] || null;
      return;
    }

    const nonZombieShipsRemaining = state.units.some(
      (unit) => !zombiePlayers.includes(unit.owner) && isHumanPlayerOwner(unit.owner) && isNavalShipType(unit),
    );
    state.winner = nonZombieShipsRemaining ? null : zombiePlayers[0];
    return;
  }

  const aliveCarrierOwners = playerNumbers.filter((playerNumber) => isStillInCarrierGame(state, playerNumber));
  const survivingTeamIds = [...new Set(aliveCarrierOwners.map((playerNumber) => getTeamIdForOwner(state, playerNumber)))];
  state.winner = survivingTeamIds.length === 1
    ? aliveCarrierOwners.find((playerNumber) => getTeamIdForOwner(state, playerNumber) === survivingTeamIds[0]) ?? null
    : null;
}

function ensurePiratePoints(state) {
  state.piratePoints = state.piratePoints ?? createPlayerScoreRecord(getPlayerNumbersFromState(state));
}

function awardPirateKillPoint(state, player) {
  ensurePiratePoints(state);
  state.piratePoints[player] += 1;
  state.log.push(`Player ${player} destroyed a pirate ship and earned 1 Pirate Point (${state.piratePoints[player]}/10).`);
}

function getPlayerControlledUnits(state) {
  return state.units.filter(
    (unit) =>
      isHumanPlayerOwner(unit.owner) &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );
}

function removeExistingPirates(state) {
  state.units = state.units.filter((unit) => unit.type !== 'pirate');
}

function getDriftableIcebergs(state) {
  return state.units.filter(
    (unit) =>
      unit.type === 'iceberg' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );
}

function resolveArcticIcebergDrift(state) {
  const nextState = cloneGameState(state);
  const icebergs = getDriftableIcebergs(nextState);

  icebergs.forEach((iceberg) => {
    const candidates = [
      { row: iceberg.row - 1, col: iceberg.col },
      { row: iceberg.row + 1, col: iceberg.col },
      { row: iceberg.row, col: iceberg.col - 1 },
      { row: iceberg.row, col: iceberg.col + 1 },
    ].filter((candidate) => {
      if (
        candidate.row < 0 ||
        candidate.col < 0 ||
        candidate.row >= nextState.grid.length ||
        candidate.col >= nextState.grid[0].length
      ) {
        return false;
      }

      if (nextState.grid[candidate.row][candidate.col] !== 0) {
        return false;
      }

      if (
        nextState.shipyards?.some(
          (shipyard) => shipyard.row === candidate.row && shipyard.col === candidate.col,
        )
      ) {
        return false;
      }

      if (
        nextState.flags?.some(
          (flag) => !flag.carriedByUnitId && flag.row === candidate.row && flag.col === candidate.col,
        )
      ) {
        return false;
      }

      return !getTileUnits(nextState, candidate.row, candidate.col).some((unit) => unit.id !== iceberg.id);
    });

    if (candidates.length === 0) {
      return;
    }

    const destination = candidates[Math.floor(Math.random() * candidates.length)];
    iceberg.row = destination.row;
    iceberg.col = destination.col;
  });

  return nextState;
}

function getRandomPirateSpawnTile(state) {
  const candidates = [];
  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      if (state.grid[row][col] !== 0) {
        continue;
      }

      if (getTileUnits(state, row, col).length > 0) {
        continue;
      }

      candidates.push({ row, col });
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}

function getNearestPirateTarget(state, pirate) {
  const targets = getPlayerControlledUnits(state).filter(
    (unit) => unit.type !== 'dock' && unit.type !== 'tower' && unit.type !== 'mine' && unit.type !== 'iceberg',
  );
  if (targets.length === 0) {
    return null;
  }

  return [...targets].sort((a, b) => {
    const distanceDelta = getDistance(pirate.row, pirate.col, a.row, a.col) - getDistance(pirate.row, pirate.col, b.row, b.col);
    if (distanceDelta !== 0) {
      return distanceDelta;
    }

    return a.hp - b.hp;
  })[0] || null;
}

function getPirateAttackTarget(state, pirate) {
  const range = getUnitAttackRange(pirate, null, state);
  const targets = getPlayerControlledUnits(state).filter(
    (unit) =>
      unit.type !== 'dock' &&
      unit.type !== 'tower' &&
      unit.type !== 'mine' &&
      unit.type !== 'iceberg' &&
      canAttackTarget(pirate, unit, state) &&
      getDistance(pirate.row, pirate.col, unit.row, unit.col) <= range,
  );

  if (targets.length === 0) {
    return null;
  }

  return targets.sort((a, b) => {
    const distanceDelta = getDistance(pirate.row, pirate.col, a.row, a.col) - getDistance(pirate.row, pirate.col, b.row, b.col);
    if (distanceDelta !== 0) {
      return distanceDelta;
    }

    return a.hp - b.hp;
  })[0] || null;
}

function movePirateDirectly(state, pirateId, row, col) {
  const nextState = cloneGameState(state);
  const pirate = nextState.units.find((unit) => unit.id === pirateId);
  if (!pirate) {
    return nextState;
  }

  const originRow = pirate.row;
  const originCol = pirate.col;
  pirate.facingDegrees = getMovementFacingDegrees(originRow, originCol, row, col);
  pirate.row = row;
  pirate.col = col;
  pirate.movedThisTurn = true;
  pirate.hasActed = false;

  nextState.log.push(
    `Player ${pirate.owner} ${pirate.type} moved from (${originRow}, ${originCol}) to (${row}, ${col}).`,
  );

  resolveMineTriggerAtTile(nextState, row, col, [pirate]);
  updateWinner(nextState);
  return nextState;
}

function resolvePirateAttackDirectly(state, pirateId, targetId) {
  const nextState = cloneGameState(state);
  const pirate = nextState.units.find((unit) => unit.id === pirateId);
  const target = nextState.units.find((unit) => unit.id === targetId);

  if (!pirate || !target) {
    return nextState;
  }

  const totalAttackDice = getUnitAttackDice(pirate, target, nextState);
  let totalDamage = 0;
  nextState.log.push(
    `Player ${pirate.owner} ${pirate.type} attacks Player ${target.owner} ${target.type} with ${totalAttackDice} ${totalAttackDice === 1 ? 'die' : 'dice'}.`,
  );

  const attackHitChance = getAttackHitChance(pirate, target);
  for (let index = 0; index < totalAttackDice; index += 1) {
    const roll = Math.random();
    const isHit = roll >= attackHitChance;
    if (isHit) {
      totalDamage += 1;
    } else {
      queueMissTileEffect(nextState, target.row, target.col);
    }
    nextState.log.push(`Attack roll ${index + 1}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);
  }

  const targetHpBeforeAttack = target.hp;

  // The escort rule, as for every other attack: destroyers on the target's tile soak the
  // hits one at a time while afloat; whatever they can't take goes on to the target.
  const damageForTarget = NavalExtras.soakHitsWithEscorts(nextState, target, totalDamage, {
    includeTarget: true,
    onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} damage.`),
  });

  if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
    target.hp -= damageForTarget;
  }

  nextState.log.push(
    `Player ${pirate.owner} ${pirate.type} attacked Player ${target.owner} ${target.type} for ${Math.max(0, targetHpBeforeAttack - Math.max(0, target.hp))} damage.`,
  );

  if (target.hp <= 0) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  const survivingTarget = nextState.units.find((unit) => unit.id === targetId);
  const canCounterattack = isOrthogonallyAdjacent(pirate, target);
  const noCounterattack =
    !survivingTarget ||
    !canUnitCounterattackAgainst(target, pirate, nextState) ||
    !canCounterattack;

  if (noCounterattack) {
    if (survivingTarget) {
      nextState.log.push(canCounterattack ? 'Counterattack: none.' : 'Counterattack: none (attacker out of range).');
    } else {
      nextState.log.push('Counterattack: defender destroyed.');
    }
  } else {
    const counterRoll = Math.random();
    const counterHit = counterRoll >= getCounterattackHitChance(target, nextState);
    const updatedPirate = nextState.units.find((unit) => unit.id === pirateId);
    nextState.log.push(`Counterattack roll: ${counterHit ? 'hit' : 'miss'} (${counterRoll.toFixed(2)}).`);

    if (counterHit && updatedPirate) {
      if (consumeAircraftFlareIfNeeded(nextState, updatedPirate, 1)) {
        nextState.log.push(
          `Counterattack: Player ${target.owner} ${target.type} forced Player ${updatedPirate.owner} ${updatedPirate.type} to burn flares.`,
        );
      } else {
        updatedPirate.hp -= 1;
        nextState.log.push(
          `Counterattack: Player ${target.owner} ${target.type} hit Player ${updatedPirate.owner} ${updatedPirate.type} for 1 damage.`,
        );
        if (updatedPirate.hp <= 0) {
          nextState.log.push(`Player ${updatedPirate.owner} ${updatedPirate.type} was destroyed by counterattack.`);
        }
      }
    } else {
      queueMissTileEffect(nextState, pirate.row, pirate.col);
      nextState.log.push('Counterattack: miss.');
    }

    removeDestroyedUnits(nextState);
  }

  const survivingPirate = nextState.units.find((unit) => unit.id === pirateId);
  if (survivingPirate) {
    survivingPirate.attackedThisTurn = true;
    survivingPirate.hasActed = Boolean(survivingPirate.movedThisTurn);
  }

  updateWinner(nextState);
  return nextState;
}

function resolveSinglePirateAction(state, pirateId) {
  let nextState = state;
  let activePirate = nextState.units.find((unit) => unit.id === pirateId);
  if (!activePirate) {
    return nextState;
  }

  let target = getPirateAttackTarget(nextState, activePirate);
  if (target) {
    return resolvePirateAttackDirectly(nextState, activePirate.id, target.id);
  }

  const nearestTarget = getNearestPirateTarget(nextState, activePirate);
  if (!nearestTarget) {
    return nextState;
  }

  const validMoves = getValidMovesForUnit(activePirate, nextState);
  if (validMoves.length > 0) {
    validMoves.sort((a, b) => {
      const aDistance = getDistance(a[0], a[1], nearestTarget.row, nearestTarget.col);
      const bDistance = getDistance(b[0], b[1], nearestTarget.row, nearestTarget.col);
      if (aDistance !== bDistance) {
        return aDistance - bDistance;
      }

      return getDistance(a[0], a[1], activePirate.row, activePirate.col) -
        getDistance(b[0], b[1], activePirate.row, activePirate.col);
    });

    const [moveRow, moveCol] = validMoves[0];
    nextState = movePirateDirectly(nextState, activePirate.id, moveRow, moveCol);
  }

  activePirate = nextState.units.find((unit) => unit.id === pirateId);
  if (!activePirate) {
    return nextState;
  }

  target = getPirateAttackTarget(nextState, activePirate);
  if (target) {
    return resolvePirateAttackDirectly(nextState, activePirate.id, target.id);
  }

  return nextState;
}

const MAX_ACTIVE_PIRATES = 6;

function resolvePirateTurn(state) {
  try {
    let nextState = cloneGameState(state);

    if (getPlayerControlledUnits(nextState).length === 0) {
      return nextState;
    }

    // Cap the pirate fleet so a side that loses its ships can rebuild instead of being swarmed forever.
    const livePirates = nextState.units.filter((unit) => unit.type === 'pirate').length;
    if (livePirates < MAX_ACTIVE_PIRATES) {
      const spawnTile = getRandomPirateSpawnTile(nextState);
      if (!spawnTile) {
        nextState.log.push('Pirate Killer: no open water tile was available for a pirate spawn.');
        return nextState;
      }

      const pirate = createUnitFromRules(nextState, 'pirate', 'pirate', spawnTile.row, spawnTile.col, false);
      nextState.units.push(pirate);
      nextState.log.push(`A pirate ship appeared at (${spawnTile.row}, ${spawnTile.col}).`);
    }

    try {
      const pirateIds = nextState.units
        .filter((unit) => isPirateOwner(unit.owner, unit.type) && unit.type === 'pirate' && !unit.dockedOnCarrierId && !unit.transportedByUnitId)
        .map((unit) => unit.id);

      for (const pirateId of pirateIds) {
        nextState = resolveSinglePirateAction(nextState, pirateId);
        if (nextState.winner) {
          return nextState;
        }
      }

      return nextState;
    } catch (error) {
      console.error('Pirate Killer pirate action failed', error);
      nextState.log.push('Pirate Killer: pirate ship appeared but could not complete its action.');
      return nextState;
    }
  } catch (error) {
    console.error('Pirate Killer turn failed', error);
    const fallbackState = cloneGameState(state);
    fallbackState.log.push('Pirate Killer: pirate turn was skipped due to a setup error.');
    return fallbackState;
  }
}

function getOrthogonalNeighbors(row, col, state) {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ].filter(
    (candidate) =>
      candidate.row >= 0 &&
      candidate.col >= 0 &&
      candidate.row < state.grid.length &&
      candidate.col < state.grid[0].length,
  );
}

function normalizeStructureUnits(state) {
  const structureTypes = new Set(['dock', 'tower']);

  state.units.forEach((unit) => {
    if (unit.type === 'pirate' && unit.owner === 3) {
      unit.owner = 'pirate';
    } else if (unit.type === 'iceberg' && unit.owner === 3) {
      unit.owner = 'neutral';
    }
  });

  state.units = state.units.filter((unit) => {
    if (!structureTypes.has(unit.type)) {
      return true;
    }

    const island = getIslandAtCell(state, unit.row, unit.col);

    if (!island || island.owner !== unit.owner) {
      return false;
    }

    return unit.type === 'dock' ? island.hasDock : island.hasTower;
  });

  state.islands.forEach((island) => {
    if (!island.owner) {
      return;
    }

    if (
      island.hasDock &&
      !state.units.some(
        (unit) =>
          unit.type === 'dock' &&
          unit.owner === island.owner &&
          unit.row === island.row &&
          unit.col === island.col,
      )
    ) {
      state.units.push(createUnitFromRules(state, island.owner, 'dock', island.row, island.col, true));
    }

    if (
      island.hasTower &&
      !state.units.some(
        (unit) =>
          unit.type === 'tower' &&
          unit.owner === island.owner &&
          unit.row === island.row &&
          unit.col === island.col,
      )
    ) {
      state.units.push(createUnitFromRules(state, island.owner, 'tower', island.row, island.col, true));
    }
  });

  return state;
}

function getHitEffectTileKeys(previousState, nextState) {
  if (!previousState || !nextState) {
    return [];
  }

  const previousUnits = new Map(previousState.units.map((unit) => [unit.id, unit]));
  const nextUnits = new Map(nextState.units.map((unit) => [unit.id, unit]));
  const tileEffects = new Map();

  previousUnits.forEach((previousUnit, unitId) => {
    const nextUnit = nextUnits.get(unitId);
    if (nextUnit) {
      if (typeof previousUnit.hp === 'number' && typeof nextUnit.hp === 'number' && nextUnit.hp < previousUnit.hp) {
        tileEffects.set(getTileKey(nextUnit.row, nextUnit.col), 'hit');
      }
      return;
    }

    tileEffects.set(getTileKey(previousUnit.row, previousUnit.col), 'destroy');
  });

  return Array.from(tileEffects.entries()).map(([tileKey, effectType]) => ({ tileKey, effectType }));
}

