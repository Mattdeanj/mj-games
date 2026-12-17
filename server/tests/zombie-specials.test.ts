import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createUnitFromRules, fireSpecialWeapon, unitRules } from '../gameEngine';
import type { GameState, Unit } from '../../shared/types';

// Rules audit 2026-12-17 (zombie mode, online and offline; tests/e2e/zombie-parity.mjs):
// zombies strike only next door and every kill of theirs rises as a zombie. Guns, torpedoes and
// Tomahawks kept both rules, but special weapons (SM-6, Harpoon, JASSM) let a zombie fire from
// range, and their kills sank instead of infecting. Both engines share fireSpecial.
function makeState(units: Unit[]): GameState {
  return {
    turn: 3, activePlayer: 2, phase: 'action', winner: null, log: [], islands: [], shipyards: [], droppedResources: [],
    grid: Array.from({ length: 16 }, () => Array(16).fill(0)),
    objectiveMode: 'zombie', zombiePlayers: [2], zombiePlayer: 2,
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units,
  } as unknown as GameState;
}
function unit(id: string, type: string, owner: 1 | 2, row: number, col: number, hp?: number): Unit {
  const base = createUnitFromRules(makeState([]), owner, type as Unit['type'], row, col, false);
  const max = unitRules[type as Unit['type']].hp;
  return { ...base, id, hp: hp ?? max, maxHp: max, hasActed: false, attackedThisTurn: false, movedThisTurn: false } as Unit;
}

describe('zombie special weapons', () => {
  it('refuses a zombie SM-6 at a ship two squares away', () => {
    const state = makeState([unit('z', 'cruiser', 2, 7, 6), unit('h', 'destroyer', 1, 7, 8), unit('c1', 'carrier', 1, 0, 0), unit('c2', 'carrier', 2, 15, 15)]);
    const result = fireSpecialWeapon(state, 2, 'z', 'h');
    assert.ok(result.error);
  });

  it('infects the ship a zombie Harpoon sinks next door', () => {
    const state = makeState([unit('z', 'plane', 2, 7, 7), unit('h', 'frigate', 1, 7, 8, 1), unit('c1', 'carrier', 1, 0, 0), unit('c2', 'carrier', 2, 15, 15)]);
    const result = fireSpecialWeapon(state, 2, 'z', 'h');
    assert.equal(result.error, undefined);
    const victim = result.state.units.find((u) => u.id === 'h');
    assert.ok(victim, 'the frigate is still on the board');
    assert.equal(victim?.owner, 2);
    assert.equal(victim?.hp, victim?.maxHp);
  });
});
