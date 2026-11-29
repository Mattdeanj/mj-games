import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, createUnitFromRules, getAttackDice, getAttackRange, canUnitCounterattackAgainst } from '../gameEngine';
import type { GameState, Unit, UnitType } from '../../shared/types';

const state = { turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: { 1: { bank: 0 }, 2: { bank: 0 } } } as unknown as GameState;
const make = (type: UnitType, owner: 1 | 2, row: number, col: number): Unit => createUnitFromRules(state, owner, type, row, col, false);

describe('F-22 Raptor', () => {
  it('costs the same as the stealth bomber and has a range of 2', () => {
    assert.equal(unitRules.f22.cost, unitRules.stealth_bomber.cost);
    const raptor = make('f22', 1, 5, 5);
    assert.equal(getAttackRange(raptor, make('destroyer', 2, 5, 7), state), 2);
  });

  it('carries no flares and no special weapon', () => {
    assert.equal(make('f22', 1, 5, 5).flareLoaded, false);
    assert.equal(unitRules.f22.noFlares, true);
    assert.equal(make('f22', 1, 5, 5).specialCharges, 0);
  });

  it('the B-2 comes with one set of flares loaded', () => {
    assert.equal(make('stealth_bomber', 1, 5, 5).flareLoaded, true);
  });

  it('rolls 1 die against ships and land, 2 against aircraft', () => {
    const raptor = make('f22', 1, 5, 5);
    assert.equal(getAttackDice(raptor, make('destroyer', 2, 5, 6), state), 1);
    assert.equal(getAttackDice(raptor, make('marine', 2, 5, 6), state), 1);
    assert.equal(getAttackDice(raptor, make('plane', 2, 5, 6), state), 2);
  });

  it('is stealthy: cannot be fired back at, and fires back only at aircraft', () => {
    const raptor = make('f22', 1, 5, 5);
    assert.ok(unitRules.f22.stealthAdjacentOnly);
    assert.equal(canUnitCounterattackAgainst(make('plane', 2, 5, 6), raptor, state), false, 'immune to return fire');
    assert.equal(canUnitCounterattackAgainst(raptor, make('plane', 2, 5, 6), state), true, 'hits back at a jet');
    assert.equal(canUnitCounterattackAgainst(raptor, make('destroyer', 2, 5, 6), state), false, 'not at a ship');
  });

  it('flies free like the bomber: no carrier, no support-range limit', () => {
    assert.ok(!unitRules.carrier.carriedAircraftTypes?.includes('f22'));
    assert.ok(unitRules.f22.supportRangeExempt);
  });
});

describe('Ships that start loaded', () => {
  it('destroyers start with a Tomahawk, frigates with a mine, subs with a torpedo', () => {
    const make = (type: 'destroyer' | 'frigate' | 'submarine') => createUnitFromRules(state, 1, type, 5, 5, false) as Unit;
    assert.equal(make('destroyer').tomahawkCharges, 1);
    assert.equal(make('frigate').mineLoaded, true);
    assert.equal(make('submarine').torpedoLoaded, true);
  });
});
