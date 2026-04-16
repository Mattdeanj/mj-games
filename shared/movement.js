(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  root.NavalMovement = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function normalizeGroup(unitOrGroup) {
    return Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];
  }

  function getUnitRule(unit, unitRules) {
    return unitRules[unit.type] || {};
  }

  function getTerrainType(row, col, state) {
    return state.grid[row]?.[col] === 1 ? 'island' : 'water';
  }

  function getUnitMovementAllowance(unit, unitRules) {
    if (unit.isAircraft && typeof unit.remainingMove === 'number') {
      return unit.remainingMove;
    }

    return getUnitRule(unit, unitRules).move || 0;
  }

  function getGroupMovementAllowance(unitOrGroup, unitRules) {
    const group = normalizeGroup(unitOrGroup);
    return group.reduce(
      (slowest, unit) => Math.min(slowest, getUnitMovementAllowance(unit, unitRules)),
      Number.POSITIVE_INFINITY,
    );
  }

  function getTileUnits(state, row, col) {
    return state.units.filter((unit) => unit.row === row && unit.col === col);
  }

  function isWithinBounds(row, col, state) {
    return row >= 0 && col >= 0 && row < state.grid.length && col < state.grid[0].length;
  }

  function getDestinationOccupancy(unitOrGroup, row, col, state) {
    const group = normalizeGroup(unitOrGroup);
    const movingIds = new Set(group.map((unit) => unit.id));
    const occupants = getTileUnits(state, row, col).filter((unit) => !movingIds.has(unit.id));

    return {
      occupants,
      enemyOccupants: occupants.filter((unit) => unit.owner !== group[0].owner),
      friendlyOccupants: occupants.filter((unit) => unit.owner === group[0].owner),
    };
  }

  function canGroupUseTerrain(unitOrGroup, row, col, state, unitRules) {
    const terrainType = getTerrainType(row, col, state);
    return normalizeGroup(unitOrGroup).every((unit) => {
      const terrainAllowed = getUnitRule(unit, unitRules).terrainAllowed || [];
      return terrainAllowed.includes(terrainType);
    });
  }

  function canUnitEndOnTile(unitOrGroup, row, col, state, options) {
    const group = normalizeGroup(unitOrGroup);
    const { unitRules, config } = options;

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

    const occupancy = getDestinationOccupancy(group, row, col, state);
    if (occupancy.enemyOccupants.length > 0) {
      return false;
    }

    return occupancy.friendlyOccupants.length + group.length <= config.maxUnitsPerTile;
  }

  function canUnitInitiateMovement(unitOrGroup) {
    return normalizeGroup(unitOrGroup).every((unit) => !unit.hasActed);
  }

  function getValidMoves(unitOrGroup, state, options) {
    const group = normalizeGroup(unitOrGroup);
    const { unitRules, config } = options;

    if (group.length === 0 || !canUnitInitiateMovement(group)) {
      return [];
    }

    const originRow = group[0].row;
    const originCol = group[0].col;
    const sameOrigin = group.every((unit) => unit.row === originRow && unit.col === originCol);

    if (!sameOrigin) {
      return [];
    }

    const maxDistance = getGroupMovementAllowance(group, unitRules);
    const allAircraft = group.every((unit) => unit.isAircraft);
    const queue = [{ row: originRow, col: originCol, distance: 0 }];
    const visited = new Set([`${originRow},${originCol}`]);
    const validMoves = [[originRow, originCol]];
    const directions = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    while (queue.length > 0) {
      const current = queue.shift();

      if (!current || current.distance >= maxDistance) {
        continue;
      }

      for (const [rowDelta, colDelta] of directions) {
        const nextRow = current.row + rowDelta;
        const nextCol = current.col + colDelta;
        const key = `${nextRow},${nextCol}`;

        if (!isWithinBounds(nextRow, nextCol, state) || visited.has(key)) {
          continue;
        }

        visited.add(key);

        if (!canGroupUseTerrain(group, nextRow, nextCol, state, unitRules)) {
          continue;
        }

        const occupancy = getDestinationOccupancy(group, nextRow, nextCol, state);
        const exceedsFriendlyCapacity =
          occupancy.friendlyOccupants.length + group.length > config.maxUnitsPerTile;

        if (occupancy.enemyOccupants.length > 0) {
          if (allAircraft) {
            queue.push({ row: nextRow, col: nextCol, distance: current.distance + 1 });
          }
          continue;
        }

        if (exceedsFriendlyCapacity) {
          continue;
        }

        validMoves.push([nextRow, nextCol]);
        queue.push({ row: nextRow, col: nextCol, distance: current.distance + 1 });
      }
    }

    return validMoves;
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

      const shipyard = mapData.shipyards.find(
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
    applyPostMoveEffects,
  };
});
