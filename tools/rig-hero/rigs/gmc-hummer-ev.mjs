// node tools/rig-hero/rigs/gmc-hummer-ev.mjs : builds client/games/rig-hero/models/gmc-hummer-ev.glb.
// GMC Hummer EV pickup: wide and square, the nose one light bar in six blocks between upright lamps, a power dome,
// big squared arches in black, the black roof of lift-out panels, sail panels running back onto the bed, red tow
// hooks over a tall skid plate. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
const L = 5.51,
  a0 = 2.0,
  a1 = 2.32,
  b0 = 3.92,
  b1 = 4.02;
await truck("gmc-hummer-ev", {
  mats: (mat) => ({ rim: mat("Rim", 0x26282b, 0.75, 0.3), bright: mat("Machined", 0xc4c7ca, 0.9, 0.22), hook: mat("Hook", 0xc8201c, 0.3, 0.4), skid: mat("Skid", 0xa9acaf, 0.8, 0.38) }),
  body: {
    s0: 0.12,
    s1: 5.42,
    plan: curve([[0.12, 0.93], [0.24, 1.02], [0.6, 1.04], [5.1, 1.04], [5.34, 1.03], [5.42, 0.99]]),
    shoulder: curve([[0.12, 1.2], [0.5, 1.23], [a0, 1.27], [a0 + 0.3, 1.33], [L, 1.33]]),
    top: curve([[0.12, 1.22], [0.5, 1.26], [a0, 1.29], [a0 + 0.2, 1.33], [L, 1.33]]),
    rocker: 0.6,
    waist: 0.75,
    tuck: 0.03,
    tumble: 0.015,
    rs: 0.045,
    crownP: 5,
    lip: 0.09,
    crease: [{ y: () => 1.16, d: -0.012, w: 0.03, step: true }],
  },
  arch: { W: 0.58, H: 0.55, n: 3.6 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.92, crown: 0.02, roofR: 0.05, tumble: 0.1, inset: 0.03, bow: 0.05, backBow: 0.0, frame: M.black, pillars: [[3.08, 0.02, 0.09, M.black]], pillarW: 0.09, backW: 0.1, privacy: 3.1 }),
  wheels: (M) => ({ tw: 0.31, rimR: 0.52, tread: "mt", face: "split", n: 6, dish: 0.25, lugs: 8, cap: M.black, faceMat: M.bright }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, side, topAt, topPatch, edgeX } = c;
    archTrim(M.trim, [[-0.02, -0.004], [-0.004, 0.045], [0.07, 0.05], [0.13, 0.02], [0.14, 0]], { n: 44 });
    patch(M.trim, 1.56, 3.78, 0.6, 0.74, { off: 0.014, ny: 2 });
    S.box(M.black, 1.06, 0.6, zs(2.7), 0.14, 0.04, 2.1, { b: 0.012, two: true }); // rock sliders
    seam([[1.7, 0.6], [1.7, 1.2], [1.94, 1.27]]);
    seam([[3.06, 0.6], [3.06, 1.32]]);
    seam([[3.8, 1.02], [3.98, 1.32]]);
    seam([[3.8, 1.02], [3.8, 0.74]]);
    handles([[2.88, 1.22], [3.8, 1.22]], { m: M.black, w: 0.16, h: 0.035 });
    S.box(M.black, flankX(1.3, 1.02) + 0.006, 1.02, zs(1.3), 0.012, 0.07, 0.3, { two: true, b: 0.004 });
    // power dome and its vents
    topPatch(M.paint, 0.2, 1.9, (s) => mix(0.5, 0.62, (s - 0.2) / 1.7), (s, x) => 0.035 * (1 - Math.pow(Math.abs(x) / mix(0.5, 0.62, (s - 0.2) / 1.7), 8)) * Math.min(1, (s - 0.2) / 0.2), { n: 12, nx: 14 });
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.3, topAt(1.5, 0)[1] + 0.037, zs(1.5), 0.28, 0.006, 0.2);
    seamTop([[0.18, 0.92], [1.94, 0.95]], 0.008);
    S.mirror([flankX(2.1, 1.3) - 0.02, 1.38, zs(2.14)], { w: 0.22, h: 0.16, arm: 0.07, m: M.black });
    S.wiper([-0.2, 1.33, zs(a0 - 0.01)], [-0.6, 1.54, zs(a0 + 0.14)]);
    S.wiper([0.55, 1.33, zs(a0 - 0.01)], [0.15, 1.54, zs(a0 + 0.14)]);
    S.box(M.black, 0, 1.3, zs(a0 - 0.06), 1.7, 0.012, 0.1);
    // roof panels: four lift-out glass panels and the bar between them
    for (const sx of [-1, 1]) for (const s of [2.75, 3.4]) S.box(M.privacy, sx * 0.4, 1.997, zs(s), 0.7, 0.01, 0.56, { b: 0.004 });
    for (const sx of [-0.5, 0, 0.5]) S.box(M.amber, sx * 0.5, 1.99, zs(a1 + 0.06), 0.06, 0.02, 0.03, { b: 0.006 });
    // sail panels onto the bed, the tonneau
    for (const sx of [-1, 1]) S.extrude(M.black, [[zs(b1 - 0.06), 1.33], [zs(4.7), 1.33], [zs(b0 + 0.02), 1.9]], 0.07, { plane: "zy", at: sx > 0 ? side(4.2, 1.4)[0] - 0.07 : -side(4.2, 1.4)[0], bevel: 0.01 });
    topPatch(M.trim, b1 + 0.08, 5.36, (s) => edgeX(s) - 0.09, 0.004, { n: 10, nx: 2 });
    for (let i = 0; i < 5; i++) S.box(M.black, 0, 1.338, zs(mix(b1 + 0.3, 5.26, i / 4)), 1.66, 0.006, 0.012);
    // the face: six-block light bar between upright lamps, black lower face, skid plate, hooks
    const zf = zs(0.12);
    S.box(M.black, 0, 1.06, zf - 0.006, 1.96, 0.2, 0.03, { b: 0.012 });
    for (let i = 0; i < 6; i++) S.box(M.day, -0.52 + i * 0.208, 1.08, zf - 0.024, 0.18, 0.075, 0.01, { b: 0.006 });
    for (const sx of [-1, 1]) {
      S.box(M.day, sx * 0.76, 1.08, zf - 0.024, 0.03, 0.13, 0.01);
      S.box(M.lens, sx * 0.86, 1.07, zf - 0.024, 0.13, 0.13, 0.012, { b: 0.01 });
      S.box(M.amber, sx * 0.95, 1.07, zf + 0.0, 0.03, 0.12, 0.05);
    }
    S.box(M.trim, 0, 0.86, zf + 0.03, 1.96, 0.24, 0.1, { b: 0.02 });
    bumper(M.trim, "front", { yb: v.hApp, h: 0.12, depth: 0.14, hw: 1.03, sweep: 0.06, bevel: 0.02 });
    S.box(M.skid, 0, 0.82, zf + 0.02, 0.9, 0.22, 0.09, { b: 0.012, rx: 0.5 });
    for (const sx of [-1, 1]) {
      S.ring(M.hook, sx * 0.56, v.hApp + 0.06, zs(0.0), 0.04, 0.014, { axis: "x", n: 12 });
      S.lampRect(sx * 0.82, v.hApp + 0.06, zs(0.03), 0.12, 0.04, { two: false, bezel: M.black, bw: 0.008 });
    }
    // the tail
    const zr = zs(5.42);
    S.box(M.paint, 0, 1.05, zr + 0.003, 1.66, 0.5, 0.012, { b: 0.004 });
    S.box(M.black, 0, 1.2, zr + 0.01, 0.8, 0.06, 0.012, { b: 0.004 });
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.94, 1.08, zr - 0.006, 0.12, 0.42, 0.03, { b: 0.01 });
      for (let i = 0; i < 3; i++) S.box(M.tail, sx * 0.94, 0.94 + i * 0.13, zr + 0.012, 0.07, 0.1, 0.01, { b: 0.006 });
      S.ring(M.hook, sx * 0.5, v.hDep + 0.05, zs(L) - 0.01, 0.035, 0.012, { axis: "x", n: 12 });
    }
    bumper(M.trim, "rear", { yb: v.hDep, h: 0.18, depth: 0.1, hw: 1.03, sweep: 0.04, bevel: 0.025 });
    S.box(M.alloy, 0, v.hDep + 0.09, zs(L) + 0.003, 0.3, 0.13, 0.005);
    c.drawCabin({ rows: [[2.5, "pair"], [3.3, "bench", { back: 0.5 }]], m: M.leather });
    c.drawUnder({});
  },
});
