// node tools/rig-hero/rigs/toyota-fj40.mjs : builds client/games/rig-hero/models/toyota-fj40.glb.
// Toyota FJ40 Land Cruiser, drawn panel by panel (panels.mjs, classic-bits.mjs): a narrow bonnet between separate rounded
// wings with the signals on top, the white bezel round the mesh and the lamps, an upright screen, flat sides under a white
// cap with a drip rail, curved glass in the back corners, two back doors with the spare on its swing-out arm. Sizes are the
// published ones; the shapes between them are drawn by eye.
import { truck, curve } from "../truck.mjs";
import { classic, pressed, around, onCircle, grow, T, PI, mix, clamp, smooth, seq, circle, rect, fillet } from "../classic-bits.mjs";
const { sin, cos, abs } = Math;
const L = 3.84, HW = 0.8, a0 = 1.44, a1 = 1.53, cowl = 1.2, S1 = 3.76, BELT = 1.17, GUT = 1.832, RC = 0.13;
// a painted steel wheel: slots round the rim of the dish, the bright cap over the nuts
const wheels = (M) => ({
  tw: 0.22, rimR: 0.5, tread: "at", pitches: 28, brake: false, rimMat: M.wheel, dish: 0.42, lip: 0.03,
  face: (w) => {
    const { lathe, inR } = w, x = pressed(w, { m: M.wheel, rise: 0.3, land: 0.6, nuts: 6, nutR: 0.47, nut: M.steel, holes: around(6, (c, s, i, a) => onCircle(rect(0, 0, inR * 0.24, inR * 0.12, inR * 0.055, 4), inR * 0.79, a)) }), q = inR * 0.4;
    lathe(M.chrome, [[0, x + 0.044], [q * 0.5, x + 0.042], [q * 0.62, x + 0.036], [q * 0.7, x + 0.037], [q * 0.9, x + 0.027], [q, x + 0.012], [q, x - 0.006]], { n: 40 }); lathe(M.badge, [[0, x + 0.0452], [q * 0.3, x + 0.0446], [q * 0.32, x + 0.043]], { n: 26 });
  },
});
await truck("toyota-fj40", {
  skin: false,
  spareOut: 0.22,
  mats: (mat) => ({
    wheel: mat("Rim", 0xdedcd3, 0.05, 0.4, { clearcoat: 0.4, clearcoatRoughness: 0.35 }), bezel: mat("Bezel", 0xe9e7df, 0, 0.38, { clearcoat: 0.6, clearcoatRoughness: 0.2 }), seal: mat("Seal", 0x101112, 0, 0.72), hub: mat("Hub", 0x55585a, 0.7, 0.42),
    bump: mat("Bumper", 0xc9c9c4, 0.35, 0.42, { clearcoat: 0.3, clearcoatRoughness: 0.4 }), badge: mat("Badge", 0x9c1f22, 0.1, 0.4), plate: mat("Plate", 0xe9e9e2, 0, 0.5), ink: mat("Ink", 0xe4e2d6, 0, 0.5), mat: mat("Mat", 0x222222, 0, 0.9),
  }),
  body: { s0: 0.16, s1: S1, plan: curve([[0.16, 0.43], [cowl - 0.03, 0.5], [cowl + 0.03, HW], [S1, HW]]), shoulder: curve([[0.16, 1.04], [cowl, 1.1], [a0, BELT], [L, BELT]]), top: curve([[0.16, 1.07], [cowl, 1.14], [a0, BELT], [L, BELT]]), rocker: (s) => (s < cowl ? 0.64 : 0.5), waist: 0.6, tuck: 0.02, tumble: 0.012, rs: 0.04 },
  arch: { W: 0.48, H: 0.47, n: 2.2, front: { off: true } },
  cab: { a0, a1, b0: 3.7, b1: 3.73, rail: 1.845, inset: 0.012, tumble: 0.05 },
  wheels,
  draw(c) {
    const { S, M, v, zs } = c, B = classic(c), { panel, band, gap, letters, rivets, FW, BK, UP, both } = B, P = M.paint;
    Object.assign(P, { metalness: 0, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 }); Object.assign(M.roof, { metalness: 0, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    // ------------------------------------------------------------------ the surfaces: flat below, a rib under the waist, the top half leaning in
    const X = (y) => (y < BELT ? HW - 0.018 * smooth(1.08, BELT, y) + 0.007 * Math.exp(-(((y - 1.125) / 0.011) ** 2)) : HW - 0.03 - 0.034 * (y - BELT) / (GUT - BELT)), Zb = (y) => -0.03 * Math.max(0, y - BELT);
    const side = B.wrap((u, y) => X(y), S1, RC, Zb), gv = [0.62, 0.75, 0.9, 1.0, 1.07, 1.1, 1.108, 1.116, 1.125, 1.134, 1.142, 1.152], gc = seq(9, (i) => S1 - RC + (RC * PI * i) / 16), uB = S1 - RC + (RC * PI) / 2; // uB: where the corner ends on the back
    // ------------------------------------------------------------------ cowl: its side, the face behind the wing, the top with the vent flap
    panel(P, [[cowl, 0.5], [1.415, 0.5], [1.415, BELT - 0.004], [cowl, 1.13]], side, { gv, r: 0.004 });
    panel(P, [[0.4, 0.5], [HW - 0.004, 0.5], [HW - 0.004, 1.115], [0.4, 1.115]], (x, y) => [x, y, zs(cowl + 0.002)], { out: FW, th: 0.02 });
    panel(P, [[-HW + 0.02, cowl], [HW - 0.02, cowl], [HW - 0.02, a0 + 0.02], [-HW + 0.02, a0 + 0.02]], (x, s) => [x, mix(1.128, BELT + 0.004, smooth(cowl, a0, s)) - 0.02 * smooth(0.7, 0.79, abs(x)), zs(s)], { two: false, out: UP, th: 0.03, r: 0.006, gv: 0.04, gu: 0.1 });
    { const top = (x, s) => [x, mix(1.128, BELT + 0.004, smooth(cowl, a0, s)), zs(s)]; panel(M.black, rect(0, 1.33, 0.58, 0.108, 0.012, 3), top, { two: false, out: UP, lift: 0.001, th: 0.002, r: 0.0005, gv: 0.03 }); panel(P, rect(0, 1.33, 0.56, 0.092, 0.01, 3), top, { two: false, out: UP, lift: 0.009, th: 0.01, r: 0.003, gv: 0.03 }); }
    // the fresh-air flap on the left of the cowl, LAND CRUISER across the right
    for (const y of [0.83, 0.97]) S.box(P, -HW - 0.004, y, zs(1.305), 0.014, 0.11, 0.13, { b: 0.005 }); for (const y of [0.8, 0.83, 0.86, 0.94, 0.97, 1.0]) S.box(M.black, -HW - 0.0118, y, zs(1.305), 0.002, 0.007, 0.1);
    // ------------------------------------------------------------------ doors: hinges outside, a quarter light and the winding window in one frame
    const D0 = 1.425, D1 = 2.402, TOP = 1.822, lean = (y) => D0 + 0.05 + (a1 - a0) * clamp((y - BELT) / (GUT - BELT));
    const wv = fillet([[lean(1.225) + 0.045, 1.225, 0.025], [1.712, 1.225, 0.012], [1.712, 1.762, 0.012], [lean(1.762) + 0.045, 1.762, 0.03]], 0, 5), wd = fillet([[1.744, 1.225, 0.012], [D1 - 0.052, 1.225, 0.04], [D1 - 0.052, 1.762, 0.05], [1.744, 1.762, 0.012]], 0, 5);
    panel(P, fillet([[D0, 0.52, 0.012], [D1, 0.52, 0.02], [D1, TOP, 0.03], [lean(TOP), TOP, 0.03], [lean(BELT + 0.012), BELT + 0.012, 0.01], [D0, BELT - 0.004, 0.008]], 0, 5), side, { holes: [wv, wd], gu: 0.09, gv: [...gv, BELT - 0.001, BELT + 0.001, 1.2, 1.3, 1.45, 1.6, 1.7, 1.785], back: M.cabin, th: 0.026, r: 0.0045 });
    B.pane(M.glass, wv, side, { w: 0.01 }); B.pane(M.glass, wd, side, { w: 0.012 }); S.box(M.hub, X(1.26) - 0.008, 1.262, zs(1.69), 0.02, 0.016, 0.035, { b: 0.003, two: true });
    for (const p of [[[D1 + 0.004, 0.5], [D1 + 0.004, TOP]], [[1.42, 0.5], [1.42, BELT]], [[1.41, 0.512], [2.42, 0.512]]]) gap(M.black, p, side, { w: 0.034 });
    for (const y of [0.68, 1.035]) B.hinge(P, (s, yy) => X(yy), D0 - 0.003, y, { l0: 0.055, l1: 0.095, h: 0.042 });
    S.disc(M.chrome, X(1.035) + 0.004, 1.035, zs(2.3), 0.027, 0.01, { axis: "x", n: 22, two: true }); S.rod(M.chrome, [X(1.035), 1.035, zs(2.3)], [X(1.035) + 0.036, 1.035, zs(2.3)], 0.009, { n: 10, two: true }); S.bar(M.chrome, [X(1.035) + 0.036, 1.035, zs(2.315)], [X(1.035) + 0.034, 1.035, zs(2.2)], 0.012, 0.022, { bev: 0.004, two: true });
    // ------------------------------------------------------------------ behind the doors: the quarter turned round the back corner, the glazed half above it
    const Q0 = D1 + 0.008, sw = rect(2.985, 1.497, 0.97, 0.5, 0.05, 6), cw = rect(S1 - RC + (RC * PI) / 4 + 0.005, 1.497, 0.215, 0.5, 0.045, 6);
    panel(P, [...B.sill(Q0, uB + 0.075, 0.5, 0.5, 1), [uB + 0.075, BELT - 0.004], [Q0, BELT - 0.004]], side, { out: [1, 0, 0.6], gu: [2.6, 2.75, 2.9, 3.05, 3.2, 3.35, 3.5, ...gc], gv, r: 0.004 });
    panel(P, [[Q0, BELT + 0.006], [uB + 0.075, BELT + 0.006], [uB + 0.075, GUT - 0.006], [Q0, GUT - 0.006]], side, { out: [1, 0, 0.6], holes: [sw, cw], gu: [2.5, 2.6, 2.8, 3.0, 3.2, 3.4, 3.5, 3.58, ...gc], gv: 0.05, back: M.cabin, th: 0.02 });
    B.pane(M.glass, sw, side, { w: 0.014, over: 0.008 }); B.pane(M.glass, cw, side, { out: [1, 0, 0.8], w: 0.012, over: 0.007, g: gc });
    for (const [s, l] of [[2.975, 0], [3.0, -0.007]]) panel(M.chrome, rect(s, 1.497, 0.016, 0.48, 0.002, 1), side, { lift: l, r: 0.002, th: 0.012, gu: 9, gv: 9 }); S.box(M.black, X(1.5) + 0.002, 1.49, zs(2.955), 0.012, 0.04, 0.016, { b: 0.003, two: true });
    gap(M.black, [[Q0, BELT + 0.001], [S1 - RC, BELT + 0.001], ...gc.slice(1), uB + 0.07].map((p) => (Array.isArray(p) ? p : [p, BELT + 0.001])), side, { w: 0.04, deep: 0.014, out: [1, 0, 0.6] });
    rivets(P, seq(8, (i) => [Q0 + 0.08 + i * 0.15, BELT + 0.028]), side, { rad: 0.007 });
    B.lip(P, 1, [[-0.012, -0.012], [-0.012, 0.008], [-0.004, 0.0135], [0.016, 0.0135], [0.026, 0.006], [0.028, -0.002]], (s, y) => X(y), { y0: 0.5 });
    // the filler behind the right-hand door
    S.disc(M.black, X(0.98) + 0.001, 0.98, zs(2.53), 0.045, 0.008, { axis: "x", n: 24 }); S.disc(M.chrome, X(0.98) + 0.013, 0.98, zs(2.53), 0.036, 0.024, { axis: "x", n: 24, r2: 0.032 }); S.box(M.chrome, X(0.98) + 0.026, 0.98, zs(2.53), 0.01, 0.012, 0.05, { b: 0.003 });
    // ------------------------------------------------------------------ the bonnet: rolled sides, a raised middle, the side latches
    const w = (s) => mix(0.45, 0.528, (s - 0.17) / 1.02), hood = B.bonnet({ w, h: (s) => mix(1.078, 1.13, clamp((s - 0.17) / 1.02)), R: 0.06, crown: 0.02, s0: 0.165, nose: 0.09, dip: 0.055, bump: (a, s) => 0.011 * smooth(w(s) * 0.62, w(s) * 0.55, a) * smooth(0.24, 0.32, s) }), ue = (s) => w(s) + 0.15;
    panel(P, [[-ue(0.165), 0.165], [ue(0.165), 0.165], [ue(1.192), 1.192], [-ue(1.192), 1.192]], hood, { two: false, out: UP, gu: [0.12, 0.2, 0.245, 0.255, 0.265, 0.275, 0.285, 0.295, 0.33, 0.37, 0.39, 0.405, 0.42, 0.435, 0.45, 0.465, 0.48, 0.495, 0.51, 0.53, 0.55, 0.6].flatMap((x) => [-x, x]).concat(0).sort((a, b) => a - b), gv: [0.168, 0.173, 0.18, 0.19, 0.202, 0.216, 0.232, 0.25, 0.265, 0.28, 0.3, 0.32, ...seq(10, (i) => 0.4 + i * 0.08)], th: 0.02, r: 0.004 });
    for (const s of [0.36]) { const x = w(s) + 0.008; S.box(M.hub, x + 0.004, 0.965, zs(s), 0.014, 0.05, 0.045, { b: 0.004, two: true }); S.box(M.black, x + 0.012, 0.995, zs(s), 0.016, 0.05, 0.022, { b: 0.005, two: true }); }
    letters(M.chrome, "TOYOTA", [w(1.0) + 0.0095, 1.012, zs(1.0)], { size: 0.034, depth: 0.003, gapX: 0.006, right: [-0.076, 0, -1] }); letters(M.chrome, "TOYOTA", [-w(1.0) - 0.0095, 1.012, zs(1.0)], { size: 0.034, depth: 0.003, gapX: 0.006, right: [-0.076, 0, 1] });
    S.box(M.black, 0, 0.8, zs(0.7), 0.82, 0.34, 0.94); S.box(P, 0.425, 0.84, zs(0.7), 0.01, 0.26, 1.02, { two: true }); for (const y of [0.955, 0.93]) S.box(M.seal, 0.455, y, zs(0.72), 0.05, 0.01, 0.95, { b: 0.004, two: true });
    // ------------------------------------------------------------------ the wings, their signals, the joint with the cowl
    const wing = B.wing(P, [[0.095, 0.6], [0.165, 0.875, 0.2], [0.42, 0.942, 0.18], [1.02, 0.95, 0.16], [1.232, 0.5]], { xin: 0.43, xout: 0.832, R: 0.075, skirt: 0.05, crown: 0.008, th: 0.016 });
    for (const sx of both) { const y = 0.932; S.disc(M.chrome, sx * 0.665, y + 0.005, zs(0.37), 0.05, 0.03, { axis: "y", n: 24, r2: 0.042 }); S.ball(M.amber, sx * 0.665, y + 0.02, zs(0.37), 0.041, { sy: 0.85, n: 20 }); S.ring(M.chrome, sx * 0.665, y + 0.021, zs(0.37), 0.042, 0.004, { axis: "y", n: 24, k: 5 }); }
    // ------------------------------------------------------------------ the face: the painted shell, the white bezel, mesh, lamps
    const zf = zs(0.14), gy = 0.898, f = (x, y) => [x, y, zf], lx = 0.374;
    panel(P, fillet([[-0.47, 0.64], [0.47, 0.64], [0.5, 1.03, 0.04], [-0.5, 1.03, 0.04]], 0.03, 4), (x, y) => [x, y, zs(0.178)], { two: false, out: FW, th: 0.05, r: 0.01, rs: 3 }); S.box(M.black, 0, gy, zs(0.172), 0.92, 0.22, 0.01); for (let i = 0; i < 9; i++) S.box(M.black, mix(-0.3, 0.3, i / 8), 0.7, zs(0.177), 0.045, 0.012, 0.004, { b: 0.001 });
    const pill = fillet([[-0.505, gy - 0.142], [0.505, gy - 0.142], [0.505, gy + 0.142], [-0.505, gy + 0.142]], 0.132, 10), slot = rect(0, gy, 0.44, 0.205, 0.022, 4);
    panel(M.bezel, pill, f, { two: false, out: FW, holes: [slot, circle(lx, gy, 0.101, 34), circle(-lx, gy, 0.101, 34)], th: 0.04, r: 0.013, rs: 4, gu: 0.06, gv: 0.05 }); band(M.bezel, grow(pill, -0.028), f, 0.006, 0.002, { two: false, out: FW, lift: 0.004, th: 0.006 });
    for (let i = 0; i < 31; i++) S.box(M.hub, mix(-0.228, 0.228, i / 30), gy, zf + 0.02, 0.0028, 0.205, 0.004); for (let i = 0; i < 14; i++) S.box(M.hub, 0, gy + mix(-0.096, 0.096, i / 13), zf + 0.017, 0.47, 0.0028, 0.004);
    letters(M.bezel, "TOYOTA", [0, gy, zf + 0.004], { size: 0.054, depth: 0.012, gapX: 0.012, right: [-1, 0, 0] });
    B.lamp(lx, gy, zf + 0.012, 0.09); S.lathe(M.black, [[0.104, zf + 0.01], [0.1, zf + 0.03], [0, zf + 0.034]], { axis: "z", n: 28, x: lx, y: gy, two: true, face: "in" });
    // ------------------------------------------------------------------ bumper: a plain channel with its bolts, hooks and plate
    const by = v.hApp + 0.058; S.box(M.bump, 0, by, zs(0.035), 1.5, 0.116, 0.07, { b: 0.014, seg: 3 }); for (const sx of both) { S.box(M.bump, sx * 0.755, by, zs(0.055), 0.05, 0.11, 0.1, { b: 0.02, seg: 3, ry: sx * 0.3 }); for (const x of [0.36, 0.44]) S.disc(M.hub, sx * x, by, zs(0) - 0.001, 0.012, 0.009, { n: 6 }); S.box(M.black, sx * 0.4, by, zs(0.16), 0.07, 0.09, 0.24); S.tube(M.hub, [[sx * 0.4, by - 0.055, zs(0.06)], [sx * 0.4, by - 0.075, zs(0.0)], [sx * 0.4, by - 0.045, zs(-0.03)], [sx * 0.4, by - 0.015, zs(-0.015)]], 0.011, { n: 8, seg: 14 }); }
    B.plate(M.plate, "FJ40", -1, 0, by + 0.005, zs(0) - 0.004, { h: 0.1, size: 0.056, gapX: 0.012 });
    // ------------------------------------------------------------------ the screen: flat glass in an upright frame, wipers hung from the top
    const Z = (y) => zs(a0 + ((a1 - a0) * (y - BELT)) / (GUT - BELT)), scr = (x, y) => [x, y, Z(y)], fx = (y) => X(Math.max(y, BELT + 0.001)) - 0.002, gl = fillet([[-0.678, BELT + 0.062], [0.678, BELT + 0.062], [0.655, GUT - 0.06], [-0.655, GUT - 0.06]], 0.045, 6);
    panel(P, fillet([[-fx(BELT), BELT + 0.006], [fx(BELT), BELT + 0.006], [fx(GUT), GUT - 0.004], [-fx(GUT), GUT - 0.004]], 0.016, 3), scr, { two: false, out: FW, holes: [gl], th: 0.045, r: 0.009, rs: 3, back: M.cabin, gu: 0.08, gv: 0.05 }); B.pane(M.glass, gl, scr, { two: false, out: FW, w: 0.016, over: 0.008 });
    panel(P, [[a0 + 0.006, BELT + 0.008], [lean(BELT + 0.02) - 0.006, BELT + 0.008], [lean(TOP) - 0.006, GUT - 0.006], [a1 + 0.004, GUT - 0.006]], side, { gu: 9, gv: 0.1, r: 0.002 }); gap(M.black, [[lean(BELT + 0.02) - 0.003, BELT + 0.01], [lean(TOP) - 0.003, TOP]], side, { w: 0.03 });
    for (const x of [0.33, -0.33]) B.wiper(Z, [x, GUT - 0.032], [x + 0.13, 1.5], { half: 0.17, lean: -0.05 }); for (const sx of both) S.box(P, sx * 0.6, BELT + 0.012, Z(BELT) - 0.006, 0.07, 0.03, 0.03, { b: 0.006 });
    // ------------------------------------------------------------------ the white cap and its drip rail
    const xg = X(GUT) + 0.012, R0 = a1 - 0.055, R1 = S1 + 0.012; B.roof(M.roof, [[xg, GUT + 0.004], [xg - 0.004, GUT + 0.034, 0.028], [xg - 0.075, GUT + 0.066, 0.09], [0.35, GUT + 0.086, 0.3], [0, GUT + 0.092]], R0, R1, { ease: 0.1, drop: 0.036, ridge: (x) => 0.005 * (Math.exp(-(((x - 0.24) / 0.014) ** 2)) + Math.exp(-(((x - 0.48) / 0.014) ** 2))), gvN: 40 });
    for (const sx of both) { S.box(M.roof, sx * (xg + 0.008), GUT + 0.001, zs((R0 + R1) / 2), 0.034, 0.01, R1 - R0 - 0.01, { b: 0.004 }); S.box(M.roof, sx * (xg + 0.024), GUT + 0.008, zs((R0 + R1) / 2), 0.006, 0.02, R1 - R0 - 0.01, { b: 0.002 }); } S.box(M.roof, 0, GUT + 0.001, zs(R0 + 0.008), 2 * xg + 0.04, 0.01, 0.03, { b: 0.004 }); S.box(M.roof, 0, GUT + 0.001, zs(R1 - 0.008), 2 * xg + 0.04, 0.01, 0.03, { b: 0.004 });
    // ------------------------------------------------------------------ the back: two doors on outside hinges, each with its window; lamps in the corners
    const back = (x, y) => [x, y, zs(S1) + Zb(y)], xb = HW - RC - 0.079, dw = rect(0.312, 1.505, 0.44, 0.47, 0.045, 6), dgv = [...gv, BELT - 0.001, BELT + 0.001, 1.3, 1.45, 1.6, 1.75];
    panel(P, fillet([[0.004, 0.535, 0.006], [xb, 0.535, 0.04], [xb, 1.822, 0.03], [0.004, 1.822, 0.006]], 0, 5), back, { out: BK, holes: [dw], gu: 0.045, gv: dgv, back: M.cabin, th: 0.026, r: 0.0045 }); B.pane(M.glass, dw, back, { out: BK, w: 0.014, over: 0.008 });
    for (const p of [[[0, 0.53], [0, 1.82]], [[xb + 0.003, 0.53], [xb + 0.003, 1.82]], [[0, 0.526], [xb, 0.526]]]) gap(M.black, p, back, { out: BK, w: 0.03 }); S.box(P, 0, 0.516, zs(S1) - 0.012, 2 * xb + 0.03, 0.034, 0.02);
    for (const y of [0.66, 1.03, 1.69]) { const z = back(0, y)[2]; S.box(P, xb - 0.05, y, z + 0.006, 0.09, 0.036, 0.011, { b: 0.003, two: true }); S.box(P, xb + 0.028, y, z + 0.006, 0.04, 0.04, 0.011, { b: 0.003, two: true }); S.rod(P, [xb + 0.002, y - 0.026, z + 0.012], [xb + 0.002, y + 0.026, z + 0.012], 0.009, { n: 10, two: true }); for (const o of [-0.075, -0.035]) S.disc(M.hub, xb + o, y, z + 0.0125, 0.0055, 0.004, { n: 8, two: true }); }
    S.disc(M.chrome, -0.05, 1.03, zs(S1) + 0.004, 0.024, 0.01, { n: 20 }); S.rod(M.chrome, [-0.05, 1.03, zs(S1)], [-0.05, 1.03, zs(S1) + 0.034], 0.008, { n: 10 }); S.bar(M.chrome, [-0.05, 1.045, zs(S1) + 0.034], [-0.05, 0.94, zs(S1) + 0.034], 0.02, 0.012, { bev: 0.004 });
    for (const sx of both) { const x = sx * 0.655, z = zs(S1) - 0.008; S.box(M.chrome, x, 0.78, z + 0.012, 0.082, 0.232, 0.024, { b: 0.012, seg: 3 }); S.box(M.tail, x, 0.822, z + 0.022, 0.066, 0.13, 0.022, { b: 0.01, seg: 3 }); S.box(M.amber, x, 0.713, z + 0.022, 0.066, 0.075, 0.022, { b: 0.01, seg: 3 }); for (let i = 0; i < 8; i++) S.box(i < 5 ? M.tail : M.amber, x, 0.876 - i * 0.026, z + 0.0335, 0.052, 0.003, 0.002); S.box(M.ruby, x, 0.62, z + 0.012, 0.05, 0.03, 0.012, { b: 0.003 }); }
    letters(M.chrome, "TOYOTA", [-0.42, 1.07, zs(S1) + 0.0005], { size: 0.036, depth: 0.004, gapX: 0.006 }); B.plate(M.plate, "FJ40", 1, -0.4, 0.71, zs(S1) + 0.012, { w: 0.3, h: 0.15, size: 0.07, gapX: 0.012 }); S.box(M.chrome, -0.4, 0.8, zs(S1) + 0.02, 0.1, 0.022, 0.034, { b: 0.006 });
    // the spare on its arm, hinged at the right-hand corner
    S.spare(wheels(M), [0.2, 0.98, zs(S1) + 0.16]); S.disc(M.black, 0.2, 0.98, zs(S1) + 0.05, 0.09, 0.09, { n: 22 }); S.bar(M.black, [-0.12, 0.575, zs(S1) + 0.04], [0.7, 0.575, zs(S1) + 0.04], 0.045, 0.045, { up: [0, 1, 0] }); S.bar(M.black, [0.2, 0.58, zs(S1) + 0.04], [0.2, 0.98, zs(S1) + 0.04], 0.05, 0.04, {}); S.rod(M.black, [0.7, 0.5, zs(S1) + 0.04], [0.7, 0.65, zs(S1) + 0.04], 0.02, { n: 12 }); S.box(M.hub, -0.13, 0.575, zs(S1) + 0.05, 0.05, 0.07, 0.03, { b: 0.006 });
    const ry = v.hDep + 0.05; for (const sx of both) { S.box(M.bump, sx * 0.565, ry, zs(L) - 0.04, 0.36, 0.1, 0.07, { b: 0.014, seg: 3 }); S.box(M.bump, sx * 0.755, ry, zs(L) - 0.085, 0.045, 0.095, 0.15, { b: 0.016, seg: 3 }); } S.box(M.black, 0, ry - 0.01, zs(L) - 0.075, 1.4, 0.08, 0.06, { b: 0.006 });
    S.box(M.hub, 0, ry - 0.005, zs(L) - 0.03, 0.12, 0.085, 0.024, { b: 0.005 }); S.tube(M.hub, [[0, ry - 0.03, zs(L) - 0.02], [0, ry - 0.035, zs(L) + 0.035], [0, ry + 0.005, zs(L) + 0.055], [0, ry + 0.03, zs(L) + 0.03]], 0.012, { n: 8, seg: 16 });
    // ------------------------------------------------------------------ steps, mirrors, aerial
    for (const sx of both) { S.box(M.black, sx * 0.79, 0.435, zs(1.83), 0.17, 0.022, 1.05, { b: 0.008 }); for (let i = 0; i < 5; i++) S.box(M.mat, sx * (0.735 + i * 0.028), 0.448, zs(1.83), 0.012, 0.008, 0.98, { b: 0.003 }); for (const s of [1.45, 2.2]) S.bar(M.black, [sx * 0.5, 0.5, zs(s)], [sx * 0.78, 0.43, zs(s)], 0.03, 0.03); }
    for (const sx of both) { const x = sx * (X(1.24) + 0.002); S.box(M.chrome, x, 1.2, zs(1.452), 0.02, 0.06, 0.03, { b: 0.005 }); S.tube(M.chrome, [[x, 1.21, zs(1.45)], [x + sx * 0.06, 1.225, zs(1.42)], [x + sx * 0.12, 1.3, zs(1.41)], [x + sx * 0.13, 1.36, zs(1.41)]], 0.0065, { n: 8, seg: 16 }); S.ball(M.chrome, x + sx * 0.13, 1.4, zs(1.4), 0.07, { sz: 0.35, n: 24 }); S.disc(M.black, x + sx * 0.13, 1.4, zs(1.406), 0.07, 0.01, { n: 28 }); S.disc(M.chrome, x + sx * 0.13, 1.4, zs(1.413), 0.064, 0.003, { n: 28 }); }
    S.disc(M.black, -0.7, 1.147, zs(1.28), 0.014, 0.02, { axis: "y", n: 12 }); S.rod(M.chrome, [-0.7, 1.15, zs(1.28)], [-0.72, 1.98, zs(1.36)], 0.003, { n: 5, r2: 0.0015 });
    // ------------------------------------------------------------------ inside
    c.drawCabin({ rows: [[1.85, "pair"]], cargo: [2.75, 3.7, 0.22], m: M.leather }); B.gauges([[-0.36, 1.165, 0.045], [-0.26, 1.165, 0.03]], zs(1.722));
    for (const sx of both) { S.box(M.leather, sx * 0.56, 0.86, zs(3.2), 0.26, 0.1, 0.8, { b: 0.03, seg: 3 }); S.box(M.leather, sx * 0.7, 1.05, zs(3.2), 0.06, 0.24, 0.8, { b: 0.025, seg: 3 }); } S.box(M.black, 0, 1.765, zs(1.6), 0.2, 0.055, 0.02, { b: 0.01 });
    c.drawUnder({ exhaust: "right" });
  },
});
