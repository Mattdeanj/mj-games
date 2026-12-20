// Rules audit: battleship fire patterns (vertical, horizontal, convoy) on the attack card, against both engines.
// Random boards (seeded): one battleship of yours in reach of an enemy, escort destroyers and other units on the
// target's square, enemies (and some of your own or a teammate's units) on the squares the pattern splashes,
// damaged units, flares, veterans, a frigate beside the target. For each board the card's forecast with the
// pattern picked (getVolleyPlan: sink chance, expected damage, HP you expect to lose to return fire, chance of
// losing the battleship) is compared with RUNS shots fired as the card fires them (handleUnitClick: one attack with
// that attackMode) through the client engine (offline) and the server engine (online). Both engines must also
// agree on the damage dealt to the other units, and the rules must hold on every shot: an escort destroyer still
// afloat on the target's square takes the hits before the target, no own or allied unit is ever hit, and no
// splash lands outside the pattern's squares.
// Run: node tests/e2e/pattern-odds-parity.mjs   ("Pattern odds parity check passed.")
//   BOARDS=150 RUNS=1500 SEED=1 VERBOSE=1
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 150);
const RUNS = Number(process.env.RUNS || 1500);
const SEED = Number(process.env.SEED || 1);

const { server, url } = await startTestServer(Number(process.env.PORT || 3217));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', weatherMode: 'clear', localPlayerCount: 4, localTeamMode: 'p13_vs_p24',
  seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
await page.waitForTimeout(400);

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
  const MODES = [BATTLESHIP_ATTACK_MODES.vertical, BATTLESHIP_ATTACK_MODES.horizontal, BATTLESHIP_ATTACK_MODES.convoy];
  const out = [];
  let tries = 0;
  while (out.length < ${count} && tries < ${count} * 80) {
    tries += 1;
    const s = cloneGameState(base);
    s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = []; s.turn = 3;
    for (let r = tr - 6; r <= tr + 6; r += 1) for (let c = tc - 6; c <= tc + 6; c += 1) if (s.grid[r] && s.grid[r][c] !== undefined) s.grid[r][c] = 0;
    s.units = s.units.filter((u) => getUnitRule(u)?.isStructure && getDistance(u.row, u.col, tr, tc) > 7);
    const make = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    // Every fleet keeps a carrier far off, so no shot ends the game.
    make(1, 'carrier', 0, 0); make(2, 'carrier', rows - 1, cols - 1); make(3, 'carrier', 0, cols - 1); make(4, 'carrier', rows - 1, 0);
    const foe = () => (rnd() < 0.7 ? 2 : 4);
    const tOwner = foe();
    const target = make(tOwner, pick(types), tr, tc);
    if (rnd() < 0.4 && target.maxHp > 1) target.hp = 1 + Math.floor(rnd() * (target.maxHp - 1));
    if (target.isAircraft && rnd() < 0.5) target.flareLoaded = true;
    if (target.type === 'submarine' && rnd() < 0.2) target.submerged = true;
    const escorts = !target.isAircraft && rnd() < 0.5 ? 1 + Math.floor(rnd() * 2) : 0;
    for (let i = 0; i < escorts; i += 1) { const e = make(tOwner, 'destroyer', tr, tc); if (rnd() < 0.5) e.hp = 1; }
    // More on the target's square: the convoy pattern's other dice.
    const extra = Math.floor(rnd() * 3);
    for (let i = 0; i < extra; i += 1) { const u = make(rnd() < 0.8 ? tOwner : foe(), pick(types), tr, tc); if (rnd() < 0.4 && u.maxHp > 1) u.hp = 1; }
    // The squares a pattern splashes: enemies, sometimes yours or a teammate's.
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
      if (rnd() < 0.55) {
        const n = 1 + Math.floor(rnd() * 2);
        for (let i = 0; i < n; i += 1) {
          const roll = rnd();
          const u = make(roll < 0.7 ? foe() : (roll < 0.85 ? 3 : 1), pick(types), tr + dr, tc + dc);
          if (rnd() < 0.4 && u.maxHp > 1) u.hp = 1;
          if (u.isAircraft && rnd() < 0.4) u.flareLoaded = true;
        }
      }
    });
    if (rnd() < 0.2) make(tOwner, 'frigate', tr + 2, tc);
    const d = 2 + Math.floor(rnd() * 3);
    const dr = Math.floor(rnd() * (d + 1)) * (rnd() < 0.5 ? -1 : 1);
    const dc = (d - Math.abs(dr)) * (rnd() < 0.5 ? -1 : 1);
    if (Math.abs(dr) + Math.abs(dc) < 2) continue;
    const bb = make(1, 'battleship', tr + dr, tc + dc);
    if (rnd() < 0.3) bb.hp = 1 + Math.floor(rnd() * (bb.maxHp - 1));
    if (rnd() < 0.25) bb.kills = 3;
    currentGameState = s;
    const modes = MODES.filter((m) => getBattleshipUnitTargetsForMode(bb, s, m).some((c) => c.id === target.id));
    if (!modes.length) continue;
    const mode = pick(modes);
    selectedUnitId = bb.id; selectedConvoyUnitIds = null;
    syncVolleyTarget(target); volleyWeaponMode = null; volleyExcludedIds = new Set();
    pendingSpecialWeaponAction = { type: mode, actorId: bb.id };
    const plan = getVolleyPlan(s, target);
    pendingSpecialWeaponAction = null;
    if (!plan.groups.length || !plan.outcome) continue;
    const order = plan.groups.map((g) => g.map((u) => u.id));
    const startHp = Object.fromEntries(s.units.map((u) => [u.id, u.hp]));
    const sideOf = (owner) => (owner === 1 || owner === 3 ? 'us' : 'them');
    const splashSquares = mode === BATTLESHIP_ATTACK_MODES.convoy ? [[tr, tc]]
      : mode === BATTLESHIP_ATTACK_MODES.vertical ? [[tr, tc], [tr - 1, tc], [tr + 1, tc]] : [[tr, tc], [tr, tc - 1], [tr, tc + 1]];
    const sim = { kills: 0, dmg: 0, dmg2: 0, hitBack: 0, lostHp: 0, lostHp2: 0, lost: 0, splash: 0, splash2: 0 };
    const breaks = [];
    let refused = 0;
    for (let run = 0; run < ${runs}; run += 1) {
      const st = resolveAttackOnState(s, { attackerIds: [bb.id], targetId: target.id, attackMode: mode }, { activePlayer: 1, showToastOnError: false });
      if (!st) { refused += 1; continue; }
      const hpNow = (id) => Math.max(0, st.units.find((u) => u.id === id)?.hp ?? 0);
      const left = hpNow(target.id);
      if (!left) sim.kills += 1;
      const dealt = target.hp - left; sim.dmg += dealt; sim.dmg2 += dealt * dealt;
      const lostHp = bb.hp - hpNow(bb.id);
      if (lostHp > 0) sim.hitBack += 1;
      sim.lostHp += lostHp; sim.lostHp2 += lostHp * lostHp;
      if (!hpNow(bb.id)) sim.lost += 1;
      let splash = 0;
      s.units.forEach((u) => {
        if (u.id === target.id || u.id === bb.id) return;
        const lost = startHp[u.id] - hpNow(u.id);
        if (lost <= 0) return;
        splash += lost;
        if (breaks.length < 3) {
          if (sideOf(u.owner) === 'us') breaks.push('hit own/allied ' + u.type + ' of fleet ' + u.owner);
          else if (!splashSquares.some(([r, c]) => r === u.row && c === u.col)) breaks.push('hit ' + u.type + ' outside the pattern');
        }
      });
      sim.splash += splash; sim.splash2 += splash * splash;
      if (dealt > 0 && breaks.length < 3) {
        const shield = s.units.find((u) => u.id !== target.id && u.owner === target.owner && u.type === 'destroyer' && u.row === tr && u.col === tc && u.hp > 0 && hpNow(u.id) > 0);
        if (shield && target.type !== 'destroyer') breaks.push('target hit while escort ' + shield.id + ' still afloat');
      }
    }
    const o = plan.outcome;
    out.push({
      label: mode.replace('battleship_', '') + ': battleship ' + bb.hp + '/' + bb.maxHp + ' at ' + d + ' -> ' + target.type + ' ' + target.hp + '/' + target.maxHp + ' (fleet ' + tOwner + ')' + (escorts ? ' +' + escorts + ' escort' : '') + (extra ? ' +' + extra + ' on square' : '') + (target.flareLoaded ? ' flares' : '') + (target.submerged ? ' submerged' : ''),
      mode, order, bbId: bb.id, bbHp: bb.hp, targetId: target.id, targetHp: target.hp, tr, tc, splashSquares,
      predicted: { kill: o.killChance, expected: o.expected, hitBack: o.counterChance, lostHp: o.counterDamage, lost: o.lossChance },
      client: sim, refused, breaks, startHp,
      state: JSON.parse(JSON.stringify(s)),
    });
  }
  return out;
})()`), [BOARDS, RUNS, SEED]);

const serverSim = (board) => {
  const sim = { kills: 0, dmg: 0, dmg2: 0, hitBack: 0, lostHp: 0, lostHp2: 0, lost: 0, splash: 0, splash2: 0 };
  let refused = 0;
  const breaks = [];
  const side = (owner) => (owner === 1 || owner === 3 ? 'us' : 'them');
  const base = board.state;
  const target = base.units.find((u) => u.id === board.targetId);
  for (let run = 0; run < RUNS; run += 1) {
    const st = JSON.parse(JSON.stringify(base));
    const next = engine.resolveAttack([board.bbId], board.targetId, st, board.mode);
    if (!next || next === st) { refused += 1; continue; }
    const hpNow = (id) => Math.max(0, next.units.find((u) => u.id === id)?.hp ?? 0);
    const left = hpNow(board.targetId);
    if (!left) sim.kills += 1;
    const dealt = board.targetHp - left; sim.dmg += dealt; sim.dmg2 += dealt * dealt;
    const lostHp = board.bbHp - hpNow(board.bbId);
    if (lostHp > 0) sim.hitBack += 1;
    sim.lostHp += lostHp; sim.lostHp2 += lostHp * lostHp;
    if (!hpNow(board.bbId)) sim.lost += 1;
    let splash = 0;
    base.units.forEach((u) => {
      if (u.id === board.targetId || u.id === board.bbId) return;
      const lost = board.startHp[u.id] - hpNow(u.id);
      if (lost <= 0) return;
      splash += lost;
      if (breaks.length < 3) {
        if (side(u.owner) === 'us') breaks.push(`hit own/allied ${u.type} of fleet ${u.owner}`);
        else if (!board.splashSquares.some(([r, c]) => r === u.row && c === u.col)) breaks.push(`hit ${u.type} outside the pattern`);
      }
    });
    sim.splash += splash; sim.splash2 += splash * splash;
    if (dealt > 0 && target.type !== 'destroyer' && breaks.length < 3) {
      const shield = base.units.find((u) => u.id !== board.targetId && u.owner === target.owner && u.type === 'destroyer' &&
        u.row === board.tr && u.col === board.tc && u.hp > 0 && hpNow(u.id) > 0);
      if (shield) breaks.push(`target hit while escort ${shield.id} still afloat`);
    }
  }
  return { sim, refused, breaks };
};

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
const tally = { boards: boards.length, modes: {}, escorted: 0 };
const fmt = (v) => (typeof v === 'number' ? v.toFixed(3) : v);
for (const board of boards) {
  tally.modes[board.mode] = (tally.modes[board.mode] || 0) + 1;
  if (board.label.includes('escort')) tally.escorted += 1;
  const server = serverSim(board);
  if (server.refused || board.refused) failures.push(`${board.label}: the pattern shot the card offers was refused (server ${server.refused}, client ${board.refused})`);
  board.breaks.forEach((b) => failures.push(`${board.label}: client rule break: ${b}`));
  server.breaks.forEach((b) => failures.push(`${board.label}: server rule break: ${b}`));
  if (process.env.VERBOSE) {
    const r = (x) => `k${(x.kills / RUNS).toFixed(2)} d${(x.dmg / RUNS).toFixed(2)} hb${(x.hitBack / RUNS).toFixed(2)} lost${(x.lost / RUNS).toFixed(2)} splash${(x.splash / RUNS).toFixed(2)}`;
    const p = board.predicted;
    console.log(`${board.label}\n   card k${p.kill.toFixed(2)} d${p.expected.toFixed(2)} hb${p.hitBack.toFixed(2)} lost${p.lost.toFixed(2)} | client ${r(board.client)} | server ${r(server.sim)}`);
  }
  // The engines against each other, splash included.
  const c = board.client; const s = server.sim;
  const between = (name, a, a2, b, b2) => {
    const ma = a / RUNS; const mb = b / RUNS;
    const va = Math.max(a2 / RUNS - ma * ma, 0.25); const vb = Math.max(b2 / RUNS - mb * mb, 0.25);
    if (Math.abs(ma - mb) > 4.5 * Math.sqrt((va + vb) / RUNS) + 0.01) failures.push(`${board.label}: engines differ on ${name}: client ${fmt(ma)} vs server ${fmt(mb)}`);
  };
  between('damage to the target', c.dmg, c.dmg2, s.dmg, s.dmg2);
  between('damage to other units', c.splash, c.splash2, s.splash, s.splash2);
  between('HP lost to return fire', c.lostHp, c.lostHp2, s.lostHp, s.lostHp2);
  for (const [name, sim] of [['client', c], ['server', s]]) {
    const p = board.predicted;
    [
      ['sink', offRate(p.kill, sim.kills), p.kill],
      ['damage', offMean(p.expected, sim.dmg, sim.dmg2), p.expected],
      ['HP lost to return fire', offMean(p.lostHp, sim.lostHp, sim.lostHp2), p.lostHp],
      ['battleship lost', offRate(p.lost, sim.lost), p.lost],
    ].forEach(([what, seen, said]) => {
      if (seen !== null) failures.push(`${board.label}: ${what} card ${fmt(said)} vs ${name} ${fmt(seen)}`);
    });
  }
}

await browser.close();
server.close();
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
const summary = `${tally.boards} boards x ${RUNS} shots; ${Object.entries(tally.modes).map(([k, v]) => `${k.replace('battleship_', '')} ${v}`).join(', ')}; ${tally.escorted} escorted`;
if (failures.length) {
  console.log(failures.slice(0, 80).join('\n'));
  console.log(`Pattern odds parity check FAILED (${failures.length} differences; ${summary}).`);
  process.exit(1);
}
console.log(`Pattern odds parity check passed. (${summary})`);
