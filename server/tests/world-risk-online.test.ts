import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { attachRoomManager, getRoomRecordForTests } from '../roomManager';
import { worldMapRules as typedWorldMapRules } from '../gameEngine';

const worldMapRules: any = typedWorldMapRules;

type Handler = (...args: any[]) => void;

/** A stand-in socket.io server: enough of it to drive the room handlers in-process. */
function createFakeIo() {
  let onConnection: Handler = () => {};
  const sockets = new Map<string, any>();
  const io: any = {
    on: (event: string, handler: Handler) => { if (event === 'connection') onConnection = handler; },
    rooms: new Set<string>(),
    to: (target: string) => ({ emit: () => { if (!sockets.has(target)) io.rooms.add(target); } }),
    sockets: { sockets },
  };
  const connect = (id: string, userId: number, username: string) => {
    const handlers = new Map<string, Handler>();
    const emitted: Array<[string, any]> = [];
    const socket: any = {
      id, userId, username, data: {}, handshake: { auth: {} },
      on: (event: string, handler: Handler) => handlers.set(event, handler),
      emit: (event: string, payload: any) => emitted.push([event, payload]),
      join: () => {}, leave: () => {},
      io,
    };
    sockets.set(id, socket);
    onConnection(socket);
    const send = (event: string, payload?: any) => handlers.get(event)?.(payload);
    return { socket, send, emitted, errors: () => emitted.filter(([e]) => e === 'game_error').map(([, p]) => p.message) };
  };
  return { io, connect };
}

// World map troop battles are army against army (Risk). Offline, any troop of the army can lead
// and the tapped defender only marks the territory; online used to run the per-unit gun checks
// too, so a battle was refused when its lead had already shot at a ship this turn, or when the
// tapped defender was a SEAL more than a square away (stealth). Both engines now agree
// (tests/e2e/world-parity.mjs).
describe('online Risk battles follow the army rules', () => {
  const { io, connect } = createFakeIo();
  attachRoomManager(io);
  const client = connect('s1', 9101, 'risk-tester');
  client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'world_map', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'cpu' } } });
  const roomId = String(Array.from(io.rooms)[0] || '');
  const room = (): any => getRoomRecordForTests(roomId)!;

  const setUp = (lead: any, defender: any) => {
    const state: any = room().state;
    state.activePlayer = 1;
    state.phase = 'action';
    state.winner = null;
    state.units = state.units.filter((unit: any) => !worldMapRules.isFootTroop(unit));
    const alaska = state.islands.find((entry: any) => entry.territoryId === 'alaska');
    const northwest = state.islands.find((entry: any) => entry.territoryId === 'northwest');
    alaska.owner = 1;
    northwest.owner = 2;
    const from = alaska.cells[0];
    // The defender's square: the Northwest cell farthest from the army.
    const to = northwest.cells.slice().sort((a: any, b: any) =>
      (Math.abs(b.row - from.row) + Math.abs(b.col - from.col)) - (Math.abs(a.row - from.row) + Math.abs(a.col - from.col)))[0];
    const troop = (id: string, type: string, owner: number, cell: any, extra: any = {}) => ({
      id, type, owner, row: cell.row, col: cell.col, hp: 1, maxHp: 1, hasActed: false, movedThisTurn: false, attackedThisTurn: false, ...extra,
    });
    state.units.push(troop('lead', 'marine', 1, from, lead), troop('a1', 'marine', 1, from), troop('a2', 'marine', 1, from), troop('a3', 'marine', 1, from));
    state.units.push(troop('def', defender.type, 2, to));
    return Math.abs(to.row - from.row) + Math.abs(to.col - from.col);
  };

  it('a troop that already fired this turn can still lead its army', () => {
    setUp({ attackedThisTurn: true }, { type: 'marine' });
    const before = room().state.lastRiskBattle?.seq ?? 0;
    client.emitted.length = 0;
    client.send('attack', { attackerIds: ['lead'], targetId: 'def', attackMode: 'risk_blitz' });
    assert.deepEqual(client.errors(), []);
    assert.equal(room().state.lastRiskBattle?.seq, before + 1);
  });

  it('a SEAL across the border can be attacked as part of its army', () => {
    const distance = setUp({}, { type: 'seal' });
    assert.ok(distance > 1, 'the SEAL stands more than a square away');
    const before = room().state.lastRiskBattle?.seq ?? 0;
    client.emitted.length = 0;
    client.send('attack', { attackerIds: ['lead'], targetId: 'def', attackMode: 'risk_round' });
    assert.deepEqual(client.errors(), []);
    assert.equal(room().state.lastRiskBattle?.seq, before + 1);
  });

  it('a lone troop still cannot attack across a border (one stays home)', () => {
    setUp({}, { type: 'marine' });
    room().state.units = room().state.units.filter((unit: any) => !['a1', 'a2', 'a3'].includes(unit.id));
    client.emitted.length = 0;
    client.send('attack', { attackerIds: ['lead'], targetId: 'def', attackMode: 'risk_blitz' });
    assert.equal(client.errors().length, 1);
    assert.ok(room().state.units.some((unit: any) => unit.id === 'def'));
  });
});
