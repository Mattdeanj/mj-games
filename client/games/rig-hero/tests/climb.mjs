// node tests/climb.mjs : floored from a stop up a steady dirt road in high range, at sea level and at 8,000 ft (the owner, in a Land Cruiser: "with
// full throttle, was not letting me get up to redline"). After thirty seconds a rig must be in the gear that pulls: never holding its
// speed in a tall one while the gear below has more to give. It must not hunt between gears, and thin air must cost speed. Ends "Climb check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { DIRT } from "../js/surfaces.js";
const DT = 1 / 60, MPH = 0.44704, w = await loadWorld("p1"); let bad = 0;
const IN = (drive, brake = 0) => ({ drive, brake, steer: 0, reverse: false, handbrake: false });
export function climb(id, grade, ft) {
  const n = Math.hypot(grade, 1), at = ft * 0.3048, up = (x, z) => at - z * grade;
  const hill = Object.assign(Object.create(w), { meta: { ...w.meta, elevMin: at, paved: false }, height: up, ground: up, normal: (x, z, o) => { o[0] = 0; o[1] = 1 / n; o[2] = grade / n; return o; }, surface: () => DIRT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
  const v = makeRig(hill, id, [], 0); v.place(0, 0, 0); v.setTC("4H"); for (let i = 0; i < 60; i++) v.step(DT, IN(0, 1));
  let g = v.gearNo, back = 0, was = 0; for (let t = 0; t < 30; t += DT) { v.step(DT, IN(1)); if (v.gearNo < g) back++; g = v.gearNo; if (t < 28) was = v.fwdSpeed; }
  const b = v.box, x = b.x, st = b.g > b.lo ? b.rat(b.g - 1) / b.rat(b.g) : 0;
  return { mph: v.fwdSpeed / MPH, gear: b.g, x, rpm: x * b.red, back, short: st > 0 && x * st < 0.88 && v.fwdSpeed - was < 0.3 && v.curve.pn(x * st) > v.curve.pn(x) * 1.15 };
}
for (const id of ["toyota-older", "toyota-fj40", "suzuki-jimny", "willys-mb", "defender-classic", "humvee", "hitch", "ineos-grenadier", "chevy-k5"]) {
  const r = [0.06, 0.12, 0.18, 0.25].map(g => [0, 8000].map(ft => climb(id, g, ft))), all = r.flat();
  const ok = all.every(q => !q.short && q.back <= 1 && q.mph > 5) && r.every(([lo, hi]) => hi.mph < lo.mph + 0.5); if (!ok) bad++;
  console.log((ok ? "ok   " : "FAIL ") + id.padEnd(17) + r.map(([a, b], i) => `${[6, 12, 18, 25][i]}%: ` + [a, b].map(q => `${q.mph.toFixed(0)} mph in ${q.gear} at ${q.rpm.toFixed(0)}${q.short ? " (too tall)" : ""}${q.back > 1 ? " (hunts)" : ""}`).join(", ")).join(" | "));
}
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("Climb check passed.  (each pair: sea level, 8,000 ft)");
