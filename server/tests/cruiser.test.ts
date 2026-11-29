import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, resolveAttack, canTargetUnit } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeState(units: Unit[], activePlayer: 1 | 2 = 2): GameState {
  // Both sides keep a carrier far away, so Carrier Hunt never ends the test early.
  units = [
    ...units,
    makeUnit({ id: 'home1', type: 'carrier', owner: 1, row: 0, col: 0 }),
    makeUnit({ id: 'home2', type: 'carrier', owner: 2, row: 10, col: 10 }),
  ];
  return {
    turn: 3, activePlayer, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 11 }, () => Array.from({ length: 11 }, () => 0)), log: [], winner: null,
  } as GameState;
}

/** Run fn with Math.random returning the given values in turn (then 0.99). */
function withRolls<T>(rolls: number[], fn: () => T): T {
  const real = Math.random;
  let index = 0;
  Math.random = () => (index < rolls.length ? rolls[index++] : 0.99);
  try {
    return fn();
  } finally {
    Math.random = real;
  }
}

describe('Air-defense cruiser', () => {
  it('has its own rules: 3 health, 9 coins, 2 dice against aircraft, no submarine attacks', () => {
    const rule = unitRules.cruiser;
    assert.equal(rule.hp, 3);
    assert.equal(rule.cost, 9);
    assert.equal(rule.antiAirDice, 2);
    assert.equal(rule.canAttackSub, false);
  });

  it('radar lets its side target a stealth bomber from range', () => {
    const bomber = makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 2, row: 5, col: 7 });
    const destroyer = makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 5, col: 4 });
    const withoutCruiser = makeState([bomber, destroyer]);
    assert.equal(canTargetUnit(destroyer, bomber, withoutCruiser), false, 'stealth: only adjacent');
    const cruiser = makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5 });
    const withCruiser = makeState([bomber, destroyer, cruiser]);
    assert.equal(canTargetUnit(destroyer, bomber, withCruiser), true, 'bomber is 2 from the cruiser: on radar');
  });

  it('shoots down an attacking bomber before its strike lands', () => {
    const state = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 5, col: 6 }),
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 2, row: 5, col: 7 }),
    ]);
    // First roll is the cruiser's intercept: 0.1 < 0.5 hits.
    const next = withRolls([0.1], () => resolveAttack(['b2'], 'cv', state));
    assert.equal(next.units.find((u) => u.id === 'b2'), undefined, 'bomber shot down');
    assert.equal(next.units.find((u) => u.id === 'cv')!.hp, unitRules.carrier.hp, 'carrier untouched');
    assert.ok(next.log.some((line) => /shot down/.test(line)));
    assert.equal(next.units.find((u) => u.id === 'cg')!.kills, 1);
  });

  it('a missed intercept lets the strike through, and the bomber then takes return fire', () => {
    const state = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 5, col: 6 }),
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 2, row: 5, col: 7 }),
    ]);
    // intercept misses (0.9), bomber dice all hit (0.99 ≥ 0.5), return fire hits (0.99 ≥ 0.7).
    const next = withRolls([0.9], () => resolveAttack(['b2'], 'cv', state));
    assert.ok(next.units.find((u) => u.id === 'cv')!.hp < unitRules.carrier.hp, 'the strike landed');
    assert.ok(next.log.some((line) => /missed/.test(line)), 'intercept missed');
    assert.ok(next.log.some((line) => /^Counterattack: Player 1/.test(line)), 'the bomber took return fire on radar');
  });

  it('fires on every aircraft that strikes, all turn long', () => {
    const units = [
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 5, col: 6 }),
      makeUnit({ id: 'p1', type: 'plane', owner: 2, row: 4, col: 6 }),
      makeUnit({ id: 'p2', type: 'plane', owner: 2, row: 6, col: 6 }),
      makeUnit({ id: 'p3', type: 'plane', owner: 2, row: 5, col: 7 }),
    ];
    let state = makeState(units);
    state = withRolls([0.9], () => resolveAttack(['p1'], 'cv', state));
    state = withRolls([0.9], () => resolveAttack(['p2'], 'cv', state));
    const before = state.log.filter((line) => /^Intercept:/.test(line)).length;
    state = withRolls([0.9], () => resolveAttack(['p3'], 'cv', state));
    const after = state.log.filter((line) => /^Intercept:/.test(line)).length;
    assert.equal(before, 2);
    assert.equal(after, 3, 'the third plane is fired on too: no per-turn limit');
    // And the next turn as well.
    state.turn += 1;
    const p4 = makeUnit({ id: 'p4', type: 'plane', owner: 2, row: 4, col: 5 });
    state.units.push(p4);
    state = withRolls([0.9], () => resolveAttack(['p4'], 'cv', state));
    assert.equal(state.log.filter((line) => /^Intercept:/.test(line)).length, 4);
  });

  it('ignores aircraft outside its radar and its own side\'s planes', () => {
    const state = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 1 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 5, col: 6 }),
      makeUnit({ id: 'p1', type: 'plane', owner: 2, row: 5, col: 7 }),
    ]);
    const next = withRolls([], () => resolveAttack(['p1'], 'cv', state));
    assert.equal(next.log.filter((line) => /^Intercept:/.test(line)).length, 0);
  });

  it('rolls 2 dice against aircraft and 1 against ships', () => {
    const atPlane = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5 }),
      makeUnit({ id: 'p1', type: 'plane', owner: 2, row: 5, col: 7 }),
    ], 1);
    const vsPlane = withRolls([0.99, 0.99], () => resolveAttack(['cg'], 'p1', atPlane));
    assert.ok(vsPlane.log.some((line) => /with 2 dice/.test(line)), vsPlane.log.join('\n'));
    const atShip = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 5, col: 7 }),
    ], 1);
    const vsShip = withRolls([0.99], () => resolveAttack(['cg'], 'dd', atShip));
    assert.ok(vsShip.log.some((line) => /with 1 die/.test(line)), vsShip.log.join('\n'));
  });
});
