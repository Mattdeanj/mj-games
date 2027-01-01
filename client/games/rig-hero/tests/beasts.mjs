// node tests/beasts.mjs : the animals walk, turn, climb and swim on made-up ground, no browser. Prints "Animals check passed."
import { Vehicle } from "../js/physics.js";
import { World } from "../js/world.js";
import { RIG } from "../js/rigs.js";
import { BEASTS } from "../js/beast-data.js";
import { CALLS, voice } from "../js/beast-sound.js";
import { touch } from "../js/contact.js";
import { ROCK, SAND, DIRT, MUD, SNOW, ASPHALT, ICE } from "../js/surfaces.js";
let bad = 0; const check = (name, ok, detail) => { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + detail + ")"); if (!ok) bad++; }, P = World.prototype, MPH = 2.23694;
function world(base, surf, sea = null) {
  const height = (x, z) => base(x, z) - (w.rutN ? w.rutAt(x, z) : 0);
  const w = { boards: [], waters: [], sea, wl: sea, ruts: new Map(), rutN: 0, _rb: null, _rbk: -1, rutAt: P.rutAt, _rutSet: P._rutSet, press: P.press, fill: P.fill, height, ground: height,
    normal(x, z, o, e = 0.35) { const dx = height(x + e, z) - height(x - e, z), dz = height(x, z + e) - height(x, z - e), l = Math.hypot(dx, 2 * e, dz); o[0] = -dx / l; o[1] = 2 * e / l; o[2] = -dz / l; return o; },
    surface: () => surf, tread: () => 1, board: () => false, waterDepth: (x, z, y) => sea == null ? 0 : Math.max(0, sea - (y === undefined ? height(x, z) : y)) }; return w;
}
const I = (o = {}) => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, ...o }), HOLD = I({ brake: 1, handbrake: true }), flat = s => world(() => 0, s);
const run = (v, secs, inp, each) => { for (let t = 0; t < secs; t += 1 / 60) { v.step(1 / 60, typeof inp === "function" ? inp(t) : inp); if (each && each(t) === false) return t; } return secs; };
const make = (id, w, x = 0, z = 0, hd = 0) => { const v = new Vehicle(RIG[id], [], w); v.place(x, z, hd); run(v, 1.5, HOLD); return v; };
// What each should manage: [least and most top speed, mph; steepest rock walked up, deg; the ledge it steps up, m; the seconds to turn round at most]
const WANT = { "t-rex": [22, 30, 45, 1.2, 9], utahraptor: [33, 46, 58, 0.9, 4], hippo: [15, 24, 32, 0.4, 9], crocodile: [7, 14, 32, 0.3, 9] };
const ONLY = process.argv[2];
for (const id of Object.keys(BEASTS)) { if (ONLY && ONLY !== id) continue; const W = WANT[id], n = RIG[id].name;
  { const v = make(id, flat(DIRT)), x = v.p[0], z = v.p[2]; run(v, 8, HOLD); check(n + " stands still", Math.abs(v.p[1] - v.cgH) < 0.08 && Math.hypot(v.p[0] - x, v.p[2] - z) < 0.03 && v.upY > 0.99, ((v.p[1] - v.cgH) * 100).toFixed(1) + " cm from its height"); }
  { const v = make(id, flat(DIRT)); let steps = 0, lo = 9; run(v, 2, I({ drive: 0.3 })); v.tracks.falls.length = 0; run(v, 8, I({ drive: 0.3 }), () => { steps += v.tracks.falls.length; v.tracks.falls.length = 0; lo = Math.min(lo, v.tracks.feet.filter(f => f.on).length); }); check(n + " walks", steps > 6 && lo >= v.tracks.feet.length / 2 && v.upY > 0.97, steps + " steps in 8 s at " + (v.fwdSpeed * MPH).toFixed(1) + " mph, never fewer than " + lo + " feet down"); }
  { const v = make(id, flat(ASPHALT)); const t = run(v, 20, I({ drive: 1 }), () => v.fwdSpeed * MPH < W[0]); run(v, 5, I({ drive: 1 })); const top = v.fwdSpeed * MPH; check(n + " runs", top > W[0] && top < W[1] && t < 8 && v.upY > 0.95, top.toFixed(1) + " mph flat out, " + W[0] + " mph in " + t.toFixed(1) + " s"); run(v, 4, HOLD); check(n + " stops", v.speed < 0.15, v.speed.toFixed(2) + " m/s after 4 s"); }
  { const v = make(id, flat(DIRT)); let a = 0, h = v.heading(); const t = run(v, 20, I({ steer: 1 }), () => { const q = v.heading(); a += Math.atan2(Math.sin(q - h), Math.cos(q - h)); h = q; return a < 2 * Math.PI; }); check(n + " turns round where it stands", t < W[4] && Math.hypot(v.p[0], v.p[2]) < 2, t.toFixed(1) + " s"); }
  { const g = Math.tan(W[2] / 57.3), v = make(id, world((x, z) => z < -5 ? (-5 - z) * g : 0, ROCK)); run(v, 12, I({ drive: 0.8 })); const y = v.p[1], sp = v.speed; run(v, 4, HOLD); check(n + " climbs " + W[2] + " degrees of rock, and stays", y > 6 && Math.abs(v.p[1] - y) < 1.5 && v.upY > 0.4, "up " + y.toFixed(0) + " m, " + (sp * MPH).toFixed(0) + " mph, then " + (v.p[1] - y).toFixed(2) + " m"); }
  { const v = make(id, world((x, z) => W[3] * Math.max(0, Math.min(1, (-6 - z) / 0.12)), ROCK)); run(v, 12, I({ drive: 0.4 })); check(n + " steps up a " + Math.round(W[3] * 39.4) + " in ledge", -v.p[2] > 9 && v.upY > 0.93, (-v.p[2]).toFixed(0) + " m on, upright " + v.upY.toFixed(2)); }
  { const v = make(id, world((x, z) => 0.5 * Math.sin(x * 0.9) * Math.cos(z * 0.7) + 0.2 * Math.sin(z * 2.3 + x), ROCK), 1.7, 0); let worst = 1; const t0 = performance.now(); run(v, 20, t => I({ drive: 0.5, steer: Math.sin(t) * 0.7 }), () => { worst = Math.min(worst, v.upY); }); const ms = (performance.now() - t0) / 1200; check(n + " crosses boulders", worst > 0.7 && isFinite(v.p[1]) && ms < 2.5, "most lean " + (Math.acos(worst) * 57.3).toFixed(0) + " deg, " + ms.toFixed(2) + " ms a step"); }
  for (const [what, s] of [["ice", ICE], ["mud", MUD]]) { const v = make(id, flat(s)); run(v, 8, I({ drive: 1 })); check(n + " gets along on " + what, v.fwdSpeed * MPH > W[0] * 0.35, (v.fwdSpeed * MPH).toFixed(0) + " mph"); }
  { const v = make(id, flat(DIRT)); v.w[2] = 20; v.v[1] = 6; let worst = 1, up = 0; run(v, 12, HOLD, t => { worst = Math.min(worst, v.upY); if (worst < 0.2 && !up && v.upY > 0.95) up = t; }); check(n + " knocked over, gets up", up > 0 && v.upY > 0.95, "over to " + (Math.acos(worst) * 57.3).toFixed(0) + " deg, up after " + up.toFixed(1) + " s"); }
  { const w = flat(DIRT), v = make(id, w), c = new Vehicle(RIG["jeep-wrangler-jl"], [], w); c.place(0, -14, Math.PI); let worst = 1; run(v, 5, HOLD, () => { c.step(1 / 60, I({ drive: 1 })); touch(v, c); worst = Math.min(worst, v.upY); }); check(n + " hit by a Jeep, ends on its feet", v.upY > 0.9 && isFinite(v.p[0]), "leaned " + (Math.acos(Math.max(-1, worst)) * 57.3).toFixed(0) + " deg, pushed " + Math.hypot(v.p[0], v.p[2]).toFixed(1) + " m"); }
  for (const M of BEASTS[id].moves) { const w = flat(DIRT), v = make(id, w), seen = []; v.tool.near = () => []; const ok = v.tool.go(M.id); let hi = 0; run(v, M.T + 1.5, I({ drive: 0.3 }), () => { while (v.tool.events.length) seen.push(v.tool.events.shift().e); hi = Math.max(hi, v.p[1] - v.cgH); }); check(n + ": " + M.name, ok && seen[0] === M.id + "-go" && !v.tool.act && v.upY > 0.93 && v.p.every(isFinite), seen.join(" ") + ", up " + hi.toFixed(1) + " m"); }
  { const C = CALLS[id]; for (const k of ["roar", "grunt", "pain"]) { const d = voice(C[k]), peak = d.reduce((a, x) => Math.max(a, Math.abs(x)), 0), rms = Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length); if (!(peak > 0.8 && peak <= 1 && rms > 0.08 && d.every(isFinite) && Math.abs(d[d.length - 1]) < 0.05)) check(n + "'s " + k, false, "peak " + peak.toFixed(2) + ", rms " + rms.toFixed(2)); } check(n + " has a voice", true, "roar, grunt, pain"); }
  { const { pack } = await import("../js/remote.js"), v = make(id, flat(DIRT)); v.world.meta = { id: "t1" }; v.tool.go(BEASTS[id].moves[0].id); run(v, 0.2, I({ drive: 1 })); const a = pack(v, 0, HOLD, 1); check(n + " is told to friends in numbers", a.every(Number.isFinite), a.length + " numbers"); }
}
console.log(bad ? bad + " failed" : "Animals check passed."); process.exitCode = bad ? 1 : 0;
