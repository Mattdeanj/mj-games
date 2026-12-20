import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveAttack, unitRules } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const worldMap = require('../../shared/world-map.js');

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeWorldState(units: Unit[], objectiveMode: string): GameState {
  const islands = worldMap.getTerritories().map((t: any) => ({ ...t, owner: null, value: t.value ?? 1, storedResources: 0, hasDock: false }));
  const size = worldMap.GRID_SIZE;
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  islands.forEach((island: any) => island.cells.forEach((c: any) => { grid[c.row][c.col] = 1; }));
  return {
    turn: 3, activePlayer: 2, phase: 'action', objectiveMode,
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands, hill: null, hillPoints: { 1: 0, 2: 0 }, flagPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid, log: [], winner: null,
  } as unknown as GameState;
}

/** A P1 SEAL carrying a flag alone in Japan, and a big P2 army next door in Kamchatka that attacks it. */
function battle(flagOwner: 2 | 'engineer', objectiveMode: string) {
  const japan = worldMap.getTerritories().find((t: any) => t.territoryId === 'japan');
  const kamchatka = worldMap.getTerritories().find((t: any) => t.territoryId === 'kamchatka');
  const at = japan.cells[0];
  const from = kamchatka.cells[0];
  const units: Unit[] = [makeUnit({ id: 'seal', type: 'seal', owner: 1, row: at.row, col: at.col, carryingFlagOwner: flagOwner } as any)];
  for (let i = 0; i < 12; i += 1) units.push(makeUnit({ id: 'm' + i, type: 'marine', owner: 2, row: from.row, col: from.col }));
  const state = makeWorldState(units, objectiveMode);
  (state as any).flags = [{ owner: flagOwner, homeRow: 0, homeCol: 0, row: at.row, col: at.col, carriedByUnitId: 'seal' }];
  const realRandom = Math.random;
  let next: GameState = state;
  try {
    let x = 7;
    Math.random = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
    for (let i = 0; i < 5 && next.units.some((u) => u.id === 'seal'); i += 1) next = resolveAttack(['m0'], 'seal', next, 'risk_blitz');
  } finally { Math.random = realRandom; }
  return { next, at };
}

describe('World map flags in troop battles', () => {
  it('a troop carrying a flag drops it where it falls (Capture the Flag)', () => {
    const { next, at } = battle(2, 'capture_flag');
    assert.ok(!next.units.some((u) => u.id === 'seal'), 'the SEAL fell');
    const flag = (next as any).flags[0];
    assert.equal(flag.carriedByUnitId, undefined, 'the flag is no longer held by a unit that is gone');
    assert.deepEqual([flag.row, flag.col], [at.row, at.col]);
    assert.ok(next.log.some((line) => line.includes("Player 2's flag was dropped")));
  });

  it('the Engineer flag is dropped too (Smear the Engineer)', () => {
    const { next } = battle('engineer', 'smear_engineer');
    const flag = (next as any).flags[0];
    assert.equal(flag.carriedByUnitId, undefined);
    assert.ok(next.log.some((line) => line.includes('The Engineer flag was dropped')));
  });

  it('a flag follows its troop when troops gather on one square', () => {
    const land = worldMap.getTerritories().find((t: any) => t.cells.length >= 2);
    const [a, b] = land.cells;
    const state = makeWorldState([
      makeUnit({ id: 'seal', type: 'seal', owner: 1, row: b.row, col: b.col, carryingFlagOwner: 2 } as any),
      makeUnit({ id: 'm', type: 'marine', owner: 1, row: a.row, col: a.col }),
    ], 'capture_flag');
    (state as any).flags = [{ owner: 2, homeRow: 0, homeCol: 0, row: b.row, col: b.col, carriedByUnitId: 'seal' }];
    worldMap.consolidateTroops(state, () => false);
    const seal = state.units.find((u) => u.id === 'seal')!;
    const flag = (state as any).flags[0];
    assert.deepEqual([flag.row, flag.col], [seal.row, seal.col]);
  });
});
