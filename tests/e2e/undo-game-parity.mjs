// Rules audit: the Undo key over whole games, offline and online. A person may take back their last move (or a world
// map regroup) until they do anything else; the undo must put the board back exactly as it was before that move,
// and anything else (an attack, a special, a purchase, a landing, the end of the phase or turn, a computer's turn)
// takes it away. Whole games (people at random from what they see, leaning toward moving and often pressing Undo;
// computers their own picks; clear / fog / storm; carrier, Pirate Killer, King of the Hill, domination; open ocean,
// random, Strait and world map boards), every pick replayed online from the seat's own device with the same dice and
// the same undo the server would be holding. Checks, offline and online alike:
//  - after a person's move the Undo key is offered (none once the game is won), holding the board as it was before
//    that move; after anything else, or any computer's step, no undo is held and the server refuses `undo_last_move`;
//  - pressing Undo gives back exactly that board (units, aircraft actions, materials, islands, flags, mines, log);
//  - the online board matches offline after every pick, undos included.
// Run: node tests/e2e/undo-game-parity.mjs   ("Undo game parity check passed.")   GAMES=24 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests, createInitialGameState } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 16);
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
const people = [connect('ug-a', 9751, 'undo-host'), connect('ug-b', 9752, 'undo-guest-b'), connect('ug-c', 9753, 'undo-guest-c')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, humans, cpus) {
  roomCounter += 1;
  const seatModes = {};
  for (let p = 1; p <= settings.localPlayerCount; p += 1) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  const roomId = `undo${SEED}x${roomCounter}`;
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

const serverTry = (roomInfo, state, [event, payload], diceSeed, from, undo = null) => {
  const r = getRoomRecordForTests(roomInfo.id);
  const realRandom = Math.random;
  if (diceSeed !== undefined) Math.random = seeded(diceSeed);
  r.state = JSON.parse(JSON.stringify(state));
  r.state.seatModes = { ...roomInfo.seatModes };
  r.undoMoveState = undo ? Object.assign(JSON.parse(JSON.stringify(undo)), { seatModes: { ...roomInfo.seatModes } }) : null;
  r.undoMovePlayer = undo ? state.activePlayer : null;
  from.emitted.length = 0;
  const before = JSON.stringify(r.state);
  try { from.send(event, payload); } finally { Math.random = realRandom; }
  const error = from.emitted.find(([e]) => e === 'game_error');
  const now = getRoomRecordForTests(roomInfo.id);
  const changed = JSON.stringify(now.state) !== before;
  const held = now.undoMoveState ? JSON.stringify(now.undoMoveState) : null;
  if (error) return { error: error[1].message, changed, before, held };
  return changed ? { ok: true, state: now.state, before, held } : { error: '(nothing changed)', changed, before, held };
};

const flagViewSource = "(s) => ({ hill: JSON.stringify(Object.fromEntries(Object.entries(s.hillPoints || {}).filter((e) => e[1]))),"
  + " pirates: JSON.stringify(Object.fromEntries(Object.entries(s.piratePoints || {}).filter((e) => e[1]))),"
  + " banks: Object.keys(s.players || {}).filter((p) => s.players[p] && s.players[p].bank !== undefined).sort().map((p) => p + ':' + (s.players[p]?.bank ?? '') + ':' + (s.players[p]?.reinforcements || 0)).join(' '),"
  + " islands: (s.islands || []).map((i) => (i.owner || '-') + (i.hasDock ? 'd' : '') + (i.hasTower ? 't' : '')).join(','),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp + (u.carryingSealTeamId ? 's' : '') + (u.transportedByUnitId ? '<' + u.transportedByUnitId : '') + (u.dockedOnCarrierId ? '^' + u.dockedOnCarrierId : '') + (u.isAircraft ? '#' + (u.aircraftActionsUsed || 0) : '') + (u.movedThisTurn && !u.transportedByUnitId ? 'm' : '') + (u.hasActed ? 'a' : '') + (typeof u.remainingMove === 'number' ? 'r' + u.remainingMove : '')).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
// (A unit riding a transport leaves its moved mark out: see the backlog's world map marine item, found 2026-12-20.)
const flagView = eval(flagViewSource);
// What an undo must give back: the whole board but the seat modes (online seats read 'online', offline 'host').
// Left out: seat modes, ship names, the shot animations still to play (presentation, cleared as a board is sent), and
// the score tables and teams the server fills in when it loads a room (empty or derived from the settings).
const emptyish = (v) => v == null || (typeof v === 'object' && Object.values(v).every((x) => !x));
const stripBoard = (s) => { const c = typeof s === 'string' ? JSON.parse(s) : JSON.parse(JSON.stringify(s)); delete c.seatModes; delete c.usedShipNames;
  Object.keys(c).forEach((k) => { if (/^pending(Projectile|Hit|Miss|Flare)/.test(k)) delete c[k]; });
  delete c.teams;
  ['hillPoints', 'flagPoints', 'piratePoints'].forEach((k) => { if (c[k]) c[k] = Object.fromEntries(Object.entries(c[k]).filter((e) => e[1])); if (emptyish(c[k])) delete c[k]; }); c.units = (c.units || []).map((u) => { const x = { ...u }; delete x.shipName; delete x.name; return x; }); return c; };
const sameBoard = (a, b) => JSON.stringify(stripBoard(a)) === JSON.stringify(stripBoard(b));
const boardDiff = (a, b) => {
  const A = stripBoard(a); const B = stripBoard(b);
  return Object.keys({ ...A, ...B }).filter((k) => k !== 'seatModes' && JSON.stringify(A[k]) !== JSON.stringify(B[k])).slice(0, 6).join(',');
};
const { server, url } = await startTestServer(Number(process.env.PORT || 3283));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
if (process.env.DEBUG) { page.on('framenavigated', (f) => console.log('NAV', f.url())); page.on('crash', () => console.log('CRASH')); page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); }); }
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// One mixed game played offline: people's seats pick at random from what they can see (leaning toward moves, and
// pressing Undo after many of them), computer seats pick their own. Returns every pick, with the undo the device
// held before and after it, and the message it sends online.
const playGame = (settings, seed, levels, humans, cpus) => page.evaluate(({ settings, seed, levels, humans, cpus, seededSource, flagViewSource, STEPS }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const humans = ${JSON.stringify(humans)};
  const cpus = ${JSON.stringify(cpus)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers,
    sight: lastLocalSightSeat, undo: localUndoMoveState };
  const rnd = (${seededSource})(${seed});
  let toast = null; let applied = null; let sent = null;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  // What goes back to node: the board with its log cut short (whole games' boards add up).
  const trim = (s) => Object.assign(clone(s), { log: (s.log || []).slice(-12) });
  const flagView = ${flagViewSource};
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
  const UNDOABLE = ['move', 'move_convoy', 'fortify'];
  const problems = [];
  const stats = { personPicks: 0, cpuPicks: 0, moves: 0, offered: 0, undos: 0, undoAfterMine: 0, undoAfterCapture: 0, undoAfterEmbark: 0, secondMoves: 0, cleared: {} };
  showToast = (m) => { toast = m; };
  setReportMessage = () => {};
  renderGame = () => {};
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
    localUndoMoveState = null;
    const picks = [];
    let phaseActions = 0; let lastKey = '';
    // Plays one action as the device does (the undo it held carried in), then once more as an online device to read
    // the message it would send.
    const runOne = (base, action, diceSeed, held) => {
      currentGameState = clone(base);
      localUndoMoveState = held ? clone(held) : null;
      toast = null; applied = null;
      let offline;
      try {
        if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
        (/helicopter$/.test(action.type) ? executeContextAction : executeCpuAction)(action);
        offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; } finally { Math.random = rnd; }
      const after = applied ? clone(applied) : null;
      const undoAfter = localUndoMoveState ? clone(localUndoMoveState) : null;
      const offered = after ? canShowUndoMoveButton(after) : false;
      currentGameState = clone(base);
      sent = null;
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      try { (/helicopter$/.test(action.type) ? executeContextAction : executeCpuAction)(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      localUndoMoveState = undoAfter;
      return { action, offline, sent, after, undoAfter, offered };
    };
    // As the real one: a step that doesn't keep the undo takes it away.
    applyLocalResolvedState = (s, options = {}) => { if (!options.preserveUndoMove) clearLocalUndoMove(); applied = s; };
    applyGameState = (s) => { applied = s; };
    let held = null;
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      const isPerson = humans.includes(me);
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      const tag = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' ';
      localPlayerNumber = me;
      currentGameState = clone(state);
      // A person who holds an undo presses it about half the time.
      if (isPerson && held && rnd() < 0.5) {
        currentGameState = clone(state);
        localUndoMoveState = clone(held);
        applied = null;
        undoMoveButton.classList.remove('hidden');
        undoMoveButton.disabled = false;
        undoMoveButton.click();
        if (!applied) { problems.push(tag + 'pressed Undo but nothing happened'); held = null; continue; }
        const undone = clone(applied);
        if (JSON.stringify(undone) !== JSON.stringify(held)) problems.push(tag + 'Undo did not give back the board before the move (' + Object.keys(undone).filter((k) => JSON.stringify(undone[k]) !== JSON.stringify(held[k])).join(',') + ')');
        if (localUndoMoveState) problems.push(tag + 'still holds an undo after pressing Undo');
        picks.push({ state: trim(state), sent: ['undo_last_move', {}], held: trim(held), action: { type: 'undo' }, person: true });
        stats.undos += 1;
        const lastLog = (state.log || []).slice(-4).join(' ');
        if (/mine/i.test(lastLog)) stats.undoAfterMine += 1;
        if (/captur|took/i.test(lastLog)) stats.undoAfterCapture += 1;
        if (state.units.some((u) => u.transportedByUnitId || u.dockedOnCarrierId) && /embark|aboard|board/i.test(lastLog)) stats.undoAfterEmbark += 1;
        state = undone; held = null; phaseActions += 1;
        continue;
      }
      const hidden = hiddenFrom(state, getTeamMembersForOwner(state, me));
      let chosen;
      if (isPerson) {
        const view = Object.assign(clone(state), { units: clone(state).units.filter((u) => !hidden.has(u.id)) });
        const listed = [];
        getLegalActions(view, me).forEach((a) => {
          if (['end_phase', 'end_turn'].includes(a.type)) return;
          const r = resolveCpuFogMove(state, a);
          if (r) listed.push(r);
        });
        const moves = listed.filter((a) => UNDOABLE.includes(a.type));
        const others = listed.filter((a) => !UNDOABLE.includes(a.type));
        const done = phaseActions >= 9 || !listed.length || rnd() < 0.07;
        chosen = done ? { type: state.phase === 'build' ? 'end_turn' : 'end_phase' }
          : moves.length && rnd() < 0.6 ? moves[Math.floor(rnd() * moves.length)]
          : others.length ? others[Math.floor(rnd() * others.length)] : listed[Math.floor(rnd() * listed.length)];
        stats.personPicks += 1;
        if (held && UNDOABLE.includes(chosen.type)) stats.secondMoves += 1;
      } else {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
      }
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed, held);
      if (String(played.offline.error || '').startsWith('threw')) return { error: 'executeCpuAction ' + played.offline.error + ' on ' + chosen.type, picks, problems, stats };
      if (played.after) {
        const undoable = isPerson && UNDOABLE.includes(chosen.type);
        if (undoable) stats.moves += 1;
        if (undoable && !played.after.winner) {
          if (!played.undoAfter) problems.push(tag + 'no undo after a ' + chosen.type);
          else if (JSON.stringify(played.undoAfter) !== JSON.stringify(state)) problems.push(tag + 'the undo after a ' + chosen.type + ' holds a different board from before it');
          if (!played.offered) problems.push(tag + 'Undo key not offered after a ' + chosen.type);
          else stats.offered += 1;
        } else if (undoable && played.after.winner) {
          if (played.offered) problems.push(tag + 'Undo key offered after a move that won the game');
        } else {
          if (played.undoAfter) problems.push(tag + (isPerson ? '' : 'computer ') + chosen.type + ' left an undo held' + (held ? ' (the earlier move could be taken back)' : ''));
          if (played.offered) problems.push(tag + 'Undo key offered after ' + chosen.type);
          if (held) stats.cleared[chosen.type] = (stats.cleared[chosen.type] || 0) + 1;
        }
      }
      if (played.after && played.sent) picks.push({ state: trim(state), sent: played.sent, seed: diceSeed, view: flagView(played.after), undoBefore: held ? trim(held) : null, undoAfter: Boolean(played.undoAfter), action: chosen, person: isPerson, offLog: (played.after.log || []).slice((state.log || []).length) });
      phaseActions += 1;
      if (!played.after || (JSON.stringify(played.after.units) === JSON.stringify(state.units) && played.after.phase === state.phase && played.after.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type))) {
        if (played.after) { state = clone(played.after); held = played.undoAfter; continue; }
        currentGameState = clone(state); applied = null;
        localUndoMoveState = held ? clone(held) : null;
        applyLocalEndTurn();
        if (applied && localUndoMoveState) problems.push(tag + 'ending the turn left an undo held');
        if (applied) { state = clone(applied); held = null; }
        continue;
      }
      state = clone(played.after);
      held = played.undoAfter;
    }
    return { picks, problems, stats, end: { turn: state.turn, winner: state.winner } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight; localUndoMoveState = real.undo;
  }
})()`), { settings, seed, levels, humans, cpus, seededSource, flagViewSource, STEPS });

const failures = [];
const totals = { games: 0, picks: 0, personPicks: 0, cpuPicks: 0, moves: 0, offered: 0, undos: 0, undoAfterMine: 0, undoAfterCapture: 0, undoAfterEmbark: 0, secondMoves: 0, cleared: {}, onlineUndos: 0, onlineRefused: 0, rounds: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
const diffViews = (a, b) => Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => {
  if (k !== 'units') return `${k}: offline ${JSON.stringify(a[k])} online ${JSON.stringify(b[k])}`;
  const A = new Set(a.units.split(' ')); const B = new Set(b.units.split(' '));
  return `units: offline only ${[...A].filter((x) => !B.has(x)).slice(0, 4).join(' ')} / online only ${[...B].filter((x) => !A.has(x)).slice(0, 4).join(' ')}`;
});
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = ['carrier_elimination', 'pirate_killer', 'king_of_hill', 'domination'][g % 4];
  const localPlayerCount = pick([2, 3, 3, 4, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  let cpus;
  do { cpus = seats.filter((p) => p !== 1 && rand() < 0.5); } while (!cpus.length || (localPlayerCount > 2 && cpus.length === localPlayerCount - 1));
  const humans = seats.filter((p) => !cpus.includes(p));
  const boardLayoutMode = ['open_ocean', 'random', 'strait', 'world_map'][Math.floor(g / 2) % 4];
  const settings = {
    objectiveMode: boardLayoutMode === 'world_map' ? 'carrier_elimination' : objectiveMode,
    boardLayoutMode,
    islandDensity: ['scarce', 'normal', 'normal'][g % 3],
    weatherMode: ['foggy', 'stormy', 'clear', 'foggy'][g % 4],
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${settings.weatherMode}/${settings.objectiveMode}/${boardLayoutMode}-${settings.islandDensity}/${localPlayerCount}p/${settings.localTeamMode} people ${humans.join(',')} computers ${cpus.map((p) => `${p}:L${levels[p]}`).join(',')} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  const roomInfo = await openRoom({ ...settings }, humans, cpus);
  const out = await playGame(settings, gameSeed, levels, humans, cpus);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  ['personPicks', 'cpuPicks', 'moves', 'offered', 'undos', 'undoAfterMine', 'undoAfterCapture', 'undoAfterEmbark', 'secondMoves'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
  Object.entries(out.stats?.cleared || {}).forEach(([k, n]) => { totals.cleared[k] = (totals.cleared[k] || 0) + n; });
  if (out.end) totals.rounds.push(`${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
  for (const p of out.picks || []) {
    totals.picks += 1;
    const st = p.state;
    const seat = st.activePlayer;
    const where = `${label} turn ${st.turn} P${seat}${p.person ? '' : ' (computer)'}`;
    const owner = roomInfo.owner[seat];
    if (p.action.type === 'undo') {
      // Online, the seat's own device presses Undo while the server holds the same undo: the same board comes back.
      const online = serverTry(roomInfo, st, p.sent, undefined, owner, p.held);
      totals.onlineUndos += 1;
      if (online.error) { failures.push(`${where}: online refuses Undo after a move: ${online.error}`); continue; }
      if (!sameBoard(online.state, p.held)) failures.push(`${where}: online Undo gives back a different board (${boardDiff(online.state, p.held)})`);
      if (online.held) failures.push(`${where}: online still holds an undo after Undo`);
      // Anyone else's Undo is refused.
      for (const other of people) {
        if (other === owner || !Object.values(roomInfo.owner).includes(other)) continue;
        const wrong = serverTry(roomInfo, st, p.sent, undefined, other, p.held);
        if (!wrong.error || wrong.changed) failures.push(`${where}: online lets another person (${other.id}) undo P${seat}'s move`);
      }
      continue;
    }
    // The seat's own device, the server holding the undo the device held, with the same dice: same board, same undo.
    const online = serverTry(roomInfo, st, p.sent, p.seed, owner, p.undoBefore);
    if (online.error) { failures.push(`${where}: online refuses ${describe(st, p.action)} (${p.sent[0]}): ${online.error}`); continue; }
    if ((p.offLog || []).some((l) => /massed/.test(String(l)))) continue;
    const diffs = diffViews(p.view, flagView(online.state));
    if (diffs.length) failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}`);
    if (Boolean(online.held) !== Boolean(p.undoAfter)) {
      failures.push(`${where}: after ${describe(st, p.action)} (${p.sent[0]}) offline ${p.undoAfter ? 'holds' : 'holds no'} undo, online ${online.held ? 'holds' : 'holds no'} undo${p.undoBefore ? ' (a move before it)' : ''}`);
    } else if (online.held && !sameBoard(online.held, online.before)) {
      failures.push(`${where}: online's undo after ${describe(st, p.action)} holds a different board from before it (${boardDiff(online.held, online.before)})`);
      if (process.env.DEBUG) { const A = stripBoard(online.held); const B = stripBoard(online.before); console.log('DIFF', boardDiff(A, B).split(',').map((k) => k + ' ' + JSON.stringify(A[k]) + ' / ' + JSON.stringify(B[k])).join(' ; ').slice(0, 400)); }
    }
    // With no undo held, Undo is refused online and changes nothing.
    if (!online.held && p.person && !online.state.winner) {
      const r = getRoomRecordForTests(roomInfo.id);
      const snap = JSON.stringify(r.state);
      owner.emitted.length = 0;
      owner.send('undo_last_move', {});
      totals.onlineRefused += 1;
      if (!owner.emitted.some(([e]) => e === 'game_error') || JSON.stringify(r.state) !== snap) failures.push(`${where}: online takes Undo after ${describe(st, p.action)} (${p.sent[0]})`);
    }
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}); people's moves ${totals.moves} (Undo offered ${totals.offered}, a second move on top ${totals.secondMoves}); Undo pressed ${totals.undos} (after a mine ${totals.undoAfterMine}, a capture ${totals.undoAfterCapture}, boarding ${totals.undoAfterEmbark}), replayed online ${totals.onlineUndos}; undo taken away by ${JSON.stringify(totals.cleared)}; Undo refused online with none held ${totals.onlineRefused}; turns reached (winner) ${totals.rounds.join(' ')}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Undo game parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Undo game parity check passed.');
