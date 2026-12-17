// Rules audit: zombie mode. A zombie fleet's kill turns the sunk unit (and whatever it carries)
// into a zombie; zombies only strike adjacent squares. The client engine (offline / vs computer)
// and the server engine (online) must agree on every attack kind, both directions (zombie on
// human, human on zombie, return fire included). Each case fixes the dice to one value, fires,
// and compares owner and hit points of every unit afterwards.
// Run: node tests/e2e/zombie-parity.mjs   ("Zombie parity check passed.")   CASES=600 SEED=7
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rand() * list.length)];

const unit = (id, type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  return { ...base, id, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const ATTACKERS = ['destroyer', 'cruiser', 'battleship', 'submarine', 'frigate', 'carrier', 'plane', 'f35', 'f22', 'helicopter', 'stealth_bomber', 'swcc'];
const TARGETS = ['destroyer', 'cruiser', 'battleship', 'submarine', 'frigate', 'carrier', 'swcc', 'plane', 'helicopter'];
const KINDS = ['attack', 'attack', 'attack', 'special', 'torpedo', 'tomahawk'];
const ROLLS = [0.99, 0.6, 0.01];

function makeCase() {
  const zombieAttacks = rand() < 0.6;
  const attackerOwner = zombieAttacks ? 2 : 1;
  const targetOwner = zombieAttacks ? 1 : 2;
  const attackerType = pick(ATTACKERS);
  const targetType = pick(TARGETS);
  const distance = pick([1, 1, 2, 3]);
  let kind = pick(KINDS);
  if (kind === 'torpedo' && attackerType !== 'submarine') kind = 'attack';
  if (kind === 'tomahawk' && !['destroyer', 'cruiser', 'submarine', 'battleship'].includes(attackerType)) kind = 'attack';
  const extra = {};
  if (kind === 'torpedo') extra.torpedoLoaded = true;
  if (kind === 'tomahawk') extra.tomahawkLoaded = true;
  const targetRule = engine.unitRules[targetType];
  const units = [
    unit('a', attackerType, attackerOwner, 7, 8 - distance, extra),
    unit('t', targetType, targetOwner, 7, 8, { hp: 1 + Math.floor(rand() * targetRule.hp) }),
    unit('home1', 'carrier', 1, 0, 0),
    unit('home2', 'carrier', 2, 14, 14),
  ];
  if (targetType === 'carrier' && rand() < 0.6) units.push(unit('tp', 'plane', targetOwner, 7, 8, { dockedOnCarrierId: 't' }));
  if (rand() < 0.25 && targetType !== 'destroyer') units.push(unit('te', 'destroyer', targetOwner, 7, 8, { hp: 1 }));
  return { name: `${zombieAttacks ? 'zombie' : 'human'} ${attackerType} ${kind} -> ${targetType} at ${distance}`, units, act: { kind, id: 'a', target: 't' }, activePlayer: attackerOwner };
}

function withRoll(value, fn) {
  const real = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = real; }
}

function runServer(state, act, player) {
  try {
    switch (act.kind) {
      case 'attack': {
        // The online attack handler's checks (server/roomManager.ts) before it resolves.
        const a = state.units.find((u) => u.id === act.id);
        const t = state.units.find((u) => u.id === act.target);
        const distance = Math.abs(a.row - t.row) + Math.abs(a.col - t.col);
        if (t.owner === player || a.owner !== player || !engine.canUnitInitiateManualAttack(a)
          || !engine.canAttackTarget(a, t, state) || distance > engine.getAttackRange(a, t, state)) return null;
        return engine.resolveAttack([act.id], act.target, state);
      }
      case 'special': { const r = engine.fireSpecialWeapon(state, player, act.id, act.target); return r.error ? null : r.state; }
      case 'torpedo': return engine.fireTorpedo(act.id, act.target, state);
      case 'tomahawk': return engine.fireTomahawk(act.id, act.target, state);
      default: throw new Error(act.kind);
    }
  } catch { return null; }
}

const summary = (before, state) => {
  if (!state) return 'refused';
  const out = Object.fromEntries(state.units
    .filter((u) => ['a', 't', 'tp', 'te'].includes(u.id))
    .map((u) => [u.id, `${u.owner}:${Math.max(0, u.hp)}`]));
  const same = before.units.every((u) => !(u.id in out) || out[u.id] === `${u.owner}:${Math.max(0, u.hp)}`)
    && before.units.length === state.units.length;
  return same && !state.units.find((u) => u.id === 'a')?.hasActed ? 'refused' : JSON.stringify(out);
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3219));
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
  s.objectiveMode = 'zombie'; s.zombiePlayers = [2]; s.zombiePlayer = 2;
  return JSON.parse(JSON.stringify(s));
})()`));

const failures = [];
const counts = { checked: 0, infected: 0, refused: 0 };
const CASES = Number(process.env.CASES || 300);
for (let i = 0; i < CASES; i += 1) {
  const scenario = makeCase();
  for (const roll of ROLLS) {
    const state = { ...base, activePlayer: scenario.activePlayer, units: scenario.units.map((u) => ({ ...u })), log: [] };
    const serverState = withRoll(roll, () => runServer(JSON.parse(JSON.stringify(state)), scenario.act, scenario.activePlayer));
    const clientState = await page.evaluate(({ state, act, roll }) => window.__nw.run(`(() => {
      const state = ${JSON.stringify(state)};
      const act = ${JSON.stringify(act)};
      const real = Math.random; Math.random = () => ${roll};
      const keep = applyLocalResolvedState; let captured = null;
      applyLocalResolvedState = (next) => { captured = next; };
      const keepToast = typeof showToast === 'function' ? showToast : null;
      try {
        if (act.kind === 'attack') captured = resolveAttackOnState(state, { attackerIds: [act.id], targetId: act.target }, { activePlayer: state.activePlayer });
        else {
          currentGameState = state;
          if (act.kind === 'special') applyLocalFireSpecial(act.id, act.target);
          if (act.kind === 'torpedo') applyLocalFireTorpedo(act.id, act.target);
          if (act.kind === 'tomahawk') applyLocalFireTomahawk(act.id, act.target);
        }
      } catch (e) { captured = null; } finally { Math.random = real; applyLocalResolvedState = keep; }
      return captured ? JSON.parse(JSON.stringify(captured)) : null;
    })()`), { state, act: scenario.act, roll });
    counts.checked += 1;
    const s = summary(state, serverState);
    const c = summary(state, clientState);
    const label = `${scenario.name} (rolls ${roll})`;
    if (s !== c) failures.push(`${label}: server ${s} vs client ${c}`);
    if (s === 'refused') { counts.refused += 1; continue; }
    const after = JSON.parse(s);
    if (after.t && after.t.startsWith(`${scenario.activePlayer}:`)) counts.infected += 1;
    // Zombies only bite adjacent squares.
    const attackerIsZombie = scenario.activePlayer === 2;
    if (attackerIsZombie && Math.abs(scenario.units[0].col - 8) > 1 && after.t !== `1:${scenario.units[1].hp}`) {
      failures.push(`${label}: a zombie hit from range ${JSON.stringify(after)}`);
    }
    // Every kill by a zombie (guns, missiles, torpedoes, Tomahawks) infects instead of sinking.
    if (attackerIsZombie && !after.t) failures.push(`${label}: a zombie sank its target instead of infecting it ${JSON.stringify(after)}`);
    // Something a zombie sinks comes back as a zombie at full strength, with its cargo.
    if (attackerIsZombie && after.t?.startsWith('2:') && after.tp && !after.tp.startsWith('2:')) {
      failures.push(`${label}: infected carrier kept a human plane ${JSON.stringify(after)}`);
    }
    if (process.env.VERBOSE) console.log(label, s);
  }
}

await browser.close();
server.close();
if (failures.length) {
  console.log(failures.slice(0, 40).join('\n'));
  console.log(`Zombie parity check FAILED (${failures.length} of ${counts.checked}).`);
  process.exit(1);
}
console.log(`Zombie parity check passed. (${counts.checked} attacks, ${counts.infected} infections, ${counts.refused} refused by both)`);
