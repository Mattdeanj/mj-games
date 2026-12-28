// The Damage switch's rules, with no browser (js/harm.js): driving a trail breaks nothing, hard hits break the right things,
// heavier and armored rigs come off better, and the order, the time and the result of a repair.
//   node client/games/rig-hero/tests/harm.mjs        ("Damage rules check passed.")
import assert from "node:assert/strict";
import { loadWorld, makeRig } from "./harness.mjs";
import { Racer } from "../js/race-core.js";
import { RIG } from "../js/rigs.js";
import { Damage } from "../js/derby-core.js";
import { Hurt, jobsOf, drives, walk } from "../js/harm.js";
import { touch } from "../js/contact.js";

const show = D => `engine ${D.engine.toFixed(0)} gearbox ${D.gearbox.toFixed(0)} radiator ${D.rad.toFixed(0)} wheels ${D.wheels.map(Math.round).join("/")} steer ${D.steer.toFixed(0)} sides ${Object.values(D.side).map(Math.round).join("/")} ${D.faults.join("; ")}`;
const carry = v => { const D = new Damage(v.rig, v), c = { dmg: D, veh: v, rig: v.rig, marks: [], told() {}, arms: false }; c.mendWheel = i => { D.wheels[i] = 100; v.wheels[i].flat = v.wheels[i].gone = false; }; v.harm = c.hurt = new Hurt({ live: true, felt() {}, who: o => o.harm ? o.harm.c : null }, c); return c; };

// 1. A quick driver over real trails: scuffs at most.
for (const [id, rig, dist] of [["t34", "jeep-wrangler-jl", 2500], ["t38", "toyota-older", 2500], ["k6", "porsche-gt3-rs", 2500]]) {
  const w = await loadWorld(id), R = new Racer(w, RIG[rig], ["air-lockers"], "hard", { seed: 3 }), c = carry(R.veh), D = c.dmg; R.stand(3, 0);
  for (let t = 0; t < 700 && R.s < Math.min(dist, w.length - 8); t += 1 / 60) { R.step(1 / 60, t + 4); R.veh.events.length = 0; }
  console.log(id, rig, R.s.toFixed(0) + " m:", show(D)); assert.ok(!D.dead && !D.faults.length && D.engine > 70 && D.gearbox > 60, "driving a trail breaks nothing: " + show(D));
}

const w = await loadWorld("k4"), CX = 0, CZ = 0;      // the arena's floor: flat
const put = (id, gear = []) => { const v = makeRig(w, id, gear, 0); v.place(CX, CZ, 0); for (let i = 0; i < 60; i++) v.step(1 / 60, { drive: 0, brake: 1, steer: 0 }); v.events.length = 0; return carry(v); };
// 2. Into a wall, nose first, at a walk, at 30 and at 60 mph.
const wall = (id, mph, gear) => { const c = put(id, gear), v = c.veh; v.v[2] = -mph * 0.447; v.bump(0, -v.L / 2, 0, 1, 0.18, 0.3); return c; };
{ const a = wall("ford-bronco", 4), b = wall("ford-bronco", 30), d = wall("ford-bronco", 62), T = wall("tumbler", 30); for (const [n, c] of [["4 mph", a], ["30 mph", b], ["62 mph", d], ["Tumbler, 30 mph", T]]) console.log("wall,", n + ":", show(c.dmg));
  assert.ok(a.dmg.taken < 3 && !a.dmg.faults.length, "a nudge is a scuff"); assert.ok(b.dmg.side.front < 80 && b.dmg.side.rear > 114 && !b.dmg.dead && drives(b.dmg), "30 mph: the front is hurt, and it drives on"); assert.ok(d.dmg.side.front <= 0 && d.dmg.engine < 70 && d.dmg.faults.length, "62 mph: something fails"); assert.ok(T.dmg.taken < b.dmg.taken * 0.5, "armor counts"); }
// 3. Two rigs meet: the light one is hurt more, and both know who it was with.
{ const a = put("unimog"), b = put("dune-buggy"); b.veh.place(CX, CZ - (a.veh.L + b.veh.L) / 2 - 0.3, 0); a.veh.v[2] = -12; for (let k = 0; k < 60 && !touch(a.veh, b.veh); k++) a.veh.p[2] -= 0.02; console.log("Unimog into a buggy:", a.dmg.taken.toFixed(0), "and", b.dmg.taken.toFixed(0)); assert.ok(b.dmg.taken > a.dmg.taken * 2 && b.dmg.side.rear < 115); const n = b.dmg.taken; touch(a.veh, b.veh); assert.equal(b.dmg.taken, n, "one crash is counted once"); }
// 4. Falls: a small jump is fine, a very big one is not, and long travel helps.
{ const drop = (id, h) => { const c = put(id), v = c.veh; v.p[1] += h; for (let i = 0; i < 180; i++) v.step(1 / 60, { drive: 0, brake: 0, steer: 0 }); return c.dmg; }; const r = {}; for (const id of ["jeep-wrangler-jl", "porsche-gt3-rs"]) for (const h of [0.6, 2, 6, 14]) { const D = r[id + h] = drop(id, h); console.log(id, "dropped", h, "m:", show(D)); }
  assert.ok(r["jeep-wrangler-jl0.6"].taken < 1, "a step down is nothing"); assert.ok(!r["jeep-wrangler-jl2"].faults.length, "two metres is taken"); assert.ok(r["jeep-wrangler-jl6"].taken > r["jeep-wrangler-jl2"].taken * 1.5 && !r["jeep-wrangler-jl6"].dead); assert.ok(r["jeep-wrangler-jl14"].faults.length, "fourteen are not"); }
// 5. Rock under it: the gearbox and the oil, and skid plates are for that.
{ const a = put("jeep-wrangler-jl"), b = put("jeep-wrangler-jl", ["skid-plates"]); for (const c of [a, b]) for (let k = 0; k < 4; k++) { c.veh.time += 2; c.hurt.ground("belly", 6, 0, -0.5, -0.4, 0, 1, 0); } console.log("belly on rock:", show(a.dmg), "| with skid plates:", show(b.dmg)); assert.ok(a.dmg.gearbox < 75 && b.dmg.gearbox > 85); }
// 6. A repair: the worst first, panels and bodywork last, and it drives before it is pretty.
{ const c = put("ford-bronco"), D = c.dmg, v = c.veh; for (let k = 0; k < 4; k++) { v.time += 2; v.v[2] = -20; v.bump(0, -v.L / 2, 0, 1, 0.18, 0.3); } D.wheel(0, 200, null); D.wheel(3, 60, null); D.bend(40, 1); D.kill("Engine dead"); const lock = v.rearLock; assert.ok(!drives(D));
  const jobs = jobsOf(c), ids = jobs.map(j => j.id); let t = 1.2, at = null, was = [-(v.rig.w / 2 + 0.5), -0.1]; console.log("jobs:", jobs.map(j => j.name + " " + j.secs.toFixed(1)).join(", "));
  assert.deepEqual([...new Set(ids)], ["engine", "radiator", "gearbox", "wheel", "steering", "tire", "panel", "body"].filter(i => ids.includes(i)), "the worst first, the body last"); assert.ok(ids.includes("panel") && ids[ids.length - 1] === "body");
  for (const j of jobs) { const s = walk(c, was, j.stand); was = j.stand; t += s + j.secs; const out = Math.abs(j.stand[0]) > v.rig.w / 2 + 0.2 || Math.abs(j.stand[1]) > v.L / 2 + 0.2; assert.ok(out, j.name + " is worked on from beside the rig"); j.set(0.5); j.set(1); j.done(); if (D.dead && D.engine >= 45 && D.gearbox >= 45 && D.lost < 3) D.dead = ""; if (at == null && drives(D)) at = [j.id, t]; }
  console.log("drivable after", at[1].toFixed(0) + " s, done after", t.toFixed(0) + " s"); assert.ok(at[1] < t * 0.6, "it drives well before it is finished"); assert.ok(t > 10 && t < 45); assert.equal(jobsOf(c).filter(j => j.id !== "body").length, 0, "nothing left to do"); assert.deepEqual([D.engine, D.gearbox, D.rad, D.bias, ...D.wheels], [100, 100, 100, 0, 100, 100, 100, 100]); }
console.log("Damage rules check passed.");
