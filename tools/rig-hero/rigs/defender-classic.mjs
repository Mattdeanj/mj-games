// node tools/rig-hero/rigs/defender-classic.mjs : builds client/games/rig-hero/models/defender-classic.glb.
// Land Rover Defender 90: flat aluminium sides with the waist ledge and its grey capping, the grille panel set back
// between square wings, round lamps, black wheel-arch eyebrows, a white roof with alpine lights, the spare on the
// side-hinged back door and a rack. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 4.0,
  a0 = 1.5,
  a1 = 1.58,
  b0 = 3.9,
  b1 = 3.92;
const wheels = (M) => ({ tw: 0.235, rimR: 0.5, tread: "mt", face: "steel", n: 10, dish: 0.55, faceMat: M.wheel, rimMat: M.wheel, cap: M.wheel, lugs: 5 });
await truck("defender-classic", {
  mats: (mat) => ({ wheel: mat("Rim", 0xe4e2da, 0.25, 0.45, { clearcoat: 0.4 }), cap: mat("Galv", 0x9a9c9c, 0.6, 0.5) }),
  spareOut: 0.24,
  body: {
    s0: 0.12,
    s1: 3.94,
    plan: curve([[0.12, 0.78], [0.3, 0.795], [3.8, 0.795], [3.94, 0.79]]),
    shoulder: line([[0.12, 1.155], [a0 - 0.02, 1.165], [a0 + 0.02, 1.25], [L, 1.25]]),
    top: line([[0.12, 1.17], [a0 - 0.02, 1.2], [a0 + 0.02, 1.25], [L, 1.25]]),
    rocker: 0.56,
    waist: 0.9,
    tuck: 0.0,
    tumble: 0.0,
    rs: 0.018,
    crownP: 8,
    lip: 0.1,
  },
  arch: { W: 0.5, H: 0.46, n: 3.0 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.925, crown: 0.03, roofR: 0.06, tumble: 0.03, inset: 0.05, bow: 0, backBow: 0, pillars: [[2.5, 0, 0.09, M.paint], [3.3, 0, 0.05, M.black]], pillarW: 0.08, privacy: 2.55 }),
  wheels,
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, rack, topPatch } = c;
    // the waist: galvanised capping on the ledge, and the body's lower rail
    for (const sx of [-1, 1]) S.box(M.cap, sx * 0.772, 1.252, zs((a0 + 3.94) / 2), 0.07, 0.012, 3.94 - a0, { b: 0.004 });
    patch(M.black, 1.2, 2.56, 0.56, 0.6, { off: 0.004, ny: 1 });
    // raised bonnet centre with the wing tops left as flat shelves carrying chequer plate
    topPatch(M.paint, 0.14, a0 - 0.06, 0.5, (s, x) => 0.028 * (1 - Math.pow(Math.abs(x) / 0.5, 10)), { n: 6, nx: 16 });
    for (const sx of [-1, 1]) S.box(M.alloy, sx * 0.65, 1.172, zs(0.75), 0.22, 0.006, 1.1, {});
    seamTop([[0.14, 0.51], [a0 - 0.06, 0.51]], 0.008);
    S.box(M.black, 0, 1.2, zs(a0 - 0.035), 1.3, 0.03, 0.06, { b: 0.008 });
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.4, 1.2, zs(0.2), 0.05, 0.02, 0.06, { b: 0.005 });
    // the face: black grille and lamp surrounds set back between the wings
    const zf = zs(0.12);
    S.box(M.black, 0, 0.98, zf - 0.006, 0.86, 0.33, 0.02, { b: 0.006 });
    S.mesh(M.trim, 0, 0.98, zf - 0.03, 0.82, 0.29, 14, 9, { t: 0.008, d: 0.016, back: null });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.6, 0.98, zf - 0.012, 0.32, 0.36, 0.03, { b: 0.012 });
      S.lampRound(sx * 0.6, 1.02, zf - 0.03, 0.088, { two: false, bezel: M.black, bw: 0.01 });
      S.lampRound(sx * 0.71, 0.86, zf - 0.03, 0.036, { two: false, bezel: M.black, bw: 0.006, glow: M.amber, lens: false, depth: 0.02 });
      S.lampRound(sx * 0.5, 0.86, zf - 0.03, 0.036, { two: false, bezel: M.black, bw: 0.006, depth: 0.02 });
    }
    S.box(M.paint, 0, 0.73, zf + 0.02, 1.5, 0.16, 0.04, { b: 0.01 });
    bumper(M.black, "front", { yb: v.hApp, h: 0.13, depth: 0.1, hw: 0.84, sweep: 0, bevel: 0.008 });
    for (const sx of [-1, 1]) {
      S.box(M.steel, sx * 0.36, v.hApp + 0.065, zs(0.11), 0.07, 0.11, 0.14);
      S.ring(M.steel, sx * 0.36, v.hApp - 0.0 + 0.19, zs(0.04), 0.035, 0.012, { axis: "x", n: 14 });
    }
    S.box(M.alloy, 0, v.hApp + 0.065, zs(0) - 0.003, 0.34, 0.1, 0.005);
    // eyebrows, doors with their outside hinges, vents, mirrors, handles
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.06], [0.05, 0.055], [0.075, 0.012], [0.08, 0]], { n: 40 });
    seam([[1.44, 0.6], [1.44, 1.24]]);
    seam([[2.5, 0.6], [2.5, 1.24]]);
    for (const y of [0.74, 1.14]) S.box(M.paint, flankX(1.4, y) + 0.012, y, zs(1.4), 0.022, 0.035, 0.1, { b: 0.006, two: true });
    handles([[2.36, 1.08]], { m: M.black, w: 0.12, h: 0.05 });
    S.box(M.black, 0.8, 1.0, zs(1.05), 0.008, 0.1, 0.22, { two: true });
    S.mirror([0.74, 1.4, zs(a0 + 0.04)], { w: 0.14, h: 0.2, arm: 0.16, m: M.black });
    S.wiper([-0.25, 1.3, zs(a0 + 0.0)], [-0.42, 1.68, zs(a0 + 0.04)]);
    S.wiper([0.3, 1.3, zs(a0 + 0.0)], [0.13, 1.68, zs(a0 + 0.04)]);
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.3, 1.215, zs(a0 - 0.012), 0.22, 0.04, 0.012); // screen vents
    // the roof: gutter, alpine lights, rack
    for (const sx of [-1, 1]) {
      S.box(M.roof, sx * (side(2.6, 1.925)[0] + 0.014), 1.915, zs((a1 + b0) / 2), 0.024, 0.02, b0 - a1 + 0.08, { b: 0.006 });
      S.box(M.privacy, sx * 0.6, 1.985, zs(3.25), 0.1, 0.012, 0.6, { rz: -sx * 0.55, b: 0.004 });
    }
    rack(1.75, 3.8, { y: 2.06, hw: 0.66 });
    // the tail: one door, the spare, round lamps
    const zr = zs(3.94);
    S.box(M.paint, 0.06, 0.95, zr + 0.003, 1.1, 0.6, 0.012, { b: 0.004 });
    for (const y of [0.74, 1.14]) S.box(M.paint, -0.5, y, zr + 0.014, 0.1, 0.04, 0.02, { b: 0.006 });
    S.box(M.black, 0.5, 1.02, zr + 0.016, 0.04, 0.12, 0.024, { b: 0.008 });
    for (const sx of [-1, 1]) {
      S.lampRound(sx * 0.7, 1.12, zr + 0.012, 0.04, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.tail, lens: false, depth: 0.02 });
      S.lampRound(sx * 0.7, 1.0, zr + 0.012, 0.04, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.amber, lens: false, depth: 0.02 });
      S.lampRound(sx * 0.7, 0.72, zr + 0.012, 0.035, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.tail, lens: false, depth: 0.02 });
    }
    S.spare(wheels(M), [0.08, 1.06, zr + 0.15]);
    S.box(M.black, 0.08, 1.06, zr + 0.03, 0.2, 0.2, 0.06);
    S.box(M.black, 0, v.hDep + 0.06, zs(L) - 0.05, 1.6, 0.12, 0.1, { b: 0.008 });
    S.box(M.alloy, -0.5, 0.9, zr + 0.008, 0.2, 0.12, 0.005);
    S.box(M.steel, 0, v.hDep + 0.03, zs(L) - 0.02, 0.1, 0.06, 0.1); // tow hitch
    c.drawCabin({ rows: [[1.92, "pair"]], cargo: [2.8, 3.9, 0.3] });
    for (const sx of [-1, 1]) S.box(M.leather, sx * 0.5, 1.0, zs(3.35), 0.26, 0.1, 0.9, { b: 0.03 });
    c.drawUnder({ exhaust: "left" });
  },
});
