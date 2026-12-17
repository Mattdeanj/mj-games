import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, createUnitFromRules, applyMove } from '../gameEngine';
import type { Unit, GameState, UnitType, UnitOwner } from '../../shared/types';

// Rules audit 2026-12-17 (what happens after a move, online vs offline):
// - Capture the flag in a team game: the client lets any shipyard of your side count as home,
//   never lets you lift a teammate's flag from its home square, and sends a teammate's flag back
//   to base. The server only knew your own shipyard and own flag, so online a teammate's flag
//   could be picked up at home and "won" with.
// - A move's cost: the server counted the straight line, so a helicopter, F-35 or SWCC that went
//   round an island or a blocking fleet kept move points it had spent (offline it didn't).
function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: UnitOwner }): Unit {
  const rule = unitRules[overrides.type];
  const base = createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} } as unknown as GameState, overrides.owner as 1, overrides.type, 0, 0, false) as Unit;
  return { ...base, hp: rule.hp, maxHp: rule.hp, attackedThisTurn: false, hasActed: false, movedThisTurn: false, ...overrides };
}

function makeState(units: Unit[], extra: Record<string, unknown> = {}): GameState {
  return {
    turn: 3, activePlayer: 3, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 }, 3: { bank: 0 } },
    teams: { 1: 'A', 3: 'A', 2: 'B' },
    objectiveMode: 'capture_flag',
    units: [
      ...units,
      makeUnit({ id: 'home1', type: 'carrier', owner: 1, row: 0, col: 0 }),
      makeUnit({ id: 'home2', type: 'carrier', owner: 2, row: 14, col: 14 }),
      makeUnit({ id: 'home3', type: 'carrier', owner: 3, row: 14, col: 0 }),
    ],
    islands: [], hill: null, hillPoints: { 1: 0, 2: 0, 3: 0 }, piratePoints: { 1: 0, 2: 0, 3: 0 },
    shipyards: [{ player: 1, row: 2, col: 2 }, { player: 2, row: 12, col: 12 }, { player: 3, row: 12, col: 2 }],
    flags: [
      { owner: 1, homeRow: 2, homeCol: 3, row: 2, col: 3 },
      { owner: 2, homeRow: 12, homeCol: 11, row: 12, col: 11 },
    ],
    droppedResources: [],
    grid: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => 0)), log: [], winner: null,
    ...extra,
  } as unknown as GameState;
}

const find = (state: GameState, id: string) => state.units.find((u) => u.id === id)!;

describe('Capture the flag in team games', () => {
  it("leaves a teammate's flag on its home square", () => {
    const ship = makeUnit({ id: 'ff', type: 'frigate', owner: 3, row: 2, col: 5 });
    const next = applyMove(ship, 2, 3, makeState([ship]));
    assert.equal(find(next, 'ff').carryingFlagOwner, undefined);
    assert.equal(next.flags?.[0].carriedByUnitId, undefined);
  });

  it("sends a teammate's flag back to base instead of winning with it", () => {
    const ship = makeUnit({ id: 'ff', type: 'frigate', owner: 3, row: 12, col: 4, carryingFlagOwner: 1 });
    const state = makeState([ship]);
    state.flags![0] = { ...state.flags![0], row: 12, col: 4, carriedByUnitId: 'ff' };
    const next = applyMove(ship, 12, 2, state);
    assert.equal(next.winner, null);
    assert.equal(find(next, 'ff').carryingFlagOwner, undefined);
    assert.deepEqual([next.flags![0].row, next.flags![0].col], [2, 3]);
  });

  it("wins when the enemy flag reaches a teammate's shipyard", () => {
    const ship = makeUnit({ id: 'ff', type: 'frigate', owner: 3, row: 2, col: 4, carryingFlagOwner: 2 });
    const state = makeState([ship]);
    state.flags![1] = { ...state.flags![1], row: 2, col: 4, carriedByUnitId: 'ff' };
    const next = applyMove(ship, 2, 2, state);
    assert.equal(next.winner, 3);
  });
});

describe('Split moves pay for detours', () => {
  it('a SWCC that goes round an enemy ship keeps only what is left', () => {
    const swcc = makeUnit({ id: 's', type: 'swcc', owner: 3, row: 7, col: 5 });
    const blocker2 = makeUnit({ id: 'e2', type: 'destroyer', owner: 2, row: 7, col: 6 });
    const state = makeState([swcc, blocker2]);
    const allowance = unitRules.swcc.move ?? 0;
    const next = applyMove(swcc, 7, 7, state);
    const moved = find(next, 's');
    assert.deepEqual([moved.row, moved.col], [7, 7]);
    // Round the destroyer: up (or down), two across, back = 4, not the straight line's 2.
    assert.equal(moved.remainingMove, Math.max(allowance - 4, 0) || undefined);
  });
});
