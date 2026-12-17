import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { attachRoomManager, getRoomRecordForTests } from '../roomManager';

type Handler = (...args: any[]) => void;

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
      join: () => {}, leave: () => {}, io,
    };
    sockets.set(id, socket);
    onConnection(socket);
    const send = (event: string, payload?: any) => handlers.get(event)?.(payload);
    return { send, emitted, errors: () => emitted.filter(([e]) => e === 'game_error').map(([, p]) => p.message) };
  };
  return { io, connect };
}

// The build menu offers units only; the online room refused pirates, icebergs and mines but
// would build a tower, a dock or a flag bridge as a unit if asked. tests/e2e/shipyard-parity.mjs
// checks the rest of the build rules against the offline engine.
describe('online builds follow the build menu', () => {
  const { io, connect } = createFakeIo();
  attachRoomManager(io);
  const client = connect('b1', 9201, 'build-tester');
  client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'cpu' } } });
  const roomId = String(Array.from(io.rooms)[0] || '');
  const room = (): any => getRoomRecordForTests(roomId)!;

  it('refuses structures and the flag bridge as units', () => {
    const state = room().state;
    state.activePlayer = 1;
    state.phase = 'build';
    state.winner = null;
    state.players[1].bank = 99;
    const yard = state.shipyards.find((entry: any) => entry.player === 1);
    for (const unitType of ['tower', 'dock', 'flag_bridge']) {
      const before = room().state.units.length;
      client.emitted.length = 0;
      client.send('build_unit', { unitType, atRow: yard.row, atCol: yard.col });
      assert.deepEqual(client.errors(), ['Unable to build that unit.'], unitType);
      assert.equal(room().state.units.length, before);
    }
    client.emitted.length = 0;
    client.send('build_unit', { unitType: 'plane', atRow: yard.row, atCol: yard.col });
    assert.deepEqual(client.errors(), []);
  });
});
