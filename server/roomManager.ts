import type { Server as SocketIOServer, Socket } from 'socket.io';
import {
  applyMove,
  applyResourcePhase,
  autoPlaceReinforcements,
  captureWithDroppedTroops,
  consolidateWorldTroops,
  fortifyTroops,
  getNextPlayerInRotation,
  isWorldMarineDropTile,
  placeReinforcement,
  autoLoadLooseMarinesForPlayer,
  autoLoadLooseSealsForPlayer,
  canAttackTarget,
  canUnitInitiateManualAttack,
  captureIsland,
  cloneGameState,
  config,
  deploySealTeam,
  fireTorpedo,
  fireTomahawk,
  boardShip,
  navalExtras,
  ramShip,
  getValidMoves,
  loadAdmiral,
  loadSealTeam,
  mapData,
  normalizeStructureUnits,
  placeMine,
  repairCarrierAtShipyard,
  resolveAttack,
  fireSpecialWeapon,
  resolveAutoAttack,
  createHarborTownSailboats,
  spawnGauntletWave,
  setHelicopterLanded,
  setSubmarineSubmerged,
  setShipRadar,
  unitRules,
} from './gameEngine';
import { db } from './db';
import { hasSubscriptions, sendPushToUser } from './push';
import type {
  BoardLayoutMode,
  FlagState,
  GameSetupSettings,
  GameState,
  Island,
  MapData,
  MapIslandLayout,
  ScenarioSetup,
  SeatMode,
  Unit,
  UnitOwner,
  UnitType,
} from './types';

type PlayerNumber = 1 | 2 | 3 | 4;

type RoomRecord = {
  state: GameState;
  sockets: { 1?: string; 2?: string; 3?: string; 4?: string };
  undoMoveState?: GameState | null;
  undoMovePlayer?: PlayerNumber | null;
};

type RoomPlayers = {
  1?: number;
  2?: number;
  3?: number;
  4?: number;
};

type RoomPlayerNames = {
  1?: string;
  2?: string;
  3?: string;
  4?: string;
};

type RoomRow = {
  id: string;
  player1_id: number | null;
  player2_id: number | null;
  player3_id: number | null;
  player4_id: number | null;
  game_state: string;
};

type RoomStatusRow = {
  id: string;
  status: string;
};

type AuthenticatedSocket = Socket & {
  userId?: number;
  username?: string;
};

function islandContainsCell(island: Island, row: number, col: number): boolean {
  if (Array.isArray(island.cells) && island.cells.length > 0) {
    return island.cells.some((cell) => cell.row === row && cell.col === col);
  }

  return island.row === row && island.col === col;
}

function getIslandAtCell(state: GameState, row: number, col: number): Island | null {
  return state.islands.find((island) => islandContainsCell(island, row, col)) ?? null;
}

const DEFAULT_GAME_SETUP_SETTINGS: GameSetupSettings = {
  boardLayoutMode: 'random',
  randomizeTerrain: true,
  weatherMode: 'clear',
  objectiveMode: 'carrier_elimination',
  gauntletDifficulty: 'normal',
  gauntletStyle: 'solo',
  islandDensity: 'normal',
  openOceanStartingResources: 30,
  customIslandCells: [],
  localPlayerCount: 2,
  localTeamMode: 'ffa',
  playerStartingResources: {},
};

const TEAM_ASSIGNMENTS: Record<string, Partial<Record<PlayerNumber, number>>> = {
  ffa: { 1: 1, 2: 2, 3: 3, 4: 4 },
  p12_vs_p3: { 1: 1, 2: 1, 3: 2 },
  p13_vs_p2: { 1: 1, 3: 1, 2: 2 },
  p23_vs_p1: { 2: 1, 3: 1, 1: 2 },
  p12_vs_p34: { 1: 1, 2: 1, 3: 2, 4: 2 },
  p13_vs_p24: { 1: 1, 3: 1, 2: 2, 4: 2 },
  p14_vs_p23: { 1: 1, 4: 1, 2: 2, 3: 2 },
  p234_vs_p1: { 2: 1, 3: 1, 4: 1, 1: 2 },
  p134_vs_p2: { 1: 1, 3: 1, 4: 1, 2: 2 },
  p124_vs_p3: { 1: 1, 2: 1, 4: 1, 3: 2 },
  p123_vs_p4: { 1: 1, 2: 1, 3: 1, 4: 2 },
};

function getTeamAssignmentsForPlayers(
  teamMode: string | undefined,
  activePlayers: PlayerNumber[],
): Partial<Record<PlayerNumber, number>> {
  const template = TEAM_ASSIGNMENTS[teamMode || 'ffa'] ?? TEAM_ASSIGNMENTS.ffa;
  return Object.fromEntries(
    activePlayers.map((player) => [player, template[player] ?? player]),
  ) as Partial<Record<PlayerNumber, number>>;
}

function isArcticMode(settings?: Partial<GameSetupSettings> | null): boolean {
  return normalizeGameSetupSettings(settings).boardLayoutMode === 'arctic';
}

function territoryCells(...pairs: Array<[number, number]>): Array<{ row: number; col: number }> {
  return pairs.map(([row, col]) => ({ row, col }));
}

// The world map lives in shared/world-map.js so the server and browser agree.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const worldMap = require('../shared/world-map.js') as {
  GRID_SIZE: number;
  SHIPYARDS: Record<number, { row: number; col: number }>;
  getTerritories: (atlasId?: string) => MapIslandLayout[];
  ATLASES: Record<string, { gridSize: number; shipyards: Record<number, { row: number; col: number }> }>;
  getTerritoryAttackRange: (unit: Unit, target: Unit | undefined, state: GameState | undefined) => number | null;
  isRiskBattle: (attacker: Unit, target: Unit, state: GameState) => boolean;
  canRiskAttack: (state: GameState, attacker: Unit, target: Unit, isAllied: (state: GameState, a: UnitOwner, b: UnitOwner) => boolean) => boolean;
  troopsIgnoreStackLimit: (group: Unit[], toRow: number, toCol: number, state: GameState) => boolean;
};
const worldMapRules = worldMap;
const WORLD_MAP_TERRITORIES: MapIslandLayout[] = worldMap.getTerritories();
const THREE_ISLES_TERRITORIES: MapIslandLayout[] = worldMap.getTerritories('isles');

function buildStraitMapData(
  baseMapData: MapData,
  settings?: Partial<GameSetupSettings> | null,
): MapData {
  const gridSize = 11;
  const playerCount = getConfiguredPlayerCount(settings);
  const waterKeys = new Set<string>();
  const addWaterRect = (rowStart: number, rowEnd: number, colStart: number, colEnd: number) => {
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

  const buildCells = (rowStart: number, rowEnd: number, colStart: number, colEnd: number) => {
    const cells: Array<{ row: number; col: number }> = [];
    for (let row = rowStart; row <= rowEnd; row += 1) {
      for (let col = colStart; col <= colEnd; col += 1) {
        if (!waterKeys.has(`${row},${col}`)) {
          cells.push({ row, col });
        }
      }
    }
    return cells;
  };

  const territories = [
    { territoryId: 'strait-nw', territoryName: 'Northwest Bank', territoryAbbr: 'NW', row: 1, col: 2, value: 2, cells: buildCells(0, 4, 0, 3) },
    { territoryId: 'strait-nc', territoryName: 'North Channel Bank', territoryAbbr: 'NC', row: 2, col: 5, value: 3, cells: buildCells(0, 4, 4, 6) },
    { territoryId: 'strait-ne', territoryName: 'Northeast Bank', territoryAbbr: 'NE', row: 1, col: 8, value: 2, cells: buildCells(0, 4, 7, 10) },
    { territoryId: 'strait-sw', territoryName: 'Southwest Bank', territoryAbbr: 'SW', row: 9, col: 2, value: 2, cells: buildCells(6, 10, 0, 3) },
    { territoryId: 'strait-sc', territoryName: 'South Channel Bank', territoryAbbr: 'SC', row: 8, col: 5, value: 3, cells: buildCells(6, 10, 4, 6) },
    { territoryId: 'strait-se', territoryName: 'Southeast Bank', territoryAbbr: 'SE', row: 9, col: 8, value: 2, cells: buildCells(6, 10, 7, 10) },
  ].map((territory) => ({
    ...territory,
    cells: territory.cells.map((cell) => ({ ...cell })),
  }));

  const leftShipyard = { player: 1 as const, row: 5, col: 0 };
  const rightShipyard = { player: 2 as const, row: 5, col: 10 };

  return {
    ...baseMapData,
    gridSize,
    islands: territories,
    shipyards: [leftShipyard, rightShipyard],
    startingUnits: {
      player1: baseMapData.startingUnits.player1.map((entry) => ({
        ...entry,
        row: leftShipyard.row,
        col: leftShipyard.col,
      })),
      player2: baseMapData.startingUnits.player2.map((entry) => ({
        ...entry,
        row: rightShipyard.row,
        col: rightShipyard.col,
      })),
    },
  };
}

function getConfiguredPlayerCount(settings?: Partial<GameSetupSettings> | null): 2 | 3 | 4 {
  return settings?.localPlayerCount === 3 || settings?.localPlayerCount === 4
    ? settings.localPlayerCount
    : 2;
}

function getConfiguredPlayers(settings?: Partial<GameSetupSettings> | null): PlayerNumber[] {
  return [1, 2, 3, 4].slice(0, getConfiguredPlayerCount(settings)) as PlayerNumber[];
}

function getDefaultZombiePlayersForSettings(settings?: Partial<GameSetupSettings> | null): PlayerNumber[] {
  const players = getConfiguredPlayers(settings);
  return players.length > 0 ? [players[players.length - 1]] : [2];
}

function getNormalizedZombiePlayers(
  settings?: Partial<GameSetupSettings> | null,
): PlayerNumber[] {
  const allowed = new Set(getConfiguredPlayers(settings));
  const source = Array.isArray(settings?.zombiePlayers) ? settings.zombiePlayers : [];
  const normalized = source
    .map((value) => Number(value) as PlayerNumber)
    .filter((value, index, array) => allowed.has(value) && array.indexOf(value) === index)
    .sort((a, b) => a - b);

  if (normalized.length > 0 && normalized.length < allowed.size) {
    return normalized;
  }

  return getDefaultZombiePlayersForSettings(settings);
}

function getDefaultStartingResourcesForSettings(settings?: Partial<GameSetupSettings> | null): number {
  const boardLayoutMode = settings?.boardLayoutMode;
  if (boardLayoutMode === 'open_ocean' || boardLayoutMode === 'arctic') {
    return settings?.openOceanStartingResources ?? 30;
  }
  return mapData.startingResources ?? 30;
}

function getNormalizedPlayerStartingResources(
  settings?: Partial<GameSetupSettings> | null,
): Partial<Record<PlayerNumber, number>> {
  const defaultAmount = getDefaultStartingResourcesForSettings(settings);
  const source = settings?.playerStartingResources ?? {};
  const result: Partial<Record<PlayerNumber, number>> = {};

  getConfiguredPlayers(settings).forEach((playerNumber) => {
    const requested = Number(source[playerNumber]);
    result[playerNumber] =
      Number.isFinite(requested) && requested >= 0 ? Math.round(requested) : defaultAmount;
  });

  return result;
}

function getDefaultSeatModes(
  playerCount: 2 | 3 | 4,
): Partial<Record<PlayerNumber, SeatMode>> {
  const seatModes: Partial<Record<PlayerNumber, SeatMode>> = { 1: 'host' };
  ([2, 3, 4] as PlayerNumber[]).forEach((playerNumber) => {
    if (playerNumber <= playerCount) {
      seatModes[playerNumber] = 'online';
    }
  });
  return seatModes;
}

function normalizeSeatModes(
  settings?: Partial<GameSetupSettings> | null,
): Partial<Record<PlayerNumber, SeatMode>> {
  const playerCount = getConfiguredPlayerCount(settings);
  const defaultSeatModes = getDefaultSeatModes(playerCount);
  const seatModes: Partial<Record<PlayerNumber, SeatMode>> = { ...defaultSeatModes, 1: 'host' };

  getConfiguredPlayers(settings).forEach((playerNumber) => {
    if (playerNumber === 1) {
      seatModes[playerNumber] = 'host';
      return;
    }

    const requestedMode = settings?.seatModes?.[playerNumber];
    seatModes[playerNumber] =
      requestedMode === 'host' || requestedMode === 'cpu' || requestedMode === 'online'
        ? requestedMode
        : defaultSeatModes[playerNumber] ?? 'online';
  });

  return seatModes;
}

function getStartingUnitsKeyForPlayer(player: PlayerNumber): 'player1' | 'player2' | 'player3' | 'player4' {
  return `player${player}` as 'player1' | 'player2' | 'player3' | 'player4';
}

function augmentMapDataForPlayerCount(baseMapData: MapData, settings?: Partial<GameSetupSettings> | null): MapData {
  const playerCount = getConfiguredPlayerCount(settings);
  if (playerCount <= 2) {
    return baseMapData;
  }

  const nextMapData: MapData = {
    ...baseMapData,
    shipyards: baseMapData.shipyards.map((shipyard) => ({ ...shipyard })),
    islands: baseMapData.islands.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? undefined,
    })),
    startingUnits: {
      player1: (baseMapData.startingUnits.player1 ?? []).map((entry) => ({ ...entry })),
      player2: (baseMapData.startingUnits.player2 ?? []).map((entry) => ({ ...entry })),
      player3: (baseMapData.startingUnits.player3 ?? []).map((entry) => ({ ...entry })),
      player4: (baseMapData.startingUnits.player4 ?? []).map((entry) => ({ ...entry })),
    },
  };

  const middleCol = Math.floor(baseMapData.gridSize / 2);
  if (playerCount >= 3) {
    nextMapData.shipyards.push({ player: 3, row: 0, col: middleCol });
    nextMapData.startingUnits.player3 = (baseMapData.startingUnits.player1 ?? []).map((entry) => ({
      ...entry,
      row: 0,
      col: middleCol,
    }));
  }

  if (playerCount >= 4) {
    nextMapData.shipyards.push({ player: 4, row: baseMapData.gridSize - 1, col: middleCol });
    nextMapData.startingUnits.player4 = (baseMapData.startingUnits.player1 ?? []).map((entry) => ({
      ...entry,
      row: baseMapData.gridSize - 1,
      col: middleCol,
    }));
  }

  nextMapData.islands = removeShipyardCellsFromIslandLayout(nextMapData.islands, nextMapData.shipyards);
  return nextMapData;
}

/**
 * The extra fleets' yards are water: islands lose any cell a yard sits on, and a territory
 * whose anchor is no longer one of its cells is anchored on its first one (as the client's
 * removeShipyardCellsFromIslandLayout in 03-maps.js).
 */
function removeShipyardCellsFromIslandLayout<T extends { row: number; col: number; cells?: Array<{ row: number; col: number }> }>(
  islands: T[],
  shipyards: Array<{ row: number; col: number }>,
): T[] {
  const reservedKeys = new Set(shipyards.map((shipyard) => `${shipyard.row},${shipyard.col}`));
  return islands.reduce((nextIslands: T[], island) => {
    const cells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];
    const remainingCells = cells.filter((cell) => !reservedKeys.has(`${cell.row},${cell.col}`));
    if (remainingCells.length === 0) {
      return nextIslands;
    }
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

function resolveMapDataForSettings(
  baseMapData: MapData,
  settings?: Partial<GameSetupSettings> | null,
): MapData {
  const normalizedSettings = normalizeGameSetupSettings(settings);

  if (normalizedSettings.objectiveMode === 'harbor_town') {
    const gridSize = 11;
    const harborShipyard = { player: normalizedSettings.gauntletStyle === 'coop' ? 3 as const : 2 as const, row: 5, col: 5 };
    return {
      ...baseMapData,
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
        player1: baseMapData.startingUnits.player1.map((entry) => ({ ...entry, row: 0, col: 0 })),
        player2: baseMapData.startingUnits.player2.map((entry) => ({ ...entry, row: 0, col: 0 })),
        player3: [],
        player4: [],
      },
      startingResources: baseMapData.startingResources,
    };
  }

  if (normalizedSettings.boardLayoutMode !== 'open_ocean') {
    if (normalizedSettings.boardLayoutMode === 'strait') {
      return buildStraitMapData(baseMapData, settings);
    }
    if (normalizedSettings.boardLayoutMode === 'three_isles') {
      const atlas = worldMap.ATLASES.isles;
      const yard1 = atlas.shipyards[1];
      const yard2 = atlas.shipyards[2];
      return {
        ...baseMapData,
        gridSize: atlas.gridSize,
        islands: THREE_ISLES_TERRITORIES.map((island) => ({ ...island, cells: island.cells?.map((cell) => ({ ...cell })) ?? [] })),
        shipyards: [
          { player: 1, row: yard1.row, col: yard1.col },
          { player: 2, row: yard2.row, col: yard2.col },
        ],
        startingUnits: {
          player1: baseMapData.startingUnits.player1.map((entry) => ({ ...entry, row: yard1.row, col: yard1.col })),
          player2: baseMapData.startingUnits.player2.map((entry) => ({ ...entry, row: yard2.row, col: yard2.col })),
        },
      };
    }
    if (normalizedSettings.boardLayoutMode !== 'world_map') {
      if (normalizedSettings.boardLayoutMode === 'arctic') {
        return {
          ...baseMapData,
          startingResources: normalizedSettings.openOceanStartingResources ?? baseMapData.startingResources ?? 30,
        };
      }

      return baseMapData;
    }

    const centerRow = worldMap.SHIPYARDS[1].row;
    const leftCol = worldMap.SHIPYARDS[1].col;
    const rightCol = worldMap.SHIPYARDS[2].col;

    return {
      ...baseMapData,
      gridSize: worldMap.GRID_SIZE,
      islands: WORLD_MAP_TERRITORIES.map((island) => ({
        ...island,
        cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
      })),
      shipyards: [
        { player: 1, row: centerRow, col: leftCol },
        { player: 2, row: centerRow, col: rightCol },
      ],
      startingUnits: {
        player1: baseMapData.startingUnits.player1.map((entry) => ({
          ...entry,
          row: centerRow,
          col: leftCol,
        })),
        player2: baseMapData.startingUnits.player2.map((entry) => ({
          ...entry,
          row: centerRow,
          col: rightCol,
        })),
      },
    };
  }

  const centerRow = Math.floor(baseMapData.gridSize / 2);
  const leftCol = 0;
  const rightCol = baseMapData.gridSize - 1;

  return {
    ...baseMapData,
    islands: [],
    shipyards: [
      { player: 1, row: centerRow, col: leftCol },
      { player: 2, row: centerRow, col: rightCol },
    ],
    startingResources: normalizedSettings.openOceanStartingResources ?? 30,
    startingUnits: {
      player1: baseMapData.startingUnits.player1.map((entry) => ({
        ...entry,
        row: centerRow,
        col: leftCol,
      })),
      player2: baseMapData.startingUnits.player2.map((entry) => ({
        ...entry,
        row: centerRow,
        col: rightCol,
      })),
    },
  };
}

function isShipyardShipCapacityUnitType(unitType: string): boolean {
  return unitType === 'carrier' ||
    unitType === 'battleship' ||
    unitType === 'swcc' ||
    unitType === 'destroyer' ||
    unitType === 'cruiser' ||
    unitType === 'frigate' ||
    unitType === 'submarine' ||
    unitType === 'amphibious';
}

function getShipyardShipBuildCount(unitType: string): number {
  return unitType === 'swcc' ? 3 : 1;
}

function countFriendlyShipsAtShipyard(state: GameState, player: PlayerNumber, row: number, col: number): number {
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

function isHumanPlayerOwner(owner: UnitOwner): owner is PlayerNumber {
  return owner === 1 || owner === 2 || owner === 3 || owner === 4;
}

function getTeamIdForOwner(state: GameState, owner: UnitOwner): number | null {
  if (!isHumanPlayerOwner(owner)) {
    return null;
  }

  return state.teams?.[owner] ?? owner;
}

function areOwnersAllied(state: GameState, ownerA: UnitOwner, ownerB: UnitOwner): boolean {
  if (ownerA === ownerB) {
    return true;
  }

  if (!isHumanPlayerOwner(ownerA) || !isHumanPlayerOwner(ownerB)) {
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

function getTileUnitsAt(state: GameState, row: number, col: number): Unit[] {
  return state.units.filter(
    (unit) => unit.row === row && unit.col === col && !unit.dockedOnCarrierId && !unit.transportedByUnitId,
  );
}

function isMarineCoastalWaterTile(state: GameState, row: number, col: number): boolean {
  if (getIslandAtCell(state, row, col)) {
    return false;
  }

  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    for (let colOffset = -1; colOffset <= 1; colOffset += 1) {
      if (rowOffset === 0 && colOffset === 0) {
        continue;
      }

      const adjacentRow = row + rowOffset;
      const adjacentCol = col + colOffset;
      if (
        adjacentRow >= 0 &&
        adjacentCol >= 0 &&
        adjacentRow < state.grid.length &&
        adjacentCol < state.grid[0].length &&
        getIslandAtCell(state, adjacentRow, adjacentCol)
      ) {
        return true;
      }
    }
  }

  return false;
}

function isValidMarineRaiderDeployment(
  state: GameState,
  owner: PlayerNumber,
  row: number,
  col: number,
): boolean {
  if (row < 0 || col < 0 || row >= state.grid.length || col >= state.grid[0].length) {
    return false;
  }

  const terrainIsLand = Boolean(getIslandAtCell(state, row, col));
  if (!terrainIsLand && !isMarineCoastalWaterTile(state, row, col)) {
    return false;
  }

  if (
    (state.shipyards ?? []).some(
      (shipyard) => !areOwnersAllied(state, shipyard.player, owner) && Math.abs(shipyard.row - row) + Math.abs(shipyard.col - col) <= 2,
    )
  ) {
    return false;
  }

  const tileUnits = getTileUnitsAt(state, row, col);
  if (tileUnits.some((unit) => !areOwnersAllied(state, unit.owner, owner))) {
    return false;
  }

  const nonAircraftCount = tileUnits.filter((unit) => !unit.isAircraft && unit.type !== 'flag_bridge').length;
  return nonAircraftCount + 1 <= config.maxUnitsPerTile;
}

function isBuildPhaseMarineRaiderAction(unit: Unit | undefined): boolean {
  return Boolean(unit && unit.type === 'marine_raider' && unit.raiderBuildReady);
}

const roomMap = new Map<string, RoomRecord>();
const roomPlayersMap = new Map<string, RoomPlayers>();
const socketToRoom = new Map<string, string>();
// Whether each connected client currently has the game visible (tab in front).
const socketVisibility = new Map<string, boolean>();
// Which connected client is running the CPU seats for each room.
const cpuDriverSocketByRoom = new Map<string, string>();

const NAVY_ROOM_NAMES = Object.freeze([
  'SEAL TEAM SIX',
  'BLUE ANGELS',
  'ANCHORS AWEIGH',
  'MIDNIGHT TIDE',
  'SILENT SERVICE',
  'IRON ANCHOR',
  'DEEP HORIZON',
  'GHOST FLEET',
  'ADMIRALS QUARTERS',
  'OCEAN VENTURE',
  'TRIDENT STORM',
  'BATTLE GROUP ONE',
  'CARRIER STRIKE',
  'MIGHTY MARINER',
  'SEA WOLF PACK',
  'HARBOR WATCH',
  'FREEDOM WAKE',
  'PACIFIC SHIELD',
  'NORTH STAR',
  'GREYHOUND',
  'TITAN HARBOR',
  'VALOR POINT',
  'STEEL OCEAN',
  'THUNDER WAKE',
  'AEGIS LINE',
  'ATLANTIC SPEAR',
]);

const selectRoomStmt = db.prepare(
  'SELECT id, player1_id, player2_id, player3_id, player4_id, game_state FROM rooms WHERE id = ?',
) as { get: (roomId: string) => RoomRow | undefined };

const selectRoomStatusStmt = db.prepare(
  'SELECT id, status FROM rooms WHERE id = ?',
) as { get: (roomId: string) => RoomStatusRow | undefined };

const insertRoomStmt = db.prepare(`
  INSERT INTO rooms (id, player1_id, player2_id, player3_id, player4_id, game_state, status, winner)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`) as {
  run: (
    id: string,
    player1Id: number | null,
    player2Id: number | null,
    player3Id: number | null,
    player4Id: number | null,
    gameState: string,
    status: string,
    winner: number | null,
  ) => { changes?: number };
};

const resetFinishedRoomStmt = db.prepare(`
  UPDATE rooms
  SET player1_id = ?, player2_id = ?, player3_id = ?, player4_id = ?, game_state = ?, status = ?, winner = ?, updated_at = datetime('now')
  WHERE id = ?
`) as {
  run: (
    player1Id: number | null,
    player2Id: number | null,
    player3Id: number | null,
    player4Id: number | null,
    gameState: string,
    status: string,
    winner: number | null,
    roomId: string,
  ) => { changes?: number };
};

const updateRoomPlayersStmt = db.prepare(`
  UPDATE rooms
  SET player1_id = ?, player2_id = ?, player3_id = ?, player4_id = ?, status = ?, winner = ?, updated_at = datetime('now')
  WHERE id = ?
`) as {
  run: (
    player1Id: number | null,
    player2Id: number | null,
    player3Id: number | null,
    player4Id: number | null,
    status: string,
    winner: number | null,
    roomId: string,
  ) => { changes?: number };
};

const updateRoomStateStmt = db.prepare(`
  UPDATE rooms
  SET game_state = ?, status = ?, winner = ?, updated_at = datetime('now')
  WHERE id = ?
`) as {
  run: (
    gameState: string,
    status: string,
    winner: number | null,
    roomId: string,
  ) => { changes?: number };
};

const selectUsernameByIdStmt = db.prepare(
  'SELECT username FROM users WHERE id = ?',
) as { get: (id: number) => { username: string } | undefined };

export function endRoomForUser(io: SocketIOServer, roomId: string, userId: number): boolean {
  const row = selectRoomStmt.get(roomId);
  if (!row || (row.player1_id !== userId && row.player2_id !== userId && row.player3_id !== userId && row.player4_id !== userId)) {
    return false;
  }

  const loadedRoom = roomMap.get(roomId);
  const persistedState = loadedRoom?.state ? JSON.stringify(loadedRoom.state) : row.game_state;
  const winner = loadedRoom?.state?.winner ?? null;

  updateRoomStateStmt.run(persistedState, 'finished', winner, roomId);

  const room = roomMap.get(roomId);
  if (room) {
    const socketIds = [room.sockets[1], room.sockets[2], room.sockets[3], room.sockets[4]].filter((socketId): socketId is string => Boolean(socketId));
    socketIds.forEach((socketId) => {
      socketToRoom.delete(socketId);
      const liveSocket = io.sockets.sockets.get(socketId);
      liveSocket?.leave(roomId);
      io.to(socketId).emit('room_closed', { roomId });
    });
    roomMap.delete(roomId);
    roomPlayersMap.delete(roomId);
  }

  return true;
}

function normalizeRoomName(value: string | undefined | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
}

export function generateRoomId(): string {
  for (const candidate of NAVY_ROOM_NAMES) {
    const existing = selectRoomStatusStmt.get(candidate);
    if (!existing || existing.status === 'finished') {
      return candidate;
    }
  }

  throw new Error('All Navy room names are currently in use. End or finish an online game before creating a new one.');
}

function getSocketAuth(socket: Socket): { userId: number; username: string } | null {
  const authenticatedSocket = socket as AuthenticatedSocket;

  if (
    typeof authenticatedSocket.userId !== 'number' ||
    typeof authenticatedSocket.username !== 'string'
  ) {
    socket.emit('game_error', { message: 'Unauthorized' });
    return null;
  }

  return { userId: authenticatedSocket.userId, username: authenticatedSocket.username };
}

function getPlayerLabel(player: PlayerNumber): string {
  return `Player ${player}`;
}

/** Settings for a rematch: the stored setup, or a best-effort rebuild for older rooms. */
export function getRematchSettings(state: GameState): GameSetupSettings {
  // The first move passes to the next seat each rematch.
  const order = getConfiguredPlayersFromState(state);
  const previousFirst = state.firstPlayer ?? order[0] ?? 1;
  const firstPlayer = order[(order.indexOf(previousFirst) + 1) % Math.max(order.length, 1)] ?? 1;
  if (state.setupSettings) {
    return normalizeGameSetupSettings({ ...state.setupSettings, firstPlayer });
  }

  const players = getConfiguredPlayersFromState(state);
  return normalizeGameSetupSettings({
    objectiveMode: state.objectiveMode,
    weatherMode: state.weatherMode,
    cpuDifficulty: state.cpuDifficulty,
    cpuLevels: state.cpuLevels,
    gauntletStyle: state.gauntletStyle,
    gauntletDifficulty: state.gauntletDifficulty,
    localPlayerCount: players.length >= 3 ? (players.length as 3 | 4) : 2,
    localTeamMode: state.teamMode,
    seatModes: state.seatModes,
    zombiePlayers: state.zombiePlayers,
    firstPlayer,
  } as Partial<GameSetupSettings>);
}

function getConfiguredPlayersFromState(state: GameState): PlayerNumber[] {
  const configured = new Set<PlayerNumber>();
  (state.shipyards ?? []).forEach((shipyard) => {
    configured.add(shipyard.player);
  });
  if (state.objectiveMode === 'gauntlet' || state.objectiveMode === 'harbor_town') {
    (state.gauntletFriendlyPlayers ?? []).forEach((player) => configured.add(player));
    (state.gauntletEnemyPlayers ?? []).forEach((player) => configured.add(player));
  }
  if (!configured.size) {
    configured.add(1);
    configured.add(2);
  }
  return Array.from(configured).sort((a, b) => a - b);
}

function getSeatModeForPlayer(
  state: GameState,
  playerNumber: PlayerNumber,
): SeatMode {
  if (playerNumber === 1) {
    return 'host';
  }

  return state.seatModes?.[playerNumber] ?? 'online';
}

function getHumanControlledSeatsForUser(
  state: GameState,
  players: RoomPlayers,
  userId: number,
): PlayerNumber[] {
  return getConfiguredPlayersFromState(state).filter(
    (playerNumber) =>
      players[playerNumber] === userId &&
      getSeatModeForPlayer(state, playerNumber) !== 'cpu',
  );
}

function getCpuControlledSeatsForUser(
  state: GameState,
  players: RoomPlayers,
  userId: number,
): PlayerNumber[] {
  return getConfiguredPlayersFromState(state).filter(
    (playerNumber) =>
      players[playerNumber] === userId &&
      getSeatModeForPlayer(state, playerNumber) === 'cpu',
  );
}

function ensureCpuSeatsAssignedToHost(state: GameState, players: RoomPlayers): boolean {
  const hostUserId = players[1];
  if (!hostUserId) {
    return false;
  }

  let changed = false;
  getConfiguredPlayersFromState(state).forEach((playerNumber) => {
    if (getSeatModeForPlayer(state, playerNumber) !== 'cpu') {
      return;
    }

    if (players[playerNumber] !== hostUserId) {
      players[playerNumber] = hostUserId;
      changed = true;
    }
  });

  return changed;
}

function getRoomStatus(state: GameState, players: RoomPlayers): 'waiting' | 'active' | 'finished' {
  if (state.winner) {
    return 'finished';
  }

  return getConfiguredPlayersFromState(state).every((playerNumber) => {
    const seatMode = getSeatModeForPlayer(state, playerNumber);
    if (seatMode === 'cpu') {
      return true;
    }

    return Boolean(players[playerNumber]);
  })
    ? 'active'
    : 'waiting';
}

function loadRoomPlayers(row: RoomRow): RoomPlayers {
  return {
    1: row.player1_id ?? undefined,
    2: row.player2_id ?? undefined,
    3: row.player3_id ?? undefined,
    4: row.player4_id ?? undefined,
  };
}

function getRoomPlayerNames(players: RoomPlayers, state?: GameState): RoomPlayerNames {
  const names: RoomPlayerNames = {};
  const duplicateUserIds = new Set<number>();
  const seenUserIds = new Set<number>();

  ([1, 2, 3, 4] as PlayerNumber[]).forEach((playerNumber) => {
    const userId = players[playerNumber];
    if (!userId) {
      return;
    }
    if (seenUserIds.has(userId)) {
      duplicateUserIds.add(userId);
    }
    seenUserIds.add(userId);
  });

  ([1, 2, 3, 4] as PlayerNumber[]).forEach((playerNumber) => {
    const seatMode = state ? getSeatModeForPlayer(state, playerNumber) : 'online';
    if (seatMode === 'cpu') {
      // A seat with its own skill level shows it: "CPU Brutal".
      const levelName = CPU_LEVEL_NAMES[Number(state?.cpuLevels?.[playerNumber])];
      names[playerNumber] = levelName ? `CPU ${levelName}` : 'CPU';
      return;
    }

    const userId = players[playerNumber];
    if (!userId) {
      names[playerNumber] = seatMode === 'host' ? 'This Device' : undefined;
      return;
    }

    const username = selectUsernameByIdStmt.get(userId)?.username;
    if (!username) {
      names[playerNumber] = seatMode === 'host' ? `Player ${playerNumber}` : undefined;
      return;
    }

    names[playerNumber] = duplicateUserIds.has(userId)
      ? `${username} (P${playerNumber})`
      : username;
  });

  return names;
}

function getNextUnitId(state: GameState, owner: UnitOwner, type: UnitType): string {
  let maxIndex = -1;

  state.units.forEach((unit) => {
    const prefix = `p${owner}-${type}-`;
    if (!unit.id.startsWith(prefix)) {
      return;
    }

    const parsedIndex = Number(unit.id.slice(prefix.length));
    if (Number.isFinite(parsedIndex)) {
      maxIndex = Math.max(maxIndex, parsedIndex);
    }
  });

  return `p${owner}-${type}-${maxIndex + 1}`;
}

function createUnitFromRules(
  state: GameState,
  owner: UnitOwner,
  type: UnitType,
  row: number,
  col: number,
  hasActed: boolean,
): Unit {
  const rule = unitRules[type];

  if (!rule) {
    throw new Error(`Missing unit rule for "${type}"`);
  }

  return {
    id: getNextUnitId(state, owner, type),
    type,
    owner,
    hp: rule.hp,
    maxHp: rule.hp,
    row,
    col,
    cargo: 0,
    hasActed,
    isAircraft: Boolean(rule.isAircraft),
    dockedOnCarrierId: undefined,
    transportedByUnitId: undefined,
    carryingFlagOwner: undefined,
    carryingSealTeamId: undefined,
    torpedoLoaded: Boolean(rule.startsWithTorpedo), // submarines come with one torpedo
    tomahawkLoaded: false,
    tomahawkCharges: rule.startsWithTomahawk ? 1 : 0, // destroyers come with one Tomahawk
    mineLoaded: Boolean(rule.startsWithMine), // frigates come with one mine
    specialCharges: navalExtras.getSpecialWeaponCharges(type), // cruiser SM-6s, F/A-18 Harpoon, B-2 JASSM, F-35 sensor link
    flareLoaded: Boolean(rule.startsWithFlare), // B-2: comes with one set of flares
  };
}

/** Names of the computer skill levels (the client's CPU_LEVEL_NAMES). */
const CPU_LEVEL_NAMES: Record<number, string | undefined> = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Brutal', 5: 'Merciless' };

/** Computer skill per seat: whole numbers 1 to 5, anything else dropped. */
export function normalizeCpuLevels(levels: unknown): Partial<Record<PlayerNumber, number>> {
  const normalized: Partial<Record<PlayerNumber, number>> = {};
  if (!levels || typeof levels !== 'object') return normalized;
  ([1, 2, 3, 4] as PlayerNumber[]).forEach((playerNumber) => {
    const level = Number((levels as Record<number, unknown>)[playerNumber]);
    if (Number.isInteger(level) && level >= 1 && level <= 5) normalized[playerNumber] = level;
  });
  return normalized;
}

export function normalizeGameSetupSettings(
  settings?: Partial<GameSetupSettings> | null,
): GameSetupSettings {
  const explicitMode = settings?.boardLayoutMode;
  const boardLayoutMode: BoardLayoutMode =
    explicitMode === 'random' || explicitMode === 'custom' || explicitMode === 'open_ocean' || explicitMode === 'world_map' || explicitMode === 'three_isles' || explicitMode === 'arctic' || explicitMode === 'strait'
      ? explicitMode
      : settings?.randomizeTerrain
        ? 'random'
        : 'random';
  const customIslandCells = Array.isArray(settings?.customIslandCells)
    ? settings.customIslandCells
        .filter(
          (cell): cell is { row: number; col: number } =>
            Boolean(cell) &&
            Number.isInteger(cell.row) &&
            Number.isInteger(cell.col),
        )
        .map((cell) => ({ row: cell.row, col: cell.col }))
    : [];

  const objectiveMode =
    normalizedObjectiveMode(settings?.objectiveMode, boardLayoutMode);
  const weatherMode: 'clear' | 'foggy' | 'stormy' =
    settings?.weatherMode === 'foggy' || settings?.weatherMode === 'stormy' ? settings.weatherMode : 'clear';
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
  const gauntletDifficulty = settings?.gauntletDifficulty === 'extreme' ? 'extreme' : 'normal';
  const gauntletStyle = settings?.gauntletStyle === 'coop' ? 'coop' : 'solo';
  const isWaveObjective = objectiveMode === 'gauntlet' || objectiveMode === 'harbor_town';
  const localPlayerCount = isWaveObjective
    ? (gauntletStyle === 'coop'
        ? (objectiveMode === 'harbor_town' ? 3 : (gauntletDifficulty === 'extreme' ? 4 : 3))
        : (objectiveMode === 'harbor_town' ? 2 : (gauntletDifficulty === 'extreme' ? 3 : 2)))
    : getConfiguredPlayerCount(settings);
  const requestedLocalTeamMode = typeof settings?.localTeamMode === 'string' && settings.localTeamMode.trim().length > 0
    ? settings.localTeamMode
    : 'ffa';
  const localTeamMode = isWaveObjective
    ? (gauntletStyle === 'coop'
        ? (objectiveMode === 'harbor_town' ? 'p12_vs_p3' : (gauntletDifficulty === 'extreme' ? 'p12_vs_p34' : 'p12_vs_p3'))
        : 'ffa')
    : objectiveMode === 'zombie' ? 'ffa' : requestedLocalTeamMode;
  const seatModes = normalizeSeatModes({ ...(settings ?? {}), localPlayerCount });
  if (isWaveObjective) {
    const firstEnemy = gauntletStyle === 'coop' ? 3 : 2;
    ([2, 3, 4] as PlayerNumber[]).forEach((player) => {
      if (player >= firstEnemy && player <= localPlayerCount) seatModes[player] = 'cpu';
    });
  }
  const playerStartingResources = getNormalizedPlayerStartingResources({
    ...(settings ?? {}),
    localPlayerCount,
  });
  const zombiePlayers = getNormalizedZombiePlayers({
    ...(settings ?? {}),
    localPlayerCount,
  });

  return {
    ...DEFAULT_GAME_SETUP_SETTINGS,
    ...(settings ?? {}),
    boardLayoutMode: objectiveMode === 'harbor_town' ? 'random' : boardLayoutMode,
    randomizeTerrain: objectiveMode === 'harbor_town' || boardLayoutMode === 'random' || boardLayoutMode === 'arctic',
    weatherMode,
    objectiveMode,
    gauntletDifficulty,
    gauntletStyle,
    islandDensity,
    openOceanStartingResources,
    customIslandCells,
    cpuLevels: normalizeCpuLevels(settings?.cpuLevels),
    localPlayerCount,
    localTeamMode,
    seatModes,
    playerStartingResources,
    zombiePlayers,
    scenarioSetup: sanitizeScenarioSetup((settings as Partial<GameSetupSettings> | undefined)?.scenarioSetup),
    firstPlayer: getNormalizedFirstPlayer(settings, localPlayerCount, isWaveObjective),
  };
}

/** Who moves first: any seat in the game, except missions and wave modes, where player 1 always leads. */
function getNormalizedFirstPlayer(
  settings: Partial<GameSetupSettings> | null | undefined,
  playerCount: number,
  isWaveObjective: boolean,
): PlayerNumber {
  const requested = settings?.firstPlayer;
  if (isWaveObjective || settings?.scenarioSetup) return 1;
  return Number.isInteger(requested) && (requested as number) >= 1 && (requested as number) <= playerCount
    ? (requested as PlayerNumber)
    : 1;
}

const SCENARIO_UNIT_TYPES = new Set<UnitType>([
  'carrier', 'battleship', 'swcc', 'destroyer', 'cruiser', 'frigate', 'submarine', 'amphibious',
]);

function sanitizeScenarioSetup(raw: unknown): ScenarioSetup | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const input = raw as ScenarioSetup;
  const isPlayer = (value: unknown): value is PlayerNumber => value === 1 || value === 2 || value === 3 || value === 4;
  const cleanTypes = (types: unknown): UnitType[] => (Array.isArray(types) ? types : [])
    .filter((type): type is UnitType => SCENARIO_UNIT_TYPES.has(type as UnitType))
    .slice(0, 8);
  const setup: ScenarioSetup = {};
  if (typeof input.missionId === 'string') setup.missionId = input.missionId.replace(/[^a-z0-9-]/gi, '').slice(0, 40);
  if (input.fleets && typeof input.fleets === 'object') {
    setup.fleets = {};
    Object.entries(input.fleets).forEach(([player, types]) => {
      const owner = Number(player);
      if (isPlayer(owner)) setup.fleets![owner] = cleanTypes(types);
    });
  }
  if (Array.isArray(input.reinforcements)) {
    setup.reinforcements = input.reinforcements.slice(0, 4)
      .filter((entry) => isPlayer(entry?.owner))
      .map((entry) => ({ owner: entry.owner, types: cleanTypes(entry.types) }));
  }
  if (Array.isArray(input.forward)) {
    setup.forward = input.forward.slice(0, 6)
      .filter((entry) => isPlayer(entry?.owner) && isPlayer(entry?.from) && isPlayer(entry?.toward) && SCENARIO_UNIT_TYPES.has(entry?.type))
      .map((entry) => ({
        owner: entry.owner,
        type: entry.type,
        from: entry.from,
        toward: entry.toward,
        fraction: Math.min(1, Math.max(0, Number(entry.fraction) || 0)),
        ...(Number.isFinite(entry.hp) ? { hp: Math.max(1, Math.floor(Number(entry.hp))) } : {}),
      }));
  }
  if (input.bonusResources && typeof input.bonusResources === 'object') {
    setup.bonusResources = {};
    Object.entries(input.bonusResources).forEach(([player, amount]) => {
      const owner = Number(player);
      if (isPlayer(owner)) setup.bonusResources![owner] = Math.max(-50, Math.min(50, Math.floor(Number(amount) || 0)));
    });
  }
  return setup;
}

/** Free water tiles nearest a shipyard, closest first. */
function getScenarioDeployTiles(state: GameState, player: PlayerNumber): Array<{ row: number; col: number }> {
  const yard = state.shipyards?.find((shipyard) => shipyard.player === player) ||
    state.units.find((unit) => unit.owner === player && !unitRules[unit.type]?.isStructure && !unit.dockedOnCarrierId);
  if (!yard) return [];
  const occupied = new Set(state.units.map((unit) => `${unit.row},${unit.col}`));
  const tiles: Array<{ row: number; col: number; distance: number }> = [];
  state.grid.forEach((line, row) => line.forEach((cell, col) => {
    if (cell !== 0 || occupied.has(`${row},${col}`)) return;
    tiles.push({ row, col, distance: Math.abs(row - yard.row) + Math.abs(col - yard.col) });
  }));
  return tiles.sort((a, b) => a.distance - b.distance || a.row - b.row || a.col - b.col);
}

/**
 * Applies campaign/scenario tweaks. The client has a mirror of this in
 * client/src/app/07a-scenarios.js (applyScenarioSetup) for local games.
 */
function applyScenarioSetup(state: GameState, setup: ScenarioSetup | undefined): void {
  if (!setup) return;
  if (setup.missionId) state.campaignMission = setup.missionId;
  Object.entries(setup.fleets ?? {}).forEach(([player, types]) => {
    const owner = Number(player) as PlayerNumber;
    // A mission fleet without a carrier (Wolfpack's boats): a carrier game must not count it out before it moves.
    if (!(types ?? []).includes('carrier')) state.carrierlessPlayers = [...new Set([...(state.carrierlessPlayers ?? []), owner])];
    const removed = new Set(state.units.filter((unit) => unit.owner === owner && !unitRules[unit.type]?.isStructure).map((unit) => unit.id));
    state.units = state.units.filter((unit) => !removed.has(unit.id) && !removed.has(unit.dockedOnCarrierId ?? '') && !removed.has(unit.transportedByUnitId ?? ''));
    const tiles = getScenarioDeployTiles(state, owner);
    (types ?? []).forEach((type, index) => {
      if (tiles[index]) state.units.push(createUnitFromRules(state, owner, type, tiles[index].row, tiles[index].col, false));
    });
  });
  (setup.reinforcements ?? []).forEach(({ owner, types }) => {
    const tiles = getScenarioDeployTiles(state, owner);
    types.forEach((type, index) => {
      if (tiles[index]) state.units.push(createUnitFromRules(state, owner, type, tiles[index].row, tiles[index].col, false));
    });
  });
  (setup.forward ?? []).forEach(({ owner, type, from, toward, fraction, hp }) => {
    const a = state.shipyards?.find((shipyard) => shipyard.player === from);
    const b = state.shipyards?.find((shipyard) => shipyard.player === toward);
    if (!a || !b) return;
    const row = Math.round(a.row + (b.row - a.row) * fraction);
    const col = Math.round(a.col + (b.col - a.col) * fraction);
    const occupied = new Set(state.units.map((unit) => `${unit.row},${unit.col}`));
    let best: { row: number; col: number; distance: number } | null = null;
    state.grid.forEach((line, r) => line.forEach((cell, c) => {
      if (cell !== 0 || occupied.has(`${r},${c}`)) return;
      const distance = Math.abs(r - row) + Math.abs(c - col);
      if (!best || distance < best.distance) best = { row: r, col: c, distance };
    }));
    if (!best) return;
    const spot = best as { row: number; col: number };
    const unit = createUnitFromRules(state, owner, type, spot.row, spot.col, false);
    if (hp) unit.hp = Math.min(unit.maxHp, hp);
    state.units.push(unit);
  });
  Object.entries(setup.bonusResources ?? {}).forEach(([player, amount]) => {
    const record = state.players[Number(player) as PlayerNumber];
    if (record) record.bank = Math.max(0, record.bank + (amount ?? 0));
  });
}

function normalizedObjectiveMode(
  objectiveMode: GameSetupSettings['objectiveMode'],
  boardLayoutMode: BoardLayoutMode,
): 'carrier_elimination' | 'domination' | 'capture_flag' | 'king_of_hill' | 'smear_engineer' | 'pirate_killer' | 'zombie' | 'gauntlet' | 'harbor_town' {
  // Every mode plays on every map (Harbor Town brings its own map). On the
  // world map, holding every territory is a second way to win (see updateWinner).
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

function findNearestWaterTile(
  grid: number[][],
  startRow: number,
  startCol: number,
  preferredDirections: Array<{ row: number; col: number }> = [],
): { row: number; col: number } {
  const seen = new Set<string>();
  const queue: Array<{ row: number; col: number }> = [{ row: startRow, col: startCol }, ...preferredDirections];

  while (queue.length > 0) {
    const current = queue.shift()!;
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

function createFlagsForState(
  resolvedMapData: MapData,
  normalizedSettings: GameSetupSettings,
  grid: number[][],
  islands: MapIslandLayout[] = [],
): FlagState[] {
  if (normalizedSettings.objectiveMode === 'capture_flag') {
    return ([1, 2] as const).map((owner) => {
      const shipyard =
        resolvedMapData.shipyards.find((candidate) => candidate.player === owner) ||
        mapData.shipyards.find((candidate) => candidate.player === owner);
      const fallbackRow = Math.floor(resolvedMapData.gridSize / 2);
      const fallbackCol = owner === 1 ? 1 : resolvedMapData.gridSize - 2;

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
      const waterTile = findNearestWaterTile(grid, shipyard.row, preferredCol, [
        { row: shipyard.row, col: preferredCol },
      ]);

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
    const centerRow = Math.floor(resolvedMapData.gridSize / 2);
    const centerCol = Math.floor(resolvedMapData.gridSize / 2);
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

export function resolveHillIslandLayout(
  resolvedMapData: MapData,
  islands: MapIslandLayout[],
): MapIslandLayout | null {
  if (islands.length === 0) {
    return null;
  }

  const centerRow = Math.floor(resolvedMapData.gridSize / 2);
  const centerCol = Math.floor(resolvedMapData.gridSize / 2);
  // Every fleet's yard counts, so 3- and 4-fleet games get a hill no fleet sits next to
  // (same choice as the client's resolveHillIslandLayout in 03-maps.js).
  const shipyards = resolvedMapData.shipyards.filter((shipyard) => [1, 2, 3, 4].includes(shipyard.player));
  const reserved = getReservedStartingKeys(resolvedMapData);
  const exactCenter = islands.find((island) => island.row === centerRow && island.col === centerCol);
  if (exactCenter) {
    exactCenter.value = 3;
    return exactCenter;
  }

  const distance = (rowA: number, colA: number, rowB: number, colB: number) => Math.abs(rowA - rowB) + Math.abs(colA - colB);
  const spreadOf = (island: MapIslandLayout) => {
    const distances = shipyards.map((shipyard) => distance(island.row, island.col, shipyard.row, shipyard.col));
    return distances.length ? Math.max(...distances) - Math.min(...distances) : 0;
  };
  const fairCandidates = islands
    .filter((island) => shipyards.length <= 1 || spreadOf(island) <= 1)
    .sort((a, b) => {
      const aSpread = spreadOf(a);
      const bSpread = spreadOf(b);
      if (aSpread !== bSpread) {
        return aSpread - bSpread;
      }
      return distance(a.row, a.col, centerRow, centerCol) - distance(b.row, b.col, centerRow, centerCol);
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

function getReservedStartingKeys(map: MapData): Set<string> {
  const reserved = new Set<string>();

  map.shipyards.forEach((shipyard) => {
    reserved.add(`${shipyard.row},${shipyard.col}`);
  });

  [map.startingUnits.player1, map.startingUnits.player2].forEach((entries) => {
    entries.forEach((entry) => {
      reserved.add(`${entry.row},${entry.col}`);
    });
  });

  return reserved;
}

function shuffleInPlace<T>(items: T[], random: () => number): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }

  return items;
}

function getHarborTownApproachChannelKeys(): string[] {
  return [
    '0,0',
    '1,0',
    '2,0',
    '3,0',
    '4,0',
    '5,0',
    '6,0',
    '6,1',
    '6,2',
    '6,3',
    '6,4',
    '6,5',
    '5,5',
  ];
}

// True when every yard on the map can reach every other by sea (ships step to any of the 8 squares around them),
// with islands on the given squares.
function areShipyardsConnectedBySea(map: MapData, islandCells: Array<{ row: number; col: number }>): boolean {
  const yards = map.shipyards ?? [];
  if (yards.length < 2) return true;
  const land = new Set(islandCells.map((cell) => `${cell.row},${cell.col}`));
  const seen = new Set([`${yards[0].row},${yards[0].col}`]);
  const queue: Array<[number, number]> = [[yards[0].row, yards[0].col]];
  while (queue.length) {
    const [row, col] = queue.shift() as [number, number];
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = row + dr;
        const c = col + dc;
        const key = `${r},${c}`;
        if (r < 0 || c < 0 || r >= map.gridSize || c >= map.gridSize || seen.has(key) || land.has(key)) continue;
        seen.add(key);
        queue.push([r, c]);
      }
    }
  }
  return yards.every((yard) => seen.has(`${yard.row},${yard.col}`));
}

function createBalancedRandomIslandLayout(
  map: MapData,
  density: GameSetupSettings['islandDensity'] = 'normal',
  random: () => number = Math.random,
  options: { frozen?: boolean; reservedKeys?: Set<string> } = {},
): MapIslandLayout[] {
  const reserved = getReservedStartingKeys(map);
  options.reservedKeys?.forEach((key) => reserved.add(key));
  const centerRow = Math.floor(map.gridSize / 2);
  const centerCol = Math.floor(map.gridSize / 2);
  const centerKey = `${centerRow},${centerCol}`;
  const sideValues =
    density === 'scarce'
      ? [3, 2, 2, 1]
      : density === 'dense'
        ? [3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1]
        : [3, 2, 2, 2, 1, 1];
  const sideCount = sideValues.length;
  const leftCandidates: Array<{ row: number; col: number }> = [];
  const rightCandidates: Array<{ row: number; col: number }> = [];

  for (let row = 0; row < map.gridSize; row += 1) {
    for (let col = 0; col < centerCol; col += 1) {
      const key = `${row},${col}`;
      if (!reserved.has(key)) {
        leftCandidates.push({ row, col });
      }
    }

    for (let col = centerCol + 1; col < map.gridSize; col += 1) {
      const key = `${row},${col}`;
      if (!reserved.has(key)) {
        rightCandidates.push({ row, col });
      }
    }
  }

  // A dense board can, rarely (about 1 in 2,000), ring a fleet's yard with islands so it can never sail out;
  // deal again until every yard can reach every other by sea (the client does the same, dice for dice).
  const extraReserved = options.reservedKeys?.size ?? 0;
  let chosenLeft = shuffleInPlace([...leftCandidates], random).slice(0, sideCount);
  let chosenRight = shuffleInPlace([...rightCandidates], random).slice(0, sideCount);
  for (let attempt = 0; attempt < 20 && extraReserved === 0
    && !areShipyardsConnectedBySea(map, [...chosenLeft, ...chosenRight, ...(reserved.has(centerKey) ? [] : [{ row: centerRow, col: centerCol }])]); attempt += 1) {
    chosenLeft = shuffleInPlace([...leftCandidates], random).slice(0, sideCount);
    chosenRight = shuffleInPlace([...rightCandidates], random).slice(0, sideCount);
  }

  if (chosenLeft.length !== sideCount || chosenRight.length !== sideCount) {
    throw new Error('Unable to build a balanced random island map.');
  }

  const leftIslands = chosenLeft.map((cell, index) => {
    const value = sideValues[index] ?? 1;
    return { row: cell.row, col: cell.col, value, isFrozen: options.frozen === true };
  });
  const rightIslands = chosenRight.map((cell, index) => {
    const value = sideValues[index] ?? 1;
    return { row: cell.row, col: cell.col, value, isFrozen: options.frozen === true };
  });

  const centerIsland = reserved.has(centerKey)
    ? null
    : { row: centerRow, col: centerCol, value: 1, isFrozen: options.frozen === true };

  const islands = [...leftIslands, ...rightIslands];
  return centerIsland ? [...islands, centerIsland] : islands;
}

export function createIslandLayout(
  map: MapData,
  settings?: Partial<GameSetupSettings>,
  random: () => number = Math.random,
): MapIslandLayout[] {
  const normalizedSettings = normalizeGameSetupSettings(settings);

  if (normalizedSettings.objectiveMode === 'harbor_town') {
    const specialIslands = map.islands.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
    }));
    const specialKeys = new Set(
      specialIslands.flatMap((island) =>
        (island.cells?.length ? island.cells : [{ row: island.row, col: island.col }])
          .map((cell) => `${cell.row},${cell.col}`),
      ),
    );
    getHarborTownApproachChannelKeys().forEach((key) => specialKeys.add(key));
    const randomIslands = createBalancedRandomIslandLayout(map, 'dense', random, { reservedKeys: specialKeys })
      .filter((island) => !specialKeys.has(`${island.row},${island.col}`))
      .map((island) => ({ ...island, isRocky: true }));
    return [...specialIslands, ...randomIslands];
  }

  if (normalizedSettings.boardLayoutMode === 'open_ocean') {
    if (normalizedSettings.objectiveMode === 'king_of_hill') {
      const centerRow = Math.floor(map.gridSize / 2);
      const centerCol = Math.floor(map.gridSize / 2);
      return [{ row: centerRow, col: centerCol, value: 3 }];
    }

    return [];
  }

  if (normalizedSettings.boardLayoutMode === 'three_isles') {
    return THREE_ISLES_TERRITORIES.map((island) => ({ ...island, cells: island.cells?.map((cell) => ({ ...cell })) ?? [] }));
  }

  if (normalizedSettings.boardLayoutMode === 'world_map') {
    return WORLD_MAP_TERRITORIES.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
    }));
  }

  if (normalizedSettings.boardLayoutMode === 'custom') {
    const reserved = getReservedStartingKeys(map);
    const selectedCells = normalizedSettings.customIslandCells ?? [];

    if (selectedCells.length !== map.islands.length) {
      throw new Error(`Custom boards must contain exactly ${map.islands.length} islands.`);
    }

    const uniqueKeys = new Set<string>();
    selectedCells.forEach((cell) => {
      if (
        cell.row < 0 ||
        cell.row >= map.gridSize ||
        cell.col < 0 ||
        cell.col >= map.gridSize
      ) {
        throw new Error('Custom boards must stay within the board.');
      }

      const key = `${cell.row},${cell.col}`;
      if (reserved.has(key)) {
        throw new Error('Custom islands cannot be placed on starting tiles.');
      }

      if (uniqueKeys.has(key)) {
        throw new Error('Custom islands cannot overlap.');
      }

      uniqueKeys.add(key);
    });

    return map.islands.map((island, index) => ({
      row: selectedCells[index].row,
      col: selectedCells[index].col,
      value: island.value,
    }));
  }

  if (normalizedSettings.boardLayoutMode === 'arctic') {
    const arcticIslands = createBalancedRandomIslandLayout(map, normalizedSettings.islandDensity, random, { frozen: true });
    if (normalizedSettings.objectiveMode === 'smear_engineer') {
      const centerRow = Math.floor(map.gridSize / 2);
      const centerCol = Math.floor(map.gridSize / 2);
      const centerIsland = arcticIslands.find((island) => island.row === centerRow && island.col === centerCol);
      if (centerIsland) {
        centerIsland.isFrozen = false;
      } else {
        arcticIslands.push({ row: centerRow, col: centerCol, value: 1, isFrozen: false });
      }
    }
    return arcticIslands;
  }

  if (!normalizedSettings.randomizeTerrain) {
    return map.islands.map((island) => ({ ...island }));
  }

  return createBalancedRandomIslandLayout(map, normalizedSettings.islandDensity, random);
}

function createArcticIcebergs(
  map: MapData,
  islands: Island[],
  density: GameSetupSettings['islandDensity'] = 'normal',
  random: () => number = Math.random,
): Array<{ row: number; col: number }> {
  const icebergCount = density === 'scarce' ? 2 : density === 'dense' ? 6 : 4;
  const reserved = getReservedStartingKeys(map);
  const islandKeys = new Set(
    islands.flatMap((island) => (island.cells?.length ? island.cells : [{ row: island.row, col: island.col }]))
      .map((cell) => `${cell.row},${cell.col}`),
  );
  const candidates: Array<{ row: number; col: number }> = [];

  for (let row = 0; row < map.gridSize; row += 1) {
    for (let col = 0; col < map.gridSize; col += 1) {
      const key = `${row},${col}`;
      if (reserved.has(key) || islandKeys.has(key)) {
        continue;
      }
      candidates.push({ row, col });
    }
  }

  return shuffleInPlace(candidates, random).slice(0, icebergCount);
}

function isArcticHillIslandState(state: GameState, island: Island | null | undefined): boolean {
  if (!island) {
    return false;
  }

  const cells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];

  if (state.objectiveMode === 'king_of_hill' && state.hill) {
    return cells.some((cell) => cell.row === state.hill?.row && cell.col === state.hill?.col);
  }

  return false;
}

export function createInitialGameState(settings?: Partial<GameSetupSettings>): GameState {
  const normalizedSettings = normalizeGameSetupSettings(settings);
  const baseResolvedMapData = resolveMapDataForSettings(mapData, settings);
  const resolvedMapData = normalizedSettings.objectiveMode === 'harbor_town'
    ? baseResolvedMapData
    : augmentMapDataForPlayerCount(baseResolvedMapData, normalizedSettings);
  const activePlayers = getConfiguredPlayers(normalizedSettings);
  const zombiePlayers =
    normalizedSettings.objectiveMode === 'zombie'
      ? getNormalizedZombiePlayers(normalizedSettings)
      : [];
  const isWaveObjective = normalizedSettings.objectiveMode === 'gauntlet' || normalizedSettings.objectiveMode === 'harbor_town';
  const gauntletFriendlyPlayers = isWaveObjective
    ? (normalizedSettings.gauntletStyle === 'coop' ? [1, 2] as PlayerNumber[] : [1] as PlayerNumber[])
    : undefined;
  const gauntletEnemyPlayers = isWaveObjective
    ? activePlayers.filter((player) => player > (normalizedSettings.gauntletStyle === 'coop' ? 2 : 1))
    : undefined;
  const playerStartingResources = getNormalizedPlayerStartingResources(normalizedSettings);
  const units: Unit[] = [];
  const grid = Array.from({ length: resolvedMapData.gridSize }, () =>
    Array.from({ length: resolvedMapData.gridSize }, () => 0),
  );

  const islandLayout = createIslandLayout(resolvedMapData, settings);
  const hillIsland =
    normalizedSettings.objectiveMode === 'king_of_hill'
      ? resolveHillIslandLayout(resolvedMapData, islandLayout)
      : null;
  if (normalizedSettings.boardLayoutMode === 'arctic' && hillIsland) {
    hillIsland.isFrozen = false;
  }
  const islands: Island[] = islandLayout.map((island) => {
    const cells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];
    cells.forEach((cell) => {
      grid[cell.row][cell.col] = 1;
    });

    return {
      row: island.row,
      col: island.col,
      value: island.value,
      owner: null,
      hasDock: false,
      hasTower: false,
      storedResources: 0,
      territoryId: island.territoryId,
      territoryName: island.territoryName,
      territoryAbbr: island.territoryAbbr,
      continent: island.continent,
      cells: cells.map((cell) => ({ ...cell })),
      isFrozen: island.isFrozen === true,
      isRocky: island.isRocky === true,
      isFortified: island.isFortified === true,
      isHarborTown: island.isHarborTown === true,
    };
  });

  const state: GameState = {
    turn: 1,
    activePlayer: normalizedSettings.firstPlayer ?? 1,
    firstPlayer: normalizedSettings.firstPlayer ?? 1,
    phase: 'action',
    weatherMode: normalizedSettings.weatherMode || 'clear',
    objectiveMode: normalizedSettings.objectiveMode,
    cpuDifficulty: normalizedSettings.cpuDifficulty,
    cpuLevels: normalizedSettings.cpuLevels,
    gauntletRound: isWaveObjective ? (normalizedSettings.objectiveMode === 'harbor_town' ? 4 : 1) : undefined,
    gauntletDifficulty: normalizedSettings.gauntletDifficulty,
    gauntletStyle: normalizedSettings.gauntletStyle,
    gauntletFriendlyPlayers,
    gauntletEnemyPlayers,
    zombiePlayer: zombiePlayers[0] ?? null,
    zombiePlayers,
    players: {
      1: { bank: activePlayers.includes(1) ? (playerStartingResources[1] ?? resolvedMapData.startingResources) : 0 },
      2: { bank: activePlayers.includes(2) ? (playerStartingResources[2] ?? resolvedMapData.startingResources) : 0 },
      3: { bank: activePlayers.includes(3) ? (playerStartingResources[3] ?? resolvedMapData.startingResources) : 0 },
      4: { bank: activePlayers.includes(4) ? (playerStartingResources[4] ?? resolvedMapData.startingResources) : 0 },
    },
    units,
    islands,
    hill: hillIsland
      ? {
          row: hillIsland.row,
          col: hillIsland.col,
          pointsToWin: 5,
        }
      : null,
    hillPoints: { 1: 0, 2: 0, 3: 0, 4: 0 },
    flagPoints: { 1: 0, 2: 0, 3: 0, 4: 0 },
    piratePoints: { 1: 0, 2: 0, 3: 0, 4: 0 },
    flags: createFlagsForState(resolvedMapData, normalizedSettings, grid, islandLayout),
    harborTownCaptured: false,
    harborTownRoundTurnCounts: {},
    shipyards: resolvedMapData.shipyards
      .filter((shipyard) => normalizedSettings.objectiveMode !== 'gauntlet' || !(gauntletEnemyPlayers ?? []).includes(shipyard.player))
      .map((shipyard) => ({ ...shipyard })),
    decorativeSailboats: [],
    teamMode: normalizedSettings.localTeamMode,
    // Wave modes: the friendly fleets are one side and every wave fleet the other, solo games
    // included, as offline (createInitialLocalGameState in 06-game-state.js).
    teams: isWaveObjective
      ? Object.fromEntries(activePlayers.map((player) => [player, (gauntletFriendlyPlayers ?? []).includes(player) ? 1 : 2])) as Partial<Record<PlayerNumber, number>>
      : getTeamAssignmentsForPlayers(normalizedSettings.localTeamMode, activePlayers),
    seatModes: { ...(normalizedSettings.seatModes ?? {}) },
    setupSettings: JSON.parse(JSON.stringify(normalizedSettings)) as GameSetupSettings,
    winRules: 2,
    droppedResources: [],
    grid,
    log: [],
    winner: null,
  };

  if (zombiePlayers.length > 0) {
    state.log.push(`${zombiePlayers.map((playerNumber) => `Player ${playerNumber}`).join(' & ')} begin${zombiePlayers.length > 1 ? '' : 's'} the match as the zombie fleet.`);
  }

  const addStartingForce = (
    owner: PlayerNumber,
    entries: Array<{ type: string; row: number; col: number }>,
  ): void => {
    entries.forEach((entry) => {
      const type = entry.type as UnitType;
      const createdUnit = createUnitFromRules(state, owner, type, entry.row, entry.col, false);
      state.units.push(createdUnit);

      if (type === 'carrier') {
        for (let index = 0; index < resolvedMapData.carrierStartingPlanes; index += 1) {
          const plane = createUnitFromRules(state, owner, 'plane', entry.row, entry.col, false);
          plane.dockedOnCarrierId = createdUnit.id;
          state.units.push(plane);
        }
      }

      if (type === 'amphibious') {
        for (let index = 0; index < resolvedMapData.amphStartingHelicopters; index += 1) {
          const helicopter = createUnitFromRules(state, owner, 'helicopter', entry.row, entry.col, false);
          helicopter.dockedOnCarrierId = createdUnit.id;
          state.units.push(helicopter);
        }

        for (let index = 0; index < resolvedMapData.amphStartingMarines; index += 1) {
          const marine = createUnitFromRules(state, owner, 'marine', entry.row, entry.col, false);
          marine.transportedByUnitId = createdUnit.id;
          state.units.push(marine);
        }
      }
    });
  };

  if (normalizedSettings.objectiveMode === 'harbor_town') {
    const enemyOwner = state.gauntletEnemyPlayers?.[0] ?? 2;
    const enemyHarbors = state.islands.filter((island) => island.isFortified);
    enemyHarbors.forEach((island) => {
      island.owner = enemyOwner;
      island.hasDock = true;
      island.hasTower = true;
      island.storedResources = island.value;
    });
    normalizeStructureUnits(state);
    state.decorativeSailboats = createHarborTownSailboats(state);
  }

  const gauntletEnemies = new Set(state.gauntletEnemyPlayers ?? []);
  activePlayers.forEach((playerNumber) => {
    if (gauntletEnemies.has(playerNumber)) return;
    addStartingForce(playerNumber, resolvedMapData.startingUnits[getStartingUnitsKeyForPlayer(playerNumber)] ?? []);
  });
  if (normalizedSettings.objectiveMode === 'gauntlet') {
    spawnGauntletWave(state, 1);
  } else if (normalizedSettings.objectiveMode === 'harbor_town') {
    spawnGauntletWave(state, 1);
    spawnGauntletWave(state, 2);
    spawnGauntletWave(state, 3);
  }

  if (normalizedSettings.boardLayoutMode === 'arctic') {
    createArcticIcebergs(resolvedMapData, islands, normalizedSettings.islandDensity).forEach((iceberg, index) => {
      const createdIceberg = createUnitFromRules(state, 'neutral', 'iceberg', iceberg.row, iceberg.col, false);
      createdIceberg.id = `iceberg-${index}`;
      state.units.push(createdIceberg);
    });
  }

  applyScenarioSetup(state, normalizedSettings.scenarioSetup);
  navalExtras.assignShipNames(state);
  return state;
}

function persistRoomPlayers(roomId: string, players: RoomPlayers, state: GameState): void {
  const status = getRoomStatus(state, players);

  updateRoomPlayersStmt.run(
    players[1] ?? null,
    players[2] ?? null,
    players[3] ?? null,
    players[4] ?? null,
    status,
    state.winner,
    roomId,
  );
}

function clearTransientGameStateEffects(state: GameState): boolean {
  let changed = false;
  const clearKey = (key: keyof GameState) => {
    if (state[key] !== undefined) {
      delete state[key];
      changed = true;
    }
  };

  clearKey('pendingHitTileKeys');
  clearKey('pendingMissTileKeys');
  clearKey('pendingBattleCryTileKeys');
  clearKey('pendingFlareTileKeys');
  clearKey('pendingProjectileAnimations');

  return changed;
}

function createPersistableGameState(state: GameState): GameState {
  const persistableState = JSON.parse(JSON.stringify(state)) as GameState;
  clearTransientGameStateEffects(persistableState);
  return persistableState;
}

function ensureGameStateTeamAssignments(state: GameState): boolean {
  const activePlayers = Object.keys(state.players || {})
    .map((key) => Number(key))
    .filter((player): player is PlayerNumber => player >= 1 && player <= 4);
  const expectedTeams = getTeamAssignmentsForPlayers(state.teamMode, activePlayers);
  const existingTeams = state.teams || {};
  let changed = false;

  activePlayers.forEach((player) => {
    if (existingTeams[player] !== expectedTeams[player]) {
      changed = true;
    }
  });

  if (changed || !state.teams) {
    state.teams = expectedTeams;
    return true;
  }

  return false;
}

function persistRoomState(roomId: string, state: GameState): void {
  navalExtras.assignShipNames(state); // every newly built or spawned ship gets a name
  const players = roomPlayersMap.get(roomId) ?? {};
  const status = getRoomStatus(state, players);

  updateRoomStateStmt.run(JSON.stringify(createPersistableGameState(state)), status, state.winner, roomId);
}

function loadRoom(roomId: string): { room: RoomRecord; players: RoomPlayers } | null {
  const existingRoom = roomMap.get(roomId);
  if (existingRoom) {
    return {
      room: existingRoom,
      players: roomPlayersMap.get(roomId) ?? {},
    };
  }

  const row = selectRoomStmt.get(roomId);
  if (!row) {
    return null;
  }

  const loadedState = normalizeStructureUnits(JSON.parse(row.game_state) as GameState);
  const clearedTransientEffects = clearTransientGameStateEffects(loadedState);
  const repairedTeams = ensureGameStateTeamAssignments(loadedState);
  const loadedStateChanged = clearedTransientEffects || repairedTeams;
  if (loadedStateChanged) {
    persistRoomState(roomId, loadedState);
  }

  const room: RoomRecord = {
    state: loadedState,
    sockets: {},
    undoMoveState: null,
    undoMovePlayer: null,
  };
  const players = loadRoomPlayers(row);
  if (ensureCpuSeatsAssignedToHost(loadedState, players)) {
    persistRoomPlayers(roomId, players, loadedState);
  }

  roomMap.set(roomId, room);
  roomPlayersMap.set(roomId, players);

  return { room, players };
}

function getPlayerNumberForUser(players: RoomPlayers, userId: number): PlayerNumber | null {
  if (players[1] === userId) {
    return 1;
  }

  if (players[2] === userId) {
    return 2;
  }

  if (players[3] === userId) {
    return 3;
  }

  if (players[4] === userId) {
    return 4;
  }

  return null;
}

function emitGameError(socket: Socket, message: string): void {
  socket.emit('game_error', { message });
}

function getShipyardForPlayer(player: PlayerNumber): { row: number; col: number } | undefined {
  return mapData.shipyards.find((shipyard) => shipyard.player === player);
}

function getBuildAnchorForPlayer(
  player: PlayerNumber,
  state?: GameState,
): { row: number; col: number } | undefined {
  if (state?.objectiveMode === 'harbor_town') {
    const alliedShipyard = state.shipyards?.find((shipyard) => areOwnersAllied(state, shipyard.player, player));
    return alliedShipyard ? { row: alliedShipyard.row, col: alliedShipyard.col } : undefined;
  }

  const ownStateShipyard = state?.shipyards?.find((shipyard) => shipyard.player === player);
  if (ownStateShipyard) {
    return { row: ownStateShipyard.row, col: ownStateShipyard.col };
  }

  return getShipyardForPlayer(player);
}

function getUnitAttackRange(unit: Unit, target?: Unit, state?: GameState): number {
  const territoryRange = worldMapRules.getTerritoryAttackRange(unit, target, state);
  // Emissions control: radar on/off shifts ship gun range.
  return Math.max(territoryRange ?? 0, navalExtras.applyRadarToGunRange(getBaseUnitAttackRange(unit, target, state), unit, target));
}

function getBaseUnitAttackRange(unit: Unit, target?: Unit, state?: GameState): number {
  const rule = unitRules[unit.type];
  const rangeAura = state?.units.some(
    (candidate) =>
      candidate.owner === unit.owner &&
      candidate.hp > 0 &&
      candidate.type === 'frigate' &&
      candidate.row === unit.row &&
      candidate.col === unit.col,
  ) ? 1 : 0;

  if (unit.type === 'amphibious' && target && state) {
    const targetTerrain = state.grid[target.row]?.[target.col] === 1 ? 'island' : 'water';
    return (targetTerrain === 'island'
      ? rule?.landAttackRange ?? 0
      : rule?.waterAttackRange ?? 0) + rangeAura;
  }

  return (rule?.range ?? 0) + rangeAura;
}

function hasAdmiralAttackAura(state: GameState | undefined, unit: Unit): boolean {
  if (!state || !['carrier', 'destroyer', 'frigate', 'submarine', 'amphibious', 'battleship'].includes(unit.type)) {
    return false;
  }
  return state.units.some((candidate) =>
    candidate.owner === unit.owner &&
    candidate.row === unit.row &&
    candidate.col === unit.col &&
    candidate.admiralLoaded &&
    (candidate.type === 'carrier' || candidate.type === 'battleship'),
  );
}

function getUnitAttackDice(unit: Unit, target?: Unit, state?: GameState): number {
  const base = getBaseUnitAttackDice(unit, target, state);
  return base > 0 ? base + navalExtras.getVeteranDiceBonus(unit) : base;
}

function getBaseUnitAttackDice(unit: Unit, target?: Unit, state?: GameState): number {
  const rule = unitRules[unit.type];
  const grantsConvoyAttackBonus =
    (unit.convoyAttackBonus || hasAdmiralAttackAura(state, unit)) &&
    ['carrier', 'destroyer', 'frigate', 'submarine', 'amphibious', 'battleship'].includes(unit.type);

  if (unit.type === 'amphibious') {
    if (target && state) {
      const targetTerrain = state.grid[target.row]?.[target.col] === 1 ? 'island' : 'water';
      return targetTerrain === 'island'
        ? rule?.landAttackDice ?? 0
        : rule?.waterAttackDice ?? 0;
    }

    return Math.max(rule?.landAttackDice ?? 0, rule?.waterAttackDice ?? 0);
  }

  let attackDice = target?.isAircraft && rule?.antiAirDice ? rule.antiAirDice : rule?.attackDice ?? 0;
  if (grantsConvoyAttackBonus) {
    attackDice += 1;
  }

  return attackDice;
}

function broadcastState(
  io: SocketIOServer,
  roomId: string,
  state: GameState,
  players: RoomPlayers,
): void {
  const room = roomMap.get(roomId);
  ensureGameStateTeamAssignments(state);
  navalExtras.assignShipNames(state);
  navalExtras.trimLog(state);
  const payloadState = JSON.parse(JSON.stringify(state)) as GameState;
  io.to(roomId).emit('game_state', {
    state: payloadState,
    playerNames: getRoomPlayerNames(players, payloadState),
    undoMovePlayer: room?.undoMovePlayer ?? null,
  });
  notifyTurnChange(io, roomId, state, players);
  if (clearTransientGameStateEffects(state)) {
    persistRoomState(roomId, state);
  }
}

const lastPingAtBySocket = new Map<string, number>();
const lastActivePlayerByRoom = new Map<string, string>();
const lastPushAt = new Map<string, number>();

/**
 * Turn reminders: when a new player becomes active and that player isn't looking
 * at the game (no connected, visible socket), send them a Web Push notification.
 */
function notifyTurnChange(io: SocketIOServer, roomId: string, state: GameState, players: RoomPlayers): void {
  const active = state.activePlayer as PlayerNumber;
  const key = `${state.turn}:${active}`;
  const previous = lastActivePlayerByRoom.get(roomId);
  lastActivePlayerByRoom.set(roomId, key);
  if (!previous || previous.split(':')[1] === String(active) || state.winner) {
    return;
  }
  if (getSeatModeForPlayer(state, active) === 'cpu') {
    return;
  }
  const userId = players[active];
  if (!userId || !hasSubscriptions(userId)) {
    return;
  }
  const room = roomMap.get(roomId);
  const socketId = room?.sockets[active];
  const watching = Boolean(socketId && io.sockets.sockets.get(socketId) && socketVisibility.get(socketId) !== false);
  if (watching) {
    return;
  }
  const throttleKey = `${userId}:${roomId}`;
  if (Date.now() - (lastPushAt.get(throttleKey) || 0) < 30_000) {
    return;
  }
  lastPushAt.set(throttleKey, Date.now());
  void sendPushToUser(userId, {
    title: 'Your turn, Commander',
    body: `Room ${roomId}: your fleet is up (turn ${state.turn}).`,
    url: `?room=${encodeURIComponent(roomId)}`,
    tag: `turn-${roomId}`,
  }).catch(() => undefined);
}

function clearUndoMoveState(room: RoomRecord): void {
  room.undoMoveState = null;
  room.undoMovePlayer = null;
}

function loadRoomForAction(
  socket: Socket,
): { roomId: string; room: RoomRecord; player: PlayerNumber } | null {
  const auth = getSocketAuth(socket);
  if (!auth) {
    return null;
  }

  const roomId = socketToRoom.get(socket.id);
  if (!roomId) {
    emitGameError(socket, 'Join a room before taking actions.');
    return null;
  }

  const loaded = loadRoom(roomId);
  if (!loaded) {
    emitGameError(socket, 'Room not found.');
    return null;
  }

  const activePlayer = loaded.room.state.activePlayer;
  const activeSeatMode = getSeatModeForPlayer(loaded.room.state, activePlayer);
  if (
    activeSeatMode === 'cpu' &&
    loaded.players[activePlayer] !== loaded.players[1] &&
    loaded.players[1]
  ) {
    loaded.players[activePlayer] = loaded.players[1];
    persistRoomPlayers(roomId, loaded.players, loaded.room.state);
  }

  const canControlActiveCpu =
    activeSeatMode === 'cpu' &&
    (loaded.players[1] === auth.userId || cpuDriverSocketByRoom.get(roomId) === socket.id);

  if (loaded.players[activePlayer] !== auth.userId && !canControlActiveCpu) {
    emitGameError(socket, 'You are not an active player in this room.');
    return null;
  }

  return { roomId, room: loaded.room, player: activePlayer };
}

function findRoomBySocket(socketId: string): { roomId: string; room: RoomRecord } | null {
  const roomId = socketToRoom.get(socketId);
  if (!roomId) {
    return null;
  }

  const room = roomMap.get(roomId);
  if (!room) {
    return null;
  }

  return { roomId, room };
}

function getRoomCpuSeats(state: GameState): PlayerNumber[] {
  return getConfiguredPlayersFromState(state).filter(
    (playerNumber) => getSeatModeForPlayer(state, playerNumber) === 'cpu',
  );
}

function getConnectedRoomSocketIds(room: RoomRecord): string[] {
  const socketIds: string[] = [];
  ([1, 2, 3, 4] as PlayerNumber[]).forEach((seat) => {
    const socketId = room.sockets[seat];
    if (socketId && !socketIds.includes(socketId)) {
      socketIds.push(socketId);
    }
  });
  return socketIds;
}

/**
 * CPU seats are simulated in a player's browser. The host (player 1) drives them by
 * default, but if the host disconnects or backgrounds the tab (browsers throttle or
 * freeze hidden tabs), another connected, visible player takes over so co-op games
 * never stall on a CPU turn. The current driver is kept while it stays connected and
 * visible, to avoid flapping between clients.
 */
function chooseCpuDriverSocket(roomId: string, room: RoomRecord): string | null {
  const connected = getConnectedRoomSocketIds(room);
  if (connected.length === 0) {
    return null;
  }

  const isVisible = (socketId: string) => socketVisibility.get(socketId) !== false;
  const current = cpuDriverSocketByRoom.get(roomId);
  if (current && connected.includes(current) && isVisible(current)) {
    return current;
  }

  const hostSocketId = room.sockets[1];
  if (hostSocketId && isVisible(hostSocketId)) {
    return hostSocketId;
  }

  const visibleSocketId = connected.find(isVisible);
  if (visibleSocketId) {
    return visibleSocketId;
  }

  if (current && connected.includes(current)) {
    return current;
  }

  return hostSocketId ?? connected[0];
}

function syncCpuDriver(io: SocketIOServer, roomId: string, room: RoomRecord): void {
  const cpuSeats = getRoomCpuSeats(room.state);
  const driverSocketId = cpuSeats.length > 0 ? chooseCpuDriverSocket(roomId, room) : null;
  if (driverSocketId) {
    cpuDriverSocketByRoom.set(roomId, driverSocketId);
  } else {
    cpuDriverSocketByRoom.delete(roomId);
  }

  getConnectedRoomSocketIds(room).forEach((socketId) => {
    io.to(socketId).emit('cpu_driver', {
      cpuPlayerNumbers: socketId === driverSocketId ? cpuSeats : [],
    });
  });
}

function emitRoomReady(io: SocketIOServer, roomId: string, room: RoomRecord): void {
  const players = roomPlayersMap.get(roomId) ?? {};
  const playerNames = getRoomPlayerNames(players, room.state);
  const emittedSockets = new Set<string>();

  getConfiguredPlayersFromState(room.state).forEach((playerNumber) => {
    const socketId = room.sockets[playerNumber];
    if (!socketId || emittedSockets.has(socketId)) {
      return;
    }

    const userId = players[playerNumber];
    if (!userId) {
      return;
    }

    emittedSockets.add(socketId);
    io.to(socketId).emit('room_ready', {
      playerNumbers: getHumanControlledSeatsForUser(room.state, players, userId),
      cpuPlayerNumbers: getCpuControlledSeatsForUser(room.state, players, userId),
      roomId,
      playerNames,
      seatModes: room.state.seatModes ?? {},
      cpuDifficulty: room.state.cpuDifficulty ?? 'medium',
    });
  });
}

/** Tests only: the live record for a room, to set up a position. */
export function getRoomRecordForTests(roomId: string): RoomRecord | undefined {
  return roomMap.get(roomId);
}

export function attachRoomManager(io: SocketIOServer): void {
  io.on('connection', (socket) => {
    socket.on('join_room', (payload: { roomId?: string; settings?: Partial<GameSetupSettings> }) => {
      const auth = getSocketAuth(socket);
      if (!auth) {
        return;
      }

      const requestedRoomId = normalizeRoomName(payload.roomId);
      let roomId: string;
      try {
        roomId = requestedRoomId && requestedRoomId.length > 0 ? requestedRoomId : generateRoomId();
      } catch (error) {
        emitGameError(socket, error instanceof Error ? error.message : 'Unable to create room.');
        return;
      }

      const roomStatus = selectRoomStatusStmt.get(roomId);
      const loaded =
        roomStatus && roomStatus.status !== 'finished'
          ? loadRoom(roomId)
          : null;

      if (requestedRoomId && requestedRoomId.length > 0 && !loaded) {
        emitGameError(socket, roomStatus?.status === 'finished' ? 'That room name is no longer active.' : 'Room not found.');
        return;
      }

      if (!loaded) {
        let state: GameState;
        try {
          state = createInitialGameState(payload.settings);
        } catch (error) {
          emitGameError(
            socket,
            error instanceof Error ? error.message : 'Unable to create game with those board settings.',
          );
          return;
        }

        const room: RoomRecord = {
          state,
          sockets: {},
          undoMoveState: null,
          undoMovePlayer: null,
        };
        const players: RoomPlayers = {};
        getConfiguredPlayersFromState(state).forEach((playerNumber) => {
          const seatMode = getSeatModeForPlayer(state, playerNumber);
          if (seatMode === 'host' || seatMode === 'cpu') {
            players[playerNumber] = auth.userId;
          }
          if (seatMode === 'host') {
            room.sockets[playerNumber] = socket.id;
          }
        });
        const initialStatus = getRoomStatus(state, players);

        if (roomStatus?.status === 'finished') {
          resetFinishedRoomStmt.run(
            players[1] ?? null,
            players[2] ?? null,
            players[3] ?? null,
            players[4] ?? null,
            JSON.stringify(state),
            initialStatus,
            null,
            roomId,
          );
        } else {
          insertRoomStmt.run(
            roomId,
            players[1] ?? null,
            players[2] ?? null,
            players[3] ?? null,
            players[4] ?? null,
            JSON.stringify(state),
            initialStatus,
            null,
          );
        }
        roomMap.set(roomId, room);
        roomPlayersMap.set(roomId, players);
        socketToRoom.set(socket.id, roomId);
        socket.join(roomId);
        emitRoomReady(io, roomId, room);
        syncCpuDriver(io, roomId, room);
        if (initialStatus === 'active') {
          broadcastState(io, roomId, room.state, players);
        } else {
          socket.emit('game_state', {
            state: room.state,
            playerNames: getRoomPlayerNames(players, room.state),
            undoMovePlayer: room.undoMovePlayer ?? null,
          });
        }
        return;
      }

      const { room, players } = loaded;
      const configuredPlayers = getConfiguredPlayersFromState(room.state);
      let assignedHumanSeats = getHumanControlledSeatsForUser(room.state, players, auth.userId);

      if (assignedHumanSeats.length === 0) {
        const openSeat = configuredPlayers.find(
          (seat) => getSeatModeForPlayer(room.state, seat) === 'online' && !players[seat],
        );
        if (openSeat) {
          players[openSeat] = auth.userId;
          assignedHumanSeats = [openSeat];
        }
      }

      if (assignedHumanSeats.length === 0) {
        emitGameError(socket, 'Room is full');
        return;
      }

      assignedHumanSeats.forEach((playerNumber) => {
        room.sockets[playerNumber] = socket.id;
      });
      roomPlayersMap.set(roomId, players);
      persistRoomPlayers(roomId, players, room.state);
      socketToRoom.set(socket.id, roomId);
      socket.join(roomId);

      emitRoomReady(io, roomId, room);
      syncCpuDriver(io, roomId, room);

      if (
        configuredPlayers.every((seat) =>
          getSeatModeForPlayer(room.state, seat) === 'cpu' || Boolean(room.sockets[seat]),
        )
      ) {
        broadcastState(io, roomId, room.state, players);
      } else {
        socket.emit('game_state', {
          state: room.state,
          playerNames: getRoomPlayerNames(players, room.state),
          undoMovePlayer: room.undoMovePlayer ?? null,
        });
      }
    });

    socket.on('move_unit', (payload: { unitId?: string; unitIds?: string[]; toRow?: number; toCol?: number; keepUndo?: boolean }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      const requestedIds = Array.isArray(payload.unitIds) && payload.unitIds.length > 0
        ? payload.unitIds
        : typeof payload.unitId === 'string'
          ? [payload.unitId]
          : [];

      if (requestedIds.length === 0) {
        emitGameError(socket, 'Unit not found.');
        return;
      }

      const movingUnits = requestedIds
        .map((unitId) => room.state.units.find((candidate) => candidate.id === unitId))
        .filter((unit): unit is Unit => Boolean(unit));

      if (movingUnits.length !== requestedIds.length) {
        emitGameError(socket, 'One or more units were not found.');
        return;
      }

      const movingSurfaceCount = movingUnits.filter((unit) => !unit.isAircraft).length;
      // World map: an army of troops marching onto land has no stacking limit (as offline).
      const troopsMarchingOnLand = typeof payload.toRow === 'number' && typeof payload.toCol === 'number'
        && worldMapRules.troopsIgnoreStackLimit(movingUnits, payload.toRow, payload.toCol, room.state);
      if (movingSurfaceCount > config.maxUnitsPerTile && !troopsMarchingOnLand) {
        emitGameError(
          socket,
          `Convoys can include at most ${config.maxUnitsPerTile} ships or infantry. Aircraft do not count toward this limit.`,
        );
        return;
      }

      if (
        room.state.phase !== 'action' &&
        !(room.state.phase === 'build' && movingUnits.every((unit) => isBuildPhaseMarineRaiderAction(unit)))
      ) {
        emitGameError(socket, 'Movement is only available during the action phase.');
        return;
      }

      if (!movingUnits.every((unit) => unit.owner === player)) {
        emitGameError(socket, 'You can only move your own units.');
        return;
      }

      // A world-map army marching onto land moves as one, its flag carrier with it (as offline; the flag goes along).
      if (
        movingUnits.length > 1 &&
        !troopsMarchingOnLand &&
        movingUnits.some((unit) => unit.carryingFlagOwner || (unit.carryingSealTeamId && unit.type !== 'swcc'))
      ) {
        emitGameError(socket, 'Units carrying a flag or SEAL Team must move alone.');
        return;
      }

      if (!movingUnits.every((unit) => (unit.isAircraft ? !unit.hasActed : !unit.movedThisTurn))) {
        emitGameError(socket, 'One or more units have already moved this turn.');
        return;
      }

      const originRow = movingUnits[0].row;
      const originCol = movingUnits[0].col;
      if (!movingUnits.every((unit) => unit.row === originRow && unit.col === originCol)) {
        emitGameError(socket, 'Convoy units must start on the same tile.');
        return;
      }

      if (typeof payload.toRow !== 'number' || typeof payload.toCol !== 'number') {
        emitGameError(socket, 'Move destination is invalid.');
        return;
      }

      const validMoves = getValidMoves(movingUnits.length === 1 ? movingUnits[0] : movingUnits, room.state);
      const isValidDestination = validMoves.some(
        ([row, col]) => row === payload.toRow && col === payload.toCol,
      );

      if (!isValidDestination) {
        emitGameError(socket, 'Destination is not a valid move.');
        return;
      }

      // A batch of moves (landing a whole army) undoes as one: later moves keep the first snapshot.
      // A computer's moves (sent by the host's device) can't be taken back, as offline.
      if (getSeatModeForPlayer(room.state, player) === 'cpu') {
        clearUndoMoveState(room);
      } else if (!(payload.keepUndo && room.undoMoveState && room.undoMovePlayer === player)) {
        room.undoMoveState = cloneGameState(room.state);
        room.undoMovePlayer = player;
      }
      const nextState = applyMove(
        movingUnits.length === 1 ? movingUnits[0] : movingUnits,
        payload.toRow,
        payload.toCol,
        room.state,
      );
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('attack', (payload: { attackerIds?: string[]; targetId?: string; attackMode?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      const attackerIds = Array.isArray(payload.attackerIds) ? payload.attackerIds : [];
      const target = room.state.units.find((candidate) => candidate.id === payload.targetId);

      if (attackerIds.length === 0 || !target) {
        emitGameError(socket, 'Attack payload is invalid.');
        return;
      }

      if (target.owner === player) {
        emitGameError(socket, 'You can only attack enemy units.');
        return;
      }

      const attackers = attackerIds
        .map((attackerId) => room.state.units.find((candidate) => candidate.id === attackerId))
        .filter((unit): unit is Unit => Boolean(unit));

      if (attackers.length !== attackerIds.length) {
        emitGameError(socket, 'One or more attackers were not found.');
        return;
      }

      if (
        room.state.phase !== 'action' &&
        !(room.state.phase === 'build' && attackers.every((unit) => isBuildPhaseMarineRaiderAction(unit)))
      ) {
        emitGameError(socket, 'Attacks are only available during the action phase.');
        return;
      }

      const [origin] = attackers;
      // World map troop battles are army against army (Risk): as offline, the lead troop needs
      // only to be yours; the battle checks the armies itself (one stays home, enemies to fight).
      // The per-unit checks below wrongly refused a battle whose lead had shot at a ship this
      // turn, or whose tapped defender was a SEAL more than a square away.
      if (attackerIds.length === 1 && origin.owner === player && worldMapRules.isRiskBattle(origin, target, room.state)) {
        if (!worldMapRules.canRiskAttack(room.state, origin, target, areOwnersAllied)) {
          emitGameError(socket, 'You need at least two troops in a territory to attack from it (one stays).');
          return;
        }
        clearUndoMoveState(room);
        const riskState = resolveAttack(attackerIds, target.id, room.state, payload.attackMode);
        persistRoomState(roomId, riskState);
        room.state = riskState;
        broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
        return;
      }
      const sameTile = attackers.every((unit) => unit.row === origin.row && unit.col === origin.col);
      const allValidAttackers = attackers.every((unit) => {
        const distance = Math.abs(unit.row - target.row) + Math.abs(unit.col - target.col);

        return (
          unit.owner === player &&
          // Aircraft get two actions; canUnitInitiateManualAttack enforces the limit.
          canUnitInitiateManualAttack(unit) &&
          canAttackTarget(unit, target, room.state) &&
          getUnitAttackDice(unit, target, room.state) > 0 &&
          distance <= getUnitAttackRange(unit, target, room.state)
        );
      });

      if (!sameTile || !allValidAttackers) {
        emitGameError(socket, 'Attackers must belong to you, be ready to act, and be in range.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = resolveAttack(attackerIds, target.id, room.state, payload.attackMode);
      navalExtras.creditCombat(room.state, nextState, { actorIds: attackerIds, defenderId: target.id });
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('auto_attack', (payload?: { targetedUnitIds?: string[] }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      if (
        room.state.activePlayer !== player ||
        room.state.phase !== 'action' ||
        room.state.seatModes?.[player] === 'cpu'
      ) {
        emitGameError(socket, 'Auto Attack is only available to the active human player during the action phase.');
        return;
      }

      const targetedUnitIds = Array.isArray(payload?.targetedUnitIds)
        ? payload.targetedUnitIds.filter((unitId): unitId is string => typeof unitId === 'string').slice(0, 100)
        : [];
      clearUndoMoveState(room);
      const nextState = resolveAutoAttack(room.state, player, targetedUnitIds);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    // Team pings: a marker on a tile, relayed only to allied seats. Works on any turn.
    socket.on('team_ping', (payload: { kind?: string; row?: number; col?: number; unitId?: string }) => {
      const auth = getSocketAuth(socket);
      const roomId = socketToRoom.get(socket.id);
      const room = roomId ? roomMap.get(roomId) : undefined;
      if (!auth || !roomId || !room) return;
      if (!['attack', 'defend', 'danger', 'moving'].includes(String(payload?.kind))) return;
      const row = Number(payload?.row);
      const col = Number(payload?.col);
      if (!Number.isInteger(row) || !Number.isInteger(col) || !room.state.grid[row] || room.state.grid[row][col] === undefined) return;
      const now = Date.now();
      if (now - (lastPingAtBySocket.get(socket.id) || 0) < 600) return;
      lastPingAtBySocket.set(socket.id, now);
      // A ping on a unit follows that unit as it moves.
      const unitId = typeof payload?.unitId === 'string' && room.state.units.some((unit) => unit.id === payload.unitId)
        ? payload.unitId
        : undefined;
      const seats = ([1, 2, 3, 4] as PlayerNumber[]);
      const sender = seats.find((seat) => room.sockets[seat] === socket.id);
      if (!sender) return;
      seats.forEach((seat) => {
        const targetSocket = room.sockets[seat];
        if (seat === sender || !targetSocket || targetSocket === socket.id) return;
        if (!areOwnersAllied(room.state, sender, seat)) return;
        io.to(targetSocket).emit('team_ping', { kind: payload.kind, row, col, unitId, player: sender });
      });
    });

    socket.on('ram_ship', (payload: { rammerId?: string; targetId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) return;
      const { roomId, room, player } = loaded;
      if (room.state.phase !== 'action') {
        emitGameError(socket, 'Ramming is only possible during the action phase.');
        return;
      }
      const rammer = room.state.units.find((unit) => unit.id === payload?.rammerId);
      if (!rammer || rammer.owner !== player || !payload?.targetId) {
        emitGameError(socket, 'That ram is not available.');
        return;
      }
      const result = ramShip(rammer.id, payload.targetId, room.state);
      if (result.error) {
        emitGameError(socket, result.error);
        return;
      }
      clearUndoMoveState(room);
      persistRoomState(roomId, result.state);
      room.state = result.state;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('board_ship', (payload: { marineId?: string; targetId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) return;
      const { roomId, room, player } = loaded;
      if (room.state.phase !== 'action') {
        emitGameError(socket, 'Boarding is only possible during the action phase.');
        return;
      }
      const marine = room.state.units.find((unit) => unit.id === payload?.marineId);
      if (!marine || marine.owner !== player || !payload?.targetId) {
        emitGameError(socket, 'That boarding is not available.');
        return;
      }
      const result = boardShip(marine.id, payload.targetId, room.state);
      if (result.error) {
        emitGameError(socket, result.error);
        return;
      }
      clearUndoMoveState(room);
      persistRoomState(roomId, result.state);
      room.state = result.state;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('fire_torpedo', (payload: { attackerId?: string; targetId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, 'Torpedoes can only be fired during the action phase.');
        return;
      }

      if (!payload.attackerId || !payload.targetId) {
        emitGameError(socket, 'Torpedo target is invalid.');
        return;
      }

      const attacker = room.state.units.find((unit) => unit.id === payload.attackerId);
      const target = room.state.units.find((unit) => unit.id === payload.targetId);
      if (!attacker || !target || attacker.owner !== player) {
        emitGameError(socket, 'That torpedo shot is not available.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = fireTorpedo(payload.attackerId, payload.targetId, room.state);
      navalExtras.creditCombat(room.state, nextState, { actorIds: [payload.attackerId], defenderId: null });
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('fire_tomahawk', (payload: { attackerId?: string; targetId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, 'Tomahawks can only be fired during the action phase.');
        return;
      }

      if (!payload.attackerId || !payload.targetId) {
        emitGameError(socket, 'Tomahawk target is invalid.');
        return;
      }

      const attacker = room.state.units.find((unit) => unit.id === payload.attackerId);
      const target = room.state.units.find((unit) => unit.id === payload.targetId);
      if (!attacker || !target || attacker.owner !== player) {
        emitGameError(socket, 'That Tomahawk shot is not available.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = fireTomahawk(payload.attackerId, payload.targetId, room.state);
      navalExtras.creditCombat(room.state, nextState, { actorIds: [payload.attackerId], defenderId: null });
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('place_mine', (payload: { attackerId?: string; row?: number; col?: number }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, 'Mines can only be placed during the action phase.');
        return;
      }

      if (!payload.attackerId || typeof payload.row !== 'number' || typeof payload.col !== 'number') {
        emitGameError(socket, 'Mine placement target is invalid.');
        return;
      }

      const attacker = room.state.units.find((unit) => unit.id === payload.attackerId);
      if (!attacker || attacker.owner !== player) {
        emitGameError(socket, 'That mine placement is not available.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = placeMine(payload.attackerId, payload.row, payload.col, room.state);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('fortify', (payload: { unitIds?: string[]; row?: number; col?: number }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }
      const { roomId, room, player } = loaded;
      if (room.state.activePlayer !== player || room.state.winner || room.state.phase !== 'build') {
        emitGameError(socket, 'Troops regroup at the end of your turn (build phase).');
        return;
      }
      if (!Array.isArray(payload?.unitIds) || typeof payload.row !== 'number' || typeof payload.col !== 'number') {
        emitGameError(socket, 'Regroup is invalid.');
        return;
      }
      const result = fortifyTroops(room.state, player, payload.unitIds, payload.row, payload.col);
      if (result.error) {
        emitGameError(socket, result.error);
        return;
      }
      // Regroups can be taken back like a move (not a computer's, as offline).
      if (getSeatModeForPlayer(room.state, player) === 'cpu') {
        clearUndoMoveState(room);
      } else {
        room.undoMoveState = cloneGameState(room.state);
        room.undoMovePlayer = player;
      }
      persistRoomState(roomId, result.state);
      room.state = result.state;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('place_reinforcement', (payload: { row?: number; col?: number; count?: number }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      if (room.state.activePlayer !== player || room.state.winner) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }
      if (typeof payload?.row !== 'number' || typeof payload?.col !== 'number') {
        emitGameError(socket, 'Reinforcement square is invalid.');
        return;
      }

      const result = placeReinforcement(room.state, player, payload.row, payload.col, typeof payload.count === 'number' ? payload.count : 1);
      if (result.error) {
        emitGameError(socket, result.error);
        return;
      }
      // Placements can be taken back like a move (not a computer's, as offline).
      if (getSeatModeForPlayer(room.state, player) === 'cpu') {
        clearUndoMoveState(room);
      } else {
        room.undoMoveState = cloneGameState(room.state);
        room.undoMovePlayer = player;
      }
      persistRoomState(roomId, result.state);
      room.state = result.state;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('build_unit', (payload: { unitType?: string; atRow?: number; atCol?: number }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);
      const unitType = payload.unitType as UnitType | undefined;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Units can only be built during the build phase.');
        return;
      }

      // Only what the build menu offers: not pirates, icebergs, mines, island structures or the flag bridge.
      if (!shipyard || !unitType || !unitRules[unitType] || ['pirate', 'iceberg', 'mine', 'tower', 'dock', 'flag_bridge'].includes(unitType)) {
        emitGameError(socket, 'Unable to build that unit.');
        return;
      }

      if (typeof payload.atRow !== 'number' || typeof payload.atCol !== 'number') {
        emitGameError(socket, 'Build location is invalid.');
        return;
      }

      const worldMarineDrop =
        unitType === 'marine' &&
        (payload.atRow !== shipyard.row || payload.atCol !== shipyard.col) &&
        isWorldMarineDropTile(room.state, player, payload.atRow, payload.atCol);
      if (
        unitType !== 'marine_raider' &&
        !worldMarineDrop &&
        (payload.atRow !== shipyard.row || payload.atCol !== shipyard.col)
      ) {
        emitGameError(socket, 'Units can only be built at your shipyard.');
        return;
      }

      if (room.state.players[player]!.bank < unitRules[unitType].cost) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }

      if (
        isShipyardShipCapacityUnitType(unitType) &&
        countFriendlyShipsAtShipyard(room.state, player, shipyard.row, shipyard.col) + getShipyardShipBuildCount(unitType) > 3
      ) {
        emitGameError(socket, 'Your shipyard is at ship capacity.');
        return;
      }

      if (
        unitType === 'marine_raider' &&
        !isValidMarineRaiderDeployment(room.state, player, payload.atRow, payload.atCol)
      ) {
        emitGameError(socket, 'That is not a valid Raider drop tile.');
        return;
      }

      const nextState = cloneGameState(room.state);
      nextState.players[player]!.bank -= unitRules[unitType].cost;
      const createdUnits: Unit[] = [];
      const buildCount = getShipyardShipBuildCount(unitType);
      for (let index = 0; index < buildCount; index += 1) {
        const createdUnit = createUnitFromRules(
          nextState,
          player,
          unitType,
          unitType === 'marine_raider' || worldMarineDrop ? payload.atRow : shipyard.row,
          unitType === 'marine_raider' || worldMarineDrop ? payload.atCol : shipyard.col,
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
      const loadout: Array<[UnitType, 'dock' | 'carry']> =
        unitType === 'carrier' ? [['plane', 'dock'], ['plane', 'dock'], ['plane', 'dock']]
          : unitType === 'amphibious' ? [['helicopter', 'dock'], ['marine', 'carry'], ['marine', 'carry'], ['marine', 'carry']]
            : [];
      const host = createdUnits[0];
      if (host) {
        loadout.forEach(([type, how]) => {
          const passenger = createUnitFromRules(nextState, player, type, host.row, host.col, true);
          if (how === 'dock') passenger.dockedOnCarrierId = host.id;
          else passenger.transportedByUnitId = host.id;
          nextState.units.push(passenger);
        });
      }
      nextState.log.push(
        unitType === 'marine_raider'
          ? `${getPlayerLabel(player)} deployed Marine Raiders at (${payload.atRow}, ${payload.atCol}).`
          : worldMarineDrop
            ? `${getPlayerLabel(player)} raised a Marine Squad at (${payload.atRow}, ${payload.atCol}).`
          : unitType === 'swcc'
            ? `${getPlayerLabel(player)} launched 3 SWCC Crew boats from shipyard (${shipyard.row}, ${shipyard.col}).`
          : `${getPlayerLabel(player)} built ${unitType} at shipyard (${shipyard.row}, ${shipyard.col}).`,
      );
      autoLoadLooseSealsForPlayer(nextState, player);
      autoLoadLooseMarinesForPlayer(nextState, player);
      if (unitType === 'marine_raider') {
        // World map: Raiders dropped into a territory with no enemies claim it.
        captureWithDroppedTroops(nextState, createdUnits);
      } else if (worldMarineDrop) {
        consolidateWorldTroops(nextState);
      }
      clearUndoMoveState(room);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on(
      'build_structure',
      (payload: { structureType?: 'dock' | 'tower'; islandRow?: number; islandCol?: number }) => {
        const loaded = loadRoomForAction(socket);
        if (!loaded) {
          return;
        }

        const { roomId, room, player } = loaded;

        if (room.state.activePlayer !== player) {
          emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
          return;
        }

        if (room.state.phase !== 'build') {
          emitGameError(socket, 'Structures can only be built during the build phase.');
          return;
        }

        if (
          typeof payload.islandRow !== 'number' ||
          typeof payload.islandCol !== 'number' ||
          (payload.structureType !== 'dock' && payload.structureType !== 'tower')
        ) {
          emitGameError(socket, 'Structure payload is invalid.');
          return;
        }

        const island = getIslandAtCell(room.state, payload.islandRow, payload.islandCol);

        if (!island || island.owner !== player) {
          emitGameError(socket, 'You can only build on islands you own.');
          return;
        }

        if (island.isFrozen && !isArcticHillIslandState(room.state, island)) {
          emitGameError(socket, 'Frozen arctic fields cannot hold docks or towers.');
          return;
        }

        if (island.isRocky) {
          emitGameError(socket, 'Rocky harbor approaches cannot hold docks or towers.');
          return;
        }

        if (island.isHarborTown) {
          emitGameError(socket, 'Harbor Town tiles cannot hold harbors or towers.');
          return;
        }

        if (payload.structureType === 'dock' && island.hasDock) {
          emitGameError(socket, 'That island already has a dock.');
          return;
        }

        if (payload.structureType === 'tower' && island.hasTower) {
          emitGameError(socket, 'That island already has a tower.');
          return;
        }

        // An island Marines took by landing: they must still be on it to build there (as offline).
        if (navalExtras.islandNeedsMarinesToBuild(room.state, island, player)) {
          emitGameError(socket, 'Your Marines must be on that island to build there.');
          return;
        }

        const cost = payload.structureType === 'dock' ? 2 : 3;
        if (room.state.players[player]!.bank < cost) {
          emitGameError(socket, 'Not enough resources.');
          return;
        }

        const nextState = cloneGameState(room.state);
        const nextIsland = getIslandAtCell(nextState, payload.islandRow, payload.islandCol);

        if (!nextIsland) {
          emitGameError(socket, 'Island not found.');
          return;
        }

        nextState.players[player]!.bank -= cost;

        if (payload.structureType === 'dock') {
          nextIsland.hasDock = true;
          nextIsland.heldByMarines = undefined;
          nextState.units.push(
            createUnitFromRules(
              nextState,
              player,
              'dock',
              nextIsland.row,
              nextIsland.col,
              true,
            ),
          );
        } else {
          nextIsland.hasTower = true;
          nextState.units.push(
            createUnitFromRules(
              nextState,
              player,
              'tower',
              nextIsland.row,
              nextIsland.col,
              true,
            ),
          );
        }

        nextState.log.push(
          `${getPlayerLabel(player)} built ${payload.structureType} on island (${nextIsland.row}, ${nextIsland.col}).`,
        );
        clearUndoMoveState(room);

        persistRoomState(roomId, nextState);
        room.state = nextState;
        broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
      },
    );

    socket.on('repair_carrier', () => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      try {
        clearUndoMoveState(room);
        const nextState = repairCarrierAtShipyard(room.state, player);
        persistRoomState(roomId, nextState);
        room.state = nextState;
        broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
      } catch (error) {
        emitGameError(socket, error instanceof Error ? error.message : 'Carrier repair failed.');
      }
    });

    socket.on('load_seal_team', (payload: { transportId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, 'SEAL Teams can only be loaded during the action phase.');
        return;
      }

      if (!payload.transportId) {
        emitGameError(socket, 'SEAL transport is invalid.');
        return;
      }

      const transport = room.state.units.find((unit) => unit.id === payload.transportId);
      if (!transport || transport.owner !== player) {
        emitGameError(socket, 'That transport is not available.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = loadSealTeam(room.state, payload.transportId);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('set_ship_radar', (payload: { unitId?: string; on?: boolean }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }
      const { roomId, room, player } = loaded;
      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }
      if (room.state.phase !== 'action') {
        emitGameError(socket, 'Radar can only be switched during the action phase.');
        return;
      }
      const ship = room.state.units.find((unit) => unit.id === payload.unitId);
      if (!ship || ship.owner !== player) {
        emitGameError(socket, 'That ship is not available.');
        return;
      }
      if (typeof payload.on !== 'boolean') {
        emitGameError(socket, 'Choose radar on or off.');
        return;
      }
      const result = setShipRadar(room.state, ship.id, payload.on);
      if (result.error) {
        emitGameError(socket, result.error);
        return;
      }
      clearUndoMoveState(room);
      persistRoomState(roomId, result.state);
      room.state = result.state;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('toggle_submarine_submerged', (payload: { unitId?: string; submerged?: boolean }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, `${getPlayerLabel(player)} can only submerge or resurface during the action phase.`);
        return;
      }

      const submarine = room.state.units.find((unit) => unit.id === payload.unitId);
      if (!submarine || submarine.owner !== player || submarine.type !== 'submarine') {
        emitGameError(socket, 'That submarine is not available.');
        return;
      }

      if (submarine.attackedThisTurn) {
        emitGameError(socket, 'That submarine already used its attack action this turn.');
        return;
      }

      if (typeof payload.submerged !== 'boolean') {
        emitGameError(socket, 'Choose whether the submarine is submerging or resurfacing.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = setSubmarineSubmerged(room.state, submarine.id, payload.submerged);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('set_helicopter_landed', (payload: { unitId?: string; landed?: boolean }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, `${getPlayerLabel(player)} can only land or launch helicopters during the action phase.`);
        return;
      }

      const helicopter = room.state.units.find((unit) => unit.id === payload.unitId);
      if (!helicopter || helicopter.owner !== player || helicopter.type !== 'helicopter') {
        emitGameError(socket, 'That helicopter is not available.');
        return;
      }

      if (typeof payload.landed !== 'boolean') {
        emitGameError(socket, 'Choose whether the helicopter is landing or taking off.');
        return;
      }

      const nextState = setHelicopterLanded(room.state, helicopter.id, payload.landed);
      const nextHelicopter = nextState.units.find((unit) => unit.id === helicopter.id);
      if (Boolean(nextHelicopter?.dockedOnCarrierId) === Boolean(helicopter.dockedOnCarrierId)) {
        emitGameError(
          socket,
          payload.landed
            ? 'There is no compatible friendly ship with room for that helicopter here.'
            : 'That helicopter cannot take off right now.',
        );
        return;
      }

      clearUndoMoveState(room);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('buy_torpedo', (payload: { unitId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Torpedoes can only be bought during the build phase.');
        return;
      }

      if (!shipyard || !payload.unitId) {
        emitGameError(socket, 'No ship is ready for that torpedo.');
        return;
      }

      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      if (
        !unit ||
        unit.owner !== player ||
        unit.torpedoLoaded ||
        (unit.type !== 'destroyer' && unit.type !== 'submarine' && unit.type !== 'frigate' && unit.type !== 'battleship') ||
        unit.row !== shipyard.row ||
        unit.col !== shipyard.col
      ) {
        emitGameError(socket, 'No destroyer, frigate, submarine, or battleship at your shipyard can take that torpedo.');
        return;
      }

      if (room.state.players[player]!.bank < 2) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }

      const nextState = cloneGameState(room.state);
      const nextUnit = nextState.units.find((candidate) => candidate.id === payload.unitId);
      if (!nextUnit) {
        emitGameError(socket, 'That ship is no longer available.');
        return;
      }

      nextState.players[player]!.bank -= 2;
      nextUnit.torpedoLoaded = true;
      nextState.log.push(`${getPlayerLabel(player)} loaded a torpedo onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`);
      clearUndoMoveState(room);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('fire_special', (payload: { actorId?: string; targetId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }
      const { roomId, room, player } = loaded;
      if (room.state.activePlayer !== player || room.state.phase !== 'action') {
        emitGameError(socket, 'Special weapons fire during your action phase.');
        return;
      }
      if (!payload.actorId || !payload.targetId) {
        emitGameError(socket, 'Special weapon target is invalid.');
        return;
      }
      const result = fireSpecialWeapon(room.state, player, payload.actorId, payload.targetId);
      if (result.error) {
        emitGameError(socket, result.error);
        return;
      }
      clearUndoMoveState(room);
      persistRoomState(roomId, result.state);
      room.state = result.state;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('buy_special', (payload: { unitId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }
      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);
      if (room.state.activePlayer !== player || room.state.phase !== 'build' || !shipyard || !payload.unitId) {
        emitGameError(socket, 'Special weapons reload at your shipyard during the build phase.');
        return;
      }
      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      const weapon = navalExtras.getSpecialWeapon(unit);
      if (!unit || !weapon || unit.owner !== player || unit.row !== shipyard.row || unit.col !== shipyard.col || (unit.specialCharges || 0) >= weapon.charges) {
        emitGameError(socket, 'Nothing at your shipyard needs that reload.');
        return;
      }
      if (room.state.players[player]!.bank < weapon.reloadCost) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }
      const nextState = cloneGameState(room.state);
      const nextUnit = nextState.units.find((candidate) => candidate.id === payload.unitId)!;
      nextState.players[player]!.bank -= weapon.reloadCost;
      nextUnit.specialCharges = weapon.charges;
      nextState.log.push(`${getPlayerLabel(player)} reloaded the ${weapon.label} on ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`);
      clearUndoMoveState(room);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('buy_tomahawk', (payload: { unitId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Tomahawks can only be bought during the build phase.');
        return;
      }

      if (!shipyard || !payload.unitId) {
        emitGameError(socket, 'No ship is ready for that Tomahawk.');
        return;
      }

      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      const maxTomahawkCharges = unit?.type === 'battleship' ? 2 : 1;
      if (
        !unit ||
        unit.owner !== player ||
        (unit.tomahawkCharges || 0) >= maxTomahawkCharges ||
        (unit.type !== 'destroyer' && unit.type !== 'submarine' && unit.type !== 'frigate' && unit.type !== 'battleship') ||
        unit.row !== shipyard.row ||
        unit.col !== shipyard.col
      ) {
        emitGameError(socket, 'No destroyer, frigate, submarine, or battleship at your shipyard can take that Tomahawk.');
        return;
      }

      if (room.state.players[player]!.bank < 5) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }

      const nextState = cloneGameState(room.state);
      const nextUnit = nextState.units.find((candidate) => candidate.id === payload.unitId);
      if (!nextUnit) {
        emitGameError(socket, 'That ship is no longer available.');
        return;
      }

      nextState.players[player]!.bank -= 5;
      nextUnit.tomahawkCharges = (nextUnit.tomahawkCharges || 0) + 1;
      nextUnit.tomahawkLoaded = (nextUnit.tomahawkCharges || 0) > 0;
      nextState.log.push(`${getPlayerLabel(player)} loaded a Tomahawk missile onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`);
      clearUndoMoveState(room);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('buy_mine', (payload: { unitId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Mines can only be bought during the build phase.');
        return;
      }

      if (!shipyard || !payload.unitId) {
        emitGameError(socket, 'No ship is ready for that mine.');
        return;
      }

      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      if (
        !unit ||
        unit.owner !== player ||
        unit.mineLoaded ||
        (unit.type !== 'destroyer' && unit.type !== 'submarine' && unit.type !== 'frigate' && unit.type !== 'battleship') ||
        unit.row !== shipyard.row ||
        unit.col !== shipyard.col
      ) {
        emitGameError(socket, 'No destroyer, frigate, submarine, or battleship at your shipyard can take that mine.');
        return;
      }

      if (room.state.players[player]!.bank < 3) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }

      const nextState = cloneGameState(room.state);
      const nextUnit = nextState.units.find((candidate) => candidate.id === payload.unitId);
      if (!nextUnit) {
        emitGameError(socket, 'That ship is no longer available.');
        return;
      }

      nextState.players[player]!.bank -= 3;
      nextUnit.mineLoaded = true;
      nextState.log.push(`${getPlayerLabel(player)} loaded a mine onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`);
      clearUndoMoveState(room);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('buy_flare', (payload: { unitId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Flares can only be bought during the build phase.');
        return;
      }

      if (!shipyard || !payload.unitId) {
        emitGameError(socket, 'No aircraft is ready for those flares.');
        return;
      }

      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      if (
        !unit ||
        unit.owner !== player ||
        !unit.isAircraft ||
        unit.flareLoaded ||
        unit.row !== shipyard.row ||
        unit.col !== shipyard.col
      ) {
        emitGameError(socket, 'No aircraft at your shipyard can take those flares.');
        return;
      }

      if (room.state.players[player]!.bank < 2) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }

      const nextState = cloneGameState(room.state);
      const nextUnit = nextState.units.find((candidate) => candidate.id === payload.unitId);
      if (!nextUnit) {
        emitGameError(socket, 'That aircraft is no longer available.');
        return;
      }

      nextState.players[player]!.bank -= 2;
      nextUnit.flareLoaded = true;
      nextState.log.push(`${getPlayerLabel(player)} loaded flares onto ${nextUnit.type} at shipyard (${shipyard.row}, ${shipyard.col}).`);
      clearUndoMoveState(room);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('buy_admiral', (payload: { unitId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;
      const shipyard = getBuildAnchorForPlayer(player, room.state);

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Admirals can only be bought during the build phase.');
        return;
      }

      if (!shipyard || !payload.unitId) {
        emitGameError(socket, 'No carrier or battleship is ready for that Admiral.');
        return;
      }

      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      if (
        !unit ||
        unit.owner !== player ||
        (unit.type !== 'carrier' && unit.type !== 'battleship') ||
        unit.admiralLoaded ||
        unit.row !== shipyard.row ||
        unit.col !== shipyard.col
      ) {
        emitGameError(socket, 'No carrier or battleship at your shipyard can take that Admiral.');
        return;
      }

      if (room.state.players[player]!.bank < 9) {
        emitGameError(socket, 'Not enough resources.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = loadAdmiral(payload.unitId, cloneGameState(room.state));
      nextState.players[player]!.bank -= 9;

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on(
      'deploy_seal_team',
      (payload: { transportId?: string; targetRow?: number; targetCol?: number }) => {
        const loaded = loadRoomForAction(socket);
        if (!loaded) {
          return;
        }

        const { roomId, room, player } = loaded;

        if (room.state.activePlayer !== player) {
          emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
          return;
        }

        if (room.state.phase !== 'action') {
          emitGameError(socket, 'SEAL Teams can only deploy during the action phase.');
          return;
        }

        if (!payload.transportId || typeof payload.targetRow !== 'number' || typeof payload.targetCol !== 'number') {
          emitGameError(socket, 'SEAL deployment target is invalid.');
          return;
        }

        const actor = room.state.units.find((unit) => unit.id === payload.transportId);
        if (!actor || actor.owner !== player) {
          emitGameError(socket, 'That SEAL action is not available.');
          return;
        }

        const nextState = deploySealTeam(room.state, payload.transportId, payload.targetRow, payload.targetCol);
        // deploySealTeam hands the board back untouched when there's nothing to take: say so, as offline does,
        // instead of leaving the player looking at a tap that did nothing.
        if (JSON.stringify(nextState.units) === JSON.stringify(room.state.units)
          && JSON.stringify(nextState.islands) === JSON.stringify(room.state.islands)) {
          emitGameError(socket, 'No SEAL Team is ready to take over that target.');
          return;
        }
        clearUndoMoveState(room);
        persistRoomState(roomId, nextState);
        room.state = nextState;
        broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
      },
    );

    socket.on(
      'capture_island',
      (payload: { islandRow?: number; islandCol?: number }) => {
        const loaded = loadRoomForAction(socket);
        if (!loaded) {
          return;
        }

        const { roomId, room, player } = loaded;

        if (room.state.activePlayer !== player) {
          emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
          return;
        }

        if (room.state.phase !== 'action' && room.state.phase !== 'build') {
          emitGameError(socket, 'Assault ships build harbors during your turn.');
          return;
        }

        if (typeof payload.islandRow !== 'number' || typeof payload.islandCol !== 'number') {
          emitGameError(socket, 'Capture payload is invalid.');
          return;
        }

        clearUndoMoveState(room);
        const nextState = captureIsland(room.state, payload.islandRow, payload.islandCol);

        persistRoomState(roomId, nextState);
        room.state = nextState;
        broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
      },
    );

    socket.on('end_phase', () => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      if (room.state.phase !== 'action') {
        emitGameError(socket, 'You can only advance from the action phase.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = cloneGameState(room.state);
      nextState.phase = 'build';
      nextState.log.push(`${getPlayerLabel(player)} entered build phase.`);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('end_turn', () => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot end this turn.`);
        return;
      }

      if (room.state.phase !== 'build') {
        emitGameError(socket, 'Finish the action phase before ending your turn.');
        return;
      }

      clearUndoMoveState(room);
      const nextState = cloneGameState(room.state);
      // Unplaced continent Marines don't go to waste: they take up border positions.
      autoPlaceReinforcements(nextState, player);
      const playerOrder = getConfiguredPlayersFromState(nextState);
      let pendingGauntletRound =
        (nextState.objectiveMode === 'gauntlet' || nextState.objectiveMode === 'harbor_town') && typeof nextState.gauntletPendingRound === 'number'
          ? nextState.gauntletPendingRound
          : null;
      if (
        nextState.objectiveMode === 'harbor_town' &&
        nextState.harborTownCaptured &&
        !pendingGauntletRound
      ) {
        const currentRound = nextState.gauntletRound ?? 4;
        if (currentRound < 5) {
          pendingGauntletRound = 5;
          nextState.gauntletPendingRound = 5;
        } else {
          const turnCounts = { ...(nextState.harborTownRoundTurnCounts ?? {}) };
          turnCounts[player] = (turnCounts[player] ?? 0) + 1;
          nextState.harborTownRoundTurnCounts = turnCounts;
          // Only the fleets still in the game, as the client (getHarborTownRoundPlayers): a fleet that is
          // out takes no more turns, so waiting for it would hold the round forever.
          const stillPlaying = playerOrder.filter((playerNumber) => nextState.units.some((unit) =>
            unit.owner === playerNumber && unit.type !== 'flag_bridge' && !unit.dockedOnCarrierId && !unit.transportedByUnitId));
          const everyoneFinishedFiveTurns = (stillPlaying.length ? stillPlaying : playerOrder).every((playerNumber) => (turnCounts[playerNumber] ?? 0) >= 5);
          if (everyoneFinishedFiveTurns) {
            if (currentRound >= 10) {
              nextState.winner = nextState.gauntletFriendlyPlayers?.[0] ?? 1;
            } else {
              pendingGauntletRound = currentRound + 1;
              nextState.gauntletPendingRound = pendingGauntletRound;
            }
          }
        }
      }
      const nextPlayer = getNextPlayerInRotation(nextState, player, playerOrder, pendingGauntletRound);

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
      const firstPlayer = nextState.firstPlayer ?? playerOrder[0];
      const seatFromFirst = (seat: PlayerNumber) =>
        (playerOrder.indexOf(seat) - playerOrder.indexOf(firstPlayer) + playerOrder.length) % playerOrder.length;
      nextState.turn = seatFromFirst(nextPlayer) <= seatFromFirst(player) ? nextState.turn + 1 : nextState.turn;
      nextState.phase = 'action';
      nextState.log.push(`${getPlayerLabel(player)} ended their turn.`);
      if (pendingGauntletRound && !nextState.winner) {
        nextState.gauntletRound = pendingGauntletRound;
        nextState.gauntletPendingRound = undefined;
        spawnGauntletWave(nextState, pendingGauntletRound);
      }

      const resolvedState = applyResourcePhase(nextState, nextPlayer);
      if (getSeatModeForPlayer(resolvedState, nextPlayer) === 'cpu') {
        // Computer players mass their continent Marines where they mean to attack.
        autoPlaceReinforcements(resolvedState, nextPlayer, true);
      }

      persistRoomState(roomId, resolvedState);
      room.state = resolvedState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('undo_last_move', () => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      // A game that is over stays over (offline hides the Undo key once there is a winner).
      if (!room.undoMoveState || room.undoMovePlayer !== player || room.state.winner) {
        emitGameError(socket, 'No move is available to undo.');
        return;
      }

      const restoredState = cloneGameState(room.undoMoveState);
      clearUndoMoveState(room);
      persistRoomState(roomId, restoredState);
      room.state = restoredState;
      broadcastState(io, roomId, room.state, roomPlayersMap.get(roomId) ?? {});
    });

    socket.on('disconnect', () => {
      const located = findRoomBySocket(socket.id);
      if (!located) {
        return;
      }

      const { room, roomId } = located;

      const disconnectedSeats = ([1, 2, 3, 4] as PlayerNumber[]).filter((seat) => room.sockets[seat] === socket.id);
      if (disconnectedSeats.length > 0) {
        disconnectedSeats.forEach((seat) => {
          delete room.sockets[seat];
        });
        ([1, 2, 3, 4] as PlayerNumber[]).forEach((seat) => {
          const remainingSocketId = room.sockets[seat];
          if (remainingSocketId) {
            io.to(remainingSocketId).emit('player_left');
          }
        });
      }

      socketToRoom.delete(socket.id);
      socketVisibility.delete(socket.id);
      socket.leave(roomId);
      if (cpuDriverSocketByRoom.get(roomId) === socket.id) {
        cpuDriverSocketByRoom.delete(roomId);
      }
      syncCpuDriver(io, roomId, room);
    });

    socket.on('request_rematch', () => {
      const auth = getSocketAuth(socket);
      const located = findRoomBySocket(socket.id);
      if (!auth || !located) {
        emitGameError(socket, 'Join a room before requesting a rematch.');
        return;
      }

      const { roomId, room } = located;
      const players = roomPlayersMap.get(roomId) ?? {};
      const isPlayerInRoom = ([1, 2, 3, 4] as PlayerNumber[]).some((seat) => players[seat] === auth.userId);
      if (!isPlayerInRoom) {
        emitGameError(socket, 'Only players in this room can start a rematch.');
        return;
      }

      if (!room.state.winner) {
        emitGameError(socket, 'The current match is still in progress.');
        return;
      }

      let nextState: GameState;
      try {
        nextState = createInitialGameState(getRematchSettings(room.state));
      } catch (error) {
        emitGameError(socket, error instanceof Error ? error.message : 'Unable to start a rematch.');
        return;
      }

      nextState.log.push(`Rematch started by ${auth.username}.`);
      room.state = nextState;
      clearUndoMoveState(room);
      persistRoomState(roomId, room.state);
      broadcastState(io, roomId, room.state, players);
      syncCpuDriver(io, roomId, room);
    });

    socket.on('client_visibility', (payload: { visible?: unknown } | undefined) => {
      socketVisibility.set(socket.id, payload?.visible !== false);
      const located = findRoomBySocket(socket.id);
      if (located) {
        syncCpuDriver(io, located.roomId, located.room);
      }
    });
  });
}
