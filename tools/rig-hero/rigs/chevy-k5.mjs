// node tools/rig-hero/rigs/chevy-k5.mjs : builds client/games/rig-hero/models/chevy-k5.glb.
// Chevrolet K5 Blazer, late 1970s "square body", drawn panel by panel (panels.mjs, classic-bits.mjs): sides with a shoulder
// rolled over to flat wing tops, a full-width egg-crate grille with round lamps in square bezels, squared wheel openings with
// bright lips, a white band between two mouldings, a steel cab and the white lift-off top behind it, chrome bumpers and
// slotted rally wheels. Sizes are the published ones; the shapes between them are drawn by eye.
import { truck, curve } from "../truck.mjs";
import { classic, pressed, around, onCircle, grow, T, PI, mix, clamp, smooth, seq, circle, rect, fillet } from "../classic-bits.mjs";
const { sin, cos, abs, max, min } = Math;
const L = 4.68, S1 = 4.6, BELT = 1.2, GUT = 1.812, a0 = 1.84, a1 = 2.13, DOOR0 = 1.52, DOOR1 = 2.985, CAB = 3.05;
const plan = curve([[0.11, 0.945], [0.3, 0.975], [0.8, 0.985], [4.2, 0.985], [4.5, 0.977], [4.6, 0.966]]), H = curve([[0.11, 1.105], [0.6, 1.125], [a0, 1.17], [a0 + 0.3, 1.182], [L, 1.182]]);
// a rally wheel: a silver centre with slots, a bright trim ring, a chrome cap over the hub
const wheels = (M) => ({
  tw: 0.27, rimR: 0.465, tread: "at", rimMat: M.rim, dish: 0.36, lip: 0.03, brake: false,
  face: (w) => {
    const { lathe, lx, inR } = w, x = pressed(w, { m: M.rim, rise: 0.24, land: 0.58, nuts: 6, nutR: 0.46, nut: M.chrome, nutH: 0.024, holes: around(6, (c, s, i, a) => onCircle(fillet([[-inR * 0.17, -inR * 0.075], [inR * 0.17, -inR * 0.075], [inR * 0.21, inR * 0.075], [-inR * 0.21, inR * 0.075]], inR * 0.05, 4), inR * 0.78, a)) }), q = inR * 0.33;
    lathe(M.chrome, [[0, x + 0.062], [q * 0.55, x + 0.061], [q * 0.62, x + 0.056], [q * 0.66, x + 0.057], [q * 0.92, x + 0.045], [q, x + 0.03], [q * 1.02, x - 0.006]], { n: 40 }); lathe(M.black, [[0, x + 0.0632], [q * 0.48, x + 0.0624], [q * 0.5, x + 0.0605]], { n: 26 });
    lx(M.chrome, [[0.432, 0.62], [0.428, 0.69], [0.446, 0.755], [0.462, 0.8], [0.478, 0.83], [0.484, 0.835]]);
  },
});
await truck("chevy-k5", {
  skin: false,
  mats: (mat) => ({
    band: mat("Band", 0xe9e7df, 0, 0.36, { clearcoat: 0.7, clearcoatRoughness: 0.2 }), rim: mat("Rim", 0xb9bcc0, 0.6, 0.36), seal: mat("Seal", 0x101112, 0, 0.72), hub: mat("Hub", 0x55585a, 0.7, 0.42), argent: mat("Argent", 0xa9acaf, 0.55, 0.4),
    gold: mat("Gold", 0xc99a2e, 0.6, 0.35), plate: mat("Plate", 0xe9e9e2, 0, 0.5), ink: mat("Ink", 0xe4e2d6, 0, 0.5), leather: mat("Leather", 0x5b2320, 0.02, 0.6),
  }),
  body: { s0: 0.11, s1: S1, plan, shoulder: curve([[0.11, 1.105], [0.6, 1.125], [a0, 1.17], [a0 + 0.3, 1.2], [L, 1.2]]), top: curve([[0.11, 1.125], [0.5, 1.16], [a0, 1.2], [L, 1.2]]), rocker: 0.47, waist: 0.62, tuck: 0.055, tumble: 0.018, rs: 0.035 },
  arch: { W: 0.52, H: 0.48, n: 3.4 },
  cab: { a0, a1, b0: 4.44, b1: 4.55, rail: 1.815, tumble: 0.11 },
  wheels,
  draw(c) {
    const { S, M, v, zs, arches } = c, B = classic(c), { panel, band, gap, letters, FW, BK, UP, both } = B, P = M.paint, C = M.chrome, W = M.roof;
    Object.assign(P, { metalness: 0, roughness: 0.42, clearcoat: 0.58, clearcoatRoughness: 0.26 }); Object.assign(W, { metalness: 0, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.3 });
    // ------------------------------------------------------------------ the side: tucked under, a line at each edge of the band, rolled in to the waist; the glass leans in above it
    const up = (y) => 0.928 - (0.096 * (y - BELT)) / (GUT - BELT);
    const X = (s, y) => { const p = plan(clamp(s, 0.11, S1)); if (y > BELT + 0.004) return up(y); let x = p - (y < 0.728 ? 0.052 * ((0.728 - y) / 0.258) ** 2 : 0) - 0.006 * smooth(0.728, 0.74, y) * smooth(0.965, 0.952, y) - (y > 0.985 ? 0.03 * ((y - 0.985) / 0.2) ** 2 : 0); return y > 1.183 ? mix(x, up(BELT), smooth(1.183, BELT + 0.004, y)) : x; };
    const RC = 0.045, Zb = (y) => -max(0, y - BELT) * 0.17, side = B.wrap(X, S1, RC, Zb), uB = S1 - RC + (RC * PI) / 2, gc = seq(7, (i) => S1 - RC + (RC * PI * i) / 12);
    const gv = [0.5, 0.54, 0.58, 0.63, 0.68, 0.728, 0.733, 0.74, 0.84, 0.952, 0.958, 0.965, 0.985, 1.02, 1.05, 1.08, 1.11, 1.14, 1.165, 1.183, 1.19, 1.197, BELT + 0.004];
    // a front wing: up the side, over a rolled edge, in along its flat top to the bonnet
    const R = 0.04, v0 = 1.05, arc = (R * PI) / 2, BX = 0.858, wingS = (s, t) => { const lift = (H(s) - R - v0) * smooth(0.99, v0, t); if (t < v0) return [X(s, t + lift), t + lift, zs(s)]; const a = min((t - v0) / R, PI / 2), x0 = X(s, v0 + lift) - R; return [x0 + R * cos(a) - max(0, t - v0 - arc), v0 + lift + R * sin(a) + max(0, t - v0 - arc) * 0.06, zs(s)]; };
    const inT = (s) => v0 + arc + X(s, H(s) - R) - R - BX - 0.004, SILL = 0.472;
    panel(P, [[0.125, inT(0.125)], [0.125, 0.63], ...B.cut(0, 0.63, SILL), [B.footS(0, SILL, 1), SILL], [DOOR0 - 0.008, SILL], ...seq(13, (i) => { const s = mix(DOOR0 - 0.008, 0.2, i / 12); return [s, inT(s)]; })], wingS, { out: [1, 0.6, 0], gu: [0.14, 0.17, 0.2, 0.25, 0.3, 0.4, 0.55, 0.7, 0.85, 1.0, 1.15, 1.3, 1.4], gv: [...gv.filter((y) => y < 1.04), ...seq(8, (i) => v0 + (arc * i) / 7)], r: 0.004 });
    // the wing's nose, turned in beside the grille
    panel(P, [[0.905, 0.632], [X(0.125, 0.65) - 0.006, 0.632], [X(0.125, 0.8) - 0.004, 0.8], [X(0.125, 1.0) - 0.004, 1.03], [X(0.125, 1.03) - 0.03, H(0.125) - 0.006], [0.905, H(0.125) - 0.004]], (x, y) => [x, y, zs(0.1235)], { out: FW, th: 0.03, r: 0.003 });
    // ------------------------------------------------------------------ doors
    const t = (y) => (y - BELT) / (GUT - BELT), lean = (y) => 1.915 + 0.28 * clamp(t(y)), TOP = 1.796;
    const wv = fillet([[lean(1.262) + 0.04, 1.262, 0.02], [2.29, 1.262, 0.012], [2.29, 1.752, 0.012], [lean(1.752) + 0.045, 1.752, 0.02]], 0, 4), wd = fillet([[2.322, 1.262, 0.012], [DOOR1 - 0.055, 1.262, 0.035], [DOOR1 - 0.055, 1.752, 0.045], [2.322, 1.752, 0.012]], 0, 5);
    panel(P, fillet([[DOOR0, 0.5, 0.012], [DOOR1, 0.5, 0.02], [DOOR1, TOP, 0.025], [lean(TOP), TOP, 0.02], [lean(BELT + 0.012), BELT + 0.012, 0.01], [1.85, 1.183, 0.03], [DOOR0, H(DOOR0) - 0.002, 0.008]], 0, 5), side, { holes: [wv, wd], gu: 0.11, gv: [...gv, 1.23, 1.35, 1.5, 1.65, 1.775], back: M.cabin, th: 0.026, r: 0.0045 });
    B.pane(M.glass, wv, side, { w: 0.01 }); B.pane(M.glass, wd, side, { w: 0.012 }); S.bar(C, [up(1.262) + 0.001, 1.262, zs(2.306)], [up(1.752) + 0.001, 1.752, zs(2.306)], 0.012, 0.018, { two: true, bev: 0.004 });
    panel(C, rect(2.62, BELT + 0.026, 0.68, 0.014, 0.004, 2), side, { lift: 0.008, th: 0.01, r: 0.003, gu: 9, gv: 9 });
    for (const p of [[[DOOR0 - 0.004, SILL], [DOOR0 - 0.004, 1.16]], [[DOOR1 + 0.005, SILL], [DOOR1 + 0.005, 1.18]], [[DOOR1 + 0.005, BELT + 0.01], [DOOR1 + 0.005, TOP]], [[DOOR0, 0.492], [DOOR1, 0.492]]]) gap(M.black, p, side, { w: 0.03 });
    panel(P, [[1.51, SILL], [3.0, SILL], [3.0, 0.492], [1.51, 0.492]], side, { gu: 0.3, r: 0.003 }); // the sill under the door
    { const y = 1.055, x = X(2.8, y); S.box(C, x + 0.002, y, zs(2.8), 0.01, 0.044, 0.155, { b: 0.004, two: true }); S.box(M.black, x + 0.006, y - 0.002, zs(2.8), 0.006, 0.026, 0.1, { b: 0.002, two: true }); S.bar(C, [x + 0.022, y + 0.008, zs(2.735)], [x + 0.022, y + 0.008, zs(2.865)], 0.012, 0.022, { bev: 0.005, two: true }); S.disc(C, x + 0.012, y, zs(2.9), 0.012, 0.016, { axis: "x", n: 14, two: true }); }
    // ------------------------------------------------------------------ behind the door: the quarter round the corner to the tail lamp
    const Q0 = DOOR1 + 0.01, LX = 0.805; panel(P, [...B.sill(Q0, uB + (S1, 0.966 - RC - LX), SILL, SILL, 1), [uB + 0.966 - RC - LX, BELT - 0.004], [Q0, BELT - 0.004]], side, { out: [1, 0, 0.6], gu: [3.15, 3.3, 3.45, 3.6, 3.75, 3.9, 4.05, 4.2, 4.35, 4.45, 4.52, ...gc, 4.7], gv, r: 0.004 });
    { const o = rect(3.2, 1.075, 0.135, 0.135, 0.016, 4); panel(M.black, grow(o, 0.006), side, { lift: 0.004, th: 0.002, r: 0.0005 }); panel(P, o, side, { lift: 0.0062, th: 0.006, r: 0.002 }); } // the fuel flap
    // ------------------------------------------------------------------ the white band and its mouldings
    const bandO = (s0, s1, i) => { const a = arches[i], g = 0.03, low = i === null ? [] : B.cut(i, 0.74, 0.74, 60).map(([s, y]) => [a.c + ((s - a.c) * (a.W + g)) / a.W, v.r + ((y - v.r) * (a.H + g)) / a.H]).filter(([s, y]) => y > 0.76 && y < 0.95 && s > s0 && s < s1); if (i !== null) for (const d of [-1, 1]) { const s = a.c + d * (a.W + g) * 0.996; if (s > s0 && s < s1) low[d < 0 ? "unshift" : "push"]([s, 0.7405]); } return [...(low.length && a.c - a.W - g < s0 ? [[s0, low[0][1]]] : [[s0, 0.74]]), ...low, [s1, 0.74], [s1, 0.952], [s0, 0.952]]; };
    const segs = [[0.128, DOOR0 - 0.012, 0], [DOOR0 + 0.004, DOOR1 - 0.004, null], [Q0 + 0.004, S1 - 0.03, 1]];
    for (const [s0, s1, i] of segs) { const S2 = i === 0 ? (s, y) => side(s, y) : side; panel(M.band, bandO(s0, s1, i), S2, { lift: 0.0045, th: 0.006, r: 0.001, gu: 0.075, gv: 0.045 });
      const strip = (a, b, y) => panel(C, rect((a + b) / 2, y, b - a, 0.017), S2, { lift: 0.0125, th: 0.014, r: 0.004, rs: 3, gu: 0.3, gv: 9 }); strip(s0, s1, 0.958); if (i === null) strip(s0, s1, 0.734); else { const a = arches[i], e = a.W + 0.012; if (a.c - e - s0 > 0.05) strip(s0, a.c - e, 0.734); if (s1 - a.c - e > 0.05) strip(a.c + e, s1, 0.734); } }
    for (const i of [0, 1]) B.lip(C, i, [[-0.014, -0.02], [-0.014, 0.004], [-0.006, 0.011], [0.012, 0.012], [0.02, 0.007], [0.022, -0.002]], X, { y0: i ? SILL : 0.63, y1: SILL, n: 56 });
    panel(C, rect(2.18, 0.4865, 1.62, 0.02), side, { lift: 0.006, th: 0.012, r: 0.004, gu: 0.4, gv: 9 });
    letters(C, "BLAZER", [X(1.3, 1.03) + 0.002, 1.03, zs(1.29)], { size: 0.05, depth: 0.006, gapX: 0.008, right: [0, 0, -1] }); letters(C, "BLAZER", [-X(1.3, 1.03) - 0.002, 1.03, zs(1.29)], { size: 0.05, depth: 0.006, gapX: 0.008, right: [0, 0, 1] });
    for (const [s, m] of [[0.225, M.amber], [4.47, M.ruby]]) { const x = X(s, 0.85); S.box(C, x + 0.004, 0.85, zs(s), 0.016, 0.052, 0.12, { b: 0.005, two: true }); S.box(m, x + 0.01, 0.85, zs(s), 0.012, 0.036, 0.1, { b: 0.004, two: true }); }
    // ------------------------------------------------------------------ bonnet: flat, with a raised middle; the cowl's louvres behind it
    const hood = B.bonnet({ w: () => BX, h: (s) => H(s) + 0.022, R: 0.012, crown: 0.012, s0: 0.125, nose: 0.09, dip: 0.028, bump: (a, s) => { const e = mix(0.36, 0.5, (s - 0.13) / 1.6); return 0.014 * smooth(e + 0.03, e - 0.02, a) * smooth(0.2, 0.32, s) - 0.007 * smooth(0.2, 0.12, a) * smooth(0.3, 0.5, s); } }), hg = [0.06, 0.12, 0.15, 0.18, 0.21, 0.28, ...seq(10, (i) => 0.34 + i * 0.022), 0.6, 0.7, 0.8, 0.846, 0.85, 0.855];
    panel(P, rect(0, (0.13 + 1.745) / 2, 2 * BX + 0.006, 1.615, 0.012, 4), hood, { two: false, out: UP, gu: hg.flatMap((x) => [-x, x]).concat(0).sort((a, b) => a - b), gv: [0.135, 0.142, 0.15, 0.162, 0.177, 0.195, 0.215, 0.23, 0.26, 0.29, 0.32, ...seq(13, (i) => 0.4 + i * 0.1), 1.7], th: 0.03, r: 0.004 });
    gap(M.black, [[0.12, BX + 0.002], [1.76, BX + 0.002]], (s, x) => [x, H(s) + 0.004, zs(s)], { w: 0.04, deep: 0.012, out: UP });
    const cowl = (x, s) => [x, H(s) + 0.012 + (s - 1.75) * 0.16, zs(s) + 0.07 * (x / 0.9) ** 2]; panel(P, [[-0.9, 1.755], [0.9, 1.755], [0.9, 1.862], [-0.9, 1.862]], cowl, { two: false, out: UP, th: 0.02, r: 0.003, gu: 0.1 }); for (let i = 0; i < 46; i++) { const x = -0.72 + i * 0.032, q = cowl(x, 1.8); S.box(M.black, x, q[1] + 0.0008, q[2], 0.012, 0.003, 0.058, { ry: -x * 0.05 }); }
    S.box(M.black, 0, 0.82, zs(0.95), 1.34, 0.56, 1.5);
    // ------------------------------------------------------------------ the face: bright shell, egg-crate, lamps in square bezels, signals under them
    const zf = zs(0.096), f = (x, y) => [x, y, zf], gy = 0.945, bx = 0.782, by = gy + 0.035;
    S.box(M.black, 0, gy, zf + 0.055, 1.84, 0.33, 0.01); panel(C, rect(0, gy, 1.258, 0.335), f, { two: false, out: FW, holes: [rect(0, gy, 1.235 - 0.012, 0.285, 0.012, 3)], th: 0.05, r: 0.006, rs: 3, gu: 9, gv: 9 }); panel(C, rect(bx - 0.0045, gy, 0.297, 0.335), f, { out: FW, holes: [rect(bx, gy, 0.27, 0.285, 0.012, 3)], th: 0.05, r: 0.006, rs: 3, gu: 9, gv: 9 });
    for (let i = 0; i < 25; i++) S.box(M.argent, mix(-0.594, 0.594, i / 24), gy, zf + 0.026, 0.0065, 0.285, 0.03, { b: 0 }); for (let i = 0; i < 7; i++) S.box(M.argent, 0, gy + mix(-0.12, 0.12, i / 6), zf + 0.024, 1.235, 0.0065, 0.032);
    S.box(C, 0, gy, zf + 0.004, 1.24, 0.022, 0.024, { b: 0.006 }); // and the badge across the middle bar
    { const bow = (k) => [[-0.092, -0.022], [-0.034, -0.022], [-0.026, -0.036], [0.026, -0.036], [0.034, -0.022], [0.092, -0.022], [0.078, 0.022], [0.034, 0.022], [0.026, 0.036], [-0.026, 0.036], [-0.034, 0.022], [-0.078, 0.022]].map(([x, y]) => [x * k, gy + y * k]); S.extrude(C, bow(1.12), 0.01, { at: zf - 0.018, bevel: 0.002 }); S.extrude(M.gold, bow(0.96), 0.006, { at: zf - 0.0215, bevel: 0.001 }); }
    panel(M.argent, rect(bx, gy, 0.284, 0.285, 0.008, 2), (x, y) => [x, y, zf + 0.014], { out: FW, holes: [circle(bx, by, 0.1, 34), rect(bx, gy - 0.108, 0.236, 0.046, 0.008, 2)], th: 0.03, r: 0.004, gu: 9, gv: 9 }); B.lamp(bx, by, zf + 0.014, 0.089, { ring: C, t: 0.007 }); S.lathe(M.black, [[0.1, zf + 0.02], [0.098, zf + 0.045], [0, zf + 0.05]], { axis: "z", n: 28, x: bx, y: by, two: true, face: "in" });
    S.box(M.amber, bx, gy - 0.108, zf + 0.024, 0.234, 0.044, 0.02, { b: 0.004, two: true }); for (let i = 0; i < 9; i++) S.box(M.amber, bx - 0.1 + i * 0.025, gy - 0.108, zf + 0.0135, 0.003, 0.038, 0.002, { two: true });
    panel(P, [[-0.9, 0.632], [0.9, 0.632], [0.9, 0.772], [-0.9, 0.772]], (x, y) => [x, y, zs(0.115 + 0.05 * ((0.772 - y) / 0.14) ** 2)], { two: false, out: FW, th: 0.03, r: 0.004, gv: 0.03 }); S.box(P, 0, 1.114, zf + 0.022, 1.8, 0.014, 0.03, { b: 0.004 });
    // ------------------------------------------------------------------ chrome bumpers, their bolts, guards, plates; tow hooks
    const prof = [[0, -0.034], [0.06, -0.018], [0.14, -0.008], [0.42, 0], [0.5, -0.003], [0.58, 0], [0.86, -0.008], [0.94, -0.018], [1, -0.034]];
    B.bumper(C, { dir: -1, s: 0.0, yb: v.hApp, h: 0.185, hw: 0.985, back: 0.17, prof }); B.bumper(C, { dir: 1, s: L, yb: v.hDep, h: 0.18, hw: 0.985, back: 0.15, prof });
    for (const [y, z, d] of [[v.hApp + 0.0925, zs(0), -1], [v.hDep + 0.09, zs(L), 1]]) { for (const sx of both) { S.disc(C, sx * 0.62, y, z - d * 0.004, 0.017, 0.012, { n: 18 }); S.box(C, sx * 0.31, y + 0.006, z - d * 0.012, 0.058, 0.235, 0.05, { b: 0.022, seg: 4 }); S.box(M.seal, sx * 0.31, y + 0.006, z + d * 0.01, 0.022, 0.17, 0.014, { b: 0.006 }); } B.plate(M.plate, "K5 1976", d, 0, y, z + d * 0.004, { size: 0.05, h: 0.14, gapX: 0.002 }); }
    for (const sx of both) S.tube(M.black, [[sx * 0.46, v.hApp + 0.02, zs(0.1)], [sx * 0.46, v.hApp - 0.004 + 0.012, zs(0.02)], [sx * 0.46, v.hApp + 0.03, zs(-0.03)], [sx * 0.46, v.hApp + 0.065, zs(-0.012)]], 0.012, { n: 8, seg: 14 });
    // ------------------------------------------------------------------ the screen: bowed glass in a body-colour frame with a bright strip in its rubber
    const sS = (x, y) => 1.802 + 0.28 * t(y) + 0.072 * (x / 0.9) ** 2, scr = (x, y) => [x, y, zs(sS(x, y))], fx = (y) => up(max(y, BELT)) - 0.004, gl = fillet([[-0.852, BELT + 0.045], [0.852, BELT + 0.045], [0.765, GUT - 0.05], [-0.765, GUT - 0.05]], 0.05, 7);
    panel(P, fillet([[-fx(BELT), BELT - 0.002], [fx(BELT), BELT - 0.002], [fx(GUT), GUT - 0.002], [-fx(GUT), GUT - 0.002]], 0.012, 3), scr, { two: false, out: FW, holes: [gl], th: 0.04, r: 0.01, rs: 3, back: M.cabin, gu: 0.08, gv: 0.05 }); band(M.seal, gl, scr, 0.018, 0.006, { two: false, out: FW, lift: 0.004, gu: 0.12, gv: 9 }); band(C, grow(gl, -0.002), scr, 0.005, 0.004, { two: false, out: FW, lift: 0.0085, th: 0.006, r: 0.002, gu: 0.12, gv: 9 }); panel(M.glass, gl, scr, { two: false, out: FW, th: 0, r: 0, lift: -0.008, gu: 0.12, gv: 9 });
    panel(P, [[1.876, BELT + 0.005], [lean(BELT + 0.02) - 0.006, BELT + 0.005], [lean(TOP) - 0.006, GUT - 0.004], [2.16, GUT - 0.004]], side, { gu: 9, gv: 0.1, r: 0.002 }); gap(M.black, [[lean(BELT + 0.02) - 0.003, BELT + 0.012], [lean(TOP) - 0.003, TOP]], side, { w: 0.03 });
    for (const [x, tx] of [[-0.1, -0.42], [0.62, 0.3]]) { const Q = (xx, y, o) => { const p = scr(xx, y); return [xx, y, p[2] - o]; }; S.disc(M.black, x, BELT + 0.012, Q(x, BELT, 0.02)[2], 0.014, 0.03, { n: 12 }); S.rod(M.hub, Q(x, BELT + 0.012, 0.034), Q(tx, BELT + 0.2, 0.02), 0.005, { n: 6 }); S.bar(M.black, Q(tx - 0.2, BELT + 0.075, 0.013), Q(tx + 0.17, BELT + 0.31, 0.013), 0.008, 0.015, { bev: 0 }); }
    // ------------------------------------------------------------------ the cab's back pillar, then the lift-off top with its long side glass and slanted back
    panel(P, [[DOOR1 + 0.01, BELT + 0.006], [CAB, BELT + 0.006], [CAB, GUT - 0.004], [DOOR1 + 0.01, GUT - 0.004]], side, { gu: 9, gv: 0.1, r: 0.003 });
    const T0 = CAB + 0.008, tw = fillet([[3.13, 1.262, 0.06], [4.41, 1.262, 0.06], [4.41, 1.745, 0.07], [3.13, 1.745, 0.06]], 0, 6), TB = uB + 0.075;
    panel(W, [[T0, BELT + 0.006], [TB, BELT + 0.006], [TB, GUT - 0.004], [T0, GUT - 0.004]], side, { out: [1, 0, 0.6], holes: [tw], gu: [3.1, 3.3, 3.6, 3.9, 4.2, 4.44, 4.5, ...gc], gv: 0.05, back: M.cabin, th: 0.024 }); B.pane(M.privacy, tw, side, { w: 0.022, over: 0.01, lift: 0.006 });
    band(C, grow(tw, -0.004), side, 0.005, 0.004, { lift: 0.0105, th: 0.006, r: 0.002, gu: 9, gv: 9 }); gap(M.seal, [[CAB + 0.004, BELT], [CAB + 0.004, GUT]], side, { w: 0.03, deep: 0.006 });
    gap(M.black, [[DOOR1 + 0.02, BELT + 0.001], [S1 - RC - 0.01, BELT + 0.001]], side, { w: 0.03, deep: 0.008 }); for (let i = 0; i < 6; i++) S.disc(M.hub, up(BELT + 0.03) + 0.001, BELT + 0.028, zs(3.2 + i * 0.25), 0.007, 0.005, { axis: "x", n: 8, two: true });
    const back = (x, y) => [x, y, zs(S1) + Zb(y)], xb = (y) => up(max(y, BELT)) - RC - 0.073, rg = fillet([[-xb(1.25) + 0.02, 1.245], [xb(1.25) - 0.02, 1.245], [xb(1.76) - 0.02, 1.765], [-xb(1.76) + 0.02, 1.765]], 0.05, 6);
    panel(W, [[-xb(BELT), BELT + 0.006], [xb(BELT), BELT + 0.006], [xb(GUT), GUT - 0.004], [-xb(GUT), GUT - 0.004]], back, { two: false, out: BK, holes: [rg], gu: 0.1, gv: 0.05, back: M.cabin, th: 0.024, r: 0.0005 }); B.pane(M.privacy, rg, back, { two: false, out: BK, w: 0.02, over: 0.01, lift: 0.005 }); for (let i = 0; i < 9; i++) S.box(M.privacy, 0, 1.32 + i * 0.045, back(0, 1.32 + i * 0.045)[2] - 0.004, 1.2, 0.0015, 0.001);
    // ------------------------------------------------------------------ the roof, its drip rails, the joint between cab and top
    const xg = up(GUT) + 0.012, R0 = 2.075, R1 = S1 + Zb(GUT) + 0.012, rf = B.roof(W, [[xg, GUT + 0.004], [xg - 0.004, GUT + 0.03, 0.028], [xg - 0.075, GUT + 0.06, 0.09], [0.42, GUT + 0.08, 0.3], [0, GUT + 0.087]], R0, R1, { ease: 0.1, drop: 0.034, gvN: 36, ridge: (x, s) => 0.006 * smooth(3.16, 3.22, s) * [0.18, 0.4, 0.6].reduce((q, x0) => q + Math.exp(-(((x - x0) / 0.02) ** 2)), 0) });
    panel(M.seal, [[CAB - 0.004, 0.004], [CAB + 0.012, 0.004], [CAB + 0.012, rf.L], [CAB - 0.004, rf.L]], rf.surf, { out: [0.5, 1, 0], lift: 0.0015, th: 0.002, r: 0.0003, gv: 26 * 0 + 0.05 });
    for (const sx of both) { S.box(W, sx * (xg + 0.004), GUT + 0.001, zs((R0 + R1) / 2), 0.03, 0.008, R1 - R0 - 0.01, { b: 0.003 }); S.box(C, sx * (xg + 0.018), GUT + 0.006, zs((R0 + CAB) / 2 + 0.03), 0.006, 0.018, CAB - R0 - 0.06, { b: 0.002 }); } S.box(W, 0, GUT + 0.001, zs(R0 + 0.008), 2 * xg, 0.01, 0.03, { b: 0.004 }); S.box(W, 0, GUT + 0.001, zs(R1 - 0.008), 2 * xg, 0.01, 0.03, { b: 0.004 });
    // ------------------------------------------------------------------ the tail: tailgate with the band and the name, tall lamps at the corners
    panel(P, rect(0, (0.505 + 1.19) / 2, 2 * LX - 0.014, 0.685, 0.02, 4), back, { two: false, out: BK, gu: 0.09, gv: 0.07, th: 0.03, r: 0.005 }); for (const sx of both) gap(M.black, [[sx * LX, 0.48], [sx * LX, BELT]], back, { two: false, out: BK, w: 0.03 }); S.box(P, 0, 0.488, zs(S1) - 0.02, 2 * LX + 0.02, 0.03, 0.03, { b: 0.004 });
    panel(M.band, rect(0, 0.846, 1.5, 0.21, 0.01, 3), back, { two: false, out: BK, lift: 0.004, th: 0.006, r: 0.001, gu: 0.045, gv: 0.045 }); for (const y of [0.958, 0.734]) S.box(C, 0, y, zs(S1) + 0.008, 1.53, 0.017, 0.012, { b: 0.005 }); for (const sx of both) S.box(C, sx * 0.757, 0.846, zs(S1) + 0.008, 0.016, 0.24, 0.012, { b: 0.005 });
    letters(M.black, "CHEVROLET", [0, 0.846, zs(S1) + 0.004], { size: 0.105, depth: 0.003, gapX: 0.045 }); S.box(C, 0, 1.075, zs(S1) + 0.006, 0.19, 0.055, 0.014, { b: 0.006, seg: 3 }); S.box(M.black, 0, 1.07, zs(S1) + 0.013, 0.14, 0.03, 0.006, { b: 0.002 }); S.disc(C, 0.17, 1.075, zs(S1) + 0.008, 0.014, 0.014, { n: 14 });
    for (const sx of both) { const x = sx * 0.878, z = zs(S1), y = 0.875; S.box(C, x, y, z + 0.004, 0.118, 0.43, 0.024, { b: 0.012, seg: 3 }); S.box(M.tail, x, y + 0.07, z + 0.016, 0.094, 0.255, 0.022, { b: 0.008, seg: 3 }); S.box(M.bowl, x, y - 0.1, z + 0.015, 0.094, 0.075, 0.018, { b: 0.006 }); S.box(M.lens, x, y - 0.1, z + 0.018, 0.094, 0.075, 0.018, { b: 0.006 }); S.box(M.amber, x, y - 0.17, z + 0.016, 0.094, 0.054, 0.022, { b: 0.006 }); for (let i = 0; i < 9; i++) S.box(M.tail, x, y - 0.04 + i * 0.027, z + 0.0275, 0.08, 0.003, 0.002); }
    // ------------------------------------------------------------------ mirrors, aerial, cabin, underside
    for (const sx of both) { const x = sx * (X(1.98, 1.15) + 0.0), z = zs(1.955); for (const y of [1.165, 1.42]) S.rod(C, [sx * (y < 1.2 ? 0.955 : up(1.42)), y, zs(1.99)], [x + sx * 0.12, y < 1.2 ? 1.27 : 1.42, z], 0.0065, { n: 8 }); S.rod(C, [x + sx * 0.12, 1.25, z], [x + sx * 0.12, 1.44, z], 0.0065, { n: 8 }); S.box(C, x + sx * 0.125, 1.345, z - 0.012, 0.125, 0.19, 0.036, { b: 0.014, seg: 3, ry: sx * 0.1 }); S.box(M.black, x + sx * 0.125, 1.345, z + 0.006, 0.112, 0.176, 0.004, { ry: sx * 0.1 }); S.box(C, x + sx * 0.125, 1.345, z + 0.008, 0.104, 0.168, 0.003, { ry: sx * 0.1 }); }
    S.disc(C, 0.885, H(1.45) + 0.008, zs(1.45), 0.014, 0.018, { axis: "y", n: 14 }); S.rod(C, [0.885, H(1.45) + 0.01, zs(1.45)], [0.885, 1.98, zs(1.55)], 0.003, { n: 5, r2: 0.0015 });
    c.drawCabin({ rows: [[2.3, "pair"], [3.2, "bench"]], cargo: [3.95, 4.56, 0.28], m: M.leather }); B.gauges([[-0.52, 1.17, 0.045], [-0.4, 1.17, 0.045], [-0.29, 1.17, 0.026]], zs(2.182)); S.box(M.black, 0, 1.745, zs(2.2), 0.24, 0.06, 0.02, { b: 0.012 }); for (const sx of both) S.box(M.cabin, sx * 0.42, GUT + 0.005, zs(2.27), 0.5, 0.02, 0.15, { b: 0.008, rx: 0.1 });
    c.drawUnder({ exhaust: "right" });
  },
});
