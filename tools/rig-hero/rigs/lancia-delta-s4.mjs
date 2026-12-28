// node tools/rig-hero/rigs/lancia-delta-s4.mjs : builds client/games/rig-hero/models/lancia-delta-s4.glb.
// Lancia Delta S4, Group B, drawn panel by panel (panels.mjs, coupe.mjs): a short, wide hatchback shape over a mid engine. The
// split grille with four round lamps, the bonnet's big outlet, the roof scoop, the ears that feed the engine behind the side
// glass, the tail that lifts off in one piece, its spoilers and mesh, and the navy, blue and red stripes. Overall sizes are the
// published ones; the shapes between them are drawn by eye.
import { truck, curve, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
import { hull, loft, dome, cabin, write, archLine, dense, footOf, liner, cockpit, lip, behind, under, boxed, stripe } from "../coupe.mjs";
const { abs, max, min } = Math;
const L = 3.99, a0 = 1.2, a1 = 1.72, b0 = 2.7, b1 = 3.3;

// white mesh wheel: twelve pairs of thin spokes crossing on their way out to the rim
const wheels = (M, tw) => ({
  tw, rimR: 0.66, tread: "road", rimMat: M.rim, dish: 0.16, lip: 0.02, calMat: M.black,
  face: ({ put, lathe, xf, inR }) => {
    const hub = inR * 0.36, n = 12;
    for (let i = 0; i < n; i++) for (const o of [-1, 1]) {
      const g = new T.BoxGeometry(1, 1, 1, 1, 4, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, top = p.getZ(k) > 0, z = top ? 0.004 * o + 0.01 * Math.sin(t * PI) : -0.03, q = mix(hub * 0.85, inR + 0.003, t), a = o * (mix(-0.2, 0.26, t)) + p.getX(k) * (inR * 0.075 * (top ? 0.75 : 1)) / q; p.setXYZ(k, q * Math.sin(a), q * Math.cos(a), z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / n), xf, 0, 0);
    }
    lathe(M.rim, [[hub * 0.42, xf + 0.004], [hub * 0.9, xf + 0.006], [hub, xf - 0.004], [hub, xf - 0.045]], { n: 30 });
    lathe(M.black, [[0, xf + 0.012], [hub * 0.3, xf + 0.012], [hub * 0.4, xf + 0.004], [hub * 0.42, xf - 0.01]], { n: 20 });
    for (let i = 0; i < 5; i++) put(M.steel, new T.CylinderGeometry(0.009, 0.011, 0.02, 6).rotateZ(-PI / 2).translate(xf + 0.012, hub * 0.68, 0).rotateX((i * 2 * PI) / 5));
  },
});

await truck("lancia-delta-s4", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0xf0f0ea, 0.15, 0.4), navy: mat("Navy", 0x14245c, 0.05, 0.4), sky: mat("Sky", 0x4aa3df, 0.05, 0.4), red: mat("Red", 0xc81a1a, 0.05, 0.4), flapm: mat("Flap", 0xa81818, 0, 0.8), seal: mat("Seal", 0x0c0d0e, 0, 0.6), silver: mat("Silver", 0xb9bdbe, 0.8, 0.3),
    gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.2, { clearcoat: 1, clearcoatRoughness: 0.08 }), lamp: mat("Lamp", 0xfff2b0, 0.1, 0.2, { emissive: 0xffe9a0, emissiveIntensity: 1.6 }),
  }),
  body: {
    s0: 0.08, s1: 3.96,
    plan: curve([[0.08, 0.78], [0.25, 0.85], [0.8, 0.87], [3.4, 0.87], [3.96, 0.82]]), shoulder: curve([[0.08, 0.76], [0.4, 0.81], [0.8, 0.86], [a0, 0.9], [2.2, 0.94], [b1, 0.975], [3.96, 0.985]]),
    top: () => 0.88, rocker: 0.24, waist: 0.6, tuck: 0.04, tumble: 0.03, rs: 0.035, crownP: 3,
  },
  arch: { W: 0.375, H: 0.375, n: 2.6 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.285 }),
  wheels: (M) => wheels(M, 0.25),
  draw(c) {
    const { S, M, v, zs, arches } = c, P = panels(S), { panel, band, letters } = P, UP = [0, 1, 0], both = [-1, 1]; thrifty(S);
    Object.assign(M.paint, { metalness: 0.05, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.07 });
    const fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);
    // ------------------------------------------------------------------ the surfaces
    const wid = curve([[0, 0.855], [0.8, 0.872], [2.4, 0.874], [3.3, 0.87], [3.99, 0.835]]), ysh = curve([[0.06, 0.765], [0.3, 0.798], [0.8, 0.862], [1.2, 0.9], [2.2, 0.942], [3.3, 0.975], [3.95, 0.988]]);
    // a pressed line runs along the side a hand below the shoulder
    const width = (s, y) => wid(s) - 0.05 * clamp((0.56 - y) / 0.33) ** 2 - 0.03 * clamp((y - 0.68) / 0.28) ** 1.5 - 0.005 * smooth(0.66, 0.645, y) * smooth(0.4, 0.55, y);
    const H = hull({ zs, width, front: { at: curve([[0.24, 0.02], [0.34, 0.0], [0.46, 0.006], [0.54, 0.03], [0.565, 0.055], [0.74, 0.075], [0.79, 0.09]]), D: 0.19, n: 2.7 }, back: { at: curve([[0.26, 3.9], [0.36, 3.96], [0.5, 3.975], [0.8, 3.965], [0.99, 3.945]]), D: 0.2, n: 3 } });
    const cr = (s) => 0.08 + 0.92 * smooth(0.08, 0.5, s) * smooth(3.95, 3.6, s);
    const Lf = loft({ zs, lens: [0.18, 0.18, 0.18, 0.13, 0.06, 0.3, 0.5], points: (s) => {
      const q = (y) => [H.side(s, y), y], h = ysh(s), x = H.side(s, h);
      return [q(0.23), q(0.4), q(0.56), q(0.67), [x, h], [x - 0.045, h + 0.028 * cr(s)], [x * 0.62, h + 0.042 * cr(s)], [0, h + 0.05 * cr(s)]];
    } });
    const flank = (s, y) => [H.side(s, y), y, zs(s)], KN = 5;
    const V = (s, y) => Lf.V(s, y, 4), on = (list) => list.map(([s, y]) => [s, V(s, y)]), tx = (list) => list.map(([x, s]) => [s, Lf.Vx(s, x, KN)]), top = Lf.top(KN);
    const D = dome({ zs, f: [1.12, 1.74], b: [3.72, 2.72], X: [0.775, 0.605], DF: [0.3, 0.21], DB: [0.4, 0.22], nF: 2.8, nB: 3, belt: curve([[1.1, 0.915], [1.5, 0.93], [2.2, 0.962], [3.0, 0.99], [3.7, 1.0]]), gut: curve([[1.74, 1.272], [2.05, 1.293], [2.45, 1.292], [2.72, 1.268]]), crown: 0.062, mid: 2.15, p: 3 });
    const foot = footOf(D, zs, 0.03);
    // ------------------------------------------------------------------ nose: dam, bumper, grille
    const ns = (s, y) => [H.noseS(s, y), y], nx = (x, y) => [H.noseX(x, y), y], up = (f, s, y0, y1, s1 = s) => seq(9, (i) => f(mix(s, s1, i / 8), mix(y0, y1, i / 8))), half2 = (r) => [...r, ...r.map(([u, y]) => [-u, y]).reverse()], nh = (o) => dense([...o, o[0]], 0.05).slice(0, -1).map(([x, y]) => nx(x, y));
    const outN = (p) => [p[0], 0, p[2] - zs(1.6)], outT = (p) => [p[0], 0, p[2] - zs(2.8)], face = { two: false, out: outN, gu: 0.045, gv: 0.03 }, NS = 0.29, Y0 = 0.265, YB = 0.548, YT = 0.7625;
    const cool = fillet([[-0.44, 0.325], [0.44, 0.325], [0.47, 0.45], [-0.47, 0.45]], 0.02, 3), duct = circle(0.63, 0.392, 0.062, 20), grille = both.map((sx) => fillet([[sx * 0.035, 0.588], [sx * 0.735, 0.588], [sx * 0.725, 0.722], [sx * 0.035, 0.722]], 0.02, 3));
    panel(M.paint, half2(up(ns, NS, Y0, YB - 0.003)), H.nose, { ...face, holes: [cool, duct, duct.map(([x, y]) => [-x, y])].map(nh), th: 0.04, r: 0.008, rs: 3 });
    panel(M.paint, half2(up(ns, NS, YB + 0.003, YT)), H.nose, { ...face, holes: grille.map(nh), th: 0.04, r: 0.005 }); for (const g of grille) band(M.silver, nh(g), H.nose, 0.005, 0, { ...face, lift: 0.002, th: 0.03, r: 0.002 });
    behind(S, M.black, H.nose, 0.265, 0.76, 0.72, zs(1.2), 0.09);
    const across = (m, x0, x1, y, w, h, d) => { const q = seq(7, (k) => { const x = mix(x0, x1, k / 6), p = H.nose(H.noseX(x, y), y); return [x, y, p[2] + d]; }); for (let k = 0; k < 6; k++) S.bar(m, q[k], q[k + 1], w, h, { bev: 0, up: UP }); };
    for (let i = 0; i < 5; i++) across(M.trim, -0.45, 0.45, 0.342 + i * 0.023, 0.03, 0.005, 0.06); for (const sx of both) for (let i = 0; i < 5; i++) across(M.trim, min(sx * 0.04, sx * 0.32), max(sx * 0.04, sx * 0.32), 0.607 + i * 0.024, 0.02, 0.005, 0.03);
    for (const sx of both) { for (const x of [0.4, 0.6]) { const z = H.nose(H.noseX(x, 0.655), 0.655)[2] + 0.014; S.lampRound(sx * x, 0.655, z, 0.061, { two: false, bezel: M.black, bw: 0.007 }); } const z = H.nose(H.noseX(0.63, 0.392), 0.392)[2] + 0.02; S.lampRound(sx * 0.63, 0.392, z, 0.056, { two: false, bezel: M.black, bw: 0.006, glow: M.lamp }); panel(M.amber, nh(fillet([[sx * 0.6, 0.49], [sx * 0.76, 0.49], [sx * 0.76, 0.522], [sx * 0.6, 0.522]], 0.006, 2)), H.nose, { ...face, lift: 0.002, th: 0.006, r: 0.002 }); }
    { const z = H.nose(0, 0.66)[2]; S.extrude(M.navy, fillet([[-0.026, 0.7], [0.026, 0.7], [0.024, 0.65], [0, 0.618], [-0.024, 0.65]], 0.004, 2), 0.01, { plane: "xy", at: z - 0.012, bevel: 0.002 }); S.box(M.silver, 0, 0.672, z - 0.014, 0.036, 0.012, 0.004, { two: false }); }
    lip(S, M.black, H.nose, 0.272, { yb: v.hApp, h: 0.018, u: H.noseS(NS, 0.272), out: 0.04 });
    // ------------------------------------------------------------------ bonnet with its outlets
    const front = (x) => 0.102 + 0.19 * (1 - (1 - (abs(x) / 0.85) ** 2.7) ** (1 / 2.7)), rear = (x) => 3.934 - 0.2 * (1 - (1 - (abs(x) / 0.834) ** 3) ** (1 / 3)), cowl = (x) => 1.098 + 0.045 * (abs(x) / 0.66) ** 2, bx = seq(17, (i) => mix(-0.66, 0.66, i / 16)), vents = both.map((sx) => fillet([[sx * 0.012, 0.42], [sx * 0.42, 0.42], [sx * 0.38, 0.76], [sx * 0.012, 0.76]], 0.02, 3)), mid = fillet([[-0.2, 0.92], [0.2, 0.92], [0.2, 1.0], [-0.2, 1.0]], 0.02, 3);
    const bon = [...bx.map((x) => [x, front(x)]), ...bx.slice().reverse().map((x) => [x, cowl(x) - 0.012])];
    panel(M.paint, bon, top, { two: false, out: UP, gu: 0.066, gv: [0.115, 0.13, 0.15, 0.175, 0.2, 0.24, 0.28, ...fine(0.34, 1.2, 0.07)], r: 0.004, holes: [...vents, mid], th: 0.028 });
    for (const o of [...vents, mid]) { band(M.black, o, top, 0.008, 0, { two: true, out: UP, th: 0.03, lift: 0.0015, r: 0.002, gu: 0.1, gv: 0.1 }); }
    for (const sx of both) for (let i = 0; i < 6; i++) { const s = 0.455 + i * 0.055, w = 0.4 - i * 0.006, p = top(sx * 0.21, s); S.box(M.paint, sx * (w / 2 + 0.014), p[1] - 0.004, p[2], w - 0.012, 0.006, 0.05, { rx: 0.5, two: true }); }
    for (const sx of both) for (const s of [0.2, 1.05]) { const p = top(sx * 0.56, s); S.disc(M.silver, sx * 0.56, p[1] + 0.003, p[2], 0.017, 0.006, { axis: "y", n: 14 }); S.disc(M.black, sx * 0.56, p[1] + 0.006, p[2], 0.006, 0.006, { axis: "y", n: 8 }); }
    // the stripes down the bonnet's middle, ahead of the outlet and behind it
    const FIVE = [M.navy, M.sky, M.red, M.sky, M.navy]; FIVE.forEach((m, k) => { const x = -0.11 + k * 0.044; for (const [s0, s1] of [[0.125, 0.405], [0.775, 0.905], [1.015, 1.075]]) panel(m, [[x, s0], [x + 0.044, s0], [x + 0.044, s1], [x, s1]], top, { two: false, out: UP, lift: 0.0012, th: 0, r: 0 }); });
    // ------------------------------------------------------------------ front wings
    const DF0 = 1.3, DR0 = 2.34, Y1 = 0.27, so = { out: [1, 0.5, 0], gu: 0.07, gv: 0.05, r: 0.004 }, arW = archLine(c, 0, 0.004, (s, y) => y > Y1 + 0.005);
    panel(M.paint, [...on(dense([[0.16, 0.7685], [NS + 0.006, 0.766], [NS + 0.006, Y0], [arW[0][0], Y0]].slice(0, 3), 0.05)), ...on(arW.filter(([s, y]) => s > 0.7 || y > Y0)), ...on(dense([[DF0, Y1], [DF0, 0.6], [DF0, 0.9]])), ...tx([[foot(DF0) - 0.012, DF0], [foot(1.24) - 0.012, 1.24]]), ...tx(bx.slice(9).reverse().map((x) => [x + 0.006, cowl(x) - 0.004])).slice(0, 1), ...tx(seq(16, (i) => [0.666, mix(1.13, front(0.666), i / 15)]))], Lf.surf, { ...so, th: 0.028 });
    // the boxed arches, the stripes running on across them
    const base = (s) => 0.375 + max(0, s - 1.2) * 0.118, H1 = 0.043, BANDS = FIVE.map((m, k) => ({ m, lo: (s) => (s < 0.8 ? 9 : base(s) + k * H1), hi: (s) => (s < 0.8 ? 9 : min(base(s) + (k + 1) * H1, 0.95)) }));
    for (const i of [0, 1]) boxed(c, i, flank, M.paint, { h: 0.064, w: 0.072, run: 0.036, bands: BANDS });
    // ------------------------------------------------------------------ doors, quarters, deck
    const inn = (s) => (s < 3.42 ? foot(s) - 0.006 : 0.655), edge = (a, b, n) => seq(n + 1, (i) => { const s = mix(a, b, i / n); return [inn(s), s]; });
    panel(M.paint, [...on(dense([[DF0 + 0.006, Y1], [DR0, Y1], [DR0, 0.6], [DR0, 0.92]])), ...tx(edge(DR0, DF0 + 0.006, 12)), ...on(dense([[DF0 + 0.006, 0.9], [DF0 + 0.006, 0.6], [DF0 + 0.006, Y1]]).slice(0, -1))], Lf.surf, { ...so, gu: 0.09, th: 0.028 });
    const TS = 3.735, S1 = 3.88, arR = archLine(c, 1, 0.004, (s, y) => y > 0.3), scoop = on(fillet([[2.43, 0.765], [2.69, 0.79], [2.69, 0.915], [2.43, 0.895]], 0.03, 4));
    panel(M.paint, [...on(dense([[DR0 + 0.006, Y1], [arR[0][0], Y1]])), ...on(arR), ...on(dense([[TS, 0.3], [TS, 0.972]])), ...on(dense([[TS, 0.972], [S1, 0.98]])).slice(1), ...tx([[0.655, rear(0.655)]]), ...tx(edge(rear(0.655) - 0.01, DR0 + 0.006, 28)), ...on(dense([[DR0 + 0.006, 0.92], [DR0 + 0.006, 0.6], [DR0 + 0.006, Y1]])).slice(0, -1)], Lf.surf, { ...so, holes: [scoop], th: 0.028 });
    band(M.black, scoop, Lf.surf, 0.008, 0, { ...so, lift: 0.002, th: 0.04 }); for (let i = 0; i < 3; i++) S.box(M.trim, flank(2.56, 0.8)[0] - 0.03, 0.8 + i * 0.034, zs(2.56), 0.012, 0.006, 0.25, { two: true });
    const lx = seq(15, (i) => mix(-0.65, 0.65, i / 14)); panel(M.paint, [...lx.map((x) => [x, 3.44]), ...lx.slice().reverse().map((x) => [x, rear(x)])], top, { two: false, out: UP, gu: 0.09, gv: 0.08, r: 0.004, th: 0.025 });
    for (const s of [2.2]) { const q = on(rect(s, 0.83, 0.13, 0.03, 0.01, 3)); panel(M.black, q, Lf.surf, { ...so, lift: 0.004, th: 0.01, r: 0.002 }); }
    // ------------------------------------------------------------------ the tail: a black panel with the lamps in it
    const ts = (s, y) => [H.tailS(s, y), y], tl = (x, y) => [H.tailX(x, y), y], nt = (o) => dense([...o, o[0]], 0.05).slice(0, -1).map(([x, y]) => tl(x, y)), to = { two: false, out: outT, gu: 0.05, gv: 0.04, r: 0.005 };
    const lamp = both.map((sx) => fillet([[sx * 0.4, 0.79], [sx * 0.775, 0.79], [sx * 0.765, 0.905], [sx * 0.4, 0.905]], 0.012, 2)), net = fillet([[-0.62, 0.5], [0.62, 0.5], [0.6, 0.72], [-0.6, 0.72]], 0.02, 3);
    panel(M.paint, half2(up(ts, TS + 0.006, 0.33, 0.978)), H.tail, { ...to, holes: [...lamp, net].map(nt), th: 0.03, r: 0.007 });
    band(M.black, nt(net), H.tail, 0.01, 0, { ...to, lift: 0.002, th: 0.03, r: 0.002 }); behind(S, M.black, H.tail, 0.3, 0.97, 0.95, zs(2.9), 0.1);
    { const at = (x, y) => { const p = H.tail(H.tailX(x, y), y); return [x, y, p[2] - 0.03]; }; for (let i = 0; i < 25; i++) { const x = -0.6 + i * 0.05; S.bar(M.steel, at(x, 0.5), at(x, 0.72), 0.004, 0.004, { bev: 0, two: false }); } for (let i = 1; i < 6; i++) { const y = 0.5 + i * 0.037; for (let k = 0; k < 6; k++) S.bar(M.steel, at(-0.6 + k * 0.2, y), at(-0.4 + k * 0.2, y), 0.004, 0.004, { bev: 0, two: false }); } }
    for (const o of lamp) panel(M.gloss, nt(o), H.tail, { ...to, lift: -0.012, th: 0, r: 0 });
    for (const sx of both) { const put = (m, x0, x1, y0, y1, lift = -0.004, r = 0.002) => panel(m, nt(fillet([[sx * x0, y0], [sx * x1, y0], [sx * x1, y1], [sx * x0, y1]], r * 3, 2)), H.tail, { ...to, lift, th: r ? 0.01 : 0, r, gu: 0.1 }); put(M.day, 0.41, 0.475, 0.8, 0.895); put(M.tail, 0.48, 0.65, 0.8, 0.895); put(M.amber, 0.655, 0.76, 0.8, 0.895); for (let i = 0; i < 3; i++) put(M.ruby, 0.482, 0.648, 0.82 + i * 0.026, 0.825 + i * 0.026, -0.001, 0); }
    write(P, M.black, "LANCIA", (k) => { const p = H.tail(H.tailX(k, 0.845), 0.845); return { p: [p[0], 0.845, p[2] + 0.001], right: [1, 0, 0] }; }, { size: 0.055, gapX: 0.03 });
    lip(S, M.black, H.tail, 0.33, { yb: v.hDep, h: 0.02, u: H.tailS(TS + 0.03, 0.33), out: 0.012 }); panel(M.black, half2(up(ts, TS + 0.02, 0.29, 0.326)), H.tail, { ...to, lift: -0.015, th: 0.05 });
    for (const x of [-0.055, 0.055]) { S.lathe(M.steel, [[0.032, zs(3.84)], [0.045, zs(3.84)], [0.046, zs(3.99)], [0.039, zs(3.994)], [0.036, zs(3.86)]], { axis: "z", n: 22, x, y: 0.42, two: false }); S.disc(M.black, x, 0.42, zs(3.89), 0.038, 0.01, { n: 16, two: false }); } S.ring(M.red, -0.5, 0.41, zs(3.985), 0.03, 0.006, { two: false, axis: "z", n: 16, k: 5 });
    // ------------------------------------------------------------------ the tail's lip between its ends, the roof spoiler, slats over the back glass
    const slab = (s0, y0, s1, y1, m = M.paint, half = 0.79) => { const n = 10, th = 0.013, f = (k, o) => seq(n + 1, (i) => { const t = i / n, bow = -0.025 * Math.sin(t * PI); return [k, mix(y0, y1, t) + bow + o * th * (1 - (2 * t - 1) ** 4), zs(mix(s0, s1, t))]; }); S.sheet(m, seq(5, (i) => f(mix(-half, half, i / 4), 1)), { from: [0, 0, zs(s0)] }); S.sheet(m, seq(5, (i) => f(mix(-half, half, i / 4), -1)), { from: [0, 3, zs(s0)] }); };
    slab(3.7, 1.03, 3.985, 1.125, M.paint, 0.8); S.bar(M.black, [-0.8, 1.128, zs(3.985)], [0.8, 1.128, zs(3.985)], 0.01, 0.024, { bev: 0 }); for (const sx of both) S.extrude(M.paint, fillet([[zs(3.6), 0.975], [zs(3.9), 0.985], [zs(4.0), 1.15], [zs(3.9), 1.16], [zs(3.66), 1.05]], 0.02, 4), 0.014, { plane: "zy", at: sx * 0.8 - 0.007, bevel: 0.003 });
    slab(2.62, 1.335, 2.9, 1.372, M.paint, 0.55); for (const sx of both) S.extrude(M.paint, fillet([[zs(2.62), 1.27], [zs(2.86), 1.2], [zs(2.91), 1.385], [zs(2.64), 1.345]], 0.01, 3), 0.012, { plane: "zy", at: sx * 0.55 - 0.006, bevel: 0.003 });
    for (let i = 0; i < 6; i++) { const p = D.surf(3, 0.05 + i * 0.055); S.box(M.black, 0, p[1] + 0.018, p[2] - 0.004, 1.02 - i * 0.03, 0.008, 0.075, { rx: 0.1, two: true }); }
    // the ears behind the side glass that feed the engine
    { const o = (s) => 0.085 * (1 - smooth(2.82, 3.35, s)) - 0.006, ys = [0.985, 1.0, 1.06, 1.13, 1.17, 1.185], sk = (s, y, d) => { const k = clamp((y - 0.985) / 0.2), top = 1.185 - 0.16 * smooth(2.9, 3.4, s), yy = mix(0.985, top, k), [u, t] = D.at(s, yy, 1.9), p = D.surf(u, t), e = k <= 0 || k >= 1 ? 0 : 1; return [p[0] + d * e, yy, p[2]]; }; S.sheet(M.paint, seq(10, (i) => { const s = mix(2.76, 3.36, i / 9); return ys.map((y) => sk(s, y, o(s))); }), { two: true, from: [0, 1.05, zs(3)] }); S.sheet(M.black, [ys.map((y) => sk(2.775, y, 0.07)), ys.map((y) => sk(2.775, y, -0.01))], { two: true, from: [0.7, 1.05, zs(3.2)] }); }
    // ------------------------------------------------------------------ the stripes, climbing from the front wheel to the tail
    for (const [s0, s1] of [[1.29, DF0 - 0.005], [DF0 + 0.011, DR0 - 0.005], [DR0 + 0.011, TS - 0.005]]) for (const b of BANDS) for (const o of stripe(c, Lf, s0, s1, b.lo, b.hi, { clear: 0.1, least: 0.02 })) panel(b.m, o, Lf.surf, { ...so, lift: 0.0012, th: 0, r: 0 });
    // number plates on the doors, names on the wings and sills
    { const q = fillet([[1.5, 0.735], [1.92, 0.735], [1.92, 0.92], [1.5, 0.92]], 0.015, 3); panel(M.black, on(q.map(([s, y]) => [s, min(y, 0.92)])), Lf.surf, { ...so, lift: 0.0035, th: 0, r: 0, gu: 0.035, gv: 0.025 }); }
    const say = (m, text, s0, y, size, o = {}) => { for (const sx of both) write(P, m, text, (k) => { const s = s0 - sx * k, p = Lf.surf(s, V(s, y)), q = Lf.surf(s, V(s, y + 0.03)); return { p: [sx * (p[0] + 0.0045), y, p[2]], right: [0, 0, -sx], up: [sx * (q[0] - p[0]), 0.03, 0] }; }, { size, gapX: size * 0.12, depth: 0.002, ...o }); };
    say(M.day, "S4", 1.71, 0.825, 0.125); say(M.black, "DELTA", 1.75, 0.31, 0.045);
    // ------------------------------------------------------------------ mirrors, wipers, aerial, roof scoop, flaps, sills
    for (const sx of both) { const [x, y, z] = Lf.surf(1.44, Lf.Vx(1.44, 0.79, KN)); S.bar(M.black, [sx * (x - 0.01), y, z], [sx * (x + 0.06), y + 0.05, z], 0.06, 0.02, { bev: 0.004, up: [0, 0, 1] }); S.box(M.paint, sx * (x + 0.125), y + 0.075, z - 0.015, 0.17, 0.105, 0.09, { b: 0.03, seg: 4, ry: sx * 0.14 }); S.box(M.chrome, sx * (x + 0.122), y + 0.076, z + 0.0305, 0.145, 0.08, 0.004, { ry: sx * 0.14 }); }
    for (const [x, tx1] of [[-0.08, -0.6], [0.5, -0.02]]) { const o2 = (xx, y, o) => { const [u, t] = D.atx(xx, y), p = D.surf(u, t); return [p[0], p[1] + o * 0.7, p[2] - o * 0.7]; }; S.rod(M.black, o2(x, 0.94, 0.014), o2(tx1 + 0.12, 0.975, 0.022), 0.006, { n: 6 }); S.bar(M.black, o2(tx1, 0.975, 0.012), o2(tx1 + 0.22, 0.98, 0.012), 0.01, 0.014, { bev: 0 }); S.bar(M.black, o2(tx1 + 0.22, 0.98, 0.012), o2(tx1 + 0.44, 0.985, 0.012), 0.01, 0.014, { bev: 0 }); }
    { const n = 9, row = (s, w, h) => seq(n, (i) => { const a = PI * (i / (n - 1)); return [w * Math.cos(a) * (1 + 0.12 * Math.sin(a)), 1.335 + h * Math.sin(a) ** 0.6, zs(s)]; }); S.sheet(M.paint, [row(2.08, 0.25, 0.075), row(2.12, 0.26, 0.085), row(2.35, 0.25, 0.08), row(2.62, 0.2, 0.02)], { from: [0, 1.2, zs(2.3)] }); S.sheet(M.black, [row(2.092, 0.24, 0.07), row(2.092, 0.24, 0.0)], { two: true, from: [0, 1.36, zs(2.6)] }); } S.rod(M.black, [0.36, 1.32, zs(2.4)], [0.36, 1.68, zs(2.55)], 0.0035, { two: false });
    for (const sx of both) for (const [s, h, w] of [[1.21, 0.22, 0.25], [3.65, 0.22, 0.28]]) S.box(M.flapm, sx * 0.755, 0.075 + h / 2 + 0.02, zs(s), w, h, 0.012, { b: 0.003, rx: 0.06 });
    panel(M.black, dense([[1.22, 0.2], [2.83, 0.2], [2.83, 0.262], [1.22, 0.262]], 0.25), (s, y) => [H.side(s, 0.27) + 0.008, y, zs(s)], { gu: 0.25, gv: 0.04, th: 0.04, r: 0.008 });
    // ------------------------------------------------------------------ what is dark behind it, and the inside
    liner(c, Lf, 0.3, 3.73, (s) => (s < 1.24 ? Lf.Vx(s, 0.6, KN) : Lf.Vx(s, s < 3.42 ? foot(s) - 0.03 : 0.6, KN)), { deep: 0.034 });
    S.sheet(M.black, seq(8, (i) => seq(9, (j) => { const s = mix(0.18, 1.1, i / 7), x = mix(-0.62, 0.62, j / 8), p = top(x, s); return [x, p[1] - 0.06 - (s > 0.38 && s < 0.82 ? 0.09 : 0), p[2]]; })), { from: [0, 0, zs(0.8)] });
    S.sheet(M.trim, seq(5, (i) => seq(13, (j) => { const s = mix(1.04, 1.34, i / 4), x = mix(-0.72, 0.72, j / 12), p = top(x, s); return [x, p[1] - 0.016, p[2]]; })), { from: [0, 0, zs(1.5)] });
    S.sheet(M.cabin, seq(9, (i) => seq(9, (j) => { const p = D.surf(mix(1.0, 2.0, i / 8), mix(D.GT, D.END - 0.05, j / 8)); return [p[0] * 0.94, p[1] - 0.035, p[2]]; })), { two: true, inside: true, from: [0, 1.0, zs(2.4)] });
    const cg = (q) => Object.assign(q, { two: true });
    cockpit(c, { s0: 1.24, s1: 2.62, floor: 0.27, cushion: 0.54, wheel: [-0.36, 0.86, 1.77], face: 2.21, rake: 0.36, dashY: 0.935, dashHalf: 0.72, door: (s, y) => { const h = min(y, 0.93); return [H.side(s, h) - 0.06 - 0.07 * smooth(0.8, 0.93, h), h]; }, belts: M.red, cage: [cg([[0.68, 0.35, 2.5], [0.67, 0.95, 2.49], [0.56, 1.19, 2.46], [0.44, 1.25, 2.45], [0, 1.255, 2.45]]), cg([[0.66, 0.7, 2.5], [0, 0.7, 2.5]]), cg([[0.52, 1.23, 2.44], [0.55, 1.23, 1.95], [0.63, 1.08, 1.62], [0.69, 0.95, 1.36]])] });
    under(c, { s0: 0.3, s1: 3.8, half: 0.82, y: 0.205 }); S.box(M.black, 0, 0.94, zs(3.1), 1.2, 0.02, 0.96); S.box(M.cabin, 0, 0.98, zs(2.62), 1.2, 0.36, 0.03); S.box(M.red, 0, 0.985, zs(3.05), 0.34, 0.07, 0.42, { b: 0.02, seg: 2 });
    cabin(S, P, D, { paint: M.paint, seal: M.seal, glass: M.glass, black: M.gloss, screen: [[0, 0.935], [0.4, 0.94], [0.66, 0.952], [0.7, 0.98], [0.585, 1.235], [0.56, 1.252], [0, 1.262]], back: [[0, 1.02], [0.46, 1.02], [0.54, 1.035], [0.5, 1.195], [0.46, 1.222], [0, 1.232]], sides: [{ o: fillet([[1.5, 0.952], [2.28, 0.988], [2.28, 1.266], [1.98, 1.27], [1.86, 1.258]], 0.015, 3) }, { o: fillet([[2.35, 0.99], [2.72, 1.005], [2.66, 1.24], [2.6, 1.258], [2.35, 1.266]], 0.015, 3) }] });
  },
});
