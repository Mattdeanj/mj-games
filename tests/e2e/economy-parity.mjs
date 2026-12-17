// Rules audit: world map turn economy, and whose turn comes next. Whole continents earn
// Marines at the start of a turn (Risk's continent bonus); a player places them on land they
// hold (the rest take up border positions at the end of the turn; computers mass theirs at
// once); once a turn, in the build phase, troops regroup through territory their side holds
// (fortify). At the end of a turn play passes to the next seat still in the game (in a carrier
// game, a side whose carrier is gone is skipped). The client engine (offline / vs computer)
// and the server engine (online) must agree on all of it.
// Run: node tests/e2e/economy-parity.mjs   ("Economy parity check passed.")   CASES=300 SEED=7
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const World = engine.worldMapRules;

let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rand() * list.length)];

const unit = (id, type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  return { ...base, id, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3223));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', localPlayerCount: 3, seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(800);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = [];
  s.units = s.units.filter((u) => u.type === 'dock');
  return JSON.parse(JSON.stringify(s));
})()`));
if (!World.isWorldState(base)) throw new Error('not a world map state');
const PLAYERS = Object.keys(base.players).map(Number).sort();
if (PLAYERS.length < 3) throw new Error(`expected 3 players, got ${PLAYERS}`);

const lookup = World.getCellTerritoryLookup(base);
const territories = [...lookup.cellsById.keys()];
const size = base.boardSize || base.gridSize || 30;
const dockCells = new Set(base.units.map((u) => `${u.row},${u.col}`));
const freeCells = (id) => lookup.cellsById.get(id).filter((c) => !dockCells.has(`${c.row},${c.col}`));
const allLand = territories.flatMap((id) => freeCells(id));
const corners = [[0, 0], [size - 1, size - 1], [0, size - 1]];

function makeState() {
  let n = 0;
  const units = [];
  // A few continents taken whole now and then, so bonuses come up.
  const owners = new Map();
  territories.forEach((id) => owners.set(id, rand() < 0.15 ? null : pick(PLAYERS)));
  if (rand() < 0.5) {
    const lucky = pick(PLAYERS);
    const start = pick(territories);
    const prefix = start.split('_')[0];
    territories.filter((id) => id.split('_')[0] === prefix).forEach((id) => owners.set(id, lucky));
  }
  territories.forEach((id) => {
    const owner = owners.get(id);
    const cells = freeCells(id);
    if (!owner || !cells.length) return;
    const count = Math.floor(rand() * 4);
    const cell = pick(cells);
    for (let i = 0; i < count; i += 1) units.push(unit(`t${n += 1}`, pick(['marine', 'marine', 'marine_raider']), owner, cell.row, cell.col));
  });
  PLAYERS.forEach((p, i) => { if (rand() < 0.8) units.push(unit(`c${p}`, 'carrier', p, corners[i][0], corners[i][1])); });
  const islands = base.islands.map((island) => (island.territoryId ? { ...island, owner: owners.get(island.territoryId) ?? null } : island));
  const players = {};
  PLAYERS.forEach((p) => { players[p] = { ...base.players[p], bank: Math.floor(rand() * 20), reinforcements: Math.floor(rand() * 6), fortifiedTurn: rand() < 0.3 ? 4 : undefined }; });
  return {
    ...base, units, islands, players, log: [], turn: 4, activePlayer: pick(PLAYERS), firstPlayer: 1,
    phase: rand() < 0.5 ? 'build' : 'action', objectiveMode: pick(['carrier_elimination', 'carrier_elimination', 'domination']),
  };
}

const summary = (state) => {
  if (!state) return 'refused';
  if (state.error) return `threw ${state.error}`;
  const units = state.units.filter((u) => u.type !== 'dock')
    .map((u) => `${u.owner}:${u.type}@${u.row},${u.col}${u.transportedByUnitId ? '^' : ''}`).sort();
  const players = PLAYERS.map((p) => `${p}:${state.players[p]?.bank}/${state.players[p]?.reinforcements || 0}/${state.players[p]?.fortifiedTurn ?? '-'}`);
  return JSON.stringify({ units, players, active: state.activePlayer, winner: state.winner || null });
};

function seeded(n) { let s = n; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
function withDice(n, fn) {
  const real = Math.random; Math.random = seeded(n);
  try { return fn(); } catch (e) { return { error: e.message }; } finally { Math.random = real; }
}
const clientRun = (state, code, diceSeed) => page.evaluate(({ state, code, diceSeed }) => window.__nw.run(`(() => {
  const state = ${JSON.stringify(state)};
  let s = ${diceSeed}; const real = Math.random;
  Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  try { ${code} } catch (e) { return { error: e.message }; } finally { Math.random = real; }
})()`), { state, code, diceSeed });
// Runs a local action on a state: the action reads and replaces currentGameState.
const viaCurrent = (call) => `
  currentGameState = cloneGameState(state);
  const before = currentGameState;
  ${call};
  return currentGameState === before ? null : JSON.parse(JSON.stringify(currentGameState));`;

const OPS = ['resource', 'autoplace', 'autoplace_focus', 'place', 'fortify', 'end_turn'];
const failures = [];
const counts = Object.fromEntries(OPS.map((op) => [op, { checked: 0, changed: 0, refused: 0 }]));
const CASES = Number(process.env.CASES || 300);
for (let index = 0; index < CASES; index += 1) {
  const op = OPS[index % OPS.length];
  const state = makeState();
  const player = state.activePlayer;
  const diceSeed = Math.floor(rand() * 1e9);
  let server; let client; let name = op;
  if (op === 'resource') {
    server = withDice(diceSeed, () => engine.applyResourcePhase(JSON.parse(JSON.stringify(state)), player));
    client = await clientRun(state, `return JSON.parse(JSON.stringify(applyResourcePhase(state, ${player})));`, diceSeed);
  } else if (op === 'autoplace' || op === 'autoplace_focus') {
    const focus = op === 'autoplace_focus';
    server = withDice(diceSeed, () => { const s = JSON.parse(JSON.stringify(state)); engine.autoPlaceReinforcements(s, player, focus); return s; });
    client = await clientRun(state, `const s = cloneGameState(state); autoPlaceLocalReinforcements(s, ${player}, ${focus}); return JSON.parse(JSON.stringify(s));`, diceSeed);
  } else if (op === 'place') {
    const cell = pick(allLand);
    const count = 1 + Math.floor(rand() * 4);
    name = `place ${count} at ${cell.row},${cell.col}`;
    server = withDice(diceSeed, () => { const r = engine.placeReinforcement(JSON.parse(JSON.stringify(state)), player, cell.row, cell.col, count); return r.error ? null : r.state; });
    client = await clientRun(state, viaCurrent(`applyLocalPlaceReinforcement(${cell.row}, ${cell.col}, ${count})`), diceSeed);
  } else if (op === 'fortify') {
    const own = state.units.filter((u) => u.owner === player && u.type !== 'carrier');
    if (!own.length) { index -= 1; continue; }
    const first = pick(own);
    const group = own.filter((u) => u.row === first.row && u.col === first.col).filter((u, i) => i === 0 || rand() < 0.6).map((u) => u.id);
    if (rand() < 0.7) state.phase = 'build';
    // Mostly a square the rules offer (when there is one), sometimes anywhere.
    const offered = World.getFortifyCells(state.units.filter((u) => group.includes(u.id)), state, (s, a, b) => a === b);
    const cell = offered.length && rand() < 0.7 ? pick(offered) : pick(allLand);
    name = `fortify ${group.length} from ${first.row},${first.col} to ${cell.row},${cell.col} (${state.phase})`;
    // The online handler: the active player, in the build phase, then the shared rules.
    server = withDice(diceSeed, () => {
      if (state.phase !== 'build') return null;
      const r = engine.fortifyTroops(JSON.parse(JSON.stringify(state)), player, group, cell.row, cell.col);
      return r.error ? null : r.state;
    });
    client = await clientRun(state, viaCurrent(`if (state.phase === 'build') applyLocalFortify(${JSON.stringify(group)}, ${cell.row}, ${cell.col})`), diceSeed);
  } else {
    // Who plays next. The online end_turn handler picks with getNextPlayerInRotation.
    state.phase = 'build';
    state.players[player].reinforcements = 0;
    const order = PLAYERS;
    const next = engine.getNextPlayerInRotation(state, player, order, null);
    name = `end turn of ${player} (${state.objectiveMode}, carriers ${state.units.filter((u) => u.type === 'carrier').map((u) => u.owner).join('') || 'none'})`;
    server = { ...state, activePlayer: next };
    const clientNext = await clientRun(state, `currentGameState = cloneGameState(state); applyLocalEndTurn(); return currentGameState.activePlayer;`, diceSeed);
    client = clientNext?.error ? clientNext : { ...state, activePlayer: clientNext };
  }
  counts[op].checked += 1;
  const s = summary(server);
  const c = summary(client);
  if (s !== c) failures.push(`${name}: server ${s}\n    vs client ${c}`);
  else if (s === 'refused') counts[op].refused += 1;
  else if (s !== summary(state)) counts[op].changed += 1;
}

await browser.close();
server.close();
const report = OPS.map((op) => `${op} ${counts[op].checked} (${counts[op].changed} changed, ${counts[op].refused} refused)`).join(', ');
if (failures.length) {
  console.log(failures.slice(0, Number(process.env.SHOW || 10)).join('\n'));
  console.log(`Economy parity check FAILED (${failures.length}). ${report}`);
  process.exit(1);
}
console.log(`Economy parity check passed. ${report}`);
