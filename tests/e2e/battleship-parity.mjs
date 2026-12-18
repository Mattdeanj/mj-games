// Rules audit: battleship fire patterns, submarine dives and radar switches, step by step. The
// battleship's four patterns (Unit: 3 dice on one target; Vertical / Horizontal: 1 die on the
// target and 1 on a random unit above and below / left and right; Convoy: 1 die each on up to 3
// units on a stacked tile), a submarine diving or surfacing (gives up its attack), and a surface
// ship switching its radar (once a turn) are offered by the action panel, not the computer's list,
// so the other audits never played them. Each board runs a chain of up to 6 of them, mixed with
// those ships' moves, attacks and torpedoes, at a miss, a middle and a hit roll. After every link
// the offline engine (14-local-engine.js) and the server (the message the client sends, into the
// room) must leave every unit the same, and the escort rule must hold in both: a non-destroyer on
// a tile with its own side's destroyers loses no hit points while one of them is still afloat.
// Run: node tests/e2e/battleship-parity.mjs   ("Battleship parity check passed.")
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
const client = connect('s1', 9332, 'battleship-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');

const SHIPS = ['destroyer', 'cruiser', 'frigate', 'submarine', 'battleship', 'amphibious', 'swcc', 'carrier'];
const AIR = ['plane', 'drone', 'f35', 'helicopter'];
let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3232));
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
  for (let i = 0; i < 6; i += 1) {
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: rand() < 0.4 ? pick([1, 2]) : null, hasDock: false, hasTower: rand() < 0.2,
      storedResources: 0, cells: [{ row: r, col: c }] });
  }
  const isLand = (r, c) => grid[r]?.[c] === 1;
  const owners = rand() < 0.3 ? [1, 2, 3] : [1, 2];
  const teams = owners.length === 3 && rand() < 0.5 ? { teams: { 1: 1, 2: 2, 3: 1 } } : {};
  const units = [];
  const clamp = (v) => Math.min(SIZE - 1, Math.max(0, v));
  const near = (at, spread) => ({ row: clamp(at.row + Math.floor(rand() * (2 * spread + 1)) - spread), col: clamp(at.col + Math.floor(rand() * (2 * spread + 1)) - spread) });
  const waterNear = (at, spread) => { for (let t = 0; t < 30; t += 1) { const p = near(at, spread); if (!isLand(p.row, p.col)) return p; } return null; };
  const centre = { row: 5 + Math.floor(rand() * 2), col: 5 + Math.floor(rand() * 2) };
  // Player 1: battleships (some hurt or part-used), submarines (some down), radar ships (some dark).
  const nBb = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < nBb; i += 1) {
    const at = waterNear(centre, 3); if (!at) continue;
    const bb = unit('battleship', 1, at.row, at.col);
    if (rand() < 0.25) bb.hp = 1 + Math.floor(rand() * (bb.maxHp - 1));
    if (rand() < 0.2) { bb.movedThisTurn = true; bb.remainingMove = 0; }
    if (rand() < 0.15) bb.radarOn = false;
    units.push(bb);
  }
  for (let i = 0; i < 1 + Math.floor(rand() * 2); i += 1) {
    const at = waterNear(centre, 3); if (!at) continue;
    const sub = unit('submarine', 1, at.row, at.col);
    if (rand() < 0.4) sub.submerged = true;
    if (rand() < 0.15) sub.movedThisTurn = true;
    if (rand() < 0.1) sub.attackedThisTurn = true;
    units.push(sub);
  }
  for (let i = 0; i < 2; i += 1) {
    const at = waterNear(centre, 4); if (!at) continue;
    const ship = unit(pick(['destroyer', 'cruiser', 'frigate', 'carrier', 'amphibious']), 1, at.row, at.col);
    if (rand() < 0.3) ship.radarOn = false;
    if (rand() < 0.2) ship.radarSwitchTurnKey = `${base.turn}:1`;
    units.push(ship);
  }
  // Enemies: lines and stacks in reach, carriers with escorts, aircraft overhead.
  const enemyOwners = owners.filter((o) => o !== 1);
  const nGroups = 3 + Math.floor(rand() * 4);
  for (let g = 0; g < nGroups; g += 1) {
    const owner = pick(enemyOwners);
    const at = waterNear(centre, 3); if (!at) continue;
    const roll = rand();
    let types;
    if (roll < 0.3) types = ['carrier', 'destroyer', ...(rand() < 0.4 ? ['destroyer'] : [])];
    else if (roll < 0.55) types = [pick(SHIPS), pick(SHIPS), ...(rand() < 0.5 ? [pick(SHIPS)] : [])];
    else if (roll < 0.7) types = [pick(SHIPS), pick(AIR)];
    else types = [pick(SHIPS)];
    types.slice(0, 3).forEach((type) => {
      const e = unit(type, owner, at.row, at.col);
      if (type === 'submarine' && rand() < 0.4) e.submerged = true;
      if (rand() < 0.3) e.hp = 1;
      if (rand() < 0.2 && !e.isAircraft) e.flareLoaded = true;
      units.push(e);
    });
    // A neighbour above/below or left/right for the line patterns.
    if (rand() < 0.6) {
      const side = pick([[-1, 0], [1, 0], [0, -1], [0, 1]]);
      const r = clamp(at.row + side[0]); const c = clamp(at.col + side[1]);
      const type = isLand(r, c) ? 'marine' : pick([...SHIPS, ...AIR]);
      const e = unit(type, pick(owners), r, c);
      units.push(e);
      if (type === 'carrier' && rand() < 0.6) units.push(unit('destroyer', e.owner, r, c));
    }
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
  'attackedThisTurn', 'movedThisTurn', 'flareLoaded', 'submerged', 'radarOn', 'radarSwitchTurnKey', 'torpedoLoaded'];
const norm = (v) => (v === null || v === undefined || v === false ? undefined : v);
const normField = (f, v) => (f === 'radarOn' ? (v === false ? false : undefined) : norm(v));
const diffStates = (off, on) => {
  const out = [];
  const onById = new Map(on.units.map((u) => [u.id, u]));
  const offIds = new Set(off.units.map((u) => u.id));
  off.units.forEach((u) => {
    const v = onById.get(u.id);
    if (!v) { out.push(`${u.type} ${u.id} gone online only`); return; }
    FIELDS.forEach((f) => {
      if (JSON.stringify(normField(f, u[f])) !== JSON.stringify(normField(f, v[f]))) out.push(`P${u.owner} ${u.type} ${u.id}.${f}: offline ${JSON.stringify(u[f])}, online ${JSON.stringify(v[f])}`);
    });
  });
  on.units.forEach((u) => { if (!offIds.has(u.id)) out.push(`${u.type} ${u.id} gone offline only`); });
  if (norm(off.winner) !== norm(on.winner)) out.push(`winner: offline ${off.winner}, online ${on.winner}`);
  return out;
};

// The escort rule (Matt, 2026-12-17): a ship or aircraft (not a destroyer) on a tile with its own
// side's destroyers can't lose hit points while one of those destroyers is still afloat. Return fire
// on the attacker itself is left out: whether it should hit the escort first is an open question
// for the owner (docs/polish-backlog.md "Needs the owner's decision"); today it hits the attacker.
const escortBreaks = (before, after, attackerId) => {
  const out = [];
  const afterById = new Map(after.units.map((u) => [u.id, u]));
  before.units.forEach((u) => {
    if (u.type === 'destroyer' || u.id === attackerId || u.dockedOnCarrierId || u.transportedByUnitId) return;
    const now = afterById.get(u.id);
    const lost = now ? u.hp - now.hp : u.hp;
    if (lost <= 0) return;
    const escorts = before.units.filter((d) => d.type === 'destroyer' && d.owner === u.owner && d.row === u.row && d.col === u.col
      && d.hp > 0 && !d.dockedOnCarrierId && !d.transportedByUnitId);
    const stillAfloat = escorts.filter((d) => (afterById.get(d.id)?.hp || 0) > 0);
    if (stillAfloat.length) out.push(`P${u.owner} ${u.type} ${u.id}@${u.row},${u.col} lost ${lost} hp with ${stillAfloat.length} escort destroyer(s) still afloat`);
  });
  return out;
};

const failures = [];
const tally = {};
let links = 0;
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.attackMode ? `(${a.attackMode})` : ''} ${who ? `P${who.owner} ${who.type}${who.submerged ? '(down)' : ''}@${who.row},${who.col}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};

// One browser call: list player 1's battleship patterns, dives, radar switches (what the action
// panel offers) and its ships' other actions; play one offline and as its online message.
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
      const s = currentGameState;
      const special = [];
      s.units.filter((u) => u.owner === 1 && u.hp > 0).forEach((u) => {
        if (u.type === 'battleship') {
          Object.values(BATTLESHIP_ATTACK_MODES).forEach((mode) => {
            getBattleshipUnitTargetsForMode(u, s, mode).forEach((t) => special.push({ type: 'attack', attackerId: u.id, targetId: t.id, attackMode: mode }));
          });
        }
        if (u.type === 'submarine' && !u.attackedThisTurn && !u.carryingFlagOwner) {
          special.push({ type: u.submerged ? 'resurface_submarine' : 'submerge_submarine', actorId: u.id });
        }
        if (NavalExtras.hasShipRadar(u) && NavalExtras.canSwitchRadar(s, u)) {
          special.push({ type: NavalExtras.isRadarOn(u) ? 'radar_off' : 'radar_on', actorId: u.id });
        }
      });
      const byId = new Map(s.units.map((u) => [u.id, u]));
      const other = getLegalActionPhaseActions(s, 1).filter((a) => {
        const who = byId.get(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
        return who && (who.type === 'battleship' || who.type === 'submarine' || NavalExtras.hasShipRadar(who));
      });
      const pool = special.length && ${choice} < 0.65 ? special : (other.length ? other : special);
      if (!pool.length) return { none: true };
      const action = pool[Math.floor(((${choice} * 7919) % 1) * pool.length)];
      const run = () => {
        if (action.type === 'attack' && action.attackMode) {
          if (isLocalMode()) applyLocalAttack({ attackerIds: [action.attackerId], targetId: action.targetId, attackMode: action.attackMode });
          else ensureSocket().emit('attack', { attackerIds: [action.attackerId], targetId: action.targetId, attackMode: action.attackMode });
        } else if (/submarine|radar_/.test(action.type)) {
          executeContextAction(action);
        } else {
          executeCpuAction(action);
        }
      };
      currentGameState = JSON.parse(JSON.stringify(state));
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
      const key = r.action.attackMode || r.action.type;
      const t = (tally[key] ||= { n: 0, bad: 0 });
      t.n += 1;
      const online = r.sent ? serverApply(state, r.sent, roll) : { error: '(no message sent)' };
      const what = describe(state, r.action);
      if (r.offline.error || online.error) {
        if (r.offline.error) failures.push(`${label} link ${l}: offline refuses ${what}: ${r.offline.error}`);
        if (online.error) failures.push(`${label} link ${l}: online refuses ${what} (${r.sent?.[0]}): ${online.error}`);
        t.bad += 1;
        break;
      }
      const d = [...diffStates(r.offline.state, online.state),
        ...escortBreaks(state, r.offline.state, r.action.attackerId).map((m) => `offline escort rule: ${m}`),
        ...escortBreaks(state, online.state, r.action.attackerId).map((m) => `online escort rule: ${m}`)];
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
  console.log(`Battleship parity check FAILED (${failures.length} problems, ${links} links on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`Battleship parity check passed. (${boards.length} boards, ${links} links: ${summary})`);
process.exit(0);
