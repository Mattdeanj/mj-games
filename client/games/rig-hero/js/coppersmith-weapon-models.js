// What the Coppersmith's weapons look like: every plate, edge and flame of them, made here from SHAPE and LOOK (js/coppersmith-weapons.js) and put where js/coppersmith-attachments.js
// has the mounts. Nothing here hits anybody, and nothing here knows a damage number: the whole file may be thrown away and replaced (docs/coppersmith-reskin.md says how).
//
// Each weapon is a few stiff pieces. A piece is a "bone": all pieces of a weapon are one mesh of metal and one of light, so a weapon is two draws however many pieces it has. Every
// Coppersmith in a game shares the same geometry. A weapon's own axes: +Y its tip, +X its edge, its origin where the hand or the mount holds it.
//   WEAPONS[id] = { pieces: [names], build(S: metal, G: light), pose(put, T, o) }      o: 0 put away to 1 out. put(name, x, y, z, rx, ry, rz, scale): that piece on its weapon's axes; put.at(mount, hand): on which mount.
import * as THREE from "../vendor/three.module.min.js";
import { SHAPE, LOOK, FIT, SHIELD } from "./coppersmith-weapons.js";
import { ATTACH, mount, mountsOf } from "./coppersmith-attachments.js";
import { DRAWS } from "./coppersmith-moves.js";

const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ramp = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, D = Math.PI / 180;

// ---------------------------------------------------------------- metal
// Plates and rods, each with its own finish, in one mesh: the finish is in the points (colour, and metalness and roughness in `mr`).
class Solid {
  constructor(pieces) { this.pieces = pieces; this.P = []; this.N = []; this.C = []; this.M = []; this.B = []; this.c = new THREE.Color(); }
  add(piece, metal, g, m) {
    const [hex, me, ro] = LOOK.metals[metal], b = this.pieces.indexOf(piece); if (b < 0) throw new Error("no piece " + piece); if (m) g.applyMatrix4(m); if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal; this.c.set(hex);
    for (let i = 0; i < p.count; i++) { this.P.push(p.getX(i), p.getY(i), p.getZ(i)); this.N.push(n.getX(i), n.getY(i), n.getZ(i)); this.C.push(this.c.r, this.c.g, this.c.b); this.M.push(me, ro); this.B.push(b, 0, 0, 0); } return this;
  }
  // A plate with its edges taken off. at: its middle; size: [x, y, z]; r: turned, degrees
  plate(piece, metal, at, size, r = [0, 0, 0], cut = 0.03) { const [w, h, d] = size, c = Math.min(cut, w / 3, h / 3, d / 3), g = new THREE.BoxGeometry(w, h, d); const hull = bevelled(w, h, d, c) || g; return this.add(piece, metal, hull, put4(at, r)); }
  rod(piece, metal, a, b, r0, r1 = r0, n = 10) { const A = new V3(...a), C = new V3(...b), d = C.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, n), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()); return this.add(piece, metal, g, new THREE.Matrix4().compose(A.add(C).multiplyScalar(0.5), q, new V3(1, 1, 1))); }
  // An outline [[x, y]...] on the weapon's flat, `t` thick at the middle and its rim taken down to `e`
  slab(piece, metal, pts, t, e = t * 0.3, inset = 0.06) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: true, bevelThickness: (t - e) / 2, bevelSize: inset, bevelOffset: -inset, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -e / 2); return this.add(piece, metal, g); }
  // A blade between stations [y, half width, half thickness]: flat in the middle, ground to an edge
  blade(piece, metal, S, flat = 0.45, edge = "bevel") {
    const face = (m, q) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(q.flat(), 3)); this.add(piece, m, g); }, quad = (m, a, b, c, d) => face(m, [a, b, c, a, c, d]);
    for (let i = 0; i < S.length - 1; i++) { const [y0, w0, t0] = S[i], [y1, w1, t1] = S[i + 1]; for (const z of [1, -1]) { const a = (x, y, t) => [x, y, t * z], o = (m, p, q, r, s) => z > 0 ? quad(m, p, q, r, s) : quad(m, s, r, q, p); o(metal, a(-w0 * flat, y0, t0), a(w0 * flat, y0, t0), a(w1 * flat, y1, t1), a(-w1 * flat, y1, t1)); o(edge, a(w0 * flat, y0, t0), a(w0, y0, 0), a(w1, y1, 0), a(w1 * flat, y1, t1)); o(edge, a(-w0, y0, 0), a(-w0 * flat, y0, t0), a(-w1 * flat, y1, t1), a(-w1, y1, 0)); } }
    for (const [i, z] of [[0, -1], [S.length - 1, 1]]) { const [y, w, t] = S[i]; if (w < 0.01) continue; const q = [[-w, y, 0], [-w * flat, y, t], [w * flat, y, t], [w, y, 0], [w * flat, y, -t], [-w * flat, y, -t]]; for (let k = 1; k < 5; k++) face(metal, z > 0 ? [q[0], q[k], q[k + 1]] : [q[0], q[k + 1], q[k]]); } return this;
  }
  done() { const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f("position", this.P, 3); f("normal", this.N, 3); f("color", this.C, 3); f("mr", this.M, 2); g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(this.B, 4)); skinned(g); return this.P.length ? g : null; }
}
const skinned = g => { const n = g.attributes.position.count, w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 255; g.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4, true)); };
const E = new THREE.Euler(), put4 = (at, r) => new THREE.Matrix4().compose(new V3(...at), new THREE.Quaternion().setFromEuler(E.set(r[0] * D, r[1] * D, r[2] * D)), new V3(1, 1, 1));
function bevelled(w, h, d, c) { if (c < 0.004) return null; const s = new THREE.Shape(), x = w / 2 - c, y = h / 2 - c; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -(d / 2 - c)); return g; }

// ---------------------------------------------------------------- light
// A blade of heat, in three skins: a hot core (0), the body of it (1), and the shimmer round it (2). Layer 3 is a lit channel let into steel; 4 the shield's barrier.
class Glow {
  constructor(pieces) { this.pieces = pieces; this.P = []; this.N = []; this.F = []; this.B = []; this.I = []; }
  // stations: { c: [x, y] the middle, r: [x, y] the way the edge looks, f, b: how far to the edge and to the back, t: half thickness, u: when it forms, 0 to 1 }
  lens(piece, S, skins = [[0, 0.34, 0.5], [1, 1, 1], [2, 1.55, 2.6]], n = 10) {
    const b = this.pieces.indexOf(piece); for (const [layer, wide, fat] of skins) { const base = this.P.length / 3, len = S.length; S.forEach((s, i) => { const off = layer === 0 ? (s.f - s.b) * 0.1 : 0; for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2, c = Math.cos(a), z = Math.sin(a), x = off + (c > 0 ? s.f : s.b) * wide * c, l = Math.hypot(c / (s.f + 0.02), z / (s.t * 2 + 0.02)) || 1; this.P.push(s.c[0] + s.r[0] * x, s.c[1] + s.r[1] * x, z * s.t * fat); const k = c / (s.f + 0.02) / l; this.N.push(s.r[0] * k, s.r[1] * k, z / (s.t * 2 + 0.02) / l); this.F.push(Math.max(0, c), s.u, layer, i / (len - 1)); this.B.push(b, 0, 0, 0); } });
      for (let i = 0; i < len - 1; i++) for (let j = 0; j < n; j++) { const a = base + i * n + j, c = base + i * n + (j + 1) % n; this.I.push(a, c, a + n, c, c + n, a + n); } for (const i of [0, len - 1]) for (let j = 1; j < n - 1; j++) this.I.push(base + i * n, base + i * n + (i ? j : j + 1), base + i * n + (i ? j + 1 : j)); } return this;
  }
  // A lit strip in steel, from one point to another, w wide, both faces
  strip(piece, a, b, w, z, u0 = 0, u1 = 1) { const k = this.pieces.indexOf(piece), d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = [-d[1] / l * w / 2, d[0] / l * w / 2]; for (const s of [1, -1]) { const base = this.P.length / 3; for (const [p, q, u] of [[a, 1, u0], [a, -1, u0], [b, 1, u1], [b, -1, u1]]) { this.P.push(p[0] + n[0] * q, p[1] + n[1] * q, z * s); this.N.push(0, 0, s); this.F.push((q + 1) / 2, u, 3, u); this.B.push(k, 0, 0, 0); } this.I.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); } return this; }
  // The barrier: a bowed sheet in front of the shield. F: across, up, both -1 to 1.
  sheet(piece, w, h, bow, z, nx = 16, ny = 20) { const k = this.pieces.indexOf(piece), base = this.P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = i / nx * 2 - 1, y = j / ny * 2 - 1, r = x * x + y * y * 0.6; this.P.push(x * w / 2, y * h / 2, z + bow * r); const q = new V3(-2 * bow * x / (w / 2), -1.2 * bow * y / (h / 2), 1).normalize().negate(); this.N.push(-q.x, -q.y, q.z); this.F.push(x, y, 4, 0); this.B.push(k, 0, 0, 0); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; this.I.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } return this; }
  done() { if (!this.P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute("fire", new THREE.Float32BufferAttribute(this.F, 4)); g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(this.B, 4)); skinned(g); g.setIndex(this.I); return g; }
}
const straight = (y0, y1, w, t, { n = 12, tip = 0.14, lean = 0, root = 0.5, u0 = 0, x = 0 } = {}) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n, e = k > 1 - tip ? (1 - k) / tip : 1, q = Math.max(0.03, Math.pow(e, 0.75)) * (k < 0.06 ? root + (1 - root) * k / 0.06 : 1); return { c: [x + lean * k * k, y0 + (y1 - y0) * k], r: [1, 0], f: w / 2 * q, b: w / 2 * q * (1 - 0.2 * k), t: t / 2 * Math.max(0.08, q), u: u0 + (1 - u0) * k }; });

// ---------------------------------------------------------------- the weapons
// A piece's pose is set every frame from how far out it is (`o`); in between its parts slide, swing and lock one after another.
export const WEAPONS = {
  fists: {
    pieces: ["r0", "r1", "r2", "r3", "l0", "l1", "l2", "l3", "rb", "lb"],
    build(S, G) { const q = SHAPE.fists.spike; for (const s of "rl") { S.plate(s + "b", "dark", [0, 0.1, 0], [0.5, 0.2, 0.98], [0, 0, 0], 0.05); S.plate(s + "b", "steel", [0.02, 0.17, 0], [0.34, 0.08, 1.04]); for (let i = 0; i < 4; i++) { S.rod(s + i, "steel", [0, -0.18, 0], [0, 0.06, 0], 0.085, 0.085, 8); S.rod(s + i, "bevel", [0, 0.06, 0], [0, q + 0.12, 0], 0.085, 0.012, 6); G.strip(s + i, [0, -0.1], [0, 0.05], 0.05, 0.088); } } },
    pose(put, T, o) { for (let l = 0; l < 2; l++) { put.at("fists", l); const s = l ? "l" : "r", up = ramp(0, 0.4, o); put(s + "b", 0, -0.16 + 0.3 * up, 0, 0, 0, 0, o > 0.02 ? 0.6 + 0.4 * up : 0); for (let i = 0; i < 4; i++) { const k = back(clamp((o - 0.3 - i * 0.11) / 0.3)); put(s + i, 0, 0.1 + 0.2 * k, (i - 1.5) * 0.235, 0, 0, 0, k > 0.01 ? 1 : 0); } } },
  },
  axe: {
    pieces: ["ring", "iris", "p0", "p1", "p2", "core", "fire"],
    build(S, G) {
      const A = SHAPE.axe; S.rod("ring", "dark", [0, -0.5, 0], [0, 0.02, 0], 0.4, 0.44, 12); S.rod("ring", "copper", [0, 0.02, 0], [0, 0.1, 0], 0.46, 0.46, 12); S.rod("iris", "steel", [0, 0.06, 0], [0, 0.22, 0], 0.37, 0.3, 8); S.rod("iris", "dark", [0, 0.22, 0], [0, 0.27, 0], 0.3, 0.27, 8);
      for (const i of [0, 1, 2]) { const p = "p" + i; S.slab(p, "steel", [[-0.13, 0], [0.13, 0], [0.16, 0.42], [0.06, 0.86], [-0.05, 0.86], [-0.13, 0.42]], 0.12); S.plate(p, "dark", [0, 0.3, -0.07], [0.12, 0.36, 0.06]); G.strip(p, [0, 0.1], [0.01, 0.74], 0.05, 0.066); } S.rod("core", "dark", [0, 0.1, 0], [0, 0.46, 0], 0.12, 0.09, 8); S.rod("core", "copper", [0, 0.34, 0], [0, 0.4, 0], 0.15, 0.15, 8);
      // the head: a crescent, hottest along its edge, and a spike behind it for the balance of the thing
      G.lens("fire", [[0.4, 0.1], [0.7, 0.16], [A.haft - 0.25, 0.15], [A.haft + 0.2, 0.17], [A.haft + 0.42, 0.06]].map(([y, w], i) => ({ c: [0, y], r: [1, 0], f: w, b: w, t: w * 0.8, u: i * 0.08 })));
      const n = 16, span = 66 * D, R = A.tall / 2 / Math.sin(span), cx = A.head - R; G.lens("fire", Array.from({ length: n + 1 }, (_, i) => { const q = i / n * 2 - 1, a = q * span, k = Math.abs(q), deep = Math.pow(1 - k, 0.62) * (A.head * 0.86) + 0.02, r = [Math.cos(a), Math.sin(a)], mid = R - deep * 0.4; return { c: [cx + r[0] * mid, A.haft + r[1] * mid], r, f: deep * 0.4, b: deep * 0.6, t: 0.11 * Math.pow(1 - k * k, 0.5) + 0.008, u: 0.3 + 0.7 * k }; }));
      G.lens("fire", Array.from({ length: 7 }, (_, i) => { const k = i / 6, w = 0.27 * Math.pow(1 - k, 0.8) + 0.008; return { c: [-0.08 - 0.62 * k, A.haft - 0.1 * k * k], r: [0, 1], f: w, b: w * 0.8, t: w * 0.3, u: 0.35 + 0.5 * k }; }));
    },
    pose(put, T, o) { put.at("axe", 0); const a = ramp(0.12, 0.4, o), b = back(clamp((o - 0.3) / 0.3)), s = o > 0.03 ? 1 : 0; put("ring", 0, -0.5 + 0.5 * a, 0, 0, 0, 0, s); put("iris", 0, -0.45 + 0.45 * ramp(0.2, 0.46, o), 0, 0, 140 * (1 - ramp(0.2, 0.6, o)), 0, s); put("core", 0, -0.4 + 0.44 * ramp(0.26, 0.5, o), 0, 0, 0, 0, s); for (let i = 0; i < 3; i++) { const q = i * 120 + 30; put("p" + i, 0, 0.02 - 0.7 * (1 - b), 0, 0, q, 0, s, [0, 0, 0.27 - 0.06 * (1 - b)], [10 - 22 * b + 14 * ramp(0.6, 0.8, o), 0, 0]); } put("fire", 0, 0, 0, 0, 0, 0, o > 0.5 ? 1 : 0); return ramp(0.5, 1, o); },
  },
  blades: {
    pieces: ["rh", "rt", "rf", "lh", "lt", "lf"],
    build(S, G) {
      const A = SHAPE.blades; for (const s of "rl") { const m = s === "l" ? -1 : 1; S.plate(s + "h", "dark", [0, -0.3, 0], [0.34, 1.0, 0.42], [0, 0, 0], 0.07); S.plate(s + "h", "copper", [0.03, -0.34, 0.2 * m], [0.24, 0.66, 0.08]); S.plate(s + "h", "steel", [-0.03, 0.14, 0], [0.3, 0.16, 0.46]); for (const y of [-0.62, -0.02]) S.rod(s + "h", "steel", [0.1, y, -0.24], [0.1, y, 0.24], 0.05, 0.05, 8); S.slab(s + "t", "steel", [[-0.13, -0.5], [0.13, -0.5], [0.15, 0.3], [0.05, 0.62], [-0.1, 0.62], [-0.15, 0.3]], 0.14); G.strip(s + "t", [0, -0.2], [0, 0.5], 0.05, 0.076);
        G.lens(s + "f", straight(0.28, A.long, A.wide, 0.11, { tip: 0.3, lean: -0.06 }).map(q => ({ ...q, f: q.f * 1.25, b: q.b * 0.75 }))); }
    },
    pose(put, T, o) { for (let l = 0; l < 2; l++) { put.at("blades", l); const s = l ? "l" : "r", a = ramp(0, 0.35, o), b = back(clamp((o - 0.25) / 0.35)); put(s + "h", 0, -0.35 * (1 - a), 0, 0, 0, 0, o > 0.02 ? 0.55 + 0.45 * a : 0); put(s + "t", 0, -0.62 * (1 - b), 0, 0, 0, 0, o > 0.1 ? 1 : 0); put(s + "f", 0, 0, 0, 0, 0, 0, o > 0.45 ? 1 : 0); } return ramp(0.45, 1, o); },
  },
  broad: {
    pieces: ["hilt", "gr", "gl", "low", "mid", "top", "l0", "l1"],
    build(S, G) {
      const A = SHAPE.broad, w = A.wide / 2, t = A.thick / 2, y0 = 0.5, y1 = y0 + A.blade, a = y0 + A.blade * 0.36, b = y0 + A.blade * 0.68; S.rod("hilt", "rubber", [0, -0.82, 0], [0, 0.3, 0], 0.115, 0.125, 10); for (let i = 0; i < 7; i++) S.rod("hilt", "dark", [0, -0.74 + i * 0.155, 0], [0, -0.69 + i * 0.155, 0], 0.145, 0.145, 10); S.rod("hilt", "copper", [0, -0.98, 0], [0, -0.82, 0], 0.13, 0.19, 8); S.plate("hilt", "steel", [0, -1.05, 0], [0.26, 0.18, 0.26], [0, 45, 0], 0.05);
      S.plate("hilt", "dark", [0, 0.4, 0], [0.56, 0.3, 0.34], [0, 0, 0], 0.07); S.plate("hilt", "copper", [0, 0.4, 0.15], [0.3, 0.2, 0.1]); S.plate("hilt", "copper", [0, 0.4, -0.15], [0.3, 0.2, 0.1]); for (const [p, s] of [["gr", 1], ["gl", -1]]) { S.slab(p, "steel", order([[0, 0.24], [s * 0.42, 0.2], [s * A.guard / 2, 0.42], [s * A.guard / 2, 0.6], [s * 0.4, 0.52], [0, 0.56]], s), 0.24, 0.1, 0.05); S.plate(p, "dark", [s * 0.36, 0.37, 0], [0.16, 0.14, 0.3]); }
      const W = y => w * (1 - 0.3 * (y - y0) / A.blade), T = y => t * (1 - 0.35 * (y - y0) / A.blade); S.blade("low", "steel", [[y0, W(y0) * 0.82, t], [y0 + 0.22, W(y0) * 0.82, t], [y0 + 0.34, W(y0), t], [a, W(a), T(a)]]); S.blade("mid", "steel", [[a - 0.5, W(a) * 0.9, T(a) * 0.86], [a + 0.02, W(a) * 0.9, T(a) * 0.86], [a + 0.1, W(a) * 0.98, T(a)], [b, W(b), T(b)]]); S.blade("top", "steel", [[b - 0.5, W(b) * 0.88, T(b) * 0.8], [b + 0.02, W(b) * 0.88, T(b) * 0.8], [b + 0.1, W(b) * 0.97, T(b)], [y1 - 0.62, W(y1 - 0.6), T(y1)], [y1, 0.015, 0.02]]);
      // the spine: a rib of machined blocks down the middle, a lit channel on either side of it
      for (const [p, from, to] of [["low", y0 + 0.02, a - 0.06], ["mid", a + 0.12, b - 0.06], ["top", b + 0.12, y1 - 0.85]]) { const n = Math.max(2, Math.round((to - from) / 0.34)), h = (to - from) / n; for (let i = 0; i < n; i++) { const y = from + h * (i + 0.5); S.plate(p, i % 2 ? "dark" : "copper", [0, y, 0], [0.1, h * 0.82, T(y) * 2 + 0.055], [0, 0, 0], 0.02); S.plate(p, "dark", [0, y, 0], [0.055, h * 1.02, T(y) * 2 + 0.03], [0, 0, 0], 0.01); } for (const s of [-1, 1]) { const x = y => s * (0.06 + W(y) * 0.16); G.strip(p, [x(from), from + 0.05], [x(to), to - 0.05], 0.042, T(to) + (T(from) - T(to)) + 0.004, (from - y0) / A.blade, (to - y0) / A.blade); } for (const s of [-1, 1]) S.rod(p, "dark", [s * W(to) * 0.42, to - 0.08, -T(to) - 0.02], [s * W(to) * 0.42, to - 0.08, T(to) + 0.02], 0.035, 0.035, 8); }
      for (const [p, s] of [["l0", 1], ["l1", -1]]) { S.plate(p, "dark", [0, 0, 0], [0.12, 0.42, 0.25], [0, 0, 0], 0.03); S.rod(p, "steel", [0, 0.1, -0.15], [0, 0.1, 0.15], 0.05, 0.05, 8); }
    },
    pose(put, T, o) {
      const take = DRAWS.broad.take, held = o >= take; put.at(held ? "broad" : "backStorage", 0); const rise = ramp(0, take * 0.8, o), k = back(clamp((o - take - 0.14) / 0.3)), k2 = back(clamp((o - take - 0.3) / 0.3)), L = SHAPE.broad.blade, y = held ? 0 : -1.5 + 1.1 * rise, s = o > 0.02 ? 1 : 0, g = back(clamp((o - take - 0.04) / 0.2)); put("hilt", 0, y, 0, 0, 0, 0, s); for (const p of ["gr", "gl"]) put(p, 0, y, 0, 0, 0, (p === "gr" ? 1 : -1) * 72 * (1 - g), s, [0, 0.4, 0]); put("low", 0, y, 0, 0, 0, 0, s); put("mid", 0, y - L * 0.3 * (1 - k), 0, 0, 0, 0, s); put("top", 0, y - L * 0.3 * (1 - k) - L * 0.3 * (1 - k2), 0, 0, 0, 0, s);
      const lock = ramp(0.86, 1, o), x = 0.3 - 0.07 * lock; for (const [p, q] of [["l0", 1], ["l1", -1]]) put(p, q * x, y + 0.72, 0, 0, 0, q * (38 - 38 * lock), s); return ramp(0.72, 1, o);
    },
  },
  energy: {
    pieces: ["hilt", "a", "b", "cap", "fire"],
    build(S, G) {
      const A = SHAPE.energy; S.rod("hilt", "dark", [0, -0.72, 0], [0, 0.18, 0], 0.11, 0.12, 10); for (let i = 0; i < 5; i++) S.rod("hilt", "steel", [0, -0.62 + i * 0.16, 0], [0, -0.55 + i * 0.16, 0], 0.14, 0.14, 8); S.rod("cap", "copper", [0, -0.9, 0], [0, -0.72, 0], 0.09, 0.16, 8); S.rod("hilt", "copper", [0, 0.16, 0], [0, 0.3, 0], 0.18, 0.22, 10); S.plate("hilt", "dark", [0, 0.25, 0], [0.42, 0.16, 0.26], [0, 0, 0], 0.05);
      for (const [p, s] of [["a", 1], ["b", -1]]) { S.slab(p, "steel", order([[0.02 * s, 0], [0.16 * s, -0.04], [s * A.guard / 2, 0.2], [s * (A.guard / 2 - 0.05), 0.56], [s * 0.24, 0.3], [s * 0.1, 0.24]], s), 0.17); G.strip(p, [s * 0.14, 0.1], [s * (A.guard / 2 - 0.08), 0.36], 0.045, 0.09); }
      G.lens("fire", straight(0.3, 0.3 + A.blade, A.wide, 0.16, { n: 18, tip: 0.2 }), [[0, 0.3, 0.55], [1, 1, 1], [2, 1.7, 2.8]], 12); G.strip("hilt", [0, -0.1], [0, 0.14], 0.05, 0.125);
    },
    pose(put, T, o) { const take = DRAWS.energy.take, held = o >= take, y = held ? 0 : -0.5 + 0.5 * ramp(0, take, o), s = o > 0.02 ? 1 : 0, g = back(clamp((o - take - 0.03) / 0.22)); put.at(held ? "energy" : "swordStorage", 0); put("hilt", 0, y, 0, 0, 0, 0, s); put("cap", 0, y - 0.03 * (T.held ? T.charge : 0), 0, 0, 0, 0, s); put("a", 0.1, y + 0.24, 0, 0, 0, -58 * (1 - g) - 10 * (T.held ? T.charge : 0), s); put("b", -0.1, y + 0.24, 0, 0, 0, 58 * (1 - g) + 10 * (T.held ? T.charge : 0), s); put("fire", 0, 0, 0, 0, 0, 0, held && o > 0.55 ? 1 : 0); return ramp(0.55, 1, o); },
  },
  hooks: {
    pieces: ["rb", "r0", "r1", "r2", "rs", "lb", "l0", "l1", "l2", "ls"],
    build(S, G) {
      const L = SHAPE.hooks.long; for (const s of "rl") { S.plate(s + "b", "dark", [-0.02, -0.5, 0], [0.4, 0.95, 0.52], [0, 0, 0], 0.08); S.rod(s + "b", "steel", [-0.05, -0.5, -0.34], [-0.05, -0.5, 0.34], 0.27, 0.27, 12); S.rod(s + "b", "copper", [-0.05, -0.5, -0.37], [-0.05, -0.5, 0.37], 0.13, 0.13, 8); S.rod(s + "b", "steel", [0, -0.05, 0], [0, 0.1, 0], 0.15, 0.18, 10); S.rod(s + "s", "dark", [0, -0.16, 0], [0, 0.24, 0], 0.075, 0.1, 8); S.rod(s + "s", "copper", [0, 0.1, 0], [0, 0.17, 0], 0.13, 0.13, 8);
        for (let i = 0; i < 3; i++) { S.rod(s + i, "steel", [0, 0, 0], [0.2, 0.26, 0], 0.07, 0.055, 7); const C = Array.from({ length: 10 }, (_, j) => { const k = j / 9, a = (-20 + 185 * k) * D, r = L * 0.34, c = [0.2 + r * 0.25 + Math.sin(a) * r * 0.95, 0.5 - Math.cos(a) * r * -0.9 + 0.02], t = [Math.cos(a) * 0.95, -Math.sin(a) * 0.9], q = Math.hypot(...t), w = 0.085 * Math.pow(1 - k, 0.55) + 0.006; return { c, r: [-t[1] / q, t[0] / q], f: w, b: w, t: w * 0.9, u: k }; }); G.lens(s + i, C, [[0, 0.5, 0.5], [1, 1, 1], [2, 1.9, 1.9]], 8); } }
    },
    // (out on its line, a claw is where the line's end is: js/coppersmith-combat.js, `line`)
    pose(put, T, o, far) { for (let l = 0; l < 2; l++) { const s = l ? "l" : "r"; put.at("hooks", l); const a = ramp(0, 0.45, o), open = T.line ? T.line.st === "on" ? 0.35 : 1 : 0.55; put(s + "b", 0, -0.3 + 0.3 * a, 0, 0, 0, 0, o > 0.02 ? 0.6 + 0.4 * a : 0); if (far && far[l]) put.to(far[l]); put(s + "s", 0, far && far[l] ? 0 : -0.5 + 0.6 * ramp(0.2, 0.6, o), 0, 0, 0, 0, o > 0.1 ? 1 : 0); for (let i = 0; i < 3; i++) put(s + i, 0, far && far[l] ? 0.2 : -0.35 + 0.65 * ramp(0.25, 0.7, o), 0, 0, i * 120 + 60, 0, o > 0.15 ? 1 : 0, [0.04, 0, 0], [0, 0, 62 - 62 * ramp(0.5, 1, o) * (0.45 + 0.55 * open)]); } return ramp(0.5, 1, o); },
  },
  shield: {
    pieces: ["arm", "mid", "wr", "wl", "tr", "tl", "top", "low", "boss", "field"],
    build(S, G) {
      const A = SHAPE.shield, h = A.tall / 2, w = A.wide / 2, c = 0.34; S.plate("arm", "dark", [0, 0, 0.3], [0.34, 0.5, 0.5], [0, 0, 0], 0.06); S.rod("arm", "steel", [-0.3, 0, 0.22], [0.3, 0, 0.22], 0.08, 0.08, 8); S.slab("mid", "steel", [[-c, -h * 0.62], [c, -h * 0.62], [c, h * 0.62], [-c, h * 0.62]], 0.17, 0.07); S.plate("mid", "dark", [0, 0, 0.1], [0.5, h * 1.1, 0.06]);
      for (const [p, s] of [["wr", 1], ["wl", -1]]) { S.slab(p, "dark", order([[0, -h * 0.66], [s * (w - c) * 0.9, -h * 0.5], [s * (w - c), 0], [s * (w - c) * 0.9, h * 0.56], [0, h * 0.7]], s), 0.13, 0.05); S.slab(p, "copper", order([[s * 0.1, -h * 0.5], [s * (w - c) * 0.72, -h * 0.38], [s * (w - c) * 0.8, 0], [s * (w - c) * 0.72, h * 0.42], [s * 0.1, h * 0.54]], s).slice(), 0.19, 0.12, 0.03); G.strip(p, [s * (w - c) * 0.9, -h * 0.34], [s * (w - c) * 0.9, h * 0.38], 0.05, 0.068); S.rod(p, "steel", [0, -h * 0.5, 0.02], [0, h * 0.5, 0.02], 0.06, 0.06, 8); }
      for (const [p, s] of [["tr", 1], ["tl", -1]]) S.slab(p, "steel", order([[0, 0], [s * 0.42, 0.06], [s * 0.34, 0.44], [0, 0.56]], s), 0.12, 0.05); S.slab("top", "dark", [[-c, 0], [c, 0], [c * 0.7, 0.5], [-c * 0.7, 0.5]], 0.14, 0.06); S.slab("low", "dark", [[c, 0], [-c, 0], [-c * 0.35, -0.62], [c * 0.35, -0.62]], 0.14, 0.06);
      S.add("boss", "copper", new THREE.CylinderGeometry(0.16, 0.27, 0.16, 8), put4([0, 0, -0.14], [-90, 0, 0])); S.add("boss", "steel", new THREE.CylinderGeometry(0.1, 0.13, 0.1, 8), put4([0, 0, -0.24], [-90, 0, 0])); for (const y of [-0.52, 0.52]) S.plate("boss", "copper", [0, y, -0.1], [0.4, 0.1, 0.07]); G.strip("mid", [0, 0.3], [0, h * 0.56], 0.06, 0.089); G.strip("mid", [0, -0.3], [0, -h * 0.56], 0.06, 0.089); G.sheet("field", A.wide * A.field * 1.12, A.tall * A.field, 0.5, -0.62);
    },
    pose(put, T, o) { put.at("shield", 0); const s = o > 0.02 ? 1 : 0, a = ramp(0, 0.3, o), f = k => back(clamp((o - k) / 0.32)), h = SHAPE.shield.tall / 2; put("arm", 0, 0, 0.1 * (1 - a), 0, 0, 0, s); put("mid", 0, 0, 0.22 * (1 - a), 0, 0, 0, s * (0.5 + 0.5 * a)); put("boss", 0, 0, 0.3 * (1 - f(0.55)), 0, 0, 45 * (1 - f(0.5)), s); for (const [p, q] of [["wr", 1], ["wl", -1]]) put(p, q * 0.34, 0, 0.02, 0, q * (-16 - 158 * (1 - f(0.18))), 0, s); for (const [p, q] of [["tr", 1], ["tl", -1]]) put(p, q * 0.34, h * 0.62 - 0.6 * (1 - f(0.45)), 0.06, 0, q * -16, q * 4, o > 0.3 ? 1 : 0); put("top", 0, h * 0.6 - 0.55 * (1 - f(0.36)), 0.03, 0, 0, 0, s); put("low", 0, -h * 0.6 + 0.55 * (1 - f(0.36)), 0.03, 0, 0, 0, s); const k = T.over > 0 ? 0 : clamp(T.field / 12); put("field", 0, 0, 0, 0, 0, 0, o > 0.85 && k > 0 ? 1 : 0); return ramp(0.5, 1, o); },
  },
};
const order = (p, s) => s > 0 ? p : p.slice().reverse(), back = k => { const c = 1.25, q = k - 1; return k <= 0 ? 0 : k >= 1 ? 1 : 1 + (c + 1) * q * q * q + c * q * q; };      // (a little too far, and home: a catch closing)

// What leaves the energy sword: a crescent lying on its flat, its edge (+X) ahead. One for everybody.
let moon = null;
export function crescent() {
  if (moon) return moon; const A = SHAPE.wave, n = 26, span = 74 * D, R = A.span / 2 / Math.sin(span), G = new Glow([""]); G.lens("", Array.from({ length: n + 1 }, (_, i) => { const q = i / n * 2 - 1, a = q * span, k = Math.abs(q), deep = Math.pow(1 - k, 0.7) * A.span * 0.24 + 0.03, r = [Math.cos(a), Math.sin(a)]; return { c: [r[0] * (R - deep * 0.3) - R * 0.8, r[1] * (R - deep * 0.3)], r, f: deep * 0.3, b: deep * 0.7, t: 0.16 * A.high * Math.pow(1 - k * k, 0.5) + 0.01, u: 0.5 + 0.4 * k }; }), [[0, 0.4, 0.5], [1, 1, 1], [2, 1.5, 3.4]], 10); moon = G.done(); moon.shared = true; return moon;
}

// ---------------------------------------------------------------- finishes
function metalMat() { const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, side: THREE.DoubleSide }); m.name = "ArsenalMetal"; m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 mr; varying vec2 vMR;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMR = mr;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vMR;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * vMR.y;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalness * vMR.x;"); }; m.customProgramCacheKey = () => "arsenal"; return m; }
export function fireMat(look) {
  const c = h => new THREE.Color(h), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: { time: { value: 0 }, form: { value: 1 }, heat: { value: 0 }, fill: { value: 0 }, flash: { value: 0 }, power: { value: 1 }, hot: { value: c(look.hot) }, glow: { value: c(look.glow) }, rim: { value: c(look.edge) }, shine: { value: look.shine }, hits: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 9, 0)) } },
    vertexShader: `attribute vec4 fire; varying vec4 vF; varying vec3 vN, vE; varying vec2 vL;
      #include <common>
      #include <skinning_pars_vertex>
      void main() {
        #include <skinbase_vertex>
        vec3 objectNormal = normal;
        #include <skinnormal_vertex>
        vec3 transformed = position;
        #include <skinning_vertex>
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); vF = fire; vL = position.xy; vN = normalMatrix * objectNormal; vE = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition; }`,
    fragmentShader: `uniform float time, form, heat, fill, flash, power, shine; uniform vec3 hot, glow, rim; uniform vec4 hits[4]; varying vec4 vF; varying vec3 vN, vE; varying vec2 vL;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float no(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float hex(vec2 p) { p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
      void main() {
        float L = vF.z, facing = abs(dot(normalize(vN), normalize(vE))), wob = no(vec2(vL.x * 6.0, vL.y * 5.0 - time * 7.0)), fine = no(vec2(vL.x * 15.0 + 9.0, vL.y * 11.0 - time * 15.0)); vec3 c; float a;
        if (L > 3.5) {      // the barrier
          vec2 p = vF.xy; float r = length(p * vec2(1.06, 0.98)), edge = smoothstep(1.02, 0.9, r), ring = smoothstep(0.78, 0.97, r) * edge, cells = smoothstep(0.16, 0.02, hex(vL * 2.6)), sweep = smoothstep(0.35, 0.0, abs(fract(p.y * 0.5 - time * 0.22) - 0.5)) , rip = 0.0;
          for (int i = 0; i < 4; i++) { float d = length(vL - hits[i].xy), t = hits[i].z; if (t < 1.0) rip += hits[i].w * (smoothstep(0.26, 0.0, abs(d - t * 3.4)) * (1.0 - t) + exp(-d * d * 5.0) * max(0.0, 1.0 - t * 2.6) * 1.6); }
          float weak = 1.0 - power, blink = weak > 0.55 ? 0.55 + 0.45 * step(0.35, no(vec2(time * 16.0, 3.0))) : 1.0; a = edge * (0.07 + 0.2 * cells * (0.35 + 0.65 * sweep) + 0.5 * ring + 0.1 * (1.0 - facing)) * form * blink * (0.45 + 0.55 * power) + rip * edge * 0.75; c = mix(mix(glow, rim, ring), vec3(1.0, 0.16, 0.05), weak * 0.75) * shine + hot * rip * 1.3; gl_FragColor = vec4(c * a, a * 0.25);
        } else if (L > 2.5) { float flow = 0.75 + 0.35 * sin(vF.w * 24.0 - time * 7.0), lit = smoothstep(vF.y - 0.02, vF.y + 0.02, form) * (0.9 + 1.3 * heat * step(vF.y, fill + 0.02) + flash); c = mix(glow, hot, clamp(0.25 + heat * 0.6 + flash * 0.5, 0.0, 1.0)) * shine * flow * lit; gl_FragColor = vec4(c + glow * 0.02, 1.0);
        } else {
          float e = form * 1.12 - vF.y + (wob - 0.5) * 0.12; if (e < 0.0) discard; float front = (1.0 - smoothstep(0.0, 0.14, e)) * step(form, 0.999), full = heat * smoothstep(fill + 0.06, fill - 0.02, vF.y), b = shine * (1.0 + 0.7 * full + 0.8 * flash + 0.06 * sin(time * 31.0));
          if (L < 0.5) { c = mix(hot, vec3(1.0), 0.25 + 0.4 * full) * b * (0.92 + 0.16 * fine); a = 0.96; }
          else if (L < 1.5) { float keen = pow(vF.x, 2.5); c = mix(mix(rim, glow, 0.35 + 0.65 * wob), hot, keen * 0.75 + 0.35 * front) * b * (0.55 + 0.55 * fine + 0.5 * keen); a = mix(0.42, 0.8, facing) + 0.2 * keen; }
          else { float soft = pow(facing, 2.2); c = mix(glow, rim, 0.5) * b * (0.35 + 0.5 * wob); a = soft * (0.2 + 0.16 * full + 0.1 * fine) * smoothstep(0.0, 0.08, vF.w) ; gl_FragColor = vec4(c * a * 1.25, a * 0.1);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return; }
          c += hot * front * 2.0; gl_FragColor = vec4(c * a, a);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  m.name = "ArsenalFire"; return m;
}

// ---------------------------------------------------------------- on him
const made = {}, model = id => { if (made[id]) return made[id]; const W = WEAPONS[id], S = new Solid(W.pieces), G = new Glow(W.pieces); W.build(S, G); return made[id] = { metal: S.done(), fire: G.done() }; };
let METAL = null; const AROUND = new THREE.Sphere(new V3(0, 3, 0), 12), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), P1 = new V3(), S1 = new V3(), NOTHING = new THREE.Matrix4();
export class Weapons {
  // draw: the group in the robot's own space (the ground under him at y = 0)
  constructor(draw, veh) { this.draw = draw; this.on = {}; this.time = 0; this.tuck = [0, 0]; this.flash = 0; this.state = {}; void veh; }
  // All of them, made before they are wanted, so that the first one drawn does not hold a phone up while its shaders are built (js/game.js, _shaders).
  all() { const l = []; for (const id in WEAPONS) l.push(...this._get(id).mesh); return { traverse: f => l.forEach(f) }; }
  _get(id) {
    if (this.on[id]) return this.on[id]; const W = WEAPONS[id], m = model(id), bones = W.pieces.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; }), skin = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), O = { id, W, bones, skin, mesh: [], fire: null }; METAL = METAL || metalMat();
    const one = (g, mat, shade) => { if (!g) return; const q = new THREE.SkinnedMesh(g, mat); q.bindMode = "detached"; q.bind(skin, new THREE.Matrix4()); q.boundingSphere = AROUND; q.castShadow = q.receiveShadow = shade; q.userData.rig = true; q.name = id + (shade ? "-metal" : "-fire"); if (!shade) { q.renderOrder = 6; O.fire = mat; } this.draw.add(q); O.mesh.push(q); }; one(m.metal, METAL, true); one(m.fire, fireMat(LOOK[id === "fists" ? "spikes" : id]), false); return this.on[id] = O;
  }
  // veh: whose; B: his bones; live: how much of a robot he is
  sync(veh, B, live, dt, body) {
    const T = veh.tool, real = T && T.arsenal && live > 0.15; this.time += dt; this.tuck[0] = this.tuck[1] = 0; for (const id in this.on) this.on[id].show = -1;
    if (real) { const w = T.weapon, o = T.out * live; if (WEAPONS[w] && o > 0.02) this._pose(w, T, B, o, w === "shield" ? Math.max(o, 0) : 0, body, veh); if (w !== "shield" && T.guard_ > 0.02) this._pose("shield", T, B, Math.min(1, T.guard_ * live), 0, body, veh); if (w === "axe") this.tuck[0] = ramp(0, 0.35, o); }
    for (const id in this.on) { const O = this.on[id], v = O.show >= 0; for (const q of O.mesh) q.visible = v; }
  }
  _pose(id, T, B, o, _, body, veh) {
    const O = this._get(id), W = O.W, fit = FIT[id]; O.show = o; let base = NOTHING; for (const b of O.bones) b.matrixWorld.copy(ZERO); const at = O.at || (O.at = new THREE.Matrix4());
    const put = (name, x, y, z, rx = 0, ry = 0, rz = 0, s = 1, out = null, tip = null) => { const b = O.bones[W.pieces.indexOf(name)]; if (!(s > 0)) return; M1.compose(P1.set(x, y, z), Q1.setFromEuler(E.set(rx * D, ry * D, rz * D, "YXZ")), S1.set(s, s, s)); if (out) { if (tip) M1.multiply(M2.compose(P1.set(...out), Q1.setFromEuler(E.set(tip[0] * D, tip[1] * D, tip[2] * D)), S1.set(1, 1, 1))); else { const c = M2.makeTranslation(-out[0], -out[1], -out[2]); M1.multiply(c); M1.premultiply(M2.makeTranslation(...out)); } } b.matrixWorld.multiplyMatrices(base, M1); };
    put.at = (w, hand) => { const n = ATTACH[w] ? w : mountsOf(w, T.fit)[hand]; mount(n, B, at); if (fit) at.multiply(M2.compose(P1.set(...fit.p), Q1.setFromEuler(E.set(fit.r[0] * D, fit.r[1] * D, fit.r[2] * D)), S1.set(fit.s, fit.s, fit.s))); base = at; };
    // (a claw out on its line, in the world: brought into his own space)
    put.to = m => { base = (O.out || (O.out = new THREE.Matrix4())).multiplyMatrices(M2.copy(body.matrix).multiply(this.draw.matrix).invert(), m); };
    const far = id === "hooks" && T.line && T.line.tips && T.line.tips[0] && T.line.st !== "cock" ? [0, 1].map(l => this._claw(l, T, veh, B)) : null, form = W.pose(put, T, o, far), F = O.fire && O.fire.uniforms; if (!F) return;
    F.time.value = this.time; F.form.value = form == null ? 1 : form; const held = T.held && (id === "broad" || id === "energy"), h = held ? 0.25 + 0.75 * T.charge : 0; F.heat.value += (h - F.heat.value) * 0.3; F.fill.value = held ? T.charge : F.fill.value; F.flash.value = this.flash;
    if (id === "shield") { F.power.value = clamp(T.field / SHIELD.holds); F.form.value = ramp(0.85, 1, o); F.flash.value = 0; T.hits_.forEach((q, i) => { if (q.on === undefined) this._onto(q, O, T, veh, body); F.hits.value[i].set(q.x, q.y, q.t, q.k); }); for (let i = T.hits_.length; i < 4; i++) F.hits.value[i].z = 9; }
  }
  // Which way a claw on its line looks: along the line.
  _claw(l, T, veh, B) { const c = this.claws || (this.claws = [new THREE.Matrix4(), new THREE.Matrix4()]), a = T.from(l, HA), b = T.line.tips[l]; X.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); Z.set(0, 1, 0).cross(X).normalize(); Y.crossVectors(X, Z); void veh; void B; return c[l].makeBasis(Z, X, Y.negate()).setPosition(b[0], b[1], b[2]); }
  // Where on the barrier something struck: from his own axes (the physics') to the sheet's.
  _onto(q, O, T, veh, body) { void T; void body; q.on = 1; const b = O.bones[O.W.pieces.indexOf("field")]; P1.set(q.at[0], q.at[1] + veh.cgH, q.at[2]).applyMatrix4(M2.copy(b.matrixWorld).invert()); const w = SHAPE.shield.wide * SHAPE.shield.field * 0.5, h = SHAPE.shield.tall * SHAPE.shield.field * 0.45; q.x = clamp(P1.x || 0, -w, w); q.y = clamp(P1.y || 0, -h, h); }
  dispose() { for (const id in this.on) { const O = this.on[id]; if (O.fire) O.fire.dispose(); O.skin.dispose(); for (const q of O.mesh) this.draw.remove(q); } this.on = {}; }
}
const HA = [0, 0, 0], X = new V3(), Y = new V3(), Z = new V3();
