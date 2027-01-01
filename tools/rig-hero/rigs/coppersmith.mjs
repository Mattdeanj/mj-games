// The Coppersmith: a long-nose semi that turns into a robot (the owner, 2026-12-31). node tools/rig-hero/rigs/coppersmith.mjs   (DRAFT=1: no baked shading)
// Our own design, drawn from how such trucks are built; no film's or toy's robot is in it. Every piece is drawn where it sits in the truck, metres, Y up, nose toward -Z, ground Y = 0,
// right side only where there are two. Where each goes in the robot is js/coppersmith-pose.js; `M(...)` notes below say which face of a piece becomes the robot's front.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { studio, bakeTree, pack, seq, fillet, rect, circle, mix, curve, T } from "../detail.mjs";
import { panels, thrifty } from "../panels.mjs";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
const { PI, sin, cos } = Math;
const m = (mat, name, color, metal, rough, extra = {}) => mat(name, color, metal, rough, extra);
const S = studio("coppersmith", { mats: (mat, led) => ({
  paint: m(mat, "Paint", 0x0c0d0f, 0.35, 0.24, { clearcoat: 1, clearcoatRoughness: 0.06 }),
  copper: m(mat, "Copper", 0xc8743f, 1, 0.24), aged: m(mat, "Aged", 0x8c4f2c, 1, 0.42), frame: m(mat, "Frame", 0x26272a, 0.6, 0.46), plate: m(mat, "Plate", 0x7c8087, 0.85, 0.32), slate: m(mat, "Slate", 0x5a5f68, 0.75, 0.38, { clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  pane: mat("Pane", 0x10161a, 0.5, 0.05, { clearcoat: 1, clearcoatRoughness: 0.03 }), forge: led("Forge", 0xff6a1a, 3.2, 0xffb070), marker: led("Marker", 0xff8a1c, 1.6),
}) });
thrifty(S);
// extrude(), with its curved faces shaded as curves
const press = (mm, outline, depth, { plane = "xy", at = 0, bevel = 0, bs = 3, crease = 0.6 } = {}) => {
  const g = new T.ExtrudeGeometry(new T.Shape(outline.map(q => new T.Vector2(...q))), { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: bs, bevelOffset: -bevel }); g.translate(0, 0, bevel); g.deleteAttribute("uv");
  if (plane === "zy") { g.rotateY(-PI / 2); g.translate(at + depth, 0, 0); } else g.translate(0, 0, at); S.put(mm, toCreasedNormals(g, crease));
};
const { M, box, disc, ring, ball, rod, bar, tube, sheet, extrude, lathe, wheel, lampRect, lampRound, flush, node } = S, { letters } = panels(S);
const B = { b: 0.012, seg: 1 }, B2 = { b: 0.03, seg: 2 }, TWO = { two: true };
const bolts = (mm, list, rad = 0.016, axis = "y", o = {}) => { for (const [x, y, z] of list) disc(mm, x, y, z, rad, 0.016, { axis, n: 6, ...o }); };
const arc = (cz, cy, r, a0, a1, n) => seq(n + 1, i => { const a = mix(a0, a1, i / n); return [cz + r * cos(a), cy + r * sin(a)]; });
const R = 0.52, FZ = -3.15, MZ = 2.25, RZ = 3.4, root = node("coppersmith");
const add = (name, draw) => { draw(); const n = node(name); flush(n); root.add(n); return n; };
// a strip of copper along the side at height y: it runs on from the nose to the tail, piece after piece
const LINE = 1.78, pin = (x, z0, z1, y = LINE, o = {}) => { box(M.copper, x, y, (z0 + z1) / 2, 0.012, 0.045, z1 - z0, o); box(M.copper, x, y - 0.06, (z0 + z1) / 2, 0.012, 0.012, z1 - z0, o); };

// ---- the legs: the rear frame ------------------------------------------------------------------------------------------
add("Shin", () => {      // M: its belly (y 0.5) is the robot's shin plate, its deck the calf
  const x = 0.45, z0 = 1.86, z1 = 3.84;
  box(M.frame, x, 0.88, (z0 + z1) / 2, 0.6, 0.44, z1 - z0, B2); for (const s of [-1, 1]) extrude(M.slate, fillet([[z0 + 0.02, 0.6], [z1 - 0.3, 0.6], [z1 - 0.1, 0.74], [z1 - 0.1, 1.06], [z0 + 0.1, 1.06]], 0.04, 2), 0.07, { plane: "zy", at: s > 0 ? x + 0.3 : x - 0.37, bevel: 0.015 }); for (const s of [-1, 1]) bolts(M.copper, seq(7, i => [x + s * 0.372, 0.98, z0 + 0.2 + i * 0.25]), 0.02, "x");
  // the shin plate: a long black blade with a copper edge, in two laps
  extrude(M.copper, fillet([[x - 0.32, z0 - 0.02], [x + 0.32, z0 - 0.02], [x + 0.37, z0 + 0.5], [x + 0.25, z1 - 0.32], [x - 0.25, z1 - 0.32], [x - 0.37, z0 + 0.5]], 0.05, 3), 0.07, { plane: "xz", at: 0.57, bevel: 0.015 });
  extrude(M.slate, fillet([[x - 0.265, z0 + 0.03], [x + 0.265, z0 + 0.03], [x + 0.31, z0 + 0.5], [x + 0.19, z1 - 0.38], [x - 0.19, z1 - 0.38], [x - 0.31, z0 + 0.5]], 0.05, 3), 0.1, { plane: "xz", at: 0.5, bevel: 0.035, bs: 3 });
  box(M.copper, x, 0.495, z0 + 0.62, 0.3, 0.03, 0.05, B); box(M.copper, x, 0.495, z0 + 0.72, 0.24, 0.03, 0.03, B); for (let i = 0; i < 4; i++) box(M.black, x, 0.498, z0 + 0.86 + i * 0.09, 0.2, 0.012, 0.04);
  rod(M.chrome, [x - 0.27, 0.62, z1 - 0.52], [x - 0.27, 0.62, z1], 0.035, { n: 12 }); rod(M.chrome, [x + 0.27, 0.62, z1 - 0.52], [x + 0.27, 0.62, z1], 0.035, { n: 12 });
  // the knee: a copper hub between two cheeks
  disc(M.plate, x, 0.88, 1.75, 0.27, 0.66, { axis: "x", n: 36 }); for (const s of [-1, 1]) { disc(M.copper, x + s * 0.345, 0.88, 1.75, 0.2, 0.05, { axis: "x", n: 36 }); disc(M.frame, x + s * 0.37, 0.88, 1.75, 0.1, 0.03, { axis: "x", n: 6 }); ring(M.aged, x + s * 0.37, 0.88, 1.75, 0.155, 0.014, { axis: "x", n: 36 }); }
  extrude(M.copper, fillet([[x - 0.27, 1.46], [x + 0.27, 1.46], [x + 0.35, 1.76], [x + 0.22, 2.06], [x - 0.22, 2.06], [x - 0.35, 1.76]], 0.05, 3), 0.13, { plane: "xz", at: 0.46, bevel: 0.035, bs: 3 }); disc(M.paint, x, 0.455, 1.77, 0.16, 0.04, { axis: "y", n: 6 }); disc(M.copper, x, 0.435, 1.77, 0.07, 0.03, { axis: "y", n: 6 });
  // what is on top of it in the truck: deck plates, half the fifth wheel, the air bags, the fenders over the wheels
  box(M.plate, x - 0.1, 1.12, 2.15, 0.62, 0.03, 0.56, B); for (let i = 0; i < 6; i++) box(M.frame, x - 0.1, 1.14, 1.93 + i * 0.09, 0.54, 0.014, 0.022);
  extrude(M.frame, [[0.012, 2.36], [0.44, 2.44], [0.5, 2.75], [0.47, 3.02], [0.3, 3.3], [0.17, 3.3], [0.085, 2.95], [0.012, 2.93]], 0.07, { plane: "xz", at: 1.2, bevel: 0.014 }); box(M.plate, 0.3, 1.15, 2.72, 0.34, 0.12, 0.3, B); bolts(M.copper, [[0.2, 1.275, 2.5], [0.38, 1.275, 2.62], [0.38, 1.275, 2.88]], 0.02);
  for (const z of [MZ, RZ]) {
    rod(M.frame, [0.6, R, z], [0.9, R, z], 0.085, { n: 16 }); disc(M.rubber, 0.66, 0.68, z + 0.2, 0.1, 0.2, { axis: "y", n: 20 }); for (const y of [0.63, 0.7, 0.77]) ring(M.trim, 0.66, y, z + 0.2, 0.1, 0.014, { axis: "y", n: 24, k: 6 });
  }
  const over = (z, a0, a1) => { const o = [...arc(z, R, 0.625, a0, a1, 16), ...arc(z, R, 0.59, a1, a0, 16)]; extrude(M.paint, o, 0.5, { plane: "zy", at: 0.77, bevel: 0.008, bs: 1 }); for (const at of [0.765, 1.262]) extrude(M.copper, [...arc(z, R, 0.632, a0, a1, 16), ...arc(z, R, 0.603, a1, a0, 16)], 0.014, { plane: "zy", at }); };
  over(MZ, PI * 0.42, PI * 0.94); over(RZ, PI * 0.06, PI * 0.58); box(M.paint, 1.02, R + 0.607, (MZ + RZ) / 2, 0.5, 0.036, 0.94, B); for (const e of [0.772, 1.269]) box(M.copper, e, R + 0.61, (MZ + RZ) / 2, 0.014, 0.03, 0.94);
  for (const z of [MZ + 0.1, RZ - 0.1]) rod(M.frame, [0.7, 1.05, z], [0.95, 1.1, z], 0.025, { n: 8 });
  // the tail: a cross member with its lamps
  box(M.frame, x + 0.02, 0.92, z1 + 0.02, 0.86, 0.26, 0.08, B2); for (const k of [0.3, 0.5, 0.7]) { ring(M.copper, k, 0.93, z1 + 0.065, 0.066, 0.01, { n: 24 }); disc(M.tail, k, 0.93, z1 + 0.062, 0.058, 0.02, { n: 24 }); }
});
const steelWheel = (front) => ({ tw: front ? 0.31 : 0.44, rimR: 0.56, tread: "road", dish: front ? 0.1 : 0.9, R, brake: false, rimMat: M.copper, face: ({ put, lathe: L, xf, inR, h }) => {
  // a forged disc with ten hand holes, dished out in front and in behind, black with a copper rim
  const holes = seq(10, i => { const a = i * PI / 5; return new T.Path(circle(inR * 0.74 * cos(a), inR * 0.74 * sin(a), inR * 0.105, 12).map(q => new T.Vector2(...q))); }), g = new T.ExtrudeGeometry(Object.assign(new T.Shape(circle(0, 0, inR, 48).map(q => new T.Vector2(...q))), { holes }), { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 });
  put(M.plate, g.rotateY(PI / 2), xf, 0, 0); const k = xf + 0.014; L(front ? M.plate : M.copper, [[0, k + (front ? 0.13 : 0.17)], [inR * 0.2, k + (front ? 0.125 : 0.165)], [inR * 0.34, k + (front ? 0.09 : 0.12)], [inR * 0.37, k]], { n: 36 }); disc(M.copper, k + (front ? 0.135 : 0.175), 0, 0, inR * 0.13, 0.02, { axis: "x", n: 6 });
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) * PI / 5; put(M.chrome, new T.CylinderGeometry(0.013, 0.016, 0.04, 6).rotateZ(-PI / 2).translate(k + 0.02, inR * 0.5, 0).rotateX(a)); }
} });
const wheels = (name, front, x, z) => { wheel(steelWheel(front)); const n = node(name); flush(n); for (const q of n.children) q.geometry.translate(x, R, z); root.add(n); };
wheels("WheelF", true, 1.07, FZ); wheels("WheelM", false, 1.02, MZ); wheels("WheelR", false, 1.02, RZ);

add("Thigh", () => {      // M: its belly is the front of the robot's thigh; the copper fuel tank is the outside
  const x = 0.46; box(M.frame, x, 0.9, 0.95, 0.52, 0.42, 1.2, B2); box(M.slate, x - 0.27, 0.9, 0.9, 0.06, 0.38, 1.0, B2); disc(M.plate, x, 0.95, 0.2, 0.25, 0.6, { axis: "x", n: 32 }); for (const s of [-1, 1]) disc(M.copper, x + s * 0.31, 0.95, 0.2, 0.17, 0.04, { axis: "x", n: 32 });
  extrude(M.copper, fillet([[x - 0.27, 0.36], [x + 0.25, 0.36], [x + 0.29, 0.9], [x + 0.17, 1.46], [x - 0.17, 1.46], [x - 0.27, 0.9]], 0.05, 3), 0.05, { plane: "xz", at: 0.62, bevel: 0.012 });
  extrude(M.slate, fillet([[x - 0.23, 0.4], [x + 0.21, 0.4], [x + 0.25, 0.9], [x + 0.13, 1.42], [x - 0.13, 1.42], [x - 0.23, 0.9]], 0.05, 3), 0.1, { plane: "xz", at: 0.54, bevel: 0.035, bs: 3 }); for (let i = 0; i < 3; i++) box(M.copper, x, 0.535, 0.62 + i * 0.08, 0.24 - i * 0.05, 0.022, 0.028, B);
  rod(M.chrome, [x - 0.2, 0.72, 1.3], [x - 0.2, 0.72, 1.62], 0.04, { n: 12 }); rod(M.chrome, [x + 0.2, 0.72, 1.3], [x + 0.2, 0.72, 1.62], 0.04, { n: 12 });
  // the tank
  const tx = 0.94, ty = 0.85, tr = 0.31; lathe(M.copper, [[0, 0.045], [0.12, 0.05], [0.24, 0.075], [0.29, 0.1], [tr, 0.14], [tr, 1.38], [0.29, 1.42], [0.24, 1.445], [0.12, 1.47], [0, 1.475]], { axis: "z", n: 48, x: tx, y: ty });
  for (const z of [0.36, 1.14]) { lathe(M.frame, [[tr + 0.004, z - 0.045], [tr + 0.016, z - 0.04], [tr + 0.016, z + 0.04], [tr + 0.004, z + 0.045]], { axis: "z", n: 48, x: tx, y: ty }); } for (const z of [0.55, 0.95]) lathe(M.aged, [[tr + 0.001, z - 0.008], [tr + 0.006, z], [tr + 0.001, z + 0.008]], { axis: "z", n: 48, x: tx, y: ty });
  disc(M.chrome, tx + 0.12, ty + 0.3, 0.75, 0.06, 0.07, { axis: "y", n: 20 }); box(M.frame, tx - 0.02, ty + tr + 0.02, 1.14, 0.4, 0.03, 0.3, B); box(M.frame, tx - 0.02, ty + tr + 0.02, 0.36, 0.4, 0.03, 0.3, B);
});
add("Foot", () => {      // stands under the frame as it stands on the ground: sole down in both
  const x = 0.45, y = 0.24; extrude(M.frame, fillet([[x - 0.27, 2.36], [x + 0.27, 2.36], [x + 0.31, 2.7], [x + 0.31, 3.55], [x + 0.22, 3.72], [x - 0.22, 3.72], [x - 0.31, 3.55], [x - 0.31, 2.7]], 0.05, 3), 0.12, { plane: "xz", at: y, bevel: 0.02 });
  extrude(M.slate, fillet([[2.4, y + 0.1], [3.66, y + 0.1], [3.64, y + 0.25], [3.45, y + 0.36], [3.1, y + 0.36], [2.62, y + 0.22], [2.42, y + 0.18]], 0.03, 2), 0.5, { plane: "zy", at: x - 0.25, bevel: 0.03, bs: 2 });
  box(M.copper, x, y + 0.14, 2.385, 0.46, 0.09, 0.06, B2); box(M.copper, x, y + 0.305, 2.84, 0.4, 0.03, 0.05, { ...B, rx: 0.3 }); disc(M.copper, x, y + 0.3, 3.35, 0.17, 0.56, { axis: "x", n: 28 }); disc(M.frame, x, y + 0.3, 3.35, 0.09, 0.6, { axis: "x", n: 6 });
  for (let i = 0; i < 8; i++) box(M.trim, x, y + 0.004, 2.48 + i * 0.16, 0.54, 0.03, 0.07, B);
});
const toe = (s) => () => { const x = 0.45 + s * 0.1, y = 0.24; extrude(M.plate, fillet([[x - 0.1, 2.3], [x + 0.1, 2.3], [x + 0.13, 2.55], [x + 0.13, 3.25], [x - 0.13, 3.25], [x - 0.13, 2.55]], 0.04, 2), 0.13, { plane: "xz", at: y, bevel: 0.02 }); extrude(M.paint, fillet([[2.34, y + 0.1], [3.2, y + 0.1], [3.1, y + 0.24], [2.6, y + 0.2], [2.36, y + 0.16]], 0.02, 2), 0.2, { plane: "zy", at: x - 0.1, bevel: 0.02 }); box(M.copper, x, y + 0.1, 2.32, 0.17, 0.07, 0.05, B); };
add("ToeOut", toe(1)); add("ToeIn", toe(-1));

// ---- the middle ------------------------------------------------------------------------------------------------------------
add("Pelvis", () => {
  box(M.frame, 0, 0.92, 0.12, 0.98, 0.5, 0.66, B2); box(M.plate, 0, 0.66, -0.02, 0.62, 0.12, 0.5, B2); disc(M.plate, 0, 0.95, 0.2, 0.2, 1.34, { axis: "x", n: 28 }); for (const s of [-1, 1]) disc(M.aged, s * 0.5, 0.95, 0.2, 0.235, 0.06, { axis: "x", n: 28 });
  extrude(M.paint, fillet([[-0.2, 0.1], [0.2, 0.1], [0.24, 0.42], [0.1, 0.74], [-0.1, 0.74], [-0.24, 0.42]], 0.04, 3), 0.13, { plane: "xz", at: 0.5, bevel: 0.035, bs: 3 }); box(M.copper, 0, 0.5, 0.55, 0.05, 0.03, 0.26, B);
});
add("Core", () => {      // M: belly (y 0.6) forward. Ribs of pistons at the waist, the breastbone over them, the truck's steps and battery boxes down its flanks
  box(M.frame, 0, 0.98, -1.3, 1.5, 0.5, 1.6, B2); for (const s of [-1, 1]) box(M.plate, s * 0.42, 0.9, -1.25, 0.12, 0.5, 1.9, B);
  rod(M.plate, [0, 0.98, -0.9], [0, 0.98, -0.2], 0.3, { n: 28 }); for (let i = 0; i < 4; i++) { const z = -0.28 - i * 0.16, w = 0.62 + i * 0.1; extrude(i % 2 ? M.plate : M.slate, fillet([[-w / 2, z - 0.065], [w / 2, z - 0.065], [w / 2 - 0.05, z + 0.065], [-w / 2 + 0.05, z + 0.065]], 0.02, 2), 0.16, { plane: "xz", at: 0.6, bevel: 0.025 }); }
  for (const s of [-1, 1]) { rod(M.plate, [s * 0.5, 0.72, -1.0], [s * 0.46, 0.74, -0.55], 0.065, { n: 16 }); rod(M.chrome, [s * 0.46, 0.74, -0.6], [s * 0.4, 0.78, -0.12], 0.042, { n: 14 }); disc(M.copper, s * 0.4, 0.78, -0.1, 0.08, 0.14, { axis: "x", n: 20 }); tube(M.copper, [[s * 0.3, 0.68, -0.95], [s * 0.6, 0.7, -0.7], [s * 0.56, 0.78, -0.3]], 0.024, { n: 8 }); }
  // flanks: two steps and a box a side, as they hang under the truck's doors
  for (const s of [-1, 1]) { box(M.paint, s * 0.98, 0.86, -1.35, 0.44, 0.56, 1.3, B2); for (const y of [0.68, 1.02]) { box(M.black, s * 1.17, y + 0.02, -1.4, 0.08, 0.14, 1.0); box(M.plate, s * 1.18, y - 0.05, -1.4, 0.1, 0.03, 1.04, B); for (let i = 0; i < 9; i++) box(M.copper, s * 1.18, y - 0.032, -1.84 + i * 0.11, 0.08, 0.01, 0.03); } box(M.copper, s * 1.2, 0.585, -1.35, 0.02, 0.03, 1.28); box(M.copper, s * 1.2, 1.13, -1.35, 0.02, 0.02, 1.28); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(M.slate, s * 0.72, 0.62, -0.95 - i * 0.2, 0.44, 0.1, 0.13, { ...B2, ry: s * 0.18 });
  for (const s of [-1, 1]) box(M.frame, s * 0.36, 0.86, -2.0, 0.14, 0.3, 0.5, B);
  for (const s of [-1, 1]) rod(M.plate, [s * 0.2, 1.1, -1.9], [s * 0.2, 1.1, -2.28], 0.1, { n: 20 }); ring(M.copper, 0, 0.95, -2.12, 0.34, 0.05, { n: 40 });      // the collar the head stands in
});
add("SleeperLow", () => {      // the robot's flanks and the small of its back
  const z0 = -0.68, z1 = 1.18; for (const s of [-1, 1]) { extrude(M.paint, fillet([[z0, 1.28], [z1, 1.28], [z1, 2.22], [z0, 2.22]], 0.02, 2), 0.06, { plane: "zy", at: s > 0 ? 1.14 : -1.2, bevel: 0.014 }); pin(s * 1.205, z0 + 0.01, z1 - 0.01); box(M.plate, s * 1.16, 1.27, 0.25, 0.1, 0.05, 1.84, B);
    box(M.trim, s * 1.204, 1.49, 0.62, 0.012, 0.28, 0.72, B); box(M.paint, s * 1.212, 1.49, 0.62, 0.012, 0.25, 0.69, B); box(M.copper, s * 1.222, 1.59, 0.62, 0.016, 0.025, 0.13, B); for (let i = 0; i < 5; i++) box(M.black, s * 1.206, 1.4 + i * 0.045, -0.32, 0.01, 0.02, 0.42); }
  box(M.paint, 0, 1.75, z1 - 0.02, 2.3, 0.94, 0.05, B); box(M.frame, 0, 1.3, 0.25, 2.2, 0.06, 1.8, B); for (const s of [-1, 1]) { box(M.plate, s * 0.7, 1.62, z1 + 0.012, 0.42, 0.36, 0.02, B); for (let i = 0; i < 5; i++) box(M.black, s * 0.7, 1.5 + i * 0.06, z1 + 0.025, 0.34, 0.025, 0.01); }
  box(M.trim, 0, 1.66, z1 + 0.02, 0.6, 0.3, 0.04, B); for (const [x, c] of [[-0.16, M.copper], [0, M.plate], [0.16, M.copper]]) disc(c, x, 1.66, z1 + 0.05, 0.05, 0.05, { n: 18 });      // the air and light lines for a trailer
});
const ROOF = fillet([[-1.2, 2.2], [1.2, 2.2], [1.2, 3.12, 0.3], [0.86, 3.44, 0.34], [-0.86, 3.44, 0.34], [-1.2, 3.12, 0.3]], 0.01, 10);
add("SleeperTop", () => {      // M: its roof is the robot's back
  const z0 = -0.7, z1 = 1.2; press(M.paint, ROOF, z1 - z0, { at: z0, bevel: 0.03 });
  for (const z of [z0 + 0.1, z1 - 0.1]) { const o = ROOF.slice(2, -1); tube(M.copper, [[1.203, 2.24, z], ...o.map(([x, y]) => [x * 1.002, y + 0.002, z]), [-1.203, 2.24, z]], 0.012, { n: 6, seg: 90 }); }
  for (const s of [-1, 1]) { box(M.copper, s * 1.2, 2.66, 0.42, 0.014, 0.4, 0.72, { b: 0.006 }); box(M.pane, s * 1.206, 2.66, 0.42, 0.014, 0.35, 0.67, B); box(M.trim, s * 1.204, 2.66, -0.34, 0.012, 0.34, 0.3, B); for (let i = 0; i < 6; i++) box(M.plate, s * 1.212, 2.54 + i * 0.05, -0.34, 0.014, 0.02, 0.26, { rz: s * 0.4 }); }
  // the roof: a spine of copper fins between two panels, the cooler's grille
  box(M.plate, 0, 3.445, 0.25, 0.44, 0.05, 1.66, B2); for (let i = 0; i < 11; i++) extrude(M.copper, [[-0.15, 3.44], [0.15, 3.44], [0.06, 3.54], [-0.06, 3.54]], 0.05, { at: -0.5 + i * 0.145, bevel: 0.008 });
  for (const s of [-1, 1]) { box(M.trim, s * 0.55, 3.436, 0.25, 0.4, 0.03, 1.5, B); for (let i = 0; i < 12; i++) box(M.frame, s * 0.55, 3.452, -0.4 + i * 0.118, 0.36, 0.02, 0.06, { rx: 0.4 }); }
  box(M.trim, 0, 2.72, z1 + 0.002, 1.3, 0.5, 0.02, B); box(M.pane, 0, 2.72, z1 + 0.012, 1.22, 0.42, 0.02, B); for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) { box(M.trim, x, 3.3, z1 + 0.01, 0.13, 0.05, 0.03, B); box(M.tail, x, 3.3, z1 + 0.026, 0.1, 0.03, 0.012); }
  for (const s of [-1, 1]) { lampRect(s * 0.86, 3.08, z1 + 0.01, 0.2, 0.11, { dir: 1, two: false, bezel: M.copper }); for (const x of [0.96]) rod(M.plate, [s * x, 2.26, z1 + 0.05], [s * x, 2.94, z1 + 0.05], 0.014, { n: 8 }); }
});
add("Cab", () => {
  const post = (pts, w = 0.06) => { for (const s of [-1, 1]) extrude(M.paint, pts, w, { plane: "zy", at: s > 0 ? 1.0 : -1.06, bevel: 0.012 }); };
  // the frame round the doors, then roof, cowl and back
  post([[-2.16, 1.3], [-2.05, 1.3], [-2.05, 2.08], [-1.8, 2.88], [-0.88, 2.88], [-0.88, 1.3], [-0.74, 1.3], [-0.74, 3.0], [-1.86, 3.0], [-2.16, 2.08]]);
  press(M.paint, fillet([[-1.95, 2.84], [-0.72, 2.84], [-0.72, 3.08, 0.05], [-1.66, 3.1, 0.2], [-1.96, 2.98, 0.06]], 0.02, 5), 2.14, { plane: "zy", at: -1.07, bevel: 0.05, bs: 3 }); box(M.paint, 0, 2.15, -0.76, 2.1, 1.66, 0.06, B); box(M.frame, 0, 1.33, -1.45, 2.0, 0.08, 1.36, B);
  extrude(M.paint, fillet([[-2.2, 1.3], [-2.08, 1.3], [-2.05, 2.08], [-2.2, 2.05]], 0.02, 2), 2.1, { plane: "zy", at: -1.05, bevel: 0.02 });
  // a split screen, upright, under a copper visor
  const tilt = Math.atan2(0.26, 0.8); for (const s of [-1, 1]) { box(M.trim, s * 0.5, 2.46, -1.985, 0.96, 0.84, 0.03, { b: 0.01, rx: tilt }); box(M.pane, s * 0.5, 2.46, -2.0, 0.89, 0.77, 0.03, { b: 0.01, rx: tilt }); } box(M.paint, 0, 2.46, -1.995, 0.06, 0.84, 0.05, { b: 0.01, rx: tilt });
  for (const s of [-1, 1]) for (const k of [0.25, 0.72]) S.wiper([s * k, 2.11, -2.13], [s * (k + 0.05), 2.45, -2.02]);
  extrude(M.copper, fillet([[-1.05, 2.86], [1.05, 2.86], [1.07, 2.97], [-1.07, 2.97]], 0.02, 2), 0.3, { at: -2.24, bevel: 0.012 }); box(M.trim, 0, 2.855, -2.08, 1.96, 0.015, 0.26);
  for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) { extrude(M.copper, fillet([[x - 0.07, 3.02], [x + 0.07, 3.02], [x + 0.045, 3.12], [x - 0.045, 3.12]], 0.015, 2), 0.16, { at: -1.86, bevel: 0.01 }); box(M.marker, x, 3.072, -1.865, 0.07, 0.045, 0.014, B); }
  for (const s of [-1, 1]) { disc(M.copper, s * 0.6, 3.16, -1.4, 0.035, 0.62, { n: 16, r2: 0.03 }); lathe(M.copper, [[0.03, -1.7], [0.045, -1.76], [0.09, -1.86], [0.08, -1.86], [0.02, -1.74]], { axis: "z", x: s * 0.6, y: 3.16, n: 24 }); box(M.frame, s * 0.6, 3.11, -1.35, 0.04, 0.08, 0.06, B); }      // air horns
  // through the glass: two seats and a wheel
  for (const s of [-1, 1]) S.seat(s * 0.5, 1.5, -1.5, { w: 0.5 }); S.steering([-0.5, 2.05, -1.72], { rad: 0.24 }); box(M.cabin, 0, 1.95, -1.98, 1.96, 0.2, 0.2, B2);
});
add("Door", () => {
  const out = fillet([[-2.035, 1.33], [-0.9, 1.33], [-0.9, 2.86], [-1.785, 2.86], [-2.035, 2.06]], 0.04, 3), win = fillet([[-1.9, 2.1], [-1.0, 2.1], [-1.0, 2.76], [-1.72, 2.76], [-1.91, 2.16]], 0.05, 3);
  extrude(M.paint, out, 0.08, { plane: "zy", at: 1.0, bevel: 0.02, bs: 2, holes: [win.slice().reverse()] }); extrude(M.pane, win, 0.03, { plane: "zy", at: 1.02 });
  const rim = (o, k) => { const cx = -1.46, cy = 2.43; return o.map(([a, b]) => [cx + (a - cx) * k, cy + (b - cy) * k]); }; extrude(M.copper, rim(win, 1.05), 0.016, { plane: "zy", at: 1.074, holes: [rim(win, 0.99).reverse()] });
  pin(1.082, -2.02, -0.915); box(M.copper, 1.095, 1.95, -1.03, 0.03, 0.035, 0.17, B); for (const z of [-1.98]) for (const y of [1.5, 1.95]) disc(M.copper, 1.08, y, z, 0.022, 0.1, { axis: "y", n: 12 }); disc(M.copper, 1.083, 1.55, -1.45, 0.11, 0.012, { axis: "x", n: 40 }); disc(M.paint, 1.088, 1.55, -1.45, 0.095, 0.012, { axis: "x", n: 40 });
  // an anvil in the roundel: the maker's mark
  extrude(M.copper, [[-1.52, 1.585], [-1.4, 1.585], [-1.375, 1.57], [-1.42, 1.55], [-1.435, 1.525], [-1.41, 1.5], [-1.49, 1.5], [-1.465, 1.525], [-1.48, 1.55]].map(([z, y]) => [-1.45 + (z + 1.45) * 1.05, y + 0.005]), 0.01, { plane: "zy", at: 1.09 });
  box(M.frame, 0.995, 2.0, -1.46, 0.03, 1.1, 0.9, B);
});
add("Mirror", () => {      // the big mirror on its two arms
  for (const y of [2.15, 2.74]) rod(M.copper, [1.07, y, -1.93], [1.34, y, -2.02], 0.014, { n: 8 }); box(M.copper, 1.36, 2.45, -2.03, 0.2, 0.62, 0.07, { b: 0.03, seg: 3 }); box(M.chrome, 1.36, 2.45, -1.993, 0.17, 0.58, 0.006, B);
});

// ---- the arms: the front wheels, their fenders and the hood -------------------------------------------------------------------
add("Shoulder", () => { ball(M.plate, 0.62, 1.55, -1.3, 0.3, { n: 28 }); disc(M.copper, 0.62, 1.55, -1.3, 0.31, 0.1, { axis: "x", n: 36 }); rod(M.frame, [0.1, 1.55, -1.3], [0.62, 1.55, -1.3], 0.2, { n: 24 }); for (const a of [0, 1, 2]) ring(M.frame, 0.2 + a * 0.1, 1.55, -1.3, 0.21, 0.025, { axis: "x", n: 28 }); });
add("UpperArm", () => {      // M: its top (y up) is the front
  const x = 0.66, z0 = -1.05; box(M.frame, x, 1.42, z0 - 0.62, 0.36, 0.38, 1.0, B2); disc(M.plate, x + 0.02, 1.42, z0, 0.26, 0.5, { axis: "x", n: 32 }); disc(M.copper, x + 0.28, 1.42, z0, 0.17, 0.04, { axis: "x", n: 32 });
  extrude(M.slate, fillet([[x - 0.22, z0 - 1.02], [x + 0.24, z0 - 1.02], [x + 0.28, z0 - 0.3], [x - 0.24, z0 - 0.3]], 0.05, 3), 0.1, { plane: "xz", at: 1.57, bevel: 0.03, bs: 3 }); extrude(M.copper, fillet([[x - 0.245, z0 - 1.045], [x + 0.265, z0 - 1.045], [x + 0.305, z0 - 0.28], [x - 0.265, z0 - 0.28]], 0.05, 3), 0.04, { plane: "xz", at: 1.55, bevel: 0.01 });
  box(M.paint, x + 0.22, 1.42, z0 - 0.66, 0.08, 0.34, 0.68, B2); for (let i = 0; i < 4; i++) box(M.black, x + 0.264, 1.42, z0 - 0.45 - i * 0.13, 0.01, 0.24, 0.05); for (const s of [-1, 1]) rod(M.chrome, [x + s * 0.15, 1.2, z0 - 0.3], [x + s * 0.15, 1.22, z0 - 1.15], 0.045, { n: 12 });
});
const sweep = curve([[-3.84, 1.61], [-3.6, 1.7], [-3.3, 1.76], [-3.05, 1.765], [-2.75, 1.68], [-2.5, 1.5], [-2.32, 1.28], [-2.2, 1.12]]), fenderTop = [[-2.2, 1.02], ...seq(34, i => { const z = mix(-2.2, -3.84, i / 33); return [z, sweep(z)]; })];
add("Forearm", () => {      // M: the hood's side of it (y up) is the front; the wheel and its fender the outside
  box(M.frame, 0.45, 1.3, -3.05, 0.62, 0.62, 1.5, B2); box(M.plate, 0.45, 0.96, -3.05, 0.5, 0.12, 1.5, B); disc(M.plate, 0.72, 1.3, -2.3, 0.27, 0.62, { axis: "x", n: 32 }); for (const s of [-1, 1]) { disc(M.copper, 0.72 + s * 0.325, 1.3, -2.3, 0.19, 0.04, { axis: "x", n: 32 }); disc(M.frame, 0.72 + s * 0.345, 1.3, -2.3, 0.09, 0.03, { axis: "x", n: 6 }); }
  // the fender, one long sweep from the bumper over the wheel to the step
  const hole = arc(FZ, R + 0.04, 0.64, PI * 0.86, PI * 0.1, 20);
  press(M.paint, [...fenderTop, [-3.84, 1.34], [-3.76, 0.84], ...hole.filter(([z]) => z > -3.76), [-2.44, 0.84], [-2.44, 1.02]], 0.62, { plane: "zy", at: 0.64, bevel: 0.06, bs: 5, crease: 0.5 }); extrude(M.copper, [...arc(FZ, R + 0.04, 0.68, PI * 0.84, PI * 0.1, 22), ...arc(FZ, R + 0.04, 0.635, PI * 0.1, PI * 0.84, 22)], 0.02, { plane: "zy", at: 1.25, bevel: 0.006, bs: 1 });
  extrude(M.black, [...arc(FZ, R + 0.04, 0.637, PI * 0.84, PI * 0.1, 18), ...arc(FZ, R + 0.04, 0.62, PI * 0.1, PI * 0.84, 18)], 0.56, { plane: "zy", at: 0.68 });
  box(M.marker, 1.262, 1.6, -3.5, 0.02, 0.05, 0.11, B); rod(M.frame, [0.6, R, FZ], [0.94, R, FZ], 0.07, { n: 14 }); rod(M.frame, [0.7, 0.6, FZ], [0.7, 1.1, FZ], 0.06, { n: 14 }); box(M.frame, 0.4, 0.84, -3.05, 0.13, 0.24, 1.5, B);
  // what shows at the wrist: a copper collar
  disc(M.copper, 0.72, 1.3, -3.84, 0.27, 0.07, { n: 36 }); disc(M.black, 0.72, 1.3, -3.88, 0.22, 0.02, { n: 32 });
});
add("Hood", () => {      // half of a hood that opens down its middle, as the old ones did
  const n = 9, zs = seq(n, i => mix(-3.86, -2.2, i / (n - 1))), ring1 = (z, d = 0) => { const k = (z + 3.86) / 1.66, w = mix(0.545, 0.72, k) - d, h = mix(2.2, 2.3, k) - d, c = 0.13; return [[0.006, h], [w * 0.4, h - 0.012], [w - c * 1.1, h - 0.04], [w - c * 0.42, h - 0.085], [w - c * 0.1, h - 0.16], [w, h - 0.26], [w + 0.006, 1.85], [w + 0.01, 1.6]].map(([x, y]) => [x, y, z]); };
  sheet(M.paint, zs.map(z => ring1(z)), { from: [0, 1.5, -3] }); sheet(M.trim, zs.map(z => ring1(z, 0.02)), { from: [0, 1.5, -3], inside: true }); for (const z of [-3.86, -2.2]) sheet(M.copper, [ring1(z), ring1(z, 0.02)], { from: [0, 1.5, z < -3 ? -2 : -4] });
  const at = (z) => mix(0.545, 0.72, (z + 3.86) / 1.66) + 0.012, tz = (a, b, y, w, mm) => bar(mm, [at(a), y, a], [at(b), y, b], 0.012, w, { bev: 0, up: [1, 0, 0] }); tz(-3.85, -2.21, LINE, 0.045, M.copper); tz(-3.85, -2.21, LINE - 0.06, 0.012, M.copper);
  for (let i = 0; i < 8; i++) { const z = -3.3 + i * 0.1; bar(M.black, [at(z), 1.9, z], [at(z), 2.02, z], 0.014, 0.045, { bev: 0 }); bar(M.copper, [at(z) + 0.004, 1.9, z + 0.022], [at(z) + 0.004, 2.02, z + 0.022], 0.014, 0.008, { bev: 0 }); }
  box(M.copper, 0.022, 2.262, -3.03, 0.03, 0.02, 1.62, { rx: -0.06 }); box(M.chrome, at(-2.5) + 0.01, 1.95, -2.34, 0.03, 0.06, 0.09, B);
});
const big = (n, k, at) => { for (const q of n.children) q.geometry.translate(-at[0], -at[1], -at[2]).scale(k, k, k).translate(...at); };
big(add("Hand", () => {      // a fist, closed: knuckles at the front (-Z), its back up
  const x = 0.44, y = 1.25, w = -3.05; rod(M.plate, [x, y, w + 0.5], [x, y, w - 0.08], 0.16, { n: 24 }); ring(M.copper, x, y, w - 0.04, 0.17, 0.03, { n: 28 }); box(M.frame, x, y + 0.02, w - 0.26, 0.5, 0.36, 0.34, { b: 0.06, seg: 2 }); extrude(M.paint, fillet([[x - 0.2, w - 0.42], [x + 0.2, w - 0.42], [x + 0.17, w - 0.12], [x - 0.17, w - 0.12]], 0.04, 2), 0.05, { plane: "xz", at: y + 0.19, bevel: 0.018 });
  for (let i = 0; i < 4; i++) { const k = x - 0.195 + i * 0.13, l = i === 0 || i === 3 ? 0.02 : 0; box(M.plate, k, y + 0.06, w - 0.5 + l, 0.115, 0.22, 0.22, { b: 0.035, seg: 2 }); disc(M.copper, k, y + 0.15, w - 0.44 + l, 0.06, 0.118, { axis: "x", n: 18 }); box(M.plate, k, y - 0.14, w - 0.47 + l, 0.11, 0.2, 0.17, { b: 0.035, seg: 2 }); box(M.frame, k, y - 0.22, w - 0.31 + l, 0.105, 0.11, 0.22, { b: 0.03, seg: 2 }); }
  box(M.plate, x - 0.3, y - 0.05, w - 0.25, 0.13, 0.16, 0.28, { b: 0.04, seg: 2, ry: 0.2 }); box(M.plate, x - 0.22, y - 0.2, w - 0.4, 0.28, 0.12, 0.12, { b: 0.035, seg: 2, ry: 0.35 }); disc(M.copper, x - 0.31, y - 0.06, w - 0.4, 0.06, 0.15, { axis: "y", n: 18 });
}), 1.35, [0.44, 1.25, -3.05]);
const bump = (x0, x1) => { const z = -4.4; extrude(M.paint, fillet([[z - 0.09, 0.5], [z + 0.07, 0.46], [z + 0.07, 0.86], [z - 0.06, 0.86], [z - 0.12, 0.76], [z - 0.12, 0.58]], 0.02, 2), x1 - x0, { plane: "zy", at: x0, bevel: 0.016 }); box(M.copper, (x0 + x1) / 2, 0.855, z - 0.01, x1 - x0 - 0.03, 0.03, 0.13, B); box(M.copper, (x0 + x1) / 2, 0.5, z - 0.085, x1 - x0 - 0.03, 0.028, 0.02, { ...B }); };
add("Knuckle", () => { for (const k of [0.66]) box(M.frame, k, 0.72, -4.2, 0.09, 0.14, 0.34, B); bump(0.56, 1.27); for (const k of [0.68, 0.8, 0.92, 1.04, 1.16]) { extrude(M.copper, rect(k, 0.67, 0.085, 0.14, 0.02, 2), 0.06, { at: -4.575, bevel: 0.018 }); } });
add("Belt", () => { bump(-0.55, 0.55); extrude(M.copper, fillet([[-0.36, 0.53], [0.36, 0.53], [0.42, 0.67], [0.36, 0.81], [-0.36, 0.81], [-0.42, 0.67]], 0.03, 3), 0.04, { at: -4.555, bevel: 0.012 }); box(M.trim, 0, 0.67, -4.557, 0.64, 0.18, 0.014, B); letters(M.copper, "FORGED", [0, 0.67, -4.566], { size: 0.1, depth: 0.012, right: [-1, 0, 0], gapX: 0.016 }); });
add("Canister", () => {      // the air cleaner on the cowl: the robot's arm cannon is in the right one
  const x = 1.17, z = -2.28; lathe(M.copper, [[0, 1.53], [0.1, 1.53], [0.17, 1.55], [0.19, 1.59], [0.19, 2.29], [0.17, 2.33], [0.1, 2.35], [0, 2.35]], { axis: "y", x, z, n: 40 }); for (const y of [1.66, 1.95, 2.22]) lathe(M.frame, [[0.191, y - 0.022], [0.2, y - 0.018], [0.2, y + 0.018], [0.191, y + 0.022]], { axis: "y", x, z, n: 40 });
  lathe(M.black, [[0, 2.36], [0.14, 2.36], [0.14, 2.345]], { axis: "y", x, z, n: 32 }); ring(M.aged, x, 2.35, z, 0.145, 0.018, { axis: "y", n: 32 }); box(M.frame, x - 0.17, 1.95, z + 0.02, 0.14, 0.5, 0.16, B);
});
add("Barrel", () => { const x = 1.17, z = -2.28, a = 1.62; lathe(M.plate, [[0, a], [0.13, a], [0.13, a + 0.34], [0.1, a + 0.36], [0.1, a + 0.56], [0.125, a + 0.58], [0.125, a + 0.7], [0.085, a + 0.7], [0.085, a + 0.5], [0, a + 0.5]], { axis: "y", x, z, n: 32 }); for (const y of [0.4, 0.46, 0.52]) ring(M.copper, x, a + y, z, 0.104, 0.012, { axis: "y", n: 28 }); disc(M.forge, x, a + 0.52, z, 0.084, 0.03, { axis: "y", n: 24 }); });
add("Stack", () => {      // an exhaust stack in its pierced shield
  const x = 1.13, z = -0.6; rod(M.chrome, [x, 0.95, z], [x, 3.62, z], 0.075, { n: 24 }); tube(M.chrome, [[x, 3.6, z], [x, 3.74, z + 0.02], [x + 0.01, 3.85, z + 0.1]], 0.075, { n: 24, seg: 12 }); lathe(M.copper, [[0.1, 1.3], [0.112, 1.31], [0.112, 2.89], [0.1, 2.9]], { axis: "y", x, z, n: 32 });
  for (let i = 0; i < 11; i++) for (let k = 0; k < 8; k++) { const a = k * PI / 4 + (i % 2) * PI / 8; disc(M.black, x + sin(a) * 0.1125, 1.44 + i * 0.132, z + cos(a) * 0.1125, 0.02, 0.004, { axis: Math.abs(sin(a)) > 0.72 ? "x" : "z", n: 8 }); } rod(M.frame, [x, 0.9, z], [x, 1.1, z], 0.1, { n: 20 });
});

// ---- the chest and the head ------------------------------------------------------------------------------------------------------
add("Nose", () => {
  const z = -4.3, shell = fillet([[-0.47, 0.96], [0.47, 0.96], [0.56, 1.14], [0.56, 2.06], [0.4, 2.24], [-0.4, 2.24], [-0.56, 2.06], [-0.56, 1.14]], 0.05, 4), k = (o, s) => o.map(([x, y]) => [x * s, 1.6 + (y - 1.6) * s]);
  extrude(M.copper, shell, 0.46, { at: z, bevel: 0.035, bs: 3, holes: [k(shell, 0.86).reverse()] }); extrude(M.black, k(shell, 0.87), 0.05, { at: z + 0.14 });
  // thirteen upright bars, each a little proud of the last toward the middle, and a hammered bar across
  for (let i = -6; i <= 6; i++) { const x = i * 0.07, h = 1.06 - Math.max(0, Math.abs(i) - 4) * 0.1; extrude(M.copper, [[x - 0.018, z + 0.1], [x - 0.007, z + 0.03 - (6 - Math.abs(i)) * 0.006], [x + 0.007, z + 0.03 - (6 - Math.abs(i)) * 0.006], [x + 0.018, z + 0.1]], h, { plane: "xz", at: 1.6 - h / 2 }); }
  extrude(M.paint, fillet([[-0.47, 1.52], [0.47, 1.52], [0.47, 1.68], [-0.47, 1.68]], 0.03, 2), 0.07, { at: z - 0.05, bevel: 0.02 }); extrude(M.copper, [[-0.15, 1.655], [0.1, 1.655], [0.17, 1.63], [0.07, 1.61], [0.045, 1.575], [0.09, 1.545], [-0.1, 1.545], [-0.055, 1.575], [-0.07, 1.615], [-0.15, 1.62]].map(([x, y]) => [-x, y]), 0.02, { at: z - 0.068, bevel: 0.005 });
  // the front of each fender, with its lamps
  for (const s of [-1, 1]) {
    const side = (a, b) => s > 0 ? a : -a - b; press(M.paint, fillet([[-3.86, 0.92], [-3.86, 1.615], [-4.06, 1.56, 0.14], [-4.27, 1.4, 0.16], [-4.3, 1.1, 0.08], [-4.2, 0.92, 0.05]], 0.01, 8), 0.68, { plane: "zy", at: side(0.57, 0.68), bevel: 0.06, bs: 5 });
    extrude(M.copper, rect(s * 0.91, 1.2, 0.46, 0.3, 0.06, 4), 0.06, { at: z - 0.045, bevel: 0.015 }); box(M.trim, s * 0.91, 1.2, z - 0.045, 0.4, 0.24, 0.02, B); for (const q of [-0.1, 0.1]) lampRect(s * 0.91 + q, 1.2, z - 0.06, 0.165, 0.18, { two: false, bezel: M.chrome }); box(M.marker, s * 1.19, 1.3, z + 0.0, 0.08, 0.12, 0.05, B2);
    box(M.copper, s * 0.9, 0.98, z + 0.02, 0.56, 0.022, 0.05, B);
  }
  box(M.paint, 0, 2.18, z + 0.28, 0.7, 0.08, 0.3, B2); extrude(M.copper, [[-4.3, 2.235], [-3.98, 2.235], [-3.98, 2.25], [-4.06, 2.275], [-4.07, 2.3], [-3.98, 2.335], [-3.98, 2.355], [-4.2, 2.355], [-4.33, 2.33], [-4.2, 2.3], [-4.19, 2.275], [-4.3, 2.25]], 0.07, { plane: "zy", at: -0.035, bevel: 0.01 });      // an anvil on the hood
});
big(add("Head", () => {      // a smith's mask, not a face: a tapered shield with one lit slot, and the truck's five lamps across the forehead that slopes back from it
  const y = 1.95, z = -1.3, P = (o) => o.map(([x, v]) => [x, v + y]), side = (o) => o.map(([a, v]) => [z + a, y + v]); rod(M.plate, [0, y - 0.2, z + 0.04], [0, y + 0.2, z + 0.04], 0.2, { n: 24 }); for (const q of [0, 0.07, 0.14]) ring(M.aged, 0, y + q, z + 0.04, 0.205, 0.022, { axis: "y", n: 28 });
  // the skull: one slab from the side, narrower plates at either hand
  press(M.slate, fillet(side([[-0.24, 0.16], [0.16, 0.16], [0.31, 0.34], [0.33, 0.74], [0.16, 0.95], [-0.12, 0.97], [-0.31, 0.68]]), 0.05, 4), 0.56, { plane: "zy", at: -0.28, bevel: 0.05 });
  for (const s of [-1, 1]) { extrude(M.paint, fillet(side([[-0.3, 0.4], [0.05, 0.2], [0.2, 0.34], [0.22, 0.72], [-0.02, 0.84], [-0.28, 0.64]]), 0.04, 3), 0.06, { plane: "zy", at: s > 0 ? 0.28 : -0.34, bevel: 0.018 }); disc(M.copper, s * 0.345, y + 0.6, z - 0.12, 0.06, 0.05, { axis: "x", n: 28 }); disc(M.frame, s * 0.375, y + 0.6, z - 0.12, 0.028, 0.03, { axis: "x", n: 6 }); }
  const mask = [[-0.3, 0.68], [0.3, 0.68], [0.33, 0.52], [0.29, 0.3], [0.15, 0.04], [-0.15, 0.04], [-0.29, 0.3], [-0.33, 0.52]], slot = [[-0.255, 0.585], [0.255, 0.585], [0.245, 0.475], [-0.245, 0.475]];
  const plateOf = (mm, o, d, dz, holes) => extrude(mm, P(fillet(o, 0.025, 2)), d, { at: z - 0.4 + dz, bevel: 0.014, holes: (holes || []).map(h => P(h).reverse()) });
  plateOf(M.paint, mask, 0.13, 0, [slot]); plateOf(M.copper, mask.map(([a, b]) => [a * 1.06, 0.4 + (b - 0.4) * 1.04]), 0.06, 0.08, [slot]); box(M.forge, 0, y + 0.53, z - 0.315, 0.56, 0.14, 0.02); extrude(M.copper, P(fillet([[-0.285, 0.612], [0.285, 0.612], [0.272, 0.448], [-0.272, 0.448]], 0.02, 2)), 0.03, { at: z - 0.418, bevel: 0.008, holes: [P(slot).reverse()] });
  extrude(M.copper, P([[-0.16, 0.13], [0.16, 0.13], [0.13, 0.06], [-0.13, 0.06]]), 0.05, { at: z - 0.425, bevel: 0.012 }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(M.black, s * (0.16 - i * 0.014), y + 0.36 - i * 0.062, z - 0.402, 0.15 - i * 0.022, 0.026, 0.012, { rz: s * 0.22 });
  // the forehead: a plate that leans back from the mask, its five lamps, and a copper ridge from the brow over the crown
  const a = Math.atan2(0.2, 0.29), brow = (mm, w, h, d, u, out, x = 0) => box(mm, x, y + 0.68 + cos(a) * u + sin(a) * out, z - 0.385 + sin(a) * u - cos(a) * out, w, h, d, { b: 0.014, rx: a }); brow(M.copper, 0.66, 0.045, 0.1, 0.0, 0.0); brow(M.paint, 0.6, 0.3, 0.07, 0.17, 0.0); for (const x of [-0.22, -0.11, 0, 0.11, 0.22]) brow(M.marker, 0.07, 0.045, 0.02, 0.1, 0.042, x);
  for (let i = 0; i < 4; i++) box(M.trim, 0, y + 0.95 - i * 0.012, z - 0.06 + i * 0.075, 0.4, 0.04, 0.035, B);
}), 1.16, [0, 1.95, -1.3]);

if (!process.env.DRAFT) bakeTree(root, { reach: 0.22, strength: 0.7 });
const out = process.env.OUT || fileURLToPath(new URL("../../../client/games/rig-hero/models/coppersmith.glb", import.meta.url)); fs.writeFileSync(out, pack(Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))));
let tris = 0; root.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); console.log("coppersmith", fs.statSync(out).size + " bytes", Math.round(tris) + " triangles drawn once");
