// Rules audit: aircraft carriers' decks over whole games, offline and online. Whole games (people at random from what
// they see, with a lean toward flying aircraft, landing and launching helicopters and buying aircraft; computers their
// own picks; clear / fog / storm; carrier, Pirate Killer, King of the Hill, domination; open ocean, random and Strait
// boards), every pick replayed online from the seat's own device with the same dice and refused from anyone else's;
// the online board must match offline, deck by deck. After every step, offline:
//  - an aircraft on a deck (dockedOnCarrierId) sits on a live ship of its own owner, on that ship's square, of a type
//    that ship carries (carrier: F-18s, F-35s, helicopters; battleship, destroyer, assault ship: helicopters), never
//    also riding as cargo; no deck holds more than its capacity (carrier 10, battleship 2, assault ship 2, destroyer 1);
//  - no aircraft uses more than its 2 aircraft actions in a turn; aircraft on a deck can't be hit while their ship is
//    afloat; when a ship sinks, the aircraft on its deck go down with it;
//  - an aircraft leaves a deck only by its own move or take-off, and lands only by its own move or landing, or by the
//    turn-start auto-load onto an own ship with room on its square.
// Helicopter landings and take-offs (the unit card's keys, not in the computer's list) are also tried on a few boards a
// game for every helicopter on the board, its own side's or not, in the action and build phases: offered when the card
// shows the key, the same answer offline and online.
// Run: node tests/e2e/carrier-parity.mjs   ("Carrier deck parity check passed.")   GAMES=24 SEED=3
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
const people = [connect('cd-a', 9641, 'strait-host'), connect('cd-b', 9642, 'strait-guest-b'), connect('cd-c', 9643, 'strait-guest-c')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, humans, cpus) {
  roomCounter += 1;
  const seatModes = {};
  for (let p = 1; p <= settings.localPlayerCount; p += 1) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  const roomId = `deck${SEED}x${roomCounter}`;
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
  + " islands: (s.islands || []).map((i) => (i.owner || '-') + (i.hasDock ? 'd' : '') + (i.hasTower ? 't' : '')).join(','),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp + (u.carryingSealTeamId ? 's' : '') + (u.transportedByUnitId ? '<' + u.transportedByUnitId : '') + (u.dockedOnCarrierId ? '^' + u.dockedOnCarrierId : '') + (u.isAircraft ? '#' + (u.aircraftActionsUsed || 0) : '')).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3281));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

const boardFailures = [];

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
  const stats = { personPicks: 0, cpuPicks: 0, handovers: 0, renders: 0, hiddenOnRender: 0, drawnUnits: 0, hiddenChecked: 0, deckSteps: 0, launches: 0, landings: 0, autoLoads: 0, heliLand: 0, heliTakeOff: 0, hostsSunk: 0, planesLost: 0, maxDeck: 0, aircraftBuilt: 0, carriedHosts: {}, raids: {} };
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
        (/helicopter$/.test(action.type) ? executeContextAction : executeCpuAction)(action);
        offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; } finally { Math.random = rnd; }
      const after = applied ? clone(applied) : null;
      currentGameState = clone(base);
      sent = null;
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      try { (/helicopter$/.test(action.type) ? executeContextAction : executeCpuAction)(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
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
        const flying = new Set(state.units.filter((u) => u.isAircraft && u.owner === me).map((u) => u.id));
        const raidOps = listed.filter((a) => ['move', 'move_convoy'].includes(a.type) && [a.unitId, ...(a.unitIds || [])].some((id) => flying.has(id)));
        if (state.phase === 'action') state.units.forEach((u) => {
          // The unit card's Land / Take Off keys (18-hud.js), as a person taps them.
          if (u.type !== 'helicopter' || u.owner !== me || u.hp <= 0 || getAircraftActionsUsed(u) >= 2) return;
          if (u.dockedOnCarrierId) raidOps.push({ type: 'take_off_helicopter', actorId: u.id });
          else if (getAvailableFriendlyCarrierForAircraft(state, u, u.row, u.col)) raidOps.push({ type: 'land_helicopter', actorId: u.id });
        });
        const raidBuys = listed.filter((a) => a.type === 'build_unit' && ['plane', 'f35', 'helicopter', 'carrier'].includes(a.unitType));
        const done = phaseActions >= 8 || !listed.length || rnd() < 0.08;
        chosen = done ? { type: state.phase === 'build' ? 'end_turn' : 'end_phase' }
          : raidOps.length && rnd() < 0.7 ? raidOps[Math.floor(rnd() * raidOps.length)]
          : raidBuys.length && rnd() < 0.5 ? raidBuys[Math.floor(rnd() * raidBuys.length)]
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
      if (applied && !WorldMap.isWorldState(state)) {
        const tag = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ', ' + chosen.type + ': ';
        const t = chosen.type;
        const actorIds = new Set([chosen.unitId, chosen.actorId, chosen.attackerId, ...(chosen.unitIds || [])].filter(Boolean));
        const turnChanged = applied.turn !== state.turn || applied.activePlayer !== state.activePlayer || applied.phase !== state.phase;
        const newLog = (applied.log || []).slice((state.log || []).length).map(String);
        // 1. Every deck after the step.
        const decks = {};
        applied.units.forEach((u) => {
          if (!u.dockedOnCarrierId || u.hp <= 0) return;
          const host = applied.units.find((h) => h.id === u.dockedOnCarrierId);
          if (!u.isAircraft) problems.push(tag + 'a ' + u.type + ' (not an aircraft) is on a deck');
          if (u.transportedByUnitId) problems.push(tag + u.type + ' ' + u.id + ' is on a deck and riding as cargo');
          if (!host || host.hp <= 0) { problems.push(tag + u.type + ' ' + u.id + ' is on the deck of ' + (host ? 'a sunk ' + host.type : 'a ship that is gone')); return; }
          if (String(host.owner) !== String(u.owner)) problems.push(tag + 'P' + u.owner + ' ' + u.type + ' on P' + host.owner + "'s " + host.type);
          if (host.row !== u.row || host.col !== u.col) problems.push(tag + u.type + ' on a ' + host.type + "'s deck at " + u.row + ',' + u.col + ', the ship is at ' + host.row + ',' + host.col);
          if (!getTransportableAircraftTypes(host).includes(u.type)) problems.push(tag + 'a ' + u.type + ' on a ' + host.type + "'s deck (it carries " + getTransportableAircraftTypes(host).join('/') + ')');
          decks[host.id] = (decks[host.id] || 0) + 1;
          stats.carriedHosts[host.type] = (stats.carriedHosts[host.type] || 0) + 1;
        });
        Object.entries(decks).forEach(([id, n]) => {
          const host = applied.units.find((h) => h.id === id);
          stats.maxDeck = Math.max(stats.maxDeck, n);
          if (n > getCarrierAircraftCapacity(host)) problems.push(tag + 'P' + host.owner + ' ' + host.type + ' holds ' + n + ' aircraft (room for ' + getCarrierAircraftCapacity(host) + ')');
        });
        applied.units.forEach((u) => {
          if (u.isAircraft && u.hp > 0 && getAircraftActionsUsed(u) > 2) problems.push(tag + u.type + ' ' + u.id + ' used ' + getAircraftActionsUsed(u) + ' aircraft actions');
        });
        // 2. What changed on decks in this step.
        state.units.forEach((was) => {
          if (was.hp <= 0) return;
          const now = applied.units.find((x) => x.id === was.id);
          const host = was.dockedOnCarrierId ? state.units.find((h) => h.id === was.dockedOnCarrierId) : null;
          const hostNow = host ? applied.units.find((h) => h.id === host.id && h.hp > 0) : null;
          if (was.dockedOnCarrierId) {
            if (host && !hostNow) {
              // Its ship sank (or left the board): the aircraft goes down with it.
              if (now && now.hp > 0) problems.push(tag + 'P' + was.owner + ' ' + was.type + ' survived its ' + host.type + ' sinking' + (now.dockedOnCarrierId ? ' (still on its deck)' : ''));
              else stats.planesLost += 1;
              return;
            }
            if (now && now.hp > 0 && now.hp < was.hp && hostNow) problems.push(tag + 'P' + was.owner + ' ' + was.type + ' on a ' + host.type + "'s deck lost " + (was.hp - now.hp) + ' HP with its ship afloat ' + JSON.stringify(newLog.slice(-2)));
            if (now && now.hp > 0 && !now.dockedOnCarrierId) {
              stats.launches += 1;
              if (!actorIds.has(was.id)) problems.push(tag + 'P' + was.owner + ' ' + was.type + ' left the deck of its ' + (host ? host.type : 'ship') + ' without moving ' + JSON.stringify(newLog.slice(-2)));
              if (t === 'take_off_helicopter') stats.heliTakeOff += 1;
            }
            if (now && now.hp > 0 && now.dockedOnCarrierId && now.dockedOnCarrierId !== was.dockedOnCarrierId) {
              stats.landings += 1;
              if (!actorIds.has(was.id)) problems.push(tag + 'P' + was.owner + ' ' + was.type + ' switched decks without moving');
            }
          } else if (now && now.hp > 0 && now.dockedOnCarrierId && was.isAircraft) {
            if (actorIds.has(was.id)) { stats.landings += 1; if (t === 'land_helicopter') stats.heliLand += 1; }
            else if (turnChanged && was.type !== 'helicopter' && String(was.owner) === String(applied.activePlayer)) stats.autoLoads += 1;
            else problems.push(tag + 'P' + was.owner + ' ' + was.type + ' landed on a deck without moving ' + JSON.stringify(newLog.slice(-2)));
          }
        });
        // Ships that sank with aircraft aboard.
        state.units.forEach((h) => {
          if (h.hp <= 0 || getCarrierAircraftCapacity(h) <= 0) return;
          if (applied.units.some((x) => x.id === h.id && x.hp > 0)) return;
          if (state.units.some((u) => u.dockedOnCarrierId === h.id && u.hp > 0)) stats.hostsSunk += 1;
        });
        if (t === 'build_unit' && ['plane', 'f35', 'helicopter'].includes(chosen.unitType)) stats.aircraftBuilt += 1;
        if (['take_off_helicopter', 'land_helicopter'].includes(t)) stats.raids[t] = (stats.raids[t] || 0) + 1;
        stats.deckSteps += 1;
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


// Helicopter probes: the unit card's Land / Take Off keys aren't in the computer's list, so on a few boards from each
// game try both for every helicopter on the board (its own side's or another's), offline and online, and compare with
// the rule: only the side to play, in the action phase, with an aircraft action left, onto an own ship with room.
const probeHelicopters = (state, seed) => page.evaluate(({ state, seed, seededSource, flagViewSource }) => window.__nw.run(`(() => {
  const base = ${JSON.stringify(state)};
  const seed = ${seed};
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const flagView = ${flagViewSource};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState, random: Math.random, renderGame, setReportMessage };
  let toast = null; let applied = null; let sent = null;
  const out = [];
  try {
    showToast = (m) => { toast = m; }; setReportMessage = () => {}; renderGame = () => {};
    applyLocalResolvedState = (s) => { applied = s; }; applyGameState = (s) => { applied = s; };
    const me = base.activePlayer;
    localPlayerNumber = me;
    let n = 0;
    base.units.filter((u) => u.type === 'helicopter' && u.hp > 0).forEach((h) => {
      [true, false].forEach((landed) => {
        const st = clone(base);
        const heli = st.units.find((u) => u.id === h.id);
        const own = String(heli.owner) === String(me);
        const rule = own && st.phase === 'action' && getAircraftActionsUsed(heli) < 2
          && (landed ? !heli.dockedOnCarrierId && Boolean(getAvailableFriendlyCarrierForAircraft(st, heli, heli.row, heli.col)) : Boolean(heli.dockedOnCarrierId));
        const action = { type: landed ? 'land_helicopter' : 'take_off_helicopter', actorId: heli.id };
        currentGameState = clone(st); toast = null; applied = null;
        try { executeContextAction(action); } catch (e) { toast = 'threw: ' + e.message; }
        const offline = applied ? { ok: true, view: flagView(applied), log: (applied.log || []).slice(-2) } : { error: toast || '(nothing changed)' };
        currentGameState = clone(st); sent = null;
        isLocalMode = () => false;
        ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
        try { executeContextAction(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
        const kind = (landed ? 'land' : 'take off') + (own ? '' : ' (not its turn)') + (st.phase === 'action' ? '' : ' (' + st.phase + ' phase)') + (getAircraftActionsUsed(heli) >= 2 ? ' (no actions left)' : '') + (landed ? (heli.dockedOnCarrierId ? ' (already landed)' : '') : (heli.dockedOnCarrierId ? '' : ' (already flying)'));
        out.push({ state: Object.assign(st, { log: (st.log || []).slice(-6) }), action, rule, offline, sent, seed: seed + n, kind, label: 'P' + heli.owner + ' helicopter ' + heli.id + ' at ' + heli.row + ',' + heli.col + ': ' + kind });
        n += 1;
      });
    });
    return out;
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; renderGame = real.renderGame; setReportMessage = real.setReportMessage;
  }
})()`), { state, seed, seededSource, flagViewSource });

const failures = [...boardFailures];
const totals = { games: 0, picks: 0, deckSteps: 0, launches: 0, landings: 0, autoLoads: 0, heliLand: 0, heliTakeOff: 0, hostsSunk: 0, planesLost: 0, maxDeck: 0, aircraftBuilt: 0, carriedHosts: {}, probes: 0, probeOk: 0, silentRefusals: 0, onlineRefused: 0, probeKinds: {}, raids: {}, personPicks: 0, cpuPicks: 0, wrongTried: 0, handovers: 0, renders: 0, drawnUnits: 0, hiddenChecked: 0, rounds: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = ['carrier_elimination', 'pirate_killer', 'king_of_hill', 'domination'][g % 4];
  const localPlayerCount = pick([2, 3, 3, 4, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  // Seat 1 is always a person (online it is the host); at least one other seat is a computer, and with 3+ fleets
  // at least two people, so turns hand over between people with a computer in between.
  let cpus;
  do { cpus = seats.filter((p) => p !== 1 && rand() < 0.5); } while (!cpus.length || (localPlayerCount > 2 && cpus.length === localPlayerCount - 1));
  const humans = seats.filter((p) => !cpus.includes(p));
  const boardLayoutMode = ['open_ocean', 'random', 'strait', 'random'][g % 4 === 1 ? 1 : Math.floor(g / 2) % 4];
  const settings = {
    objectiveMode,
    boardLayoutMode,
    islandDensity: ['scarce', 'normal', 'normal'][g % 3],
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
  ['personPicks', 'cpuPicks', 'handovers', 'renders', 'drawnUnits', 'hiddenChecked', 'deckSteps', 'launches', 'landings', 'autoLoads', 'heliLand', 'heliTakeOff', 'hostsSunk', 'planesLost', 'aircraftBuilt'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
  totals.maxDeck = Math.max(totals.maxDeck, out.stats?.maxDeck || 0);
  Object.entries(out.stats?.carriedHosts || {}).forEach(([k, n]) => { totals.carriedHosts[k] = (totals.carriedHosts[k] || 0) + n; });
  Object.entries(out.stats?.raids || {}).forEach(([k, n]) => { totals.raids[k] = (totals.raids[k] || 0) + n; });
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
  // Helicopter probes on a few boards of this game, both phases.
  const boards = (out.picks || []).filter((p) => !p.state.winner && p.state.units.some((u) => u.type === 'helicopter' && u.hp > 0)).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 4)) === 0).slice(0, 4);
  for (const b of boards) {
    const probes = await probeHelicopters(b.state, Math.floor(rand() * 1e9));
    for (const pr of probes) {
      totals.probes += 1;
      const where = `${label} turn ${pr.state.turn} P${pr.state.activePlayer} ${pr.state.phase}: ${pr.label}`;
      if (pr.offline.ok) totals.probeOk += 1;
      { const e = totals.probeKinds[pr.kind] || (totals.probeKinds[pr.kind] = [0, 0]); e[0] += 1; if (pr.offline.ok) e[1] += 1; }
      if (pr.rule !== Boolean(pr.offline.ok)) failures.push(`${where}: the rule ${pr.rule ? 'allows' : 'refuses'} it, offline ${pr.offline.ok ? 'allows it ' + JSON.stringify(pr.offline.log) : 'refuses (' + pr.offline.error + ')'}`);
      if (!pr.sent) { if (pr.offline.ok) failures.push(`${where}: allowed offline but nothing sent online`); continue; }
      const owner = roomInfo.owner[pr.state.activePlayer];
      const online = serverTry(roomInfo, pr.state, pr.sent, pr.seed, owner);
      if (online.ok && JSON.stringify(flagView(online.state)) === JSON.stringify(flagView(pr.state))) { online.ok = false; online.error = '(board unchanged)'; totals.silentRefusals += 1; failures.push(`${where}: online sends the board back unchanged with no message`); }
      if (online.error && !online.ok) totals.onlineRefused += 1;
      if (Boolean(online.ok) !== pr.rule) { failures.push(`${where}: the rule ${pr.rule ? 'allows' : 'refuses'} it, online ${online.ok ? 'allows it' : 'refuses (' + online.error + ')'}`); continue; }
      if (online.ok && pr.offline.ok) {
        const ov = flagView(online.state);
        const diffs = Object.keys(pr.offline.view).filter((k) => JSON.stringify(pr.offline.view[k]) !== JSON.stringify(ov[k]));
        if (diffs.length) failures.push(`${where}: boards differ (${diffs.map((k) => k + ': offline ' + JSON.stringify(pr.offline.view[k]).slice(0, 200) + ' online ' + JSON.stringify(ov[k]).slice(0, 200)).join('; ')})`);
      }
    }
  }

}

await browser.close();
server.close();
console.log(`Games ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}), sent from the wrong device ${totals.wrongTried}, hand-overs between people ${totals.handovers}, fog boards drawn and checked ${totals.renders} (${totals.drawnUnits} units drawn, ${totals.hiddenChecked} hidden enemy units not drawn); steps checked ${totals.deckSteps}; aircraft launched ${totals.launches}, landed ${totals.landings} (helicopters landed ${totals.heliLand}, took off ${totals.heliTakeOff}), auto-loaded at turn start ${totals.autoLoads}; aircraft built ${totals.aircraftBuilt}; ships sunk with aircraft aboard ${totals.hostsSunk} (${totals.planesLost} aircraft lost with them); fullest deck ${totals.maxDeck}; aircraft-steps on decks by ship ${JSON.stringify(totals.carriedHosts)}; helicopter probes ${totals.probes} (${totals.probeOk} allowed; refused online ${totals.onlineRefused}, ${totals.silentRefusals} of them with no message; tried/allowed by kind ${JSON.stringify(totals.probeKinds)}); turns reached (winner) ${totals.rounds.join(' ')}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Carrier deck parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Carrier deck parity check passed.');
process.exit(0);
