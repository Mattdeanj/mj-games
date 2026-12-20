import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { captureIsland, unitRules } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const worldMap = require('../../shared/world-map.js');

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

/** World map, P2 owns Alaska (no dock); a P1 assault ship on water next to it; extra units placed on a land cell. */
function setup(extra: (cell: { row: number; col: number }) => Unit[]) {
  const islands = worldMap.getTerritories().map((t: any) => ({ ...t, owner: null, value: t.value ?? 1, storedResources: 0, hasDock: false }));
  const size = worldMap.GRID_SIZE;
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  islands.forEach((island: any) => island.cells.forEach((c: any) => { grid[c.row][c.col] = 1; }));
  const state = {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 10 }, 2: { bank: 0 } },
    units: [] as Unit[], islands, hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid, log: [], winner: null,
  } as unknown as GameState;
  const island = state.islands.find((i: any) => i.territoryId === 'alaska') as any;
  island.owner = 2;
  for (const cell of island.cells) {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const row = cell.row + dr; const col = cell.col + dc;
      if (row < 0 || col < 0 || row >= size || col >= size || worldMap.getTerritoryAt(state, row, col)) continue;
      state.units.push(makeUnit({ id: 'amph', type: 'amphibious', owner: 1, row, col }), ...extra(cell));
      return { state, island };
    }
  }
  throw new Error('no water next to alaska');
}

describe('World map harbors built by assault ships', () => {
  it('an assault ship cannot take land enemy troops still hold', () => {
    const { state, island } = setup((cell) => [makeUnit({ id: 'm2', type: 'marine', owner: 2, ...cell })]);
    const next = captureIsland(state, island.row, island.col);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'alaska')!.owner, 2);
    assert.equal(next.players[1]!.bank, 10, 'nothing paid');
    assert.ok(!next.units.some((u) => u.type === 'dock'), 'no dock built');
  });

  it('an assault ship builds a harbor on enemy land nobody holds', () => {
    const { state, island } = setup(() => []);
    const next = captureIsland(state, island.row, island.col);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'alaska')!.owner, 1);
    assert.equal(next.players[1]!.bank, 8);
  });

  it('a harbor that takes the last territory wins at once', () => {
    const { state, island } = setup(() => []);
    (state as any).objectiveMode = 'capture_flag';
    state.islands.forEach((i: any) => { if (i !== island) i.owner = 1; });
    state.units.push(makeUnit({ id: 'p2-ship', type: 'destroyer', owner: 2, row: 0, col: 0 }));
    const next = captureIsland(state, island.row, island.col);
    assert.equal(next.winner, 1);
  });
});
