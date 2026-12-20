// Rules audit + check: the computer's battleship fire patterns (15g-cpu-patterns.js), offline and online.
// Random boards (seeded) in a 4-fleet team game (1+3 v 2+4), the computer at a random level 1-5 for fleet 1:
// a battleship of fleet 1 in reach of an enemy, escort destroyers and other units on the target's square,
// enemies, your own and a teammate's units on the squares a pattern splashes, damaged units, flares, veterans,
// clear weather or fog (some enemies hidden). For each board:
//   - the pattern the computer picks for that shot (getCpuBattleshipAttackMode) is one the card offers;
//     level 1 never picks one; in fog the pick is the same with the hidden enemies taken off the board;
//   - the attack it sends (executeCpuAction) goes through offline and through the server room, attackMode kept;
//   - RUNS shots through each engine with that pattern: the engines agree on damage to the target and to
//     everything else, no own or teammate's unit is hit, nothing outside the pattern's squares is hit, and the
//     target is never hit while an escort destroyer of its fleet is still afloat on its square;
//   - on average the picked pattern removes at least as much enemy value as the plain shot (client engine).
// Also: the computer's whole-turn pick (chooseCpuAction) on these boards runs offline and online.
// Run: node tests/e2e/cpu-pattern-parity.mjs   ("CPU pattern parity check passed.")
//   BOARDS=200 RUNS=400 SEED=1 VERBOSE=1
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 200);
const RUNS = Number(process.env.RUNS || 400);
const SEED = Number(process.env.SEED || 1);

// A stand-in socket.io server, as in cpu-mode-parity.mjs.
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
const client = connect('s1', 9431, 'cpu-pattern-tester');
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
  return JSON.stringify(getRoomRecordForTests(roomId).state) === before ? { error: '(nothing changed)' } : { ok: true };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3237));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', weatherMode: 'clear', localPlayerCount: 4, localTeamMode: 'p13_vs_p24',
  seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
await page.waitForTimeout(400);

const boards = await page.evaluate(([count, runs, seed]) => window.__nw.run(`(() => {
  let s0 = ${seed} >>> 0;
  const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const base = cloneGameState(currentGameState);
  const rows = base.grid.length; const cols = base.grid[0].length;
  const tr = Math.floor(rows / 2); const tc = Math.floor(cols / 2);
  const rules = currentUnitRules;
  const water = (type) => (rules[type]?.terrainAllowed || []).includes('water');
  const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'sailboat', 'pirate', 'drone']);
  const types = Object.keys(rules).filter((t) => !SKIP.has(t) && water(t) && !rules[t].isStructure);
  const real = { showToast, applyLocalResolvedState, isLocalMode, ensureSocket, localPlayerNumber };
  const out = [];
  const plainMode = BATTLESHIP_ATTACK_MODES.unit;
  let tries = 0;
  const sideOf = (owner) => (owner === 1 || owner === 3 ? 'us' : 'them');
  try {
  while (out.length < ${count} && tries < ${count} * 40) {
    tries += 1;
    const s = cloneGameState(base);
    s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = []; s.turn = 3;
    s.weatherMode = rnd() < 0.3 ? 'foggy' : 'clear';
    const level = 1 + Math.floor(rnd() * 5);
    s.cpuLevels = { 1: level }; s.seatModes = { 1: 'cpu', 2: 'host', 3: 'host', 4: 'host' };
    for (let r = tr - 6; r <= tr + 6; r += 1) for (let c = tc - 6; c <= tc + 6; c += 1) if (s.grid[r] && s.grid[r][c] !== undefined) s.grid[r][c] = 0;
    s.units = s.units.filter((u) => getUnitRule(u)?.isStructure && getDistance(u.row, u.col, tr, tc) > 7);
    const make = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    make(1, 'carrier', 0, 0); make(2, 'carrier', rows - 1, cols - 1); make(3, 'carrier', 0, cols - 1); make(4, 'carrier', rows - 1, 0);
    const foe = () => (rnd() < 0.7 ? 2 : 4);
    const tOwner = foe();
    const target = make(tOwner, pick(types), tr, tc);
    if (target.type === 'submarine') target.submerged = false;
    if (rnd() < 0.5 && target.maxHp > 1) target.hp = 1 + Math.floor(rnd() * (target.maxHp - 1));
    if (target.isAircraft && rnd() < 0.5) target.flareLoaded = true;
    const escorts = !target.isAircraft && rnd() < 0.45 ? 1 + Math.floor(rnd() * 2) : 0;
    for (let i = 0; i < escorts; i += 1) { const e = make(tOwner, 'destroyer', tr, tc); if (rnd() < 0.5) e.hp = 1; }
    const extra = Math.floor(rnd() * 3);
    for (let i = 0; i < extra; i += 1) { const u = make(rnd() < 0.8 ? tOwner : foe(), pick(types), tr, tc); if (rnd() < 0.4 && u.maxHp > 1) u.hp = 1; }
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
      if (rnd() < 0.6) {
        const n = 1 + Math.floor(rnd() * 2);
        for (let i = 0; i < n; i += 1) {
          const roll = rnd();
          const u = make(roll < 0.75 ? foe() : (roll < 0.88 ? 3 : 1), pick(types), tr + dr, tc + dc);
          if (rnd() < 0.5 && u.maxHp > 1) u.hp = 1;
          if (u.isAircraft && rnd() < 0.4) u.flareLoaded = true;
          if (u.type === 'submarine' && rnd() < 0.3) u.submerged = true;
        }
      }
    });
    const d = 2 + Math.floor(rnd() * 3);
    const dr = Math.floor(rnd() * (d + 1)) * (rnd() < 0.5 ? -1 : 1);
    const dc = (d - Math.abs(dr)) * (rnd() < 0.5 ? -1 : 1);
    if (Math.abs(dr) + Math.abs(dc) < 2) continue;
    const bb = make(1, 'battleship', tr + dr, tc + dc);
    if (rnd() < 0.3) bb.hp = 1 + Math.floor(rnd() * (bb.maxHp - 1));
    if (rnd() < 0.25) bb.kills = 3;
    currentGameState = s;
    if (!getAttackableTargets(bb, s).some((c) => c.id === target.id)) continue;
    const mode = getCpuBattleshipAttackMode(s, bb, target);
    const breaks = [];
    if (level < 2 && mode !== plainMode) breaks.push('level 1 picked a pattern');
    if (mode !== plainMode && !getBattleshipUnitTargetsForMode(bb, s, mode).some((c) => c.id === target.id)) breaks.push('picked a pattern the card does not offer: ' + mode);
    // Fair play: the same pick with the hidden enemies gone.
    let hidden = 0;
    if (isFogWeather(s)) {
      const view = { ...s, units: s.units.filter((u) => areOwnersAllied(s, u.owner, 1) || isUnitVisibleToOwner(s, 1, u)) };
      hidden = s.units.length - view.units.length;
      currentGameState = view;
      const viewMode = getCpuBattleshipAttackMode(view, view.units.find((u) => u.id === bb.id), view.units.find((u) => u.id === target.id) || target);
      currentGameState = s;
      if (view.units.some((u) => u.id === target.id) && viewMode !== mode) breaks.push('fog: pick changes with hidden units (' + mode + ' vs ' + viewMode + ')');
    }
    // The attack the computer sends, offline and online.
    const action = { type: 'attack', attackerId: bb.id, targetId: target.id, ...(mode !== plainMode ? { attackMode: mode } : {}) };
    let toast = null; let applied = null; let sent = null;
    showToast = (m) => { toast = m; }; applyLocalResolvedState = (st) => { applied = st; };
    localPlayerNumber = 1;
    currentGameState = cloneGameState(s);
    try { executeCpuAction(action); } catch (e) { toast = 'threw: ' + e.message; }
    const offline = applied ? null : (toast || '(nothing changed)');
    currentGameState = cloneGameState(s);
    isLocalMode = () => false;
    ensureSocket = () => ({ emit: (e, p) => { sent = [e, p]; } });
    try { executeCpuAction(action); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
    if (sent && (sent[1].attackMode || plainMode) !== mode) breaks.push('online message lost the pattern');
    // Whole-turn pick on this board.
    currentGameState = cloneGameState(s);
    let chosen = null;
    try { chosen = chooseCpuAction(cloneGameState(s)); } catch (e) { breaks.push('chooseCpuAction threw: ' + e.message); }
    let chosenSent = null;
    if (chosen && chosen.type === 'attack') {
      currentGameState = cloneGameState(s);
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { chosenSent = [e, p]; } });
      try { executeCpuAction(chosen); } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
    }
    currentGameState = s;
    // Shots through the client engine, the picked way and the plain way.
    const startHp = Object.fromEntries(s.units.map((u) => [u.id, u.hp]));
    const splashSquares = mode === BATTLESHIP_ATTACK_MODES.convoy || mode === plainMode ? [[tr, tc]]
      : mode === BATTLESHIP_ATTACK_MODES.vertical ? [[tr, tc], [tr - 1, tc], [tr + 1, tc]] : [[tr, tc], [tr, tc - 1], [tr, tc + 1]];
    const worth = Object.fromEntries(s.units.map((u) => [u.id, getCpuPatternUnitWorth(s, u)]));
    const shoot = (m, check) => {
      const sim = { dmg: 0, dmg2: 0, splash: 0, splash2: 0, value: 0, refused: 0 };
      for (let run = 0; run < ${runs}; run += 1) {
        const st = resolveAttackOnState(s, { attackerIds: [bb.id], targetId: target.id, attackMode: m }, { activePlayer: 1, showToastOnError: false });
        if (!st) { sim.refused += 1; continue; }
        const hpNow = (id) => Math.max(0, st.units.find((u) => u.id === id)?.hp ?? 0);
        const dealt = target.hp - hpNow(target.id); sim.dmg += dealt; sim.dmg2 += dealt * dealt;
        let splash = 0;
        s.units.forEach((u) => {
          const lost = startHp[u.id] - hpNow(u.id);
          if (lost <= 0) return;
          if (sideOf(u.owner) === 'them') sim.value += hpNow(u.id) <= 0 ? worth[u.id] + 40 : lost * worth[u.id] / Math.max(1, u.maxHp) * 0.6;
          if (u.id === target.id || u.id === bb.id) return;
          splash += lost;
          if (check && breaks.length < 3) {
            if (sideOf(u.owner) === 'us') breaks.push('hit own/allied ' + u.type + ' of fleet ' + u.owner);
            else if (!splashSquares.some(([r, c]) => r === u.row && c === u.col)) breaks.push('hit ' + u.type + ' outside the pattern');
          }
        });
        sim.splash += splash; sim.splash2 += splash * splash;
        if (check && dealt > 0 && target.type !== 'destroyer' && breaks.length < 3) {
          const shield = s.units.find((u) => u.id !== target.id && u.owner === target.owner && u.type === 'destroyer' && u.row === tr && u.col === tc && u.hp > 0 && hpNow(u.id) > 0);
          if (shield) breaks.push('target hit while escort ' + shield.id + ' still afloat');
        }
      }
      return sim;
    };
    const picked = shoot(mode, true);
    const plain = mode === plainMode ? picked : shoot(plainMode, false);
    out.push({
      label: 'L' + level + ' ' + s.weatherMode + ' ' + mode.replace('battleship_', '') + ': battleship ' + bb.hp + '/' + bb.maxHp + ' at ' + d + ' -> ' + target.type + ' ' + target.hp + '/' + target.maxHp + (escorts ? ' +' + escorts + ' escort' : '') + (extra ? ' +' + extra + ' on square' : '') + (hidden ? ' (' + hidden + ' hidden)' : ''),
      level, mode, bbId: bb.id, targetId: target.id, targetHp: target.hp, tr, tc, splashSquares, startHp,
      offline, sent, chosen, chosenSent, client: picked, plain, breaks, state: JSON.parse(JSON.stringify(s)),
    });
  }
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
  }
  return out;
})()`), [BOARDS, RUNS, SEED]);

const side = (owner) => (owner === 1 || owner === 3 ? 'us' : 'them');
const serverSim = (board) => {
  const sim = { dmg: 0, dmg2: 0, splash: 0, splash2: 0, refused: 0 };
  const breaks = [];
  const base = board.state;
  const target = base.units.find((u) => u.id === board.targetId);
  for (let run = 0; run < RUNS; run += 1) {
    const st = JSON.parse(JSON.stringify(base));
    const next = engine.resolveAttack([board.bbId], board.targetId, st, board.mode);
    if (!next || next === st) { sim.refused += 1; continue; }
    const hpNow = (id) => Math.max(0, next.units.find((u) => u.id === id)?.hp ?? 0);
    const dealt = board.targetHp - hpNow(board.targetId); sim.dmg += dealt; sim.dmg2 += dealt * dealt;
    let splash = 0;
    base.units.forEach((u) => {
      if (u.id === board.targetId || u.id === board.bbId) return;
      const lost = board.startHp[u.id] - hpNow(u.id);
      if (lost <= 0) return;
      splash += lost;
      if (breaks.length < 3) {
        if (side(u.owner) === 'us') breaks.push(`hit own/allied ${u.type} of fleet ${u.owner}`);
        else if (!board.splashSquares.some(([r, c]) => r === u.row && c === u.col)) breaks.push(`hit ${u.type} outside the pattern`);
      }
    });
    sim.splash += splash; sim.splash2 += splash * splash;
    if (dealt > 0 && target.type !== 'destroyer' && breaks.length < 3) {
      const shield = base.units.find((u) => u.id !== board.targetId && u.owner === target.owner && u.type === 'destroyer' &&
        u.row === board.tr && u.col === board.tc && u.hp > 0 && hpNow(u.id) > 0);
      if (shield) breaks.push(`target hit while escort ${shield.id} still afloat`);
    }
  }
  return { sim, breaks };
};

const failures = [];
const tally = { boards: boards.length, modes: {}, byLevel: {}, fog: 0, picks: {}, gain: 0, patternBoards: 0, worse: 0 };
for (const board of boards) {
  tally.modes[board.mode] = (tally.modes[board.mode] || 0) + 1;
  const lv = (tally.byLevel[board.level] ||= { boards: 0, patterns: 0 });
  lv.boards += 1;
  if (board.mode !== 'battleship_unit') lv.patterns += 1;
  if (board.label.includes(' foggy ')) tally.fog += 1;
  board.breaks.forEach((b) => failures.push(`${board.label}: ${b}`));
  if (board.offline) failures.push(`${board.label}: offline refused the computer's attack: ${board.offline}`);
  const online = board.sent ? serverTry(board.state, board.sent) : { error: '(no message sent)' };
  if (online.error) failures.push(`${board.label}: online refused the computer's attack: ${online.error}`);
  if (board.chosen) {
    const key = board.chosen.type + (board.chosen.attackMode ? `:${board.chosen.attackMode.replace('battleship_', '')}` : '');
    tally.picks[key] = (tally.picks[key] || 0) + 1;
    if (board.chosenSent) {
      const r = serverTry(board.state, board.chosenSent);
      if (r.error) failures.push(`${board.label}: online refused the computer's own pick ${key}: ${r.error}`);
    }
  }
  const server = serverSim(board);
  server.breaks.forEach((b) => failures.push(`${board.label}: server rule break: ${b}`));
  if (server.sim.refused || board.client.refused) failures.push(`${board.label}: shots refused (server ${server.sim.refused}, client ${board.client.refused})`);
  const c = board.client; const s = server.sim;
  const between = (name, a, a2, b, b2) => {
    const ma = a / RUNS; const mb = b / RUNS;
    const va = Math.max(a2 / RUNS - ma * ma, 0.25); const vb = Math.max(b2 / RUNS - mb * mb, 0.25);
    if (Math.abs(ma - mb) > 4.5 * Math.sqrt((va + vb) / RUNS) + 0.01) failures.push(`${board.label}: engines differ on ${name}: client ${ma.toFixed(3)} vs server ${mb.toFixed(3)}`);
  };
  between('damage to the target', c.dmg, c.dmg2, s.dmg, s.dmg2);
  between('damage to other units', c.splash, c.splash2, s.splash, s.splash2);
  if (board.mode !== 'battleship_unit') {
    tally.patternBoards += 1;
    const gain = (c.value - board.plain.value) / RUNS;
    tally.gain += gain;
    if (gain < -3) tally.worse += 1; // noise allowed for; counted, not failed one by one
    if (process.env.VERBOSE) console.log(`${board.label}: value picked ${(c.value / RUNS).toFixed(1)} vs plain ${(board.plain.value / RUNS).toFixed(1)}`);
  }
}
if (tally.patternBoards && tally.gain / tally.patternBoards <= 0) failures.push(`patterns picked are no better than the plain shot on average (${(tally.gain / tally.patternBoards).toFixed(2)})`);
if (tally.patternBoards && tally.worse > tally.patternBoards * 0.15) failures.push(`patterns picked were clearly worse than the plain shot on ${tally.worse} of ${tally.patternBoards} boards`);

await browser.close();
server.close();
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
const summary = `${tally.boards} boards x ${RUNS} shots, ${tally.fog} in fog; picked ${Object.entries(tally.modes).map(([k, v]) => `${k.replace('battleship_', '')} ${v}`).join(', ')}; `
  + `patterns by level ${Object.entries(tally.byLevel).map(([k, v]) => `L${k} ${v.patterns}/${v.boards}`).join(' ')}; `
  + `value gain per pattern shot ${tally.patternBoards ? (tally.gain / tally.patternBoards).toFixed(1) : '-'} (worse on ${tally.worse}); `
  + `whole-turn picks ${Object.entries(tally.picks).map(([k, v]) => `${k} ${v}`).join(', ')}`;
if (failures.length) {
  console.log(failures.slice(0, 60).join('\n'));
  console.log(`CPU pattern parity check FAILED (${failures.length} problems; ${summary}).`);
  process.exit(1);
}
console.log(`CPU pattern parity check passed. (${summary})`);
process.exit(0);
