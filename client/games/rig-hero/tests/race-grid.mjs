// node tests/race-grid.mjs [trails] : a full grid, and rivals with a character (js/rivals.js).
//   Whole races of LOT rigs (12) at each level, mixed vehicles: everybody finishes, nobody loses long to the crowd, levels stay in order.
//   Then, on a road, what a rival does about a rig on its tail: one that blocks covers it, one with no nerve cracks, one that was
//   wrecked holds it against the one who did it and not against anybody else.
// LEVELS=easy,hard  LOT=8  LIST=1 prints every finisher
import { loadWorld } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { Racer, raceEnd, gridSlot, shove, order } from "../js/race-core.js";
import { DRIVERS, DRIVER, remember, remembers, history } from "../js/rivals.js";
const DT = 1 / 60, ids = (process.argv[2] ?? "k1,t17,t38").split(",").filter(Boolean), LOT = +(process.env.LOT || 12), LV = (process.env.LEVELS || "easy,medium,hard").split(",");
const MIX = { road: ["porsche-gt3-rs", "corvette-zr1x", "toyota-supra-mk4", "audi-quattro-s1", "lancia-delta-s4", "aston-db5"], trail: ["jeep-wrangler-jl", "ford-bronco",  "defender-new", "toyota-trd-pro", "mercedes-g-class"] };
let bad = 0; const fail = m => { bad++; console.log("FAIL " + m); }, mm = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
export function race(w, level, n, rigs, CAP = 2400) {
  w.restore(); const fin = raceEnd(w, "short"), all = [], others = () => all, seen = {};
  for (let k = 0; k < n; k++) { const who = DRIVERS[k % DRIVERS.length], r = new Racer(w, RIG[rigs[k % rigs.length]], ["air-lockers"], level, { finish: fin, others, seed: k + 1, who: k < DRIVERS.length ? who : null, name: who.name, crowd: true, told: x => { seen[x] = (seen[x] || 0) + 1; } }), g = gridSlot(k, n, w.startS); r.stand(g.s, g.lat); all.push(r); }
  const vs = all.map(r => r.veh); let t = 0, ms = 0, worst = 0; for (; t < CAP && all.some(r => !r.done); t += DT) { const a = performance.now(); for (const r of all) r.step(DT, t); shove(vs); const b = performance.now() - a; ms += b; worst = Math.max(worst, b); }
  return { all, t, seen, ms: ms / (t / DT), worst, fin };
}
function alone(w, level, rig) { w.restore(); const r = new Racer(w, RIG[rig], ["air-lockers"], level, { finish: raceEnd(w, "short"), seed: 1 }); r.stand(gridSlot(0, 1, w.startS).s, 0); let t = 0; for (; t < 2400 && !r.done; t += DT) r.step(DT, t); return r.done ? r.time : Infinity; }
if (process.argv[1] === new URL(import.meta.url).pathname) {
for (const id of ids) {
  const w = await loadWorld(id), rigs = MIX[w.meta.paved ? "road" : "trail"].filter(r => RIG[r]), mid = {};
  for (const lv of LV) {
    const solo = alone(w, lv, rigs[0]), R = race(w, lv, LOT, rigs), T = R.all.map(r => r.done ? r.time : Infinity).sort((a, b) => a - b); mid[lv] = T[LOT >> 1];
    console.log(`${id.padEnd(4)} ${lv.padEnd(7)} alone ${mm(solo)} · first ${mm(T[0])} middle ${mm(mid[lv])} last ${isFinite(T[LOT - 1]) ? mm(T[LOT - 1]) : "DNF"} · put back ${R.all.reduce((a, r) => a + r.resets, 0)}, spotted ${R.all.reduce((a, r) => a + r.spotted, 0)} · ${JSON.stringify(R.seen)} · ${R.ms.toFixed(2)} ms a step, worst ${R.worst.toFixed(0)}`);
    if (process.env.LIST) for (const r of order(R.all)) console.log("       " + r.name.padEnd(18) + r.rig.id.padEnd(20) + (r.done ? mm(r.time) : "at " + Math.round(r.s)) + " put back " + r.resets);
    for (const r of R.all) if (!r.done) fail(`${id} ${lv}: ${r.name} (${r.rig.id}) did not finish, at ${Math.round(r.s)} of ${Math.round(R.fin)} m`);
  }
  for (let i = 1; i < LV.length; i++) if (!(mid[LV[i]] < mid[LV[i - 1]] * 0.96)) fail(`${id}: a grid of ${LV[i]} is not quicker than one of ${LV[i - 1]}`);
}
// ---- who they are: one rival ahead, and on its tail a quicker rig that stands for a person
if (!process.env.ONLY) {
  const w = await loadWorld("k1"), act = (id, grudge, rig = "toyota-supra-mk4") => {
    const n = {}; for (let seed = 1; seed < 4; seed++) { w.restore(); const all = [], others = () => all, fin = 4800, a = new Racer(w, RIG["toyota-supra-mk4"], [], "hard", { finish: fin, others, seed, who: DRIVER[id], grudge, told: x => { n[x] = (n[x] || 0) + 1; } }), b = new Racer(w, RIG[rig], [], "hard", { finish: fin, others, seed: seed + 9 }); b.me = true; b.cpu = false;
      a.stand(40, -1.9); b.stand(28, 1.9); all.push(a, b); let t = 0; for (; t < 240 && !a.done; t += DT) { for (const r of all) r.step(DT, t); shove([a.veh, b.veh]); b.drv.L = { ...b.drv.L, pace: a.s > b.s ? 1 : 0.5 }; if (!a.done && t > 239) fail(id + " never got there"); } } return n; };
  const got = { brick: act("brick", 0), doc: act("doc", 0), pepper: act("pepper", 0), calm: act("juno", 0), sore: act("juno", 1) }; console.log(JSON.stringify(got));
  if (!((got.brick.block || 0) >= 2 * (got.doc.block || 0) + 2)) fail("one who blocks does not block more than one who does not"); if (!(got.pepper.crack > 0) || (got.pepper.crack || 0) <= (got.doc.crack || 0)) fail("one with no nerve does not crack before one with plenty");
  if (got.calm.payback) fail("a payback for nothing"); if (!(got.sore.payback > 0)) fail("one that was wrecked lets it go");
  const m = {}; remember(m, [{ who: "juno", anger: 0.9, wrecked: 1, ahead: false }, { who: "doc", anger: 0, wrecked: 0, ahead: true }]); if (!(remembers(m, "juno").g === 0.9 && remembers(m, "doc").g === 0 && /grudge.*once/i.test(history(m, "juno")))) fail("a wreck is not remembered");
  for (let i = 0; i < 5; i++) remember(m, [{ who: "juno", anger: remembers(m, "juno").g, wrecked: 0, ahead: true }]); if (remembers(m, "juno").g) fail("a grudge never fades"); if (remembers({ juno: "x" }, "juno").g !== 0) fail("a broken save is not read as no memory");
}
if (bad) process.exit(1); console.log("Race grid check passed.");
}
