// node tools/rig-hero/rigs/toyota-supra-mk4.mjs : builds client/games/rig-hero/models/toyota-supra-mk4.glb.
// Toyota Supra Mk4 (A80), the twin-turbo car, in orange with a tuner look of this game's own design: a deep front
// lip, side skirts, a vented bonnet, a tall alloy wing on two uprights, five-spoke wheels and a side graphic of blue
// blades (ours; never a film car's artwork or its colours). The Supra shape: a long round bonnet falling to a low
// nose with three openings, lamp clusters laid back under clear covers, a short cabin set well back, round hips, a
// glass hatch and four round lamps a side in a dark tail panel. Lines are an estimate from photographs.
import { truck, curve, mix, seq, PI } from "../truck.mjs";
const L = 4.514,
  a0 = 1.56,
  a1 = 2.22,
  b0 = 2.92,
  b1 = 3.9;
await truck("toyota-supra-mk4", {
  mats: (mat) => ({
    paint: mat("Paint", 0xf2680c, 0.45, 0.26, { clearcoat: 1, clearcoatRoughness: 0.04 }),
    rim: mat("Rim", 0xd9dce0, 0.95, 0.16),
    carbon: mat("Carbon", 0x17181a, 0.4, 0.35),
    alloy: mat("Alloy", 0xb9bdc2, 0.9, 0.3),
    caliper: mat("Caliper", 0x1c4fb8, 0.3, 0.4),
    amber: mat("Amber", 0xf59a1b, 0.1, 0.3),
    blade: mat("Blade", 0x1638c8, 0.35, 0.3, { clearcoat: 1 }),
    white: mat("White", 0xf4f4f0, 0.1, 0.35, { clearcoat: 1 }),
  }),
  body: {
    s0: 0.05,
    s1: 4.48,
    plan: curve([[0.05, 0.62], [0.18, 0.78], [0.45, 0.865], [0.94, 0.9], [1.7, 0.885], [2.6, 0.89], [3.3, 0.905], [3.9, 0.9], [4.3, 0.85], [4.48, 0.74]]),
    shoulder: curve([[0.05, 0.5], [0.3, 0.6], [0.7, 0.7], [0.94, 0.745], [a0, 0.83], [2.3, 0.87], [3.0, 0.9], [3.5, 0.925], [4.0, 0.92], [4.3, 0.88], [4.48, 0.82]]),
    top: curve([[0.05, 0.5], [0.3, 0.61], [0.7, 0.715], [0.94, 0.76], [a0, 0.85], [2.3, 0.89], [b1 - 0.1, 0.95], [b1 + 0.15, 0.965], [4.2, 0.955], [4.4, 0.92], [4.48, 0.87]]),
    rocker: 0.16,
    waist: 0.55,
    tuck: 0.07,
    tumble: 0.05,
    rs: 0.11,
    crownP: 2.2,
  },
  arch: { W: 0.39, H: 0.385, n: 2.3, rear: { W: 0.395, H: 0.39 } },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.2], [2.5, 1.225], [b0, 1.185]]), crown: 0.04, roofR: 0.07, tumble: 0.17, inset: 0.02, bow: 0.14, backBow: 0.1, frame: M.black, roofMat: M.paint, backFrame: M.paint, pillars: [[2.78, 0.1, 0.07, M.black]], pillarW: 0.07, backW: 0.17, privacy: 9, sideGlass: [[M.glass, a0, 3.2]] }),
  wheels: (M) => ({ tw: 0.255, rimR: 0.76, tread: "road", face: "spoke", n: 5, dish: 0.22, lugs: 5, cap: M.black, capR: 0.1 }),
  rearWheel: { tw: 0.285, rimR: 0.76, tread: "road", face: "spoke", n: 5, dish: 0.3, lugs: 5, capR: 0.1 },
  draw(c) {
    const { S, M, v, zs, flankX, seam, seamTop, bumper, handles, patch, topAt, side, sideTop, belt } = c;
    S.sheet(M.paint, seq(13, (i) => { const s = mix(3.2, b1 - 0.01, i / 12); return seq(4, (k) => side(s, mix(belt(s) - 0.005, sideTop(s) + 0.012, k / 3), 0.006)); }), { two: true });
    // tuner parts: skirts
    patch(M.carbon, 1.42, 3.06, 0.16, 0.22, { off: 0.014, ny: 2 });
    // The side graphic, this game's own: three blades in electric blue edged in white, fanning back from the front
    // wheel and rising toward the hip. (Not any film car's artwork or colours.)
    for (const [sa, sb, ya, rise, h0] of [[1.46, 3.02, 0.36, 0.16, 0.075], [1.62, 3.04, 0.5, 0.2, 0.06], [1.9, 3.04, 0.62, 0.17, 0.04]]) {
      const mid = (s) => { const t = (s - sa) / (sb - sa); return ya + rise * t * t; },
        hh = (s, g) => { const t = Math.min(1, Math.max(0, (s - sa) / (sb - sa))); return (h0 + g) * 2.1 * Math.pow(t, 0.45) * Math.pow(1 - t, 1.3) + g * 0.3; };
      patch(M.white, sa - 0.01, sb, (s) => mid(s) - hh(s, 0.012), (s) => mid(s) + hh(s, 0.012), { off: 0.004, ny: 2, step: 0.03 });
      patch(M.blade, sa, sb - 0.02, (s) => mid(s) - hh(s, 0), (s) => mid(s) + hh(s, 0), { off: 0.006, ny: 2, step: 0.03 });
    }
    seam([[1.5, 0.2], [1.5, 0.8]]);
    seam([[2.84, 0.2], [2.84, 0.88]]);
    handles([[2.66, 0.77]], { m: M.paint, w: 0.13, h: 0.025 });
    seamTop([[0.24, 0.62], [1.52, 0.7]], 0.007);
    // bonnet vent, washer jets
    for (let i = 0; i < 4; i++) S.box(M.black, 0, topAt(0.86 + i * 0.07, 0)[1] + 0.006, zs(0.86 + i * 0.07), 0.46, 0.008, 0.04, { rx: -0.3 });
    S.mirror([flankX(1.8, 0.85) - 0.01, 0.91, zs(1.84)], { w: 0.17, h: 0.1, arm: 0.1, m: M.paint });
    S.wiper([-0.15, 0.86, zs(a0 - 0.01)], [-0.5, 0.97, zs(a0 + 0.26)]);
    S.wiper([0.45, 0.86, zs(a0 - 0.01)], [0.1, 0.97, zs(a0 + 0.26)]);
    // the face: long lamp clusters laid back on the wings (three round lamps under a clear cover)
    for (const sx of [-1, 1]) {
      // one long teardrop lens lying in the wing, wide at the nose and drawn to a point up the bonnet line; under it
      // a chrome bed with three round lamps in a row (main beam outboard and largest), and an amber corner lamp
      const s0 = 0.17, s1 = 0.7, cx = (t) => 0.64 - 0.02 * t, hw = (t) => 0.012 + 0.135 * Math.sqrt(Math.sin(PI * (0.1 + 0.9 * t))) * (1 - 0.5 * t);
      const lens = (m, grow, lift) => S.sheet(m, seq(15, (i) => { const t = i / 14, st = mix(s0 - grow, s1 + grow, t); return seq(9, (j) => topAt(st, sx * (cx(t) + (hw(t) + grow) * (j / 4 - 1)), lift)); }), { from: [0, -5, 0] });
      lens(M.chrome, 0.012, 0.003);
      lens(M.black, 0, 0.006);
      for (const [t, dx, r, m] of [[0.2, 0.045, 0.05, M.day], [0.2, -0.065, 0.04, M.lens], [0.46, -0.01, 0.036, M.lens], [0.68, -0.005, 0.022, M.amber]]) {
        const st = mix(s0, s1, t), q = topAt(st, sx * (cx(t) + dx), 0.008);
        S.ball(M.chrome, q[0], q[1], q[2], r + 0.008, { sy: 0.22 });
        S.ball(m, q[0], q[1] + 0.004, q[2], r, { sy: 0.3 });
      }
      // side intakes with turn lamps, the front lip's end plates
      S.box(M.black, sx * 0.6, 0.34, zs(0.1) + Math.abs(0.6) * 0.12, 0.3, 0.13, 0.03, { b: 0.012, ry: -sx * 0.35 });
      S.box(M.amber, sx * 0.62, 0.36, zs(0.1) + 0.06, 0.12, 0.035, 0.012, { ry: -sx * 0.35 });
      S.box(M.carbon, sx * 0.88, 0.22, zs(0.26), 0.012, 0.08, 0.24, { rx: 0.12 });
    }
    const zf = zs(0.05);
    S.box(M.black, 0, 0.33, zf - 0.004, 0.66, 0.15, 0.03, { b: 0.014 });
    S.mesh(M.carbon, 0, 0.33, zf - 0.02, 0.6, 0.11, 10, 3, { t: 0.005, d: 0.005, back: null });
    bumper(M.paint, "front", { yb: v.hApp + 0.03, h: 0.16, depth: 0.12, hw: 0.84, sweep: 0.14, bevel: 0.03 });
    bumper(M.carbon, "front", { yb: v.hApp, h: 0.03, depth: 0.26, hw: 0.9, sweep: 0.12, bevel: 0.008 });
    // the tall alloy wing on two uprights, with end plates
    const zw = zs(L - 0.3), yw = 1.33;
    for (const sx of [-1, 1]) {
      S.box(M.alloy, sx * 0.46, (yw + 0.95) / 2, zw - 0.04, 0.014, yw - 0.93, 0.16, { b: 0.004, rx: -0.12 });
      S.box(M.carbon, sx * 0.86, yw + 0.01, zw + 0.02, 0.014, 0.16, 0.36, { b: 0.004 });
    }
    S.box(M.alloy, 0, yw, zw, 1.72, 0.03, 0.3, { b: 0.012, rx: -0.1, seg: 3 });
    S.box(M.carbon, 0, yw + 0.05, zw + 0.16, 1.72, 0.016, 0.07, { b: 0.006, rx: -0.6 });
    // the tail: a dark panel with four round lamps a side, the plate recess, one big pipe
    const zr = zs(4.48);
    S.box(M.paint, 0, 0.6, zr - 0.03, 1.46, 0.5, 0.03);
    for (const sx of [-1, 1]) {
      S.box(M.black, sx * 0.5, 0.8, zr - 0.004, 0.62, 0.15, 0.03, { b: 0.03, ry: sx * 0.12 });
      for (const [i, m] of [[0, M.tail], [1, M.tail], [2, M.amber], [3, M.lens]]) S.disc(m, sx * (0.72 - i * 0.145), 0.8, zr + 0.014 - (3 - i) * 0.004, 0.052, 0.012, { n: 20 });
    }
    S.box(M.black, 0, 0.56, zr + 0.0, 0.5, 0.14, 0.02, { b: 0.008 });
    S.disc(M.chrome, 0.5, v.hDep + 0.09, zr - 0.02, 0.055, 0.16, { n: 18 });
    S.disc(M.black, 0.5, v.hDep + 0.09, zr + 0.061, 0.045, 0.004, { n: 18 });
    bumper(M.paint, "rear", { yb: v.hDep + 0.03, h: 0.2, depth: 0.12, hw: 0.84, sweep: 0.1, bevel: 0.03 });
    bumper(M.carbon, "rear", { yb: v.hDep, h: 0.03, depth: 0.16, hw: 0.86, sweep: 0.08, bevel: 0.008 });
    c.drawCabin({ rows: [[2.5, "pair", { back: 0.44 }]], m: M.black });
    c.drawUnder({ exhaust: false, tank: false, rails: false });
  },
});
