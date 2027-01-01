// Draws ground that has been moved (js/earth.js). Where something has been dug or heaped, the 1 m ground sheet is opened up,
// 8 m square by 8 m square, and a finer piece (a point every half metre) is laid in the opening, in the same material: same grain,
// light and tyre marks, no new shader and one draw call for each 128 m tile that has been worked, however much has been.
import * as THREE from "../vendor/three.module.min.js";
import { CELL, N, SQ } from "./earth.js";
import { DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT, ICE, PACKED } from "./surfaces.js";

const M = N + 1, V = M * M + 4 * M, SKIRT = 1.2, FULL = 0.14;      // points along a side, points to a square with its skirt; m of digging that shows as all fresh earth
const FRESH = []; FRESH[DIRT] = DIRT; FRESH[GRASS] = DIRT; FRESH[GRAVEL] = DIRT; FRESH[BED] = MUD; FRESH[SAND] = SAND; FRESH[SNOW] = FRESH[PACKED] = SNOW; FRESH[MUD] = MUD; FRESH[ROCK] = FRESH[ASPHALT] = FRESH[ICE] = -1;
const TILE = (i, j) => (i + 32768) * 65536 + j + 32768;
// the triangles of one square: the same for all of them
const TRI = (() => { const a = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * M + i; a.push(o, o + M, o + 1, o + 1, o + M, o + M + 1); }
  const side = (get, s, flip) => { for (let k = 0; k < N; k++) { const p = get(k), q = get(k + 1), c = M * M + s * M + k, d = c + 1; if (flip) a.push(p, q, c, q, d, c); else a.push(p, c, q, q, c, d); } };
  side(k => k, 0, true); side(k => N * M + k, 1, false); side(k => k * M, 2, false); side(k => k * M + N, 3, true); return a; })();
const EDGE = [k => k, k => N * M + k, k => k * M, k => k * M + N];

export class EarthView {
  constructor(view, earth) { this.view = view; this.earth = earth; this.sheets = new Map(); this.group = new THREE.Group(); view.group.add(this.group); }
  _sheet(tx, tz) {
    const k = TILE(tx, tz); let s = this.sheets.get(k); if (s) return s;
    s = { k, tx, tz, n: 0, room: 0, slot: new Map(), mesh: null }; this.sheets.set(k, s); return s;
  }
  _grow(s) {
    const was = s.mesh, room = s.room ? s.room * 2 : 4, g = new THREE.BufferGeometry(), v = room * V, idx = new Uint32Array(room * TRI.length), bank = !!(this.view.mat.defines && this.view.mat.defines.RH_BANK);
    for (const [name, size, T, norm] of [["position", 3, Float32Array], ["normal", 3, Float32Array], ["color", 3, Float32Array], ["aMat", 4, Uint8Array, true], ["aCls", 4, Uint8Array, true], ...(bank ? [["aBank", 3, Int8Array, true]] : [])]) { const a = new T(v * size); if (was) a.set(was.geometry.attributes[name].array); else if (name === "aBank") for (let i = 0; i < a.length; i += 3) a[i] = 127; if (was && name === "aBank") for (let i = s.room * V * 3; i < a.length; i += 3) a[i] = 127; const b = new THREE.BufferAttribute(a, size, !!norm); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); }
    for (let q = 0; q < room; q++) for (let i = 0; i < TRI.length; i++) idx[q * TRI.length + i] = TRI[i] + q * V; g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, s.n * TRI.length);
    g.boundingSphere = was ? was.geometry.boundingSphere : new THREE.Sphere(new THREE.Vector3(64, 0, 64), 100);
    if (was) { this.group.remove(was); was.geometry.dispose(); }
    const m = s.mesh = new THREE.Mesh(g, this.view.mat); m.position.set(s.tx * this.view.world.NS, 0, s.tz * this.view.world.NS); m.matrixAutoUpdate = false; m.updateMatrix(); m.castShadow = m.receiveShadow = true; this.group.add(m); s.room = room;
  }
  // The look of the ground at each point of a square before it was touched, and of the same spot freshly dug: worked out once.
  _dress(p, s) {
    const vw = this.view, w = vw.world, E = this.earth, tone = [p.c0 = new Float32Array(M * M * 3), p.c1 = new Float32Array(M * M * 3)], x0 = p.si * SQ, z0 = p.sj * SQ, t = w.near.get(s.k), was = w.works; w.works = null; p.y0 = new Float32Array(M * M); p.m0 = new Uint8Array(M * M * 4); p.m1 = new Uint8Array(M * M * 4); p.k0 = new Uint8Array(M * M * 4); p.k1 = new Uint8Array(M * M * 4);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const o = j * M + i, x = x0 + i * CELL, z = z0 + j * CELL, gx = Math.min(w.NS - 1e-3, x - s.tx * w.NS), gz = Math.min(w.NS - 1e-3, z - s.tz * w.NS), tile = t || w.nearTile(x, z), I = Math.min(w.NN - 1, Math.round(gx)), J = Math.min(w.NN - 1, Math.round(gz)), so = (J * w.NN + I) * 3;
      const cls = tile ? tile.s[so] : DIRT, tread = tile ? tile.s[so + 1] / 255 : 0; p.y0[o] = this._base(tile, gx, gz); const dx = (this._base(tile, gx + 0.5, gz) - this._base(tile, gx - 0.5, gz)), dz = (this._base(tile, gx, gz + 0.5) - this._base(tile, gx, gz - 0.5)), ny = 1 / Math.hypot(dx, 1, dz), new_ = FRESH[cls] < 0 ? E._spoil() : FRESH[cls];
      for (const [q, c, tr, M4, K4] of [[tone[0], cls, tread, p.m0, p.k0], [tone[1], new_, 0, p.m1, p.k1]]) { vw._shade(q, o * 3, x, z, c, tr, 0.97, 1, false); const mm = vw.layer[c], kk = vw.classes[c]; for (let e = 0; e < 4; e++) K4[o * 4 + e] = kk[e] * 255; for (let e = 0; e < 3; e++) M4[o * 4 + e] = mm[e] * 255; M4[o * 4 + 3] = (c === SNOW || c === MUD || c === BED || c === ICE ? 0.4 : 1) * tr * 255; }
      if (new_ === DIRT) for (let e = 0; e < 3; e++) tone[1][o * 3 + e] *= 0.62 + 0.1 * Math.sin(x * 3.1 + z * 1.7) * Math.sin(z * 2.3 - x);      // (dug earth is damp and dark, and not all one shade)
    }
    w.works = was;
  }
  _base(t, x, z) { if (!t) return 0; const n = this.view.world.NN, h = t.h; x = Math.max(0, Math.min(n - 1.001, x)); z = Math.max(0, Math.min(n - 1.001, z)); const i = x | 0, j = z | 0, u = x - i, v = z - j, o = j * n + i; return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + n] * (1 - u) + h[o + n + 1] * u) * v; }
  // Take the ground sheet out from under the squares of one tile. mesh, lod: the sheet that is showing.
  open(mesh, tx, tz, lod) {
    const s = this.sheets.get(TILE(tx, tz)); if (!s || !s.slot.size) return; { const g = mesh.geometry, ix = g.index; if (ix.shared) g.setIndex(new ix.constructor(ix.array.slice(), 1)); } const st = 1 << lod, n = this.view.world.NS / st, w = SQ / st, a = mesh.geometry.index.array, per = this.view.world.NS / SQ;
    for (const p of s.slot.values()) { const i0 = (p.si - s.tx * per) * w, j0 = (p.sj - s.tz * per) * w; for (let j = j0; j < j0 + w; j++) { const o = (j * n + i0) * 6; for (let q = o; q < o + w * 6; q++) a[q] = 0; } }
    mesh.geometry.index.needsUpdate = true;
  }
  // Once a frame: bring what has changed up to date, a few squares at a time. at: [x, z], the nearest first.
  update(x, z, most = 3) {
    const E = this.earth, T = E.touched; if (!T.size) return 0; const per = this.view.world.NS / SQ, list = [];
    for (const k of T) { const si = Math.floor(k / 65536) - 32768, sj = k % 65536 - 32768, tx = Math.floor(si / per), tz = Math.floor(sj / per), s = this.sheets.get(TILE(tx, tz)), slot = s && s.slot.get(k); if (!E.sq.has(k) && !slot) { T.delete(k); continue; } if (!this.view.active.has(TILE(tx, tz))) { if (!E.sq.has(k)) T.delete(k); else continue; } list.push([Math.hypot(si * SQ + 4 - x, sj * SQ + 4 - z), k, si, sj, tx, tz]); }
    list.sort((a, b) => a[0] - b[0]); let n = 0;
    for (const [, k, si, sj, tx, tz] of list) {
      if (n++ >= most) break; T.delete(k); const s = this._sheet(tx, tz); let p = s.slot.get(k);
      if (!p) { let any = false; for (let j = 0; j < M && !any; j++) for (let i = 0; i < M; i++) if (E._d(si * N + i, sj * N + j)) { any = true; break; } if (!any) continue;
        if (s.n >= s.room) this._grow(s); p = { k, si, sj, at: s.n++ }; s.slot.set(k, p); this._dress(p, s); s.mesh.geometry.setDrawRange(0, s.n * TRI.length); const a = this.view.active.get(s.k); if (a) this.open(a.mesh, tx, tz, a.lod); }
      this._shape(p, s);
    }
    return list.length - n;
  }
  _shape(p, s) {
    const E = this.earth, g = s.mesh.geometry, A = g.attributes, P = A.position.array, Q = A.normal.array, C = A.color.array, m = A.aMat.array, K = A.aCls.array, NS = this.view.world.NS, v0 = p.at * V, ci = p.si * N, cj = p.sj * N, x0 = p.si * SQ - s.tx * NS, z0 = p.sj * SQ - s.tz * NS, w = this.view.world, X0 = p.si * SQ, Z0 = p.sj * SQ;
    const W = M + 2, H = this._h || (this._h = new Float32Array(W * W)), D = this._dd || (this._dd = new Float32Array(W * W));      // one more point all round, for the light on the edge
    for (let j = -1; j <= M; j++) for (let i = -1; i <= M; i++) { const q = (j + 1) * W + i + 1, d = E._d(ci + i, cj + j); D[q] = d; H[q] = d + (i >= 0 && j >= 0 && i < M && j < M ? p.y0[j * M + i] : w._bare(X0 + i * CELL, Z0 + j * CELL)); }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const o = j * M + i, v = v0 + o, q = (j + 1) * W + i + 1, h = H[q], d = D[q]; let nx = (H[q - 1] - H[q + 1]) / (2 * CELL), nz = (H[q - W] - H[q + W]) / (2 * CELL); if (!(Math.abs(nx) < 20)) nx = 0; if (!(Math.abs(nz) < 20)) nz = 0; const l = 1 / Math.hypot(nx, 1, nz);
      P[v * 3] = x0 + i * CELL; P[v * 3 + 1] = h; P[v * 3 + 2] = z0 + j * CELL; Q[v * 3] = nx * l; Q[v * 3 + 1] = l; Q[v * 3 + 2] = nz * l;
      const sum = Math.abs(d) + 0.25 * (Math.abs(D[q - 1]) + Math.abs(D[q + 1]) + Math.abs(D[q - W]) + Math.abs(D[q + W])), t = Math.min(1, sum / 2 / FULL), hollow = Math.max(0.55, Math.min(1.12, 1 + (h - (H[q - 1] + H[q + 1] + H[q - W] + H[q + W]) / 4) * 1.6)) * (d < 0 ? Math.max(0.6, 1 + d * 0.16) : 1), f = 1 + (hollow - 1) * t;
      for (let e = 0; e < 3; e++) C[v * 3 + e] = (p.c0[o * 3 + e] * (1 - t) + p.c1[o * 3 + e] * t) * f; for (let e = 0; e < 4; e++) { m[v * 4 + e] = p.m0[o * 4 + e] * (1 - t) + p.m1[o * 4 + e] * t; K[v * 4 + e] = p.k0[o * 4 + e] * (1 - t) + p.k1[o * 4 + e] * t; }
    }
    for (let e = 0; e < 4; e++) for (let k = 0; k < M; k++) { const a = v0 + EDGE[e](k), b = v0 + M * M + e * M + k; for (let c = 0; c < 3; c++) { P[b * 3 + c] = P[a * 3 + c]; Q[b * 3 + c] = Q[a * 3 + c]; C[b * 3 + c] = C[a * 3 + c]; } P[b * 3 + 1] -= SKIRT; for (let c = 0; c < 4; c++) { m[b * 4 + c] = m[a * 4 + c]; K[b * 4 + c] = K[a * 4 + c]; } }
    for (const n of ["position", "normal", "color", "aMat", "aCls"]) { const a = A[n]; a.addUpdateRange(v0 * a.itemSize, V * a.itemSize); a.needsUpdate = true; }
    const S = g.boundingSphere; if (!s.set) { s.set = 1; S.center.set(x0 + 4, P[v0 * 3 + 1], z0 + 4); S.radius = 9; } else S.union(new THREE.Sphere(new THREE.Vector3(x0 + 4, P[v0 * 3 + 1], z0 + 4), 9));
  }
  // A tile has come into view or gone: its sheet goes with it.
  show(tx, tz, on) { const s = this.sheets.get(TILE(tx, tz)); if (s && s.mesh) s.mesh.visible = on; }
  dispose() { for (const s of this.sheets.values()) if (s.mesh) s.mesh.geometry.dispose(); this.view.group.remove(this.group); }
}
