import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../roomManager';

// Rules audit 2026-12-19 (the Strait map and island density): about 1 dense random or Arctic board in 2,000
// ringed a fleet's yard with islands, so its ships and builds could never sail out. Both engines now deal the
// islands again until every yard can reach every other by sea.
function seeded(start: number): () => number {
  let s = start;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function yardsConnected(state: ReturnType<typeof createInitialGameState>): boolean {
  const n = state.grid.length;
  const yards = state.shipyards ?? [];
  const seen = new Set([`${yards[0].row},${yards[0].col}`]);
  const queue: Array<[number, number]> = [[yards[0].row, yards[0].col]];
  while (queue.length) {
    const [r, c] = queue.shift() as [number, number];
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      const R = r + dr; const C = c + dc; const k = `${R},${C}`;
      if (R < 0 || C < 0 || R >= n || C >= n || seen.has(k) || state.grid[R][C] === 1) continue;
      seen.add(k); queue.push([R, C]);
    }
  }
  return yards.every((y) => seen.has(`${y.row},${y.col}`));
}

describe('dense island boards never wall a fleet in', () => {
  for (const boardLayoutMode of ['random', 'arctic'] as const) {
    it(`${boardLayoutMode}: every yard reaches every other by sea`, () => {
      const realRandom = Math.random;
      try {
        for (let i = 0; i < 2500; i += 1) {
          Math.random = seeded(i * 31 + 7);
          const state = createInitialGameState({ boardLayoutMode, islandDensity: 'dense', localPlayerCount: (2 + (i % 3)) as 2 | 3 | 4, objectiveMode: 'carrier_elimination' });
          assert.ok(yardsConnected(state), `seed ${i}: a yard is walled in`);
          assert.equal(state.islands.length, 29);
        }
      } finally {
        Math.random = realRandom;
      }
    });
  }
});
