// What stands where a city ends, and the city that goes on behind it (owner, 2027-01-02, yes to all four: police roadblocks, each city's own
// edges, the city in the distance, and a wind that turns flyers back). The line itself, that nobody gets past, is js/edge.js.
//
//   grow()      before the town is built: rows of houses close the gaps between the streets, and the streets run on with houses along them
//   CityEdge    the roadblocks (police, roadworks, a shut tunnel, a raised bridge), the far streets and blocks, and the helicopter that warns a flyer
//
// All of it is worked out from city.json and the lie of the land, always the same, so friends and the police meet the same walls. None of it is surveyed.
import * as THREE from "../vendor/three.module.min.js";
import { groundOf } from "./net.js";
import { Edge, RIM } from "./edge.js";
import { CITIES } from "./heist-cities.js";
import { Buf } from "./city-buf.js";
import { PoliceKit, CopCar, PoliceChopper, spikeStrip } from "./police-model.js";

const CELL = 2, NEAR = 60, STEEP = 0.17;      // m: the grid that says what is taken; how far past the edge houses are drawn like the town's own (then plain blocks)
const hash = (a, b) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };
// How each city builds at its edges: [kind of front (js/city.js), least and most height, how often], and a tower now and then
const STYLE = {
  k20: { kinds: [[2, 5, 11, 0.45], [1, 6, 15, 0.4], [6, 6, 10, 0.15]], tower: [0.05, 20, 42], deep: 15, trees: true },
  k21: { kinds: [[2, 11, 18, 0.75], [1, 12, 24, 0.25]], tower: [0.06, 30, 60], deep: 13, trees: true },
  k22: { kinds: [[1, 20, 62, 0.55], [2, 14, 24, 0.45]], tower: [0.14, 70, 130], deep: 18 },
  k23: { kinds: [[1, 5, 13, 0.5], [2, 5, 9, 0.2], [6, 5, 9, 0.3]], tower: [0.05, 18, 40], deep: 15 },
  k24: { kinds: [[1, 20, 24, 1]], tower: [0, 0, 0], deep: 13 },
  k25: { kinds: [[1, 12, 22, 0.55], [2, 11, 18, 0.45]], tower: [0.03, 28, 50], deep: 13 }
};
const BLOCKS = [[0.46, 0.43, 0.38], [0.36, 0.30, 0.25], [0.52, 0.50, 0.45], [0.33, 0.17, 0.12], [0.40, 0.36, 0.30], [0.42, 0.42, 0.41]];

const within = (p, x, z) => { let hit = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1] / 10, zj = p[j + 1] / 10; if ((zi > z) !== (zj > z) && x < (p[j] - p[i]) / 10 * (z - zi) / (zj - zi) + p[i] / 10) hit = !hit; } return hit; };
const bounds = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i] / 10); c = Math.max(c, p[i] / 10); b = Math.min(b, p[i + 1] / 10); d = Math.max(d, p[i + 1] / 10); } return [a, b, c, d]; };

// Which ground round the town is taken
class Taken {
  constructor(boxes, far) { this.x0 = Math.min(...boxes.map(b => b[0])) - far; this.z0 = Math.min(...boxes.map(b => b[1])) - far; this.w = Math.ceil((Math.max(...boxes.map(b => b[2])) + far - this.x0) / CELL); this.h = Math.ceil((Math.max(...boxes.map(b => b[3])) + far - this.z0) / CELL); this.g = new Uint8Array(this.w * this.h); }
  is(x, z) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h || this.g[j * this.w + i] > 0; }
  set(x, z) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.g[j * this.w + i] = 1; }
  // a strip `half` wide either side of a line
  line(ax, az, bx, bz, half) { const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 1.5)), tx = (bx - ax) / (l || 1), tz = (bz - az) / (l || 1); for (let i = 0; i <= n; i++) for (let o = -half; o <= half + 0.01; o += Math.min(1.5, half)) this.set(ax + tx * l * i / n - tz * o, az + tz * l * i / n + tx * o); }
  poly(p) { const [a, b, c, d] = bounds(p); if (c < this.x0 || d < this.z0 || a > this.x0 + this.w * CELL || b > this.z0 + this.h * CELL) return; for (let x = Math.max(a, this.x0); x <= Math.min(c, this.x0 + this.w * CELL) + 1; x += CELL) for (let z = Math.max(b, this.z0); z <= Math.min(d, this.z0 + this.h * CELL) + 1; z += CELL) if (within(p, x, z)) this.set(x, z); }
  // a house: its middle, which way it looks (fx, fz), half its front and half its depth
  free(x, z, fx, fz, hw, hd) { const nx = Math.max(1, Math.ceil(hw / 1.2)), nz = Math.max(1, Math.ceil(hd / 1.2)); for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) { const a = hw * i / nx, b = hd * j / nz; if (this.is(x - fz * a + fx * b, z + fx * a + fz * b)) return false; } return true; }
  house(x, z, fx, fz, hw, hd) { for (let a = -hw + 0.4; a < hw; a += 1.2) for (let b = -hd + 0.4; b < hd; b += 1.2) this.set(x - fz * a + fx * b, z + fx * a + fz * b); }
}

// Adds to the city's data what closes its edges and runs on past them. Gives back what CityEdge draws.
export function grow(data, world, low) {
  const id = groundOf(world.meta.id), edge = new Edge(data, id), ST = STYLE[id] || STYLE.k20, FAR = low ? 300 : 440, Y = (x, z) => world.coarse(x, z), T = new Taken(edge.boxes, FAR + 30), o = {}, ways = [], far = [], strips = [];
  // the water that runs on: where a river, a harbor or the sea reaches the edge and the land behind is as low as it is
  const W = data.water, pools = [], wet = (x, z) => !!W && W.polys.some(w => (w._b || (w._b = bounds(w.o)))[0] < x && w._b[2] > x && w._b[1] < z && w._b[3] > z && within(w.o, x, z));
  if (W) for (const l of edge.lines) { const len = Math.hypot(l.bx - l.ax, l.bz - l.az), tx = (l.bx - l.ax) / len, tz = (l.bz - l.az) / len; let run = null; const end = t => { if (run !== null && t - run > 30) { const pool = { l, tx, tz, a: run, b: t, open: false }; let sum = 0, n = 0; for (let s = run + 4; s < t; s += 12) { sum += Y(l.ax + tx * s + l.nx * 45, l.az + tz * s + l.nz * 45); n++; } pool.open = sum / n < W.y + 2.6; if (!wet(l.ax + tx * (run + t) / 2 + l.nx * 60, l.az + tz * (run + t) / 2 + l.nz * 60)) pools.push(pool); } run = null; };
    for (let t = 1; t < len; t += 2) { if (wet(l.ax + tx * t - l.nx * 4, l.az + tz * t - l.nz * 4)) { if (run === null) run = t; } else end(t); } end(len); }
  for (const w of W ? W.polys : []) { delete w._b; T.poly(w.o); }
  const sea = pools.filter(p => p.open); for (const p of sea) for (let t = p.a - 9; t <= p.b + 9; t += 1.5) T.line(p.l.ax + p.tx * t, p.l.az + p.tz * t, p.l.ax + p.tx * t + p.l.nx * (FAR + 20), p.l.az + p.tz * t + p.l.nz * (FAR + 20), 1);
  const floods = (w, d) => { const x = w.x + w.tx * d, z = w.z + w.tz * d; return sea.some(p => { const t = (x - p.l.ax) * p.tx + (z - p.l.az) * p.tz, f = (x - p.l.ax) * p.l.nx + (z - p.l.az) * p.l.nz; return f > 0 && t > p.a && t < p.b; }); };
  // the streets that leave town: two side by side are one
  for (const w of edge.ways(data.streets)) { const q = ways.find(q => q.nx === w.nx && q.nz === w.nz && q.tx * w.tx + q.tz * w.tz > 0.9 && Math.hypot(q.x - w.x, q.z - w.z) < (q.w + w.w) / 2 + 2); if (!q) { ways.push({ ...w }); continue; } const ux = -w.nz, uz = w.nx, a = q.x * ux + q.z * uz, b = w.x * ux + w.z * uz, lo = Math.min(a - q.w / 2, b - w.w / 2), hi = Math.max(a + q.w / 2, b + w.w / 2), m = (lo + hi) / 2 - a; q.x += ux * m; q.z += uz * m; q.w = hi - lo; }
  // what shuts each: mostly the police, roadworks on the small ones, a tunnel now and then, and a raised bridge where there is water ahead
  let since = 2; for (const [i, w] of ways.entries()) { const alone = ways.every(q => q === w || Math.hypot(q.x - w.x, q.z - w.z) > (q.w + w.w) / 2 + 12), straight = w.tx * w.nx + w.tz * w.nz > 0.93; w.i = i; since++;
    w.kind = [14, 30, 60].some(d => floods(w, d)) ? "bridge" : w.w >= 9 && w.w < 26 && alone && straight && since >= 5 && ![20, 40].some(d => wet(w.x + w.tx * d, w.z + w.tz * d)) ? (since = 0, "tunnel") : w.w >= 8 && i % 4 !== 1 ? "police" : "works";
    const P = world; let near = 1e9; for (let k = 0; k < P.px.length; k += 2) near = Math.min(near, Math.hypot(P.px[k] - w.x, P.pz[k] - w.z)); w.clear = near > 16; }
  // the streets past the edge: the map's own as far as they go, then straight on
  const ends = new Map(), key = (x, z) => Math.round(x) + "," + Math.round(z), shut = new Set(); for (const s of data.streets) { if (s.x) continue; const p = s.p, n = p.length; for (const [x, z, a, b] of [[p[0], p[1], p[2], p[3]], [p[n - 2], p[n - 1], p[n - 4], p[n - 3]]]) { const k = key(x, z), e = ends.get(k); if (e) e.n++; else ends.set(k, { n: 1, x: x / 10, z: z / 10, dx: x - a, dz: z - b, w: s.w }); }
    let out = false; for (let i = 0; i < n; i += 2) if (edge.depth(p[i] / 10, p[i + 1] / 10) < RIM) out = true; if (!out) continue;
    const t = ways.find(w => w.kind === "tunnel" && (() => { for (let i = 0; i + 3 < n; i += 2) { const ax = p[i] / 10, az = p[i + 1] / 10, dx = p[i + 2] / 10 - ax, dz = p[i + 3] / 10 - az, u = Math.max(0, Math.min(1, ((w.x - ax) * dx + (w.z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * u - w.x, az + dz * u - w.z) < 2) return true; } return false; })()); if (t) { shut.add(s); ends.get(key(p[0], p[1])).n = 9; ends.get(key(p[n - 2], p[n - 1])).n = 9; continue; }
    const q = []; for (let i = 0; i < n; i += 2) q.push(p[i] / 10, p[i + 1] / 10); strips.push({ p: q, w: s.w }); }
  for (const e of ends.values()) { const l = Math.hypot(e.dx, e.dz) || 1, tx = e.dx / l, tz = e.dz / l; edge.at(e.x, e.z, o); if (e.n > 1 || o.d > 3 || o.d < -FAR * 0.8 || tx * o.nx + tz * o.nz < 0.35) continue; let run = (FAR + o.d) / (tx * o.nx + tz * o.nz); for (let d = 10; d < run; d += 10) if (d > 20 && Math.abs(Y(e.x + tx * d, e.z + tz * d) - Y(e.x + tx * (d - 20), e.z + tz * (d - 20))) > STEEP * 20) { run = d - 20; break; } else if (d > 20 && edge.depth(e.x + tx * d, e.z + tz * d) > -12) { run = d - 10; break; } else if (T.is(e.x + tx * d, e.z + tz * d) && (wet(e.x + tx * d, e.z + tz * d) || floods({ x: e.x, z: e.z, tx, tz }, d))) { run = d - 10; break; } if (run < 12) continue;
    strips.push({ p: [e.x, e.z, e.x + tx * run, e.z + tz * run], w: e.w, end: [tx, tz] }); }
  for (const s of data.streets) for (let i = 0; i + 3 < s.p.length; i += 2) if (!shut.has(s) && Math.min(edge.depth(s.p[i] / 10, s.p[i + 1] / 10), edge.depth(s.p[i + 2] / 10, s.p[i + 3] / 10)) < 25) T.line(s.p[i] / 10, s.p[i + 1] / 10, s.p[i + 2] / 10, s.p[i + 3] / 10, s.w / 2 + 3);
  for (const s of strips) if (s.end) T.line(...s.p, s.w / 2 + 3);
  // which of it is road: pavements stop there
  const roads = new Taken(edge.boxes, FAR + 30); for (const s of strips) for (let i = 0; i + 3 < s.p.length; i += 2) roads.line(s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3], s.w / 2 - 0.5);
  // ... and what is built there already
  const rimmed = []; for (const b of data.buildings) { const q = bounds(b.p); if (edge.depth(q[0], q[1]) > 40 && edge.depth(q[2], q[3]) > 40 && edge.depth(q[0], q[3]) > 40) continue; rimmed.push([q, b.p]); if (!(b.m > 2.5)) T.poly(b.p); }
  const S = data.skyline || []; for (let i = 0; i < S.length; i += 7) T.house(S[i], S[i + 1], Math.cos(S[i + 4] + Math.PI / 2), Math.sin(S[i + 4] + Math.PI / 2), S[i + 2] + 1, S[i + 3] + 1);

  const put = (x, z, fx, fz, hw, hd, tall = 0, plain = false) => {
    const d = edge.at(x, z, o).d, r = hash(x, z), r2 = hash(z + 3.1, x), y = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => Y(x - fz * hw * a + fx * hd * b, z + fx * hw * a + fz * hd * b)); if (Math.max(...y) - Math.min(...y) > 11 || d > 0) return false;
    let k = ST.kinds[0], sum = 0; for (const q of ST.kinds) { sum += q[3]; if (r < sum) { k = q; break; } } let h = k[1] + (k[2] - k[1]) * r2; if (d < -25 && hash(x + 7, z) < ST.tower[0]) h = ST.tower[1] + (ST.tower[2] - ST.tower[1]) * r2; h = Math.max(h, tall); T.house(x, z, fx, fz, hw, hd); const c = Math.floor(hash(x, z + 9) * 997), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x - fz * hw * a + fx * hd * b, z + fx * hw * a + fz * hd * b]);
    if (d > -NEAR && !plain) { const b = { p: P.flatMap(q => [Math.round(q[0] * 10), Math.round(q[1] * 10)]), h: Math.round(h * 10) / 10, s: k[0], c, e: 1 }; if (id === "k24") { b.r = "mansard"; b.rh = 3.7; b.w = [-2, -2, -2, -2]; } data.buildings.push(b); rimmed.push([bounds(b.p), b.p]); } else far.push({ x, z, P, h, c, y: Math.min(...y), s: k[0] }); return true;
  };
  // over each tunnel, the building it goes in under
  for (const w of ways) if (w.kind === "tunnel") { const hw = w.w / 2 + 5, x = w.x + w.nx * 12.5, z = w.z + w.nz * 12.5; if (!T.free(x, z, -w.nx, -w.nz, w.w / 2 + 2, 6.5) || !put(x, z, -w.nx, -w.nz, hw, 7, 13)) w.kind = "police"; else T.house(w.x + w.nx * 2.5, w.z + w.nz * 2.5, -w.nx, -w.nz, hw, 3.6); }
  for (const s of data.streets) if (shut.has(s) && !ways.some(w => w.kind === "tunnel" && Math.hypot(w.x - s.p[0] / 10, w.z - s.p[1] / 10) + Math.hypot(w.x - s.p[s.p.length - 2] / 10, w.z - s.p[s.p.length - 1] / 10) < 1e4)) shut.delete(s);
  // the row that closes the gaps, its fronts on the line
  for (const l of edge.lines) { const len = Math.hypot(l.bx - l.ax, l.bz - l.az), tx = (l.bx - l.ax) / len, tz = (l.bz - l.az) / len;
    for (let t = 0; t < len;) { let w = 0; for (const q of [15 + Math.floor(hash(t, l.ax + l.az) * 13), 14, 10, 7]) { if (t + q > len) continue; for (const dp of [ST.deep, 9, 5]) { const m = t + q / 2, x = l.ax + tx * m + l.nx * (dp / 2 - 1.9), z = l.az + tz * m + l.nz * (dp / 2 - 1.9); if (T.free(x, z, -l.nx, -l.nz, q / 2 - 0.3, dp / 2 - 0.3) && put(x, z, -l.nx, -l.nz, q / 2, dp / 2)) { w = q; break; } } if (w) break; } t += w || 1.5; } }
  // along the streets that run on, and across the end of each, so no view down a street ends in bare ground
  for (const s of strips) if (s.end) { const [tx, tz] = s.end, x = s.p[2], z = s.p[3]; for (const k of [0, -1, 1]) { const q = [x + tx * 11 - tz * k * (s.w / 2 + 11), z + tz * 11 + tx * k * (s.w / 2 + 11)]; if (T.free(q[0], q[1], -tx, -tz, k ? 7 : s.w / 2 + 1, 6)) put(q[0], q[1], -tx, -tz, k ? 9 : s.w / 2 + 3, 7, k ? 0 : ST.kinds[0][2] * 1.3); } }
  for (const s of strips) for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], l = Math.hypot(s.p[i + 2] - ax, s.p[i + 3] - az), tx = (s.p[i + 2] - ax) / l, tz = (s.p[i + 3] - az) / l; if (l < 8) continue;
    for (const sd of [-1, 1]) for (let t = 0; t < l;) { let w = 0; for (const [q, dp] of [[12 + Math.floor(hash(t + sd, ax - az) * 14), ST.deep], [9, ST.deep], [7, 8]]) { const off = s.w / 2 + 3.6 + dp / 2, x = ax + tx * (t + q / 2) - tz * sd * off, z = az + tz * (t + q / 2) + tx * sd * off; if (t + q < l + 8 && edge.depth(x, z) < 0 && T.free(x, z, tz * sd, -tx * sd, q / 2 - 0.3, dp / 2 - 0.3) && put(x, z, tz * sd, -tx * sd, q / 2, dp / 2)) { w = q; break; } } t += w ? w + (hash(t, ax) < 0.1 ? 4 : 0.2) : 3; } }
  // and the blocks between them: large ones first, then whatever still fits. Nobody gets near these, so they are all plain
  for (const [gx, gz, hx, hz, all] of low ? [[30, 26, 12.5, 10.5, 0.95], [18, 16, 7, 6, 0.8]] : [[30, 26, 12.5, 10.5, 0.94], [19, 17, 7.5, 6.5, 0.9], [13, 12, 5, 4.5, 0.5]]) for (let x = T.x0 + 16; x < T.x0 + T.w * CELL - 12; x += gx) for (let z = T.z0 + 16; z < T.z0 + T.h * CELL - 12; z += gz) { const q = x + (hash(x, z) - 0.5) * 4, e = z + (hash(z, x) - 0.5) * 4; if (T.is(q, e) || hash(q, e) > all) continue; const d = edge.depth(q, e); if (d > -8 || d < -FAR) continue; const hw = hx * (0.85 + 0.3 * hash(e, q)), hd = hz * (0.85 + 0.3 * hash(q, e + 5)); if (T.free(q, e, 0, 1, hw + 1, hd + 1)) put(q, e, 0, 1, hw, hd, 0, id !== "k24"); }

  // a low barrier wherever there is still an opening (three of the cities were baked with theirs)
  data.walls = data.walls || []; if (!data.walls.some(w => w.k === "barrier")) for (const l of edge.lines) {
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az), tx = (l.bx - l.ax) / len, tz = (l.bz - l.az) / len, here = rimmed.filter(([b]) => l.nx ? b[0] - 3 < l.ax && b[2] + 3 > l.ax : b[1] - 3 < l.az && b[3] + 3 > l.az); let run = null;
    const end = t => { if (run !== null && t - run > 0.9) data.walls.push({ p: [run, t].flatMap(s => [Math.round((l.ax + tx * s - l.nx * RIM) * 10), Math.round((l.az + tz * s - l.nz * RIM) * 10)]), h: 0.9, k: "barrier" }); run = null; };
    for (let t = RIM; t <= len - RIM; t += 0.5) { const x = l.ax + tx * t - l.nx * RIM, z = l.az + tz * t - l.nz * RIM, ux = x + l.nx * 1.2, uz = z + l.nz * 1.2; if (here.some(([b, p]) => b[0] < Math.max(x, ux) + 0.1 && b[2] > Math.min(x, ux) - 0.1 && b[1] < Math.max(z, uz) + 0.1 && b[3] > Math.min(z, uz) - 0.1 && (within(p, x, z) || within(p, ux, uz))) || wet(x, z) || world.meta.sea !== undefined && Y(x, z) < world.meta.sea - 0.3) end(t); else if (run === null) run = t; } end(len - RIM);
  }
  // trees along the nearer streets, where the town itself is green
  if (ST.trees) for (const s of strips) for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], l = Math.hypot(s.p[i + 2] - ax, s.p[i + 3] - az), tx = (s.p[i + 2] - ax) / l, tz = (s.p[i + 3] - az) / l; for (let t = 9; t < l; t += 19) for (const sd of [-1, 1]) { const x = ax + tx * t - tz * sd * (s.w / 2 + 1.6), z = az + tz * t + tx * sd * (s.w / 2 + 1.6), d = edge.depth(x, z); if (d < -5 && d > -150 && hash(x, z) < 0.6) data.trees.push(Math.round(x * 10), Math.round(z * 10)); } }
  // ... and in the yards and open corners just behind the barriers
  { const m = low ? 50 : 100, most = low ? 300 : 800; let n = 0; for (let f = 7; f < m && n < most; f += 9) for (const l of edge.lines) { const len = Math.hypot(l.bx - l.ax, l.bz - l.az), tx = (l.bx - l.ax) / len, tz = (l.bz - l.az) / len; for (let t = 4; t < len && n < most; t += 9) { const a = t + (hash(t, f + l.ax) - 0.5) * 5, b = f + (hash(f, t + l.az) - 0.5) * 5, x = l.ax + tx * a + l.nx * b, z = l.az + tz * a + l.nz * b; if (hash(x, z) < (ST.trees ? 0.55 : 0.4) && T.free(x, z, 0, 1, 2, 2) && edge.depth(x, z) < -5) { data.trees.push(Math.round(x * 10), Math.round(z * 10)); n++; } } } }
  for (const w of W ? W.polys : []) delete w._b;
  // cars stand along the first stretch of the streets that run on (js/city.js puts them there with the town's own)
  const lined = low ? [] : strips.filter(s => s.end && s.w >= 8.4).map(s => { const l = Math.hypot(s.p[2] - s.p[0], s.p[3] - s.p[1]), k = Math.min(1, 150 / l); return { p: [s.p[0], s.p[1], s.p[0] + (s.p[2] - s.p[0]) * k, s.p[1] + (s.p[3] - s.p[1]) * k].map(v => v * 10), w: s.w, a: 0, b: 0, out: true }; });
  return { edge, id, ways, far, strips, pools, shut, roads, FAR, wet, lined };
}

// ---------------------------------------------------------------- the things themselves: boxes put together, in metres, x to the right, y up, -z the way you drive at them
const boxes = list => { const g = new THREE.BufferGeometry(), P = [], N = [], C = []; for (const [x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0] of list) { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(); if (rx) b.rotateX(rx); if (rz) b.rotateZ(rz); if (ry) b.rotateY(ry); b.translate(x, y, z); P.push(...b.attributes.position.array); N.push(...b.attributes.normal.array); for (let i = 0; i < 36; i++) C.push(...c); b.dispose(); } g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g; };
const ORANGE = [0.85, 0.2, 0.01], WHITE = [0.78, 0.78, 0.75], DARK = [0.03, 0.03, 0.033], STEEL = [0.24, 0.25, 0.27], STONE = [0.42, 0.4, 0.37], YELLOW = [0.8, 0.42, 0.02], EARTH = [0.16, 0.1, 0.06], RED = [0.55, 0.02, 0.02], ROAD = [0.045, 0.045, 0.048];
// a striped board on two posts, 3 m wide
function barricade() { const L = []; for (const y of [0.55, 1.05, 1.55]) for (let i = 0; i < 6; i++) L.push([-1.25 + i * 0.5, y, 0, 0.5, 0.3, 0.05, (i + Math.round(y * 2)) % 2 ? ORANGE : WHITE]); for (const s of [-1.1, 1.1]) L.push([s, 0.9, 0.06, 0.09, 1.8, 0.09, STEEL], [s, 0.05, 0.06, 0.12, 0.1, 1.5, STEEL]); return boxes(L); }
// roadworks: a small digger, a heap, a skip and pipes
function works() { const L = [[-1.6, 0.42, 0, 0.5, 0.8, 2.9, DARK], [-3.4, 0.42, 0, 0.5, 0.8, 2.9, DARK], [-2.5, 1.25, 0.1, 2.1, 0.8, 2.3, YELLOW], [-2.9, 2.15, -0.1, 1.1, 1.3, 1.3, DARK], [-2.9, 2.85, -0.1, 1.2, 0.12, 1.4, YELLOW], [-1.9, 2.4, -1.5, 0.3, 0.35, 2.9, YELLOW, 0.5], [-1.9, 2.5, -3.2, 0.24, 2.1, 0.28, YELLOW, 0.35], [-1.9, 1.3, -3.4, 0.8, 0.7, 0.6, STEEL, 0.3]]; for (let i = 0; i < 7; i++) L.push([1.9 + Math.sin(i * 2.4) * 0.9, 0.35 + (i % 3) * 0.22, 0.6 + Math.cos(i * 2.4) * 0.9, 1.3, 1.1, 1.2, EARTH, i, i * 1.7, i * 0.6]); for (let i = 0; i < 3; i++) L.push([0.4, 0.3, -1.4 - i * 0.6, 3.4, 0.5, 0.5, STONE]); return boxes(L); }
function cone() { const g = new THREE.CylinderGeometry(0.04, 0.2, 0.72, 8, 3).toNonIndexed(), C = []; const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, c = y > -0.11 && y < 0.11 ? WHITE : ORANGE; for (let k = 0; k < 3; k++) C.push(...c); } g.translate(0, 0.38, 0); g.deleteAttribute("uv"); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g; }

// the two triangles of a flat piece, its top side up
const faceUp = q => (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
const POOL = low => low ? 2 : 4;      // roadblocks with police cars drawn at once
export class CityEdge {
  constructor(city, plan) {
    Object.assign(this, plan); this.city = city; this.t = 0; this.seek = 0; this.said = -99; this.things = []; const keep = t => (this.things.push(t), t), Y = city.Y, low = city.low; this.style = CITIES[this.id] || {};
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }); city.mats.push(this.mat); this._ground(); this._streets(); this._walks(); this._blocks(); this._beyond(); this._water(); this.roads = this.wet = null;
    const M = new THREE.Matrix4(), many = (geo, mat, list) => { if (!list.length) { geo.dispose(); return; } const cells = new Map(); for (const a of list) { const k = Math.floor(a[0] / 400) + "," + Math.floor(a[2] / 400); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(a); } city.geos.push(geo); for (const c of cells.values()) { const m = new THREE.InstancedMesh(geo, mat, c.length); c.forEach((a, i) => { M.makeRotationY(a[3]); M.setPosition(a[0], a[1], a[2]); m.setMatrixAt(i, M); }); m.computeBoundingSphere(); m.castShadow = !low; m.receiveShadow = true; city.group.add(m); } };
    const boards = [], digs = [], cones = [], lamps = [], signs = [[], [], []], solid = [];
    for (const w of this.ways) {
      const ux = -w.nz, uz = w.nx, yaw = Math.atan2(-w.nx, -w.nz) + Math.PI, at = (r, f) => { const x = w.x + ux * r + w.nx * f, z = w.z + uz * r + w.nz * f; return [x, Y(x, z), z, yaw]; }; w.yaw = yaw;      // r: to the right, f: out of town
      w.span = Math.min(w.w / Math.max(0.5, w.tx * w.nx + w.tz * w.nz), w.w + 8);
      if (w.kind === "tunnel") { this._tunnel(w, at, solid, lamps); signs[1].push((a => (a[1] += 6.75, a))(at(0, 1.25))); continue; }
      const n = Math.max(1, Math.round((w.span + 1) / 3.2)), g = (w.span + 1.5) / n; for (let i = 0; i < n; i++) { const a = at((i + 0.5 - n / 2) * g, 0.95); boards.push(a); for (const s of [-1, 1]) lamps.push([a[0] + ux * s, a[1] + 1.9, a[2] + uz * s]); }
      { const a = at(0, 1.25); a[1] += 2.45; signs[w.kind === "bridge" ? 2 : 0].push(a); solid.push([at(-0.9, 1.35), [[0, 1.4, 0, 0.09, 2.8, 0.09, STEEL]]], [at(0.9, 1.35), [[0, 1.4, 0, 0.09, 2.8, 0.09, STEEL]]]); }
      if (w.kind === "bridge") this._bridge(w, at, solid, lamps); else if (w.kind === "works") { digs.push(at(0, 6.5)); for (let r = -w.span / 2 + 0.7; r < w.span / 2; r += 1.5) cones.push(at(r, 3)); }
      if (w.kind === "police" && w.clear) { const two = w.w >= 9.5; w.cars = (two ? [-1, 1] : [0]).map(s => { const r = s * Math.min(2.75, w.w / 4 + 0.2), a = at(r, -4.4); return { p: [a[0], a[1], a[2]], yaw: Math.atan2(ux, -uz) + (s || 1) * 0.2, cgH: 0.6, ends: [-1.35, 1.35] }; });
        for (const c of w.cars) for (const e of c.ends) city._dot(c.p[0] + Math.sin(c.yaw) * e, c.p[2] - Math.cos(c.yaw) * e, 0.98, c.p[1] + 1.7);
        const h = Math.min(w.w / 2 - 0.4, 5), a = at(-h, -9), b = at(h, -9); w.strip = { ax: a[0], az: a[2], bx: b[0], bz: b[2] }; }
    }
    many(barricade(), this.mat, boards); many(works(), this.mat, digs); many(cone(), this.mat, cones);
    // flashing lamps, two sets that take turns; the signs
    const ball = new THREE.SphereGeometry(0.11, 7, 5); this.amber = [0, 1].map(() => { const m = new THREE.MeshBasicMaterial({ color: 0xff9a1a }); city.mats.push(m); return m; }); for (const k of [0, 1]) many(k ? ball.clone() : ball, this.amber[k], lamps.filter((_, i) => i % 2 === k).map(a => [a[0], a[1], a[2], 0]));
    [["ROAD CLOSED", 2.3, 0.75], ["TUNNEL CLOSED", 5.6, 0.95], ["BRIDGE UP", 2.3, 0.75]].forEach(([text, w, h], i) => { if (!signs[i].length) return; const tex = this._sign(text, i === 1, w / h), m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: i === 1 ? 0.7 : 0.12 }); m.userData.lit = true; city.mats.push(m); city.texs.push(tex); many(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), m, signs[i]); });
    if (solid.length) { const P = [], N = [], C = [], m = new THREE.Matrix4(), v = new THREE.Vector3(); for (const [a, L] of solid) { const g = boxes(L), p = g.attributes.position, n = g.attributes.normal; m.makeRotationY(a[3]); m.setPosition(a[0], a[1], a[2]); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).transformDirection(m); N.push(v.x, v.y, v.z); } for (const c of g.attributes.color.array) C.push(c); g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); city._add(g, this.mat, !low); }
    this.blocks = this.ways.filter(w => w.cars);
  }
  _sign(text, red, k) { const c = document.createElement("canvas"); c.width = 512; c.height = Math.round(512 / k); const x = c.getContext("2d"), h = c.height; x.fillStyle = red ? "#15090a" : "#f0ede4"; x.fillRect(0, 0, 512, h); x.strokeStyle = red ? "#7c1512" : "#15171a"; x.lineWidth = 10; x.strokeRect(10, 10, 492, h - 20); x.fillStyle = red ? "#ff4a36" : "#15171a"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "800 " + Math.round(h * 0.52) + "px Archivo, Arial, sans-serif"; x.fillText(text, 256, h / 2 + 4, 450); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  // a concrete mouth with its steel door down
  _tunnel(w, at, solid, lamps) {
    const W = w.span / 2, L = [[-W - 2, 3.6, 0, 3.4, 8.2, 2.4, STONE], [W + 2, 3.6, 0, 3.4, 8.2, 2.4, STONE], [0, 6.9, 0, W * 2 + 1, 1.8, 2.4, STONE], [0, 7.95, -0.15, W * 2 + 8, 0.35, 2.9, [0.5, 0.48, 0.44]]], n = Math.round(W * 2 / 0.5); for (let i = 0; i < 12; i++) L.push([0, 0.25 + i * 0.5, 0.35 + (i % 2) * 0.06, W * 2 + 0.6, 0.5, 0.1, i === 2 || i === 3 ? ORANGE : STEEL]); for (let i = 0; i < n; i += 4) L.push([-W + i * 0.5 + 0.5, 1.25, 0.24, 0.7, 1, 0.08, WHITE, 0, 0, 0.5]);
    solid.push([at(0, 2.5), L]); for (const s of [-1, 1]) for (const r of [W * 0.5, W]) { const a = at(s * r, 1.1); lamps.push([a[0], a[1] + 6.15, a[2]]); }
  }
  // the near leaf of a bridge, up, between its two small houses
  _bridge(w, at, solid, lamps) {
    const W = w.span / 2, a = 1.05, c = Math.cos(a), s = Math.sin(a), L = []; for (let i = 0; i < 8; i++) { const q = 1 + i * 2; L.push([0, q * s, -4 - q * c, W * 2, 0.5, 2.02, ROAD, a], [0, q * s + 0.28 * c, -4 - q * c + 0.28 * s, 0.18, 0.05, 1.1, YELLOW, a]); for (const e of [-1, 1]) L.push([e * (W + 0.2), q * s + 0.35, -4 - q * c + 0.2, 0.35, 1.2, 2.02, STEEL, a]); } for (let i = 0; i < 8; i++) L.push([-W + (i + 0.5) * W / 4, 16 * s, -4 - 16 * c, W / 4, 0.9, 0.3, i % 2 ? RED : WHITE, a]);
    for (const e of [-1, 1]) L.push([e * (W + 2.6), 2.4, -3, 3, 5.4, 3, STONE], [e * (W + 2.6), 3.6, -3, 3.1, 1, 3.1, DARK], [e * (W + 2.6), 5.4, -3, 3.7, 0.5, 3.7, [0.12, 0.14, 0.13]]); solid.push([at(0, 1), L]); for (const e of [-1, 1]) { const q = at(e * (W + 1), 4); lamps.push([q[0], q[1] + 5.3, q[2]]); }
  }
  // the streets that run on: gray with a line down the middle
  _streets() {
    const P = [], C = [], Y = this.city.Y, quad = (x, z, x2, z2, tx, tz, a, b, up, c) => { const q = [[x - tz * a, z + tx * a], [x2 - tz * a, z2 + tx * a], [x2 - tz * b, z2 + tx * b], [x - tz * b, z + tx * b]].map(([x, z]) => [x, Y(x, z) + up, z]); for (const i of faceUp(q)) { P.push(...q[i]); C.push(...c); } };
    for (const s of this.strips) for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], l = Math.hypot(s.p[i + 2] - ax, s.p[i + 3] - az), n = Math.max(1, Math.ceil(l / 9)), tx = (s.p[i + 2] - ax) / l, tz = (s.p[i + 3] - az) / l; if (l < 0.5) continue; for (let k = 0; k < n; k++) { const a = l * k / n, b = l * (k + 1) / n, x = ax + tx * a, z = az + tz * a, e = ax + tx * b, f = az + tz * b; if (this.edge.depth((x + e) / 2, (z + f) / 2) > 0.5) continue; quad(x, z, e, f, tx, tz, s.w / 2, -s.w / 2, 0.1, [0.062, 0.062, 0.064]); if (s.end && s.w >= 8) quad(x, z, ax + tx * (a + b) / 2, az + tz * (a + b) / 2, tx, tz, 0.08, -0.08, 0.14, this.city.data.rows || this.city.data.town === "london" ? [0.5, 0.5, 0.48] : [0.5, 0.33, 0.03]); } }
    if (!P.length) return; const g = new THREE.BufferGeometry(), N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; for (const [k, v] of [["position", P], ["normal", N], ["color", C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); this.city.mats.push(m); this.city._add(g, m, false);
  }
  // the ground between it all: yards, lawns, car parks and paving, one picture 96 m across over and over
  _ground() {
    const city = this.city, Y = city.Y, low = city.low, old = !!(city.data.rows || city.data.town === "london" || city.data.skyline), brick = city.data.paved === "brick", S = low ? 512 : 1024, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"), m = S / 96; let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const box = (a, b, w, h, q) => { x.fillStyle = q; x.fillRect(a * m, b * m, w * m, h * m); }, g = v => "rgb(" + (v | 0) + "," + (v * 0.985 | 0) + "," + (v * 0.95 | 0) + ")"; box(0, 0, 96, 96, g(138));
    // sixteen plots of 24 m: l a lawn with a path, p a car park, c slabs, s setts or brick
    [...(old ? "cscpsclcccscpcls" : brick ? "lsplcslpslcsplsc" : "lpclplcpclplplpc")].forEach((k, i) => { const a = i % 4 * 24, b = (i >> 2) * 24;
      if (k === "l") { box(a, b, 24, 24, g(150)); box(a + 1.5, b + 1.5, 21, 21, "#4c6130"); for (let n = 0; n < 260; n++) box(a + 1.5 + R() * 20, b + 1.5 + R() * 20, 0.5 + R(), 0.5 + R(), R() < 0.5 ? "rgba(96,118,58,.35)" : "rgba(48,66,32,.35)"); box(a + 11, b, 2, 24, g(156)); box(a, b + 15, 24, 1.6, g(156)); }
      else if (k === "p") { box(a, b, 24, 24, g(150)); box(a + 0.6, b + 0.6, 22.8, 22.8, "#4b4b4c"); for (let n = 0; n < 9; n++) for (const h of [0.6, 18.2]) box(a + 1.2 + n * 2.7, b + h, 0.16, 5.2, "#b9b8b0"); for (let n = 0; n < 12; n++) box(a + 1 + R() * 20, b + 1 + R() * 20, 0.6 + R() * 2, 0.5 + R() * 1.5, "rgba(30,30,32,.3)"); }
      else if (k === "c") for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) box(a + u * 3 + 0.04, b + v * 3 + 0.04, 2.92, 2.92, g(140 + R() * 22));
      else for (let u = 0; u < 24; u++) for (let v = 0; v < 24; v++) { const q = 0.8 + R() * 0.35; box(a + u + 0.04, b + v + 0.04, 0.92, 0.92, brick ? "rgb(" + (128 * q | 0) + "," + (72 * q | 0) + "," + (56 * q | 0) + ")" : g(132 * q)); } });
    for (let n = 0; n < 900; n++) { const v = R() < 0.5 ? 20 : 220; x.fillStyle = "rgba(" + v + "," + v + "," + v + ",.05)"; x.fillRect(R() * S, R() * S, 2 + R() * 26 * m / 10, 2 + R() * 26 * m / 10); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; city.texs.push(tex);
    // squares of 16 m with their corners on the ground's own points, smaller along the edge
    const B = this.edge.boxes, F = this.FAR + 25, E = this.edge, cells = new Map(), water = this.city.data.water, sea = (x, z) => this.pools.some(p => { if (!p.open) return false; const t = (x - p.l.ax) * p.tx + (z - p.l.az) * p.tz, f = (x - p.l.ax) * p.l.nx + (z - p.l.az) * p.l.nz; return f > 0 && t > p.a - 2 && t < p.b + 2; });
    const lay = (x, z, n) => { const d = E.depth(x + n / 2, z + n / 2); if (d > n * 0.71 || d < -F) return; if (n > 1 && d > -n * 0.71) { const h = n / 2; for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]]) lay(x + a, z + b, h); return; } if (d > 0) return;
      const k = Math.floor(x / 512) + "," + Math.floor(z / 512); let K = cells.get(k); if (!K) cells.set(k, K = { p: [], u: [], i: [], at: new Map() }); const y = [[x, z], [x + n, z], [x + n, z + n], [x, z + n]].map(([a, b]) => Y(a, b)); if (Math.max(...y) - Math.min(...y) > Math.max(1.5, n * 0.3) || water && (this.wet(x + n / 2, z + n / 2) || sea(x + n / 2, z + n / 2))) return;
      const v = [[x, z], [x + n, z], [x + n, z + n], [x, z + n]].map(([a, b], i) => { const q = a + "," + b; let j = K.at.get(q); if (j === undefined) { K.at.set(q, j = K.p.length / 3); K.p.push(a, y[i] + 0.05, b); K.u.push(a / 96, b / 96); } return j; }); K.i.push(v[0], v[2], v[1], v[0], v[3], v[2]); };
    for (let x = Math.floor((Math.min(...B.map(b => b[0])) - F) / 16) * 16; x < Math.max(...B.map(b => b[2])) + F; x += 16) for (let z = Math.floor((Math.min(...B.map(b => b[1])) - F) / 16) * 16; z < Math.max(...B.map(b => b[3])) + F; z += 16) lay(x, z, 16);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 }); city.mats.push(mat); let n = 0;
    for (const K of cells.values()) { if (!K.i.length) continue; const g = new THREE.BufferGeometry(), N = new Int8Array(K.p.length / 3 * 4); for (let i = 1; i < N.length; i += 4) N[i] = 127; g.setAttribute("position", new THREE.Float32BufferAttribute(K.p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 4, true)); g.setAttribute("uv", new THREE.Float32BufferAttribute(K.u, 2)); g.setIndex(K.i); g.computeBoundingSphere(); const o = new THREE.Mesh(g, mat); o.receiveShadow = true; city.group.add(o); city.geos.push(g); n += K.i.length / 3; } this.laid = n;
  }
  // pavements along the streets that run on, of the town's own stone or brick, with a kerb
  _walks() {
    const P = [], U = [], KP = [], Y = this.city.Y, [pave, kerb, K] = this.city.pave, W = 3.5, H = 0.17; 
    for (const s of this.strips) for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], l = Math.hypot(s.p[i + 2] - ax, s.p[i + 3] - az), tx = (s.p[i + 2] - ax) / l, tz = (s.p[i + 3] - az) / l; if (l < 3) continue;
      for (const sd of [-1, 1]) { const at = (t, o) => [ax + tx * t - tz * sd * o, az + tz * t + tx * sd * o], ok = t => { const a = at(t, s.w / 2 + 0.6), b = at(t, s.w / 2 + W - 0.4); return this.edge.depth(a[0], a[1]) < 0 && !this.roads.is(a[0], a[1]) && !this.roads.is(b[0], b[1]); }; let from = null;
        const end = t => { if (from !== null && t - from > 1.5) { const n = Math.ceil((t - from) / 9); for (let k = 0; k < n; k++) { const a = from + (t - from) * k / n, b = from + (t - from) * (k + 1) / n, q = [at(a, s.w / 2), at(b, s.w / 2), at(b, s.w / 2 + W), at(a, s.w / 2 + W)].map(([x, z]) => [x, Y(x, z) + H, z]); for (const j of faceUp(q)) { P.push(...q[j]); U.push(q[j][0] / K, q[j][2] / K); }
          const e = [at(a, s.w / 2 - 0.16), at(b, s.w / 2 - 0.16)].map(([x, z], j) => [x, q[j][1] - 0.01, z]), lo = e.map(c => [c[0], c[1] - 0.2, c[2]]), face = sd > 0 ? [lo[0], e[0], e[1], lo[0], e[1], lo[1]] : [lo[0], e[1], e[0], lo[0], lo[1], e[1]]; for (const c of face) KP.push(...c); const top = [e[0], e[1], q[1], q[0]]; for (const j of faceUp(top)) KP.push(...top[j]); } } from = null; };
        for (let t = 0; t < l; t += 1.5) if (ok(t)) { if (from === null) from = t; } else end(t); end(l); } }
    const add = (p, u, mat) => { if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); if (u) g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); this.city._add(g, mat, false); }; add(P, U, pave); add(KP, null, kerb);
  }
  // and on to the horizon: plain blocks with a picture of windows, fewer and larger the further off
  _beyond() {
    const city = this.city, low = city.low, Y = city.Y, E = this.edge, ST = STYLE[this.id] || STYLE.k20, LA = this.FAR + 12, END = low ? 1000 : 1900, W = city.data.water, meta = city.world.meta, cells = new Map(), B = E.boxes, lo = [Math.min(...B.map(b => b[0])), Math.min(...B.map(b => b[1]))], hi = [Math.max(...B.map(b => b[2])), Math.max(...B.map(b => b[3]))];
    const sunk = (x, z, y) => W && y < W.y + 2.2 || meta.sea !== undefined && y < meta.sea + 1.5 || this.pools.some(p => { if (!p.open) return false; const t = (x - p.l.ax) * p.tx + (z - p.l.az) * p.tz, f = (x - p.l.ax) * p.l.nx + (z - p.l.az) * p.l.nz; return f > 0 && f < 1130 && t > p.a - 30 && t < p.b + 30; });
    for (const [g, from, to] of low ? [[64, LA, END]] : [[46, LA, 900], [78, 900, END]]) for (let x = lo[0] - to; x < hi[0] + to; x += g) for (let z = lo[1] - to; z < hi[1] + to; z += g) {
      const q = x + (hash(x, z) - 0.5) * g * 0.25, e = z + (hash(z, x) - 0.5) * g * 0.25, d = -E.depth(q, e); if (d < from || d >= to || hash(q, e + 3) < 0.06) continue; const r = hash(e, q), hw = g * (0.27 + 0.13 * hash(q, e)), hd = g * (0.27 + 0.13 * hash(e + 1, q)), y = [Y(q - hw, e - hd), Y(q + hw, e - hd), Y(q + hw, e + hd), Y(q - hw, e + hd)], a = Math.min(...y); if (Math.max(...y) - a > g * 0.2 || sunk(q, e, a)) continue;
      let k = ST.kinds[0], sum = 0; for (const c of ST.kinds) { sum += c[3]; if (r < sum) { k = c; break; } } let h = k[1] + (k[2] - k[1]) * hash(e, q + 2); if (hash(q + 7, e) < ST.tower[0] * 0.7) h = ST.tower[1] + (ST.tower[2] - ST.tower[1]) * r; const key = Math.floor(q / 900) + "," + Math.floor(e / 900); let C = cells.get(key); if (!C) cells.set(key, C = []); C.push([q, a - 4, e, hw * 2, h + 4, hd * 2, BLOCKS[Math.floor(r * 97) % 6]]); }
    // a box with no floor; its roof takes the plain corner of the picture
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), uv = geo.attributes.uv; for (let i = 8; i < 12; i++) uv.setXY(i, 0.01, 0.01); geo.setIndex([...geo.index.array].filter((_, i) => i < 18 || i >= 24)); city.geos.push(geo);
    const pic = lit => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.fillStyle = lit ? "#000" : "#fff"; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { if (lit && hash(i, j) > 0.35) continue; x.fillStyle = lit ? "#ffd9a0" : "#4a5058"; x.fillRect(6 + i * 13.5, 8 + j * 23, 7, 13); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; city.texs.push(t); return t; };
    const mat = new THREE.MeshStandardMaterial({ map: pic(false), roughness: 0.9 }); if (city.night > 0.5) { mat.emissiveMap = pic(true); mat.emissive.setRGB(0.7, 0.7, 0.7); } city.mats.push(mat); const M = new THREE.Matrix4(), col = new THREE.Color(); this.out = 0;
    for (const C of cells.values()) { const m = new THREE.InstancedMesh(geo, mat, C.length); C.forEach((b, i) => { M.makeScale(b[3], b[4], b[5]); M.setPosition(b[0], b[1], b[2]); m.setMatrixAt(i, M); m.setColorAt(i, col.setRGB(...b[6])); }); m.computeBoundingSphere(); city.group.add(m); this.out += C.length; }
  }
  // the far blocks: walls with the town's windows on them, a flat roof
  _blocks() {
    const B = new Map(), uv = [0, 0]; for (const b of this.far) { this.edge.at(b.x, b.z); const k = this.edge.o.nx + "," + this.edge.o.nz; const side = Math.abs(this.edge.o.nx) > Math.abs(this.edge.o.nz) ? Math.sign(this.edge.o.nx) : 2 * Math.sign(this.edge.o.nz), q = side * 100 + Math.floor((Math.abs(side) === 1 ? b.z : b.x) / 700); let K = B.get(q); if (!K) B.set(q, K = new Buf()); K.h = b.h; const y = b.y, P = b.P, col = BLOCKS[b.c % 6], rc = b.c % 3 ? [0.2, 0.2, 0.205] : [0.3, 0.29, 0.28];
      for (let i = 0; i < 4; i++) { const a = P[i], c = P[(i + 1) % 4], l = Math.hypot(c[0] - a[0], c[1] - a[1]); K.quad([a[0], y - 6, a[1]], [c[0], y - 6, c[1]], [c[0], y + b.h, c[1]], [a[0], y + b.h, a[1]], col, b.s, b.c, 1, [0, -6], [l, -6], [l, b.h], [0, b.h], (a[0] + c[0]) / 2 - b.x, 0, (a[1] + c[1]) / 2 - b.z); }
      K.quad([P[0][0], y + b.h, P[0][1]], [P[1][0], y + b.h, P[1][1]], [P[2][0], y + b.h, P[2][1]], [P[3][0], y + b.h, P[3][1]], rc, 7, b.c, 0, uv, uv, uv, uv, 0, 1, 0); }
    for (const K of B.values()) this.city._add(K.geometry(), this.city.wall, false);
  }
  // the harbor that goes on past the edge (the land the map has there is put under it: TerrainView.sink)
  _water() {
    const Y = this.city.Y, W = this.city.data.water, P = [], walls = new Buf(); for (const p of this.pools) { const { l, tx, tz, a, b } = p, at = (t, f) => [l.ax + tx * t + l.nx * f, l.az + tz * t + l.nz * f];
      if (!p.open) { const n = Math.ceil((b - a) / 12); for (let i = 0; i < n; i++) { const s = a + (b - a) * i / n, e = a + (b - a) * (i + 1) / n, q = at(s, -1.2), r = at(e, -1.2), h = Math.max(Y(...at(s, 10)), Y(...at(e, 10))) + 1; walls.h = h - W.y + 2; walls.quad([q[0], W.y - 2, q[1]], [r[0], W.y - 2, r[1]], [r[0], h, r[1]], [q[0], h, q[1]], [0.37, 0.345, 0.29], 5, 3, 0, [s, 0], [e, 0], [e, 1], [s, 1], -l.nx, 0, -l.nz); } continue; }      // a quay across the end of it, where the land behind is high
      const q = [[a - 1, 0], [b + 1, 0], [b + 6, 1100], [a - 6, 1100]].map(([t, f]) => { const c = at(t, f); return [c[0], W.y, c[1]]; }); for (const i of faceUp(q)) P.push(...q[i]); }
    if (walls.p.length) this.city._add(walls.geometry(), this.city.wall, false); if (!P.length) return; const g = new THREE.BufferGeometry(), N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); const m = new THREE.MeshStandardMaterial({ color: this.id === "k24" || this.id === "k25" ? 0x35463c : 0x1f4254, roughness: 0.16, metalness: 0.25 }); this.city.mats.push(m); this.city._add(g, m, false);
  }

  // Ran into the line: once in a while, a word about it
  struck(game, hit) { if (hit > 2 && this.t - this.said > 14 && game.hud && game.hud.say) { this.said = this.t; game.hud.say(game.heist ? "Every way out of the city is shut. Lose them in here." : "The road ends here. Every way out of the city is shut.", 3); } }
  // The spikes in front of a roadblock near a spot, for the chase (js/heist-core.js)
  strips_(x, z) { const o = this._s || (this._s = []); o.length = 0; for (const w of this.blocks) if (Math.hypot(w.x - x, w.z - z) < 22) o.push(w); return o; }
  _kit(game) { if (this.kit) return this.kit; const h = game.heist; if (h && h.kit) { this.kit = h.kit; return this.kit; } this.mine = true; return this.kit = new PoliceKit({ low: this.city.low, name: this.style.dept, style: this.style.style, night: this.city.night }); }
  step(game, dt) {
    const v = game.veh, x = v.p[0], z = v.p[2], scene = game.scene; this.t += dt; const lit = this.t * 1.1 % 1 < 0.5 ? 0 : 1; if (lit !== this.lit) { this.lit = lit; this.amber.forEach((m, i) => m.color.setHex(this.calm || i === lit ? 0xffa024 : 0x4a2404)); }
    if ((this.seek -= dt) <= 0) { this.seek = 0.4; const reach = this.city.low ? 150 : 230, near = this.blocks.map(w => [Math.hypot(w.x - x, w.z - z), w]).filter(a => a[0] < reach).sort((a, b) => a[0] - b[0]).slice(0, POOL(this.city.low)).map(a => a[1]); this.pool = this.pool || [];
      for (const s of this.pool) if (s.w && !near.includes(s.w)) { s.w = null; for (const c of s.cars) c.show(false); if (s.strip) { s.strip.dispose(); s.strip = null; } }
      for (const w of near) { let s = this.pool.find(s => s.w === w); if (s) continue; s = this.pool.find(s => !s.w); const kit = this._kit(game); if (!s) this.pool.push(s = { cars: ["patrol", "suv"].map(k => new CopCar(kit, k, scene, !this.city.low)) }); s.w = w; s.cars.forEach((c, i) => { const q = w.cars[i]; c.show(!!q); if (q) c.park(q, game.world); }); s.strip = spikeStrip(kit, scene, w.strip, game.world); } }
    if (this.pool && this.pool.length) { if (this.mine) this.kit.tick(dt); for (const s of this.pool) if (s.w) s.cars.forEach((c, i) => { if (s.w.cars[i]) { c.far(Math.hypot(c.body.position.x - x, c.body.position.z - z)); c.blink(); } }); }
    this._warn(game, dt);
  }
  // Somebody flying at the edge: the police helicopter comes up in front of them, and then the wind does the rest (Edge.hold)
  _warn(game, dt) {
    const v = game.veh, x = v.p[0], z = v.p[2], up = v.p[1] - v.cgH - game.world.coarse(x, z), E = this.edge.at(x, z), d = E.d, out = v.v[0] * E.nx + v.v[2] * E.nz, on = up > 5 && d < (this.fly ? 125 : 95) && (this.fly || out > 1);
    const sp = Math.hypot(v.v[0], v.v[2]), q = sp > 4 ? 1.6 / sp : 0; let ax = E.nx + v.v[0] * q, az = E.nz + v.v[2] * q; const al = Math.hypot(ax, az); if (al > 0.5) { ax /= al; az /= al; } else { ax = E.nx; az = E.nz; }      // (out of town, and where the flyer is looking)
    if (on && !this.fly) { const s = game.scene; this.fly = { m: new PoliceChopper(this._kit(game), s, this.city.low), p: [x + ax * (d + 60), v.p[1] + 25, z + az * (d + 60)], h: {} }; if (!this.toldAir || this.t - this.toldAir > 12) { this.toldAir = this.t; game.hud.call("Turn back", "The sky over the edge of the city is closed", 3.5); } }
    const F = this.fly; if (!F) return; F.gone = on ? 0 : (F.gone || 0) + dt; if (F.gone > 4) { F.m.dispose(); this.fly = null; return; }
    const gx = x + ax * (d + 20), gz = z + az * (d + 20), k = 1 - Math.exp(-dt * 1.8), h = F.h; F.p[0] += (gx - F.p[0]) * k; F.p[2] += (gz - F.p[2]) * k; F.p[1] += (Math.max(v.p[1] + 3, this.edge ? game.world.coarse(gx, gz) + 32 : 0) + (F.gone ? 60 : 0) - F.p[1]) * k; h.p = F.p; h.yaw = Math.atan2(x - F.p[0], -(z - F.p[2])); h.tilt = -0.05; h.lean = 0.05 * Math.sin(this.t); h.home = F.gone > 0; if (this.mine && !(this.pool && this.pool.length)) this.kit.tick(dt); F.m.sync(h, v.p, game.world, dt, this.city.night);
  }
  dispose() { for (const s of this.pool || []) { for (const c of s.cars) c.dispose(); if (s.strip) s.strip.dispose(); } if (this.fly) this.fly.m.dispose(); if (this.mine && this.kit) this.kit.dispose(); this.pool = this.fly = this.kit = null; }
}
