// Utahraptor, feathered. node tools/rig-hero/beasts/utahraptor.mjs
import { BEASTS, cast, sweep, egg, limb, join, cut, spin, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, weigher, feather } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI } = Math, ID = "utahraptor", B = BEASTS[ID], J = B.joints, GAPE = B.gape, sym = p => [abs(p[0]), p[1], p[2]];

const trunk = sweep([[0, 2.18, -1.45, 0.1, 0.1, 0.115], [0, 2.1, -1.36, 0.115, 0.125, 0.135], [0, 1.95, -1.25, 0.135, 0.135, 0.155], [0, 1.77, -1.11, 0.17, 0.155, 0.2], [0, 1.63, -0.93, 0.225, 0.175, 0.28, 2.1], [0, 1.56, -0.66, 0.27, 0.205, 0.345, 2.1], [0, 1.54, -0.34, 0.27, 0.23, 0.33, 2.1], [0, 1.54, 0.02, 0.235, 0.23, 0.285, 2.1], [0, 1.54, 0.36, 0.17, 0.18, 0.215],
  [0, 1.53, 0.78, 0.12, 0.13, 0.145], [0, 1.52, 1.3, 0.09, 0.09, 0.1], [0, 1.52, 1.9, 0.064, 0.062, 0.068], [0, 1.535, 2.5, 0.042, 0.042, 0.045], [0, 1.548, 3.05, 0.016, 0.016, 0.018]]);
const skull = sweep([[0, 2.205, -1.44, 0.088, 0.09, 0.1], [0, 2.215, -1.55, 0.112, 0.098, 0.105, 2.4], [0, 2.212, -1.68, 0.108, 0.094, 0.098, 2.5], [0, 2.195, -1.8, 0.083, 0.077, 0.082, 2.5], [0, 2.175, -1.93, 0.064, 0.06, 0.062, 2.5], [0, 2.165, -2.06, 0.055, 0.056, 0.052, 2.5], [0, 2.162, -2.17, 0.045, 0.045, 0.042, 2.4]]);
const chin = sweep([[0, 2.088, -1.57, 0.086, 0.045, 0.06], [0, 2.075, -1.68, 0.092, 0.036, 0.055, 2.4], [0, 2.076, -1.83, 0.071, 0.028, 0.046, 2.4], [0, 2.084, -1.97, 0.056, 0.024, 0.039, 2.4], [0, 2.094, -2.1, 0.048, 0.022, 0.034, 2.4], [0, 2.1, -2.16, 0.038, 0.02, 0.028, 2.4]]);
const EYE = J.lidR, LOOK = [0.86, 0.04, -0.5], R = 0.027;
const upper = q => {
  let d = skull(q); if (d > 0.25) return d; d = cut(d, egg(q, [0, 2.088, -1.92], [0.043, 0.046, 0.24]), 0.012); d = cut(d, egg(q, [0.082, 2.19, -1.87], [0.018, 0.03, 0.065]), 0.016);
  d = cut(d, egg(q, [0.113, 2.232, -1.745], [0.027, 0.029, 0.04]), 0.012); d = join(d, limb(q, [0.068, 2.262, -1.81], [0.098, 2.277, -1.69], 0.012, 0.016), 0.025);      // a frown of bone over the eye
  d = join(d, egg(q, [0.1, 2.15, -1.62], [0.024, 0.034, 0.05]), 0.03); return cut(d, egg(q, [0.036, 2.178, -2.15], [0.01, 0.008, 0.016]), 0.006);
};
const lower = p => { const q = spin(p, J.jaw, GAPE); let d = chin(q); return d > 0.25 ? d : cut(d, egg(q, [0, 2.118, -1.93], [0.039, 0.03, 0.21]), 0.01); };
const face = q => { const a = upper(q), b = lower(q), near = step(-1.76, -1.6, q[2]); let d = join(a, b, 0.005 + 0.06 * near); return join(d, limb(q, [0.075, 2.14, -1.6], spin([0.075, 2.09, -1.65], J.jaw, -GAPE), 0.03, 0.026), 0.04); };

const [HIP, KNEE, ANKLE, BALL] = ["thighR", "shinR", "metaR", "toesR"].map(n => J[n]), TOES = [[[0.215, 0.07, -0.16], [0.205, 0.047, -0.33], [0.2, 0.032, -0.43]], [[0.245, 0.065, -0.15], [0.305, 0.045, -0.29], [0.33, 0.03, -0.375]]], SICKLE = [[0.19, 0.1, -0.14], [0.145, 0.14, -0.23], [0.128, 0.185, -0.29]];
const flat = (q, c, k) => [c + (q[0] - c) * k, q[1], q[2]];
const leg = q => {
  if (q[1] > 1.95 || q[2] < -1 || q[2] > 0.9) return hypot(q[0] - 0.2, max(0, q[1] - 1.6), q[2]) * 0.6;
  let d = limb(flat(q, 0.17, 1.4), [0.165, 1.46, 0.04], [0.225, 1.06, -0.32], 0.27, 0.165) / 1.2; d = join(d, limb(flat(q, 0.16, 1.25), [0.14, 1.36, 0.22], [0.215, 0.9, -0.24], 0.14, 0.09) / 1.12, 0.1);      // thigh, in feathers to the knee and past it
  d = join(d, limb(q, [0.235, 1.0, -0.35], [0.222, 0.68, -0.1], 0.13, 0.055), 0.08); d = join(d, limb(q, [0.23, 0.8, -0.2], ANKLE, 0.07, 0.045), 0.05); d = join(d, limb(q, [0.22, 0.53, 0.035], [0.22, 0.1, -0.13], 0.042, 0.044), 0.03); d = join(d, egg(q, [0.22, 0.525, 0.045], [0.043, 0.05, 0.045]), 0.03);
  for (const [a, b, c] of TOES) { d = join(d, limb(q, a, b, 0.042, 0.033), 0.02); d = join(d, limb(q, b, c, 0.032, 0.023), 0.012); } d = join(d, limb(q, SICKLE[0], SICKLE[1], 0.035, 0.032), 0.02); d = join(d, limb(q, SICKLE[1], SICKLE[2], 0.03, 0.026), 0.012);
  d = join(d, limb(q, [0.2, 0.12, -0.08], [0.17, 0.05, -0.01], 0.022, 0.015), 0.02); return max(d, 0.003 - q[1]);
};
const arm = q => { const far = hypot(q[0] - 0.25, q[1] - 1.24, q[2] + 0.95); if (far > 0.6) return far - 0.35; let d = limb(q, J.armR, J.foreR, 0.085, 0.05); d = join(d, limb(q, J.foreR, J.handR, 0.05, 0.03), 0.03); for (const [x, y, z] of [[0.262, 1.165, -1.3], [0.235, 1.15, -1.28], [0.225, 1.19, -1.2]]) d = join(d, limb(q, J.handR, [x, y, z], 0.02, 0.013), 0.01); return d; };
// Tufts: rows of them, lying back, that break up the outline
const tufts = (p, t) => { const a = Math.atan2(p[0], p[1] - 1.5) * 4.5, v = t * 11 + 0.5 * (Math.round(a) & 1) + 0.25 * noise(p[0] * 9, p[1] * 9, p[2] * 9), k = v - Math.floor(v), u = abs(a - Math.round(a)) * 2; return (k < 0.7 ? step(0, 0.7, k) : 1 - step(0.7, 1, k)) * (1 - 0.6 * u * u); };
const whole = p => {
  const q = sym(p); let d = trunk(q); d = join(d, leg(q), 0.1); d = join(d, limb(q, [0.16, 1.46, -0.86], [0.2, 1.38, -0.92], 0.14, 0.1), 0.1); d = join(d, arm(q), 0.03); if (q[2] < -1.3) d = join(d, face(q), 0.05); if (abs(d) > 0.12) return d;
  const bare = max(step(0.75, 0.6, p[1]), step(-1.66, -1.84, p[2]) * step(1.9, 2.0, p[1]), step(0.06, 0.0, arm(q)) * step(-1.02, -1.1, p[2]) * step(1.5, 1.35, p[1])), t = trunk.at(q), ruff = step(-1.55, -1.3, p[2]) * step(-0.9, -1.15, p[2]);
  return d - (1 - bare) * ((0.007 + 0.006 * ruff) * tufts(p, t) + 0.006 * clouds(p, 5, 2)) - bare * 0.0012 * clouds(p, 40, 2);
};

const C = { back: hex(0x5a3a22), flank: hex(0xa8713a), belly: hex(0xe0d0ac), mask: hex(0x1d1a19), bar: hex(0x2b211c), pale: hex(0xe6dabd), crest: hex(0x24606f), skin: hex(0x5d5148), mouth: hex(0xa04a48), deep: hex(0x3a1414), lip: hex(0x2a2523), horn: hex(0x1d1a17) };
const paint = (p, n) => {
  const q = sym(p), z = p[2], t = trunk.at(p), m = clouds(p, 2.6), f = clouds(p, 14, 2), on = step(-0.05, 0.07, trunk(q) - leg(q)) * step(1.55, 1.3, p[1]), hd = step(-1.28, -1.5, z) * step(1.95, 2.05, p[1]);
  const mid = mix(mix(1.5 + 0.32 * step(-0.9, -1.25, z), 2.17, hd), 1.12, on), span = mix(mix(mix(0.36, 0.11, step(0.3, 2.5, z)), 0.16, hd), 0.6, on), h = clamp(0.5 + 0.5 * (p[1] - mid) / span + n[1] * 0.14 + m * 0.2);
  let c = blend(blend(C.belly, C.flank, step(0.15, 0.5, h)), C.back, step(0.5, 0.85, h)); const s = step(0.15, 0.6, sin(t * 17 + 2 * m + 1.5 * noise(t * 3, p[1] * 4, 1)) + 0.4 * f) * step(0.38, 0.62, h) * (1 - hd); c = blend(c, C.bar, s * 0.7); c = blend(c, C.bar, 0.55 * step(1.2, 2.4, z) * step(-0.1, 0.4, sin(t * 9)));
  c = blend(c, blend(C.flank, C.back, 0.45), 0.9 * step(0.05, 0.015, arm(q)) * step(1.5, 1.38, p[1])); c = blend(c, C.skin, step(0.03, 0.01, arm(q)) * step(-1.05, -1.14, z) * step(1.5, 1.35, p[1]));
  const low = step(0.72, 0.6, p[1] + 0.03 * f); c = blend(c, C.skin, low); let rough = mix(0.82, 0.6, low) + 0.08 * f;
  c = blend(c, C.crest, 0.75 * step(0.06, 0.02, q[0] + 0.02 * f) * step(1.72, 1.9, p[1]) * step(-1.66, -1.5, z) * step(0.3, 0.6, n[1] + 0.35));      // a stripe of blue down the back of the neck
  if (hd > 0) {
    c = blend(c, C.mask, 0.92 * step(0.05, 0.02, abs(p[1] - 2.235 + (z + 1.745) * 0.18) + 0.012 * f) * step(-1.42, -1.56, z) * step(0.02, 0.05, q[0])); c = blend(c, C.skin, 0.8 * step(-1.82, -1.9, z)); c = blend(c, C.mask, 0.7 * step(-1.95, -2.08, z) * step(2.15, 2.18, p[1]));
    const r = spin(q, J.jaw, GAPE), up = egg(q, [0, 2.088, -1.92], [0.047, 0.05, 0.246]), dn = egg(r, [0, 2.118, -1.93], [0.043, 0.034, 0.216]), lo = lower(q) < upper(q), deep = step(-1.78, -1.66, z), inside = lo ? step(0.005, -0.001, dn) : step(0.005, -0.001, up), gullet = step(0.008, -0.015, egg(q, [0, 2.1, -1.67], [0.05, 0.05, 0.1])), k = max(inside, gullet);
    c = blend(c, C.lip, 0.8 * step(0.018, 0.006, lo ? abs(dn) : abs(up)) * step(-1.6, -1.7, z)); if (k > 0) { c = blend(c, blend(C.mouth, C.deep, max(deep, gullet)), k); rough = mix(rough, 0.32, k); }
  }
  return [...c.map(v => clamp(v * (1 + 0.16 * f + 0.1 * m))), rough];
};
const jawOf = p => { const q = sym(p); return p[2] < -1.56 ? step(-0.02, 0.02, upper(q) - lower(q)) * step(-1.57, -1.68, p[2]) : 0; };
const weigh = weigher(ID, { body: trunk, leg: q => min(leg(q), limb(q, [0.17, 1.46, 0], [0.2, 1.2, -0.17], 0.22)), arm: q => hypot(q[0] - 0.25, q[1] - 1.24, q[2] + 0.95) > 0.48 ? 9 : arm(q) - 0.015, soft: 0.12, jaw: jawOf });

const bits = [], pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: bone.endsWith("R") ? bone.slice(0, -1) + "L" : bone, far }); }, ivory = [...hex(0xe2d6b4), 0.34], claw = [...C.horn, 0.4];
const edge = (f, z, y) => { let x = 0.006; while (x < 0.2 && f([x, y, z]) < 0) x += 0.0015; return x; };
for (let i = 0; i < 11; i++) { const u = i / 10, z = mix(-2.18, -1.82, u), x = max(0.01 + 0.02 * u, edge(skull, z, 2.14) - 0.014), len = 0.036 * mix(0.75, 1.1, step(0, 0.35, u)) * mix(1, 0.6, step(0.5, 1, u)) * (1 + 0.15 * sin(i * 2.3)); pair(horn([x, 2.127, z], [0.1, -1, 0.1], [-0.05, 0, 0.6], len + 0.014, 0.0085, { flat: 0.6, n: 6, m: 4 }), ivory, "head"); }
for (let i = 0; i < 10; i++) { const u = i / 9, z = mix(-2.145, -1.83, u), x = max(0.01 + 0.02 * u, edge(chin, z, 2.085) - 0.012), len = 0.028 * (1 + 0.15 * sin(i * 1.9 + 1)), T = v => spin(v, [0, 0, 0], -GAPE); pair(horn(spin([x, 2.096, z], J.jaw, -GAPE), T([0.06, 1, 0.05]), T([0, 0, 0.5]), len + 0.012, 0.0075, { flat: 0.6, n: 6, m: 4 }), ivory, "jaw"); }
TOES.forEach(([, b, c]) => { const d = [c[0] - b[0], 0, c[2] - b[2]], l = hypot(...d), e = d.map(v => v / l); pair(horn([c[0] - e[0] * 0.012, 0.036, c[2] - e[2] * 0.012], [e[0], 0.15, e[2]], [0, -0.6, 0], 0.075, 0.018), claw, "toesR", true); });
pair(horn([0.13, 0.18, -0.285], [-0.08, 0.75, -0.75], [0, -2.4, -0.4], 0.22, 0.026, { n: 9, m: 9, flat: 0.55 }), claw, "toesR", true);      // the one it is known for
for (const a of [[0.262, 1.165, -1.3], [0.235, 1.15, -1.28], [0.225, 1.19, -1.2]]) pair(horn(a, [0, -0.1, -1], [0, -1.5, 0.3], 0.085, 0.012, { flat: 0.6 }), claw, "handR");
pair(eye(EYE, LOOK, R, { iris: 0xe9b93a, slit: 0 }), ivory, "head", true); pair(lid(EYE, R * 1.06, [0.45, 0.85, 0.3]), [...C.mask, 0.7], "lidR");
// The long feathers: a fan down the tail, a small wing on each arm, and a crest it cannot fold
const barred = (u, i) => { const b = step(-0.15, 0.15, sin(u * 13 + i * 0.35 + 1.5)); return [...blend(blend(C.bar, C.flank, 0.15), C.pale, b * 0.85 * step(0.1, 0.3, u)), 0.78]; }, dark = u => [...blend(C.back, C.bar, step(0.2, 0.8, u)), 0.78];
for (let i = 0; i < 19; i++) { const u = i / 18, z = mix(0.9, 3.1, u), bone = B.tail[clamp(Math.floor((z - 0.4) / 0.48), 0, 5)], len = mix(0.3, 0.56, sin(PI * min(1, u * 0.8 + 0.25))), out = mix(0.85, 0.28, u); pair(feather([0.03 - 0.018 * u, 1.52 + 0.01 * u, z], [out, 0.03, 1], [0, 1, 0], len, 0.125, { droop: -0.1, colour: v => barred(v, i * 0.4) }), null, bone, true); }
pair(feather([0.006, 1.55, 3.1], [0.09, 0.02, 1], [0, 1, 0], 0.5, 0.11, { droop: -0.08, colour: v => barred(v, 3) }), null, "tail6", true);
for (let i = 0; i < 8; i++) { const u = i / 7, a = [0, 1, 2].map(k => mix(J.foreR[k], J.handR[k], u * 1.05)); pair(feather([a[0] + 0.022, a[1] - 0.005, a[2]], [0.34 - 0.12 * u, -0.42 - 0.18 * u, mix(1, 0.42, u)], [1, 0.25, 0], mix(0.3, 0.46, u), 0.085, { droop: -0.12, colour: v => barred(v, i) }), null, u > 0.72 ? "handR" : "foreR", true); }
for (let i = 0; i < 6; i++) { const u = i / 5, a = [0, 1, 2].map(k => mix(J.armR[k], J.foreR[k], 0.25 + 0.7 * u)); pair(feather([a[0] + 0.05, a[1], a[2]], [0.3, -0.45, 1], [1, 0.3, 0], 0.24, 0.07, { droop: -0.1, colour: dark }), null, "armR"); }
for (let i = 0; i < 7; i++) { const u = i / 6, z = mix(-1.62, -1.24, u), y = mix(2.3, 2.16, u ** 1.6); pair(feather([0.012 + 0.012 * (i % 2), y, z], [0.16, mix(0.55, 0.75, u), 1], [0.3, 1, -0.5], mix(0.14, 0.2, sin(PI * u)), 0.05, { droop: -0.14, colour: v => [...blend(C.crest, C.mask, v), 0.7] }), null, u < 0.6 ? "head" : "neck3"); }
{ const P = [], N = [], I = [], m = 10, n = 8; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const u = j / m, a = i / n * 2 * PI, w = 0.022 * Math.sqrt(max(0, 1 - ((u - 0.35) / 0.66) ** 2)) + 0.001, c = spin([cos(a) * w, 2.096 + 0.008 * sin(u * 2.6) + sin(a) * w * 0.3, mix(-1.72, -2.06, u)], J.jaw, -GAPE); P.push(...c); N.push(...spin([cos(a) * 0.35, sin(a), 0], [0, 0, 0], -GAPE)); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b + n, b, a, a + n, b + n); } bits.push({ mesh: { P, N, I }, colour: [...hex(0xb0605c), 0.28], bone: "jaw" }); }

const Q = +process.env.Q || 1;
await cast(ID, [
  { name: "body", f: whole, lo: [-0.5, -0.03, -1.44], hi: [0.5, 2.36, 3.1], near: [0.0165 * Q, 0.0013, 25000], far: [0.032, 0.007, 4800], paint, weigh },
  { name: "head", f: whole, lo: [-0.2, 1.75, -2.3], hi: [0.2, 2.36, -1.39], near: [0.0066 * Q, 0.0005, 13000], far: [0.014, 0.0025, 2200], paint, weigh, slack: 3 }
], bits);
