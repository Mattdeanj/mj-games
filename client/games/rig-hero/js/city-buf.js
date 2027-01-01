// Triangles gathered for one mesh of walls and roofs: js/city.js builds the streets with it, js/ruin.js a wall with a hole in it.
import * as THREE from "../vendor/three.module.min.js";

// (the kind of building a roof counts as, for the shader: no windows)
export const STYLE_ROOF = 7;

// Which way a town's faces look, in 4 bytes a corner and not 12: half a degree is fine enough for walls, kerbs and paint, and a big
// town holds these numbers twice (here and on the graphics chip).
export function slim(g) {
  const N = g.attributes.normal; if (!N || !(N.array instanceof Float32Array) || N.isInterleavedBufferAttribute) return g;
  const A = N.array, n = N.count, d = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, A[i * 3 + k])) * 127);
  g.setAttribute("normal", new THREE.BufferAttribute(d, 4, true)); return g;
}

export class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.s = []; this.h = 0; }      // h: height of the wall being added, for the shader
  // one triangle, turned to face `want` (wx, wy, wz)
  tri(a, b, c, col, st, seed, win, ua, ub, uc, wx, wy, wz) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    if (nx * wx + ny * wy + nz * wz < 0) { const t = b; b = c; c = t; const tu = ub; ub = uc; uc = tu; nx = -nx; ny = -ny; nz = -nz; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); this.s.push(st, seed, win, this.h); }
    this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  quad(a, b, c, d, col, st, seed, win, ua, ub, uc, ud, wx, wy, wz) { this.tri(a, b, c, col, st, seed, win, ua, ub, uc, wx, wy, wz); this.tri(a, c, d, col, st, seed, win, ua, uc, ud, wx, wy, wz); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute("aUv", new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute("aSt", new THREE.BufferAttribute(new Float32Array(this.s), 4)); g.computeBoundingSphere(); return g;
  }
}
