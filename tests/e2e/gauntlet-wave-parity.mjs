// Rules audit: the Gauntlet's wave spawns and round hand-over over whole games, offline and online.
// Gauntlet games (and Harbor Town, whose later rounds hand over by turn counts) start from the lobby's own
// settings (solo / co-op, normal / Extreme) and are played through offline by the computer for every seat,
// levels 1-5. Every pick is also sent, from the same board, to a server room with the same dice, and the
// two engines must agree after it on the round, the round still to come, whose turn and which phase it is,
// the turn number, the winner and the Harbor Town turn counts; for everything but dice actions, the units
// as well: every unit's square, HP, owner and what it rides on, so a wave that arrives at the end of a
// turn must land on the same squares with the same aircraft and troops aboard in both engines.
// The agreed rules checked on every new wave: it is the round's listed wave (GAUNTLET_WAVES), one per wave
// fleet, plus a flag bridge for each admiral in rounds 9 and 10; it lands on water, off the yards, on open
// water when there is any; its ships share at most two squares; aircraft start aboard a ship of the wave
// and Marines and SEALs aboard their transport; a Gauntlet round moves on only once the last wave is gone
// and by one round at a time (Harbor Town: the guard rounds 1-4, then by five turns each); a wave fleet
// gets its turn before the next wave; clearing round 10 wins for the friendly side.
// Run: node tests/e2e/gauntlet-wave-parity.mjs   ("Gauntlet wave parity check passed.")   GAMES=16 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 12);
const STEPS = Number(process.env.STEPS || 700);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 7919);
const pick = (list) => list[Math.floor(rand() * list.length)];

// A stand-in socket.io server, as in cpu-waves-parity.mjs.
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
const client = connect('gw1', 9561, 'gauntlet-wave-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'random', objectiveMode: 'harbor_town', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');
const room = () => getRoomRecordForTests(roomId);
const serverTry = (state, [event, payload]) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  r.undoMoveState = null; r.undoMovePlayer = null;
  client.emitted.length = 0;
  const before = JSON.stringify(r.state);
  client.send(event, payload);
  const error = client.emitted.find(([e]) => e === 'game_error');
  if (error) return { error: error[1].message };
  return JSON.stringify(room().state) === before ? { error: '(nothing changed)' } : { ok: true, state: room().state };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3264));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// The page keeps one game going: `__gw.start` builds it from lobby settings, `__gw.step` picks and plays
// the next computer action offline and returns the board before it, the pick, what the pick sends online
// and the board after it. `__gw.probe` tries builds and a repair at the central yard for a given fleet.
await page.evaluate(({ seededSource }) => window.__nw.run(`(() => {
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber,
    random: Math.random, renderGame, setReportMessage };
  let toast = null; let applied = null;
  const quiet = () => {
    showToast = (m) => { toast = m; };
    renderGame = () => {}; setReportMessage = () => {};
    applyLocalResolvedState = (s) => { applied = s; };
    applyGameState = (s) => { applied = s; };
  };
  const restore = () => {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    Math.random = real.random; renderGame = real.renderGame; setReportMessage = real.setReportMessage;
  };
  const sendOf = (base, action) => {
    currentGameState = clone(base);
    let sent = null;
    isLocalMode = () => false;
    ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
    try { executeCpuAction(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; }
    return sent;
  };
  let game = null;
  window.__gw = {
    start(settings, seed, levels) {
      quiet();
      try {
        game = { rnd: (${seededSource})(seed), phaseActions: 0, lastKey: '' };
        Math.random = game.rnd;
        const normalized = normalizeGameSetupSettings(settings);
        gameSetupSettings = normalized;
        const state = clone(createInitialLocalGameState(normalized));
        state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, 'cpu']));
        state.cpuLevels = Object.fromEntries(Object.keys(state.players).map((p) => [p, levels[p] || 2]));
        // As online (seat 1 the host, the rest computers): computer seats mass their continent Marines
        // as their turn starts (world-style maps), seat 1's are left to place.
        localCpuPlayerNumbers = Object.keys(state.players).map(Number).filter((p) => p !== 1);
        game.state = state;
        return { players: Object.keys(state.players).map(Number), friendly: state.gauntletFriendlyPlayers, enemy: state.gauntletEnemyPlayers,
          yard: state.shipyards, waves: GAUNTLET_WAVES, round: state.gauntletRound };
      } finally { restore(); }
    },
    step() {
      quiet();
      try {
        Math.random = game.rnd;
        const state = game.state;
        if (state.winner) return { done: true, winner: state.winner };
        const me = state.activePlayer;
        localPlayerNumber = me;
        const key = state.turn + ':' + me + ':' + state.phase;
        if (key !== game.lastKey) { game.phaseActions = 0; game.lastKey = key; }
        currentGameState = clone(state);
        let chosen;
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message }; }
        if (game.phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        const sent = sendOf(state, chosen);
        // A dice action is replayed online with the same dice as offline.
        const diceSeed = Math.floor(game.rnd() * 1e9);
        currentGameState = clone(state);
        toast = null; applied = null;
        Math.random = (${seededSource})(diceSeed);
        try { executeCpuAction(chosen); } catch (e) { return { error: 'executeCpuAction threw on ' + chosen.type + ': ' + e.message }; }
        Math.random = game.rnd;
        game.phaseActions += 1;
        let stalled = false;
        if (!applied || JSON.stringify(applied.units) === JSON.stringify(state.units) && applied.phase === state.phase && applied.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type)) {
          stalled = true;
          currentGameState = clone(state); applied = null;
          applyLocalEndTurn();
        }
        const after = applied ? clone(applied) : clone(state);
        game.state = after;
        return { before: state, chosen, sent, after, stalled, toast, diceSeed };
      } finally { restore(); }
    },
  };
  return true;
})()`), { seededSource });

const failures = [];
const totals = { games: 0, steps: 0, compared: 0, unitCompared: 0, spawns: 0, spawnCompared: 0, finished: 0, results: [], rounds: {} };
const DICE = new Set(['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board', 'auto_attack', 'saturation_strike', 'bombard', 'seal_raid', 'deploy_seal']);
const SHIP = new Set(['carrier', 'battleship', 'swcc', 'destroyer', 'frigate', 'submarine', 'amphibious']);
const AIR = new Set(['plane', 'f35', 'helicopter', 'stealth_bomber', 'drone']);
const NOT_COMBAT = new Set(['flag_bridge', 'dock', 'tower', 'mine', 'iceberg']);
const roundOf = (s) => ({
  round: s.gauntletRound ?? null,
  pending: s.gauntletPendingRound ?? null,
  active: s.activePlayer,
  phase: s.phase,
  turn: s.turn,
  winner: s.winner ?? null,
  captured: !!s.harborTownCaptured,
  counts: JSON.stringify(s.harborTownRoundTurnCounts || {}),
});
const unitsOf = (s) => s.units
  .filter((u) => u.hp > 0)
  .map((u) => `${u.id}:${u.type}:P${u.owner}@${u.row},${u.col}:${u.hp}${u.dockedOnCarrierId ? 'd' + u.dockedOnCarrierId : ''}${u.transportedByUnitId ? 't' + u.transportedByUnitId : ''}${u.admiralLoaded ? 'A' : ''}`)
  .sort().join('|');
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
const tally = (list) => list.reduce((m, t) => { m[t] = (m[t] || 0) + 1; return m; }, {});
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

// The agreed rules for one wave that just arrived (round `round`) for the wave fleets.
function checkSpawn(where, before, after, round, waves, enemy) {
  const wave = waves[round - 1];
  const yards = new Set((before.shipyards || []).map((y) => `${y.row},${y.col}`));
  const occupied = new Set(before.units.filter((u) => u.hp > 0 && !u.dockedOnCarrierId && !u.transportedByUnitId).map((u) => `${u.row},${u.col}`));
  let openWater = 0;
  before.grid.forEach((line, r) => line.forEach((v, c) => { if (v === 0 && !yards.has(`${r},${c}`) && !occupied.has(`${r},${c}`)) openWater += 1; }));
  for (const owner of enemy) {
    const made = after.units.filter((u) => u.owner === owner && !before.units.some((b) => b.id === u.id));
    const want = tally(wave);
    const admirals = made.filter((u) => u.admiralLoaded).length;
    if (admirals) want.flag_bridge = admirals;
    const expectAdmirals = round === 10 ? 2 : round === 9 ? 1 : 0;
    if (admirals !== expectAdmirals) failures.push(`${where}: round ${round} wave of P${owner} has ${admirals} admirals, rule says ${expectAdmirals}`);
    if (!same(tally(made.map((u) => u.type)), want)) failures.push(`${where}: round ${round} wave of P${owner} is ${JSON.stringify(tally(made.map((u) => u.type)))}, listed ${JSON.stringify(want)}`);
    const byId = new Map(after.units.map((u) => [u.id, u]));
    const shipSquares = new Set();
    for (const u of made) {
      const key = `${u.row},${u.col}`;
      if (after.grid[u.row]?.[u.col] !== 0) failures.push(`${where}: round ${round} P${owner} ${u.type} lands on land at ${key}`);
      if (yards.has(key)) failures.push(`${where}: round ${round} P${owner} ${u.type} lands on a yard at ${key}`);
      if (SHIP.has(u.type)) {
        shipSquares.add(key);
        if (openWater > 0 && occupied.has(key)) failures.push(`${where}: round ${round} P${owner} ${u.type} lands on an occupied square ${key} with ${openWater} open squares`);
      }
      if (['plane', 'f35', 'helicopter'].includes(u.type)) {
        const host = byId.get(u.dockedOnCarrierId);
        if (!host || host.owner !== owner || host.row !== u.row || host.col !== u.col) failures.push(`${where}: round ${round} P${owner} ${u.type} not aboard a ship of its wave`);
      }
      if (['marine', 'seal'].includes(u.type)) {
        const host = byId.get(u.transportedByUnitId);
        if (!host || host.owner !== owner || host.type !== (u.type === 'marine' ? 'amphibious' : 'swcc')) failures.push(`${where}: round ${round} P${owner} ${u.type} not aboard its transport`);
      }
    }
    if (shipSquares.size > 2) failures.push(`${where}: round ${round} P${owner} ships on ${shipSquares.size} squares`);
  }
}

const node = { random: Math.random };
for (let g = 0; g < GAMES; g += 1) {
  const mode = g % 3 === 2 ? 'harbor_town' : 'gauntlet';
  const settings = {
    objectiveMode: mode,
    boardLayoutMode: pick(['random', 'open_ocean', 'three_isles']),
    weatherMode: 'clear',
    gauntletStyle: g % 2 ? 'coop' : 'solo',
    gauntletDifficulty: pick(['normal', 'extreme']),
    seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${mode}/${settings.boardLayoutMode}/${settings.gauntletStyle}/${settings.gauntletDifficulty} #${g}`;
  const info = await page.evaluate(({ settings, seed, levels }) => window.__gw.start(settings, seed, levels), { settings, seed: Math.floor(rand() * 1e9), levels });
  const friendly = info.friendly || [1];
  const enemy = info.enemy || [];
  totals.games += 1;
  let lastTurn = 0;
  let waveTurns = new Set(enemy);
  let topRound = info.round || 1;
  let lastState = null;
  for (let step = 0; step < STEPS; step += 1) {
    const out = await page.evaluate(() => window.__gw.step());
    if (out.done) {
      totals.finished += 1;
      const won = friendly.includes(out.winner);
      totals.results.push(`${mode}/${settings.gauntletStyle}/${settings.gauntletDifficulty}: ${won ? 'won' : 'lost'} in round ${topRound}, turn ${lastTurn}`);
      // On a world-style map (Three Isles) holding every territory wins in any mode, as agreed.
      const byTerritory = (lastState?.log || []).slice(-3).some((l) => /troops took|holds every|territor/i.test(l)) && settings.boardLayoutMode === 'three_isles';
      if (byTerritory) totals.territoryWins = (totals.territoryWins || 0) + 1;
      if (won && topRound < 10 && !byTerritory) failures.push(`${label}: the friendly side won in round ${topRound}, before round 10 was cleared (${(lastState?.log || []).slice(-4).join(' / ')})`);
      break;
    }
    if (out.error) { failures.push(`${label} step ${step}: ${out.error}`); break; }
    totals.steps += 1;
    const { before, chosen, sent, after } = out;
    lastTurn = after.turn; lastState = after;
    const where = `${label} turn ${before.turn} P${before.activePlayer} ${before.phase} round ${before.gauntletRound}`;
    if (enemy.includes(after.activePlayer)) waveTurns.add(after.activePlayer);
    // Round hand-over, offline.
    const r0 = before.gauntletRound || 1; const r1 = after.gauntletRound || 1;
    if (r1 !== r0) {
      totals.rounds[r1] = (totals.rounds[r1] || 0) + 1;
      topRound = Math.max(topRound, r1);
      const enemyBefore = before.units.some((u) => enemy.includes(u.owner) && !NOT_COMBAT.has(u.type));
      const harborJump = mode === 'harbor_town' && r1 === 5 && r0 <= 4;
      const harborCapture = mode === 'harbor_town' && r1 === 4 && after.harborTownCaptured && !before.harborTownCaptured;
      if (!harborJump && !harborCapture && r1 !== r0 + 1) failures.push(`${where}: round went ${r0} -> ${r1}`);
      if (mode === 'gauntlet' && enemyBefore) failures.push(`${where}: round ${r0} -> ${r1} with the last wave still afloat`);
      if (!harborCapture) {
        if (!['end_turn'].includes(chosen.type)) failures.push(`${where}: round moved on during ${chosen.type}`);
        totals.spawns += 1;
        checkSpawn(where, before, after, r1, info.waves, enemy);
        const missed = enemy.filter((p) => !waveTurns.has(p) && before.units.some((u) => u.owner === p));
        if (missed.length) failures.push(`${where}: round ${r1} arrived before wave fleet P${missed.join(',')} had a turn`);
        waveTurns = new Set();
      }
    }
    // Online the host's device sends the computer seats' moves.
    const onlineBase = JSON.parse(JSON.stringify(before));
    onlineBase.seatModes = Object.fromEntries(Object.keys(onlineBase.players).map((p) => [p, Number(p) === 1 ? 'host' : 'cpu']));
    if (!out.stalled && sent) {
      Math.random = seeded(out.diceSeed);
      const online = serverTry(onlineBase, sent);
      Math.random = node.random;
      if (online.error && !['end_phase', 'end_turn'].includes(chosen.type)) {
        failures.push(`${where}: online refuses ${describe(before, chosen)} (${sent[0]}): ${online.error}`);
      } else if (online.state) {
        totals.compared += 1;
        const a = roundOf(after); const b = roundOf(online.state);
        Object.keys(a).forEach((k) => {
          if (a[k] !== b[k]) failures.push(`${where}: after ${describe(before, chosen)}, ${k} offline ${a[k]} / online ${b[k]}`);
        });
        if (!DICE.has(chosen.type)) {
          totals.unitCompared += 1;
          if (r1 !== r0) totals.spawnCompared += 1;
          const ua = unitsOf(after); const ub = unitsOf(online.state);
          if (ua !== ub) {
            const sa = new Set(ua.split('|')); const sb = new Set(ub.split('|'));
            failures.push(`${where}: after ${describe(before, chosen)}${r1 !== r0 ? ` (round ${r1} arrives)` : ''}, units differ: offline only ${[...sa].filter((x) => !sb.has(x)).slice(0, 3).join(', ')}; online only ${[...sb].filter((x) => !sa.has(x)).slice(0, 3).join(', ')}`);
          }
        }
      }
    } else if (!out.stalled && !sent && !['end_phase', 'end_turn'].includes(chosen.type)) {
      failures.push(`${where}: ${describe(before, chosen)} sends nothing online`);
    }
    if (step === STEPS - 1) totals.results.push(`${mode}/${settings.gauntletStyle}/${settings.gauntletDifficulty}: unfinished at turn ${after.turn}, round ${after.gauntletRound}`);
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games} (finished ${totals.finished}), steps ${totals.steps}, compared online ${totals.compared} (units ${totals.unitCompared}), waves arrived ${totals.spawns} (units compared ${totals.spawnCompared}), rounds reached ${JSON.stringify(totals.rounds)}, Three Isles wins by territory ${totals.territoryWins || 0}.`);
console.log('Games: ' + totals.results.join('; '));
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?round \S+: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/-> \d+,\d+/g, '').replace(/\d+/g, 'N').slice(0, 140); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Gauntlet wave parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Gauntlet wave parity check passed.');
process.exit(0);
