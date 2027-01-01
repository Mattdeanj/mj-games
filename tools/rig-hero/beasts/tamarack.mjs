// Tamarack, the giant mountain ape: this game's own animal (js/beast-data.js says what it is and is not). node tools/rig-hero/beasts/tamarack.mjs
// Worked at the size of an ordinary ape; `cast` grows it.
import { BEASTS, cast, sweep, egg, limb, join, cut, spin, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, weigher } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI } = Math, ID = "tamarack", B = BEASTS[ID].sketch, J = B.joints, GAPE = B.gape, sym = p => [abs(p[0]), p[1], p[2]];

// Trunk, from the neck to the rump: high in the shoulder, hollow in the loin
const trunk = sweep([[0, 1.43, -0.56, 0.2, 0.17, 0.2], [0, 1.37, -0.4, 0.33, 0.27, 0.3, 2.3], [0, 1.25, -0.18, 0.44, 0.34, 0.37, 2.4], [0, 1.12, 0.06, 0.4, 0.28, 0.35, 2.3], [0, 1.0, 0.27, 0.32, 0.2, 0.29, 2.2], [0, 0.9, 0.44, 0.25, 0.17, 0.2], [0, 0.85, 0.56, 0.14, 0.11, 0.12]]);
// The head: a low broad skull, a short muzzle, no crest to speak of, and two round pads that stand out at the cheeks
const skull = sweep([[0, 1.53, -0.56, 0.15, 0.15, 0.14], [0, 1.54, -0.7, 0.165, 0.15, 0.13, 2.3], [0, 1.52, -0.83, 0.145, 0.12, 0.1, 2.4], [0, 1.475, -0.91, 0.108, 0.084, 0.066, 2.2], [0, 1.465, -0.96, 0.084, 0.06, 0.05, 2.2]]);
const chin = sweep([[0, 1.4, -0.66, 0.12, 0.05, 0.07], [0, 1.385, -0.8, 0.106, 0.045, 0.06, 2.3], [0, 1.388, -0.885, 0.09, 0.04, 0.062, 2.2], [0, 1.393, -0.935, 0.07, 0.036, 0.054, 2.1]]);
const EYE = J.lidR, LOOK = [0.28, -0.02, -1], R = 0.03;
const pad = q => egg([q[0], q[1], q[2] - 0.55 * (q[0] - 0.16)], [0.185, 1.49, -0.815], [0.1, 0.165, 0.05]);
const upper = q => {
  let d = skull(q); if (d > 0.3) return d; d = cut(d, egg(q, [0, 1.42, -0.85], [0.08, 0.03, 0.088]), 0.015);
  d = join(d, limb(q, [0.02, 1.578, -0.905], [0.135, 1.604, -0.845], 0.031, 0.031), 0.025); d = cut(d, egg(q, [0.078, 1.548, -0.905], [0.043, 0.027, 0.034]), 0.01);      // the brow, and the eyes under it
  d = join(d, egg(q, [0.038, 1.5, -0.95], [0.036, 0.022, 0.024]), 0.02); d = cut(d, egg(q, [0.033, 1.508, -0.992], [0.016, 0.013, 0.03]), 0.005);
  return join(d, pad(q), 0.06);
};
const lower = p => { const q = spin(p, J.jaw, GAPE), d = chin(q); return d > 0.3 ? d : cut(d, egg(q, [0, 1.428, -0.845], [0.072, 0.027, 0.08]), 0.012); };
const beard = p => { const q = spin(p, J.jaw, GAPE); return limb([q[0] * 0.42, q[1], q[2]], [0, 1.34, -0.78], [0, 1.2, -0.68], 0.062, 0.03); };
const face = q => { const a = upper(q), b = min(lower(q), 9), near = step(-0.82, -0.7, q[2]); let d = join(a, b, 0.008 + 0.09 * near); return join(d, beard(q), 0.04); };

const fingers = (q, c, n, L, r) => { let d = egg(q, [c[0], 0.085, c[2] + 0.015], [0.095, 0.075, 0.085]); for (let i = 0; i < n; i++) { const a = mix(-0.5, 0.42, i / (n - 1)), x = c[0] + sin(a) * 0.1; d = join(d, limb(q, [c[0] + sin(a) * 0.06, 0.1, c[2] - 0.03], [x + sin(a) * L * 0.5, 0.055, c[2] - 0.05 - cos(a) * L], r, r * 0.9), 0.016); d = join(d, egg(q, [x + sin(a) * L * 0.6, 0.036, c[2] - 0.03 - cos(a) * L * 0.9], [r * 1.05, 0.036, r * 1.5]), 0.02); } return d; };
const arm = q => {
  const far = hypot(q[0] - 0.42, max(0, q[1] - 1.1), q[2] + 0.33); if (far > 0.85) return far - 0.45; let d = egg(q, [0.34, 1.22, -0.31], [0.21, 0.22, 0.22]);
  d = join(d, limb(q, [0.37, 1.18, -0.32], J.radR, 0.165, 0.118), 0.1); d = join(d, limb(q, [0.49, 0.78, -0.21], [0.48, 0.5, -0.29], 0.13, 0.15), 0.08); d = join(d, limb(q, [0.48, 0.5, -0.29], [0.455, 0.17, -0.43], 0.15, 0.085), 0.08);      // a forearm heavier than the upper arm, sleeved in long hair
  d = join(d, limb(q, [0.5, 0.66, -0.14], [0.49, 0.34, -0.22], 0.055, 0.03), 0.07); d = join(d, fingers(q, J.handR, 4, 0.1, 0.036), 0.05); return join(d, limb(q, [0.375, 0.12, -0.44], [0.345, 0.06, -0.53], 0.034, 0.028), 0.03);
};
const leg = q => { const far = hypot(q[0] - 0.28, max(0, q[1] - 0.8), q[2] - 0.33); if (far > 0.75) return far - 0.42; let d = limb(q, [0.2, 0.84, 0.4], J.shinR, 0.215, 0.135); d = join(d, limb(q, J.shinR, [0.315, 0.15, 0.4], 0.13, 0.085), 0.09); return join(d, fingers(q, [0.315, 0.09, 0.34], 4, 0.095, 0.034), 0.06); };
// Slabs of granite, grown into the back: blocks with flat faces, each at its own lean
const SLABS = [[0.0, 1.57, -0.22, 0.2, 0.15, 0.17, 0.3, 0.1], [0.29, 1.5, -0.14, 0.16, 0.16, 0.16, -0.35, 0.6], [0.06, 1.42, 0.06, 0.18, 0.13, 0.15, 0.45, -0.35], [0.28, 1.31, 0.11, 0.13, 0.13, 0.14, 0.1, 0.75], [0.0, 1.22, 0.28, 0.14, 0.11, 0.12, 0.5, 0.2], [0.18, 1.14, 0.31, 0.1, 0.09, 0.11, 0.3, 0.65]];
const slabs = p => { let d = 9; SLABS.forEach(([x, y, z, a, b, c, t, r], i) => { for (const s of x > 0.05 ? [1, -1] : [1]) { const k = s > 0 ? 0 : 0.35, u = p[0] - x * s, v = p[1] - y, w = p[2] - z - (s < 0 ? 0.025 : 0); if (hypot(u, v, w) > 0.5) { d = min(d, hypot(u, v, w) - 0.34); continue; } const C = cos(r * s + k), S = sin(r * s + k), X = u * C + v * S, Y = -u * S + v * C, c2 = cos(t + k), s2 = sin(t + k), Yy = Y * c2 - w * s2, Z = Y * s2 + w * c2; const e = max(abs(X) / a + 0.18 * abs(Z) / c, abs(Yy) / b + 0.12 * X / a, abs(Z) / c + 0.2 * Yy / b, (abs(X) / a + abs(Yy) / b + abs(Z) / c) * 0.52); d = min(d, (e - 1) * min(a, b, c) * 0.75 + 0.006 * clouds([p[0] + i, p[1], p[2]], 14, 2)); } }); return d; };

const bare = (p, q) => max(step(0.05, 0.02, egg(q, [0, 1.5, -0.92], [0.155, 0.115, 0.125])), step(0.02, 0.0, pad(q)) * step(-0.8, -0.83, q[2] - 0.55 * (q[0] - 0.16)), step(0.17, 0.11, q[1]), step(0.05, 0.0, lower(q)) * step(-0.84, -0.9, q[2]));      // where there is skin and no hair
const body = p => { const q = sym(p); let d = trunk(q); d = join(d, min(arm(q), leg(q)), 0.1); if (q[2] < -0.35) { d = join(d, face(q), 0.1); } d = max(d, 0.003 - q[1]); if (abs(d) > 0.14) return d; const h = 1 - bare(p, q), hang = clamp(1.3 - abs(p[1] - 0.7)), lock = abs(sin(34 * (p[0] * 0.9 + p[2] * 1.1) + 9 * noise(p[0] * 5, p[1] * 4.5, p[2] * 5))); return d - h * (0.014 * clouds(p, 4, 2) + 0.026 * lock * hang * (0.6 + 0.5 * noise(p[0] * 6, p[1] * 3, p[2] * 6))) - (1 - h) * 0.003 * clouds(p, 16, 2); };
const whole = p => { const d = body(p); return d > 0.3 ? d : min(d, slabs(p)); };

const C = { gold: hex(0xc08a30), pale: hex(0xe2bd6a), deep: hex(0x6b3f1b), skin: hex(0x4a5564), skinLow: hex(0x343c49), rock: hex(0x85857f), rockDark: hex(0x4f5150), lichen: hex(0x93a054), rust: hex(0xa9673a), mouth: hex(0xa5605c), gullet: hex(0x3c1a1c) };
const paint = (p, n) => {
  const q = sym(p), m = clouds(p, 2.2), f = clouds(p, 11, 2); if (slabs(p) < body(p) + 0.004) { let c = blend(C.rockDark, C.rock, 0.55 + 0.5 * n[1] + 0.35 * f); c = blend(c, C.lichen, 0.85 * step(0.1, 0.42, m + 0.5 * f + 0.25 * n[1])); c = blend(c, C.rust, 0.5 * step(0.35, 0.6, clouds(p, 6, 2))); return [...c.map(v => clamp(v)), 0.3 + 0.07]; }
  const lock = 0.5 + 0.5 * sin(70 * (p[0] * 0.9 + p[2] * 1.1) + 6 * noise(p[0] * 5, p[1] * 2, p[2] * 5)); let c = blend(C.gold, C.deep, clamp(0.5 - n[1] * 0.35 + 0.3 * m + step(0.55, 0.2, p[1]) * 0.3 - 0.1)); c = blend(c, C.pale, 0.75 * step(0.4, 0.95, n[1] * 0.5 + 0.5 + 0.3 * m) * step(1.05, 1.35, p[1])); c = blend(c, C.pale, 0.55 * step(0.03, 0, beard(q)) + 0.35 * step(0.5, 0.35, abs(q[1] - 0.5)) * lock * step(0.3, 0.4, q[0]) * step(0, -0.15, q[2])); c = c.map(v => v * (0.78 + 0.34 * lock));
  const k = bare(p, q); let s = blend(C.skinLow, C.skin, clamp(0.55 + 0.45 * n[1] + 0.5 * f)); s = blend(s, C.rust, 0.25 * step(0.02, 0, pad(q)) * step(0, 0.5, f + 0.3)); c = blend(c, s, k); let rough = mix(0.82, 0.37, k);
  if (p[2] < -0.68) { const r = spin(q, J.jaw, GAPE), up = egg(q, [0, 1.42, -0.85], [0.085, 0.034, 0.093]), dn = egg(r, [0, 1.428, -0.845], [0.077, 0.031, 0.085]), lo = lower(q) < upper(q), i = step(0.006, -0.002, lo ? dn : up), deep = step(-0.8, -0.72, p[2]); c = blend(c, blend(C.mouth, C.gullet, deep), i); rough = mix(rough, 0.28, i); }
  return [...c.map(v => clamp(v * (1 + 0.1 * f))), rough];
};
const jawOf = p => { const q = sym(p); return p[2] < -0.68 && p[1] < 1.5 ? step(-0.03, 0.03, upper(q) - min(lower(q), beard(q))) * step(-0.68, -0.76, p[2]) : 0; };
const weigh0 = weigher(ID, { body: q => min(trunk(q), q[2] < -0.45 ? face(q) : 9), leg: (q, i) => { const a = arm(q), l = leg(q); return (i ? l < a : a <= l) ? min(a, l) : 9; }, soft: 0.11, jaw: jawOf });
// A slab rides on one bone, or it would bend
const weigh = p => slabs(p) < body(p) + 0.004 ? [[p[2] < 0.0 ? "chest" : "spine1", 1]] : weigh0(p);

const bits = [], pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }, { mesh: flip(mesh), colour, bone: bone.endsWith("R") ? bone.slice(0, -1) + "L" : bone, far }); }, ivory = [...hex(0xe6dcc0), 0.32], T = v => spin(v, [0, 0, 0], -GAPE);
for (const [x, z, l] of [[0.014, -0.948, 0.016], [0.042, -0.943, 0.016], [0.06, -0.928, 0.036], [0.072, -0.9, 0.015], [0.077, -0.872, 0.015], [0.08, -0.845, 0.015]]) { const big = l > 0.03; pair(horn([x, 1.432, z], [0.05, -1, 0], [0, 0, 0.1], l + 0.01, big ? 0.013 : 0.0135, { n: 6, m: 3, tip: big ? 0.1 : 0.6 }), ivory, "head"); pair(horn(spin([x * 0.93, 1.406, z + 0.014], J.jaw, -GAPE), T([0.05, 1, 0]), T([0, 0, 0.1]), l * 0.8 + 0.01, 0.0125, { n: 6, m: 3, tip: big ? 0.1 : 0.6 }), ivory, "jaw"); }
pair(eye(EYE, LOOK, R, { iris: 0xf0a22e, white: 0x2a2018 }), ivory, "head", true); pair(lid(EYE, R * 1.08, B.lid.up), [...C.skinLow, 0.45], "lidR");

const Q = +process.env.Q || 1;
await cast(ID, [
  { name: "body", f: whole, lo: [-0.78, -0.03, -0.52], hi: [0.78, 1.9, 0.82], near: [0.0165 * Q, 0.0016, 30000], far: [0.033, 0.006, 5600], paint, weigh },
  { name: "head", f: whole, lo: [-0.78, -0.03, -1.1], hi: [0.78, 1.9, -0.47], near: [0.0105 * Q, 0.0008, 22000], far: [0.022, 0.004, 3600], paint, weigh, slack: 3 }
], bits);
