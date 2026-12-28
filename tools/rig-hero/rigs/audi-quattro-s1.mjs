// node tools/rig-hero/rigs/audi-quattro-s1.mjs : builds client/games/rig-hero/models/audi-quattro-s1.glb.
// Audi Sport Quattro S1 E2, the short Group B car, drawn panel by panel (panels.mjs, coupe.mjs): an upright nose with four
// lamps behind a row of rally lamps, the snow-plough dam with its winglets, boxed arches, outlets in the bonnet, the
// two-level rear wing, white with yellow, grey and red bands climbing to the tail. Overall sizes are the published ones; the
// shapes between them are drawn by eye.
import { truck, curve, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
import { hull, loft, dome, cabin, write, archLine, dense, footOf, liner, cockpit, lip, behind, under, boxed, stripe } from "../coupe.mjs";
const { abs, max, min } = Math;
const L = 4.24, a0 = 1.52, a1 = 1.98, b0 = 2.78, b1 = 3.42;

// white rally wheel: ten flat spokes standing well inside a deep rim
const wheels = (M, tw) => ({
  tw, rimR: 0.66, tread: "road", rimMat: M.rim, dish: 0.16, lip: 0.02, calMat: M.black,
  face: ({ put, lathe, xf, inR }) => {
    const hub = inR * 0.4;
    for (let i = 0; i < 10; i++) {
      const g = new T.BoxGeometry(1, 1, 1, 1, 4, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, w = mix(inR * 0.17, inR * 0.24, t), top = p.getZ(k) > 0, z = top ? -0.004 + 0.012 * Math.sin(t * PI) : -0.04; p.setXYZ(k, p.getX(k) * w * (top ? 0.8 : 1), mix(hub * 0.8, inR + 0.003, t), z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / 10), xf, 0, 0);
    }
    lathe(M.rim, [[hub * 0.42, xf + 0.004], [hub * 0.9, xf + 0.006], [hub, xf - 0.004], [hub, xf - 0.045]], { n: 30 });
    lathe(M.black, [[0, xf + 0.012], [hub * 0.3, xf + 0.012], [hub * 0.4, xf + 0.004], [hub * 0.42, xf - 0.01]], { n: 20 });
    for (let i = 0; i < 5; i++) put(M.steel, new T.CylinderGeometry(0.009, 0.011, 0.02, 6).rotateZ(-PI / 2).translate(xf + 0.012, hub * 0.68, 0).rotateX((i * 2 * PI) / 5));
  },
});

await truck("audi-quattro-s1", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0xf0f0ea, 0.15, 0.4), yellow: mat("Yellow", 0xf2bd0c, 0.05, 0.4), grey: mat("Grey", 0x55595e, 0.05, 0.4), red: mat("Red", 0xb81616, 0.05, 0.4), flapm: mat("Flap", 0xa81818, 0, 0.8), seal: mat("Seal", 0x0c0d0e, 0, 0.6), silver: mat("Silver", 0xb9bdbe, 0.8, 0.3),
    gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.2, { clearcoat: 1, clearcoatRoughness: 0.08 }), lamp: mat("Lamp", 0xfff2b0, 0.1, 0.2, { emissive: 0xffe9a0, emissiveIntensity: 1.6 }),
  }),
  body: {
    s0: 0.1, s1: 4.2,
    plan: curve([[0.1, 0.78], [0.3, 0.83], [1, 0.845], [3.4, 0.845], [4.2, 0.8]]), shoulder: curve([[0.1, 0.84], [0.5, 0.86], [1.5, 0.91], [2.8, 0.945], [4.2, 0.97]]),
    top: () => 0.88, rocker: 0.24, waist: 0.6, tuck: 0.04, tumble: 0.03, rs: 0.035, crownP: 3,
  },
  arch: { W: 0.375, H: 0.375, n: 3.2 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.27 }),
  wheels: (M) => wheels(M, 0.25),
  draw(c) {
    const { S, M, v, zs, arches } = c, P = panels(S), { panel, band, letters } = P, UP = [0, 1, 0], both = [-1, 1]; thrifty(S);
    Object.assign(M.paint, { metalness: 0.05, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.07 });
    const fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);
    // ------------------------------------------------------------------ the surfaces
    const wid = curve([[0, 0.835], [1, 0.852], [2.4, 0.855], [3.4, 0.85], [4.24, 0.825]]), ysh = curve([[0.08, 0.847], [0.5, 0.866], [1.0, 0.888], [1.5, 0.912], [2.2, 0.932], [2.9, 0.95], [3.5, 0.968], [4.2, 0.98]]);
    // a pressed line runs along the side a hand below the shoulder
    const width = (s, y) => wid(s) - 0.05 * clamp((0.56 - y) / 0.33) ** 2 - 0.03 * clamp((y - 0.72) / 0.22) ** 1.5 - 0.006 * smooth(0.735, 0.72, y) * smooth(0.45, 0.6, y);
    const H = hull({ zs, width, front: { at: curve([[0.26, 0.02], [0.34, 0.0], [0.5, 0.005], [0.62, 0.02], [0.66, 0.06], [0.84, 0.085], [0.87, 0.1]]), D: 0.17, n: 3.2 }, back: { at: curve([[0.3, 4.16], [0.4, 4.22], [0.56, 4.24], [0.62, 4.225], [0.9, 4.195], [0.98, 4.18]]), D: 0.2, n: 3.4 } });
    const cr = (s) => 0.08 + 0.92 * smooth(0.1, 0.6, s) * smooth(4.2, 3.75, s);
    const Lf = loft({ zs, lens: [0.18, 0.18, 0.18, 0.13, 0.06, 0.3, 0.5], points: (s) => {
      const q = (y) => [H.side(s, y), y], h = ysh(s), x = H.side(s, h);
      return [q(0.24), q(0.42), q(0.6), q(0.72), [x, h], [x - 0.045, h + 0.028 * cr(s)], [x * 0.62, h + 0.042 * cr(s)], [0, h + 0.05 * cr(s)]];
    } });
    const flank = (s, y) => [H.side(s, y), y, zs(s)], KN = 5;
    const V = (s, y) => Lf.V(s, y, 4), on = (list) => list.map(([s, y]) => [s, V(s, y)]), tx = (list) => list.map(([x, s]) => [s, Lf.Vx(s, x, KN)]), top = Lf.top(KN);
    const D = dome({ zs, f: [1.45, 2.0], b: [3.62, 2.86], X: [0.75, 0.6], DF: [0.27, 0.2], DB: [0.35, 0.2], nF: 3, nB: 3.2, belt: curve([[1.4, 0.93], [1.8, 0.94], [2.2, 0.952], [2.9, 0.97], [3.5, 0.988], [3.7, 0.992]]), gut: curve([[2.0, 1.262], [2.3, 1.28], [2.6, 1.278], [2.86, 1.255]]), crown: 0.062, mid: 2.4, p: 3 });
    const foot = footOf(D, zs, 0.03);
    // ------------------------------------------------------------------ nose: dam, bumper, grille
    const ns = (s, y) => [H.noseS(s, y), y], nx = (x, y) => [H.noseX(x, y), y], up = (f, s, y0, y1, s1 = s) => seq(9, (i) => f(mix(s, s1, i / 8), mix(y0, y1, i / 8))), half2 = (r) => [...r, ...r.map(([u, y]) => [-u, y]).reverse()], nh = (o) => dense([...o, o[0]], 0.05).slice(0, -1).map(([x, y]) => nx(x, y));
    const outN = (p) => [p[0], 0, p[2] - zs(1.6)], outT = (p) => [p[0], 0, p[2] - zs(2.8)], face = { two: false, out: outN, gu: 0.045, gv: 0.03 }, NS = 0.445, Y0 = 0.29;
    const cool = fillet([[-0.48, 0.365], [0.48, 0.365], [0.48, 0.515], [-0.48, 0.515]], 0.02, 3), duct = fillet([[0.57, 0.375], [0.76, 0.375], [0.76, 0.505], [0.57, 0.505]], 0.02, 3), grille = fillet([[-0.765, 0.668], [0.765, 0.668], [0.755, 0.815], [-0.755, 0.815]], 0.015, 3);
    panel(M.paint, half2(up(ns, NS, Y0, 0.606)), H.nose, { ...face, holes: [cool, duct, duct.map(([x, y]) => [-x, y])].map(nh), th: 0.04, r: 0.008, rs: 3 });
    panel(M.paint, half2(up(ns, NS, 0.612, 0.843)), H.nose, { ...face, holes: [nh(grille)], th: 0.04, r: 0.005 }); band(M.gloss, nh(grille), H.nose, 0.012, 0, { ...face, lift: 0.002, th: 0.03, r: 0.002 });
    behind(S, M.black, H.nose, 0.29, 0.84, 0.8, zs(1.2), 0.1);
    const across = (m, x0, x1, y, w, h, d) => { const q = seq(9, (k) => { const x = mix(x0, x1, k / 8), p = H.nose(H.noseX(x, y), y); return [x, y, p[2] + d]; }); for (let k = 0; k < 8; k++) S.bar(m, q[k], q[k + 1], w, h, { bev: 0, up: UP }); };
    for (let i = 0; i < 6; i++) { across(M.trim, -0.36, 0.36, 0.688 + i * 0.022, 0.02, 0.005, 0.03); across(M.trim, -0.5, 0.5, 0.378 + i * 0.025, 0.03, 0.005, 0.06); for (const sx of both) if (i < 5) across(M.trim, min(sx * 0.58, sx * 0.77), max(sx * 0.58, sx * 0.77), 0.39 + i * 0.026, 0.03, 0.005, 0.05); }
    { const z = H.nose(0, 0.742)[2] + 0.004; for (const x of [-0.069, -0.023, 0.023, 0.069]) S.ring(M.chrome, x, 0.742, z, 0.029, 0.0045, { two: false, axis: "z", n: 24, k: 6 }); }
    for (const sx of both) for (const x of [0.47, 0.655]) { const z = H.nose(H.noseX(x, 0.742), 0.742)[2] + 0.018; S.lampRect(sx * x, 0.742, z, 0.165, 0.122, { two: false, bezel: M.black, bw: 0.006 }); }
    // the four rally lamps in front of it on their bar
    for (const x of [-0.45, -0.155, 0.155, 0.45]) { const z = zs(0) + 0.0; S.lathe(M.black, [[0, z + 0.1], [0.055, z + 0.085], [0.088, z + 0.03], [0.095, z]], { axis: "z", n: 26, x, y: 0.655, two: false }); S.lampRound(x, 0.655, z, 0.09, { bezel: M.black, two: false, bw: 0.008, glow: M.lamp }); S.bar(M.steel, [x, 0.56, z + 0.06], [x, 0.62, z + 0.06], 0.03, 0.012, { up: [0, 0, 1] }); }
    for (const sx of both) panel(M.amber, nh(fillet([[sx * 0.6, 0.55], [sx * 0.76, 0.55], [sx * 0.76, 0.592], [sx * 0.6, 0.592]], 0.006, 2)), H.nose, { ...face, lift: 0.002, th: 0.006, r: 0.002 });
    // splitter, and the winglets at the corners of the dam
    lip(S, M.black, H.nose, 0.3, { yb: v.hApp, h: 0.02, u: H.noseS(NS, 0.3), out: 0.06 });
    for (const sx of both) { const w = (x, y, s) => [sx * x, y, zs(s)]; S.sheet(M.paint, seq(6, (i) => { const t = i / 5; return [w(0.8 + 0.005 * t, 0.33 + 0.16 * t * t, 0.12 + 0.34 * t), w(0.955, 0.33 + 0.16 * t * t, 0.14 + 0.32 * t)]; }), { two: true, from: [0, 0, zs(0.3)] }); S.sheet(M.paint, seq(6, (i) => { const t = i / 5; return [w(0.8 + 0.005 * t, 0.322 + 0.16 * t * t, 0.12 + 0.34 * t), w(0.955, 0.322 + 0.16 * t * t, 0.14 + 0.32 * t)]; }), { two: true, from: [0, 2, zs(0.3)] }); S.extrude(M.paint, fillet([[zs(0.1), 0.29], [zs(0.47), 0.29], [zs(0.47), 0.53], [zs(0.4), 0.53], [zs(0.12), 0.37]], 0.02, 3), 0.01, { plane: "zy", at: sx * 0.96 - 0.005, bevel: 0.002 }); }
    // ------------------------------------------------------------------ bonnet with its outlets
    const front = (x) => 0.112 + 0.17 * (1 - (1 - (abs(x) / 0.835) ** 3.2) ** (1 / 3.2)), rear = (x) => 4.172 - 0.2 * (1 - (1 - (abs(x) / 0.826) ** 3.4) ** (1 / 3.4)), cowl = (x) => 1.425 + 0.045 * (abs(x) / 0.66) ** 2, bx = seq(17, (i) => mix(-0.66, 0.66, i / 16)), vents = both.map((sx) => fillet([[sx * 0.17, 0.62], [sx * 0.52, 0.62], [sx * 0.52, 0.93], [sx * 0.17, 0.93]], 0.02, 3)), mid = fillet([[-0.27, 1.1], [0.27, 1.1], [0.27, 1.25], [-0.27, 1.25]], 0.02, 3);
    const bon = [...bx.map((x) => [x, front(x)]), ...bx.slice().reverse().map((x) => [x, cowl(x) - 0.012])];
    panel(M.paint, bon, top, { two: false, out: UP, gu: 0.066, gv: [0.13, 0.15, 0.175, 0.2, 0.24, 0.28, 0.34, ...fine(0.4, 1.5, 0.07)], r: 0.004, holes: [...vents, mid], th: 0.028 });
    for (const o of [...vents, mid]) { band(M.black, o, top, 0.008, 0, { two: true, out: UP, th: 0.03, lift: 0.0015, r: 0.002, gu: 0.1, gv: 0.1 }); }
    for (const sx of both) for (let i = 0; i < 7; i++) { const s = 0.65 + i * 0.043, p = top(sx * 0.345, s); S.box(M.paint, sx * 0.345, p[1] + 0.003, p[2], 0.345, 0.006, 0.036, { rx: 0.42, two: true }); } for (let i = 0; i < 4; i++) { const p = top(0, 1.12 + i * 0.036); S.box(M.black, 0, p[1] - 0.004, p[2], 0.53, 0.006, 0.03, { rx: 0.4, two: true }); }
    for (const sx of both) for (const s of [0.2, 1.36]) { const p = top(sx * 0.56, s); S.disc(M.silver, sx * 0.56, p[1] + 0.003, p[2], 0.017, 0.006, { axis: "y", n: 14 }); S.disc(M.black, sx * 0.56, p[1] + 0.006, p[2], 0.006, 0.006, { axis: "y", n: 8 }); }
    // ------------------------------------------------------------------ front wings
    const DF0 = 1.53, DR0 = 2.52, Y1 = 0.27, so = { out: [1, 0.5, 0], gu: 0.07, gv: 0.05, r: 0.004 }, arW = archLine(c, 0, 0.004, (s, y) => y > Y1 + 0.005);
    panel(M.paint, [...on(dense([[0.185, 0.8495], [NS + 0.006, 0.8485], [NS + 0.006, Y0], [arW[0][0], Y0]].slice(0, 3), 0.05)), ...on(arW.filter(([s, y]) => s > 0.9 || y > Y0)), ...on(dense([[DF0, Y1], [DF0, 0.6], [DF0, 0.9]])), ...tx([[foot(DF0) - 0.012, DF0], [foot(1.5) - 0.012, 1.5]]), ...tx(bx.slice(9).reverse().map((x) => [x + 0.006, cowl(x) - 0.004])).slice(0, 1), ...tx(seq(16, (i) => [0.666, mix(1.44, front(0.666), i / 15)]))], Lf.surf, { ...so, th: 0.028 });
    // the boxed arches, the works colours running on across them
    const base = (s) => 0.33 + max(0, s - 1.35) * 0.142, H1 = 0.08, BANDS = [M.yellow, M.grey, M.red].map((m, k) => ({ m, lo: (s) => (s < 1 ? 9 : base(s) + k * H1), hi: (s) => s < 1 ? 9 : min(base(s) + (k + 1) * H1, 0.93) }));
    for (const i of [0, 1]) boxed(c, i, flank, M.paint, { h: 0.064, w: 0.075, bands: BANDS });
    // ------------------------------------------------------------------ doors, quarters, deck
    const inn = (s) => (s < 3.36 ? foot(s) - 0.006 : 0.655), edge = (a, b, n) => seq(n + 1, (i) => { const s = mix(a, b, i / n); return [inn(s), s]; });
    panel(M.paint, [...on(dense([[DF0 + 0.006, Y1], [DR0, Y1], [DR0, 0.6], [DR0, 0.92]])), ...tx(edge(DR0, DF0 + 0.006, 12)), ...on(dense([[DF0 + 0.006, 0.9], [DF0 + 0.006, 0.6], [DF0 + 0.006, Y1]]).slice(0, -1))], Lf.surf, { ...so, gu: 0.09, th: 0.028 });
    const TS = 3.76, S1 = 4.1, arR = archLine(c, 1, 0.004, (s, y) => y > 0.3), scoop = on(fillet([[2.59, 0.785], [2.79, 0.8], [2.79, 0.915], [2.59, 0.9]], 0.03, 4));
    panel(M.paint, [...on(dense([[DR0 + 0.006, Y1], [arR[0][0], Y1]])), ...on(arR), ...on(dense([[TS, 0.3], [TS, 0.966]])), ...on(dense([[TS, 0.966], [S1, 0.975]])).slice(1), ...tx([[0.655, rear(0.655)]]), ...tx(edge(rear(0.655) - 0.01, DR0 + 0.006, 28)), ...on(dense([[DR0 + 0.006, 0.92], [DR0 + 0.006, 0.6], [DR0 + 0.006, Y1]])).slice(0, -1)], Lf.surf, { ...so, holes: [scoop], th: 0.028 });
    band(M.black, scoop, Lf.surf, 0.008, 0, { ...so, lift: 0.002, th: 0.04 }); for (let i = 0; i < 3; i++) S.box(M.trim, flank(2.69, 0.8)[0] - 0.03, 0.82 + i * 0.03, zs(2.69), 0.012, 0.006, 0.19, { two: true });
    const lx = seq(15, (i) => mix(-0.65, 0.65, i / 14)); panel(M.paint, [...lx.map((x) => [x, 3.38]), ...lx.slice().reverse().map((x) => [x, rear(x)])], top, { two: false, out: UP, gu: 0.09, gv: 0.08, r: 0.004, th: 0.025 });
    for (const s of [2.4]) { const q = on(rect(s, 0.83, 0.13, 0.03, 0.01, 3)); panel(M.black, q, Lf.surf, { ...so, lift: 0.004, th: 0.01, r: 0.002 }); }
    // ------------------------------------------------------------------ the tail: a black panel with the lamps in it
    const ts = (s, y) => [H.tailS(s, y), y], tl = (x, y) => [H.tailX(x, y), y], nt = (o) => dense([...o, o[0]], 0.05).slice(0, -1).map(([x, y]) => tl(x, y)), to = { two: false, out: outT, gu: 0.05, gv: 0.04, r: 0.005 };
    const strip = fillet([[-0.76, 0.72], [0.76, 0.72], [0.75, 0.875], [-0.75, 0.875]], 0.012, 2);
    panel(M.paint, half2(up(ts, TS + 0.006, 0.606, 0.972)), H.tail, { ...to, holes: [nt(strip)], th: 0.03 }); panel(M.paint, half2(up(ts, TS + 0.006, 0.36, 0.6)), H.tail, { ...to, th: 0.03, r: 0.008, rs: 3 });
    panel(M.gloss, nt(strip), H.tail, { ...to, lift: -0.012, th: 0 , r: 0 });
    for (const sx of both) { const put = (m, x0, x1, y0, y1, lift = -0.004, r = 0.002) => panel(m, nt(fillet([[sx * x0, y0], [sx * x1, y0], [sx * x1, y1], [sx * x0, y1]], r * 3, 2)), H.tail, { ...to, lift, th: r ? 0.01 : 0, r, gu: 0.1 }); put(M.tail, 0.36, 0.6, 0.735, 0.86); put(M.amber, 0.606, 0.742, 0.8, 0.86); put(M.ruby, 0.606, 0.742, 0.735, 0.794); for (let i = 0; i < 5; i++) put(M.ruby, 0.362, 0.598, 0.75 + i * 0.024, 0.754 + i * 0.024, -0.001, 0); }
    { const tag = (text, x0, size) => write(P, M.silver, text, (k) => { const p = H.tail(H.tailX(x0 + k, 0.8), 0.8); return { p: [p[0], 0.8, p[2] - 0.009], right: [1, 0, 0] }; }, { size, gapX: 0.004 }); tag("Audi", 0.22, 0.055); tag("quattro", -0.2, 0.05); }
    panel(M.black, half2(up(ts, TS + 0.02, 0.322, 0.356)), H.tail, { ...to, lift: -0.015, th: 0.05 }); behind(S, M.black, H.tail, 0.33, 0.96, 0.95, zs(3.0), 0.08); lip(S, M.black, H.tail, 0.36, { yb: v.hDep, h: 0.02, u: H.tailS(TS + 0.03, 0.36), out: 0.012 });
    { const y = v.hDep + 0.075; for (const x of [0.46, 0.57]) { S.lathe(M.steel, [[0.03, zs(4.1)], [0.042, zs(4.1)], [0.043, zs(4.262)], [0.036, zs(4.265)], [0.034, zs(4.13)]], { axis: "z", n: 20, x, y: y + 0.01, two: false }); S.disc(M.black, x, y + 0.01, zs(4.16), 0.036, 0.01, { n: 16, two: false }); } S.ring(M.red, -0.5, 0.42, zs(4.255), 0.03, 0.006, { two: false, axis: "z", n: 16, k: 5 }); }
    // ------------------------------------------------------------------ the two-level wing between its side plates
    for (const sx of both) { S.extrude(M.paint, fillet([[zs(3.410), 0.985], [zs(4.030), 0.985], [zs(4.240), 1.24], [zs(4.270), 1.45], [zs(3.970), 1.43], [zs(3.690), 1.2]], 0.03, 4), 0.016, { plane: "zy", at: sx * 0.79 - 0.008, bevel: 0.004 }); for (const [m, d] of [[M.yellow, 0], [M.grey, 0.05], [M.red, 0.1]]) S.extrude(m, [[zs(3.830 + d * 1.1), 1.0], [zs(3.870 + d * 1.1), 1.0], [zs(4.090 + d * 1.1), 1.42], [zs(4.050 + d * 1.1), 1.42]], 0.0186, { plane: "zy", at: sx * 0.79 - 0.0093, bevel: 0 }); }
    const slab = (s0, y0, s1, y1, m = M.paint, half = 0.79) => { const n = 10, th = 0.014, f = (k, o) => seq(n + 1, (i) => { const t = i / n, bow = -0.03 * Math.sin(t * PI); return [k, mix(y0, y1, t) + bow + o * th * (1 - (2 * t - 1) ** 4), zs(mix(s0, s1, t))]; }); S.sheet(m, [-half, half].map((x) => f(x, 1)), { from: [0, 0, zs(s0)] }); S.sheet(m, [-half, half].map((x) => f(x, -1)), { from: [0, 3, zs(s0)] }); };
    slab(3.81, 1.12, 4.17, 1.2); slab(3.97, 1.34, 4.27, 1.45); S.bar(M.paint, [-0.79, 1.452, zs(4.270)], [0.79, 1.452, zs(4.270)], 0.012, 0.03, { bev: 0 }); slab(3.53, 1.02, 3.77, 1.045, M.black, 0.6);
    write(P, M.black, "AUDI SPORT", (k) => ({ p: [k, 1.17, zs(4.172)], right: [1, 0, 0] }), { size: 0.045, gapX: 0.02, depth: 0.003 });
    // ------------------------------------------------------------------ the works colours, climbing from the front wheel to the tail
    for (const [s0, s1] of [[1.48, DF0 - 0.005], [DF0 + 0.011, DR0 - 0.005], [DR0 + 0.011, TS - 0.005]]) for (const b of BANDS) for (const o of stripe(c, Lf, s0, s1, b.lo, b.hi, { clear: 0.09, least: 0.03 })) panel(b.m, o, Lf.surf, { ...so, lift: 0.0012, th: 0, r: 0 });
    // number plates on the doors, names on the wings and sills
    { const q = fillet([[1.68, 0.73], [2.1, 0.73], [2.1, 0.915], [1.68, 0.915]], 0.015, 3); panel(M.black, on(q.map(([s, y]) => [s, min(y, 0.92)])), Lf.surf, { ...so, lift: 0.0016, th: 0, r: 0 }); }
    const say = (m, text, s0, y, size, o = {}) => { for (const sx of both) write(P, m, text, (k) => { const s = s0 - sx * k, p = Lf.surf(s, V(s, y)), q = Lf.surf(s, V(s, y + 0.03)); return { p: [sx * (p[0] + 0.0025), y, p[2]], right: [0, 0, -sx], up: [sx * (q[0] - p[0]), 0.03, 0] }; }, { size, gapX: size * 0.12, depth: 0.002, ...o }); };
    say(M.day, "S1", 1.89, 0.818, 0.125); say(M.black, "quattro", 1.98, 0.305, 0.05); 
    // ------------------------------------------------------------------ mirrors, wipers, aerial, roof scoop, flaps, sills
    for (const sx of both) { const [x, y, z] = Lf.surf(1.74, Lf.Vx(1.74, 0.77, KN)); S.bar(M.black, [sx * (x - 0.01), y, z], [sx * (x + 0.06), y + 0.05, z], 0.06, 0.02, { bev: 0.004, up: [0, 0, 1] }); S.box(M.paint, sx * (x + 0.125), y + 0.075, z - 0.015, 0.17, 0.105, 0.09, { b: 0.03, seg: 4, ry: sx * 0.14 }); S.box(M.chrome, sx * (x + 0.122), y + 0.076, z + 0.0305, 0.145, 0.08, 0.004, { ry: sx * 0.14 }); }
    for (const [x, tx1] of [[-0.08, -0.6], [0.5, -0.02]]) { const o2 = (xx, y, o) => { const [u, t] = D.atx(xx, y), p = D.surf(u, t); return [p[0], p[1] + o * 0.7, p[2] - o * 0.7]; }; S.rod(M.black, o2(x, 0.95, 0.014), o2(tx1 + 0.12, 0.985, 0.022), 0.006, { n: 6 }); S.bar(M.black, o2(tx1, 0.98, 0.012), o2(tx1 + 0.22, 0.99, 0.012), 0.01, 0.014, { bev: 0 }); S.bar(M.black, o2(tx1 + 0.22, 0.99, 0.012), o2(tx1 + 0.44, 0.995, 0.012), 0.01, 0.014, { bev: 0 }); }
    S.box(M.paint, 0, 1.352, zs(2.2), 0.34, 0.034, 0.24, { b: 0.012, rx: 0.04 }); S.box(M.black, 0, 1.356, zs(2.079), 0.29, 0.02, 0.006); S.rod(M.black, [0.32, 1.32, zs(2.62)], [0.32, 1.68, zs(2.78)], 0.0035, { two: false });
    for (const sx of both) for (const [s, h, w] of [[1.39, 0.22, 0.25], [3.62, 0.24, 0.28]]) S.box(M.flapm, sx * 0.755, 0.075 + h / 2 + 0.02, zs(s), w, h, 0.012, { b: 0.003, rx: 0.06 });
    panel(M.black, dense([[1.4, 0.2], [2.8, 0.2], [2.8, 0.262], [1.4, 0.262]], 0.25), (s, y) => [H.side(s, 0.27) + 0.008, y, zs(s)], { gu: 0.25, gv: 0.04, th: 0.04, r: 0.008 });
    // ------------------------------------------------------------------ what is dark behind it, and the inside
    liner(c, Lf, 0.45, 4.12, (s) => (s < 1.5 ? Lf.Vx(s, 0.6, KN) : Lf.Vx(s, s < 3.36 ? foot(s) - 0.03 : 0.6, KN)), { deep: 0.034 });
    S.sheet(M.black, seq(8, (i) => seq(9, (j) => { const s = mix(0.2, 1.42, i / 7), x = mix(-0.62, 0.62, j / 8), p = top(x, s); return [x, p[1] - 0.06 - (s > 0.5 && s < 1.0 ? 0.09 : 0), p[2]]; })), { from: [0, 0, zs(0.8)] });
    S.sheet(M.trim, seq(5, (i) => seq(13, (j) => { const s = mix(1.36, 1.6, i / 4), x = mix(-0.72, 0.72, j / 12), p = top(x, s); return [x, p[1] - 0.016, p[2]]; })), { from: [0, 0, zs(1.5)] });
    S.sheet(M.cabin, seq(9, (i) => seq(9, (j) => { const p = D.surf(mix(1.0, 2.0, i / 8), mix(D.GT, D.END - 0.05, j / 8)); return [p[0] * 0.94, p[1] - 0.035, p[2]]; })), { two: true, inside: true, from: [0, 1.0, zs(2.4)] });
    const cg = (q) => Object.assign(q, { two: true });
    cockpit(c, { s0: 1.56, s1: 3.3, floor: 0.27, cushion: 0.54, wheel: [-0.36, 0.86, 2.06], face: 2.5, rake: 0.36, dashY: 0.935, dashHalf: 0.72, door: (s, y) => { const h = min(y, 0.93); return [H.side(s, h) - 0.06 - 0.07 * smooth(0.8, 0.93, h), h]; }, belts: M.red, cage: [cg([[0.66, 0.35, 2.86], [0.64, 0.95, 2.84], [0.55, 1.17, 2.78], [0.42, 1.235, 2.76], [0, 1.24, 2.76]]), cg([[0.5, 1.2, 2.77], [0.52, 0.96, 3.3]]), cg([[0.64, 0.7, 2.85], [0, 0.7, 2.85]]), cg([[0.52, 1.22, 2.74], [0.55, 1.22, 2.2], [0.62, 1.1, 1.95], [0.67, 0.96, 1.7]])] });
    under(c, { s0: 0.4, s1: 4.0, half: 0.8, y: 0.205 }); S.box(M.black, 0, 0.965, zs(3.38), 1.16, 0.02, 0.42);
    cabin(S, P, D, { paint: M.paint, seal: M.seal, glass: M.glass, black: M.gloss, screen: [[0, 0.95], [0.4, 0.955], [0.66, 0.965], [0.69, 0.99], [0.575, 1.225], [0.55, 1.24], [0, 1.25]], back: [[0, 1.01], [0.48, 1.01], [0.55, 1.025], [0.505, 1.185], [0.47, 1.21], [0, 1.22]], sides: [{ o: fillet([[1.8, 0.972], [2.46, 0.985], [2.46, 1.252], [2.2, 1.255], [2.1, 1.245]], 0.015, 3) }, { o: fillet([[2.53, 0.987], [2.98, 1.0], [3.02, 1.03], [2.84, 1.225], [2.77, 1.248], [2.53, 1.252]], 0.015, 3) }] });
  },
});
