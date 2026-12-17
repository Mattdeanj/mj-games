// Rules audit: the client engine (offline / vs computer) and the server engine (online) must
// resolve the same attack the same way. Each scenario sets up the same units on both, fixes
// every dice roll to one value, fires, and compares every unit's hit points afterwards.
// Run: node tests/e2e/engine-parity.mjs   ("Engine parity check passed.")
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const unit = (id, type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  return { ...base, id, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

// Player 2's carrier at (7,8) with a destroyer escort; player 1 attacks it every way it can.
const escorted = (escortHp = 2) => [
  unit('cv2', 'carrier', 2, 7, 8),
  unit('dd2', 'destroyer', 2, 7, 8, { hp: escortHp }),
  unit('home1', 'carrier', 1, 0, 0),
];
const SCENARIOS = [
  { name: 'destroyer guns', units: [unit('a', 'destroyer', 1, 7, 6)], act: { kind: 'attack', id: 'a', target: 'cv2' } },
  { name: 'battleship guns', units: [unit('a', 'battleship', 1, 7, 5)], act: { kind: 'attack', id: 'a', target: 'cv2' } },
  { name: 'F-18 strike', units: [unit('a', 'plane', 1, 7, 7)], act: { kind: 'attack', id: 'a', target: 'cv2' } },
  { name: 'B-2 bombs', units: [unit('a', 'stealth_bomber', 1, 7, 7)], act: { kind: 'attack', id: 'a', target: 'cv2' } },
  { name: 'B-2 bombs, weak escort', escortHp: 1, units: [unit('a', 'stealth_bomber', 1, 7, 7)], act: { kind: 'attack', id: 'a', target: 'cv2' } },
  { name: 'submarine guns', units: [unit('a', 'submarine', 1, 7, 4)], act: { kind: 'attack', id: 'a', target: 'cv2' } },
  { name: 'F-18 Harpoon', units: [unit('a', 'plane', 1, 7, 6)], act: { kind: 'special', id: 'a', target: 'cv2' } },
  { name: 'B-2 JASSM', units: [unit('a', 'stealth_bomber', 1, 7, 5)], act: { kind: 'special', id: 'a', target: 'cv2' } },
  { name: 'cruiser SM-6', units: [unit('a', 'cruiser', 1, 7, 5)], act: { kind: 'special', id: 'a', target: 'cv2' } },
  { name: 'torpedo', units: [unit('a', 'submarine', 1, 7, 6, { torpedoLoaded: true })], act: { kind: 'torpedo', id: 'a', target: 'cv2' } },
  { name: 'Tomahawk', units: [unit('a', 'destroyer', 1, 7, 3, { tomahawkLoaded: true })], act: { kind: 'tomahawk', id: 'a', target: 'cv2' } },
  { name: 'pirate raid', units: [unit('a', 'pirate', 'pirate', 7, 6)], act: { kind: 'pirate', id: 'a', target: 'cv2' } },
  { name: 'pirate raid, weak escort', escortHp: 1, units: [unit('a', 'pirate', 'pirate', 7, 6)], act: { kind: 'pirate', id: 'a', target: 'cv2' } },
];
const ROLLS = [0.99, 0.6, 0.01];

function withRoll(value, fn) {
  const real = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = real; }
}

function runServer(state, act) {
  switch (act.kind) {
    case 'attack': return engine.resolveAttack([act.id], act.target, state);
    case 'special': return engine.fireSpecialWeapon(state, 1, act.id, act.target).state;
    case 'torpedo': return engine.fireTorpedo(act.id, act.target, state);
    case 'tomahawk': return engine.fireTomahawk(act.id, act.target, state);
    case 'pirate': return engine.resolvePirateAttackDirectly(state, act.id, act.target);
    default: throw new Error(act.kind);
  }
}

const hpMap = (state) => Object.fromEntries(state.units
  .filter((u) => ['a', 'cv2', 'dd2'].includes(u.id))
  .map((u) => [u.id, Math.max(0, u.hp)]));

const { server, url } = await startTestServer(Number(process.env.PORT || 3214));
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

const failures = [];
let checked = 0;
for (const scenario of SCENARIOS) {
  for (const roll of ROLLS) {
    const state = { ...base, units: [...escorted(scenario.escortHp), ...scenario.units].map((u) => ({ ...u })), log: [] };
    const serverState = withRoll(roll, () => runServer(JSON.parse(JSON.stringify(state)), scenario.act));
    const clientState = await page.evaluate(({ state, act, roll }) => window.__nw.run(`(() => {
      const state = ${JSON.stringify(state)};
      const act = ${JSON.stringify(act)};
      const real = Math.random; Math.random = () => ${roll};
      const keep = applyLocalResolvedState; let captured = null;
      applyLocalResolvedState = (next) => { captured = next; };
      try {
        if (act.kind === 'attack') captured = resolveAttackOnState(state, { attackerIds: [act.id], targetId: act.target }, { activePlayer: 1 });
        else if (act.kind === 'pirate') captured = resolvePirateAttackDirectly(state, act.id, act.target);
        else {
          currentGameState = state;
          if (act.kind === 'special') applyLocalFireSpecial(act.id, act.target);
          if (act.kind === 'torpedo') applyLocalFireTorpedo(act.id, act.target);
          if (act.kind === 'tomahawk') applyLocalFireTomahawk(act.id, act.target);
        }
      } finally { Math.random = real; applyLocalResolvedState = keep; }
      return captured ? JSON.parse(JSON.stringify(captured)) : null;
    })()`), { state, act: scenario.act, roll });
    checked += 1;
    const label = `${scenario.name} (rolls ${roll})`;
    if (!clientState) { failures.push(`${label}: the client refused the action`); continue; }
    const s = hpMap(serverState);
    const c = hpMap(clientState);
    if (JSON.stringify(s) !== JSON.stringify(c)) failures.push(`${label}: server ${JSON.stringify(s)} vs client ${JSON.stringify(c)}`);
    // The escort rule: while the destroyer on the carrier's tile is afloat, the carrier takes nothing.
    const fired = JSON.stringify(s) !== JSON.stringify(hpMap(state));
    if (scenario.act.target === 'cv2' && (s.dd2 || 0) > 0 && (s.cv2 ?? 0) < 5) {
      failures.push(`${label}: the carrier took damage while its escort is still afloat ${JSON.stringify(s)}`);
    }
    if (roll === 0.99 && !fired) failures.push(`${label}: nothing happened on a sure hit (scenario out of range?)`);
    if (process.env.VERBOSE) console.log(label, JSON.stringify(s));
  }
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.join('\n'));
  console.log(`Engine parity check FAILED (${failures.length} of ${checked}).`);
  process.exit(1);
}
console.log(`Engine parity check passed. (${checked} attacks)`);
