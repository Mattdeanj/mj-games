// Rig Hero online convoy rooms: create, join, passing positions on, limits, leaving.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachRigRooms, resetRigRoomsForTests, rigRoomCountForTests, RIG_MAX_DRIVERS, type RigSocket, type RigOptions } from '../rigRooms';

function fakeSocket(id: string, token = '') {
  const sent: { ev: string; args: any[] }[] = [];
  const handlers: Record<string, (...a: any[]) => void> = {};
  const s: RigSocket & { sent: typeof sent; call: (ev: string, p: any) => any; fire: (ev: string, p?: any) => void; got: (ev: string) => any[][] } = {
    id, data: {}, handshake: { auth: { token } }, sent,
    on(ev, fn) { handlers[ev] = fn; },
    emit(ev, ...args) { sent.push({ ev, args }); },
    call(ev, p) { let out: any; handlers['rig:' + ev](p, (r: any) => { out = r; }); return out; },
    fire(ev, p) { handlers[ev](p); },
    got(ev) { return sent.filter((m) => m.ev === ev).map((m) => m.args); },
  };
  return s;
}
let clock = 1000;
function setup(opts: RigOptions = {}) {
  clock = 1000; resetRigRoomsForTests(() => clock);
  let connect: (s: RigSocket) => void = () => {};
  const uses: ((s: RigSocket, n: (e?: Error) => void) => void)[] = [];
  attachRigRooms({ use: (fn) => uses.push(fn), on: (_ev, fn) => { connect = fn; } }, opts);
  return (s: RigSocket) => { let err: Error | undefined; uses.forEach((u) => u(s, (e) => { err = e; })); if (!err) connect(s); return err; };
}
const pos = (x: number) => [x, 1, 2, 3, 0, 0, 0, 1, 0, 0, 0, 0];

test('host a room, a friend joins with the code and gets the trail', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b');
  join(a); join(b);
  const made = a.call('create', { trail: 't34', rig: 'ford-bronco', name: 'Ann', gear: ['winch', 'BAD ID', 'air-lockers'] });
  assert.match(made.code, /^[A-Z]{4}$/);
  assert.equal(made.trail, 't34');
  const peek = b.call('join', { code: made.code.toLowerCase(), peek: true });
  assert.equal(peek.trail, 't34'); assert.equal(peek.drivers.length, 1); assert.equal(peek.drivers[0].name, 'Ann');
  assert.deepEqual(peek.drivers[0].gear, ['winch', 'air-lockers']);
  assert.equal(a.got('rig:joined').length, 0, 'asking about a room does not take a seat');
  const got = b.call('join', { code: made.code, rig: 'suzuki-jimny', name: '<b>Bo</b>  the   Great and Terrible' });
  assert.ok(got.ok); assert.equal(got.drivers.length, 1); assert.notEqual(got.you, made.you);
  const told = a.got('rig:joined')[0][0];
  assert.equal(told.rig, 'suzuki-jimny'); assert.equal(told.name, 'bBob the Great a');
  assert.equal(b.call('join', { code: 'ZZZZ', rig: 'x' }).error, 'No room with that code. Check it with whoever is hosting.');
});

test('positions reach the others in the room only, and bad or rushed ones are dropped', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b'), c = fakeSocket('c');
  join(a); join(b); join(c);
  const { code, you } = a.call('create', { trail: 't5', rig: 'jeep-wrangler-jl' });
  b.call('join', { code, rig: 'ford-bronco' });
  c.call('create', { trail: 't5', rig: 'ford-bronco' });
  a.fire('rig:state', pos(7));
  assert.deepEqual(b.got('rig:state'), [[you, pos(7)]]);
  assert.equal(c.got('rig:state').length, 0); assert.equal(a.got('rig:state').length, 0);
  a.fire('rig:state', pos(8));                                   // same instant: dropped
  clock += 100; a.fire('rig:state', [1, 2, 'x', 4, 5, 6, 7, 8]); // not all numbers
  clock += 100; a.fire('rig:state', [1, 2, Infinity, 4, 5, 6, 7, 8]);
  clock += 100; a.fire('rig:state', new Array(200).fill(1));     // too long
  clock += 100; a.fire('rig:state', { length: 12 });
  assert.equal(b.got('rig:state').length, 1);
  clock += 100; a.fire('rig:state', pos(9));
  assert.equal(b.got('rig:state').length, 2);
});

test('a strap message goes to the driver it names; unknown messages are refused', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b'), c = fakeSocket('c');
  join(a); join(b); join(c);
  const { code, you } = a.call('create', { trail: 't5', rig: 'jeep-wrangler-jl' });
  const jb = b.call('join', { code, rig: 'ford-bronco' }); c.call('join', { code, rig: 'ford-bronco' });
  assert.ok(a.call('event', { kind: 'strap', to: jb.you, n: [1, 4.5] }).ok);
  assert.deepEqual(b.got('rig:event')[0][0], { from: you, kind: 'strap', to: jb.you, n: [1, 4.5] });
  assert.equal(c.got('rig:event').length, 0);
  assert.equal(a.call('event', { kind: 'strap' }).error, 'Too fast.');
  clock += 1000;
  assert.equal(a.call('event', { kind: 'rm -rf' }).error, 'Unknown message.');
  assert.equal(fakeSocketInNoRoom(join).call('event', { kind: 'strap' }).error, 'You are not in a room.');
});
function fakeSocketInNoRoom(join: (s: RigSocket) => unknown) { const s = fakeSocket('lone'); join(s); return s; }

test('a room is full at the limit, tells the rest when a driver drops, and closes when empty', () => {
  const join = setup();
  const host = fakeSocket('h'); join(host);
  const { code } = host.call('create', { trail: 't9', rig: 'jeep-wrangler-jl' });
  const rest = [];
  for (let i = 1; i < RIG_MAX_DRIVERS; i++) { const s = fakeSocket('s' + i); join(s); assert.ok(s.call('join', { code, rig: 'ford-bronco' }).ok); rest.push(s); }
  const late = fakeSocket('late'); join(late);
  assert.match(late.call('join', { code, rig: 'ford-bronco' }).error, /full/);
  assert.equal(late.call('join', { code, peek: true }).full, true);
  rest[0].fire('disconnect');
  assert.equal(host.got('rig:left').length, 1);
  assert.ok(late.call('join', { code, rig: 'ford-bronco' }).ok);
  late.fire('disconnect'); for (const s of rest.slice(1)) s.fire('disconnect'); host.call('leave', {});
  assert.equal(rigRoomCountForTests(), 0, 'the last driver leaving closes the room at once');
});

test('guests are let in unless sign-in is required; a signed-in driver gets their own name', () => {
  const verify = (t: string) => { if (t !== 'good') throw new Error('bad'); return { userId: 7, username: 'matt' }; };
  let join = setup({ verify });
  const guest = fakeSocket('g'), user = fakeSocket('u', 'good');
  assert.equal(join(guest), undefined); assert.equal(join(user), undefined);
  const { code } = user.call('create', { trail: 't9', rig: 'jeep-wrangler-jl' });
  assert.equal(guest.call('join', { code, peek: true }).drivers[0].name, 'matt');
  join = setup({ verify, requireSignIn: true });
  assert.match(String(join(fakeSocket('g2'))), /Unauthorized/);
  assert.equal(join(fakeSocket('u2', 'good')), undefined);
});

test('a driver whose room was lost while they were away opens it again under the same code', () => {
  const join = setup();
  const a = fakeSocket('a'); join(a);
  const { code } = a.call('create', { trail: 't34', rig: 'jeep-wrangler-jl', name: 'Ann' });
  a.fire('disconnect');
  clock += 11 * 60 * 1000;
  const a2 = fakeSocket('a2'), b = fakeSocket('b'); join(a2); join(b);
  assert.match(b.call('join', { code, rig: 'ford-bronco' }).error, /No room/);
  const back = a2.call('join', { code, rig: 'jeep-wrangler-jl', name: 'Ann', revive: true, trail: 't34' });
  assert.ok(back.ok); assert.equal(back.trail, 't34'); assert.equal(back.code, code);
  const jb = b.call('join', { code, rig: 'ford-bronco', revive: true, trail: 't9' });
  assert.ok(jb.ok); assert.equal(jb.trail, 't34', 'a room that exists keeps its trail'); assert.equal(jb.drivers.length, 1);
  assert.match(fakeSocketInNoRoom(join).call('join', { code: 'QQ', rig: 'ford-bronco', revive: true, trail: 't9' }).error, /No room/);
});

test('a room can be hosted on a track, and a driver can take the seat again with another rig', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b');
  join(a); join(b);
  const made = a.call('create', { trail: 'k3', rig: 'porsche-gt3-rs', name: 'Ann' });
  assert.equal(made.trail, 'k3');
  assert.equal(b.call('join', { code: made.code, rig: 'corvette-zr1x', name: 'Bo' }).trail, 'k3');
  assert.ok(a.call('create', { trail: 'x9', rig: 'porsche-gt3-rs' }).error);
  // changing rig mid-run: the same driver joins the same room again
  const again = b.call('join', { code: made.code, revive: true, trail: 'k3', rig: 'tesla-roadster', name: 'Bo' });
  assert.equal(again.trail, 'k3'); assert.equal(again.drivers.length, 1);
});

test('a room can be hosted in the Playground, and opened there again after it was lost; made-up places are refused', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b');
  join(a); join(b);
  const made = a.call('create', { trail: 'p1', rig: 'jeep-wrangler-jl', name: 'Ann' });
  assert.equal(made.trail, 'p1');
  assert.equal(b.call('join', { code: made.code, rig: 'ford-bronco', name: 'Bo' }).trail, 'p1');
  for (const trail of ['p', 'p1234', 'pp1', 'P1', '../p1', 'p1/', 'q1']) assert.match(a.call('create', { trail, rig: 'jeep-wrangler-jl' }).error, /Pick a trail/, trail);
  const c = fakeSocket('c'); join(c);
  assert.equal(c.call('join', { code: 'WXYZ', revive: true, trail: 'p1', rig: 'ford-bronco' }).trail, 'p1');
});

test('a room whose host only dropped off is still there for a friend, and for the host coming back', () => {
  const join = setup();
  const a = fakeSocket('a'); join(a);
  const { code } = a.call('create', { trail: 't34', rig: 'jeep-wrangler-jl', name: 'Ann' });
  a.fire('disconnect');                      // the phone left the game to text the code
  assert.equal(rigRoomCountForTests(), 1);
  clock += 3 * 60 * 1000;
  const b = fakeSocket('b'); join(b);
  assert.equal(b.call('join', { code, peek: true }).trail, 't34');
  assert.ok(b.call('join', { code, rig: 'ford-bronco', name: 'Bo' }).ok);
  const a2 = fakeSocket('a2'); join(a2);
  const back = a2.call('join', { code, rig: 'jeep-wrangler-jl', name: 'Ann', revive: true, trail: 't34' });
  assert.ok(back.ok); assert.equal(back.drivers.length, 1); assert.equal(back.drivers[0].name, 'Bo');
  assert.equal(b.got('rig:joined').length, 1);
  // nobody came: the room closes by itself
  a2.fire('disconnect'); b.fire('disconnect');
  clock += 11 * 60 * 1000;
  const c = fakeSocket('c'); join(c);
  assert.match(c.call('join', { code, peek: true }).error, /No room/);
  assert.equal(rigRoomCountForTests(), 0);
});

test('voice chat: only those with it on are introduced, heard and told', () => {
  const join = setup();
  const [a, b, c, x] = ['a', 'b', 'c', 'x'].map((n) => { const s = fakeSocket(n); join(s); return s; });
  const { code, you } = a.call('create', { trail: 't5', rig: 'ford-bronco', name: 'Ann' });
  const bo = b.call('join', { code, rig: 'ford-bronco', name: 'Bo' }).you;
  const cy = c.call('join', { code, rig: 'ford-bronco', name: 'Cy' }).you;
  x.call('create', { trail: 't5', rig: 'ford-bronco' });
  assert.deepEqual(a.call('voice', { on: true }), { ok: true, others: [] });
  assert.deepEqual(b.got('rig:voice'), [[{ id: you, name: 'Ann', on: true, muted: false }]]);
  assert.equal(x.got('rig:voice').length, 0, 'another room hears nothing of it');
  const sound = Buffer.alloc(324, 7), talk = (s: any, to: string[], a = sound) => s.fire('rig:talk', { to, a });
  a.fire('rig:signal', { to: bo, d: { t: 'offer' } }); talk(a, [bo, cy]);
  assert.equal(b.got('rig:signal').length + b.got('rig:talk').length, 0, 'voice off: no introduction, no sound');
  assert.deepEqual(b.call('voice', { on: true, muted: true }).others, [{ id: you, name: 'Ann', on: true, muted: false }]);
  a.fire('rig:signal', { to: bo, d: { t: 'offer' } }); talk(a, [bo, cy]);
  assert.deepEqual(b.got('rig:signal'), [[you, { t: 'offer' }]]);
  assert.equal(b.got('rig:talk').length, 1); assert.equal(c.got('rig:talk').length, 0, 'the third has it off');
  c.call('voice', { on: true }); talk(a, [cy]);
  assert.equal(b.got('rig:talk').length, 1, 'only the drivers asked for'); assert.equal(c.got('rig:talk').length, 1);
  talk(a, [bo], Buffer.alloc(5000)); a.fire('rig:talk', { to: [bo], a: 'text' }); a.fire('rig:signal', { to: bo, d: { s: 'x'.repeat(13000) } });
  assert.equal(b.got('rig:talk').length, 1, 'too big or not sound: dropped'); assert.equal(b.got('rig:signal').length, 1);
  b.call('voice', { on: false }); talk(a, [bo]);
  assert.equal(b.got('rig:talk').length, 1, 'off again: silent');
  assert.equal(x.call('voice', { on: true }).others.length, 0);
});

test('voice chat: a flood is cut to the rate, and the server carries only so much a day', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b'); join(a); join(b);
  const { code } = a.call('create', { trail: 't5', rig: 'ford-bronco' }), { you } = b.call('join', { code, rig: 'ford-bronco' });
  a.call('voice', { on: true }); b.call('voice', { on: true });
  const p = { to: [you], a: Buffer.alloc(400) };
  for (let i = 0; i < 500; i++) a.fire('rig:talk', p);
  assert.equal(b.got('rig:talk').length, 50);
  for (let i = 0; i < 250000 && !a.got('rig:talkfull').length; i++) { clock += 40; a.fire('rig:talk', p); }
  const got = b.got('rig:talk').length; assert.ok(got * 500 <= 90 * 1024 * 1024 && got > 180000, String(got)); assert.ok(a.got('rig:talkfull').length > 0);
  clock += 24 * 60 * 60 * 1000; a.fire('rig:talk', p);
  assert.equal(b.got('rig:talk').length, got + 1, 'a new day');
});

test('codes cannot be guessed by trying them all: an address that keeps getting them wrong has to wait', () => {
  const join = setup();
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((n) => { const s = fakeSocket(n); s.handshake = { auth: {}, headers: { 'cf-connecting-ip': n === 'd' ? '2.2.2.2' : n === 'a' ? '3.3.3.3' : '1.1.1.1' } }; join(s); return s; });
  const { code } = a.call('create', { trail: 't5', rig: 'ford-bronco' }), wrong = code === 'ZZZZ' ? 'YYYY' : 'ZZZZ';
  for (let i = 0; i < 20; i++) assert.match(b.call('join', { code: wrong, peek: true }).error, /No room/);
  assert.match(b.call('join', { code, peek: true }).error, /Too many/, 'even the right one now');
  assert.match(c.call('join', { code, revive: true, trail: 't5', rig: 'ford-bronco' }).error, /Too many/, 'a new connection from there is no way round it');
  assert.equal(d.call('join', { code, rig: 'ford-bronco' }).ok, true, 'a friend elsewhere is not held up');
  clock += 10000; assert.equal(b.call('join', { code, rig: 'ford-bronco' }).ok, true, 'and it passes');
});

test('the host moves everyone to the next trail, and nobody else can', () => {
  const join = setup(), a = fakeSocket('a'), b = fakeSocket('b'), c = fakeSocket('c'); join(a); join(b); join(c);
  const made = a.call('create', { trail: 't34', rig: 'ford-bronco' }); assert.equal(made.host, made.you); assert.equal(made.leg, 0);
  const jb = b.call('join', { code: made.code, rig: 'ford-bronco' }); assert.equal(jb.host, made.you); assert.equal(jb.key, undefined, 'the key is the host\'s alone');
  b.call('voice', { on: true });
  clock += 1000; assert.match(b.call('trail', { trail: 't5' }).error, /host/); assert.equal(a.got('rig:trail').length, 0);
  assert.equal(c.call('trail', { trail: 't5' }).error, 'You are not in a room.');
  assert.equal(a.call('trail', { trail: 'q1' }).error, 'Pick a trail first.');
  assert.deepEqual(a.call('trail', { trail: 't5' }), { ok: true, trail: 't5', leg: 1 });
  assert.deepEqual(b.got('rig:trail'), [[{ trail: 't5', leg: 1 }]]); assert.equal(b.got('rig:left').length, 0, 'everyone keeps their seat');
  assert.equal(c.call('join', { code: made.code, peek: true }).trail, 't5', 'a friend who comes now gets the new trail');
  assert.deepEqual(a.call('voice', { on: true }).others.map((o: any) => o.id), [jb.you], 'voice chat is still on');
});

test('the host goes to the longest there when they leave, and comes back to whoever opened the room', () => {
  const join = setup(), a = fakeSocket('a'), b = fakeSocket('b'), c = fakeSocket('c'); [a, b, c].forEach((s) => join(s));
  const made = a.call('create', { trail: 't34', rig: 'x' }), jb = b.call('join', { code: made.code, rig: 'x' }), jc = c.call('join', { code: made.code, rig: 'x' });
  a.fire('disconnect');
  assert.deepEqual(b.got('rig:host'), [[{ id: jb.you }]]); assert.deepEqual(c.got('rig:host'), [[{ id: jb.you }]]);
  clock += 1000; assert.equal(b.call('trail', { trail: 't5' }).ok, true);
  const a2 = fakeSocket('a2'); join(a2); const back = a2.call('join', { code: made.code, rig: 'x', revive: true, trail: 't34', leg: 0, key: made.key });
  assert.equal(back.host, back.you); assert.equal(back.trail, 't5', 'and hears where the others have gone'); assert.equal(back.leg, 1);
  assert.deepEqual(c.got('rig:host').pop(), [{ id: back.you }]);
  const j2 = c.call('join', { code: made.code, rig: 'y', revive: true, trail: 't5', key: 'ffffffffffffffff' }); assert.equal(j2.host, back.you, 'a wrong key takes nothing'); assert.notEqual(j2.you, jc.you);
});

test('changing rig keeps the room and the host, also when alone in it', () => {
  const join = setup(), a = fakeSocket('a'), b = fakeSocket('b'), c = fakeSocket('c'); [a, b, c].forEach((s) => join(s));
  const made = a.call('create', { trail: 't34', rig: 'x' }), again = a.call('join', { code: made.code, rig: 'y', revive: true, trail: 't34' });
  assert.equal(again.host, again.you); assert.equal(rigRoomCountForTests(), 1);
  const jb = b.call('join', { code: made.code, rig: 'x' }); assert.equal(jb.ok, true, 'a friend still finds it'); assert.equal(a.got('rig:joined').length, 1);
  clock += 1000; a.call('event', { kind: 'horn' }); assert.equal(b.got('rig:event').length, 1);
  const third = a.call('join', { code: made.code, rig: 'z', revive: true, trail: 't34' }); assert.equal(third.host, third.you); assert.deepEqual(b.got('rig:host').pop(), [{ id: third.you }]);
});

test('a room opened again by a friend first still goes back to its host', () => {
  const join = setup(), a = fakeSocket('a'), b = fakeSocket('b'); join(a); join(b);
  const jb = b.call('join', { code: 'ABCD', rig: 'x', revive: true, trail: 't5', leg: 3 }); assert.equal(jb.host, jb.you); assert.equal(jb.leg, 3);
  const ja = a.call('join', { code: 'ABCD', rig: 'x', revive: true, trail: 't5', leg: 3, key: '0123456789abcdef' }); assert.equal(ja.host, ja.you);
});

test('a race call, its answers and a regroup are passed on', () => {
  const join = setup(), a = fakeSocket('a'), b = fakeSocket('b'); join(a); join(b);
  const { code, you } = a.call('create', { trail: 't5', rig: 'x' }); b.call('join', { code, rig: 'x' });
  for (const [kind, n] of [['call', [1, 400]], ['ready', [1]], ['race', [400, 30, 1, 2]], ['regroup', [0, 2, 118.5]]] as const) { clock += 200; assert.equal(a.call('event', { kind, n }).ok, true); assert.deepEqual(b.got('rig:event').pop(), [{ from: you, kind, n }]); }
});

test('a driver can time their connection, in a room or not', () => {
  const join = setup(), a = fakeSocket('a'); join(a);
  let n = 0; a.fire('rig:ping', () => { n++; }); assert.equal(n, 1);
  a.fire('rig:ping', 'not a function'); a.fire('rig:ping'); assert.equal(n, 1);
});

test('the derby: what happens in the pit reaches the others in the room only, and bad or rushed messages are refused', () => {
  const join = setup();
  const a = fakeSocket('a'), b = fakeSocket('b'), c = fakeSocket('c');
  join(a); join(b); join(c);
  const { code, you } = a.call('create', { trail: 'k99', rig: 'tumbler' });
  b.call('join', { code, rig: 'ford-bronco' });
  c.call('create', { trail: 'k99', rig: 'ford-bronco' });
  assert.ok(a.call('pit', { a: [] }).ok, 'an empty one only asks whether this server knows the derby');
  assert.equal(b.got('rig:pit').length, 0);
  a.call('pit', { a: [1, 2, 3.5] });
  assert.deepEqual(b.got('rig:pit'), [[you, [1, 2, 3.5]]]);
  assert.equal(a.got('rig:pit').length, 0); assert.equal(c.got('rig:pit').length, 0);
  for (const bad of [[1, 'x'], [1, Infinity], new Array(401).fill(1), { length: 3 }, null]) a.call('pit', { a: bad });
  assert.equal(b.got('rig:pit').length, 1);
  for (let i = 0; i < 500; i++) a.call('pit', { a: [1] });      // all in the same instant
  const flood = b.got('rig:pit').length; assert.ok(flood > 10 && flood < 100, 'a flood is cut: ' + flood);
  clock += 2000; a.call('pit', { a: [2] }); assert.equal(b.got('rig:pit').length, flood + 1);
});
