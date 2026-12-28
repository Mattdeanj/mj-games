// node tools/rig-hero/rigs/porsche-gt3-rs.mjs : builds client/games/rig-hero/models/porsche-gt3-rs.glb.
// Porsche 911 GT3 RS (992), drawn panel by panel (panels.mjs, coupe.mjs): wings that stand above a low bonnet, oval lamps let
// into them, the roof falling in one line to the tail over wide hips, and what the RS adds: two deep outlets in the bonnet,
// louvres over the front wheels, blades ahead of the rear ones, the swan-neck wing taller than the roof, the light bar and
// centre-lock wheels. Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, curve, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
import { hull, loft, dome, cabin, write, fromArch, archLine, dense, footOf, liner, cockpit, lip, behind, under, airfoil, plane } from "../coupe.mjs";
const { sin, cos, abs, max, min, hypot } = Math;
const L = 4.572, a0 = 1.46, a1 = 2.08, b0 = 2.92, b1 = 3.72;

// forged centre-lock wheel: ten thin spokes in five pairs, running right out to the rim
const wheels = (M, tw) => ({
  tw, rimR: 0.745, tread: "road", rimMat: M.rim, dish: 0.1, lip: 0.018, calMat: M.caliper,
  face: ({ put, lathe, xf, inR, h }) => {
    const hub = inR * 0.24;
    for (let i = 0; i < 5; i++) for (const o of [-1, 1]) {
      const g = new T.BoxGeometry(1, 1, 1, 1, 6, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, w = mix(inR * 0.11, inR * 0.07, smooth(0, 0.5, t)), top = p.getZ(k) > 0, z = top ? 0.004 - 0.03 * (1 - t) ** 1.5 + 0.012 * t : -0.03 - 0.02 * (1 - t); p.setXYZ(k, p.getX(k) * w * (top ? 0.6 : 1) + o * inR * mix(0.045, 0.17, t), mix(hub * 0.75, inR + 0.003, t), z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / 5), xf, 0, 0);
    }
    lathe(M.rim, [[hub * 0.45, xf - 0.012], [hub * 0.95, xf - 0.012], [hub * 1.15, xf - 0.022], [hub * 1.15, xf - 0.05]], { n: 30 });
    lathe(M.lock, [[0, xf + 0.012], [hub * 0.34, xf + 0.012], [hub * 0.42, xf + 0.006], [hub * 0.6, xf - 0.002], [hub * 0.62, xf - 0.014]], { n: 24 });
    for (let i = 0; i < 6; i++) put(M.rim, new T.BoxGeometry(0.012, hub * 0.24, hub * 0.16).translate(xf + 0.004, hub * 0.5, 0).rotateX((i * PI) / 3));
  },
});

await truck("porsche-gt3-rs", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0x3a3b3f, 0.8, 0.32), carbon: mat("Carbon", 0x17181a, 0.2, 0.55, { clearcoat: 0.1, clearcoatRoughness: 0.4 }), accent: mat("Accent", 0xc8102e, 0.1, 0.4), caliper: mat("Caliper", 0xf2c40e, 0.2, 0.4), lock: mat("Lock", 0xb3121f, 0.6, 0.35),
    seal: mat("Seal", 0x0c0d0e, 0, 0.6), gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.16, { clearcoat: 1, clearcoatRoughness: 0.06 }), plate: mat("Plate", 0xe9e9e2, 0, 0.5),
  }),
  body: {
    s0: 0.06, s1: 4.54,
    plan: curve([[0.06, 0.68], [0.2, 0.84], [0.5, 0.915], [1.04, 0.935], [1.7, 0.9], [2.6, 0.905], [3.3, 0.95], [3.9, 0.95], [4.35, 0.9], [4.54, 0.8]]),
    shoulder: curve([[0.06, 0.55], [0.3, 0.66], [0.7, 0.77], [1.04, 0.8], [a0, 0.84], [2.2, 0.875], [3.0, 0.915], [3.5, 0.93], [4.0, 0.9], [4.35, 0.84], [4.54, 0.76]]),
    top: () => 0.8, rocker: 0.17, waist: 0.55, tuck: 0.07, tumble: 0.05, rs: 0.1, crownP: 2.2,
  },
  arch: { W: 0.395, H: 0.39, n: 2.15, rear: { W: 0.41, H: 0.41 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.2 }),
  wheel: null,
  wheels: (M) => wheels(M, 0.275),
  draw(c) {
    const { S, M, v, zs, arches } = c, P = panels(S), { panel, band, gap, letters } = P, UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1], both = [-1, 1]; thrifty(S);
    Object.assign(M.paint, { metalness: 0.05, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 });
    const off = fromArch(arches, v.r);
    // ------------------------------------------------------------------ the surfaces
    const wid = curve([[0, 0.935], [0.6, 0.942], [1.04, 0.95], [1.5, 0.925], [2.0, 0.903], [2.5, 0.91], [3.0, 0.942], [3.5, 0.955], [4.0, 0.945], [4.57, 0.91]]);
    const width = (s, y) => wid(s) - 0.05 * clamp((0.5 - y) / 0.33) ** 2 - 0.018 * clamp((y - 0.5) / 0.25) ** 2 + 0.012 * (1 - smooth(0, 0.05, off(s, y)))
      - 0.022 * smooth(1.5, 1.75, s) * smooth(2.95, 2.6, s) * smooth(0.24, 0.42, y) * smooth(0.72, 0.5, y); // the hollow along the doors
    const H = hull({ zs, width, front: { at: curve([[0.13, 0.05], [0.22, 0.012], [0.32, 0], [0.42, 0.008], [0.5, 0.04], [0.56, 0.11], [0.6, 0.2], [0.63, 0.29]]), D: 0.74, n: 2.3 }, back: { at: curve([[0.2, 4.44], [0.34, 4.53], [0.5, 4.565], [0.68, 4.555], [0.78, 4.54], [0.83, 4.52], [0.88, 4.49]]), D: 0.6, n: 2.5 } });
    const SEAM = 0.6; // the bumper's upper edge, and where the loft's own shape begins
    const yc = curve([[0.22, 0.602], [0.3, 0.648], [0.4, 0.708], [0.5, 0.754], [0.65, 0.803], [0.8, 0.835], [1.04, 0.862], [1.3, 0.872], [1.6, 0.892], [2.2, 0.915], [2.8, 0.946], [3.2, 0.962], [3.5, 0.957], [3.9, 0.924], [4.2, 0.88], [4.4, 0.858], [4.5, 0.85]]);
    const fc = curve([[0.22, 0.6], [0.4, 0.75], [0.6, 0.785], [1.04, 0.79], [1.6, 0.81], [2.2, 0.81], [2.8, 0.8], [3.4, 0.79], [4.0, 0.76], [4.5, 0.7]]);
    const yv = curve([[0.22, 0.602], [0.3, 0.64], [0.4, 0.678], [0.5, 0.708], [0.8, 0.772], [1.04, 0.806], [1.3, 0.848], [1.6, 0.885], [2.8, 0.945], [3.4, 0.965], [3.7, 0.962], [3.9, 0.94], [4.2, 0.895], [4.4, 0.868], [4.5, 0.858]]);
    const fv = curve([[0.22, 0.35], [0.4, 0.56], [0.6, 0.6], [1.04, 0.63], [1.6, 0.66], [4.5, 0.5]]);
    const ym = curve([[0.22, 0.6015], [0.3, 0.638], [0.4, 0.679], [0.5, 0.712], [0.8, 0.782], [1.04, 0.822], [1.3, 0.866], [1.6, 0.9], [2.8, 0.96], [3.4, 1.0], [3.7, 0.99], [3.9, 0.96], [4.2, 0.903], [4.4, 0.874], [4.5, 0.864]]);
    const Lf = loft({ zs, lens: [0.2, 0.23, 0.15, 0.16, 0.14, 0.55], points: (s) => {
      const x2 = H.side(s, SEAM), xc = x2 * fc(s), y = yc(s);
      return [[H.side(s, 0.17), 0.17], [H.side(s, 0.38), 0.38], [x2, SEAM], [mix(xc, x2, 0.72), mix(SEAM, y, 0.68)], [xc, y], [x2 * fv(s), yv(s)], [0, ym(s)]];
    } });
    const V = (s, y) => Lf.V(s, y, 4), on = (list) => list.map(([s, y]) => [s, V(s, y)]), tx = (list) => list.map(([x, s]) => [s, Lf.Vx(s, x, 2)]);
    const top = Lf.top(2), side = H.at;
    const D = dome({ zs, f: [1.34, 2.05], b: [3.84, 3.02], X: [0.765, 0.565], DF: [0.62, 0.36], DB: [0.95, 0.4], nF: 2.5, nB: 2.2, belt: curve([[1.3, 0.85], [1.6, 0.885], [2.2, 0.908], [2.8, 0.938], [3.3, 0.952], [3.85, 0.94]]), gut: curve([[2.05, 1.228], [2.35, 1.246], [2.6, 1.232], [3.02, 1.165]]), crown: 0.062, mid: 2.34, p: 2.1 });
    const fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);
    // ------------------------------------------------------------------ the bumper: one skin round the nose to the wheels
    const Y0 = 0.2, ns = (s, y) => [H.noseS(s, y), y], nx = (x, y) => [H.noseX(x, y), y];
    const arF = archLine(c, 0, 0.004, (s, y) => s < arches[0].c && y > Y0 + 0.02 && y < SEAM - 0.01);
    const mouth = fillet([[-0.4, 0.235], [0.4, 0.235], [0.46, 0.4], [0.43, 0.425], [-0.43, 0.425], [-0.46, 0.4]], 0.02, 3), duct = fillet([[0.475, 0.24], [0.76, 0.26], [0.835, 0.345], [0.82, 0.415], [0.53, 0.432]], 0.025, 4), slot = fillet([[0.55, 0.462], [0.8, 0.446], [0.822, 0.47], [0.56, 0.49]], 0.008, 3);
    const nh = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => nx(x, y));
    const face = { two: false, out: FW, gu: 0.045, gv: 0.028 };
    const outN = (p) => [p[0], 0, p[2] - zs(1.6)], outT = (p) => [p[0], 0, p[2] - zs(2.8)];
    { // both halves in one, so that no seam runs down the middle
      const right = [[ns(0.64, Y0)[0], Y0], ...arF.map(([s, y]) => ns(s, y)), ns(0.68, SEAM - 0.003)], left = right.map(([u, y]) => [-u, y]).reverse();
      panel(M.paint, [...right, ...left], H.nose, { ...face, out: outN, holes: [mouth, duct, slot, duct.map(([x, y]) => [-x, y]), slot.map(([x, y]) => [-x, y])].map(nh), th: 0.05, r: 0.007, rs: 3 });
    }
    // ------------------------------------------------------------------ bonnet and front wings
    const BE = [[0, 0.214], [0.2, 0.22], [0.37, 0.252], [0.455, 0.31], [0.49, 0.45], [0.505, 0.62], [0.53, 0.9], [0.58, 1.2], [0.625, 1.42]]; // half its outline: [x, s]
    const bs = [0.23, 0.25, ...fine(0.27, 1.5, 0.035)], bx = fine(-0.63, 0.63, 0.045);
    const be = dense(BE, 0.05), cowl = (x) => 1.4 + 0.1 * (abs(x) / 0.625) ** 2;
    const bon = [...be, ...seq(9, (i) => { const x = mix(0.625, 0, i / 8); return [x, cowl(x) - 0.02]; }).slice(1)];
    // the two deep outlets, each with its blades, and the badge
    const vent = fillet([[0.075, 0.99], [0.13, 0.66], [0.36, 0.63], [0.435, 0.72], [0.435, 0.93], [0.37, 1.0]], 0.03, 4), ventL = vent.map(([x, s]) => [-x, s]);
    panel(M.paint, [...bon, ...bon.slice(1, -1).reverse().map(([x, s]) => [-x, s])], top, { two: false, out: UP, gu: bx, gv: bs, r: 0.003, holes: [vent, ventL], th: 0.03 });
    band(M.carbon, vent, top, 0.012, 0, { two: true, out: UP, th: 0.05, lift: 0.002, r: 0.002, gu: 0.08, gv: 0.08 });
    S.sheet(M.black, seq(7, (i) => seq(5, (j) => { const s = mix(0.61, 1.02, i / 6), x = mix(0.05, 0.46, j / 4), p = top(x, s); return [x, p[1] - 0.02 - 0.13 * (1 - i / 6) ** 1.2, p[2]]; })), { two: true, from: [0, 0, zs(0.8)] });
    for (const sx of both) { for (let i = 0; i < 2; i++) { const s = 0.79 + i * 0.09, p = top(0.27, s); S.box(M.carbon, sx * 0.265, p[1] - 0.026, p[2], 0.33, 0.006, 0.07, { rx: 0.42 }); } }
    S.box(M.accent, 0, top(0, 0.36)[1] + 0.001, zs(0.36), 0.045, 0.004, 0.058, { b: 0.002, rx: 0.4 });
    const foot = footOf(D, zs, 0.03), DF0 = 1.63, DR0 = 2.74;
    // the wing: round the lamp, over the wheel with its louvres, down behind it where the air comes out past a blade
    const arW = archLine(c, 0, 0.004, (s, y) => (s < arches[0].c ? y > SEAM + 0.006 : y > 0.66)), lamp = seq(36, (i) => { const a = (i / 36) * 2 * PI, s = 0.54 + 0.135 * cos(a), x = 0.688 + 0.018 * cos(a); return [s, Lf.Vx(s, x, 2) + 0.096 * sin(a)]; });
    const slot4 = seq(5, (i) => { const s = 0.93 + i * 0.062, a = Lf.Vx(s, 0.83, 2), b = Lf.Vx(s, 0.655, 2); return fillet([[s, a], [s + 0.036, a + 0.004], [s + 0.036, b], [s, b]], 0.008, 2); });
    const wo = { out: [1, 0.6, -0.2], gu: 0.035, gv: 0.035, r: 0.003 };
    panel(M.paint, [...on(dense([[0.27, SEAM + 0.003], [arW[0][0] - 0.004, SEAM + 0.003], ...arW, [1.5, 0.62], [1.515, 0.4], [1.49, 0.205], [DF0, 0.205], [DF0, 0.8]], 0.05)), ...tx([DF0, 1.6, 1.55, 1.5].map((s) => [foot(s) - 0.012, s])), ...tx([ ...be.slice().reverse().filter(([x]) => x > 0.36).map(([x, s]) => [x + 0.005, s - 0.004])])], Lf.surf, { ...wo, holes: [lamp, ...slot4], th: 0.025 });
    for (const q of slot4) panel(M.carbon, q.map(([s, w]) => [s + 0.018, w]), Lf.surf, { ...wo, lift: -0.012, th: 0.004, r: 0.001, gu: 9, gv: 0.06 });
    panel(M.carbon, on(fillet([[1.425, 0.2], [1.5, 0.2], [1.525, 0.42], [1.505, 0.64], [1.46, 0.6], [1.45, 0.4]], 0.01, 2)), Lf.surf, { ...wo, lift: -0.022, th: 0.05, r: 0.004 }); for (const y of [0.3, 0.4, 0.5]) { const p = side(1.485, y); S.box(M.black, p[0] - 0.012, y, p[2], 0.02, 0.006, 0.05, { two: true }); }
    // the lamp: a dark bowl, four lights in it, a clear cover that swells a little proud of the wing
    { const mid = [0.54, Lf.Vx(0.54, 0.688, 2)], sw = (d) => (s, w) => { const p = Lf.surf(s, w), q = max(0, 1 - ((s - mid[0]) / 0.135) ** 2 - ((w - mid[1]) / 0.096) ** 2); return [p[0] + 0.5 * d * q, p[1] + 0.75 * d * q, p[2] - 0.6 * d * q]; };
      const lo = { ...wo, th: 0, r: 0, gu: 0.022, gv: 0.018 }; panel(M.gloss, lamp, sw(-0.06), { ...lo, lift: -0.004 }); panel(M.lens, lamp, sw(0.012), { ...lo, lift: -0.001 }); band(M.seal, lamp, Lf.surf, 0.004, 0.001, { ...wo, th: 0.01, lift: 0, r: 0.001 });
      for (const [ds, dw] of [[-0.055, 0.03], [-0.055, -0.03], [0.045, 0.036], [0.045, -0.032]]) { const p = sw(-0.05)(mid[0] + ds, mid[1] + dw); S.ball(M.bowl, p[0], p[1], p[2], 0.027, { sz: 0.7, two: true, n: 14 }); S.ball(M.day, p[0] + 0.004, p[1] + 0.012, p[2] - 0.014, 0.0135, { two: true, n: 10 }); } }
    // ------------------------------------------------------------------ door, sill, the hips behind it
    const inn = (s) => (s < 3.5 ? min(foot(s) - 0.006, 0.76) : 0.518);
    const edge = (a, b, n) => seq(n + 1, (i) => { const s = mix(a, b, i / n); return [inn(s), s]; }), so = { out: [1, 0.5, 0], gu: 0.06, gv: 0.04, r: 0.004 };
    panel(M.paint, fillet([...on(dense([[DF0 + 0.006, 0.205], [DR0 - 0.1, 0.205]])), ...on(dense([[DR0 - 0.02, 0.3], [DR0, 0.5], [DR0, 0.8]])), ...tx(edge(DR0, DF0 + 0.006, 12))], 0), Lf.surf, { ...so, th: 0.025 });
    { const h = on(rect(2.56, 0.755, 0.18, 0.034, 0.015, 4)); panel(M.black, grow(h, 0.003), Lf.surf, { ...so, lift: 0.0006, th: 0.002, r: 0 }); panel(M.paint, h, Lf.surf, { ...so, lift: 0.003, th: 0.004, r: 0.002 }); }
    const T0 = 0.766, arR = archLine(c, 1, 0.004, (s, y) => (s < arches[1].c ? y > 0.212 : y > T0 + 0.004)), S1 = 4.44;
    const scoop = on(fillet([[2.86, 0.33], [2.98, 0.4], [2.985, 0.66], [2.93, 0.74], [2.86, 0.7]], 0.02, 3));
    panel(M.paint, [...on(dense([[DR0 - 0.093, 0.205], ...arR, [arR.at(-1)[0] + 0.01, T0], [4.15, T0], [4.165, 0.818], [S1 + 0.012, 0.818]], 0.05)), ...tx([[0.52, S1 + 0.012]]), ...tx(edge(S1, DR0 + 0.006, 32)), ...on(dense([[DR0 + 0.006, 0.8], [DR0 + 0.006, 0.5], [DR0 - 0.014, 0.3]]).slice(0))], Lf.surf, { out: (p) => [p[0], 0.5, max(0, p[2] - 1.2)], gu: 0.045, gv: 0.035, r: 0.003, holes: [scoop], th: 0.025 });
    band(M.carbon, scoop, Lf.surf, 0.014, 0.004, { ...so, lift: 0.004, th: 0.05 }); panel(M.carbon, on(fillet([[2.79, 0.27], [2.885, 0.33], [2.9, 0.72], [2.83, 0.76]], 0.012, 3)), Lf.surf, { ...so, lift: 0.03, th: 0.012, r: 0.003 });
    // ------------------------------------------------------------------ the engine lid, its grille, the tail
    const lid = [...fine(-0.51, 0.51, 0.06).map((x) => [x, 3.66]), ...fine(0.51, -0.51, -0.06).map((x) => [x, S1 + 0.012])]; const lx = seq(18, (i) => -0.512 + (i * 1.024) / 17);
    const lidO = [...lx.map((x) => [x, 3.66]), ...lx.slice().reverse().map((x) => [x, S1 + 0.012])], gr = fillet([[-0.43, 3.93], [0.43, 3.93], [0.4, 4.17], [-0.4, 4.17]], 0.02, 3);
    panel(M.paint, lidO, top, { two: false, out: UP, gu: 0.06, gv: 0.05, r: 0.003, holes: [gr], th: 0.025 });
    for (let i = 0; i < 8; i++) { const s = 3.95 + i * 0.029, y = top(0, s)[1]; S.box(M.carbon, 0, y - 0.007, zs(s), 0.85, 0.005, 0.022, { rx: 0.1 }); } for (const x of [-0.2, 0, 0.2]) S.box(M.carbon, x, top(0, 4.05)[1] - 0.007, zs(4.05), 0.01, 0.01, 0.24, { rx: 0.17 }); panel(M.black, gr, top, { two: false, out: UP, lift: -0.02, th: 0, r: 0 });
    const ts = (s, y) => [H.tailS(s, y), y], tl = (x, y) => [H.tailX(x, y), y], up = (f, s, y0, y1, s1 = s) => seq(9, (i) => f(mix(s, s1, i / 8), mix(y0, y1, i / 8))), half2 = (r) => [...r, ...r.map(([u, y]) => [-u, y]).reverse()], to = { two: false, out: outT, gu: 0.06, gv: 0.03, r: 0.004 };
    const arB = archLine(c, 1, 0.004, (s, y) => s > arches[1].c && y > 0.3 && y < T0 - 0.01).reverse();
    const side2 = fillet([[0.66, 0.53], [0.83, 0.52], [0.85, 0.62], [0.72, 0.62]], 0.02, 3), nt = (o) => dense([...o, o[0]], 0.04).slice(0, -1).map(([x, y]) => tl(x, y));
    panel(M.paint, half2([ts(4.09, 0.475), ...arB.filter(([, y]) => y > 0.49).map(([s, y]) => ts(s, y)), ts(arB.at(-1)[0] + 0.006, T0 - 0.004)]), H.tail, { ...to, holes: [side2, side2.map(([x, y]) => [-x, y])].map(nt), th: 0.05, rs: 2 });
    panel(M.gloss, half2(up(ts, 4.16, T0, 0.818)), H.tail, { ...to, lift: -0.006, th: 0.02, gu: 0.05 }); panel(M.tail, half2(up(ts, 4.2, 0.786, 0.802)), H.tail, { ...to, lift: 0.0, th: 0.006, r: 0.002, gu: 0.05 });
    panel(M.paint, half2(up(ts, 4.2, 0.82, 0.846)), H.tail, { ...to, lift: 0.004, th: 0.05, r: 0.006, gu: 0.05 }); 
    write(P, M.gloss, "PORSCHE", (k) => { const p = H.tail(k, 0.715); return { p: [p[0], p[1], p[2] + 0.001], right: [1, 0, 0] }; }, { size: 0.05, gapX: 0.03 });
    // lower tail: diffuser with its fins, the two pipes, vents behind the wheels
    lip(S, M.carbon, H.tail, 0.3, { yb: v.hDep, h: 0.02, u: H.tailS(4.12, 0.3), out: 0.035 }); behind(S, M.black, H.tail, 0.3, 0.8, 1.1, zs(3.7), 0.08);
    const low = (u, y) => { const p = H.tail(u, y), k = smooth(0.47, 0.4, y); return [p[0] * (1 - 0.03 * k), y, p[2] - 0.06 * k]; }, pipes = nt(fillet([[-0.17, 0.37], [0.17, 0.37], [0.15, 0.462], [-0.15, 0.462]], 0.03, 3));
    panel(M.carbon, half2(up(ts, 4.1, 0.29, 0.468, 4.07)), low, { ...to, th: 0.03, holes: [pipes] }); for (let i = -4; i <= 4; i++) if (i) S.box(M.carbon, i * 0.165, v.hDep + 0.075, low(H.tailX(i * 0.165, 0.33), 0.33)[2] - 0.03, 0.009, 0.13, 0.14, { b: 0.002 });
    for (const sx of both) { S.lathe(M.steel, [[0.04, zs(4.4)], [0.053, zs(4.4)], [0.055, zs(4.572)], [0.05, zs(4.58)], [0.045, zs(4.57)], [0.043, zs(4.44)]], { axis: "z", n: 28, x: sx * 0.068, y: 0.416 }); S.disc(M.black, sx * 0.068, 0.416, zs(4.47), 0.044, 0.01, { n: 20 }); for (let i = 0; i < 3; i++) { const y = 0.545 + i * 0.026, a = H.tail(H.tailX(0.67, y), y), b = H.tail(H.tailX(0.85, y), y); S.bar(M.carbon, [sx * a[0], y, a[2] - 0.03], [sx * b[0], y, b[2] - 0.03], 0.04, 0.006, { bev: 0, up: UP }); } }
    // ------------------------------------------------------------------ the wing on its swan necks
    { const sw = L - 0.475, yw = 1.335, sec = airfoil(0.31, 0.11, 0.06), sec2 = airfoil(0.15, 0.1, 0.07, 8);
      plane(S, M.carbon, zs, 0.915, sw, yw, sec, 0.07, (x) => [0.05 * (x / 0.915) ** 2, -0.035 * smooth(0.45, 0.9, abs(x))]); plane(S, M.carbon, zs, 0.915, sw + 0.295, yw + 0.045, sec2, 0.42, (x) => [0.05 * (x / 0.915) ** 2, -0.035 * smooth(0.45, 0.9, abs(x))]);
      const plate = fillet([[zs(sw - 0.05), yw - 0.13], [zs(sw + 0.38), yw - 0.15], [zs(sw + 0.47), yw + 0.09], [zs(sw + 0.36), yw + 0.1], [zs(sw - 0.03), yw + 0.03]], 0.03, 4);
      const nk = fillet([[zs(3.99), 0.9], [zs(4.17), 0.9], [zs(4.09), 1.15, 0.1], [zs(4.125), 1.385, 0.05], [zs(4.2), 1.405, 0.02], [zs(4.2), 1.335], [zs(4.31), 1.34], [zs(4.3), 1.435, 0.05], [zs(4.09), 1.46, 0.07], [zs(4.0), 1.2, 0.12]], 0, 5);
      for (const sx of both) { S.extrude(M.carbon, nk, 0.014, { plane: "zy", at: sx * 0.44 - 0.007, bevel: 0.003 }); S.extrude(M.carbon, plate, 0.01, { plane: "zy", at: sx * 0.92 - 0.005, bevel: 0.002 }); S.box(M.steel, sx * 0.44, yw + 0.045, zs(sw + 0.31), 0.02, 0.03, 0.09, { b: 0.006, rx: -0.3 }); } }
    // ------------------------------------------------------------------ splitter, sills, mirrors, roof fins, wipers, lettering
    lip(S, M.carbon, H.nose, 0.205, { yb: v.hApp, h: 0.016, u: H.noseS(0.6, 0.205), out: 0.035 }); panel(M.carbon, half2(up(ns, 0.62, 0.158, 0.198)), H.nose, { ...face, out: outN, lift: -0.012, th: 0.03, gu: 0.06 });
    for (const sx of both) { S.box(M.carbon, sx * 0.905, 0.205, zs(0.47), 0.008, 0.1, 0.2, { b: 0.003, ry: -sx * 0.18 }); }
    for (const [x0, x1, y0, y1] of [[-0.42, 0.42, 0.25, 0.41], [0.52, 0.8, 0.27, 0.42], [-0.8, -0.52, 0.27, 0.42]]) { const n = 5; for (let i = 0; i < n; i++) { const y = mix(y0, y1, (i + 0.5) / n), q = seq(7, (k) => { const x = mix(x0, x1, k / 6), p = H.nose(H.noseX(x, y), y); return [x, y, p[2] + 0.05]; }); for (let k = 0; k < 6; k++) S.bar(M.carbon, q[k], q[k + 1], 0.03, 0.006, { bev: 0, up: UP }); } }
    behind(S, M.black, H.nose, 0.18, 0.58, 0.98, zs(1.2), 0.11);
    panel(M.carbon, dense([[1.47, 0.125], [3.08, 0.125], [3.08, 0.2], [1.47, 0.2]], 0.2), (s, y) => [H.side(s, 0.205) + 0.03 - 0.25 * max(0, y - 0.15), y, zs(s)], { gu: 0.2, gv: 0.03, th: 0.03, r: 0.006 }); 
    for (const sx of both) { const [x, y, z] = Lf.surf(1.86, Lf.Vx(1.86, 0.775, 2)); S.bar(M.carbon, [sx * (x - 0.01), y - 0.012, z + 0.02], [sx * (x + 0.115), y + 0.075, z - 0.01], 0.07, 0.014, { bev: 0.005, up: [0, 0, 1] }); S.box(M.paint, sx * (x + 0.19), y + 0.105, z - 0.02, 0.2, 0.115, 0.1, { b: 0.046, seg: 5, ry: sx * 0.16 }); S.box(M.black, sx * (x + 0.188), y + 0.062, z - 0.012, 0.17, 0.034, 0.085, { b: 0.015, ry: sx * 0.16 }); S.box(M.chrome, sx * (x + 0.186), y + 0.106, z + 0.0285, 0.165, 0.085, 0.004, { ry: sx * 0.16 }); { const [u, w] = [1.5, D.GT + 0.24], f = D.surf(u, w), g = D.surf(u + 0.35, w); S.bar(M.carbon, [sx * f[0], f[1] + 0.008, f[2] - 0.12], [sx * f[0], g[1] + 0.008, f[2] + 0.2], 0.007, 0.012, { bev: 0.002 }); } }
    for (const [x, tx1] of [[-0.05, -0.55], [0.5, 0.02]]) { const on2 = (xx, y, o) => { const [u, t] = D.atx(xx, y), p = D.surf(u, t); return [p[0], p[1] + o * 0.8, p[2] - o * 0.6]; }; S.rod(M.black, on2(x, 0.9, 0.012), on2(tx1 + 0.12, 0.935, 0.022), 0.006, { n: 6 }); const a = on2(tx1 - 0.02, 0.928, 0.012), m = on2(tx1 + 0.22, 0.952, 0.013), b = on2(tx1 + 0.45, 0.958, 0.012); S.bar(M.black, a, m, 0.01, 0.014, { bev: 0 }); S.bar(M.black, m, b, 0.01, 0.014, { bev: 0 }); }
    for (const sx of both) write(P, M.accent, "GT3 RS", (k) => { const s = 2.18 - sx * k, p = H.at(s, 0.3), q = H.at(s, 0.34); return { p: [sx * (p[0] + 0.0015), 0.3, p[2]], right: [0, 0, -sx], up: [sx * (q[0] - p[0]), 0.04, 0] }; }, { size: 0.13, gapX: 0.012, depth: 0.0025 });
    // ------------------------------------------------------------------ what is dark behind it, and the inside
    liner(c, Lf, 0.5, 4.4, (s) => (s < 1.5 ? Lf.Vx(s, 0.5, 2) : Lf.Vx(s, s < 3.5 ? foot(s) - 0.03 : 0.5, 2)));
    S.sheet(M.black, seq(8, (i) => seq(9, (j) => { const s = mix(0.36, 1.42, i / 7), x = mix(-0.55, 0.55, j / 8), p = top(x, s); return [x, p[1] - 0.045 - (abs(x) < 0.5 && s > 0.55 && s < 1.08 ? 0.12 : 0), p[2]]; })), { from: [0, 0, zs(0.8)] });
    S.sheet(M.cabin, seq(9, (i) => seq(9, (j) => { const p = D.surf(mix(1.0, 2.0, i / 8), mix(D.GT, D.END - 0.05, j / 8)); return [p[0] * 0.93, p[1] - 0.04, p[2]]; })), { two: true, inside: true, from: [0, 1.0, zs(2.4)] });
    cockpit(c, { s0: 1.4, s1: 3.3, floor: 0.2, cushion: 0.46, wheel: [-0.36, 0.79, 1.96], face: 2.41, rake: 0.38, dashY: 0.89, dashHalf: 0.72, door: (s, y) => { const h = min(y, 0.9); return [min(H.side(s, h), Lf.surf(s, V(s, min(h, yc(s) - 0.004)))[0]) - 0.055 - 0.09 * smooth(0.75, 0.93, h), h]; }, belts: M.accent, cage: [Object.assign([[0.66, 0.3, 2.86], [0.6, 0.86, 2.84], [0.5, 1.06, 2.8], [0.36, 1.11, 2.79], [0, 1.13, 2.79]], { two: true }), Object.assign([[0.46, 1.07, 2.8], [0.46, 0.9, 3.3]], { two: true }), Object.assign([[0.62, 0.6, 2.85], [0, 0.6, 2.85]], { two: true })] });
    under(c, { s0: 0.62, s1: 4.1, half: 0.84, y: 0.135 }); S.box(M.black, 0, 0.9, zs(3.52), 1.2, 0.03, 0.6);
    S.sheet(M.trim, seq(6, (i) => seq(13, (j) => { const s = mix(1.33, 1.63, i / 5), x = mix(-0.74, 0.74, j / 12), p = top(x, s); return [x, p[1] - 0.016, p[2]]; })), { from: [0, 0, zs(1.5)] }); for (let i = 0; i < 22; i++) { const x = mix(-0.5, 0.5, i / 21), p = top(x, 1.4 + 0.1 * (x / 0.625) ** 2); S.box(M.black, x, p[1] - 0.012, p[2] - 0.012, 0.016, 0.004, 0.03); }
    cabin(S, P, D, { paint: M.paint, seal: M.seal, glass: M.glass, black: M.gloss, screen: [[0, 0.895], [0.3, 0.9], [0.62, 0.925], [0.655, 0.95], [0.475, 1.195], [0.44, 1.21], [0, 1.222]], back: [[0, 1.0], [0.36, 1.0], [0.43, 1.015], [0.42, 1.115], [0.38, 1.142], [0, 1.15]], sides: [{ o: fillet([[1.68, 0.935], [2.6, 0.965], [2.62, 1.196], [2.5, 1.21], [2.36, 1.215], [2.24, 1.21], [2.13, 1.198]], 0.02, 3) }, { o: fillet([[2.68, 0.968], [2.98, 0.985], [3.06, 1.03], [2.92, 1.12], [2.69, 1.18]], 0.02, 3) }] });
  },
});
