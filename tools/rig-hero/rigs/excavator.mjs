// The excavator (the owner, 2026-12-28). node tools/rig-hero/rigs/excavator.mjs   Our own machine, drawn from nothing but how such machines are built.
// Metres, Y up, nose toward -Z, ground Y = 0. What moves (js/digger-model.js): House (about the middle of its ring) > Boom > Stick > Bucket, each with its
// origin on its pin and lying along -Z, and the rams (B a barrel, R its rod): Lift, Crowd, Curl. The lengths are ARM's in js/diggers.js.
import { machine, B } from "../crawler.mjs";
import { seq, fillet } from "../detail.mjs";
import { ARM } from "../../../client/games/rig-hero/js/diggers.js";
const G = machine("excavator"), { rig, M, A, D, box, disc, ring, rod, tube, extrude, bolts, stripes, half } = G, { PI, sin, cos } = Math, ROOF = rig.roof;
function under() {
  G.frames(); box(M.dark, 0, 0.86, 0, 1.7, 0.42, 1.7, { b: 0.06 }); for (const s of [-1, 1]) for (const e of [-1, 1]) box(M.paint, s * 0.8, 0.86, e * 0.9, 1.0, 0.34, 0.42, { b: 0.05, ry: s * e * 0.42 });
  disc(M.dark, 0, 1.12, 0, 0.92, 0.16, { axis: "y", n: 52 }); ring(M.steel, 0, 1.2, 0, 0.86, 0.045, { axis: "y", n: 60, k: 6 }); for (const s of [-1, 1]) { box(M.dark, s * (half + 0.36), 0.62, 0.3, 0.12, 0.04, 0.5, B); }
}
function house() {
  const y = 1.24, w = 1.66;
  // the turntable's deck, and the counterweight round the back
  extrude(M.dark, fillet([[-w, -1.35], [w, -1.35], [w, 2.0], [-w, 2.0]], 0.12, 3), 0.2, { plane: "xz", at: y, bevel: 0.01 });
  const cw = seq(13, i => { const a = PI * i / 12; return [cos(a) * w, 1.95 + sin(a) * 0.95]; }); extrude(M.paint, [[-w, 1.75], [w, 1.75], ...cw], 1.05, { plane: "xz", at: y + 0.02, bevel: 0.06, bs: 3 }); 
  for (const [yy, h] of [[y + 0.2, 0.09]]) for (let i = 1; i < 12; i++) { const a = PI * (i + 0.0) / 12; box(i % 2 ? M.white : M.trim, cos(a) * (w + 0.065), yy, 1.95 + sin(a) * 1.02, 0.36, h, 0.014, { ry: PI / 2 - a }); }
  // the engine's house, its doors and louvres
  box(M.paint, 0, y + 0.86, 1.1, w * 2 - 0.02, 1.3, 1.5, { b: 0.07 }); box(M.deck, 0, y + 1.52, 1.1, w * 2 - 0.3, 0.03, 1.3, B);
  for (const s of [-1, 1]) for (const z of [0.72, 1.44]) { box(M.paint, s * w, y + 0.86, z, 0.035, 1.04, 0.66, B); for (let i = 0; i < 7; i++) box(M.black, s * (w + 0.02), y + 0.62 + i * 0.09, z, 0.012, 0.035, 0.46); box(M.dark, s * (w + 0.025), y + 1.28, z + 0.2, 0.03, 0.05, 0.14, B); }
  for (let i = 0; i < 9; i++) box(M.black, -0.4 + 0, y + 1.545, 0.62 + i * 0.11, 1.4, 0.014, 0.05); rod(M.dark, [0.95, y + 1.5, 1.35], [0.95, y + 2.05, 1.35], 0.085, { n: 18 }); rod(M.trim, [0.95, y + 2.02, 1.35], [0.95, y + 2.18, 1.42], 0.075, { n: 16 });
  tube(M.dark, [[-1.5, y + 1.5, 0.45], [-1.5, y + 1.95, 0.45], [-1.5, y + 1.95, 1.8], [-1.5, y + 1.5, 1.8]], 0.02, { n: 8 }); tube(M.dark, [[1.5, y + 1.5, 0.45], [1.5, y + 1.95, 0.45], [1.5, y + 1.95, 1.8], [1.5, y + 1.5, 1.8]], 0.02, { n: 8 });
  // right side: tank and steps up; left: the cab
  box(M.paint, 1.18, y + 0.68, -0.32, 0.92, 0.95, 1.3, { b: 0.06 }); box(M.paint, 1.18, y + 0.46, -1.08, 0.92, 0.5, 0.32, { b: 0.05 }); for (let i = 0; i < 2; i++) box(M.deck, 1.18, y + 0.73 + i * 0.44, -1.08 + i * 0.34, 0.8, 0.02, 0.26, B); disc(M.dark, 1.2, y + 1.18, -0.05, 0.12, 0.05, { axis: "y", n: 20 });
  const cx = -1.16, cw2 = 0.49, z0 = -1.5, z1 = 0.3, cy = y + 0.2, top = ROOF - 0.08;
  extrude(M.paint, [[z0 + 0.12, cy], [z1, cy], [z1, top], [z0 + 0.36, top], [z0, 2.5], [z0, cy + 0.3]], cw2 * 2, { plane: "zy", at: cx - cw2, bevel: 0.04, bs: 2 }); box(M.paint, cx, ROOF - 0.04, (z0 + z1) / 2 + 0.12, cw2 * 2 + 0.1, 0.1, z1 - z0 - 0.1, { b: 0.03 });
  { const a = Math.atan2(0.36, top - 2.5); box(M.pane, cx, 2.96, z0 + 0.13, cw2 * 1.7, 0.86, 0.03, { rx: a }); for (let i = 0; i < 4; i++) box(M.dark, cx, 2.62 + i * 0.23, z0 - 0.03 + i * 0.094, cw2 * 1.86, 0.03, 0.03, { rx: a, b: 0.006, seg: 1 }); for (const e of [-1, 0, 1]) rod(M.dark, [cx + e * cw2 * 0.86, 2.5, z0 - 0.05], [cx + e * cw2 * 0.86, top, z0 + 0.31], 0.018, { n: 8 }); box(M.pane, cx, 2.12, z0 - 0.045, cw2 * 1.7, 0.6, 0.02); }
  for (const s of [-1, 1]) { const x = cx + s * (cw2 + 0.042); box(M.trim, x, 2.86, -0.42, 0.02, 0.92, 1.0, B); box(M.pane, x + s * 0.012, 2.86, -0.42, 0.02, 0.8, 0.88); } box(M.dark, cx - cw2 - 0.08, 2.2, 0.0, 0.05, 0.05, 0.22, B); box(M.trim, cx - cw2 - 0.045, 2.38, 0.17, 0.02, 1.8, 0.03);
  for (const x of [cx - 0.32, cx + 0.32]) { box(M.trim, x, ROOF + 0.07, z0 + 0.42, 0.22, 0.14, 0.1, B); box(M.day, x, ROOF + 0.07, z0 + 0.365, 0.17, 0.1, 0.012); } disc(M.trim, cx, ROOF + 0.03, 0.05, 0.08, 0.05, { axis: "y", n: 18 }); disc(M.beacon, cx, ROOF + 0.11, 0.05, 0.068, 0.12, { axis: "y", n: 18, r2: 0.05 });
  box(M.trim, 1.2, y + 1.2, -0.92, 0.24, 0.16, 0.1, B); box(M.day, 1.2, y + 1.2, -0.975, 0.18, 0.11, 0.012); for (const s of [-1, 1]) { box(M.trim, s * 0.9, y + 0.86, 2.95, 0.24, 0.12, 0.1, B); box(M.tail, s * 0.9, y + 0.86, 3.005, 0.18, 0.08, 0.012); }
  // the boom's foot: two cheeks of plate, and the lift rams' lugs before them
  for (const s of [-1, 1]) { extrude(M.paint, fillet([[-ARM.foot[0] - 0.32, y + 0.1], [0.35, y + 0.1], [0.2, y + 0.75], [-ARM.foot[0] + 0.12, ARM.foot[1] + 0.24], [-ARM.foot[0] - 0.24, ARM.foot[1] + 0.1]], 0.06, 3), 0.09, { plane: "zy", at: s * 0.42 - 0.045, bevel: 0.012, bs: 1 }); disc(M.steel, s * 0.48, ARM.foot[1], -ARM.foot[0], 0.13, 0.05, { axis: "x", n: 22, two: true }); box(M.dark, s * 0.32, y + 0.22, -1.32, 0.2, 0.3, 0.26, { b: 0.03 }); }
}
// the boom, bent in the middle; its foot at the origin, the stick's pin at -ARM.boom
const L1 = ARM.boom, L2 = ARM.stick, L3 = ARM.tip;
function boom() {
  const pts = fillet([[0.24, -0.16], [0.24, 0.18], [-2.4, 1.32], [-2.95, 1.34], [-L1 - 0.12, 0.2], [-L1 - 0.16, -0.12], [-L1 + 0.12, -0.2], [-2.95, 0.55], [-2.3, 0.55]], 0.12, 4);
  extrude(M.paint, pts, 0.56, { plane: "zy", at: -0.28, bevel: 0.025, bs: 2 }); for (const s of [-1, 1]) { disc(M.steel, s * 0.32, 0, 0, 0.12, 0.1, { axis: "x", n: 20, two: true }); disc(M.steel, s * 0.32, 0, -L1, 0.12, 0.12, { axis: "x", n: 20, two: true }); disc(M.steel, s * 0.32, 0.82, -2.5, 0.13, 0.12, { axis: "x", n: 20, two: true }); }
  for (const s of [-1, 1]) extrude(M.paint, fillet([[-2.25, 1.2], [-1.95, 1.62], [-1.78, 1.62], [-1.7, 1.0]], 0.05, 3), 0.06, { plane: "zy", at: s * 0.15 - 0.03, bevel: 0.008, bs: 1 });
  for (const x of [-0.12, 0, 0.12]) tube(M.black, [[x, 0.3, 0.1], [x, 1.38, -2.3], [x, 1.42, -2.95], [x, 0.36, -L1 + 0.25]], 0.022, { n: 7, seg: 26 }); box(M.trim, 0.36, 0.95, -2.95, 0.18, 0.16, 0.14, B); box(M.work, 0.36, 0.95, -3.03, 0.14, 0.11, 0.012);
}
function stick() {
  extrude(M.paint, fillet([[0.95, 0.42], [0.86, 0.62], [-0.3, 0.42], [-L2 - 0.1, 0.13], [-L2 - 0.1, -0.13], [-0.2, -0.2], [0.18, -0.2]], 0.07, 3), 0.42, { plane: "zy", at: -0.21, bevel: 0.02, bs: 2 }); disc(M.steel, 0, 0, 0, 0.13, 0.62, { axis: "x", n: 22 }); disc(M.steel, 0, 0, -L2, 0.1, 0.56, { axis: "x", n: 20 }); disc(M.steel, 0, 0.48, 0.82, 0.09, 0.5, { axis: "x", n: 18 });
  for (const s of [-1, 1]) extrude(M.paint, fillet([[0.1, 0.38], [0.0, 0.78], [-0.2, 0.78], [-0.42, 0.36]], 0.05, 3), 0.05, { plane: "zy", at: s * 0.14 - 0.025, bevel: 0.006, bs: 1 });
}
// the bucket: its pin at the origin, its teeth at -ARM.tip, its mouth on the -y side
function bucket() {
  const w = ARM.wide / 2, out = [[0.12, 0.16], [-0.02, 0.62], [-0.32, 0.98], [-0.78, 1.06], [-1.18, 0.78], [-1.42, 0.3], [-L3 + 0.1, 0.0]], inn = out.map(([z, y], i) => [z * 0.93 - 0.05, y * 0.92 - 0.01]);
  extrude(M.dark, [...out, ...inn.slice().reverse()], w * 2, { plane: "zy", at: -w, bevel: 0.008, bs: 1 }); for (const s of [-1, 1]) { extrude(M.dark, [...out, [-L3 + 0.16, -0.1], [-0.35, -0.12], [0.1, 0.02]], 0.05, { plane: "zy", at: s * w - 0.025, bevel: 0.008, bs: 1 }); box(M.worn, s * (w + 0.03), 0.3, -1.36, 0.03, 0.5, 0.18, { rx: 0.3, b: 0.006, seg: 1 }); }
  box(M.worn, 0, 0.03, -L3 + 0.13, w * 2 + 0.06, 0.06, 0.16, B); for (let i = 0; i < 5; i++) { const x = -w + 0.1 + i * (w * 2 - 0.2) / 4; extrude(M.worn, [[-L3 + 0.2, 0.09], [-L3 + 0.2, -0.05], [-L3 - 0.12, -0.02], [-L3 - 0.12, 0.01]], 0.13, { plane: "zy", at: x - 0.065, bevel: 0.01, bs: 1 }); }
  for (const x of [-0.55, 0, 0.55]) extrude(M.steel, [...out.slice(1, 6), ...out.slice(1, 6).reverse().map(([z, y]) => [z * 1.03 - 0.005, y * 1.05])], 0.09, { plane: "zy", at: x - 0.045, bs: 1 });
  for (const s of [-1, 1]) extrude(M.dark, fillet([[0.16, -0.12], [0.2, 0.16], [0.1, 0.62], [-0.18, 0.7], [-0.3, 0.3], [-0.16, -0.14]], 0.05, 3), 0.07, { plane: "zy", at: s * 0.3 - 0.035, bevel: 0.01, bs: 1 }); disc(M.steel, 0, 0, 0, 0.1, 0.74, { axis: "x", n: 20 }); disc(M.steel, 0, 0.52, 0.02, 0.08, 0.7, { axis: "x", n: 18 });
}
G.add("Body", under); const H = G.add("House", house), b = G.add("Boom", boom, H, [0, ARM.foot[1], -ARM.foot[0]]), s = G.add("Stick", stick, b, [0, 0, -L1]); G.add("Bucket", bucket, s, [0, 0, -L2]);
G.add("LiftB", G.barrel(1.5, 0.12, [-0.4, 0.4])); G.add("LiftR", G.piston(1.7, 0.07, [-0.4, 0.4])); G.add("CrowdB", G.barrel(2.45, 0.12, [0])); G.add("CrowdR", G.piston(2.4, 0.07, [0])); G.add("CurlB", G.barrel(1.6, 0.1, [0])); G.add("CurlR", G.piston(1.75, 0.06, [0]));
await G.save();
