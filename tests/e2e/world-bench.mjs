/**
 * World map CPU benchmark: the world-strategy CPU against the plain CPU.
 *   GAMES=4 RUN_MS=240000 node tests/e2e/world-bench.mjs
 * Seats alternate so neither side always moves first. Reports territories,
 * troops on land and winners.
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const GAMES = Number(process.env.GAMES || 4);
const RUN_MS = Number(process.env.RUN_MS || 180000);
const CONC = Number(process.env.CONC || 2);
const SPEED = Number(process.env.SPEED || 20);
const MIRROR = process.env.MIRROR === '1'; // both sides use the world strategy

const { server, url } = await startTestServer(Number(process.env.PORT || 3213));
const browser = await launchBrowser();
const rows = [];

async function play(index) {
  const smart = MIRROR ? 0 : (index % 2 === 0 ? 1 : 2);
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(timeCompressionScript(SPEED));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(([smartSeat]) => {
    window.__nw.run(`cpuWorldStrategyOff.clear(); ${smartSeat ? `cpuWorldStrategyOff.add(${smartSeat === 1 ? 2 : 1});` : ''}`);
    window.__nw.start({ boardLayoutMode: 'world_map', cpuDifficulty: 'hard' }, { allCpu: true });
  }, [smart]);
  const t0 = Date.now();
  let snap = null;
  let peak = { 1: 0, 2: 0 };
  while (Date.now() - t0 < RUN_MS) {
    await page.waitForTimeout(1000);
    snap = await page.evaluate(() => window.__nw.run(`(() => {
      const s = currentGameState;
      const held = { 1: 0, 2: 0 }; const troops = { 1: 0, 2: 0 }; const ships = { 1: 0, 2: 0 };
      s.islands.forEach((i) => { if (i.territoryId && held[i.owner] !== undefined) held[i.owner] += 1; });
      s.units.forEach((u) => {
        if (troops[u.owner] === undefined) return;
        if (WorldMap.isTroopOnLand(u, s)) troops[u.owner] += 1;
        else if (!u.isAircraft && !['dock', 'tower', 'mine', 'flag_bridge', 'marine', 'marine_raider', 'seal'].includes(u.type)) ships[u.owner] += 1;
      });
      const continents = { 1: WorldMap.getContinentBonus(s, 1).continents, 2: WorldMap.getContinentBonus(s, 2).continents };
      return { turn: s.turn, winner: s.winner, held, troops, ships, continents };
    })()`));
    [1, 2].forEach((p) => { peak[p] = Math.max(peak[p], snap.held[p]); });
    if (snap.winner) break;
  }
  await ctx.close();
  const row = { game: index + 1, smart, ...snap, peak, errors: errors.length };
  rows.push(row);
  const tag = (p) => (smart === p ? 'WORLD' : smart ? 'plain' : 'world');
  console.log(`game ${index + 1}: P1=${tag(1)} P2=${tag(2)} turn=${snap.turn} winner=${snap.winner || '-'} held ${snap.held[1]}/${snap.held[2]} (peak ${peak[1]}/${peak[2]}) troops ${snap.troops[1]}/${snap.troops[2]} ships ${snap.ships[1]}/${snap.ships[2]} continents ${JSON.stringify(snap.continents)} errs=${errors.length}${errors.length ? ' ' + errors[0] : ''}`);
}

const queue = Array.from({ length: GAMES }, (_, i) => i);
await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) await play(queue.shift()); }));
await browser.close();
server.close();
if (!MIRROR) {
  const smartHeld = rows.reduce((sum, r) => sum + r.held[r.smart], 0);
  const plainHeld = rows.reduce((sum, r) => sum + r.held[r.smart === 1 ? 2 : 1], 0);
  const smartWins = rows.filter((r) => r.winner === r.smart).length;
  const plainWins = rows.filter((r) => r.winner && r.winner !== r.smart).length;
  console.log(`\nworld-strategy CPU: ${smartWins} wins, ${smartHeld} territories held at the end; plain CPU: ${plainWins} wins, ${plainHeld} territories`);
}
