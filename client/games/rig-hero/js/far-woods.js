// The woods past the roadside. Trees are planted on the detailed ground, which is a strip along the road; the hills beyond
// it carry only a painted tint, which will do for a mountain a mile off but leaves a Finnish hillside 200 m away bald. Here
// those hills get simple standing trees, wherever the satellite picture shows dark, closed forest: not on fields, clearings,
// lakes or rock. One draw call per 256 m square (per 128 m square along the road, put away while that square's own trees
// are drawn), planted as the rig comes near and dropped again behind it.
import * as THREE from "../vendor/three.module.min.js";

const S = 256, STEP = 19;
const rnd = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);

// Seven trees in one clump about 20 m across: spruces (a narrow cone in two tiers) and pines or birches (a round crown on a
// stem). They reach 3 m into the ground, so that a clump on a slope leaves none hanging.
function clump(seed) {
  const R = rnd(seed), parts = [], add = (g, x, y, z, c) => {
    g.translate(x, y, z); const n = g.attributes.position.count, col = new Float32Array(n * 3), p = g.attributes.position.array; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); }
    for (let i = 0; i < n; i++) { const k = 0.55 + 0.6 * (p[i * 3 + 1] - lo) / (hi - lo); for (let a = 0; a < 3; a++) col[i * 3 + a] = c[a] * k; }      // darker low in the crown, where the light does not reach
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); parts.push(g.index ? g.toNonIndexed() : g); };
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + R(), r = i ? 3.5 + R() * 7 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 11 + R() * 7, k = 0.85 + R() * 0.3;
    if (i % 2) { add(new THREE.ConeGeometry(2.1, h * 0.75, 6, 1, true), x, h * 0.3, z, [0.026 * k, 0.062 * k, 0.026 * k]); add(new THREE.ConeGeometry(1.35, h * 0.5, 5, 1, true), x, h * 0.75, z, [0.03 * k, 0.074 * k, 0.03 * k]); }
    else { const c = i === 4 ? [0.075, 0.15, 0.04] : [0.042, 0.092, 0.036], s = new THREE.IcosahedronGeometry(2.7, 0); s.scale(1, 1.15, 1); s.rotateY(R() * 3); add(s, x, h - 2.6, z, c.map(v => v * k)); add(new THREE.CylinderGeometry(0.17, 0.24, h, 3, 1, true), x, h / 2 - 3, z, i === 4 ? [0.55, 0.55, 0.5] : [0.16, 0.085, 0.045]); }
  }
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "color"]) { const a = new Float32Array(n * 3); let o = 0; for (const g of parts) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  for (const g of parts) g.dispose();
  return out;
}

export class FarWoods {
  // `tint(x, z)`: the satellite picture's colour there as linear [r, g, b], or null outside it
  constructor(scene, world, tint, quality) {
    this.scene = scene; this.world = world; this.tint = tint; this.reach = quality === "high" ? 900 : 620; this.tiles = new Map(); this.at = null;
    this.geo = [clump(11), clump(57), clump(203)]; this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const near = world.meta.near, L = near.size; this.L = L; this.near = new Set(); for (const p of near.packs) for (const t of p.tiles) this.near.add(t[0] + "," + t[1]);
    this.live = new Set(); this.road = new Set();      // squares whose own trees are drawn now; and 16 m squares on or beside the road, kept clear
    for (let i = 0; i < world.px.length; i += 3) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.road.add((Math.floor(world.px[i] / 16) + a) + "," + (Math.floor(world.pz[i] / 16) + b));
  }
  _wood(x, z) {
    if (this.road.has(Math.floor(x / 16) + "," + Math.floor(z / 16))) return false;
    const t = this.tint(x, z); return !!t && t[1] < 0.15 && t[1] > t[0] * 1.25 && t[1] > t[2] * 1.15;
  }
  _plant(tx, tz) {
    const w = this.world, R = rnd((tx * 7919) ^ (tz * 104729) ^ 77), m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), sets = new Map();
    for (let z = STEP / 2; z < S; z += STEP) for (let x = STEP / 2; x < S; x += STEP) {
      const X = tx * S + x + (R() - 0.5) * 11, Z = tz * S + z + (R() - 0.5) * 11, k = 0.8 + R() * 0.45, a = R() * 6.283;
      if (!this._wood(X, Z)) continue;
      const at = Math.floor(X / this.L) + "," + Math.floor(Z / this.L), key = this.near.has(at) ? at : ""; let list = sets.get(key); if (!list) sets.set(key, list = []);
      list.push(m.compose(p.set(X, w.coarse(X, Z) - 0.4, Z), q.setFromEuler(e.set(0, a, 0)), s.set(k, k * (0.85 + R() * 0.35), k)).clone());
    }
    return [...sets].map(([key, list]) => {
      const im = new THREE.InstancedMesh(this.geo[Math.abs(tx * 5 + tz * 3) % 3], this.mat, list.length); list.forEach((a, i) => im.setMatrixAt(i, a));
      im.computeBoundingSphere(); im.name = "far-woods"; im.near = key; if (key) { const c = key.split(","); im.cx = (+c[0] + 0.5) * this.L; im.cz = (+c[1] + 0.5) * this.L; } this.scene.add(im); return im; });
  }
  // a square of detailed ground has come in with its own trees, or gone
  active(tile, on) { const key = tile.tx + "," + tile.tz; if (on) this.live.add(key); else this.live.delete(key); }
  _drop(t) { for (const im of t.ims) { this.scene.remove(im); im.dispose(); } }
  // plants at most one square a frame, the nearest first; `all` plants everything at once (while the trail is still loading)
  update(x, z, all) {
    const r = this.reach, a = this.at;
    if (!a || Math.hypot(x - a[0], z - a[1]) > 60) {
      this.at = [x, z]; this.want = [];
      const d = (tx, tz) => Math.hypot(Math.max(tx * S - x, 0, x - tx * S - S), Math.max(tz * S - z, 0, z - tz * S - S));
      for (const [k, t] of this.tiles) if (d(t.tx, t.tz) > r + 150) { this._drop(t); this.tiles.delete(k); }
      for (let tz = Math.floor((z - r) / S); tz <= Math.floor((z + r) / S); tz++) for (let tx = Math.floor((x - r) / S); tx <= Math.floor((x + r) / S); tx++) { const q = d(tx, tz); if (q < r && !this.tiles.has(tx + "," + tz)) this.want.push([q, tx, tz]); }
      this.want.sort((p, q) => q[0] - p[0]);
    }
    while (this.want.length) { const [, tx, tz] = this.want.pop(), k = tx + "," + tz; if (!this.tiles.has(k)) this.tiles.set(k, { tx, tz, ims: this._plant(tx, tz) }); if (!all) break; }
    // these are for the distance: a square by the rig whose own trees are late stays empty for that moment
    for (const t of this.tiles.values()) for (const im of t.ims) if (im.near) im.visible = !this.live.has(im.near) && Math.hypot(im.cx - x, im.cz - z) > 230;
  }
  dispose() { for (const t of this.tiles.values()) this._drop(t); this.tiles.clear(); for (const g of this.geo) g.dispose(); this.mat.dispose(); }
}
