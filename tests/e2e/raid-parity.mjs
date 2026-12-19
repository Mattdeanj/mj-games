// Rules audit: harbor and SEAL raids over whole games, offline and online. Whole games (people at random from what
// they see, with a lean toward amphibious ships, SEAL Teams, Marines, harbors and towers; computers their own picks;
// clear / fog / storm; carrier, Pirate Killer, King of the Hill, domination; open ocean, random and Strait boards),
// every pick replayed online from the seat's own device with the same dice and refused from anyone else's. After every
// step, offline:
//  - an island changes hands only by capture_island (unowned or an enemy's without dock or tower, an own amphibious
//    ship next to it, not frozen, rocky or a Harbor Town square, 2 paid and its stored resources taken, a dock built)
//    or by a SEAL Team deployed next to an enemy island (its dock and tower change sides with it, the team is used up);
//  - a ship changes sides only by a SEAL Team (an enemy destroyer or amphibious ship next to it) or a boarding
//    (an enemy ship with 1 HP left, not a carrier, alone on its square, next to the Marines; the Marines are used up);
//  - nobody takes a teammate's island or ship; docks and towers belong to whoever holds their island;
//  - docks and towers are built only in the build phase on an island of one's own that can hold them, paid for.
// Run: node tests/e2e/raid-parity.mjs   ("Raid parity check passed.")   GAMES=24 SEED=3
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
  const roomId = `raid${SEED}x${roomCounter}`;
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
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp + (u.carryingSealTeamId ? 's' : '') + (u.transportedByUnitId ? '<' + u.transportedByUnitId : '')).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3273));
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
  const stats = { personPicks: 0, cpuPicks: 0, handovers: 0, renders: 0, hiddenOnRender: 0, drawnUnits: 0, hiddenChecked: 0, captures: 0, sealIslands: 0, sealShips: 0, sealSharedTile: 0, sealPastEscort: [], boardings: 0, structures: 0, otherIslandChanges: 0, docksLost: 0, raidSteps: 0, raids: {} };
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
        const raidOps = listed.filter((a) => ['capture_island', 'deploy_seal_team', 'load_seal_team', 'board', 'build_structure'].includes(a.type));
        const raidBuys = listed.filter((a) => a.type === 'build_unit' && ['seal', 'amphibious', 'marine'].includes(a.unitType));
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
        const ally = (a, b) => a != null && b != null && areOwnersAllied(state, a, b);
        const isleAt = (s2, r, c) => (s2.islands || []).find((i) => i.row === r && i.col === c);
        const newLog = (applied.log || []).slice((state.log || []).length).map(String);
        const seal = t === 'deploy_seal_team' ? (getSealActionUnit(clone(state), chosen.unitId) || {}).seal : null;
        // Islands that changed hands.
        (state.islands || []).forEach((isl) => {
          const now = isleAt(applied, isl.row, isl.col);
          if (!now || now.owner === isl.owner) return;
          const here = chosen.islandRow === isl.row && chosen.islandCol === isl.col || chosen.targetRow === isl.row && chosen.targetCol === isl.col;
          if (t === 'capture_island' && here) {
            stats.captures += 1;
            if (isl.owner != null && (isl.hasDock || ally(isl.owner, me))) problems.push(tag + 'took P' + isl.owner + "'s island" + (isl.hasDock ? ' with a dock' : ' (a teammate)'));
            if (isl.hasTower || state.units.some((u) => u.type === 'tower' && u.hp > 0 && u.row === isl.row && u.col === isl.col)) problems.push(tag + 'took an island with a tower');
            if ((isl.isFrozen && !isArcticHillIsland(state, isl)) || isl.isRocky || isl.isHarborTown) problems.push(tag + 'took a frozen, rocky or Harbor Town island');
            if (String(now.owner) !== String(me)) problems.push(tag + 'island went to P' + now.owner);
            if (!state.units.some((u) => u.owner === me && u.type === 'amphibious' && u.hp > 0 && isAdjacentToIsland(u, isl))) problems.push(tag + 'no amphibious ship of P' + me + ' next to the island');
            const bankWas = state.players[me].bank; const bankNow = applied.players[me].bank;
            if (bankWas < 2 || bankNow !== bankWas - 2 + (isl.storedResources || 0)) problems.push(tag + 'bank ' + bankWas + ' -> ' + bankNow + ' (stored ' + (isl.storedResources || 0) + ')');
            if (!now.hasDock || !applied.units.some((u) => u.type === 'dock' && u.row === isl.row && u.col === isl.col && String(u.owner) === String(me))) problems.push(tag + 'no dock built with the capture');
          } else if (t === 'deploy_seal_team' && here) {
            stats.sealIslands += 1;
            if (!seal) problems.push(tag + 'no SEAL Team behind it');
            else {
              if (getDistance(seal.row, seal.col, isl.row, isl.col) !== 1) problems.push(tag + 'SEAL Team at ' + seal.row + ',' + seal.col + ' took an island ' + getDistance(seal.row, seal.col, isl.row, isl.col) + ' away');
              if (isl.owner == null || ally(isl.owner, seal.owner)) problems.push(tag + 'SEAL Team took ' + (isl.owner == null ? 'an unowned' : "a teammate's (P" + isl.owner + ')') + ' island');
              if (String(now.owner) !== String(seal.owner)) problems.push(tag + 'island went to P' + now.owner);
              if (applied.units.some((u) => u.id === seal.id)) problems.push(tag + 'the SEAL Team is still there');
            }
          } else if (now.owner == null && state.units.some((u) => u.type === 'dock' && u.hp > 0 && u.row === isl.row && u.col === isl.col)
            && !applied.units.some((u) => u.type === 'dock' && u.hp > 0 && u.row === isl.row && u.col === isl.col)) {
            // Its dock was destroyed: the island is no one's, and any tower on it goes too.
            stats.docksLost += 1;
            if (now.hasDock || now.hasTower || applied.units.some((u) => u.type === 'tower' && u.hp > 0 && u.row === isl.row && u.col === isl.col)) problems.push(tag + 'island ' + isl.row + ',' + isl.col + ' lost its dock but kept ' + (now.hasDock ? 'its dock flag' : 'a tower'));
          } else if (/took|captured|liberat|reclaim|abandon|lost/i.test(newLog.join(' ')) && !['capture_island', 'deploy_seal_team'].includes(t)) {
            stats.otherIslandChanges += 1;
            if (process.env.VERBOSE) console.log('island change by', t, JSON.stringify(newLog));
          } else {
            problems.push(tag + 'island ' + isl.row + ',' + isl.col + ' went P' + isl.owner + ' -> P' + now.owner + ' ' + JSON.stringify(newLog.slice(-3)));
          }
        });
        // Ships that changed sides.
        state.units.forEach((u) => {
          const now = applied.units.find((x) => x.id === u.id);
          if (!now || String(now.owner) === String(u.owner) || u.hp <= 0) return;
          if (['dock', 'tower'].includes(u.type)) return; // checked against the island below
          const carrier = u.transportedByUnitId || u.dockedOnCarrierId;
          if (carrier && (t === 'deploy_seal_team' || t === 'board')) return; // cargo goes with its ship
          if (t === 'deploy_seal_team' && chosen.targetRow === u.row && chosen.targetCol === u.col && !carrier) {
            stats.sealShips += 1;
            if (!['destroyer', 'amphibious'].includes(u.type)) problems.push(tag + 'SEAL Team took a ' + u.type);
            if (!seal || getDistance(seal.row, seal.col, u.row, u.col) !== 1) problems.push(tag + 'SEAL Team took a ship not next to it');
            if (seal && ally(u.owner, seal.owner)) problems.push(tag + "SEAL Team took a teammate's ship");
            if (seal && String(now.owner) !== String(seal.owner)) problems.push(tag + 'ship went to P' + now.owner);
            const shared = state.units.filter((x) => x.id !== u.id && x.hp > 0 && x.owner === u.owner && x.row === u.row && x.col === u.col && !x.transportedByUnitId && !x.dockedOnCarrierId);
            if (shared.length) stats.sealSharedTile += 1;
            if (shared.some((x) => x.type === 'destroyer') && u.type !== 'destroyer') stats.sealPastEscort.push(u.type + ' taken with ' + shared.map((x) => x.type).join('+') + ' beside it');
            return;
          }
          if (t === 'board' && chosen.targetId === u.id) {
            stats.boardings += 1;
            const marine = state.units.find((x) => x.id === chosen.unitId);
            if (u.hp !== 1 || u.type === 'carrier') problems.push(tag + 'boarded a ' + u.type + ' with ' + u.hp + ' HP');
            if (!marine || ally(u.owner, marine.owner) || getDistance(marine.row, marine.col, u.row, u.col) !== 1) problems.push(tag + 'boarded by ' + (marine ? 'P' + marine.owner + ' ' + marine.type + ' ' + getDistance(marine.row, marine.col, u.row, u.col) + ' away' : 'nobody'));
            if (state.units.some((x) => x.id !== u.id && x.hp > 0 && x.row === u.row && x.col === u.col && x.transportedByUnitId !== u.id && x.dockedOnCarrierId !== u.id)) problems.push(tag + 'boarded a ' + u.type + ' that had company on its square');
            if (marine && applied.units.some((x) => x.id === marine.id)) problems.push(tag + 'the boarding party is still there');
            if (now.hp !== 1) problems.push(tag + 'boarded ship has ' + now.hp + ' HP');
            return;
          }
          problems.push(tag + 'P' + u.owner + ' ' + u.type + ' went to P' + now.owner + ' ' + JSON.stringify(newLog.slice(-3)));
        });
        // New docks and towers.
        applied.units.filter((u) => ['dock', 'tower'].includes(u.type) && !state.units.some((x) => x.id === u.id)).forEach((u) => {
          const isl = isleAt(state, u.row, u.col);
          if (t === 'capture_island' && u.type === 'dock') return;
          if (t === 'build_structure' && chosen.structureType === u.type && chosen.islandRow === u.row && chosen.islandCol === u.col) {
            stats.structures += 1;
            if (state.phase !== 'build') problems.push(tag + 'built a ' + u.type + ' in the ' + state.phase + ' phase');
            if (!isl || String(isl.owner) !== String(me)) problems.push(tag + 'built a ' + u.type + ' on ' + (isl ? "P" + isl.owner + "'s island" : 'no island'));
            if (isl && ((isl.isFrozen && !isArcticHillIsland(state, isl)) || isl.isRocky || isl.isHarborTown)) problems.push(tag + 'built a ' + u.type + ' on a frozen, rocky or Harbor Town island');
            if (isl && (u.type === 'dock' ? isl.hasDock : isl.hasTower)) problems.push(tag + 'a second ' + u.type);
            const cost = u.type === 'dock' ? 2 : 3;
            if (applied.players[me].bank !== state.players[me].bank - cost) problems.push(tag + 'paid ' + (state.players[me].bank - applied.players[me].bank) + ' for a ' + u.type);
            return;
          }
          problems.push(tag + 'a ' + u.type + ' appeared at ' + u.row + ',' + u.col);
        });
        // Docks and towers belong to whoever holds their island, and an island's dock/tower flags match.
        applied.units.filter((u) => ['dock', 'tower'].includes(u.type) && u.hp > 0).forEach((u) => {
          const isl = isleAt(applied, u.row, u.col);
          if (isl && String(isl.owner) !== String(u.owner)) problems.push(tag + 'P' + u.owner + ' ' + u.type + ' stands on P' + isl.owner + "'s island " + u.row + ',' + u.col);
        });
        // Every kind of raid offered was played as offered.
        if (['capture_island', 'deploy_seal_team', 'board', 'build_structure', 'load_seal_team'].includes(t)) stats.raids[t] = (stats.raids[t] || 0) + 1;
        if (t === 'load_seal_team') {
          const tr = applied.units.find((u) => u.id === chosen.unitId);
          const sl = tr && applied.units.find((u) => u.id === tr.carryingSealTeamId);
          if (!sl || sl.transportedByUnitId !== tr.id || sl.row !== tr.row || sl.col !== tr.col) problems.push(tag + 'SEAL Team not aboard after loading');
        }
        stats.raidSteps += 1;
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


// SEAL probes: whole games rarely bring a SEAL Team next to a target, so on a few boards from each game put one next
// to every island and every enemy-or-teammate ship it might try (on its own, or aboard an own ship that has or
// hasn't fired yet), try a deployment at each, offline and online, and compare: allowed in both or refused in both,
// the same board after, and what was offered matches what goes through.
const probeSeals = (state, seed) => page.evaluate(({ state, seed, seededSource, flagViewSource }) => window.__nw.run(`(() => {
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
    const rows = base.grid.length; const cols = base.grid[0].length;
    const targets = [];
    (base.islands || []).forEach((i) => { if (String(i.owner) !== String(me)) targets.push({ row: i.row, col: i.col, what: 'island P' + i.owner + (i.owner != null && areOwnersAllied(base, i.owner, me) ? ' (teammate)' : '') + (i.hasDock ? ' dock' : '') + (i.hasTower ? ' tower' : '') }); });
    base.units.forEach((u) => { if (u.hp > 0 && u.owner !== me && !u.transportedByUnitId && !u.dockedOnCarrierId && !['mine', 'dock', 'tower'].includes(u.type)) targets.push({ row: u.row, col: u.col, what: 'P' + u.owner + ' ' + u.type + (areOwnersAllied(base, u.owner, me) ? ' (teammate)' : '') }); });
    let n = 0;
    targets.forEach((t, ti) => {
      if (n > 40) return;
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc], k) => {
        if ((ti + k) % 3) return;
        const r = t.row + dr; const c = t.col + dc;
        if (r < 0 || c < 0 || r >= rows || c >= cols) return;
        const water = base.grid[r][c] === 0;
        ['bare', 'aboard', 'aboard-fired'].forEach((how) => {
          if (how !== 'bare' && !water) return;
          const st = clone(base);
          const seal = createUnitFromRules(st, me, 'seal', r, c, false);
          seal.id = 'probe-seal';
          let actor = seal;
          if (how !== 'bare') {
            const ship = createUnitFromRules(st, me, 'frigate', r, c, false);
            ship.id = 'probe-ship';
            ship.carryingSealTeamId = seal.id; seal.transportedByUnitId = ship.id;
            if (how === 'aboard-fired') { ship.attackedThisTurn = true; ship.hasActed = true; }
            st.units.push(ship); actor = ship;
          }
          st.units.push(seal);
          const offered = getSealDeploymentTargetsForUnit(actor, st).some((x) => x.row === t.row && x.col === t.col);
          const action = { type: 'deploy_seal_team', unitId: actor.id, targetRow: t.row, targetCol: t.col };
          currentGameState = clone(st); toast = null; applied = null;
          Math.random = (${seededSource})(seed + n);
          try { executeCpuAction(action); } catch (e) { toast = 'threw: ' + e.message; } finally { Math.random = real.random; }
          const offline = applied ? { ok: true, view: flagView(applied), log: (applied.log || []).slice(-2) } : { error: toast || '(nothing changed)' };
          currentGameState = clone(st); sent = null;
          isLocalMode = () => false;
          ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
          try { executeCpuAction(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
          out.push({ state: Object.assign(st, { log: (st.log || []).slice(-6) }), action, offered, offline, sent, seed: seed + n, label: how + ' SEAL at ' + r + ',' + c + ' -> ' + t.what + ' at ' + t.row + ',' + t.col });
          n += 1;
        });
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
const totals = { games: 0, picks: 0, captures: 0, sealIslands: 0, sealShips: 0, sealSharedTile: 0, boardings: 0, structures: 0, otherIslandChanges: 0, docksLost: 0, raidSteps: 0, probes: 0, probeOk: 0, silentRefusals: 0, onlineRefused: 0, probeKinds: {}, sealPastEscort: [], raids: {}, personPicks: 0, cpuPicks: 0, wrongTried: 0, handovers: 0, renders: 0, drawnUnits: 0, hiddenChecked: 0, rounds: [] };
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
  ['personPicks', 'cpuPicks', 'handovers', 'renders', 'drawnUnits', 'hiddenChecked', 'captures', 'sealIslands', 'sealShips', 'sealSharedTile', 'boardings', 'structures', 'otherIslandChanges', 'docksLost', 'raidSteps'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
  totals.sealPastEscort.push(...(out.stats?.sealPastEscort || []));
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
  // SEAL probes on a few action-phase boards of this game.
  const boards = (out.picks || []).filter((p) => p.state.phase === 'action' && !p.state.winner).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 3)) === 0).slice(0, 3);
  for (const b of boards) {
    const probes = await probeSeals(b.state, Math.floor(rand() * 1e9));
    for (const pr of probes) {
      totals.probes += 1;
      const where = `${label} turn ${pr.state.turn} P${pr.state.activePlayer}: ${pr.label}`;
      if (pr.offline.ok) totals.probeOk += 1;
      { const k = pr.label.replace(/^.*-> /, '').replace(/ at \d+,\d+$/, '').replace(/^P\S+ /, '').replace(/^island P\S+/, 'island'); const e = totals.probeKinds[k] || (totals.probeKinds[k] = [0, 0]); e[0] += 1; if (pr.offline.ok) e[1] += 1; }
      if (pr.offered !== Boolean(pr.offline.ok)) failures.push(`${where}: ${pr.offered ? 'offered but refused offline (' + pr.offline.error + ')' : 'not offered but allowed offline ' + JSON.stringify(pr.offline.log)}`);
      if (!pr.sent) { if (pr.offline.ok) failures.push(`${where}: allowed offline but nothing sent online`); continue; }
      const owner = roomInfo.owner[pr.state.activePlayer];
      const online = serverTry(roomInfo, pr.state, pr.sent, pr.seed, owner);
      // A SEAL deployment the server can't make must be refused with a message, not by sending the board back
      // unchanged (it did that until 2026-12-19: the tap just did nothing online).
      if (online.ok && JSON.stringify(flagView(online.state)) === JSON.stringify(flagView(pr.state))) { online.ok = false; online.error = '(board unchanged)'; totals.silentRefusals += 1; failures.push(`${where}: online sends the board back unchanged with no message`); }
      if (online.error && !online.ok) totals.onlineRefused += 1;
      if (Boolean(online.ok) !== Boolean(pr.offline.ok)) { failures.push(`${where}: offline ${pr.offline.ok ? 'allows' : 'refuses (' + pr.offline.error + ')'}, online ${online.ok ? 'allows' : 'refuses (' + online.error + ')'}`); continue; }
      if (online.ok) {
        const ov = flagView(online.state);
        const diffs = Object.keys(pr.offline.view).filter((k) => JSON.stringify(pr.offline.view[k]) !== JSON.stringify(ov[k]));
        if (diffs.length) failures.push(`${where}: boards differ (${diffs.map((k) => k + ': offline ' + JSON.stringify(pr.offline.view[k]).slice(0, 200) + ' online ' + JSON.stringify(ov[k]).slice(0, 200)).join('; ')})`);
        if (/teammate/.test(pr.label)) failures.push(`${where}: a teammate's ${/island/.test(pr.label) ? 'island' : 'ship'} was taken`);
      }
    }
  }

}

await browser.close();
server.close();
console.log(`Games ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}), sent from the wrong device ${totals.wrongTried}, hand-overs between people ${totals.handovers}, fog boards drawn and checked ${totals.renders} (${totals.drawnUnits} units drawn, ${totals.hiddenChecked} hidden enemy units not drawn); steps checked ${totals.raidSteps}, raids played ${JSON.stringify(totals.raids)}; islands taken by assault ships ${totals.captures}, by SEAL Teams ${totals.sealIslands}, lost with their dock ${totals.docksLost}, other island changes ${totals.otherIslandChanges}; ships taken by SEAL Teams ${totals.sealShips} (${totals.sealSharedTile} from a shared square), boarded ${totals.boardings}; docks and towers built ${totals.structures}; SEAL probes ${totals.probes} (${totals.probeOk} allowed; refused online ${totals.onlineRefused}, ${totals.silentRefusals} of them with no message; tried/allowed by target ${JSON.stringify(totals.probeKinds)}); turns reached (winner) ${totals.rounds.join(' ')}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Raid parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
if (totals.sealPastEscort.length) console.log('SEAL Team took a ship beside its escort:', [...new Set(totals.sealPastEscort)].slice(0, 6));
console.log('Raid parity check passed.');
process.exit(0);
