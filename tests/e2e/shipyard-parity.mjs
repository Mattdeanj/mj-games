// Rules audit: the shipyard and build phase. The client engine (offline / vs computer,
// applyLocalBuildUnit) and the online room (the server's build_unit handler) must agree on
// whether a build is allowed (phase, bank, ship capacity of 3 at the yard, SWCC as three boats,
// Marine Raider drop squares: land or coastal water, not within 2 of an enemy shipyard, no enemy
// on it, room on the tile; Marines on the world map's held territories), what it costs, and
// what appears where (a carrier's three Super Hornets, an assault ship's Seahawk and Marines,
// a battleship's Tomahawks), in plain, team and harbor-town games.
// Run: node tests/e2e/shipyard-parity.mjs   ("Shipyard parity check passed.")
// BOARDS=300 SEED=7 to change the sample. ZOMBIE=1: zombie games instead (one or two zombie seats, who are
// allies of each other and enemies of the survivors), and every build the computer plans must go through online.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 200);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

// A stand-in socket.io server, as in server/tests/world-risk-online.test.ts.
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
const client = connect('s1', 9301, 'yard-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([e, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error(`No online room was created: ${JSON.stringify(client.emitted.map(([e]) => e))}`);

let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...base, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3223));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'build'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = [];
  return JSON.parse(JSON.stringify(s));
})()`));

const ZOMBIE = process.env.ZOMBIE === '1';
const BUILD_TYPES = Object.keys(engine.unitRules).filter((t) => !['pirate', 'iceberg', 'mine', 'tower', 'dock', 'flag_bridge'].includes(t));
const SHIPS = ['carrier', 'battleship', 'destroyer', 'cruiser', 'frigate', 'submarine', 'amphibious', 'swcc'];

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const islands = [];
  for (let i = 0; i < 14; i += 1) {
    const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: null, hasDock: false, hasTower: false, storedResources: 0, cells: [{ row: r, col: c }] });
  }
  const owners = rand() < 0.5 ? [1, 2, 3] : [1, 2];
  const mode = ZOMBIE ? 'zombie' : owners.length === 3 && rand() < 0.25 ? 'harbor_town' : 'carrier_elimination';
  const teams = !ZOMBIE && (mode === 'harbor_town' || (owners.length === 3 && rand() < 0.5)) ? { teams: { 1: 1, 3: 1, 2: 2 } } : {};
  // Zombie seats: one, or two of three (allies of each other); seat 1, the test socket, is on either side.
  const zombies = !ZOMBIE ? null : owners.length === 3 && rand() < 0.4 ? pick([[1, 2], [2, 3], [1, 3]]) : [pick(owners)];
  // Yards on water, near each other often enough that the 2-square Raider rule comes up.
  const yards = [];
  owners.forEach((player) => {
    for (let tries = 0; tries < 50; tries += 1) {
      const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
      if (grid[r][c] || yards.some((y) => y.row === r && y.col === c)) continue;
      yards.push({ player, row: r, col: c });
      break;
    }
  });
  if (mode === 'harbor_town') yards.splice(1); // one shared yard: the allies of its owner build there
  const units = [];
  const place = (type, owner, at) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = at ? at.row : Math.floor(rand() * SIZE); const c = at ? at.col : Math.floor(rand() * SIZE);
      if (!allowed.includes(grid[r][c] ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c);
      units.push(u);
      return u;
    }
    return null;
  };
  owners.forEach((owner) => place('carrier', owner));
  // Ships already sitting at the yards (capacity), some passengers that don't count.
  yards.forEach((yard) => {
    const n = Math.floor(rand() * 4);
    for (let i = 0; i < n; i += 1) place(pick(SHIPS), rand() < 0.8 ? yard.player : pick(owners), yard);
    if (rand() < 0.3) { const host = place('carrier', yard.player, yard); if (host) units.push(unit('plane', yard.player, yard.row, yard.col, { dockedOnCarrierId: host.id })); }
  });
  for (let i = 0; i < 12; i += 1) place(pick(['destroyer', 'marine', 'seal', 'plane', 'submarine', 'marine_raider', 'helicopter']), pick(owners));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || {}), bank: Math.floor(rand() * 30) }; });
  const state = { ...base, ...teams, objectiveMode: mode, phase: rand() < 0.9 ? 'build' : 'action', grid, units, islands,
    flags: [], shipyards: yards, players, activePlayer: 1 }; // the test socket holds seat 1
  if (zombies) { state.zombiePlayers = zombies; state.zombiePlayer = zombies[0]; state.teams = undefined; }
  // Builds to try: every type at the yard, plus Raider and Marine drops on random squares.
  const tries = BUILD_TYPES.filter((type) => type !== 'marine_raider').map((type) => ({ type, at: null }));
  for (let i = 0; i < 8; i += 1) tries.push({ type: 'marine_raider', at: { row: Math.floor(rand() * SIZE), col: Math.floor(rand() * SIZE) } });
  for (let i = 0; i < 2; i += 1) tries.push({ type: 'marine', at: { row: Math.floor(rand() * SIZE), col: Math.floor(rand() * SIZE) } });
  boards.push({ state, tries });
}

// What a build left behind, minus ids, log text and bookkeeping.
const summary = (before, after) => {
  if (!after) return null;
  const known = new Set(before.units.map((u) => u.id));
  const byId = new Map(after.units.map((u) => [u.id, u]));
  const ref = (id) => (id ? (known.has(id) ? id : `new:${byId.get(id)?.type}`) : null);
  return {
    banks: Object.fromEntries(Object.entries(after.players).filter(([, r]) => typeof r?.bank === 'number').map(([p, r]) => [p, r.bank])),
    added: after.units.filter((u) => !known.has(u.id)).map((u) => [u.type, u.owner, u.row, u.col, ref(u.dockedOnCarrierId), ref(u.transportedByUnitId),
      u.tomahawkCharges ?? null, Boolean(u.raiderBuildReady), u.hp]).map(String).sort(),
    moved: after.units.filter((u) => known.has(u.id)).map((u) => [u.id, u.row, u.col, ref(u.transportedByUnitId), ref(u.dockedOnCarrierId)].join()).sort(),
  };
};

const room = () => getRoomRecordForTests(roomId);
const serverBuild = (state, player, type, at) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  r.state.activePlayer = player;
  const before = r.state;
  client.emitted.length = 0;
  const yard = state.objectiveMode === 'harbor_town'
    ? state.shipyards.find((y) => y.player === player || (state.teams && state.teams[y.player] === state.teams[player]))
    : state.shipyards.find((y) => y.player === player);
  const target = at || (yard ? { row: yard.row, col: yard.col } : { row: 0, col: 0 });
  client.send('build_unit', { unitType: type, atRow: target.row, atCol: target.col });
  const error = client.emitted.find(([e]) => e === 'game_error');
  return error ? { error: error[1].message } : summary(before, room().state);
};

const failures = [];
let cases = 0;
const happened = { built: 0, refused: 0, capacity: 0, raider: 0, raiderRefused: 0, marineDrop: 0, harbor: 0 };
for (let i = 0; i < boards.length; i += 10) {
  const batch = boards.slice(i, i + 10);
  const clientAnswers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const realToast = showToast; const realApply = applyLocalResolvedState; const realRender = renderGame;
    let toast = null; let applied = null;
    showToast = (m) => { toast = m; };
    applyLocalResolvedState = (s) => { applied = s; };
    renderGame = () => {};
    try {
      return list.map(({ state, tries }) => {
        const results = tries.map((t) => {
          currentGameState = JSON.parse(JSON.stringify(state));
          toast = null; applied = null;
          applyLocalBuildUnit(t.type, t.at ? t.at.row : null, t.at ? t.at.col : null);
          return applied ? JSON.parse(JSON.stringify(applied)) : { error: toast || 'no build' };
        });
        // The builds the computer would plan for seat 1 on this board.
        const cpu = getLegalBuildActions(JSON.parse(JSON.stringify(state)), state.activePlayer)
          .filter((a) => a.type === 'build_unit').map((a) => ({ type: a.unitType, at: { row: a.row, col: a.col } }));
        return { results, cpu };
      });
    } finally {
      showToast = realToast; applyLocalResolvedState = realApply; renderGame = realRender;
      pendingBuildPlacementUnitType = null;
    }
  })()`), batch);
  batch.forEach((board, bi) => {
    board.tries.forEach((t, ti) => {
      cases += 1;
      const c = clientAnswers[bi].results[ti];
      const cSum = c.error ? { error: c.error } : summary(board.state, c);
      const s = serverBuild(board.state, board.state.activePlayer, t.type, t.at);
      const cOk = !cSum.error; const sOk = !s.error;
      if (cOk) happened.built += 1; else happened.refused += 1;
      if (t.type === 'marine_raider') { if (cOk) happened.raider += 1; else happened.raiderRefused += 1; }
      if (t.type === 'marine' && t.at && cOk) happened.marineDrop += 1;
      if (/capacity/.test(cSum.error || '')) happened.capacity += 1;
      if (board.state.objectiveMode === 'harbor_town' && cOk) happened.harbor += 1;
      // Marines bought on the yard square need no drop square; the client builds them there either way.
      if (t.type === 'marine' && t.at && !cOk && /territory you hold/.test(cSum.error) && /only be built at your shipyard/.test(s.error || '')) return;
      if (cOk !== sOk || (cOk && JSON.stringify(cSum) !== JSON.stringify(s))) {
        failures.push({ board: i + bi, mode: board.state.objectiveMode, teams: board.state.teams || null, phase: board.state.phase,
          player: board.state.activePlayer, type: t.type, at: t.at, client: cSum, server: s });
      }
    });
    clientAnswers[bi].cpu.forEach((plan) => {
      happened.cpuPlans = (happened.cpuPlans || 0) + 1;
      const s = serverBuild(board.state, board.state.activePlayer, plan.type, plan.at);
      if (s.error) failures.push({ board: i + bi, mode: board.state.objectiveMode, zombies: board.state.zombiePlayers || null, player: board.state.activePlayer,
        cpuPlans: plan, server: s });
    });
  });
}

await browser.close();
server.close();
console.log(`${cases} builds; ${JSON.stringify(happened)}`);
if (failures.length) {
  console.log(`${failures.length} disagreements. First few:`);
  failures.slice(0, 6).forEach((f) => console.log(JSON.stringify(f)));
  process.exit(1);
}
console.log('Shipyard parity check passed.');
process.exit(0);
