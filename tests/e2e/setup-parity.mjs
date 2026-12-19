// Rules audit: how a game starts, offline and online. The same lobby settings must give the same
// opening board in the client (offline / vs computer, `createInitialLocalGameState` in 06-game-state.js)
// and on the server (online, `createInitialGameState` in server/roomManager.ts): the same islands and
// their values, the same starting fleets on the same squares, banks, shipyards, flags, the hill, teams,
// zombie seats, wave settings, the first player and the water/land grid.
// Both sides run with the same seeded Math.random, so random maps must come out identical too.
// Agreed rules checked as well: every seat starts with a fleet (a carrier where carriers matter), fleets
// start on water, and no square holds two fleets' ships.
// Run: node tests/e2e/setup-parity.mjs   ("Setup parity check passed.")   GAMES=200 SEED=7
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const room = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 120);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 104729);
const pick = (list) => list[Math.floor(rand() * list.length)];

const OBJECTIVES = ['carrier_elimination', 'domination', 'capture_flag', 'king_of_hill', 'smear_engineer', 'pirate_killer', 'zombie', 'gauntlet', 'harbor_town'];
const LAYOUTS = ['random', 'open_ocean', 'three_isles', 'arctic', 'strait', 'world_map'];
const TEAMS = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2', 'p23_vs_p1'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p14_vs_p23', 'p123_vs_p4'] };

const makeSettings = () => {
  const objectiveMode = pick(OBJECTIVES);
  const n = pick([2, 2, 3, 4]);
  const settings = {
    objectiveMode,
    boardLayoutMode: pick(LAYOUTS),
    localPlayerCount: n,
    localTeamMode: pick(TEAMS[n]),
    weatherMode: pick(['clear', 'foggy', 'stormy']),
    islandDensity: pick(['scarce', 'normal', 'dense']),
    openOceanStartingResources: pick([10, 20, 30, 40, 50]),
    firstPlayer: pick([1, 1, 2]),
    seatModes: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, i === 0 ? 'host' : pick(['host', 'cpu'])])),
  };
  if (rand() < 0.4) settings.playerStartingResources = Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, pick([10, 20, 30, 40, 50])]));
  if (objectiveMode === 'zombie') settings.zombiePlayers = [pick(Array.from({ length: n }, (_, i) => i + 1))];
  if (objectiveMode === 'gauntlet' || objectiveMode === 'harbor_town') {
    settings.gauntletStyle = pick(['solo', 'coop']);
    settings.gauntletDifficulty = pick(['normal', 'extreme']);
  }
  return settings;
};

// The parts of a starting state that decide how the game plays.
const summarize = (state) => {
  const seats = Object.keys(state.players || {}).map(Number).filter((p) => (state.units || []).some((u) => u.owner === p) || (state.players[p]?.bank ?? 0) > 0).sort();
  const sortBy = (list, key) => [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return {
    turn: state.turn,
    activePlayer: state.activePlayer,
    firstPlayer: state.firstPlayer,
    phase: state.phase,
    objectiveMode: state.objectiveMode,
    weatherMode: state.weatherMode,
    winRules: state.winRules,
    gauntletRound: state.gauntletRound ?? null,
    gauntletFriendlyPlayers: state.gauntletFriendlyPlayers ?? null,
    gauntletEnemyPlayers: state.gauntletEnemyPlayers ?? null,
    zombiePlayers: state.zombiePlayers || [],
    teams: Object.fromEntries(Object.entries(state.teams || {}).filter(([p]) => seats.includes(Number(p)))),
    banks: Object.fromEntries(seats.map((p) => [p, state.players[p]?.bank ?? 0])),
    grid: (state.grid || []).map((row) => row.join('')).join('/'),
    islands: sortBy((state.islands || []).map((i) => ({ at: `${i.row},${i.col}`, value: i.value, owner: i.owner ?? null, dock: !!i.hasDock, tower: !!i.hasTower, stored: i.storedResources || 0, cells: (i.cells || []).map((c) => `${c.row},${c.col}`).sort().join(' '), frozen: !!i.isFrozen, rocky: !!i.isRocky, fort: !!i.isFortified, town: !!i.isHarborTown, territory: i.territoryId ?? null })), (i) => i.at),
    units: sortBy((state.units || []).map((u) => ({ key: `${u.owner}:${u.type}@${u.row},${u.col}`, hp: u.hp, maxHp: u.maxHp, carrier: u.dockedOnCarrierId ? 'docked' : '', carried: u.transportedByUnitId ? 'carried' : '', submerged: !!u.submerged, loaded: [u.torpedoLoaded, u.tomahawkLoaded, u.mineCount ?? null].join('/') })), (u) => `${u.key}|${u.carrier}|${u.carried}|${u.hp}`),
    shipyards: sortBy((state.shipyards || []).map((y) => `${y.player}@${y.row},${y.col}`), (y) => y),
    flags: sortBy((state.flags || []).map((f) => `${f.owner ?? f.player ?? ''}@${f.row},${f.col}${f.carrierId ? ' carried' : ''}`), (f) => f),
    hill: state.hill ? `${state.hill.row},${state.hill.col}/${state.hill.pointsToWin}` : null,
    hillPoints: Object.fromEntries(seats.map((p) => [p, state.hillPoints?.[p] ?? 0])),
    flagPoints: Object.fromEntries(seats.map((p) => [p, state.flagPoints?.[p] ?? 0])),
    sailboats: (state.decorativeSailboats || []).length,
    log: state.log || [],
  };
};

const diff = (a, b, path = '') => {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return [`${path}: client ${a.length} items, server ${b.length} items`];
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => diff(a[key], b[key], `${path}.${key}`));
  }
  return [`${path}: client ${JSON.stringify(a)?.slice(0, 160)} / server ${JSON.stringify(b)?.slice(0, 160)}`];
};

const ruleProblems = (state, settings) => {
  const problems = [];
  const seats = Array.from({ length: Number(state.gauntletEnemyPlayers ? Math.max(...state.gauntletFriendlyPlayers, ...state.gauntletEnemyPlayers) : settings.localPlayerCount) }, (_, i) => i + 1);
  const friendly = state.gauntletFriendlyPlayers || seats;
  friendly.forEach((p) => {
    if (!state.units.some((u) => u.owner === p)) problems.push(`player ${p} starts with no units`);
    if (['carrier_elimination', 'zombie'].includes(state.objectiveMode) && !(state.zombiePlayers || []).includes(p) && !state.units.some((u) => u.owner === p && u.type === 'carrier')) problems.push(`player ${p} starts with no carrier`);
  });
  const owners = new Map();
  state.units.forEach((u) => {
    if (u.dockedOnCarrierId || u.transportedByUnitId) return;
    const land = state.grid?.[u.row]?.[u.col] === 1;
    const isLandUnit = ['infantry', 'tank', 'artillery', 'marine', 'troops', 'army', 'dock', 'tower', 'flag_bridge', 'iceberg'].includes(u.type) || u.owner === 'neutral';
    if (land && !isLandUnit) problems.push(`${u.owner}:${u.type} starts on land at ${u.row},${u.col}`);
    const key = `${u.row},${u.col}`;
    const seen = owners.get(key);
    const allied = seen != null && state.teams?.[seen] != null && state.teams[seen] === state.teams[u.owner];
    if (seen != null && seen !== u.owner && !allied) problems.push(`two fleets start on ${key} (${seen} and ${u.owner})`);
    owners.set(key, u.owner);
  });
  return problems;
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3233));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);

const failures = [];
const ruleFailures = [];
const counts = {};
const realRandom = Math.random;
for (let g = 0; g < GAMES; g += 1) {
  const settings = makeSettings();
  const seed = Math.floor(rand() * 1e9);
  const label = `${settings.objectiveMode}/${settings.boardLayoutMode}/${settings.localPlayerCount}p/${settings.localTeamMode}`;
  counts[settings.objectiveMode] = (counts[settings.objectiveMode] || 0) + 1;
  // As the app does: the lobby normalizes the settings, then starts the game offline or sends them to the server.
  const { client, normalized } = await page.evaluate(({ settings, seed, seededSource }) => window.__nw.run(`(() => {
    const realRandom = Math.random;
    const normalized = normalizeGameSetupSettings(${JSON.stringify(settings)});
    const saved = gameSetupSettings;
    gameSetupSettings = normalized; // the lobby sets this before starting (07-session-and-lobby.js)
    Math.random = (${seededSource})(${seed});
    try { return { client: JSON.parse(JSON.stringify(createInitialLocalGameState(normalized))), normalized: JSON.parse(JSON.stringify(normalized)) }; }
    finally { Math.random = realRandom; gameSetupSettings = saved; }
  })()`), { settings, seed, seededSource });
  Math.random = seeded(seed);
  let online;
  try { online = room.createInitialGameState(JSON.parse(JSON.stringify(normalized))); } finally { Math.random = realRandom; }
  if (!client || !client.units) { failures.push(`${label}: client made no state`); continue; }
  const differences = diff(summarize(client), summarize(online));
  if (differences.length) failures.push(`${label} ${JSON.stringify(settings)}\n    ${differences.slice(0, 6).join('\n    ')}`);
  ruleProblems(client, normalized).forEach((p) => ruleFailures.push(`${label} (client): ${p}`));
  ruleProblems(online, normalized).forEach((p) => ruleFailures.push(`${label} (server): ${p}`));
}

await browser.close();
server.close();
console.log(`Games set up: ${GAMES} (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')})`);
if (pageErrors.length) console.log('Page errors:', pageErrors.slice(0, 5));
if (failures.length || ruleFailures.length) {
  console.log(`Client and server disagree on ${failures.length} games:`);
  failures.slice(0, 12).forEach((f) => console.log(`  ${f}`));
  if (ruleFailures.length) console.log(`Rule problems (${ruleFailures.length}):`);
  [...new Set(ruleFailures)].slice(0, 20).forEach((f) => console.log(`  ${f}`));
  process.exit(1);
}
console.log('Setup parity check passed.');
process.exit(0);
