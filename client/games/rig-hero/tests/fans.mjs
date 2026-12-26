// node tests/fans.mjs : the Roadster's fans do their job. On a slope that curves up from the flat to a wall, with the
// fans on it climbs at part throttle (no rear thrusters); without them it does not get up even the gentlest. On the
// flat the fans must not put it on its belly. Prints "Fans check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { ASPHALT } from "../js/surfaces.js";
const w = await loadWorld("p1"); let fail = 0;
// along -z from z = -10: an arc of radius R up to `deg`, then a straight slope at that angle
const wall = (deg, R) => { const sl = Math.tan(deg / 57.3), a0 = deg / 57.3, prof = d => { if (d <= 0) return [0, 0]; const arc = R * Math.sin(a0); if (d < arc) { const th = Math.asin(d / R); return [R * (1 - Math.cos(th)), Math.tan(th)]; } return [R * (1 - Math.cos(a0)) + (d - arc) * sl, sl]; };
  return Object.assign(Object.create(w), { height: (x, z) => prof(-10 - z)[0], ground: (x, z) => prof(-10 - z)[0], coarse: (x, z) => prof(-10 - z)[0], normal: (x, z, o) => { const s = prof(-10 - z)[1], l = Math.hypot(1, s); o[0] = 0; o[1] = 1 / l; o[2] = s / l; return o; }, surface: () => ASPHALT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false }); };
const climb = (deg, R, fans, thr) => { const v = makeRig(wall(deg, R), "tesla-roadster", [], 0); v.place(0, 0, 0); v.suck = fans; let top = 0; for (let t = 0; t < 8; t += 1 / 60) { v.step(1 / 60, { drive: thr, brake: 0, steer: 0, reverse: false, handbrake: false }); top = Math.max(top, v.p[1]); } return top; };
// [degrees, radius of the curve into it, throttle, least height with the fans (m in 8 s)]
for (const [deg, R, thr, least] of [[45, 2, 0.6, 30], [60, 6, 0.6, 30], [60, 2, 0.6, 30], [75, 6, 0.6, 15], [75, 2, 0.6, 10], [85, 6, 0.95, 15]]) {
  const h = climb(deg, R, true, thr), ok = h >= least; if (!ok) fail++;
  console.log((ok ? "ok   " : "FAIL ") + "fans on, " + deg + " degrees (curve of " + R + " m), throttle " + thr + ": up " + h.toFixed(0) + " m in 8 s" + (ok ? "" : ", wanted " + least));
}
for (const [deg, R] of [[45, 6], [60, 6]]) { const h = climb(deg, R, false, 0.95), ok = h < 10; if (!ok) fail++; console.log((ok ? "ok   " : "FAIL ") + "fans off, " + deg + " degrees: stops " + h.toFixed(1) + " m up"); }
{ const flat = Object.assign(Object.create(w), { height: () => 0, ground: () => 0, coarse: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => ASPHALT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
  const sp = fans => { const v = makeRig(flat, "tesla-roadster", [], 0); v.place(0, 0, 0); v.suck = fans; for (let t = 0; t < 6; t += 1 / 60) v.step(1 / 60, { drive: 0.9, brake: 0, steer: 0, reverse: false, handbrake: false }); return [v.speed, v.damage, v.upY]; };
  const a = sp(false), b = sp(true), ok = b[0] > a[0] && !b[1] && b[2] > 0.99; if (!ok) fail++; console.log((ok ? "ok   " : "FAIL ") + "on the flat after 6 s: " + (a[0] * 2.237).toFixed(0) + " mph without the fans, " + (b[0] * 2.237).toFixed(0) + " with, no damage"); }
console.log(fail ? fail + " failed." : "Fans check passed."); process.exit(fail ? 1 : 0);
