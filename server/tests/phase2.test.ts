import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  processTowerAttacks,
  captureIsland,
  unitRules,
} from '../gameEngine';
import type { Unit, GameState, UnitType } from '../../shared/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeUnit(
  overrides: Partial<Unit> & { id: string; type: UnitType; owner: 1 | 2 },
): Unit {
  const rule = unitRules[overrides.type];
  return {
    hp: rule.hp,
    maxHp: rule.hp,
    row: 0,
    col: 0,
    cargo: 0,
    hasActed: false,
    isAircraft: Boolean(rule.isAircraft),
    ...overrides,
  };
}

function makeEmptyState(overrides?: Partial<GameState>): GameState {
  return {
    turn: 1,
    activePlayer: 1,
    phase: 'action',
    players: { 1: { bank: 0 }, 2: { bank: 0 } },
    units: [],
    islands: [],
    droppedResources: [],
    grid: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0)),
    log: [],
    winner: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Phase 2 — Island Capture + Towers', () => {
  // -----------------------------------------------------------------------
  // TEST 1 — Tower auto-attacks adjacent enemy
  // -----------------------------------------------------------------------
  it('tower auto-attacks adjacent enemy', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p2-tower-0', type: 'tower', owner: 2, row: 4, col: 4 }),
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 3 }),
      ],
      islands: [
        { row: 4, col: 4, value: 3, owner: 2, hasDock: true, hasTower: true, storedResources: 0 },
      ],
    });

    const result = processTowerAttacks(state);

    const attackLog = result.log.find(l => l.includes('Tower') && l.includes('attacks'));
    assert.ok(attackLog, 'log should contain tower attack entry');

    const destroyer = result.units.find(u => u.id === 'p1-destroyer-0');
    assert.ok(destroyer, 'destroyer should survive');
    const towerDice = unitRules.tower.attackDice ?? 0;
    // Math.random() = 0.9 → every die is a hit (>= 0.5)
    assert.strictEqual(
      destroyer.hp,
      destroyer.maxHp - towerDice,
      `destroyer hp should be reduced by ${towerDice} (tower attack dice)`,
    );
  });

  // -----------------------------------------------------------------------
  // TEST 2 — Cannot capture with tower present
  // -----------------------------------------------------------------------
  it('cannot capture island with tower present', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p2-tower-0', type: 'tower', owner: 2, row: 4, col: 3 }),
        makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 2 }),
      ],
      islands: [
        { row: 4, col: 3, value: 2, owner: null, hasDock: false, hasTower: true, storedResources: 0 },
      ],
    });

    const result = captureIsland(state, 4, 3);

    const errorLog = result.log.find(l => l.includes('tower must be destroyed'));
    assert.ok(errorLog, 'log should contain tower error');

    const island = result.islands.find(i => i.row === 4 && i.col === 3);
    assert.ok(island, 'island should exist');
    assert.strictEqual(island.owner, null, 'island owner should still be null');
  });

  // -----------------------------------------------------------------------
  // TEST 3 — Successful neutral capture
  // -----------------------------------------------------------------------
  it('successful neutral island capture', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 5 }, 2: { bank: 0 } },
      units: [
        makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 2 }),
      ],
      islands: [
        { row: 4, col: 3, value: 2, owner: null, hasDock: false, hasTower: false, storedResources: 0 },
      ],
    });

    const result = captureIsland(state, 4, 3);

    const island = result.islands.find(i => i.row === 4 && i.col === 3);
    assert.ok(island, 'island should exist');
    assert.strictEqual(island.owner, 1, 'island owner should be player 1');
    assert.strictEqual(island.hasDock, true, 'island should have a dock');
    assert.strictEqual(result.players[1].bank, 3, 'player 1 bank should be 3 (5 - 2 dock cost)');
  });

  // -----------------------------------------------------------------------
  // TEST 4 — Raid on capture
  // -----------------------------------------------------------------------
  it('raid on capture gains stored resources', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 2 }, 2: { bank: 0 } },
      units: [
        makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 2 }),
      ],
      islands: [
        { row: 4, col: 3, value: 2, owner: 2, hasDock: false, hasTower: false, storedResources: 4 },
      ],
    });

    const result = captureIsland(state, 4, 3);

    assert.strictEqual(
      result.players[1].bank,
      4,
      'player 1 bank should be 4 (2 - 2 dock cost + 4 raided)',
    );
  });
});
