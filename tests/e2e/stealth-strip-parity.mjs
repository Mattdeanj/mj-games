// Rules audit: what strips stealth, probed square by square. A stealthy unit (F-35, F-22, B-2,
// submarine, SWCC, SEAL Team) can only be shot from next door, and gives no return fire, unless
// the other side has a drone within 2 squares of it (not a submerged sub) or, for aircraft, an
// active air-defence cruiser within 2 squares. This puts one spotter (a drone or a cruiser: the
// shooter's own, a teammate's, the enemy's, a lost one, one docked or carried, a cruiser gone
// radar-silent) on every square within 3 of the target, in clear weather and in fog, and checks:
// - client engine (offline / vs computer) and server engine (online) give the same answer for the
//   attack, its range and dice, visibility, return fire both ways, torpedo, Tomahawk and the
//   special weapon (SM-6, Harpoon, JASSM);
// - the answers keep the rule above: no shot of any kind at a stealthy unit 2+ away unless a live
//   spotter on the shooter's side covers it, and no return fire at one unless it does.
// Run: node tests/e2e/stealth-strip-parity.mjs   ("Stealth strip parity check passed.")
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const extras = require(`${ROOT}/shared/naval-extras.js`);

const ATTACKERS = (process.env.ATTACKERS || 'cruiser,destroyer,battleship,plane,stealth_bomber,submarine,helicopter,f35,frigate').split(',');
const TARGETS = [
  ['f35'], ['f22'], ['stealth_bomber'], ['submarine'], ['submarine', { submerged: true }], ['swcc'], ['seal'],
  ['plane'], ['destroyer'], // not stealthy: controls
];
const RADIUS = 3;
const DRONE_REVEAL = Math.max(1, engine.unitRules.drone.revealRadius || 1);
const CRUISER_RADAR = extras.CRUISER_RADAR;

const unit = (id, type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  return { ...base, id, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

// Spotters, relative to player 1 (the shooter). live: does it count for player 1's side?
const SPOTTERS = {
  none: null,
  ownDrone: { type: 'drone', owner: 1, live: true },
  allyDrone: { type: 'drone', owner: 3, live: true, teams: true },
  enemyDrone: { type: 'drone', owner: 2, live: false },
  lostDrone: { type: 'drone', owner: 1, live: false, extra: { hp: 0 } },
  dockedDrone: { type: 'drone', owner: 1, live: false, extra: { dockedOnCarrierId: 'home1' } },
  carriedDrone: { type: 'drone', owner: 1, live: false, extra: { transportedByUnitId: 'home1' } },
  ownCruiser: { type: 'cruiser', owner: 1, live: true },
  allyCruiser: { type: 'cruiser', owner: 3, live: true, teams: true },
  enemyCruiser: { type: 'cruiser', owner: 2, live: false },
  silentCruiser: { type: 'cruiser', owner: 1, live: false, extra: { radarOn: false } },
  lostCruiser: { type: 'cruiser', owner: 1, live: false, extra: { hp: 0 } },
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
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.turn = 3;
  return JSON.parse(JSON.stringify(s));
})()`));
const ROW = 6;
const width = base.grid[0].length;
const grid = base.grid.map((row) => row.slice());
for (let r = ROW - RADIUS; r <= ROW + RADIUS; r += 1) for (let c = 0; c < width; c += 1) grid[r][c] = 0;
base.grid = grid;
await page.evaluate((b) => window.__nw.run(`(() => { window.__stealthBase = ${JSON.stringify(b)}; return true; })()`), base);

const isStealthy = (type) => type !== 'flag_bridge' && Boolean(engine.unitRules[type].stealthAdjacentOnly);
const dist = (a, b) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col);

const cases = [];
for (const weather of ['clear', 'foggy']) {
  for (const attackerType of ATTACKERS) {
    for (const [targetType, targetExtra = {}] of TARGETS) {
      for (let d = 1; d <= 4; d += 1) {
        const a = unit('a', attackerType, 1, ROW, 2, { torpedoLoaded: true, tomahawkCharges: 1, specialCharges: 1 });
        const t = unit('t', targetType, 2, ROW, 2 + d, { specialCharges: 1, ...targetExtra });
        for (const [spotterName, spec] of Object.entries(SPOTTERS)) {
          const offsets = spec ? [] : [[0, 0, true]];
          if (spec) {
            for (let dr = -RADIUS; dr <= RADIUS; dr += 1) {
              for (let dc = -RADIUS; dc <= RADIUS; dc += 1) {
                if (Math.abs(dr) + Math.abs(dc) > RADIUS) continue;
                const row = t.row + dr; const col = t.col + dc;
                if ((row === a.row && col === a.col) || (row === t.row && col === t.col)) continue;
                offsets.push([row, col]);
              }
            }
          }
          for (const [row, col] of offsets) {
            const units = [{ ...a }, { ...t }, unit('home1', 'carrier', 1, 0, 0), unit('home2', 'carrier', 2, 0, width - 1), unit('home3', 'carrier', 3, base.grid.length - 1, 0)];
            let spotter = null;
            if (spec) {
              spotter = unit('spot', spec.type, spec.owner, row, col, spec.extra || {});
              units.push(spotter);
            }
            const teams = spec?.teams ? { 1: 'A', 3: 'A', 2: 'B' } : undefined;
            // What the rule says strips the target's stealth for player 1's side (and the
            // shooter's, when it is the one shooting).
            // The shooter counts as a spotter too when it is a cruiser (its own radar) or a drone.
            const spotters = [...(spotter && spec.live ? [spotter] : []), ...(['cruiser', 'drone'].includes(attackerType) ? [a] : [])];
            const covers = (who) => spotters.some((s) => (s.type === 'drone'
              ? dist(s, who) <= DRONE_REVEAL && !(who.type === 'submarine' && who.submerged)
              : Boolean(engine.unitRules[who.type].isAircraft) && dist(s, who) <= CRUISER_RADAR));
            cases.push({
              label: `${weather}: ${attackerType} -> ${targetType}${targetExtra.submerged ? ' (submerged)' : ''} at ${d}, ${spotterName}${spec ? ` at ${row},${col}` : ''}`,
              weather, teams, units,
              stripped: covers(t),
              stealthy: isStealthy(targetType),
              d,
            });
          }
        }
      }
    }
  }
}

const buildState = (c) => {
  const state = JSON.parse(JSON.stringify(base));
  state.units = JSON.parse(JSON.stringify(c.units));
  state.weatherMode = c.weather;
  if (state.settings) state.settings.weatherMode = c.weather;
  if (c.teams) state.teams = c.teams;
  return state;
};

const serverAnswer = (state) => {
  const a = state.units.find((u) => u.id === 'a');
  const t = state.units.find((u) => u.id === 't');
  const fired = extras.getSpecialWeapon(a) ? engine.fireSpecialWeapon(state, 1, 'a', 't') : { error: 'no weapon' };
  return {
    can: engine.canAttackTarget(a, t, state),
    range: engine.getAttackRange(a, t, state),
    dice: engine.getAttackDice(a, t, state),
    visible: engine.isUnitVisibleToOwner(state, 1, t),
    fireBack: engine.canUnitCounterattackAgainst(t, a, state),
    fireBackAt: engine.canUnitCounterattackAgainst(a, t, state),
    torpedo: engine.isValidTorpedoTarget(a, t, state),
    tomahawk: engine.isValidTomahawkTarget(a, t, state),
    special: !fired.error,
  };
};

const failures = [];
const ruleBreaks = [];
const tally = { cases: cases.length, stripped: 0, longShots: 0, fireBackAtStealth: 0 };
const BATCH = 600;
for (let i = 0; i < cases.length; i += BATCH) {
  const batch = cases.slice(i, i + BATCH);
  const clientAnswers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const base = window.__stealthBase;
    return list.map((c) => {
      const state = JSON.parse(JSON.stringify(base));
      state.units = c.units;
      state.weatherMode = c.weather;
      if (state.settings) state.settings.weatherMode = c.weather;
      if (c.teams) state.teams = c.teams;
      const a = state.units.find((u) => u.id === 'a');
      const t = state.units.find((u) => u.id === 't');
      return {
        can: canAttackTarget(a, t, state),
        range: getUnitAttackRange(a, t, state),
        dice: getUnitAttackDice(a, t, state),
        visible: isUnitVisibleToOwner(state, 1, t),
        fireBack: canUnitCounterattackAgainst(t, a, state),
        fireBackAt: canUnitCounterattackAgainst(a, t, state),
        torpedo: isValidTorpedoTarget(a, t, state),
        tomahawk: isValidTomahawkTarget(a, t, state),
        special: NavalExtras.getSpecialTargets(state, a, getSpecialWeaponContext(state)).some((u) => u.id === 't'),
      };
    });
  })()`), batch.map((c) => ({ units: c.units, weather: c.weather, teams: c.teams })));
  batch.forEach((c, index) => {
    const s = serverAnswer(buildState(c));
    const cl = clientAnswers[index];
    for (const key of Object.keys(s)) {
      if (s[key] !== cl[key]) failures.push(`${c.label}: ${key} server ${s[key]} vs client ${cl[key]}`);
    }
    if (c.stripped && c.stealthy) tally.stripped += 1;
    if (c.stealthy && c.d > 1 && (cl.can || cl.tomahawk || cl.special)) tally.longShots += 1;
    if (c.stealthy && cl.fireBackAt) tally.fireBackAtStealth += 1;
    if (c.units[1].type === 'submarine' && !c.units[1].submerged && cl.fireBackAt && engine.unitRules[c.units[0].type].canAttackSub === false) {
      tally.subFireBackByNonSubHunter = (tally.subFireBackByNonSubHunter || 0) + 1;
    }
    // The rule itself, on the client's answers (they match the server's or a difference is listed).
    if (c.stealthy && c.d > 1 && !c.stripped) {
      const torpedoOk = c.units[1].type === 'submarine';
      for (const key of ['can', 'tomahawk', 'special', ...(torpedoOk ? [] : ['torpedo'])]) {
        if (cl[key]) ruleBreaks.push(`${c.label}: ${key} allowed at ${c.d} with no spotter covering it`);
      }
    }
    // A submerged sub can't open fire (canUnitInitiateManualAttack), so return fire at one never comes up.
    const submergedShooter = c.units[1].type === 'submarine' && c.units[1].submerged;
    if (c.stealthy && !c.stripped && !submergedShooter && cl.fireBackAt) ruleBreaks.push(`${c.label}: return fire at a stealthy attacker no spotter covers`);
  });
}

await browser.close();
server.close();
if (failures.length || ruleBreaks.length) {
  console.log([...failures.slice(0, 40), ...ruleBreaks.slice(0, 40)].join('\n'));
  console.log(`Stealth strip parity check FAILED (${failures.length} engine differences, ${ruleBreaks.length} rule breaks in ${cases.length} cases).`);
  process.exit(1);
}
console.log(`Stealth strip parity check passed. (${tally.cases} cases; ${tally.stripped} with stealth stripped, ${tally.longShots} long shots at stealthy units allowed, ${tally.fireBackAtStealth} return fire at stealthy units; ${tally.subFireBackByNonSubHunter || 0} of those from a unit that can't attack subs)`);
