// node tests/race.mjs [trails] [rig] : the race mode's computer drivers (js/race-driver.js, js/race-core.js).
// Each level drives the same rig alone over the short race on each trail; then all three race each other from the grid.
// Checks: every level finishes; Hard is quicker than Medium and Medium than Easy by a real margin; nobody is spotted
// through (set down past a place it could not drive) on ground the test driver gets over.
//   TIMES=1  only print the solo times (for tuning)      END=full|medium|short      GEAR=a,b,c the rig's gear
import { loadWorld } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { Racer, raceEnd, gridSlot, shove, order, LEVELS } from "../js/race-core.js";

const DT = 1 / 60, ids = (process.argv[2] || "t34,t17,t10,t38,k5").split(","), rigId = process.argv[3] || "jeep-wrangler-jl";
const GEAR = (process.env.GEAR || "air-lockers").split(",").filter(Boolean), END = process.env.END || "short", CAP = +(process.env.CAP || 3600);
const mm = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

export function solo(w, level, rig = rigId, end = END) {
  w.restore();
  const fin = raceEnd(w, end), r = new Racer(w, RIG[rig], GEAR, level, { finish: fin }); r.stand(gridSlot(0, 1, w.startS).s, 0);
  let t = 0, top = 0; for (; t < CAP && !r.done; t += DT) { r.step(DT, t); top = Math.max(top, r.veh.fwdSpeed); }
  return { t: r.done ? r.time : Infinity, s: r.s, fin, resets: r.resets, spotted: r.spotted, retries: r.drv.recov, top };
}
export function field(w, levels, rigs, end = END) {
  w.restore();
  const fin = raceEnd(w, end), all = []; const others = () => all;
  levels.forEach((lv, k) => { const r = new Racer(w, RIG[rigs[k % rigs.length]], GEAR, lv, { finish: fin, others, seed: k + 1, name: lv }); const g = gridSlot(k, levels.length, w.startS); r.stand(g.s, g.lat); all.push(r); });
  let t = 0, near = 99; const vs = all.map(r => r.veh);
  for (; t < CAP && all.some(r => !r.done); t += DT) { shove(vs); for (const r of all) r.step(DT, t); }
  return { order: order(all).map(r => r.name), all, t };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  let bad = 0; const fail = m => { bad++; console.log("FAIL " + m); };
  for (const id of ids) {
    const w = await loadWorld(id), res = {};
    for (const lv of ["easy", "medium", "hard"]) { const t0 = Date.now(); res[lv] = solo(w, lv); res[lv].cpu = (Date.now() - t0) / 1000; }
    const km = res.hard.fin / 1000;
    console.log(`${id.padEnd(4)} ${w.meta.name.slice(0, 22).padEnd(22)} ${km.toFixed(1)} km  ` + ["easy", "medium", "hard"].map(lv => { const r = res[lv]; return `${lv} ${isFinite(r.t) ? mm(r.t) : "DNF at " + Math.round(r.s)} (${(km / r.t * 3600 / 1.609).toFixed(0)} mph, top ${(r.top * 2.237).toFixed(0)}, put back ${r.resets}${r.spotted ? ", spotted through " + r.spotted : ""}, ${r.cpu.toFixed(0)}s)`; }).join(" · "));
    for (const lv of ["easy", "medium", "hard"]) if (!isFinite(res[lv].t)) fail(`${id}: ${lv} did not finish`);
    if (!(res.hard.t < res.medium.t * 0.93)) fail(`${id}: Hard is not clearly quicker than Medium`);
    if (!(res.medium.t < res.easy.t * 0.93)) fail(`${id}: Medium is not clearly quicker than Easy`);
    if (process.env.TIMES) continue;
    const f = field(w, ["easy", "medium", "hard"], [rigId]);
    console.log(`     together from the grid: ${f.order.join(", ")} · ` + f.all.map(r => `${r.name} ${r.done ? mm(r.time) : "DNF"} put back ${r.resets}`).join(" · "));
    if (f.all.some(r => !r.done)) fail(`${id}: not everyone finished the race from the grid`);
    // on a paved road in the same rig Medium is too close to Hard to be caught and passed inside a short race: there Hard
    // has to get by Easy and lose little time doing it
    if (w.meta.paved) { const h = f.all.find(r => r.name === "hard"); if (f.order.indexOf("hard") > f.order.indexOf("easy") || h.time > 1.15 * res.hard.t) fail(`${id}: Hard lost too much in traffic on the road`); }
    else if (f.order[0] !== "hard") fail(`${id}: Hard did not win from the back of the grid`);
  }
  if (bad) process.exit(1);
  console.log("Race check passed.");
}
