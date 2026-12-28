// node tools/rig-hero/rigs/ford-f150-raptor-r.mjs : builds client/games/rig-hero/models/ford-f150-raptor-r.glb.
// Ford F-150 Raptor R (2024, on the 37 in tyres), drawn panel by panel (modern.mjs, panels.mjs): the full-width black
// grille with FORD across it and three amber markers, C-shaped lamps wrapped round the corners, the power dome with its
// extractor, wings a hand wider than the cab with a vent behind each front wheel, the belt that drops at the front door,
// a steel bumper over a bright skid plate, an open lined bed, C-shaped tail lamps and twin tailpipes.
// Sizes are Ford's; the shapes between them are drawn by eye, not measured.
import { truck, curve } from "../truck.mjs";
import { modern, forged, mix, clamp, smooth, seq, rect, fillet, circle, grow, fine, mirrorX, arcIn, both, UP, FW, BK, T, PI } from "../modern.mjs";
const { abs, max, min } = Math;
const L = 5.905, a0 = 1.985, a1 = 2.5, b0 = 4.1, b1 = 4.235, bedA = 4.126, bedB = 5.815, TAIL = 5.885;
await truck("ford-f150-raptor-r", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0x34363a, 0.75, 0.34), skid: mat("Skid", 0xb0b3b5, 0.8, 0.36), liner: mat("Liner", 0x1a1b1d, 0, 0.9), grey: mat("Bumper", 0x2c2f33, 0.45, 0.46), orange: mat("CodeOrange", 0xe8590c, 0.1, 0.45),
    gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.18, { clearcoat: 1, clearcoatRoughness: 0.08 }), seal: mat("Seal", 0x101112, 0, 0.7), plate: mat("Plate", 0xe9e9e2, 0, 0.5), badge: mat("Badge", 0x0d2f73, 0.1, 0.3, { clearcoat: 0.8 }), silver: mat("Silver", 0xc3c7c8, 0.75, 0.3), decal: mat("Decal", 0x151617, 0, 0.55),
  }),
  // these lines place the cabin and the underside; the bodywork is drawn below
  body: {
    s0: 0.3, s1: 5.7,
    plan: curve([[0.12, 0.88], [0.26, 0.98], [0.7, 1.025], [1.5, 1.03], [1.9, 1.0], [4.2, 1.0], [4.5, 1.03], [5.6, 1.03], [5.885, 1.015]]),
    shoulder: curve([[0.12, 1.33], [0.5, 1.37], [a0, 1.43], [a0 + 0.3, 1.44], [a0 + 0.6, 1.49], [b1, 1.5], [b1 + 0.12, 1.52], [L, 1.52]]),
    top: () => 1.5, rocker: 0.6, waist: 0.6, tuck: 0.06, tumble: 0.035, rs: 0.05, crownP: 3.2,
  },
  arch: { W: 0.585, H: 0.57, n: 3, rear: { W: 0.53 } },
  cab: () => ({ a0, a1, b0, b1, rail: 1.965 }),
  wheels: (M) => ({ tw: 0.318, rimR: 0.48, tread: "at", dish: 0.3, lip: 0.03, beadlock: true, face: forged(M, { n: 6, split: 0.17, w0: 0.13, w1: 0.12, lugs: 6, web: 0.3 }) }),
  draw(c) {
    const { S, M, v, zs, arches } = c;
    Object.assign(M.paint, { metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.14 });
    const CL = 0.665, D0 = 1.775, D1 = 3.16, D2 = 3.985, CAB = 4.108, GUT = 1.955, dip = (s) => 1.415 + 0.065 * smooth(2.44, 2.64, s);
    const hoodY = (s) => 1.352 + 0.055 * smooth(0.1, 1.9, s) + 0.012 * s;
    const k = modern(c, {
      F0: 0.17, fr: 0.32, fd: 0.09, TAIL, rr: 0.12, rd: 0.04, CL, belt: dip, BELT: 1.415, GUT, inset: 0.02, lean: 0.135, WR: 0.07, v0: 1.24, wingDrop: 0.03, noseDrop: 0.03,
      flank: (s, y) => 1.0 - 0.05 * clamp((0.92 - y) / 0.32) ** 2 - 0.013 * smooth(0.9, 1.0, y) * smooth(1.2, 1.09, y) * smooth(1.7, 2.1, s) - 0.012 * smooth(1.27, 1.31, y) - 0.03 * clamp((y - 1.3) / 0.2) ** 2 + 0.004 * smooth(4.11, 4.12, s),
      flare: [{ d: 0.1, a: 0.055, b: 0.17 }, { d: 0.1, a: 0.055, b: 0.17 }],
      hood: { BX: (s) => 0.845 + 0.035 * smooth(0.1, 1.8, s), BF: 0.095, BB: 1.93, y: hoodY, roll: 0.09, rollIn: 0.03, crown: 0.012, lead: (x) => 0.083 * (abs(x) / 0.95) ** 4,
        relief: (x, s) => { const w = mix(0.44, 0.56, clamp((s - 0.3) / 1.6)); return 0.05 * smooth(w + 0.05, w - 0.03, x) * smooth(0.16, 0.5, s) * smooth(1.93, 1.8, s) - 0.02 * smooth(0.3, 0.26, x) * smooth(0.72, 0.8, s) * smooth(1.24, 1.16, s); },
        gx: [0.2, 0.26, 0.28, 0.3, 0.36, 0.4, 0.43, 0.46, 0.49, 0.52, 0.55, 0.58, 0.61, 0.7], gs: [...fine(0.2, 0.5, 0.05), 0.6, 0.7, 0.74, 0.78, 0.82, 0.95, 1.1, 1.14, 1.18, 1.22, 1.26, 1.4, 1.55, 1.7, 1.8, 1.84, 1.88] },
      scr: { s0: 1.995, s1: 2.51, y0: 1.432, y1: 1.945, w: 0.86, bow: 0.09 }, gg: { gu: [2.4, 2.6, 3.1, 3.6, 4.0], gv: 0.16 },
    });
    const { panel, gap, letters, side, swollen, glass, glX, archCut, foot, hair, post } = k;
    // ------------------------------------------------------------------ wings, doors, cab corner
    const LAMP0 = 1.055, LAMP1 = 1.318, lampS = 0.4; // the lamp's height, and how far it runs back along the wing
    k.frontWing({ D0, low: 0.88, cut: [[0.17, 1.29], [lampS, LAMP1 - 0.028], [lampS - 0.04, LAMP0 - 0.004], [0.17, LAMP0 - 0.004], [0.17, 0.88]] });
    k.shoulderCap(D0);
    const gv = [...fine(0.7, 0.9, 0.05), ...fine(0.92, 1.2, 0.035), 1.26, 1.285, 1.305, 1.33, 1.36, 1.385, 1.41, 1.44], top = (s) => dip(s) - 0.004, lineTop = (a, b) => fine(a, b, 0.06).map((s) => [s, top(s)]);
    panel(M.paint, [[D0, CL], [D1 - 0.003, CL], ...lineTop(D0, D1 - 0.003).reverse()], side, { gu: [2.0, 2.4, 2.5, 2.6, 2.7], gv, r: 0.004 });
    panel(M.paint, [[D1 + 0.003, CL], ...fillet([[3.86, CL], [D2 - 0.003, 0.8], [D2 - 0.003, top(4)]], 0.1, 5, true), [D1 + 0.003, top(4)]], side, { gu: [3.5, 3.8, 3.9], gv, r: 0.004 });
    panel(M.paint, [...fillet([[3.868, CL], [D2 + 0.003, 0.8], [D2 + 0.003, top(4)]], 0.1, 5, true).reverse(), [CAB, CL], [CAB, top(4)]].reverse(), side, { gu: 9, gv, r: 0.004 });
    for (const p of [[[D0 - 0.002, CL], [D0 - 0.002, 1.38]], [[D1, CL], [D1, top(4)]], [[3.864, CL], [D2, 0.81], [D2, top(4)]]]) gap(M.black, p, side, { w: 0.04, deep: 0.014 });
    // ------------------------------------------------------------------ the bed sides: wider than the cab, their own panel
    const RQ = archCut(1, 0.168, ([s, y]) => s > bedA + 0.006 && y > (s > arches[1].c ? 0.76 : 0)), BT = 1.505, tl = [[5.7, 1.0], [5.7, 1.488]], Q1 = TAIL - 0.006;
    panel(M.paint, [[bedA, RQ[0][1] - 0.004], ...RQ, [foot(1, 1, 0.74, 0.168), 0.74], [Q1, 0.74], [Q1, 0.995], [5.735, 0.995], [5.705, 1.03], [5.705, 1.46], [5.735, 1.492], [Q1, 1.492], [Q1, BT], [bedA, BT]], side, { gu: [...fine(4.15, 4.35, 0.05), 4.6, 4.9, 5.1, 5.3, 5.5, 5.68, 5.72, 5.76, 5.8, 5.83, 5.86], gv: [...gv, 1.47, 1.49], r: 0.004 });
    k.swell(0, M.paint, { lowF: 0.885, lowR: CL, s0: 0.171, s1: D0 - 0.004 }); k.swell(1, M.paint, { lowF: CL, lowR: 0.745, s0: bedA });
    k.lip(M.trim, { w: 0.045, d: 0.012, low: 0.6 });
    k.endWall(M.paint, bedA, CL, BT, 0.93, -1); k.endWall(M.black, CAB, CL, 1.47, 0.85, 1); S.box(M.black, 0, 1.0, zs(4.117), 1.86, 0.75, 0.01);
    // sill cladding, running boards with treads
    const sill = (s, y) => { const p = k.base(s, y); return [p + 0.004, y, zs(s)]; }; panel(M.trim, [[1.545, 0.59], [4.1, 0.59], [4.1, CL - 0.004], [1.545, CL - 0.004]], sill, { gu: 0.4, gv: 0.05, th: 0.05, r: 0.006 });
    for (const sx of both) { S.box(M.trim, sx * 1.03, 0.565, zs(2.83), 0.19, 0.045, 2.36, { b: 0.018, seg: 3 }); S.box(M.black, sx * 1.045, 0.589, zs(2.83), 0.125, 0.006, 2.24, {}); for (let i = 0; i < 26; i++) S.box(M.trim, sx * 1.045, 0.592, zs(mix(1.78, 3.88, i / 25)), 0.11, 0.006, 0.03); for (const s of [1.95, 2.83, 3.7]) S.box(M.black, sx * 0.93, 0.58, zs(s), 0.14, 0.04, 0.07, { b: 0.01 }); }
    // handles, the vent behind each front wheel, side markers, bed graphics
    k.handle(2.98, 1.235, { m: M.gloss, w: 0.21, h: 0.05 }); k.handle(3.84, 1.245, { m: M.gloss, w: 0.2, h: 0.05 });
    { const o = fillet([[1.49, 1.2], [1.745, 1.2], [1.745, 1.322], [1.54, 1.322]], 0.012, 3), h = fillet([[1.542, 1.252], [1.732, 1.252], [1.732, 1.31], [1.565, 1.31]], 0.006, 2); panel(M.gloss, o, side, { lift: 0.008, th: 0.01, r: 0.003, holes: [h], gu: 0.1, gv: 0.05 }); panel(M.black, h, side, { lift: 0.0015, th: 0, r: 0, gu: 9, gv: 9 }); for (const y of [1.266, 1.281, 1.296]) { const p = side(1.65, y); S.box(M.trim, p[0] + 0.004, y, p[2], 0.006, 0.006, 0.16, { two: true }); }
      for (const sx of both) { const p = side(1.62, 1.225); letters(M.silver, "RAPTOR", [sx * (p[0] + 0.0085), 1.226, zs(1.63) + sx * 0.02], { size: 0.022, depth: 0.0015, gapX: 0.004, right: [0, 0, -sx] }); letters(M.orange, "R", [sx * (p[0] + 0.0085), 1.226, zs(1.63) - sx * 0.075], { size: 0.022, depth: 0.0015, right: [0, 0, -sx] }); } }
    panel(M.amber, rect(1.0, 1.085, 0.085, 0.018, 0.005, 2), swollen, { lift: 0.0025, th: 0.003, r: 0.001, gu: 0.03, gv: 9 }); panel(M.tail, rect(4.7, 1.085, 0.085, 0.018, 0.005, 2), swollen, { lift: 0.0025, th: 0.003, r: 0.001, gu: 0.03, gv: 9 });
    k.sideText([["RAPTOR", M.decal]], 5.2, 1.385, 0.105, { gapX: 0.022, depth: 0.0025, off: -0.0005 });
    // ------------------------------------------------------------------ the glasshouse: painted frame, black pillar between the doors
    const G0 = (s) => dip(s) + 0.004, CR = (y) => mix(4.1, 4.03, (y - 1.48) / (GUT - 1.48)), y1 = 1.885, bot = (a, b, d) => fine(a, b, 0.05).map((s) => [s, G0(s) + d]);
    const frame = [...bot(post(1.42) - 0.012, CR(1.48), 0), [CR(GUT), GUT], ...fine(1.43, GUT, 0.1).reverse().map((y) => [post(y) - 0.012, y])];
    const dlo = fillet([...bot(post(1.45) + 0.06, 3.96, 0.022).map((p, i, a) => [...p, i === 0 || i === a.length - 1 ? 0.03 : 0]), [3.9, y1, 0.04], [post(y1) + 0.055, y1, 0.05]], 0, 4);
    const w1 = fillet([...bot(post(1.45) + 0.155, D1 - 0.045, 0.036).map((p, i, a) => [...p, i === 0 || i === a.length - 1 ? 0.02 : 0]), [D1 - 0.045, y1 - 0.013, 0.02], [post(y1) + 0.095, y1 - 0.013, 0.03]], 0, 4), w2 = fillet([[D1 + 0.045, G0(4) + 0.036], [3.92, G0(4) + 0.036], [3.868, y1 - 0.013], [D1 + 0.045, y1 - 0.013]], 0.022, 4);
    k.glasshouse({ frame, dlo, panes: [[w1, M.glass], [w2, M.privacy]] });
    hair([[D1, G0(4)], [D1, y1 + 0.02]]); hair([[post(y1) + 0.03, y1 + 0.03], [3.93, y1 + 0.03], [D2 + 0.002, y1 - 0.06], [D2 + 0.002, G0(4)]]); hair([[post(1.45) + 0.02, G0(2)], [post(y1) + 0.03, y1 + 0.03]]);
    const bs = fine(post(1.42), CR(1.48) - 0.004, 0.1); panel(M.seal, [...bs.map((s) => [s, -0.003]), ...bs.map((s) => [s, 0.011]).reverse()], (s, d) => [mix(side(s, dip(s))[0] - 0.003, glX(s, dip(s)) + 0.005, (d + 0.003) / 0.014), dip(s) + d, zs(s)], { gu: bs, gv: 9, th: 0.004, r: 0.001, out: [1, 1, 0] });
    k.screen(); k.cabBack({ s0: 4.104, s1: 4.036, pane: fillet([[-0.68, 1.55], [0.68, 1.55], [0.64, 1.895], [-0.64, 1.895]], 0.05, 5), split: 0.26, y0: 1.3 });
    const { roof, top: roofY } = k.lid({ R0: 2.525, R1: 4.045, rise: 0.082, round: 0.052, back: 0.03 });
    for (const sx of both) S.box(M.paint, sx * 0.42, roofY(3.2, 0.42) + 0.001, zs(3.25), 0.05, 0.008, 1.25, { b: 0.003 });
    S.ball(M.gloss, 0, roofY(3.85, 0) + 0.004, zs(3.82), 0.06, { sy: 0.5, sz: 1.6 }); S.box(M.black, 0, GUT + 0.028, zs(4.045), 0.5, 0.036, 0.03, { b: 0.008 }); S.box(M.tail, 0, GUT + 0.03, zs(4.062), 0.26, 0.018, 0.006); for (const x of [-0.18, 0.18]) S.box(M.bowl, x, GUT + 0.03, zs(4.062), 0.08, 0.018, 0.006);
    for (const x of [-0.13, 0, 0.13]) S.box(M.amber, x, roofY(2.62, 0.05) - 0.004, zs(2.52), 0.07, 0.012, 0.03, { b: 0.005 });
    // ------------------------------------------------------------------ the bonnet and its extractor
    k.bonnet(); panel(M.gloss, fillet([[-0.255, 0.8], [0.255, 0.8], [0.255, 1.16], [-0.255, 1.16]], 0.02, 3), k.bon, { two: false, out: UP, lift: 0.002, th: 0.004, r: 0.001, gu: 0.12, gv: 0.12 });
    for (let i = 0; i < 7; i++) for (const x of [-0.125, 0.125]) { const s = 0.835 + i * 0.048, p = k.bon(x, s); S.box(M.black, x, p[1] + 0.009, p[2], 0.225, 0.004, 0.04, { rx: -0.35, b: 0 }); }
    // ------------------------------------------------------------------ the face
    const face = (x, y) => [x, y, zs(0.1 + 0.083 * (abs(x) / 0.95) ** 4 + 0.05 * max(0, y - 1.22))], fo = { out: FW, gu: 0.06, gv: 0.08 }, mid = { ...fo, two: false }, at = (x, y, d = 0) => { const p = face(x, y); return [x, y, p[2] - d]; };
    S.box(M.black, 0, 1.05, zs(0.32), 1.75, 0.44, 0.1); S.box(M.black, 0, 1.0, zs(0.95), 1.3, 0.62, 1.2); S.box(M.black, 0, 1.0, zs(1.76), 1.84, 0.7, 0.1);
    const GX = 0.715, GY0 = 0.885, GY1 = 1.322; // the grille
    const holeU = fillet([[-0.655, 1.205], [0.655, 1.205], [0.665, 1.262], [-0.665, 1.262]], 0.012, 3), holeL = fillet([[-0.6, 0.915], [0.6, 0.915], [0.645, 1.05], [-0.645, 1.05]], 0.02, 3);
    panel(M.trim, fillet([[-GX + 0.03, GY0], [GX - 0.03, GY0], [GX, 1.05], [GX + 0.025, GY1], [-GX - 0.025, GY1], [-GX, 1.05]], 0.012, 3), face, { ...mid, holes: [holeU, holeL], lift: 0.014, th: 0.05, r: 0.008, rs: 3 });
    k.grid(face, -0.66, 0.66, 0.905, 1.06, 46, 8, { d: 0.028, slant: 0.02 }); k.grid(face, -0.66, 0.66, 1.2, 1.265, 46, 4, { d: 0.02, slant: 0.01 }); S.box(M.trim, 0, 0.985, at(0, 1)[2] + 0.01, 1.2, 0.03, 0.03, { b: 0.008 });
    const bar = (x, y) => { const p = face(x, y); return [x, y, p[2] - 0.026 + 0.012 * ((y - 1.128) / 0.07) ** 2]; }; panel(M.trim, fillet([[-0.68, 1.06], [0.68, 1.06], [0.69, 1.196], [-0.69, 1.196]], 0.014, 3), bar, { ...mid, gv: 0.025, th: 0.03, r: 0.006 });
    { const w = 0.105, gx = [[-0.36, "F"], [-0.12, "O"], [0.12, "R"], [0.36, "D"]]; for (const [x, ch] of gx) letters(M.silver, ch, [-x, 1.128, bar(x, 1.128)[2] + 0.001], { size: w, depth: 0.006, right: [-1, 0, 0] }); }
    for (const i of [-1, 0, 1]) { S.box(M.black, i * 0.12, 1.293, at(0, 1.293)[2] - 0.013, 0.085, 0.024, 0.02, { b: 0.006 }); S.box(M.amber, i * 0.12, 1.293, at(0, 1.293)[2] - 0.022, 0.07, 0.014, 0.01, { b: 0.004 }); }
    // lamps: a black unit round the corner, the daylight running lamp a C in it, two projectors inside
    const LX0 = 0.75, ex = (y) => side(0.172, y)[0] - 0.002, unit = fillet([[LX0 - 0.012, LAMP0], [ex(LAMP0), LAMP0], [ex(LAMP1), LAMP1 - 0.022], [LX0 + 0.012, LAMP1]], 0.008, 3);
    const well = fillet([[LX0 + 0.02, LAMP0 + 0.05], [0.875, LAMP0 + 0.05], [0.875, LAMP1 - 0.075], [LX0 + 0.028, LAMP1 - 0.07]], 0.012, 3);
    panel(M.gloss, unit, face, { ...fo, gu: 0.03, holes: [well], lift: 0.004, th: 0.05, r: 0.004 });
    panel(M.gloss, fillet([[0.172, LAMP0], [lampS - 0.045, LAMP0], [lampS - 0.006, LAMP1 - 0.034], [0.172, 1.286]], 0.006, 2), k.wing, { out: [1, 0.5, 0], gu: 0.03, gv: 0.012, lift: 0.002, th: 0.03, r: 0.003 });
    { const zz = at(0.82, 1.18)[2]; S.box(M.black, 0.815, 1.18, zz + 0.045, 0.16, 0.18, 0.02, { two: true }); for (const y of [1.152, 1.212]) { S.lathe(M.bowl, [[0.026, zz + 0.0], [0.022, zz + 0.025], [0, zz + 0.034]], { axis: "z", n: 20, x: 0.823, y, two: true, face: "in" }); S.ball(M.bowl, 0.823, y, zz + 0.014, 0.022, { sz: 0.6, two: true, n: 14 }); S.box(M.steel, 0.823, y, zz + 0.012, 0.09, 0.05, 0.012, { b: 0.006, two: true }); } panel(M.lens, well, face, { ...fo, lift: 0.002, th: 0, r: 0 }); }
    const day = (pts, w = 0.017) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)); for (let j = 0; j < n; j++) { const p = at(mix(a[0], b[0], j / n), mix(a[1], b[1], j / n), 0.006), q = at(mix(a[0], b[0], (j + 1) / n), mix(a[1], b[1], (j + 1) / n), 0.006); S.bar(M.day, p, q, abs(a[1] - b[1]) > abs(a[0] - b[0]) ? w : 0.008, abs(a[1] - b[1]) > abs(a[0] - b[0]) ? 0.008 : w, { two: true, bev: 0 }); } } };
    day([[LX0 + 0.01, LAMP1 - 0.034], [0.918, LAMP1 - 0.04], [0.918, LAMP0 + 0.024], [LX0 + 0.004, LAMP0 + 0.024]]);
    panel(M.amber, fillet([[0.215, 1.1], [0.325, 1.1], [0.331, 1.13], [0.215, 1.13]], 0.006, 2), side, { lift: 0.004, th: 0.004, r: 0.001, gu: 0.03, gv: 9 });
    panel(M.paint, fillet([[0.722, 0.888], [side(0.172, 0.89)[0] - 0.002, 0.888], [side(0.172, 1.05)[0] - 0.002, LAMP0 - 0.006], [0.745, LAMP0 - 0.006]], 0.004, 2), face, { ...fo, gu: 0.03, th: 0.05, r: 0.004 });
    // the bumper: a wide steel bar, its ends turned back, over a black lower face and the bright skid plate
    const bmp = (x, y) => [x, y, zs(0.014 + 0.2 * (abs(x) / 1.06) ** 5 + 0.05 * clamp((y - 0.8) / 0.09) ** 2 + 0.06 * clamp((0.7 - y) / 0.12) ** 2)], bg = { two: false, out: FW, gu: [...fine(0.1, 0.8, 0.1), ...fine(0.84, 1.05, 0.035)].flatMap((x) => [-x, x]), gv: [0.6, 0.63, 0.66, 0.69, 0.8, 0.83, 0.86] };
    const fog = fillet([[0.63, 0.7], [0.86, 0.7], [0.88, 0.782], [0.63, 0.782]], 0.02, 4);
    panel(M.grey, fillet([[-1.0, 0.63], [-0.6, 0.63], [-0.54, 0.69], [0.54, 0.69], [0.6, 0.63], [1.0, 0.63], [1.06, 0.72], [1.06, 0.885], [-1.06, 0.885], [-1.06, 0.72]], 0.03, 4), bmp, { ...bg, holes: [fog, mirrorX(fog)], th: 0.09, r: 0.012, rs: 3 });
    S.box(M.black, 0, 0.878, zs(0.14), 1.5, 0.014, 0.17); for (const sx of both) { const p = bmp(0.75, 0.74); S.box(M.black, sx * 0.75, 0.741, p[2] + 0.06, 0.26, 0.1, 0.03); for (const x of [0.69, 0.75, 0.81]) { S.disc(M.bowl, sx * x, 0.741, p[2] + 0.034, 0.024, 0.012, { n: 18 }); S.disc(M.day, sx * x, 0.741, p[2] + 0.027, 0.014, 0.004, { n: 14 }); } S.box(M.lens, sx * 0.75, 0.741, p[2] + 0.022, 0.21, 0.065, 0.004, { ry: -sx * 0.06 }); }
    S.box(M.black, 0, 0.785, bmp(0, 0.75)[2] - 0.002, 0.62, 0.012, 0.01); S.box(M.plate, 0, 0.785, bmp(0, 0.78)[2] - 0.006, 0.31, 0.155, 0.005, { b: 0.002 }); letters(M.badge, "720 HP", [0, 0.785, bmp(0, 0.78)[2] - 0.009], { size: 0.055, depth: 0.001, gapX: 0.003, right: [-1, 0, 0] });
    for (const sx of both) { S.box(M.black, sx * 0.47, 0.655, zs(0.05), 0.1, 0.1, 0.07, { b: 0.012 }); S.ring(M.orange, sx * 0.47, 0.652, zs(0.005), 0.034, 0.012, { axis: "x", n: 22 }); }
    S.sheet(M.skid, seq(7, (i) => { const t = i / 6; return seq(9, (j) => { const x = mix(-0.41, 0.41, j / 8); return [x * (1 - 0.12 * t), 0.69 - 0.14 * t, zs(0.035 + 0.1 * t * t)]; }); }), { from: [0, 1, zs(0.5)] }); for (const x of [-0.26, -0.13, 0, 0.13, 0.26]) S.box(M.black, x, 0.63, zs(0.047), 0.07, 0.045, 0.012, { b: 0.008, rx: 0.45 });
    S.box(M.skid, 0, v.hApp + 0.006, zs(0.14), 0.74, 0.012, 0.24); S.box(M.black, 0, 0.72, zs(0.17), 1.8, 0.24, 0.12, { b: 0.02 });
    // the lower corners behind the bumper
    panel(M.trim, [[0.175, 0.66], [0.36, 0.63], [foot(0, -1, 0.86, 0.02), 0.876], [0.175, 0.876]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.002 });
    k.mirrors({ s: 2.27, y: 1.585, w: 0.215, h: 0.225, out: 0.075, shell: M.gloss });
    // ------------------------------------------------------------------ the bed
    k.bed({ s0: bedA + 0.03, s1: bedB, y: BT + 0.003, w: 0.085, floor: 1.0 }); S.box(M.trim, 0, BT - 0.004, zs(bedA + 0.014), 1.86, 0.012, 0.034);
    // ------------------------------------------------------------------ the tail
    const back = (x, y) => [x, y, zs(TAIL - 0.01 * (abs(x) / 1.0) ** 6)], bo = { out: BK, gu: 0.055, gv: 0.06 }, bm = { ...bo, two: false }, GW = 0.8, zr = zs(TAIL), tx = (y) => side(TAIL - 0.008, y)[0] - 0.003;
    const press = (x, y) => { const p = back(x, y), k = smooth(0.7, 0.67, abs(x)) * smooth(1.105, 1.125, y) * smooth(1.385, 1.365, y); return [p[0], p[1], p[2] - 0.012 * k]; };
    panel(M.paint, fillet([[-GW, 0.83], [GW, 0.83], [GW, 1.472], [-GW, 1.472]], 0.016, 3), press, { ...bm, gu: [...fine(0, 0.64, 0.16), 0.67, 0.68, 0.69, 0.7, 0.76].flatMap((x) => [-x, x]), gv: [0.9, 1.0, 1.105, 1.112, 1.118, 1.125, 1.2, 1.3, 1.365, 1.372, 1.378, 1.385, 1.44], th: 0.05, r: 0.006 });
    panel(M.gloss, fillet([[-0.665, 1.13], [0.665, 1.13], [0.665, 1.36], [-0.665, 1.36]], 0.01, 2), press, { ...bm, lift: 0.002, th: 0.003, r: 0.001 }); for (const [i, ch] of [..."FORD"].entries()) letters(M.silver, ch, [(i - 1.5) * 0.27, 1.246, press(0, 1.25)[2] + 0.002], { size: 0.13, depth: 0.004 });
    S.box(M.trim, 0, 1.494, zr - 0.02, 2 * GW + 0.01, 0.034, 0.09, { b: 0.012, seg: 3 }); S.box(M.black, 0, 1.425, zr + 0.001, 0.2, 0.05, 0.008, { b: 0.004 }); S.box(M.trim, 0, 1.43, zr + 0.01, 0.17, 0.026, 0.016, { b: 0.006 }); S.box(M.liner, 0, 1.24, zs(bedB) + 0.006, 1.7, 0.48, 0.012);
    for (const x of [GW + 0.003, -GW - 0.003]) gap(M.black, [[x, 0.83], [x, 1.48]], back, { ...bm, w: 0.035, gu: undefined });
    // the corner posts and the lamps wrapped round them
    const tw = fillet([[GW + 0.008, 0.998], [tx(1.1), 0.998], ...[1.1, 1.2, 1.3, 1.4].map((y) => [tx(y), y]), [tx(1.47), 1.49], [GW + 0.008, 1.49]], 0.004, 2);
    panel(M.paint, [[GW + 0.008, 0.83], [tx(0.83), 0.83], [tx(0.99), 0.992], [GW + 0.008, 0.992]], back, { ...bo, r: 0.004, th: 0.04 }); S.box(M.black, 0.9, 1.15, zr - 0.06, 0.16, 0.66, 0.03, { two: true });
    panel(M.gloss, tw, back, { ...bo, r: 0.004, th: 0.04, lift: 0.002 }); panel(M.gloss, fillet([[5.71, 1.032], [5.738, 1.0], [TAIL - 0.006, 1.0], [TAIL - 0.006, 1.488], [5.738, 1.488], [5.71, 1.458]], 0.004, 2), side, { gu: 0.02, gv: 0.06, r: 0.003, lift: 0.003 });
    { const o = { ...bo, lift: 0.006, th: 0.005, r: 0.002 }, a = GW + 0.028, e = tx(1.2) - 0.02; const C = fillet([[a, 1.055], [e, 1.055], [e, 1.44], [a, 1.44], [a, 1.395], [e - 0.05, 1.395], [e - 0.05, 1.1], [a, 1.1]], 0.006, 2); panel(M.tail, C, back, o); panel(M.ruby, fillet([[a, 1.11], [e - 0.06, 1.11], [e - 0.06, 1.205], [a, 1.205]], 0.006, 2), back, o); panel(M.ruby, fillet([[a, 1.292], [e - 0.06, 1.292], [e - 0.06, 1.385], [a, 1.385]], 0.006, 2), back, o); panel(M.bowl, fillet([[a, 1.213], [e - 0.06, 1.213], [e - 0.06, 1.284], [a, 1.284]], 0.006, 2), back, { ...o, lift: 0.004 }); panel(M.tail, fillet([[5.735, 1.055], [TAIL - 0.026, 1.055], [TAIL - 0.026, 1.44], [5.735, 1.44]], 0.01, 3), side, { gu: 0.02, gv: 0.06, lift: 0.009, th: 0.008, r: 0.002, holes: [rect(5.794, 1.247, 0.07, 0.27, 0.01, 3)] }); }
    // the rear bumper with its corner steps, tailpipes, hitch and hooks
    const rb = (x, y) => [x, y, zs(L - 0.13 * (abs(x) / 1.04) ** 7 - 0.05 * clamp((0.63 - y) / 0.1) ** 2)], pipe = rect(0.73, 0.618, 0.17, 0.12, 0.05, 5);
    panel(M.grey, fillet([[-1.0, 0.535], [1.0, 0.535], [1.045, 0.6], [1.045, 0.805], [0.62, 0.805], [0.56, 0.775], [-0.56, 0.775], [-0.62, 0.805], [-1.045, 0.805], [-1.045, 0.6]], 0.02, 3), rb, { two: false, out: BK, gu: [...fine(0.1, 0.8, 0.1), ...fine(0.84, 1.03, 0.035)].flatMap((x) => [-x, x]), gv: [0.56, 0.59, 0.62, 0.7], holes: [pipe, mirrorX(pipe), rect(0, 0.7, 0.36, 0.1, 0.012, 3)], th: 0.16, r: 0.012, rs: 3 });
    S.box(M.trim, 0, 0.778, zs(L - 0.065), 1.12, 0.008, 0.13); for (let i = 0; i < 9; i++) S.box(M.black, mix(-0.48, 0.48, i / 8), 0.783, zs(L - 0.065), 0.07, 0.004, 0.09); for (const sx of both) { S.box(M.black, sx * 0.83, 0.808, zs(L - 0.075), 0.3, 0.006, 0.1); S.box(M.black, sx * 0.73, 0.6, zs(L - 0.13), 0.22, 0.15, 0.02); S.lathe(M.black, [[0.047, zs(L - 0.2)], [0.054, zs(L - 0.2)], [0.055, zs(L + 0.002)], [0.05, zs(L + 0.006)], [0.047, zs(L)], [0.046, zs(L - 0.18)]], { axis: "z", n: 28, x: sx * 0.73, y: 0.618 }); S.box(M.black, sx * 0.4, v.hDep + 0.035, zs(L - 0.06), 0.05, 0.06, 0.08); S.ring(M.orange, sx * 0.4, v.hDep + 0.03, zs(L - 0.012), 0.03, 0.011, { axis: "x", n: 20 }); panel(M.ruby, rect(sx * 0.9, 0.72, 0.13, 0.03, 0.006, 2), rb, { two: false, out: BK, lift: 0.002, th: 0.003, r: 0.001, gu: 0.04, gv: 9 }); }
    S.box(M.black, 0, 0.7, zs(L - 0.03), 0.37, 0.11, 0.01); S.box(M.plate, 0, 0.7, zs(L - 0.022), 0.31, 0.09, 0.005); letters(M.badge, "720 HP", [0, 0.7, zs(L - 0.019)], { size: 0.05, depth: 0.001, gapX: 0.003 }); S.box(M.black, 0, 0.585, zs(L - 0.05), 0.085, 0.085, 0.11, { b: 0.008 }); S.box(M.cabin, 0, 0.585, zs(L + 0.006), 0.055, 0.055, 0.004);
    S.box(M.black, 0, v.hDep + 0.008, zs(L - 0.1), 1.5, 0.016, 0.16);
    // ------------------------------------------------------------------ inside and underneath
    c.drawCabin({ s1: 4.07, rows: [[2.62, "pair"], [3.3, "bench", { back: 0.52 }]], m: M.leather });
    c.drawUnder({ exhaust: null, skid: M.skid, rails: false }); k.rails(0.4, 5.6, 0.6);
    panel(M.trim, [[foot(1, 1, 0.62, 0.03), 0.62], [5.79, 0.62], [5.79, 0.745], [foot(1, 1, 0.745, 0.03), 0.745]], side, { gu: 0.1, gv: 0.1, r: 0.004, lift: -0.012 });
    for (const sx of both) S.tube(M.steel, [[sx * 0.22, 0.56, zs(1.6)], [sx * 0.42, 0.54, zs(2.4)], [sx * 0.42, 0.56, zs(3.7)], [sx * 0.46, 0.8, zs(4.5)], [sx * 0.55, 0.8, zs(4.95)], [sx * 0.7, 0.62, zs(5.4)], [sx * 0.73, 0.618, zs(5.75)]], 0.04, { n: 10, seg: 34 }); S.box(M.steel, 0, 0.6, zs(5.2), 0.9, 0.17, 0.26, { b: 0.06, seg: 3 });
  },
});
