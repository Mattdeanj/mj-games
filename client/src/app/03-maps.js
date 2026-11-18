function normalizeGameSetupSettings(settings) {
  const explicitMode = settings?.boardLayoutMode;
  const boardLayoutMode =
    explicitMode === 'random' || explicitMode === 'arctic' || explicitMode === 'strait' || explicitMode === 'custom' || explicitMode === 'open_ocean' || explicitMode === 'world_map'
      ? explicitMode
      : settings?.randomizeTerrain
        ? 'random'
        : 'random';
  const objectiveMode =
    gameSetupObjectiveMode(settings?.objectiveMode, boardLayoutMode);
  const weatherMode = settings?.weatherMode === 'foggy' || settings?.weatherMode === 'stormy' ? settings.weatherMode : 'clear';
  const opponentType = settings?.opponentType === 'cpu' ? 'cpu' : 'human';
  const cpuDifficulty =
    settings?.cpuDifficulty === 'easy' || settings?.cpuDifficulty === 'hard'
      ? settings.cpuDifficulty
      : 'medium';
  const gauntletStyle = settings?.gauntletStyle === 'coop' ? 'coop' : 'solo';
  const gauntletDifficulty = settings?.gauntletDifficulty === 'extreme' ? 'extreme' : 'normal';
  const isWaveObjective = objectiveMode === 'gauntlet' || objectiveMode === 'harbor_town';
  const localPlayerCount = isWaveObjective
    ? (gauntletStyle === 'coop'
      ? (objectiveMode === 'harbor_town' ? 3 : (gauntletDifficulty === 'extreme' ? 4 : 3))
      : (objectiveMode === 'harbor_town' ? 2 : (gauntletDifficulty === 'extreme' ? 3 : 2)))
    : (settings?.localPlayerCount === 3 || settings?.localPlayerCount === 4 ? settings.localPlayerCount : 2);
  const requestedLocalTeamMode = getValidLocalTeamModes(localPlayerCount).includes(settings?.localTeamMode)
    ? settings.localTeamMode
    : 'ffa';
  const localTeamMode = isWaveObjective
    ? (gauntletStyle === 'coop' ? (objectiveMode === 'harbor_town' ? 'p12_vs_p3' : (gauntletDifficulty === 'extreme' ? 'p12_vs_p34' : 'p12_vs_p3')) : 'ffa')
    : objectiveMode === 'zombie' ? 'ffa' : requestedLocalTeamMode;
  const seatModes = getNormalizedSeatModes({ ...(settings || {}), localPlayerCount });
  if (isWaveObjective) {
    const firstEnemy = gauntletStyle === 'coop' ? 3 : 2;
    for (let player = firstEnemy; player <= localPlayerCount; player += 1) seatModes[player] = 'cpu';
  }
  const playerStartingResources = getNormalizedPlayerStartingResources({ ...(settings || {}), localPlayerCount, seatModes });
  const zombiePlayers = getNormalizedZombiePlayers({ ...(settings || {}), localPlayerCount, seatModes });
  const islandDensity =
    objectiveMode === 'harbor_town'
      ? 'dense'
      : settings?.islandDensity === 'scarce' || settings?.islandDensity === 'dense'
      ? settings.islandDensity
      : 'normal';
  const openOceanStartingResources =
    settings?.openOceanStartingResources === 10 ||
    settings?.openOceanStartingResources === 20 ||
    settings?.openOceanStartingResources === 30 ||
    settings?.openOceanStartingResources === 40 ||
    settings?.openOceanStartingResources === 50
      ? settings.openOceanStartingResources
      : 30;
  const customIslandCells = Array.isArray(settings?.customIslandCells)
    ? settings.customIslandCells
      .filter((cell) => Number.isInteger(cell?.row) && Number.isInteger(cell?.col))
      .map((cell) => ({ row: cell.row, col: cell.col }))
    : [];

  return {
    ...DEFAULT_GAME_SETUP_SETTINGS,
    boardLayoutMode: objectiveMode === 'harbor_town' ? 'random' : boardLayoutMode,
    randomizeTerrain: objectiveMode === 'harbor_town' || boardLayoutMode === 'random' || boardLayoutMode === 'arctic',
    weatherMode,
    objectiveMode,
    gauntletStyle,
    gauntletDifficulty,
    islandDensity,
    openOceanStartingResources,
    customIslandCells,
    opponentType: localPlayerCount > 2 ? 'human' : opponentType,
    cpuDifficulty,
    localPlayerCount,
    localTeamMode,
    seatModes,
    playerStartingResources,
    zombiePlayers,
    ...(settings?.scenarioSetup ? { scenarioSetup: settings.scenarioSetup } : {}),
  };
}

function gameSetupObjectiveMode(objectiveMode, boardLayoutMode) {
  if (
    objectiveMode === 'capture_flag' ||
    objectiveMode === 'king_of_hill' ||
    objectiveMode === 'smear_engineer' ||
    objectiveMode === 'pirate_killer' ||
    objectiveMode === 'zombie' ||
    objectiveMode === 'gauntlet' ||
    objectiveMode === 'harbor_town'
  ) {
    return objectiveMode;
  }

  return 'carrier_elimination';
}

function resolveMapDataForSettings(settings = gameSetupSettings) {
  const normalizedSettings = normalizeGameSetupSettings(settings);

  if (normalizedSettings.objectiveMode === 'harbor_town') {
    const gridSize = 11;
    const harborShipyard = { player: normalizedSettings.gauntletStyle === 'coop' ? 3 : 2, row: 5, col: 5 };
    return {
      ...currentMapData,
      gridSize,
      islands: [
        { row: 4, col: 4, value: 3, territoryId: 'harbor-nw', territoryName: 'Harbor Town Northwest', territoryAbbr: 'HNW', isHarborTown: true },
        { row: 4, col: 5, value: 3, territoryId: 'harbor-n', territoryName: 'Harbor Town North', territoryAbbr: 'HN', isHarborTown: true },
        { row: 4, col: 6, value: 3, territoryId: 'harbor-ne', territoryName: 'Harbor Town Northeast', territoryAbbr: 'HNE', isHarborTown: true },
        { row: 5, col: 4, value: 3, territoryId: 'harbor-w', territoryName: 'Harbor Town West', territoryAbbr: 'HW', isHarborTown: true },
        { row: 5, col: 6, value: 3, territoryId: 'harbor-e', territoryName: 'Harbor Town East', territoryAbbr: 'HE', isHarborTown: true },
        { row: 1, col: 5, value: 3, territoryName: 'North Battery', territoryAbbr: 'NBT', isFortified: true },
        { row: 3, col: 8, value: 3, territoryName: 'East Battery', territoryAbbr: 'EBT', isFortified: true },
        { row: 8, col: 5, value: 3, territoryName: 'South Battery', territoryAbbr: 'SBT', isFortified: true },
        { row: 3, col: 2, value: 3, territoryName: 'West Battery', territoryAbbr: 'WBT', isFortified: true },
        { row: 1, col: 2, value: 2, isRocky: true }, { row: 2, col: 8, value: 2, isRocky: true }, { row: 8, col: 2, value: 2, isRocky: true },
        { row: 9, col: 8, value: 2, isRocky: true }, { row: 1, col: 7, value: 1, isRocky: true }, { row: 8, col: 4, value: 1, isRocky: true },
      ],
      shipyards: [harborShipyard],
      startingUnits: {
        player1: currentMapData.startingUnits.player1.map((entry) => ({ ...entry, row: 0, col: 0 })),
        player2: currentMapData.startingUnits.player2.map((entry) => ({ ...entry, row: 0, col: 0 })),
        player3: [],
        player4: [],
      },
      startingResources: currentMapData.startingResources,
    };
  }

  if (normalizedSettings.boardLayoutMode === 'strait') {
    const gridSize = 11;
    const playerCount = getNormalizedLocalPlayerCount(settings);
    const waterKeys = new Set();
    const addWaterRect = (rowStart, rowEnd, colStart, colEnd) => {
      for (let row = rowStart; row <= rowEnd; row += 1) {
        for (let col = colStart; col <= colEnd; col += 1) {
          waterKeys.add(`${row},${col}`);
        }
      }
    };

    addWaterRect(4, 6, 0, 2);
    addWaterRect(4, 6, 8, 10);
    addWaterRect(5, 5, 3, 7);
    if (playerCount > 2) {
      addWaterRect(0, 10, 5, 5);
    }

    const buildCells = (rowStart, rowEnd, colStart, colEnd) => {
      const cells = [];
      for (let row = rowStart; row <= rowEnd; row += 1) {
        for (let col = colStart; col <= colEnd; col += 1) {
          if (!waterKeys.has(`${row},${col}`)) {
            cells.push({ row, col });
          }
        }
      }
      return cells;
    };

    const leftShipyard = { player: 1, row: 5, col: 1 };
    const rightShipyard = { player: 2, row: 5, col: 9 };

    return {
      ...currentMapData,
      gridSize,
      islands: [
        { territoryId: 'strait-nw', territoryName: 'Northwest Bank', territoryAbbr: 'NW', row: 1, col: 2, value: 2, cells: buildCells(0, 4, 0, 3) },
        { territoryId: 'strait-nc', territoryName: 'North Channel Bank', territoryAbbr: 'NC', row: 2, col: 5, value: 3, cells: buildCells(0, 4, 4, 6) },
        { territoryId: 'strait-ne', territoryName: 'Northeast Bank', territoryAbbr: 'NE', row: 1, col: 8, value: 2, cells: buildCells(0, 4, 7, 10) },
        { territoryId: 'strait-sw', territoryName: 'Southwest Bank', territoryAbbr: 'SW', row: 9, col: 2, value: 2, cells: buildCells(6, 10, 0, 3) },
        { territoryId: 'strait-sc', territoryName: 'South Channel Bank', territoryAbbr: 'SC', row: 8, col: 5, value: 3, cells: buildCells(6, 10, 4, 6) },
        { territoryId: 'strait-se', territoryName: 'Southeast Bank', territoryAbbr: 'SE', row: 9, col: 8, value: 2, cells: buildCells(6, 10, 7, 10) },
      ].map((territory) => ({
        ...territory,
        cells: territory.cells.map((cell) => ({ ...cell })),
      })),
      shipyards: [leftShipyard, rightShipyard],
      startingUnits: {
        player1: currentMapData.startingUnits.player1.map((entry) => ({
          ...entry,
          row: leftShipyard.row,
          col: leftShipyard.col,
        })),
        player2: currentMapData.startingUnits.player2.map((entry) => ({
          ...entry,
          row: rightShipyard.row,
          col: rightShipyard.col,
        })),
      },
    };
  }

  if (normalizedSettings.boardLayoutMode === 'world_map') {
    const centerRow = 17;
    const leftCol = 1;
    const rightCol = 32;

    return {
      ...currentMapData,
      gridSize: 34,
      islands: WORLD_MAP_TERRITORIES.map((island) => ({
        ...island,
        cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
      })),
      shipyards: [
        { player: 1, row: centerRow, col: leftCol },
        { player: 2, row: centerRow, col: rightCol },
      ],
      startingUnits: {
        player1: currentMapData.startingUnits.player1.map((entry) => ({
          ...entry,
          row: centerRow,
          col: leftCol,
        })),
        player2: currentMapData.startingUnits.player2.map((entry) => ({
          ...entry,
          row: centerRow,
          col: rightCol,
        })),
      },
    };
  }

  if (normalizedSettings.boardLayoutMode !== 'open_ocean') {
    if (normalizedSettings.boardLayoutMode === 'arctic') {
      return {
        ...currentMapData,
        startingResources: normalizedSettings.openOceanStartingResources ?? currentMapData.startingResources ?? 30,
      };
    }

    return currentMapData;
  }

  const centerRow = Math.floor(currentMapData.gridSize / 2);
  const leftCol = 1;
  const rightCol = currentMapData.gridSize - 2;

  return {
    ...currentMapData,
    islands: [],
    shipyards: [
      { player: 1, row: centerRow, col: leftCol },
      { player: 2, row: centerRow, col: rightCol },
    ],
    startingResources: normalizedSettings.openOceanStartingResources ?? 30,
    startingUnits: {
      player1: currentMapData.startingUnits.player1.map((entry) => ({
        ...entry,
        row: centerRow,
        col: leftCol,
      })),
      player2: currentMapData.startingUnits.player2.map((entry) => ({
        ...entry,
        row: centerRow,
        col: rightCol,
      })),
    },
  };
}

function cloneStartingUnitsByPlayer(startingUnits = {}) {
  const cloned = {};
  Object.entries(startingUnits).forEach(([key, entries]) => {
    cloned[key] = Array.isArray(entries)
      ? entries.map((entry) => ({ ...entry }))
      : [];
  });
  return cloned;
}

function getStartingUnitsKeyForPlayer(playerNumber) {
  return `player${playerNumber}`;
}

function removeShipyardCellsFromIslandLayout(islands, shipyards) {
  const reservedKeys = new Set(shipyards.map((shipyard) => `${shipyard.row},${shipyard.col}`));
  return islands.reduce((nextIslands, island) => {
    const cells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];
    const remainingCells = cells.filter((cell) => !reservedKeys.has(`${cell.row},${cell.col}`));
    if (remainingCells.length === 0) {
      return nextIslands;
    }
    nextIslands.push({
      ...island,
      row: remainingCells[0].row,
      col: remainingCells[0].col,
      cells: island.cells?.length ? remainingCells.map((cell) => ({ ...cell })) : undefined,
    });
    return nextIslands;
  }, []);
}

function augmentLocalMapDataForPlayerCount(baseMapData, settings = gameSetupSettings) {
  const localPlayerCount = getNormalizedLocalPlayerCount(settings);
  if (localPlayerCount <= 2) {
    return baseMapData;
  }

  const nextMapData = {
    ...baseMapData,
    shipyards: baseMapData.shipyards.map((shipyard) => ({ ...shipyard })),
    islands: baseMapData.islands.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? undefined,
    })),
    startingUnits: cloneStartingUnitsByPlayer(baseMapData.startingUnits),
  };
  const middleCol = Math.floor(baseMapData.gridSize / 2);
  const extraShipyards = [];

  if (localPlayerCount >= 3) {
    extraShipyards.push({ player: 3, row: 0, col: middleCol });
    nextMapData.startingUnits[getStartingUnitsKeyForPlayer(3)] =
      (baseMapData.startingUnits.player1 || []).map((entry) => ({
        ...entry,
        row: 0,
        col: middleCol,
      }));
  }

  if (localPlayerCount >= 4) {
    extraShipyards.push({ player: 4, row: baseMapData.gridSize - 1, col: middleCol });
    nextMapData.startingUnits[getStartingUnitsKeyForPlayer(4)] =
      (baseMapData.startingUnits.player1 || []).map((entry) => ({
        ...entry,
        row: baseMapData.gridSize - 1,
        col: middleCol,
      }));
  }

  nextMapData.shipyards = [...nextMapData.shipyards, ...extraShipyards];
  nextMapData.islands = removeShipyardCellsFromIslandLayout(nextMapData.islands, nextMapData.shipyards);
  return nextMapData;
}

function findNearestWaterTile(grid, startRow, startCol, preferredDirections = []) {
  const seen = new Set();
  const queue = [{ row: startRow, col: startCol }, ...preferredDirections];

  while (queue.length > 0) {
    const current = queue.shift();
    const key = `${current.row},${current.col}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    if (
      current.row < 0 ||
      current.col < 0 ||
      current.row >= grid.length ||
      current.col >= grid[0].length
    ) {
      continue;
    }

    if (grid[current.row][current.col] === 0) {
      return current;
    }

    queue.push(
      { row: current.row, col: current.col - 1 },
      { row: current.row, col: current.col + 1 },
      { row: current.row - 1, col: current.col },
      { row: current.row + 1, col: current.col },
    );
  }

  return { row: startRow, col: startCol };
}

function createFlagsForState(activeMapData, settings, grid, islands = []) {
  const normalizedSettings = normalizeGameSetupSettings(settings);
  if (normalizedSettings.objectiveMode === 'capture_flag') {
    return [1, 2].map((owner) => {
      const shipyard =
        activeMapData.shipyards.find((candidate) => candidate.player === owner) ||
        currentMapData.shipyards.find((candidate) => candidate.player === owner);
      const fallbackRow = Math.floor(activeMapData.gridSize / 2);
      const fallbackCol = owner === 1 ? 1 : activeMapData.gridSize - 2;

      if (!shipyard) {
        const waterTile = findNearestWaterTile(grid, fallbackRow, fallbackCol);
        return {
          owner,
          homeRow: waterTile.row,
          homeCol: waterTile.col,
          row: waterTile.row,
          col: waterTile.col,
        };
      }

      const preferredCol = owner === 1 ? shipyard.col + 1 : shipyard.col - 1;
      const waterTile = findNearestWaterTile(
        grid,
        shipyard.row,
        preferredCol,
        [{ row: shipyard.row, col: preferredCol }],
      );
      return {
        owner,
        homeRow: waterTile.row,
        homeCol: waterTile.col,
        row: waterTile.row,
        col: waterTile.col,
      };
    });
  }

  if (normalizedSettings.objectiveMode === 'smear_engineer') {
    const centerRow = Math.floor(activeMapData.gridSize / 2);
    const centerCol = Math.floor(activeMapData.gridSize / 2);
    const centerIsland = islands.find((island) => island.row === centerRow && island.col === centerCol);
    if (centerIsland) {
      centerIsland.isFrozen = false;
      grid[centerRow][centerCol] = 1;
    }
    const waterTile = findNearestWaterTile(grid, centerRow, centerCol);
    return [{
      owner: 'engineer',
      homeRow: waterTile.row,
      homeCol: waterTile.col,
      row: waterTile.row,
      col: waterTile.col,
    }];
  }

  return [];
}

function resolveHillIslandLayout(activeMapData, islands) {
  if (!Array.isArray(islands) || islands.length === 0) {
    return null;
  }

  const centerRow = Math.floor(activeMapData.gridSize / 2);
  const centerCol = Math.floor(activeMapData.gridSize / 2);
  const shipyards = (activeMapData.shipyards || []).filter((shipyard) => isHumanPlayerOwner(shipyard.player));
  const reserved = getReservedStartingKeys(activeMapData);
  const exactCenter = islands.find((island) => island.row === centerRow && island.col === centerCol);
  if (exactCenter) {
    exactCenter.value = 3;
    return exactCenter;
  }

  const fairCandidates = islands
    .filter((island) => {
      if (shipyards.length <= 1) {
        return true;
      }

      const distances = shipyards.map((shipyard) => getDistance(island.row, island.col, shipyard.row, shipyard.col));
      return Math.max(...distances) - Math.min(...distances) <= 1;
    })
    .sort((a, b) => {
      const aDistances = shipyards.map((shipyard) => getDistance(a.row, a.col, shipyard.row, shipyard.col));
      const bDistances = shipyards.map((shipyard) => getDistance(b.row, b.col, shipyard.row, shipyard.col));
      const aSpread = aDistances.length ? Math.max(...aDistances) - Math.min(...aDistances) : 0;
      const bSpread = bDistances.length ? Math.max(...bDistances) - Math.min(...bDistances) : 0;
      if (aSpread !== bSpread) {
        return aSpread - bSpread;
      }
      const aCenterDistance = getDistance(a.row, a.col, centerRow, centerCol);
      const bCenterDistance = getDistance(b.row, b.col, centerRow, centerCol);
      return aCenterDistance - bCenterDistance;
    });

  if (fairCandidates[0]) {
    fairCandidates[0].value = 3;
    return fairCandidates[0];
  }

  const centerKey = `${centerRow},${centerCol}`;
  if (!reserved.has(centerKey)) {
    const createdHill = { row: centerRow, col: centerCol, value: 3 };
    islands.push(createdHill);
    return createdHill;
  }

  return null;
}

function getIslandCells(island) {
  return island?.cells && island.cells.length > 0
    ? island.cells
    : island
      ? [{ row: island.row, col: island.col }]
      : [];
}

function islandContainsCell(island, row, col) {
  return getIslandCells(island).some((cell) => cell.row === row && cell.col === col);
}

function getIslandAtCell(state, row, col) {
  return state?.islands?.find((island) => islandContainsCell(island, row, col)) || null;
}

function isAdjacentToIsland(unit, island) {
  return getIslandCells(island).some((cell) => getDistance(unit.row, unit.col, cell.row, cell.col) === 1);
}

function isWorldMapState(state) {
  return Boolean(state?.islands?.some((island) => island.continent));
}

const WORLD_MAP_CONTINENT_COLORS = Object.freeze({
  'north-america': '#d9c424',
  'south-america': '#d55731',
  europe: '#4aa8c7',
  africa: '#a88924',
  asia: '#7fcb76',
  australia: '#9d47c6',
});

const WORLD_MAP_RENDER_CONFIG = Object.freeze({
  padding: 8,
  coastInsetRatio: 0.08,
  coastBulgeRatio: 0.18,
  cornerRatio: 0.2,
});

function createSvgElement(tagName, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tagName);
  Object.entries(attributes).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      element.setAttribute(key, String(value));
    }
  });
  return element;
}

function getWorldMapTileSize() {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tile-size')) || 64;
}

function clampColorChannel(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function hexToRgb(hex) {
  const normalized = hex.replace('#', '');
  const safeHex = normalized.length === 3
    ? normalized.split('').map((char) => `${char}${char}`).join('')
    : normalized;
  return {
    r: Number.parseInt(safeHex.slice(0, 2), 16),
    g: Number.parseInt(safeHex.slice(2, 4), 16),
    b: Number.parseInt(safeHex.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((value) => clampColorChannel(value).toString(16).padStart(2, '0')).join('')}`;
}

function mixHexColors(baseHex, targetHex, amount) {
  const base = hexToRgb(baseHex);
  const target = hexToRgb(targetHex);
  return rgbToHex({
    r: base.r + (target.r - base.r) * amount,
    g: base.g + (target.g - base.g) * amount,
    b: base.b + (target.b - base.b) * amount,
  });
}

function shadeHexColor(hex, amount) {
  return amount >= 0
    ? mixHexColors(hex, '#ffffff', amount)
    : mixHexColors(hex, '#111111', Math.abs(amount));
}

function hashText(text) {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) - hash) + text.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getWorldMapTerritoryColor(island) {
  const continentBase = WORLD_MAP_CONTINENT_COLORS[island.continent] || '#75a667';
  const variance = ((hashText(island.territoryId || island.territoryName || `${island.row},${island.col}`) % 5) - 2) * 0.045;
  const variedBase = shadeHexColor(continentBase, variance);
  if (island.owner === 1) {
    return mixHexColors(variedBase, '#161616', 0.18);
  }
  if (island.owner === 2) {
    return mixHexColors(variedBase, '#ebe7df', 0.22);
  }
  return variedBase;
}

function getWorldMapBorderColor(island, isCoast) {
  const base = getWorldMapTerritoryColor(island);
  return isCoast ? shadeHexColor(base, -0.48) : shadeHexColor(base, -0.34);
}

function getWorldMapTerritoryLookup(state) {
  const lookup = new Map();
  state.islands.forEach((island) => {
    getIslandCells(island).forEach((cell) => {
      lookup.set(getTileKey(cell.row, cell.col), island);
    });
  });
  return lookup;
}

function createWorldMapCellPath(x, y, size, neighbors) {
  const inset = size * WORLD_MAP_RENDER_CONFIG.coastInsetRatio;
  const bulge = size * WORLD_MAP_RENDER_CONFIG.coastBulgeRatio;
  const corner = size * WORLD_MAP_RENDER_CONFIG.cornerRatio;

  const topY = neighbors.n ? y : y + inset;
  const rightX = neighbors.e ? x + size : x + size - inset;
  const bottomY = neighbors.s ? y + size : y + size - inset;
  const leftX = neighbors.w ? x : x + inset;

  const topLeftX = neighbors.w ? x : x + corner;
  const topRightX = neighbors.e ? x + size : x + size - corner;
  const rightTopY = neighbors.n ? y : y + corner;
  const rightBottomY = neighbors.s ? y + size : y + size - corner;
  const bottomRightX = neighbors.e ? x + size : x + size - corner;
  const bottomLeftX = neighbors.w ? x : x + corner;
  const leftBottomY = neighbors.s ? y + size : y + size - corner;
  const leftTopY = neighbors.n ? y : y + corner;

  const topEdge = neighbors.n
    ? `L ${topRightX} ${topY}`
    : `Q ${x + (size / 2)} ${y - bulge} ${topRightX} ${topY}`;
  const rightEdge = neighbors.e
    ? `L ${rightX} ${rightBottomY}`
    : `Q ${x + size + bulge} ${y + (size / 2)} ${rightX} ${rightBottomY}`;
  const bottomEdge = neighbors.s
    ? `L ${bottomLeftX} ${bottomY}`
    : `Q ${x + (size / 2)} ${y + size + bulge} ${bottomLeftX} ${bottomY}`;
  const leftEdge = neighbors.w
    ? `L ${leftX} ${leftTopY}`
    : `Q ${x - bulge} ${y + (size / 2)} ${leftX} ${leftTopY}`;

  return [
    `M ${topLeftX} ${topY}`,
    topEdge,
    `Q ${rightX} ${topY} ${rightX} ${rightTopY}`,
    rightEdge,
    `Q ${rightX} ${bottomY} ${bottomRightX} ${bottomY}`,
    bottomEdge,
    `Q ${leftX} ${bottomY} ${leftX} ${leftBottomY}`,
    leftEdge,
    `Q ${leftX} ${topY} ${topLeftX} ${topY}`,
    'Z',
  ].join(' ');
}

function createWorldMapTerrainOverlay(state) {
  const tileSize = getWorldMapTileSize();
  const padding = WORLD_MAP_RENDER_CONFIG.padding;
  const width = (state.grid.length * tileSize) + (padding * 2);
  const height = (state.grid.length * tileSize) + (padding * 2);
  const territoryLookup = getWorldMapTerritoryLookup(state);

  const svg = createSvgElement('svg', {
    class: 'board-grid-terrain',
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const defs = createSvgElement('defs');
  const shadowFilter = createSvgElement('filter', {
    id: 'world-map-shadow',
    x: '-20%',
    y: '-20%',
    width: '140%',
    height: '140%',
  });
  shadowFilter.append(
    createSvgElement('feDropShadow', {
      dx: '0',
      dy: '3',
      stdDeviation: '3',
      'flood-color': 'rgba(12, 24, 36, 0.28)',
    }),
  );
  defs.append(shadowFilter);
  svg.append(defs);

  const glowBackdrop = createSvgElement('rect', {
    x: 0,
    y: 0,
    width,
    height,
    rx: 20,
    fill: 'rgba(16, 36, 58, 0.08)',
  });
  svg.append(glowBackdrop);

  const fillLayer = createSvgElement('g', { filter: 'url(#world-map-shadow)' });
  const borderLayer = createSvgElement('g');

  state.islands.forEach((island) => {
    const fill = getWorldMapTerritoryColor(island);
    const coastStroke = getWorldMapBorderColor(island, true);
    const territoryStroke = getWorldMapBorderColor(island, false);
    const highlight = mixHexColors(fill, '#ffffff', 0.18);
    const blobInsetX = tileSize * 0.08;
    const blobInsetY = tileSize * 0.1;
    const blobWidth = tileSize - (blobInsetX * 2);
    const blobHeight = tileSize - (blobInsetY * 2);
    const blobRadius = tileSize * 0.28;
    const bridgeThickness = tileSize * 0.48;
    const bridgeInset = (tileSize - bridgeThickness) / 2;

    getIslandCells(island).forEach((cell) => {
      const x = padding + (cell.col * tileSize);
      const y = padding + (cell.row * tileSize);
      const neighbors = {
        n: islandContainsCell(island, cell.row - 1, cell.col),
        e: islandContainsCell(island, cell.row, cell.col + 1),
        s: islandContainsCell(island, cell.row + 1, cell.col),
        w: islandContainsCell(island, cell.row, cell.col - 1),
      };

      fillLayer.append(
        createSvgElement('rect', {
          x: x + blobInsetX,
          y: y + blobInsetY,
          width: blobWidth,
          height: blobHeight,
          rx: blobRadius,
          fill,
        }),
      );

      fillLayer.append(
        createSvgElement('ellipse', {
          cx: x + (tileSize * 0.48),
          cy: y + (tileSize * 0.34),
          rx: tileSize * 0.2,
          ry: tileSize * 0.11,
          fill: highlight,
          opacity: 0.18,
        }),
      );

      if (neighbors.e) {
        fillLayer.append(
          createSvgElement('rect', {
            x: x + (tileSize / 2),
            y: y + bridgeInset,
            width: (tileSize / 2) + blobInsetX,
            height: bridgeThickness,
            rx: tileSize * 0.22,
            fill,
          }),
        );
      }

      if (neighbors.s) {
        fillLayer.append(
          createSvgElement('rect', {
            x: x + bridgeInset,
            y: y + (tileSize / 2),
            width: bridgeThickness,
            height: (tileSize / 2) + blobInsetY,
            rx: tileSize * 0.22,
            fill,
          }),
        );
      }

      const northIsland = territoryLookup.get(getTileKey(cell.row - 1, cell.col)) || null;
      const southIsland = territoryLookup.get(getTileKey(cell.row + 1, cell.col)) || null;
      const eastIsland = territoryLookup.get(getTileKey(cell.row, cell.col + 1)) || null;
      const westIsland = territoryLookup.get(getTileKey(cell.row, cell.col - 1)) || null;

      if (eastIsland && eastIsland.territoryId !== island.territoryId) {
        fillLayer.append(
          createSvgElement('rect', {
            x: x + (tileSize / 2),
            y: y + bridgeInset,
            width: (tileSize / 2) + blobInsetX,
            height: bridgeThickness,
            rx: tileSize * 0.22,
            fill: mixHexColors(fill, getWorldMapTerritoryColor(eastIsland), 0.5),
            opacity: 0.98,
          }),
        );
      }

      if (southIsland && southIsland.territoryId !== island.territoryId) {
        fillLayer.append(
          createSvgElement('rect', {
            x: x + bridgeInset,
            y: y + (tileSize / 2),
            width: bridgeThickness,
            height: (tileSize / 2) + blobInsetY,
            rx: tileSize * 0.22,
            fill: mixHexColors(fill, getWorldMapTerritoryColor(southIsland), 0.5),
            opacity: 0.98,
          }),
        );
      }

      if (!eastIsland || eastIsland.territoryId !== island.territoryId) {
        borderLayer.append(
          createSvgElement('line', {
            x1: x + tileSize,
            y1: y + 4,
            x2: x + tileSize,
            y2: y + tileSize - 4,
            stroke: eastIsland ? territoryStroke : coastStroke,
            'stroke-width': eastIsland ? 1.8 : 2.8,
            'stroke-linecap': 'round',
            opacity: eastIsland ? 0.72 : 0.88,
          }),
        );
      }

      if (!southIsland || southIsland.territoryId !== island.territoryId) {
        borderLayer.append(
          createSvgElement('line', {
            x1: x + 4,
            y1: y + tileSize,
            x2: x + tileSize - 4,
            y2: y + tileSize,
            stroke: southIsland ? territoryStroke : coastStroke,
            'stroke-width': southIsland ? 1.8 : 2.8,
            'stroke-linecap': 'round',
            opacity: southIsland ? 0.72 : 0.88,
          }),
        );
      }

      if (!northIsland) {
        borderLayer.append(
          createSvgElement('line', {
            x1: x + 4,
            y1: y,
            x2: x + tileSize - 4,
            y2: y,
            stroke: coastStroke,
            'stroke-width': 2.8,
            'stroke-linecap': 'round',
            opacity: 0.88,
          }),
        );
      }

      if (!westIsland) {
        borderLayer.append(
          createSvgElement('line', {
            x1: x,
            y1: y + 4,
            x2: x,
            y2: y + tileSize - 4,
            stroke: coastStroke,
            'stroke-width': 2.8,
            'stroke-linecap': 'round',
            opacity: 0.88,
          }),
        );
      }
    });
  });

  svg.append(fillLayer, borderLayer);
  return svg;
}

