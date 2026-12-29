// Earth that can be moved (the owner, 2026-12-28: "see what you can do by having the excavator and the bulldozer actually move
// terrain around"). No drawing here: js/earth-view.js draws it, js/diggers.js is what digs.
//
// The ground stays as it was baked. On top of it lies a sheet of how much each spot has been dug down or heaped up, on a grid of
// CELL metres, kept in squares of SQ metres that exist only where something has been moved. `World.height` adds it in, so everything
// that stands on the ground (every rig, a shell, the camera) stands on the moved ground too, and it is the same ground that is drawn.
//  - What is taken out is counted in cubic metres and has to go somewhere: into a blade or a bucket, and from there back on the ground.
//  - Loose earth lies at the slope loose earth lies at (REPOSE) and slides until it does; the wall of a hole stands steeper (WALL).
//  - Rock, pavement and ice cannot be dug, nor can the ground right round a tree or a building. Earth can be tipped onto rock and road.
//  - Under the soil is bedrock: DEEP says how far down, by the kind of ground.
// Friends: `out` gathers what this game has changed, in centimetres, for js/earth-link.js to send; `take` puts in what another changed.
// Changes add up, so two people digging in one place end with the same hole whoever's news comes first.
import { DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT, ICE, PACKED } from "./surfaces.js";

export const CELL = 0.5, N = 16, SQ = CELL * N;
const AREA = CELL * CELL, HIGH = 5, SQUARES = 1400;      // m² to a cell; the highest heap, m; how many squares are kept (90,000 m²)
const REPOSE = 0.72, WALL = 2.4, SOUP = 0.3;             // slopes: loose earth, a cut wall, wet mud
const DEEP = []; DEEP[DIRT] = 3; DEEP[SAND] = 3.5; DEEP[MUD] = 2; DEEP[SNOW] = 2; DEEP[GRASS] = 3; DEEP[GRAVEL] = 1.6; DEEP[BED] = 1; DEEP[PACKED] = 1.5; DEEP[ROCK] = DEEP[ASPHALT] = DEEP[ICE] = 0;
// how hard each kind is to cut: kN to push a blade a metre wide a metre deep through it
export const TOUGH = []; TOUGH[DIRT] = 70; TOUGH[SAND] = 28; TOUGH[MUD] = 30; TOUGH[SNOW] = 10; TOUGH[GRASS] = 78; TOUGH[GRAVEL] = 85; TOUGH[BED] = 60; TOUGH[PACKED] = 25; TOUGH[ROCK] = TOUGH[ASPHALT] = TOUGH[ICE] = 0;
const KEY = (i, j) => (i + 32768) * 65536 + j + 32768, NEAR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

export class Earth {
  constructor(world) { this.w = world; this.sq = new Map(); this.hot = new Map(); this.touched = new Set(); this.out = new Map(); this.moved = 0; this.version = 0; this._k = NaN; this._s = null; }
  // ---- the sheet
  // The square the cell (ci, cj) is in, made if there is none. Null where there is no detailed ground to dig.
  _open(si, sj) {
    const k = KEY(si, sj); let s = this.sq.get(k); if (s) return s; if (this.sq.size >= SQUARES) return null;
    const w = this.w, x0 = si * SQ, z0 = sj * SQ; if (!w.nearTile(x0 + 0.01, z0 + 0.01)) return null;
    s = { k, si, sj, d: new Float32Array(N * N), b: new Float32Array(N * N), deep: new Float32Array(N * N), kind: new Uint8Array(N * N) };
    const town = w.meta && (w.meta.city || w.meta.paved && w.meta.paved.street), thin = w.meta && w.meta.biome === "slickrock" ? 0.45 : 1, trunks = this._trunks(x0, z0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = j * N + i, x = x0 + i * CELL, z = z0 + j * CELL, c = w.surface(x, z); s.b[o] = w._bare ? w._bare(x, z) : w.ground(x, z); if (s.b[o] < -1e8) s.b[o] = w.ground(x, z); s.kind[o] = c;
      let deep = (DEEP[c] || 0) * thin; if (town && c !== GRASS) deep = 0;      // (a town's open ground is concrete)
      if (w.props && w.props.add(x, z) || w.walkY && w.walkY(x, z) === w.walkY(x, z)) deep = -1;
      for (const t of trunks) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + 1.1) ** 2) { deep = -1; break; }
      s.deep[o] = deep;      // 0: cannot be dug, but earth can lie on it; -1: neither
    }
    this.sq.set(k, s); this._k = NaN; this.version++; return s;
  }
  _trunks(x0, z0) {
    const w = this.w, o = []; if (!w.trees || !w.near) return o; const a = new Set(); for (const [x, z] of [[x0 - 2, z0 - 2], [x0 + SQ + 2, z0 - 2], [x0 - 2, z0 + SQ + 2], [x0 + SQ + 2, z0 + SQ + 2]]) { const t = w.nearTile(x, z); if (t) a.add(t); }
    for (const t of a) { const l = w.trees.get(t); if (l) for (let k = 0; k < l.length; k += 4) if (l[k] > x0 - 3 && l[k] < x0 + SQ + 3 && l[k + 1] > z0 - 3 && l[k + 1] < z0 + SQ + 3) o.push([l[k], l[k + 1], l[k + 2]]); } return o;
  }
  _sq(ci, cj) { const k = KEY(ci >> 4, cj >> 4); if (k !== this._k) { this._k = k; this._s = this.sq.get(k) || null; } return this._s; }
  _d(ci, cj) { const s = this._sq(ci, cj); return s ? s.d[(cj & 15) * N + (ci & 15)] : 0; }
  // How much the ground at a spot has been raised (or, below zero, dug down), m.
  at(x, z) {
    const fx = x / CELL, fz = z / CELL, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = i & 15, b = j & 15;
    if (a < 15 && b < 15) { const s = this._sq(i, j); if (!s) return 0; const d = s.d, o = b * N + a; return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + N] * (1 - u) + d[o + N + 1] * u) * v; }
    return (this._d(i, j) * (1 - u) + this._d(i + 1, j) * u) * (1 - v) + (this._d(i, j + 1) * (1 - u) + this._d(i + 1, j + 1) * u) * v;
  }
  // What lies on top at a spot that has been worked: fresh earth where there was grass or a road, else what was there.
  surf(x, z, was) { const d = this.at(x, z); return d > -0.05 && d < 0.05 ? was : was === SAND || was === SNOW || was === MUD || was === GRAVEL && d < 0 ? was : was === PACKED ? SNOW : was === ROCK || was === ASPHALT || was === ICE ? d > 0.05 ? this._spoil(x, z) : was : DIRT; }
  // what a heap lying on rock or road is made of: whatever the country round it is
  _spoil() { const w = this.w; return w.meta && (w.meta.dunes || w.meta.biome === "slickrock") ? SAND : w.meta && w.meta.biome === "polar" ? SNOW : DIRT; }
  // ---- moving it
  _put(s, o, ci, cj, dv) {      // dv: metres, up or down
    s.d[o] += dv; this.touched.add(s.k); for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1], [1, 1]]) { const q = KEY((ci + a) >> 4, (cj + b) >> 4); if (q !== s.k) this.touched.add(q); }
    this.hot.set(ci * 4194304 + cj, 1); this.moved += Math.abs(dv) * AREA; const k = this.out.get(ci * 4194304 + cj); this.out.set(ci * 4194304 + cj, (k || 0) + dv);
  }
  // Can this spot be dug?  how hard it is (kN a square metre of blade), 0 if not
  tough(x, z) { const s = this._open(Math.floor(x / SQ), Math.floor(z / SQ)); if (!s) return 0; const ci = Math.round(x / CELL), cj = Math.round(z / CELL), q = this._open(ci >> 4, cj >> 4); if (!q) return 0; const o = (cj & 15) * N + (ci & 15); return q.deep[o] > 0 && q.d[o] > -q.deep[o] + 0.02 ? q.d[o] > 0 ? 25 : TOUGH[q.kind[o]] : 0; }
  // Every cell whose point is within `half` across and [f0, f1] ahead of (x, z), the way (hx, hz) looks: fn(square, index, ci, cj, across, ahead)
  _strip(x, z, hx, hz, half, f0, f1, fn) {
    const R = Math.hypot(half, Math.max(Math.abs(f0), Math.abs(f1))) + CELL;
    for (let cj = Math.ceil((z - R) / CELL); cj <= (z + R) / CELL; cj++) for (let ci = Math.ceil((x - R) / CELL); ci <= (x + R) / CELL; ci++) {
      const dx = ci * CELL - x, dz = cj * CELL - z, f = dx * hx + dz * hz, a = -dx * hz + dz * hx; if (Math.abs(a) > half || f < f0 || f > f1) continue;
      const s = this._open(ci >> 4, cj >> 4); if (s) fn(s, (cj & 15) * N + (ci & 15), ci, cj, a, f);
    }
  }
  // Cut the strip down to the height edge(a) (a: how far across), at most `room` m³ of it. Returns { v: m³ taken, f: how hard that was, kN, hard: it met what cannot be cut }.
  cut(x, z, hx, hz, half, f0, f1, edge, room = 1e9, fast = 1) {
    let v = 0, f = 0, n = 0, hard = 0;
    this._strip(x, z, hx, hz, half, f0, f1, (s, o, ci, cj, a) => {
      const h = s.b[o] + s.d[o], to = edge(a), over = h - to; if (over <= 0.005) return; const left = s.d[o] + s.deep[o]; if (s.d[o] <= 0 && left <= 0.005) { if (over > 0.03) hard = Math.max(hard, over); return; }
      const t = Math.min(over, fast, s.d[o] > 0 && s.deep[o] <= 0 ? s.d[o] : left, (room - v) / AREA); if (t <= 0) return;
      f += t * (s.d[o] > 0.02 ? 25 : TOUGH[s.kind[o]] || 25); n++; v += t * AREA; this._put(s, o, ci, cj, -t);
    });
    return { v, f, n, hard };
  }
  // Lay earth in the strip wherever it is below edge(a), `have` m³ at most. Returns what was used.
  spread(x, z, hx, hz, half, f0, f1, edge, have, fast = 1) {
    let v = 0; this._strip(x, z, hx, hz, half, f0, f1, (s, o, ci, cj, a) => { const lack = edge(a) - s.b[o] - s.d[o]; if (lack <= 0.005 || lack > 1.6 || s.deep[o] < 0) return; const t = Math.min(lack, fast, (have - v) / AREA, HIGH - s.d[o]); if (t <= 0) return; v += t * AREA; this._put(s, o, ci, cj, t); }); return v;
  }
  // Tip `v` m³ over a round patch, more of it in the middle. It slides out to its own slope by itself (`settle`). Returns what found room.
  tip(x, z, r, v) {
    const L = []; let sum = 0; this._strip(x, z, 1, 0, r, -r, r, (s, o, ci, cj, a, f) => { const q = (a * a + f * f) / (r * r); if (q >= 1 || s.deep[o] < 0 || s.d[o] >= HIGH) return; const k = (1 - q) * (0.8 + 0.4 * Math.abs(Math.sin(ci * 12.9 + cj * 78.2))); sum += k; L.push([s, o, ci, cj, k]); });
    if (!L.length) return 0; for (const [s, o, ci, cj, k] of L) this._put(s, o, ci, cj, v * k / sum / AREA); return v;
  }
  // Let what is too steep slide, a little each call. most: how many cells to look at.
  settle(most = 500) {
    if (!this.hot.size) return; let n = 0; const next = this.hot; this.hot = new Map();
    for (const k of next.keys()) {
      if (n++ >= most) { this.hot.set(k, 1); continue; }
      const ci = Math.round(k / 4194304), cj = k - ci * 4194304, s = this._sq(ci, cj); if (!s) continue; const o = (cj & 15) * N + (ci & 15);
      for (const [a, b, len] of NEAR) {
        const q = this._open((ci + a) >> 4, (cj + b) >> 4); if (!q) continue; const p = ((cj + b) & 15) * N + ((ci + a) & 15); if (q.deep[p] < 0 || s.deep[o] < 0) continue;
        // from the higher of the two to the lower, whichever of them it is
        const H = s.b[o] + s.d[o], h = q.b[p] + q.d[p], up = H >= h, S = up ? s : q, O = up ? o : p, T = up ? q : s, P = up ? p : o, dh = Math.abs(H - h);
        const loose = S.d[O] > 0.01; let lim = loose ? REPOSE : WALL; if (loose && S.kind[O] === MUD) lim = SOUP;
        if (!loose && (T.d[P] > -0.05 || S.deep[O] <= 0)) continue; const over = dh - lim * CELL * len; if (over <= 0.015) continue;
        const t = Math.min(over * 0.24, loose ? S.d[O] : S.d[O] + S.deep[O]); if (t <= 0.002) continue;
        const Ci = up ? ci : ci + a, Cj = up ? cj : cj + b, Di = up ? ci + a : ci, Dj = up ? cj + b : cj; this._put(S, O, Ci, Cj, -t); this._put(T, P, Di, Dj, t);
      }
    }
  }
  // Everything taken out and heaped up, m³: [dug, heaped]. They match, but for what is in a blade or a bucket.
  volume() { let a = 0, b = 0; for (const s of this.sq.values()) for (const d of s.d) if (d < 0) a -= d; else b += d; return [a * AREA, b * AREA]; }
  // ---- friends
  // What has changed here since the last time, as [square i, square j, then cell index and cm by turns] for each square. What does not make a whole centimetre waits.
  news(most = 40) {
    const by = new Map(); for (const [k, d] of this.out) { const cm = Math.round(d * 100); if (!cm) continue; const ci = Math.round(k / 4194304), cj = k - ci * 4194304, q = KEY(ci >> 4, cj >> 4); let l = by.get(q); if (!l) { if (by.size >= most) continue; by.set(q, l = [ci >> 4, cj >> 4]); } l.push((cj & 15) * N + (ci & 15), cm); const rest = d - cm / 100; if (Math.abs(rest) < 1e-4) this.out.delete(k); else this.out.set(k, rest); }
    return [...by.values()];
  }
  // All there is, the same way, for somebody who has just come.
  whole() { const o = []; for (const s of this.sq.values()) { const l = [s.si, s.sj]; for (let i = 0; i < s.d.length; i++) { const cm = Math.round(s.d[i] * 100); if (cm) l.push(i, cm); } if (l.length > 2) o.push(l); } return o; }
  // whole: how it is there now, not by how much it has changed. (A square that has never been here: only out where there is ground for it.)
  take(list, whole = false) {
    for (const l of list) { const s = this._open(l[0], l[1]); if (!s) { l.whole = whole; (this.late || (this.late = [])).push(l); continue; } for (let i = 2; i < l.length; i += 2) { const o = l[i]; if (!(o >= 0 && o < N * N) || !isFinite(l[i + 1])) continue; s.d[o] = Math.max(-6, Math.min(HIGH + 1, (whole ? 0 : s.d[o]) + l[i + 1] / 100)); } this.touched.add(s.k); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.touched.add(KEY(l[0] + a, l[1] + b)); }
  }
  // News of a place whose ground had not come in yet: tried again now and then.
  retry() { if (this.late && this.late.length) { const l = this.late; this.late = null; for (const q of l) this.take([q], q.whole); } }
  // The ground as it was.
  clear() { for (const k of this.sq.keys()) this.touched.add(k); this.sq.clear(); this.hot.clear(); this.out.clear(); this.late = null; this._k = NaN; this._s = null; this.version++; this.moved = 0; }
}
