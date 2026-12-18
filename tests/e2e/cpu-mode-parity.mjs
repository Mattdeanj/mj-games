// Rules audit: the computer's turns in the other game modes (zombie, King of the Hill,
// domination) and with battleship-heavy fleets. As cpu-turn-parity.mjs: every action the computer
// lists as legal (`getLegalActionPhaseActions`) for the fleet whose turn it is (the zombie fleet
// included) must go through offline (`executeCpuAction` into the local engine) and online (the
// message it sends, handled by the server room). Zombie boards also check that a zombie fleet never
// lists an attack on another zombie fleet, and that nobody lists one on a teammate.
// Run: node tests/e2e/cpu-mode-parity.mjs   ("CPU mode parity check passed.")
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
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

// A stand-in socket.io server, as in refit-parity.mjs.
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
const client = connect('s1', 9321, 'cpu-mode-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');

const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'pirate']);
const TYPES = Object.keys(engine.unitRules).filter((t) => !SKIP.has(t));
let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3227));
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
  for (let i = 0; i < 10; i += 1) {
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: rand() < 0.35 ? pick([1, 2, 3]) : null, hasDock: false, hasTower: false,
      storedResources: rand() < 0.5 ? 1 + Math.floor(rand() * 3) : 0, cells: [{ row: r, col: c }] });
  }
  const isLand = (r, c) => grid[r][c] === 1;
  const mode = pick(['zombie', 'zombie', 'king_of_hill', 'domination', 'carrier_elimination']);
  const owners = rand() < 0.4 ? [1, 2, 3] : [1, 2];
  const heavy = mode === 'carrier_elimination' || rand() < 0.3; // battleship-heavy fleets
  const teams = mode !== 'zombie' && owners.length === 3 && rand() < 0.5 ? { teams: pick([{ 1: 1, 2: 2, 3: 1 }, { 1: 1, 2: 1, 3: 2 }]) } : {};
  const units = [];
  // Everyone crowds the middle of the board, so attacks, rams and boarding come up.
  const place = (type, owner, extra = {}, near = null) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = near ? Math.min(SIZE - 1, Math.max(0, near.row + Math.floor(rand() * 3) - 1)) : 3 + Math.floor(rand() * 6);
      const c = near ? Math.min(SIZE - 1, Math.max(0, near.col + Math.floor(rand() * 3) - 1)) : 3 + Math.floor(rand() * 6);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c, extra);
      units.push(u);
      return u;
    }
    return null;
  };
  const count = 14 + Math.floor(rand() * 10);
  for (let i = 0; i < count; i += 1) {
    const owner = rand() < 0.5 ? 1 : pick(owners);
    const u = place(heavy && rand() < 0.35 ? 'battleship' : pick(TYPES), owner);
    if (!u) continue;
    if (rand() < 0.25) u.hp = 1; // crippled: rams and prize crews
    else if (rand() < 0.3) u.hp = Math.max(1, u.hp - 1);
    if (rand() < 0.3) u.torpedoLoaded = true;
    if (rand() < 0.3) u.mineLoaded = true;
    if (rand() < 0.4) { u.tomahawkCharges = 1; u.tomahawkLoaded = true; }
    if (u.type === 'submarine' && rand() < 0.4) u.submerged = true;
    if (rand() < 0.15) { u.movedThisTurn = true; u.remainingMove = 0; }
    if (rand() < 0.1) { u.hasActed = true; u.attackedThisTurn = true; }
    // A friend or an enemy alongside.
    if (rand() < 0.4) place(pick(TYPES), rand() < 0.5 ? owner : pick(owners), {}, u);
  }
  for (let i = 0; i < 3; i += 1) place(pick(['seal', 'marine', 'marine_raider', 'amphibious', 'swcc']), pick(owners));
  for (let i = 0; i < 4; i += 1) {
    const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
    if (!isLand(r, c) && !units.some((u) => u.row === r && u.col === c)) units.push(unit('mine', pick(owners), r, c));
  }
  units.push(unit('carrier', 1, 0, 0), unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: Math.floor(rand() * 8) }; });
  const extra = {};
  if (mode === 'zombie') {
    extra.zombiePlayers = owners.length === 3 && rand() < 0.4 ? [2, 3] : [2];
    extra.zombiePlayer = extra.zombiePlayers[0];
  }
  if (mode === 'king_of_hill' && islands.length) {
    const hill = islands[0];
    extra.hill = { row: hill.row, col: hill.col, pointsToWin: 5 };
    extra.hillPoints = { 1: 0, 2: 0, 3: 0, 4: 0 };
  }
  // Half the boards play the zombie fleet's (or a second fleet's) turn.
  const activePlayer = rand() < 0.5 ? 1 : pick(owners.filter((p) => p !== 1));
  // Online the host's device drives the computer seats.
  boards.push({ ...base, teams: undefined, zombiePlayers: undefined, zombiePlayer: undefined, ...teams, ...extra,
    seatModes: { 1: 'host', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
    cpuLevels: { [activePlayer]: 1 + Math.floor(rand() * 5) }, objectiveMode: mode, grid, units, islands, flags: [], droppedResources: [],
    shipyards: YARDS.filter((y) => owners.includes(y.player)), players, activePlayer, phase: 'action' });
}

const room = () => getRoomRecordForTests(roomId);
const serverTry = (state, [event, payload]) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  client.emitted.length = 0;
  const before = JSON.stringify(r.state);
  client.send(event, payload);
  const error = client.emitted.find(([e]) => e === 'game_error');
  if (error) return { error: error[1].message };
  return JSON.stringify(room().state) === before ? { error: '(nothing changed)' } : { ok: true };
};

const failures = [];
const picks = { tried: 0, ran: 0 };
const tally = {};
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type} ${who ? `${who.type}${who.hp < who.maxHp ? `(${who.hp}hp)` : ''}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`
    + `${a.targetRow !== undefined ? ` -> ${a.targetRow},${a.targetCol}` : ''}${a.islandRow !== undefined ? ` island ${a.islandRow},${a.islandCol}` : ''}`;
};
for (let i = 0; i < boards.length; i += 5) {
  const batch = boards.slice(i, i + 5);
  const answers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const real = { showToast, applyLocalResolvedState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState };
    let toast = null; let applied = null; let sent = null;
    showToast = (m) => { toast = m; };
    applyLocalResolvedState = (s) => { applied = s; };
    try {
      return list.map((state) => {
        currentGameState = JSON.parse(JSON.stringify(state));
        const me = state.activePlayer;
        localPlayerNumber = me;
        const actions = getLegalActionPhaseActions(currentGameState, me);
        const runOne = (action) => {
          // Offline: the local engine.
          currentGameState = JSON.parse(JSON.stringify(state));
          toast = null; applied = null;
          let offline;
          try {
            executeCpuAction(action);
            offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
          } catch (e) { offline = { error: 'threw: ' + e.message }; }
          // Online: the message the computer sends.
          currentGameState = JSON.parse(JSON.stringify(state));
          sent = null;
          isLocalMode = () => false;
          ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
          try { executeCpuAction(action); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
          return { action, offline, sent };
        };
        const listed = actions.map(runOne);
        // What the computer actually picks at this seat's level.
        currentGameState = JSON.parse(JSON.stringify(state));
        let chosen = null; let chooseError = null;
        try { chosen = chooseCpuAction(JSON.parse(JSON.stringify(state))); } catch (e) { chooseError = e.message; }
        const picked = chosen && !['end_phase', 'end_turn'].includes(chosen.type) ? runOne(chosen) : null;
        return { listed, picked, chooseError };
      });
    } finally {
      showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
      localPlayerNumber = real.localPlayerNumber; currentGameState = real.currentGameState;
    }
  })()`), batch);
  batch.forEach((state, bi) => {
    const label = `board ${i + bi} (${state.objectiveMode}${state.zombiePlayers ? ` zombies ${state.zombiePlayers}` : ''}${state.teams ? ', teams' : ''}, ${Object.keys(state.players).length} fleets, P${state.activePlayer})`;
    const side = (p) => (state.zombiePlayers ? (state.zombiePlayers.includes(p) ? 'z' : 'h') : state.teams ? state.teams[p] : p);
    const { listed, picked, chooseError } = answers[bi];
    if (chooseError) failures.push(`${label}: chooseCpuAction threw: ${chooseError}`);
    picks.tried += 1;
    if (picked) { picks.ran += 1; picked.pick = true; }
    [...listed, ...(picked ? [picked] : [])].forEach(({ action, offline, sent, pick: isPick }) => {
      const tgt = action.targetId ? state.units.find((u) => u.id === action.targetId) : null;
      if (tgt && tgt.owner !== 0 && ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram'].includes(action.type)
        && side(tgt.owner) === side(state.activePlayer)) failures.push(`${label}: lists ${describe(state, action)} on its own side`);
      const t = (tally[isPick ? `pick:${action.type}` : action.type] ||= { listed: 0, offRefused: 0, onRefused: 0 });
      t.listed += 1;
      const online = sent ? serverTry(state, sent) : { error: '(no message sent)' };
      if (offline.error) { t.offRefused += 1; failures.push(`${label}: offline refuses ${describe(state, action)}: ${offline.error}`); }
      if (online.error) { t.onRefused += 1; failures.push(`${label}: online refuses ${describe(state, action)} (${sent?.[0]}): ${online.error}`); }
    });
  });
}

await browser.close();
server.close();
const summary = Object.entries(tally).map(([k, v]) => `${k} ${v.listed}${v.offRefused || v.onRefused ? ` (refused offline ${v.offRefused}, online ${v.onRefused})` : ''}`).join(', ');
if (failures.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^board \d+ \([^)]*\): /, '').replace(/[@>-] ?\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 25).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`CPU mode parity check FAILED (${failures.length} problems on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`CPU mode parity check passed. (${boards.length} boards, ${picks.ran}/${picks.tried} picks ran: ${summary})`);
process.exit(0);
