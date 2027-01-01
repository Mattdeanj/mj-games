// One trail's ground: heights, surfaces and the route. No rendering here, so the physics tests can load it in Node.
import { decodePNG } from "./png.js";
import { ASPHALT } from "./surfaces.js";
import { Crossings } from "./crossings.js";

const PLOWS = 1.25;      // the biggest rock a blade shifts: half of it across, m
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

// Ground that changes (2026-12-25): ruts and loose rocks.
const RUT_CELL = 0.2, RUT_N = 20, RUT_BLOCKS = 1200;      // a rut square (m), squares to a 4 m block, most blocks kept (the oldest goes first)
const LOOSE_KG = 170, LOOSE_SHARE = 0.55, LOOSE_MU = 0.8, LOOSE_ROLL = 0.22, LOOSE_REACH = 0.9, LOOSE_SPEED = 0.7;      // rocks lighter than this can be loose, this share of them are; rock on ground grip; how far one can go (m) and how fast (m/s)
const FLOW_MIN = 0.012, FLOW_MAX = 1.3, F2 = [0, 0];      // a creek needs this much fall along it to run; the fastest it runs (m/s)
const ROAD_LIP = 0.08;       // m inside a road's drawn edge that a wheel must be to be stood on it
const SHOWN_MAX = 0.3;      // m: a pavement drawn further than this over the ground is not a kerb (a paved deck over a sunk road), and no rig is stood on it
export const BANK_MAX = 0.06, BANK_GAIN = 7, BANK_KAR = 0.22, BANK_EASE = 2.4, KERB_W = 0.9, KERB_H = 0.05;
const ROAD_VERGE = 1, ROAD_EASE = 1.6;       // how far past a track's edge the ground keeps to the road's height, and over how much it lets go, m
// A line of heights stored in whole centimetres (in metres, evened out within the half centimetre each was rounded by).
function evenLine(cm, loop) {
  const n = cm.length; let y = Float64Array.from(cm);
  for (let pass = 0; pass < 30; pass++) y = y.map((v, i) => i === 0 || i === n - 1 ? (loop ? (y[(i + n - 1) % n] + y[(i + 1) % n]) / 2 : v) : (y[i - 1] + y[i + 1]) / 2).map((v, i) => Math.max(cm[i] - 0.5, Math.min(cm[i] + 0.5, v)));
  return y.map(v => v / 100);
}
const ROAM_IN = 620, ROAM_OUT = 1100;    // m: ground this near a rig is brought in · past this it is let go (the view reaches 540 m)
const EVEN_PASSES = 12;                  // how many times over the stored steps are evened out on pavement
export const SHELF_HALF = 1.6;      // half of the level part of a one lane shelf road, m
const STAY_NEAR = 10, STAY_BY = 4, STAY_MAX = 12;      // stayOnPath: route points either side that are the same stretch · m nearer another has to be · m off the route where any stretch will do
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
    // A lap whose line runs on over its own beginning (`paved.lap`: points in one lap; Laguna Seca, so that the grid, the start and the finish
    // are all on it) is shorter than its line. Everywhere else a lap is the whole line.
    this.lapN = meta.paved && meta.paved.lap || n; this.lapL = this.lapN < n ? this.ps[this.lapN] : this.length;
    this.packState = meta.near.packs.map(() => 0);      // 0 not loaded, 1 loading, 2 loaded
    this._coming = [];                                  // the promise of each pack that is on its way
    this.onTile = null;                                 // callback(kind, tx, tz, tile)
    this.offSurf = meta.dunes ? 2 : 0;                  // what lies beyond the close-up ground: sand round the dunes, dirt anywhere else
    this._lt = null; this._lk = -1;
    this.boards = [];                                   // traction boards laid on the ground: {x,z,ax,az,hl,hw}
    this.props = null;                                  // shapes standing on the ground that are not in the tiles (js/arena.js): add(x, z) and surf(x, z)
    this.waters = meta.water || [];
    this.sea = meta.paved && meta.paved.sea != null ? meta.paved.sea : meta.sea ?? null;      // a town by the sea, or a trail over a wide river: level water wherever the ground is below it
    for (const w of this.waters) { w.c = Math.cos(w.rot); w.s = Math.sin(w.rot); }
    // rocks of the rock gardens: [x, z, footprint radius, height], found through a 4 m grid
    this.rocks = (meta.rocks || []).map(r => [r[0] / 10, r[1] / 10, r[2] / 100 * 1.25, r[3] / 100]);
    this.rockGrid = new Map();
    this.rocks.forEach(r => this._gridRock(r, true));
    // Some of the smaller rocks are loose (about half of those under LOOSE_KG, picked by where they lie, so the same
    // ones every time): a tyre or a bumper that pushes one harder than the ground holds it slides it along. `home`
    // is where it was baked; it cannot go further than LOOSE_REACH from there. `moved` is the list the picture reads.
    this.nLoose = 0; this.moved = [];
    for (const r of this.rocks) { const R = r[2] / 1.25, kg = 2600 * 0.55 * Math.PI * R * R * r[3], hs = Math.sin(r[0] * 91.7 + r[1] * 47.3) * 9973.1;
      if (kg < LOOSE_KG && hs - Math.floor(hs) < LOOSE_SHARE) { r.kg = kg; r.home = [r[0], r[1]]; this.nLoose++; } }
    // What tyres have done to soft ground: how far it is pressed down, in RUT_CELL squares, kept in 4 m blocks that
    // exist only where something has been pressed.
    this.works = null;                                  // earth that has been dug or heaped up (js/earth.js), once anything has been
    this.ruts = new Map(); this.rutN = 0; this._rb = null; this._rbk = -1;
    // the shapes named obstacles are built from (tools/rig-hero/obstacles.py): ledges, slabs, humps and notches
    this.feats = (meta.feats || []).map(f => {
      const t = f[0], p = f.slice(4), o = { t, x: f[1], z: f[2], c: Math.cos(f[3]), s: Math.sin(f[3]), p };
      // u0..u1 along the trail and half-width vw: where the shape is not zero
      if (t === "L") { o.u0 = -6.4; o.u1 = p[2] + 2.2; o.vw = p[1]; } else if (t === "K") { o.u0 = -p[2]; o.u1 = p[2]; o.vw = p[1]; } else if (t === "R") { o.u0 = -p[2] / 2; o.u1 = p[2] / 2; o.vw = p[1] + 1.7; }
      else if (t === "H") { o.u0 = -p[2]; o.u1 = p[2]; o.vw = p[1]; }
      else if (t === "B") { o.u0 = -Math.max(p[1], p[2]) * 1.02; o.u1 = -o.u0; o.vw = o.u1; o.ec = Math.cos(p[3]); o.es = Math.sin(p[3]); }
      else if (t === "S") { o.u0 = -p[2] / 2; o.u1 = p[2] / 2; o.vw = p[1] + 1.5; } else { o.u0 = -p[2] / 2; o.u1 = p[2] / 2; o.vw = p[1]; }
      // The shape is whole across the trail (out to `core`), then runs on into the ground beside it and thins out
      // unevenly, as a rib of bedrock does: nothing stops dead at the edge of the trail.
      const hs = Math.sin(o.x * 12.9898 + o.z * 78.233) * 43758.5453;
      o.core = o.vw; o.ext = t === "B" || t === "K" || t === "R" ? 0 : 7 + 6 * (hs - Math.floor(hs)); o.vw = o.core + o.ext;      // (a pothole ends at its rim, a log at its ends, a rut at its walls)
      o.R = Math.hypot(Math.max(-o.u0, o.u1), o.vw);
      return o;
    });
    // the potholes among them (hot tubs), with the height of the floor and of the rain in it: what terrain-view.js stains
    this.tubs = this.feats.filter(f => f.t === "B").map(f => ({ x: f.x, z: f.z, c: f.c, s: f.s, ec: f.ec, es: f.es, b: f.p[1], a: f.p[2], floor: f.p[4], level: f.p[5], R: Math.max(f.p[1], f.p[2]) * 2 }));
    this.earth = meta.biome === "jungle";      // no bedrock here: the obstacle shapes are dug in mud and earth, and only their logs are hard
    this.featGrid = new Map();
    this.feats.forEach(f => {
      for (let cz = Math.floor((f.z - f.R) / 4); cz <= Math.floor((f.z + f.R) / 4); cz++) for (let cx = Math.floor((f.x - f.R) / 4); cx <= Math.floor((f.x + f.R) / 4); cx++) {
        const k = KEY(cx, cz); let l = this.featGrid.get(k); if (!l) this.featGrid.set(k, l = []); l.push(f);
      }
    });
    // the near tiles a shape reaches (with room to spare): only those need the ground mesh opened up for a cut
    this.featTiles = new Set();
    this.feats.forEach(f => { const R = f.R + 6; for (let tz = Math.floor((f.z - R) / this.NS); tz <= Math.floor((f.z + R) / this.NS); tz++) for (let tx = Math.floor((f.x - R) / this.NS); tx <= Math.floor((f.x + R) / this.NS); tx++) this.featTiles.add(KEY(tx, tz)); });
    this.shelves = meta.shelf || meta.ease ? [...meta.shelf || [], ...meta.ease || []].map(q => { const o = { i: q[0], y: q.slice(1).map(v => v / 100), x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (let k = 0; k < o.y.length; k++) { const x = this.px[o.i + k], z = this.pz[o.i + k]; o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.z0 = Math.min(o.z0, z); o.z1 = Math.max(o.z1, z); } return o; }) : null;
    this.hasRocks = this.rocks.length > 0 || this.feats.length > 0;
    this.obstacles = meta.obstacles || [];
    // a paved circuit has no obstacles: it has the named parts of its lap, which the progress box counts off instead
    if (meta.paved && meta.paved.loop) this._bankInit();
    // a pit lane beside the lap (Monaco): its line, height and half width, and where on the lap it leaves and comes back
    if (meta.paved && meta.paved.pit) { const q = meta.paved.pit; this.pit = { x: Float32Array.from(q.p, p => p[0]), z: Float32Array.from(q.p, p => p[1]), y: Float32Array.from(q.p, p => p[2]), half: q.half, s0: q.s0, s1: q.s1, line: q.line, n: q.p.length }; }
    if (meta.paved && meta.paved.bores && meta.paved.bores.length) this.bores = meta.paved.bores.map(b => [b.i, b.i + b.y.length - 1]);
    // where a run begins and ends: the ends of the trail, or a hill climb's own start and finish lines (`paved.start`, `paved.finish`)
    this.startS = (meta.paved && meta.paved.start) || 0; this.finishS = meta.paved && meta.paved.finish ? meta.paved.finish : this.length - 8;
    this.cross = meta.crossings ? new Crossings(this, meta.crossings) : null;      // log bridges and a ferry
    if (meta.paved) this.sections = meta.paved.sections.map((q, i, a) => ({ name: q.name, s0: q.s, s1: a[i + 1] ? a[i + 1].s : this.length }));
  }

  _gridRock(r, on) {
    const R = r[2];
    for (let cz = Math.floor((r[1] - R) / 4); cz <= Math.floor((r[1] + R) / 4); cz++) for (let cx = Math.floor((r[0] - R) / 4); cx <= Math.floor((r[0] + R) / 4); cx++) {
      const k = KEY(cx, cz); let l = this.rockGrid.get(k);
      if (on) { if (!l) this.rockGrid.set(k, l = []); l.push(r); } else if (l) { const i = l.indexOf(r); if (i >= 0) l.splice(i, 1); }
    }
  }
  rocksNear(x, z, R) { const o = new Set(); for (let cz = Math.floor((z - R) / 4); cz <= Math.floor((z + R) / 4); cz++) for (let cx = Math.floor((x - R) / 4); cx <= Math.floor((x + R) / 4); cx++) { const l = this.rockGrid.get(KEY(cx, cz)); if (l) for (const r of l) o.add(r); } return o; }
  // A blade `half` metres to either side of (x, z) comes along the way (hx, hz) by `step`: the rocks before it go with it, up to PLOWS across. Returns what they weigh, kg.
  plow(x, z, hx, hz, half, step) {
    let kg = 0; const R = half + 1.5, seen = new Set();
    for (let cz = Math.floor((z - R) / 4); cz <= Math.floor((z + R) / 4); cz++) for (let cx = Math.floor((x - R) / 4); cx <= Math.floor((x + R) / 4); cx++) { const l = this.rockGrid.get(KEY(cx, cz)); if (l) for (const r of l) seen.add(r); }
    for (const r of seen) {
      const dx = r[0] - x, dz = r[1] - z, f = dx * hx + dz * hz, a = -dx * hz + dz * hx; if (r[2] > PLOWS || r[3] < 0.05 || Math.abs(a) > half + r[2] * 0.3 || f < -0.2 || f > r[2] * 0.95 + 0.1) continue;
      if (!r.home) r.home = [r[0], r[1]]; const go = Math.min(step * 1.02 + Math.max(0, r[2] * 0.95 - f) * 0.2, step + 0.05); this._gridRock(r, false); r[0] += hx * go; r[1] += hz * go; this._gridRock(r, true); if (!r.dirty) { r.dirty = true; this.moved.push(r); } kg += 3400 * r[2] * r[2] * r[3];
    }
    return kg;
  }
  // Something pushes on the ground at (x, z): (hx, hz) along it and `load` down, newtons, for dt seconds. If a loose
  // rock is under that point and the push beats what holds it (its own weight and the load on it, times the grip of
  // rock on ground), it slides the way it is pushed, faster the harder it is overpowered. Returns the rock if it moved.
  // `speed`: how fast what pushes it is moving (m/s): hit at speed, a rock is knocked along at something like that speed.
  shove(x, z, hx, load, hz, dt, speed = 0) {
    const l = this.rockGrid.get(KEY(Math.floor(x / 4), Math.floor(z / 4))); if (!l) return null;
    let hit = null, top = 0.02, at = 0;
    for (let i = 0; i < l.length; i++) { const r = l[i]; if (!r.home) continue; const dx = x - r[0], dz = z - r[1], q2 = (dx * dx + dz * dz) / (r[2] * r[2]); if (q2 < 1) { const h = r[3] * (1 - Math.pow(q2, 1.2)); if (h > top) { top = h; hit = r; at = q2; } } }
    if (!hit) return null;
    const H = Math.hypot(hx, hz), far = Math.hypot(hit[0] - hit.home[0], hit[1] - hit.home[1]);
    // it wedges as it nears the end of its reach (it has rolled up against its neighbours)
    // (pressed on its crown it sits tight; caught on its flank it rolls out from under, which takes far less)
    const hold = (LOOSE_MU - (LOOSE_MU - LOOSE_ROLL) * Math.min(1, at * 1.6)) * (hit.kg * 9.81 + Math.max(0, load)) * (1 + 4 * Math.max(0, far / LOOSE_REACH - 0.4));
    if (H <= hold || far >= LOOSE_REACH) return null;
    const step = Math.min(1, (H - hold) / hold) * Math.max(LOOSE_SPEED, 0.6 * speed) * dt;
    this._gridRock(hit, false); hit[0] += hx / H * step; hit[1] += hz / H * step; this._gridRock(hit, true);
    if (!hit.dirty) { hit.dirty = true; this.moved.push(hit); }
    return hit;
  }
  // How far the ground here has been pressed down by tyres (m).
  rutAt(x, z) {
    if (!this.rutN) return 0;
    const bx = Math.floor(x / 4), bz = Math.floor(z / 4), k = KEY(bx, bz);
    let b = this._rb; if (k !== this._rbk) { b = this._rb = this.ruts.get(k) || null; this._rbk = k; }
    if (!b) return 0;
    // each block holds one more row and column than it owns (its neighbours' first), so the blend never leaves it
    const fx = (x - bx * 4) / RUT_CELL, fz = (z - bz * 4) / RUT_CELL, i = Math.min(RUT_N - 1, fx | 0), j = Math.min(RUT_N - 1, fz | 0), u = fx - i, v = fz - j, o = j * (RUT_N + 1) + i;
    return (b[o] * (1 - u) + b[o + 1] * u) * (1 - v) + (b[o + RUT_N + 1] * (1 - u) + b[o + RUT_N + 2] * u) * v;
  }
  _rutSet(ci, cj, d) {
    // the corner (ci, cj) of the grid of RUT_CELL squares: it belongs to one block and is the edge of up to three more
    for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) {
      const i = ci - (a ? RUT_N : 0), j = cj - (c ? RUT_N : 0), bx = Math.floor(i / RUT_N), bz = Math.floor(j / RUT_N), li = i - bx * RUT_N + (a ? RUT_N : 0), lj = j - bz * RUT_N + (c ? RUT_N : 0);
      if ((a && li !== RUT_N) || (c && lj !== RUT_N)) continue;
      const k = KEY(bx, bz); let b = this.ruts.get(k);
      if (!b) { if (this.ruts.size >= RUT_BLOCKS) { const old = this.ruts.keys().next().value; this.ruts.delete(old); } b = new Float32Array((RUT_N + 1) * (RUT_N + 1)); this.ruts.set(k, b); this._rbk = -1; }
      const o = lj * (RUT_N + 1) + li; if (d > b[o]) b[o] = d;
    }
  }
  // A tyre `wide` metres across has pressed the ground at (x, z) down to `depth`: the ground keeps it. Deepest wins;
  // the edges slope, so a rut has sides to climb and a hole has a lip.
  press(x, z, depth, wide = 0.3) {
    if (!(depth > 0.004)) return;
    const R = wide * 0.5 + RUT_CELL * 1.2, i0 = Math.floor((x - R) / RUT_CELL), i1 = Math.ceil((x + R) / RUT_CELL), j0 = Math.floor((z - R) / RUT_CELL), j1 = Math.ceil((z + R) / RUT_CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = Math.hypot(i * RUT_CELL - x, j * RUT_CELL - z) / R; if (q >= 1) continue;
      const f = q < 0.45 ? 1 : 1 - (q - 0.45) / 0.55; this._rutSet(i, j, depth * f * f * (3 - 2 * f));
    }
    this.rutN++;
  }
  // Fill the holes within r of a point back in to `keep` of their depth (the shovel).
  fill(x, z, r = 0.9, keep = 0.15) {
    if (!this.rutN) return;
    for (let bz = Math.floor((z - r) / 4); bz <= Math.floor((z + r) / 4); bz++) for (let bx = Math.floor((x - r) / 4); bx <= Math.floor((x + r) / 4); bx++) {
      const b = this.ruts.get(KEY(bx, bz)); if (!b) continue;
      for (let j = 0; j <= RUT_N; j++) for (let i = 0; i <= RUT_N; i++) if (Math.hypot(bx * 4 + i * RUT_CELL - x, bz * 4 + j * RUT_CELL - z) < r) b[j * (RUT_N + 1) + i] *= keep;
    }
  }
  // The ground as it was baked: ruts gone, loose rocks back where they lay. (The tests start every drive from this.)
  restore() {
    if (this.works) this.works.clear(); this.ruts.clear(); this.rutN = 0; this._rb = null; this._rbk = -1;
    for (const r of this.rocks) if (r.home && (r[0] !== r.home[0] || r[1] !== r.home[1])) { this._gridRock(r, false); r[0] = r.home[0]; r[1] = r.home[1]; this._gridRock(r, true); if (!r.dirty) { r.dirty = true; this.moved.push(r); } }
  }
  // Which way, and how fast (m/s), the water at a point is running: null in still water and on dry ground.
  // The pools are baked as ovals with no flow in them, so it is read off the ground: a pool whose long way runs down
  // hill is a creek, flowing that way, faster the steeper its bed; one that lies level is a pond.
  flowAt(x, z) {
    for (const w of this.waters) {
      const dx = x - w.x, dz = z - w.z, a = (dx * w.c + dz * w.s) / w.rx, b = (-dx * w.s + dz * w.c) / w.rz, q = a * a + b * b;
      if (q >= 1) continue;
      if (w.flow === undefined) {
        const long = w.rz >= w.rx, lx = long ? -w.s : w.c, lz = long ? w.c : w.s, R = Math.max(w.rx, w.rz), r = Math.min(w.rx, w.rz);
        const h1 = this.ground(w.x + lx * R * 1.1, w.z + lz * R * 1.1), h0 = this.ground(w.x - lx * R * 1.1, w.z - lz * R * 1.1), fall = (h0 - h1) / (2.2 * R);
        if (!this.nearTile(w.x, w.z)) return null;      // its ground is not in yet: ask again
        w.flow = R / r < 1.25 || Math.abs(fall) < FLOW_MIN ? null : [lx * Math.sign(fall), lz * Math.sign(fall), Math.min(FLOW_MAX, 0.3 + 3 * Math.sqrt(Math.abs(fall)))];
      }
      if (!w.flow) return null;
      const k = w.flow[2] * (1 - q * q); F2[0] = w.flow[0] * k; F2[1] = w.flow[1] * k; return F2;      // fastest in the middle of the stream, still at the banks
    }
    return null;
  }

  // Height one obstacle shape adds at a point.
  featAdd(f, x, z) {
    const dx = x - f.x, dz = z - f.z, u = dx * f.c + dz * f.s, v = -dx * f.s + dz * f.c, av = Math.abs(v);
    if (av >= f.vw || u <= f.u0 || u >= f.u1) return 0;
    if (f.t === "B") return this._bowl(f, u, v, x, z);
    if (f.t === "K") { const q = u / f.p[2]; return f.p[0] * Math.sqrt(1 - q * q) * Math.min(1, (f.vw - av) / 0.3); }      // h, half-length, half-thickness. A log lying across
    if (f.t === "R") return this._rut(f, u, v);
    // every shape carries the same broken, blocky surface: facets about a metre across
    const rough = 1 + 0.1 * Math.sin(u * 2.9 + v * 1.3) * Math.sin(v * 3.3 - u * 0.7) + 0.06 * Math.sin(u * 6.1) * Math.sin(v * 5.3);
    return this._feat(f, u, v, av) * rough;      // above the ground where it is rock standing proud, below it where the rock is cut away
  }
  // B: h, half-width, half-length, turn, floor height, water height. A pothole in the sandstone. The bowl itself is in the surveyed ground, but heights a
  // metre apart round it off: this takes the foot of the wall out to where it stands, so the floor is flat and the wall
  // steep, and the middle is no deeper than was measured. Water wears these smooth, with a slow wave round the rim.
  _bowl(f, u, v, x, z) {
    const p = f.p, a = (u * f.ec + v * f.es) / p[2], b = (-u * f.es + v * f.ec) / p[1];
    let q = Math.sqrt(a * a + b * b); if (q > 1.1) return 0;
    const w = Math.atan2(b, a); q *= 1 + 0.035 * Math.sin(w * 3 + f.x) + 0.02 * Math.sin(w * 7 + f.z);
    if (q >= 1) return 0;
    const foot = Math.min(1, q / 0.84), wall = q < 0.84 ? 1 : (1 - q) / 0.16;
    const cut = p[0] * foot * foot * (3 - 2 * foot) * wall * wall * (3 - 2 * wall), over = Math.max(0, this._bare(x, z) - p[4]);
    // (the two are blended over a hand's breadth, so there is no crease where the floor meets the wall; the last 3 cm mark all of the bowl as cut)
    const k = Math.max(0, 0.12 - Math.abs(cut - over)); return -Math.max(0, Math.min(cut, over) - k * k / 0.48) - 0.03 * wall;
  }
  // R: rut depth, half-width, length, wall height, seed. A stretch of road trucks have sunk: walls as high as `wall` either
  // side, and in the floor two ruts with a ridge between them that a rig's axles have to clear. It wanders a little from side to side.
  _rut(f, u, v) {
    const p = f.p, sm = (a, b, t) => { t = (t - a) / (b - a); return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }, end = Math.min(u - f.u0, f.u1 - u);
    const k = sm(0, 6.5, end), e = Math.abs(v - 0.28 * k * Math.sin(u * 0.21 + p[4])), lump = 0.5 + 0.5 * Math.sin(u * 0.83 + p[4] * 2) * Math.sin(u * 0.31 + v * 1.7);
    const floor = sm(p[1] + 0.5 + 0.12 * lump, p[1], e), rut = sm(0.42, 0.2, Math.abs(e - 0.82)) * (0.86 + 0.14 * lump), bank = Math.exp(-(((e - p[1] - 0.85) / 0.33) ** 2));
    return k * (-p[3] * floor - p[0] * rut * floor + 0.18 * bank * (0.6 + 0.4 * lump) * Math.min(1, (f.vw - Math.abs(v)) / 0.3)) + 0.03 * k * floor * Math.sin(u * 3.7 + v * 2.1);
  }
  // the ground as it was surveyed, straight from its tile
  _bare(x, z) {
    const t = this.nearTile(x, z); if (!t) return -1e9;      // not loaded: nothing is cut there yet
    const n = this.NN, fx = x - t.tx * this.NS, fz = z - t.tz * this.NS, i = Math.min(fx | 0, n - 2), j = Math.min(fz | 0, n - 2), u = fx - i, v = fz - j, o = j * n + i, h = t.h;
    return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + n] * (1 - u) + h[o + n + 1] * u) * v;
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
  // Is this spot on a log or a boulder, in country where the obstacle shapes are earth (`earth`)?
  _log(x, z) {
    const k = KEY(Math.floor(x / 4), Math.floor(z / 4)), fl = this.featGrid.get(k), l = this.rockGrid.get(k);
    if (fl) for (const f of fl) if (f.t === "K" && this.featAdd(f, x, z) > 0.03) return true;
    if (l) for (const r of l) if ((x - r[0]) ** 2 + (z - r[1]) ** 2 < r[2] * r[2] * 0.94) return true;
    return false;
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

  // Resolves when the pack is in, also for one that is already on its way. One that failed to come can be asked for again
  // after a few seconds (a phone that lost its signal for a moment).
  loadPack(i) {
    if (this.packState[i]) return this._coming[i];
    this.packState[i] = 1;
    return this._coming[i] = this._loadPack(i).catch(e => { setTimeout(() => { if (this.packState[i] === 1) this.packState[i] = 0; }, 3000); throw e; });
  }
  async _loadPack(i) {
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
      if (this.meta.dunes) this._evenTile(h, q);      // (bare sand shows every stored step in a low sun)
      if (this.meta.paved && this.meta.paved.y) { this._evenTile(h, q); if (!this.meta.city && !this.meta.paved.flush) this._roadTile(tile); }
      if (this.bank) this._bankTile(tile); else if (this.shelves) this._shelfTile(tile);
      this.near.set(KEY(t[0], t[1]), tile);
      if (this.onTile) this.onTile("near", t[0], t[1], tile);
      if (clock() - t0 > SLICE_MS) { await pause(); t0 = clock(); }
    }
    this.packState[i] = 2; this._lk = undefined;      // nearTile may have remembered "no ground here" for a tile that has just come in
  }

  // Heights are stored in steps of q (2 cm), 1 m apart. On pavement those steps are a washboard: at 40 mph a stiff tyre
  // meeting one loses a third of its load, and the grip with it. This finds the evenest ground that would have been stored
  // as the same numbers: each height is drawn toward its neighbours, never more than half a step from what was stored. Kerbs,
  // crests and dips are larger than that and stay. The outermost row is evened along itself only, so that two tiles that
  // share it agree on it. Not used on the trails, whose obstacles are rated on the ground as stored.
  _evenTile(h, q) {
    const n = this.NN, was = h.slice(), lim = q / 2, m = n - 1, next = new Float32Array(h.length);
    for (let pass = 0; pass < EVEN_PASSES; pass++) {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const o = j * n + i, ei = i === 0 || i === m, ej = j === 0 || j === m;
        const a = ei && ej ? h[o] : ei ? (h[o - n] + h[o + n]) / 2 : ej ? (h[o - 1] + h[o + 1]) / 2 : (h[o - 1] + h[o + 1] + h[o - n] + h[o + n]) / 4;
        const d = h[o] + (a - h[o]) * 0.8 - was[o]; next[o] = was[o] + (d > lim ? lim : d < -lim ? -lim : d);
      }
      h.set(next);
    }
  }

  // A track's road lies on its line's own profile (paved.y) as far as ROAD_VERGE past its edges, as the bake means it to. The
  // baked ground has a jolt in it wherever the line crosses from one tile to the next on a slope: up to 27 cm, in the middle of
  // the road only (bake.py smoothed each tile by itself). A city's streets are the surveyed ones and are left as they are.
  _roadTile(t) {
    const n = this.NN, x0 = t.tx * this.NS, z0 = t.tz * this.NS, P = this.meta.paved, m = this.px.length, last = P.loop ? m : m - 1, best = new Map();
    const y = this.roadY || (this.roadY = evenLine(P.y, P.loop));
    for (let k = 0; k < last; k++) {
      const e = k + 1 < m ? k + 1 : 0, R = this.halfAt(k) + ROAD_VERGE + ROAD_EASE, ax = this.px[k] - x0, az = this.pz[k] - z0;
      if (ax < -R - 4 || az < -R - 4 || ax > n + R + 4 || az > n + R + 4) continue;
      const bx = this.px[e] - x0 - ax, bz = this.pz[e] - z0 - az, l2 = bx * bx + bz * bz || 1; if (l2 > 400) continue;
      const i0 = Math.max(0, Math.ceil(Math.min(ax, ax + bx) - R)), i1 = Math.min(n - 1, Math.floor(Math.max(ax, ax + bx) + R)), j0 = Math.max(0, Math.ceil(Math.min(az, az + bz) - R)), j1 = Math.min(n - 1, Math.floor(Math.max(az, az + bz) + R));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const u = Math.max(0, Math.min(1, ((i - ax) * bx + (j - az) * bz) / l2)), d = Math.hypot(i - ax - bx * u, j - az - bz * u); if (d > R) continue;
        const o = j * n + i, was = best.get(o); if (was && was[0] <= d) continue;
        best.set(o, [d, y[k] + (y[e] - y[k]) * u, Math.min(1, (R - d) / ROAD_EASE)]);
      }
    }
    for (const [o, [, to, w]] of best) t.h[o] += (to - t.h[o]) * w;
  }

  // A circuit's road is not flat across. Each bend is banked toward its inside, more the tighter it is (BANK_GAIN times
  // the curvature, to BANK_MAX; the two Karussells to BANK_KAR), and has a raised kerb along both edges. The surveyed ground
  // has none of this at 10 to 30 m a sample, so it is worked out from the line and pressed into the 1 m ground as each
  // tile loads: what the tyres feel and what is drawn are the same ground. track.js lays the road to the same figures.
  _bankInit() {
    const P = this.meta.paved, N = this.px.length, n = this.lapN, px = this.px, pz = this.pz, wrap = i => ((i % n) + n) % n;
    const tx = new Float32Array(n), tz = new Float32Array(n), k = new Float32Array(n), slope = new Float32Array(n), kerb = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const a = wrap(i - 1), b = wrap(i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l; }
    for (let i = 0; i < n; i++) { const a = wrap(i - 4), b = wrap(i + 4); let d = this.ps[b] - this.ps[a]; if (d <= 0) d += this.lapL; k[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / Math.max(1, d); }
    const kar = new Uint8Array(n); (P.sections || []).forEach((q, j, a) => { if (!/karussell/i.test(q.name)) return; const s1 = a[j + 1] ? a[j + 1].s : this.length; for (let i = 0; i < n; i++) if (this.ps[i] >= q.s && this.ps[i] < s1) kar[i] = 1; });
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) { let m = 0; for (let j = -8; j <= 8; j++) m += k[wrap(i + j)]; m /= 17; const top = kar[i] && Math.abs(m) > 0.012 ? BANK_KAR : BANK_MAX; raw[i] = -Math.sign(m) * Math.min(top, Math.abs(m) * (top === BANK_KAR ? 14 : BANK_GAIN)); kerb[i] = P.kerb ? +P.kerb[i] : Math.abs(m) > 0.0075 ? 3 : 0; }      // 1 a kerb on the left, 2 on the right, 3 both
    for (let i = 0; i < n; i++) { let m = 0; for (let j = -10; j <= 10; j++) m += raw[wrap(i + j)]; slope[i] = m / 21; }
    if (P.bank) for (let i = 0; i < n; i++) slope[i] = P.bank[i] / 1000;      // measured by survey: how far it rises to the right, mm in each metre
    // which points of the line are near a spot on the ground: a 16 m grid of them
    const cells = new Map(); for (let i = 0; i < n; i++) { const key = KEY(Math.floor(px[i] / 16), Math.floor(pz[i] / 16)); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(i); }
    if (n < N) { const more = a => { const o = new a.constructor(N); for (let i = 0; i < N; i++) o[i] = a[i % n]; return o; }; this.bank = { slope: more(slope), kerb: more(kerb), tx: more(tx), tz: more(tz), cells, hw: P.width / 2 }; return; }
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
    if (this.meta.paved.flush) return 0;      // the baked ground has the road's tilt in it already (a lap that crosses itself on the flat)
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

  // Shelf roads (meta.shelf, written by tools/rig-hero/shelves.mjs), and the few places eased by hand (meta.ease, tools/rig-hero/ease.mjs): [first point of the line, then the height of the line at it and at
  // each point after it, cm]. Cut into the hill and filled on the drop side to a bench SHELF_HALF either side of the line, as
  // such a road is built. What lies within the banks either side is the surveyed ground.
  _shelfTile(t) {
    const n = this.NN, x0 = t.tx * this.NS, z0 = t.tz * this.NS, R = 7; let near = null;
    for (const q of this.shelves) {
      if (q.x1 < x0 - R || q.x0 > x0 + n + R || q.z1 < z0 - R || q.z0 > z0 + n + R) continue;
      const m = q.y.length;
      for (let k = 0; k + 1 < m; k++) {
        const ax = this.px[q.i + k] - x0, az = this.pz[q.i + k] - z0, bx = this.px[q.i + k + 1] - x0 - ax, bz = this.pz[q.i + k + 1] - z0 - az, l2 = bx * bx + bz * bz || 1;
        const i0 = Math.max(0, Math.ceil(Math.min(ax, ax + bx) - R)), i1 = Math.min(n - 1, Math.floor(Math.max(ax, ax + bx) + R)), j0 = Math.max(0, Math.ceil(Math.min(az, az + bz) - R)), j1 = Math.min(n - 1, Math.floor(Math.max(az, az + bz) + R));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          let u = ((i - ax) * bx + (j - az) * bz) / l2; if (k > 0 && u < 0) u = 0; if (k + 2 < m && u > 1) u = 1; if (u < 0 || u > 1) continue;      // nothing beyond the two ends
          const d = Math.hypot(i - ax - bx * u, j - az - bz * u), o = j * n + i; if (d > R) continue;
          if (!near) near = new Map(); const was = near.get(o); if (was && was[0] <= d) continue;
          const at = k + u, y = q.y[k] + (q.y[k + 1] - q.y[k]) * u, w = Math.min(1, (at + 0.3) / 3, (m - 1 - at + 0.3) / 3) * Math.min(1, (R - d) / 2);
          near.set(o, [d, y, w]);
        }
      }
    }
    if (!near) return;
    for (const [o, [d, y, w]] of near) {
      const flat = Math.min(d, SHELF_HALF + 0.5) * 0.05 + 0.04, out = Math.max(0, d - SHELF_HALF - 0.5), h = t.h[o] - y;      // half a metre more than the bench: the ground between two samples 1 m apart is a straight line
      t.h[o] += (Math.max(-flat - out * 1.2, Math.min(flat + out * 2.2, h)) - h) * w;
    }
  }

  // A place too big to hold all at once, driven in any direction (`meta.roam`, the dunes): its packs are squares of ground,
  // sent for by where the rig is and let go again well behind it. Resolves when all within r is in.
  wantAt(x, z, r = ROAM_IN) {
    const jobs = [];
    this.meta.near.packs.forEach((p, i) => { if (this.packState[i] !== 2 && this._packGap(i, x, z) < r) jobs.push(this.loadPack(i)); });
    return Promise.all(jobs);
  }
  // How far a point is from the nearest edge of a pack's ground.
  _packGap(i, x, z) {
    if (!this._packBox) { this._packBox = this.meta.near.packs.map(p => { const a = p.tiles.map(t => t[0]), b = p.tiles.map(t => t[1]), S = this.NS; return [Math.min(...a) * S, Math.min(...b) * S, (Math.max(...a) + 1) * S, (Math.max(...b) + 1) * S]; }); }
    const b = this._packBox[i]; return Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
  }
  // `at`: every place that still needs its ground, [x, z] each (the rig, the convoy).
  roam(at) {
    for (const [x, z] of at) this.meta.near.packs.forEach((p, i) => { if (!this.packState[i] && this._packGap(i, x, z) < ROAM_IN) this.loadPack(i).catch(e => console.error(e)); });
    for (let i = 0; i < this.packState.length; i++) {
      if (this.packState[i] !== 2 || at.some(q => this._packGap(i, q[0], q[1]) < ROAM_OUT)) continue;
      for (const t of this.meta.near.packs[i].tiles) this.near.delete(KEY(t[0], t[1]));
      this.packState[i] = 0; this._lk = undefined;
    }
  }

  // Load the packs for the stretch of trail around s (metres along it). Returns a promise for the ones it started.
  want(s, ahead = 700, behind = 350) {
    if (this.meta.roam) { const o = this.pathAt(s, {}); return this.wantAt(o.x, o.z); }
    const packs = this.meta.near.packs, jobs = [], L = this.lapL, lap = !!(this.meta.paved && this.meta.paved.loop);
    for (let i = 0; i < packs.length; i++) {
      const a = packs[i].s0, b = i + 1 < packs.length ? packs[i + 1].s0 : this.length;
      if (this.packState[i]) continue;
      // a road that doubles back up a mountain passes the same ground on several legs: the bake lists them all (`ss`)
      if (packs[i].ss) { if (packs[i].ss.some(q => q[0] < s + ahead && q[1] > s - behind)) jobs.push(this.loadPack(i)); continue; }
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
      return (this.hasRocks ? g + this.rockAt(x, z) : g) + (this.props ? this.props.add(x, z) : 0) + (this.works ? this.works.at(x, z) : 0) + (this.heaps ? this.heaps.at(x, z) : 0) - (this.rutN ? this.rutAt(x, z) : 0);
    }
    if (this.cross) { const y = this.cross.deckY(x, z); if (y === y) return y; }      // a deck stands at its own height, whether or not the ground beside it is in yet
    if (this.bores) { const y = this._boreY(x, z); if (y === y) return y; }
    return this.coarse(x, z);
  }
  // Inside a bored tunnel the coarse ground is the mountain overhead, so until the close-up ground is in the road's
  // own height stands for it there: nothing is ever set down on top of the mountain.
  _boreY(x, z) {
    const px = this.px, pz = this.pz;
    for (const b of this.bores) { let best = 64, bi = -1;
      for (let i = b[0]; i <= b[1]; i += 2) { const dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
      if (bi >= 0) return this.meta.paved.y[bi] / 100; }
    return NaN;
  }
  // How far above the ground a rig drives on the surface is drawn at a spot: a paved track's road is laid a little
  // over the ground (`trackLift`, set by track.js), and a city's pavements stand a kerb higher than the ground under
  // them (`walkY`, set by city.js; the Playground sets one for its oval). The rig's model is stood on the drawn surface by this much, wheel by wheel
  // (`sync` in rig-model.js); what the rig does is worked out on the ground alone.
  shown(x, z, surf) {
    let d = 0;
    if (this.trackLift) {
      // on the strip of road itself, by its own width (asphalt runs on past its edges, and through a town), and on a
      // kerb, which is drawn at about the height of the raised road
      const B = this.bank, P = this.meta.paved, n = this.px.length; let i = -1, tx = 0, tz = 0;
      if (B) { i = this.lapNear(x, z); if (i >= 0) { tx = B.tx[i]; tz = B.tz[i]; } }
      else if (P) {      // a road from one place to another has no banking to look its line up through: its own 16 m grid of points
        let C = this._roadCells; if (!C) { C = this._roadCells = new Map(); for (let k = 0; k < n; k++) { const key = KEY(Math.floor(this.px[k] / 16), Math.floor(this.pz[k] / 16)), c = C.get(key); if (c) c.push(k); else C.set(key, [k]); } }
        const cx = Math.floor(x / 16), cz = Math.floor(z / 16); let bd = 400;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = C.get(KEY(cx + a, cz + b)); if (!c) continue; for (const k of c) { const dx = this.px[k] - x, dz = this.pz[k] - z, q = dx * dx + dz * dz; if (q < bd) { bd = q; i = k; } } }
        if (i >= 0) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), l = Math.hypot(this.px[b] - this.px[a], this.pz[b] - this.pz[a]) || 1; tx = (this.px[b] - this.px[a]) / l; tz = (this.pz[b] - this.pz[a]) / l; }
      } else if (surf === ASPHALT) d = this.trackLift;
      if (i >= 0) { const o = (x - this.px[i]) * -tz + (z - this.pz[i]) * tx, ao = Math.abs(o), hw = this.halfAt(i);
        if (ao <= hw - ROAD_LIP || B && ao <= hw + KERB_W - ROAD_LIP && B.kerb[i] & (o > 0 ? 2 : 1)) d = this.trackLift; }
      if (!d && P && P.flush && surf === ASPHALT) d = this.trackLift;      // (an airfield's paving is all drawn)
    }
    if (this.walkY) { const y = this.walkY(x, z); if (y === y) { const k = y - this.height(x, z); if (k > d && k < SHOWN_MAX) d = k; } }
    return d;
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
    if (!t) return this.offSurf;
    if (this.props) { const s = this.props.surf(x, z); if (s >= 0) return s; }
    if (this.works) { const w = this.works; this.works = null; const c = this.surface(x, z); this.works = w; return w.surf(x, z, c); }      // (ground that has been moved, js/earth.js)
    const n = this.NN;
    let i = Math.round(x - t.tx * this.NS), j = Math.round(z - t.tz * this.NS);
    const c = t.s[(j * n + i) * 3];
    // Antarctica: the groomed line is packed snow, and so are the shapes that stand on snow and ice; beside the line it is soft
    if (this.meta.biome === "polar" && (c === 4 || c === 9)) return this.hasRocks && Math.abs(this.rockAt(x, z)) > 0.03 || c === 4 && t.s[(j * n + i) * 3 + 1] > 90 ? 10 : c;
    if (this.hasRocks && (this.earth ? this._log(x, z) : Math.abs(this.rockAt(x, z)) > 0.03)) return 1;      // on a rock, or in one that is cut away
    return c;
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
  // The same for something that is driving the route: where the route runs back beside itself (a town tour, a switchback) it
  // stays on the stretch it was on, unless another is nearer by a good margin. (`nd` and `ns` as above.)
  // `cut` is set when the rig has left out a loop of the route by driving straight on where it turned off (`meta.rounds`).
  stayOnPath(x, z, hint, reach = 80) {
    this.cut = false;
    if (hint < 0) return this.nearestOnPath(x, z, hint, reach);
    const i = this.nearestOnPath(x, z, hint, STAY_NEAR), d = this.nd, s = this.ns, j = this.nearestOnPath(x, z, hint, reach);
    if (d > this.nd + STAY_BY || d > STAY_MAX) {
      for (const [a, b, c, d] of this.meta.rounds || []) { const off = c > d ? a : b, on = c > d ? c : d; if (this.nd > 6 && hint > off - 20 && hint < off + 30) {
        const e = this.nd, t = this.ns, k = this.nearestOnPath(x, z, on + 30, 28); if (this.nd < 4) { this.cut = true; return k; } this.nd = e; this.ns = t;
      } }
      return j;
    }
    this.nd = d; this.ns = s; return i;
  }
  // The route can drive a stretch of trail twice, up to a loop and again after it (`meta.rounds`: the route points where that
  // stretch begins and ends the first time, and the second). A spur is driven out and back: then the second pair runs backward
  // (its end is the greater one first), point for point. Looking for the nearest point finds the first of the two; this
  // gives the one that is nearer to s along the route. (`ns` as above.)
  pass(i, s) {
    for (const [a, b, c, d] of this.meta.rounds || []) {
      const m = c > d ? -1 : 1, k = i >= a && i <= b ? c + (i - a) * m : i >= Math.min(c, d) && i <= Math.max(c, d) ? a + (i - c) * m : -1;
      if (k >= 0 && Math.abs(this.ps[k] - s) < Math.abs(this.ps[i] - s)) { this.ns = this.ps[k]; return k; }
    }
    return i;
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
