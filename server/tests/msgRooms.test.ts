// Mud, Steel & Glory online rooms: create, join, start, turn order, hidden info, computer turns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachMsgRooms, handleMsg, viewFor, resetMsgRoomsForTests, type MsgSocket } from '../msgRooms';

function fakeSocket(id: string, userId: number, username: string) {
  const sent: { ev: string; data: any }[] = [];
  const handlers: Record<string, (...a: any[]) => void> = {};
  const s: MsgSocket & { sent: typeof sent; call: (ev: string, p: any) => any } = {
    id, data: {}, handshake: { auth: { token: 'T' + userId } }, sent,
    on(ev, fn) { handlers[ev] = fn; },
    emit(ev, data) { sent.push({ ev, data }); },
    call(ev, p) { let out: any; handlers['msg:' + ev](p, (r: any) => { out = r; }); return out; },
  };
  return s;
}
function setup() {
  resetMsgRoomsForTests();
  let connect: (s: MsgSocket) => void = () => {};
  const uses: ((s: MsgSocket, n: (e?: Error) => void) => void)[] = [];
  attachMsgRooms({ use: (fn) => uses.push(fn), on: (_ev, fn) => { connect = fn; } }, (token) => {
    const id = Number(token.slice(1));
    if (!id) throw new Error('bad');
    return { userId: id, username: 'user' + id };
  });
  return (s: MsgSocket) => { uses.forEach((u) => u(s, () => {})); connect(s); };
}
const lastState = (s: any) => [...s.sent].reverse().find((m: any) => m.ev === 'msg:state')?.data;

test('create, join, start, and only the right seat may act', () => {
  const join = setup();
  const a = fakeSocket('a', 1, 'ann'), b = fakeSocket('b', 2, 'bob');
  join(a); join(b);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'human' }] });
  assert.match(code, /^[A-Z]{4}$/);
  assert.equal(a.call('start', { code }).error, 'Waiting for every seat to be filled.');
  assert.ok(b.call('join', { code }).ok);
  assert.equal(b.call('start', { code }).error, 'Only the host can start.');
  assert.ok(a.call('start', { code }).ok);
  const st = lastState(b);
  assert.equal(st.you, 1);
  assert.equal(st.game.phase, 'setup');
  // seat 1 picks first (reverse order)
  assert.equal(a.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).error, "It's not your turn.");
  assert.ok(b.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).ok);
  assert.ok(a.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).ok);
  assert.equal(lastState(a).game.phase, 'play');
});

test('views hide the dice seed, unrevealed obstacles and other drivers’ peeks', () => {
  const g: any = { seed: 1, rng: 2, deck: ['a', 'b'], obstacles: { IA: { terrain: 'N', target: 30, revealed: false }, NE: { terrain: 'M', target: 12, revealed: true } }, players: [{ peeked: { IA: {} } }, { peeked: { WA: {} } }] };
  const v = viewFor(g, 0);
  assert.equal(v.seed, undefined); assert.equal(v.rng, undefined);
  assert.deepEqual(v.deck, { length: 2 });
  assert.deepEqual(v.obstacles.IA, { revealed: false });
  assert.equal(v.obstacles.NE.target, 12);
  assert.ok(v.players[0].peeked.IA); assert.deepEqual(v.players[1].peeked, {});
});

test('computer seats play on their own', async () => {
  const join = setup();
  const a = fakeSocket('a', 1, 'ann');
  join(a);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'boss' }] });
  assert.ok(a.call('start', { code }).ok);
  // the computer (seat 1) picks its start first
  await new Promise((r) => setTimeout(r, 900));
  const st = lastState(a);
  assert.ok(st.game.players[1].at, 'computer chose a start');
  resetMsgRoomsForTests();
});

test('requests without a sign-in are refused', () => {
  setup();
  const s = fakeSocket('x', 0, '');
  assert.equal(handleMsg(s, 'create', {}).error, 'Sign in to play online.');
});

test('finished games credit the profile once', () => {
  const join = setup();
  const a = fakeSocket('a', 1, 'ann');
  join(a);
  assert.ok(a.call('record', { id: 'g1', won: true, points: 31, badges: ['t1', 't34', 'bogus'] }).ok);
  a.call('record', { id: 'g1', won: true, points: 31, badges: ['t1'] });
  const p = a.call('profile', {}).profile;
  assert.equal(p.games, 1); assert.equal(p.wins, 1); assert.equal(p.points, 31);
  assert.deepEqual(p.badges, ['t1', 't34']);
});
