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



function createSvgElement(tagName, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tagName);
  Object.entries(attributes).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      element.setAttribute(key, String(value));
    }
  });
  return element;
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

/* ================================================================
 * World map board, drawn like a classic world-conquest board: pale ocean
 * with coastal shallows, continents in their traditional colours, jagged
 * hand-drawn borders, serif territory names, sea routes and a compass rose.
 * Drawn once per layout/ownership in grid units and reused across renders.
 * ================================================================ */
const WORLD_MAP_TEAM_COLORS = Object.freeze({
  'team-black': '#1c1c1f',
  'team-grey': '#8c97a3',
  'team-green': '#2f8a5a',
  'team-red': '#a83232',
});
let worldMapOverlayCache = { key: '', svg: null };

function worldMapNoise(x, y, salt) {
  // Deterministic jitter so neighbouring territories share identical borders.
  const n = Math.sin((x * 127.1) + (y * 311.7) + (salt * 74.7)) * 43758.5453;
  return n - Math.floor(n);
}

function getWorldMapVertex(x, y, gridSize) {
  if (x <= 0 || y <= 0 || x >= gridSize || y >= gridSize) return [x, y];
  return [
    x + ((worldMapNoise(x, y, 1) - 0.5) * 0.34),
    y + ((worldMapNoise(x, y, 2) - 0.5) * 0.34),
  ];
}

function getWorldMapMidpoint(x1, y1, x2, y2) {
  // Wobble along each cell edge, also keyed only on position.
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const wobble = (worldMapNoise(mx * 2, my * 2, 3) - 0.5) * 0.3;
  return x1 === x2 ? [mx + wobble, my] : [mx, my + wobble];
}

/** Outline loops (in grid units) around a set of cells. */
function traceCellOutline(cellKeys) {
  const edges = new Map();
  const addEdge = (x1, y1, x2, y2) => {
    const key = `${x1},${y1}`;
    if (!edges.has(key)) edges.set(key, []);
    edges.get(key).push([x2, y2]);
  };
  cellKeys.forEach((key) => {
    const [row, col] = key.split(',').map(Number);
    if (!cellKeys.has(`${row - 1},${col}`)) addEdge(col, row, col + 1, row);
    if (!cellKeys.has(`${row},${col + 1}`)) addEdge(col + 1, row, col + 1, row + 1);
    if (!cellKeys.has(`${row + 1},${col}`)) addEdge(col + 1, row + 1, col, row + 1);
    if (!cellKeys.has(`${row},${col - 1}`)) addEdge(col, row + 1, col, row);
  });
  const loops = [];
  edges.forEach((targets, startKey) => {
    while (targets.length) {
      const loop = [startKey.split(',').map(Number)];
      let next = targets.pop();
      let guard = 0;
      while (next && guard < 10000) {
        guard += 1;
        const nextKey = `${next[0]},${next[1]}`;
        if (nextKey === startKey) break;
        loop.push(next);
        const options = edges.get(nextKey);
        next = options && options.length ? options.pop() : null;
      }
      loops.push(loop);
    }
  });
  return loops;
}

function loopsToWorldMapPath(loops, gridSize) {
  return loops.map((loop) => {
    const points = [];
    loop.forEach(([x, y], index) => {
      const [nx, ny] = loop[(index + 1) % loop.length];
      points.push(getWorldMapVertex(x, y, gridSize));
      points.push(getWorldMapMidpoint(x, y, nx, ny));
    });
    return `M${points.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}Z`;
  }).join('');
}

function getWorldMapFill(island) {
  const base = WorldMap.CONTINENTS[island.continent]?.color || '#8fae6a';
  const shades = [-0.1, -0.03, 0.05, 0.11];
  return shadeHexColor(base, shades[hashText(island.territoryId || island.territoryName || '') % shades.length]);
}

function splitWorldMapName(name) {
  const words = String(name || '').toUpperCase().split(' ');
  if (words.length === 1 || name.length <= 9) return [words.join(' ')];
  let best = [name.toUpperCase()];
  let bestDiff = Infinity;
  for (let index = 1; index < words.length; index += 1) {
    const top = words.slice(0, index).join(' ');
    const bottom = words.slice(index).join(' ');
    const diff = Math.abs(top.length - bottom.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = [top, bottom];
    }
  }
  return best;
}

function drawCompassRose(group, cx, cy, radius) {
  const ring = createSvgElement('circle', { cx, cy, r: radius, fill: 'rgba(250, 243, 222, 0.35)', stroke: '#2e3b4c', 'stroke-width': 0.06 });
  const ringInner = createSvgElement('circle', { cx, cy, r: radius * 0.82, fill: 'none', stroke: '#2e3b4c', 'stroke-width': 0.03 });
  group.append(ring, ringInner);
  [0, 90, 180, 270, 45, 135, 225, 315].forEach((angle, index) => {
    const long = index < 4;
    const length = radius * (long ? 1.18 : 0.72);
    const width = radius * (long ? 0.2 : 0.13);
    const rad = (angle - 90) * (Math.PI / 180);
    const tip = [cx + Math.cos(rad) * length, cy + Math.sin(rad) * length];
    const left = [cx + Math.cos(rad - Math.PI / 2) * width, cy + Math.sin(rad - Math.PI / 2) * width];
    const right = [cx + Math.cos(rad + Math.PI / 2) * width, cy + Math.sin(rad + Math.PI / 2) * width];
    group.append(
      createSvgElement('path', { d: `M${cx} ${cy}L${left.join(' ')}L${tip.join(' ')}Z`, fill: long ? '#2e3b4c' : '#6b7480' }),
      createSvgElement('path', { d: `M${cx} ${cy}L${right.join(' ')}L${tip.join(' ')}Z`, fill: long ? '#f4ead0' : '#e2d8bd', stroke: '#2e3b4c', 'stroke-width': 0.02 }),
    );
  });
  const north = createSvgElement('text', { x: cx, y: cy - radius * 1.32, class: 'wm-compass-n' });
  north.textContent = 'N';
  group.append(north);
}

function buildWorldMapOverlay(state) {
  const gridSize = state.grid.length;
  const svg = createSvgElement('svg', {
    class: 'board-grid-terrain world-map-terrain',
    viewBox: `0 0 ${gridSize} ${gridSize}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const defs = createSvgElement('defs');
  defs.innerHTML = `
    <linearGradient id="wm-ocean" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9cc9df"/>
      <stop offset="0.55" stop-color="#83b8d6"/>
      <stop offset="1" stop-color="#6ea6c9"/>
    </linearGradient>
    <pattern id="wm-waves" width="3" height="2" patternUnits="userSpaceOnUse">
      <path d="M0.2 1.1 q0.3 -0.22 0.6 0 t0.6 0" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.04"/>
      <path d="M1.7 0.35 q0.25 -0.18 0.5 0 t0.5 0" fill="none" stroke="rgba(40,90,130,0.12)" stroke-width="0.035"/>
    </pattern>
    <pattern id="wm-stipple" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
      <circle cx="0.12" cy="0.14" r="0.025" fill="rgba(60,40,10,0.16)"/>
      <circle cx="0.37" cy="0.38" r="0.02" fill="rgba(255,255,240,0.18)"/>
    </pattern>
    <linearGradient id="wm-sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="rgba(255,255,255,0.18)"/>
      <stop offset="1" stop-color="rgba(0,0,0,0.1)"/>
    </linearGradient>`;
  svg.append(defs);

  // Ocean
  svg.append(
    createSvgElement('rect', { x: 0, y: 0, width: gridSize, height: gridSize, fill: 'url(#wm-ocean)' }),
    createSvgElement('rect', { x: 0, y: 0, width: gridSize, height: gridSize, fill: 'url(#wm-waves)' }),
  );

  const territories = state.islands.filter((island) => island.territoryId && island.continent);
  const allLand = new Set();
  territories.forEach((island) => (island.cells || []).forEach((cell) => allLand.add(`${cell.row},${cell.col}`)));
  const coastPath = loopsToWorldMapPath(traceCellOutline(allLand), gridSize);

  // Coastal shallows: pale halo around every coast.
  const shallows = createSvgElement('g', { class: 'wm-shallows' });
  shallows.append(
    createSvgElement('path', { d: coastPath, fill: 'none', stroke: '#c4e6f1', 'stroke-width': 1.1, 'stroke-linejoin': 'round', opacity: 0.5 }),
    createSvgElement('path', { d: coastPath, fill: 'none', stroke: '#e1f3f8', 'stroke-width': 0.5, 'stroke-linejoin': 'round', opacity: 0.7 }),
  );
  svg.append(shallows);

  // Sea routes (decorative, as on the classic board).
  const byId = new Map(territories.map((island) => [island.territoryId, island]));
  const routes = createSvgElement('g', { class: 'wm-routes' });
  const closestPair = (a, b) => {
    let best = null;
    (a.cells || []).forEach((ca) => (b.cells || []).forEach((cb) => {
      const distance = Math.hypot(ca.row - cb.row, ca.col - cb.col);
      if (!best || distance < best.distance) best = { distance, ca, cb };
    }));
    return best;
  };
  WorldMap.SEA_ROUTES.forEach(([fromId, toId]) => {
    const from = byId.get(fromId);
    if (!from) return;
    let x1; let y1; let x2; let y2;
    if (toId === '<west' || toId === '>east') {
      const edgeCell = (from.cells || []).slice().sort((a, b) => (toId === '<west' ? a.col - b.col : b.col - a.col))[0];
      x1 = edgeCell.col + 0.5; y1 = edgeCell.row + 0.5;
      x2 = toId === '<west' ? 0 : gridSize; y2 = y1;
    } else {
      const to = byId.get(toId);
      if (!to) return;
      const pair = closestPair(from, to);
      x1 = pair.ca.col + 0.5; y1 = pair.ca.row + 0.5; x2 = pair.cb.col + 0.5; y2 = pair.cb.row + 0.5;
    }
    routes.append(createSvgElement('line', {
      x1, y1, x2, y2,
      stroke: 'rgba(30, 44, 60, 0.55)', 'stroke-width': 0.07, 'stroke-dasharray': '0.25 0.18', 'stroke-linecap': 'round',
    }));
  });
  svg.append(routes);

  // Territories: continent colours, shared jagged borders.
  const land = createSvgElement('g', { class: 'wm-land' });
  const ownership = createSvgElement('g', { class: 'wm-ownership' });
  territories.forEach((island) => {
    const keys = new Set((island.cells || []).map((cell) => `${cell.row},${cell.col}`));
    const d = loopsToWorldMapPath(traceCellOutline(keys), gridSize);
    land.append(createSvgElement('path', {
      d,
      fill: getWorldMapFill(island),
      stroke: '#3b2f1e',
      'stroke-width': 0.055,
      'stroke-linejoin': 'round',
    }));
    const teamColor = island.owner ? WORLD_MAP_TEAM_COLORS[getTeamClass(island.owner)] : null;
    if (teamColor) {
      // Owner's colour washed over the territory with a bold inner rim.
      const clipId = `wm-clip-${island.territoryId}`;
      const clip = createSvgElement('clipPath', { id: clipId });
      clip.append(createSvgElement('path', { d }));
      defs.append(clip);
      ownership.append(
        createSvgElement('path', { d, fill: teamColor, opacity: 0.22 }),
        createSvgElement('path', { d, fill: 'none', stroke: teamColor, 'stroke-width': 0.32, 'clip-path': `url(#${clipId})`, opacity: 0.9 }),
      );
    }
  });
  const texture = createSvgElement('path', { d: coastPath, fill: 'url(#wm-stipple)' });
  const sheen = createSvgElement('path', { d: coastPath, fill: 'url(#wm-sheen)' });
  const coast = createSvgElement('path', { d: coastPath, fill: 'none', stroke: '#24303d', 'stroke-width': 0.1, 'stroke-linejoin': 'round' });
  svg.append(land, texture, sheen, ownership, coast);

  // Names, in the board's classic serif capitals.
  const labels = createSvgElement('g', { class: 'wm-labels' });
  territories.forEach((island) => {
    const cells = island.cells || [];
    if (!cells.length) return;
    const centerRow = cells.reduce((sum, cell) => sum + cell.row, 0) / cells.length + 0.5;
    const centerCol = cells.reduce((sum, cell) => sum + cell.col, 0) / cells.length + 0.5;
    const lines = splitWorldMapName(island.territoryName);
    // Fit the name inside the territory: its width across the middle row.
    const middleRow = Math.round(centerRow - 0.5);
    const rowCells = cells.filter((cell) => Math.abs(cell.row - middleRow) <= 1);
    const span = rowCells.length
      ? Math.max(...rowCells.map((cell) => cell.col)) - Math.min(...rowCells.map((cell) => cell.col)) + 1
      : 2;
    const longest = Math.max(...lines.map((line) => line.length));
    const size = Math.max(0.24, Math.min(cells.length <= 4 ? 0.34 : 0.44, (span * 0.92) / (longest * 0.66)));
    const text = createSvgElement('text', { x: centerCol, y: centerRow - ((lines.length - 1) * size * 0.55), class: 'wm-name', 'font-size': size });
    lines.forEach((line, index) => {
      const span = createSvgElement('tspan', { x: centerCol, dy: index === 0 ? 0 : size * 1.1 });
      span.textContent = line;
      text.append(span);
    });
    labels.append(text);
    const teamColor = island.owner ? WORLD_MAP_TEAM_COLORS[getTeamClass(island.owner)] : null;
    if (teamColor) {
      labels.append(createSvgElement('circle', {
        cx: centerCol, cy: centerRow + (lines.length * size * 0.55) + 0.18, r: 0.2,
        fill: teamColor, stroke: '#fbf4e0', 'stroke-width': 0.06,
      }));
    }
  });
  Object.entries(WorldMap.CONTINENTS).forEach(([, continent]) => {
    const text = createSvgElement('text', { x: continent.label.col, y: continent.label.row + 0.7, class: 'wm-continent' });
    text.textContent = continent.name.toUpperCase();
    labels.append(text);
  });
  const compass = createSvgElement('g', { class: 'wm-compass' });
  drawCompassRose(compass, 23.4, 30.4, 1.35);
  svg.append(labels, compass);
  return svg;
}

function createWorldMapTerrainOverlay(state, metrics) {
  const ownerKey = state.islands.map((island) => `${island.territoryId}:${island.owner || 0}`).join('|');
  const key = `${state.grid.length}|${ownerKey}`;
  if (worldMapOverlayCache.key !== key || !worldMapOverlayCache.svg) {
    worldMapOverlayCache = { key, svg: buildWorldMapOverlay(state) };
  }
  const { svg } = worldMapOverlayCache;
  const padding = metrics?.padding ?? 6;
  const tile = metrics?.tileSize ?? currentBoardTileSize ?? 40;
  const gap = metrics?.gap ?? 0;
  const size = (state.grid.length * tile) + ((state.grid.length - 1) * gap);
  svg.style.left = `${padding}px`;
  svg.style.top = `${padding}px`;
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  return svg;
}

