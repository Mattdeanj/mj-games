/**
 * CPU benchmark: the improved CPU ("brain") against the previous CPU, on any maps.
 *   LAYOUTS=random,open_ocean GAMES=4 TURNS=14 node tests/e2e/cpu-bench.mjs
 * Seats alternate so neither side always moves first. A game that hits the turn
 * cap is scored on what is left: fleet value (build cost of surviving units) and
 * territory or islands held.
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const LAYOUTS = (process.env.LAYOUTS || 'random').split(',');
const GAMES = Number(process.env.GAMES || 4);
const TURNS = Number(process.env.TURNS || 14);
const RUN_MS = Number(process.env.RUN_MS || 420000);
const CONC = Number(process.env.CONC || 3);
const SPEED = Number(process.env.SPEED || 24);
const MODE = process.env.MODE || 'carrier_elimination';
const DIFF = process.env.DIFF || 'hard';
const MIRROR = process.env.MIRROR === '1';
const FAST = process.env.FAST !== '0'; // skip rendering (default) // both seats use the same CPU: measures noise and seat bias

const { server, url } = await startTestServer(Number(process.env.PORT || 3215));
const browser = await launchBrowser();
const rows = [];

async function play(job) {
  const { layout, index } = job;
  const smart = index % 2 === 0 ? 1 : 2;
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(timeCompressionScript(SPEED));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(([smartSeat, mirror, settings, fast, init]) => {
    window.__nw.run(`cpuBrainOff.clear(); ${mirror ? '' : `cpuBrainOff.add(${smartSeat === 1 ? 2 : 1});`}`);
    if (fast) {
      // Skip drawing and animations: the CPU plays at the speed it can think.
      window.__nw.run(`triggerProjectileAnimations = (animations, extra, done) => { if (typeof done === 'function') done(); }; renderGame = () => {}; 1`);
    }
    if (init) window.__nw.run(init);
    window.__nw.start(settings, { allCpu: true });
  }, [smart, MIRROR, { boardLayoutMode: layout, objectiveMode: MODE, cpuDifficulty: DIFF }, FAST, process.env.INIT || '']);
  const t0 = Date.now();
  let snap = null;
  while (Date.now() - t0 < RUN_MS) {
    await page.waitForTimeout(1000);
    snap = await page.evaluate(() => window.__nw.run(`(() => {
      const s = currentGameState;
      const value = { 1: 0, 2: 0 }; const land = { 1: 0, 2: 0 }; const carriers = { 1: 0, 2: 0 };
      s.units.forEach((u) => {
        if (value[u.owner] === undefined || ['mine', 'flag_bridge', 'iceberg'].includes(u.type)) return;
        value[u.owner] += (currentUnitRules?.[u.type]?.cost || 1) * Math.max(0.25, (u.hp || 1) / (u.maxHp || u.hp || 1));
        if (u.type === 'carrier') carriers[u.owner] += 1;
      });
      s.islands.forEach((i) => { if (land[i.owner] !== undefined) land[i.owner] += 1; });
      const bank = { 1: s.players[1]?.bank || 0, 2: s.players[2]?.bank || 0 };
      return { turn: s.turn, winner: s.winner, value, land, carriers, bank };
    })()`));
    if (snap.winner || snap.turn > TURNS) break;
  }
  if (process.env.SURVIVORS) {
    const left = await page.evaluate(() => window.__nw.run(`(() => { const s = currentGameState; const counts = {}; s.units.filter((u) => u.owner === 1 || u.owner === 2).forEach((u) => { const key = u.owner + ':' + u.type + (u.transportedByUnitId ? '(aboard)' : u.dockedOnCarrierId ? '(docked)' : '') + '@' + u.row + ',' + u.col + (WorldMap.isWorldState(s) ? '/' + (WorldMap.getTerritoryAt(s, u.row, u.col) || 'sea') : ''); counts[key] = (counts[key] || 0) + 1; }); const weak = Object.fromEntries(Object.entries(counts).filter(([k]) => { const tally = {}; return true; })); return { open: s.islands.filter((i) => i.territoryId && i.owner !== 1).map((i) => i.territoryId + ':' + i.owner), enemy: s.units.filter((u) => u.owner === 2 || u.owner === 1 && false).map((u) => u.type + (u.transportedByUnitId ? '(aboard)' : '') + '@' + u.row + ',' + u.col + '/' + (WorldMap.getTerritoryAt(s, u.row, u.col) || 'sea')), units: counts, held: s.islands.filter((i) => i.territoryId).map((i) => i.owner).reduce((a, o) => { a[o] = (a[o] || 0) + 1; return a; }, {}), banks: [s.players[1].bank, s.players[2].bank], last: s.log.slice(-12) }; })()`));
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${process.env.SURVIVORS}/${layout}-${index + 1}.json`, JSON.stringify(left, null, 1));
    if (!snap.winner) writeFileSync(`${process.env.SURVIVORS}/${layout}-${index + 1}-state.json`, await page.evaluate(() => JSON.stringify(window.__nw.state)));
  }
  if (process.env.LOGDIR) {
    const log = await page.evaluate(() => window.__nw.run('currentGameState.log.join("\\n")'));
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${process.env.LOGDIR}/${layout}-${index + 1}-smartP${smart}.log`, log);
  }
  await ctx.close();
  const other = smart === 1 ? 2 : 1;
  // Score: a win counts outright; otherwise compare what each side has built up and holds.
  const worth = (p) => snap.value[p] + snap.bank[p] * 0.5 + snap.land[p] * (layout === 'world_map' ? 3 : 6);
  const edge = snap.winner ? (snap.winner === smart ? 1 : -1) : Math.sign(Math.round(worth(smart) - worth(other)));
  const row = { layout, game: index + 1, smart, turn: snap.turn, winner: snap.winner || null, edge, smartWorth: Math.round(worth(smart)), otherWorth: Math.round(worth(other)), errors: errors.length };
  rows.push(row);
  console.log(`${layout} #${index + 1} smart=P${smart} turn=${snap.turn} winner=${snap.winner || '-'} worth new ${row.smartWorth} vs old ${row.otherWorth} carriers ${snap.carriers[smart]}/${snap.carriers[other]} land ${snap.land[smart]}/${snap.land[other]} edge=${edge > 0 ? 'NEW' : edge < 0 ? 'OLD' : 'even'}${errors.length ? ' errs=' + errors.length + ' ' + errors[0] : ''}`);
}

const jobs = LAYOUTS.flatMap((layout) => Array.from({ length: GAMES }, (_, index) => ({ layout, index })));
await Promise.all(Array.from({ length: CONC }, async () => { while (jobs.length) await play(jobs.shift()); }));
await browser.close();
server.close();
LAYOUTS.forEach((layout) => {
  const set = rows.filter((row) => row.layout === layout);
  const better = set.filter((row) => row.edge > 0).length;
  const worse = set.filter((row) => row.edge < 0).length;
  const wins = set.filter((row) => row.winner && row.winner === row.smart).length;
  const losses = set.filter((row) => row.winner && row.winner !== row.smart).length;
  console.log(`${layout}: new CPU ahead in ${better}, behind in ${worse} of ${set.length} (outright wins ${wins}, losses ${losses})`);
});
