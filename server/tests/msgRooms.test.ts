// Mud, Steel & Glory online rooms: create, join, start, turn order, hidden info, computer turns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachMsgRooms, handleMsg, viewFor, resetMsgRoomsForTests, setFirstSeatForTests, type MsgSocket, type MsgPush } from '../msgRooms';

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
function setup(notify?: (userId: number, m: MsgPush) => void, first: number | null = 0) {
  resetMsgRoomsForTests();
  setFirstSeatForTests(first); // these tests script seat 0 as the first mover unless they ask for the draw
  let connect: (s: MsgSocket) => void = () => {};
  const uses: ((s: MsgSocket, n: (e?: Error) => void) => void)[] = [];
  attachMsgRooms({ use: (fn) => uses.push(fn), on: (_ev, fn) => { connect = fn; } }, (token) => {
    const id = Number(token.slice(1));
    if (!id) throw new Error('bad');
    return { userId: id, username: 'user' + id };
  }, undefined, notify);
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

test('turn reminders go to the next human only when their page is away', () => {
  const pushes: { userId: number; m: MsgPush }[] = [];
  const join = setup((userId, m) => pushes.push({ userId, m }));
  const a = fakeSocket('a', 1, 'ann'), b = fakeSocket('b', 2, 'bob');
  join(a); join(b);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'human' }] });
  b.call('join', { code });
  b.call('visible', { visible: false }); // bob's app went to the background
  assert.ok(a.call('start', { code }).ok); // bob (seat 1) picks a start first
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].userId, 2);
  assert.match(pushes[0].m.url, new RegExp('mud-steel-glory/\\?room=' + code + '$'));
  b.call('visible', { visible: true });
  assert.ok(b.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).ok);
  assert.equal(pushes.length, 1, 'ann is looking at the room: no push');
  assert.ok(a.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).ok);
  const g = lastState(a).game;
  const next = g.turn === 0 ? a : b, other = g.turn === 0 ? b : a;
  assert.ok(next.call('act', { code, action: { type: 'shift', to: '4H' } }).ok);
  other.call('leave', {}); // the other driver went back to the home screen
  assert.ok(next.call('act', { code, action: { type: 'endTurn' } }).ok);
  assert.equal(pushes.length, 2);
  assert.equal(pushes[1].userId, g.turn === 0 ? 2 : 1);
  resetMsgRoomsForTests();
});

test('quick reactions reach the room, one a second', () => {
  const join = setup();
  const a = fakeSocket('a', 1, 'ann'), b = fakeSocket('b', 2, 'bob');
  join(a); join(b);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'human' }] });
  b.call('join', { code });
  assert.equal(b.call('react', { code, emote: 1 }).error, 'No game in progress.');
  a.call('start', { code });
  assert.ok(b.call('react', { code, emote: 3 }).ok);
  assert.deepEqual(a.sent.filter((m) => m.ev === 'msg:react').map((m) => m.data), [{ seat: 1, emote: 3 }]);
  assert.equal(b.call('react', { code, emote: 2 }).error, 'Easy on the horn.');
  assert.equal(a.call('react', { code, emote: 9 }).error, 'Unknown reaction.');
});

test('a driver told a lobby is full gets none of its lobby or game afterwards', () => {
  const join = setup();
  const a = fakeSocket('a', 1, 'ann'), b = fakeSocket('b', 2, 'bob'), c = fakeSocket('c', 3, 'cat');
  join(a); join(b); join(c);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'human' }] });
  assert.ok(b.call('join', { code }).ok);
  c.sent.length = 0;
  assert.equal(c.call('join', { code }).error, 'That room is full.');
  assert.ok(b.call('rig', { code, rig: 'jeep' }).ok); // a lobby change after the refusal
  assert.ok(a.call('start', { code }).ok);
  assert.equal(lastState(c), undefined, 'the refused driver was sent the room');
  // once it has started anyone may still watch it
  assert.ok(c.call('join', { code }).watching);
  assert.equal(lastState(c).you, -1);
  assert.equal(a.call('rig', { code: 'ZZZZ', rig: 'jeep' }).error, 'No room with that code.');
  resetMsgRoomsForTests();
});

test('a room asked for with odd seats (null, a word) opens human seats instead of failing', () => {
  const join = setup();
  const a = fakeSocket('a', 1, 'ann');
  join(a);
  const res = a.call('create', { seats: [null, 'boss', { kind: 'boss', name: 'Rex' }] });
  assert.ok(res.ok, JSON.stringify(res));
  const st = lastState(a);
  assert.deepEqual(st.room.seats.map((s: any) => s.kind), ['human', 'human', 'boss']);
  assert.equal(st.room.seats[2].name, 'Rex');
});

test('the quick game draws its first mover at random, and the last to move picks a start first', () => {
  const seen = new Set<number>();
  for (let i = 0; i < 12; i += 1) {
    const join = setup(undefined, null);
    const a = fakeSocket('a', 1, 'ann'), b = fakeSocket('b', 2, 'bob');
    join(a); join(b);
    const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'human' }] });
    b.call('join', { code });
    assert.ok(a.call('start', { code }).ok);
    const g = lastState(a).game;
    assert.ok(g.first === 0 || g.first === 1);
    assert.equal(g.turn, g.first);
    assert.deepEqual(g.setupOrder, [1 - g.first, g.first]);
    seen.add(g.first);
  }
  assert.equal(seen.size, 2, 'both seats get the first move across games');
  setFirstSeatForTests(0);
  resetMsgRoomsForTests();
});
