// A gear card is made of many small parts, and each one is a draw of its own, twice with shadows: six cards were 110 draws more a
// frame. Parts that never move on the rig are put into one mesh for each material here.
import * as THREE from "../vendor/three.module.min.js";

export const WELD = { on: true };      // (tests/gear-fit.mjs looks at every part by itself)
const kind = m => m.name || m.map || m.transparent || m.emissive.getHex() ? m.uuid : m.color.getHex() + "|" + m.roughness + "|" + m.metalness + "|" + m.side;

// Everything hung on `body` from child number `from` on.
export function weld(body, from) {
  if (!WELD.on) return; const added = body.children.slice(from), sets = new Map(), M = new THREE.Matrix4(), I = new THREE.Matrix4(); if (added.length < 2 && !(added[0] && added[0].children.length)) return;
  const take = (o, at) => {
    if (o.isMesh) { const k = kind(o.material), L = sets.get(k) || sets.set(k, { mat: o.material, list: [] }).get(k); if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, I); L.list.push([o.geometry, at.clone().multiply(I)]); } else L.list.push([o.geometry, at]); }
    for (const c of o.children) { c.updateMatrix(); take(c, M.multiplyMatrices(at, c.matrix).clone()); }
  };
  for (const o of added) { o.updateMatrix(); take(o, o.matrix.clone()); body.remove(o); }
  for (const { mat, list } of sets.values()) {
    let n = 0, m = 0; for (const [g] of list) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), X = new (n > 65535 ? Uint32Array : Uint16Array)(m), p = new THREE.Vector3(), R = new THREE.Matrix3(); let v = 0, x = 0;
    for (const [g, at] of list) {
      const a = g.attributes, c = a.position.count, flip = at.determinant() < 0; R.getNormalMatrix(at);
      for (let i = 0; i < c; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(at).toArray(P, (v + i) * 3); p.fromBufferAttribute(a.normal, i).applyMatrix3(R).normalize().toArray(N, (v + i) * 3); if (a.uv) { U[(v + i) * 2] = a.uv.getX(i); U[(v + i) * 2 + 1] = a.uv.getY(i); } }
      const k = g.index ? g.index.count : c; for (let i = 0; i < k; i++) { const j = flip ? i - i % 3 * 2 + 2 : i; X[x++] = v + (g.index ? g.index.getX(j) : j); } v += c;
    }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(P, 3)); G.setAttribute("normal", new THREE.BufferAttribute(N, 3)); G.setAttribute("uv", new THREE.BufferAttribute(U, 2)); G.setIndex(new THREE.BufferAttribute(X, 1));
    const o = new THREE.Mesh(G, mat); o.castShadow = true; o.userData.gear = true; body.add(o);
  }
}
