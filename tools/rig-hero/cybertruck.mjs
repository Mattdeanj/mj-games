// node tools/rig-hero/cybertruck.mjs : builds client/games/rig-hero/models/cybertruck.glb.
// The Cybertruck, drawn panel by panel (panels.mjs): folded sheets of stainless with real gaps between them, flush dark
// glass, a light bar in its slot across the nose and the tail, lamps set back under the face, blunt faceted bumpers,
// slatted bed cover, and the seven-blade wheel covers.
//
// The truck is flat panels, so the body side is described by four lines: the rocker, the crease (the widest line), the
// upper edge (bonnet side, screen pillar, roof edge, bed rail) and the flat top between the two upper edges. s is metres
// back from the nose, y height, x half width. Overall sizes are the published ones; the rest is drawn by eye.
// The stainless finish is a brushed-grain normal and roughness map made here and packed into the file.
import * as T from "three";
import zlib from "node:zlib";
import { studio, mix, seq, rect, fillet, line } from "./detail.mjs";
import { panels, grow } from "./panels.mjs";
const { PI, sin, min, max, abs, hypot, atan2 } = Math;
const S = studio("cybertruck", {
  mats: (mat, led) => ({
    paint: mat("Paint", 0xffffff, 1, 1), // the maps carry the real values
    roof: mat("RoofGlass", 0x07090c, 0.4, 0.05, { transparent: true, opacity: 0.97 }), gloss: mat("Gloss", 0x0a0b0c, 0.1, 0.16, { clearcoat: 1, clearcoatRoughness: 0.06 }), seal: mat("Seal", 0x101112, 0, 0.7),
    rim: mat("Rim", 0x4b4f55, 0.75, 0.38), dark: mat("Barrel", 0x1b1d20, 0.6, 0.45), seat: mat("Seat", 0xd2d1cb, 0, 0.68), pale: mat("Pale", 0xa9a8a3, 0, 0.75), plate: mat("Plate", 0xe9e9e2, 0, 0.5), ink: mat("Ink", 0x23262b, 0, 0.5),
    screen: led("Screen", 0x6f8fa8, 0.55, 0x10161c), cover: mat("Tonneau", 0x232529, 0.45, 0.5), red: mat("Caliper", 0xb01d19, 0.25, 0.42),
  }),
  prepareGLB: (glb) => withMaps(glb, brushed()),
});
const { M, v, rig, F, L, r } = S, aF = -v.a - F, aR = v.b - F, zs = (s) => F + s, both = [-1, 1], UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1];
const { panel, band, gap, letters } = panels(S);

// ---------------------------------------------------------------- the body lines
const BASE = 1.15, PEAK = 2.55; // foot of the windscreen, top of the roof
const yU = line([[0, 1.115], [BASE, 1.25], [PEAK, rig.roof], [L, 1.4]]), xU = line([[0, 0.86], [BASE, 0.83], [PEAK, 0.62], [L, 0.9]]); // the upper edge
const yC = line([[0, 1.065], [L, 1.25]]), xC = line([[0, 0.9], [0.35, 1.0], [L - 0.3, 1.0], [L, 0.97]]); // the crease
const Y_LOW = 0.6, Y_ROCK = v.hBelly + 0.05, BUMP = 0.8; // bottom of the stainless, of the sills, top of the bumpers
const yBelt = (s) => yC(s) + 0.07, yHead = (s) => yU(s) - 0.06; // bottom and top of the side glass
// The body side at s, d above the crease; q turns (s, y) into those, so that the fold runs along a grid line.
const skin = (s, d) => { const yc = yC(s), xc = xC(s), y = yc + d; return d > 0 ? [xc + (xU(s) - xc) * (d / (yU(s) - yc)), y, zs(s)] : [xc + (0.04 * d) / (yc - Y_LOW), y, zs(s)]; };
const q = (s, y) => [s, y - yC(s)], at = (s, y) => skin(...q(s, y)), C = (s) => [s, 0], U = (s) => q(s, yU(s)), Bt = (s) => q(s, yBelt(s)), Hd = (s) => q(s, yHead(s));
// Grid lines: close on either side of each fold, so that it stays sharp.
const folds = (l) => l.flatMap((k) => [k - 0.004, k + 0.004]), KS = folds([0.35, BASE, PEAK, L - 0.3]), so = { gu: [...KS, ...seq(18, (i) => 0.2 + i * 0.31)], gv: folds([0]), r: 0.002, th: 0.028 };
const top = (x, s) => [x, yU(s), zs(s)], to = { two: false, out: UP, gu: 0.4, gv: [...KS, ...seq(12, (i) => 0.25 + i * 0.47)], r: 0.003, th: 0.024 }, slope = (s) => atan2(yU(s + 0.01) - yU(s - 0.01), 0.02);
const strip = (s0, s1, i0, i1) => [[xU(s0) - i0, s0], ...folds([PEAK]).filter((s) => s > s0 && s < s1).map((s) => [xU(s) - i0, s]), [xU(s1) - i0, s1], [xU(s1) - i1, s1], ...folds([PEAK]).filter((s) => s > s0 && s < s1).reverse().map((s) => [xU(s) - i1, s]), [xU(s0) - i1, s0]];
const slab = (s0, s1, i) => [[-xU(s0) + i, s0], [xU(s0) - i, s0], [xU(s1) - i, s1], [-xU(s1) + i, s1]];

// ---------------------------------------------------------------- body sides
// Wheel openings: a flat-topped arch with sloping legs, and the flare that frames it.
const ARCH = 2 * r + 0.096, FLARE = ARCH + 0.09, arch = (ax) => ({ c: ax, in: [q(ax - 0.64, Y_LOW), q(ax - 0.4, ARCH), q(ax + 0.4, ARCH), q(ax + 0.64, Y_LOW)], out: [q(ax - 0.74, Y_LOW), q(ax - 0.47, FLARE), q(ax + 0.47, FLARE), q(ax + 0.74, Y_LOW)] }), fa = arch(aF), ra = arch(aR);
const leg = (ax, e, y) => ax + e * mix(0.74, 0.47, (y - Y_LOW) / (FLARE - Y_LOW)); // the flare's outer edge at height y
const DF = 1.74, PB = 2.81, DR = 3.82, Q0 = 1.38, Q1 = 1.56, GF = 1.62, GR = [3.62, 3.74], g = 0.0045, N0 = 0.012, T0 = L - 0.012;
const door = { ...so, back: M.cabin, th: 0.045 };
// the front wing, up to the foot of the screen pillar; the doors; the bed side and sail in one sheet
panel(M.paint, [q(N0, BUMP), q(leg(aF, -1, BUMP), BUMP), fa.out[1], fa.out[2], fa.out[3], q(DF - g, Y_LOW), Bt(DF - g), Bt(Q0), Hd(Q0), Hd(BASE), U(BASE), U(N0 + 0.004), C(N0)], skin, so);
panel(M.paint, [q(DF + g, Y_LOW), q(PB - g, Y_LOW), Bt(PB - g), Bt(DF + g)], skin, door);
panel(M.paint, [q(PB + g, Y_LOW), q(DR - g, Y_LOW), Bt(DR - g), Bt(PB + g)], skin, door);
panel(M.paint, [q(DR + g, Y_LOW), ra.out[0], ra.out[1], ra.out[2], q(leg(aR, 1, BUMP), BUMP), q(T0, BUMP), C(T0), U(T0 - 0.004), U(GR[0] + g), Hd(GR[0] + g), Bt(GR[1] + 0.002), Bt(DR + g)], skin, so);
panel(M.paint, [Hd(BASE + g), ...folds([PEAK]).map(Hd), Hd(GR[0] - g), U(GR[0] - g), ...folds([PEAK]).reverse().map(U), U(BASE + g)], skin, { ...so, back: M.cabin }); // the long rail over the doors
for (const s of [DF, PB, DR]) gap(M.black, [q(s, Y_LOW), C(s), Bt(s)], skin, { w: 0.04, deep: 0.02 }); gap(M.black, [Hd(GR[0]), U(GR[0])], skin, { w: 0.04, deep: 0.02 });
gap(M.black, [Hd(BASE - 0.02), Hd(Q0 + 0.02)], skin, { w: 0.02, deep: 0.02 }); gap(M.black, [Hd(BASE), U(BASE)], skin, { w: 0.03, deep: 0.02 });

// side glass set flush in black rubber, the gloss pillar between the doors, the fixed quarter light
const in1 = (s, up) => q(s, up ? yHead(s) - 0.012 : yBelt(s) + 0.011), glassIn = [ // up: on the rail, otherwise on the belt
  [M.glass, fillet([in1(GF), in1(PB - 0.05), in1(PB - 0.05, true), in1(PEAK, true), in1(GF, true)], 0.008, 2)],
  [M.privacy, fillet([in1(PB + 0.05), in1(GR[1] - 0.016), in1(GR[0] - 0.012, true), in1(PB + 0.05, true)], 0.012, 3)],
  [M.glass, fillet([in1(Q0 + 0.03), in1(Q1 + 0.012), in1(Q1 + 0.012, true), in1(Q0 + 0.03, true)], 0.006, 2)],
], go = { gu: folds([PEAK]), gv: 9 };
panel(M.gloss, [Bt(Q0 + 0.003), Bt(GR[1] - 0.001), Hd(GR[0] - 0.001), ...folds([PEAK]).reverse().map(Hd), Hd(Q0 + 0.003)].map(([s, d], i) => [s, d + (i < 2 ? 0.003 : -0.003)]), skin, { ...go, holes: glassIn.map(([, o]) => o), lift: -0.006, th: 0.02, r: 0.002, back: M.cabin });
for (const [m, o] of glassIn) { panel(m, o, skin, { ...go, th: 0, r: 0, lift: -0.008 }); band(M.seal, o, skin, 0.004, 0.002, { ...go, lift: -0.004, r: 0.001, th: 0.005, rs: 1 }); }
{ const p = at(PB - 0.012, yBelt(PB) + 0.1); S.disc(M.steel, p[0] - 0.002, p[1], p[2], 0.011, 0.008, { axis: "x", n: 18, two: true }); } // the door button

// the flares: black frames that stand proud, with a cut edge; markers; sills; the ends of the bumpers on the side
for (const a of [fa, ra]) { panel(M.trim, [...a.out, ...a.in.slice().reverse()], skin, { gu: 0.3, gv: 0.3, lift: 0.052, th: 0.085, r: 0.016, rs: 1 }); const s = a.c - 0.38, o = rect(0, 0, 0.09, 0.02, 0.004, 2).map(([x, y]) => q(s + x, FLARE - 0.042 + y)); panel(a === fa ? M.amber : M.tail, o, skin, { gu: 9, gv: 9, lift: 0.0545, th: 0.004, r: 0.001 }); }
panel(M.trim, [q(leg(aF, 1, Y_LOW) - 0.03, Y_ROCK), q(leg(aR, -1, Y_LOW) + 0.03, Y_ROCK), q(leg(aR, -1, Y_LOW), Y_LOW - 0.004), q(leg(aF, 1, Y_LOW), Y_LOW - 0.004)], skin, { gu: 0.5, gv: 9, lift: 0.012, th: 0.06, r: 0.01, rs: 2 });
for (const sx of both) S.box(M.black, sx * 0.93, Y_ROCK + 0.012, zs((aF + aR) / 2), 0.1, 0.024, aR - aF - 1.55, { b: 0.006 });
panel(M.trim, [q(N0, 0.745), q(0.15, 0.62), q(leg(aF, -1, Y_LOW), Y_LOW), q(leg(aF, -1, BUMP), BUMP - 0.005), q(N0, BUMP - 0.005)], skin, { gu: KS, gv: 9, lift: 0.01, th: 0.05, r: 0.008 });
panel(M.trim, [q(T0, 0.7), q(T0, BUMP - 0.005), q(leg(aR, 1, BUMP), BUMP - 0.005), q(leg(aR, 1, Y_LOW), Y_LOW), q(L - 0.14, 0.59)], skin, { gu: KS, gv: 9, lift: 0.01, th: 0.05, r: 0.008 });

// ---------------------------------------------------------------- the flat top
const BONNET = 1.105, TB = 0.055, SF = BASE + 0.05, RB = 3.8;
panel(M.paint, slab(N0 + 0.004, BONNET, 0.005), top, to);
for (const sx of both) panel(M.black, [[sx * (xU(N0) - 0.03), N0 + 0.03], [sx * (xU(N0) + 0.002), N0 + 0.03], [sx * (xU(BONNET) + 0.002), BONNET + 0.05], [sx * (xU(BONNET) - 0.03), BONNET + 0.05]], top, { ...to, lift: -0.012, th: 0, r: 0 });
panel(M.gloss, slab(BONNET + 0.006, SF, 0.004), top, { ...to, lift: -0.012, gv: 9 }); for (let i = 0; i < 26; i++) { const x = mix(-0.7, 0.7, i / 25); S.box(M.black, x, yU(BONNET + 0.04) - 0.008, zs(BONNET + 0.045), 0.034, 0.006, 0.045, { rx: -slope(1.1) }); }
for (const sx of both) { const m = (o) => o.map(([x, s]) => [sx * x, s]); panel(M.paint, m(strip(BASE + g, GR[0] - g, 0, TB)), top, { ...to, r: 0.002 }); panel(M.paint, m(strip(GR[0] + g, L - 0.052, 0, 0.075)), top, { ...to, r: 0.002 }); }
// the windscreen and the glass roof, each black round its edge
const pane = (s0, s1, i, m) => { const o = slab(s0, s1, TB + 0.004), h = fillet([[-xU(s0) + TB + i, s0 + i], [xU(s0) - TB - i, s0 + i], [xU(s1) - TB - i, s1 - i], [-xU(s1) + TB + i, s1 - i]], 0.02, 4), oo = { ...to, gv: 9, gu: 9 }; panel(M.gloss, o, top, { ...oo, holes: [h], lift: -0.004, th: 0.02, back: M.cabin }); panel(m, h, top, { ...oo, lift: -0.0045, th: 0, r: 0 }); };
pane(SF + 0.004, PEAK - 0.005, 0.045, M.glass); pane(PEAK + 0.005, RB, 0.05, M.roof); panel(M.gloss, slab(RB + 0.005, 3.9, TB + 0.022), top, { ...to, gv: 9 });
S.box(M.black, 0, yU(PEAK) - 0.018, zs(PEAK), 2 * xU(PEAK) - 0.12, 0.012, 0.05); S.box(M.cabin, 0, yU(PEAK) - 0.03, zs(PEAK), 2 * xU(PEAK) - 0.1, 0.02, 0.12);
// the bed cover: slats in a channel, the pull strap; the top edge of the tailgate
{ const c0 = 3.905, c1 = L - 0.056, n = 21, a = -slope(4.6), st = (c1 - c0) / n; panel(M.black, slab(c0, c1, 0.076), top, { ...to, gv: 9, lift: -0.02, th: 0, r: 0 });
  for (let i = 0; i < n; i++) { const s = c0 + (i + 0.5) * st; S.box(M.cover, 0, yU(s) - 0.0075, zs(s), 2 * (xU(s) - 0.1), 0.017, st - 0.012, { rx: a, b: 0.005, seg: 2 }); }
  for (const sx of both) S.bar(M.trim, [sx * (xU(c0) - 0.087), yU(c0) - 0.004, zs(c0)], [sx * (xU(c1) - 0.087), yU(c1) - 0.004, zs(c1)], 0.02, 0.016, { bev: 0.003 });
  S.box(M.black, 0, yU(c1 - 0.03) + 0.004, zs(c1 - 0.03), 0.16, 0.012, 0.03, { rx: a, b: 0.004 }); panel(M.paint, slab(L - 0.05, T0 - 0.002, 0), top, { ...to, gv: 9, r: 0.002 }); }
// the single big wiper, parked up the driver's pillar
{ const P = (s, i, h) => [-(xU(s) - i), yU(s) + h, zs(s)]; S.disc(M.black, ...P(1.235, 0.15, 0.012), 0.03, 0.04, { axis: "y", n: 18 }); S.bar(M.black, P(1.24, 0.15, 0.03), P(1.86, 0.128, 0.03), 0.03, 0.016, { b: 0.004, up: UP }); S.bar(M.trim, P(1.4, 0.112, 0.012), P(2.42, 0.105, 0.012), 0.012, 0.026, { bev: 0.003, up: UP }); S.bar(M.black, P(1.4, 0.112, 0.002), P(2.42, 0.105, 0.002), 0.006, 0.014, { bev: 0, up: UP }); S.box(M.trim, ...P(1.88, 0.118, 0.022), 0.04, 0.026, 0.08, { rx: -slope(1.8), b: 0.006 }); }

// ---------------------------------------------------------------- nose
{
  const nose = (x, y) => [x, y, zs(0.004)], no = { two: false, out: FW, gu: 9, gv: 9, r: 0.004 }, xw = (y) => at(N0, y)[0] - 0.002, B0 = 1.064, B1 = 1.1;
  // the stainless face, the light bar in its slot above it
  panel(M.paint, [[-xw(BUMP + 0.04), BUMP + 0.04], [xw(BUMP + 0.04), BUMP + 0.04], [xw(B0), B0 - 0.003], [-xw(B0), B0 - 0.003]], nose, { ...no, th: 0.04 });
  S.box(M.black, 0, 0.95, zs(0.07), 1.7, 0.28, 0.03); panel(M.gloss, [[-xw(B0), B0], [xw(B0), B0], [xw(B1), B1], [-xw(B1), B1]], nose, { ...no, lift: -0.006, th: 0.03, r: 0.002 });
  S.box(M.paint, 0, (B1 + yU(N0)) / 2 + 0.002, zs(0.012), 2 * xU(0) - 0.004, yU(N0) - B1 - 0.002, 0.016, { b: 0.002 });
  const ym = (B0 + B1) / 2; S.box(M.day, 0, ym, zs(-0.001), 2 * xw(ym) - 0.05, 0.011, 0.006); for (const sx of both) S.box(M.day, sx * (xw(ym) - 0.13), ym, zs(-0.002), 0.21, 0.021, 0.007, { b: 0.002 });
  // the shadow under the face, with the lamps set back in it: four cells behind one lens
  S.box(M.black, 0, BUMP + 0.012, zs(0.075), 1.76, 0.07, 0.02); S.box(M.black, 0, BUMP + 0.036, zs(0.045), 1.76, 0.006, 0.07);
  for (const sx of both) { S.box(M.gloss, sx * 0.665, BUMP + 0.016, zs(0.052), 0.36, 0.044, 0.03, { b: 0.006 }); for (let i = 0; i < 4; i++) { const x = sx * (0.55 + i * 0.077); S.box(M.bowl, x, BUMP + 0.016, zs(0.034), 0.064, 0.032, 0.014, { b: 0.004 }); S.box(M.day, x, BUMP + 0.017, zs(0.026), 0.046, 0.017, 0.008, { b: 0.003 }); } S.box(M.lens, sx * 0.665, BUMP + 0.016, zs(0.018), 0.34, 0.038, 0.003); }
  // the bumper: a blunt beam in flat facets, its corners cut back; its underside is the rig's approach point
  const yb = v.hApp, pf = line([[yb, 0.004], [0.725, -0.046], [0.775, -0.046], [0.795, -0.02]]), bmp = (x, y) => [x, y, zs(pf(y) + 0.3 * max(0, abs(x) - 0.72))], X = 0.905, bo = { two: false, out: FW, gu: folds([-0.72, 0.72]), gv: folds([0.725, 0.775]), r: 0.006 };
  const duct = fillet([[-0.46, 0.7], [0.46, 0.7], [0.49, 0.752], [-0.49, 0.752]], 0.008, 2), hook = (sx) => fillet([[sx * 0.6, 0.703], [sx * 0.7, 0.703], [sx * 0.7, 0.762], [sx * 0.6, 0.762]], 0.008, 2);
  panel(M.trim, [[-X, yb + 0.03], [-0.8, yb + 0.004], [0.8, yb + 0.004], [X, yb + 0.03], [X, 0.795], [-X, 0.795]], bmp, { ...bo, holes: [duct, hook(1), hook(-1)], th: 0.07 }); S.box(M.trim, 0, 0.791, zs(0.03), 1.44, 0.01, 0.09); S.box(M.trim, 0, 0.79, zs(0.1), 1.78, 0.01, 0.1); S.box(M.black, 0, 0.74, zs(0.12), 1.7, 0.09, 0.12);
  S.box(M.black, 0, 0.727, zs(0.03), 1.4, 0.09, 0.02); for (let i = -7; i <= 7; i++) S.box(M.steel, i * 0.062, 0.727, zs(-0.012), 0.008, 0.06, 0.03); S.box(M.steel, 0, 0.727, zs(-0.02), 0.96, 0.006, 0.02);
  for (const sx of both) { S.ring(M.steel, sx * 0.65, 0.733, zs(-0.014), 0.021, 0.0075, { axis: "x", n: 18 }); S.box(M.steel, sx * 0.65, 0.733, zs(0.012), 0.03, 0.03, 0.03); S.disc(M.black, sx * 0.84, 0.75, bmp(0.84, 0.75)[2], 0.011, 0.004, { n: 14 }); }
  S.box(M.trim, 0, yb + 0.008, zs(0.09), 1.6, 0.016, 0.14); S.sheet(M.steel, seq(5, (i) => seq(5, (j) => [mix(-0.6, 0.6, j / 4) * (1 - i * 0.03), yb + 0.008 - i * 0.034, zs(0.15 + i * 0.08)])), { from: [0, 1.2, zs(0.6)] }); for (const x of [-0.36, -0.12, 0.12, 0.36]) S.box(M.black, x, yb - 0.043, zs(0.272), 0.12, 0.006, 0.05, { rx: 0.4 });
}
// ---------------------------------------------------------------- tail
{
  const xe = (y) => at(T0, y)[0] - 0.002, tail = (x, y) => [x, y, zs(L - 0.004)], o = { two: false, out: BK, gu: 9, gv: 9, r: 0.004, th: 0.04 }, y0 = BUMP + 0.03, B0 = 1.288, B1 = 1.332, yt = yU(L) - 0.003, GW = 0.82;
  // the gate, the corner posts, the light bar's slot right across, the strip above it
  panel(M.paint, [[-GW, y0], [GW, y0], [GW, B0 - 0.003], [-GW, B0 - 0.003]], tail, o); panel(M.paint, [[GW + 0.007, y0 - 0.02], [xe(BUMP), y0 - 0.02], [xe(1.25), 1.25], [xe(B0), B0 - 0.003], [GW + 0.007, B0 - 0.003]], tail, { ...o, two: true }); panel(M.paint, [[-xe(B1), B1 + 0.003], [xe(B1), B1 + 0.003], [xe(yt), yt], [-xe(yt), yt]], tail, o);
  S.box(M.black, 0, 1.07, zs(L - 0.05), 1.8, 0.62, 0.02); panel(M.gloss, [[-xe(B0), B0], [xe(B0), B0], [xe(B1), B1], [-xe(B1), B1]], tail, { ...o, lift: -0.008, th: 0.03, r: 0.002 });
  const ym = (B0 + B1) / 2; S.box(M.tail, 0, ym, zs(L - 0.0105), 1.3, 0.013, 0.008); for (const sx of both) { S.box(M.tail, sx * 0.775, ym, zs(L - 0.0095), 0.27, 0.028, 0.009, { b: 0.003 }); S.box(M.ruby, sx * 0.62, ym, zs(L - 0.01), 0.05, 0.028, 0.008); }
  S.box(M.gloss, 0, B0 - 0.035, zs(L - 0.003), 0.3, 0.03, 0.006, { b: 0.002 }); S.box(M.black, 0, B0 - 0.04, zs(L + 0.001), 0.26, 0.014, 0.006);
  // the bumper: facets like the front one, steps let into its top, plate, tow hitch
  const yb = v.hDep, pf = line([[yb, 0.0], [0.62, 0.048], [0.765, 0.048], [0.797, 0.03]]), bmp = (x, y) => [x, y, zs(L + pf(y) - 0.3 * max(0, abs(x) - 0.78))], X = 0.965, rec = fillet([[-0.2, 0.655], [0.2, 0.655], [0.2, 0.752], [-0.2, 0.752]], 0.01, 2);
  panel(M.trim, [[-X, yb + 0.05], [-0.82, yb + 0.004], [0.82, yb + 0.004], [X, yb + 0.05], [X, 0.797], [-X, 0.797]], bmp, { two: false, out: BK, gu: folds([-0.78, 0.78]), gv: folds([0.62, 0.765]), r: 0.006, th: 0.08, holes: [rec] }); S.box(M.trim, 0, 0.793, zs(L - 0.01), 1.54, 0.01, 0.08); S.box(M.trim, 0, 0.792, zs(L - 0.08), 1.9, 0.01, 0.1); S.box(M.black, 0, 0.68, zs(L - 0.1), 1.8, 0.2, 0.14);
  S.box(M.steel, 0, 0.8, zs(L - 0.004), 1.1, 0.006, 0.062); for (let i = -9; i <= 9; i++) S.box(M.black, i * 0.057, 0.804, zs(L - 0.004), 0.03, 0.004, 0.046);
  S.box(M.black, 0, 0.703, zs(L + 0.012), 0.44, 0.13, 0.01); S.box(M.plate, 0, 0.703, zs(L + 0.022), 0.31, 0.08, 0.004); letters(M.ink, "845 HP", [0, 0.703, zs(L + 0.0245)], { size: 0.045, depth: 0.001, gapX: 0.003 });
  S.box(M.black, 0, 0.585, zs(L + 0.012), 0.17, 0.085, 0.03, { b: 0.008 }); S.box(M.dark, 0, 0.585, zs(L + 0.029), 0.055, 0.055, 0.004);
  for (const sx of both) { const p = bmp(0.7, 0.7); S.box(M.gloss, sx * 0.66, 0.7, p[2], 0.2, 0.05, 0.008, { b: 0.003 }); S.box(M.ruby, sx * 0.66, 0.7, p[2] + 0.004, 0.18, 0.032, 0.006, { b: 0.003 }); S.disc(M.black, sx * 0.45, 0.735, p[2], 0.011, 0.005, { n: 14 }); }
  S.box(M.trim, 0, yb + 0.008, zs(L - 0.08), 1.6, 0.016, 0.16);
}
// ---------------------------------------------------------------- underneath
{
  S.box(M.black, 0, 0.74, zs(L / 2), 0.86, 0.5, L - 0.9); S.box(M.steel, 0, v.hBelly + 0.03, zs((aF + aR) / 2), 1.8, 0.06, aR - aF - 1.36, { b: 0.012 });
  for (let i = -4; i <= 4; i++) S.box(M.black, i * 0.19, v.hBelly + 0.026, zs((aF + aR) / 2), 0.02, 0.054, aR - aF - 1.5);
  for (const a of [fa, ra]) {
    // the tub over each wheel, closed at the back
    const w = a.in.flatMap((p, i, l) => (i === 3 ? [p] : seq(6, (k) => [mix(p[0], l[i + 1][0], k / 6), mix(p[1], l[i + 1][1], k / 6)]))), tub = w.map((p) => { const P = skin(...p); return [[P[0] + 0.02, P[1] + 0.004, P[2]], [0.44, P[1] + 0.004, P[2]], [0.44, 0.55, P[2]]]; }); S.sheet(M.black, tub, { two: true, inside: true, from: [0.7, r, zs(a.c)] });
    S.box(M.black, 0, 0.42, zs(a.c), 0.88, 0.24, 0.5, { b: 0.03 }); for (const sx of both) { const z = zs(a.c); S.rod(M.steel, [sx * 0.42, r + 0.02, z], [sx * 0.78, r, z], 0.026, { n: 12 }); for (const d of both) { S.bar(M.steel, [sx * 0.42, r - 0.1, z + d * 0.17], [sx * 0.77, r - 0.13, z + d * 0.03], 0.05, 0.035); S.bar(M.steel, [sx * 0.42, r + 0.2, z + d * 0.12], [sx * 0.74, r + 0.17, z + d * 0.02], 0.036, 0.026); } S.tube(M.black, [[sx * 0.58, r + 0.46, z + 0.02], [sx * 0.6, r + 0.4, z + 0.02], [sx * 0.65, r + 0.22, z + 0.02]], 0.062, { n: 16 }); S.rod(M.alloy, [sx * 0.65, r + 0.22, z + 0.02], [sx * 0.71, r - 0.06, z + 0.02], 0.026, { n: 12 }); }
  }
}
// ---------------------------------------------------------------- mirrors
for (const sx of both) {
  const f = at(1.5, yBelt(1.5) + 0.035), X = f[0] + 0.2, y = f[1] + 0.075, z = f[2] - 0.005;
  S.bar(M.trim, [sx * (f[0] - 0.01), f[1], f[2]], [sx * (f[0] + 0.12), f[1] + 0.045, z], 0.05, 0.022, { up: BK }); S.box(M.trim, sx * f[0], f[1], f[2], 0.016, 0.05, 0.1, { b: 0.006 });
  const gm = new T.BoxGeometry(0.215, 0.125, 0.085, 1, 1, 1), p = gm.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) { p.setY(i, p.getY(i) * 0.5 + 0.01); p.setX(i, p.getX(i) * 0.9); } const flat = gm.toNonIndexed(); flat.computeVertexNormals(); S.put(M.gloss, flat, sx * X, y, z);
  S.box(M.black, sx * X, y, z + 0.043, 0.205, 0.115, 0.004); S.box(M.chrome, sx * X, y, z + 0.046, 0.188, 0.098, 0.003); S.box(M.amber, sx * (X + 0.02), y + 0.012, z - 0.044, 0.09, 0.008, 0.006);
}
// ---------------------------------------------------------------- cabin
{
  const FLOOR = 0.8, z = zs; // the front seats and the wheel stand where the game's driver expects them
  S.box(M.cabin, 0, FLOOR - 0.01, z(2.55), 1.84, 0.02, 2.75); S.box(M.cabin, 0, (FLOOR + yU(3.92)) / 2, z(3.88), 2 * xU(3.93) - 0.04, yU(3.92) - FLOOR - 0.05, 0.03);
  const dy = yC(BASE) + 0.06; S.box(M.cabin, 0, (FLOOR + dy) / 2, z(1.5), 1.56, dy - FLOOR, 0.68, { b: 0.03, seg: 3 }); S.box(M.pale, 0, dy + 0.004, z(1.63), 1.5, 0.014, 0.4, { b: 0.005 }); S.box(M.day, 0, dy - 0.03, z(1.842), 1.4, 0.004, 0.004);
  S.box(M.cabin, 0, dy + 0.15, z(1.853), 0.46, 0.27, 0.014, { rx: -0.22, b: 0.005 }); S.box(M.screen, 0, dy + 0.15, z(1.861), 0.44, 0.25, 0.008, { rx: -0.22 }); S.box(M.cabin, 0, dy + 0.02, z(1.85), 0.1, 0.06, 0.05);
  S.rod(M.cabin, [-0.4, dy - 0.02, z(1.75)], [-0.4, dy + 0.07, z(1.98)], 0.026, { n: 12 }); // the squared-off steering wheel, its two spokes and hub
  { const W = [-0.4, dy + 0.085, z(2.0)], sq = rect(0, 0, 0.36, 0.25, 0.07, 5), c = Math.cos(0.38), e = sin(0.38), P = ([a, b]) => [W[0] + a, W[1] + b * c, W[2] - b * e]; S.tube(M.trim, sq.map(P), 0.0165, { n: 10, seg: 60, closed: true }); S.bar(M.trim, P([-0.17, 0]), P([0.17, 0]), 0.045, 0.02, { up: BK }); S.box(M.cabin, ...W, 0.13, 0.1, 0.04, { rx: -0.38, b: 0.015, seg: 3 }); }
  S.box(M.cabin, 0, FLOOR + 0.2, z(2.5), 0.3, 0.38, 1.3, { b: 0.03, seg: 3 }); S.box(M.pale, 0, FLOOR + 0.395, z(2.5), 0.26, 0.02, 0.6, { b: 0.008 });
  const chair = (x, s, w) => {
    S.box(M.seat, x, FLOOR + 0.27, z(s), w, 0.13, 0.5, { b: 0.05, seg: 3 }); S.box(M.cabin, x, FLOOR + 0.11, z(s), w - 0.06, 0.2, 0.44); S.box(M.seat, x, FLOOR + 0.56, z(s + 0.29), w, 0.52, 0.12, { rx: 0.2, b: 0.05, seg: 3 }); S.box(M.cabin, x, FLOOR + 0.55, z(s + 0.352), w - 0.04, 0.48, 0.02, { rx: 0.2 });
    S.box(M.seat, x, FLOOR + 0.87, z(s + 0.36), 0.27, 0.15, 0.09, { rx: 0.12, b: 0.035, seg: 3 }); for (const k of both) { S.box(M.seat, x + (k * (w - 0.07)) / 2, FLOOR + 0.54, z(s + 0.265), 0.07, 0.44, 0.15, { rx: 0.2, b: 0.03, seg: 2 }); S.box(M.seat, x + (k * (w - 0.07)) / 2, FLOOR + 0.31, z(s), 0.07, 0.11, 0.44, { b: 0.03, seg: 2 }); S.rod(M.steel, [x + k * 0.05, FLOOR + 0.76, z(s + 0.33)], [x + k * 0.05, FLOOR + 0.85, z(s + 0.355)], 0.006, { n: 6 }); }
  };
  chair(-0.4, 2.3, 0.5); chair(0.4, 2.3, 0.5);
  S.box(M.seat, 0, FLOOR + 0.27, z(3.2), 1.46, 0.13, 0.48, { b: 0.05, seg: 3 }); S.box(M.cabin, 0, FLOOR + 0.11, z(3.2), 1.42, 0.2, 0.42); for (const x of [-0.5, 0, 0.5]) { S.box(M.seat, x, FLOOR + 0.52, z(3.49), 0.475, 0.46, 0.11, { rx: 0.16, b: 0.045, seg: 3 }); S.box(M.seat, x, FLOOR + 0.79, z(3.55), 0.23, 0.12, 0.08, { rx: 0.1, b: 0.03, seg: 3 }); }
  for (const s of [1.86, PB]) for (const sx of both) { const a = at(s, yBelt(s)); if (s === PB) S.bar(M.cabin, [sx * (a[0] - 0.06), a[1] - 0.3, a[2]], [sx * (at(s, yHead(s))[0] - 0.05), yHead(s), a[2]], 0.05, 0.11); }
}

// ---------------------------------------------------------------- the wheel cover: seven swept blades on a dished disc
const cover = ({ put, lathe, xf, inR, R }) => {
  lathe(M.dark, [[0, xf + 0.012], [inR * 0.35, xf + 0.012], [inR * 0.96, xf - 0.006], [inR + 0.003, xf - 0.012]], { n: 56 }); lathe(M.rim, [[inR * 0.955, xf + 0.002], [inR * 0.965, xf + 0.014], [inR, xf + 0.012], [inR + 0.004, xf - 0.01]], { n: 56 });
  const o = fillet([[0.2, -0.06], [0.93, -0.36], [0.975, -0.14], [0.975, 0.1], [0.24, 0.1]], 0.02, 3).map(([x, y]) => new T.Vector2(x * inR, y * inR));
  for (let i = 0; i < 7; i++) { const b = new T.ExtrudeGeometry(new T.Shape(o), { depth: 0.012, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.007, bevelSegments: 2 }), p = b.attributes.position; for (let k = 0; k < p.count; k++) { const t = hypot(p.getX(k), p.getY(k)) / inR; p.setZ(k, p.getZ(k) + 0.02 * (1 - t) + p.getY(k) * 0.16); } b.computeVertexNormals(); put(M.rim, b.rotateY(PI / 2).rotateX((i * 2 * PI) / 7), xf + 0.004, 0, 0); }
  put(M.dark, new T.CylinderGeometry(inR * 0.2, inR * 0.25, 0.03, 7).rotateZ(-PI / 2), xf + 0.036, 0, 0); lathe(M.steel, [[0, xf + 0.054], [inR * 0.1, xf + 0.053], [inR * 0.115, xf + 0.046]], { n: 28 });
};

// Brushed-grain coordinates for the stainless: the grain runs along the truck, and across its nose and tail.
const grain = (root) => root.traverse((o) => {
  if (o.material !== M.paint) return; const { position: p, normal: n } = o.geometry.attributes, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const [a, b, c] = [abs(n.getX(i)), abs(n.getY(i)), abs(n.getZ(i))], x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv.set(c > a && c > b ? [x / 0.6, y / 0.3] : b > a ? [z / 0.6, x / 0.3] : [z / 0.6, y / 0.2], i * 2); }
  o.geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
});

// ---------------------------------------------------------------- brushed stainless maps
// Fine grain running the length of the truck: each row of the map is its own streak.
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4),
      body = Buffer.concat([Buffer.from(type), data]),
      crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
function brushed() {
  const n = 256,
    hgt = new Float32Array(n * n);
  let seed = 20241;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < n; y++) {
    const base = rnd(),
      waves = [1, 2, 3, 5, 8].map((f) => [f, rnd() * 2 * PI, (rnd() * 0.5) / f]);
    for (let x = 0; x < n; x++) {
      let hh = base;
      for (const [f, ph, amp] of waves) hh += amp * sin((x / n) * 2 * PI * f + ph);
      hgt[y * n + x] = hh;
    }
  }
  // Soften row to row a little so the grain is streaks, not noise.
  const soft = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) soft[y * n + x] = 0.5 * hgt[y * n + x] + 0.25 * (hgt[((y + 1) % n) * n + x] + hgt[((y + n - 1) % n) * n + x]);
  const normal = Buffer.alloc(n * n * 3),
    rough = Buffer.alloc(n * n * 3);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        dx = (soft[y * n + ((x + 1) % n)] - soft[y * n + ((x + n - 1) % n)]) * 0.6,
        dy = (soft[((y + 1) % n) * n + x] - soft[((y + n - 1) % n) * n + x]) * 1.5;
      const l = hypot(dx, dy, 1);
      normal[i * 3] = 128 - (127 * dx) / l;
      normal[i * 3 + 1] = 128 - (127 * dy) / l;
      normal[i * 3 + 2] = 128 + 127 / l;
      rough[i * 3] = 255;
      rough[i * 3 + 1] = max(0, min(255, 255 * (0.38 + 0.05 * (soft[i] - 0.5)))); // roughness
      rough[i * 3 + 2] = 255; // metal
    }
  return { normal: png(n, n, normal), rough: png(n, n, rough) };
}
// Pack the maps into the exported file and point the stainless at them.
function withMaps(glb, maps) {
  const jsonLen = glb.readUInt32LE(12),
    json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  let bin = glb.subarray(20 + jsonLen + 8);
  const add = (data) => {
    const pad = (4 - (bin.length % 4)) % 4;
    bin = Buffer.concat([bin, Buffer.alloc(pad), data]);
    json.bufferViews.push({ buffer: 0, byteOffset: bin.length - data.length, byteLength: data.length });
    return json.bufferViews.length - 1;
  };
  json.images = [{ bufferView: add(maps.normal), mimeType: "image/png" }, { bufferView: add(maps.rough), mimeType: "image/png" }];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  json.textures = [{ sampler: 0, source: 0 }, { sampler: 0, source: 1 }];
  const paint = json.materials.find((m) => m.name === "Paint");
  paint.pbrMetallicRoughness = { baseColorFactor: [0.6, 0.62, 0.64, 1], metallicFactor: 1, roughnessFactor: 1, metallicRoughnessTexture: { index: 1 } };
  paint.normalTexture = { index: 0, scale: 0.14 };
  delete paint.extensions;
  const pad = (4 - (bin.length % 4)) % 4;
  bin = Buffer.concat([bin, Buffer.alloc(pad)]);
  json.buffers[0].byteLength = bin.length;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12),
    jh = Buffer.alloc(8),
    bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  jh.writeUInt32LE(text.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, text, bh, bin]);
}

await S.save(S.flush(S.node("Body")), { front: { tw: 0.318, rimR: 0.56, tread: "at", dish: 0.06, lip: 0.02, rimMat: M.dark, calMat: M.red, face: cover }, after: grain });
