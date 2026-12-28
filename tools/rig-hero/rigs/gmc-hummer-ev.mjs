// node tools/rig-hero/rigs/gmc-hummer-ev.mjs : builds client/games/rig-hero/models/gmc-hummer-ev.glb.
// GMC Hummer EV pickup, drawn panel by panel (modern.mjs, panels.mjs): wide and square, the nose one black band with six
// light blocks between square lamps, a power dome, squared black arches, a black cab with four lift-out glass panels, sail
// panels running back onto a covered bed, red tow hooks over a tall skid plate.
// Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, curve } from "../truck.mjs";
import { modern, forged, mix, clamp, smooth, seq, rect, fillet, fine, both, UP, FW, BK } from "../modern.mjs";
const { abs } = Math;
const L = 5.51, a0 = 2.0, a1 = 2.32, b0 = 3.92, b1 = 4.02, TAIL = 5.44;
await truck("gmc-hummer-ev", {
  skin: false,
  mats: (mat) => ({
    rim: mat("Rim", 0x1d1f21, 0.7, 0.34), bright: mat("Machined", 0xb9bcbf, 0.88, 0.26), gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.18, { clearcoat: 1, clearcoatRoughness: 0.08 }), seal: mat("Seal", 0x101112, 0, 0.7), plate: mat("Plate", 0xe9e9e2, 0, 0.5),
    silver: mat("Silver", 0xc3c7c8, 0.75, 0.3), hook: mat("Hook", 0xc8201c, 0.2, 0.4), skid: mat("Skid", 0xa2a6a9, 0.75, 0.42), ink: mat("Ink", 0x23262b, 0, 0.5), cover: mat("Cover", 0x1c1e20, 0.3, 0.55),
  }),
  // these lines place the cabin and the underside; the bodywork is drawn below
  body: {
    s0: 0.3, s1: 5.25,
    plan: curve([[0.12, 0.93], [0.24, 1.0], [0.6, 1.02], [5.1, 1.02], [5.34, 1.0], [5.42, 0.97]]),
    shoulder: curve([[0.12, 1.2], [0.5, 1.23], [a0, 1.27], [a0 + 0.3, 1.33], [L, 1.33]]),
    top: curve([[0.12, 1.22], [0.5, 1.24], [a0, 1.27], [a0 + 0.2, 1.31], [L, 1.31]]),
    rocker: 0.6, waist: 0.75, tuck: 0.03, tumble: 0.015, rs: 0.045,
  },
  wellLow: (s) => (s < 0.95 ? 0.86 : s > 4.4 ? 0.77 : 0.54),
  arch: { W: 0.58, H: 0.55, n: 3.6 },
  cab: () => ({ a0, a1, b0, b1, rail: 1.92 }),
  wheels: (M) => ({ tw: 0.31, rimR: 0.53, tread: "mt", dish: 0.14, lip: 0.022, calMat: M.hook, face: forged(M, { n: 6, split: 0.2, w0: 0.24, w1: 0.17, skin: M.bright, lugs: 8, web: 0.35, capR: 0.5 }) }),
  draw(c) {
    const { S, M, v, zs, arches } = c;
    Object.assign(M.paint, { metalness: 0.2, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.1 });
    const CL = 0.745, D0 = 1.7, D1 = 3.06, D2 = 3.645, D3 = 3.88, GUT = 1.915, BL = 1.33, F0 = 0.17, AR = 0.11, LOW = 0.985;
    const hoodY = (s) => 1.25 + 0.045 * smooth(0.1, 1.95, s) + 0.008 * s;
    const k = modern(c, {
      F0, fr: 0.3, fd: 0.062, TAIL, rr: 0.16, rd: 0.05, CL, belt: () => BL, BELT: BL, GUT, inset: 0.014, lean: 0.135, WR: 0.055, v0: 1.16, wingDrop: 0.008, noseDrop: 0.019,
      flank: (s, y) => 1.022 - 0.03 * clamp((0.95 - y) / 0.35) ** 2 - 0.013 * smooth(1.146, 1.152, y) - 0.012 * clamp((y - 1.16) / 0.17) ** 2,
      flare: { d: 0.066, a: 0.055, b: AR },
      hood: { BX: (s) => 0.88 + 0.015 * smooth(0.1, 1.7, s), BF: 0.098, BB: 1.93, y: hoodY, roll: 0.1, rollIn: 0.045, edge: 0.01, crown: 0.014, lead: (x) => 0.075 * (abs(x) / 0.96) ** 4,
        relief: (x, s) => 0.032 * smooth(mix(0.56, 0.66, s / 1.9), mix(0.5, 0.6, s / 1.9), x) * smooth(0.2, 0.42, s) - 0.012 * smooth(0.2, 0.15, x) * smooth(0.3, 0.5, s), gx: [0.13, 0.155, 0.175, 0.2, 0.32, 0.44, 0.5, 0.53, 0.56, 0.59, 0.62, 0.65, 0.68, 0.76], gs: [0.24, 0.28, 0.32, 0.36, 0.4, 0.45, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7, 1.85] },
      scr: { s0: 1.99, s1: 2.32, y0: 1.335, y1: 1.905, w: 0.88, bow: 0.06 }, gg: { gu: [2.4, 2.9, 3.4, 3.8], gv: 0.16 },
    });
    const { panel, gap, letters, side, swollen, glass, glX, archCut, foot, hair, post } = k;
    // ------------------------------------------------------------------ wings, doors, the bed side in one piece
    k.frontWing({ D0, low: LOW }); k.shoulderCap(D0);
    const gv = [0.8, 0.88, 0.96, 1.04, 1.12, 1.144, 1.149, 1.154, 1.2, 1.26, 1.3], top = BL - 0.004, back3 = (d) => [[D2 + d, CL], ...fillet([[D2 + d, CL], [D2 + d, 0.99], [D3 + d, top]], 0.08, 5, true).slice(1, -1), [D3 + d, top]];
    panel(M.paint, fillet([[D0, CL], [D1 - 0.003, CL], [D1 - 0.003, top], [D0, top]], 0.016, 3), side, { gu: [2.1, 2.6], gv, r: 0.004 });
    panel(M.paint, [[D1 + 0.003, CL], ...back3(-0.003), [D1 + 0.003, top]], side, { gu: [3.3, 3.6, 3.75], gv, r: 0.004 });
    const Q1 = TAIL - 0.008, RQ = archCut(1, AR - 0.003, ([s, y]) => y > (s > arches[1].c ? 0.92 : CL + 0.02));
    panel(M.paint, [...back3(0.004), [Q1, top], [Q1, 0.895], [foot(1, 1, 0.895, AR - 0.003), 0.895], ...RQ.slice().reverse(), [foot(1, -1, CL, AR - 0.003), CL]], side, { gu: [3.9, 4.2, 4.6, 5.0, 5.2, 5.28, 5.31, 5.34, 5.37, 5.4, 5.42], gv, r: 0.004 });
    for (const p of [[[D0 - 0.002, CL], [D0 - 0.002, 1.28]], [[D1, CL], [D1, top]], back3(0.0005)]) gap(M.black, p, side, { w: 0.036, deep: 0.014 });
    k.swell(0, M.trim, { lowF: 0.9, lowR: 0.7, s0: F0 + 0.001, n: 60, rim: 0.014 }); k.swell(1, M.trim, { lowF: 0.7, lowR: 0.8, n: 60, rim: 0.014 }); k.lip(M.trim, { w: 0.03, d: 0.006, low: (s) => (s < 0.95 ? 0.88 : s > 4.4 ? 0.78 : 0.62) });
    for (const [i, m] of [[0, M.amber], [1, M.ruby]]) panel(m, rect(arches[i].c, 1.03, 0.09, 0.018, 0.005, 2), swollen, { lift: 0.0165, th: 0.004, r: 0.001, gu: 0.03, gv: 9 });
    // sill cladding with a raised step, the rock rail under it
    const sill = (s, y) => [k.base(s, y) + 0.012 - 0.03 * smooth(0.66, 0.6, y), y, zs(s)]; panel(M.trim, [[1.6, 0.585], [3.74, 0.585], [3.74, CL - 0.004], [1.6, CL - 0.004]], sill, { gu: 0.4, gv: 0.03, th: 0.07, r: 0.012 });
    S.bar(M.black, [1.035, 0.585, zs(1.68)], [1.035, 0.585, zs(3.66)], 0.075, 0.05, { b: 0.012, two: true }); for (const s of [1.9, 2.67, 3.44]) S.box(M.black, 0.88, 0.58, zs(s), 0.26, 0.036, 0.05, { b: 0.008, two: true });
    k.handle(2.9, 1.215, { m: M.black, w: 0.2, h: 0.046 }); k.handle(3.69, 1.215, { m: M.black, w: 0.19, h: 0.046 });
    // the badge on the front door, the charge door behind the cab
    k.sideText([["HUMMER EV", M.ink]], 1.92, 1.235, 0.036, { gapX: 0.005 });
    { const o = fillet([[4.86, 1.17], [5.06, 1.17], [5.06, 1.3], [4.86, 1.3]], 0.02, 4); hair([...o, o[0]], side, 0.006); }
    // ------------------------------------------------------------------ the black glasshouse and the sail panels
    const G0 = BL + 0.004, bk = (y) => mix(4.02, 3.93, clamp((y - BL) / (GUT - BL))), y0 = G0 + 0.012, y1 = 1.862, fr = fine(1.43, GUT, 0.1);
    const frame = [[post(G0) - 0.012, G0], [bk(G0), G0], [bk(GUT), GUT], ...fr.slice().reverse().map((y) => [post(y) - 0.012, y])];
    const dlo = fillet([[post(y0) + 0.06, y0], [3.885, y0], [3.8, y1], [post(y1) + 0.05, y1]], 0.04, 5), w1 = fillet([[post(y0) + 0.12, y0 + 0.014], [D1 - 0.045, y0 + 0.014], [D1 - 0.045, y1 - 0.014], [post(y1) + 0.09, y1 - 0.014]], 0.03, 4), w2 = fillet([[D1 + 0.045, y0 + 0.014], [3.845, y0 + 0.014], [3.768, y1 - 0.014], [D1 + 0.045, y1 - 0.014]], 0.03, 4);
    k.glasshouse({ m: M.gloss, frame, dlo, panes: [[w1, M.glass], [w2, M.privacy]] });
    const bs = fine(post(G0), bk(G0) - 0.05, 0.1); panel(M.seal, [[bs[0], -0.003], [bs.at(-1), -0.003], [bs.at(-1), 0.011], [bs[0], 0.011]], (s, d) => [mix(side(s, BL)[0] - 0.003, glX(s, BL) + 0.005, (d + 0.003) / 0.014), BL + d, zs(s)], { gu: bs, gv: 9, th: 0.004, r: 0.001, out: [1, 1, 0] });
    k.screen({ side: 0.065 }); k.cabBack({ m: M.gloss, s0: 4.018, s1: 3.935, pane: fillet([[-0.72, 1.4], [0.72, 1.4], [0.67, 1.83], [-0.67, 1.83]], 0.05, 5), y0: 1.24, split: 0.3 });
    panel(M.gloss, fillet([[4.0, BL + 0.006], [4.92, BL + 0.006], [4.86, BL + 0.05], [3.965, 1.895], [3.93, 1.895]], 0.02, 3), glass, { gu: 0.1, gv: 0.08, lift: 0.003, th: 0.055, r: 0.012, rs: 3 });
    // the roof: a black frame with four lift-out glass panels, three amber markers
    const RF = 2.332, { top: roofY, XG } = k.lid({ m: M.gloss, R0: RF, R1: 3.945, rise: 0.07, round: 0.045, back: 0.02 }), onRoof = (x, s) => [x, roofY(s, abs(x)), zs(s - 0.06 * (1 - (x / XG) ** 2) * smooth(0.6, 0, s - RF))];
    for (const sx of both) for (const [p, q] of [[2.56, 3.13], [3.21, 3.8]]) panel(M.privacy, fillet([[sx * 0.06, p], [sx * 0.66, p], [sx * 0.66, q], [sx * 0.06, q]], 0.04, 4), onRoof, { two: false, out: UP, lift: 0.007, th: 0.014, r: 0.004, gu: 0.1, gv: 0.07 });
    for (const x of [-0.2, 0, 0.2]) { const p = onRoof(x, 2.45); S.box(M.amber, x, p[1] + 0.004, p[2], 0.075, 0.014, 0.03, { b: 0.005, rx: -0.2 }); }
    S.box(M.black, 0, GUT + 0.02, zs(3.948), 0.42, 0.026, 0.026, { b: 0.008 }); S.box(M.tail, 0, GUT + 0.021, zs(3.963), 0.36, 0.012, 0.005);
    // ------------------------------------------------------------------ the nose
    k.bonnet(); for (const sx of both) { const p = k.bon(0.36, 1.45); panel(M.black, fillet([[sx * 0.24, 1.32], [sx * 0.5, 1.32], [sx * 0.5, 1.56], [sx * 0.24, 1.56]], 0.02, 3), k.bon, { two: false, out: UP, lift: 0.002, th: 0.004, r: 0.001, gu: 0.1, gv: 0.1 }); for (let i = 0; i < 5; i++) S.box(M.trim, sx * 0.37, p[1] + 0.006, zs(1.36 + i * 0.04), 0.23, 0.007, 0.022, { b: 0.003, rx: 0.25 }); }
    const face = (x, y) => [x, y, zs(0.1 + 0.075 * (abs(x) / 0.96) ** 4 + 0.03 * clamp((y - 1.175) / 0.05) ** 2)], fo = { out: FW, gu: 0.06, gv: 0.05 }, mid = { ...fo, two: false }, zf = (x, y, d = 0) => face(x, y)[2] - d, ex = (y) => side(F0 + 0.002, y)[0] - 0.002, B1 = 1.176;
    S.box(M.black, 0, 1.07, zs(0.3), 1.74, 0.26, 0.1); S.box(M.black, 0, 1.0, zs(0.95), 1.2, 0.42, 1.2); S.box(M.black, 0, 0.98, zs(1.7), 1.8, 0.56, 0.08);
    panel(M.paint, [...fine(-0.87, 0.87, 0.1).reverse().map((x) => [x, k.bon(x, 0.1)[1] - 0.002]), [-ex(B1 + 0.004), B1 + 0.004], [ex(B1 + 0.004), B1 + 0.004]], face, { ...mid, th: 0.04, r: 0.003 });
    const LX = 0.812, LY = 1.081, lamp = (w, h, q) => rect(LX, LY, w, h, q, 5);
    panel(M.gloss, [[-ex(LOW), LOW], [ex(LOW), LOW], [ex(B1), B1], [-ex(B1), B1]], face, { ...mid, th: 0.04, r: 0.004, holes: [lamp(0.176, 0.128, 0.02), rect(-LX, LY, 0.176, 0.128, 0.02, 5)] });
    // six light blocks, one letter on each
    "HUMMER".split("").forEach((ch, i) => { const x = (2.5 - i) * 0.218; panel(M.day, rect(x, LY, 0.198, 0.096, 0.012, 3), face, { ...mid, lift: 0.006, th: 0.008, r: 0.003 }); letters(M.ink, ch, [x, LY, zf(x, LY, 0.0065)], { size: 0.062, depth: 0.0012, right: [-1, 0, 0], up: UP }); });
    // each lamp: a bright square ring round two stacked projectors
    panel(M.day, lamp(0.17, 0.122, 0.018), face, { ...fo, gu: 0.03, lift: 0.003, th: 0.006, r: 0.002, holes: [lamp(0.146, 0.098, 0.012)] }); S.box(M.black, LX, LY, zf(LX, LY, -0.055), 0.2, 0.15, 0.02, { two: true });
    for (const x of [LX - 0.035, LX + 0.035]) { S.box(M.steel, x, LY, zf(x, LY, -0.034), 0.064, 0.088, 0.02, { b: 0.008, two: true }); S.ball(M.bowl, x, LY, zf(x, LY, -0.02), 0.026, { sz: 0.6, two: true, n: 16 }); } panel(M.lens, lamp(0.146, 0.098, 0.012), face, { ...fo, th: 0, r: 0, lift: 0.001 });
    panel(M.amber, [[F0 + 0.03, 1.05], [F0 + 0.12, 1.05], [F0 + 0.12, 1.078], [F0 + 0.03, 1.078]], side, { lift: 0.002, th: 0.004, r: 0.001, gu: 0.03, gv: 9 });
    // the bumper: a deep black beam with cut corners, lamps and hooks, over the tall skid plate
    const by = v.hApp + 0.008, low = (x, y) => [x, y, zs(0.045 + 0.18 * (abs(x) / 1.0) ** 5 + 0.05 * clamp((y - 0.955) / 0.03) ** 2 + 0.03 * clamp((0.91 - y) / 0.03) ** 2)], fog = (s) => rect(s * 0.79, 0.93, 0.17, 0.042, 0.01, 3);
    panel(M.trim, fillet([[-0.9, by], [0.9, by], [0.985, by + 0.035], [0.985, LOW - 0.004], [-0.985, LOW - 0.004], [-0.985, by + 0.035]], 0.014, 3), low, { two: false, out: FW, gu: [...fine(0.1, 0.7, 0.1), ...fine(0.74, 0.96, 0.03)].flatMap((x) => [-x, x]), gv: [0.895, 0.905, 0.915, 0.95, 0.96, 0.97], holes: [fog(-1), fog(1)], th: 0.1, r: 0.01, rs: 3 });
    for (const sx of both) { S.box(M.black, sx * 0.79, 0.93, low(0.79, 0.93)[2] + 0.04, 0.2, 0.05, 0.02); for (let i = -1; i < 2; i++) S.box(M.day, sx * 0.79 + i * 0.05, 0.93, low(0.79 + sx * i * 0.05, 0.93)[2] + 0.02, 0.04, 0.026, 0.012, { b: 0.004 }); S.box(M.black, sx * 0.56, 0.93, zs(0.052), 0.085, 0.07, 0.03, { b: 0.01 }); S.ring(M.hook, sx * 0.56, 0.93, zs(0.047), 0.034, 0.012, { axis: "x", n: 20 }); }
    panel(M.trim, [[F0 + 0.02, by + 0.03], [0.26, by + 0.015], [foot(0, -1, 0.9, AR - 0.004), by + 0.015], [foot(0, -1, LOW - 0.004, AR - 0.004), LOW - 0.004], [F0 + 0.02, LOW - 0.004]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.004 });
    S.box(M.gloss, 0, 0.935, zs(0.052), 0.8, 0.05, 0.02, { b: 0.008 }); S.box(M.skid, 0, v.hApp + 0.006, zs(0.1), 0.9, 0.012, 0.14);
    S.sheet(M.skid, seq(9, (i) => { const t = i / 8; return seq(9, (j) => [mix(-0.46, 0.46, j / 8) * (1 - 0.14 * t), 0.884 - 0.3 * t, zs(0.08 + 0.34 * t ** 1.25)]); }), { from: [0, 1.2, zs(0.7)] }); for (let i = -2; i < 3; i++) S.box(M.black, i * 0.14, 0.77, zs(0.184), 0.07, 0.07, 0.012, { b: 0.004, rx: -0.75 });
    k.mirrors({ s: 2.3, y: 1.45, w: 0.23, h: 0.17, out: 0.05, shell: M.gloss });
    // ------------------------------------------------------------------ the covered bed
    const BT = BL + 0.004; S.box(M.gloss, 0, BT - 0.01, zs(4.05), 1.85, 0.02, 0.1, { b: 0.006 }); k.bed({ s0: 4.02, s1: 5.43, y: BT, w: 0.085, cap: M.paint, cover: M.cover, slats: 16 });
    // ------------------------------------------------------------------ the tail
    const tail = (x, y) => [x, y, zs(TAIL - 0.008 * (abs(x) / 0.97) ** 5 + 0.012 * smooth(1.05, 1.0, y) * smooth(0.74, 0.7, abs(x)))], bo = { out: BK, gu: 0.05, gv: 0.06 }, bm = { ...bo, two: false }, GW = 0.765, tx = (y) => side(Q1, y)[0] - 0.003, band = [[-0.62, 1.12], [0.62, 1.12], [0.62, 1.24], [-0.62, 1.24]];
    S.box(M.black, 0, 1.1, zs(TAIL) - 0.09, 1.84, 0.42, 0.02); S.box(M.paint, 0, top + 0.001, zs(5.41), 1.8, 0.012, 0.05, { b: 0.004 });
    panel(M.paint, fillet([[-GW, 0.9], [GW, 0.9], [GW, top + 0.003], [-GW, top + 0.003]], 0.014, 3), tail, { ...bm, gu: 0.1, gv: [0.96, 1.0, 1.02, 1.04, 1.07, 1.1, 1.2, 1.28], th: 0.05, r: 0.006, holes: [fillet(band, 0.016, 3)] });
    panel(M.gloss, fillet(band, 0.016, 3), tail, { ...bm, lift: -0.006, th: 0.02, r: 0.002 }); { let x = -0.42; for (const ch of "HUMMER") { letters(M.silver, ch, [x, 1.18, tail(x, 1.18)[2] - 0.0055], { size: 0.078, depth: 0.005 }); x += 0.168; } } S.box(M.black, 0, 1.268, zs(TAIL) + 0.002, 0.24, 0.02, 0.018, { b: 0.005 });
    S.box(M.ink, 0, 0.98, tail(0, 0.98)[2] + 0.004, 0.31, 0.13, 0.005, { b: 0.002 }); letters(M.silver, "WATTS", [0, 0.98, tail(0, 0.98)[2] + 0.0065], { size: 0.056, depth: 0.001, gapX: 0.003 });
    for (const x of [GW + 0.004, -GW - 0.004]) gap(M.black, [[x, 0.9], [x, top]], tail, { ...bm, w: 0.03, gu: undefined });
    // three light blocks up each corner, in a black housing
    const T0 = 0.955, T1 = 1.3; panel(M.gloss, [[GW + 0.009, T0], [tx(T0), T0], [tx(1.15), 1.15], [tx(T1), T1], [GW + 0.009, T1]], tail, { ...bo, gu: 0.03, lift: 0.004, th: 0.04, r: 0.005 }); for (let i = 0; i < 3; i++) { const y = T0 + 0.06 + i * 0.1125, X = (GW + 0.009 + tx(y)) / 2, w = tx(y) - GW - 0.04; panel(M.tail, rect(X, y, w, 0.094, 0.014, 3), tail, { ...bo, lift: 0.009, th: 0.007, r: 0.003, holes: [rect(X, y, w - 0.05, 0.044, 0.008, 3)] }); panel(i === 1 ? M.reverse || M.lens : M.ruby, rect(X, y, w - 0.05, 0.044, 0.008, 3), tail, { ...bo, lift: 0.0055, th: 0.003, r: 0.001 }); }
    panel(M.paint, [[GW + 0.009, 0.9], [tx(0.9), 0.9], [tx(T0), T0 - 0.004], [GW + 0.009, T0 - 0.004]], tail, { ...bo, gu: 0.03, r: 0.003, th: 0.04 }); panel(M.paint, [[GW + 0.009, T1 + 0.004], [tx(T1), T1 + 0.004], [tx(top), top], [GW + 0.009, top]], tail, { ...bo, gu: 0.03, r: 0.003, th: 0.04 });
    const ry = v.hDep + 0.012, rb = (x, y) => [x, y, zs(L - 0.034 - 0.12 * (abs(x) / 1.0) ** 7 - 0.04 * clamp((0.8 - y) / 0.03) ** 2)], rl = (s) => rect(s * 0.8, 0.85, 0.15, 0.026, 0.006, 2); panel(M.trim, fillet([[-0.9, ry], [0.9, ry], [0.985, ry + 0.045], [0.985, 0.894], [-0.985, 0.894], [-0.985, ry + 0.045]], 0.016, 3), rb, { two: false, out: BK, gu: [...fine(0.1, 0.7, 0.1), ...fine(0.74, 0.96, 0.03)].flatMap((x) => [-x, x]), gv: [0.785, 0.795, 0.81, 0.85], th: 0.14, r: 0.01, rs: 3 });
    panel(M.trim, [[foot(1, 1, 0.8, AR - 0.004), 0.8], [5.24, 0.8], [5.36, 0.84], [5.39, 0.89], [foot(1, 1, 0.89, AR - 0.004), 0.89]], side, { gu: 0.05, gv: 0.08, r: 0.004, lift: 0.004 }); S.box(M.black, 0, 0.897, zs(L - 0.07), 1.3, 0.008, 0.07); for (const sx of both) { panel(M.ruby, rl(sx), rb, { two: false, out: BK, lift: 0.002, th: 0.003, r: 0.001, gu: 0.04, gv: 9 }); S.box(M.black, sx * 0.52, 0.835, zs(L - 0.042), 0.085, 0.07, 0.02, { b: 0.008 }); S.ring(M.hook, sx * 0.52, 0.835, zs(L - 0.046), 0.032, 0.012, { axis: "x", n: 20 }); } S.box(M.black, 0, 0.83, zs(L - 0.036), 0.2, 0.08, 0.012, { b: 0.004 });
    S.box(M.black, 0, v.hDep + 0.008, zs(L - 0.12), 1.3, 0.016, 0.22);
    // ------------------------------------------------------------------ inside and underneath
    c.drawCabin({ s1: 3.98, rows: [[2.5, "pair"], [3.24, "bench", { back: 0.5 }]], m: M.leather });
    c.drawUnder({ rails: false }); k.rails(0.66, 4.95, 0.66);
  },
});
