// Rules audit: moving on the world map, step by step, for a person (not just the computer's picks).
// For every player-1 troop, ship and stack on random world boards (troops at home, in enemy and open
// land, aboard ships; ships along the coasts, some full; allies in team games) the squares the client
// offers (`getValidMovesForUnit` / `getValidMovesForGroup`, offline) must be the squares the server
// allows (`getValidMoves`, online). Then moves to those squares are made in both engines (offline
// `resolveMoveOnState`, online the `move_unit` message in a server room) with the same dice, and the
// boards afterwards must agree: every unit's square, owner, hit points and ship, and who holds each
// territory and island. Pirates' movement is covered dice for dice by pirate-parity.mjs.
// Run: node tests/e2e/world-move-parity.mjs   ("World move parity check passed.")
// BOARDS=80 SEED=7 MOVES=4 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
// LAYOUT=three_isles plays the Three Isles map (9 territories on three islands) instead of the world map.
const LAYOUT = process.env.LAYOUT || 'world_map';
// ZOMBIE=1: zombie games instead (no teams; one or more zombie seats, never all; player 1 on either side), so
// moves into a rival's land or onto a rival's ship also show who goes over to the zombies.
const ZOMBIE = process.env.ZOMBIE === '1';
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const World = engine.worldMapRules;
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const BOARDS = Number(process.env.BOARDS || 60);
const MOVES = Number(process.env.MOVES || 4);
// The same dice in both engines, from the start of each move (a constant would never end a loop
// that draws until it gets something new, such as a fresh unit id).
const DICE = [0.55, 0.21, 0.83, 0.37, 0.66, 0.09, 0.94, 0.48, 0.72, 0.15, 0.6, 0.31];
let seed = Number(process.env.SEED || 1);
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];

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
const client = connect('s1', 9321, 'world-move-tester');
client.send('join_room', { roomId: '', settings: { boardLayoutMode: LAYOUT, objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(client.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!getRoomRecordForTests(roomId)) throw new Error('No online room was created.');


let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const b = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...b, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3231));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('console', (m) => { if (process.env.DEBUG || /error/i.test(m.type())) console.log('console:', m.text().slice(0, 200)); });
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate((layout) => window.__nw.start({ boardLayoutMode: layout, weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}), LAYOUT);
await page.waitForTimeout(800);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = [];
  return JSON.parse(JSON.stringify(s));
})()`));
if (!World.isWorldState(base)) throw new Error('not a world map state');

const lookup = World.getCellTerritoryLookup(base);
const territories = [...lookup.cellsById.keys()];
const size = base.boardSize || base.gridSize || 30;
const fixed = base.units.filter((u) => ['dock', 'tower', 'flag_bridge'].includes(u.type));
const fixedCells = new Set(fixed.map((u) => `${u.row},${u.col}`));
const seaCells = [];
for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (!lookup.byKey.has(`${r},${c}`)) seaCells.push({ row: r, col: c });
const coastSea = seaCells.filter((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => lookup.byKey.has(`${c.row + dr},${c.col + dc}`)));
const TROOPS = ['marine', 'marine', 'marine', 'marine', 'marine_raider', 'seal'];
const SHIPS = ['destroyer', 'cruiser', 'submarine', 'amphibious', 'amphibious', 'battleship', 'frigate'].filter((t) => engine.unitRules[t]);
const carriers = base.units.filter((u) => u.type === 'carrier');

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const owners = rand() < 0.4 ? [1, 2, 3] : [1, 2];
  let teams = owners.length === 3 && rand() < 0.4 ? { teams: pick([{ 1: 1, 2: 2, 3: 1 }, { 1: 1, 2: 1, 3: 2 }]) } : {};
  let zombie = {};
  if (ZOMBIE) {
    teams = {};
    let zombiePlayers = owners.filter(() => rand() < 0.5);
    if (!zombiePlayers.length || zombiePlayers.length === owners.length) zombiePlayers = [pick(owners)];
    zombie = { objectiveMode: 'zombie', zombiePlayers, zombiePlayer: zombiePlayers[0] };
  }
  // Deal the territories out; most are held, a few open.
  const holder = new Map();
  territories.forEach((id) => holder.set(id, rand() < 0.1 ? null : pick(owners)));
  const islands = base.islands.map((island) => ({ ...island, owner: island.territoryId ? holder.get(island.territoryId) ?? null : island.owner }));
  const units = fixed.map((u) => ({ ...u }));
  carriers.forEach((c) => { if (owners.includes(c.owner)) units.push({ ...c, hasActed: false, movedThisTurn: false, attackedThisTurn: false }); });
  const phase = 'action';
  territories.forEach((id) => {
    const owner = holder.get(id);
    if (!owner) return;
    const cells = lookup.cellsById.get(id).filter((c) => !fixedCells.has(`${c.row},${c.col}`));
    if (!cells.length) return;
    const n = 1 + Math.floor(rand() * (rand() < 0.3 ? 6 : 3));
    for (let i = 0; i < n; i += 1) {
      const c = pick(cells);
      const extra = {};
      if (rand() < 0.12) { extra.movedThisTurn = true; extra.hasActed = true; }
      if (rand() < 0.08) extra.attackedThisTurn = true;
      units.push(unit(pick(TROOPS), owner, c.row, c.col, extra));
    }
  });
  // Ships along the coasts, some carrying troops.
  const ships = 6 + Math.floor(rand() * 10);
  for (let i = 0; i < ships; i += 1) {
    const c = pick(coastSea);
    if (units.some((u) => u.row === c.row && u.col === c.col)) continue;
    const owner = rand() < 0.5 ? 1 : pick(owners);
    const s = unit(pick(SHIPS), owner, c.row, c.col);
    units.push(s);
    if (s.type === 'amphibious' || rand() < 0.3) {
      const k = 1 + Math.floor(rand() * 3);
      for (let j = 0; j < k; j += 1) {
        // As both engines load one: a SEAL Team aboard is also the ship's SEAL marker, one per ship.
        const type = pick(TROOPS) === 'seal' && !s.carryingSealTeamId ? 'seal' : pick(['marine', 'marine', 'marine_raider']);
        const troop = unit(type, owner, c.row, c.col, { transportedByUnitId: s.id });
        if (type === 'seal') s.carryingSealTeamId = troop.id;
        units.push(troop);
      }
    }
  }
  const players = {};
  owners.forEach((p) => { players[p] = { ...(base.players?.[p] || base.players?.[1] || {}), bank: Math.floor(rand() * 10) }; });
  const board = { ...base, ...teams, ...zombie, grid: base.grid, units, islands, players, activePlayer: 1, phase,
    shipyards: (base.shipyards || []).filter((y) => owners.includes(y.player)) };
  // As in a real game: each fleet's troops in a territory stand on one square.
  World.consolidateTroops(board, (s, a, c) => a === c || (s.zombiePlayers
    ? s.zombiePlayers.includes(a) === s.zombiePlayers.includes(c)
    : Boolean(s.teams && s.teams[a] && s.teams[a] === s.teams[c])));
  boards.push(board);
}

const room = () => getRoomRecordForTests(roomId);
const serverTry = (state, [event, payload]) => {
  const r = room();
  r.state = JSON.parse(JSON.stringify(state));
  client.emitted.length = 0;
  const before = JSON.stringify(r.state);
  const realRandom = Math.random;
  let k = 0;
  Math.random = () => DICE[k++ % DICE.length];
  try { client.send(event, payload); } finally { Math.random = realRandom; }
  const error = client.emitted.find(([e]) => e === 'game_error');
  if (error) return { error: error[1].message };
  return JSON.stringify(room().state) === before ? { error: '(nothing changed)' } : { ok: true, state: room().state };
};

if (process.env.DUMPBOARD) { (await import('node:fs')).writeFileSync('/tmp/board.json', JSON.stringify(boards[Number(process.env.DUMPBOARD)])); process.exit(0); }
const failures = [];
const tally = { turned: 0, movers: 0, squares: 0, moves: 0, refusedBoth: 0, battles: 0, captures: 0, cutShort: 0 };
const key = (moves) => moves.map(([r, c]) => `${r},${c}`).sort().join(' ');
const summarize = (state) => ({
  units: state.units.filter((u) => u.hp > 0).map((u) => `${u.id}:${u.type}:${u.owner}:${u.row},${u.col}:${u.hp}:${u.transportedByUnitId || ''}`).sort(),
  islands: (state.islands || []).map((i) => `${i.row},${i.col}:${i.owner ?? '-'}`).sort(),
});
const diff = (a, b) => {
  const out = [];
  ['units', 'islands'].forEach((k) => {
    const sa = new Set(a[k]); const sb = new Set(b[k]);
    const onlyA = a[k].filter((x) => !sb.has(x)); const onlyB = b[k].filter((x) => !sa.has(x));
    if (onlyA.length || onlyB.length) out.push(`${k}: offline [${onlyA.slice(0, 4).join(' ')}] online [${onlyB.slice(0, 4).join(' ')}]`);
  });
  return out;
};

for (let i = Number(process.env.FROM || 0); i < boards.length; i += 4) {
  const batch = boards.slice(i, i + 4);
  // Movers: every player-1 unit alone, and every player-1 stack (not aboard) moving together.
  const moverLists = batch.map((state) => {
    const movers = [];
    state.units.filter((u) => u.owner === 1 && !['dock', 'tower', 'flag_bridge'].includes(u.type)).forEach((u) => movers.push([u.id]));
    const stacks = new Map();
    state.units.filter((u) => u.owner === 1 && !u.transportedByUnitId && !u.dockedOnCarrierId && !['dock', 'tower', 'flag_bridge'].includes(u.type)).forEach((u) => {
      const k = `${u.row},${u.col}`; stacks.set(k, [...(stacks.get(k) || []), u.id]);
    });
    stacks.forEach((ids) => { if (ids.length > 1) movers.push(ids); });
    return movers;
  });
  const ask = () => page.evaluate(({ list, moverLists, MOVES, DICE, seedBase }) => window.__nw.run(`(() => {
    const list = ${JSON.stringify(list)};
    const moverLists = ${JSON.stringify(moverLists)};
    let s = ${seedBase};
    const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    const real = { showToast, currentGameState, random: Math.random };
    let toast = null;
    const DICE = ${JSON.stringify(DICE)};
    showToast = (m) => { toast = m; };
    try {
      return list.map((state, bi) => moverLists[bi].map((ids) => {
        const fresh = () => JSON.parse(JSON.stringify(state));
        const st = fresh();
        const group = ids.map((id) => st.units.find((u) => u.id === id));
        const moves = group.length === 1 ? getValidMovesForUnit(group[0], st) : getValidMovesForGroup(group, st);
        const chosen = [...moves].sort(() => r() - 0.5).slice(0, ${MOVES});
        const tried = chosen.map(([row, col]) => {
          const s0 = fresh();
          currentGameState = s0;
          const g0 = ids.map((id) => s0.units.find((u) => u.id === id));
          const dest = getResolvedMoveDestination(g0.length === 1 ? g0[0] : g0, s0, row, col);
          // As a tap does (17-selection-and-input.js): the unit's own square (offered as a stop in both engines),
          // or a move cut short before its first stop, is not sent.
          if (dest.row === g0[0].row && dest.col === g0[0].col) return { payload: null, cutShort: true, to: [row, col] };
          const payload = ids.length === 1 ? { unitId: ids[0], toRow: dest.row, toCol: dest.col } : { unitIds: ids, toRow: dest.row, toCol: dest.col };
          toast = null;
          { let k = 0; Math.random = () => DICE[k++ % DICE.length]; }
          let after = null; let error = null;
          try { after = resolveMoveOnState(s0, payload, { showToastOnError: true }); } catch (e) { error = 'threw: ' + e.message; } finally { Math.random = real.random; }
          if (!after && !error) error = toast || '(refused)';
          // Only what is compared comes back (whole boards for every move ran the page out of memory).
          return { payload, error, after: after ? {
            units: after.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.type + ':' + u.owner + ':' + u.row + ',' + u.col + ':' + u.hp + ':' + (u.transportedByUnitId || '')).sort(),
            islands: (after.islands || []).map((i) => i.row + ',' + i.col + ':' + (i.owner == null ? '-' : i.owner)).sort(),
            log: (after.log || []).slice(-6) } : null };
        });
        return { moves, tried };
      }));
    } finally {
      showToast = real.showToast; currentGameState = real.currentGameState; Math.random = real.random;
    }
  })()`), { list: batch, moverLists, MOVES, DICE, seedBase: 1000 + i });
  let answers;
  try { answers = await ask(); } catch (error) {
    // The page went away under a batch (seen once in a long run): reopen it and ask again.
    console.log(`boards ${i}-${i + batch.length - 1}: ${error.message.split('\n')[0]}; reopening the page`);
    await page.goto(`${url}/?hook=1`);
    await page.waitForFunction(() => window.__nw);
    await page.evaluate((layout) => window.__nw.start({ boardLayoutMode: layout, weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}), LAYOUT);
    await page.waitForTimeout(800);
    answers = await ask();
  }
  batch.forEach((state, bi) => {
    const label = `board ${i + bi}${state.teams ? ' (teams)' : ''}${state.zombiePlayers ? ` (zombies ${state.zombiePlayers.join('+')})` : ''}`;
    moverLists[bi].forEach((ids, m) => {
      const st = JSON.parse(JSON.stringify(state));
      const group = ids.map((id) => st.units.find((u) => u.id === id));
      const desc = group.map((u) => `${u.type}@${u.row},${u.col}${u.transportedByUnitId ? '(aboard)' : ''}${u.movedThisTurn ? '(moved)' : ''}`).join('+');
      const s = key(engine.getValidMoves(group.length === 1 ? group[0] : group, st));
      const { moves, tried } = answers[bi][m];
      const c = key(moves);
      tally.movers += 1;
      tally.squares += moves.length;
      if (s !== c) {
        const sSet = new Set(s.split(' ')); const cSet = new Set(c.split(' '));
        failures.push(`${label} ${desc}: squares online only [${[...sSet].filter((x) => x && !cSet.has(x)).join(' ')}] offline only [${[...cSet].filter((x) => x && !sSet.has(x)).join(' ')}]`);
      }
      tried.forEach(({ payload, error, after, cutShort, to }) => {
        if (cutShort) { tally.cutShort += 1; if (process.env.CUTS && tally.cutShort < 15) console.log(`cut short: ${label} ${desc} -> ${to}`); return; }
        tally.moves += 1;
        const online = serverTry(state, ['move_unit', payload]);
        const where = `${label} ${desc} -> ${payload.toRow},${payload.toCol}`;
        if (error && online.error) { tally.refusedBoth += 1; failures.push(`${where}: offered but refused offline (${error}) and online (${online.error})`); return; }
        if (error) { failures.push(`${where}: refused offline: ${error}`); return; }
        if (online.error) { failures.push(`${where}: refused online: ${online.error}`); return; }
        const a = { units: after.units, islands: after.islands }; const b = summarize(online.state);
        if ((after.log || []).some((l) => /battle|attack/i.test(l))) tally.battles += 1;
        if (JSON.stringify(a.islands) !== JSON.stringify(summarize(state).islands)) tally.captures += 1;
        { const was = new Map(state.units.map((u) => [u.id, u.owner]));
          if (a.units.some((x) => { const [id, , owner] = x.split(':'); return was.has(id) && String(was.get(id)) !== owner; })) tally.turned += 1; }
        const d = diff(a, b);
        if (d.length) failures.push(`${where}: boards differ: ${d.join('; ')}`);
      });
    });
  });
}

await browser.close();
server.close();
const summary = `${tally.movers} movers, ${tally.squares} squares offered, ${tally.moves} moves made (${tally.battles} with a battle, ${tally.captures} took land, ${tally.turned} turned a unit to another side, ${tally.cutShort} to the unit's own square, not sent, as a tap)`;
if (failures.length) {
  console.log(failures.slice(0, 30).join('\n'));
  console.log(`World move parity check FAILED (${failures.length} problems on ${boards.length} boards). ${summary}`);
  process.exit(1);
}
console.log(`World move parity check passed. (${boards.length} boards: ${summary})`);
process.exit(0);
