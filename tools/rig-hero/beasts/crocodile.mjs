// Nile crocodile. node tools/rig-hero/beasts/crocodile.mjs
import { BEASTS, cast, sweep, egg, limb, join, cut, spin, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, weigher } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI } = Math, ID = "crocodile", B = BEASTS[ID], J = B.joints, GAPE = B.gape, sym = p => [abs(p[0]), p[1], p[2]];

const trunk = sweep([[0, 0.455, -1.04, 0.165, 0.125, 0.14, 2.3], [0, 0.445, -0.78, 0.225, 0.155, 0.18, 2.3], [0, 0.44, -0.38, 0.3, 0.185, 0.215, 2.4], [0, 0.44, 0.12, 0.335, 0.195, 0.23, 2.5], [0, 0.44, 0.58, 0.255, 0.18, 0.195, 2.4], [0, 0.43, 0.98, 0.18, 0.165, 0.165, 2.4], [0, 0.42, 1.5, 0.13, 0.155, 0.145, 2.3], [0, 0.415, 2.05, 0.09, 0.145, 0.13, 2.2], [0, 0.4, 2.65, 0.055, 0.12, 0.105], [0, 0.39, 3.1, 0.03, 0.08, 0.07], [0, 0.385, 3.38, 0.01, 0.025, 0.022]]);
const skull = sweep([[0, 0.48, -0.99, 0.155, 0.085, 0.1, 2.5], [0, 0.485, -1.1, 0.175, 0.075, 0.1, 2.8], [0, 0.474, -1.25, 0.158, 0.072, 0.078, 2.8], [0, 0.453, -1.42, 0.13, 0.064, 0.058, 2.8], [0, 0.442, -1.6, 0.112, 0.056, 0.048, 2.8], [0, 0.436, -1.76, 0.1, 0.048, 0.044, 2.7], [0, 0.434, -1.87, 0.085, 0.041, 0.04, 2.6]]);
const chin = sweep([[0, 0.385, -1.03, 0.15, 0.055, 0.075, 2.4], [0, 0.368, -1.14, 0.158, 0.038, 0.068, 2.5], [0, 0.366, -1.28, 0.143, 0.032, 0.062, 2.5], [0, 0.37, -1.48, 0.115, 0.027, 0.054, 2.6], [0, 0.375, -1.7, 0.097, 0.023, 0.046, 2.6], [0, 0.378, -1.86, 0.08, 0.021, 0.038, 2.5]]);
const EYE = J.lidR, LOOK = [0.85, 0.35, -0.4], R = 0.022;
const upper = q => {
  let d = skull(q); if (d > 0.25) return d; d = cut(d, egg(q, [0, 0.386, -1.53], [0.08, 0.032, 0.36]), 0.012); d = join(d, egg(q, [0.07, 0.546, -1.165], [0.034, 0.032, 0.062]), 0.03); d = cut(d, egg(q, [0.092, 0.561, -1.172], [0.022, 0.021, 0.032]), 0.01);
  d = join(d, limb(q, [0.06, 0.53, -1.23], [0.045, 0.49, -1.42], 0.012, 0.008), 0.03); d = join(d, egg(q, [0.028, 0.474, -1.84], [0.03, 0.02, 0.035]), 0.02); d = cut(d, egg(q, [0.026, 0.496, -1.85], [0.01, 0.01, 0.017]), 0.006); d = join(d, egg(q, [0.145, 0.45, -1.1], [0.05, 0.055, 0.09]), 0.04);
  return d + 0.0045 * sin(q[2] * 44) * step(-1.25, -1.35, q[2]) * step(0.03, 0.06, q[0]);      // the wavy edge of the jaw
};
const lower = p => { const q = spin(p, J.jaw, GAPE); let d = chin(q); return d > 0.25 ? d : cut(d, egg(q, [0, 0.399, -1.5], [0.073, 0.023, 0.33]), 0.01) + 0.004 * sin(q[2] * 44 + 1.5) * step(-1.25, -1.35, q[2]) * step(0.03, 0.05, q[0]); };
const face = q => { const a = upper(q), b = lower(q), near = step(-1.28, -1.12, q[2]); let d = join(a, b, 0.006 + 0.06 * near); return join(d, limb(q, [0.13, 0.44, -1.1], spin([0.13, 0.37, -1.14], J.jaw, -GAPE), 0.042, 0.04), 0.05); };
const foot = (q, c, n) => { let d = egg(q, [c[0], 0.045, c[2] - 0.01], [0.055, 0.045, 0.07]); for (let i = 0; i < n; i++) { const a = mix(-0.55, 0.75, i / (n - 1)), L = 0.13 - 0.02 * abs(i - 1.5); d = join(d, limb(q, [c[0] + sin(a) * 0.03, 0.04, c[2] - 0.03], [c[0] + sin(a) * L, 0.02, c[2] - cos(a) * L], 0.024, 0.015), 0.015); } return d; };
const front = q => { const far = hypot(q[0] - 0.3, max(0, q[1] - 0.45), q[2] + 0.4); if (far > 0.45) return far - 0.25; let d = limb(q, J.humR, J.radR, 0.1, 0.068); d = join(d, limb(q, J.radR, [0.35, 0.08, -0.42], 0.066, 0.042), 0.04); return join(d, foot(q, J.handR, 5), 0.03); };
const hind = q => { const far = hypot(q[0] - 0.3, max(0, q[1] - 0.45), q[2] - 0.58); if (far > 0.5) return far - 0.28; let d = limb(q, [0.17, 0.43, 0.62], J.shinR, 0.14, 0.086); d = join(d, limb(q, J.shinR, [0.35, 0.09, 0.64], 0.084, 0.05), 0.05); return join(d, foot(q, J.footR, 4), 0.035); };
// The armour of the back: keeled plates in rows across and along, as on the real ones
const plates = (q, t) => { const a = q[0] / 0.062, i = Math.round(a), u = abs(a - i) * 2, v = t / 0.088 + (i & 1) * 0.5, w = abs(v - Math.round(v)) * 2; return i > 4 ? 0 : max(0, 1 - u * u) * max(0, 1 - w ** 4) * (0.5 + 0.5 * (1 - u)); };
const whole = p => {
  const q = sym(p); let d = trunk(q); d = join(d, min(front(q), hind(q)), 0.07); if (q[2] < -0.85) { d = join(d, face(q), 0.06); } if (q[2] > -0.95) d = max(d, 0.003 - q[1]); if (abs(d) > 0.12) return d; const t = trunk.at(q), top = step(0.5, 0.56, q[1]) * step(-1.0, -0.86, q[2]) * step(2.3, 1.7, q[2]), side = step(0.56, 0.5, q[1]) * step(-0.9, -0.7, q[2]);
  return d - top * 0.019 * plates(q, t) - side * 0.005 * clouds(p, 14, 2) - 0.0035 * clouds(p, 6, 2) - 0.0025 * sin(t * 70) * step(1.0, 1.3, q[2]) * step(0.02, 0.05, q[0]) * step(3.3, 3, q[2]);
};

const C = { back: hex(0x49482f), flank: hex(0x7c7544), belly: hex(0xb9aa78), band: hex(0x25241a), mouth: hex(0xd9a07c), deep: hex(0x8a4f3c), lip: hex(0x8d8453), nail: hex(0x2b2820) };
const paint = (p, n) => {
  const q = sym(p), z = p[2], y = p[1], t = trunk.at(p), m = clouds(p, 2.4), f = clouds(p, 13, 2), on = step(0.3, 0.36, q[0]), h = clamp(0.5 + 0.5 * (y - mix(0.4, 0.12, on)) / mix(0.16, 0.3, on) + n[1] * 0.2 + 0.2 * m); let c = blend(blend(C.belly, C.flank, step(0.12, 0.4, h)), C.back, step(0.5, 0.85, h)); const s = step(0.1, 0.6, sin(t * 11.5 + 1.2 * m) + 0.5 * f) * step(0.3, 0.5, h) * step(-0.9, -0.5, z); c = blend(c, C.band, s * mix(0.5, 0.75, step(0.9, 1.6, z))); c = blend(c, C.band, 0.5 * step(0.25, 0.6, clouds(p, 9, 2)) * step(0.35, 0.6, h)); let rough = 0.62 + 0.1 * f;
  c = blend(c, C.flank, 0.55 * step(0.2, 0.3, q[0]) * step(0.36, 0.28, y) * step(-0.8, -0.7, z));
  if (z < -1.0) {
    const r = spin(q, J.jaw, GAPE), up = egg(q, [0, 0.386, -1.53], [0.084, 0.035, 0.366]), dn = egg(r, [0, 0.399, -1.5], [0.077, 0.026, 0.336]), lo = lower(q) < upper(q), deep = step(-1.3, -1.18, z), inside = lo ? step(0.005, -0.001, dn) : step(0.005, -0.001, up), gullet = step(0.01, -0.015, egg(q, [0, 0.4, -1.16], [0.095, 0.06, 0.12])), k = max(inside, gullet); c = blend(c, C.lip, 0.6 * step(0.02, 0.006, lo ? abs(dn) : abs(up))); if (lo) c = blend(c, C.lip, 0.35); if (k > 0) { c = blend(c, blend(C.mouth, C.deep, max(deep, gullet)), k); rough = mix(rough, 0.35, k); }
  }
  return [...c.map(v => clamp(v * (1 + 0.16 * f + 0.1 * m))), rough];
};
const jawOf = p => { const q = sym(p); return p[2] < -1.02 ? step(-0.02, 0.02, upper(q) - lower(q)) * step(-1.05, -1.18, p[2]) : 0; };
const weigh = weigher(ID, { body: q => min(trunk(q), q[2] < -0.9 ? face(q) : 9), leg: (q, i) => i ? hind(q) : front(q), soft: 0.07, jaw: jawOf });

const bits = [], pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: bone.endsWith("R") ? bone.slice(0, -1) + "L" : bone, far }); }, ivory = [...hex(0xe0d5b2), 0.35], T = v => spin(v, [0, 0, 0], -GAPE), edge = (f, z, y) => { let x = 0.006; while (x < 0.3 && f([x, y, z]) < 0) x += 0.0015; return x; };
for (let i = 0; i < 15; i++) { const u = i / 14, z = mix(-1.89, -1.24, u), x = max(0.02, edge(skull, z, 0.41) - 0.006), len = (i === 3 || i === 4 ? 0.05 : i === 9 ? 0.046 : 0.03) * (1 + 0.15 * sin(i * 2.3)); pair(horn([x, 0.412, z], [0.18, -1, 0], [-0.15, 0, 0.15], len + 0.012, 0.0085, { n: 6, m: 3 }), ivory, "head"); }
for (let i = 0; i < 14; i++) { const u = i / 13, z = mix(-1.875, -1.26, u), x = max(0.02, edge(chin, z, 0.38) - 0.005), len = (i === 3 ? 0.058 : i === 0 ? 0.045 : 0.027) * (1 + 0.15 * sin(i * 1.9 + 1)); pair(horn(spin([x, 0.386, z], J.jaw, -GAPE), T([0.2, 1, 0]), T([-0.15, 0, 0.1]), len + 0.01, 0.008, { n: 6, m: 3 }), ivory, "jaw"); }
for (let i = 0; i < 12; i++) { const z = 0.72 + i * 0.112, u = i / 11, bone = z < 0.81 ? "pelvis" : B.tail[clamp(Math.floor((z - 0.8) / 0.4), 0, 5)], x = mix(0.085, 0.02, u); let y = 0.7; while (trunk([x, y, z]) > 0.004) y -= 0.003; pair(horn([x, y - 0.015, z], [0.18, 1, 0.35], [0, -0.1, 0.6], mix(0.06, 0.115, u), 0.045, { n: 6, m: 3, flat: 0.28, tip: 0.02 }), [...blend(C.back, C.band, 0.4), 0.65], bone, true); }      // two crests down the tail
for (let i = 0; i < 11; i++) { const z = 2.06 + i * 0.118, u = i / 10, bone = B.tail[clamp(Math.floor((z - 0.8) / 0.4), 0, 5)]; let y = 0.7; while (trunk([0, y, z]) > 0.004) y -= 0.003; bits.push({ mesh: horn([0, y - 0.02, z], [0, 1, 0.45], [0, -0.1, 0.6], mix(0.14, 0.075, u), 0.052, { n: 6, m: 3, flat: 0.22, tip: 0.02 }), colour: [...blend(C.back, C.band, 0.5), 0.65], bone, far: true }); }      // that run together into one
for (const [c, bone, n] of [[J.handR, "handR", 5], [J.footR, "footR", 4]]) for (let i = 0; i < 3; i++) { const a = mix(-0.55, 0.75, i / (n - 1)), L = 0.13 - 0.02 * abs(i - 1.5); pair(horn([c[0] + sin(a) * L, 0.026, c[2] - cos(a) * L], [sin(a), 0.1, -cos(a)], [0, -0.6, 0], 0.045, 0.012), [...C.nail, 0.45], bone); }
pair(eye(EYE, LOOK, R, { iris: 0xb8a13a, slit: 0.85 }), ivory, "head", true); pair(lid(EYE, R * 1.07, [0.3, 0.95, 0]), [...C.back, 0.6], "lidR");

const Q = +process.env.Q || 1;
await cast(ID, [
  { name: "body", f: whole, lo: [-0.6, -0.03, -0.98], hi: [0.6, 0.76, 3.46], near: [0.0165 * Q, 0.0011, 27000], far: [0.03, 0.006, 5000], paint, weigh },
  { name: "head", f: whole, lo: [-0.26, -0.18, -2.02], hi: [0.26, 0.68, -0.93], near: [0.0078 * Q, 0.0006, 13000], far: [0.0165, 0.003, 2200], paint, weigh, slack: 3 }
], bits);
