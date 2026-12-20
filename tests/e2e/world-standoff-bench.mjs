// World map stand-offs: computer-only world games (Three Isles or the world map), played to a turn limit.
// Reports how many games end, on what turn, and how big the armies got (Marines on the board at the end, the
// biggest stack). Used to measure the computer's build choices when two sides mass Marines against each other.
// Run: LAYOUT=three_isles FLEETS=2 GAMES=24 TURNS=40 node tests/e2e/world-standoff-bench.mjs   SEED=4
//      OFF=all: every fleet without the stand-off saving (15b-cpu-world.js); OFF=alt: one fleet per game without it.
//      PROBE=1 VERBOSE=1: each game's line, with the build scores of the last fleet to move in an unfinished game.
import { startTestServer, launchBrowser } from './harness.mjs';

const GAMES = Number(process.env.GAMES || 12);
const TURNS = Number(process.env.TURNS || 40);
const SEED = Number(process.env.SEED || 4);
const LAYOUT = process.env.LAYOUT || 'three_isles';
const FLEETS = Number(process.env.FLEETS || 2);
const MODE = process.env.MODE || 'carrier_elimination';
const LEVEL = Number(process.env.LEVEL || 3);
// OFF=all plays the old way (no stand-off saving) for every fleet; OFF=alt switches it off for one fleet per game,
// alternating seats, and reports how that fleet did against the others.
const OFF = process.env.OFF || '';
const OFF_SEATS = (g) => (OFF === 'all' ? Array.from({ length: FLEETS }, (_, i) => i + 1) : OFF === 'alt' ? [1 + (g % FLEETS)] : []);

const { server, url } = await startTestServer(Number(process.env.PORT || 3291));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(300);

const rows = [];
for (let g = 0; g < GAMES; g += 1) {
  const out = await page.evaluate(({ g, SEED, TURNS, LAYOUT, FLEETS, MODE, LEVEL, PROBE, OFF }) => window.__nw.run(`(() => {
    const real = { showToast, applyLocalResolvedState, applyGameState, renderGame, setReportMessage, random: Math.random, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers, current: currentGameState, local: localPlayerNumber, setup: gameSetupSettings };
    let s0 = ${SEED} * 1000 + ${g} * 7919 + 1;
    Math.random = () => { s0 = (s0 + 0x6D2B79F5) | 0; let t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let applied = null;
    showToast = () => {}; setReportMessage = () => {}; renderGame = () => {};
    applyLocalResolvedState = (s) => { applied = s; currentGameState = s; };
    applyGameState = (s) => { applied = s; currentGameState = s; };
    try {
      const seats = Array.from({ length: ${FLEETS} }, (_, i) => i + 1);
      const settings = normalizeGameSetupSettings({ ...DEFAULT_GAME_SETUP_SETTINGS, boardLayoutMode: '${LAYOUT}', weatherMode: 'clear', objectiveMode: '${MODE}', localPlayerCount: ${FLEETS}, localTeamMode: 'ffa', seatModes: Object.fromEntries(seats.map((p) => [p, 'cpu'])) });
      gameSetupSettings = settings;
      let state = JSON.parse(JSON.stringify(createInitialLocalGameState(settings)));
      state.seatModes = Object.fromEntries(seats.map((p) => [p, 'cpu']));
      state.cpuLevels = Object.fromEntries(seats.map((p) => [p, ${LEVEL}]));
      localCpuPlayerNumbers = seats.slice(); localControlledPlayerNumbers = [];
      cpuStandoffSaveOff.clear(); ${OFF}.forEach((p) => cpuStandoffSaveOff.add(p));
      let lastKey = ''; let n = 0; let steps = 0; let peak = 0;
      const builds = {};
      while (!state.winner && state.turn <= ${TURNS} && steps < 40000) {
        steps += 1;
        const key = state.turn + ':' + state.activePlayer + ':' + state.phase;
        if (key !== lastKey) { n = 0; lastKey = key; }
        currentGameState = JSON.parse(JSON.stringify(state)); localPlayerNumber = state.activePlayer; applied = null;
        let action = chooseCpuAction(JSON.parse(JSON.stringify(state)));
        if (n >= getCpuPhaseActionLimit(state)) action = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        if (action && action.type === 'build_unit') { builds[action.unitType] = (builds[action.unitType] || 0) + 1; }
        try { executeCpuAction(action); } catch (e) { applied = null; }
        n += 1;
        if (!applied || (JSON.stringify(applied.units) === JSON.stringify(state.units) && applied.phase === state.phase && applied.activePlayer === state.activePlayer && JSON.stringify(applied.players) === JSON.stringify(state.players) && !['end_phase', 'end_turn'].includes(action && action.type))) {
          currentGameState = JSON.parse(JSON.stringify(state)); applied = null; applyLocalEndTurn();
        }
        if (applied) state = JSON.parse(JSON.stringify(applied));
        const marines = state.units.filter((u) => u.hp > 0 && WorldMap.isFootTroop(u)).length;
        if (marines > peak) peak = marines;
      }
      const stacks = new Map();
      state.units.forEach((u) => { if (u.hp > 0 && WorldMap.isFootTroop(u) && !u.transportedByUnitId) { const k = u.owner + ':' + WorldMap.getTerritoryAt(state, u.row, u.col); stacks.set(k, (stacks.get(k) || 0) + 1); } });
      const ships = state.units.filter((u) => u.hp > 0 && !WorldMap.isFootTroop(u) && !getUnitRule(u).isStructure).length;
      let probe = null;
      if (${PROBE} && !state.winner) {
        const st = JSON.parse(JSON.stringify(state)); st.phase = 'build'; st.players[st.activePlayer].bank = Math.max(st.players[st.activePlayer].bank || 0, 20);
        currentGameState = st; localPlayerNumber = st.activePlayer;
        const seen = {};
        getLegalActions(st, st.activePlayer).filter((a) => a.type === 'build_unit').forEach((a) => { const k = a.unitType + (a.worldDrop ? '@' + a.territoryId : '') + (a.unitType === 'marine' ? '#' + WorldMap.getTerritoryAt(st, a.row, a.col) + ':' + (getCpuWorldPlan(st, st.activePlayer).mineIn.get(WorldMap.getTerritoryAt(st, a.row, a.col)) || 0) + '/' + getCpuWorldPlan(st, st.activePlayer).need(WorldMap.getTerritoryAt(st, a.row, a.col)) : ''); const v = Math.round(evaluateAction(st, a, 'hard')); if (seen[k] === undefined || v > seen[k]) seen[k] = v; });
        probe = seen;
      }
      return { probe, winner: state.winner || null, turn: state.turn, marines: state.units.filter((u) => u.hp > 0 && WorldMap.isFootTroop(u)).length, peak, biggest: Math.max(0, ...stacks.values()), biggestAt: [...stacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => k + '=' + v).join(' '), ships, builds,
        held: (state.islands || []).filter((i) => i.territoryId).map((i) => i.owner || '-').join('') };
    } finally {
      showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState; renderGame = real.renderGame;
      setReportMessage = real.setReportMessage; Math.random = real.random; localCpuPlayerNumbers = real.cpus; localControlledPlayerNumbers = real.controlled;
      currentGameState = real.current; localPlayerNumber = real.local; gameSetupSettings = real.setup;
    }
  })()`), { g, SEED, TURNS, LAYOUT, FLEETS, MODE, LEVEL, PROBE: Boolean(process.env.PROBE), OFF: JSON.stringify(OFF_SEATS(g)) });
  out.off = OFF_SEATS(g); rows.push(out);
  if (process.env.VERBOSE) console.log(g, JSON.stringify(out));
}
await browser.close();
server.close();
const ended = rows.filter((r) => r.winner);
const avg = (list, k) => (list.length ? (list.reduce((a, r) => a + r[k], 0) / list.length).toFixed(1) : '-');
console.log(`${LAYOUT} ${FLEETS} fleets ${MODE} level ${LEVEL}, ${GAMES} games to turn ${TURNS}: ${ended.length} ended (avg turn ${avg(ended, 'turn')}); `
  + `unfinished ${rows.length - ended.length}: Marines at the end ${avg(rows.filter((r) => !r.winner), 'marines')}, biggest stack ${avg(rows.filter((r) => !r.winner), 'biggest')}, ships ${avg(rows.filter((r) => !r.winner), 'ships')}; peak Marines (all) ${avg(rows, 'peak')}.`);
if (OFF === 'alt') {
  const offWins = rows.filter((r) => r.winner && r.off.includes(r.winner)).length;
  console.log(`Fleets without the stand-off saving won ${offWins} of ${ended.length} finished games (an even share is ${(ended.length / FLEETS).toFixed(1)}).`);
}
if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 3));
