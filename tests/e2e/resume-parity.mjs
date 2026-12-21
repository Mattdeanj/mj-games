// Rules audit: a saved game comes back exactly as it was left. Offline games (vs computer, pass &
// play) save to the phone and reopen after a reload (the offline copy reloads on every publish,
// iPhones drop backgrounded pages). Whatever the rules decide from the board must not change across
// that: every unit's moves, shots, loads and charges, banks, points, the phase, whose turn, waves,
// flags. Games from random lobby settings are played by the computer's own choices for every seat
// (`chooseCpuAction` / `executeCpuAction`, the same path the computer uses), and at random moments
// the game is saved (`persistLocalGameNow`), the page reloaded, and the game reopened
// (`restoreLocalGame`). Checked after each reopen:
//   - the reopened state is the saved one, field for field;
//   - the actions the rules allow the fleet to move next (`getLegalActionPhaseActions`) are the same;
//   - computer seats are still computer seats and people still people;
//   - a computer whose turn it is carries on by itself (no stalled game after a reload).
// Run: node tests/e2e/resume-parity.mjs   ("Resume parity check passed.")   GAMES=12 SEED=3
// WIDE=1: the settings the default run leaves out: the world map, 3-4 fleets in teams, each computer fleet on its own
// level (1-5, levels 4-5 use the look-ahead), and the training missions and campaign started from the Training list
// (`startScenario`, solo or co-op on one phone). Also checked after each reopen: the lobby settings a rematch would
// start from (`gameSetupSettings`) and, in a mission, the mission and its coach's step.
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const GAMES = Number(process.env.GAMES || 10);
const WIDE = process.env.WIDE === '1';
let seed = Number(process.env.SEED || 1) * 7919;
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];

const OBJECTIVES = ['carrier_elimination', 'domination', 'capture_flag', 'king_of_hill', 'smear_engineer', 'pirate_killer', 'zombie', 'gauntlet', 'harbor_town'];
const LAYOUTS = ['random', 'open_ocean', 'three_isles', 'arctic', 'strait'];
const makeSettings = () => {
  const objectiveMode = pick(OBJECTIVES);
  const n = pick([2, 2, 3]);
  const settings = {
    objectiveMode, boardLayoutMode: pick(LAYOUTS), localPlayerCount: n,
    weatherMode: pick(['clear', 'clear', 'foggy', 'stormy']),
    // Seat 1 is a person; the rest a mix, so both kinds have to survive the reopen.
    seatModes: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, i === 0 ? 'host' : pick(['host', 'cpu'])])),
    cpuDifficulty: pick(['easy', 'medium', 'hard']),
  };
  if (objectiveMode === 'zombie') settings.zombiePlayers = [2];
  if (objectiveMode === 'gauntlet' || objectiveMode === 'harbor_town') settings.gauntletStyle = pick(['solo', 'coop']);
  return settings;
};
// WIDE=1: one game in four a mission from the Training list; the rest world map or team games with levels per seat.
const WIDE_OBJECTIVES = ['carrier_elimination', 'domination', 'capture_flag', 'king_of_hill', 'smear_engineer', 'pirate_killer', 'zombie'];
const makeWideSettings = (g, missionIds) => {
  if (g % 4 === 3 && missionIds.length) return { mission: pick(missionIds), missionMode: pick(['solo', 'solo', 'coop-local']) };
  const n = pick([2, 3, 4, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[n];
  const objectiveMode = pick(WIDE_OBJECTIVES);
  const seatModes = Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, i === 0 ? 'host' : pick(['host', 'cpu', 'cpu'])]));
  const settings = {
    objectiveMode, localPlayerCount: n,
    boardLayoutMode: g % 2 === 0 ? 'world_map' : pick(['random', 'open_ocean', 'three_isles', 'arctic']),
    localTeamMode: objectiveMode === 'zombie' ? 'ffa' : pick(teamModes),
    weatherMode: pick(['clear', 'clear', 'foggy', 'stormy']),
    seatModes,
    cpuDifficulty: pick(['easy', 'medium', 'hard']),
    cpuLevels: Object.fromEntries(Object.keys(seatModes).filter((p) => seatModes[p] === 'cpu').map((p) => [p, 1 + Math.floor(rand() * 5)])),
  };
  if (objectiveMode === 'zombie') settings.zombiePlayers = [n];
  return settings;
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3231));
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, reducedMotion: 'reduce' });
await context.addInitScript(timeCompressionScript(40));
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

// What the rules decide from: the whole state, plus the moves on offer and who plays which seat.
const SNAPSHOT = `(() => {
  const s = currentGameState;
  const active = s.activePlayer;
  let legal = [];
  try { legal = s.phase === 'action' ? getLegalActionPhaseActions(s, active).map((a) => JSON.stringify(a)).sort() : []; } catch (e) { legal = ['threw: ' + e.message]; }
  return { state: JSON.parse(JSON.stringify(s)), legal, room: currentRoomId,
    cpu: [...localCpuPlayerNumbers].sort(), ctrl: [...localControlledPlayerNumbers].sort(),
    names: currentPlayerNames, difficulty: localCpuDifficulty, levels: JSON.stringify(s.cpuLevels || null),
    setup: JSON.stringify(normalizeGameSetupSettings(gameSetupSettings)),
    mission: s.campaignMission ? JSON.stringify({ active: activeScenario && { id: activeScenario.id, tutorial: activeScenario.tutorial, step: activeScenario.step }, launch: lastScenarioLaunch }) : null };
})()`;

const diffPaths = (a, b, path = '', out = []) => {
  if (out.length > 12) return out;
  if (a === b) return out;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) { out.push(`${path}: ${JSON.stringify(a)?.slice(0, 80)} -> ${JSON.stringify(b)?.slice(0, 80)}`); return out; }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diffPaths(a[k], b[k], `${path}.${k}`, out);
  return out;
};

const failures = [];
let reopens = 0; let steps = 0; let cpuResumes = 0; let midCpuTurns = 0; let missionReopens = 0;
let missionIds = [];
if (WIDE) {
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  missionIds = await page.evaluate(() => window.__nw.run('ALL_MISSIONS.map((m) => m.id)'));
}
for (let g = 0; g < GAMES; g += 1) {
  const settings = WIDE ? makeWideSettings(g, missionIds) : makeSettings();
  const label = settings.mission ? `game ${g} (mission ${settings.mission} ${settings.missionMode})`
    : `game ${g} (${settings.objectiveMode}, ${settings.boardLayoutMode}, ${settings.weatherMode}, ${settings.localTeamMode || 'ffa'}, ${JSON.stringify(settings.seatModes)}${settings.cpuLevels ? ` L${JSON.stringify(settings.cpuLevels)}` : ''})`;
  if (process.env.VERBOSE) console.log(label);
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  if (settings.mission) {
    // Unlock every chapter, then start it the way the Training list does.
    await page.evaluate((m) => { localStorage.clear(); window.__nw.run(`(() => { isMissionUnlocked = () => true; startScenario(${JSON.stringify(m.mission)}, ${JSON.stringify(m.missionMode)}); })()`); }, settings);
  } else {
    await page.evaluate((s) => { localStorage.clear(); window.__nw.start(s); }, settings);
  }
  await page.waitForTimeout(300);
  const STEPS = 90;
  let nextCheck = 4 + Math.floor(rand() * 10);
  for (let step = 0; step < STEPS; step += 1) {
    // One action for a person's seat, by the computer's choice; computer seats play on their own timers.
    const status = await page.evaluate(() => window.__nw.run(`(() => {
      const s = currentGameState;
      if (!s || s.winner) return 'over';
      if (combatResolutionAnimationActive || queuedGameStateApplication) return 'busy';
      if (!localControlledPlayerNumbers.includes(s.activePlayer)) return 'cpu';
      const action = chooseCpuAction(s, 'medium');
      if (!action || action.type === 'end_phase' || action.type === 'end_turn') { applyLocalEndTurn(); return 'ended'; }
      const before = JSON.stringify(currentGameState);
      try { executeCpuAction(action); } catch (e) { applyLocalEndTurn(); return 'threw ' + e.message; }
      if (JSON.stringify(currentGameState) === before && !combatResolutionAnimationActive) applyLocalEndTurn();
      return 'acted';
    })()`));
    if (status === 'over') break;
    steps += 1;
    if (status === 'busy' || status === 'cpu') await page.waitForTimeout(60);
    if (step < nextCheck) continue;
    nextCheck = step + 4 + Math.floor(rand() * 12);
    // Wait for a settled board (no shot in the air), then save, reload and reopen.
    const ready = await page.waitForFunction(() => window.__nw.run('!combatResolutionAnimationActive && !queuedGameStateApplication && !!currentGameState && !currentGameState.winner'), null, { timeout: 8000 }).then(() => true, () => false);
    if (!ready) continue;
    const before = await page.evaluate((code) => window.__nw.run(`(() => { clearCpuTurnTimer(); persistLocalGameNow(); const snap = ${code};
      // Freeze the page until the reload: the saved game is the one compared, nothing plays on.
      scheduleCpuTurnIfNeeded = () => {}; persistLocalGameNow = () => {}; persistLocalGameUnsafe = () => {}; clearCpuTurnTimer();
      return snap; })()`), SNAPSHOT);
    if (before.state.winner) break;
    const cpuTurn = before.cpu.includes(before.state.activePlayer);
    if (cpuTurn) midCpuTurns += 1;
    await page.reload();
    await page.waitForFunction(() => window.__nw);
    const after = await page.evaluate(({ room, code }) => window.__nw.run(`(() => {
      const ok = restoreLocalGame(${JSON.stringify(room)});
      if (!ok) return { failed: true };
      clearCpuTurnTimer();
      return ${code};
    })()`), { room: before.room, code: SNAPSHOT });
    reopens += 1;
    const where = `${label}, turn ${before.state.turn} P${before.state.activePlayer} ${before.state.phase}`;
    if (after.failed) { failures.push(`${where}: the saved game did not reopen`); break; }
    const stateDiff = diffPaths(before.state, after.state, 'state');
    if (stateDiff.length) failures.push(`${where}: reopened state differs:\n    ${stateDiff.join('\n    ')}`);
    if (JSON.stringify(before.legal) !== JSON.stringify(after.legal)) {
      const lost = before.legal.filter((a) => !after.legal.includes(a));
      const gained = after.legal.filter((a) => !before.legal.includes(a));
      failures.push(`${where}: moves on offer changed (lost ${lost.length}, gained ${gained.length}) ${lost.slice(0, 2).join(' ')} ${gained.slice(0, 2).join(' ')}`);
    }
    if (before.mission) missionReopens += 1;
    for (const key of ['cpu', 'ctrl', 'difficulty', 'levels', 'setup', 'mission']) {
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
        const detail = key === 'setup' ? diffPaths(JSON.parse(before.setup), JSON.parse(after.setup), 'settings').join('; ') : `${JSON.stringify(before[key])} -> ${JSON.stringify(after[key])}`;
        failures.push(`${where}: ${key} ${detail}`);
      }
    }
    if (JSON.stringify(before.names) !== JSON.stringify(after.names)) failures.push(`${where}: player names changed`);
    // A computer's turn carries on by itself after the reopen.
    if (cpuTurn) {
      await page.evaluate(() => window.__nw.run('scheduleCpuTurnIfNeeded()'));
      const snap = JSON.stringify(after.state);
      const moved = await page.waitForFunction((s) => window.__nw.run(`JSON.stringify(currentGameState) !== ${JSON.stringify(s)}`), snap, { timeout: 15000 }).then(() => true, () => false);
      if (moved) cpuResumes += 1; else failures.push(`${where}: the computer's turn stalled after the reopen`);
    }
  }
}

await browser.close();
server.close();
pageErrors.slice(0, 5).forEach((m) => failures.push(`page error: ${m}`));
const summary = `${GAMES} games, ${steps} steps, ${reopens} reopens (${midCpuTurns} in a computer's turn, ${cpuResumes} carried on${WIDE ? `, ${missionReopens} in a mission` : ''})`;
if (failures.length) {
  console.log(failures.slice(0, 30).join('\n'));
  console.log(`Resume parity check FAILED (${failures.length} problems). ${summary}`);
  process.exit(1);
}
console.log(`Resume parity check passed. (${summary})`);
process.exit(0);
