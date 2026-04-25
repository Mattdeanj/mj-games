import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyResourcePhase,
  resolveSupplyChain,
  resolveAttack,
  applyMove,
  getValidMoves,
  canAttackTarget,
  canUnitInitiateManualAttack,
  canTargetUnit,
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

describe('Phase 3 — Supply Chain BFS', () => {
  // -----------------------------------------------------------------------
  // Existing tests
  // -----------------------------------------------------------------------

  it('connected docked islands pay stored resources to the bank', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 2 }, 2: { bank: 0 } },
      islands: [
        {
          row: 4,
          col: 1,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 3,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);
    const island = result.islands[0];

    assert.strictEqual(result.players[1].bank, 5);
    assert.strictEqual(island.storedResources, 0);
  });

  it('all owned docked islands pay stored resources directly to the bank', () => {
    const state = makeEmptyState({
      islands: [
        {
          row: 1,
          col: 1,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 2,
        },
        {
          row: 1,
          col: 2,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 5,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);
    const firstIsland = result.islands.find((island) => island.row === 1 && island.col === 1);
    const secondIsland = result.islands.find((island) => island.row === 1 && island.col === 2);

    assert.ok(firstIsland);
    assert.ok(secondIsland);
    assert.strictEqual(result.players[1].bank, 7);
    assert.strictEqual(firstIsland.storedResources, 0);
    assert.strictEqual(secondIsland.storedResources, 0);
  });

  it('resource phase generates island value and banks it for every owned docked island', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 2 }, 2: { bank: 0 } },
      islands: [
        {
          row: 4,
          col: 1,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 0,
        },
        {
          row: 1,
          col: 1,
          value: 2,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 4,
        },
      ],
    });

    const result = applyResourcePhase(state, 1);
    const firstIsland = result.islands.find((island) => island.row === 4 && island.col === 1);
    const secondIsland = result.islands.find((island) => island.row === 1 && island.col === 1);

    assert.ok(firstIsland);
    assert.ok(secondIsland);
    assert.strictEqual(result.players[1].bank, 9);
    assert.strictEqual(firstIsland.storedResources, 0);
    assert.strictEqual(secondIsland.storedResources, 0);
  });

  // -----------------------------------------------------------------------
  // TEST 1 — Connected supply chain with multiple islands
  // -----------------------------------------------------------------------
  it('connected chain of islands transfers all resources to bank', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 0 }, 2: { bank: 0 } },
      islands: [
        {
          row: 4,
          col: 1,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 3,
        },
        {
          row: 4,
          col: 2,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 2,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);

    assert.strictEqual(result.players[1].bank, 5, 'bank should be 5 (3 + 2 from connected islands)');
    const island1 = result.islands.find((i) => i.row === 4 && i.col === 1);
    const island2 = result.islands.find((i) => i.row === 4 && i.col === 2);
    assert.ok(island1);
    assert.ok(island2);
    assert.strictEqual(island1.storedResources, 0, 'island (4,1) storedResources should be 0');
    assert.strictEqual(island2.storedResources, 0, 'island (4,2) storedResources should be 0');
  });

  it('same-row islands still bank resources', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 0 }, 2: { bank: 0 } },
      islands: [
        {
          row: 4,
          col: 4,
          value: 3,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 5,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);
    const island = result.islands.find((i) => i.row === 4 && i.col === 4);

    assert.ok(island);
    assert.strictEqual(result.players[1].bank, 5, 'bank should receive stored resources');
    assert.strictEqual(island.storedResources, 0, 'island should not stockpile');
  });

  it('diagonal islands still bank resources', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 0 }, 2: { bank: 0 } },
      islands: [
        {
          row: 3,
          col: 1,
          value: 2,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 4,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);
    const island = result.islands.find((i) => i.row === 3 && i.col === 1);

    assert.ok(island);
    assert.strictEqual(result.players[1].bank, 4, 'bank should receive stored resources');
    assert.strictEqual(island.storedResources, 0, 'island should not stockpile');
  });

  // -----------------------------------------------------------------------
  // TEST 2 — Broken chain creates stockpile
  // -----------------------------------------------------------------------
  it('islands bank resources even when another island would have broken the chain before', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][2] = 1;

    const state = makeEmptyState({
      players: { 1: { bank: 0 }, 2: { bank: 0 } },
      grid,
      islands: [
        {
          row: 4,
          col: 1,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 2,
        },
        {
          row: 4,
          col: 3,
          value: 1,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 4,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);

    assert.strictEqual(
      result.players[1].bank,
      6,
      'bank should include resources from both owned docked islands',
    );

    const firstIsland = result.islands.find((i) => i.row === 4 && i.col === 1);
    const secondIsland = result.islands.find((i) => i.row === 4 && i.col === 3);
    assert.ok(firstIsland);
    assert.ok(secondIsland);
    assert.strictEqual(firstIsland.storedResources, 0);
    assert.strictEqual(secondIsland.storedResources, 0);
  });

  it('neutral islands between shipyard and harbor no longer block banking', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][2] = 1;

    const state = makeEmptyState({
      players: { 1: { bank: 0 }, 2: { bank: 0 } },
      grid,
      islands: [
        {
          row: 4,
          col: 2,
          value: 1,
          owner: null,
          hasDock: false,
          hasTower: false,
          storedResources: 0,
        },
        {
          row: 4,
          col: 3,
          value: 2,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 6,
        },
      ],
    });

    const result = resolveSupplyChain(1, state);
    const island = result.islands.find((i) => i.row === 4 && i.col === 3);

    assert.ok(island);
    assert.strictEqual(result.players[1].bank, 6, 'owned docked harbor should pay into the bank');
    assert.strictEqual(island.storedResources, 0, 'owned docked harbor should not keep a stockpile');
  });

  // -----------------------------------------------------------------------
  // TEST 3 — Unit picks up dropped resources
  // -----------------------------------------------------------------------
  it('unit picks up dropped resources from destroyed unit', () => {
    mock.method(Math, 'random', () => 0.9);

    // Part A: Destroy a unit carrying cargo
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 3 }),
        makeUnit({
          id: 'p2-destroyer-0',
          type: 'destroyer',
          owner: 2,
          row: 4,
          col: 4,
          hp: 1,
          cargo: 3,
        }),
      ],
    });

    const destroyed = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);

    assert.deepStrictEqual(
      destroyed.droppedResources,
      [{ row: 4, col: 4, amount: 3 }],
      'destroyed unit should drop 3 resources at (4,4)',
    );

    // Part B: Move another unit to pick them up
    const pickupState = makeEmptyState({
      droppedResources: [{ row: 4, col: 4, amount: 3 }],
      units: [
        makeUnit({ id: 'p1-destroyer-1', type: 'destroyer', owner: 1, row: 4, col: 3 }),
      ],
    });

    const pickupResult = applyMove(pickupState.units[0], 4, 4, pickupState);
    const destroyer = pickupResult.units.find((u) => u.id === 'p1-destroyer-1');

    assert.ok(destroyer);
    assert.strictEqual(destroyer.cargo, 3, 'unit should have picked up 3 resources');
    assert.deepStrictEqual(pickupResult.droppedResources, [], 'dropped resources should be cleared');
  });

  // -----------------------------------------------------------------------
  // TEST 4 — Convoy moves at slowest speed
  // -----------------------------------------------------------------------
  it('convoy moves at slowest unit speed', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
      ],
    });

    const convoy = state.units;
    const moves = getValidMoves(convoy, state);

    // Carrier has move: 2, destroyer has move: 4
    // Convoy uses slowest = 2
    assert.ok(
      moves.some(([r, c]) => r === 4 && c === 2),
      'convoy should reach distance 2 (carrier speed)',
    );
    assert.ok(
      !moves.some(([r, c]) => r === 4 && c === 3),
      'convoy should NOT reach distance 3 (exceeds carrier speed)',
    );
  });

  // -----------------------------------------------------------------------
  // Counterattack distance tests
  // -----------------------------------------------------------------------

  it('long-range attack from submarine does not trigger destroyer counterattack', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 1 }),
        makeUnit({
          id: 'p2-destroyer-0',
          type: 'destroyer',
          owner: 2,
          row: 4,
          col: 4,
          hp: 3,
          maxHp: 3,
        }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);

    const sub = result.units.find((u) => u.id === 'p1-submarine-0');
    const destroyer = result.units.find((u) => u.id === 'p2-destroyer-0');

    assert.ok(sub, 'submarine should survive');
    assert.strictEqual(sub.hp, 2, 'submarine should take 0 counterattack damage');

    assert.ok(destroyer, 'destroyer should survive');
    assert.strictEqual(destroyer.hp, 2, 'destroyer should have taken 1 attack damage (3-1=2)');

    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack: none (attacker out of range).')),
      'should log that counterattack was skipped due to distance',
    );
  });

  it('adjacent attack allows defender counterattack when defender survives', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 3 }),
        makeUnit({
          id: 'p2-destroyer-0',
          type: 'destroyer',
          owner: 2,
          row: 4,
          col: 4,
          hp: 3,
          maxHp: 3,
        }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);

    const sub = result.units.find((u) => u.id === 'p1-submarine-0');
    const destroyer = result.units.find((u) => u.id === 'p2-destroyer-0');

    assert.ok(sub, 'submarine should survive');
    assert.strictEqual(sub.hp, 1, 'submarine should have taken 1 counterattack damage (2-1=1)');

    assert.ok(destroyer, 'destroyer should survive');
    assert.strictEqual(destroyer.hp, 2, 'destroyer should have taken 1 attack damage (3-1=2)');

    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack roll:')),
      'should have a counterattack roll at adjacent distance',
    );
  });

  it('same-tile attack does not trigger counterattack because units are not adjacent', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 4 }),
        makeUnit({
          id: 'p2-destroyer-0',
          type: 'destroyer',
          owner: 2,
          row: 4,
          col: 4,
          hp: 3,
          maxHp: 3,
        }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);

    const sub = result.units.find((u) => u.id === 'p1-submarine-0');

    assert.ok(sub, 'submarine should survive');
    assert.strictEqual(sub.hp, 2, 'submarine should take 0 counterattack damage');

    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack: none (attacker out of range).')),
      'should log that counterattack was skipped because units are not adjacent',
    );
  });

  it('aircraft attacking submarine is exempt from submarine counterattack', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 8 }),
      ],
    });

    const result = resolveAttack(['p1-plane-0'], 'p2-submarine-0', state);

    const plane = result.units.find((u) => u.id === 'p1-plane-0');
    const sub = result.units.find((u) => u.id === 'p2-submarine-0');

    assert.ok(plane, 'plane should survive');
    assert.strictEqual(plane.hp, 1, 'plane should take 0 counterattack damage');

    assert.ok(sub, 'submarine should survive');
    assert.strictEqual(sub.hp, 1, 'submarine should have taken 1 attack damage');

    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack: none.')),
      'should have no counterattack for aircraft vs submarine',
    );
  });

  it('submarines can only be targeted from an adjacent tile', () => {
    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 1 });
    const adjacentSub = makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 2 });
    const distantSub = makeUnit({ id: 'p2-submarine-1', type: 'submarine', owner: 2, row: 4, col: 4 });

    assert.strictEqual(canTargetUnit(destroyer, adjacentSub), true, 'adjacent submarine should be targetable');
    assert.strictEqual(canTargetUnit(destroyer, distantSub), false, 'distant submarine should not be targetable');
  });

  it('submarines cannot target planes or helicopters', () => {
    const submarine = makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 4 });
    const plane = makeUnit({ id: 'p2-plane-0', type: 'plane', owner: 2, row: 4, col: 5 });
    const helicopter = makeUnit({ id: 'p2-helicopter-0', type: 'helicopter', owner: 2, row: 4, col: 5 });

    assert.strictEqual(canTargetUnit(submarine, plane), false, 'submarine should not target planes');
    assert.strictEqual(canTargetUnit(submarine, helicopter), false, 'submarine should not target helicopters');
  });

  it('helicopter attacking submarine is exempt from submarine counterattack', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-helicopter-0', type: 'helicopter', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 8, hp: 3, maxHp: 3 }),
      ],
    });

    const result = resolveAttack(['p1-helicopter-0'], 'p2-submarine-0', state);

    const helicopter = result.units.find((u) => u.id === 'p1-helicopter-0');
    const sub = result.units.find((u) => u.id === 'p2-submarine-0');

    assert.ok(helicopter, 'helicopter should survive');
    assert.strictEqual(helicopter.hp, 1, 'helicopter should take 0 counterattack damage');

    assert.ok(sub, 'submarine should survive');
    assert.strictEqual(sub.hp, 1, 'submarine should have taken 2 attack damage');
    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack: none.')),
      'should have no counterattack for helicopter vs submarine',
    );
  });

  it('docks protected by towers cannot be targeted until the tower is destroyed', () => {
    mock.method(Math, 'random', () => 0.9);

    const attacker = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 1 });
    const dock = makeUnit({ id: 'p2-dock-0', type: 'dock', owner: 2, row: 4, col: 4 });
    const tower = makeUnit({ id: 'p2-tower-0', type: 'tower', owner: 2, row: 4, col: 4 });
    const state = makeEmptyState({
      units: [attacker, dock, tower],
      islands: [
        {
          row: 4,
          col: 4,
          value: 1,
          owner: 2,
          hasDock: true,
          hasTower: true,
          storedResources: 0,
        },
      ],
    });

    assert.strictEqual(
      canAttackTarget(attacker, dock, state),
      false,
      'harbor should not be targetable while its tower remains',
    );

    const result = resolveAttack(['p1-destroyer-0'], 'p2-dock-0', state);
    const survivingDock = result.units.find((unit) => unit.id === 'p2-dock-0');

    assert.ok(survivingDock, 'dock should remain on the island');
    assert.strictEqual(survivingDock.hp, 2, 'dock should take no damage while the tower survives');
    assert.ok(
      result.log.some((entry) => entry.includes('is protected by a tower')),
      'blocked harbor attacks should be logged',
    );
  });

  it('towers can still initiate manual attacks', () => {
    const tower = makeUnit({ id: 'p1-tower-0', type: 'tower', owner: 1, row: 4, col: 4 });
    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 4 });

    assert.strictEqual(canUnitInitiateManualAttack(tower), true, 'tower should still attack manually');
    assert.strictEqual(canUnitInitiateManualAttack(destroyer), true, 'destroyer should still attack manually');
  });

  it('destroying a tower clears the island tower state', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-helicopter-0', type: 'helicopter', owner: 1, row: 4, col: 3 }),
        makeUnit({ id: 'p2-tower-0', type: 'tower', owner: 2, row: 4, col: 4 }),
      ],
      islands: [
        {
          row: 4,
          col: 4,
          value: 1,
          owner: 2,
          hasDock: true,
          hasTower: true,
          storedResources: 0,
        },
      ],
    });

    const result = resolveAttack(['p1-helicopter-0'], 'p2-tower-0', state);
    const island = result.islands.find((candidate) => candidate.row === 4 && candidate.col === 4);
    const tower = result.units.find((unit) => unit.id === 'p2-tower-0');

    assert.ok(island, 'island should still exist');
    assert.strictEqual(tower, undefined, 'tower unit should be removed');
    assert.strictEqual(island.hasTower, false, 'island tower flag should be cleared');
    assert.strictEqual(island.hasDock, true, 'harbor should remain until it is separately destroyed');
  });
});
