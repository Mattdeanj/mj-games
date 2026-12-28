// The attack helicopter, an AH-64D Apache (the owner, 2026-12-28: "Yeah, I think I'd like a helicopter"). node tools/rig-hero/rigs/apache.mjs
// Metres, Y up, nose toward -Z, ground Y = 0, the mast over Z = 0. From published sizes: fuselage 15.06 m, rotor 14.63 m, 17.73 m over both rotors, wings 5.23 m, tail rotor 2.79 m;
// what is between them is read off drawings. The file holds the parts, js/chopper-model.js moves them:
//   Body · Rotor (origin on its hub, blades out along X and Z) · TailRotor (origin on its hub, turns about X) · Turret (the chin gun's ring) > Gun (origin on its trunnion)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { studio, T, bakeTree, pack, seq, fillet, circle, curve } from "../detail.mjs";
const { PI, sin, cos, abs, sign, pow } = Math;
const S = studio("apache", {
  mats: (mat) => ({
    paint: mat("Paint", 0x4d5140, 0.1, 0.62, { clearcoat: 0.12, clearcoatRoughness: 0.6 }),
    dark: mat("Drab", 0x363a2e, 0.1, 0.7),
    blade: mat("Blade", 0x1b1c1d, 0.1, 0.62),
    frame: mat("Frame", 0x2b2d2c, 0.4, 0.55),
    visor: mat("Glass", 0x1a2524, 0.55, 0.06, { clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.62 }),
    optic: mat("Optic", 0x5a3a22, 0.7, 0.08, { clearcoat: 1 }),
    yellow: mat("Mark", 0xd9a92a, 0.05, 0.6),
    olive: mat("Suit", 0x5b5a45, 0, 0.9),
  }),
});
const { M, box, disc, ring, ball, rod, bar, tube, sheet, extrude, lathe, flush, node } = S, two = true;
const bolts = (list, rad = 0.012, axis = "x", both = true) => { for (const [x, y, z] of list) disc(M.steel, x, y, z, rad, 0.012, { axis, n: 6, two: both }); };
// A closed skin through rings of a flat-sided oval: [z, bottom, top, half width, how square].
function skin(m, st, { n = 28, x = 0, ends = true, mirror = false } = {}) {
  const ringAt = ([z, yb, yt, w, e = 4]) => seq(n + 1, (i) => { const a = (i / n) * 2 * PI, c = cos(a), s = sin(a), p = 2 / e; return [x + w * sign(c) * pow(abs(c), p), (yb + yt) / 2 + ((yt - yb) / 2) * sign(s) * pow(abs(s), p), z]; });
  const from = [x, (st[0][1] + st[0][2]) / 2, 0];
  for (let i = 0; i < st.length - 1; i++) { /* faces away from its own middle */ }
  const rows = st.map(ringAt), mid = st[Math.floor(st.length / 2)]; from[1] = (mid[1] + mid[2]) / 2; from[2] = mid[0];
  sheet(m, rows, { from, two: mirror });
  if (ends) for (const [r, q] of [[rows[0], st[0]], [rows.at(-1), st.at(-1)]]) sheet(m, [r, r.map(() => [x, (q[1] + q[2]) / 2, q[0]])], { from, two: mirror });
}
const fine = (st, step = 0.35) => { const c = [1, 2, 3, 4].map((k) => curve(st.map((q) => [q[0], q[k] ?? 4]))), a = st[0][0], b = st.at(-1)[0], N = Math.ceil((b - a) / step); return seq(N + 1, (i) => { const z = a + ((b - a) * i) / N; return [z, ...c.map((f) => f(z))]; }); };

const HULL = [[-5.28, 1.2, 1.72, 0.36, 4], [-4.9, 1.04, 1.9, 0.47, 4.4], [-4.2, 0.92, 1.98, 0.56, 5], [-3.0, 0.88, 2.05, 0.6, 5.5], [-1.6, 0.86, 2.5, 0.64, 5], [-0.6, 0.86, 2.64, 0.68, 4.6], [0.9, 0.9, 2.62, 0.68, 4.4], [2.0, 1.02, 2.46, 0.6, 4], [3.0, 1.22, 2.34, 0.46, 3.4], [4.6, 1.42, 2.22, 0.35, 3], [7.4, 1.62, 2.12, 0.25, 2.8], [9.1, 1.72, 2.1, 0.18, 2.8]];
const LONG = [1.0, 0.9, 0.96, 2.28];
function body() {
  skin(M.paint, fine(HULL));
  // panel lines and access doors down the sides
  for (const z of [-4.35, -3.1, 1.35, 2.6, 4.2, 5.8, 7.2]) { const q = fine(HULL, 0.05).reduce((a, b) => (abs(b[0] - z) < abs(a[0] - z) ? b : a)); skin(M.dark, [[z - 0.012, q[1] - 0.003, q[2] + 0.003, q[3] + 0.003, q[4]], [z + 0.012, q[1] - 0.003, q[2] + 0.003, q[3] + 0.003, q[4]]], { ends: false }); }
  // the avionics bays along the cheeks
  skin(M.paint, fine([[-4.05, 1.12, 1.5, 0.12, 4], [-3.7, 0.95, 1.72, 0.36, 5], [-2.6, 0.9, 1.78, 0.42, 6], [-1.0, 0.9, 1.78, 0.42, 6], [-0.2, 0.98, 1.7, 0.36, 5], [0.55, 1.2, 1.5, 0.1, 4]], 0.3), { x: 0.6, mirror: true });
  for (const z of [-3.2, -2.25, -1.3]) { box(M.dark, 1.021, 1.34, z, 0.008, 0.6, 0.014, { two }); box(M.dark, 1.018, 1.34, z + 0.45, 0.012, 0.42, 0.62, { two, b: 0.005, seg: 1 }); bolts(seq(4, (i) => [1.026, 1.34 + (i & 1 ? 0.17 : -0.17), z + 0.45 + (i > 1 ? 0.26 : -0.26)])); }
  box(M.frame, 1.0, 0.93, -2.0, 0.1, 0.03, 2.3, { two, b: 0.01 });      // the step along the bay
  for (const [y, z] of [[1.95, -1.05], [2.3, -0.95]]) box(M.black, 0.672, y, z, 0.05, 0.1, 0.2, { two });      // kick-in steps

  // ---- the canopy: flat panes in a stout frame, gunner in front and low, pilot behind and high
  const top = [[-4.62, 1.96], [-4.02, 2.5], [-3.12, 2.56], [-2.78, 2.9], [-1.72, 2.98], [-1.42, 2.74]], sill = [[-4.62, 1.93], [-4.02, 1.98], [-3.12, 2.03], [-2.78, 2.06], [-1.72, 2.38], [-1.42, 2.52]], wt = [0.3, 0.36, 0.39, 0.38, 0.4, 0.42], ws = [0.46, 0.53, 0.575, 0.585, 0.62, 0.64];
  const row = (i, k) => { const [z, y] = top[i], [zb, yb] = sill[i]; return k === 0 ? [ws[i], yb, zb] : k === 1 ? [wt[i], y, z] : k === 2 ? [-wt[i], y, z] : [-ws[i], yb, zb]; };
  sheet(M.visor, seq(6, (i) => seq(4, (k) => row(i, k))), { from: [0, 2.0, -3], flat: true });
  for (let i = 0; i < 6; i++) { bar(M.paint, row(i, 0), row(i, 1), 0.055, 0.045, { two }); bar(M.paint, row(i, 1), row(i, 2), 0.045, 0.055, { up: [0, 0, 1] }); if (i < 5) { bar(M.paint, row(i, 1), row(i + 1, 1), 0.05, 0.05, { two }); bar(M.paint, row(i, 0), row(i + 1, 0), 0.05, 0.07, { two }); } }
  // what is behind the glass: a dark tub, seats, screens and a crew of two in helmets
  box(M.cabin, 0, 2.0, -3.7, 0.92, 0.06, 1.5); box(M.cabin, 0, 2.18, -2.2, 0.98, 0.08, 1.3); box(M.cabin, 0, 2.42, -2.92, 0.7, 0.62, 0.06, { rx: -0.35 }); box(M.cabin, 0, 2.6, -1.62, 0.76, 0.6, 0.06);
  for (const [y, z] of [[2.0, -3.42], [2.33, -2.02]]) {
    box(M.trim, 0, y + 0.22, z + 0.2, 0.44, 0.5, 0.09, { b: 0.03 }); box(M.trim, 0, y + 0.03, z, 0.44, 0.12, 0.42, { b: 0.03 });
    box(M.olive, 0, y + 0.2, z + 0.07, 0.36, 0.34, 0.2, { b: 0.08 }); rod(M.olive, [0.19, y + 0.3, z + 0.05], [0.17, y + 0.12, z - 0.22], 0.05, { two }); ball(M.trim, 0, y + 0.44, z + 0.03, 0.12, { sz: 1.12 }); ball(M.optic, 0, y + 0.43, z - 0.045, 0.088, { sy: 0.7 });
    box(M.trim, 0, y + 0.18, z - 0.5, 0.56, 0.24, 0.1, { rx: -0.3 }); for (const s of [-1, 1]) box(M.lens, s * 0.13, y + 0.19, z - 0.445, 0.17, 0.15, 0.01, { rx: -0.3 });
  }
  rod(M.frame, [0.2, 1.98, -4.5], [0.05, 2.32, -4.16], 0.012); rod(M.frame, [-0.2, 2.55, -2.78], [-0.03, 2.8, -2.6], 0.012);      // wipers

  // ---- the nose: sights in a drum that is wider than it, and the pilot's night eye on top
  box(M.dark, 0, 1.46, -5.24, 0.3, 0.42, 0.3, { b: 0.05 });
  for (const s of [-1, 1]) { disc(M.paint, s * 0.29, 1.44, -5.38, 0.27, 0.34, { axis: "x", n: 30 }); box(M.paint, s * 0.29, 1.44, -5.5, 0.34, 0.4, 0.26, { b: 0.05 }); disc(M.frame, s * 0.47, 1.44, -5.38, 0.2, 0.02, { axis: "x", n: 26 }); }
  box(M.optic, 0.29, 1.47, -5.636, 0.2, 0.24, 0.02, { b: 0.008 }); box(M.black, 0.29, 1.47, -5.63, 0.25, 0.29, 0.02, { b: 0.01 }); box(M.black, -0.29, 1.47, -5.63, 0.26, 0.3, 0.02, { b: 0.01 }); disc(M.optic, -0.34, 1.5, -5.64, 0.07, 0.02); disc(M.optic, -0.22, 1.4, -5.64, 0.04, 0.02);
  disc(M.frame, 0, 1.76, -5.2, 0.13, 0.12, { axis: "y" }); ball(M.paint, 0, 1.88, -5.22, 0.17, { sx: 1.25 }); disc(M.optic, 0, 1.89, -5.385, 0.075, 0.03);
  for (const [x, y] of [[0.44, 1.72]]) rod(M.frame, [x, y, -4.85], [x + 0.06, y + 0.04, -5.2], 0.014, { two });      // air data probes

  // ---- the roof behind the cockpit, the mast and the engines
  skin(M.paint, fine([[-1.62, 2.4, 2.82, 0.4, 4], [-1.1, 2.4, 3.05, 0.44, 4], [0, 2.4, 3.16, 0.46, 4], [1.2, 2.4, 3.08, 0.42, 4], [2.4, 2.3, 2.75, 0.3, 3.4], [3.3, 2.1, 2.42, 0.18, 3]], 0.25));
  box(M.black, 0, 2.93, -1.5, 0.5, 0.14, 0.12, { rx: -0.4 });
  lathe(M.dark, [[0.34, 3.08], [0.26, 3.2], [0.17, 3.36], [0.15, 3.5]], { axis: "y", n: 26, y: 0, face: "out" });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; rod(M.steel, [cos(a) * 0.3, 3.1, sin(a) * 0.3], [cos(a) * 0.24, 3.46, sin(a) * 0.24], 0.022); }
  skin(M.paint, fine([[-0.82, 2.2, 2.76, 0.27, 4], [-0.5, 2.08, 2.86, 0.33, 4.5], [0.9, 2.06, 2.88, 0.34, 4.5], [1.6, 2.12, 2.82, 0.3, 4]], 0.3), { x: 1.02, mirror: true });
  ring(M.frame, 1.02, 2.48, -0.82, 0.25, 0.05, { two, n: 30 }); disc(M.black, 1.02, 2.48, -0.83, 0.24, 0.04, { two }); ball(M.steel, 1.02, 2.48, -0.84, 0.13, { two, sz: 1.5 }); for (let i = 0; i < 6; i++) { const a = i * PI / 3; rod(M.steel, [1.02 + cos(a) * 0.1, 2.48 + sin(a) * 0.1, -0.85], [1.02 + cos(a) * 0.24, 2.48 + sin(a) * 0.24, -0.85], 0.012, { two }); }
  box(M.dark, 1.362, 2.5, 0.35, 0.012, 0.44, 1.1, { two, b: 0.005, seg: 1 }); box(M.dark, 0.78, 2.45, 0.2, 0.3, 0.5, 1.6, { two });
  bolts([[1.37, 2.68, -0.12], [1.37, 2.32, -0.12], [1.37, 2.68, 0.82], [1.37, 2.32, 0.82]]);
  // the exhausts: finned boxes that turn the heat out and up
  box(M.frame, 1.06, 2.5, 1.98, 0.62, 0.62, 0.9, { two, b: 0.05, ry: 0.14 }); for (let i = 0; i < 3; i++) { box(M.black, 1.36, 2.32 + i * 0.18, 2.06, 0.1, 0.1, 0.62, { two, ry: 0.14 }); box(M.steel, 1.4, 2.39 + i * 0.18, 2.06, 0.06, 0.016, 0.7, { two, ry: 0.14 }); }
  box(M.black, 1.12, 2.5, 2.44, 0.44, 0.46, 0.03, { two, ry: 0.14 });

  // ---- stub wings, four rocket pods of nineteen
  extrude(M.paint, fillet([[0.6, -0.92], [2.5, -0.62], [2.62, -0.45], [2.62, 0.22], [2.5, 0.32], [0.6, 0.5]], 0.04, 2), 0.17, { plane: "xz", at: 1.72, bevel: 0.05, two });
  box(M.dark, 1.6, 1.8, 0.36, 1.7, 0.09, 0.14, { two, b: 0.02 });
  S.lampRect(2.56, 1.8, -0.55, 0.1, 0.08, { bezel: null }); box(M.tail, 2.56, 1.8, 0.3, 0.1, 0.08, 0.05, { two });
  for (const x of [1.46, 2.2]) {
    extrude(M.paint, fillet([[-0.62, 1.74], [0.32, 1.74], [0.2, 1.42], [-0.5, 1.42]], 0.03, 2), 0.12, { plane: "zy", at: x - 0.06, bevel: 0.015, two });
    const y = 1.2; lathe(M.paint, [[0.17, -1.28], [0.205, -1.24], [0.205, 0.32], [0.19, 0.42], [0.19, 0.4]], { axis: "z", n: 30, x, y, two, face: "out" });
    disc(M.dark, x, y, -1.262, 0.19, 0.03, { two, n: 30 }); disc(M.black, x, y, 0.4, 0.185, 0.03, { two, n: 30 }); for (const z of [-0.95, -0.42, 0.1]) ring(M.dark, x, y, z, 0.206, 0.006, { two, n: 30, k: 4 });
    for (const [a, b] of [[0, 0], ...seq(6, (i) => [cos(i * PI / 3) * 0.078, sin(i * PI / 3) * 0.078]), ...seq(12, (i) => [cos(i * PI / 6 + 0.26) * 0.151, sin(i * PI / 6 + 0.26) * 0.151])]) { ring(M.steel, x + a, y + b, -1.282, 0.033, 0.005, { two, n: 12, k: 4 }); disc(M.black, x + a, y + b, -1.28, 0.031, 0.012, { two, n: 12 }); ball(M.olive, x + a, y + b, -1.27, 0.022, { two, n: 6 }); }
  }

  // ---- main gear: a trailing arm and a long oleo each side, fat tires
  for (const s of [-1, 1]) {
    rod(M.paint, [s * 0.55, 1.22, -1.75], [s * 0.86, 0.36, -1.02], 0.07, { n: 12, r2: 0.05 }); rod(M.paint, [s * 0.68, 1.62, -0.72], [s * 0.86, 0.95, -0.9], 0.075, { n: 14 }); rod(M.chrome, [s * 0.86, 0.95, -0.9], [s * 0.88, 0.38, -1.02], 0.045, { n: 12 });
    rod(M.steel, [s * 0.84, 0.33, -1.02], [s * 1.12, 0.33, -1.02], 0.045, { n: 12 }); ring(M.rubber, s * 1.02, 0.33, -1.02, 0.226, 0.104, { axis: "x", n: 40, k: 14 }); disc(M.rubber, s * 1.02, 0.33, -1.02, 0.322, 0.11, { axis: "x", n: 40 });
    lathe(M.rim, [[0.16, 0.085], [0.13, 0.05], [0.06, 0.06], [0.0, 0.06]], { x: s * 1.02 + (s < 0 ? -0.0 : 0), y: 0.33, z: -1.02, n: 26, face: "out" }); disc(M.rim, s * 1.06, 0.33, -1.02, 0.15, 0.1, { axis: "x", n: 26 }); bolts([[1.115, 0.42, -1.02], [1.115, 0.24, -1.02], [1.115, 0.33, -0.93], [1.115, 0.33, -1.11]], 0.012, "x", false);
  }
  // cable cutters, the belly beacon, the countermeasure box
  extrude(M.frame, [[-3.98, 0.9], [-3.86, 0.9], [-3.92, 0.7], [-3.99, 0.72]], 0.02, { plane: "zy", at: 0.3 }); disc(M.ruby, 0, 0.84, 0.6, 0.05, 0.07, { axis: "y" }); ball(M.ruby, 0, 3.17, 0.75, 0.055);
  box(M.frame, -0.34, 1.9, 4.6, 0.12, 0.26, 0.4, { b: 0.01 }); for (let i = 0; i < 15; i++) box(M.black, -0.402, 1.81 + (i % 3) * 0.085, 4.44 + Math.floor(i / 3) * 0.08, 0.008, 0.06, 0.055);
  tube(M.frame, [[0.02, 2.3, 4.2], [0.02, 2.42, 4.4], [0.02, 2.36, 7.0], [0.02, 2.2, 7.3]], 0.012); extrude(M.dark, fillet([[5.6, 1.5], [5.9, 1.5], [5.85, 1.2], [5.72, 1.2]], 0.02, 2), 0.02, { plane: "zy", at: -0.01 });      // aerials

  // ---- the tail: a swept fin with its gearboxes, one flying tail plane low down, a wheel under the end
  extrude(M.paint, fillet([[7.85, 2.0], [8.45, 3.0], [8.72, 3.75], [9.12, 3.75], [9.36, 2.9], [9.4, 1.72], [8.9, 1.66]], 0.05, 3), 0.17, { plane: "zy", at: -0.085, bevel: 0.05 });
  extrude(M.dark, [[9.1, 3.6], [9.14, 3.6], [9.3, 2.5], [9.3, 1.9], [9.24, 1.9], [9.24, 2.5]], 0.18, { plane: "zy", at: -0.09 });
  ball(M.paint, 0, 2.1, 8.35, 0.2, { sz: 1.8 }); skin(M.paint, [[8.55, 3.38, 3.72, 0.13], [8.75, 3.34, 3.76, 0.17], [9.1, 3.36, 3.74, 0.15], [9.25, 3.45, 3.65, 0.08]]); rod(M.steel, [-0.1, 3.55, 8.95], [-0.42, 3.55, 8.95], 0.07, { n: 14 });
  extrude(M.paint, fillet([[0.0, 8.72], [1.55, 8.86], [1.7, 8.95], [1.7, 9.42], [0.0, 9.42]], 0.05, 3), 0.1, { plane: "xz", at: 1.72, bevel: 0.035, two }); box(M.dark, 0.86, 1.772, 9.3, 1.5, 0.104, 0.012, { two });
  rod(M.paint, [0, 1.72, 8.75], [0, 0.42, 9.2], 0.055, { n: 12 }); rod(M.chrome, [0, 1.6, 9.2], [0, 0.5, 9.22], 0.03, { n: 10 }); for (const s of [-1, 1]) bar(M.paint, [s * 0.09, 0.46, 9.2], [s * 0.09, 0.2, 9.25], 0.02, 0.07); ring(M.rubber, 0, 0.2, 9.25, 0.135, 0.065, { axis: "x", n: 30, k: 12 }); disc(M.rim, 0, 0.2, 9.25, 0.1, 0.1, { axis: "x" });
  box(M.day, 0, 3.0, 9.41, 0.05, 0.09, 0.03, { b: 0.01 }); box(M.tail, 0, 2.3, 9.42, 0.06, 0.16, 0.03, { b: 0.01 });
  // markings: a dark star on each side of the boom, a yellow band by the tail rotor
  const star = seq(10, (i) => { const a = i * PI / 5 + PI / 2, r = i & 1 ? 0.065 : 0.165; return [3.4 + cos(a) * r, 1.8 + sin(a) * r]; }); { const q = fine(HULL, 0.05).reduce((a, b) => (abs(b[0] - 3.4) < abs(a[0] - 3.4) ? b : a)); extrude(M.black, star, 0.02, { plane: "zy", at: q[3] - 0.012, two }); }
  { const q = HULL.at(-2); skin(M.yellow, [[7.6, 1.632, 2.122, 0.246, 2.8], [7.68, 1.637, 2.122, 0.243, 2.8]], { ends: false }); void q; }
}
// ---- the rotor: four blades with swept tips, a strap-pack hub, scissors and dampers. Origin on the hub.
function blade(len, from, chord, { tip = 0.62, droop = 0, thick = 0.12, m = M.blade, mark = true } = {}) {      // along +X, leading edge -Z (it turns anticlockwise from above)
  const sec = [[0.25, 0.05], [0.1, 0.5], [-0.25, 0.42], [-0.75, 0.0], [-0.25, -0.35], [0.1, -0.42]], at = (x, k, sw) => [...sec, sec[0]].map(([c, t]) => [x, t * thick * chord - droop * pow((x - from) / (len - from), 2), -c * chord * k + sw]);
  const cut = len - tip, rows = [at(from, 0.7, 0), at(from + 0.35, 1, 0), ...seq(5, (i) => at(from + 0.35 + ((cut - from - 0.35) * (i + 1)) / 5, 1, 0)), at(len, 0.62, 0.2)];
  sheet(m, rows, { from: [(from + len) / 2, 0, 0], flat: false }); sheet(m, [rows.at(-1), rows.at(-1).map(() => [len, -droop, 0.2])], { from: [from, 0, 0] });
  if (mark) { const y = -droop * pow((cut - from) / (len - from), 2) + 0.004; const a = at(cut - 0.16, 1.01, 0), b = at(cut, 1.01, 0); sheet(M.yellow, [a, b].map((r) => r.map(([x, q, z]) => [x, q + (q > y - 0.02 ? 0.003 : -0.003), z])), { from: [cut, y - 0.02, 0] }); }
}
const quarter = (draw, n, axis) => { for (let i = 0; i < n; i++) S.turned ? 0 : draw(i); };
function rotorParts(root) {
  for (let i = 0; i < 4; i++) { const g = node("Blade" + i); blade(7.315, 0.75, 0.533, { droop: 0.16 }); box(M.frame, 0.5, 0, 0, 0.56, 0.11, 0.2, { b: 0.03 }); box(M.steel, 0.8, 0.0, -0.02, 0.3, 0.14, 0.3, { b: 0.02 }); for (const s of [-1, 1]) rod(M.steel, [0.3, 0.02, s * 0.17], [0.82, 0.02, s * 0.2], 0.028, { n: 10 }); rod(M.steel, [0.34, -0.3, -0.2], [0.42, -0.04, -0.22], 0.018); flush(g); g.rotation.y = i * PI / 2 + PI / 4; root.add(g); }
  disc(M.frame, 0, 0, 0, 0.3, 0.16, { axis: "y", n: 32 }); disc(M.steel, 0, 0.12, 0, 0.2, 0.1, { axis: "y", n: 24 }); lathe(M.dark, [[0, 0.32], [0.1, 0.3], [0.17, 0.2], [0.18, 0.12]], { axis: "y", n: 26, face: "out" }); disc(M.steel, 0, -0.26, 0, 0.36, 0.05, { axis: "y", n: 32 }); disc(M.steel, 0, -0.14, 0, 0.12, 0.22, { axis: "y", n: 20 }); flush(root);
}
function tailRotor(root) {      // two pairs, 55 degrees apart, turning about X
  for (const a of [0, PI, (55 * PI) / 180, (235 * PI) / 180]) { const g = node("TailBlade"); blade(1.4, 0.16, 0.25, { tip: 0.05, thick: 0.13, mark: true }); flush(g); g.rotation.set(0, 0, PI / 2); const h = node("Arm"); h.add(g); h.rotation.x = a; h.position.x = a > 0.5 && a !== PI ? -0.09 : 0; root.add(h); }
  disc(M.steel, -0.05, 0, 0, 0.09, 0.26, { axis: "x", n: 20 }); box(M.frame, 0, 0, 0, 0.07, 0.42, 0.1, { b: 0.02 }); box(M.frame, -0.09, 0, 0, 0.07, 0.42, 0.1, { b: 0.02, rx: (55 * PI) / 180 }); flush(root);
}
function turret() { disc(M.frame, 0, 0.0, 0, 0.29, 0.12, { axis: "y", n: 30 }); disc(M.dark, 0, -0.08, 0, 0.24, 0.08, { axis: "y", n: 30 }); for (const s of [-1, 1]) extrude(M.frame, fillet([[-0.2, -0.05], [0.16, -0.05], [0.1, -0.34], [-0.08, -0.34]], 0.04, 2), 0.05, { plane: "zy", at: s * 0.17 - 0.025, bevel: 0.01 }); }
function gun() {      // the M230: a boxy receiver, a drive motor, one long thin barrel. Origin on the trunnion
  box(M.frame, 0, 0, 0.06, 0.2, 0.2, 0.66, { b: 0.03 }); box(M.steel, 0.02, 0.1, 0.1, 0.14, 0.05, 0.42, { b: 0.01 }); disc(M.steel, -0.12, 0.0, 0.2, 0.055, 0.32, { n: 18 }); disc(M.steel, 0, 0, 0, 0.05, 0.36, { axis: "x", n: 18 });
  disc(M.frame, 0, 0, -0.4, 0.075, 0.3, { n: 20 }); rod(M.steel, [0, 0, -0.4], [0, 0, -1.62], 0.034, { n: 16, r2: 0.028 }); disc(M.frame, 0, 0, -1.68, 0.044, 0.2, { n: 18 }); disc(M.black, 0, 0, -1.785, 0.02, 0.012, { n: 12 }); for (const z of [-1.63, -1.7]) for (const s of [-1, 1]) box(M.black, s * 0.036, 0, z, 0.024, 0.028, 0.035);
  for (const s of [-1, 1]) rod(M.frame, [s * 0.06, -0.05, -0.2], [s * 0.022, -0.02, -0.95], 0.012); ring(M.frame, 0, 0, -0.95, 0.036, 0.012, { n: 18, k: 6 });
  tube(M.steel, [[0.12, 0.08, 0.2], [0.2, 0.16, 0.24], [0.16, 0.28, 0.26], [0.08, 0.36, 0.24]], 0.045, { n: 6 });      // the feed chute
}
void quarter; void LONG; void circle;

const root = node("apache"), add = (name, draw, parent = root, at = [0, 0, 0]) => { const n = node(name); if (draw.length) draw(n); else { draw(); flush(n); } n.position.set(...at); parent.add(n); return n; };
add("Body", body); add("Rotor", rotorParts, root, [0, 3.6, 0]); add("TailRotor", tailRotor, root, [-0.46, 3.55, 8.95]); const t = add("Turret", turret, root, [0, 0.88, -3.55]); add("Gun", gun, t, [0, -0.24, 0]);
if (!process.env.DRAFT) bakeTree(root, { reach: 0.3, strength: 0.72 });
const out = process.env.OUT || fileURLToPath(new URL("../../../client/games/rig-hero/models/apache.glb", import.meta.url));
fs.writeFileSync(out, pack(Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))));
let tris = 0; root.traverse((o) => { if (o.isMesh) tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; }); console.log("apache", fs.statSync(out).size + " bytes", Math.round(tris) + " triangles");
