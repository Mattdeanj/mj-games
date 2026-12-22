// Mud, Steel & Glory online rooms under stress: computer drivers that fail, whole games played to
// the end with computers, a server restart mid-game, and old rooms let go. These rooms share the
// process with Naval Warfare, so nothing here may throw out of a timer.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attachMsgRooms, resetMsgRoomsForTests, roomForTests, pruneRoomsForTests, setFirstSeatForTests, type MsgSocket } from '../msgRooms';

setFirstSeatForTests(0); // these tests script seat 0 as the first mover (the quick game draws it at random)

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
const gameDir = path.join(__dirname, '..', '..', 'client', 'games', 'mud-steel-glory', 'js');
const AI: any = require(path.join(gameDir, 'ai.js'));
const aiNext = AI.next; // the human seat's moves, even while a test breaks the computers' copy

function fakeSocket(id: string, userId: number) {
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
function setup(file?: string) {
  let connect: (s: MsgSocket) => void = () => {};
  const uses: ((s: MsgSocket, n: (e?: Error) => void) => void)[] = [];
  attachMsgRooms({ use: (fn) => uses.push(fn), on: (_ev, fn) => { connect = fn; } }, (token) => {
    const id = Number(token.slice(1));
    if (!id) throw new Error('bad');
    return { userId: id, username: 'user' + id };
  }, file);
  return (s: MsgSocket) => { uses.forEach((u) => u(s, () => {})); connect(s); };
}
function quietErrors<T>(fn: () => T): { out: T; errors: string[] } {
  const errors: string[] = [];
  const orig = console.error;
  console.error = (...a: any[]) => { errors.push(a.map(String).join(' ')); };
  try { return { out: fn(), errors }; } finally { console.error = orig; }
}

/** What a seat must never be sent: the dice seed, a hidden tile's number, someone else's peeks. */
function checkView(view: any, seat: number, full: any): void {
  if (!view) return;
  assert.equal(view.seed, undefined); assert.equal(view.rng, undefined);
  assert.equal(Array.isArray(view.deck), false, 'deck order hidden');
  for (const [st, o] of Object.entries<any>(full.obstacles)) {
    if (!o.revealed) assert.deepEqual(view.obstacles[st], { revealed: false }, 'hidden tile ' + st);
  }
  view.players.forEach((p: any, i: number) => { if (i !== seat) assert.deepEqual(p.peeked, {}); assert.equal(p.ai, undefined); });
}

/** The human seat plays like a computer would (through 'act', as a browser does). */
function humanStep(sock: any, code: string, seat: number): boolean {
  const g = roomForTests(code)!.game;
  const turn = g.phase === 'setup' ? g.setupOrder[g.setupIndex] : g.turn;
  if (g.phase === 'over' || turn !== seat) return false;
  const res = sock.call('act', { code, action: aiNext(g, 'weekend') });
  if (!res.ok) assert.ok(sock.call('act', { code, action: g.attempt ? { type: 'commit' } : { type: 'endTurn' } }).ok, 'human fallback');
  return true;
}

/** Run timers and the human until the game ends; returns the number of steps. */
function playOut(sock: any, code: string, seat: number, maxSteps = 4000): number {
  let steps = 0;
  while (roomForTests(code)!.game.phase !== 'over' && steps++ < maxSteps) {
    if (!humanStep(sock, code, seat)) mock.timers.tick(700);
    const last = [...sock.sent].reverse().find((m: any) => m.ev === 'msg:state');
    checkView(last?.data.game, seat, roomForTests(code)!.game);
  }
  return steps;
}

test('a computer driver that throws can neither crash the server nor stall the game', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  resetMsgRoomsForTests();
  const join = setup();
  const a = fakeSocket('a', 1);
  join(a);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'boss' }] });
  const real = AI.next;
  AI.next = () => { throw new Error('boom'); };
  try {
    const { errors } = quietErrors(() => {
      assert.ok(a.call('start', { code }).ok);
      mock.timers.tick(700); // the computer picks its start: its own code throws, the fallback picks one
    });
    const g = roomForTests(code)!.game;
    assert.ok(g.players[1].at, 'the computer still started somewhere');
    assert.ok(errors.some((e) => e.includes('computer driver failed')), 'the failure was logged');
    // a whole game with a computer that always throws: it ends its turns, the game goes on
    const { errors: e2 } = quietErrors(() => {
      assert.ok(a.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).ok);
      // the human may spend a few steps on starting gear before ending a turn, so step until round 2
      for (let i = 0; i < 60 && roomForTests(code)!.game.round < 2; i++) { humanStep(a, code, 0); mock.timers.tick(700); }
    });
    assert.ok(roomForTests(code)!.game.round >= 2, 'turns kept passing');
    assert.ok(e2.length > 0);
  } finally {
    AI.next = real;
    resetMsgRoomsForTests();
    mock.timers.reset();
  }
});

test('a computer that can do nothing at all stops retrying until someone comes back', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  resetMsgRoomsForTests();
  const join = setup();
  const a = fakeSocket('a', 1);
  join(a);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'boss' }] });
  a.call('start', { code });
  const room = roomForTests(code)!;
  // a broken game: the computer's seat points at a phase no action fits
  room.game.setupOrder = [1, 0]; room.game.setupIndex = 0;
  room.game.phase = 'setup';
  const realApply = AI.next;
  AI.next = () => ({ type: 'nonsense' });
  const saved = JSON.stringify(room.game);
  try {
    const engine: any = require(path.join(gameDir, 'engine.js'));
    const realEngineApply = engine.apply;
    engine.apply = () => ({ ok: false, error: 'no' });
    const { errors } = quietErrors(() => { for (let i = 0; i < 10; i++) mock.timers.tick(700); });
    engine.apply = realEngineApply;
    assert.equal(errors.filter((e) => e.includes('stuck in room')).length, 1, 'logged once, then left alone');
    const sentBefore = a.sent.length;
    mock.timers.tick(5000);
    assert.equal(a.sent.length, sentBefore, 'no more retries (no broadcast every 650 ms)');
    assert.equal(JSON.stringify(room.game), saved, 'the game is unchanged');
    AI.next = realApply;
    // the player reopens the room: the computer tries again and moves on
    a.call('join', { code });
    mock.timers.tick(700);
    assert.notEqual(JSON.stringify(room.game), saved, 'the computer moved after the player came back');
  } finally {
    AI.next = realApply;
    resetMsgRoomsForTests();
    mock.timers.reset();
  }
});

test('an action that throws inside the engine leaves the game as it was', () => {
  resetMsgRoomsForTests();
  const join = setup();
  const a = fakeSocket('a', 1), b = fakeSocket('b', 2);
  join(a); join(b);
  const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'human' }] });
  b.call('join', { code }); a.call('start', { code });
  const engine: any = require(path.join(gameDir, 'engine.js'));
  const real = engine.apply;
  const before = JSON.stringify(roomForTests(code)!.game);
  engine.apply = (g: any) => { g.phase = 'half-done'; g.players[1].score = 99; throw new Error('engine bug'); };
  try {
    const { out } = quietErrors(() => b.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }));
    assert.equal(out.error, 'Something went wrong with that move.');
  } finally { engine.apply = real; }
  assert.equal(JSON.stringify(roomForTests(code)!.game), before);
  assert.ok(b.call('act', { code, action: { type: 'chooseStart', state: 'NH' } }).ok, 'the game goes on');
  resetMsgRoomsForTests();
});

for (const seats of [['boss'], ['weekend', 'boss'], ['boss', 'boss', 'weekend']]) {
  test(`an online game of a player and ${seats.join(' + ')} plays to the end, every view hiding what it should`, () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    resetMsgRoomsForTests();
    const join = setup();
    const a = fakeSocket('a', 1);
    join(a);
    const { code } = a.call('create', { seats: [{ kind: 'human' }, ...seats.map((kind) => ({ kind }))] });
    assert.ok(a.call('start', { code }).ok);
    try {
      const steps = playOut(a, code, 0);
      const g = roomForTests(code)!.game;
      assert.equal(g.phase, 'over', 'finished in ' + steps + ' steps');
      assert.ok(g.winner >= 0 && g.players[g.winner].score >= g.targetScore);
      assert.equal(a.call('profile', {}).profile.games, 1, 'the player was credited');
    } finally {
      resetMsgRoomsForTests();
      mock.timers.reset();
    }
  });
}

test('a restart mid-game picks the room up from its save file and the computers play on', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msg-rooms-'));
  const file = path.join(dir, 'rooms.json');
  try {
    resetMsgRoomsForTests();
    let join = setup(file);
    let a = fakeSocket('a', 1);
    join(a);
    const { code } = a.call('create', { seats: [{ kind: 'human' }, { kind: 'boss' }, { kind: 'weekend' }] });
    a.call('start', { code });
    for (let i = 0; i < 40; i++) { if (!humanStep(a, code, 0)) mock.timers.tick(700); }
    mock.timers.tick(500); // the save
    const mid = JSON.stringify(roomForTests(code)!.game);
    assert.notEqual(roomForTests(code)!.game.phase, 'setup');
    // the server restarts
    resetMsgRoomsForTests();
    assert.equal(roomForTests(code), undefined);
    join = setup(file);
    assert.equal(JSON.stringify(roomForTests(code)!.game), mid, 'the saved game is exactly the one left');
    a = fakeSocket('a2', 1);
    join(a);
    assert.ok(a.call('join', { code }).ok);
    playOut(a, code, 0);
    assert.equal(roomForTests(code)!.game.phase, 'over');
  } finally {
    resetMsgRoomsForTests();
    mock.timers.reset();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rooms untouched for 14 days are let go, newer ones stay', () => {
  resetMsgRoomsForTests();
  const join = setup();
  const a = fakeSocket('a', 1);
  join(a);
  const old = a.call('create', { seats: [{ kind: 'human' }, { kind: 'boss' }] }).code;
  const fresh = a.call('create', { seats: [{ kind: 'human' }, { kind: 'boss' }] }).code;
  roomForTests(old)!.updated = Date.now() - 15 * 24 * 3600 * 1000;
  pruneRoomsForTests(Date.now());
  assert.equal(roomForTests(old), undefined);
  assert.ok(roomForTests(fresh));
  assert.equal(a.call('join', { code: old }).error, 'No room with that code.');
  resetMsgRoomsForTests();
});
