import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deploySealTeam, unitRules } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const worldMap = require('../../shared/world-map.js');

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeWorldState(units: Unit[]): GameState {
  const islands = worldMap.getTerritories().map((t: any) => ({ ...t, owner: null, value: t.value ?? 1, storedResources: 0, hasDock: false }));
  const size = worldMap.GRID_SIZE;
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  islands.forEach((island: any) => island.cells.forEach((c: any) => { grid[c.row][c.col] = 1; }));
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands, hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid, log: [], winner: null,
  } as unknown as GameState;
}

/** A P1 destroyer carrying a SEAL on a water square next to a cell of the given territory, which P2 owns. */
function raidSetup(territoryId: string, extra: (cell: { row: number; col: number }) => Unit[]) {
  const state = makeWorldState([]);
  const island = state.islands.find((i: any) => i.territoryId === territoryId) as any;
  island.owner = 2;
  for (const cell of island.cells) {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const row = cell.row + dr; const col = cell.col + dc;
      if (row < 0 || col < 0 || row >= worldMap.GRID_SIZE || col >= worldMap.GRID_SIZE || worldMap.getTerritoryAt(state, row, col)) continue;
      state.units.push(
        makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row, col, carryingSealTeamId: 'seal' } as any),
        makeUnit({ id: 'seal', type: 'seal', owner: 1, row, col, transportedByUnitId: 'dd' }),
        ...extra(cell),
      );
      return { state, island, target: cell };
    }
  }
  throw new Error('no water next to ' + territoryId);
}

describe('World map SEAL raids', () => {
  it('a SEAL raid cannot take land enemy troops still hold', () => {
    const { state, target } = raidSetup('alaska', (cell) => [makeUnit({ id: 'm2', type: 'marine', owner: 2, ...cell })]);
    const next = deploySealTeam(state, 'dd', target.row, target.col);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'alaska')!.owner, 2);
    assert.ok(next.units.some((u) => u.id === 'seal'), 'the SEAL is not spent');
  });

  it('a SEAL raid on empty enemy land takes it with its dock', () => {
    const { state, island, target } = raidSetup('alaska', () => []);
    const other = island.cells.find((c: any) => c.row !== target.row || c.col !== target.col) || target;
    state.units.push(makeUnit({ id: 'dock2', type: 'dock', owner: 2, row: other.row, col: other.col }));
    const next = deploySealTeam(state, 'dd', target.row, target.col);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'alaska')!.owner, 1);
    assert.equal(next.units.find((u) => u.id === 'dock2')!.owner, 1);
    assert.ok(!next.units.some((u) => u.id === 'seal'), 'the SEAL is spent');
  });
});
