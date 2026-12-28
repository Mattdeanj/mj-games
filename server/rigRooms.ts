// Rig Hero online convoy rooms, on their own Socket.IO namespace ("/rig") so they never touch the other games.
// A room is a handful of drivers on the same trail. Each browser drives its own rig with its own physics and
// sends where the rig is about fifteen times a second; the server only checks and passes those on. It owns the
// room list, who is in each room, and the limits (room size, message size and rate), nothing about the driving.
// Voice chat (js/voice.js in the game) goes straight from device to device; the server only introduces the two devices to
// each other ('voice', 'signal') and carries the sound itself ('talk') between two that cannot reach each other.
// Rooms live in memory only: a room is a drive in progress. It closes when the last driver leaves it, and is kept a
// few minutes when the last driver's connection only dropped (a phone that left the game to text the code to a friend).

// A room has a host: whoever opened it, and the longest there when they leave. The host alone may move the room to another
// trail ('trail'); everyone keeps their seat, so voice chat stays on through it.

import { randomBytes } from 'crypto';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
export interface RigAuth { userId: number; username: string }
export interface RigSocket {
  id: string;
  data: { rig?: RigAuth | null };
  handshake: { auth?: Record<string, unknown>; address?: string; headers?: Record<string, unknown> };
  on(event: string, fn: (...args: any[]) => void): void;
  emit(event: string, ...args: any[]): void;
  volatile?: { emit(event: string, ...args: any[]): void };
}
export interface RigNamespace {
  use(fn: (socket: RigSocket, next: (err?: Error) => void) => void): void;
  on(event: 'connection', fn: (socket: RigSocket) => void): void;
}
export interface RigOptions {
  /** Turn a sign-in token into the user; throw when it is not valid. Left out: everyone is a guest. */
  verify?: (token: string) => RigAuth;
  /** When true a driver must be signed in (for the day the game is sold). Guests are let in otherwise. */
  requireSignIn?: boolean;
}

export const RIG_MAX_DRIVERS = 4;       // drivers in one room
const MAX_ROOMS = 400;                  // rooms at once, over the whole server
const STATE_MAX = 48;                   // numbers in one position message
const STATE_GAP_MS = 30;                // a driver's position messages closer together than this are dropped
const EVENT_GAP_MS = 150;               // and so are their other messages
const IDLE_MS = 6 * 60 * 60 * 1000;     // a room nobody has moved in for this long is closed
const EMPTY_KEEP_MS = 10 * 60 * 1000;   // a room whose last driver dropped off (and did not leave) waits this long for them or a friend
const SIGNAL_MAX = 12000;               // letters in one voice introduction (a WebRTC offer is about 2,000)
const TALK_MAX = 400;                   // bytes in one packet of carried sound (js/voice.js sends 324, 25 times a second)
const SIGNALS = [80, 10], TALKS = [50, 35];   // voice messages, and packets of sound: how many at once, and how many a second after that
// Codes that open no room, from one internet address. There are 331,776 codes: without this, one connection could try them
// all in minutes and turn up in strangers' rooms, where people talk.
const GUESSES = [20, 0.2];
// Carried sound sent out by the whole server in a day, with what goes around each packet (TALK_OVER: 62 bytes measured, and
// the encryption). The free host counts traffic by the month (5 GB) and stops the rooms when it is used up, so voice may take
// about half of that and never the rooms themselves. The count is in memory: a server that has slept starts it again.
const TALK_OVER = 100, TALK_DAY = 90 * 1024 * 1024, DAY_MS = 24 * 60 * 60 * 1000;
// The demolition derby (js/derby-link.js): what each game has worked out about its own rigs, as plain numbers, passed on unread.
const PIT_MAX = 400, PITS = [60, 45];   // numbers in one message, and how many messages: at once, and a second after that
// drag: a start on the strip; dragdone: a racer's time; call: a race called, and still open; ready: a driver's answer to it;
// race: everyone is set, the lights start; racedone: a racer over its line; regroup: everyone set down together
const EVENTS = new Set(['strap', 'unstrap', 'conquer', 'finish', 'horn', 'drag', 'dragdone', 'call', 'ready', 'race', 'racedone', 'regroup']);
const TRAIL_ID = /^[tkp]\d{1,3}$/;      // places a room can be on: trails (t), tracks, towns and cities (k), the Playground (p); canHost in the game's js/net.js is the same rule

interface Bucket { n: number; t: number }
interface Driver { id: string; socket: RigSocket; name: string; rig: string; gear: string[]; userId: number | null; lastState: number; lastEvent: number; voice: boolean; muted: boolean; signals: Bucket; talks: Bucket; pits: Bucket }
interface Room { code: string; trail: string; drivers: Map<string, Driver>; created: number; updated: number; nextId: number; emptied?: number;
  host: string;      // the driver who picks the next trail
  key: string;       // known to whoever opened the room, so they are the host again after a dropped connection or a change of rig
  leg: number;       // how many times the room has moved to another trail: a driver who was away sees that they missed one
}

const rooms = new Map<string, Room>();
const where = new Map<string, string>();   // socket id -> room code
let now: () => number = () => Date.now();
const guesses = new Map<string, Bucket>();   // address -> what it has left of GUESSES
let talkDay = 0, talkBytes = 0;
// One more message from this driver: true while they keep to the rate.
function allow(b: Bucket, [most, perSec]: number[]): boolean {
  const t = now(); b.n = Math.min(most, b.n + (t - b.t) / 1000 * perSec); b.t = t;
  if (b.n < 1) return false; b.n--; return true;
}
// The address a driver comes from. Render's front door (Cloudflare) writes the real one in a header no visitor can set.
function addressOf(s: RigSocket): string { const h = s.handshake.headers || {}, a = h['cf-connecting-ip']; return typeof a === 'string' && a ? a : s.handshake.address || s.id; }
const voiceOf = (d: Driver): Json => ({ id: d.id, name: d.name, on: d.voice, muted: d.muted });

function newCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let tries = 0; tries < 80; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(c)) return c;
  }
  throw new Error('No room codes left. Try again in a minute.');
}
const idOk = (s: unknown, re: RegExp): s is string => typeof s === 'string' && re.test(s);
function cleanName(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw.replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) : '';
  return s || fallback;
}
function cleanGear(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((g) => idOk(g, /^[a-z0-9-]{1,40}$/)).slice(0, 24) as string[];
}
const publicDriver = (d: Driver): Json => ({ id: d.id, name: d.name, rig: d.rig, gear: d.gear });

function sweep(): void {
  const t = now();
  for (const r of rooms.values()) if ((!r.drivers.size && t - (r.emptied || 0) > EMPTY_KEEP_MS) || t - r.updated > IDLE_MS) { for (const d of r.drivers.values()) where.delete(d.socket.id); rooms.delete(r.code); }
  for (const [k, g] of guesses) if (t - g.t > GUESSES[0] / GUESSES[1] * 1000) guesses.delete(k);
}
function leave(socket: RigSocket, dropped = false): void {
  const code = where.get(socket.id); if (!code) return;
  where.delete(socket.id);
  const room = rooms.get(code); if (!room) return;
  const me = room.drivers.get(socket.id); room.drivers.delete(socket.id);
  if (!room.drivers.size) { if (dropped) room.emptied = now(); else rooms.delete(code); return; }
  if (me) for (const d of room.drivers.values()) d.socket.emit('rig:left', { id: me.id });
  if (me && me.id === room.host) setHost(room, [...room.drivers.values()][0]);
}
// (a Map keeps the order the seats were taken in, so the first is the longest there)
function setHost(room: Room, d: Driver): void {
  if (room.host === d.id) return;
  room.host = d.id; for (const o of room.drivers.values()) o.socket.emit('rig:host', { id: d.id });
}
const newRoom = (code: string, trail: string, p: Json): Room => ({ code, trail, drivers: new Map(), created: now(), updated: now(), nextId: 1, host: '',
  key: '', leg: Number.isInteger(p.leg) && p.leg > 0 && p.leg < 1e6 ? p.leg : 0 });
function seat(room: Room, socket: RigSocket, p: Json): Driver {
  const who = socket.data.rig || null;
  const d: Driver = {
    id: 'd' + room.nextId++, socket, name: cleanName(p.name, who ? who.username.slice(0, 16) : 'Driver ' + room.nextId), rig: p.rig, gear: cleanGear(p.gear),
    userId: who ? who.userId : null, lastState: 0, lastEvent: 0,
    voice: false, muted: false, signals: { n: SIGNALS[0], t: now() }, talks: { n: TALKS[0], t: now() }, pits: { n: PITS[0], t: now() },
  };
  room.drivers.set(socket.id, d); where.set(socket.id, room.code); room.updated = now(); room.emptied = undefined;
  return d;
}

/** One request from a driver. Returns what goes back to that driver. */
export function handleRig(socket: RigSocket, ev: string, p: Json): Json {
  switch (ev) {
    case 'create': {
      if (!idOk(p.trail, TRAIL_ID)) return { error: 'Pick a trail first.' };
      if (!idOk(p.rig, /^[a-z0-9-]{1,40}$/)) return { error: 'Pick a rig first.' };
      leave(socket); sweep();
      if (rooms.size >= MAX_ROOMS) return { error: 'The server is full right now. Try again in a few minutes.' };
      const room = newRoom(newCode(), p.trail, {}); room.key = randomBytes(8).toString('hex');
      rooms.set(room.code, room);
      const me = seat(room, socket, p); room.host = me.id;
      return { ok: true, code: room.code, trail: room.trail, leg: room.leg, you: me.id, host: me.id, key: room.key, drivers: [] };
    }
    case 'join': {
      const code = typeof p.code === 'string' ? p.code.toUpperCase().replace(/[^A-Z]/g, '') : '';
      sweep();
      const from = addressOf(socket), g = guesses.get(from) || { n: GUESSES[0], t: now() };
      g.n = Math.min(GUESSES[0], g.n + (now() - g.t) / 1000 * GUESSES[1]); g.t = now();
      if (g.n < 1) return { error: 'Too many wrong codes. Wait a minute and try again.' };
      let room = rooms.get(code);
      if (!room) { g.n--; guesses.set(from, g); }
      // A driver coming back after a dropped connection finds the room gone if they were the last one in it, or if the
      // host that held it was restarted (on a serverless host a connection lasts minutes). They open it again as it was.
      if (!room && p.revive && code.length === 4 && idOk(p.trail, TRAIL_ID) && idOk(p.rig, /^[a-z0-9-]{1,40}$/)) {
        if (rooms.size >= MAX_ROOMS) return { error: 'The server is full right now. Try again in a few minutes.' };
        room = newRoom(code, p.trail, p);
        rooms.set(code, room);
      }
      if (!room) return { error: 'No room with that code. Check it with whoever is hosting.' };
      // the trail is known once the code is: a joiner asks first, loads that trail, then takes the seat
      if (p.peek) return { ok: true, code, trail: room.trail, drivers: [...room.drivers.values()].map(publicDriver), full: room.drivers.size >= RIG_MAX_DRIVERS };
      if (!idOk(p.rig, /^[a-z0-9-]{1,40}$/)) return { error: 'Pick a rig first.' };
      // a change of rig: the same driver sits down again. The room stands even if they are alone in it, and they stay its host
      const old = room.drivers.get(socket.id), hosting = !!old && old.id === room.host;
      if (old) { room.drivers.delete(socket.id); where.delete(socket.id); for (const d of room.drivers.values()) d.socket.emit('rig:left', { id: old.id }); }
      if (room.drivers.size >= RIG_MAX_DRIVERS) return { error: 'That room is full (' + RIG_MAX_DRIVERS + ' drivers).' };
      leave(socket);
      const others = [...room.drivers.values()];
      const me = seat(room, socket, p);
      for (const d of others) d.socket.emit('rig:joined', publicDriver(me));
      if (!room.key && p.revive && idOk(p.key, /^[0-9a-f]{16}$/)) room.key = p.key;      // (a room opened again by whoever came back first)
      if (hosting || (room.key && p.key === room.key) || !others.some((d) => d.id === room.host)) setHost(room, me);
      return { ok: true, code, trail: room.trail, leg: room.leg, you: me.id, host: room.host, drivers: others.map(publicDriver) };
    }
    case 'state': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me) return null;
      const t = now(); if (t - me.lastState < STATE_GAP_MS) return null;
      if (!Array.isArray(p) || p.length > STATE_MAX || p.length < 8) return null;
      for (let i = 0; i < p.length; i++) if (typeof p[i] !== 'number' || !Number.isFinite(p[i])) return null;
      me.lastState = t; room.updated = t;
      for (const d of room.drivers.values()) if (d !== me) (d.socket.volatile || d.socket).emit('rig:state', me.id, p);
      return null;
    }
    case 'event': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me) return { error: 'You are not in a room.' };
      const t = now(); if (t - me.lastEvent < EVENT_GAP_MS) return { error: 'Too fast.' };
      if (!p || !EVENTS.has(p.kind)) return { error: 'Unknown message.' };
      me.lastEvent = t;
      const out: Json = { from: me.id, kind: p.kind };
      if (typeof p.to === 'string') out.to = p.to.slice(0, 8);
      if (typeof p.text === 'string') out.text = p.text.slice(0, 60);
      if (Array.isArray(p.n) && p.n.length <= 12 && p.n.every((x: unknown) => typeof x === 'number' && Number.isFinite(x))) out.n = p.n;
      for (const d of room.drivers.values()) if (d !== me && (!out.to || out.to === d.id)) d.socket.emit('rig:event', out);
      return { ok: true };
    }
    // the host moves the room to another trail, or to the start of this one again; everyone keeps their seat
    case 'trail': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me) return { error: 'You are not in a room.' };
      if (me.id !== room.host) return { error: 'The host of the room picks the next trail.' };
      if (!idOk(p.trail, TRAIL_ID)) return { error: 'Pick a trail first.' };
      const t = now(); if (t - me.lastEvent < EVENT_GAP_MS) return { error: 'Too fast.' };
      me.lastEvent = room.updated = t; room.trail = p.trail; room.leg++;
      for (const d of room.drivers.values()) if (d !== me) d.socket.emit('rig:trail', { trail: room.trail, leg: room.leg });
      return { ok: true, trail: room.trail, leg: room.leg };
    }
    // voice chat on, off or muted: the others are told, and the driver hears who else has it on
    case 'voice': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me) return { error: 'You are not in a room.' };
      if (!allow(me.signals, SIGNALS)) return { error: 'Too fast.' };
      me.voice = !!(p && p.on); me.muted = me.voice && !!p.muted;
      const others = [...room.drivers.values()].filter((d) => d !== me);
      for (const d of others) d.socket.emit('rig:voice', voiceOf(me));
      return { ok: true, others: others.filter((d) => d.voice).map(voiceOf) };
    }
    // one device's introduction to another, passed on unread
    case 'signal': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me || !me.voice || !p || typeof p.d !== 'object' || !p.d) return null;
      if (!allow(me.signals, SIGNALS) || JSON.stringify(p.d).length > SIGNAL_MAX) return null;
      for (const d of room.drivers.values()) if (d !== me && d.voice && d.id === p.to) d.socket.emit('rig:signal', me.id, p.d);
      return null;
    }
    // sound for the drivers this one cannot reach directly
    case 'talk': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me || !me.voice || !p || !Array.isArray(p.to) || !(p.a instanceof Uint8Array) || !p.a.length || p.a.length > TALK_MAX) return null;
      if (!allow(me.talks, TALKS)) return null;
      const day = Math.floor(now() / DAY_MS); if (day !== talkDay) { talkDay = day; talkBytes = 0; }
      for (const d of room.drivers.values()) {
        if (d === me || !d.voice || !p.to.includes(d.id)) continue;
        const cost = p.a.length + TALK_OVER; if (talkBytes + cost > TALK_DAY) { me.socket.emit('rig:talkfull'); return null; }
        talkBytes += cost; (d.socket.volatile || d.socket).emit('rig:talk', me.id, p.a);
      }
      return null;
    }
    // the demolition derby: to everyone else in the room. v: a position report, which may be dropped on a slow connection.
    // Sent with an empty list it only answers: that is how a game finds out that this server can carry a derby.
    case 'pit': {
      const room = rooms.get(where.get(socket.id) || ''), me = room && room.drivers.get(socket.id);
      if (!room || !me) return { error: 'You are not in a room.' };
      const a = p && p.a; if (!Array.isArray(a) || a.length > PIT_MAX || !a.every((x: unknown) => typeof x === 'number' && Number.isFinite(x))) return { error: 'Bad message.' };
      if (!allow(me.pits, PITS)) return { error: 'Too fast.' };
      room.updated = now(); if (!a.length) return { ok: true };
      for (const d of room.drivers.values()) if (d !== me) (p.v && d.socket.volatile || d.socket).emit('rig:pit', me.id, a);
      return { ok: true };
    }
    case 'leave': leave(socket); return { ok: true };
  }
  return { error: 'Unknown request.' };
}

/** Wire the namespace. */
export function attachRigRooms(nsp: RigNamespace, opts: RigOptions = {}): void {
  nsp.use((socket, next) => {
    const token = socket.handshake.auth && typeof socket.handshake.auth.token === 'string' ? socket.handshake.auth.token : '';
    let who: RigAuth | null = null;
    if (token && opts.verify) { try { who = opts.verify(token); } catch { who = null; } }
    if (!who && opts.requireSignIn) return next(new Error('Unauthorized'));
    socket.data.rig = who;
    next();
  });
  nsp.on('connection', (socket) => {
    for (const ev of ['create', 'join', 'event', 'trail', 'voice', 'pit', 'leave']) {
      socket.on('rig:' + ev, (payload: Json, reply?: (res: Json) => void) => {
        let res: Json;
        try { res = handleRig(socket, ev, payload || {}); } catch (err) { res = { error: err instanceof Error ? err.message : 'Something went wrong.' }; }
        if (typeof reply === 'function') reply(res);
      });
    }
    socket.on('rig:state', (payload: Json) => { try { handleRig(socket, 'state', payload); } catch { /* a bad position message is dropped */ } });
    for (const ev of ['signal', 'talk']) socket.on('rig:' + ev, (payload: Json) => { try { handleRig(socket, ev, payload); } catch { /* dropped */ } });
    socket.on('rig:ping', (reply: () => void) => { if (typeof reply === 'function') reply(); });      // a driver times their connection (js/net.js)
    socket.on('disconnect', () => leave(socket, true));
  });
}

/** Tests only. */
export function resetRigRoomsForTests(clock?: () => number): void { rooms.clear(); where.clear(); guesses.clear(); talkDay = talkBytes = 0; now = clock || (() => Date.now()); }
export function rigRoomCountForTests(): number { return rooms.size; }
