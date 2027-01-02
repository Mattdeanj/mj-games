// node tests/basics.mjs [rig,rig] : the physics every rig in every menu has to get right before anything is tuned on top of it.
// Each rig in the garage, as it comes: it falls as fast as anything falls and lands on its wheels or feet in one piece; it
// stops in the same distance at 30 frames a second as at 60; a left turn is the mirror of a right one; it stands still on a
// slope with the brake on. Then what the menus add: a rig on legs comes off a ramp and lands on its feet (demolition's
// ramps, the habitat's ledges), and two rigs that meet share their speed by their weight. Ends "Basics check passed."
// (People on foot fall by their own rules, js/sling.js, and the helicopter flies: tests/character.mjs, tests/chopper.mjs.)
import { loadWorld, makeRig } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { ASPHALT, DIRT } from "../js/surfaces.js";
import { touch } from "../js/contact.js";
const DT = 1 / 60, MPH = 0.44704, G = 9.81, base = await loadWorld("p1"); let bad = 0;
const say = (ok, what) => { if (!ok) bad++; if (!ok || process.env.V) console.log((ok ? "ok   " : "FAIL ") + what); };
function ground(height = () => 0, surf = ASPHALT) {
  return Object.assign(Object.create(base), { height, ground: height, coarse: height, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false, restore() {}, meta: { ...base.meta, paved: surf === ASPHALT },
    normal(x, z, o) { const e = 0.25, dx = (height(x + e, z) - height(x - e, z)) / (2 * e), dz = (height(x, z + e) - height(x, z - e)) / (2 * e), n = Math.hypot(dx, 1, dz); o[0] = -dx / n; o[1] = 1 / n; o[2] = -dz / n; return o; } });
}
const IN = (drive = 0, brake = 0, steer = 0) => ({ drive, brake, steer, reverse: false, handbrake: false });
const rig = (w, id, x = 0, z = 0) => { const v = makeRig(w, id, [], 0); v.place(x, z, 0); return v; }, run = (v, t, f) => { for (let i = 0, n = Math.round(t / DT); i < n; i++) v.step(DT, f(i * DT)); };
const flat = ground(), slope = ground((x, z) => z * Math.tan(20 / 57.296), DIRT);
const ids = (process.argv[2] ? process.argv[2].split(",") : Object.keys(RIG)).filter(id => !RIG[id].slinger && !(RIG[id].tracks && RIG[id].tracks.rotor));
for (const id of ids) {
  // dropped from 3 m: down in the time anything takes (0.78 s), on its wheels, and not thrown back up
  { const v = rig(flat, id); run(v, 2, () => IN(0, 1)); const y0 = v.p[1]; v.p[1] += 3; let hit = 0, back = 0, up = 1;
    run(v, 5, t => { if (!hit && v.p[1] <= y0 + 0.05) hit = t; if (hit && t > hit + 0.15) back = Math.max(back, v.p[1] - y0); up = Math.min(up, v.m[4]); return IN(0, 1); });
    say(Math.abs(hit - 0.78) < 0.06 && up > 0.8 && back < (v.r > 0.7 ? 1.1 : 0.6) && v.p.every(Number.isFinite), `${id}: dropped 3 m, down in ${hit.toFixed(2)} s (0.78), thrown back up ${back.toFixed(2)} m, least upright ${up.toFixed(2)}`); }
  // the brake holds it on a 20 degree dirt slope
  { const v = rig(slope, id); run(v, 1, () => IN(0, 1)); const a = [...v.p]; run(v, 5, () => IN(0, 1)); const d = Math.hypot(v.p[0] - a[0], v.p[2] - a[2]); say(d < 0.3, `${id}: on a 20 degree slope with the brake on it moves ${d.toFixed(2)} m in 5 s`); }
  // stopping from 45 mph (or what it reaches) at 60 and at 30 frames a second
  { const stop = dt => { const v = rig(flat, id); let t = 0, top = 0; while (v.fwdSpeed < 45 * MPH && t < 14) { v.step(dt, IN(1)); t += dt; } const a = [...v.p]; t = 0; while (v.fwdSpeed > 0.2 && t < 20) { v.step(dt, IN(0, 1)); t += dt; } return Math.hypot(v.p[0] - a[0], v.p[2] - a[2]); };
    const a = stop(DT), b = stop(1 / 30); say(Math.abs(a - b) < Math.max(0.6, a * 0.08), `${id}: stops in ${a.toFixed(1)} m at 60 frames a second and ${b.toFixed(1)} m at 30`); }
  // half lock to the left and to the right
  { const turn = s => { const v = rig(flat, id); let t = 0; while (v.fwdSpeed < 25 * MPH && t < 14) { v.step(DT, IN(1)); t += DT; } const a = [...v.p]; run(v, 4, () => IN(0.3, 0, s * 0.5)); return [v.p[0] - a[0], v.p[2] - a[2]]; };
    const L = turn(-1), R = turn(1), off = Math.hypot(L[0] + R[0], L[1] - R[1]); say(off < 1, `${id}: four seconds at half lock, left against right, end ${off.toFixed(2)} m apart`); }
}
// On legs, off a ramp: a kicker 10 m long at 8, 15 and 25 degrees, at a run (5 m/s or more at its end), with and without the gas held in the air.
for (const id of ids.filter(id => RIG[id].tracks && RIG[id].tracks.legs)) {
  let least = 1, worst = ""; for (const deg of [8, 15, 25]) for (const gas of [0, 1]) { const k = Math.tan(deg / 57.296), z1 = -120, w = ground((x, z) => z < z1 && z > z1 - 10 ? (z1 - z) * k : 0, DIRT), v = rig(w, id); let t = 0;
    while (v.p[2] > z1 - 10 && t < 40) { v.step(DT, IN(1)); t += DT; if (v.m[4] < 0.5) break; } if (Math.hypot(v.v[0], v.v[2]) < 5) continue;      // (walked off the end of it: that is a fall, and a hippo that steps off a 4 m drop does go over)
    run(v, 6, () => { if (v.m[4] < least) { least = v.m[4]; worst = deg + " degrees"; } return IN(v.p[2] > z1 - 70 ? gas : 0, v.p[2] > z1 - 70 ? 0 : 1); }); }
  say(least > 0.5, `${id}: off ramps at a run it stays on its feet (least upright ${least.toFixed(2)}${least < 0.9 ? ", " + worst : ""})`);
}
// Two that meet: the one behind runs into the other, rolling free. What they carry between them after is what they carried before.
if (!process.argv[2]) for (const [a, b] of [["jeep-wrangler-jl", "ford-bronco"], ["unimog", "suzuki-jimny"], ["suzuki-jimny", "unimog"], ["grave-digger", "toyota-supra-mk4"], ["red-bull-rb1", "gmc-hummer-ev"], ["t-rex", "jeep-wrangler-jl"], ["coppersmith", "jeep-wrangler-jl"], ["batpod", "jeep-wrangler-jl"]]) {
  const me = rig(flat, a), it = rig(flat, b, 0, -30); let t = 0; run(me, 1, () => IN(0, 1)); run(it, 1, () => IN(0, 1));
  while (me.fwdSpeed < 30 * MPH && t < 12 && me.p[2] > it.p[2] + 14) { me.step(DT, IN(1)); it.step(DT, IN()); t += DT; }
  let at = -1, p0 = 0, p1 = 0; for (let i = 0; i < 240 && !(at >= 0 && i > at + 9); i++) { const pre = -me.mass * me.v[2] - it.mass * it.v[2]; me.step(DT, IN()); it.step(DT, IN()); if (touch(me, it) > 0 && at < 0) { at = i; p0 = pre; } p1 = -me.mass * me.v[2] - it.mass * it.v[2]; }
  say(at >= 0 && p1 / p0 > 0.85 && p1 / p0 < 1.08, `${a} into ${b}: ${at < 0 ? "they never met" : (p1 / p0 * 100).toFixed(0) + "% of what they carried is still there after the hit"}`);
}
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log(ids.length + " rigs. Basics check passed.");
