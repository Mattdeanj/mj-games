// Triangles gathered for one mesh of walls and roofs: js/city.js builds the streets with it, js/ruin.js a wall with a hole in it.
import * as THREE from "../vendor/three.module.min.js";

// (the kind of building a roof counts as, for the shader: no windows)
export const STYLE_ROOF = 7;

// Which way a town's faces look, in 4 bytes a corner and not 12: half a degree is fine enough for walls, kerbs and paint, and a big
// town holds these numbers twice (here and on the graphics chip).
// Its colours are kept in 8 bytes, not 12, in steps too small to see.
export function slim(g) {
  slimColor(g); const N = g.attributes.normal; if (!N || !(N.array instanceof Float32Array) || N.isInterleavedBufferAttribute) return g;
  const A = N.array, n = N.count, d = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, A[i * 3 + k])) * 127);
  g.setAttribute("normal", new THREE.BufferAttribute(d, 4, true)); return g;
}

// A colour a corner in steps of 1/65535, four numbers wide so that each starts on a whole word as the chip wants it (the fourth is
// not used). Colours brighter than white stay as they are.
export function slimColor(g) {
  const C = g.attributes.color; if (!C || C.itemSize !== 3 || !(C.array instanceof Float32Array) || C.isInterleavedBufferAttribute) return g;
  const A = C.array, n = C.count; for (let i = 0; i < A.length; i++) if (!(A[i] >= 0 && A[i] <= 1)) return g;
  const d = new Uint16Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(A[i * 3 + k] * 65535);
  g.setAttribute("color", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(d, 4), 3, 0, true)); return g;
}
// Corners that are alike in every way are kept once and the triangles say which they use. A list of loose triangles holds each corner of
// a pavement or a kerb two to six times. Returns the same shape; one that would not come out smaller is left as it is.
export function weld(g) {
  const n = g.attributes.position.count; if (g.index || n < 12) return g;
  const names = Object.keys(g.attributes), W = [];      // every attribute as whole words, to compare and to copy
  for (const k of names) { const A = g.attributes[k], a = A.isInterleavedBufferAttribute ? A.data.array : A.array, w = (A.isInterleavedBufferAttribute ? A.data.stride : A.itemSize) * a.BYTES_PER_ELEMENT / 4; if (w % 1 || a.byteOffset % 4) return g; W.push({ k, A, a, w, v: new Int32Array(a.buffer, a.byteOffset, n * w) }); }
  let size = 1; while (size < n * 1.6) size *= 2; const at = new Int32Array(size).fill(-1), from = new Int32Array(n), idx = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 17; for (const { v, w } of W) for (let c = 0; c < w; c++) { h = Math.imul(h ^ v[i * w + c], 0x9e3779b1); h ^= h >>> 15; }
    for (let s = h & (size - 1); ; s = (s + 1) & (size - 1)) {
      const j = at[s]; if (j < 0) { at[s] = m; from[m] = i; idx[i] = m++; break; }
      const o = from[j]; let same = true; for (const { v, w } of W) { for (let c = 0; c < w; c++) if (v[i * w + c] !== v[o * w + c]) { same = false; break; } if (!same) break; }
      if (same) { idx[i] = j; break; }
    }
  }
  const each = W.reduce((s, q) => s + q.w * 4, 0), list = m < 65536 ? new Uint16Array(idx) : idx; if (m * each + list.byteLength > n * each * 0.95) return g;
  for (const { k, A, a, w, v } of W) {
    const d = new Int32Array(m * w); for (let j = 0; j < m; j++) for (let c = 0; c < w; c++) d[j * w + c] = v[from[j] * w + c]; const b = new a.constructor(d.buffer);
    g.setAttribute(k, A.isInterleavedBufferAttribute ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(b, A.data.stride), A.itemSize, A.offset, A.normalized) : new THREE.BufferAttribute(b, A.itemSize, A.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(list, 1)); return g;
}
// The same for walls that weapons take down one at a time (js/ruin.js): corners are only shared within one run, so that each run still has
// corners of its own in one piece. `at`: where runs begin, in order, the first 0. Gives where each begins afterwards: old corner -> new.
// The triangles stay in order, so the ones of a run are still the list from its old beginning to its old end.
export function weldRuns(g, at) {
  const n = g.attributes.position.count, to = new Map(), W = []; if (g.index || !n) return null;
  for (const k of Object.keys(g.attributes)) { const A = g.attributes[k], a = A.isInterleavedBufferAttribute ? A.data.array : A.array, w = (A.isInterleavedBufferAttribute ? A.data.stride : A.itemSize) * a.BYTES_PER_ELEMENT / 4; if (w % 1 || a.byteOffset % 4) return null; W.push({ k, A, a, w, v: new Int32Array(a.buffer, a.byteOffset, n * w) }); }
  const from = new Int32Array(n), idx = new Uint32Array(n), alike = (i, j) => { for (const { v, w } of W) for (let c = 0; c < w; c++) if (v[i * w + c] !== v[j * w + c]) return false; return true; }; let m = 0;
  for (let r = 0; r < at.length; r++) { const end = r + 1 < at.length ? at[r + 1] : n, m0 = m; to.set(at[r], m); for (let i = at[r]; i < end; i++) { let j = m - 1; const low = Math.max(m0, m - 48); while (j >= low && !alike(i, from[j])) j--; if (j < low) { j = m; from[m++] = i; } idx[i] = j; } }
  to.set(n, m);
  for (const { k, A, a, w, v } of W) { const d = new Int32Array(m * w); for (let j = 0; j < m; j++) for (let c = 0; c < w; c++) d[j * w + c] = v[from[j] * w + c]; const b = new a.constructor(d.buffer); g.setAttribute(k, A.isInterleavedBufferAttribute ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(b, A.data.stride), A.itemSize, A.offset, A.normalized) : new THREE.BufferAttribute(b, A.itemSize, A.normalized)); }
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(idx) : idx, 1)); return to;
}
// The corners v0 to v1 of an attribute, on their own, however it is kept.
export function cut(A, v0, v1) {
  if (A.isInterleavedBufferAttribute) { const w = A.data.stride; return new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(A.data.array.slice(v0 * w, v1 * w), w), A.itemSize, A.offset, A.normalized); }
  return new THREE.BufferAttribute(A.array.slice(v0 * A.itemSize, v1 * A.itemSize), A.itemSize, A.normalized);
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
