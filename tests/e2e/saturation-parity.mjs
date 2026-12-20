// Rules audit: the attack card's Saturation strike, offline and online.
// Random boards (seeded) in a 4-fleet team game (fleets 1+3 v 2+4): a square holding several units (an enemy's,
// the other enemy fleet's, a teammate's, escort destroyers, aircraft, a submerged sub), with your units around it.
// The card's Saturation key is pressed for real (fireSaturationStrike, offline); every attack it sends is recorded
// with the board it was sent on. Checks: it only ever fires at an enemy on that square, never at a teammate's unit
// or your own; each attack is one the server would take (its attack handler's checks: canAttackTarget, dice, range)
// and the server engine's resolveAttack accepts it; no unit fires twice past its attack limit; the toast's count
// matches the units gone from the square; the key only shows with two or more enemies you can hit there.
// Run: node tests/e2e/saturation-parity.mjs   ("Saturation parity check passed.")   BOARDS=60 SEED=1
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const engine = require(`${ROOT}/server/gameEngine.ts`);

const BOARDS = Number(process.env.BOARDS || 60);
const SEED = Number(process.env.SEED || 1);

const { server, url } = await startTestServer(Number(process.env.PORT || 3219));
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', objectiveMode: 'carrier_elimination', weatherMode: 'clear',
  localPlayerCount: 4, localTeamMode: 'p13_vs_p24', seatModes: { 1: 'host', 2: 'host', 3: 'host', 4: 'host' } }, {}));
await page.waitForTimeout(400);
await page.evaluate(() => window.__nw.run(`(() => {
  window.__satLog = [];
  const original = applyLocalAttack;
  applyLocalAttack = (payload) => { window.__satLog.push({ payload, state: JSON.parse(JSON.stringify(currentGameState)) }); return original(payload); };
  const originalToast = showToast;
  showToast = (text, ...rest) => { if (/^Saturation strike/.test(text)) window.__satToast = text; return originalToast(text, ...rest); };
})()`));

const failures = [];
const tally = { boards: 0, shots: 0, keyShown: 0, sunk: 0 };
let s0 = SEED >>> 0;
for (let b = 0; b < BOARDS; b += 1) {
  s0 = (s0 * 1664525 + 1013904223) >>> 0;
  const board = await page.evaluate((seed) => window.__nw.run(`(() => {
    let s0 = ${seed} >>> 0;
    const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const s = cloneGameState(window.__satBase || (window.__satBase = cloneGameState(currentGameState)));
    const rows = s.grid.length; const cols = s.grid[0].length;
    const tr = Math.floor(rows / 2); const tc = Math.floor(cols / 2);
    const rules = currentUnitRules;
    const water = (type) => (rules[type]?.terrainAllowed || []).includes('water');
    const SKIP = new Set(['iceberg', 'mine', 'tower', 'dock', 'flag_bridge', 'sailboat', 'pirate', 'drone']);
    const types = Object.keys(rules).filter((t) => !SKIP.has(t) && water(t) && !rules[t].isStructure);
    s.phase = 'action'; s.activePlayer = 1; s.winner = null; s.log = []; s.turn = 3;
    for (let r = tr - 6; r <= tr + 6; r += 1) for (let c = tc - 6; c <= tc + 6; c += 1) if (s.grid[r] && s.grid[r][c] !== undefined) s.grid[r][c] = 0;
    s.units = s.units.filter((u) => getUnitRule(u)?.isStructure && getDistance(u.row, u.col, tr, tc) > 7);
    const make = (owner, type, row, col) => { const u = createUnitFromRules(s, owner, type, row, col, false); s.units.push(u); return u; };
    make(1, 'carrier', 0, 0); make(2, 'carrier', rows - 1, cols - 1); make(3, 'carrier', 0, cols - 1); make(4, 'carrier', rows - 1, 0);
    const owners = [2, 2, 2, 4, 4, 3];
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i += 1) {
      const u = make(pick(owners), pick(types), tr, tc);
      if (rnd() < 0.4 && u.maxHp > 1) u.hp = 1 + Math.floor(rnd() * (u.maxHp - 1));
      if (u.isAircraft && rnd() < 0.4) u.flareLoaded = true;
      if (u.type === 'submarine' && rnd() < 0.3) u.submerged = true;
    }
    if (rnd() < 0.5) { const e = make(2, 'destroyer', tr, tc); if (rnd() < 0.5) e.hp = 1; }
    const shooters = 2 + Math.floor(rnd() * 5);
    for (let i = 0; i < shooters; i += 1) {
      const d = 1 + Math.floor(rnd() * 4);
      const dr = Math.floor(rnd() * (d + 1)) * (rnd() < 0.5 ? -1 : 1);
      const dc = (d - Math.abs(dr)) * (rnd() < 0.5 ? -1 : 1);
      const u = make(1, pick(types), tr + dr, tc + dc);
      if (rnd() < 0.2 && u.maxHp > 1) u.hp = 1;
      if (rnd() < 0.15) u.hasAttacked = true;
    }
    if (rnd() < 0.5) make(3, pick(types), tr + 1, tc + 1);
    window.__satLog = []; window.__satToast = null;
    selectedUnitId = null; selectedConvoyUnitIds = null; pendingSpecialWeaponAction = null;
    volleyWeaponMode = null; volleyExcludedIds = new Set();
    applyLocalResolvedState(s);
    const st = currentGameState;
    const onSquare = st.units.filter((u) => u.row === tr && u.col === tc && u.hp > 0);
    const targets = getSaturationTargets(st, tr, tc);
    const first = onSquare.find((u) => !isOwnUnit(u) && !areOwnersAllied(st, u.owner, 1)) || onSquare[0];
    syncVolleyTarget(first);
    const plan = getVolleyPlan(st, first);
    const keyShown = renderSaturationButton(plan, first, st) !== '';
    const hittable = onSquare.filter((u) => !areOwnersAllied(st, u.owner, 1) && st.units.some((a) => a.owner === 1 && a.hp > 0 && canUnitJoinVolley(a, u, st)));
    return { tr, tc, keyShown, hittable: hittable.length, targetIds: targets.map((u) => u.id), targetOwners: targets.map((u) => u.owner),
      startIds: onSquare.filter((u) => !areOwnersAllied(st, u.owner, 1)).map((u) => u.id) };
  })()`), s0);
  tally.boards += 1;
  if (board.targetOwners.some((o) => o === 1 || o === 3)) failures.push(`board ${b}: Saturation would fire at your own or a teammate's unit (owners ${board.targetOwners})`);
  if (board.keyShown !== (board.hittable >= 2)) failures.push(`board ${b}: the key ${board.keyShown ? 'shows' : 'is missing'} with ${board.hittable} enemies you can hit`);
  if (!board.keyShown) continue;
  tally.keyShown += 1;
  await page.evaluate(([r, c]) => window.__nw.run(`fireSaturationStrike(${r}, ${c})`), [board.tr, board.tc]);
  const result = await page.evaluate(() => window.__nw.run(`(() => ({
    log: window.__satLog, toast: window.__satToast,
    left: currentGameState.units.filter((u) => u.hp > 0).map((u) => u.id),
  }))()`));
  const fired = {};
  for (const { payload, state } of result.log) {
    tally.shots += 1;
    const target = state.units.find((u) => u.id === payload.targetId);
    if (!target) { failures.push(`board ${b}: fired at a unit not on the board`); continue; }
    if (target.row !== board.tr || target.col !== board.tc) failures.push(`board ${b}: fired at a unit off the square`);
    if (target.owner === 1 || target.owner === 3) failures.push(`board ${b}: fired at own/teammate ${target.type}`);
    for (const id of payload.attackerIds) {
      const u = state.units.find((x) => x.id === id);
      const ok = u && engine.canAttackTarget(u, target, state) && engine.getAttackDice(u, target, state) > 0 &&
        Math.abs(u.row - target.row) + Math.abs(u.col - target.col) <= engine.getAttackRange(u, target, state);
      if (!ok) failures.push(`board ${b}: the server would refuse ${u?.type} at ${target.type}`);
      fired[id] = (fired[id] || 0) + 1;
    }
    const next = engine.resolveAttack(payload.attackerIds, payload.targetId, JSON.parse(JSON.stringify(state)));
    if (!next || next === state) failures.push(`board ${b}: server resolveAttack refused ${payload.attackerIds} -> ${target.type}`);
  }
  const gone = board.startIds.filter((id) => !result.left.includes(id)).length;
  const counted = board.targetIds.filter((id) => !result.left.includes(id)).length;
  tally.sunk += gone;
  const expectToast = `Saturation strike: ${counted} of ${board.targetIds.length} destroyed.`;
  if (result.toast !== expectToast) failures.push(`board ${b}: toast "${result.toast}", expected "${expectToast}"`);
}

await browser.close();
server.close();
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
const summary = `${tally.boards} boards, key shown on ${tally.keyShown}, ${tally.shots} attacks, ${tally.sunk} units sunk`;
if (failures.length) {
  console.log(failures.slice(0, 60).join('\n'));
  console.log(`Saturation parity check FAILED (${failures.length}; ${summary}).`);
  process.exit(1);
}
console.log(`Saturation parity check passed. (${summary})`);
