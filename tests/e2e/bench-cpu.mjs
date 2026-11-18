#!/usr/bin/env node
/**
 * CPU benchmark: the Hard CPU with the tactics layer against the Hard CPU
 * without it, alternating sides. Reports wins and who leads on material.
 *   GAMES=12 CONC=4 RUN_MS=150000 node tests/e2e/bench-cpu.mjs
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';
const SPEED = Number(process.env.SPEED || 20);
const RUN_MS = Number(process.env.RUN_MS || 150000);
const GAMES = Number(process.env.GAMES || 8);
const CONC = Number(process.env.CONC || 4);
const MODE = process.env.MODE || 'carrier_elimination';
const { server, url } = await startTestServer(Number(process.env.PORT || 3213));
const browser = await launchBrowser();
const results = [];
async function game(index) {
  const smart = index % 2 === 0 ? 1 : 2;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(timeCompressionScript(SPEED));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(([smartPlayer, mode]) => {
    window.__nw.start({ objectiveMode: mode, cpuDifficulty: 'hard' }, { allCpu: true });
    window.__nw.run(`(() => { const base = getCpuTacticsWeight; getCpuTacticsWeight = (d) => (currentGameState?.activePlayer === ${smartPlayer} ? base(d) : 0); })()`);
  }, [smart, MODE]);
  const t0 = Date.now();
  let snap = null;
  while (Date.now() - t0 < RUN_MS) {
    await page.waitForTimeout(1000);
    snap = await page.evaluate(() => window.__nw.run(`(() => { const s = currentGameState; const val = (p) => s.units.filter(u => u.owner === p).reduce((a, u) => a + getCpuUnitValue(u) * (u.hp / (u.maxHp || 1)), 0); return { winner: s.winner, turn: s.turn, v1: Math.round(val(1)), v2: Math.round(val(2)), score: Object.fromEntries(Object.entries(s.players || {}).map(([k, p]) => [k, p?.score ?? p?.points ?? null])) }; })()`));
    if (snap.winner) break;
  }
  await ctx.close();
  const smartValue = smart === 1 ? snap.v1 : snap.v2;
  const dumbValue = smart === 1 ? snap.v2 : snap.v1;
  const r = { index, smart, winner: snap.winner, smartWon: snap.winner ? snap.winner === smart : null, turn: snap.turn, smartValue, dumbValue, errors: errors.length };
  results.push(r);
  console.log(JSON.stringify(r));
}
const queue = Array.from({ length: GAMES }, (_, i) => i);
await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) await game(queue.shift()); }));
const decided = results.filter((r) => r.winner);
console.log(`smart wins ${decided.filter((r) => r.smartWon).length}/${decided.length} decided; material lead in ${results.filter((r) => r.smartValue > r.dumbValue).length}/${results.length}`);
await browser.close();
server.close();
