// Rules audit: Capture the Flag (and Smear the Engineer) games played through by the computer, offline
// and online. Games start from the lobby's own settings (2-4 fleets, free-for-all and team games, four
// maps, levels 1-5 per seat) and are played offline by the computer for every seat, so flags are
// picked up, carried, dropped when their carrier sinks, returned and won with along a real game. At
// sampled moments every action the computer lists (`getLegalActions`) must go through offline
// (`executeCpuAction`) and online (its message into a server room). Every pick the computer plays is
// also sent to the server with the same dice, and the two boards must agree on the flags (where each
// is, who carries it), each unit's flag, the flag points and the winner. Checked along the way: a
// carried flag sits on its carrier's square and the carrier knows it; a game is only won by bringing an
// enemy flag (not a teammate's) to one of your side's shipyards (CTF) or by 5 flag points (Smear); a
// fleet never lists an attack on its own side; the escort rule after every action.
// Run: node tests/e2e/cpu-ctf-parity.mjs   ("CPU flag parity check passed.")   GAMES=24 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 16);
const STEPS = Number(process.env.STEPS || 420);
const EVERY = Number(process.env.EVERY || 9);
const MAX_LISTED = Number(process.env.MAX_LISTED || 160);
const SEED = Number(process.env.SEED || 1);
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
const client = connect('cf1', 9534, 'cpu-flag-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'capture_flag', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host' } } });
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

const flagViewSource = "(s) => ({ flags: (s.flags || []).map((f) => f.owner + '@' + f.row + ',' + f.col + (f.carriedByUnitId ? ' by ' + f.carriedByUnitId : '')).sort(),"
  + " carriers: s.units.filter((u) => u.carryingFlagOwner).map((u) => u.id + ':' + u.carryingFlagOwner).sort(),"
  + " points: JSON.stringify(Object.fromEntries(Object.entries(s.flagPoints || {}).filter((e) => e[1]))), winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3253));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// One game played offline by the computer for every seat; returns the sampled states, each with
// the result of every listed action offline and the message it sends online.
const playGame = (settings, seed, levels) => page.evaluate(({ settings, seed, levels, seededSource, flagViewSource, STEPS, EVERY, MAX_LISTED }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage };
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
    const events = { pickups: 0, drops: 0, returns: 0, wins: 0, points: 0, territoryWins: 0 };
    const checkFlags = (s, why) => {
      (s.flags || []).forEach((f) => {
        if (!f.carriedByUnitId) return;
        const u = s.units.find((x) => x.id === f.carriedByUnitId);
        if (!u) flagChecks.push(why + ': flag ' + f.owner + ' carried by a unit that is gone');
        else if (u.row !== f.row || u.col !== f.col) flagChecks.push(why + ': flag ' + f.owner + ' at ' + f.row + ',' + f.col + ' but its carrier ' + u.type + ' is at ' + u.row + ',' + u.col);
        else if (String(u.carryingFlagOwner) !== String(f.owner)) flagChecks.push(why + ': flag ' + f.owner + ' carrier ' + u.type + ' thinks it carries ' + u.carryingFlagOwner);
      });
      s.units.forEach((u) => {
        if (u.carryingFlagOwner && !(s.flags || []).some((f) => f.carriedByUnitId === u.id)) flagChecks.push(why + ': ' + u.type + ' carries flag ' + u.carryingFlagOwner + ' but no flag names it');
      });
    };
    applyLocalResolvedState = (s) => { applied = s; };
    applyGameState = (s) => { applied = s; };
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      localPlayerNumber = me;
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      const sample = step % ${EVERY} === ${EVERY} - 1;
      currentGameState = clone(state);
      let chosen;
      try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, samples, escortBreaks }; }
      if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
      if (sample) {
        currentGameState = clone(state);
        let listed = getLegalActions(clone(state), me);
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
      if (String(played.offline.error || '').startsWith('threw')) return { error: 'executeCpuAction ' + played.offline.error + ' on ' + chosen.type, samples, escortBreaks, flagChecks, picks, events };
      applied = played.after;
      if (applied && played.sent && !['end_phase', 'end_turn'].includes(chosen.type)) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: flagView(applied), action: chosen });
      if (applied) {
        checkFlags(applied, 'turn ' + state.turn + ' P' + me + ' after ' + chosen.type);
        const fv0 = flagView(state); const fv1 = flagView(applied);
        const carried0 = fv0.carriers.length; const carried1 = fv1.carriers.length;
        if (carried1 > carried0) events.pickups += 1;
        const newLog = (applied.log || []).slice((state.log || []).length).join(' | ');
        if (/flag was dropped/.test(newLog)) events.drops += 1;
        if (/returned their flag to base/.test(newLog)) events.returns += 1;
        if (fv0.points !== fv1.points) events.points += 1;
        if (applied.winner && !state.winner) {
          events.wins += 1;
          const pn = Object.keys(applied.players).map(Number);
          // World maps: holding every territory wins whatever the mode (an agreed rule).
          if (WorldMap.isWorldState(applied) && WorldMap.getTerritoryWinner(applied, pn) === applied.winner) events.territoryWins = (events.territoryWins || 0) + 1;
          else if (applied.objectiveMode === 'capture_flag') {
            const winnerUnit = applied.units.find((u) => u.carryingFlagOwner && u.owner === applied.winner);
            const flag = winnerUnit && (applied.flags || []).find((f) => f.carriedByUnitId === winnerUnit.id);
            const yards = applied.shipyards || [];
            const atYard = winnerUnit && yards.some((y) => y.row === winnerUnit.row && y.col === winnerUnit.col && areOwnersAllied(applied, y.player, winnerUnit.owner));
            if (!winnerUnit || !flag || !atYard || areOwnersAllied(applied, flag.owner, winnerUnit.owner)) flagChecks.push('turn ' + state.turn + ': P' + applied.winner + ' won CTF without an enemy flag at a home yard (' + newLog + ')');
          } else {
            const pts = (applied.flagPoints || {})[applied.winner] || 0;
            if (pts < 5) flagChecks.push('turn ' + state.turn + ': P' + applied.winner + ' won Smear with ' + pts + ' points');
          }
        }
      }
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => escortBreaks.push('pick ' + chosen.type + ': ' + b));
      phaseActions += 1;
      if (applied) {
        applied.units.forEach((u) => {
          const was = state.units.find((x) => x.id === u.id);
          // A unit whose move is used up never gets it back in the same turn.
          // (World map troops that win a battle advance into the land they took, and may keep attacking.)
          const advance = chosen.type === 'attack' && (applied.log || []).slice((state.log || []).length).some((l) => /troops took/.test(String(l)));
          if (!advance && was && was.movedThisTurn && !was.transportedByUnitId && !was.dockedOnCarrierId && was.owner === u.owner && was.turnKey === u.turnKey
            && (u.row !== was.row || u.col !== was.col) && !u.transportedByUnitId && !u.dockedOnCarrierId && applied.turn === state.turn && applied.activePlayer === state.activePlayer) {
            escortBreaks.push('MOVE ' + JSON.stringify(chosen) + ' moved ' + u.id + ' again after its move was used up; before: ' + JSON.stringify(was && { row: was.row, col: was.col, moved: was.movedThisTurn, rem: was.remainingMove, t: was.transportedByUnitId }) + ' log: ' + JSON.stringify(applied.log.slice(-4)));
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
    return { samples, escortBreaks, flagChecks, picks, events, end: { turn: state.turn, winner: state.winner } };
  } finally {
    Object.assign(window, {});
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage;
  }
})()`), { settings, seed, levels, seededSource, flagViewSource, STEPS, EVERY, MAX_LISTED });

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
  const objectiveMode = g % 4 === 3 ? 'smear_engineer' : 'capture_flag';
  const localPlayerCount = pick([2, 2, 3, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const settings = {
    objectiveMode,
    boardLayoutMode: pick(['random', 'open_ocean', 'three_isles', 'arctic']),
    weatherMode: 'clear',
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${objectiveMode}/${settings.boardLayoutMode}/${localPlayerCount}p/${settings.localTeamMode} #${g}`;
  const out = await playGame(settings, Math.floor(rand() * 1e9), levels);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.escortBreaks || []).forEach((b) => failures.push(b.startsWith('MOVE ') ? `${label}: offline, ${b.slice(5)}` : `${label}: escort rule broken offline: ${b}`));
  if (out.end) totals.rounds.push(`${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
  (out.flagChecks || []).forEach((f) => failures.push(`${label}: offline, ${f}`));
  Object.entries(out.events || {}).forEach(([k, v]) => { totals[k] = (totals[k] || 0) + v; });
  // Every move or attack the computer played: the server, with the same dice, must leave the flags the same.
  for (const p of out.picks || []) {
    totals.picks = (totals.picks || 0) + 1;
    const st = p.state;
    st.seatModes = Object.fromEntries(Object.keys(st.players).map((q) => [q, Number(q) === 1 ? 'host' : 'cpu']));
    const online = serverTry(st, p.sent, p.seed);
    const where = `${label} turn ${st.turn} P${st.activePlayer}`;
    if (online.error) { failures.push(`${where}: online refuses the computer's ${describe(st, p.action)} (${p.sent[0]}): ${online.error}`); continue; }
    const a = JSON.stringify(p.view); const b = JSON.stringify(flagView(online.state));
    if (a !== b) {
      failures.push(`${where}: flags differ after ${describe(st, p.action)}: offline ${a} online ${b}`);
      if (process.env.DEBUG) console.log('DEBUG', JSON.stringify(online.state.log.slice(-5)));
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
console.log(`Flag events offline: pick-ups ${totals.pickups || 0}, drops ${totals.drops || 0}, returns home ${totals.returns || 0}, point changes ${totals.points || 0}, wins ${totals.wins || 0} (${totals.territoryWins || 0} of them by holding every territory).`);
console.log(summary);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`CPU flag parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('CPU flag parity check passed.');
process.exit(0);
