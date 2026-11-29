import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, resolveAttack, navalExtras } from '../gameEngine';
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

function withRolls<T>(rolls: number[], fn: () => T): T {
  const real = Math.random;
  let index = 0;
  Math.random = () => (index < rolls.length ? rolls[index++] : 0.99);
  try { return fn(); } finally { Math.random = real; }
}

describe('Gun volleys resolve shooter by shooter', () => {
  it('a sinking escort stops soaking: extra hits go on to the target', () => {
    // Battleship (3 dice) at range 3; enemy carrier escorted by a 2-HP destroyer.
    const state = makeState([
      makeUnit({ id: 'bb', type: 'battleship', owner: 1, row: 7, col: 4 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 7 }),
    ]);
    const next = withRolls([0.99, 0.99, 0.99], () => resolveAttack(['bb'], 'cv', state));
    assert.equal(next.units.find((u) => u.id === 'dd'), undefined, 'escort sank');
    assert.equal(next.units.find((u) => u.id === 'cv')?.hp, unitRules.carrier.hp - 1, 'the third hit reached the carrier');
  });

  it('each ship gets credit only for its own hits and kills', () => {
    const state = makeState([
      makeUnit({ id: 'a', type: 'destroyer', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'b', type: 'destroyer', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'f', type: 'frigate', owner: 2, row: 7, col: 6, hp: 1 }),
      makeUnit({ id: 'cv2', type: 'carrier', owner: 2, row: 7, col: 6 }),
    ]);
    // a: miss; b: hit -> the frigate... target is the carrier: a misses, b hits the carrier.
    const next = withRolls([0.0, 0.99, 0.99], () => resolveAttack(['a', 'b'], 'cv2', state));
    navalExtras.creditCombat(state, next, { actorIds: ['a', 'b'], defenderId: 'cv2' });
    assert.equal(next.units.find((u) => u.id === 'a')?.damageDealt ?? 0, 0, 'a missed: no credit');
    assert.equal(next.units.find((u) => u.id === 'b')?.damageDealt, 1, 'b hit once');
  });

  it('the shooter that lands the killing blow gets the kill; later ships keep their attack', () => {
    const state = makeState([
      makeUnit({ id: 'a', type: 'destroyer', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'b', type: 'destroyer', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'f', type: 'frigate', owner: 2, row: 7, col: 6 }),
    ]);
    const next = withRolls([0.99], () => resolveAttack(['a', 'b'], 'f', state));
    navalExtras.creditCombat(state, next, { actorIds: ['a', 'b'], defenderId: 'f' });
    assert.equal(next.units.find((u) => u.id === 'f'), undefined, 'frigate sunk by the first shot');
    assert.equal(next.units.find((u) => u.id === 'a')?.kills, 1);
    assert.equal(next.units.find((u) => u.id === 'b')?.kills ?? 0, 0);
    assert.equal(next.units.find((u) => u.id === 'b')?.attackedThisTurn ?? false, false, 'b never fired');
    assert.equal(next.units.find((u) => u.id === 'a')?.attackedThisTurn, true);
  });

  it('a Tomahawk on an escorted carrier: escort takes what it can, the rest hits the carrier', () => {
    const state = makeState([
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 7, col: 7 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 7, hp: 1 }),
    ]);
    const left = navalExtras.soakHitsWithEscorts(state, state.units.find((u) => u.id === 'cv')!, 2, { includeTarget: false });
    assert.equal(left, 1);
    assert.equal(state.units.find((u) => u.id === 'dd')?.hp, 0);
  });

  it('each attacker draws its own return fire before the next one fires', () => {
    // Two jets on one square attack a tough destroyer next to them. Every roll hits:
    // jet 1 hits, the destroyer fires back and downs it; then jet 2 hits and is downed.
    const state = makeState([
      makeUnit({ id: 'j1', type: 'plane', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'j2', type: 'plane', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 7, col: 6, hp: 4, maxHp: 4 }),
    ]);
    const next = withRolls([], () => resolveAttack(['j1', 'j2'], 'dd', state));
    const counterRolls = next.log.filter((line) => line.startsWith('Counterattack roll')).length;
    assert.equal(counterRolls, 2, 'one return-fire roll per attacker');
    assert.equal(next.units.find((u) => u.id === 'dd')?.hp, 2, 'both jets hit');
    assert.equal(next.units.find((u) => u.id === 'j1'), undefined, 'jet 1 downed by return fire');
    assert.equal(next.units.find((u) => u.id === 'j2'), undefined, 'jet 2 downed by return fire');
  });

  it('once the target sinks, the rest hold their fire', () => {
    const state = makeState([
      makeUnit({ id: 'j1', type: 'plane', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'j2', type: 'plane', owner: 1, row: 7, col: 5 }),
      makeUnit({ id: 'sv', type: 'swcc', owner: 2, row: 7, col: 6, hp: 1 }),
    ]);
    const next = withRolls([], () => resolveAttack(['j1', 'j2'], 'sv', state));
    assert.equal(next.units.find((u) => u.id === 'sv'), undefined, 'target sank');
    const j2 = next.units.find((u) => u.id === 'j2');
    assert.ok(j2 && !j2.aircraftActionStage, 'jet 2 never fired and keeps its attack');
  });
});

