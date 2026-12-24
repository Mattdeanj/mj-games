// node tools/rig-hero/rigs/corvette-zr1x.mjs : builds client/games/rig-hero/models/corvette-zr1x.glb.
// Chevrolet Corvette ZR1X (2026): the mid-engined Corvette, cab well forward, a pointed nose with a through-flow
// bonnet, slim lamps on the wings, the big side intake behind the door, high rear haunches, the split rear window
// with its spine, the tall wing, four angular tail lamps and four centre pipes.
// Built on the truck kit, which draws a low car as well as a tall one. Lines are an estimate from photographs.
import { truck, curve, line, mix, seq, rect, fillet, T, PI } from "../truck.mjs";
const L = 4.702,
  a0 = 1.22,
  a1 = 1.98,
  b0 = 2.5,
  b1 = 3.55;
await truck("corvette-zr1x", {
  mats: (mat) => ({ rim: mat("Rim", 0x1d1e21, 0.85, 0.3), carbon: mat("Carbon", 0x17181a, 0.4, 0.35), caliper: mat("Caliper", 0x2a5fd0, 0.3, 0.4) }),
  body: {
    s0: 0.05,
    s1: 4.67,
    plan: curve([[0.05, 0.5], [0.2, 0.78], [0.5, 0.93], [0.98, 0.985], [1.7, 0.95], [2.6, 0.96], [3.3, 1.005], [4.0, 1.005], [4.45, 0.97], [4.67, 0.9]]),
    shoulder: curve([[0.05, 0.46], [0.3, 0.6], [0.7, 0.74], [0.98, 0.78], [a0, 0.8], [2.0, 0.84], [2.8, 0.9], [3.4, 0.97], [3.9, 0.98], [4.4, 0.94], [4.67, 0.88]]),
    top: curve([[0.05, 0.45], [0.3, 0.56], [0.7, 0.67], [0.98, 0.72], [a0, 0.8], [2.0, 0.86], [b1 - 0.1, 0.97], [b1 + 0.2, 0.985], [4.2, 0.95], [4.67, 0.9]]),
    rocker: 0.17,
    waist: 0.55,
    tuck: 0.08,
    tumble: 0.05,
    rs: 0.08,
    crownP: 2.4,
    crease: [{ y: (s) => 0.62 + 0.06 * Math.max(0, (s - 1.4) / 2), d: -0.018, w: 0.12, fade: (s) => Math.max(0, Math.min(1, (s - 1.5) / 0.5, (3.2 - s) / 0.3)) }],
  },
  arch: { W: 0.385, H: 0.385, n: 2.3, rear: { W: 0.4, H: 0.4 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.135], [2.2, 1.15], [b0, 1.12]]), crown: 0.03, roofR: 0.05, tumble: 0.17, inset: 0.02, bow: 0.16, backBow: 0.03, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [], pillarW: 0.07, backW: 0.22, privacy: 9, sideGlass: [[M.glass, a0, 2.6]] }),
  wheels: (M) => ({ tw: 0.275, rimR: 0.74, tread: "road", face: "split", n: 5, dish: 0.12, lugs: 5, cap: M.black, capR: 0.14 }),
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, handles, patch, topAt, B, side, sideTop, belt } = c;
    // the painted buttress behind the door glass, and the spine down the split rear window
    S.sheet(M.paint, seq(13, (i) => { const s = mix(2.56, b1 - 0.01, i / 12); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    S.bar(M.paint, [0, 1.15, zs(b0 - 0.04)], [0, 1.0, zs(b1 - 0.02)], 0.16, 0.03);
    patch(M.carbon, 1.4, 3.2, 0.17, 0.24, { off: 0.012, ny: 2 });
    seam([[1.42, 0.2], [1.42, 0.78]]);
    seam([[2.56, 0.2], [2.56, 0.86]]);
    seamTop([[0.2, 0.5], [1.18, 0.62]], 0.008);
    for (const sx of [-1, 1]) {
      // the side intake with its blade, the vent in the front wing, the bonnet's through-flow outlets
      S.box(M.black, sx * (flankX(2.84, 0.62) + 0.002), 0.62, zs(2.84), 0.012, 0.34, 0.3, { b: 0.005 });
      S.box(M.carbon, sx * (flankX(2.68, 0.62) + 0.008), 0.62, zs(2.68), 0.012, 0.36, 0.03);
      S.box(M.black, sx * (flankX(1.5, 0.55) + 0.003), 0.55, zs(1.5), 0.01, 0.2, 0.1, { b: 0.004 });
      S.box(M.black, sx * 0.24, topAt(0.72, 0.24)[1] + 0.006, zs(0.72), 0.34, 0.01, 0.38, { b: 0.004, rx: -0.2 });
      for (let i = 0; i < 4; i++) S.box(M.carbon, sx * 0.24, topAt(0.6 + i * 0.08, 0.24)[1] + 0.012, zs(0.6 + i * 0.08), 0.32, 0.006, 0.02, { rx: -0.5 });
      // slim lamps along the wing edge
      const p = topAt(0.42, 0.7);
      S.box(M.black, sx * 0.72, p[1] + 0.004, zs(0.44), 0.16, 0.012, 0.34, { b: 0.004, rx: -0.3, ry: -sx * 0.35 });
      S.box(M.day, sx * 0.76, p[1] + 0.012, zs(0.46), 0.02, 0.008, 0.3, { rx: -0.3, ry: -sx * 0.35 });
      S.box(M.lens, sx * 0.7, p[1] + 0.012, zs(0.42), 0.07, 0.008, 0.16, { rx: -0.3, ry: -sx * 0.35 });
      S.box(M.carbon, sx * 0.93, 0.27, zs(0.26), 0.014, 0.08, 0.24, { rx: 0.15 });
    }
    S.mirror([flankX(1.56, 0.82) - 0.01, 0.9, zs(1.6)], { w: 0.17, h: 0.1, arm: 0.1, m: M.carbon });
    S.wiper([-0.15, 0.82, zs(a0 - 0.01)], [-0.5, 0.93, zs(a0 + 0.3)]);
    S.wiper([0.45, 0.82, zs(a0 - 0.01)], [0.1, 0.93, zs(a0 + 0.3)]);
    // the face: three openings and the splitter
    const zf = zs(0.05);
    S.box(M.black, 0, 0.3, zf + 0.02, 0.56, 0.14, 0.03, { b: 0.01 });
    for (const sx of [-1, 1]) S.box(M.black, sx * 0.6, 0.31, zf + 0.1, 0.36, 0.16, 0.03, { b: 0.01, ry: -sx * 0.5 });
    bumper(M.carbon, "front", { yb: v.hApp, h: 0.03, depth: 0.3, hw: 0.96, sweep: 0.2, bevel: 0.008 });
    // engine cover vents and the wing on its two uprights
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) S.box(M.black, sx * 0.5, topAt(3.7 + i * 0.07, 0.5)[1] + 0.006, zs(3.7 + i * 0.07), 0.3, 0.008, 0.035, { rx: 0.1 });
    const zw = zs(L - 0.3),
      yw = 1.24;
    for (const sx of [-1, 1]) {
      S.box(M.carbon, sx * 0.5, 1.1, zw - 0.02, 0.02, 0.3, 0.2, { b: 0.004, rx: 0.15 });
      S.box(M.carbon, sx * 0.97, yw - 0.03, zw + 0.02, 0.016, 0.2, 0.44, { b: 0.004 });
    }
    S.box(M.carbon, 0, yw, zw, 1.94, 0.03, 0.32, { b: 0.012, rx: -0.12, seg: 3 });
    S.box(M.carbon, 0, yw + 0.06, zw + 0.19, 1.94, 0.018, 0.12, { b: 0.006, rx: -0.5 });
    // the tail: four angular lamps, the dark lower panel, four centre pipes
    const zr = zs(4.67);
    S.box(M.black, 0, 0.56, zr + 0.0, 1.7, 0.36, 0.03, { b: 0.01 });
    for (const sx of [-1, 1]) for (const k of [0, 1]) {
      const x = sx * (0.5 + k * 0.26);
      S.box(M.ruby, x, 0.82, zr + 0.004, 0.2, 0.09, 0.03, { b: 0.008, rz: sx * 0.18 });
      S.box(M.tail, x, 0.82, zr + 0.02, 0.15, 0.03, 0.01, { rz: sx * 0.18 });
    }
    for (const x of [-0.18, -0.06, 0.06, 0.18]) S.disc(M.chrome, x, 0.5, zr - 0.02, 0.045, 0.12, { n: 16 }), S.disc(M.black, x, 0.5, zr + 0.041, 0.036, 0.004, { n: 16 });
    for (let i = -3; i <= 3; i++) S.box(M.carbon, i * 0.22, v.hDep + 0.06, zr - 0.04, 0.014, 0.1, 0.2);
    bumper(M.carbon, "rear", { yb: v.hDep, h: 0.03, depth: 0.2, hw: 0.95, sweep: 0.06, bevel: 0.008 });
    c.drawCabin({ rows: [[1.95, "pair", { back: 0.42 }]], m: M.black });
    c.drawUnder({ exhaust: false, tank: false, rails: false });
  },
});
