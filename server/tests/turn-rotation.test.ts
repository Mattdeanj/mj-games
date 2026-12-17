import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getNextPlayerInRotation } from '../gameEngine';

const state = (objectiveMode: string, units: Array<{ owner: number; type: string }>): any => ({ objectiveMode, units });

describe('end of turn: who plays next (as the client engine)', () => {
  it('skips a fleet whose carrier is gone in a carrier game', () => {
    const s = state('carrier_elimination', [
      { owner: 1, type: 'carrier' }, { owner: 2, type: 'destroyer' }, { owner: 3, type: 'carrier' },
    ]);
    assert.equal(getNextPlayerInRotation(s, 1, [1, 2, 3]), 3);
    assert.equal(getNextPlayerInRotation(s, 3, [1, 2, 3]), 1);
  });

  it('keeps a fleet with any ship in other games', () => {
    const s = state('domination', [{ owner: 1, type: 'carrier' }, { owner: 2, type: 'destroyer' }, { owner: 3, type: 'carrier' }]);
    assert.equal(getNextPlayerInRotation(s, 1, [1, 2, 3]), 2);
  });

  it('keeps gauntlet enemies in when a wave is about to arrive', () => {
    const s: any = state('gauntlet', [{ owner: 1, type: 'carrier' }]);
    s.gauntletEnemyPlayers = [2];
    assert.equal(getNextPlayerInRotation(s, 1, [1, 2], 5), 2);
    assert.equal(getNextPlayerInRotation(s, 1, [1, 2], null), 1);
  });
});
