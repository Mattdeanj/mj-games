// node tools/rig-hero/rigs/rivian-r1t.mjs : builds client/games/rig-hero/models/rivian-r1t.glb.
// Rivian R1T: a smooth four-door pickup with the two upright oval lamps and the light bar across the nose, a dark
// glass roof, the gear tunnel door between cab and rear wheel, a covered bed and one red bar across the tailgate.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 5.51,
  a0 = 1.82,
  a1 = 2.4,
  b0 = 3.72,
  b1 = 3.86;
await truck("rivian-r1t", {
  mats: (mat) => ({ rim: mat("Rim", 0x2a2c2f, 0.75, 0.3), bright: mat("Machined", 0xc4c7ca, 0.9, 0.22) }),
  body: {
    s0: 0.1,
    s1: 5.42,
    plan: curve([[0.1, 0.8], [0.25, 0.93], [0.7, 0.975], [1.5, 0.985], [5.0, 0.985], [5.3, 0.97], [5.42, 0.93]]),
    shoulder: curve([[0.1, 1.03], [0.4, 1.09], [a0, 1.17], [a0 + 0.5, 1.21], [L, 1.22]]),
    top: curve([[0.1, 1.06], [0.4, 1.13], [a0, 1.19], [a0 + 0.3, 1.21], [L, 1.22]]),
    rocker: 0.5,
    waist: 0.6,
    tuck: 0.05,
    tumble: 0.03,
    rs: 0.07,
    crownP: 2.6,
  },
  arch: { W: 0.53, H: 0.5, n: 2.7 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.785, crown: 0.03, roofR: 0.05, tumble: 0.16, bow: 0.1, backBow: 0.0, frame: M.black, roofMat: M.paint, pillars: [[2.98, 0.04, 0.08, M.black]], pillarW: 0.07, backW: 0.14, backFrame: M.paint, privacy: 3.0 }),
  wheels: (M) => ({ tw: 0.275, rimR: 0.58, tread: "at", face: "split", n: 5, dish: 0.15, lugs: 5, cap: M.black, faceMat: M.bright }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, topAt, topPatch, edgeX } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.02], [0.035, 0.022], [0.06, 0.008], [0.065, 0]], { n: 40 });
    patch(M.trim, 1.44, 3.8, 0.5, 0.6, { off: 0.01, ny: 2 });
    seam([[1.6, 0.5], [1.6, 1.1], [1.8, 1.17]]);
    seam([[2.96, 0.5], [2.96, 1.2]]);
    seam([[3.62, 0.94], [3.82, 1.2]]);
    seam([[3.62, 0.94], [3.6, 0.6]]);
    // the gear tunnel door, flush handles, charge flap
    for (const p of [[[3.86, 0.86], [4.2, 0.86]], [[4.2, 0.86], [4.2, 1.14]], [[4.2, 1.14], [3.86, 1.14]]]) seam(p, 0.006);
    handles([[2.78, 1.08], [3.64, 1.1]], { m: M.paint, w: 0.16, h: 0.03 });
    seamTop([[0.2, 0.84], [1.76, 0.88]], 0.008);
    S.mirror([flankX(1.95, 1.2) - 0.02, 1.26, zs(2.05)], { w: 0.2, h: 0.13, arm: 0.06, m: M.black, back: M.paint });
    S.wiper([-0.2, 1.2, zs(a0 - 0.02)], [-0.58, 1.36, zs(a0 + 0.22)]);
    S.wiper([0.5, 1.2, zs(a0 - 0.02)], [0.12, 1.36, zs(a0 + 0.22)]);
    S.box(M.black, 0, 1.19, zs(a0 - 0.07), 1.56, 0.012, 0.12);
    // the glass roof
    S.box(M.privacy, 0, 1.865, zs(3.05), 1.16, 0.012, 1.1, { b: 0.004 });
    // the face: light bar, the two stadium lamps, lower intake
    const zf = zs(0.1);
    S.box(M.black, 0, 0.98, zf - 0.002, 1.7, 0.05, 0.02, { b: 0.008 });
    S.box(M.day, 0, 0.98, zf - 0.014, 1.16, 0.022, 0.008, { b: 0.003 });
    const stadium = (x, w, h) => fillet([[x - w / 2, 0.98 - h / 2], [x + w / 2, 0.98 - h / 2], [x + w / 2, 0.98 + h / 2], [x - w / 2, 0.98 + h / 2]], w / 2, 6);
    for (const sx of [-1, 1]) {
      S.extrude(M.black, stadium(sx * 0.68, 0.13, 0.3), 0.04, { at: zf - 0.03, bevel: 0.008 });
      S.extrude(M.day, stadium(sx * 0.68, 0.1, 0.27), 0.01, { at: zf - 0.036, holes: [stadium(sx * 0.68, 0.06, 0.23)] });
      S.extrude(M.lens, stadium(sx * 0.68, 0.06, 0.23), 0.008, { at: zf - 0.034 });
    }
    bumper(M.trim, "front", { yb: v.hApp, h: 0.26, depth: 0.14, hw: 0.97, sweep: 0.12, bevel: 0.04 });
    S.mesh(M.black, 0, v.hApp + 0.15, zs(0) - 0.01, 1.0, 0.1, 14, 3, { t: 0.008, d: 0.012 });
    for (const sx of [-1, 1]) S.ring(M.steel, sx * 0.5, v.hApp + 0.05, zs(0.01), 0.03, 0.01, { axis: "x", n: 12 });
    // the bed: tonneau, rails, tailgate with the light bar, bumper
    topPatch(M.trim, b1 + 0.08, 5.36, (s) => edgeX(s) - 0.06, 0.004, { n: 10, nx: 2 });
    for (let i = 0; i < 6; i++) S.box(M.black, 0, 1.228, zs(mix(b1 + 0.2, 5.3, i / 5)), 1.6, 0.006, 0.012);
    const zr = zs(5.42);
    S.box(M.paint, 0, 0.95, zr + 0.003, 1.6, 0.46, 0.012, { b: 0.004 });
    S.box(M.black, 0, 1.13, zr + 0.004, 1.86, 0.05, 0.02, { b: 0.008 });
    S.box(M.tail, 0, 1.13, zr + 0.016, 1.8, 0.022, 0.008);
    for (const sx of [-1, 1]) S.box(M.tail, sx * 0.9, 1.02, zr + 0.0, 0.04, 0.24, 0.03, { b: 0.008 });
    S.box(M.black, 0, 1.03, zr + 0.012, 0.2, 0.03, 0.012, { b: 0.004 });
    bumper(M.trim, "rear", { yb: v.hDep, h: 0.2, depth: 0.1, hw: 0.97, sweep: 0.07, bevel: 0.03 });
    S.box(M.alloy, 0, v.hDep + 0.1, zs(L) + 0.003, 0.3, 0.13, 0.005);
    c.drawCabin({ rows: [[2.42, "pair"], [3.18, "bench", { back: 0.52 }]], m: M.leather });
    c.drawUnder({});
  },
});
