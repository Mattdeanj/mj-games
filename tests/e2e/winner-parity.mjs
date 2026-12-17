// Rules audit: who has won. The client engine (offline / vs computer, `updateWinner` in
// 10-npc-factions.js) and the server (online, `updateWinner` in server/gameEngine.ts) must name the
// same winner (or none) for the same board: carrier elimination with and without teams, points
// modes (king of the hill, pirate killer, engineer flags) including ties and allied ties, zombies,
// domination, gauntlet / harbor town rounds, on random boards with 2 to 4 fleets.
// Run: node tests/e2e/winner-parity.mjs   ("Winner parity check passed.")
// STATES=3000 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const STATES = Number(process.env.STATES || 2000);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rand() * list.length)];

const TYPES = ['carrier', 'destroyer', 'submarine', 'cruiser', 'f35', 'plane', 'helicopter', 'marine', 'frigate', 'battleship', 'tower', 'mine'];
const MODES = ['carrier_elimination', 'carrier_elimination', 'king_of_hill', 'pirate_killer', 'smear_engineer', 'zombie', 'domination', 'gauntlet', 'harbor_town', 'capture_flag'];
const TEAM_SETS = {
  3: [{ 1: 1, 3: 1, 2: 2 }, { 1: 1, 2: 1, 3: 2 }],
  4: [{ 1: 1, 3: 1, 2: 2, 4: 2 }, { 1: 1, 2: 1, 3: 1, 4: 2 }],
};

let nextId = 0;
const makeUnit = (type, owner) => {
  const rule = engine.unitRules[type];
  nextId += 1;
  return {
    id: `u${nextId}`, type, owner, row: Math.floor(rand() * 12), col: Math.floor(rand() * 12),
    hp: rule.hp, maxHp: rule.hp, isAircraft: Boolean(rule.isAircraft), hasActed: false,
    attackedThisTurn: false, movedThisTurn: false, cargo: 0,
  };
};

const states = [];
for (let i = 0; i < STATES; i += 1) {
  const count = pick([2, 3, 3, 4]);
  const players = {};
  const playerNumbers = [];
  for (let p = 1; p <= count; p += 1) { players[p] = { name: `P${p}` }; playerNumbers.push(p); }
  const mode = pick(MODES);
  const teams = TEAM_SETS[count] && rand() < 0.6 ? { ...pick(TEAM_SETS[count]) } : undefined;
  const units = [];
  for (const p of playerNumbers) {
    if (rand() < 0.6) units.push(makeUnit('carrier', p));
    const others = Math.floor(rand() * 3);
    for (let k = 0; k < others; k += 1) units.push(makeUnit(pick(TYPES), p));
  }
  if (rand() < 0.3) units.push(makeUnit('pirate', 'pirate'));
  const score = () => Object.fromEntries(playerNumbers.map((p) => [p, Math.floor(rand() * 7)]));
  const state = {
    phase: 'action', turn: 5, activePlayer: 1, winner: null, players, units, log: [], islands: [],
    shipyards: playerNumbers.map((p) => ({ player: p, row: p, col: p })),
    objectiveMode: mode, teams,
  };
  if (mode === 'king_of_hill') {
    state.hill = { pointsToWin: 5, row: 6, col: 6 };
    state.hillPoints = Object.fromEntries(playerNumbers.map((p) => [p, Math.floor(rand() * 7)]));
  }
  if (mode === 'pirate_killer') state.piratePoints = Object.fromEntries(playerNumbers.map((p) => [p, 7 + Math.floor(rand() * 5)]));
  if (mode === 'smear_engineer') state.flagPoints = Object.fromEntries(playerNumbers.map((p) => [p, 3 + Math.floor(rand() * 4)]));
  if (mode === 'zombie') {
    state.zombiePlayers = rand() < 0.7 ? [pick(playerNumbers)] : playerNumbers.slice(-2);
    state.teams = undefined;
  }
  if (mode === 'gauntlet' || mode === 'harbor_town') {
    state.gauntletFriendlyPlayers = [1];
    state.gauntletEnemyPlayers = playerNumbers.filter((p) => p !== 1);
    state.gauntletRound = 1 + Math.floor(rand() * 10);
    state.harborTownCaptured = rand() < 0.5;
    state.teams = undefined;
  }
  if (rand() < 0.15) { score(); }
  states.push(state);
}

const { server, url } = await startTestServer(Number(process.env.PORT || 3219));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);

const clientResults = await page.evaluate((list) => {
  window.__winnerStates = list;
  return window.__nw.run(`(() => window.__winnerStates.map((s) => {
    const copy = JSON.parse(JSON.stringify(s));
    updateWinner(copy);
    return { winner: copy.winner ?? null, pending: copy.gauntletPendingRound ?? null };
  }))()`);
}, states);

let failures = 0;
const byMode = {};
states.forEach((s, index) => {
  const copy = JSON.parse(JSON.stringify(s));
  engine.updateWinner(copy);
  const serverResult = { winner: copy.winner ?? null, pending: copy.gauntletPendingRound ?? null };
  const clientResult = clientResults[index];
  byMode[s.objectiveMode] = byMode[s.objectiveMode] || { checked: 0, won: 0 };
  byMode[s.objectiveMode].checked += 1;
  if (clientResult.winner) byMode[s.objectiveMode].won += 1;
  if (JSON.stringify(serverResult) !== JSON.stringify(clientResult)) {
    failures += 1;
    if (failures <= 8) {
      console.log(`Mismatch (${s.objectiveMode}, ${Object.keys(s.players).length} fleets, teams ${JSON.stringify(s.teams || null)}):`,
        'client', JSON.stringify(clientResult), 'server', JSON.stringify(serverResult),
        'scores', JSON.stringify(s.hillPoints || s.piratePoints || s.flagPoints || null),
        'carriers', JSON.stringify(s.units.filter((u) => u.type === 'carrier').map((u) => u.owner)));
    }
  }
});

await browser.close();
server.close();
console.log('States checked by mode:', JSON.stringify(byMode));
if (failures) {
  console.log(`${failures} of ${states.length} states disagree.`);
  process.exit(1);
}
console.log('Winner parity check passed.');
process.exit(0);
