// node tools/rig-hero/rigs/toyota-trd-pro.mjs : builds client/games/rig-hero/models/toyota-trd-pro.glb.
// Toyota 4Runner TRD Pro (2025), drawn panel by panel (modern.mjs, panels.mjs): a tall black grille with the TOYOTA bar and
// a light bar under it, slim lamps wrapped round the corners, the scooped bonnet, black over-fenders on squared arches, the
// forward-leaning painted pillar with dark glass that wraps round the back, a rack, and a black panel between the tail lamps.
// Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, curve } from "../truck.mjs";
import { modern, forged, mix, clamp, smooth, seq, rect, fillet, fine, mirrorX, both, UP, FW, BK } from "../modern.mjs";
const { abs, max } = Math;
const L = 4.95, a0 = 1.92, a1 = 2.42, b0 = 4.58, b1 = 4.78, TAIL = 4.86;
await truck("toyota-trd-pro", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0x2a2b2d, 0.7, 0.36), skid: mat("Skid", 0xaeb1b4, 0.8, 0.36), gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.18, { clearcoat: 1, clearcoatRoughness: 0.08 }), seal: mat("Seal", 0x101112, 0, 0.7), plate: mat("Plate", 0xe9e9e2, 0, 0.5),
    silver: mat("Silver", 0xc3c7c8, 0.75, 0.3), red: mat("BadgeRed", 0xc4161c, 0.1, 0.35), ink: mat("Ink", 0x23262b, 0, 0.5),
  }),
  // these lines place the cabin and the underside; the bodywork is drawn below
  body: {
    s0: 0.3, s1: 4.7,
    plan: curve([[0.12, 0.8], [0.26, 0.9], [0.7, 0.935], [1.5, 0.945], [4.1, 0.945], [4.65, 0.92], [4.84, 0.84]]),
    shoulder: curve([[0.12, 1.07], [0.5, 1.1], [a0, 1.16], [a0 + 0.5, 1.2], [3.6, 1.21], [4.2, 1.27], [L, 1.27]]),
    top: () => 1.2, rocker: 0.47, waist: 0.55, tuck: 0.06, tumble: 0.03, rs: 0.045,
  },
  arch: { W: 0.515, H: 0.5, n: 3 },
  cab: () => ({ a0, a1, b0, b1, rail: 1.77 }),
  wheels: (M) => ({ tw: 0.275, rimR: 0.55, tread: "at", dish: 0.2, lip: 0.026, face: forged(M, { n: 6, split: 0.2, w0: 0.14, w1: 0.12, lugs: 6, web: 0.24, ring: M.red }) }),
  draw(c) {
    const { S, M, v, zs, arches } = c;
    Object.assign(M.paint, { metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 });
    const CL = 0.585, D0 = 1.665, D1 = 2.965, D2 = 3.83, GUT = 1.765, BL = 1.185, F0 = 0.165;
    const hoodY = (s) => 1.112 + 0.05 * smooth(0.1, 1.9, s) + 0.011 * s;
    const k = modern(c, {
      F0, fr: 0.32, fd: 0.105, TAIL, rr: 0.26, rd: 0.09, CL, belt: () => BL, BELT: BL, GUT, inset: 0.016, lean: 0.135, WR: 0.075, v0: 1.05, wingDrop: 0.022, noseDrop: 0.035,
      flank: (s, y) => 0.95 - 0.045 * clamp((0.8 - y) / 0.3) ** 2 - 0.014 * smooth(0.78, 0.86, y) * smooth(1.04, 0.95, y) * smooth(1.5, 1.8, s) * smooth(3.4, 3.1, s) - 0.012 * smooth(1.03, 1.07, y) - 0.03 * clamp((y - 1.06) / 0.14) ** 2 + 0.018 * smooth(3.2, 3.8, s) * smooth(1.08, 0.98, y),
      flare: { d: 0.045, a: 0.068, b: 0.092 },
      hood: { BX: (s) => 0.8 + 0.03 * smooth(0.1, 1.8, s), BF: 0.09, BB: 1.85, y: hoodY, roll: 0.1, rollIn: 0.055, crown: 0.022, lead: (x) => 0.092 * (abs(x) / 0.9) ** 4,
        relief: (x, s) => { const w = mix(0.36, 0.48, clamp((s - 0.3) / 1.5)); return 0.034 * smooth(w + 0.04, w - 0.03, x) * smooth(0.2, 0.55, s) * smooth(1.85, 1.7, s) - 0.012 * smooth(0.62, 0.66, x) * smooth(0.74, 0.7, x) * smooth(0.3, 0.6, s); },
        gx: [0.18, 0.24, 0.3, 0.34, 0.37, 0.4, 0.43, 0.46, 0.49, 0.52, 0.58, 0.62, 0.64, 0.66, 0.69, 0.72], gs: [...fine(0.24, 0.6, 0.05), ...fine(0.7, 1.7, 0.12), 1.74, 1.78, 1.82] },
      scr: { s0: 1.925, s1: 2.44, y0: 1.2, y1: 1.755, w: 0.82, bow: 0.085 }, gg: { gu: [2.4, 2.9, 3.4, 3.8, 4.1, 4.3, 4.45, 4.55, 4.62, 4.68, 4.73, 4.77], gv: 0.16 },
    });
    const { panel, gap, letters, side, swollen, glass, glX, archCut, foot, hair, post } = k, AR = 0.092;
    // ------------------------------------------------------------------ wings, doors, rear quarter
    const LA0 = 0.968, LA1 = 1.075;
    k.frontWing({ D0, low: 0.84, cut: [[F0, LA1 + 0.004], [0.36, LA1 - 0.022], [0.33, LA0 - 0.004], [F0, LA0 - 0.004], [F0, 0.84]] });
    k.shoulderCap(D0);
    const gv = [...fine(0.6, 0.76, 0.04), ...fine(0.78, 1.12, 0.028), 1.14, 1.16], top = BL - 0.004;
    panel(M.paint, fillet([[D0, CL], [D1 - 0.003, CL], [D1 - 0.003, top], [D0, top]], 0.014, 3), side, { gu: [1.8, 2.2, 2.6], gv, r: 0.004 });
    const RD = [[foot(1, -1, CL, AR + 0.004), CL], ...archCut(1, AR + 0.004, ([s, y]) => s < D2 - 0.003 && y > CL + 0.02)];
    panel(M.paint, fillet([[D1 + 0.003, CL, 0.014], ...RD, [D2, RD.at(-1)[1] + 0.002], [D2, top, 0.01], [D1 + 0.003, top, 0.014]], 0, 3), side, { gu: [3.2, 3.4, 3.6], gv, r: 0.004 });
    const Q1 = TAIL - 0.012, RQ = archCut(1, AR - 0.004, ([s, y]) => s > D2 + 0.006 && y > 0.76), TL0 = 1.0, TL1 = 1.15, ts = 4.58;
    panel(M.paint, [[D2 + 0.006, RQ[0][1] - 0.002], ...RQ, [foot(1, 1, 0.735, AR - 0.004), 0.735], [Q1, 0.735], [Q1, TL0 - 0.004], [ts + 0.05, TL0 - 0.004], [ts, TL1 + 0.004], [Q1, TL1 + 0.004], [Q1, top], [D2 + 0.006, top]], side, { gu: [...fine(3.9, 4.5, 0.12), ...fine(4.58, 4.84, 0.03)], gv, r: 0.003 });
    for (const p of [[[D0 - 0.002, CL], [D0 - 0.002, 1.15]], [[D1, CL], [D1, top]], [[D2 + 0.003, 1.0], [D2 + 0.003, top]], [...RD, [D2, 1.0]].filter((_, i) => i % 3 === 0)]) gap(M.black, p, side, { w: 0.036, deep: 0.014 });
    // black over-fenders with a step round their edge, the sill cladding
    const ds = [-0.004, 0.012, 0.03, 0.05, 0.062, 0.07, 0.078, 0.086, 0.092, 0.0935];
    k.swell(0, M.trim, { lowF: 0.8, lowR: 0.5, s0: F0 + 0.001, rim: 0.012, ds }); k.swell(1, M.trim, { lowF: 0.5, lowR: 0.72, rim: 0.012, ds }); k.lip(M.black, { w: 0.02, d: 0.004, low: (s) => (s < 0.9 ? 0.8 : s > 4 ? 0.72 : 0.5) });
    const sill = (s, y) => [k.base(s, y) + 0.012, y, zs(s)]; panel(M.trim, [[1.47, 0.455], [3.22, 0.455], [3.22, CL - 0.004], [1.47, CL - 0.004]], sill, { gu: 0.4, gv: 0.04, th: 0.06, r: 0.008 });
    for (const sx of both) { S.tube(M.black, [[sx * 0.8, 0.46, zs(1.62)], [sx * 0.96, 0.445, zs(1.72)], [sx * 0.975, 0.445, zs(2.3)], [sx * 0.975, 0.445, zs(2.95)], [sx * 0.8, 0.46, zs(3.08)]], 0.03, { n: 10, seg: 26 }); for (const s of [2.05, 2.6]) S.rod(M.black, [sx * 0.7, 0.46, zs(s)], [sx * 0.95, 0.447, zs(s)], 0.02); }
    k.handle(2.8, 1.078, { w: 0.19 }); k.handle(3.69, 1.085, { w: 0.18 });
    panel(M.amber, rect(0.9, 0.955, 0.07, 0.018, 0.005, 2), swollen, { lift: 0.0025, th: 0.003, r: 0.001, gu: 0.03, gv: 9 });
    k.sideText([["TRD ", M.ink], ["PRO", M.red]], 1.545, 1.055, 0.03);
    // ------------------------------------------------------------------ the glasshouse
    const G0 = BL + 0.004, bk = (y) => mix(4.8, 4.615, (y - BL) / (GUT - BL)), y0 = G0 + 0.02, y1 = 1.7, fr = fine(1.3, GUT, 0.1);
    const frame = [[post(G0) - 0.012, G0], [3.93, G0], ...fillet([[3.93, G0], [3.82, y1], [4.4, y1]], 0.04, 4, true).slice(1), [bk(y1), y1], [bk(GUT), GUT], ...fr.slice().reverse().map((y) => [post(y) - 0.012, y])];
    const dlo = fillet([[post(y0) + 0.07, y0], [3.72, y0], [3.62, y1], [post(y1) + 0.055, y1]], 0.03, 4), dlo2 = fillet([[3.934, G0, 0], [bk(G0), G0, 0], [bk(y1), y1 - 0.004, 0], [3.824, y1 - 0.004]], 0.04, 4);
    const w1 = fillet([[post(y0) + 0.14, y0 + 0.012], [D1 - 0.045, y0 + 0.012], [D1 - 0.045, y1 - 0.012], [post(y1) + 0.09, y1 - 0.012]], 0.022, 4), w2 = fillet([[D1 + 0.045, y0 + 0.012], [3.685, y0 + 0.012], [3.592, y1 - 0.012], [D1 + 0.045, y1 - 0.012]], 0.022, 4), w3 = fillet([[3.965, y0 + 0.014], [4.69, y0 + 0.014], [4.55, y1 - 0.014], [3.855, y1 - 0.014]], 0.025, 4);
    k.glasshouse({ frame, dlo, panes: [[w1, M.glass], [w2, M.privacy]] });
    { const gg = { gu: 0.12, gv: 0.12 }; panel(M.gloss, dlo2, glass, { ...gg, holes: [w3], lift: -0.002, th: 0.02, r: 0.002, back: M.cabin }); panel(M.privacy, w3, glass, { ...gg, th: 0, r: 0, lift: -0.006 }); k.band(M.seal, w3, glass, 0.006, 0.002, { ...gg, lift: 0, r: 0.001, th: 0.006 }); }
    hair([[D1, G0], [D1, y1 + 0.02]]); hair([[post(y1) + 0.03, y1 + 0.028], [3.655, y1 + 0.028], [D2 - 0.045, G0]]); hair([[post(y0) + 0.028, G0], [post(y1) + 0.03, y1 + 0.028]]);
    const bs = fine(post(G0), bk(G0) - 0.01, 0.1); panel(M.seal, [[bs[0], -0.003], [bs.at(-1), -0.003], [bs.at(-1), 0.011], [bs[0], 0.011]], (s, d) => [mix(side(s, BL)[0] - 0.003, glX(s, BL) + 0.005, (d + 0.003) / 0.014), BL + d, zs(s)], { gu: bs, gv: 9, th: 0.004, r: 0.001, out: [1, 1, 0] });
    k.screen(); const R1 = 4.66, { top: roofY } = k.lid({ R1, R0: 2.45, rise: 0.078, round: 0.05, back: 0.02 });
    // the rack: two rails on feet, cross bars and a slatted floor
    const ry = 1.905, rx = 0.62, r0 = 2.62, r1 = 4.42; for (const sx of both) { S.box(M.black, sx * rx, ry, zs((r0 + r1) / 2), 0.036, 0.055, r1 - r0, { b: 0.012, seg: 2 }); for (const s of [2.78, 3.5, 4.26]) { S.box(M.trim, sx * rx, (ry + roofY(s, rx)) / 2, zs(s), 0.04, ry - roofY(s, rx) + 0.03, 0.12, { b: 0.012 }); S.disc(M.steel, sx * (rx + 0.02), ry - 0.02, zs(s), 0.009, 0.006, { axis: "x", n: 6 }); } }
    for (const s of [r0, r1]) S.box(M.black, 0, ry, zs(s), 2 * rx + 0.03, 0.05, 0.036, { b: 0.01 }); for (let i = 0; i < 12; i++) S.box(M.black, 0, ry + 0.01, zs(mix(r0 + 0.12, r1 - 0.12, i / 11)), 2 * rx, 0.02, 0.055, { b: 0.004 }); S.ball(M.gloss, 0, roofY(4.52, 0) + 0.004, zs(4.52), 0.055, { sy: 0.5, sz: 1.6 });
    // ------------------------------------------------------------------ the bonnet, its scoop
    k.bonnet(); { const y = (s) => k.bon(0, s)[1], sc = (x, s) => { const p = k.bon(x, s); return [x, p[1] + 0.034 * smooth(0.245, 0.19, abs(x)) * smooth(1.0, 0.62, s), p[2]]; };
      panel(M.gloss, fillet([[-0.24, 0.5], [0.24, 0.5], [0.2, 1.0], [-0.2, 1.0]], 0.02, 3), sc, { two: false, out: UP, lift: 0.002, th: 0.03, r: 0.004, gu: 0.04, gv: 0.06 }); S.box(M.black, 0, y(0.5) + 0.014, zs(0.497), 0.37, 0.022, 0.008); for (const x of [-0.12, 0, 0.12]) S.box(M.trim, x, y(0.5) + 0.014, zs(0.492), 0.008, 0.022, 0.008); }
    // ------------------------------------------------------------------ the face
    const face = (x, y) => [x, y, zs(0.095 + 0.092 * (abs(x) / 0.9) ** 4 + 0.05 * max(0, y - 0.98))], fo = { out: FW, gu: 0.06, gv: 0.08 }, mid = { ...fo, two: false }, at = (x, y, d = 0) => { const p = face(x, y); return [x, y, p[2] - d]; };
    S.box(M.black, 0, 0.84, zs(0.3), 1.55, 0.44, 0.1); S.box(M.black, 0, 0.8, zs(0.9), 1.2, 0.5, 1.1); S.box(M.black, 0, 0.82, zs(1.66), 1.66, 0.62, 0.08);
    const g1 = fillet([[-0.585, 0.965], [0.585, 0.965], [0.6, 1.055], [-0.6, 1.055]], 0.014, 3), g2 = fillet([[-0.5, 0.72], [0.5, 0.72], [0.565, 0.9], [-0.565, 0.9]], 0.02, 3), ex = (y) => side(F0 + 0.002, y)[0] - 0.002;
    panel(M.trim, fillet([[-0.56, 0.69], [0.56, 0.69], [0.625, 0.95], [0.655, 1.085], [-0.655, 1.085], [-0.625, 0.95]], 0.014, 3), face, { ...mid, holes: [g1, g2], lift: 0.014, th: 0.05, r: 0.008, rs: 3 });
    k.grid(face, -0.59, 0.59, 0.96, 1.06, 40, 6, { d: 0.022, slant: 0.01 }); k.grid(face, -0.55, 0.55, 0.715, 0.905, 38, 10, { d: 0.026, slant: 0.02 });
    // TOYOTA across the upper opening; the light bar in the band under it
    { let x = 0.4; for (const ch of "TOYOTA") { letters(M.silver, ch, [x, 1.01, at(0, 1.01)[2] - 0.008], { size: 0.075, depth: 0.012, right: [-1, 0, 0] }); x -= 0.16; } }
    S.box(M.gloss, 0, 0.932, at(0, 0.93)[2] - 0.016, 0.72, 0.042, 0.03, { b: 0.01, seg: 2 }); S.box(M.bowl, 0, 0.932, at(0, 0.93)[2] - 0.03, 0.67, 0.026, 0.006); for (let i = 0; i < 16; i++) S.box(M.day, mix(-0.31, 0.31, i / 15), 0.932, at(0, 0.93)[2] - 0.034, 0.03, 0.02, 0.005, { b: 0.002 }); S.box(M.lens, 0, 0.932, at(0, 0.93)[2] - 0.039, 0.69, 0.03, 0.003);
    // slim lamps wrapped round the corner: a bright brow over three cells
    const well = fillet([[0.69, LA0 + 0.012], [ex(1.0) - 0.02, LA0 + 0.012], [ex(1.05) - 0.022, LA1 - 0.02], [0.69, LA1 - 0.016]], 0.008, 2);
    panel(M.gloss, fillet([[0.668, LA0], [ex(LA0), LA0], [ex(LA1), LA1 - 0.004], [0.675, LA1 + 0.004]], 0.006, 2), face, { ...fo, gu: 0.03, holes: [well], lift: 0.005, th: 0.05, r: 0.004 }); panel(M.gloss, fillet([[F0 + 0.002, LA0], [0.326, LA0], [0.354, LA1 - 0.026], [F0 + 0.002, LA1]], 0.005, 2), side, { gu: 0.03, gv: 0.05, lift: 0.002, th: 0.03, r: 0.003 });
    for (const x of [0.715, 0.765, 0.81]) { const p = at(x, 1.005); S.box(M.black, x, 1.005, p[2] + 0.045, 0.05, 0.055, 0.02, { two: true }); S.box(M.bowl, x, 1.005, p[2] + 0.03, 0.036, 0.034, 0.02, { two: true, b: 0.005 }); S.ball(M.bowl, x, 1.005, p[2] + 0.02, 0.014, { two: true, n: 12 }); } for (let i = 0; i < 4; i++) S.bar(M.day, at(mix(0.692, 0.842, i / 4), 1.044, -0.004), at(mix(0.692, 0.842, (i + 1) / 4), 1.044, -0.004), 0.008, 0.013, { two: true, bev: 0, up: UP }); S.bar(M.day, at(0.694, 0.985, -0.004), at(0.694, 1.044, -0.004), 0.01, 0.008, { two: true, bev: 0 }); panel(M.lens, well, face, { ...fo, th: 0, r: 0, lift: 0.002 });
    panel(M.amber, fillet([[0.215, 0.995], [0.31, 0.995], [0.318, 1.02], [0.215, 1.02]], 0.004, 2), side, { lift: 0.004, th: 0.004, r: 0.001, gu: 0.03, gv: 9 });
    // the painted corner between lamp and bumper, the black bumper with its fog lamps and the skid plate
    panel(M.paint, fillet([[0.575, 0.846], [ex(0.85), 0.846], [ex(0.96), LA0 - 0.006], [0.642, LA0 - 0.006], [0.61, 0.88]], 0.006, 2), face, { ...fo, gu: 0.03, th: 0.05, r: 0.004, lift: 0.002 });
    const low = (x, y) => [x, y, zs(0.02 + 0.2 * (abs(x) / 0.93) ** 5 + 0.05 * clamp((y - 0.78) / 0.09) ** 2 + 0.05 * clamp((0.6 - y) / 0.08) ** 2)], fog = fillet([[0.63, 0.62], [0.78, 0.62], [0.8, 0.76], [0.66, 0.76]], 0.02, 3), lg = { two: false, out: FW, gu: [...fine(0.1, 0.7, 0.1), ...fine(0.74, 0.92, 0.03)].flatMap((x) => [-x, x]), gv: [0.55, 0.58, 0.61, 0.7, 0.78, 0.81, 0.84] };
    panel(M.trim, fillet([[-0.9, 0.56], [-0.5, 0.545], [-0.44, 0.6], [0.44, 0.6], [0.5, 0.545], [0.9, 0.56], [0.94, 0.65], [0.935, 0.85], [0.59, 0.85], [0.53, 0.7], [-0.53, 0.7], [-0.59, 0.85], [-0.935, 0.85], [-0.94, 0.65]], 0.02, 3), low, { ...lg, holes: [fog, mirrorX(fog)], th: 0.09, r: 0.01, rs: 3 });
    for (const sx of both) { const p = low(0.72, 0.69); S.box(M.black, sx * 0.72, 0.69, p[2] + 0.06, 0.2, 0.17, 0.03); S.box(M.bowl, sx * 0.725, 0.705, p[2] + 0.034, 0.085, 0.05, 0.02, { b: 0.006 }); S.box(M.day, sx * 0.725, 0.705, p[2] + 0.024, 0.06, 0.02, 0.006); S.box(M.red, sx * 0.44, 0.585, zs(0.05), 0.03, 0.07, 0.07, { b: 0.012 }); S.ring(M.red, sx * 0.44, 0.575, zs(0.01), 0.03, 0.01, { axis: "x", n: 20 }); }
    S.box(M.black, 0, 0.655, zs(0.09), 1.0, 0.12, 0.04); S.box(M.plate, 0, 0.77, at(0, 0.77)[2] - 0.022, 0.31, 0.13, 0.005, { b: 0.002 }); letters(M.ink, "4 RUN", [0, 0.77, at(0, 0.77)[2] - 0.0245], { size: 0.056, depth: 0.001, gapX: 0.003, right: [-1, 0, 0] });
    S.sheet(M.skid, seq(7, (i) => { const t = i / 6; return seq(9, (j) => { const x = mix(-0.4, 0.4, j / 8); return [x * (1 - 0.12 * t), 0.665 - 0.135 * t, zs(0.03 + 0.1 * t * t)]; }); }), { from: [0, 1, zs(0.5)] }); S.box(M.skid, 0, v.hApp + 0.006, zs(0.14), 0.7, 0.012, 0.24);
    panel(M.trim, [[F0 + 0.02, 0.58], [0.34, 0.56], [foot(0, -1, 0.82, 0.02), 0.842], [F0 + 0.004, 0.842]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.002 });
    k.mirrors({ s: 2.1, y: 1.285, w: 0.205, h: 0.145, out: 0.045, shell: M.gloss });
    // ------------------------------------------------------------------ the tail: a hatch with a drop window under a spoiler
    const back = (x, y) => [x, y, zs(TAIL - 0.016 * (abs(x) / 0.92) ** 5)], bo = { out: BK, gu: 0.05, gv: 0.06 }, bm = { ...bo, two: false }, GW = 0.715, zr = zs(TAIL), tx = (y) => side(Q1, y)[0] - 0.003;
    const bw = (x, y) => [x, y, zs(bk(y) + 0.035 - 0.07 * (abs(x) / 0.85) ** 4)], wx = (y) => glX(4.6, y) - 0.035, wo = { two: false, out: BK, gu: 0.1, gv: 0.12 };
    const win = fillet([[-wx(1.27) + 0.06, 1.262], [wx(1.27) - 0.06, 1.262], [wx(1.7) - 0.05, 1.7], [-wx(1.7) + 0.05, 1.7]], 0.04, 5); panel(M.gloss, [[-wx(G0), G0 + 0.02], [wx(G0), G0 + 0.02], [wx(GUT), GUT], [-wx(GUT), GUT]], bw, { ...wo, holes: [win], th: 0.03, r: 0.008, back: M.cabin }); panel(M.privacy, win, bw, { ...wo, th: 0, r: 0, lift: -0.003 }); k.band(M.seal, win, bw, 0.008, 0.002, { ...wo, lift: 0.002, r: 0.001 });
    for (const sx of both) S.sheet(M.gloss, fine(G0, GUT, 0.12).map((y) => { const p = glass(bk(y) - 0.012, y), q = bw(wx(y) - 0.004, y); return [[sx * p[0], p[1], p[2]], [sx * mix(p[0], q[0], 0.35), y, mix(p[2], q[2], 0.72)], [sx * q[0], q[1], q[2]]]; }), { from: [0, 1.4, zs(3)] });
    // the shelf where the glass meets the painted tail
    S.sheet(M.gloss, [seq(17, (i) => { const x = mix(-0.85, 0.85, i / 16), p = bw(x, G0 + 0.02); return [x, G0 + 0.02, p[2] - 0.02]; }), seq(17, (i) => { const x = mix(-0.85, 0.85, i / 16), p = back(x, 1.18); return [x, 1.181, p[2] - 0.004]; })], { from: [0, 0.5, zs(4.6)] });
    panel(M.paint, fillet([[-GW, 0.775], [GW, 0.775], [GW, 1.18], [-GW, 1.18]], 0.012, 3), (x, y) => { const p = back(x, y); return [x, y, p[2] - 0.022 * smooth(0.6, 0.56, abs(x)) * smooth(0.79, 0.81, y) * smooth(0.965, 0.945, y)]; }, { ...bm, gu: [...fine(0, 0.5, 0.1), 0.55, 0.565, 0.58, 0.595, 0.61, 0.66].flatMap((x) => [-x, x]), gv: [0.79, 0.797, 0.804, 0.811, 0.87, 0.945, 0.952, 0.959, 0.966, 1.05, 1.12], th: 0.05, r: 0.005 });
    panel(M.gloss, fillet([[-GW + 0.004, TL0], [GW - 0.004, TL0], [GW - 0.004, TL1], [-GW + 0.004, TL1]], 0.006, 2), back, { ...bm, lift: 0.008, th: 0.008, r: 0.003 }); { let x = -0.36; for (const ch of "4RUNNER") { letters(M.silver, ch, [x, 1.075, back(x, 1.07)[2] + 0.008], { size: 0.07, depth: 0.005 }); x += 0.12; } }
    letters(M.silver, "TRD", [0.41, 0.985, back(0.4, 0.98)[2] + 0.0005], { size: 0.028, depth: 0.003, gapX: 0.002 }); letters(M.red, "PRO", [0.5, 0.985, back(0.5, 0.98)[2] + 0.0005], { size: 0.028, depth: 0.003, gapX: 0.002 });
    S.box(M.plate, 0, 0.878, back(0, 0.88)[2] + 0.026, 0.31, 0.13, 0.005, { b: 0.002 }); letters(M.ink, "4 RUN", [0, 0.878, back(0, 0.88)[2] + 0.0285], { size: 0.056, depth: 0.001, gapX: 0.003 }); S.box(M.black, 0, 0.965, back(0, 0.96)[2] + 0.012, 0.4, 0.024, 0.04, { b: 0.008 });
    for (const x of [GW + 0.003, -GW - 0.003]) gap(M.black, [[x, 0.78], [x, 1.18]], back, { ...bm, w: 0.03, gu: undefined });
    // painted corners, lamps wrapped round them: two bright hooks in a dark red lens
    panel(M.paint, [[GW + 0.008, 0.735], [tx(0.735), 0.735], [tx(0.85), 0.85], [tx(TL0), TL0 - 0.006], [GW + 0.008, TL0 - 0.006]], back, { ...bo, gu: 0.03, r: 0.004, th: 0.04 }); panel(M.paint, [[GW + 0.008, TL1 + 0.006], [tx(TL1), TL1 + 0.006], [tx(1.18), 1.18], [GW + 0.008, 1.18]], back, { ...bo, gu: 0.03, r: 0.002, th: 0.04 });
    panel(M.ruby, [[GW + 0.008, TL0], [tx(TL0), TL0], [tx(TL1), TL1], [GW + 0.008, TL1]], back, { ...bo, gu: 0.03, r: 0.004, th: 0.04, lift: 0.008 }); panel(M.ruby, fillet([[ts + 0.055, TL0], [Q1, TL0, 0], [Q1, TL1, 0], [ts + 0.008, TL1]], 0.008, 2), side, { gu: 0.02, gv: 0.05, r: 0.003, th: 0.03, lift: 0.006 });
    for (const y of [TL0 + 0.03, TL1 - 0.03]) { panel(M.tail, rect(4.735, y, 0.17, 0.018, 0.006, 2), side, { gu: 0.02, gv: 9, lift: 0.0085, th: 0.006, r: 0.001 }); panel(M.tail, [[GW + 0.02, y - 0.009], [tx(y) - 0.02, y - 0.009], [tx(y) - 0.02, y + 0.009], [GW + 0.02, y + 0.009]], back, { ...bo, gu: 0.02, lift: 0.0105, th: 0.004, r: 0.001 }); } panel(M.bowl, rect(GW + 0.05, 1.075, 0.05, 0.026, 0.004, 2), back, { ...bo, lift: 0.0105, th: 0.004, r: 0.001 });
    // the spoiler with the high lamp, the black bumper, its step, the skid
    panel(M.paint, fillet([[-0.735, 4.52], [0.735, 4.52], [0.735, 4.775], [-0.735, 4.775]], 0.02, 3), (x, s) => { const u = clamp((s - 4.52) / 0.255), k2 = (x / 0.735) ** 2; return [x, roofY(4.6, abs(x)) + 0.012 - 0.012 * u - 0.008 * k2 * u, zs(s - 0.05 * k2 * k2 * u)]; }, { two: false, out: UP, gu: 0.1, gv: 0.06, th: 0.03, r: 0.006 }); S.box(M.gloss, 0, 1.785, zs(4.68), 1.36, 0.04, 0.1, { b: 0.012 }); S.box(M.tail, 0, 1.795, zs(4.752), 0.36, 0.014, 0.008);
    const rb = (x, y) => [x, y, zs(L - 0.005 - 0.17 * (abs(x) / 0.95) ** 7 - 0.07 * clamp((0.62 - y) / 0.13) ** 2)]; panel(M.trim, fillet([[-0.88, 0.5], [0.88, 0.5], [0.935, 0.6], [0.935, 0.765], [-0.935, 0.765], [-0.935, 0.6]], 0.02, 3), rb, { two: false, out: BK, gu: [...fine(0.1, 0.7, 0.1), ...fine(0.74, 0.92, 0.03)].flatMap((x) => [-x, x]), gv: [0.52, 0.55, 0.58, 0.62, 0.7], th: 0.16, r: 0.012, rs: 3 });
    panel(M.trim, [[foot(1, 1, 0.56, 0.05), 0.56], [4.76, 0.56], [4.76, 0.738], [foot(1, 1, 0.738, 0.05), 0.738]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.002 }); S.box(M.black, 0, 0.768, zs(L - 0.07), 1.3, 0.008, 0.11); for (let i = 0; i < 10; i++) S.box(M.trim, mix(-0.55, 0.55, i / 9), 0.773, zs(L - 0.07), 0.08, 0.004, 0.08);
    for (const sx of both) { panel(M.ruby, rect(sx * 0.76, 0.69, 0.14, 0.028, 0.006, 2), rb, { two: false, out: BK, lift: 0.002, th: 0.003, r: 0.001, gu: 0.04, gv: 9 }); S.ring(M.red, sx * 0.42, 0.545, zs(L - 0.03), 0.026, 0.009, { axis: "x", n: 20 }); } S.box(M.skid, 0, 0.56, zs(L - 0.012), 0.56, 0.07, 0.014, { b: 0.006, rx: -0.45 }); S.box(M.black, 0, v.hDep + 0.008, zs(L - 0.1), 1.3, 0.016, 0.16);
    S.disc(M.black, 0, 1.722, zs(bk(1.72) + 0.045), 0.02, 0.03, { n: 14 }); S.bar(M.black, [0, 1.72, zs(bk(1.72) + 0.06)], [-0.42, 1.69, zs(bk(1.69) + 0.046)], 0.012, 0.018, { bev: 0 });
    // ------------------------------------------------------------------ inside and underneath
    c.drawCabin({ s1: 4.76, rows: [[2.45, "pair"], [3.32, "bench"]], cargo: [4.05, 4.74, 0.32] });
    c.drawUnder({ exhaust: null, skid: M.skid, rails: false }); k.rails(0.35, 4.7, 0.53, 0.5);
    S.tube(M.steel, [[0.2, 0.44, zs(1.5)], [0.4, 0.45, zs(2.3)], [0.42, 0.47, zs(3.1)], [0.46, 0.68, zs(3.75)], [0.52, 0.56, zs(4.25)], [0.6, 0.53, zs(4.72)]], 0.03, { n: 10, seg: 30 }); S.box(M.steel, 0.46, 0.55, zs(4.35), 0.22, 0.14, 0.42, { b: 0.05, seg: 3 }); S.disc(M.chrome, 0.605, 0.527, zs(4.76), 0.036, 0.1, { n: 18 });
  },
});
