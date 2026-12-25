// node tools/rig-hero/rigs/humvee.mjs : builds client/games/rig-hero/models/humvee.glb.
// AM General HMMWV with the four-door hard top and slant back: a wide flat body, the bonnet falling to a slotted
// grille with the lamps set in, flat two-pane screen, doors pressed with an X, the air intake on the wing and
// eight-bolt wheels. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 4.64,
  a0 = 1.98,
  a1 = 2.16,
  b0 = 3.62,
  b1 = 4.5;
const wheels = (M) => ({ tw: 0.31, rimR: 0.46, tread: "mt", face: "steel", n: 12, dish: 0.35, faceMat: M.rim, rimMat: M.rim, cap: M.rim, lugs: 8, beadlock: M.rim });
await truck("humvee", {
  mats: (mat) => ({ paint: mat("Paint", 0xb89a66, 0.05, 0.6, { clearcoat: 0.6, clearcoatRoughness: 0.7 }), rim: mat("Rim", 0xa88c5c, 0.15, 0.6), roof: mat("Roof", 0xb89a66, 0.05, 0.62) }),
  kinks: [a0],
  body: {
    s0: 0.1,
    s1: 4.56,
    plan: curve([[0.1, 0.98], [0.3, 1.04], [4.4, 1.04], [4.56, 1.03]]),
    shoulder: line([[0.1, 0.98], [0.5, 1.1], [a0 - 0.02, 1.26], [a0 + 0.02, 1.32], [L, 1.32]]),
    top: line([[0.1, 1.0], [0.5, 1.14], [a0 - 0.02, 1.3], [a0 + 0.02, 1.32], [L, 1.32]]),
    rocker: 0.62,
    waist: 0.9,
    tuck: 0,
    tumble: 0,
    rs: 0.03,
    crownP: 10,
    lip: 0.08,
  },
  arch: { W: 0.6, H: 0.55, n: 4.5, lift: 0.0 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.75, crown: 0.012, roofR: 0.03, tumble: 0.05, inset: 0.03, bow: 0, backBow: 0, backGlass: M.paint, pillars: [[2.86, 0, 0.1, M.paint]], pillarW: 0.09, backW: 0.1, sideGlass: [[M.glass, a0, 3.56], [M.paint, 3.56, b1]], roofMat: M.paint, post: M.paint }),
  wheels,
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, patch, side, rail, topAt } = c;
    // bonnet: raised louvred vent, lifting eyes, hold-downs; the intake on the right wing
    S.box(M.paint, 0, topAt(1.1, 0)[1] + 0.02, zs(1.1), 0.7, 0.045, 0.6, { b: 0.012, rx: -0.14 });
    for (let i = 0; i < 9; i++) S.box(M.black, 0, topAt(0.86 + i * 0.06, 0)[1] + 0.046, zs(0.86 + i * 0.06), 0.6, 0.006, 0.03, { rx: -0.14 });
    for (const sx of [-1, 1]) {
      S.ring(M.steel, sx * 0.5, topAt(0.4, 0.5)[1] + 0.03, zs(0.4), 0.03, 0.009, { axis: "x", n: 12 });
      S.box(M.black, sx * 1.045, 1.1, zs(1.5), 0.016, 0.08, 0.03);
    }
    S.rod(M.paint, [0.82, 1.2, zs(1.62)], [0.82, 1.46, zs(1.62)], 0.045, { n: 12 });
    S.disc(M.paint, 0.82, 1.5, zs(1.62), 0.085, 0.07, { axis: "y", n: 16, r2: 0.06 });
    seamTop([[0.14, 0.9], [a0 - 0.04, 0.94]], 0.01);
    // the face: slotted grille with lamps set into it, blackout lamps, bumper with shackles
    const zf = zs(0.1);
    const slots = seq(7, (i) => rect(-0.3 + i * 0.1, 0.8, 0.055, 0.22, 0.012, 2));
    S.extrude(M.paint, rect(0, 0.8, 1.96, 0.36, 0.02), 0.03, { at: zf - 0.028, bevel: 0.006, holes: [...slots, circle(0.66, 0.8, 0.1, 20).reverse(), circle(-0.66, 0.8, 0.1, 20).reverse()] });
    S.box(M.black, 0, 0.8, zf + 0.03, 1.7, 0.3, 0.01);
    S.lampRound(0.66, 0.8, zf + 0.012, 0.09, { bezel: M.black, bw: 0.008 });
    S.lampRound(0.86, 0.86, zf - 0.03, 0.035, { bezel: M.black, bw: 0.006, glow: M.amber, lens: false, depth: 0.02 });
    S.lampRound(0.86, 0.74, zf - 0.03, 0.028, { bezel: M.black, bw: 0.006, lens: false, depth: 0.02 });
    bumper(M.paint, "front", { yb: v.hApp, h: 0.13, depth: 0.1, hw: 1.04, sweep: 0, bevel: 0.008 });
    for (const sx of [-1, 1]) {
      S.box(M.paint, sx * 0.45, v.hApp + 0.065, zs(0.12), 0.08, 0.12, 0.14);
      S.ring(M.steel, sx * 0.45, v.hApp + 0.05, zs(0.02), 0.04, 0.012, { axis: "y", n: 14 });
    }
    // sides: doors with the X pressing, handles, mirrors, the sill
    for (const [d0, d1] of [[2.02, 2.84], [2.9, 3.7]]) {
      seam([[d0, 0.64], [d0, 1.3]]);
      seam([[d1, 0.64], [d1, 1.3]]);
      seam([[d0 + 0.04, 0.68], [d1 - 0.04, 1.26]], 0.012, M.paint, 0.006);
      seam([[d0 + 0.04, 1.26], [d1 - 0.04, 0.68]], 0.012, M.paint, 0.006);
      S.box(M.black, flankX(d1 - 0.1, 1.2) + 0.012, 1.2, zs(d1 - 0.1), 0.02, 0.03, 0.1, { two: true, b: 0.006 });
    }
    archTrim(M.paint, [[-0.016, -0.004], [0, 0.01], [0.025, 0.01], [0.03, 0]], { n: 40 });
    S.mirror([1.0, 1.5, zs(a0 + 0.06)], { w: 0.14, h: 0.22, arm: 0.14, m: M.black });
    // flat two-pane screen: centre post, wipers from above
    S.bar(M.paint, [0, 1.3, zs(a0 + 0.02)], [0, 1.76, zs(a1 + 0.02)], 0.05, 0.05);
    S.wiper([-0.5, 1.72, zs(a1 - 0.0)], [-0.62, 1.42, zs(a0 + 0.05)]);
    S.wiper([0.5, 1.72, zs(a1 - 0.0)], [0.38, 1.42, zs(a0 + 0.05)]);
    // slant back: its ribs, the tail lamps, tailgate, antenna, bumper
    for (const sx of [-0.5, 0, 0.5]) S.bar(M.paint, [sx * 1.5, 1.775, zs(b0 + 0.02)], [sx * 1.5, 1.335, zs(b1 - 0.0)], 0.05, 0.03);
    const zr = zs(4.56);
    S.box(M.paint, 0, 0.98, zr + 0.004, 1.5, 0.5, 0.014, { b: 0.006 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.9, 0.98, zr + 0.004, 0.16, 0.3, 0.02, { b: 0.006 });
      S.lampRound(sx * 0.9, 1.06, zr + 0.016, 0.045, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.tail, lens: false, depth: 0.02 });
      S.lampRound(sx * 0.9, 0.92, zr + 0.016, 0.04, { two: false, dir: 1, bezel: M.black, bw: 0.006, glow: M.amber, lens: false, depth: 0.02 });
      S.box(M.paint, sx * 0.6, v.hDep + 0.07, zs(L) - 0.04, 0.5, 0.14, 0.08, { b: 0.008 });
      S.ring(M.steel, sx * 0.5, v.hDep + 0.04, zs(L) - 0.03, 0.035, 0.011, { axis: "y", n: 12 });
    }
    S.box(M.paint, 0, v.hDep + 0.065, zs(L) - 0.045, 2.0, 0.13, 0.05);
    S.box(M.steel, 0, v.hDep + 0.05, zs(L) - 0.02, 0.1, 0.1, 0.1, { b: 0.02 });
    S.rod(M.black, [-0.98, 1.32, zs(4.3)], [-0.98, 1.5, zs(4.3)], 0.02, { n: 8 });
    S.rod(M.black, [-0.98, 1.5, zs(4.3)], [-0.98, 2.84, zs(4.42)], 0.005, { n: 5 });
    c.drawCabin({ rows: [[2.38, "pair", { w: 0.5 }], [3.2, "pair", { w: 0.5 }]], m: M.leather });
    c.drawUnder({ exhaust: "left" });
  },
});
