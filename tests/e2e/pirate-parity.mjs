// Rules audit: the pirates' own turn (Pirate Killer). The client engine (offline / vs computer)
// and the server engine (online) must agree, dice for dice, on the whole pirate phase that runs at
// the start of each fleet's turn: where a new pirate spawns (and the cap of six), which ship each
// pirate chases and where it moves, mines it sails into, whom it fires on (escorts first), return
// fire, and who wins. Several turns are chained, so damage and kills carry over. Then every
// player ship next to a pirate fires on it with sure hits, and the Pirate Points must agree.
// Run: node tests/e2e/pirate-parity.mjs   ("Pirate parity check passed.")
// BOARDS=300 SEED=7 to change the sample.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 200);
const TURNS = Number(process.env.TURNS || 4);
let seed = Number(process.env.SEED || 1);
const seeded = (start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rand = seeded(seed * 7919);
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

const { server, url } = await startTestServer(Number(process.env.PORT || 3221));
const browser = await launchBrowser();
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('page error:', error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host', 3: 'host' } }, {}));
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
      const r = Math.floor(rand() * SIZE); const c = Math.floor(rand() * SIZE);
      if (!allowed.includes(isLand(r, c) ? 'island' : 'water')) continue;
      const here = units.filter((u) => u.row === r && u.col === c);
      if (here.some((u) => u.owner !== owner && !u.isAircraft) && !engine.unitRules[type].isAircraft) continue;
      if (type === 'pirate' || type === 'mine') { if (here.length) continue; }
      if (here.some((u) => u.type === 'pirate' || u.type === 'mine')) continue;
      const created = unit(type, owner, r, c, extra);
      if (type === 'submarine' && rand() < 0.4) created.submerged = true;
      if (rand() < 0.3) created.hp = Math.max(1, created.hp - 1 - Math.floor(rand() * 2));
      units.push(created);
      return created;
    }
    return null;
  };
  const players = rand() < 0.5 ? [1, 2] : [1, 2, 3];
  for (const owner of players) {
    const cv = place('carrier', owner);
    if (cv && rand() < 0.5) units.push(unit('destroyer', owner, cv.row, cv.col));
    for (let i = 0; i < 2 + Math.floor(rand() * 5); i += 1) place(pick(TYPES), owner);
  }
  for (let i = 0; i < Math.floor(rand() * 7); i += 1) place('pirate', 'pirate');
  for (let i = 0; i < Math.floor(rand() * 4); i += 1) place('mine', pick(players));
  const piratePoints = { 1: 0, 2: 0, 3: 0, 4: 0 };
  players.forEach((p) => { piratePoints[p] = rand() < 0.2 ? 9 : Math.floor(rand() * 6); });
  const state = {
    ...base,
    objectiveMode: 'pirate_killer',
    grid,
    units,
    piratePoints,
    players: Object.fromEntries(players.map((p) => [p, { ...(base.players[1] || {}), bank: 0 }])),
  };
  if (players.length === 3 && rand() < 0.3) state.teams = { 1: 'A', 2: 'B', 3: 'A' };
  boards.push({ state, players, diceSeed: Math.floor(rand() * 1e9) });
}

// Everything the rules decide: who is where with how much hp, points and the winner.
const snapshot = (s, seats) => ({
  units: s.units.map((u) => `${u.type}:${u.owner}@${u.row},${u.col} hp${Math.max(0, u.hp)}`).sort().join(' | '),
  points: seats.map((p) => `${p}:${(s.piratePoints || {})[p] ?? 0}`).join(' '),
  winner: s.winner ?? null,
});

// Agreed rules, checked on every pirate turn (online; the parity check covers offline):
// pirates stay on open water and never share a square with a fleet's ship; a carrier with a
// destroyer escort on its square takes no pirate damage while that escort is still afloat.
const ruleBreaks = [];
let escortSoaks = 0;
const ruleChecks = (board, turn, before, after) => {
  const label = `board ${boards.indexOf(board)} turn ${turn}`;
  escortSoaks += after.log.slice(before.log.length).filter((line) => line.startsWith('Escort rule:')).length;
  after.units.filter((u) => u.type === 'pirate').forEach((p) => {
    if (after.grid[p.row][p.col] !== 0) ruleBreaks.push(`${label}: pirate ${p.id} on land at ${p.row},${p.col}`);
    const shared = after.units.find((u) => u !== p && u.owner !== p.owner && u.row === p.row && u.col === p.col && !u.isAircraft && !u.dockedOnCarrierId && !u.transportedByUnitId && u.type !== 'mine');
    if (shared) ruleBreaks.push(`${label}: pirate ${p.id} shares ${p.row},${p.col} with ${shared.type} ${shared.id}`);
  });
  before.units.filter((u) => u.type === 'carrier').forEach((cv) => {
    const escorts = before.units.filter((u) => u.type === 'destroyer' && u.owner === cv.owner && u.row === cv.row && u.col === cv.col && u.hp > 0);
    const now = after.units.find((u) => u.id === cv.id);
    const hurt = !now || now.hp < cv.hp;
    if (hurt && escorts.some((e) => after.units.some((u) => u.id === e.id && u.hp > 0 && u.row === cv.row && u.col === cv.col))) {
      ruleBreaks.push(`${label}: carrier ${cv.id} took pirate damage while escort ${escorts.map((e) => e.id).join(',')} is afloat on its square`);
    }
  });
};

const runServer = (board) => {
  let state = JSON.parse(JSON.stringify(board.state));
  const snaps = [];
  const realRandom = Math.random;
  Math.random = seeded(board.diceSeed);
  try {
    for (let t = 0; t < TURNS && !state.winner; t += 1) {
      const player = board.players[t % board.players.length];
      const before = state;
      state = engine.applyResourcePhase(state, player);
      snaps.push(snapshot(state, board.players));
      ruleChecks(board, t, before, state);
    }
    // Sure hits on pirates from every player ship next to one.
    Math.random = () => 0.99;
    for (const pirate of state.units.filter((u) => u.type === 'pirate')) {
      if (state.winner) break;
      const live = state.units.find((u) => u.id === pirate.id);
      if (!live) continue;
      const shooter = state.units.find((u) => typeof u.owner === 'number' && u.type !== 'mine' && !u.dockedOnCarrierId && !u.transportedByUnitId
        && Math.abs(u.row - live.row) + Math.abs(u.col - live.col) === 1 && engine.canUnitInitiateManualAttack(u) && engine.canAttackTarget(u, live, state));
      if (!shooter) continue;
      state = engine.resolveAttack([shooter.id], live.id, state);
      snaps.push({ ...snapshot(state, board.players), shot: `${shooter.type} ${shooter.id}` });
    }
  } finally { Math.random = realRandom; }
  return snaps;
};

const failures = [];
const tally = { turns: 0, shots: 0, spawned: 0, winners: 0 };
const BATCH = 20;
for (let i = 0; i < boards.length; i += BATCH) {
  const batch = boards.slice(i, i + BATCH);
  const code = `(() => {
    const list = ${JSON.stringify(batch)};
    const seeded = ${seeded.toString()};
    const snapshot = ${snapshot.toString()};
    const TURNS = ${TURNS};
    return list.map((board) => {
      let state = JSON.parse(JSON.stringify(board.state));
      const snaps = [];
      const realRandom = Math.random;
      Math.random = seeded(board.diceSeed);
      try {
        for (let t = 0; t < TURNS && !state.winner; t += 1) {
          const player = board.players[t % board.players.length];
          state = applyResourcePhase(state, player);
          snaps.push(snapshot(state, board.players));
        }
        Math.random = () => 0.99;
        for (const pirate of state.units.filter((u) => u.type === 'pirate')) {
          if (state.winner) break;
          const live = state.units.find((u) => u.id === pirate.id);
          if (!live) continue;
          const shooter = state.units.find((u) => typeof u.owner === 'number' && u.type !== 'mine' && !u.dockedOnCarrierId && !u.transportedByUnitId
            && Math.abs(u.row - live.row) + Math.abs(u.col - live.col) === 1 && canUnitInitiateManualAttack(u) && canAttackTarget(u, live, state));
          if (!shooter) continue;
          state = resolveAttackOnState(state, { attackerIds: [shooter.id], targetId: live.id }, { activePlayer: shooter.owner }) || state;
          snaps.push(snapshot(state, board.players));
        }
      } finally { Math.random = realRandom; }
      return snaps;
    });
  })()`;
  const clientAnswers = await page.evaluate((source) => window.__nw.run(source), code);
  batch.forEach((board, index) => {
    const cl = clientAnswers[index];
    const sv = runServer(board);
    tally.turns += Math.min(sv.length, TURNS);
    tally.shots += Math.max(0, sv.length - TURNS);
    if (sv.some((s) => s.winner)) tally.winners += 1;
    const n = Math.max(sv.length, cl.length);
    for (let k = 0; k < n; k += 1) {
      const a = sv[k]; const c = cl[k];
      if (!a || !c) { failures.push(`board ${i + index} step ${k}: server ran ${sv.length} steps, client ${cl.length}`); break; }
      const diff = ['units', 'points', 'winner'].filter((f) => JSON.stringify(a[f]) !== JSON.stringify(c[f]));
      if (diff.length) {
        failures.push(`board ${i + index} step ${k} (${k < TURNS ? 'pirate turn' : 'shot at a pirate by ' + a.shot}): ${diff.map((f) => `${f}\n   server ${a[f]}\n   client ${c[f]}`).join('\n  ')}`);
        break;
      }
    }
  });
}

await browser.close();
server.close();
failures.push(...ruleBreaks);
if (failures.length) {
  console.log(failures.slice(0, 20).join('\n'));
  console.log(`Pirate parity check FAILED (${failures.length} of ${boards.length} boards differ).`);
  process.exit(1);
}
console.log(`Pirate parity check passed. (${boards.length} boards, rules held, ${escortSoaks} escort soaks, ${tally.turns} pirate turns, ${tally.shots} shots at pirates, ${tally.winners} games won)`);
