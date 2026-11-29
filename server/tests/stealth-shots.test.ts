import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, fireSpecialWeapon, fireTomahawk, fireTorpedo, createUnitFromRules } from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 }): Unit {
  const rule = unitRules[overrides.type];
  const base = createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} } as unknown as GameState, overrides.owner, overrides.type, 0, 0, false) as Unit;
  return { ...base, hp: rule.hp, maxHp: rule.hp, ...overrides };
}
function makeState(units: Unit[]): GameState {
  return {
    turn: 3, activePlayer: 1, phase: 'action', players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units: [...units, makeUnit({ id: 'home1', type: 'carrier', owner: 1, row: 0, col: 0 }), makeUnit({ id: 'home2', type: 'carrier', owner: 2, row: 14, col: 14 })],
    islands: [], hill: null, hillPoints: { 1: 0, 2: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => 0)), log: [], winner: null,
  } as GameState;
}
const hp = (state: GameState, id: string) => state.units.find((u) => u.id === id)?.hp;

describe('Stealth units can only be shot from next door', () => {
  it('a cruiser SM-6 cannot hit a SWCC or a SEAL Team from range', () => {
    for (const type of ['swcc', 'seal'] as UnitType[]) {
      const state = makeState([makeUnit({ id: 'c', type: 'cruiser', owner: 1, row: 7, col: 3 }), makeUnit({ id: 't', type, owner: 2, row: 7, col: 6 })]);
      assert.ok(fireSpecialWeapon(state, 1, 'c', 't').error, `SM-6 at a ${type} 3 away is refused`);
    }
  });

  it('...but can when the target is next to it, or a drone has stripped its stealth', () => {
    const adjacent = makeState([makeUnit({ id: 'c', type: 'cruiser', owner: 1, row: 7, col: 3 }), makeUnit({ id: 't', type: 'swcc', owner: 2, row: 7, col: 4 })]);
    assert.equal(fireSpecialWeapon(adjacent, 1, 'c', 't').error, undefined);
    const spotted = makeState([
      makeUnit({ id: 'c', type: 'cruiser', owner: 1, row: 7, col: 3 }),
      makeUnit({ id: 'd', type: 'drone', owner: 1, row: 7, col: 6 }),
      makeUnit({ id: 't', type: 'swcc', owner: 2, row: 7, col: 6 }),
    ]);
    assert.equal(fireSpecialWeapon(spotted, 1, 'c', 't').error, undefined);
  });

  it('a Tomahawk cannot hit a SWCC from range without a drone', () => {
    const state = makeState([makeUnit({ id: 'd', type: 'destroyer', owner: 1, row: 7, col: 3 }), makeUnit({ id: 't', type: 'swcc', owner: 2, row: 7, col: 7 })]);
    assert.equal(hp(fireTomahawk('d', 't', state), 't'), unitRules.swcc.hp);
  });

  it('a torpedo cannot hit a SWCC two away, but still reaches a submarine', () => {
    const swcc = makeState([makeUnit({ id: 's', type: 'submarine', owner: 1, row: 7, col: 3 }), makeUnit({ id: 't', type: 'swcc', owner: 2, row: 7, col: 5 })]);
    assert.equal(hp(fireTorpedo('s', 't', swcc), 't'), unitRules.swcc.hp);
    const sub = makeState([makeUnit({ id: 's', type: 'submarine', owner: 1, row: 7, col: 3 }), makeUnit({ id: 't', type: 'submarine', owner: 2, row: 7, col: 5 })]);
    assert.equal(hp(fireTorpedo('s', 't', sub), 't'), undefined, 'the 2-HP sub is sunk');
  });
});

describe('SWCC has no radar', () => {
  it('is not a radar ship, so it cannot switch radar and gets no range change', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const extras = require('../../shared/naval-extras.js');
    assert.strictEqual(extras.hasShipRadar({ type: 'swcc' }), false);
    assert.strictEqual(extras.isRadarOn({ type: 'swcc' }), false);
    assert.strictEqual(extras.applyRadarToGunRange(1, { type: 'swcc' }, { type: 'destroyer' }), 1);
  });
});
