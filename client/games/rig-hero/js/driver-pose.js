// How the driver sits in models/driver.glb: the joints the figure was drawn round, in metres from the hip joint, facing
// -Z. tools/rig-hero/driver.mjs draws the figure on these, and js/driver.js moves them to fit each rig's seat and wheel.
const wheel = [0, 0.2, -0.36], rad = 0.185, tilt = 0.42, hold = 0.24, lean = 0.22, toe = 0.45;
const c = Math.cos(lean), s = Math.sin(lean), up = (x, y, z) => [x, y * c - z * s, y * s + z * c];      // a point of the upright trunk, leant back
// The wrist, in the wheel rim's own axes: outwards, round it, towards the driver.
export const WRIST = [0.046, -0.013, 0.112];
const wrist = side => { const a = side > 0 ? hold : Math.PI - hold, C = Math.cos(tilt), S = Math.sin(tilt), ca = Math.cos(a), sa = Math.sin(a), [o, t, n] = WRIST;
  const x = ca * (rad + o) - side * sa * t, u = sa * (rad + o) + side * ca * t; return [wheel[0] + x, wheel[1] + u * C + n * S, wheel[2] - u * S + n * C]; };
// Two bones from a to c with the joint between them out towards `pole`.
export function bend(a, c, l1, l2, pole, out = [0, 0, 0]) {
  let x = c[0] - a[0], y = c[1] - a[1], z = c[2] - a[2]; const d = Math.hypot(x, y, z) || 1e-6, r = Math.min(d, (l1 + l2) * 0.999); x /= d; y /= d; z /= d;
  const k = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), e = pole[0] * x + pole[1] * y + pole[2] * z;
  const px = pole[0] - e * x, py = pole[1] - e * y, pz = pole[2] - e * z, l = Math.hypot(px, py, pz) || 1;
  out[0] = a[0] + x * k + px / l * h; out[1] = a[1] + y * k + py / l * h; out[2] = a[2] + z * k + pz / l * h; return out;
}
export const LEN = { arm: 0.305, fore: 0.275, thigh: 0.46, shin: 0.45 };
export const ELBOW = [0.62, -1, 0.25], KNEE = [0.16, 1, -0.2];      // which way elbows and knees point (x: outwards)
const joints = { hips: [0, 0, 0], spine: up(0, 0.1, 0), chest: up(0, 0.29, 0), neck: up(0, 0.545, 0.008), head: null };
joints.head = [0, joints.neck[1] + 0.115, joints.neck[2] - 0.012];
for (const [k, side] of [["L", -1], ["R", 1]]) {
  const arm = joints["arm" + k] = up(side * 0.192, 0.487, 0.012), hand = joints["hand" + k] = wrist(side), pole = p => [p[0] * side, p[1], p[2]];
  joints["fore" + k] = bend(arm, hand, LEN.arm, LEN.fore, pole(ELBOW));
  const thigh = joints["thigh" + k] = [side * 0.098, 0, 0], foot = joints["foot" + k] = [side * 0.13, -0.3, -0.72];
  joints["shin" + k] = bend(thigh, foot, LEN.thigh, LEN.shin, pole(KNEE));
}
export const BIND = { wheel, rad, tilt, hold, lean, toe, joints };
