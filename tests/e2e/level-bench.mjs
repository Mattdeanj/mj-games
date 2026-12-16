/**
 * CPU level benchmark: one computer level against another, seats alternating.
 *   LEVELS=5,4 LAYOUTS=random,open_ocean GAMES=6 TURNS=16 node tests/e2e/level-bench.mjs
 * The first level is "A", the second "B". A game that hits the turn cap is
 * scored on what is left: fleet value, bank and islands held.
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const [LEVEL_A, LEVEL_B] = (process.env.LEVELS || '5,3').split(',').map(Number);
const LAYOUTS = (process.env.LAYOUTS || 'random').split(',');
const GAMES = Number(process.env.GAMES || 4);
const TURNS = Number(process.env.TURNS || 16);
const RUN_MS = Number(process.env.RUN_MS || 420000);
const CONC = Number(process.env.CONC || 3);
const SPEED = Number(process.env.SPEED || 24);
const MODE = process.env.MODE || 'carrier_elimination';
const TIGHT = process.env.TIGHT !== '0'; // back-to-back CPU turns (default); TIGHT=0 plays on the game's own timers
const PROFILE = process.env.PROFILE || '';
const WEATHER = process.env.WEATHER || ''; // e.g. foggy: the computers then decide from what they can see (15f-cpu-fog.js) // JSON merged into the look-ahead profiles, e.g. {"5":{"weight":2}}

const { server, url } = await startTestServer(Number(process.env.PORT || 3216));
const browser = await launchBrowser();
const rows = [];

async function play({ layout, index }) {
  const seatA = index % 2 === 0 ? 1 : 2;
  const seatB = seatA === 1 ? 2 : 1;
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(timeCompressionScript(SPEED));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(([settings, init, profile]) => {
    window.__nw.run(`triggerProjectileAnimations = (animations, extra, done) => { if (typeof done === 'function') done(); }; renderGame = () => {}; 1`);
    if (init) window.__nw.run(init);
    if (profile) window.__nw.run(`Object.entries(${profile}).forEach(([level, patch]) => Object.assign(CPU_ELITE_PROFILES[level], patch)); 1`);
    // Time each level's thinking.
    window.__nw.run(`(() => { const inner = chooseCpuAction; window.__cpuThink = {}; chooseCpuAction = function (state, difficulty) { const t = performance.now(); const action = inner(state, difficulty); const level = getCpuLevelForPlayer(state.activePlayer, state); const row = window.__cpuThink[level] || (window.__cpuThink[level] = { n: 0, ms: 0, max: 0 }); const took = performance.now() - t; row.n += 1; row.ms += took; row.max = Math.max(row.max, took); return action; }; })(); 1`);
    window.__nw.start(settings, { allCpu: true });
  }, [{ boardLayoutMode: layout, objectiveMode: MODE, cpuDifficulty: 'hard', cpuLevels: { [seatA]: LEVEL_A, [seatB]: LEVEL_B }, ...(WEATHER ? { weatherMode: WEATHER } : {}) }, process.env.INIT || '', PROFILE]);
  const t0 = Date.now();
  let snap = null;
  while (Date.now() - t0 < RUN_MS) {
    if (TIGHT) {
      // Run the computers' turns back to back instead of waiting on their timers.
      await page.evaluate((turns) => window.__nw.run(`(() => {
        const started = performance.now();
        while (performance.now() - started < 1500 && currentGameState && !currentGameState.winner && currentGameState.turn <= ${turns}) {
          if (combatResolutionAnimationActive) break;
          clearCpuTurnTimer();
          runCpuTurn();
        }
      })()`), TURNS);
      await page.waitForTimeout(5);
    } else {
      await page.waitForTimeout(1000);
    }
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
      return { turn: s.turn, winner: s.winner, value, land, carriers, bank, levels: s.cpuLevels, think: Object.fromEntries(Object.entries(window.__cpuThink || {}).map(([level, row]) => [level, Math.round(row.ms / Math.max(1, row.n)) + '/' + Math.round(row.max)])) };
    })()`));
    if (snap.winner || snap.turn > TURNS) break;
  }
  if (process.env.LOGDIR) {
    const log = await page.evaluate(() => window.__nw.run('currentGameState.log.join("\\n")'));
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${process.env.LOGDIR}/${layout}-${index + 1}-A${LEVEL_A}P${seatA}-B${LEVEL_B}.log`, log);
  }
  await ctx.close();
  const worth = (p) => snap.value[p] + snap.bank[p] * 0.5 + snap.land[p] * 6;
  const edge = snap.winner ? (snap.winner === seatA ? 1 : -1) : Math.sign(Math.round(worth(seatA) - worth(seatB)));
  rows.push({ layout, seatA, winner: snap.winner || null, edge, a: worth(seatA), b: worth(seatB), errors: errors.length });
  console.log(`${layout} #${index + 1} L${LEVEL_A}=P${seatA} turn=${snap.turn} winner=${snap.winner ? (snap.winner === seatA ? 'A' : 'B') : '-'} worth A ${Math.round(worth(seatA))} vs B ${Math.round(worth(seatB))} carriers ${snap.carriers[seatA]}/${snap.carriers[seatB]} land ${snap.land[seatA]}/${snap.land[seatB]}${snap.think ? ' think ' + JSON.stringify(snap.think) : ''}${errors.length ? ' errs=' + errors.length + ' ' + errors[0] : ''}`);
}

const jobs = LAYOUTS.flatMap((layout) => Array.from({ length: GAMES }, (_, index) => ({ layout, index })));
await Promise.all(Array.from({ length: CONC }, async () => { while (jobs.length) await play(jobs.shift()); }));
await browser.close();
server.close();
let failed = false;
LAYOUTS.forEach((layout) => {
  const set = rows.filter((row) => row.layout === layout);
  const ahead = set.filter((row) => row.edge > 0).length;
  const behind = set.filter((row) => row.edge < 0).length;
  const wins = set.filter((row) => row.winner && row.winner === row.seatA).length;
  const losses = set.filter((row) => row.winner && row.winner !== row.seatA).length;
  console.log(`${layout}: level ${LEVEL_A} ahead in ${ahead}, behind in ${behind} of ${set.length} vs level ${LEVEL_B} (outright wins ${wins}, losses ${losses})`);
  if (set.some((row) => row.errors)) failed = true;
});
const total = rows.filter((row) => row.edge > 0).length;
console.log(`Overall: level ${LEVEL_A} ahead in ${total} of ${rows.length} (wins ${rows.filter((r) => r.winner && r.winner === r.seatA).length}, losses ${rows.filter((r) => r.winner && r.winner !== r.seatA).length})`);
if (failed) process.exitCode = 1;
