// A rival's rig as it looks from a way off. A rig up close is about a hundred drawing calls, and twice that with its shadow: a
// grid of twelve would be most of what a phone can draw in a frame. So each rival has a second body made from its own model as
// it loads: the same shape with a tenth of the triangles, in a handful of pieces (paint, trim, glass, lamps) with the colours
// in the points, and one piece for each wheel. js/race.js shows the full model for the few nearest and this for the rest.
import * as THREE from "../vendor/three.module.min.js";
import { thin, thinReady } from "./lighter.js";

const SKIP = /^(Driver|Seat)/, BODY = 11000, WHEEL = 500, CELL = 0.05;      // triangles; m
export async function farReady() { await thinReady(); }

// list: [[mesh, matrix]] -> [{ mat, geo, glass }], few of them
// Detailed panels are hundreds of separate pieces, which the thinner cannot take far one by one: after it, all points of a piece of the
// body within the same few centimetres and facing the same way become one. Nobody sees that from 30 m.
function gather3(p, cell) {
  const P = p.pos, N = p.nor, at = new Map(), to = new Int32Array(P.length / 3), keep = []; for (let i = 0; i < to.length; i++) {
    const a = i * 3, k = Math.round(P[a] / cell) + "," + Math.round(P[a + 1] / cell) + "," + Math.round(P[a + 2] / cell) + "," + (Math.round(N[a] * 1.2) * 9 + Math.round(N[a + 1] * 1.2) * 3 + Math.round(N[a + 2] * 1.2)); let j = at.get(k); if (j == null) { at.set(k, j = keep.length); keep.push(i); } to[i] = j; }
  const idx = [], seen = new Set(); for (let i = 0; i < p.idx.length; i += 3) { const a = to[p.idx[i]], b = to[p.idx[i + 1]], c = to[p.idx[i + 2]]; if (a === b || b === c || a === c) continue; const k = (a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b]).join(); if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
  const take = (from, n) => { const o = []; for (const i of keep) for (let k = 0; k < n; k++) o.push(from[i * n + k]); return o; }; p.pos = take(P, 3); p.nor = take(N, 3); p.col = take(p.col, 3); if (p.uv.length) p.uv = take(p.uv, 2); p.idx = idx;
}
// one: everything in a single piece of one plain material (a wheel)
function pack(list, budget, env, one = false) {
  let total = 0; for (const [o] of list) total += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  const keep = Math.min(1, budget / (total || 1)), pools = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), c0 = new THREE.Color(), W = [1, 1, 1];
  for (const [o, m] of list) {
    const g = o.geometry, mat = o.material, idx = thin(g, keep, 0.25), glass = mat.name === "Glass" || mat.transparent && mat.opacity < 0.9, lamp = !!mat.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0.05;
    const own = !one && (lamp || glass || !!mat.map), gloss = !one && (mat.metalness > 0.45 || mat.clearcoat > 0.2), key = own ? mat.uuid : gloss ? "gloss" : "matte"; if (!idx.length) continue;
    let p = pools.get(key); if (!p) pools.set(key, p = { mat: own ? mat : null, gloss, glass: glass && !one, pos: [], nor: [], col: [], uv: [], idx: [] });
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = mat.vertexColors ? g.attributes.color : null, map = new Int32Array(P.count).fill(-1), flip = m.determinant() < 0; let n = p.pos.length / 3;
    nm.getNormalMatrix(m); if (own || !mat.color) c0.setRGB(1, 1, 1); else c0.copy(mat.color);
    for (const i of idx) if (map[i] < 0) {
      map[i] = n++; v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m); p.pos.push(v.x, v.y, v.z); if (N) v.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize(); else v.set(0, 1, 0); p.nor.push(v.x, v.y, v.z);
      if (C) { W[0] = C.getX(i); W[1] = C.getY(i); W[2] = C.getZ(i); } else W[0] = W[1] = W[2] = 1; p.col.push(c0.r * W[0], c0.g * W[1], c0.b * W[2]); if (own && mat.map) p.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    for (let i = 0; i + 2 < idx.length; i += 3) p.idx.push(map[idx[i]], map[idx[i + (flip ? 2 : 1)]], map[idx[i + (flip ? 1 : 2)]]);
  }
  const out = []; for (const p of pools.values()) { gather3(p, CELL); if (!p.idx.length) continue;
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.pos), 3)); geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.nor), 3)); geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(p.col), 3)); if (p.uv.length) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(p.uv), 2)); geo.setIndex(p.idx);
    // (its own material even where the model has one: that one goes on with what the close model does to it)
    const mat = p.mat ? new THREE.MeshStandardMaterial({ color: p.mat.color, map: p.mat.map, emissive: p.mat.emissive, emissiveIntensity: p.mat.emissiveIntensity, transparent: p.mat.transparent, opacity: p.mat.opacity, roughness: p.mat.roughness, metalness: p.mat.metalness, vertexColors: !!p.mat.vertexColors })
      : new THREE.MeshStandardMaterial({ roughness: p.gloss ? 0.36 : 0.86, metalness: p.gloss ? 0.38 : 0.08, vertexColors: true });
    if (env) { mat.envMap = env; mat.envMapIntensity = 0.95; } mat.name = p.mat ? p.mat.name : p.gloss ? "FarPaint" : "FarTrim"; out.push({ mat, geo, glass: p.glass });
  } return out;
}
const put = (to, parts) => { for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = !p.glass; if (p.glass) m.renderOrder = 1; to.add(m); } return to; };
const gather = (top, m0) => { const list = []; (function walk(o, m) { if (!o.visible || SKIP.test(o.name)) return; if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.geometry.attributes.position && o.layers.mask) list.push([o, m]); for (const c of o.children) { c.updateMatrix(); walk(c, m.clone().multiply(c.matrix)); } })(top, m0); return list; };

export class FarRig {
  // model: what buildRig returned. Null from `of` for one that is not a body on four wheels (a tank, a walker).
  static of(rig, model) { return rig.tracks || rig.slinger || !model.wheels || model.wheels.length !== 4 || !model.body ? null : new FarRig(model); }
  constructor(model) {
    this.model = model; this.root = new THREE.Group(); this.root.name = "Rival far"; this.mats = []; this.geos = []; const env = model.paint && model.paint.envMap || null, I = new THREE.Matrix4();
    const body = pack(gather(model.body, I), BODY, env); this.body = put(new THREE.Group(), body); this.root.add(this.body); const all = [...body];
    // the front pair of wheels and the rear pair may differ in size, the sides only by being turned round
    this.wheels = model.wheels.map(w => { const parts = pack(gather(w.spin, I), WHEEL, null, true), g = put(new THREE.Group(), parts); for (const m of g.children) m.castShadow = false;      // (under the body's own shadow)
      all.push(...parts); this.root.add(g); return g; });
    for (const p of all) { this.mats.push(p.mat); this.geos.push(p.geo); }
  }
  // Stood where the model is (the model has been posed this frame, seen or not).
  sync() {
    const M = this.model; this.body.position.copy(M.body.position); this.body.quaternion.copy(M.body.quaternion);
    for (let i = 0; i < 4; i++) { const g = this.wheels[i], w = M.wheels[i]; w.spin.updateMatrix(); w.g.updateMatrix(); g.matrixAutoUpdate = false; g.matrix.multiplyMatrices(w.g.matrix, w.spin.matrix); g.matrixWorldNeedsUpdate = true; }
  }
  dispose() { for (const m of this.mats) m.dispose(); for (const g of this.geos) g.dispose(); }
}
