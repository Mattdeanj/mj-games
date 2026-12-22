function areTilesAlignedForSupplyChain(rowA, colA, rowB, colB) {
  const rowDelta = rowB - rowA;
  const colDelta = colB - colA;
  return rowDelta === 0 || colDelta === 0 || Math.abs(rowDelta) === Math.abs(colDelta);
}

function hasIslandBetweenTiles(rowA, colA, rowB, colB, state) {
  if (!areTilesAlignedForSupplyChain(rowA, colA, rowB, colB)) {
    return true;
  }

  const rowStep = Math.sign(rowB - rowA);
  const colStep = Math.sign(colB - colA);
  let currentRow = rowA + rowStep;
  let currentCol = colA + colStep;

  while (currentRow !== rowB || currentCol !== colB) {
    if (state.grid[currentRow]?.[currentCol] === 1) {
      return true;
    }

    currentRow += rowStep;
    currentCol += colStep;
  }

  return false;
}

function canConnectSupplyChainNodes(rowA, colA, rowB, colB, state) {
  return (
    areTilesAlignedForSupplyChain(rowA, colA, rowB, colB) &&
    !hasIslandBetweenTiles(rowA, colA, rowB, colB, state)
  );
}

function getShipyardNode(player) {
  const shipyard = getShipyardForPlayer(player);
  if (!shipyard) {
    throw new Error(`Shipyard not found for player ${player}`);
  }

  return shipyard;
}

function applyPostMoveEffects(state, unitOrGroup) {
  const group = Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];

  group.forEach((unit) => {
    const island = getIslandAtCell(state, unit.row, unit.col);

    if (island && island.storedResources > 0) {
      const pickedUp = island.storedResources;
      unit.cargo += island.storedResources;
      state.log.push(
        `Unit picked up ${pickedUp} resources from island at (${unit.row}, ${unit.col}).`,
      );
      island.storedResources = 0;
    }

    const droppedPile = state.droppedResources.find(
      (candidate) => candidate.row === unit.row && candidate.col === unit.col,
    );

    if (droppedPile && droppedPile.amount > 0) {
      unit.cargo += droppedPile.amount;
      state.log.push(
        `Unit picked up ${droppedPile.amount} dropped resources at (${unit.row}, ${unit.col}).`,
      );
      state.droppedResources = state.droppedResources.filter(
        (candidate) => candidate !== droppedPile,
      );
    }

    const shipyard = (state.shipyards || []).find(
      (candidate) =>
        candidate.player === unit.owner &&
        candidate.row === unit.row &&
        candidate.col === unit.col,
    );

    if (shipyard && unit.cargo > 0) {
      const delivered = unit.cargo;
      state.players[unit.owner].bank += delivered;
      state.log.push(`Unit delivered ${delivered} resources to shipyard.`);
      unit.cargo = 0;
    }
  });

  return state;
}

function resolveMoveOnState(state, payload, options = {}) {
  const groupIds = Array.isArray(payload.unitIds) && payload.unitIds.length > 0
    ? payload.unitIds
    : payload.unitId
      ? [payload.unitId]
      : [];
  const showToastOnError = options.showToastOnError !== false;

  const group = groupIds
    .map((unitId) => state.units.find((candidate) => candidate.id === unitId))
    .filter((unit) => Boolean(unit));

  if (group.length === 0 || group.length !== groupIds.length) {
    if (showToastOnError) {
      showToast('One or more units were not found.');
    }
    return null;
  }

  const nextState = cloneGameState(state);
  const units = group
    .map((unit) => nextState.units.find((candidate) => candidate.id === unit.id))
    .filter((unit) => Boolean(unit));
  const originRow = units[0].row;
  const originCol = units[0].col;
  const mover = units.length === 1 ? units[0] : units;
  const validMoves = units.length === 1
    ? getValidMovesForUnit(units[0], nextState)
    : getValidMovesForGroup(units, nextState);
  const isValidDestination = validMoves.some(
    ([row, col]) => row === payload.toRow && col === payload.toCol,
  );

  if (!isValidDestination) {
    if (showToastOnError) {
      showToast('Destination is not a valid move.');
    }
    return null;
  }

  // A "move" onto the square the units are already on goes nowhere: nothing happens, as online
  // (applyMove in gameEngine.ts). A Marine riding a transport used to step off and back on, and
  // only offline was it then marked as moved for the turn.
  if (units.every((unit) => unit.row === payload.toRow && unit.col === payload.toCol)) {
    return null;
  }

  const movementAllowance = units.length === 1
    ? getMovementAllowance(units[0])
    : units.reduce(
      (slowest, unit) => Math.min(slowest, getMovementAllowance(unit)),
      Number.POSITIVE_INFINITY,
    );
  const distance = units.length === 1
    ? getShortestMoveDistanceForUnit(units[0], nextState, payload.toRow, payload.toCol)
    : getShortestMoveDistanceForGroup(units, nextState, payload.toRow, payload.toCol);
  const movedCarrierIds = new Set();
  const grantsAdmiralConvoyBonus =
    units.length > 1 && units.some((unit) => (unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded);
  const autoLandingAircraft = units.filter((unit) => unit.isAircraft && unit.type !== 'helicopter');
  const landingCarrierForGroup =
    units.length > 1 && units.every((unit) => unit.isAircraft) && autoLandingAircraft.length > 0
      ? getAvailableFriendlyCarrierForAircraftGroup(
          nextState,
          autoLandingAircraft,
          payload.toRow,
          payload.toCol,
        )
      : null;

  units.forEach((unit) => {
    const startedDocked = Boolean(unit.dockedOnCarrierId);
    if (canUnitReorient(unit)) {
      unit.facingDegrees = getMovementFacingDegrees(unit.row, unit.col, payload.toRow, payload.toCol);
    }
    if (unit.dockedOnCarrierId) {
      unit.dockedOnCarrierId = undefined;
    }

    if (unit.transportedByUnitId) {
      if (unit.type === 'seal') {
        clearSealTransportLink(nextState, unit);
      } else {
        unit.transportedByUnitId = undefined;
      }
    }

    unit.row = payload.toRow;
    unit.col = payload.toCol;

    if (getCarrierAircraftCapacity(unit) > 0) {
      movedCarrierIds.add(unit.id);
    }

    const usesSplitMove = unit.isAircraft || canUnitSplitMove(unit);
    if (units.length === 1 && usesSplitMove) {
      const landingCarrier =
        unit.type === 'helicopter'
          ? null
          : getAvailableFriendlyCarrierForAircraft(
              nextState,
              unit,
              payload.toRow,
              payload.toCol,
            );
      const remainingAfterMove = Math.max(movementAllowance - distance, 0);
      const aircraftActionsAfterMove = unit.isAircraft
        ? getAircraftActionsUsed(unit) + (startedDocked ? 1 : 0) + (landingCarrier ? 1 : 0)
        : 0;

      if (unit.isAircraft && landingCarrier) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.dockedOnCarrierId = landingCarrier.id;
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else if (unit.isAircraft) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.hasActed = aircraftActionsAfterMove >= 2 && remainingAfterMove <= 0;
        unit.remainingMove = remainingAfterMove;
        unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
      } else if (unit.aircraftActionStage === 'attacked' && remainingAfterMove <= 0) {
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else {
        unit.hasActed = false;
        unit.remainingMove = remainingAfterMove;
        unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
      }
    } else if (units.length > 1) {
      const remainingAfterMove = Math.max(getMovementAllowance(unit) - distance, 0);
      const aircraftActionsAfterMove = unit.isAircraft
        ? getAircraftActionsUsed(unit) +
          (startedDocked ? 1 : 0) +
          (unit.type !== 'helicopter' && landingCarrierForGroup ? 1 : 0)
        : 0;
      if (unit.isAircraft && unit.type !== 'helicopter' && landingCarrierForGroup) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.dockedOnCarrierId = landingCarrierForGroup.id;
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else if (unit.isAircraft) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.hasActed = aircraftActionsAfterMove >= 2 && remainingAfterMove <= 0;
        unit.remainingMove = remainingAfterMove;
        unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
      } else if (unit.aircraftActionStage === 'attacked' && remainingAfterMove <= 0) {
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else {
        unit.hasActed = Boolean(unit.attackedThisTurn);
        // A split mover (the SWCC) keeps a 0 left, as after a move on its own: with no number its
        // full move would come back and it could sail again this turn.
        unit.remainingMove = remainingAfterMove > 0 || usesSplitMove ? remainingAfterMove : undefined;
        if (usesSplitMove) {
          unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
        }
      }
      unit.movedThisTurn = remainingAfterMove <= 0;
      unit.convoyAttackBonus = grantsAdmiralConvoyBonus && isNavalShipType(unit);
    } else {
      const remainingAfterMove = typeof unit.remainingMove === 'number'
        ? Math.max(unit.remainingMove - distance, 0)
        : 0;
      unit.movedThisTurn = remainingAfterMove <= 0;
      unit.hasActed = Boolean(unit.attackedThisTurn);
      unit.remainingMove = remainingAfterMove > 0 ? remainingAfterMove : undefined;
      unit.convoyAttackBonus = grantsAdmiralConvoyBonus && isNavalShipType(unit);
    }
  });

  if (movedCarrierIds.size > 0) {
    nextState.units.forEach((unit) => {
      if (unit.dockedOnCarrierId && movedCarrierIds.has(unit.dockedOnCarrierId)) {
        unit.row = payload.toRow;
        unit.col = payload.toCol;
      }
      if (unit.type === 'flag_bridge' && unit.bridgeForUnitId && movedCarrierIds.has(unit.bridgeForUnitId)) {
        unit.row = payload.toRow;
        unit.col = payload.toCol;
      }
    });
  }

  units.forEach((unit) => {
    nextState.units.forEach((candidate) => {
      if (candidate.transportedByUnitId === unit.id) {
        candidate.row = payload.toRow;
        candidate.col = payload.toCol;
        // A Marine Squad carrying a flag takes it along aboard (the flag sits on its carrier's square).
        syncCarriedFlagToUnit(nextState, candidate);
      }
    });
  });

  if (units.length === 1) {
    nextState.log.push(
      `Player ${units[0].owner} ${units[0].type} moved from (${originRow}, ${originCol}) to (${payload.toRow}, ${payload.toCol}).`,
    );
  } else {
    nextState.log.push(
      `Player ${units[0].owner} moved ${units.length} units from (${originRow}, ${originCol}) to (${payload.toRow}, ${payload.toCol}).`,
    );
  }

  const postMoveState = applyPostMoveEffects(nextState, mover);
  resolveMineTriggerAtTile(postMoveState, payload.toRow, payload.toCol, units);
  resolveSealPickup(postMoveState, units);
  resolveMarineEmbark(postMoveState, units);
  resolveAircraftEmbark(postMoveState, units);
  resolveFlagInteractions(postMoveState, units);
  WorldMap.applyTroopCaptures(postMoveState, units, areOwnersAllied);
  NavalExtras.applyMarineLandings(postMoveState, units, WorldMap.isWorldState(postMoveState));
  WorldMap.consolidateTroops(postMoveState, areOwnersAllied);
  updateWinner(postMoveState);
  return postMoveState;
}

function applyLocalMove(payload) {
  if (payload?.keepUndo && localUndoMoveState && localControlledPlayerNumbers.includes(currentGameState.activePlayer)) {
    // Part of a batch (landing a whole army): undo goes back to before the first move.
  } else if (localControlledPlayerNumbers.includes(currentGameState.activePlayer)) {
    setLocalUndoMoveState(currentGameState);
  } else {
    clearLocalUndoMove();
  }
  const postMoveState = resolveMoveOnState(currentGameState, payload, {
    showToastOnError: true,
  });

  if (!postMoveState) {
    clearLocalUndoMove();
    return;
  }

  clearSelectionState();
  applyLocalResolvedState(postMoveState, { preserveUndoMove: true });
}

function resolveAttackOnState(state, payload, options = {}) {
  const attackerIds = Array.isArray(payload.attackerIds) ? payload.attackerIds : [];
  // Several attackers resolve one after another: each fires, then the target returns
  // fire on that attacker, then the next one goes. Once the target is gone, the rest
  // hold their fire (and keep their attack).
  if (attackerIds.length > 1 && !options.chainStep) {
    let chained = null;
    for (const attackerId of attackerIds) {
      const from = chained || state;
      const live = from.units.find((unit) => unit.id === payload.targetId);
      if (!live || live.hp <= 0 || from.winner) break;
      if (!from.units.some((unit) => unit.id === attackerId)) continue;
      const next = resolveAttackOnState(from, { ...payload, attackerIds: [attackerId] }, {
        ...options,
        chainStep: true,
        keepCredits: Boolean(chained),
        showToastOnError: options.showToastOnError !== false && !chained,
      });
      if (next) chained = next;
    }
    return chained;
  }
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  const activePlayer = options.activePlayer ?? state.activePlayer;
  const showToastOnError = options.showToastOnError !== false;
  let attackers = attackerIds
    .map((attackerId) => nextState.units.find((candidate) => candidate.id === attackerId))
    .filter((unit) => Boolean(unit));
  const target = nextState.units.find((candidate) => candidate.id === payload.targetId);
  const requestedAttackMode = attackers[0]?.type === 'battleship'
    ? getBattleshipResolvedAttackMode(payload.attackMode)
    : BATTLESHIP_ATTACK_MODES.unit;

  if (attackers.length === 0 || attackers.length !== attackerIds.length || !target) {
    if (showToastOnError) {
      showToast('Attack payload is invalid.');
    }
    return null;
  }

  // World map: troops against troops fight a Risk battle (3 attack dice vs 2, ties to the defender).
  if (WorldMap.isRiskBattle(attackers[0], target, nextState)) {
    if (nextState.phase !== 'action' || attackers[0].owner !== activePlayer) {
      if (showToastOnError) showToast('Attacks are only available during your action phase.');
      return null;
    }
    const result = WorldMap.resolveRiskBattle(nextState, attackers[0].id, target.id, payload.attackMode === 'risk_round' ? 'round' : 'blitz', areOwnersAllied);
    if (result.error) {
      if (showToastOnError) showToast(result.error);
      return null;
    }
    updateWinner(nextState);
    return nextState;
  }

  const [origin] = attackers;
  const sameTile = attackers.every((unit) => unit.row === origin.row && unit.col === origin.col);
  const allValidAttackers = attackers.every((unit) => {
    const distance = getDistance(unit.row, unit.col, target.row, target.col);

    return (
      unit.owner === activePlayer &&
      canUnitInitiateManualAttack(unit) &&
      canAttackTarget(unit, target, nextState) &&
      getUnitAttackDice(unit, target, nextState) > 0 &&
      distance <= getUnitAttackRange(unit, target, nextState)
    );
  });

    if (!sameTile || !allValidAttackers || areOwnersAllied(nextState, target.owner, activePlayer)) {
      if (showToastOnError) {
        showToast('Attackers must belong to you, be ready to act, and be in range.');
      }
      return null;
    }

    if (isDockProtectedByTower(target, nextState)) {
      if (showToastOnError) {
        showToast('Destroy the island tower before attacking the harbor.');
      }
      nextState.log.push(
        `Player ${target.owner} dock at (${target.row}, ${target.col}) is protected by a tower.`,
      );
      return nextState;
    }

  // Air-defense cruisers (radar range 2) and F-22s on patrol (the attacked square or one
  // next to it) fire at incoming aircraft before the strike lands.
  const downedByIntercept = NavalExtras.interceptAircraft(
    nextState,
    attackers,
    (a, b) => !areOwnersAllied(nextState, a, b),
    consumeAircraftFlareIfNeeded,
    (cruiser, aircraft) => queueProjectileAnimation(nextState, {
      type: NavalExtras.getInterceptProjectile(cruiser),
      attackerRow: cruiser.row,
      attackerCol: cruiser.col,
      targetRow: aircraft.row,
      targetCol: aircraft.col,
      attackerOwner: cruiser.owner,
      targetOwner: aircraft.owner,
      sequenceIndex: 0,
      sequenceCount: 1,
    }),
    undefined,
    target,
  );
  if (downedByIntercept.size > 0) {
    removeDestroyedUnits(nextState);
    attackers = attackers.filter((unit) => !downedByIntercept.has(unit.id));
    if (attackers.length === 0) {
      updateWinner(nextState);
      return nextState;
    }
  }

  if (!options.keepCredits) delete nextState.attackCredits;
  // Attackers that actually fired (a gun volley stops once the target is gone).
  let firedAttackerIds = null;
  const primaryAttacker = attackers[0];
  let damageForTarget = 0;
  let primaryTargetInfected = false;
  queueNormalAttackProjectiles(nextState, attackers, primaryAttacker, target, requestedAttackMode);

  if (primaryAttacker.type === 'battleship' && requestedAttackMode !== BATTLESHIP_ATTACK_MODES.unit) {
    const modeTargets = getBattleshipModeTargets(nextState, primaryAttacker, target, requestedAttackMode);
    const extraPrimaryDie = getUnitAttackDice(primaryAttacker, target, nextState) - (currentUnitRules?.[primaryAttacker.type]?.attackDice || 0);
    nextState.log.push(
      `Player ${primaryAttacker.owner} used ${requestedAttackMode.replace('battleship_', '')} targeting with ${primaryAttacker.type}.`,
    );
    modeTargets.forEach((modeTarget, index) => {
      if (modeTarget.hp > 0 && modeTarget.owner !== primaryAttacker.owner) {
        const label = index === 0 ? 'Primary die' : `Splash die ${index}`;
        const originalOwner = modeTarget.owner;
        applySingleDieAttackToTarget(nextState, primaryAttacker, modeTarget, label);
        const infected = infectTargetIfZombieKill(nextState, primaryAttacker, modeTarget);
        if (infected && modeTarget.id === target.id) {
          primaryTargetInfected = true;
        }
        if (infected) {
          nextState.log.push(`Player ${primaryAttacker.owner} infected Player ${originalOwner} ${modeTarget.type}.`);
        }
      }
    });
    for (let extraIndex = 0; extraIndex < extraPrimaryDie; extraIndex += 1) {
      const refreshedPrimaryTarget = nextState.units.find((unit) => unit.id === target.id);
      if (refreshedPrimaryTarget?.hp > 0 && refreshedPrimaryTarget.owner !== primaryAttacker.owner) {
        const originalOwner = refreshedPrimaryTarget.owner;
        applySingleDieAttackToTarget(
          nextState,
          primaryAttacker,
          refreshedPrimaryTarget,
          extraPrimaryDie === 1 ? 'Bonus die' : `Bonus die ${extraIndex + 1}`,
        );
        if (infectTargetIfZombieKill(nextState, primaryAttacker, refreshedPrimaryTarget)) {
          primaryTargetInfected = true;
          nextState.log.push(`Player ${primaryAttacker.owner} infected Player ${originalOwner} ${refreshedPrimaryTarget.type}.`);
        }
      }
    }
  } else if (primaryAttacker.type === 'stealth_bomber') {
    const modeTargets = getStealthBomberModeTargets(nextState, primaryAttacker, target);
    nextState.log.push(
      `Player ${primaryAttacker.owner} used convoy bombing with ${primaryAttacker.type}.`,
    );
    modeTargets.forEach((modeTarget, index) => {
      if (modeTarget.hp > 0 && modeTarget.owner !== primaryAttacker.owner) {
        const originalOwner = modeTarget.owner;
        applySingleDieAttackToTarget(nextState, primaryAttacker, modeTarget, `Attack roll ${index + 1}`);
        const infected = infectTargetIfZombieKill(nextState, primaryAttacker, modeTarget);
        if (infected && modeTarget.id === target.id) {
          primaryTargetInfected = true;
        }
        if (infected) {
          nextState.log.push(`Player ${primaryAttacker.owner} infected Player ${originalOwner} ${modeTarget.type}.`);
        }
      }
    });
  } else {
    // Each attacker fires in turn and its hits land before the next one rolls:
    // an escort that sinks stops soaking, and each ship gets credit for its own hits.
    const totalAttackDice = attackers.reduce(
      (sum, attacker) => sum + getUnitAttackDice(attacker, target, nextState),
      0,
    );
    const targetHpBeforeAttack = target.hp;
    firedAttackerIds = [];
    let rollNumber = 0;

    nextState.log.push(
      `Player ${primaryAttacker.owner} attacks Player ${target.owner} ${target.type} with ${totalAttackDice} ${totalAttackDice === 1 ? 'die' : 'dice'}.`,
    );

    for (const attacker of attackers) {
      if (target.hp <= 0 || primaryTargetInfected) break;
      const dice = getUnitAttackDice(attacker, target, nextState);
      if (dice <= 0) continue;
      firedAttackerIds.push(attacker.id);
      const hitChance = getAttackHitChance(attacker, target);
      let hits = 0;
      for (let index = 0; index < dice; index += 1) {
        rollNumber += 1;
        const roll = Math.random();
        const isHit = roll >= hitChance;
        if (isHit) {
          hits += 1;
        } else {
          queueMissTileEffect(nextState, target.row, target.col);
        }
        nextState.log.push(`Attack roll ${rollNumber}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);
      }
      // Missiles that miss a surface ship were shot down by its defences.
      const misses = dice - hits;
      if (misses > 0 && NavalExtras.hasShipRadar(target) && !target.dockedOnCarrierId &&
        (attacker.isAircraft || (isNavalShipType(attacker) && getUnitAttackRange(attacker, target, nextState) > 1))) {
        nextState.log.push(`Defensive fire: the ${target.type} intercepted ${misses} incoming missile${misses === 1 ? '' : 's'}.`);
      }
      if (hits === 0) continue;

      const tileBefore = new Map(
        getTileUnits(nextState, target.row, target.col)
          .filter((unit) => unit.owner === target.owner && unit.hp > 0)
          .map((unit) => [unit.id, unit.hp]),
      );
      damageForTarget = NavalExtras.soakHitsWithEscorts(nextState, target, hits, {
        includeTarget: true,
        onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} damage.`),
      });
      if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
        target.hp -= damageForTarget;
      }
      NavalExtras.recordAttackCredit(nextState, attacker.id, tileBefore, new Map(nextState.units.map((unit) => [unit.id, unit])));

      const originalOwner = target.owner;
      if (infectTargetIfZombieKill(nextState, attacker, target)) {
        primaryTargetInfected = true;
        nextState.log.push(`Player ${attacker.owner} ${attacker.type} infected Player ${originalOwner} ${target.type}.`);
      }
    }

    if (!primaryTargetInfected) {
      nextState.log.push(
        `Player ${primaryAttacker.owner} ${primaryAttacker.type} attacked Player ${target.owner} ${target.type} for ${Math.max(0, targetHpBeforeAttack - Math.max(0, target.hp))} damage.`,
      );
    }
  }

  if (target.hp <= 0 && !primaryTargetInfected) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  if (
    isPirateOwner(target.owner, target.type) &&
    !nextState.units.some((unit) => unit.id === payload.targetId) &&
    isHumanPlayerOwner(primaryAttacker.owner)
  ) {
    awardPirateKillPoint(nextState, primaryAttacker.owner);
    updateWinner(nextState);
  }

  const survivingTarget = nextState.units.find((unit) => unit.id === payload.targetId);
  // World map: if aircraft killed a troop, a comrade in that territory avenges it.
  const avenger = survivingTarget ? null : WorldMap.findAvenger(nextState, primaryAttacker, target, areOwnersAllied,
    (unit, attacker) => getCounterattackDice(unit) > 0 && canUnitCounterattackAgainst(unit, attacker, nextState));
  const counterUnit = survivingTarget ? target : avenger;
  const canCounterattack = Boolean(avenger) || isInCounterReach(primaryAttacker, target, nextState);
  const noCounterattack =
    !counterUnit ||
    primaryTargetInfected ||
    !canUnitCounterattackAgainst(counterUnit, primaryAttacker, nextState) ||
    !canCounterattack;

  if (noCounterattack) {
    if (survivingTarget) {
      if (!canCounterattack) {
        nextState.log.push('Counterattack: none (attacker out of range).');
      } else {
        nextState.log.push('Counterattack: none.');
      }
    } else {
      nextState.log.push('Counterattack: defender destroyed.');
    }
  } else {
    if (avenger) {
      nextState.log.push(`Counterattack: a ${avenger.type === 'marine_raider' ? 'Raider' : 'Marine'} in the same territory fires back to avenge the fallen.`);
    }
    const counterRoll = Math.random();
    const counterHit = counterRoll >= getCounterattackHitChance(counterUnit, nextState);
    const updatedPrimaryAttacker = nextState.units.find((unit) => unit.id === primaryAttacker.id);

    nextState.log.push(
      `Counterattack roll: ${counterHit ? 'hit' : 'miss'} (${counterRoll.toFixed(2)}).`,
    );

    if (counterHit && updatedPrimaryAttacker) {
      if (consumeAircraftFlareIfNeeded(nextState, updatedPrimaryAttacker, 1)) {
        nextState.log.push(
          `Counterattack: Player ${counterUnit.owner} ${counterUnit.type} forced Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} to burn flares.`,
        );
      } else {
        updatedPrimaryAttacker.hp -= 1;
        nextState.log.push(
          `Counterattack: Player ${counterUnit.owner} ${counterUnit.type} hit Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} for 1 damage.`,
        );

        if (updatedPrimaryAttacker.hp <= 0) {
          nextState.log.push(
            `Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} was destroyed by counterattack.`,
          );
        }
      }
    } else {
      queueMissTileEffect(nextState, primaryAttacker.row, primaryAttacker.col);
      nextState.log.push('Counterattack: miss.');
    }

    removeDestroyedUnits(nextState);

    if (
      isPirateOwner(primaryAttacker.owner, primaryAttacker.type) &&
      updatedPrimaryAttacker &&
      !nextState.units.some((unit) => unit.id === updatedPrimaryAttacker.id) &&
      isHumanPlayerOwner(target.owner)
    ) {
      awardPirateKillPoint(nextState, target.owner);
      updateWinner(nextState);
    }
  }

  // Attackers that never got to fire (target already sunk) keep their attack.
  const spentAttackerIds = firedAttackerIds && firedAttackerIds.length ? firedAttackerIds : attackerIds;
  spentAttackerIds.forEach((attackerId) => {
    const attacker = nextState.units.find((unit) => unit.id === attackerId);
    if (!attacker) {
      return;
    }

    if (attacker.isAircraft) {
      const remainingMove = typeof attacker.remainingMove === 'number'
        ? attacker.remainingMove
        : getMovementAllowance(attacker);
      attacker.aircraftActionsUsed = getAircraftActionsUsed(attacker) + 1;
      attacker.hasActed = false;
      attacker.remainingMove = remainingMove;
      attacker.aircraftActionStage = 'attacked';
      if (attacker.aircraftActionsUsed >= getAircraftAttackLimit(attacker) && remainingMove <= 0) {
        attacker.hasActed = true;
      }
    } else if (canUnitSplitMove(attacker)) {
      attacker.hasActed = false;
      attacker.remainingMove = typeof attacker.remainingMove === 'number'
        ? attacker.remainingMove
        : getMovementAllowance(attacker);
      attacker.aircraftActionStage = 'attacked';
    } else {
      attacker.attackedThisTurn = true;
      attacker.hasActed = Boolean(attacker.movedThisTurn);
    }
  });

  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return nextState;
}

function applyLocalAttack(payload) {
  const nextState = resolveAttackOnState(currentGameState, payload, {
    activePlayer: currentGameState.activePlayer,
    showToastOnError: true,
  });

  if (!nextState) {
    return;
  }

  clearSelectionState();
  applyLocalResolvedState(nextState, { credit: { actorIds: payload.attackerIds, defenderId: payload.targetId } });
}

function applyLocalFireTorpedo(attackerId, targetId) {
  const nextState = cloneGameState(currentGameState);
  const previousState = cloneGameState(currentGameState);
  const attacker = nextState.units.find((unit) => unit.id === attackerId);
  const target = nextState.units.find((unit) => unit.id === targetId);

  if (!attacker || !target) {
    showToast('Torpedo target is invalid.');
    return;
  }

  if (!canUnitUseTorpedo(attacker) || !isValidTorpedoTarget(attacker, target, nextState)) {
    showToast('That torpedo shot is not available.');
    return;
  }

  nextState.log.push(`Player ${attacker.owner} fired a torpedo from ${attacker.type} at Player ${target.owner} ${target.type}.`);
  nextState.pendingProjectileAnimations = [
    ...(nextState.pendingProjectileAnimations || []),
    {
      type: 'torpedo',
      attackerRow: attacker.row,
      attackerCol: attacker.col,
      targetRow: target.row,
      targetCol: target.col,
      attackerOwner: attacker.owner,
      targetOwner: target.owner,
    },
  ];

  // Escorts soak the hits while afloat; whatever they can't take goes on to the target.
  const damageForTarget = NavalExtras.soakHitsWithEscorts(nextState, target, 2, {
    includeTarget: false,
    onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} torpedo damage.`),
  });

  if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
    target.hp -= damageForTarget;
  }

  const originalOwner = target.owner;
  const infectionOccurred = infectTargetIfZombieKill(nextState, attacker, target);
  nextState.log.push(
    infectionOccurred
      ? `Player ${attacker.owner} ${attacker.type} infected Player ${originalOwner} ${target.type} with a torpedo strike.`
      : `Player ${attacker.owner} ${attacker.type} torpedoed Player ${target.owner} ${target.type} for ${damageForTarget} damage.`,
  );

  if (target.hp <= 0 && !infectionOccurred) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  if (
    isPirateOwner(target.owner, target.type) &&
    !nextState.units.some((unit) => unit.id === targetId) &&
    isHumanPlayerOwner(attacker.owner)
  ) {
    awardPirateKillPoint(nextState, attacker.owner);
    updateWinner(nextState);
  }

  attacker.torpedoLoaded = false;
  attacker.attackedThisTurn = true;
  attacker.hasActed = Boolean(attacker.movedThisTurn);

  const survivingTarget = nextState.units.find((unit) => unit.id === targetId);
  nextState.log.push(survivingTarget ? 'Counterattack: none.' : 'Counterattack: defender destroyed.');

  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  clearSelectionState();
  applyLocalResolvedState(nextState, { credit: { actorIds: [attackerId], defenderId: null } });
}

function getAutoAttackTarget(attacker, state, targetedUnitIds = null, targetAssignmentCounts = null) {
  const attackableTargets = getAttackableTargets(attacker, state)
    .filter((target) => !isDockProtectedByTower(target, state));
  if (attackableTargets.length === 0) {
    return null;
  }

  const markedTargets = targetedUnitIds?.size
    ? attackableTargets.filter((target) => targetedUnitIds.has(target.id))
    : [];
  if (markedTargets.length > 0) {
    const closestMarkedDistance = Math.min(
      ...markedTargets.map((target) => getDistance(attacker.row, attacker.col, target.row, target.col)),
    );
    const closestMarkedTargets = markedTargets.filter(
      (target) => getDistance(attacker.row, attacker.col, target.row, target.col) === closestMarkedDistance,
    );
    const lowestMarkedHp = Math.min(...closestMarkedTargets.map((target) => target.hp));
    const weakestMarkedTargets = closestMarkedTargets.filter((target) => target.hp === lowestMarkedHp);
    const lowestAssignmentCount = Math.min(
      ...weakestMarkedTargets.map((target) => targetAssignmentCounts?.get(target.id) || 0),
    );
    const leastAssignedTargets = weakestMarkedTargets.filter(
      (target) => (targetAssignmentCounts?.get(target.id) || 0) === lowestAssignmentCount,
    );
    return leastAssignedTargets[Math.floor(Math.random() * leastAssignedTargets.length)] || null;
  }

  const closestDistance = Math.min(
    ...attackableTargets.map((target) => getDistance(attacker.row, attacker.col, target.row, target.col)),
  );
  const closestTargets = attackableTargets.filter(
    (target) => getDistance(attacker.row, attacker.col, target.row, target.col) === closestDistance,
  );
  const closestTileKeys = [...new Set(closestTargets.map((target) => getTileKey(target.row, target.col)))];
  const chosenTileKey = closestTileKeys[Math.floor(Math.random() * closestTileKeys.length)];
  const targetsOnChosenTile = closestTargets.filter(
    (target) => getTileKey(target.row, target.col) === chosenTileKey,
  );
  const highestNewHp = Math.max(...targetsOnChosenTile.map((target) => target.maxHp));
  const toughestTargets = targetsOnChosenTile.filter((target) => target.maxHp === highestNewHp);
  const lowestRemainingHp = Math.min(...toughestTargets.map((target) => target.hp));
  const finalists = toughestTargets.filter((target) => target.hp === lowestRemainingHp);
  return finalists[Math.floor(Math.random() * finalists.length)] || null;
}

function getAutoAttackers(state, player = state?.activePlayer, targetedUnitIds = null) {
  if (!state || state.phase !== 'action' || state.winner) {
    return [];
  }

  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      !unit.dockedOnCarrierId &&
      canUnitInitiateManualAttack(unit) &&
      Boolean(getAutoAttackTarget(unit, state, targetedUnitIds)),
  );
}

function resolveAutoAttackOnState(state, player) {
  let nextState = cloneGameState(state);
  const targetedUnitIds = new Set(pruneAutoAttackTargets(nextState, player));
  const targetAssignmentCounts = new Map();
  const attackerIds = getAutoAttackers(nextState, player, targetedUnitIds).map((unit) => unit.id);
  let attackCount = 0;

  attackerIds.forEach((attackerId) => {
    if (nextState.winner) {
      return;
    }

    const attacker = nextState.units.find((unit) => unit.id === attackerId);
    if (!attacker || !canUnitInitiateManualAttack(attacker)) {
      return;
    }

    const target = getAutoAttackTarget(attacker, nextState, targetedUnitIds, targetAssignmentCounts);
    if (!target) {
      return;
    }
    targetAssignmentCounts.set(target.id, (targetAssignmentCounts.get(target.id) || 0) + 1);

    const resolvedState = resolveAttackOnState(
      nextState,
      {
        attackerIds: [attacker.id],
        targetId: target.id,
        attackMode: BATTLESHIP_ATTACK_MODES.unit,
      },
      { activePlayer: player, showToastOnError: false },
    );
    if (resolvedState) {
      // Each volley credits its kills and damage, as a single attack does (veteran dice).
      NavalExtras.creditCombat(nextState, resolvedState, { actorIds: [attacker.id], defenderId: target.id });
      nextState = resolvedState;
      attackCount += 1;
    }
  });

  return { state: nextState, attackCount };
}

function applyLocalAutoAttack() {
  const result = resolveAutoAttackOnState(currentGameState, currentGameState.activePlayer);
  if (result.attackCount === 0) {
    showToast('No units currently have an enemy in range.');
    return;
  }

  clearSelectionState();
  clearLocalUndoMove();
  applyLocalResolvedState(result.state);
}

function applyLocalToggleSubmarineSubmerged(unitId, submerged) {
  const nextState = cloneGameState(currentGameState);
  const submarine = nextState.units.find((unit) => unit.id === unitId);

  if (!submarine || submarine.type !== 'submarine') {
    showToast('That submarine is not available.');
    return;
  }

  if (submarine.attackedThisTurn) {
    showToast('That submarine already used its attack action this turn.');
    return;
  }

  if (submerged && submarine.carryingFlagOwner) {
    showToast('A submarine carrying a flag cannot submerge.');
    return;
  }

  if (Boolean(submarine.submerged) === submerged) {
    showToast(submerged ? 'That submarine is already submerged.' : 'That submarine is already resurfaced.');
    return;
  }

  submarine.submerged = submerged;
  submarine.attackedThisTurn = true;
  submarine.hasActed = Boolean(submarine.movedThisTurn);

  nextState.log.push(
    `Player ${submarine.owner} ${submerged ? 'submerged' : 'resurfaced'} a submarine at (${submarine.row}, ${submarine.col}).`,
  );

  clearSelectionState();
  applyLocalResolvedState(nextState);
}

/** Emissions control: switch a ship's radar (free, once per turn, not logged). */
function applyLocalSetShipRadar(unitId, on) {
  const nextState = cloneGameState(currentGameState);
  const ship = nextState.units.find((unit) => unit.id === unitId);
  if (!ship || !NavalExtras.hasShipRadar(ship)) {
    showToast('That ship has no radar.');
    return;
  }
  if (!NavalExtras.canSwitchRadar(nextState, ship)) {
    showToast('Radar can only be switched once per turn.');
    return;
  }
  if (!NavalExtras.setRadar(nextState, ship, on)) {
    return;
  }
  applyLocalResolvedState(nextState);
}

function applyLocalSetHelicopterLanded(unitId, landed) {
  const nextState = cloneGameState(currentGameState);
  const helicopter = nextState.units.find((unit) => unit.id === unitId);

  if (!helicopter || helicopter.type !== 'helicopter' || helicopter.owner !== nextState.activePlayer) {
    showToast('That helicopter is not available.');
    return;
  }

  if (nextState.phase !== 'action') {
    showToast('Helicopters land and take off during the action phase.');
    return;
  }

  const actionsUsed = getAircraftActionsUsed(helicopter);
  if (actionsUsed >= 2) {
    showToast('That helicopter has already used both aircraft actions this turn.');
    return;
  }

  if (Boolean(helicopter.dockedOnCarrierId) === landed) {
    showToast(landed ? 'That helicopter is already landed.' : 'That helicopter is already hovering.');
    return;
  }

  if (landed) {
    const host = getAvailableFriendlyCarrierForAircraft(
      nextState,
      helicopter,
      helicopter.row,
      helicopter.col,
    );
    if (!host) {
      showToast('There is no compatible friendly ship with room for that helicopter here.');
      return;
    }

    helicopter.dockedOnCarrierId = host.id;
    helicopter.row = host.row;
    helicopter.col = host.col;
    helicopter.aircraftActionsUsed = actionsUsed + 1;
    helicopter.hasActed = true;
    helicopter.remainingMove = undefined;
    helicopter.aircraftActionStage = undefined;
    nextState.log.push(
      `Player ${helicopter.owner} landed a helicopter on ${UNIT_LABELS[host.type] || host.type} at (${host.row}, ${host.col}).`,
    );
  } else {
    const host = nextState.units.find((unit) => unit.id === helicopter.dockedOnCarrierId);
    helicopter.dockedOnCarrierId = undefined;
    helicopter.aircraftActionsUsed = actionsUsed + 1;
    helicopter.hasActed = false;
    helicopter.remainingMove = getMovementAllowance(helicopter);
    helicopter.aircraftActionStage = helicopter.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
    nextState.log.push(
      `Player ${helicopter.owner} launched a helicopter${host ? ` from ${UNIT_LABELS[host.type] || host.type}` : ''} at (${helicopter.row}, ${helicopter.col}).`,
    );
  }

  clearSelectionState();
  clearLocalUndoMove();
  applyLocalResolvedState(nextState);
}

/** Spends a unit's attack for the turn (aircraft and split movers keep moving). */
function markLocalUnitAttacked(attacker) {
  if (attacker.isAircraft) {
    const remainingMove = typeof attacker.remainingMove === 'number' ? attacker.remainingMove : getMovementAllowance(attacker);
    attacker.aircraftActionsUsed = getAircraftActionsUsed(attacker) + 1;
    attacker.hasActed = false;
    attacker.remainingMove = remainingMove;
    attacker.aircraftActionStage = 'attacked';
    if (attacker.aircraftActionsUsed >= getAircraftAttackLimit(attacker) && remainingMove <= 0) attacker.hasActed = true;
  } else if (canUnitSplitMove(attacker)) {
    attacker.hasActed = false;
    attacker.remainingMove = typeof attacker.remainingMove === 'number' ? attacker.remainingMove : getMovementAllowance(attacker);
    attacker.aircraftActionStage = 'attacked';
  } else {
    attacker.attackedThisTurn = true;
    attacker.hasActed = Boolean(attacker.movedThisTurn);
  }
}

function getSpecialWeaponContext(state) {
  return {
    isEnemy: (a, b) => !areOwnersAllied(state, a, b),
    isVisible: (owner, unit) => isUnitVisibleToOwner(state, owner, unit),
    isStealthBlocked: (attacker, target) => isStealthShotBlocked(attacker, target, state),
    canAttackNow: (unit) => canUnitInitiateManualAttack(unit),
    hitChance: (attacker, target) => getAttackHitChance(attacker, target),
    consumeFlare: (s, unit, damage) => consumeAircraftFlareIfNeeded(s, unit, damage),
    removeDestroyed: (s) => removeDestroyedUnits(s),
    markAttacked: (_s, unit) => markLocalUnitAttacked(unit),
    random: () => Math.random(),
    isZombie: (owner) => isZombieOwner(state, owner),
    infect: (s, actor, target) => infectTargetIfZombieKill(s, actor, target),
  };
}

/** Cruiser SM-6, F/A-18 Harpoon, B-2 JASSM or F-35 sensor link. */
function applyLocalFireSpecial(actorId, targetId) {
  if (!currentGameState) return;
  if (!isLocalMode()) {
    ensureSocket().emit('fire_special', { actorId, targetId });
    return;
  }
  const nextState = cloneGameState(currentGameState);
  const error = NavalExtras.fireSpecial(nextState, actorId, targetId, getSpecialWeaponContext(nextState));
  if (error) {
    showToast(error);
    return;
  }
  updateWinner(nextState);
  const actor = nextState.units.find((unit) => unit.id === actorId);
  // The salvo stays armed while SM-6s remain for a second target.
  const weapon = NavalExtras.getSpecialWeapon(actor);
  if (!(weapon?.salvo && actor.specialCharges > 0)) clearPendingSpecialWeaponAction();
  applyLocalResolvedState(nextState);
}

function applyLocalBuySpecial(unitId) {
  if (!currentGameState) return;
  if (!isLocalMode()) {
    ensureSocket().emit('buy_special', { unitId });
    return;
  }
  const player = currentGameState.activePlayer;
  const shipyard = getBuildAnchorForPlayer(player);
  const unit = currentGameState.units.find((candidate) => candidate.id === unitId);
  const weapon = NavalExtras.getSpecialWeapon(unit);
  if (currentGameState.phase !== 'build' || !shipyard || !unit || !weapon || unit.owner !== player ||
    unit.row !== shipyard.row || unit.col !== shipyard.col || (unit.specialCharges || 0) >= weapon.charges) {
    showToast('Nothing at your shipyard needs that reload.');
    return;
  }
  if (currentGameState.players[player].bank < weapon.reloadCost) {
    showToast('Not enough resources.');
    return;
  }
  const nextState = cloneGameState(currentGameState);
  nextState.players[player].bank -= weapon.reloadCost;
  nextState.units.find((candidate) => candidate.id === unitId).specialCharges = weapon.charges;
  nextState.log.push(`Player ${player} reloaded the ${weapon.label} on ${unit.type} at the shipyard.`);
  applyLocalResolvedState(nextState);
}

function applyLocalFireTomahawk(attackerId, targetId) {
  const nextState = cloneGameState(currentGameState);
  const previousState = cloneGameState(currentGameState);
  const attacker = nextState.units.find((unit) => unit.id === attackerId);
  const target = nextState.units.find((unit) => unit.id === targetId);

  if (!attacker || !target) {
    showToast('Tomahawk target is invalid.');
    return;
  }

  if (!canUnitUseTomahawk(attacker) || !isValidTomahawkTarget(attacker, target, nextState)) {
    showToast('That Tomahawk shot is not available.');
    return;
  }

  if (isDockProtectedByTower(target, nextState)) {
    showToast('Destroy the island tower before attacking the harbor.');
    nextState.log.push(
      `Player ${target.owner} dock at (${target.row}, ${target.col}) is protected by a tower.`,
    );
    applyLocalResolvedState(nextState);
    return;
  }

  nextState.log.push(`Player ${attacker.owner} fired a Tomahawk missile from ${attacker.type} at Player ${target.owner} ${target.type}.`);
  nextState.pendingProjectileAnimations = [
    ...(nextState.pendingProjectileAnimations || []),
    {
      type: 'tomahawk',
      attackerRow: attacker.row,
      attackerCol: attacker.col,
      targetRow: target.row,
      targetCol: target.col,
      attackerOwner: attacker.owner,
      targetOwner: target.owner,
    },
  ];

  // Escorts soak the hits while afloat; whatever they can't take goes on to the target.
  const damageForTarget = NavalExtras.soakHitsWithEscorts(nextState, target, 2, {
    includeTarget: false,
    onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} missile damage.`),
  });

  if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
    target.hp -= damageForTarget;
  }

  const originalOwner = target.owner;
  const infectionOccurred = infectTargetIfZombieKill(nextState, attacker, target);
  nextState.log.push(
    infectionOccurred
      ? `Player ${attacker.owner} ${attacker.type} infected Player ${originalOwner} ${target.type} with a Tomahawk strike.`
      : `Player ${attacker.owner} ${attacker.type} hit Player ${target.owner} ${target.type} with a Tomahawk for ${damageForTarget} damage.`,
  );

  if (target.hp <= 0 && !infectionOccurred) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  if (
    isPirateOwner(target.owner, target.type) &&
    !nextState.units.some((unit) => unit.id === targetId) &&
    isHumanPlayerOwner(attacker.owner)
  ) {
    awardPirateKillPoint(nextState, attacker.owner);
    updateWinner(nextState);
  }

  attacker.tomahawkCharges = Math.max((attacker.tomahawkCharges || 1) - 1, 0);
  attacker.tomahawkLoaded = attacker.tomahawkCharges > 0;
  attacker.attackedThisTurn = true;
  attacker.hasActed = Boolean(attacker.movedThisTurn);

  const survivingTarget = nextState.units.find((unit) => unit.id === targetId);
  nextState.log.push(survivingTarget ? 'Counterattack: none.' : 'Counterattack: defender destroyed.');

  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  clearSelectionState();
  applyLocalResolvedState(nextState, { credit: { actorIds: [attackerId], defenderId: null } });
}

function chooseMineTriggerUnit(units) {
  const surfaceShips = (units || []).filter(
    (unit) => !unit.isAircraft && unit.type !== 'submarine' && unit.type !== 'mine',
  );
  return surfaceShips.find((unit) => unit.type === 'destroyer') || surfaceShips[0] || null;
}

function resolveMineTriggerAtTile(state, row, col, enteringUnits) {
  const mine = getTileUnits(state, row, col).find((unit) => unit.type === 'mine');
  if (!mine) {
    return;
  }

  const triggerUnit = chooseMineTriggerUnit(enteringUnits);
  if (!triggerUnit) {
    return;
  }

  const mineOwner = mine.owner;
  const destroyedTargetId = triggerUnit.id;

  triggerUnit.hp -= 3;
  mine.hp = 0;
  state.log.push(`A mine at (${row}, ${col}) exploded under Player ${triggerUnit.owner} ${triggerUnit.type} for 3 damage.`);
  removeDestroyedUnits(state);

  if (
    isPirateOwner(triggerUnit.owner, triggerUnit.type) &&
    !state.units.some((unit) => unit.id === destroyedTargetId) &&
    isHumanPlayerOwner(mineOwner)
  ) {
    awardPirateKillPoint(state, mineOwner);
    updateWinner(state);
  }
}

function applyLocalPlaceMine(attackerId, row, col) {
  const nextState = cloneGameState(currentGameState);
  const attacker = nextState.units.find((unit) => unit.id === attackerId);

  if (!attacker) {
    showToast('Mine placement ship is invalid.');
    return;
  }

  if (!canPlaceMineAt(attacker, row, col, nextState)) {
    showToast('That mine placement is not available.');
    return;
  }

  const mine = createUnitFromRules(nextState, attacker.owner, 'mine', row, col, true);
  mine.hasActed = true;
  mine.movedThisTurn = true;
  mine.attackedThisTurn = true;
  nextState.units.push(mine);

  attacker.mineLoaded = false;
  attacker.attackedThisTurn = true;
  attacker.hasActed = Boolean(attacker.movedThisTurn);
  nextState.log.push(`Player ${attacker.owner} placed a mine from ${attacker.type} at (${row}, ${col}).`);

  updateWinner(nextState);
  clearSelectionState();
  applyLocalResolvedState(nextState);
}

function findShortestGridDistanceToShipyard(startRow, startCol, shipyard, state) {
  const queue = [{ row: startRow, col: startCol, distance: 0 }];
  const visited = new Set([`${startRow},${startCol}`]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      continue;
    }

    if (current.row === shipyard.row && current.col === shipyard.col) {
      return current.distance;
    }

    getOrthogonalNeighbors(current.row, current.col, state).forEach((neighbor) => {
      const key = `${neighbor.row},${neighbor.col}`;
      if (visited.has(key)) {
        return;
      }

      visited.add(key);
      queue.push({
        row: neighbor.row,
        col: neighbor.col,
        distance: current.distance + 1,
      });
    });
  }

  return Number.POSITIVE_INFINITY;
}

function resolveSupplyChain(playerNumber, state) {
  const nextState = cloneGameState(state);
  const dockedIslands = nextState.islands.filter(
    (island) => island.owner === playerNumber && island.hasDock,
  );
  dockedIslands.forEach((island) => {
    if (island.storedResources > 0) {
      nextState.players[playerNumber].bank += island.storedResources;
      island.storedResources = 0;
    }
  });

  return nextState;
}

function applyResourcePhase(state, player) {
  let nextState = cloneGameState(state);
  updateHarborTownShipyardControl(nextState);
  nextState = resolveHarborTownSailboatDrift(nextState);
  nextState = resolveArcticIcebergDrift(nextState);
  if (isPirateKillerMode(nextState)) {
    nextState = resolvePirateTurn(nextState);
    updateWinner(nextState);
    if (nextState.winner) {
      return nextState;
    }
  }
  autoLoadLooseSealsForPlayer(nextState, player);
  autoLoadLooseMarinesForPlayer(nextState, player);
  autoLoadLooseAircraftForPlayer(nextState, player);
  if (isSmearEngineerMode(nextState)) {
    const carrier = nextState.units.find((unit) => unit.owner === player && unit.carryingFlagOwner === 'engineer');
    if (carrier) {
      nextState.flagPoints = nextState.flagPoints ?? createPlayerScoreRecord(getPlayerNumbersFromState(nextState));
      nextState.flagPoints[player] += 1;
      nextState.log.push(
        `Player ${player} earned 1 Engineer Point (${nextState.flagPoints[player]}/5).`,
      );
      updateWinner(nextState);
      if (nextState.winner) {
        return nextState;
      }
    }
  }
  if (isKingOfTheHillMode(nextState) && nextState.hill) {
    const controller = getHillController(nextState);
      if (controller === player) {
        nextState.hillPoints = nextState.hillPoints ?? createPlayerScoreRecord(getPlayerNumbersFromState(nextState));
        nextState.hillPoints[player] += 1;
        nextState.log.push(
          `Player ${player} earned 1 Hill Point (${nextState.hillPoints[player]}/${nextState.hill.pointsToWin}).`,
        );
        updateWinner(nextState);
        if (nextState.winner) {
          return nextState;
        }
      }
    }

    const hasShipyard = nextState.shipyards?.some((shipyard) => areOwnersAllied(nextState, shipyard.player, player));
    if (hasShipyard) {
      nextState.players[player].bank += currentConfig.shipyardIncomePerTurn;
      nextState.log.push(
        `Player ${player} gained ${currentConfig.shipyardIncomePerTurn} shipyard income.`,
      );
    }

  nextState.islands.forEach((island) => {
    if (island.owner === player && island.hasDock) {
      island.storedResources += island.value;
    }
  });

    nextState = resolveSupplyChain(player, nextState);
    // World map: whole continents earn Marines to place, as in Risk.
    WorldMap.grantContinentBonus(nextState, player, null, areOwnersAllied);
    WorldMap.consolidateTroops(nextState, areOwnersAllied);
    if (localCpuPlayerNumbers.includes(player)) {
      // Computer players mass their continent Marines where they mean to attack.
      autoPlaceLocalReinforcements(nextState, player, !(typeof cpuBrainOff !== 'undefined' && cpuBrainOff.has(player)));
    }
    return nextState;
  }

/** Puts down any continent Marines a player hasn't placed, on their border territories. */
function autoPlaceLocalReinforcements(state, player, focus = false) {
  const record = state.players?.[player];
  const count = record?.reinforcements || 0;
  if (!record || count <= 0) return state;
  const cells = WorldMap.pickAutoReinforcementCells(state, player, count, areOwnersAllied, focus);
  cells.forEach((cell) => state.units.push(createUnitFromRules(state, player, 'marine', cell.row, cell.col, false)));
  WorldMap.consolidateTroops(state, areOwnersAllied);
  record.reinforcements = 0;
  if (cells.length) {
    state.log.push(focus
      ? `Player ${player} massed ${cells.length} reinforcement Marines for an attack.`
      : `Player ${player}'s ${cells.length} reinforcement Marines took up positions on the border.`);
  }
  return state;
}

/** World map regroup: once per turn, in the build phase, through territory you hold. */
function applyLocalFortify(unitIds, row, col) {
  const nextState = cloneGameState(currentGameState);
  const group = unitIds.map((id) => nextState.units.find((unit) => unit.id === id)).filter(Boolean);
  const error = group.length === unitIds.length
    ? WorldMap.applyFortify(nextState, group, row, col, areOwnersAllied)
    : 'Those troops cannot regroup.';
  if (error) {
    showToast(error);
    return;
  }
  const undoSnapshot = localControlledPlayerNumbers.includes(currentGameState.activePlayer) ? cloneGameState(currentGameState) : null;
  clearSelectionState();
  localUndoMoveState = undoSnapshot;
  applyLocalResolvedState(nextState, { preserveUndoMove: Boolean(undoSnapshot) });
}

/** World map: set down one continent-bonus Marine on a square of land you hold. */
function applyLocalPlaceReinforcement(row, col, count = 1) {
  const player = currentGameState.activePlayer;
  if (!WorldMap.canPlaceReinforcement(currentGameState, player, row, col, areOwnersAllied)) {
    showToast('Reinforcements go on a territory you hold.');
    return;
  }
  const nextState = cloneGameState(currentGameState);
  const record = nextState.players[player];
  const placing = Math.max(1, Math.min(Math.floor(count) || 1, record.reinforcements || 0));
  record.reinforcements = Math.max(0, (record.reinforcements || 0) - placing);
  for (let index = 0; index < placing; index += 1) {
    nextState.units.push(createUnitFromRules(nextState, player, 'marine', row, col, false));
  }
  WorldMap.consolidateTroops(nextState, areOwnersAllied);
  nextState.log.push(`Player ${player} placed ${placing} reinforcement Marine${placing === 1 ? '' : 's'} (${record.reinforcements} left).`);
  const undoSnapshot = localControlledPlayerNumbers.includes(player) ? cloneGameState(currentGameState) : null;
  localUndoMoveState = undoSnapshot;
  applyLocalResolvedState(nextState, { preserveUndoMove: Boolean(undoSnapshot) });
}

function applyLocalBuildUnit(unitType, dropRow = null, dropCol = null) {
  const shipyard = getBuildAnchorForPlayer(currentGameState.activePlayer);
  if (!shipyard || !currentUnitRules?.[unitType]) {
    showToast('Unable to build that unit.');
    return;
  }

  if (currentGameState.phase !== 'build') {
    showToast('Units can only be built during the build phase.');
    return;
  }

  if (currentGameState.players[currentGameState.activePlayer].bank < currentUnitRules[unitType].cost) {
    showToast('Not enough resources.');
    return;
  }

  if (unitType === 'marine_raider') {
    if (typeof dropRow !== 'number' || typeof dropCol !== 'number') {
      pendingBuildPlacementUnitType = 'marine_raider';
      selectedUnitId = null;
      selectedConvoyUnitIds = null;
      focusedTile = null;
      renderGame(currentGameState);
      showToast('Choose any land or coastal water tile that is not occupied by enemies and not within 2 tiles of an enemy shipyard.');
      return;
    }

    if (!getMarineRaiderDeploymentTiles(currentGameState, currentGameState.activePlayer).some((tile) => tile.row === dropRow && tile.col === dropCol)) {
      showToast('That is not a valid Raider drop tile.');
      return;
    }
  }

  const worldMarineDrop =
    unitType === 'marine' &&
    typeof dropRow === 'number' && typeof dropCol === 'number' &&
    (dropRow !== shipyard.row || dropCol !== shipyard.col) &&
    getWorldMarineDropCells(currentGameState).some((cell) => cell.row === dropRow && cell.col === dropCol);
  if (unitType === 'marine' && typeof dropRow === 'number' && !worldMarineDrop && (dropRow !== shipyard.row || dropCol !== shipyard.col)) {
    showToast('Marines go on a territory you hold, or your shipyard.');
    return;
  }

  if (
    isShipyardShipCapacityUnitType(unitType) &&
    countFriendlyShipsAtShipyard(
      currentGameState,
      currentGameState.activePlayer,
      shipyard.row,
      shipyard.col,
    ) + getShipyardShipBuildCount(unitType) > 3
  ) {
    showToast('Your shipyard is at ship capacity.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  nextState.players[currentGameState.activePlayer].bank -= currentUnitRules[unitType].cost;
  const createdUnits = [];
  const buildCount = getShipyardShipBuildCount(unitType);
  for (let index = 0; index < buildCount; index += 1) {
    const createdUnit = createUnitFromRules(
      nextState,
      currentGameState.activePlayer,
      unitType,
      unitType === 'marine_raider' || worldMarineDrop ? dropRow : shipyard.row,
      unitType === 'marine_raider' || worldMarineDrop ? dropCol : shipyard.col,
      unitType === 'marine_raider' ? false : true,
    );
    if (unitType === 'battleship') {
      createdUnit.tomahawkLoaded = true;
      createdUnit.tomahawkCharges = 2;
    }
    if (unitType === 'marine_raider') {
      createdUnit.raiderBuildReady = true;
    }
    nextState.units.push(createdUnit);
    createdUnits.push(createdUnit);
  }
  // New flat-tops come with their air wing and troops aboard: a carrier with three
  // Super Hornets, an assault ship with a Seahawk and three Marine squads.
  const loadout = unitType === 'carrier' ? [['plane', 'dock'], ['plane', 'dock'], ['plane', 'dock']]
    : unitType === 'amphibious' ? [['helicopter', 'dock'], ['marine', 'carry'], ['marine', 'carry'], ['marine', 'carry']]
      : [];
  const loadoutHost = createdUnits[0];
  if (loadoutHost) {
    loadout.forEach(([type, how]) => {
      const passenger = createUnitFromRules(nextState, currentGameState.activePlayer, type, loadoutHost.row, loadoutHost.col, true);
      if (how === 'dock') passenger.dockedOnCarrierId = loadoutHost.id;
      else passenger.transportedByUnitId = loadoutHost.id;
      nextState.units.push(passenger);
    });
  }
  nextState.log.push(
    unitType === 'marine_raider'
      ? `Player ${currentGameState.activePlayer} deployed Marine Raiders at (${dropRow}, ${dropCol}).`
      : worldMarineDrop
        ? `Player ${currentGameState.activePlayer} raised a Marine Squad at (${dropRow}, ${dropCol}).`
      : unitType === 'swcc'
        ? `Player ${currentGameState.activePlayer} launched 3 SWCC Crew boats from shipyard (${shipyard.row}, ${shipyard.col}).`
      : `Player ${currentGameState.activePlayer} built ${unitType} at shipyard (${shipyard.row}, ${shipyard.col}).`,
  );
  autoLoadLooseSealsForPlayer(nextState, currentGameState.activePlayer);
  autoLoadLooseMarinesForPlayer(nextState, currentGameState.activePlayer);
  if (unitType === 'marine_raider' && WorldMap.isWorldState(nextState)) {
    // World map: Raiders dropped into a territory with no enemies claim it.
    WorldMap.applyTroopCaptures(nextState, createdUnits, areOwnersAllied);
    WorldMap.consolidateTroops(nextState, areOwnersAllied);
  } else if (worldMarineDrop) {
    WorldMap.consolidateTroops(nextState, areOwnersAllied);
  }

  pendingBuildPlacementUnitType = null;
  selectedUnitId = worldMarineDrop ? null : (createdUnits[0]?.id || null);
  focusedTile = createdUnits[0] ? { row: createdUnits[0].row, col: createdUnits[0].col } : null;
  applyLocalResolvedState(nextState);
}

function getHomeShipyardForPlayer(state, player) {
  if (state.objectiveMode === 'harbor_town') {
    return state.shipyards?.find((shipyard) => areOwnersAllied(state, shipyard.player, player)) || null;
  }
  return getShipyardForPlayer(player) || currentMapData?.shipyards?.find((shipyard) => shipyard.player === player) || null;
}

function isShipyardShipCapacityUnitType(unitType) {
  return unitType === 'carrier' ||
    unitType === 'battleship' ||
    unitType === 'swcc' ||
    unitType === 'destroyer' ||
    unitType === 'cruiser' ||
    unitType === 'frigate' ||
    unitType === 'submarine' ||
    unitType === 'amphibious';
}

function getShipyardShipBuildCount(unitType) {
  return unitType === 'swcc' ? 3 : 1;
}

function countFriendlyShipsAtShipyard(state, player, row, col) {
  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      unit.row === row &&
      unit.col === col &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      isShipyardShipCapacityUnitType(unit.type),
  ).length;
}

function relocateCapturedUnitTowardShipyard(unit, state, player) {
  const shipyard = getHomeShipyardForPlayer(state, player);
  if (!shipyard) {
    return;
  }

  const currentDistance = getDistance(unit.row, unit.col, shipyard.row, shipyard.col);
  const candidates = [
    { row: unit.row - 1, col: unit.col },
    { row: unit.row + 1, col: unit.col },
    { row: unit.row, col: unit.col - 1 },
    { row: unit.row, col: unit.col + 1 },
    { row: unit.row - 1, col: unit.col - 1 },
    { row: unit.row - 1, col: unit.col + 1 },
    { row: unit.row + 1, col: unit.col - 1 },
    { row: unit.row + 1, col: unit.col + 1 },
  ].filter((candidate) => {
    if (!isWithinBounds(state, candidate.row, candidate.col)) {
      return false;
    }

    if (getDistance(candidate.row, candidate.col, shipyard.row, shipyard.col) >= currentDistance) {
      return false;
    }

    return canUnitEndOnTile(unit, state, candidate.row, candidate.col);
  });

  candidates.sort(
    (a, b) =>
      getDistance(a.row, a.col, shipyard.row, shipyard.col) -
      getDistance(b.row, b.col, shipyard.row, shipyard.col),
  );

  if (candidates[0]) {
    unit.row = candidates[0].row;
    unit.col = candidates[0].col;
  }
}

function applyLocalLoadSealTeam(transportId) {
  const nextState = cloneGameState(currentGameState);
  const transport = nextState.units.find((unit) => unit.id === transportId);
  if (!transport) {
    showToast('That transport is not available.');
    return;
  }

  if (isSubmergedSubmarine(transport)) {
    showToast('A submerged submarine cannot load a SEAL Team.');
    return;
  }

  const seal = getLoadableSealForUnit(transport, nextState);
  if (!seal) {
    showToast('No SEAL Team is ready to load onto that transport.');
    return;
  }

  seal.transportedByUnitId = transport.id;
  seal.row = transport.row;
  seal.col = transport.col;
  transport.carryingSealTeamId = seal.id;
  nextState.log.push(`Player ${transport.owner} loaded a SEAL Team onto ${transport.type}.`);
  applyLocalResolvedState(nextState);
}

function applyLocalDeploySealTeam(actorId, targetRow, targetCol) {
  const nextState = cloneGameState(currentGameState);
  const previousState = cloneGameState(currentGameState);
  const actionContext = getSealActionUnit(nextState, actorId);
  if (!actionContext) {
    showToast('No SEAL Team is ready to take over that target.');
    return;
  }

  const { seal, actingUnit } = actionContext;
  const battleCryTileKey = getTileKey(seal.row, seal.col);

  if (getDistance(seal.row, seal.col, targetRow, targetCol) !== 1) {
    showToast('SEAL Teams can only deploy to an adjacent target.');
    return;
  }

  const island = getIslandAtCell(nextState, targetRow, targetCol);
  // An enemy island only: a teammate's island is never taken (as the action menu offers).
  if (island?.owner && !areOwnersAllied(nextState, island.owner, seal.owner)) {
    const worldTerritory = island.territoryId && WorldMap.isWorldState(nextState) ? island.territoryId : null;
    if (worldTerritory && !WorldMap.canSealRaidTerritory(nextState, worldTerritory, seal.owner, areOwnersAllied)) {
      showToast('Enemy troops still hold ' + (island.territoryName || 'that land') + ': clear them out first.');
      return;
    }
    island.owner = seal.owner;
    if (worldTerritory) WorldMap.takeTerritoryBySealRaid(nextState, worldTerritory, seal.owner);
    nextState.units.forEach((unit) => {
      if (
        unit.row === island.row &&
        unit.col === island.col &&
        (unit.type === 'dock' || unit.type === 'tower')
      ) {
        unit.owner = seal.owner;
      }
    });
    clearSealTransportLink(nextState, seal);
    if (actingUnit.carryingSealTeamId === seal.id) {
      actingUnit.carryingSealTeamId = undefined;
    }
    nextState.units = nextState.units.filter((unit) => unit.id !== seal.id);
    nextState.pendingBattleCryTileKeys = [
      ...(nextState.pendingBattleCryTileKeys || []),
      battleCryTileKey,
    ];
    if (actingUnit.isAircraft) {
      actingUnit.hasActed = true;
      actingUnit.remainingMove = undefined;
      actingUnit.aircraftActionStage = undefined;
      actingUnit.aircraftActionsUsed = 2;
    } else {
      actingUnit.attackedThisTurn = true;
      actingUnit.hasActed = true;
    }
    nextState.log.push(`Player ${seal.owner} deployed a SEAL Team to capture ${island.territoryName || `island (${island.row}, ${island.col})`}.`);
    // As the server's deploySealTeam: a raid can end the game or clear a Gauntlet wave on the spot.
    updateWinner(nextState);
    logHillControlTransition(previousState, nextState);
    applyLocalResolvedState(nextState);
    return;
  }

  const target = getTileUnits(nextState, targetRow, targetCol).find(
    (unit) => !areOwnersAllied(nextState, unit.owner, seal.owner) && isCapturableBySealUnit(unit),
  );
  if (!target) {
    showToast('No capturable destroyer, amphibious ship, or enemy island is there.');
    return;
  }

  const originalOwner = target.owner;
  const originalEnemyCount = getTileUnits(nextState, target.row, target.col).filter(
    (unit) => unit.owner === originalOwner,
  ).length;

  target.owner = seal.owner;
  target.hasActed = true;
  target.movedThisTurn = true;
  target.attackedThisTurn = true;
  nextState.units.forEach((unit) => {
    if (unit.dockedOnCarrierId === target.id || unit.transportedByUnitId === target.id) {
      unit.owner = seal.owner;
    }
  });

  if (originalEnemyCount > 1) {
    relocateCapturedUnitTowardShipyard(target, nextState, seal.owner);
  }

  clearSealTransportLink(nextState, seal);
  if (actingUnit.carryingSealTeamId === seal.id) {
    actingUnit.carryingSealTeamId = undefined;
  }
  nextState.units = nextState.units.filter((unit) => unit.id !== seal.id);
  nextState.pendingBattleCryTileKeys = [
    ...(nextState.pendingBattleCryTileKeys || []),
    battleCryTileKey,
  ];
  if (actingUnit.isAircraft) {
    actingUnit.hasActed = true;
    actingUnit.remainingMove = undefined;
    actingUnit.aircraftActionStage = undefined;
    actingUnit.aircraftActionsUsed = 2;
  } else {
    actingUnit.attackedThisTurn = true;
    actingUnit.hasActed = true;
  }
  nextState.log.push(`Player ${seal.owner} deployed a SEAL Team to capture ${target.type}.`);
  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  applyLocalResolvedState(nextState);
}

function applyLocalBuyTorpedo(unitId) {
  const shipyard = getBuildAnchorForPlayer(currentGameState.activePlayer);
  if (!shipyard) {
    showToast('Shipyard not found for your player.');
    return;
  }

  if (currentGameState.phase !== 'build') {
    showToast('Torpedoes can only be bought during the build phase.');
    return;
  }

  const unit = currentGameState.units.find((candidate) => candidate.id === unitId);
  if (
    !unit ||
    unit.owner !== currentGameState.activePlayer ||
    unit.torpedoLoaded ||
    (unit.type !== 'destroyer' && unit.type !== 'submarine' && unit.type !== 'frigate' && unit.type !== 'battleship') ||
    unit.row !== shipyard.row ||
    unit.col !== shipyard.col
  ) {
    showToast('No destroyer, frigate, submarine, or battleship at your shipyard can take that torpedo.');
    return;
  }

  if (currentGameState.players[currentGameState.activePlayer].bank < 2) {
    showToast('Not enough resources.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  const nextUnit = nextState.units.find((candidate) => candidate.id === unitId);
  if (!nextUnit) {
    showToast('That ship is no longer available.');
    return;
  }

  nextState.players[currentGameState.activePlayer].bank -= 2;
  nextUnit.torpedoLoaded = true;
  nextState.log.push(
    `Player ${currentGameState.activePlayer} loaded a torpedo onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`,
  );
  applyLocalResolvedState(nextState);
}

function applyLocalBuyTomahawk(unitId) {
  const shipyard = getBuildAnchorForPlayer(currentGameState.activePlayer);
  if (!shipyard) {
    showToast('Shipyard not found for your player.');
    return;
  }

  if (currentGameState.phase !== 'build') {
    showToast('Tomahawks can only be bought during the build phase.');
    return;
  }

  const unit = currentGameState.units.find((candidate) => candidate.id === unitId);
  const maxTomahawkCharges = unit?.type === 'battleship' ? 2 : 1;
  if (
    !unit ||
    unit.owner !== currentGameState.activePlayer ||
    ((unit.tomahawkCharges || 0) >= maxTomahawkCharges) ||
    (unit.type !== 'destroyer' && unit.type !== 'submarine' && unit.type !== 'frigate' && unit.type !== 'battleship') ||
    unit.row !== shipyard.row ||
    unit.col !== shipyard.col
  ) {
    showToast('No destroyer, frigate, submarine, or battleship at your shipyard can take that Tomahawk.');
    return;
  }

  if (currentGameState.players[currentGameState.activePlayer].bank < 5) {
    showToast('Not enough resources.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  const nextUnit = nextState.units.find((candidate) => candidate.id === unitId);
  if (!nextUnit) {
    showToast('That ship is no longer available.');
    return;
  }

  nextState.players[currentGameState.activePlayer].bank -= 5;
  nextUnit.tomahawkCharges = (nextUnit.tomahawkCharges || 0) + 1;
  nextUnit.tomahawkLoaded = (nextUnit.tomahawkCharges || 0) > 0;
  nextState.log.push(
    `Player ${currentGameState.activePlayer} loaded a Tomahawk missile onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`,
  );
  applyLocalResolvedState(nextState);
}

function applyLocalBuyMine(unitId) {
  const shipyard = getBuildAnchorForPlayer(currentGameState.activePlayer);
  if (!shipyard) {
    showToast('Shipyard not found for your player.');
    return;
  }

  if (currentGameState.phase !== 'build') {
    showToast('Mines can only be bought during the build phase.');
    return;
  }

  const unit = currentGameState.units.find((candidate) => candidate.id === unitId);
  if (
    !unit ||
    unit.owner !== currentGameState.activePlayer ||
    unit.mineLoaded ||
    (unit.type !== 'destroyer' && unit.type !== 'submarine' && unit.type !== 'frigate' && unit.type !== 'battleship') ||
    unit.row !== shipyard.row ||
    unit.col !== shipyard.col
  ) {
    showToast('No destroyer, frigate, submarine, or battleship at your shipyard can take that mine.');
    return;
  }

  if (currentGameState.players[currentGameState.activePlayer].bank < 3) {
    showToast('Not enough resources.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  const nextUnit = nextState.units.find((candidate) => candidate.id === unitId);
  if (!nextUnit) {
    showToast('That ship is no longer available.');
    return;
  }

  nextState.players[currentGameState.activePlayer].bank -= 3;
  nextUnit.mineLoaded = true;
  nextState.log.push(
    `Player ${currentGameState.activePlayer} loaded a mine onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`,
  );
  applyLocalResolvedState(nextState);
}

function applyLocalBuyFlare(unitId) {
  const shipyard = getBuildAnchorForPlayer(currentGameState.activePlayer);
  if (!shipyard) {
    showToast('Shipyard not found for your player.');
    return;
  }

  if (currentGameState.phase !== 'build') {
    showToast('Flares can only be bought during the build phase.');
    return;
  }

  const unit = currentGameState.units.find((candidate) => candidate.id === unitId);
  if (
    !unit ||
    unit.owner !== currentGameState.activePlayer ||
    !unit.isAircraft ||
    unit.flareLoaded ||
    unit.row !== shipyard.row ||
    unit.col !== shipyard.col
  ) {
    showToast('No aircraft at your shipyard can take those flares.');
    return;
  }

  if (currentGameState.players[currentGameState.activePlayer].bank < 2) {
    showToast('Not enough resources.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  const nextUnit = nextState.units.find((candidate) => candidate.id === unitId);
  if (!nextUnit) {
    showToast('That aircraft is no longer available.');
    return;
  }

  nextState.players[currentGameState.activePlayer].bank -= 2;
  nextUnit.flareLoaded = true;
  nextState.log.push(
    `Player ${currentGameState.activePlayer} loaded flares onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`,
  );
  applyLocalResolvedState(nextState);
}

function applyLocalBuyAdmiral(unitId) {
  const shipyard = getBuildAnchorForPlayer(currentGameState.activePlayer);
  if (!shipyard) {
    showToast('Shipyard not found for your player.');
    return;
  }

  if (currentGameState.phase !== 'build') {
    showToast('Admirals can only be bought during the build phase.');
    return;
  }

  const unit = currentGameState.units.find((candidate) => candidate.id === unitId);
  if (
    !unit ||
    unit.owner !== currentGameState.activePlayer ||
    (unit.type !== 'carrier' && unit.type !== 'battleship') ||
    unit.admiralLoaded ||
    unit.row !== shipyard.row ||
    unit.col !== shipyard.col
  ) {
    showToast('No carrier or battleship at your shipyard can take that Admiral.');
    return;
  }

  if (currentGameState.players[currentGameState.activePlayer].bank < 9) {
    showToast('Not enough resources.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  const nextUnit = nextState.units.find((candidate) => candidate.id === unitId);
  if (!nextUnit) {
    showToast('That flagship is no longer available.');
    return;
  }

  nextState.players[currentGameState.activePlayer].bank -= 9;
  nextUnit.admiralLoaded = true;
  if (!getAttachedFlagBridge(nextState, nextUnit.id)) {
    nextState.units.push(createFlagBridgeForCarrier(nextState, nextUnit));
  }
  nextState.log.push(
    `Player ${currentGameState.activePlayer} loaded an Admiral onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`,
  );
  applyLocalResolvedState(nextState);
}

function applyLocalBuildStructure(structureType, islandRow, islandCol) {
  try {
    if (currentGameState.phase !== 'build') {
      showToast('Structures can only be built during the build phase.');
      return;
    }

    const island = getIslandAtCell(currentGameState, islandRow, islandCol);
    if (!island || island.owner !== currentGameState.activePlayer) {
      showToast('You can only build on islands you own.');
      return;
    }

    if (island.isFrozen && !isArcticHillIsland(currentGameState, island)) {
      showToast('Frozen arctic fields cannot hold docks or towers.');
      return;
    }

    if (island.isRocky) {
      showToast('Rocky harbor approaches cannot hold docks or towers.');
      return;
    }

    if (island.isHarborTown) {
      showToast('Harbor Town tiles cannot hold harbors or towers.');
      return;
    }

    if ((structureType === 'dock' && island.hasDock) || (structureType === 'tower' && island.hasTower)) {
      showToast(`That island already has a ${structureType}.`);
      return;
    }

    // An island your Marines took by landing: they must still be on it to build there.
    if (NavalExtras.islandNeedsMarinesToBuild(currentGameState, island, currentGameState.activePlayer)) {
      showToast('Your Marines must be on that island to build there.');
      return;
    }

    const cost = structureType === 'dock' ? 2 : 3;
    if (currentGameState.players[currentGameState.activePlayer].bank < cost) {
      showToast('Not enough resources.');
      return;
    }

    const nextState = cloneGameState(currentGameState);
    const nextIsland = getIslandAtCell(nextState, islandRow, islandCol);
    nextState.players[currentGameState.activePlayer].bank -= cost;

    if (structureType === 'dock') {
      nextIsland.hasDock = true;
      nextIsland.heldByMarines = undefined;
      nextState.units.push(
        createUnitFromRules(nextState, currentGameState.activePlayer, 'dock', nextIsland.row, nextIsland.col, true),
      );
    } else {
      nextIsland.hasTower = true;
      nextState.units.push(
        createUnitFromRules(nextState, currentGameState.activePlayer, 'tower', nextIsland.row, nextIsland.col, true),
      );
    }

    nextState.log.push(
      `Player ${currentGameState.activePlayer} built ${structureType} on ${nextIsland.territoryName || `island (${nextIsland.row}, ${nextIsland.col})`}.`,
    );
    logHillControlTransition(currentGameState, nextState);
    applyLocalResolvedState(nextState);
  } catch (error) {
    console.error(error);
    showToast(error instanceof Error ? error.message : 'Structure build failed.');
  }
}

function applyLocalRepairCarrier() {
  const player = currentGameState.activePlayer;
  const shipyard = getShipyardForPlayer(player);
  const repairCost = currentConfig?.repairCostPerHp ?? 2;

  if (currentGameState.phase !== 'build') {
    showToast('Carrier repairs are only available during the build phase.');
    return;
  }

  if (!shipyard) {
    showToast('Shipyard not found.');
    return;
  }

  const carrier = currentGameState.units.find(
    (unit) =>
      unit.owner === player &&
      unit.type === 'carrier' &&
      unit.row === shipyard.row &&
      unit.col === shipyard.col &&
      unit.hp < unit.maxHp,
  );

  if (!carrier) {
    showToast('No damaged carrier is at your shipyard.');
    return;
  }

  if (carrier.repairedThisTurn) {
    showToast('That carrier has already been repaired this turn.');
    return;
  }

  if (currentGameState.players[player].bank < repairCost) {
    showToast('Not enough resources.');
    return;
  }

  const nextState = cloneGameState(currentGameState);
  const nextCarrier = nextState.units.find((unit) => unit.id === carrier.id);

  if (!nextCarrier) {
    showToast('Carrier not found.');
    return;
  }

  nextState.players[player].bank -= repairCost;
  nextCarrier.hp = Math.min(nextCarrier.hp + 1, nextCarrier.maxHp);
  nextCarrier.repairedThisTurn = true;
  nextState.log.push(
    `Player ${player} repaired carrier at shipyard (${shipyard.row}, ${shipyard.col}) for ${repairCost}.`,
  );
  applyLocalResolvedState(nextState);
}

function applyLocalCaptureIsland(islandRow, islandCol) {
  try {
    if (currentGameState.phase !== 'action' && currentGameState.phase !== 'build') {
      showToast('Assault ships build harbors during your turn.');
      return;
    }

    const nextState = cloneGameState(currentGameState);
    const player = nextState.activePlayer;
    const island = getIslandAtCell(nextState, islandRow, islandCol);

    if (!island) {
      showToast('Island not found.');
      return;
    }

    if (island.isFrozen && !isArcticHillIsland(nextState, island)) {
      showToast('Frozen arctic fields cannot be captured.');
      return;
    }

    if (island.isRocky) {
      showToast('Rocky harbor approaches cannot hold new structures.');
      return;
    }

    if (island.isHarborTown) {
      showToast('Harbor Town tiles cannot hold harbors or towers.');
      return;
    }

    const towerOnIsland = nextState.units.some(
      (unit) => unit.type === 'tower' && unit.row === island.row && unit.col === island.col,
    );
    if (towerOnIsland || island.hasTower) {
      showToast('Tower must be destroyed first.');
      return;
    }

    if (island.owner !== null && !areOwnersAllied(nextState, island.owner, player) && island.hasDock) {
      showToast('Enemy dock must be destroyed first.');
      return;
    }

    // Your own island that Marines took by landing has no harbor yet: one may still be built there.
    if (island.owner !== null && areOwnersAllied(nextState, island.owner, player) && !(island.owner === player && !island.hasDock)) {
      showToast('That island is already controlled by your team.');
      return;
    }

    // World map: land changes hands only when no enemy is left in it, as when troops take it.
    if (island.territoryId && WorldMap.isWorldState(nextState) &&
        !WorldMap.canTakeTerritory(nextState, island.territoryId, player, areOwnersAllied)) {
      showToast(`Enemy forces still hold ${island.territoryName || 'that land'}: clear them out first.`);
      return;
    }

    const hasAdjacentAmphibious = nextState.units.some(
      (unit) =>
        unit.owner === player &&
        unit.type === 'amphibious' &&
        isAdjacentToIsland(unit, island),
    );
    if (!hasAdjacentAmphibious) {
      showToast('No adjacent amphibious unit.');
      return;
    }

    const dockCost = 2;
    if (nextState.players[player].bank < dockCost) {
      showToast('Not enough resources.');
      return;
    }

    nextState.players[player].bank -= dockCost;
    island.owner = player;
    island.hasDock = true;
    island.heldByMarines = undefined;
    nextState.units.push(
      createUnitFromRules(nextState, player, 'dock', island.row, island.col, true),
    );
    const raided = island.storedResources;
    nextState.players[player].bank += raided;
    island.storedResources = 0;
    nextState.log.push(
      `Player ${player} captured ${island.territoryName || `island (${island.row}, ${island.col})`}. Built dock for ${dockCost}. Gained ${raided} stored resources.`,
    );
    logHillControlTransition(currentGameState, nextState);
    // On the world map a harbor can take the last territory: holding every one wins now.
    updateWinner(nextState);
    applyLocalResolvedState(nextState);
  } catch (error) {
    console.error(error);
    showToast(error instanceof Error ? error.message : 'Island capture failed.');
  }
}

function applyLocalEndTurn() {
  if (currentGameState.phase === 'action') {
    const nextState = cloneGameState(currentGameState);
    nextState.phase = 'build';
    nextState.log.push(`Player ${nextState.activePlayer} entered build phase.`);
    applyLocalResolvedState(nextState);
    return;
  }

  const player = currentGameState.activePlayer;
  const nextState = cloneGameState(currentGameState);
  // Unplaced continent Marines don't go to waste: they take up border positions.
  autoPlaceLocalReinforcements(nextState, player);
  const playerNumbers = getPlayerNumbersFromState(nextState);
  let pendingGauntletRound =
    isGauntletMode(nextState) && typeof nextState.gauntletPendingRound === 'number'
      ? nextState.gauntletPendingRound
      : null;
  if (
    nextState.objectiveMode === 'harbor_town' &&
    nextState.harborTownCaptured &&
    !pendingGauntletRound
  ) {
    const currentRound = nextState.gauntletRound || 4;
    if (currentRound < 5) {
      pendingGauntletRound = 5;
      nextState.gauntletPendingRound = 5;
    } else {
      const turnCounts = { ...(nextState.harborTownRoundTurnCounts || {}) };
      turnCounts[player] = (turnCounts[player] || 0) + 1;
      nextState.harborTownRoundTurnCounts = turnCounts;
      const everyoneFinishedFiveTurns = getHarborTownRoundPlayers(nextState, playerNumbers).every((playerNumber) => (turnCounts[playerNumber] || 0) >= 5);
      if (everyoneFinishedFiveTurns) {
        if (currentRound >= 10) {
          nextState.winner = nextState.gauntletFriendlyPlayers?.[0] || 1;
        } else {
          pendingGauntletRound = currentRound + 1;
          nextState.gauntletPendingRound = pendingGauntletRound;
        }
      }
    }
  }

  const isPlayerStillInRotation = (state, playerNumber) => {
    if (pendingGauntletRound && state.gauntletEnemyPlayers?.includes(playerNumber)) {
      return true;
    }

    if (state.objectiveMode === 'carrier_elimination') {
      return isStillInCarrierGame(state, playerNumber);
    }

    return state.units.some(
      (unit) =>
        unit.owner === playerNumber &&
        unit.type !== 'flag_bridge' &&
        !unit.dockedOnCarrierId &&
        !unit.transportedByUnitId,
    );
  };

  const nextPlayer = (() => {
    const currentIndex = Math.max(0, playerNumbers.indexOf(player));
    for (let offset = 1; offset <= playerNumbers.length; offset += 1) {
      const candidate = playerNumbers[(currentIndex + offset) % playerNumbers.length];
      if (isPlayerStillInRotation(nextState, candidate)) {
        return candidate;
      }
    }
    return player;
  })();

  nextState.units = nextState.units.map((unit) =>
    unit.owner === player
      ? {
          ...unit,
        hasActed: false,
        remainingMove: undefined,
        aircraftActionStage: undefined,
        aircraftActionsUsed: undefined,
        repairedThisTurn: false,
        movedThisTurn: false,
        attackedThisTurn: false,
        convoyAttackBonus: false,
        raiderBuildReady: false,
      }
    : unit,
  );
    nextState.activePlayer = nextPlayer;
    // A new turn starts each time play comes back round to whoever moved first.
    const firstPlayer = nextState.firstPlayer || playerNumbers[0];
    const seatFromFirst = (seat) =>
      (playerNumbers.indexOf(seat) - playerNumbers.indexOf(firstPlayer) + playerNumbers.length) % playerNumbers.length;
    nextState.turn = seatFromFirst(nextPlayer) <= seatFromFirst(player) ? nextState.turn + 1 : nextState.turn;
    nextState.phase = 'action';
    nextState.log.push(`Player ${player} ended their turn.`);
    if (pendingGauntletRound && !nextState.winner) {
      nextState.gauntletRound = pendingGauntletRound;
      nextState.gauntletPendingRound = undefined;
      spawnGauntletWave(nextState, pendingGauntletRound);
    }

    applyGameState(applyResourcePhase(nextState, nextPlayer), { ...LOCAL_PLAYER_NAMES });
  }



/** Ramming (local games): see shared/naval-extras.js for the rules. */
function applyLocalRam(rammerId, targetId) {
  const nextState = cloneGameState(currentGameState);
  const previousState = cloneGameState(currentGameState);
  const isEnemy = (a, b) => !areOwnersAllied(nextState, a, b);
  const result = NavalExtras.applyRam(nextState, rammerId, targetId, isEnemy);
  if (!result.ok) {
    showToast(result.error);
    return;
  }
  removeDestroyedUnits(nextState);
  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  clearSelectionState();
  applyLocalResolvedState(nextState, { credit: { actorIds: [rammerId], defenderId: null, selfLossIds: [rammerId] }, previousState });
}

/** Prize crew (local games): marines capture a crippled enemy ship. */
function applyLocalBoarding(marineId, targetId) {
  const nextState = cloneGameState(currentGameState);
  const previousState = cloneGameState(currentGameState);
  const isEnemy = (a, b) => !areOwnersAllied(nextState, a, b);
  const result = NavalExtras.applyBoarding(nextState, marineId, targetId, isEnemy);
  if (!result.ok) {
    showToast(result.error);
    return;
  }
  if (result.creditUnitId) {
    const credited = nextState.units.find((unit) => unit.id === result.creditUnitId);
    if (credited) credited.kills = (credited.kills || 0) + 1;
  }
  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  clearSelectionState();
  applyLocalResolvedState(nextState);
}
