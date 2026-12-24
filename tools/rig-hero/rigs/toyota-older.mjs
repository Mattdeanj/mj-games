// node tools/rig-hero/rigs/toyota-older.mjs : builds client/games/rig-hero/models/toyota-older.glb.
// Toyota Land Cruiser 80, 1990s: the rounded five-door with body-coloured arch flares, a bright bar grille between
// square lamps with wrapped corner signals, a grey lower body, roof rails and the split tailgate.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 4.83,
  a0 = 1.9,
  a1 = 2.27,
  b0 = 4.52,
  b1 = 4.7;
await truck("toyota-older", {
  mats: (mat) => ({ clad: mat("Cladding", 0x8d8f92, 0.5, 0.4, { clearcoat: 0.6 }), rim: mat("Rim", 0xbfc2c5, 0.85, 0.25) }),
  body: {
    s0: 0.1,
    s1: 4.74,
    plan: curve([[0.1, 0.78], [0.22, 0.875], [0.6, 0.915], [1.4, 0.93], [3.9, 0.93], [4.55, 0.905], [4.74, 0.83]]),
    shoulder: curve([[0.1, 1.04], [0.5, 1.09], [a0, 1.17], [a0 + 0.4, 1.2], [4.0, 1.2], [L, 1.19]]),
    top: curve([[0.1, 1.06], [0.4, 1.12], [a0, 1.19], [a0 + 0.3, 1.2], [L, 1.19]]),
    rocker: 0.45,
    waist: 0.5,
    tuck: 0.07,
    tumble: 0.035,
    rs: 0.07,
    crownP: 2.6,
    crease: [{ y: () => 0.98, d: 0.006, w: 0.04 }],
  },
  arch: { W: 0.49, H: 0.47, n: 2.5 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.785, crown: 0.035, roofR: 0.06, tumble: 0.15, bow: 0.08, backBow: 0.04, pillars: [[2.98, 0.04, 0.07, M.black], [3.86, 0.03, 0.07, M.black]], pillarW: 0.08, backW: 0.12, privacy: 3.0 }),
  wheel: { tw: 0.265, rimR: 0.5, tread: "at", face: "spoke", n: 6, dish: 0.3, lugs: 6 },
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, bottom } = c;
    // grey lower body and the wide body-colour flares
    patch(M.clad, 0.3, 4.6, (s) => Math.max(0.452, bottom(s) + 0.01), (s) => Math.max(0.66, bottom(s) + 0.012), { off: 0.006, ny: 3 });
    archTrim(M.paint, [[-0.02, -0.004], [-0.004, 0.03], [0.05, 0.034], [0.11, 0.014], [0.13, 0]], { n: 40 });
    seam([[1.62, 0.46], [1.62, 1.1], [1.82, 1.17]]);
    seam([[2.98, 0.46], [2.98, 1.19]]);
    seam([[3.62, 0.94], [3.84, 1.19]]);
    seam([[3.62, 0.94], [3.56, 0.6]]);
    seamTop([[0.2, 0.8], [1.84, 0.86]], 0.008);
    handles([[2.78, 1.05], [3.66, 1.05]], { m: M.paint, w: 0.14, h: 0.035 });
    S.mirror([flankX(1.95, 1.18) - 0.02, 1.26, zs(2.02)], { w: 0.2, h: 0.14, arm: 0.07, m: M.paint, back: M.paint });
    S.wiper([-0.2, 1.215, zs(a0 - 0.01)], [-0.55, 1.42, zs(a0 + 0.13)]);
    S.wiper([0.5, 1.215, zs(a0 - 0.01)], [0.15, 1.42, zs(a0 + 0.13)]);
    S.box(M.black, 0, 1.19, zs(a0 - 0.06), 1.5, 0.012, 0.1);
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.62, 1.9, zs(3.4), 0.035, 0.03, 1.9, { b: 0.01 });
    S.rod(M.black, [0.8, 1.16, zs(1.2)], [0.8, 1.8, zs(1.35)], 0.004, { n: 5 });
    // the face
    const zf = zs(0.1);
    S.box(M.black, 0, 0.93, zf + 0.0, 1.5, 0.2, 0.02);
    S.extrude(M.chrome, rect(0, 0.93, 0.92, 0.2, 0.02), 0.03, { at: zf - 0.03, bevel: 0.006, holes: [rect(0, 0.93, 0.86, 0.15, 0.012)] });
    S.slats(M.chrome, 0, 0.93, zf - 0.028, 0.86, 0.15, 3, { t: 0.014, d: 0.02, tilt: 0.2, back: null });
    S.box(M.chrome, 0, 0.93, zf - 0.034, 0.16, 0.06, 0.01, { b: 0.004 });
    S.lampRect(0.61, 0.93, zf - 0.012, 0.26, 0.15, { bw: 0.008, rad: 0.015 });
    for (const sx of [-1, 1]) S.box(M.amber, sx * 0.8, 0.93, zf + 0.03, 0.1, 0.14, 0.1, { b: 0.02, ry: sx * -0.5 });
    bumper(M.clad, "front", { yb: v.hApp, h: 0.24, depth: 0.13, hw: 0.92, sweep: 0.1, bevel: 0.03 });
    S.box(M.black, 0, v.hApp + 0.1, zs(0) - 0.002, 0.7, 0.07, 0.01);
    for (const sx of [-1, 1]) S.lampRect(sx * 0.62, v.hApp + 0.1, zs(0.03), 0.15, 0.06, { two: false, bezel: M.black, bw: 0.008 });
    S.box(M.alloy, 0, v.hApp + 0.19, zs(0) - 0.004, 0.3, 0.07, 0.005);
    // the tail: split tailgate, lamps at the corners, bumper with its step
    const zr = zs(4.74);
    S.box(M.black, 0, 0.86, zr + 0.002, 1.5, 0.008, 0.006);
    S.box(M.chrome, 0, 1.0, zr + 0.012, 0.5, 0.05, 0.014, { b: 0.006 });
    S.box(M.alloy, 0, 0.7, zr + 0.006, 0.3, 0.13, 0.005);
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.72, 0.98, zr - 0.008, 0.2, 0.36, 0.03, { b: 0.01 });
      S.box(M.tail, sx * 0.72, 1.04, zr + 0.004, 0.18, 0.2, 0.016, { b: 0.006 });
      S.box(M.amber, sx * 0.72, 0.9, zr + 0.004, 0.18, 0.07, 0.016, { b: 0.006 });
      S.box(M.lens, sx * 0.72, 0.84, zr + 0.004, 0.18, 0.04, 0.016, { b: 0.006 });
    }
    bumper(M.clad, "rear", { yb: v.hDep, h: 0.22, depth: 0.12, hw: 0.93, sweep: 0.08, bevel: 0.03 });
    S.box(M.black, 0, v.hDep + 0.222, zs(L) - 0.06, 1.3, 0.008, 0.09);
    S.box(M.tail, 0, 1.8, zs(b0 - 0.0), 0.3, 0.02, 0.03);
    c.drawCabin({ rows: [[2.4, "pair"], [3.28, "bench"]], cargo: [4.0, 4.7, 0.3] });
    c.drawUnder({ exhaust: "right" });
  },
});
