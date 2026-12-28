// The M1A2 Abrams (the owner, 2026-12-28: "an American Army tank"). node tools/rig-hero/rigs/m1-abrams.mjs
// Metres, Y up, nose toward -Z, ground Y = 0, as every rig here. Overall sizes are the published ones (docs/rig-hero.md, "The tank");
// the shapes between them are drawn by eye. Unlike a wheeled rig the file holds parts the game moves by itself (js/tank-model.js):
//   Body · Turret (origin on its ring) > Gun (origin on its trunnion) > Barrel (slides back) · Roller, Idler, Sprocket, Link (one of each)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { studio, T, bakeTree, pack, seq, mix, smooth, fillet } from "../detail.mjs";
const { PI, sin, cos, abs, max, min } = Math;
const matte = (mat, name, color, rough, metal = 0.05, extra = {}) => mat(name, color, metal, rough, extra);
const S = studio("m1-abrams", {
  mats: (mat) => ({
    paint: matte(mat, "Paint", 0xb39a6d, 0.8, 0.04),
    flat: matte(mat, "Deck", 0xa8905f, 0.93, 0.02),
    link: matte(mat, "Link", 0x5d5650, 0.62, 0.55),
    pad: matte(mat, "Rubber", 0x262524, 0.9, 0),
    rim: matte(mat, "Rim", 0xa89067, 0.74, 0.08),
    cloth: matte(mat, "Canvas", 0x6e6a4c, 0.97, 0),
    can: matte(mat, "Can", 0x59603f, 0.7, 0.1),
    star: matte(mat, "Star", 0xe9e4d4, 0.85, 0),
    optic: mat("Glass", 0x3a2f4e, 0.55, 0.08, { clearcoat: 1, clearcoatRoughness: 0.04 }),
  }),
});
const { rig, v, M, A, D, r, put, box, disc, ring, rod, tube, sheet, extrude, lathe, ball, flush, node } = S;
const F = A - rig.fo, Z = D + rig.ro, K = rig.tracks, half = rig.track / 2, W = rig.w / 2;
const at = (d) => F + d; // d metres behind the nose
const B = { b: 0.012, seg: 1 }, B2 = { ...B, two: true };

// A solid drawn in layers from the ground up. Each layer is the right half of its outline seen from above, front to back, and how high it is.
function layers(m, L, { cap = m } = {}) {
  const mid = [0, (L[0].y(0) + L.at(-1).y(0)) / 2, (L[0].pts[0][1] + L[0].pts.at(-1)[1]) / 2], P = (l, i) => [l.pts[i][0], l.y(l.pts[i][1]), l.pts[i][1]];
  const N = L[0].pts.length;
  sheet(m, L.map((l) => seq(N, (i) => P(l, i))), { two: true, from: mid, flat: true });
  for (const i of [0, N - 1]) sheet(m, L.map((l) => { const p = P(l, i); return [[-p[0], p[1], p[2]], p]; }), { from: mid, flat: true });
  for (const l of [L[0], L.at(-1)]) sheet(l === L[0] ? m : cap, seq(N, (i) => { const p = P(l, i); return [[-p[0], p[1], p[2]], p]; }), { from: mid, flat: true });
}
const bolts = (m, list, rad = 0.014, axis = "y", two = true) => { for (const [x, y, z] of list) disc(m, x, y, z, rad, 0.014, { axis, n: 6, two }); };

// ================================================================ the hull
function hull() {
  const deck = rig.hood, floor = rig.clr;
  // the tub between the tracks
  extrude(M.paint, [[at(1.12), floor], [Z - 0.42, floor], [Z - 0.04, 0.84], [Z - 0.04, 1.3], [at(0.1), 1.08], [at(0.02), 0.97]], 2.12, { plane: "zy", at: -1.06, bevel: 0.015 });
  // the upper hull: the long flat glacis, the deck, and the sponsons over the tracks
  extrude(M.paint, [[at(0.02), 1.0], [at(0.05), 1.07], [at(1.95), 1.36], [at(2.35), deck], [at(5.5), deck], [at(5.62), deck + 0.07], [Z - 0.12, deck + 0.07], [Z, deck - 0.02], [Z, 1.2], [at(0.5), 1.17], [at(0.3), 1.0]], 2 * 1.05, { plane: "zy", at: -1.05, bevel: 0.012 });
  for (const s of [-1, 1]) extrude(M.paint, [[at(0.28), 1.19], [at(0.3), 1.235], [at(1.95), 1.345], [at(2.35), deck - 0.012], [Z - 0.05, deck - 0.012], [Z - 0.05, 1.2]], 0.74, { plane: "zy", at: s > 0 ? 1.04 : -1.78, bevel: 0.01 });
  // front mud guards, turned down over the tracks
  for (const s of [-1, 1]) { box(M.pad, s * half, 1.04, at(0.26), 0.7, 0.28, 0.018, { rx: -0.12 }); box(M.paint, s * half, 1.2, at(0.29), 0.72, 0.05, 0.05, B); }
  // tow eyes, lamps and their guards, the splash plate
  for (const s of [-1, 1]) {
    box(M.paint, s * 0.72, 0.9, at(0.06), 0.07, 0.2, 0.2, B); ring(M.steel, s * 0.72, 0.86, at(-0.06), 0.075, 0.022, { axis: "x", n: 18 });
    const x = s * 0.86, z = at(0.62), y = 1.16;
    box(M.paint, x, y + 0.075, z + 0.03, 0.3, 0.15, 0.15, B); disc(M.trim, x + s * 0.06, y + 0.085, z - 0.055, 0.062, 0.03, { n: 20 }); disc(M.day, x + s * 0.06, y + 0.085, z - 0.072, 0.05, 0.008, { n: 20 }); disc(M.trim, x - s * 0.075, y + 0.085, z - 0.05, 0.036, 0.02, { n: 14 });
    for (const dx of [-0.18, 0.18]) tube(M.paint, [[x + dx, y - 0.01, z - 0.14], [x + dx, y + 0.2, z - 0.12], [x + dx, y + 0.21, z + 0.08], [x + dx, y + 0.02, z + 0.17]], 0.011, { n: 6 }); rod(M.paint, [x - 0.18, y + 0.205, z - 0.1], [x + 0.18, y + 0.205, z - 0.1], 0.011, { n: 6 });
  }
  box(M.paint, 0, 1.36, at(1.62), 1.9, 0.09, 0.02, { rx: 0.5 });
  // the driver's hatch in the middle, with three periscopes
  const dz = at(2.05); disc(M.paint, 0, 1.415, dz + 0.28, 0.36, 0.075, { axis: "y", n: 32, r2: 0.34 }); disc(M.flat, 0, 1.456, dz + 0.28, 0.29, 0.02, { axis: "y", n: 32 });
  for (const [x, ry] of [[-0.24, 0.42], [0, 0], [0.24, -0.42]]) { const z = dz - 0.06 + abs(x) * 0.42; box(M.paint, x, 1.43, z, 0.2, 0.1, 0.11, { ...B, ry }); box(M.optic, x, 1.44, z - 0.058, 0.15, 0.05, 0.012, { ry }); }
  // deck: fuel and ammunition lids, bolts, the seam of the turret ring
  for (const s of [-1, 1]) { disc(M.paint, s * 1.38, 1.435, at(1.9), 0.15, 0.035, { axis: "y", n: 24 }); disc(M.paint, s * 1.4, deck + 0.005, at(5.9), 0.15, 0.04, { axis: "y", n: 24 }); }
  ring(M.black, 0, deck, at(4), 1.21, 0.035, { axis: "y", n: 60, k: 6 });
  bolts(M.steel, seq(6, (i) => [1.0, 1.09 + i * 0.045, at(0.25 + i * 0.29)]));
  // the engine deck: louvred lids over the turbine
  const y = deck + 0.075;
  for (const s of [-1, 1]) for (const [z0, z1] of [[5.72, 6.62], [6.68, 7.5]]) { box(M.flat, s * 0.52, y, at((z0 + z1) / 2), 0.98, 0.024, z1 - z0, B); for (let z = z0 + 0.09; z < z1 - 0.05; z += 0.085) box(M.black, s * 0.52, y + 0.012, at(z), 0.8, 0.014, 0.03, {}); for (let z = z0 + 0.09; z < z1 - 0.05; z += 0.085) box(M.flat, s * 0.52, y + 0.026, at(z + 0.03), 0.8, 0.02, 0.034, { rx: 0.5 }); }
  for (const s of [-1, 1]) { box(M.flat, s * 1.4, deck + 0.012, at(6.9), 0.66, 0.05, 1.3, B); for (let z = 6.35; z < 7.5; z += 0.1) box(M.black, s * 1.4, deck + 0.04, at(z), 0.52, 0.012, 0.035); }
  // the back: the wide exhaust grille the turbine blows out of, tail lamps, tow hooks, the infantry telephone
  box(M.black, 0, 1.12, Z - 0.02, 1.9, 0.5, 0.05);
  for (let i = 0; i < 9; i++) box(M.paint, 0, 0.9 + i * 0.056, Z + 0.018, 1.9, 0.012, 0.07, { rx: -0.45 });
  for (const x of [-0.95, -0.48, 0, 0.48, 0.95]) box(M.paint, x, 1.12, Z + 0.02, 0.045, 0.52, 0.085, B);
  for (const s of [-1, 1]) {
    box(M.paint, s * 1.4, 1.27, Z + 0.0, 0.62, 0.26, 0.08, B); box(M.trim, s * 1.33, 1.28, Z + 0.05, 0.24, 0.11, 0.04, B); box(M.tail, s * 1.33, 1.28, Z + 0.073, 0.19, 0.055, 0.008);
    box(M.paint, s * 0.8, 0.72, Z + 0.0, 0.08, 0.2, 0.24, B); ring(M.steel, s * 0.8, 0.72, Z + 0.12, 0.07, 0.022, { axis: "x", n: 18 });
    box(M.pad, s * half, 1.02, Z + 0.03, 0.68, 0.34, 0.016, { rx: 0.06 });
  }
  box(M.paint, 1.56, 1.3, Z + 0.09, 0.2, 0.26, 0.12, B);
  tube(M.steel, [[-1.0, 1.52, Z - 0.35], [-0.4, 1.545, Z - 0.13], [0.4, 1.545, Z - 0.13], [1.0, 1.52, Z - 0.35], [1.14, 1.5, Z - 1.1], [1.12, 1.47, Z - 2.0]], 0.018, { n: 7, seg: 60 });
  // the skirts: thick plates over the front of the track, thin ones behind, the last cut away over the sprocket
  const cut = [0.32, 1.22, 2.12, 3.02, 3.92, 4.82, 5.72, 6.62], low = 0.74, top = deck - 0.02;
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
    const thick = i < 3 ? 0.065 : 0.03, z0 = at(cut[i]) + 0.008, z1 = at(cut[i + 1]) - 0.008, x = W - thick;
    const shape = i === 0 ? [[z0, 0.98], [z0 + 0.2, low], [z1, low], [z1, top], [z0 + 0.25, top - 0.05], [z0, 1.22]] : [[z0, low], [z1, low], [z1, top], [z0, top]];
    extrude(M.paint, shape, thick, { plane: "zy", at: s > 0 ? x : -x - thick, bevel: 0.008, bs: 1 });
    for (const [zz, yy] of [[z0 + 0.12, top - 0.14], [z1 - 0.12, top - 0.14], [z0 + 0.14, low + 0.12], [z1 - 0.14, low + 0.12]]) if (!(i === 0 && zz < z0 + 0.2)) disc(M.steel, s * (W + 0.004), yy, zz, 0.02, 0.018, { axis: "x", n: 6 });
    box(M.paint, s * (W + 0.012), top - 0.055, (z0 + z1) / 2, 0.03, 0.05, 0.2, B);
  }
  for (const s of [-1, 1]) { extrude(M.paint, [[at(6.63), 1.02], [at(6.9), 1.17], [Z - 0.04, 1.17], [Z - 0.04, top], [at(6.63), top]], 0.03, { plane: "zy", at: s > 0 ? W - 0.03 : -W, bevel: 0.006, bs: 1 });
    rod(M.paint, [s * (W + 0.01), 1.3, at(0.75)], [s * (W + 0.01), 1.3, at(1.1)], 0.012, { n: 6 }); }
  // what shows behind the rollers: the swing arms, the final drives
  for (let i = 0; i < K.n; i++) { const z = A + ((D - A) * i) / (K.n - 1); disc(M.trim, 1.1, r + 0.16, z - 0.3, 0.1, 0.12, { axis: "x", n: 16, two: true }); }
  disc(M.paint, 1.12, K.rear[1], D + K.rear[0], 0.2, 0.2, { axis: "x", n: 24, two: true }); disc(M.paint, 1.12, K.front[1], A - K.front[0], 0.15, 0.2, { axis: "x", n: 20, two: true });
  for (const z of [-0.9, 0.35, 1.55]) disc(M.trim, half - 0.1, 0.98, z, 0.075, 0.16, { axis: "x", n: 14, two: true }); // return rollers under the skirts
}

// ================================================================ the turret, on its own origin: the middle of the ring
const TY = rig.hood + 0.045, TZ = at(4.0), GY = 1.892 - TY, GZ = -1.12, ROOF = 2.375 - TY, R1 = 2.31 - TY;
function turret() {
  const right = (inF, inS, inR) => fillet([[0.5 - inF * 0.1, -1.72 + inF], [1.0 - inF * 0.55, -1.38 + inF * 0.85], [1.7 - inS, -0.62 + inF * 0.5], [1.76 - inS, 0.35], [1.66 - inS * 0.8, 1.35], [1.58 - inS * 0.7, 2.55 - inR]], 0.05, 2, true);
  const roof = (d) => (z) => (z < -0.55 ? mix(ROOF - 0.13, ROOF, smooth(-1.6, -0.55, z)) : ROOF) - d, base = (z) => (z > 1.25 ? mix(0.03, 0.34, smooth(1.25, 1.6, z)) : 0.03);
  layers(M.paint, [
    { pts: right(0.16, 0.1, 0.06), y: base }, { pts: right(0.0, 0.0, 0.0), y: (z) => base(z) + 0.13 },
    { pts: right(0.44, 0.27, 0.1), y: roof(0.03) }, { pts: right(0.475, 0.3, 0.125), y: roof(0) },
  ], { cap: M.flat });
  disc(M.paint, 0, 0.0, 0, 1.17, 0.1, { axis: "y", n: 56 });
  // the slot the gun lies in
  box(M.black, 0, GY, -1.36, 0.86, 0.66, 0.5); for (const s of [-1, 1]) box(M.paint, s * 0.47, GY + 0.0, -1.5, 0.07, 0.68, 0.42, B);
  // the seams of the armour packs, lifting eyes
  for (const s of [-1, 1]) { ring(M.steel, s * 1.18, ROOF + 0.02, -0.72, 0.05, 0.016, { axis: "x", n: 14 }); ring(M.steel, s * 1.18, ROOF + 0.02, 2.2, 0.05, 0.016, { axis: "x", n: 14 }); box(M.black, s * 0.82, ROOF - 0.055, -0.93, 0.62, 0.006, 0.012, { ry: -s * 0.62 }); }
  // the ammunition's blow-off panels
  for (const s of [-1, 1]) { box(M.flat, s * 0.62, ROOF + 0.012, 1.78, 1.02, 0.03, 1.12, B); bolts(M.steel, seq(5, (i) => [s * 0.18 + s * i * 0.22, ROOF + 0.03, 1.28]), 0.014, "y", false); bolts(M.steel, seq(5, (i) => [s * 0.18 + s * i * 0.22, ROOF + 0.03, 2.28]), 0.014, "y", false); }
  // the gunner's sight in its armoured box, doors open
  box(M.paint, 0.52, ROOF + 0.13, -0.62, 0.5, 0.3, 0.62, { b: 0.03 }); box(M.black, 0.52, ROOF + 0.15, -0.93, 0.4, 0.19, 0.02); box(M.optic, 0.43, ROOF + 0.15, -0.942, 0.17, 0.15, 0.012); box(M.optic, 0.63, ROOF + 0.15, -0.942, 0.13, 0.12, 0.012); for (const s of [-1, 1]) box(M.paint, 0.52 + s * 0.3, ROOF + 0.15, -1.0, 0.02, 0.22, 0.2, { ry: s * 0.35 });
  // the commander's station: ring of vision blocks, hatch, the .50 on its mount
  const cx = 0.58, cz = 0.32; disc(M.paint, cx, ROOF + 0.09, cz, 0.46, 0.18, { axis: "y", n: 40, r2: 0.42 }); disc(M.paint, cx, ROOF + 0.21, cz + 0.02, 0.3, 0.07, { axis: "y", n: 32, r2: 0.27 });
  for (let i = 0; i < 8; i++) { const a = (i * PI) / 4 + PI / 8; box(M.optic, cx + sin(a) * 0.415, ROOF + 0.13, cz + cos(a) * 0.415, 0.19, 0.055, 0.045, { ry: a }); }
  const mg = (x, y, z, big) => {
    const L = big ? 1.14 : 0.6, k = big ? 1 : 0.72;
    box(M.trim, x, y, z, 0.085 * k, 0.12 * k, 0.5 * k, B); box(M.trim, x, y + 0.075 * k, z - 0.04, 0.08 * k, 0.03, 0.28 * k, B); rod(M.trim, [x, y + 0.01, z - 0.25 * k], [x, y + 0.01, z - 0.25 * k - L], big ? 0.017 : 0.012, { n: 10 }); rod(M.trim, [x, y + 0.01, z - 0.25 * k], [x, y + 0.01, z - 0.25 * k - (big ? 0.3 : 0.16)], big ? 0.034 : 0.024, { n: 12 });
    rod(M.trim, [x, y + 0.01, z - 0.25 * k - L], [x, y + 0.01, z - 0.33 * k - L], big ? 0.026 : 0.018, { n: 10 }); for (const s of [-1, 1]) rod(M.trim, [x + s * 0.05, y - 0.02, z + 0.25 * k], [x + s * 0.05, y - 0.02, z + 0.36 * k], 0.014, { n: 7 });
    box(M.can, x - 0.15 * k, y - 0.04, z - 0.02, 0.16 * k, 0.2 * k, 0.3 * k, B); rod(M.paint, [x, y - 0.26, z - 0.02], [x, y - 0.03, z - 0.02], 0.028, { n: 10 });
  };
  mg(cx, ROOF + 0.46, cz - 0.42, true); box(M.paint, cx, ROOF + 0.18, cz - 0.44, 0.16, 0.12, 0.18, B);
  // the loader's hatch and his machine gun on its rail
  const lx = -0.56; disc(M.paint, lx, ROOF + 0.045, 0.42, 0.42, 0.09, { axis: "y", n: 40 }); disc(M.flat, lx, ROOF + 0.1, 0.42, 0.33, 0.04, { axis: "y", n: 32, r2: 0.31 }); box(M.paint, lx, ROOF + 0.13, 0.3, 0.2, 0.08, 0.12, B); box(M.optic, lx, ROOF + 0.14, 0.235, 0.15, 0.045, 0.01);
  ring(M.steel, lx, ROOF + 0.11, 0.42, 0.45, 0.016, { axis: "y", n: 40, k: 6 }); mg(lx - 0.42, ROOF + 0.38, 0.12, false);
  // the commander's own thermal viewer: the drum in front of the loader
  disc(M.paint, -0.62, ROOF + 0.1, -0.5, 0.21, 0.2, { axis: "y", n: 28 }); disc(M.paint, -0.62, ROOF + 0.32, -0.5, 0.19, 0.28, { axis: "y", n: 28, r2: 0.175 }); box(M.black, -0.62, ROOF + 0.33, -0.68, 0.23, 0.17, 0.05); box(M.optic, -0.62, ROOF + 0.33, -0.708, 0.18, 0.12, 0.01);
  // smoke grenade launchers, stowage boxes and rails along the sides
  for (const s of [-1, 1]) {
    const x = s * 1.6; for (let i = 0; i < 6; i++) { const a = 0.35 + (i % 3) * 0.32, y = 0.43 + (i > 2 ? 0.16 : 0), z = -0.42 + (i % 3) * 0.14; rod(M.trim, [x, y, z], [x + s * 0.22 * sin(a), y + 0.1, z - 0.22 * cos(a)], 0.045, { n: 12 }); } box(M.paint, x - s * 0.02, 0.45, -0.24, 0.1, 0.4, 0.5, B);
    box(M.paint, s * 1.56, 0.56, 0.62, 0.3, 0.36, 0.86, { b: 0.02 }); box(M.black, s * 1.712, 0.63, 0.62, 0.006, 0.01, 0.8); for (const z of [0.36, 0.88]) box(M.steel, s * 1.716, 0.62, z, 0.014, 0.09, 0.05, B);
    for (const y of [0.42, 0.62, 0.8]) tube(M.paint, [[s * 1.52, y, 1.16], [s * 1.7, y, 1.2], [s * 1.68, y, 1.8], [s * 1.62, y, 2.5]], 0.013, { n: 6 }); for (const z of [1.25, 1.85, 2.45]) rod(M.paint, [s * (1.7 - (z - 1.2) * 0.055), 0.38, z], [s * (1.7 - (z - 1.2) * 0.055), 0.82, z], 0.013, { n: 6 });
    tube(M.cloth, [[s * 1.57, 0.55, 1.28], [s * 1.56, 0.545, 1.8], [s * 1.52, 0.55, 2.36]], 0.115, { n: 12, seg: 14 }); for (const z of [1.42, 2.2]) ring(M.trim, s * (1.57 - (z - 1.28) * 0.045), 0.55, z, 0.118, 0.01, { n: 16, k: 5 });
  }
  // the bustle rack, and what the crew has thrown in it
  const zr = 3.16;
  for (const y of [0.4, 0.58, 0.76]) tube(M.paint, [[-1.52, y, 2.46], [-1.5, y, zr - 0.08], [-1.4, y, zr], [1.4, y, zr], [1.5, y, zr - 0.08], [1.52, y, 2.46]], 0.015, { n: 6, seg: 44 }); for (const x of [-1.4, -0.84, -0.28, 0.28, 0.84, 1.4]) { rod(M.paint, [x, 0.38, zr], [x, 0.78, zr], 0.014, { n: 6 }); rod(M.paint, [x, 0.39, 2.46], [x, 0.39, zr], 0.014, { n: 6 }); }
  for (const [x, z, ry] of [[-1.12, 2.86, 0.05], [-0.86, 2.88, -0.04]]) { box(M.can, x, 0.64, z, 0.18, 0.46, 0.34, { b: 0.03, ry }); box(M.can, x, 0.89, z, 0.05, 0.05, 0.22, { ...B, ry }); }
  box(M.trim, 0.98, 0.58, 2.84, 0.7, 0.34, 0.46, { b: 0.03, ry: 0.05 }); box(M.trim, 0.98, 0.77, 2.84, 0.74, 0.05, 0.5, { b: 0.02, ry: 0.05 }); rod(M.cloth, [-0.6, 0.6, 2.82], [0.48, 0.58, 2.86], 0.17, { n: 14 }); rod(M.cloth, [-0.5, 0.86, 2.8], [0.38, 0.84, 2.86], 0.115, { n: 12 }); for (const x of [-0.36, 0.26]) ring(M.trim, x, 0.6, 2.84, 0.174, 0.011, { axis: "x", n: 18, k: 5 });
  // identification panels, wind sensor, two aerials
  for (const s of [-1, 1]) { rod(M.trim, [s * 1.18, ROOF, 2.42], [s * 1.18, ROOF + 0.16, 2.42], 0.03, { n: 10 }); rod(M.trim, [s * 1.18, ROOF + 0.14, 2.42], [s * 1.21, ROOF + 1.75, 2.62], 0.011, { n: 6, r2: 0.004 }); }
  rod(M.paint, [0, ROOF, 2.3], [0, ROOF + 0.5, 2.3], 0.017, { n: 8 }); disc(M.trim, 0, ROOF + 0.52, 2.3, 0.035, 0.06, { axis: "y", n: 12 });
  // the star, stencilled on both cheeks (the sides lean in and point a little forward: laid on them by three corners)
  const pts = right(0, 0, 0), top = right(0.44, 0.27, 0.1); let k = 0; for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) > Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) && pts[i][1] < -0.7) k = i;
  const y0 = 0.16, y1 = ROOF - 0.1, P = (t, u) => { const a = pts[k], b = pts[k + 1], c = top[k], d = top[k + 1]; return new T.Vector3(mix(mix(a[0], b[0], t), mix(c[0], d[0], t), u), mix(y0, y1, u), mix(mix(a[1], b[1], t), mix(c[1], d[1], t), u)); };
  const o = P(0.5, 0.5), ex = P(0.9, 0.5).sub(P(0.1, 0.5)).normalize(), ey0 = P(0.5, 0.9).sub(P(0.5, 0.1)), n = new T.Vector3().crossVectors(ex, ey0).normalize(); if (n.x < 0) n.negate(); const ey = new T.Vector3().crossVectors(n, ex); if (ey.y < 0) ey.negate();
  const star = [], R0 = 0.25; for (let i = 0; i < 10; i++) { const a = PI / 2 + (i * PI) / 5, q = i % 2 ? R0 * 0.382 : R0; star.push([q * cos(a), q * sin(a)]); }
  const ge = [], w = (p) => o.clone().addScaledVector(ex, p[0]).addScaledVector(ey, p[1]).addScaledVector(n, 0.012); for (let i = 0; i < 10; i++) { const a = w([0, 0]), b = w(star[i]), c = w(star[(i + 1) % 10]), f = new T.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).dot(n) > 0 ? [a, b, c] : [a, c, b]; for (const q of f) ge.push(q.x, q.y, q.z); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(ge, 3)); g.computeVertexNormals(); S.both(M.star, g);
}
// the gun's cradle and mantlet, and the machine gun beside it (origin: the trunnion)
function gun() {
  extrude(M.paint, fillet([[-0.6, -0.25], [-0.5, 0.29], [0.2, 0.31], [0.2, -0.31]], 0.05, 3), 0.82, { plane: "zy", at: -0.41, bevel: 0.03 });
  lathe(M.paint, [[0.0, -0.86], [0.17, -0.86], [0.2, -0.8], [0.24, -0.5], [0.24, -0.4]], { n: 32, axis: "z" }); rod(M.trim, [0.28, 0.03, -0.5], [0.28, 0.03, -0.74], 0.019, { n: 10 }); disc(M.black, 0.28, 0.03, -0.555, 0.04, 0.02, { n: 14 }); disc(M.black, -0.28, 0.06, -0.555, 0.035, 0.02, { n: 14 });
}
// the 120 mm tube in its thermal sleeve (origin: the trunnion too; it slides straight back when it fires)
const MUZZLE = -(1.91 + 4.0) - GZ;
function barrel() {
  const s = [[0.0, -0.6], [0.125, -0.6], [0.125, -1.75], [0.128, -1.76], [0.165, -1.86], [0.168, -1.9], [0.168, -2.5], [0.16, -2.56], [0.115, -2.68], [0.112, -2.7], [0.104, MUZZLE + 0.2], [0.09, MUZZLE + 0.19], [0.088, MUZZLE], [0.062, MUZZLE], [0.06, MUZZLE + 0.35]];
  lathe(M.paint, s, { n: 32, axis: "z", face: "out" }); lathe(M.black, [[0.0615, MUZZLE + 0.002], [0.06, MUZZLE + 0.6], [0, MUZZLE + 0.62]], { n: 24, axis: "z", face: "in" }); lathe(M.steel, [[0.061, MUZZLE - 0.001], [0.088, MUZZLE - 0.001]], { n: 32, axis: "z" });
  for (const z of [-1.2, -3.15, -3.65, -4.15]) ring(M.flat, 0, 0, z, z > -1.8 ? 0.126 : 0.106, 0.009, { n: 28, k: 6 }); box(M.paint, 0, 0.12, MUZZLE + 0.09, 0.09, 0.07, 0.13, B);
}

// ================================================================ what rolls: about the X axis, the hub at the origin, right side outboard
const linkT = 0.07, RR = r - linkT;
function roller() {
  // two rubber-tyred discs with a gap between them for the links' guide horns
  for (const [x, o] of [[0.16, 1], [-0.16, -1]]) {
    lathe(M.pad, [[RR - 0.055, x - 0.075], [RR - 0.008, x - 0.075], [RR, x - 0.06], [RR, x + 0.06], [RR - 0.008, x + 0.075], [RR - 0.055, x + 0.075]], { n: 44 });
    lathe(M.rim, [[RR - 0.05, x - 0.07], [RR - 0.052, x + 0.07], [RR - 0.075, x + 0.068], [RR - 0.09, x + 0.02 * o], [0.15, x - 0.035 * o], [0.13, x + 0.05 * o], [0.03, x + 0.055 * o], [0.03, x - 0.07]], { n: 44 });
  }
  lathe(M.rim, [[0.0, 0.275], [0.075, 0.275], [0.09, 0.26], [0.1, 0.2], [0.1, 0.1]], { n: 28 }); disc(M.steel, 0.28, 0, 0, 0.045, 0.02, { axis: "x", n: 16 }); disc(M.trim, 0, 0, 0, 0.1, 0.3, { axis: "x", n: 20 });
  for (let i = 0; i < 10; i++) { const a = (i * PI) / 5; disc(M.steel, 0.216, 0.118 * cos(a), 0.118 * sin(a), 0.013, 0.03, { axis: "x", n: 6 }); }
  for (let i = 0; i < 5; i++) { const a = (i * 2 * PI) / 5; disc(M.black, 0.142, 0.2 * cos(a), 0.2 * sin(a), 0.026, 0.012, { axis: "x", n: 14 }); }
}
function idler() {
  const R = K.front[2] - linkT; for (const o of [1, -1]) { const x = 0.16 * o; lathe(M.rim, [[R, x - 0.07], [R, x + 0.07], [R - 0.03, x + 0.068], [R - 0.05, x + 0.02 * o], [0.14, x - 0.03 * o], [0.12, x + 0.05 * o], [0.03, x + 0.05 * o]], { n: 44 }); }
  disc(M.trim, 0, 0, 0, 0.1, 0.3, { axis: "x", n: 20 }); lathe(M.rim, [[0.0, 0.26], [0.09, 0.26], [0.1, 0.2], [0.1, 0.1]], { n: 28 }); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; disc(M.black, 0.143, 0.21 * cos(a), 0.21 * sin(a), 0.035, 0.012, { axis: "x", n: 14 }); }
}
function sprocket() {
  const R = K.rear[2] - linkT * 0.6, n = 11; for (const o of [1, -1]) {
    const pts = []; for (let i = 0; i < n; i++) for (const [t, q] of [[-0.32, 0.86], [-0.16, 1], [0.16, 1], [0.32, 0.86]]) { const a = ((i + t) * 2 * PI) / n; pts.push([R * q * cos(a), R * q * sin(a)]); }
    const hole = seq(24, (i) => [0.2 * cos((-i * PI) / 12), 0.2 * sin((-i * PI) / 12)]); extrude(M.link, pts, 0.045, { plane: "zy", at: 0.245 * o - 0.0225, bevel: 0.006, holes: [hole], bs: 1 });
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) * 2 * PI) / n; disc(M.steel, 0.275 * o, 0.245 * cos(a), 0.245 * sin(a), 0.014, 0.02, { axis: "x", n: 6 }); }
  }
  lathe(M.rim, [[0.0, 0.27], [0.13, 0.27], [0.16, 0.24], [0.23, 0.21], [0.24, 0.1], [0.24, -0.23], [0.1, -0.23]], { n: 36 }); disc(M.steel, 0.272, 0, 0, 0.055, 0.02, { axis: "x", n: 16 });
}
// one link: y up is away from the ground (toward the rollers), z along the track, its middle at the origin of the belt's line
function link() {
  const p = K.pitch, w = K.w / 2;
  for (const s of [-1, 1]) {
    box(M.link, s * 0.165, 0.0, 0, 0.255, 0.036, p * 0.82, { b: 0.006, seg: 1 }); box(M.pad, s * 0.165, 0.021, 0, 0.225, 0.012, p * 0.7, {});
    put(M.pad, S.block(0.215, 0.03, p * 0.58, 0.9).rotateX(PI), s * 0.165, -0.032, 0);
    for (const z of [-0.5, 0.5]) box(M.link, s * (w - 0.017), 0.0, z * p * 0.62, 0.034, 0.05, p * 0.44, { b: 0.008, seg: 1 });
  }
  for (const z of [-0.27, 0.27]) disc(M.link, 0, 0, z * p, 0.019, K.w - 0.03, { axis: "x", n: 8 });
  put(M.link, S.block(0.05, 0.085, 0.09, 0.55), 0, 0.055, 0); box(M.link, 0, 0, 0, 0.07, 0.04, p * 0.5);
}

const root = node(rig.id), add = (name, draw, parent = root, at3 = [0, 0, 0]) => { const n = node(name); draw(); flush(n); n.position.set(...at3); parent.add(n); return n; };
add("Body", hull); const tn = add("Turret", turret, root, [0, TY, TZ]), gn = add("Gun", gun, tn, [0, GY, GZ]); add("Barrel", barrel, gn);
add("Roller", roller); add("Idler", idler); add("Sprocket", sprocket); add("Link", link);
if (!process.env.DRAFT) bakeTree(root, { reach: 0.24, strength: 0.72 });
const out = fileURLToPath(new URL("../../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url));
fs.writeFileSync(out, pack(Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))));
let tris = 0; const per = {}; root.traverse((o) => { if (o.isMesh) { const n = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; tris += n; per[o.name.split("_")[0]] = (per[o.name.split("_")[0]] || 0) + n; } });
console.log(rig.id, fs.statSync(out).size + " bytes", Math.round(tris) + " triangles", per);
