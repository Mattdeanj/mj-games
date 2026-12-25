// One trail's ground: heights, surfaces and the route. No rendering here, so the physics tests can load it in Node.
import { decodePNG } from "./png.js";

const KEY = (tx, tz) => (tx + 32768) * 65536 + (tz + 32768);

// Unpacking a file of heights takes 10 to 20 ms, long enough to drop a frame, so in a browser it is done by a worker
// (js/decode-worker.js). Where there is no worker (Node, or a page that may not start one) or it fails, it is done here.
let worker = null, workerOff = typeof Worker === "undefined", jobId = 0;
const jobs = new Map();
function workerFail() {
  workerOff = true; if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
  for (const j of jobs.values()) { clearTimeout(j.timer); try { j.ok(decodePNG(j.buf)); } catch (e) { j.no(e); } }
  jobs.clear();
}
export function decode(buf) {
  if (workerOff) return Promise.resolve().then(() => decodePNG(buf));
  if (!worker) {
    try {
      worker = new Worker(new URL("./decode-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); clearTimeout(j.timer); if (e.data.img) j.ok(e.data.img); else { try { j.ok(decodePNG(j.buf)); } catch (err) { j.no(err); } } };
      worker.onerror = e => { if (e && e.preventDefault) e.preventDefault(); workerFail(); };
    } catch (e) { workerOff = true; return Promise.resolve().then(() => decodePNG(buf)); }
  }
  return new Promise((ok, no) => { const id = ++jobId; jobs.set(id, { ok, no, buf, timer: setTimeout(workerFail, 10000) }); worker.postMessage({ id, buf }); });
}
// Lets the page draw a frame when a long job has held the thread for a few milliseconds.
const pause = typeof MessageChannel === "undefined" ? () => new Promise(r => setTimeout(r, 0)) : () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const clock = () => (typeof performance === "undefined" ? Date.now() : performance.now());
const SLICE_MS = 4;
// How much of an obstacle shape is cut below the ground instead of standing on it.
const CARVE = 0.42;

export const BANK_MAX = 0.06, BANK_GAIN = 7, BANK_KAR = 0.22, BANK_EASE = 2.4, KERB_W = 0.9, KERB_H = 0.05;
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
    this.props = null;                                  // shapes standing on the ground that are not in the tiles (js/arena.js): add(x, z) and surf(x, z)
    this.waters = meta.water || [];
    this.sea = meta.paved && meta.paved.sea != null ? meta.paved.sea : null;      // a town by the sea: level water wherever the ground is below it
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
    // the shapes named obstacles are built from (tools/rig-hero/obstacles.py): ledges, slabs, humps and notches
    this.feats = (meta.feats || []).map(f => {
      const t = f[0], p = f.slice(4), o = { t, x: f[1], z: f[2], c: Math.cos(f[3]), s: Math.sin(f[3]), p };
      // u0..u1 along the trail and half-width vw: where the shape is not zero
      if (t === "L") { o.u0 = -6.4; o.u1 = p[2] + 2.2; o.vw = p[1]; } else if (t === "H") { o.u0 = -p[2]; o.u1 = p[2]; o.vw = p[1]; }
      else if (t === "S") { o.u0 = -p[2] / 2; o.u1 = p[2] / 2; o.vw = p[1] + 1.5; } else { o.u0 = -p[2] / 2; o.u1 = p[2] / 2; o.vw = p[1]; }
      // The shape is whole across the trail (out to `core`), then runs on into the ground beside it and thins out
      // unevenly, as a rib of bedrock does: nothing stops dead at the edge of the trail.
      const hs = Math.sin(o.x * 12.9898 + o.z * 78.233) * 43758.5453;
      o.core = o.vw; o.ext = 7 + 6 * (hs - Math.floor(hs)); o.vw = o.core + o.ext;
      o.R = Math.hypot(Math.max(-o.u0, o.u1), o.vw);
      return o;
    });
    this.featGrid = new Map();
    this.feats.forEach(f => {
      for (let cz = Math.floor((f.z - f.R) / 4); cz <= Math.floor((f.z + f.R) / 4); cz++) for (let cx = Math.floor((f.x - f.R) / 4); cx <= Math.floor((f.x + f.R) / 4); cx++) {
        const k = KEY(cx, cz); let l = this.featGrid.get(k); if (!l) this.featGrid.set(k, l = []); l.push(f);
      }
    });
    // the near tiles a shape reaches (with room to spare): only those need the ground mesh opened up for a cut
    this.featTiles = new Set();
    this.feats.forEach(f => { const R = f.R + 6; for (let tz = Math.floor((f.z - R) / this.NS); tz <= Math.floor((f.z + R) / this.NS); tz++) for (let tx = Math.floor((f.x - R) / this.NS); tx <= Math.floor((f.x + R) / this.NS); tx++) this.featTiles.add(KEY(tx, tz)); });
    this.hasRocks = this.rocks.length > 0 || this.feats.length > 0;
    this.obstacles = meta.obstacles || [];
    // a paved circuit has no obstacles: it has the named parts of its lap, which the progress box counts off instead
    if (meta.paved && meta.paved.loop) this._bankInit();
    // a pit lane beside the lap (Monaco): its line, height and half width, and where on the lap it leaves and comes back
    if (meta.paved && meta.paved.pit) { const q = meta.paved.pit; this.pit = { x: Float32Array.from(q.p, p => p[0]), z: Float32Array.from(q.p, p => p[1]), y: Float32Array.from(q.p, p => p[2]), half: q.half, s0: q.s0, s1: q.s1, line: q.line, n: q.p.length }; }
    if (meta.paved) this.sections = meta.paved.sections.map((q, i, a) => ({ name: q.name, s0: q.s, s1: a[i + 1] ? a[i + 1].s : this.length }));
  }

  // Height one obstacle shape adds at a point.
  featAdd(f, x, z) {
    const dx = x - f.x, dz = z - f.z, u = dx * f.c + dz * f.s, v = -dx * f.s + dz * f.c, av = Math.abs(v);
    if (av >= f.vw || u <= f.u0 || u >= f.u1) return 0;
    // every shape carries the same broken, blocky surface: facets about a metre across
    const rough = 1 + 0.1 * Math.sin(u * 2.9 + v * 1.3) * Math.sin(v * 3.3 - u * 0.7) + 0.06 * Math.sin(u * 6.1) * Math.sin(v * 5.3);
    return this._feat(f, u, v, av) * rough;      // above the ground where it is rock standing proud, below it where the rock is cut away
  }
  // How much of a shape is left this far out to the side: all of it on the trail, fading to nothing along a ragged edge.
  _fade(f, u, v, av) {
    const a0 = f.core - 1; if (av <= a0) return 1;
    const sd = v >= 0 ? 2.1 : -1.3;
    const W = f.ext * (0.62 + 0.38 * Math.sin(u * 0.37 + f.x * 0.9 + sd) * Math.sin(u * 0.13 + f.z * 0.7 - sd));
    const q = 1 - (av - a0) / (W + 1); return q <= 0 ? 0 : q * q * (3 - 2 * q);
  }
  _feat(f, u, v, av) {
    const p = f.p;
    const sm = (a, b, t) => { t = (t - a) / (b - a); return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };
    if (f.t === "L") {                                   // h, w, run, tilt, seed
      // the edge runs skewed across the trail, so one front tyre meets it a good metre before the other,
      // and it stands taller on one side: the rig is twisted as it climbs
      const vc = Math.max(-1.6, Math.min(1.6, v));
      const uu = u + 0.35 * Math.sin(v * 1.3 + p[4]) + 0.2 * Math.sin(v * 3.1 + p[4] * 2) - p[3] * vc * 0.9;
      if (uu <= -4.4 || uu >= p[2]) return 0;
      // the face is as tall as ever, but part of it is below grade: water has scoured a hollow at its foot
      const face = sm(-0.25, 0.25, uu);
      return p[0] * (1 + p[3] * vc / 1.6 * 0.4) * ((1 - CARVE) * face * (1 - sm(p[2] * 0.4, p[2], uu)) - CARVE * sm(-4.4, -1.4, uu) * (1 - face)) * this._fade(f, u, v, av);
    }
    if (f.t === "H") { const q = u / p[2]; return p[0] * Math.pow(1 - q * q, 1.5) * this._fade(f, u, v, av); }       // h, w, a
    const ends = sm(f.u0, f.u0 + 2.8, u) * (1 - sm(f.u1 - 2.8, f.u1, u));
    if (f.t === "S") {                                   // h, w, len, side
      const across = Math.max(0, Math.min(1, 0.5 + p[3] * v / (2 * p[1])));
      return p[0] * (across - CARVE) * this._fade(f, u, v, av) * ends;      // the low side is worn below grade
    }
    // bulges that alternate left and right, a wheelbase apart: they lift opposite corners of the rig (cross-axle)
    const ts = Math.sin((u - f.u0) * 1.122) * (v >= 0 ? 1 : -1), tw = Math.max(0, ts);
    // T: h, w, len. Each bulge has a hole dug opposite it, so the drop from crest to hole is the full height
    if (f.t === "T") return p[0] * ((1 - CARVE) * Math.pow(tw, 0.7) - CARVE * Math.pow(Math.max(0, -ts), 0.7)) * sm(0.1, 0.55, av) * this._fade(f, u, v, av) * ends;
    // N: h, w, len. A V whose two walls bulge in turn, so the tyres ride high on one side and low on the other
    // the slot is cut down into the rock: its floor is below grade and the walls stand that much less above it
    return p[0] * (Math.max(0, Math.min(1, (av - 0.2) / 1.4)) * (0.3 + 1.5 * tw) - CARVE) * this._fade(f, u, v, av) * sm(f.u0, f.u0 + 5, u) * (1 - sm(f.u1 - 3.5, f.u1, u));
  }

  // Height a rock adds at a point (0 away from the rocks).
  rockAt(x, z) {
    const k = KEY(Math.floor(x / 4), Math.floor(z / 4)), l = this.rockGrid.get(k), fl = this.featGrid.get(k);
    let top = 0, cut = 0;
    if (fl) for (let i = 0; i < fl.length; i++) { const h = this.featAdd(fl[i], x, z); if (h > top) top = h; else if (h < cut) cut = h; }
    if (!l) return top + cut;
    for (let i = 0; i < l.length; i++) {
      const r = l[i], dx = x - r[0], dz = z - r[1], q2 = (dx * dx + dz * dz) / (r[2] * r[2]);
      if (q2 < 1) { const h = r[3] * (1 - Math.pow(q2, 1.2)); if (h > top) top = h; }
    }
    return top + cut;
  }
  // What all the shapes together do to the ground here, without the loose rocks (what the shape meshes draw).
  rockAtFeats(x, z) {
    const fl = this.featGrid.get(KEY(Math.floor(x / 4), Math.floor(z / 4))); let top = 0, cut = 0;
    if (fl) for (let i = 0; i < fl.length; i++) { const h = this.featAdd(fl[i], x, z); if (h > top) top = h; else if (h < cut) cut = h; }
    return top + cut;
  }
  // How far the rock is cut below the surveyed ground here (0 or negative).
  cutAt(x, z) {
    const fl = this.featGrid.get(KEY(Math.floor(x / 4), Math.floor(z / 4))); let cut = 0;
    if (fl) for (let i = 0; i < fl.length; i++) { const h = this.featAdd(fl[i], x, z); if (h < cut) cut = h; }
    return cut;
  }
  // The deepest cut within r of a point: what the ground mesh must get out of the way of.
  cutNear(x, z, r = 1) {
    let lo = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = this.cutAt(x + i * r, z + j * r); if (c < lo) lo = c; }
    return lo;
  }

  async init() {
    const f = this.meta.far;
    const img = await decode(await this.load(f.file));
    const h = new Float32Array(img.data.length);
    for (let i = 0; i < h.length; i++) h[i] = f.base + img.data[i] * f.q;
    this.far = { h, n: f.n, x0: f.x0, z0: f.z0, res: f.size / (f.n - 1) };
    await Promise.all(this.meta.mid.packs.map(p => this._loadMid(p)));
  }

  async _loadMid(p) {
    const img = await decode(await this.load(p.h)), n = this.MN, q = this.meta.mid.q;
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
    const [img, simg] = await Promise.all([decode(hb), decode(sb)]), n = this.NN, q = this.meta.near.q;
    // the tiles are cut out a few at a time: a pack of them is too much work for one frame
    let t0 = clock();
    for (let k = 0; k < p.tiles.length; k++) {
      const t = p.tiles[k];
      const r = Math.floor(k / p.cols), c = k % p.cols, h = new Float32Array(n * n), s = new Uint8Array(n * n * 3);
      for (let j = 0; j < n; j++) {
        const o = (r * n + j) * img.w + c * n;
        for (let i = 0; i < n; i++) h[j * n + i] = t[2] + img.data[o + i] * q;
        s.set(simg.data.subarray(o * 3, (o + n) * 3), j * n * 3);
      }
      const tile = { tx: t[0], tz: t[1], h, s };
      if (this.bank) this._bankTile(tile);
      this.near.set(KEY(t[0], t[1]), tile);
      if (this.onTile) this.onTile("near", t[0], t[1], tile);
      if (clock() - t0 > SLICE_MS) { await pause(); t0 = clock(); }
    }
    this.packState[i] = 2; this._lk = undefined;      // nearTile may have remembered "no ground here" for a tile that has just come in
  }

  // A circuit's road is not flat across. Each bend is banked toward its inside, more the tighter it is (BANK_GAIN times
  // the curvature, to BANK_MAX; the two Karussells to BANK_KAR), and has a raised kerb along both edges. The surveyed ground
  // has none of this at 10 to 30 m a sample, so it is worked out from the line and pressed into the 1 m ground as each
  // tile loads: what the tyres feel and what is drawn are the same ground. track.js lays the road to the same figures.
  _bankInit() {
    const P = this.meta.paved, n = this.px.length, px = this.px, pz = this.pz, wrap = i => ((i % n) + n) % n;
    const tx = new Float32Array(n), tz = new Float32Array(n), k = new Float32Array(n), slope = new Float32Array(n), kerb = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const a = wrap(i - 1), b = wrap(i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l; }
    for (let i = 0; i < n; i++) { const a = wrap(i - 4), b = wrap(i + 4); let d = this.ps[b] - this.ps[a]; if (d <= 0) d += this.length; k[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / Math.max(1, d); }
    const kar = new Uint8Array(n); (P.sections || []).forEach((q, j, a) => { if (!/karussell/i.test(q.name)) return; const s1 = a[j + 1] ? a[j + 1].s : this.length; for (let i = 0; i < n; i++) if (this.ps[i] >= q.s && this.ps[i] < s1) kar[i] = 1; });
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) { let m = 0; for (let j = -8; j <= 8; j++) m += k[wrap(i + j)]; m /= 17; const top = kar[i] && Math.abs(m) > 0.012 ? BANK_KAR : BANK_MAX; raw[i] = -Math.sign(m) * Math.min(top, Math.abs(m) * (top === BANK_KAR ? 14 : BANK_GAIN)); kerb[i] = P.kerb ? +P.kerb[i] : Math.abs(m) > 0.0075 ? 3 : 0; }      // 1 a kerb on the left, 2 on the right, 3 both
    for (let i = 0; i < n; i++) { let m = 0; for (let j = -10; j <= 10; j++) m += raw[wrap(i + j)]; slope[i] = m / 21; }
    // which points of the line are near a spot on the ground: a 16 m grid of them
    const cells = new Map(); for (let i = 0; i < n; i++) { const key = KEY(Math.floor(px[i] / 16), Math.floor(pz[i] / 16)); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(i); }
    this.bank = { slope, kerb, tx, tz, cells, hw: P.width / 2 };
  }
  // Half the road's width at a point of the line: one figure for most circuits, its own at every point of a town's.
  halfAt(i) { const P = this.meta.paved, n = this.px.length; return P.hw ? P.hw[i >= n ? i - n : i] / 100 : P.width / 2; }
  // Where a spot is in the pit lane: the nearest point of its line (-1 if the spot is not in the lane) and, in
  // `this.pl`, how far to the right of it. `more` widens the lane for the test.
  pitAt(x, z, more = 0) {
    const q = this.pit; if (!q) return -1; let k = -1, bd = 400;
    for (let i = 0; i < q.n; i++) { const dx = q.x[i] - x, dz = q.z[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; k = i; } }
    if (k < 0) return -1;
    const a = Math.max(0, k - 1), b = Math.min(q.n - 1, k + 1), tx = q.x[b] - q.x[a], tz = q.z[b] - q.z[a], l = Math.hypot(tx, tz) || 1;
    this.ptx = tx / l; this.ptz = tz / l; this.pl = (x - q.x[k]) * -this.ptz + (z - q.z[k]) * this.ptx;
    const along = (x - q.x[k]) * this.ptx + (z - q.z[k]) * this.ptz;
    return Math.abs(this.pl) <= q.half + more && Math.abs(along) < 2.5 ? k : -1;
  }
  // Is a spot on the lap's own road, between its barriers? (`from`: a point of the line to look near)
  onLap(x, z, more = 0) {
    const i = this.lapNear(x, z); if (i < 0) return false; const B = this.bank;
    return Math.abs((x - this.px[i]) * -B.tz[i] + (z - this.pz[i]) * B.tx[i]) <= this.halfAt(i) + (this.meta.paved.rail ?? 3.3) + more;
  }
  lapNear(x, z) {
    const B = this.bank, cx = Math.floor(x / 16), cz = Math.floor(z / 16); let best = -1, bd = 400;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = B.cells.get(KEY(cx + a, cz + b)); if (!c) continue; for (const i of c) { const dx = this.px[i] - x, dz = this.pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } } }
    return best;
  }
  // How far the banking and kerbs lift the ground at a spot (negative on the low side).
  bankAt(x, z) {
    const B = this.bank, cx = Math.floor(x / 16), cz = Math.floor(z / 16); let best = -1, bd = 400;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = B.cells.get(KEY(cx + a, cz + b)); if (!c) continue; for (const i of c) { const dx = this.px[i] - x, dz = this.pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } } }
    if (best < 0) return 0;
    const i = best, o = (x - this.px[i]) * -B.tz[i] + (z - this.pz[i]) * B.tx[i], ao = Math.abs(o), hw = this.halfAt(i), edge = hw + KERB_W;
    if (ao > edge + BANK_EASE) return 0;
    const fall = ao <= edge ? 1 : 1 - (ao - edge) / BANK_EASE;
    return (B.slope[i] * Math.max(-edge, Math.min(edge, o)) + (B.kerb[i] & (o > 0 ? 2 : 1) && ao > hw - 0.2 && ao <= edge ? KERB_H : 0)) * fall;
  }
  _bankTile(t) {
    const n = this.NN, x0 = t.tx * this.NS, z0 = t.tz * this.NS, B = this.bank; let any = false;
    for (let a = -1; a <= Math.ceil(this.NS / 16) && !any; a++) for (let b = -1; b <= Math.ceil(this.NS / 16); b++) if (B.cells.has(KEY(Math.floor(x0 / 16) + a, Math.floor(z0 / 16) + b))) { any = true; break; }
    if (!any) return;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = this.bankAt(x0 + i, z0 + j); if (d) t.h[j * n + i] += d; }
  }

  // Load the packs for the stretch of trail around s (metres along it). Returns a promise for the ones it started.
  want(s, ahead = 700, behind = 350) {
    const packs = this.meta.near.packs, jobs = [], L = this.length, lap = !!(this.meta.paved && this.meta.paved.loop);
    for (let i = 0; i < packs.length; i++) {
      const a = packs[i].s0, b = i + 1 < packs.length ? packs[i + 1].s0 : this.length;
      if (this.packState[i]) continue;
      // a lap meets itself: at the start line the ground behind is the end of the line, and the other way round
      if ((a < s + ahead && b > s - behind) || (lap && ((a < s + L + ahead && b > s + L - behind) || (a < s - L + ahead && b > s - L - behind)))) jobs.push(this.loadPack(i));
    }
    return Promise.all(jobs);
  }
  async loadAll() { for (let i = 0; i < this.packState.length; i++) await this.loadPack(i); }

  // Is all the close-up ground within r of a point in? A pack comes in a few tiles at a time, and the tile next door can
  // belong to another pack, so one tile being there says nothing about the one beside it. A pack still needed is sent for.
  // Where the trail has no close-up ground at all there is nothing to wait for.
  groundIn(x, z, r = 12) {
    const packs = this.meta.near.packs, NS = this.NS; let all = true;
    if (!this._packOf) { this._packOf = new Map(); packs.forEach((p, i) => p.tiles.forEach(t => this._packOf.set(KEY(t[0], t[1]), i))); }
    for (let tx = Math.floor((x - r) / NS); tx <= Math.floor((x + r) / NS); tx++) for (let tz = Math.floor((z - r) / NS); tz <= Math.floor((z + r) / NS); tz++) {
      const i = this._packOf.get(KEY(tx, tz)); if (i === undefined || this.packState[i] === 2) continue;
      all = false; if (!this.packState[i]) this.loadPack(i).catch(e => console.error(e));
    }
    return all;
  }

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
      return (this.hasRocks ? g + this.rockAt(x, z) : g) + (this.props ? this.props.add(x, z) : 0);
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
    if (this.props) { const s = this.props.surf(x, z); if (s >= 0) return s; }
    const n = this.NN;
    let i = Math.round(x - t.tx * this.NS), j = Math.round(z - t.tz * this.NS);
    if (this.hasRocks && Math.abs(this.rockAt(x, z)) > 0.03) return 1;      // on a rock, or in one that is cut away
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
    if (this.sea != null && groundY < this.sea - 0.02) { this.wl = this.sea; return this.sea - groundY; }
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
