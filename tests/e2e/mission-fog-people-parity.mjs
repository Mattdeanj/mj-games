// Rules audit: the training missions and the Operation Trident campaign that start in fog or storms (07a-scenarios.js:
// Storm Front, and the foggy last chapter), played by people through the real tap path, offline and online. Each
// mission in each way it can be played (solo; co-op on this device; co-op online), built from the mission's own
// settings (getMissionSettings, with player 1 first, as startScenario does), so its setup (replaced fleets,
// reinforcements, forward scouts) is on the board. The taps are those of `gauntlet-fog-people-parity.mjs`: build keys
// as drawn, the Next key, taps the board lights, attacks; every pick replayed online from the seat's own device and
// refused from another. The fog checks for each person's turn:
//  1. a unit picked by hand or handed over by the Next key never lights a hidden enemy as a target, and the client
//     rules refuse a shot at one (canAttackTarget); the same shot sent online is refused too;
//  2. the Next key never hands over a unit only because a hidden enemy is in its reach (that would show it);
//  3. the build menu lights the same keys as it would if the hidden enemies weren't there;
//  4. the person only attacks what their side can see; the escort rule holds; no attack on your own side.
// Run: node tests/e2e/mission-fog-people-parity.mjs   ("Mission fog parity check passed.")   ROUNDS=3 SEED=3
// MISSIONS=tutorial,c1-shakedown plays those missions instead (clear weather too; the fog checks then find nothing hidden).
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const ROUNDS = Number(process.env.ROUNDS || 3);
const STEPS = Number(process.env.STEPS || 900);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 5309);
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
const people = [connect('mfp-a', 9791, 'fog-mission-host'), connect('mfp-b', 9792, 'fog-mission-wingman')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, seats, humans, cpus) {
  roomCounter += 1;
  const seatModes = {};
  for (const p of seats) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  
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

const viewSource = "(s) => ({ round: (s.gauntletRound || 0) + '/' + (s.gauntletPendingRound ?? '') + (s.harborTownCaptured ? ' taken' : ''),"
  + " harbor: JSON.stringify(s.harborTownRoundTurnCounts || {}), turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null,"
  + " banks: Object.entries(s.players || {}).filter(([, v]) => v && typeof v.bank === 'number').map(([p, v]) => p + ':' + (v && v.bank)).join(' '),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.owner + ':' + u.type + '@' + u.row + ',' + u.col + ':' + u.hp + (u.transportedByUnitId ? '>' + (s.units.find((x) => x.id === u.transportedByUnitId) || {}).type : '') + (u.dockedOnCarrierId ? '^' : '')).sort().join(' ') })";
const view = eval(viewSource);
const DICE = new Set(['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board', 'auto_attack', 'saturation_strike', 'bombard', 'seal_raid', 'deploy_seal']);

const { server, url } = await startTestServer(Number(process.env.PORT || 3274));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

const seatsOf = (settings) => page.evaluate((settings) => window.__nw.run(`(() => {
  const real = Math.random; Math.random = () => 0.5;
  try { const s = createInitialLocalGameState(normalizeGameSetupSettings(${JSON.stringify(settings)}));
    return { seats: Object.keys(s.players).map(Number), friendly: s.gauntletFriendlyPlayers || [1], enemy: s.gauntletEnemyPlayers || [] };
  } finally { Math.random = real; }
})()`), settings);

const playGame = (settings, seed, levels, humans, cpus) => page.evaluate(({ settings, seed, levels, humans, cpus, seededSource, viewSource, STEPS, STOP }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const humans = ${JSON.stringify(humans)};
  const cpus = ${JSON.stringify(cpus)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers,
    sight: lastLocalSightSeat, socket, lost: connectionWasLost, scroll: scrollTileIntoView };
  const rnd = (${seededSource})(${seed});
  let toast = null; let applied = null; let sent = null;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const view = ${viewSource};
  const DICE_TYPES = new Set(['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board', 'auto_attack', 'saturation_strike', 'bombard', 'seal_raid', 'deploy_seal']);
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
  const problems = [];
  const stats = { placed: 0, personPicks: 0, cpuPicks: 0, keys: 0, keysLit: 0, built: 0, nexts: 0, nextTaps: 0, taps: 0, attacks: 0, rounds: 0, captures: 0, wins: 0, hidden: 0, litTargets: 0, readyChecked: 0, menusCompared: 0, hiddenShots: 0 };
  const probes = [];
  const roundStates = [];
  showToast = (m) => { toast = m; };
  setReportMessage = () => {};
  scrollTileIntoView = () => {};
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
    const picks = [];
    let phaseActions = 0; let lastKey = '';
    const doTap = (action) => {
      selectedUnitId = action.unitIds ? null : action.unitId;
      selectedConvoyUnitIds = action.unitIds ? action.unitIds.slice() : null;
      pendingSpecialWeaponAction = null; pendingBuildPlacementUnitType = null;
      handleTileClick(action.tapRow, action.tapCol);
      selectedUnitId = null; selectedConvoyUnitIds = null;
    };
    const exec = (action) => {
      if (action.type === 'tap') return doTap(action);
      if (action.type === 'key') {
        // World-style maps (Three Isles): the Marine key asks for a gold square; the person taps one.
        pendingBuildPlacementUnitType = null; clearSelectionState();
        buildUnit(action.unitType);
        if (action.place && pendingBuildPlacementUnitType === action.unitType) handleTileClick(action.place[0], action.place[1]);
        pendingBuildPlacementUnitType = null;
        return;
      }
      return executeCpuAction(action);
    };
    const hiddenOf = (s, me) => s.units.filter((u) => u.hp > 0 && !u.transportedByUnitId && !u.dockedOnCarrierId && !areOwnersAllied(s, u.owner, me) && !isUnitVisibleToOwner(s, me, u));
    const tapsFor = (s, unitId) => {
      selectedUnitId = unitId; selectedConvoyUnitIds = null;
      let keys = [];
      try { const model = getSelectionModel(currentGameState); keys = [...model.validMoveKeys];
        const me = s.activePlayer; const u = s.units.find((x) => x.id === unitId);
        model.attackableTargetIds.forEach((id) => { const t = s.units.find((x) => x.id === id); stats.litTargets += 1; if (t && !isUnitVisibleToOwner(s, me, t)) problems.push('turn ' + s.turn + ' P' + me + ': a picked ' + u.type + ' lights a hidden ' + t.type + ' (P' + t.owner + ') as a target'); });
        hiddenOf(s, me).forEach((h) => { stats.hidden += 1; if (u && canAttackTarget(u, h, s)) { problems.push('turn ' + s.turn + ' P' + me + ': the client rules let a ' + u.type + ' shoot a hidden ' + h.type); }
          if (u && probes.length < 400 && Math.abs(u.row - h.row) + Math.abs(u.col - h.col) <= 4 && rnd() < 0.3) { stats.hiddenShots += 1; probes.push({ state: Object.assign(clone(s), { log: [] }), sent: ['attack', { attackerIds: [u.id], targetId: h.id }], where: 'turn ' + s.turn + ' P' + me + ' ' + u.type + '@' + u.row + ',' + u.col + ' at hidden ' + h.type + '@' + h.row + ',' + h.col }); } });
      } catch (e) { problems.push('getSelectionModel threw: ' + e.message); }
      selectedUnitId = null;
      return keys.map((k) => { const [r, c] = k.split(',').map(Number); return { type: 'tap', unitId, tapRow: r, tapCol: c }; });
    };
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
    renderGame = () => {};
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      const isPerson = humans.includes(me);
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; skippedReadyIds.clear(); lastNextReadyId = null; }
      localPlayerNumber = me;
      currentGameState = clone(state);
      const where = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' ' + state.phase + ' round ' + state.gauntletRound;
      let chosen;
      if (isPerson) {
        const listed = getLegalActions(clone(state), me).filter((a) => !['end_phase', 'end_turn', 'move', 'move_convoy'].includes(a.type));
        const attacks = listed.filter((a) => DICE_TYPES.has(a.type)).filter((a) => { const t = a.targetId && state.units.find((u) => u.id === a.targetId); return !t || isUnitVisibleToOwner(state, me, t); });
        const done = phaseActions >= 10 || rnd() < 0.07;
        if (${STOP} && state.turn > ${STOP}) return { picks, problems, stats, roundStates };
        if (state.phase === 'build') {
          // The build menu as drawn for this person: the keys that are lit.
          let lit = [];
          try {
            renderBuildButtons(currentGameState);
            lit = [...document.querySelectorAll('#build-unit-list button')].filter((b) => !b.disabled);
          } catch (e) { problems.push(where + ': renderBuildButtons threw: ' + e.message); }
          const types = lit.map((b) => {
            const label = b.dataset.sortLabel;
            return Object.keys(currentUnitRules).find((t) => (UNIT_LABELS[t] || t) === label);
          }).filter((t) => t && t !== 'marine_raider');
          stats.keysLit += types.length;
          const hiddenNow = hiddenOf(state, me);
          if (hiddenNow.length) {
            const seen = clone(state); seen.units = seen.units.filter((u) => !hiddenNow.some((h) => h.id === u.id));
            currentGameState = seen;
            let seenTypes = [];
            try { renderBuildButtons(currentGameState); seenTypes = [...document.querySelectorAll('#build-unit-list button')].filter((b) => !b.disabled).map((b) => b.dataset.sortLabel).sort(); } catch (e) { problems.push(where + ': renderBuildButtons (seen) threw: ' + e.message); }
            currentGameState = clone(state);
            const litNow = lit.map((b) => b.dataset.sortLabel).sort();
            stats.menusCompared += 1;
            if (JSON.stringify(seenTypes) !== JSON.stringify(litNow)) problems.push(where + ': the build menu changes with hidden enemies (' + hiddenNow.map((h) => h.type + '@' + h.row + ',' + h.col).slice(0, 3).join(' ') + '): lit ' + litNow.join('/') + ' vs ' + seenTypes.join('/'));
            try { renderBuildButtons(currentGameState); } catch (e) {}
          }
          if (!done && types.length && rnd() < 0.7) {
            chosen = { type: 'key', unitType: types[Math.floor(rnd() * types.length)] }; stats.keys += 1;
            const cells = chosen.unitType === 'marine' ? getWorldMarineDropCells(currentGameState) : [];
            if (cells.length) { const c = cells[Math.floor(rnd() * cells.length)]; chosen.place = [c.row, c.col]; stats.placed += 1; }
          }
          else chosen = { type: 'end_turn' };
        } else if (state.phase === 'action') {
          if (done) chosen = { type: 'end_phase' };
          else if (rnd() < 0.5) {
            // The Next key: it hands over a unit that can still act.
            const ready = getReadyUnits(currentGameState);
            const hiddenNow = hiddenOf(state, me);
            if (hiddenNow.length) {
              const seen = clone(state); seen.units = seen.units.filter((u) => !hiddenNow.some((h) => h.id === u.id));
              const seenReady = new Set(computeReadyUnits(seen).map((u) => u.id));
              stats.readyChecked += ready.length;
              ready.filter((u) => !seenReady.has(u.id)).forEach((u) => problems.push(where + ': the Next key counts ' + u.type + '@' + u.row + ',' + u.col + ' ready only because of hidden enemies'));
            }
            const nextBtn = document.getElementById('next-ready-button');
            selectedUnitId = null; lastNextReadyId = null;
            selectNextReadyUnit();
            const given = selectedUnitId ? state.units.find((u) => u.id === selectedUnitId) : null;
            selectedUnitId = null;
            stats.nexts += 1;
            if (given) {
              if (given.owner !== me) problems.push(where + ': the Next key handed over P' + given.owner + ' ' + given.type);
              const taps = tapsFor(state, given.id);
              const shots = attacks.filter((a) => [a.attackerId, a.actorId, a.unitId].includes(given.id));
              if (!taps.length && !shots.length && !(getAttackableTargets(given, state).length)) problems.push(where + ': the Next key handed over ' + given.type + '@' + given.row + ',' + given.col + ' with no move or shot (reach ' + JSON.stringify(findReachableTiles(given, currentGameState).validMoves.filter(([r, c]) => r !== given.row || c !== given.col).slice(0, 6)) + ', on land ' + (WorldMap.isWorldState(state) && WorldMap.isTroopOnLand(given, state)) + ', moved ' + !!given.movedThisTurn + ', model ' + (() => { selectedUnitId = given.id; const m = getSelectionModel(currentGameState); selectedUnitId = null; return Object.keys(m).filter((k) => m[k] && m[k].size).map((k) => k + ':' + [...m[k]].slice(0, 4).join('/')).join(' '); })() + ', territory ' + (WorldMap.isWorldState(state) ? WorldMap.getTerritoryAt(state, given.row, given.col) + ' -> ' + findReachableTiles(given, currentGameState).validMoves.map(([r, c]) => WorldMap.getTerritoryAt(state, r, c)).join(',') : '') + ')');
              if (shots.length && rnd() < 0.5) { chosen = shots[Math.floor(rnd() * shots.length)]; stats.attacks += 1; }
              else if (taps.length) { chosen = taps[Math.floor(rnd() * taps.length)]; stats.nextTaps += 1; }
            } else if (ready.length) problems.push(where + ': the Next key handed nothing over with ' + ready.length + ' ready');
          }
          if (!chosen) {
            const own = state.units.filter((u) => u.owner === me && u.hp > 0 && !u.transportedByUnitId && !getUnitRule(u).isStructure && u.type !== 'flag_bridge');
            const u = own.length ? own[Math.floor(rnd() * own.length)] : null;
            const taps = u ? tapsFor(state, u.id) : [];
            if (attacks.length && (rnd() < 0.4 || !taps.length)) { chosen = attacks[Math.floor(rnd() * attacks.length)]; stats.attacks += 1; }
            else if (taps.length) { chosen = taps[Math.floor(rnd() * taps.length)]; stats.taps += 1; }
            else chosen = listed.length ? listed[Math.floor(rnd() * listed.length)] : { type: 'end_phase' };
          }
        } else chosen = { type: 'end_phase' };
        stats.personPicks += 1;
      } else {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats, roundStates }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
      }
      const tgt = chosen.targetId ? state.units.find((u) => u.id === chosen.targetId) : null;
      if (tgt && DICE_TYPES.has(chosen.type) && (tgt.owner === me || areOwnersAllied(state, me, tgt.owner))) problems.push(where + ' attacks its own side: ' + chosen.type + ' -> P' + tgt.owner + ' ' + tgt.type);
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: where + ': ' + chosen.type + ' ' + played.offline.error, picks, problems, stats, roundStates };
      if (played.offline.error && !['end_phase', 'end_turn'].includes(chosen.type) && !(chosen.type === 'tap' && /blocked/.test(played.offline.error))) problems.push(where + ': offline refuses ' + JSON.stringify(chosen) + ': ' + played.offline.error);
      applied = played.after;
      if (applied && chosen.type === 'key') {
        stats.built += 1;
        const fresh = applied.units.filter((u) => !state.units.some((x) => x.id === u.id) && u.owner === me);
        const anchor = (() => { currentGameState = clone(state); localPlayerNumber = me; return getBuildAnchorForPlayer(me); })();
        if (!fresh.length) problems.push(where + ': the lit ' + chosen.unitType + ' key built nothing');
        fresh.filter((u) => !u.transportedByUnitId && !u.dockedOnCarrierId).forEach((u) => {
          if (chosen.place) { const t0 = WorldMap.getTerritoryAt(state, chosen.place[0], chosen.place[1]); const t1 = WorldMap.getTerritoryAt(state, u.row, u.col); if (t0 !== t1) problems.push(where + ': Marine placed in ' + t0 + ' (' + chosen.place + ') landed in ' + t1 + ' at ' + u.row + ',' + u.col); return; }
          if (!anchor || u.row !== anchor.row || u.col !== anchor.col) problems.push(where + ': ' + u.type + ' built at ' + u.row + ',' + u.col + ', not at the yard ' + (anchor ? anchor.row + ',' + anchor.col : '(none)'));
        });
        const ownYard = (state.shipyards || []).some((y) => anchor && y.row === anchor.row && y.col === anchor.col && (y.player === me || (isHarborTownMode(state) && areOwnersAllied(state, y.player, me))));
        if (anchor && !ownYard) problems.push(where + ': the build key used a yard that is not the side\\'s own (' + anchor.row + ',' + anchor.col + ')');
      }
      if (applied && played.sent) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: view(applied), action: chosen, person: isPerson, offLog: (applied.log || []).slice((state.log || []).length) });
      if (applied && played.offline.ok && !played.sent && !['end_phase', 'end_turn'].includes(chosen.type)) problems.push(where + ': ' + JSON.stringify(chosen) + ' plays offline but sends nothing online');
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => problems.push(where + ': escort rule broken offline, ' + chosen.type + ': ' + b));
      if (applied) {
        const r0 = state.gauntletRound || 1; const r1 = applied.gauntletRound || 1;
        const harborJump = isHarborTownMode(state) && r1 === 5 && r0 <= 4;
        const capture = isHarborTownMode(state) && applied.harborTownCaptured && !state.harborTownCaptured;
        if (capture) stats.captures += 1;
        if (r1 !== r0 || capture) {
          if (r1 !== r0) stats.rounds += 1;
          if (r1 !== r0 && !harborJump && !capture && r1 !== r0 + 1) problems.push(where + ': round went ' + r0 + ' -> ' + r1);
          if (r1 !== r0 && !capture && chosen.type !== 'end_turn') problems.push(where + ': round ' + r0 + ' -> ' + r1 + ' during ' + chosen.type);
          if (roundStates.length < 14) roundStates.push(clone(applied));
        }
        if (applied.winner && !state.winner) {
          stats.wins += 1;
          // Carrier elimination: the game ends only when every side but the winner's has lost its carriers.
          if (applied.objectiveMode === 'carrier_elimination' || (applied.settings || {}).objectiveMode === 'carrier_elimination' || settings.objectiveMode === 'carrier_elimination') {
            const afloat = applied.units.filter((u) => u.type === 'carrier' && u.hp > 0 && !areOwnersAllied(applied, u.owner, applied.winner) && u.owner !== applied.winner);
            if (afloat.length) problems.push(where + ': P' + applied.winner + ' won after ' + chosen.type + ' with enemy carriers afloat: ' + afloat.map((u) => 'P' + u.owner + '@' + u.row + ',' + u.col).join(' '));
            stats.endedBy = (stats.endedBy || '') + chosen.type + ' ';
          }
        }
      }
      phaseActions += 1;
      if (!applied || JSON.stringify(applied.units) === JSON.stringify(state.units) && applied.phase === state.phase && applied.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type) && JSON.stringify(applied.players) === JSON.stringify(state.players)) {
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
    }
    return { probes, picks, problems, stats, roundStates, end: { turn: state.turn, winner: state.winner, round: state.gauntletRound } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight; scrollTileIntoView = real.scroll;
    selectedUnitId = null; selectedConvoyUnitIds = null; pendingBuildPlacementUnitType = null;
  }
})()`.replace('DICE_TYPES_SOURCE', '')), { settings, seed, levels, humans, cpus, seededSource, viewSource, STEPS, STOP: Number(process.env.STOP_AT_TURN || 0) });

// The round banner, as the device draws it: each round state goes through the real applyGameState.
const bannerCheck = (states, humans, cpus) => page.evaluate(({ states, humans, cpus }) => window.__nw.run(`(() => {
  const states = ${JSON.stringify(states)};
  const out = [];
  const real = { cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers, persist: persistLocalGame };
  localCpuPlayerNumbers = ${JSON.stringify(cpus)}; localControlledPlayerNumbers = ${JSON.stringify(humans)};
  persistLocalGame = () => {};
  try {
    let prev = null;
    for (const s of states) {
      document.querySelectorAll('.gauntlet-round-banner').forEach((b) => b.remove());
      lastAnnouncedGauntletRound = prev;
      combatResolutionAnimationActive = false;
      applyGameState(JSON.parse(JSON.stringify(s)), undefined, { skipProjectileDelay: true });
      const banners = [...document.querySelectorAll('.gauntlet-round-banner')].map((b) => b.textContent);
      const want = getWaveBannerText(s);
      const changed = s.gauntletRound !== prev;
      if (changed && (banners.length !== 1 || banners[0] !== want)) out.push('round ' + s.gauntletRound + (s.harborTownCaptured ? ' (harbor taken)' : '') + ': banner ' + JSON.stringify(banners) + ', expected ' + JSON.stringify(want));
      if (!changed && banners.length) out.push('round ' + s.gauntletRound + ': a banner again ' + JSON.stringify(banners));
      prev = s.gauntletRound;
    }
  } catch (e) { out.push('applyGameState threw: ' + e.message); }
  finally { localCpuPlayerNumbers = real.cpus; localControlledPlayerNumbers = real.controlled; persistLocalGame = real.persist; document.querySelectorAll('.gauntlet-round-banner').forEach((b) => b.remove()); }
  return out;
})()`), { states, humans, cpus });

const totals = { placed: 0, games: 0, picks: 0, compared: 0, wrongTried: 0, banners: 0, personPicks: 0, cpuPicks: 0, keys: 0, keysLit: 0, built: 0, nexts: 0, nextTaps: 0, taps: 0, attacks: 0, rounds: 0, captures: 0, wins: 0, ends: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}${a.tapRow !== undefined ? ` tap ${a.tapRow},${a.tapCol}` : ''}`;
};
const failures = [];
const missions = await page.evaluate((only) => window.__nw.run(`ALL_MISSIONS.map((m) => ({ id: m.id, coop: Boolean(m.coop),
  settings: { solo: getMissionSettings(m, 'solo'), 'coop-local': getMissionSettings(m, 'coop-local'), 'coop-online': getMissionSettings(m, 'coop-online') } }))
  .filter((m) => ${JSON.stringify(only)} ? ${JSON.stringify(only)}.split(',').includes(m.id) : ['foggy', 'stormy'].includes(m.settings.solo.weatherMode))`), process.env.MISSIONS || '');
if (!process.env.MISSIONS && missions.length < 2) failures.push(`expected the foggy and stormy missions, found ${missions.map((m) => m.id).join(', ') || 'none'}`);
let g = -1;
for (let round = 0; round < ROUNDS; round += 1) for (const mission of missions) for (const playMode of ['solo', 'coop-local', 'coop-online']) {
  if (playMode !== 'solo' && !mission.coop) continue;
  g += 1;
  const settings = { ...mission.settings[playMode], firstPlayer: 1 };
  const mode = mission.id;
  const seatModes = settings.seatModes || { 1: 'host' };
  const seats = Object.keys(seatModes).map(Number);
  const humans = seats.filter((p) => seatModes[p] !== 'cpu');
  const cpus = seats.filter((p) => seatModes[p] === 'cpu');
  const info = { seats, friendly: humans };
  const levels = Object.fromEntries(seats.map((p) => [p, 1 + Math.floor(rand() * 5)]));
  const label = `${mission.id} ${playMode} (${settings.boardLayoutMode}/${settings.weatherMode}) people ${humans.join(',')} computers ${cpus.join(',') || '-'} #${g}`;
  if (process.env.ONLY && Number(process.env.ONLY) !== g) { rand(); continue; }
  if (process.env.VERBOSE) console.log('game', label);
  const roomInfo = await openRoom({ ...settings }, seats, humans, cpus);
  const out = await playGame(settings, Math.floor(rand() * 1e9), levels, humans, cpus);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  Object.keys(out.stats || {}).filter((k) => typeof out.stats[k] === 'number').forEach((k) => { totals[k] += out.stats[k]; });
  if (process.env.VERBOSE) console.log('  ended by', out.stats?.endedBy);
  totals.fog = totals.fog || { hidden: 0, litTargets: 0, readyChecked: 0, menusCompared: 0, hiddenShots: 0 }; ['hidden', 'litTargets', 'readyChecked', 'menusCompared', 'hiddenShots'].forEach((k) => { totals.fog[k] += (out.stats || {})[k] || 0; });
  if (out.end) totals.ends.push(`${mode}${out.end.winner ? (info.friendly.includes(out.end.winner) ? ' won' : ' lost') : ' unfinished'} t${out.end.turn}`);
  const banners = await bannerCheck(out.roundStates || [], humans, cpus);
  totals.banners += (out.roundStates || []).length;
  banners.forEach((b) => failures.push(`${label}: banner: ${b}`));
  for (const pr of out.probes || []) {
    totals.probed = (totals.probed || 0) + 1;
    const owner = roomInfo.owner[pr.state.activePlayer];
    const tried = serverTry(roomInfo, pr.state, pr.sent, 7, owner);
    if (!tried.error) failures.push(`${label} ${pr.where}: online lets the shot at a hidden ship through`);
  }
  for (const p of out.picks || []) {
    totals.picks += 1;
    const st = p.state;
    const seat = st.activePlayer;
    const where = `${label} turn ${st.turn} P${seat}${p.person ? '' : ' (computer)'} ${st.phase} round ${st.gauntletRound}`;
    const owner = roomInfo.owner[seat];
    for (const other of people) {
      if (other === owner || !Object.values(roomInfo.owner).includes(other)) continue;
      totals.wrongTried += 1;
      const wrong = serverTry(roomInfo, st, p.sent, p.seed, other);
      if (!wrong.error || wrong.changed) failures.push(`${where}: online lets another person (${other.id}) send ${describe(st, p.action)} (${p.sent[0]})`);
    }
    const online = serverTry(roomInfo, st, p.sent, p.seed, owner);
    if (online.error) { failures.push(`${where}: online refuses ${describe(st, p.action)} (${p.sent[0]}): ${online.error}`); continue; }
    if ((p.offLog || []).some((l) => /massed/.test(String(l)))) continue;
    totals.compared += 1;
    const ov = view(online.state);
    const keys = DICE.has(p.action.type) ? Object.keys(p.view).filter((k) => k !== 'units') : Object.keys(p.view);
    const diffs = keys.filter((k) => p.view[k] !== ov[k]).map((k) => {
      if (k !== 'units') return `${k}: offline ${p.view[k]} online ${ov[k]}`;
      const A = new Set(p.view.units.split(' ')); const B = new Set(ov.units.split(' '));
      return `units: offline only ${[...A].filter((x) => !B.has(x)).slice(0, 4).join(' ')} / online only ${[...B].filter((x) => !A.has(x)).slice(0, 4).join(' ')}`;
    });
    if (diffs.length) failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}`);
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games}: ${totals.ends.join(', ')}.`);
console.log(`Picks compared online ${totals.compared} of ${totals.picks} (wrong-seat tries ${totals.wrongTried}); people's picks ${totals.personPicks}, computer picks ${totals.cpuPicks}.`);
console.log(`Build keys pressed ${totals.keys} (lit keys seen ${totals.keysLit}, built ${totals.built}, Marines placed on a gold square ${totals.placed}); Next pressed ${totals.nexts} (taps after it ${totals.nextTaps}); other taps ${totals.taps}; attacks ${totals.attacks}; rounds moved on ${totals.rounds}, harbor captures ${totals.captures}, wins ${totals.wins}; banners checked ${totals.banners}.`);
console.log(`Fog: ${totals.fog?.hidden || 0} hidden enemies checked against picked units (${totals.fog?.litTargets || 0} targets lit), ${totals.fog?.readyChecked || 0} Next-key units checked, ${totals.fog?.menusCompared || 0} build menus compared, ${totals.probed || 0} shots at hidden ships tried online.`);
if (pageErrors.length) failures.push(...[...new Set(pageErrors)].slice(0, 5).map((e) => `page error: ${e}`));
if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  [...new Set(failures)].slice(0, 40).forEach((f) => console.log(' - ' + f));
  process.exit(1);
}
console.log('Mission fog parity check passed.');
process.exit(0);
