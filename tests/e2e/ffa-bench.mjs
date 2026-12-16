/**
 * Free-for-all stand-off check: three (or four) computer fleets, all at one level,
 * play each other to a turn cap. Reports how many games end with a winner, when,
 * and how much of each fleet sat still (units that hadn't moved for 5+ turns).
 *   PLAYERS=3 LEVEL=3 GAMES=8 TURNS=60 LAYOUTS=random,open_ocean node tests/e2e/ffa-bench.mjs
 * INIT is evaluated inside the app before each game (e.g. to switch a rule off for an A/B run).
 */
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const PLAYERS = Number(process.env.PLAYERS || 3);
const LEVEL = Number(process.env.LEVEL || 3);
const LAYOUTS = (process.env.LAYOUTS || 'random').split(',');
const GAMES = Number(process.env.GAMES || 4);
const TURNS = Number(process.env.TURNS || 60);
const RUN_MS = Number(process.env.RUN_MS || 600000);
const CONC = Number(process.env.CONC || 3);
const MODE = process.env.MODE || 'carrier_elimination';

const { server, url } = await startTestServer(Number(process.env.PORT || 3217));
const browser = await launchBrowser();
const rows = [];

async function play({ layout, index }) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(timeCompressionScript(24));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  const seats = Object.fromEntries(Array.from({ length: PLAYERS }, (_, i) => [i + 1, 'cpu']));
  const levels = Object.fromEntries(Array.from({ length: PLAYERS }, (_, i) => [i + 1, LEVEL]));
  await page.evaluate(([settings, init]) => {
    window.__nw.run(`triggerProjectileAnimations = (animations, extra, done) => { if (typeof done === 'function') done(); }; renderGame = () => {}; 1`);
    if (init) window.__nw.run(init);
    window.__nw.start(settings, { allCpu: true });
    window.__nw.run(`window.__still = {}; window.__idleLog = []; 1`);
  }, [{ boardLayoutMode: layout, objectiveMode: MODE, localPlayerCount: PLAYERS, localTeamMode: 'ffa', opponentType: 'cpu', seatModes: seats, cpuDifficulty: 'hard', cpuLevels: levels }, process.env.INIT || '']);
  const t0 = Date.now();
  let snap = null;
  let lastTurn = 0;
  while (Date.now() - t0 < RUN_MS) {
    snap = await page.evaluate((turns) => window.__nw.run(`(() => {
      const started = performance.now();
      while (performance.now() - started < 1500 && currentGameState && !currentGameState.winner && currentGameState.turn <= ${turns}) {
        if (combatResolutionAnimationActive) break;
        const before = currentGameState.turn;
        clearCpuTurnTimer();
        runCpuTurn();
        if (currentGameState.turn !== before) {
          // Once a round: note each unit's square; count units that haven't moved for 5+ rounds.
          const s = currentGameState;
          let idle = 0; let total = 0;
          s.units.forEach((u) => {
            if (['mine', 'flag_bridge', 'iceberg', 'dock', 'tower'].includes(u.type) || u.dockedOnCarrierId || u.transportedByUnitId) return;
            const key = u.row + ',' + u.col;
            const seen = window.__still[u.id];
            if (!seen || seen.key !== key) window.__still[u.id] = { key, since: s.turn };
            total += 1;
            if (s.turn - window.__still[u.id].since >= 5) idle += 1;
          });
          if (s.turn % 10 === 0) window.__idleLog.push(s.turn + ':' + idle + '/' + total);
        }
      }
      const s = currentGameState;
      const alive = [...new Set(s.units.filter((u) => u.type === 'carrier').map((u) => u.owner))];
      const worth = {};
      s.units.forEach((u) => {
        if (['mine', 'flag_bridge', 'iceberg', 'dock', 'tower'].includes(u.type) || u.hp <= 0) return;
        worth[u.owner] = (worth[u.owner] || 0) + Math.round(getCpuUnitValue(u) * Math.max(0.25, (u.hp || 1) / (u.maxHp || u.hp || 1)));
      });
      return { turn: s.turn, winner: s.winner, alive, worth, idle: window.__idleLog.join(' ') };
    })()`), TURNS);
    if (snap.winner || snap.turn > TURNS) break;
    if (snap.turn !== lastTurn) lastTurn = snap.turn;
    await page.waitForTimeout(5);
  }
  await ctx.close();
  rows.push({ layout, ...snap, errors: errors.length });
  console.log(`${layout} #${index + 1} turn=${snap.turn} winner=${snap.winner || '-'} carriers left: ${snap.alive.join(',')} worth ${JSON.stringify(snap.worth)} idle(turn:units) ${snap.idle}${errors.length ? ' errs=' + errors.length + ' ' + errors[0] : ''}`);
}

const jobs = LAYOUTS.flatMap((layout) => Array.from({ length: GAMES }, (_, index) => ({ layout, index })));
await Promise.all(Array.from({ length: CONC }, async () => { while (jobs.length) await play(jobs.shift()); }));
await browser.close();
server.close();
const won = rows.filter((row) => row.winner);
const avgTurn = won.length ? Math.round(won.reduce((sum, row) => sum + row.turn, 0) / won.length) : '-';
const twoLeft = rows.filter((row) => !row.winner && row.alive.length <= 2).length;
console.log(`Level ${LEVEL}, ${PLAYERS} fleets: winner in ${won.length} of ${rows.length} (average turn ${avgTurn}); no winner with 2 or fewer fleets left: ${twoLeft}`);
if (rows.some((row) => row.errors)) process.exitCode = 1;
