// Rules audit: fog and storm games played through by the computer, offline and online. Games start from the
// lobby's own settings (fog or storm, 2-4 fleets, free-for-all and team games, four maps, carrier, King of the
// Hill, domination and Pirate Killer games, levels 1-5 per seat) and are played offline by the computer for
// every seat, so hidden units, drifting icebergs, drones and radar come along a real game. Checked:
//  1. the fair view: no action the computer picks, and none it lists from its own view, names an enemy unit
//     (or anything riding on one) hidden from its team at that moment;
//  2. at sampled moments every action listed from the computer's view (moves resolved against the real board
//     as a person's tap is, `resolveCpuFogMove`) goes through offline (`executeCpuAction`) and online (its
//     message into a server room);
//  3. every pick, end of phase and end of turn included (icebergs drift and pirates sail at a turn's start),
//     is sent to the server with the same dice, and the two boards must agree on every unit's square and hit
//     points, island holders, points, whose turn and the winner;
//  4. offline along the way: no attack on your own side; the escort rule; a used-up move never comes back.
// TEAMS=1: every game 4 fleets in two teams (2 v 2 or 3 v 1); then also 5. every teammate's unit (and anything
//     riding on one) is in the computer's sight (fog is shared by a team), and no action it picks or lists aims at
//     a teammate.
// Run: node tests/e2e/cpu-fog-game-parity.mjs   ("CPU fog game parity check passed.")   GAMES=24 SEED=3 TEAMS=1
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 16);
const STEPS = Number(process.env.STEPS || 520);
const EVERY = Number(process.env.EVERY || 12);
const MAX_LISTED = Number(process.env.MAX_LISTED || 160);
const SEED = Number(process.env.SEED || 1);
const TEAMS = process.env.TEAMS === '1';
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 104729);
const pick = (list) => list[Math.floor(rand() * list.length)];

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
const client = connect('cf1', 9536, 'cpu-fog-game-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', weatherMode: 'foggy', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');
const room = () => getRoomRecordForTests(roomId);
const serverTry = (state, [event, payload], diceSeed) => {
  const r = room();
  const realRandom = Math.random;
  if (diceSeed !== undefined) Math.random = seeded(diceSeed);
  r.state = JSON.parse(JSON.stringify(state));
  r.undoMoveState = null; r.undoMovePlayer = null;
  client.emitted.length = 0;
  const before = JSON.stringify(r.state);
  try { client.send(event, payload); } finally { Math.random = realRandom; }
  const error = client.emitted.find(([e]) => e === 'game_error');
  if (error) return { error: error[1].message };
  return JSON.stringify(room().state) === before ? { error: '(nothing changed)' } : { ok: true, state: room().state };
};

const flagViewSource = "(s) => ({ hill: JSON.stringify(Object.fromEntries(Object.entries(s.hillPoints || {}).filter((e) => e[1]))),"
  + " pirates: JSON.stringify(Object.fromEntries(Object.entries(s.piratePoints || {}).filter((e) => e[1]))),"
  + " islands: (s.islands || []).map((i) => (i.owner || '-') + (i.hasDock ? 'd' : '')).join(','),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3256));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('framenavigated', (f) => { if (process.env.VERBOSE && f === page.mainFrame()) console.log('navigated', f.url()); });
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// One game played offline by the computer for every seat; returns the sampled states, each with
// the result of every listed action offline and the message it sends online.
const playGame = (settings, seed, levels) => page.evaluate(({ settings, seed, levels, seededSource, flagViewSource, STEPS, EVERY, MAX_LISTED, TEAMS }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers };
  const rnd = (${seededSource})(${seed});
  let toast = null; let applied = null; let sent = null;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const isEscortBreak = (before, after, action) => {
    const out = [];
    const actors = new Set([action.attackerId, action.actorId, action.unitId, ...(action.unitIds || [])].filter(Boolean));
    before.units.forEach((u) => {
      if (actors.has(u.id)) return; // return fire on the attacker: an open question for the owner
      if (u.type === 'destroyer' || u.hp <= 0 || u.dockedOnCarrierId || u.transportedByUnitId) return;
      const now = after.units.find((x) => x.id === u.id);
      if (!now || now.owner !== u.owner || !(now.hp < u.hp)) return;
      if (now.row !== u.row || now.col !== u.col) return; // it moved (a mine on the way, return fire on the move)
      const escorts = after.units.filter((x) => x.type === 'destroyer' && x.owner === u.owner && x.row === u.row && x.col === u.col && x.hp > 0 && !x.dockedOnCarrierId && !x.transportedByUnitId
        && before.units.some((b) => b.id === x.id && b.row === u.row && b.col === u.col));
      if (escorts.length) out.push(u.type + '@' + u.row + ',' + u.col + ' lost ' + (u.hp - now.hp) + ' with ' + escorts.length + ' escort(s) afloat');
    });
    return out;
  };
  // Enemy units hidden from this fleet's team right now, and anything riding on them (as getCpuFogView).
  const hiddenFrom = (s, player) => {
    const ids = new Set();
    if (!isFogWeather(s)) return ids;
    s.units.forEach((u) => { if (!areOwnersAllied(s, u.owner, player) && !isUnitVisibleToOwner(s, player, u)) ids.add(u.id); });
    s.units.forEach((u) => { if ((u.dockedOnCarrierId && ids.has(u.dockedOnCarrierId)) || (u.transportedByUnitId && ids.has(u.transportedByUnitId))) ids.add(u.id); });
    return ids;
  };
  const namesHidden = (a, hidden) => [a.unitId, a.actorId, a.attackerId, a.targetId, ...(a.unitIds || [])].filter((id) => id && hidden.has(id));
  const cheats = [];
  const fog = { hiddenSeen: 0, hiddenMax: 0, resolvedShort: 0, blocked: 0, icebergMoves: 0, mateUnitsInSight: 0, mateTargets: 0, gathered: 0 };
  // Team games: fog is shared, so every teammate's unit (and what rides on it) is in sight.
  const mateOutOfSight = (s, player) => {
    if (!isFogWeather(s)) return [];
    const out = [];
    s.units.forEach((u) => {
      if (u.hp <= 0 || u.owner === player || !areOwnersAllied(s, u.owner, player)) return;
      fog.mateUnitsInSight += 1;
      if (!isUnitVisibleToOwner(s, player, u)) out.push('P' + u.owner + ' ' + u.type + '@' + u.row + ',' + u.col);
    });
    return out;
  };
  showToast = (m) => { toast = m; };
  renderGame = () => {};
  setReportMessage = () => {};
  try {
    Math.random = rnd;
    const normalized = normalizeGameSetupSettings(settings);
    gameSetupSettings = normalized;
    let state = clone(createInitialLocalGameState(normalized));
    // The computer plays every seat offline; online the host's device drives the computer seats.
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, 'cpu']));
    state.cpuLevels = Object.fromEntries(Object.keys(state.players).map((p) => [p, levels[p] || 2]));
    // As a lobby of computer seats sets it (offline turn starts read it, e.g. continent Marines).
    localCpuPlayerNumbers = Object.keys(state.players).map(Number);
    clearCpuFogSightings();
    const samples = [];
    let phaseActions = 0; let lastKey = '';
    const escortBreaks = [];
    const runOne = (base, action, diceSeed) => {
      currentGameState = clone(base);
      toast = null; applied = null;
      let offline;
      try {
        if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
        executeCpuAction(action);
        offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; } finally { Math.random = rnd; }
      const after = applied && diceSeed !== undefined ? clone(applied) : null;
      if (applied && !['end_phase', 'end_turn'].includes(action.type)) {
        isEscortBreak(base, applied, action).forEach((b) => escortBreaks.push(action.type + ': ' + b));
      }
      currentGameState = clone(base);
      sent = null;
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      try { executeCpuAction(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
      return { action, offline, sent, after };
    };
    const flagChecks = [];
    const picks = [];
    const flagView = ${flagViewSource};
    const events = { hillPoints: 0, piratePoints: 0, piratesSunk: 0, wins: 0, territoryWins: 0, holderChanges: 0 };
    const score = (rec, p) => Number((rec || {})[p] || 0);
    const isPirate = (u) => isPirateOwner(u.owner, u.type);
    applyLocalResolvedState = (s) => { applied = s; };
    applyGameState = (s) => { applied = s; };
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      localPlayerNumber = me;
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      const sample = step % ${EVERY} === ${EVERY} - 1;
      currentGameState = clone(state);
      const hidden = hiddenFrom(state, me);
      fog.hiddenSeen += hidden.size; fog.hiddenMax = Math.max(fog.hiddenMax, hidden.size);
      if (${TEAMS} && step % 4 === 0) mateOutOfSight(state, me).forEach((m) => cheats.push('turn ' + state.turn + ' P' + me + ' cannot see teammate ' + m));
      let chosen;
      try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, samples, escortBreaks, cheats, fog }; }
      if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
      const chosenTarget = chosen.targetId ? state.units.find((u) => u.id === chosen.targetId) : null;
      if (chosenTarget && chosenTarget.owner !== me && areOwnersAllied(state, me, chosenTarget.owner)) fog.mateTargets += 1;
      if (chosenTarget && ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board'].includes(chosen.type)
        && (chosenTarget.owner === me || areOwnersAllied(state, me, chosenTarget.owner))) cheats.push('turn ' + state.turn + ' P' + me + ' picked ' + chosen.type + ' at its own side (P' + chosenTarget.owner + ' ' + chosenTarget.type + ')');
      if (namesHidden(chosen, hidden).length) cheats.push('turn ' + state.turn + ' P' + me + ' picked ' + JSON.stringify(chosen) + ' naming hidden ' + namesHidden(chosen, hidden).join(','));
      if (sample) {
        currentGameState = clone(state);
        // What the computer can list from its own view, played on the real board as its picks are.
        const view = Object.assign(clone(state), { cpuFogView: isFogWeather(state) || undefined, units: clone(state).units.filter((u) => !hidden.has(u.id)) });
        let listed = [];
        getLegalActions(view, me).forEach((a) => {
          if (namesHidden(a, hidden).length) { cheats.push('turn ' + state.turn + ' P' + me + ' lists ' + JSON.stringify(a) + ' naming hidden units'); return; }
          const r = resolveCpuFogMove(state, a);
          if (!r) { fog.blocked += 1; return; }
          if (r !== a) fog.resolvedShort += 1;
          listed.push(r);
        });
        if (listed.length > ${MAX_LISTED}) {
          const shuffled = listed.map((a) => [rnd(), a]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
          listed = shuffled.slice(0, ${MAX_LISTED});
        }
        const ownSide = [];
        listed.forEach((a) => {
          const tgt = a.targetId ? state.units.find((u) => u.id === a.targetId) : null;
          if (tgt && ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board'].includes(a.type)
            && (tgt.owner === me || areOwnersAllied(state, me, tgt.owner))) ownSide.push(a.type + ' -> P' + tgt.owner + ' ' + tgt.type);
        });
        const results = listed.map((a) => runOne(state, a));
        const picked = runOne(state, chosen);
        samples.push({ state: clone(state), results, picked, ownSide });
      }
      // Play the pick offline, with dice the server gets too.
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: 'executeCpuAction ' + played.offline.error + ' on ' + chosen.type, samples, escortBreaks, flagChecks, picks, events, cheats, fog };
      applied = played.after;
      if (applied && played.sent) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: flagView(applied), action: chosen, offLog: (applied.log || []).slice((state.log || []).length) });
      if (applied) {
        const why = 'turn ' + state.turn + ' P' + me + ' ' + chosen.type;
        const newLog = (applied.log || []).slice((state.log || []).length).join(' | ');
        const pn = Object.keys(applied.players).map(Number);
        if (applied.hill && state.hill && getHillController(state) !== getHillController(applied)) events.holderChanges += 1;
        pn.forEach((p) => {
          const dh = score(applied.hillPoints, p) - score(state.hillPoints, p);
          if (dh) {
            events.hillPoints += dh;
            // Paid at the start of p's own turn, one point, while p holds the hill.
            if (dh !== 1) flagChecks.push(why + ': P' + p + ' hill points moved by ' + dh);
            if (applied.activePlayer !== p && !applied.winner) flagChecks.push(why + ': P' + p + ' got a hill point but P' + applied.activePlayer + ' is to play');
            if (getHillController(applied) !== p) flagChecks.push(why + ': P' + p + ' got a hill point while the hill is held by ' + getHillController(applied));
            if (applied.objectiveMode !== 'king_of_hill') flagChecks.push(why + ': hill points outside King of the Hill');
          }
          const dp = score(applied.piratePoints, p) - score(state.piratePoints, p);
          if (dp) {
            events.piratePoints += dp;
            // A pirate that appears and sinks in the same step (a raid onto a mine) counts too.
            const sunk = state.units.filter((u) => isPirate(u) && u.hp > 0 && !applied.units.some((x) => x.id === u.id && x.hp > 0)).length + (newLog.match(/A pirate ship appeared/g) || []).length;
            if (dp < 0 || dp > sunk) flagChecks.push(why + ': P' + p + ' pirate points moved by ' + dp + ' with ' + sunk + ' pirate(s) sunk (' + newLog + ')');
            if (applied.objectiveMode !== 'pirate_killer') flagChecks.push(why + ': pirate points outside Pirate Killer');
          }
        });
        events.piratesSunk += state.units.filter((u) => isPirate(u) && u.hp > 0 && !applied.units.some((x) => x.id === u.id && x.hp > 0)).length;
        if (applied.winner && !state.winner) {
          events.wins += 1;
          if (WorldMap.isWorldState(applied) && WorldMap.getTerritoryWinner(applied, pn) === applied.winner) events.territoryWins += 1;
          else if (['king_of_hill', 'pirate_killer'].includes(applied.objectiveMode)) {
            const rec = applied.objectiveMode === 'king_of_hill' ? applied.hillPoints : applied.piratePoints;
            const target = applied.objectiveMode === 'king_of_hill' ? (applied.hill?.pointsToWin ?? 5) : 10;
            const mine = score(rec, applied.winner);
            if (mine < target) flagChecks.push(why + ': P' + applied.winner + ' won with ' + mine + '/' + target + ' points (' + newLog + ')');
            const beaten = pn.filter((p) => !areOwnersAllied(applied, p, applied.winner) && score(rec, p) >= mine);
            if (beaten.length) flagChecks.push(why + ': P' + applied.winner + ' won with ' + mine + ' while P' + beaten.join(',') + ' had as many');
          }
        }
      }
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => escortBreaks.push('pick ' + chosen.type + ': ' + b));
      phaseActions += 1;
      if (applied) fog.icebergMoves += applied.units.filter((u) => u.type === 'iceberg' && state.units.some((x) => x.id === u.id && (x.row !== u.row || x.col !== u.col))).length;
      if (applied) {
        applied.units.forEach((u) => {
          const was = state.units.find((x) => x.id === u.id);
          // A unit whose move is used up never gets it back in the same turn.
          // (World map troops that win a battle advance into the land they took, and may keep attacking.)
          // (Domination and island games: troops that take an island by moving onto it advance the same way.)
          const advance = ['attack', 'move', 'move_convoy'].includes(chosen.type) && (applied.log || []).slice((state.log || []).length).some((l) => /troops took|won the battle for .* moved in/.test(String(l)));
          // (World map: troops on one territory stand together on its army square; when that square changes,
          // e.g. an enemy dock on a nearer square is destroyed, they gather there on the next move. Same land, no move.)
          const terr = (r, c) => { const t = WorldMap.isWorldState(state) ? WorldMap.getTerritoryAt(state, r, c) : null; return t && typeof t === 'object' ? t.id : t; };
          const gathered = was && WorldMap.isWorldState(state) && WorldMap.isTroopOnLand(u, applied) && terr(was.row, was.col) != null && terr(was.row, was.col) === terr(u.row, u.col);
          if (gathered && (u.row !== was.row || u.col !== was.col)) fog.gathered += 1;
          if (!advance && !gathered && was && was.movedThisTurn && !was.transportedByUnitId && !was.dockedOnCarrierId && was.owner === u.owner && was.turnKey === u.turnKey
            && (u.row !== was.row || u.col !== was.col) && !u.transportedByUnitId && !u.dockedOnCarrierId && applied.turn === state.turn && applied.activePlayer === state.activePlayer) {
            escortBreaks.push('MOVE ' + JSON.stringify(chosen) + ' moved ' + u.id + ' again after its move was used up; before: ' + JSON.stringify(was && { row: was.row, col: was.col, moved: was.movedThisTurn, rem: was.remainingMove, t: was.transportedByUnitId }) + ' after: ' + JSON.stringify({ row: u.row, col: u.col, t: u.transportedByUnitId, d: u.dockedOnCarrierId, moved: u.movedThisTurn }) + ' log: ' + JSON.stringify(applied.log.slice(-4)));
          }
        });
      }
      if (!applied || JSON.stringify(applied.units) === JSON.stringify(state.units) && applied.phase === state.phase && applied.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type)) {
        // Stalled: the game loop ends the phase.
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
      if (step === ${STEPS} - 1) break;
    }
    return { samples, escortBreaks, flagChecks, picks, events, cheats, fog, end: { turn: state.turn, winner: state.winner } };
  } finally {
    Object.assign(window, {});
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
  }
})()`), { settings, seed, levels, seededSource, flagViewSource, STEPS, EVERY, MAX_LISTED, TEAMS });

const failures = [];
const tally = {};
const totals = { games: 0, samples: 0, actions: 0, rounds: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = ['carrier_elimination', 'king_of_hill', 'domination', 'pirate_killer'][g % 4];
  const localPlayerCount = TEAMS ? 4 : pick([2, 2, 3, 4]);
  const teamModes = TEAMS ? ['p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] : { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const settings = {
    objectiveMode,
    boardLayoutMode: pick(['random', 'open_ocean', 'three_isles', 'arctic']),
    weatherMode: Math.floor(g / 4) % 2 ? 'stormy' : 'foggy',
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${settings.weatherMode}/${objectiveMode}/${settings.boardLayoutMode}/${localPlayerCount}p/${settings.localTeamMode} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  const out = await playGame(settings, gameSeed, levels);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.escortBreaks || []).forEach((b) => failures.push(b.startsWith('MOVE ') ? `${label}: offline, ${b.slice(5)}` : `${label}: escort rule broken offline: ${b}`));
  if (out.end) totals.rounds.push(`${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
  (out.flagChecks || []).forEach((f) => failures.push(`${label}: offline, ${f}`));
  (out.cheats || []).forEach((c) => failures.push(`${label}: fair view broken: ${c}`));
  Object.entries(out.fog || {}).forEach(([k, v]) => { totals[k] = k === 'hiddenMax' ? Math.max(totals[k] || 0, v) : (totals[k] || 0) + v; });
  Object.entries(out.events || {}).forEach(([k, v]) => { totals[k] = (totals[k] || 0) + v; });
  // Every move or attack the computer played: the server, with the same dice, must leave the flags the same.
  for (const p of out.picks || []) {
    totals.picks = (totals.picks || 0) + 1;
    const st = p.state;
    st.seatModes = Object.fromEntries(Object.keys(st.players).map((q) => [q, Number(q) === 1 ? 'host' : 'cpu']));
    const online = serverTry(st, p.sent, p.seed);
    const where = `${label} turn ${st.turn} P${st.activePlayer}`;
    if (online.error) { failures.push(`${where}: online refuses the computer's ${describe(st, p.action)} (${p.sent[0]}): ${online.error}`); continue; }
    // Online seat 1 is the room's host (a person), so the server leaves its continent Marines for it
    // to place; offline every seat is the computer and masses them. Not a rules difference: skip it.
    if ((p.offLog || []).some((l) => /^Player 1 massed/.test(String(l)))) { totals.hostSkips = (totals.hostSkips || 0) + 1; continue; }
    const ov = flagView(online.state);
    const diffs = Object.keys(p.view).filter((k) => JSON.stringify(p.view[k]) !== JSON.stringify(ov[k])).map((k) => {
      if (k !== 'units') return `${k}: offline ${JSON.stringify(p.view[k])} online ${JSON.stringify(ov[k])}`;
      const A = new Set(p.view.units.split(' ')); const B = new Set(ov.units.split(' '));
      return `units: offline only ${[...A].filter((x) => !B.has(x)).slice(0, 4).join(' ')} / online only ${[...B].filter((x) => !A.has(x)).slice(0, 4).join(' ')}`;
    });
    if (diffs.length) {
      failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}`);
      if (process.env.DEBUG) console.log('DEBUG', JSON.stringify(online.state.log.slice(-8)), 'OFFLINE', JSON.stringify((p.offLog || []).slice(-8)), 'players', JSON.stringify(Object.fromEntries(Object.entries(st.players).map(([k, v]) => [k, v.reinforcements]))), 'active', st.activePlayer, '->', online.state.activePlayer);
    }
  }
  for (const sample of out.samples || []) {
    totals.samples += 1;
    const state = sample.state;
    // Online the host's device sends the computer seats' moves.
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, Number(p) === 1 ? 'host' : 'cpu']));
    const where = `${label} turn ${state.turn} P${state.activePlayer} ${state.phase}`;
    sample.ownSide.forEach((s) => failures.push(`${where}: lists ${s} on its own side`));
    [...sample.results, { ...sample.picked, isPick: true }].forEach(({ action, offline, sent, isPick }) => {
      const end = ['end_phase', 'end_turn'].includes(action.type);
      const t = (tally[`${isPick ? 'pick:' : ''}${action.type}`] ||= { n: 0, off: 0, on: 0 });
      t.n += 1; totals.actions += 1;
      const online = sent ? serverTry(state, sent) : { error: '(no message sent)' };
      if (offline.error && !end) { t.off += 1; failures.push(`${where}: offline refuses ${describe(state, action)}: ${offline.error}`); }
      if (online.error) {
        t.on += 1;
        failures.push(`${where}: online refuses ${describe(state, action)} (${sent?.[0]}): ${online.error}`);
        if (process.env.DEBUG) {
          const ids = [action.unitId, action.actorId, action.attackerId, ...(action.unitIds || [])].filter(Boolean);
          console.log('DEBUG', JSON.stringify(state.units.filter((u) => ids.includes(u.id) || ids.some((id) => u.transportedByUnitId === id))), JSON.stringify(state.log.slice(-8)));
        }
      }
    });
  }
}

await browser.close();
server.close();
const summary = Object.entries(tally).map(([k, v]) => `${k} ${v.n}${v.off || v.on ? ` (refused offline ${v.off}, online ${v.on})` : ''}`).join(', ');
console.log(`Games ${totals.games}, sampled turns ${totals.samples}, actions tried ${totals.actions}, computer moves replayed online ${totals.picks || 0}; turns reached (winner) ${totals.rounds.join(' ')}.`);
console.log(`Points events offline: hill points ${totals.hillPoints || 0}, hill changed hands ${totals.holderChanges || 0}, pirates sunk ${totals.piratesSunk || 0}, pirate points ${totals.piratePoints || 0}, wins ${totals.wins || 0} (${totals.territoryWins || 0} of them by holding every territory).`);
console.log(`Fog offline: enemy units hidden from the side to play ${totals.hiddenSeen || 0} unit-steps (at most ${totals.hiddenMax || 0} at once), listed moves stopped short by a hidden enemy ${totals.resolvedShort || 0}, blocked with nowhere to stop ${totals.blocked || 0}, iceberg drifts ${totals.icebergMoves || 0}, troops gathered onto their land's army square ${totals.gathered || 0}.`);
if (TEAMS) console.log(`Teams: teammates' units checked in sight ${totals.mateUnitsInSight || 0}, picks aimed at a teammate's unit (moves onto or beside it allowed, no attacks) ${totals.mateTargets || 0}.`);
console.log(summary);
if (totals.hostSkips) console.log(`(${totals.hostSkips} turn starts where seat 1, a person online, had Marines to place were not compared.)`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`CPU fog game parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('CPU fog game parity check passed.');
process.exit(0);
