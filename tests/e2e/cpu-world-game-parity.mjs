// Rules audit: the world map played through by the computer from the lobby, offline and online.
// Games start from the lobby's own settings (2-4 fleets, free-for-all and team games, carrier,
// domination and King of the Hill objectives, levels 1-5 per seat, which play as Hard there) and are
// played offline by the computer for every seat, so territory captures, continent Marines and Risk
// battles come along a real game. At sampled moments every action the computer lists
// (`getLegalActions`) must go through offline (`executeCpuAction`) and online (its message into a server
// room). Every pick the computer plays, end of phase and end of turn included (continent Marines are
// granted and massed at a turn's start), is also sent to the server with the same dice, and the two boards
// must agree on every territory's holder, the Marines still to place, the winner and every unit.
// Online seat 1 is the room's host, a person, so the server leaves seat 1's continent Marines for them to
// place; the check then places them as the computer does (autoPlaceReinforcements, focused) and compares.
// Checked offline along the way: continent Marines go only to the fleet whose turn starts, as many as
// its whole continents are worth (getContinentBonus), and a fleet's unplaced Marines are put down when its
// turn ends; a territory changes hands only to the side that is playing; a territory win needs every
// territory held by one side; no attack on your own side; the escort rule.
// ZOMBIE=1: zombie games instead (one zombie seat, the lobby's default, or more, never all; seat 1 a survivor or a
// zombie; free-for-all), every seat the computer; who has gone over to the zombies is compared too, and a zombie
// win must leave no survivor fleet with a live unit, a survivor win no zombie fleet with one.
// TEAMS=1: every game 4 fleets in two teams (2 v 2 or 3 v 1); then also: no pick the computer plays aims an
// attack, special weapon, torpedo, Tomahawk, ram or boarding at a teammate's unit, and no territory passes from a
// fleet to its teammate (troops never march on a teammate's land as an enemy's).
// Run: node tests/e2e/cpu-world-game-parity.mjs   ("CPU world game parity check passed.")   GAMES=12 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
// LAYOUT=three_isles plays the Three Isles map (9 territories on three islands) instead of the world map.
const LAYOUT = process.env.LAYOUT || 'world_map';
const ZOMBIE = process.env.ZOMBIE === '1';
const TEAMS = process.env.TEAMS === '1';
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);
const engine = require(`${ROOT}/server/gameEngine.ts`);

const GAMES = Number(process.env.GAMES || 12);
const STEPS = Number(process.env.STEPS || 125);
const EVERY = Number(process.env.EVERY || 12);
const MAX_LISTED = Number(process.env.MAX_LISTED || 160);
const SEED = Number(process.env.SEED || 1);
const CHUNKS = Number(process.env.CHUNKS || 12);
const MAX_UNITS = Number(process.env.MAX_UNITS || 450);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 104729);
const pick = (list) => list[Math.floor(rand() * list.length)];

// A stand-in socket.io server, as in cpu-points-parity.mjs.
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
const client = connect('cw1', 9537, 'cpu-world-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: LAYOUT, objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host' } } });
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

const flagViewSource = "(s) => ({ territories: (s.islands || []).filter((i) => i.territoryId).map((i) => i.territoryId + '=' + (i.owner || '-')).join(','),"
  + " toPlace: JSON.stringify(Object.fromEntries(Object.entries(s.players || {}).map(([p, r]) => [p, (r && r.reinforcements) || 0]).filter((e) => e[1]))),"
  + " hill: JSON.stringify(Object.fromEntries(Object.entries(s.hillPoints || {}).filter((e) => e[1]))),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.type + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp + (u.transportedByUnitId ? 't' : '') + (u.dockedOnCarrierId ? 'd' : '')).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null,"
  + " zombies: JSON.stringify((s.zombiePlayers || []).slice().sort()) })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3254));
const browser = await launchBrowser();
let page = null;
const pageErrors = [];
const freshPage = async () => {
  if (page) await page.close();
  page = await browser.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('crash', () => console.log('The page crashed (out of memory?).'));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate((layout) => window.__nw.start({ boardLayoutMode: layout, weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}), LAYOUT);
  await page.waitForTimeout(400);
};

// One game played offline by the computer for every seat; returns the sampled states, each with
// the result of every listed action offline and the message it sends online.
const playGame = (settings, seed, levels, startState) => page.evaluate(({ settings, seed, levels, startState, seededSource, flagViewSource, STEPS, EVERY, MAX_LISTED }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const startState = ${JSON.stringify(startState || null)};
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
  showToast = (m) => { toast = m; };
  renderGame = () => {};
  setReportMessage = () => {};
  try {
    Math.random = rnd;
    const normalized = normalizeGameSetupSettings(settings);
    gameSetupSettings = normalized;
    let state = startState || clone(createInitialLocalGameState(normalized));
    // The computer plays every seat offline; online the host's device drives the computer seats.
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, 'cpu']));
    state.cpuLevels = startState ? state.cpuLevels : Object.fromEntries(Object.keys(state.players).map((p) => [p, levels[p] || 2]));
    // As a lobby of computer seats sets it (offline turn starts read it, e.g. continent Marines).
    localCpuPlayerNumbers = Object.keys(state.players).map(Number);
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
    const ZOMBIE_GAME = state.objectiveMode === 'zombie';
    const picks = [];
    const flagView = ${flagViewSource};
    const events = { turnStarts: 0, bonuses: 0, marinesGranted: 0, massed: 0, captures: 0, emptied: 0, battles: 0, wins: 0, territoryWins: 0, holderChanges: 0, pickAttacks: 0, mateTargets: 0, mateLandChanged: 0 };
    const score = (rec, p) => Number((rec || {})[p] || 0);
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
      const pickTgt = chosen.targetId ? state.units.find((u) => u.id === chosen.targetId) : null;
      if (pickTgt && ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board'].includes(chosen.type)) {
        events.pickAttacks += 1;
        if (pickTgt.owner !== me && areOwnersAllied(state, me, pickTgt.owner)) events.mateTargets += 1;
        if (pickTgt.owner === me || areOwnersAllied(state, me, pickTgt.owner)) flagChecks.push('turn ' + state.turn + ' P' + me + ' picked ' + chosen.type + ' at its own side: P' + pickTgt.owner + ' ' + pickTgt.type);
      }
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: 'executeCpuAction ' + played.offline.error + ' on ' + chosen.type, samples, escortBreaks, flagChecks, picks, events };
      applied = played.after;
      if (applied && /Risk|battle/i.test((applied.log || []).slice((state.log || []).length).join(' '))) events.battles += 1;
      if (applied && played.sent) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: flagView(applied), action: chosen, offLog: (applied.log || []).slice((state.log || []).length) });
      if (applied) {
        const why = 'turn ' + state.turn + ' P' + me + ' ' + chosen.type;
        const newLog = (applied.log || []).slice((state.log || []).length).join(' | ');
        const pn = Object.keys(applied.players).map(Number);
        const toPlace = (st, p) => Number(st.players?.[p]?.reinforcements || 0);
        const oldIds = new Set(state.units.map((u) => u.id));
        const newMarines = (p) => applied.units.filter((u) => !oldIds.has(u.id) && u.type === 'marine' && u.owner === p).length;
        const turnPassed = applied.activePlayer !== state.activePlayer || applied.turn !== state.turn;
        if (turnPassed && !applied.winner) {
          events.turnStarts += 1;
          const next = applied.activePlayer;
          // The fleet whose turn ended: its unplaced Marines took up positions.
          if (toPlace(applied, me) && next !== me) flagChecks.push(why + ': P' + me + ' still has ' + toPlace(applied, me) + ' Marines to place after its turn ended');
          if (newMarines(me) > toPlace(state, me) && next !== me) flagChecks.push(why + ': P' + me + ' got ' + newMarines(me) + ' new Marines with ' + toPlace(state, me) + ' to place');
          // The fleet whose turn starts: Marines worth its whole continents.
          const bonus = WorldMap.getContinentBonus(applied, next, areOwnersAllied).total;
          const got = newMarines(next) + toPlace(applied, next) - toPlace(state, next);
          if (bonus) events.bonuses += 1;
          events.marinesGranted += got;
          if (got !== bonus) flagChecks.push(why + ': P' + next + ' got ' + got + ' continent Marines, its continents are worth ' + bonus + ' (' + newLog + ')');
          if (/massed/.test(newLog)) events.massed += 1;
        } else {
          pn.forEach((p) => {
            if (toPlace(applied, p) > toPlace(state, p)) flagChecks.push(why + ': P' + p + ' got Marines to place mid-turn (' + newLog + ')');
          });
        }
        (applied.islands || []).forEach((island, i) => {
          const was = (state.islands || [])[i];
          if (!island.territoryId || !was || was.owner === island.owner) return;
          events.captures += 1;
          if (!island.owner) { events.emptied += 1; return; }
          if (was.owner && island.owner !== was.owner && areOwnersAllied(applied, island.owner, was.owner)) flagChecks.push(why + ': ' + island.territoryId + ' passed from P' + was.owner + ' to its teammate P' + island.owner + ' (' + newLog + ')');
          if (was.owner && areOwnersAllied(applied, me, was.owner) && was.owner !== me) events.mateLandChanged += 1;
          // Taken by troops of the side that is playing (or, at a turn change, the fleet just played).
          if (island.owner !== me && !areOwnersAllied(applied, island.owner, me)) flagChecks.push(why + ': ' + island.territoryId + ' went from P' + (was.owner || '-') + ' to P' + island.owner + ' on P' + me + "'s move (" + newLog + ')');
        });
        if (applied.hill && state.hill && getHillController(state) !== getHillController(applied)) events.holderChanges += 1;
        if (applied.winner && !state.winner) {
          events.wins += 1;
          const tw = WorldMap.getTerritoryWinner(applied, pn);
          if (tw && (tw === applied.winner || areOwnersAllied(applied, tw, applied.winner))) events.territoryWins += 1;
          else {
            const kind = applied.objectiveMode;
            events['win:' + kind] = (events['win:' + kind] || 0) + 1;
            const rivals = pn.filter((p) => !areOwnersAllied(applied, p, applied.winner) && p !== applied.winner);
            if (kind === 'carrier_elimination') {
              const left = rivals.filter((p) => applied.units.some((u) => u.owner === p && u.type === 'carrier' && u.hp > 0));
              if (left.length && !WorldMap.getConquestWinner(applied, pn)) flagChecks.push(why + ': P' + applied.winner + ' won a carrier game while P' + left.join(',') + ' still has a carrier (' + newLog + ')');
            } else if (kind === 'zombie') {
              // A zombie win: no survivor ship afloat; a survivor win: no zombie ship or aircraft left.
              const zs = applied.zombiePlayers || [];
              const ship = (u) => u.hp > 0 && isNavalShipType(u);
              if (zs.includes(applied.winner)) {
                const left = applied.units.filter((u) => isHumanPlayerOwner(u.owner) && !zs.includes(u.owner) && ship(u));
                if (left.length) flagChecks.push(why + ': the zombies won with survivor ships afloat: ' + left.slice(0, 3).map((u) => 'P' + u.owner + ' ' + u.type).join(', '));
              } else if (applied.units.some((u) => zs.includes(u.owner) && u.hp > 0 && (ship(u) || u.isAircraft))) {
                flagChecks.push(why + ': P' + applied.winner + ' won while a zombie fleet still has ships or aircraft');
              }
            } else if (kind === 'king_of_hill') {
              const target = applied.hill?.pointsToWin ?? 5;
              const mine = score(applied.hillPoints, applied.winner);
              if (mine < target && !WorldMap.getConquestWinner(applied, pn)) flagChecks.push(why + ': P' + applied.winner + ' won the hill with ' + mine + '/' + target + ' (' + newLog + ')');
            }
          }
        }
      }
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => escortBreaks.push('pick ' + chosen.type + ': ' + b));
      phaseActions += 1;
      if (applied) {
        applied.units.forEach((u) => {
          const was = state.units.find((x) => x.id === u.id);
          // A unit whose move is used up never gets it back in the same turn.
          // (World map troops that win a battle advance into the land they took, and may keep attacking;
          // the build phase's regroup (fortify) may move any troops, as in Risk.)
          const advance = chosen.type === 'fortify' || chosen.type === 'attack' && (applied.log || []).slice((state.log || []).length).some((l) => /troops took|moved in/.test(String(l)));
          // (Zombie games: a troop that went over to the zombies joins its new side's army square in the same
          // territory, as every side's troops in a territory gather on one square: not a move.)
          const regathered = ZOMBIE_GAME && was && u.type === 'marine' && WorldMap.getTerritoryAt(applied, u.row, u.col)
            && WorldMap.getTerritoryAt(applied, u.row, u.col) === WorldMap.getTerritoryAt(state, was.row, was.col);
          if (!advance && !regathered && was && was.movedThisTurn && !was.transportedByUnitId && !was.dockedOnCarrierId && was.owner === u.owner && was.turnKey === u.turnKey
            && (u.row !== was.row || u.col !== was.col) && !u.transportedByUnitId && !u.dockedOnCarrierId && applied.turn === state.turn && applied.activePlayer === state.activePlayer) {
            escortBreaks.push('MOVE ' + JSON.stringify(chosen) + ' moved ' + u.id + ' again after its move was used up; before: ' + JSON.stringify(was && { row: was.row, col: was.col, moved: was.movedThisTurn, rem: was.remainingMove, t: was.transportedByUnitId, owner: was.owner, inf: was.infectedTurn }) + ' after: ' + JSON.stringify({ row: u.row, col: u.col, owner: u.owner, island: u.islandId, keys: Object.keys(u).join() }) + ' log: ' + JSON.stringify(applied.log.slice(-4)));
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
    return { samples, escortBreaks, flagChecks, picks, events, end: { turn: state.turn, winner: state.winner }, final: Object.assign(clone(state), { log: (state.log || []).slice(-30) }) };
  } finally {
    Object.assign(window, {});
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
  }
})()`), { settings, seed, levels, startState, seededSource, flagViewSource, STEPS, EVERY, MAX_LISTED });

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
  const objectiveMode = ZOMBIE ? 'zombie' : ['carrier_elimination', 'domination', 'carrier_elimination', 'king_of_hill'][g % 4];
  const localPlayerCount = TEAMS ? 4 : ZOMBIE ? pick([2, 3, 3, 4]) : pick([2, 2, 3, 4]);
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  let zombiePlayers = null;
  if (ZOMBIE) {
    zombiePlayers = rand() < 0.5 ? [localPlayerCount] : seats.filter(() => rand() < 0.5);
    if (!zombiePlayers.length || zombiePlayers.length === localPlayerCount) zombiePlayers = [1 + Math.floor(rand() * localPlayerCount)];
  }
  const teamModes = TEAMS ? ['p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] : ZOMBIE ? { [localPlayerCount]: ['ffa'] } : { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const settings = {
    objectiveMode,
    boardLayoutMode: LAYOUT,
    weatherMode: 'clear',
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: { 1: 'cpu', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
    ...(zombiePlayers ? { zombiePlayers } : {}),
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${LAYOUT === 'world_map' ? 'world' : LAYOUT}/${objectiveMode}${zombiePlayers ? ` ${zombiePlayers.join('+')}` : ''}/${localPlayerCount}p/${settings.localTeamMode} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  totals.games += 1;
  // Played in chunks of STEPS (the page keeps every pick of a chunk; longer chunks ran the test page out of memory) until a winner or CHUNKS chunks.
  let carry = null;
  for (let chunk = 0; chunk < CHUNKS; chunk += 1) {
  // A fresh page each chunk: a long run in one page runs out of memory.
  await freshPage();
  let out;
  try { out = await playGame(settings, gameSeed + chunk, levels, carry); } catch (e) { out = { error: `chunk ${chunk}: ${String(e.message).split('\n')[0]}` }; }
  carry = out.final;
  if (process.env.DUMP && carry) (await import("node:fs")).writeFileSync(process.env.DUMP, JSON.stringify({ carry, levels, settings }));
  if (process.env.VERBOSE) console.log('chunk', chunk, 'heap MB', await page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6)).catch(() => '?'), 'units', carry?.units?.length, JSON.stringify((carry?.units || []).reduce((m, u) => { const k = u.type + ':' + u.owner; m[k] = (m[k] || 0) + 1; return m; }, {})), 'turn', carry?.turn, 'picks', out.picks?.length, 'json KB', Math.round(JSON.stringify(out).length / 1e3));
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.escortBreaks || []).forEach((b) => failures.push(b.startsWith('MOVE ') ? `${label}: offline, ${b.slice(5)}` : `${label}: escort rule broken offline: ${b}`));
  if (out.end && (out.end.winner || out.error || chunk === CHUNKS - 1)) totals.rounds.push(`${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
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
    // Online seat 1 is the room's host (a person), so the server leaves its continent Marines for it
    // to place; offline every seat is the computer and masses them. Place them as the computer does.
    if ((p.offLog || []).some((l) => /^Player 1 massed/.test(String(l))) && online.state.activePlayer === 1 && (online.state.players[1]?.reinforcements || 0) > 0) {
      totals.hostPlaced = (totals.hostPlaced || 0) + 1;
      engine.autoPlaceReinforcements(online.state, 1, true);
    }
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
  if (out.error || !carry || carry.winner) break;
  // A stand-off where a computer only piles up Marines (500+ units by turn 20 seen) makes the test page's
  // copies too big to keep; stop that game there (a computer strength item in the backlog, not a rules one).
  if (carry.units.length > MAX_UNITS) { totals.standoffs = (totals.standoffs || 0) + 1; totals.rounds.push(`${carry.turn}(stand-off, ${carry.units.length} units)`); break; }
  }
}

await browser.close();
server.close();
const summary = Object.entries(tally).map(([k, v]) => `${k} ${v.n}${v.off || v.on ? ` (refused offline ${v.off}, online ${v.on})` : ''}`).join(', ');
console.log(`Games ${totals.games}, sampled turns ${totals.samples}, actions tried ${totals.actions}, computer moves replayed online ${totals.picks || 0}; turns reached (winner) ${totals.rounds.join(' ')}.`);
console.log(`World events offline: turn starts ${totals.turnStarts || 0}, continent bonuses ${totals.bonuses || 0} (${totals.marinesGranted || 0} Marines, massed ${totals.massed || 0} times), territories changed hands ${totals.captures || 0} (${totals.emptied || 0} left empty), steps with a battle ${totals.battles || 0}, hill changes ${totals.holderChanges || 0}, wins ${totals.wins || 0} (${totals.territoryWins || 0} by holding every territory${Object.keys(totals).filter((k) => k.startsWith('win:')).map((k) => `, ${totals[k]} ${k.slice(4)}`).join('')}).`);
console.log(summary);
if (TEAMS) console.log(`Teams: attacks the computer picked ${totals.pickAttacks || 0} (at a teammate's unit ${totals.mateTargets || 0}); a teammate's territory changed hands on another fleet's move ${totals.mateLandChanged || 0}.`);
if (totals.hostPlaced) console.log(`(${totals.hostPlaced} turn starts where seat 1, a person online, had Marines to place: placed as the computer does, then compared.)`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`CPU world game parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('CPU world game parity check passed.');
process.exit(0);
