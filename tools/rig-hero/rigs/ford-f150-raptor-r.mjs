// node tools/rig-hero/rigs/ford-f150-raptor-r.mjs : builds client/games/rig-hero/models/ford-f150-raptor-r.glb.
// Ford F-150 Raptor R (2024, on the 37 in tyres): the full-width black grille with FORD across it and the three amber
// marker lamps above, C-shaped lamps, the tall power dome with its heat extractor, wings a hand wider than the cab
// with a vent behind the front wheel, a steel bumper over a bright skid plate with orange tow hooks, running boards,
// an open bed with its liner, RAPTOR down the bed side, the black tailgate panel and twin tailpipes.
// Sizes are Ford's; the lines of the body are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
import { letters, bed } from "./ford-bits.mjs";
const L = 5.905,
  a0 = 1.985,
  a1 = 2.5,
  b0 = 4.1,
  b1 = 4.235,
  bedA = 4.32,
  bedB = 5.82;
await truck("ford-f150-raptor-r", {
  mats: (mat) => ({ rim: mat("Rim", 0x1b1c1e, 0.6, 0.4), skid: mat("Skid", 0xb9bcbf, 0.85, 0.32), liner: mat("Liner", 0x17181a, 0, 0.92), grey: mat("Bumper", 0x34373b, 0.5, 0.5), decal: mat("Decal", 0x101113, 0, 0.6), orange: mat("CodeOrange", 0xe8590c, 0.1, 0.45) }),
  body: {
    s0: 0.12,
    s1: 5.885,
    plan: curve([[0.12, 0.88], [0.26, 0.98], [0.7, 1.025], [1.5, 1.03], [1.9, 1.0], [4.2, 1.0], [4.5, 1.03], [5.6, 1.03], [5.885, 1.015]]),
    shoulder: curve([[0.12, 1.33], [0.5, 1.37], [a0, 1.43], [a0 + 0.3, 1.44], [a0 + 0.6, 1.49], [b1, 1.5], [b1 + 0.12, 1.52], [L, 1.52]]),
    top: curve([[0.12, 1.35], [0.45, 1.4], [a0, 1.45], [a0 + 0.3, 1.46], [a0 + 0.6, 1.49], [b1, 1.5], [b1 + 0.12, 1.52], [L, 1.52]]),
    rocker: 0.6,
    waist: 0.6,
    tuck: 0.06,
    tumble: 0.035,
    rs: 0.05,
    crownP: 3.2,
    crease: [{ y: () => 1.24, d: 0.012, w: 0.045 }],
    open: [[bedA, bedB]],
  },
  arch: { W: 0.6, H: 0.57, n: 3.2 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.965, crown: 0.04, roofR: 0.055, tumble: 0.17, bow: 0.1, backBow: 0.0, pillars: [[3.22, 0.03, 0.09, M.black]], pillarW: 0.09, backW: 0.15, privacy: 3.24 }),
  wheels: (M) => ({ tw: 0.318, rimR: 0.48, tread: "at", face: "split", n: 6, dish: 0.35, lugs: 6, cap: M.black, beadlock: true }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, topAt, topPatch, B } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.045], [0.06, 0.05], [0.1, 0.02], [0.11, 0]], { n: 44 });
    patch(M.trim, 1.63, 3.98, 0.6, 0.67, { off: 0.012, ny: 2 });
    seam([[1.76, 0.6], [1.76, 1.3], [1.95, 1.42]]);
    seam([[3.2, 0.6], [3.2, 1.49]]);
    seam([[4.02, 1.2], [4.16, 1.49]]);
    seam([[4.02, 1.2], [3.98, 0.7]]);
    seam([[b1 + 0.04, 0.62], [b1 + 0.04, 1.51]], 0.014);
    handles([[3.0, 1.31], [3.98, 1.33]], { m: M.black, w: 0.17, h: 0.04 });
    seamTop([[0.22, 0.9], [1.93, 0.95]], 0.008);
    for (const sx of [-1, 1]) {
      S.box(M.trim, sx * 1.03, 0.56, zs(3.0), 0.17, 0.04, 2.0, { b: 0.014 });
      for (const s of [2.2, 3.0, 3.8]) S.box(M.black, sx * 0.98, 0.58, zs(s), 0.1, 0.035, 0.06);
    }
    // the power dome, with the extractor across it
    const hw = (s) => mix(0.44, 0.6, (s - 0.3) / 1.6);
    topPatch(M.paint, 0.3, 1.93, hw, (s, x) => 0.05 * (1 - Math.pow(Math.abs(x) / hw(s), 6)) * Math.min(1, (s - 0.3) / 0.35) * Math.min(1, (1.93 - s) / 0.12), { n: 18, nx: 12 });
    S.box(M.black, 0, topAt(0.95, 0)[1] + 0.052, zs(0.95), 0.62, 0.012, 0.3, { b: 0.004, rx: -0.035 });
    for (let i = 0; i < 4; i++) S.box(M.trim, 0, topAt(0.95, 0)[1] + 0.06, zs(0.84 + i * 0.075), 0.56, 0.008, 0.02, { rx: -0.3 });
    for (const sx of [-1, 1]) {
      // wing vents and the marker lamps the width of the truck calls for
      S.box(M.black, sx * (flankX(1.64, 1.2) + 0.004), 1.2, zs(1.64), 0.012, 0.1, 0.24, { b: 0.004 });
      S.box(M.orange, sx * (flankX(1.64, 1.2) + 0.01), 1.2, zs(1.66), 0.006, 0.03, 0.05);
      S.box(M.amber, sx * (flankX(0.75, 1.0) + 0.1), 1.0, zs(0.9), 0.012, 0.025, 0.06);
      S.box(M.tail, sx * (flankX(5.1, 1.0) + 0.1), 1.0, zs(5.3), 0.012, 0.025, 0.06);
    }
    S.mirror([flankX(2.14, 1.47) - 0.02, 1.56, zs(2.22)], { w: 0.24, h: 0.19, arm: 0.1, m: M.black });
    S.wiper([-0.2, 1.47, zs(a0 - 0.02)], [-0.62, 1.65, zs(a0 + 0.2)]);
    S.wiper([0.55, 1.47, zs(a0 - 0.02)], [0.13, 1.65, zs(a0 + 0.2)]);
    S.box(M.black, 0, 1.455, zs(a0 - 0.07), 1.7, 0.012, 0.12);
    S.ball(M.black, 0, 2.02, zs(3.9), 0.065, { sy: 0.35, sz: 1.7 });
    S.box(M.tail, 0, 1.985, zs(b0 + 0.02), 0.5, 0.02, 0.03); // the cab's high brake lamp
    // the face
    const zf = zs(0.12);
    S.extrude(M.black, fillet([[-0.7, 0.86], [0.7, 0.86], [0.76, 1.3], [-0.76, 1.3]], 0.04, 3), 0.045, { at: zf - 0.045, bevel: 0.01 });
    S.mesh(M.trim, 0, 0.97, zf - 0.057, 1.34, 0.2, 20, 5, { t: 0.01, d: 0.014, back: null });
    S.box(M.trim, 0, 1.16, zf - 0.055, 1.46, 0.16, 0.026, { b: 0.01 });
    letters(S, M.alloy, "FORD", 0, 1.1, zf - 0.07, 0.115, { dir: -1, gap: 0.6, depth: 0.012 });
    for (const i of [-1, 0, 1]) S.box(M.amber, i * 0.11, 1.268, zf - 0.05, 0.06, 0.018, 0.012);
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.89, 1.17, zf + 0.0, 0.28, 0.24, 0.1, { b: 0.025, ry: -sx * 0.2 });
      S.box(M.day, sx * 0.88, 1.265, zf - 0.052, 0.24, 0.02, 0.012, { ry: -sx * 0.2 });
      S.box(M.day, sx * 0.88, 1.075, zf - 0.052, 0.24, 0.02, 0.012, { ry: -sx * 0.2 });
      S.box(M.day, sx * 0.995, 1.17, zf - 0.027, 0.02, 0.21, 0.012, { ry: -sx * 0.2 });
      S.box(M.lens, sx * 0.865, 1.17, zf - 0.055, 0.19, 0.13, 0.012, { b: 0.004, ry: -sx * 0.2 });
      S.box(M.amber, sx * 1.02, 1.17, zf + 0.07, 0.03, 0.1, 0.08, { ry: -sx * 0.3 });
    }
    bumper(M.grey, "front", { yb: v.hApp, h: 0.24, depth: 0.18, hw: 1.06, sweep: 0.15, bevel: 0.04 });
    S.box(M.skid, 0, v.hApp + 0.1, zs(0.0), 0.82, 0.13, 0.05, { b: 0.01, rx: 0.5 });
    for (let i = -2; i <= 2; i++) S.box(M.black, i * 0.15, v.hApp + 0.11, zs(-0.012), 0.06, 0.075, 0.03, { rx: 0.5 });
    S.box(M.black, 0, v.hApp + 0.235, zs(0.05), 1.66, 0.03, 0.13, { b: 0.008 });
    for (const sx of [-1, 1]) {
      S.ring(M.orange, sx * 0.54, v.hApp + 0.17, zs(0.05), 0.036, 0.014, { axis: "x", n: 12 });
      S.lampRect(sx * 0.82, v.hApp + 0.16, zs(0.03), 0.12, 0.045, { two: false, bezel: M.black, bw: 0.008 });
    }
    // the bed and the tail
    bed(c, bedA, bedB, { floor: 1.0, m: M.liner });
    for (const sx of [-1, 1]) S.box(M.black, sx * (B.plan(5) - 0.035), 1.526, zs((bedA + bedB) / 2), 0.075, 0.012, bedB - bedA, { b: 0.004 });
    const zr = zs(5.885);
    S.box(M.paint, 0, 1.24, zr + 0.003, 1.66, 0.5, 0.012, { b: 0.004 });
    S.box(M.decal, 0, 1.25, zr + 0.009, 1.5, 0.22, 0.01, { b: 0.006 });
    letters(S, M.alloy, "FORD", 0, 1.195, zr + 0.016, 0.11, { dir: 1, gap: 0.7, depth: 0.006 });
    S.box(M.black, 0, 1.512, zr - 0.02, 1.86, 0.022, 0.08, { b: 0.006 });
    S.box(M.black, 0, 1.42, zr + 0.012, 0.18, 0.04, 0.014, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.box(M.ruby, sx * 0.93, 1.26, zr - 0.03, 0.17, 0.5, 0.08, { b: 0.02, ry: sx * 0.18 });
      S.box(M.tail, sx * 0.93, 1.4, zr + 0.012, 0.12, 0.12, 0.01, { ry: sx * 0.18 });
      S.box(M.tail, sx * 0.93, 1.12, zr + 0.012, 0.12, 0.12, 0.01, { ry: sx * 0.18 });
      S.box(M.lens, sx * 0.93, 1.26, zr + 0.012, 0.1, 0.08, 0.01, { ry: sx * 0.18 });
    }
    bumper(M.grey, "rear", { yb: v.hDep, h: 0.22, depth: 0.15, hw: 1.05, sweep: 0.08, bevel: 0.03 });
    S.box(M.trim, 0, v.hDep + 0.245, zs(L) - 0.065, 1.2, 0.012, 0.11);
    S.box(M.alloy, 0, v.hDep + 0.13, zs(L) + 0.003, 0.3, 0.13, 0.005);
    for (const sx of [-1, 1]) {
      S.ring(M.orange, sx * 0.3, v.hDep + 0.05, zs(L) - 0.06, 0.032, 0.012, { axis: "x", n: 12 });
      S.disc(M.black, sx * 0.72, v.hDep + 0.07, zs(L) - 0.07, 0.06, 0.14, { n: 18 });
      S.disc(M.decal, sx * 0.72, v.hDep + 0.07, zs(L) - 0.001, 0.048, 0.004, { n: 18 });
    }
    for (const sx of [-1, 1]) {
      letters(S, M.decal, "RAPTOR", sx * (flankX(5.42, 1.36) + 0.002), 1.3, zs(5.42), 0.12, { side: sx, gap: 0.42, depth: 0.005 });
      S.box(M.orange, sx * (flankX(5.42, 1.24) + 0.003), 1.24, zs(5.42 + sx * 0), 0.005, 0.022, 0.86);
    }
    c.drawCabin({ rows: [[2.62, "pair"], [3.55, "bench", { back: 0.52 }]], m: M.leather });
    c.drawUnder({ exhaust: "right", skid: M.skid });
  },
});
