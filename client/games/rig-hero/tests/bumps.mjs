// Clipping something solid: a wall, a rail, a tree. The nose must swing away from it, and a brush must not end the drive.
//   node tests/bumps.mjs [rig,rig]
import { loadWorld, makeRig } from "./harness.mjs";
import { ASPHALT, DIRT } from "../js/surfaces.js";
import { RIG } from "../js/rigs.js";
// (the game itself is loaded for its own code: it wants these two to exist, nothing here draws)
globalThis.Node ??= class { get textContent() { return ""; } set textContent(_) {} }; globalThis.Element ??= class { get className() { return ""; } set className(_) {} };
const { City } = await import("../js/city.js"), { Game } = await import("../js/game.js");
const MPH = 0.447, w = await loadWorld("p1"), rigs = (process.argv[2] || "jeep-wrangler-jl,ford-f150-raptor-r,porsche-gt3-rs").split(",");
const flat = surf => Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
// Drive at it, foot part down, hands off the wheel. The speed as it touches, a second and 2.5 s after, how far the nose has turned
// (degrees, plus to the right; everything here stands on the right) and whether it is still upright.
function run(id, surf, mph, angle, solid) {
  w.restore(); const v = makeRig(flat(surf), id, [], 0), a = angle / 57.3; v.place(0, 0, a); v.setTC(RIG[id].awd === false ? "2H" : "4H"); v.v[0] = Math.sin(a) * mph * MPH; v.v[2] = -Math.cos(a) * mph * MPH; for (const q of v.wheels) q.w = mph * MPH / v.r;
  const hit = solid(v, RIG[id]); let t = -1, at = 0, one = 0, turn = 0;
  for (let i = 0; i < 300 && t < 2.5; i++) {
    const sp = v.speed, x = v.v[0], z = v.v[2]; v.step(1 / 60, { drive: 0.6, brake: 0, steer: 0, reverse: false, handbrake: false }); const x1 = v.v[0], z1 = v.v[2]; hit();
    if (t < 0 && (x1 !== v.v[0] || z1 !== v.v[2])) { t = 0; at = sp; } else if (t >= 0) { t += 1 / 60; if (t < 1) one = v.speed; const d = (v.heading() - a) * 57.3; turn = ((d + 540) % 360) - 180; }
  }
  return { at: at / MPH, one: one / MPH, end: v.speed / MPH, turn, up: v.upY > 0.5 };
}
const wall = (v, rig) => { const c = Object.create(City.prototype), seg = [3, 50, 3, -400, -1, 0, 50]; c.grid = { get: () => ({ seg, dot: [] }) }; c.traffic = null; return () => c.collide(v, rig.w * 0.55); };
const tree = off => (v, rig) => { const g = Object.create(Game.prototype); let n = 0; g.veh = v; g.rig = rig; g.world = { trees: new Map([[1, [off, -14, 0.2, 7]]]), near: { get: () => n++ ? 0 : 1 }, NS: 1 }; return () => { n = 0; g._trees(); }; };
let bad = 0;
const say = (ok, what, r) => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${r.at.toFixed(0)} mph, ${r.one.toFixed(0)} a second on, ${r.end.toFixed(0)} after 2.5 s, nose turned ${r.turn.toFixed(0)}`); };
for (const id of rigs) {
  for (const [deg, keep] of [[5, 0.9], [12, 0.8], [25, 0.6]]) for (const mph of [25, 45]) { const r = run(id, ASPHALT, mph, deg, wall); say(r.one > r.at * keep && r.turn < 0 && r.turn > -deg - 15 && r.up, `${id} wall at ${deg} degrees`, r); }
  for (const off of [0.8, 1.1]) for (const mph of [20, 35]) { const r = run(id, DIRT, mph, 0, tree(Math.min(off, RIG[id].w * 0.55))); say(r.turn < 0 && r.turn > -90 && r.end > r.at * 0.5 && r.up, `${id} tree ${off} m to the right`, r); }
}
// The game looks at the walls once a frame, not once a step: at 30 and 20 frames a second a fast rig moves a metre or two between
// looks, and must still not come out of the far side of a wall it drove straight at.
for (const id of ["jeep-wrangler-jl", "tesla-roadster"]) for (const per of [2, 3]) {
  let through = 0, n = 0;
  for (const deg of [90, 60]) for (const mph of [30, 60, 100, 160]) for (let off = 0; off < 6; off++) {
    w.restore(); const v = makeRig(flat(ASPHALT), id, [], 0), a = deg / 57.3; v.place(-30 - off * 0.37, 0, a); v.setTC(RIG[id].awd === false ? "2H" : "4H"); v.v[0] = Math.sin(a) * mph * MPH; v.v[2] = -Math.cos(a) * mph * MPH; for (const q of v.wheels) q.w = mph * MPH / v.r;
    const c = Object.create(City.prototype); c.grid = { get: () => ({ seg: [3, 400, 3, -400, -1, 0, 50], dot: [] }) }; c.traffic = null; c.t = 0;
    for (let i = 0; i < 240; i++) { v.step(1 / 60, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); if (i % per === per - 1) { c.collide(v, RIG[id].w * 0.55); c.t += per / 60; } }
    n++; if (v.p[0] > 4) through++;
  }
  if (through) bad++; console.log(`${through ? "FAIL" : "ok  "} ${id} straight at a wall, looked at every ${per} steps: through it ${through} times of ${n}`);
}
// Trees and posts have no far side to catch a rig with, so the game looks at them (and the walls) every step: straight at one, whatever
// the speed, it must not come out behind. (Once a drawn frame, at 20 frames a second, a rig went through from 80 mph.)
for (const id of ["jeep-wrangler-jl", "tesla-roadster"]) for (const kind of ["tree", "post"]) {
  let through = 0, n = 0;
  for (const mph of [30, 60, 100, 160]) for (const off of [0, 0.1, 0.3]) for (let ph = 0; ph < 4; ph++) {
    w.restore(); const v = makeRig(flat(ASPHALT), id, [], 0); v.place(0, ph * 0.3, 0); v.setTC("4H"); v.v[2] = -mph * MPH; for (const q of v.wheels) q.w = mph * MPH / v.r;
    const c = Object.create(City.prototype); c.grid = { get: () => ({ seg: [], dot: [off, -14, 0.12, 8] }) }; c.traffic = null; c.t = 0;
    const hit = kind === "tree" ? tree(off)(v, RIG[id]) : () => { c.collide(v, RIG[id].w * 0.55); c.t += 1 / 60; }; let x = null;
    for (let i = 0; i < 240; i++) { v.step(1 / 60, { drive: 0.3, brake: 0, steer: 0, reverse: false, handbrake: false }); hit(); if (x === null && v.p[2] < -14) x = Math.abs(v.p[0] - off); }
    n++; if (x !== null && x < RIG[id].w * 0.4) through++;
  }
  if (through) bad++; console.log(`${through ? "FAIL" : "ok  "} ${id} straight at a ${kind}, up to 160 mph: through it ${through} times of ${n}`);
}
// A rig in the air over a tree goes over it: the trunk is as tall as the tree (7 m here), not as tall as the sky.
// Carried dead level over a tree standing right on its line, at each height: is it pushed aside?
for (const [y, hits] of [[0.6, true], [5, true], [9, false], [25, false]]) {
  const v = makeRig(flat(DIRT), "tesla-roadster", [], 0), g = Object.create(Game.prototype); let n = 0; v.place(0, 0, 0); g.veh = v; g.rig = RIG["tesla-roadster"]; g.world = { trees: new Map([[1, [0.3, -14, 0.2, 7]]]), near: { get: () => n++ ? 0 : 1 }, NS: 1 };
  let moved = 0; for (let z = 0; z > -28; z -= 0.2) { v.p[0] = 0; v.p[1] = y + 1.2; v.p[2] = z; n = 0; g._trees(); moved = Math.max(moved, Math.abs(v.p[0])); }
  const ok = (moved > 0.01) === hits; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} a rig ${y} m up over a 7 m tree ${moved > 0.01 ? "hits it" : "goes over it"}`);
}
if (bad) process.exit(1); console.log("Bump check passed.");
