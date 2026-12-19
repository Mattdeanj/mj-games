import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getNextPlayerInRotation, updateWinner } from '../gameEngine';

// Wolfpack (campaign chapter 2) gives the player submarines and a destroyer, no carrier. A carrier game used to
// count that fleet out on its first action, so the computer won before a shot was fired.
const state = (units: Array<{ owner: number; type: string; hp?: number }>, carrierless?: number[]): any => ({
  objectiveMode: 'carrier_elimination', players: { 1: { bank: 0 }, 2: { bank: 0 } }, teams: {},
  units: units.map((u, i) => ({ id: `u${i}`, row: 0, col: i, hp: 2, ...u })),
  ...(carrierless ? { carrierlessPlayers: carrierless } : {}),
});

describe('missions with a carrierless fleet (Wolfpack)', () => {
  it('a carrierless mission fleet stays in while a ship is afloat', () => {
    const s = state([{ owner: 1, type: 'submarine' }, { owner: 2, type: 'carrier' }], [1]);
    updateWinner(s);
    assert.equal(s.winner ?? null, null);
    assert.equal(getNextPlayerInRotation(s, 2, [1, 2]), 1);
  });

  it('wins when the enemy carrier sinks, loses when its last ship does', () => {
    const won = state([{ owner: 1, type: 'submarine' }, { owner: 2, type: 'destroyer' }], [1]);
    updateWinner(won);
    assert.equal(won.winner, 1);
    const lost = state([{ owner: 1, type: 'dock' }, { owner: 2, type: 'carrier' }], [1]);
    updateWinner(lost);
    assert.equal(lost.winner, 2);
  });

  it('other games are unchanged: no carrier, no place in a carrier game', () => {
    const s = state([{ owner: 1, type: 'submarine' }, { owner: 2, type: 'carrier' }]);
    updateWinner(s);
    assert.equal(s.winner, 2);
  });
});
