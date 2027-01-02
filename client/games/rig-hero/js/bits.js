// Small things built out of plain shapes, all in one mesh with a colour for each (the camp's gear, the heists' rooms, the driver's tools).
import * as THREE from "../vendor/three.module.min.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export class Bits {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = new THREE.Matrix4(); this.at = new THREE.Matrix4(); }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo, k = new THREE.Color(color); g.applyMatrix4(this.m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z).premultiply(this.at)); g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { this.p.push(p[i], p[i + 1], p[i + 2]); this.n.push(n[i], n[i + 1], n[i + 2]); this.c.push(k.r, k.g, k.b); }
    if (g !== geo) g.dispose(); geo.dispose(); return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  rod(a, b, r, color, n = 7) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return this.add(g, color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
  flat(pts, color) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3)); return this.add(g, color); }      // triangles, three corners each
  mesh(mat) { const g = new THREE.BufferGeometry(); for (const [k, a] of [["position", this.p], ["normal", this.n], ["color", this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return new THREE.Mesh(g, mat); }
}
