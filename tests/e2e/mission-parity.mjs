// Rules audit: the training missions and the Operation Trident campaign (07a-scenarios.js), offline and online.
// Every mission in each way it can be played (solo; co-op on this device; co-op online, where the second
// commander joins the room), built from the mission's own settings (getMissionSettings) as the Training
// picker starts it. Checked:
//  1. nobody has won before a shot is fired (Wolfpack's boats have no carrier by design); the opening board: offline (createInitialLocalGameState) and online (createInitialGameState in
//     server/roomManager.ts, from the settings the app sends when it opens a co-op room) with the same seeded
//     dice give the same islands, fleets on the same squares with the same hit points, banks, shipyards, teams,
//     wave settings, first player and grid; and the mission's own setup took: its mission id, the replaced
//     fleets, the reinforcements, the forward (damaged) scouts, the bonus money, every ship on water and no
//     square shared by two sides;
//  2. the mission played through: people's seats pick at random from what they can see, computer seats and
//     wave fleets pick their own; every pick is sent online from the device that owns the seat (the
//     wingman from their own device in co-op online) and must leave the same board with the same dice; the
//     same message from anyone else in the room is refused;
//  3. offline: the fair view, no attack on your own side, the escort rule, a used-up move never comes back.
// Run: node tests/e2e/mission-parity.mjs   ("Mission parity check passed.")   ROUNDS=2 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests, createInitialGameState } = require(`${ROOT}/server/roomManager.ts`);
const { updateWinner: serverUpdateWinner } = require(`${ROOT}/server/gameEngine.ts`);

const ROUNDS = Number(process.env.ROUNDS || 2);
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
const people = [connect('mp-a', 9711, 'mission-host'), connect('mp-b', 9712, 'mission-wingman'), connect('mp-c', 9713, 'mission-watcher')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, humans, cpus) {
  roomCounter += 1;
  const seatModes = { ...settings.seatModes };
  const roomId = `mission${SEED}x${roomCounter}`;
  people[0].emitted.length = 0;
  people[0].send('join_room', { roomId: '', settings: { ...settings, seatModes } });
  await tick();
  const err0 = people[0].emitted.find(([e]) => e === 'game_error');
  if (err0) throw new Error(`Host could not open a room: ${err0[1].message}`);
  const ready = people[0].emitted.find(([, p]) => p?.roomId);
  const id = String(ready?.[1]?.roomId || people[0].joined.last || '');
  if (!getRoomRecordForTests(id)) throw new Error(`No online room was created for ${roomId}: ${id} ${JSON.stringify(people[0].emitted.map((e) => e[0]))} ${[...io.rooms].join(',')}`);
  // Online seats go to whoever joins next, lowest seat first.
  // The host's device plays seat 1, the computer seats and the wave fleets; the wingman plays their own seat.
  const owner = new Proxy({ 1: people[0] }, { get: (t, k) => (k in t ? t[k] : people[0]) });
  const guests = humans.filter((p) => seatModes[p] === 'online').sort((a, b) => a - b);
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
const { server, url } = await startTestServer(Number(process.env.PORT || 3258));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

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
  const stats = { personPicks: 0, cpuPicks: 0, handovers: 0, renders: 0, hiddenOnRender: 0, drawnUnits: 0, hiddenChecked: 0 };
  showToast = (m) => { toast = m; };
  setReportMessage = () => {};
  try {
    Math.random = rnd;
    const normalized = normalizeGameSetupSettings(settings);
    gameSetupSettings = normalized;
    let state = clone(createInitialLocalGameState(normalized));
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, humans.includes(Number(p)) ? 'host' : 'cpu']));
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

const failures = [];
const totals = { games: 0, picks: 0, personPicks: 0, cpuPicks: 0, wrongTried: 0, handovers: 0, renders: 0, drawnUnits: 0, hiddenChecked: 0, rounds: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
// The parts of a starting state that decide how the game plays.
const summarize = (state) => {
  const seats = Object.keys(state.players || {}).map(Number).filter((p) => (state.units || []).some((u) => u.owner === p) || (state.players[p]?.bank ?? 0) > 0).sort();
  const sortBy = (list, key) => [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return {
    turn: state.turn,
    activePlayer: state.activePlayer,
    firstPlayer: state.firstPlayer,
    phase: state.phase,
    objectiveMode: state.objectiveMode,
    campaignMission: state.campaignMission ?? null,
    weatherMode: state.weatherMode,
    winRules: state.winRules,
    gauntletRound: state.gauntletRound ?? null,
    gauntletFriendlyPlayers: state.gauntletFriendlyPlayers ?? null,
    gauntletEnemyPlayers: state.gauntletEnemyPlayers ?? null,
    zombiePlayers: state.zombiePlayers || [],
    teams: Object.fromEntries(Object.entries(state.teams || {}).filter(([p]) => seats.includes(Number(p)))),
    banks: Object.fromEntries(seats.map((p) => [p, state.players[p]?.bank ?? 0])),
    grid: (state.grid || []).map((row) => row.join('')).join('/'),
    islands: sortBy((state.islands || []).map((i) => ({ at: `${i.row},${i.col}`, value: i.value, owner: i.owner ?? null, dock: !!i.hasDock, tower: !!i.hasTower, stored: i.storedResources || 0, cells: (i.cells || []).map((c) => `${c.row},${c.col}`).sort().join(' '), frozen: !!i.isFrozen, rocky: !!i.isRocky, fort: !!i.isFortified, town: !!i.isHarborTown, territory: i.territoryId ?? null })), (i) => i.at),
    units: sortBy((state.units || []).map((u) => ({ key: `${u.owner}:${u.type}@${u.row},${u.col}`, hp: u.hp, maxHp: u.maxHp, carrier: u.dockedOnCarrierId ? 'docked' : '', carried: u.transportedByUnitId ? 'carried' : '', submerged: !!u.submerged, loaded: [u.torpedoLoaded, u.tomahawkLoaded, u.mineCount ?? null].join('/') })), (u) => `${u.key}|${u.carrier}|${u.carried}|${u.hp}`),
    shipyards: sortBy((state.shipyards || []).map((y) => `${y.player}@${y.row},${y.col}`), (y) => y),
    flags: sortBy((state.flags || []).map((f) => `${f.owner ?? f.player ?? ''}@${f.row},${f.col}${f.carrierId ? ' carried' : ''}`), (f) => f),
    hill: state.hill ? `${state.hill.row},${state.hill.col}/${state.hill.pointsToWin}` : null,
    hillPoints: Object.fromEntries(seats.map((p) => [p, state.hillPoints?.[p] ?? 0])),
    flagPoints: Object.fromEntries(seats.map((p) => [p, state.flagPoints?.[p] ?? 0])),
    sailboats: (state.decorativeSailboats || []).length,
    log: state.log || [],
  };
};

const diffStates = (a, b, path = '') => {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return [`${path}: client ${a.length} items, server ${b.length} items`];
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => diffStates(a[key], b[key], `${path}.${key}`));
  }
  return [`${path}: client ${JSON.stringify(a)?.slice(0, 160)} / server ${JSON.stringify(b)?.slice(0, 160)}`];
};


// The mission's own setup took (scenarioSetup: fleets, reinforcements, forward scouts, bonus money).
const missionProblems = (state, settings, missionId) => {
  const problems = [];
  const setup = settings.scenarioSetup || {};
  if (state.campaignMission !== missionId) problems.push(`campaignMission is ${state.campaignMission}, expected ${missionId}`);
  const live = state.units.filter((u) => !u.dockedOnCarrierId && !u.transportedByUnitId);
  const structures = new Set(['dock', 'tower', 'flag_bridge', 'iceberg']);
  Object.entries(setup.fleets || {}).forEach(([p, types]) => {
    const extra = (setup.reinforcements || []).filter((r) => r.owner === Number(p)).flatMap((r) => r.types);
    const want = [...types, ...extra].sort().join(',');
    const have = live.filter((u) => u.owner === Number(p) && !structures.has(u.type)).map((u) => u.type).sort().join(',');
    if (want !== have) problems.push(`player ${p}'s fleet is ${have}, the mission gives ${want}`);
  });
  (setup.reinforcements || []).forEach(({ owner, types }) => {
    if (setup.fleets?.[owner]) return;
    types.forEach((type) => { if (!live.some((u) => u.owner === owner && u.type === type)) problems.push(`player ${owner} has no ${type} reinforcement`); });
  });
  (setup.forward || []).forEach(({ owner, type, hp }) => {
    const scout = live.find((u) => u.owner === owner && u.type === type && (!hp || u.hp === hp));
    if (!scout) problems.push(`player ${owner}'s forward ${type}${hp ? ` at ${hp} hp` : ''} is missing`);
  });
  const owners = new Map();
  live.forEach((u) => {
    if (u.owner === 'neutral' || structures.has(u.type)) return;
    if (state.grid?.[u.row]?.[u.col] !== 0 && !['infantry', 'tank', 'artillery', 'marine', 'troops', 'army'].includes(u.type)) problems.push(`P${u.owner} ${u.type} starts off the water at ${u.row},${u.col}`);
    const key = `${u.row},${u.col}`;
    const seen = owners.get(key);
    if (seen != null && seen !== u.owner && !(state.teams?.[seen] != null && state.teams[seen] === state.teams[u.owner])) problems.push(`two sides start on ${key} (P${seen} and P${u.owner})`);
    owners.set(key, u.owner);
  });
  return problems;
};

const missions = await page.evaluate(() => window.__nw.run(`ALL_MISSIONS.map((m) => ({ id: m.id, coop: Boolean(m.coop),
  settings: { solo: getMissionSettings(m, 'solo'), 'coop-local': getMissionSettings(m, 'coop-local'), 'coop-online': getMissionSettings(m, 'coop-online') } }))`));
const opening = { boards: 0 };
const realRandom = Math.random;
let g = -1;
for (let round = 0; round < ROUNDS; round += 1) for (const mission of missions) for (const mode of ['solo', 'coop-local', 'coop-online']) {
  if (mode !== 'solo' && !mission.coop) continue;
  g += 1;
  // As startScenario does: the mission's settings with player 1 moving first.
  const settings = { ...mission.settings[mode], firstPlayer: 1 };
  const seatModes = settings.seatModes || { 1: 'host' };
  const seats = Object.keys(seatModes).map(Number);
  const humans = seats.filter((p) => seatModes[p] !== 'cpu');
  const cpus = seats.filter((p) => seatModes[p] === 'cpu');
  const levels = { 1: 2, 2: 2, 3: 2, 4: 2 };
  const label = `${mission.id} ${mode} (${settings.objectiveMode}/${settings.boardLayoutMode}/${settings.weatherMode}) people ${humans.join(',')} computers ${cpus.join(',') || '-'} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  // 1. The opening board, offline and online, with the same dice.
  const setupSeed = Math.floor(rand() * 1e9);
  const { client, normalized, openingWinner } = await page.evaluate(({ settings, seed, seededSource }) => window.__nw.run(`(() => {
    const realRandom = Math.random;
    const normalized = normalizeGameSetupSettings(${JSON.stringify(settings)});
    const saved = gameSetupSettings;
    gameSetupSettings = normalized;
    Math.random = (${seededSource})(${seed});
    try { const client = JSON.parse(JSON.stringify(createInitialLocalGameState(normalized))); const probe = JSON.parse(JSON.stringify(client)); updateWinner(probe); return { client, normalized: JSON.parse(JSON.stringify(normalized)), openingWinner: probe.winner || null }; }
    finally { Math.random = realRandom; gameSetupSettings = saved; }
  })()`), { settings, seed: setupSeed, seededSource });
  Math.random = seeded(setupSeed);
  let onlineStart;
  try { onlineStart = createInitialGameState(JSON.parse(JSON.stringify(normalized))); } finally { Math.random = realRandom; }
  opening.boards += 1;
  // Nobody has won before a shot is fired (Wolfpack's fleet has no carrier by design).
  const probe = JSON.parse(JSON.stringify(onlineStart)); serverUpdateWinner(probe);
  if (openingWinner) failures.push(`${label} (offline): the opening board is already won by P${openingWinner}`);
  if (probe.winner) failures.push(`${label} (online): the opening board is already won by P${probe.winner}`);
  diffStates(summarize(client), summarize(onlineStart)).slice(0, 6).forEach((d) => failures.push(`${label}: opening board differs ${d}`));
  missionProblems(client, normalized, mission.id).forEach((p) => failures.push(`${label} (offline): ${p}`));
  missionProblems(onlineStart, normalized, mission.id).forEach((p) => failures.push(`${label} (online): ${p}`));
  const roomInfo = await openRoom({ ...settings }, humans, cpus);
  const out = await playGame(settings, gameSeed, levels, humans, cpus);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  ['personPicks', 'cpuPicks', 'handovers', 'renders', 'drawnUnits', 'hiddenChecked'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
  if (out.end) totals.rounds.push(`${process.env.VERBOSE ? label.split(' ').slice(0, 2).join(' ') + '=' : ''}${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
  for (const p of out.picks || []) {
    totals.picks += 1;
    const st = p.state;
    const seat = st.activePlayer;
    const where = `${label} turn ${st.turn} P${seat}${p.person ? '' : ' (computer)'}`;
    const owner = roomInfo.owner[seat];
    // 3a. Anyone else in the room sending the same message is refused and changes nothing.
    for (const other of people) {
      if (other === owner || ![people[0], ...Object.values(roomInfo.owner)].includes(other)) continue;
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
console.log(`Opening boards ${opening.boards}. Missions played ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}), sent from the wrong device ${totals.wrongTried}, hand-overs between people ${totals.handovers}, fog boards drawn and checked ${totals.renders} (${totals.drawnUnits} units drawn, ${totals.hiddenChecked} hidden enemy units not drawn); turns reached (winner) ${totals.rounds.join(' ')}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Mission parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Mission parity check passed.');
process.exit(0);
