// The cars that keep yours company in the menus (the owner, 2027-01-01: "I don't think that should be the car that appears for racing and
// all these other ones"). Crawling has its own, the green Wrangler that pulls in (js/camp.js). The others are here: who stands in which
// menu, where, and who stands in for the one you drive yourself, so that you never see two of the same. They are drawn from light models
// made for this (models/<id>-menu.glb: tools/rig-hero/menu-cars.py), and js/event-view.js puts them in their places.
//
// A place: [x, z, turn], metres, as in js/event-view.js. The spare has its own, for its own size.
import * as THREE from "../vendor/three.module.min.js";
import { RIG } from "./rigs.js";

const CAST = {
  race: { cars: [{ rig: "porsche-gt3-rs", at: [2.5, 5.9, 0] }, { rig: "corvette-zr1x", at: [0.95, 11.4, 0] }], spare: "toyota-supra-mk4" },
  derby: { cars: [{ rig: "grave-digger", at: [0.4, 11.6, 0.08], spare: [-0.4, 15, 0.15] }, { rig: "chevy-k5", at: [3, 6.6, -0.65], beaten: true, spare: [3.6, 8.2, -0.3] }], spare: "m1-abrams" },
  heist: { cars: [{ rig: "aston-db5", at: [-3.6, 4.2, 0.75], spare: [-3.8, 4.4, 0.75] }], spare: "tumbler" }      // (the Charger across the street is a part of js/hideout-set.js)
};
export const COVERS = Object.fromEntries(Object.entries(CAST).map(([k, v]) => [k, v.spare]));
// Who is in this menu while you drive `mine`.
export const costars = (place, mine) => (CAST[place] ? CAST[place].cars : []).map(c => c.rig === mine ? { rig: RIG[CAST[place].spare], at: c.spare || c.at } : { rig: RIG[c.rig], at: c.at, beaten: !!c.beaten });

// One that has been through a few derbies: the derby's own folding metal (js/wreck.js), hit where the camera sees it, and then left like that.
// m: its model. v: the Vehicle it stands on.
export async function beat(rig, v, m, low) {
  const { Wreck, wreckReady } = await import("./wreck.js"); await wreckReady(); const w = new Wreck(rig, v, m, null, { triangles: low ? 9000 : 20000, wheel: 2500, merged: true, fold: low ? 0.4 : 0.2, engine: "front" });
  const W = rig.w / 2, zF = -(0.49 * rig.wb + rig.fo), zR = 0.51 * rig.wb + rig.ro, hit = (x, y, z, dir, d, side, kind = "ram", wide = 1.1) => w.play({ t: "crush", at: [x, y - v.cgH, z], dir, d, side, kind, wide }, true);
  hit(W * 0.62, 0.95, zF, [-0.12, 0, 0.99], 26, "front", "ram", 1.3); hit(-W * 0.5, 0.85, zF, [0.1, 0, 0.99], 9, "front"); hit(W, 1, -0.1, [-1, 0, 0.1], 15, "right", "ram", 1.5); hit(W, 0.9, zR - 0.7, [-0.95, 0, -0.3], 12, "right"); hit(-W, 1, 0.5, [1, 0, 0], 10, "left");
  hit(W * 0.55, rig.roof, -0.15, [-0.2, -0.97, 0.1], 20, "top", "smash"); hit(-W * 0.3, rig.roof, 1.2, [0, -1, 0], 12, "top", "smash"); hit(W * 0.2, rig.hood, zF + 0.7, [0, -1, 0.1], 8, "top", "smash");
  w.play({ t: "part", id: "hood", s: 1 }, true); w.play({ t: "part", id: "bumperF", s: 1 }, true); w.play({ t: "part", id: "fenderFR", s: 2 }, true); w.bend[1] = 0.2; w.bend[0] = 0.08; w.wheel(3, true);
  for (const p of w.panels) p.to = p.h.open * 0.8; for (let i = 0; i < 90; i++) for (const p of w.panels) { p.va += ((p.to - p.a) * 90 - p.va * 5) / 60; p.a += p.va / 60; }      // (loose panels come to rest)
  w.update(1e-3);
  // rust where the paint went, and soot over the engine; then what the folding needed is let go
  for (const p of w.parts) { if (p.kind !== "glass") { const C = p.at.color.array, P = p.rest; for (let j = 0; j < C.length; j += 3) { const n = Math.sin(P[j] * 5.1 + 1.3) * Math.sin(P[j + 1] * 7.3 + 0.4) * Math.sin(P[j + 2] * 4.3 + 2.1), k = Math.max(0, Math.min(0.75, n * 2 - 0.35 + (P[j + 1] < 0.75 ? 0.3 : 0))); C[j] += (0.15 - C[j]) * k; C[j + 1] += (0.06 - C[j + 1]) * k; C[j + 2] += (0.028 - C[j + 2]) * k; } } p.rest = p.nor = p.hue = p.whole = null; }
  for (const o of w.old) { o.geometry.dispose(); o.geometry = NONE; }
  m.root.rotation.z += 0.035; m.root.rotation.x -= 0.02;
}

// A car that only stands there needs none of its parts apart: everything that shines alike becomes one piece, each corner with its own color.
export function settle(root) {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), lots = new Map(), seen = (o) => { for (; o && o !== root; o = o.parent) if (!o.visible) return false; return true; };
  root.traverse(o => { const g = o.geometry, m = o.material; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !g.attributes.position || !o.layers.mask || !seen(o)) return; const k = m.isMeshStandardMaterial && !m.normalMap && !m.alphaMap && !m.userData.own ? [m.type, m.map && m.map.uuid, m.transparent && m.opacity.toFixed(1), m.side, m.emissive.getHex() && m.emissiveIntensity > 0 ? m.uuid : 0, Math.round(m.roughness * 5), Math.round(m.metalness * 3), m.clearcoat > 0.2, m.transmission > 0, o.renderOrder].join() : m.uuid + o.renderOrder; lots.get(k) ? lots.get(k).push(o) : lots.set(k, [o]); });
  for (const list of lots.values()) {
    if (list.length < 2) continue; const mixed = list.some(o => o.material !== list[0].material); let n = 0, t = 0; for (const o of list) { n += o.geometry.attributes.position.count; t += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const o0 = list[0], G = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = mixed || o0.geometry.attributes.color && o0.material.vertexColors ? new Float32Array(n * 3) : null, uv = o0.geometry.attributes.uv && o0.material.map ? new Float32Array(n * 2) : null, idx = new (n > 65535 ? Uint32Array : Uint16Array)(t), v = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3(); let a = 0, b = 0;
    for (const o of list) {
      const g = o.geometry, P = g.attributes.position, Q = g.attributes.normal, C = o.material.vertexColors && g.attributes.color, { r, g: gr, b: bl } = mixed ? o.material.color : ONE, U = g.attributes.uv, I = g.index, m = I ? I.count : P.count; M.multiplyMatrices(back, o.matrixWorld); N.getNormalMatrix(M); const flip = M.determinant() < 0;
      for (let i = 0; i < P.count; i++) { const j = (a + i) * 3; v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, j); if (Q) v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize().toArray(nor, j); if (col) { col[j] = r * (C ? C.getX(i) : 1); col[j + 1] = gr * (C ? C.getY(i) : 1); col[j + 2] = bl * (C ? C.getZ(i) : 1); } if (uv && U) { uv[(a + i) * 2] = U.getX(i); uv[(a + i) * 2 + 1] = U.getY(i); } }
      for (let i = 0; i < m; i++) { const k = flip ? i - i % 3 + [0, 2, 1][i % 3] : i; idx[b + i] = a + (I ? I.getX(k) : k); } a += P.count; b += m;
    }
    G.setAttribute("position", new THREE.BufferAttribute(pos, 3)); G.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); if (col) G.setAttribute("color", new THREE.BufferAttribute(col, 3)); if (uv) G.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); G.setIndex(new THREE.BufferAttribute(idx, 1));
    let mat = o0.material; if (mixed) { mat = mat.clone(); mat.color.setRGB(1, 1, 1); mat.vertexColors = true; } const one = new THREE.Mesh(G, mat); one.renderOrder = o0.renderOrder; root.add(one); const gone = new Set(); for (const o of list) { gone.add(o.geometry); o.geometry = NONE; o.layers.disableAll(); } for (const g of gone) g.dispose();
  }
}
const ONE = { r: 1, g: 1, b: 1 }, NONE = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(0), 3));
