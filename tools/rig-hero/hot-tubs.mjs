// The hot tubs of Hell's Revenge:  node tools/rig-hero/hot-tubs.mjs        (once, on the baked trail: data/t34/meta.json)
// Then rate them:                  ONLY="Devil's Hot Tub=5;Car Wash=3;Mickey's Hot Tub=4" node tools/rig-hero/obstacles-grade.mjs t34
// and count the new length:        node tools/rig-hero/catalog.mjs
//
// The tubs are potholes in the sandstone, and the 1 m survey the trail is baked from has them: closed bowls in the rock,
// a few metres to the side of the line the route map draws. So nothing is dug where there is nothing. This takes the line
// through them, the way the side tracks on OpenStreetMap go (© OpenStreetMap contributors, ODbL; read 2026-12-28: Mickey's
// is mapped by name, way 935565491; the loop through the other bowl is way 947389791), and gives each one a shape "B"
// that puts back what a 1 m grid takes off a bowl: the wall's steepness and the flat floor. See docs/rig-hero.md, "Hot tubs".
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { World } from "../../client/games/rig-hero/js/world.js";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/data/t34/meta.json");

// Each detour leaves the old line at metre `from` and is back on it at `to`; between them it goes through these points.
const DETOURS = JSON.parse(process.env.DETOURS || "null") || [
  { from: 5762, to: 5900, via: [[-1919, -1896], [-1930, -1880], [-1936, -1862], [-1932, -1851], [-1925.5, -1842.5], [-1917, -1838], [-1907, -1836.4], [-1900, -1833.8], [-1893, -1831], [-1884, -1828], [-1873, -1826.5], [-1861, -1824], [-1850, -1823], [-1842, -1826], [-1836.5, -1830.4], [-1831.5, -1832.6], [-1826, -1832.8], [-1819, -1833], [-1812, -1830]] },
  { from: 6272, to: 6334, via: [[-1597, -1979], [-1588, -1983.5], [-1579, -1986.5], [-1570, -1986.6], [-1562, -1987.5], [-1557.5, -1993]] }
];
const text = fs.readFileSync(FILE, "utf8"), meta = JSON.parse(text), st = meta.pathStep;
if (meta.tubs) throw new Error("the tubs are in this trail already: run this on a fresh bake");
const P0 = meta.path.map(p => [p[0] / 10, p[1] / 10]), sums = P => { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return s; };
const S0 = sums(P0), idx = s => { let i = 0; while (S0[i] < s) i++; return i; };

// --- the new line: a smooth curve (centripetal Catmull-Rom) through the points, a point every `st` metres
const curve = pts => {
  const out = [], lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 1; i + 2 < pts.length; i++) {
    const [a, b, c, d] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]], k = (p, q) => Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1])), t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d);
    for (let q = 0; q < 40; q++) { const t = t1 + (t2 - t1) * q / 40, A1 = lerp(a, b, t / t1), A2 = lerp(b, c, (t - t1) / (t2 - t1)), A3 = lerp(c, d, (t - t2) / (t3 - t2)), B1 = lerp(A1, A2, t / t2), B2 = lerp(A2, A3, (t - t1) / (t3 - t1)); out.push(lerp(B1, B2, (t - t1) / (t2 - t1))); }
  }
  out.push(pts[pts.length - 2]);
  const s = sums(out), L = s[s.length - 1], n = Math.round(L / st), even = []; let j = 0;
  for (let q = 1; q < n; q++) { const w = q * L / n; while (s[j + 1] < w) j++; even.push(lerp(out[j], out[j + 1], (w - s[j]) / (s[j + 1] - s[j]))); }
  return even;
};
let P = [], last = 0; const cuts = [];
for (const d of DETOURS) {
  const a = idx(d.from), b = idx(d.to), line = curve([P0[a - 1], P0[a], ...d.via, P0[b], P0[b + 1]]);
  P.push(...P0.slice(last, a + 1), ...line); last = b; cuts.push([a, b, P.length]);
}
P.push(...P0.slice(last));
const path1 = P.map(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)]), S1 = sums(path1.map(p => [p[0] / 10, p[1] / 10]));
// where a metre mark of the old line is on the new one: the same spot where the line has not moved, in step where it has
const knots = [[0, 0]]; for (const [a, b, i] of cuts) knots.push([S0[a], S1[knots.length === 1 ? a : a + (cuts[0][2] - cuts[0][1])]], [S0[b], S1[i]]);
knots.push([S0[S0.length - 1], S1[S1.length - 1]]);
const move = s => { let k = 1; while (k < knots.length - 1 && knots[k][0] < s) k++; const [a, A] = knots[k - 1], [b, B] = knots[k]; return +(A + (s - a) * (B - A) / (b - a)).toFixed(4); };
for (const o of meta.obstacles) { o.s0 = move(o.s0); o.s1 = move(o.s1); }
for (const o of [...meta.zones, ...meta.stages]) { if (o.s0 != null) o.s0 = move(o.s0); if (o.s1 != null) o.s1 = move(o.s1); }
for (const o of meta.marks) o.s = move(o.s);
for (const o of meta.near.packs) o.s0 = move(o.s0);
if (meta.shelf || meta.ease) throw new Error("shelf and ease count path points: run this before shelves.mjs and ease.mjs");
meta.path = path1; meta.length = Math.floor(S1[S1.length - 1]); meta.tubs = 1;
console.log("the line is", Math.round(S1[S1.length - 1] - S0[S0.length - 1]), "m longer:", meta.length, "m; detours at", cuts.map(([a, b], i) => knots[1 + i * 2][1].toFixed(0) + " to " + knots[2 + i * 2][1].toFixed(0)).join(", "));

// --- the tubs. `at` is the lowest part of the bowl in the survey; `wall` how far up from the floor its outline is taken; `h` how
// much rock the foot of the wall gives up (obstacles-grade.mjs sizes the named ones); `water` how deep the rain in it stands.
const TUBS = JSON.parse(process.env.TUBS || "null") || [
  { name: "Devil's Hot Tub", at: [-1899, -1834], wall: 1.7, h: 0.9, before: 12, after: 13, note: "The deepest and widest of the tubs: a pothole you drive right down into, with a wall to climb out of." },
  { name: "Car Wash", at: [-1827, -1832], wall: 0.62, h: 0.35, water: 0.3, before: 9, after: 9, note: "The shallowest of the tubs, and the one that holds the rain. Steep to drop into, easy to leave." },
  { at: [-1851, -1830.5], wall: 1.7, h: 0.5, water: 0.55 },      // no name found for it, and the mapped track goes round it: it lies beside the trail
  { name: "Mickey's Hot Tub", at: [-1567.5, -1986.5], wall: 1.4, h: 0.8, water: 0.16, before: 10, after: 9, note: "A bowl in the slickrock about as long as the rig, steep on every side." }
];
const DIR = path.dirname(FILE), w = new World(JSON.parse(JSON.stringify({ ...meta, feats: [], rocks: [], obstacles: [] })), async f => fs.readFileSync(path.join(DIR, f)));
await w.init(); await w.loadAll();
// the part of a bowl under a level, found by filling it from the bottom: its middle, the half axes of the ellipse with the same spread, their turn
const pool = (at, level) => {
  const D = 0.25, seen = new Set(), st_ = [[0, 0]], c = []; seen.add("0,0");
  while (st_.length) { const [i, j] = st_.pop(), x = at[0] + i * D, z = at[1] + j * D; if (w.ground(x, z) >= level) continue; c.push([x, z]); if (c.length > 6000) throw new Error("no rim at that level round " + at); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + "," + (j + b); if (!seen.has(k)) { seen.add(k); st_.push([i + a, j + b]); } } }
  let x = 0, z = 0; for (const q of c) { x += q[0] / c.length; z += q[1] / c.length; }
  let xx = 0, zz = 0, xz = 0; for (const q of c) { xx += (q[0] - x) ** 2 / c.length; zz += (q[1] - z) ** 2 / c.length; xz += (q[0] - x) * (q[1] - z) / c.length; }
  const turn = 0.5 * Math.atan2(2 * xz, xx - zz), m = (xx + zz) / 2, d = Math.hypot((xx - zz) / 2, xz);
  return { x, z, a: 2 * Math.sqrt(m + d), b: 2 * Math.sqrt(m - d), turn };
};
const o = {}, r1 = v => +v.toFixed(1), clear = [];
for (const t of TUBS) {
  let low = 1e9, spot = t.at; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const x = t.at[0] + i / 4, z = t.at[1] + j / 4, y = w.ground(x, z); if (y < low) { low = y; spot = [x, z]; } }
  const q = pool(spot, low + t.wall); w.nearestOnPath(q.x, q.z, -1); const s = w.ns, off = w.nd; w.pathAt(s, o); const head = Math.atan2(o.hz, o.hx);
  meta.feats.push(["B", r1(q.x), r1(q.z), +head.toFixed(3), t.h, +q.b.toFixed(2), +q.a.toFixed(2), +(q.turn - head).toFixed(3), +low.toFixed(2), +(low + (t.water || 0) - (t.water ? 0.03 : 0)).toFixed(2)]);
  clear.push([q.x, q.z, q.a + 1.5]);
  if (t.water) { const p = pool(spot, low + t.water); meta.water.push({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), rx: +(p.a * 1.12 + 0.5).toFixed(2), rz: +(p.b * 1.12 + 0.5).toFixed(2), rot: +p.turn.toFixed(3), level: +(low + t.water - 0.03).toFixed(2), flow: null, rain: 1 }); }
  if (t.name) {
    let top = -1e9; for (let k = -t.before; k <= t.after; k++) { w.pathAt(s + k, o); if (k > 0) top = Math.max(top, w.ground(o.x, o.z)); }
    meta.obstacles.push({ name: t.name, kind: "tub", s0: +(s - t.before).toFixed(1), s1: +(s + t.after).toFixed(1), note: `${t.note} The way out climbs ${(top - low).toFixed(1)} m.`, real: true, rating: 3, was: 3, scaled: 1, needs: "" });
  }
  console.log((t.name || "(no name)").padEnd(18), `metre ${s.toFixed(0)}, ${off.toFixed(1)} m off the line, ${(q.a * 2).toFixed(1)} by ${(q.b * 2).toFixed(1)} m at ${t.wall} m up, floor ${low.toFixed(2)}`);
}
// nothing lies in the bowls, nor in the wheel tracks of the new stretches
const N = path1.map(p => [p[0] / 10, p[1] / 10]), onNew = (x, z) => N.some(([a, b], i) => cuts.some(([A, , B], k) => i >= (k ? A + cuts[0][2] - cuts[0][1] : A) && i <= B) && (a - x) ** 2 + (b - z) ** 2 < 2.6 * 2.6), n0 = meta.rocks.length;
meta.rocks = meta.rocks.filter(r => !clear.some(([x, z, R]) => Math.hypot(r[0] / 10 - x, r[1] / 10 - z) < R) && !onNew(r[0] / 10, r[1] / 10));
console.log(n0 - meta.rocks.length, "rocks moved out of the way");
meta.obstacles.sort((a, b) => a.s0 - b.s0);
fs.writeFileSync(process.env.OUT || FILE, JSON.stringify(meta) + (text.endsWith("\n") ? "\n" : ""));
