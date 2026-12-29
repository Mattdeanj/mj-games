// node tests/kid.mjs [trails] [rig]
// Kid controls (js/kid.js) with five children at the wheel: one who touches nothing, one who holds the wheel hard over one
// way and then the other, one who pulls it about at random, one who holds Go and swerves, and one who only holds Go. Every one of them has to get
// along the trail without help from anybody, and never be left stuck or on its side. FAR=metres to drive (600), LONG=1 all of it.
// Stock capability, as the game starts a rig; KIT=full for the full off-road kit.
// ONLY=none,sides,random,go,hold picks children. V=1 says where and why the rig was set down again.
import { loadWorld } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { Vehicle } from "../js/physics.js";
import { KidHelp, BASE, STUCK, PUSH } from "../js/kid.js";
import { setDown } from "../js/set-down.js";

const DT = 1 / 60, ids = (process.argv[2] || "t34,t10,t9,t17,t38,k5,k6").split(","), rig = process.argv[3] || "jeep-wrangler-jl", FAR = +(process.env.FAR || 600), only = (process.env.ONLY || "none,sides,random,go,hold").split(",");
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const KIDS = { none: () => [0, 0], sides: t => [Math.floor(t / 6) % 2 ? 1 : -1, 0], random: (t, m) => { if (t >= (m.t || 0)) { m.t = t + 0.3 + rnd() * 2; m.a = rnd() < 0.3 ? 0 : rnd() < 0.5 ? -1 : 1; m.g = rnd() < 0.3 ? 1 : 0; } return [m.a, m.g]; }, go: t => [Math.sin(t * 0.9) > 0.3 ? 1 : Math.sin(t * 0.9) < -0.3 ? -1 : 0, 1], hold: () => [0, 1] };
export function ride(w, kid, start = 0, far = FAR, rigId = rig) {
  w.restore(); seed = 7; const v = new Vehicle(RIG[rigId], new Set(process.env.KIT === "full" ? [] : ["stock"]), w, { rockMu: w.meta.biome === "slickrock" ? 1.16 : 1 }), k = new KidHelp(w, v), m = {}, sets = []; let s = setDown(w, v, start, 1); k.moved(s); s = Math.max(s, start);
  let t = 0, gone = 0, worst = 0, top = 0, wide = 0; const end = Math.min(w.finishS, start + far);
  for (; t < far * 0.6 + 200 && t < 9000 && k.s < end; t += DT) {
    const [st, go] = KIDS[kid](t, m), inp = k.step(DT, { drive: go, brake: 0, steer: st, reverse: false, handbrake: false }, false);
    v.step(DT, inp); top = Math.max(top, v.fwdSpeed); wide = Math.max(wide, Math.abs(k.drv.lat));
    if (k.s > gone + 0.5) { gone = k.s; m.last = t; } worst = Math.max(worst, t - (m.last || 0));
    if (k.why) { const at = k.s, ob = w.obstacles.find(q => at > q.s0 - 8 && at < q.s1 + 2); m.here = Math.abs(at - (m.last_ ?? -99)) < 14; m.last_ = at; const past = k.why === "stuck" || m.here;      // (a second time at one place it is carried past, as kid-ui.js does)
      const to = setDown(w, v, past ? Math.min(w.length - 6, ob ? ob.s1 + 4 : at + 10) : Math.max(0, at), past ? 1 : 0); sets.push([k.why, Math.round(at), Math.round(to)]); k.moved(to); }
  }
  return { ok: k.s >= end, t, s: k.s, sets, worst, top, wide, mph: (k.s - start) / t * 2.237 };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  let bad = 0; const fail = m => { bad++; console.log("FAIL " + m); };
  for (const id of ids) {
    const w = await loadWorld(id); const start = process.env.AT ? +process.env.AT : 0;
    for (const kid of only) {
      const r = ride(w, kid, start, process.env.LONG ? 1e9 : FAR), n = q => r.sets.filter(x => x[0] === q).length;
      console.log(`${id.padEnd(4)} ${kid.padEnd(7)} ${(r.s - start).toFixed(0)} m, ${r.mph.toFixed(1)} mph, top ${(r.top * 2.237).toFixed(0)}, ${r.wide.toFixed(1)} m off the line at most · hopped past ${n("stuck")}, stood up ${n("over")}, put back ${n("off")} · longest wait ${r.worst.toFixed(0)} s` + (process.env.V ? " " + JSON.stringify(r.sets) : ""));
      if (!r.ok) fail(`${id} ${kid}: did not get there`);
      if (r.worst > 2 * (STUCK + PUSH) + 6) fail(`${id} ${kid}: left standing for ${r.worst.toFixed(0)} s`);
      if ("none,sides".includes(kid) && r.top > BASE * 1.6) fail(`${id} ${kid}: too fast, ${(r.top * 2.237).toFixed(0)} mph`);
    }
  }
  // Go is the throttle: down a straight it keeps up with a foot flat on the gas (the same rig, ten seconds from a standstill)
  if (!process.argv[2]) { const w = await loadWorld("k3"); for (const id of ["jeep-wrangler-jl", "ford-bronco", "toyota-supra-mk4", "porsche-gt3-rs"]) {
    const at = [0, 1].map(kid => { w.restore(); const v = new Vehicle(RIG[id], new Set(), w, {}), k = new KidHelp(w, v); k.moved(setDown(w, v, 0, 1)); const go = { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }; for (let t = 0; t < 10; t += DT) v.step(DT, kid ? k.step(DT, go, false) : go); return v.fwdSpeed * 2.237; });
    console.log(`k3   ${id}: ${at[1].toFixed(0)} mph after 10 s of Go, ${at[0].toFixed(0)} with the gas flat`); if (at[1] < at[0] * 0.92) fail(`${id}: Go is not the full throttle on a straight`); } }
  if (bad) process.exit(1); console.log("Kid controls check passed.");
}
