// Tyrannosaurus rex. node tools/rig-hero/beasts/t-rex.mjs
import { BEASTS, cast, sweep, egg, limb, join, cut, spin, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, weigher, along } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI } = Math, B = BEASTS["t-rex"], J = B.joints, GAPE = B.gape, sym = p => [abs(p[0]), p[1], p[2]];

// The trunk, neck and tail: [x, y, z, half width, up, down, squareness], neck to tail tip
const trunk = sweep([[0, 3.95, -3.3, 0.35, 0.38, 0.4], [0, 3.83, -3.13, 0.38, 0.43, 0.48], [0, 3.56, -2.78, 0.43, 0.49, 0.54], [0, 3.24, -2.28, 0.51, 0.46, 0.64], [0, 2.98, -1.78, 0.62, 0.49, 0.78, 2.1], [0, 2.87, -1.2, 0.8, 0.57, 0.97, 2.2], [0, 2.86, -0.55, 0.83, 0.64, 1.0, 2.2], [0, 2.94, 0.05, 0.66, 0.64, 0.86, 2.2], [0, 3.0, 0.65, 0.5, 0.52, 0.66, 2.2],
  [0, 2.99, 1.4, 0.43, 0.44, 0.53, 2.2], [0, 2.95, 2.3, 0.355, 0.36, 0.42, 2.1], [0, 2.92, 3.2, 0.28, 0.28, 0.32], [0, 2.91, 4.1, 0.205, 0.205, 0.225], [0, 2.92, 5.0, 0.135, 0.14, 0.15], [0, 2.95, 5.85, 0.075, 0.08, 0.085], [0, 3.0, 6.65, 0.02, 0.02, 0.022]]);
// The skull over the mouth, and the lower jaw as it lies shut. T. rex is wide behind the eyes and narrow in the snout, so that both eyes look ahead.
const skull = sweep([[0, 4.0, -3.22, 0.3, 0.29, 0.3], [0, 4.03, -3.46, 0.42, 0.3, 0.31, 2.6], [0, 4.04, -3.74, 0.38, 0.29, 0.31, 2.7], [0, 4.0, -4.0, 0.285, 0.27, 0.28, 2.7], [0, 3.97, -4.3, 0.25, 0.25, 0.255, 2.7], [0, 3.94, -4.56, 0.232, 0.235, 0.225, 2.7], [0, 3.925, -4.7, 0.21, 0.205, 0.2, 2.5]]);
const chin = sweep([[0, 3.72, -3.38, 0.3, 0.13, 0.2], [0, 3.69, -3.62, 0.33, 0.12, 0.2, 2.4], [0, 3.67, -3.95, 0.262, 0.09, 0.2, 2.5], [0, 3.67, -4.3, 0.22, 0.08, 0.165, 2.5], [0, 3.685, -4.58, 0.2, 0.08, 0.155, 2.5], [0, 3.7, -4.71, 0.165, 0.07, 0.135, 2.4]]);
const EYE = J.lidR, LOOK = [0.8, 0.02, -0.6], R = 0.052;
const upper = q => {                                  // q: on the right half
  let d = skull(q); if (d > 0.5) return d;
  d = cut(d, egg(q, [0, 3.66, -4.2], [0.165, 0.18, 0.55]), 0.04);                           // the roof of the mouth
  d = cut(d, egg(q, [0.3, 3.99, -4.13], [0.062, 0.1, 0.17]), 0.05);                         // the hollow in front of the eye
  d = cut(d, egg(q, [0.43, 4.08, -3.56], [0.06, 0.1, 0.11]), 0.06);                         // and the one behind it, where the jaw muscle is
  d = cut(d, egg(q, [0.35, 4.14, -3.88], [0.075, 0.058, 0.085]), 0.03);                     // the eye's own socket
  d = join(d, limb(q, [0.215, 4.245, -3.99], [0.3, 4.285, -3.76], 0.034, 0.045), 0.07);     // the brow's boss
  d = join(d, egg(q, [0.35, 4.21, -3.6], [0.05, 0.04, 0.08]), 0.07);
  d = join(d, egg(q, [0.38, 3.86, -3.6], [0.075, 0.085, 0.14]), 0.1);                       // the cheek
  d = join(d, limb(q, [0.05, 4.16, -4.66], [0.085, 4.245, -4.1], 0.016, 0.022), 0.06);        // rough nasals down the snout
  return cut(d, egg(q, [0.15, 4.03, -4.76], [0.03, 0.022, 0.036]), 0.015);
};
const lower = p => { const q = spin(p, J.jaw, GAPE); let d = chin(q); return d > 0.5 ? d : cut(d, egg(q, [0, 3.79, -4.2], [0.155, 0.1, 0.5]), 0.03); };
const face = q => { const a = upper(q), b = lower(q), near = step(-3.95, -3.55, q[2]); let d = join(a, b, 0.012 + 0.16 * near); return join(d, limb(q, [0.28, 3.84, -3.55], spin([0.28, 3.7, -3.66], J.jaw, -GAPE), 0.07, 0.06), 0.1); };

const [HIP, KNEE, ANKLE, BALL] = ["thighR", "shinR", "metaR", "toesR"].map(n => J[n]), TOES = [[[0.5, 0.15, -0.5], [0.2, 0.105, -0.9], [0.13, 0.07, -1.06]], [[0.53, 0.155, -0.5], [0.53, 0.115, -0.98], [0.53, 0.075, -1.2]], [[0.56, 0.15, -0.46], [0.85, 0.105, -0.82], [0.93, 0.07, -0.97]]];
const flat = (q, c, k) => [c + (q[0] - c) * k, q[1], q[2]];
const leg = q => {
  if (q[1] > 3.9 || q[2] < -2.2 || q[2] > 1.8) return hypot(q[0] - 0.5, max(0, q[1] - 3.3), q[2]) * 0.6;
  const u = flat(q, 0.46, 1.45); let d = limb(u, [0.43, 2.9, 0.02], [0.53, 2.02, -0.72], 0.62, 0.36) / 1.25;                                                        // the drumstick
  d = join(d, limb(flat(q, 0.55, 1.2), [0.52, 2.1, -0.7], KNEE, 0.33, 0.25) / 1.1, 0.22);
  d = join(d, limb(flat(q, 0.4, 1.3), [0.36, 2.72, 0.48], [0.52, 1.72, -0.5], 0.34, 0.2) / 1.15, 0.22);                                                            // the hamstrings, to the back of the shin
  d = join(d, limb(q, [0.57, 1.93, -0.8], ANKLE, 0.255, 0.14), 0.16); d = join(d, limb(q, [0.56, 1.75, -0.5], [0.53, 1.12, -0.16], 0.25, 0.11), 0.16);             // shin and calf
  d = join(d, limb(q, [0.52, 0.97, -0.1], [0.52, 0.2, -0.43], 0.145, 0.15), 0.09); d = join(d, egg(q, [0.52, 0.98, -0.06], [0.145, 0.16, 0.14]), 0.1);           // the long foot
  for (const [a, b, c] of TOES) { d = join(d, limb(q, a, b, 0.13, 0.1), 0.05); d = join(d, limb(q, b, c, 0.098, 0.072), 0.03); const m = a.map((v, i) => mix(v, b[i], 0.62)); d = join(d, egg(q, [m[0], 0.085, m[2]], [0.1, 0.082, 0.11]), 0.04); }
  d = join(d, limb(q, [0.43, 0.3, -0.3], [0.37, 0.16, -0.2], 0.055, 0.035), 0.05); d = join(d, egg(q, [0.52, 0.1, -0.42], [0.15, 0.095, 0.16]), 0.06);
  return max(d, 0.004 - q[1]);
};
const arm = q => { if (hypot(q[0] - 0.55, q[1] - 2.2, q[2] + 1.95) > 1) return hypot(q[0] - 0.55, q[1] - 2.2, q[2] + 1.95) - 0.6; let d = limb(q, J.armR, J.foreR, 0.125, 0.078); d = join(d, limb(q, J.foreR, J.handR, 0.082, 0.05), 0.04); d = join(d, limb(q, J.handR, [0.57, 1.95, -2.22], 0.042, 0.03), 0.02); return join(d, limb(q, J.handR, [0.5, 1.965, -2.2], 0.04, 0.03), 0.02); };

// Ribs, folds and lumps, all shallow: the scales themselves are drawn by the game
const relief = (p, q) => {
  let r = 0.013 * clouds(p, 2.6, 2) + 0.005 * clouds(p, 9, 2); const z = q[2], y = q[1];
  if (z < 0.3 && z > -1.9) r += 0.006 * step(0.3, 0.62, q[0]) * step(3.35, 3.0, y) * step(1.95, 2.3, y) * sin((z + (3 - y) * 0.35) * 21) * step(0.2, -0.4, z) * step(-1.9, -1.5, z);      // ribs
  if (z < -1.9 && z > -3.5) r += 0.0055 * sin((z * 1.0 - y * 0.75) * 24 + 2 * noise(p[0] * 3, y * 3, z * 3)) * step(-1.9, -2.3, z) * step(3.95, 3.3, y + (z + 3.3) * 0.75);              // folds under the neck
  return r;
};
const whole = p => {
  const q = sym(p); let d = trunk(q); const l = leg(q); d = join(d, l, 0.2); d = join(d, limb(flat(q, 0.46, 1.25), [0.42, 2.62, -1.72], [0.5, 2.48, -1.95], 0.3, 0.13) / 1.15, 0.2); d = join(d, arm(q), 0.06);
  if (q[2] < -1.8) { d = join(d, face(q), 0.16); d = join(d, limb(q, [0, 3.5, -3.45], [0, 3.05, -2.55], 0.14, 0.24), 0.2); }
  if (abs(d) > 0.25) return d;
  const top = trunk.at(q), ridge = step(0.07, 0.0, q[0]) * step(-3.2, -2.6, q[2]); if (ridge > 0 && p[1] > 2.9) { const k = abs(sin(top * PI / 0.19)); d -= ridge * (0.012 + 0.034 * k) * step(6.5, 4.5, q[2]); }      // low horny scutes down the back
  return d - relief(p, q) * mix(1, 0.35, step(-3.0, -3.6, q[2]));
};

// ------------------------------------------------------------------------------------------------ the hide
const C = { back: hex(0x5c573d), flank: hex(0x7b5f3a), belly: hex(0xbfa67c), stripe: hex(0x2c2b20), rust: hex(0x6b3a24), mouth: hex(0x8c3b36), deep: hex(0x3a1414), lip: hex(0x3b322a), foot: hex(0x33302a), horn: hex(0x26221c) };
const paint = (p, n) => {
  const q = sym(p), z = p[2], head = z < -3.3, hd = step(-2.9, -3.6, z), t = trunk.at(p), m = clouds(p, 1.3), f = clouds(p, 7, 2), on = step(-0.12, 0.16, trunk(q) - leg(q)) * step(3.0, 2.6, p[1]);
  const mid = mix(mix(mix(2.95, 3.5, step(-1.8, -3.0, z)), 3.95, hd), 2.0, on), span = mix(mix(mix(0.75, 0.2, step(0.5, 5, z)), 0.3, hd), 1.3, on);
  const h = clamp(0.5 + 0.5 * (p[1] - mid) / span + n[1] * 0.18 + m * 0.16); let c = blend(blend(C.belly, C.flank, step(0.12, 0.48, h)), C.back, step(0.5, 0.86, h));
  const wave = sin(t * 7.2 + 1.5 * noise(t * 1.5, p[1] * 2, 3) + (3 - p[1]) * 1.4 + 1.1 * m), s = step(0.28, 0.62, wave + 0.35 * f) * step(0.32, 0.6, h) * mix(1, 0.25, hd); c = blend(c, C.stripe, s * 0.72);      // broken bars, as on a monitor or a tiger
  c = blend(c, C.foot, step(1.15, 0.45, p[1]) * 0.75); let rough = 0.8 + 0.1 * f;
  if (head) {
    c = blend(c, C.rust, 0.6 * step(0.1, 0.0, min(limb(q, [0.215, 4.27, -3.99], [0.32, 4.28, -3.7], 0.04), limb(q, [0.06, 4.18, -4.66], [0.1, 4.25, -4.05], 0.03)) + 0.03 * f)); c = blend(c, C.stripe, 0.6 * step(0.1, 0.02, egg(q, [0.33, 4.13, -3.86], [0.07, 0.06, 0.1]) + 0.02 * f));
    const r = spin(q, J.jaw, GAPE), up = egg(q, [0, 3.66, -4.2], [0.175, 0.19, 0.565]), dn = egg(r, [0, 3.79, -4.2], [0.165, 0.11, 0.515]), low = lower(q) < upper(q), deep = step(-3.9, -3.6, z), inside = low ? step(0.012, -0.002, dn) : step(0.012, -0.002, up), gullet = step(0.02, -0.04, egg(q, [0, 3.72, -3.62], [0.2, 0.17, 0.3])), k = max(inside, gullet);
    c = blend(c, C.lip, 0.8 * step(0.055, 0.02, low ? abs(dn) : abs(up))); if (k > 0) { c = blend(c, blend(C.mouth, C.deep, max(deep, gullet)), k); rough = mix(rough, 0.32, k); }
  }
  return [...c.map(v => clamp(v * (1 + 0.16 * f + 0.1 * m))), rough];
};

const body = q => trunk(q), jawOf = p => { const q = sym(p); return p[2] < -3.3 ? step(-0.05, 0.05, upper(q) - lower(q)) * step(-3.36, -3.62, p[2]) : 0; };
const weigh = weigher("t-rex", { body, leg: q => min(leg(q), limb(q, [0.45, 2.9, 0], [0.5, 2.3, -0.4], 0.5)), arm: q => hypot(q[0] - 0.55, q[1] - 2.2, q[2] + 1.95) > 0.9 ? 9 : arm(q) - 0.03, soft: 0.26, jaw: jawOf });

// ------------------------------------------------------------------------------------------------ teeth, claws, eyes, tongue
const bits = [], pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: bone.endsWith("R") ? bone.slice(0, -1) + "L" : bone, far }); }, ivory = [...hex(0xd8c8a0), 0.34], claw = [...C.horn, 0.42];
const edge = (f, z, y, x0 = 0.02) => { let x = x0; while (x < 0.45 && f([x, y, z]) < 0) x += 0.004; return x; };
for (let i = 0; i < 12; i++) { const u = i / 11, z = mix(-4.8, -3.86, u ** 0.93), y = mix(3.795, 3.745, step(0, 0.5, u)), x = max(0.035 + 0.05 * u, min(0.3, edge(skull, z, 3.84) - 0.05)), len = 0.135 * mix(0.62, 1.15, step(-0.1, 0.32, u)) * mix(1, 0.42, step(0.42, 1, u)) * (1 + 0.14 * sin(i * 2.3)); pair(horn([x, y + 0.045, z], [0.1, -1, -0.05], [-0.05, 0, 0.42], len + 0.045, 0.031 * (0.7 + len * 3), { flat: 0.72 }), ivory, "head"); }
for (let i = 0; i < 12; i++) { const u = i / 11, z = mix(-4.7, -3.9, u), x = max(0.03 + 0.06 * u, edge(chin, z, 3.7) - 0.04), len = 0.1 * mix(0.7, 1.05, step(-0.1, 0.35, u)) * mix(1, 0.5, step(0.5, 1, u)) * (1 + 0.14 * sin(i * 1.9 + 1)), at = spin([x, 3.715, z], J.jaw, -GAPE), d = spin([0.06, 1, -0.02], [0, 0, 0], -GAPE), b = spin([0, 0, 0.35], [0, 0, 0], -GAPE); pair(horn(at, d, b, len + 0.03, 0.027 * (0.7 + len * 3), { flat: 0.75 }), ivory, "jaw"); }
TOES.forEach(([, b, c]) => { const d = [c[0] - b[0], 0, c[2] - b[2]], l = hypot(...d), e = d.map(v => v / l); pair(horn([c[0] - e[0] * 0.03, 0.09, c[2] - e[2] * 0.03], [e[0], 0.1, e[2]], [0, -0.5, 0], 0.22, 0.056, { n: 8 }), claw, "toesR", true); }); pair(horn([0.37, 0.17, -0.2], [-0.35, -0.7, 0.4], [0, -0.3, -0.2], 0.1, 0.028), claw, "metaR");
for (const a of [[0.57, 1.95, -2.22], [0.5, 1.965, -2.2]]) pair(horn(a, [0, -0.25, -1], [0, -0.9, 0.2], 0.1, 0.022), claw, "handR");
pair(eye(EYE, LOOK, R, { iris: 0xd08a1e, slit: 0.25 }), ivory, "head", true); pair(lid(EYE, R * 1.06, [0.45, 0.85, 0.35]), [...blend(C.stripe, C.flank, 0.3), 0.7], "lidR");
{ const P = [], N = [], I = [], m = 12, n = 10; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const u = j / m, a = i / n * 2 * PI, w = 0.085 * Math.sqrt(max(0, 1 - ((u - 0.35) / 0.66) ** 2)) + 0.004, c = spin([cos(a) * w, 3.705 + 0.035 * sin(u * 2.6) + sin(a) * w * 0.33, mix(-3.72, -4.5, u)], J.jaw, -GAPE); P.push(...c); N.push(...spin([cos(a) * 0.35, sin(a), 0], [0, 0, 0], -GAPE)); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b + n, b, a, a + n, b + n); } bits.push({ mesh: { P, N, I }, colour: [...hex(0xa3524a), 0.28], bone: "jaw" }); }

const Q = +process.env.Q || 1;      // a rough one, quickly: Q=2
await cast("t-rex", [
  { name: "body", f: whole, lo: [-1.25, -0.06, -3.2], hi: [1.25, 4.45, 6.75], near: [0.032 * Q, 0.0022, 26000], far: [0.06, 0.012, 5200], paint, weigh },
  { name: "head", f: whole, lo: [-0.56, 2.75, -4.98], hi: [0.56, 4.45, -3.08], near: [0.0155 * Q, 0.0011, 15000], far: [0.03, 0.005, 2600], paint, weigh, slack: 3 }
], bits);
