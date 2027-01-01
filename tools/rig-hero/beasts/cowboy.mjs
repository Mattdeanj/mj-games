// The cowboy and his bay quarter horse. node tools/rig-hero/beasts/cowboy.mjs
import { cast, clouds, noise, clamp, mix, step, hex, blend, ball, egg, limb, join, cut, horn, flip, other } from "./sculpt.mjs";
import { horse, bridle, strap, trunk, headS, bare, ring, BIT, rnd } from "./horse.mjs";
import { J, face, fist, HAND, inHead, HEAD, sym, weighTorso, weighArm, weighLeg, on, sided, skinOf } from "./rider.mjs";
const { abs, sin, cos, max, min, hypot, PI, atan2 } = Math, ID = "cowboy";
const C = { bay: hex(0x6e3d1f), dark: hex(0x3f2011), warm: hex(0x96602f), black: hex(0x15100d), white: hex(0xe9e1d2), strap: hex(0x5a2f17), saddle: hex(0x7a451f), pale: hex(0xa8743c), wool: hex(0xc9b48a), red: hex(0x8f2f1f), navy: hex(0x2b3550), shirt: hex(0x54718f), vest: hex(0x4b2c18), cotton: hex(0x2e3d5c), chaps: hex(0x6b4020), boot: hex(0x3a2014), felt: hex(0xb89a6a), band: hex(0x3c2416), scarf: hex(0xc98a1e), skin: hex(0xc08560), hair: hex(0x3a2415), steel: hex(0xb9b6ae) };
const grain = (c, p, f = 14, k = 0.14, r = 0.72) => [...c.map(v => clamp(v * (1 + k * clouds(p, f, 2)))), r];

// ---- the horse: bay, with black points, a star and a stripe, and one white sock
const coat = (p, n, q) => {
  const [x, y, z] = q, m = clouds(p, 2.2), f = clouds(p, 11, 2); let c = blend(C.bay, C.dark, 0.55 * step(1.3, 1.6, y) + 0.25 * m); c = blend(c, C.warm, 0.5 * step(1.0, 0.86, y) * step(0.5, 0.75, y) + 0.3 * step(0.3, 0.9, -n[1]) + 0.3 * step(0.1, 0.5, clouds(p, 3.1, 2)));
  c = blend(c, C.black, step(0.78, 0.5, y + 0.07 * m)); const h = headS(q); if (z < -1.0) { c = blend(c, C.dark, 0.5 * step(0.3, 0.5, h[1])); c = blend(c, C.white, step(0.004, -0.004, abs(p[0] + 0.004 * noise(h[1] * 30, 1, 2)) - mix(0.03, 0.011, step(0.12, 0.3, h[1])) + 0.004 * f) * step(0.02, 0.03, h[2]) * step(0.08, 0.13, h[1]) * step(0.53, 0.47, h[1])); }
  if (p[0] < 0 && z > 0.3) c = blend(c, C.white, step(0.3, 0.26, y + 0.03 * m)); return [...c.map(v => v * (1 + 0.08 * f + 0.06 * m)), 0.5 + 0.05 * f];
};
const strapCol = p => grain(C.strap, p, 20, 0.15, 0.66), hide = p => grain(C.saddle, p, 16, 0.18, 0.66), shell = (q, t) => { const b = bare(q); return max(b - t, -b - 0.014); }, box = (v, a, b) => max(a - v, v - b);
const tack = [
  bridle(strapCol),
  { f: q => { const g = max(box(q[2], -0.53, 0.3), 1.07 - q[1]); return g > 0.1 ? g : max(shell(q, 0.018), g); }, col: p => { const b = (1.5 - p[1]) * 34, s = ((b % 7) + 7) % 7, e = min(p[2] + 0.53, 0.3 - p[2], p[1] - 1.07); return grain(e < 0.022 ? C.red : s < 1 ? C.red : s < 1.6 ? C.navy : s > 4 && s < 4.6 ? C.navy : C.wool, p, 60, 0.2, 0.9); } },
  { f: q => { const g = max(box(q[2], -0.46, 0.23), 1.26 + 0.1 * abs(q[2] + 0.1) - q[1]); return g > 0.1 ? g : max(shell(q, 0.034), g); }, col: p => grain(C.saddle, p, 16, 0.18, 0.66) },
  { f: q => { let d = egg(q, [0, 1.585, -0.375], [0.125, 0.105, 0.055]); d = join(d, limb(q, [0, 1.64, -0.385], [0, 1.75, -0.425], 0.026, 0.019), 0.03); d = min(d, egg(q, [0, 1.762, -0.43], [0.036, 0.012, 0.036])); d = join(d, max(egg(q, [0, 1.5, -0.13], [0.16, 0.105, 0.27]), 0), 0.04); return join(d, max(egg([q[0], q[1], q[2] - (q[1] - 1.6) * 0.35], [0, 1.57, 0.13], [0.165, 0.125, 0.03]), 1.5 - q[1]), 0.03); }, col: p => p[1] > 1.735 && p[2] < -0.3 ? grain(C.wool, p, 30, 0.1, 0.7) : hide(p), weigh: () => [["spine1", 1]] },
  { f: q => { const t = clamp((1.46 - q[1]) / 0.34); return max(abs(q[0] - mix(0.262, 0.318, t)) - 0.007, abs(q[2] + 0.2) - mix(0.055, 0.085, sin(PI * min(1, t * 1.1))), q[1] - 1.46, 1.1 - q[1]) ; }, col: hide, weigh: p => { const u = step(1.44, 1.2, p[1]); return [["spine1", 1 - u], ["rCalf" + (p[0] > 0 ? "R" : "L"), u]].filter(e => e[1] > 0); } },
  { f: q => max(abs(hypot(q[0] - 0.352, (q[1] - 1.022) * 0.92) - 0.07) - 0.008, abs(q[2] + 0.325) - 0.026), col: p => grain(C.pale, p, 20, 0.15, 0.6), weigh: sided("rFoot") },
  { f: q => q[1] > 1.3 ? q[1] - 1.28 : max(shell(q, 0.014), abs(q[2] + 0.37) - 0.04), col: p => grain(C.wool, p, 40, 0.2, 0.85) },
  { f: q => q[2] > -0.38 ? q[2] + 0.4 : max(shell(q, 0.011), min(max(abs((q[1] - 1.38) * 0.87 + (q[2] + 0.42) * -0.5 + 0.0) - 0.014, -0.8 - q[2]), max(abs(q[1] - 1.17) - 0.014, q[2] + 0.72))), col: strapCol }
];
const H = horse(ID, { coat, hoof: hex(0x3a322b), muzzle: hex(0x2a1c18), rim: hex(0x1c110c), iris: 0x3a1c0c, mane: { root: hex(0x0f0b09), tip: hex(0x241812), len: 0.3, tail: 0.86, rough: 0.42 }, tack }), bits = H.bits;
const pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }); bits.push({ mesh: flip(mesh), colour, bone: other(bone), far }); };
pair(ring(BIT, 0.03, 0.0042), [...C.steel, 0.16], "head"); for (let i = 0; i < 5; i++) bits.push({ mesh: ring([0.185 + 0.012 * i, 1.5 - 0.006 * i, -0.4 + 0.01 * (i % 2)], 0.115 + 0.006 * (i % 3), 0.0062, 22, 5), colour: [...hex(i % 2 ? 0xc7a468 : 0xb8935a), 0.8], bone: "spine1", far: i === 2 });      // his spare rope, coiled on the saddle

// ---- the man
const F = { w: 1, jaw: 1.06, chin: 1.02, brow: 1.05, nose: 1.08, eye: 0.98, smile: 3.5, skin: C.skin, blush: hex(0xa8583e), lip: hex(0x9a5848), lash: hex(0x24160e), hair: C.hair, stubble: hex(0x4a3324), iris: 0x4a6a78, brows: { y: 0.0265, h: 0.0042 } }, me = face(F);
const torso = q => { let d = join(egg(q, [0, 1.81, -0.055], [0.145, 0.14, 0.107]), egg(q, [0, 1.995, -0.058], [0.172, 0.158, 0.118]), 0.08); d = join(d, limb(q, [0, 2.1, -0.05], [0.14, 2.078, -0.05], 0.06, 0.056), 0.06); return join(d, limb(q, [0.02, 2.17, -0.02], [0.13, 2.1, -0.045], 0.032, 0.03), 0.05); };
const arms = q => join(limb(q, J.rArmR, J.rForeR, 0.06, 0.046), limb(q, J.rForeR, J.rHandR, 0.046, 0.033), 0.02) + 0.0035 * sin(q[1] * 95 + q[0] * 60) * step(0.14, 0.02, hypot(q[0] - 0.235, q[1] - 1.86, q[2] + 0.03));
const shirt = q => torso(q) + 0.0025 * sin(q[1] * 52 + q[0] * 22 + q[2] * 30) * step(1.98, 1.85, q[1]);
const legs = q => { let d = egg(q, [0, 1.69, -0.05], [0.168, 0.105, 0.128]); d = join(d, limb(q, [0.095, 1.675, -0.085], [0.305, 1.438, -0.345], 0.09, 0.066), 0.06); return join(d, limb(q, J.rCalfR, [0.343, 1.07, -0.222], 0.066, 0.052), 0.03); };
const chaps = q => { const d = legs(q) - 0.011; return max(d, 0.13 - q[0] + 0.25 * max(0, 1.62 - q[1]) * 0, 1.1 - q[1]); };
const boots = q => { let d = limb(q, [0.332, 1.2, -0.265], [0.345, 1.06, -0.21], 0.056, 0.046); d = join(d, limb(q, [0.346, 1.035, -0.215], [0.354, 1.012, -0.345], 0.041, 0.035), 0.03); d = join(d, limb(q, [0.354, 1.012, -0.345], [0.358, 1.008, -0.43], 0.034, 0.016), 0.02); d = max(d, 0.982 - q[1]); return min(d, max(limb(q, [0.345, 1.0, -0.19], [0.345, 0.965, -0.195], 0.03, 0.024), 0.95 - q[1])); };
const vest = q => { const d = torso(q) - 0.013, open = 0.03 + 0.16 * max(0, 1.98 - q[1]) + 0.35 * max(0, q[1] - 2.0); return max(d, -torso(q) - 0.02, 1.765 + (q[2] < 0 ? 0.0 : -0.01) - q[1], q[1] - 2.13, q[2] < -0.05 ? open - q[0] : -1, -(hypot(q[0] - 0.2, (q[1] - 2.06) * 0.8) - 0.075)); };
const scarf = q => { const y = q[1] - 2.14 + 0.25 * (q[2] + 0.05); return join(hypot(hypot(q[0], q[2] + 0.045) - 0.062, y) - 0.021 + 0.004 * sin(Math.atan2(q[0], q[2]) * 9), egg([q[0], q[1], q[2] - (q[1] - 2.1) * -0.35], [0, 2.1, -0.165], [0.052 * clamp((q[1] - 2.02) / 0.1, 0.1, 1) + 0.004, 0.075, 0.012]), 0.02); };
const brimY = h => 0.064 + 2.1 * max(0, abs(h[0]) - 0.055) ** 2 - 0.55 * h[2] * h[2] * (h[2] < 0 ? 1.1 : 0.7), hatP = p => { const h = inHead(p), a = 0.05; return [h[0], h[1] * cos(a) - h[2] * sin(a), h[2] * cos(a) + h[1] * sin(a)]; };
const hat = q => { const h = hatP(q), [x, y, z] = h; const e = hypot(x / 0.172, (z - 0.004) / 0.212); let b = hypot(max(0, abs(y - brimY(h)) * 0.9 - 0.001), max(0, (e - 0.97) * 0.17)) - 0.0052; const t = clamp((y - 0.05) / 0.14), k = hypot(x / mix(0.083, 0.064, t), (z - 0.008) / mix(0.1, 0.088, t)); let c = max((k - 1) * 0.075, y - 0.182 + 0.3 * x * x, 0.05 - y); c = cut(c, limb(h, [0, 0.212, -0.09], [0, 0.205, 0.07], 0.034, 0.03), 0.03); c = cut(c, ball(h, [0.083, 0.165, -0.07], 0.034), 0.03); return join(b, c - 0.002, 0.012); };
const headf = q => me.f(inHead(q)), hairf = q => { const h = inHead(q), [x, y, z] = h, line = 0.05 - step(-0.045, -0.02, z) * 0.06 - step(0.02, 0.05, z) * 0.055 - step(0.05, 0.085, z) * 0.02; return max(headf(q) - 0.007, line - y); }, tash = q => { const h = inHead(q); return join(limb(h, [0.006, -0.0475, -0.0965], [0.026, -0.0545, -0.086], 0.0085, 0.007), limb(h, [0.026, -0.0545, -0.086], [0.036, -0.0665, -0.073], 0.007, 0.003), 0.006); };
const skins = [
  skinOf("man", [
    { f: shirt, col: (p, n, q) => grain(C.shirt, p, 40, 0.1, 0.84), w: weighTorso }, { f: vest, col: p => grain(C.vest, p, 18, 0.25, 0.7), w: weighTorso }, { f: scarf, col: p => { const s = sin(p[0] * 260) * sin(p[1] * 260); return grain(s > 0.72 ? C.white : C.scarf, p, 30, 0.1, 0.84); }, w: on("rBust") },
    { f: q => max(abs(legs(q)) - 0.014, torso(q) - 0.018, abs(q[1] - 1.757) - 0.016), col: p => grain(C.band, p, 20, 0.15, 0.6), w: on("rHip") }, { f: q => egg(q, [0, 1.757, -0.178], [0.034, 0.024, 0.009]), col: () => [...hex(0xd0a84a), 0.16], w: on("rHip") }, { f: q => max(me.neck(q) + 0.004, q[1] - 2.19), col: (p) => [...C.skin, 0.6], w: weighTorso }
  ], [-0.33, 1.7, -0.3], [0.33, 2.24, 0.12], [0.0062, 0.0006, 5000], [0.019, 0.004, 900], 2.6, 0.022),
  skinOf("arms", [{ f: q => min(arms(q), limb(q, [0.12, 2.1, -0.05], J.rArmR, 0.056, 0.06)), col: p => grain(C.shirt, p, 40, 0.1, 0.84), w: weighArm }], [-0.34, 1.7, -0.3], [0.34, 2.24, 0.1], [0.0066, 0.0007, 2400], [0.02, 0.004, 400], 2.6),
  skinOf("legs", [{ f: legs, col: p => grain(C.cotton, p, 50, 0.16, 0.86), w: weighLeg }, { f: chaps, col: p => grain(C.chaps, p, 15, 0.25, 0.74), w: weighLeg }, { f: boots, col: p => p[1] < 0.99 ? [...hex(0x1a100b), 0.7] : grain(C.boot, p, 18, 0.2, 0.63), w: weighLeg }], [-0.44, 0.93, -0.47], [0.44, 1.82, 0.12], [0.0076, 0.0008, 4200], [0.02, 0.004, 900], 2.6, 0.014),
  skinOf("hands", [{ f: fist(1.06), col: p => grain(C.pale, p, 30, 0.14, 0.72), w: sided("rHand") }], [-0.16, 1.66, -0.4], [0.16, 1.84, -0.18], [0.0056, 0.0006, 2000], [0.016, 0.003, 260]),
  skinOf("face", [{ f: headf, col: (p, n) => me.paint(inHead(p), n), w: on("rHead") }, { f: q => max(me.neck(q), 2.16 - q[1]), col: () => [...C.skin, 0.6], w: on("rHead") }, { f: hairf, col: p => grain(C.hair, p, 60, 0.35, 0.6), w: on("rHead") }, { f: tash, col: p => grain(C.hair, [p[0] * 4, p[1], p[2]], 60, 0.4, 0.62), w: on("rHead") }], [-0.1, 2.14, -0.2], [0.1, 2.43, 0.06], [0.0036, 0.0003, 5600], [0.012, 0.002, 700]),
  skinOf("hat", [{ f: hat, col: p => { const y = hatP(p)[1], k = hypot(hatP(p)[0], hatP(p)[2]); return y > brimY(hatP(p)) + 0.004 && y < 0.098 && k < 0.115 ? grain(C.band, p, 20, 0.15, 0.6) : grain(C.felt, p, 12, 0.12, 0.9); }, w: on("rHead") }], [-0.2, 2.29, -0.33], [0.2, 2.53, 0.17], [0.0052, 0.0005, 2400], [0.016, 0.003, 500], 3.4, 0.012)
];
me.eyes(bits);
// fringe down the outside of the chaps, spurs, and the buttons of the shirt
for (let i = 0; i < 26; i++) { const t = i / 25, a = t < 0.45 ? [mix(0.2, 0.37, t / 0.45), mix(1.66, 1.47, t / 0.45), mix(-0.12, -0.27, t / 0.45)] : [mix(0.375, 0.4, (t - 0.45) / 0.55), mix(1.45, 1.12, (t - 0.45) / 0.55), mix(-0.28, -0.16, (t - 0.45) / 0.55)]; pair(horn(a, [0.5, -0.5, 0.75], [0, -1.6, 0.1], 0.06 + 0.02 * rnd(), 0.0045, { n: 3, m: 3, tip: 0.5 }), [...C.chaps.map(v => v * 1.25), 0.75], t < 0.45 ? "rThighR" : "rCalfR"); }
pair(ring([0.346, 1.025, -0.12], 0.02, 0.004, 8, 4), [...C.steel, 0.16], "rFootR"); pair(horn([0.346, 1.025, -0.165], [0, 0, 1], [0, 0, 0], 0.03, 0.007, { n: 5, m: 1, tip: 0.6 }), [...C.steel, 0.16], "rFootR");
await cast(ID, [...H.skins, ...skins], bits);
