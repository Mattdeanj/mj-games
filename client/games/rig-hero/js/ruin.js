// What weapons do to the place itself (the owner, 2027-01-01: "Let's make the environment destroyable when using weapons by anything"). Trees are felled, lamps and
// traffic lights come down, cars that are parked or driving blow up and burn out, garden walls are knocked through, and a building takes holes where it is struck until it cannot stand:
// then it comes down in its own dust and leaves a heap of rubble that a rig can climb over. Hills, boulders and roads stay as they are, and a new drive finds it all whole.
//
// Everything that strikes comes in through four doors: `blast` (whatever bursts: js/cannon.js `_land`), `chip` (one round of a gun), `blow` (a fist, a bite, a tail:
// js/beast-ui.js) and `tread` (a giant walking). What is drawn and what is solid belong to js/city.js and js/scenery.js, which say where each thing is kept; this file
// takes it out of there, and puts what is left of it in the scene. js/ruin-link.js tells friends.
import * as THREE from "../vendor/three.module.min.js";
import { Buf, STYLE_ROOF, cut } from "./city-buf.js";
import { ROOF, STREET, cityCar } from "./city-cars.js";

const CELL = 16, KEY = (x, z) => (x + 32768) * 65536 + z + 32768, R = Math.random, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// How much each thing stands: a tank's shell is 120 where it bursts, a machine gun's round 4.
export const HOLDS = { tree: 55, lamp: 24, signal: 42, car: 75, wreck: 70, fence: 90 };
const SHELL = 120, WIDE = 5, CHIP = { mini: 1.5, gun: 4, chin: 12, cannon: 14, wrist: 7 };
// A building by its size: a house about three shells, a block of flats six or seven, a tower eighteen or more.
export const holds = (area, high) => 90 + 9 * Math.pow(Math.max(20, area) * Math.max(3, high), 0.45);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// The heaps of rubble: ground that was not there before. world.height asks (js/world.js).
export class Heaps {
  constructor() { this.cells = new Map(); this.list = []; }
  add(h) { this.list.push(h); for (let i = Math.floor(h.x0 / 32); i <= Math.floor((h.x0 + h.nx * h.s) / 32); i++) for (let j = Math.floor(h.z0 / 32); j <= Math.floor((h.z0 + h.nz * h.s) / 32); j++) { const k = KEY(i, j), c = this.cells.get(k); if (c) c.push(h); else this.cells.set(k, [h]); } }
  at(x, z) {
    const c = this.cells.get(KEY(Math.floor(x / 32), Math.floor(z / 32))); if (!c) return 0; let most = 0;
    for (const h of c) { const u = (x - h.x0) / h.s, v = (z - h.z0) / h.s; if (!(u >= 0 && v >= 0 && u < h.nx && v < h.nz)) continue; const i = u | 0, j = v | 0, a = u - i, b = v - j, n = h.nx + 1, o = j * n + i, H = h.h; most = Math.max(most, h.k * ((H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + n] * (1 - a) + H[o + n + 1] * a) * b)); }
    return most;
  }
}

// A heap for an outline (X, Z): a grid that climbs from nothing at the walls to `top` in the middle, with lumps in it.
export function heapOf(X, Z, top, seed = 1) {
  const n = X.length; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < n; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const s = Math.max(1.3, Math.max(x1 - x0, z1 - z0) / 44), nx = Math.max(1, Math.ceil((x1 - x0) / s)), nz = Math.max(1, Math.ceil((z1 - z0) / s)), h = new Float32Array((nx + 1) * (nz + 1)), run = top * 2.6;      // (21 degrees at the most, before the lumps)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * s, z = z0 + j * s; let d = Infinity, inn = false;
    for (let a = 0, b = n - 1; a < n; b = a++) { const dx = X[a] - X[b], dz = Z[a] - Z[b], t = clamp(((x - X[b]) * dx + (z - Z[b]) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(x - X[b] - dx * t, z - Z[b] - dz * t)); if ((Z[a] > z) !== (Z[b] > z) && x < (X[b] - X[a]) * (z - Z[a]) / (Z[b] - Z[a]) + X[a]) inn = !inn; }
    if (!inn) continue; const e = Math.min(1, d / run), q = Math.sin(i * 12.99 + j * 78.23 + seed) * 43758.5, r = q - Math.floor(q); h[j * (nx + 1) + i] = top * e * (2 - e) * (0.72 + 0.28 * Math.sin(x * 0.31 + seed) * Math.cos(z * 0.27)) + r * 0.22 * Math.min(1, d); }
  return { x0, z0, s, nx, nz, h, k: 1 };
}

// A ragged hole: points round (0, 0), one metre across on the whole.
const ragged = (n, seed) => Array.from({ length: n }, (_, i) => { const q = Math.sin(seed * 9.7 + i * 47.1) * 43758.5, r = q - Math.floor(q), a = (i + 0.35 * (r - 0.5)) / n * 6.2832; return [Math.cos(a) * (0.8 + 0.4 * r), Math.sin(a) * (0.8 + 0.4 * r)]; });

export class Ruin {
  constructor(game) {
    this.g = game; const low = this.low = game.settings.quality === "low"; this.cells = null; this.worn = new Map(); this.felled = []; this.down = []; this.hurt = new Map(); this.fences = new Set(); this.falls = []; this.lie = []; this.sinks = []; this.fires = []; this.later = []; this.bits = []; this.drove = []; this.walked = 0; this.link = null;
    this.most = low ? { falls: 5, lie: 6, bits: 36, puffs: 8, cars: 5 } : { falls: 12, lie: 18, bits: 130, puffs: 20, cars: 12 }; this.own = new THREE.Group(); this.own.name = "ruin"; game.scene.add(this.own); game.world.ruin = this;
  }
  get off() { return !!this.g.kid || this.g.gone; }      // (nothing breaks under the easy controls)
  // A friend's weapon: their own game works out what it did, and says so.
  _theirs(by) { const g = this.g; if (!g.net || !by || by === g.veh) return false; for (const r of g.remotes.values()) if (r && r.veh === by) return true; const D = g.derby || g.harm, c = D && D.cars && D.cars.find(q => q.veh === by); return !!(c && c.far); }

  // ---------------------------------------------------------------- what is where
  _index() {
    const C = this.g.city, M = this.cells = new Map(); if (!C) return; const put = (k, o) => { const c = M.get(k); if (c) c.push(o); else M.set(k, [o]); };
    const over = this._over = (o, x0, z0, x1, z1) => { for (let i = Math.floor((x0 - 1) / CELL); i <= Math.floor((x1 + 1) / CELL); i++) for (let j = Math.floor((z0 - 1) / CELL); j <= Math.floor((z1 + 1) / CELL); j++) put(KEY(i, j), o); };
    for (const o of C.loose || []) { o.hp = HOLDS[o.kind]; const e = o.dots ? 1.3 : -0.5; over(o, o.x - e, o.z - e, o.x + e, o.z + e); }
    (C.fences || []).forEach((o, i) => { o.kind = "fence"; o.i = i; o.hp = HOLDS.fence; over(o, Math.min(o.ax, o.bx), Math.min(o.az, o.bz), Math.max(o.ax, o.bx), Math.max(o.az, o.bz)); });
    (C.blocks || []).forEach((o, i) => { o.kind = "block"; o.i = i; o.full = o.hp = holds(o.area, o.eave - Math.max(o.base, o.g1)) * (o.keep ? 1e6 : 1);      /* (a landmark takes holes and stands: js/city-la.js) */ o.holes = new Map(); o.acc = 0; over(o, o.x0, o.z0, o.x1, o.z1); });
  }
  _near(x, z, r) { if (!this.cells) this._index(); const out = new Set(); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const c = this.cells.get(KEY(i, j)); if (c) for (const o of c) if (!o.gone) out.add(o); } return out; }
  // The trees of a trail that stand within r of a spot: [tile, its list, where in the list]
  _trunks(x, z, r, f) { const w = this.g.world; if (!w.trees || !w.near) return; const seen = new Set(); for (const a of [-1, 1]) for (const b of [-1, 1]) { const t = w.nearTile(x + a * r, z + b * r); if (!t || seen.has(t)) continue; seen.add(t); const L = w.trees.get(t); if (L) for (let i = L.length - 4; i >= 0; i -= 4) { const d = Math.hypot(L[i] - x, L[i + 1] - z); if (d < r + L[i + 2]) f(t, L, i, Math.max(0, d - L[i + 2])); } } }
  // The first thing a shot from `a` along the unit `d` meets before `far` that this file looks after and no wall does: a trunk, a post, a parked car. { t, o } or null.
  along(a, d, far) {
    if (this.off) return null; if (!this.cells) this._index(); let best = null; const h = Math.hypot(d[0], d[2]); if (h < 1e-3) return null;
    const meet = (x, z, r, lo, hi, o) => { const q = ((x - a[0]) * d[0] + (z - a[2]) * d[2]) / (h * h), s = Math.abs((x - a[0]) * d[2] - (z - a[2]) * d[0]) / h; if (s > r) return; const t = q - Math.sqrt(r * r - s * s) / h; if (t < 0.5 || t > (best ? best.t : far)) return; const y = a[1] + d[1] * t; if (y > lo - 0.2 && y < hi) best = { t, o }; };
    let last = null; const n = Math.ceil(far * h / 4);
    if (this.cells.size) for (let i = 0; i <= n; i++) { const t = Math.min(far, i * 4 / h), k = KEY(Math.floor((a[0] + d[0] * t) / CELL), Math.floor((a[2] + d[2] * t) / CELL)); if (k === last) continue; last = k; if (best && best.t < t - 24 / h) break; const c = this.cells.get(k); if (c) for (const o of c) if (!o.gone && o.r) { if (o.dots) for (const q of o.dots) meet(q[0], q[1], o.r, o.y, o.y + o.h, o); meet(o.x, o.z, o.r, o.y, o.y + o.h, o); } }
    for (const c of this._cars(a[0] + d[0] * far / 2, a[2] + d[2] * far / 2, far / 2 + 4)) { const o = this._moving(c); for (const q of o.dots) meet(q[0], q[1], o.r, o.y, o.y + o.h, o); }      // (a car that drives)
    const w = this.g.world; if (w.trees && w.trees.size && w.near) { const seen = new Set(), step = w.NS / 3; for (let s = 0; s <= far * h + step; s += step) { const t = Math.min(far, s / h), q = w.nearTile(a[0] + d[0] * t, a[2] + d[2] * t); if (!q || seen.has(q)) continue; seen.add(q); const L = w.trees.get(q); if (L) for (let i = 0; i < L.length; i += 4) if (Math.abs((L[i] - a[0]) * d[2] - (L[i + 1] - a[2]) * d[0]) < L[i + 2] * h) { const was = best; meet(L[i], L[i + 1], L[i + 2], -1e9, L[i + 3], null); if (best !== was) best.tree = [q, L[i], L[i + 1]]; } } }
    return best;
  }

  // ---------------------------------------------------------------- the four doors
  // Something burst at p. size: 1 for a tank's shell. way: which way it was going.
  blast(p, size = 1, way = null, by = null) { if (this.off || this._theirs(by)) return; const q = Math.sqrt(size); this.hit(p, SHELL * size, WIDE * q, way); }
  // A round that struck something other than a rig. h: what js/cannon.js `trace` says; kind: which gun.
  chip(h, kind, way, by) {
    if (this.off || this._theirs(by) || h.water) return; const k = CHIP[kind] || 4, p = h.p; if (h.tree) { this._tree(...h.tree, k, way); return; } if (h.loose) { this._hurt(h.loose, k, way); return; }
    for (const o of this._near(p[0], p[2], 2)) { if (o.kind !== "block" && o.kind !== "fence") continue; const q = this._wall(o, p); if (!q || q.d > 1.6) continue; if (o.kind === "fence") { this._hurt(o, k, way); return; } o.acc += k; if (o.acc >= 30) { const a = o.acc; o.acc = 0; this._strike(o, p, a, 0.55); } this._dust(p, o.col, 1); return; }
  }
  // A blow from something alive at p. power: 120 is a tank's shell.
  blow(p, power, r, way, by) { if (this.off || this._theirs(by)) return; this.hit(p, power, r, way, true); }
  // A giant puts its weight on whatever is under it. way: which way it goes.
  tread(p, r, way) { if (this.off) return; for (const o of this._near(p[0], p[2], r)) if (o.r && Math.hypot(o.x - p[0], o.z - p[2]) < r + o.r && p[1] < o.y + o.h + 2) this._break(o, way, { flat: true }); for (const c of this._cars(p[0], p[2], r + 1.5)) if (p[1] < this._moving(c).y + 2) this._wreck(c, way, true); this._trunks(p[0], p[2], r, (t, L, i) => { if (p[1] < L[i + 3] + 1) this._tree(t, L[i], L[i + 1], 999, way); }); }
  // A car that drives was struck by something that found it by itself (a fist, a pulse of Meridian's laser).
  struck(c, k, way, by) { if (!this.cells) this._index(); if (this.off || this._theirs(by) || !c.on) return; this._hurt(this._moving(c), k, way); }

  hit(p, dmg, r, way = null, solid = false) {
    const [x, y, z] = p, out = (X, Z) => { const a = X - x, b = Z - z, l = Math.hypot(a, b); return l > 0.3 ? [a / l, 0, b / l] : way || [1, 0, 0]; }, k = d => 1 - 0.75 * clamp(d / r, 0, 1); let walls = [];
    for (const o of this._near(x, z, r + 2)) {
      if (o.kind === "block" || o.kind === "fence") { const q = this._wall(o, p); if (q && q.d < r * 0.6 + (solid ? 1.6 : 0.9)) walls.push([q.d, o, q]); continue; }
      let d = Infinity; for (const q of o.dots || [[o.x, o.z]]) d = Math.min(d, Math.hypot(q[0] - x, q[1] - z) - o.r); d = Math.hypot(Math.max(0, d), Math.max(0, y - o.y - o.h, o.y - 1 - y)); if (d < r) this._hurt(o, dmg * k(d), out(o.x, o.z));
    }
    this._trunks(x, z, r, (t, L, i, d) => { if (y < L[i + 3] + 1) this._tree(t, L[i], L[i + 1], dmg * k(d), out(L[i], L[i + 1])); });
    walls.sort((a, b) => a[0] - b[0]); walls.slice(0, 3).forEach(([d, o], i) => { const m = dmg * (i ? 0.4 : 1) * (1 - 0.5 * clamp(d / r, 0, 1)); if (o.kind === "fence") this._hurt(o, m, way); else this._strike(o, p, m); });
    const C = this.g.city; if (C && C.detail && C.detail.clear) C.detail.clear(x, y, z, r * 0.55); if (C && C.traffic) { for (const c of this._cars(x, z, r + 3)) { const o = this._moving(c); let d = Infinity; for (const q of o.dots) d = Math.min(d, Math.hypot(q[0] - x, q[1] - z) - o.r); d = Math.hypot(Math.max(0, d), Math.max(0, y - o.y - o.h, o.y - 1 - y)); if (d < r) this._hurt(o, dmg * k(d), out(c.x, c.z)); } this._shove(C.traffic, x, z, r + 3, dmg); }
  }

  // ---------------------------------------------------------------- cars that drive (js/city-traffic.js)
  _cars(x, z, r) { const T = this.g.city && this.g.city.traffic, out = []; if (T) for (const c of T.cars) if (c.on && Math.abs(c.x - x) < r + c.ex && Math.abs(c.z - z) < r + c.ex) out.push(c); return out; }
  // One of them as the other things here are kept: where it is now, and how much it has left
  _moving(c) { const o = c.hit || (c.hit = { kind: "moving", drive: c, hp: HOLDS.car, r: 0.95, h: ROOF[c.shape], dots: Array.from({ length: c.ex ? 7 : 3 }, () => [0, 0]) }), s = Math.sin(c.yaw), k = Math.cos(c.yaw), tx = c.tx * k - c.tz * s, tz = c.tz * k + c.tx * s; o.x = c.x; o.z = c.z; o.y = this.g.city.Y(c.x, c.z); o.dots.forEach((q, i) => { const e = (i - (o.dots.length - 1) / 2) * 1.3; q[0] = c.x + tx * e; q[1] = c.z + tz * e; }); return o; }
  // Your rig ran into a car at h m/s (vx, vz: how it was going): a light one at 45 mph is enough, and the heavier the rig the less it takes. At 30 mph a car smokes, and the next knock ends it.
  ram(c, v, h, vx, vz) { if (this.off || v !== this.g.veh || !c.on) return; if (!this.cells) this._index(); const o = this._moving(c); o.ram = [v, vx, vz]; this._hurt(o, dent(v, h), [vx, 0, vz]); o.ram = null; }
  // The same for one that stands: met = [x, z of the post that stood for it, how hard]. A rig that breaks it goes on with what its weight leaves it.
  rammed(v, [x, z, h], vx, vz) {
    if (this.off || v !== this.g.veh || h < 5) return; for (const o of this._near(x, z, 1)) { if (o.kind !== "car" && o.kind !== "wreck" || !o.dots.some(q => Math.abs(q[0] - x) < 1e-3 && Math.abs(q[1] - z) < 1e-3)) continue;
      const d = norm([vx, 0, vz]), k = dent(v, h); if (o.kind === "car" && o.hp <= k && this.g.city.traffic) { this._break(o, d, { flat: 2 }); this._throw(o.x, o.z, -Math.sin(o.car.yaw), -Math.cos(o.car.yaw), o.car.kind, o.car.paint, d, false, [v, vx, vz]); } else this._hurt(o, k, d);
      if (o.gone) { const m = v.mass / (v.mass + 1600); v.v[0] = vx * m; v.v[2] = vz * m; } return; }
  }
  // It is done for: it goes up, is thrown a little way, and stands there burnt out. Its place in the traffic goes to another car, out of sight.
  _wreck(c, way, flat = false) {
    const C = this.g.city, d = norm(way), s = Math.sin(c.yaw), k = Math.cos(c.yaw), tx = c.tx * k - c.tz * s, tz = c.tz * k + c.tx * s, ram = c.hit && c.hit.ram, { x, z, shape, paint } = c; C.traffic.drop(c); this._throw(x, z, tx, tz, shape, paint, d, flat, ram);
  }
  // ram: the rig that ran into it, and how that was going: then it lands ahead and to one side, out of its way.
  _throw(x0, z0, tx, tz, shape, paint, d, flat, ram) {
    const C = this.g.city, far = flat ? 0 : 1 + R() * 2, turn = flat ? 0 : (R() - 0.5) * 1.1; let x = x0 + d[0] * far, z = z0 + d[2] * far; const room = (x, z) => C.clear ? C.clear(x, z, C.Y(x, z) + 0.6, 1.6, 6) : [x, z];
    if (ram) { const [v, vx, vz] = ram, on = 3 + 0.35 * Math.hypot(vx, vz), s0 = (x0 - v.p[0]) * -d[2] + (z0 - v.p[2]) * d[0] < 0 ? -1 : 1; let best = -1; for (const s of [s0, -s0]) { const q = room(x0 + d[0] * on - d[2] * 3.6 * s, z0 + d[2] * on + d[0] * 3.6 * s), a = Math.abs((q[0] - v.p[0]) * -d[2] + (q[1] - v.p[2]) * d[0]); if (a > best + (best < 0 ? 0 : 1)) { best = a; x = q[0]; z = q[1]; } } if (best < v.rig.w / 2 + 1 || this._rigAt(x, z)) flat = true; }      // (no room for it: it is run over)
    else { [x, z] = room(x, z); if (this._rigAt(x, z)) { x = x0; z = z0; } }
    const h = Math.atan2(tz, tx) + turn, was = [x0, z0], n = STREET.indexOf(shape); this._tell([5, r1(x), r1(z), Math.round(h * 100), n + (flat ? 100 : 0)]); this._stand(x, z, h, n, { flat, d, was, paint });
  }
  _rigAt(x, z) { const g = this.g, near = v => v && Math.hypot(v.p[0] - x, v.p[2] - z) < (v.L || 4.6) / 2 + 2; if (near(g.veh) || g.convoy && near(g.convoy.veh)) return true; for (const r of g.remotes.values()) if (r && near(r.veh)) return true; return false; }
  // A burnt car at (x, z) where none was parked: n is which shape, h which way its nose points.
  _stand(x, z, h, n, { flat = false, d = null, was = null, paint = [0.3, 0.3, 0.3], quiet = false } = {}) {
    const C = this.g.city, T = C.traffic, shape = STREET[n]; if (!T || !shape) return; const tx = Math.cos(h), tz = Math.sin(h), M = new THREE.Matrix4(); T.pose(M.elements, x, z, tx, tz);
    const S = this.shapes || (this.shapes = new Map()); let geo = S.get(shape); if (!geo) S.set(shape, geo = [cityCar(shape, true), this.low ? null : cityCar(shape)]);
    const long = shape === "bus" ? 3.1 : 0, e = 2.3 + long, o = { kind: "car", drove: true, n, a: h, x, z, y: M.elements[13], r: 0.95, h: ROOF[shape], hp: 0, long, dots: (long ? [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5] : [-1.25, 1.25]).map(q => [x + tx * q, z + tz * q]), geo, car: { m: { geometry: geo[0] }, M, paint }, was };
    for (const q of o.dots) C._dot(q[0], q[1], 0.95, o.y + o.h); C._room = null; this._over(o, x - e, z - e, x + e, z + e); this.drove.push(o); this._car(o, norm(d), flat, quiet); if (!flat) T.wrecks.push(o.road = { on: true, x, z, tx, tz, v: 0, ex: long, al: null });
    // (so many and no more: the one that has lain longest out of the way is cleared)
    const c = this.g.camera.position; while (this.drove.length > this.most.cars) { const i = this.drove.findIndex(q => Math.hypot(q.x - c.x, q.z - c.z) > 70); this._tow(this.drove[Math.max(0, i)]); }
  }
  _tow(o) { const C = this.g.city; if (!o.gone) for (const q of o.dots) C.undot(q[0], q[1]); o.gone = true; this._drop(o.shell); o.shell = null; this._clearRoad(o); this.fires = this.fires.filter(f => f.o !== o); this.falls = this.falls.filter(f => !f.car || f.o !== o); this.drove.splice(this.drove.indexOf(o), 1); const e = 3.3 + (o.long || 0); for (let i = Math.floor((o.x - e) / CELL); i <= Math.floor((o.x + e) / CELL); i++) for (let j = Math.floor((o.z - e) / CELL); j <= Math.floor((o.z + e) / CELL); j++) { const c = this.cells.get(KEY(i, j)), n = c ? c.indexOf(o) : -1; if (n >= 0) c.splice(n, 1); } }
  _clearRoad(o) { const W = this.g.city.traffic.wrecks, i = W.indexOf(o.road); if (i >= 0) W.splice(i, 1); }
  // Those that are left standing are thrown, and stop.
  _shove(T, x, z, r, dmg) { for (const c of T.cars) { if (!c.on) continue; const a = c.x - x, b = c.z - z, l = Math.hypot(a, b); if (l > r || l < 0.1) continue; const k = clamp(dmg / 120, 0.2, 1.5) * 9 * (1 - l / r); c.kx += a / l * k; c.kz += b / l * k; c.kw += (R() - 0.5) * k * 0.4; c.v = 0; c.hold = Math.max(c.hold, 2.5); } }
  // The nearest of a building's walls to a point: { w, s metres along it, t metres up it, d how far off }
  _wall(o, p) {
    let best = null; for (const w of o.walls) { const dx = (w.bx - w.ax) / w.l, dz = (w.bz - w.az) / w.l, s = clamp((p[0] - w.ax) * dx + (p[2] - w.az) * dz, 0, w.l), d = Math.hypot(p[0] - w.ax - dx * s, p[2] - w.az - dz * s), t = p[1] - w.y0, v = Math.max(0, t - (w.y1 - w.y0), -t), e = Math.hypot(d, v); if (!best || e < best.d) best = { w, s, t: clamp(t, 0, w.y1 - w.y0), d: e }; }
    // over the roof, or already inside
    if (best && o.kind === "block" && p[0] > o.x0 && p[0] < o.x1 && p[2] > o.z0 && p[2] < o.z1 && inside(o, p[0], p[2])) { const v = Math.max(0, p[1] - o.top, o.base - p[1]); if (v < best.d) best.d = v; } return best;
  }

  // ---------------------------------------------------------------- what stands by itself
  _hurt(o, k, way) { if (o.gone) return; o.hp -= k; if (o.hp <= 0) { if (o.drive) this._wreck(o.drive, way); else this._break(o, way, {}); } else if ((o.kind === "car" || o.drive) && !o.smoke && o.hp < HOLDS.car * 0.5) { o.smoke = true; this.fires.push({ p: [o.x, o.y + 1.1, o.z], t: 25, k: 0.35, o }); } }
  _break(o, way, { flat = false, quiet = false, told = false } = {}) {
    if (o.gone) return; const C = this.g.city, d = norm(way); if (!told) this._tell(o.kind === "fence" ? [4, o.i] : [1, r1(o.x), r1(o.z), Math.round(d[0] * 100), Math.round(d[2] * 100), +flat]);
    if (o.kind === "fence") { o.gone = true; this.fences.add(o.i); this._hide(o.mesh, o.v0, o.v1); this._unwall(o); if (!quiet) { const n = Math.ceil((o.y1 - o.y0) * Math.hypot(o.bx - o.ax, o.bz - o.az) / 1.4); for (let i = 0; i < Math.min(16, n); i++) { const u = R(); this._bit([o.ax + (o.bx - o.ax) * u, o.y0 + R() * (o.y1 - o.y0), o.az + (o.bz - o.az) * u], d, 4, [0.55, 0.53, 0.48], 0.45); } this._dust([(o.ax + o.bx) / 2, o.y0 + 1, (o.az + o.bz) / 2], [0.6, 0.58, 0.53], 8); this._thud([o.ax, o.y0, o.az], 5); } return; }
    if (o.kind === "car" || o.kind === "wreck") return this._car(o, d, flat, quiet);
    o.gone = true; this.down.push(o); for (const q of o.dots || [[o.x, o.z]]) C.undot(q[0], q[1]); this._unsite(o.x, o.z); const parts = o.parts.map(([m, i]) => this._lift(m, i)); if (!quiet) this._fall(parts, o, d, o.kind === "tree"); else this._stump(o);
  }
  // Takes one of an instanced mesh's things out of it, and gives what is needed to draw it alone.
  _lift(m, i) { const M = new THREE.Matrix4(); m.getMatrixAt(i, M); const c = m.instanceColor ? m.instanceColor.array.slice(i * 3, i * 3 + 3) : null; m.setMatrixAt(i, ZERO); m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.needsUpdate = true; return { geo: m.geometry, mat: m.material, depth: m.customDepthMaterial, M, c, cast: m.castShadow }; }
  // A parked car: it goes up with a bang and is a burnt shell, which a second hit breaks up. Under a giant's foot it is flat.
  _car(o, d, flat, quiet) {
    const g = this.g, C = g.city, c = o.car, again = o.kind === "wreck"; if (again) { o.gone = true; for (const q of o.dots) C.undot(q[0], q[1]); if (o.drove) this._tow(o); else { this.down.push(o); this._drop(o.shell); } this.fires = this.fires.filter(f => f.o !== o); if (!quiet) { for (let i = 0; i < 12; i++) this._bit([o.x + R() - 0.5, o.y + 0.5 + R(), o.z + R() - 0.5], d, 6, [0.06, 0.055, 0.05], 0.4); this._dust([o.x, o.y + 1, o.z], [0.12, 0.12, 0.12], 8); } return; }
    const M = c.M.clone(); if (!o.drove) { c.M = ZERO; c.m.setMatrixAt(c.j, ZERO); c.m.instanceMatrix.needsUpdate = true; C.parked.at = null; c.gone = true; }
    if (flat === 2) { o.flat = 2; o.gone = true; this.down.push(o); for (const q of o.dots) C.undot(q[0], q[1]); this.fires = this.fires.filter(f => f.o !== o); return; }      // (knocked away: it lies somewhere else, and is told of by itself)
    if (!this.burnt) this.burnt = new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.9, metalness: 0.25 });
    const s = new THREE.Mesh(c.m.geometry, this.burnt); s.matrixAutoUpdate = false; s.castShadow = !this.low; s.receiveShadow = true; const squash = flat ? 0.3 : 0.84; M.multiply(new THREE.Matrix4().makeScale(1.02, squash, 1)); s.matrix.copy(M); this.own.add(s); o.shell = s; o.kind = "wreck"; o.hp = HOLDS.wreck; o.h *= squash; this.wrecks = (this.wrecks || 0) + 1;
    if (flat) { o.flat = +flat; for (const q of o.dots) C.undot(q[0], q[1]); o.gone = true; if (!o.drove) this.down.push(o); if (!quiet) { this._dust([o.x, o.y + 0.6, o.z], [0.3, 0.29, 0.28], 6); this._thud([o.x, o.y, o.z], 7); for (let i = 0; i < 6; i++) this._bit([o.x, o.y + 0.8, o.z], d, 4, c.paint, 0.3); } return; }
    if (quiet) return; const at = [o.x, o.y + 0.7, o.z]; this._boom(at, 0.55); for (let i = 0; i < 8; i++) this._bit(at, null, 8, i < 4 ? c.paint : [0.05, 0.05, 0.05], 0.35); s.userData.hop = { t: 0, M: M.clone(), y: 1.1 + R() * 0.7, yaw: o.drove ? 0 : (R() - 0.5) * 0.5, roll: (R() - 0.5) * 0.3, dx: o.was ? o.was[0] - o.x : 0, dz: o.was ? o.was[1] - o.z : 0 }; this.falls.push({ car: s, o, t: 0 }); this.fires.push({ p: at, t: this.low ? 9 : 20, k: 1, o });
    this.later.push({ t: 0.18 + R() * 0.2, go: () => this.hit(at, 42, 4.2) });      // (the next one along smokes, and does not go up with it)
  }
  // Fire and a bang, without throwing anybody: that is the weapon's own affair.
  _boom(p, k) { const g = this.g, K = g.guns(), q = Math.sqrt(k); K._fire([[p[0], p[1] + 0.8, p[2], 3.6 * q, 0xffa040], [p[0], p[1] + 0.8, p[2], 2 * q, 0xfff0c8], [p[0] + 0.8, p[1] + 1.8, p[2], 2.2 * q, 0xff7a22], [p[0] - 0.7, p[1] + 1.4, p[2] + 0.6, 2 * q, 0xff6a1a]], 0.42, 0.45, 1.3); if (K._bang) K._bang(p, 0.7 * q, true); for (let i = 0; i < (this.low ? 10 : 26); i++) { const a = R() * 6.283, s = 2 + R() * 4, c = 0.1 + R() * 0.1; g.parts.emit(p[0], p[1] + 0.4, p[2], Math.cos(a) * s, 3 + R() * 6, Math.sin(a) * s, c, c, c, 0.8, 1 + R(), 1.8 + R() * 1.6, -0.6, 2); } }

  // ---------------------------------------------------------------- falling
  _fall(parts, o, d, leaves) {
    const g = this.g, c = g.camera.position, far = Math.hypot(c.x - o.x, c.z - o.z); this._stump(o); if (far > 420) return; if (this.falls.length >= this.most.falls) { const f = this.falls.find(q => !q.car); if (f) this._land(f, true); }
    const grp = new THREE.Group(); for (const q of parts) { let m; if (q.mesh) m = q.mesh; else { m = new THREE.InstancedMesh(q.geo, q.mat, 1); m.setMatrixAt(0, q.M); if (q.c) m.setColorAt(0, new THREE.Color(...q.c)); if (q.depth) m.customDepthMaterial = q.depth; } m.frustumCulled = false; m.castShadow = q.cast && !this.low; m.receiveShadow = true; grp.add(m); } grp.matrixAutoUpdate = false; this.own.add(grp);
    const w = g.world, L = o.h * (leaves ? 0.6 : 0.95), y1 = w.height(o.x + d[0] * L, o.z + d[2] * L), end = clamp(Math.PI / 2 - Math.atan2(y1 - o.y, L) - (leaves ? 0.1 : 0.03), 0.9, 2); this.falls.push({ grp, o, d, a: 0.03, w: 0.25 + 1.2 / o.h, end, h: o.h, leaves }); this._bark(o, leaves);
  }
  _bark(o, leaves) { for (let i = 0; i < 5; i++) this._bit([o.x, o.y + 0.7, o.z], null, 3, leaves ? [0.34, 0.24, 0.15] : [0.1, 0.12, 0.11], 0.16); if (this.g.sound.knock) this.g.sound.knock(this._loud([o.x, o.y, o.z])); }
  _stump(o) {      // what is left standing where it broke
    if (o.kind !== "tree") return; if (!this.stumps) { const geo = new THREE.CylinderGeometry(0.85, 1.12, 1, 8); geo.translate(0, 0.5, 0); this.stumps = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x6d5238, roughness: 1 }), 96); this.stumps.count = 0; this.stumps.frustumCulled = false; this.stumps.receiveShadow = true; this.own.add(this.stumps); this.stumpN = 0; }
    const S = this.stumps, r = Math.max(0.12, o.r * 0.9); S.setMatrixAt(this.stumpN % 96, new THREE.Matrix4().compose(new THREE.Vector3(o.x, o.y - 0.15, o.z), new THREE.Quaternion().setFromAxisAngle(UP, o.x), new THREE.Vector3(r, 0.45 + (o.x * 7 % 1 + 1) % 1 * 0.35, r))); this.stumpN++; S.count = Math.min(96, this.stumpN); S.instanceMatrix.needsUpdate = true;
  }
  _land(f, now) { this.falls.splice(this.falls.indexOf(f), 1); if (f.car) return; if (!now) { const n = this.low ? 5 : 14, w = this.g.world; for (let i = 0; i < n; i++) { const u = (0.35 + 0.65 * R()) * f.h, x = f.o.x + f.d[0] * u + (R() - 0.5) * 2, z = f.o.z + f.d[2] * u + (R() - 0.5) * 2, c = f.leaves ? [0.2, 0.26, 0.1] : [0.4, 0.37, 0.33]; this.g.parts.emit(x, w.height(x, z) + 0.3, z, (R() - 0.5) * 4, 1 + R() * 2.5, (R() - 0.5) * 4, ...c, 0.7, 0.25 + R() * 0.6, 1 + R(), f.leaves ? 1.5 : 0, 1.8); } this._thud([f.o.x, f.o.y, f.o.z], f.leaves ? 5 : 3.5); } this.lie.push({ grp: f.grp, t: 0 }); while (this.lie.length > this.most.lie) this._clear(this.lie.shift()); }
  _clear(l) { this.own.remove(l.grp); for (const m of l.grp.children) { if (m.userData.mine) m.geometry.dispose(); if (m.dispose) m.dispose(); } }
  _drop(m) { if (m) { this.own.remove(m); if (m.userData.mine) m.geometry.dispose(); } }

  // ---------------------------------------------------------------- the trees of a trail (js/scenery.js draws them, a square at a time)
  _tree(t, x, z, k, way, { quiet = false, told = false } = {}) {
    const w = this.g.world, L = w.trees.get(t); if (!L) return false; let i = 0; while (i < L.length && !(L[i] === x && L[i + 1] === z)) i += 4; if (i >= L.length) return false; const id = r1(x) + "," + r1(z), r = L[i + 2], hp = (this.worn.get(id) ?? 30 + 90 * r) - k; if (hp > 0) { this.worn.set(id, hp); return false; }
    const F = this.g.forest, parts = F && F.fell ? F.fell(t, x, z) : []; if (!parts.length) { this.worn.set(id, Infinity); return false; } const d = norm(way), y = w.ground(x, z), o = { kind: "tree", x, z, y, r, h: Math.max(2, L[i + 3] - y) }; L.splice(i, 4); this.felled.push([x, z]); this._unsite(x, z); if (!told) this._tell([1, r1(x), r1(z), Math.round(d[0] * 100), Math.round(d[2] * 100), 0]); if (quiet) for (const q of parts) { if (q.mesh) q.mesh.geometry.dispose(); } else this._fall(parts, o, d, true); return true;
  }
  // A square of the trail has been planted again: what was felled there stays down.
  replant(tile, trunks) { if (!this.felled.length) return; const F = this.g.forest; if (!F || !F.fell) return; for (const [x, z] of this.felled) for (let i = trunks.length - 4; i >= 0; i -= 4) if (Math.abs(trunks[i] - x) < 0.5 && Math.abs(trunks[i + 1] - z) < 0.5) { for (const q of F.fell(tile, trunks[i], trunks[i + 1])) if (q.mesh) q.mesh.geometry.dispose(); trunks.splice(i, 4); } }

  // ---------------------------------------------------------------- buildings
  // A building is struck at p: it loses that much, and has a hole in the wall there. `small`: how wide at the most.
  _strike(o, p, dmg, small = 3.2, { quiet = false, told = false } = {}) {
    if (o.gone || !(dmg > 0)) return; if (!told) this._tell([2, o.i, r1(p[0]), r1(p[1]), r1(p[2]), Math.round(dmg)]); o.hp -= dmg; this.hurt.set(o.i, o); if (o.hp <= 0) return this._collapse(o, { quiet, told });
    const q = this._wall(o, p); if (!q || !q.w.v1 || o.b.r === "obelisk") return; const r = clamp(1.5 * Math.sqrt(dmg / 100), 0.45, small); if (this._hole(o, q, r)) this._patch(o);
    if (quiet) return; const w = q.w, at = [w.ax + (w.bx - w.ax) * q.s / w.l + w.nx * 0.4, w.y0 + q.t, w.az + (w.bz - w.az) * q.s / w.l + w.nz * 0.4], n = Math.round(clamp(dmg / 9, 2, 16)); for (let i = 0; i < n; i++) this._bit([at[0] + (R() - 0.5) * r, at[1] + (R() - 0.5) * r, at[2] + (R() - 0.5) * r], [w.nx, 0, w.nz], 5, o.col, 0.2 + 0.28 * r * R()); this._dust(at, o.col, n); if (o.hp < o.full * 0.45 && !o.burns && dmg > 40) { o.burns = true; this.fires.push({ p: [at[0], at[1], at[2]], t: 45, k: 1.3, o }); }
  }
  // Room for a hole r across its half at (s, t) on a wall, or the one that is there grows. Says whether anything changed.
  _hole(o, { w, s, t }, r) {
    const H = w.y1 - w.y0, L = o.holes.get(w) || [], room = Math.min(w.l, H) / 2 - 0.25; if (room < 0.4) return false; r = Math.min(r, room / 1.3);
    let n = null; for (const h of L) if (Math.hypot(h.s - s, h.t - t) < (h.r + r) * 1.9 && (!n || Math.hypot(h.s - s, h.t - t) < Math.hypot(n.s - s, n.t - t))) n = h;
    if (n) { const to = Math.min(room / 1.3, 4.2, Math.sqrt(n.r * n.r + r * r * 0.7)); if (to < n.r + 0.05) return false; const S = clamp(n.s, to * 1.3, w.l - to * 1.3), T = clamp(n.t, to * 1.3, H - to * 1.3); for (const h of L) if (h !== n && Math.hypot(h.s - S, h.t - T) < (h.r + to) * 1.9) return false; n.r = to; n.s = S; n.t = T; return true; }
    if (L.length >= (this.low ? 4 : 9)) return false; L.push({ s: clamp(s, r * 1.3, w.l - r * 1.3), t: clamp(t, r * 1.3, H - r * 1.3), r, seed: o.i + L.length * 3.7 + s }); o.holes.set(w, L); return true;
  }
  // The walls of a building that have holes in them, drawn again with the holes cut out: soot round each, the thickness of the wall, and the dark behind.
  _patch(o) {
    const B = new Buf(), K = 1.75; for (const [w, L] of o.holes) {
      if (!w.cut) { w.cut = true; this._hide(o.mesh, w.v0, w.v1); } const H = w.y1 - w.y0, dx = (w.bx - w.ax) / w.l, dz = (w.bz - w.az) / w.l, P = (s, t, d = 0) => [w.ax + dx * s - w.nx * d, w.y0 + t, w.az + dz * s - w.nz * d], U = (s, t) => [w.u0 + (w.u1 - w.u0) * s / w.l, w.y0 - (w.g ?? o.g1) + t], V = (s, t) => new THREE.Vector2(s, t); B.h = o.eave - (w.g ?? o.g1);
      const tri = (a, b, c, col, win) => B.tri(P(...a), P(...b), P(...c), col, win ? o.b.s : STYLE_ROOF, o.b.c, win, U(a[0], a[1]), U(b[0], b[1]), U(c[0], c[1]), w.nx, 0, w.nz);
      const rings = L.map(h => { const J = ragged(h.r > 1 ? 15 : 9, h.seed); return { h, inn: J.map(q => [clamp(h.s + q[0] * h.r, 0.06, w.l - 0.06), clamp(h.t + q[1] * h.r, 0.06, H - 0.06)]), out: J.map(q => [clamp(h.s + q[0] * h.r * K, 0.03, w.l - 0.03), clamp(h.t + q[1] * h.r * K, 0.03, H - 0.03)]) }; });
      const edge = [V(0, 0), V(w.l, 0), V(w.l, H), V(0, H)], all = [[0, 0], [w.l, 0], [w.l, H], [0, H], ...rings.flatMap(r => r.out)]; for (const f of THREE.ShapeUtils.triangulateShape(edge, rings.map(r => r.out.map(q => V(q[0], q[1]))))) tri(all[f[0]], all[f[1]], all[f[2]], w.col, w.win);
      for (const { h, inn, out } of rings) { const n = inn.length, soot = w.col.map(c => c * 0.2), wall = [0.33, 0.31, 0.29], dark = [0.035, 0.03, 0.028], thick = Math.min(0.45, h.r * 0.5), deep = Math.min(3, 0.8 + h.r), C = [h.s, h.t];
        const shade = (from, cols) => { for (let i = 0; i < cols.length; i++) B.c.splice(from + i * 3, 3, ...cols[i]); };
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, face = (a, b, c, col, want) => B.tri(a, b, c, col, STYLE_ROOF, o.b.c, 0, [0, 0], [0, 0], [0, 0], ...want);
          for (const [a, b, c, ins] of [[out[i], out[j], inn[j], [0, 0, 1]], [out[i], inn[j], inn[i], [0, 1, 1]]]) { const at = B.c.length, p0 = B.p.length; tri(a, b, c, w.col, w.win); if (B.c.length > at) { const A = P(...a), two = Math.abs(B.p[p0 + 3] - P(...b)[0]) + Math.abs(B.p[p0 + 4] - P(...b)[1]) + Math.abs(B.p[p0 + 5] - P(...b)[2]) < 1e-9; void A; const q = two ? ins : [ins[0], ins[2], ins[1]]; shade(at, q.map(v => v ? soot : w.col)); } }
          const a = inn[i], b = inn[j], mx = C[0] - (a[0] + b[0]) / 2, my = C[1] - (a[1] + b[1]) / 2, want = [dx * mx, my, dz * mx]; face(P(a[0], a[1]), P(b[0], b[1]), P(b[0], b[1], thick), wall, want); face(P(a[0], a[1]), P(b[0], b[1], thick), P(a[0], a[1], thick), wall, want);
          face(P(a[0], a[1], thick), P(b[0], b[1], thick), P(b[0], b[1], deep), dark, want); face(P(a[0], a[1], thick), P(b[0], b[1], deep), P(a[0], a[1], deep), dark, want); face(P(a[0], a[1], deep), P(b[0], b[1], deep), P(C[0], C[1], deep), dark, [w.nx, 0, w.nz]); } } }
    if (o.patch) { o.patch.geometry.dispose(); o.patch.geometry = B.geometry(); } else { o.patch = new THREE.Mesh(B.geometry(), o.mesh.material); o.patch.castShadow = !this.low; o.patch.receiveShadow = true; o.patch.userData.mine = true; this.own.add(o.patch); }
  }
  // Nothing of a stretch of a mesh is drawn any more.
  _hide(m, v0, v1) { const a = m.geometry.attributes.position; a.array.fill(0, v0 * 3, v1 * 3); a.addUpdateRange(v0 * 3, (v1 - v0) * 3); a.needsUpdate = true; if (!m.userData.ranged) { m.userData.ranged = true; a.onUpload(() => a.clearUpdateRanges()); } }
  _unwall(o) { const C = this.g.city; for (const w of o.walls) C.unseg(w.ax, w.az, w.bx, w.bz); const T = this.g.veh && this.g.veh.tracks, S = T && T.sites; if (S && S.raze) S.raze(o); const H = this.g.hunt && this.g.hunt.sites; if (H) H.raze(o); }
  // What a climber's web could hold to is gone with it.
  _unsite(x, z) { const T = this.g.veh && this.g.veh.tracks, S = T && T.sites; if (S && S.unpost) S.unpost(x, z); }

  _collapse(o, { quiet = false, told = false } = {}) {
    if (o.gone) return; o.gone = true; o.hp = 0; this.hurt.set(o.i, o); const g = this.g, C = g.city; if (!told) this._tell([3, o.i]); C.down.add(o.b); this.fires = this.fires.filter(f => f.o !== o);
    // what is left of it goes into a mesh of its own, and that is what goes down
    const P = o.mesh.geometry.attributes, geo = new THREE.BufferGeometry(); if (!quiet) for (const k of ["position", "normal", "color", "aUv", "aSt"]) geo.setAttribute(k, cut(P[k], o.v0, o.v1)); if (!quiet && o.list) geo.setIndex(Array.from(o.mesh.geometry.index.array.subarray(...o.list), v => v - o.v0));
    this._hide(o.mesh, o.v0, o.v1); this._unwall(o); if (o.gilt) { this._hide(C.gilt, ...o.gilt); } if (o.figure) o.figure.visible = false; if (C.detail && C.detail.raze) C.detail.raze(o.i); C._room = null;
    const ground = !(o.b.m > 2.5), top = clamp(0.8 + (o.eave - o.g1) * 0.06, 0.9, 2.6); let heap = null; if (ground) { heap = this._heap(o, top); heap.k = quiet ? 1 : 0.02; this._shape(heap); const W = g.world; if (!W.heaps) W.heaps = new Heaps(); W.heaps.add(heap); }
    // whatever was built on top of it comes down with it, and what is mapped twice over in the same place, if it is no taller
    for (const q of C.blocks) if (q !== o && !q.gone && (q.b.m > 0 || q.top < o.top + 2.5) && q.cx > o.x0 && q.cx < o.x1 && q.cz > o.z0 && q.cz < o.z1 && inside(o, q.cx, q.cz)) this._collapse(q, { quiet, told: true });
    if (quiet) { this._drop(o.patch); o.patch = null; return; }
    const m = new THREE.Mesh(geo, o.mesh.material); m.castShadow = !this.low; m.userData.mine = true; const grp = new THREE.Group(); grp.add(m); if (o.patch) { this.own.remove(o.patch); grp.add(o.patch); o.patch = null; } grp.userData.at = [o.cx, o.g1, o.cz]; this.own.add(grp);
    const H = o.top - o.base, T = 1.5 + Math.sqrt(H) * 0.36, wide = Math.hypot(o.x1 - o.x0, o.z1 - o.z0) / 2; this.sinks.push({ o, grp, heap, t: 0, T, H, ax: (R() - 0.5) * 0.09, az: (R() - 0.5) * 0.09, wide, puff: 0 }); this._thud([o.cx, o.g1, o.cz], 12); const K = g.guns(); if (K._bang) K._bang([o.cx, o.g1 + 2, o.cz], 1.2, true);
    for (let i = 0; i < (this.low ? 10 : 34); i++) { const w = o.walls[Math.floor(R() * o.walls.length)], u = R(); if (w) this._bit([w.ax + (w.bx - w.ax) * u + w.nx, w.y0 + (w.y1 - w.y0) * R() * 0.7, w.az + (w.bz - w.az) * u + w.nz], [w.nx, 0, w.nz], 5 + R() * 5, o.col, 0.4 + R() * 0.8); }
  }
  // The rubble: a mound of broken wall, and slabs lying on it.
  _heap(o, top) {
    const w = this.g.world, h = heapOf(o.X, o.Z, top, o.i % 17), nx = h.nx + 1, nz = h.nz + 1, geo = new THREE.BufferGeometry(), pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = []; h.g = new Float32Array(nx * nz); const C = o.col.map((c, i) => 0.07 + 0.2 * (0.5 * c + 0.5 * [0.46, 0.42, 0.37][i]));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = h.x0 + i * h.s, z = h.z0 + j * h.s; h.g[k] = w.height(x, z); pos[k * 3] = x; pos[k * 3 + 2] = z; const v = 0.55 + 0.8 * R(), grey = R() < 0.45 ? 0.3 : 0; for (let q = 0; q < 3; q++) col[k * 3 + q] = (C[q] * (1 - grey) + 0.16 * grey) * v; if (i && j && (h.h[k] || h.h[k - 1] || h.h[k - nx] || h.h[k - nx - 1])) idx.push(k - nx - 1, k - 1, k, k - nx - 1, k, k - nx); }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); if (!this.rubble) { this.rubble = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }); this.slab = new THREE.MeshStandardMaterial({ roughness: 0.92 }); this.cube = new THREE.BoxGeometry(1, 1, 1); }
    h.mesh = new THREE.Mesh(geo, this.rubble); h.mesh.userData.mine = true; h.mesh.receiveShadow = true; this.own.add(h.mesh);
    const spots = []; for (let k = 0; k < h.h.length; k++) if (h.h[k] > 0.15) spots.push(k); const n = Math.min(this.low ? 30 : 150, Math.max(24, Math.ceil(spots.length * 0.8))); if (!n) return h; const S = h.slabs = new THREE.InstancedMesh(this.cube, this.slab, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), c = new THREE.Color(); h.lay = [];
    for (let i = 0; i < n; i++) { const k = spots[Math.floor(R() * spots.length)], big = R() < 0.3, sc = new THREE.Vector3((big ? 1.5 : 0.6) + R() * (big ? 1.6 : 0.9), 0.14 + R() * 0.22, 0.5 + R() * (big ? 1.4 : 0.6)); E.set((R() - 0.5) * 0.7, R() * 6.28, (R() - 0.5) * 0.7); Q.setFromEuler(E); M.compose(new THREE.Vector3(pos[k * 3] + (R() - 0.5) * h.s, 0, pos[k * 3 + 2] + (R() - 0.5) * h.s), Q, sc); h.lay.push(k); S.setMatrixAt(i, M); const v = 0.6 + R() * 0.7, t = R(); S.setColorAt(i, t < 0.55 ? c.setRGB(C[0] * v * 1.25, C[1] * v * 1.25, C[2] * v * 1.25) : t < 0.9 ? c.setRGB(0.24 * v, 0.23 * v, 0.215 * v) : c.setRGB(0.16 * v, 0.1 * v, 0.07 * v)); }
    S.castShadow = !this.low; S.receiveShadow = true; S.frustumCulled = false; this.own.add(S); return h;
  }
  _shape(h) { const p = h.mesh.geometry.attributes.position, n = h.h.length; for (let k = 0; k < n; k++) p.array[k * 3 + 1] = h.g[k] + (h.h[k] ? h.h[k] * h.k : -0.25); p.needsUpdate = true; if (h.slabs) { const a = h.slabs.instanceMatrix.array; for (let i = 0; i < h.lay.length; i++) a[i * 16 + 13] = h.g[h.lay[i]] + h.h[h.lay[i]] * h.k + 0.02 - (1 - h.k) * 1.5; h.slabs.instanceMatrix.needsUpdate = true; } if (h.k >= 1) h.mesh.geometry.computeBoundingSphere(); else h.mesh.frustumCulled = h.k >= 1; }

  // ---------------------------------------------------------------- bits, dust, noise
  _loud(p) { const c = this.g.camera.position; return 1 / (1 + Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]) / 30); }
  _thud(p, k) { const g = this.g, n = this._loud(p); g.sound.thump(k * n); if (k > 6 && n > 0.25) g.feel.tap(Math.min(1, k * n / 10), true); }
  _dust(p, c, n) { const P = this.g.parts, k = this.low ? 0.5 : 1; for (let i = 0; i < n * k; i++) P.emit(p[0] + (R() - 0.5), p[1] + (R() - 0.5), p[2] + (R() - 0.5), (R() - 0.5) * 5, R() * 3, (R() - 0.5) * 5, 0.25 + c[0] * 0.5, 0.24 + c[1] * 0.5, 0.22 + c[2] * 0.5, 0.55, 0.4 + R() * 0.9, 0.9 + R() * 1.1, 0.4, 2); }
  // One flying piece. d: which way most of them go.
  _bit(p, d, v, c, size) {
    if (!this.chunks) { const n = this.most.bits; this.chunks = new THREE.InstancedMesh(lump(), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n); this.chunks.frustumCulled = false; this.chunks.castShadow = !this.low; for (let i = 0; i < n; i++) { this.chunks.setMatrixAt(i, ZERO); this.chunks.setColorAt(i, new THREE.Color(1, 1, 1)); } this.chunks.visible = false; this.own.add(this.chunks); this.bitN = 0; }
    const i = this.bitN++ % this.most.bits, a = R() * 6.283, k = v * (0.4 + 0.8 * R()), q = d ? 0.45 : 1, b = this.bits[i] = { p: [...p], v: [(d ? d[0] * k : 0) + Math.cos(a) * k * q, v * (0.3 + R() * 0.8), (d ? d[2] * k : 0) + Math.sin(a) * k * q], s: size * (0.6 + R() * 0.8), a: R() * 6, w: (R() - 0.5) * 14, t: 0, ax: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), f: 0.6 + R() * 0.8 }; void b; const s = 0.75 + R() * 0.4; this.chunks.setColorAt(i, new THREE.Color((0.06 + c[0] * 0.55) * s, (0.06 + c[1] * 0.55) * s, (0.055 + c[2] * 0.55) * s)); this.chunks.instanceColor.needsUpdate = true; this.chunks.visible = true;
  }
  // A great cloud: a soft picture that swells and thins
  _puff(p, r, T, vx = 0, vz = 0, c = 0xb0a798) {
    if (!this.cloud) { const q = document.createElement("canvas"); q.width = q.height = 128; const x = q.getContext("2d"); for (let i = 0; i < 46; i++) { const a = R() * 6.283, d = 34 * Math.sqrt(R()), X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, s = 14 + R() * 16, g = x.createRadialGradient(X, Y, 0, X, Y, s), v = 195 + R() * 60 | 0; g.addColorStop(0, "rgba(" + v + "," + v + "," + v + ",.42)"); g.addColorStop(1, "rgba(" + v + "," + v + "," + v + ",0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } this.cloud = new THREE.CanvasTexture(q); this.cloud.colorSpace = THREE.SRGBColorSpace; this.puffs = []; }
    if (this.puffs.length >= this.most.puffs) { const o = this.puffs.shift(); this.own.remove(o.m); o.m.material.dispose(); } const el = this.g.sky && this.g.sky.S ? this.g.sky.S.sunEl : 30, m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.cloud, color: new THREE.Color(c).multiplyScalar(clamp(0.16 + el / 24, 0.16, 1)), transparent: true, depthWrite: false, opacity: 0, rotation: R() * 6.283 })); m.position.set(...p); m.scale.setScalar(r); m.renderOrder = 7; this.own.add(m); this.puffs.push({ m, r, t: 0, T, vx, vz, w: (R() - 0.5) * 0.15 });
  }

  // ---------------------------------------------------------------- once a frame
  update(dt) {
    if (this.link) this.link.tick(dt); if (!dt) return; const g = this.g, w = g.world;
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) this.later.splice(i, 1)[0].go();
    for (const f of [...this.falls]) {
      if (f.car) { const h = f.car.userData.hop; h.t += dt; const u = Math.min(1, h.t / 0.9), y = h.y * 4 * u * (1 - u); f.car.matrix.copy(h.M); f.car.matrix.premultiply(new THREE.Matrix4().makeTranslation(h.dx * (1 - u), y, h.dz * (1 - u))).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, h.yaw * u, h.roll * Math.sin(u * 3.14)))); f.car.matrixWorldNeedsUpdate = true; if (u >= 1) { this._land(f); this._thud([h.M.elements[12], h.M.elements[13], h.M.elements[14]], 5); } continue; }
      f.w += Math.sin(Math.min(f.a + 0.06, 1.5)) * 11 / Math.max(3, f.h) * dt; f.a += f.w * dt; const done = f.a >= f.end; if (done) f.a = f.end; const o = f.o, B = new THREE.Matrix4().makeTranslation(-o.x, -o.y - 0.25, -o.z), A = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(f.d[2], 0, -f.d[0]), f.a); f.grp.matrix.makeTranslation(o.x, o.y + 0.25, o.z).multiply(A).multiply(B); f.grp.matrixWorldNeedsUpdate = true; if (done) this._land(f);
    }
    for (let i = this.sinks.length - 1; i >= 0; i--) { const s = this.sinks[i], o = s.o; s.t += dt; const u = Math.min(1, s.t / s.T), e = u * u * (0.35 + 0.65 * u), [cx, cy, cz] = s.grp.userData.at;
      s.grp.matrixAutoUpdate = false; const j = CALM || u > 0.9 ? 0 : 0.07; s.grp.matrix.makeTranslation(cx + (R() - 0.5) * j, cy - e * (s.H + 1), cz + (R() - 0.5) * j).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(s.ax * e, 0, s.az * e))).multiply(new THREE.Matrix4().makeTranslation(-cx, -cy, -cz)); s.grp.matrixWorldNeedsUpdate = true;
      if (s.heap) { s.heap.k = clamp(0.02 + u * 1.15 - 0.15, 0.02, 1); this._shape(s.heap); }
      if ((s.puff -= dt) <= 0 && u < 0.95) { s.puff = this.low ? 0.4 : 0.17; const a = R() * 6.283, d = s.wide * 0.75, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, size = clamp(s.wide * 1.25, 7, 34) * (0.8 + R() * 0.5); this._puff([x, o.g1 + size * 0.3, z], size, 5 + R() * 3, Math.cos(a) * 2.6, Math.sin(a) * 2.6, tint(o.col)); this._thud([cx, cy, cz], 6 + R() * 4); if (!CALM && g.hunt) g.hunt.jolt = Math.max(g.hunt.jolt || 0, 0.9 * this._loud([cx, cy, cz])); }
      if (u >= 1) { this.own.remove(s.grp); for (const m of s.grp.children) m.geometry.dispose(); if (s.heap) { s.heap.k = 1; s.heap.mesh.frustumCulled = true; this._shape(s.heap); s.heap.mesh.geometry.computeVertexNormals(); } this.sinks.splice(i, 1); } }
    if (this.puffs) for (let i = this.puffs.length - 1; i >= 0; i--) { const q = this.puffs[i]; q.t += dt; const u = q.t / q.T; if (u >= 1) { this.own.remove(q.m); q.m.material.dispose(); this.puffs.splice(i, 1); continue; } q.m.scale.setScalar(q.r * (0.5 + 0.9 * Math.sqrt(u))); q.m.position.x += q.vx * dt * (1 - u); q.m.position.z += q.vz * dt * (1 - u); q.m.position.y += dt * 0.8; q.m.material.rotation += q.w * dt; q.m.material.opacity = 0.85 * Math.min(1, u * 9) * (1 - u) * (1 - u * 0.3); }
    if (this.chunks && this.chunks.visible) { const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(); let any = false; for (let i = 0; i < this.bits.length; i++) { const b = this.bits[i]; if (!b) continue; any = true; b.t += dt; if (b.t > 9) { this.chunks.setMatrixAt(i, ZERO); this.bits[i] = null; continue; }
      if (!b.still) { b.v[1] -= 9.81 * dt; for (let j = 0; j < 3; j++) b.p[j] += b.v[j] * dt; b.a += b.w * dt; const y = w.height(b.p[0], b.p[2]) + b.s * 0.25; if (b.p[1] < y) { b.p[1] = y; if (b.v[1] < -2.5) { b.v[1] *= -0.28; b.v[0] *= 0.5; b.v[2] *= 0.5; b.w *= 0.5; } else b.still = true; } } else if (b.t < 8 && b.drawn) continue; b.drawn = !!b.still; const s = b.s * Math.min(1, 9 - b.t); M.compose(V.set(...b.p), Q.setFromAxisAngle(b.ax, b.a), S.set(s, s * b.f, s)); this.chunks.setMatrixAt(i, M); } this.chunks.instanceMatrix.needsUpdate = true; this.chunks.visible = any; }
    if (!this.low) for (const o of this.drove) if (o.shell) { const q = g.camera.position, n = Math.hypot(q.x - o.x, q.z - o.z) < 38 ? 1 : 0; if (o.shell.geometry !== o.geo[n]) o.shell.geometry = o.geo[n]; }      // (drawn finely only from near)
    // smoke and a little fire over what burns, for those near enough to see
    const c = g.camera.position; let lit = 0; for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i], m = f.o && f.o.drive; f.t -= dt; if (m) { f.p[0] = m.x; f.p[1] = g.city.Y(m.x, m.z) + 1.1; f.p[2] = m.z; } if (f.t <= 0 || m && m.hit !== f.o) { this.fires.splice(i, 1); continue; } if (lit >= (this.low ? 2 : 6) || Math.hypot(c.x - f.p[0], c.z - f.p[2]) > 160) continue; lit++; if ((f.n = (f.n || 0) - dt) > 0) continue; f.n = this.low ? 0.22 : 0.09; const a = 0.09 + R() * 0.08; g.parts.emit(f.p[0] + (R() - 0.5) * 1.2, f.p[1] + 0.3, f.p[2] + (R() - 0.5) * 1.2, (R() - 0.5), 1.8 + R() * 1.6, (R() - 0.5), a, a, a, 0.5, 0.7 + f.k * 0.8, 2.2 + R() * 1.4, -0.35, 0.7); if (f.k > 0.5 && f.t > 4) g.parts.emit(f.p[0] + (R() - 0.5) * 1.4, f.p[1], f.p[2] + (R() - 0.5) * 1.4, 0, 1.4 + R() * 1.4, 0, 1, 0.42 + R() * 0.25, 0.08, 0.9, 0.5 + R() * 0.5, 0.45, -0.5, 0.6); }
  }

  // ---------------------------------------------------------------- friends (js/ruin-link.js)
  _tell(rec) { if (this.link) this.link.say(rec); }
  // What another game says has happened. quiet: it was so before we came.
  take(r, quiet = false) {
    if (!this.cells) this._index(); const C = this.g.city, way = [(r[3] || 0) / 100, 0, (r[4] || 0) / 100];
    if (r[0] === 1) { const x = r[1] / 10, z = r[2] / 10; for (const o of this._near(x, z, 1)) if (o.r && Math.abs(o.x - x) < 0.3 && Math.abs(o.z - z) < 0.3) { this._break(o, way, { quiet, told: true, flat: r[5] || false }); return; } let done = false; this._trunks(x, z, 1.2, (t, L, i) => { if (!done) done = this._tree(t, L[i], L[i + 1], 1e6, way, { quiet, told: true }); }); if (!done && !C) this.felled.push([x, z]); return; }
    if (r[0] === 4) { const o = C && C.fences && C.fences[r[1]]; if (o) this._break(o, null, { quiet, told: true }); return; }
    if (r[0] === 5) { const x = r[1] / 10, z = r[2] / 10; if (!C || !C.traffic || this.drove.some(q => Math.hypot(q.x - x, q.z - z) < 1)) return; for (const c of this._cars(x, z, 5)) C.traffic.drop(c); this._stand(x, z, r[3] / 100, r[4] % 100, { flat: r[4] >= 100, quiet }); return; }
    const o = C && C.blocks && C.blocks[r[1]]; if (!o || o.gone) return; if (r[0] === 2) this._strike(o, [r[2] / 10, r[3] / 10, r[4] / 10], clamp(r[5], 0, 600), 3.2, { quiet, told: true }); else if (r[0] === 3) this._collapse(o, { quiet, told: true });
  }
  // All of it, for somebody who has just come
  whole() {
    const out = []; for (const o of this.down) out.push([1, r1(o.x), r1(o.z), 100, 0, o.flat || (o.shell ? 1 : 0)]); if (this.g.city) for (const o of this.g.city.loose || []) if (o.kind === "wreck" && !o.gone) out.push([1, r1(o.x), r1(o.z), 100, 0, 0]); for (const [x, z] of this.felled) out.push([1, r1(x), r1(z), 100, 0, 0]); for (const i of this.fences) out.push([4, i]); for (const o of this.drove) out.push([5, r1(o.x), r1(o.z), Math.round(o.a * 100), o.n + (o.gone ? 100 : 0)]);
    for (const o of this.hurt.values()) { if (o.gone) { out.push([3, o.i]); continue; } const all = [...o.holes].flatMap(([w, L]) => L.map(h => [w, h])), d = Math.min(600, (o.full - o.hp) / Math.max(1, all.length)); for (const [w, h] of all) out.push([2, o.i, r1(w.ax + (w.bx - w.ax) * h.s / w.l), r1(w.y0 + h.t), r1(w.az + (w.bz - w.az) * h.s / w.l), Math.round(d)]); } return out;
  }
  dispose() { if (this.link) this.link.dispose(); this.own.traverse(o => { if (o.userData.mine) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of [this.stumps, this.chunks]) if (m) { m.geometry.dispose(); m.material.dispose(); } for (const q of this.puffs || []) q.m.material.dispose(); if (this.shapes) for (const q of this.shapes.values()) for (const g of q) if (g) g.dispose(); for (const k of ["burnt", "rubble", "slab", "cube", "cloud"]) if (this[k]) this[k].dispose(); this.own.removeFromParent(); if (this.g.world.ruin === this) this.g.world.ruin = null; this.g.world.heaps = null; }
}
// A broken lump of wall: a box with its corners knocked about
function lump() { const g = new THREE.BoxGeometry(1, 0.8, 0.9).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.sin(x * 37 + y * 91 + z * 53) * 43758.5, k = 0.62 + 0.5 * (q - Math.floor(q)); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; }
const dent = (v, h) => h < 5 ? 0 : (h - 4) * 5 * clamp(Math.sqrt(v.mass / 1700), 0.25, 3);      // what running into a car at h m/s takes off it
const r1 = v => Math.round(v * 10), norm = d => { const l = d ? Math.hypot(d[0], d[2]) : 0; if (l > 0.05) return [d[0] / l, 0, d[2] / l]; const a = R() * 6.283; return [Math.cos(a), 0, Math.sin(a)]; }, tint = c => new THREE.Color(0.36 + c[0] * 0.22, 0.33 + c[1] * 0.22, 0.29 + c[2] * 0.22);
function inside(o, x, z) { const X = o.X, Z = o.Z; let hit = false; for (let i = 0, j = X.length - 1; i < X.length; j = i++) if ((Z[i] > z) !== (Z[j] > z) && x < (X[j] - X[i]) * (z - Z[i]) / (Z[j] - Z[i]) + X[i]) hit = !hit; return hit; }
