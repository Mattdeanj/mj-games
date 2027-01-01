// The jungle beside the Amazon mud road, opened up for Hunted (js/hunted.js). The owner, 2027-01-01: "Although it doesn't give you a lot of left
// and right to run, just straight." So for a hunt, and only then, the forest either side of the road (trail k10, between the long hill and the
// ferry) has logging tracks that leave the road and come back to it, clearings, a shallow creek to drive up, nooks in the thick of it to hide in,
// and giants fallen across the road that have to be gone round.
//
// Nothing of it is in the baked ground: it is worked into the near tiles after they are read and before they are drawn, so the road everybody else
// drives is untouched and there is nothing more to download. Where the baked ground has a hole (it follows the road about 110 m either side) a tile
// is made from the coarse heights. The same seed gives the same jungle, so a friend in the same room gets the same one. No drawing here: Node can run it.
//
// Places are told as s, metres along the road (the hunt runs it backwards, from START down to the ferry), and l, metres to its side (+ is to the
// right of someone driving the road the usual way).
import { DIRT, MUD, GRASS, BED } from "./surfaces.js";

export const START = 5560, END = 1290, WIDE = 205;      // where a hunt begins, the ferry's bank, and how far either side the jungle is made, m
const ROAD = 3.7, CREEK_Y = 16.72, CREEK_DEEP = 0.26, VEG = 242, EDGE = 3.4, KEY = (x, z) => (x + 32768) * 65536 + z + 32768, VKEY = (x, z) => (x + 65536) * 262144 + z + 65536;
// Away from the two mudholes that have a name, and a way round them, the road's mud lies on one side of it or the other: a rig that stops in it with
// one pair of wheels driven would never leave, and any rig has to have a chance here
const HOLES = [[2326, 2374], [3728, 3772]];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const rnd = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export class HuntedGround {
  constructor(world, seed = 1) { this.w = world; this.seed = seed; this.tracks = []; this.glades = []; this.nooks = []; this.logs = []; this.solids = []; this.creek = null; this.o = {}; this._plan(); }
  // a place beside the road, in the world. The road is all but straight: its way is taken over 24 m, so what runs beside it runs smoothly
  at(s, l) { const w = this.w, a = this._a || (this._a = {}), b = this._b || (this._b = {}); w.pathAt(s - 12, a); w.pathAt(s + 12, b); let hx = b.x - a.x, hz = b.z - a.z; const q = Math.hypot(hx, hz) || 1; hx /= q; hz /= q; w.pathAt(s, a); return [a.x - hz * l, a.z + hx * l, hx, hz]; }
  // and the other way round: [s, l] of a place in the world
  of(x, z, hint = -1) { const w = this.w, nd = w.nd, ns = w.ns, i = w.nearestOnPath(x, z, hint), a = this.o; w.pathAt(w.ns, a); const u = (x - a.x) * a.hx + (z - a.z) * a.hz, r = [w.ns + u, (x - a.x) * -a.hz + (z - a.z) * a.hx, i]; w.nd = nd; w.ns = ns; return r; }

  // ---------------------------------------------------------------- what goes where
  _plan() {
    const R = rnd(this.seed * 7919 + 13), side = R() < 0.5 ? 1 : -1, j = k => (R() - 0.5) * 2 * k;
    // a track: points [s, l] with a smooth line through them
    const line = (kind, P, half) => { const t = { kind, half, P, pts: [] }; this.tracks.push(t); return t; };
    const loop = (s0, s1, l, sd, more = {}) => { const n = 5, P = [[s0 + 7, 0], [s0 - 9, sd * 9]]; for (let i = 1; i < n; i++) { const u = i / n; P.push([s0 + (s1 - s0) * u + j(14), sd * (l * (0.75 + 0.35 * Math.sin(Math.PI * u)) + j(l * 0.12))]); } P.push([s1 + 9, sd * 9], [s1 - 7, 0]); return Object.assign(line("track", P, 2.1), { s0, s1, sd, l }, more); };
    const L = this.loops = [
      loop(5440, 5130, 34, side),                 // round the log bridge, through its creek
      loop(5010, 4560, 80, -side),                // over the hill
      loop(4790, 4300, 62, side),
      loop(4150, 3640, 74, -side),                // round the ruts the trucks dug
      loop(3880, 3440, 92, side),
      loop(3370, 2900, 66, -side),
      loop(3110, 2690, 84, side),
      loop(2560, 2030, 88, -1),                   // the dry way past the mudhole; the creek is the wet one
      loop(1960, 1560, 62, -1)
    ];
    // the creek, up the flat ground by the river: three ways in
    const c = this.creek = line("creek", [[2450, 118], [2330, 128], [2210, 112], [2100, 126], [1980, 112], [1860, 126], [1740, 116]].map(([s, l]) => [s + j(10), l + j(6)]), 3.3); c.water = true;
    line("track", [[2560, 0], [2540, 9], [2505, 60], [2462, 104], c.P[0]], 2.1); line("track", [[2095, 0], [2085, 9], [2086, 50], [2094, 96], c.P[3]], 2.0); line("track", [[1690, 0], [1706, 9], [1724, 56], [1738, 96], c.P[6]], 2.1);
    // clearings where the loggers worked, on the loops
    for (const k of [1, 3, 4, 6, 7]) { const t = L[k], u = 0.35 + R() * 0.3, s = t.s0 + (t.s1 - t.s0) * u, g = { s, l: t.sd * t.l * 1.08, r: 17 + R() * 8, n: this.glades.length }; this.glades.push(g); }
    this.glades.push({ s: START + 8, l: -side * 9, r: 15, n: this.glades.length, camp: true });
    // nooks: a short way in under the leaves, where a rig with its lights out is hard to see. By the road, and off the loops
    const nook = (s, l, sd, from) => { const deep = 15 + R() * 5, e = [s - 5 + j(4), l + sd * deep]; this.nooks.push({ s: e[0], l: e[1], r: 6, n: this.nooks.length }); line("nook", [[s + 6, l], [s + 2, l + sd * 6], e], 1.9); return from; };
    for (let s = START - 190; s > END + 140; s -= 245 + R() * 90) { const q = s + j(20), on = L.find(t => q < t.s0 + 24 && q > t.s0 - 30 || q < t.s1 + 30 && q > t.s1 - 24); const sd = R() < 0.5 ? 1 : -1; if (on || q > 2310 && q < 2390 || Math.abs(q - 5300) < 70) continue; nook(q, 0, sd); }
    for (const t of L) { const u = 0.3 + R() * 0.45; this.late = this.late || []; this.late.push([t, u]); }
    // and the giants across the road, each where there is a way round it
    const spots = [[4700, [1, 2]], [3760, [3, 4]], [3000, [5, 6]], [2200, [7]], [1760, [8]]], keep = spots.filter((q, i) => i !== (R() * 5 | 0)); for (const [s] of keep.slice(0, 4)) this.logs.push({ s: s + j(28), l: j(1.5), a: j(0.35), len: 9.5, r: 0.62 });
    // the lines themselves, a point a metre
    for (const t of this.tracks) this._draw(t);
    for (const [t, u] of this.late) { const p = t.pts[Math.round((t.pts.length - 1) * u)], q = this.of(p[0], p[1]); nook(q[0], q[1], Math.sign(q[1]) || 1); this._draw(this.tracks[this.tracks.length - 1]); this.nooks[this.nooks.length - 1].from = p; }
    for (const g of this.glades) { const [x, z] = this.at(g.s, g.l); g.x = x; g.z = z; } for (const n of this.nooks) { const [x, z] = this.at(n.s, n.l); n.x = x; n.z = z; }
    for (const g of this.logs) { const [x, z, hx, hz] = this.at(g.s, g.l), c = Math.cos(g.a), s = Math.sin(g.a); g.x = x; g.z = z; g.ux = -hz * c + hx * s; g.uz = hx * c + hz * s; }
    { const a = this.at(2095, 120); this.pool = { x: a[0], z: a[1], rx: 388, rz: 34, rot: Math.atan2(a[3], a[2]), level: CREEK_Y, depth: 0.35, hunted: true }; this.pool.c = Math.cos(this.pool.rot); this.pool.s = Math.sin(this.pool.rot); }
  }
  _draw(t) {
    const P = t.P.map(q => this.at(q[0], q[1])), out = t.pts, n = P.length;
    for (let i = 0; i < n - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)], m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]))); for (let k = 0; k < m; k++) { const u = k / m, u2 = u * u, u3 = u2 * u; out.push([0, 1].map(e => 0.5 * (2 * b[e] + (c[e] - a[e]) * u + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * u2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * u3))); } }
    out.push(P[n - 1].slice(0, 2));
  }

  // ---------------------------------------------------------------- the work on the ground
  // Everything a hunt needs of the ground is brought in at once; then it is made over. `tick`: how far along, 0 to 1.
  async load(tick = () => {}) {
    const w = this.w, packs = w.meta.near.packs, jobs = []; let got = 0;
    packs.forEach((p, i) => { const a = p.s0, b = i + 1 < packs.length ? packs[i + 1].s0 : w.length; if (a < START + 760 && b > END - 360) jobs.push(w.loadPack(i).then(() => tick(0.8 * ++got / jobs.length))); }); await Promise.all(jobs);
    this._fill(); tick(0.9); this._shape(); w.waters.push(this.pool); w._lk = undefined; w.hunted = this; tick(1);
  }
  // Ground where the bake left none: the coarse heights, moved to meet the baked tiles beside it, with the forest growing on.
  _fill() {
    const w = this.w, NS = w.NS, N = w.NN, want = new Set(), lack = [], seam = new Map();
    for (let s = END - 120; s <= START + 200; s += 32) for (let l = -WIDE; l <= WIDE; l += 32) { const [x, z] = this.at(s, l), tx = Math.floor(x / NS), tz = Math.floor(z / NS), k = KEY(tx, tz); if (!w.near.has(k) && !want.has(k)) { want.add(k); lack.push([tx, tz]); } }
    // how far the baked ground is off the coarse one along every edge the two share, kept by 16 m squares
    const note = (x, z, h) => { const k = KEY(Math.floor(x / 16), Math.floor(z / 16)); let a = seam.get(k); if (!a) seam.set(k, a = []); a.push(x, z, h - w.coarse(x, z)); };
    for (const [tx, tz] of lack) for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const t = w.near.get(KEY(tx + dx, tz + dz)); if (!t) continue; for (let i = 0; i < N; i += 4) { const a = dx ? (dx < 0 ? N - 1 : 0) : i, b = dz ? (dz < 0 ? N - 1 : 0) : i; note(t.tx * NS + a, t.tz * NS + b, t.h[b * N + a]); } }
    const off = (x, z) => { let sum = 0.0012, v = 0; const cx = Math.floor(x / 16), cz = Math.floor(z / 16); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = seam.get(KEY(cx + a, cz + b)); if (q) for (let i = 0; i < q.length; i += 3) { const d = Math.hypot(q[i] - x, q[i + 1] - z); if (d < 32) { const g = (1 - d / 32) ** 2 / (d * d + 0.05); sum += g; v += g * q[i + 2]; } } } return v / sum; };
    const M = NS / 8 + 1, D = new Float32Array(M * M), made = [];
    for (const [tx, tz] of lack) {
      const h = new Float32Array(N * N), s = new Uint8Array(N * N * 3), X = tx * NS, Z = tz * NS; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) D[j * M + i] = off(X + i * 8, Z + j * 8);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = Math.min(M - 2, i >> 3), b = Math.min(M - 2, j >> 3), u = i / 8 - a, v = j / 8 - b, q = b * M + a, o = j * N + i, x = X + i, z = Z + j; h[o] = w.coarse(x, z) + (D[q] * (1 - u) + D[q + 1] * u) * (1 - v) + (D[q + M] * (1 - u) + D[q + M + 1] * u) * v + 0.07 * (Math.sin(x * 0.61 + Math.sin(z * 0.37) * 2) + Math.sin(z * 0.53 + Math.sin(x * 0.29) * 2)); s[o * 3] = DIRT; s[o * 3 + 2] = VEG; }
      for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const t = w.near.get(KEY(tx + dx, tz + dz)); if (t) for (let i = 0; i < N; i++) { const a = dx < 0 ? 0 : dx > 0 ? N - 1 : i, b = dz < 0 ? 0 : dz > 0 ? N - 1 : i; h[b * N + a] = t.h[(dz ? N - 1 - b : b) * N + (dx ? N - 1 - a : a)]; } }
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const t = w.near.get(KEY(tx + dx, tz + dz)); if (t) h[(dz < 0 ? 0 : N - 1) * N + (dx < 0 ? 0 : N - 1)] = t.h[(dz < 0 ? N - 1 : 0) * N + (dx < 0 ? N - 1 : 0)]; }
      made.push({ tx, tz, h, s, made: true });
    }
    for (const t of made) { w.near.set(KEY(t.tx, t.tz), t); if (w.onTile) w.onTile("near", t.tx, t.tz, t); } this.made = made; w._lk = undefined;
  }
  _shape() {
    const w = this.w, NS = w.NS, N = w.NN, V = new Map(), put = (x, z, q) => { const k = VKEY(x, z), a = V.get(k); if (!a || q.d - q.half < a.d - a.half) V.set(k, q); };
    // what every metre of ground round a line has to do with it: how far off it is, and how high the line runs there
    for (const t of this.tracks) {
      const P = t.pts, n = P.length, y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = w.ground(P[i][0], P[i][1]);
      const pin = new Uint8Array(n); for (let i = 0; i < n; i++) if (Math.abs(this.of(P[i][0], P[i][1])[1]) < ROAD + 0.6) pin[i] = 1;
      if (t.water) y.fill(CREEK_Y - CREEK_DEEP); else {
        for (let i = 0; i < n; i++) { const d = w.waterDepth(P[i][0], P[i][1], y[i]); if (d > 0.3) y[i] += d - 0.3; }      // a ford is a shallow place
        // evened out along itself, and never steeper than a rig on road tires gets up
        for (let pass = 0; pass < 26; pass++) for (let i = 1; i < n - 1; i++) if (!pin[i]) y[i] = (y[i - 1] + y[i] * 2 + y[i + 1]) / 4; const G = 0.2; for (let pass = 0; pass < 3; pass++) { for (let i = 1; i < n; i++) if (!pin[i]) y[i] = clamp(y[i], y[i - 1] - G, y[i - 1] + G); for (let i = n - 2; i >= 0; i--) if (!pin[i]) y[i] = clamp(y[i], y[i + 1] - G, y[i + 1] + G); }
        if (this._meets(t)) { const e = CREEK_Y - CREEK_DEEP; for (let i = 0; i < n; i++) { const q = (n - 1 - i) * 0.14; y[i] = Math.min(y[i], Math.max(e, e + q)); } }      // (down to the creek)
      }
      t.y = y; const R = Math.ceil(t.half + EDGE + 1);
      for (let i = 0; i < n; i++) { const cx = Math.round(P[i][0]), cz = Math.round(P[i][1]); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const d = Math.hypot(cx + a - P[i][0], cz + b - P[i][1]); if (d < t.half + EDGE + 0.6) put(cx + a, cz + b, { d, y: y[i], half: t.half, t, i, side: (cx + a - P[i][0]) * (P[Math.min(n - 1, i + 1)][1] - P[Math.max(0, i - 1)][1]) - (cz + b - P[i][1]) * (P[Math.min(n - 1, i + 1)][0] - P[Math.max(0, i - 1)][0]) }); } }
    }
    const G = this.glades, ob = this.pool, R2 = rnd(this.seed + 99);
    for (const t of w.near.values()) {
      const X = t.tx * NS, Z = t.tz * NS; let any = false; const near = G.filter(g => g.x > X - g.r - 8 && g.x < X + NS + g.r + 8 && g.z > Z - g.r - 8 && g.z < Z + NS + g.r + 8);
      const wet = Math.abs(X + 64 - ob.x) < 480 && Math.abs(Z + 64 - ob.z) < 480;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = j * N + i, x = X + i, z = Z + j, q = V.get(VKEY(x, z)); if (t.s[o * 3] === MUD && !t.made) { if (this._road(x, z) < ROAD + 1.5 && !HOLES.some(h => this.rs > h[0] && this.rs < h[1]) && (this.rl * (Math.floor(this.rs / 46) % 2 ? 1 : -1) < 0.4 || Math.abs(this.rs - START) < 30)) { t.s[o * 3] = DIRT; any = true; } } if (!q && !near.length && !wet) continue; let c = t.s[o * 3], road = false; const wob = Math.sin(x * 0.7 + z * 0.3) + Math.sin(z * 0.9 - x * 0.4);
        if (q || near.length) { const l = this._road(x, z); road = l < ROAD + 0.9; if (near.length && !road) for (const g of near) { const d = Math.hypot(x - g.x, z - g.z) + wob * 1.3; if (d < g.r) { c = t.s[o * 3] = GRASS; t.s[o * 3 + 1] = 0; t.s[o * 3 + 2] = Math.min(t.s[o * 3 + 2], d > g.r - 3 ? 60 : 9); any = true; } } }
        if (q && !road) {
          const e = q.d - q.half, k = ease(1 - e / EDGE), creek = q.t.water; any = true; let y = q.y; if (creek) y += e > -1 ? (e + 1) * 0.05 : 0; else y += -0.05 * Math.max(0, 1 - Math.abs(q.d - 0.95) / 0.5) + 0.012 * wob;      // two worn wheel tracks
          t.h[o] += (y - t.h[o]) * (e <= 0 ? 1 : k);
          if (e < 0.4) { t.s[o * 3] = creek ? BED : c === GRASS && q.t.kind !== "track" ? GRASS : Math.sin(q.i * 0.045 + q.t.half * 9) > 0.86 && q.side > 0.3 ? MUD : DIRT; t.s[o * 3 + 1] = creek ? 0 : clamp(210 - Math.abs(q.d - 0.95) * 130, 0, 200); t.s[o * 3 + 2] = 0; }
          else t.s[o * 3 + 2] = e < 1.4 ? 0 : Math.min(t.s[o * 3 + 2], q.t.kind === "nook" ? 255 : 200);
        }
        // the creek's water lies level: no hollow beside it that it would fill
        if (wet && !(q && q.t.water && q.d < q.half + 0.5)) { const dx = x - ob.x, dz = z - ob.z, a = (dx * ob.c + dz * ob.s) / ob.rx, b = (-dx * ob.s + dz * ob.c) / ob.rz; if (a * a + b * b < 1.06 && t.h[o] < CREEK_Y + 0.14) { if (q && q.t.water) { t.h[o] = Math.max(t.h[o], CREEK_Y - 0.1 + Math.min(0.24, (q.d - q.half) * 0.2)); } else if (!q || q.y > CREEK_Y + 0.14) { t.h[o] = CREEK_Y + 0.14; } any = true; } }
      }
      if (any) t.worked = true;
    }
    w._lk = undefined; this.nooks = this.nooks.filter(n => this.cover(n.x + 5.5, n.z) + this.cover(n.x - 5.5, n.z) + this.cover(n.x, n.z + 5.5) + this.cover(n.x, n.z - 5.5) > 1.6);      // (one that came out beside another track hides nobody)
    // giants over the road: what a rig meets is a row of round stems, like the trees
    for (const g of this.logs) { const y = w.ground(g.x, g.z); g.y = y; for (let u = -g.len; u <= g.len; u += 0.8) { const x = g.x + g.ux * u, z = g.z + g.uz * u; this.solids.push([x, z, g.r, w.ground(x, z) + g.r * 1.9]); } }
    for (const g of this.glades) { const n = 3 + (R2() * 3 | 0); g.stumps = []; for (let i = 0; i < n * 3 && g.stumps.length < n; i++) { const a = R2() * 6.283, r = g.r * (0.35 + R2() * 0.5), x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r, q = V.get(VKEY(Math.round(x), Math.round(z))); if (q || this._road(x, z) < 9) continue; const k = 0.35 + R2() * 0.3; g.stumps.push([x, w.ground(x, z), z, k]); this.solids.push([x, z, k, w.ground(x, z) + 0.9]); } }
  }
  _meets(t) { const a = t.pts[t.pts.length - 1]; return t.kind === "track" && this.creek.P.some(q => { const p = this.at(q[0], q[1]); return Math.hypot(p[0] - a[0], p[1] - a[1]) < 1; }); }
  // How far a spot is from the middle of the road (only looked at near to it; 99 past that).
  _road(x, z) {
    if (!this._cells) { const w = this.w, C = this._cells = new Map(); for (let i = 0; i < w.px.length && w.ps[i] < START + 800; i++) if (w.ps[i] > END - 400) { const k = KEY(Math.floor(w.px[i] / 12), Math.floor(w.pz[i] / 12)), a = C.get(k); if (a) a.push(i); else C.set(k, [i]); } }
    const w = this.w; let best = 99; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = this._cells.get(KEY(Math.floor(x / 12) + a, Math.floor(z / 12) + b)); if (q) for (const i of q) { const e = Math.min(w.px.length - 1, i + 1), ux = w.px[e] - w.px[i], uz = w.pz[e] - w.pz[i], t = clamp(((x - w.px[i]) * ux + (z - w.pz[i]) * uz) / (ux * ux + uz * uz || 1), 0, 1), d = Math.hypot(x - w.px[i] - ux * t, z - w.pz[i] - uz * t); if (d < best) { best = d; this.rs = w.ps[i]; this.rl = (x - w.px[i]) * -uz + (z - w.pz[i]) * ux; } } } return best;
  }

  // ---------------------------------------------------------------- what the hunt asks of it
  // How thick the leaves are at a spot, 0 to 1.
  cover(x, z) { const t = this.w.nearTile(x, z); if (!t) return 0.95; const n = this.w.NN; return t.s[(Math.round(z - t.tz * this.w.NS) * n + Math.round(x - t.tx * this.w.NS)) * 3 + 2] / 255; }
  // How much can be seen of something at b from a through the leaves and over the ground: 1 in the open, 0 not at all.
  sight(ax, ay, az, bx, by, bz) { const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(d / 3.5)), h = d / n; let q = 0; for (let i = 1; i < n; i++) { const u = i / n, x = ax + dx * u, z = az + dz * u, c = this.cover(x, z); if (c > 0.3) { q += c * h * 0.062; if (q > 4) return 0; } if (i & 1 && this.w.coarse(x, z) > ay + (by - ay) * u + 1.2) return 0; } return Math.exp(-q); }
  // The nook a spot is in, if any; and the nearest one ahead of someone at s on the road, who goes down it.
  nookAt(x, z) { for (const n of this.nooks) if (Math.hypot(n.x - x, n.z - z) < n.r) return n; return null; }
  inCreek(x, z) { const w = this.w; return w.surface(x, z) === BED && w.waterDepth(x, z, w.height(x, z)) > 0.05; }
}
