// Owner, 2026-12-22: Marines that land on an island nobody holds take it (no harbor); its holder
// can build there in the build phase only while Marines are still on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { navalExtras } from '../gameEngine';

const island = (extra: Record<string, unknown> = {}) => ({ row: 4, col: 4, value: 2, owner: null, hasDock: false, hasTower: false, storedResources: 3, ...extra });
const marine = (extra: Record<string, unknown> = {}) => ({ id: 'm1', type: 'marine', owner: 1, hp: 1, row: 4, col: 4, ...extra });
const board = (islands: unknown[], units: unknown[]) => ({ phase: 'action', islands, units, players: { 1: { bank: 5 }, 2: { bank: 5 } }, log: [] }) as any;

test('a Marine landing takes an island nobody holds, with its stores but no harbor', () => {
  const state = board([island()], [marine()]);
  const taken = navalExtras.applyMarineLandings(state, state.units, false);
  assert.equal(taken.length, 1);
  assert.equal(state.islands[0].owner, 1);
  assert.equal(state.islands[0].hasDock, false);
  assert.equal(state.islands[0].heldByMarines, 1);
  assert.equal(state.players[1].bank, 8);
  assert.match(state.log[0], /Marines took/);
});

test('a landing does not take held, frozen, rocky, Harbor Town or tower islands, nor world-map land', () => {
  for (const extra of [{ owner: 2 }, { owner: 1 }, { isFrozen: true }, { isRocky: true }, { isHarborTown: true }, { hasTower: true }]) {
    const state = board([island(extra)], [marine()]);
    assert.equal(navalExtras.applyMarineLandings(state, state.units, false).length, 0, JSON.stringify(extra));
    assert.equal(state.islands[0].owner, (extra as any).owner ?? null);
  }
  const world = board([island()], [marine()]);
  assert.equal(navalExtras.applyMarineLandings(world, world.units, true).length, 0);
  const aboard = board([island()], [marine({ transportedByUnitId: 'ship' })]);
  assert.equal(navalExtras.applyMarineLandings(aboard, aboard.units, false).length, 0);
  const ship = board([island()], [marine({ type: 'destroyer' })]);
  assert.equal(navalExtras.applyMarineLandings(ship, ship.units, false).length, 0);
});

test('building on a Marine-held island needs Marines still ashore; other islands are as before', () => {
  const state = board([island()], [marine()]);
  navalExtras.applyMarineLandings(state, state.units, false);
  assert.equal(navalExtras.islandNeedsMarinesToBuild(state, state.islands[0], 1), false, 'Marines are on it');
  state.units[0].row = 0;
  assert.equal(navalExtras.islandNeedsMarinesToBuild(state, state.islands[0], 1), true, 'Marines left');
  state.islands[0].hasDock = true;
  assert.equal(navalExtras.islandNeedsMarinesToBuild(state, state.islands[0], 1), false, 'it has a harbor');
  const plain = board([island({ owner: 1 })], []);
  assert.equal(navalExtras.islandNeedsMarinesToBuild(plain, plain.islands[0], 1), false, 'an island held another way');
  const retaken = board([island({ owner: 2, heldByMarines: 1 })], []);
  assert.equal(navalExtras.islandNeedsMarinesToBuild(retaken, retaken.islands[0], 2), false, 'taken over by someone else');
});
