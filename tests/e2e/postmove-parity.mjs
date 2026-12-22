// Rules audit: what happens when a move ends. The client engine (offline / vs computer,
// `resolveMoveOnState` in 14-local-engine.js) and the server (online, `applyMove` in
// server/gameEngine.ts) must leave the same board after the same move: resources picked up and
// delivered, mines going off, SEALs, Marines and aircraft boarding, flags picked up, carried,
// returned and won with, in 2- and 3-fleet games, with and without teams.
// Run: node tests/e2e/postmove-parity.mjs   ("Post-move parity check passed.")
// BOARDS=300 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 250);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rand() * list.length)];

const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'pirate']);
const TYPES = Object.keys(engine.unitRules).filter((t) => !SKIP.has(t));
const SIZE = 12;

let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...base, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, cargo: 0, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3217));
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
  for (let i = 0; i < 12; i += 1) {
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: rand() < 0.3 ? pick([1, 2]) : null, hasDock: false, hasTower: false,
      storedResources: rand() < 0.5 ? 1 + Math.floor(rand() * 4) : 0, cells: [{ row: r, col: c }] });
  }
  const isLand = (r, c) => grid[r][c] === 1;
  const units = [];
  const owners = rand() < 0.35 ? [1, 2, 3] : [1, 2];
  const teams = owners.length === 3 && rand() < 0.6 ? { teams: { 1: 'A', 3: 'A', 2: 'B' } } : {};
  const mode = rand() < 0.5 ? 'capture_flag' : rand() < 0.3 ? 'smear_engineer' : 'carrier_elimination';
  const place = (type, owner, extra, near) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = near ? Math.min(SIZE - 1, Math.max(0, near.row + Math.floor(rand() * 5) - 2)) : 1 + Math.floor(rand() * 10);
      const c = near ? Math.min(SIZE - 1, Math.max(0, near.col + Math.floor(rand() * 5) - 2)) : 1 + Math.floor(rand() * 10);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c, extra);
      units.push(u);
      return u;
    }
    return null;
  };
  const count = 12 + Math.floor(rand() * 12);
  for (let i = 0; i < count; i += 1) {
    const owner = pick(owners);
    const type = pick(TYPES);
    const extra = {};
    if (rand() < 0.3) extra.cargo = 1 + Math.floor(rand() * 3);
    // Player 1's units often start near a shipyard (theirs or an ally's) to try deliveries.
    const near = owner === 1 && rand() < 0.4 ? pick(YARDS.filter((y) => owners.includes(y.player))) : null;
    const u = place(type, owner, extra, near);
    if (u && rand() < 0.3) {
      const mate = pick(TYPES);
      if (engine.unitRules[mate].terrainAllowed.includes(isLand(u.row, u.col) ? 'island' : 'water')) units.push(unit(mate, owner, u.row, u.col));
    }
  }
  // Loose SEALs and Marines beside transports, loose aircraft near carriers.
  for (let i = 0; i < 3; i += 1) place(pick(['seal', 'marine', 'marine_raider']), 1, {});
  units.filter((u) => u.type === 'submarine').forEach((sub) => { if (rand() < 0.4) sub.submerged = true; });
  // Mines on open water (any owner), dropped resources.
  const droppedResources = [];
  for (let i = 0; i < 6; i += 1) {
    const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
    if (isLand(r, c) || units.some((u) => u.row === r && u.col === c)) continue;
    if (i < 4) units.push(unit('mine', pick(owners), r, c));
    else droppedResources.push({ row: r, col: c, amount: 1 + Math.floor(rand() * 3) });
  }
  // Flags: loose at home, loose in the field, or carried by a ship.
  let flags = [];
  const flagHome = (owner) => { const y = YARDS.find((s) => s.player === owner); return { row: y.row, col: y.col + (owner === 1 ? 1 : -1) }; };
  if (mode === 'capture_flag') {
    flags = [1, 2].map((owner) => {
      const home = flagHome(owner);
      const flag = { owner, homeRow: home.row, homeCol: home.col, row: home.row, col: home.col };
      const roll = rand();
      if (roll < 0.35) {
        const carrier = units.find((u) => !u.isAircraft && !u.carryingFlagOwner && !engine.unitRules[u.type].isStructure && u.type !== 'mine' && rand() < 0.3);
        if (carrier) { carrier.carryingFlagOwner = owner; flag.carriedByUnitId = carrier.id; flag.row = carrier.row; flag.col = carrier.col; }
      } else if (roll < 0.6) {
        flag.row = 2 + Math.floor(rand() * 8); flag.col = 2 + Math.floor(rand() * 8);
        if (isLand(flag.row, flag.col)) { flag.row = home.row; flag.col = home.col; }
      }
      return flag;
    });
  } else if (mode === 'smear_engineer') {
    flags = [{ owner: 'engineer', homeRow: 6, homeCol: 6, row: isLand(6, 6) ? 5 : 6, col: 6 }];
    if (isLand(5, 6)) flags = [];
  }
  units.push(unit('carrier', 1, 0, 0), unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || {}), bank: 10 }; });
  const state = { ...base, ...teams, objectiveMode: mode, grid, units, islands, droppedResources, flags,
    shipyards: YARDS.filter((y) => owners.includes(y.player)), players };
  const movers = [];
  units.filter((u) => u.owner === 1 && u.type !== 'mine' && !(u.row === 0 && u.col === 0)).forEach((u) => movers.push([u.id]));
  const stacks = new Map();
  units.filter((u) => u.owner === 1 && u.type !== 'mine' && !u.transportedByUnitId && !u.dockedOnCarrierId).forEach((u) => {
    const key = `${u.row},${u.col}`;
    stacks.set(key, [...(stacks.get(key) || []), u.id]);
  });
  stacks.forEach((ids) => { if (ids.length > 1) movers.push(ids); });
  boards.push({ state, movers });
}

// The board after a move, minus log text and bookkeeping that the two engines word differently.
const UNIT_KEYS = ['id', 'type', 'owner', 'row', 'col', 'hp', 'cargo', 'transportedByUnitId', 'dockedOnCarrierId',
  'carryingFlagOwner', 'carryingSealTeamId', 'hasActed', 'movedThisTurn', 'remainingMove', 'aircraftActionsUsed', 'aircraftActionStage', 'submerged'];
const summary = (state) => ({
  units: state.units.map((u) => Object.fromEntries(UNIT_KEYS.map((k) => [k, u[k] ?? null]))).sort((a, b) => a.id.localeCompare(b.id)),
  flags: (state.flags || []).map((f) => ({ owner: f.owner, row: f.row, col: f.col, carriedByUnitId: f.carriedByUnitId ?? null })),
  islands: state.islands.map((i) => [i.row, i.col, i.storedResources, i.owner ?? null]),
  dropped: (state.droppedResources || []).map((d) => [d.row, d.col, d.amount]),
  banks: Object.fromEntries(Object.entries(state.players || {}).filter(([, r]) => typeof r?.bank === 'number').map(([p, r]) => [p, r.bank])),
  winner: state.winner ?? null,
  piratePoints: Object.fromEntries(Object.entries(state.piratePoints || {}).filter(([, v]) => v)),
});

// Same destination on both sides: pick from the squares both engines allow (movement parity covers the rest).
const failures = [];
let cases = 0;
const happened = { mine: 0, flagPickup: 0, flagWin: 0, flagReturn: 0, delivered: 0, pickedUp: 0, seal: 0, marine: 0, landed: 0, islandTaken: 0 };
const BATCH = 10;
for (let i = 0; i < boards.length; i += BATCH) {
  const batch = boards.slice(i, i + BATCH).map((board) => {
    const moves = board.movers.map((ids) => {
      const state = JSON.parse(JSON.stringify(board.state));
      const group = ids.map((id) => state.units.find((u) => u.id === id));
      // Staying put isn't a move (the server ignores it).
      const options = engine.getValidMoves(group.length === 1 ? group[0] : group, state)
        .filter(([r, c]) => !(r === group[0].row && c === group[0].col));
      if (!options.length) return null;
      const [toRow, toCol] = pick(options);
      return { ids, toRow, toCol };
    }).filter(Boolean);
    return { state: board.state, moves };
  });
  const clientAnswers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const real = Math.random; Math.random = () => 0.5;
    try {
      return list.map(({ state, moves }) => moves.map((m) => {
        const next = resolveMoveOnState(JSON.parse(JSON.stringify(state)), { unitIds: m.ids, toRow: m.toRow, toCol: m.toCol }, { showToastOnError: false });
        return next ? JSON.parse(JSON.stringify(next)) : null;
      }));
    } finally { Math.random = real; }
  })()`), batch);
  batch.forEach((board, index) => {
    board.moves.forEach((m, k) => {
      const state = JSON.parse(JSON.stringify(board.state));
      const group = m.ids.map((id) => state.units.find((u) => u.id === id));
      const real = Math.random; Math.random = () => 0.5;
      let serverState;
      try { serverState = engine.applyMove(group.length === 1 ? group[0] : group, m.toRow, m.toCol, state); } finally { Math.random = real; }
      const clientState = clientAnswers[index][k];
      cases += 1;
      const desc = `board ${i + index} (${board.state.objectiveMode}${board.state.teams ? ', teams' : ''}) ${group.map((u) => `${u.type}@${u.row},${u.col}`).join('+')} -> ${m.toRow},${m.toCol}`;
      if (!clientState) { failures.push(`${desc}: the client refused the move`); return; }
      if (serverState.log.some((line) => line.startsWith('Illegal move'))) { failures.push(`${desc}: the server refused the move`); return; }
      const log = serverState.log.join('\n');
      if (/mine at/.test(log)) happened.mine += 1;
      if (/picked up (Player|the Engineer)/.test(log)) happened.flagPickup += 1;
      if (/and wins/.test(log)) happened.flagWin += 1;
      if (/returned their flag/.test(log)) happened.flagReturn += 1;
      if (/delivered/.test(log)) happened.delivered += 1;
      if (/resources (from|at)|dropped resources/.test(log)) happened.pickedUp += 1;
      if (/SEAL Team/.test(log)) happened.seal += 1;
      if (/boarded|infantry unit/.test(log)) happened.marine += 1;
      if (/landed on/.test(log)) happened.landed += 1;
      if (/Marines took/.test(log)) happened.islandTaken += 1;
      const s = summary(serverState); const c = summary(clientState);
      for (const part of Object.keys(s)) {
        if (JSON.stringify(s[part]) === JSON.stringify(c[part])) continue;
        if (part === 'units') {
          const diffs = [];
          s.units.forEach((su) => {
            const cu = c.units.find((u) => u.id === su.id);
            if (!cu) { diffs.push(`${su.id} ${su.type} only on the server`); return; }
            UNIT_KEYS.forEach((key) => { if (JSON.stringify(su[key]) !== JSON.stringify(cu[key])) diffs.push(`${su.id} ${su.type} ${key}: server ${su[key]} client ${cu[key]}`); });
          });
          c.units.forEach((cu) => { if (!s.units.some((u) => u.id === cu.id)) diffs.push(`${cu.id} ${cu.type} only on the client`); });
          failures.push(`${desc}: ${diffs.join('; ')}`);
        } else {
          failures.push(`${desc}: ${part} server ${JSON.stringify(s[part])} client ${JSON.stringify(c[part])}`);
        }
      }
    });
  });
}

await browser.close();
server.close();
const seen = Object.entries(happened).map(([k, v]) => `${k} ${v}`).join(', ');
if (failures.length) {
  failures.slice(0, 40).forEach((f) => console.log(f));
  console.log(`(seen: ${seen})`);
  console.log(`Post-move parity check FAILED (${failures.length} differences in ${cases} moves).`);
  process.exit(1);
}
console.log(`Post-move parity check passed. (${cases} moves on ${boards.length} boards; ${seen})`);
