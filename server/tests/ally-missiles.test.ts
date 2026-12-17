import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unitRules, createUnitFromRules, fireTorpedo, fireTomahawk } from '../gameEngine';
import type { Unit, GameState, UnitType, UnitOwner } from '../../shared/types';

// Rules audit 2026-12-17: torpedoes and Tomahawks must not hit an ally, as for guns and the
// client engine. The server checked only "not your own unit", so in a team game a request could
// torpedo a teammate's ship.
function makeUnit(overrides: Partial<Unit> & { id: string; type: UnitType; owner: UnitOwner }): Unit {
  const rule = unitRules[overrides.type];
  const base = createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} } as unknown as GameState, overrides.owner as 1, overrides.type, 0, 0, false) as Unit;
  return { ...base, hp: rule.hp, maxHp: rule.hp, attackedThisTurn: false, ...overrides };
}

function makeState(units: Unit[], teams?: Record<number, string>): GameState {
  return {
    turn: 3, activePlayer: 1, phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 }, 3: { bank: 0 } },
    ...(teams ? { teams } : {}),
    units: [
      ...units,
      makeUnit({ id: 'home1', type: 'carrier', owner: 1, row: 0, col: 0 }),
      makeUnit({ id: 'home3', type: 'carrier', owner: 3, row: 14, col: 0 }),
    ],
    islands: [], hill: null, hillPoints: { 1: 0, 2: 0, 3: 0 }, piratePoints: { 1: 0, 2: 0, 3: 0 }, shipyards: [], droppedResources: [],
    grid: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => 0)), log: [], winner: null,
  } as unknown as GameState;
}

const hpOf = (state: GameState, id: string) => state.units.find((u) => u.id === id)?.hp ?? 0;
const withRolls = <T>(value: number, fn: () => T): T => {
  const real = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = real; }
};

describe('Torpedoes and Tomahawks spare allies', () => {
  const shooters = () => [
    makeUnit({ id: 'sub', type: 'submarine', owner: 1, row: 7, col: 5, torpedoLoaded: true }),
    makeUnit({ id: 'dd', type: 'destroyer', owner: 1, row: 7, col: 3, tomahawkCharges: 1 }),
  ];

  it('a teammate\'s ship cannot be torpedoed or hit by a Tomahawk', () => {
    const state = makeState([...shooters(), makeUnit({ id: 'ally', type: 'battleship', owner: 2, row: 7, col: 7 })], { 1: 'A', 2: 'A', 3: 'B' });
    const afterTorpedo = withRolls(0.99, () => fireTorpedo('sub', 'ally', state));
    assert.equal(hpOf(afterTorpedo, 'ally'), unitRules.battleship.hp);
    assert.equal(afterTorpedo.units.find((u) => u.id === 'sub')?.torpedoLoaded, true, 'torpedo kept');
    const afterTomahawk = withRolls(0.99, () => fireTomahawk('dd', 'ally', state));
    assert.equal(hpOf(afterTomahawk, 'ally'), unitRules.battleship.hp);
  });

  it('an enemy in the same spot still can', () => {
    const state = makeState([...shooters(), makeUnit({ id: 'foe', type: 'battleship', owner: 3, row: 7, col: 7 })], { 1: 'A', 2: 'A', 3: 'B' });
    assert.ok(hpOf(withRolls(0.99, () => fireTorpedo('sub', 'foe', state)), 'foe') < unitRules.battleship.hp);
    assert.ok(hpOf(withRolls(0.99, () => fireTomahawk('dd', 'foe', state)), 'foe') < unitRules.battleship.hp);
  });
});

describe('Battleship line salvos spare allies online', () => {
  it('a vertical salvo hits the enemy in the line, not a teammate\'s ship', async () => {
    const { resolveAttack } = await import('../gameEngine');
    // Battleship at (7,3) firing down column 7 (vertical): an enemy at (5,7) and an ally at (9,7).
    const state = makeState([
      makeUnit({ id: 'bb', type: 'battleship', owner: 1, row: 7, col: 4 }),
      makeUnit({ id: 'foe', type: 'cruiser', owner: 3, row: 7, col: 7 }),
      makeUnit({ id: 'ally', type: 'cruiser', owner: 2, row: 6, col: 7 }),
      makeUnit({ id: 'ally2', type: 'cruiser', owner: 2, row: 8, col: 7 }),
    ], { 1: 'A', 2: 'A', 3: 'B' });
    const next = withRolls(0.99, () => resolveAttack(['bb'], 'foe', state, 'vertical'));
    assert.equal(hpOf(next, 'ally'), unitRules.cruiser.hp, 'ally above untouched');
    assert.equal(hpOf(next, 'ally2'), unitRules.cruiser.hp, 'ally below untouched');
  });
});
