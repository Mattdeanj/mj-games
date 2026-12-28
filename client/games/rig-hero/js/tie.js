// Your winch line on another rig: the convoy rig, the other half of a split screen, or a friend online (owner, 2026-12-28).
// The line runs from your recovery point to theirs. Whoever is held gives way last: hold your brake and they come to you,
// let it off while they hold theirs and you go to them. The other rig feels it as a tether in its `strap2` slot
// (physics.js), so a tow strap, or a winch line of its own, can be on at the same time.
//   the convoy rig: both ends are worked out here, one tension, as in recovery jobs (js/convoy.js)
//   another driver: each browser works out the pull on its own rig from the same line, whose length goes with your
//   position reports (remote.js). What the winch can pull caps both ends.
import { WINCH_REACH, needsExtension } from "./aim.js";

const ROOM = 4.5;                  // m: a line shorter than this has nothing left to pull in
export const IN = 3.4;              // m between the two hooks: the line is all the way in
export const SNAP = 8;             // m past its length and the line comes off: one of the two was set down somewhere else
const STIFF = 120000, G = 9.81;    // N/m, as for a line to the ground
export const winchPull = (mass, double) => mass * G * (double ? 2.3 : 1.15);

// Which end of each rig faces the other: 1 the front, -1 the back.
export function ends(me, v) {
  const dx = v.p[0] - me.p[0], dz = v.p[2] - me.p[2];
  return [dx * -me.m[6] + dz * -me.m[8] >= 0 ? 1 : -1, dx * -v.m[6] + dz * -v.m[8] <= 0 ? 1 : -1];
}
// The line to rig v, ready to be put on, or a string that says why not.
export function lineTo(g, v) {
  const me = g.veh, [e1, e2] = ends(me, v), a = me.hook(e1, []), b = v.hook(e2, []), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  if (d > WINCH_REACH) return "Too far: that is " + g._len(Math.max(d, WINCH_REACH + 1.6)) + " and the line reaches " + g._len(WINCH_REACH) + ".";
  if (d < ROOM) return "Too close: the line needs room to pull. Back off to " + g._len(ROOM + 1.5) + " or more.";
  return { ax: b[0], ay: b[1], az: b[2], len: Math.max(1.5, d + 0.05), pull: true, auto: false, end: e1, far: e2, tension: 0, dist: d, stiff: STIFF, rig: true, tie: true, ext: needsExtension(d) };
}
export function tether(at, len, end, max) { return { ax: at[0], ay: at[1], az: at[2], len, end, tension: 0, stiff: STIFF, max, rig: true }; }
// How fast the far end b (on rig v) comes towards this end a: what the line's damping needs to know about it.
export function closing(v, a, b) { const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1; return -(v.v[0] * (a[0] - b[0]) + v.v[1] * (a[1] - b[1]) + v.v[2] * (a[2] - b[2])) / d; }
export const gapOf = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// A computer's driver on the end of a line: off the brakes, steering the way it is being pulled and helping a little.
export function towed(v, st) {
  const fwd = st.end > 0;                          // pulled by the nose: forwards; by the tail: backwards
  let err = Math.atan2(st.ax - v.p[0], -(st.az - v.p[2])) - v.heading() - (fwd ? 0 : Math.PI); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
  const help = st.tension > 500 ? 0.18 : 0;
  return { drive: fwd ? help : -help, brake: 0, steer: Math.max(-1, Math.min(1, err * 1.6 * (fwd ? 1 : -1))), reverse: !fwd, handbrake: false };
}
// The line is all the way in. It stays on and holds, as a winch does: come off by itself on a climb, it would let the rig
// that was just pulled up roll all the way back down. Only the convoy rig that came to you is let go, since its driver has
// the brakes on at once. Returns what to say, "" for nothing new, or null when the line may come off.
export function allIn(W, inp) {
  W.pull = W.dist > IN && W.len > 1.6; if (W.pull) return "";
  if (!W.to && inp && (inp.brake > 0.3 || inp.handbrake)) return null;
  const tell = !W.held || W.auto; W.held = true; W.auto = false;
  return tell ? "The line is all the way in, and holds. Brakes on in the rig that was pulled, then Unhook." : "";
}
// The rig a ray from the eye passes nearest the middle of, if it passes within a rig's width of one.
export function rigOn(ray, rigs) {
  const o = ray.origin, d = ray.direction; let best = null, bt = 1e9;
  for (const c of rigs) { if (c.isJob || c.remote && !c.seen) continue; const p = c.veh.p, t = (p[0] - o.x) * d.x + (p[1] - o.y) * d.y + (p[2] - o.z) * d.z;
    if (t > 0 && t < bt && Math.hypot(o.x + d.x * t - p[0], o.y + d.y * t - p[1], o.z + d.z * t - p[2]) < 2.4) { best = c; bt = t; } }
  return best;
}
