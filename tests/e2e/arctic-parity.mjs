// Rules audit: the Arctic map's icebergs over whole games, offline and online. Checked:
//  1. the opening Arctic board, offline and online with the same dice, at every density, 2-4 fleets, five game modes
//     (islands, frozen fields, yards, units, icebergs 2 / 4 / 6), no ship or yard on land or an iceberg, no fleet
//     walled in;
//  2. whole Arctic games (people at random from what they see, computers their own picks, clear / fog / storm, four
//     goals), every pick replayed online from the seat's own device with the same dice and refused from anyone
//     else's, so each turn's iceberg drift is compared too; and after every step, offline: icebergs never change in
//     number, drift only when a turn starts, at most one square up, down or sideways, and never onto land, a yard,
//     a loose flag or another unit; no ship, plane at rest excepted, ever stands on an iceberg; no move a person
//     is offered or a computer picks ends on an iceberg, and nobody shoots at one.
// Run: node tests/e2e/arctic-parity.mjs   ("Arctic parity check passed.")   GAMES=24 SEED=3 BOARDS=60
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests, createInitialGameState } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 16);
const BOARDS = Number(process.env.BOARDS || 60);
const STEPS = Number(process.env.STEPS || 420);
const EVERY = Number(process.env.EVERY || 10);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 7919);
const pick = (list) => list[Math.floor(rand() * list.length)];

// A stand-in socket.io server with several people in it (as cpu-mode-parity.mjs, one socket per person).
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
    const joined = { last: '' };
    const socket = { id, userId, username, data: {}, handshake: { auth: {} }, on: (e, h) => handlers.set(e, h),
      emit: (e, p) => emitted.push([e, p]), join: (r) => { io.rooms.add(r); joined.last = r; }, leave: () => {}, io };
    io.sockets.sockets.set(id, socket);
    onConnection(socket);
    return { id, userId, send: (e, p) => handlers.get(e)?.(p), emitted, joined };
  };
  return { io, connect };
}
const { io, connect } = createFakeIo();
attachRoomManager(io);
// A is the host (seat 1 and the computer seats); B and C take the other people's seats.
const people = [connect('sd-a', 9631, 'strait-host'), connect('sd-b', 9632, 'strait-guest-b'), connect('sd-c', 9633, 'strait-guest-c')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, humans, cpus) {
  roomCounter += 1;
  const seatModes = {};
  for (let p = 1; p <= settings.localPlayerCount; p += 1) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  const roomId = `strait${SEED}x${roomCounter}`;
  people[0].emitted.length = 0;
  people[0].send('join_room', { roomId: '', settings: { ...settings, seatModes } });
  await tick();
  const err0 = people[0].emitted.find(([e]) => e === 'game_error');
  if (err0) throw new Error(`Host could not open a room: ${err0[1].message}`);
  const ready = people[0].emitted.find(([, p]) => p?.roomId);
  const id = String(ready?.[1]?.roomId || people[0].joined.last || '');
  if (!getRoomRecordForTests(id)) throw new Error(`No online room was created for ${roomId}: ${id} ${JSON.stringify(people[0].emitted.map((e) => e[0]))} ${[...io.rooms].join(',')}`);
  // Online seats go to whoever joins next, lowest seat first.
  const owner = { 1: people[0] };
  cpus.forEach((p) => { owner[p] = people[0]; });
  const guests = humans.filter((p) => p !== 1).sort((a, b) => a - b);
  for (let i = 0; i < guests.length; i += 1) {
    const guest = people[1 + i];
    guest.emitted.length = 0;
    guest.send('join_room', { roomId: id });
    await tick();
    const err = guest.emitted.find(([e]) => e === 'game_error');
    if (err) throw new Error(`Guest could not join: ${err[1].message}`);
    owner[guests[i]] = guest;
  }
  return { id, seatModes, owner };
}

const serverTry = (roomInfo, state, [event, payload], diceSeed, from) => {
  const r = getRoomRecordForTests(roomInfo.id);
  const realRandom = Math.random;
  if (diceSeed !== undefined) Math.random = seeded(diceSeed);
  r.state = JSON.parse(JSON.stringify(state));
  r.state.seatModes = { ...roomInfo.seatModes };
  r.undoMoveState = null; r.undoMovePlayer = null;
  from.emitted.length = 0;
  const before = JSON.stringify(r.state);
  try { from.send(event, payload); } finally { Math.random = realRandom; }
  const error = from.emitted.find(([e]) => e === 'game_error');
  const changed = JSON.stringify(getRoomRecordForTests(roomInfo.id).state) !== before;
  if (error) return { error: error[1].message, changed };
  return changed ? { ok: true, state: getRoomRecordForTests(roomInfo.id).state } : { error: '(nothing changed)', changed };
};

const flagViewSource = "(s) => ({ hill: JSON.stringify(Object.fromEntries(Object.entries(s.hillPoints || {}).filter((e) => e[1]))),"
  + " pirates: JSON.stringify(Object.fromEntries(Object.entries(s.piratePoints || {}).filter((e) => e[1]))),"
  + " islands: (s.islands || []).map((i) => (i.owner || '-') + (i.hasDock ? 'd' : '')).join(','),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3271));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// The opening board offline, with seeded dice, as the lobby starts it (gameSetupSettings set first).
const openingOffline = (settings, seed) => page.evaluate(({ settings, seed, seededSource }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const real = { random: Math.random, settings: gameSetupSettings };
  try {
    Math.random = (${seededSource})(${seed});
    gameSetupSettings = normalizeGameSetupSettings(settings);
    return JSON.parse(JSON.stringify(createInitialLocalGameState(gameSetupSettings)));
  } catch (e) { return { error: e.message }; } finally { Math.random = real.random; gameSetupSettings = real.settings; }
})()`), { settings, seed, seededSource });
const openingOnline = (settings, seed) => {
  const realRandom = Math.random;
  Math.random = seeded(seed);
  try { return JSON.parse(JSON.stringify(createInitialGameState(settings))); } catch (e) { return { error: e.message }; } finally { Math.random = realRandom; }
};
const openingView = (s) => ({
  islands: (s.islands || []).map((i) => `${i.row},${i.col}=${i.value}${i.isHill ? 'H' : ''}${i.isFrozen ? 'F' : ''}${i.owner ? `:P${i.owner}` : ''}[${(i.cells || []).map((c) => `${c.row},${c.col}`).join(' ')}]`).sort().join(' '),
  hill: s.hill ? `${s.hill.row},${s.hill.col}` : '-',
  yards: (s.shipyards || []).map((y) => `${y.player}@${y.row},${y.col}`).sort().join(' '),
  banks: JSON.stringify(Object.fromEntries(Object.entries(s.players || {}).filter(([p]) => s.units.some((u) => String(u.owner) === p)).map(([p, v]) => [p, v.bank]))),
  units: s.units.map((u) => `${u.owner}:${u.type}@${u.row},${u.col}:${u.hp}${u.dockedOnCarrierId ? 'd' : ''}${u.transportedByUnitId ? 't' : ''}`).sort().join(' '),
  turn: `${s.turn}:${s.activePlayer}:${s.phase}`,
  grid: (s.grid || []).map((r) => r.join('')).join('/'),
  flags: JSON.stringify((s.flags || []).map((f) => `${f.owner}@${f.row},${f.col}`)),
  });
const blockedSquares = (s) => {
  const out = [];
  const bergs = new Set(s.units.filter((u) => u.type === 'iceberg').map((b) => `${b.row},${b.col}`));
  s.units.forEach((u) => {
    if (u.dockedOnCarrierId || u.transportedByUnitId || ['marine', 'troop', 'iceberg'].includes(u.type)) return;
    if (s.grid?.[u.row]?.[u.col] === 1) out.push(`P${u.owner} ${u.type}@${u.row},${u.col} on land`);
    if (bergs.has(`${u.row},${u.col}`)) out.push(`P${u.owner} ${u.type}@${u.row},${u.col} on an iceberg`);
  });
  (s.shipyards || []).forEach((y) => {
    if (s.grid?.[y.row]?.[y.col] === 1) out.push(`P${y.player} yard@${y.row},${y.col} on land`);
    if (bergs.has(`${y.row},${y.col}`)) out.push(`P${y.player} yard@${y.row},${y.col} on an iceberg`);
  });
  return out;
};
// Every yard can reach every other by sea (8-way, as ships move), around land.
const walledIn = (s) => {
  const n = s.grid?.length || 0; if (!n) return [];
  const bergs = new Set(); // icebergs drift away; only land walls a fleet in for good
  const yards = s.shipyards || []; if (yards.length < 2) return [];
  const seen = new Set([`${yards[0].row},${yards[0].col}`]); const queue = [[yards[0].row, yards[0].col]];
  while (queue.length) {
    const [r, c] = queue.shift();
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      const R = r + dr; const C = c + dc; const k = `${R},${C}`;
      if (R < 0 || C < 0 || R >= n || C >= n || seen.has(k) || s.grid[R][C] === 1 || bergs.has(k)) continue;
      seen.add(k); queue.push([R, C]);
    }
  }
  return yards.filter((y) => !seen.has(`${y.row},${y.col}`)).map((y) => `P${y.player} yard@${y.row},${y.col} cut off from P${yards[0].player}'s`);
};
const DENSITY_ISLANDS = { scarce: 9, normal: 13, dense: 29 };
const DENSITY_BERGS = { scarce: 2, normal: 4, dense: 6 };

const boardFailures = [];
const boardTotals = { boards: 0, openings: 0, byLayout: {} };
for (let b = 0; b < BOARDS; b += 1) {
  const boardLayoutMode = 'arctic';
  const islandDensity = pick(['scarce', 'normal', 'dense']);
  const localPlayerCount = pick([2, 3, 4]);
  const objectiveMode = pick(['carrier_elimination', 'king_of_hill', 'domination', 'pirate_killer', 'capture_flag']);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const settings = { boardLayoutMode, islandDensity, objectiveMode, localPlayerCount, localTeamMode: pick(teamModes), weatherMode: pick(['clear', 'foggy', 'stormy']) };
  const label = `board #${b} ${boardLayoutMode}/${islandDensity} ${localPlayerCount}p ${objectiveMode}`;
  boardTotals.boards += 1;
  boardTotals.byLayout[boardLayoutMode] = (boardTotals.byLayout[boardLayoutMode] || 0) + 1;
  const seed = Math.floor(rand() * 1e9);
  const online = openingOnline(settings, seed);
  const offline = await openingOffline(settings, seed);
  if (online.error || offline.error) { boardFailures.push(`${label}: offline ${offline.error || 'ok'} / online ${online.error || 'ok'}`); continue; }
  boardTotals.openings += 1;
  const a = openingView(offline); const o = openingView(online);
  Object.keys(a).forEach((k) => { if (a[k] !== o[k]) boardFailures.push(`${label}: opening ${k} differ: offline ${a[k].slice(0, 160)} / online ${o[k].slice(0, 160)}`); });
  [...blockedSquares(offline).map((x) => `offline ${x}`), ...blockedSquares(online).map((x) => `online ${x}`)].forEach((x) => boardFailures.push(`${label}: at the start: ${x}`));
  [...walledIn(offline).map((x) => `offline ${x}`), ...walledIn(online).map((x) => `online ${x}`)].forEach((x) => boardFailures.push(`${label}: ${x}`));
  if (boardLayoutMode === 'random' && objectiveMode !== 'king_of_hill') {
    [['offline', offline], ['online', online]].forEach(([side, s]) => {
      const n = (s.islands || []).length;
      if (n !== DENSITY_ISLANDS[islandDensity] && n !== DENSITY_ISLANDS[islandDensity] - 1) boardFailures.push(`${label}: ${side} has ${n} islands for ${islandDensity}`);
      const mid = Math.floor(s.grid.length / 2);
      const left = s.islands.filter((i) => i.col < mid).reduce((t, i) => t + i.value, 0);
      const right = s.islands.filter((i) => i.col > mid).reduce((t, i) => t + i.value, 0);
      if (left !== right) boardFailures.push(`${label}: ${side} island values not balanced: left ${left} right ${right}`);
    });
  }
  if (boardLayoutMode === 'arctic') {
    [['offline', offline], ['online', online]].forEach(([side, s]) => {
      const n = s.units.filter((u) => u.type === 'iceberg').length;
      if (n !== DENSITY_BERGS[islandDensity]) boardFailures.push(`${label}: ${side} has ${n} icebergs for ${islandDensity}`);
    });
  }
}
console.log(`Boards ${boardTotals.boards} (${JSON.stringify(boardTotals.byLayout)}); opening boards compared ${boardTotals.openings}.`);

// One mixed game played offline: people's seats pick at random from what they can see, computer seats pick
// their own. Returns every pick (with the message it sends online) and the checks made on the device.
const playGame = (settings, seed, levels, humans, cpus) => page.evaluate(({ settings, seed, levels, humans, cpus, seededSource, flagViewSource, STEPS, EVERY }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const humans = ${JSON.stringify(humans)};
  const cpus = ${JSON.stringify(cpus)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers,
    sight: lastLocalSightSeat };
  const rnd = (${seededSource})(${seed});
  let toast = null; let applied = null; let sent = null;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const flagView = ${flagViewSource};
  const isEscortBreak = (before, after, action) => {
    const out = [];
    const actors = new Set([action.attackerId, action.actorId, action.unitId, ...(action.unitIds || [])].filter(Boolean));
    before.units.forEach((u) => {
      if (actors.has(u.id)) return;
      if (u.type === 'destroyer' || u.hp <= 0 || u.dockedOnCarrierId || u.transportedByUnitId) return;
      const now = after.units.find((x) => x.id === u.id);
      if (!now || now.owner !== u.owner || !(now.hp < u.hp)) return;
      if (now.row !== u.row || now.col !== u.col) return;
      const escorts = after.units.filter((x) => x.type === 'destroyer' && x.owner === u.owner && x.row === u.row && x.col === u.col && x.hp > 0 && !x.dockedOnCarrierId && !x.transportedByUnitId
        && before.units.some((b) => b.id === x.id && b.row === u.row && b.col === u.col));
      if (escorts.length) out.push(u.type + '@' + u.row + ',' + u.col + ' lost ' + (u.hp - now.hp) + ' with ' + escorts.length + ' escort(s) afloat');
    });
    return out;
  };
  const hiddenFrom = (s, sidePlayers) => {
    const ids = new Set();
    if (!isFogWeather(s)) return ids;
    s.units.forEach((u) => {
      if (sidePlayers.some((p) => areOwnersAllied(s, u.owner, p))) return;
      if (!sidePlayers.some((p) => isUnitVisibleToOwner(s, p, u))) ids.add(u.id);
    });
    s.units.forEach((u) => { if ((u.dockedOnCarrierId && ids.has(u.dockedOnCarrierId)) || (u.transportedByUnitId && ids.has(u.transportedByUnitId))) ids.add(u.id); });
    return ids;
  };
  const namesHidden = (a, hidden) => [a.unitId, a.actorId, a.attackerId, a.targetId, ...(a.unitIds || [])].filter((id) => id && hidden.has(id));
  const problems = [];
  const stats = { personPicks: 0, cpuPicks: 0, handovers: 0, renders: 0, hiddenOnRender: 0, drawnUnits: 0, hiddenChecked: 0, drifts: 0, bergSteps: 0, bergMovesOffered: 0 };
  showToast = (m) => { toast = m; };
  setReportMessage = () => {};
  try {
    Math.random = rnd;
    const normalized = normalizeGameSetupSettings(settings);
    gameSetupSettings = normalized;
    let state = clone(createInitialLocalGameState(normalized));
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, cpus.includes(Number(p)) ? 'cpu' : 'host']));
    state.cpuLevels = Object.fromEntries(cpus.map((p) => [p, levels[p] || 2]));
    localCpuPlayerNumbers = cpus.slice();
    localControlledPlayerNumbers = humans.slice();
    lastLocalSightSeat = null;
    clearCpuFogSightings();
    const picks = [];
    let phaseActions = 0; let lastKey = ''; let lastPerson = null;
    const runOne = (base, action, diceSeed) => {
      currentGameState = clone(base);
      toast = null; applied = null;
      let offline;
      try {
        if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
        executeCpuAction(action);
        offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; } finally { Math.random = rnd; }
      const after = applied ? clone(applied) : null;
      currentGameState = clone(base);
      sent = null;
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      try { executeCpuAction(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      return { action, offline, sent, after };
    };
    applyLocalResolvedState = (s) => { applied = s; };
    applyGameState = (s) => { applied = s; };
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      const isPerson = humans.includes(me);
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      // 1. Fog handed over on the device: whose view the board shows now.
      renderGame = () => {};
      localPlayerNumber = isPerson ? me : (lastPerson || humans[0]);
      const viewSide = getVisibilityPerspectivePlayers(state);
      const expectSeat = isPerson ? me : (lastPerson || humans[0]);
      const expectSide = getTeamMembersForOwner(state, expectSeat);
      if (JSON.stringify(viewSide.slice().sort()) !== JSON.stringify(expectSide.slice().sort())) {
        problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': the board shows side ' + viewSide.join('+') + ', expected ' + expectSide.join('+') + ' (last person P' + lastPerson + ')');
      }
      if (isPerson && lastPerson && lastPerson !== me) stats.handovers += 1;
      if (isFogWeather(state) && step % ${EVERY} === 0) {
        // Draw the board for this moment and look for enemy units the side holding the device can't see.
        const shownHidden = hiddenFrom(state, viewSide);
        currentGameState = clone(state);
        try { real.renderGame(currentGameState); } catch (e) { problems.push('renderGame threw: ' + e.message + ' ' + String(e.stack).split('\\n').slice(1, 4).join(' ')); }
        stats.renders += 1;
        const drawnAll = [...document.querySelectorAll('#board [data-unit-id], [data-unit-id]')].map((el) => el.dataset.unitId);
        stats.drawnUnits += new Set(drawnAll).size;
        stats.hiddenChecked += shownHidden.size;
        const drawn = drawnAll.filter((id) => shownHidden.has(id));
        if (drawn.length) {
          stats.hiddenOnRender += drawn.length;
          problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': the board drawn for side ' + viewSide.join('+') + ' shows hidden ' + [...new Set(drawn)].slice(0, 4).join(','));
        }
        renderGame = () => {};
      }
      localPlayerNumber = me;
      currentGameState = clone(state);
      const hidden = hiddenFrom(state, getTeamMembersForOwner(state, me));
      let chosen;
      if (isPerson) {
        // A person: a random action from what their side can see, a move resolved as a tap is.
        const view = Object.assign(clone(state), { units: clone(state).units.filter((u) => !hidden.has(u.id)) });
        const listed = [];
        getLegalActions(view, me).forEach((a) => {
          if (['end_phase', 'end_turn'].includes(a.type)) return;
          const r = resolveCpuFogMove(state, a);
          if (r) listed.push(r);
        });
        const attacks = listed.filter((a) => a.type !== 'move' && a.type !== 'move_convoy');
        const done = phaseActions >= 8 || !listed.length || rnd() < 0.08;
        chosen = done ? { type: state.phase === 'build' ? 'end_turn' : 'end_phase' }
          : (attacks.length && rnd() < 0.5 ? attacks[Math.floor(rnd() * attacks.length)] : listed[Math.floor(rnd() * listed.length)]);
        stats.personPicks += 1;
      } else {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
      }
      // 2. The fair view, a person's or the computer's.
      if (namesHidden(chosen, hidden).length) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' picked ' + JSON.stringify(chosen) + ' naming hidden ' + namesHidden(chosen, hidden).join(','));
      const tgt = chosen.targetId ? state.units.find((u) => u.id === chosen.targetId) : null;
      if (tgt && ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board'].includes(chosen.type) && (tgt.owner === me || areOwnersAllied(state, me, tgt.owner))) {
        problems.push('turn ' + state.turn + ' P' + me + ' attacks its own side: ' + chosen.type + ' -> P' + tgt.owner + ' ' + tgt.type);
      }
      {
        const bergs = state.units.filter((u) => u.type === 'iceberg');
        const tgtB = chosen.targetId ? bergs.find((b) => b.id === chosen.targetId) : null;
        if (tgtB) problems.push('turn ' + state.turn + ' P' + me + ' shoots at an iceberg: ' + chosen.type);
        if (chosen.toRow !== undefined && ['move', 'move_convoy'].includes(chosen.type) && bergs.some((b) => b.row === chosen.toRow && b.col === chosen.toCol)) {
          const mover = state.units.find((u) => u.id === (chosen.unitId || (chosen.unitIds || [])[0]));
          if (mover && !getUnitRule(mover)?.isAircraft) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' moves ' + mover.type + ' onto an iceberg at ' + chosen.toRow + ',' + chosen.toCol);
        }
        if (chosen.toRow !== undefined) stats.bergMovesOffered += 1;
      }
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: 'executeCpuAction ' + played.offline.error + ' on ' + chosen.type, picks, problems, stats };
      if (played.offline.error && !['end_phase', 'end_turn'].includes(chosen.type)) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': offline refuses ' + JSON.stringify(chosen) + ': ' + played.offline.error);
      applied = played.after;
      if (applied && played.sent) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: flagView(applied), action: chosen, person: isPerson, offLog: (applied.log || []).slice((state.log || []).length) });
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => problems.push('escort rule broken offline, ' + chosen.type + ': ' + b));
      if (applied) {
        applied.units.forEach((u) => {
          const was = state.units.find((x) => x.id === u.id);
          const advance = ['attack', 'move', 'move_convoy'].includes(chosen.type) && (applied.log || []).slice((state.log || []).length).some((l) => /troops took/.test(String(l)));
          if (!advance && was && was.movedThisTurn && !was.transportedByUnitId && !was.dockedOnCarrierId && was.owner === u.owner && was.turnKey === u.turnKey
            && (u.row !== was.row || u.col !== was.col) && !u.transportedByUnitId && !u.dockedOnCarrierId && applied.turn === state.turn && applied.activePlayer === state.activePlayer) {
            problems.push('offline, ' + JSON.stringify(chosen) + ' moved ' + u.id + ' again after its move was used up');
          }
        });
      }
      if (applied) {
        // Icebergs: same count; drift only when a turn starts, one square orthogonally, onto open sea only.
        const before = state.units.filter((u) => u.type === 'iceberg');
        const after = applied.units.filter((u) => u.type === 'iceberg');
        const tag = 'turn ' + state.turn + ' P' + me + ', ' + chosen.type + ': ';
        if (before.length !== after.length) problems.push(tag + 'icebergs ' + before.length + ' -> ' + after.length);
        const turnStarted = applied.turn !== state.turn || applied.activePlayer !== state.activePlayer;
        after.forEach((b) => {
          const was = before.find((x) => x.id === b.id);
          if (!was) { problems.push(tag + 'new iceberg ' + b.id); return; }
          const d = Math.abs(b.row - was.row) + Math.abs(b.col - was.col);
          if (!d) return;
          stats.drifts += 1;
          if (!turnStarted) problems.push(tag + 'iceberg ' + b.id + ' moved mid-turn');
          if (d > 1) problems.push(tag + 'iceberg ' + b.id + ' drifted ' + d + ' squares');
          if (applied.grid[b.row][b.col] !== 0) problems.push(tag + 'iceberg ' + b.id + ' drifted onto land');
          if ((applied.shipyards || []).some((y) => y.row === b.row && y.col === b.col)) problems.push(tag + 'iceberg drifted onto a yard');
          if ((applied.flags || []).some((f) => !f.carriedByUnitId && f.row === b.row && f.col === b.col)) problems.push(tag + 'iceberg drifted onto a loose flag');
        });
        const bergAt = new Set(after.map((b) => b.row + ',' + b.col));
        applied.units.forEach((u) => {
          if (u.type === 'iceberg' || u.dockedOnCarrierId || u.transportedByUnitId || !bergAt.has(u.row + ',' + u.col)) return;
          if (u.isAircraft || getUnitRule(u)?.isAircraft) return;
          problems.push(tag + 'P' + u.owner + ' ' + u.type + ' on an iceberg at ' + u.row + ',' + u.col);
        });
        stats.bergSteps += 1;
      }
      phaseActions += 1;
      if (isPerson) lastPerson = me;
      if (!applied || JSON.stringify(applied.units) === JSON.stringify(state.units) && applied.phase === state.phase && applied.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type)) {
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
    }
    return { picks, problems, stats, end: { turn: state.turn, winner: state.winner } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight;
  }
})()`), { settings, seed, levels, humans, cpus, seededSource, flagViewSource, STEPS, EVERY });

const failures = [...boardFailures];
const totals = { games: 0, picks: 0, drifts: 0, bergSteps: 0, personPicks: 0, cpuPicks: 0, wrongTried: 0, handovers: 0, renders: 0, drawnUnits: 0, hiddenChecked: 0, rounds: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = ['carrier_elimination', 'king_of_hill', 'domination', 'pirate_killer'][g % 4];
  const localPlayerCount = pick([2, 3, 3, 4, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  // Seat 1 is always a person (online it is the host); at least one other seat is a computer, and with 3+ fleets
  // at least two people, so turns hand over between people with a computer in between.
  let cpus;
  do { cpus = seats.filter((p) => p !== 1 && rand() < 0.5); } while (!cpus.length || (localPlayerCount > 2 && cpus.length === localPlayerCount - 1));
  const humans = seats.filter((p) => !cpus.includes(p));
  const boardLayoutMode = 'arctic';
  const settings = {
    objectiveMode,
    boardLayoutMode,
    islandDensity: ['scarce', 'normal', 'dense'][g % 3],
    weatherMode: ['foggy', 'stormy', 'foggy', 'clear'][Math.floor(g / 4) % 4],
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${settings.weatherMode}/${objectiveMode}/${boardLayoutMode}-${settings.islandDensity}/${localPlayerCount}p/${settings.localTeamMode} people ${humans.join(',')} computers ${cpus.map((p) => `${p}:L${levels[p]}`).join(',')} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  const roomInfo = await openRoom({ ...settings }, humans, cpus);
  const out = await playGame(settings, gameSeed, levels, humans, cpus);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  ['personPicks', 'cpuPicks', 'handovers', 'renders', 'drawnUnits', 'hiddenChecked', 'drifts', 'bergSteps'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
  if (out.end) totals.rounds.push(`${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
  for (const p of out.picks || []) {
    totals.picks += 1;
    const st = p.state;
    const seat = st.activePlayer;
    const where = `${label} turn ${st.turn} P${seat}${p.person ? '' : ' (computer)'}`;
    const owner = roomInfo.owner[seat];
    // 3a. Anyone else in the room sending the same message is refused and changes nothing.
    for (const other of people) {
      if (other === owner || !Object.values(roomInfo.owner).includes(other)) continue;
      totals.wrongTried += 1;
      const wrong = serverTry(roomInfo, st, p.sent, p.seed, other);
      if (!wrong.error || wrong.changed) failures.push(`${where}: online lets another person (${other.id}) send the ${p.person ? "person's" : "computer's"} ${describe(st, p.action)} (${p.sent[0]})`);
    }
    // 3b. The seat's own device, with the same dice: same board.
    const online = serverTry(roomInfo, st, p.sent, p.seed, owner);
    if (online.error) { failures.push(`${where}: online refuses ${describe(st, p.action)} (${p.sent[0]}): ${online.error}`); continue; }
    // Online seat 1's continent Marines wait for the host to place them; a computer seat masses its own: skip, as
    // cpu-fog-game-parity.mjs does.
    if ((p.offLog || []).some((l) => /massed/.test(String(l)))) continue;
    const ov = flagView(online.state);
    const diffs = Object.keys(p.view).filter((k) => JSON.stringify(p.view[k]) !== JSON.stringify(ov[k])).map((k) => {
      if (k !== 'units') return `${k}: offline ${JSON.stringify(p.view[k])} online ${JSON.stringify(ov[k])}`;
      const A = new Set(p.view.units.split(' ')); const B = new Set(ov.units.split(' '));
      return `units: offline only ${[...A].filter((x) => !B.has(x)).slice(0, 4).join(' ')} / online only ${[...B].filter((x) => !A.has(x)).slice(0, 4).join(' ')}`;
    });
    if (diffs.length) {
      failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}`);
      if (process.env.DEBUG) console.log('DEBUG online', JSON.stringify(online.state.log.slice(-6)), 'offline', JSON.stringify((p.offLog || []).slice(-6)));
    }
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}), sent from the wrong device ${totals.wrongTried}, hand-overs between people ${totals.handovers}, fog boards drawn and checked ${totals.renders} (${totals.drawnUnits} units drawn, ${totals.hiddenChecked} hidden enemy units not drawn); steps checked for icebergs ${totals.bergSteps}, iceberg drifts ${totals.drifts}; turns reached (winner) ${totals.rounds.join(' ')}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Arctic parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Arctic parity check passed.');
process.exit(0);
