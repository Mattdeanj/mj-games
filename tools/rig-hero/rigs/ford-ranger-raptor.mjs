// node tools/rig-hero/rigs/ford-ranger-raptor.mjs : builds client/games/rig-hero/models/ford-ranger-raptor.glb.
// Ford Ranger Raptor (2024, the US truck): the wide black grille with FORD pressed across it and a bar that runs out
// into the C-shaped lamps, a steel bumper with a bright skid plate and tow hooks, the bulged bonnet, wide wings with
// a vent behind the front wheel, running boards, an open bed with its liner, tall tail lamps and RAPTOR down the
// bed side. Sizes are Ford's; the lines of the body are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
import { letters, bed } from "./ford-bits.mjs";
const L = 5.355,
  a0 = 1.83,
  a1 = 2.35,
  b0 = 3.72,
  b1 = 3.85,
  bedA = 3.93,
  bedB = 5.27;
await truck("ford-ranger-raptor", {
  mats: (mat) => ({ rim: mat("Rim", 0x1b1c1e, 0.6, 0.4), skid: mat("Skid", 0xb9bcbf, 0.85, 0.32), liner: mat("Liner", 0x17181a, 0, 0.92), grey: mat("Bumper", 0x3b3e42, 0.5, 0.5), decal: mat("Decal", 0x101113, 0, 0.6) }),
  body: {
    s0: 0.12,
    s1: 5.33,
    plan: curve([[0.12, 0.8], [0.26, 0.9], [0.7, 0.945], [1.5, 0.955], [3.8, 0.955], [5.0, 0.955], [5.33, 0.94]]),
    shoulder: curve([[0.12, 1.15], [0.5, 1.185], [a0, 1.23], [a0 + 0.45, 1.29], [b1, 1.31], [b1 + 0.12, 1.33], [L, 1.33]]),
    top: curve([[0.12, 1.17], [0.45, 1.215], [a0, 1.25], [a0 + 0.3, 1.27], [b1, 1.31], [b1 + 0.12, 1.33], [L, 1.33]]),
    rocker: 0.5,
    waist: 0.58,
    tuck: 0.06,
    tumble: 0.035,
    rs: 0.05,
    crownP: 3,
    crease: [{ y: () => 1.08, d: 0.012, w: 0.04 }],
    open: [[bedA, bedB]],
  },
  arch: { W: 0.54, H: 0.52, n: 3.0 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.845, crown: 0.035, roofR: 0.05, tumble: 0.17, bow: 0.09, backBow: 0.0, pillars: [[3.0, 0.04, 0.08, M.black]], pillarW: 0.08, backW: 0.14, privacy: 3.02 }),
  wheels: (M) => ({ tw: 0.285, rimR: 0.535, tread: "at", face: "split", n: 6, dish: 0.3, lugs: 6, cap: M.black, beadlock: true }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, topAt, topPatch, B } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.04], [0.055, 0.044], [0.09, 0.018], [0.1, 0]], { n: 40 });
    patch(M.trim, 1.46, 3.55, 0.5, 0.57, { off: 0.012, ny: 2 });
    seam([[1.62, 0.5], [1.62, 1.12], [1.8, 1.22]]);
    seam([[2.98, 0.5], [2.98, 1.29]]);
    seam([[3.6, 1.0], [3.78, 1.3]]);
    seam([[3.6, 1.0], [3.56, 0.6]]);
    seam([[b1 + 0.03, 0.52], [b1 + 0.03, 1.32]], 0.012);
    handles([[2.8, 1.13], [3.62, 1.15]], { m: M.black, w: 0.16, h: 0.035 });
    seamTop([[0.22, 0.83], [1.78, 0.88]], 0.008);
    // running boards
    for (const sx of [-1, 1]) {
      S.box(M.trim, sx * 0.97, 0.47, zs(2.75), 0.15, 0.035, 1.72, { b: 0.012 });
      for (const s of [2.05, 2.75, 3.45]) S.box(M.black, sx * 0.93, 0.485, zs(s), 0.1, 0.03, 0.05);
    }
    // the bonnet bulge and its two vents
    const hw = (s) => mix(0.4, 0.52, (s - 0.3) / 1.5);
    topPatch(M.paint, 0.3, 1.8, hw, (s, x) => 0.028 * (1 - Math.pow(Math.abs(x) / hw(s), 6)) * Math.min(1, (s - 0.3) / 0.3) * Math.min(1, (1.8 - s) / 0.12), { n: 16, nx: 12 });
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.3, topAt(1.05, 0.3)[1] + 0.03, zs(1.05), 0.16, 0.012, 0.34, { b: 0.004, rx: -0.03 });
    // wing vent and the name on the bed side
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * (flankX(1.5, 1.02) + 0.004), 1.02, zs(1.5), 0.012, 0.09, 0.2, { b: 0.004 });
      S.box(M.day, sx * (flankX(1.5, 1.02) + 0.009), 1.02, zs(1.5), 0.006, 0.02, 0.12);
    }
    S.mirror([flankX(1.98, 1.26) - 0.02, 1.33, zs(2.06)], { w: 0.22, h: 0.15, arm: 0.07, m: M.black });
    S.wiper([-0.2, 1.27, zs(a0 - 0.02)], [-0.58, 1.44, zs(a0 + 0.2)]);
    S.wiper([0.5, 1.27, zs(a0 - 0.02)], [0.12, 1.44, zs(a0 + 0.2)]);
    S.box(M.black, 0, 1.255, zs(a0 - 0.07), 1.56, 0.012, 0.12);
    S.ball(M.black, 0, 1.895, zs(3.5), 0.06, { sy: 0.35, sz: 1.7 });
    // the face
    const zf = zs(0.12);
    S.extrude(M.black, fillet([[-0.6, 0.72], [0.6, 0.72], [0.68, 1.1], [-0.68, 1.1]], 0.04, 3), 0.04, { at: zf - 0.04, bevel: 0.01 });
    S.mesh(M.trim, 0, 0.83, zf - 0.052, 1.14, 0.18, 18, 5, { t: 0.01, d: 0.014, back: null });
    S.box(M.trim, 0, 1.0, zf - 0.05, 1.3, 0.13, 0.024, { b: 0.01 });
    letters(S, M.alloy, "FORD", 0, 0.955, zf - 0.064, 0.09, { dir: -1, gap: 0.55, depth: 0.012 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.8, 1.01, zf + 0.0, 0.26, 0.2, 0.09, { b: 0.025, ry: -sx * 0.22 });
      // the C: a bar above, a bar below, joined on the outside
      S.box(M.day, sx * 0.79, 1.085, zf - 0.047, 0.22, 0.018, 0.012, { ry: -sx * 0.22 });
      S.box(M.day, sx * 0.79, 0.935, zf - 0.047, 0.22, 0.018, 0.012, { ry: -sx * 0.22 });
      S.box(M.day, sx * 0.895, 1.01, zf - 0.022, 0.018, 0.168, 0.012, { ry: -sx * 0.22 });
      S.box(M.lens, sx * 0.775, 1.01, zf - 0.05, 0.17, 0.1, 0.012, { b: 0.004, ry: -sx * 0.22 });
      S.box(M.amber, sx * 0.925, 1.01, zf + 0.06, 0.03, 0.08, 0.08, { ry: -sx * 0.3 });
    }
    bumper(M.grey, "front", { yb: v.hApp, h: 0.22, depth: 0.16, hw: 0.97, sweep: 0.13, bevel: 0.035 });
    S.box(M.skid, 0, v.hApp + 0.09, zs(0.0), 0.72, 0.12, 0.05, { b: 0.01, rx: 0.5 });
    for (let i = -2; i <= 2; i++) S.box(M.black, i * 0.13, v.hApp + 0.1, zs(-0.012), 0.05, 0.07, 0.03, { rx: 0.5 });
    S.box(M.black, 0, v.hApp + 0.215, zs(0.05), 1.5, 0.03, 0.12, { b: 0.008 });
    for (const sx of [-1, 1]) {
      S.ring(M.black, sx * 0.47, v.hApp + 0.16, zs(-0.005), 0.032, 0.012, { axis: "x", n: 12 });
      S.lampRect(sx * 0.74, v.hApp + 0.15, zs(0.03), 0.1, 0.04, { two: false, bezel: M.black, bw: 0.008 });
    }
    // the bed and the tail
    bed(c, bedA, bedB, { floor: 0.84, m: M.liner });
    for (const sx of [-1, 1]) S.box(M.black, sx * (B.plan(4.6) - 0.035), 1.336, zs((bedA + bedB) / 2), 0.075, 0.012, bedB - bedA, { b: 0.004 });
    const zr = zs(5.33);
    S.box(M.paint, 0, 1.06, zr + 0.003, 1.5, 0.46, 0.012, { b: 0.004 });
    S.box(M.paint, 0, 1.05, zr + 0.009, 1.2, 0.2, 0.01, { b: 0.006 });
    letters(S, M.decal, "RANGER", 0, 1.01, zr + 0.016, 0.085, { dir: 1, gap: 0.5, depth: 0.006 });
    S.box(M.black, 0, 1.322, zr - 0.02, 1.7, 0.02, 0.07, { b: 0.006 });
    S.box(M.black, 0, 1.2, zr + 0.012, 0.16, 0.035, 0.014, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.box(M.ruby, sx * 0.86, 1.08, zr - 0.03, 0.16, 0.44, 0.08, { b: 0.02, ry: sx * 0.2 });
      S.box(M.tail, sx * 0.86, 1.2, zr + 0.012, 0.11, 0.1, 0.01, { ry: sx * 0.2 });
      S.box(M.tail, sx * 0.86, 0.96, zr + 0.012, 0.11, 0.1, 0.01, { ry: sx * 0.2 });
      S.box(M.lens, sx * 0.86, 1.08, zr + 0.012, 0.09, 0.07, 0.01, { ry: sx * 0.2 });
    }
    bumper(M.grey, "rear", { yb: v.hDep, h: 0.2, depth: 0.14, hw: 0.97, sweep: 0.07, bevel: 0.03 });
    S.box(M.trim, 0, v.hDep + 0.225, zs(L) - 0.06, 1.1, 0.012, 0.1);
    S.box(M.alloy, 0, v.hDep + 0.12, zs(L) + 0.003, 0.3, 0.13, 0.005);
    for (const sx of [-1, 1]) {
      S.ring(M.black, sx * 0.5, v.hDep + 0.05, zs(L) - 0.03, 0.03, 0.011, { axis: "x", n: 12 });
      S.disc(M.chrome, sx * 0.72, v.hDep + 0.06, zs(L) - 0.06, 0.045, 0.1, { n: 16 });
      S.disc(M.black, sx * 0.72, v.hDep + 0.06, zs(L) - 0.008, 0.036, 0.004, { n: 16 });
    }
    // RAPTOR down the bed side, as the dark graphic
    for (const sx of [-1, 1]) letters(S, M.decal, "RAPTOR", sx * (flankX(4.75, 1.17) + 0.002), 1.12, zs(4.78), 0.1, { side: sx, gap: 0.45, depth: 0.005 });
    c.drawCabin({ rows: [[2.42, "pair"], [3.2, "bench", { back: 0.5 }]], m: M.leather });
    c.drawUnder({ exhaust: "right", skid: M.skid });
  },
});
