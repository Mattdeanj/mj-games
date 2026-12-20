// Rules audit: ramming, probed next to every target, offline and online.
// A damaged destroyer, amphibious ship or battleship that hasn't attacked may sink itself into an
// enemy ship directly next to it (once per fleet per turn), dealing its remaining hit points; a
// destroyer of the target's own fleet on the target's square throws itself in the way and sinks
// instead (the escort rule). For each probe board (2 fleets and 4 fleets in teams, clear and fog,
// rammers of every type at every hit point, flags for having attacked / acted / rammed this turn,
// targets of every kind next to it, diagonal or 2 away, with or without escorts of their own fleet,
// a teammate's or one riding a transport) this checks:
//   - who may ram whom: the attack card's Ram list (`getRammersFor`) and the computer's legal moves
//     (`getLegalActionPhaseActions`) offer exactly the rams the rule allows, and only on the fleet's turn;
//   - the ram itself: the client (`applyLocalRam`) and the server (`ramShip`) leave the same board,
//     the escort rule holds, the card's preview (`previewRam`) says what happens;
//   - a second ram the same turn is refused by both.
// Run: node tests/e2e/ram-parity.mjs   ("Ram parity check passed.")   BOARDS=600 SEED=2
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 600);
const seeded = (start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rand = seeded(Number(process.env.SEED || 1) * 104729);
const pick = (list) => list[Math.floor(rand() * list.length)];

const RAM_TYPES = new Set(['destroyer', 'amphibious', 'battleship']);
const SHIPS = new Set(['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'submarine', 'amphibious', 'swcc']);
const RAMMER_TYPES = ['destroyer', 'destroyer', 'amphibious', 'battleship', 'battleship', 'cruiser', 'frigate', 'carrier'];
const TARGET_TYPES = ['carrier', 'carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'submarine', 'amphibious', 'swcc', 'plane', 'helicopter', 'mine'];

let nextId = 0;
const make = (type, owner, row, col, extra = {}) => {
  const rule = engine.unitRules[type];
  const made = engine.createUnitFromRules({ turn: 3, activePlayer: 1, units: [], islands: [], shipyards: [], log: [], players: {} }, owner, type, row, col, false);
  nextId += 1;
  return { ...made, id: `u${nextId}`, hp: rule.hp, maxHp: rule.hp, hasActed: false, attackedThisTurn: false, movedThisTurn: false, ...extra };
};

const { server, url } = await startTestServer(Number(process.env.PORT || 3244));
const browser = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);

const bases = [];
for (const setup of [
  { localPlayerCount: 2, localTeamMode: 'ffa', weatherMode: 'clear' },
  { localPlayerCount: 2, localTeamMode: 'ffa', weatherMode: 'fog', fogOfWar: true },
  { localPlayerCount: 4, localTeamMode: 'p13_vs_p24', weatherMode: 'clear' },
  { localPlayerCount: 4, localTeamMode: 'p12_vs_p34', weatherMode: 'fog', fogOfWar: true },
]) {
  const seatModes = Object.fromEntries(Array.from({ length: setup.localPlayerCount }, (_, i) => [i + 1, 'host']));
  await page.evaluate((s) => window.__nw.start({ boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', ...s.setup, seatModes: s.seatModes }, {}), { setup, seatModes });
  await page.waitForTimeout(400);
  const base = await page.evaluate(() => window.__nw.run(`(() => {
    const s = cloneGameState(currentGameState);
    s.phase = 'action'; s.winner = null; s.log = []; s.turn = 3;
    return JSON.parse(JSON.stringify(s));
  })()`));
  if (!base?.units) throw new Error(`no base for ${JSON.stringify(setup)}`);
  const allied = await page.evaluate(() => window.__nw.run(`(() => { const out = {}; [1,2,3,4].forEach((a) => [1,2,3,4].forEach((b) => { out[a + '-' + b] = areOwnersAllied(currentGameState, a, b); })); return out; })()`));
  bases.push({ setup, base, allied });
}

function buildBoard(b) {
  const { setup, base, allied } = bases[b % bases.length];
  const state = JSON.parse(JSON.stringify(base));
  const seats = Array.from({ length: setup.localPlayerCount }, (_, i) => i + 1);
  state.activePlayer = pick(seats);
  const isWater = (r, c) => state.grid?.[r]?.[c] === 0;
  // Keep each fleet's carrier (so nobody wins by accident) far from the probe; clear the rest.
  const carriers = seats.map((p) => base.units.find((u) => u.owner === p && u.type === 'carrier')).filter(Boolean);
  state.units = carriers.map((u) => ({ ...u, hasActed: false, attackedThisTurn: false }));
  const rows = state.grid.length; const cols = state.grid[0].length;
  let row; let col; let tries = 0;
  do {
    row = 2 + Math.floor(rand() * (rows - 4)); col = 2 + Math.floor(rand() * (cols - 4)); tries += 1;
  } while (tries < 200 && (!isWater(row, col) || state.units.some((u) => Math.abs(u.row - row) + Math.abs(u.col - col) <= 3)));
  if (!isWater(row, col)) return null;
  const rammerOwner = rand() < 0.85 ? state.activePlayer : pick(seats);
  const rType = pick(RAMMER_TYPES);
  const rMax = engine.unitRules[rType].hp;
  const rammer = make(rType, rammerOwner, row, col, {
    hp: rand() < 0.15 ? rMax : 1 + Math.floor(rand() * Math.max(1, rMax - 1)),
    attackedThisTurn: rand() < 0.1, hasActed: rand() < 0.1,
  });
  state.units.push(rammer);
  if (rand() < 0.1) state.ramUsedBy = { [rammerOwner]: `${state.turn}:${state.activePlayer}` };
  else if (rand() < 0.1) state.ramUsedBy = { [rammerOwner]: `${state.turn - 1}:${state.activePlayer}` };
  // Targets around it: orthogonal neighbours, a diagonal and one 2 away.
  const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [0, 2]];
  const enemies = seats.filter((p) => !allied[`${rammerOwner}-${p}`]);
  const friends = seats.filter((p) => allied[`${rammerOwner}-${p}`]);
  offsets.forEach(([dr, dc]) => {
    if (rand() < 0.25) return;
    const r = row + dr; const c = col + dc;
    if (!isWater(r, c)) return;
    const owner = rand() < 0.8 && enemies.length ? pick(enemies) : pick(friends);
    const type = pick(TARGET_TYPES);
    const extra = {};
    if (type === 'submarine') extra.submerged = rand() < 0.4;
    if (type !== 'mine') extra.hp = 1 + Math.floor(rand() * engine.unitRules[type].hp);
    const target = make(type, owner, r, c, extra);
    state.units.push(target);
    // Escorts: its own fleet's destroyer, a teammate's, a sunk one, or one riding a ship.
    const roll = rand();
    if (roll < 0.35) state.units.push(make('destroyer', owner, r, c, { hp: 1 + Math.floor(rand() * 2) }));
    else if (roll < 0.45) {
      const mates = seats.filter((p) => p !== owner && allied[`${owner}-${p}`]);
      if (mates.length) state.units.push(make('destroyer', pick(mates), r, c));
    } else if (roll < 0.5) state.units.push(make('destroyer', owner, r, c, { hp: 0 }));
    else if (roll < 0.55 && type === 'amphibious') state.units.push(make('destroyer', owner, r, c, { transportedByUnitId: target.id }));
    if (rand() < 0.15) state.units.push(make('destroyer', owner, r, c, { hp: 2 }));
  });
  state.log = [];
  return { state, rammer, allied };
}

// The rule as agreed, written out on its own.
function oracleRamTargets(state, rammer, allied) {
  const key = `${state.turn}:${state.activePlayer}`;
  if (!RAM_TYPES.has(rammer.type) || rammer.hp <= 0 || rammer.hp >= rammer.maxHp) return [];
  if (rammer.attackedThisTurn || rammer.hasActed || state.ramUsedBy?.[rammer.owner] === key) return [];
  return state.units.filter((t) => SHIPS.has(t.type) && t.hp > 0 && !t.dockedOnCarrierId && !t.transportedByUnitId &&
    !(t.type === 'submarine' && t.submerged) && !allied[`${rammer.owner}-${t.owner}`] &&
    Math.abs(t.row - rammer.row) + Math.abs(t.col - rammer.col) === 1).map((t) => t.id).sort();
}

const snapshot = (state) => JSON.stringify(state.units.filter((u) => u.hp > 0).map((u) => [u.id, u.hp, u.owner]).sort());

const failures = [];
const counts = { boards: 0, offered: 0, rams: 0, escorted: 0, sunk: 0, refusedAgain: 0, notOnTurn: 0 };
for (let b = 0; b < BOARDS; b += 1) {
  const built = buildBoard(b);
  if (!built) continue;
  const { state, rammer, allied } = built;
  counts.boards += 1;
  const expected = rammer.owner === state.activePlayer ? oracleRamTargets(state, rammer, allied) : [];
  if (rammer.owner !== state.activePlayer && oracleRamTargets(state, rammer, allied).length) counts.notOnTurn += 1;
  const client = await page.evaluate(({ state, rammerId }) => window.__nw.run(`(() => {
    const state = ${JSON.stringify(state)};
    const rammerId = ${JSON.stringify(rammerId)};
    // Pass & play: the device belongs to the fleet whose turn it is.
    localPlayerNumber = state.activePlayer;
    const card = state.units.filter((t) => getRammersFor(state, t).some((u) => u.id === rammerId)).map((t) => t.id).sort();
    const cpu = getLegalActionPhaseActions(state, state.activePlayer).filter((a) => a.type === 'ram' && a.unitId === rammerId).map((a) => a.targetId).sort();
    const isEnemy = (a, b) => !areOwnersAllied(state, a, b);
    const rammer = state.units.find((u) => u.id === rammerId);
    const previews = Object.fromEntries(NavalExtras.getRamTargets(rammer, state, isEnemy).map((t) => {
      const p = NavalExtras.previewRam(rammer, t, state);
      return [t.id, { damage: p.damage, escort: p.escort ? p.escort.id : null, sinksTarget: p.sinksTarget }];
    }));
    // Each offered ram, applied the way a tap (or the computer) applies it.
    const results = {};
    const keep = applyLocalResolvedState;
    try {
      card.concat(cpu).filter((id, i, all) => all.indexOf(id) === i).forEach((targetId) => {
        currentGameState = JSON.parse(JSON.stringify(state));
        let captured = null;
        applyLocalResolvedState = (next) => { captured = next; };
        applyLocalRam(rammerId, targetId);
        let again = null;
        if (captured) {
          // A second ram this turn, by another damaged ram ship of the same fleet next to anything, is refused.
          const second = JSON.parse(JSON.stringify(captured));
          const other = second.units.find((u) => u.owner === rammer.owner && u.id !== rammerId && ['destroyer','amphibious','battleship'].includes(u.type) && u.hp > 0);
          again = NavalExtras.getRamTargets(other || { type: 'destroyer', owner: rammer.owner, hp: 1, maxHp: 2, row: rammer.row, col: rammer.col }, second, isEnemy).length;
        }
        results[targetId] = captured ? { units: captured.units.map((u) => ({ id: u.id, hp: u.hp, owner: u.owner })), winner: captured.winner || null, again } : null;
      });
    } finally { applyLocalResolvedState = keep; }
    return { card, cpu, previews, results };
  })()`), { state, rammerId: rammer.id });

  const label = `board ${b} (${rammer.type} hp ${rammer.hp}/${rammer.maxHp}, fleet ${rammer.owner}, turn of ${state.activePlayer})`;
  if (JSON.stringify(client.card) !== JSON.stringify(expected)) failures.push(`${label}: Ram card offers ${client.card} vs rule ${expected}`);
  if (JSON.stringify(client.cpu) !== JSON.stringify(expected)) failures.push(`${label}: computer may ram ${client.cpu} vs rule ${expected}`);
  // Server: every target on the board, offered or not.
  for (const target of state.units.filter((u) => u.id !== rammer.id)) {
    const before = JSON.parse(JSON.stringify(state));
    const res = engine.ramShip(rammer.id, target.id, before);
    const allowed = !res.error;
    const shouldBe = expected.includes(target.id);
    if (rammer.owner === state.activePlayer && allowed !== shouldBe) failures.push(`${label} -> ${target.type} ${target.id}: server ${allowed ? 'allowed' : 'refused'}, rule says ${shouldBe ? 'allowed' : 'refused'}`);
    if (!shouldBe || !allowed) continue;
    counts.rams += 1;
    const c = client.results[target.id];
    if (!c) { failures.push(`${label} -> ${target.id}: client refused a ram the rule allows`); continue; }
    const clientState = { units: c.units };
    if (snapshot(clientState) !== snapshot(res.state)) failures.push(`${label} -> ${target.type}: client ${snapshot(clientState)} vs server ${snapshot(res.state)}`);
    if ((c.winner || null) !== (res.state.winner || null)) failures.push(`${label} -> ${target.type}: winner client ${c.winner} vs server ${res.state.winner}`);
    // The escort rule.
    const escort = target.type === 'destroyer' ? null : state.units.find((u) => u.id !== target.id && u.owner === target.owner &&
      u.type === 'destroyer' && u.hp > 0 && u.row === target.row && u.col === target.col && !u.transportedByUnitId);
    const after = (id) => Math.max(0, res.state.units.find((u) => u.id === id)?.hp ?? 0);
    if (escort) {
      counts.escorted += 1;
      if (after(target.id) !== target.hp) failures.push(`${label} -> ${target.type}: took damage while escort ${escort.id} was afloat`);
      if (after(escort.id) !== 0) failures.push(`${label} -> ${target.type}: the escort survived the ram`);
    } else if (after(target.id) !== Math.max(0, target.hp - rammer.hp)) {
      failures.push(`${label} -> ${target.type}: took ${target.hp - after(target.id)}, expected ${rammer.hp}`);
    }
    if (after(target.id) === 0) counts.sunk += 1;
    if (after(rammer.id) !== 0) failures.push(`${label} -> ${target.type}: rammer survived`);
    // Other units untouched.
    state.units.filter((u) => u.hp > 0 && ![rammer.id, target.id, escort?.id].includes(u.id)).forEach((u) => {
      if (after(u.id) !== u.hp) failures.push(`${label} -> ${target.type}: bystander ${u.type} ${u.id} changed`);
    });
    // The preview.
    const p = client.previews[target.id];
    if (!p) failures.push(`${label} -> ${target.type}: no preview`);
    else {
      if ((p.escort || null) !== (escort?.id || null)) failures.push(`${label} -> ${target.type}: preview escort ${p.escort} vs ${escort?.id}`);
      if (p.damage !== rammer.hp) failures.push(`${label} -> ${target.type}: preview damage ${p.damage}`);
      if (p.sinksTarget !== (after(target.id) === 0)) failures.push(`${label} -> ${target.type}: preview sinks ${p.sinksTarget} vs ${after(target.id) === 0}`);
    }
    // Once per fleet per turn.
    if (c.again) failures.push(`${label} -> ${target.type}: a second ram offered the same turn`);
    else counts.refusedAgain += 1;
    const secondServer = res.state.units.find((u) => u.owner === rammer.owner && u.id !== rammer.id && RAM_TYPES.has(u.type) && u.hp > 0);
    if (secondServer) {
      const t2 = res.state.units.find((u) => !allied[`${rammer.owner}-${u.owner}`] && SHIPS.has(u.type) && u.hp > 0);
      if (t2 && !engine.ramShip(secondServer.id, t2.id, JSON.parse(JSON.stringify(res.state))).error) failures.push(`${label}: server allowed a second ram the same turn`);
    }
  }
  if (expected.length) counts.offered += 1;
}

await browser.close();
server.close();
if (pageErrors.length) failures.push(...pageErrors.slice(0, 5).map((m) => `page error: ${m}`));
console.log(JSON.stringify(counts));
if (failures.length) {
  console.log(failures.slice(0, 40).join('\n'));
  console.log(`Ram parity check FAILED (${failures.length}).`);
  process.exit(1);
}
console.log('Ram parity check passed.');
