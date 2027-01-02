// Whoever is in the saddle: what the princess and the cowboy share. A figure in the horse's own space (js/rider-data.js), sitting with both hands on the reins;
// js/rider-pose.js moves it from there. Parts are [{ f: distance, col: colour, w: weights }]; the nearest one paints and weighs the skin.
import { BEASTS, ball, egg, limb, join, cut, noise, clouds, clamp, mix, step, hex, blend, horn, eye, flip, follow, other, turned } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI, sqrt, exp, atan2 } = Math;
export const J = BEASTS.cowboy.joints, sym = p => [abs(p[0]), p[1], p[2]], HEAD = [0, 2.298, -0.072], inHead = p => [p[0], p[1] - HEAD[1], p[2] - HEAD[2]];

import { portrait } from "../../../client/games/rig-hero/js/portrait.js";
export function riderHead(id,bits) {
  bits.push({mesh:portrait(id),farMesh:portrait(id,true),far:true,bone:"rHead"});
}

// A closed hand on the end of a forearm (the right one): a = wrist, d = the way the forearm goes. Something held in it runs along `up`.
const nrm = v => { const l = hypot(...v); return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, i) => x - b[i]), crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FWD = nrm(sub(J.rHandR, J.rForeR)), UP = nrm(sub([0, 1, 0], FWD.map(x => x * FWD[1]))), OUT = crs(FWD, UP);      // OUT: to the back of the right hand
export const HAND = { at: J.rHandR, F: FWD, U: UP, O: OUT, grip: J.rHandR.map((v, i) => v + FWD[i] * 0.07) };
const outSign = dot(OUT, [1, 0, 0]) < 0 ? -1 : 1;
export const fist = (k = 1) => q => { const r = sub(q, J.rHandR), p = [dot(r, FWD) / k, dot(r, UP) / k, dot(r, OUT) * outSign / k]; if (hypot(...p) > 0.25) return (hypot(...p) - 0.11) * k; let d = egg(p, [0.042, 0, 0.011], [0.046, 0.037, 0.019]); d = join(d, limb(p, [-0.03, 0, 0], [0.012, 0, 0.003], 0.027, 0.023), 0.02);
  for (let i = 0; i < 4; i++) { const t = 0.029 - 0.0195 * i, s = [0.97, 1.04, 1, 0.9][i]; let g = min(limb(p, [0.07, t, 0.02], [0.098 * s, t, 0.004], 0.0108, 0.0102), limb(p, [0.098 * s, t, 0.004], [0.084 * s, t, -0.021], 0.0102, 0.0094), limb(p, [0.084 * s, t, -0.021], [0.06, t, -0.018], 0.0094, 0.0085)); d = join(d, g, 0.005); }
  return join(d, min(limb(p, [0.03, 0.026, -0.002], [0.064, 0.043, -0.012], 0.0135, 0.0112), limb(p, [0.064, 0.043, -0.012], [0.09, 0.034, -0.019], 0.0112, 0.0095)), 0.008) * k; };

// ------------------------------------------------------------------------------------------------ weights
const ARM = ["rArm", "rFore", "rHand"], LEG = ["rThigh", "rCalf", "rFoot"], side = (n, p) => n + (p[0] >= 0 ? "R" : "L"), R = n => J[n + "R"];
const armPts = [...ARM.map(R), HAND.grip], legPts = [...LEG.map(R), [0.36, 0.98, -0.42]], trunkN = ["rHip", "rWaist", "rBust", "rHead"], trunkP = [[0, 1.55, -0.06], J.rWaist, J.rBust, J.rHead, [0, 2.5, -0.06]];
const near = (q, P, r) => { let d = 9; for (let i = 0; i < P.length - 1; i++) d = min(d, limb(q, P[i], P[i + 1], r, r)); return d; };
export const weighTorso = p => follow([0, p[1], -0.06], trunkP, trunkN);
export const weighArm = p => { const q = sym(p), t = weighTorso(p), w = step(-0.03, 0.035, egg(q, [0, 1.85, -0.055], [0.14, 0.33, 0.105]) - near(q, armPts, 0.05)), o = []; if (w < 1) for (const [n, k] of t) o.push([n, k * (1 - w)]); if (w > 0) for (const [n, k] of follow(q, armPts, ARM)) o.push([side(n, p), k * w]); return o; };
export const weighLeg = p => { const q = sym(p), w = step(0.03, 0.14, q[0]), o = []; if (w < 1) o.push(["rHip", 1 - w]); if (w > 0) for (const [n, k] of follow(q, legPts, LEG)) o.push([side(n, p), k * w]); return o; };
export const on = n => () => [[n, 1]], sided = n => p => [[side(n, p), 1]];
export { near, nrm, dot, sub };

// Parts to a skin
export const skinOf = (name, parts, lo, hi, nearLod, farLod, slack = 2.6, tint = 0.006) => { const pick = p => { const q = sym(p); let d = 9, c = parts[0]; for (const t of parts) { const v = t.f(q, p); if (v < d) { d = v; c = t; } } return [c, q]; }; return { name, lo, hi, near: nearLod, far: farLod, slack, tint, f: p => { const q = sym(p); let d = 9; for (const t of parts) { const v = t.f(q, p); if (v < d) d = v; } return d; }, paint: (p, n) => { const [c, q] = pick(p); return c.col(p, n, q); }, weigh: p => { const [c, q] = pick(p); return c.w(p, q); } }; };
