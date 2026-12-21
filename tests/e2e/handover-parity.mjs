// Rules audit: the end-of-turn hand-over in zombie games. When a seat ends its turn, the client
// engine (offline / vs computer, applyLocalEndTurn) and the online room (the server's end_turn
// handler) must agree on everything that follows: who plays next (a seat with nothing left on the
// board is skipped, whether its fleet was sunk or went over to the zombies; zombie seats are allies
// of each other), the turn count, which units are made ready again, and the next seat's start of
// turn: shipyard income, dock stores, the supply chain, loose SEALs, Marines
// and aircraft taken back aboard. Boards mix one or two zombie seats with 1-3 survivors, units that
// have just gone over (spent that turn), ships with passengers, docked aircraft, and seats with
// nothing left, or nothing but a flag bridge.
// Run: node tests/e2e/handover-parity.mjs   ("Hand-over parity check passed.")
// BOARDS=300 SEED=7 to change the sample. PLAIN=1: carrier, domination and team games instead.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 200);
const PLAIN = process.env.PLAIN === '1';
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

// A stand-in socket.io server, as in tests/e2e/shipyard-parity.mjs.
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
const client = connect('s1', 9311, 'handover-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } } });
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

const { server, url } = await startTestServer(Number(process.env.PORT || 3224));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', localPlayerCount: 4, seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'build'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = [];
  delete s.setupSettings;
  return JSON.parse(JSON.stringify(s));
})()`));

const SHIPS = ['carrier', 'battleship', 'destroyer', 'cruiser', 'frigate', 'submarine', 'amphibious', 'swcc'];
const spent = { hasActed: true, movedThisTurn: true, attackedThisTurn: true, remainingMove: 0 };

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const islands = [];
  for (let i = 0; i < 12; i += 1) {
    const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 1 + Math.floor(rand() * 3), owner: null, hasDock: false, hasTower: false, storedResources: Math.floor(rand() * 4), cells: [{ row: r, col: c }] });
  }
  const owners = pick([[1, 2], [1, 2, 3], [1, 2, 3], [1, 2, 3, 4]]);
  const mode = PLAIN ? pick(['carrier_elimination', 'carrier_elimination', 'domination']) : 'zombie';
  const zombies = PLAIN ? null : owners.length >= 3 && rand() < 0.4 ? [owners[0], owners[1], owners[2]].filter(() => rand() < 0.7).slice(0, 2) : [pick(owners)];
  if (zombies && !zombies.length) zombies.push(pick(owners));
  const teams = PLAIN && owners.length >= 3 && rand() < 0.4 ? { teams: Object.fromEntries(owners.map((p) => [p, p % 2 ? 1 : 2])) } : {};
  const yards = [];
  owners.forEach((player) => {
    // Every seat has a yard in these games (the online room counts its seats by their yards).
    for (let tries = 0; tries < 50; tries += 1) {
      const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
      if (grid[r][c] || yards.some((y) => y.row === r && y.col === c)) continue;
      yards.push({ player, row: r, col: c });
      break;
    }
  });
  const units = [];
  const place = (type, owner, at, extra = {}) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = at ? at.row : Math.floor(rand() * SIZE); const c = at ? at.col : Math.floor(rand() * SIZE);
      if (!allowed.includes(grid[r][c] ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c, rand() < 0.5 ? { ...spent, ...extra } : extra);
      units.push(u);
      return u;
    }
    return null;
  };
  owners.forEach((owner) => {
    // Fleet sizes: often small, sometimes nothing left, or only a flag bridge.
    const shape = rand();
    if (shape < 0.12) return;
    if (shape < 0.26) { place('flag_bridge', owner); return; }
    if (!(PLAIN && mode === 'carrier_elimination' && rand() < 0.25)) {
      const carrier = place('carrier', owner);
      if (carrier && rand() < 0.6) units.push(unit('plane', owner, carrier.row, carrier.col, { dockedOnCarrierId: carrier.id }));
    }
    const n = 1 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i += 1) place(pick([...SHIPS, 'plane', 'helicopter', 'marine', 'seal', 'marine_raider']), owner);
    // A ship with passengers, and loose ones on its square to be taken back aboard.
    if (rand() < 0.4) {
      const ship = place(pick(['amphibious', 'destroyer', 'submarine']), owner);
      if (ship) {
        if (rand() < 0.5) units.push(unit('marine', owner, ship.row, ship.col, { transportedByUnitId: ship.id }));
        if (rand() < 0.5) units.push(unit(pick(['seal', 'marine']), owner, ship.row, ship.col));
        if (rand() < 0.3) units.push(unit('helicopter', owner, ship.row, ship.col));
      }
    }
    // Units that have just gone over to the zombies: spent for this turn.
    if (zombies?.includes(owner) && rand() < 0.5) place(pick(SHIPS), owner, null, { ...spent, infectedThisTurn: true });
  });
  // Islands held, some with docks (stores fill at the start of the owner's turn).
  islands.forEach((island) => {
    if (rand() < 0.5) { island.owner = pick(owners); island.hasDock = rand() < 0.5; }
  });
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || {}), bank: Math.floor(rand() * 20) }; });
  const state = { ...base, ...teams, objectiveMode: mode, phase: 'build', grid, units, islands, flags: [], shipyards: yards, players,
    activePlayer: 1, turn: 3 + Math.floor(rand() * 5), firstPlayer: pick(owners), winner: null };
  delete state.hill; delete state.flagPoints;
  if (zombies) { state.zombiePlayers = zombies; state.zombiePlayer = zombies[0]; state.teams = undefined; }
  boards.push(state);
}

// What the hand-over left behind, minus log text.
const summary = (s) => {
  if (!s) return null;
  if (s.error) return { error: s.error };
  return {
    active: s.activePlayer, turn: s.turn, phase: s.phase, winner: s.winner || null,
    banks: Object.fromEntries(Object.entries(s.players).map(([p, r]) => [p, r?.bank])),
    stores: s.islands.map((i) => `${i.row},${i.col}:${i.owner ?? '-'}:${i.storedResources}`).join(' '),
    units: s.units.map((u) => [u.id, u.owner, u.type, u.row, u.col, u.hp, u.transportedByUnitId || '', u.dockedOnCarrierId || '',
      Boolean(u.hasActed), Boolean(u.movedThisTurn), Boolean(u.attackedThisTurn), u.remainingMove ?? ''].join()).sort(),
  };
};

const room = () => getRoomRecordForTests(roomId);
const serverEnd = (state) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  client.emitted.length = 0;
  client.send('end_turn');
  const error = client.emitted.find(([e]) => e === 'game_error');
  return error ? { error: error[1].message } : room().state;
};

const failures = [];
const happened = { boards: 0, skipped: 0, wrapped: 0, toZombie: 0, toSurvivor: 0, loaded: 0, income: 0 };
for (let i = 0; i < boards.length; i += 20) {
  const batch = boards.slice(i, i + 20);
  const clientAnswers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const realApply = applyGameState; const realResolved = applyLocalResolvedState; const realRender = renderGame; const realToast = showToast;
    let applied = null; let toast = null;
    applyGameState = (s) => { applied = s; };
    applyLocalResolvedState = (s) => { applied = s; };
    renderGame = () => {}; showToast = (m) => { toast = m; };
    try {
      return list.map((state) => {
        currentGameState = JSON.parse(JSON.stringify(state));
        applied = null; toast = null;
        try { applyLocalEndTurn(); } catch (e) { return { error: 'threw ' + e.message }; }
        return applied ? JSON.parse(JSON.stringify(applied)) : { error: toast || 'no hand-over' };
      });
    } finally {
      applyGameState = realApply; applyLocalResolvedState = realResolved; renderGame = realRender; showToast = realToast;
    }
  })()`), batch);
  batch.forEach((state, bi) => {
    happened.boards += 1;
    const c = summary(clientAnswers[bi]);
    const sRaw = serverEnd(state);
    const s = summary(sRaw);
    if (!c.error) {
      const order = Object.keys(state.players).map(Number).sort();
      const plainNext = order[(order.indexOf(1) + 1) % order.length];
      if (c.active !== plainNext) happened.skipped += 1;
      if (c.turn > state.turn) happened.wrapped += 1;
      if (state.zombiePlayers?.includes(c.active)) happened.toZombie += 1; else happened.toSurvivor += 1;
      if (c.banks[c.active] > state.players[c.active]?.bank) happened.income += 1;
      const before = new Map(state.units.map((u) => [u.id, u]));
      if (clientAnswers[bi].units.some((u) => u.transportedByUnitId && !before.get(u.id)?.transportedByUnitId)) happened.loaded += 1;
    }
    if (JSON.stringify(c) !== JSON.stringify(s)) {
      const diff = c.error || s.error ? { client: c.error || 'ok', server: s.error || 'ok' }
        : Object.fromEntries(Object.keys(c).filter((k) => JSON.stringify(c[k]) !== JSON.stringify(s[k])).map((k) => [k,
          k === 'units' ? { client: c.units.filter((x) => !s.units.includes(x)), server: s.units.filter((x) => !c.units.includes(x)) } : { client: c[k], server: s[k] }]));
      failures.push({ board: i + bi, mode: state.objectiveMode, zombies: state.zombiePlayers || null, teams: state.teams || null,
        seats: Object.keys(state.players).join(''), yards: state.shipyards.map((y) => y.player).join(''), diff });
    }
  });
}

await browser.close();
server.close();
console.log(`${happened.boards} hand-overs; ${JSON.stringify(happened)}`);
if (failures.length) {
  console.log(`${failures.length} disagreements. First few:`);
  failures.slice(0, Number(process.env.SHOW || 6)).forEach((f) => console.log(JSON.stringify(f)));
  process.exit(1);
}
console.log('Hand-over parity check passed.');
process.exit(0);
