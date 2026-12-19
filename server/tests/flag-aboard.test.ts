import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, createUnitFromRules, applyMove } from '../gameEngine';
import type { Unit, GameState, UnitType, UnitOwner } from '../../shared/types';

// Rules audit 2026-12-19 (Capture the Flag played by people): a Marine Squad that picked up a flag and
// then went aboard (an amphibious ship or a helicopter picking it up) kept the flag, but the flag stayed
// on the square where it boarded while the ship sailed on: drawn in the wrong place, and its carrier
// somewhere else. Both engines had it; the flag now goes along with the squad.
function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: UnitOwner }): Unit {
  const rule = unitRules[overrides.type];
  const base = createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} } as unknown as GameState, overrides.owner as 1, overrides.type, 0, 0, false) as Unit;
  return { ...base, hp: rule.hp, maxHp: rule.hp, attackedThisTurn: false, hasActed: false, movedThisTurn: false, ...overrides };
}

function makeState(units: Unit[], extra: Record<string, unknown> = {}): GameState {
  return {
    turn: 3, activePlayer: 1, phase: 'action',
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

describe('a flag carried aboard', () => {
  it('goes along with the Marine Squad when its ship sails', () => {
    const amph = makeUnit({ id: 'amph', type: 'amphibious', owner: 1, row: 6, col: 6 });
    const squad = makeUnit({ id: 'sq', type: 'marine', owner: 1, row: 6, col: 6, transportedByUnitId: 'amph', carryingFlagOwner: 2 });
    const state = makeState([amph, squad]);
    state.flags![1] = { ...state.flags![1], row: 6, col: 6, carriedByUnitId: 'sq' };
    const next = applyMove(amph, 6, 8, state);
    assert.deepEqual([find(next, 'sq').row, find(next, 'sq').col], [6, 8]);
    assert.deepEqual([next.flags![1].row, next.flags![1].col, next.flags![1].carriedByUnitId], [6, 8, 'sq']);
    assert.equal(next.winner, null);
  });

  it('leaves the other flags where they are', () => {
    const amph = makeUnit({ id: 'amph', type: 'amphibious', owner: 1, row: 6, col: 6 });
    const squad = makeUnit({ id: 'sq', type: 'marine', owner: 1, row: 6, col: 6, transportedByUnitId: 'amph' });
    const next = applyMove(amph, 6, 8, makeState([amph, squad]));
    assert.deepEqual(next.flags!.map((f) => [f.row, f.col, f.carriedByUnitId]), [[2, 3, undefined], [12, 11, undefined]]);
  });
});
