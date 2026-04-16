import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyResourcePhase,
  resolveSupplyChain,
} from '../gameEngine';
import type { GameState } from '../../shared/types';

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

describe('Phase 3 — Supply Chain BFS', () => {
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
});
