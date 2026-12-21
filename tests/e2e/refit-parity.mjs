// Rules audit: refits at the shipyard in the build phase (torpedo 2, Tomahawk 5 (battleship holds
// two), mine 3, flares 2, special-weapon reloads, Admiral 9). The client engine (offline / vs
// computer, applyLocalBuy*) and the online room (the server's buy_* handlers) must agree on
// whether a refit goes through, what it costs and what it loads; every refit key in the shipyard
// menu and every refit the computer plans must be one that goes through. Plain, team and
// harbor-town games.
// Run: node tests/e2e/refit-parity.mjs   ("Refit parity check passed.")
// BOARDS=300 SEED=7 to change the sample. ZOMBIE=1: zombie games instead (one or two zombie seats, allies of
// each other), with units that have just gone over to the zombies sitting at the survivors' yards.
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

// A stand-in socket.io server, as in shipyard-parity.mjs.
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
const client = connect('s1', 9311, 'refit-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');

let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3224));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'build'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = []; s.flags = [];
  return JSON.parse(JSON.stringify(s));
})()`));

const ZOMBIE = process.env.ZOMBIE === '1';
const REFITS = ['buy_torpedo', 'buy_tomahawk', 'buy_mine', 'buy_flare', 'buy_special', 'buy_admiral'];
const HULLS = ['carrier', 'battleship', 'destroyer', 'cruiser', 'frigate', 'submarine', 'amphibious', 'swcc'];
const AIR = ['plane', 'f22', 'f35', 'b2', 'helicopter', 'drone'].filter((t) => engine.unitRules[t]);

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const owners = rand() < 0.4 ? [1, 2] : [1, 2, 3];
  const mode = ZOMBIE ? 'zombie' : owners.length === 3 && rand() < 0.25 ? 'harbor_town' : 'carrier_elimination';
  const teams = !ZOMBIE && (mode === 'harbor_town' || (owners.length === 3 && rand() < 0.5)) ? pick([{ 1: 1, 2: 2, 3: 1 }, { 1: 1, 2: 1, 3: 2 }, { 1: 2, 2: 1, 3: 1 }]) : null;
  const zombies = !ZOMBIE ? null : owners.length === 3 && rand() < 0.4 ? pick([[1, 2], [2, 3], [1, 3]]) : [pick(owners)];
  const spots = [[1, 1], [10, 10], [1, 10], [6, 6]];
  const yards = mode === 'harbor_town'
    ? [{ row: 6, col: 6, player: pick(owners) }]
    : owners.map((p, i) => ({ row: spots[i][0], col: spots[i][1], player: p }));
  if (rand() < 0.5) yards.reverse(); // a teammate's yard is sometimes listed before your own
  const mover = 1; // the test socket holds seat 1; yards, teams and harbor-town owners vary around it
  const units = [];
  const where = () => (rand() < 0.75 ? pick(yards) : { row: 4, col: 4 });
  owners.forEach((owner) => units.push(unit('carrier', owner, ...Object.values(pick(yards)).slice(0, 2))));
  for (let i = 0; i < 10; i += 1) {
    const at = where();
    const owner = rand() < 0.6 ? mover : pick(owners);
    const type = rand() < 0.65 ? pick(HULLS) : pick(AIR);
    const u = unit(type, owner, at.row, at.col);
    if (rand() < 0.3) u.torpedoLoaded = true;
    if (rand() < 0.3) u.mineLoaded = true;
    if (rand() < 0.3) u.flareLoaded = true;
    if (rand() < 0.2) u.admiralLoaded = true;
    if (rand() < 0.5) { u.tomahawkCharges = Math.floor(rand() * 3); u.tomahawkLoaded = u.tomahawkCharges > 0; }
    if (u.specialCharges !== undefined && rand() < 0.6) u.specialCharges = Math.floor(rand() * (u.specialCharges + 1));
    // Just gone over to the zombies: spent for the turn, as infection leaves it.
    if (zombies && zombies.includes(owner) && rand() < 0.3) Object.assign(u, { movedThisTurn: true, attackedThisTurn: true, hasActed: true });
    units.push(u);
  }
  const players = Object.fromEntries(owners.map((p) => [p, { ...(base.players?.[p] || base.players?.[1] || {}), bank: Math.floor(rand() * 12) }]));
  const state = { ...base, objectiveMode: mode, phase: rand() < 0.9 ? 'build' : 'action', grid, units, shipyards: yards,
    players, activePlayer: mover, gauntletFriendlyPlayers: mode === 'harbor_town' ? owners : undefined };
  if (teams) state.teams = teams;
  if (zombies) { state.zombiePlayers = zombies; state.zombiePlayer = zombies[0]; }
  const tries = [];
  units.forEach((u) => REFITS.forEach((kind) => tries.push({ kind, unitId: u.id })));
  boards.push({ state, mover, tries });
}

// What a refit changed: banks, and the loadout of every unit (plus any new flag bridge).
const loadout = (s) => ({
  banks: Object.fromEntries(Object.entries(s.players).map(([p, r]) => [p, r?.bank])),
  units: s.units.map((u) => [u.id, u.type, u.owner, u.row, u.col, Boolean(u.torpedoLoaded), Boolean(u.mineLoaded), Boolean(u.flareLoaded),
    Boolean(u.admiralLoaded), u.tomahawkCharges || 0, Boolean(u.tomahawkLoaded) === (u.tomahawkCharges || 0) > 0 || !u.tomahawkCharges, u.specialCharges ?? null, u.bridgeForUnitId || null].join()).sort(),
});

const room = () => getRoomRecordForTests(roomId);
const serverRefit = (state, mover, kind, unitId) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  r.state.activePlayer = mover;
  client.emitted.length = 0;
  client.send(kind, { unitId });
  const error = client.emitted.find(([e]) => e === 'game_error');
  return error ? { error: error[1].message } : loadout(room().state);
};

const LOCAL = { buy_torpedo: 'applyLocalBuyTorpedo', buy_tomahawk: 'applyLocalBuyTomahawk', buy_mine: 'applyLocalBuyMine',
  buy_flare: 'applyLocalBuyFlare', buy_special: 'applyLocalBuySpecial', buy_admiral: 'applyLocalBuyAdmiral' };

const failures = [];
const tally = { refits: 0, refused: 0, keys: 0, cpu: 0 };
for (let i = 0; i < boards.length; i += 10) {
  const batch = boards.slice(i, i + 10);
  const answers = await page.evaluate(({ list, LOCAL }) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)}; const LOCAL = ${JSON.stringify(LOCAL)};
    const realToast = showToast; const realApply = applyLocalResolvedState; const realLocal = localPlayerNumber; const realState = currentGameState;
    let toast = null; let applied = null;
    showToast = (m) => { toast = m; };
    applyLocalResolvedState = (s) => { applied = s; };
    try {
      return list.map(({ state, mover, tries }) => {
        currentGameState = JSON.parse(JSON.stringify(state));
        localPlayerNumber = mover;
        // Every refit key the shipyard menu offers, with the unit it would refit.
        const keys = [];
        const realBuys = { buyTorpedo, buyTomahawk, buyMine, buyFlare, buyAdmiral, applyLocalBuySpecial };
        buyTorpedo = (id) => keys.push(['buy_torpedo', id]); buyTomahawk = (id) => keys.push(['buy_tomahawk', id]);
        buyMine = (id) => keys.push(['buy_mine', id]); buyFlare = (id) => keys.push(['buy_flare', id]);
        buyAdmiral = (id) => keys.push(['buy_admiral', id]); applyLocalBuySpecial = (id) => keys.push(['buy_special', id]);
        try {
          renderBuildButtons(currentGameState);
          [...buildStructureList.querySelectorAll('button')].forEach((el) => { if (!el.disabled) el.click(); });
        } finally {
          ({ buyTorpedo, buyTomahawk, buyMine, buyFlare, buyAdmiral, applyLocalBuySpecial } = realBuys);
        }
        const cpu = getLegalBuildActions(currentGameState, mover).filter((a) => a.type.startsWith('buy_')).map((a) => [a.type, a.unitId]);
        const results = tries.map((t) => {
          currentGameState = JSON.parse(JSON.stringify(state));
          toast = null; applied = null;
          ({ buy_torpedo: applyLocalBuyTorpedo, buy_tomahawk: applyLocalBuyTomahawk, buy_mine: applyLocalBuyMine, buy_flare: applyLocalBuyFlare, buy_special: applyLocalBuySpecial, buy_admiral: applyLocalBuyAdmiral })[t.kind](t.unitId);
          return applied ? JSON.parse(JSON.stringify(applied)) : { error: toast || 'no refit' };
        });
        return { keys, cpu, results };
      });
    } finally {
      showToast = realToast; applyLocalResolvedState = realApply; localPlayerNumber = realLocal; currentGameState = realState;
    }
  })()`), { list: batch, LOCAL });
  batch.forEach((board, bi) => {
    const label = `board ${i + bi} (${board.state.objectiveMode}${board.state.teams ? ', teams' : ''}, ${board.state.phase}, player ${board.mover})`;
    const a = answers[bi];
    const legal = new Set();
    board.tries.forEach((t, ti) => {
      const c = a.results[ti];
      const cSum = c.error ? { error: c.error } : loadout(c);
      const s = serverRefit(board.state, board.mover, t.kind, t.unitId);
      const cOk = !cSum.error; const sOk = !s.error;
      if (cOk) { tally.refits += 1; legal.add(`${t.kind}:${t.unitId}`); } else tally.refused += 1;
      if (cOk !== sOk) failures.push(`${label} ${t.kind} ${board.state.units.find((u) => u.id === t.unitId)?.type}: online ${sOk ? 'loads' : `refuses (${s.error})`}, offline ${cOk ? 'loads' : `refuses (${cSum.error})`}`);
      else if (cOk && JSON.stringify(cSum) !== JSON.stringify(s)) failures.push(`${label} ${t.kind}: loads differ\n online ${JSON.stringify(s)}\n offline ${JSON.stringify(cSum)}`);
    });
    a.keys.forEach(([kind, id]) => {
      tally.keys += 1;
      if (!legal.has(`${kind}:${id}`)) failures.push(`${label}: the shipyard menu offers ${kind} on ${board.state.units.find((u) => u.id === id)?.type} ${id}, but it is refused`);
    });
    a.cpu.forEach(([kind, id]) => {
      tally.cpu += 1;
      if (!legal.has(`${kind}:${id}`)) failures.push(`${label}: the computer plans ${kind} on ${board.state.units.find((u) => u.id === id)?.type} ${id}, but it is refused`);
    });
  });
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.slice(0, 30).join('\n'));
  console.log(`Refit parity check FAILED (${failures.length} problems on ${boards.length} boards). ${JSON.stringify(tally)}`);
  process.exit(1);
}
console.log(`Refit parity check passed. (${boards.length} boards: ${tally.refits} refits, ${tally.refused} refused, ${tally.keys} menu keys, ${tally.cpu} computer refits)`);
process.exit(0);
