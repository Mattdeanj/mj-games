// node tools/rig-hero/rigs/defender-new.mjs : builds client/games/rig-hero/models/defender-new.glb.
// Land Rover Defender 110 OCTA: the upright modern Defender with the round lamp set in a square unit, a plain
// body-colour face over a black intake, wide squared arches in black, the black roof with alpine lights, the
// square panel floating on the rear side glass, a rack and the spare on the side-hinged door.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 4.92,
  a0 = 1.85,
  a1 = 2.1,
  b0 = 4.74,
  b1 = 4.78;
const wheels = (M) => ({ tw: 0.28, rimR: 0.6, tread: "at", face: "spoke", n: 5, dish: 0.15, lugs: 5, rimMat: M.rim, cap: M.black });
await truck("defender-new", {
  mats: (mat) => ({ rim: mat("Rim", 0x232427, 0.7, 0.32), bronze: mat("Bronze", 0xb0703f, 0.85, 0.3), skid: mat("Skid", 0x9a9c9e, 0.8, 0.4) }),
  spareOut: 0.26,
  body: {
    s0: 0.12,
    s1: 4.8,
    plan: curve([[0.12, 0.87], [0.24, 0.945], [0.6, 0.965], [4.5, 0.965], [4.72, 0.95], [4.8, 0.91]]),
    shoulder: curve([[0.12, 1.14], [0.5, 1.16], [a0, 1.2], [a0 + 0.3, 1.27], [L, 1.27]]),
    top: curve([[0.12, 1.16], [0.5, 1.2], [a0, 1.23], [a0 + 0.2, 1.27], [L, 1.27]]),
    rocker: 0.5,
    waist: 0.8,
    tuck: 0.03,
    tumble: 0.012,
    rs: 0.05,
    crownP: 4,
    lip: 0.09,
    crease: [{ y: () => 1.12, d: -0.012, w: 0.03, step: true }],
  },
  arch: { W: 0.53, H: 0.5, n: 3.2 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.885, crown: 0.03, roofR: 0.06, tumble: 0.1, inset: 0.035, bow: 0.05, backBow: 0.01, frame: M.black, pillars: [[2.96, 0.02, 0.08, M.black], [3.84, 0.02, 0.08, M.black]], pillarW: 0.08, backW: 0.1, privacy: 3.0 }),
  wheels,
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, bottom, rack, topAt } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.05], [0.07, 0.055], [0.12, 0.02], [0.13, 0]], { n: 40 });
    patch(M.trim, 1.4, 3.32, 0.5, 0.62, { off: 0.014, ny: 2 });
    seam([[1.58, 0.5], [1.58, 1.26]]);
    seam([[2.96, 0.5], [2.96, 1.26]]);
    seam([[3.72, 1.0], [3.88, 1.26]]);
    seam([[3.72, 1.0], [3.66, 0.62]]);
    handles([[2.78, 1.16], [3.68, 1.16]], { m: M.paint, w: 0.16, h: 0.035 });
    // side vent in the wing, bonnet with its chequer inserts and shut line
    S.box(M.black, flankX(1.2, 0.98) + 0.006, 0.98, zs(1.2), 0.012, 0.09, 0.32, { two: true, b: 0.004 });
    seamTop([[0.18, 0.84], [1.78, 0.88]], 0.008);
    for (const sx of [-1, 1]) S.box(M.trim, sx * 0.52, topAt(0.9, 0.52)[1] + 0.003, zs(0.9), 0.3, 0.006, 0.7, { rx: -0.03 });
    S.mirror([flankX(1.95, 1.25) - 0.02, 1.32, zs(2.0)], { w: 0.2, h: 0.15, arm: 0.06, m: M.black, back: M.paint });
    S.wiper([-0.2, 1.27, zs(a0 - 0.01)], [-0.56, 1.5, zs(a0 + 0.1)]);
    S.wiper([0.5, 1.27, zs(a0 - 0.01)], [0.14, 1.5, zs(a0 + 0.1)]);
    S.box(M.black, 0, 1.235, zs(a0 - 0.06), 1.6, 0.012, 0.1);
    // roof: alpine lights, rack, the floating square on the rear glass
    for (const sx of [-1, 1]) {
      S.box(M.privacy, sx * 0.72, 1.955, zs(4.1), 0.1, 0.012, 0.7, { rz: -sx * 0.6, b: 0.004 });
      S.box(M.paint, sx * (side(4.2, 1.56)[0] + 0.006), 1.56, zs(4.22), 0.012, 0.36, 0.36, { b: 0.004, rz: sx * 0.16 });
    }
    rack(2.4, 4.6, { y: 2.01, hw: 0.68, h: 0.07, bars: 8 });
    // the face: body-colour bar, the lamp units, black intake, bumper and skid plate
    const zf = zs(0.12);
    S.box(M.black, 0, 1.0, zf - 0.004, 1.0, 0.12, 0.02, { b: 0.006 });
    S.slats(M.trim, 0, 1.0, zf - 0.03, 0.96, 0.1, 2, { t: 0.02, d: 0.02, tilt: 0, back: null });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.72, 1.0, zf - 0.01, 0.34, 0.2, 0.04, { b: 0.03, seg: 3 });
      S.ring(M.day, sx * 0.76, 1.0, zf - 0.034, 0.07, 0.008, { n: 28, k: 6 });
      S.lampRound(sx * 0.76, 1.0, zf - 0.026, 0.06, { two: false, bezel: M.black, bw: 0.004, depth: 0.03 });
      for (const y of [0.955, 1.045]) S.box(M.lens, sx * 0.62, y, zf - 0.032, 0.05, 0.05, 0.01, { b: 0.008 });
      S.box(M.amber, sx * 0.62, 1.0, zf - 0.032, 0.05, 0.02, 0.008);
    }
    S.box(M.paint, 0, 0.85, zf + 0.0, 1.8, 0.14, 0.05, { b: 0.02 });
    bumper(M.trim, "front", { yb: v.hApp, h: 0.19, depth: 0.14, hw: 0.98, sweep: 0.09, bevel: 0.03 });
    S.mesh(M.black, 0, v.hApp + 0.12, zs(0) - 0.012, 0.9, 0.09, 12, 3, { t: 0.008, d: 0.012 });
    S.box(M.skid, 0, v.hApp + 0.08, zs(0.0), 0.7, 0.08, 0.05, { b: 0.01, rx: 0.4 });
    for (const sx of [-1, 1]) S.ring(M.bronze, sx * 0.42, v.hApp + 0.05, zs(0.0), 0.03, 0.01, { axis: "x", n: 12 });
    // the tail: side-hinged door, spare, small square lamps
    const zr = zs(4.8);
    S.box(M.paint, 0.04, 0.98, zr + 0.003, 1.3, 0.56, 0.012, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.8, 1.02, zr - 0.004, 0.12, 0.4, 0.03, { b: 0.01 });
      for (const [y, m] of [[1.14, M.tail], [1.02, M.tail], [0.9, M.amber]]) S.box(m, sx * 0.8, y, zr + 0.012, 0.07, 0.07, 0.012, { b: 0.008 });
    }
    S.spare(wheels(M), [0.1, 1.25, zr + 0.16]);
    S.box(M.black, 0.1, 1.25, zr + 0.04, 0.24, 0.24, 0.08);
    S.box(M.alloy, -0.52, 0.82, zr + 0.01, 0.3, 0.12, 0.005);
    S.box(M.trim, 0, v.hDep + 0.07, zs(L) - 0.06, 1.9, 0.14, 0.12, { b: 0.02 });
    for (const sx of [-1, 1]) S.ring(M.bronze, sx * 0.4, v.hDep + 0.05, zs(L) - 0.0, 0.03, 0.01, { axis: "x", n: 12 });
    c.drawCabin({ rows: [[2.38, "pair"], [3.3, "bench"]], cargo: [4.05, 4.78, 0.34] });
    c.drawUnder({ exhaust: "right", skid: M.skid });
  },
});
