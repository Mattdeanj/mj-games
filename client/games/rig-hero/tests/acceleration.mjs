// node tests/acceleration.mjs : every rig, stock, floored from a stop on level pavement in the drive it leaves the factory with, timed
// as the road tests time it (the clock starts after a foot of roll-out). Held to the published figures in docs/rig-hero.md "Real gearing,
// real acceleration". Then how the revs behave on the way: they climb with the road through each gear, no gear is taken back, first gear
// ends where the real gearing puts it, and each change up comes near the redline. Ends "Acceleration check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { ASPHALT } from "../js/surfaces.js";
const DT = 1 / 60, MPH = 0.44704, w = await loadWorld("p1"); let bad = 0;
const road = Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => ASPHALT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false, meta: { ...w.meta, paved: true } });
const IN = (drive, brake = 0) => ({ drive, brake, steer: 0, reverse: false, handbrake: false });
// [what is timed ("q": the quarter mile, else mph), seconds, ...], and `as`: the rig as it was tested, where that is not how it is in the game
const REAL = {
  "toyota-fj40": [60, 14], "defender-classic": [60, 14.3], "toyota-older": [60, 11.9, "q", 18.6], "jeep-wrangler-jl": [60, 4.5, "q", 13.2], "ford-bronco": [60, 5.6, "q", 14.4],
  "toyota-trd-pro": [60, 7.1, "q", 15.4], "lexus-gx": [60, 6.5, "q", 14.9], "suzuki-jimny": [60, 12.5], "mercedes-g-class": [60, 4.1, "q", 12.4], "defender-new": [60, 3.8, "q", 12.3],
  "rivian-r1t": [60, 3.3, "q", 11.7], "gmc-hummer-ev": [60, 3.3], cybertruck: [60, 2.6, "q", 11], "ineos-grenadier": [60, 8.8, "q", 16.6], "ford-ranger-raptor": [60, 5.3, "q", 14.1],
  "ford-f150-raptor-r": [60, 3.7, "q", 12.1], "aston-db5": [60, 8.1], "porsche-gt3-rs": [60, 2.7, "q", 10.8], "corvette-zr1x": [60, 2.1, "q", 9.2], "audi-quattro-s1": [62, 3.1], "grave-digger": [30, 1.52], "m1-abrams": [20, 7.2],
  humvee: [30, 9.4, 50, 26.1], delorean: [60, 10, "q", 17.5]
}, AS = { humvee: { mass: 4672 }, delorean: { mass: 1313, hp: 130, kw: 97, lbft: 153, tq: 2825 } };      // at its full load; the plain car, not the film's
const FIRST = { "willys-mb": 26, "toyota-fj40": 25, "jeep-wrangler-jl": 30, "ford-bronco": 31, "suzuki-jimny": 28, "toyota-trd-pro": 36, "ford-f150-raptor-r": 40 };      // mph at the redline in first: revs, first gear, axle and tire
function run(id, as) {
  const own = { ...RIG[id] }; if (as) Object.assign(RIG[id], as); const v = makeRig(road, id, [], 0); Object.assign(RIG[id], own);
  v.place(0, 0, 0); for (let i = 0; i < 60; i++) v.step(DT, IN(0, 1));
  const at = {}, ups = []; let t = 0, t0 = 0, ps = 0, back = 0, sag = 0, g = v.gearNo, px = v.box.x, since = 0;
  while (t < 50 && !(at.q && at[60])) {
    v.step(DT, IN(1)); t += DT; since += DT; const s = v.fwdSpeed / MPH, d = Math.hypot(v.p[0], v.p[2]); if (!t0 && d >= 0.305) t0 = t - DT / 2;
    for (const k of [20, 30, 50, 60, 62]) if (!at[k] && s >= k) at[k] = t - t0 - DT * (s - k) / (s - ps || 1); if (!at.q && d >= 402.6) at.q = t - t0; ps = s;
    if (v.gearNo !== g) { if (v.gearNo < g) back++; else ups.push([v.gearNo, s, px]); g = v.gearNo; since = 0; } else if (since > 0.6 && v.box.x < px - 0.02) sag = Math.max(sag, px - v.box.x); px = v.box.x;
  }
  return { at, ups, back, sag, v };
}
for (const id in RIG) {
  const r = run(id), a = AS[id] ? run(id, AS[id]) : r, real = REAL[id] || []; let ok = true, said = "";
  for (let i = 0; i < real.length; i += 2) { const k = real[i], got = a.at[k] || 99, want = real[i + 1], off = Math.abs(got - want); if (off > Math.max(0.2, want * 0.05)) ok = false; said += `, ${k === "q" ? "quarter mile" : "0 to " + k} ${got.toFixed(1)} s (real ${want})`; }
  if (!real.length) said = `, 0 to 60 ${r.at[60] ? r.at[60].toFixed(1) : "-"} s (no road test)`; else if (AS[id]) said += `, in the game 0 to 60 ${r.at[60].toFixed(1)} s`;
  if (!r.v.ev) { const e = r.v.box, one = r.ups[0], low = r.ups.filter(u => u[2] < (e.upMost > 0.96 ? 0.93 : 0.85)).length;
    if (r.back || r.sag > 0.06 || low && !r.v.rig.tracks) ok = false; said += `; ${r.back} gears taken back, ${low} early changes, revs sag ${(r.sag * 100).toFixed(0)}%`;
    if (FIRST[id]) { const top = e.vr(1, r.v.redV) / MPH; if (Math.abs(top - FIRST[id]) > 1) ok = false; said += `, first gear to ${top.toFixed(0)} mph (real ${FIRST[id]}), changed at ${one[1].toFixed(0)}`; } }
  if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + id.padEnd(19) + said.slice(1));
}
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("Acceleration check passed.");
