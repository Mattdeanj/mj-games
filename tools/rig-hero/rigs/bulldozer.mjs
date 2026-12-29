// The armored bulldozer (the owner, 2026-12-28). node tools/rig-hero/rigs/bulldozer.mjs   Our own machine, drawn from nothing but how such machines are built.
// Metres, Y up, nose toward -Z, ground Y = 0. What moves (js/digger-model.js): Blade (origin on its trunnions, with its arms), RamB and RamR (the lift rams).
import { machine, B } from "../crawler.mjs";
import { seq } from "../detail.mjs";
const G = machine("bulldozer"), { rig, M, A, D, box, disc, ring, rod, tube, extrude, lathe, sheet, bolts, stripes, half } = G, { PI, sin, cos } = Math;
const F = A - rig.fo, Z = D + rig.ro, ROOF = rig.roof;
function body() {
  G.frames();
  // the hull between the tracks, and the long hood over the engine
  extrude(M.dark, [[F + 0.35, 0.72], [Z - 0.55, 0.62], [Z - 0.25, 0.95], [Z - 0.25, 1.5], [F + 0.2, 1.5], [F + 0.2, 0.95]], 1.5, { plane: "zy", at: -0.75, bevel: 0.02 });
  extrude(M.paint, [[F + 0.12, 1.12], [0.35, 1.3], [0.35, 2.32], [-0.6, 2.32], [F + 0.3, 2.12], [F + 0.12, 2.0]], 1.24, { plane: "zy", at: -0.62, bevel: 0.05, bs: 3 });
  // the grille: armored slats before the radiator, work lamps in their own guards
  box(M.black, 0, 1.55, F + 0.1, 1.0, 0.78, 0.06); for (let i = 0; i < 7; i++) box(M.dark, 0, 1.24 + i * 0.105, F + 0.045, 1.06, 0.07, 0.1, { rx: 0.5, b: 0.008, seg: 1 }); for (const x of [-0.56, 0, 0.56]) box(M.paint, x, 1.56, F + 0.03, 0.07, 0.9, 0.12, B);
  // hood sides: doors, louvres, hinges
  for (const s of [-1, 1]) { for (const z of [-1.95, -1.1, -0.25]) { box(M.paint, s * 0.635, 1.72, z, 0.04, 0.78, 0.74, B); for (let i = 0; i < 6; i++) box(M.black, s * 0.66, 1.5 + i * 0.09, z, 0.012, 0.035, 0.52); for (const y of [1.42, 2.02]) box(M.dark, s * 0.665, y, z - 0.3, 0.03, 0.07, 0.05, B); } }
  // exhausts, intake with its cap
  for (const x of [-0.26, 0.26]) { rod(M.dark, [x, 2.2, -1.0], [x, 3.15, -1.0], 0.075, { n: 16 }); disc(M.dark, x, 2.42, -1.0, 0.125, 0.4, { axis: "y", n: 20 }); rod(M.trim, [x, 3.13, -1.0], [x, 3.3, -0.93], 0.07, { n: 16 }); disc(M.black, x, 3.305, -0.928, 0.055, 0.012, { axis: "y", n: 14 }); }
  rod(M.dark, [0.36, 2.2, -0.35], [0.36, 2.85, -0.35], 0.09, { n: 16 }); disc(M.trim, 0.36, 2.95, -0.35, 0.16, 0.2, { axis: "y", n: 22, r2: 0.13 });
  // fenders with a step and a rail over the tracks
  for (const s of [-1, 1]) { box(M.deck, s * half, 1.42, 0.95, 0.66, 0.05, 2.3, B); box(M.paint, s * (half + 0.31), 1.36, 0.95, 0.04, 0.16, 2.3, B); box(M.paint, s * 1.1, 1.75, 1.75, 0.72, 0.62, 0.95, { b: 0.05 }); bolts(seq(4, i => [s * (0.86 + i * 0.16), 2.065, 1.4])); box(M.dark, s * (half + 0.3), 1.05, 0.1, 0.24, 0.04, 0.3, B); tube(M.dark, [[s * 1.44, 1.45, -0.12], [s * 1.44, 2.2, -0.1], [s * 1.44, 2.25, 0.5], [s * 1.44, 1.5, 0.55]], 0.022, { n: 8 }); }
  // the cab: a thick steel box with small, deep windows
  const c0 = 0.4, c1 = 1.95, w = 0.92, y0 = 1.45;
  extrude(M.paint, [[c0, y0], [c1, y0], [c1 + 0.06, 2.3], [c1 - 0.02, ROOF - 0.16], [c0 + 0.12, ROOF - 0.16], [c0 - 0.04, 2.3]], w * 2, { plane: "zy", at: -w, bevel: 0.05, bs: 2 });
  box(M.paint, 0, ROOF - 0.09, (c0 + c1) / 2, w * 2 + 0.26, 0.12, c1 - c0 + 0.34, { b: 0.04 }); box(M.deck, 0, ROOF - 0.03, (c0 + c1) / 2, w * 2, 0.02, c1 - c0, B);
  for (const [x, wd] of [[-0.45, 0.72], [0.45, 0.72]]) { box(M.trim, x, 2.86, c0 + 0.005, wd + 0.14, 0.72, 0.1, { b: 0.02, rx: -0.08 }); box(M.pane, x, 2.86, c0 - 0.05, wd, 0.56, 0.03, { rx: -0.08 }); for (let i = 0; i < 3; i++) box(M.dark, x, 2.68 + i * 0.18, c0 - 0.085 + i * 0.015, wd + 0.06, 0.028, 0.028, B); }
  for (const s of [-1, 1]) { box(M.trim, s * (w + 0.02), 2.82, 1.42, 0.08, 0.68, 0.72, { b: 0.02 }); box(M.pane, s * (w + 0.065), 2.82, 1.42, 0.02, 0.52, 0.56); box(M.paint, s * (w + 0.03), 2.4, 0.72, 0.06, 1.42, 0.5, { b: 0.02 }); box(M.pane, s * (w + 0.065), 2.86, 0.72, 0.02, 0.4, 0.3); box(M.dark, s * (w + 0.09), 2.3, 0.9, 0.05, 0.05, 0.2, B); for (const y of [2.0, 2.9]) box(M.dark, s * (w + 0.07), y, 0.5, 0.05, 0.16, 0.06, B);
    bolts(seq(5, i => [s * (w + 0.03), 1.62, 0.62 + i * 0.28]), 0.024, "x"); }
  box(M.trim, 0, 2.84, c1 + 0.03, 1.2, 0.6, 0.08, { b: 0.02 }); box(M.pane, 0, 2.84, c1 + 0.08, 1.04, 0.44, 0.02); for (let i = 0; i < 5; i++) box(M.dark, -0.44 + i * 0.22, 2.84, c1 + 0.1, 0.026, 0.52, 0.026, B);
  // lamps, a beacon, aerial
  for (const x of [-0.85, -0.5, 0.5, 0.85]) { box(M.trim, x, ROOF + 0.06, c0 - 0.02, 0.22, 0.16, 0.12, B); box(M.day, x, ROOF + 0.06, c0 - 0.085, 0.17, 0.11, 0.012); } for (const s of [-1, 1]) { box(M.trim, s * 0.85, ROOF + 0.06, c1 + 0.1, 0.22, 0.14, 0.1, B); box(M.work, s * 0.85, ROOF + 0.06, c1 + 0.156, 0.17, 0.09, 0.012); }
  disc(M.trim, 0, ROOF + 0.02, 1.6, 0.09, 0.06, { axis: "y", n: 20 }); disc(M.beacon, 0, ROOF + 0.11, 1.6, 0.075, 0.13, { axis: "y", n: 20, r2: 0.055 }); rod(M.trim, [0.75, ROOF, 1.75], [0.78, ROOF + 1.1, 1.9], 0.009, { n: 6 });
  // the tail: fuel tank, lamps, and the ripper, drawn up
  box(M.paint, 0, 1.72, Z - 0.62, 1.5, 0.9, 0.62, { b: 0.07 }); box(M.dark, 0, 1.72, Z - 0.3, 1.1, 0.5, 0.03, B); for (const s of [-1, 1]) { box(M.trim, s * 0.62, 1.95, Z - 0.29, 0.18, 0.12, 0.05, B); box(M.tail, s * 0.62, 1.95, Z - 0.26, 0.14, 0.08, 0.012); }
  for (const s of [-1, 1]) { extrude(M.paint, [[Z - 0.75, 0.9], [Z - 0.05, 1.0], [Z - 0.05, 1.18], [Z - 0.75, 1.14]], 0.1, { plane: "zy", at: s * 0.5 - 0.05, bevel: 0.01, bs: 1 }); rod(M.dark, [s * 0.34, 1.4, Z - 0.5], [s * 0.34, 1.12, Z - 0.02], 0.06, { n: 12 }); }
  box(M.paint, 0, 1.06, Z - 0.02, 1.7, 0.26, 0.24, { b: 0.03 }); for (const x of [-0.62, 0, 0.62]) { extrude(M.dark, [[Z - 0.09, 1.3], [Z + 0.05, 1.3], [Z + 0.03, 0.85], [Z - 0.17, 0.62], [Z - 0.21, 0.66], [Z - 0.09, 0.9]], 0.09, { plane: "zy", at: x - 0.045, bevel: 0.01, bs: 1 }); }
  // the push arms' trunnions on the track frames, the lift rams' brackets on the hood
  for (const s of [-1, 1]) { disc(M.dark, s * (half + 0.36), 0.62, 0.35, 0.15, 0.16, { axis: "x", n: 22, two: true }); box(M.paint, s * 0.72, 1.78, F + 0.95, 0.24, 0.34, 0.3, { b: 0.03 }); }
  // its number, on the cab
  for (const s of [-1, 1]) { box(M.white, s * (w + 0.032), 2.24, 1.42, 0.012, 0.2, 0.42); for (const z of [1.3, 1.42, 1.54]) box(M.trim, s * (w + 0.04), 2.24, z, 0.01, 0.13, 0.05); }
}
// The blade and its arms, about the trunnions. The steel is curved: earth rolls up it and falls forward.
const PZ = 0.35, PY = 0.62, EZ = A - rig.blade.out - PZ, W = rig.blade.w / 2, H = rig.blade.h, EY = -PY;
function blade() {
  const face = u => [EZ + 0.30 * (4 * (u - 0.52) ** 2 * -1 + 1) - 0.0, EY + 0.02 + u * H], cols = seq(13, i => -W + i * W / 6), bow = x => -0.34 * Math.max(0, Math.abs(x) / W - 0.72) / 0.28;
  const row = (dz, k = 0) => seq(11, j => cols.map(x => { const [z, y] = face(j / 10); return [x, y, z + bow(x) + dz + k * 0]; }));
  sheet(M.worn, row(0), { from: [0, EY + H / 2, EZ + 6], flat: false, two: true }); sheet(M.paint, row(0.07), { from: [0, EY + H / 2, EZ - 6], two: true });
  // edges closed, ribs behind, the cutting edge and its corner bits
  for (const s of [-1, 1]) for (let j = 0; j < 10; j++) { const [z, y] = face(j / 10), [z1, y1] = face((j + 1) / 10), b = bow(W); box(M.paint, s * W, (y + y1) / 2, (z + z1) / 2 + b + 0.035, 0.05, y1 - y + 0.02, 0.12, { rx: Math.atan2(z1 - z, y1 - y) }); }
  for (let i = 0; i < 12; i++) { const x = (cols[i] + cols[i + 1]) / 2, b = bow(x), sl = Math.atan2(bow(cols[i]) - bow(cols[i + 1]), W / 6); box(M.steel, x, EY + 0.1, EZ + b - 0.045, W / 6 + 0.03, 0.24, 0.05, { ry: sl, b: 0.006, seg: 1 }); const [zt, yt] = face(1); box(M.paint, x, yt + 0.02, zt + b + 0.02, W / 6 + 0.02, 0.1, 0.14, { ry: sl, b: 0.012, seg: 1 }); }
  // the guard over the top: slats the driver sees through
  for (let i = 0; i < 9; i++) { const x = -W * 0.68 + i * W * 0.17, [zt, yt] = face(1); box(M.paint, x, yt + 0.19, zt + 0.05, 0.05, 0.3, 0.05, B); } { const [zt, yt] = face(1); box(M.paint, 0, yt + 0.35, zt + 0.05, W * 1.44, 0.06, 0.08, B); }
  for (const x of [-1.72, -0.95, -0.32, 0.32, 0.95, 1.72]) box(M.paint, x, EY + H * 0.5, EZ + 0.42 + bow(x), 0.07, H * 0.8, 0.2, { b: 0.012, seg: 1 }); box(M.paint, 0, EY + 0.45, EZ + 0.5, W * 1.62, 0.2, 0.18, { b: 0.03 }); box(M.paint, 0, EY + 1.32, EZ + 0.5, W * 1.5, 0.14, 0.14, { b: 0.03 });
  // arms along the outside of the tracks
  for (const s of [-1, 1]) { const x = s * (half + 0.45); extrude(M.paint, [[0.14, 0.12], [0.14, -0.13], [EZ + 0.55, EY + 0.34], [EZ + 0.4, EY + 0.62], [-1.2, 0.13]], 0.15, { plane: "zy", at: x - 0.075, bevel: 0.02, bs: 2 }); disc(M.steel, x + s * 0.09, 0, 0, 0.1, 0.05, { axis: "x", n: 20, two: true }); rod(M.dark, [x, 0.1, -1.9], [s * (half + 0.3), EY + 1.32, EZ + 0.5], 0.055, { n: 12 }); }
  for (const s of [-1, 1]) box(M.dark, s * 0.72, EY + 1.05, EZ + 0.56, 0.2, 0.24, 0.16, { b: 0.02 });
  stripes(-W * 0.6, W * 0.6, EY + H - 0.03, face(1)[0] - 0.052, 0.085);
}
G.add("Body", body); G.add("Blade", blade, G.root, [0, PY, PZ]);
G.add("RamB", G.barrel(0.86, 0.09, [-0.72, 0.72])); G.add("RamR", G.piston(0.95, 0.05, [-0.72, 0.72]));
await G.save();
