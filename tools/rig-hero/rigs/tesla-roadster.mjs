// node tools/rig-hero/rigs/tesla-roadster.mjs : builds client/games/rig-hero/models/tesla-roadster.glb.
// Tesla's second Roadster, Rocket trim: a low white wedge with the bonnet sunk between its wings, a narrow gold-glass
// canopy, wide haunches, a light bar across the tail, four suction fans in the rear panel and four of the ten
// cold-gas nozzles in the diffuser under them. Nodes js/gadgets.js moves: Skirts (drop when the fans run), Wing
// (rises and tips), Fan (four rotors). Built on the body kit; the size and the lines are an estimate.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 4.465,
  a0 = 1.42,
  a1 = 2.3,
  b0 = 2.92,
  b1 = 3.9;
await truck("tesla-roadster", {
  mats: (mat) => ({ paint: mat("Paint", 0xeef0f1, 0.35, 0.34, { clearcoat: 0.7, clearcoatRoughness: 0.22 }), glass: mat("Glass", 0x9a7426, 1, 0.08, { transparent: true, opacity: 0.9 }), carbon: mat("Carbon", 0x141518, 0.35, 0.42, { clearcoat: 0.8, clearcoatRoughness: 0.2 }), ti: mat("Titanium", 0x8e8a82, 0.9, 0.3), rim: mat("Rim", 0x2a2c30, 0.9, 0.3) }),
  body: {
    s0: 0.04,
    s1: 4.44,
    plan: curve([[0.04, 0.6], [0.25, 0.86], [0.86, 0.985], [1.6, 0.955], [2.4, 0.95], [3.2, 0.985], [3.7, 1.0], [4.2, 0.97], [4.44, 0.88]]),
    shoulder: curve([[0.04, 0.42], [0.25, 0.6], [0.86, 0.8], [1.5, 0.8], [2.2, 0.79], [3.0, 0.84], [3.685, 0.91], [4.2, 0.9], [4.44, 0.86]]),
    top: curve([[0.04, 0.4], [0.4, 0.53], [0.9, 0.64], [1.3, 0.72], [a0, 0.8], [2.2, 0.8], [b1 - 0.1, 0.92], [b1 + 0.15, 0.94], [4.2, 0.91], [4.44, 0.87]]),
    rocker: 0.17,
    waist: 0.55,
    tuck: 0.08,
    tumble: 0.05,
    rs: 0.09,
    crownP: 2.6,
  },
  arch: { W: 0.4, H: 0.395, n: 2.3 },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.05], [2.6, 1.065], [b0, 1.03]]), crown: 0.025, roofR: 0.05, tumble: 0.2, inset: 0.08, bow: 0.16, backBow: 0.08, frame: M.ti, post: M.ti, roofMat: M.glass, backFrame: M.ti, backGlass: M.glass, pillars: [], pillarW: 0.05, backW: 0.08, privacy: 9, sideGlass: [[M.glass, a0, b1]] }),
  wheels: (M) => ({ tw: 0.265, rimR: 0.72, tread: "road", face: "spoke", n: 10, dish: 0.12, lugs: 5, cap: M.ti, capR: 0.12 }),
  rearWheel: { tw: 0.325, rimR: 0.72, tread: "road", face: "spoke", n: 10, dish: 0.12, lugs: 5, capR: 0.12 },
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, handles, patch, topAt, part, F, aF, aR, B } = c;
    patch(M.carbon, 1.34, 3.2, 0.17, 0.23, { off: 0.012, ny: 2 });
    seam([[1.5, 0.2], [1.5, 0.79]]);
    seam([[2.62, 0.2], [2.62, 0.81]]);
    seamTop([[0.2, 0.52], [1.38, 0.6]], 0.007);
    for (const sx of [-1, 1]) {
      // the scoop in the flank ahead of the rear wheel, slim lamps on the wing tips, cameras in place of mirrors
      S.box(M.black, sx * (flankX(2.9, 0.56) + 0.003), 0.56, zs(2.92), 0.01, 0.22, 0.26, { b: 0.005 });
      const p = topAt(0.34, 0.66);
      S.box(M.black, sx * 0.68, p[1] + 0.004, zs(0.36), 0.2, 0.01, 0.2, { b: 0.004, rx: -0.4, ry: -sx * 0.5 });
      S.box(M.day, sx * 0.68, p[1] + 0.012, zs(0.36), 0.17, 0.006, 0.03, { rx: -0.4, ry: -sx * 0.5 });
      S.box(M.carbon, sx * (flankX(1.62, 0.8) + 0.05), 0.84, zs(1.62), 0.1, 0.03, 0.06, { b: 0.01 });
    }
    S.wiper([0.3, 0.8, zs(a0 - 0.01)], [-0.2, 0.88, zs(a0 + 0.3)]);
    // nose: a thin intake and the splitter
    const zf = zs(0.04);
    S.box(M.black, 0, v.hApp + 0.1, zf + 0.03, 1.1, 0.06, 0.03, { b: 0.01 });
    bumper(M.carbon, "front", { yb: v.hApp, h: 0.025, depth: 0.26, hw: 0.9, sweep: 0.2, bevel: 0.008 });
    // tail: the light bar, the fan panel, the diffuser and its nozzles
    const z = zs(L) + 0.004,
      yf = 0.56,
      zr = zs(4.44);
    S.box(M.paint, 0, 0.62, zr - 0.02, 1.7, 0.5, 0.02);
    S.box(M.black, 0, 0.84, zr + 0.0, 1.7, 0.04, 0.03, { b: 0.008 });
    S.box(M.tail, 0, 0.84, zr + 0.016, 1.64, 0.016, 0.008);
    S.box(M.carbon, 0, yf, z, 1.5, 0.3, 0.008);
    const fanAt = [];
    for (const x of [-0.54, -0.18, 0.18, 0.54]) {
      S.ring(M.steel, x, yf, z + 0.006, 0.125, 0.014, { n: 28 });
      S.disc(M.cabin, x, yf, z - 0.002, 0.12, 0.01, { n: 24 });
      for (const a of [PI / 4, (3 * PI) / 4]) S.box(M.steel, x, yf, z + 0.012, 0.24, 0.006, 0.004, { rz: a });
      fanAt.push([x, yf, z + 0.004]);
    }
    const yd = v.hDep + 0.012;
    S.box(M.carbon, 0, yd + 0.1, z, 1.56, 0.2, 0.01);
    for (let j = 0; j < 7; j++) S.box(M.carbon, -0.72 + j * 0.24, yd + 0.07, zs(L) - 0.16, 0.008, 0.14, 0.38);
    for (const x of [-0.6, -0.36, 0.36, 0.6]) {
      S.disc(M.ti, x, yd + 0.11, z + 0.04, 0.055, 0.12, { n: 20, r2: 0.035 });
      S.disc(M.cabin, x, yd + 0.11, z + 0.101, 0.03, 0.004, { n: 16 });
      S.ring(M.steel, x, yd + 0.11, z + 0.1, 0.055, 0.006, { n: 20 });
    }
    bumper(M.carbon, "rear", { yb: v.hDep, h: 0.02, depth: 0.2, hw: 0.86, sweep: 0.04, bevel: 0.006 });
    c.drawCabin({ rows: [[2.2, "pair", { back: 0.42 }]], m: M.cabin });
    c.drawUnder({ tank: false, rails: false });
    // --- the moving parts (js/gadgets.js)
    for (const p of fanAt)
      part("Fan", () => {
        for (let j = 0; j < 9; j++) S.put(M.ti, new T.BoxGeometry(0.1, 0.03, 0.003).translate(0.062, 0, 0).rotateX(0.5).rotateZ((j * 2 * PI) / 9), p[0], p[1], p[2]);
        S.put(M.steel, new T.SphereGeometry(0.03, 12, 8).scale(1, 1, 0.6), p[0], p[1], p[2]);
      }, p);
    part("Skirts", () => {
      const y = v.hBelly + 0.045;
      for (const sx of [-1, 1]) S.box(M.trim, sx * (B.plan(2.3) - 0.07), y, zs((aF + aR) / 2), 0.012, 0.07, aR - aF - 0.96);
      S.box(M.trim, 0, y, zs(aF + 0.47), 2 * (B.plan(1.3) - 0.07), 0.07, 0.012);
      S.box(M.trim, 0, y, zs(aR - 0.47), 2 * (B.plan(3.2) - 0.07), 0.07, 0.012);
    });
    const sw = L - 0.2,
      yw = B.top(sw) + 0.016;
    part("Wing", () => {
      S.box(M.carbon, 0, yw, zs(sw), 1.66, 0.014, 0.26, { b: 0.005 });
      for (const sx of [-1, 1]) {
        S.box(M.carbon, sx * 0.83, yw, zs(sw), 0.01, 0.05, 0.27);
        S.box(M.steel, sx * 0.5, yw - 0.09, zs(sw) - 0.02, 0.018, 0.17, 0.05);
      }
    }, [0, yw, zs(sw) - 0.1]);
  },
});
