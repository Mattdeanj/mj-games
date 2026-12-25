// node tools/rig-hero/rigs/chevy-k5.mjs : builds client/games/rig-hero/models/chevy-k5.glb.
// Chevrolet K5 Blazer, the 1973 to 1980 "square body": flat bonnet with a shallow centre step, full-width egg-crate
// grille with round lamps in square bezels, squared-off wheel openings, a white band between two bright mouldings
// and the white lift-off top. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, T } from "../truck.mjs";
const L = 4.68,
  a0 = 1.84,
  a1 = 2.13,
  b0 = 4.44,
  b1 = 4.55;
await truck("chevy-k5", {
  mats: (mat) => ({ band: mat("Band", 0xeceae3, 0.1, 0.3, { clearcoat: 1, clearcoatRoughness: 0.1 }), rim: mat("Rim", 0xc9ccd0, 0.9, 0.22), wood: mat("Wheel", 0xe9e7df, 0.3, 0.35) }),
  body: {
    s0: 0.11,
    s1: 4.6,
    plan: curve([[0.11, 0.94], [0.3, 0.975], [0.8, 0.985], [4.2, 0.985], [4.5, 0.975], [4.6, 0.955]]),
    shoulder: curve([[0.11, 1.105], [0.6, 1.125], [a0, 1.17], [a0 + 0.3, 1.2], [L, 1.2]]),
    top: curve([[0.11, 1.125], [0.5, 1.16], [a0, 1.2], [L, 1.2]]),
    rocker: 0.47,
    waist: 0.62,
    tuck: 0.055,
    tumble: 0.018,
    rs: 0.035,
    crownP: 3,
    crease: [
      { y: () => 0.985, d: 0.012, w: 0.03 },
      { y: () => 0.72, d: 0.008, w: 0.025 },
    ],
  },
  arch: { W: 0.52, H: 0.5, n: 3.4, front: { dz: 0.0 }, rear: { dz: 0.0 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.815, crown: 0.035, roofR: 0.05, tumble: 0.11, bow: 0.05, pillars: [[2.98, 0.0, 0.075, M.roof]], pillarW: 0.075, privacy: 3.02, backFrame: M.roof }),
  wheel: { tw: 0.27, rimR: 0.455, tread: "at", face: "wagon", n: 5, dish: 0.5, lugs: 6 },
  draw(c) {
    const { S, M, v, zs, flankX, onFlank, topAt, patch, seam, seamTop, archTrim, bumper, rocker, edgeX, side, belt, bottom } = c;
    const top = M.roof;
    // two-tone: the white band between the mouldings, broken by the wheel openings
    const y0 = (s) => Math.max(0.735, bottom(s) + 0.035),
      y1 = () => 0.955;
    patch(M.band, 0.115, 4.595, y0, y1, { ny: 4 });
    for (const y of [0.962, 0.728]) patch(M.chrome, 0.115, 4.595, (s) => Math.max(y - 0.009, bottom(s) + 0.02), (s) => Math.max(y + 0.009, bottom(s) + 0.035), { off: 0.006, ny: 1 });
    // a bright lip round each wheel opening and along the sill
    archTrim(M.chrome, [[-0.012, -0.004], [0, 0.007], [0.016, 0.007], [0.02, 0]], { n: 40 });
    patch(M.chrome, 1.36, 3.0, () => 0.474, () => 0.5, { off: 0.005, ny: 1 });
    // doors, the fuel flap, the tailgate and bonnet shut lines
    seam([[1.52, 0.5], [1.52, 1.14], [1.62, 1.185]]);
    seam([[2.99, 0.5], [2.99, 1.19]]);
    seam([[4.3, 0.47], [4.3, 1.19]], 0.006);
    seamTop([[0.16, 0.86], [1.78, 0.9]], 0.008);
    seamTop([[1.78, -0.9], [1.78, 0.9]], 0.01, M.black, false);
    // the bonnet's raised centre and the cowl vent
    c.topPatch(M.paint, 0.14, 1.74, (s) => mix(0.3, 0.42, (s - 0.14) / 1.6), (s, x) => 0.012 * (1 - Math.pow(Math.abs(x) / mix(0.3, 0.42, (s - 0.14) / 1.6), 6)) * Math.min(1, (s - 0.14) / 0.1), { n: 14, nx: 12 });
    S.slats(M.black, 0, 1.2, zs(1.8), 1.3, 0.01, 1, { t: 0.01, d: 0.08, tilt: 0, back: null });
    for (let i = 0; i < 22; i++) S.box(M.black, -0.63 + i * 0.06, 1.203, zs(1.795), 0.03, 0.006, 0.07);
    // door handles, mirrors, wipers, aerial
    for (const s of [2.78]) S.box(M.chrome, flankX(s, 1.06) + 0.012, 1.06, zs(s), 0.02, 0.035, 0.15, { b: 0.008, two: true });
    S.mirror([flankX(1.75, 1.2) - 0.02, 1.27, zs(1.9)], { w: 0.16, h: 0.21, arm: 0.12, m: M.chrome, back: M.chrome });
    S.wiper([-0.25, 1.21, zs(a0 - 0.02)], [-0.6, 1.5, zs(a0 + 0.13)]);
    S.wiper([0.45, 1.21, zs(a0 - 0.02)], [0.1, 1.5, zs(a0 + 0.13)]);
    S.rod(M.chrome, [0.82, 1.17, zs(1.5)], [0.82, 1.95, zs(1.56)], 0.004, { n: 5 });

    // --- the face: grille shell, egg-crate, lamps in square bezels, signals, bumper -----------------------------
    const zf = zs(0.11),
      gy = 0.955,
      gh = 0.3;
    S.extrude(M.chrome, rect(0, gy, 1.9, gh + 0.03, 0.02), 0.03, { at: zf - 0.03, bevel: 0.006, holes: [rect(0, gy, 1.84, gh - 0.02, 0.012)] });
    S.box(M.black, 0, gy, zf - 0.004, 1.84, gh - 0.02, 0.01);
    S.mesh(M.alloy, 0, gy, zf - 0.03, 1.24, gh - 0.03, 20, 7, { t: 0.007, d: 0.02, back: null });
    S.box(M.chrome, 0, gy, zf - 0.034, 1.26, 0.03, 0.02, { b: 0.006 });
    S.box(M.paint, 0, gy, zf - 0.046, 0.16, 0.05, 0.008, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.extrude(M.chrome, rect(sx * 0.78, gy, 0.3, gh - 0.035, 0.015), 0.024, { at: zf - 0.034, bevel: 0.005, holes: [rect(sx * 0.78, gy + 0.03, 0.25, 0.2, 0.02)] });
      S.box(M.amber, sx * 0.78, gy - 0.105, zf - 0.03, 0.22, 0.04, 0.012, { b: 0.004 });
    }
    S.lampRound(0.78, gy + 0.03, zf - 0.022, 0.092, { bw: 0.008 });
    // lower valance and the bright bumper with its guards and plate
    S.box(M.paint, 0, 0.71, zf + 0.03, 1.86, 0.2, 0.06, { b: 0.02 });
    bumper(M.chrome, "front", { yb: v.hApp, h: 0.2, depth: 0.13, hw: 1.0, sweep: 0.07, rad: 0.05, bevel: 0.03 });
    for (const sx of [-1, 1]) S.box(M.chrome, sx * 0.33, v.hApp + 0.13, zs(0.0) - 0.0, 0.07, 0.3, 0.05, { b: 0.02 });
    S.box(M.alloy, 0, v.hApp + 0.1, zs(0.0) - 0.004, 0.31, 0.15, 0.006);
    for (const sx of [-1, 1]) S.rod(M.steel, [sx * 0.5, v.hApp - 0.0 + 0.04, zs(0.06)], [sx * 0.5, v.hApp + 0.04, zs(0.3)], 0.02, {});

    // --- the tail: tailgate with its handle, upright lamps, bumper -----------------------------------------------
    const zr = zs(4.6);
    S.box(M.paint, 0, 0.86, zr + 0.004, 1.62, 0.6, 0.012, { b: 0.006 });
    S.box(M.band, 0, 0.855, zr + 0.011, 1.5, 0.2, 0.004);
    for (const y of [0.96, 0.75]) S.box(M.chrome, 0, y, zr + 0.012, 1.52, 0.012, 0.006);
    S.box(M.chrome, 0, 1.1, zr + 0.016, 0.16, 0.035, 0.02, { b: 0.008 });
    for (const sx of [-1, 1]) {
      S.box(M.chrome, sx * 0.885, 0.88, zr + 0.004, 0.13, 0.42, 0.02, { b: 0.008 });
      S.box(M.tail, sx * 0.885, 0.95, zr + 0.014, 0.1, 0.22, 0.012, { b: 0.004 });
      S.box(M.amber, sx * 0.885, 0.795, zr + 0.014, 0.1, 0.07, 0.012, { b: 0.004 });
      S.box(M.lens, sx * 0.885, 0.725, zr + 0.014, 0.1, 0.05, 0.012, { b: 0.004 });
    }
    bumper(M.chrome, "rear", { yb: v.hDep, h: 0.19, depth: 0.12, hw: 1.0, sweep: 0.05, bevel: 0.03 });
    S.box(M.alloy, 0, v.hDep + 0.095, zs(L) + 0.003, 0.31, 0.15, 0.006);

    // the lift-off top's seam and its drip rail, and the cabin
    S.box(top, 0, 1.2, zs(4.56), 1.7, 0.05, 0.05, { b: 0.01 });
    c.drawCabin({ rows: [[2.3, "pair"], [3.2, "bench"]], cargo: [3.95, 4.56, 0.28], m: M.leather });
    c.drawUnder({ exhaust: "right" });
  },
});
