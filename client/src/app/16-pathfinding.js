function findReachableTiles(unitOrGroup, state) {
  const units = Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];

  if (
    !currentConfig ||
    units.length === 0 ||
    // A SEAL Team aboard a submerged submarine stays put until the sub surfaces (as online).
    units.some((unit) => isUnitEmbarkedOnSubmergedSubmarine(state, unit)) ||
    !units.every((unit) => ((unit.isAircraft || canUnitSplitMove(unit)) ? !unit.hasActed : !unit.movedThisTurn)) ||
    (!units.every((unit) => unit.row === units[0].row && unit.col === units[0].col) && !WorldMap.isTerritoryGroup(units, state))
  ) {
    return { validMoves: [], minDistanceToTile: new Map(), previousTileByKey: new Map() };
  }

  const originRow = units[0].row;
  const originCol = units[0].col;
  const maxDistance = units.reduce(
    (slowest, unit) => Math.min(slowest, getMovementAllowance(unit)),
    Number.POSITIVE_INFINITY,
  );
  const allAircraft = units.every((unit) => unit.isAircraft);
  // World map: troops anywhere in one territory march together, like an army in Risk.
  const territoryGroup = units.length > 1 && WorldMap.isTerritoryGroup(units, state);
  const queue = [{ row: originRow, col: originCol, distance: 0 }];
  const minDistanceToTile = new Map([[getTileKey(originRow, originCol), 0]]);
  const previousTileByKey = new Map();
  const validMoves = [[originRow, originCol]];
  const directions = [
    { rowDelta: -1, colDelta: 0, cost: 1 },
    { rowDelta: 1, colDelta: 0, cost: 1 },
    { rowDelta: 0, colDelta: -1, cost: 1 },
    { rowDelta: 0, colDelta: 1, cost: 1 },
    { rowDelta: -1, colDelta: -1, cost: 2 },
    { rowDelta: -1, colDelta: 1, cost: 2 },
    { rowDelta: 1, colDelta: -1, cost: 2 },
    { rowDelta: 1, colDelta: 1, cost: 2 },
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    // '>' not '>=': free steps inside a world-map territory can continue at full spend.
    if (!current || current.distance > maxDistance) {
      continue;
    }

    // World map: troops on land can also step to any square of their own or a bordering territory.
    const territorySteps = units.length === 1 || territoryGroup
      ? WorldMap.getTroopLandNeighbors(units[0], current.row, current.col, state).map((cell) => ({
        rowDelta: cell.row - current.row,
        colDelta: cell.col - current.col,
        cost: 1,
      }))
      : [];
    directions.concat(territorySteps).forEach(({ rowDelta, colDelta, cost }) => {
      const nextRow = current.row + rowDelta;
      const nextCol = current.col + colDelta;
      const stepCost =
        units.length === 1 || territoryGroup
          ? getMarineStepCost(units[0], current.row, current.col, nextRow, nextCol, state)
          : cost;
      const newDistance = current.distance + stepCost;
      const nextKey = getTileKey(nextRow, nextCol);

      if (!isWithinBounds(state, nextRow, nextCol) || newDistance > maxDistance) {
        return;
      }

      const existingDistance = minDistanceToTile.get(nextKey);
      if (existingDistance !== undefined && existingDistance <= newDistance) {
        return;
      }

      minDistanceToTile.set(nextKey, newDistance);
      previousTileByKey.set(nextKey, getTileKey(current.row, current.col));

      const terrainAllowed = units.every((unit) => canUnitUseTerrain(unit, state, nextRow, nextCol));
      if (!terrainAllowed) {
        return;
      }

      // World map troops stay on land (boarding a ship is fine) and always leave one behind.
      const troopBlock = WorldMap.getTroopMoveBlock(units, nextRow, nextCol, state);
      if (troopBlock === 'hold') {
        return;
      }
      if (troopBlock === 'water' && !(units.length === 1 && getAvailableFriendlyTransportForMarine(state, units[0], nextRow, nextCol))) {
        return;
      }
      // ...and troops aboard a ship step off onto land or another ship, never into open sea.
      if (units.length === 1 && units[0].transportedByUnitId && WorldMap.isWorldState(state) && WorldMap.isFootTroop(units[0]) &&
        !WorldMap.getTerritoryAt(state, nextRow, nextCol) && !getAvailableFriendlyTransportForMarine(state, units[0], nextRow, nextCol)) {
        return;
      }

        if (units.length === 1 && !canMarineContinuePath(units[0], state)) {
          return;
        }

        if (units.length === 1 && !hasCompatibleSupportTransport(state, units[0], nextRow, nextCol)) {
          return;
        }

        if (allAircraft && !units.every((unit) => hasCompatibleSupportTransport(state, unit, nextRow, nextCol))) {
          return;
        }

        const occupancy = Array.isArray(unitOrGroup)
          ? getDestinationOccupancyForGroup(units, state, nextRow, nextCol)
          : getDestinationOccupancy(units[0], state, nextRow, nextCol);
        const marineBoardingTransport =
          units.length === 1 && (units[0].type === 'marine' || units[0].type === 'marine_raider')
            ? getAvailableFriendlyTransportForMarine(state, units[0], nextRow, nextCol)
            : null;
        const landingCarrier =
          units.length === 1
            ? getAvailableFriendlyCarrierForAircraft(state, units[0], nextRow, nextCol)
            : units.every((unit) => unit.isAircraft)
              ? getAvailableFriendlyCarrierForAircraftGroup(state, units, nextRow, nextCol)
              : null;
        const friendlySurfaceCount = occupancy.friendlyOccupants.filter((unit) => !unit.isAircraft).length;
        const movingSurfaceCount = units.filter((unit) => !unit.isAircraft).length;
        const exceedsCapacity =
          friendlySurfaceCount + movingSurfaceCount > currentConfig.maxUnitsPerTile &&
          !WorldMap.troopsIgnoreStackLimit(units, nextRow, nextCol, state) &&
          !allAircraft &&
          !landingCarrier &&
          !marineBoardingTransport;
        const groupHasFlagCarrier = units.some((unit) => unit.carryingFlagOwner || (hasSealMarker(unit, state) && unit.type !== 'swcc'));
        const tileHasFlagCarrier = occupancy.friendlyOccupants.some((unit) => unit.carryingFlagOwner || (hasSealMarker(unit, state) && unit.type !== 'swcc'));

      if (occupancy.enemyOccupants.length > 0) {
        const canMaskHiddenEnemyTile = canMaskFogEnemyTileForMover(
          Array.isArray(unitOrGroup) ? units : units[0],
          state,
          nextRow,
          nextCol,
        );

        if (canMaskHiddenEnemyTile) {
          if (!validMoves.some(([row, col]) => row === nextRow && col === nextCol)) {
            validMoves.push([nextRow, nextCol]);
          }
          queue.push({ row: nextRow, col: nextCol, distance: newDistance });
        }
        if (allAircraft && !canMaskHiddenEnemyTile) {
          queue.push({ row: nextRow, col: nextCol, distance: newDistance });
        }
        return;
      }

      if (units.length === 1 && !canMarineOccupyDestination(units[0], state, nextRow, nextCol)) {
        return;
      }

      if ((groupHasFlagCarrier && occupancy.friendlyOccupants.length > 0) || tileHasFlagCarrier) {
        return;
      }

      if (exceedsCapacity) {
        queue.push({ row: nextRow, col: nextCol, distance: newDistance });
        return;
      }

      if (!validMoves.some(([row, col]) => row === nextRow && col === nextCol)) {
        validMoves.push([nextRow, nextCol]);
      }
      queue.push({ row: nextRow, col: nextCol, distance: newDistance });
    });
  }

  return { validMoves, minDistanceToTile, previousTileByKey };
}

function getShortestMoveDistanceForUnit(unit, state, row, col) {
  return findReachableTiles(unit, state).minDistanceToTile.get(getTileKey(row, col));
}

function getShortestMoveDistanceForGroup(units, state, row, col) {
  return findReachableTiles(units, state).minDistanceToTile.get(getTileKey(row, col));
}

function getValidMovesForGroup(units, state) {
  return findReachableTiles(units, state).validMoves;
}

function getValidMovesForUnit(unit, state) {
  return findReachableTiles(unit, state).validMoves;
}

function reconstructPathFromReachability(reachability, row, col) {
  const destinationKey = getTileKey(row, col);
  if (!reachability.minDistanceToTile.has(destinationKey)) {
    return [];
  }

  const path = [];
  let currentKey = destinationKey;

  while (currentKey) {
    const [pathRow, pathCol] = currentKey.split(',').map(Number);
    path.unshift([pathRow, pathCol]);
    currentKey = reachability.previousTileByKey.get(currentKey);
  }

  return path;
}

function getShortestMovePathForUnit(unit, state, row, col) {
  return reconstructPathFromReachability(findReachableTiles(unit, state), row, col);
}

function getShortestMovePathForGroup(units, state, row, col) {
  return reconstructPathFromReachability(findReachableTiles(units, state), row, col);
}

function getFogInterceptionDestination(selectedMover, state, blockedRow, blockedCol, previousRow, previousCol) {
  if (getDistance(previousRow, previousCol, blockedRow, blockedCol) === 1) {
    return { row: previousRow, col: previousCol };
  }

  const reachability = findReachableTiles(selectedMover, state);
  const validMoveKeys = new Set(
    reachability.validMoves.map(([candidateRow, candidateCol]) => getTileKey(candidateRow, candidateCol)),
  );
  const candidates = [
    [blockedRow - 1, blockedCol],
    [blockedRow + 1, blockedCol],
    [blockedRow, blockedCol - 1],
    [blockedRow, blockedCol + 1],
  ]
    .filter(([candidateRow, candidateCol]) =>
      isWithinBounds(state, candidateRow, candidateCol) &&
      validMoveKeys.has(getTileKey(candidateRow, candidateCol)) &&
      !canMaskFogEnemyTileForMover(selectedMover, state, candidateRow, candidateCol),
    )
    .sort(([rowA, colA], [rowB, colB]) => {
      const previousDistanceDelta =
        getDistance(previousRow, previousCol, rowA, colA) -
        getDistance(previousRow, previousCol, rowB, colB);
      if (previousDistanceDelta !== 0) {
        return previousDistanceDelta;
      }

      return (
        (reachability.minDistanceToTile.get(getTileKey(rowA, colA)) ?? Number.POSITIVE_INFINITY) -
        (reachability.minDistanceToTile.get(getTileKey(rowB, colB)) ?? Number.POSITIVE_INFINITY)
      );
    });

  const [bestCandidate] = candidates;
  return bestCandidate
    ? { row: bestCandidate[0], col: bestCandidate[1] }
    : { row: previousRow, col: previousCol };
}

function getResolvedFogMoveDestination(selectedMover, state, row, col) {
  if (!canMaskFogEnemyTileForMover(selectedMover, state, row, col)) {
    const path = Array.isArray(selectedMover)
      ? getShortestMovePathForGroup(selectedMover, state, row, col)
      : getShortestMovePathForUnit(selectedMover, state, row, col);
    if (path.length >= 2) {
      for (let index = 1; index < path.length; index += 1) {
        const [pathRow, pathCol] = path[index];
        if (canMaskFogEnemyTileForMover(selectedMover, state, pathRow, pathCol)) {
          const [previousRow, previousCol] = path[index - 1];
          return getFogInterceptionDestination(
            selectedMover,
            state,
            pathRow,
            pathCol,
            previousRow,
            previousCol,
          );
        }
      }
    }
    return { row, col };
  }

  const path = Array.isArray(selectedMover)
    ? getShortestMovePathForGroup(selectedMover, state, row, col)
    : getShortestMovePathForUnit(selectedMover, state, row, col);
  if (path.length >= 2) {
    const [previousRow, previousCol] = path[path.length - 2];
    return getFogInterceptionDestination(
      selectedMover,
      state,
      row,
      col,
      previousRow,
      previousCol,
    );
  }

  return { row, col };
}

function getDroneDiscoveryEnemyIdsAtPosition(state, drone, row, col, baselineEnemyIds) {
  if (!state || !drone || drone.type !== 'drone') {
    return [];
  }

  const projectedState = cloneGameState(state);
  const projectedDrone = projectedState.units.find((unit) => unit.id === drone.id);
  if (!projectedDrone) {
    return [];
  }
  projectedDrone.row = row;
  projectedDrone.col = col;
  projectedDrone.dockedOnCarrierId = undefined;
  projectedDrone.transportedByUnitId = undefined;

  return projectedState.units
    .filter((unit) =>
      unit.id !== drone.id &&
      unit.hp > 0 &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      unit.type !== 'mine' &&
      unit.type !== 'iceberg' &&
      unit.type !== 'flag_bridge' &&
      !areOwnersAllied(projectedState, unit.owner, drone.owner) &&
      !baselineEnemyIds.has(unit.id) &&
      (
        isUnitVisibleToOwner(projectedState, drone.owner, unit) ||
        !hasActiveStealth(unit, projectedState)
      )
    )
    .map((unit) => unit.id);
}

function getDroneDiscoveryMoveDestination(selectedMover, state, row, col) {
  if (Array.isArray(selectedMover) || selectedMover?.type !== 'drone') {
    return { row, col, interrupted: false };
  }

  const path = getShortestMovePathForUnit(selectedMover, state, row, col);
  if (path.length < 2) {
    return { row, col, interrupted: false };
  }

  const baselineEnemyIds = new Set(
    state.units
      .filter((unit) =>
        unit.id !== selectedMover.id &&
        unit.hp > 0 &&
        !unit.dockedOnCarrierId &&
        !unit.transportedByUnitId &&
        unit.type !== 'mine' &&
        unit.type !== 'iceberg' &&
        unit.type !== 'flag_bridge' &&
        !areOwnersAllied(state, unit.owner, selectedMover.owner) &&
        (
          isUnitVisibleToOwner(state, selectedMover.owner, unit) ||
          !hasActiveStealth(unit, state)
        )
      )
      .map((unit) => unit.id),
  );

  for (let index = 1; index < path.length; index += 1) {
    const [pathRow, pathCol] = path[index];
    const discoveredEnemyIds = getDroneDiscoveryEnemyIdsAtPosition(
      state,
      selectedMover,
      pathRow,
      pathCol,
      baselineEnemyIds,
    );
    if (discoveredEnemyIds.length > 0) {
      return { row: pathRow, col: pathCol, interrupted: pathRow !== row || pathCol !== col };
    }
  }

  return { row, col, interrupted: false };
}

/* A move cut short (a drone spotting a contact, a hidden stealthy enemy in the way) must still
 * end on a square the mover may stop on. The path can cross squares it may only pass through
 * (an iceberg under a plane, an enemy ship under it, a full stack), and stopping there made the
 * move fail ("Destination is not a valid move.") offline and online: walk back along the path
 * to the last square it may stop on, or stay put. */
function getLegalMoveStop(selectedMover, state, row, col, stop) {
  const units = Array.isArray(selectedMover) ? selectedMover : [selectedMover];
  const origin = { row: units[0].row, col: units[0].col };
  const validKeys = new Set(findReachableTiles(selectedMover, state).validMoves.map(([r, c]) => getTileKey(r, c)));
  const pathTo = (r, c) => (Array.isArray(selectedMover)
    ? getShortestMovePathForGroup(selectedMover, state, r, c)
    : getShortestMovePathForUnit(selectedMover, state, r, c));
  // A square the mover can only reach through the hidden enemy isn't a stop either.
  const canStop = (r, c) => validKeys.has(getTileKey(r, c)) &&
    pathTo(r, c).every(([pr, pc], index) => index === 0 || !canMaskFogEnemyTileForMover(selectedMover, state, pr, pc));
  if ((stop.row === origin.row && stop.col === origin.col) || canStop(stop.row, stop.col)) {
    return stop;
  }
  const path = pathTo(row, col);
  let limit = path.findIndex(([r, c]) => r === stop.row && c === stop.col);
  if (limit < 0) limit = path.findIndex(([r, c], index) => index > 0 && canMaskFogEnemyTileForMover(selectedMover, state, r, c));
  if (limit < 0) limit = path.length;
  for (let index = limit - 1; index >= 1; index -= 1) {
    const [r, c] = path[index];
    if (canStop(r, c)) return { row: r, col: c };
  }
  return origin;
}

function getResolvedMoveDestination(selectedMover, state, row, col) {
  const droneDestination = getDroneDiscoveryMoveDestination(selectedMover, state, row, col);
  if (droneDestination.interrupted) {
    const stop = getLegalMoveStop(selectedMover, state, row, col, droneDestination);
    return { row: stop.row, col: stop.col, interrupted: true };
  }

  const fogDestination = getLegalMoveStop(
    selectedMover,
    state,
    row,
    col,
    getResolvedFogMoveDestination(selectedMover, state, row, col),
  );
  return {
    row: fogDestination.row,
    col: fogDestination.col,
    interrupted: fogDestination.row !== row || fogDestination.col !== col,
  };
}

  function getAttackableTargets(unit, state) {
    if (!canUnitInitiateManualAttack(unit)) {
      return [];
    }

  // The same read-only tests as always, cheapest first: the computer asks this for every
  // square each plane could reach, and most units are simply out of range, so the targeting
  // rules (the slowest test) run only for ones in reach.
  return state.units.filter((candidate) => {
    if (areOwnersAllied(state, candidate.owner, unit.owner)) {
      return false;
    }

      const distance = Math.abs(candidate.row - unit.row) + Math.abs(candidate.col - unit.col);
      return (
        distance <= getUnitAttackRange(unit, candidate, state) &&
        getUnitAttackDice(unit, candidate, state) > 0 &&
        canAttackTarget(unit, candidate, state)
      );
    });
  }

