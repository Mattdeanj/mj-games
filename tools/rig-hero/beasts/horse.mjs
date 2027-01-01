// A riding horse, tacked up, for the two riders: horse(id, style) gives cast() its skins and its small hard things. cowboy.mjs and princess.mjs say what colour
// it is and what it wears. Built from a horse's own anatomy: withers 1.58 m, the head 0.62 m long, two and a half heads from chest to quarters.
import { BEASTS, sweep, ball, egg, limb, join, cut, noise, clouds, clamp, mix, step, hex, blend, horn, eye, lid, flip, follow, other, turned, weigher } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI, sqrt } = Math, R2 = Math.SQRT1_2;
export const sym = p => [abs(p[0]), p[1], p[2]];
// The head's own axes: s from the poll down to the lips, u out through the forehead.
export const headS = p => [p[0], ((1.9 - p[1]) + (-1.17 - p[2])) * R2, ((p[1] - 1.9) - (p[2] + 1.17)) * R2], headP = (x, s, u) => [x, 1.9 - (s - u) * R2, -1.17 - (s + u) * R2];

export const trunk = sweep([[0, 1.2, 0.87, 0.05, 0.07, 0.1], [0, 1.23, 0.79, 0.165, 0.2, 0.2], [0, 1.245, 0.62, 0.262, 0.262, 0.26, 2.1], [0, 1.235, 0.4, 0.278, 0.288, 0.29, 2.1], [0, 1.19, 0.14, 0.282, 0.298, 0.325, 2.1], [0, 1.16, -0.12, 0.285, 0.295, 0.35, 2.1], [0, 1.16, -0.35, 0.25, 0.365, 0.36, 1.95], [0, 1.17, -0.55, 0.212, 0.34, 0.31, 1.9], [0, 1.15, -0.7, 0.18, 0.2, 0.215, 2.1], [0, 1.14, -0.785, 0.12, 0.13, 0.13]]);
export const neck = sweep([[0, 1.2, -0.44, 0.165, 0.27, 0.3, 1.9], [0, 1.3, -0.61, 0.15, 0.25, 0.275, 1.9], [0, 1.45, -0.77, 0.114, 0.207, 0.222, 1.9], [0, 1.6, -0.92, 0.088, 0.165, 0.162, 1.9], [0, 1.75, -1.035, 0.073, 0.137, 0.118, 2], [0, 1.88, -1.12, 0.064, 0.1, 0.09, 2]]);
const H = (s, u) => headP(0, s, u), row = (s, u, ...r) => [...H(s, u), ...r], skull = sweep([row(-0.02, -0.01, 0.06, 0.055, 0.07), row(0.06, 0, 0.088, 0.066, 0.1), row(0.17, 0, 0.097, 0.072, 0.128, 2.2), row(0.28, 0, 0.083, 0.066, 0.105, 2.3), row(0.4, 0, 0.06, 0.057, 0.066, 2.3), row(0.5, 0, 0.052, 0.053, 0.053, 2.2), row(0.585, -0.002, 0.058, 0.052, 0.054, 2.3), row(0.635, -0.01, 0.042, 0.036, 0.04, 2.2)]);
const inHead = f => p => f(headS(p)), EYE = [0.083, 0.19, 0.03];
const face = p => {      // (p has x >= 0)
  let d = skull(p); if (d > 0.3) return d; const h = headS(p);
  d = join(d, egg(h, [0.045, 0.165, -0.07], [0.042, 0.09, 0.075]), 0.03);      // the cheek, flat and round
  d = join(d, limb(h, [0.072, 0.26, 0.004], [0.05, 0.4, 0.006], 0.014, 0.008), 0.03);      // the bone under the eye
  d = join(d, egg(h, [0.072, 0.168, 0.05], [0.026, 0.04, 0.022]), 0.025); d = cut(d, egg(h, [0.079, 0.105, 0.045], [0.014, 0.03, 0.02]), 0.03);      // the brow, and the hollow over it
  d = cut(d, egg(h, [0.1, 0.192, 0.03], [0.02, 0.026, 0.017]), 0.01);
  d = join(d, egg(h, [0.04, 0.585, 0.022], [0.026, 0.042, 0.032]), 0.02); d = cut(d, egg([h[0], h[1] + (h[2] - 0.03) * 0.5, h[2]], [0.066, 0.588, 0.026], [0.02, 0.011, 0.02]), 0.006);      // nostrils
  d = join(d, egg(h, [0, 0.6, -0.052], [0.03, 0.03, 0.014]), 0.02);      // the chin
  return max(d, -max(abs(h[2] + 0.021 + 0.25 * max(0, h[1] - 0.6)) - 0.0035, 0.5 - h[1], h[0] - 0.09));      // the mouth
};
const ear = p => { const a = [0.05, 1.95, -1.125], x = p[0] - a[0] - (p[1] - a[1]) * 0.08, y = p[1] - a[1], z = p[2] - a[2] + (p[1] - a[1]) * 0.12; if (y < -0.08 || y > 0.24) return hypot(x, max(-0.03 - y, y - 0.17, 0), z); const t = clamp(y / 0.165), r = 0.026 * sqrt(max(0.02, 1 - t ** 2.2)) * (0.72 + 0.6 * t * (1 - t) * 2); return cut(max(hypot(x, z * 0.95) - r, y - 0.166), egg([x, y, z], [0.016, 0.075, -0.018], [0.014, 0.062, 0.016]), 0.006); };

const fore = p => {
  const far = hypot(p[0] - 0.15, max(0, p[1] - 1.1, 0), p[2] + 0.52); if (far > 0.5) return far - 0.25; let d = join(egg(p, [0.115, 1.14, -0.56], [0.1, 0.23, 0.155]), limb(p, [0.14, 1.06, -0.66], [0.158, 0.92, -0.49], 0.09, 0.083), 0.1);
  d = join(d, limb(p, [0.162, 0.92, -0.485], [0.158, 0.56, -0.512], 0.082, 0.039), 0.05); d = join(d, egg(p, [0.158, 0.515, -0.515], [0.04, 0.055, 0.041]), 0.03);
  d = join(d, limb(p, [0.157, 0.49, -0.515], [0.155, 0.22, -0.51], 0.0265, 0.0235), 0.025); d = join(d, limb(p, [0.157, 0.47, -0.482], [0.155, 0.22, -0.483], 0.015, 0.016), 0.012); return ankle(p, d, 0.155, -0.505);
};
// From the fetlock down, the same on all four
const ankle = (p, d, x, z) => { d = join(d, egg(p, [x, 0.195, z + 0.002], [0.034, 0.04, 0.041]), 0.02); d = join(d, limb(p, [x, 0.17, z - 0.01], [x, 0.095, z - 0.06], 0.027, 0.03), 0.02); const h = hoof(p, x, z); return min(join(d, h + 0.004, 0.006), h); };
const hoof = (p, x, z) => { const t = clamp(1 - p[1] / 0.085), c = z - 0.068 - 0.024 * t, r = 0.043 + 0.016 * t, back = p[2] > c ? 1.06 : 0.98; return max((hypot(p[0] - x, (p[2] - c) / back) - r) * 0.95, p[1] - 0.085 - (p[2] - c) * -0.25, 0.002 - p[1]); };
const hind = p => {
  const far = hypot(p[0] - 0.15, max(0, p[1] - 1.1), p[2] - 0.55); if (far > 0.55) return far - 0.3; let d = limb(p, [0.115, 1.28, 0.52], [0.165, 1.02, 0.36], 0.185, 0.12); d = join(d, limb(p, [0.115, 1.2, 0.69], [0.15, 0.86, 0.56], 0.125, 0.065), 0.1);
  d = join(d, limb(p, [0.175, 1.0, 0.37], [0.152, 0.66, 0.605], 0.112, 0.041), 0.08); d = join(d, limb(p, [0.15, 0.9, 0.63], [0.15, 0.645, 0.685], 0.03, 0.021), 0.04);      // (the tendon to the point of the hock)
  d = join(d, egg(p, [0.15, 0.59, 0.635], [0.034, 0.062, 0.045]), 0.025); d = join(d, limb(p, [0.15, 0.56, 0.63], [0.15, 0.22, 0.582], 0.029, 0.0255), 0.025); d = join(d, limb(p, [0.15, 0.56, 0.665], [0.15, 0.22, 0.61], 0.016, 0.016), 0.012); return ankle(p, d, 0.15, 0.585);
};
const dock = p => limb(p, [0, 1.42, 0.76], [0, 1.2, 0.93], 0.05, 0.022);
export const bare = q => {      // the horse with nothing on
  let d = join(trunk(q), neck(q), 0.14); d = join(d, min(fore(q), hind(q)), 0.07); d = join(d, dock(q), 0.05); if (q[2] < -0.95) { d = join(d, face(q), 0.055); d = join(d, ear(q), 0.014); } return d;
};
const whole = p => {
  const q = sym(p); let d = bare(q); if (abs(d) > 0.12) return d; const [x, y, z] = q; let r = 0.004 * clouds(p, 3, 2);
  r += 0.006 * step(0.06, 0, abs(z - 0.28 + (y - 1.15) * 0.5)) * step(0.95, 1.1, y) * step(1.4, 1.2, y); r -= 0.007 * step(0.03, 0, abs(z + 0.42 - (y - 1.1) * 0.25)) * step(0.9, 1.05, y) * step(1.5, 1.3, y);      // the flank, and the groove behind the shoulder
  for (let k = 0; k < 6; k++) r += 0.0016 * step(0.026, 0, abs(z - 0.13 + k * 0.075 - (1.2 - y) * 0.25)) * step(0.98, 1.08, y) * step(1.38, 1.25, y); r -= 0.004 * step(0.04, 0, abs((y - 1.3) * 0.62 - (-z - 0.68) * 0.78 + 0.125)) * step(-0.62, -0.75, z) * step(-1.15, -1.05, z);      // ribs; the groove of the neck
  if (y > 0.25 && y < 1 && z > -0.62 && z < -0.4) r -= 0.003 * step(0.012, 0, abs(z + 0.487)) * step(0.56, 0.7, y); if (z < -1.1) r += 0.0022 * noise(x * 60, y * 22, z * 22) * step(0.1, 0.3, headS(q)[1]) * step(0.5, 0.4, headS(q)[1]);
  return d - r;
};

// ------------------------------------------------------------------------------------------------ what it is hung on
const body = q => min(join(trunk(q), neck(q), 0.1), dock(q) - 0.02, q[2] < -0.95 ? face(q) : 9);
const jaw = p => { const h = headS(p); return step(0.006, -0.006, h[2] + 0.021) * step(0.42, 0.53, h[1]); };
const core = id => { const J = BEASTS[id].joints; return weigher(id, { body, leg: (q, i) => (q[2] > 0) !== !!i ? 9 : i ? min(hind(q), limb(q, J.thighR, J.shinR, 0.18, 0.12)) : min(fore(q), limb(q, J.humR, J.radR, 0.12)), soft: 0.1, jaw }); };
// Down the back and nowhere else: saddle, mane
export const spineOf = id => { const B = BEASTS[id], J = B.joints, names = ["pelvis", ...B.spine], pts = [[0, 1.28, 0.9], ...B.spine.map(n => J[n]), B.nose]; return p => follow([0, p[1], p[2]], pts, names); };

// ------------------------------------------------------------------------------------------------ hair
// One lock: a curved, flattened cone, shaded from root to tip and a little different from the next
let seed = 11; export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function lock(a, d, b, len, r, { root, tip, flat = 0.45, n = 4, m = 7, rough = 0.5 }) {
  const M = horn(a, d, b, len, r, { n, m, flat, tip: 0.05 }), k = 0.82 + 0.36 * rnd(), C = []; for (let i = 0; i < M.P.length / 3; i++) { const u = min(1, Math.floor(i / n) / m), side = 0.9 + 0.2 * abs(((i % n) / n) * 2 - 1); C.push(...blend(root, tip, u).map(v => clamp(v * k * side)), rough); } return { ...M, C, root: a, len };
}
const part = (p, L) => clamp(hypot(p[0] - L.root[0], p[1] - L.root[1], p[2] - L.root[2]) / L.len);

// style: { coat(p, n, q): [r, g, b, rough], skinOf, mane: { root, tip, len, tail }, iris, tack: [{ f(q, p), col(p, q): [r, g, b, rough] }], tackBox }
export function horse(id, style) {
  const B = BEASTS[id], J = B.joints, weigh = core(id), back = spineOf(id), bits = [], Q = +process.env.Q || 1, M = style.mane;
  const paint = (p, n) => {
    const q = sym(p), [x, y, z] = q; let [r, g, b, rough] = style.coat(p, n, q), c = [r, g, b]; const h = headS(q);
    for (const [X, Z] of [[0.155, -0.505], [0.15, 0.585]]) if (y < 0.13 && abs(z - Z + 0.07) < 0.14) { const k = step(0.004, -0.001, y - 0.083 - (z - Z + 0.08) * -0.25); c = blend(c, blend(style.hoof, hex(0x1b1613), 0.35 * step(0.05, 0, y) + 0.25 * (0.5 + 0.5 * sin(y * 420))), k); rough = mix(rough, 0.44, k); }
    if (z < -1.05) {
      const in1 = step(0.004, -0.004, max(abs(h[2] + 0.021) - 0.006, 0.5 - h[1])), nos = step(0.004, -0.002, egg([h[0], h[1] + (h[2] - 0.03) * 0.5, h[2]], [0.064, 0.588, 0.026], [0.02, 0.012, 0.021])), soft = step(0.47, 0.57, h[1] + 0.02 * clouds(p, 9, 2)); c = blend(c, style.muzzle, 0.85 * soft); rough = mix(rough, 0.72, soft); c = blend(c, hex(0x1a0f0d), max(nos, in1 * 0.9));
      const e = egg(h, [0.09, 0.19, 0.03], [0.022, 0.032, 0.021]); c = blend(c, style.rim, 0.9 * step(0.008, 0, e)); const inner = egg([q[0] - 0.05 - (y - 1.95) * 0.08, y - 1.95, z + 1.125 + (y - 1.95) * 0.12], [0.016, 0.08, -0.018], [0.016, 0.066, 0.02]); c = blend(c, style.muzzle, 0.7 * step(0.003, -0.003, inner) * step(1.95, 1.98, y));
    } return [...c.map(v => clamp(v)), rough];
  };
  const put = (mesh, colour, bone, far) => bits.push({ mesh, colour, bone, far }), pair = (mesh, colour, bone, far) => { put(mesh, colour, bone, far); put(flip(mesh), colour, other(bone), far); };
  const E = J.lidR, look = [0.92, 0.12, -0.36], R = 0.022; pair(eye(headP(...EYE), look, R, { iris: style.iris, size: 1.15, white: 0x120b08, slit: 0 }), [0, 0, 0, 0], "head", true); pair(lid(headP(...EYE), R * 1.08, B.lid.up), [...style.rim, 0.6], "lidR");

  // the mane, to the right of the neck, off the crest in two layers; each lock swings on the mane bone nearest to it
  const crest = [[0, 1.5, -0.44], [0, 1.555, -0.56], [0, 1.66, -0.68], [0, 1.775, -0.79], [0, 1.885, -0.9], [0, 1.975, -1.0], [0, 1.99, -1.09]], along = t => { const i = min(5, Math.floor(t * 6)), f = t * 6 - i; return [0, mix(crest[i][1], crest[i + 1][1], f), mix(crest[i][2], crest[i + 1][2], f)]; };
  const hung = (L, k) => p => { const u = step(0.12, 0.75, part(p, L)), t = k * 3 - 0.5, i = clamp(Math.floor(t), 0, 1), f = clamp(t - i), o = back(L.root).map(([n, w]) => [n, w * (1 - u)]); o.push(["mane" + (i + 1), u * (1 - f)], ["mane" + (i + 2), u * f]); return o.filter(e => e[1] > 0); };
  const many = Math.round(M.locks || 34); for (const layer of [0, 1]) for (let i = 0; i < many; i++) { const t = clamp((i + 0.5 + (rnd() - 0.5) * 0.7) / many), a = along(t), len = (M.len || 0.3) * (0.8 + 0.35 * rnd()) * (0.72 + 0.4 * sin(PI * min(1, t * 0.9 + 0.1))), L = lock([a[0] + 0.004 - 0.012 * layer, a[1] - 0.012 + 0.006 * layer, a[2]], [0.75 + 0.3 * layer, 0.5, 0.1 + 0.2 * (rnd() - 0.5)], [0.1, -3.1 - layer * 0.5, 0.25 + 0.5 * (rnd() - 0.5)], len, 0.026 + 0.008 * rnd(), M); bits.push({ mesh: L, weigh: hung(L, t), far: i % 2 === 0 }); }
  for (let i = 0; i < 7; i++) { const a = [(i - 3) * 0.009, 1.985, -1.12], L = lock(a, [(i - 3) * 0.14, 0.35, -0.8], [(i - 3) * 0.05, -2.0, -0.15], 0.2 + 0.06 * rnd(), 0.015, M); bits.push({ mesh: L, bone: "head", far: i % 2 === 0 }); }
  // the tail
  const T = ["pelvis", ...B.tail], tp = [[0, 1.4, 0.7], ...B.tail.map(n => J[n]), B.tip]; for (let i = 0; i < (M.tails || 34); i++) { const k = i / (M.tails || 34), a = i * 2.4, s = k, y = 1.43 - 0.2 * s, z = 0.81 + 0.11 * s, rr = 0.03; const L = lock([cos(a) * rr, y + sin(a) * 0.012, z], [cos(a) * 0.35, 0.05 - 0.4 * s, 0.6], [cos(a) * 0.2, -3.6, -0.15 + 0.35 * sin(a)], (M.tail || 0.85) * (0.78 + 0.3 * rnd()) * (1 - 0.1 * s), 0.024 + 0.008 * rnd(), { ...M, m: 10 }); bits.push({ mesh: L, weigh: p => follow([0, p[1], p[2]], tp, T), far: i % 2 === 0 }); }

  // tack: every piece its own shape and colour, the nearest one painting the skin
  const tack = p => { const q = sym(p); let d = 9; for (const t of style.tack) d = min(d, t.f(q, p)); return d; }, tackPaint = (p, n) => { const q = sym(p); let d = 9, c = null; for (const t of style.tack) { const v = t.f(q, p); if (v < d) { d = v; c = t; } } return c.col(p, q, n); };
  const tackWeigh = p => { const q = sym(p); let d = 9, c = null; for (const t of style.tack) { const v = t.f(q, p); if (v < d) { d = v; c = t; } } if (c.weigh) return c.weigh(p, q); if (p[2] < -0.95) return [["head", 1]]; const o = new Map(); for (const [W, k] of [[weigh([p[0], p[1], p[2]]), 0.3], [back(p), 0.7]]) for (const [n, w] of W) o.set(n, (o.get(n) || 0) + w * k); return [...o]; };      // (leather and cloth follow the back, and a leg under them only a little)
  const skins = [
    { name: "body", f: whole, lo: [-0.4, 0.55, -0.97], hi: [0.4, 2.02, 1.04], near: [0.0135 * Q, 0.0013, 9000], far: [0.03, 0.008, 2200], paint, weigh },
    { name: "legs", f: p => max(whole(p), p[1] - 0.562), lo: [-0.25, -0.015, -0.68], hi: [0.25, 0.575, 0.78], near: [0.0088 * Q, 0.0009, 7000], far: [0.02, 0.005, 1700], paint, weigh, slack: 3 },
    { name: "head", f: p => max(whole(p), p[2] + 0.955), lo: [-0.2, 1.36, -1.72], hi: [0.2, 2.15, -0.945], near: [0.0068 * Q, 0.0006, 5600], far: [0.018, 0.004, 1500], paint, weigh, slack: 3, tint: 0.003 },
    { name: "saddle", f: tack, lo: [-0.45, 0.76, -0.95], hi: [0.45, 1.85, 0.6], near: [0.0088 * Q, 0.0009, 6000], far: [0.022, 0.005, 1300], paint: tackPaint, weigh: tackWeigh, slack: 3, tint: 0.006 },
    { name: "bridle", f: p => max(tack(p), p[2] + 0.95), lo: [-0.14, 1.4, -1.68], hi: [0.14, 2.06, -0.94], near: [0.0047 * Q, 0.0005, 3600], far: [0.014, 0.003, 700], paint: tackPaint, weigh: tackWeigh, slack: 3 }
  ];
  return { skins, bits };
}
// ------------------------------------------------------------------------------------------------ tack that both wear
const line = (q, a, b, w) => { const y = b[0] - a[0], z = b[1] - a[1], l = hypot(y, z), u = (q[1] - a[0]) * y / l + (q[2] - a[1]) * z / l, v = abs((q[1] - a[0]) * z / l - (q[2] - a[1]) * y / l); return max(v - w, -u, u - l); };
export const strap = (a, b, w, t = 0.007, of = bare) => q => { const g = line(q, a, b, w); return g > 0.08 ? g : max(of(q) - t, -t - of(q) - 0.012, g); };      // a band over the coat, between two points seen from the side
export const bridle = col => {
  const f = q => { if (q[2] > -0.9) return 9; const h = headS(q); if (h[1] < -0.25 || h[1] > 0.75) return 0.2; const s = face(q), seg = (a, b, w) => { const x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y), u = ((h[1] - a[0]) * x + (h[2] - a[1]) * y) / l, v = abs((h[1] - a[0]) * y - (h[2] - a[1]) * x) / l; return max(v - w, -u, u - l); };
    const nose = abs(h[1] - 0.385 + h[2] * 0.12) - 0.0115, brow = max(abs(h[1] - 0.095 - h[2] * 0.15) - 0.01, -0.02 - h[2]), cheek = max(seg([0.02, -0.012], [0.525, -0.02], 0.0085), 0.03 - h[0]), crown = max(abs(h[1] + 0.035 + h[2] * 0.3) - 0.012, -0.05 - h[2]), throat = max(seg([0.03, -0.02], [0.13, -0.16], 0.007), 0.0), band = min(nose, brow, cheek, throat); return min(max(s - 0.0085, -s - 0.02, band), max(min(s, neck(q)) - 0.008, -0.03 - min(s, neck(q)), crown)); };
  return { f, col, weigh: () => [["head", 1]] };
};
// The ring at each end of the bit, standing out from the corner of the mouth
export const ring = (c, r, t, n = 14, m = 6) => { const P = [], N = [], I = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i / n * 2 * PI, b = j / m * 2 * PI, y = cos(a), z = sin(a); P.push(c[0] + sin(b) * t, c[1] + y * (r + cos(b) * t), c[2] + z * (r + cos(b) * t)); N.push(sin(b), y * cos(b), z * cos(b)); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = (i + 1) % n * m + j, c2 = i * m + (j + 1) % m, d = (i + 1) % n * m + (j + 1) % m; I.push(a, b, d, a, d, c2); } return { P, N, I }; };
export const BIT = headP(0.066, 0.525, -0.02);
