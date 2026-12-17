// Rules audit: world map Risk battles. Troops against troops roll Risk dice (3 attack vs 2
// defence, ties to the defender); one troop stays home across a border; troops aboard a ship
// storm a shore next to them; winners move in and take the territory. The client engine
// (offline / vs computer) and the server engine (online, with the attack handler's own checks
// from server/roomManager.ts) must accept the same battles and leave the same board.
// Each case feeds both engines the same seeded dice.
// Run: node tests/e2e/world-parity.mjs   ("World parity check passed.")   CASES=600 SEED=7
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

const { server, url } = await startTestServer(Number(process.env.PORT || 3221));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
await page.waitForTimeout(800);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = [];
  s.units = s.units.filter((u) => u.type === 'dock');
  return JSON.parse(JSON.stringify(s));
})()`));
if (!World.isWorldState(base)) throw new Error('not a world map state');

const lookup = World.getCellTerritoryLookup(base);
const territories = [...lookup.cellsById.keys()];
const size = base.boardSize || base.gridSize || 30;
const dockCells = new Set(base.units.map((u) => `${u.row},${u.col}`));
const freeCells = (id) => lookup.cellsById.get(id).filter((c) => !dockCells.has(`${c.row},${c.col}`));
const seaNextTo = (id) => {
  const out = [];
  lookup.cellsById.get(id).forEach((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
    const r = c.row + dr; const col = c.col + dc;
    if (r < 0 || col < 0 || r >= size || col >= size || lookup.byKey.has(`${r},${col}`)) return;
    out.push({ row: r, col });
  }));
  return out;
};
const TROOPS = ['marine', 'marine', 'marine', 'marine_raider', 'seal'];

function makeCase() {
  const to = pick(territories);
  const neighbours = territories.filter((id) => id !== to && World.areTerritoriesAdjacent(id, to));
  const far = territories.filter((id) => id !== to && !World.areTerritoriesAdjacent(id, to));
  const shore = seaNextTo(to);
  const kind = pick(['border', 'border', 'border', 'same', 'far', 'sea', 'sea']);
  if (kind === 'sea' && !shore.length) return null;
  if (kind === 'border' && !neighbours.length) return null;
  const from = kind === 'same' ? to : kind === 'border' ? pick(neighbours) : kind === 'far' ? pick(far) : 'sea';
  const units = [];
  const flags = () => {
    const extra = {};
    const r = rand();
    if (r < 0.15) extra.attackedThisTurn = true;
    else if (r < 0.3) { extra.movedThisTurn = true; extra.hasActed = true; }
    else if (r < 0.4) extra.aircraftActionStage = 'attacked';
    return extra;
  };
  const attackers = 1 + Math.floor(rand() * 4);
  const defenders = Math.floor(rand() * 4);
  if (kind === 'sea') {
    const cell = pick(shore);
    units.push(unit('ship', 'amphibious', 1, cell.row, cell.col));
    for (let i = 0; i < attackers; i += 1) units.push(unit(`a${i}`, pick(TROOPS), 1, cell.row, cell.col, { transportedByUnitId: 'ship', ...flags() }));
  } else {
    const cells = freeCells(from);
    if (!cells.length) return null;
    for (let i = 0; i < attackers; i += 1) { const c = pick(cells); units.push(unit(`a${i}`, pick(TROOPS), 1, c.row, c.col, flags())); }
  }
  const targetCells = freeCells(to);
  if (!targetCells.length) return null;
  for (let i = 0; i < defenders; i += 1) { const c = pick(targetCells); units.push(unit(`d${i}`, pick(TROOPS), 2, c.row, c.col)); }
  // Something to aim at even with no defenders: a stray own troop or nothing.
  const targetId = defenders ? `d${Math.floor(rand() * defenders)}` : null;
  if (!targetId) return null;
  units.push(unit('home1', 'carrier', 1, 0, 0), unit('home2', 'carrier', 2, size - 1, size - 1));
  const islands = base.islands.map((island) => (island.territoryId === to ? { ...island, owner: 2 }
    : island.territoryId === from ? { ...island, owner: 1 } : island));
  return {
    name: `${kind} ${attackers}v${defenders} ${from}->${to}`,
    units, islands, lead: 'a0', targetId, mode: pick(['risk_round', 'risk_blitz']), diceSeed: Math.floor(rand() * 1e9),
  };
}

function seeded(n) { let s = n; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
function withDice(n, fn) {
  const real = Math.random; Math.random = seeded(n);
  try { return fn(); } finally { Math.random = real; }
}

function runServer(state, lead, targetId, mode) {
  // The online attack handler's checks (server/roomManager.ts 'attack'), then resolveAttack.
  const player = state.activePlayer;
  const target = state.units.find((u) => u.id === targetId);
  const a = state.units.find((u) => u.id === lead);
  if (!a || !target || target.owner === player || state.phase !== 'action') return null;
  // A troop battle (Risk): the lead only needs to be yours and the armies able to fight.
  if (a.owner === player && World.isRiskBattle(a, target, state)) {
    if (!World.canRiskAttack(state, a, target, (s, x, y) => engine.areOwnersAllied ? engine.areOwnersAllied(s, x, y) : x === y)) return null;
    return engine.resolveAttack([lead], targetId, state, mode);
  }
  const distance = Math.abs(a.row - target.row) + Math.abs(a.col - target.col);
  const checks = { own: a.owner === player, ready: engine.canUnitInitiateManualAttack(a), can: engine.canAttackTarget(a, target, state),
    dice: (engine.unitRules[a.type]?.attackDice ?? 0) > 0, range: distance <= engine.getAttackRange(a, target, state) };
  if (Object.values(checks).some((ok) => !ok)) { if (process.env.WHY) console.log('server refused', JSON.stringify(checks), distance, engine.getAttackRange(a, target, state)); return null; }
  return engine.resolveAttack([lead], targetId, state, mode);
}

const summary = (before, state) => {
  if (!state) return 'refused';
  const units = state.units.filter((u) => u.id !== 'home1' && u.id !== 'home2' && u.type !== 'dock')
    .map((u) => `${u.id}:${u.owner}@${u.row},${u.col}${u.transportedByUnitId ? '^' : ''}`).sort();
  const owners = state.islands.filter((i) => i.territoryId).map((i) => `${i.territoryId}=${i.owner ?? '-'}`).sort();
  const beforeUnits = before.units.filter((u) => u.id !== 'home1' && u.id !== 'home2' && u.type !== 'dock')
    .map((u) => `${u.id}:${u.owner}@${u.row},${u.col}${u.transportedByUnitId ? '^' : ''}`).sort();
  if (JSON.stringify(units) === JSON.stringify(beforeUnits) && !state.lastRiskBattle) return 'refused';
  return JSON.stringify({ units, owners, winner: state.winner || null, battle: state.lastRiskBattle ? { won: state.lastRiskBattle.won, rounds: state.lastRiskBattle.rounds.length } : null });
};

const failures = [];
const counts = { checked: 0, fought: 0, refused: 0, won: 0 };
const CASES = Number(process.env.CASES || 300);
let made = 0;
for (let guard = 0; made < CASES && guard < CASES * 20; guard += 1) {
  const scenario = makeCase();
  if (!scenario) continue;
  made += 1;
  const state = { ...base, units: scenario.units.map((u) => ({ ...u })), islands: scenario.islands, log: [] };
  const serverState = withDice(scenario.diceSeed, () => {
    try { return runServer(JSON.parse(JSON.stringify(state)), scenario.lead, scenario.targetId, scenario.mode); } catch (e) { return { error: e.message }; }
  });
  const clientState = await page.evaluate(({ state, lead, targetId, mode, diceSeed }) => window.__nw.run(`(() => {
    const state = ${JSON.stringify(state)};
    let s = ${diceSeed}; const real = Math.random;
    Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    try {
      const next = resolveAttackOnState(state, { attackerIds: [${JSON.stringify(lead)}], targetId: ${JSON.stringify(targetId)}, attackMode: ${JSON.stringify(mode)} }, { activePlayer: state.activePlayer, showToastOnError: false });
      return next ? JSON.parse(JSON.stringify(next)) : null;
    } catch (e) { return { error: e.message }; } finally { Math.random = real; }
  })()`), { state, lead: scenario.lead, targetId: scenario.targetId, mode: scenario.mode, diceSeed: scenario.diceSeed });
  counts.checked += 1;
  if (serverState?.error || clientState?.error) { failures.push(`${scenario.name}: threw (server ${serverState?.error}, client ${clientState?.error})`); continue; }
  const s = summary(state, serverState);
  const c = summary(state, clientState);
  const leadFlags = (({ attackedThisTurn, movedThisTurn, aircraftActionStage }) => JSON.stringify({ attackedThisTurn, movedThisTurn, aircraftActionStage }))(scenario.units.find((u) => u.id === scenario.lead));
  if (s !== c) failures.push(`${scenario.name} ${scenario.mode} lead ${leadFlags}: server ${s}\n    vs client ${c}`);
  if (s === 'refused') { counts.refused += 1; continue; }
  counts.fought += 1;
  if (JSON.parse(s).battle?.won) counts.won += 1;
  if (process.env.VERBOSE) console.log(scenario.name, s);
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.slice(0, Number(process.env.SHOW || 20)).join('\n'));
  console.log(`World parity check FAILED (${failures.length} of ${counts.checked}).`);
  process.exit(1);
}
console.log(`World parity check passed. (${counts.checked} battles tried, ${counts.fought} fought, ${counts.won} won, ${counts.refused} refused by both)`);
