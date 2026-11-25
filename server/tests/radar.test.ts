import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, getAttackRange, canTargetUnit, setShipRadar, resolveAttack } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeState(units: Unit[], extra: Partial<GameState> = {}): GameState {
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
    ...extra,
  } as GameState;
}

const reach = (attacker: Unit, target: Unit, state: GameState) => getAttackRange(attacker, target, state);

describe('Emissions control (radar)', () => {
  it('both radars on: destroyer guns reach 3 + 1 + 1 = 5', () => {
    const dd = makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 1 });
    const enemy = makeUnit({ id: 'e', type: 'destroyer', owner: 2, row: 7, col: 2 });
    assert.equal(reach(dd, enemy, makeState([dd, enemy])), 5);
  });

  it('both silent: 3 - 1 - 1 = 1; one of each: 3', () => {
    const dd = makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 1, radarOn: false });
    const enemy = makeUnit({ id: 'e', type: 'destroyer', owner: 2, row: 7, col: 2, radarOn: false });
    assert.equal(reach(dd, enemy, makeState([dd, enemy])), 1);
    enemy.radarOn = true;
    assert.equal(reach(dd, enemy, makeState([dd, enemy])), 3);
  });

  it('never drops below 1: a silent frigate can still hit a silent ship next to it', () => {
    const ff = makeUnit({ id: 'ff', type: 'frigate', owner: 1, row: 7, col: 1, radarOn: false });
    const enemy = makeUnit({ id: 'e', type: 'destroyer', owner: 2, row: 7, col: 2, radarOn: false });
    assert.equal(reach(ff, enemy, makeState([ff, enemy])), 1);
  });

  it('only the shooter counts against targets without radar (a surfaced sub)', () => {
    const dd = makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 1 });
    const sub = makeUnit({ id: 's', type: 'submarine', owner: 2, row: 7, col: 2 });
    assert.equal(reach(dd, sub, makeState([dd, sub])), 4);
    dd.radarOn = false;
    assert.equal(reach(dd, sub, makeState([dd, sub])), 2);
  });

  it('does not change units without radar (submarine guns)', () => {
    const sub = makeUnit({ id: 's', type: 'submarine', owner: 1, row: 7, col: 1 });
    const enemy = makeUnit({ id: 'e', type: 'destroyer', owner: 2, row: 7, col: 2, radarOn: false });
    assert.equal(reach(sub, enemy, makeState([sub, enemy])), unitRules.submarine.range);
  });

  it('switches once per ship per turn', () => {
    const state = makeState([makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 1 })]);
    const off = setShipRadar(state, 'dd', false);
    assert.equal(off.error, undefined);
    assert.equal(off.state.units.find((u) => u.id === 'dd')?.radarOn, false);
    const backOn = setShipRadar(off.state, 'dd', true);
    assert.match(backOn.error || '', /once per turn/);
    const nextTurn = { ...off.state, turn: 4 } as GameState;
    assert.equal(setShipRadar(nextTurn, 'dd', true).error, undefined);
    assert.match(setShipRadar(state, 'home1', true).error || '', /already on/);
  });

  it('a silent cruiser does not intercept aircraft', () => {
    const state = makeState([
      makeUnit({ id: 'cg', type: 'cruiser', owner: 1, row: 5, col: 5, radarOn: false }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 1, row: 5, col: 6 }),
      makeUnit({ id: 'b2', type: 'stealth_bomber', owner: 2, row: 5, col: 7 }),
    ], { activePlayer: 2 });
    const real = Math.random;
    Math.random = () => 0;
    try {
      const next = resolveAttack(['b2'], 'cv', state);
      assert.ok(!next.log.some((line) => line.startsWith('Intercept')), 'no intercept');
    } finally {
      Math.random = real;
    }
  });

  it('fog: a silent ship is spotted only from 1 closer, a lit one from 1 further', () => {
    const dd = makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 1 }); // radar on: sees 2
    const silent = makeUnit({ id: 'e', type: 'destroyer', owner: 2, row: 7, col: 3, radarOn: false });
    const fog = { weatherMode: 'foggy' } as Partial<GameState>;
    assert.equal(canTargetUnit(dd, silent, makeState([dd, silent], fog)), false, 'silent at 2: hidden');
    silent.col = 2;
    assert.equal(canTargetUnit(dd, silent, makeState([dd, silent], fog)), true, 'adjacent: always seen');
    const lit = makeUnit({ id: 'e2', type: 'destroyer', owner: 2, row: 7, col: 4 });
    assert.equal(canTargetUnit(dd, lit, makeState([dd, lit], fog)), true, 'lit at 3: seen');
  });
});
