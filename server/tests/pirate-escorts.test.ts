import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, resolvePirateAttackDirectly, createUnitFromRules } from '../gameEngine';
import type { Unit, GameState, UnitType, UnitOwner } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: UnitOwner }): Unit {
  const rule = unitRules[overrides.type];
  const base = createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} } as unknown as GameState, overrides.owner as 1, overrides.type, 0, 0, false) as Unit;
  return { ...base, hp: rule.hp, maxHp: rule.hp, ...overrides };
}

function makeState(units: Unit[]): GameState {
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units: [...units, makeUnit({ id: 'home2', type: 'carrier', owner: 2, row: 14, col: 14 })],
    islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, piratePoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => 0)), log: [], winner: null,
  } as GameState;
}

function withRolls<T>(value: number, fn: () => T): T {
  const real = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = real; }
}

const hpOf = (state: GameState, id: string) => state.units.find((u) => u.id === id)?.hp ?? 0;

describe('Pirate attacks follow the escort rule', () => {
  it('a destroyer on the carrier tile takes the hits first', () => {
    const state = makeState([
      makeUnit({ id: 'p', type: 'pirate', owner: 'pirate', row: 7, col: 5 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 7 }),
    ]);
    const next = withRolls(0.99, () => resolvePirateAttackDirectly(state, 'p', 'cv'));
    assert.equal(hpOf(next, 'cv'), unitRules.carrier.hp, 'carrier untouched while the escort is afloat');
    assert.equal(hpOf(next, 'dd'), unitRules.destroyer.hp - (unitRules.pirate.attackDice ?? 0));
  });

  it('hits the escort cannot take go on to the carrier', () => {
    const state = makeState([
      makeUnit({ id: 'p', type: 'pirate', owner: 'pirate', row: 7, col: 5 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 7, hp: 1 }),
    ]);
    const next = withRolls(0.99, () => resolvePirateAttackDirectly(state, 'p', 'cv'));
    assert.equal(hpOf(next, 'dd'), 0, 'escort sunk');
    assert.equal(hpOf(next, 'cv'), unitRules.carrier.hp - ((unitRules.pirate.attackDice ?? 0) - 1), 'the rest reaches the carrier');
  });
});
