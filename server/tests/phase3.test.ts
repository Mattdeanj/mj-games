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
  repairCarrierAtShipyard,
  setHelicopterLanded,
  loadSealTeam,
  deploySealTeam,
  unitRules,
  mapData,
} from '../gameEngine';
import { resolveHillIslandLayout } from '../roomManager';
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
    hill: null,
    hillPoints: { 1: 0, 2: 0 },
    shipyards: [],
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
    assert.strictEqual(destroyer.hp, 1, 'destroyer should have taken 2 attack damage from both sub dice (3-2=1)');

    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack: none (attacker out of range).')),
      'should log that counterattack was skipped due to distance',
    );
  });

  it('adjacent attack allows defender counterattack when defender survives', () => {
    mock.method(Math, 'random', () => 0.9);

    // Submarines are immune to counterattacks, so use a destroyer duel.
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 3, hp: 3, maxHp: 3 }),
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

    const result = resolveAttack(['p1-destroyer-0'], 'p2-destroyer-0', state);

    const attacker = result.units.find((u) => u.id === 'p1-destroyer-0');
    const defender = result.units.find((u) => u.id === 'p2-destroyer-0');

    assert.ok(attacker, 'attacker should survive');
    assert.strictEqual(attacker.hp, 2, 'attacker should have taken 1 counterattack damage (3-1=2)');

    assert.ok(defender, 'defender should survive');
    assert.strictEqual(defender.hp, 2, 'defender should have taken 1 attack damage (3-1=2)');

    assert.ok(
      result.log.some((entry) => entry.includes('Counterattack roll:')),
      'should have a counterattack roll at adjacent distance',
    );
  });

  it('submarines are immune to counterattacks even when adjacent', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 3 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 4, hp: 3, maxHp: 3 }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);
    const sub = result.units.find((u) => u.id === 'p1-submarine-0');

    assert.ok(sub, 'submarine should survive');
    assert.strictEqual(sub.hp, sub.maxHp, 'submarine should take no counterattack damage');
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

  it('destroying a harbor resets the island back to neutral', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-helicopter-0', type: 'helicopter', owner: 1, row: 4, col: 3 }),
        makeUnit({ id: 'p2-dock-0', type: 'dock', owner: 2, row: 4, col: 4 }),
      ],
      islands: [
        {
          row: 4,
          col: 4,
          value: 2,
          owner: 2,
          hasDock: true,
          hasTower: false,
          storedResources: 5,
        },
      ],
    });

    const result = resolveAttack(['p1-helicopter-0'], 'p2-dock-0', state);
    const island = result.islands.find((candidate) => candidate.row === 4 && candidate.col === 4);
    const dock = result.units.find((unit) => unit.id === 'p2-dock-0');

    assert.ok(island, 'island should still exist');
    assert.strictEqual(dock, undefined, 'dock unit should be removed');
    assert.strictEqual(island.owner, null, 'island should revert to neutral ownership');
    assert.strictEqual(island.hasDock, false, 'dock state should be cleared');
    assert.strictEqual(island.hasTower, false, 'tower state should be cleared');
    assert.strictEqual(island.storedResources, 0, 'stored resources should be cleared');
  });

  it('aircraft can land on a friendly carrier and become untargetable', () => {
    const plane = makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 2 });
    const carrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 3 });
    const destroyer = makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 4 });
    const state = makeEmptyState({ units: [plane, carrier, destroyer] });

    const result = applyMove(plane, 4, 3, state);
    const landedPlane = result.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(landedPlane, 'plane should still exist after landing');
    assert.strictEqual(landedPlane.dockedOnCarrierId, 'p1-carrier-0', 'plane should be stored on the carrier');
    assert.strictEqual(
      getValidMoves(result.units.find((unit) => unit.id === 'p1-carrier-0')!, result).length > 1,
      true,
      'the landed plane should not stop its carrier from moving',
    );
    assert.strictEqual(canTargetUnit(destroyer, landedPlane), false, 'landed aircraft should not be targetable');
  });

  it('moving a carrier carries its landed aircraft with it', () => {
    const carrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 3 });
    const plane = makeUnit({
      id: 'p1-plane-0',
      type: 'plane',
      owner: 1,
      row: 4,
      col: 3,
      dockedOnCarrierId: 'p1-carrier-0',
    });
    const state = makeEmptyState({ units: [carrier, plane] });

    const result = applyMove(carrier, 4, 5, state);
    const movedPlane = result.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(movedPlane, 'landed plane should still exist');
    assert.strictEqual(movedPlane.row, 4, 'landed plane should follow the carrier row');
    assert.strictEqual(movedPlane.col, 5, 'landed plane should follow the carrier col');
    assert.strictEqual(movedPlane.dockedOnCarrierId, 'p1-carrier-0', 'plane should remain docked');
  });

  it('destroying a carrier also destroys its landed aircraft', () => {
    mock.method(Math, 'random', () => 0.9);

    const helicopter = makeUnit({ id: 'p2-helicopter-0', type: 'helicopter', owner: 2, row: 4, col: 2 });
    const carrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 3, hp: 2, maxHp: 2 });
    const plane = makeUnit({
      id: 'p1-plane-0',
      type: 'plane',
      owner: 1,
      row: 4,
      col: 3,
      dockedOnCarrierId: 'p1-carrier-0',
    });
    const state = makeEmptyState({ units: [helicopter, carrier, plane] });

    const result = resolveAttack(['p2-helicopter-0'], 'p1-carrier-0', state);

    assert.strictEqual(
      result.units.some((unit) => unit.id === 'p1-carrier-0'),
      false,
      'carrier should be destroyed',
    );
    assert.strictEqual(
      result.units.some((unit) => unit.id === 'p1-plane-0'),
      false,
      'landed aircraft should be destroyed with the carrier',
    );
  });

  it('helicopters can land on amphibious ships', () => {
    const helicopter = makeUnit({ id: 'p1-helicopter-0', type: 'helicopter', owner: 1, row: 4, col: 3 });
    const amphibious = makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 3 });
    const state = makeEmptyState({ units: [helicopter, amphibious] });

    // Helicopters move freely over ships; landing is an explicit action.
    const result = setHelicopterLanded(state, 'p1-helicopter-0', true);
    const landedHelicopter = result.units.find((unit) => unit.id === 'p1-helicopter-0');

    assert.ok(landedHelicopter, 'helicopter should still exist');
    assert.strictEqual(
      landedHelicopter.dockedOnCarrierId,
      'p1-amphibious-0',
      'helicopter should be stored on the amphibious ship',
    );
  });

  it('planes cannot land on amphibious ships', () => {
    const plane = makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 2 });
    const amphibious = makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 3 });
    const state = makeEmptyState({ units: [plane, amphibious] });

    const result = applyMove(plane, 4, 3, state);
    const movedPlane = result.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(movedPlane, 'plane should still exist');
    assert.strictEqual(
      movedPlane.dockedOnCarrierId,
      undefined,
      'plane should not be stored on the amphibious ship',
    );
  });

  it('planes cannot move beyond 4 tiles from a compatible carrier', () => {
    const carrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 });
    const plane = makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 0 });
    const state = makeEmptyState({ units: [carrier, plane] });

    const moves = getValidMoves(plane, state);

    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 4),
      true,
      'plane should be able to stay within the support radius',
    );
    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 5),
      false,
      'plane should not be able to leave the carrier support radius',
    );
  });

  it('helicopters can use amphibious ships to satisfy the 4-tile support radius', () => {
    const amphibious = makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 0 });
    const helicopter = makeUnit({ id: 'p1-helicopter-0', type: 'helicopter', owner: 1, row: 4, col: 0 });
    const state = makeEmptyState({ units: [amphibious, helicopter] });

    const moves = getValidMoves(helicopter, state);

    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 4),
      true,
      'helicopter should be able to stay within amphibious support range',
    );
    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 5),
      false,
      'helicopter should not be able to leave amphibious support range',
    );
  });

  it('planes can use their shipyard to satisfy the 4-tile support radius', () => {
    const plane = makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 0 });
    const state = makeEmptyState({
      units: [plane],
      shipyards: [
        { player: 1, row: 4, col: 0 },
        { player: 2, row: 4, col: 8 },
      ],
    });

    const moves = getValidMoves(plane, state);

    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 4),
      true,
      'plane should be able to stay within shipyard support range',
    );
    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 5),
      false,
      'plane should not be able to leave shipyard support range',
    );
  });

  it('docked planes can launch from a carrier and stay within its 4-tile support radius', () => {
    const carrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 });
    const plane = makeUnit({
      id: 'p1-plane-0',
      type: 'plane',
      owner: 1,
      row: 4,
      col: 0,
      dockedOnCarrierId: 'p1-carrier-0',
    });
    const state = makeEmptyState({ units: [carrier, plane] });

    const moves = getValidMoves(plane, state);

    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 4),
      true,
      'docked plane should be able to launch within carrier support range',
    );
    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 5),
      false,
      'docked plane should not be able to launch beyond carrier support range',
    );
  });

  it('carrier support expands plane movement beyond shipyard range after the carrier advances', () => {
    const carrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 6 });
    const plane = makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 4 });
    const state = makeEmptyState({
      units: [carrier, plane],
      shipyards: [
        { player: 1, row: 4, col: 0 },
        { player: 2, row: 4, col: 8 },
      ],
    });

    const moves = getValidMoves(plane, state);

    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 8),
      true,
      'plane should be able to move beyond the shipyard radius when a carrier provides support',
    );
  });

  it('damaged carriers can repair 1 hp at the shipyard for 2 resources during build phase', () => {
    const carrier = makeUnit({
      id: 'p1-carrier-0',
      type: 'carrier',
      owner: 1,
      row: 4,
      col: 0,
      hp: 3,
      maxHp: 5,
    });
    const state = makeEmptyState({
      phase: 'build',
      players: { 1: { bank: 4 }, 2: { bank: 0 } },
      shipyards: [{ player: 1, row: 4, col: 0 }],
      units: [carrier],
    });

    const result = repairCarrierAtShipyard(state, 1);
    const repairedCarrier = result.units.find((unit) => unit.id === 'p1-carrier-0');

    assert.ok(repairedCarrier, 'carrier should still exist');
    assert.strictEqual(repairedCarrier.hp, 4, 'carrier should gain 1 hp');
    assert.strictEqual(repairedCarrier.repairedThisTurn, true, 'carrier should be marked as repaired');
    assert.strictEqual(result.players[1].bank, 2, 'repair should cost 2 resources');
  });

  it('carriers cannot repair more than 1 hp per turn', () => {
    const carrier = makeUnit({
      id: 'p1-carrier-0',
      type: 'carrier',
      owner: 1,
      row: 4,
      col: 0,
      hp: 3,
      maxHp: 5,
      repairedThisTurn: true,
    });
    const state = makeEmptyState({
      phase: 'build',
      players: { 1: { bank: 4 }, 2: { bank: 0 } },
      shipyards: [{ player: 1, row: 4, col: 0 }],
      units: [carrier],
    });

    assert.throws(
      () => repairCarrierAtShipyard(state, 1),
      /already been repaired this turn/i,
    );
  });

  it('non-aircraft units can move and then attack in the same turn', () => {
    mock.method(Math, 'random', () => 0.9);

    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const enemyCarrier = makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 4, col: 4 });
    // Player 1 needs a carrier of its own, or the move ends the game before the attack.
    const homeCarrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 8, col: 0 });
    const state = makeEmptyState({ units: [destroyer, enemyCarrier, homeCarrier] });

    const movedState = applyMove(destroyer, 4, 1, state);
    const movedDestroyer = movedState.units.find((unit) => unit.id === 'p1-destroyer-0');

    assert.ok(movedDestroyer, 'destroyer should still exist after moving');
    assert.strictEqual(movedDestroyer.movedThisTurn, true, 'destroyer should be marked as moved');
    assert.strictEqual(canUnitInitiateManualAttack(movedDestroyer), true, 'destroyer should still be allowed to attack');

    const attackedState = resolveAttack(['p1-destroyer-0'], 'p2-carrier-0', movedState);
    const spentDestroyer = attackedState.units.find((unit) => unit.id === 'p1-destroyer-0');
    const damagedCarrier = attackedState.units.find((unit) => unit.id === 'p2-carrier-0');

    assert.ok(spentDestroyer, 'destroyer should survive the attack');
    assert.ok(damagedCarrier, 'carrier should survive the hit');
    assert.strictEqual(spentDestroyer.hasActed, true, 'destroyer should be fully spent after moving and attacking');
    assert.strictEqual(spentDestroyer.attackedThisTurn, true, 'destroyer should be marked as having attacked');
    assert.strictEqual(damagedCarrier.hp, 4, 'carrier should take 1 damage');
  });

  it('non-aircraft units can attack and then move in the same turn', () => {
    mock.method(Math, 'random', () => 0.1);

    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const enemyCarrier = makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 4, col: 3 });
    const state = makeEmptyState({ units: [destroyer, enemyCarrier] });

    const attackedState = resolveAttack(['p1-destroyer-0'], 'p2-carrier-0', state);
    const attackerAfterAttack = attackedState.units.find((unit) => unit.id === 'p1-destroyer-0');

    assert.ok(attackerAfterAttack, 'destroyer should still exist after attacking');
    assert.strictEqual(attackerAfterAttack.attackedThisTurn, true, 'destroyer should be marked as having attacked');
    assert.strictEqual(attackerAfterAttack.hasActed, false, 'destroyer should still be allowed to move after attacking');

    const moves = getValidMoves(attackerAfterAttack, attackedState);
    assert.strictEqual(
      moves.some(([row, col]) => row === 4 && col === 1),
      true,
      'destroyer should still have legal moves after attacking',
    );

    const movedState = applyMove(attackerAfterAttack, 4, 1, attackedState);
    const movedDestroyer = movedState.units.find((unit) => unit.id === 'p1-destroyer-0');

    assert.ok(movedDestroyer, 'destroyer should still exist after moving');
    assert.strictEqual(movedDestroyer.hasActed, true, 'destroyer should be fully spent after attacking and moving');
    assert.strictEqual(movedDestroyer.movedThisTurn, true, 'destroyer should be marked as having moved');
  });

  it('amphibious units use water attack values against water targets', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 4 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 5, hp: 3, maxHp: 3 }),
      ],
    });

    const result = resolveAttack(['p1-amphibious-0'], 'p2-destroyer-0', state);
    const destroyer = result.units.find((unit) => unit.id === 'p2-destroyer-0');

    assert.ok(destroyer, 'destroyer should survive');
    assert.strictEqual(destroyer.hp, 2, 'water attack should deal 1 damage');
  });

  it('amphibious units use land attack values against island targets', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      grid: Array.from({ length: 9 }, (_, row) =>
        Array.from({ length: 9 }, (_, col) => (row === 4 && col === 5 ? 1 : 0)),
      ),
      units: [
        makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 4 }),
        makeUnit({ id: 'p2-tower-0', type: 'tower', owner: 2, row: 4, col: 5 }),
      ],
      islands: [
        {
          row: 4,
          col: 5,
          value: 1,
          owner: 2,
          hasDock: false,
          hasTower: true,
          storedResources: 0,
        },
      ],
    });

    const result = resolveAttack(['p1-amphibious-0'], 'p2-tower-0', state);

    assert.strictEqual(
      result.units.some((unit) => unit.id === 'p2-tower-0'),
      false,
      'land attack should use the stronger island damage and destroy the tower',
    );
  });

  it('surface ships can pick up the enemy flag and win by returning it to their shipyard', () => {
    const carrier = makeUnit({
      id: 'p1-destroyer-0',
      type: 'destroyer',
      owner: 1,
      row: 4,
      col: 1,
      carryingFlagOwner: 2,
    });
    const state = makeEmptyState({
      objectiveMode: 'capture_flag',
      shipyards: [
        { player: 1, row: 4, col: 0 },
        { player: 2, row: 4, col: 8 },
      ],
      flags: [
        { owner: 1, homeRow: 4, homeCol: 1, row: 4, col: 1 },
        { owner: 2, homeRow: 4, homeCol: 7, row: 4, col: 1, carriedByUnitId: 'p1-destroyer-0' },
      ],
      units: [carrier],
    });

    const result = applyMove(carrier, 4, 0, state);
    const movedCarrier = result.units.find((unit) => unit.id === 'p1-destroyer-0');

    assert.ok(movedCarrier, 'flag carrier should survive the move');
    assert.strictEqual(result.winner, 1, 'player 1 should win after returning the enemy flag');
  });

  it('aircraft cannot pick up flags', () => {
    const plane = makeUnit({
      id: 'p1-plane-0',
      type: 'plane',
      owner: 1,
      row: 4,
      col: 6,
    });
    const state = makeEmptyState({
      objectiveMode: 'capture_flag',
      shipyards: [
        { player: 1, row: 4, col: 4 },
        { player: 2, row: 4, col: 8 },
      ],
      flags: [
        { owner: 1, homeRow: 4, homeCol: 1, row: 4, col: 1 },
        { owner: 2, homeRow: 4, homeCol: 7, row: 4, col: 7 },
      ],
      units: [plane],
    });

    const result = applyMove(plane, 4, 7, state);
    const movedPlane = result.units.find((unit) => unit.id === 'p1-plane-0');
    const enemyFlag = result.flags?.find((flag) => flag.owner === 2);

    assert.ok(movedPlane, 'plane should still move');
    assert.strictEqual(movedPlane.carryingFlagOwner, undefined, 'plane should not carry the flag');
    assert.ok(enemyFlag, 'enemy flag should still exist');
    assert.strictEqual(enemyFlag.carriedByUnitId, undefined, 'enemy flag should remain loose on the tile');
    assert.strictEqual(enemyFlag.row, 4, 'enemy flag row should stay put');
    assert.strictEqual(enemyFlag.col, 7, 'enemy flag col should stay put');
  });

  it('destroyed flag carriers drop the flag on their tile', () => {
    mock.method(Math, 'random', () => 0.9);

    const attacker = makeUnit({
      id: 'p2-destroyer-0',
      type: 'destroyer',
      owner: 2,
      row: 4,
      col: 5,
    });
    const carrier = makeUnit({
      id: 'p1-destroyer-0',
      type: 'destroyer',
      owner: 1,
      row: 4,
      col: 4,
      hp: 1,
      maxHp: 3,
      carryingFlagOwner: 2,
    });
    const state = makeEmptyState({
      objectiveMode: 'capture_flag',
      flags: [
        { owner: 1, homeRow: 4, homeCol: 1, row: 4, col: 1 },
        { owner: 2, homeRow: 4, homeCol: 7, row: 4, col: 4, carriedByUnitId: 'p1-destroyer-0' },
      ],
      units: [attacker, carrier],
    });

    const result = resolveAttack(['p2-destroyer-0'], 'p1-destroyer-0', state);
    const droppedFlag = result.flags?.find((flag) => flag.owner === 2);

    assert.strictEqual(
      result.units.some((unit) => unit.id === 'p1-destroyer-0'),
      false,
      'flag carrier should be destroyed',
    );
    assert.ok(droppedFlag, 'enemy flag should still exist');
    assert.strictEqual(droppedFlag.carriedByUnitId, undefined, 'flag should no longer be carried');
    assert.strictEqual(droppedFlag.row, 4, 'flag should drop on the destroyed unit row');
    assert.strictEqual(droppedFlag.col, 4, 'flag should drop on the destroyed unit col');
  });

  it('flag carriers must occupy their own tile', () => {
    const flagCarrier = makeUnit({
      id: 'p1-destroyer-0',
      type: 'destroyer',
      owner: 1,
      row: 4,
      col: 4,
      carryingFlagOwner: 2,
    });
    const escort = makeUnit({
      id: 'p1-destroyer-1',
      type: 'destroyer',
      owner: 1,
      row: 4,
      col: 6,
    });
    const state = makeEmptyState({
      objectiveMode: 'capture_flag',
      flags: [
        { owner: 1, homeRow: 4, homeCol: 1, row: 4, col: 1 },
        { owner: 2, homeRow: 4, homeCol: 7, row: 4, col: 4, carriedByUnitId: 'p1-destroyer-0' },
      ],
      units: [flagCarrier, escort],
    });

    const carrierMoves = getValidMoves(flagCarrier, state);
    const escortMoves = getValidMoves(escort, state);

    assert.strictEqual(
      carrierMoves.some(([row, col]) => row === 4 && col === 6),
      false,
      'flag carrier should not be allowed to move onto a friendly occupied tile',
    );
    assert.strictEqual(
      escortMoves.some(([row, col]) => row === 4 && col === 4),
      false,
      'friendly ships should not be allowed to move onto the flag carrier tile',
    );
  });

  it('transports can load a SEAL Team from their tile', () => {
    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const seal = makeUnit({ id: 'p1-seal-0', type: 'seal', owner: 1, row: 4, col: 0, hasActed: true });
    const state = makeEmptyState({ units: [destroyer, seal] });

    const result = loadSealTeam(state, 'p1-destroyer-0');
    const loadedDestroyer = result.units.find((unit) => unit.id === 'p1-destroyer-0');
    const loadedSeal = result.units.find((unit) => unit.id === 'p1-seal-0');

    assert.ok(loadedDestroyer, 'destroyer should still exist');
    assert.ok(loadedSeal, 'seal should still exist');
    assert.strictEqual(loadedDestroyer.carryingSealTeamId, 'p1-seal-0', 'destroyer should carry the SEAL Team');
    assert.strictEqual(loadedSeal.transportedByUnitId, 'p1-destroyer-0', 'SEAL Team should be marked as transported');
  });

  it('start-of-turn resource phase auto-loads a loose SEAL Team onto the newest same-tile transport', () => {
    const olderCarrier = makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 });
    const seal = makeUnit({ id: 'p1-seal-0', type: 'seal', owner: 1, row: 4, col: 0, hasActed: true });
    const newerDestroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const state = makeEmptyState({ units: [olderCarrier, seal, newerDestroyer] });

    const result = applyResourcePhase(state, 1);
    const loadedDestroyer = result.units.find((unit) => unit.id === 'p1-destroyer-0');
    const untouchedCarrier = result.units.find((unit) => unit.id === 'p1-carrier-0');
    const loadedSeal = result.units.find((unit) => unit.id === 'p1-seal-0');

    assert.ok(loadedDestroyer, 'destroyer should still exist');
    assert.ok(untouchedCarrier, 'carrier should still exist');
    assert.ok(loadedSeal, 'seal should still exist');
    assert.strictEqual(loadedDestroyer.carryingSealTeamId, 'p1-seal-0', 'newest transport should auto-load the SEAL Team');
    assert.strictEqual(untouchedCarrier.carryingSealTeamId, undefined, 'older transport should stay empty');
    assert.strictEqual(loadedSeal.transportedByUnitId, 'p1-destroyer-0', 'SEAL Team should be transported at turn start');
  });

  it('deploying a SEAL Team can capture an adjacent destroyer and its carried aircraft', () => {
    const amphibious = makeUnit({
      id: 'p1-amphibious-0',
      type: 'amphibious',
      owner: 1,
      row: 4,
      col: 4,
      carryingSealTeamId: 'p1-seal-0',
    });
    const seal = makeUnit({
      id: 'p1-seal-0',
      type: 'seal',
      owner: 1,
      row: 4,
      col: 4,
      transportedByUnitId: 'p1-amphibious-0',
    });
    const destroyer = makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 5 });
    const helicopter = makeUnit({
      id: 'p2-helicopter-0',
      type: 'helicopter',
      owner: 2,
      row: 4,
      col: 5,
      dockedOnCarrierId: 'p2-destroyer-0',
    });
    const state = makeEmptyState({ units: [amphibious, seal, destroyer, helicopter] });

    const result = deploySealTeam(state, 'p1-amphibious-0', 4, 5);
    const capturedDestroyer = result.units.find((unit) => unit.id === 'p2-destroyer-0');
    const capturedHelicopter = result.units.find((unit) => unit.id === 'p2-helicopter-0');
    const spentAmphibious = result.units.find((unit) => unit.id === 'p1-amphibious-0');

    assert.ok(capturedDestroyer, 'captured destroyer should still exist');
    assert.ok(capturedHelicopter, 'carried helicopter should still exist');
    assert.ok(spentAmphibious, 'deploying transport should still exist');
    assert.strictEqual(capturedDestroyer.owner, 1, 'destroyer should change owners');
    assert.strictEqual(capturedHelicopter.owner, 1, 'carried aircraft should change owners too');
    assert.strictEqual(spentAmphibious.carryingSealTeamId, undefined, 'SEAL Team should be consumed');
    assert.strictEqual(result.units.some((unit) => unit.id === 'p1-seal-0'), false, 'SEAL Team should be removed after deployment');
  });

  it('deploying a SEAL Team can capture an enemy island and flip its structures', () => {
    const destroyer = makeUnit({
      id: 'p1-destroyer-0',
      type: 'destroyer',
      owner: 1,
      row: 4,
      col: 4,
      carryingSealTeamId: 'p1-seal-0',
    });
    const seal = makeUnit({
      id: 'p1-seal-0',
      type: 'seal',
      owner: 1,
      row: 4,
      col: 4,
      transportedByUnitId: 'p1-destroyer-0',
    });
    const dock = makeUnit({ id: 'p2-dock-0', type: 'dock', owner: 2, row: 4, col: 5 });
    const tower = makeUnit({ id: 'p2-tower-0', type: 'tower', owner: 2, row: 4, col: 5 });
    const state = makeEmptyState({
      units: [destroyer, seal, dock, tower],
      islands: [
        {
          row: 4,
          col: 5,
          value: 2,
          owner: 2,
          hasDock: true,
          hasTower: true,
          storedResources: 3,
        },
      ],
    });

    const result = deploySealTeam(state, 'p1-destroyer-0', 4, 5);
    const island = result.islands.find((candidate) => candidate.row === 4 && candidate.col === 5);
    const flippedDock = result.units.find((unit) => unit.id === 'p2-dock-0');
    const flippedTower = result.units.find((unit) => unit.id === 'p2-tower-0');

    assert.ok(island, 'island should still exist');
    assert.ok(flippedDock, 'dock should still exist');
    assert.ok(flippedTower, 'tower should still exist');
    assert.strictEqual(island.owner, 1, 'island owner should flip');
    assert.strictEqual(flippedDock.owner, 1, 'dock owner should flip');
    assert.strictEqual(flippedTower.owner, 1, 'tower owner should flip');
  });

  it('king of the hill picks the centered island when one exists', () => {
    const islands = mapData.islands.map((island) => ({ ...island }));
    const hill = resolveHillIslandLayout(mapData, islands);

    assert.ok(hill, 'hill should be assigned');
    assert.deepStrictEqual(
      { row: hill.row, col: hill.col, value: hill.value },
      { row: 5, col: 5, value: 3 },
      'the centered island should become the hill and be worth 3 resources',
    );
  });

  it('king of the hill awards one point only when the player starts their turn controlling the hill', () => {
    const state = makeEmptyState({
      objectiveMode: 'king_of_hill',
      hill: { row: 4, col: 4, pointsToWin: 5 },
      hillPoints: { 1: 1, 2: 0 },
      islands: [
        {
          row: 4,
          col: 4,
          value: 3,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 0,
        },
      ],
    });

    const result = applyResourcePhase(state, 1);

    assert.strictEqual(result.hillPoints?.[1], 2, 'controlling player should gain one Hill Point');
    assert.ok(
      result.log.some((entry) => entry.includes('earned 1 Hill Point')),
      'point gain should be logged',
    );
  });

  it('king of the hill awards no points when the hill lacks a harbor', () => {
    const state = makeEmptyState({
      objectiveMode: 'king_of_hill',
      hill: { row: 4, col: 4, pointsToWin: 5 },
      hillPoints: { 1: 2, 2: 1 },
      islands: [
        {
          row: 4,
          col: 4,
          value: 3,
          owner: 1,
          hasDock: false,
          hasTower: false,
          storedResources: 0,
        },
      ],
    });

    const result = applyResourcePhase(state, 1);
    assert.strictEqual(result.hillPoints?.[1], 2, 'hill should not score without a harbor');
  });

  it('king of the hill points persist after losing the hill and victory triggers at five', () => {
    const scoringState = makeEmptyState({
      objectiveMode: 'king_of_hill',
      hill: { row: 4, col: 4, pointsToWin: 5 },
      hillPoints: { 1: 4, 2: 2 },
      islands: [
        {
          row: 4,
          col: 4,
          value: 3,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 1,
        },
      ],
    });

    const winningState = applyResourcePhase(scoringState, 1);
    assert.strictEqual(winningState.hillPoints?.[1], 5, 'fifth point should be awarded');
    assert.strictEqual(winningState.winner, 1, 'player should win immediately at five Hill Points');

    const lostHillState = makeEmptyState({
      objectiveMode: 'king_of_hill',
      hill: { row: 4, col: 4, pointsToWin: 5 },
      hillPoints: { 1: 4, 2: 2 },
      islands: [
        {
          row: 4,
          col: 4,
          value: 3,
          owner: null,
          hasDock: false,
          hasTower: false,
          storedResources: 0,
        },
      ],
    });

    const afterLoss = applyResourcePhase(lostHillState, 1);
    assert.strictEqual(afterLoss.hillPoints?.[1], 4, 'previous Hill Points should remain after losing control');
  });

  it('king of the hill still banks the hill island income normally at value 3', () => {
    const state = makeEmptyState({
      objectiveMode: 'king_of_hill',
      hill: { row: 4, col: 4, pointsToWin: 5 },
      players: { 1: { bank: 0 }, 2: { bank: 0 } },
      islands: [
        {
          row: 4,
          col: 4,
          value: 3,
          owner: 1,
          hasDock: true,
          hasTower: false,
          storedResources: 0,
        },
      ],
    });

    const result = applyResourcePhase(state, 1);
    assert.strictEqual(result.players[1].bank, 3, 'hill should still provide its normal 3 material income');
    assert.strictEqual(result.hillPoints?.[1], 1, 'Hill Points should be tracked separately from materials');
  });
});
