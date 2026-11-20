import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ramShip, boardShip, navalExtras, unitRules, resolveAttack } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  return { hp: rule.hp, maxHp: rule.hp, row: 0, col: 0, cargo: 0, hasActed: false, isAircraft: Boolean(rule.isAircraft), ...overrides };
}

function makeState(units: Unit[]): GameState {
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units, islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0)), log: [], winner: null,
  };
}

describe('Ramming', () => {
  it('deals the rammer\'s remaining HP and sinks the rammer', () => {
    const state = makeState([
      makeUnit({ id: 'bb', type: 'battleship', owner: 1, row: 4, col: 4, hp: 3 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 4, col: 5 }),
    ]);
    const { state: next, error } = ramShip('bb', 'cv', state);
    assert.equal(error, undefined);
    assert.equal(next.units.find((u) => u.id === 'bb'), undefined);
    const carrier = next.units.find((u) => u.id === 'cv')!;
    assert.equal(carrier.hp, carrier.maxHp - 3);
  });

  it('requires a damaged ship and only allows one ram per turn', () => {
    const healthy = makeState([
      makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 4, col: 4 }),
      makeUnit({ id: 'ff', type: 'frigate', owner: 2, row: 4, col: 5 }),
    ]);
    assert.ok(ramShip('dd', 'ff', healthy).error);

    const twice = makeState([
      makeUnit({ id: 'd1', type: 'destroyer', owner: 1, row: 4, col: 4, hp: 1 }),
      makeUnit({ id: 'd2', type: 'destroyer', owner: 1, row: 6, col: 4, hp: 1 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 4, col: 5 }),
      makeUnit({ id: 'c2', type: 'carrier', owner: 2, row: 6, col: 5 }),
    ]);
    const first = ramShip('d1', 'cv', twice);
    assert.equal(first.error, undefined);
    assert.ok(ramShip('d2', 'c2', first.state).error);
  });

  it('an escort destroyer takes the blow and sinks instead', () => {
    const state = makeState([
      makeUnit({ id: 'bb', type: 'battleship', owner: 1, row: 4, col: 4, hp: 4 }),
      makeUnit({ id: 'cv', type: 'carrier', owner: 2, row: 4, col: 5 }),
      makeUnit({ id: 'esc', type: 'destroyer', owner: 2, row: 4, col: 5 }),
    ]);
    const { state: next } = ramShip('bb', 'cv', state);
    const carrier = next.units.find((u) => u.id === 'cv')!;
    assert.equal(carrier.hp, carrier.maxHp);
    assert.equal(next.units.find((u) => u.id === 'esc'), undefined);
    assert.equal(next.units.find((u) => u.id === 'bb'), undefined);
  });
});

describe('Prize crews', () => {
  it('marines capture an adjacent enemy ship at 1 HP', () => {
    const state = makeState([
      makeUnit({ id: 'm', type: 'marine', owner: 1, row: 4, col: 4 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 4, col: 5, hp: 1 }),
    ]);
    const { state: next, error } = boardShip('m', 'dd', state);
    assert.equal(error, undefined);
    const prize = next.units.find((u) => u.id === 'dd')!;
    assert.equal(prize.owner, 1);
    assert.equal(prize.capturedFrom, 2);
    assert.equal(next.units.find((u) => u.id === 'm'), undefined);
  });

  it('cannot board a ship with more than 1 HP', () => {
    const state = makeState([
      makeUnit({ id: 'm', type: 'marine', owner: 1, row: 4, col: 4 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 4, col: 5 }),
    ]);
    assert.ok(boardShip('m', 'dd', state).error);
  });
});

describe('Prize crew edge cases', () => {
  it('escorts on the same tile block a boarding', () => {
    const state = makeState([
      makeUnit({ id: 'm', type: 'marine', owner: 1, row: 4, col: 4 }),
      makeUnit({ id: 'ff', type: 'frigate', owner: 2, row: 4, col: 5, hp: 1 }),
      makeUnit({ id: 'esc', type: 'destroyer', owner: 2, row: 4, col: 5 }),
    ]);
    assert.ok(boardShip('m', 'ff', state).error);
  });

  it('a captured ship drops the flag it was carrying', () => {
    const state = makeState([
      makeUnit({ id: 'm', type: 'marine', owner: 1, row: 4, col: 4 }),
      makeUnit({ id: 'dd', type: 'destroyer', owner: 2, row: 4, col: 5, hp: 1, carryingFlagOwner: 1 }),
    ]);
    (state as GameState & { flags: unknown[] }).flags = [{ owner: 1, row: 0, col: 0, homeRow: 0, homeCol: 0, carriedByUnitId: 'dd' }];
    const { state: next } = boardShip('m', 'dd', state);
    const prize = next.units.find((u) => u.id === 'dd')!;
    assert.equal(prize.carryingFlagOwner, undefined);
    const flag = (next as GameState & { flags: Array<{ carriedByUnitId?: string; row: number; col: number }> }).flags[0];
    assert.equal(flag.carriedByUnitId, undefined);
    assert.deepEqual([flag.row, flag.col], [4, 5]);
  });
});

describe('Veteran dice', () => {
  it('adds one die at 3 kills and two at 6', () => {
    assert.equal(navalExtras.getVeteranDiceBonus(makeUnit({ id: 'a', type: 'destroyer', owner: 1, kills: 2 })), 0);
    assert.equal(navalExtras.getVeteranDiceBonus(makeUnit({ id: 'b', type: 'destroyer', owner: 1, kills: 3 })), 1);
    assert.equal(navalExtras.getVeteranDiceBonus(makeUnit({ id: 'c', type: 'destroyer', owner: 1, kills: 7 })), 2);
  });

  it('a veteran actually rolls the extra dice', () => {
    const rolls = (kills: number) => {
      const state = makeState([
        makeUnit({ id: 'd', type: 'destroyer', owner: 1, row: 4, col: 4, kills }),
        makeUnit({ id: 't', type: 'battleship', owner: 2, row: 4, col: 5, hp: 30, maxHp: 30 }),
      ]);
      return resolveAttack(['d'], 't', state).log.filter((line) => /^Attack roll/.test(line)).length;
    };
    const base = rolls(0);
    assert.equal(rolls(3), base + 1);
    assert.equal(rolls(6), base + 2);
  });
});

describe('Ship names', () => {
  it('gives every ship a unique real name', () => {
    const units = Array.from({ length: 40 }, (_, i) => makeUnit({ id: `d${i}`, type: 'destroyer', owner: (i % 2 + 1) as 1 | 2 }));
    const state = makeState(units);
    navalExtras.assignShipNames(state);
    const names = state.units.map((u) => u.name);
    assert.ok(names.every(Boolean));
    assert.equal(new Set(names).size, names.length);
  });
});
