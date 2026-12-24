// node tools/rig-hero/rigs/toyota-trd-pro.mjs : builds client/games/rig-hero/models/toyota-trd-pro.glb.
// Toyota 4Runner TRD Pro (2025): a tall black grille with the heritage bar and a light bar in it, slim lamps, the
// scooped bonnet, black over-fenders on squared arches, the rear side glass that wraps into the roof, a rack and
// a full-width black tail panel. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 4.95,
  a0 = 1.92,
  a1 = 2.42,
  b0 = 4.58,
  b1 = 4.78;
await truck("toyota-trd-pro", {
  mats: (mat) => ({ rim: mat("Rim", 0x1b1c1e, 0.6, 0.38), skid: mat("Skid", 0xb9bcbf, 0.8, 0.35) }),
  body: {
    s0: 0.12,
    s1: 4.84,
    plan: curve([[0.12, 0.8], [0.26, 0.9], [0.7, 0.935], [1.5, 0.945], [4.1, 0.945], [4.65, 0.92], [4.84, 0.84]]),
    shoulder: curve([[0.12, 1.07], [0.5, 1.1], [a0, 1.16], [a0 + 0.5, 1.2], [3.6, 1.21], [4.2, 1.27], [L, 1.27]]),
    top: curve([[0.12, 1.1], [0.45, 1.145], [a0, 1.18], [a0 + 0.3, 1.2], [3.6, 1.21], [4.2, 1.27], [L, 1.27]]),
    rocker: 0.47,
    waist: 0.55,
    tuck: 0.06,
    tumble: 0.03,
    rs: 0.045,
    crownP: 3,
    crease: [{ y: (s) => 1.0 + 0.03 * Math.max(0, (s - 3.4) / 1.4), d: 0.01, w: 0.035 }],
  },
  arch: { W: 0.52, H: 0.5, n: 3.0 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.77, crown: 0.035, roofR: 0.05, tumble: 0.17, bow: 0.09, backBow: 0.05, pillars: [[3.02, 0.05, 0.08, M.black], [3.88, 0.03, 0.1, M.paint]], pillarW: 0.08, backW: 0.14, privacy: 3.05 }),
  wheels: (M) => ({ tw: 0.275, rimR: 0.55, tread: "at", face: "split", n: 6, dish: 0.2, lugs: 6, cap: M.black }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, bottom, rack, topAt, topPatch } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.035], [0.05, 0.038], [0.085, 0.016], [0.095, 0]], { n: 40 });
    patch(M.trim, 1.44, 3.25, 0.47, 0.56, { off: 0.012, ny: 2 });
    seam([[1.6, 0.48], [1.6, 1.08], [1.86, 1.16]]);
    seam([[3.0, 0.48], [3.0, 1.2]]);
    seam([[3.66, 0.98], [3.9, 1.24]]);
    seam([[3.66, 0.98], [3.6, 0.6]]);
    handles([[2.8, 1.08], [3.68, 1.1]], { m: M.paint, w: 0.15, h: 0.035 });
    seamTop([[0.2, 0.82], [1.86, 0.88]], 0.008);
    // bonnet bulge with its black scoop
    topPatch(M.paint, 0.3, 1.8, (s) => mix(0.34, 0.46, (s - 0.3) / 1.5), (s, x) => 0.03 * (1 - Math.pow(Math.abs(x) / mix(0.34, 0.46, (s - 0.3) / 1.5), 5)) * Math.min(1, (s - 0.3) / 0.25) * Math.min(1, (1.8 - s) / 0.15), { n: 16, nx: 12 });
    S.box(M.black, 0, topAt(0.62, 0)[1] + 0.04, zs(0.62), 0.42, 0.03, 0.2, { b: 0.012, rx: -0.08 });
    S.mirror([flankX(2.0, 1.17) - 0.02, 1.24, zs(2.08)], { w: 0.21, h: 0.14, arm: 0.06, m: M.black });
    S.wiper([-0.2, 1.2, zs(a0 - 0.02)], [-0.58, 1.38, zs(a0 + 0.2)]);
    S.wiper([0.5, 1.2, zs(a0 - 0.02)], [0.12, 1.38, zs(a0 + 0.2)]);
    S.box(M.black, 0, 1.185, zs(a0 - 0.07), 1.55, 0.012, 0.12);
    rack(2.55, 4.45, { y: 1.9, hw: 0.6, h: 0.06, bars: 7 });
    S.ball(M.black, 0, 1.88, zs(4.3), 0.07, { sy: 0.3, sz: 1.6 });
    // the face: tall grille, heritage bar, light bar, slim lamps, skid plate
    const zf = zs(0.12);
    S.extrude(M.black, fillet([[-0.62, 0.66], [0.62, 0.66], [0.7, 1.05], [-0.7, 1.05]], 0.04, 3), 0.04, { at: zf - 0.04, bevel: 0.01 });
    S.mesh(M.trim, 0, 0.8, zf - 0.052, 1.16, 0.22, 16, 5, { t: 0.01, d: 0.014, back: null });
    S.box(M.trim, 0, 0.98, zf - 0.05, 1.16, 0.085, 0.02, { b: 0.008 });
    S.box(M.day, 0, 0.9, zf - 0.05, 0.5, 0.025, 0.012, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.8, 1.0, zf - 0.0, 0.26, 0.1, 0.08, { b: 0.02, ry: -sx * 0.25 });
      S.box(M.day, sx * 0.79, 1.02, zf - 0.04, 0.2, 0.02, 0.012, { ry: -sx * 0.25 });
      S.box(M.lens, sx * 0.78, 0.985, zf - 0.045, 0.2, 0.04, 0.01, { ry: -sx * 0.25 });
      S.box(M.amber, sx * 0.9, 1.0, zf + 0.05, 0.03, 0.05, 0.08, { ry: -sx * 0.3 });
    }
    bumper(M.trim, "front", { yb: v.hApp, h: 0.2, depth: 0.14, hw: 0.94, sweep: 0.11, bevel: 0.03 });
    S.box(M.skid, 0, v.hApp + 0.09, zs(0.0), 0.6, 0.1, 0.05, { b: 0.01, rx: 0.5 });
    for (const sx of [-1, 1]) S.lampRect(sx * 0.7, v.hApp + 0.12, zs(0.045), 0.1, 0.035, { two: false, bezel: M.black, bw: 0.008 });
    // the tail
    const zr = zs(4.84);
    S.box(M.black, 0, 1.08, zr + 0.002, 1.5, 0.12, 0.012, { b: 0.004 });
    S.box(M.alloy, 0, 0.82, zr + 0.006, 0.3, 0.13, 0.005);
    for (const sx of [-1, 1]) {
      S.box(M.ruby, sx * 0.76, 1.08, zr - 0.02, 0.26, 0.16, 0.08, { b: 0.02, ry: sx * 0.3 });
      S.box(M.tail, sx * 0.74, 1.11, zr + 0.022, 0.2, 0.025, 0.01, { ry: sx * 0.3 });
      S.box(M.tail, sx * 0.74, 1.05, zr + 0.022, 0.2, 0.025, 0.01, { ry: sx * 0.3 });
    }
    bumper(M.trim, "rear", { yb: v.hDep, h: 0.22, depth: 0.12, hw: 0.94, sweep: 0.08, bevel: 0.03 });
    S.box(M.skid, 0, v.hDep + 0.05, zs(L) - 0.03, 0.5, 0.08, 0.05, { b: 0.01 });
    S.box(M.tail, 0, 1.79, zs(b0 - 0.02), 0.4, 0.02, 0.03);
    S.box(M.black, 0, 1.8, zs(b0 + 0.04), 1.3, 0.03, 0.14, { b: 0.01, rx: 0.2 });
    c.drawCabin({ rows: [[2.45, "pair"], [3.32, "bench"]], cargo: [4.05, 4.78, 0.32] });
    c.drawUnder({ exhaust: "right", skid: M.skid });
  },
});
