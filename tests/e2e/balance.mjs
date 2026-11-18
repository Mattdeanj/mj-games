#!/usr/bin/env node
/**
 * Balance report: plays CPU-vs-CPU games and tallies, per unit type, how many
 * were fielded and lost, damage dealt and taken, kills, and damage per cost.
 *   GAMES=24 CONC=6 RUN_MS=150000 node tests/e2e/balance.mjs [out.json]
 * The CPU's habits colour these numbers, so treat them as a signal, not proof.
 */
import { writeFileSync } from 'node:fs';
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const SPEED = Number(process.env.SPEED || 25);
const RUN_MS = Number(process.env.RUN_MS || 150000);
const GAMES = Number(process.env.GAMES || 12);
const CONC = Number(process.env.CONC || 4);
const MODES = (process.env.MODES || 'carrier_elimination:random,carrier_elimination:open_ocean,king_of_hill:random').split(',');
const DIFFICULTY = process.env.DIFFICULTY || 'hard';

const TRACKER = `(() => {
  const stats = {};
  const bump = (type, key, amount = 1) => { const row = stats[type] || (stats[type] = { fielded: 0, built: 0, lost: 0, dealt: 0, taken: 0, kills: 0, absorbed: 0, turnsAlive: 0 }); row[key] += amount; };
  let known = new Map(currentGameState.units.map((u) => [u.id, { type: u.type, owner: u.owner, hp: u.hp }]));
  known.forEach((u) => bump(u.type, 'fielded'));
  let logIndex = currentGameState.log.length;
  let lastTurn = currentGameState.turn;
  const spend = {};
  const original = applyGameState;
  applyGameState = function (state, ...rest) {
    try {
      const next = new Map(state.units.map((u) => [u.id, u]));
      next.forEach((u, id) => {
        const before = known.get(id);
        if (!before) { bump(u.type, 'fielded'); bump(u.type, 'built'); (spend[u.owner] = spend[u.owner] || {})[u.type] = (spend[u.owner]?.[u.type] || 0) + 1; }
        else if (u.hp < before.hp && u.owner === before.owner) bump(u.type, 'taken', before.hp - u.hp);
      });
      known.forEach((u, id) => { if (!next.has(id)) { bump(u.type, 'lost'); bump(u.type, 'taken', Math.max(0, u.hp)); } });
      const lines = state.log.slice(logIndex);
      let lastAttacker = null;
      lines.forEach((line) => {
        let m = line.match(/^Player \\S+ ([a-z_0-9]+) attacked Player \\S+ ([a-z_0-9]+) for (\\d+) damage/);
        if (m) { bump(m[1], 'dealt', Number(m[3])); lastAttacker = m[1]; return; }
        m = line.match(/^Counterattack: Player \\S+ ([a-z_0-9]+) hit Player \\S+ ([a-z_0-9]+) for (\\d+) damage/);
        if (m) { bump(m[1], 'dealt', Number(m[3])); lastAttacker = m[1]; return; }
        m = line.match(/^Player \\S+ fired a (?:torpedo|Tomahawk missile) from ([a-z_0-9]+) at/);
        if (m) { bump(m[1], 'dealt', 2); lastAttacker = m[1]; return; }
        m = line.match(/^Escort rule: destroyer \\S+ absorbed (\\d+) damage/);
        if (m) { bump('destroyer', 'absorbed', Number(m[1])); return; }
        if (/ was destroyed\\.$/.test(line) && lastAttacker) { bump(lastAttacker, 'kills'); }
      });
      logIndex = state.log.length;
      if (state.turn !== lastTurn) { lastTurn = state.turn; next.forEach((u) => bump(u.type, 'turnsAlive')); }
      known = new Map(state.units.map((u) => [u.id, { type: u.type, owner: u.owner, hp: u.hp }]));
    } catch (error) { window.__balanceError = String(error); }
    return original.call(this, state, ...rest);
  };
  window.__balance = () => ({ stats, spend, winner: currentGameState.winner, turn: currentGameState.turn, err: window.__balanceError || null });
})()`;

const { server, url } = await startTestServer(Number(process.env.PORT || 3214));
const browser = await launchBrowser();
const results = [];

async function playGame(index) {
  const [objectiveMode, boardLayoutMode] = MODES[index % MODES.length].split(':');
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await context.addInitScript(timeCompressionScript(SPEED));
  const page = await context.newPage();
  try {
    await page.goto(`${url}/?hook=1`);
    await page.waitForFunction(() => window.__nw);
    await page.evaluate(([mode, layout, difficulty]) => window.__nw.start({ objectiveMode: mode, boardLayoutMode: layout, cpuDifficulty: difficulty }, { allCpu: true }), [objectiveMode, boardLayoutMode, DIFFICULTY]);
    await page.evaluate((code) => window.__nw.run(code), TRACKER);
    const started = Date.now();
    while (Date.now() - started < RUN_MS) {
      await page.waitForTimeout(1500);
      if (await page.evaluate(() => Boolean(window.__nw.state?.winner))) break;
    }
    const result = await page.evaluate(() => window.__nw.run('window.__balance()'));
    results.push({ index, objectiveMode, boardLayoutMode, ...result });
    console.log(`game ${index} ${objectiveMode}/${boardLayoutMode}: turn ${result.turn}, winner ${result.winner ?? '-'}${result.err ? ` (tracker error ${result.err})` : ''}`);
  } catch (error) {
    console.log(`game ${index} failed: ${String(error).slice(0, 160)}`);
  }
  await context.close();
}

const queue = Array.from({ length: GAMES }, (_, index) => index);
await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) await playGame(queue.shift()); }));
await browser.close();
server.close();

const totals = {};
results.forEach((game) => Object.entries(game.stats).forEach(([type, row]) => {
  const total = totals[type] || (totals[type] = { fielded: 0, built: 0, lost: 0, dealt: 0, taken: 0, kills: 0, absorbed: 0, turnsAlive: 0 });
  Object.keys(total).forEach((key) => { total[key] += row[key] || 0; });
}));
const { readFileSync } = await import('node:fs');
const rules = JSON.parse(readFileSync(new URL('../../rules/units.json', import.meta.url), 'utf8'));
const rows = Object.entries(totals)
  .filter(([type]) => rules[type]?.cost > 0)
  .map(([type, t]) => {
    const cost = rules[type].cost;
    return {
      type,
      cost,
      fielded: t.fielded,
      built: t.built,
      lossRate: t.fielded ? t.lost / t.fielded : 0,
      dealtPerUnit: t.fielded ? t.dealt / t.fielded : 0,
      dealtPerCost: t.fielded ? t.dealt / (t.fielded * cost) : 0,
      killsPerUnit: t.fielded ? t.kills / t.fielded : 0,
      takenPerUnit: t.fielded ? (t.taken + t.absorbed) / t.fielded : 0,
    };
  })
  .sort((a, b) => b.dealtPerCost - a.dealtPerCost);
console.log(`\n${results.length} games. Per unit type (sorted by damage per cost):`);
console.log('type'.padEnd(15) + 'cost  fielded built  loss%  dmg/unit  dmg/cost  kills/unit  soaked/unit');
rows.forEach((r) => console.log(
  r.type.padEnd(15) + String(r.cost).padStart(4) + String(r.fielded).padStart(9) + String(r.built).padStart(6) +
  `${Math.round(r.lossRate * 100)}%`.padStart(7) + r.dealtPerUnit.toFixed(2).padStart(10) + r.dealtPerCost.toFixed(3).padStart(10) +
  r.killsPerUnit.toFixed(2).padStart(12) + r.takenPerUnit.toFixed(2).padStart(13)));
const out = process.argv[2];
if (out) writeFileSync(out, JSON.stringify({ results, rows }, null, 1));
