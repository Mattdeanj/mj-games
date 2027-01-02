// node tests/nose.mjs : an animal goes where the stick points, nose first, and its keys are not lost (js/nose.js, js/beasts.js). No browser. Prints "Nose first check passed."
import { Vehicle } from "../js/physics.js";
import { World } from "../js/world.js";
import { RIG } from "../js/rigs.js";
import { BEASTS } from "../js/beast-data.js";
import { nose } from "../js/nose.js";
import { DIRT, ASPHALT } from "../js/surfaces.js";
let bad = 0; const check = (name, ok, detail) => { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + detail + ")"); if (!ok) bad++; }, P = World.prototype, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const world = surf => { const w = { boards: [], waters: [], sea: null, wl: null, ruts: new Map(), rutN: 0, _rb: null, _rbk: -1, rutAt: P.rutAt, _rutSet: P._rutSet, press: P.press, fill: P.fill, height: () => 0, ground: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => surf, tread: () => 1, board: () => false, waterDepth: () => 0 }; return w; };
const make = (id, s = DIRT, x = 0, z = 0, hd = 0) => { const v = new Vehicle(RIG[id], [], world(s)); v.place(x, z, hd); v.keep = {}; go(v, 1.5, 0, 0); return v; };
function go(v, secs, way, m, each) { for (let t = 0; t < secs; t += 1 / 60) { const T = v.tool, q = nose(v, way, m, v.keep, T.square()); v.step(1 / 60, { brake: 0, steer: 0, reverse: false, handbrake: false, ...q }); T.step(1 / 60); if (each && each(t) === false) return t; } return secs; }
// the seconds to be off the other way after the stick is pulled right back at a run, and to come round a quarter; how far it may slip sideways while it does, rad
const WANT = { "t-rex": [3.6, 2], utahraptor: [2, 1.3], hippo: [3, 1.8], crocodile: [3, 1.7], tamarack: [3.8, 2.2], caldera: [4.2, 2.6], undertow: [4.4, 2.6], princess: [2.4, 1.5], cowboy: [2.4, 1.5] }, SLIP = 0.45, ONLY = process.argv[2];
for (const id of Object.keys(BEASTS)) {
  if (ONLY && ONLY !== id) continue; const W = WANT[id], n = RIG[id].name;
  for (const [what, a, t0] of [["a quarter round", Math.PI / 2, W[1]], ["right about", Math.PI, W[0]]]) {
    const v = make(id); go(v, 5, 0, 1); const top = v.speed, z = v.p[2]; let slip = 0, up = 1, back = 0, last = 0, turned = 0;
    const t = go(v, 8, a, 1, () => { const sp = Math.hypot(v.v[0], v.v[2]); up = Math.min(up, v.upY); if (sp > 1.5) slip = Math.max(slip, Math.abs(wrap(Math.atan2(v.v[0], -v.v[2]) - v.heading()))); const o = wrap(v.heading() - a); turned = Math.abs(o); return turned > 0.3; }), far = z - v.p[2];
    go(v, 2, a, 1); const way = Math.abs(wrap(Math.atan2(v.v[0], -v.v[2]) - a));
    check(n + " at a run turns " + what + ", nose first", t < t0 && slip < SLIP && up > 0.85 && way < 0.15 && v.speed > top * 0.6, t.toFixed(1) + " s, up to " + (slip * 57.3).toFixed(0) + " deg of slip, ran on " + far.toFixed(1) + " m, then " + (v.speed * 2.237).toFixed(0) + " of " + (top * 2.237).toFixed(0) + " mph, upright " + up.toFixed(2));
  }
  { const v = make(id, ASPHALT); let x = 0; go(v, 4, 0, 1); go(v, 6, 0, 1, t => { x = Math.max(x, Math.abs(v.p[0])); }); check(n + " runs straight", x < 0.4, x.toFixed(2) + " m off its line"); }
  { const v = make(id), T = v.tool, M = T.moves[0], begin = T._begin; let n1 = 0, asked = -1; T._begin = function (i) { n1++; return begin.call(this, i); }; T.press(M.id); const all = M.T + M.wait + 1; go(v, all, 0, 0, t => { if (asked < 0 && !T.act && T.cool[0] < 0.4 || asked < 0 && t > M.T + M.wait) { asked = t; T.press(M.id); } }); check(n + ": a key pressed a moment too early still counts", n1 === 2, "pressed again at " + asked.toFixed(2) + " s, done " + n1 + " times"); }
  { const v = make(id), T = v.tool, near = { p: [6, 1, -4], v: [0, 0, 0], rig: RIG.bronco }; T.aim = [6, 1, -4, near]; const before = v.heading(); T.press(T.moves[0].id); go(v, 0.25, 0, 0); const mid = v.heading() - before; check(n + " turns to what it goes for", mid > 0.03, (mid * 57.3).toFixed(0) + " deg in a quarter of a second"); }
}
console.log(bad ? bad + " failed" : "Nose first check passed."); process.exit(bad ? 1 : 0);
