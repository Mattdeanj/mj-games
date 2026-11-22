import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMove, applyResourcePhase, autoPlaceReinforcements, getValidMoves, placeReinforcement, unitRules, worldMapRules,
} from '../gameEngine';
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

const cellOf = (id: string, k = 0) => {
  const t = worldMap.getTerritories().find((x: any) => x.territoryId === id);
  return t.cells[k % t.cells.length];
};
const marine = (id: string, owner: 1 | 2, territory: string, k = 0) =>
  makeUnit({ id, type: 'marine', owner, ...cellOf(territory, k) });
const territoriesReached = (state: GameState, units: Unit | Unit[]) =>
  new Set(getValidMoves(units, state).map(([r, c]) => worldMap.getTerritoryAt(state, r, c) || 'WATER'));

describe('World map Risk rules', () => {
  it('troops cross water only on sea lanes and never wade in', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1)]);
    const reached = territoriesReached(state, state.units[0]);
    assert.ok(reached.has('north_africa'), 'Brazil-North Africa sea lane');
    assert.ok(reached.has('peru'));
    assert.ok(!reached.has('WATER'));
    assert.ok(!reached.has('congo'), 'one territory per turn');
  });

  it('a lone troop has to hold its territory', () => {
    const state = makeWorldState([marine('a', 1, 'peru')]);
    assert.deepEqual([...territoriesReached(state, state.units[0])], ['peru']);
  });

  it('troops in one territory march together, leaving one behind', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), marine('c', 1, 'brazil')]);
    const dest = cellOf('north_africa');
    assert.ok(!territoriesReached(state, state.units).has('north_africa'), 'all three cannot leave');
    const next = applyMove([state.units[0], state.units[1]], dest.row, dest.col, state);
    const moved = next.units.filter((u) => u.row === dest.row && u.col === dest.col);
    assert.equal(moved.length, 2);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, 1, 'troops took the territory');
  });

  it('cannot take a territory while enemy units are in it', () => {
    const state = makeWorldState([marine('a', 1, 'brazil'), marine('b', 1, 'brazil', 1), marine('e', 2, 'north_africa', 2)]);
    const dest = cellOf('north_africa');
    const next = applyMove(state.units[0], dest.row, dest.col, state);
    assert.equal(next.islands.find((i: any) => i.territoryId === 'north_africa')!.owner, null);
  });

  it('holding a continent gives its Risk bonus to place on your land', () => {
    const state = makeWorldState([]);
    state.islands.filter((i: any) => i.continent === 'australia').forEach((i) => { i.owner = 1; });
    const next = applyResourcePhase(state, 1);
    assert.equal(next.players[1].reinforcements, 2);
    const own = cellOf('eastern_australia');
    const enemy = cellOf('brazil');
    assert.ok(placeReinforcement(next, 1, enemy.row, enemy.col).error);
    const placed = placeReinforcement(next, 1, own.row, own.col).state;
    assert.equal(placed.players[1].reinforcements, 1);
    assert.equal(placed.units.filter((u) => u.type === 'marine').length, 1);
    autoPlaceReinforcements(placed, 1);
    assert.equal(placed.players[1].reinforcements, 0);
    assert.equal(placed.units.filter((u) => u.type === 'marine').length, 2);
    assert.ok(worldMapRules.isWorldState(placed));
  });
});
