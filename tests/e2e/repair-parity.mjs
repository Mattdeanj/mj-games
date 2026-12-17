// Rules audit: carrier repairs at the shipyard (build phase, 1 HP for repairCostPerHp, once a
// turn, a damaged carrier sitting on your shipyard). The client engine (offline / vs computer,
// applyLocalRepairCarrier) and the server (online, repairCarrierAtShipyard) must agree; the
// shipyard menu's Repair key and the computer's list of build moves must offer a repair exactly
// when it would go through. Plain, team and harbor-town games.
// Run: node tests/e2e/repair-parity.mjs   ("Repair parity check passed.")
// BOARDS=400 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 300);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...base, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3223));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'build'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = []; s.shipyards = []; s.flags = [];
  return JSON.parse(JSON.stringify(s));
})()`));

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const players = rand() < 0.4 ? [1, 2] : [1, 2, 3];
  const harbor = rand() < 0.25;
  const teams = players.length === 3 && rand() < 0.5 ? pick([{ 1: 'A', 2: 'B', 3: 'A' }, { 1: 'A', 2: 'A', 3: 'B' }, { 1: 'B', 2: 'A', 3: 'A' }]) : null;
  const yardSpots = [[1, 1], [10, 10], [1, 10], [6, 6]];
  const yards = harbor
    ? [{ row: 6, col: 6, player: pick(players) }]
    : players.map((p, i) => ({ row: yardSpots[i][0], col: yardSpots[i][1], player: p }));
  const units = [];
  const mover = pick(players);
  const spots = [...yards.map((y) => [y.row, y.col]), [4, 4], [8, 2]];
  for (const owner of players) {
    const [r, c] = owner === mover ? pick(spots) : pick(spots);
    const cv = unit('carrier', owner, r, c);
    if (rand() < 0.8) cv.hp = 1 + Math.floor(rand() * (cv.maxHp - 1));
    if (rand() < 0.2) cv.repairedThisTurn = true;
    units.push(cv);
  }
  // Sometimes a second carrier of the mover's on the same yard (one damaged, one not).
  if (rand() < 0.15) { const y = pick(yards); units.push(unit('carrier', mover, y.row, y.col)); }
  const state = {
    ...base,
    objectiveMode: harbor ? 'harbor_town' : 'carrier',
    gauntletFriendlyPlayers: harbor ? players : undefined,
    grid, units, shipyards: yards, activePlayer: mover,
    players: Object.fromEntries(players.map((p) => [p, { ...(base.players[1] || {}), bank: Math.floor(rand() * 5) }])),
  };
  if (teams) state.teams = teams;
  boards.push({ state, mover });
}

const failures = [];
const tally = { repaired: 0, refused: 0, cpuOffers: 0, keyOffers: 0 };
const BATCH = 50;
for (let i = 0; i < boards.length; i += BATCH) {
  const batch = boards.slice(i, i + BATCH);
  const clientAnswers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const keepResolve = applyLocalResolvedState; const keepToast = showToast;
    const keepState = currentGameState; const keepLocal = localPlayerNumber;
    try {
      return list.map(({ state, mover }) => {
        let captured = null; let toast = '';
        applyLocalResolvedState = (next) => { captured = next; };
        showToast = (text) => { toast = String(text); };
        currentGameState = JSON.parse(JSON.stringify(state));
        localPlayerNumber = mover;
        // The shipyard menu's Repair key (renderBuildButtons).
        // The shipyard menu's Repair key: render the menu and read the key.
        renderBuildButtons(currentGameState);
        const keyEl = [...buildStructureList.querySelectorAll('button')].find((el) => el.dataset.sortLabel === 'Repair Carrier');
        const keyCarrier = keyEl ? { usable: !keyEl.disabled } : null;
        const cpuOffers = getLegalBuildActions(currentGameState, mover).some((a) => a.type === 'repair_carrier');
        applyLocalRepairCarrier();
        const after = captured;
        return {
          ok: Boolean(after), toast,
          hp: after ? after.units.filter((u) => u.type === 'carrier').map((u) => u.id + ':' + u.hp).join(' ') : '',
          bank: after ? after.players[mover].bank : null,
          key: keyCarrier,
          cpuOffers,
        };
      });
    } finally {
      applyLocalResolvedState = keepResolve; showToast = keepToast; currentGameState = keepState; localPlayerNumber = keepLocal;
    }
  })()`), batch);
  batch.forEach((board, index) => {
    const cl = clientAnswers[index];
    const label = `board ${i + index} (${board.state.objectiveMode}${board.state.teams ? ', teams' : ''}, player ${board.mover})`;
    let sv; let err = '';
    try { sv = engine.repairCarrierAtShipyard(JSON.parse(JSON.stringify(board.state)), board.mover); } catch (e) { err = e.message; }
    const ok = Boolean(sv);
    if (ok) tally.repaired += 1; else tally.refused += 1;
    if (ok !== cl.ok) { failures.push(`${label}: online ${ok ? 'repairs' : `refuses (${err})`}, offline ${cl.ok ? 'repairs' : `refuses (${cl.toast})`}`); return; }
    if (ok) {
      const hp = sv.units.filter((u) => u.type === 'carrier').map((u) => `${u.id}:${u.hp}`).join(' ');
      if (hp !== cl.hp || sv.players[board.mover].bank !== cl.bank) failures.push(`${label}: online ${hp} bank ${sv.players[board.mover].bank}, offline ${cl.hp} bank ${cl.bank}`);
    }
    if (cl.cpuOffers) tally.cpuOffers += 1;
    if (cl.cpuOffers !== ok) failures.push(`${label}: the computer ${cl.cpuOffers ? 'offers' : 'does not offer'} a repair, but it would ${ok ? 'go through' : `be refused (${err})`}`);
    if (cl.key) tally.keyOffers += 1;
    if (cl.key && cl.key.usable && !ok) failures.push(`${label}: the shipyard menu shows a Repair key, but the repair is refused (${err})`);
    if (!cl.key && ok) failures.push(`${label}: no Repair key in the shipyard menu, but a repair would go through`);
  });
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.slice(0, 40).join('\n'));
  console.log(`Repair parity check FAILED (${failures.length} problems on ${boards.length} boards).`);
  process.exit(1);
}
console.log(`Repair parity check passed. (${boards.length} boards: ${tally.repaired} repairs, ${tally.refused} refused, ${tally.keyOffers} Repair keys, ${tally.cpuOffers} computer repairs)`);
