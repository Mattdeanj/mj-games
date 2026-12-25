// node tools/rig-hero/rigs/willys-mb.mjs : builds client/games/rig-hero/models/willys-mb.glb.
// Willys MB, 1941: the stamped nine-slot grille with its lamps set in, flat wings, a narrow bonnet, the open tub with
// cut-down sides, a folding screen, the spare and a jerrican on the back. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 3.3,
  cowl = 1.2,
  a0 = 1.27;
const wheels = (M) => ({ tw: 0.17, rimR: 0.52, tread: "bar", face: "steel", n: 5, dish: 0.5, faceMat: M.rim, rimMat: M.rim, cap: M.rim, lugs: 5, wall: 0.6 });
await truck("willys-mb", {
  mats: (mat) => ({ paint: mat("Paint", 0x74703c, 0.05, 0.62, { clearcoat: 0.6, clearcoatRoughness: 0.65 }), rim: mat("Rim", 0x6b6736, 0.1, 0.6), canvas: mat("Canvas", 0x4c4a30, 0, 0.95), white: mat("Marking", 0xe8e6da, 0, 0.7), wood: mat("Wood", 0x7a5a36, 0, 0.8) }),
  kinks: [cowl],
  spareOut: 0.3,
  body: {
    s0: 0.2,
    s1: 3.2,
    plan: curve([[0.2, 0.37], [cowl - 0.03, 0.43], [cowl + 0.03, 0.735], [3.1, 0.735], [3.2, 0.72]]),
    shoulder: curve([[0.2, 0.985], [cowl, 0.995], [1.42, 1.0], [1.56, 0.8], [2.0, 0.8], [2.2, 0.99], [3.2, 0.99]]),
    top: curve([[0.2, 1.0], [0.5, 1.02], [cowl, 1.03], [1.3, 1.0], [3.2, 1.0]]),
    rocker: (s) => (s < cowl ? 0.64 : 0.47),
    waist: 0.8,
    tuck: 0.0,
    tumble: 0.0,
    rs: 0.025,
    crownP: 3,
    lip: 0.035,
    open: [[cowl + 0.08, 3.2]],
  },
  arch: { W: 0.43, H: 0.4, n: 2.1, front: { off: true } },
  wheels,
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, wing, edgeX } = c;
    // flat wings, their inner panels and the step plates
    const wt = curve([[0.1, 0.6], [0.16, 0.76], [0.3, 0.845], [0.5, 0.86], [cowl + 0.04, 0.86]]);
    wing(M.paint, { s0: 0.1, s1: cowl + 0.03, xin: 0.35, xout: 0.77, top: wt, R: 0.02, skirt: 0.09 });
    S.box(M.paint, 0.37, 0.72, zs(0.7), 0.012, 0.3, 1.0, { two: true });
    S.lampRound(-0.56, 0.93, zs(0.5), 0.035, { two: false, bezel: M.paint, bw: 0.008, depth: 0.05, lens: false });
    S.rod(M.paint, [-0.56, 0.86, zs(0.52)], [-0.56, 0.93, zs(0.52)], 0.012);
    // the grille: one pressing with nine slots and the two lamp openings
    const zf = zs(0.2),
      slots = seq(9, (i) => rect(-0.2 + i * 0.05, 0.78, 0.03, 0.3, 0.012, 2));
    S.extrude(M.paint, fillet([[-0.46, 0.56], [0.46, 0.56], [0.46, 1.0], [-0.46, 1.0]], 0.03, 3), 0.025, { at: zf - 0.022, bevel: 0.006, holes: [...slots, circle(0.34, 0.86, 0.085, 20).reverse(), circle(-0.34, 0.86, 0.085, 20).reverse()] });
    S.box(M.black, 0, 0.78, zf + 0.02, 0.6, 0.36, 0.01);
    S.lampRound(0.34, 0.86, zf + 0.004, 0.078, { bezel: M.paint, bw: 0.006, depth: 0.04 });
    S.lampRound(0.34, 0.66, zf - 0.02, 0.028, { bezel: M.paint, bw: 0.005, depth: 0.02, glow: M.amber, lens: false });
    bumper(M.paint, "front", { yb: v.hApp, h: 0.1, depth: 0.07, hw: 0.68, sweep: 0, bevel: 0.006, face: 0.03 });
    S.box(M.paint, 0, v.hApp + 0.05, zs(0.035), 0.5, 0.1, 0.07);
    for (const sx of [-1, 1]) S.box(M.paint, sx * 0.32, v.hApp + 0.05, zs(0.14), 0.05, 0.08, 0.16);
    
    // bonnet: hinge down the middle, hold-downs, the star, the blocks the folded screen rests on
    seamTop([[0.22, 0], [cowl - 0.02, 0]], 0.014, M.paint, false);
    for (const s of [0.45]) S.box(M.black, flankX(s, 0.95) + 0.01, 0.93, zs(s), 0.016, 0.09, 0.03, { two: true, b: 0.004 });
    const star = seq(10, (i) => [(i % 2 ? 0.075 : 0.19) * Math.sin((i * PI) / 5), -(i % 2 ? 0.075 : 0.19) * Math.cos((i * PI) / 5)]);
    S.extrude(M.white, star.map(([x, z]) => [x, zs(0.72) + z]), 0.003, { plane: "xz", at: 1.027 });
    for (const sx of [-1, 1]) S.box(M.wood, sx * 0.22, 1.035, zs(0.42), 0.05, 0.03, 0.04);
    // the screen: frame, centre bar, two panes, wipers, and its hinged arms
    const yT = 1.72,
      zw = (y) => zs(a0 + ((y - 1.0) * 0.06) / 0.72);
    for (const sx of [-1, 1]) S.bar(M.paint, [sx * 0.66, 1.0, zw(1.0)], [sx * 0.66, yT, zw(yT)], 0.04, 0.035);
    S.bar(M.paint, [-0.68, yT, zw(yT)], [0.68, yT, zw(yT)], 0.04, 0.035, { up: [0, 1, 0] });
    S.bar(M.paint, [-0.68, 1.03, zw(1.03)], [0.68, 1.03, zw(1.03)], 0.07, 0.04, { up: [0, 1, 0] });
    S.bar(M.paint, [0, 1.03, zw(1.03)], [0, yT, zw(yT)], 0.03, 0.03);
    S.sheet(M.glass, [[[-0.65, 1.06, zw(1.06) + 0.004], [0.65, 1.06, zw(1.06) + 0.004]], [[-0.65, yT - 0.02, zw(yT) + 0.004], [0.65, yT - 0.02, zw(yT) + 0.004]]], { from: [0, 1.3, zs(2)] });
    S.wiper([-0.33, yT - 0.03, zw(yT) - 0.012], [-0.4, 1.36, zw(1.36) - 0.01]);
    S.wiper([0.33, yT - 0.03, zw(yT) - 0.012], [0.26, 1.36, zw(1.36) - 0.01]);
    S.mirror([-0.68, 1.35, zw(1.35)], { w: 0.11, arm: 0.1, m: M.paint, back: M.paint, round: true, two: false });
    // the tub: seats, wheel, levers, the hoops and grab handles
    c.drawCabin({ s0: cowl + 0.08, s1: 3.18, rows: [], dash: false });
    const yf = 0.54;
    S.box(M.paint, 0, 0.86, zs(cowl + 0.1), 1.36, 0.28, 0.05, { b: 0.01 });
    for (const [x, rr] of [[-0.3, 0.05], [-0.18, 0.03], [0.05, 0.03]]) S.disc(M.black, x, 0.9, zs(cowl + 0.13), rr, 0.012, { n: 16 });
    S.steering([-0.33, 1.06, zs(1.66)], { rad: 0.2, tilt: 0.62 });
    for (const sx of [-1, 1]) S.seat(sx * 0.34, yf - 0.02, zs(1.62), { w: 0.46, m: M.canvas, back: 0.4, head: false, rake: 0.12 });
    S.seat(0, yf + 0.06, zs(2.38), { w: 0.92, m: M.canvas, back: 0.36, head: false, bench: true, rake: 0.1 });
    for (const [x, len] of [[0.04, 0.42], [0.1, 0.3], [0.15, 0.26]]) {
      S.rod(M.black, [x, yf, zs(1.62)], [x, yf + len, zs(1.56)], 0.008);
      S.ball(M.black, x, yf + len, zs(1.56), 0.02);
    }
    for (const sx of [-1, 1]) {
      S.tube(M.paint, [[sx * 0.745, 0.99, zs(2.3)], [sx * 0.775, 1.05, zs(2.36)], [sx * 0.775, 1.05, zs(2.52)], [sx * 0.745, 0.99, zs(2.58)]], 0.008, { n: 6 });
      S.box(M.paint, sx * 0.6, 0.86, zs(2.75), 0.3, 0.3, 0.86, { b: 0.02 }); // wheel boxes inside the tub
    }
    // shovel and axe on the driver's side, reflectors, the tail: spare, jerrican, lamps, pintle, bumperettes
    S.rod(M.wood, [-0.752, 0.72, zs(1.3)], [-0.752, 0.72, zs(2.15)], 0.016, { n: 7 });
    S.box(M.steel, -0.752, 0.7, zs(2.22), 0.012, 0.19, 0.2, { b: 0.004 });
    S.rod(M.wood, [-0.752, 0.6, zs(1.36)], [-0.752, 0.6, zs(1.9)], 0.014, { n: 7 });
    S.box(M.steel, -0.752, 0.6, zs(1.33), 0.014, 0.13, 0.08);
    const zr = zs(3.2);
    S.spare(wheels(M), [0.3, 0.9, zr + 0.1]);
    S.box(M.paint, 0.3, 0.9, zr + 0.02, 0.14, 0.14, 0.04);
    S.box(M.paint, -0.36, 0.84, zr + 0.09, 0.34, 0.46, 0.16, { b: 0.025, seg: 3 });
    S.box(M.paint, -0.36, 1.09, zr + 0.09, 0.2, 0.05, 0.05, { b: 0.012 });
    S.box(M.black, -0.36, 0.84, zr + 0.172, 0.2, 0.3, 0.004);
    for (const sx of [-1, 1]) {
      S.lampRound(sx * 0.63, 0.72, zr + 0.012, 0.035, { two: false, dir: 1, bezel: M.paint, bw: 0.006, glow: M.tail, lens: false, depth: 0.03 });
      S.box(M.paint, sx * 0.55, v.hDep + 0.05, zs(L) - 0.05, 0.22, 0.1, 0.1, { b: 0.01 });
    }
    S.box(M.paint, 0, v.hDep + 0.045, zs(L) - 0.06, 1.3, 0.09, 0.07);
    S.box(M.steel, 0, v.hDep + 0.05, zs(L) - 0.02, 0.09, 0.1, 0.1, { b: 0.02 });
    c.drawUnder({ exhaust: "right" });
  },
});
