// node tools/rig-hero/rigs/lancia-delta-s4.mjs : builds client/games/rig-hero/models/lancia-delta-s4.glb.
// Lancia Delta S4, Group B: a short, wide hatchback shape over a mid engine. The split grille with four round lamps,
// the bonnet's big outlet, the roof scoop, the intakes behind the doors, the tail that lifts off in one piece with
// its lip, and the Martini stripes. Built on the body kit; the lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 3.99,
  a0 = 1.2,
  a1 = 1.72,
  b0 = 2.7,
  b1 = 3.3;
await truck("lancia-delta-s4", {
  mats: (mat) => ({ rim: mat("Rim", 0xf4f4f0, 0.3, 0.4), navy: mat("Navy", 0x14245c, 0.2, 0.4), sky: mat("Sky", 0x4aa3df, 0.2, 0.4), red: mat("Red", 0xc81a1a, 0.2, 0.4), flapm: mat("Flap", 0xb01818, 0, 0.8) }),
  body: {
    s0: 0.08,
    s1: 3.96,
    plan: curve([[0.08, 0.78], [0.2, 0.86], [0.6, 0.9], [2.2, 0.9], [3.5, 0.9], [3.96, 0.86]]),
    shoulder: curve([[0.08, 0.74], [0.4, 0.8], [a0, 0.9], [2.2, 0.94], [b1, 0.98], [L, 0.99]]),
    top: curve([[0.08, 0.76], [0.4, 0.83], [a0, 0.92], [2.2, 0.94], [b1, 1.02], [L, 1.02]]),
    rocker: 0.24,
    waist: 0.55,
    tuck: 0.05,
    tumble: 0.035,
    rs: 0.045,
    crownP: 3,
  },
  arch: { W: 0.375, H: 0.39, n: 2.8 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.285, crown: 0.03, roofR: 0.045, tumble: 0.14, bow: 0.08, backBow: 0.03, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [[2.3, 0.03, 0.07, M.black]], pillarW: 0.07, backW: 0.18, privacy: 9, sideGlass: [[M.glass, a0, 2.72]] }),
  wheels: (M) => ({ tw: 0.25, rimR: 0.62, tread: "at", face: "mesh", n: 16, dish: 0.25, lugs: 5, cap: M.rim, capR: 0.16 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, topAt, side, sideTop, belt, flap } = c;
    S.sheet(M.paint, seq(11, (i) => { const s = mix(2.7, b1 - 0.01, i / 10); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    archTrim(M.paint, [[-0.03, -0.004], [-0.01, 0.045], [0.06, 0.05], [0.09, 0.025], [0.095, 0]], { n: 44 });
    // Martini stripes along the flank and over the bonnet and roof
    const y0 = (s) => 0.6 + 0.02 * s;
    for (const [m, a, b] of [[M.navy, 0, 0.035], [M.sky, 0.035, 0.07], [M.red, 0.07, 0.105], [M.sky, 0.105, 0.14], [M.navy, 0.14, 0.175]]) {
      patch(m, 1.18, 2.84, (s) => y0(s) + a, (s) => y0(s) + b, { off: 0.005, ny: 2 });
      patch(m, 3.6, 3.94, (s) => y0(s) + a, (s) => y0(s) + b, { off: 0.005, ny: 2 });
    }
    for (const [m, x] of [[M.navy, -0.1], [M.sky, -0.05], [M.red, 0], [M.sky, 0.05], [M.navy, 0.1]]) {
      S.box(m, x, 1.36, zs(2.2), 0.05, 0.006, 0.86);
    }
    patch(M.black, 1.18, 2.86, 0.24, 0.3, { off: 0.012, ny: 2 });
    seam([[1.24, 0.26], [1.24, 0.88]]);
    seam([[2.3, 0.26], [2.3, 0.94]]);
    seam([[2.88, 0.26], [2.88, 0.97]], 0.012);
    handles([[2.18, 0.84]], { m: M.black, w: 0.12, h: 0.025 });
    for (const sx of [-1, 1]) {
      // the intake behind the door
      S.box(M.black, sx * (flankX(3.0, 0.78) + 0.003), 0.78, zs(3.02), 0.012, 0.22, 0.2, { b: 0.005 });
      S.box(M.paint, sx * (flankX(3.0, 0.78) + 0.03), 0.78, zs(2.92), 0.05, 0.24, 0.03, { ry: sx * 0.5 });
    }
    // the bonnet outlet, roof scoop
    S.box(M.black, 0, topAt(0.6, 0)[1] + 0.006, zs(0.6), 0.8, 0.01, 0.34, { b: 0.004, rx: -0.12 });
    for (let i = 0; i < 5; i++) S.box(M.paint, 0, topAt(0.48 + i * 0.06, 0)[1] + 0.014, zs(0.48 + i * 0.06), 0.78, 0.006, 0.02, { rx: -0.6 });
    S.box(M.paint, 0, 1.39, zs(2.55), 0.5, 0.07, 0.4, { b: 0.025, seg: 3 });
    S.box(M.black, 0, 1.39, zs(2.345), 0.42, 0.045, 0.01);
    S.mirror([flankX(1.4, 0.93) - 0.01, 0.98, zs(1.44)], { w: 0.15, h: 0.09, arm: 0.08, m: M.paint });
    S.wiper([-0.15, 0.93, zs(a0 - 0.01)], [-0.5, 1.07, zs(a0 + 0.22)]);
    // the face
    const zf = zs(0.08);
    S.box(M.black, 0, 0.62, zf - 0.006, 1.54, 0.16, 0.03, { b: 0.01 });
    for (const sx of [-1, 1]) {
      S.slats(M.chrome, sx * 0.14, 0.62, zf - 0.02, 0.22, 0.12, 4, { t: 0.006, d: 0.016 });
      for (const x of [0.38, 0.6]) S.lampRound(sx * x, 0.62, zf - 0.03, 0.068, { bezel: M.chrome, two: false });
      S.box(M.amber, sx * 0.78, 0.5, zf - 0.006, 0.12, 0.035, 0.02);
    }
    bumper(M.paint, "front", { yb: v.hApp, h: 0.24, depth: 0.18, hw: 0.92, sweep: 0.06, bevel: 0.02 });
    S.box(M.black, 0, v.hApp + 0.1, zs(-0.004), 1.1, 0.09, 0.02, { b: 0.006 });
    // the tail: lip, lamps, mesh, mud flaps
    const zr = zs(3.96);
    S.box(M.paint, 0, 1.06, zr - 0.06, 1.74, 0.02, 0.2, { b: 0.006, rx: -0.3 });
    S.box(M.paint, 0, 0.68, zr - 0.012, 1.7, 0.62, 0.02);
    S.mesh(M.steel, 0, 0.6, zr + 0.006, 1.1, 0.26, 16, 5, { t: 0.008, d: 0.012 });
    for (const sx of [-1, 1]) {
      S.box(M.tail, sx * 0.7, 0.84, zr + 0.01, 0.3, 0.1, 0.012);
      S.box(M.amber, sx * 0.84, 0.84, zr + 0.012, 0.06, 0.1, 0.012);
    }
    bumper(M.paint, "rear", { yb: v.hDep, h: 0.12, depth: 0.1, hw: 0.88, sweep: 0.03, bevel: 0.015 });
    for (const x of [-0.1, 0.1]) S.disc(M.chrome, x, v.hDep + 0.16, zs(L) - 0.04, 0.035, 0.1, { n: 14 });
    flap(1, { w: 0.24, h: 0.26, m: M.flapm });
    flap(0, { w: 0.22, h: 0.2, m: M.flapm });
    c.drawCabin({ rows: [[1.75, "pair", { back: 0.56 }]], m: M.black });
    S.tube(M.steel, [[-0.62, 0.4, zs(2.45)], [-0.58, 1.22, zs(2.45)], [0.58, 1.22, zs(2.45)], [0.62, 0.4, zs(2.45)]], 0.02, { n: 8 });
    c.drawUnder({ exhaust: false, tank: false });
  },
});
