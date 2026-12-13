#!/usr/bin/env node
/**
 * Tap-a-ship timing on a phone: a four-fleet game with 42 units at 393x852 under a 4x
 * CPU slowdown, selecting and deselecting ships in turn. Prints the median time of a
 * redraw (renderGame, which includes syncBoardFit) and how often a redraw had to
 * measure the page before patching the board (a forced layout; see getRenderBoardMetrics
 * in client/src/app/18-hud.js).
 *   node tests/e2e/select-perf.mjs          (ROUNDS=12 SLOWDOWN=4 HEIGHT=852)
 */
import { startTestServer, launchBrowser } from './harness.mjs';

const ROUNDS = Number(process.env.ROUNDS || 12);
const SLOWDOWN = Number(process.env.SLOWDOWN || 4);
const HEIGHT = Number(process.env.HEIGHT || 852);

const { server, url } = await startTestServer(Number(process.env.PORT || 3291));
const browser = await launchBrowser();
try {
  const context = await browser.newContext({ viewport: { width: 393, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(() => window.__nw.start({ localPlayerCount: 4, boardLayoutMode: 'open_ocean', weatherMode: 'clear',
    seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__nw.run(`(() => {
    const s = currentGameState;
    const n = s.grid.length;
    const types = ['destroyer', 'frigate', 'submarine', 'battleship', 'cruiser'].filter((t) => { try { return !!getUnitRule({ type: t }); } catch (e) { return false; } });
    let placed = s.units.length;
    for (let r = 1; r < n - 1 && placed < 42; r += 2) {
      for (let c = 1; c < n - 1 && placed < 42; c += 3) {
        if (s.grid[r][c] !== 'water' && s.grid[r][c]?.type !== 'water' && typeof s.grid[r][c] !== 'object') continue;
        if (s.units.some((u) => u.row === r && u.col === c)) continue;
        const owner = 1 + (placed % 4);
        try { s.units.push(createUnitFromRules(s, owner, types[placed % types.length], r, c, false)); placed += 1; } catch (e) { /* land or bad type */ }
      }
    }
    s.activePlayer = 1; s.phase = 'action';
    renderGame(s);
    window.__perf = { renders: [], early: 0 };
    const inner = renderGame;
    renderGame = function timedRenderGame() {
      const t = performance.now();
      const result = inner.apply(this, arguments);
      window.__perf.renders.push(performance.now() - t);
      return result;
    };
    const real = computeBoardMetrics;
    const board = getRenderBoardMetrics;
    getRenderBoardMetrics = function countedRenderBoardMetrics() {
      let missed = false;
      computeBoardMetrics = function () { missed = true; return real.apply(this, arguments); };
      try { return board.apply(this, arguments); } finally { computeBoardMetrics = real; if (missed) window.__perf.early += 1; }
    };
    return s.units.length;
  })()`));
  const count = await page.evaluate(() => window.__nw.run('currentGameState.units.length'));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__nw.run('(() => { window.__perf.renders = []; window.__perf.early = 0; })()'));
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const start = await metrics();
  for (let i = 0; i < ROUNDS; i += 1) {
    await page.evaluate((index) => window.__nw.run(`(() => {
      const mine = currentGameState.units.filter((u) => u.owner === 1 && u.hp > 0 && !getUnitRule(u).isStructure);
      handleUnitClick(mine[${index} % mine.length]);
    })()`), i);
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__nw.run('(() => { clearSelectionState(); renderGame(currentGameState); })()'));
    await page.waitForTimeout(600);
  }
  const end = await metrics();
  const taps = ROUNDS * 2;
  const per = (name, scale = 1) => ((end[name] - start[name]) * scale / taps);
  const result = await page.evaluate(() => window.__perf);
  // A ship left selected: the page should go quiet (only compositor animations run).
  await page.evaluate(() => window.__nw.run(`(() => {
    const mine = currentGameState.units.filter((u) => u.owner === 1 && u.hp > 0 && !getUnitRule(u).isStructure);
    handleUnitClick(mine[0]);
  })()`));
  await page.waitForTimeout(2000);
  const quietStart = await metrics();
  await page.waitForTimeout(3000);
  const quietEnd = await metrics();
  const quiet = (name) => ((quietEnd[name] - quietStart[name]) * 1000 / 3);
  const sorted = [...result.renders].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 0;
  console.log(`${count} units, ${SLOWDOWN}x slowdown, 393x${HEIGHT}: ${result.renders.length} redraws, median ${median.toFixed(1)} ms, ` +
    `slowest ${(sorted[sorted.length - 1] || 0).toFixed(1)} ms; measured the page before patching in ${result.early} of them`);
  console.log(`per tap: layouts ${per('LayoutCount').toFixed(1)}, layout ${per('LayoutDuration', 1000).toFixed(1)} ms, ` +
    `style ${per('RecalcStyleDuration', 1000).toFixed(1)} ms, script ${per('ScriptDuration', 1000).toFixed(1)} ms, task ${per('TaskDuration', 1000).toFixed(1)} ms`);
  console.log(`ship selected, nothing happening: main thread busy ${quiet('TaskDuration').toFixed(0)} ms a second ` +
    `(style ${quiet('RecalcStyleDuration').toFixed(0)}, layout ${quiet('LayoutDuration').toFixed(0)})`);
  if (errors.length) { console.error(`page errors: ${errors.join(' | ')}`); process.exitCode = 1; }
} finally {
  await browser.close();
  server.close();
}
