import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, createUnitFromRules, fireTorpedo, fireTomahawk } from '../gameEngine';
import type { GameState, Unit, UnitType } from '../../shared/types';

function makeState(units: Unit[], land: Array<[number, number]> = []): GameState {
  const grid = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => 0));
  land.forEach(([row, col]) => { grid[row][col] = 1; });
  return {
    turn: 2, activePlayer: 1, phase: 'action', players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid, log: [], winner: null,
  } as unknown as GameState;
}
const blank = makeState([]);
const make = (id: string, type: UnitType, owner: 1 | 2 | 'neutral', row: number, col: number): Unit =>
  ({ ...createUnitFromRules(blank, owner as 1 | 2, type, row, col, false), id });
const hpOf = (state: GameState, id: string) => state.units.find((u) => u.id === id)?.hp;

describe('Torpedoes', () => {
  it('fire diagonally', () => {
    const state = makeState([make('s', 'submarine', 1, 5, 5), make('d', 'battleship', 2, 6, 6)]);
    assert.equal(hpOf(fireTorpedo('s', 'd', state), 'd'), unitRules.battleship.hp - 2);
  });

  it('pass ships in between', () => {
    const state = makeState([make('s', 'submarine', 1, 5, 5), make('f', 'frigate', 2, 5, 6), make('d', 'battleship', 2, 5, 7)]);
    assert.equal(hpOf(fireTorpedo('s', 'd', state), 'd'), unitRules.battleship.hp - 2);
  });

  it('are blocked by land or an iceberg in between', () => {
    const blocked = makeState([make('s', 'submarine', 1, 5, 5), make('d', 'battleship', 2, 5, 7)], [[5, 6]]);
    assert.equal(hpOf(fireTorpedo('s', 'd', blocked), 'd'), unitRules.battleship.hp);
    const ice = makeState([make('s', 'submarine', 1, 5, 5), make('i', 'iceberg', 'neutral', 5, 6), make('d', 'battleship', 2, 5, 7)]);
    assert.equal(hpOf(fireTorpedo('s', 'd', ice), 'd'), unitRules.battleship.hp);
  });

  it('go around a corner when one route is open', () => {
    const state = makeState([make('s', 'submarine', 1, 5, 5), make('d', 'battleship', 2, 6, 6)], [[5, 6]]);
    assert.equal(hpOf(fireTorpedo('s', 'd', state), 'd'), unitRules.battleship.hp - 2, 'the route through (6,5) is open water');
    const shut = makeState([make('s', 'submarine', 1, 5, 5), make('d', 'battleship', 2, 6, 6)], [[5, 6], [6, 5]]);
    assert.equal(hpOf(fireTorpedo('s', 'd', shut), 'd'), unitRules.battleship.hp, 'land on both routes');
  });

  it('still reach only 2 squares', () => {
    const state = makeState([make('s', 'submarine', 1, 5, 5), make('d', 'battleship', 2, 5, 8)]);
    assert.equal(hpOf(fireTorpedo('s', 'd', state), 'd'), unitRules.battleship.hp);
  });
});

describe('Tomahawks', () => {
  it('need the firing ship\'s radar on; submarines fire without one', () => {
    const silent = makeState([{ ...make('d', 'destroyer', 1, 5, 2), radarOn: false }, make('b', 'battleship', 2, 5, 6)]);
    assert.equal(hpOf(fireTomahawk('d', 'b', silent), 'b'), unitRules.battleship.hp, 'silent destroyer cannot fire');
    const lit = makeState([make('d', 'destroyer', 1, 5, 2), make('b', 'battleship', 2, 5, 6)]);
    assert.ok((hpOf(fireTomahawk('d', 'b', lit), 'b') ?? 0) < unitRules.battleship.hp, 'radar on: it fires');
    const sub = makeState([{ ...make('s', 'submarine', 1, 5, 2), tomahawkCharges: 1, tomahawkLoaded: true }, make('b', 'battleship', 2, 5, 6)]);
    assert.ok((hpOf(fireTomahawk('s', 'b', sub), 'b') ?? 0) < unitRules.battleship.hp, 'the sub fires with no radar');
  });
});
