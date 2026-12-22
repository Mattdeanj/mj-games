function autoLoadLooseAircraftForPlayer(state, player) {
  for (let index = state.units.length - 1; index >= 0; index -= 1) {
    const unit = state.units[index];
    if (
      unit.owner !== player ||
      !unit.isAircraft ||
      unit.type === 'helicopter' ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId
    ) {
      continue;
    }

    const host = getAvailableFriendlyCarrierForAircraft(state, unit, unit.row, unit.col);
    if (!host) {
      continue;
    }

    unit.dockedOnCarrierId = host.id;
    unit.row = host.row;
    unit.col = host.col;
    state.log.push(`Player ${unit.owner} ${UNIT_LABELS[unit.type] || unit.type} auto-loaded onto ${UNIT_LABELS[host.type] || host.type} at turn start.`);
  }
}

function getCarrierAircraftCapacity(carrier) {
  return getUnitRule(carrier).aircraftCapacity || 0;
}

function getTransportableAircraftTypes(carrier) {
  return getUnitRule(carrier).carriedAircraftTypes || [];
}

function getAircraftActionsUsed(unit) {
  return unit?.isAircraft ? unit.aircraftActionsUsed || 0 : 0;
}

function getAircraftMoveActionCost(unit, isLanding) {
  if (!unit?.isAircraft) {
    return 0;
  }

  let cost = 0;
  if (unit.dockedOnCarrierId) {
    cost += 1;
  }
  if (isLanding) {
    cost += 1;
  }
  return cost;
}

function canAircraftSpendActionsForMove(unit, isLanding) {
  return getAircraftActionsUsed(unit) + getAircraftMoveActionCost(unit, isLanding) <= 2;
}

function getAvailableFriendlyCarrierForAircraft(state, aircraft, row, col) {
  if (!aircraft?.isAircraft) {
    return null;
  }

  if (!canAircraftSpendActionsForMove(aircraft, true)) {
    return null;
  }

  return getTileUnits(state, row, col).find((unit) => {
    if (unit.owner !== aircraft.owner) {
      return false;
    }

    const capacity = getCarrierAircraftCapacity(unit);
    if (capacity <= 0) {
      return false;
    }

    if (!getTransportableAircraftTypes(unit).includes(aircraft.type)) {
      return false;
    }

    const dockedAircraft = getDockedAircraftForCarrier(state, unit.id).filter(
      (candidate) => candidate.id !== aircraft.id,
    );
    return dockedAircraft.length < capacity;
  }) || null;
}

function getAvailableFriendlyCarrierForAircraftGroup(state, aircraftGroup, row, col) {
  if (!Array.isArray(aircraftGroup) || aircraftGroup.length === 0 || !aircraftGroup.every((unit) => unit.isAircraft)) {
    return null;
  }

  if (!aircraftGroup.every((unit) => canAircraftSpendActionsForMove(unit, true))) {
    return null;
  }

  const owner = aircraftGroup[0].owner;
  const carriedTypes = new Set(aircraftGroup.map((unit) => unit.type));

  return getTileUnits(state, row, col).find((unit) => {
    if (unit.owner !== owner) {
      return false;
    }

    const capacity = getCarrierAircraftCapacity(unit);
    if (capacity <= 0) {
      return false;
    }

    const allowedTypes = getTransportableAircraftTypes(unit);
    for (const type of carriedTypes) {
      if (!allowedTypes.includes(type)) {
        return false;
      }
    }

    const groupIds = new Set(aircraftGroup.map((aircraft) => aircraft.id));
    const dockedAircraft = getDockedAircraftForCarrier(state, unit.id).filter(
      (candidate) => !groupIds.has(candidate.id),
    );
    return dockedAircraft.length + aircraftGroup.length <= capacity;
  }) || null;
}

function hasCompatibleSupportShip(state, aircraft, row, col) {
  if (!aircraft?.isAircraft) {
    return false;
  }

  return state.units.some((unit) => {
    if (unit.dockedOnCarrierId || unit.owner !== aircraft.owner) {
      return false;
    }

    const capacity = getCarrierAircraftCapacity(unit);
    if (capacity <= 0) {
      return false;
    }

    if (!getTransportableAircraftTypes(unit).includes(aircraft.type)) {
      return false;
    }

    const distance = Math.abs(unit.row - row) + Math.abs(unit.col - col);
    const supportRange =
      (unit.type === 'carrier' && unit.admiralLoaded) ||
      (unit.type === 'battleship' && unit.admiralLoaded && aircraft.type === 'helicopter')
        ? 6
        : 4;
    return distance <= supportRange;
  });
}

function hasFriendlyShipyardSupport(state, aircraft, row, col) {
  if (!aircraft?.isAircraft || (aircraft.type !== 'plane' && aircraft.type !== 'f35' && aircraft.type !== 'drone')) {
    return false;
  }

  return (state?.shipyards || []).some((shipyard) => {
    if (!areOwnersAllied(state, shipyard.player, aircraft.owner)) {
      return false;
    }

    const distance = Math.abs(shipyard.row - row) + Math.abs(shipyard.col - col);
    return distance <= 4;
  });
}

function hasCompatibleSupportTransport(state, aircraft, row, col) {
  if (!aircraft?.isAircraft) {
    return true;
  }

  if (getUnitRule(aircraft).supportRangeExempt) {
    return true;
  }

  return (
    hasFriendlyShipyardSupport(state, aircraft, row, col) ||
    hasCompatibleSupportShip(state, aircraft, row, col) ||
    // World map: your territories support aircraft within the same radius.
    WorldMap.hasTerritoryAirSupport(state, aircraft.owner, row, col)
  );
}

function isFriendlyShipyardTile(owner, row, col, state) {
  return (state?.shipyards || []).some(
    (shipyard) => areOwnersAllied(state, shipyard.player, owner) && shipyard.row === row && shipyard.col === col,
  );
}

function getTilePickerUnits(state, row, col) {
  const viewerPlayers = getVisibilityPerspectivePlayers(state);
  const visibleUnits = getTileUnits(state, row, col).filter((unit) => {
    if (unit.type === 'flag_bridge' && viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner))) {
      return false;
    }
    return isUnitVisibleToPlayers(state, unit, viewerPlayers);
  });
  const dockedAircraft = state.units.filter(
    (unit) =>
      unit.dockedOnCarrierId &&
      unit.row === row &&
      unit.col === col &&
      viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)),
  );
  const transportedMarines = state.units.filter(
    (unit) =>
      (unit.type === 'marine' || unit.type === 'marine_raider') &&
      unit.transportedByUnitId &&
      unit.row === row &&
      unit.col === col &&
      viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)),
  );
  const transportedSeals = state.units.filter(
    (unit) =>
      unit.type === 'seal' &&
      unit.transportedByUnitId &&
      unit.row === row &&
      unit.col === col &&
      viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)),
  );
  return [...visibleUnits, ...dockedAircraft, ...transportedMarines, ...transportedSeals];
}

function getUnitRule(unit) {
  return currentUnitRules?.[unit.type] || {};
}

function canMaskFogEnemyTileForMover(unitOrGroup, state, row, col) {
  if (!state || !isFogWeather(state)) {
    return false;
  }

  const units = Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];
  if (units.length === 0) {
    return false;
  }

  const owner = units[0].owner;
  // Only a fleet plays from what it can see. Pirates have no view of their own (every unit is "hidden"
  // from them), so a hidden stealthy ship's square must not open up to them: offline they sailed onto
  // a submerged sub's square in fog, where online (no masking) they stop next to it.
  if (!isHumanPlayerOwner(owner)) {
    return false;
  }
  const occupancy = Array.isArray(unitOrGroup)
    ? getDestinationOccupancyForGroup(units, state, row, col)
    : getDestinationOccupancy(units[0], state, row, col);
  const hiddenEnemies = occupancy.enemyOccupants.filter((candidate) => !isUnitVisibleToOwner(state, owner, candidate));

  if (hiddenEnemies.length === 0) {
    return false;
  }

  return hiddenEnemies.some((candidate) => hasActiveStealth(candidate, state));
}

function getTerrainType(state, row, col) {
  return state.grid[row]?.[col] === 1 ? 'island' : 'water';
}

function isMarineCoastalWaterTile(state, row, col) {
  if (getTerrainType(state, row, col) !== 'water') {
    return false;
  }

  for (let rowDelta = -1; rowDelta <= 1; rowDelta += 1) {
    for (let colDelta = -1; colDelta <= 1; colDelta += 1) {
      if (rowDelta === 0 && colDelta === 0) {
        continue;
      }

      const nextRow = row + rowDelta;
      const nextCol = col + colDelta;
      if (!isWithinBounds(state, nextRow, nextCol)) {
        continue;
      }

      if (getTerrainType(state, nextRow, nextCol) === 'island') {
        return true;
      }
    }
  }

  return false;
}

function isMarineRaiderBuildReadyUnit(unit) {
  return Boolean(unit && unit.type === 'marine_raider' && unit.raiderBuildReady);
}

function getActiveMarineRaiderBuildUnit(state) {
  if (!state || state.phase !== 'build') {
    return null;
  }

  return state.units.find(
    (unit) =>
      unit.owner === localPlayerNumber &&
      isMarineRaiderBuildReadyUnit(unit) &&
      (!unit.attackedThisTurn || !unit.movedThisTurn),
  ) || null;
}

function canUnitActDuringCurrentPhase(state, unit) {
  if (!state || !unit) {
    return false;
  }

  if (state.phase === 'action') {
    return true;
  }

  return state.phase === 'build' && isMarineRaiderBuildReadyUnit(unit);
}

function canGroupActDuringCurrentPhase(state, units) {
  if (!state || !units || units.length === 0) {
    return false;
  }

  if (state.phase === 'action') {
    return true;
  }

  return state.phase === 'build' && units.every((unit) => isMarineRaiderBuildReadyUnit(unit));
}

// seenOnly: the squares as the side sees them, for lighting the board. In fog a square that holds only enemies the
// side can't see is lit like a free one, or the dark square would show where they are; the drop itself still checks
// every unit (handleTileClick, applyLocalBuildUnit and the server use the full list).
function getMarineRaiderDeploymentTiles(state, owner, seenOnly = false) {
  if (!state || !owner || !currentConfig) {
    return [];
  }

  const tiles = [];
  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      const terrainType = getTerrainType(state, row, col);
      if (terrainType !== 'island' && !isMarineCoastalWaterTile(state, row, col)) {
        continue;
      }

      // Not within 2 of an ENEMY yard: a teammate's yard is fine (as online and as the prompt says).
      if (
        (state.shipyards || []).some(
          (shipyard) => !areOwnersAllied(state, shipyard.player, owner) && getDistance(row, col, shipyard.row, shipyard.col) <= 2,
        )
      ) {
        continue;
      }

      const tileUnits = getTileUnits(state, row, col)
        .filter((unit) => !seenOnly || areOwnersAllied(state, unit.owner, owner) || isUnitVisibleToOwner(state, owner, unit));
      if (tileUnits.some((unit) => !areOwnersAllied(state, unit.owner, owner))) {
        continue;
      }

      const nonAircraftCount = tileUnits.filter((unit) => !unit.isAircraft && unit.type !== 'flag_bridge').length;
      if (nonAircraftCount + 1 > currentConfig.maxUnitsPerTile) {
        continue;
      }

      tiles.push({ row, col });
    }
  }

  return tiles;
}

function isWithinBounds(state, row, col) {
  return row >= 0 && col >= 0 && row < state.grid.length && col < state.grid[0].length;
}

function canUnitSplitMove(unit) {
  return Boolean(getUnitRule(unit).canSplitMove);
}

function getMovementAllowance(unit) {
  if (typeof unit.remainingMove === 'number') {
    return unit.remainingMove;
  }

  const baseMove = getUnitRule(unit).move || 0;
  return baseMove + ((unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded ? 1 : 0);
}

function canUnitInitiateMovement(unit) {
  if (unit.isAircraft || canUnitSplitMove(unit)) {
    return !unit.hasActed;
  }

  return !unit.movedThisTurn;
}

function canUnitUseTerrain(unit, state, row, col) {
  const terrainAllowed = getUnitRule(unit).terrainAllowed || [];
  return terrainAllowed.includes(getTerrainType(state, row, col));
}

function getDestinationOccupancy(unit, state, row, col) {
  const occupants = getTileUnits(state, row, col).filter((candidate) => candidate.id !== unit.id);
  const nonMineOccupants = occupants.filter((candidate) => candidate.type !== 'mine');
  const stackRelevantOccupants = nonMineOccupants.filter((candidate) => candidate.type !== 'flag_bridge');

  return {
    enemyOccupants: stackRelevantOccupants.filter((candidate) => !areOwnersAllied(state, candidate.owner, unit.owner)),
    friendlyOccupants: stackRelevantOccupants.filter((candidate) => areOwnersAllied(state, candidate.owner, unit.owner)),
  };
}

function getDestinationOccupancyForGroup(units, state, row, col) {
  const movingIds = new Set(units.map((unit) => unit.id));
  const occupants = getTileUnits(state, row, col).filter((candidate) => !movingIds.has(candidate.id));
  const nonMineOccupants = occupants.filter((candidate) => candidate.type !== 'mine');
  const stackRelevantOccupants = nonMineOccupants.filter((candidate) => candidate.type !== 'flag_bridge');

  return {
    enemyOccupants: stackRelevantOccupants.filter((candidate) => !areOwnersAllied(state, candidate.owner, units[0].owner)),
    friendlyOccupants: stackRelevantOccupants.filter((candidate) => areOwnersAllied(state, candidate.owner, units[0].owner)),
  };
}

function canMarineOccupyDestination(unit, state, row, col) {
  if (!unit || (unit.type !== 'marine' && unit.type !== 'marine_raider')) {
    return true;
  }

  if (getTerrainType(state, row, col) === 'island' || isMarineCoastalWaterTile(state, row, col)) {
    return true;
  }

  if (unit.type === 'marine_raider') {
    return false;
  }

  return Boolean(getAvailableFriendlyTransportForMarine(state, unit, row, col));
}

function canTransportPickUpDestinationMarines(unit, state, row, col) {
  if (!unit || !canUnitTransportMarine(unit) || unit.dockedOnCarrierId || unit.transportedByUnitId) {
    return false;
  }

  const destinationUnits = getTileUnits(state, row, col).filter((candidate) => candidate.id !== unit.id);
  if (destinationUnits.length === 0) {
    return false;
  }

  if (
    !destinationUnits.every(
      (candidate) =>
        candidate.owner === unit.owner &&
        (candidate.type === 'marine' || candidate.type === 'marine_raider') &&
        !candidate.transportedByUnitId,
    )
  ) {
    return false;
  }

  const availableSlots = unit.type === 'swcc'
    ? Math.max(0, 1 - getTransportedInfantryCountForUnit(state, unit.id))
    : getMarineCapacity(unit) - getTransportedMarinesForUnit(state, unit.id).length;
  return availableSlots > 0;
}

function canMarineContinuePath(unit, state) {
  if (!unit || (unit.type !== 'marine' && unit.type !== 'marine_raider')) {
    return true;
  }

  if (unit.transportedByUnitId) {
    return true;
  }

  return getTerrainType(state, unit.row, unit.col) === 'island' || isMarineCoastalWaterTile(state, unit.row, unit.col);
}

function getMarineStepCost(unit, fromRow, fromCol, toRow, toCol, state) {
  // World map: a land territory is one big tile for troops.
  const territoryCost = WorldMap.getLandStepCost(unit, fromRow, fromCol, toRow, toCol, state);
  if (territoryCost !== null) {
    return territoryCost;
  }
  if ((unit.type !== 'marine' && unit.type !== 'marine_raider') || unit.transportedByUnitId) {
    return Math.abs(fromRow - toRow) === 1 && Math.abs(fromCol - toCol) === 1 ? 2 : 1;
  }

  const isDiagonal = Math.abs(fromRow - toRow) === 1 && Math.abs(fromCol - toCol) === 1;
  if (!isDiagonal) {
    return 1;
  }

  return getTerrainType(state, fromRow, fromCol) === 'island' && getTerrainType(state, toRow, toCol) === 'island'
    ? 1
    : 2;
}

function getCapturableIslandsForUnit(unit, state) {
  if (!unit || !state || unit.type !== 'amphibious' || unit.owner !== state.activePlayer) {
    return [];
  }

  const bank = state.players?.[unit.owner]?.bank ?? 0;
  if (bank < 2) {
    return [];
  }

  // The same checks, in the same order, as the capture itself (applyLocalCaptureIsland and the
  // server's captureIsland), so neither a person nor the computer is offered a harbor the rules refuse.
  return state.islands.filter((island) => {
    if ((island.isFrozen && !isArcticHillIsland(state, island)) || island.isRocky || island.isHarborTown) {
      return false;
    }

    if (island.hasTower || state.units.some((other) => other.type === 'tower' && other.row === island.row && other.col === island.col)) {
      return false;
    }

    if (island.owner !== null && !areOwnersAllied(state, island.owner, unit.owner) && island.hasDock) {
      return false;
    }

    if (island.owner !== null && areOwnersAllied(state, island.owner, unit.owner) && !(island.owner === unit.owner && !island.hasDock)) {
      return false;
    }

    // World map: an enemy army (or anything of theirs) still in the territory keeps the land theirs.
    if (island.territoryId && WorldMap.isWorldState(state) &&
        !WorldMap.canTakeTerritory(state, island.territoryId, unit.owner, areOwnersAllied)) {
      return false;
    }

    if (!isAdjacentToIsland(unit, island)) {
      return false;
    }

    return true;
  });
}

function getUnitAttackRange(unit, target, state = currentGameState) {
  const territoryRange = WorldMap.getTerritoryAttackRange(unit, target, state);
  // Emissions control: radar on/off shifts ship gun range (see NavalExtras).
  const gunRange = NavalExtras.applyRadarToGunRange(getBaseUnitAttackRange(unit, target, state), unit, target);
  return Math.max(territoryRange ?? 0, gunRange);
}

function getBaseUnitAttackRange(unit, target, state = currentGameState) {
  const rule = currentUnitRules?.[unit.type];
  const rangeAura = state && getFriendlyFrigateAuraUnit(state, unit) ? 1 : 0;

  if (unit.type === 'amphibious' && target && state) {
    const targetTerrain = state.grid[target.row]?.[target.col] === 1 ? 'island' : 'water';
    const baseRange = targetTerrain === 'island'
      ? rule?.landAttackRange || 0
      : rule?.waterAttackRange || 0;
    return baseRange + rangeAura;
  }

  return (rule?.range || 0) + rangeAura;
}

function getUnitAttackDice(unit, target, state = currentGameState) {
  const base = getBaseUnitAttackDice(unit, target, state);
  // Veterans: +1 die at 3 kills, +2 at 6 (only for units that roll dice at all).
  // An F-35's sensor link on the target: +1 die for every friendly attacker this turn.
  const link = base > 0 && target && state ? NavalExtras.getSensorLinkBonus(state, unit, target, (a, b) => areOwnersAllied(state, a, b)) : 0;
  return base > 0 ? base + NavalExtras.getVeteranDiceBonus(unit) + link : base;
}

function getBaseUnitAttackDice(unit, target, state = currentGameState) {
  const rule = currentUnitRules?.[unit.type];

  if (unit.type === 'amphibious') {
    if (target && state) {
      const targetTerrain = state.grid[target.row]?.[target.col] === 1 ? 'island' : 'water';
      return targetTerrain === 'island'
        ? rule?.landAttackDice || 0
        : rule?.waterAttackDice || 0;
    }

    return Math.max(rule?.landAttackDice || 0, rule?.waterAttackDice || 0);
  }

  // Air-defense cruiser: more dice against aircraft.
  let attackDice = target?.isAircraft && rule?.antiAirDice ? rule.antiAirDice : rule?.attackDice || 0;
  if ((unit.convoyAttackBonus || hasAdmiralAttackAura(state, unit)) && isNavalShipType(unit)) {
    attackDice += 1;
  }

  return attackDice;
}

function getAircraftAttackLimit(unit) {
  if (!unit?.isAircraft) {
    return 0;
  }

  return unit.type === 'stealth_bomber' ? 1 : 2;
}

  function canUnitInitiateManualAttack(unit) {
    if (unit.dockedOnCarrierId) {
      return false;
    }

    if (unit.type === 'submarine' && unit.submerged) {
      return false;
    }

    if (unit.isAircraft) {
      return getUnitAttackDice(unit) > 0 && getAircraftActionsUsed(unit) < getAircraftAttackLimit(unit);
    }

    if (canUnitSplitMove(unit)) {
      return getUnitAttackDice(unit) > 0 && unit.aircraftActionStage !== 'attacked';
    }

    return getUnitAttackDice(unit) > 0 && !unit.attackedThisTurn;
  }

function canTargetUnit(attacker, target, state = currentGameState) {
  const rule = currentUnitRules?.[attacker.type];
  const targetRule = currentUnitRules?.[target.type];
  const targetDistance = Math.abs(attacker.row - target.row) + Math.abs(attacker.col - target.col);
  // Read-only and the costliest test here (it walks every unit), so it runs only when a
  // submerged sub or a stealthy target makes it matter.
  let droneCoverageMemo;
  const droneCoverage = () => {
    if (droneCoverageMemo === undefined) {
      droneCoverageMemo = hasAlliedSeaGuardianCoverageAtTile(state, attacker.owner, target.row, target.col);
    }
    return droneCoverageMemo;
  };

  if (isUnitEmbarkedOnSubmergedSubmarine(state, attacker)) {
    return false;
  }

  if (attacker.type === 'iceberg' || target.type === 'iceberg' || target.type === 'mine') {
    return false;
  }

  if (target.dockedOnCarrierId || target.transportedByUnitId) {
    return false;
  }

  if (target.type === 'submarine' && target.submerged) {
    if (!droneCoverage()) {
      return false;
    }
    if (rule?.canAttackSub === false) {
      return false;
    }
    if (targetDistance > 1) {
      return false;
    }
  }

  if (areOwnersAllied(state, attacker.owner, target.owner)) {
    return false;
  }

  if (!isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (target.isAircraft && rule?.canAttackAir === false) {
    return false;
  }

  if (target.type === 'submarine' && !target.submerged && rule?.canAttackSub === false) {
    return false;
  }

  const ignoreStealthRestriction = () =>
    (droneCoverage() &&
    ((target.type !== 'submarine') || !target.submerged)) ||
    isAircraftUnderCruiserRadar(state, attacker.owner, target);

  if (targetRule?.stealthAdjacentOnly && !ignoreStealthRestriction()) {
    if (target.type !== 'flag_bridge' && rule?.canAttackSub === false) {
      return false;
    }
    if (targetDistance > 1) {
      return false;
    }
  }

  if (isZombieOwner(state, attacker.owner)) {
    if (targetDistance > 1) {
      return false;
    }
  }

  return true;
}

  function isDockProtectedByTower(target, state) {
    if (target.type !== 'dock') {
      return false;
    }

    const island = getIslandAtCell(state, target.row, target.col);

    if (!island) {
      return false;
    }

    return (
      island.hasTower ||
      state.units.some(
        (unit) =>
          unit.owner === target.owner &&
          unit.type === 'tower' &&
          unit.row === target.row &&
          unit.col === target.col,
      )
    );
  }

function canAttackTarget(attacker, target, state) {
    // World map troop battles follow Risk: you need an army to attack from (one stays).
    if (WorldMap.isRiskBattle(attacker, target, state) && !WorldMap.canRiskAttack(state, attacker, target, areOwnersAllied)) {
      return false;
    }
    // World map: docks change hands with the land; only aircraft and ships can destroy one.
    if (target.type === 'dock' && WorldMap.isWorldState(state) && WorldMap.isFootTroop(attacker)) {
      return false;
    }
    return canTargetUnit(attacker, target, state) && !isDockProtectedByTower(target, state);
  }

function getStealthBomberModeTargets(nextState, attacker, primaryTarget) {
  const tileTargets = getTileUnits(nextState, primaryTarget.row, primaryTarget.col).filter(
    (candidate) =>
      candidate.id === primaryTarget.id ||
      (!candidate.isAircraft &&
        !candidate.dockedOnCarrierId &&
        !candidate.transportedByUnitId &&
        canAttackTarget(attacker, candidate, nextState)),
  );
  const ordered = [
    primaryTarget,
    ...tileTargets.filter((candidate) => candidate.id !== primaryTarget.id),
  ].slice(0, 3);

  if (ordered.length <= 1) {
    return [primaryTarget, primaryTarget, primaryTarget];
  }

  if (ordered.length === 2) {
    return [ordered[0], ordered[0], ordered[1]];
  }

  return ordered;
}

function getCounterattackDice(unit) {
  return currentUnitRules?.[unit.type]?.counterattackDice || 0;
}

function getAttackHitChance(attacker, target) {
  if (attacker?.isAircraft || isInfantryAttackType(attacker)) {
    return currentConfig.diceHitChance;
  }
  if (!isNavalShipType(attacker)) {
    return currentConfig.diceHitChance;
  }
  const distance = getDistance(attacker.row, attacker.col, target.row, target.col);
  if (distance >= 5) return 0.7;
  if (distance === 4) return 0.6;
  if (distance === 3) return 0.5;
  if (distance === 2) return 0.4;
  return 0.3;
}

function getCounterattackHitChance(defender, state = currentGameState) {
  if (state && getFriendlyFrigateAuraUnit(state, defender)) {
    return currentUnitRules?.frigate?.grantsCounterattackHitChance || 0.3;
  }

  return currentConfig.counterattackHitChance;
}

function getBattleshipResolvedAttackMode(mode) {
  if (
    mode === BATTLESHIP_ATTACK_MODES.unit ||
    mode === BATTLESHIP_ATTACK_MODES.vertical ||
    mode === BATTLESHIP_ATTACK_MODES.horizontal ||
    mode === BATTLESHIP_ATTACK_MODES.convoy
  ) {
    return mode;
  }

  return BATTLESHIP_ATTACK_MODES.unit;
}

function getEligibleBattleshipSplashTargets(state, attacker, row, col) {
  return getTileUnits(state, row, col).filter(
    (candidate) =>
      !areOwnersAllied(state, candidate.owner, attacker.owner) &&
      !candidate.dockedOnCarrierId &&
      !candidate.transportedByUnitId &&
      canAttackTarget(attacker, candidate, state),
  );
}

function getRandomBattleshipSplashTarget(state, attacker, row, col) {
  const eligible = getEligibleBattleshipSplashTargets(state, attacker, row, col);
  if (eligible.length === 0) {
    return null;
  }

  return eligible[Math.floor(Math.random() * eligible.length)] || null;
}

function applySingleDieAttackToTarget(nextState, attacker, target, labelPrefix = 'Attack') {
  const roll = Math.random();
  const isHit = roll >= getAttackHitChance(attacker, target);
  nextState.log.push(`${labelPrefix}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);

  if (!isHit) {
    queueMissTileEffect(nextState, target.row, target.col);
    return;
  }

  // An escort still afloat takes the hit; a sunk one no longer shields anything.
  const unsoaked = NavalExtras.soakHitsWithEscorts(nextState, target, 1, {
    includeTarget: false,
    onAbsorb: (escort) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed 1 damage.`),
  });
  if (unsoaked === 0) {
    return;
  }

  if (consumeAircraftFlareIfNeeded(nextState, target, 1)) {
    return;
  }
  target.hp -= 1;
  nextState.log.push(`Player ${attacker.owner} ${attacker.type} hit Player ${target.owner} ${target.type} for 1 damage.`);
}

