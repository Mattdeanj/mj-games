import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyResourcePhase,
  resolveSupplyChain,
  resolveAttack,
  applyMove,
  getValidMoves,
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

  it('broken supply chain stockpiles disconnected clusters at the closest island', () => {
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
    const stockpile = result.islands.find((island) => island.row === 1 && island.col === 1);
    const emptied = result.islands.find((island) => island.row === 1 && island.col === 2);

    assert.ok(stockpile);
    assert.ok(emptied);
    assert.strictEqual(stockpile.storedResources, 7);
    assert.strictEqual(emptied.storedResources, 0);
    assert.ok(
      result.log.some((entry) =>
        entry.includes('Supply chain broken. Stockpile at (1, 1): 7 resources.'),
      ),
    );
  });

  it('resource phase now generates island value then resolves the supply chain', () => {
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
    const connectedIsland = result.islands.find((island) => island.row === 4 && island.col === 1);
    const disconnectedIsland = result.islands.find((island) => island.row === 1 && island.col === 1);

    assert.ok(connectedIsland);
    assert.ok(disconnectedIsland);
    assert.strictEqual(result.players[1].bank, 4);
    assert.strictEqual(connectedIsland.storedResources, 0);
    assert.strictEqual(disconnectedIsland.storedResources, 6);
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

  it('same-row harbor lane connects across water when no island blocks the route', () => {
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
    assert.strictEqual(result.players[1].bank, 5, 'bank should receive resources across open water');
    assert.strictEqual(island.storedResources, 0, 'connected harbor should not stockpile');
  });

  it('diagonal harbor lane connects across water when no island blocks the route', () => {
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
    assert.strictEqual(result.players[1].bank, 4, 'bank should receive resources across diagonal water');
    assert.strictEqual(island.storedResources, 0, 'diagonally connected harbor should not stockpile');
  });

  // -----------------------------------------------------------------------
  // TEST 2 — Broken chain creates stockpile
  // -----------------------------------------------------------------------
  it('broken chain creates stockpile on disconnected island', () => {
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

    // Island (4,1) is adjacent to shipyard at (4,0) — connected
    assert.strictEqual(
      result.players[1].bank,
      2,
      'bank should include resources from connected island (4,1) only',
    );

    const connectedIsland = result.islands.find((i) => i.row === 4 && i.col === 1);
    assert.ok(connectedIsland);
    assert.strictEqual(connectedIsland.storedResources, 0, 'connected island (4,1) should be emptied');

    // Island (4,3) is disconnected — becomes stockpile
    const stockpileIsland = result.islands.find((i) => i.row === 4 && i.col === 3);
    assert.ok(stockpileIsland);
    assert.strictEqual(
      stockpileIsland.storedResources,
      4,
      'disconnected island (4,3) should stockpile its 4 resources',
    );
  });

  it('island between shipyard and harbor blocks automatic transport', () => {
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
    assert.strictEqual(result.players[1].bank, 0, 'blocked harbor should not pay into the bank');
    assert.strictEqual(island.storedResources, 6, 'blocked harbor should keep its stockpile');
    assert.ok(
      result.log.some((entry) =>
        entry.includes('Supply chain broken. Stockpile at (4, 3): 6 resources.'),
      ),
    );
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
    assert.strictEqual(destroyer.hp, 1, 'destroyer should have taken 2 attack damage (3-2=1)');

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
    assert.strictEqual(destroyer.hp, 1, 'destroyer should have taken 2 attack damage (3-2=1)');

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
});
