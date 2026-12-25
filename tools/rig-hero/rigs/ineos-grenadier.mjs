// node tools/rig-hero/rigs/ineos-grenadier.mjs : builds client/games/rig-hero/models/ineos-grenadier.glb.
// Ineos Grenadier Station Wagon: a square body with a clamshell bonnet between flat-topped wings, an upright screen,
// round lamps in a black face with the bar grille, the black utility rails along the doors, a contrast roof with its
// safari windows, barn doors split 30/70 at the back with the spare on the wide one and a ladder on the narrow one,
// and steel wheels. Built on the body kit; sizes are Ineos's, the lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 4.7,
  a0 = 1.66,
  a1 = 1.9,
  b0 = 4.56,
  b1 = 4.6;
const wheels = (M) => ({ tw: 0.265, rimR: 0.55, tread: "at", face: "steel", n: 10, dish: 0.45, faceMat: M.wheel, rimMat: M.wheel, cap: M.wheel, lugs: 6 });
await truck("ineos-grenadier", {
  mats: (mat) => ({ wheel: mat("Rim", 0x2a2c2f, 0.5, 0.45), skid: mat("Skid", 0xb9bcbf, 0.8, 0.35) }),
  spareOut: 0.26,
  body: {
    s0: 0.12,
    s1: 4.62,
    plan: curve([[0.12, 0.86], [0.26, 0.905], [0.6, 0.915], [4.4, 0.915], [4.62, 0.9]]),
    shoulder: line([[0.12, 1.19], [a0 - 0.02, 1.225], [a0 + 0.04, 1.3], [L, 1.3]]),
    top: line([[0.12, 1.2], [a0 - 0.02, 1.25], [a0 + 0.04, 1.3], [L, 1.3]]),
    rocker: 0.52,
    waist: 0.75,
    tuck: 0.015,
    tumble: 0.01,
    rs: 0.03,
    crownP: 6,
    lip: 0.09,
  },
  arch: { W: 0.5, H: 0.49, n: 3.2 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.93, crown: 0.03, roofR: 0.06, tumble: 0.07, inset: 0.02, bow: 0.02, backBow: 0, pillars: [[2.84, 0, 0.09, M.black], [3.72, 0, 0.09, M.paint]], pillarW: 0.08, privacy: 2.9 }),
  wheels,
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, rack, topPatch } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.05], [0.05, 0.05], [0.075, 0.012], [0.08, 0]], { n: 40 });
    patch(M.trim, 1.32, 3.6, 0.52, 0.6, { off: 0.01, ny: 2 });
    // clamshell bonnet between the wing tops
    topPatch(M.paint, 0.14, a0 - 0.06, 0.58, (s, x) => 0.03 * (1 - Math.pow(Math.abs(x) / 0.58, 10)), { n: 6, nx: 16 });
    seamTop([[0.14, 0.59], [a0 - 0.06, 0.59]], 0.008);
    S.box(M.black, 0, 1.26, zs(a0 - 0.04), 1.5, 0.03, 0.07, { b: 0.008 });
    // doors, hinges, the utility rails and handles
    seam([[1.6, 0.56], [1.6, 1.29]]);
    seam([[2.82, 0.56], [2.82, 1.29]]);
    seam([[3.66, 0.98], [3.74, 1.29]]);
    seam([[3.66, 0.98], [3.6, 0.62]]);
    for (const s of [2.2, 3.25]) S.box(M.black, flankX(s, 0.9) + 0.012, 0.9, zs(s), 0.02, 0.035, 0.7, { b: 0.008, two: true });
    handles([[2.68, 1.14], [3.56, 1.14]], { m: M.black, w: 0.14, h: 0.045 });
    S.box(M.black, flankX(1.2, 1.02) + 0.004, 1.02, zs(1.2), 0.008, 0.09, 0.24, { two: true });
    S.mirror([flankX(1.8, 1.32) - 0.02, 1.4, zs(1.84)], { w: 0.17, h: 0.22, arm: 0.12, m: M.black });
    S.wiper([-0.25, 1.34, zs(a0 + 0.01)], [-0.5, 1.7, zs(a0 + 0.12)]);
    S.wiper([0.35, 1.34, zs(a0 + 0.01)], [0.1, 1.7, zs(a0 + 0.12)]);
    // the roof: safari windows, rails, the rack's bars
    for (const sx of [-1, 1]) {
      S.box(M.privacy, sx * 0.5, 2.008, zs(2.3), 0.34, 0.01, 0.4, { b: 0.004 });
      S.box(M.black, sx * 0.72, 2.03, zs(3.2), 0.03, 0.035, 2.5, { b: 0.008 });
    }
    for (let i = 0; i < 3; i++) S.box(M.black, 0, 2.055, zs(2.4 + i * 0.8), 1.5, 0.025, 0.05, { b: 0.006 });
    // the face
    const zf = zs(0.12);
    S.box(M.black, 0, 0.99, zf - 0.006, 1.62, 0.34, 0.03, { b: 0.012 });
    S.slats(M.trim, 0, 1.0, zf - 0.03, 0.92, 0.26, 3, { t: 0.02, d: 0.02, tilt: 0 });
    for (const sx of [-1, 1]) {
      S.lampRound(sx * 0.64, 1.02, zf - 0.03, 0.095, { two: false, bezel: M.black, bw: 0.012 });
      S.lampRound(sx * 0.4, 1.02, zf - 0.03, 0.05, { two: false, bezel: M.black, bw: 0.008 });
      S.box(M.amber, sx * 0.78, 0.86, zf - 0.02, 0.06, 0.03, 0.02);
    }
    bumper(M.black, "front", { yb: v.hApp, h: 0.2, depth: 0.14, hw: 0.94, sweep: 0.04, bevel: 0.02 });
    S.box(M.skid, 0, v.hApp + 0.07, zs(0.0), 0.7, 0.1, 0.04, { b: 0.008, rx: 0.5 });
    for (const sx of [-1, 1]) {
      S.ring(M.caliper, sx * 0.42, v.hApp + 0.13, zs(0.03), 0.032, 0.012, { axis: "x", n: 12 });
      S.lampRound(sx * 0.7, v.hApp + 0.11, zs(0.0), 0.035, { two: false, bezel: M.black, bw: 0.006, depth: 0.02 });
    }
    S.box(M.alloy, 0, v.hApp + 0.12, zs(0) - 0.003, 0.34, 0.09, 0.005);
    // the tail: narrow door with the ladder, wide door with the spare, upright lamps
    const zr = zs(4.62);
    S.box(M.paint, 0, 1.0, zr + 0.003, 1.66, 0.7, 0.012, { b: 0.004 });
    S.box(M.black, -0.26, 1.2, zr + 0.01, 0.008, 1.1, 0.008);
    S.box(M.privacy, 0.26, 1.6, zr + 0.006, 0.9, 0.4, 0.008);
    S.box(M.privacy, -0.56, 1.6, zr + 0.006, 0.44, 0.4, 0.008);
    for (const x of [-0.7, -0.44]) S.rod(M.black, [x, 0.7, zr + 0.06], [x, 1.98, zr + 0.06], 0.014);
    for (let i = 0; i < 6; i++) S.rod(M.black, [-0.7, 0.8 + i * 0.22, zr + 0.06], [-0.44, 0.8 + i * 0.22, zr + 0.06], 0.011);
    for (const sx of [-1, 1]) {
      S.lampRound(sx * 0.84, 1.14, zr + 0.012, 0.045, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.tail, lens: false, depth: 0.02 });
      S.lampRound(sx * 0.84, 1.02, zr + 0.012, 0.045, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.amber, lens: false, depth: 0.02 });
      S.lampRound(sx * 0.84, 0.9, zr + 0.012, 0.045, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.tail, lens: false, depth: 0.02 });
    }
    S.spare(wheels(M), [0.3, 1.02, zr + 0.17]);
    S.box(M.black, 0.3, 1.02, zr + 0.04, 0.2, 0.2, 0.08);
    bumper(M.black, "rear", { yb: v.hDep, h: 0.16, depth: 0.1, hw: 0.94, sweep: 0.02, bevel: 0.015 });
    S.box(M.steel, 0, v.hDep + 0.03, zs(L) - 0.02, 0.1, 0.06, 0.1);
    c.drawCabin({ rows: [[2.2, "pair"], [3.1, "bench"]], cargo: [3.8, 4.58, 0.3] });
    c.drawUnder({ exhaust: "left", skid: M.skid });
  },
});
