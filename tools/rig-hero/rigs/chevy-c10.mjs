// node tools/rig-hero/rigs/chevy-c10.mjs
// 1968 Stepside. Adapted from the K5 front clips, doors and windshield.
// Draw the sheet metal in Blazer coordinates, then drop it onto the C10 chassis.
import { truck, curve } from "../truck.mjs";
import { classic, grow, T, PI, mix, clamp, smooth, seq, circle, rect, fillet } from "../classic-bits.mjs";
const { sin, cos, abs, max, min } = Math;
const L = 5.01, S1 = 3.085, BELT = 1.2, GUT = 1.812, a0 = 1.84, a1 = 2.13, DOOR0 = 1.52, DOOR1 = 2.865, drop = 0.16;
const plan = curve([[0.11, 0.945], [0.3, 0.975], [0.8, 0.985], [4.2, 0.985], [4.5, 0.977], [4.6, 0.966]]), H = curve([[0.11, 1.105], [0.6, 1.125], [a0, 1.17], [a0 + 0.3, 1.182], [L, 1.182]]);

// Five rounded cast spokes, recessed behind a polished rolled rim.
const wheels = M => ({
  tw: 0.243, rimR: 0.64, tread: "road", dish: 0.39, rimMat: M.alloy,
  face({ put, lathe, xf, inR }) {
    const hub = xf + 0.031;
    lathe(M.rim, [[0, hub], [0.063, hub], [0.074, hub - 0.009], [0.07, xf - 0.022]], { n: 36 });
    lathe(M.chrome, [[0, hub + 0.024], [0.026, hub + 0.022], [0.034, hub + 0.014], [0.036, hub]], { n: 32 });
    lathe(M.steel, [[0, hub + 0.025], [0.02, hub + 0.024]], { n: 24 });
    for (let i = 0; i < 5; i++) {
      const a = 2 * PI * i / 5;
      const g = new T.LatheGeometry([[0.021, 0.048], [0.026, 0.07], [0.03, 0.12], [0.041, 0.178], [0.05, inR + 0.005]].map(p => new T.Vector2(...p)), 14);
      const pos = g.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const t = pos.getY(k) / inR;
        pos.setX(k, pos.getX(k) * 0.65 + hub - 0.015 - 0.051 * t ** 3);
      }
      g.computeVertexNormals();
      put(M.rim, g.rotateX(a));
      put(M.chrome, new T.CylinderGeometry(0.009, 0.011, 0.018, 6).rotateZ(PI/2).translate(hub + 0.006, 0.052, 0).rotateX(a + PI/5));
    }
  }
});
await truck("chevy-c10", {
  skin: false,
  mats: mat => ({
    seal: mat("Seal", 0x141415, 0, 0.7), ink: mat("Ink", 0xfff3da, 0, 0.38),
    plate: mat("Plate", 0xece0c7, 0, 0.45), red: mat("Enamel", 0xc3201a, 0.24, 0.22),
    wood: [0x503122, 0x39251e, 0x62412b, 0x44291b].map((h, i) => mat("Walnut" + i, h, 0, 0.36))
  }),
  body: { s0: 0.11, s1: L - 0.11, plan, shoulder: curve([[0.11, 1.105], [0.6, 1.125], [a0, 1.17], [a0 + 0.3, 1.2], [L, 1.2]]), top: curve([[0.11, 1.125], [0.5, 1.16], [a0, 1.2], [L, 1.2]]), rocker: 0.47, waist: 0.62, tuck: 0.055, tumble: 0.018, rs: 0.035 },
  arch: { W: 0.424, H: 0.56, lift: 0.111, n: 2.2, rear: { W: 0.399, H: 0.545, off: true } },
  cab: { a0, a1, b0: 2.985, b1: S1, rail: 1.815, tumble: 0.11 },
  wheels,
  draw(c) {
    const { S, M, v, zs, arches } = c, B = classic(c), { panel, band, gap, letters, FW, BK, UP, both } = B, P = M.paint, C = M.chrome, W = P;

    Object.assign(P, { metalness: 0.09, roughness: 0.29, clearcoat: 0.93, clearcoatRoughness: 0.12 });
    M.glass.opacity = 0.26;
    M.tail.emissiveIntensity = 0.11;
    M.tail.color.setHex(0x670512);
    C.metalness = 0.82;
    M.alloy.metalness = 0.69;
    const twin = { two: true }, rounded = { ...twin, b: 0.009, seg: 3 };
    const up = (y) => 0.928 - (0.096 * (y - BELT)) / (GUT - BELT);
    const X = (s, y) => { const p = plan(clamp(s, 0.11, S1)); if (y > BELT + 0.004) return up(y); let x = p - (y < 0.728 ? 0.052 * ((0.728 - y) / 0.258) ** 2 : 0) - 0.005 * smooth(0.708, 0.732, y) * smooth(0.88, 0.735, y) - (y > 0.985 ? 0.03 * ((y - 0.985) / 0.2) ** 2 : 0); return y > 1.183 ? mix(x, up(BELT), smooth(1.183, BELT + 0.004, y)) : x; };
    const RC = 0.09, Zb = (y) => -max(0, y - BELT) * 0.17, side = B.wrap(X, S1, RC, Zb), uB = S1 - RC + (RC * PI) / 2, gc = seq(7, (i) => S1 - RC + (RC * PI * i) / 12);
    const gv = [0.5, 0.54, 0.58, 0.63, 0.68, 0.728, 0.733, 0.74, 0.84, 0.952, 0.958, 0.965, 0.985, 1.02, 1.05, 1.08, 1.11, 1.14, 1.165, 1.183, 1.19, 1.197, BELT + 0.004];
    // a front wing: up the side, over a rolled edge, in along its flat top to the bonnet
    const R = 0.074, v0 = 1.01, arc = (R * PI) / 2, BX = 0.858, wingS = (s, t) => { const lift = (H(s) - R - v0) * smooth(0.99, v0, t); if (t < v0) return [X(s, t + lift), t + lift, zs(s)]; const a = min((t - v0) / R, PI / 2), x0 = X(s, v0 + lift) - R; return [x0 + R * cos(a) - max(0, t - v0 - arc), v0 + lift + R * sin(a) + max(0, t - v0 - arc) * 0.06, zs(s)]; };
    const inT = (s) => v0 + arc + X(s, H(s) - R) - R - BX - 0.004, SILL = 0.472;
    panel(P, [[0.125, inT(0.125)], [0.125, 0.63], ...B.cut(0, 0.63, SILL), [B.footS(0, SILL, 1), SILL], [DOOR0 - 0.008, SILL], ...seq(13, (i) => { const s = mix(DOOR0 - 0.008, 0.2, i / 12); return [s, inT(s)]; })], wingS, { out: [1, 0.6, 0], gu: [0.14, 0.17, 0.2, 0.25, 0.3, 0.4, 0.55, 0.7, 0.85, 1.0, 1.15, 1.3, 1.4], gv: [...gv.filter((y) => y < 1.04), ...seq(8, (i) => v0 + (arc * i) / 7)], r: 0.004 });
    // the wing's nose, turned in beside the grille
    panel(P, [[0.905, 0.632], [X(0.125, 0.65) - 0.006, 0.632], [X(0.125, 0.8) - 0.004, 0.8], [X(0.125, 1.0) - 0.004, 1.03], [X(0.125, 1.03) - 0.03, H(0.125) - 0.006], [0.905, H(0.125) - 0.004]], (x, y) => [x, y, zs(0.1235)], { out: FW, th: 0.03, r: 0.003 });
    // ------------------------------------------------------------------ doors
    const t = (y) => (y - BELT) / (GUT - BELT), lean = (y) => 1.915 + 0.28 * clamp(t(y)), TOP = 1.796;
    const wv = fillet([[lean(1.262) + 0.04, 1.262, 0.02], [2.29, 1.262, 0.012], [2.29, 1.752, 0.012], [lean(1.752) + 0.045, 1.752, 0.02]], 0, 4), wd = fillet([[2.322, 1.262, 0.012], [DOOR1 - 0.055, 1.262, 0.035], [DOOR1 - 0.055, 1.752, 0.045], [2.322, 1.752, 0.012]], 0, 5);
    panel(P, fillet([[DOOR0, 0.5, 0.012], [DOOR1, 0.5, 0.02], [DOOR1, TOP, 0.025], [lean(TOP), TOP, 0.02], [lean(BELT + 0.012), BELT + 0.012, 0.01], [1.85, 1.183, 0.03], [DOOR0, H(DOOR0) - 0.002, 0.008]], 0, 5), side, { holes: [wv, wd], gu: 0.11, gv: [...gv, 1.23, 1.35, 1.5, 1.65, 1.775], back: M.cabin, th: 0.026, r: 0.0045 });
    B.pane(M.glass, wv, side, { w: 0.01 }); B.pane(M.glass, wd, side, { w: 0.012 }); S.bar(C, [up(1.262) + 0.001, 1.262, zs(2.306)], [up(1.752) + 0.001, 1.752, zs(2.306)], 0.012, 0.018, { two: true, bev: 0.004 });
    panel(C, rect(2.57, BELT + 0.026, 0.55, 0.014, 0.004, 2), side, { lift: 0.008, th: 0.01, r: 0.003, gu: 9, gv: 9 });
    for (const p of [[[DOOR0 - 0.004, SILL], [DOOR0 - 0.004, 1.16]], [[DOOR1 + 0.005, SILL], [DOOR1 + 0.005, 1.18]], [[DOOR1 + 0.005, BELT + 0.01], [DOOR1 + 0.005, TOP]], [[DOOR0, 0.492], [DOOR1, 0.492]]]) gap(M.black, p, side, { w: 0.03 });
    panel(P, [[1.51, SILL], [2.87, SILL], [2.87, 0.492], [1.51, 0.492]], side, { gu: 0.3, r: 0.003 }); // the sill under the door
    { const y = 1.055, x = X(2.68, y); S.box(C, x + 0.002, y, zs(2.68), 0.01, 0.044, 0.155, { b: 0.004, two: true }); S.box(M.black, x + 0.006, y - 0.002, zs(2.68), 0.006, 0.026, 0.1, { b: 0.002, two: true }); S.bar(C, [x + 0.022, y + 0.008, zs(2.615)], [x + 0.022, y + 0.008, zs(2.745)], 0.012, 0.022, { bev: 0.005, two: true }); S.disc(C, x + 0.012, y, zs(2.78), 0.012, 0.016, { axis: "x", n: 14, two: true }); }

    S.disc(C, X(2.76, 0.978) + 0.006, 0.978, zs(2.76), 0.015, 0.012, { axis: "x", ...twin });
    // Cab corners wrap into a single rear wall with a wide gasketed window.
    const back = (x, y) => [x, y, zs(S1) + Zb(y)];
    const rg = rect(0, 1.504, 1.44, 0.452, 0.047, 6);
    panel(P, [[DOOR1 + 0.009, SILL], [uB + 0.12, SILL], [uB + 0.12, GUT], [DOOR1 + 0.009, GUT]], side,
      { out: [1, 0, 1], gu: [2.94, ...gc], gv: [...gv, 1.27, 1.57, 1.76], back: M.cabin });
    panel(P, [[-0.82, SILL], [0.82, SILL], [0.82, BELT], [0.738, GUT], [-0.738, GUT], [-0.82, BELT]], back,
      { two: false, out: BK, holes: [rg], gv: [BELT, 1.26, 1.74], back: M.cabin, th: 0.024 });
    B.pane(M.glass, rg, back, { two: false, out: BK, w: 0.022, over: 0.012, lift: 0.006 });
    for (const [m, radius, offset] of [[M.seal, 0.062, 0.004], [C, 0.049, 0.019]])
      S.disc(m, -X(2.955, 1.047) - offset, 1.047, zs(2.955), radius, 0.022, { axis: "x", n: 28 });
    const lip = [[-0.006,-0.024],[-0.006,0.007],[0,0.015],[0.018,0.012],[0.03,0.004],[0.041,-0.002]];
    B.lip(P, 0, lip, X, { y0: 0.63, y1: SILL, n: 56 });
    S.box(C, X(0.26, 0.84), 0.84, zs(0.26), 0.019, 0.063, 0.136, rounded);
    S.box(M.amber, X(0.26, 0.84) + 0.008, 0.84, zs(0.26), 0.014, 0.052, 0.121, rounded);
    // ------------------------------------------------------------------ bonnet: flat, with a raised middle; the cowl's louvres behind it
    const hood = B.bonnet({ w: () => BX, h: (s) => H(s) + 0.022, R: 0.012, crown: 0.012, s0: 0.125, nose: 0.09, dip: 0.028, bump: (a, s) => { const e = mix(0.61, 0.65, (s - 0.13) / 1.6); return 0.032 * smooth(e + 0.03, e - 0.02, a) * smooth(0.2, 0.32, s) - -0.014 * smooth(0.042, 0, a) * smooth(0.3, 0.5, s); } }), hg = [0.06, 0.12, 0.15, 0.18, 0.21, 0.28, ...seq(10, (i) => 0.34 + i * 0.022), 0.6, 0.7, 0.8, 0.846, 0.85, 0.855];
    panel(P, rect(0, (0.13 + 1.745) / 2, 2 * BX + 0.006, 1.615, 0.012, 4), hood, { two: false, out: UP, gu: hg.flatMap((x) => [-x, x]).concat(0).sort((a, b) => a - b), gv: [0.135, 0.142, 0.15, 0.162, 0.177, 0.195, 0.215, 0.23, 0.26, 0.29, 0.32, ...seq(13, (i) => 0.4 + i * 0.1), 1.7], th: 0.03, r: 0.004 });
    gap(M.black, [[0.12, BX + 0.002], [1.76, BX + 0.002]], (s, x) => [x, H(s) + 0.004, zs(s)], { w: 0.04, deep: 0.012, out: UP });
    // The transition from the fender tops into the cowl.
    S.box(P, 0.89, 1.152, zs(1.697), 0.104, 0.054, 0.367, { ...twin, b: 0.026, seg: 4 });
    S.box(P, 0.829, 1.802, zs(2.536), 0.032, 0.025, 0.777, { ...twin, b: 0.01 });
    const cowl = (x, s) => [x, H(s) + 0.012 + (s - 1.75) * 0.16, zs(s) + 0.07 * (x / 0.9) ** 2]; panel(P, [[-0.9, 1.755], [0.9, 1.755], [0.9, 1.862], [-0.9, 1.862]], cowl, { two: false, out: UP, th: 0.02, r: 0.003, gu: 0.1 }); for (let i = 0; i < 46; i++) { const x = -0.72 + i * 0.032, q = cowl(x, 1.8); S.box(M.black, x, q[1] + 0.0008, q[2], 0.012, 0.003, 0.058, { ry: -x * 0.05 }); }
    S.box(M.black, 0, 0.82, zs(0.95), 1.34, 0.56, 1.5);

    // Twin grille openings with bright reveals and a red enamel bowtie.
    const zf = zs(0.096), f = (x, y) => [x, y, zf], gy = 0.866, bx = 0.803;
    const slots = [-1, 1].map(d => rect(0, gy + d * 0.087, 1.302, 0.129, 0.021, 5));
    panel(P, rect(0, gy, 1.862, 0.467, 0.061, 6), f, { two: false, out: FW,
      holes: [...slots, ...both.map(d => circle(d * bx, gy, 0.1, 32))], th: 0.042, r: 0.009 });
    S.box(M.black, 0, gy, zf + 0.058, 1.8, 0.364, 0.019);
    for (const o of slots) band(C, o, f, 0.021, 0.011, { two: false, out: FW, lift: 0.012, th: 0.022, r: 0.004 });
    for (const d of both) for (let i = -2; i <= 2; i++)
      S.box(M.trim, 0, gy + d * 0.087 + i * 0.022, zf + 0.039, 1.31, 0.003, 0.009);
    panel(M.alloy, rect(bx, gy, 0.236, 0.304, 0.037, 5), f, { out: FW, holes: [circle(bx, gy, 0.101, 36)], lift: 0.009, r: 0.006 });
    B.lamp(bx, gy, zf - 0.002, 0.092, { ring: C, t: 0.008 });
    S.box(M.amber, 0.554, gy - 0.087, zf + 0.013, 0.166, 0.084, 0.022, rounded);
    for (let i = 0; i < 8; i++) S.box(M.amber, 0.486 + i * 0.019, gy - 0.087, zf, 0.004, 0.074, 0.005, twin);
    { const bow = (k) => [[-0.092, -0.022], [-0.034, -0.022], [-0.026, -0.036], [0.026, -0.036], [0.034, -0.022], [0.092, -0.022], [0.078, 0.022], [0.034, 0.022], [0.026, 0.036], [-0.026, 0.036], [-0.034, 0.022], [-0.078, 0.022]].map(([x, y]) => [x * k, gy + y * k]);
      S.extrude(C, bow(1.12), 0.01, { at: zf - 0.018, bevel: 0.002 }); S.extrude(M.red, bow(0.96), 0.006, { at: zf - 0.0215, bevel: 0.001 });
      for (const d of both) {
        const badge = (u, y) => [d * (X(1.368, 0.954) + 0.007), y, zs(1.368 + d * u)];
        for (const [m,k,h] of [[C,0.63,0.002],[M.red,0.54,0.006]]) panel(m, bow(k).map(([u,y]) => [u,y+0.088]), badge, { two:false,out:[d,0,0],lift:h,th:0.006,r:0.001 });
      }
    }
    // ------------------------------------------------------------------ the screen: bowed glass in a body-colour frame with a bright strip in its rubber
    const sS = (x, y) => 1.802 + 0.28 * t(y) + 0.072 * (x / 0.9) ** 2, scr = (x, y) => [x, y, zs(sS(x, y))], fx = (y) => up(max(y, BELT)) - 0.004, gl = fillet([[-0.852, BELT + 0.045], [0.852, BELT + 0.045], [0.765, GUT - 0.05], [-0.765, GUT - 0.05]], 0.05, 7);
    panel(P, fillet([[-fx(BELT), BELT - 0.002], [fx(BELT), BELT - 0.002], [fx(GUT), GUT - 0.002], [-fx(GUT), GUT - 0.002]], 0.012, 3), scr, { two: false, out: FW, holes: [gl], th: 0.04, r: 0.004, rs: 3, back: M.cabin, gu: 0.097, gv: 0.057 }); band(M.seal, gl, scr, 0.018, 0.006, { two: false, out: FW, lift: 0.004, gu: 0.12, gv: 9 }); band(C, grow(gl, -0.002), scr, 0.005, 0.004, { two: false, out: FW, lift: 0.0085, th: 0.006, r: 0.002, gu: 0.12, gv: 9 }); panel(M.glass, gl, scr, { two: false, out: FW, th: 0, r: 0, lift: -0.008, gu: 0.12, gv: 9 });
    panel(P, [[1.876, BELT + 0.005], [lean(BELT + 0.02) - 0.006, BELT + 0.005], [lean(TOP) - 0.006, GUT - 0.004], [2.16, GUT - 0.004]], side, { gu: 9, gv: 0.1, r: 0.002 }); gap(M.black, [[lean(BELT + 0.02) - 0.003, BELT + 0.012], [lean(TOP) - 0.003, TOP]], side, { w: 0.03 });
    for (const [x, tx] of [[-0.1, -0.42], [0.62, 0.3]]) { const Q = (xx, y, o) => { const p = scr(xx, y); return [xx, y, p[2] - o]; }; S.disc(M.black, x, BELT + 0.012, Q(x, BELT, 0.02)[2], 0.014, 0.03, { n: 12 }); S.rod(M.steel, Q(x, BELT + 0.012, 0.034), Q(tx, BELT + 0.088, 0.02), 0.005, { n: 6 }); S.bar(M.black, Q(tx - 0.2, BELT + 0.075, 0.013), Q(tx + 0.17, BELT + 0.101, 0.013), 0.008, 0.015, { bev: 0 }); }
    S.box(P, 0, 1.808, zs(2.549), 1.675, 0.023, 0.874, { b: 0.01 });
    const xg = up(GUT) + 0.012, R0 = 2.075, R1 = S1 + Zb(GUT) + 0.012; B.roof(W, [[xg, GUT + 0.004], [xg - 0.004, GUT + 0.03, 0.028], [xg - 0.075, GUT + 0.06, 0.09], [0.42, GUT + 0.08, 0.3], [0, GUT + 0.087]], R0, R1, { ease: 0.1, drop: 0.034, gvN: 36 });

    for (const d of both) {
      S.rod(C, [d * 0.948, 1.178, zs(1.99)], [d * 1.087, 1.307, zs(2.06)], 0.011);
      S.disc(C, d * 1.087, 1.307, zs(2.06), 0.071, 0.027, { n: 32 });
      S.disc(M.alloy, d * 1.087, 1.307, zs(2.06) + 0.016, 0.064, 0.006, { n: 32 });
    }
    const steering = S.steering;
    S.steering = center => steering(center, { m: P });
    c.drawCabin({ rows: [[2.3, "bench", { head: false, back: 0.445 }]], m: M.leather }); B.gauges([[-0.52, 1.17, 0.045], [-0.4, 1.17, 0.045], [-0.29, 1.17, 0.026]], zs(2.182)); S.box(M.black, 0, 1.745, zs(2.2), 0.24, 0.06, 0.02, { b: 0.012 }); for (const sx of both) S.box(M.cabin, sx * 0.42, GUT + 0.005, zs(2.27), 0.5, 0.02, 0.15, { b: 0.008, rx: 0.1 });

    // Narrow box, rolled rails and pressed inner walls.
    const front = 3.117, end = 4.882, mid = (front + end) / 2, len = end - front;
    const box = (m, x, y, s, w, h, l, o) => S.box(m, x, y, zs(s), w, h, l, o);
    box(P, 0.615, 0.901, mid, 0.028, 0.566, len, rounded);
    for (const y of [0.807, 0.893]) box(P, 0.602, y, mid, 0.015, 0.029, len - 0.18, rounded);
    for (const s of [front, end]) {
      box(P, 0.646, 0.87, s, 0.063, 0.624, 0.072, rounded);
      box(P, 0, 0.9, s, 1.21, 0.54, 0.036, { b: 0.01 });
      S.rod(P, [-0.604, 1.17, zs(s)], [0.604, 1.17, zs(s)], 0.025, { n: 18 });
      for (const [width, height, lift] of [[1.12, 0.386, 0.023], [1.015, 0.252, 0.032]])
        box(P, 0, 0.923, s + lift, width, height, 0.022, { b: 0.01, seg: 3 });
    }
    S.rod(P, [0.64, 1.176, zs(front - 0.023)], [0.64, 1.176, zs(end + 0.039)], 0.038, { n: 24, ...twin });
    S.disc(M.seal, 0.64, 1.176, zs(end + 0.04), 0.032, 0.003, twin);
    for (let i = 0; i < 9; i++) S.disc(C, 0.6, 1.062, zs(front + 0.105 + i * 0.194), 0.007, 0.006, { axis: "x", n: 8, ...twin });
    // Eight varnished boards. Swept grain follows a different knot on each.
    box(M.black, 0, 0.681, mid, 1.22, 0.068, len);
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 0.15;
      box(M.wood[i % 4], x, 0.723, mid, 0.149, 0.031, len - 0.037);
      for (let k = 0; k < 9; k++) {
        const rows = seq(19, j => {
          const z = mid + (j - 9) * 0.095;
          const u = x + (k - 4) * 0.014 + 0.003 * sin(j * 0.65 + i) + 0.009 * Math.exp(-((j - 4 - i) ** 2) / 6) * sin(k * 0.6);
          return [[u, 0.7392, zs(z)], [u + 0.0018 + 0.0014 * cos(j + k), 0.7392, zs(z)]];
        });
        S.sheet(M.wood[(i + 1) % 4], rows, { from: [x, 0, zs(mid)] });
      }
    }
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.149;
      box(M.alloy, x, 0.741, mid, 0.024, 0.008, len - 0.04);
      for (let j = -3; j <= 3; j++) S.disc(C, x, 0.746, zs(mid + j * 0.26), 0.0055, 0.004, { axis: "y", n: 8 });
    }
    // A separate rounded fender on each side. Turn both ends back into
    // the box, then roll the shoulder inwards over the wheel tub.
    const start = 3.281, stop = 4.728, shoulder = 0.981, radius = 0.091;
    const flank = (s, y) => 0.987 - 0.056 * clamp((0.71 - y) / 0.24) ** 2
      - 0.005 * smooth(0.708, 0.732, y) * smooth(0.88, 0.735, y);
    panel(P, [...B.sill(start, stop, 0.49, 0.49, 1), [stop, shoulder], [start, shoulder]],
      (s, y) => [flank(s, y), y, zs(s)], { gv: [0.53,0.586,0.647,0.687,0.708,0.72,0.732,0.78,0.88,0.94] });
    // Sweep one continuous rolled edge around the three free sides of the stamping.
    const course = [
      ...seq(18, i => [start, mix(0.49, shoulder, i/18), -PI/2]),
      ...seq(11, i => [start, shoulder, -PI/2 + i*PI/20]),
      ...seq(20, i => [mix(start, stop, (i+1)/21), shoulder, 0]),
      ...seq(11, i => [stop, shoulder, i*PI/20]),
      ...seq(18, i => [stop, mix(shoulder, 0.49, (i+1)/18), PI/2])
    ];
    S.sheet(P, course.map(([s,y,a]) => {
      const at = (r,x) => [x,y + r*cos(a),zs(s + r*sin(a))];
      const x = flank(s,y);
      return [at(0,x-0.0005), ...seq(10, i => at(radius*sin((i+1)*PI/20), x-radius*(1-cos((i+1)*PI/20)))), at(radius,0.61)];
    }), { ...twin, from: [0.66, 0.68, zs(mid)] });
    // Keep the rear tubs outboard of the wood.
    S.sheet(M.black, seq(49, i => {
      const [s,y] = c.archPt(arches[1], PI*i/48);
      return [[flank(s,y)-0.012,y,zs(s)],[0.635,y+0.009,zs(s)],[0.635,0.485,zs(s)]];
    }), { ...twin, from: [0.81, 0.51, zs(c.aR)], inside: true });
    B.lip(P, 1, lip, flank, { y0: 0.49, n: 60 });
    box(P, 0.814, 0.48, 3.216, 0.376, 0.049, 0.292, { ...twin, b: 0.022, seg: 4 });
    for (let i = 0; i < 5; i++) box(P, 0.711 + i * 0.055, 0.504, 3.155, 0.021, 0.009, 0.095, twin);
    box(M.seal, 0.989, 0.864, 4.59, 0.016, 0.085, 0.168, rounded);
    box(M.ruby, 0.997, 0.864, 4.59, 0.012, 0.074, 0.156, rounded);
    box(M.red, 1.004, 0.864, 4.59, 0.004, 0.069, 0.04, twin);
    letters(M.ink, "CHEVROLET", [0, 0.922, zs(end + 0.044)], { size: 0.088, depth: 0.004, gapX: 0.026 });
    for (const [y, r, m] of [[0.814, 0.079, M.tail], [0.676, 0.041, M.lens]]) {
      S.disc(M.trim, 0.756, y, zs(end + 0.01), r + 0.009, 0.054, { n: 32, ...twin });
      S.ring(C, 0.756, y, zs(end + 0.037), r, 0.004, { n: 32, ...twin });
      S.disc(m, 0.756, y, zs(end + 0.044), r - 0.004, 0.019, { n: 32, ...twin });
      S.ring(m, 0.756, y, zs(end + 0.054), r * 0.72, 0.004, { n: 24, ...twin });
    }
    S.tube(M.rubber, [[0.685,1.078,zs(4.88)],[0.708,0.93,zs(4.94)],[0.68,0.885,zs(4.99)],[0.637,0.93,zs(5.002)],[0.625,1.026,zs(4.986)]], 0.011, twin);
    S.tube(C, [[0.625,1.026,zs(4.986)],[0.628,1.114,zs(4.95)],[0.653,1.11,zs(4.911)],[0.685,1.078,zs(4.88)]], 0.005, twin);

    // Set just the body down. Keep the bumper strike heights and belly in physics coordinates.
    for (const mesh of S.flush(S.node("SheetMetal")).children) S.put(mesh.material, mesh.geometry, 0, -drop, 0);
    // The chassis narrows behind the cab to clear the running boards.
    c.B.plan = s => s > 2.1 ? 0.65 : plan(s);
    c.drawUnder({ exhaust: false });
    // Route the exhaust below the wood deck on the lowered chassis.
    S.tube(M.steel, [[0.22,0.3,zs(1.34)], [0.42,0.29,zs(2.23)], [0.42,0.31,zs(3.28)],
      [0.43,0.502,zs(c.aR)], [0.49,0.36,zs(4.29)], [0.52,0.343,zs(4.91)]], 0.026, { n: 12, seg: 42 });
    S.disc(C, 0.52, 0.343, zs(4.918), 0.033, 0.063, { n: 20 });
    S.disc(M.black, 0.52, 0.343, zs(4.951), 0.029, 0.004, { n: 20 });
    const prof = [[0,-0.034],[0.06,-0.018],[0.14,-0.008],[0.5,0],[0.86,-0.008],[0.94,-0.018],[1,-0.034]];
    for (const [dir, s, yb, hw] of [[-1, 0, v.hApp, 0.984], [1, L, v.hDep, 0.907]]) {
      B.bumper(C, { dir, s, yb, h: 0.169, hw, back: 0.155, prof });
      S.disc(C, 0.59, yb + 0.083, zs(s) - dir * 0.005, 0.015, 0.014, twin);
      B.plate(M.plate, "C10 68", dir, 0, yb + 0.075, zs(s) + dir * 0.007, { size: 0.05, h: 0.135 });
    }
    box(P, 0, 0.451, 0.178, 1.815, 0.076, 0.138, { b: 0.026, seg: 3 });
  }
});
