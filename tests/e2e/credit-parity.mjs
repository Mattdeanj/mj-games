// Rules audit: combat credit and veteran dice, offline and online. A unit's kills earn it extra
// attack dice (+1 at 3 kills, +2 at 6: getVeteranDiceBonus in shared/naval-extras.js), so every
// path that sinks something must credit the same unit with the same kills and damage in the
// offline engine (14-local-engine.js, credit applied by applyLocalResolvedState) and the server
// (the client's message into the room): gun attacks (with return fire), torpedoes, Tomahawks,
// special weapons, ramming, boarding and Auto Attack. Units start one kill short of a pennant so
// the extra die shows up in later links. A second rule is checked in both: every unit sunk by
// the action is somebody's kill (a rammer that sinks itself excepted).
// Run: node tests/e2e/credit-parity.mjs   ("Credit parity check passed.")
// BOARDS=200 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 120);
const LINKS = Number(process.env.LINKS || 6);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

function createFakeIo() {
  let onConnection = () => {};
  const io = {
    on: (event, handler) => { if (event === 'connection') onConnection = handler; },
    rooms: new Set(),
    to: (target) => ({ emit: () => { if (!io.sockets.sockets.has(target)) io.rooms.add(target); } }),
    sockets: { sockets: new Map() },
  };
  const connect = (id, userId, username) => {
    const handlers = new Map();
    const emitted = [];
    const socket = { id, userId, username, data: {}, handshake: { auth: {} }, on: (e, h) => handlers.set(e, h),
      emit: (e, p) => emitted.push([e, p]), join: () => {}, leave: () => {}, io };
    io.sockets.sockets.set(id, socket);
    onConnection(socket);
    return { send: (e, p) => handlers.get(e)?.(p), emitted };
  };
  return { io, connect };
}
const { io, connect } = createFakeIo();
attachRoomManager(io);
const client = connect('s1', 9332, 'credit-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');


const SHIPS = ['destroyer', 'cruiser', 'frigate', 'submarine', 'battleship', 'amphibious', 'swcc', 'carrier'];
const AIR = ['plane', 'drone', 'f35', 'f22', 'helicopter', 'stealth_bomber'];
let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3233));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = [];
  return JSON.parse(JSON.stringify(s));
})()`));

const YARDS = [{ player: 1, row: 1, col: 1 }, { player: 2, row: SIZE - 2, col: SIZE - 2 }, { player: 3, row: 1, col: SIZE - 2 }];
const VET = [0, 0, 2, 5];
const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const owners = rand() < 0.3 ? [1, 2, 3] : [1, 2];
  const units = [];
  const clamp = (v) => Math.min(SIZE - 1, Math.max(0, v));
  const centre = { row: 5 + Math.floor(rand() * 2), col: 5 + Math.floor(rand() * 2) };
  const near = (spread) => ({ row: clamp(centre.row + Math.floor(rand() * (2 * spread + 1)) - spread), col: clamp(centre.col + Math.floor(rand() * (2 * spread + 1)) - spread) });
  const n1 = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < n1; i += 1) {
    const at = near(2);
    const u = unit(rand() < 0.7 ? pick(SHIPS) : pick(AIR), 1, at.row, at.col, { kills: pick(VET) });
    if (rand() < 0.4) u.torpedoLoaded = true;
    if (rand() < 0.4) { u.tomahawkCharges = 1; u.tomahawkLoaded = true; }
    if (rand() < 0.2) u.hp = 1;
    units.push(u);
  }
  const enemyOwners = owners.filter((o) => o !== 1);
  const nGroups = 3 + Math.floor(rand() * 4);
  for (let g = 0; g < nGroups; g += 1) {
    const owner = pick(enemyOwners);
    const at = near(3);
    const types = rand() < 0.3 ? ['carrier', 'destroyer'] : [pick(SHIPS), ...(rand() < 0.5 ? [rand() < 0.7 ? pick(SHIPS) : pick(AIR)] : [])];
    types.forEach((type) => {
      const e = unit(type, owner, at.row, at.col, { kills: pick(VET) });
      if (rand() < 0.5) e.hp = 1;
      units.push(e);
    });
  }
  if (!units.some((u) => u.owner === 1 && u.type === 'carrier')) units.push(unit('carrier', 1, 0, 0));
  units.push(unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: 5 }; });
  boards.push({ ...base, objectiveMode: 'carrier_elimination', grid: Array.from({ length: SIZE }, () => Array(SIZE).fill(0)), units, islands: [], flags: [], droppedResources: [],
    shipyards: YARDS.filter((y) => owners.includes(y.player)), players, activePlayer: 1, phase: 'action' });
}

const room = () => getRoomRecordForTests(roomId);
const serverApply = (state, [event, payload], roll) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  client.emitted.length = 0;
  const real = Math.random; Math.random = () => roll;
  try { client.send(event, payload); } finally { Math.random = real; }
  const error = client.emitted.find(([e]) => e === 'game_error');
  if (error) return { error: error[1].message };
  return { state: JSON.parse(JSON.stringify(room().state)) };
};

const FIELDS = ['row', 'col', 'hp', 'owner', 'kills', 'damageDealt', 'killMarks', 'hasActed', 'attackedThisTurn'];
const norm = (v) => (v === null || v === undefined || v === false || v === 0 || (Array.isArray(v) && !v.length) ? undefined : v);
const diffStates = (off, on) => {
  const out = [];
  const onById = new Map(on.units.map((u) => [u.id, u]));
  const offIds = new Set(off.units.map((u) => u.id));
  off.units.forEach((u) => {
    const v = onById.get(u.id);
    if (!v) { out.push(`${u.type} ${u.id} gone online only`); return; }
    FIELDS.forEach((f) => {
      if (JSON.stringify(norm(u[f])) !== JSON.stringify(norm(v[f]))) out.push(`P${u.owner} ${u.type} ${u.id}.${f}: offline ${JSON.stringify(u[f])}, online ${JSON.stringify(v[f])}`);
    });
  });
  on.units.forEach((u) => { if (!offIds.has(u.id)) out.push(`${u.type} ${u.id} gone offline only`); });
  if (JSON.stringify(norm(off.attackCredits)) !== JSON.stringify(norm(on.attackCredits))) out.push('attackCredits left over differ');
  if (off.attackCredits && Object.keys(off.attackCredits).length) out.push('offline leaves uncredited attackCredits in the state');
  if (on.attackCredits && Object.keys(on.attackCredits).length) out.push('online leaves uncredited attackCredits in the state');
  return out;
};
// Every unit the action sank is somebody's kill (a rammer that sank itself excepted).
const lostKills = (before, after, action, side) => {
  const afterIds = new Set(after.units.map((u) => u.id));
  const sunk = before.units.filter((u) => u.hp > 0 && u.type !== 'mine' && !afterIds.has(u.id)
    && !(action.type === 'ram' && u.id === action.unitId));
  // A kill can't be kept by a unit that sank in the same action (a rammer, or a lone attacker
  // sunk by return fire): leave those actions out.
  const actorIds = [action.unitId, action.attackerId, action.actorId, ...(action.attackerIds || [])].filter(Boolean);
  if (actorIds.some((id) => !afterIds.has(id))) return [];
  if (action.type === 'auto_attack' && before.units.some((u) => u.owner === before.activePlayer && !afterIds.has(u.id))) return [];
  const beforeById = new Map(before.units.map((u) => [u.id, u]));
  const gained = after.units.reduce((n, u) => n + Math.max(0, (u.kills || 0) - (beforeById.get(u.id)?.kills || 0)), 0);
  if (process.env.DEBUG && sunk.length !== gained) console.log(side, after.units.filter((u) => (u.kills || 0) !== (beforeById.get(u.id)?.kills || 0)).map((u) => `${u.id} P${u.owner} ${u.type} ${beforeById.get(u.id)?.kills || 0}->${u.kills} hp ${beforeById.get(u.id)?.hp}->${u.hp}`), sunk.map((u) => u.id));
  return sunk.length !== gained ? [`${side}: ${sunk.length} unit(s) sunk (${sunk.map((u) => `P${u.owner} ${u.type}`).join(', ')}) but ${gained} kill(s) credited`] : [];
};

const failures = [];
const tally = {};
let links = 0;
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || a.rammerId || a.marineId || (a.attackerIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type} ${who ? `P${who.owner} ${who.type}(k${who.kills || 0})@${who.row},${who.col}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(k${tgt.kills || 0})@${tgt.row},${tgt.col}` : ''}`;
};
const COMBAT = new Set(['attack', 'fire_torpedo', 'fire_tomahawk', 'fire_special', 'ram', 'board']);

async function step(state, choice, roll) {
  return page.evaluate(({ state, choice, roll }) => window.__nw.run(`(() => {
    const state = ${JSON.stringify(state)};
    const real = { showToast, applyLocalResolvedState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState, random: Math.random };
    let toast = null; let applied = null; let sent = null;
    showToast = (m) => { toast = m; };
    // The credit step of applyLocalResolvedState, without rendering.
    applyLocalResolvedState = (s, o = {}) => { if (o.credit) NavalExtras.creditCombat(o.previousState || currentGameState, s, o.credit); applied = s; };
    try {
      currentGameState = JSON.parse(JSON.stringify(state));
      localPlayerNumber = 1;
      const s = currentGameState;
      const COMBAT = new Set(["attack", "fire_torpedo", "fire_tomahawk", "fire_special", "ram", "board"]);
      const pool = getLegalActionPhaseActions(s, 1).filter((a) => COMBAT.has(a.type));
      const auto = getAutoAttackers(s, 1, new Set()).length > 0;
      if (!pool.length && !auto) return { none: true };
      const action = auto && (${choice} < 0.2 || !pool.length) ? { type: 'auto_attack' } : pool[Math.floor(((${choice} * 7919) % 1) * pool.length)];
      const run = () => {
        if (action.type === 'auto_attack') {
          if (isLocalMode()) applyLocalAutoAttack();
          else ensureSocket().emit('auto_attack', { targetedUnitIds: [] });
        } else executeCpuAction(action);
      };
      Math.random = () => ${roll};
      let offline;
      try {
        run();
        offline = applied ? { state: JSON.parse(JSON.stringify(applied)) } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; }
      Math.random = real.random;
      currentGameState = JSON.parse(JSON.stringify(state));
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      try { run(); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      return { action, offline, sent };
    } finally {
      Math.random = real.random;
      showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
      localPlayerNumber = real.localPlayerNumber; currentGameState = real.currentGameState;
    }
  })()`), { state, choice, roll });
}

for (let bi = 0; bi < boards.length; bi += 1) {
  for (const roll of [0.02, 0.5, 0.97]) {
    let state = JSON.parse(JSON.stringify(boards[bi]));
    const label = `board ${bi} roll ${roll}`;
    for (let l = 0; l < LINKS; l += 1) {
      const r = await step(state, rand(), roll);
      if (r.none) break;
      links += 1;
      const key = r.action.type;
      const t = (tally[key] ||= { n: 0, bad: 0, kills: 0 });
      t.n += 1;
      const online = r.sent ? serverApply(state, r.sent, roll) : { error: '(no message sent)' };
      const what = describe(state, r.action);
      if (r.offline.error || online.error) {
        if (r.offline.error) failures.push(`${label} link ${l}: offline refuses ${what}: ${r.offline.error}`);
        if (online.error) failures.push(`${label} link ${l}: online refuses ${what} (${r.sent?.[0]}): ${online.error}`);
        t.bad += 1;
        break;
      }
      t.kills += state.units.length - r.offline.state.units.length > 0 ? 1 : 0;
      const d = [...diffStates(r.offline.state, online.state),
        ...lostKills(state, r.offline.state, r.action, 'offline'), ...lostKills(state, online.state, r.action, 'online')];
      if (d.length) { t.bad += 1; failures.push(`${label} link ${l}: ${what}\n    ${d.slice(0, 6).join('\n    ')}`); }
      state = r.offline.state;
      if (state.winner) break;
    }
  }
}

await browser.close();
server.close();
const summary = Object.entries(tally).map(([k, v]) => `${k} ${v.n}${v.bad ? ` (${v.bad} differ)` : ''}`).join(', ');
if (failures.length) {
  console.log(failures.slice(0, 30).join('\n'));
  console.log(`Credit parity check FAILED (${failures.length} problems, ${links} links on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`Credit parity check passed. (${boards.length} boards, ${links} links: ${summary})`);
process.exit(0);
