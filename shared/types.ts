export type UnitType =
  | 'carrier'
  | 'flag_bridge'
  | 'battleship'
  | 'swcc'
  | 'destroyer'
  | 'frigate'
  | 'cruiser'
  | 'submarine'
  | 'amphibious'
  | 'marine'
  | 'marine_raider'
  | 'drone'
  | 'plane'
  | 'f35'
  | 'f22'
  | 'helicopter'
  | 'stealth_bomber'
  | 'pirate'
  | 'iceberg'
  | 'mine'
  | 'seal'
  | 'tower'
  | 'dock';

export type PlayerNumber = 1 | 2 | 3 | 4;
export type UnitOwner = PlayerNumber | 'pirate' | 'neutral';
export type SeatMode = 'host' | 'online' | 'cpu';
export type ScoreRecord = { 1: number; 2: number; 3?: number; 4?: number };
export type PlayerBankRecord = {
  1: { bank: number; reinforcements?: number; fortifiedTurn?: number };
  2: { bank: number; reinforcements?: number; fortifiedTurn?: number };
  3?: { bank: number; reinforcements?: number; fortifiedTurn?: number };
  4?: { bank: number; reinforcements?: number; fortifiedTurn?: number };
};

export interface Unit {
  blitzTurn?: number;
  id: string; // unique: e.g. "p1-carrier-0"
  /** Real U.S. Navy name for ships ("Nimitz"), unique within a game. */
  name?: string;
  /** Enemy units this unit has sunk or killed. */
  kills?: number;
  /** Unit types this unit has sunk or shot down, newest last (kill markers). */
  killMarks?: string[];
  /** Special-weapon stores left (cruiser SM-6, F/A-18 Harpoon, B-2 JASSM, F-35 sensor link). */
  specialCharges?: number;
  specialTurnKey?: string;
  specialTargetIds?: string[];
  /** Damage this unit has dealt. */
  damageDealt?: number;
  /** Owner the ship was captured from by a prize crew. */
  capturedFrom?: UnitOwner;
  type: UnitType;
  owner: UnitOwner;
  hp: number;
  maxHp: number;
  row: number;
  col: number;
  facingDegrees?: number;
  cargo: number; // resources being carried
  hasActed: boolean; // reset to false at start of each turn
  isAircraft: boolean;
  remainingMove?: number; // movement left after split or convoy movement
  aircraftActionStage?: 'moved' | 'attacked';
  aircraftActionsUsed?: number;
  dockedOnCarrierId?: string;
  transportedByUnitId?: string;
  repairedThisTurn?: boolean;
  movedThisTurn?: boolean;
  attackedThisTurn?: boolean;
  carryingFlagOwner?: 1 | 2 | 'engineer';
  carryingSealTeamId?: string;
  torpedoLoaded?: boolean;
  /** Air-defense cruiser: which turn its interception count belongs to, and shots used. */
  interceptTurnKey?: string;
  interceptsUsed?: number;
  tomahawkLoaded?: boolean;
  tomahawkCharges?: number;
  mineLoaded?: boolean;
  flareLoaded?: boolean;
  admiralLoaded?: boolean;
  convoyAttackBonus?: boolean;
  bridgeForUnitId?: string;
  raiderBuildReady?: boolean;
  submerged?: boolean;
  /** Emissions control: surface ship radar. Undefined means on. */
  radarOn?: boolean;
  /** Turn (turn:activePlayer) the radar was last switched; one switch per turn. */
  radarSwitchTurnKey?: string;
}

export interface FlagState {
  owner: 1 | 2 | 'engineer';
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
  owner: PlayerNumber | null;
  hasDock: boolean;
  hasTower: boolean;
  /** Set when Marines took the island by landing: building there needs Marines ashore until it has a harbor. */
  heldByMarines?: UnitOwner;
  storedResources: number;
  territoryId?: string;
  territoryName?: string;
  territoryAbbr?: string;
  continent?: string;
  cells?: Array<{ row: number; col: number }>;
  isFrozen?: boolean;
  isRocky?: boolean;
  isFortified?: boolean;
  isHarborTown?: boolean;
}

/** What the board animates for a shot (see getBasicAttackWeapon in shared/naval-extras.js). */
export type ProjectileType =
  | 'torpedo' | 'heavytorpedo' | 'mk54' | 'tomahawk' | 'harpoon' | 'jassm' | 'sm6' | 'sm2' | 'essm'
  | 'aam' | 'agm' | 'hellfire' | 'glidebomb' | 'bomb' | 'rocket' | 'railgun' | 'shell' | 'autocannon'
  | 'bullets' | 'rifles' | 'link' | 'subharpoon' | 'ciws' | 'hydra';

export interface GameState {
  /** Transient: damage/kills per attacker from the last gun volley (read by creditCombat). */
  /** F-35 sensor links this turn: friendly attacks on the target roll +1 die. */
  sensorLinks?: Array<{ targetId: string; side: UnitOwner; turnKey: string }>;
  attackCredits?: Record<string, { damage: number; kills: number; killedIds?: string[] }>;
  lastRiskBattle?: { seq: number; from: string; to: string; attacker: number; defender: number; rounds: Array<{ attack: number[]; defend: number[]; attackLost: number; defendLost: number }>; won: boolean; attackLost: number; defendLost: number; advanced: number; taken: boolean };
  /** Ship names already given out this game (never reused). */
  usedShipNames?: string[];
  /** Turn key (turn:activePlayer) of each player's last ram. */
  ramUsedBy?: Partial<Record<number, string>>;
  lastRam?: {
    seq: number;
    rammerId: string;
    targetId: string;
    escortId: string | null;
    damage: number;
    from: { row: number; col: number };
    to: { row: number; col: number };
    targetSunk: boolean;
  };
  /** Campaign mission this game belongs to, if any. */
  campaignMission?: string;
  /** Mission seats whose fleet has no carrier by design (Wolfpack): in a carrier game they stay in while any ship is afloat. */
  carrierlessPlayers?: PlayerNumber[];
  turn: number;
  activePlayer: PlayerNumber;
  phase: 'resource' | 'action' | 'build';
  weatherMode?: 'clear' | 'foggy' | 'stormy';
  objectiveMode?: 'carrier_elimination' | 'domination' | 'capture_flag' | 'king_of_hill' | 'smear_engineer' | 'pirate_killer' | 'zombie' | 'gauntlet' | 'harbor_town';
  cpuDifficulty?: 'easy' | 'medium' | 'hard';
  /** Computer skill per seat, 1 (Easy) to 5 (Merciless). A seat without one uses cpuDifficulty. */
  cpuLevels?: Partial<Record<PlayerNumber, number>>;
  /** 2: the world map plays the chosen mode, and holding every territory also wins. Missing on older games. */
  winRules?: 2;
  /** Who moved first; the turn number goes up each time play comes back round to them. Older games: player 1. */
  firstPlayer?: PlayerNumber;
  gauntletRound?: number;
  gauntletPendingRound?: number;
  gauntletDifficulty?: 'normal' | 'extreme';
  gauntletStyle?: 'solo' | 'coop';
  gauntletFriendlyPlayers?: PlayerNumber[];
  gauntletEnemyPlayers?: PlayerNumber[];
  harborTownCaptured?: boolean;
  harborTownRoundTurnCounts?: Partial<Record<PlayerNumber, number>>;
  zombiePlayer?: PlayerNumber | null;
  zombiePlayers?: PlayerNumber[];
  players: PlayerBankRecord;
  units: Unit[];
  islands: Island[];
  flags?: FlagState[];
  hill?: HillState | null;
  hillPoints?: ScoreRecord;
  flagPoints?: ScoreRecord;
  piratePoints?: ScoreRecord;
  shipyards?: Array<{ player: PlayerNumber; row: number; col: number }>;
  decorativeSailboats?: Array<{ id: string; row: number; col: number; facingDegrees?: number }>;
  teamMode?: string;
  teams?: Partial<Record<PlayerNumber, number>>;
  seatModes?: Partial<Record<PlayerNumber, SeatMode>>;
  /** The setup used to create this match, so a rematch can recreate it. */
  setupSettings?: GameSetupSettings;
  droppedResources: Array<{ row: number; col: number; amount: number }>;
  grid: number[][]; // 9x9 array, value = 0 (water) or 1 (island)
  log: string[]; // human-readable event log for debugging
  logTrimmed?: number; // lines cut from the front of the log so far
  pendingHitTileKeys?: string[];
  pendingMissTileKeys?: string[];
  pendingBattleCryTileKeys?: string[];
  pendingFlareTileKeys?: string[];
  pendingProjectileAnimations?: Array<{
    type: ProjectileType;
    attackerRow: number;
    attackerCol: number;
    targetRow: number;
    targetCol: number;
    attackerOwner: UnitOwner;
    targetOwner: UnitOwner;
    sequenceIndex?: number;
    sequenceCount?: number;
  }>;
  winner: PlayerNumber | null;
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
  marineCapacity?: number;
  stealthAdjacentOnly?: boolean;
  /** Starts with one set of flares loaded (F-22). */
  startsWithFlare?: boolean;
  startsWithTorpedo?: boolean;
  startsWithTomahawk?: boolean;
  startsWithMine?: boolean;
  /** Only fires back at aircraft (F-22). */
  counterattackAircraftOnly?: boolean;
  supportRangeExempt?: boolean;
  immuneToCounterattack?: boolean;
  grantsRangeAura?: number;
  grantsCounterattackHitChance?: number;
  /** Dice rolled against aircraft instead of attackDice. */
  antiAirDice?: number;
  radarRadius?: number;
  interceptsPerTurn?: number;
  revealRadius?: number;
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

export type BoardLayoutMode = 'default' | 'random' | 'custom' | 'open_ocean' | 'world_map' | 'three_isles' | 'arctic' | 'strait';

/** Hand-made mission tweaks applied after the normal game setup (campaign/scenarios). */
export interface ScenarioSetup {
  missionId?: string;
  /** Replace these players' starting ships (structures stay). */
  fleets?: Partial<Record<PlayerNumber, UnitType[]>>;
  /** Extra units placed near the player's shipyard. */
  reinforcements?: Array<{ owner: PlayerNumber; types: UnitType[] }>;
  /** Units placed part-way between two shipyards. */
  forward?: Array<{ owner: PlayerNumber; type: UnitType; from: PlayerNumber; toward: PlayerNumber; fraction: number; hp?: number }>;
  /** Extra starting bank per player. */
  bonusResources?: Partial<Record<PlayerNumber, number>>;
}

export interface GameSetupSettings {
  scenarioSetup?: ScenarioSetup;
  /** Who moves first. Lobby games rotate it; missions and wave modes always start with player 1. */
  firstPlayer?: PlayerNumber;
  boardLayoutMode: BoardLayoutMode;
  randomizeTerrain: boolean;
  weatherMode?: 'clear' | 'foggy' | 'stormy';
  objectiveMode?: 'carrier_elimination' | 'domination' | 'capture_flag' | 'king_of_hill' | 'smear_engineer' | 'pirate_killer' | 'zombie' | 'gauntlet' | 'harbor_town';
  gauntletDifficulty?: 'normal' | 'extreme';
  gauntletStyle?: 'solo' | 'coop';
  islandDensity?: 'scarce' | 'normal' | 'dense';
  openOceanStartingResources?: 10 | 20 | 30 | 40 | 50;
  customIslandCells?: Array<{ row: number; col: number }>;
  opponentType?: 'human' | 'cpu';
  cpuDifficulty?: 'easy' | 'medium' | 'hard';
  /** Computer skill per seat, 1 (Easy) to 5 (Merciless). A seat without one uses cpuDifficulty. */
  cpuLevels?: Partial<Record<PlayerNumber, number>>;
  localPlayerCount?: 2 | 3 | 4;
  localTeamMode?: string;
  seatModes?: Partial<Record<PlayerNumber, SeatMode>>;
  playerStartingResources?: Partial<Record<PlayerNumber, number>>;
  zombiePlayers?: PlayerNumber[];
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
  isFrozen?: boolean;
  isRocky?: boolean;
  isFortified?: boolean;
  isHarborTown?: boolean;
}

export interface MapData {
  gridSize: number;
  islands: MapIslandLayout[];
  shipyards: Array<{ player: PlayerNumber; row: number; col: number }>;
  startingUnits: {
    player1: Array<{ type: string; row: number; col: number }>;
    player2: Array<{ type: string; row: number; col: number }>;
    player3?: Array<{ type: string; row: number; col: number }>;
    player4?: Array<{ type: string; row: number; col: number }>;
  };
  startingResources: number;
  carrierStartingPlanes: number;
  amphStartingHelicopters: number;
  amphStartingMarines: number;
}
