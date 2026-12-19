// Rules audit: Capture the Flag and Smear the Engineer played by people, offline and online. Games start from
// the lobby's own settings (2-4 fleets, free-for-all and team games, clear and fog, four maps), seat 1 always a
// person, the other seats people or computers. A person's moves go through the real tap path: a unit (or a whole
// stack, as the stack picker offers it) is selected and a square tapped (`handleTileClick`, with the squares the
// board offers, `getSelectionModel().validMoveKeys`), leaning towards loose flags and, with a flag aboard, home
// yards, so flags are picked up, carried, dropped, returned and won with by people. Other picks (attacks,
// specials, end of phase) come from what that side can see. Checked:
//  1. every pick is sent online from the seat's own device (the tap sends what it sends online) and must leave
//     the same flags (where each is, who carries it), flag points, units, turn and winner as offline, with the
//     same dice; the same message from anyone else in the room is refused and changes nothing;
//  2. offline: a carried flag sits on its carrier's square and the carrier knows it; a CTF game is only won by
//     bringing an enemy flag to one of your side's yards, a Smear game by 5 flag points; no attack on your own
//     side; the escort rule; a used-up move never comes back; a tap the board offers is never refused.
// Run: node tests/e2e/flag-people-parity.mjs   ("People flag parity check passed.")   GAMES=24 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 16);
const STEPS = Number(process.env.STEPS || 900);
const EVERY = Number(process.env.EVERY || 10);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 6151);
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
const people = [connect('fp-a', 9621, 'flag-host'), connect('fp-b', 9622, 'flag-guest-b'), connect('fp-c', 9623, 'flag-guest-c'), connect('fp-d', 9624, 'flag-guest-d')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, humans, cpus) {
  roomCounter += 1;
  const seatModes = {};
  for (let p = 1; p <= settings.localPlayerCount; p += 1) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  const roomId = `flagp${SEED}x${roomCounter}`;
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

const flagViewSource = "(s) => ({ flags: (s.flags || []).map((f) => f.owner + '@' + f.row + ',' + f.col + (f.carriedByUnitId ? ' by ' + f.carriedByUnitId : '')).sort().join(' '),"
  + " carriers: s.units.filter((u) => u.carryingFlagOwner).map((u) => u.id + ':' + u.carryingFlagOwner).sort().join(' '),"
  + " points: JSON.stringify(Object.fromEntries(Object.entries(s.flagPoints || {}).filter((e) => e[1]))),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp + (u.transportedByUnitId ? '>' + u.transportedByUnitId : '')).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3261));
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
    sight: lastLocalSightSeat, socket, lost: connectionWasLost };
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
  const stats = { personPicks: 0, cpuPicks: 0, handovers: 0, renders: 0, hiddenOnRender: 0, drawnUnits: 0, hiddenChecked: 0, taps: 0, pickups: 0, personPickups: 0, drops: 0, returns: 0, points: 0, wins: 0, personWins: 0, territoryWins: 0 };
  const checkFlags = (s, why) => {
    (s.flags || []).forEach((f) => {
      if (!f.carriedByUnitId) return;
      const u = s.units.find((x) => x.id === f.carriedByUnitId);
      if (!u) problems.push(why + ': flag ' + f.owner + ' carried by a unit that is gone');
      else if (u.row !== f.row || u.col !== f.col) problems.push(why + ': flag ' + f.owner + ' at ' + f.row + ',' + f.col + ' but its carrier ' + u.type + ' is at ' + u.row + ',' + u.col);
      else if (String(u.carryingFlagOwner) !== String(f.owner)) problems.push(why + ': flag ' + f.owner + ' carrier ' + u.type + ' thinks it carries ' + u.carryingFlagOwner);
    });
    s.units.forEach((u) => {
      if (u.carryingFlagOwner && !(s.flags || []).some((f) => f.carriedByUnitId === u.id)) problems.push(why + ': ' + u.type + ' carries flag ' + u.carryingFlagOwner + ' but no flag names it');
    });
  };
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
    // A person's tap: select the unit (or the stack's group), then tap the square, as on the board.
    const doTap = (action) => {
      selectedUnitId = action.unitIds ? null : action.unitId;
      selectedConvoyUnitIds = action.unitIds ? action.unitIds.slice() : null;
      pendingSpecialWeaponAction = null; pendingBuildPlacementUnitType = null;
      handleTileClick(action.tapRow, action.tapCol);
      selectedUnitId = null; selectedConvoyUnitIds = null;
    };
    const dist = (a, b) => Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
    // The taps a person has: each own unit that can move (a sample of them), and each stack the picker lets
    // move as one, to each square the board lights up. Scored by how close it ends to that unit's flag goal.
    const tapChoices = (s, me) => {
      currentGameState = clone(s); localPlayerNumber = me;
      const out = [];
      const goalsFor = (u) => {
        if (u && u.carryingFlagOwner) return isCaptureFlagMode(s) ? (s.shipyards || []).filter((y) => areOwnersAllied(s, y.player, me)) : [];
        return (s.flags || []).filter((f) => !f.carriedByUnitId && !(areOwnersAllied(s, f.owner, me) && f.row === f.homeRow && f.col === f.homeCol));
      };
      const addFor = (unitId, unitIds) => {
        selectedUnitId = unitIds ? null : unitId; selectedConvoyUnitIds = unitIds || null;
        let keys = [];
        try { keys = [...getSelectionModel(currentGameState).validMoveKeys]; } catch (e) { problems.push('getSelectionModel threw: ' + e.message); }
        selectedUnitId = null; selectedConvoyUnitIds = null;
        const lead = s.units.find((u) => u.id === (unitIds ? unitIds[0] : unitId));
        const goals = unitIds ? goalsFor(null) : goalsFor(lead);
        keys.forEach((k) => {
          const [r, c] = k.split(',').map(Number);
          const score = goals.length ? Math.min(...goals.map((g) => dist(g, { row: r, col: c }))) : 50 + rnd();
          out.push(Object.assign({ type: 'tap', tapRow: r, tapCol: c, score: score + rnd() * 0.5 }, unitIds ? { unitIds } : { unitId }));
        });
      };
      const own = s.units.filter((u) => u.owner === me && u.hp > 0 && u.type !== 'flag_bridge' && !u.transportedByUnitId && !getUnitRule(u).isStructure);
      own.map((u) => [rnd(), u]).sort((a, b) => a[0] - b[0]).slice(0, 8).forEach(([, u]) => addFor(u.id));
      own.filter((u) => u.carryingFlagOwner).forEach((u) => addFor(u.id));
      const tiles = {};
      own.filter((u) => !u.dockedOnCarrierId).forEach((u) => { (tiles[u.row + ',' + u.col] ||= []).push(u); });
      Object.values(tiles).forEach((group) => {
        if (group.length < 2 || rnd() < 0.5) return;
        const surface = group.filter((u) => !u.isAircraft);
        const max = currentConfig?.maxUnitsPerTile;
        if (typeof max !== 'number' || surface.length > max || group.some((u) => isUnitFullySpent(u))) return;
        if (group.some((u) => u.carryingFlagOwner || (hasSealMarker(u, s) && u.type !== 'swcc'))) return;
        addFor(null, group.map((u) => u.id));
      });
      return out;
    };
    const exec = (action) => (action.type === 'tap' ? doTap(action) : executeCpuAction(action));
    const runOne = (base, action, diceSeed) => {
      currentGameState = clone(base);
      toast = null; applied = null;
      let offline;
      try {
        if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
        exec(action);
        offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; } finally { Math.random = rnd; }
      const after = applied ? clone(applied) : null;
      currentGameState = clone(base);
      sent = null;
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      socket = { connected: true, emit: () => {} }; connectionWasLost = false;
      try { exec(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; socket = real.socket; connectionWasLost = real.lost; }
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
        const taps = state.phase === 'action' ? tapChoices(state, me) : [];
        const done = phaseActions >= 10 || (!listed.length && !taps.length) || rnd() < 0.06;
        if (done) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        else if (taps.length && (rnd() < 0.8 || !listed.length)) {
          // Lean towards the flags: the tap that gets a unit closest to its goal, often; any tap the board offers, otherwise.
          const best = taps.slice().sort((a, b) => a.score - b.score)[0];
          chosen = rnd() < 0.8 ? best : taps[Math.floor(rnd() * taps.length)];
          stats.taps += 1;
        } else chosen = (attacks.length && rnd() < 0.5 ? attacks[Math.floor(rnd() * attacks.length)] : listed[Math.floor(rnd() * listed.length)]);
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
      if (played.offline.error && !['end_phase', 'end_turn'].includes(chosen.type) && !(chosen.type === 'tap' && /blocked/.test(played.offline.error))) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': offline refuses ' + JSON.stringify(chosen) + ': ' + played.offline.error);
      applied = played.after;
      if (applied && played.sent) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: flagView(applied), action: chosen, person: isPerson, offLog: (applied.log || []).slice((state.log || []).length) });
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => problems.push('escort rule broken offline, ' + chosen.type + ': ' + b));
      if (applied) {
        const why = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' after ' + chosen.type;
        checkFlags(applied, why);
        const fv0 = flagView(state); const fv1 = flagView(applied);
        const c0 = fv0.carriers ? fv0.carriers.split(' ').length : 0; const c1 = fv1.carriers ? fv1.carriers.split(' ').length : 0;
        if (c1 > c0) { stats.pickups += 1; if (isPerson) stats.personPickups += 1; }
        const newLog = (applied.log || []).slice((state.log || []).length).join(' | ');
        if (/flag was dropped/.test(newLog)) stats.drops += 1;
        if (/returned their flag to base/.test(newLog)) stats.returns += 1;
        if (fv0.points !== fv1.points) stats.points += 1;
        if (applied.winner && !state.winner) {
          stats.wins += 1; if (isPerson) stats.personWins += 1;
          const pn = Object.keys(applied.players).map(Number);
          // World maps (Three Isles too): holding every territory wins whatever the mode (an agreed rule).
          if (WorldMap.isWorldState(applied) && WorldMap.getTerritoryWinner(applied, pn) === applied.winner) stats.territoryWins += 1;
          else if (isCaptureFlagMode(applied)) {
            const wu = applied.units.find((u) => u.carryingFlagOwner && areOwnersAllied(applied, u.owner, applied.winner));
            const flag = wu && (applied.flags || []).find((f) => f.carriedByUnitId === wu.id);
            const atYard = wu && (applied.shipyards || []).some((y) => y.row === wu.row && y.col === wu.col && areOwnersAllied(applied, y.player, wu.owner));
            if ((!wu || !flag || !atYard || areOwnersAllied(applied, flag.owner, wu.owner))) problems.push(why + ': P' + applied.winner + ' won CTF without an enemy flag at a home yard (' + newLog + ')');
          } else {
            const pts = (applied.flagPoints || {})[applied.winner] || 0;
            if (pts < 5) problems.push(why + ': P' + applied.winner + ' won Smear with ' + pts + ' points (' + newLog + ')');
          }
        }
      }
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
const totals = { games: 0, picks: 0, personPicks: 0, cpuPicks: 0, wrongTried: 0, handovers: 0, renders: 0, drawnUnits: 0, hiddenChecked: 0, taps: 0, pickups: 0, personPickups: 0, drops: 0, returns: 0, points: 0, wins: 0, personWins: 0, territoryWins: 0, rounds: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}${a.tapRow !== undefined ? ` tap ${a.tapRow},${a.tapCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = g % 3 === 2 ? 'smear_engineer' : 'capture_flag';
  const localPlayerCount = pick([2, 2, 3, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  // Seat 1 is always a person (online it is the host); the other seats are people or computers (every seat a
  // person in about a third of the games: pass & play).
  const cpus = g % 3 === 1 ? [] : seats.filter((p) => p !== 1 && rand() < 0.5);
  const humans = seats.filter((p) => !cpus.includes(p));
  const settings = {
    objectiveMode,
    boardLayoutMode: pick(['random', 'open_ocean', 'three_isles', 'arctic']),
    weatherMode: ['clear', 'clear', 'foggy'][Math.floor(g / 3) % 3],
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${settings.weatherMode}/${objectiveMode}/${settings.boardLayoutMode}/${localPlayerCount}p/${settings.localTeamMode} people ${humans.join(',')} computers ${cpus.map((p) => `${p}:L${levels[p]}`).join(',')} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  const roomInfo = await openRoom({ ...settings }, humans, cpus);
  const out = await playGame(settings, gameSeed, levels, humans, cpus);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  ['personPicks', 'cpuPicks', 'handovers', 'renders', 'drawnUnits', 'hiddenChecked', 'taps', 'pickups', 'personPickups', 'drops', 'returns', 'points', 'wins', 'personWins', 'territoryWins'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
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

// A flag carried aboard: a Marine Squad holding the enemy flag rides an amphibious ship (or a helicopter), and a
// person taps the ship to another square. The flag must go with the squad, offline and online (it stayed behind
// in both engines before 2026-12-19).
for (const ferry of ['amphibious', 'helicopter']) {
  const settings = { objectiveMode: 'capture_flag', boardLayoutMode: 'open_ocean', weatherMode: 'clear', localPlayerCount: 2, localTeamMode: 'ffa', seatModes: { 1: 'host', 2: 'host' } };
  const roomInfo = await openRoom({ ...settings }, [1, 2], []);
  const res = await page.evaluate(({ settings, ferry }) => window.__nw.run(`(() => {
    const real = { applyLocalResolvedState, isLocalMode, ensureSocket, socket, lost: connectionWasLost, localPlayerNumber, currentGameState, gameSetupSettings, renderGame, showToast };
    let applied = null; let sent = null; let toast = null;
    try {
      renderGame = () => {}; showToast = (m) => { toast = m; };
      gameSetupSettings = normalizeGameSetupSettings(${JSON.stringify(settings)});
      const s = JSON.parse(JSON.stringify(createInitialLocalGameState(gameSetupSettings)));
      const ship = s.units.find((u) => u.owner === 1 && u.type === ${JSON.stringify(ferry)});
      const squad = s.units.find((u) => u.owner === 1 && u.type === 'marine');
      const flag = s.flags.find((f) => f.owner === 2);
      s.units.filter((u) => u.transportedByUnitId === squad.transportedByUnitId && u.id !== squad.id).forEach((u) => { u.transportedByUnitId = undefined; });
      Object.assign(squad, { transportedByUnitId: ship.id, row: ship.row, col: ship.col, carryingFlagOwner: 2 });
      Object.assign(flag, { carriedByUnitId: squad.id, row: ship.row, col: ship.col });
      localPlayerNumber = 1; currentGameState = JSON.parse(JSON.stringify(s));
      selectedUnitId = ship.id; selectedConvoyUnitIds = null;
      const keys = [...getSelectionModel(currentGameState).validMoveKeys].filter((k) => k !== ship.row + ',' + ship.col);
      const [r, c] = keys[Math.floor(keys.length / 2)].split(',').map(Number);
      applyLocalResolvedState = (x) => { applied = x; };
      handleTileClick(r, c);
      currentGameState = JSON.parse(JSON.stringify(s)); selectedUnitId = ship.id;
      isLocalMode = () => false; socket = { connected: true, emit: () => {} }; connectionWasLost = false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p]; } });
      handleTileClick(r, c);
      const f = applied && applied.flags.find((x) => x.owner === 2);
      const q = applied && applied.units.find((u) => u.id === squad.id);
      return { state: s, sent, toast, tap: [r, c], offline: f && { flag: [f.row, f.col, f.carriedByUnitId], squad: [q.row, q.col, q.transportedByUnitId] } };
    } finally {
      applyLocalResolvedState = real.applyLocalResolvedState; isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; socket = real.socket;
      connectionWasLost = real.lost; localPlayerNumber = real.localPlayerNumber; currentGameState = real.currentGameState; gameSetupSettings = real.gameSetupSettings;
      renderGame = real.renderGame; showToast = real.showToast; selectedUnitId = null;
    }
  })()`), { settings, ferry });
  const label = `flag aboard ${ferry === 'amphibious' ? 'an' : 'a'} ${ferry}, tap to ${res.tap}`;
  if (!res.offline) { failures.push(`${label}: offline the tap did nothing (${res.toast})`); continue; }
  const [fr, fc, fby] = res.offline.flag; const [qr, qc] = res.offline.squad;
  if (fr !== qr || fc !== qc || fby !== res.state.units.find((u) => u.type === 'marine' && u.carryingFlagOwner).id) failures.push(`${label}: offline the flag stayed at ${fr},${fc} while its squad sailed to ${qr},${qc}`);
  if (!res.sent) { failures.push(`${label}: the tap sent nothing online`); continue; }
  const online = serverTry(roomInfo, res.state, res.sent, 1, roomInfo.owner[1]);
  if (online.error) { failures.push(`${label}: online refuses the tap: ${online.error}`); continue; }
  const of = online.state.flags.find((x) => x.owner === 2);
  if (JSON.stringify([of.row, of.col, of.carriedByUnitId]) !== JSON.stringify(res.offline.flag)) failures.push(`${label}: online the flag is at ${of.row},${of.col} (offline ${res.offline.flag.slice(0, 2)})`);
  totals.ferries = (totals.ferries || 0) + 1;
}
console.log(`Flags carried aboard and sailed with: ${totals.ferries || 0} of 2.`);

await browser.close();
server.close();
console.log(`Games ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}), sent from the wrong device ${totals.wrongTried}, hand-overs between people ${totals.handovers}, fog boards drawn and checked ${totals.renders} (${totals.drawnUnits} units drawn, ${totals.hiddenChecked} hidden enemy units not drawn); turns reached (winner) ${totals.rounds.join(' ')}.`);
console.log(`People's taps ${totals.taps}. Flag events offline: pick-ups ${totals.pickups} (by people ${totals.personPickups}), drops ${totals.drops}, returns home ${totals.returns}, point changes ${totals.points}, wins ${totals.wins} (by people ${totals.personWins}; ${totals.territoryWins} by holding every territory).`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`People flag parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('People flag parity check passed.');
process.exit(0);
