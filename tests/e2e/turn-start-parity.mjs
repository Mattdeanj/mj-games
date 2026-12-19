// Rules audit: what happens at the start of a fleet's turn (the resource phase), offline and online.
// The client engine (offline / vs computer, `applyResourcePhase` in 14-local-engine.js) and the server
// engine (online, `applyResourcePhase` in server/gameEngine.ts) must agree on: King of the Hill points
// (only the fleet holding the hill island WITH a dock scores, once per turn of its own), Smear the
// Engineer points (the fleet carrying the engineer flag), shipyard income, dock storage and the supply
// chain into the bank, the Harbor Town central yard changing hands and its sailboats, Arctic iceberg
// drift, and SEAL Teams, Marines and aircraft left loose on a friendly ship's square boarding it.
// Boards start from real maps of each mode, then islands, docks, stored goods, flags and loose units
// are shuffled; several turns are chained so carry-over counts.
// Agreed rules are checked too: points go only to the fleet whose turn it is, never two in a turn,
// a hill without a dock scores nothing, and nothing boards an enemy's ship.
// Run: node tests/e2e/turn-start-parity.mjs   ("Turn start parity check passed.")   BOARDS=60 SEED=7
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 40);
const TURNS = Number(process.env.TURNS || 6);
const seeded = (start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rand = seeded(Number(process.env.SEED || 1) * 7919);
const pick = (list) => list[Math.floor(rand() * list.length)];

const SCENARIOS = [
  { objectiveMode: 'king_of_hill', boardLayoutMode: 'open_ocean' },
  { objectiveMode: 'king_of_hill', boardLayoutMode: 'three_isles' },
  { objectiveMode: 'king_of_hill', boardLayoutMode: 'strait', playerCount: 3 },
  { objectiveMode: 'smear_engineer', boardLayoutMode: 'open_ocean' },
  { objectiveMode: 'harbor_town' },
  { objectiveMode: 'carrier_elimination', boardLayoutMode: 'arctic' },
  { objectiveMode: 'carrier_elimination', boardLayoutMode: 'random', playerCount: 4 },
];

const { server, url } = await startTestServer(Number(process.env.PORT || 3231));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);

const bases = [];
for (const scenario of SCENARIOS) {
  const n = scenario.playerCount || 2;
  const seatModes = Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 'host']));
  await page.evaluate((s) => window.__nw.start({ weatherMode: 'clear', fogOfWar: false, localPlayerCount: s.n, ...s.scenario, seatModes: s.seatModes }, {}), { scenario, seatModes, n });
  await page.waitForTimeout(400);
  const base = await page.evaluate(() => window.__nw.run(`JSON.parse(JSON.stringify(currentGameState))`));
  if (!base || !base.units) throw new Error(`no state for ${JSON.stringify(scenario)}`);
  bases.push({ scenario, base });
}

let nextId = 0;
const fresh = (state, type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const made = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...made, id: `t${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const islandAt = (state, row, col) => (state.islands || []).find((island) => (island.cells?.length ? island.cells : [island]).some((c) => c.row === row && c.col === col)) || null;

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const { scenario, base } = bases[b % bases.length];
  const state = JSON.parse(JSON.stringify(base));
  state.log = [];
  state.winner = null;
  const seats = Object.keys(state.players).map(Number).filter((p) => p >= 1 && p <= 4).sort();
  const isWater = (r, c) => state.grid?.[r]?.[c] === 0;
  // Islands change hands, get or lose docks and goods.
  (state.islands || []).forEach((island) => {
    const roll = rand();
    island.owner = roll < 0.25 ? null : pick(seats);
    island.hasDock = Boolean(island.owner) && rand() < 0.6;
    island.storedResources = island.hasDock ? Math.floor(rand() * 4) : 0;
  });
  seats.forEach((p) => { state.players[p].bank = Math.floor(rand() * 10); });
  if (state.hillPoints) seats.forEach((p) => { state.hillPoints[p] = Math.floor(rand() * 4); });
  if (state.flagPoints) seats.forEach((p) => { state.flagPoints[p] = Math.floor(rand() * 4); });
  if (seats.length >= 3 && rand() < 0.4) state.teams = Object.fromEntries(seats.map((p, i) => [p, i % 2 ? 'B' : 'A']));
  const ships = state.units.filter((u) => typeof u.owner === 'number' && !u.isAircraft && !u.dockedOnCarrierId && !u.transportedByUnitId && engine.unitRules[u.type]?.terrainAllowed?.includes('water') && !engine.unitRules[u.type]?.terrainAllowed?.includes('island'));
  // Engineer flag on a random ship (Smear the Engineer), sometimes nobody.
  if (scenario.objectiveMode === 'smear_engineer') {
    state.units.forEach((u) => { if (u.carryingFlagOwner === 'engineer') delete u.carryingFlagOwner; });
    if (ships.length && rand() < 0.75) pick(ships).carryingFlagOwner = 'engineer';
  }
  // Harbor Town: a ship (any side) parks on the central yard.
  if (scenario.objectiveMode === 'harbor_town' && state.shipyards?.length && ships.length && rand() < 0.7) {
    const yard = state.shipyards[0];
    const ship = pick(ships);
    ship.row = yard.row; ship.col = yard.col;
  }
  // Loose units: SEALs, Marines and aircraft left on a ship's square (own or enemy).
  const extra = [];
  for (let i = 0; i < 6; i += 1) {
    if (!ships.length) break;
    const host = pick(ships);
    const owner = rand() < 0.75 ? host.owner : pick(seats);
    const type = pick(['seal', 'marine', 'marine_raider', 'plane', 'f35', 'drone', 'helicopter', 'f22']);
    extra.push(fresh(state, type, owner, host.row, host.col));
  }
  // The hill: sometimes a dock right on it for whoever holds it.
  if (state.hill && rand() < 0.6) {
    const hillIsland = islandAt(state, state.hill.row, state.hill.col);
    if (hillIsland) { hillIsland.owner = pick(seats); hillIsland.hasDock = rand() < 0.7; }
  }
  state.units.push(...extra);
  state.units.forEach((u) => { if (u.type === 'submarine' && rand() < 0.3 && isWater(u.row, u.col)) u.submerged = true; });
  boards.push({ label: `${scenario.objectiveMode}/${scenario.boardLayoutMode || '-'} #${b}`, state, seats, diceSeed: Math.floor(rand() * 1e9) });
}

const snapshot = (s, seats) => ({
  units: s.units.map((u) => `${u.id}:${u.type}:${u.owner}@${u.row},${u.col} hp${u.hp} d${u.dockedOnCarrierId || '-'} t${u.transportedByUnitId || '-'} s${u.carryingSealTeamId || '-'} f${u.carryingFlagOwner || '-'}`).sort().join(' | '),
  islands: (s.islands || []).map((i) => `${i.id ?? i.name}:${i.owner ?? '-'}:${i.hasDock ? 'D' : '-'}:${i.storedResources ?? 0}`).join(' '),
  banks: seats.map((p) => `${p}:${s.players[p]?.bank}`).join(' '),
  hill: seats.map((p) => `${p}:${(s.hillPoints || {})[p] ?? 0}`).join(' '),
  flags: seats.map((p) => `${p}:${(s.flagPoints || {})[p] ?? 0}`).join(' '),
  yards: (s.shipyards || []).map((y) => `${y.player}@${y.row},${y.col}`).join(' '),
  sailboats: (s.decorativeSailboats || []).map((b) => `${b.row},${b.col}`).join(' '),
  captured: Boolean(s.harborTownCaptured),
  winner: s.winner ?? null,
  // Online logs name aircraft by type id ("f35"), offline by label; the event must match.
  log: s.log.map((line) => line.replace(/^(Player \d) .+ auto-loaded onto .+ at turn start\.$/, '$1 aircraft auto-loaded onto a ship at turn start.')).join(' / '),
});

// One chain of turns: each fleet in seat order gets its resource phase.
const chain = (applyPhase, board, seededFn, snap) => {
  let state = JSON.parse(JSON.stringify(board.state));
  const snaps = [];
  const realRandom = Math.random;
  Math.random = seededFn(board.diceSeed);
  try {
    for (let t = 0; t < 6 && !state.winner; t += 1) {
      const player = board.seats[t % board.seats.length];
      state.activePlayer = player;
      state.turn = 1 + Math.floor(t / board.seats.length);
      state.log = [];
      const before = JSON.parse(JSON.stringify(state));
      state = applyPhase(state, player);
      snaps.push({ ...snap(state, board.seats), player, before, after: JSON.parse(JSON.stringify(state)) });
    }
  } finally { Math.random = realRandom; }
  return snaps;
};

const failures = [];
const ruleBreaks = [];
const tally = { phases: 0, hill: 0, engineer: 0, income: 0, boarded: 0, yardChanges: 0 };
const BATCH = 8;
for (let i = 0; i < boards.length; i += BATCH) {
  const batch = boards.slice(i, i + BATCH);
  const source = `(() => {
    const seeded = ${seeded.toString()};
    const snap = ${snapshot.toString()};
    const chain = ${chain.toString()};
    const list = ${JSON.stringify(batch)};
    return list.map((board) => chain(applyResourcePhase, board, seeded, snap).map(({ before, after, ...rest }) => rest));
  })()`;
  const clientAnswers = await page.evaluate((code) => window.__nw.run(code), source);
  batch.forEach((board, k) => {
    const sv = chain(engine.applyResourcePhase, board, seeded, snapshot);
    const cl = clientAnswers[k];
    for (let t = 0; t < Math.max(sv.length, cl.length); t += 1) {
      const a = sv[t]; const c = cl[t];
      if (!a || !c) { failures.push(`${board.label} turn ${t}: one engine stopped early (server ${sv.length}, client ${cl.length})`); break; }
      const keys = Object.keys(c).filter((key) => key !== 'player');
      const diff = keys.filter((key) => JSON.stringify(a[key]) !== JSON.stringify(c[key]));
      if (diff.length) {
        failures.push(`${board.label} turn ${t} (player ${a.player}): ${diff.map((key) => `${key}\n    server: ${JSON.stringify(a[key])}\n    client: ${JSON.stringify(c[key])}`).join('\n  ')}`);
        break;
      }
    }
    // Agreed rules, on the server's answers (parity covers the client).
    sv.forEach(({ before, after, player }, t) => {
      tally.phases += 1;
      const label = `${board.label} turn ${t} (player ${player})`;
      for (const key of ['hillPoints', 'flagPoints']) {
        board.seats.forEach((p) => {
          const gain = ((after[key] || {})[p] ?? 0) - ((before[key] || {})[p] ?? 0);
          if (gain && p !== player) ruleBreaks.push(`${label}: player ${p} gained ${key} on another fleet's turn`);
          if (gain > 1) ruleBreaks.push(`${label}: ${gain} ${key} in one turn`);
          if (gain === 1) tally[key === 'hillPoints' ? 'hill' : 'engineer'] += 1;
        });
      }
      if (before.hill && before.objectiveMode === 'king_of_hill') {
        const hillIsland = islandAt(before, before.hill.row, before.hill.col);
        const scored = ((after.hillPoints || {})[player] ?? 0) > ((before.hillPoints || {})[player] ?? 0);
        const territory = engine.worldMapRules.isWorldState(before);
        const holds = Boolean(hillIsland) && hillIsland.owner === player && (hillIsland.hasDock || territory);
        if (scored && !holds) ruleBreaks.push(`${label}: hill point without holding the hill with a dock (owner ${hillIsland?.owner}, dock ${hillIsland?.hasDock})`);
        if (!scored && holds && !before.winner) ruleBreaks.push(`${label}: held the hill with a dock but scored nothing`);
      }
      if ((after.flagPoints || {})[player] > (before.flagPoints || {})[player]) {
        if (!before.units.some((u) => u.owner === player && u.carryingFlagOwner === 'engineer')) ruleBreaks.push(`${label}: engineer point without the flag`);
      }
      if (after.log.some((line) => line.includes('shipyard income'))) tally.income += 1;
      if (JSON.stringify(after.shipyards) !== JSON.stringify(before.shipyards)) tally.yardChanges += 1;
      after.units.forEach((u) => {
        const hostId = u.transportedByUnitId || u.dockedOnCarrierId;
        if (!hostId) return;
        const was = before.units.find((x) => x.id === u.id);
        if (was && (was.transportedByUnitId || was.dockedOnCarrierId)) return;
        tally.boarded += 1;
        const host = after.units.find((x) => x.id === hostId);
        if (!host) ruleBreaks.push(`${label}: ${u.type} ${u.id} boarded a missing ship`);
        else if (host.owner !== u.owner) ruleBreaks.push(`${label}: ${u.type} ${u.id} (player ${u.owner}) boarded player ${host.owner}'s ${host.type}`);
        else if (host.row !== u.row || host.col !== u.col) ruleBreaks.push(`${label}: ${u.type} ${u.id} boarded from another square`);
      });
    });
  });
}

await browser.close();
server.close();

console.log(`Boards ${boards.length} (${SCENARIOS.length} map/mode kinds), turn starts ${tally.phases}: hill points ${tally.hill}, engineer points ${tally.engineer}, income ${tally.income}, units boarded ${tally.boarded}, yard changes ${tally.yardChanges}.`);
if (pageErrors.length) console.log(`Page errors:\n  ${[...new Set(pageErrors)].slice(0, 5).join('\n  ')}`);
if (failures.length) console.log(`Engines disagree (${failures.length}):\n  ${failures.slice(0, 6).join('\n  ')}`);
if (ruleBreaks.length) console.log(`Rule breaks (${ruleBreaks.length}):\n  ${[...new Set(ruleBreaks)].slice(0, 10).join('\n  ')}`);
if (failures.length || ruleBreaks.length || pageErrors.length) process.exit(1);
console.log('Turn start parity check passed.');
process.exit(0);
