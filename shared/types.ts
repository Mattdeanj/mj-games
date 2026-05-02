export type UnitType =
  | 'carrier'
  | 'destroyer'
  | 'submarine'
  | 'amphibious'
  | 'plane'
  | 'f35'
  | 'helicopter'
  | 'stealth_bomber'
  | 'seal'
  | 'tower'
  | 'dock';

export interface Unit {
  id: string; // unique: e.g. "p1-carrier-0"
  type: UnitType;
  owner: 1 | 2;
  hp: number;
  maxHp: number;
  row: number;
  col: number;
  cargo: number; // resources being carried
  hasActed: boolean; // reset to false at start of each turn
  isAircraft: boolean;
  remainingMove?: number; // aircraft remaining movement after split move
  aircraftActionStage?: 'moved' | 'attacked';
  dockedOnCarrierId?: string;
  transportedByUnitId?: string;
  repairedThisTurn?: boolean;
  movedThisTurn?: boolean;
  attackedThisTurn?: boolean;
  carryingFlagOwner?: 1 | 2;
  carryingSealTeamId?: string;
}

export interface FlagState {
  owner: 1 | 2;
  homeRow: number;
  homeCol: number;
  row: number;
  col: number;
  carriedByUnitId?: string;
}

export interface HillState {
  row: number;
  col: number;
  pointsToWin: number;
}

export interface Island {
  row: number;
  col: number;
  value: number;
  owner: 1 | 2 | null;
  hasDock: boolean;
  hasTower: boolean;
  storedResources: number;
  territoryId?: string;
  territoryName?: string;
  territoryAbbr?: string;
  continent?: string;
  cells?: Array<{ row: number; col: number }>;
}

export interface GameState {
  turn: number;
  activePlayer: 1 | 2;
  phase: 'resource' | 'action' | 'build';
  objectiveMode?: 'carrier_elimination' | 'capture_flag' | 'king_of_hill';
  players: {
    1: { bank: number };
    2: { bank: number };
  };
  units: Unit[];
  islands: Island[];
  flags?: FlagState[];
  hill?: HillState | null;
  hillPoints?: { 1: number; 2: number };
  shipyards?: Array<{ player: 1 | 2; row: number; col: number }>;
  droppedResources: Array<{ row: number; col: number; amount: number }>;
  grid: number[][]; // 9x9 array, value = 0 (water) or 1 (island)
  log: string[]; // human-readable event log for debugging
  winner: 1 | 2 | null;
}

export interface UnitRule {
  hp: number;
  move?: number;
  terrainAllowed?: Array<'water' | 'island'>;
  range?: number;
  attackDice?: number;
  cost: number;
  isEscort?: boolean;
  isAircraft?: boolean;
  isStructure?: boolean;
  canAttackAir?: boolean;
  canAttackSub?: boolean;
  canSplitMove?: boolean;
  canCapture?: boolean;
  counterattackDice?: number;
  counterattackVsAircraft?: boolean;
  waterAttackDice?: number;
  waterAttackRange?: number;
  landAttackDice?: number;
  landAttackRange?: number;
  aircraftCapacity?: number;
  carriedAircraftTypes?: UnitType[];
  sealCapacity?: number;
  stealthAdjacentOnly?: boolean;
  supportRangeExempt?: boolean;
  immuneToCounterattack?: boolean;
}

export interface GameConfig {
  diceHitChance: number;
  closeRangeHitChance: number;
  counterattackHitChance: number;
  maxUnitsPerTile: number;
  repairCostPerHp: number;
  shipyardIncomePerTurn: number;
  islandCaptureRequiresAmphibious: boolean;
  counterattackEnabled: boolean;
  convoyMovesAtSlowestSpeed: boolean;
}

export type BoardLayoutMode = 'default' | 'random' | 'custom' | 'open_ocean' | 'world_map';

export interface GameSetupSettings {
  boardLayoutMode: BoardLayoutMode;
  randomizeTerrain: boolean;
  objectiveMode?: 'carrier_elimination' | 'capture_flag' | 'king_of_hill';
  islandDensity?: 'scarce' | 'normal' | 'dense';
  openOceanStartingResources?: 10 | 20 | 30 | 40 | 50;
  customIslandCells?: Array<{ row: number; col: number }>;
  opponentType?: 'human' | 'cpu';
  cpuDifficulty?: 'easy' | 'medium' | 'hard';
}

export interface MapIslandLayout {
  row: number;
  col: number;
  value: number;
  territoryId?: string;
  territoryName?: string;
  territoryAbbr?: string;
  continent?: string;
  cells?: Array<{ row: number; col: number }>;
}

export interface MapData {
  gridSize: number;
  islands: MapIslandLayout[];
  shipyards: Array<{ player: 1 | 2; row: number; col: number }>;
  startingUnits: {
    player1: Array<{ type: string; row: number; col: number }>;
    player2: Array<{ type: string; row: number; col: number }>;
  };
  startingResources: number;
  carrierStartingPlanes: number;
  amphStartingHelicopters: number;
}
