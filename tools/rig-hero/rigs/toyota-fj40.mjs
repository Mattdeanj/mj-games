// node tools/rig-hero/rigs/toyota-fj40.mjs : builds client/games/rig-hero/models/toyota-fj40.glb.
// Toyota FJ40 Land Cruiser: a narrow bonnet between separate rounded wings with the signals on top, the white
// bezel round the grille and lamps, an upright screen, a white roof cap over body-colour sides with the curved
// corner windows, and the spare on the back doors. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 3.84,
  a0 = 1.44,
  a1 = 1.53,
  b0 = 3.7,
  b1 = 3.73,
  cowl = 1.34;
const steelWheel = (M) => ({ tw: 0.22, rimR: 0.5, tread: "at", face: "steel", n: 6, dish: 0.6, faceMat: M.wheel, rimMat: M.wheel, cap: M.chrome, lugs: 6, pitches: 28 });
await truck("toyota-fj40", {
  mats: (mat) => ({ wheel: mat("Rim", 0xdcdad2, 0.3, 0.4, { clearcoat: 0.5 }), bezel: mat("Bezel", 0xeceae3, 0.1, 0.35, { clearcoat: 0.8 }) }),
  kinks: [cowl],
  spareOut: 0.2,
  body: {
    s0: 0.16,
    s1: 3.76,
    plan: curve([[0.16, 0.43], [cowl - 0.03, 0.5], [cowl + 0.03, 0.8], [3.5, 0.8], [3.76, 0.785]]),
    shoulder: curve([[0.16, 1.04], [cowl, 1.1], [a0, 1.17], [L, 1.17]]),
    top: curve([[0.16, 1.07], [0.4, 1.105], [cowl, 1.14], [a0, 1.17], [L, 1.17]]),
    rocker: (s) => (s < cowl ? 0.66 : 0.5),
    waist: 0.6,
    tuck: 0.02,
    tumble: 0.012,
    rs: 0.04,
    crownP: 2.6,
  },
  arch: { W: 0.48, H: 0.47, n: 2.2, front: { off: true } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.845, crown: 0.03, roofR: 0.055, tumble: 0.05, inset: 0.012, bow: 0.0, pillars: [[2.4, 0, 0.07, M.paint], [3.12, 0, 0.06, M.paint]], pillarW: 0.07, backBow: 0 }),
  wheels: steelWheel,
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, wing, handles } = c;
    // the wings, their inner valances, the apron under the grille and the running-board steps
    const wingTop = curve([[0.1, 0.62], [0.2, 0.78], [0.42, 0.9], [0.75, 0.945], [cowl + 0.05, 0.945]]);
    wing(M.paint, { s0: 0.1, s1: cowl + 0.04, xin: 0.42, xout: 0.825, top: wingTop, R: 0.07, skirt: 0.07 });
    S.box(M.paint, 0, 0.72, zs(0.2), 0.9, 0.2, 0.04, { b: 0.015 });
    S.box(M.black, 0.47, 0.7, zs(0.75), 0.02, 0.4, 1.1, { two: true });
    for (const sx of [-1, 1]) {
      S.ball(M.amber, sx * 0.66, wingTop(0.36) + 0.025, zs(0.36), 0.04, { sy: 0.7 });
      S.disc(M.chrome, sx * 0.66, wingTop(0.36) + 0.006, zs(0.36), 0.045, 0.02, { axis: "y", n: 16 });
    }
    S.box(M.black, 0.8, 0.44, zs(1.95), 0.16, 0.03, 0.9, { b: 0.01, two: true });
    // the face: white bezel, mesh, lamps
    const zf = zs(0.16),
      gy = 0.9;
    S.extrude(M.bezel, fillet([[-0.5, gy - 0.15], [0.5, gy - 0.15], [0.5, gy + 0.15], [-0.5, gy + 0.15]], 0.13, 6), 0.05, { at: zf - 0.045, bevel: 0.012, holes: [rect(0, gy, 0.5, 0.2, 0.04), [...Array(20)].map((_, i) => [0.36 + 0.105 * Math.cos((-i * PI) / 10), gy + 0.105 * Math.sin((-i * PI) / 10)]), [...Array(20)].map((_, i) => [-0.36 + 0.105 * Math.cos((-i * PI) / 10), gy + 0.105 * Math.sin((-i * PI) / 10)])] });
    S.box(M.black, 0, gy, zf + 0.0, 0.94, 0.26, 0.012);
    S.mesh(M.steel, 0, gy, zf - 0.03, 0.5, 0.2, 14, 6, { t: 0.006, d: 0.012, back: null });
    S.lampRound(0.36, gy, zf - 0.025, 0.1, { bw: 0.007 });
    S.box(M.paint, 0, 1.0, zf - 0.002, 0.86, 0.1, 0.02, { b: 0.008 });
    for (const sx of [-1, 1]) S.box(M.chrome, sx * 0.25, 1.065, zf - 0.016, 0.04, 0.02, 0.03, { b: 0.006 });
    bumper(M.steel, "front", { yb: v.hApp, h: 0.11, depth: 0.09, hw: 0.8, sweep: 0.0, bevel: 0.012 });
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.4, v.hApp + 0.06, zs(0.16), 0.06, 0.09, 0.2);
    S.box(M.alloy, -0.0, v.hApp + 0.055, zs(0) - 0.003, 0.3, 0.1, 0.005);
    // bonnet: centre hinge line, side latches, vents on the cowl side; doors and their hinges
    seamTop([[0.2, 0], [cowl - 0.02, 0]], 0.012, M.chrome, false);
    for (const s of [0.5, 1.05]) S.box(M.black, flankX(s, 0.98) + 0.01, 0.98, zs(s), 0.016, 0.08, 0.03, { two: true, b: 0.004 });
    seam([[cowl + 0.08, 0.5], [cowl + 0.08, 1.16]]);
    seam([[2.4, 0.5], [2.4, 1.16]]);
    for (const y of [0.72, 1.06]) S.box(M.paint, flankX(cowl + 0.06, y) + 0.012, y, zs(cowl + 0.06), 0.02, 0.03, 0.09, { b: 0.006, two: true });
    handles([[2.28, 1.02]], { w: 0.11 });
    archTrim(M.paint, [[-0.014, -0.004], [0, 0.012], [0.03, 0.012], [0.04, 0]], { which: [1] });
    S.mirror([flankX(a0 + 0.06, 1.17) - 0.03, 1.3, zs(a0 + 0.02)], { w: 0.12, arm: 0.14, m: M.chrome, back: M.chrome, round: true });
    S.wiper([-0.3, 1.82, zs(a1 - 0.012)], [-0.45, 1.45, zs(a0 + 0.04)]);
    S.wiper([0.3, 1.82, zs(a1 - 0.012)], [0.15, 1.45, zs(a0 + 0.04)]);
    // screen frame: body colour with the vent flap under it
    S.box(M.black, 0, 1.13, zs(a0 - 0.05), 1.0, 0.012, 0.05);
    // rain gutter round the white roof
    for (const sx of [-1, 1]) S.box(M.roof, sx * (c.side(2.6, 1.845)[0] + 0.012), 1.84, zs((a1 + b0) / 2), 0.02, 0.02, b0 - a1 + 0.06, { b: 0.006 });
    // the tail: two doors, hinges, lamps, the spare, bumperettes
    const zr = zs(3.76);
    seam([[3.6, 0.5], [3.6, 1.16]], 0.006);
    S.box(M.paint, 0, 0.88, zr + 0.003, 1.44, 0.6, 0.01, { b: 0.004 });
    S.box(M.black, 0, 0.88, zr + 0.009, 0.008, 0.6, 0.004);
    for (const sx of [-1, 1]) {
      for (const y of [0.68, 1.08]) S.box(M.paint, sx * 0.72, y, zr + 0.012, 0.07, 0.035, 0.02, { b: 0.006 });
      S.box(M.tail, sx * 0.74, 0.86, zr + 0.008, 0.06, 0.12, 0.014, { b: 0.006 });
      S.box(M.amber, sx * 0.74, 0.75, zr + 0.008, 0.06, 0.06, 0.014, { b: 0.006 });
      S.box(M.steel, sx * 0.58, v.hDep + 0.05, zs(L) - 0.05, 0.3, 0.1, 0.1, { b: 0.012 });
    }
    S.box(M.steel, 0, v.hDep + 0.04, zs(L) - 0.06, 1.5, 0.08, 0.08);
    S.box(M.chrome, 0.06, 0.98, zr + 0.016, 0.03, 0.1, 0.02, { b: 0.006 });
    S.spare(steelWheel(M), [0.2, 0.98, zr + 0.14]);
    S.box(M.black, 0.2, 0.98, zr + 0.03, 0.16, 0.16, 0.06);
    S.box(M.alloy, -0.42, 0.72, zr + 0.01, 0.28, 0.13, 0.005);
    c.drawCabin({ rows: [[1.85, "pair"]], cargo: [2.75, 3.7, 0.22], m: M.leather });
    // inward-facing jump seats in the back
    for (const sx of [-1, 1]) S.box(M.leather, sx * 0.56, 0.86, zs(3.2), 0.26, 0.1, 0.8, { b: 0.03 });
    c.drawUnder({ exhaust: "right" });
  },
});
