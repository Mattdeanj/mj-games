// node tools/rig-hero/rigs/rivian-r1t.mjs : builds client/games/rig-hero/models/rivian-r1t.glb.
// Rivian R1T, drawn panel by panel (modern.mjs, panels.mjs): smooth sides in one piece from the rear door to the tail, the
// bonnet rolling over into a plain painted nose, two upright oval lamps joined by the light bar, a dark glass roof, the gear
// tunnel door ahead of the rear wheel, a covered bed and one red bar across the tail.
// Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, curve } from "../truck.mjs";
import { modern, forged, mix, clamp, smooth, seq, rect, fillet, fine, both, UP, FW, BK } from "../modern.mjs";
const { abs, max } = Math;
const L = 5.51, a0 = 1.82, a1 = 2.4, b0 = 3.72, b1 = 3.86, TAIL = 5.465;
await truck("rivian-r1t", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0x232528, 0.75, 0.32), bright: mat("Machined", 0xb4b8bb, 0.85, 0.28), gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.18, { clearcoat: 1, clearcoatRoughness: 0.08 }), seal: mat("Seal", 0x101112, 0, 0.7), plate: mat("Plate", 0xe9e9e2, 0, 0.5),
    silver: mat("Silver", 0xc3c7c8, 0.75, 0.3), hook: mat("Hook", 0xe8b019, 0.1, 0.45), ink: mat("Ink", 0x23262b, 0, 0.5), cover: mat("Cover", 0x1c1e20, 0.3, 0.55),
  }),
  // these lines place the cabin and the underside; the bodywork is drawn below
  body: {
    s0: 0.32, s1: 5.25,
    plan: curve([[0.1, 0.8], [0.25, 0.93], [0.7, 0.975], [1.5, 0.985], [5.0, 0.985], [5.3, 0.97], [5.42, 0.93]]),
    shoulder: curve([[0.1, 1.03], [0.4, 1.09], [a0, 1.17], [a0 + 0.5, 1.21], [L, 1.22]]),
    top: () => 1.2, rocker: 0.5, waist: 0.6, tuck: 0.05, tumble: 0.03, rs: 0.07,
  },
  arch: { W: 0.52, H: 0.5, n: 2.6 },
  cab: () => ({ a0, a1, b0, b1, rail: 1.785 }),
  wheels: (M) => ({ tw: 0.275, rimR: 0.58, tread: "at", dish: 0.14, lip: 0.022, calMat: M.hook, face: forged(M, { n: 5, split: 0.25, w0: 0.2, w1: 0.2, skin: M.bright, lugs: 5, web: 0.4, capR: 0.5 }) }),
  draw(c) {
    const { S, M, v, zs, arches } = c;
    Object.assign(M.paint, { metalness: 0.35, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.1 });
    const CL = 0.612, D0 = 1.61, D1 = 2.935, D2 = 3.655, GUT = 1.778, BL = 1.198, F0 = 0.2, AR = 0.1;
    const hoodY = (s) => 1.118 + 0.056 * smooth(0.1, 1.9, s) + 0.012 * s;
    const k = modern(c, {
      F0, fr: 0.4, fd: 0.115, TAIL, rr: 0.2, rd: 0.075, CL, belt: () => BL, BELT: BL, GUT, inset: 0.012, lean: 0.14, WR: 0.078, v0: 1.075, wingDrop: 0.012, noseDrop: 0.034,
      flank: (s, y) => 0.985 - 0.05 * clamp((0.86 - y) / 0.33) ** 2 - 0.012 * smooth(0.72, 0.8, y) * smooth(0.95, 0.86, y) * smooth(1.5, 1.8, s) * smooth(3.7, 3.4, s) - 0.036 * clamp((y - 1.0) / 0.2) ** 2.2,
      flare: { d: 0.026, a: 0.02, b: AR },
      hood: { BX: (s) => 0.835 + 0.02 * smooth(0.1, 1.7, s), BF: 0.088, BB: 1.74, y: hoodY, roll: 0.17, rollIn: 0.062, edge: 0.01, crown: 0.02, lead: (x) => 0.15 * (abs(x) / 0.95) ** 4,
        relief: (x, s) => 0.014 * smooth(0.66, 0.56, x) * smooth(0.25, 0.7, s) * smooth(1.74, 1.55, s), gx: [0.2, 0.32, 0.44, 0.54, 0.57, 0.6, 0.63, 0.67, 0.73], gs: [0.3, 0.38, 0.46, 0.55, 0.65, 0.8, 1.0, 1.2, 1.4, 1.52, 1.58, 1.64, 1.7] },
      scr: { s0: 1.81, s1: 2.42, y0: 1.212, y1: 1.768, w: 0.84, bow: 0.1 }, gg: { gu: [2.4, 2.9, 3.4, 3.7], gv: 0.16 },
    });
    const { panel, gap, letters, side, swollen, glass, glX, archCut, foot, hair, post } = k;
    // ------------------------------------------------------------------ wings, doors, and the side in one piece to the tail
    k.frontWing({ D0, low: 0.76 }); k.shoulderCap(D0);
    const gv = [...fine(0.62, 0.7, 0.04), ...fine(0.72, 0.96, 0.03), ...fine(1.0, 1.18, 0.025)], top = BL - 0.004;
    panel(M.paint, fillet([[D0, CL], [D1 - 0.003, CL], [D1 - 0.003, top], [D0, top]], 0.016, 3), side, { gu: [1.7, 1.8, 2.2, 2.6], gv, r: 0.004 });
    panel(M.paint, [[D1 + 0.003, CL], ...fillet([[3.52, CL], [D2 - 0.003, 0.78], [D2 - 0.003, top]], 0.12, 5, true), [D1 + 0.003, top]], side, { gu: [3.2, 3.45, 3.55], gv, r: 0.004 });
    const Q1 = TAIL - 0.008, TB0 = 1.075, TB1 = 1.135, RQ = archCut(1, AR - 0.003, ([s, y]) => y > (s > arches[1].c ? 0.73 : CL + 0.02));
    panel(M.paint, [...fillet([[3.528, CL], [D2 + 0.003, 0.78], [D2 + 0.003, top]], 0.12, 5, true).reverse().reverse(), [Q1, top], [Q1, TB1 + 0.004], [5.33, TB1 + 0.004], [5.31, TB1 - 0.03], [5.33, TB0 - 0.004], [Q1, TB0 - 0.004], [Q1, 0.71], [foot(1, 1, 0.71, AR - 0.003), 0.71], ...RQ.slice().reverse(), [foot(1, -1, CL, AR - 0.003), CL]], side, { gu: [3.9, 4.1, 4.3, 4.5, 4.7, 4.9, 5.1, 5.22, 5.27, 5.31, 5.35, 5.38, 5.41, 5.44], gv, r: 0.004 });
    for (const p of [[[D0 - 0.002, CL], [D0 - 0.002, 1.17]], [[D1, CL], [D1, top]], [[3.524, CL], [D2, 0.79], [D2, top]]]) gap(M.black, p, side, { w: 0.036, deep: 0.014 });
    k.swell(0, M.paint, { lowF: 0.765, lowR: CL, s0: F0 + 0.001, n: 60 }); k.swell(1, M.paint, { lowF: CL, lowR: 0.715, n: 60 }); k.lip(M.trim, { w: 0.05, d: 0.016, low: (s) => (s < 0.9 ? 0.66 : 0.5) });
    const sill = (s, y) => [k.base(s, y) + 0.008, y, zs(s)]; panel(M.trim, [[1.44, 0.49], [3.81, 0.49], [3.81, CL - 0.004], [1.44, CL - 0.004]], sill, { gu: 0.4, gv: 0.04, th: 0.07, r: 0.01 });
    // the gear tunnel's door, flush handles, the charge flap on the left wing, markers
    const loop = (o, w = 0.006) => { const q = fillet(o, 0.03, 4); hair([...q, q[0]], side, w); }; loop([[3.69, 0.86], [3.74, 0.86], [3.84, 1.045], [4.12, 1.09], [4.12, 1.165], [3.69, 1.165]]); k.handle(3.76, 1.12, { flush: true, w: 0.085, h: 0.024 });
    k.handle(2.8, 1.075, { flush: true, w: 0.2, h: 0.034 }); k.handle(3.52, 1.08, { flush: true, w: 0.19, h: 0.034 });
    panel(M.amber, rect(0.9, 0.985, 0.08, 0.016, 0.005, 2), swollen, { lift: 0.0025, th: 0.003, r: 0.001, gu: 0.03, gv: 9 });
    k.sideText([["R1T", M.silver]], 1.5, 1.1, 0.034, { gapX: 0.008 });
    // ------------------------------------------------------------------ the glasshouse: black pillars, painted roof rail and back pillar
    const G0 = BL + 0.004, bk = (y) => mix(3.875, 3.755, clamp((y - BL) / (GUT - BL))), y0 = G0 + 0.012, y1 = 1.722, fr = fine(1.3, GUT, 0.1);
    const frame = [[post(G0) - 0.012, G0], [bk(G0), G0], [bk(GUT), GUT], ...fr.slice().reverse().map((y) => [post(y) - 0.012, y])];
    const dlo = fillet([[post(y0) + 0.05, y0], [3.72, y0], [3.605, y1], [post(y1) + 0.035, y1]], 0.04, 5), w1 = fillet([[post(y0) + 0.14, y0 + 0.012], [D1 - 0.04, y0 + 0.012], [D1 - 0.04, y1 - 0.012], [post(y1) + 0.075, y1 - 0.012]], 0.028, 4), w2 = fillet([[D1 + 0.04, y0 + 0.012], [3.68, y0 + 0.012], [3.578, y1 - 0.012], [D1 + 0.04, y1 - 0.012]], 0.028, 4);
    k.glasshouse({ frame, dlo, panes: [[w1, M.glass], [w2, M.privacy]] }); hair([[D1, G0], [D1, y1 + 0.004]]);
    const bs = fine(post(G0), bk(G0) - 0.05, 0.1); panel(M.seal, [[bs[0], -0.003], [bs.at(-1), -0.003], [bs.at(-1), 0.011], [bs[0], 0.011]], (s, d) => [mix(side(s, BL)[0] - 0.003, glX(s, BL) + 0.005, (d + 0.003) / 0.014), BL + d, zs(s)], { gu: bs, gv: 9, th: 0.004, r: 0.001, out: [1, 1, 0] });
    k.screen({ side: 0.06 }); k.cabBack({ s0: 3.872, s1: 3.762, pane: fillet([[-0.68, 1.275], [0.68, 1.275], [0.62, 1.7], [-0.62, 1.7]], 0.05, 5), y0: 1.1 });
    const RF = 2.432, { top: roofY, XG } = k.lid({ R0: RF, R1: 3.77, rise: 0.074, round: 0.05, back: 0.024 });
    panel(M.gloss, fillet([[-0.6, 2.6], [0.6, 2.6], [0.6, 3.62], [-0.6, 3.62]], 0.06, 5), (x, s) => [x, roofY(s, abs(x)), zs(s - 0.1 * (1 - (x / XG) ** 2) * smooth(0.6, 0, s - RF))], { two: false, out: UP, lift: 0.005, th: 0.012, r: 0.003, gu: 0.1, gv: 0.07 });
    S.box(M.black, 0, GUT + 0.022, zs(3.772), 0.42, 0.026, 0.026, { b: 0.008 }); S.box(M.tail, 0, GUT + 0.023, zs(3.787), 0.36, 0.012, 0.005);
    // ------------------------------------------------------------------ the nose
    k.bonnet();
    const face = (x, y) => [x, y, zs(0.09 + 0.15 * (abs(x) / 0.95) ** 4 + 0.06 * clamp((y - 0.98) / 0.12) ** 2.4)], fo = { out: FW, gu: 0.05, gv: 0.05 }, mid = { ...fo, two: false }, at = (x, y, d = 0) => { const p = face(x, y); return [x, y, p[2] - d]; }, ex = (y) => side(F0 + 0.002, y)[0] - 0.002;
    S.box(M.black, 0, 0.84, zs(0.33), 1.6, 0.36, 0.1); S.box(M.black, 0, 0.82, zs(0.95), 1.24, 0.5, 1.1); S.box(M.black, 0, 0.84, zs(1.6), 1.74, 0.6, 0.08);
    const LX = 0.685, LY = 0.905, oval = (w, h) => rect(LX, LY, w, h, w / 2 - 0.0005, 9), LB0 = 0.902, LB1 = 0.944;
    // painted above the light bar and below it, black band between, the lamps set through all three
    const halfOval = (up) => seq(13, (i) => { const a = (i / 12) * Math.PI, w = 0.0815, sy = up ? 1 : -1; return [LX + w * Math.cos(a), LY + sy * (0.047 + w * Math.sin(a))]; });
    const upT = (x) => k.bon(clamp(x, -0.82, 0.82), 0.09)[1] - 0.002, cut = (up) => { const y = up ? LB1 + 0.003 : LB0 - 0.003, o = halfOval(up); return [[LX + 0.0815, y], ...o, [LX - 0.0815, y]]; };
    const upper = [...fine(-0.86, 0.86, 0.12).reverse().map((x) => [x, upT(x)]), [-ex(LB1), LB1 + 0.003], ...cut(true).map(([x, y]) => [-x, y]), ...cut(true).slice().reverse(), [ex(LB1), LB1 + 0.003]], lower = [[-ex(0.78), 0.77], [ex(0.78), 0.77], [ex(LB0), LB0 - 0.003], ...cut(false), ...cut(false).slice().reverse().map(([x, y]) => [-x, y]), [-ex(LB0), LB0 - 0.003]];
    panel(M.paint, upper, face, { ...mid, th: 0.04, r: 0.003 }); panel(M.paint, lower, face, { ...mid, th: 0.04, r: 0.004 });
    panel(M.gloss, [[-ex(LB0), LB0], [ex(LB0), LB0], [ex(LB1), LB1], [-ex(LB1), LB1]], face, { ...mid, lift: -0.006, th: 0.02, r: 0.002 });
    for (let i = 0; i < 24; i++) { const a = at(mix(-0.6, 0.6, i / 24), 0.923, 0.0005), b = at(mix(-0.6, 0.6, (i + 1) / 24), 0.923, 0.0005); S.bar(M.day, a, b, 0.012, 0.018, { bev: 0, up: UP }); } for (let i = 0; i < 4; i++) S.bar(M.day, at(mix(0.772, ex(0.92) - 0.012, i / 4), 0.923, 0.0005), at(mix(0.772, ex(0.92) - 0.012, (i + 1) / 4), 0.923, 0.0005), 0.012, 0.018, { two: true, bev: 0, up: UP });
    // each lamp: a black housing, a bright oval ring, stacked projectors behind one lens
    panel(M.gloss, oval(0.157, 0.25), face, { ...fo, gu: 0.03, lift: 0.004, th: 0.04, r: 0.005, holes: [oval(0.082, 0.175)] }); panel(M.day, oval(0.136, 0.23), face, { ...fo, gu: 0.03, lift: 0.0065, th: 0.004, r: 0.001, holes: [oval(0.106, 0.2)] }); { const z = at(LX, LY)[2]; S.box(M.black, LX, LY, z + 0.05, 0.1, 0.2, 0.02, { two: true }); for (const y of [0.868, 0.942]) { S.box(M.steel, LX, y, z + 0.034, 0.076, 0.07, 0.02, { b: 0.008, two: true }); S.ball(M.bowl, LX, y, at(LX, y)[2] + 0.022, 0.026, { sz: 0.6, two: true, n: 16 }); } panel(M.lens, oval(0.084, 0.177), face, { ...fo, th: 0, r: 0, lift: 0.001 }); }
    // the black lower nose: a slim intake, sensors, two hooks, the shield under it
    const low = (x, y) => [x, y, zs(0.045 + 0.21 * (abs(x) / 0.95) ** 5 + 0.03 * clamp((y - 0.7) / 0.07) ** 2 + 0.07 * clamp((0.64 - y) / 0.1) ** 2)], duct = fillet([[-0.42, 0.635], [0.42, 0.635], [0.46, 0.705], [-0.46, 0.705]], 0.02, 4), hk = (s) => rect(s * 0.585, 0.66, 0.12, 0.085, 0.02, 3);
    panel(M.trim, fillet([[-0.86, 0.6], [-0.66, 0.535], [0.66, 0.535], [0.86, 0.6], [0.955, 0.68], [0.955, 0.766], [-0.955, 0.766], [-0.955, 0.68]], 0.03, 4), low, { two: false, out: FW, gu: [...fine(0.1, 0.7, 0.1), ...fine(0.74, 0.94, 0.03)].flatMap((x) => [-x, x]), gv: [0.56, 0.59, 0.62, 0.65, 0.7, 0.73, 0.75], holes: [duct, hk(-1), hk(1)], th: 0.09, r: 0.012, rs: 3 });
    k.grid(low, -0.45, 0.45, 0.63, 0.71, 34, 4, { d: 0.035 }); S.box(M.black, 0, 0.665, zs(0.14), 1.4, 0.13, 0.04); for (const sx of both) { S.box(M.hook, sx * 0.585, 0.66, low(0.585, 0.66)[2] + 0.03, 0.03, 0.075, 0.07, { b: 0.012 }); S.box(M.black, sx * 0.585, 0.655, low(0.585, 0.66)[2] - 0.002, 0.034, 0.03, 0.03, { b: 0.008 }); for (const x of [0.3, 0.76]) S.disc(M.black, sx * x, 0.735, low(x, 0.735)[2] - 0.001, 0.012, 0.004, { n: 14 }); }
    S.sheet(M.steel, seq(6, (i) => { const t = i / 5; return seq(7, (j) => { const x = mix(-0.52, 0.52, j / 6); return [x * (1 - 0.1 * t), 0.56 - 0.03 * t, zs(0.09 + 0.12 * t)]; }); }), { from: [0, 1, zs(0.6)] }); S.box(M.black, 0, v.hApp + 0.006, zs(0.168), 0.8, 0.012, 0.25);
    panel(M.trim, [[F0 + 0.03, 0.69], [0.3, 0.665], [0.345, 0.665], [foot(0, -1, 0.7, 0.03), 0.757], [F0 + 0.002, 0.757]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.002 });
    k.mirrors({ s: 2.05, y: 1.292, w: 0.2, h: 0.13, out: 0.05, shell: M.paint, low: M.black });
    // ------------------------------------------------------------------ the covered bed
    const BT = BL + 0.006; S.box(M.gloss, 0, BT - 0.012, zs(3.905), 1.8, 0.02, 0.1, { b: 0.006 }); k.bed({ s0: 3.885, s1: 5.455, y: BT, w: 0.075, cap: M.paint, cover: M.cover, slats: 20 });
    // ------------------------------------------------------------------ the tail
    const back = (x, y) => [x, y, zs(TAIL - 0.01 * (abs(x) / 0.95) ** 5 - 0.012 * smooth(1.02, 0.85, y))], bo = { out: BK, gu: 0.05, gv: 0.06 }, bm = { ...bo, two: false }, GW = 0.735, zr = zs(TAIL), tx = (y) => side(Q1, y)[0] - 0.003;
    panel(M.paint, fillet([[-GW, 0.735], [GW, 0.735], [GW, TB0 - 0.004], [-GW, TB0 - 0.004]], 0.012, 3), back, { ...bm, gu: 0.1, th: 0.05, r: 0.005 }); panel(M.paint, [[-GW, TB1 + 0.004], [GW, TB1 + 0.004], [GW, top + 0.004], [-GW, top + 0.004]], back, { ...bm, gu: 0.1, th: 0.05, r: 0.006 });
    S.box(M.black, 0, 0.95, zr - 0.09, 1.7, 0.42, 0.02); S.box(M.paint, 0, top + 0.001, zs(5.425), 1.8, 0.012, 0.06, { b: 0.004 });
    panel(M.gloss, [[-tx(TB0), TB0], [tx(TB0), TB0], [tx(TB1), TB1], [-tx(TB1), TB1]], back, { ...bm, lift: 0.003, th: 0.04, r: 0.004 }); panel(M.gloss, [[5.334, TB0], [Q1, TB0], [Q1, TB1], [5.334, TB1], [5.315, (TB0 + TB1) / 2]], side, { gu: 0.02, gv: 0.05, lift: 0.002, th: 0.03, r: 0.003 });
    panel(M.tail, fillet([[-tx(1.1) + 0.012, 1.09], [tx(1.1) - 0.012, 1.09], [tx(1.1) - 0.012, 1.118], [-tx(1.1) + 0.012, 1.118]], 0.008, 2), back, { ...bm, lift: 0.0075, th: 0.005, r: 0.002 }); panel(M.tail, fillet([[5.345, 1.09], [Q1 - 0.012, 1.09], [Q1 - 0.012, 1.118], [5.345, 1.118]], 0.008, 2), side, { gu: 0.02, gv: 9, lift: 0.0065, th: 0.005, r: 0.002 });
    { let x = -0.36; for (const ch of "RIVIAN") { letters(M.gloss, ch, [x, 0.985, back(x, 0.985)[2] + 0.0005], { size: 0.058, depth: 0.004 }); x += 0.144; } } S.box(M.black, 0, 1.066, zr - 0.004, 0.24, 0.016, 0.018, { b: 0.005 });
    S.box(M.plate, 0, 0.83, back(0, 0.83)[2] + 0.004, 0.31, 0.13, 0.005, { b: 0.002 }); letters(M.ink, "E 4X4", [0, 0.83, back(0, 0.83)[2] + 0.0065], { size: 0.056, depth: 0.001, gapX: 0.003 });
    for (const x of [GW + 0.003, -GW - 0.003]) { gap(M.black, [[x, 0.735], [x, TB0]], back, { ...bm, w: 0.03, gu: undefined }); gap(M.black, [[x, TB1], [x, top]], back, { ...bm, w: 0.03, gu: undefined }); }
    panel(M.paint, [[GW + 0.007, 0.71], [tx(0.72), 0.71], ...[0.8, 0.9, 1.0].map((y) => [tx(y), y]), [tx(TB0), TB0 - 0.004], [GW + 0.007, TB0 - 0.004]], back, { ...bo, gu: 0.03, r: 0.004, th: 0.04 }); panel(M.paint, [[GW + 0.007, TB1 + 0.004], [tx(TB1), TB1 + 0.004], [tx(top), top], [GW + 0.007, top]], back, { ...bo, gu: 0.03, r: 0.004, th: 0.04 });
    const rb = (x, y) => [x, y, zs(L - 0.005 - 0.17 * (abs(x) / 0.95) ** 7 - 0.07 * clamp((0.66 - y) / 0.07) ** 2)]; panel(M.trim, fillet([[-0.86, 0.6], [0.86, 0.6], [0.965, 0.67], [0.965, 0.735], [-0.965, 0.735], [-0.965, 0.67]], 0.02, 3), rb, { two: false, out: BK, gu: [...fine(0.1, 0.7, 0.1), ...fine(0.74, 0.95, 0.03)].flatMap((x) => [-x, x]), gv: [0.62, 0.64, 0.66, 0.7], th: 0.16, r: 0.01, rs: 3 });
    panel(M.trim, [[foot(1, 1, 0.6, 0.04), 0.6], [5.12, 0.6], [5.3, 0.67], [5.36, 0.713], [foot(1, 1, 0.713, 0.04), 0.713]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.002 }); S.box(M.black, 0, 0.738, zs(L - 0.05), 1.3, 0.008, 0.07); for (const sx of both) { panel(M.ruby, rect(sx * 0.74, 0.69, 0.14, 0.024, 0.006, 2), rb, { two: false, out: BK, lift: 0.002, th: 0.003, r: 0.001, gu: 0.04, gv: 9 }); S.box(M.hook, sx * 0.42, 0.628, zs(L - 0.03), 0.028, 0.05, 0.06, { b: 0.01 }); } S.box(M.black, 0, 0.668, zs(L - 0.01), 0.2, 0.08, 0.012, { b: 0.004 });
    S.box(M.black, 0, v.hDep + 0.008, zs(L - 0.13), 1.3, 0.016, 0.24);
    // ------------------------------------------------------------------ inside and underneath
    c.drawCabin({ s1: 3.84, rows: [[2.42, "pair"], [3.08, "bench", { back: 0.52 }]], m: M.leather });
    c.drawUnder({ rails: false }); k.rails(0.35, 5.3, 0.56);
  },
});
