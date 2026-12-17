// Rules audit: where may a unit (or a stack moving together) go this turn?
// The client engine (offline / vs computer, `findReachableTiles` in 16-pathfinding.js) and the
// server (online, `shared/movement.js` via `getValidMoves`) must give the same squares for every
// unit type, on random boards with islands, friendly and enemy stacks, carriers with room or full,
// transports, marines on islands and aboard, aircraft already flown, and allies in team games.
// Run: node tests/e2e/movement-parity.mjs   ("Movement parity check passed.")
// BOARDS=300 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 200);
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
  return { ...base, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3216));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = s.islands || [];
  return JSON.parse(JSON.stringify(s));
})()`));
const config = await page.evaluate(() => window.__nw.run('JSON.parse(JSON.stringify(currentConfig))'));

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (let i = 0; i < 14; i += 1) grid[Math.floor(rand() * SIZE)][Math.floor(rand() * SIZE)] = 1;
  const isLand = (r, c) => grid[r][c] === 1;
  const units = [];
  const place = (type, owner, extra) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      // Bunch units into the middle so stacks, blocks and neighbours are common.
      const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c, extra);
      units.push(u);
      return u;
    }
    return null;
  };
  const owners = rand() < 0.3 ? [1, 2, 3] : [1, 2];
  const count = 10 + Math.floor(rand() * 14);
  for (let i = 0; i < count; i += 1) {
    const owner = pick(owners);
    const type = pick(TYPES);
    const extra = {};
    if (engine.unitRules[type].isAircraft || type === 'plane' || type === 'helicopter') {
      if (rand() < 0.3) extra.aircraftActionsUsed = 1 + Math.floor(rand() * 2);
    }
    if (rand() < 0.12) extra.movedThisTurn = true;
    if (rand() < 0.08) extra.hasActed = true;
    const u = place(type, owner, extra);
    // Some stacks: a second unit on the same square.
    if (u && rand() < 0.35) {
      const mate = pick(TYPES);
      if (engine.unitRules[mate].terrainAllowed.includes(isLand(u.row, u.col) ? 'island' : 'water')) {
        units.push(unit(mate, owner, u.row, u.col));
      }
    }
  }
  // Marines aboard an amphibious ship, aircraft parked on a carrier.
  units.filter((u) => u.type === 'amphibious').forEach((ship) => {
    if (rand() < 0.5) units.push(unit('marine', ship.owner, ship.row, ship.col, { transportedByUnitId: ship.id }));
  });
  units.filter((u) => u.type === 'carrier').forEach((ship) => {
    if (rand() < 0.5) units.push(unit(pick(['plane', 'f35', 'helicopter']), ship.owner, ship.row, ship.col, { dockedOnCarrierId: ship.id }));
  });
  // A SEAL team riding a SWCC, a ship carrying a captured flag, a submerged sub with a SEAL aboard.
  units.filter((u) => u.type === 'swcc').forEach((boat) => {
    if (rand() < 0.5) { const seal = unit('seal', boat.owner, boat.row, boat.col, { transportedByUnitId: boat.id }); units.push(seal); boat.carryingSealTeamId = seal.id; }
  });
  units.filter((u) => u.type === 'submarine').forEach((sub) => {
    if (rand() < 0.4) sub.submerged = true;
    if (rand() < 0.3) { const seal = unit('seal', sub.owner, sub.row, sub.col, { transportedByUnitId: sub.id }); units.push(seal); sub.carryingSealTeamId = seal.id; }
  });
  units.filter((u) => u.type === 'destroyer' || u.type === 'frigate').forEach((ship) => {
    if (rand() < 0.2) ship.carryingFlagOwner = ship.owner === 1 ? 2 : 1;
  });
  const teams = owners.length === 3 && rand() < 0.5 ? { teams: { 1: 'A', 3: 'A', 2: 'B' } } : {};
  units.push(unit('carrier', 1, 0, 0), unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const state = { ...base, ...teams, grid, units, islands: [], shipyards: base.shipyards || [] };
  // Movers: every player-1 unit alone, and every player-1 stack moving together.
  const movers = [];
  units.filter((u) => u.owner === 1 && !(u.row === 0 && u.col === 0)).forEach((u) => movers.push([u.id]));
  const stacks = new Map();
  units.filter((u) => u.owner === 1 && !u.transportedByUnitId && !u.dockedOnCarrierId).forEach((u) => {
    const key = `${u.row},${u.col}`;
    stacks.set(key, [...(stacks.get(key) || []), u.id]);
  });
  stacks.forEach((ids) => { if (ids.length > 1) movers.push(ids); });
  boards.push({ state, movers });
}

const key = (moves) => moves.map(([r, c]) => `${r},${c}`).sort().join(' ');
const failures = [];
let cases = 0;
let reachable = 0;
const BATCH = 20;
for (let i = 0; i < boards.length; i += BATCH) {
  const batch = boards.slice(i, i + BATCH);
  const clientAnswers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    return list.map(({ state, movers }) => movers.map((ids) => {
      const group = ids.map((id) => state.units.find((u) => u.id === id));
      return group.length === 1 ? getValidMovesForUnit(group[0], state) : getValidMovesForGroup(group, state);
    }));
  })()`), batch);
  batch.forEach((board, index) => {
    board.movers.forEach((ids, m) => {
      const state = JSON.parse(JSON.stringify(board.state));
      const group = ids.map((id) => state.units.find((u) => u.id === id));
      const s = key(engine.getValidMoves(group.length === 1 ? group[0] : group, state));
      const c = key(clientAnswers[index][m]);
      cases += 1;
      reachable += s ? s.split(' ').length : 0;
      if (s !== c) {
        const sSet = new Set(s.split(' ')); const cSet = new Set(c.split(' '));
        const onlyS = [...sSet].filter((x) => x && !cSet.has(x));
        const onlyC = [...cSet].filter((x) => x && !sSet.has(x));
        const desc = group.map((u) => `${u.type}@${u.row},${u.col}${u.transportedByUnitId ? '(aboard)' : ''}${u.dockedOnCarrierId ? '(docked)' : ''}${u.aircraftActionsUsed ? `(acts ${u.aircraftActionsUsed})` : ''}`).join('+');
        failures.push({ board: i + index, desc, onlyS, onlyC });
      }
    });
  });
}

await browser.close();
server.close();
if (process.env.DUMP && failures.length) {
  const f = failures[Number(process.env.DUMP) - 1];
  console.log(JSON.stringify(boards[f.board].state.units.map((u) => [u.id, u.type, u.owner, u.row, u.col, u.transportedByUnitId || u.dockedOnCarrierId || ''])));
  console.log(JSON.stringify(boards[f.board].state.grid));
}
if (failures.length) {
  failures.slice(0, 40).forEach((f) => console.log(`board ${f.board} ${f.desc}: server only [${f.onlyS.join(' ')}] client only [${f.onlyC.join(' ')}]`));
  console.log(`Movement parity check FAILED (${failures.length} differences in ${cases} moves).`);
  process.exit(1);
}
console.log(`Movement parity check passed. (${cases} units and stacks on ${boards.length} boards; ${reachable} reachable squares; maxUnitsPerTile ${config.maxUnitsPerTile})`);
