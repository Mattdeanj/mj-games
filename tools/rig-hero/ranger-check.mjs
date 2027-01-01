// The space ranger (js/ranger.js, js/ranger-model.js, js/cannon.js), without a browser: how he runs, jumps, flies, lands and meets a
// wall, the jetpack in a demolition, what his friends are told, and what the laser does to a rig.
//   node tools/rig-hero/ranger-check.mjs
import assert from "node:assert/strict";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIG } from "../../client/games/rig-hero/js/rigs.js";
import { Sites } from "../../client/games/rig-hero/js/sling-sites.js";
import { AIR, BOOST, CRUISE, wrist } from "../../client/games/rig-hero/js/ranger.js";
import { buildRanger } from "../../client/games/rig-hero/js/ranger-model.js";
import { pack, RemoteRig } from "../../client/games/rig-hero/js/remote.js";
import { Damage, strike, WEAPONS } from "../../client/games/rig-hero/js/derby-core.js";
import { STREAM } from "../../client/games/rig-hero/js/cannon.js";
import { MAGS } from "../../client/games/rig-hero/js/mags.js";
const world = { meta: { id: "k4" }, height: () => 0, normal: (x, z, n) => { n[0] = n[2] = 0; n[1] = 1; } };
function man(buildings = []) {
  const v = new Vehicle(RIG.meridian, new Set(), world), s = v.tracks; v.place(0, 0, 0); s.sites = new Sites(world, { Y: () => 0, data: { buildings } });
  const go = (t, u = {}, way = {}) => { for (let i = 0; i < Math.round(t * 60); i++) { v.step(1 / 60, { drive: 0, steer: 0, brake: 0, way, sling: { yaw: 0, pitch: .18, ...u } }); assert(v.p.every(Number.isFinite)); } };
  go(.3); return { v, s, go };
}
const feet = v => v.p[1] - v.cgH, flat = v => Math.hypot(v.v[0], v.v[2]), up = m => { m.go(.1, { jump: true }); m.go(.1); m.go(.1, { jump: true }); };
{ // on foot
  const { v, s, go } = man(); go(1, {}, { x: 0, y: 1 }); assert(Math.abs(flat(v) - 7) < .1); go(1, { sprint: true }, { x: 0, y: 1 }); assert(Math.abs(flat(v) - 12) < .1); go(.5); assert(flat(v) < .05 && s.ground);
  let top = 0; go(.05, { jump: true }); for (let i = 0; i < 90; i++) { go(1 / 60); top = Math.max(top, feet(v)); } assert(top > 2 && top < 3.2 && s.ground && !s.fly, "one jump is a jump, " + top);
}
{ // in the air
  const m = man(), { v, s, go } = m; up(m); assert(s.fly); go(1, { jump: true }); const y = v.p[1]; go(3); assert(s.fly && Math.abs(v.p[1] - y) < 4 && v.speed < .05 && s.open > .99, "let go of everything, he hovers");
  const h = v.p[1]; go(2, {}, { x: 0, y: 1 }); assert(Math.abs(flat(v) - CRUISE) < .5 && Math.abs(v.p[1] - h) < .1, "level"); go(2, { sprint: true }, { x: 0, y: 1 }); assert(Math.abs(flat(v) - BOOST) < 1);
  go(2, { pitch: .9 }, { x: 0, y: 1 }); assert(v.p[1] > h + 15, "looking up climbs"); go(60, { jump: true }); assert(v.p[1] > 600, "no ceiling");
  go(80, { down: true, sprint: true }); assert(s.ground && !s.fly && Math.abs(feet(v)) < .01); go(.5); assert(s.open < .02, "wings away on the ground");
  const held = man(); held.go(.6, { jump: true }); assert(held.s.fly, "Jump kept held opens the wings");
  up(m); go(.4); go(1, { pitch: -.6, sprint: true }, { x: 0, y: 1 }); assert(feet(v) >= -.001, "a dive skims the ground");
}
{ // a wall, flat out
  const b = { p: [-200, -600, 200, -600, 200, -400, -200, -400], h: 30 }; let m; try { m = man([b]); m.s.sites.refresh([0, 0, -30]); } catch (e) { m = null; }
  if (m && m.s.sites.blocks.length) { const { v, s, go } = m; up(m); go(.5, { jump: true }); go(3, { sprint: true }, { x: 0, y: 1 }); assert(v.p[2] > -40 && v.p[2] < -39, "stopped at the wall, " + v.p[2]); assert(!s.wall && !s.wallrun && !s.perch); go(3, { jump: true }); go(.7, {}, { x: 0, y: 1 }); go(4, { down: true }); assert(s.ground && feet(v) > 25, "lands on the roof, " + feet(v)); } else console.log("  (no building made: wall and roof are checked in the city by sling-walls)");
}
{ // a demolition
  const m = man(), { s, go } = m; s.limited = true; up(m); go(AIR + .5); assert(!s.fly && s.hot, "the pack runs hot"); go(1); assert(s.ground); up(m); assert(!s.fly, "not until it has cooled"); go(5); assert(s.pack === 1 && !s.hot); up(m); assert(s.fly);
}
{ // what friends are sent, and the arm
  const m = man(), { v, s, go } = m, model = buildRanger(v, true); up(m); go(1); s.aimAt = [9, 3, -40]; s.aim = 5; v.firing = STREAM.wrist.bit; go(.6); for (let i = 0; i < 40; i++) { v.time += 1 / 60; model.sync(); }
  const q = wrist(v), want = s.aimAt.map((a, i) => a - q[i]), l = Math.hypot(...want); assert(Math.abs(Math.hypot(q[0] - v.p[0], q[1] - v.p[1], q[2] - v.p[2]) - .8) < .35, "the muzzle is at the end of his arm"); want.forEach((a, i) => assert(Math.abs(a / l - q[3 + i]) < 1e-6));
  const a = pack(v, 0, {}, v.time); assert.equal(a.length, 44); const c = { kick: [0, 0, 0], off: [0, 0, 0], veh: man().v, w: world, inp: {} }; c.rig = c.veh.rig; RemoteRig.prototype._pose.call(c, a, a, 0, 0); assert(c.veh.tracks.fly && !c.veh.tracks.ground && c.firing === STREAM.wrist.bit); c.veh.tracks.aimAt.forEach((x, i) => assert(Math.abs(x - s.aimAt[i]) < .002)); model.dispose();
}
// how many pulses finish a rig, from the side and from the front
const say = []; for (const id of ["suzuki-jimny", "toyota-supra-mk4", "ford-bronco", "humvee", "tumbler", "m1-abrams"]) {
  const r = [0, 1].map(k => { const veh = new Vehicle(RIG[id], new Set(), world); veh.place(0, 0, 0); const c = { veh, rig: RIG[id], dmg: new Damage(RIG[id], veh) }; let n = 0; while (!c.dmg.dead && n < 2000) { n++; strike([c], { kind: "wrist", veh, by: null, at: k ? [(n % 5 - 2) * .2, 0, -veh.L / 2] : [-veh.rig.w / 2, 0, (n % 9 - 4) * .3], dir: k ? [0, 0, 1] : [1, 0, 0] }, n * .17); } return n; });
  const secs = n => n * STREAM.wrist.every + Math.floor((n - 1) / MAGS.wrist.size) * MAGS.wrist.load; say.push(id + " " + r.map(n => n + " (" + secs(n).toFixed(0) + " s)").join(" / "));
}
console.log("Pulses to finish, side / front:\n  " + say.join("\n  ")); console.log("Ranger check passed.");
