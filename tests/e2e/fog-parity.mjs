// Rules audit: fog, storms and icebergs. The client engine (offline / vs computer) and the server
// engine (online) must agree on what each fleet can see in fog (radar on or silent, drones,
// air-defence cruisers, submerged subs, teams), on who may shoot whom when the target is hidden
// (guns, torpedoes past an iceberg, Tomahawks, return fire), on where a unit may move when a
// hidden stealthy enemy sits in the way (the client stops the mover short; that square must be a
// legal move online too), and on where icebergs drift at the start of a turn (same dice).
// Run: node tests/e2e/fog-parity.mjs   ("Fog parity check passed.")
// BOARDS=300 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 200);
let seed = Number(process.env.SEED || 1);
// mulberry32: exact in doubles, so the sample doesn't fall into short cycles.
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];

const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'pirate']);
const TYPES = Object.keys(engine.unitRules).filter((t) => !SKIP.has(t));
const SIZE = 12;

let nextId = 0;
const unit = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const base = engine.createUnitFromRules({ turn: 1, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...base, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, torpedoLoaded: true, tomahawkCharges: 1, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3219));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
await page.waitForTimeout(500);
const base = await page.evaluate(() => window.__nw.run(`(() => {
  const s = cloneGameState(currentGameState);
  s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.units = []; s.log = []; s.islands = []; s.shipyards = []; s.flags = [];
  return JSON.parse(JSON.stringify(s));
})()`));

const boards = [];
for (let b = 0; b < BOARDS; b += 1) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (let i = 0; i < 10; i += 1) grid[Math.floor(rand() * SIZE)][Math.floor(rand() * SIZE)] = 1;
  const isLand = (r, c) => grid[r][c] === 1;
  const units = [];
  const place = (type, owner, extra = {}) => {
    const allowed = engine.unitRules[type].terrainAllowed;
    for (let tries = 0; tries < 40; tries += 1) {
      const r = 1 + Math.floor(rand() * 10); const c = 1 + Math.floor(rand() * 10);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      if (type === 'iceberg' && units.some((u) => u.row === r && u.col === c)) continue;
      if (units.some((u) => u.row === r && u.col === c && u.type === 'iceberg')) continue;
      const enemyHere = units.some((u) => u.row === r && u.col === c && u.owner !== owner && !u.isAircraft);
      if (enemyHere && !engine.unitRules[type].isAircraft) continue;
      const created = unit(type, owner, r, c, extra);
      if (type === 'submarine' && rand() < 0.5) created.submerged = true;
      if (rand() < 0.25) created.radarOn = false;
      units.push(created);
      return created;
    }
    return null;
  };
  const players = rand() < 0.5 ? [1, 2] : [1, 2, 3];
  for (const owner of players) {
    place('carrier', owner);
    for (let i = 0; i < 5 + Math.floor(rand() * 4); i += 1) place(pick(TYPES), owner);
  }
  // Extra spotters and stealthy ships, so the fog rules that need them come up often.
  for (let i = 0; i < 3; i += 1) place(pick(['drone', 'cruiser', 'submarine', 'stealth_bomber', 'seal', 'destroyer']), pick(players));
  for (let i = 0; i < 3 + Math.floor(rand() * 4); i += 1) place('iceberg', 'neutral');
  const state = {
    ...base,
    weatherMode: rand() < 0.7 ? 'foggy' : 'stormy',
    grid,
    units,
    players: Object.fromEntries(players.map((p) => [p, { ...(base.players[1] || {}), bank: 0 }])),
  };
  if (players.length === 3 && rand() < 0.4) state.teams = { 1: 'A', 2: 'B', 3: 'A' };
  // Movers: up to four of player 1's units that can still move.
  const movers = units.filter((u) => u.owner === 1 && u.type !== 'iceberg').slice(0, 4).map((u) => u.id);
  boards.push({ state, movers, players, driftSeed: Math.floor(rand() * 1e9) });
}

const seeded = (start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const key = (list) => list.map(([r, c]) => `${r},${c}`).sort().join(' ');

const failures = [];
const tally = { hidden: 0, seen: 0, shots: 0, maskedMoves: 0, drifts: 0 };
const BATCH = 25;
for (let i = 0; i < boards.length; i += BATCH) {
  const batch = boards.slice(i, i + BATCH);
  const code = `(() => {
    const list = ${JSON.stringify(batch)};
    const seeded = ${seeded.toString()};
    return list.map(({ state, movers, players, driftSeed }) => {
      const sight = {};
      players.forEach((p) => state.units.forEach((u) => { sight[p + ':' + u.id] = isUnitVisibleToOwner(state, p, u); }));
      const shots = {};
      state.units.filter((a) => a.owner === 1).forEach((a) => state.units.forEach((t) => {
        if (t.owner === 1 || t.type === 'iceberg') return;
        if (Math.abs(a.row - t.row) + Math.abs(a.col - t.col) > 6) return;
        shots[a.id + '>' + t.id] = {
          target: canTargetUnit(a, t, state),
          can: canAttackTarget(a, t, state),
          torpedo: isValidTorpedoTarget(a, t, state),
          tomahawk: isValidTomahawkTarget(a, t, state),
          fireBack: canUnitCounterattackAgainst(t, a, state),
        };
      }));
      const moves = movers.map((id) => {
        const mover = state.units.find((u) => u.id === id);
        return getValidMovesForUnit(mover, state).map(([r, c]) => {
          const to = getResolvedMoveDestination(mover, state, r, c);
          return [r, c, to.row, to.col];
        });
      });
      const realRandom = Math.random;
      Math.random = seeded(driftSeed);
      let drifted;
      try { drifted = resolveArcticIcebergDrift(state).units.filter((u) => u.type === 'iceberg').map((u) => u.id + '@' + u.row + ',' + u.col); }
      finally { Math.random = realRandom; }
      return { sight, shots, moves, drifted };
    });
  })()`;
  const clientAnswers = await page.evaluate((source) => window.__nw.run(source), code);
  batch.forEach((board, index) => {
    const cl = clientAnswers[index];
    const state = JSON.parse(JSON.stringify(board.state));
    const byId = (id) => state.units.find((u) => u.id === id);
    for (const [k, seen] of Object.entries(cl.sight)) {
      const [p, id] = k.split(':');
      const s = engine.isUnitVisibleToOwner(state, Number(p), byId(id));
      if (seen) tally.seen += 1; else tally.hidden += 1;
      if (s !== seen) failures.push(`board ${i + index}: player ${p} sees ${byId(id).type} ${id}: server ${s} vs client ${seen}`);
    }
    for (const [k, c] of Object.entries(cl.shots)) {
      const [aid, tid] = k.split('>');
      const a = byId(aid); const t = byId(tid);
      const s = {
        target: engine.canTargetUnit(a, t, state),
        can: engine.canAttackTarget(a, t, state),
        torpedo: engine.isValidTorpedoTarget(a, t, state),
        tomahawk: engine.isValidTomahawkTarget(a, t, state),
        fireBack: engine.canUnitCounterattackAgainst(t, a, state),
      };
      tally.shots += 1;
      for (const f of Object.keys(s)) {
        if (s[f] !== c[f]) failures.push(`board ${i + index}: ${a.type} ${aid} -> ${t.type} ${tid} (${state.weatherMode}): ${f} server ${s[f]} vs client ${c[f]}`);
      }
    }
    board.movers.forEach((id, m) => {
      const mover = byId(id);
      const serverMoves = new Set(engine.getValidMoves(mover, state).map(([r, c]) => `${r},${c}`));
      const clientPlain = new Set();
      cl.moves[m].forEach(([r, c, tr, tc]) => {
        if (r !== tr || c !== tc) {
          tally.maskedMoves += 1;
          // The client stops the mover short; online, that stop must be a legal move (or staying put).
          const stay = tr === mover.row && tc === mover.col;
          if (!stay && !serverMoves.has(`${tr},${tc}`)) failures.push(`board ${i + index}: ${mover.type} ${id} sent to ${r},${c} stops at ${tr},${tc}, which the server refuses`);
        } else {
          clientPlain.add(`${r},${c}`);
          if (!serverMoves.has(`${r},${c}`)) failures.push(`board ${i + index}: ${mover.type} ${id} may move to ${r},${c} offline, not online`);
        }
      });
      serverMoves.forEach((sq) => {
        if (!clientPlain.has(sq) && !cl.moves[m].some(([r, c]) => `${r},${c}` === sq)) failures.push(`board ${i + index}: ${mover.type} ${id} may move to ${sq} online, not offline`);
      });
    });
    const realRandom = Math.random;
    Math.random = seeded(board.driftSeed);
    let drifted;
    try { drifted = engine.resolveArcticIcebergDrift ? engine.resolveArcticIcebergDrift(state) : engine.applyResourcePhase(state, 1); }
    finally { Math.random = realRandom; }
    if (engine.resolveArcticIcebergDrift) {
      const s = drifted.units.filter((u) => u.type === 'iceberg').map((u) => `${u.id}@${u.row},${u.col}`);
      tally.drifts += s.length;
      if (s.join(' ') !== cl.drifted.join(' ')) failures.push(`board ${i + index}: icebergs drift to ${s.join(' ')} online vs ${cl.drifted.join(' ')} offline`);
    }
  });
}

await browser.close();
server.close();
if (process.env.DUMP) { const fs = await import('node:fs'); fs.writeFileSync(process.env.DUMP, JSON.stringify(boards)); }
if (failures.length) {
  console.log(failures.slice(0, 60).join('\n'));
  console.log(`Fog parity check FAILED (${failures.length} differences on ${boards.length} boards).`);
  process.exit(1);
}
console.log(`Fog parity check passed. (${boards.length} boards; ${tally.seen} units seen, ${tally.hidden} hidden; ${tally.shots} shots; ${tally.maskedMoves} moves stopped short by a hidden enemy; ${tally.drifts} iceberg drifts)`);
