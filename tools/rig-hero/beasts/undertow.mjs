// Undertow, the giant sea reptile: this game's own animal (js/beast-data.js says what it is and is not). node tools/rig-hero/beasts/undertow.mjs
// Worked at the size of a large crocodile; `cast` grows it.
import { BEASTS, cast, sweep, egg, limb, join, cut, spin, noise, clouds, clamp, mix, step, hex, blend, horn, feather, eye, lid, flip, weigher } from "./sculpt.mjs";
const { abs, sin, cos, max, min, hypot, PI } = Math, ID = "undertow", B = BEASTS[ID].sketch, J = B.joints, GAPE = B.gape, sym = p => [abs(p[0]), p[1], p[2]];

// Smooth and round as a seal, drawn out into a neck in front and a deep, flat-sided swimmer's tail behind
const trunk = sweep([[0, 1.07, -1.28, 0.13, 0.115, 0.13], [0, 0.97, -1.05, 0.155, 0.14, 0.16], [0, 0.82, -0.74, 0.225, 0.18, 0.22], [0, 0.69, -0.36, 0.315, 0.24, 0.27, 2.2], [0, 0.66, 0.12, 0.345, 0.25, 0.28, 2.3], [0, 0.65, 0.58, 0.28, 0.225, 0.235, 2.2], [0, 0.62, 1.02, 0.185, 0.185, 0.19], [0, 0.57, 1.5, 0.125, 0.155, 0.16], [0, 0.53, 1.95, 0.085, 0.13, 0.135], [0, 0.5, 2.4, 0.055, 0.1, 0.105], [0, 0.48, 2.85, 0.034, 0.07, 0.07], [0, 0.49, 3.2, 0.02, 0.04, 0.04], [0, 0.5, 3.46, 0.012, 0.02, 0.02]]);
const skull = sweep([[0, 1.12, -1.28, 0.135, 0.095, 0.1], [0, 1.125, -1.42, 0.155, 0.085, 0.085, 2.4], [0, 1.11, -1.58, 0.13, 0.075, 0.065, 2.4], [0, 1.085, -1.74, 0.1, 0.058, 0.045, 2.4], [0, 1.072, -1.89, 0.088, 0.045, 0.036, 2.4], [0, 1.068, -2.0, 0.07, 0.036, 0.03, 2.2]]);
const chin = sweep([[0, 1.0, -1.34, 0.12, 0.06, 0.085], [0, 0.98, -1.5, 0.13, 0.045, 0.085, 2.3], [0, 0.985, -1.68, 0.1, 0.035, 0.065, 2.4], [0, 0.995, -1.84, 0.08, 0.028, 0.045, 2.4], [0, 1.0, -1.97, 0.06, 0.022, 0.034, 2.2]]);
const EYE = J.lidR, LOOK = [0.85, 0.2, -0.45], R = 0.027;
const upper = q => { let d = skull(q); if (d > 0.3) return d; d = cut(d, egg(q, [0, 1.03, -1.68], [0.088, 0.032, 0.3]), 0.012); d = join(d, egg(q, [0.1, 1.165, -1.53], [0.036, 0.034, 0.075]), 0.04); d = cut(d, egg(q, [0.128, 1.152, -1.558], [0.024, 0.024, 0.034]), 0.01); d = join(d, limb(q, [0.03, 1.15, -1.9], [0.05, 1.19, -1.5], 0.012, 0.016), 0.04); return cut(d, limb(q, [0.03, 1.112, -1.95], [0.036, 1.122, -1.9], 0.009, 0.007), 0.008); };
const lower = p => { const q = spin(p, J.jaw, GAPE), d = chin(q); return d > 0.3 ? d : cut(d, egg(q, [0, 1.025, -1.66], [0.08, 0.026, 0.28]), 0.01); };
const face = q => { const a = upper(q), b = lower(q), near = step(-1.5, -1.36, q[2]); let d = join(a, b, 0.006 + 0.08 * near); return join(d, limb(q, [0, 0.94, -1.38], [0, 0.82, -1.08], 0.1, 0.12), 0.1); };
// Webbed feet: toes with a skin between them
const foot = (q, c) => { let d = egg(q, [c[0], 0.055, c[2]], [0.07, 0.055, 0.08]), web = 9; for (let i = 0; i < 4; i++) { const a = mix(-0.5, 0.75, i / 3), x = c[0] + sin(a) * 0.19, z = c[2] - cos(a) * 0.19; d = join(d, limb(q, [c[0] + sin(a) * 0.03, 0.05, c[2] - 0.03], [x, 0.022, z], 0.03, 0.017), 0.02); } web = max(hypot(q[0] - c[0] - 0.02, q[2] - c[2] + 0.02) - 0.155, abs(q[1] - 0.02) - 0.009, q[2] - c[2] + 0.02); return join(d, web, 0.015); };
const front = q => { const far = hypot(q[0] - 0.36, max(0, q[1] - 0.6), q[2] + 0.4); if (far > 0.55) return far - 0.3; let d = limb(q, [0.22, 0.62, -0.42], J.radR, 0.155, 0.098); d = join(d, limb(q, J.radR, [0.47, 0.09, -0.44], 0.094, 0.06), 0.06); return join(d, foot(q, J.handR), 0.04); };
const hind = q => { const far = hypot(q[0] - 0.36, max(0, q[1] - 0.6), q[2] - 0.62); if (far > 0.6) return far - 0.33; let d = limb(q, [0.19, 0.6, 0.68], J.shinR, 0.175, 0.105); d = join(d, limb(q, J.shinR, [0.45, 0.09, 0.69], 0.102, 0.064), 0.06); return join(d, foot(q, J.footR), 0.045); };
// One soft fin along the tail, above and below, that opens into the two lobes of a fluke
const rise = z => 0.13 * step(0.95, 1.7, z) * step(2.75, 2.2, z) * (1 + 0.07 * sin(z * 26)) + 0.5 * step(2.55, 3.15, z) * step(3.62, 3.3, z), sink = z => 0.06 * step(1.5, 2.1, z) * step(2.8, 2.3, z) + 0.3 * step(2.65, 3.1, z) * step(3.5, 3.24, z);
const fin = q => { const z = q[2]; if (z < 0.85 || z > 3.75) return 9; const lean = z - 0.3 * max(0, q[1] - 0.5) * step(2.4, 2.9, z), mid = mix(0.6, 0.49, step(1, 2.8, z)), h = q[1] - mid, top = h > 0 ? 0.1 * step(3.3, 1.2, z) + rise(lean) : 0.1 * step(3.3, 1.2, z) + sink(z - 0.25 * max(0, -h)); return max(q[0] - 0.013 - 0.02 * max(0, 1 - abs(h) / 0.2), (abs(h) - top) * 0.45); };
const whole = p => { const q = sym(p); let d = trunk(q); d = join(d, min(front(q), hind(q)), 0.1); if (q[2] < -1) d = join(d, face(q), 0.07); d = join(d, fin(q), 0.03); if (q[2] > -0.95) d = max(d, 0.003 - q[1]); if (abs(d) > 0.14) return d; const z = q[2], under = step(0.62, 0.5, q[1]); return d - 0.006 * clouds(p, 3.5, 2) - 0.0055 * under * sin(z * 52) * step(0.22, 0.12, q[0]) * step(-0.9, -0.7, z) * step(0.7, 0.5, z) - 0.006 * step(-1.25, -1.15, z) * step(-0.62, -0.75, z) * sin((z * 0.9 - q[1] * 0.6) * 46) * step(1, 0.85, q[1]); };

const C = { back: hex(0x2f2750), flank: hex(0x5a4b8c), belly: hex(0xe0ab98), coral: hex(0xd0563f), web: hex(0xb9493f), pale: hex(0x9c8cc4), lamp: hex(0xffb347), mouth: hex(0xc46a5e), deep: hex(0x572024), lip: hex(0x241d3c) };
const paint = (p, n) => {
  const q = sym(p), z = p[2], y = p[1], m = clouds(p, 2.1), f = clouds(p, 12, 2), on = step(0.28, 0.36, q[0]), mid = mix(mix(0.6, 1.02, step(-0.5, -1.35, z)), 0.5, step(0.6, 2.4, z)), h = clamp(0.5 + 0.5 * (y - mix(mid, 0.25, on)) / mix(0.24, 0.3, on) + n[1] * 0.2 + 0.16 * m); let c = blend(blend(C.belly, C.flank, step(0.14, 0.4, h)), C.back, step(0.52, 0.84, h)); let rough = 0.42 + 0.08 * f;
  c = blend(c, C.pale, 0.6 * step(0.16, 0.34, clouds(p, 6.5, 2)) * step(0.45, 0.7, h));                                         // dappled like water over sand
  c = blend(c, C.coral, 0.85 * step(0.045, 0.0, abs(h - 0.3) - 0.03 + 0.05 * f) * step(0.1, 0.3, on < 0.5 ? 1 : 0));                 // a coral line where the dark meets the pale
  const w = step(0.0, 0.035, trunk(q)) * step(0.02, 0.0, fin(q)); if (w > 0) { c = blend(c, blend(C.web, C.back, step(-0.2, 0.7, sin(z * 60 + y * 30))), w * 0.9); } if (y < 0.06 && q[0] > 0.3) c = blend(c, C.web, 0.55);
  if (z < -1.3) { const r = spin(q, J.jaw, GAPE), up = egg(q, [0, 1.03, -1.68], [0.094, 0.036, 0.308]), dn = egg(r, [0, 1.025, -1.66], [0.086, 0.03, 0.288]), lo = lower(q) < upper(q), i = lo ? step(0.006, -0.002, dn) : step(0.006, -0.002, up), gul = step(-1.5, -1.38, z); c = blend(c, C.lip, 0.7 * step(0.022, 0.008, lo ? abs(dn) : abs(up))); if (i > 0) { c = blend(c, blend(C.mouth, C.deep, gul), i); rough = mix(rough, 0.25, i); } }
  return [...c.map(v => clamp(v * (1 + 0.1 * f + 0.1 * m))), max(0.12, rough)];
};
const jawOf = p => { const q = sym(p); return p[2] < -1.36 ? step(-0.03, 0.03, upper(q) - lower(q)) * step(-1.38, -1.52, p[2]) : 0; };
const weigh = weigher(ID, { body: q => min(trunk(q), fin(q), q[2] < -1.1 ? face(q) : 9), leg: (q, i) => { const a = front(q), l = hind(q); return (i ? l < a : a <= l) ? min(a, l) : 9; }, soft: 0.1, jaw: jawOf });

const bits = [], pair = (mesh, colour, bone, far) => { bits.push({ mesh, colour, bone, far }, { mesh: flip(mesh), colour, bone: bone.endsWith("R") ? bone.slice(0, -1) + "L" : bone, far }); }, ivory = [...hex(0xf0e6d2), 0.3], T = v => spin(v, [0, 0, 0], -GAPE), edge = (f, z, y) => { let x = 0.006; while (x < 0.3 && f([x, y, z]) < 0) x += 0.0015; return x; };
// needle teeth, close set, that lean inward
for (let i = 0; i < 17; i++) { const z = mix(-1.985, -1.45, i / 16), l = 0.03 + 0.022 * abs(sin(i * 1.7)) + (i < 3 ? 0.018 : 0); pair(horn([max(0.016, edge(skull, z, 1.045) - 0.006), 1.048, z], [0.12, -1, -0.05], [-0.2, 0, 0.25], l + 0.012, 0.0085, { n: 6, m: 3 }), ivory, "head"); }
for (let i = 0; i < 16; i++) { const z = mix(-1.95, -1.46, i / 15), l = 0.028 + 0.02 * abs(sin(i * 1.7 + 0.8)) + (i < 2 ? 0.02 : 0); pair(horn(spin([max(0.014, edge(chin, z, 1.008) - 0.006), 1.005, z], J.jaw, -GAPE), T([0.12, 1, -0.05]), T([-0.2, 0, 0.25]), l + 0.012, 0.0085, { n: 6, m: 3 }), ivory, "jaw"); }
// The lamps: a row down each side from the jaw to the tail and a smaller one under it on the throat, each a low dome on whichever bone is under it. Roughness 0 is what makes js/beast-skin.js light them
const spine = [...[...B.tail].reverse(), "pelvis", ...B.spine], under = z => { let best = "pelvis"; for (const n of spine) if (J[n][2] >= z - 0.02 && (J[best][2] < z || J[n][2] < J[best][2])) best = n; return best; };
const lamp = (y, z, r) => { let x = 0.6; while (x > 0.01 && whole([x, y, z]) > 0) x -= 0.002; const e = 0.01, g = [0, 1, 2].map(k => { const a = [x, y, z], b = [x, y, z]; a[k] += e; b[k] -= e; return whole(a) - whole(b); }), l = hypot(...g); const m = lid([x, y, z].map((v, k) => v - g[k] / l * r * 0.45), r, g.map(v => v / l), { n: 10, m: 3, span: 1.3 }); m.P = m.P.map((v, i) => i % 3 === 2 ? z + (v - z) * 1.35 : v); pair(m, [...C.lamp, 0], under(z), true); };
for (let i = 0; i < 15; i++) { const z = mix(-1.02, 2.2, i / 14); lamp(mix(mix(0.74, 1.0, step(-0.55, -1.05, z)), 0.56, step(0.6, 1.8, z)), z, mix(0.036, 0.016, clamp(abs(i - 5) / 9))); } for (let i = 0; i < 5; i++) lamp(mix(0.94, 0.7, i / 4), mix(-1.2, -0.72, i / 4), 0.014);
// The gills: three branches each side behind the jaw, each fringed, soft coral
const coral = u => [...blend(C.coral, hex(0xf0a080), u), 0.5];
for (const [y, up, len] of [[1.16, 0.75, 0.4], [1.09, 0.32, 0.44], [1.01, -0.1, 0.36]]) { const a = [0.125, y, -1.24], d = [0.8, up, 0.75], l = hypot(...d); pair(feather(a, d, [0, 1, -0.3], len, 0.05, { droop: -0.12, m: 8, colour: coral }), coral(0), "head", true);
  for (let i = 1; i < 8; i++) for (const s of [1, -1]) { const u = i / 8, c = d.map((v, k) => a[k] + v / l * len * u - (k === 1 ? 0.12 * len * u * u : 0)); pair(feather(c, [d[0] * 0.5 + 0.1, up * 0.5 + s * 0.85, d[2] * 0.7], [1, 0, -0.6], 0.15 * (1 - 0.55 * u), 0.026, { m: 4, colour: v => coral(0.3 + 0.7 * v) }), coral(0), "head"); } }
for (const [c, bone] of [[J.handR, "handR"], [J.footR, "footR"]]) for (let i = 0; i < 4; i++) { const a = mix(-0.5, 0.75, i / 3); pair(horn([c[0] + sin(a) * 0.185, 0.028, c[2] - cos(a) * 0.185], [sin(a), 0.1, -cos(a)], [0, -0.6, 0], 0.055, 0.014), [...C.lip, 0.35], bone); }
pair(eye(EYE, LOOK, R, { iris: 0xf2c14a, slit: 0.6, white: 0x1a1430 }), ivory, "head", true); pair(lid(EYE, R * 1.07, B.lid.up), [...C.back, 0.4], "lidR");

const Q = +process.env.Q || 1;
await cast(ID, [
  { name: "body", f: whole, lo: [-0.78, -0.03, -1.14], hi: [0.78, 1.16, 1.7], near: [0.0175 * Q, 0.0012, 26000], far: [0.034, 0.006, 5000], paint, weigh },
  { name: "tail", f: whole, lo: [-0.3, -0.03, 1.58], hi: [0.3, 1.25, 3.8], near: [0.0115 * Q, 0.001, 12000], far: [0.024, 0.005, 2400], paint, weigh, slack: 4 },
  { name: "head", f: whole, lo: [-0.3, 0.45, -2.1], hi: [0.3, 1.34, -1.02], near: [0.0088 * Q, 0.0007, 14000], far: [0.019, 0.004, 2400], paint, weigh, slack: 3 }
], bits);
