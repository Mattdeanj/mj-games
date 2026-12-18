// Rules audit: the computer's turns on the world map. Every action the computer lists
// (`getLegalActions` with the world layer, 15b-cpu-world.js: troop steps and army marches across
// borders, landings from ships, Risk battles, amphibious assaults, ship moves and attacks; in the
// build phase Marines raised on border territories, fortify moves, ship builds) must go through in
// the engine it runs on: offline (`executeCpuAction` into the local engine) and online (the
// message `executeCpuAction` sends, handled by the server room). A refused action wastes a step or
// ends the computer's phase early ("stalled on an action").
// Run: node tests/e2e/world-cpu-parity.mjs   ("World CPU parity check passed.")
// BOARDS=120 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const World = engine.worldMapRules;
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 80);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];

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
const client = connect('s1', 9321, 'world-cpu-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'world_map', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');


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
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(800);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = [];
  return JSON.parse(JSON.stringify(s));
})()`));
if (!World.isWorldState(base)) throw new Error('not a world map state');

const lookup = World.getCellTerritoryLookup(base);
const territories = [...lookup.cellsById.keys()];
const size = base.boardSize || base.gridSize || 30;
const fixed = base.units.filter((u) => ['dock', 'tower', 'flag_bridge'].includes(u.type));
const fixedCells = new Set(fixed.map((u) => `${u.row},${u.col}`));
const seaCells = [];
for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (!lookup.byKey.has(`${r},${c}`)) seaCells.push({ row: r, col: c });
const coastSea = seaCells.filter((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => lookup.byKey.has(`${c.row + dr},${c.col + dc}`)));
const TROOPS = ['marine', 'marine', 'marine', 'marine', 'marine_raider', 'seal'];
const SHIPS = ['destroyer', 'cruiser', 'submarine', 'amphibious', 'amphibious', 'battleship', 'frigate'].filter((t) => engine.unitRules[t]);
const carriers = base.units.filter((u) => u.type === 'carrier');

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const owners = rand() < 0.4 ? [1, 2, 3] : [1, 2];
  const teams = owners.length === 3 && rand() < 0.4 ? { teams: pick([{ 1: 1, 2: 2, 3: 1 }, { 1: 1, 2: 1, 3: 2 }]) } : {};
  // Deal the territories out; most are held, a few open.
  const holder = new Map();
  territories.forEach((id) => holder.set(id, rand() < 0.1 ? null : pick(owners)));
  const islands = base.islands.map((island) => ({ ...island, owner: island.territoryId ? holder.get(island.territoryId) ?? null : island.owner }));
  const units = fixed.map((u) => ({ ...u }));
  carriers.forEach((c) => { if (owners.includes(c.owner)) units.push({ ...c, hasActed: false, movedThisTurn: false, attackedThisTurn: false }); });
  const phase = rand() < 0.45 ? 'build' : 'action';
  territories.forEach((id) => {
    const owner = holder.get(id);
    if (!owner) return;
    const cells = lookup.cellsById.get(id).filter((c) => !fixedCells.has(`${c.row},${c.col}`));
    if (!cells.length) return;
    const n = 1 + Math.floor(rand() * (rand() < 0.3 ? 6 : 3));
    for (let i = 0; i < n; i += 1) {
      const c = pick(cells);
      const extra = {};
      if (rand() < 0.12) { extra.movedThisTurn = true; extra.hasActed = true; }
      if (rand() < 0.08) extra.attackedThisTurn = true;
      units.push(unit(pick(TROOPS), owner, c.row, c.col, extra));
    }
  });
  // Ships along the coasts, some carrying troops.
  const ships = 6 + Math.floor(rand() * 10);
  for (let i = 0; i < ships; i += 1) {
    const c = pick(coastSea);
    if (units.some((u) => u.row === c.row && u.col === c.col)) continue;
    const owner = rand() < 0.5 ? 1 : pick(owners);
    const s = unit(pick(SHIPS), owner, c.row, c.col);
    units.push(s);
    if (s.type === 'amphibious' || rand() < 0.3) {
      const k = 1 + Math.floor(rand() * 3);
      for (let j = 0; j < k; j += 1) units.push(unit(pick(TROOPS), owner, c.row, c.col, { transportedByUnitId: s.id }));
    }
  }
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: Math.floor(rand() * 10) }; });
  const board = { ...base, ...teams, grid: base.grid, units, islands, players, activePlayer: 1, phase,
    shipyards: (base.shipyards || []).filter((y) => owners.includes(y.player)) };
  // As in a real game: each fleet's troops in a territory stand on one square.
  World.consolidateTroops(board, (s, a, c) => a === c || Boolean(s.teams && s.teams[a] && s.teams[a] === s.teams[c]));
  boards.push(board);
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
        localPlayerNumber = 1;
        const actions = getLegalActions(currentGameState, 1).filter((a) => !['end_phase', 'end_turn'].includes(a.type));
        return actions.map((action) => {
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
        });
      });
    } finally {
      showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
      localPlayerNumber = real.localPlayerNumber; currentGameState = real.currentGameState;
    }
  })()`), batch);
  batch.forEach((state, bi) => {
    const label = `board ${i + bi} (${state.phase}${state.teams ? ', teams' : ''}, ${Object.keys(state.players).length} fleets)`;
    answers[bi].forEach(({ action, offline, sent }) => {
      const t = (tally[action.type] ||= { listed: 0, offRefused: 0, onRefused: 0 });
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
  console.log(`World CPU parity check FAILED (${failures.length} problems on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`World CPU parity check passed. (${boards.length} boards: ${summary})`);
process.exit(0);
