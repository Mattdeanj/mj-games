import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, fireSpecialWeapon, resolveAttack, createUnitFromRules } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  const base = createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} } as unknown as GameState, overrides.owner, overrides.type, 0, 0, false) as Unit;
  return { ...base, hp: rule.hp, maxHp: rule.hp, ...overrides };
}

function makeState(units: Unit[]): GameState {
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units: [...units,
      makeUnit({ id: 'home1', type: 'carrier', owner: 1, row: 0, col: 0 }),
      makeUnit({ id: 'home2', type: 'carrier', owner: 2, row: 14, col: 14 })],
    islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => 0)), log: [], winner: null,
  } as GameState;
}

function withRolls<T>(value: number, fn: () => T): T {
  const real = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = real; }
}

describe('Special weapons', () => {
  it('start loaded', () => {
    assert.equal(makeUnit({ id: 'c', type: 'cruiser', owner: 1 }).specialCharges, 2);
    assert.equal(makeUnit({ id: 'r', type: 'f22', owner: 1 }).specialCharges, 0, 'the F-22 has no special weapon');
    assert.equal(makeUnit({ id: 'h', type: 'plane', owner: 1 }).specialCharges, 1);
    assert.equal(makeUnit({ id: 'l', type: 'f35', owner: 1 }).specialCharges, 1);
    assert.equal(makeUnit({ id: 'b', type: 'stealth_bomber', owner: 1 }).specialCharges, 1);
  });

  it('SM-6: two missiles, 1 damage each, at two different ships', () => {
    const state = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 7, col: 3 }),
      makeUnit({ id: 'a', type: 'destroyer', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'b', type: 'frigate', owner: 2, row: 5, col: 5 }),
    ]);
    let result = withRolls(0.99, () => fireSpecialWeapon(state, 1, 'cg', 'a'));
    assert.equal(result.error, undefined);
    assert.equal(result.state.units.find((u) => u.id === 'a')?.hp, unitRules.destroyer.hp - 1, '1 damage');
    const again = withRolls(0.99, () => fireSpecialWeapon(result.state, 1, 'cg', 'a'));
    assert.ok(again.error, 'cannot fire both at the same ship');
    result = withRolls(0.99, () => fireSpecialWeapon(result.state, 1, 'cg', 'b'));
    assert.equal(result.error, undefined, 'second missile at a second ship');
    assert.equal(result.state.units.find((u) => u.id === 'cg')?.specialCharges, 0);
    assert.ok(fireSpecialWeapon(result.state, 1, 'cg', 'b').error, 'out of missiles');
  });

  it('Harpoon: 1 automatic damage at a ship up to 2 away, no return fire', () => {
    const state = makeState([
      makeUnit({ id: 'h', type: 'plane', owner: 1, row: 7, col: 3 }),
      makeUnit({ id: 'd', type: 'destroyer', owner: 2, row: 7, col: 5 }),
      makeUnit({ id: 'far', type: 'destroyer', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'p', type: 'plane', owner: 2, row: 6, col: 3 }),
    ]);
    assert.ok(fireSpecialWeapon(state, 1, 'h', 'far').error, 'out of range at 4');
    assert.ok(fireSpecialWeapon(state, 1, 'h', 'p').error, 'not at aircraft');
    // A roll of 0 would miss any die; the Harpoon does not roll.
    const result = withRolls(0, () => fireSpecialWeapon(state, 1, 'h', 'd'));
    assert.equal(result.error, undefined);
    assert.equal(result.state.units.find((u) => u.id === 'd')?.hp, unitRules.destroyer.hp - 1, 'always 1 damage');
    assert.equal(result.state.units.find((u) => u.id === 'h')?.hp, 1, 'the Hornet takes no return fire');
    assert.equal(result.state.units.find((u) => u.id === 'h')?.specialCharges, 0);
  });

  it('JASSM rolls 3 dice at a ship 5 away', () => {
    const state = makeState([
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 1, row: 7, col: 2 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 7, col: 7 }),
    ]);
    const result = withRolls(0.99, () => fireSpecialWeapon(state, 1, 'b2', 'cv'));
    assert.equal(result.error, undefined);
    assert.equal(result.state.units.find((u) => u.id === 'cv')?.hp, unitRules.carrier.hp - 3);
  });

  it('Harpoon at an escorted carrier hits the escort destroyer, not the carrier', () => {
    const state = makeState([
      makeUnit({ id: 'h', type: 'plane', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 7 }),
    ]);
    const result = withRolls(0, () => fireSpecialWeapon(state, 1, 'h', 'cv'));
    assert.equal(result.error, undefined);
    assert.equal(result.state.units.find((u) => u.id === 'cv')?.hp, unitRules.carrier.hp, 'carrier untouched');
    assert.equal(result.state.units.find((u) => u.id === 'dd')?.hp, unitRules.destroyer.hp - 1, 'escort took it');
  });

  it('JASSM and SM-6 also go through the escort first; the rest reaches the target once it sinks', () => {
    const state = makeState([
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 1, row: 7, col: 2 }),
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 7, col: 3 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 7, hp: 1 }),
    ]);
    const sm6 = withRolls(0.99, () => fireSpecialWeapon(state, 1, 'cg', 'cv'));
    assert.equal(sm6.state.units.find((u) => u.id === 'cv')?.hp, unitRules.carrier.hp, 'SM-6 sank the escort instead');
    assert.equal(sm6.state.units.find((u) => u.id === 'dd'), undefined, 'escort sunk');
    const jassmState = makeState([
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 1, row: 7, col: 2 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 7, hp: 1 }),
    ]);
    const jassm = withRolls(0.99, () => fireSpecialWeapon(jassmState, 1, 'b2', 'cv'));
    assert.equal(jassm.state.units.find((u) => u.id === 'dd'), undefined, 'escort soaks 1 and sinks');
    assert.equal(jassm.state.units.find((u) => u.id === 'cv')?.hp, unitRules.carrier.hp - 2, 'the other 2 reach the carrier');
  });

  it('sensor link: +1 die for friendly attacks on the target this turn', () => {
    const state = makeState([
      makeUnit({ id: 'l', type: 'f35', owner: 1, row: 7, col: 4 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 't', type: 'cruiser', owner: 2, row: 7, col: 6 }),
    ]);
    const linked = fireSpecialWeapon(state, 1, 'l', 't');
    assert.equal(linked.error, undefined);
    const next = withRolls(0.99, () => resolveAttack(['dd'], 't', linked.state));
    const rolls = next.log.filter((line) => line.startsWith('Attack roll')).length;
    assert.equal(rolls, (unitRules.destroyer.attackDice || 1) + 1, 'one extra die from the link');
  });
});

describe('F-22 combat air patrol', () => {
  it('fires first on an aircraft attacking its square or the next one, stealth included', () => {
    const state = makeState([
      makeUnit({ id: 'cap', type: 'f22', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 8 }),
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 1, row: 7, col: 10, flareLoaded: false }),
    ]);
    // Every roll is low: the Raptor's shot hits (it needs < 0.5) and downs the B-2.
    const next = withRolls(0.1, () => resolveAttack(['b2'], 'dd', state));
    assert.ok(next.log.some((line) => /^Intercept: Player 2 F-22 on patrol/.test(line)), 'the Raptor engaged');
    assert.equal(next.units.find((u) => u.id === 'b2'), undefined, 'the bomber was shot down');
    assert.equal(next.units.find((u) => u.id === 'dd')?.hp, unitRules.destroyer.hp, 'its strike never landed');
  });

  it('leaves strikes two or more squares away alone', () => {
    const state = makeState([
      makeUnit({ id: 'cap', type: 'f22', owner: 2, row: 7, col: 5 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 8 }),
      makeUnit({ id: 'jet', type: 'plane', owner: 1, row: 7, col: 9 }),
    ]);
    const next = withRolls(0.1, () => resolveAttack(['jet'], 'dd', state));
    assert.ok(!next.log.some((line) => /F-22 on patrol/.test(line)));
  });
});
