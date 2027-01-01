// node tests/engine-output.mjs : the horsepower and torque readout (Vehicle.output in js/physics.js). Every rig, floored from
// a stop on pavement: the best figures it shows must be its rated ones, horsepower must be torque x rpm / 5252, and the two
// must agree with the push at the wheels. Then: feet off, half a foot, a mountain top, Nitrous, a stall and a manual
// gear change. Prints "Engine output check passed."
import { rig } from "./track.mjs";
import { RIG } from "../js/rigs.js";
import { ASPHALT } from "../js/surfaces.js";
const DT = 1 / 60, IN = (d, b = 0) => ({ drive: d, brake: b, steer: 0, reverse: false, handbrake: false }), o = [0, 0]; let bad = 0;
const check = (ok, t) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + t); };
for (const id in RIG) { if (RIG[id].beast) continue;      // (an animal has no engine to read)
  const v = rig(id, ASPHALT, 0, { mode: 2 }), e = v.eng, hp = e.hp || v.rig.hp, tq = e.lbft || v.rig.lbft; let mh = 0, mt = 0, off = 0, wheel = 0;      // (a jet or a thruster lit by the pedal on its stop is not the engine: it is not in the figures)
  for (let t = 0; t < 45; t += DT) { v.step(DT, IN(1)); v.output(o); mh = Math.max(mh, o[0]); mt = Math.max(mt, o[1]);
    if (!v.ev && o[1] > 5) off = Math.max(off, Math.abs(o[1] * v.box.x * v.box.red / 5252 / o[0] - 1));
    if (o[0] > hp * 0.5 && !v.jetOn && t > 4 && v.box.shiftT <= 0 && v.engF > 0.8 && v.spinMax < 0.3) wheel = Math.max(wheel, Math.abs(v.drive * v.engV / (0.85 * (v.share ?? 1)) / 745.7 / o[0] - 1)); }
  check(mh > hp * (v.rig.id === "tesla-roadster" ? 0.9 : 0.95) && mh < hp * 1.03 && mt > tq * 0.95 && mt < tq * 1.03 && off < 0.08 && (wheel < 0.08 || v.rig.pod || v.rig.tracks), `${id.padEnd(20)} rated ${hp} hp ${tq} lb-ft, shows up to ${mh.toFixed(0)} and ${mt.toFixed(0)}; hp against torque x rpm off by ${(off * 100).toFixed(1)}%; against the wheels ${(wheel * 100).toFixed(0)}%`);
}
// (a tank loses more on the way to its tracks, and is held at 42 mph; the Roadster's traction control never lets it use quite all of its power: 93%)
const at = (v, d, secs, x = {}) => { let m = [0, 0]; for (let t = 0; t < secs; t += DT) { v.step(DT, Object.assign(IN(d), x)); v.output(o); m = [Math.max(m[0], o[0]), Math.max(m[1], o[1])]; } return m; };
{ const v = rig("jeep-wrangler-jl", ASPHALT, 50); at(v, 0, 1); v.output(o); check(o[0] === 0 && o[1] === 0, `feet off at 50 mph: ${o[0]} hp, ${o[1]} lb-ft`);
  const half = at(rig("jeep-wrangler-jl", ASPHALT, 50), 0.5, 3)[0], full = at(rig("jeep-wrangler-jl", ASPHALT, 50), 1, 3)[0]; check(half > full * 0.15 && half < full * 0.65, `half a foot ${half.toFixed(0)} hp, all of it ${full.toFixed(0)}`); }
{ const mk = () => rig("jeep-wrangler-jl", ASPHALT, 40), lo = mk(), hi = mk(), n = mk(); hi.world = Object.assign(Object.create(hi.world), { height: () => 4000 }); hi.p[1] += 4000; n.nitro = 6;
  const a = at(lo, 1, 4)[0], b = at(hi, 1, 4)[0], c = at(n, 1, 4)[0]; check(b < a * 0.85 && b > a * 0.5, `at 13,100 ft ${b.toFixed(0)} hp against ${a.toFixed(0)}`); check(c > a * 1.2, `with Nitrous ${c.toFixed(0)} hp`); }
{ const v = rig("jeep-wrangler-jl", ASPHALT, 20); at(v, 1, 1); v.stalled = 2; at(v, 1, 0.2); v.output(o); check(o[0] === 0, "stalled: " + o[0] + " hp"); }
{ const v = rig("jeep-wrangler-jl", ASPHALT, 0); v.setTC("4H"); let m = 0; for (let t = 0; t < 4; t += DT) { v.step(DT, { drive: -1, brake: 0, steer: 0, reverse: true, handbrake: false }); v.output(o); m = Math.max(m, o[0]); } check(m > 100, "in reverse up to " + m.toFixed(0) + " hp"); }
// Where the maker's own rpm for peak power is known (hpAt in js/rigs.js) the curve peaks there, and it never peaks far below where it could.
{ const { curveOf } = await import("../js/powertrain.js"), { engineOf, SWAPS } = await import("../js/rigs.js");
  for (const [n, e] of [...Object.keys(RIG).map(id => [id, engineOf(RIG[id], [])]), ...SWAPS.map(s => [s.id, engineOf(RIG.humvee, ["eng-" + s.id])])]) if (e.hpAt) {
    const c = curveOf(e); let top = 0, at = 0; for (let x = 0.1; x <= 1.0001; x += 0.005) if (c.pn(x) > top + 1e-4) { top = c.pn(x); at = x; }
    check(Math.abs(at * e.red - e.hpAt) < e.red * 0.035 && Math.abs(c.xP * e.red - e.hpAt) < 1 && top > 0.998, `${n.padEnd(20)} peak power at ${Math.round(at * e.red)} rpm (real ${e.hpAt}), redline ${e.red}`); } }
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("Engine output check passed.");
