// One trail's ground: heights, surfaces and the route. No rendering here, so the physics tests can load it in Node.
import { decodePNG } from "./png.js";

const KEY = (tx, tz) => (tx + 32768) * 65536 + (tz + 32768);

export class World {
  constructor(meta, loadBytes) {
    this.meta = meta; this.load = loadBytes;
    this.near = new Map(); this.mid = new Map(); this.far = null;
    this.NS = meta.near.size; this.NN = meta.near.n; this.MS = meta.mid.size; this.MN = meta.mid.n; this.MR = meta.mid.res;
    const n = meta.path.length;
    this.px = new Float32Array(n); this.pz = new Float32Array(n); this.ps = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.px[i] = meta.path[i][0] / 10; this.pz[i] = meta.path[i][1] / 10; }
    for (let i = 1; i < n; i++) this.ps[i] = this.ps[i - 1] + Math.hypot(this.px[i] - this.px[i - 1], this.pz[i] - this.pz[i - 1]);
    this.length = this.ps[n - 1];
    this.packState = meta.near.packs.map(() => 0);      // 0 not loaded, 1 loading, 2 loaded
    this.onTile = null;                                 // callback(kind, tx, tz, tile)
    this._lt = null; this._lk = -1;
    this.boards = [];                                   // traction boards laid on the ground: {x,z,ax,az,hl,hw}
    this.waters = meta.water || [];
    for (const w of this.waters) { w.c = Math.cos(w.rot); w.s = Math.sin(w.rot); }
    // rocks of the rock gardens: [x, z, footprint radius, height], found through a 4 m grid
    this.rocks = (meta.rocks || []).map(r => [r[0] / 10, r[1] / 10, r[2] / 100 * 1.25, r[3] / 100]);
    this.rockGrid = new Map();
    this.rocks.forEach(r => {
      const R = r[2];
      for (let cz = Math.floor((r[1] - R) / 4); cz <= Math.floor((r[1] + R) / 4); cz++) for (let cx = Math.floor((r[0] - R) / 4); cx <= Math.floor((r[0] + R) / 4); cx++) {
        const k = KEY(cx, cz); let l = this.rockGrid.get(k); if (!l) this.rockGrid.set(k, l = []); l.push(r);
      }
    });
    this.hasRocks = this.rocks.length > 0;
  }

  // Height a rock adds at a point (0 away from the rocks).
  rockAt(x, z) {
    const l = this.rockGrid.get(KEY(Math.floor(x / 4), Math.floor(z / 4)));
    if (!l) return 0;
    let top = 0;
    for (let i = 0; i < l.length; i++) {
      const r = l[i], dx = x - r[0], dz = z - r[1], q2 = (dx * dx + dz * dz) / (r[2] * r[2]);
      if (q2 < 1) { const h = r[3] * (1 - Math.pow(q2, 1.2)); if (h > top) top = h; }
    }
    return top;
  }

  async init() {
    const f = this.meta.far;
    const img = decodePNG(await this.load(f.file));
    const h = new Float32Array(img.data.length);
    for (let i = 0; i < h.length; i++) h[i] = f.base + img.data[i] * f.q;
    this.far = { h, n: f.n, x0: f.x0, z0: f.z0, res: f.size / (f.n - 1) };
    await Promise.all(this.meta.mid.packs.map(p => this._loadMid(p)));
  }

  async _loadMid(p) {
    const img = decodePNG(await this.load(p.h)), n = this.MN, q = this.meta.mid.q;
    p.tiles.forEach((t, k) => {
      const r = Math.floor(k / p.cols), c = k % p.cols, h = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = t[2] + img.data[(r * n + j) * img.w + c * n + i] * q;
      const tile = { tx: t[0], tz: t[1], h, cover: new Uint8Array(256) };
      this.mid.set(KEY(t[0], t[1]), tile);
      if (this.onTile) this.onTile("mid", t[0], t[1], tile);
    });
  }

  async loadPack(i) {
    if (this.packState[i]) return;
    this.packState[i] = 1;
    const p = this.meta.near.packs[i];
    const [hb, sb] = await Promise.all([this.load(p.h), this.load(p.s)]);
    const img = decodePNG(hb), simg = decodePNG(sb), n = this.NN, q = this.meta.near.q;
    p.tiles.forEach((t, k) => {
      const r = Math.floor(k / p.cols), c = k % p.cols, h = new Float32Array(n * n), s = new Uint8Array(n * n * 3);
      for (let j = 0; j < n; j++) {
        const o = (r * n + j) * img.w + c * n;
        for (let i = 0; i < n; i++) h[j * n + i] = t[2] + img.data[o + i] * q;
        s.set(simg.data.subarray(o * 3, (o + n) * 3), j * n * 3);
      }
      const tile = { tx: t[0], tz: t[1], h, s };
      this.near.set(KEY(t[0], t[1]), tile);
      if (this.onTile) this.onTile("near", t[0], t[1], tile);
    });
    this.packState[i] = 2;
  }

  // Load the packs for the stretch of trail around s (metres along it). Returns a promise for the ones it started.
  want(s, ahead = 700, behind = 350) {
    const packs = this.meta.near.packs, jobs = [];
    for (let i = 0; i < packs.length; i++) {
      const a = packs[i].s0, b = i + 1 < packs.length ? packs[i + 1].s0 : this.length;
      if (!this.packState[i] && a < s + ahead && b > s - behind) jobs.push(this.loadPack(i));
    }
    return Promise.all(jobs);
  }
  async loadAll() { for (let i = 0; i < this.packState.length; i++) await this.loadPack(i); }

  nearTile(x, z) {
    const tx = Math.floor(x / this.NS), tz = Math.floor(z / this.NS), k = KEY(tx, tz);
    if (k === this._lk) return this._lt;
    const t = this.near.get(k) || null;
    this._lk = k; this._lt = t;
    return t;
  }

  height(x, z) {
    const t = this.nearTile(x, z);
    if (t) {
      const n = this.NN, fx = x - t.tx * this.NS, fz = z - t.tz * this.NS;
      let i = fx | 0, j = fz | 0; if (i >= n - 1) i = n - 2; if (j >= n - 1) j = n - 2;
      const u = fx - i, v = fz - j, o = j * n + i, h = t.h;
      const g = (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + n] * (1 - u) + h[o + n + 1] * u) * v;
      return this.hasRocks ? g + this.rockAt(x, z) : g;
    }
    return this.coarse(x, z);
  }
  // The ground without the rocks on it.
  ground(x, z) { return this.height(x, z) - (this.hasRocks && this.nearTile(x, z) ? this.rockAt(x, z) : 0); }

  coarse(x, z) {
    const tx = Math.floor(x / this.MS), tz = Math.floor(z / this.MS), m = this.mid.get(KEY(tx, tz));
    if (m) {
      const n = this.MN, fx = (x - tx * this.MS) / this.MR, fz = (z - tz * this.MS) / this.MR;
      let i = fx | 0, j = fz | 0; if (i >= n - 1) i = n - 2; if (j >= n - 1) j = n - 2;
      const u = fx - i, v = fz - j, o = j * n + i, h = m.h;
      return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + n] * (1 - u) + h[o + n + 1] * u) * v;
    }
    const f = this.far; if (!f) return 0;
    let fx = (x - f.x0) / f.res, fz = (z - f.z0) / f.res;
    fx = Math.min(Math.max(fx, 0), f.n - 1.001); fz = Math.min(Math.max(fz, 0), f.n - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * f.n + i;
    return (f.h[o] * (1 - u) + f.h[o + 1] * u) * (1 - v) + (f.h[o + f.n] * (1 - u) + f.h[o + f.n + 1] * u) * v;
  }

  // Unit normal of the ground at (x, z), written to out[0..2].
  normal(x, z, out, e = 0.35) {
    const dx = this.height(x + e, z) - this.height(x - e, z), dz = this.height(x, z + e) - this.height(x, z - e);
    const nx = -dx, ny = 2 * e, nz = -dz, l = 1 / Math.hypot(nx, ny, nz);
    out[0] = nx * l; out[1] = ny * l; out[2] = nz * l;
    return out;
  }

  // Surface class id at a point (nearest sample). Off the detailed tiles everything is dirt.
  surface(x, z) {
    const t = this.nearTile(x, z);
    if (!t) return 0;
    const n = this.NN;
    let i = Math.round(x - t.tx * this.NS), j = Math.round(z - t.tz * this.NS);
    if (this.hasRocks && this.rockAt(x, z) > 0.03) return 1;      // on a rock
    return t.s[(j * n + i) * 3];
  }
  tread(x, z) {
    const t = this.nearTile(x, z);
    if (!t) return 0;
    return t.s[(Math.round(z - t.tz * this.NS) * this.NN + Math.round(x - t.tx * this.NS)) * 3 + 1] / 255;
  }

  // Traction board under this point?
  board(x, z) {
    for (const b of this.boards) {
      const dx = x - b.x, dz = z - b.z, a = dx * b.ax + dz * b.az, c = -dx * b.az + dz * b.ax;
      if (Math.abs(a) < b.hl && Math.abs(c) < b.hw) return b;
    }
    return null;
  }

  // Depth of water above the ground at a point (0 if dry), and the pool's level in `this.wl`.
  waterDepth(x, z, groundY) {
    for (const w of this.waters) {
      const dx = x - w.x, dz = z - w.z, a = (dx * w.c + dz * w.s) / w.rx, b = (-dx * w.s + dz * w.c) / w.rz;
      if (a * a + b * b < 1) { this.wl = w.level; return Math.max(0, w.level - groundY); }
    }
    return 0;
  }

  // Nearest point of the route to (x, z), searching around a known index. Returns the index; s and offset in this.ns / this.nd.
  nearestOnPath(x, z, hint = -1, reach = 80) {
    const n = this.px.length;
    let a = 0, b = n - 1;
    if (hint >= 0) { a = Math.max(0, hint - reach); b = Math.min(n - 1, hint + reach); }
    let best = a, bd = Infinity;
    for (let i = a; i <= b; i++) {
      const dx = this.px[i] - x, dz = this.pz[i] - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    this.nd = Math.sqrt(bd); this.ns = this.ps[best];
    return best;
  }
  pathAt(s, out) {
    const st = this.meta.pathStep, n = this.px.length;
    let i = Math.min(Math.max(Math.floor(s / st), 0), n - 2);
    while (i < n - 2 && this.ps[i + 1] < s) i++;
    while (i > 0 && this.ps[i] > s) i--;
    const u = Math.min(Math.max((s - this.ps[i]) / Math.max(this.ps[i + 1] - this.ps[i], 1e-6), 0), 1);
    out.x = this.px[i] + (this.px[i + 1] - this.px[i]) * u; out.z = this.pz[i] + (this.pz[i + 1] - this.pz[i]) * u;
    out.hx = this.px[i + 1] - this.px[i]; out.hz = this.pz[i + 1] - this.pz[i];
    const l = Math.hypot(out.hx, out.hz) || 1; out.hx /= l; out.hz /= l;
    return out;
  }
  stageAt(s) {
    const st = this.meta.stages;
    for (let i = 0; i < st.length; i++) if (s < st[i].s1) return i;
    return st.length - 1;
  }
}
