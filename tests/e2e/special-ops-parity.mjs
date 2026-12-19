// Rules audit: special operations, offline and online. Mines laid from a ship, SEAL Teams loaded
// onto a transport and deployed to take an adjacent destroyer, assault ship or enemy island,
// marines boarding a crippled ship, and assault ships building a harbor. Random crowded boards
// (two or three fleets, team games half the time); for every op player 1 could try (every
// loaded minelayer and nearby square, every transport on a SEAL's square, every SEAL or SEAL
// carrier and nearby square, every marine and nearby ship, every island), the local engine and a
// server room must agree on whether it is allowed and on the board afterwards, and the action
// menu must offer exactly the ops the engines allow (a teammate is never a target).
// Run: node tests/e2e/special-ops-parity.mjs   ("Special ops parity check passed.")
// BOARDS=200 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);
const navalExtras = require(`${ROOT}/shared/naval-extras.js`);

const BOARDS = Number(process.env.BOARDS || 120);
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const SIZE = 12;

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
const client = connect('s1', 9331, 'ops-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');
const room = () => getRoomRecordForTests(roomId);

let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3229));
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

const SHIPS = ['destroyer', 'frigate', 'submarine', 'battleship', 'cruiser', 'amphibious', 'swcc', 'carrier'];
const MINERS = ['destroyer', 'frigate', 'submarine', 'battleship'];
const YARDS = [{ player: 1, row: 1, col: 1 }, { player: 2, row: SIZE - 2, col: SIZE - 2 }, { player: 3, row: 1, col: SIZE - 2 }];
const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const islands = [];
  const owners = rand() < 0.6 ? [1, 2, 3] : [1, 2];
  const teams = owners.length === 3 && rand() < 0.7 ? { teams: pick([{ 1: 1, 2: 2, 3: 1 }, { 1: 1, 2: 1, 3: 2 }]) } : {};
  for (let i = 0; i < 9; i += 1) {
    const r = 3 + Math.floor(rand() * 6); const c = 3 + Math.floor(rand() * 6);
    if (grid[r][c]) continue;
    grid[r][c] = 1;
    islands.push({ row: r, col: c, value: 2, owner: rand() < 0.6 ? pick(owners) : null, hasDock: false, hasTower: false,
      storedResources: rand() < 0.5 ? 1 + Math.floor(rand() * 3) : 0, cells: [{ row: r, col: c }] });
  }
  const isLand = (r, c) => grid[r]?.[c] === 1;
  const units = [];
  const place = (type, owner, extra = {}, near = null) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = near ? Math.min(SIZE - 1, Math.max(0, near.row + Math.floor(rand() * 3) - 1)) : 2 + Math.floor(rand() * 8);
      const c = near ? Math.min(SIZE - 1, Math.max(0, near.col + Math.floor(rand() * 3) - 1)) : 2 + Math.floor(rand() * 8);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      const u = unit(type, owner, r, c, extra);
      units.push(u);
      return u;
    }
    return null;
  };
  const vary = (u) => {
    if (rand() < 0.3) u.hp = 1;
    if (rand() < 0.15) { u.attackedThisTurn = true; u.hasActed = rand() < 0.5; }
    if (rand() < 0.15) { u.movedThisTurn = true; }
    if (u.type === 'submarine' && rand() < 0.3) u.submerged = true;
  };
  // Player 1's special forces, with targets of every side around them.
  for (let i = 0; i < 4 + Math.floor(rand() * 3); i += 1) {
    const kind = pick(['miner', 'miner', 'seal', 'seal_aboard', 'marine', 'marine_aboard', 'amphib']);
    let actor = null;
    if (kind === 'miner') { actor = place(pick(MINERS), 1, { mineLoaded: rand() < 0.85 }); }
    else if (kind === 'seal') {
      actor = place('seal', 1);
      if (actor && rand() < 0.6) { const t = unit(pick(SHIPS.concat(['helicopter'])), rand() < 0.85 ? 1 : pick(owners), actor.row, actor.col); if (!isLand(t.row, t.col) || t.type === 'helicopter') units.push(t); }
    } else if (kind === 'seal_aboard') {
      const t = place(pick(SHIPS.concat(['helicopter'])), 1);
      if (t) { const s = unit('seal', 1, t.row, t.col, { transportedByUnitId: t.id }); t.carryingSealTeamId = s.id; units.push(s); actor = t; }
    } else if (kind === 'marine') { actor = place(pick(['marine', 'marine_raider']), 1); }
    else if (kind === 'marine_aboard') {
      const t = place(pick(SHIPS), 1);
      if (t) { units.push(unit(pick(['marine', 'marine_raider']), 1, t.row, t.col, { transportedByUnitId: t.id })); actor = t; }
    } else { actor = place('amphibious', 1); }
    if (!actor) continue;
    vary(actor);
    for (let k = 0; k < 3; k += 1) {
      const t = place(pick(['destroyer', 'destroyer', 'amphibious', 'frigate', 'cruiser', 'submarine', 'battleship', 'carrier', 'helicopter']), pick(owners), {}, actor);
      if (t) { vary(t); if (rand() < 0.5) t.hp = 1; }
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
    if (!isLand(r, c) && !units.some((u) => u.row === r && u.col === c)) units.push(unit('mine', pick(owners), r, c));
  }
  units.push(unit('carrier', 1, 0, 0), unit('carrier', 2, SIZE - 1, SIZE - 1));
  if (owners.includes(3)) units.push(unit('carrier', 3, 0, SIZE - 1));
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: Math.floor(rand() * 5) }; });
  boards.push({ ...base, ...teams, objectiveMode: 'carrier_elimination', grid, units, islands, flags: [], droppedResources: [],
    shipyards: YARDS.filter((y) => owners.includes(y.player)), players, activePlayer: 1, phase: 'action' });
}
boards.forEach((s) => navalExtras.assignShipNames(s));

// Every op player 1 could try on a board, as [kind, payload].
const near = (u, d) => {
  const out = [];
  for (let dr = -d; dr <= d; dr += 1) for (let dc = -d; dc <= d; dc += 1) {
    const r = u.row + dr; const c = u.col + dc;
    if ((dr || dc) && r >= 0 && c >= 0 && r < SIZE && c < SIZE) out.push({ row: r, col: c });
  }
  return out;
};
const opsFor = (s) => {
  const ops = [];
  const mine = s.units.filter((u) => u.owner === 1);
  mine.forEach((u) => {
    if (MINERS.includes(u.type)) near(u, 1).forEach((t) => ops.push(['mine', { actorId: u.id, row: t.row, col: t.col }]));
    if (s.units.some((o) => o.type === 'seal' && o.owner === 1 && !o.transportedByUnitId && o.row === u.row && o.col === u.col && o.id !== u.id)) ops.push(['load', { actorId: u.id }]);
    if (u.type === 'seal' || u.carryingSealTeamId) near(u, 1).forEach((t) => ops.push(['deploy', { actorId: u.id, row: t.row, col: t.col }]));
    if (['marine', 'marine_raider'].includes(u.type)) {
      s.units.filter((o) => o.owner !== 1 || o.id !== u.id).filter((o) => Math.abs(o.row - u.row) + Math.abs(o.col - u.col) <= 2 && o.id !== u.id && !o.transportedByUnitId)
        .forEach((o) => ops.push(['board', { actorId: u.id, targetId: o.id }]));
    }
  });
  s.islands.forEach((i) => ops.push(['harbor', { row: i.row, col: i.col }]));
  return ops;
};

const KEYS = ['units', 'players', 'flags', 'islands', 'activePlayer', 'phase', 'turn', 'winner', 'droppedResources'];
const norm = (s) => {
  const copy = JSON.parse(JSON.stringify(KEYS.map((k) => s?.[k] ?? null)));
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  copy[0] = (copy[0] || []).map((u) => sorted(u.type === 'dock' || u.type === 'mine' ? { ...u, id: '-', name: '-' } : u))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  copy[3] = (copy[3] || []).map(sorted);
  return JSON.stringify(copy);
};

// Offline: the local engine, plus what the action menu offers.
const offline = [];
for (let i = 0; i < boards.length; i += 4) {
  const batch = boards.slice(i, i + 4).map((s) => ({ state: s, ops: opsFor(s) }));
  const answers = await page.evaluate((list) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const real = { showToast, applyGameState, localPlayerNumber, currentGameState, localControlledPlayerNumbers, clearSelectionState };
    showToast = () => {}; clearSelectionState = () => {};
    applyGameState = (s) => { currentGameState = s; };
    try {
      return list.map(({ state, ops }) => ops.map(([kind, p]) => {
        currentGameState = JSON.parse(JSON.stringify(state));
        localPlayerNumber = 1; localControlledPlayerNumbers = [1];
        const s = currentGameState;
        const actor = p.actorId ? s.units.find((u) => u.id === p.actorId) : null;
        const isEnemy = (a, b) => !areOwnersAllied(s, a, b);
        let offered = false;
        if (kind === 'mine') offered = getMinePlacementTilesForUnit(actor, s).some((t) => t.row === p.row && t.col === p.col);
        if (kind === 'load') offered = Boolean(getLoadableSealForUnit(actor, s)) || false;
        if (kind === 'deploy') offered = getSealDeploymentTargetsForUnit(actor, s).some((t) => t.row === p.row && t.col === p.col);
        if (kind === 'board') offered = NavalExtras.getBoardTargets(actor, s, isEnemy).some((t) => t.id === p.targetId);
        if (kind === 'harbor') offered = s.units.filter((u) => u.owner === 1 && u.type === 'amphibious')
          .some((u) => getCapturableIslandsForUnit(u, s).some((i) => islandContainsCell(i, p.row, p.col)));
        const before = JSON.stringify(s);
        try {
          if (kind === 'mine') applyLocalPlaceMine(p.actorId, p.row, p.col);
          if (kind === 'load') applyLocalLoadSealTeam(p.actorId);
          if (kind === 'deploy') applyLocalDeploySealTeam(p.actorId, p.row, p.col);
          if (kind === 'board') applyLocalBoarding(p.actorId, p.targetId);
          if (kind === 'harbor') applyLocalCaptureIsland(p.row, p.col);
        } catch (e) { return { offered, error: e.message }; }
        const changed = JSON.stringify(currentGameState) !== before;
        return { offered, changed, after: changed ? JSON.parse(JSON.stringify(currentGameState)) : null };
      }));
    } finally {
      Object.assign(window, {});
      showToast = real.showToast; applyGameState = real.applyGameState; localPlayerNumber = real.localPlayerNumber;
      currentGameState = real.currentGameState; localControlledPlayerNumbers = real.localControlledPlayerNumbers; clearSelectionState = real.clearSelectionState;
    }
  })()`), batch);
  answers.forEach((a, k) => offline.push({ ops: batch[k].ops, results: a }));
}

const send = (event, payload) => {
  client.emitted.length = 0;
  client.send(event, payload);
  const error = client.emitted.find(([e]) => e === 'game_error');
  return error ? error[1].message : null;
};
const toMessage = (kind, p) => {
  if (kind === 'mine') return ['place_mine', { attackerId: p.actorId, row: p.row, col: p.col }];
  if (kind === 'load') return ['load_seal_team', { transportId: p.actorId }];
  if (kind === 'deploy') return ['deploy_seal_team', { transportId: p.actorId, targetRow: p.row, targetCol: p.col }];
  if (kind === 'board') return ['board_ship', { marineId: p.actorId, targetId: p.targetId }];
  return ['capture_island', { islandRow: p.row, islandCol: p.col }];
};

const failures = [];
const tally = {};
for (let b = 0; b < boards.length; b += 1) {
  const state = boards[b];
  const { ops, results } = offline[b];
  ops.forEach(([kind, p], k) => {
    const off = results[k];
    const t = (tally[kind] ||= { tried: 0, allowed: 0 });
    t.tried += 1;
    const label = `board ${b}${state.teams ? ' (teams)' : ''} ${kind} ${JSON.stringify(p)}`;
    if (off.error) { failures.push(`${label}: offline threw ${off.error}`); return; }
    const r = room();
    r.state = JSON.parse(JSON.stringify(state)); r.undoMoveState = null;
    const at = norm(r.state);
    const before = JSON.stringify(r.state);
    // The room re-derives teams from its own team mode; this board's teams were set by hand.
    send(...toMessage(kind, p));
    const after = room().state;
    if (state.teams && after) after.teams = { ...state.teams };
    const onChanged = norm(after) !== at || (kind === 'harbor' && JSON.stringify(after.players) !== JSON.stringify(state.players));
    if (off.changed) t.allowed += 1;
    if (off.changed !== onChanged) failures.push(`${label}: offline ${off.changed ? 'allowed' : 'refused'}, online ${onChanged ? 'allowed' : 'refused'}`);
    else if (off.changed && norm(off.after) !== norm(after)) {
      const A = JSON.parse(norm(off.after)); const B = JSON.parse(norm(after));
      const diff = KEYS.map((k, n) => JSON.stringify(A[n]) === JSON.stringify(B[n]) ? null : k).filter(Boolean);
      let detail = diff.join(',');
      if (diff.includes('units')) {
        const ua = A[0].map((u) => JSON.stringify(u)); const ub = new Set(B[0].map((u) => JSON.stringify(u)));
        const only = ua.filter((x) => !ub.has(x)).slice(0, 1); const ua2 = new Set(ua); const onlyB = B[0].map((u) => JSON.stringify(u)).filter((x) => !ua2.has(x)).slice(0, 1);
        if (process.env.DEBUG) detail += ` offline ${only} online ${onlyB}`;
      }
      if (diff.includes('islands') && process.env.DEBUG) detail += ` offline ${JSON.stringify(A[3])} online ${JSON.stringify(B[3])}`;
      failures.push(`${label}: boards differ afterwards (${detail})`);
    }
    if (off.offered !== off.changed) failures.push(`${label}: menu ${off.offered ? 'offers' : 'leaves out'} what the engine ${off.changed ? 'allows' : 'refuses'}`);
    if (off.changed) {
      // Never take a teammate's island, ship or structure.
      const allied = (o) => o && o !== 1 && state.teams && state.teams[o] === state.teams[1];
      const was = new Map(state.units.map((u) => [u.id, u.owner]));
      off.after.units.forEach((u) => { if (allied(was.get(u.id)) && u.owner === 1) failures.push(`${label}: offline took a teammate's ${u.type}`); });
      after.units.forEach((u) => { if (allied(was.get(u.id)) && u.owner === 1) failures.push(`${label}: online took a teammate's ${u.type}`); });
      state.islands.forEach((i, n) => {
        if (allied(i.owner) && off.after.islands[n]?.owner === 1) failures.push(`${label}: offline took a teammate's island`);
        if (allied(i.owner) && after.islands[n]?.owner === 1) failures.push(`${label}: online took a teammate's island`);
      });
    }
    void before;
  });
}

await browser.close();
server.close();
const summary = Object.entries(tally).map(([k, v]) => `${k} ${v.allowed}/${v.tried}`).join(', ');
if (failures.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^board \d+/, '').replace(/\{[^}]*\}/, '{}'); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 25).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Special ops parity check FAILED (${failures.length} problems on ${boards.length} boards). Allowed/tried: ${summary}`);
  process.exit(1);
}
console.log(`Special ops parity check passed. (${boards.length} boards; allowed/tried: ${summary})`);
process.exit(0);
