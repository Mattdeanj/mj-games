import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, resolveAutoAttack } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeState(units: Unit[]): GameState {
  units = [
    ...units,
    makeUnit({ id: 'home1', type: 'carrier', owner: 1, row: 0, col: 0 }),
    makeUnit({ id: 'home2', type: 'carrier', owner: 2, row: 14, col: 14 }),
  ];
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => 0)), log: [], winner: null,
  } as GameState;
}

describe('Auto Attack credits kills like a single attack (veteran dice)', () => {
  it('the shooter that sinks a ship gets the kill and nothing is left over', () => {
    const state = makeState([
      makeUnit({ id: 'bb', type: 'battleship', owner: 1, row: 7, col: 5, kills: 2 }),
      makeUnit({ id: 'ff', type: 'frigate', owner: 2, row: 7, col: 7, hp: 1 }),
    ]);
    const real = Math.random;
    Math.random = () => 0.99;
    let next: GameState;
    try { next = resolveAutoAttack(state, 1); } finally { Math.random = real; }
    assert.equal(next.units.find((u) => u.id === 'ff'), undefined, 'the frigate sank');
    const bb = next.units.find((u) => u.id === 'bb');
    assert.equal(bb?.kills, 3, 'the battleship earns its third kill (a veteran)');
    assert.ok((bb?.damageDealt ?? 0) >= 1, 'and the damage');
    assert.equal((next as GameState & { attackCredits?: unknown }).attackCredits, undefined, 'no credit left for a later attack');
  });
});
