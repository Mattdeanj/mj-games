// What the bulldozer and the excavator have in common (tools/rig-hero/rigs/bulldozer.mjs, excavator.mjs): their tracks, their hydraulic
// rams and how a file is written. The parts have the names js/tank-model.js and js/digger-model.js look for.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { studio, bakeTree, pack, seq } from "./detail.mjs";
const { PI, sin, cos } = Math;
export const B = { b: 0.012, seg: 1 };
export function machine(id) {
  const m = (mat, name, color, rough, metal = 0.05, extra = {}) => mat(name, color, metal, rough, extra);
  const S = studio(id, { mats: (mat, led) => ({
    paint: m(mat, "Paint", 0xd8951c, 0.5, 0.12, { clearcoat: 0.35, clearcoatRoughness: 0.4 }), dark: m(mat, "Dark", 0x34363a, 0.62, 0.35), link: m(mat, "Link", 0x4d4844, 0.55, 0.6), worn: m(mat, "Worn", 0x9a9690, 0.36, 0.85), deck: m(mat, "Deck", 0x26272a, 0.9, 0.15),
    pane: mat("Pane", 0x1a2a30, 0.45, 0.07, { clearcoat: 1, clearcoatRoughness: 0.04 }), white: m(mat, "White", 0xe6e2d6, 0.7, 0), work: led("Work", 0xfff1d0, 1.6, 0xfff8ea), beacon: led("Amber", 0xff8a10, 1.4),
  }) });
  const { rig, M, r, box, disc, ring, rod, lathe, extrude, put, flush, node } = S, K = rig.tracks, linkT = 0.07;
  const bolts = (list, rad = 0.022, axis = "y") => { for (const [x, y, z] of list) disc(M.dark, x, y, z, rad, 0.018, { axis, n: 6, two: true }); };
  // hazard stripes along x, from x0 to x1
  const stripes = (x0, x1, y, z, h, o = {}) => { const n = Math.max(2, Math.round((x1 - x0) / (h * 0.9))), w = (x1 - x0) / n; for (let i = 0; i < n; i++) box(i % 2 ? M.white : M.trim, x0 + w * (i + 0.5), y, z, w * 1.0, h, 0.012, o); };
  const parts = {
    Roller() { const R = r - linkT; lathe(M.dark, [[0, 0.24], [0.09, 0.24], [0.1, 0.2], [R + 0.035, 0.2], [R + 0.035, 0.165], [R, 0.155], [R, 0.05], [R * 0.72, 0.04], [R * 0.72, -0.04], [R, -0.05], [R, -0.155], [R + 0.035, -0.165], [R + 0.035, -0.2], [0, -0.2]], { n: 30 }); for (let i = 0; i < 6; i++) disc(M.steel, 0.245, 0.06 * cos(i * PI / 3), 0.06 * sin(i * PI / 3), 0.012, 0.02, { axis: "x", n: 6 }); },
    Idler() { const R = K.front[2] - linkT; lathe(M.dark, [[0, 0.2], [0.13, 0.2], [0.15, 0.13], [R - 0.12, 0.05], [R - 0.05, 0.13], [R, 0.13], [R, 0.05], [R + 0.03, 0.045], [R + 0.03, -0.045], [R, -0.05], [R, -0.13], [R - 0.05, -0.13], [R - 0.12, -0.05], [0.15, -0.13], [0, -0.13]], { n: 40 }); disc(M.paint, 0.2, 0, 0, 0.1, 0.03, { axis: "x", n: 20 }); },
    Sprocket() { const R = K.rear[2] - linkT * 0.5, n = 11, pts = []; for (let i = 0; i < n; i++) for (const [t, q] of [[-0.34, 0.84], [-0.13, 1], [0.13, 1], [0.34, 0.84]]) { const a = (i + t) * 2 * PI / n; pts.push([R * q * cos(a), R * q * sin(a)]); }
      extrude(M.link, pts, 0.09, { plane: "zy", at: -0.045, bevel: 0.008, bs: 1 }); lathe(M.paint, [[0, 0.3], [0.14, 0.3], [0.2, 0.27], [0.26, 0.17], [0.27, 0.05], [0.27, -0.1], [0, -0.1]], { n: 36 }); for (let i = 0; i < 10; i++) disc(M.steel, 0.2, 0.235 * cos(i * PI / 5), 0.235 * sin(i * PI / 5), 0.016, 0.05, { axis: "x", n: 6 }); disc(M.dark, 0.305, 0, 0, 0.07, 0.02, { axis: "x", n: 16 }); },
    // one shoe: its plate on the ground side with a tall rib across, the two rails of the chain above (y up is toward the rollers)
    Link() { const p = K.pitch, w = K.w; box(M.link, 0, -0.018, 0, w, 0.024, p * 0.95, { b: 0.005, seg: 1 }); put(M.worn, S.block(w, 0.05, 0.05, 0.5).rotateX(PI), 0, -0.05, -p * 0.36); for (const s of [-1, 1]) { box(M.link, s * 0.105, 0.03, 0, 0.045, 0.085, p * 0.86, { b: 0.01, seg: 1 }); for (const z of [-0.2, 0.2]) disc(M.steel, s * 0.2, -0.002, z * p, 0.016, 0.02, { axis: "y", n: 6 }); } disc(M.steel, 0, 0.03, p * 0.42, 0.026, 0.28, { axis: "x", n: 10 }); },
  };
  // The frame each track runs on: a deep beam between the end wheels, guards over the rollers, the idler's fork.
  const frames = () => { const A = S.A, D = S.D; for (const s of [-1, 1]) { const x = s * rig.track / 2, y = Math.max(r + 0.2, (K.front[1] + r) / 2 + 0.13); box(M.paint, x, y + 0.08, (A + D) / 2, 0.4, 0.3, D - A + 0.35, { b: 0.03 }); box(M.dark, x, y - 0.11, (A + D) / 2, 0.44, 0.08, D - A + 0.1, B); for (const e of [-1, 1]) box(M.dark, x + e * 0.2, K.front[1], A - K.front[0] + 0.28, 0.05, 0.16, 0.72, B); for (const [z, ty] of K.top) { rod(M.dark, [x, y + 0.2, z], [x, ty, z], 0.05, { n: 10 }); disc(M.dark, x, ty, z, 0.1, 0.36, { axis: "x", n: 18, two: true }); } bolts(seq(8, i => [x + s * 0.205, y + 0.12, A + 0.2 + i * (D - A - 0.4) / 7]), 0.02, "x"); } };
  // A hydraulic ram lying along -z from the origin: the barrel `L` long, and in a node of its own the rod, whose eye is at the origin and which runs back (+z).
  const barrel = (L, R, xs) => () => { for (const x of xs) { rod(M.dark, [x, 0, 0.02], [x, 0, -L], R, { n: 16 }); disc(M.steel, x, 0, -L - 0.02, R * 1.12, 0.09, { n: 18, two: true }); disc(M.steel, x, 0, 0, R * 1.15, R * 1.7, { axis: "x", n: 16, two: true }); rod(M.steel, [x + R * 0.7, R * 0.9, -0.1], [x + R * 0.7, R * 0.9, -L * 0.94], 0.014, { n: 6 }); } };
  const piston = (L, R, xs) => () => { for (const x of xs) { rod(M.chrome, [x, 0, 0], [x, 0, L], R, { n: 14 }); disc(M.steel, x, 0, 0, R * 1.9, R * 3, { axis: "x", n: 16, two: true }); } };
  const root = node(rig.id), add = (name, draw, parent = root, at = [0, 0, 0]) => { const n = node(name); draw(); flush(n); n.position.set(...at); parent.add(n); return n; };
  const save = async () => {
    for (const k in parts) add(k, parts[k]); if (!process.env.DRAFT) bakeTree(root, { reach: 0.24, strength: 0.72 });
    const out = fileURLToPath(new URL("../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url)); fs.writeFileSync(out, pack(Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))));
    let tris = 0; root.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); console.log(rig.id, fs.statSync(out).size + " bytes", Math.round(tris) + " triangles");
  };
  return { ...S, S, K, bolts, stripes, frames, barrel, piston, root, add, save, half: rig.track / 2 };
}
