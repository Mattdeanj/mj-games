import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createUnitFromRules, fireTorpedo, fireTomahawk } from '../gameEngine';
import type { GameState, Unit, UnitType } from '../../shared/types';

// Rules audit 2026-12-19 (mines over whole games): "Mines cannot be attacked" (Special Weapons: Mine), yet a
// Tomahawk or a torpedo could be fired at an enemy mine and blow it away. Both engines now refuse.
function makeState(units: Unit[]): GameState {
  const grid = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => 0));
  return {
    turn: 2, activePlayer: 1, phase: 'action', players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid, log: [], winner: null,
  } as unknown as GameState;
}
const blank = makeState([]);
const make = (id: string, type: UnitType, owner: 1 | 2, row: number, col: number): Unit =>
  ({ ...createUnitFromRules(blank, owner, type, row, col, false), id });
const mineLeft = (state: GameState) => state.units.some((u) => u.id === 'm' && u.hp > 0);

describe('Mines cannot be attacked', () => {
  it('by a Tomahawk', () => {
    const state = makeState([{ ...make('d', 'destroyer', 1, 5, 2), tomahawkCharges: 1, tomahawkLoaded: true, radarOn: true }, make('m', 'mine', 2, 5, 5)]);
    const after = fireTomahawk('d', 'm', state);
    assert.ok(mineLeft(after), 'the mine is still there');
    assert.equal(after.units.find((u) => u.id === 'd')?.tomahawkCharges, 1, 'the missile was not spent');
  });
  it('by a torpedo', () => {
    const state = makeState([{ ...make('s', 'submarine', 1, 5, 5), torpedoLoaded: true }, make('m', 'mine', 2, 5, 6)]);
    const after = fireTorpedo('s', 'm', state);
    assert.ok(mineLeft(after), 'the mine is still there');
    assert.equal(after.units.find((u) => u.id === 's')?.torpedoLoaded, true, 'the torpedo was not spent');
  });
});
