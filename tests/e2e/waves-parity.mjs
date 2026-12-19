// Rules audit: wave rounds in The Gauntlet and Harbor Town, offline and online. A round ends when every
// wave ship is gone (Harbor Town: once the harbor is taken, also after everyone has played five turns);
// at the end of that turn the next wave arrives, and round 10 cleared wins. Each game starts from the
// same lobby settings in both engines, then a chain of turns: between turns the test knocks out every
// wave unit, some friendly units or parks a friendly ship on Harbor Town's yard, then the winner check
// runs and the turn ends, in the local engine (`updateWinner`, `applyLocalEndTurn`) and in a server room
// (`updateWinner`, the `end_turn` message), with the same dice. They must agree on the round, the
// waiting round, Harbor Town's turn counts, whose turn it is, the turn number, the winner, every unit
// and the yards. Agreed rules checked too: a new wave is exactly that round's list for each wave fleet,
// with its aircraft, troops and SEALs aboard their ships; rounds go up one at a time (Harbor Town jumps
// from its guard to round 5 when the harbor is taken); a win comes only after round 10; losing every
// friendly unit loses.
// Run: node tests/e2e/waves-parity.mjs   ("Waves parity check passed.")   GAMES=60 SEED=7
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);
const roomManager = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 40);
const TURNS = Number(process.env.TURNS || 40);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 7919);
const pick = (list) => list[Math.floor(rand() * list.length)];
// CLEAR: chance a turn's end finds the whole wave sunk (lower it to let Harbor Town's five-turn rounds run).
const CLEAR = Number(process.env.CLEAR ?? 0.4);
const NON_COMBAT = new Set(['flag_bridge', 'dock', 'tower', 'mine', 'iceberg']);

// A stand-in socket.io server, as in undo-parity.mjs.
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
roomManager.attachRoomManager(io);
const host = connect('w1', 9431, 'waves-tester');
host.send('join_room', { roomId: '', settings: { boardLayoutMode: 'open_ocean', objectiveMode: 'gauntlet', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'host' } } });
await new Promise((resolve) => setTimeout(resolve, 200));
const roomId = String(host.emitted.find(([, p]) => p?.roomId)?.[1]?.roomId || Array.from(io.rooms)[0] || '');
if (!roomManager.getRoomRecordForTests(roomId)) throw new Error('No online room was created.');
const room = () => roomManager.getRoomRecordForTests(roomId);
const sendEndTurn = () => {
  host.emitted.length = 0;
  host.send('end_turn');
  const error = host.emitted.find(([e]) => e === 'game_error');
  return error ? error[1].message : null;
};

const snapshot = (s) => ({
  round: s.gauntletRound ?? null,
  pending: s.gauntletPendingRound ?? null,
  counts: JSON.stringify(Object.fromEntries(Object.entries(s.harborTownRoundTurnCounts || {}).filter(([, v]) => v))),
  captured: Boolean(s.harborTownCaptured),
  active: s.activePlayer,
  turn: s.turn,
  phase: s.phase,
  winner: s.winner ?? null,
  units: s.units.map((u) => `${u.owner}:${u.type}@${u.row},${u.col} hp${u.hp} ${u.dockedOnCarrierId ? 'd' : ''}${u.transportedByUnitId ? 't' : ''}${u.admiralLoaded ? 'A' : ''}`).sort().join(' | '),
  yards: (s.shipyards || []).map((y) => `${y.player}@${y.row},${y.col}`).join(' '),
});

// The test's own hand between turns: the same for both engines.
const perturb = (state) => {
  const friendly = state.gauntletFriendlyPlayers || [1];
  const enemy = state.gauntletEnemyPlayers || [];
  const roll = rand();
  const notes = [];
  if (roll < CLEAR) {
    state.units = state.units.filter((u) => !enemy.includes(u.owner));
    notes.push('wave cleared');
  } else if (roll < CLEAR + 0.1) {
    const enemies = state.units.filter((u) => enemy.includes(u.owner) && !NON_COMBAT.has(u.type) && !u.dockedOnCarrierId && !u.transportedByUnitId);
    const keep = new Set(enemies.slice(0, 1).map((u) => u.id));
    state.units = state.units.filter((u) => !enemy.includes(u.owner) || keep.has(u.id) || keep.has(u.dockedOnCarrierId) || keep.has(u.transportedByUnitId));
    notes.push('one wave ship left');
  }
  if (enemy.length > 1 && rand() < 0.1) {
    const seat = pick(enemy);
    state.units = state.units.filter((u) => u.owner !== seat);
    notes.push(`wave fleet ${seat} sunk`);
  }
  if (rand() < 0.06) {
    const seat = pick(friendly);
    state.units = state.units.filter((u) => u.owner !== seat);
    notes.push(`friendly ${seat} wiped out`);
  }
  if (state.objectiveMode === 'harbor_town' && state.shipyards?.length && rand() < 0.3) {
    const yard = state.shipyards[0];
    const ship = state.units.find((u) => friendly.includes(u.owner) && ['destroyer', 'cruiser', 'battleship', 'carrier', 'frigate', 'corvette', 'submarine'].includes(u.type) && !u.dockedOnCarrierId && !u.transportedByUnitId);
    if (ship) {
      const moving = new Set([ship.id]);
      state.units.forEach((u) => { if (u.dockedOnCarrierId === ship.id || u.transportedByUnitId === ship.id) moving.add(u.id); });
      state.units.forEach((u) => { if (moving.has(u.id)) { u.row = yard.row; u.col = yard.col; } });
      notes.push('ship on the harbor yard');
    }
  }
  return notes.join(', ');
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3241));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
const waves = await page.evaluate(() => window.__nw.run('JSON.parse(JSON.stringify(GAUNTLET_WAVES))'));

const clientStep = (state, seed) => page.evaluate(({ state, seed, seededSource }) => window.__nw.run(`(() => {
  const real = { applyGameState, showToast, currentGameState, random: Math.random };
  let out = null;
  try {
    showToast = () => {};
    applyGameState = (s) => { out = s; currentGameState = s; };
    Math.random = (${seededSource})(${seed});
    const s = ${JSON.stringify(state)};
    updateWinner(s);
    const afterWinner = JSON.parse(JSON.stringify(s));
    if (s.winner) return { afterWinner, after: afterWinner };
    currentGameState = s;
    applyLocalEndTurn();
    return { afterWinner, after: JSON.parse(JSON.stringify(out)) };
  } finally {
    Math.random = real.random; applyGameState = real.applyGameState; showToast = real.showToast; currentGameState = real.currentGameState;
  }
})()`), { state, seed, seededSource });

const serverStep = (state, seed) => {
  const s = JSON.parse(JSON.stringify(state));
  const realRandom = Math.random;
  Math.random = seeded(seed);
  try {
    engine.updateWinner(s);
    const afterWinner = JSON.parse(JSON.stringify(s));
    if (s.winner) return { afterWinner, after: afterWinner };
    const r = room();
    r.state = s; r.undoMoveState = null; r.undoMovePlayer = null;
    const error = sendEndTurn();
    return { afterWinner, after: JSON.parse(JSON.stringify(room().state)), error };
  } finally { Math.random = realRandom; }
};

const failures = [];
const ruleBreaks = [];
const tally = { games: 0, turns: 0, waves: 0, wins: 0, losses: 0, captures: 0, maxRound: 0 };
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = g % 2 ? 'harbor_town' : 'gauntlet';
  const settings = {
    objectiveMode,
    boardLayoutMode: pick(['random', 'open_ocean', 'three_isles', 'arctic']),
    weatherMode: 'clear',
    gauntletStyle: pick(['solo', 'coop']),
    gauntletDifficulty: pick(['normal', 'extreme']),
    seatModes: { 1: 'host', 2: 'cpu', 3: 'cpu', 4: 'cpu' },
  };
  const setupSeed = Math.floor(rand() * 1e9);
  let state = await page.evaluate(({ settings, seed, seededSource }) => window.__nw.run(`(() => {
    const realRandom = Math.random;
    const normalized = normalizeGameSetupSettings(${JSON.stringify(settings)});
    const saved = gameSetupSettings;
    gameSetupSettings = normalized;
    Math.random = (${seededSource})(${seed});
    try { return JSON.parse(JSON.stringify(createInitialLocalGameState(normalized))); }
    finally { Math.random = realRandom; gameSetupSettings = saved; }
  })()`), { settings, seed: setupSeed, seededSource });
  // The host drives every seat in the test room.
  state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, Number(p) === 1 ? 'host' : 'cpu']));
  const label = `${objectiveMode}/${settings.boardLayoutMode}/${settings.gauntletStyle}/${settings.gauntletDifficulty} #${g}`;
  tally.games += 1;
  for (let t = 0; t < TURNS && !state.winner; t += 1) {
    state.phase = 'build';
    state.log = [];
    const note = perturb(state);
    const before = JSON.parse(JSON.stringify(state));
    const seed = Math.floor(rand() * 1e9);
    const cl = await clientStep(before, seed);
    const sv = serverStep(before, seed);
    const where = `${label} turn ${t} (player ${before.activePlayer}, round ${before.gauntletRound}${note ? `, ${note}` : ''})`;
    if (sv.error) { failures.push(`${where}: server refused end_turn: ${sv.error}`); break; }
    const a = snapshot(cl.after); const b = snapshot(sv.after);
    const diff = Object.keys(a).filter((k) => a[k] !== b[k]);
    if (diff.length) {
      failures.push(`${where}: ${diff.map((k) => `${k}\n      client: ${String(a[k]).slice(0, 300)}\n      server: ${String(b[k]).slice(0, 300)}`).join('\n    ')}`);
      break;
    }
    const after = sv.after;
    tally.turns += 1;
    // Agreed rules.
    const friendly = before.gauntletFriendlyPlayers || [1];
    const enemy = before.gauntletEnemyPlayers || [];
    const friendlyLeft = before.units.some((u) => friendly.includes(u.owner) && !NON_COMBAT.has(u.type));
    if (!friendlyLeft && !(after.winner && !friendly.includes(after.winner))) ruleBreaks.push(`${where}: every friendly unit gone but no loss (winner ${after.winner})`);
    if (after.winner && friendly.includes(after.winner)) {
      tally.wins += 1;
      if ((before.gauntletRound || 1) < 10) ruleBreaks.push(`${where}: won in round ${before.gauntletRound}`);
    }
    if (after.winner && !friendly.includes(after.winner)) tally.losses += 1;
    const r0 = before.gauntletRound || 1; const r1 = after.gauntletRound || 1;
    if (r1 !== r0) {
      tally.waves += 1;
      tally.maxRound = Math.max(tally.maxRound, r1);
      const jump = objectiveMode === 'harbor_town' && r0 < 5 ? 5 : r0 + 1;
      if (r1 !== jump) ruleBreaks.push(`${where}: round went ${r0} -> ${r1} (expected ${jump})`);
      // The new wave: exactly the round's list for each wave fleet.
      const want = [...waves[r1 - 1]].sort().join(',');
      enemy.forEach((owner) => {
        const fresh = after.units.filter((u) => u.owner === owner && !before.units.some((x) => x.id === u.id) && u.type !== 'flag_bridge');
        const got = fresh.map((u) => u.type).sort().join(',');
        if (fresh.length && got !== want) ruleBreaks.push(`${where}: wave ${r1} for player ${owner} was [${got}], list is [${want}]`);
        fresh.forEach((u) => {
          const hostId = u.dockedOnCarrierId || u.transportedByUnitId;
          const carrier = hostId && after.units.find((x) => x.id === hostId);
          if (['plane', 'f35', 'helicopter', 'marine', 'seal'].includes(u.type) && hostId && (!carrier || carrier.row !== u.row || carrier.col !== u.col || carrier.owner !== owner)) ruleBreaks.push(`${where}: wave ${u.type} aboard a ship that isn't there`);
          if (!hostId && after.grid?.[u.row]?.[u.col] === 1) ruleBreaks.push(`${where}: wave ${u.type} placed on land at ${u.row},${u.col}`);
        });
      });
    }
    if (!before.harborTownCaptured && after.harborTownCaptured) tally.captures += 1;
    // Harbor Town: a round also ends once every fleet still playing has had five turns in it.
    if (objectiveMode === 'harbor_town' && after.harborTownCaptured && !after.winner && r1 === r0 && r0 >= 5) {
      const playing = Object.keys(after.players).map(Number).filter((p) => after.units.some((u) => u.owner === p && u.type !== 'flag_bridge' && !u.dockedOnCarrierId && !u.transportedByUnitId));
      const counts = after.harborTownRoundTurnCounts || {};
      if (playing.length && playing.every((p) => (counts[p] || 0) >= 5)) ruleBreaks.push(`${where}: every fleet still playing has had ${Math.min(...playing.map((p) => counts[p] || 0))} turns in round ${r0}, but no new wave (counts ${JSON.stringify(counts)})`);
    }
    state = after;
  }
}

await browser.close();
server.close();
console.log(`Games ${tally.games}, turns ${tally.turns}: waves ${tally.waves} (highest round ${tally.maxRound}), harbor taken ${tally.captures}, wins ${tally.wins}, losses ${tally.losses}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length) console.log(`Engines disagree (${failures.length}):\n  ${failures.slice(0, 6).join('\n  ')}`);
if (ruleBreaks.length) console.log(`Rule breaks (${ruleBreaks.length}):\n  ${[...new Set(ruleBreaks)].slice(0, 12).join('\n  ')}`);
if (failures.length || ruleBreaks.length || pageErrors.length) process.exit(1);
console.log('Waves parity check passed.');
process.exit(0);
