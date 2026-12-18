// Rules audit: aircraft sorties, step by step. An aircraft's turn is a chain (take off from a
// carrier, fly, strike, fly on, land, strike again), and every link sets the aircraft's state:
// where it is, whether it is aboard (`dockedOnCarrierId`), actions used, the move it has left,
// whether it is spent (`hasActed`). The offline engine (vs computer, `executeCpuAction` into
// 14-local-engine.js) and the server (online, the message the client sends, into the room) must
// leave every unit the same after each link, with the dice fixed, or a sortie that is legal in one
// becomes stuck or extra-long in the other. Boards: carriers (some full), battleships and
// amphibious ships carrying helicopters, planes, drones, F-35s, F-22s, B-2s, helicopters with SEALs
// and marines aboard, airborne and docked, part-flown, against cruisers (interceptors), F-22s and
// ships. Each board runs one sortie chain of up to 6 links, picked at random from what the
// computer lists for player 1's aircraft, at a hit roll and a miss roll.
// Run: node tests/e2e/aircraft-parity.mjs   ("Aircraft parity check passed.")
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
const client = connect('s1', 9331, 'aircraft-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');

const AIR = ['plane', 'drone', 'f35', 'f22', 'helicopter', 'stealth_bomber'];
const SHIPS = ['destroyer', 'cruiser', 'frigate', 'submarine', 'battleship', 'amphibious', 'swcc', 'carrier'];
let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3231));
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
const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const islands = [];
  for (let i = 0; i < 8; i += 1) {
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: rand() < 0.4 ? pick([1, 2]) : null, hasDock: false, hasTower: false,
      storedResources: 0, cells: [{ row: r, col: c }] });
  }
  const isLand = (r, c) => grid[r][c] === 1;
  const owners = rand() < 0.3 ? [1, 2, 3] : [1, 2];
  const teams = owners.length === 3 && rand() < 0.5 ? { teams: { 1: 1, 2: 2, 3: 1 } } : {};
  const units = [];
  const water = (near, spread = 1) => {
    for (let tries = 0; tries < 40; tries += 1) {
      const r = near ? Math.min(SIZE - 1, Math.max(0, near.row + Math.floor(rand() * (2 * spread + 1)) - spread)) : 2 + Math.floor(rand() * 8);
      const c = near ? Math.min(SIZE - 1, Math.max(0, near.col + Math.floor(rand() * (2 * spread + 1)) - spread)) : 2 + Math.floor(rand() * 8);
      if (!isLand(r, c)) return { row: r, col: c };
    }
    return null;
  };
  // Player 1's carriers with aircraft aboard (sometimes nearly full).
  const carriers = [];
  const nCarriers = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < nCarriers; i += 1) {
    const at = water(null);
    if (!at) continue;
    const cv = unit('carrier', 1, at.row, at.col);
    units.push(cv); carriers.push(cv);
    const aboard = rand() < 0.3 ? 8 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 3);
    for (let k = 0; k < aboard; k += 1) {
      units.push(unit(pick(['plane', 'f35', 'helicopter', 'plane']), 1, cv.row, cv.col, { dockedOnCarrierId: cv.id }));
    }
  }
  // Helicopters aboard battleships / amphibious ships / destroyers.
  if (rand() < 0.5) {
    const at = water(null);
    if (at) {
      const host = unit(pick(['battleship', 'amphibious', 'destroyer']), 1, at.row, at.col);
      units.push(host, unit('helicopter', 1, at.row, at.col, { dockedOnCarrierId: host.id }));
    }
  }
  // Airborne aircraft, some part-flown.
  const nAir = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < nAir; i += 1) {
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    const a = unit(pick(AIR), 1, r, c);
    const roll = rand();
    if (roll < 0.2) { a.aircraftActionsUsed = 1; a.aircraftActionStage = 'moved'; a.remainingMove = Math.floor(rand() * 4); }
    else if (roll < 0.35) { a.aircraftActionsUsed = 1; a.aircraftActionStage = 'attacked'; a.remainingMove = 1 + Math.floor(rand() * 5); }
    if (a.type === 'helicopter' && rand() < 0.4) {
      const passenger = unit(pick(['seal', 'marine']), 1, r, c, { transportedByUnitId: a.id });
      if (passenger.type === 'seal') a.carryingSealTeamId = passenger.id; else a.carryingMarineIds = [passenger.id];
      units.push(passenger);
    }
    if (a.type === 'stealth_bomber' && rand() < 0.5) a.flareLoaded = false;
    units.push(a);
  }
  // Enemies around: interceptors, fighters, ships, aircraft.
  const nEnemy = 6 + Math.floor(rand() * 6);
  for (let i = 0; i < nEnemy; i += 1) {
    const owner = pick(owners.filter((o) => o !== 1));
    const type = rand() < 0.3 ? pick(['cruiser', 'f22', 'cruiser']) : rand() < 0.5 ? pick(AIR) : pick(SHIPS);
    const allowed = engine.unitRules[type].terrainAllowed;
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
    const e = unit(type, owner, r, c);
    if (rand() < 0.3) e.hp = 1;
    units.push(e);
    if (type === 'carrier' && rand() < 0.5) units.push(unit('destroyer', owner, r, c));
  }
  for (let i = 0; i < 3; i += 1) {
    const at = water(null);
    if (at) units.push(unit(pick(SHIPS.slice(0, 5)), 1, at.row, at.col));
  }
  if (!units.some((u) => u.owner === 1 && u.type === 'carrier')) units.push(unit('carrier', 1, 0, 0));
  units.push(unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: 5 }; });
  boards.push({ ...base, ...teams, objectiveMode: 'carrier_elimination', grid, units, islands, flags: [], droppedResources: [],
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

const FIELDS = ['row', 'col', 'hp', 'owner', 'dockedOnCarrierId', 'transportedByUnitId', 'hasActed', 'remainingMove',
  'aircraftActionsUsed', 'aircraftActionStage', 'attackedThisTurn', 'movedThisTurn', 'flareLoaded', 'carryingSealTeamId', 'submerged'];
const norm = (v) => (v === null || v === undefined || v === false ? undefined : v);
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
  if (norm(off.winner) !== norm(on.winner)) out.push(`winner: offline ${off.winner}, online ${on.winner}`);
  return out;
};

const failures = [];
const tally = {};
let links = 0;
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type} ${who ? `${who.type}${who.dockedOnCarrierId ? '(aboard)' : ''}[used ${who.aircraftActionsUsed || 0}, move ${who.remainingMove ?? '-'}]@${who.row},${who.col}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`
    + `${a.targetRow !== undefined ? ` -> ${a.targetRow},${a.targetCol}` : ''}`;
};

// One browser call: list player 1's aircraft actions and play one offline and as its online message.
async function step(state, choice, roll) {
  return page.evaluate(({ state, choice, roll }) => window.__nw.run(`(() => {
    const state = ${JSON.stringify(state)};
    const real = { showToast, applyLocalResolvedState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState, random: Math.random };
    let toast = null; let applied = null; let sent = null;
    showToast = (m) => { toast = m; };
    applyLocalResolvedState = (s) => { applied = s; };
    try {
      currentGameState = JSON.parse(JSON.stringify(state));
      localPlayerNumber = 1;
      const byId = new Map(currentGameState.units.map((u) => [u.id, u]));
      const actorOf = (a) => byId.get(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
      const actions = getLegalActionPhaseActions(currentGameState, 1).filter((a) => actorOf(a)?.isAircraft);
      if (!actions.length) return { none: true };
      // Half the links strike (attacks, specials, drops) when one is on offer, so they come up.
      const strikes = actions.filter((a) => a.type !== 'move' && a.type !== 'move_convoy');
      const pool = strikes.length && ${choice} < 0.5 ? strikes : actions;
      const action = pool[Math.floor(((${choice} * 7919) % 1) * pool.length)];
      currentGameState = JSON.parse(JSON.stringify(state));
      Math.random = () => ${roll};
      let offline;
      try {
        executeCpuAction(action);
        offline = applied ? { state: JSON.parse(JSON.stringify(applied)) } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; }
      Math.random = real.random;
      currentGameState = JSON.parse(JSON.stringify(state));
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      try { executeCpuAction(action); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      return { action, offline, sent };
    } finally {
      Math.random = real.random;
      showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
      localPlayerNumber = real.localPlayerNumber; currentGameState = real.currentGameState;
    }
  })()`), { state, choice, roll });
}

for (let bi = 0; bi < boards.length; bi += 1) {
  for (const roll of [0.02, 0.97]) {
    let state = JSON.parse(JSON.stringify(boards[bi]));
    const label = `board ${bi} roll ${roll}`;
    for (let l = 0; l < LINKS; l += 1) {
      const r = await step(state, rand(), roll);
      if (r.none) break;
      links += 1;
      const t = (tally[r.action.type] ||= { n: 0, bad: 0 });
      t.n += 1;
      const online = r.sent ? serverApply(state, r.sent, roll) : { error: '(no message sent)' };
      const what = describe(state, r.action);
      if (r.offline.error || online.error) {
        if (r.offline.error) failures.push(`${label} link ${l}: offline refuses ${what}: ${r.offline.error}`);
        if (online.error) failures.push(`${label} link ${l}: online refuses ${what} (${r.sent?.[0]}): ${online.error}`);
        t.bad += 1;
        break;
      }
      const d = diffStates(r.offline.state, online.state);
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
  console.log(`Aircraft parity check FAILED (${failures.length} problems, ${links} links on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`Aircraft parity check passed. (${boards.length} boards, ${links} links: ${summary})`);
process.exit(0);
