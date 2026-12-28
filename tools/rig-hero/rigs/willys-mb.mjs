// node tools/rig-hero/rigs/willys-mb.mjs : builds client/games/rig-hero/models/willys-mb.glb.
// Willys MB, 1941, drawn panel by panel (panels.mjs, classic-bits.mjs): the stamped nine-slot grille with its lamps set
// behind it, wings that are one bent sheet, a narrow bonnet on side latches, the open tub with its scooped sides and rolled
// edge, a two-pane folding screen, combat rims, the spare and a jerrican on the back. Sizes are the published ones; the
// shapes between them are drawn by eye.
import { truck, line } from "../truck.mjs";
import { classic, pressed, around, grow, T, PI, mix, seq, circle, rect, fillet } from "../classic-bits.mjs";
const { sin, cos, abs } = Math;
const L = 3.3, HW = 0.735, S0 = 1.215, S1 = 3.2, TOP = 0.958, COWL = 1.0;
// a combat rim: two halves bolted together round the edge, a plain dished centre, five nuts and the drive flange
const wheels = (M) => ({
  tw: 0.17, rimR: 0.53, tread: "bar", brake: false, rimMat: M.rim, dish: 0.42, lip: 0.03, wall: 0.7,
  face: (w) => {
    const { put, lathe, inR } = w, x = pressed(w, { m: M.rim, rise: 0.34, land: 0.62, nuts: 5, nutR: 0.43, nut: M.hub, nutH: 0.018, holes: around(2, (c, s) => circle(inR * 0.73 * c, inR * 0.73 * s, inR * 0.075, 12), 0.4) });
    for (let i = 0; i < 8; i++) put(M.hub, new T.CylinderGeometry(0.007, 0.0085, 0.014, 6).rotateZ(-PI / 2).translate(w.xf + 0.014, inR * 0.88, 0).rotateX((i * PI) / 4));
    lathe(M.rim, [[0, x + 0.05], [0.026, x + 0.05], [0.032, x + 0.042], [0.034, x + 0.022], [0.05, x + 0.018], [0.054, x + 0.01], [0.054, x - 0.012], [inR * 0.24, x - 0.014]], { n: 26 });
    for (let i = 0; i < 6; i++) put(M.hub, new T.CylinderGeometry(0.0055, 0.0055, 0.008, 6).rotateZ(-PI / 2).translate(x + 0.02, 0.043, 0).rotateX((i * PI) / 3));
  },
});
await truck("willys-mb", {
  skin: false,
  spareOut: 0.3,
  mats: (mat) => ({
    paint: mat("Paint", 0x6d6a3a, 0, 0.66, { clearcoat: 0.55, clearcoatRoughness: 0.7 }), rim: mat("Rim", 0x64613a, 0.05, 0.62), hub: mat("Hub", 0x4b4a34, 0.35, 0.55),
    canvas: mat("Canvas", 0x57553a, 0, 0.95), white: mat("Marking", 0xdcdacb, 0, 0.75), wood: mat("Wood", 0x86643d, 0, 0.8), seal: mat("Seal", 0x101112, 0, 0.72), ink: mat("Ink", 0xd9d6c4, 0, 0.6), web: mat("Webbing", 0x8b845c, 0, 0.95),
  }),
  body: { s0: 0.2, s1: S1, plan: line([[0.2, 0.37], [1.18, 0.445], [S0, HW], [S1, HW]]), shoulder: () => TOP, top: () => TOP, rocker: (s) => (s < 1.2 ? 0.62 : 0.47), waist: 0.8, tuck: 0, tumble: 0, rs: 0.025, lip: 0.035 },
  arch: { W: 0.43, H: 0.4, n: 2.1, front: { off: true } },
  wheels,
  draw(c) {
    const { S, M, v, zs } = c, B = classic(c), { panel, band, gap, letters, rivets, FW, BK, UP, both } = B, P = M.paint;
    // ------------------------------------------------------------------ the tub: each side one sheet, scooped for the seats, turned round the back corner
    const RC = 0.075, side = B.wrap(HW, S1, RC), uE = S1 - RC + (RC * PI) / 2 + HW - RC;
    const lipLine = fillet([[S0, COWL], [1.4, COWL, 0.12], [1.5, 0.735, 0.13], [2.02, 0.735, 0.15], [2.13, TOP, 0.12], ...seq(9, (i) => [2.4 + i * 0.09, TOP]), ...seq(9, (i) => [mix(S1 - RC, uE, (i + 1) / 9), TOP])], 0, 8, true);
    panel(P, [...B.sill(S0, uE, 0.47, 0.47, 1), ...lipLine.slice().reverse()], side, { out: [1, 0, 0.6], gu: [...seq(26, (i) => 1.25 + i * 0.075), ...seq(5, (i) => S1 - RC + (RC * PI * i) / 8), 3.5, 3.7], gv: 0.05, th: 0.006, r: 0.002, back: P });
    // its rolled edge, and the stiffening bead pressed under it
    S.tube(P, lipLine.filter((p, i, l) => i % 2 === 0 || p[0] > 2.3).map(([u, y]) => side(u, y - 0.002)), 0.0085, { two: true, n: 8, seg: 90 });
    S.tube(P, [[2.2, TOP - 0.05], [2.6, TOP - 0.05], [3.0, TOP - 0.05], [S1 - RC, TOP - 0.05], [S1 - RC + 0.06, TOP - 0.05], [S1 + 0.1, TOP - 0.05], [uE - 0.02, TOP - 0.05]].map(([u, y]) => side(u, y)), 0.006, { two: true, n: 6, seg: 40 });
    S.box(P, HW - 0.02, 0.478, zs(1.63), 0.05, 0.03, 0.82, { b: 0.006, two: true }); // the sill's channel
    rivets(P, [...seq(5, (i) => [S0 + 0.03, 0.54 + i * 0.1]), ...seq(9, (i) => [1.32 + i * 0.085, 0.51])], side, { out: [1, 0, 0] });
    // ------------------------------------------------------------------ the bulkhead between the bonnet and the tub, and its flat top
    panel(P, [[0.36, 0.47], [HW, 0.47], [HW, COWL - 0.004], [0.36, COWL - 0.004]], (x, y) => [x, y, zs(S0 - 0.004)], { out: FW, th: 0.02, back: P });
    S.box(P, 0, COWL - 0.008, zs(1.288), 2 * HW + 0.004, 0.024, 0.16, { b: 0.01, seg: 3 });
    // ------------------------------------------------------------------ bonnet: rolled sides, hinge down the middle, latches, star, numbers
    const w = (s) => mix(0.402, 0.452, (s - 0.2) / 1.0), hood = B.bonnet({ w, h: (s) => mix(0.997, 1.03, (s - 0.2) / 1.0), R: 0.045, crown: 0.012, s0: 0.186, nose: 0.03, dip: 0.012 }), ue = (s) => w(s) + 0.12;
    panel(P, [[-ue(0.186), 0.186], [ue(0.186), 0.186], [ue(1.196), 1.196], [-ue(1.196), 1.196]], hood, { two: false, out: UP, gu: [0.1, 0.2, 0.3, 0.34, 0.36, 0.375, 0.39, 0.405, 0.42, 0.435, 0.45, 0.48, 0.53].flatMap((x) => [-x, x]).concat(0).sort((a, b) => a - b), gv: [0.192, 0.2, 0.21, ...seq(12, (i) => 0.26 + i * 0.08)], th: 0.008, r: 0.002, back: P });
    S.rod(P, [0, 1.0, zs(0.2)], [0, 1.0335, zs(1.19)], 0.0065, { n: 8 }); for (let i = 0; i < 7; i++) S.box(P, 0, mix(1.0, 1.0305, i / 6) - 0.001, zs(0.24 + i * 0.15), 0.052, 0.006, 0.06, { b: 0.002 });
    const star = (k) => seq(10, (i) => { const q = i % 2 ? k * 0.382 : k, a = (i * PI) / 5; return [q * sin(a), 0.72 - q * cos(a)]; });
    panel(M.white, star(0.2), hood, { two: false, out: UP, th: 0, r: 0, lift: 0.0018, gu: 0.06, gv: 0.06, step: 0.03 });
    for (const sx of both) { const s = 0.72, x = w(s) + 0.0055; letters(M.white, "USA  2041941", [sx * x, 0.925, zs(s)], { size: 0.045, depth: 0.0015, gapX: 0.004, right: [-0.074, 0, -sx] }); }
    for (const s of [0.36, 1.08]) { const x = w(s) + 0.006; S.box(P, x + 0.006, 0.905, zs(s), 0.012, 0.03, 0.04, { b: 0.003, two: true }); S.rod(M.hub, [x + 0.016, 0.862, zs(s)], [x + 0.016, 0.94, zs(s)], 0.005, { n: 6, two: true }); S.box(M.hub, x + 0.014, 0.944, zs(s), 0.018, 0.012, 0.03, { b: 0.003, two: true }); }
    for (const sx of both) { S.box(M.wood, sx * 0.24, 1.012, zs(0.36), 0.045, 0.028, 0.07, { b: 0.004 }); S.box(P, sx * 0.24, 1.0, zs(0.36), 0.06, 0.008, 0.09); }
    S.box(M.black, 0, 0.74, zs(0.72), 0.7, 0.4, 0.94); S.box(P, 0.362, 0.74, zs(0.7), 0.008, 0.26, 0.96, { two: true }); // what is dark under it, and the wing's inner sheet
    for (let i = 0; i < 5; i++) S.box(M.black, 0.368, 0.8, zs(0.82 + i * 0.05), 0.004, 0.09, 0.016, { two: true });
    // ------------------------------------------------------------------ the wings: one sheet bent down in front, flat over the wheel, down behind it to the sill
    B.wing(P, [[0.085, 0.585], [0.235, 0.848, 0.17], [0.985, 0.866, 0.14], [1.205, 0.5]], { xin: 0.355, xout: 0.772, R: 0.024, skirt: 0.052, back: P });
    // the blackout driving lamp on the left wing behind its guard
    S.rod(P, [-0.57, 0.86, zs(0.42)], [-0.57, 0.905, zs(0.42)], 0.011, { n: 8 }); S.ball(P, -0.57, 0.94, zs(0.44), 0.047, { sz: 1.15 }); S.disc(P, -0.57, 0.94, zs(0.415), 0.05, 0.03, { n: 22 }); S.disc(M.bowl, -0.57, 0.932, zs(0.4), 0.034, 0.006, { n: 18 }); S.box(P, -0.57, 0.952, zs(0.392), 0.08, 0.02, 0.03, { b: 0.008 });
    S.tube(P, [[-0.655, 0.862, zs(0.34)], [-0.655, 0.99, zs(0.35)], [-0.62, 1.015, zs(0.352)], [-0.52, 1.015, zs(0.352)], [-0.485, 0.99, zs(0.35)], [-0.485, 0.862, zs(0.34)]], 0.0065, { n: 7, seg: 34 });
    // ------------------------------------------------------------------ the grille: one pressing, nine slots, the lamps behind their holes
    const zg = zs(0.196), g = (x, y) => [x, y, zg], slots = seq(9, (i) => rect((i - 4) * 0.0515, 0.785, 0.029, 0.31, 0.0135, 4)), lx = 0.322, ly = 0.862;
    panel(P, fillet([[-0.405, 0.56, 0.02], [0.405, 0.56, 0.02], [0.442, 0.95, 0.02], [0.425, 0.992, 0.03], [-0.425, 0.992, 0.03], [-0.442, 0.95, 0.02]], 0, 5), g, { two: false, out: FW, holes: [...slots, circle(lx, ly, 0.083, 30), circle(-lx, ly, 0.083, 30)], th: 0.032, r: 0.007, rs: 3, gu: 0.045, gv: 0.045, back: P });
    S.box(M.black, 0, 0.78, zg + 0.06, 0.54, 0.4, 0.01); for (let i = 0; i < 26; i++) S.box(M.steel, 0, 0.635 + i * 0.012, zg + 0.052, 0.5, 0.0025, 0.004);
    B.lamp(lx, ly, zg + 0.026, 0.074, { ring: P, t: 0.006 }); S.lathe(M.black, [[0.083, zg + 0.026], [0.095, zg + 0.09], [0, zg + 0.095]], { axis: "z", n: 24, x: lx, y: ly, two: true, face: "in" });
    B.button(M.amber, lx, 0.675, zg - 0.001, 0.024, -1, { base: P, h: 0.01, dome: 0.35 });
    // ------------------------------------------------------------------ bumper: a square channel on the frame horns, shackles, the unit's marking
    const by = v.hApp + 0.05; S.box(P, 0, by, zs(0.035), 1.32, 0.1, 0.07, { b: 0.006, seg: 3 });
    for (const sx of both) { S.box(P, sx * 0.31, by + 0.01, zs(0.2), 0.06, 0.09, 0.3, { b: 0.006 }); S.box(P, sx * 0.31, by + 0.056, zs(0.05), 0.1, 0.012, 0.1, { b: 0.003 }); for (const x of [0.27, 0.35]) S.disc(M.hub, sx * x, by, zs(0) - 0.002, 0.012, 0.01, { n: 6 }); S.ring(M.hub, sx * 0.31, by + 0.05, zs(0.13), 0.034, 0.008, { axis: "x", n: 18 }); }
    letters(M.white, "2-HQ", [0.47, by, zs(0) - 0.0005], { size: 0.052, depth: 0.0015, gapX: 0.005, right: [-1, 0, 0] }); letters(M.white, "RH-41", [-0.48, by, zs(0) - 0.0005], { size: 0.052, depth: 0.0015, gapX: 0.005, right: [-1, 0, 0] });
    S.box(P, 0, 0.545, zs(0.16), 0.62, 0.012, 0.16, { rx: 0.35 });
    // ------------------------------------------------------------------ the folding screen: a pressed frame, two panes in rubber, its hinges, clamps and wipers
    const yB = 1.012, yT = 1.728, Z = (y) => zs(1.268 + ((y - 1.0) * 0.06) / 0.72), scr = (x, y) => [x, y, Z(y)], panes = both.map((sx) => rect(sx * 0.3165, 1.408, 0.585, 0.53, 0.03, 5));
    panel(P, fillet([[0, yB, 0], [0.668, yB], [0.668, yT, 0.045], [0, yT, 0]], 0.006, 6), scr, { out: FW, holes: [panes[1]], th: 0.032, r: 0.009, rs: 3, gu: 0.07, gv: 0.05, back: P });
    S.bar(P, [0, yB + 0.1, Z(yB + 0.1) - 0.001], [0, yT - 0.01, Z(yT - 0.01) - 0.001], 0.022, 0.012, { bev: 0.003 });
    for (const p of panes) B.pane(M.glass, p, scr, { two: false, out: FW, w: 0.011, deep: 0.012 });
    S.tube(P, [[-0.63, 1.085, Z(1.085) - 0.002], [0, 1.085, Z(1.085) - 0.002], [0.63, 1.085, Z(1.085) - 0.002]], 0.006, { n: 6, seg: 4 });
    for (const sx of both) { S.box(P, sx * 0.6, 1.02, zs(1.262) - 0.012, 0.05, 0.05, 0.03, { b: 0.005 }); S.rod(M.hub, [sx * 0.565, 1.022, zs(1.243)], [sx * 0.635, 1.022, zs(1.243)], 0.008, { n: 8 }); S.bar(P, [sx * 0.684, 1.0, zs(1.3)], [sx * 0.684, 1.16, Z(1.16) + 0.015], 0.01, 0.03, { bev: 0.002 }); S.disc(M.hub, sx * 0.692, 1.14, Z(1.14) + 0.016, 0.016, 0.014, { axis: "x", n: 10 }); B.wiper(Z, [sx * 0.33, 1.698], [sx * 0.33 - 0.09, 1.43], { half: 0.12, lean: -0.03, m: M.hub }); }
    S.box(P, 0, 1.7, Z(1.7) + 0.034, 0.74, 0.02, 0.012, { b: 0.003 });
    S.tube(P, [[-0.672, 1.3, Z(1.3) + 0.01], [-0.74, 1.31, Z(1.3) - 0.01], [-0.79, 1.36, Z(1.3) - 0.015]], 0.007, { n: 7, seg: 12 }); S.disc(P, -0.795, 1.4, Z(1.3) - 0.016, 0.062, 0.02, { n: 28 }); S.disc(M.chrome, -0.795, 1.4, Z(1.3) - 0.005, 0.056, 0.003, { n: 28 });
    // ------------------------------------------------------------------ inside: dash, gauges, wheel, levers, pedals, frames and canvas
    const yf = 0.54; S.box(P, 0, yf - 0.012, zs(2.2), 0.95, 0.024, 1.94); for (const [a, b] of [[1.23, 2.14], [3.02, 3.18]]) S.box(P, 0, yf - 0.012, zs((a + b) / 2), 2 * HW - 0.03, 0.024, b - a); for (let i = 0; i < 9; i++) S.box(P, 0, yf + 0.003, zs(1.55 + i * 0.09), 1.2, 0.008, 0.03, { b: 0.003 });
    S.box(P, 0, 0.8, zs(1.28), 2 * HW - 0.02, 0.38, 0.03); S.box(P, 0, 0.915, zs(1.352), 2 * HW - 0.03, 0.14, 0.02, { b: 0.006 });
    B.gauges([[-0.03, 0.925, 0.042], [-0.12, 0.945, 0.024], [-0.12, 0.89, 0.024], [0.06, 0.945, 0.024], [0.06, 0.89, 0.024]], zs(1.362)); for (const x of [0.13, 0.17, -0.18, -0.21]) S.disc(M.black, x, 0.9, zs(1.372), 0.011, 0.022, { n: 12 });
    for (const x of [0.34, 0.46, 0.58]) { S.box(M.ink, x, 0.922, zs(1.3635), 0.085, 0.055, 0.002); for (let i = 0; i < 4; i++) S.box(M.black, x, 0.94 - i * 0.012, zs(1.365), 0.066, 0.004, 0.001); }
    S.tube(P, [[0.3, 0.87, zs(1.365)], [0.34, 0.86, zs(1.41)], [0.5, 0.86, zs(1.41)], [0.54, 0.87, zs(1.365)]], 0.0085, { n: 7, seg: 16 }); // the passenger's grab bar
    S.steering([-0.33, 1.06, zs(1.66)], { rad: 0.2, tilt: 0.62, m: M.trim }); S.rod(P, [-0.33, 1.05, zs(1.655)], [-0.33, 0.62, zs(1.33)], 0.019, { n: 10 });
    for (const [x, len, s] of [[0.0, 0.42, 1.6], [0.075, 0.3, 1.64], [0.12, 0.27, 1.64]]) { S.rod(M.hub, [x, yf, zs(s)], [x + 0.01, yf + len, zs(s - 0.05)], 0.0075, { n: 7 }); S.ball(M.black, x + 0.01, yf + len, zs(s - 0.05), 0.021, { n: 12 }); }
    for (const x of [-0.42, -0.27]) { S.rod(M.hub, [x, yf + 0.02, zs(1.33)], [x, yf + 0.13, zs(1.39)], 0.007, { n: 6 }); S.disc(M.hub, x, yf + 0.135, zs(1.395), 0.03, 0.01, { n: 16 }); } S.box(M.hub, -0.19, yf + 0.06, zs(1.38), 0.045, 0.012, 0.12, { rx: -0.6 }); S.box(P, 0.02, yf + 0.04, zs(1.52), 0.3, 0.09, 0.42, { b: 0.04, seg: 3 });
    for (const sx of both) { // seats: a bent tube, a cushion and a back of canvas laced to it
      const x = sx * 0.34, y = yf - 0.02, z = zs(1.62); S.box(M.canvas, x, y + 0.27, z + 0.24, 0.44, 0.1, 0.46, { b: 0.04, seg: 4 }); S.box(P, x, y + 0.13, z + 0.24, 0.4, 0.2, 0.4, { b: 0.01 });
      S.box(M.canvas, x, y + 0.53, z + 0.52, 0.42, 0.34, 0.075, { b: 0.035, seg: 4, rx: 0.12 }); S.tube(P, [[x - 0.225, y + 0.2, z + 0.44], [x - 0.225, y + 0.42, z + 0.53], [x - 0.225, y + 0.66, z + 0.565], [x - 0.18, y + 0.715, z + 0.572], [x + 0.18, y + 0.715, z + 0.572], [x + 0.225, y + 0.66, z + 0.565], [x + 0.225, y + 0.42, z + 0.53], [x + 0.225, y + 0.2, z + 0.44]], 0.0115, { n: 8, seg: 44 });
    }
    { const y = yf + 0.06, z = zs(2.38); S.box(M.canvas, 0, y + 0.26, z + 0.24, 0.9, 0.1, 0.46, { b: 0.04, seg: 4 }); S.box(M.canvas, 0, y + 0.49, z + 0.53, 0.88, 0.3, 0.075, { b: 0.035, seg: 4, rx: 0.1 }); S.tube(P, [[-0.47, y - 0.04, z + 0.05], [-0.47, y + 0.2, z + 0.06], [-0.47, y + 0.22, z + 0.42], [-0.47, y + 0.5, z + 0.56], [-0.42, y + 0.61, z + 0.575], [-0.2, y + 0.63, z + 0.575], [0.2, y + 0.63, z + 0.575], [0.42, y + 0.61, z + 0.575], [0.47, y + 0.5, z + 0.56], [0.47, y + 0.22, z + 0.42], [0.47, y + 0.2, z + 0.06], [0.47, y - 0.04, z + 0.05]], 0.0115, { n: 8, seg: 60 }); }
    S.box(P, 0.597, 0.83, zs(2.65), 0.265, 0.09, 1.0, { b: 0.02, two: true, seg: 3 }); S.box(P, 0.472, 0.7, zs(2.65), 0.012, 0.3, 1.0, { two: true }); S.box(P, 0.6, 0.7, zs(2.146), 0.26, 0.3, 0.012, { two: true }); // the wheel boxes, with their tool lids
    S.box(P, 0.61, 0.873, zs(2.98), 0.2, 0.008, 0.26, { b: 0.003, two: true }); S.box(M.hub, 0.53, 0.88, zs(2.98), 0.02, 0.01, 0.05, { two: true });
    // the hood's two bows, folded down round the back of the tub, and the canvas roll strapped between them
    for (const [y, o] of [[0.985, 0], [1.012, 0.012]]) S.tube(P, [...[[1, 2.42], [1, 2.8], [1, 3.06]].map(([k, s]) => [k * (HW + 0.02 + o), y, zs(s)]), [HW - 0.02 + o, y, zs(3.145)], [HW - 0.09, y, zs(3.17)], [0, y, zs(3.17)], [-HW + 0.09, y, zs(3.17)], [-HW + 0.02 - o, y, zs(3.145)], ...[[-1, 3.06], [-1, 2.8], [-1, 2.42]].map(([k, s]) => [k * (HW + 0.02 + o), y, zs(s)])], 0.0105, { n: 8, seg: 70 });
    S.box(P, HW + 0.012, 0.985, zs(2.42), 0.03, 0.08, 0.04, { b: 0.006, two: true });
    // ------------------------------------------------------------------ on the sides: grab handles, straps, the pioneer tools under the driver's door
    for (const s of [2.24, 2.92]) S.tube(P, [[HW, 0.84, zs(s)], [HW + 0.034, 0.842, zs(s + 0.012)], [HW + 0.034, 0.842, zs(s + 0.13)], [HW, 0.84, zs(s + 0.142)]], 0.007, { n: 7, seg: 18, two: true });
    for (const s of [1.3, 2.16]) for (const y of [0.6, 0.67]) S.box(M.hub, HW + 0.006, y, zs(s), 0.012, 0.008, 0.035, { b: 0.002, two: true });
    const xt = -HW - 0.02; S.rod(M.wood, [xt, 0.655, zs(1.36)], [xt, 0.655, zs(2.02)], 0.0155, { n: 9 }); S.box(P, xt, 0.655, zs(2.05), 0.026, 0.05, 0.08, { b: 0.01 }); S.extrude(P, fillet([[-0.075, 0], [0.075, 0], [0.09, 0.13, 0.05], [0, 0.23, 0.08], [-0.09, 0.13, 0.05]], 0.012, 4).map(([a, b]) => [zs(2.075) + b, 0.655 + a]), 0.007, { plane: "zy", at: xt - 0.004, bevel: 0.002 }); S.box(M.wood, xt, 0.655, zs(1.345), 0.03, 0.11, 0.03, { b: 0.01 });
    S.rod(M.wood, [xt, 0.565, zs(1.35)], [xt, 0.565, zs(2.0)], 0.0145, { n: 9 }); S.extrude(M.steel, [[0, -0.035], [0, 0.035], [0.09, 0.05], [0.135, 0.075], [0.135, -0.075], [0.09, -0.05]].map(([a, b]) => [zs(1.33) + b * 0.9, 0.565 - 0.045 + a]), 0.02, { plane: "zy", at: xt - 0.01, bevel: 0.004 });
    for (const s of [1.5, 1.84]) S.box(M.web, xt - 0.001, 0.61, zs(s), 0.044, 0.15, 0.028, { b: 0.012, seg: 3 });
    S.disc(P, HW - 0.12 - 1.23 + 0.02, 0.795, zs(1.98), 0.034, 0.02, { axis: "y", n: 18 }); // the filler under the driver's seat
    // ------------------------------------------------------------------ the tail
    const zr = zs(S1); S.spare(wheels(M), [0.3, 0.9, zr + 0.112]); S.disc(P, 0.3, 0.9, zr + 0.03, 0.09, 0.07, { n: 22 }); for (let i = 0; i < 3; i++) S.box(P, 0.3 + 0.1 * cos(i * 2.094 + 0.5), 0.9 + 0.1 * sin(i * 2.094 + 0.5), zr + 0.012, 0.1, 0.05, 0.024, { b: 0.005, rz: i * 2.094 + 0.5 });
    { // the jerrican in its rack: a pressed X on its faces, three handles, the cap, the strap
      const x = -0.37, y = 0.82, z = zr + 0.115; S.box(P, x, y, z, 0.345, 0.44, 0.155, { b: 0.03, seg: 4 }); for (const a of [0.72, -0.72]) S.box(P, x, y - 0.01, z + 0.0775, 0.022, 0.4, 0.008, { b: 0.003, rz: a }); S.box(P, x, y, z, 0.351, 0.012, 0.161, { b: 0.003 });
      for (const o of [-0.045, 0, 0.045]) S.tube(P, [[x - 0.09, y + 0.215, z + o], [x - 0.075, y + 0.25, z + o], [x + 0.06, y + 0.25, z + o], [x + 0.075, y + 0.215, z + o]], 0.0075, { n: 6, seg: 14 }); S.disc(P, x + 0.12, y + 0.235, z, 0.03, 0.045, { axis: "y", n: 18 }); S.box(P, x + 0.12, y + 0.262, z, 0.06, 0.01, 0.03, { b: 0.003 });
      S.box(P, x, 0.592, z, 0.39, 0.05, 0.19, { b: 0.006 }); S.box(P, x, 0.7, z + 0.093, 0.39, 0.03, 0.008, { b: 0.002 }); for (const sx of both) S.box(P, x + sx * 0.189, 0.65, z, 0.012, 0.14, 0.19, { b: 0.003 }); S.box(M.web, x, y + 0.03, z, 0.352, 0.03, 0.17, { b: 0.012, seg: 3 }); S.box(M.hub, x + 0.06, y + 0.03, z + 0.088, 0.045, 0.04, 0.008, { b: 0.002 });
    }
    B.button(M.tail, 0.665, 0.6, zr, 0.026, 1, { base: P }); B.button(M.ruby, 0.655, 0.52, zr, 0.024, 1, { base: M.hub, h: 0.006, dome: 0.25 }); S.disc(M.hub, 0.12, 0.505, zr + 0.012, 0.026, 0.024, { n: 16 });
    const ry = v.hDep + 0.045; S.box(P, 0, ry, zs(L) - 0.065, 1.24, 0.09, 0.07, { b: 0.006 });
    for (const sx of both) { S.tube(P, [[sx * 0.34, ry, zs(L) - 0.03], [sx * 0.4, ry, zs(L) + 0.0], [sx * 0.62, ry, zs(L) - 0.005], [sx * 0.67, ry, zs(L) - 0.06]], 0.02, { n: 9, seg: 18 }); S.box(P, sx * 0.31, ry + 0.02, zs(S1 - 0.1), 0.06, 0.08, 0.3, { b: 0.006 }); }
    S.box(M.hub, 0, ry, zs(L) - 0.02, 0.13, 0.085, 0.022, { b: 0.005 }); S.tube(M.hub, [[0, ry - 0.025, zs(L) - 0.01], [0, ry - 0.03, zs(L) + 0.055], [0, ry + 0.01, zs(L) + 0.075], [0, ry + 0.035, zs(L) + 0.05]], 0.013, { n: 8, seg: 16 }); S.box(M.hub, 0, ry + 0.045, zs(L) + 0.02, 0.03, 0.02, 0.07, { b: 0.006 });
    c.drawUnder({ exhaust: "right" });
  },
});
