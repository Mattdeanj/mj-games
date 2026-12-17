import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { updateWinner } from '../gameEngine';
import type { GameState } from '../../shared/types';

// Rules audit 2026-12-17 (who has won, online vs offline; tests/e2e/winner-parity.mjs):
// - Carrier elimination in a team game: offline the last team with a carrier wins. The server
//   wanted a single fleet left, so an online team game never ended while two allies kept carriers.
// - Points modes (king of the hill, pirate killer, engineer flags): offline, when several fleets are
//   over the target the highest score wins (a tie at the top only for allies). The server named
//   no winner as soon as two fleets were over the line, so that game could never end.
function makeState(extra: Record<string, unknown>): GameState {
  return {
    turn: 5, activePlayer: 1, phase: 'action', winner: null, log: [], islands: [], shipyards: [],
    players: { 1: { bank: 0 }, 2: { bank: 0 }, 3: { bank: 0 } },
    units: [],
    ...extra,
  } as unknown as GameState;
}
const carrier = (id: string, owner: number) => ({ id, type: 'carrier', owner, row: owner, col: owner, hp: 6, maxHp: 6 });

describe('who has won, online as offline', () => {
  it('ends a team game when only one team still has carriers', () => {
    const state = makeState({ objectiveMode: 'carrier_elimination', teams: { 1: 'A', 3: 'A', 2: 'B' }, units: [carrier('c1', 1), carrier('c3', 3)] });
    updateWinner(state);
    assert.equal(state.winner, 1);
  });

  it('keeps a team game going while both teams have a carrier', () => {
    const state = makeState({ objectiveMode: 'carrier_elimination', teams: { 1: 'A', 3: 'A', 2: 'B' }, units: [carrier('c1', 1), carrier('c2', 2)] });
    updateWinner(state);
    assert.equal(state.winner, null);
  });

  it('gives king of the hill to the higher score when two fleets pass the target together', () => {
    const state = makeState({ objectiveMode: 'king_of_hill', hill: { pointsToWin: 5 }, hillPoints: { 1: 5, 2: 6, 3: 0 } });
    updateWinner(state);
    assert.equal(state.winner, 2);
  });

  it('a tie at the top wins only for allies', () => {
    const enemies = makeState({ objectiveMode: 'pirate_killer', piratePoints: { 1: 10, 2: 10, 3: 0 } });
    updateWinner(enemies);
    assert.equal(enemies.winner, null);
    const allies = makeState({ objectiveMode: 'smear_engineer', teams: { 1: 'A', 2: 'A', 3: 'B' }, flagPoints: { 1: 5, 2: 5, 3: 1 } });
    updateWinner(allies);
    assert.equal(allies.winner, 1);
  });
});
