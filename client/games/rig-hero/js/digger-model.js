// The bulldozer's blade and the excavator's house, arm and bucket on screen (js/diggers.js is what moves them), and the earth they hold.
// js/tank-model.js draws everything they share with the tank and calls this for the rest. Parts by name: tools/rig-hero/rigs/bulldozer.mjs, excavator.mjs.
import * as THREE from "../vendor/three.module.min.js";
import { ARM } from "./diggers.js";

// A lump of loose earth, as wide as x -0.5 to 0.5 and its base on y = 0, rounded and rough. `lean`: it is heaped against something behind it (+z).
function lump(lean) {
  const X = 14, Z = 8, pos = [], idx = [], col = [], n2 = (x, z) => Math.sin(x * 23.1 + z * 9.7) * 0.5 + Math.sin(x * 41 - z * 31 + 1.3) * 0.3 + Math.sin(x * 11.3 + z * 47) * 0.2;
  for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) { const u = i / X * 2 - 1, w = j / Z, e = Math.pow(1 - Math.pow(Math.abs(u), 2.6), 0.7), h = lean ? Math.pow(w, 0.85) * (1.02 - 0.12 * w * w) : Math.sin(Math.PI * w) ** 0.75, y = Math.max(0, h * e * (1 + 0.1 * n2(u, w))), k = 0.82 + 0.22 * n2(u * 1.7, w * 2.1) * 0.8 + 0.1 * y; pos.push(u / 2, y, lean ? -(1 - w) * (0.55 + 0.45 * e) : w - 0.5); col.push(k, k, k); }
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i, b = a + X + 1; if (lean) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function diggerParts(rig, veh, get, body) {
  const T = veh.tool, cg = veh.cgH, dirt = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 1, vertexColors: true, side: THREE.DoubleSide }), heap = new THREE.Mesh(lump(rig.blade), dirt); dirt.name = "Earth"; heap.castShadow = heap.receiveShadow = true; heap.visible = false;
  // a ram between two pins, both given in the axes of its parent: the barrel looks from one to the other, the rod back from there. (All of them move in one plane, so only the turn about X matters.)
  const ram = (b, r) => (z0, y0, z1, y1) => { const a = Math.atan2(y1 - y0, -(z1 - z0)); b.position.set(0, y0, z0); b.rotation.x = a; r.position.set(0, y1, z1); r.rotation.x = a; };
  const on = (n, to) => { const o = get(n); to.add(o); return o; };
  if (rig.blade) {
    const blade = on("Blade", body), B = on("RamB", body), R = on("RamR", body), piv = [blade.position.z, blade.position.y], ez = T.z - piv[0], ey = -piv[1], L = Math.hypot(ez, ey), a0 = Math.atan2(ey, -ez), F = -veh.a - rig.fo, lay = ram(B, R); blade.position.y -= cg; blade.add(heap);
    heap.position.set(0, ey + 0.02, ez + 0.16);
    return { dirt, heap, blade, sync() {
      const a = Math.asin(Math.max(-0.99, Math.min(0.99, (T.at - piv[1]) / L))) - a0; blade.rotation.set(a, 0, T.tilt, "YXZ"); const c = Math.cos(a), s = Math.sin(a), y = ey + 1.05, z = ez + 0.78;
      lay(F + 0.95, 1.9 - cg, piv[0] + z * c + y * s, piv[1] - cg + y * c - z * s);
      const f = Math.min(1, T.load / T.cap); heap.visible = f > 0.02; if (heap.visible) { const k = Math.cbrt(f); heap.scale.set(T.w * (0.72 + 0.24 * k), T.h * 0.92 * Math.pow(f, 0.42), 2.1 * k); heap.rotation.x = -a; }
    } };
  }
  const boom = get("Boom"), stick = get("Stick"), bucket = get("Bucket"), house = on("House", body), lift = ram(on("LiftB", house), on("LiftR", house)), crowd = ram(on("CrowdB", boom), on("CrowdR", boom)), curl = ram(on("CurlB", stick), on("CurlR", stick)); house.position.set(0, -cg, T.z); bucket.add(heap); heap.rotation.x = Math.PI; heap.position.set(0, 0.42, -0.72);
  const rot = (z, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [z * c + y * s, y * c - z * s]; };
  return { dirt, heap, house, sync() {
    const [a, b, c] = T.pose(); house.rotation.y = -T.yaw; boom.rotation.x = a; stick.rotation.x = b - a; bucket.rotation.x = c - b;
    let p = rot(-2.5, 0.82, a); lift(-1.36, 1.5, p[0] - ARM.foot[0], p[1] + ARM.foot[1]);
    p = rot(0.82, 0.48, b - a); crowd(-1.86, 1.52, p[0] - ARM.boom, p[1]); p = rot(0.02, 0.6, c - b); curl(-0.12, 0.68, p[0] - ARM.stick, p[1]);
    const f = Math.min(1, T.load / T.cap); heap.visible = f > 0.03; if (heap.visible) heap.scale.set(ARM.wide * 0.96, 0.25 + 0.62 * f, 1.28 * (0.6 + 0.4 * f));
  } };
}
