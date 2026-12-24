// node tools/rig-hero/rigs/audi-quattro-s1.mjs : builds client/games/rig-hero/models/audi-quattro-s1.glb.
// Audi Sport Quattro S1 E2, the short Group B car: an upright nose with four lamps and a row of rally lamps, the
// snow-plough dam with its winglets, boxed arches, vents in the bonnet, the two-level rear wing, white with yellow,
// grey and red bands climbing to the tail. Built on the body kit; the lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 4.24,
  a0 = 1.52,
  a1 = 1.98,
  b0 = 2.78,
  b1 = 3.42;
await truck("audi-quattro-s1", {
  mats: (mat) => ({ rim: mat("Rim", 0xf4f4f0, 0.3, 0.4), yellow: mat("Yellow", 0xf5c20a, 0.2, 0.4), grey: mat("Grey", 0x4a4d52, 0.2, 0.4), red: mat("Red", 0xb81616, 0.2, 0.4), flapm: mat("Flap", 0xb01818, 0, 0.8), lamp: mat("Lamp", 0xfff2b0, 0.1, 0.2, { emissive: 0xffe9a0, emissiveIntensity: 1.6 }) }),
  body: {
    s0: 0.1,
    s1: 4.2,
    plan: curve([[0.1, 0.8], [0.22, 0.86], [0.6, 0.875], [2.2, 0.875], [3.8, 0.87], [4.2, 0.84]]),
    shoulder: curve([[0.1, 0.86], [0.5, 0.89], [a0, 0.93], [2.4, 0.95], [b1, 0.98], [L, 0.985]]),
    top: curve([[0.1, 0.88], [0.5, 0.92], [a0, 0.95], [2.4, 0.95], [b1, 1.0], [L, 1.01]]),
    rocker: 0.24,
    waist: 0.6,
    tuck: 0.04,
    tumble: 0.03,
    rs: 0.035,
    crownP: 3,
    crease: [{ y: () => 0.74, d: 0.01, w: 0.035 }],
  },
  arch: { W: 0.375, H: 0.39, n: 3.6 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.27, crown: 0.03, roofR: 0.045, tumble: 0.13, bow: 0.07, backBow: 0.03, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [[2.5, 0.03, 0.07, M.black]], pillarW: 0.07, backW: 0.16, privacy: 9, sideGlass: [[M.glass, a0, 2.95]] }),
  wheels: (M) => ({ tw: 0.25, rimR: 0.62, tread: "at", face: "wagon", n: 12, dish: 0.3, lugs: 5, cap: M.rim, capR: 0.16 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, archTrim, bumper, handles, patch, topAt, side, sideTop, belt, flap } = c;
    S.sheet(M.paint, seq(11, (i) => { const s = mix(2.92, b1 - 0.01, i / 10); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    // the boxed arches
    archTrim(M.paint, [[-0.03, -0.004], [-0.01, 0.05], [0.07, 0.058], [0.1, 0.03], [0.105, 0]], { n: 44 });
    // the works colours, climbing from behind the front wheel to the tail
    const base = (s) => 0.4 + Math.max(0, s - 1.4) * 0.13;
    patch(M.yellow, 1.42, 2.8, base, (s) => base(s) + 0.085, { off: 0.005, ny: 2 });
    patch(M.grey, 1.42, 2.8, (s) => base(s) + 0.085, (s) => base(s) + 0.17, { off: 0.005, ny: 2 });
    patch(M.red, 1.42, 2.8, (s) => base(s) + 0.17, (s) => base(s) + 0.255, { off: 0.005, ny: 2 });
    patch(M.yellow, 3.62, 4.18, base, (s) => base(s) + 0.085, { off: 0.005, ny: 2 });
    patch(M.grey, 3.62, 4.18, (s) => base(s) + 0.085, (s) => base(s) + 0.17, { off: 0.005, ny: 2 });
    patch(M.red, 3.62, 4.18, (s) => Math.min(0.96, base(s) + 0.17), (s) => Math.min(0.965, base(s) + 0.255), { off: 0.005, ny: 2 });
    patch(M.black, 1.4, 2.82, 0.24, 0.3, { off: 0.012, ny: 2 });
    seam([[1.5, 0.26], [1.5, 0.92]]);
    seam([[2.5, 0.26], [2.5, 0.94]]);
    handles([[2.38, 0.84]], { m: M.black, w: 0.12, h: 0.025 });
    seamTop([[0.2, 0.78], [1.5, 0.8]], 0.008);
    // bonnet vents
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.36, topAt(0.75, 0.36)[1] + 0.006, zs(0.75), 0.36, 0.01, 0.3, { b: 0.004, rx: -0.05 });
      for (let i = 0; i < 5; i++) S.box(M.paint, sx * 0.36, topAt(0.64 + i * 0.055, 0.36)[1] + 0.014, zs(0.64 + i * 0.055), 0.34, 0.006, 0.02, { rx: -0.5 });
    }
    S.box(M.black, 0, topAt(1.2, 0)[1] + 0.006, zs(1.2), 0.5, 0.01, 0.16, { b: 0.004 });
    S.mirror([flankX(1.66, 0.95) - 0.01, 1.0, zs(1.7)], { w: 0.15, h: 0.09, arm: 0.08, m: M.paint });
    S.wiper([-0.15, 0.96, zs(a0 - 0.01)], [-0.5, 1.1, zs(a0 + 0.2)]);
    S.wiper([0.45, 0.96, zs(a0 - 0.01)], [0.1, 1.1, zs(a0 + 0.2)]);
    // roof vent and aerial
    S.box(M.black, 0, 1.352, zs(2.2), 0.3, 0.012, 0.22, { b: 0.004 });
    S.rod(M.black, [0.3, 1.34, zs(2.6)], [0.3, 1.75, zs(2.75)], 0.004);
    // the face: grille with the rings' bar, four lamps, four rally lamps, the dam
    const zf = zs(0.1);
    S.box(M.black, 0, 0.74, zf - 0.006, 1.56, 0.17, 0.03, { b: 0.01 });
    S.slats(M.grey, 0, 0.74, zf - 0.022, 0.66, 0.13, 5, { t: 0.008, d: 0.02 });
    for (const sx of [-1, 1]) {
      for (const x of [0.46, 0.66]) S.lampRect(sx * x, 0.74, zf - 0.022, 0.17, 0.12, { two: false, bezel: M.chrome, bw: 0.008 });
      S.box(M.amber, sx * 0.8, 0.6, zf - 0.006, 0.12, 0.04, 0.02);
      for (const x of [0.14, 0.4]) S.lampRound(sx * x, 0.6, zf - 0.06, 0.085, { bezel: M.black, two: false });
    }
    bumper(M.paint, "front", { yb: v.hApp, h: 0.34, depth: 0.2, hw: 0.92, sweep: 0.05, bevel: 0.02 });
    S.box(M.black, 0, v.hApp + 0.1, zs(-0.004), 1.2, 0.1, 0.02, { b: 0.006 });
    for (const sx of [-1, 1]) S.box(M.paint, sx * 0.95, v.hApp + 0.12, zs(0.2), 0.02, 0.24, 0.42, { b: 0.006 });
    // the tail: louvred hatch, lamps, the two-level wing, mud flaps
    const zr = zs(4.2);
    S.box(M.paint, 0, 0.66, zr - 0.012, 1.66, 0.62, 0.02);
    S.box(M.black, 0, 0.82, zr + 0.0, 1.62, 0.16, 0.03, { b: 0.01 });
    for (const sx of [-1, 1]) {
      S.box(M.tail, sx * 0.62, 0.82, zr + 0.016, 0.34, 0.11, 0.01);
      S.box(M.amber, sx * 0.84, 0.82, zr + 0.016, 0.08, 0.11, 0.01);
      S.box(M.paint, sx * 0.86, 1.2, zs(3.95), 0.02, 0.44, 0.5, { b: 0.006 });
    }
    S.box(M.paint, 0, 1.2, zs(3.98), 1.72, 0.025, 0.42, { b: 0.008, rx: -0.2 });
    S.box(M.paint, 0, 1.38, zs(4.02), 1.72, 0.025, 0.34, { b: 0.008, rx: -0.32 });
    for (let i = 0; i < 5; i++) S.box(M.black, 0, 1.02 + 0.0, zs(3.5 + i * 0.07), 1.2, 0.008, 0.035, { rx: 0.2 });
    bumper(M.paint, "rear", { yb: v.hDep, h: 0.2, depth: 0.14, hw: 0.88, sweep: 0.03, bevel: 0.015 });
    S.disc(M.chrome, 0.5, v.hDep + 0.05, zs(L) - 0.04, 0.04, 0.12, { n: 14 });
    flap(1, { w: 0.24, h: 0.26, m: M.flapm });
    flap(0, { w: 0.22, h: 0.2, m: M.flapm });
    c.drawCabin({ rows: [[2.05, "pair", { back: 0.56 }]], m: M.black });
    // the roll cage hoop behind the seats
    S.tube(M.steel, [[-0.6, 0.4, zs(2.7)], [-0.56, 1.2, zs(2.7)], [0.56, 1.2, zs(2.7)], [0.6, 0.4, zs(2.7)]], 0.02, { n: 8 });
    c.drawUnder({ exhaust: false, tank: false });
  },
});
