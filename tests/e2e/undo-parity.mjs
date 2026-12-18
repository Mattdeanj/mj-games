// Rules audit: taking back a move (the Undo key), offline and online. A player may undo only their
// last move, and only until they do anything else: an attack, torpedo, missile, ram, boarding,
// mine, harbor, dive, radar switch or the end of the phase must take the undo away (otherwise a
// player could roll the dice, dislike them, and undo the move to roll again). Each board plays a
// legal move, then a second legal action (any kind, from `getLegalActionPhaseActions`), in the local
// engine and in a server room. After the move both must offer an undo that puts the board back
// exactly; after a second move the undo goes back to before that move; after anything else
// neither may offer one, and the server must refuse `undo_last_move`. A move that wins the game
// can't be undone in either.
// Run: node tests/e2e/undo-parity.mjs   ("Undo parity check passed.")
// BOARDS=200 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 120);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

// A stand-in socket.io server, as in refit-parity.mjs.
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
const client = connect('s1', 9321, 'undo-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');

const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'pirate']);
const TYPES = Object.keys(engine.unitRules).filter((t) => !SKIP.has(t));
let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3227));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = [];
  return JSON.parse(JSON.stringify(s));
})()`));

const YARDS = [{ player: 1, row: 1, col: 1 }, { player: 2, row: SIZE - 2, col: SIZE - 2 }, { player: 3, row: 1, col: SIZE - 2 }];
const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const islands = [];
  for (let i = 0; i < 10; i += 1) {
    const r = 2 + Math.floor(rand() * 8); const c = 2 + Math.floor(rand() * 8);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: rand() < 0.35 ? pick([1, 2, 3]) : null, hasDock: false, hasTower: false,
      storedResources: rand() < 0.5 ? 1 + Math.floor(rand() * 3) : 0, cells: [{ row: r, col: c }] });
  }
  const isLand = (r, c) => grid[r][c] === 1;
  const owners = rand() < 0.4 ? [1, 2, 3] : [1, 2];
  const teams = owners.length === 3 && rand() < 0.5 ? { teams: pick([{ 1: 1, 2: 2, 3: 1 }, { 1: 1, 2: 1, 3: 2 }]) } : {};
  const units = [];
  // Everyone crowds the middle of the board, so attacks, rams and boarding come up.
  const place = (type, owner, extra = {}, near = null) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = near ? Math.min(SIZE - 1, Math.max(0, near.row + Math.floor(rand() * 3) - 1)) : 3 + Math.floor(rand() * 6);
      const c = near ? Math.min(SIZE - 1, Math.max(0, near.col + Math.floor(rand() * 3) - 1)) : 3 + Math.floor(rand() * 6);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c, extra);
      units.push(u);
      return u;
    }
    return null;
  };
  const count = 14 + Math.floor(rand() * 10);
  for (let i = 0; i < count; i += 1) {
    const owner = rand() < 0.5 ? 1 : pick(owners);
    const u = place(pick(TYPES), owner);
    if (!u) continue;
    if (rand() < 0.25) u.hp = 1; // crippled: rams and prize crews
    else if (rand() < 0.3) u.hp = Math.max(1, u.hp - 1);
    if (rand() < 0.3) u.torpedoLoaded = true;
    if (rand() < 0.3) u.mineLoaded = true;
    if (rand() < 0.4) { u.tomahawkCharges = 1; u.tomahawkLoaded = true; }
    if (u.type === 'submarine' && rand() < 0.4) u.submerged = true;
    if (rand() < 0.15) { u.movedThisTurn = true; u.remainingMove = 0; }
    if (rand() < 0.1) { u.hasActed = true; u.attackedThisTurn = true; }
    // A friend or an enemy alongside.
    if (rand() < 0.4) place(pick(TYPES), rand() < 0.5 ? owner : pick(owners), {}, u);
  }
  for (let i = 0; i < 3; i += 1) place(pick(['seal', 'marine', 'marine_raider', 'amphibious', 'swcc']), 1);
  for (let i = 0; i < 4; i += 1) {
    const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
    if (!isLand(r, c) && !units.some((u) => u.row === r && u.col === c)) units.push(unit('mine', pick(owners), r, c));
  }
  units.push(unit('carrier', 1, 0, 0), unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: Math.floor(rand() * 8) }; });
  const mode = rand() < 0.2 ? 'capture_flag' : 'carrier_elimination';
  const flags = mode === 'capture_flag' ? [1, 2].map((owner) => {
    const y = YARDS.find((s) => s.player === owner);
    return { owner, homeRow: y.row, homeCol: y.col + (owner === 1 ? 1 : -1), row: y.row, col: y.col + (owner === 1 ? 1 : -1) };
  }) : [];
  boards.push({ ...base, ...teams, objectiveMode: mode, grid, units, islands, flags, droppedResources: [],
    shipyards: YARDS.filter((y) => owners.includes(y.player)), players, activePlayer: 1, phase: 'action' });
}


const room = () => getRoomRecordForTests(roomId);
const navalExtras = require(`${ROOT}/shared/naval-extras.js`);
// A live game's ships already carry their names (the server names new ones on every change).
boards.forEach((s) => navalExtras.assignShipNames(s));
const KEYS = ['units', 'players', 'flags', 'islands', 'activePlayer', 'phase', 'turn', 'winner', 'droppedResources'];
const pickKeys = (s) => JSON.stringify(KEYS.map((k) => s?.[k] ?? null));
const send = (event, payload) => {
  client.emitted.length = 0;
  client.send(event, payload);
  const error = client.emitted.find(([e]) => e === 'game_error');
  return error ? error[1].message : null;
};
const isMove = (a) => a.type === 'move' || a.type === 'move_convoy';

// Offline: in the page.
const offlineRuns = [];
for (let i = 0; i < boards.length; i += 5) {
  const batch = boards.slice(i, i + 5);
  const answers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const real = { showToast, applyGameState, localPlayerNumber, currentGameState, localControlledPlayerNumbers, clearSelectionState };
    showToast = () => {};
    applyGameState = (s) => { currentGameState = s; };
    const keys = ['units', 'players', 'flags', 'islands', 'activePlayer', 'phase', 'turn', 'winner', 'droppedResources'];
    const pickKeys = (s) => JSON.stringify(keys.map((k) => s?.[k] ?? null));
    const isMove = (a) => a.type === 'move' || a.type === 'move_convoy';
    try {
      return list.map((state, bi) => {
        currentGameState = JSON.parse(JSON.stringify(state));
        localPlayerNumber = 1; localControlledPlayerNumbers = [1];
        const moves = getLegalActionPhaseActions(currentGameState, 1).filter(isMove);
        if (!moves.length) return null;
        const move = moves[(bi * 7919 + list.length) % moves.length];
        const before = pickKeys(currentGameState);
        clearLocalUndoMove();
        executeCpuAction(move);
        const afterMove = JSON.parse(JSON.stringify(currentGameState));
        const r = { move, moved: pickKeys(currentGameState) !== before, winner: currentGameState.winner || null,
          undoAfterMove: canShowUndoMoveButton(currentGameState), snapIsBefore: localUndoMoveState ? pickKeys(localUndoMoveState) === before : null,
          afterMove: pickKeys(afterMove), afterMoveState: afterMove };
        // Undo it, as the key does.
        if (localUndoMoveState) {
          const undone = cloneGameState(localUndoMoveState); clearLocalUndoMove(); applyGameState(undone);
          r.undoneMatches = pickKeys(currentGameState) === before;
        }
        // The actions the computer's list leaves out: radar, dives, helicopter landings, Auto Attack, end of phase.
        r.extras = [];
        const mine = afterMove.units.filter((u) => u.owner === 1);
        const extras = [];
        const radar = mine.find((u) => NavalExtras.canSwitchRadar(afterMove, u));
        if (radar) { const on = !NavalExtras.isRadarOn(radar); extras.push(['radar', () => executeContextAction({ type: on ? 'radar_on' : 'radar_off', actorId: radar.id }), ['set_ship_radar', { unitId: radar.id, on }]]); }
        const sub = mine.find((u) => u.type === 'submarine' && !u.attackedThisTurn && !u.carryingFlagOwner);
        if (sub) { const down = !sub.submerged; extras.push(['dive', () => executeContextAction({ type: down ? 'submerge_submarine' : 'resurface_submarine', actorId: sub.id }), ['toggle_submarine_submerged', { unitId: sub.id, submerged: down }]]); }
        const heli = mine.find((u) => u.type === 'helicopter' && !u.dockedOnCarrierId && getAircraftActionsUsed(u) < 2);
        if (heli) extras.push(['land', () => executeContextAction({ type: 'land_helicopter', actorId: heli.id }), ['set_helicopter_landed', { unitId: heli.id, landed: true }]]);
        if (getAutoAttackers(afterMove).length) extras.push(['auto_attack', () => applyLocalAutoAttack(), ['auto_attack', { targetedUnitIds: [] }]]);
        extras.push(['end_phase', () => executeCpuAction({ type: 'end_phase' }), ['end_phase', undefined]]);
        extras.forEach(([kind, run, msg]) => {
          currentGameState = JSON.parse(JSON.stringify(afterMove));
          localUndoMoveState = JSON.parse(JSON.stringify(state));
          const at = pickKeys(currentGameState);
          try { run(); } catch (e) { r.extras.push({ kind, msg, error: e.message }); return; }
          r.extras.push({ kind, msg, changed: pickKeys(currentGameState) !== at, undo: canShowUndoMoveButton(currentGameState) });
        });
        // Again, then a second action.
        currentGameState = JSON.parse(JSON.stringify(afterMove));
        localUndoMoveState = JSON.parse(JSON.stringify(state));
        const seconds = getLegalActionPhaseActions(currentGameState, 1);
        if (!seconds.length) return r;
        const others = seconds.filter((a) => !isMove(a));
        const pool = others.length && bi % 3 !== 0 ? others : seconds;
        const second = pool[(bi * 104729 + 3) % pool.length];
        const mid = pickKeys(currentGameState);
        executeCpuAction(second);
        r.second = second;
        r.secondChanged = pickKeys(currentGameState) !== mid;
        r.undoAfterSecond = canShowUndoMoveButton(currentGameState);
        r.snapAfterSecond = localUndoMoveState ? (pickKeys(localUndoMoveState) === mid ? 'mid' : pickKeys(localUndoMoveState) === before ? 'before' : 'other') : null;
        return r;
      });
    } finally {
      showToast = real.showToast; applyGameState = real.applyGameState; localPlayerNumber = real.localPlayerNumber;
      currentGameState = real.currentGameState; localControlledPlayerNumbers = real.localControlledPlayerNumbers;
      clearLocalUndoMove();
    }
  })()`), batch);
  offlineRuns.push(...answers);
}

// Online: the message the computer would send, into the server room.
const toMessage = async (state, action) => page.evaluate(([s, a]) => window.__nw.run(`(() => {
  const real = { isLocalMode, ensureSocket, currentGameState, showToast, localPlayerNumber };
  let sent = null;
  currentGameState = ${JSON.stringify(s)}; localPlayerNumber = 1; showToast = () => {};
  isLocalMode = () => false;
  ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
  try { executeCpuAction(${JSON.stringify(a)}); } finally {
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; currentGameState = real.currentGameState;
    showToast = real.showToast; localPlayerNumber = real.localPlayerNumber;
  }
  return sent;
})()`), [state, action]);

const failures = [];
const tally = { boards: 0, moves: 0, undone: 0, secondMoves: 0, secondOther: 0, mineHits: 0, wins: 0 };
const secondKinds = {};
const extraKinds = {};
for (let b = 0; b < boards.length; b += 1) {
  const off = offlineRuns[b];
  if (!off || !off.moved) continue;
  const state = boards[b];
  const label = `board ${b} ${off.move.type}`;
  tally.boards += 1; tally.moves += 1;
  if (off.winner) tally.wins += 1;
  const minesBefore = state.units.filter((u) => u.type === 'mine').length;
  if (off.afterMoveState.units.filter((u) => u.type === 'mine').length < minesBefore) tally.mineHits += 1;
  // Offline expectations.
  if (off.winner) {
    if (off.undoAfterMove) failures.push(`${label}: offline offers undo after a winning move`);
  } else {
    if (!off.undoAfterMove) failures.push(`${label}: offline offers no undo after a move`);
    if (off.snapIsBefore === false) failures.push(`${label}: offline undo snapshot is not the board before the move`);
    if (off.undoneMatches === false) failures.push(`${label}: offline undo does not restore the board`);
  }
  // Online: the same move.
  const r = room();
  r.state = JSON.parse(JSON.stringify(state)); r.undoMoveState = null; r.undoMovePlayer = null;
  const before = pickKeys(r.state);
  const msg = await toMessage(state, off.move);
  const err = msg ? send(...msg) : 'no message';
  if (err) { failures.push(`${label}: online refused the move: ${err}`); continue; }
  const onAfter = JSON.parse(JSON.stringify(room().state));
  const hasUndo = Boolean(room().undoMoveState) && room().undoMovePlayer === 1;
  if (off.winner || onAfter.winner) {
    const e2 = send('undo_last_move');
    if (!e2) failures.push(`${label}: online accepted undo after a winning move (${onAfter.winner})`);
    if (Boolean(off.winner) !== Boolean(onAfter.winner)) failures.push(`${label}: winner differs (offline ${off.winner}, online ${onAfter.winner})`);
    continue;
  }
  // A game that is over stays over: no take-backs once a winner is named (the Undo key hides).
  if (hasUndo) {
    const saved = room().state;
    room().state = { ...JSON.parse(JSON.stringify(saved)), winner: 1 };
    if (!send('undo_last_move')) { failures.push(`${label}: online accepted undo once the game was won`); room().undoMoveState = JSON.parse(JSON.stringify(state)); room().undoMovePlayer = 1; }
    room().state = saved;
  }
  if (!hasUndo) failures.push(`${label}: online offers no undo after a move`);
  else {
    const e2 = send('undo_last_move');
    if (e2) failures.push(`${label}: online refused undo: ${e2}`);
    else if (pickKeys(room().state) !== before) failures.push(`${label}: online undo does not restore the board`);
    else tally.undone += 1;
    if (room().undoMoveState) failures.push(`${label}: online undo can be used twice`);
  }
  // Online: the actions the computer's list leaves out.
  for (const ex of off.extras || []) {
    const t = (extraKinds[ex.kind] ||= { tried: 0, done: 0 });
    t.tried += 1;
    if (ex.error) { failures.push(`${label} then ${ex.kind}: offline threw ${ex.error}`); continue; }
    if (!ex.changed) continue; // not allowed here (offline refused); nothing to undo past
    if (ex.undo) failures.push(`${label} then ${ex.kind}: offline still offers undo`);
    const rr = room();
    rr.state = JSON.parse(JSON.stringify(onAfter)); if (state.teams) rr.state.teams = { ...state.teams };
    rr.undoMoveState = JSON.parse(JSON.stringify(state)); rr.undoMovePlayer = 1;
    const e = send(ex.msg[0], ex.msg[1]);
    if (e) { failures.push(`${label} then ${ex.kind}: online refused what offline allowed: ${e}`); continue; }
    t.done += 1;
    if (room().undoMoveState) failures.push(`${label} then ${ex.kind}: online still offers undo`);
    if (!send('undo_last_move')) failures.push(`${label} then ${ex.kind}: online accepted undo_last_move`);
  }
  // Online second action.
  if (!off.second) continue;
  // The room re-derives teams from its own team mode on load; this board's teams were set by hand.
  if (state.teams) onAfter.teams = { ...state.teams };
  room().state = JSON.parse(JSON.stringify(onAfter)); room().undoMoveState = JSON.parse(JSON.stringify(state)); room().undoMovePlayer = 1;
  const mid = pickKeys(room().state);
  const msg2 = await toMessage(off.afterMoveState, off.second);
  const err2 = msg2 ? send(...msg2) : 'no message';
  const kind = off.second.type;
  secondKinds[kind] = (secondKinds[kind] || 0) + 1;
  if (err2) { failures.push(`${label} then ${kind}: online refused it: ${err2} (${JSON.stringify(off.second)}; offline ${off.secondChanged ? 'took it' : 'refused it too'})`);
    continue; }
  const onUndo = Boolean(room().undoMoveState) && room().undoMovePlayer === 1;
  const onSnap = room().undoMoveState ? (pickKeys(room().undoMoveState) === mid ? 'mid' : pickKeys(room().undoMoveState) === pickKeys(state) ? 'before' : 'other') : null;
  const won = room().state.winner;
  if (isMove(off.second) && !won) {
    tally.secondMoves += 1;
    if (!off.undoAfterSecond) failures.push(`${label} then ${kind}: offline offers no undo after the second move`);
    if (!onUndo) failures.push(`${label} then ${kind}: online offers no undo after the second move`);
    if (off.snapAfterSecond !== 'mid') failures.push(`${label} then ${kind}: offline undo goes to ${off.snapAfterSecond}, not before the second move`);
    if (onSnap !== 'mid') failures.push(`${label} then ${kind}: online undo goes to ${onSnap}, not before the second move`);
  } else if (!isMove(off.second)) {
    tally.secondOther += 1;
    if (off.undoAfterSecond) failures.push(`${label} then ${kind}: offline still offers undo`);
    if (onUndo) failures.push(`${label} then ${kind}: online still offers undo`);
    if (!send('undo_last_move')) failures.push(`${label} then ${kind}: online accepted undo_last_move`);
  }
}

await browser.close();
server.close();
const summary = `${tally.moves} moves (${tally.undone} undone online, ${tally.wins} winning, ${tally.mineHits} set off a mine); second actions: ${Object.entries(secondKinds).map(([k, n]) => `${k} ${n}`).join(', ')}; also ${Object.entries(extraKinds).map(([k, v]) => `${k} ${v.done}`).join(', ')}`;
if (failures.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^board \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 25).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Undo parity check FAILED (${failures.length} problems on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`Undo parity check passed. (${boards.length} boards: ${summary})`);
process.exit(0);
