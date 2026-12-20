// Rules audit + check: the computer's missiles and torpedoes, offline and online.
// Random boards (seeded) in a 4-fleet team game (1+3 v 2+4), the computer at a random level 1-5 for fleet 1, which
// has 2-4 armed units in reach of a cluster of enemies: submarines with a torpedo, destroyers and battleships with a
// Tomahawk, cruisers with SM-6s, F/A-18s with a Harpoon, B-2s with JASSMs (plus plain warships). The enemies: some
// damaged, some ships with escort destroyers (some down to 1 HP), some aircraft with flares; a teammate's and fleet
// 1's own units mixed in. The computer plays its whole action phase (chooseCpuAction -> executeCpuAction, up to 12
// actions). For every action:
//   - it goes through offline, and its online message is taken by the server room on the same board;
//   - nothing names or hurts an own or teammate's unit;
//   - every torpedo, Tomahawk or special weapon keeps the escort rule (a non-destroyer target loses HP only once
//     every destroyer of its fleet on its square is sunk), offline and online; torpedoes and Tomahawks (no dice)
//     leave the same HP offline and online;
//   - for every torpedo, Tomahawk and special weapon shot, each other target that weapon could have hit is tried
//     through the client engine (RUNS times for dice weapons) and the shot's value compared (enemy value removed,
//     sunk in full, damage in part). "Spent on a guarded ship": the named ship took nothing (escorts soaked it all)
//     while the same weapon at another target was worth clearly more.
// Levels 2-5 must not spend a strike on a guarded ship that way on more than 15% of their strikes where it was
// possible (before the 2026-12-20 07:17 fix the computer scored torpedoes and Tomahawks as if escorts weren't
// there; levels 2-5 then gave up ~8-13 value per strike, after ~3-7), and must give up less than GIVE_UP
// (default 12) value per strike on average.
// Run: node tests/e2e/cpu-strike-parity.mjs   ("CPU strike check passed.")
//   BOARDS=150 RUNS=60 SEED=1 VERBOSE=1 (strikes giving up 20+)
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 400);
const RUNS = Number(process.env.RUNS || 60);
const SEED = Number(process.env.SEED || 1);
const GIVE_UP = Number(process.env.GIVE_UP || 12);

function createFakeIo() {
  let onConnection = () => {};
  const io = {
    on: (event, handler) => { if (event === 'connection') onConnection = handler; },
    rooms: new Set(),
    to: (target) => ({ emit: () => { if (!io.sockets.sockets.has(target)) io.rooms.add(target); } }),
    sockets: { sockets: new Map() },
  };
  const connect = (id, userId, username) => {
    const handlers = new Map();
    const emitted = [];
    const socket = { id, userId, username, data: {}, handshake: { auth: {} }, on: (e, h) => handlers.set(e, h),
      emit: (e, p) => emitted.push([e, p]), join: () => {}, leave: () => {}, io };
    io.sockets.sockets.set(id, socket);
    onConnection(socket);
    return { send: (e, p) => handlers.get(e)?.(p), emitted };
  };
  return { io, connect };
}
const { io, connect } = createFakeIo();
attachRoomManager(io);
const client = connect('s1', 9432, 'cpu-strike-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');
const serverTry = (state, [event, payload]) => {
  const r = getRoomRecordForTests(roomId);
  r.state = JSON.parse(JSON.stringify(state));
  client.emitted.length = 0;
  const before = JSON.stringify(r.state);
  client.send(event, payload);
  const error = client.emitted.find(([e]) => e === 'game_error');
  if (error) return { error: error[1].message };
  if (event === 'end_phase') return { ok: true };
  return JSON.stringify(getRoomRecordForTests(roomId).state) === before ? { error: '(nothing changed)' } : { ok: true };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3239));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', weatherMode: 'clear', localPlayerCount: 4, localTeamMode: 'p13_vs_p24',
  seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
await page.waitForTimeout(400);

const result = await page.evaluate(([count, runs, seed]) => window.__nw.run(`(() => {
  let s0 = ${seed} >>> 0;
  const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const base = cloneGameState(currentGameState);
  const rows = base.grid.length; const cols = base.grid[0].length;
  const tr = Math.floor(rows / 2); const tc = Math.floor(cols / 2);
  const shooters = ['submarine', 'destroyer', 'battleship', 'cruiser', 'plane', 'stealth_bomber', 'frigate'].filter((t) => currentUnitRules[t]);
  const targetsT = ['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'submarine', 'amphibious', 'plane', 'helicopter'].filter((t) => currentUnitRules[t]);
  const real = { showToast, applyLocalResolvedState, isLocalMode, ensureSocket, localPlayerNumber };
  const ally = (owner) => owner === 1 || owner === 3;
  const strikeTypes = ['fire_torpedo', 'fire_tomahawk', 'fire_special'];
  const boards = []; const strikes = []; const sends = []; const breaks = [];
  const runOffline = (s, action) => {
    let applied = null; let toast = null;
    showToast = (m) => { toast = m; }; applyLocalResolvedState = (st) => { applied = st; };
    localPlayerNumber = 1;
    currentGameState = cloneGameState(s);
    try { executeCpuAction(action); } catch (e) { toast = 'threw: ' + e.message; }
    finally { showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; }
    return { applied, toast };
  };
  // Escort rule after a strike: a non-destroyer target that lost HP had no escort of its fleet left afloat there.
  const escortBroken = (s, after, targetId) => {
    const t = s.units.find((u) => u.id === targetId);
    if (!t || t.type === 'destroyer') return null;
    const tAfter = after.units.find((u) => u.id === targetId);
    const lost = t.hp - (tAfter ? Math.max(0, tAfter.hp) : 0);
    if (lost <= 0) return null;
    const afloat = after.units.filter((u) => u.type === 'destroyer' && u.hp > 0 && u.owner === t.owner && u.row === t.row && u.col === t.col && !u.dockedOnCarrierId && !u.transportedByUnitId);
    return afloat.length ? t.type + ' took ' + lost + ' with ' + afloat.length + ' escort(s) afloat' : null;
  };
  const value = (s, action) => {
    const worth = new Map(s.units.map((u) => [u.id, getCpuUnitValue(u)]));
    const n = action.type === 'fire_special' ? ${runs} : 1;
    let total = 0; let toTarget = 0; let done = 0;
    for (let run = 0; run < n; run += 1) {
      const { applied } = runOffline(s, action);
      if (!applied) continue;
      done += 1;
      const hpNow = new Map(applied.units.map((u) => [u.id, Math.max(0, u.hp)]));
      s.units.forEach((u) => {
        const after = hpNow.get(u.id) ?? 0;
        const lost = u.hp - after;
        if (lost <= 0) return;
        if (u.id === action.targetId) toTarget += lost;
        const v = after <= 0 ? worth.get(u.id) + 40 : lost * worth.get(u.id) / Math.max(1, u.maxHp) * 0.6;
        total += ally(u.owner) ? -v : v;
      });
    }
    return { value: total / Math.max(1, done), toTarget: toTarget / Math.max(1, done), refused: done === 0 };
  };
  const targetsFor = (s, action) => {
    const actor = s.units.find((u) => u.id === action.actorId);
    if (!actor) return [];
    if (action.type === 'fire_torpedo') return getTorpedoTargetsForUnit(actor, s);
    if (action.type === 'fire_tomahawk') return getTomahawkTargetsForUnit(actor, s);
    return NavalExtras.getSpecialTargets(s, actor, getSpecialWeaponContext(s));
  };
  try {
  let tries = 0;
  while (boards.length < ${count} && tries < ${count} * 30) {
    tries += 1;
    let s = cloneGameState(base);
    s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = []; s.turn = 3;
    s.weatherMode = 'clear';
    const level = 1 + Math.floor(rnd() * 5);
    s.cpuLevels = { 1: level }; s.seatModes = { 1: 'cpu', 2: 'host', 3: 'host', 4: 'host' };
    for (let r = tr - 7; r <= tr + 7; r += 1) for (let c = tc - 7; c <= tc + 7; c += 1) if (s.grid[r] && s.grid[r][c] !== undefined) s.grid[r][c] = 0;
    s.units = s.units.filter((u) => getUnitRule(u)?.isStructure && getDistance(u.row, u.col, tr, tc) > 8);
    const make = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    make(1, 'carrier', 0, 0); make(2, 'carrier', rows - 1, cols - 1); make(3, 'carrier', 0, cols - 1); make(4, 'carrier', rows - 1, 0);
    const foe = () => (rnd() < 0.7 ? 2 : 4);
    const squares = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1], [1, 1]].slice(0, 2 + Math.floor(rnd() * 3));
    let escorted = 0;
    squares.forEach(([dr, dc]) => {
      const owner = foe();
      const type = pick(targetsT);
      const u = make(owner, type, tr + dr, tc + dc);
      if (u.type === 'submarine') u.submerged = false;
      if (u.isAircraft && rnd() < 0.5) u.flareLoaded = true;
      if (rnd() < 0.45 && u.maxHp > 1) u.hp = 1 + Math.floor(rnd() * (u.maxHp - 1));
      if (!u.isAircraft && u.type !== 'destroyer' && rnd() < 0.6) {
        escorted += 1;
        const k = rnd() < 0.3 ? 2 : 1;
        for (let i = 0; i < k; i += 1) { const e = make(owner, 'destroyer', tr + dr, tc + dc); if (rnd() < 0.5) e.hp = 1; }
      }
      if (rnd() < 0.2) make(rnd() < 0.5 ? 3 : 1, pick(['frigate', 'destroyer']), tr + dr + 2, tc + dc - 2);
    });
    const n = 2 + Math.floor(rnd() * 3);
    let armed = 0;
    for (let i = 0; i < n; i += 1) {
      const type = pick(shooters);
      const air = type === 'plane' || type === 'stealth_bomber';
      const d = (type === 'submarine' ? 1 : 2) + Math.floor(rnd() * (air ? 2 : 3));
      const dr = Math.floor(rnd() * (d + 1)) * (rnd() < 0.5 ? -1 : 1);
      const dc = (d - Math.abs(dr)) * (rnd() < 0.5 ? -1 : 1);
      const u = make(1, type, tr + dr, tc + dc);
      if (u.type === 'submarine') { u.submerged = false; u.torpedoLoaded = true; }
      if (u.type === 'destroyer' || u.type === 'battleship') u.tomahawkCharges = Math.max(1, u.tomahawkCharges || 0);
      if (u.torpedoLoaded || u.tomahawkCharges > 0 || u.specialCharges > 0) armed += 1;
      if (rnd() < 0.2 && u.maxHp > 1) u.hp = 1;
    }
    currentGameState = s;
    const anyStrike = s.units.some((u) => u.owner === 1 && (getTorpedoTargetsForUnit(u, s).length || getTomahawkTargetsForUnit(u, s).length || (NavalExtras.getSpecialWeapon(u) && !NavalExtras.getSpecialWeapon(u).link && NavalExtras.getSpecialTargets(s, u, getSpecialWeaponContext(s)).length)));
    if (!anyStrike) continue;
    const label = 'L' + level + ' board ' + boards.length + ' (' + squares.length + ' squares, ' + escorted + ' escorted, ' + armed + ' armed of ' + n + ')';
    boards.push({ label, level });
    for (let step = 0; step < 12; step += 1) {
      currentGameState = cloneGameState(s);
      let action = null;
      try { action = chooseCpuAction(cloneGameState(s)); } catch (e) { breaks.push(label + ': chooseCpuAction threw: ' + e.message); break; }
      if (!action || action.type === 'end_phase' || action.type === 'end_turn') break;
      let sent = null;
      currentGameState = cloneGameState(s);
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p]; } });
      try { executeCpuAction(action); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      const strike = strikeTypes.includes(action.type);
      const { applied, toast } = runOffline(s, action);
      if (!applied) { breaks.push(label + ' step ' + step + ': offline refused the computer\\'s ' + action.type + ': ' + (toast || '(nothing changed)')); break; }
      if (sent) sends.push({ label: label + ' step ' + step + ' ' + action.type, state: JSON.parse(JSON.stringify(s)), sent, strike: strike ? action : null,
        offlineHp: strike && action.type !== 'fire_special' ? applied.units.map((u) => [u.id, Math.max(0, u.hp)]) : null });
      const tgt = action.targetId ? s.units.find((u) => u.id === action.targetId) : null;
      if (tgt && ally(tgt.owner)) {
        const link = action.type === 'fire_special' && NavalExtras.getSpecialWeapon(s.units.find((u) => u.id === action.actorId))?.link;
        if (!link) breaks.push(label + ': ' + action.type + ' names an allied ' + tgt.type);
      }
      const before = new Map(s.units.map((u) => [u.id, u.hp]));
      applied.units.forEach((u) => { if (u.owner !== 1 && ally(u.owner) && before.has(u.id) && u.hp < before.get(u.id)) breaks.push(label + ': a teammate\\'s ' + u.type + ' was hit by ' + action.type); });
      if (strike) {
        const broken = escortBroken(s, applied, action.targetId);
        if (broken) breaks.push(label + ' offline ' + action.type + ': escort rule broken: ' + broken);
        const actor = s.units.find((u) => u.id === action.actorId);
        const weapon = action.type === 'fire_special' ? NavalExtras.getSpecialWeapon(actor) : null;
        if (!(weapon && weapon.link)) {
          const options = targetsFor(s, action).filter((t) => !ally(t.owner)).map((t) => {
            const v = value(s, { ...action, targetId: t.id });
            const guards = t.type !== 'destroyer' && s.units.some((u) => u.type === 'destroyer' && u.hp > 0 && u.owner === t.owner && u.row === t.row && u.col === t.col && u.id !== t.id);
            return { targetId: t.id, type: t.type, hp: t.hp, guarded: guards, ...v };
          });
          const chosen = options.find((o) => o.targetId === action.targetId);
          if (chosen) {
            const best = options.reduce((a, b) => (b.value > a.value ? b : a), chosen);
            const guardedCase = options.some((o) => o.guarded) && options.length > 1;
            const spentOnGuard = chosen.guarded && chosen.toTarget === 0 && best.value > chosen.value + 15;
            strikes.push({ label, level, kind: action.type + (weapon ? ':' + weapon.key : ''), chosen, best, guardedCase, spentOnGuard, options: options.length });
          }
        }
      }
      s = cloneGameState(applied);
      if (s.winner || s.activePlayer !== 1 || s.phase !== 'action') break;
    }
  }
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
  }
  return { boards, strikes, sends, breaks };
})()`), [BOARDS, RUNS, SEED]);

const failures = [...result.breaks];
let refusedOnline = 0;
let strikesOnline = 0;
for (const entry of result.sends) {
  const r = serverTry(entry.state, entry.sent);
  if (r.error) { refusedOnline += 1; failures.push(`${entry.label}: online refused ${entry.sent[0]}: ${r.error}`); continue; }
  if (!entry.strike) continue;
  strikesOnline += 1;
  const after = getRoomRecordForTests(roomId).state;
  const t = entry.state.units.find((u) => u.id === entry.strike.targetId);
  if (t && t.type !== 'destroyer') {
    const tAfter = after.units.find((u) => u.id === t.id);
    const lost = t.hp - (tAfter ? Math.max(0, tAfter.hp) : 0);
    const afloat = after.units.filter((u) => u.type === 'destroyer' && u.hp > 0 && u.owner === t.owner && u.row === t.row && u.col === t.col && !u.dockedOnCarrierId && !u.transportedByUnitId);
    if (lost > 0 && afloat.length) failures.push(`${entry.label}: online escort rule broken: ${t.type} took ${lost} with ${afloat.length} escort(s) afloat`);
  }
  if (entry.offlineHp) {
    const online = new Map(after.units.map((u) => [u.id, Math.max(0, u.hp)]));
    const diff = entry.offlineHp.filter(([id, hp]) => (online.get(id) ?? 0) !== hp && hp > 0);
    const gone = after.units.filter((u) => u.hp > 0 && !entry.offlineHp.some(([id]) => id === u.id));
    if (diff.length || gone.length) failures.push(`${entry.label}: online and offline disagree on HP after ${entry.sent[0]} (${diff.length + gone.length} units)`);
  }
}
const byLevel = {};
const byKind = {};
for (const strike of result.strikes) {
  const lv = (byLevel[strike.level] ||= { strikes: 0, nearBest: 0, givenUp: 0, guardedCases: 0, spentOnGuard: 0 });
  const gap = strike.best.value - strike.chosen.value;
  lv.strikes += 1; lv.givenUp += gap; if (gap <= 5) lv.nearBest += 1;
  if (strike.guardedCase) lv.guardedCases += 1;
  if (strike.spentOnGuard) lv.spentOnGuard += 1;
  byKind[strike.kind] = (byKind[strike.kind] || 0) + 1;
  if (process.env.VERBOSE && gap > 20) console.log(`${strike.label}: ${strike.kind} at ${strike.chosen.type} ${strike.chosen.hp}hp${strike.chosen.guarded ? ' (guarded)' : ''} value ${strike.chosen.value.toFixed(1)}; best ${strike.best.type} ${strike.best.hp}hp${strike.best.guarded ? ' (guarded)' : ''} ${strike.best.value.toFixed(1)}`);
}
for (const [level, lv] of Object.entries(byLevel)) {
  if (Number(level) < 2) continue;
  if (lv.guardedCases >= 5 && lv.spentOnGuard > Math.max(1, lv.guardedCases * 0.15)) failures.push(`level ${level}: spent a strike on a guarded ship (nothing reached it, another target worth clearly more) on ${lv.spentOnGuard} of ${lv.guardedCases} strikes where that was possible`);
  if (lv.strikes >= 10 && lv.givenUp / lv.strikes > GIVE_UP) failures.push(`level ${level}: gives up ${(lv.givenUp / lv.strikes).toFixed(1)} value per strike on average (limit ${GIVE_UP})`);
}

await browser.close();
server.close();
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
const summary = `${result.boards.length} boards, ${result.sends.length} actions (${refusedOnline} refused online, ${strikesOnline} strikes checked online), ${result.strikes.length} strikes (${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join(', ')}); by level: `
  + Object.entries(byLevel).map(([k, v]) => `L${k} ${v.strikes} strikes, ${Math.round(100 * v.nearBest / v.strikes)}% near best, gives up ${(v.givenUp / v.strikes).toFixed(1)}, spent on a guarded ship ${v.spentOnGuard}/${v.guardedCases}`).join('; ');
if (failures.length) {
  console.log(failures.slice(0, 60).join('\n'));
  console.log(`CPU strike check FAILED (${failures.length} problems; ${summary}).`);
  process.exit(1);
}
console.log(`CPU strike check passed. (${summary})`);
process.exit(0);
