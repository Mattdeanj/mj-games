import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGameSetupSettings, normalizeCpuLevels, createInitialGameState, getRematchSettings } from '../roomManager';

describe('computer skill levels per seat', () => {
  it('keeps whole levels 1 to 5 and drops everything else', () => {
    assert.deepEqual(normalizeCpuLevels({ 1: 2.5, 2: 5, 3: 9, 4: 'x', 7: 3 }), { 2: 5 });
    assert.deepEqual(normalizeCpuLevels({ 2: '4', 3: 1, 4: 0 }), { 2: 4, 3: 1 });
    assert.deepEqual(normalizeCpuLevels(null), {});
    assert.deepEqual(normalizeCpuLevels('5'), {});
  });

  it('room settings carry a level for each computer seat', () => {
    const settings = normalizeGameSetupSettings({
      localPlayerCount: 4,
      seatModes: { 1: 'host', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
      cpuDifficulty: 'hard',
      cpuLevels: { 2: 1, 3: 4, 4: 5 },
    });
    assert.deepEqual(settings.cpuLevels, { 2: 1, 3: 4, 4: 5 });
    assert.equal(settings.cpuDifficulty, 'hard');
  });

  it('the game state and a rematch keep the levels', () => {
    const state = createInitialGameState({
      boardLayoutMode: 'open_ocean',
      localPlayerCount: 3,
      seatModes: { 1: 'host', 2: 'cpu', 3: 'cpu' },
      cpuLevels: { 2: 3, 3: 5 },
    });
    assert.deepEqual(state.cpuLevels, { 2: 3, 3: 5 });
    assert.deepEqual(getRematchSettings(state).cpuLevels, { 2: 3, 3: 5 });
  });

  it('a room made before levels existed has none, so the game-wide difficulty decides', () => {
    const state = createInitialGameState({ seatModes: { 1: 'host', 2: 'cpu' }, cpuDifficulty: 'easy' });
    assert.deepEqual(state.cpuLevels, {});
    assert.equal(state.cpuDifficulty, 'easy');
  });
});
