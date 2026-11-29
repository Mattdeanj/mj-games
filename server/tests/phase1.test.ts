import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneGameState,
  getValidMoves,
  canUnitEndOnTile,
  applyMove,
  resolveAttack,
  applyResourcePhase,
  getTileUnits,
  updateWinner,
  canTargetUnit,
  unitRules,
  config,
  mapData,
} from '../gameEngine';
import { createIslandLayout, normalizeGameSetupSettings } from '../roomManager';
import type { Unit, GameState, Island, UnitType } from '../../shared/types';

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

describe('Phase 1 — Game Logic', () => {
  beforeEach(() => {
    mock.restoreAll();
  });

  it('normalizes missing game setup settings to the random-terrain defaults', () => {
    const defaults = normalizeGameSetupSettings();
    assert.strictEqual(defaults.boardLayoutMode, 'random');
    assert.strictEqual(defaults.randomizeTerrain, true);
    assert.strictEqual(defaults.objectiveMode, 'carrier_elimination');
    assert.strictEqual(defaults.localPlayerCount, 2);
    assert.deepStrictEqual(defaults.customIslandCells, []);

    // The fixed "default" board was retired, so asking for it falls back to random terrain.
    assert.strictEqual(normalizeGameSetupSettings({ randomizeTerrain: false }).boardLayoutMode, 'random');
    assert.strictEqual(
      normalizeGameSetupSettings({ boardLayoutMode: 'default' as never }).boardLayoutMode,
      'random',
    );
  });

  it('open ocean boards have no islands except the King of the Hill centre', () => {
    assert.deepStrictEqual(createIslandLayout(mapData, { boardLayoutMode: 'open_ocean' }), []);

    const hillLayout = createIslandLayout(mapData, { boardLayoutMode: 'open_ocean', objectiveMode: 'king_of_hill' });
    const center = Math.floor(mapData.gridSize / 2);
    assert.deepStrictEqual(hillLayout, [{ row: center, col: center, value: 3 }]);
  });

  it('randomized terrain uses the provided rng and avoids reserved starting tiles', () => {
    let callCount = 0;
    mock.method(Math, 'random', () => {
      callCount += 1;
      return 0;
    });

    const layout = createIslandLayout(mapData, { randomizeTerrain: true }, Math.random);
    const reserved = new Set(
      [
        ...mapData.shipyards.map((shipyard) => `${shipyard.row},${shipyard.col}`),
        ...mapData.startingUnits.player1.map((entry) => `${entry.row},${entry.col}`),
        ...mapData.startingUnits.player2.map((entry) => `${entry.row},${entry.col}`),
      ],
    );
    const layoutKeys = new Set(layout.map((island) => `${island.row},${island.col}`));

    assert.ok(callCount > 0, 'random terrain should use the provided rng');
    assert.ok(layout.length > 0, 'random terrain should place islands');
    assert.strictEqual(layoutKeys.size, layout.length, 'randomized islands should not overlap');
    layout.forEach((island) => {
      assert.ok(island.row >= 0 && island.row < mapData.gridSize);
      assert.ok(island.col >= 0 && island.col < mapData.gridSize);
      assert.ok(island.value >= 1, 'every island should be worth something');
      assert.ok(!reserved.has(`${island.row},${island.col}`), 'reserved starting tiles must stay open');
    });
  });

  it('custom terrain preserves island values using the selected tile order', () => {
    const customCells = [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 0, col: 3 },
      { row: 0, col: 4 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 1, col: 2 },
      { row: 1, col: 3 },
      { row: 1, col: 4 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
    ];

    const layout = createIslandLayout(mapData, {
      boardLayoutMode: 'custom',
      customIslandCells: customCells,
    });

    assert.deepStrictEqual(
      layout,
      mapData.islands.map((island, index) => ({
        row: customCells[index].row,
        col: customCells[index].col,
        value: island.value,
      })),
    );
  });

  // -----------------------------------------------------------------------
  // TEST 1 — Escort damage absorption
  // -----------------------------------------------------------------------
  it('escorts absorb hits until they sink, then the rest reach the carrier', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        // Player 1 attackers at (4,7) — 2 subs (2 dice each) + 1 DD (1 die) = 5 dice
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p1-submarine-1', type: 'submarine', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 7 }),
        // Player 1's own carrier, far away, so no one has won mid-volley
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 0, col: 0 }),
        // Player 2 targets at (4,8) — 2 DDs escorting a carrier
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 8 }),
        makeUnit({ id: 'p2-destroyer-1', type: 'destroyer', owner: 2, row: 4, col: 8 }),
        makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 4, col: 8 }),
      ],
    });

    const result = resolveAttack(
      ['p1-submarine-0', 'p1-submarine-1', 'p1-destroyer-0'],
      'p2-carrier-0',
      state,
    );

    const survivingDDs = result.units.filter(
      (u) => u.type === 'destroyer' && u.owner === 2,
    );
    const carrier = result.units.find((u) => u.id === 'p2-carrier-0');

    assert.strictEqual(survivingDDs.length, 0, 'both destroyers should be destroyed');
    assert.ok(carrier, 'carrier should survive');
    assert.strictEqual(carrier.hp, 4, '4 hits sink the two escorts; the 5th reaches the carrier');
  });

  // -----------------------------------------------------------------------
  // TEST 2 — Counterattack exception (aircraft vs submarine)
  // -----------------------------------------------------------------------
  it('submarine does not counterattack aircraft', () => {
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
  });

  // -----------------------------------------------------------------------
  // TEST 3 — Movement BFS blocks enemy tiles
  // -----------------------------------------------------------------------
  it('BFS does not traverse or include enemy-occupied tiles', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 3 }),
      ],
    });

    const p1DD = state.units.find((u) => u.id === 'p1-destroyer-0')!;
    const moves = getValidMoves(p1DD, state);

    const key = (r: number, c: number) => `${r},${c}`;
    const moveKeys = new Set(moves.map(([r, c]) => key(r, c)));

    assert.ok(!moveKeys.has(key(4, 3)), '(4,3) should NOT be in valid moves (enemy)');
    assert.ok(!moveKeys.has(key(4, 4)), '(4,4) should NOT be reachable (beyond enemy)');
    assert.ok(!moveKeys.has(key(4, 5)), '(4,5) should NOT be reachable (beyond enemy)');
  });

  // -----------------------------------------------------------------------
  // TEST 4 — Win condition
  // -----------------------------------------------------------------------
  it('destroying enemy carrier sets winner', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        // Player 1 needs a carrier alive for the winner check
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 7 }),
        // Player 2 carrier at 1 HP
        makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 4, col: 8, hp: 1, maxHp: 5 }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-carrier-0', state);

    assert.strictEqual(result.winner, 1, 'player 1 should win after destroying P2 carrier');
  });

  it('survivors win when the final zombie ship is destroyed', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      objectiveMode: 'zombie',
      zombiePlayer: 2,
      zombiePlayers: [2],
      players: { 1: { bank: 1 }, 2: { bank: 1 } },
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 8, hp: 1 }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);

    assert.strictEqual(result.winner, 1, 'the survivor side should win as soon as no zombie ships or aircraft remain');
  });

  it('zombie bank and aircraft embarked on a destroyed non-carrier do not prevent survivor victory', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      objectiveMode: 'zombie',
      zombiePlayer: 2,
      zombiePlayers: [2],
      players: { 1: { bank: 0 }, 2: { bank: 99 } },
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p2-battleship-0', type: 'battleship', owner: 2, row: 4, col: 8, hp: 1 }),
        makeUnit({
          id: 'p2-helicopter-0',
          type: 'helicopter',
          owner: 2,
          row: 4,
          col: 8,
          dockedOnCarrierId: 'p2-battleship-0',
        }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-battleship-0', state);

    assert.strictEqual(result.winner, 1);
    assert.ok(!result.units.some((unit) => unit.owner === 2), 'embarked zombie aircraft should sink with its host');
  });

  it('queues three sequential bullets per close-range attack die', () => {
    mock.method(Math, 'random', () => 0.1);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-swcc-0', type: 'swcc', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 8 }),
      ],
    });

    const result = resolveAttack(['p1-swcc-0'], 'p2-destroyer-0', state);

    assert.strictEqual(result.pendingProjectileAnimations?.length, 3);
    assert.ok(result.pendingProjectileAnimations?.every((animation) => animation.type === 'bullets'));
  });

  it('a submarine fires a torpedo close in and a Sub-Harpoon further out', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 's', type: 'submarine', owner: 1, row: 4, col: 2 }),
        makeUnit({ id: 't', type: 'destroyer', owner: 2, row: 4, col: 6 }),
      ],
    });
    const far = resolveAttack(['s'], 't', state).pendingProjectileAnimations?.[0]?.type;
    assert.strictEqual(far, 'subharpoon');
  });

  it('each unit fires its own weapon', () => {
    const fire = (attackerType: string, targetType: string, targetAir = false) => {
      const state = makeEmptyState({
        units: [
          makeUnit({ id: 'a', type: attackerType as never, owner: 1, row: 4, col: 6 }),
          makeUnit({ id: 't', type: targetType as never, owner: 2, row: 4, col: 7, ...(targetAir ? { isAircraft: true } : {}) }),
        ],
      });
      return resolveAttack(['a'], 't', state).pendingProjectileAnimations?.[0]?.type;
    };
    assert.strictEqual(fire('destroyer', 'frigate'), 'shell');
    assert.strictEqual(fire('frigate', 'destroyer'), 'autocannon');
    assert.strictEqual(fire('marine_raider', 'destroyer'), 'rocket');
    assert.strictEqual(fire('submarine', 'destroyer'), 'heavytorpedo');
    assert.strictEqual(fire('amphibious', 'destroyer'), 'ciws');
    assert.strictEqual(fire('destroyer', 'submarine'), 'mk54');
  });

  it('zombies win when no survivor ships remain', () => {
    const state = makeEmptyState({
      objectiveMode: 'zombie',
      zombiePlayer: 2,
      zombiePlayers: [2],
      players: { 1: { bank: 1 }, 2: { bank: 1 } },
      units: [
        makeUnit({ id: 'p1-marine-0', type: 'marine', owner: 1, row: 4, col: 7 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 8 }),
      ],
    });

    updateWinner(state);

    assert.strictEqual(state.winner, 2, 'the zombie side should win when no survivor ships remain');
  });

  // -----------------------------------------------------------------------
  // TEST 5 — Resource phase
  // -----------------------------------------------------------------------
  it('resource phase adds shipyard + island income', () => {
    const state = makeEmptyState({
      activePlayer: 1,
      players: { 1: { bank: 2 }, 2: { bank: 0 } },
      shipyards: [{ player: 1, row: 4, col: 0 }],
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
      ],
    });

    const result = applyResourcePhase(state, 1);

    assert.strictEqual(result.players[1].bank, 4, 'bank should be 4 (2 start + 1 shipyard + 1 island)');
  });

  it('carrier cannot move onto island tile', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][1] = 1;

    const state = makeEmptyState({
      grid,
      units: [makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 })],
    });

    const carrier = state.units[0];
    const moves = getValidMoves(carrier, state);

    assert.ok(!moves.some(([row, col]) => row === 4 && col === 1));
    assert.strictEqual(canUnitEndOnTile(carrier, 4, 1, state), false);
  });

  it('amphibious ship cannot move onto island tile', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][1] = 1;

    const state = makeEmptyState({
      grid,
      units: [makeUnit({ id: 'p1-amphibious-0', type: 'amphibious', owner: 1, row: 4, col: 0 })],
    });

    const amphib = state.units[0];
    const moves = getValidMoves(amphib, state);

    assert.ok(!moves.some(([row, col]) => row === 4 && col === 1));
    assert.strictEqual(canUnitEndOnTile(amphib, 4, 1, state), false);
  });

  it('plane can move onto island tile', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][1] = 1;

    const state = makeEmptyState({
      grid,
      units: [
        makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 0 }),
        // Aircraft must stay within support range of a friendly carrier or shipyard.
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 5, col: 0 }),
      ],
    });

    const plane = state.units[0];
    const moves = getValidMoves(plane, state);

    assert.ok(moves.some(([row, col]) => row === 4 && col === 1));
    assert.strictEqual(canUnitEndOnTile(plane, 4, 1, state), true);
  });

  it('plane can path over enemy tile but cannot end on it', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 5, col: 0 }),
        makeUnit({ id: 'p2-destroyer-0', type: 'destroyer', owner: 2, row: 4, col: 1 }),
      ],
    });

    const plane = state.units[0];
    const moves = getValidMoves(plane, state);

    assert.ok(!moves.some(([row, col]) => row === 4 && col === 1));
    assert.ok(moves.some(([row, col]) => row === 4 && col === 2));
  });

  it('diagonal movement costs 2 (double cardinal)', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 4 }),
      ],
    });

    const sub = state.units[0];
    const moves = getValidMoves(sub, state);
    const moveSet = new Set(moves.map(([r, c]) => `${r},${c}`));

    // Submarine has move=3
    // Cardinal: can reach 3 tiles away (cost 1 each)
    assert.ok(moveSet.has('4,7'), 'should reach 3 east (cost: 1+1+1=3)');
    assert.ok(moveSet.has('1,4'), 'should reach 3 north (cost: 1+1+1=3)');
    // Diagonal: can reach 1 diagonal (cost 2) + 1 cardinal (cost 1) = 3 total
    assert.ok(moveSet.has('3,3'), 'should reach 1 SW diagonal (cost: 2)');
    assert.ok(moveSet.has('3,5'), 'should reach 1 SE diagonal (cost: 2)');
    assert.ok(moveSet.has('5,3'), 'should reach 1 NW diagonal (cost: 2)');
    assert.ok(moveSet.has('5,5'), 'should reach 1 NE diagonal (cost: 2)');
    // From diagonal (3,3), can reach 1 more cardinal (e.g., 2,3)
    assert.ok(moveSet.has('2,3'), 'should reach diagonal + 1 N (cost: 2+1=3)');
    // But cannot reach 2 diagonals away (would cost 4 > 3)
    assert.ok(!moveSet.has('2,2'), 'should NOT reach 2 SW diagonals (cost: 2+2=4 > 3)');
    assert.ok(!moveSet.has('2,6'), 'should NOT reach 2 SE diagonals (cost: 2+2=4 > 3)');
  });

  it('unit with move 2 can reach diagonally but not 2 diagonals', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 4 }),
      ],
    });

    const carrier = state.units[0];
    const moves = getValidMoves(carrier, state);
    const moveSet = new Set(moves.map(([r, c]) => `${r},${c}`));

    // Carrier has move=2
    // Cardinal: can reach 2 tiles away (cost 1 each)
    assert.ok(moveSet.has('4,6'), 'should reach 2 east (cost: 1+1=2)');
    assert.ok(moveSet.has('2,4'), 'should reach 2 north (cost: 1+1=2)');
    // Diagonal: can reach 1 diagonal (cost 2)
    assert.ok(moveSet.has('3,3'), 'should reach 1 SW diagonal (cost: 2)');
    assert.ok(moveSet.has('3,5'), 'should reach 1 SE diagonal (cost: 2)');
    assert.ok(moveSet.has('5,3'), 'should reach 1 NW diagonal (cost: 2)');
    assert.ok(moveSet.has('5,5'), 'should reach 1 NE diagonal (cost: 2)');
    // But cannot reach 2 diagonals away (would cost 4 > 2)
    assert.ok(!moveSet.has('2,2'), 'should NOT reach 2 SW diagonals (cost: 2+2=4 > 2)');
    assert.ok(!moveSet.has('2,6'), 'should NOT reach 2 SE diagonals (cost: 2+2=4 > 2)');
  });

  it('convoy uses slowest movement value', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 }),
      ],
    });

    const convoy = state.units;
    const moves = getValidMoves(convoy, state);

    assert.ok(moves.some(([row, col]) => row === 4 && col === 2));
    assert.ok(!moves.some(([row, col]) => row === 4 && col === 3));
  });

  it('convoy move is rejected if destination exceeds max stack size', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 }),
        // Aircraft don't count toward the stacking limit, so fill the tile with ships.
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 1 }),
        makeUnit({ id: 'p1-frigate-0', type: 'frigate', owner: 1, row: 4, col: 1 }),
      ],
    });

    const convoy = state.units.slice(0, 2);
    const moves = getValidMoves(convoy, state);

    assert.ok(!moves.some(([row, col]) => row === 4 && col === 1));
    assert.strictEqual(canUnitEndOnTile(convoy, 4, 1, state), false);
  });

  it('single ships can pass through a full friendly tile but cannot stop there', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 1 }),
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 1 }),
        makeUnit({ id: 'p1-frigate-0', type: 'frigate', owner: 1, row: 4, col: 1 }),
      ],
    });

    const destroyer = state.units[0];
    const moves = getValidMoves(destroyer, state);

    assert.ok(!moves.some(([row, col]) => row === 4 && col === 1));
    assert.ok(moves.some(([row, col]) => row === 4 && col === 2));
    assert.strictEqual(canUnitEndOnTile(destroyer, 4, 1, state), false);
  });

  it('convoys can pass through a full friendly tile but cannot stop there', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 1 }),
        makeUnit({ id: 'p1-frigate-0', type: 'frigate', owner: 1, row: 4, col: 1 }),
      ],
    });

    const convoy = state.units.slice(0, 2);
    const moves = getValidMoves(convoy, state);

    assert.ok(!moves.some(([row, col]) => row === 4 && col === 1));
    assert.ok(moves.some(([row, col]) => row === 4 && col === 2));
    assert.strictEqual(canUnitEndOnTile(convoy, 4, 1, state), false);
  });

  it('movement off-grid is rejected', () => {
    const state = makeEmptyState({
      units: [makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 0, col: 0 })],
    });

    const destroyer = state.units[0];
    assert.strictEqual(canUnitEndOnTile(destroyer, -1, 0, state), false);
    assert.strictEqual(canUnitEndOnTile(destroyer, 0, -1, state), false);
  });

  it('a ship that already moved this turn cannot move again', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({
          id: 'p1-destroyer-0',
          type: 'destroyer',
          owner: 1,
          row: 4,
          col: 0,
          movedThisTurn: true,
        }),
      ],
    });

    const destroyer = state.units[0];
    assert.deepStrictEqual(getValidMoves(destroyer, state), []);
  });

  it('server-side move validation rejects illegal move even if attempted directly', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][1] = 1;

    const state = makeEmptyState({
      grid,
      units: [makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 })],
    });

    const result = applyMove(state.units[0], 4, 1, state);

    const carrier = result.units.find((unit) => unit.id === 'p1-carrier-0');
    assert.ok(carrier);
    assert.strictEqual(carrier.row, 4);
    assert.strictEqual(carrier.col, 0);
    assert.ok(result.log.some((entry) => entry.includes('Illegal move rejected')));
  });

  it('server-side convoy move moves all units on the tile together', () => {
    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 4, col: 0 }),
      ],
    });

    const convoy = state.units;
    const result = applyMove(convoy, 4, 2, state);
    const destroyer = result.units.find((unit) => unit.id === 'p1-destroyer-0');
    const carrier = result.units.find((unit) => unit.id === 'p1-carrier-0');

    assert.ok(destroyer);
    assert.ok(carrier);
    assert.strictEqual(destroyer.row, 4);
    assert.strictEqual(destroyer.col, 2);
    assert.strictEqual(carrier.row, 4);
    assert.strictEqual(carrier.col, 2);
    // The convoy moves at the carrier's speed; the faster destroyer keeps its leftover movement.
    assert.strictEqual(carrier.movedThisTurn, true);
    assert.strictEqual(destroyer.remainingMove, (unitRules.destroyer.move ?? 0) - 2);
  });

  it('aircraft can still move after attacking before their final move', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 4 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 3, col: 4 }),
        makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 5 }),
        makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 8, col: 8 }),
      ],
    });

    const attackedState = resolveAttack(['p1-plane-0'], 'p2-submarine-0', state);
    const planeAfterAttack = attackedState.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(planeAfterAttack);
    assert.strictEqual(planeAfterAttack.hasActed, false);
    assert.strictEqual(planeAfterAttack.aircraftActionStage, 'attacked');
    assert.strictEqual(planeAfterAttack.remainingMove, unitRules.plane.move);

    const movedState = applyMove(planeAfterAttack, 2, 4, attackedState);
    const planeAfterMove = movedState.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(planeAfterMove);
    assert.strictEqual(planeAfterMove.row, 2);
    assert.strictEqual(planeAfterMove.col, 4);
    // Aircraft keep whatever movement they have left after the post-attack hop.
    assert.strictEqual(planeAfterMove.remainingMove, (unitRules.plane.move ?? 0) - 2);
    assert.strictEqual(planeAfterMove.aircraftActionStage, 'attacked');
  });

  it('aircraft keep their remaining movement when they attack after moving first', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 5, col: 1 }),
        makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 3 }),
        makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 8, col: 8 }),
      ],
    });

    const movedState = applyMove(state.units[0], 4, 2, state);
    const planeAfterMove = movedState.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(planeAfterMove);
    assert.strictEqual(planeAfterMove.remainingMove, (unitRules.plane.move ?? 0) - 2);
    assert.strictEqual(planeAfterMove.aircraftActionStage, 'moved');

    const attackedState = resolveAttack(['p1-plane-0'], 'p2-submarine-0', movedState);
    const planeAfterAttack = attackedState.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(planeAfterAttack);
    assert.strictEqual(planeAfterAttack.hasActed, false);
    assert.strictEqual(planeAfterAttack.aircraftActionStage, 'attacked');
    assert.strictEqual(planeAfterAttack.remainingMove, (unitRules.plane.move ?? 0) - 2);
  });

  it('unit picks up island resources after moving onto island', () => {
    const grid = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    grid[4][1] = 1;

    const state = makeEmptyState({
      islands: [
        {
          row: 4,
          col: 1,
          value: 1,
          owner: null,
          hasDock: false,
          hasTower: false,
          storedResources: 3,
        },
      ],
      grid,
      units: [
        makeUnit({ id: 'p1-plane-0', type: 'plane', owner: 1, row: 4, col: 0 }),
        makeUnit({ id: 'p1-carrier-0', type: 'carrier', owner: 1, row: 5, col: 0 }),
        makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 8, col: 8 }),
      ],
    });

    const result = applyMove(state.units[0], 4, 1, state);
    const plane = result.units.find((unit) => unit.id === 'p1-plane-0');

    assert.ok(plane);
    assert.strictEqual(plane.cargo, 3);
    assert.strictEqual(result.islands[0].storedResources, 0);
  });

  it('unit delivers cargo after moving onto its shipyard', () => {
    const state = makeEmptyState({
      players: { 1: { bank: 2 }, 2: { bank: 0 } },
      // Delivery uses the game's own shipyards, not the static map file.
      shipyards: [{ player: 1, row: 4, col: 0 }],
      units: [
        makeUnit({
          id: 'p1-destroyer-0',
          type: 'destroyer',
          owner: 1,
          row: 4,
          col: 1,
          cargo: 4,
        }),
      ],
    });

    const result = applyMove(state.units[0], 4, 0, state);
    const destroyer = result.units.find((unit) => unit.id === 'p1-destroyer-0');

    assert.ok(destroyer);
    assert.strictEqual(destroyer.cargo, 0);
    assert.strictEqual(result.players[1].bank, 6);
  });

  it('destroyed unit drops cargo onto its tile', () => {
    mock.method(Math, 'random', () => 0.9);

    const state = makeEmptyState({
      units: [
        makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 7 }),
        makeUnit({
          id: 'p2-destroyer-0',
          type: 'destroyer',
          owner: 2,
          row: 4,
          col: 8,
          hp: 1,
          cargo: 5,
        }),
      ],
    });

    const result = resolveAttack(['p1-submarine-0'], 'p2-destroyer-0', state);

    assert.deepStrictEqual(result.droppedResources, [{ row: 4, col: 8, amount: 5 }]);
    assert.ok(result.log.some((entry) => entry.includes('5 resources dropped at (4, 8).')));
  });

  it('unit picks up dropped resources after entering the tile', () => {
    const state = makeEmptyState({
      droppedResources: [{ row: 4, col: 1, amount: 6 }],
      units: [makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 })],
    });

    const result = applyMove(state.units[0], 4, 1, state);
    const destroyer = result.units.find((unit) => unit.id === 'p1-destroyer-0');

    assert.ok(destroyer);
    assert.strictEqual(destroyer.cargo, 6);
    assert.deepStrictEqual(result.droppedResources, []);
  });

  // -----------------------------------------------------------------------
  // Submarine stealth — canTargetUnit
  // -----------------------------------------------------------------------

  it('canTargetUnit rejects long-range attack on submarine', () => {
    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const sub = makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 3 });

    assert.strictEqual(canTargetUnit(destroyer, sub), false, 'destroyer 3 tiles away should not see sub');
  });

  it('canTargetUnit allows adjacent attack on submarine', () => {
    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const sub = makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 1 });

    assert.strictEqual(canTargetUnit(destroyer, sub), true, 'destroyer 1 tile away should see sub');
  });

  it('canTargetUnit rejects submarine attacking another submarine beyond 1 tile', () => {
    const attacker = makeUnit({ id: 'p1-submarine-0', type: 'submarine', owner: 1, row: 4, col: 0 });
    const target = makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 3 });

    assert.strictEqual(canTargetUnit(attacker, target), false, 'sub 3 tiles away should not see enemy sub');
  });

  it('canTargetUnit blocks unit with canAttackSub false even when adjacent', () => {
    const tower = makeUnit({ id: 'p1-tower-0', type: 'tower', owner: 1, row: 4, col: 0 });
    const sub = makeUnit({ id: 'p2-submarine-0', type: 'submarine', owner: 2, row: 4, col: 1 });

    assert.strictEqual(canTargetUnit(tower, sub), false, 'tower should never target a submarine');
  });

  it('canTargetUnit allows non-submarine targets regardless of distance', () => {
    const destroyer = makeUnit({ id: 'p1-destroyer-0', type: 'destroyer', owner: 1, row: 4, col: 0 });
    const carrier = makeUnit({ id: 'p2-carrier-0', type: 'carrier', owner: 2, row: 4, col: 5 });

    assert.strictEqual(canTargetUnit(destroyer, carrier), true, 'non-sub targets have no proximity restriction');
  });
});
