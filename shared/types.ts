export type UnitType =
  | 'carrier'
  | 'destroyer'
  | 'submarine'
  | 'amphibious'
  | 'plane'
  | 'helicopter'
  | 'tower';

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
}

export interface Island {
  row: number;
  col: number;
  value: number;
  owner: 1 | 2 | null;
  hasDock: boolean;
  hasTower: boolean;
  storedResources: number;
}

export interface GameState {
  turn: number;
  activePlayer: 1 | 2;
  phase: 'resource' | 'action' | 'build';
  players: {
    1: { bank: number };
    2: { bank: number };
  };
  units: Unit[];
  islands: Island[];
  grid: number[][]; // 9x9 array, value = 0 (water) or 1 (island)
  log: string[]; // human-readable event log for debugging
  winner: 1 | 2 | null;
}
