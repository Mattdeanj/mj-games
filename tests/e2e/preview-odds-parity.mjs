// Rules audit: the attack card's odds against what the engines really roll.
// Random boards (seeded): one to four of your units in reach of an enemy, with escort destroyers on its
// square, flares, veterans, damaged units, a frigate beside the target, aircraft, submarines, and the
// card's weapon modes (guns, torpedo, Tomahawk, special weapons). For each board the card's forecast
// (getVolleyPlan: sink chance, expected damage, HP you expect to lose to it, chance
// of losing a unit) is compared with RUNS volleys fired the way the card fires them (fireVolley: one
// unit at a time, the target firing back after each, stopping once it sinks), through the client
// engine (offline) and the server engine (online).
// Run: node tests/e2e/preview-odds-parity.mjs   ("Preview odds parity check passed.")
//   BOARDS=120 RUNS=1500 SEED=1
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 120);
const RUNS = Number(process.env.RUNS || 1500);
const SEED = Number(process.env.SEED || 1);

const { server, url } = await startTestServer(Number(process.env.PORT || 3216));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'host' } }, {}));
await page.waitForTimeout(400);

// Builds the boards in the page, reads the card's plan for each, and fires RUNS volleys through the client engine.
const boards = await page.evaluate(([count, runs, seed]) => window.__nw.run(`(() => {
  let s0 = ${seed} >>> 0;
  const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const base = cloneGameState(currentGameState);
  const rows = base.grid.length; const cols = base.grid[0].length;
  const tr = Math.floor(rows / 2); const tc = Math.floor(cols / 2);
  const rules = currentUnitRules;
  const water = (type) => (rules[type]?.terrainAllowed || []).includes('water');
  const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'sailboat', 'pirate', 'drone']);
  const types = Object.keys(rules).filter((t) => !SKIP.has(t) && water(t) && !rules[t].isStructure);
  const out = [];
  let tries = 0;
  while (out.length < ${count} && tries < ${count} * 60) {
    tries += 1;
    const s = cloneGameState(base);
    s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = []; s.turn = 3;
    for (let r = tr - 5; r <= tr + 5; r += 1) for (let c = tc - 5; c <= tc + 5; c += 1) if (s.grid[r] && s.grid[r][c] !== undefined) s.grid[r][c] = 0;
    s.units = s.units.filter((u) => getUnitRule(u)?.isStructure && getDistance(u.row, u.col, tr, tc) > 6);
    const make = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    // Each side keeps a carrier far off, so no shot ends the game.
    make(1, 'carrier', 0, 0); make(2, 'carrier', rows - 1, cols - 1);
    const target = make(2, pick(types), tr, tc);
    if (rnd() < 0.4 && target.maxHp > 1) target.hp = 1 + Math.floor(rnd() * (target.maxHp - 1));
    if (target.isAircraft && rnd() < 0.5) target.flareLoaded = true;
    if (target.type === 'submarine' && rnd() < 0.3) target.submerged = true;
    const escorts = !target.isAircraft && rnd() < 0.45 ? 1 + Math.floor(rnd() * 2) : 0;
    for (let i = 0; i < escorts; i += 1) { const e = make(2, 'destroyer', tr, tc); if (rnd() < 0.5) e.hp = 1; }
    if (rnd() < 0.2) make(2, 'frigate', tr + 1, tc);
    if (rnd() < 0.25) make(1, 'drone', tr - 1, tc);
    const shooters = 1 + Math.floor(rnd() * 4);
    for (let i = 0; i < shooters; i += 1) {
      const type = pick(types);
      const d = 1 + Math.floor(rnd() * 4);
      const dr = Math.floor(rnd() * (d + 1)) * (rnd() < 0.5 ? -1 : 1);
      const dc = (d - Math.abs(dr)) * (rnd() < 0.5 ? -1 : 1);
      const u = make(1, type, tr + dr, tc + dc);
      if (rnd() < 0.3 && u.maxHp > 1) u.hp = 1;
      if (rnd() < 0.25) u.kills = 3;
      if (u.isAircraft && rnd() < 0.5) u.flareLoaded = true;
    }
    const mine = s.units.filter((u) => u.owner === 1 && u.type !== 'drone' && getDistance(u.row, u.col, tr, tc) <= 6);
    currentGameState = s;
    // The card opens on a unit you picked that can hit the target, or with nothing picked.
    const firstShooter = mine.find((u) => canUnitJoinVolley(u, target, s) ||
      getCardWeaponOptions(s, target).some((o) => canUnitFireSalvoWeapon(u, target, s, o.key)));
    selectedUnitId = firstShooter && rnd() < 0.7 ? firstShooter.id : null; selectedConvoyUnitIds = null;
    syncVolleyTarget(target); volleyWeaponMode = null; volleyExcludedIds = new Set();
    const modes = getCardWeaponOptions(s, target).map((o) => o.key);
    const mode = modes.length && rnd() < 0.5 ? pick(modes) : null;
    volleyWeaponMode = mode;
    let plan = getVolleyPlan(s, target);
    if (!plan.groups.length || !plan.outcome) continue;
    const weapon = plan.weapon;
    const groups = weapon ? plan.groups : plan.groups.flatMap((g) => g.map((u) => [u]));
    const order = groups.map((g) => g.map((u) => u.id));
    const myIds = new Set(mine.map((u) => u.id));
    const hpOf = (st) => st.units.filter((u) => myIds.has(u.id)).reduce((sum, u) => sum + u.hp, 0);
    const startHp = hpOf(s);
    // Client engine, fired as fireVolley does.
    const sim = { kills: 0, dmg: 0, dmg2: 0, hitBack: 0, lostHp: 0, lostHp2: 0, lost: 0 };
    let refused = 0;
    if (weapon !== 'fire_torpedo' && weapon !== 'fire_tomahawk') {
      for (let run = 0; run < ${runs}; run += 1) {
        let st = cloneGameState(s);
        for (const ids of order) {
          const live = st.units.find((u) => u.id === target.id);
          if (!live || live.hp <= 0) break;
          const ready = ids.filter((id) => { const u = st.units.find((x) => x.id === id); return u && (weapon ? canUnitFireSalvoWeapon(u, live, st, weapon) : canUnitJoinVolley(u, live, st)); });
          if (!ready.length) continue;
          if (isSpecialMode(weapon)) {
            const next = cloneGameState(st);
            const error = NavalExtras.fireSpecial(next, ready[0], target.id, getSpecialWeaponContext(next));
            if (error) { refused += 1; continue; }
            st = next;
          } else {
            const next = resolveAttackOnState(st, { attackerIds: ready, targetId: target.id }, { activePlayer: 1, showToastOnError: false });
            if (!next) { refused += 1; continue; }
            st = next;
          }
        }
        const live = st.units.find((u) => u.id === target.id);
        const left = live ? Math.max(0, live.hp) : 0;
        if (!left) sim.kills += 1;
        const dealt = target.hp - left;
        sim.dmg += dealt; sim.dmg2 += dealt * dealt;
        const lostHp = startHp - hpOf(st);
        if (lostHp > 0) sim.hitBack += 1;
        sim.lostHp += lostHp; sim.lostHp2 += lostHp * lostHp;
        if (mine.some((u) => !st.units.some((x) => x.id === u.id))) sim.lost += 1;
      }
    }
    const o = plan.outcome;
    out.push({
      label: (weapon || 'guns') + ': ' + order.map((ids) => ids.map((id) => s.units.find((u) => u.id === id).type).join('+')).join(', ') + ' -> ' + target.type + ' ' + target.hp + '/' + target.maxHp + (escorts ? ' +' + escorts + ' escort' : '') + (target.flareLoaded ? ' flares' : '') + (target.submerged ? ' submerged' : ''),
      weapon, order, targetId: target.id, targetHp: target.hp, myIds: [...myIds],
      predicted: { kill: o.killChance, expected: o.expected, hitBack: o.counterChance, lostHp: o.counterDamage, lost: o.lossChance },
      client: weapon === 'fire_torpedo' || weapon === 'fire_tomahawk' ? null : sim, refused,
      state: JSON.parse(JSON.stringify(s)),
    });
  }
  return out;
})()`), [BOARDS, RUNS, SEED]);

if (process.env.DUMP) (await import('node:fs')).writeFileSync(process.env.DUMP, JSON.stringify(boards));
// Same volleys through the server engine.
const serverSim = (board) => {
  const sim = { kills: 0, dmg: 0, dmg2: 0, hitBack: 0, lostHp: 0, lostHp2: 0, lost: 0 };
  let refused = 0;
  const myIds = new Set(board.myIds);
  const hpOf = (st) => st.units.filter((u) => myIds.has(u.id)).reduce((sum, u) => sum + u.hp, 0);
  const startHp = hpOf(board.state);
  const special = board.weapon?.startsWith('special:');
  for (let run = 0; run < RUNS; run += 1) {
    let st = JSON.parse(JSON.stringify(board.state));
    for (const ids of board.order) {
      const live = st.units.find((u) => u.id === board.targetId);
      if (!live || live.hp <= 0) break;
      const ready = ids.filter((id) => st.units.some((u) => u.id === id));
      if (!board.weapon) {
        const able = ready.filter((id) => { const u = st.units.find((x) => x.id === id);
          return engine.canAttackTarget(u, live, st) && engine.getAttackDice(u, live, st) > 0 &&
            Math.abs(u.row - live.row) + Math.abs(u.col - live.col) <= engine.getAttackRange(u, live, st); });
        if (able.length !== ready.length) { refused += 1; if (!able.length) continue; }
        ready.splice(0, ready.length, ...able);
      }
      if (!ready.length) continue;
      let next;
      if (special) {
        const result = engine.fireSpecialWeapon(st, 1, ready[0], board.targetId);
        if (result.error) { refused += 1; continue; }
        next = result.state;
      } else if (board.weapon === 'fire_torpedo') next = engine.fireTorpedo(ready[0], board.targetId, st);
      else if (board.weapon === 'fire_tomahawk') next = engine.fireTomahawk(ready[0], board.targetId, st);
      else next = engine.resolveAttack(ready, board.targetId, st);
      if (!next || next === st) { refused += 1; continue; }
      st = next;
    }
    const live = st.units.find((u) => u.id === board.targetId);
    const left = live ? Math.max(0, live.hp) : 0;
    if (!left) sim.kills += 1;
    const dealt = board.targetHp - left;
    sim.dmg += dealt; sim.dmg2 += dealt * dealt;
    const lostHp = startHp - hpOf(st);
    if (lostHp > 0) sim.hitBack += 1;
    sim.lostHp += lostHp; sim.lostHp2 += lostHp * lostHp;
    if (board.myIds.some((id) => !st.units.some((u) => u.id === id))) sim.lost += 1;
  }
  return { sim, refused };
};

// A forecast is off when it sits more than 4.5 standard errors (plus a hair) from the simulated rate.
const offRate = (p, hits) => {
  const q = hits / RUNS;
  const se = Math.sqrt(Math.max(p * (1 - p), q * (1 - q), 1 / RUNS) / RUNS);
  return Math.abs(p - q) > 4.5 * se + 0.005 ? q : null;
};
const offMean = (p, sum, sum2) => {
  const mean = sum / RUNS;
  const sd = Math.sqrt(Math.max(sum2 / RUNS - mean * mean, 0.25));
  return Math.abs(p - mean) > 4.5 * sd / Math.sqrt(RUNS) + 0.01 ? mean : null;
};
const failures = [];
const tally = { boards: boards.length, weapons: {}, refused: 0 };
const fmt = (v) => (typeof v === 'number' ? v.toFixed(3) : v);
for (const board of boards) {
  const key = board.weapon || 'guns';
  tally.weapons[key] = (tally.weapons[key] || 0) + 1;
  const server = serverSim(board);
  const engines = [['server', server.sim]];
  if (board.client) engines.push(['client', board.client]);
  tally.refused += server.refused + board.refused;
  if (server.refused || board.refused) failures.push(`${board.label}: a shot the card offers was refused (server ${server.refused}, client ${board.refused})`);
  if (process.env.VERBOSE) {
    const r = (x) => x ? `k${(x.kills / RUNS).toFixed(2)} d${(x.dmg / RUNS).toFixed(2)} hb${(x.hitBack / RUNS).toFixed(2)} lost${(x.lost / RUNS).toFixed(2)}` : '-';
    const p = board.predicted;
    console.log(`${board.label}\n   card k${p.kill.toFixed(2)} d${p.expected.toFixed(2)} hb${p.hitBack.toFixed(2)} lost${p.lost.toFixed(2)} | client ${r(board.client)} | server ${r(server.sim)}`);
  }
  for (const [name, sim] of engines) {
    const p = board.predicted;
    const checks = [
      ['sink', offRate(p.kill, sim.kills), p.kill],
      ['damage', offMean(p.expected, sim.dmg, sim.dmg2), p.expected],
      ['HP lost to return fire', offMean(p.lostHp, sim.lostHp, sim.lostHp2), p.lostHp],
      ['unit lost', offRate(p.lost, sim.lost), p.lost],
    ];
    checks.forEach(([what, seen, said]) => {
      if (seen !== null) failures.push(`${board.label}: ${what} card ${fmt(said)} vs ${name} ${fmt(seen)}`);
    });
  }
}

await browser.close();
server.close();
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
const summary = `${tally.boards} boards x ${RUNS} volleys; ${Object.entries(tally.weapons).map(([k, v]) => `${k} ${v}`).join(', ')}`;
if (failures.length) {
  console.log(failures.slice(0, 80).join('\n'));
  console.log(`Preview odds parity check FAILED (${failures.length} differences; ${summary}).`);
  process.exit(1);
}
console.log(`Preview odds parity check passed. (${summary})`);
