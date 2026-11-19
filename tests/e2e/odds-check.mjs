#!/usr/bin/env node
/**
 * Checks the attack card's odds against the real rules: for each scenario the
 * predicted sink chance is compared with thousands of simulated volleys run
 * through the game's own attack resolver.
 *   node tests/e2e/odds-check.mjs
 */
import { startTestServer, launchBrowser } from './harness.mjs';

const RUNS = Number(process.env.RUNS || 3000);
const TOLERANCE = Number(process.env.TOLERANCE || 0.03);

// [name, units [owner, type, rowOffset, col, extras], index of selected unit, index of target]
const SCENARIOS = [
  ['destroyer vs adjacent frigate', [[1, 'destroyer', 0, 3], [2, 'frigate', 0, 4]], 0, 1],
  ['two destroyers vs amphibious', [[1, 'destroyer', 0, 2], [1, 'destroyer', 1, 3], [2, 'amphibious', 0, 4]], 0, 2],
  ['destroyer target sharing its tile', [[1, 'destroyer', 0, 2], [1, 'frigate', 0, 3], [2, 'destroyer', 0, 4], [2, 'destroyer', 0, 4]], 0, 2],
  ['escorted carrier', [[1, 'destroyer', 0, 1], [1, 'destroyer', 1, 2], [1, 'frigate', 0, 3], [2, 'carrier', 0, 4, { hp: 2 }], [2, 'destroyer', 0, 4, { hp: 1 }]], 0, 3],
  ['plane with flares', [[1, 'destroyer', 0, 2], [1, 'frigate', 0, 3], [2, 'plane', 0, 4, { flareLoaded: true }]], 0, 2],
  ['battleship vs destroyer', [[1, 'battleship', 0, 1], [2, 'destroyer', 0, 4]], 0, 1],
  ['amphibious with embarked marine', [[1, 'amphibious', 0, 3], [1, 'marine', 0, 3, { transport: 0 }], [2, 'destroyer', 0, 4, { hp: 1 }]], 0, 2],
  ['airborne plane joins destroyer', [[1, 'destroyer', 0, 2], [1, 'plane', 1, 4], [2, 'frigate', 0, 4]], 0, 2],
];

const { server, url } = await startTestServer(Number(process.env.PORT || 3215));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
let failures = 0;

for (const [name, units, selectedIndex, targetIndex] of SCENARIOS) {
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
  const result = await page.evaluate(([list, selected, targetSlot, runs]) => window.__nw.run(`(() => {
    const s = currentGameState;
    s.units = s.units.filter((u) => getUnitRule(u).isStructure);
    const mid = Math.floor(s.grid.length / 2);
    const made = [];
    ${JSON.stringify(list)}.forEach(([owner, type, dr, col, extra = {}]) => {
      const u = createUnitFromRules(s, owner, type, mid + dr, col, false);
      if (extra.hp) u.hp = extra.hp;
      if (extra.flareLoaded) u.flareLoaded = true;
      if (extra.transport !== undefined) u.transportedByUnitId = made[extra.transport].id;
      s.units.push(u);
      made.push(u);
    });
    s.activePlayer = 1; s.phase = 'action';
    selectedUnitId = made[${selected}].id;
    renderGame(s);
    const target = made[${targetSlot}];
    const plan = getVolleyPlan(currentGameState, target);
    let kills = 0;
    for (let run = 0; run < ${runs}; run += 1) {
      let st = cloneGameState(currentGameState);
      for (const group of plan.groups) {
        if (!st.units.some((u) => u.id === target.id)) break;
        const ids = group.map((u) => u.id).filter((id) => st.units.some((u) => u.id === id));
        if (!ids.length) continue;
        const next = resolveAttackOnState(st, { attackerIds: ids, targetId: target.id }, { activePlayer: 1, showToastOnError: false });
        if (next) st = next;
      }
      if (!st.units.some((u) => u.id === target.id)) kills += 1;
    }
    return { predicted: plan.outcome.killChance, simulated: kills / ${runs}, shooters: plan.included.map((u) => u.type).join('+') };
  })()`), [units, selectedIndex, targetIndex, RUNS]);
  const gap = Math.abs(result.predicted - result.simulated);
  const ok = gap <= TOLERANCE;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(36)} predicted ${(result.predicted * 100).toFixed(1).padStart(5)}%  simulated ${(result.simulated * 100).toFixed(1).padStart(5)}%  (${result.shooters})`);
}

await browser.close();
server.close();
if (errors.length) console.log('page errors:', errors);
process.exit(failures || errors.length ? 1 : 0);
