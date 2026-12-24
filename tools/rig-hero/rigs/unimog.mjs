// node tools/rig-hero/rigs/unimog.mjs : builds client/games/rig-hero/models/unimog.glb.
// Mercedes-Benz Unimog U 4023: the short sloping bonnet and tall cab over the front axle, the big star on a black
// grille, a steel bumper with a winch plate, the raised air intake on the screen pillar, steps up to the doors, a
// drop-side bed on a ladder frame with a headboard, tool boxes and tanks under it, and single 365/80 R20 tyres.
// Built on the body kit; the lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { bed } from "./ford-bits.mjs";
const L = 6.0,
  a0 = 1.36,
  a1 = 1.54,
  b0 = 2.86,
  b1 = 2.92,
  bedA = 3.14,
  bedB = 5.88;
await truck("unimog", {
  mats: (mat) => ({ paint: mat("Paint", 0x56683f, 0.1, 0.55, { clearcoat: 0.55, clearcoatRoughness: 0.5 }), rim: mat("Rim", 0x1e1f21, 0.5, 0.5), liner: mat("Bed", 0x6d5a3c, 0, 0.9), frame: mat("Frame", 0x1c1d1f, 0.4, 0.6) }),
  body: {
    s0: 0.14,
    s1: 5.96,
    plan: curve([[0.14, 0.98], [0.3, 1.08], [0.6, 1.1], [b1, 1.1], [3.0, 1.14], [5.96, 1.14]]),
    shoulder: line([[0.14, 1.56], [a0 - 0.02, 1.78], [a0 + 0.04, 1.86], [b1, 1.86], [3.02, 1.74], [L, 1.74]]),
    top: line([[0.14, 1.6], [a0 - 0.02, 1.84], [a0 + 0.04, 1.86], [b1, 1.86], [3.02, 1.74], [L, 1.74]]),
    rocker: line([[0.14, 1.0], [b1 + 0.02, 1.0], [3.0, 1.26], [L, 1.26]]),
    waist: 0.6,
    tuck: 0.02,
    tumble: 0.02,
    rs: 0.04,
    crownP: 4,
    open: [[bedA, bedB]],
    lip: 0.05,
  },
  arch: { W: 0.66, H: 0.64, n: 3.4, rear: { off: true } },
  cab: (M) => ({ a0, a1, b0, b1, rail: 2.68, crown: 0.04, roofR: 0.06, tumble: 0.08, inset: 0.01, bow: 0.05, backBow: 0, pillars: [], pillarW: 0.09, privacy: 9 }),
  wheels: (M) => ({ tw: 0.36, rimR: 0.5, tread: "bar", face: "steel", n: 10, dish: 0.6, lugs: 10, cap: M.rim, capR: 0.3 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, topAt, r, aR } = c;
    archTrim(M.black, [[-0.02, -0.004], [-0.004, 0.05], [0.05, 0.05], [0.075, 0.012], [0.08, 0]], { n: 40, which: [0] });
    seam([[1.5, 1.02], [1.5, 1.85]]);
    seam([[2.6, 1.02], [2.6, 1.85]]);
    handles([[2.46, 1.62]], { m: M.black, w: 0.14, h: 0.05 });
    // steps up to the cab, mirrors on long arms, the raised air intake
    for (const sx of [-1, 1]) {
      S.box(M.frame, sx * 1.06, 0.78, zs(2.05), 0.2, 0.03, 0.5, { b: 0.008 });
      S.box(M.frame, sx * 1.06, 0.52, zs(2.05), 0.2, 0.03, 0.44, { b: 0.008 });
      for (const s of [1.84, 2.26]) S.rod(M.frame, [sx * 1.1, 0.52, zs(s)], [sx * 1.06, 1.0, zs(s)], 0.014);
      S.tube(M.black, [[sx * 1.08, 2.0, zs(a0 + 0.1)], [sx * 1.34, 2.1, zs(a0 + 0.06)], [sx * 1.34, 2.5, zs(a0 + 0.06)], [sx * 1.08, 2.6, zs(a0 + 0.14)]], 0.012, { n: 6 });
      S.box(M.black, sx * 1.36, 2.3, zs(a0 + 0.07), 0.03, 0.36, 0.2, { b: 0.01 });
    }
    S.tube(M.black, [[1.06, 1.8, zs(a0 - 0.1)], [1.1, 2.3, zs(a0 + 0.02)], [1.1, 2.86, zs(a0 + 0.14)]], 0.045, { n: 10 });
    S.disc(M.black, 1.1, 2.92, zs(a0 + 0.15), 0.075, 0.12, { axis: "y", n: 14 });
    S.wiper([-0.3, 1.92, zs(a0 + 0.0)], [-0.6, 2.4, zs(a0 + 0.07)]);
    S.wiper([0.5, 1.92, zs(a0 + 0.0)], [0.2, 2.4, zs(a0 + 0.07)]);
    for (const sx of [-1, 1]) S.box(M.amber, sx * 0.7, 2.79, zs(a1 + 0.1), 0.1, 0.03, 0.06, { b: 0.008 });
    // the face: black grille with the star, lamps in the bumper
    const zf = zs(0.14);
    S.box(M.black, 0, 1.32, zf - 0.006, 1.5, 0.4, 0.03, { b: 0.012 });
    S.slats(M.trim, 0, 1.32, zf - 0.03, 1.4, 0.32, 5, { t: 0.016, d: 0.02, tilt: 0 });
    S.ring(M.chrome, 0, 1.32, zf - 0.05, 0.12, 0.012, { n: 28 });
    for (let i = 0; i < 3; i++) S.rod(M.chrome, [0, 1.32, zf - 0.05], [0.115 * Math.sin((i * 2 * PI) / 3), 1.32 + 0.115 * Math.cos((i * 2 * PI) / 3), zf - 0.05], 0.009);
    bumper(M.frame, "front", { yb: v.hApp, h: 0.3, depth: 0.16, hw: 1.14, sweep: 0.03, bevel: 0.02 });
    for (const sx of [-1, 1]) {
      S.lampRect(sx * 0.82, v.hApp + 0.16, zs(0.0), 0.26, 0.14, { two: false, bezel: M.black, bw: 0.012 });
      S.box(M.amber, sx * 1.04, v.hApp + 0.16, zs(0.0), 0.1, 0.1, 0.02);
    }
    S.box(M.steel, 0, v.hApp + 0.15, zs(-0.01), 0.5, 0.22, 0.03, { b: 0.008 });
    S.ring(M.steel, 0, v.hApp + 0.08, zs(-0.03), 0.04, 0.014, { axis: "x", n: 12 });
    // the bed: board floor, drop sides with their posts and latches, headboard, frame, boxes and tanks beneath
    bed(c, bedA, bedB, { floor: 1.3, m: M.liner, lip: 0.05 });
    S.box(M.paint, 0, 1.6, zs(3.06), 2.2, 0.7, 0.05, { b: 0.01 });
    for (let i = 0; i < 4; i++) S.box(M.frame, mix(-0.9, 0.9, i / 3), 1.62, zs(3.03), 0.05, 0.66, 0.03);
    for (const sx of [-1, 1]) {
      for (const s of [3.1, 4.05, 5.0, 5.94]) S.box(M.frame, sx * 1.15, 1.5, zs(s), 0.03, 0.5, 0.06);
      S.box(M.frame, sx * 0.42, 1.12, zs(3.4), 0.09, 0.2, 5.0, { b: 0.01 });
      S.box(M.frame, sx * 0.85, 1.0, zs(3.55), 0.5, 0.4, 0.6, { b: 0.03 }); // tool box
      S.disc(M.steel, sx * 0.85, 0.98, zs(4.3), 0.24, 0.6, { axis: "z", n: 20 }); // tank
      S.box(M.frame, sx * 0.98, 1.2, zs(aR), 0.4, 0.03, 1.4, { b: 0.01 }); // mudguard over the rear wheel
      S.box(M.frame, sx * 0.98, 1.0, zs(aR + 0.72), 0.36, 0.44, 0.012);
    }
    const zr = zs(5.96);
    S.box(M.paint, 0, 1.5, zr + 0.003, 2.24, 0.46, 0.012, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.box(M.frame, sx * 0.9, 1.08, zr - 0.04, 0.3, 0.14, 0.06, { b: 0.01 });
      S.box(M.tail, sx * 0.94, 1.08, zr - 0.008, 0.12, 0.09, 0.01);
      S.box(M.amber, sx * 0.82, 1.08, zr - 0.008, 0.08, 0.09, 0.01);
    }
    S.box(M.frame, 0, v.hDep + 0.06, zs(L) - 0.06, 1.9, 0.12, 0.1, { b: 0.01 });
    S.box(M.steel, 0, v.hDep + 0.04, zs(L) - 0.01, 0.1, 0.08, 0.1);
    c.drawCabin({ rows: [[1.9, "pair"]], m: M.cabin });
    c.drawUnder({ exhaust: "right" });
  },
});
