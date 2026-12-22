import { readFileSync } from 'node:fs';
import type {
  Unit,
  GameState,
  UnitRule,
  GameConfig,
  MapData,
  UnitType,
  FlagState,
  PlayerNumber,
  UnitOwner,
  Island,
  ProjectileType,
} from '../shared/types';
import { resolveProjectPath } from './paths';

type MovementApi = {
  getUnitMovementAllowance: (unit: Unit, unitRules: Record<string, UnitRule>) => number;
  getGroupMovementAllowance: (
    unitOrGroup: Unit | Unit[],
    unitRules: Record<string, UnitRule>,
  ) => number;
  canUnitInitiateMovement: (
    unitOrGroup: Unit | Unit[],
    unitRules: Record<string, UnitRule>,
  ) => boolean;
  canUnitEndOnTile: (
    unitOrGroup: Unit | Unit[],
    row: number,
    col: number,
    state: GameState,
    options: { unitRules: Record<string, UnitRule>; config: GameConfig },
  ) => boolean;
  getValidMoves: (
    unitOrGroup: Unit | Unit[],
    state: GameState,
    options: { unitRules: Record<string, UnitRule>; config: GameConfig },
  ) => [number, number][];
  getMoveDistance: (
    unitOrGroup: Unit | Unit[],
    state: GameState,
    options: { unitRules: Record<string, UnitRule>; config: GameConfig },
    row: number,
    col: number,
  ) => number | undefined;
  applyPostMoveEffects: (
    state: GameState,
    unitOrGroup: Unit | Unit[],
    mapData: MapData,
  ) => GameState;
};

// eslint-disable-next-line @typescript-eslint/no-var-requires
const movement: MovementApi = require('../shared/movement.js');
type TerritoryRangeFn = (unit: Unit, target: Unit | undefined, state: GameState | undefined) => number | null;
type AlliedFn = (state: GameState, ownerA: UnitOwner, ownerB: UnitOwner) => boolean;
// eslint-disable-next-line @typescript-eslint/no-var-requires
export const worldMapRules = require('../shared/world-map.js') as {
  getTerritoryAttackRange: TerritoryRangeFn;
  isWorldState: (state: GameState) => boolean;
  applyTroopCaptures: (state: GameState, units: Unit[], isAllied: AlliedFn) => Array<{ territoryId: string }>;
  canSealRaidTerritory: (state: GameState, territoryId: string, player: UnitOwner, isAllied: AlliedFn) => boolean;
  canTakeTerritory: (state: GameState, territoryId: string, player: UnitOwner, isAllied: AlliedFn) => boolean;
  takeTerritoryBySealRaid: (state: GameState, territoryId: string, player: PlayerNumber) => void;
  grantContinentBonus: (state: GameState, player: PlayerNumber, labelFor?: ((player: PlayerNumber) => string) | null, isAllied?: (state: GameState, a: UnitOwner, b: UnitOwner) => boolean) => number;
  getContinentBonus: (state: GameState, player: PlayerNumber, isAllied?: (state: GameState, a: UnitOwner, b: UnitOwner) => boolean) => { total: number; continents: string[]; shared: string[] };
  canPlaceReinforcement: (state: GameState, player: PlayerNumber, row: number, col: number, isAllied: AlliedFn) => boolean;
  pickAutoReinforcementCells: (state: GameState, player: PlayerNumber, count: number, isAllied: AlliedFn, focus?: boolean) => Array<{ row: number; col: number }>;
  getReinforcementCells: (state: GameState, player: PlayerNumber, isAllied: AlliedFn) => Array<{ row: number; col: number }>;
  getConquestWinner: (state: GameState, players: PlayerNumber[]) => PlayerNumber | null;
  getAnnihilationWinner: (state: GameState, players: PlayerNumber[]) => PlayerNumber | null;
  getTerritoryWinner: (state: GameState, players: PlayerNumber[]) => PlayerNumber | null;
  usesLegacyWorldRules: (state: GameState) => boolean;
  applyFortify: (state: GameState, group: Unit[], row: number, col: number, isAllied: AlliedFn) => string | null;
  findAvenger: (state: GameState, attacker: Unit, fallen: Unit, isAllied: AlliedFn, canCounter: (unit: Unit, attacker: Unit) => boolean) => Unit | null;
  isRiskBattle: (attacker: Unit, target: Unit, state: GameState) => boolean;
  isFootTroop: (unit: Unit) => boolean;
  consolidateTroops: (state: GameState, isAllied: AlliedFn) => GameState;
  canRiskAttack: (state: GameState, attacker: Unit, target: Unit, isAllied: AlliedFn) => boolean;
  resolveRiskBattle: (state: GameState, attackerId: string, targetId: string, mode: string, isAllied: AlliedFn) => { error?: string };
};

/** World map: troops dropped onto land (Marine Raiders) claim it if no enemies are there. */
export function captureWithDroppedTroops(state: GameState, units: Unit[]): GameState {
  if (!worldMapRules.isWorldState(state)) return state;
  worldMapRules.applyTroopCaptures(state, units, areOwnersAllied);
  worldMapRules.consolidateTroops(state, areOwnersAllied);
  return state;
}

/** World map: gather each player's troops in a territory into one army. */
export function consolidateWorldTroops(state: GameState): GameState {
  return worldMapRules.consolidateTroops(state, areOwnersAllied);
}

/** World map: a bought Marine may go on any square of a territory you hold. */
export function isWorldMarineDropTile(state: GameState, player: PlayerNumber, row: number, col: number): boolean {
  return worldMapRules.isWorldState(state) &&
    worldMapRules.getReinforcementCells(state, player, areOwnersAllied).some((cell) => cell.row === row && cell.col === col);
}

/** World map end-of-turn regroup: once per turn, through territory you hold. */
export function fortifyTroops(state: GameState, player: PlayerNumber, unitIds: string[], row: number, col: number): { state: GameState; error?: string } {
  const nextState = cloneGameState(state);
  const group = unitIds.map((id) => nextState.units.find((unit) => unit.id === id)).filter((unit): unit is Unit => Boolean(unit));
  if (!group.length || group.length !== unitIds.length || group.some((unit) => unit.owner !== player)) {
    return { state, error: 'Those troops cannot regroup.' };
  }
  const error = worldMapRules.applyFortify(nextState, group, row, col, areOwnersAllied);
  return error ? { state, error } : { state: nextState };
}
// eslint-disable-next-line @typescript-eslint/no-var-requires
export const navalExtras = require('../shared/naval-extras.js') as {
  getBasicAttackWeapon: (attacker: Unit | undefined, target: Unit | undefined, options?: { targetOnLand?: boolean }) => { name: string; projectile: ProjectileType };
  getInterceptProjectile: (shooter: Unit) => ProjectileType;
  getProjectilesPerDie: (type: ProjectileType) => number;
  trimLog: (state: GameState) => boolean;
  getNewLogLines: (previousState: GameState | null, nextState: GameState) => string[];
  getVeteranDiceBonus: (unit: Unit) => number;
  soakHitsWithEscorts: (state: GameState, target: Unit, hits: number, options?: { includeTarget?: boolean; onAbsorb?: (escort: Unit, hits: number) => void }) => number;
  recordAttackCredit: (state: GameState, attackerId: string, before: Map<string, number>, after: Map<string, Unit>) => void;
  hasShipRadar: (unit: Unit | undefined) => boolean;
  isRadarOn: (unit: Unit | undefined) => boolean;
  canSwitchRadar: (state: GameState, unit: Unit) => boolean;
  setRadar: (state: GameState, unit: Unit, on: boolean) => boolean;
  applyRadarToGunRange: (baseRange: number, attacker: Unit, target?: Unit) => number;
  getRadarSightBonus: (unit: Unit) => number;
  getSpotDistance: (viewerRadius: number, target: Unit) => number;
  hasCruiserRadarCoverage: (state: GameState, isFriend: (cruiser: Unit) => boolean, row: number, col: number) => boolean;
  interceptAircraft: (
    state: GameState,
    attackers: Unit[],
    isEnemy: (a: UnitOwner, b: UnitOwner) => boolean,
    consumeFlare: (state: GameState, unit: Unit, damage: number) => boolean,
    onShot?: (cruiser: Unit, aircraft: Unit) => void,
    random?: () => number,
    target?: Unit | null,
  ) => Set<string>;
  assignShipNames: (state: GameState) => GameState;
  creditCombat: (previous: GameState, next: GameState, options: { actorIds: string[]; defenderId?: string | null; selfLossIds?: string[] }) => void;
  getRamTargets: (unit: Unit, state: GameState, isEnemy: (a: UnitOwner, b: UnitOwner) => boolean) => Unit[];
  applyRam: (state: GameState, rammerId: string, targetId: string, isEnemy: (a: UnitOwner, b: UnitOwner) => boolean) => { ok: boolean; error?: string };
  getBoardTargets: (unit: Unit, state: GameState, isEnemy: (a: UnitOwner, b: UnitOwner) => boolean) => Unit[];
  islandNeedsMarinesToBuild: (state: GameState, island: GameState['islands'][number], player: UnitOwner) => boolean;
  applyMarineLandings: (state: GameState, units: Unit[], isWorld: boolean) => Array<GameState['islands'][number]>;
  applyBoarding: (state: GameState, marineId: string, targetId: string, isEnemy: (a: UnitOwner, b: UnitOwner) => boolean) => { ok: boolean; error?: string; creditUnitId?: string | null };
  getSpecialWeapon: (unit: Unit | undefined) => { key: string; label: string; reloadCost: number; charges: number; range: number } | null;
  getSpecialWeaponCharges: (type: UnitType) => number;
  fireSpecial: (state: GameState, actorId: string, targetId: string, ctx: SpecialWeaponContext) => string | null;
  getSensorLinkBonus: (state: GameState, attacker: Unit, target: Unit, isAllied: (a: UnitOwner, b: UnitOwner) => boolean) => number;
};

interface SpecialWeaponContext {
  isEnemy: (a: UnitOwner, b: UnitOwner) => boolean;
  isVisible: (owner: UnitOwner, unit: Unit) => boolean;
  isStealthBlocked?: (attacker: Unit, target: Unit) => boolean;
  canAttackNow: (unit: Unit) => boolean;
  hitChance: (attacker: Unit, target: Unit) => number;
  consumeFlare: (state: GameState, unit: Unit, damage: number) => boolean;
  removeDestroyed: (state: GameState) => void;
  markAttacked: (state: GameState, unit: Unit) => void;
  random: () => number;
  isZombie?: (owner: UnitOwner) => boolean;
  infect?: (state: GameState, actor: Unit, target: Unit) => boolean;
}

// ---------------------------------------------------------------------------
// Rules loaded at module level — all game functions read from these.
// ---------------------------------------------------------------------------
const unitRules: Record<string, UnitRule> = JSON.parse(
  readFileSync(resolveProjectPath('rules', 'units.json'), 'utf-8'),
);
const config: GameConfig = JSON.parse(
  readFileSync(resolveProjectPath('rules', 'config.json'), 'utf-8'),
);
const mapData: MapData = JSON.parse(
  readFileSync(resolveProjectPath('rules', 'map.json'), 'utf-8'),
);

export { unitRules, config, mapData };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    players: {
      1: { ...state.players[1] },
      2: { ...state.players[2] },
      3: state.players[3] ? { ...state.players[3] } : undefined,
      4: state.players[4] ? { ...state.players[4] } : undefined,
    },
    units: state.units.map((unit) => ({ ...unit })),
    islands: state.islands.map((island) => ({ ...island })),
    flags: (state.flags ?? []).map((flag) => ({ ...flag })),
    hill: state.hill ? { ...state.hill } : null,
    hillPoints: {
      1: state.hillPoints?.[1] ?? 0,
      2: state.hillPoints?.[2] ?? 0,
      3: state.hillPoints?.[3] ?? 0,
      4: state.hillPoints?.[4] ?? 0,
    },
    flagPoints: {
      1: state.flagPoints?.[1] ?? 0,
      2: state.flagPoints?.[2] ?? 0,
      3: state.flagPoints?.[3] ?? 0,
      4: state.flagPoints?.[4] ?? 0,
    },
    piratePoints: {
      1: state.piratePoints?.[1] ?? 0,
      2: state.piratePoints?.[2] ?? 0,
      3: state.piratePoints?.[3] ?? 0,
      4: state.piratePoints?.[4] ?? 0,
    },
    shipyards: (state.shipyards ?? []).map((shipyard) => ({ ...shipyard })),
    decorativeSailboats: (state.decorativeSailboats ?? []).map((sailboat) => ({ ...sailboat })),
    harborTownRoundTurnCounts: state.harborTownRoundTurnCounts ? { ...state.harborTownRoundTurnCounts } : undefined,
    teams: state.teams ? { ...state.teams } : undefined,
    seatModes: state.seatModes ? { ...state.seatModes } : undefined,
    droppedResources: state.droppedResources.map((pile) => ({ ...pile })),
    grid: state.grid.map((row) => [...row]),
    log: [...state.log],
  };
}

export function getNextUnitId(state: GameState, owner: UnitOwner, type: UnitType): string {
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

function getHarborTownSailboatWaterTiles(state: GameState): Array<{ row: number; col: number }> {
  if (state.objectiveMode !== 'harbor_town') {
    return [];
  }

  const harborCells = state.islands
    .filter((island) => island.isHarborTown)
    .flatMap((island) => island.cells?.length ? island.cells : [{ row: island.row, col: island.col }]);
  const candidates = new Map<string, { row: number; col: number }>();

  harborCells.forEach((cell) => {
    [
      { row: cell.row - 1, col: cell.col },
      { row: cell.row - 1, col: cell.col + 1 },
      { row: cell.row + 1, col: cell.col },
      { row: cell.row + 1, col: cell.col - 1 },
      { row: cell.row, col: cell.col - 1 },
      { row: cell.row + 1, col: cell.col + 1 },
      { row: cell.row, col: cell.col + 1 },
      { row: cell.row - 1, col: cell.col - 1 },
    ].forEach((candidate) => {
      if (
        candidate.row >= 0 &&
        candidate.row < state.grid.length &&
        candidate.col >= 0 &&
        candidate.col < (state.grid[candidate.row]?.length ?? 0) &&
        state.grid[candidate.row][candidate.col] === 0
      ) {
        candidates.set(`${candidate.row},${candidate.col}`, candidate);
      }
    });
  });

  return Array.from(candidates.values()).sort((a, b) => a.row - b.row || a.col - b.col);
}

export function createHarborTownSailboats(state: GameState): Array<{ id: string; row: number; col: number; facingDegrees?: number }> {
  const harborWaterTiles = getHarborTownSailboatWaterTiles(state);
  const preferredIndexes = [0, 2, 4, 6, 8, 10];

  return preferredIndexes.reduce<Array<{ id: string; row: number; col: number; facingDegrees?: number }>>((sailboats, index, sailboatIndex) => {
    const tile = harborWaterTiles[index % harborWaterTiles.length];
    if (tile) {
      sailboats.push({
        id: `harbor-sailboat-${sailboatIndex + 1}`,
        row: tile.row,
        col: tile.col,
        facingDegrees: sailboatIndex % 2 === 0 ? 90 : 270,
      });
    }
    return sailboats;
  }, []);
}

function ensureHarborTownSailboats(state: GameState): void {
  if (state.objectiveMode === 'harbor_town' && (!state.decorativeSailboats || state.decorativeSailboats.length === 0)) {
    state.decorativeSailboats = createHarborTownSailboats(state);
  }
}

function resolveHarborTownSailboatDrift(state: GameState): GameState {
  if (state.objectiveMode !== 'harbor_town') {
    return state;
  }

  const nextState = cloneGameState(state);
  ensureHarborTownSailboats(nextState);
  const harborWaterTiles = getHarborTownSailboatWaterTiles(nextState);
  if (!nextState.decorativeSailboats || harborWaterTiles.length === 0) {
    return nextState;
  }

  const waterTileKeys = new Set(harborWaterTiles.map((tile) => `${tile.row},${tile.col}`));
  const occupied = new Set<string>();
  nextState.decorativeSailboats = nextState.decorativeSailboats.map((sailboat, index) => {
    const candidates = [
      { row: sailboat.row, col: sailboat.col + 1 },
      { row: sailboat.row + 1, col: sailboat.col },
      { row: sailboat.row, col: sailboat.col - 1 },
      { row: sailboat.row - 1, col: sailboat.col },
    ].filter((candidate) => waterTileKeys.has(`${candidate.row},${candidate.col}`));
    const openCandidates = candidates.filter((candidate) => !occupied.has(`${candidate.row},${candidate.col}`));
    const destination = openCandidates[(state.turn + state.activePlayer + index) % Math.max(openCandidates.length, 1)] ?? sailboat;
    occupied.add(`${destination.row},${destination.col}`);

    return {
      ...sailboat,
      row: destination.row,
      col: destination.col,
      facingDegrees: destination.row === sailboat.row && destination.col === sailboat.col
        ? sailboat.facingDegrees
        : getMovementFacingDegrees(sailboat.row, sailboat.col, destination.row, destination.col),
    };
  });

  return nextState;
}

export function createUnitFromRules(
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
    facingDegrees: 0,
    cargo: 0,
    hasActed,
    isAircraft: Boolean(rule.isAircraft),
    aircraftActionsUsed: undefined,
    dockedOnCarrierId: undefined,
    transportedByUnitId: undefined,
    repairedThisTurn: false,
    movedThisTurn: false,
    attackedThisTurn: false,
    carryingFlagOwner: undefined,
    carryingSealTeamId: undefined,
    torpedoLoaded: Boolean(rule.startsWithTorpedo), // submarines come with one torpedo
    tomahawkLoaded: false,
    tomahawkCharges: rule.startsWithTomahawk ? 1 : 0, // destroyers come with one Tomahawk
    mineLoaded: Boolean(rule.startsWithMine), // frigates come with one mine
    specialCharges: navalExtras.getSpecialWeaponCharges(type), // cruiser SM-6s, F/A-18 Harpoon, B-2 JASSM, F-35 sensor link
    flareLoaded: Boolean(rule.startsWithFlare), // B-2: comes with one set of flares
    admiralLoaded: false,
    convoyAttackBonus: false,
    bridgeForUnitId: undefined,
    raiderBuildReady: false,
    submerged: false,
  };
}

function isNavalShipType(unit: Unit): boolean {
  return (
    unit.type === 'carrier' ||
    unit.type === 'battleship' ||
    unit.type === 'destroyer' ||
    unit.type === 'cruiser' ||
    unit.type === 'frigate' ||
    unit.type === 'submarine' ||
    unit.type === 'amphibious' ||
    unit.type === 'swcc' ||
    unit.type === 'pirate'
  );
}

function isInfantryAttackType(unit: Unit): boolean {
  return unit.type === 'marine' || unit.type === 'marine_raider' || unit.type === 'seal';
}

function canUnitReorient(unit: Unit): boolean {
  return (
    unit.type !== 'swcc' &&
    unit.type !== 'marine' &&
    unit.type !== 'marine_raider' &&
    unit.type !== 'seal' &&
    unit.type !== 'dock' &&
    unit.type !== 'tower' &&
    unit.type !== 'mine' &&
    unit.type !== 'flag_bridge' &&
    unit.type !== 'iceberg'
  );
}

function getMovementFacingDegrees(fromRow: number, fromCol: number, toRow: number, toCol: number): number {
  return Math.atan2(toCol - fromCol, -(toRow - fromRow)) * (180 / Math.PI);
}

function clearAdmiralConvoyBonuses(state: GameState, owner: UnitOwner): void {
  state.units.forEach((unit) => {
    if (unit.owner === owner) {
      unit.convoyAttackBonus = false;
    }
  });
}

function getAttachedFlagBridge(state: GameState, carrierId: string): Unit | undefined {
  return state.units.find((unit) => unit.type === 'flag_bridge' && unit.bridgeForUnitId === carrierId);
}

function hasAdmiralAttackAura(state: GameState | undefined, unit: Unit): boolean {
  if (!state || !isNavalShipType(unit)) {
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

function createFlagBridgeForCarrier(state: GameState, carrier: Unit): Unit {
  const bridge = createUnitFromRules(state, carrier.owner, 'flag_bridge', carrier.row, carrier.col, true);
  bridge.id = `${carrier.id}-flag-bridge`;
  bridge.bridgeForUnitId = carrier.id;
  bridge.hasActed = true;
  bridge.movedThisTurn = true;
  bridge.attackedThisTurn = true;
  return bridge;
}

function isCaptureFlagMode(state: GameState): boolean {
  return state.objectiveMode === 'capture_flag';
}

function isSmearEngineerMode(state: GameState): boolean {
  return state.objectiveMode === 'smear_engineer';
}

function isGauntletMode(state: GameState): boolean {
  return state.objectiveMode === 'gauntlet' || state.objectiveMode === 'harbor_town';
}

function isHarborTownMode(state: GameState): boolean {
  return state.objectiveMode === 'harbor_town';
}

const GAUNTLET_WAVES: UnitType[][] = [
  ['destroyer', 'helicopter'],
  ['destroyer', 'destroyer', 'frigate'],
  ['amphibious', 'marine', 'marine', 'marine', 'helicopter', 'drone'],
  ['stealth_bomber', 'stealth_bomber', 'stealth_bomber', 'stealth_bomber', 'destroyer'],
  ['submarine', 'submarine', 'submarine', 'submarine'],
  ['swcc', 'swcc', 'swcc', 'seal', 'seal', 'seal', 'drone'],
  ['carrier', 'plane', 'plane', 'plane', 'plane', 'plane', 'destroyer'],
  ['carrier', 'f35', 'f35', 'f35', 'f35', 'f35', 'destroyer', 'destroyer'],
  ['battleship', 'destroyer', 'destroyer', 'helicopter', 'helicopter'],
  ['carrier', 'f35', 'f35', 'f35', 'f35', 'f35', 'destroyer', 'destroyer', 'battleship', 'destroyer', 'destroyer', 'helicopter', 'helicopter'],
];

function isGauntletShipType(type: UnitType): boolean {
  return type === 'carrier' ||
    type === 'battleship' ||
    type === 'swcc' ||
    type === 'destroyer' ||
    type === 'cruiser' ||
    type === 'frigate' ||
    type === 'submarine' ||
    type === 'amphibious';
}

function getRandomGauntletSpawnTile(
  state: GameState,
  excludedTileKeys: Set<string> = new Set(),
  preferredTiles: Array<{ row: number; col: number }> = [],
): { row: number; col: number } | null {
  const occupiedTiles = new Set(
    state.units
      .filter((unit) => unit.hp > 0 && !unit.dockedOnCarrierId && !unit.transportedByUnitId)
      .map((unit) => `${unit.row},${unit.col}`),
  );
  const shipyardTiles = new Set((state.shipyards ?? []).map((shipyard) => `${shipyard.row},${shipyard.col}`));
  const waterTiles: Array<{ row: number; col: number }> = [];
  const openWaterTiles: Array<{ row: number; col: number }> = [];

  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      const tileKey = `${row},${col}`;
      if (state.grid[row][col] !== 0 || shipyardTiles.has(tileKey) || excludedTileKeys.has(tileKey)) {
        continue;
      }

      const tile = { row, col };
      waterTiles.push(tile);
      if (!occupiedTiles.has(tileKey)) {
        openWaterTiles.push(tile);
      }
    }
  }

  const preferredKeys = new Set(preferredTiles.map((tile) => `${tile.row},${tile.col}`));
  const preferredOpenWaterTiles = openWaterTiles.filter((tile) => preferredKeys.has(`${tile.row},${tile.col}`));
  const preferredWaterTiles = waterTiles.filter((tile) => preferredKeys.has(`${tile.row},${tile.col}`));
  const candidates =
    preferredOpenWaterTiles.length > 0 ? preferredOpenWaterTiles :
    preferredWaterTiles.length > 0 ? preferredWaterTiles :
    openWaterTiles.length > 0 ? openWaterTiles :
    waterTiles;
  if (candidates.length === 0) {
    return null;
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}

function getHarborTownGuardSpawnTiles(state: GameState): Array<{ row: number; col: number }> {
  if (state.objectiveMode !== 'harbor_town') {
    return [];
  }

  const harborCells = state.islands
    .filter((island) => island.isHarborTown)
    .flatMap((island) => island.cells?.length ? island.cells : [{ row: island.row, col: island.col }]);
  const candidates: Array<{ row: number; col: number; distance: number }> = [];
  const seen = new Set<string>();

  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      const key = `${row},${col}`;
      if (state.grid[row][col] !== 0 || seen.has(key)) {
        continue;
      }
      const distance = harborCells.reduce(
        (best, cell) => Math.min(best, manhattanDistance(row, col, cell.row, cell.col)),
        Number.POSITIVE_INFINITY,
      );
      if (distance <= 3) {
        candidates.push({ row, col, distance });
        seen.add(key);
      }
    }
  }

  return candidates
    .sort((a, b) => a.distance - b.distance || a.row - b.row || a.col - b.col)
    .map(({ row, col }) => ({ row, col }));
}

function getGauntletSpawnTilesForWave(state: GameState, wave: UnitType[], round = state.gauntletRound ?? 1): Array<{ row: number; col: number }> {
  const preferredTiles = state.objectiveMode === 'harbor_town' && (round === 1 || round === 3)
    ? getHarborTownGuardSpawnTiles(state)
    : [];
  const firstTile = getRandomGauntletSpawnTile(state, new Set(), preferredTiles);
  if (!firstTile) {
    return [];
  }

  const shipCount = wave.filter(isGauntletShipType).length;
  if (shipCount <= 3) {
    return [firstTile];
  }

  const secondTile = getRandomGauntletSpawnTile(state, new Set([`${firstTile.row},${firstTile.col}`]), preferredTiles);
  return secondTile ? [firstTile, secondTile] : [firstTile];
}

function syncCarriedUnitToHost(carriedUnit: Unit, host: Unit): void {
  carriedUnit.row = host.row;
  carriedUnit.col = host.col;
}

export function spawnGauntletWave(state: GameState, round = state.gauntletRound ?? 1): void {
  if (!isGauntletMode(state) || round < 1 || round > GAUNTLET_WAVES.length) {
    return;
  }

  const enemyPlayers = state.gauntletEnemyPlayers ?? [];
  if (state.objectiveMode === 'gauntlet') {
    state.shipyards = (state.shipyards ?? []).filter((shipyard) => !enemyPlayers.includes(shipyard.player));
  }
  const waveLabel = state.objectiveMode === 'harbor_town'
    ? (round >= 10 ? 'HARBOR TOWN: Final boss fight' : round < 5 ? 'HARBOR TOWN: Harbor guard' : `HARBOR TOWN: Round ${round - 4}`)
    : `THE GAUNTLET: Round ${round}`;
  enemyPlayers.forEach((owner) => {
    const wave = GAUNTLET_WAVES[round - 1];
    const spawnTiles = getGauntletSpawnTilesForWave(state, wave, round);
    if (spawnTiles.length === 0) {
      state.log.push(`${waveLabel} could not deploy Player ${owner}'s wave because no water tile was available.`);
      return;
    }

    const createdByType = new Map<UnitType, Unit[]>();
    let shipIndex = 0;
    wave.forEach((type) => {
      const spawnTile = isGauntletShipType(type)
        ? spawnTiles[shipIndex % spawnTiles.length]
        : spawnTiles[0];
      if (isGauntletShipType(type)) {
        shipIndex += 1;
      }
      const unit = createUnitFromRules(state, owner, type, spawnTile.row, spawnTile.col, false);
      state.units.push(unit);
      const units = createdByType.get(type) ?? [];
      units.push(unit);
      createdByType.set(type, units);
    });

    const carriers = createdByType.get('carrier') ?? [];
    const battleships = createdByType.get('battleship') ?? [];
    const amphibious = createdByType.get('amphibious')?.[0];
    const swcc = createdByType.get('swcc') ?? [];

    if (round === 10) {
      carriers[0] && (carriers[0].admiralLoaded = true);
      battleships[0] && (battleships[0].admiralLoaded = true);
    } else if (round === 9) {
      battleships[0] && (battleships[0].admiralLoaded = true);
    }
    [...carriers, ...battleships].filter((unit) => unit.admiralLoaded).forEach((unit) => {
      state.units.push(createFlagBridgeForCarrier(state, unit));
    });

    const dockAircraft = (types: UnitType[], host: Unit | undefined) => {
      if (!host) return;
      types.forEach((type) => {
        const aircraft = (createdByType.get(type) ?? []).find((unit) => !unit.dockedOnCarrierId);
        if (aircraft) {
          aircraft.dockedOnCarrierId = host.id;
          syncCarriedUnitToHost(aircraft, host);
        }
      });
    };
    dockAircraft(['plane', 'plane', 'plane', 'plane', 'plane'], carriers[0]);
    dockAircraft(['f35', 'f35', 'f35', 'f35', 'f35'], carriers[0]);
    if (amphibious) {
      (createdByType.get('marine') ?? []).forEach((marine) => {
        marine.transportedByUnitId = amphibious.id;
        syncCarriedUnitToHost(marine, amphibious);
      });
    }
    const helicopterHosts = [
      ...(amphibious ? [{ unit: amphibious, capacity: 3 }] : []),
      ...battleships.map((unit) => ({ unit, capacity: 2 })),
      ...(createdByType.get('destroyer') ?? []).map((unit) => ({ unit, capacity: 1 })),
      ...carriers.map((unit) => ({ unit, capacity: 5 })),
    ];
    const helicopters = createdByType.get('helicopter') ?? [];
    let helicopterIndex = 0;
    helicopterHosts.forEach(({ unit, capacity }) => {
      helicopters.slice(helicopterIndex, helicopterIndex + capacity).forEach((helicopter) => {
        helicopter.dockedOnCarrierId = unit.id;
        syncCarriedUnitToHost(helicopter, unit);
      });
      helicopterIndex += capacity;
    });
    (createdByType.get('seal') ?? []).forEach((seal, index) => {
      if (swcc[index]) {
        seal.transportedByUnitId = swcc[index].id;
        syncCarriedUnitToHost(seal, swcc[index]);
      }
    });
  });
  state.log.push(`${waveLabel} enemy wave deployed.`);
  if (state.objectiveMode === 'harbor_town') {
    state.harborTownRoundTurnCounts = {};
  }
}

function updateHarborTownShipyardControl(state: GameState): void {
  if (!isHarborTownMode(state) || !state.shipyards?.length) {
    return;
  }

  const harborShipyard = state.shipyards[0];
  const occupyingShip = state.units.find(
    (unit) =>
      isPlayerNumber(unit.owner) &&
      isNavalShipType(unit) &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      unit.hp > 0 &&
      unit.row === harborShipyard.row &&
      unit.col === harborShipyard.col,
  );

  if (!occupyingShip || harborShipyard.player === occupyingShip.owner) {
    return;
  }

  const occupyingOwner = occupyingShip.owner as PlayerNumber;
  harborShipyard.player = occupyingOwner;
  if ((state.gauntletFriendlyPlayers ?? [1]).includes(occupyingOwner)) {
    if (!state.harborTownCaptured) {
      state.harborTownCaptured = true;
      state.gauntletRound = Math.max(state.gauntletRound ?? 4, 4);
      state.log.push(`HARBOR TOWN: Player ${occupyingOwner}'s team captured the central shipyard.`);
    } else {
      state.log.push(`HARBOR TOWN: Player ${occupyingOwner}'s team retook the central shipyard.`);
    }
  } else {
    state.log.push(`HARBOR TOWN: Player ${occupyingOwner}'s fleet controls the central shipyard.`);
  }
}

function isArcticHillIsland(state: GameState, island: Island | null | undefined): boolean {
  if (!island) {
    return false;
  }

  const islandCells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];

  if (isKingOfTheHillMode(state) && state.hill) {
    return islandCells.some((cell) => cell.row === state.hill?.row && cell.col === state.hill?.col);
  }

  return false;
}

function isPirateKillerMode(state: GameState): boolean {
  return state.objectiveMode === 'pirate_killer';
}

function isZombieMode(state: GameState): boolean {
  return state.objectiveMode === 'zombie';
}

function getZombiePlayersFromState(state: GameState): PlayerNumber[] {
  if (!isZombieMode(state)) {
    return [];
  }

  const source = Array.isArray(state.zombiePlayers) && state.zombiePlayers.length > 0
    ? state.zombiePlayers
    : (state.zombiePlayer ? [state.zombiePlayer] : []);

  return source
    .filter((playerNumber, index, array) => isPlayerNumber(playerNumber) && array.indexOf(playerNumber) === index)
    .sort((a, b) => a - b);
}

function isFlagObjectiveMode(state: GameState): boolean {
  return isCaptureFlagMode(state) || isSmearEngineerMode(state);
}

function isKingOfTheHillMode(state: GameState): boolean {
  return state.objectiveMode === 'king_of_hill';
}

function isZombieOwner(state: GameState, owner: UnitOwner): owner is PlayerNumber {
  return isZombieMode(state) && isPlayerNumber(owner) && getZombiePlayersFromState(state).includes(owner);
}

function canZombieInfectUnit(unit: Unit): boolean {
  return (
    isPlayerNumber(unit.owner) &&
    unit.type !== 'dock' &&
    unit.type !== 'tower' &&
    unit.type !== 'flag_bridge' &&
    unit.type !== 'mine' &&
    unit.type !== 'iceberg' &&
    unit.type !== 'pirate'
  );
}

function isMarineCoastalWaterTile(state: GameState, row: number, col: number): boolean {
  if (state.grid[row]?.[col] === 1) {
    return false;
  }

  for (let rowDelta = -1; rowDelta <= 1; rowDelta += 1) {
    for (let colDelta = -1; colDelta <= 1; colDelta += 1) {
      if (rowDelta === 0 && colDelta === 0) {
        continue;
      }

      const nextRow = row + rowDelta;
      const nextCol = col + colDelta;
      if (nextRow < 0 || nextCol < 0 || nextRow >= state.grid.length || nextCol >= state.grid[0].length) {
        continue;
      }

      if (state.grid[nextRow]?.[nextCol] === 1) {
        return true;
      }
    }
  }

  return false;
}

function getIslandCells(island: GameState['islands'][number]): Array<{ row: number; col: number }> {
  return island.cells && island.cells.length > 0 ? island.cells : [{ row: island.row, col: island.col }];
}

function islandContainsCell(island: GameState['islands'][number], row: number, col: number): boolean {
  return getIslandCells(island).some((cell) => cell.row === row && cell.col === col);
}

function getIslandAtCell(state: GameState, row: number, col: number) {
  return state.islands.find((island) => islandContainsCell(island, row, col)) ?? null;
}

function isAdjacentToIsland(unit: Unit, island: GameState['islands'][number]): boolean {
  return getIslandCells(island).some(
    (cell) => manhattanDistance(unit.row, unit.col, cell.row, cell.col) === 1,
  );
}

function getHillIsland(state: GameState) {
  if (!state.hill) {
    return null;
  }

  return getIslandAtCell(state, state.hill.row, state.hill.col);
}

function getHillController(state: GameState): PlayerNumber | null {
  const hillIsland = getHillIsland(state);
  if (!hillIsland || !hillIsland.owner) {
    return null;
  }
  // World Map and Three Isles: the Hill is a territory, and holding it is enough.
  if (worldMapRules.isWorldState(state)) {
    return hillIsland.owner;
  }
  if (!hillIsland.hasDock) {
    return null;
  }

  return hillIsland.owner;
}

function isPlayerNumber(owner: UnitOwner): owner is PlayerNumber {
  return owner === 1 || owner === 2 || owner === 3 || owner === 4;
}

function getPlayerControlledUnits(state: GameState): Unit[] {
  return state.units.filter(
    (unit) =>
      isPlayerNumber(unit.owner) &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );
}

function ensurePiratePoints(state: GameState): void {
  state.piratePoints = state.piratePoints ?? { 1: 0, 2: 0, 3: 0, 4: 0 };
}

function awardPirateKillPoint(state: GameState, player: PlayerNumber): void {
  ensurePiratePoints(state);
  const piratePoints = state.piratePoints!;
  piratePoints[player] += 1;
  state.log.push(`Player ${player} destroyed a pirate ship and earned 1 Pirate Point (${piratePoints[player]}/10).`);
}

function removeExistingPirates(state: GameState): void {
  state.units = state.units.filter((unit) => unit.type !== 'pirate');
}

function getDriftableIcebergs(state: GameState): Unit[] {
  return state.units.filter(
    (unit) =>
      unit.type === 'iceberg' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );
}

export function resolveArcticIcebergDrift(state: GameState): GameState {
  const nextState = cloneGameState(state);
  const icebergs = getDriftableIcebergs(nextState);

  icebergs.forEach((iceberg) => {
    const candidates = [
      { row: iceberg.row - 1, col: iceberg.col },
      { row: iceberg.row + 1, col: iceberg.col },
      { row: iceberg.row, col: iceberg.col - 1 },
      { row: iceberg.row, col: iceberg.col + 1 },
    ].filter((candidate) => {
      if (
        candidate.row < 0 ||
        candidate.col < 0 ||
        candidate.row >= nextState.grid.length ||
        candidate.col >= nextState.grid[0].length
      ) {
        return false;
      }

      if (nextState.grid[candidate.row][candidate.col] !== 0) {
        return false;
      }

      if (nextState.shipyards?.some((shipyard) => shipyard.row === candidate.row && shipyard.col === candidate.col)) {
        return false;
      }

      if (nextState.flags?.some((flag) => !flag.carriedByUnitId && flag.row === candidate.row && flag.col === candidate.col)) {
        return false;
      }

      return !getTileUnits(nextState, candidate.row, candidate.col).some((unit) => unit.id !== iceberg.id);
    });

    if (candidates.length === 0) {
      return;
    }

    const destination = candidates[Math.floor(Math.random() * candidates.length)];
    iceberg.row = destination.row;
    iceberg.col = destination.col;
  });

  return nextState;
}

function getRandomPirateSpawnTile(state: GameState): { row: number; col: number } | null {
  const candidates: Array<{ row: number; col: number }> = [];

  for (let row = 0; row < state.grid.length; row += 1) {
    for (let col = 0; col < state.grid[row].length; col += 1) {
      if (state.grid[row][col] !== 0) {
        continue;
      }

      if (getTileUnits(state, row, col).length > 0) {
        continue;
      }

      candidates.push({ row, col });
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}

function getPirateTargetDistance(pirate: Unit, target: Unit): number {
  return manhattanDistance(pirate.row, pirate.col, target.row, target.col);
}

function getPirateTargets(state: GameState): Unit[] {
  return getPlayerControlledUnits(state).filter(
    (unit) => unit.type !== 'dock' && unit.type !== 'tower' && unit.type !== 'mine' && unit.type !== 'iceberg',
  );
}

function getNearestPirateTarget(state: GameState, pirate: Unit): Unit | null {
  const targets = getPirateTargets(state);
  if (targets.length === 0) {
    return null;
  }

  return [...targets].sort((a, b) => {
    const distanceDelta = getPirateTargetDistance(pirate, a) - getPirateTargetDistance(pirate, b);
    if (distanceDelta !== 0) {
      return distanceDelta;
    }

    return a.hp - b.hp;
  })[0] ?? null;
}

function getPirateAttackTarget(state: GameState, pirate: Unit): Unit | null {
  const range = getAttackRange(pirate);
  const targets = getPirateTargets(state).filter(
    (unit) =>
      canAttackTarget(pirate, unit, state) &&
      manhattanDistance(pirate.row, pirate.col, unit.row, unit.col) <= range,
  );

  if (targets.length === 0) {
    return null;
  }

  return targets.sort((a, b) => {
    const distanceDelta = getPirateTargetDistance(pirate, a) - getPirateTargetDistance(pirate, b);
    if (distanceDelta !== 0) {
      return distanceDelta;
    }

  return a.hp - b.hp;
  })[0] ?? null;
}

function movePirateDirectly(state: GameState, pirateId: string, row: number, col: number): GameState {
  const nextState = cloneGameState(state);
  const pirate = nextState.units.find((unit) => unit.id === pirateId);
  if (!pirate) {
    return nextState;
  }

  const originRow = pirate.row;
  const originCol = pirate.col;
  pirate.facingDegrees = getMovementFacingDegrees(originRow, originCol, row, col);
  pirate.row = row;
  pirate.col = col;
  pirate.movedThisTurn = true;
  pirate.hasActed = false;

  nextState.log.push(
    `Player ${pirate.owner} ${pirate.type} moved from (${originRow}, ${originCol}) to (${row}, ${col}).`,
  );

  resolveMineTriggerAtTile(nextState, row, col, [pirate]);
  updateWinner(nextState);
  return nextState;
}

export function resolvePirateAttackDirectly(state: GameState, pirateId: string, targetId: string): GameState {
  const nextState = cloneGameState(state);
  const pirate = nextState.units.find((unit) => unit.id === pirateId);
  const target = nextState.units.find((unit) => unit.id === targetId);

  if (!pirate || !target) {
    return nextState;
  }

  const totalAttackDice = getAttackDice(pirate, target, nextState);
  let totalDamage = 0;
  nextState.log.push(
    `Player ${pirate.owner} ${pirate.type} attacks Player ${target.owner} ${target.type} with ${totalAttackDice} ${totalAttackDice === 1 ? 'die' : 'dice'}.`,
  );

  const attackHitChance = getAttackHitChance(pirate, target);
  for (let i = 0; i < totalAttackDice; i += 1) {
    const roll = Math.random();
    const isHit = roll >= attackHitChance;
    if (isHit) {
      totalDamage += 1;
    } else {
      queueMissTileEffect(nextState, target.row, target.col);
    }
    nextState.log.push(`Attack roll ${i + 1}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);
  }

  const targetHpBeforeAttack = target.hp;

  // The escort rule, as for every other attack: destroyers on the target's tile soak the
  // hits one at a time while afloat; whatever they can't take goes on to the target.
  const damageForTarget = navalExtras.soakHitsWithEscorts(nextState, target, totalDamage, {
    includeTarget: true,
    onAbsorb: (escort: Unit, count: number) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} damage.`),
  });

  if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
    target.hp -= damageForTarget;
  }

  nextState.log.push(
    `Player ${pirate.owner} ${pirate.type} attacked Player ${target.owner} ${target.type} for ${Math.max(0, targetHpBeforeAttack - Math.max(0, target.hp))} damage.`,
  );

  if (target.hp <= 0) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  const survivingTarget = nextState.units.find((unit) => unit.id === targetId);
  const canCounterattack = isOrthogonallyAdjacent(pirate.row, pirate.col, target.row, target.col);
  const noCounterattack =
    !survivingTarget ||
    !canUnitCounterattackAgainst(target, pirate, nextState) ||
    !canCounterattack;

  if (noCounterattack) {
    if (survivingTarget) {
      nextState.log.push(canCounterattack ? 'Counterattack: none.' : 'Counterattack: none (attacker out of range).');
    } else {
      nextState.log.push('Counterattack: defender destroyed.');
    }
  } else {
    const counterRoll = Math.random();
    const counterHit = counterRoll >= getCounterattackHitChance(target, nextState);
    const updatedPirate = nextState.units.find((unit) => unit.id === pirateId);
    nextState.log.push(`Counterattack roll: ${counterHit ? 'hit' : 'miss'} (${counterRoll.toFixed(2)}).`);

    if (counterHit && updatedPirate) {
      if (consumeAircraftFlareIfNeeded(nextState, updatedPirate, 1)) {
        nextState.log.push(
          `Counterattack: Player ${target.owner} ${target.type} forced Player ${updatedPirate.owner} ${updatedPirate.type} to burn flares.`,
        );
      } else {
        updatedPirate.hp -= 1;
        nextState.log.push(
          `Counterattack: Player ${target.owner} ${target.type} hit Player ${updatedPirate.owner} ${updatedPirate.type} for 1 damage.`,
        );
        if (updatedPirate.hp <= 0) {
          nextState.log.push(`Player ${updatedPirate.owner} ${updatedPirate.type} was destroyed by counterattack.`);
        }
      }
    } else {
      queueMissTileEffect(nextState, pirate.row, pirate.col);
      nextState.log.push('Counterattack: miss.');
    }

    removeDestroyedUnits(nextState);
  }

  const survivingPirate = nextState.units.find((unit) => unit.id === pirateId);
  if (survivingPirate) {
    survivingPirate.attackedThisTurn = true;
    survivingPirate.hasActed = Boolean(survivingPirate.movedThisTurn);
  }

  updateWinner(nextState);
  return nextState;
}

function resolveSinglePirateAction(state: GameState, pirateId: string): GameState {
  let nextState = state;
  let activePirate = nextState.units.find((unit) => unit.id === pirateId);
  if (!activePirate) {
    return nextState;
  }

  let target = getPirateAttackTarget(nextState, activePirate);
  if (target) {
    return resolvePirateAttackDirectly(nextState, activePirate.id, target.id);
  }

  const nearestTarget = getNearestPirateTarget(nextState, activePirate);
  if (!nearestTarget) {
    return nextState;
  }

  const validMoves = getValidMoves(activePirate, nextState);
  if (validMoves.length > 0) {
    validMoves.sort((a, b) => {
      const aDistance = manhattanDistance(a[0], a[1], nearestTarget.row, nearestTarget.col);
      const bDistance = manhattanDistance(b[0], b[1], nearestTarget.row, nearestTarget.col);
      if (aDistance !== bDistance) {
        return aDistance - bDistance;
      }

      return manhattanDistance(a[0], a[1], activePirate!.row, activePirate!.col) -
        manhattanDistance(b[0], b[1], activePirate!.row, activePirate!.col);
    });

    const [moveRow, moveCol] = validMoves[0];
    nextState = movePirateDirectly(nextState, activePirate.id, moveRow, moveCol);
  }

  activePirate = nextState.units.find((unit) => unit.id === pirateId);
  if (!activePirate) {
    return nextState;
  }

  target = getPirateAttackTarget(nextState, activePirate);
  if (target) {
    return resolvePirateAttackDirectly(nextState, activePirate.id, target.id);
  }

  return nextState;
}

const MAX_ACTIVE_PIRATES = 6;

function resolvePirateTurn(state: GameState): GameState {
  try {
    let nextState = cloneGameState(state);

    if (getPlayerControlledUnits(nextState).length === 0) {
      return nextState;
    }

    // Cap the pirate fleet so a side that loses its ships can rebuild instead of being swarmed forever.
    const livePirates = nextState.units.filter((unit) => unit.type === 'pirate').length;
    if (livePirates < MAX_ACTIVE_PIRATES) {
      const spawnTile = getRandomPirateSpawnTile(nextState);
      if (!spawnTile) {
        nextState.log.push('Pirate Killer: no open water tile was available for a pirate spawn.');
        return nextState;
      }

      const pirate = createUnitFromRules(nextState, 'pirate', 'pirate', spawnTile.row, spawnTile.col, false);
      nextState.units.push(pirate);
      nextState.log.push(`A pirate ship appeared at (${spawnTile.row}, ${spawnTile.col}).`);
    }

    try {
      const pirateIds = nextState.units
        .filter((unit) => unit.type === 'pirate' && !unit.dockedOnCarrierId && !unit.transportedByUnitId)
        .map((unit) => unit.id);

      for (const pirateId of pirateIds) {
        nextState = resolveSinglePirateAction(nextState, pirateId);
        if (nextState.winner) {
          return nextState;
        }
      }

      return nextState;
    } catch (error) {
      console.error('Pirate Killer pirate action failed', error);
      nextState.log.push('Pirate Killer: pirate ship appeared but could not complete its action.');
      return nextState;
    }
  } catch (error) {
    console.error('Pirate Killer turn failed', error);
    const fallbackState = cloneGameState(state);
    fallbackState.log.push('Pirate Killer: pirate turn was skipped due to a setup error.');
    return fallbackState;
  }
}

function logHillControlTransition(previousState: GameState, nextState: GameState): void {
  if (!isKingOfTheHillMode(nextState) || !nextState.hill) {
    return;
  }

  const previousController = getHillController(previousState);
  const nextController = getHillController(nextState);

  if (previousController === nextController) {
    return;
  }

  if (previousController && !nextController) {
    nextState.log.push(`Player ${previousController} lost control of the Hill.`);
    return;
  }

  if (!previousController && nextController) {
    nextState.log.push(`Player ${nextController} captured the Hill.`);
    return;
  }

  if (previousController && nextController) {
    nextState.log.push(`Player ${previousController} lost control of the Hill.`);
    nextState.log.push(`Player ${nextController} captured the Hill.`);
  }
}

function isEligibleFlagCarrier(unit: Unit): boolean {
  return !unit.isAircraft && !unitRules[unit.type]?.isStructure;
}

function canUnitSplitMove(unit: Unit): boolean {
  return Boolean(unitRules[unit.type]?.canSplitMove);
}

function canUnitTransportSeal(unit: Unit): boolean {
  return (unitRules[unit.type]?.sealCapacity ?? 0) > 0;
}

function getMarineCapacity(unit: Unit): number {
  return unitRules[unit.type]?.marineCapacity ?? 0;
}

function canUnitTransportMarine(unit: Unit): boolean {
  return getMarineCapacity(unit) > 0;
}

function getTransportedSealForUnit(state: GameState, unitId: string): Unit | undefined {
  return state.units.find((unit) => unit.type === 'seal' && unit.transportedByUnitId === unitId);
}

function isSubmergedSubmarine(unit: Unit | undefined): boolean {
  return Boolean(unit && unit.type === 'submarine' && unit.submerged);
}

function isUnitEmbarkedOnSubmergedSubmarine(state: GameState, unit: Unit | undefined): boolean {
  if (!unit?.transportedByUnitId) {
    return false;
  }

  const transport = state.units.find((candidate) => candidate.id === unit.transportedByUnitId);
  return isSubmergedSubmarine(transport);
}

function getSealActionUnit(state: GameState, actorId: string): { seal: Unit; actingUnit: Unit } | null {
  const actor = state.units.find((unit) => unit.id === actorId);
  if (!actor) {
    return null;
  }

  if (actor.type === 'seal') {
    if (isUnitEmbarkedOnSubmergedSubmarine(state, actor)) {
      return null;
    }
    return { seal: actor, actingUnit: actor };
  }

  if (isSubmergedSubmarine(actor)) {
    return null;
  }

  const transportedSeal = getTransportedSealForUnit(state, actor.id);
  if (!transportedSeal) {
    return null;
  }

  return { seal: transportedSeal, actingUnit: actor };
}

function getTransportedMarinesForUnit(state: GameState, unitId: string): Unit[] {
  return state.units.filter(
    (unit) =>
      (unit.type === 'marine' || unit.type === 'marine_raider') &&
      unit.transportedByUnitId === unitId,
  );
}

function getTransportedInfantryCountForUnit(state: GameState, unitId: string): number {
  return getTransportedMarinesForUnit(state, unitId).length + (getTransportedSealForUnit(state, unitId) ? 1 : 0);
}

function getAvailableFriendlyTransportForMarine(
  state: GameState,
  marine: Unit,
  row: number,
  col: number,
): Unit | undefined {
  if (marine.type !== 'marine' && marine.type !== 'marine_raider') {
    return undefined;
  }

  return getTileUnits(state, row, col).find((candidate) => {
    if (candidate.owner !== marine.owner || candidate.id === marine.id || !canUnitTransportMarine(candidate)) {
      return false;
    }

    if (isSubmergedSubmarine(candidate)) {
      return false;
    }

    if (candidate.type === 'swcc') {
      return getTransportedInfantryCountForUnit(state, candidate.id) < 1;
    }

    const transportedMarines = getTransportedMarinesForUnit(state, candidate.id).filter(
      (unit) => unit.id !== marine.id,
    );
    return transportedMarines.length < getMarineCapacity(candidate);
  });
}

function syncTransportedUnitsForCarrier(state: GameState, transport: Unit): void {
  state.units.forEach((unit) => {
    if (unit.transportedByUnitId === transport.id) {
      unit.row = transport.row;
      unit.col = transport.col;
      // A Marine Squad carrying a flag takes it along aboard (the flag sits on its carrier's square).
      const flag = unit.carryingFlagOwner ? (state.flags || []).find((candidate) => candidate.carriedByUnitId === unit.id) : undefined;
      if (flag) {
        flag.row = unit.row;
        flag.col = unit.col;
      }
    }
  });
}

function clearSealTransportLink(state: GameState, seal: Unit): void {
  if (!seal.transportedByUnitId) {
    return;
  }

  const transport = state.units.find((unit) => unit.id === seal.transportedByUnitId);
  if (transport?.carryingSealTeamId === seal.id) {
    transport.carryingSealTeamId = undefined;
  }
  seal.transportedByUnitId = undefined;
}

function releaseFlagFromUnit(state: GameState, unit: Unit): void {
  if (!unit.carryingFlagOwner || !state.flags) {
    return;
  }

  const flag = state.flags.find((candidate) => candidate.carriedByUnitId === unit.id);
  if (flag) {
    flag.carriedByUnitId = undefined;
    flag.row = unit.row;
    flag.col = unit.col;
  }
  unit.carryingFlagOwner = undefined;
}

function infectUnitAndAttachments(state: GameState, unit: Unit, newOwner: PlayerNumber): void {
  const queue = [unit.id];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId || visited.has(currentId)) {
      continue;
    }
    visited.add(currentId);
    const currentUnit = state.units.find((candidate) => candidate.id === currentId);
    if (!currentUnit) {
      continue;
    }

    releaseFlagFromUnit(state, currentUnit);
    currentUnit.owner = newOwner;
    currentUnit.hp = currentUnit.maxHp;
    currentUnit.cargo = 0;
    currentUnit.submerged = false;
    currentUnit.hasActed = true;
    currentUnit.movedThisTurn = true;
    currentUnit.attackedThisTurn = true;
    currentUnit.repairedThisTurn = false;
    currentUnit.remainingMove = undefined;
    // Spent for the rest of this turn, aircraft and split-move units too: their strikes are counted
    // by aircraftActionsUsed / aircraftActionStage, not attackedThisTurn, so a fresh count let a
    // unit that had just turned strike (and then fly on) in the same turn. The turn start resets these.
    currentUnit.aircraftActionStage = canUnitSplitMove(currentUnit) ? 'attacked' : undefined;
    currentUnit.aircraftActionsUsed = currentUnit.isAircraft ? getAircraftAttackLimit(currentUnit) : 0;
    currentUnit.convoyAttackBonus = false;

    state.units.forEach((candidate) => {
      if (
        candidate.dockedOnCarrierId === currentId ||
        candidate.transportedByUnitId === currentId ||
        candidate.bridgeForUnitId === currentId
      ) {
        queue.push(candidate.id);
      }
    });
  }
}

function infectTargetIfZombieKill(state: GameState, attacker: Unit | undefined, target: Unit): boolean {
  if (!attacker || !isZombieOwner(state, attacker.owner) || target.hp > 0 || !canZombieInfectUnit(target)) {
    return false;
  }

  infectUnitAndAttachments(state, target, attacker.owner);
  return true;
}

function resolveSealPickup(state: GameState, movedUnits: Unit[]): void {
  if (movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if (!canUnitTransportSeal(unit) || unit.carryingSealTeamId) {
    return;
  }

  if (isSubmergedSubmarine(unit)) {
    return;
  }

  const looseSeal = state.units.find(
    (candidate) =>
      candidate.type === 'seal' &&
      !candidate.transportedByUnitId &&
      candidate.owner === unit.owner &&
      candidate.row === unit.row &&
      candidate.col === unit.col &&
      candidate.id !== unit.id,
  );

  if (!looseSeal) {
    return;
  }

  if (unit.type === 'swcc' && getTransportedInfantryCountForUnit(state, unit.id) >= 1) {
    return;
  }

  looseSeal.transportedByUnitId = unit.id;
  looseSeal.row = unit.row;
  looseSeal.col = unit.col;
  unit.carryingSealTeamId = looseSeal.id;
  state.log.push(`Player ${unit.owner} ${unit.type} picked up a SEAL Team.`);
}

function resolveMarineEmbark(state: GameState, movedUnits: Unit[]): void {
  if (movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if ((unit.type === 'marine' || unit.type === 'marine_raider') && !unit.transportedByUnitId) {
    const transport = getAvailableFriendlyTransportForMarine(state, unit, unit.row, unit.col);
    if (!transport) {
      return;
    }

    unit.transportedByUnitId = transport.id;
    unit.row = transport.row;
    unit.col = transport.col;
    state.log.push(`Player ${unit.owner} ${unit.type === 'marine_raider' ? 'Marine Raiders' : 'Marine Squad'} boarded ${transport.type}.`);
    return;
  }

  if (!canUnitTransportMarine(unit) || unit.dockedOnCarrierId || unit.transportedByUnitId) {
    return;
  }

  if (isSubmergedSubmarine(unit)) {
    return;
  }

  const availableSlots = unit.type === 'swcc'
    ? Math.max(0, 1 - getTransportedInfantryCountForUnit(state, unit.id))
    : getMarineCapacity(unit) - getTransportedMarinesForUnit(state, unit.id).length;
  if (availableSlots <= 0) {
    return;
  }

  const looseMarines = state.units.filter(
    (candidate) =>
      (candidate.type === 'marine' || candidate.type === 'marine_raider') &&
      !candidate.transportedByUnitId &&
      candidate.owner === unit.owner &&
      candidate.row === unit.row &&
      candidate.col === unit.col &&
      candidate.id !== unit.id,
  );

  const boarded = looseMarines.slice(0, availableSlots);
  boarded.forEach((marine) => {
    marine.transportedByUnitId = unit.id;
    marine.row = unit.row;
    marine.col = unit.col;
  });

  if (boarded.length > 0) {
    state.log.push(
      `Player ${unit.owner} ${unit.type} picked up ${boarded.length} infantry unit${boarded.length === 1 ? '' : 's'}.`,
    );
  }
}

function resolveAircraftEmbark(state: GameState, movedUnits: Unit[]): void {
  if (movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if (!unit.isAircraft || unit.type === 'helicopter' || unit.dockedOnCarrierId) {
    return;
  }

  const host = getAvailableFriendlyCarrierForAircraft(state, unit, unit.row, unit.col);
  if (!host) {
    return;
  }

  unit.dockedOnCarrierId = host.id;
  unit.row = host.row;
  unit.col = host.col;
  state.log.push(`Player ${unit.owner} ${unit.type} landed on ${host.type}.`);
}

export function autoLoadLooseSealsForPlayer(state: GameState, player: PlayerNumber): void {
  for (let index = state.units.length - 1; index >= 0; index -= 1) {
    const unit = state.units[index];
    if (
      unit.owner !== player ||
      !canUnitTransportSeal(unit) ||
      unit.carryingSealTeamId ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId
    ) {
      continue;
    }

    const looseSeal = state.units.find(
      (candidate) =>
        candidate.type === 'seal' &&
        !candidate.transportedByUnitId &&
        candidate.owner === unit.owner &&
        candidate.row === unit.row &&
        candidate.col === unit.col &&
        candidate.id !== unit.id,
    );

    if (!looseSeal) {
      continue;
    }

    if (unit.type === 'swcc' && getTransportedInfantryCountForUnit(state, unit.id) >= 1) {
      continue;
    }

    looseSeal.transportedByUnitId = unit.id;
    looseSeal.row = unit.row;
    looseSeal.col = unit.col;
    unit.carryingSealTeamId = looseSeal.id;
    state.log.push(`Player ${unit.owner} ${unit.type} auto-loaded a SEAL Team at turn start.`);
  }
}

export function autoLoadLooseMarinesForPlayer(state: GameState, player: PlayerNumber): void {
  for (let index = state.units.length - 1; index >= 0; index -= 1) {
    const unit = state.units[index];
    if (
      unit.owner !== player ||
      !canUnitTransportMarine(unit) ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId
    ) {
      continue;
    }

    if (isSubmergedSubmarine(unit)) {
      continue;
    }

    const availableSlots = unit.type === 'swcc'
      ? Math.max(0, 1 - getTransportedInfantryCountForUnit(state, unit.id))
      : getMarineCapacity(unit) - getTransportedMarinesForUnit(state, unit.id).length;
    if (availableSlots <= 0) {
      continue;
    }

    const looseMarines = state.units.filter(
      (candidate) =>
        (candidate.type === 'marine' || candidate.type === 'marine_raider') &&
        !candidate.transportedByUnitId &&
        candidate.owner === unit.owner &&
        candidate.row === unit.row &&
        candidate.col === unit.col &&
        candidate.id !== unit.id,
    );

    const boarded = looseMarines.slice(0, availableSlots);
    boarded.forEach((marine) => {
      marine.transportedByUnitId = unit.id;
      marine.row = unit.row;
      marine.col = unit.col;
    });

    if (boarded.length > 0) {
      state.log.push(
        `Player ${unit.owner} ${unit.type} auto-loaded ${boarded.length} infantry unit${boarded.length === 1 ? '' : 's'} at turn start.`,
      );
    }
  }
}

function autoLoadLooseAircraftForPlayer(state: GameState, player: PlayerNumber): void {
  for (let index = state.units.length - 1; index >= 0; index -= 1) {
    const unit = state.units[index];
    if (
      unit.owner !== player ||
      !unit.isAircraft ||
      unit.type === 'helicopter' ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId
    ) {
      continue;
    }

    if (isSubmergedSubmarine(unit)) {
      continue;
    }

    const host = getAvailableFriendlyCarrierForAircraft(state, unit, unit.row, unit.col);
    if (!host) {
      continue;
    }

    unit.dockedOnCarrierId = host.id;
    unit.row = host.row;
    unit.col = host.col;
    state.log.push(`Player ${unit.owner} ${unit.type} auto-loaded onto ${host.type} at turn start.`);
  }
}

function getFlagForOwner(state: GameState, owner: 1 | 2 | 'engineer'): FlagState | undefined {
  return state.flags?.find((flag) => flag.owner === owner);
}

function getLooseFlagAtTile(state: GameState, row: number, col: number): FlagState | undefined {
  return state.flags?.find(
    (flag) => !flag.carriedByUnitId && flag.row === row && flag.col === col,
  );
}

function resolveFlagInteractions(state: GameState, movedUnits: Unit[]): void {
  if (!isFlagObjectiveMode(state) || movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if (!isEligibleFlagCarrier(unit)) {
    return;
  }

  if (unit.type === 'submarine' && unit.submerged) {
    return;
  }

  if (unit.carryingFlagOwner) {
    const carriedFlag = getFlagForOwner(state, unit.carryingFlagOwner);
    if (carriedFlag) {
      carriedFlag.row = unit.row;
      carriedFlag.col = unit.col;
    }
  } else {
    const looseFlag = getLooseFlagAtTile(state, unit.row, unit.col);
    if (
      looseFlag &&
      getTileUnits(state, unit.row, unit.col).length === 1 &&
      !(
        looseFlag.owner !== 'engineer' &&
        areOwnersAllied(state, looseFlag.owner, unit.owner) &&
        looseFlag.homeRow === looseFlag.row &&
        looseFlag.homeCol === looseFlag.col
      )
    ) {
      unit.carryingFlagOwner = looseFlag.owner;
      looseFlag.carriedByUnitId = unit.id;
      looseFlag.row = unit.row;
      looseFlag.col = unit.col;
      state.log.push(
        looseFlag.owner === 'engineer'
          ? `Player ${unit.owner} ${unit.type} picked up the Engineer flag.`
          : `Player ${unit.owner} ${unit.type} picked up Player ${looseFlag.owner}'s flag.`,
      );
    }
  }

  if (!unit.carryingFlagOwner) {
    return;
  }

  if (isSmearEngineerMode(state)) {
    return;
  }

  // Team games: any shipyard of your side is home, and a teammate's flag goes back to base
  // (it never wins the game), as offline.
  const carriedFlag = getFlagForOwner(state, unit.carryingFlagOwner);
  const shipyards = state.shipyards?.length ? state.shipyards : mapData.shipyards;
  const alliedShipyard = shipyards.find(
    (shipyard) =>
      shipyard.row === unit.row &&
      shipyard.col === unit.col &&
      areOwnersAllied(state, shipyard.player, unit.owner),
  );
  if (!carriedFlag || !alliedShipyard) {
    return;
  }

  if ((carriedFlag.owner === 'engineer' || !areOwnersAllied(state, carriedFlag.owner, unit.owner)) && isPlayerNumber(unit.owner)) {
    state.winner = unit.owner;
    state.log.push(`Player ${unit.owner} returned Player ${carriedFlag.owner}'s flag to their shipyard and wins.`);
    return;
  }

  carriedFlag.carriedByUnitId = undefined;
  carriedFlag.row = carriedFlag.homeRow;
  carriedFlag.col = carriedFlag.homeCol;
  unit.carryingFlagOwner = undefined;
  state.log.push(`Player ${unit.owner} returned their flag to base.`);
}

export function normalizeStructureUnits(state: GameState): GameState {
  const structureTypes = new Set<UnitType>(['dock', 'tower']);

  state.units = state.units.filter((unit) => {
    if (!structureTypes.has(unit.type)) {
      return true;
    }

    const island = getIslandAtCell(state, unit.row, unit.col);

    if (!island || island.owner !== unit.owner) {
      return false;
    }

    return unit.type === 'dock' ? island.hasDock : island.hasTower;
  });

  state.islands.forEach((island) => {
    if (!island.owner) {
      return;
    }

    if (
      island.hasDock &&
      !state.units.some(
        (unit) =>
          unit.type === 'dock' &&
          unit.owner === island.owner &&
          unit.row === island.row &&
          unit.col === island.col,
      )
    ) {
      state.units.push(createUnitFromRules(state, island.owner, 'dock', island.row, island.col, true));
    }

    if (
      island.hasTower &&
      !state.units.some(
        (unit) =>
          unit.type === 'tower' &&
          unit.owner === island.owner &&
          unit.row === island.row &&
          unit.col === island.col,
      )
    ) {
      state.units.push(createUnitFromRules(state, island.owner, 'tower', island.row, island.col, true));
    }
  });

  return state;
}

export function getTileUnits(state: GameState, row: number, col: number): Unit[] {
  return state.units.filter(
    (unit) => unit.row === row && unit.col === col && !unit.dockedOnCarrierId && !unit.transportedByUnitId,
  );
}

function getTeamIdForOwner(state: GameState, owner: UnitOwner): number | null {
  if (!isPlayerNumber(owner)) {
    return null;
  }

  return state.teams?.[owner] ?? owner;
}

function areOwnersAllied(state: GameState, ownerA: UnitOwner, ownerB: UnitOwner): boolean {
  if (ownerA === ownerB) {
    return true;
  }

  if (!isPlayerNumber(ownerA) || !isPlayerNumber(ownerB)) {
    return false;
  }

  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    return zombiePlayers.includes(ownerA) === zombiePlayers.includes(ownerB);
  }

  return getTeamIdForOwner(state, ownerA) === getTeamIdForOwner(state, ownerB);
}

function getTeamMembersForOwner(state: GameState, owner: UnitOwner): PlayerNumber[] {
  if (!isPlayerNumber(owner)) {
    return [];
  }

  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    const ownerIsZombie = zombiePlayers.includes(owner);
    return ([1, 2, 3, 4] as PlayerNumber[]).filter(
      (playerNumber) =>
        state.players[playerNumber] &&
        (zombiePlayers.includes(playerNumber) === ownerIsZombie),
    );
  }

  const teamId = getTeamIdForOwner(state, owner);
  return ([1, 2, 3, 4] as PlayerNumber[]).filter(
    (playerNumber) => state.players[playerNumber] && getTeamIdForOwner(state, playerNumber) === teamId,
  );
}

function isFogWeather(state: GameState): boolean {
  return state.weatherMode === 'foggy' || state.weatherMode === 'stormy';
}

function getUnitRevealRadius(unit: Unit): number {
  // Emissions control: a ship with radar on sees 1 further in fog.
  return Math.max(1, unitRules[unit.type]?.revealRadius ?? 1) + navalExtras.getRadarSightBonus(unit);
}

function canUnitSpotInFog(state: GameState, viewer: Unit): boolean {
  return viewer.hp > 0 && !viewer.dockedOnCarrierId && !viewer.transportedByUnitId && viewer.type !== 'mine' && viewer.type !== 'flag_bridge';
}

/** A ship with radar is spotted from 1 further when lit, 1 closer when silent (always when adjacent). */
function isRadarShipSpotted(state: GameState, viewers: PlayerNumber[], target: Unit): boolean {
  return state.units.some((viewer) =>
    canUnitSpotInFog(state, viewer) &&
    viewers.some((playerNumber) => areOwnersAllied(state, playerNumber, viewer.owner)) &&
    manhattanDistance(viewer.row, viewer.col, target.row, target.col) <= navalExtras.getSpotDistance(getUnitRevealRadius(viewer), target),
  );
}

function isTileWithinDroneReveal(unit: Unit, row: number, col: number): boolean {
  return (Math.abs(unit.row - row) + Math.abs(unit.col - col)) <= getUnitRevealRadius(unit);
}

function hasAlliedSeaGuardianCoverageAtTile(
  state: GameState,
  ownerOrPlayers: UnitOwner | PlayerNumber[],
  row: number,
  col: number,
): boolean {
  const teamMembers = Array.isArray(ownerOrPlayers)
    ? ownerOrPlayers
    : getTeamMembersForOwner(state, ownerOrPlayers);

  if (teamMembers.length === 0) {
    return false;
  }

  return state.units.some((unit) =>
    unit.type === 'drone' &&
    unit.hp > 0 &&
    !unit.dockedOnCarrierId &&
    !unit.transportedByUnitId &&
    teamMembers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)) &&
    isTileWithinDroneReveal(unit, row, col),
  );
}

function getFogRevealTileKeysForOwner(state: GameState, owner: UnitOwner): Set<string> {
  const revealed = new Set<string>();
  const teamMembers = getTeamMembersForOwner(state, owner);
  if (!isFogWeather(state) || teamMembers.length === 0) {
    return revealed;
  }

  state.units.forEach((unit) => {
    if (
      !teamMembers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)) ||
      unit.hp <= 0 ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId ||
      unit.type === 'mine' ||
      unit.type === 'flag_bridge'
    ) {
      return;
    }

    const revealRadius = getUnitRevealRadius(unit);
    for (let rowDelta = -revealRadius; rowDelta <= revealRadius; rowDelta += 1) {
      for (let colDelta = -revealRadius; colDelta <= revealRadius; colDelta += 1) {
        if ((Math.abs(rowDelta) + Math.abs(colDelta)) > revealRadius) {
          continue;
        }
        const row = unit.row + rowDelta;
        const col = unit.col + colDelta;
        if (row < 0 || col < 0 || row >= state.grid.length || col >= state.grid[0].length) {
          continue;
        }
        revealed.add(`${row},${col}`);
      }
    }
  });

  return revealed;
}

export function isUnitVisibleToOwner(state: GameState, owner: UnitOwner, unit: Unit): boolean {
  if (!isFogWeather(state)) {
    return true;
  }

  if (areOwnersAllied(state, owner, unit.owner)) {
    return true;
  }

  if (hasAlliedSeaGuardianCoverageAtTile(state, owner, unit.row, unit.col)) {
    return true;
  }

  if (isAircraftUnderCruiserRadar(state, owner, unit)) {
    return true;
  }

  if (navalExtras.hasShipRadar(unit)) {
    return isRadarShipSpotted(state, getTeamMembersForOwner(state, owner), unit);
  }

  return getFogRevealTileKeysForOwner(state, owner).has(`${unit.row},${unit.col}`);
}

/** An air-defense cruiser on owner's side has this aircraft on radar (stealth included). */
function isAircraftUnderCruiserRadar(state: GameState, owner: UnitOwner, unit: Unit): boolean {
  return Boolean(unit?.isAircraft) &&
    navalExtras.hasCruiserRadarCoverage(state, (cruiser) => areOwnersAllied(state, cruiser.owner, owner), unit.row, unit.col);
}

export function getDockedAircraftForCarrier(state: GameState, carrierId: string): Unit[] {
  return state.units.filter((unit) => unit.dockedOnCarrierId === carrierId);
}

function getCarrierAircraftCapacity(carrier: Unit): number {
  return unitRules[carrier.type]?.aircraftCapacity ?? 0;
}

function getTransportableAircraftTypes(carrier: Unit): UnitType[] {
  return unitRules[carrier.type]?.carriedAircraftTypes ?? [];
}

function getAircraftActionsUsed(unit: Unit): number {
  return unit.isAircraft ? unit.aircraftActionsUsed ?? 0 : 0;
}

function getAircraftAttackLimit(unit: Unit): number {
  if (!unit.isAircraft) {
    return 0;
  }

  return unit.type === 'stealth_bomber' ? 1 : 2;
}

function getAircraftMoveActionCost(unit: Unit, isLanding: boolean): number {
  if (!unit.isAircraft) {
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

function canAircraftSpendActionsForMove(unit: Unit, isLanding: boolean): boolean {
  return getAircraftActionsUsed(unit) + getAircraftMoveActionCost(unit, isLanding) <= 2;
}

function getAvailableFriendlyCarrierForAircraft(
  state: GameState,
  aircraft: Unit,
  row: number,
  col: number,
): Unit | undefined {
  if (!aircraft.isAircraft) {
    return undefined;
  }

  if (!canAircraftSpendActionsForMove(aircraft, true)) {
    return undefined;
  }

  return getTileUnits(state, row, col).find((unit) => {
    if (unit.owner !== aircraft.owner) {
      return false;
    }

    const capacity = getCarrierAircraftCapacity(unit);
    if (capacity <= 0) {
      return false;
    }

    if (!getTransportableAircraftTypes(unit).includes(aircraft.type)) {
      return false;
    }

    const dockedAircraft = getDockedAircraftForCarrier(state, unit.id).filter(
      (candidate) => candidate.id !== aircraft.id,
    );

    return dockedAircraft.length < capacity;
  });
}

function getAvailableFriendlyCarrierForAircraftGroup(
  state: GameState,
  aircraftGroup: Unit[],
  row: number,
  col: number,
): Unit | undefined {
  if (aircraftGroup.length === 0 || !aircraftGroup.every((unit) => unit.isAircraft)) {
    return undefined;
  }

  if (!aircraftGroup.every((unit) => canAircraftSpendActionsForMove(unit, true))) {
    return undefined;
  }

  const owner = aircraftGroup[0].owner;
  const carriedTypes = new Set(aircraftGroup.map((unit) => unit.type));

  return getTileUnits(state, row, col).find((unit) => {
    if (unit.owner !== owner) {
      return false;
    }

    const capacity = getCarrierAircraftCapacity(unit);
    if (capacity <= 0) {
      return false;
    }

    const allowedTypes = getTransportableAircraftTypes(unit);
    for (const type of carriedTypes) {
      if (!allowedTypes.includes(type)) {
        return false;
      }
    }

    const groupIds = new Set(aircraftGroup.map((aircraft) => aircraft.id));
    const dockedAircraft = getDockedAircraftForCarrier(state, unit.id).filter(
      (candidate) => !groupIds.has(candidate.id),
    );

    return dockedAircraft.length + aircraftGroup.length <= capacity;
  });
}

export function getMovementAllowance(unit: Unit): number {
  return movement.getUnitMovementAllowance(unit, unitRules);
}

function getFriendlyFrigateAuraUnit(state: GameState, unit: Unit): Unit | undefined {
  return getTileUnits(state, unit.row, unit.col).find(
    (candidate) => candidate.owner === unit.owner && candidate.hp > 0 && candidate.type === 'frigate',
  );
}

export function getAttackRange(unit: Unit, target?: Unit, state?: GameState): number {
  const territoryRange = worldMapRules.getTerritoryAttackRange(unit, target, state);
  // Emissions control: radar on/off shifts ship gun range.
  return Math.max(territoryRange ?? 0, navalExtras.applyRadarToGunRange(getBaseAttackRange(unit, target, state), unit, target));
}

function getBaseAttackRange(unit: Unit, target?: Unit, state?: GameState): number {
  const rule = unitRules[unit.type];
  const rangeAura = state && getFriendlyFrigateAuraUnit(state, unit) ? 1 : 0;

  if (unit.type === 'amphibious' && target && state) {
    const targetTerrain = state.grid[target.row]?.[target.col] === 1 ? 'island' : 'water';
    const baseRange = targetTerrain === 'island'
      ? rule?.landAttackRange ?? 0
      : rule?.waterAttackRange ?? 0;
    return baseRange + rangeAura;
  }

  return (rule?.range ?? 0) + rangeAura;
}

export function canTargetUnit(attacker: Unit, target: Unit, state?: GameState): boolean {
  const rule = unitRules[attacker.type];
  const targetRule = unitRules[target.type];
  const targetDistance = manhattanDistance(attacker.row, attacker.col, target.row, target.col);
  const droneCoverage = state ? hasAlliedSeaGuardianCoverageAtTile(state, attacker.owner, target.row, target.col) : false;

  if (attacker.type === 'iceberg' || target.type === 'iceberg' || target.type === 'mine') {
    return false;
  }

  if (target.dockedOnCarrierId || target.transportedByUnitId) {
    return false;
  }

  if (target.type === 'submarine' && target.submerged) {
    if (!droneCoverage) {
      return false;
    }
    if (rule?.canAttackSub === false) {
      return false;
    }
    if (targetDistance > 1) {
      return false;
    }
  }

  // Never an ally (team games, zombie mode), as in the client engine. Without this, an online
  // battleship's line salvo or a B-2's spread hit a teammate's ships that the same shot offline spares.
  if (state && areOwnersAllied(state, attacker.owner, target.owner)) {
    return false;
  }

  if (state && !isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (target.isAircraft && rule?.canAttackAir === false) {
    return false;
  }

  if (target.type === 'submarine' && !target.submerged && rule?.canAttackSub === false) {
    return false;
  }

  const ignoreStealthRestriction =
    (droneCoverage &&
    ((target.type !== 'submarine') || !target.submerged)) ||
    Boolean(state && isAircraftUnderCruiserRadar(state, attacker.owner, target));

  if (targetRule?.stealthAdjacentOnly && !ignoreStealthRestriction) {
    if (target.type !== 'flag_bridge' && rule?.canAttackSub === false) {
      return false;
    }
    if (targetDistance > 1) {
      return false;
    }
  }
  if (state && isZombieOwner(state, attacker.owner) && targetDistance > 1) {
    return false;
  }
  return true;
}

export function isDockProtectedByTower(target: Unit, state: GameState): boolean {
  if (target.type !== 'dock') {
    return false;
  }

  const island = getIslandAtCell(state, target.row, target.col);

  if (!island) {
    return false;
  }

  return (
    island.hasTower ||
    state.units.some(
      (unit) =>
        unit.owner === target.owner &&
        unit.type === 'tower' &&
        unit.row === target.row &&
        unit.col === target.col,
    )
  );
}

export function canAttackTarget(attacker: Unit, target: Unit, state: GameState): boolean {
  if (isUnitEmbarkedOnSubmergedSubmarine(state, attacker)) {
    return false;
  }
  // World map troop battles follow Risk: you need an army to attack from (one stays).
  if (worldMapRules.isRiskBattle(attacker, target, state) && !worldMapRules.canRiskAttack(state, attacker, target, areOwnersAllied)) {
    return false;
  }
  // World map: docks change hands with the land; only aircraft and ships can destroy one.
  if (target.type === 'dock' && worldMapRules.isWorldState(state) && worldMapRules.isFootTroop(attacker)) {
    return false;
  }
  return canTargetUnit(attacker, target, state) && !isDockProtectedByTower(target, state);
}

function getAttackDice(unit: Unit, target?: Unit, state?: GameState): number {
  const base = getBaseAttackDice(unit, target, state);
  // Veterans: +1 die at 3 kills, +2 at 6 (only for units that roll dice at all).
  // An F-35's sensor link on the target: +1 die for every friendly attacker this turn.
  const link = base > 0 && target && state ? navalExtras.getSensorLinkBonus(state, unit, target, (a, b) => areOwnersAllied(state, a, b)) : 0;
  return base > 0 ? base + navalExtras.getVeteranDiceBonus(unit) + link : base;
}

function getBaseAttackDice(unit: Unit, target?: Unit, state?: GameState): number {
  const rule = unitRules[unit.type];

  if (unit.type === 'amphibious') {
    if (target && state) {
      const targetTerrain = state.grid[target.row]?.[target.col] === 1 ? 'island' : 'water';
      return targetTerrain === 'island'
        ? rule?.landAttackDice ?? 0
        : rule?.waterAttackDice ?? 0;
    }

    return Math.max(rule?.landAttackDice ?? 0, rule?.waterAttackDice ?? 0);
  }

  // Air-defense cruiser: more dice against aircraft.
  let attackDice = target?.isAircraft && rule?.antiAirDice ? rule.antiAirDice : rule?.attackDice ?? 0;
  if ((unit.convoyAttackBonus || hasAdmiralAttackAura(state, unit)) && isNavalShipType(unit)) {
    attackDice += 1;
  }

  return attackDice;
}

export function canUnitInitiateManualAttack(unit: Unit): boolean {
  if (unit.dockedOnCarrierId) {
    return false;
  }

  if (unit.type === 'submarine' && unit.submerged) {
    return false;
  }

  if (unit.isAircraft) {
    return getAttackDice(unit) > 0 && getAircraftActionsUsed(unit) < getAircraftAttackLimit(unit);
  }

  if (canUnitSplitMove(unit)) {
    return getAttackDice(unit) > 0 && unit.aircraftActionStage !== 'attacked';
  }

  return getAttackDice(unit) > 0 && !unit.attackedThisTurn;
}

function getCounterattackHitChance(defender: Unit, state: GameState): number {
  if (getFriendlyFrigateAuraUnit(state, defender)) {
    return unitRules.frigate?.grantsCounterattackHitChance ?? 0.3;
  }

  return config.counterattackHitChance;
}

function canUnitUseTorpedo(unit: Unit): boolean {
  return Boolean(
    unit &&
      unit.torpedoLoaded &&
      (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
      !unit.attackedThisTurn,
  );
}

function canUnitUseTomahawk(unit: Unit): boolean {
  return Boolean(
    unit &&
      (unit.tomahawkCharges ?? 0) > 0 &&
      (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
      !unit.attackedThisTurn,
  );
}

function canUnitUseMine(unit: Unit): boolean {
  return Boolean(
    unit &&
      unit.mineLoaded &&
      (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
      !unit.attackedThisTurn,
  );
}

export function setSubmarineSubmerged(state: GameState, unitId: string, submerged: boolean): GameState {
  const nextState = cloneGameState(state);
  const submarine = nextState.units.find((unit) => unit.id === unitId);

  if (!submarine || submarine.type !== 'submarine' || Boolean(submarine.submerged) === submerged) {
    return nextState;
  }

  if (submerged && submarine.carryingFlagOwner) {
    return nextState;
  }

  submarine.submerged = submerged;
  submarine.attackedThisTurn = true;
  submarine.hasActed = Boolean(submarine.movedThisTurn);

  nextState.log.push(
    `Player ${submarine.owner} ${submerged ? 'submerged' : 'resurfaced'} a submarine at (${submarine.row}, ${submarine.col}).`,
  );

  return nextState;
}

/**
 * Emissions control: switch a ship's radar. Free (no move or attack used) but
 * only once per ship per turn. Not logged, so a silent ship gives nothing away.
 */
export function setShipRadar(state: GameState, unitId: string, on: boolean): { state: GameState; error?: string } {
  const nextState = cloneGameState(state);
  const ship = nextState.units.find((unit) => unit.id === unitId);
  if (!ship || !navalExtras.hasShipRadar(ship) || ship.hp <= 0) {
    return { state, error: 'That ship has no radar.' };
  }
  if (navalExtras.isRadarOn(ship) === on) {
    return { state, error: on ? 'Radar is already on.' : 'Radar is already off.' };
  }
  if (!navalExtras.canSwitchRadar(nextState, ship)) {
    return { state, error: 'Radar can only be switched once per turn.' };
  }
  navalExtras.setRadar(nextState, ship, on);
  return { state: nextState };
}

export function setHelicopterLanded(state: GameState, unitId: string, landed: boolean): GameState {
  const nextState = cloneGameState(state);
  const helicopter = nextState.units.find((unit) => unit.id === unitId);

  if (!helicopter || helicopter.type !== 'helicopter' || Boolean(helicopter.dockedOnCarrierId) === landed) {
    return nextState;
  }

  const actionsUsed = getAircraftActionsUsed(helicopter);
  if (actionsUsed >= 2) {
    return nextState;
  }

  if (landed) {
    const host = getAvailableFriendlyCarrierForAircraft(
      nextState,
      helicopter,
      helicopter.row,
      helicopter.col,
    );
    if (!host) {
      return nextState;
    }

    helicopter.dockedOnCarrierId = host.id;
    helicopter.row = host.row;
    helicopter.col = host.col;
    helicopter.aircraftActionsUsed = actionsUsed + 1;
    helicopter.hasActed = true;
    helicopter.remainingMove = undefined;
    helicopter.aircraftActionStage = undefined;
    nextState.log.push(
      `Player ${helicopter.owner} landed a helicopter on ${host.type} at (${host.row}, ${host.col}).`,
    );
    return nextState;
  }

  const host = nextState.units.find((unit) => unit.id === helicopter.dockedOnCarrierId);
  helicopter.dockedOnCarrierId = undefined;
  helicopter.aircraftActionsUsed = actionsUsed + 1;
  helicopter.hasActed = false;
  helicopter.remainingMove = movement.getUnitMovementAllowance(helicopter, unitRules);
  helicopter.aircraftActionStage = helicopter.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
  nextState.log.push(
    `Player ${helicopter.owner} launched a helicopter${host ? ` from ${host.type}` : ''} at (${helicopter.row}, ${helicopter.col}).`,
  );
  return nextState;
}

function isWaterTile(state: GameState, row: number, col: number): boolean {
  return Boolean(state.grid?.[row]?.[col] === 0);
}

function isStraightLineTorpedoShot(attacker: Unit, target: Unit, state: GameState): boolean {
  // Torpedoes run up to 2 squares in any direction, diagonals included. Only land or an
  // iceberg between the shooter and the target blocks the shot; ships in between don't.
  const distance = manhattanDistance(attacker.row, attacker.col, target.row, target.col);
  if (distance < 1 || distance > 2) {
    return false;
  }

  if (!isWaterTile(state, attacker.row, attacker.col) || !isWaterTile(state, target.row, target.col)) {
    return false;
  }

  if (distance === 1) {
    return true;
  }

  const isClear = (row: number, col: number) =>
    isWaterTile(state, row, col) &&
    !state.units.some((unit) => unit.type === 'iceberg' && unit.row === row && unit.col === col);
  const rowStep = Math.sign(target.row - attacker.row);
  const colStep = Math.sign(target.col - attacker.col);
  const waypoints: Array<[number, number]> = [];
  if (rowStep) waypoints.push([attacker.row + rowStep, attacker.col]);
  if (colStep) waypoints.push([attacker.row, attacker.col + colStep]);
  return waypoints.some(([row, col]) => isClear(row, col));
}

/** Stealthy targets: next door only, unless a drone or (aircraft) cruiser radar strips them. Torpedoes still reach subs at 2. */
function isStealthShotBlocked(attacker: Unit, target: Unit, state: GameState, torpedo = false): boolean {
  if (!attacker || !target || target.type === 'flag_bridge' || !unitRules[target.type]?.stealthAdjacentOnly) return false;
  if (torpedo && target.type === 'submarine') return false;
  if (manhattanDistance(attacker.row, attacker.col, target.row, target.col) <= 1) return false;
  const droneStrip = hasAlliedSeaGuardianCoverageAtTile(state, attacker.owner, target.row, target.col) &&
    !(target.type === 'submarine' && target.submerged);
  return !droneStrip && !isAircraftUnderCruiserRadar(state, attacker.owner, target);
}

function isValidTorpedoTarget(attacker: Unit, target: Unit, state: GameState): boolean {
  if (isZombieOwner(state, attacker.owner) && manhattanDistance(attacker.row, attacker.col, target.row, target.col) > 1) {
    return false;
  }

  // Allies are off limits, as for guns (team games, zombie mode): same as the client engine.
  if (
    areOwnersAllied(state, target.owner, attacker.owner) ||
    target.isAircraft ||
    target.type === 'marine' ||
    target.type === 'marine_raider' ||
    target.type === 'seal' ||
    target.type === 'iceberg' ||
    target.type === 'mine' || // mines can't be attacked (Special Weapons: Mine)
    target.dockedOnCarrierId
  ) {
    return false;
  }

  if (!isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (isStealthShotBlocked(attacker, target, state, true)) {
    return false;
  }

  return isStraightLineTorpedoShot(attacker, target, state);
}

/** A surface ship needs its radar on to guide a Tomahawk; submarines fire without one. */
function isTomahawkRadarReady(unit: Unit): boolean {
  return !navalExtras.hasShipRadar(unit) || navalExtras.isRadarOn(unit);
}

function isValidTomahawkTarget(attacker: Unit, target: Unit, state: GameState): boolean {
  if (!isTomahawkRadarReady(attacker)) {
    return false;
  }

  if (isZombieOwner(state, attacker.owner) && manhattanDistance(attacker.row, attacker.col, target.row, target.col) > 1) {
    return false;
  }

  if (
    !target ||
    areOwnersAllied(state, target.owner, attacker.owner) ||
    target.isAircraft ||
    target.type === 'submarine' ||
    target.type === 'marine' ||
    target.type === 'marine_raider' ||
    target.type === 'seal' ||
    target.type === 'iceberg' ||
    target.type === 'mine' || // mines can't be attacked (Special Weapons: Mine)
    target.dockedOnCarrierId
  ) {
    return false;
  }

  if (!isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (isStealthShotBlocked(attacker, target, state)) {
    return false;
  }

  return manhattanDistance(attacker.row, attacker.col, target.row, target.col) <= 5;
}

function canPlaceMineAt(attacker: Unit, row: number, col: number, state: GameState): boolean {
  if (!canUnitUseMine(attacker)) {
    return false;
  }

  if (manhattanDistance(attacker.row, attacker.col, row, col) !== 1) {
    return false;
  }

  if (!isWaterTile(state, row, col)) {
    return false;
  }

  const occupants = getTileUnits(state, row, col);
  return occupants.every((unit) => unit.isAircraft);
}

function chooseMineTriggerUnit(units: Unit[]): Unit | undefined {
  const surfaceShips = units.filter(
    (unit) => !unit.isAircraft && unit.type !== 'submarine' && unit.type !== 'mine',
  );
  return surfaceShips.find((unit) => unit.type === 'destroyer') ?? surfaceShips[0];
}

function resolveMineTriggerAtTile(
  state: GameState,
  row: number,
  col: number,
  enteringUnits: Unit[],
): void {
  const mine = getTileUnits(state, row, col).find((unit) => unit.type === 'mine');
  if (!mine) {
    return;
  }

  const triggerUnit = chooseMineTriggerUnit(enteringUnits);
  if (!triggerUnit) {
    return;
  }

  triggerUnit.hp -= 3;
  mine.hp = 0;
  state.log.push(
    `A mine at (${row}, ${col}) exploded under Player ${triggerUnit.owner} ${triggerUnit.type} for 3 damage.`,
  );

  const destroyedTargetId = triggerUnit.id;
  const destroyedMineOwner = mine.owner;
  removeDestroyedUnits(state);

  if (
    triggerUnit.owner === 'pirate' &&
    !state.units.some((unit) => unit.id === destroyedTargetId) &&
    isPlayerNumber(destroyedMineOwner)
  ) {
    awardPirateKillPoint(state, destroyedMineOwner);
  }
}

function getCounterattackDice(unit: Unit): number {
  return unitRules[unit.type]?.counterattackDice ?? 0;
}

function getAttackHitChance(attacker: Unit, target: Unit): number {
  if (attacker.isAircraft || isInfantryAttackType(attacker)) {
    return config.diceHitChance;
  }
  if (!isNavalShipType(attacker)) {
    return config.diceHitChance;
  }
  const distance = manhattanDistance(attacker.row, attacker.col, target.row, target.col);
  if (distance >= 5) return 0.7;
  if (distance === 4) return 0.6;
  if (distance === 3) return 0.5;
  if (distance === 2) return 0.4;
  return 0.3;
}

function canUnitCounterattackAgainst(defender: Unit, attacker: Unit, state?: GameState): boolean {
  const rule = unitRules[defender.type];
  if (!rule || getCounterattackDice(defender) === 0) {
    return false;
  }

  const attackerRule = unitRules[attacker.type];
  const attackerStealthStrippedByDrone =
    !!state &&
    !!attackerRule?.stealthAdjacentOnly &&
    hasAlliedSeaGuardianCoverageAtTile(state, defender.owner, attacker.row, attacker.col);
  // Aircraft on a cruiser's radar lose their immunity to return fire.
  const attackerOnCruiserRadar = !!state && isAircraftUnderCruiserRadar(state, defender.owner, attacker);

  if ((attackerRule?.immuneToCounterattack || attackerRule?.stealthAdjacentOnly) && !attackerStealthStrippedByDrone && !attackerOnCruiserRadar) {
    return false;
  }

  if (attacker.isAircraft && rule.counterattackVsAircraft === false) {
    return false;
  }

  // F-22: fires back only at aircraft.
  if (!attacker.isAircraft && rule.counterattackAircraftOnly) {
    return false;
  }

  return true;
}

function getResolvedBattleshipAttackMode(mode?: string): 'unit' | 'vertical' | 'horizontal' | 'convoy' {
  if (mode === 'vertical' || mode === 'horizontal' || mode === 'convoy' || mode === 'unit') {
    return mode;
  }
  if (mode === 'battleship_vertical') return 'vertical';
  if (mode === 'battleship_horizontal') return 'horizontal';
  if (mode === 'battleship_convoy') return 'convoy';
  return 'unit';
}

function getEligibleBattleshipSplashTargets(state: GameState, attacker: Unit, row: number, col: number): Unit[] {
  return getTileUnits(state, row, col).filter(
    (candidate) =>
      candidate.owner !== attacker.owner &&
      !candidate.dockedOnCarrierId &&
      !candidate.transportedByUnitId &&
      canAttackTarget(attacker, candidate, state),
  );
}

function getRandomBattleshipSplashTarget(state: GameState, attacker: Unit, row: number, col: number): Unit | null {
  const eligible = getEligibleBattleshipSplashTargets(state, attacker, row, col);
  if (eligible.length === 0) {
    return null;
  }

  return eligible[Math.floor(Math.random() * eligible.length)] ?? null;
}

function queueMissTileEffect(state: GameState, row: number, col: number): void {
  state.pendingMissTileKeys = [
    ...(state.pendingMissTileKeys || []),
    `${row},${col}`,
  ];
}

function queueFlareTileEffect(state: GameState, row: number, col: number): void {
  state.pendingFlareTileKeys = [
    ...(state.pendingFlareTileKeys || []),
    `${row},${col}`,
  ];
}

function consumeAircraftFlareIfNeeded(state: GameState, target: Unit, incomingDamage: number): boolean {
  if (!target.isAircraft || !target.flareLoaded || incomingDamage <= 0 || target.hp > incomingDamage) {
    return false;
  }

  target.flareLoaded = false;
  queueFlareTileEffect(state, target.row, target.col);
  state.log.push(`Player ${target.owner} ${target.type} deployed flares and avoided destruction.`);
  return true;
}

function applySingleDieAttackToTarget(nextState: GameState, attacker: Unit, target: Unit, labelPrefix = 'Attack'): void {
  const roll = Math.random();
  const isHit = roll >= getAttackHitChance(attacker, target);
  nextState.log.push(`${labelPrefix}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);

  if (!isHit) {
    queueMissTileEffect(nextState, target.row, target.col);
    return;
  }

  // An escort still afloat takes the hit; a sunk one no longer shields anything.
  const unsoaked = navalExtras.soakHitsWithEscorts(nextState, target, 1, {
    includeTarget: false,
    onAbsorb: (escort) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed 1 damage.`),
  });
  if (unsoaked === 0) {
    return;
  }

  if (consumeAircraftFlareIfNeeded(nextState, target, 1)) {
    return;
  }
  target.hp -= 1;
  nextState.log.push(`Player ${attacker.owner} ${attacker.type} hit Player ${target.owner} ${target.type} for 1 damage.`);
}

function getBattleshipModeTargets(
  nextState: GameState,
  attacker: Unit,
  primaryTarget: Unit,
  attackMode?: string,
): Unit[] {
  const mode = getResolvedBattleshipAttackMode(attackMode);
  if (mode === 'unit') {
    return [primaryTarget, primaryTarget, primaryTarget];
  }

  if (mode === 'convoy') {
    const tileTargets = getEligibleBattleshipSplashTargets(nextState, attacker, primaryTarget.row, primaryTarget.col);
    const ordered = [primaryTarget, ...tileTargets.filter((candidate) => candidate.id !== primaryTarget.id)];
    return ordered.slice(0, 3);
  }

  const offsets = mode === 'vertical'
    ? [{ row: -1, col: 0 }, { row: 1, col: 0 }]
    : [{ row: 0, col: -1 }, { row: 0, col: 1 }];

  const targets = [primaryTarget];
  offsets.forEach((offset) => {
    const splashTarget = getRandomBattleshipSplashTarget(
      nextState,
      attacker,
      primaryTarget.row + offset.row,
      primaryTarget.col + offset.col,
    );
    if (splashTarget) {
      targets.push(splashTarget);
    }
  });

  return targets;
}

function getStealthBomberModeTargets(
  nextState: GameState,
  attacker: Unit,
  primaryTarget: Unit,
): Unit[] {
  const tileTargets = getTileUnits(nextState, primaryTarget.row, primaryTarget.col).filter(
    (candidate) =>
      candidate.id === primaryTarget.id ||
      (!candidate.isAircraft &&
        !candidate.dockedOnCarrierId &&
        !candidate.transportedByUnitId &&
        canAttackTarget(attacker, candidate, nextState)),
  );
  const ordered = [
    primaryTarget,
    ...tileTargets.filter((candidate) => candidate.id !== primaryTarget.id),
  ].slice(0, 3);

  if (ordered.length <= 1) {
    return [primaryTarget, primaryTarget, primaryTarget];
  }

  if (ordered.length === 2) {
    return [ordered[0], ordered[0], ordered[1]];
  }

  return ordered;
}

function getNormalAttackProjectileType(attacker: Unit, target: Unit, state?: GameState): ProjectileType {
  const targetOnLand = Boolean(state && target && state.grid[target.row]?.[target.col] === 1);
  return navalExtras.getBasicAttackWeapon(attacker, target, { targetOnLand }).projectile;
}

function queueProjectileAnimation(
  state: GameState,
  projectile: NonNullable<GameState['pendingProjectileAnimations']>[number],
): void {
  state.pendingProjectileAnimations = [
    ...(state.pendingProjectileAnimations || []),
    projectile,
  ];
}

function queueNormalAttackProjectiles(
  state: GameState,
  attackers: Unit[],
  primaryAttacker: Unit,
  primaryTarget: Unit,
  requestedAttackMode: 'unit' | 'vertical' | 'horizontal' | 'convoy',
): void {
  if (primaryAttacker.type === 'battleship') {
    const totalBattleshipDice = getAttackDice(primaryAttacker, primaryTarget, state);
    const projectileTargets = requestedAttackMode === 'unit'
      ? Array.from({ length: totalBattleshipDice }, () => primaryTarget)
      : (() => {
        const splashTargets = getBattleshipModeTargets(state, primaryAttacker, primaryTarget, requestedAttackMode);
        const extraPrimaryDice = Math.max(0, totalBattleshipDice - (unitRules[primaryAttacker.type]?.attackDice ?? 0));
        return [
          ...splashTargets,
          ...Array.from({ length: extraPrimaryDice }, () => primaryTarget),
        ];
      })();

    projectileTargets.forEach((modeTarget, index) => {
      queueProjectileAnimation(state, {
        type: 'railgun',
        attackerRow: primaryAttacker.row,
        attackerCol: primaryAttacker.col,
        targetRow: modeTarget.row,
        targetCol: modeTarget.col,
        attackerOwner: primaryAttacker.owner,
        targetOwner: modeTarget.owner,
        sequenceIndex: index,
        sequenceCount: projectileTargets.length,
      });
    });
    // Ships firing alongside the battleship still show their own shots.
    attackers = (attackers || []).filter((attacker) => attacker.id !== primaryAttacker.id);
    if (attackers.length === 0) {
      return;
    }
  }

  if (primaryAttacker.type === 'stealth_bomber') {
    const bomberTargets = getStealthBomberModeTargets(state, primaryAttacker, primaryTarget);
    bomberTargets.forEach((modeTarget, index) => {
      queueProjectileAnimation(state, {
        type: 'bomb',
        attackerRow: primaryAttacker.row,
        attackerCol: primaryAttacker.col,
        targetRow: modeTarget.row,
        targetCol: modeTarget.col,
        attackerOwner: primaryAttacker.owner,
        targetOwner: modeTarget.owner,
        sequenceIndex: index,
        sequenceCount: bomberTargets.length,
      });
    });
    return;
  }

  const attackProjectiles = attackers.flatMap((attacker) => {
    const type = getNormalAttackProjectileType(attacker, primaryTarget, state);
    const projectilesPerDie = navalExtras.getProjectilesPerDie(type);
    return Array.from(
      { length: Math.max(0, getAttackDice(attacker, primaryTarget, state)) * projectilesPerDie },
      () => ({ attacker, type }),
    );
  });
  attackProjectiles.forEach(({ attacker, type }, index) => {
    queueProjectileAnimation(state, {
      type,
      attackerRow: attacker.row,
      attackerCol: attacker.col,
      targetRow: primaryTarget.row,
      targetCol: primaryTarget.col,
      attackerOwner: attacker.owner,
      targetOwner: primaryTarget.owner,
      sequenceIndex: index,
      sequenceCount: attackProjectiles.length,
    });
  });
}

export function manhattanDistance(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
): number {
  return Math.abs(rowA - rowB) + Math.abs(colA - colB);
}

export function isOrthogonallyAdjacent(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
): boolean {
  return manhattanDistance(rowA, colA, rowB, colB) === 1;
}

// ---------------------------------------------------------------------------
// Movement — BFS
// ---------------------------------------------------------------------------

export function canUnitEndOnTile(
  unitOrGroup: Unit | Unit[],
  row: number,
  col: number,
  state: GameState,
): boolean {
  return movement.canUnitEndOnTile(unitOrGroup, row, col, state, { unitRules, config });
}

export function getValidMoves(unitOrGroup: Unit | Unit[], state: GameState): [number, number][] {
  return movement.getValidMoves(unitOrGroup, state, { unitRules, config });
}

export function repairCarrierAtShipyard(state: GameState, player: PlayerNumber): GameState {
  const shipyard =
    state.shipyards?.find((candidate) => candidate.player === player) ||
    mapData.shipyards.find((candidate) => candidate.player === player);

  if (state.phase !== 'build') {
    throw new Error('Carrier repairs are only available during the build phase.');
  }

  if (!shipyard) {
    throw new Error('Shipyard not found.');
  }

  if (state.players[player]!.bank < config.repairCostPerHp) {
    throw new Error('Not enough resources.');
  }

  const carrier = state.units.find(
    (unit) =>
      unit.owner === player &&
      unit.type === 'carrier' &&
      unit.row === shipyard.row &&
      unit.col === shipyard.col &&
      unit.hp < unit.maxHp,
  );

  if (!carrier) {
    throw new Error('No damaged carrier is at your shipyard.');
  }

  if (carrier.repairedThisTurn) {
    throw new Error('That carrier has already been repaired this turn.');
  }

  const nextState = cloneGameState(state);
  const nextCarrier = nextState.units.find((unit) => unit.id === carrier.id);

  if (!nextCarrier) {
    throw new Error('Carrier not found.');
  }

  nextState.players[player]!.bank -= config.repairCostPerHp;
  nextCarrier.hp = Math.min(nextCarrier.hp + 1, nextCarrier.maxHp);
  nextCarrier.repairedThisTurn = true;
  nextState.log.push(
    `Player ${player} repaired carrier at shipyard (${shipyard.row}, ${shipyard.col}) for ${config.repairCostPerHp}.`,
  );

  return nextState;
}

export function applyMove(
  unitOrGroup: Unit | Unit[],
  row: number,
  col: number,
  state: GameState,
): GameState {
  const group = Array.isArray(unitOrGroup) ? unitOrGroup : [unitOrGroup];
  const nextState = cloneGameState(state);
  const originRow = group[0]?.row;
  const originCol = group[0]?.col;
  const units = group
    .map((unit) => nextState.units.find((candidate) => candidate.id === unit.id))
    .filter((unit): unit is Unit => Boolean(unit));

  if (
    units.length !== group.length ||
    !movement.canUnitInitiateMovement(units, unitRules) ||
    !canUnitEndOnTile(units, row, col, nextState) ||
    !getValidMoves(units, nextState).some(([moveRow, moveCol]) => moveRow === row && moveCol === col)
  ) {
    nextState.log.push(`Illegal move rejected at (${row}, ${col}).`);
    return nextState;
  }

  const sameTile = units.every((unit) => unit.row === row && unit.col === col);
  if (sameTile) {
    return nextState;
  }

  const movementAllowance =
    units.length === 1
      ? movement.getUnitMovementAllowance(units[0], unitRules)
      : movement.getGroupMovementAllowance(units, unitRules);
  // The path's real cost (a detour round an island or another fleet costs more than the
  // straight line), as offline: what's left for a second leg comes from it.
  const distance =
    movement.getMoveDistance(units, nextState, { unitRules, config }, row, col) ??
    manhattanDistance(units[0].row, units[0].col, row, col);
  const movedCarrierIds = new Set<string>();
  const grantsAdmiralConvoyBonus =
    units.length > 1 && units.some((unit) => (unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded);
  const autoLandingAircraft = units.filter((unit) => unit.isAircraft && unit.type !== 'helicopter');
  const landingCarrierForGroup =
    units.length > 1 && units.every((unit) => unit.isAircraft) && autoLandingAircraft.length > 0
      ? getAvailableFriendlyCarrierForAircraftGroup(nextState, autoLandingAircraft, row, col)
      : undefined;

  units.forEach((unit) => {
    const startedDocked = Boolean(unit.dockedOnCarrierId);
    if (canUnitReorient(unit)) {
      unit.facingDegrees = getMovementFacingDegrees(unit.row, unit.col, row, col);
    }
    if (unit.dockedOnCarrierId) {
      unit.dockedOnCarrierId = undefined;
    }

    if (unit.transportedByUnitId) {
      if (unit.type === 'seal') {
        clearSealTransportLink(nextState, unit);
      } else {
        unit.transportedByUnitId = undefined;
      }
    }

    unit.row = row;
    unit.col = col;

    if (getCarrierAircraftCapacity(unit) > 0) {
      movedCarrierIds.add(unit.id);
    }

    const usesSplitMove = unit.isAircraft || canUnitSplitMove(unit);
    if (units.length === 1 && usesSplitMove) {
      const landingCarrier =
        unit.type === 'helicopter'
          ? undefined
          : getAvailableFriendlyCarrierForAircraft(nextState, unit, row, col);
      const remainingAfterMove = Math.max(movementAllowance - distance, 0);
      const aircraftActionsAfterMove = unit.isAircraft
        ? getAircraftActionsUsed(unit) + (startedDocked ? 1 : 0) + (landingCarrier ? 1 : 0)
        : 0;

      if (unit.isAircraft && landingCarrier) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.dockedOnCarrierId = landingCarrier.id;
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else if (unit.isAircraft) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.hasActed = aircraftActionsAfterMove >= 2 && remainingAfterMove <= 0;
        unit.remainingMove = remainingAfterMove;
        unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
      } else if (unit.aircraftActionStage === 'attacked' && remainingAfterMove <= 0) {
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else {
        unit.hasActed = false;
        unit.remainingMove = remainingAfterMove;
        unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
      }
    } else if (units.length > 1) {
      const remainingAfterMove = Math.max(movement.getUnitMovementAllowance(unit, unitRules) - distance, 0);
      const aircraftActionsAfterMove = unit.isAircraft
        ? getAircraftActionsUsed(unit) +
          (startedDocked ? 1 : 0) +
          (unit.type !== 'helicopter' && landingCarrierForGroup ? 1 : 0)
        : 0;
      if (unit.isAircraft && unit.type !== 'helicopter' && landingCarrierForGroup) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.dockedOnCarrierId = landingCarrierForGroup.id;
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else if (unit.isAircraft) {
        unit.aircraftActionsUsed = aircraftActionsAfterMove;
        unit.hasActed = aircraftActionsAfterMove >= 2 && remainingAfterMove <= 0;
        unit.remainingMove = remainingAfterMove;
        unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
      } else if (unit.aircraftActionStage === 'attacked' && remainingAfterMove <= 0) {
        unit.hasActed = true;
        unit.remainingMove = undefined;
        unit.aircraftActionStage = undefined;
      } else {
        unit.hasActed = Boolean(unit.attackedThisTurn);
        // A split mover (the SWCC) keeps a 0 left, as after a move on its own: with no number its
        // full move would come back and it could sail again this turn.
        unit.remainingMove = remainingAfterMove > 0 || usesSplitMove ? remainingAfterMove : undefined;
        if (usesSplitMove) {
          unit.aircraftActionStage = unit.aircraftActionStage === 'attacked' ? 'attacked' : 'moved';
        }
      }
      unit.movedThisTurn = remainingAfterMove <= 0;
      unit.convoyAttackBonus = grantsAdmiralConvoyBonus && isNavalShipType(unit);
    } else {
      const remainingAfterMove = typeof unit.remainingMove === 'number'
        ? Math.max(unit.remainingMove - distance, 0)
        : 0;
      unit.movedThisTurn = remainingAfterMove <= 0;
      unit.hasActed = Boolean(unit.attackedThisTurn);
      unit.remainingMove = remainingAfterMove > 0 ? remainingAfterMove : undefined;
      unit.convoyAttackBonus = grantsAdmiralConvoyBonus && isNavalShipType(unit);
    }
  });

  if (movedCarrierIds.size > 0) {
    nextState.units.forEach((unit) => {
      if (unit.dockedOnCarrierId && movedCarrierIds.has(unit.dockedOnCarrierId)) {
        unit.row = row;
        unit.col = col;
      }
      if (unit.type === 'flag_bridge' && unit.bridgeForUnitId && movedCarrierIds.has(unit.bridgeForUnitId)) {
        unit.row = row;
        unit.col = col;
      }
    });
  }

  units.forEach((unit) => {
    syncTransportedUnitsForCarrier(nextState, unit);
  });

  if (units.length === 1 && typeof originRow === 'number' && typeof originCol === 'number') {
    nextState.log.push(
      `Player ${units[0].owner} ${units[0].type} moved from (${originRow}, ${originCol}) to (${row}, ${col}).`,
    );
  } else if (typeof originRow === 'number' && typeof originCol === 'number') {
    nextState.log.push(
      `Player ${units[0]?.owner ?? state.activePlayer} moved ${units.length} units from (${originRow}, ${originCol}) to (${row}, ${col}).`,
    );
  }

  const postMoveState = movement.applyPostMoveEffects(nextState, units, mapData);
  resolveMineTriggerAtTile(postMoveState, row, col, units);
  resolveSealPickup(postMoveState, units);
  resolveMarineEmbark(postMoveState, units);
  resolveAircraftEmbark(postMoveState, units);
  resolveFlagInteractions(postMoveState, units);
  worldMapRules.applyTroopCaptures(postMoveState, units, areOwnersAllied);
  navalExtras.applyMarineLandings(postMoveState, units, worldMapRules.isWorldState(postMoveState));
  worldMapRules.consolidateTroops(postMoveState, areOwnersAllied);
  updateWinner(postMoveState);
  return postMoveState;
}

/** World map: set down one continent-bonus Marine on a square of land you hold. */
export function placeReinforcement(state: GameState, player: PlayerNumber, row: number, col: number, count = 1): { state: GameState; error?: string } {
  if (!worldMapRules.canPlaceReinforcement(state, player, row, col, areOwnersAllied)) {
    return { state, error: 'Reinforcements go on a territory you hold.' };
  }
  const nextState = cloneGameState(state);
  const record = nextState.players[player]!;
  const placing = Math.max(1, Math.min(Math.floor(count) || 1, record.reinforcements ?? 0));
  record.reinforcements = Math.max(0, (record.reinforcements ?? 0) - placing);
  for (let index = 0; index < placing; index += 1) {
    nextState.units.push(createUnitFromRules(nextState, player, 'marine', row, col, false));
  }
  worldMapRules.consolidateTroops(nextState, areOwnersAllied);
  nextState.log.push(`Player ${player} placed ${placing} reinforcement Marine${placing === 1 ? '' : 's'} (${record.reinforcements} left).`);
  return { state: nextState };
}

/**
 * Carrier games: a side is in while its carrier floats. A mission fleet built without one
 * (state.carrierlessPlayers, Wolfpack) is in while any of its ships or aircraft is left.
 * Mirrors isStillInCarrierGame in client/src/app/10-npc-factions.js.
 */
export function isStillInCarrierGame(state: GameState, playerNumber: PlayerNumber): boolean {
  if (state.units.some((unit) => unit.owner === playerNumber && unit.type === 'carrier')) return true;
  if (!(state.carrierlessPlayers ?? []).includes(playerNumber)) return false;
  return state.units.some((unit) => unit.owner === playerNumber && unit.hp > 0 &&
    !['dock', 'tower', 'flag_bridge', 'mine', 'iceberg'].includes(unit.type));
}

/**
 * Whose turn comes next, as the client engine's applyLocalEndTurn: the next seat still in
 * the game. A carrier game skips a side whose carrier is gone; other games skip a side with
 * nothing left on the board. A gauntlet wave about to arrive keeps its enemy seats in.
 */
export function getNextPlayerInRotation(state: GameState, player: PlayerNumber, playerOrder: PlayerNumber[], pendingGauntletRound: number | null = null): PlayerNumber {
  const currentIndex = Math.max(0, playerOrder.indexOf(player));
  const stillIn = (candidate: PlayerNumber) => {
    if (pendingGauntletRound && state.gauntletEnemyPlayers?.includes(candidate)) return true;
    if (state.objectiveMode === 'carrier_elimination') {
      return isStillInCarrierGame(state, candidate);
    }
    return state.units.some((unit) =>
      unit.owner === candidate &&
      unit.type !== 'flag_bridge' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId);
  };
  for (let offset = 1; offset <= playerOrder.length; offset += 1) {
    const candidate = playerOrder[(currentIndex + offset) % playerOrder.length] ?? 1;
    if (stillIn(candidate)) return candidate;
  }
  return player;
}

/** Puts down any reinforcements a player hasn't placed, on their border territories. */
export function autoPlaceReinforcements(state: GameState, player: PlayerNumber, focus = false): GameState {
  const record = state.players[player];
  const count = record?.reinforcements ?? 0;
  if (!record || count <= 0) {
    return state;
  }
  const cells = worldMapRules.pickAutoReinforcementCells(state, player, count, areOwnersAllied, focus);
  cells.forEach((cell) => state.units.push(createUnitFromRules(state, player, 'marine', cell.row, cell.col, false)));
  worldMapRules.consolidateTroops(state, areOwnersAllied);
  record.reinforcements = 0;
  if (cells.length) {
    state.log.push(focus
      ? `Player ${player} massed ${cells.length} reinforcement Marines for an attack.`
      : `Player ${player}'s ${cells.length} reinforcement Marines took up positions on the border.`);
  }
  return state;
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------

function removeDestroyedUnits(state: GameState): void {
  const destroyedUnitIds = new Set(
    state.units
      .filter((unit) => unit.hp <= 0)
      .map((unit) => unit.id),
  );
  const destroyedUnits = state.units.filter(
    (unit) =>
      unit.hp <= 0 ||
      (unit.dockedOnCarrierId && destroyedUnitIds.has(unit.dockedOnCarrierId)) ||
      (unit.type === 'flag_bridge' && unit.bridgeForUnitId && destroyedUnitIds.has(unit.bridgeForUnitId)),
  );

  destroyedUnits
    .filter((unit) => (unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded)
    .forEach((unit) => {
      state.log.push(`Player ${unit.owner}'s Admiral was lost with the ${unit.type}.`);
      unit.admiralLoaded = false;
      clearAdmiralConvoyBonuses(state, unit.owner);
    });

  destroyedUnits
    .filter((unit) => unit.type === 'flag_bridge')
    .forEach((unit) => {
      const carrier = unit.bridgeForUnitId
        ? state.units.find((candidate) => candidate.id === unit.bridgeForUnitId)
        : undefined;
      if (carrier?.admiralLoaded) {
        carrier.admiralLoaded = false;
        clearAdmiralConvoyBonuses(state, carrier.owner);
        state.log.push(`Player ${carrier.owner}'s Flag Bridge was destroyed and the Admiral was lost.`);
      }
    });

  destroyedUnits
    .filter((unit) => unit.cargo > 0)
    .forEach((unit) => {
      const existingPile = state.droppedResources.find(
        (pile) => pile.row === unit.row && pile.col === unit.col,
      );

      if (existingPile) {
        existingPile.amount += unit.cargo;
      } else {
        state.droppedResources.push({
          row: unit.row,
          col: unit.col,
          amount: unit.cargo,
        });
      }

      state.log.push(`${unit.cargo} resources dropped at (${unit.row}, ${unit.col}).`);
    });

  destroyedUnits
    .filter((unit) => unit.carryingFlagOwner)
    .forEach((unit) => {
      const droppedFlag = getFlagForOwner(state, unit.carryingFlagOwner as 1 | 2);
      if (!droppedFlag) {
        return;
      }

      droppedFlag.carriedByUnitId = undefined;
      droppedFlag.row = unit.row;
      droppedFlag.col = unit.col;
      unit.carryingFlagOwner = undefined;
      state.log.push(`Player ${droppedFlag.owner}'s flag was dropped at (${unit.row}, ${unit.col}).`);
    });

  destroyedUnits
    .filter((unit) => unit.carryingSealTeamId)
    .forEach((unit) => {
      const droppedSeal = state.units.find((candidate) => candidate.id === unit.carryingSealTeamId);
      if (!droppedSeal) {
        return;
      }

      droppedSeal.transportedByUnitId = undefined;
      droppedSeal.row = unit.row;
      droppedSeal.col = unit.col;
      unit.carryingSealTeamId = undefined;
      state.log.push(`Player ${unit.owner}'s SEAL Team was dropped at (${unit.row}, ${unit.col}).`);
    });

  state.units
    .filter((unit) => unit.transportedByUnitId && destroyedUnitIds.has(unit.transportedByUnitId))
    .forEach((unit) => {
      unit.transportedByUnitId = undefined;
      if (unit.type === 'marine' || unit.type === 'marine_raider') {
        if (isMarineCoastalWaterTile(state, unit.row, unit.col)) {
          state.log.push(`Player ${unit.owner}'s ${unit.type === 'marine_raider' ? 'Marine Raiders' : 'Marine Squad'} was dropped at (${unit.row}, ${unit.col}).`);
        } else {
          unit.hp = 0;
          state.log.push(`Player ${unit.owner}'s ${unit.type === 'marine_raider' ? 'Marine Raiders' : 'Marine Squad'} was lost at sea when its transport sank.`);
        }
      }
    });

  destroyedUnits.forEach((unit) => {
    if (unit.type !== 'dock' && unit.type !== 'tower') {
      return;
    }

    const island = getIslandAtCell(state, unit.row, unit.col);

    if (!island) {
      return;
    }

    if (unit.type === 'dock' && worldMapRules.isWorldState(state)) {
      // World map: the income stops, but the land stays with whoever holds it.
      island.hasDock = false;
      island.storedResources = 0;
    } else if (unit.type === 'dock') {
      island.hasDock = false;
      island.hasTower = false;
      island.owner = null;
      island.storedResources = 0;
      state.units.forEach((candidate) => {
        if (
          candidate.hp > 0 &&
          candidate.type === 'tower' &&
          candidate.row === unit.row &&
          candidate.col === unit.col
        ) {
          candidate.hp = 0;
        }
      });
    } else {
      island.hasTower = false;
    }
  });

  state.units = state.units.filter(
    (unit) =>
      unit.hp > 0 &&
      !(unit.dockedOnCarrierId && destroyedUnitIds.has(unit.dockedOnCarrierId)) &&
      !(unit.type === 'flag_bridge' && unit.bridgeForUnitId && destroyedUnitIds.has(unit.bridgeForUnitId)),
  );

  if (isZombieMode(state)) {
    updateWinner(state);
  }
}

function updateWinner(state: GameState): void {
  updateHarborTownShipyardControl(state);
  const playerNumbers = Object.keys(state.players || {})
    .map((key) => Number(key))
    .filter((playerNumber): playerNumber is PlayerNumber =>
      playerNumber >= 1 && playerNumber <= 4,
    )
    .sort((a, b) => a - b);

  // World map: holding every territory always wins, whatever the mode.
  if (worldMapRules.isWorldState(state)) {
    // Games started before modes worked here keep "territories or wipe-out".
    if (worldMapRules.usesLegacyWorldRules(state)) {
      state.winner = worldMapRules.getConquestWinner(state, playerNumbers);
      return;
    }
    const territoryWinner = worldMapRules.getTerritoryWinner(state, playerNumbers);
    if (territoryWinner) {
      state.winner = territoryWinner;
      return;
    }
  }

  // Domination: the last side with anything left on the board wins.
  if (state.objectiveMode === 'domination') {
    state.winner = worldMapRules.getAnnihilationWinner(state, playerNumbers);
    return;
  }

  // Points modes, as in the client engine: when more than one fleet has reached the target (several
  // can score in the same round), the highest score wins; a tie at the top is a win only for allies.
  // Before, the server named no winner whenever two fleets were over the line, so the game never ended.
  const getSinglePointWinner = (
    scoreRecord: Partial<Record<PlayerNumber, number>> | undefined,
    pointsToWin: number,
  ): PlayerNumber | null => {
    const contenders = playerNumbers
      .map((playerNumber) => ({ playerNumber, points: scoreRecord?.[playerNumber] ?? 0 }))
      .filter(({ points }) => points >= pointsToWin)
      .sort((a, b) => b.points - a.points);
    if (contenders.length === 1) return contenders[0].playerNumber;
    if (contenders.length > 1 && contenders[0].points > contenders[1].points) return contenders[0].playerNumber;
    if (contenders.length > 1) {
      const topContenders = contenders.filter(({ points }) => points === contenders[0].points);
      if (topContenders.every(({ playerNumber }) => areOwnersAllied(state, playerNumber, topContenders[0].playerNumber))) {
        return topContenders[0].playerNumber;
      }
    }
    return null;
  };

  if (isGauntletMode(state)) {
    const friendlyPlayers = state.gauntletFriendlyPlayers ?? [1];
    const enemyPlayers = state.gauntletEnemyPlayers ?? playerNumbers.filter((player) => !friendlyPlayers.includes(player));
    const isCombatUnit = (unit: Unit) =>
      unit.type !== 'flag_bridge' &&
      unit.type !== 'dock' &&
      unit.type !== 'tower' &&
      unit.type !== 'mine' &&
      unit.type !== 'iceberg';
    const friendlyAlive = state.units.some((unit) => friendlyPlayers.includes(unit.owner as PlayerNumber) && isCombatUnit(unit));
    if (!friendlyAlive) {
      state.winner = enemyPlayers[0] ?? null;
      return;
    }

    const enemyAlive = state.units.some((unit) => enemyPlayers.includes(unit.owner as PlayerNumber) && isCombatUnit(unit));
    if (enemyAlive) {
      state.winner = null;
      return;
    }

    if (isHarborTownMode(state) && !state.harborTownCaptured) {
      state.winner = null;
      return;
    }

    const completedRound = state.gauntletRound ?? 1;
    if (completedRound >= 10) {
      state.winner = friendlyPlayers[0] ?? 1;
      return;
    }

    state.gauntletPendingRound = state.gauntletPendingRound ?? (isHarborTownMode(state) && completedRound < 5 ? 5 : completedRound + 1);
    state.winner = null;
    return;
  }

  if (isPirateKillerMode(state)) {
    const pointsToWin = 10;
    state.winner = getSinglePointWinner(state.piratePoints, pointsToWin);
    return;
  }

  if (isKingOfTheHillMode(state)) {
    const hillPointsToWin = state.hill?.pointsToWin ?? 5;
    state.winner = getSinglePointWinner(state.hillPoints, hillPointsToWin);
    return;
  }

  if (isSmearEngineerMode(state)) {
    const pointsToWin = 5;
    state.winner = getSinglePointWinner(state.flagPoints, pointsToWin);
    return;
  }

  if (isCaptureFlagMode(state)) {
    return;
  }

  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    if (zombiePlayers.length === 0) {
      state.winner = null;
      return;
    }

    const zombieFleetAlive = state.units.some(
      (unit) => zombiePlayers.includes(unit.owner as PlayerNumber) && (isNavalShipType(unit) || unit.isAircraft),
    );
    if (!zombieFleetAlive) {
      const survivingHumans = playerNumbers.filter((playerNumber) => !zombiePlayers.includes(playerNumber));
      state.winner = survivingHumans[0] ?? null;
      return;
    }

    const nonZombieShipsRemaining = state.units.some(
      (unit) => !zombiePlayers.includes(unit.owner as PlayerNumber) && isPlayerNumber(unit.owner) && isNavalShipType(unit),
    );
    state.winner = nonZombieShipsRemaining ? null : zombiePlayers[0];
    return;
  }

  // Carrier elimination: the last side (team) with a carrier wins, as in the client engine. Without
  // the team check an online team game never ended while two allies both kept a carrier.
  const aliveCarrierOwners = playerNumbers.filter((playerNumber) => isStillInCarrierGame(state, playerNumber));
  const survivingTeamIds = [...new Set(aliveCarrierOwners.map((playerNumber) => getTeamIdForOwner(state, playerNumber)))];
  state.winner = survivingTeamIds.length === 1
    ? aliveCarrierOwners.find((playerNumber) => getTeamIdForOwner(state, playerNumber) === survivingTeamIds[0]) ?? null
    : null;
}

export { updateWinner, getAttackDice, canUnitCounterattackAgainst, isValidTorpedoTarget, isValidTomahawkTarget };

export function resolveAttack(
  attackerIds: string[],
  targetId: string,
  state: GameState,
  attackMode?: string,
  keepCredits = false,
): GameState {
  // Several attackers resolve one after another: each fires, then the target returns
  // fire on that attacker, then the next one goes. Once the target is gone, the rest
  // hold their fire (and keep their attack).
  if (attackerIds.length > 1) {
    let chained: GameState | null = null;
    for (const attackerId of attackerIds) {
      const from: GameState = chained ?? state;
      const live = from.units.find((unit) => unit.id === targetId);
      if (!live || live.hp <= 0 || from.winner) break;
      if (!from.units.some((unit) => unit.id === attackerId)) continue;
      chained = resolveAttack([attackerId], targetId, from, attackMode, Boolean(chained));
    }
    return chained ?? cloneGameState(state);
  }
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  let attackers = attackerIds
    .map((id) => nextState.units.find((u) => u.id === id))
    .filter((u): u is Unit => u !== undefined);
  const target = nextState.units.find((u) => u.id === targetId);

  if (attackers.length === 0 || !target || nextState.winner) {
    return nextState;
  }

  // World map: troops against troops fight a Risk battle (3 attack dice vs 2, ties to the defender).
  if (worldMapRules.isRiskBattle(attackers[0], target, nextState)) {
    const result = worldMapRules.resolveRiskBattle(nextState, attackers[0].id, target.id, attackMode === 'risk_round' ? 'round' : 'blitz', areOwnersAllied);
    if (result.error) {
      nextState.log.push(result.error);
      return nextState;
    }
    updateWinner(nextState);
    return nextState;
  }

  if (target.dockedOnCarrierId) {
    nextState.log.push(`Attack rejected: ${target.type} is landed on a carrier.`);
    return nextState;
  }

  if (isDockProtectedByTower(target, nextState)) {
    nextState.log.push(
      `Player ${target.owner} dock at (${target.row}, ${target.col}) is protected by a tower.`,
    );
    return nextState;
  }

  // Air-defense cruisers (radar range 2) and F-22s on patrol (the attacked square or one
  // next to it) fire at incoming aircraft before the strike lands.
  const downedByIntercept = navalExtras.interceptAircraft(
    nextState,
    attackers,
    (a, b) => !areOwnersAllied(nextState, a, b),
    consumeAircraftFlareIfNeeded,
    (cruiser, aircraft) => queueProjectileAnimation(nextState, {
      type: navalExtras.getInterceptProjectile(cruiser),
      attackerRow: cruiser.row,
      attackerCol: cruiser.col,
      targetRow: aircraft.row,
      targetCol: aircraft.col,
      attackerOwner: cruiser.owner,
      targetOwner: aircraft.owner,
      sequenceIndex: 0,
      sequenceCount: 1,
    }),
    undefined,
    target,
  );
  if (downedByIntercept.size > 0) {
    removeDestroyedUnits(nextState);
    attackers = attackers.filter((unit) => !downedByIntercept.has(unit.id));
    if (attackers.length === 0) {
      updateWinner(nextState);
      return nextState;
    }
  }

  if (!keepCredits) delete nextState.attackCredits;
  // Attackers that actually fired (a gun volley stops once the target is gone).
  let firedAttackerIds: string[] | null = null;
  const primaryAttacker = attackers[0];
  const requestedAttackMode = primaryAttacker.type === 'battleship'
    ? getResolvedBattleshipAttackMode(attackMode)
    : 'unit';
  let primaryTargetInfected = false;
  queueNormalAttackProjectiles(nextState, attackers, primaryAttacker, target, requestedAttackMode);

  if (primaryAttacker.type === 'battleship' && requestedAttackMode !== 'unit') {
    const modeTargets = getBattleshipModeTargets(nextState, primaryAttacker, target, requestedAttackMode);
    const extraPrimaryDie = getAttackDice(primaryAttacker, target, nextState) - (unitRules[primaryAttacker.type]?.attackDice ?? 0);
    nextState.log.push(
      `Player ${primaryAttacker.owner} used ${requestedAttackMode} targeting with ${primaryAttacker.type}.`,
    );
    modeTargets.forEach((modeTarget, index) => {
      if (modeTarget.hp > 0 && modeTarget.owner !== primaryAttacker.owner) {
        const originalOwner = modeTarget.owner;
        applySingleDieAttackToTarget(nextState, primaryAttacker, modeTarget, `Attack roll ${index + 1}`);
        const infected = infectTargetIfZombieKill(nextState, primaryAttacker, modeTarget);
        if (infected && modeTarget.id === target.id) {
          primaryTargetInfected = true;
        }
        if (infected) {
          nextState.log.push(`Player ${primaryAttacker.owner} infected Player ${originalOwner} ${modeTarget.type}.`);
        }
      }
    });
    for (let extraIndex = 0; extraIndex < extraPrimaryDie; extraIndex += 1) {
      const refreshedPrimaryTarget = nextState.units.find((unit) => unit.id === target.id);
      if (refreshedPrimaryTarget && refreshedPrimaryTarget.hp > 0 && refreshedPrimaryTarget.owner !== primaryAttacker.owner) {
        const originalOwner = refreshedPrimaryTarget.owner;
        applySingleDieAttackToTarget(
          nextState,
          primaryAttacker,
          refreshedPrimaryTarget,
          extraPrimaryDie === 1 ? 'Bonus die' : `Bonus die ${extraIndex + 1}`,
        );
        if (infectTargetIfZombieKill(nextState, primaryAttacker, refreshedPrimaryTarget)) {
          primaryTargetInfected = true;
          nextState.log.push(`Player ${primaryAttacker.owner} infected Player ${originalOwner} ${refreshedPrimaryTarget.type}.`);
        }
      }
    }
  } else if (primaryAttacker.type === 'stealth_bomber') {
    const modeTargets = getStealthBomberModeTargets(nextState, primaryAttacker, target);
    nextState.log.push(
      `Player ${primaryAttacker.owner} used convoy bombing with ${primaryAttacker.type}.`,
    );
    modeTargets.forEach((modeTarget, index) => {
      if (modeTarget.hp > 0 && modeTarget.owner !== primaryAttacker.owner) {
        const originalOwner = modeTarget.owner;
        applySingleDieAttackToTarget(nextState, primaryAttacker, modeTarget, `Attack roll ${index + 1}`);
        const infected = infectTargetIfZombieKill(nextState, primaryAttacker, modeTarget);
        if (infected && modeTarget.id === target.id) {
          primaryTargetInfected = true;
        }
        if (infected) {
          nextState.log.push(`Player ${primaryAttacker.owner} infected Player ${originalOwner} ${modeTarget.type}.`);
        }
      }
    });
  } else {
    // Each attacker fires in turn and its hits land before the next one rolls:
    // an escort that sinks stops soaking, and each ship gets credit for its own hits.
    const totalAttackDice = attackers.reduce((sum, a) => sum + getAttackDice(a, target, nextState), 0);
    const targetHpBeforeAttack = target.hp;
    firedAttackerIds = [];
    let rollNumber = 0;

    nextState.log.push(
      `Player ${primaryAttacker.owner} attacks Player ${target.owner} ${target.type} with ${totalAttackDice} ${totalAttackDice === 1 ? 'die' : 'dice'}.`,
    );

    for (const attacker of attackers) {
      if (target.hp <= 0 || primaryTargetInfected) break;
      const dice = getAttackDice(attacker, target, nextState);
      if (dice <= 0) continue;
      firedAttackerIds.push(attacker.id);
      const hitChance = getAttackHitChance(attacker, target);
      let hits = 0;
      for (let i = 0; i < dice; i++) {
        rollNumber += 1;
        const roll = Math.random();
        const isHit = roll >= hitChance;
        if (isHit) {
          hits += 1;
        } else {
          queueMissTileEffect(nextState, target.row, target.col);
        }
        nextState.log.push(`Attack roll ${rollNumber}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`);
      }
      // Missiles that miss a surface ship were shot down by its defences.
      const misses = dice - hits;
      if (misses > 0 && navalExtras.hasShipRadar(target) && !target.dockedOnCarrierId &&
        (attacker.isAircraft || (isNavalShipType(attacker) && getAttackRange(attacker, target, nextState) > 1))) {
        nextState.log.push(`Defensive fire: the ${target.type} intercepted ${misses} incoming missile${misses === 1 ? '' : 's'}.`);
      }
      if (hits === 0) continue;

      const tileBefore = new Map(
        getTileUnits(nextState, target.row, target.col)
          .filter((unit) => unit.owner === target.owner && unit.hp > 0)
          .map((unit) => [unit.id, unit.hp] as [string, number]),
      );
      const damageForTarget = navalExtras.soakHitsWithEscorts(nextState, target, hits, {
        includeTarget: true,
        onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} damage.`),
      });
      if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
        target.hp -= damageForTarget;
      }
      navalExtras.recordAttackCredit(nextState, attacker.id, tileBefore, new Map(nextState.units.map((unit) => [unit.id, unit])));

      const originalOwner = target.owner;
      if (infectTargetIfZombieKill(nextState, attacker, target)) {
        primaryTargetInfected = true;
        nextState.log.push(`Player ${attacker.owner} ${attacker.type} infected Player ${originalOwner} ${target.type}.`);
      }
    }

    if (!primaryTargetInfected) {
      nextState.log.push(
        `Player ${primaryAttacker.owner} ${primaryAttacker.type} attacked Player ${target.owner} ${target.type} for ${Math.max(0, targetHpBeforeAttack - Math.max(0, target.hp))} damage.`,
      );
    }

    if (target.hp <= 0 && !primaryTargetInfected) {
      nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
    }
  }

  removeDestroyedUnits(nextState);

  if (
    target.owner === 'pirate' &&
    !nextState.units.some((unit) => unit.id === targetId) &&
    isPlayerNumber(primaryAttacker.owner)
  ) {
    awardPirateKillPoint(nextState, primaryAttacker.owner);
    updateWinner(nextState);
  }

  const survivingTarget = nextState.units.find((u) => u.id === targetId);
  // World map: if aircraft killed a troop, a comrade in that territory avenges it.
  const avenger = survivingTarget ? null : worldMapRules.findAvenger(nextState, primaryAttacker, target, areOwnersAllied,
    (unit, attacker) => getCounterattackDice(unit) > 0 && canUnitCounterattackAgainst(unit, attacker, nextState));
  const counterUnit = survivingTarget ? target : avenger;
  // World map: troops also hit back at anything striking them from their own
  // or a bordering territory (aircraft reach a territory away there).
  const canCounterattack = Boolean(avenger) || isOrthogonallyAdjacent(
    primaryAttacker.row,
    primaryAttacker.col,
    target.row,
    target.col,
  ) || worldMapRules.getTerritoryAttackRange(target, primaryAttacker, nextState) !== null;
  const noCounterattack =
    !counterUnit ||
    primaryTargetInfected ||
    !canUnitCounterattackAgainst(counterUnit, primaryAttacker, nextState) ||
    !canCounterattack;

  if (noCounterattack) {
    if (survivingTarget) {
      if (!canCounterattack) {
        nextState.log.push('Counterattack: none (attacker out of range).');
      } else {
        nextState.log.push('Counterattack: none.');
      }
    } else {
      nextState.log.push('Counterattack: defender destroyed.');
    }
  } else {
    if (avenger) {
      nextState.log.push(`Counterattack: a ${avenger.type === 'marine_raider' ? 'Raider' : 'Marine'} in the same territory fires back to avenge the fallen.`);
    }
    const counterRoll = Math.random();
    const counterHit = counterRoll >= getCounterattackHitChance(counterUnit!, nextState);
    const updatedPrimaryAttacker = nextState.units.find((u) => u.id === primaryAttacker.id);

    nextState.log.push(
      `Counterattack roll: ${counterHit ? 'hit' : 'miss'} (${counterRoll.toFixed(2)}).`,
    );

    if (counterHit && updatedPrimaryAttacker) {
      if (consumeAircraftFlareIfNeeded(nextState, updatedPrimaryAttacker, 1)) {
        nextState.log.push(
          `Counterattack: Player ${counterUnit!.owner} ${counterUnit!.type} forced Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} to burn flares.`,
        );
      } else {
        updatedPrimaryAttacker.hp -= 1;
        nextState.log.push(
          `Counterattack: Player ${counterUnit!.owner} ${counterUnit!.type} hit Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} for 1 damage.`,
        );

        if (updatedPrimaryAttacker.hp <= 0) {
          nextState.log.push(
            `Player ${updatedPrimaryAttacker.owner} ${updatedPrimaryAttacker.type} was destroyed by counterattack.`,
          );
        }
      }
    } else {
      queueMissTileEffect(nextState, primaryAttacker.row, primaryAttacker.col);
      nextState.log.push('Counterattack: miss.');
    }

    removeDestroyedUnits(nextState);

    if (
      primaryAttacker.owner === 'pirate' &&
      updatedPrimaryAttacker &&
      !nextState.units.some((unit) => unit.id === updatedPrimaryAttacker.id) &&
      isPlayerNumber(target.owner)
    ) {
      awardPirateKillPoint(nextState, target.owner);
      updateWinner(nextState);
    }
  }

  // Attackers that never got to fire (target already sunk) keep their attack.
  const spentAttackerIds = firedAttackerIds && firedAttackerIds.length ? firedAttackerIds : attackerIds;
  spentAttackerIds.forEach((id) => {
    const attacker = nextState.units.find((u) => u.id === id);
    if (attacker) markUnitAttacked(attacker);
  });

  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return nextState;
}

/** Spends a unit's attack for the turn (aircraft and split movers keep moving). */
function markUnitAttacked(attacker: Unit): void {
  {
    {
      if (attacker.isAircraft) {
        const remainingMove = typeof attacker.remainingMove === 'number'
          ? attacker.remainingMove
          : getMovementAllowance(attacker);
        attacker.aircraftActionsUsed = getAircraftActionsUsed(attacker) + 1;
        attacker.hasActed = false;
        attacker.remainingMove = remainingMove;
        attacker.aircraftActionStage = 'attacked';
        if (attacker.aircraftActionsUsed >= getAircraftAttackLimit(attacker) && remainingMove <= 0) {
          attacker.hasActed = true;
        }
      } else if (canUnitSplitMove(attacker)) {
        attacker.hasActed = false;
        attacker.remainingMove = typeof attacker.remainingMove === 'number'
          ? attacker.remainingMove
          : getMovementAllowance(attacker);
        attacker.aircraftActionStage = 'attacked';
      } else {
        attacker.attackedThisTurn = true;
        attacker.hasActed = Boolean(attacker.movedThisTurn);
      }
    }
  }
}

/**
 * Fires a unit's special weapon (cruiser SM-6, F/A-18 Harpoon, B-2 JASSM, F-35 sensor
 * link). One store, fired once, reloaded at the shipyard; no return fire.
 */
export function fireSpecialWeapon(state: GameState, player: UnitOwner, actorId: string, targetId: string): { state: GameState; error?: string } {
  const actor = state.units.find((unit) => unit.id === actorId);
  if (!actor || actor.owner !== player || state.activePlayer !== player) return { state, error: 'That special weapon is not available.' };
  const nextState = cloneGameState(state);
  const error = navalExtras.fireSpecial(nextState, actorId, targetId, {
    isEnemy: (a, b) => !areOwnersAllied(nextState, a, b),
    isVisible: (owner, unit) => isUnitVisibleToOwner(nextState, owner, unit),
    isStealthBlocked: (attacker: Unit, target: Unit) => isStealthShotBlocked(attacker, target, nextState),
    canAttackNow: (unit) => canUnitInitiateManualAttack(unit),
    hitChance: (attacker, target) => getAttackHitChance(attacker, target),
    consumeFlare: (s, unit, damage) => consumeAircraftFlareIfNeeded(s, unit, damage),
    removeDestroyed: (s) => removeDestroyedUnits(s),
    markAttacked: (_s, unit) => markUnitAttacked(unit),
    random: () => Math.random(),
    isZombie: (owner) => isZombieOwner(nextState, owner),
    infect: (s, attacker, target) => infectTargetIfZombieKill(s, attacker, target),
  });
  if (error) return { state, error };
  updateWinner(nextState);
  return { state: nextState };
}

function getAutoAttackTarget(
  attacker: Unit,
  state: GameState,
  targetedUnitIds?: Set<string>,
  targetAssignmentCounts?: Map<string, number>,
): Unit | undefined {
  const attackableTargets = state.units.filter((target) => {
    if (
      areOwnersAllied(state, attacker.owner, target.owner) ||
      isDockProtectedByTower(target, state) ||
      !canAttackTarget(attacker, target, state)
    ) {
      return false;
    }

    const distance = manhattanDistance(attacker.row, attacker.col, target.row, target.col);
    return (
      getAttackDice(attacker, target, state) > 0 &&
      distance <= getAttackRange(attacker, target, state)
    );
  });
  if (attackableTargets.length === 0) {
    return undefined;
  }

  const markedTargets = targetedUnitIds?.size
    ? attackableTargets.filter((target) => targetedUnitIds.has(target.id))
    : [];
  if (markedTargets.length > 0) {
    const closestMarkedDistance = Math.min(
      ...markedTargets.map((target) => manhattanDistance(attacker.row, attacker.col, target.row, target.col)),
    );
    const closestMarkedTargets = markedTargets.filter(
      (target) => manhattanDistance(attacker.row, attacker.col, target.row, target.col) === closestMarkedDistance,
    );
    const lowestMarkedHp = Math.min(...closestMarkedTargets.map((target) => target.hp));
    const weakestMarkedTargets = closestMarkedTargets.filter((target) => target.hp === lowestMarkedHp);
    const lowestAssignmentCount = Math.min(
      ...weakestMarkedTargets.map((target) => targetAssignmentCounts?.get(target.id) ?? 0),
    );
    const leastAssignedTargets = weakestMarkedTargets.filter(
      (target) => (targetAssignmentCounts?.get(target.id) ?? 0) === lowestAssignmentCount,
    );
    return leastAssignedTargets[Math.floor(Math.random() * leastAssignedTargets.length)];
  }

  const closestDistance = Math.min(
    ...attackableTargets.map((target) => manhattanDistance(attacker.row, attacker.col, target.row, target.col)),
  );
  const closestTargets = attackableTargets.filter(
    (target) => manhattanDistance(attacker.row, attacker.col, target.row, target.col) === closestDistance,
  );
  const closestTileKeys = [...new Set(closestTargets.map((target) => `${target.row},${target.col}`))];
  const chosenTileKey = closestTileKeys[Math.floor(Math.random() * closestTileKeys.length)];
  const targetsOnChosenTile = closestTargets.filter(
    (target) => `${target.row},${target.col}` === chosenTileKey,
  );
  const highestNewHp = Math.max(...targetsOnChosenTile.map((target) => target.maxHp));
  const toughestTargets = targetsOnChosenTile.filter((target) => target.maxHp === highestNewHp);
  const lowestRemainingHp = Math.min(...toughestTargets.map((target) => target.hp));
  const finalists = toughestTargets.filter((target) => target.hp === lowestRemainingHp);
  return finalists[Math.floor(Math.random() * finalists.length)];
}

export function resolveAutoAttack(
  state: GameState,
  player: PlayerNumber,
  targetedUnitIdList: string[] = [],
): GameState {
  if (state.phase !== 'action' || state.winner || state.activePlayer !== player) {
    return cloneGameState(state);
  }

  let nextState = cloneGameState(state);
  const targetedUnitIds = new Set(
    targetedUnitIdList.filter((unitId) =>
      nextState.units.some(
        (unit) =>
          unit.id === unitId &&
          unit.hp > 0 &&
          !areOwnersAllied(nextState, player, unit.owner),
      ),
    ),
  );
  const targetAssignmentCounts = new Map<string, number>();
  const attackerIds = nextState.units
    .filter(
      (unit) =>
        unit.owner === player &&
        !unit.dockedOnCarrierId &&
        canUnitInitiateManualAttack(unit) &&
        Boolean(getAutoAttackTarget(unit, nextState, targetedUnitIds)),
    )
    .map((unit) => unit.id);

  attackerIds.forEach((attackerId) => {
    if (nextState.winner) {
      return;
    }

    const attacker = nextState.units.find((unit) => unit.id === attackerId);
    if (!attacker || !canUnitInitiateManualAttack(attacker)) {
      return;
    }

    const target = getAutoAttackTarget(attacker, nextState, targetedUnitIds, targetAssignmentCounts);
    if (!target) {
      return;
    }
    targetAssignmentCounts.set(target.id, (targetAssignmentCounts.get(target.id) ?? 0) + 1);

    const beforeAttack = nextState;
    nextState = resolveAttack([attacker.id], target.id, nextState, 'unit');
    // Each volley credits its kills and damage, as a single attack does (veteran dice).
    navalExtras.creditCombat(beforeAttack, nextState, { actorIds: [attacker.id], defenderId: target.id });
  });

  return nextState;
}

export function fireTorpedo(attackerId: string, targetId: string, state: GameState): GameState {
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  const attacker = nextState.units.find((unit) => unit.id === attackerId);
  const target = nextState.units.find((unit) => unit.id === targetId);

  if (!attacker || !target || nextState.winner) {
    return nextState;
  }

  if (!canUnitUseTorpedo(attacker)) {
    return nextState;
  }

  if (!isValidTorpedoTarget(attacker, target, nextState)) {
    return nextState;
  }

  nextState.log.push(
    `Player ${attacker.owner} fired a torpedo from ${attacker.type} at Player ${target.owner} ${target.type}.`,
  );
  nextState.pendingProjectileAnimations = [
    ...(nextState.pendingProjectileAnimations || []),
    {
      type: 'torpedo',
      attackerRow: attacker.row,
      attackerCol: attacker.col,
      targetRow: target.row,
      targetCol: target.col,
      attackerOwner: attacker.owner,
      targetOwner: target.owner,
    },
  ];

  // Escorts soak the hits while afloat; whatever they can't take goes on to the target.
  const damageForTarget = navalExtras.soakHitsWithEscorts(nextState, target, 2, {
    includeTarget: false,
    onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} torpedo damage.`),
  });

  if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
    target.hp -= damageForTarget;
  }

  const originalOwner = target.owner;
  const infectionOccurred = infectTargetIfZombieKill(nextState, attacker, target);

  nextState.log.push(
    infectionOccurred
      ? `Player ${attacker.owner} ${attacker.type} infected Player ${originalOwner} ${target.type} with a torpedo strike.`
      : `Player ${attacker.owner} ${attacker.type} torpedoed Player ${target.owner} ${target.type} for ${damageForTarget} damage.`,
  );

  if (target.hp <= 0 && !infectionOccurred) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  if (
    target.owner === 'pirate' &&
    !nextState.units.some((unit) => unit.id === targetId) &&
    isPlayerNumber(attacker.owner)
  ) {
    awardPirateKillPoint(nextState, attacker.owner);
    updateWinner(nextState);
  }

  attacker.torpedoLoaded = false;
  attacker.attackedThisTurn = true;
  attacker.hasActed = Boolean(attacker.movedThisTurn);

  const survivingTarget = nextState.units.find((unit) => unit.id === targetId);
  nextState.log.push(survivingTarget ? 'Counterattack: none.' : 'Counterattack: defender destroyed.');

  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return nextState;
}

export function fireTomahawk(attackerId: string, targetId: string, state: GameState): GameState {
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  const attacker = nextState.units.find((unit) => unit.id === attackerId);
  const target = nextState.units.find((unit) => unit.id === targetId);

  if (!attacker || !target || nextState.winner) {
    return nextState;
  }

  if (!canUnitUseTomahawk(attacker) || !isValidTomahawkTarget(attacker, target, nextState)) {
    return nextState;
  }

  if (isDockProtectedByTower(target, nextState)) {
    nextState.log.push(
      `Player ${target.owner} dock at (${target.row}, ${target.col}) is protected by a tower.`,
    );
    return nextState;
  }

  nextState.log.push(
    `Player ${attacker.owner} fired a Tomahawk missile from ${attacker.type} at Player ${target.owner} ${target.type}.`,
  );
  nextState.pendingProjectileAnimations = [
    ...(nextState.pendingProjectileAnimations || []),
    {
      type: 'tomahawk',
      attackerRow: attacker.row,
      attackerCol: attacker.col,
      targetRow: target.row,
      targetCol: target.col,
      attackerOwner: attacker.owner,
      targetOwner: target.owner,
    },
  ];

  // Escorts soak the hits while afloat; whatever they can't take goes on to the target.
  const damageForTarget = navalExtras.soakHitsWithEscorts(nextState, target, 2, {
    includeTarget: false,
    onAbsorb: (escort, count) => nextState.log.push(`Escort rule: destroyer ${escort.id} absorbed ${count} missile damage.`),
  });

  if (target.hp > 0 && damageForTarget > 0 && !consumeAircraftFlareIfNeeded(nextState, target, damageForTarget)) {
    target.hp -= damageForTarget;
  }

  const originalOwner = target.owner;
  const infectionOccurred = infectTargetIfZombieKill(nextState, attacker, target);

  nextState.log.push(
    infectionOccurred
      ? `Player ${attacker.owner} ${attacker.type} infected Player ${originalOwner} ${target.type} with a Tomahawk strike.`
      : `Player ${attacker.owner} ${attacker.type} hit Player ${target.owner} ${target.type} with a Tomahawk for ${damageForTarget} damage.`,
  );

  if (target.hp <= 0 && !infectionOccurred) {
    nextState.log.push(`Player ${target.owner} ${target.type} was destroyed.`);
  }

  removeDestroyedUnits(nextState);

  if (
    target.owner === 'pirate' &&
    !nextState.units.some((unit) => unit.id === targetId) &&
    isPlayerNumber(attacker.owner)
  ) {
    awardPirateKillPoint(nextState, attacker.owner);
    updateWinner(nextState);
  }

  attacker.tomahawkCharges = Math.max((attacker.tomahawkCharges || 1) - 1, 0);
  attacker.tomahawkLoaded = attacker.tomahawkCharges > 0;
  attacker.attackedThisTurn = true;
  attacker.hasActed = Boolean(attacker.movedThisTurn);

  const survivingTarget = nextState.units.find((unit) => unit.id === targetId);
  nextState.log.push(survivingTarget ? 'Counterattack: none.' : 'Counterattack: defender destroyed.');

  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return nextState;
}

export function placeMine(attackerId: string, row: number, col: number, state: GameState): GameState {
  const nextState = cloneGameState(state);
  const attacker = nextState.units.find((unit) => unit.id === attackerId);

  if (!attacker || nextState.winner) {
    return nextState;
  }

  if (!canPlaceMineAt(attacker, row, col, nextState)) {
    return nextState;
  }

  const mine = createUnitFromRules(nextState, attacker.owner, 'mine', row, col, true);
  mine.hasActed = true;
  mine.movedThisTurn = true;
  mine.attackedThisTurn = true;
  nextState.units.push(mine);

  attacker.mineLoaded = false;
  attacker.attackedThisTurn = true;
  attacker.hasActed = Boolean(attacker.movedThisTurn);

  nextState.log.push(
    `Player ${attacker.owner} placed a mine from ${attacker.type} at (${row}, ${col}).`,
  );

  updateWinner(nextState);
  return nextState;
}

export function loadAdmiral(carrierId: string, state: GameState): GameState {
  const nextState = cloneGameState(state);
  const carrier = nextState.units.find((unit) => unit.id === carrierId);

  if (!carrier || (carrier.type !== 'carrier' && carrier.type !== 'battleship') || carrier.admiralLoaded) {
    return nextState;
  }

  if (!getAttachedFlagBridge(nextState, carrier.id)) {
    nextState.units.push(createFlagBridgeForCarrier(nextState, carrier));
  }

  carrier.admiralLoaded = true;
  nextState.log.push(
    `Player ${carrier.owner} loaded an Admiral onto ${carrier.type} at shipyard (${carrier.row}, ${carrier.col}).`,
  );

  return nextState;
}

// ---------------------------------------------------------------------------
// Resource phase
// ---------------------------------------------------------------------------

function getShipyardNode(player: PlayerNumber): { row: number; col: number } {
  const shipyard = mapData.shipyards.find((candidate) => candidate.player === player);

  if (!shipyard) {
    throw new Error(`Shipyard not found for player ${player}`);
  }

  return { row: shipyard.row, col: shipyard.col };
}

function getOrthogonalNeighbors(row: number, col: number, state: GameState): Array<{ row: number; col: number }> {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ].filter(
    (candidate) =>
      candidate.row >= 0 &&
      candidate.col >= 0 &&
      candidate.row < state.grid.length &&
      candidate.col < state.grid[0].length,
  );
}

function areTilesAlignedForSupplyChain(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
): boolean {
  const rowDelta = rowB - rowA;
  const colDelta = colB - colA;

  return rowDelta === 0 || colDelta === 0 || Math.abs(rowDelta) === Math.abs(colDelta);
}

function hasIslandBetweenTiles(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
  state: GameState,
): boolean {
  if (!areTilesAlignedForSupplyChain(rowA, colA, rowB, colB)) {
    return true;
  }

  const rowStep = Math.sign(rowB - rowA);
  const colStep = Math.sign(colB - colA);
  let currentRow = rowA + rowStep;
  let currentCol = colA + colStep;

  while (currentRow !== rowB || currentCol !== colB) {
    if (state.grid[currentRow]?.[currentCol] === 1) {
      return true;
    }

    currentRow += rowStep;
    currentCol += colStep;
  }

  return false;
}

function canConnectSupplyChainNodes(
  rowA: number,
  colA: number,
  rowB: number,
  colB: number,
  state: GameState,
): boolean {
  return (
    areTilesAlignedForSupplyChain(rowA, colA, rowB, colB) &&
    !hasIslandBetweenTiles(rowA, colA, rowB, colB, state)
  );
}

function findShortestGridDistanceToShipyard(
  startRow: number,
  startCol: number,
  shipyard: { row: number; col: number },
  state: GameState,
): number {
  const queue: Array<{ row: number; col: number; distance: number }> = [
    { row: startRow, col: startCol, distance: 0 },
  ];
  const visited = new Set<string>([`${startRow},${startCol}`]);

  while (queue.length > 0) {
    const current = queue.shift();

    if (!current) {
      continue;
    }

    if (current.row === shipyard.row && current.col === shipyard.col) {
      return current.distance;
    }

    for (const neighbor of getOrthogonalNeighbors(current.row, current.col, state)) {
      const key = `${neighbor.row},${neighbor.col}`;
      if (visited.has(key)) {
        continue;
      }

      visited.add(key);
      queue.push({
        row: neighbor.row,
        col: neighbor.col,
        distance: current.distance + 1,
      });
    }
  }

  return Number.POSITIVE_INFINITY;
}

export function resolveSupplyChain(playerNumber: PlayerNumber, state: GameState): GameState {
  const nextState = cloneGameState(state);
  const dockedIslands = nextState.islands.filter(
    (island) => island.owner === playerNumber && island.hasDock,
  );

  for (const island of dockedIslands) {
    if (island.storedResources > 0) {
      nextState.players[playerNumber]!.bank += island.storedResources;
      island.storedResources = 0;
    }
  }

  return nextState;
}

export function applyResourcePhase(state: GameState, player: PlayerNumber): GameState {
  let nextState = cloneGameState(state);
  updateHarborTownShipyardControl(nextState);
  nextState = resolveHarborTownSailboatDrift(nextState);
  nextState = resolveArcticIcebergDrift(nextState);
  if (isPirateKillerMode(nextState)) {
    nextState = resolvePirateTurn(nextState);
    updateWinner(nextState);
    if (nextState.winner) {
      return nextState;
    }
  }
  autoLoadLooseSealsForPlayer(nextState, player);
  autoLoadLooseMarinesForPlayer(nextState, player);
  autoLoadLooseAircraftForPlayer(nextState, player);
  if (isSmearEngineerMode(nextState)) {
    const carrier = nextState.units.find((unit) => unit.owner === player && unit.carryingFlagOwner === 'engineer');
    if (carrier) {
      nextState.flagPoints = nextState.flagPoints ?? { 1: 0, 2: 0, 3: 0, 4: 0 };
      nextState.flagPoints[player] += 1;
      nextState.log.push(
        `Player ${player} earned 1 Engineer Point (${nextState.flagPoints[player]}/5).`,
      );
      updateWinner(nextState);
      if (nextState.winner) {
        return nextState;
      }
    }
  }
  if (isKingOfTheHillMode(nextState) && nextState.hill) {
    const controller = getHillController(nextState);
    if (controller === player) {
      nextState.hillPoints = nextState.hillPoints ?? { 1: 0, 2: 0, 3: 0, 4: 0 };
      nextState.hillPoints[player] += 1;
      nextState.log.push(
        `Player ${player} earned 1 Hill Point (${nextState.hillPoints[player]}/${nextState.hill.pointsToWin}).`,
      );
      updateWinner(nextState);
      if (nextState.winner) {
        return nextState;
      }
    }
  }

  const hasShipyard = nextState.shipyards?.some((shipyard) => areOwnersAllied(nextState, shipyard.player, player));
  if (hasShipyard) {
    nextState.players[player]!.bank += config.shipyardIncomePerTurn;
    nextState.log.push(
      `Player ${player} gained ${config.shipyardIncomePerTurn} shipyard income.`,
    );
  }

  nextState.islands.forEach((island) => {
    if (island.owner === player && island.hasDock) {
      island.storedResources += island.value;
    }
  });

  nextState = resolveSupplyChain(player, nextState);
  // World map: whole continents earn Marines to place, as in Risk; armies gather up.
  worldMapRules.grantContinentBonus(nextState, player, null, areOwnersAllied);
  worldMapRules.consolidateTroops(nextState, areOwnersAllied);

  return nextState;
}

// ---------------------------------------------------------------------------
// Tower auto-attacks
// ---------------------------------------------------------------------------

export function processTowerAttacks(state: GameState): GameState {
  const nextState = cloneGameState(state);
  const towers = nextState.units.filter(u => u.type === 'tower');

  for (const tower of towers) {
    const towerRule = unitRules.tower;
    const towerRange = towerRule.range ?? 0;
    const towerDice = towerRule.attackDice ?? 0;
    const canAttackSub = towerRule.canAttackSub ?? true;

    const enemies = nextState.units.filter(u => {
      if (u.owner === tower.owner) return false;
      if (!canAttackTarget(tower, u, nextState)) return false;
      return manhattanDistance(tower.row, tower.col, u.row, u.col) <= towerRange;
    });

    if (enemies.length === 0) continue;

    const target = enemies[0];
    let totalDamage = 0;

    nextState.log.push(
      `Tower ${tower.id} attacks Player ${target.owner} ${target.type} with ${towerDice} ${towerDice === 1 ? 'die' : 'dice'}.`,
    );

    for (let i = 0; i < towerDice; i++) {
      const roll = Math.random();
      const isHit = roll >= getAttackHitChance(tower, target);
      if (isHit) totalDamage += 1;
      nextState.log.push(
        `Tower attack roll ${i + 1}: ${isHit ? 'hit' : 'miss'} (${roll.toFixed(2)}).`,
      );
    }

    if (totalDamage > 0) {
      if (!consumeAircraftFlareIfNeeded(nextState, target, totalDamage)) {
        target.hp -= totalDamage;
        nextState.log.push(
          `Tower ${tower.id} dealt ${totalDamage} damage to Player ${target.owner} ${target.type}.`,
        );
        if (target.hp <= 0) {
          nextState.log.push(
            `Player ${target.owner} ${target.type} was destroyed by tower.`,
          );
        }
      }
    } else {
      nextState.log.push(`Tower ${tower.id} attack missed.`);
    }

    removeDestroyedUnits(nextState);
  }

  return nextState;
}

// ---------------------------------------------------------------------------
// Island capture
// ---------------------------------------------------------------------------

export function captureIsland(
  state: GameState,
  islandRow: number,
  islandCol: number,
): GameState {
  const nextState = cloneGameState(state);
  const player = nextState.activePlayer;
  const island = getIslandAtCell(nextState, islandRow, islandCol);

  if (!island) {
    nextState.log.push(
      `Cannot capture: no island at (${islandRow}, ${islandCol}).`,
    );
    return nextState;
  }

  if (island.isFrozen && !isArcticHillIsland(nextState, island)) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): frozen arctic fields cannot be captured.`,
    );
    return nextState;
  }

  if (island.isRocky) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): rocky harbor approaches cannot hold new structures.`,
    );
    return nextState;
  }

  if (island.isHarborTown) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): Harbor Town tiles cannot hold harbors or towers.`,
    );
    return nextState;
  }

  // Step 1: Tower must be destroyed first via normal combat
  const towerOnIsland = nextState.units.some(
    (u) => u.type === 'tower' && u.row === island.row && u.col === island.col,
  );

  if (towerOnIsland || island.hasTower) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): tower must be destroyed first.`,
    );
    return nextState;
  }

  // Step 2: Enemy dock must be destroyed first
  if (island.owner !== null && !areOwnersAllied(nextState, island.owner, player) && island.hasDock) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): enemy dock must be destroyed first.`,
    );
    return nextState;
  }

  // Your own or a teammate's island has nothing to capture (as offline).
  if (island.owner !== null && areOwnersAllied(nextState, island.owner, player) && !(island.owner === player && !island.hasDock)) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): already controlled by your team.`,
    );
    return nextState;
  }

  // World map: land changes hands only when no enemy is left in it, as when troops take it (as offline).
  if (island.territoryId && worldMapRules.isWorldState(nextState) &&
      !worldMapRules.canTakeTerritory(nextState, island.territoryId, player, areOwnersAllied)) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): enemy forces still hold ${island.territoryName || 'that land'}.`,
    );
    return nextState;
  }

  // Step 3: Amphibious must be on an adjacent tile
  const hasAdjacentAmphibious = nextState.units.some(
    (u) =>
      u.owner === player &&
      u.type === 'amphibious' &&
      isAdjacentToIsland(u, island),
  );

  if (!hasAdjacentAmphibious) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): no adjacent amphibious unit.`,
    );
    return nextState;
  }

  // Step 4: Pay 2 resources to build a dock
  const dockCost = 2;
  if (nextState.players[player]!.bank < dockCost) {
    nextState.log.push(
      `Cannot capture island (${islandRow}, ${islandCol}): insufficient resources (need ${dockCost}, have ${nextState.players[player]!.bank}).`,
    );
    return nextState;
  }

  nextState.players[player]!.bank -= dockCost;

  // Step 5: Set owner
  island.owner = player;

  // Build dock
  island.hasDock = true;
  island.heldByMarines = undefined;
  nextState.units.push(
    createUnitFromRules(nextState, player, 'dock', island.row, island.col, true),
  );

  // Step 6: Raid — gain stored resources
  const raided = island.storedResources;
  nextState.players[player]!.bank += raided;

  nextState.log.push(
      `Player ${player} captured island (${island.row}, ${island.col}). Built dock for ${dockCost}. Gained ${raided} stored resources.`,
  );

  island.storedResources = 0;
  logHillControlTransition(state, nextState);
  // On the world map a harbor can take the last territory: holding every one wins now (as offline).
  updateWinner(nextState);

  return nextState;
}

function getHomeShipyardForPlayer(state: GameState, player: PlayerNumber): { row: number; col: number } | undefined {
  if (state.objectiveMode === 'harbor_town') {
    return state.shipyards?.find((shipyard) => areOwnersAllied(state, shipyard.player, player));
  }
  return state.shipyards?.find((shipyard) => shipyard.player === player)
    || mapData.shipyards.find((shipyard) => shipyard.player === player);
}

function isCapturableBySealUnit(unit: Unit): boolean {
  return unit.type === 'destroyer' || unit.type === 'amphibious';
}

function clearSealCarrierState(state: GameState, transport: Unit): void {
  if (!transport.carryingSealTeamId) {
    return;
  }

  state.units = state.units.filter((unit) => unit.id !== transport.carryingSealTeamId);
  transport.carryingSealTeamId = undefined;
}

function markSealActionSpent(unit: Unit): void {
  if (unit.isAircraft) {
    unit.hasActed = true;
    unit.remainingMove = undefined;
    unit.aircraftActionStage = undefined;
    unit.aircraftActionsUsed = 2;
    return;
  }

  unit.attackedThisTurn = true;
  unit.hasActed = true;
}

function relocateCapturedUnitTowardShipyard(
  unit: Unit,
  state: GameState,
  player: PlayerNumber,
): void {
  const shipyard = getHomeShipyardForPlayer(state, player);
  if (!shipyard) {
    return;
  }

  const currentDistance = manhattanDistance(unit.row, unit.col, shipyard.row, shipyard.col);
  const candidates = [
    { row: unit.row - 1, col: unit.col },
    { row: unit.row + 1, col: unit.col },
    { row: unit.row, col: unit.col - 1 },
    { row: unit.row, col: unit.col + 1 },
    { row: unit.row - 1, col: unit.col - 1 },
    { row: unit.row - 1, col: unit.col + 1 },
    { row: unit.row + 1, col: unit.col - 1 },
    { row: unit.row + 1, col: unit.col + 1 },
  ].filter((candidate) => {
    if (
      candidate.row < 0 ||
      candidate.col < 0 ||
      candidate.row >= state.grid.length ||
      candidate.col >= state.grid[0].length
    ) {
      return false;
    }

    if (manhattanDistance(candidate.row, candidate.col, shipyard.row, shipyard.col) >= currentDistance) {
      return false;
    }

    return movement.canUnitEndOnTile(unit, candidate.row, candidate.col, state, { unitRules, config });
  });

  candidates.sort(
    (a, b) =>
      manhattanDistance(a.row, a.col, shipyard.row, shipyard.col) -
      manhattanDistance(b.row, b.col, shipyard.row, shipyard.col),
  );

  if (candidates[0]) {
    unit.row = candidates[0].row;
    unit.col = candidates[0].col;
  }
}

export function loadSealTeam(
  state: GameState,
  transportId: string,
): GameState {
  const nextState = cloneGameState(state);
  const transport = nextState.units.find((unit) => unit.id === transportId);

  if (!transport || !canUnitTransportSeal(transport) || transport.carryingSealTeamId) {
    return nextState;
  }

  if (isSubmergedSubmarine(transport)) {
    return nextState;
  }

  if (transport.type === 'swcc' && getTransportedInfantryCountForUnit(nextState, transport.id) >= 1) {
    return nextState;
  }

  const seal = nextState.units.find(
    (unit) =>
      unit.type === 'seal' &&
      !unit.transportedByUnitId &&
      unit.owner === transport.owner &&
      unit.row === transport.row &&
      unit.col === transport.col,
  );

  if (!seal) {
    return nextState;
  }

  seal.transportedByUnitId = transport.id;
  seal.row = transport.row;
  seal.col = transport.col;
  transport.carryingSealTeamId = seal.id;
  nextState.log.push(`Player ${transport.owner} loaded a SEAL Team onto ${transport.type}.`);
  return nextState;
}

export function deploySealTeam(
  state: GameState,
  actorId: string,
  targetRow: number,
  targetCol: number,
): GameState {
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  const actionContext = getSealActionUnit(nextState, actorId);

  if (!actionContext) {
    return nextState;
  }

  const { seal, actingUnit } = actionContext;
  const battleCryTileKey = `${seal.row},${seal.col}`;

  if (manhattanDistance(seal.row, seal.col, targetRow, targetCol) !== 1) {
    return nextState;
  }

  const island = getIslandAtCell(nextState, targetRow, targetCol);
  // An enemy island only: a teammate's island is never taken (as the action menu offers).
  if (island && island.owner && !areOwnersAllied(nextState, island.owner, seal.owner) && isPlayerNumber(seal.owner)) {
    // World maps: land with enemies still in it can't be raided (troops must clear it first).
    const worldTerritory = island.territoryId && worldMapRules.isWorldState(nextState) ? island.territoryId : null;
    if (worldTerritory && !worldMapRules.canSealRaidTerritory(nextState, worldTerritory, seal.owner, areOwnersAllied)) {
      return nextState;
    }
    island.owner = seal.owner;
    if (worldTerritory) worldMapRules.takeTerritoryBySealRaid(nextState, worldTerritory, seal.owner);
    nextState.units.forEach((unit) => {
      if (
        unit.row === island.row &&
        unit.col === island.col &&
        (unit.type === 'dock' || unit.type === 'tower')
      ) {
        unit.owner = seal.owner;
      }
    });
    clearSealTransportLink(nextState, seal);
    clearSealCarrierState(nextState, actingUnit);
    nextState.units = nextState.units.filter((unit) => unit.id !== seal.id);
    nextState.pendingBattleCryTileKeys = [
      ...(nextState.pendingBattleCryTileKeys || []),
      battleCryTileKey,
    ];
    markSealActionSpent(actingUnit);
    nextState.log.push(`Player ${seal.owner} deployed a SEAL Team to capture island (${targetRow}, ${targetCol}).`);
    updateWinner(nextState);
    logHillControlTransition(previousState, nextState);
    return nextState;
  }

  const target = getTileUnits(nextState, targetRow, targetCol).find(
    (unit) => !areOwnersAllied(nextState, unit.owner, seal.owner) && isCapturableBySealUnit(unit),
  );

  if (!target) {
    return nextState;
  }

  const originalOwner = target.owner;
  const originalEnemyCount = getTileUnits(nextState, target.row, target.col).filter(
    (unit) => unit.owner === originalOwner,
  ).length;

  target.owner = seal.owner;
  target.hasActed = true;
  target.movedThisTurn = true;
  target.attackedThisTurn = true;
  nextState.units.forEach((unit) => {
    if (unit.dockedOnCarrierId === target.id || unit.transportedByUnitId === target.id) {
      unit.owner = seal.owner;
    }
  });

  if (originalEnemyCount > 1 && isPlayerNumber(seal.owner)) {
    relocateCapturedUnitTowardShipyard(target, nextState, seal.owner);
  }

  clearSealTransportLink(nextState, seal);
  clearSealCarrierState(nextState, actingUnit);
  nextState.units = nextState.units.filter((unit) => unit.id !== seal.id);
  nextState.pendingBattleCryTileKeys = [
    ...(nextState.pendingBattleCryTileKeys || []),
    battleCryTileKey,
  ];
  markSealActionSpent(actingUnit);
  nextState.log.push(`Player ${seal.owner} deployed a SEAL Team to capture ${target.type}.`);
  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return nextState;
}


/** Ramming: a damaged ship sinks itself into an adjacent enemy ship (see shared/naval-extras.js). */
export function ramShip(rammerId: string, targetId: string, state: GameState): { state: GameState; error?: string } {
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  const isEnemy = (a: UnitOwner, b: UnitOwner) => !areOwnersAllied(nextState, a, b);
  const result = navalExtras.applyRam(nextState, rammerId, targetId, isEnemy);
  if (!result.ok) return { state, error: result.error };
  navalExtras.creditCombat(previousState, nextState, { actorIds: [rammerId], defenderId: null, selfLossIds: [rammerId] });
  removeDestroyedUnits(nextState);
  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return { state: nextState };
}

/** Prize crew: marines capture a crippled (1 HP) enemy ship next to them. */
export function boardShip(marineId: string, targetId: string, state: GameState): { state: GameState; error?: string } {
  const nextState = cloneGameState(state);
  const previousState = cloneGameState(state);
  const isEnemy = (a: UnitOwner, b: UnitOwner) => !areOwnersAllied(nextState, a, b);
  const result = navalExtras.applyBoarding(nextState, marineId, targetId, isEnemy);
  if (!result.ok) return { state, error: result.error };
  if (result.creditUnitId) {
    const credited = nextState.units.find((unit) => unit.id === result.creditUnitId);
    if (credited) credited.kills = (credited.kills ?? 0) + 1;
  }
  updateWinner(nextState);
  logHillControlTransition(previousState, nextState);
  return { state: nextState };
}
