// The princess and her dappled grey mare. node tools/rig-hero/beasts/princess.mjs
import { cast, clouds, noise, clamp, mix, step, hex, blend, ball, egg, limb, join, cut, horn, flip, other, sweep } from "./sculpt.mjs";
import { horse, bridle, strap, trunk, headS, bare, ring, BIT, rnd, lock, spineOf } from "./horse.mjs";
import { J, face, fist, HAND, inHead, HEAD, sym, weighTorso, weighArm, weighLeg, on, sided, skinOf } from "./rider.mjs";
const { abs, sin, cos, max, min, hypot, PI, atan2, sqrt } = Math, ID = "princess";
const C = { pale: hex(0xbab7b2), grey: hex(0x6c6a6a), dark: hex(0x2f2d2f), white: hex(0xf1eee8), ivory: hex(0xe8dcc6), gold: hex(0xe0aa3e), rose: hex(0xb01f56), deep: hex(0x74103a), blush: hex(0xe7a9b9), cream: hex(0xf2e4cf), skin: hex(0xa8714a), hair: hex(0x2a150c), boot: hex(0xd9c6a8), ruby: hex(0xc01530), blue: hex(0x2f6fc4) };
const grain = (c, p, f = 14, k = 0.14, r = 0.72) => [...c.map(v => clamp(v * (1 + k * clouds(p, f, 2)))), r], gold = [...C.gold, 0.16];

// ---- the mare: light grey with dapples over the quarters and the barrel, darker at the knees
const dapple = p => { const s = 15, u = p[1] * s, v = p[2] * s, w = p[0] * s * 0.6; return noise(u, v, w) * 0.75 + 0.25 * noise(u * 2.1, v * 2.1, w); };
const coat = (p, n, q) => {
  const [x, y, z] = q, m = clouds(p, 2.2), f = clouds(p, 11, 2), on = step(0.75, 1.0, y) * step(1.75, 1.5, y) * mix(0.55, 1, step(-0.8, -0.5, z)); let c = blend(C.pale, C.grey, 0.75 * on * (0.7 + 0.5 * m)); c = blend(c, C.white, 0.8 * on * step(0.05, 0.4, dapple(p))); c = blend(c, C.dark, 0.85 * step(0.8, 0.5, y + 0.05 * m) * step(0.1, 0.24, y)); c = blend(c, C.grey, 0.5 * step(0.95, 0.7, y));
  const h = headS(q); if (z < -1) c = blend(c, C.grey, 0.5 * step(0.3, 0.48, h[1])); return [...c.map(v => v * (1 + 0.05 * f)), 0.5 + 0.04 * f];
};
const shell = (q, t) => { const b = bare(q); return max(b - t, -b - 0.014); }, box = (v, a, b) => max(a - v, v - b), cloth = q => max(box(q[2], -0.56, 0.42), 1.0 + 0.018 * abs(sin((q[2] + 0.56) * PI / 0.14)) - q[1]);
const tack = [
  { ...bridle(() => [...C.ivory, 0.66]) }, { f: q => { const h = headS(q); return q[2] > -0.95 ? 9 : hypot(max(0, abs(h[0]) - 0.0), h[1] - 0.083, h[2] - 0.099) - 0.013; }, col: () => [...C.ruby, 0.16], weigh: () => [["head", 1]] },
  { f: q => { const g = cloth(q); return g > 0.1 ? g : max(shell(q, 0.018), g); }, col: p => { const q = sym(p), e = -cloth(q); return e < 0.03 ? gold : e < 0.04 ? [...C.rose, 0.85] : hypot(((q[2] + 0.07 + 10) % 0.14) - 0.07, ((q[1] + 10) % 0.14) - 0.07) < 0.016 ? gold : grain(C.cream, p, 50, 0.06, 0.88); } },
  { f: q => { let d = egg(q, [0, 1.56, -0.34], [0.13, 0.09, 0.06]); d = join(d, egg(q, [0, 1.5, -0.13], [0.17, 0.1, 0.27]), 0.05); return join(d, max(egg([q[0], q[1], q[2] - (q[1] - 1.6) * 0.35], [0, 1.55, 0.13], [0.16, 0.1, 0.03]), 1.48 - q[1]), 0.03); }, col: p => grain(C.ivory, p, 20, 0.08, 0.66), weigh: () => [["spine1", 1]] },
  { f: q => max(abs(hypot(q[0] - 0.352, (q[1] - 1.022) * 0.92) - 0.07) - 0.0075, abs(q[2] + 0.325) - 0.02), col: () => gold, weigh: sided("rFoot") },
  { f: q => q[1] > 1.25 ? q[1] - 1.22 : max(trunk(q) - 0.014, -trunk(q) - 0.014, abs(q[2] + 0.3) - 0.036), col: () => [...C.ivory, 0.75], weigh: spineOf(ID) },
  { f: q => q[2] > -0.38 ? q[2] + 0.4 : max(shell(q, 0.014), min(max(abs((q[1] - 1.38) * 0.87 + (q[2] + 0.42) * -0.5) - 0.02, -0.8 - q[2]), max(abs(q[1] - 1.17) - 0.02, q[2] + 0.72))), col: p => { const q = sym(p), a = q[2] < -0.72 ? q[0] : q[2]; return abs(((a + 5) % 0.07) - 0.035) < 0.011 ? [...C.ruby, 0.66] : gold; } }
];
const H = horse(ID, { coat, hoof: hex(0x8f8273), muzzle: hex(0x423c40), rim: hex(0x3a3336), iris: 0x2a1710, mane: { root: hex(0x66656a), tip: hex(0xdcd8d2), len: 0.38, tail: 1.06, rough: 0.5 }, tack }), bits = H.bits;
const pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: other(bone), far }); }; pair(ring(BIT, 0.028, 0.004), gold, "head");

// ---- the princess
const F = { w: 0.95, jaw: 0.84, chin: 0.97, brow: 0.72, nose: 0.86, eye: 1.16, smile: 7.5, skin: C.skin, blush: hex(0xb8604e), lip: hex(0xa83a45), lash: hex(0x120907), shade: hex(0x6a3626), hair: C.hair, iris: 0x5a3416, brows: { y: 0.0285, h: 0.0027 } }, me = face(F);
const torso = q => { let d = join(egg(q, [0, 1.8, -0.055], [0.115, 0.13, 0.09]), egg(q, [0, 1.985, -0.055], [0.138, 0.14, 0.098]), 0.08); d = join(d, egg(q, [0.052, 1.985, -0.112], [0.058, 0.058, 0.05]), 0.055); d = join(d, limb(q, [0, 2.095, -0.045], [0.125, 2.07, -0.045], 0.046, 0.04), 0.05); return join(d, me.neck(q), 0.03); };
const low = q => 2.055 + 0.9 * q[0] * q[0] + (q[2] > -0.04 ? 0.03 : 0), puff = q => egg(q, [0.172, 2.085, -0.05], [0.066, 0.072, 0.066]) + 0.005 * sin(atan2(q[2] + 0.05, q[0] - 0.172) * 9), arm = q => join(limb(q, J.rArmR, J.rForeR, 0.044, 0.035), limb(q, J.rForeR, J.rHandR, 0.036, 0.025), 0.02);
// The gown: over her lap and down both sides of the mare, in folds, longer behind
const hem = q => 1.02 + 0.5 * max(0, -q[2] - 0.34) ** 1 + 0.9 * max(0, q[2] - 0.22) + 0.012 * sin(q[2] * 34);
const gown = q => {
  const over = trunk(q), h = clamp((1.6 - q[1]) / 0.6), fold = 0.016 * h * sin(q[2] * 42 + 3 * noise(q[2] * 5, q[1] * 2, 3)) + 0.006 * sin(q[1] * 30 + q[2] * 16) * step(1.45, 1.6, q[1]);
  let d = max(over - 0.05 - 0.03 * h, -0.47 - q[2], q[2] - 0.5); d = join(d, egg(q, [0, 1.68, -0.03], [0.165, 0.115, 0.15]), 0.07); d = join(d, limb(q, [0.095, 1.67, -0.085], [0.305, 1.44, -0.345], 0.095, 0.085), 0.08); d = join(d, limb(q, [0.305, 1.44, -0.33], [0.335, 1.05, -0.19], 0.085, 0.1), 0.07); return max(d + fold, hem(q) - q[1], q[1] - 1.79);
};
const boots = q => { let d = limb(q, [0.335, 1.25, -0.28], [0.345, 1.06, -0.21], 0.046, 0.038); d = join(d, limb(q, [0.346, 1.035, -0.215], [0.354, 1.01, -0.33], 0.035, 0.03), 0.03); d = join(d, limb(q, [0.354, 1.01, -0.33], [0.358, 1.004, -0.4], 0.029, 0.015), 0.02); return max(d, 0.98 - q[1]); };
const weighGown = (p, q) => { const u = step(1.56, 1.25, p[1]), s = p[0] >= 0 ? "R" : "L", front = step(0.02, -0.14, p[2]), leg = step(0.06, 0.2, q[0]), o = [], put = (n, w) => w > 0.003 && o.push([n, w]); const back = step(0.0, 0.2, p[2]) * step(1.72, 1.6, p[1]); let w = 1; const c = (1 - leg * max(front, u)) * w; put(back > 0.5 ? "spine1" : "rHip", c); w -= c; if (w > 0) { const knee = step(1.52, 1.34, p[1]) * step(-0.5, -0.1, p[2] + 0.2); put("rFlap" + s, w * (1 - front) * u); const rest = w * (1 - (1 - front) * u); put("rThigh" + s, rest * (1 - u)); put("rCalf" + s, rest * u); } return o; };
const headf = q => me.f(inHead(q)), hairline = h => 0.062 - 1.5 * h[0] * h[0] - step(-0.045, -0.01, h[2]) * 0.075 - step(0.01, 0.05, h[2]) * 0.08;
const cap = q => { const h = inHead(q), [x, y, z] = h; return max(headf(q) - 0.011 - 0.0022 * sin(atan2(x, z + 0.02) * 26), hairline(h) + 0.12 * 0 - y); };
const mass = sweep([[0, 2.36, 0.0, 0.066, 0.03, 0.04], [0, 2.3, 0.032, 0.083, 0.05, 0.045], [0, 2.2, 0.052, 0.085, 0.045, 0.045], [0, 2.08, 0.07, 0.092, 0.04, 0.035], [0, 1.96, 0.085, 0.082, 0.038, 0.032], [0, 1.85, 0.085, 0.06, 0.03, 0.028], [0, 1.77, 0.08, 0.028, 0.016, 0.016]]), flow = p => mass([p[0] - 0.012 * sin(p[1] * 22), p[1], p[2]]) + 0.005 * sin(p[0] * 210 + 2.2 * sin(p[1] * 24)) + 0.004 * sin(p[1] * 40 + p[0] * 30);
const weighHair = p => { const a = step(2.3, 2.16, p[1]), b = step(2.08, 1.92, p[1]); return [["rHead", 1 - a], ["rHair1", a * (1 - b)], ["rHair2", a * b]].filter(e => e[1] > 0.003); };
const strand = p => grain(C.hair, [p[0] * 5, p[1] * 0.7, p[2] * 5], 24, 0.5, 0.6);
const crownY = h => h[1] - 0.079 + 0.28 * h[2], crown = q => { const h = inHead(q), r = hypot(h[0], (h[2] - 0.006) * 0.84), y = crownY(h), a = atan2(h[0], -(h[2] - 0.006)), peak = 0.014 + 0.03 * max(0, cos(a * 7)) ** 2 * (0.55 + 0.45 * cos(a)) ; return max(abs(r - 0.0765 - 0.12 * max(0, y)) - 0.0034, -0.004 - y, y - peak); };
const skins = [
  skinOf("princess", [
    { f: q => torso(q), col: (p, n, q) => { const e = p[1] - low(q); return e > 0.006 ? [...C.skin, 0.58] : e > -0.008 ? gold : p[1] < 1.79 ? gold : abs(q[0]) < 0.006 + 0.25 * max(0, p[1] - 1.9) && p[2] < -0.05 ? [...C.cream, 0.84] : grain(C.rose, p, 30, 0.1, 0.72); }, w: p => weighTorso(p) },
    { f: puff, col: p => grain(C.cream, p, 30, 0.06, 0.84), w: weighArm }, { f: q => max(arm(q), -(hypot(...sub3(q, J.rHandR)) - 0.018), q[1] - 2.06), col: (p, n, q) => hypot(...sub3(q, J.rHandR)) < 0.042 || (hypot(q[0] - 0.19, q[1] - 2.01, q[2] + 0.045) < 0.04 && q[1] > 1.995) ? gold : grain(C.rose, p, 30, 0.1, 0.72), w: weighArm }
  ], [-0.3, 1.74, -0.3], [0.3, 2.2, 0.1], [0.0055, 0.0005, 7000], [0.017, 0.004, 900], 2.6, 0.024),
  skinOf("gown", [{ f: gown, col: (p, n, q) => { const e = p[1] - hem(q); return e < 0.022 ? gold : e < 0.05 ? [...C.cream, 0.84] : e < 0.06 ? gold : grain(blend(C.rose, C.deep, 0.5 * step(0.2, -0.5, sin(q[2] * 42 + 3 * noise(q[2] * 5, q[1] * 2, 3))) * step(1.6, 1.3, p[1])), p, 24, 0.1, 0.72); }, w: weighGown }, { f: boots, col: p => p[1] < 0.987 ? [...C.boot.map(v => v * 0.5), 0.7] : grain(C.boot, p, 20, 0.1, 0.63), w: sided("rFoot") }], [-0.48, 0.96, -0.52], [0.48, 1.82, 0.54], [0.0098, 0.0009, 7000], [0.026, 0.006, 1500], 2.6, 0.02),
  skinOf("hands", [{ f: fist(0.88), col: () => [...C.skin, 0.58], w: sided("rHand") }], [-0.16, 1.66, -0.4], [0.16, 1.84, -0.18], [0.0052, 0.0006, 1700], [0.016, 0.003, 260]),
  skinOf("face", [{ f: headf, col: (p, n) => me.paint(inHead(p), n), w: on("rHead") }, { f: q => max(me.neck(q), 2.17 - q[1]), col: () => [...C.skin, 0.58], w: on("rHead") }, { f: cap, col: strand, w: on("rHead") }, { f: crown, col: () => gold, w: on("rHead") }], [-0.105, 2.15, -0.2], [0.105, 2.45, 0.08], [0.0033, 0.00028, 7600], [0.011, 0.002, 800]),
  skinOf("hair", [{ f: (q, p) => flow(p), col: strand, w: weighHair }], [-0.14, 1.72, -0.06], [0.14, 2.42, 0.17], [0.0062, 0.0007, 2400], [0.017, 0.004, 400])
];
function sub3(a, b) { return a.map((v, i) => v - b[i]); }
me.eyes(bits);
// curls on the ends and at the temples; lashes; jewels; the sceptre in her right hand
const M = { root: C.hair, tip: hex(0x5a3019), rough: 0.6, flat: 0.6, m: 7 }; for (let i = 0; i < 16; i++) { const k = (i - 7.5) / 7.5, y = 2.2 - 0.25 * rnd(), a = [k * 0.08, y, 0.06 + 0.045 * (1 - k * k) + 0.07 * (2.2 - y)]; bits.push({ mesh: lock(a, [k * 0.5, -0.8, 0.6], [k * -0.6, -1.2, -1.1 + 0.8 * rnd()], 0.3 + 0.1 * rnd(), 0.017, M), weigh: weighHair, far: i % 4 === 0 }); }
for (const s of [1, -1]) for (let i = 0; i < 2; i++) bits.push({ mesh: lock([s * 0.071, HEAD[1] + 0.035, HEAD[2] - 0.022 + 0.02 * i], [s * 0.35, -0.7, -0.25], [s * -0.3, -1.2, 0.5], 0.19 - 0.03 * i, 0.0095, M), bone: "rHead" });
for (let i = 0; i < 5; i++) { const a = [-0.55, 0.25, 0.62, 0.95, 0.4][i]; pair(horn([HEAD[0] + 0.0305 + 0.0135 * (a - 0.25) * 1.1, HEAD[1] + 0.0112 - 0.006 * (a - 0.1) ** 2, HEAD[2] - 0.0835 + 0.006 * a], [0.3 * a, 0.5, -0.9], [0, 0.9, 0], 0.0085, 0.0011, { n: 3, m: 2, tip: 0.2 }), [...hex(0x0c0605), 0.6], "rHead"); }
const gem = (c, r, col) => { const P = [], N = [], I = [], R = [[0, 1, 0], [0, -1, 0]]; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; R.push([cos(a), 0, sin(a)]); } for (const v of R) { P.push(...v.map((x, i) => c[i] + x * r)); N.push(...v); } for (let i = 0; i < 6; i++) I.push(0, 2 + i, 2 + (i + 1) % 6, 1, 2 + (i + 1) % 6, 2 + i); return { mesh: { P, N, I }, colour: [...col, 0.17] }; };
for (let i = -2; i <= 2; i++) { const a = i * 2 * PI / 7, y = 0.079 + 0.012 + 0.28 * 0.085 * cos(a) ; bits.push({ ...gem([sin(a) * 0.083, HEAD[1] + y, HEAD[2] + 0.006 - cos(a) * 0.097], i ? 0.0065 : 0.0095, i % 2 ? C.blue : C.ruby), bone: "rHead", far: !i }); }
bits.push({ ...gem([0, 2.035, -0.165], 0.011, C.blue), bone: "rBust" }); pair(gem([0.081, HEAD[1] - 0.042, HEAD[2] + 0.012], 0.0065, C.ruby).mesh, [...C.ruby, 0.17], "rHead");
{ const g = HAND.grip, U = HAND.U, at = t => g.map((v, i) => v + U[i] * t), rod = (a, b, ra, rb, col, n = 7) => { const d = U, M = horn(at(a), d, [0, 0, 0], b - a, ra, { n, m: 4, tip: 0.6 }); return { mesh: M, colour: col, bone: "rHandR", far: true }; };
  const tube = (a, b, r0, r1) => { const P = [], N = [], I = [], n = 8, X = HAND.O, Y = HAND.F; for (const [t, r] of [[a, r0], [b, r1]]) for (let i = 0; i < n; i++) { const w = i / n * 2 * PI, v = X.map((x, k) => x * cos(w) + Y[k] * sin(w)), c = at(t); P.push(...v.map((x, k) => c[k] + x * r)); N.push(...v); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, n + j, i, n + j, n + i); } return { mesh: { P, N, I }, colour: gold, bone: "rHandR", far: true }; };
  bits.push(tube(-0.13, 0.3, 0.0065, 0.0075), { ...gem(at(-0.14), 0.014, C.ruby), bone: "rHandR" }, tube(0.285, 0.3, 0.008, 0.02), tube(0.3, 0.31, 0.02, 0.012));
  // a five-pointed star, thick in the middle, on the end of it
  const P = [], N = [], I = [], c = at(0.385), X = HAND.O, Y = HAND.F, W = (x, u, y) => c.map((v, k) => v + X[k] * x + U[k] * u + Y[k] * y); for (const s of [1, -1]) { const b = P.length / 3; for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI, r = i % 2 ? 0.033 : 0.078, a2 = (i + 1) / 10 * 2 * PI, r2 = (i + 1) % 2 ? 0.033 : 0.078, k = P.length / 3, A = W(0, 0, 0.02 * s), B = W(sin(a) * r, cos(a) * r, 0), D = W(sin(a2) * r2, cos(a2) * r2, 0); const e1 = sub3(B, A), e2 = sub3(D, A); let m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = hypot(...m); m = m.map(v => v / l); if (m[0] * Y[0] * s + m[1] * Y[1] * s + m[2] * Y[2] * s < 0) m = m.map(v => -v); P.push(...A, ...B, ...D); N.push(...m, ...m, ...m); I.push(k, k + 1, k + 2); } }
  bits.push({ mesh: { P, N, I }, colour: [...hex(0xffd76a), 0.16], bone: "rHandR", far: true }); }
await cast(ID, [...H.skins, ...skins], bits);
