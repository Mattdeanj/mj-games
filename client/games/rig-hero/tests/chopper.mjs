// How the helicopter flies, with no browser: hovers, runs, stops, climbs, lands, keeps off the ground along a trail and under a derby's ceiling.
//   node client/games/rig-hero/tests/chopper.mjs
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";

const bad = [], ok = (name, yes, what) => { console.log((yes ? "ok   " : "FAIL ") + name + (what ? ": " + what : "")); if (!yes) bad.push(name); };
const R = RIG.apache, fresh = w => new Vehicle(R, new Set(), w), H = 1 / 60, one = x => x.toFixed(2);
const go = (v, s, fly, each, more = {}) => { for (let t = 0; t < s; t += H) { v.step(H, { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, fly: typeof fly === "function" ? fly(t) : fly, ...more }); v.events.length = 0; if (each) each(t); } };
const still = { x: 0, z: 0, up: 0 }, gap = v => v.p[1] - v.cgH - v.world.height(v.p[0], v.p[2]), speed = v => Math.hypot(v.v[0], v.v[2]), lean = v => Math.acos(Math.min(1, v.m[4])) * 57.3;

{ // the derby's floor is flat: the plain things first
  const w = await loadWorld("k4"), v = fresh(w), C = v.tracks; v.place(0, 0, 0); go(v, 2, still);
  ok("stands on its wheels", !C.up && Math.abs(gap(v)) < 0.12 && lean(v) < 5, one(gap(v)) + " m, leaning " + one(lean(v)));
  go(v, 3, { x: 0, z: 0, up: 1 }); go(v, 3, still); const y = v.p[1]; go(v, 10, still); ok("hovers when let go", C.up && Math.abs(v.p[1] - y) < 0.3 && speed(v) < 0.2, one(gap(v)) + " m up, drifts " + one(speed(v)) + " m/s");
  let far = 0, x0 = v.p[0], t1 = 0; go(v, 4, { x: 0.3, z: 0, up: 0, face: 0 }, () => far = Math.max(far, lean(v))); const s0 = speed(v), at = v.p.slice(); go(v, 6, { ...still, face: 0 }, t => { if (!t1 && speed(v) < 0.5) t1 = t; });
  ok("goes sideways with its nose ahead", v.p[0] - x0 > 40 && Math.abs(v.heading()) < 0.1, one(s0) + " m/s, leaning up to " + one(far)); ok("and stops by itself", speed(v) < 0.4, "from " + one(s0) + " in " + one(t1) + " s, " + one(Math.hypot(v.p[0] - at[0], v.p[2] - at[2])) + " m");
  let turned = 0; go(v, 6, { ...still, face: 3 }, t => { if (!turned && Math.abs(v.heading() - 3) < 0.05) turned = t; }); ok("turns to where it is pointed", turned > 0.5 && turned < 3, one(turned) + " s for 172 degrees");
  go(v, 20, { x: 0, z: 0, up: -1 }); ok("lands with Down held", !C.up && gap(v) < 0.15 && v.damage < 1, one(gap(v)) + " m, damage " + one(v.damage));
  C.cap = 7; go(v, 6, { x: 0, z: 0, up: 1 }); const top = gap(v); go(v, 3, still); ok("a derby's ceiling holds", top < 7.4 && gap(v) > 6 && gap(v) < 7.3, one(top) + " m with Up held"); C.cap = Infinity;
  go(v, 5, { x: 0, z: 0, up: 1 }); const h0 = gap(v); v.tq = 0; let hit = 0; for (let t = 0; t < 15; t += H) { const vy = v.v[1]; v.step(H, { drive: 0, brake: 0, steer: 0, fly: still }); if (!hit && gap(v) < 0.3) hit = -vy; } ok("comes down turning with its engine dead", hit > 3 && hit < 12 && gap(v) < 0.4, "from " + one(h0) + " m at " + one(hit) + " m/s");
}
{ // a driver with pedals (a rival, a friend's report, Kid controls)
  const w = await loadWorld("k4"), v = fresh(w); v.place(0, 0, 0); go(v, 5, undefined, null, { drive: 0.5 }); const s = v.fwdSpeed, g = gap(v); go(v, 5, undefined, null, { drive: 0, brake: 1 }); ok("flies on a gas pedal", s > 8 && g > 2 && g < 4.6, one(s) + " m/s at " + one(g) + " m"); ok("stops on the brake", speed(v) < 0.5, one(speed(v)));
}
for (const [id, pace] of [["t34", 12], ["k6", 30], ["k1", 20]]) { // along a trail, low, with nobody minding the height: it must not touch the ground
  const w = await loadWorld(id), v = fresh(w), o = {}; w.pathAt(6, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); let i = -1, low = 99, high = 0, t0 = performance.now(), n = 0; go(v, 1.5, { ...still, up: 0.4 }); go(v, 2, still);
  go(v, 90, () => { i = w.nearestOnPath(v.p[0], v.p[2], i); w.pathAt(w.ns + pace * 1.1, o); const dx = o.x - v.p[0], dz = o.z - v.p[2], l = Math.hypot(dx, dz) || 1, k = pace / R.vmax; return { x: dx / l * k, z: dz / l * k, up: 0, face: Math.atan2(dx, -dz) }; }, () => { n++; const g = gap(v); low = Math.min(low, g); high = Math.max(high, g); });
  ok(id + ": follows the ground at " + (pace * 2.237).toFixed(0) + " mph", low > 0.3 && v.damage < 1, "room from " + one(low) + " to " + one(high) + " m, " + w.ns.toFixed(0) + " m along, damage " + one(v.damage) + ", " + ((performance.now() - t0) / n).toFixed(2) + " ms a step");
}
{ // flat out, and up over a mountain: no ceiling
  const w = await loadWorld("k6"), v = fresh(w); w.pathAt(6, v.o = {}); v.place(v.o.x, v.o.z, 0); go(v, 60, { x: 0, z: 0, up: 1 }); ok("no ceiling", gap(v) > 480, one(gap(v)) + " m in a minute"); const h = v.heading(); go(v, 25, { x: Math.sin(h), z: -Math.cos(h), up: 0, face: h }); ok("flat out", speed(v) > 72 && speed(v) < 84, (speed(v) * 2.237).toFixed(0) + " mph, leaning " + one(lean(v)));
}
console.log(bad.length ? "FAILED: " + bad.join(", ") : "Chopper check passed."); process.exit(bad.length ? 1 : 0);
