// node tools/rig-hero/rigs/porsche-gt3-rs.mjs : builds client/games/rig-hero/models/porsche-gt3-rs.glb.
// Porsche 911 GT3 RS (992): the 911 shape (wings that stand above a low bonnet, the roof falling in one line to the
// tail, wide hips) with what the RS adds: nostrils in the bonnet, louvres over the front wheels, side blades, the
// swan-neck wing taller than the roof, the light bar across the tail and centre-lock wheels over yellow calipers.
// Built on the truck kit, which draws a low car as well as a tall one. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 4.572,
  a0 = 1.46,
  a1 = 2.08,
  b0 = 2.92,
  b1 = 3.72;
await truck("porsche-gt3-rs", {
  mats: (mat) => ({ rim: mat("Rim", 0x2a2b2e, 0.85, 0.3), carbon: mat("Carbon", 0x17181a, 0.4, 0.35), accent: mat("Accent", 0xc8102e, 0.3, 0.4), caliper: mat("Caliper", 0xf2c40e, 0.3, 0.4) }),
  body: {
    s0: 0.06,
    s1: 4.54,
    plan: curve([[0.06, 0.68], [0.2, 0.84], [0.5, 0.915], [1.04, 0.935], [1.7, 0.9], [2.6, 0.905], [3.3, 0.95], [3.9, 0.95], [4.35, 0.9], [4.54, 0.8]]),
    shoulder: curve([[0.06, 0.55], [0.3, 0.66], [0.7, 0.77], [1.04, 0.8], [a0, 0.84], [2.2, 0.875], [3.0, 0.915], [3.5, 0.93], [4.0, 0.9], [4.35, 0.84], [4.54, 0.76]]),
    top: curve([[0.06, 0.53], [0.3, 0.62], [0.7, 0.7], [1.04, 0.745], [a0, 0.84], [2.2, 0.9], [b1 - 0.1, 0.95], [b1 + 0.15, 0.97], [4.1, 0.93], [4.4, 0.86], [4.54, 0.78]]),
    rocker: 0.17,
    waist: 0.55,
    tuck: 0.07,
    tumble: 0.05,
    rs: 0.1,
    crownP: 2.2,
  },
  arch: { W: 0.395, H: 0.39, n: 2.3, rear: { W: 0.41, H: 0.41 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.215], [2.3, 1.24], [2.6, 1.225], [b0, 1.15]]), crown: 0.035, roofR: 0.05, tumble: 0.16, inset: 0.02, bow: 0.14, backBow: 0.06, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [[2.66, 0.1, 0.07, M.black]], pillarW: 0.07, backW: 0.2, privacy: 9, sideGlass: [[M.glass, a0, 3.12]] }),
  wheels: (M) => ({ tw: 0.275, rimR: 0.74, tread: "road", face: "spoke", n: 10, dish: 0.12, lugs: 0, cap: M.black, capR: 0.14 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, handles, patch, topAt, topPatch, B, edgeX, side, sideTop, belt } = c;
    // the painted pillar behind the quarter window, which is what makes the roof fall to the tail in one line
    S.sheet(M.paint, seq(13, (i) => { const s = mix(3.08, b1 - 0.01, i / 12); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    patch(M.carbon, 1.5, 3.05, 0.17, 0.25, { off: 0.012, ny: 2 }); // sill blade
    seam([[1.62, 0.2], [1.62, 0.8]]);
    seam([[2.72, 0.2], [2.72, 0.88]]);
    handles([[2.55, 0.76]], { m: M.paint, w: 0.14, h: 0.025 });
    seamTop([[0.2, 0.6], [1.46, 0.66]], 0.008);
    for (const sx of [-1, 1]) S.box(M.accent, sx * (flankX(2.2, 0.36) + 0.004), 0.36, zs(2.25), 0.006, 0.05, 1.0);
    // bonnet nostrils, and louvres over the front wheels
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.25, topAt(0.75, 0.25)[1] + 0.006, zs(0.75), 0.36, 0.01, 0.34, { b: 0.004, rx: -0.2 });
      S.box(M.carbon, sx * 0.47, topAt(0.95, 0.47)[1] + 0.02, zs(0.95), 0.016, 0.04, 0.46, { rx: -0.2 });
      for (let i = 0; i < 5; i++) S.box(M.black, sx * 0.74, topAt(0.9 + i * 0.075, 0.74)[1] + 0.008, zs(0.9 + i * 0.075), 0.2, 0.008, 0.04, { rx: -0.35 });
      // the cut-out behind the front wheel and the intake ahead of the rear one
      S.box(M.black, sx * (flankX(1.56, 0.5) + 0.003), 0.5, zs(1.56), 0.01, 0.24, 0.1, { b: 0.004 });
      S.box(M.black, sx * (flankX(3.02, 0.62) + 0.003), 0.62, zs(3.02), 0.01, 0.24, 0.12, { b: 0.004 });
    }
    S.box(M.accent, 0, topAt(0.22, 0)[1] + 0.004, zs(0.22), 0.05, 0.006, 0.07);
    S.mirror([flankX(1.78, 0.86) - 0.01, 0.92, zs(1.82)], { w: 0.17, h: 0.1, arm: 0.1, m: M.carbon });
    S.wiper([-0.15, 0.86, zs(a0 - 0.01)], [-0.5, 0.98, zs(a0 + 0.28)]);
    S.wiper([0.45, 0.86, zs(a0 - 0.01)], [0.1, 0.98, zs(a0 + 0.28)]);
    for (const sx of [-1, 1]) S.box(M.carbon, sx * 0.3, 1.325, zs(2.35), 0.02, 0.012, 0.36); // the roof ribs
    // the face: oval lamps laid back on the wings, the wide intake, splitter and dive blades
    for (const sx of [-1, 1]) {
      const p = topAt(0.36, 0.66);
      S.ball(M.lens, sx * 0.66, p[1] - 0.014, zs(0.38), 0.115, { sy: 0.36, sz: 1.7 });
      for (const [dx, dz] of [[-0.04, -0.05], [0.04, -0.05], [-0.04, 0.05], [0.04, 0.05]]) S.ball(M.day, sx * 0.66 + dx, p[1] + 0.02 - dz * 0.4, zs(0.36) + dz, 0.017);
      S.box(M.carbon, sx * 0.9, 0.28, zs(0.28), 0.014, 0.09, 0.26, { rx: 0.15 });
    }
    const zf = zs(0.06);
    S.box(M.black, 0, 0.33, zf - 0.004, 1.3, 0.16, 0.03, { b: 0.01 });
    for (const x of [-0.33, 0.33]) S.box(M.carbon, x, 0.33, zf - 0.016, 0.02, 0.15, 0.02);
    S.box(M.carbon, 0, 0.33, zf - 0.016, 1.3, 0.012, 0.02);
    bumper(M.carbon, "front", { yb: v.hApp, h: 0.03, depth: 0.3, hw: 0.93, sweep: 0.1, bevel: 0.008 });
    // engine lid grille, the swan-neck wing
    for (let i = 0; i < 6; i++) S.box(M.black, 0, topAt(3.78 + i * 0.06, 0)[1] + 0.006, zs(3.78 + i * 0.06), 0.8, 0.008, 0.03, { rx: 0.12 });
    const zw = zs(L - 0.34),
      yw = 1.4;
    for (const sx of [-1, 1]) {
      S.tube(M.carbon, [[sx * 0.42, 0.93, zw - 0.22], [sx * 0.42, yw + 0.09, zw - 0.3], [sx * 0.42, yw + 0.04, zw - 0.02]], 0.02, { n: 8 });
      S.box(M.carbon, sx * 0.93, yw - 0.02, zw + 0.02, 0.016, 0.26, 0.46, { b: 0.004 });
    }
    S.box(M.carbon, 0, yw, zw, 1.86, 0.03, 0.34, { b: 0.012, rx: -0.12, seg: 3 });
    S.box(M.carbon, 0, yw + 0.075, zw + 0.2, 1.86, 0.02, 0.16, { b: 0.008, rx: -0.5 });
    // the tail: light bar, diffuser, two centre pipes
    const zr = zs(4.54);
    S.box(M.black, 0, 0.8, zr - 0.0, 1.62, 0.05, 0.03, { b: 0.01 });
    S.box(M.tail, 0, 0.805, zr + 0.014, 1.56, 0.022, 0.01);
    S.box(M.black, 0, 0.42, zr + 0.0, 1.5, 0.28, 0.03, { b: 0.01 });
    for (let i = -3; i <= 3; i++) S.box(M.carbon, i * 0.2, v.hDep + 0.06, zr - 0.04, 0.014, 0.1, 0.2);
    for (const x of [-0.09, 0.09]) S.disc(M.chrome, x, 0.47, zr - 0.02, 0.045, 0.12, { n: 16 }), S.disc(M.black, x, 0.47, zr + 0.041, 0.036, 0.004, { n: 16 });
    bumper(M.carbon, "rear", { yb: v.hDep, h: 0.03, depth: 0.2, hw: 0.9, sweep: 0.06, bevel: 0.008 });
    c.drawCabin({ rows: [[2.42, "pair", { back: 0.44 }]], m: M.black });
    c.drawUnder({ exhaust: false, tank: false, rails: false });
  },
});
