import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { attachRoomManager, getRoomRecordForTests } from '../roomManager';

type Handler = (...args: any[]) => void;

/**
 * Computer seats in an online room are played in one connected player's browser (the
 * "driver"). This drives the room handlers with stand-in sockets and checks who may act
 * for a computer seat as devices hide, drop and rejoin: exactly one driver at a time, only
 * the driver (or the host's account) may act for the computer, a person can never act for
 * a seat that isn't theirs, and a stale disconnect never takes a seat from a rejoined player.
 */
function createFakeIo() {
  let onConnection: Handler = () => {};
  const sockets = new Map<string, any>();
  const roomMembers = new Map<string, Set<string>>();
  const io: any = {
    on: (event: string, handler: Handler) => { if (event === 'connection') onConnection = handler; },
    to: (target: string) => ({
      emit: (event: string, payload: any) => {
        if (sockets.has(target)) {
          sockets.get(target).record(event, payload);
          return;
        }
        roomMembers.set(target, roomMembers.get(target) ?? new Set());
        roomMembers.get(target)!.forEach((id) => sockets.get(id)?.record(event, payload));
      },
    }),
    sockets: { sockets },
  };
  const connect = (id: string, userId: number, username: string) => {
    const handlers = new Map<string, Handler>();
    const emitted: Array<[string, any]> = [];
    let driving: number[] | null = null;
    const record = (event: string, payload: any) => {
      emitted.push([event, payload]);
      if (event === 'cpu_driver') driving = payload.cpuPlayerNumbers;
    };
    const socket: any = {
      id, userId, username, data: {}, handshake: { auth: {} }, record,
      on: (event: string, handler: Handler) => handlers.set(event, handler),
      emit: record,
      join: (roomId: string) => { roomMembers.set(roomId, roomMembers.get(roomId) ?? new Set()); roomMembers.get(roomId)!.add(id); },
      leave: (roomId: string) => { roomMembers.get(roomId)?.delete(id); },
      io,
    };
    sockets.set(id, socket);
    onConnection(socket);
    const send = (event: string, payload?: any) => handlers.get(event)?.(payload);
    const errors = () => emitted.filter(([e]) => e === 'game_error').map(([, p]) => p.message);
    /** The computer seats this socket was last told to run (the client keeps the latest). */
    const lastDriver = (): number[] | null => driving;
    const clear = () => { emitted.length = 0; };
    const disconnect = () => { handlers.get('disconnect')?.(); sockets.delete(id); };
    return { socket, send, emitted, errors, lastDriver, clear, disconnect };
  };
  return { io, connect, roomMembers };
}

describe('computer seats online: the driver as devices hide, drop and rejoin', () => {
  const { io, connect, roomMembers } = createFakeIo();
  attachRoomManager(io);
  const host = connect('host-1', 9101, 'host');
  host.send('join_room', {
    roomId: '',
    settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', randomizeTerrain: false, cpuDifficulty: 'easy', localPlayerCount: 3, seatModes: { 1: 'host', 2: 'online', 3: 'cpu' } },
  });
  const roomId = Array.from(roomMembers.keys())[0] ?? '';
  const room = (): any => getRoomRecordForTests(roomId)!;
  let guest = connect('guest-1', 9102, 'guest');
  guest.send('join_room', { roomId });
  const stranger = connect('stranger-1', 9103, 'stranger');

  /** Hands the turn to the computer seat (3) in its action phase. */
  const cpuTurn = () => {
    room().state.activePlayer = 3;
    room().state.phase = 'action';
    room().state.winner = null;
  };
  const drivers = () => [host, guest].filter((client) => (client.lastDriver() ?? []).includes(3)).map((client) => client.socket.id);

  it('opens a three-seat room with one computer seat and the host driving it', () => {
    assert.ok(room(), `room exists (errors: ${host.errors().join('; ')})`);
    assert.deepEqual(guest.errors(), []);
    assert.equal(room().sockets[1], 'host-1');
    assert.equal(room().sockets[2], 'guest-1');
    assert.deepEqual(drivers(), ['host-1']);
    assert.deepEqual(guest.lastDriver(), []);
  });

  it('refuses computer moves from a guest that is not driving, and from a stranger', () => {
    cpuTurn();
    guest.clear();
    guest.send('end_phase');
    assert.ok(guest.errors().some((message) => /not an active player/i.test(message)), guest.errors().join('; '));
    assert.equal(room().state.activePlayer, 3);
    assert.equal(room().state.phase, 'action');
    stranger.send('end_phase');
    assert.ok(stranger.errors().length > 0, 'a socket outside the room is refused');
    assert.equal(room().state.phase, 'action');
  });

  it('hands the computer to the guest when the host hides its tab, and back only when needed', () => {
    host.send('client_visibility', { visible: false });
    assert.deepEqual(drivers(), ['guest-1']);
    assert.deepEqual(host.lastDriver(), []);
    guest.clear();
    guest.send('end_phase');
    assert.deepEqual(guest.errors(), [], 'the driving guest may end the computer\'s phase');
    assert.equal(room().state.activePlayer, 3);
    assert.equal(room().state.phase, 'build');
    // Driving the computer never lets the guest act for the host's own seat.
    room().state.activePlayer = 1;
    room().state.phase = 'action';
    guest.clear();
    guest.send('end_phase');
    assert.ok(guest.errors().some((message) => /not an active player/i.test(message)), guest.errors().join('; '));
    assert.equal(room().state.phase, 'action');
    room().state.activePlayer = 3;
    room().state.phase = 'build';
    // The host coming back doesn't take the computer away mid-turn (no flapping).
    host.send('client_visibility', { visible: true });
    assert.deepEqual(drivers(), ['guest-1']);
  });

  it('moves the computer to the host when the driving guest drops, and the seat stays the guest\'s', () => {
    guest.disconnect();
    assert.equal(room().sockets[2], undefined);
    assert.deepEqual(drivers().filter((id) => id === 'host-1'), ['host-1']);
    assert.deepEqual(host.lastDriver(), [3]);
    cpuTurn();
    host.clear();
    host.send('end_phase');
    assert.deepEqual(host.errors(), []);
    assert.equal(room().state.phase, 'build');
  });

  it('gives a rejoining guest its seat back, the board, and no computer seat', () => {
    const rejoined = connect('guest-2', 9102, 'guest');
    rejoined.send('join_room', { roomId });
    assert.deepEqual(rejoined.errors(), []);
    assert.equal(room().sockets[2], 'guest-2');
    assert.ok(rejoined.emitted.some(([event]) => event === 'game_state'), 'the rejoined guest gets the board');
    const ready = rejoined.emitted.find(([event]) => event === 'room_ready')?.[1];
    assert.deepEqual(ready?.playerNumbers, [2]);
    assert.deepEqual(rejoined.lastDriver(), []);
    assert.deepEqual(host.lastDriver(), [3]);
    guest = rejoined;
  });

  it('ignores a stale disconnect from the guest\'s old connection', () => {
    // A phone that reconnects often opens the new socket before the server notices the old one is gone.
    const third = connect('guest-3', 9102, 'guest');
    third.send('join_room', { roomId });
    assert.equal(room().sockets[2], 'guest-3');
    host.clear();
    guest.disconnect(); // guest-2, now stale
    assert.equal(room().sockets[2], 'guest-3', 'the stale disconnect leaves the seat with the live connection');
    assert.ok(!host.emitted.some(([event]) => event === 'player_left'), 'nobody is told the guest left');
    guest = third;
    room().state.activePlayer = 2;
    room().state.phase = 'action';
    guest.clear();
    guest.send('end_phase');
    assert.deepEqual(guest.errors(), []);
  });

  it('keeps exactly one driver through a run of random hides, drops and rejoins', () => {
    let seed = 7;
    const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let hostClient = host;
    let guestClient = guest;
    let hostUp = true;
    let guestUp = true;
    let socketNumber = 10;
    for (let step = 0; step < 400; step += 1) {
      const pick = random();
      const target = random() < 0.5 ? 'host' : 'guest';
      const client = target === 'host' ? hostClient : guestClient;
      const up = target === 'host' ? hostUp : guestUp;
      if (pick < 0.35 && up) {
        client.send('client_visibility', { visible: random() < 0.5 });
      } else if (pick < 0.55 && up) {
        client.disconnect();
        if (target === 'host') hostUp = false; else guestUp = false;
      } else if (!up) {
        socketNumber += 1;
        const fresh = connect(`${target}-${socketNumber}`, target === 'host' ? 9101 : 9102, target);
        fresh.send('join_room', { roomId });
        assert.deepEqual(fresh.errors(), [], `step ${step}: ${target} rejoins`);
        if (target === 'host') { hostClient = fresh; hostUp = true; } else { guestClient = fresh; guestUp = true; }
      } else {
        // A computer action from whoever is connected: allowed only for the driver or the host's account.
        cpuTurn();
        const isDriver = (client.lastDriver() ?? []).includes(3);
        client.clear();
        client.send('end_phase');
        const refused = client.errors().length > 0;
        assert.equal(refused, !(isDriver || target === 'host'), `step ${step}: ${target} (driver ${isDriver}) acting for the computer`);
      }
      const live = [hostUp ? hostClient : null, guestUp ? guestClient : null].filter(Boolean) as Array<typeof host>;
      const driving = live.filter((entry) => (entry.lastDriver() ?? []).includes(3));
      assert.equal(driving.length, live.length > 0 ? 1 : 0, `step ${step}: one driver among ${live.length} connected`);
      if (hostUp) assert.equal(room().sockets[1], hostClient.socket.id, `step ${step}: host seat`);
      if (guestUp) assert.equal(room().sockets[2], guestClient.socket.id, `step ${step}: guest seat`);
    }
  });
});
