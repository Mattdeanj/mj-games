// Rules audit + check: the computer's focus fire, offline and online.
// Random boards (seeded) in a 4-fleet team game (1+3 v 2+4), the computer at a random level 1-5 for fleet 1:
// 2-4 of fleet 1's warships in reach of a cluster of enemies, some damaged, some ships with escort destroyers
// (some of those destroyers down to 1 HP), with a teammate's and fleet 1's own units mixed in. The computer plays
// its whole action phase (chooseCpuAction -> executeCpuAction, up to 12 actions). For every action:
//   - it goes through offline, and its online message is taken by the server room on the same board;
//   - an attack never names an own or teammate's unit, and never damages one;
//   - for every attack, each other target that attacker could have shot is tried through the client engine
//     (RUNS shots each, battleship patterns included) and the shot's value is compared: enemy value removed
//     (sunk in full, damage in part) minus the attacker's own loss to return fire.
// Reported per level: the share of shots within a few points of the best, the average value given up, and two
// named mistakes: firing at an escort destroyer when firing at the ship it guards does at least the same to the
// escort and more besides ("escort instead of the ship"), and leaving a likely kill (>= 70%) for a shot that's
// worth clearly less ("missed finish"). Levels 2-5 must not make the escort mistake on more than 25% of the
// shots where it's possible (before the 2026-12-20 06:17 fix: ~37%, after: ~15%), and levels 3-5 must give up
// less than GIVE_UP (default 15) value per shot on average. Immediate value isn't the whole story (return fire
// later, position), so these are regression guards, not targets.
// Run: node tests/e2e/cpu-focus-parity.mjs   ("CPU focus fire check passed.")
//   BOARDS=150 RUNS=120 SEED=1 VERBOSE=1 (shots giving up 20+); VERBOSE=2 also prints the scores behind escort picks
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 150);
const RUNS = Number(process.env.RUNS || 120);
const SEED = Number(process.env.SEED || 1);
const GIVE_UP = Number(process.env.GIVE_UP || 15);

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
const client = connect('s1', 9432, 'cpu-focus-tester');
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

const { server, url } = await startTestServer(Number(process.env.PORT || 3238));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', weatherMode: 'clear', localPlayerCount: 4, localTeamMode: 'p13_vs_p24',
  seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
await page.waitForTimeout(400);

const result = await page.evaluate(([count, runs, seed, verbose]) => window.__nw.run(`(() => {
  let s0 = ${seed} >>> 0;
  const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const base = cloneGameState(currentGameState);
  const rows = base.grid.length; const cols = base.grid[0].length;
  const tr = Math.floor(rows / 2); const tc = Math.floor(cols / 2);
  const shooters = ['destroyer', 'cruiser', 'battleship', 'frigate', 'submarine'];
  const targetsT = ['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'submarine', 'amphibious_assault_ship'].filter((t) => currentUnitRules[t]);
  const real = { showToast, applyLocalResolvedState, isLocalMode, ensureSocket, localPlayerNumber };
  const ally = (owner) => owner === 1 || owner === 3;
  const boards = [];
  const shots = [];
  const sends = [];
  const breaks = [];
  // Value of one shot through the client engine: enemy value removed minus own loss.
  const shotValue = (s, attackerId, targetId, mode) => {
    const attacker = s.units.find((u) => u.id === attackerId);
    const worth = new Map(s.units.map((u) => [u.id, getCpuUnitValue(u)]));
    let total = 0; let kills = 0; let refused = 0; let escortLost = 0;
    const target = s.units.find((u) => u.id === targetId);
    for (let run = 0; run < ${runs}; run += 1) {
      const st = resolveAttackOnState(s, { attackerIds: [attackerId], targetId, ...(mode ? { attackMode: mode } : {}) }, { activePlayer: 1, showToastOnError: false });
      if (!st) { refused += 1; continue; }
      const hpNow = new Map(st.units.map((u) => [u.id, Math.max(0, u.hp)]));
      s.units.forEach((u) => {
        const after = hpNow.get(u.id) ?? 0;
        const lost = u.hp - after;
        if (lost <= 0) return;
        const value = after <= 0 ? worth.get(u.id) + 40 : lost * worth.get(u.id) / Math.max(1, u.maxHp) * 0.6;
        if (ally(u.owner)) total -= value; else total += value;
        if (u.id === targetId && after <= 0) kills += 1;
        if (!ally(u.owner) && u.id !== targetId && u.type === 'destroyer' && u.row === target.row && u.col === target.col) escortLost += lost;
      });
    }
    const n = Math.max(1, ${runs} - refused);
    return { value: total / n, kill: kills / n, escortLost: escortLost / n, refused };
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
    for (let r = tr - 6; r <= tr + 6; r += 1) for (let c = tc - 6; c <= tc + 6; c += 1) if (s.grid[r] && s.grid[r][c] !== undefined) s.grid[r][c] = 0;
    s.units = s.units.filter((u) => getUnitRule(u)?.isStructure && getDistance(u.row, u.col, tr, tc) > 7);
    const make = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    make(1, 'carrier', 0, 0); make(2, 'carrier', rows - 1, cols - 1); make(3, 'carrier', 0, cols - 1); make(4, 'carrier', rows - 1, 0);
    const foe = () => (rnd() < 0.7 ? 2 : 4);
    // The enemy cluster: 2-4 squares around the middle.
    const squares = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1], [1, 1]].slice(0, 2 + Math.floor(rnd() * 3));
    let escorted = 0;
    squares.forEach(([dr, dc]) => {
      const owner = foe();
      const type = pick(targetsT);
      const u = make(owner, type, tr + dr, tc + dc);
      if (u.type === 'submarine') u.submerged = false;
      if (rnd() < 0.45 && u.maxHp > 1) u.hp = 1 + Math.floor(rnd() * (u.maxHp - 1));
      if (u.type !== 'destroyer' && rnd() < 0.5) {
        escorted += 1;
        const e = make(owner, 'destroyer', tr + dr, tc + dc);
        if (rnd() < 0.6) e.hp = 1;
      }
      if (rnd() < 0.2) make(rnd() < 0.5 ? 3 : 1, pick(['frigate', 'destroyer']), tr + dr + 2, tc + dc - 2);
    });
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i += 1) {
      const d = 2 + Math.floor(rnd() * 2);
      const dr = Math.floor(rnd() * (d + 1)) * (rnd() < 0.5 ? -1 : 1);
      const dc = (d - Math.abs(dr)) * (rnd() < 0.5 ? -1 : 1);
      const u = make(1, pick(shooters), tr + dr, tc + dc);
      if (u.type === 'submarine') u.submerged = false;
      if (rnd() < 0.25 && u.maxHp > 1) u.hp = 1;
    }
    currentGameState = s;
    const anyShot = s.units.some((u) => u.owner === 1 && getAttackableTargets(u, s).length > 0);
    if (!anyShot) continue;
    const label = 'L' + level + ' board ' + boards.length + ' (' + squares.length + ' squares, ' + escorted + ' escorted, ' + n + ' shooters)';
    boards.push({ label, level });
    for (let step = 0; step < 12; step += 1) {
      currentGameState = cloneGameState(s);
      let action = null;
      try { action = chooseCpuAction(cloneGameState(s)); } catch (e) { breaks.push(label + ': chooseCpuAction threw: ' + e.message); break; }
      if (!action || action.type === 'end_phase' || action.type === 'end_turn') break;
      // Online message on the same board.
      let sent = null;
      currentGameState = cloneGameState(s);
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p]; } });
      try { executeCpuAction(action); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      if (sent) sends.push({ label: label + ' step ' + step + ' ' + action.type, state: JSON.parse(JSON.stringify(s)), sent });
      if (action.type === 'attack') {
        const target = s.units.find((u) => u.id === action.targetId);
        const attacker = s.units.find((u) => u.id === action.attackerId);
        if (!target || ally(target.owner)) breaks.push(label + ': attack names ' + (target ? 'an allied ' + target.type : 'no unit'));
        if (target && attacker) {
          const options = getAttackableTargets(attacker, s).filter((t) => !ally(t.owner)).map((t) => {
            const modes = attacker.type === 'battleship' ? Object.values(BATTLESHIP_ATTACK_MODES).filter((m) => m === BATTLESHIP_ATTACK_MODES.unit || getBattleshipUnitTargetsForMode(attacker, s, m).some((c) => c.id === t.id)) : [null];
            return modes.map((m) => ({ targetId: t.id, type: t.type, hp: t.hp, mode: m === BATTLESHIP_ATTACK_MODES.unit ? null : m, row: t.row, col: t.col, ...shotValue(s, attacker.id, t.id, m === BATTLESHIP_ATTACK_MODES.unit ? null : m) }));
          }).flat();
          const chosenMode = action.attackMode && action.attackMode !== BATTLESHIP_ATTACK_MODES.unit ? action.attackMode : null;
          const chosen = options.find((o) => o.targetId === action.targetId && o.mode === chosenMode) || { ...shotValue(s, attacker.id, target.id, chosenMode), targetId: target.id, type: target.type };
          const best = options.reduce((a, b) => (b.value > a.value ? b : a), chosen);
          // Escort mistake possible: the chosen target is a destroyer guarding a non-destroyer the attacker could shoot.
          let escortCase = null;
          if (target.type === 'destroyer') {
            const guarded = options.filter((o) => o.type !== 'destroyer' && o.row === target.row && o.col === target.col && !o.mode);
            if (guarded.length) {
              const g = guarded.reduce((a, b) => (b.value > a.value ? b : a));
              escortCase = { better: g.value - chosen.value, guarded: g.type };
              if (${verbose}) {
                const diff = getCpuDifficultyForLevel(level);
                const alt = { type: 'attack', attackerId: attacker.id, targetId: g.targetId };
                const plain = { type: 'attack', attackerId: attacker.id, targetId: action.targetId };
                escortCase.scores = 'chosen ' + evaluateAction(s, plain, diff).toFixed(0) + ' (tactics ' + getCpuAttackTacticsBonus(s, attacker, target, diff).toFixed(0) + ') vs guarded ' + evaluateAction(s, alt, diff).toFixed(0) + ' (tactics ' + getCpuAttackTacticsBonus(s, attacker, s.units.find((u) => u.id === g.targetId), diff).toFixed(0) + ')';
              }
            }
          } else if (options.some((o) => o.type === 'destroyer' && o.row === target.row && o.col === target.col)) {
            escortCase = { better: 0, shotTheShip: true };
          }
          const finish = options.filter((o) => o.kill >= 0.7 && o.value > chosen.value + 15);
          shots.push({ label, level, attacker: attacker.type, chosen: { type: chosen.type, hp: target.hp, mode: chosenMode, value: chosen.value, kill: chosen.kill },
            best: { type: best.type, hp: best.hp, mode: best.mode, value: best.value, kill: best.kill }, options: options.length, escortCase, missedFinish: finish.length > 0 });
        }
      }
      // Offline.
      let applied = null; let toast = null;
      showToast = (m) => { toast = m; }; applyLocalResolvedState = (st) => { applied = st; };
      localPlayerNumber = 1;
      currentGameState = cloneGameState(s);
      const before = new Map(s.units.map((u) => [u.id, u.hp]));
      try { executeCpuAction(action); } catch (e) { toast = 'threw: ' + e.message; }
      showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
      if (!applied) { breaks.push(label + ' step ' + step + ': offline refused the computer\\'s ' + action.type + ': ' + (toast || '(nothing changed)')); break; }
      if (action.type === 'attack') {
        applied.units.forEach((u) => { if (u.owner !== 1 && ally(u.owner) && before.has(u.id) && u.hp < before.get(u.id)) breaks.push(label + ': a teammate\\'s ' + u.type + ' was hit'); });
        s.units.forEach((u) => { if (ally(u.owner) && u.id !== action.attackerId && !applied.units.some((v) => v.id === u.id) && !(u.dockedOnCarrierId || u.transportedByUnitId)) breaks.push(label + ': an allied ' + u.type + ' was sunk'); });
      }
      s = cloneGameState(applied);
      if (s.winner || s.activePlayer !== 1 || s.phase !== 'action') break;
    }
  }
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
  }
  return { boards, shots, sends, breaks };
})()`), [BOARDS, RUNS, SEED, process.env.VERBOSE === '2']);

const failures = [...result.breaks];
let refusedOnline = 0;
for (const entry of result.sends) {
  const r = serverTry(entry.state, entry.sent);
  if (r.error) { refusedOnline += 1; failures.push(`${entry.label}: online refused ${entry.sent[0]}: ${r.error}`); }
}
const byLevel = {};
for (const shot of result.shots) {
  const lv = (byLevel[shot.level] ||= { shots: 0, nearBest: 0, givenUp: 0, escortCases: 0, escortMistakes: 0, shotShip: 0, missedFinish: 0 });
  lv.shots += 1;
  const gap = shot.best.value - shot.chosen.value;
  lv.givenUp += gap;
  if (gap <= 5) lv.nearBest += 1;
  if (shot.escortCase) {
    lv.escortCases += 1;
    if (shot.escortCase.shotTheShip) lv.shotShip += 1;
    else if (shot.escortCase.better > 5) lv.escortMistakes += 1;
  }
  if (shot.missedFinish) lv.missedFinish += 1;
  if (shot.escortCase?.scores && shot.escortCase.better > 5) console.log(`${shot.label}: ${shot.attacker} escort pick ${shot.escortCase.scores}`);
  if (process.env.VERBOSE && gap > 20) console.log(`${shot.label}: ${shot.attacker} shot ${shot.chosen.type} ${shot.chosen.hp}hp${shot.chosen.mode ? ` (${shot.chosen.mode})` : ''} value ${shot.chosen.value.toFixed(1)}; best ${shot.best.type} ${shot.best.hp}hp${shot.best.mode ? ` (${shot.best.mode})` : ''} ${shot.best.value.toFixed(1)}`);
}
for (const [level, lv] of Object.entries(byLevel)) {
  if (Number(level) < 2) continue;
  if (lv.escortCases >= 5 && lv.escortMistakes > Math.max(1, lv.escortCases * 0.25)) failures.push(`level ${level}: fired at the escort instead of the ship it guards on ${lv.escortMistakes} of ${lv.escortCases} shots where that was possible`);
  if (Number(level) >= 3 && lv.shots >= 10 && lv.givenUp / lv.shots > GIVE_UP) failures.push(`level ${level}: gives up ${(lv.givenUp / lv.shots).toFixed(1)} value per shot on average (limit ${GIVE_UP})`);
}

await browser.close();
server.close();
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
const summary = `${result.boards.length} boards, ${result.sends.length} actions (${refusedOnline} refused online), ${result.shots.length} shots x ${RUNS}; by level: `
  + Object.entries(byLevel).map(([k, v]) => `L${k} ${v.shots} shots, ${Math.round(100 * v.nearBest / v.shots)}% near best, gives up ${(v.givenUp / v.shots).toFixed(1)}, escort instead of ship ${v.escortMistakes}/${v.escortCases} (shot the ship ${v.shotShip}), missed finish ${v.missedFinish}`).join('; ');
if (failures.length) {
  console.log(failures.slice(0, 60).join('\n'));
  console.log(`CPU focus fire check FAILED (${failures.length} problems; ${summary}).`);
  process.exit(1);
}
console.log(`CPU focus fire check passed. (${summary})`);
process.exit(0);
