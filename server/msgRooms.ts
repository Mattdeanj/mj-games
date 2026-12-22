// Mud, Steel & Glory online rooms, on their own Socket.IO namespace ("/msg") so they never touch
// Naval Warfare's rooms. The server owns every game: it applies actions with the same UMD engine
// the browser uses, rolls all dice, plays computer drivers, and sends each player a view with
// hidden information (unrevealed obstacles, other players' drone peeks, the dice seed) removed.
// Rooms are kept in memory and saved to data/msg-rooms.json so a restart or deploy doesn't lose them.
import fs from 'node:fs';
import path from 'node:path';
import { resolveProjectPath } from './paths';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
export interface MsgAuth { userId: number; username: string }
export interface MsgSocket {
  id: string;
  data: { msg?: MsgAuth };
  handshake: { auth?: Record<string, unknown> };
  on(event: string, fn: (...args: any[]) => void): void;
  emit(event: string, ...args: any[]): void;
}
export interface MsgNamespace {
  use(fn: (socket: MsgSocket, next: (err?: Error) => void) => void): void;
  on(event: 'connection', fn: (socket: MsgSocket) => void): void;
}
interface Seat { kind: 'human' | 'weekend' | 'boss'; userId: number | null; name: string; rig: string }
interface Room {
  code: string; hostId: number; seats: Seat[]; targetScore: number | null; mode?: 'points' | 'expedition';
  game: Json | null; created: number; updated: number;
}

const gameDir = resolveProjectPath('client', 'games', 'mud-steel-glory', 'js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Engine: Json = require(path.join(gameDir, 'engine.js'));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const AI: Json = require(path.join(gameDir, 'ai.js'));
const Data: Json = Engine.data;

const rooms = new Map<string, Room>();
interface Profile { username: string; games: number; wins: number; points: number; badges: string[]; recorded: string[] }
const profiles = new Map<number, Profile>();
const sockets = new Map<string, { socket: MsgSocket; code: string | null }>();
const cpuTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** Page visibility per socket (false = tab hidden / app in the background). */
const visible = new Map<string, boolean>();
const lastTurnKey = new Map<string, string>();
const lastPushAt = new Map<string, number>();
const lastReactAt = new Map<number, number>();
export interface MsgPush { title: string; body: string; url: string; tag: string }
let notifier: ((userId: number, message: MsgPush) => void) | null = null;
const PUSH_THROTTLE_MS = 30_000;
export const EMOTES = ['👍', '😂', '😬', '🔥', '👏'];
let saveFile: string | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
const CPU_DELAY_MS = 650;

function newCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let tries = 0; tries < 50; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(c)) return c;
  }
  throw new Error('No free room codes.');
}

function persist(): void {
  if (!saveFile) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      pruneRooms();
      const keep = [...rooms.values()];
      fs.mkdirSync(path.dirname(saveFile as string), { recursive: true });
      fs.writeFileSync(saveFile as string, JSON.stringify({ rooms: keep, profiles: [...profiles.entries()] }));
    } catch (err) {
      console.error('msg rooms: save failed', err);
    }
  }, 400);
}

function load(file: string): void {
  try {
    if (!fs.existsSync(file)) return;
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    const list: Room[] = Array.isArray(saved) ? saved : saved.rooms || [];
    const now = Date.now();
    for (const r of list) if (r && r.code && now - r.updated < MAX_AGE_MS) rooms.set(r.code, r);
    if (saved && Array.isArray(saved.profiles)) for (const [id, pr] of saved.profiles) profiles.set(Number(id), pr);
  } catch (err) {
    console.error('msg rooms: load failed', err);
  }
}

/** What one seat may see: no dice seed, no deck order, no hidden obstacles or others' peeks. */
export function viewFor(game: Json, seat: number): Json {
  if (!game) return null;
  const v = JSON.parse(JSON.stringify(game));
  delete v.seed; delete v.rng;
  v.deck = { length: game.deck.length };
  for (const k of Object.keys(v.obstacles)) {
    if (!v.obstacles[k].revealed) v.obstacles[k] = { revealed: false };
  }
  v.players.forEach((p: Json, i: number) => { if (i !== seat) p.peeked = {}; delete p.ai; });
  return v;
}

function roomInfo(room: Room, userId: number): Json {
  return {
    code: room.code, host: room.hostId === userId, targetScore: room.targetScore, mode: room.mode || 'points',
    seats: room.seats.map((s) => ({ kind: s.kind, name: s.name, rig: s.rig, taken: s.userId != null, you: s.userId === userId })),
    started: !!room.game,
  };
}

function seatOf(room: Room, userId: number): number {
  return room.seats.findIndex((s) => s.kind === 'human' && s.userId === userId);
}

function broadcast(room: Room, events: Json[] = []): void {
  for (const { socket, code } of sockets.values()) {
    if (code !== room.code || !socket.data.msg) continue;
    const uid = socket.data.msg.userId;
    socket.emit('msg:state', { room: roomInfo(room, uid), you: seatOf(room, uid), game: viewFor(room.game, seatOf(room, uid)), events });
  }
}

function profileFor(userId: number, username: string): Profile {
  let p = profiles.get(userId);
  if (!p) { p = { username, games: 0, wins: 0, points: 0, badges: [], recorded: [] }; profiles.set(userId, p); }
  p.username = username;
  return p;
}
/** Credit one finished game to a signed-in driver (once per game id). */
function credit(userId: number, username: string, gameId: string, won: boolean, points: number, badges: string[]): void {
  const p = profileFor(userId, username);
  if (p.recorded.includes(gameId)) return;
  p.recorded.push(gameId); if (p.recorded.length > 300) p.recorded.shift();
  p.games++; if (won) p.wins++;
  p.points += Math.max(0, Math.min(80, Math.round(points)));
  for (const b of badges) if (Data.trails.some((t: Json) => t.id === b) && !p.badges.includes(b)) p.badges.push(b);
}
function recordRoom(room: Room): void {
  const g = room.game;
  if (!g || g.phase !== 'over') return;
  room.seats.forEach((s, i) => {
    if (s.kind === 'human' && s.userId != null) credit(s.userId, s.name, 'room:' + room.code + ':' + room.created, g.winner === i, g.players[i].score, g.players[i].badges);
  });
}

function turnSeat(game: Json): number {
  if (!game || game.phase === 'over') return -1;
  return game.phase === 'setup' ? game.setupOrder[game.setupIndex] : game.turn;
}

/**
 * "Your turn" reminders through the MJ Games push service: when the turn passes to a human
 * who isn't looking at this room (no connected, visible page), send one notification.
 */
function remindTurn(room: Room): void {
  const g = room.game;
  const seat = turnSeat(g);
  if (seat < 0) { lastTurnKey.delete(room.code); return; }
  const key = g.phase + ':' + (g.round || 0) + ':' + seat;
  const prev = lastTurnKey.get(room.code);
  lastTurnKey.set(room.code, key);
  if (prev === key || !notifier) return;
  if (prev && prev.split(':')[2] === String(seat)) return;
  const s = room.seats[seat];
  if (!s || s.kind !== 'human' || s.userId == null) return;
  const watching = [...sockets.entries()].some(([id, e]) => e.code === room.code && e.socket.data.msg?.userId === s.userId && visible.get(id) !== false);
  if (watching) return;
  const throttle = s.userId + ':' + room.code;
  if (Date.now() - (lastPushAt.get(throttle) || 0) < PUSH_THROTTLE_MS) return;
  lastPushAt.set(throttle, Date.now());
  const others = room.seats.filter((_x, i) => i !== seat).map((x) => x.name).join(', ');
  notifier(s.userId, {
    title: g.phase === 'setup' ? 'Pick your starting state' : 'Your turn on the trail',
    body: `Mud, Steel & Glory, room ${room.code} with ${others}: you're up` + (g.phase === 'play' ? ` (round ${g.round}).` : '.'),
    url: 'client/games/mud-steel-glory/?room=' + room.code,
    tag: 'msg-turn-' + room.code,
  });
}

function currentIsCpu(game: Json): boolean {
  if (!game || !Array.isArray(game.players)) return false;
  const seat = game.phase === 'setup' ? game.setupOrder?.[game.setupIndex] : game.phase === 'play' ? game.turn : -1;
  return !!game.players[seat]?.cpu;
}

/** Computer turns that made no progress in a row, by room (a stuck one stops being retried). */
const cpuStalls = new Map<string, number>();
const CPU_STALL_LIMIT = 3;

/**
 * Apply one action to a room's game so that a throw inside the engine can't leave it half
 * changed: on a throw the game goes back to how it was and the throw becomes a refusal.
 */
function applySafely(room: Room, action: Json): Json {
  const before = JSON.stringify(room.game);
  try {
    return Engine.apply(room.game, action);
  } catch (err) {
    room.game = JSON.parse(before);
    console.error('msg rooms: action failed in room ' + room.code, err);
    return { ok: false, error: 'Something went wrong with that move.' };
  }
}

/** One computer step: its own choice, else the way out of what it's in (finish a roll, end the turn). */
function cpuStep(room: Room): Json {
  const g = room.game;
  const who = g.phase === 'setup' ? g.players[g.setupOrder[g.setupIndex]] : g.players[g.turn];
  let action: Json = null;
  try { action = AI.next(g, who.level || 'boss'); } catch (err) { console.error('msg rooms: computer driver failed in room ' + room.code, err); }
  let r: Json = action ? applySafely(room, action) : { ok: false };
  if (!r.ok && room.game.phase === 'setup') {
    // a start pick that failed: the first open state anyone may start in
    const st = Object.keys(Engine.data.states).find((id: string) => applySafely(room, { type: 'chooseStart', state: id }).ok);
    r = st ? { ok: true, events: [] } : r;
  }
  if (!r.ok && room.game.phase === 'play' && room.game.attempt) r = applySafely(room, { type: 'commit' });
  if (!r.ok && room.game.phase === 'play') r = applySafely(room, { type: 'endTurn' });
  return r;
}

function scheduleCpu(room: Room): void {
  if (cpuTimers.has(room.code) || !currentIsCpu(room.game)) return;
  if ((cpuStalls.get(room.code) || 0) >= CPU_STALL_LIMIT) return;
  const t = setTimeout(() => {
    cpuTimers.delete(room.code);
    // A computer turn must never take the server down (both games share it): any failure here
    // is logged, and a computer that can't move after a few tries is left until someone acts.
    try {
      if (!currentIsCpu(room.game)) return;
      const r = cpuStep(room);
      if (r.ok) cpuStalls.delete(room.code);
      else {
        const n = (cpuStalls.get(room.code) || 0) + 1;
        cpuStalls.set(room.code, n);
        if (n >= CPU_STALL_LIMIT) console.error('msg rooms: computer driver stuck in room ' + room.code + '; waiting for a player');
      }
      room.updated = Date.now();
      recordRoom(room);
      broadcast(room, r.ok ? r.events : []);
      remindTurn(room);
      persist();
      scheduleCpu(room);
    } catch (err) {
      console.error('msg rooms: computer turn failed in room ' + room.code, err);
    }
  }, CPU_DELAY_MS);
  cpuTimers.set(room.code, t);
}

/** Forget rooms nobody has touched in MAX_AGE_MS (the save file already leaves them out). */
function pruneRooms(now = Date.now()): void {
  for (const [code, r] of rooms) {
    if (now - r.updated < MAX_AGE_MS) continue;
    rooms.delete(code);
    const t = cpuTimers.get(code);
    if (t) clearTimeout(t);
    cpuTimers.delete(code); cpuStalls.delete(code); lastTurnKey.delete(code);
    for (const k of [...lastPushAt.keys()]) if (k.endsWith(':' + code)) lastPushAt.delete(k);
    for (const e of sockets.values()) if (e.code === code) e.code = null;
  }
}

function cleanName(s: unknown, fallback: string): string {
  const n = typeof s === 'string' ? s.replace(/[^\p{L}\p{N} '._-]/gu, '').trim().slice(0, 16) : '';
  return n || fallback;
}
function cleanRig(s: unknown, fallback: string): string {
  return Data.rigs.some((r: Json) => r.id === s) ? (s as string) : fallback;
}

export function handleMsg(socket: MsgSocket, event: string, payload: Json): Json {
  const auth = socket.data.msg;
  if (!auth) return { error: 'Sign in to play online.' };
  const entry = sockets.get(socket.id);
  const room = payload && typeof payload.code === 'string' ? rooms.get(payload.code.toUpperCase()) : undefined;
  switch (event) {
    case 'create': {
      const seatsIn = Array.isArray(payload?.seats) ? payload.seats.slice(0, 4) : [{ kind: 'human' }, { kind: 'human' }];
      if (seatsIn.length < 2) return { error: 'Pick 2 to 4 drivers.' };
      const code = newCode();
      const seats: Seat[] = seatsIn.map((raw: Json, i: number) => {
        // A seat that isn't an object (null, a string) is an open human seat, not a crash.
        const s: Json = raw && typeof raw === 'object' ? raw : {};
        const kind = s.kind === 'weekend' || s.kind === 'boss' ? s.kind : 'human';
        return {
          kind, userId: i === 0 ? auth.userId : null,
          name: i === 0 ? auth.username : kind === 'human' ? 'Open seat' : cleanName(s.name, 'Computer ' + i),
          rig: cleanRig(s.rig, Data.rigs[i % Data.rigs.length].id),
        };
      });
      seats[0].kind = 'human';
      const ts = Number(payload?.targetScore);
      const r: Room = { code, hostId: auth.userId, seats, targetScore: ts >= 10 && ts <= 80 ? Math.round(ts) : null, mode: payload?.mode === 'expedition' ? 'expedition' : 'points', game: null, created: Date.now(), updated: Date.now() };
      rooms.set(code, r);
      if (entry) entry.code = code;
      persist();
      broadcast(r);
      return { ok: true, code };
    }
    case 'join': {
      if (!room) return { error: 'No room with that code.' };
      if (seatOf(room, auth.userId) < 0) {
        if (room.game) { if (entry) entry.code = room.code; cpuStalls.delete(room.code); broadcast(room); return { ok: true, watching: true }; }
        // A full lobby is refused before this socket follows the room: it must not get that
        // room's lobby, or its game when it starts, after being told it's full.
        const open = room.seats.findIndex((s) => s.kind === 'human' && s.userId == null);
        if (open < 0) return { error: 'That room is full.' };
        room.seats[open].userId = auth.userId;
        room.seats[open].name = auth.username;
        room.updated = Date.now();
        persist();
      }
      if (entry) entry.code = room.code;
      cpuStalls.delete(room.code); // someone came back: a stuck computer may try again
      broadcast(room);
      scheduleCpu(room);
      return { ok: true, code: room.code };
    }
    case 'rig': {
      if (!room) return { error: 'No room with that code.' };
      if (room.game) return { error: 'The game has started.' };
      const i = seatOf(room, auth.userId);
      if (i < 0) return { error: 'You are not in this room.' };
      room.seats[i].rig = cleanRig(payload.rig, room.seats[i].rig);
      persist(); broadcast(room);
      return { ok: true };
    }
    case 'start': {
      if (!room) return { error: 'No room with that code.' };
      if (room.hostId !== auth.userId) return { error: 'Only the host can start.' };
      if (room.game) return { error: 'Already started.' };
      if (room.seats.some((s) => s.kind === 'human' && s.userId == null)) return { error: 'Waiting for every seat to be filled.' };
      room.game = Engine.create({
        targetScore: room.targetScore || undefined,
        mode: room.mode || 'points',
        // Owner, 2026-12-22: the quick game's first mover is drawn at random.
        first: (room.mode || 'points') === 'points' ? (firstSeatForTests ?? 'random') : undefined,
        players: room.seats.map((s) => ({ name: s.name, rig: s.rig, cpu: s.kind !== 'human', level: s.kind === 'human' ? null : s.kind })),
      });
      room.updated = Date.now();
      persist(); broadcast(room, [{ type: 'started' }]);
      remindTurn(room);
      scheduleCpu(room);
      return { ok: true };
    }
    case 'act': {
      if (!room || !room.game) return { error: 'No game in progress.' };
      const seat = seatOf(room, auth.userId);
      if (seat < 0) return { error: 'You are watching this game.' };
      const g = room.game;
      const turnSeat = g.phase === 'setup' ? g.setupOrder[g.setupIndex] : g.turn;
      if (turnSeat !== seat) return { error: "It's not your turn." };
      const action = Object.assign({}, payload.action || {}, { player: seat });
      const r = applySafely(room, action);
      if (!r.ok) return { error: r.error };
      lastPushAt.delete(auth.userId + ':' + room.code); // they're back, so the next turn may remind them again
      cpuStalls.delete(room.code); // the game moved on: a stuck computer may try again
      room.updated = Date.now();
      recordRoom(room);
      persist(); broadcast(room, r.events);
      remindTurn(room);
      scheduleCpu(room);
      return { ok: true };
    }
    case 'mine': {
      const list = [...rooms.values()].filter((r) => seatOf(r, auth.userId) >= 0)
        .sort((a, b) => b.updated - a.updated).slice(0, 10)
        .map((r) => ({ code: r.code, started: !!r.game, over: r.game?.phase === 'over', names: r.seats.map((s) => s.name), yourTurn: !!r.game && r.game.phase !== 'over' && (r.game.phase === 'setup' ? r.game.setupOrder[r.game.setupIndex] : r.game.turn) === seatOf(r, auth.userId) }));
      return { ok: true, rooms: list };
    }
    case 'profile': {
      const p = profiles.get(auth.userId);
      return { ok: true, profile: p ? { games: p.games, wins: p.wins, points: p.points, badges: p.badges } : { games: 0, wins: 0, points: 0, badges: [] } };
    }
    case 'record': {
      // A solo game finished on this device (the signed-in player is seat 0's human).
      const id = typeof payload.id === 'string' ? payload.id.slice(0, 40) : '';
      if (!id) return { error: 'Missing game id.' };
      credit(auth.userId, auth.username, 'local:' + id, !!payload.won, Number(payload.points) || 0, Array.isArray(payload.badges) ? payload.badges.slice(0, 40) : []);
      persist();
      return { ok: true };
    }
    case 'react': {
      // Quick reactions: one of five emotes, shown to everyone in the room. One a second per driver.
      if (!room || !room.game) return { error: 'No game in progress.' };
      const seat = seatOf(room, auth.userId);
      if (seat < 0) return { error: 'You are watching this game.' };
      const emote = Number(payload.emote);
      if (!Number.isInteger(emote) || emote < 0 || emote >= EMOTES.length) return { error: 'Unknown reaction.' };
      const now = Date.now();
      if (now - (lastReactAt.get(auth.userId) || 0) < 1000) return { error: 'Easy on the horn.' };
      lastReactAt.set(auth.userId, now);
      for (const { socket: s, code } of sockets.values()) if (code === room.code) s.emit('msg:react', { seat, emote });
      return { ok: true };
    }
    case 'visible': {
      visible.set(socket.id, payload.visible !== false);
      return { ok: true };
    }
    case 'leave': {
      if (entry) entry.code = null;
      return { ok: true };
    }
  }
  return { error: 'Unknown request.' };
}

/** Wire the namespace. `verify` turns a sign-in token into the user (throws when invalid). */
export function attachMsgRooms(nsp: MsgNamespace, verify: (token: string) => MsgAuth, file?: string, notify?: (userId: number, message: MsgPush) => void): void {
  saveFile = file || null;
  notifier = notify || null;
  if (saveFile) load(saveFile);
  nsp.use((socket, next) => {
    const token = socket.handshake.auth && typeof socket.handshake.auth.token === 'string' ? socket.handshake.auth.token : '';
    try {
      socket.data.msg = verify(token);
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });
  nsp.on('connection', (socket) => {
    sockets.set(socket.id, { socket, code: null });
    for (const ev of ['create', 'join', 'rig', 'start', 'act', 'mine', 'profile', 'record', 'react', 'visible', 'leave']) {
      socket.on('msg:' + ev, (payload: Json, reply?: (res: Json) => void) => {
        let res: Json;
        try { res = handleMsg(socket, ev, payload || {}); } catch (err) { res = { error: err instanceof Error ? err.message : 'Something went wrong.' }; }
        if (typeof reply === 'function') reply(res);
        else if (res && res.error) socket.emit('msg:error', res.error);
      });
    }
    socket.on('disconnect', () => { sockets.delete(socket.id); visible.delete(socket.id); });
  });
  for (const r of rooms.values()) {
    try { scheduleCpu(r); } catch (err) { console.error('msg rooms: saved room ' + r.code + ' could not resume', err); }
  }
}

/** Tests only. */
/** Tests script a fixed turn order: pass a seat to make it move first, null for the real random draw. */
let firstSeatForTests: number | null = null;
export function setFirstSeatForTests(seat: number | null): void { firstSeatForTests = seat; }

export function resetMsgRoomsForTests(): void {
  rooms.clear(); sockets.clear(); profiles.clear();
  visible.clear(); lastTurnKey.clear(); lastPushAt.clear(); lastReactAt.clear(); notifier = null;
  for (const t of cpuTimers.values()) clearTimeout(t);
  cpuTimers.clear(); cpuStalls.clear();
}

/** Tests only: a room as the server holds it (hidden information included), and the pruning. */
export function roomForTests(code: string): Room | undefined {
  return rooms.get(code);
}
export function pruneRoomsForTests(now: number): void {
  pruneRooms(now);
}
