(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  root.NavalMovement = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const worldMap = typeof module === 'object' && module.exports && typeof require === 'function'
    ? require('./world-map.js')
    : globalThis.WorldMap;

  function normalizeGroup(unitOrGroup) {
    return Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];
  }

  function getUnitRule(unit, unitRules) {
    return unitRules[unit.type] || {};
  }

  function getTerrainType(row, col, state) {
    return state.grid[row]?.[col] === 1 ? 'island' : 'water';
  }

  function isMarineCoastalWaterTile(row, col, state) {
    if (getTerrainType(row, col, state) !== 'water') {
      return false;
    }

    for (let rowDelta = -1; rowDelta <= 1; rowDelta += 1) {
      for (let colDelta = -1; colDelta <= 1; colDelta += 1) {
        if (rowDelta === 0 && colDelta === 0) {
          continue;
        }

        const nextRow = row + rowDelta;
        const nextCol = col + colDelta;
        if (!isWithinBounds(nextRow, nextCol, state)) {
          continue;
        }

        if (getTerrainType(nextRow, nextCol, state) === 'island') {
          return true;
        }
      }
    }

    return false;
  }

  function getUnitMovementAllowance(unit, unitRules) {
    if (typeof unit.remainingMove === 'number') {
      return unit.remainingMove;
    }

    const baseMove = getUnitRule(unit, unitRules).move || 0;
    return baseMove + ((unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded ? 1 : 0);
  }

  function getGroupMovementAllowance(unitOrGroup, unitRules) {
    const group = normalizeGroup(unitOrGroup);
    return group.reduce(
      (slowest, unit) => Math.min(slowest, getUnitMovementAllowance(unit, unitRules)),
      Number.POSITIVE_INFINITY,
    );
  }

  function getTileUnits(state, row, col) {
    return state.units.filter(
      (unit) => unit.row === row && unit.col === col && !unit.dockedOnCarrierId && !unit.transportedByUnitId,
    );
  }

  function getCarrierAircraftCapacity(carrier, unitRules) {
    return getUnitRule(carrier, unitRules).aircraftCapacity || 0;
  }

  function getTransportableAircraftTypes(carrier, unitRules) {
    return getUnitRule(carrier, unitRules).carriedAircraftTypes || [];
  }

  function getMarineCapacity(transport, unitRules) {
    return getUnitRule(transport, unitRules).marineCapacity || 0;
  }

  function canUnitTransportMarine(transport, unitRules) {
    return getMarineCapacity(transport, unitRules) > 0;
  }

  function getTransportedMarinesForUnit(state, unitId) {
    return state.units.filter(
      (unit) =>
        (unit.type === 'marine' || unit.type === 'marine_raider') &&
        unit.transportedByUnitId === unitId,
    );
  }

  function getTransportedSealForUnit(state, unitId) {
    return state.units.find((unit) => unit.type === 'seal' && unit.transportedByUnitId === unitId) || null;
  }

  function isUnitOnSubmergedSubmarine(state, unit) {
    if (!unit || !unit.transportedByUnitId) {
      return false;
    }

    const transport = state.units.find((candidate) => candidate.id === unit.transportedByUnitId);
    return Boolean(transport && transport.type === 'submarine' && transport.submerged);
  }

  function getTransportedInfantryCountForUnit(state, unitId) {
    return getTransportedMarinesForUnit(state, unitId).length + (getTransportedSealForUnit(state, unitId) ? 1 : 0);
  }

  function getAvailableFriendlyTransportForMarine(unit, row, col, state, unitRules) {
    if ((unit.type !== 'marine' && unit.type !== 'marine_raider') || unit.isAircraft) {
      return null;
    }

    return getTileUnits(state, row, col).find((candidate) => {
      if (candidate.owner !== unit.owner || candidate.id === unit.id) {
        return false;
      }

      if (!canUnitTransportMarine(candidate, unitRules)) {
        return false;
      }

      if (candidate.type === 'swcc') {
        return getTransportedInfantryCountForUnit(state, candidate.id) < 1;
      }

      const transportedMarines = getTransportedMarinesForUnit(state, candidate.id).filter(
        (marine) => marine.id !== unit.id,
      );
      return transportedMarines.length < getMarineCapacity(candidate, unitRules);
    }) || null;
  }

  function getDockedAircraftForCarrier(state, carrierId) {
    return state.units.filter((unit) => unit.dockedOnCarrierId === carrierId);
  }

  function getAircraftActionsUsed(unit) {
    return unit && unit.isAircraft ? unit.aircraftActionsUsed || 0 : 0;
  }

  function getAircraftMoveActionCost(unit, isLanding) {
    if (!unit || !unit.isAircraft) {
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

  function getAvailableFriendlyCarrierForAircraft(unit, row, col, state, unitRules) {
    if (!unit.isAircraft) {
      return null;
    }

    if (!canAircraftSpendActionsForMove(unit, true)) {
      return null;
    }

    return getTileUnits(state, row, col).find((candidate) => {
      if (candidate.type !== 'carrier' || candidate.owner !== unit.owner) {
        return false;
      }

      const capacity = getCarrierAircraftCapacity(candidate, unitRules);
      if (capacity <= 0) {
        return false;
      }

      if (!getTransportableAircraftTypes(candidate, unitRules).includes(unit.type)) {
        return false;
      }

      const dockedAircraft = getDockedAircraftForCarrier(state, candidate.id).filter(
        (aircraft) => aircraft.id !== unit.id,
      );
      return dockedAircraft.length < capacity;
    }) || null;
  }

  function getAvailableFriendlyCarrierForAircraftGroup(group, row, col, state, unitRules) {
    if (!Array.isArray(group) || group.length === 0 || !group.every((unit) => unit.isAircraft)) {
      return null;
    }

    if (!group.every((unit) => canAircraftSpendActionsForMove(unit, true))) {
      return null;
    }

    const sharedOwner = group[0].owner;
    const transportedTypes = new Set(group.map((unit) => unit.type));

    return getTileUnits(state, row, col).find((candidate) => {
      if (candidate.owner !== sharedOwner) {
        return false;
      }

      const capacity = getCarrierAircraftCapacity(candidate, unitRules);
      if (capacity <= 0) {
        return false;
      }

      const allowedTypes = getTransportableAircraftTypes(candidate, unitRules);
      for (const type of transportedTypes) {
        if (!allowedTypes.includes(type)) {
          return false;
        }
      }

      const groupIds = new Set(group.map((unit) => unit.id));
      const dockedAircraft = getDockedAircraftForCarrier(state, candidate.id).filter(
        (aircraft) => !groupIds.has(aircraft.id),
      );
      return dockedAircraft.length + group.length <= capacity;
    }) || null;
  }

  function hasCompatibleSupportShip(unit, row, col, state, unitRules) {
    if (!unit.isAircraft) {
      return false;
    }

    return state.units.some((candidate) => {
      if (candidate.dockedOnCarrierId || candidate.owner !== unit.owner) {
        return false;
      }

      const capacity = getCarrierAircraftCapacity(candidate, unitRules);
      if (capacity <= 0) {
        return false;
      }

      if (!getTransportableAircraftTypes(candidate, unitRules).includes(unit.type)) {
        return false;
      }

      const distance = Math.abs(candidate.row - row) + Math.abs(candidate.col - col);
      const supportRange =
        (candidate.type === 'carrier' && candidate.admiralLoaded) ||
        (candidate.type === 'battleship' && candidate.admiralLoaded && unit.type === 'helicopter')
          ? 6
          : 4;
      return distance <= supportRange;
    });
  }

  function hasFriendlyShipyardSupport(unit, row, col, state) {
    if (!unit.isAircraft || (unit.type !== 'plane' && unit.type !== 'f35' && unit.type !== 'drone')) {
      return false;
    }

    const shipyards = state.shipyards || [];
    return shipyards.some((shipyard) => {
      if (!areOwnersAllied(state, shipyard.player, unit.owner)) {
        return false;
      }

      const distance = Math.abs(shipyard.row - row) + Math.abs(shipyard.col - col);
      return distance <= 4;
    });
  }

  function hasCompatibleSupportTransport(unit, row, col, state, unitRules) {
    if (!unit.isAircraft) {
      return true;
    }

    if (getUnitRule(unit, unitRules).supportRangeExempt) {
      return true;
    }

    return (
      hasFriendlyShipyardSupport(unit, row, col, state) ||
      hasCompatibleSupportShip(unit, row, col, state, unitRules) ||
      Boolean(worldMap && worldMap.hasTerritoryAirSupport(state, unit.owner, row, col))
    );
  }

  function isWithinBounds(row, col, state) {
    return row >= 0 && col >= 0 && row < state.grid.length && col < state.grid[0].length;
  }

  function isPlayerOwner(owner) {
    return owner === 1 || owner === 2 || owner === 3 || owner === 4;
  }

  function getTeamIdForOwner(state, owner) {
    if (!isPlayerOwner(owner)) {
      return null;
    }

    return state.teams?.[owner] ?? owner;
  }

  function areOwnersAllied(state, ownerA, ownerB) {
    if (ownerA === ownerB) {
      return true;
    }

    if (!isPlayerOwner(ownerA) || !isPlayerOwner(ownerB)) {
      return false;
    }

    if (state.objectiveMode === 'zombie') {
      const zombiePlayers = Array.isArray(state.zombiePlayers) && state.zombiePlayers.length > 0
        ? state.zombiePlayers
        : (state.zombiePlayer ? [state.zombiePlayer] : []);
      return zombiePlayers.includes(ownerA) === zombiePlayers.includes(ownerB);
    }

    return getTeamIdForOwner(state, ownerA) === getTeamIdForOwner(state, ownerB);
  }

  function getDestinationOccupancy(unitOrGroup, row, col, state) {
    const group = normalizeGroup(unitOrGroup);
    const movingIds = new Set(group.map((unit) => unit.id));
    const occupants = getTileUnits(state, row, col).filter((unit) => !movingIds.has(unit.id));
    const nonMineOccupants = occupants.filter((unit) => unit.type !== 'mine');
    const stackRelevantOccupants = nonMineOccupants.filter((unit) => unit.type !== 'flag_bridge');
    // World map: a dock changes hands with the land, so troops can walk onto one
    // (otherwise a one-square territory with an enemy dock could never be taken).
    const troopsTakeDocks = Boolean(worldMap && worldMap.isWorldState(state) && group.length > 0 &&
      group.every((unit) => worldMap.isFootTroop(unit)));

    return {
      occupants,
      nonMineOccupants,
      enemyOccupants: stackRelevantOccupants.filter((unit) =>
        !areOwnersAllied(state, unit.owner, group[0].owner) && !(troopsTakeDocks && unit.type === 'dock')),
      friendlyOccupants: stackRelevantOccupants.filter((unit) => areOwnersAllied(state, unit.owner, group[0].owner)),
      mineOccupants: occupants.filter((unit) => unit.type === 'mine'),
    };
  }

  function hasFlagCarrier(unitOrGroup) {
    return normalizeGroup(unitOrGroup).some(
      (unit) => unit.carryingFlagOwner || (unit.carryingSealTeamId && unit.type !== 'swcc'),
    );
  }

  function isFriendlyShipyardTile(owner, row, col, state) {
    return (state.shipyards || []).some(
      (shipyard) => shipyard.player === owner && shipyard.row === row && shipyard.col === col,
    );
  }

  function canGroupUseTerrain(unitOrGroup, row, col, state, unitRules) {
    const terrainType = getTerrainType(row, col, state);
    return normalizeGroup(unitOrGroup).every((unit) => {
      const terrainAllowed = getUnitRule(unit, unitRules).terrainAllowed || [];
      return terrainAllowed.includes(terrainType);
    });
  }

  function canMarineOccupyDestination(unit, row, col, state, unitRules) {
    if (unit.type !== 'marine' && unit.type !== 'marine_raider') {
      return true;
    }

    if (getTerrainType(row, col, state) === 'island' || isMarineCoastalWaterTile(row, col, state)) {
      return true;
    }

    if (unit.type === 'marine_raider') {
      return false;
    }

    return Boolean(getAvailableFriendlyTransportForMarine(unit, row, col, state, unitRules));
  }

  function canTransportPickUpDestinationMarines(unit, row, col, state, unitRules) {
    if (!canUnitTransportMarine(unit, unitRules) || unit.dockedOnCarrierId || unit.transportedByUnitId) {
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

    if (unit.type === 'swcc') {
      return getTransportedInfantryCountForUnit(state, unit.id) < 1;
    }

    const availableSlots = getMarineCapacity(unit, unitRules) - getTransportedMarinesForUnit(state, unit.id).length;
    return availableSlots > 0;
  }

  function canUnitEndOnTile(unitOrGroup, row, col, state, options) {
    const group = normalizeGroup(unitOrGroup);
    const { unitRules, config } = options;
    const allAircraft = group.every((unit) => unit.isAircraft);

    if (group.length === 0) {
      return false;
    }

    if (!isWithinBounds(row, col, state)) {
      return false;
    }

    const sameTile = group.every((unit) => unit.row === row && unit.col === col);
    if (sameTile) {
      return true;
    }

    if (!canGroupUseTerrain(group, row, col, state, unitRules)) {
      return false;
    }

    if (group.length === 1 && !hasCompatibleSupportTransport(group[0], row, col, state, unitRules)) {
      return false;
    }

    if (group.length > 1 && allAircraft && !group.every((unit) => hasCompatibleSupportTransport(unit, row, col, state, unitRules))) {
      return false;
    }

    const occupancy = getDestinationOccupancy(group, row, col, state);
    if (occupancy.enemyOccupants.length > 0) {
      return false;
    }

    const marineBoardingTransport =
      group.length === 1
        ? getAvailableFriendlyTransportForMarine(group[0], row, col, state, unitRules)
        : null;

    if (group.length === 1 && !canMarineOccupyDestination(group[0], row, col, state, unitRules)) {
      return false;
    }

    const landingCarrier =
      group.length === 1
        ? getAvailableFriendlyCarrierForAircraft(group[0], row, col, state, unitRules)
        : group.every((unit) => unit.isAircraft)
          ? getAvailableFriendlyCarrierForAircraftGroup(group, row, col, state, unitRules)
          : null;

    if (landingCarrier) {
      return true;
    }

    if (marineBoardingTransport) {
      return true;
    }

    if (group.length === 1 && canTransportPickUpDestinationMarines(group[0], row, col, state, unitRules)) {
      return true;
    }

    const destinationIsFriendlyShipyard = isFriendlyShipyardTile(group[0].owner, row, col, state);

    if (hasFlagCarrier(group) && occupancy.friendlyOccupants.length > 0 && !destinationIsFriendlyShipyard) {
      return false;
    }

    if (
      occupancy.friendlyOccupants.some((unit) => unit.carryingFlagOwner || (unit.carryingSealTeamId && unit.type !== 'swcc')) &&
      !destinationIsFriendlyShipyard
    ) {
      return false;
    }

    if (allAircraft) {
      return true;
    }

    const friendlySurfaceCount = occupancy.friendlyOccupants.filter((unit) => !unit.isAircraft).length;
    const movingSurfaceCount = group.filter((unit) => !unit.isAircraft).length;
    if (worldMap && worldMap.troopsIgnoreStackLimit(group, row, col, state)) {
      return true;
    }
    return friendlySurfaceCount + movingSurfaceCount <= config.maxUnitsPerTile;
  }

  function canUnitInitiateMovement(unitOrGroup, unitRules, state) {
    return normalizeGroup(unitOrGroup).every((unit) => {
      if (state && isUnitOnSubmergedSubmarine(state, unit)) {
        return false;
      }

      if (unit.isAircraft || getUnitRule(unit, unitRules).canSplitMove) {
        return !unit.hasActed;
      }

      return !unit.movedThisTurn;
    });
  }

  function canMarineContinuePath(unit, row, col, state, unitRules) {
    if (unit.type !== 'marine' && unit.type !== 'marine_raider') {
      return true;
    }

    if (unit.transportedByUnitId) {
      return true;
    }

    return getTerrainType(row, col, state) === 'island' || isMarineCoastalWaterTile(row, col, state);
  }

  function getMarineStepCost(unit, fromRow, fromCol, toRow, toCol, state) {
    const territoryCost = !worldMap ? null : worldMap.getLandStepCost(unit, fromRow, fromCol, toRow, toCol, state);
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

    return getTerrainType(fromRow, fromCol, state) === 'island' && getTerrainType(toRow, toCol, state) === 'island'
      ? 1
      : 2;
  }

  function getValidMoves(unitOrGroup, state, options) {
    const group = normalizeGroup(unitOrGroup);
    const { unitRules, config } = options;

    if (group.length === 0 || !canUnitInitiateMovement(group, unitRules, state)) {
      return [];
    }

    const originRow = group[0].row;
    const originCol = group[0].col;
    const sameOrigin = group.every((unit) => unit.row === originRow && unit.col === originCol);
    // World map: troops anywhere in one territory march together.
    const territoryGroup = Boolean(worldMap && worldMap.isTerritoryGroup(group, state));

    if (!sameOrigin && !territoryGroup) {
      return [];
    }

    const maxDistance = getGroupMovementAllowance(group, unitRules);
    const allAircraft = group.every((unit) => unit.isAircraft);
    const queue = [{ row: originRow, col: originCol, distance: 0 }];
    const minDistanceToTile = new Map();
    minDistanceToTile.set(`${originRow},${originCol}`, 0);
    const validMoves = [[originRow, originCol]];
    const directions = [
      { rowDelta: -1, colDelta: 0, cost: 1 },  // north
      { rowDelta: 1, colDelta: 0, cost: 1 },   // south
      { rowDelta: 0, colDelta: -1, cost: 1 },  // west
      { rowDelta: 0, colDelta: 1, cost: 1 },   // east
      { rowDelta: -1, colDelta: -1, cost: 2 }, // northwest
      { rowDelta: -1, colDelta: 1, cost: 2 },  // northeast
      { rowDelta: 1, colDelta: -1, cost: 2 },  // southwest
      { rowDelta: 1, colDelta: 1, cost: 2 },   // southeast
    ];

    while (queue.length > 0) {
      const current = queue.shift();

      if (!current || current.distance > maxDistance) {
        continue;
      }

      const territorySteps = (group.length === 1 || territoryGroup) && worldMap
        ? worldMap.getTroopLandNeighbors(group[0], current.row, current.col, state).map((cell) => ({
          rowDelta: cell.row - current.row,
          colDelta: cell.col - current.col,
          cost: 1,
        }))
        : [];
      for (const { rowDelta, colDelta, cost } of directions.concat(territorySteps)) {
        const nextRow = current.row + rowDelta;
        const nextCol = current.col + colDelta;
        const stepCost =
          group.length === 1 || territoryGroup
            ? getMarineStepCost(group[0], current.row, current.col, nextRow, nextCol, state)
            : cost;
        const newDistance = current.distance + stepCost;

        if (newDistance > maxDistance) {
          continue;
        }

        const tileKey = `${nextRow},${nextCol}`;

        if (!isWithinBounds(nextRow, nextCol, state)) {
          continue;
        }

        const existingDistance = minDistanceToTile.get(tileKey);
        if (existingDistance !== undefined && existingDistance <= newDistance) {
          continue;
        }

        minDistanceToTile.set(tileKey, newDistance);

        if (!canGroupUseTerrain(group, nextRow, nextCol, state, unitRules)) {
          continue;
        }

        // World map troops: no wading into the sea (boarding a ship is fine), and
        // the territory they leave keeps at least one of your troops.
        const troopBlock = worldMap ? worldMap.getTroopMoveBlock(group, nextRow, nextCol, state) : null;
        if (troopBlock === 'hold') {
          continue;
        }
        if (troopBlock === 'water' && !(group.length === 1 && getAvailableFriendlyTransportForMarine(group[0], nextRow, nextCol, state, unitRules))) {
          continue;
        }
        // ...and troops aboard a ship step off onto land or another ship, never into open sea.
        if (worldMap && group.length === 1 && group[0].transportedByUnitId && worldMap.isWorldState(state) && worldMap.isFootTroop(group[0]) &&
          !worldMap.getTerritoryAt(state, nextRow, nextCol) && !getAvailableFriendlyTransportForMarine(group[0], nextRow, nextCol, state, unitRules)) {
          continue;
        }

        if (group.length === 1 && !canMarineContinuePath(group[0], originRow, originCol, state, unitRules)) {
          continue;
        }

        if (allAircraft && !group.every((unit) => hasCompatibleSupportTransport(unit, nextRow, nextCol, state, unitRules))) {
          continue;
        }

        const occupancy = getDestinationOccupancy(group, nextRow, nextCol, state);
        const marineBoardingTransport =
          group.length === 1
            ? getAvailableFriendlyTransportForMarine(group[0], nextRow, nextCol, state, unitRules)
            : null;
        const landingCarrier =
          group.length === 1
            ? getAvailableFriendlyCarrierForAircraft(group[0], nextRow, nextCol, state, unitRules)
            : group.every((unit) => unit.isAircraft)
              ? getAvailableFriendlyCarrierForAircraftGroup(group, nextRow, nextCol, state, unitRules)
              : null;
        const friendlySurfaceCount = occupancy.friendlyOccupants.filter((unit) => !unit.isAircraft).length;
        const movingSurfaceCount = group.filter((unit) => !unit.isAircraft).length;
        const exceedsFriendlyCapacity =
          friendlySurfaceCount + movingSurfaceCount > config.maxUnitsPerTile &&
          !(worldMap && worldMap.troopsIgnoreStackLimit(group, nextRow, nextCol, state)) &&
          !allAircraft &&
          !landingCarrier &&
          !marineBoardingTransport;
        const groupHasFlagCarrier = hasFlagCarrier(group);
        const tileHasFlagCarrier = occupancy.friendlyOccupants.some(
          (unit) => unit.carryingFlagOwner || (unit.carryingSealTeamId && unit.type !== 'swcc'),
        );

        if (occupancy.enemyOccupants.length > 0) {
          if (allAircraft) {
            queue.push({ row: nextRow, col: nextCol, distance: newDistance });
          }
          continue;
        }

        if (group.length === 1 && !canMarineOccupyDestination(group[0], nextRow, nextCol, state, unitRules)) {
          continue;
        }

        if ((groupHasFlagCarrier && occupancy.friendlyOccupants.length > 0) || tileHasFlagCarrier) {
          continue;
        }

        if (exceedsFriendlyCapacity) {
          queue.push({ row: nextRow, col: nextCol, distance: newDistance });
          continue;
        }

        const alreadyInValidMoves = validMoves.some(([r, c]) => r === nextRow && c === nextCol);
        if (!alreadyInValidMoves) {
          validMoves.push([nextRow, nextCol]);
        }
        queue.push({ row: nextRow, col: nextCol, distance: newDistance });
      }
    }

    if (typeof options.onDistances === 'function') {
      options.onDistances(minDistanceToTile);
    }
    return validMoves;
  }

  // Move points a legal move really costs (detours round islands and other fleets included),
  // or undefined when the square can't be reached.
  function getMoveDistance(unitOrGroup, state, options, row, col) {
    let distances = null;
    getValidMoves(unitOrGroup, state, { ...options, onDistances: (map) => { distances = map; } });
    return distances ? distances.get(`${row},${col}`) : undefined;
  }

  function applyPostMoveEffects(state, unitOrGroup, mapData) {
    const group = normalizeGroup(unitOrGroup);

    for (const unit of group) {
      const island = state.islands.find(
        (candidate) => candidate.row === unit.row && candidate.col === unit.col,
      );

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

      // Use the game's own shipyards: 3-4 player games and some layouts place
      // yards differently from the static rules/map.json list.
      const shipyards = Array.isArray(state.shipyards) && state.shipyards.length > 0
        ? state.shipyards
        : mapData.shipyards;
      const shipyard = shipyards.find(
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
    }

    return state;
  }

  return {
    getUnitMovementAllowance,
    getGroupMovementAllowance,
    canUnitInitiateMovement,
    canUnitEndOnTile,
    getValidMoves,
    getMoveDistance,
    applyPostMoveEffects,
  };
});
