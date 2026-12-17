// Rules audit: who may attack whom, from how far, with how many dice, and who fires back.
// The client engine (offline / vs computer) and the server engine (online) must agree on every
// pair of unit types, at every distance, with each modifier that changes the answer: a submerged
// sub, a drone spotting the target, a frigate on the attacker's square, an enemy air-defence
// cruiser's radar, a ship gone radar-silent, a veteran attacker, an ally, the target on an island.
// Torpedo and Tomahawk targets too.
// Run: node tests/e2e/targeting-parity.mjs   ("Targeting parity check passed.")
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge']);
const TYPES = Object.keys(engine.unitRules).filter((t) => !SKIP.has(t));
const TARGETS = [...TYPES, 'flag_bridge'];

const unit = (id, type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  return { ...base, id, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

// The attacker (player 1) sits at (ROW, 2); the target (player 2) d squares east on the same row.
const ROW = 6;
const VARIANTS = {
  plain: () => [],
  drone: (a, t) => [unit('drone1', 'drone', 1, t.row + 1, t.col)],
  frigate: (a) => [unit('frig1', 'frigate', 1, a.row, a.col)],
  cruiserRadar: (a) => [unit('cg2', 'cruiser', 2, a.row + 1, a.col)],
  silentAttacker: (a) => { a.radarOn = false; return []; },
  silentTarget: (a, t) => { t.radarOn = false; return []; },
  veteran: (a) => { a.kills = 3; return []; },
  allied: (a, t, state) => { state.teams = { 1: 'A', 2: 'A' }; return []; },
  submerged: (a, t) => { if (t.type !== 'submarine') return null; t.submerged = true; return []; },
  submergedDrone: (a, t) => { if (t.type !== 'submarine') return null; t.submerged = true; return [unit('drone1', 'drone', 1, t.row + 1, t.col)]; },
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3215));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = [];
  return JSON.parse(JSON.stringify(s));
})()`));
// An island square to put land targets on, and a row of open water to line the rest up on.
const width = base.grid[0].length;
const cases = [];
for (const attackerType of TYPES) {
  for (const targetType of TARGETS) {
    for (let d = 1; d <= 6; d += 1) {
      for (const [variant, apply] of Object.entries(VARIANTS)) {
        const a = unit('a', attackerType, 1, ROW, 2, { torpedoLoaded: true, tomahawkCharges: 1 });
        const t = unit('t', targetType, 2, ROW, 2 + d);
        const teams = {};
        const extra = apply(a, t, teams);
        if (!extra) continue;
        const grid = base.grid.map((row) => row.slice());
        for (let c = 0; c < width; c += 1) { grid[ROW][c] = 0; grid[ROW + 1][c] = 0; }
        if (!engine.unitRules[targetType].terrainAllowed.includes('water')) continue;
        // Units that can stand on islands get a second case with the target on land.
        const units = [a, t, ...extra, unit('home1', 'carrier', 1, 0, 0), unit('home2', 'carrier', 2, 0, width - 1)];
        cases.push({ label: `${attackerType} -> ${targetType} at ${d}, ${variant}`, state: { ...base, ...teams, grid, units } });
        if (variant === 'plain' && engine.unitRules[targetType].terrainAllowed.includes('island')) {
          const landGrid = grid.map((row) => row.slice());
          landGrid[ROW][2 + d] = 1;
          cases.push({ label: `${attackerType} -> ${targetType} at ${d}, on an island`, state: { ...base, grid: landGrid, units: units.map((u) => ({ ...u })) } });
        }
      }
    }
  }
}

const serverAnswer = (state) => {
  const a = state.units.find((u) => u.id === 'a');
  const t = state.units.find((u) => u.id === 't');
  const can = engine.canAttackTarget(a, t, state);
  return {
    can,
    range: engine.getAttackRange(a, t, state),
    dice: engine.getAttackDice(a, t, state),
    manual: engine.canUnitInitiateManualAttack(a),
    fireBack: engine.canUnitCounterattackAgainst(t, a, state),
    torpedo: engine.isValidTorpedoTarget(a, t, state),
    tomahawk: engine.isValidTomahawkTarget(a, t, state),
  };
};

const failures = [];
const tally = { can: 0, fireBack: 0 };
const BATCH = 400;
for (let i = 0; i < cases.length; i += BATCH) {
  const batch = cases.slice(i, i + BATCH);
  const clientAnswers = await page.evaluate((states) => window.__nw.run(`(() => {
    const states = ${JSON.stringify(states)};
    return states.map((state) => {
      const a = state.units.find((u) => u.id === 'a');
      const t = state.units.find((u) => u.id === 't');
      return {
        can: canAttackTarget(a, t, state),
        range: getUnitAttackRange(a, t, state),
        dice: getUnitAttackDice(a, t, state),
        manual: canUnitInitiateManualAttack(a),
        fireBack: canUnitCounterattackAgainst(t, a, state),
        torpedo: isValidTorpedoTarget(a, t, state),
        tomahawk: isValidTomahawkTarget(a, t, state),
      };
    });
  })()`), batch.map((c) => c.state));
  batch.forEach((c, index) => {
    const s = serverAnswer(JSON.parse(JSON.stringify(c.state)));
    const cl = clientAnswers[index];
    if (s.can) tally.can += 1;
    if (s.fireBack) tally.fireBack += 1;
    for (const key of Object.keys(s)) {
      if (s[key] !== cl[key]) failures.push(`${c.label}: ${key} server ${s[key]} vs client ${cl[key]}`);
    }
  });
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.slice(0, 60).join('\n'));
  console.log(`Targeting parity check FAILED (${failures.length} differences in ${cases.length} cases).`);
  process.exit(1);
}
console.log(`Targeting parity check passed. (${cases.length} cases; ${tally.can} legal attacks, ${tally.fireBack} with return fire)`);
