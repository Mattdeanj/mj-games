// Hippopotamus. node tools/rig-hero/beasts/hippo.mjs
import { BEASTS, cast, sweep, egg, limb, join, cut, spin, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, weigher } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI } = Math, ID = "hippo", B = BEASTS[ID], J = B.joints, GAPE = B.gape, sym = p => [abs(p[0]), p[1], p[2]];

const trunk = sweep([[0, 0.99, 1.43, 0.13, 0.13, 0.17], [0, 0.99, 1.36, 0.28, 0.27, 0.34], [0, 0.99, 1.18, 0.47, 0.41, 0.5, 2.1], [0, 1.0, 0.82, 0.58, 0.47, 0.55, 2.2], [0, 1.0, 0.25, 0.67, 0.49, 0.62, 2.2], [0, 1.0, -0.32, 0.67, 0.5, 0.62, 2.2], [0, 1.01, -0.78, 0.56, 0.47, 0.54, 2.2], [0, 1.02, -1.08, 0.44, 0.4, 0.42, 2.2], [0, 1.02, -1.34, 0.34, 0.31, 0.32, 2.2]]);
const skull = sweep([[0, 1.06, -1.16, 0.3, 0.26, 0.26], [0, 1.09, -1.38, 0.265, 0.22, 0.24, 2.4], [0, 1.07, -1.58, 0.215, 0.175, 0.2, 2.5], [0, 1.03, -1.77, 0.245, 0.17, 0.17, 2.7], [0, 1.0, -1.95, 0.305, 0.18, 0.165, 2.7], [0, 0.98, -2.08, 0.28, 0.15, 0.14, 2.6]]);
const chin = sweep([[0, 0.8, -1.3, 0.25, 0.12, 0.18], [0, 0.765, -1.48, 0.235, 0.08, 0.16, 2.5], [0, 0.755, -1.72, 0.25, 0.075, 0.14, 2.7], [0, 0.765, -1.94, 0.285, 0.075, 0.13, 2.7], [0, 0.78, -2.04, 0.25, 0.065, 0.11, 2.5]]);
const EYE = J.lidR, LOOK = [0.85, 0.15, -0.5], R = 0.034, EAR = [0.225, 1.3, -1.26];
const upper = q => {
  let d = skull(q); if (d > 0.5) return d; d = cut(d, egg(q, [0, 0.83, -1.84], [0.215, 0.085, 0.3]), 0.03);
  d = join(d, egg(q, [0.175, 1.265, -1.48], [0.062, 0.062, 0.1]), 0.07); d = cut(d, egg(q, [0.215, 1.285, -1.5], [0.04, 0.036, 0.05]), 0.018);      // the eyes stand up on their own bumps, out of the water when nothing else is
  d = join(d, egg(q, [0.15, 1.155, -1.97], [0.07, 0.05, 0.085]), 0.06); d = cut(d, egg(q, [0.155, 1.2, -2.0], [0.022, 0.03, 0.045]), 0.014);      // and so do the nostrils
  d = join(d, egg(q, [0.24, 0.97, -1.98], [0.1, 0.12, 0.12]), 0.08); return join(d, egg(q, [0.24, 0.99, -1.4], [0.075, 0.13, 0.15]), 0.1);      // the cushions over the tusks, and the jaw muscle
};
const lower = p => { const q = spin(p, J.jaw, GAPE); let d = chin(q); return d > 0.5 ? d : cut(d, egg(q, [0, 0.865, -1.82], [0.2, 0.07, 0.27]), 0.025); };
const face = q => { const a = upper(q), b = lower(q), near = step(-1.68, -1.44, q[2]); let d = join(a, b, 0.012 + 0.14 * near); return join(d, limb(q, [0.21, 0.93, -1.42], spin([0.21, 0.78, -1.5], J.jaw, -GAPE), 0.07, 0.065), 0.09); };
const ear = q => join(limb(q, EAR, [0.25, 1.38, -1.25], 0.028, 0.03), cut(egg(q, [0.262, 1.415, -1.255], [0.042, 0.058, 0.03]), egg(q, [0.272, 1.425, -1.283], [0.026, 0.04, 0.02]), 0.01), 0.02);
const toes = (q, c) => { let d = egg(q, [c[0], 0.1, c[2] - 0.02], [0.15, 0.115, 0.165]); for (const [x, z] of [[-0.1, -0.1], [-0.035, -0.155], [0.04, -0.155], [0.105, -0.095]]) d = join(d, egg(q, [c[0] + x, 0.055, c[2] + z], [0.05, 0.058, 0.065]), 0.02); return d; };
const front = q => { const far = hypot(q[0] - 0.4, max(0, q[1] - 0.9), q[2] + 0.65); if (far > 0.75) return far - 0.4; let d = limb(q, [0.36, 0.86, -0.7], [0.41, 0.5, -0.56], 0.26, 0.175); d = join(d, limb(q, [0.42, 0.48, -0.56], [0.42, 0.16, -0.64], 0.165, 0.125), 0.1); return join(d, toes(q, J.handR), 0.07); };
const hind = q => { const far = hypot(q[0] - 0.4, max(0, q[1] - 0.9), q[2] - 0.7); if (far > 0.85) return far - 0.45; let d = limb(q, [0.32, 0.93, 0.76], [0.4, 0.55, 0.58], 0.36, 0.2); d = join(d, limb(q, [0.42, 0.52, 0.58], [0.42, 0.17, 0.74], 0.175, 0.118), 0.12); return join(d, toes(q, J.footR), 0.07); };
const tail = q => limb(q, [0, 1.16, 1.36], [0, 0.72, 1.5], 0.065, 0.034);
const whole = p => {
  const q = sym(p); let d = trunk(q); d = join(d, min(front(q), hind(q)), 0.14); d = join(d, tail([q[0] * 0.7, q[1], q[2]]), 0.05); if (q[2] < -0.55) { d = join(d, face(q), 0.14); d = join(d, limb(q, [0, 0.74, -1.3], [0, 0.66, -0.95], 0.2, 0.24), 0.2); d = join(d, ear(q), 0.02); } d = max(d, 0.004 - q[1]); if (abs(d) > 0.2) return d;
  let r = 0.009 * clouds(p, 2.4, 2) + 0.0035 * clouds(p, 9, 2); const z = q[2], y = q[1]; if (z < -0.72 && z > -1.35) r += 0.007 * sin((z + (y - 1) * 0.35) * 42 + 1.5 * noise(y * 4, z * 3, 2)) * step(1.35, 0.9, y) * step(-0.72, -0.85, z) * step(-1.35, -1.25, z);      // folds of the neck
  r += 0.005 * step(0.25, 0.4, q[0]) * sin(y * 60 + 3 * noise(z * 6, y * 3, 1)) * step(0.62, 0.45, y) * step(0.16, 0.25, y); return d - r;
};

const C = { back: hex(0x5a4c4e), flank: hex(0x7b6262), belly: hex(0xc29084), pink: hex(0xc98f82), mouth: hex(0xc4756c), deep: hex(0x5a2422), nail: hex(0x4a3d38), dark: hex(0x3a3032) };
const paint = (p, n) => {
  const q = sym(p), z = p[2], y = p[1], m = clouds(p, 1.6), f = clouds(p, 8, 2), h = clamp(0.5 + 0.6 * (y - 0.82) / 0.5 + n[1] * 0.2 + 0.18 * m); let c = blend(blend(C.belly, C.flank, step(0.08, 0.42, h)), C.back, step(0.45, 0.85, h)); c = blend(c, C.flank, step(0.55, 0.35, y) * step(0.2, 0.3, q[0]) * 0.8); let rough = 0.52 + 0.1 * f;
  c = blend(c, C.dark, 0.35 * step(0.1, 0.5, clouds(p, 5, 2)) * step(0.5, 0.8, h));
  if (z < -1.15) {
    c = blend(c, C.pink, 0.65 * step(0.085, 0.045, egg(q, [0.2, 1.28, -1.5], [0.03, 0.03, 0.04]) + 0.015 * f)); c = blend(c, C.pink, 0.55 * step(1.02, 0.86, y + 0.05 * f) * step(-1.5, -1.8, z)); c = blend(c, C.pink, 0.7 * step(0.012, 0, ear(q)) * step(-0.1, -0.5, n[2])); for (const k of [0, 1, 2]) c = blend(c, C.dark, 0.5 * step(0.012, 0.006, hypot(q[0] - 0.16 - k * 0.045, y - 1.02 + k * 0.03, 0)) * step(-2, -2.05, z));
    const r = spin(q, J.jaw, GAPE), up = egg(q, [0, 0.83, -1.84], [0.225, 0.095, 0.312]), dn = egg(r, [0, 0.865, -1.82], [0.21, 0.08, 0.282]), lo = lower(q) < upper(q), deep = step(-1.68, -1.5, z), inside = lo ? step(0.012, -0.002, dn) : step(0.012, -0.002, up), gullet = step(0.02, -0.03, egg(q, [0, 0.84, -1.5], [0.15, 0.12, 0.2])), k = max(inside, gullet); if (k > 0) { c = blend(c, blend(C.mouth, C.deep, max(deep, gullet)), k); rough = mix(rough, 0.25, k); }
  }
  return [...c.map(v => clamp(v * (1 + 0.1 * f + 0.1 * m))), rough];
};
const jawOf = p => { const q = sym(p); return p[2] < -1.3 ? step(-0.05, 0.05, upper(q) - lower(q)) * step(-1.32, -1.52, p[2]) : 0; };
const weigh = weigher(ID, { body: q => min(trunk(q), tail(q) - 0.02, q[2] < -1.1 ? face(q) : 9), leg: (q, i) => i ? min(hind(q), limb(q, J.thighR, J.shinR, 0.3)) : min(front(q), limb(q, J.humR, J.radR, 0.24)), soft: 0.16, jaw: jawOf });

const bits = [], pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: bone.endsWith("R") ? bone.slice(0, -1) + "L" : bone, far }); }, ivory = [...hex(0xdccfa2), 0.35], T = v => spin(v, [0, 0, 0], -GAPE), low = (x, y, z, d, b, len, r, o) => horn(spin([x, y, z], J.jaw, -GAPE), T(d), T(b), len, r, o);
pair(low(0.215, 0.8, -1.95, [0.28, 1, -0.28], [-0.1, 0.05, 0.9], 0.27, 0.036, { n: 9, m: 7 }), ivory, "jaw", true); pair(low(0.055, 0.81, -1.96, [0.06, 0.45, -1], [0, 0.35, 0], 0.17, 0.024), ivory, "jaw"); pair(low(0.12, 0.81, -1.97, [0.12, 0.7, -0.8], [0, 0.3, 0], 0.11, 0.019), ivory, "jaw");      // the tusks, and the spikes between them
pair(horn([0.2, 0.9, -1.93], [0.15, -1, -0.15], [0, 0, 0.5], 0.13, 0.03), ivory, "head"); for (const [x, z] of [[0.05, -2.02], [0.12, -2.01]]) pair(horn([x, 0.9, z], [0.05, -1, -0.2], [0, 0, 0.3], 0.085, 0.017), ivory, "head");
for (let i = 0; i < 5; i++) { const z = -1.72 + i * 0.065; pair(horn([0.165 - 0.006 * i, 0.91, z], [0, -1, 0], [0, 0, 0], 0.05, 0.026, { m: 2, tip: 0.6 }), ivory, "head"); pair(low(0.165 - 0.006 * i, 0.79, z, [0, 1, 0], [0, 0, 0], 0.05, 0.026, { m: 2, tip: 0.6 }), ivory, "jaw"); }
for (const [c, bone] of [[J.handR, "handR"], [J.footR, "footR"]]) for (const [x, z] of [[-0.1, -0.155], [-0.035, -0.212], [0.04, -0.212], [0.105, -0.15]]) pair(horn([c[0] + x, 0.055, c[2] + z + 0.01], [x * 1.5, -0.45, -1], [0, 0, 0], 0.035, 0.03, { m: 2, tip: 0.65, flat: 0.8 }), [...C.nail, 0.5], bone);
pair(eye(EYE, LOOK, R, { iris: 0x6b3a1c, slit: 0 }), ivory, "head", true); pair(lid(EYE, R * 1.07, [0.4, 0.9, 0.1]), [...C.flank, 0.55], "lidR");
{ const P = [], N = [], I = [], m = 10, n = 10; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const u = j / m, a = i / n * 2 * PI, w = 0.125 * Math.sqrt(max(0, 1 - ((u - 0.4) / 0.61) ** 2)) + 0.004, c = spin([cos(a) * w, 0.805 + 0.02 * sin(u * 2.6) + sin(a) * w * 0.3, mix(-1.5, -1.93, u)], J.jaw, -GAPE); P.push(...c); N.push(...T([cos(a) * 0.35, sin(a), 0])); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b + n, b, a, a + n, b + n); } bits.push({ mesh: { P, N, I }, colour: [...hex(0xcf8078), 0.25], bone: "jaw" }); }

const Q = +process.env.Q || 1;
await cast(ID, [
  { name: "body", f: whole, lo: [-0.85, -0.03, -1.12], hi: [0.85, 1.62, 1.68], near: [0.0215 * Q, 0.0016, 19000], far: [0.042, 0.009, 4200], paint, weigh },
  { name: "head", f: whole, lo: [-0.48, 0.2, -2.32], hi: [0.48, 1.56, -1.07], near: [0.0142 * Q, 0.001, 15000], far: [0.03, 0.005, 2400], paint, weigh, slack: 3 }
], bits);
