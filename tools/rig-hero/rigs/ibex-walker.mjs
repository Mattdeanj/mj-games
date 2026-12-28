// The Ibex, a two-legged walker (the owner, 2026-12-28: "let's build a walker that will crush crawling"). node tools/rig-hero/rigs/ibex-walker.mjs
// This game's own machine, named after the goat that lives on cliffs: a low, wide mountain-rescue cab in burnt orange with a wrap-round
// windscreen and two swept-back horns over its roof, on heavy legs with the knees in front and split hooves. It is meant to look like nothing from a film.
// Metres, Y up, nose toward -Z, ground Y = 0. The file holds the parts, js/walker-model.js moves them:
//   Body (the hips) · Cab (origin on its ring) > GunL, GunR (origins on their trunnions) · Thigh, Shin, Hoof (a right leg's: origins at hip, knee and ankle, hanging straight down)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { studio, T, bakeTree, pack, seq, fillet } from "../detail.mjs";
const { PI, sin, cos } = Math;
const S = studio("ibex-walker", {
  mats: (mat, led) => ({
    paint: mat("Paint", 0xc4561f, 0.2, 0.46, { clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    cream: mat("Cream", 0xe8dcc0, 0.05, 0.55),
    frame: mat("Frame", 0x34373b, 0.55, 0.5),
    ram: mat("Rim", 0xd4d7da, 0.95, 0.16),
    horn: mat("Horn", 0x4b4238, 0.35, 0.55),
    pad: mat("Rubber", 0x242322, 0, 0.88),
    visor: mat("Glass", 0x1b2a30, 0.5, 0.06, { clearcoat: 1, clearcoatRoughness: 0.03 }),
    green: led("BeamG", 0x14ff30, 1.6, 0x0c7a1c),
    red: led("BeamR", 0xff0a06, 1.6, 0x8a0806),
  }),
});
const { rig, M, box, disc, ring, rod, tube, sheet, extrude, lathe, flush, node } = S, K = rig.tracks;
const B = { b: 0.014, seg: 1 }, B2 = { ...B, two: true };
const bolts = (list, rad = 0.018, axis = "x", two = false) => { for (const [x, y, z] of list) disc(M.steel, x, y, z, rad, 0.02, { axis, n: 6, two }); };
const hose = (pts, r = 0.022, two = false) => tube(M.pad, pts, r, { n: 7, two });

// ================================================================ the hips: what the legs hang from and the cab turns on
const RING = 2.62;
function hips() {
  const h = K.hip;
  extrude(M.frame, fillet([[-0.62, h - 0.12], [-0.4, h - 0.32], [0.42, h - 0.32], [0.62, h - 0.1], [0.55, h + 0.16], [-0.55, h + 0.16]], 0.05, 2), 1.0, { plane: "zy", at: -0.5, bevel: 0.03 });
  disc(M.frame, 0, RING - 0.1, 0, 0.62, 0.12, { axis: "y", n: 44 }); disc(M.steel, 0, RING - 0.02, 0, 0.55, 0.06, { axis: "y", n: 44 }); for (let i = 0; i < 18; i++) { const a = (i * PI) / 9; disc(M.steel, 0.585 * sin(a), RING - 0.035, 0.585 * cos(a), 0.017, 0.02, { axis: "y", n: 6 }); }
  // the hip motors
  for (const s of [-1, 1]) { disc(M.frame, s * 0.58, h, 0, 0.31, 0.2, { axis: "x", n: 36 }); ring(M.steel, s * 0.675, h, 0, 0.27, 0.02, { axis: "x", n: 36 }); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5; disc(M.steel, s * 0.685, h + 0.22 * cos(a), 0.22 * sin(a), 0.016, 0.02, { axis: "x", n: 6 }); } }
  // a skid plate under it, a winch in front, the oil tanks and their hoses behind
  extrude(M.paint, [[-0.52, h - 0.3], [-0.36, h - 0.37], [0.38, h - 0.37], [0.54, h - 0.28], [0.36, h - 0.32], [-0.34, h - 0.32]], 0.86, { plane: "zy", at: -0.43, bevel: 0.008, bs: 1 });
  box(M.frame, 0, h - 0.02, -0.72, 0.72, 0.24, 0.2, { b: 0.02 }); disc(M.trim, 0, h, -0.78, 0.1, 0.46, { axis: "x", n: 22 }); for (let i = 0; i < 9; i++) ring(M.steel, -0.2 + i * 0.05, h, -0.78, 0.095, 0.016, { axis: "x", n: 20, k: 5 }); for (const s of [-1, 1]) disc(M.steel, s * 0.27, h, -0.78, 0.135, 0.06, { axis: "x", n: 24 });
  box(M.trim, 0, h, -0.905, 0.44, 0.11, 0.04, B); box(M.ruby, 0.02, h - 0.13, -0.93, 0.05, 0.09, 0.05, B); ring(M.steel, 0.02, h - 0.2, -0.93, 0.045, 0.014, { n: 16 });
  for (const s of [-1, 1]) { rod(M.cream, [s * 0.24, h + 0.02, 0.5], [s * 0.24, h + 0.02, 0.86], 0.115, { n: 22 }); disc(M.steel, s * 0.24, h + 0.02, 0.88, 0.09, 0.05, { n: 18 }); ring(M.trim, s * 0.24, h + 0.02, 0.74, 0.118, 0.01, { n: 22, k: 5 }); }
  hose([[0.24, h - 0.02, 0.86], [0.42, h - 0.16, 0.86], [0.56, h - 0.14, 0.5], [0.58, h - 0.05, 0.24]], 0.024, true); hose([[0.14, h - 0.06, 0.88], [0.36, h - 0.26, 0.8], [0.52, h - 0.24, 0.4], [0.56, h - 0.16, 0.2]], 0.02, true); hose([[0.3, h + 0.12, 0.66], [0.36, h + 0.24, 0.5], [0.34, RING, 0.34]], 0.022, true);
  for (const s of [-1, 1]) { box(M.frame, s * 0.46, h + 0.02, 0.6, 0.1, 0.2, 0.05, B); box(M.tail, s * 0.46, h + 0.02, 0.632, 0.07, 0.13, 0.012); }
}

// ================================================================ the cab
// Cross-sections from the nose back: [z, half widths: floor, waist, roof; heights: floor, waist low, waist high, roof].
const ST = [[-1.3, 0.62, 0.72, 0.6, 0.3, 0.38, 0.5, 0.58], [-1.16, 0.74, 0.88, 0.76, 0.14, 0.3, 0.56, 0.68], [-0.72, 0.8, 1.0, 0.72, 0.08, 0.3, 0.72, 1.22], [-0.3, 0.8, 1.02, 0.76, 0.06, 0.3, 0.78, 1.34], [0.55, 0.8, 1.02, 0.76, 0.06, 0.3, 0.78, 1.34], [0.95, 0.78, 0.98, 0.68, 0.1, 0.32, 0.74, 1.12], [1.22, 0.66, 0.84, 0.56, 0.26, 0.4, 0.68, 0.92]];
const sec = ([z, a, b, c, y0, y1, y2, y3], o = 0) => [[0, y0 - o, z], [a, y0 - o, z], [b + o, y1, z], [b + o, y2, z], [c + o * 0.7, y3 + o * 0.7, z], [0, y3 + o, z]];
const between = (z) => { let i = 0; while (i < ST.length - 2 && z > ST[i + 1][0]) i++; const t = (z - ST[i][0]) / (ST[i + 1][0] - ST[i][0]); return ST[i].map((v, k) => v + (ST[i + 1][k] - v) * t); };
const MID = [0, 0.65, 0];
// a patch of the cab's own skin between two z's, from section point j to j + 1 (or part of it), standing o proud
const skin = (m, z0, z1, j, o, t0 = 0, t1 = 1, two = true) => { const zs = [z0, ...ST.map((s) => s[0]).filter((z) => z > z0 + 1e-3 && z < z1 - 1e-3), z1]; sheet(m, zs.map((z) => { const P = sec(between(z), o), a = P[j], b = P[j + 1]; return [t0, t1].map((t) => a.map((v, k) => v + (b[k] - v) * t)); }), { two, from: MID, flat: true }); };
function cab() {
  sheet(M.paint, ST.map((s) => sec(s)), { two: true, from: MID, flat: true });
  for (const i of [0, ST.length - 1]) { const P = sec(ST[i]); sheet(M.paint, [P.slice(0, 3).map((p) => p), [P[5], P[4], P[3]]], { two: true, from: MID, flat: true }); }
  disc(M.frame, 0, 0.03, 0, 0.6, 0.1, { axis: "y", n: 40 });
  // the windscreen wraps round: one wide pane sloping back, one on each cheek, and a window in each door
  skin(M.black, -1.13, -0.735, 4, 0.006, 0.06, 0.985); skin(M.visor, -1.105, -0.76, 4, 0.014, 0.1, 0.95); skin(M.visor, -1.105, -0.76, 4, 0.0145, 0.1, 0.12);
  skin(M.black, -1.1, -0.76, 3, 0.006, 0.12, 0.93); skin(M.visor, -1.07, -0.8, 3, 0.013, 0.2, 0.86);
  skin(M.black, -0.66, 0.12, 3, 0.006, 0.12, 0.9); skin(M.visor, -0.62, 0.08, 3, 0.013, 0.2, 0.82);
  box(M.paint, 0, 0.93, -0.955, 0.05, 0.03, 0.62, { rx: -0.905 });
  for (const s of [-1, 1]) rod(M.trim, [s * 0.36, 0.72, -1.14], [s * 0.1, 0.95, -0.965], 0.01, { n: 6 });
  // the cream band along its waist, the door, its handle and step
  skin(M.cream, -1.16, 0.95, 2, 0.006, 0.02, 0.26); skin(M.frame, 0.25, 0.9, 2, 0.02, 0.36, 0.96);
  for (let i = 0; i < 6; i++) box(M.black, 1.042, 0.52 + i * 0.042, 0.57, 0.012, 0.018, 0.52, { two: true });
  for (const z of [-0.68, 0.16]) box(M.black, 1.021, 0.52, z, 0.006, 0.42, 0.012, { two: true }); box(M.trim, 1.035, 0.62, 0.06, 0.03, 0.03, 0.12, B2); box(M.frame, 0.94, 0.16, -0.26, 0.12, 0.03, 0.44, B2); rod(M.frame, [1.05, 0.36, -0.7], [1.05, 0.66, -0.7], 0.012, { n: 6, two: true });
  // brow: a visor over the glass, with a row of lamps
  box(M.paint, 0, 1.285, -0.66, 1.44, 0.05, 0.24, { b: 0.02, rx: 0.2 });
  for (let i = 0; i < 6; i++) { const x = -0.55 + i * 0.22; disc(M.trim, x, 1.4, -0.66, 0.088, 0.1, { n: 22 }); disc(M.day, x, 1.4, -0.715, 0.072, 0.012, { n: 22 }); } rod(M.frame, [-0.68, 1.4, -0.6], [0.68, 1.4, -0.6], 0.022, { n: 8 });
  // the chin: two more lamps in a steel bumper, tow hooks
  box(M.frame, 0, 0.3, -1.3, 1.3, 0.17, 0.12, { b: 0.03 }); for (const s of [-1, 1]) { disc(M.trim, s * 0.46, 0.45, -1.31, 0.095, 0.08, { n: 24 }); disc(M.day, s * 0.46, 0.45, -1.355, 0.078, 0.012, { n: 24 }); ring(M.ruby, s * 0.24, 0.27, -1.375, 0.04, 0.014, { axis: "x", n: 16 }); box(M.amber, s * 0.6, 0.45, -1.3, 0.06, 0.07, 0.04, B); } box(M.black, 0, 0.45, -1.302, 0.6, 0.12, 0.012); for (let i = 0; i < 5; i++) box(M.frame, 0, 0.405 + i * 0.023, -1.31, 0.58, 0.006, 0.012);
  // the horns: ridged, thick at the brow, swept up and back over the roof, tips turned out. They are its roll bars
  const H = (t) => [0.5 + 0.2 * t + 0.16 * t * t, 1.3 + 0.44 * sin(t * PI * 0.62) - 0.16 * t * t * t, -0.44 + 1.78 * t]; const horn = seq(27, (i) => H(i / 26));
  for (let i = 0; i < 26; i++) { const r = 0.088 * (1 - (i / 26) * 0.78), r2 = 0.088 * (1 - ((i + 1) / 26) * 0.78); rod(M.horn, horn[i], horn[i + 1], r, { n: 14, r2, two: true }); if (i > 0 && i < 22) S.both(M.horn, new T.TorusGeometry(r * 0.99, 0.011, 5, 16).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...horn[i + 1]).sub(new T.Vector3(...horn[i - 1])).normalize())), ...horn[i]); }
  disc(M.steel, 0.5, 1.32, -0.44, 0.12, 0.07, { axis: "y", n: 20, two: true }); for (const t of [0.42, 0.72]) { const p = H(t); rod(M.frame, [p[0] - 0.04, 1.28 - (t > 0.6 ? 0.1 : 0), p[2]], p, 0.02, { n: 8, two: true }); }
  // on the roof: hatch, a rolled rope, two cans, an aerial
  disc(M.frame, 0, 1.355, 0.02, 0.29, 0.05, { axis: "y", n: 32 }); disc(M.paint, 0, 1.385, 0.02, 0.255, 0.035, { axis: "y", n: 32, r2: 0.24 }); rod(M.trim, [-0.08, 1.43, 0.02], [0.08, 1.43, 0.02], 0.012, { n: 6 });
  for (let i = 0; i < 3; i++) ring(M.cream, 0, 1.36 + i * 0.045, 0.46, 0.15 - i * 0.008, 0.026, { axis: "y", n: 26 }); rod(M.trim, [-0.62, 1.2, 0.75], [-0.66, 2.35, 0.95], 0.009, { n: 5, r2: 0.004 });
  // the engine at the back: grille, two stacks, a spare hoof pad
  box(M.frame, 0, 0.62, 1.235, 1.06, 0.4, 0.08, { b: 0.02 }); for (let i = 0; i < 8; i++) box(M.black, 0, 0.47 + i * 0.043, 1.279, 0.94, 0.02, 0.01); for (let i = 0; i < 8; i++) box(M.frame, 0, 0.49 + i * 0.043, 1.288, 0.96, 0.012, 0.03, { rx: 0.5 });
  for (const s of [-1, 1]) { tube(M.steel, [[s * 0.4, 0.95, 1.0], [s * 0.42, 1.2, 1.12], [s * 0.42, 1.46, 1.2]], 0.07, { n: 16, seg: 14 }); ring(M.trim, s * 0.42, 1.46, 1.2, 0.07, 0.014, { axis: "y", n: 18 }); disc(M.black, s * 0.42, 1.462, 1.2, 0.058, 0.012, { axis: "y", n: 16 }); for (let i = 0; i < 4; i++) box(M.black, s * 0.42, 1.12 + i * 0.06, 1.2 + i * 0.012, 0.05, 0.022, 0.1); box(M.tail, s * 0.66, 0.6, 1.215, 0.12, 0.2, 0.05, B); box(M.can ?? M.cream, s * 0.2, 1.17, 0.96, 0.17, 0.34, 0.24, { b: 0.03 }); }
  // the shoulders the weapons turn on
  for (const s of [-1, 1]) { disc(M.frame, s * 1.05, 0.62, -0.12 + 0.0, 0.2, 0.14, { axis: "x", n: 28 }); ring(M.steel, s * 1.115, 0.62, -0.12, 0.165, 0.014, { axis: "x", n: 28 }); }
}
// the light one: two slim green lasers in one housing, cooling fins along the barrels (origin: the trunnion; out to -X)
function gunL() {
  extrude(M.frame, fillet([[-0.42, -0.13], [-0.36, 0.13], [0.3, 0.15], [0.4, 0.04], [0.34, -0.13]], 0.03, 2), 0.24, { plane: "zy", at: -0.24, bevel: 0.02 }); box(M.paint, -0.245, 0.0, -0.02, 0.02, 0.17, 0.5, B); box(M.cream, -0.257, 0.0, -0.02, 0.006, 0.04, 0.46);
  for (const y of [0.065, -0.065]) { rod(M.steel, [-0.12, y, -0.38], [-0.12, y, -1.16], 0.034, { n: 16 }); for (let i = 0; i < 9; i++) disc(M.trim, -0.12, y, -0.48 - i * 0.052, 0.052, 0.014, { n: 18 }); disc(M.frame, -0.12, y, -1.14, 0.05, 0.12, { n: 18 }); ring(M.green, -0.12, y, -1.2, 0.034, 0.01, { n: 18, k: 6 }); disc(M.green, -0.12, y, -1.196, 0.026, 0.012, { n: 14 }); }
  box(M.frame, -0.12, 0, -0.96, 0.1, 0.2, 0.05, B); box(M.green, -0.12, 0.146, 0.06, 0.05, 0.012, 0.3); hose([[-0.12, -0.06, 0.38], [-0.12, -0.12, 0.58], [0.0, -0.22, 0.62], [0.12, -0.24, 0.5]], 0.022);
}
// the heavy one: a single fat red laser, its coils glowing between steel rings (origin: the trunnion; out to +X)
function gunR() {
  extrude(M.frame, fillet([[-0.5, -0.19], [-0.44, 0.19], [0.42, 0.21], [0.56, 0.06], [0.48, -0.19]], 0.04, 2), 0.32, { plane: "zy", at: 0, bevel: 0.025 }); box(M.paint, 0.325, 0.0, -0.02, 0.02, 0.24, 0.66, B); box(M.cream, 0.337, 0.0, -0.02, 0.006, 0.05, 0.6);
  const x = 0.16; lathe(M.steel, [[0.0, -0.4], [0.15, -0.44], [0.15, -0.62], [0.09, -0.66], [0.09, -1.34], [0.13, -1.38], [0.155, -1.46], [0.155, -1.68], [0.12, -1.72], [0.085, -1.72], [0.08, -1.6], [0, -1.58]], { n: 30, axis: "z", x, face: "out" });
  for (let i = 0; i < 5; i++) { const z = -0.72 - i * 0.135; disc(M.frame, x, 0, z, 0.15, 0.05, { n: 28 }); ring(M.red, x, 0, z - 0.067, 0.104, 0.024, { n: 28, k: 8 }); }
  ring(M.red, x, 0, -1.722, 0.1, 0.012, { n: 28 }); disc(M.red, x, 0, -1.61, 0.078, 0.012, { n: 24 }); for (const a of [0.5, 2.6, 4.7]) rod(M.trim, [x + 0.165 * cos(a), 0.165 * sin(a), -0.5], [x + 0.165 * cos(a), 0.165 * sin(a), -1.5], 0.016, { n: 7 });
  box(M.red, x, 0.206, 0.02, 0.06, 0.012, 0.4); hose([[0.1, -0.1, 0.52], [0.1, -0.16, 0.74], [-0.06, -0.24, 0.74], [-0.16, -0.24, 0.56]], 0.034);
}

// ================================================================ a right leg, each piece hanging from its own joint; the knee bends forward, so the front of a piece is -Z
function thigh() {
  const L = K.thigh; disc(M.paint, 0.0, 0, 0, 0.33, 0.27, { axis: "x", n: 40 }); disc(M.cream, 0.14, 0, 0, 0.24, 0.03, { axis: "x", n: 36 }); disc(M.frame, 0.16, 0, 0, 0.13, 0.04, { axis: "x", n: 28 }); bolts(seq(8, (i) => [0.16, 0.185 * cos((i * PI) / 4), 0.185 * sin((i * PI) / 4)]));
  extrude(M.paint, fillet([[-0.3, 0.02], [0.3, 0.02], [0.27, -0.55], [0.15, -L + 0.12], [-0.17, -L + 0.12], [-0.31, -0.5]], 0.06, 3), 0.24, { plane: "zy", at: -0.12, bevel: 0.03 });
  extrude(M.frame, fillet([[-0.17, -0.42], [0.15, -0.42], [0.08, -0.98], [-0.1, -0.98]], 0.04, 2), 0.05, { plane: "zy", at: 0.105, bevel: 0.01 }); for (let i = 0; i < 4; i++) box(M.black, 0.157, -0.52 - i * 0.11, -0.005, 0.01, 0.05, 0.2 - i * 0.02);
  box(M.cream, 0.121, -0.31, -0.01, 0.012, 0.06, 0.5); disc(M.frame, 0, -L, 0, 0.2, 0.34, { axis: "x", n: 32 });
  // the ram behind that straightens the knee
  rod(M.frame, [0, -0.2, 0.32], [0, -0.82, 0.27], 0.075, { n: 20 }); rod(M.ram, [0, -0.8, 0.27], [0, -1.2, 0.235], 0.042, { n: 16 }); disc(M.steel, 0, -0.2, 0.32, 0.075, 0.2, { axis: "x", n: 16 }); hose([[0.06, -0.3, 0.38], [0.14, -0.1, 0.34], [0.05, 0.12, 0.3]], 0.018); hose([[-0.05, -0.75, 0.34], [-0.12, -0.5, 0.42], [-0.08, -0.1, 0.36]], 0.018);
}
function shin() {
  const L = K.shin; disc(M.steel, 0.0, 0, 0, 0.13, 0.42, { axis: "x", n: 26 }); disc(M.cream, 0.19, 0, 0, 0.15, 0.03, { axis: "x", n: 28 }); disc(M.cream, -0.19, 0, 0, 0.15, 0.03, { axis: "x", n: 28 });
  // knee guard: a thick rubber-faced cap, for leaning on rock
  extrude(M.paint, fillet([[-0.27, 0.12], [-0.17, 0.2], [-0.12, 0.05], [-0.14, -0.28], [-0.26, -0.24]], 0.04, 2), 0.36, { plane: "zy", at: -0.18, bevel: 0.03 }); box(M.pad, 0, -0.04, -0.285, 0.28, 0.26, 0.05, { b: 0.02 });
  for (const s of [-1, 1]) extrude(M.frame, fillet([[-0.15, 0.1], [0.14, 0.1], [0.17, -0.3], [0.08, -L + 0.02], [-0.08, -L + 0.02], [-0.15, -0.35]], 0.05, 2), 0.07, { plane: "zy", at: s > 0 ? 0.075 : -0.145, bevel: 0.015 });
  extrude(M.paint, fillet([[-0.21, -0.32], [-0.13, -0.3], [-0.06, -L + 0.2], [-0.13, -L + 0.17]], 0.02, 2), 0.3, { plane: "zy", at: -0.15, bevel: 0.02 }); box(M.cream, 0, -0.62, -0.193, 0.26, 0.06, 0.012, { rx: 0.09 }); box(M.black, 0, -0.75, -0.18, 0.18, 0.012, 0.012); box(M.black, 0, -0.8, -0.175, 0.18, 0.012, 0.012);
  // two springs of a shock absorber down the back, and the ankle's own ram
  rod(M.ram, [0, -0.18, 0.18], [0, -1.02, 0.11], 0.032, { n: 14 }); for (let i = 0; i < 11; i++) ring(M.paint, 0, -0.34 - i * 0.048, 0.166 - i * 0.004, 0.062, 0.013, { axis: "y", n: 18, k: 6 }); rod(M.frame, [0, -0.84, 0.125], [0, -1.05, 0.108], 0.06, { n: 16 });
  disc(M.frame, 0, -L, 0, 0.13, 0.33, { axis: "x", n: 26 }); disc(M.steel, 0, -L, 0, 0.07, 0.38, { axis: "x", n: 20 }); hose([[0.1, -0.05, 0.14], [0.13, -0.4, 0.24], [0.1, -0.9, 0.16], [0.06, -L + 0.08, 0.1]], 0.016);
}
function hoof() {
  const s = -K.ankle; // the sole
  extrude(M.frame, fillet([[-0.16, 0.08], [0.15, 0.08], [0.26, s + 0.1], [-0.26, s + 0.12]], 0.04, 2), 0.2, { plane: "zy", at: -0.1, bevel: 0.02 });
  // two toes, split like a goat's, each a wedge with a rubber sole and a steel claw; two dewclaws behind
  for (const q of [-1, 1]) {
    const rows = [[-0.6, 0.07, 0.1], [-0.42, 0.115, 0.19], [-0.1, 0.135, 0.25], [0.22, 0.12, 0.2], [0.3, 0.09, 0.12]].map(([z, w, h]) => { const c = q * (0.165 + (z < -0.3 ? 0.018 : 0)); return [[c - w, s + 0.05, z], [c - w * 0.92, s + 0.05 + h * 0.6, z], [c - w * 0.5, s + 0.05 + h, z], [c + w * 0.5, s + 0.05 + h, z], [c + w * 0.92, s + 0.05 + h * 0.6, z], [c + w, s + 0.05, z]]; });
    sheet(M.paint, rows, { from: [q * 0.165, s + 0.06, -0.15], flat: true }); for (const r of [rows[0], rows.at(-1)]) sheet(M.paint, [r.slice(0, 3), r.slice(3).reverse()], { from: [q * 0.165, s + 0.06, -0.15], flat: true });
    extrude(M.pad, fillet([[q * 0.165 - 0.075, -0.6], [q * 0.165 + 0.075, -0.6], [q * 0.165 + 0.14, -0.1], [q * 0.165 + 0.1, 0.31], [q * 0.165 - 0.1, 0.31], [q * 0.165 - 0.14, -0.1]], 0.03, 2), 0.055, { plane: "xz", at: s, bevel: 0.01, bs: 1 });
    for (let i = 0; i < 6; i++) box(M.pad, q * 0.165, s + 0.005, -0.48 + i * 0.135, 0.2, 0.02, 0.05);
    const c = q * 0.183; extrude(M.steel, [[-0.56, s + 0.13], [-0.7, s + 0.075], [-0.75, s - 0.03], [-0.64, s + 0.03], [-0.54, s + 0.04]], 0.07, { plane: "zy", at: c - 0.035, bevel: 0.01, bs: 1 }); extrude(M.steel, [[0.26, s + 0.14], [0.38, s + 0.09], [0.43, s - 0.02], [0.34, s + 0.03], [0.26, s + 0.04]], 0.05, { plane: "zy", at: c - 0.025, bevel: 0.008, bs: 1 });
    box(M.cream, q * 0.165, s + 0.262, -0.16, 0.1, 0.016, 0.26, { rx: -0.06 });
  }
  disc(M.steel, 0, 0, 0, 0.1, 0.24, { axis: "x", n: 22 }); for (const q of [-1, 1]) { rod(M.ram, [q * 0.07, 0.05, 0.13], [q * 0.1, s + 0.22, 0.22], 0.02, { n: 10 }); disc(M.paint, q * 0.135, 0, 0, 0.14, 0.05, { axis: "x", n: 26 }); }
}

const root = node(rig.id), add = (name, draw, parent = root, at = [0, 0, 0]) => { const n = node(name); draw(); flush(n); n.position.set(...at); parent.add(n); return n; };
add("Body", hips); const c = add("Cab", cab, root, [0, RING, 0]); add("GunL", gunL, c, [-1.12, 0.62, -0.12]); add("GunR", gunR, c, [1.12, 0.62, -0.12]); add("Thigh", thigh); add("Shin", shin); add("Hoof", hoof);
if (!process.env.DRAFT) bakeTree(root, { reach: 0.24, strength: 0.72 });
const out = fileURLToPath(new URL("../../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url));
fs.writeFileSync(out, pack(Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))));
let tris = 0; root.traverse((o) => { if (o.isMesh) tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; }); console.log(rig.id, fs.statSync(out).size + " bytes", Math.round(tris) + " triangles");
