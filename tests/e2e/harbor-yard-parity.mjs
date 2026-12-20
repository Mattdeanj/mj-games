// Rules audit: Harbor Town's shared yard over whole games, offline and online. Harbor Town games start
// from the lobby's own settings (solo / co-op, normal / Extreme) and are played through offline by the
// computer for every seat. Every action the computer picks is also sent, from the same board, to a server
// room, and the two engines must agree on it:
// - the room takes every pick the local engine takes;
// - after it, who holds the central yard, whether the town has been captured, the wave round, the round
//   still to come and the per-fleet turn counts of the last round are the same offline and online
//   (for moves, builds, refits, repairs and the end of a phase, the units too: where they are, their HP
//   and owner; dice actions and the end of a turn, which spawns waves at random squares, are compared on
//   the yard and round only);
// and the agreed rules hold: the yard changes hands only when a fleet's ship sits on it; a build, refit
// or repair lands only at a yard of the builder's side (builds and refits) or the fleet's own yard
// (repairs); and a game doesn't stall with the waves gone and the town untaken.
// At sampled moments every fleet of the friendly side is also handed the build phase on the same board
// and asked to build a destroyer and a submarine and repair its carrier at the central yard, held as it is,
// by itself and by an ally: the local engine and the room must give the same answer.
// Run: node tests/e2e/harbor-yard-parity.mjs   ("Harbor yard parity check passed.")   GAMES=12 SEED=3 STEPS=500
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 8);
const STEPS = Number(process.env.STEPS || 420);
const EVERY = Number(process.env.EVERY || 12);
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
const client = connect('hy1', 9561, 'harbor-yard-tester');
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

const yardOf = (s) => ({
  yards: (s.shipyards || []).map((y) => `${y.player}@${y.row},${y.col}`).join(' '),
  captured: !!s.harborTownCaptured,
  round: s.gauntletRound ?? null,
  pending: s.gauntletPendingRound ?? null,
  counts: JSON.stringify(s.harborTownRoundTurnCounts || {}),
  winner: s.winner ?? null,
});
const unitsOf = (s) => s.units
  .filter((u) => u.hp > 0)
  .map((u) => `${u.id}:${u.type}:P${u.owner}@${u.row},${u.col}:${u.hp}${u.dockedOnCarrierId ? 'd' : ''}${u.transportedByUnitId ? 't' : ''}`)
  .sort().join('|');
// Units that appeared: the yard they stand on must be one their side may build at.
const newUnits = (before, after) => after.units.filter((u) => !before.units.some((b) => b.id === u.id));

const { server, url } = await startTestServer(Number(process.env.PORT || 3263));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// The page keeps one game going: `__hy.start` builds it from lobby settings, `__hy.step` picks and plays
// the next computer action offline and returns the board before it, the pick, what the pick sends online
// and the board after it. `__hy.probe` tries builds and a repair at the central yard for a given fleet.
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
  window.__hy = {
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
        game.state = state;
        return { players: Object.keys(state.players).map(Number), friendly: state.gauntletFriendlyPlayers, enemy: state.gauntletEnemyPlayers,
          yard: state.shipyards };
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
    probe(base, player, holder) {
      quiet();
      try {
        const state = clone(base);
        if (holder && state.shipyards && state.shipyards[0]) state.shipyards[0].player = holder;
        state.activePlayer = player; state.phase = 'build';
        localPlayerNumber = player;
        const out = [];
        const yard = (state.shipyards || [])[0];
        if (!yard) return out;
        // Room at the yard: the probe clears other ships off its square so capacity doesn't decide it.
        state.units = state.units.filter((u) => !(u.row === yard.row && u.col === yard.col && !['carrier'].includes(u.type)) || u.owner === player);
        state.players[player].bank = Math.max(state.players[player].bank || 0, 40);
        const tries = [
          { type: 'build_unit', unitType: 'destroyer', row: yard.row, col: yard.col },
          { type: 'build_unit', unitType: 'submarine', row: yard.row, col: yard.col },
        ];
        tries.forEach((action) => {
          currentGameState = clone(state); toast = null; applied = null;
          try { executeCpuAction(action); } catch (e) { toast = 'threw: ' + e.message; }
          out.push({ action, offline: applied ? { ok: true } : { error: toast || '(nothing changed)' }, sent: sendOf(state, action), state });
        });
        // A damaged carrier back at the central yard asks for repairs.
        const carrier = state.units.find((u) => u.owner === player && u.type === 'carrier' && u.hp > 0);
        if (carrier) {
          const repairState = clone(state);
          const c = repairState.units.find((u) => u.id === carrier.id);
          c.row = yard.row; c.col = yard.col; c.hp = Math.max(1, (c.maxHp || c.hp) - 2);
          c.repairedThisTurn = false;
          const action = { type: 'repair_carrier' };
          currentGameState = clone(repairState); toast = null; applied = null;
          try { executeCpuAction(action); } catch (e) { toast = 'threw: ' + e.message; }
          out.push({ action, offline: applied ? { ok: true } : { error: toast || '(nothing changed)' }, sent: sendOf(repairState, action), state: repairState });
        }
        return out;
      } finally { restore(); }
    },
  };
  return true;
})()`), { seededSource });

const failures = [];
const notes = [];
const totals = { perGame: [], games: 0, steps: 0, compared: 0, unitCompared: 0, probes: 0, holders: {}, captures: 0, retakes: 0, waveHolds: 0, yardBuilds: {}, finished: 0, winners: {} };
const DICE = new Set(['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board', 'auto_attack', 'saturation_strike', 'bombard', 'seal_raid', 'deploy_seal']);
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}`;
};
const node = { random: Math.random };
for (let g = 0; g < GAMES; g += 1) {
  const settings = {
    objectiveMode: 'harbor_town',
    boardLayoutMode: 'random',
    weatherMode: 'clear',
    gauntletStyle: g % 2 ? 'coop' : 'solo',
    gauntletDifficulty: pick(['normal', 'extreme']),
    seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `harbor/${settings.gauntletStyle}/${settings.gauntletDifficulty} #${g}`;
  const info = await page.evaluate(({ settings, seed, levels }) => window.__hy.start(settings, seed, levels), { settings, seed: Math.floor(rand() * 1e9), levels });
  const friendly = info.friendly || [1];
  totals.games += 1;
  let lastHolder = info.yard?.[0]?.player;
  let lastTurn = 0;
  let idleSteps = 0;
  for (let step = 0; step < STEPS; step += 1) {
    const out = await page.evaluate(() => window.__hy.step());
    if (out.done) { totals.finished += 1; totals.winners[out.winner] = (totals.winners[out.winner] || 0) + 1; totals.perGame.push(`${settings.gauntletStyle}/${settings.gauntletDifficulty}: ${friendly.includes(out.winner) ? 'won' : 'lost'} turn ${lastTurn}`); break; }
    if (out.error) { failures.push(`${label} step ${step}: ${out.error}`); break; }
    totals.steps += 1;
    const { before, chosen, sent, after } = out;
    lastTurn = after.turn;
    // A stall: the waves are gone, the town not yet taken and the friendly side still has a ship, yet the
    // game doesn't move on (the computer sat two squares from a yard behind its island for 170 turns).
    const wavesLeft = after.units.some((u) => (after.gauntletEnemyPlayers || []).includes(u.owner) && u.hp > 0);
    const friendlyShip = after.units.some((u) => friendly.includes(u.owner) && u.hp > 0 && !u.isAircraft && !u.dockedOnCarrierId && !u.transportedByUnitId && !['dock', 'tower', 'mine', 'flag_bridge', 'marine'].includes(u.type));
    idleSteps = !wavesLeft && !after.harborTownCaptured && friendlyShip ? idleSteps + 1 : 0;
    if (idleSteps === 150) failures.push(`${label} turn ${after.turn}: stalled: no wave fleet left, the town not taken, 150 actions without taking the yard`);
    if (step === STEPS - 1 && process.env.DUMP) require('node:fs').writeFileSync(`${process.env.DUMP}.${g}.json`, JSON.stringify(after));
    if (step === STEPS - 1) totals.perGame.push(`${settings.gauntletStyle}/${settings.gauntletDifficulty}: unfinished at turn ${after.turn}, round ${after.gauntletRound}, yard P${after.shipyards?.[0]?.player}, units ${Object.entries(after.units.filter((u) => u.hp > 0).reduce((m, u) => { m['P' + u.owner] = (m['P' + u.owner] || 0) + 1; return m; }, {})).map(([k, n]) => k + ':' + n).join(' ')}, P1 ${after.units.filter((u) => u.owner === 1 && u.hp > 0).map((u) => u.type).join(',')}`);
    const where = `${label} turn ${before.turn} P${before.activePlayer} ${before.phase} round ${before.gauntletRound}`;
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
        const a = yardOf(after); const b = yardOf(online.state);
        Object.keys(a).forEach((k) => {
          if (a[k] !== b[k]) failures.push(`${where}: after ${describe(before, chosen)}, ${k} offline ${a[k]} / online ${b[k]}`);
        });
        if (!DICE.has(chosen.type) && chosen.type !== 'end_turn') {
          totals.unitCompared += 1;
          const ua = unitsOf(after); const ub = unitsOf(online.state);
          if (ua !== ub) {
            const sa = new Set(ua.split('|')); const sb = new Set(ub.split('|'));
            failures.push(`${where}: after ${describe(before, chosen)}, units differ: offline only ${[...sa].filter((x) => !sb.has(x)).slice(0, 3).join(', ')}; online only ${[...sb].filter((x) => !sa.has(x)).slice(0, 3).join(', ')}`);
          }
        }
      }
    } else if (!out.stalled && !sent && !['end_phase', 'end_turn'].includes(chosen.type)) {
      failures.push(`${where}: ${describe(before, chosen)} sends nothing online`);
    }
    // The yard changes hands only with a ship of the new holder's fleet on it.
    const yard = (after.shipyards || [])[0];
    if (yard && yard.player !== lastHolder) {
      const ship = after.units.find((u) => u.owner === yard.player && u.hp > 0 && u.row === yard.row && u.col === yard.col && !u.dockedOnCarrierId && !u.transportedByUnitId);
      if (!ship) failures.push(`${where}: the yard passed from P${lastHolder} to P${yard.player} with no ship of P${yard.player} on it`);
      if (friendly.includes(yard.player)) { if (before.harborTownCaptured) totals.retakes += 1; else totals.captures += 1; } else totals.waveHolds += 1;
      lastHolder = yard.player;
    }
    if (yard) totals.holders[yard.player] = (totals.holders[yard.player] || 0) + 1;
    // New units appear only at a yard their side may use (builds) or as launches/drops next to their own units.
    if (chosen.type === 'build_unit') {
      const made = newUnits(before, after);
      const at = made.find((u) => u.row === yard?.row && u.col === yard?.col);
      if (at) {
        const holder = (before.shipyards || [])[0]?.player;
        const allied = holder === before.activePlayer || (friendly.includes(holder) && friendly.includes(before.activePlayer));
        totals.yardBuilds[allied ? (holder === before.activePlayer ? 'own' : 'ally') : 'other'] = (totals.yardBuilds[allied ? (holder === before.activePlayer ? 'own' : 'ally') : 'other'] || 0) + 1;
        if (!allied) failures.push(`${where}: P${before.activePlayer} built ${at.type} at the central yard held by P${holder}`);
      }
    }
    // Sampled: hand every friendly fleet the build phase and ask at the central yard.
    if (step % EVERY === EVERY - 1) {
      for (const p of friendly) {
        if (!before.players[p]) continue;
        const holders = [null, p, ...friendly.filter((q) => q !== p && before.players[q])];
        const probes = [];
        for (const h of holders) probes.push(...await page.evaluate(({ base, p, h }) => window.__hy.probe(base, p, h), { base: before, p, h }));
        for (const pr of probes) {
          totals.probes += 1;
          const st = JSON.parse(JSON.stringify(pr.state));
          st.seatModes = Object.fromEntries(Object.keys(st.players).map((q) => [q, Number(q) === 1 ? 'host' : 'cpu']));
          const online = pr.sent ? serverTry(st, pr.sent) : { error: '(no message sent)' };
          const offOk = !!pr.offline.ok; const onOk = !!online.ok;
          const holder = st.shipyards?.[0]?.player;
          if (offOk !== onOk) {
            failures.push(`${label} turn ${before.turn} probe P${p} (yard held by P${holder}) ${pr.action.type}${pr.action.unitType ? ' ' + pr.action.unitType : ''}: offline ${offOk ? 'takes it' : 'refuses (' + pr.offline.error + ')'}, online ${onOk ? 'takes it' : 'refuses (' + online.error + ')'}`);
          } else {
            const k = `${pr.action.type}${pr.action.unitType ? ' ' + pr.action.unitType : ''} ${holder === p ? 'own' : friendly.includes(holder) ? 'ally' : 'enemy'} yard: ${offOk ? 'ok' : 'refused' + (process.env.WHY ? ' (' + String(pr.offline.error).slice(0, 60) + ' | ' + String(online.error).slice(0, 60) + ')' : '')}`;
            notes.push(k);
          }
        }
      }
    }
  }
}

await browser.close();
server.close();
const tallyNotes = {};
notes.forEach((n) => { tallyNotes[n] = (tallyNotes[n] || 0) + 1; });
console.log(`Games ${totals.games} (finished ${totals.finished}, winners ${JSON.stringify(totals.winners)}), steps ${totals.steps}, compared online ${totals.compared} (units ${totals.unitCompared}), yard probes ${totals.probes}.`);
console.log('Games: ' + totals.perGame.join('; '));
console.log(`Yard: captured ${totals.captures}, retaken ${totals.retakes}, taken by a wave ${totals.waveHolds}; steps held by ${JSON.stringify(totals.holders)}; builds at it ${JSON.stringify(totals.yardBuilds)}.`);
console.log('Probes agreed: ' + Object.entries(tallyNotes).map(([k, n]) => `${k} x${n}`).join('; '));
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?round \S+: /, '').replace(/^.*?probe /, 'probe ').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').slice(0, 140); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Harbor yard parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Harbor yard parity check passed.');
process.exit(0);
