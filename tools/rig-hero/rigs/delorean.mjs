// node tools/rig-hero/rigs/delorean.mjs : builds client/games/rig-hero/models/delorean.glb.
// The DeLorean time machine: the brushed stainless wedge with grey bumpers, four square lamps, the black strip along
// the flank, gullwing door lines cut into the roof, louvres over the back window, and the film car's machinery: the
// flux bands round the body (material Coil, which js/gadgets.js lights as the car nears 88 mph), cables along the
// flanks, the two reactor vents and Mr. Fusion on the rear deck.
// Built on the body kit; the lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 4.26,
  a0 = 1.28,
  a1 = 2.1,
  b0 = 2.82,
  b1 = 3.72;
await truck("delorean", {
  mats: (mat) => ({ paint: mat("Paint", 0xc6c9cc, 1, 0.36, { clearcoat: 0.55, clearcoatRoughness: 0.55 }), rim: mat("Rim", 0xb9bcc0, 0.9, 0.3), fascia: mat("Fascia", 0x4a4d52, 0.2, 0.6), coil: mat("Coil", 0x9fc8ff, 0.3, 0.3, { emissive: 0x3fa0ff, emissiveIntensity: 0.25 }), cable: mat("Cable", 0x23252a, 0.3, 0.6), white: mat("White", 0xe9e9e4, 0.1, 0.4), brass: mat("Brass", 0xb08a3c, 0.9, 0.35) }),
  body: {
    s0: 0.1,
    s1: 4.18,
    plan: curve([[0.1, 0.86], [0.3, 0.94], [0.9, 0.965], [2.4, 0.97], [3.7, 0.975], [4.18, 0.95]]),
    shoulder: curve([[0.1, 0.57], [0.6, 0.67], [a0, 0.775], [2.4, 0.81], [3.3, 0.85], [b1, 0.87], [L, 0.88]]),
    top: curve([[0.1, 0.58], [0.6, 0.69], [a0, 0.79], [2.4, 0.81], [3.3, 0.86], [b1, 0.895], [L, 0.9]]),
    rocker: 0.2,
    waist: 0.5,
    tuck: 0.07,
    tumble: 0.03,
    rs: 0.03,
    crownP: 4,
    crease: [{ y: () => 0.56, d: 0.012, w: 0.03 }],
  },
  arch: { W: 0.37, H: 0.375, n: 2.6 },
  cab: (M) => ({ a0, a1, b0, b1, rail: 1.075, crown: 0.02, roofR: 0.04, tumble: 0.2, inset: 0.02, bow: 0.1, backBow: 0.0, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [[2.74, 0.06, 0.09, M.paint]], pillarW: 0.07, backW: 0.2, privacy: 9, sideGlass: [[M.glass, a0, 2.72]] }),
  wheels: (M) => ({ tw: 0.24, rimR: 0.6, tread: "road", face: "wagon", n: 10, dish: 0.2, lugs: 5, cap: M.black, capR: 0.16 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, handles, patch, topAt, side, sideTop, belt } = c;
    S.sheet(M.paint, seq(13, (i) => { const s = mix(2.72, b1 - 0.01, i / 12); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    // the black rubbing strip, sill, panel grooves, the gullwing door cut into the roof
    patch(M.black, 0.2, 4.1, 0.535, 0.585, { off: 0.006, ny: 2 });
    patch(M.black, 1.2, 3.0, 0.2, 0.26, { off: 0.01, ny: 2 });
    seam([[1.34, 0.22], [1.34, 0.77]]);
    seam([[2.74, 0.22], [2.74, 0.82]]);
    seam([[3.4, 0.6], [3.4, 0.85]], 0.006);
    seam([[0.75, 0.6], [0.75, 0.7]], 0.006);
    seamTop([[0.2, 0.8], [1.28, 0.86]], 0.007);
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.3, 1.118, zs(2.45), 0.008, 0.004, 0.66);
    S.box(M.black, 0, topAt(0.7, 0)[1] + 0.003, zs(0.7), 0.5, 0.004, 0.008);
    for (const sx of [-1, 1]) for (const x of [0.16, 0.34]) S.box(M.black, sx * x, topAt(0.85, x)[1] + 0.003, zs(0.85), 0.006, 0.004, 0.7, { rx: -0.2 });
    S.mirror([flankX(1.5, 0.8) - 0.01, 0.85, zs(1.54)], { w: 0.15, h: 0.09, arm: 0.07, m: M.black });
    S.wiper([-0.15, 0.8, zs(a0 - 0.01)], [-0.5, 0.9, zs(a0 + 0.3)]);
    S.wiper([0.45, 0.8, zs(a0 - 0.01)], [0.1, 0.9, zs(a0 + 0.3)]);
    // louvres over the back window
    for (let i = 0; i < 7; i++) { const s = mix(b0 + 0.08, b1 - 0.1, i / 6), y = mix(1.08, 0.9, i / 6); S.box(M.black, 0, y + 0.02, zs(s), 1.3 + i * 0.04, 0.012, 0.1, { rx: 0.1 }); }
    // the grey nose with four square lamps and the tail with its chequer of lamps
    const zf = zs(0.1);
    S.box(M.black, 0, 0.5, zf - 0.004, 1.74, 0.11, 0.03, { b: 0.008 });
    S.slats(M.fascia, 0, 0.5, zf - 0.018, 0.8, 0.08, 4, { t: 0.006, d: 0.016 });
    for (const sx of [-1, 1]) {
      for (const x of [0.52, 0.72]) S.lampRect(sx * x, 0.5, zf - 0.02, 0.17, 0.085, { two: false, bezel: M.chrome, bw: 0.006 });
      S.box(M.amber, sx * 0.68, 0.36, zf - 0.03, 0.2, 0.035, 0.02);
    }
    bumper(M.fascia, "front", { yb: v.hApp, h: 0.26, depth: 0.2, hw: 0.95, sweep: 0.07, bevel: 0.03 });
    const zr = zs(4.18);
    S.box(M.black, 0, 0.7, zr + 0.0, 1.8, 0.2, 0.03, { b: 0.008 });
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) S.box(i === 0 ? M.amber : i === 1 ? M.tail : M.ruby, sx * (0.82 - i * 0.14), 0.655 + j * 0.09, zr + 0.016, 0.12, 0.075, 0.008);
    S.box(M.alloy, 0, 0.7, zr + 0.017, 0.5, 0.11, 0.004);
    bumper(M.fascia, "rear", { yb: v.hDep, h: 0.3, depth: 0.16, hw: 0.95, sweep: 0.05, bevel: 0.03 });
    // --- the time machine: flux bands, cables, vents and Mr. Fusion
    for (const sx of [-1, 1]) {
      for (const [u0, u1] of [[0.14, c.aF - 0.41], [c.aF + 0.41, c.aR - 0.41], [c.aR + 0.41, 4.14]]) S.tube(M.coil, seq(12, (i) => { const s = mix(u0, u1, i / 11); return [sx * (flankX(s, 0.46) + 0.022), 0.46, zs(s)]; }), 0.018, { n: 8 });
      S.tube(M.cable, seq(24, (i) => { const s = mix(1.0, 4.0, i / 23); return [sx * (flankX(s, 0.66) + 0.016), 0.66 + 0.02 * Math.sin(i * 1.3), zs(s)]; }), 0.012, { n: 6 });
      S.tube(M.cable, seq(16, (i) => { const s = mix(2.9, 4.0, i / 15); return [sx * (0.52 + 0.03 * Math.sin(i)), topAt(s, 0.5)[1] + 0.02, zs(s)]; }), 0.014, { n: 6 });
      for (const s of [0.9, 1.9, 2.9, 3.8]) S.box(M.fascia, sx * (flankX(s, 0.46) + 0.02), 0.46, zs(s), 0.05, 0.06, 0.08, { b: 0.01 });
    }
    S.tube(M.coil, seq(13, (i) => { const x = mix(-0.9, 0.9, i / 12); return [x, 0.46, zs(0) + 0.0 - 0.03 * (1 - (x / 0.9) ** 2)]; }), 0.018, { n: 8 });
    S.tube(M.coil, seq(13, (i) => { const x = mix(-0.9, 0.9, i / 12); return [x, 0.46, zs(L) - 0.005 + 0.025 * (1 - (x / 0.9) ** 2)]; }), 0.018, { n: 8 });
    for (const sx of [-1, 1]) {
      // the reactor vents: finned boxes leaning back
      S.box(M.fascia, sx * 0.3, 1.0, zs(4.0), 0.42, 0.2, 0.3, { b: 0.03, rx: -0.5 });
      for (let i = 0; i < 6; i++) S.box(M.steel, sx * 0.3, 1.02 + i * 0.012, zs(4.1) + i * 0.022, 0.38, 0.008, 0.2, { rx: -0.5 });
      S.box(M.black, sx * 0.3, 1.08, zs(4.17), 0.36, 0.1, 0.02, { rx: -0.5 });
    }
    S.disc(M.white, 0.0, 1.0, zs(3.72), 0.11, 0.3, { axis: "y", n: 20 });
    S.disc(M.fascia, 0.0, 1.16, zs(3.72), 0.085, 0.05, { axis: "y", n: 20 });
    S.disc(M.brass, 0.0, 0.92, zs(3.72), 0.13, 0.05, { axis: "y", n: 20 });
    S.box(M.fascia, 0, 0.92, zs(3.95), 0.9, 0.08, 0.36, { b: 0.02 });
    for (const x of [-0.5, 0.5]) S.rod(M.brass, [x, 0.9, zs(3.5)], [x, 1.02, zs(3.56)], 0.02);
    c.drawCabin({ rows: [[1.92, "pair", { back: 0.44 }]], m: M.cabin });
    c.drawUnder({ exhaust: false, tank: false, rails: false });
  },
});
