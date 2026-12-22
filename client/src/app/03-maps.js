function normalizeGameSetupSettings(settings) {
  const explicitMode = settings?.boardLayoutMode;
  const boardLayoutMode =
    explicitMode === 'random' || explicitMode === 'arctic' || explicitMode === 'strait' || explicitMode === 'custom' || explicitMode === 'open_ocean' || explicitMode === 'world_map' || explicitMode === 'three_isles'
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
  // Each fleet's starting bank follows the map's own figure until someone types another one.
  // The boxes used to keep the last map's figure for good: Open Ocean (30) started with the
  // islands maps' 2, and the other way round. A box still holding the old map's figure moves
  // with the map; a figure typed by hand stays.
  const startingResourcesBase = getDefaultStartingResourcesForSettings(settings || {});
  const staleStartingBases = Number.isFinite(settings?.startingResourcesBase)
    ? [settings.startingResourcesBase]
    : [currentMapData?.startingResources ?? 30, settings?.openOceanStartingResources ?? 30];
  const followedStartingResources = Object.fromEntries(Object.entries(settings?.playerStartingResources || {})
    .filter(([, amount]) => !staleStartingBases.includes(Number(amount)) || Number(amount) === startingResourcesBase));
  const playerStartingResources = getNormalizedPlayerStartingResources({
    ...(settings || {}), localPlayerCount, seatModes, playerStartingResources: followedStartingResources,
  });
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
    cpuLevels: getNormalizedCpuLevels(settings),
    localPlayerCount,
    localTeamMode,
    seatModes,
    playerStartingResources,
    startingResourcesBase,
    zombiePlayers,
    // Who moves first: any seat, except missions and wave modes, where player 1 leads.
    firstPlayer: !isWaveObjective && !settings?.scenarioSetup &&
      Number.isInteger(settings?.firstPlayer) && settings.firstPlayer >= 1 && settings.firstPlayer <= localPlayerCount
      ? settings.firstPlayer
      : 1,
    ...(settings?.scenarioSetup ? { scenarioSetup: settings.scenarioSetup } : {}),
  };
}

function gameSetupObjectiveMode(objectiveMode, boardLayoutMode) {
  // Every mode plays on every map (Harbor Town brings its own map). On the
  // world map, holding every territory is a second way to win.
  void boardLayoutMode;
  if (
    objectiveMode === 'domination' ||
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

    // Owner, 2026-12-22: each side's shipyard sits on its back row (was one square in).
    const leftShipyard = { player: 1, row: 5, col: 0 };
    const rightShipyard = { player: 2, row: 5, col: 10 };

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

  if (normalizedSettings.boardLayoutMode === 'three_isles') {
    const atlas = WorldMap.ATLASES.isles;
    return {
      ...currentMapData,
      gridSize: atlas.gridSize,
      islands: THREE_ISLES_TERRITORIES.map((island) => ({ ...island, cells: island.cells.map((cell) => ({ ...cell })) })),
      shipyards: [
        { player: 1, row: atlas.shipyards[1].row, col: atlas.shipyards[1].col },
        { player: 2, row: atlas.shipyards[2].row, col: atlas.shipyards[2].col },
      ],
      startingUnits: {
        player1: currentMapData.startingUnits.player1.map((entry) => ({ ...entry, row: atlas.shipyards[1].row, col: atlas.shipyards[1].col })),
        player2: currentMapData.startingUnits.player2.map((entry) => ({ ...entry, row: atlas.shipyards[2].row, col: atlas.shipyards[2].col })),
      },
    };
  }

  if (normalizedSettings.boardLayoutMode === 'world_map') {
    const centerRow = WorldMap.SHIPYARDS[1].row;
    const leftCol = WorldMap.SHIPYARDS[1].col;
    const rightCol = WorldMap.SHIPYARDS[2].col;

    return {
      ...currentMapData,
      gridSize: WorldMap.GRID_SIZE,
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
  // Owner, 2026-12-22: each side's shipyard sits on its back row (was one square in).
  const leftCol = 0;
  const rightCol = currentMapData.gridSize - 1;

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
    // Keep the territory's own anchor (its label and the square distances are measured from)
    // unless the yard took that very square.
    const anchorKept = remainingCells.some((cell) => cell.row === island.row && cell.col === island.col);
    nextIslands.push({
      ...island,
      row: anchorKept ? island.row : remainingCells[0].row,
      col: anchorKept ? island.col : remainingCells[0].col,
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
  'team-black': '#16171b',
  'team-grey': '#eef2f6',
  'team-green': '#1f8a52',
  'team-red': '#c0302e',
});
/* Each fleet also gets its own texture, so ownership reads without relying on colour alone. */
const WORLD_MAP_TEAM_PATTERNS = Object.freeze({
  'team-black': '<pattern id="wm-pat-team-black" width="0.32" height="0.32" patternUnits="userSpaceOnUse"><rect width="0.32" height="0.32" fill="#16171b" opacity="0.42"/></pattern>',
  'team-grey': '<pattern id="wm-pat-team-grey" width="0.3" height="0.3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.3" height="0.3" fill="#ffffff" opacity="0.34"/><rect width="0.11" height="0.3" fill="#ffffff" opacity="0.5"/></pattern>',
  'team-green': '<pattern id="wm-pat-team-green" width="0.3" height="0.3" patternUnits="userSpaceOnUse"><rect width="0.3" height="0.3" fill="#1f8a52" opacity="0.36"/><circle cx="0.15" cy="0.15" r="0.055" fill="#0d4f2c" opacity="0.6"/></pattern>',
  'team-red': '<pattern id="wm-pat-team-red" width="0.3" height="0.3" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="0.3" height="0.3" fill="#c0302e" opacity="0.36"/><rect width="0.05" height="0.3" fill="#7d1312" opacity="0.55"/><rect width="0.3" height="0.05" fill="#7d1312" opacity="0.4"/></pattern>',
});
let worldMapOverlayCache = { key: '', svg: null };

function getWorldMapFill(island) {
  const base = WorldMap.CONTINENTS[island.continent]?.color || '#8fae6a';
  const shades = [-0.12, -0.04, 0.04, 0.1];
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

let worldSeaLaneSegments = null;
/** Short dashed lines between the nearest coasts of each sea-lane pair (Alaska-Kamchatka wraps off the edges). */
function getWorldSeaLaneSegments() {
  if (worldSeaLaneSegments) return worldSeaLaneSegments;
  const pointsFor = (id) => {
    const numbers = (WorldMap.getTerritoryArt(id)?.path || '').match(/-?\d+(?:\.\d+)?/g) || [];
    const points = [];
    for (let i = 0; i + 1 < numbers.length; i += 2) points.push([Number(numbers[i]), Number(numbers[i + 1])]);
    return points;
  };
  const size = WorldMap.GRID_SIZE;
  worldSeaLaneSegments = [];
  WorldMap.SEA_LANES.forEach(([a, b]) => {
    const pa = pointsFor(a);
    const pb = pointsFor(b);
    if (!pa.length || !pb.length) return;
    if ((a === 'alaska' && b === 'kamchatka') || (a === 'kamchatka' && b === 'alaska')) {
      const west = pointsFor('alaska').reduce((best, p) => (p[0] < best[0] ? p : best));
      const east = pointsFor('kamchatka').reduce((best, p) => (p[0] > best[0] ? p : best));
      worldSeaLaneSegments.push([west[0], west[1], 0, west[1]], [east[0], east[1], size, east[1]]);
      return;
    }
    let best = null;
    pa.forEach((p) => pb.forEach((q) => {
      const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      if (!best || d < best.d) best = { d, p, q };
    }));
    if (best) worldSeaLaneSegments.push([best.p[0], best.p[1], best.q[0], best.q[1]]);
  });
  return worldSeaLaneSegments;
}

function buildWorldMapOverlay(state) {
  const gridSize = state.grid.length;
  // World Map or Three Isles: coasts, continents and decorations for this board.
  const atlas = WorldMap.getAtlasForState(state);
  const labelScale = atlas.labelScale || 1;
  const svg = createSvgElement('svg', {
    class: 'board-grid-terrain world-map-terrain',
    viewBox: `0 0 ${gridSize} ${gridSize}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const defs = createSvgElement('defs');
  defs.innerHTML = `
    <linearGradient id="wm-ocean" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${gridSize}">
      <stop offset="0" stop-color="#a9d0e2"/>
      <stop offset="0.5" stop-color="#97c4dc"/>
      <stop offset="1" stop-color="#86b7d4"/>
    </linearGradient>
    <radialGradient id="wm-vignette" cx="0.5" cy="0.5" r="0.75">
      <stop offset="0.6" stop-color="rgba(0,0,0,0)"/>
      <stop offset="1" stop-color="rgba(20,50,80,0.28)"/>
    </radialGradient>
    <pattern id="wm-stipple" width="0.25" height="0.25" patternUnits="userSpaceOnUse">
      <circle cx="0.06" cy="0.07" r="0.012" fill="rgba(60,40,10,0.18)"/>
      <circle cx="0.19" cy="0.18" r="0.01" fill="rgba(255,255,240,0.2)"/>
    </pattern>
    <filter id="wm-paper" x="0" y="0" width="1" height="1">
      <feTurbulence type="fractalNoise" baseFrequency="6" numOctaves="2" seed="4" result="noise"/>
      <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.16  0 0 0 0.09 0" result="tint"/>
      <feComposite in="tint" in2="SourceGraphic" operator="in" result="grain"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="grain"/></feMerge>
    </filter>
    ${Object.values(WORLD_MAP_TEAM_PATTERNS).join('')}`;
  svg.append(defs);

  // Ocean
  svg.append(createSvgElement('rect', { x: 0, y: 0, width: gridSize, height: gridSize, fill: 'url(#wm-ocean)' }));

  // Classic shoreline: rings of fine lines running out from every coast.
  const coastPath = atlas.coastPath;
  const shore = createSvgElement('g', { class: 'wm-shore', 'stroke-linejoin': 'round', fill: 'none' });
  [[0.95, 0.03, 0.3], [0.68, 0.03, 0.42], [0.42, 0.035, 0.55], [0.2, 0.05, 0.75]].forEach(([offset, width, opacity]) => {
    shore.append(
      createSvgElement('path', { d: coastPath, stroke: '#3f7aa6', 'stroke-width': (offset * 2) + width, opacity }),
      createSvgElement('path', { d: coastPath, stroke: 'url(#wm-ocean)', 'stroke-width': offset * 2 }),
    );
  });
  // Pale shallows right at the shore.
  shore.append(createSvgElement('path', { d: coastPath, stroke: '#cfe8f2', 'stroke-width': 0.26, opacity: 0.85 }));
  svg.append(shore, createSvgElement('rect', { x: 0, y: 0, width: gridSize, height: gridSize, fill: 'url(#wm-vignette)' }));

  // Sea lanes, as on the classic board: the only places troops cross water on foot.
  const routes = createSvgElement('g', { class: 'wm-routes' });
  (atlas.seaLanes ? getWorldSeaLaneSegments() : []).forEach(([x1, y1, x2, y2]) => {
    routes.append(createSvgElement('line', {
      x1, y1, x2, y2,
      stroke: 'rgba(24, 34, 48, 0.85)', 'stroke-width': 0.05, 'stroke-dasharray': '0.14 0.09', 'stroke-linecap': 'round',
    }));
  });
  svg.append(routes);

  // Territories in their continent colours.
  const territories = state.islands.filter((island) => island.territoryId && island.continent);
  const land = createSvgElement('g', { class: 'wm-land', filter: 'url(#wm-paper)' });
  const ownership = createSvgElement('g', { class: 'wm-ownership' });
  territories.forEach((island) => {
    const art = WorldMap.getTerritoryArt(island.territoryId);
    if (!art) return;
    land.append(createSvgElement('path', {
      d: art.path,
      fill: getWorldMapFill(island),
      stroke: '#2f2518',
      'stroke-width': 0.028,
      'stroke-linejoin': 'round',
    }));
    const teamColor = island.owner ? WORLD_MAP_TEAM_COLORS[getTeamClass(island.owner)] : null;
    if (teamColor) {
      // Owner's colour washed over the territory with a bold inner rim.
      const clipId = `wm-clip-${island.territoryId}`;
      const clip = createSvgElement('clipPath', { id: clipId });
      clip.append(createSvgElement('path', { d: art.path }));
      defs.append(clip);
      const teamClass = getTeamClass(island.owner);
      const light = teamClass === 'team-grey';
      ownership.append(
        createSvgElement('path', { d: art.path, fill: `url(#wm-pat-${teamClass})`, 'data-territory': island.territoryId }),
        // Bold inner rim in the owner's colour, with a hairline so a pale rim still reads.
        createSvgElement('path', { d: art.path, fill: 'none', stroke: light ? '#2a3442' : 'rgba(255,255,255,0.55)', 'stroke-width': 0.34, 'clip-path': `url(#${clipId})`, opacity: light ? 0.55 : 0.5 }),
        createSvgElement('path', { d: art.path, fill: 'none', stroke: teamColor, 'stroke-width': 0.26, 'clip-path': `url(#${clipId})`, opacity: 0.95 }),
      );
    }
  });
  const texture = createSvgElement('path', { d: coastPath, fill: 'url(#wm-stipple)' });
  const coast = createSvgElement('path', { d: coastPath, fill: 'none', stroke: '#1c232c', 'stroke-width': 0.05, 'stroke-linejoin': 'round' });
  svg.append(land, texture, ownership, coast);

  // Canals and straits ships can use: channels cut through the land.
  // Clipped to the land, so a channel only shows where it actually cuts through a coast.
  const landClip = createSvgElement('clipPath', { id: 'wm-land-clip' });
  landClip.append(createSvgElement('path', { d: coastPath }));
  defs.append(landClip);
  const passages = createSvgElement('g', { class: 'wm-passages', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const channels = createSvgElement('g', { 'clip-path': 'url(#wm-land-clip)' });
  passages.append(channels);
  const toPath = (points) => `M${points.map(([x, y]) => `${x} ${y}`).join('L')}`;
  (atlas.passages || []).forEach((passage) => {
    const paths = [passage.path, passage.branch].filter(Boolean).map(toPath);
    paths.forEach((d) => {
      if (passage.kind === 'canal') {
        channels.append(
          createSvgElement('path', { d, stroke: '#1c232c', 'stroke-width': 0.24 }),
          createSvgElement('path', { d, stroke: '#9fcbe0', 'stroke-width': 0.15 }),
          createSvgElement('path', { d, stroke: '#e9f5fa', 'stroke-width': 0.035, 'stroke-dasharray': '0.06 0.14', opacity: 0.9 }),
        );
      } else {
        channels.append(
          createSvgElement('path', { d, stroke: '#1c232c', 'stroke-width': 0.42 }),
          createSvgElement('path', { d, stroke: '#cfe8f2', 'stroke-width': 0.36 }),
          createSvgElement('path', { d, stroke: '#97c4dc', 'stroke-width': 0.26 }),
        );
      }
    });
    if (passage.kind === 'canal') {
      // Lock gates at each end.
      [passage.path[0], passage.path[passage.path.length - 1]].forEach(([x, y]) => {
        passages.append(createSvgElement('circle', { cx: x, cy: y, r: 0.07, fill: '#f4ead0', stroke: '#1c232c', 'stroke-width': 0.025 }));
      });
    }
    if (passage.label) {
      const text = createSvgElement('text', { x: passage.label[0], y: passage.label[1], class: 'wm-passage-name' });
      text.textContent = passage.name;
      passages.append(text);
    }
  });
  svg.append(passages);

  // Names in the board's capitals, sized to fit each territory.
  const labels = createSvgElement('g', { class: 'wm-labels' });
  territories.forEach((island) => {
    const art = WorldMap.getTerritoryArt(island.territoryId);
    if (!art) return;
    const { x, y, w, h } = art.label;
    let lines = splitWorldMapName(island.territoryName);
    const fit = (candidate) => Math.min(
      0.3,
      (w * 0.92) / (Math.max(...candidate.map((line) => line.length)) * 0.62),
      (h * 0.9) / (candidate.length * 1.1),
    );
    let size = fit(lines);
    // A one-word line that won't fit wide: try the name on one line if that reads bigger.
    const single = [String(island.territoryName).toUpperCase()];
    if (lines.length > 1 && fit(single) > size) {
      lines = single;
      size = fit(single);
    }
    size = Math.max(0.13, size);
    const text = createSvgElement('text', { x, y: y - ((lines.length - 1) * size * 0.55), class: 'wm-name', 'font-size': size });
    lines.forEach((line, index) => {
      const span = createSvgElement('tspan', { x, dy: index === 0 ? 0 : size * 1.1 });
      span.textContent = line;
      text.append(span);
    });
    labels.append(text);
    const teamColor = island.owner ? WORLD_MAP_TEAM_COLORS[getTeamClass(island.owner)] : null;
    if (teamColor) {
      const light = getTeamClass(island.owner) === 'team-grey';
      labels.append(createSvgElement('circle', {
        cx: x, cy: y + (lines.length * size * 0.55) + 0.12, r: 0.14,
        fill: teamColor, stroke: light ? '#1c232c' : '#fbf4e0', 'stroke-width': 0.045,
      }));
    }
  });
  // Continent names with their bonus: "+5", filled in the holder's colour once someone holds it all.
  const holders = WorldMap.getContinentHolders ? WorldMap.getContinentHolders(state, areOwnersAllied) : {};
  Object.entries(atlas.continents).forEach(([continentId, continent]) => {
    const text = createSvgElement('text', { x: continent.label.x, y: continent.label.y, class: 'wm-continent' });
    if (labelScale !== 1) text.style.fontSize = `${0.5 * labelScale}px`;
    text.textContent = continent.name.toUpperCase();
    labels.append(text);
    const bonus = WorldMap.CONTINENT_BONUS?.[continentId];
    if (!bonus) return;
    const holder = holders[continentId];
    const holderColor = holder ? WORLD_MAP_TEAM_COLORS[getTeamClass(holder.owner)] : null;
    const bx = continent.label.x + (continent.name.length * 0.452 * labelScale) + 0.16;
    const by = continent.label.y - 0.2 * labelScale;
    const badge = createSvgElement('g', { class: `wm-bonus${holder ? ' held' : ''}`, 'data-continent': continentId });
    const light = holder && getTeamClass(holder.owner) === 'team-grey';
    badge.append(
      createSvgElement('rect', {
        x: bx, y: by - 0.24, width: holder ? 0.98 : 0.66, height: 0.48, rx: 0.24,
        fill: holderColor || 'rgba(251, 244, 224, 0.92)', stroke: holderColor ? (light ? '#1c232c' : '#f2c65b') : 'rgba(22, 46, 74, 0.7)', 'stroke-width': 0.04,
      }),
    );
    const label = createSvgElement('text', {
      x: bx + (holder ? 0.49 : 0.33), y: by + 0.02, class: 'wm-bonus-text',
      fill: holderColor ? (light ? '#1c232c' : '#fff6d6') : '#162e4a',
    });
    label.textContent = holder ? `★+${bonus}` : `+${bonus}`;
    badge.append(label);
    labels.append(badge);
  });
  // King of the Hill on the world map: a crown over the Hill territory, ringed in the holder's colour.
  if (isKingOfTheHillMode(state) && state.hill) {
    const hillId = WorldMap.getTerritoryAt(state, state.hill.row, state.hill.col);
    const art = hillId && WorldMap.getTerritoryArt(hillId);
    if (art) {
      const controller = getHillController(state);
      const ring = controller ? WORLD_MAP_TEAM_COLORS[getTeamClass(controller)] : '#8a6512';
      const { x, y, w } = art.label;
      const crown = createSvgElement('g', { class: 'wm-hill' });
      // The Hill territory itself, outlined in gold.
      if (art.path) {
        crown.append(createSvgElement('path', { d: art.path, fill: 'rgba(255, 214, 107, 0.22)', stroke: '#f2c65b', 'stroke-width': 0.11, 'stroke-linejoin': 'round' }));
      }
      // A crown badge beside its name.
      const cx = x + w / 2 + 0.12;
      const cy = y;
      crown.append(createSvgElement('circle', { cx, cy, r: 0.25, fill: '#f4c64f', stroke: ring, 'stroke-width': 0.07 }));
      crown.append(createSvgElement('path', {
        d: `M${cx - 0.14} ${cy + 0.09} V${cy - 0.05} L${cx - 0.07} ${cy + 0.02} L${cx} ${cy - 0.11} L${cx + 0.07} ${cy + 0.02} L${cx + 0.14} ${cy - 0.05} V${cy + 0.09} Z`,
        fill: '#6b4a05',
      }));
      labels.prepend(crown);
    }
  }
  const compass = createSvgElement('g', { class: 'wm-compass' });
  drawCompassRose(compass, atlas.compass.x, atlas.compass.y, atlas.compass.r);
  svg.append(labels, compass);
  return svg;
}

function createWorldMapTerrainOverlay(state, metrics) {
  const ownerKey = state.islands.map((island) => `${island.territoryId}:${island.owner || 0}`).join('|');
  const hillKey = isKingOfTheHillMode(state) && state.hill ? `${state.hill.row},${state.hill.col}:${getHillController(state) || 0}` : '';
  const key = `${state.grid.length}|${ownerKey}|${JSON.stringify(state.teams || {})}|${hillKey}`;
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

