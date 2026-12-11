#!/usr/bin/env node
/**
 * CPU soak: plays CPU-vs-CPU (and CPU-with-human-seat) games across every mode
 * with time compressed, and flags stalls (no state change for STALL_MS) and
 * page errors.
 *   ONLY='carrier|gauntlet' CONC=4 RUN_MS=45000 node tests/e2e/soak.mjs
 *   LEVELS='5,4,5,4' node tests/e2e/soak.mjs   (the look-ahead computers in every mode)
 */
import { writeFileSync } from 'node:fs';
import { startTestServer, launchBrowser, timeCompressionScript } from './harness.mjs';

const SPEED = Number(process.env.SPEED || 20);
const RUN_MS = Number(process.env.RUN_MS || 45000);
const STALL_MS = Number(process.env.STALL_MS || 6000);
const CONC = Number(process.env.CONC || 4);
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
// LEVELS='5,4,5,4' gives seats 1 to 4 their own computer level (1 to 5) in every scenario.
const LEVELS = process.env.LEVELS
  ? Object.fromEntries(process.env.LEVELS.split(',').map((level, index) => [index + 1, Number(level)]))
  : null;
const BASE = { cpuDifficulty: 'medium', ...(LEVELS ? { cpuLevels: LEVELS } : {}) };
const cpuSeats = (n, humans = [1]) => Object.fromEntries([1, 2, 3, 4].slice(0, n).map((p) => [p, humans.includes(p) ? 'host' : 'cpu']));
const scenarios = [
  ['carrier-2p', { objectiveMode: 'carrier_elimination' }, { allCpu: true }],
  ['carrier-2p-hard', { objectiveMode: 'carrier_elimination', cpuDifficulty: 'hard' }, { allCpu: true }],
  ['carrier-2p-easy-fog', { objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', weatherMode: 'foggy' }, { allCpu: true }],
  ['flag-2p', { objectiveMode: 'capture_flag' }, { allCpu: true }],
  ['hill-2p', { objectiveMode: 'king_of_hill' }, { allCpu: true }],
  ['smear-2p', { objectiveMode: 'smear_engineer' }, { allCpu: true }],
  ['pirate-2p', { objectiveMode: 'pirate_killer' }, { allCpu: true }],
  ['zombie-3p', { objectiveMode: 'zombie', localPlayerCount: 3, seatModes: cpuSeats(3) }, { allCpu: true }],
  ['zombie-4p', { objectiveMode: 'zombie', localPlayerCount: 4, seatModes: cpuSeats(4) }, { allCpu: true }],
  ['ffa-3p', { localPlayerCount: 3, seatModes: cpuSeats(3) }, { allCpu: true }],
  ['ffa-4p-fog', { localPlayerCount: 4, seatModes: cpuSeats(4), weatherMode: 'foggy' }, { allCpu: true }],
  ['team-3p-12v3', { localPlayerCount: 3, localTeamMode: 'p12_vs_p3', seatModes: cpuSeats(3) }, { allCpu: true }],
  ['team-4p-12v34', { localPlayerCount: 4, localTeamMode: 'p12_vs_p34', seatModes: cpuSeats(4) }, { allCpu: true }],
  ['team-4p-13v24-fog', { localPlayerCount: 4, localTeamMode: 'p13_vs_p24', seatModes: cpuSeats(4), weatherMode: 'foggy' }, { allCpu: true }],
  ['team-4p-human1-cpu-ally', { localPlayerCount: 4, localTeamMode: 'p12_vs_p34', seatModes: cpuSeats(4, [1]) }, { humansEnd: true }],
  ['gauntlet-solo', { objectiveMode: 'gauntlet', gauntletStyle: 'solo' }, { allCpu: true }],
  ['gauntlet-solo-extreme', { objectiveMode: 'gauntlet', gauntletStyle: 'solo', gauntletDifficulty: 'extreme' }, { allCpu: true }],
  ['gauntlet-coop', { objectiveMode: 'gauntlet', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'host' } }, { allCpu: true }],
  ['gauntlet-coop-extreme', { objectiveMode: 'gauntlet', gauntletStyle: 'coop', gauntletDifficulty: 'extreme', seatModes: { 1: 'host', 2: 'host' } }, { allCpu: true }],
  ['gauntlet-coop-humans', { objectiveMode: 'gauntlet', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'host' } }, { humansEnd: true }],
  ['gauntlet-coop-cpu-ally', { objectiveMode: 'gauntlet', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'cpu' } }, { humansEnd: true }],
  ['harbor-solo', { objectiveMode: 'harbor_town', gauntletStyle: 'solo' }, { allCpu: true }],
  ['harbor-coop', { objectiveMode: 'harbor_town', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'host' } }, { allCpu: true }],
  ['harbor-coop-humans', { objectiveMode: 'harbor_town', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'host' } }, { humansEnd: true }],
  ['harbor-coop-cpu-ally', { objectiveMode: 'harbor_town', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'cpu' } }, { humansEnd: true }],
  ['arctic-2p', { boardLayoutMode: 'arctic' }, { allCpu: true }],
  ['strait-2p', { boardLayoutMode: 'strait' }, { allCpu: true }],
  ['ocean-2p', { boardLayoutMode: 'open_ocean' }, { allCpu: true }],
  ['world-4p-team', { boardLayoutMode: 'world_map', localPlayerCount: 4, localTeamMode: 'p12_vs_p34', seatModes: cpuSeats(4) }, { allCpu: true }],
  ['world-2p', { boardLayoutMode: 'world_map' }, { allCpu: true }],
  ['isles-2p', { boardLayoutMode: 'three_isles' }, { allCpu: true }],
  ['isles-hill-2p', { boardLayoutMode: 'three_isles', objectiveMode: 'king_of_hill' }, { allCpu: true }],
  ['isles-domination-2p', { boardLayoutMode: 'three_isles', objectiveMode: 'domination' }, { allCpu: true }],
  ['isles-4p-team', { boardLayoutMode: 'three_isles', localPlayerCount: 4, localTeamMode: 'p12_vs_p34', seatModes: cpuSeats(4) }, { allCpu: true }],
  // Every mode on the world map (holding every territory also wins there).
  ['world-domination-2p', { boardLayoutMode: 'world_map', objectiveMode: 'domination' }, { allCpu: true }],
  ['world-flag-2p', { boardLayoutMode: 'world_map', objectiveMode: 'capture_flag' }, { allCpu: true }],
  ['world-hill-2p', { boardLayoutMode: 'world_map', objectiveMode: 'king_of_hill' }, { allCpu: true }],
  ['world-smear-2p', { boardLayoutMode: 'world_map', objectiveMode: 'smear_engineer' }, { allCpu: true }],
  ['world-pirate-2p', { boardLayoutMode: 'world_map', objectiveMode: 'pirate_killer' }, { allCpu: true }],
  ['world-zombie-3p', { boardLayoutMode: 'world_map', objectiveMode: 'zombie', localPlayerCount: 3, seatModes: cpuSeats(3) }, { allCpu: true }],
  ['world-gauntlet-solo', { boardLayoutMode: 'world_map', objectiveMode: 'gauntlet', gauntletStyle: 'solo' }, { allCpu: true }],
  ['world-gauntlet-coop', { boardLayoutMode: 'world_map', objectiveMode: 'gauntlet', gauntletStyle: 'coop', seatModes: { 1: 'host', 2: 'host' } }, { allCpu: true }],
  ['world-team-4p', { boardLayoutMode: 'world_map', objectiveMode: 'domination', localPlayerCount: 4, localTeamMode: 'p12_vs_p34', seatModes: cpuSeats(4) }, { allCpu: true }],
  // Domination on the naval maps.
  ['domination-2p', { objectiveMode: 'domination' }, { allCpu: true }],
  ['domination-ocean-2p', { objectiveMode: 'domination', boardLayoutMode: 'open_ocean' }, { allCpu: true }],
  ['domination-strait-2p', { objectiveMode: 'domination', boardLayoutMode: 'strait' }, { allCpu: true }],
  ['domination-ffa-4p', { objectiveMode: 'domination', localPlayerCount: 4, seatModes: cpuSeats(4) }, { allCpu: true }],
  ['storm-2p', { weatherMode: 'stormy' }, { allCpu: true }],
  ['storm-4p-ffa', { localPlayerCount: 4, seatModes: cpuSeats(4), weatherMode: 'stormy' }, { allCpu: true }],
].filter(([name]) => !ONLY || ONLY.test(name));

/** Runs in the page: things that should never be true of a game state. */
function checkInvariants() {
  const s = window.__nw.state;
  if (!s) return [];
  const problems = [];
  const ids = new Map();
  const rows = s.grid?.length || 0;
  const cols = s.grid?.[0]?.length || 0;
  s.units.forEach((u) => {
    if (ids.has(u.id)) problems.push(`duplicate id ${u.id}`);
    ids.set(u.id, u);
    if (!Number.isFinite(u.hp) || u.hp <= 0) problems.push(`${u.type} ${u.id} alive with hp=${u.hp}`);
    if (u.maxHp && u.hp > u.maxHp) problems.push(`${u.type} ${u.id} hp ${u.hp} > max ${u.maxHp}`);
    if (!(u.row >= 0 && u.row < rows && u.col >= 0 && u.col < cols)) problems.push(`${u.type} ${u.id} off board at ${u.row},${u.col}`);
  });
  s.units.forEach((u) => {
    if (u.transportedByUnitId && !ids.has(u.transportedByUnitId)) problems.push(`${u.type} ${u.id} rides missing ${u.transportedByUnitId}`);
    if (u.dockedOnCarrierId && !ids.has(u.dockedOnCarrierId)) problems.push(`${u.type} ${u.id} docked on missing ${u.dockedOnCarrierId}`);
    const host = ids.get(u.transportedByUnitId || u.dockedOnCarrierId);
    if (host && (host.row !== u.row || host.col !== u.col)) problems.push(`${u.type} ${u.id} not on its carrier/transport tile`);
  });
  Object.entries(s.players || {}).forEach(([p, info]) => {
    if (info && (!Number.isFinite(info.bank) || info.bank < 0)) problems.push(`player ${p} bank=${info?.bank}`);
  });
  const names = s.units.filter((u) => u.name).map((u) => u.name);
  if (new Set(names).size !== names.length) problems.push('duplicate ship names');
  return problems.map((p) => p.replace(/-\d+\b/g, '-N'));
}

const { server, url } = await startTestServer(Number(process.env.PORT || 3212));
const browser = await launchBrowser();
const results = [];
async function run([name, settings, opts]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(timeCompressionScript(SPEED));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push((e.stack || e.message).split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  const result = { name, errors };
  try {
    await page.goto(`${url}/?hook=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__nw);
    result.start = await page.evaluate(([s, o]) => { const r = window.__nw.start(s, o); return { cpu: r.cpu, ctrl: r.ctrl, team: r.settings.localTeamMode, players: r.settings.localPlayerCount }; }, [{ ...BASE, ...settings }, opts]);
    const t0 = Date.now();
    let lastSig = null; let lastChange = Date.now();
    while (Date.now() - t0 < RUN_MS) {
      await page.waitForTimeout(200);
      if (opts.humansEnd) await page.evaluate(() => window.__nw.endHumanTurn());
      const snap = await page.evaluate(() => {
        const s = window.__nw.state;
        if (!s) return { sig: 'nostate' };
        const sig = [s.turn, s.activePlayer, s.phase, s.log?.length, s.units.length, s.units.reduce((a, u) => a + (u.hp || 0) * 7 + (u.row || 0) * 3 + (u.col || 0), 0), JSON.stringify(Object.values(s.players || {}).map((p) => p?.bank))].join('|');
        return { sig, winner: s.winner, turn: s.turn, active: s.activePlayer, phase: s.phase };
      });
      const broken = await page.evaluate(checkInvariants);
      broken.forEach((problem) => { if (!result.invariants?.includes(problem)) (result.invariants ||= []).push(problem); });
      if (snap.winner) { result.winner = snap.winner; result.turn = snap.turn; break; }
      if (snap.sig !== lastSig) { lastSig = snap.sig; lastChange = Date.now(); }
      else if (Date.now() - lastChange > STALL_MS) {
        result.stall = await page.evaluate(() => ({ ...window.__nw.debug, turn: window.__nw.state.turn, active: window.__nw.state.activePlayer, phase: window.__nw.state.phase, log: (window.__nw.state.log || []).slice(-4).map((e) => typeof e === 'string' ? e : JSON.stringify(e).slice(0, 200)), report: document.getElementById('report-banner-text')?.textContent }));
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/stall-${name}.png` });
        break;
      }
      result.turn = snap.turn;
      if (process.env.TIME && Date.now() - (result.lastTime || 0) > 4000) {
        result.lastTime = Date.now();
        const tc = null;
        if (tc && (!result.slowest || tc.totalMs > result.slowest.totalMs)) result.slowest = tc;
      }
    }
  } catch (e) { result.harnessError = String(e).slice(0, 300); }
  await ctx.close();
  results.push(result);
  const status = result.stall ? 'STALL' : result.harnessError ? 'HARNESS' : result.winner ? `win(${result.winner})` : 'ok';
  console.log(`${name.padEnd(26)} ${status.padEnd(9)} turn=${result.turn} errs=${errors.length}${result.slowest ? ' slowest=' + JSON.stringify(result.slowest) : ''}${result.stall ? ' ' + JSON.stringify(result.stall) : ''}${errors.length ? '\n    ' + [...new Set(errors)].slice(0, 3).join('\n    ') : ''}`);
}
const queue = [...scenarios];
await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) await run(queue.shift()); }));
if (process.env.RESULTS) writeFileSync(process.env.RESULTS, JSON.stringify(results, null, 1));
await browser.close();
server.close();
results.filter((r) => r.invariants?.length).forEach((r) => console.log(`INVARIANT ${r.name}: ${r.invariants.slice(0, 6).join('; ')}`));
const bad = results.filter((r) => r.stall || r.harnessError || r.errors.length || r.invariants?.length);
console.log(bad.length ? `\n${bad.length} scenario(s) stalled or errored.` : '\nNo stalls or errors.');
process.exit(bad.length ? 1 : 0);
