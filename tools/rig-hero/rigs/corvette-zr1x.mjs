// node tools/rig-hero/rigs/corvette-zr1x.mjs : builds client/games/rig-hero/models/corvette-zr1x.glb.
// Chevrolet Corvette ZR1X (2026), drawn panel by panel (panels.mjs, coupe.mjs): the mid-engined Corvette with its cab well
// forward, a pointed nose, the bonnet that lets the air out through its middle, slim lamps swept up the wings, the
// boomerang intake behind each door, high haunches, the split back window with its spine, four angular tail lamps, four
// pipes in the middle and the tall wing. Overall sizes are the published ones; the shapes between are drawn by eye.
import { truck, curve, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
import { hull, loft, dome, cabin, write, fromArch, archLine, dense, footOf, liner, cockpit, lip, behind, under, airfoil, plane } from "../coupe.mjs";
const { abs, max, min } = Math;
const L = 4.702, a0 = 1.22, a1 = 1.98, b0 = 2.5, b1 = 3.55;

// carbon wheel: five spokes that split in two before the rim
const wheels = (M, tw) => ({
  tw, rimR: 0.745, tread: "road", rimMat: M.rim, dish: 0.12, lip: 0.018, calMat: M.caliper,
  face: ({ put, lathe, xf, inR }) => {
    const hub = inR * 0.25;
    for (let i = 0; i < 5; i++) for (const o of [-1, 1]) {
      const g = new T.BoxGeometry(1, 1, 1, 1, 7, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, w = mix(inR * 0.12, inR * 0.075, smooth(0, 0.45, t)), top = p.getZ(k) > 0, z = top ? 0.008 - 0.022 * (1 - t) ** 1.4 + 0.008 * t : -0.032 - 0.016 * (1 - t); p.setXYZ(k, p.getX(k) * w * (top ? 0.55 : 1) + o * inR * (0.045 + 0.24 * smooth(0.25, 1.05, t)), mix(hub * 0.7, inR + 0.003, t), z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / 5), xf, 0, 0);
    }
    lathe(M.rim, [[hub * 0.42, xf - 0.006], [hub * 0.95, xf - 0.008], [hub * 1.12, xf - 0.02], [hub * 1.12, xf - 0.05]], { n: 30 });
    lathe(M.gloss, [[0, xf + 0.004], [hub * 0.34, xf + 0.004], [hub * 0.42, xf - 0.004], [hub * 0.42, xf - 0.02]], { n: 24 });
    for (let i = 0; i < 5; i++) put(M.steel, new T.CylinderGeometry(0.008, 0.0095, 0.014, 6).rotateZ(-PI / 2).translate(xf - 0.002, hub * 0.7, 0).rotateX(((i + 0.5) * 2 * PI) / 5));
  },
});

await truck("corvette-zr1x", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0x54575c, 0.75, 0.3), carbon: mat("Carbon", 0x17181a, 0.2, 0.55, { clearcoat: 0.1, clearcoatRoughness: 0.4 }), caliper: mat("Caliper", 0x2a5fd0, 0.2, 0.4), seal: mat("Seal", 0x0c0d0e, 0, 0.6), silver: mat("Silver", 0xc3c7c8, 0.8, 0.28),
    gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.16, { clearcoat: 1, clearcoatRoughness: 0.06 }), belts: mat("Belts", 0x1f4fb8, 0, 0.7),
  }),
  body: {
    s0: 0.05, s1: 4.67,
    plan: curve([[0.05, 0.5], [0.2, 0.78], [0.5, 0.93], [0.98, 0.985], [1.7, 0.95], [2.6, 0.96], [3.3, 1.005], [4.0, 1.005], [4.45, 0.97], [4.67, 0.9]]),
    shoulder: curve([[0.05, 0.46], [0.3, 0.6], [0.7, 0.74], [0.98, 0.78], [a0, 0.8], [2.0, 0.84], [2.8, 0.9], [3.4, 0.97], [3.9, 0.98], [4.4, 0.94], [4.67, 0.88]]),
    top: () => 0.8, rocker: 0.17, waist: 0.55, tuck: 0.08, tumble: 0.05, rs: 0.08, crownP: 2.4,
  },
  arch: { W: 0.385, H: 0.385, n: 2.2, rear: { W: 0.4, H: 0.4 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.13 }),
  wheels: (M) => wheels(M, 0.275),
  draw(c) {
    const { S, M, v, zs, arches } = c, P = panels(S), { panel, band, letters } = P, UP = [0, 1, 0], FW = [0, 0, -1], both = [-1, 1]; thrifty(S);
    Object.assign(M.paint, { metalness: 0.3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
    const off = fromArch(arches, v.r), fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);
    // ------------------------------------------------------------------ the surfaces
    const wid = curve([[0, 0.965], [0.6, 0.98], [0.98, 0.99], [1.5, 0.965], [2.1, 0.945], [2.6, 0.965], [3.1, 1.0], [3.6, 1.0125], [4.2, 1.0], [4.7, 0.96]]);
    // the doors are drawn in below a line that climbs to the intake behind them
    const cut = (s, y) => smooth(1.45, 2.3, s) * smooth(3.1, 2.75, s) * smooth(0.27, 0.42, y) * smooth(0.6 + 0.12 * clamp((s - 1.5) / 1.2), 0.5 + 0.1 * clamp((s - 1.5) / 1.2), y);
    const width = (s, y) => wid(s) - 0.055 * clamp((0.5 - y) / 0.33) ** 2 - 0.02 * clamp((y - 0.52) / 0.3) ** 2 + 0.01 * (1 - smooth(0, 0.045, off(s, y))) - 0.045 * cut(s, y);
    const H = hull({ zs, width, front: { at: curve([[0.13, 0.05], [0.2, 0.016], [0.3, 0], [0.4, 0.006], [0.46, 0.04], [0.52, 0.12], [0.55, 0.19], [0.58, 0.28]]), D: 0.82, n: 2.05 }, back: { at: curve([[0.2, 4.59], [0.36, 4.645], [0.5, 4.67], [0.7, 4.68], [0.86, 4.695], [0.955, 4.702], [1.0, 4.68]]), D: 0.42, n: 3.1 } });
    const SEAM = 0.52;
    const yc = curve([[0.13, 0.523], [0.22, 0.57], [0.35, 0.63], [0.5, 0.69], [0.65, 0.738], [0.8, 0.772], [0.98, 0.796], [1.25, 0.808], [1.5, 0.828], [2.0, 0.862], [2.5, 0.905], [3.0, 0.965], [3.4, 1.0], [3.7, 1.006], [4.1, 0.992], [4.5, 0.975], [4.65, 0.968]]);
    const fc = curve([[0.13, 0.62], [0.3, 0.78], [0.55, 0.85], [1, 0.868], [1.5, 0.86], [2.5, 0.845], [3.4, 0.83], [4.2, 0.84], [4.65, 0.86]]);
    const yv = curve([[0.13, 0.522], [0.22, 0.558], [0.35, 0.598], [0.5, 0.638], [0.65, 0.672], [0.8, 0.703], [1.0, 0.742], [1.25, 0.795], [1.5, 0.83], [2.5, 0.905], [3.0, 0.945], [3.5, 0.968], [4.2, 0.97], [4.65, 0.962]]);
    const fv = curve([[0.13, 0.4], [0.35, 0.56], [0.6, 0.62], [1.2, 0.66], [2.5, 0.66], [4.6, 0.66]]);
    const ym = curve([[0.13, 0.5225], [0.22, 0.562], [0.35, 0.606], [0.5, 0.65], [0.65, 0.688], [0.8, 0.722], [1.0, 0.765], [1.2, 0.803], [1.5, 0.85], [3.0, 0.97], [3.6, 0.99], [4.2, 0.982], [4.65, 0.966]]);
    const Lf = loft({ zs, lens: [0.2, 0.17, 0.2, 0.14, 0.18, 0.62], points: (s) => {
      const x2 = H.side(s, SEAM), xc = x2 * fc(s), y = yc(s), k = smooth(0.55, 1.0, s) * 0.55;
      return [[H.side(s, 0.17), 0.17], [H.side(s, 0.36), 0.36], [x2, SEAM], [mix(xc, x2, 0.7), mix(SEAM, y, 0.76), k * 0.4], [xc, y, k], [x2 * fv(s), yv(s)], [0, ym(s)]];
    } });
    const V = (s, y) => Lf.V(s, y, 4), on = (list) => list.map(([s, y]) => [s, V(s, y)]), tx = (list) => list.map(([x, s]) => [s, Lf.Vx(s, x, 2)]), top = Lf.top(2);
    const D = dome({ zs, f: [1.12, 1.96], b: [3.8, 2.66], X: [0.8, 0.575], DF: [0.68, 0.32], DB: [1.1, 0.34], nF: 2.4, nB: 2.3, belt: curve([[1.1, 0.785], [1.5, 0.825], [2.2, 0.872], [2.8, 0.935], [3.3, 0.965], [3.8, 0.965]]), gut: curve([[1.96, 1.135], [2.22, 1.156], [2.45, 1.15], [2.66, 1.125]]), crown: 0.062, mid: 2.2, p: 2.1 });
    const foot = footOf(D, zs, 0.03);
    // ------------------------------------------------------------------ the bumper
    const Y0 = 0.19, ns = (s, y) => [H.noseS(s, y), y], nx = (x, y) => [H.noseX(x, y), y], up = (f, s, y0, y1, s1 = s) => seq(9, (i) => f(mix(s, s1, i / 8), mix(y0, y1, i / 8))), half2 = (r) => [...r, ...r.map(([u, y]) => [-u, y]).reverse()], nh = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => nx(x, y));
    const outN = (p) => [p[0], 0, p[2] - zs(1.6)], outT = (p) => [p[0], 0, p[2] - zs(2.8)], face = { two: false, out: outN, gu: 0.045, gv: 0.028 };
    const arF = archLine(c, 0, 0.004, (s, y) => s < arches[0].c && y > Y0 + 0.02 && y < SEAM - 0.01);
    const mouth = fillet([[-0.36, 0.225], [0.36, 0.225], [0.45, 0.37], [0.4, 0.4], [-0.4, 0.4], [-0.45, 0.37]], 0.02, 3), duct = fillet([[0.52, 0.22], [0.82, 0.25], [0.875, 0.4], [0.855, 0.455], [0.7, 0.42], [0.56, 0.39]], 0.025, 4);
    panel(M.paint, half2([[ns(0.588, Y0)[0], Y0], ...arF.map(([s, y]) => ns(s, y)), ns(0.625, SEAM - 0.003)]), H.nose, { ...face, holes: [mouth, duct, duct.map(([x, y]) => [-x, y])].map(nh), th: 0.05, r: 0.007, rs: 3 });
    behind(S, M.black, H.nose, 0.17, 0.5, 0.95, zs(1.2), 0.12);
    for (const [x0, x1, y0, y1] of [[-0.4, 0.4, 0.24, 0.39], [0.55, 0.85, 0.24, 0.43], [-0.85, -0.55, 0.24, 0.43]]) for (let i = 0; i < 6; i++) { const y = mix(y0, y1, (i + 0.5) / 6), q = seq(7, (k) => { const x = mix(x0, x1, k / 6), p = H.nose(H.noseX(x, y), y); return [x, y, p[2] + 0.055]; }); for (let k = 0; k < 6; k++) S.bar(M.carbon, q[k], q[k + 1], 0.03, 0.006, { bev: 0, up: UP }); }
    // the crossed flags' place on the nose, and the splitter with its two planes a side
    { const p = H.nose(0, 0.47); S.box(M.silver, 0, 0.472, p[2] - 0.001, 0.09, 0.032, 0.006, { b: 0.002, rx: 0.5 }); S.box(M.accent || M.gloss, 0, 0.473, p[2] - 0.004, 0.03, 0.022, 0.006, { rx: 0.5 }); }
    lip(S, M.carbon, H.nose, 0.195, { yb: v.hApp, h: 0.016, u: H.noseS(0.56, 0.195), out: 0.045 }); panel(M.carbon, half2(up(ns, 0.58, 0.148, 0.188)), H.nose, { ...face, lift: -0.012, th: 0.03, gu: 0.06 });
    for (const sx of both) for (const [y, s] of [[0.27, 0.33], [0.345, 0.38]]) { const p = H.at(s, y), q = H.at(s + 0.18, y); S.sheet(M.carbon, [0, 0.5, 1].map((t) => [[sx * (mix(p[0], q[0], t) - 0.01), y + 0.07 * t * t, mix(p[2], q[2], t)], [sx * (mix(p[0], q[0], t) + 0.045 * (0.3 + 0.7 * t)), y + 0.012 + 0.08 * t * t, mix(p[2], q[2], t)]]), { from: [0, y - 1, 0] }); S.sheet(M.carbon, [0, 0.5, 1].map((t) => [[sx * (mix(p[0], q[0], t) - 0.01), y - 0.004 + 0.07 * t * t, mix(p[2], q[2], t)], [sx * (mix(p[0], q[0], t) + 0.045 * (0.3 + 0.7 * t)), y + 0.006 + 0.08 * t * t, mix(p[2], q[2], t)]]), { from: [0, y + 1, 0] }); }
    // ------------------------------------------------------------------ bonnet: the air from the radiator comes out through the middle
    const be = dense([[0, 0.128], [0.18, 0.137], [0.34, 0.172], [0.42, 0.24], [0.47, 0.4], [0.53, 0.65], [0.6, 0.95], [0.655, 1.2]], 0.022), cowl = (x) => 1.17 + 0.12 * (abs(x) / 0.655) ** 2;
    const bon = [...be, ...seq(9, (i) => { const x = mix(0.655, 0, i / 8); return [x, cowl(x) - 0.012]; }).slice(1)], vent = fillet([[0.03, 0.58], [0.32, 0.55], [0.4, 0.62], [0.42, 0.86], [0.36, 0.9], [0.03, 0.86]], 0.025, 4), ventL = vent.map(([x, s]) => [-x, s]);
    panel(M.paint, [...bon, ...bon.slice(1, -1).reverse().map(([x, s]) => [-x, s])], top, { two: false, out: UP, gu: fine(-0.63, 0.63, 0.042), gv: [0.14, 0.15, 0.16, 0.175, 0.19, 0.21, 0.235, 0.265, 0.3, 0.34, 0.38, 0.42, ...fine(0.47, 1.3, 0.05)], r: 0.003, holes: [vent, ventL], th: 0.03 });
    band(M.carbon, vent, top, 0.01, 0, { two: true, out: UP, th: 0.05, lift: 0.002, r: 0.002, gu: 0.08, gv: 0.08 });
    S.sheet(M.black, seq(7, (i) => seq(5, (j) => { const s = mix(0.53, 0.92, i / 6), x = mix(0, 0.44, j / 4), p = top(x, s); return [x, p[1] - 0.02 - 0.14 * (1 - i / 6) ** 1.2, p[2]]; })), { two: true, from: [0, 0, zs(0.8)] });
    for (const sx of both) for (let i = 0; i < 3; i++) { const s = 0.655 + i * 0.07, p = top(0.22, s); S.box(M.carbon, sx * 0.215, p[1] - 0.02, p[2], 0.37, 0.007, 0.06, { rx: 0.45 }); }
    // ------------------------------------------------------------------ front wings with their slim lamps
    const DF0 = 1.46, DR0 = 2.58, arW = archLine(c, 0, 0.004, (s, y) => (s < arches[0].c ? y > SEAM + 0.006 : y > 0.62)), wo = { out: [1, 0.6, -0.2], gu: 0.035, gv: 0.035, r: 0.003 };
    const lamp = tx(dense(fillet([[0.485, 0.345], [0.585, 0.385], [0.72, 0.5], [0.815, 0.66], [0.868, 0.84], [0.838, 0.835], [0.755, 0.67], [0.64, 0.53], [0.52, 0.43]], 0.015, 3), 0.03));
    const slots = seq(4, (i) => { const s = 0.9 + i * 0.07, a = Lf.Vx(s, 0.84, 2), b = Lf.Vx(s + 0.02, 0.7, 2); return fillet([[s, a], [s + 0.036, a], [s + 0.066, b], [s + 0.03, b]], 0.006, 2); });
    panel(M.paint, [...on(dense([[0.185, SEAM + 0.003], [arW[0][0] - 0.004, SEAM + 0.003], ...arW, [1.41, 0.58], [1.425, 0.4], [1.395, 0.195], [DF0 - 0.02, 0.195], [DF0, 0.4], [DF0, 0.74]], 0.05)), ...tx([DF0, 1.4, 1.34].map((s) => [foot(s) - 0.012, s])), ...tx([...be.slice().reverse().filter(([x]) => x > 0.3).map(([x, s]) => [x + 0.005, s - 0.004])])], Lf.surf, { ...wo, holes: [lamp, ...slots], th: 0.025 });
    { const lo = { ...wo, th: 0, r: 0, gu: 0.03, gv: 0.02 }; panel(M.gloss, lamp, Lf.surf, { ...lo, lift: -0.02 }); panel(M.lens, lamp, Lf.surf, { ...lo, lift: 0.001 }); band(M.seal, lamp, Lf.surf, 0.003, 0.001, { ...wo, th: 0.02, lift: 0, r: 0.001 });
      const path = (list, w, m, d) => { const q = list.map(([x, s]) => { const p = Lf.surf(s, Lf.Vx(s, x, 2)); return [p[0], p[1] + d, p[2] - d * 0.4]; }); for (let i = 0; i < q.length - 1; i++) S.bar(m, q[i], q[i + 1], w, 0.006, { bev: 0, two: true }); };
      path([[0.53, 0.41], [0.65, 0.515], [0.765, 0.66], [0.848, 0.83]], 0.011, M.day, -0.006); for (const [x, s] of [[0.6, 0.425], [0.675, 0.485], [0.745, 0.57]]) { const p = Lf.surf(s, Lf.Vx(s, x, 2)); S.ball(M.bowl, p[0], p[1] - 0.012, p[2] + 0.004, 0.02, { two: true, n: 12 }); S.ball(M.day, p[0], p[1] - 0.004, p[2] - 0.004, 0.011, { two: true, n: 8 }); } }
    panel(M.carbon, on(fillet([[1.355, 0.19], [1.41, 0.19], [1.435, 0.4], [1.415, 0.6], [1.38, 0.57], [1.37, 0.4]], 0.01, 2)), Lf.surf, { ...wo, lift: -0.022, th: 0.05, r: 0.004 }); for (const y of [0.28, 0.37, 0.46]) { const p = H.at(1.395, y); S.box(M.black, p[0] - 0.012, y, p[2], 0.02, 0.006, 0.05, { two: true }); }
    S.sheet(M.trim, seq(6, (i) => seq(13, (j) => { const s = mix(1.1, 1.46, i / 5), x = mix(-0.77, 0.77, j / 12), p = top(x, s); return [x, p[1] - 0.016, p[2]]; })), { from: [0, 0, zs(1.3)] }); for (let i = 0; i < 24; i++) { const x = mix(-0.55, 0.55, i / 23), p = top(x, cowl(x)); S.box(M.black, x, p[1] - 0.012, p[2] - 0.004, 0.016, 0.004, 0.03); }
    // ------------------------------------------------------------------ doors, the boomerang intakes, the haunches
    const inn = (s) => (s < 3.3 ? foot(s) - 0.006 : 0.655), edge = (a, b, n) => seq(n + 1, (i) => { const s = mix(a, b, i / n); return [inn(s), s]; }), so = { out: [1, 0.5, 0], gu: 0.06, gv: 0.035, r: 0.004 };
    panel(M.paint, [...on(dense([[DF0 - 0.014, 0.195], [DR0 - 0.16, 0.195], [DR0 - 0.05, 0.36], [DR0, 0.56], [DR0, 0.8]])), ...tx(edge(DR0, DF0 + 0.006, 12)), ...on(dense([[DF0 + 0.006, 0.74], [DF0 + 0.006, 0.4]]))], Lf.surf, { ...so, th: 0.025 });
    const scoop = on(fillet([[2.6, 0.39], [2.76, 0.33], [2.97, 0.42], [3.03, 0.58], [2.98, 0.76], [2.8, 0.88], [2.68, 0.86], [2.665, 0.62]], 0.03, 4));
    const T0 = 0.86, S1 = 4.59, arR = archLine(c, 1, 0.004, (s, y) => (s < arches[1].c ? y > 0.21 : y > 0.6));
    panel(M.paint, [...on(dense([[DR0 - 0.152, 0.195], ...arR, [4.19, 0.63], [4.3, T0], [S1 + 0.012, T0]], 0.05)), ...tx([[0.655, S1 + 0.012]]), ...tx(edge(S1, DR0 + 0.006, 32)), ...on(dense([[DR0 + 0.006, 0.8], [DR0 + 0.006, 0.56], [DR0 - 0.043, 0.36]]))], Lf.surf, { out: (p) => [p[0], 0.5, max(0, p[2] - 1.2)], gu: 0.045, gv: 0.035, r: 0.003, holes: [scoop], th: 0.03 });
    band(M.carbon, scoop, Lf.surf, 0.016, 0.004, { ...so, lift: 0.003, th: 0.07 });
    panel(M.carbon, on(fillet([[2.585, 0.36], [2.68, 0.3], [2.77, 0.33], [2.725, 0.6], [2.76, 0.84], [2.7, 0.875], [2.63, 0.62]], 0.02, 3)), Lf.surf, { ...so, lift: 0.018, th: 0.02, r: 0.004 });
    for (let i = 0; i < 5; i++) { const y = 0.44 + i * 0.08, p = H.at(2.84, y); S.box(M.black, p[0] - 0.05, y, p[2], 0.02, 0.006, 0.3, { two: true }); }
    { const h = on(rect(2.5, 0.735, 0.13, 0.026, 0.012, 4)); panel(M.black, h, Lf.surf, { ...so, lift: 0.0008, th: 0.002, r: 0 }); }
    // ------------------------------------------------------------------ the deck beside and behind the back window
    const lx = seq(22, (i) => -0.65 + (i * 1.3) / 21), dv = fillet([[0.38, 3.95], [0.6, 3.72], [0.6, 4.2], [0.42, 4.24]], 0.02, 3), lidO = [...lx.map((x) => [x, 3.3]), ...lx.slice().reverse().map((x) => [x, S1 + 0.012])];
    panel(M.paint, lidO, top, { two: false, out: UP, gu: 0.065, gv: 0.055, r: 0.003, holes: [dv, dv.map(([x, s]) => [-x, s])], th: 0.025 }); panel(M.black, dv, top, { out: UP, lift: -0.022, th: 0, r: 0 });
    for (let i = 0; i < 7; i++) { const s = 3.85 + i * 0.058, x0 = max(0.385, 0.38 + (3.95 - s) * 0.957), p = top(0.5, s); if (x0 < 0.57) S.box(M.carbon, (x0 + 0.6) / 2, p[1] - 0.008, p[2], 0.6 - x0, 0.005, 0.036, { rx: 0.25, two: true }); }
    cabin(S, P, D, { paint: M.paint, seal: M.seal, glass: M.glass, black: M.gloss, screen: [[0, 0.81], [0.3, 0.815], [0.63, 0.84], [0.685, 0.865], [0.49, 1.105], [0.455, 1.12], [0, 1.13]], back: [[0, 0.99], [0.36, 0.99], [0.42, 1.0], [0.42, 1.085], [0.39, 1.105], [0, 1.112]], sides: [{ o: fillet([[1.5, 0.862], [2.0, 0.892], [2.62, 0.945], [2.74, 0.985], [2.63, 1.07], [2.5, 1.112], [2.35, 1.122], [2.18, 1.122], [2.04, 1.108]], 0.02, 3) }] });
    // the spine down the split back window
    { const q = seq(9, (i) => D.surf(3, mix(0.12, D.GT + 0.01, i / 8))); for (let i = 0; i < 8; i++) S.bar(M.carbon, [0, q[i][1] + 0.004, q[i][2]], [0, q[i + 1][1] + 0.004, q[i + 1][2]], 0.085, 0.012, { bev: 0.003 }); }
    // ------------------------------------------------------------------ the tail
    const ts = (s, y) => [H.tailS(s, y), y], tl = (x, y) => [H.tailX(x, y), y], to = { two: false, out: outT, gu: 0.05, gv: 0.03, r: 0.004 }, nt = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => tl(x, y)), arB = archLine(c, 1, 0.004, (s, y) => s > arches[1].c && y > 0.552 && y < 0.594).reverse();
    const lamps = [[[0.4, 0.735], [0.585, 0.75], [0.6, 0.835], [0.44, 0.828]], [[0.66, 0.757], [0.85, 0.772], [0.835, 0.845], [0.675, 0.838]]].map((o) => fillet(o, 0.018, 3)), LH = lamps.flatMap((o) => [o, o.map(([x, y]) => [-x, y])]);
    panel(M.paint, half2([ts(4.12, 0.545), ...arB.map(([s, y]) => ts(s, y)), ts(4.19, 0.625), ts(4.297, T0 - 0.004)]), H.tail, { ...to, holes: LH.map(nt), th: 0.04 });
    panel(M.paint, half2(up(ts, S1 + 0.01, T0 + 0.004, 0.958)), H.tail, { ...to, th: 0.04, r: 0.006 });
    for (const o of lamps) { const q = nt(o), x = { ...to, two: true, th: 0, r: 0 }; panel(M.gloss, q, H.tail, { ...x, lift: -0.022 }); panel(M.ruby, grow(q, -0.006), H.tail, { ...to, two: true, lift: -0.008, th: 0.012, r: 0.003, holes: [grow(q, -0.02)] }); panel(M.tail, grow(q, -0.0085), H.tail, { ...to, two: true, lift: -0.006, th: 0.004, r: 0.001, holes: [grow(q, -0.0165)] }); }
    const low = (u, y) => { const p = H.tail(u, y), k = smooth(0.545, 0.47, y); return [p[0] * (1 - 0.03 * k), y, p[2] - 0.05 * k]; }, pipes = nt(fillet([[-0.3, 0.37], [0.3, 0.37], [0.27, 0.475], [-0.27, 0.475]], 0.03, 3)), side2 = nt(fillet([[0.63, 0.42], [0.85, 0.42], [0.87, 0.5], [0.67, 0.5]], 0.02, 3));
    panel(M.carbon, half2(up(ts, 4.11, 0.27, 0.538, 4.1)), low, { ...to, th: 0.03, holes: [pipes, side2, side2.map(([u, y]) => [-u, y])] }); behind(S, M.black, H.tail, 0.28, 0.84, 1.0, zs(3.7), 0.1);
    lip(S, M.carbon, H.tail, 0.28, { yb: v.hDep, h: 0.02, u: H.tailS(4.2, 0.28), out: 0.06 }); for (let i = -4; i <= 4; i++) if (i) S.box(M.carbon, i * 0.18, v.hDep + 0.07, low(H.tailX(i * 0.18, 0.3), 0.3)[2] - 0.01, 0.009, 0.12, 0.16, { b: 0.002 });
    for (const x of [-0.2, -0.067, 0.067, 0.2]) { S.lathe(M.steel, [[0.043, zs(4.45)], [0.056, zs(4.45)], [0.058, zs(4.668)], [0.053, zs(4.676)], [0.048, zs(4.665)], [0.046, zs(4.5)]], { axis: "z", n: 26, x, y: 0.42 }); S.disc(M.black, x, 0.42, zs(4.53), 0.047, 0.01, { n: 20 }); }
    write(P, M.gloss, "CORVETTE", (k) => { const p = H.tail(k, 0.655); return { p: [p[0], p[1], p[2] + 0.001], right: [1, 0, 0] }; }, { size: 0.042, gapX: 0.034 });
    // ------------------------------------------------------------------ the wing
    { const sw = 4.32, yw = 1.245, sec = airfoil(0.27, 0.1, 0.06), bend = (x) => [0.06 * (x / 0.95) ** 2, 0]; plane(S, M.carbon, zs, 0.95, sw, yw, sec, 0.1, bend); plane(S, M.carbon, zs, 0.95, sw + 0.235, yw + 0.045, airfoil(0.1, 0.1, 0.06, 8), 0.5, bend);
      for (const sx of both) { S.extrude(M.carbon, fillet([[zs(4.27), 0.95], [zs(4.52), 0.95], [zs(4.5), 1.1, 0.08], [zs(4.55), 1.255], [zs(4.35), 1.235], [zs(4.33), 1.1, 0.08]], 0, 5), 0.018, { plane: "zy", at: sx * 0.52 - 0.009, bevel: 0.004 }); S.extrude(M.carbon, fillet([[zs(sw + 0.0), yw - 0.1], [zs(sw + 0.32), yw - 0.12], [zs(sw + 0.375), yw + 0.12], [zs(sw + 0.26), yw + 0.12], [zs(sw), yw + 0.03]], 0.03, 4), 0.01, { plane: "zy", at: sx * 0.955 - 0.005, bevel: 0.002 }); } }
    // ------------------------------------------------------------------ sills, mirrors, wipers, lettering
    panel(M.carbon, dense([[1.41, 0.12], [3.26, 0.12], [3.26, 0.19], [1.41, 0.19]], 0.2), (s, y) => [H.side(s, 0.195) + 0.035 - 0.3 * max(0, y - 0.15), y, zs(s)], { gu: 0.2, gv: 0.03, th: 0.03, r: 0.006 });
    for (const sx of both) { const [x, y, z] = Lf.surf(1.62, Lf.Vx(1.62, 0.83, 2)); S.bar(M.carbon, [sx * (x - 0.01), y - 0.012, z + 0.02], [sx * (x + 0.1), y + 0.085, z - 0.005], 0.06, 0.014, { bev: 0.005, up: [0, 0, 1] }); S.box(M.carbon, sx * (x + 0.17), y + 0.115, z - 0.02, 0.2, 0.1, 0.1, { b: 0.042, seg: 5, ry: sx * 0.16 }); S.box(M.chrome, sx * (x + 0.166), y + 0.116, z + 0.0285, 0.165, 0.072, 0.004, { ry: sx * 0.16 }); }
    for (const [x, tx1] of [[-0.05, -0.55], [0.5, 0.02]]) { const o2 = (xx, y, o) => { const [u, t] = D.atx(xx, y), p = D.surf(u, t); return [p[0], p[1] + o * 0.8, p[2] - o * 0.6]; }; S.rod(M.black, o2(x, 0.815, 0.012), o2(tx1 + 0.12, 0.85, 0.022), 0.006, { n: 6 }); const a = o2(tx1 - 0.02, 0.845, 0.012), m = o2(tx1 + 0.22, 0.865, 0.013), b = o2(tx1 + 0.45, 0.87, 0.012); S.bar(M.black, a, m, 0.01, 0.014, { bev: 0 }); S.bar(M.black, m, b, 0.01, 0.014, { bev: 0 }); }
    for (const sx of both) write(P, M.silver, "ZR1X", (k) => { const s = 1.66 - sx * k, y = 0.655, p = H.at(s, y), q = H.at(s, y + 0.04); return { p: [sx * (p[0] + 0.001), y, p[2]], right: [0, 0, -sx], up: [sx * (q[0] - p[0]), 0.04, 0] }; }, { size: 0.045, gapX: 0.008, depth: 0.003 });
    // ------------------------------------------------------------------ what is dark behind it, and the inside
    liner(c, Lf, 0.45, 4.55, (s) => (s < 1.35 ? Lf.Vx(s, 0.56, 2) : Lf.Vx(s, s < 3.3 ? foot(s) - 0.03 : 0.6, 2)));
    S.sheet(M.black, seq(8, (i) => seq(9, (j) => { const s = mix(0.28, 1.2, i / 7), x = mix(-0.5, 0.5, j / 8), p = top(x, s); return [x, p[1] - 0.045 - (s > 0.45 && s < 1.0 ? 0.13 : 0), p[2]]; })), { from: [0, 0, zs(0.8)] });
    S.sheet(M.cabin, seq(9, (i) => seq(9, (j) => { const p = D.surf(mix(1.0, 2.0, i / 8), mix(D.GT, D.END - 0.05, j / 8)); return [p[0] * 0.93, p[1] - 0.035, p[2]]; })), { two: true, inside: true, from: [0, 0.9, zs(2.3)] });
    cockpit(c, { s0: 1.4, s1: 2.75, floor: 0.2, cushion: 0.42, wheel: [-0.37, 0.745, 1.72], face: 2.17, rake: 0.42, dashY: 0.8, dashHalf: 0.76, door: (s, y) => { const h = min(y, 0.86); return [min(H.side(s, h), Lf.surf(s, V(s, min(h, yc(s) - 0.004)))[0]) - 0.055 - 0.09 * smooth(0.7, 0.88, h), h]; }, belts: M.belts, headY: 0.62 });
    // the engine under the back window: its cover, the plenum and the two banks' edges
    S.box(M.black, 0, 0.84, zs(3.3), 1.24, 0.03, 1.05); S.box(M.carbon, 0, 0.885, zs(3.25), 0.5, 0.08, 0.62, { b: 0.03, seg: 3 }); for (const sx of both) { S.box(M.caliper, sx * 0.17, 0.915, zs(3.25), 0.12, 0.05, 0.5, { b: 0.015, seg: 2 }); for (let i = 0; i < 5; i++) S.box(M.steel, sx * 0.17, 0.942, zs(3.06 + i * 0.095), 0.1, 0.004, 0.02); }
    S.box(M.cabin, 0, 0.88, zs(2.75), 1.1, 0.32, 0.03);
    under(c, { s0: 0.57, s1: 4.25, half: 0.88, y: 0.13 });
  },
});
