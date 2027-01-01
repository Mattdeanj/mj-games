#!/usr/bin/env node
// Builds Lost Basin (trail id p2), the animals' habitat: not a real place, so nothing is fetched. Every height comes from the
// functions in this file, written out in the form bake.py writes a surveyed trail (playground.mjs does the same).
//   node tools/rig-hero/habitat.mjs && node tools/rig-hero/catalog.mjs
// The layout: the crater of a dead volcano, 600 m across, walled all round. A waterfall in the north feeds a river that runs
// down the middle into a deep lagoon. West of the river: the Crags, a mesa with stone pillars to leap up. East: open plains.
// South-west: a mud wallow and smoking rocks. South-east: a field of bones. Woods between them, and a worn path round it all.
// What lives and stands there is client/games/rig-hero/js/habitat.js, which reads `meta.play`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sm, lin, vn, fbm, ridged, rng, png, png16 } from "./playground.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const OUT = path.join(repo, "client/games/rig-hero/data"), ID = "p2";
const NEAR = 128, MID = 2048, MIDRES = 8, HQ = 0.02, PACK = 18;
const DIRT = 0, ROCK = 1, SAND = 2, MUD = 3, GRASS = 5, GRAVEL = 6, BED = 7;

// ---------------------------------------------------------------- the layout (metres; x east, z south)
const L = 640, B = L + 2.6;                                   // the water's level, and the basin's floor
const POOL = { x: 0, z: -274, r: 33, d: 6 };                  // under the waterfall
const LAGOON = { x: 30, z: 112, rx: 112, rz: 72, d: 7.5 };
const ISLE = { x: 72, z: 120, rx: 30, rz: 15 };                // a sandbank in the lagoon
const WALLOW = { x: -178, z: 150, rx: 40, rz: 27 };
const MESA = { x: -148, z: -74, rx: 34, rz: 26, h: 15 };
const VENTS = { x: -92, z: 232, r: 26 };
const NESTHILL = { x: 122, z: -138, r: 32, h: 9 };            // the T-Rex's own hill
const RIVER = [[0, -258, 14], [10, -226, 11], [-14, -192, 11], [-34, -158, 9.5], [-22, -120, 10], [12, -88, 11], [26, -50, 10], [8, -14, 11], [-6, 22, 12], [10, 58, 16], [26, 92, 20]];      // x, z, half width
const FORDS = [[-22, -180, 15], [12, -28, 14]];               // x, z, reach: shallow enough to wade
// The pillars, each [x, z, height over the floor, radius of its top]: a raptor's leap from one to the next, up to the mesa
const PILLARS = [[-66, -146, 1.8, 5], [-77, -142, 3.7, 4.6], [-87, -136, 5.6, 4.4], [-94, -126, 7.6, 4.3], [-97, -114, 9.6, 4.3], [-101, -102.5, 11.6, 4.3], [-107, -91.5, 13.5, 4.6]];
const BONES = { x: 170, z: 172, r: 32 };
// The worn paths: one round the basin, one across it
const ringR = t => 214 + 14 * Math.sin(2 * t + 0.6) + 9 * Math.sin(3 * t + 2);
const TRACKS = [
  [[-206, -6], [-150, -18], [-96, -34], [-50, -36], [12, -28], [70, -22], [140, -14], [214, 2]],                 // across, by the middle ford
  [[-150, 128], [-112, 92], [-96, 40], [-96, -34]], [[150, 150], [150, 84], [140, -14]], [[-196, -74], [-216, -76], [-232, -78]]
];

const segD = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return [Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t), t]; };
// a smooth line through the points, a few metres at a time
function smooth(P, loop = false, step = 6) {
  const n = P.length, out = [], at = i => loop ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (loop ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t; out.push(b.map((_, e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3))); } }
  if (!loop) out.push(P[n - 1]); return out;
}
const river = smooth(RIVER), ring = []; for (let i = 0; i < 240; i++) { const t = i / 240 * 2 * Math.PI, r = ringR(t), x = Math.cos(t) * r, z = Math.sin(t) * r; ring.push([x, z]); }
const tracks = TRACKS.map(t => smooth(t));
const wallR = t => 292 + 20 * Math.sin(3 * t + 1) + 9 * Math.sin(7 * t + 2) + 5 * Math.sin(13 * t);
function riverAt(x, z) { let d = 1e9, hw = 10; if (x < -80 || x > 80 || z > 130) return [d, hw]; for (let i = 1; i < river.length; i++) { const [q, t] = segD(x, z, river[i - 1], river[i]), w = river[i - 1][2] + (river[i][2] - river[i - 1][2]) * t; if (q - w < d - hw) { d = q; hw = w; } } return [d, hw]; }
function trackD(x, z) {
  let d = 1e9; const r = Math.hypot(x, z), t = Math.atan2(z, x); if (Math.abs(r - ringR(t)) < 30) d = Math.abs(r - ringR(t)) * 0.97;
  for (const T of tracks) for (let i = 1; i < T.length; i++) { const a = T[i - 1]; if (Math.abs(a[0] - x) > 24 || Math.abs(a[1] - z) > 24) continue; d = Math.min(d, segD(x, z, a, T[i])[0]); }
  return d;
}
const clearings = [[-66, -36, 17], [66, -66, 15], [-44, -149, 13], [BONES.x, BONES.z, BONES.r], [66, -20, 16], [-82, -148, 16], [-46, -226, 12], [-82, 92, 12], [-96, 138, 12], [-62, 220, 14], [138, 176, 14], [-238, 96, 12], [168, 222, 12], [-20, 258, 12], [238, -32, 12], [-48, -258, 8]];
const ell = (E, x, z) => Math.hypot((x - E.x) / E.rx, (z - E.z) / E.rz);

// The ground at a point: height, surface class, how wooded, how worn.
function ground(x, z) {
  const r = Math.hypot(x, z), th = Math.atan2(z, x), d = r - wallR(th), wob = (fbm(x, z, 70, 11) - 0.5) * 3.2;
  let h = B + wob + 0.5, cls = GRASS, veg = 0, tread = 0;
  const plains = sm(40, 90, x) * sm(70, 30, z) * sm(-120, -70, z);                    // open country east of the river
  veg = sm(0.44, 0.58, fbm(x, z, 62, 77)) * 0.95 * (1 - 0.93 * plains);
  veg = Math.max(veg, sm(-34, -12, d) * 0.9 * sm(0.3, 0.5, fbm(x, z, 40, 78)));        // thick along the foot of the walls
  if (veg > 0.5) cls = DIRT;
  // --- the walls: cliffs in steps, a rim, and the mountain's outer slopes falling away to the forest
  if (d > -14) {
    const steps = 3, c = lin(0, 34, d + (fbm(x, z, 38, 5) - 0.5) * 30 * sm(-4, 10, d)) * steps, k = Math.floor(c), fall = sm(30, 12, Math.abs(x)) * (z < 0 ? 1 : 0), up = Math.min(steps, k + sm(0.25, 0.8, c - k)) / steps * (1 - fall) + sm(0, 8, d) * fall;
    h += 58 * up + sm(30, 150, d) * (26 + 50 * ridged(x, z, 260, 31)) - sm(150, 900, d) * 190 + sm(900, 5000, d) * 260 * (fbm(x, z, 2600, 41) - 0.35) + 3 * sm(-14, 4, d);
    if (Math.abs(x) < 56 && z < -285) h = Math.min(h, L + 42 - 0.03 * (z + 300) + 0.33 * Math.max(0, Math.abs(x) - 6) + 3 * (fbm(x, z, 9, 7) - 0.5) * sm(6, 12, Math.abs(x)));      // where the river comes over
    if (up > 0.02 && up < 0.995) { cls = ROCK; veg = 0; } else if (d > 30) { veg = Math.max(veg, 0.9); cls = DIRT; }
  }
  // --- the mesa, its long ramp on the west side, and the pillars that climb to it
  { const e = ell(MESA, x, z) + (fbm(x, z, 16, 15) - 0.5) * 0.16, ramp = sm(12, 7.5, Math.abs(z + 75)) * lin(-219, -174, x);
    const top = MESA.h * Math.max(sm(1.1, 1.0, e), x < MESA.x ? ramp : 0);
    if (top > 0.05) { h = B + Math.max(h - B, 0) * (1 - Math.min(1, top / 4)) + top; veg = 0; cls = ROCK; tread = 0.2; if (e < 0.9) cls = fbm(x, z, 12, 19) > 0.52 ? GRASS : ROCK; } }
  for (const [px, pz, ph, pr] of PILLARS) { const q = Math.hypot(x - px, z - pz) + (vn(x / 3, z / 3, 8) - 0.5) * 0.7; if (q < pr + 9) veg = 0; if (q < pr + 1.8) { h = Math.max(h, B + ph * sm(pr + 1.8, pr + 0.3, q) + (1 - sm(pr + 1.8, pr + 0.3, q)) * (h - B)); cls = ROCK; } else if (q < pr + 4 && cls !== ROCK) cls = GRAVEL; }
  // --- the T-Rex's hill
  { const q = Math.hypot(x - NESTHILL.x, z - NESTHILL.z) / NESTHILL.r; if (q < 1) { h += NESTHILL.h * sm(1, 0.3, q); if (q < 0.5) { veg = 0; cls = DIRT; tread = 0.4; } else veg *= 0.4; } }
  // --- the smoking rocks: bare, cracked ground
  { const q = Math.hypot(x - VENTS.x, z - VENTS.z) / VENTS.r + (vn(x / 6, z / 6, 91) - 0.5) * 0.4; if (q < 1.25) veg = 0; if (q < 1) { cls = q < 0.8 ? ROCK : GRAVEL; h += 0.9 * (1 - q) * vn(x / 3, z / 3, 92); } }
  // --- the wallow
  { const e = ell(WALLOW, x, z) + (vn(x / 7, z / 7, 31) - 0.5) * 0.2; if (e < 1.3) veg = 0;
    if (e < 1.05) { const k = 1 - sm(0.66, 1.05, e); h = h * (1 - k) + (L + 0.75 + 0.22 * Math.sin(x * 0.7 + Math.sin(z * 0.5)) * Math.sin(z * 0.8)) * k; cls = e < 0.96 ? MUD : DIRT; tread = 0.6; } }
  for (const s of clearings) { const q = Math.hypot(x - s[0], z - s[1]); if (q < s[2]) { veg = 0; if (cls === DIRT) cls = GRASS; } }
  // --- the paths
  { const q = trackD(x, z) + (vn(x / 5, z / 5, 61) - 0.5) * 1.6; if (q < 7.5 && cls !== ROCK) { veg = 0; if (q < 4 && cls !== MUD) { cls = DIRT; tread = 0.85 * sm(4.2, 2, q); } h -= 0.18 * sm(5, 2, q); } }
  // --- water: the pool, the river, the lagoon. Anything below L is under it.
  const wet = (k, bed) => { h = Math.min(h, h * (1 - k) + bed * k); };
  { const q = Math.hypot(x - POOL.x, z - POOL.z) / POOL.r; if (q < 1.35) { const n = sm(POOL.z + 4, POOL.z - 14, z); wet(1 - sm(0.45 + 0.5 * n, 1.25 - 0.17 * n, q), L - POOL.d * (1 - sm(0.1, 1.05, q)) - 0.3); veg *= sm(1.15, 1.35, q); } }
  { const [q, hw] = riverAt(x, z), e = q / hw; if (e < 2.1) { let deep = 2.9; for (const f of FORDS) deep -= 2.4 * sm(f[2], f[2] * 0.45, Math.hypot(x - f[0], z - f[1])); wet(1 - sm(0.95, 1.9, e), L - deep * (1 - sm(0.3, 1.05, e)) - 0.02); veg *= sm(1.3, 1.9, e); } }
  { const e = ell(LAGOON, x, z) + (fbm(x, z, 40, 55) - 0.5) * 0.16; if (e < 1.4) { wet(1 - sm(0.84, 1.28, e), L - LAGOON.d * (1 - sm(0.3, 0.98, e)) - 0.05); veg *= sm(1.15, 1.4, e);
      const i = ell(ISLE, x, z) + (vn(x / 8, z / 8, 56) - 0.5) * 0.2; if (i < 1.7) h = Math.max(h, L + 1.1 - 9 * sm(0.55, 1.7, i) * sm(0.55, 1.7, i) * 1.1); } }
  if (d < 6) { if (h < L - 0.05) { cls = h < L - 1.6 ? BED : fbm(x, z, 14, 57) > 0.45 ? SAND : BED; veg = 0; tread = 0; } else if (h < L + 0.9) { cls = cls === ROCK || cls === MUD ? cls : SAND; veg = 0; } }
  return { h, cls, veg, tread };
}

// ---------------------------------------------------------------- rocks, and the places to go
const rocks = [], R = rng(8123), put = (x, z, r, h) => rocks.push([x, z, r, h]);
for (let i = 0; i < 46; i++) { const a = R() * 6.283, q = 0.75 + R() * 0.5; put(POOL.x + Math.cos(a) * q * POOL.r, POOL.z + Math.sin(a) * q * POOL.r, 0.7 + R() * 1.3, 0.5 + R() * 1.1); }
for (let i = 0; i < 70; i++) { const q = river[R() * river.length | 0], a = R() * 6.283; put(q[0] + Math.cos(a) * (q[2] + 2), q[1] + Math.sin(a) * (q[2] + 2), 0.5 + R() * 0.9, 0.3 + R() * 0.8); }
for (let i = 0; i < 60; i++) { const a = R() * 6.283, q = 1.15 + R() * 0.3; put(MESA.x + Math.cos(a) * q * MESA.rx, MESA.z + Math.sin(a) * q * MESA.rz, 0.7 + R() * 1.5, 0.5 + R() * 1.4); }
for (let i = 0; i < 40; i++) { const a = R() * 6.283, q = Math.sqrt(R()) * VENTS.r; put(VENTS.x + Math.cos(a) * q, VENTS.z + Math.sin(a) * q, 0.5 + R() * 0.8, 0.3 + R() * 0.7); }
const clearOf = (x, z) => trackD(x, z) > 6.5 && (z > -285 || ground(x, z).h < L + 3);
const kept = rocks.filter(q => clearOf(q[0], q[1]));

const N0 = 0, E0 = Math.PI / 2, S0 = Math.PI, W0 = -Math.PI / 2;
const spots = [
  { id: "gate", name: "The clearing", x: 64, z: -20, hd: E0, note: "The middle of the basin: plains ahead, the river behind you." },
  { id: "plains", name: "The plains", x: 100, z: -52, hd: E0, note: "Runners graze here. Creep up on the herd, then catch them. They are quick, so use your sprint or your charge." },
  { id: "thunder", name: "Thunder Road", x: 74, z: -66, hd: E0, note: "For the T-Rex: smash every termite mound on the way round the plains, against the clock." },
  { id: "den", name: "Tyrant's hill", x: NESTHILL.x - 9, z: NESTHILL.z + 8, hd: S0, note: "A nest on the highest ground in the east." },
  { id: "leaps", name: "The Leaps", x: -51, z: -149, hd: W0, note: "For the raptor: seven stone pillars, a leap apart, up to the top of the mesa." },
  { id: "mesa", name: "The mesa", x: MESA.x - 4, z: MESA.z + 6, hd: E0, note: "The whole basin from above. There is a ramp down the west side." },
  { id: "falls", name: "The falls", x: -42, z: -226, hd: 0.9, note: "Deep water under the waterfall, where the river starts." },
  { id: "rapids", name: "River Run", x: 16, z: -228, hd: S0, note: "For the crocodile: swim the whole river, falls to lagoon, against the clock." },
  { id: "lagoon", name: "The lagoon", x: -74, z: 92, hd: E0, note: "25 feet deep in the middle, with a sandbank to lie on. Fish in the shallows." },
  { id: "sunken", name: "Sunken Road", x: -92, z: 138, hd: E0, note: "For the hippo: a road of rings along the bottom of the lagoon." },
  { id: "wallow", name: "The wallow", x: WALLOW.x + 48, z: WALLOW.z + 2, hd: W0, note: "Deep, cool mud. Nobody bothers a hippo in here." },
  { id: "vents", name: "Smoking rocks", x: VENTS.x + 30, z: VENTS.z - 12, hd: W0, note: "Steam from under the crater. The big one goes off every half minute." },
  { id: "bones", name: "The boneyard", x: 136, z: 174, hd: E0, note: "Something far bigger than a T-Rex lay down here." },
  { id: "tour", name: "Grand Tour", x: 212, z: 14, hd: S0, note: "For anybody: once round the whole basin on the worn path, against the clock." }
];
// Runs against the clock: a line of gates to go through in turn. [x, z, and how high over the ground, or under: true for the lagoon's floor]
const onRing = (a, n, from, to) => Array.from({ length: n }, (_, i) => { const t = from + (to - from) * i / (n - 1), r = ringR(t); return [Math.round(Math.cos(t) * r), Math.round(Math.sin(t) * r)]; });
const runs = [
  { id: "thunder", name: "Thunder Road", best: "T-Rex", smash: true, gates: [[92, -66], [112, -78], [134, -70], [152, -84], [172, -72], [186, -54], [176, -34], [156, -38], [136, -28], [118, -40], [98, -34], [84, -46]] },
  { id: "leaps", name: "The Leaps", best: "raptor", top: 1.6, r: 4.4, gates: [...PILLARS.map(p => [p[0], p[1]]), [-122, -80]] },
  { id: "rapids", name: "River Run", best: "crocodile", r: 8, gates: river.filter((_, i) => i % 5 === 3).map(q => [Math.round(q[0]), Math.round(q[1])]).filter(q => q[1] > -226).concat([[30, 112]]) },
  { id: "sunken", name: "Sunken Road", best: "hippo", under: true, r: 4.5, gates: [[-34, 138], [-16, 128], [0, 116], [14, 100], [34, 92], [54, 88], [40, 112], [22, 130], [6, 146]] },
  { id: "tour", name: "Grand Tour", best: "anybody", r: 9, gates: onRing(0, 20, 0.14, 2 * Math.PI) }
];
// What can be knocked down: termite mounds (Thunder Road's own, and more), and dead trees
const smash = runs[0].gates.map(g => [g[0], g[1], 0, 1.15]);
{ const S = rng(551); let n = 0; for (let i = 0; i < 4000 && n < 46; i++) { const x = (S() - 0.5) * 520, z = (S() - 0.5) * 520, g = ground(x, z); if (Math.hypot(x, z) > wallR(Math.atan2(z, x)) - 20 || g.h < L + 1.6 || g.cls === ROCK || g.cls === MUD || trackD(x, z) < 6 || g.veg > 0.25 || smash.some(q => Math.hypot(q[0] - x, q[1] - z) < 11) || spots.some(q => Math.hypot(q.x - x, q.z - z) < 12)) continue; smash.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, S() < 0.5 ? 1 : 0, +(0.75 + S() * 0.5).toFixed(2)]); n++; } }
// Nests, hidden all over: finding all eight is one of the challenges
const nests = [[NESTHILL.x, NESTHILL.z, 2.6, "Tyrant's hill"], [MESA.x - 14, MESA.z - 8, 1.3, "on the mesa"], [ISLE.x + 4, ISLE.z, 1.1, "on the sandbank"], [-48, -258, 1.2, "by the falls"], [-240, 96, 1.4, "under the west wall"], [170, 224, 1.4, "behind the boneyard"], [-20, 262, 1.3, "under the south wall"], [252, -32, 1.4, "under the east wall"]];

export { ground, L, B, river, ring, spots, PILLARS, MESA };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.env.OUT || path.join(OUT, ID); fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f));
  const n1 = NEAR + 1, tiles = []; for (let tz = -3; tz <= 2; tz++) for (let tx = -3; tx <= 2; tx++) tiles.push([tx, tz]);
  const packs = [];
  for (let pi = 0; pi < tiles.length; pi += PACK) {
    const part = tiles.slice(pi, pi + PACK), cols = 6, rows = Math.ceil(part.length / cols), H = new Uint16Array(rows * n1 * cols * n1), S = Buffer.alloc(rows * n1 * cols * n1 * 3), list = [];
    part.forEach(([tx, tz], k) => {
      const g = new Array(n1 * n1); let lo = Infinity;
      for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const q = g[j * n1 + i] = ground(tx * NEAR + i, tz * NEAR + j); if (q.h < lo) lo = q.h; }
      const base = Math.floor(lo), r = Math.floor(k / cols), c = k % cols;
      for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const q = g[j * n1 + i], o = (r * n1 + j) * cols * n1 + c * n1 + i;
        H[o] = Math.max(0, Math.min(65535, Math.round((q.h - base) / HQ))); S[o * 3] = q.cls; S[o * 3 + 1] = Math.round(q.tread * 255); S[o * 3 + 2] = Math.round(Math.max(0, Math.min(1, q.veg)) * 255); }
      list.push([tx, tz, base]);
    });
    const name = "near-" + String(pi / PACK).padStart(2, "0") + ".png", sname = "surf-" + String(pi / PACK).padStart(2, "0") + ".png";
    fs.writeFileSync(path.join(out, name), png16(cols * n1, rows * n1, H)); fs.writeFileSync(path.join(out, sname), png(cols * n1, rows * n1, S, 8, 2));
    packs.push({ h: name, s: sname, cols, tiles: list, s0: 0 });
  }
  const n2 = MID / MIDRES + 1, midTiles = [[-1, -1], [0, -1], [-1, 0], [0, 0]], cols = 4, MH = new Uint16Array(n2 * cols * n2), mlist = [];
  midTiles.forEach(([tx, tz], k) => {
    const g = new Float32Array(n2 * n2); let lo = Infinity;
    for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) { const h = g[j * n2 + i] = ground(tx * MID + i * MIDRES, tz * MID + j * MIDRES).h; if (h < lo) lo = h; }
    const base = Math.floor(lo); for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) MH[j * cols * n2 + k * n2 + i] = Math.min(65535, Math.round((g[j * n2 + i] - base) / 0.1)); mlist.push([tx, tz, base]);
  });
  fs.writeFileSync(path.join(out, "mid-00.png"), png16(cols * n2, n2, MH));
  const fn = 257, fx0 = -MID - 14000, fsize = 2 * MID + 28000, fres = fsize / (fn - 1), FH = new Uint16Array(fn * fn), fh = new Float32Array(fn * fn); let fbase = Infinity;
  for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) { const h = fh[j * fn + i] = ground(fx0 + i * fres, fx0 + j * fres).h; if (h < fbase) fbase = h; }
  fbase = Math.floor(fbase); for (let i = 0; i < fn * fn; i++) FH[i] = Math.min(65535, Math.round((fh[i] - fbase) / 0.1));
  fs.writeFileSync(path.join(out, "far.png"), png16(fn, fn, FH));
  // the route is once round the worn path, clockwise from the east, closed to within a step
  const fine = []; for (let i = 0; i < 20000; i++) { const t = i / 20000 * 2 * Math.PI, r = ringR(t); fine.push([Math.cos(t) * r, Math.sin(t) * r]); }
  const pts = [[Math.round(fine[0][0] * 10), Math.round(fine[0][1] * 10)]]; let run = 0, len = 0; for (let i = 1; i < fine.length; i++) { const q = Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]); run += q; len += q; if (run >= 2) { run -= 2; pts.push([Math.round(fine[i][0] * 10), Math.round(fine[i][1] * 10)]); } }
  const r1 = q => Math.round(q * 10) / 10, gy = (x, z) => +ground(x, z).h.toFixed(2);
  const meta = {
    id: ID, name: "Lost Basin", state: "TRK", difficulty: 4, stages: [], length: Math.round(len), gain: 0, elevMin: Math.round(L - LAGOON.d), elevMax: Math.round(B + 58),
    origin: { lat: -1.35, lon: -77.9, utmZone: 18, e: 0, n: 0 }, biome: "jungle", lidar: 0, pathStep: 2, path: pts, startHeading: +S0.toFixed(4),
    near: { size: NEAR, n: n1, q: HQ, packs }, mid: { size: MID, n: n2, res: MIDRES, q: 0.1, packs: [{ h: "mid-00.png", cols, tiles: mlist }] }, far: { file: "far.png", x0: fx0, z0: fx0, size: fsize, n: fn, base: fbase, q: 0.1 }, color: null,
    water: [{ x: 0, z: 0, rx: 300, rz: 300, rot: 0, level: L, lay: true }],      // one level: wherever the ground is under it (`lay`: its shore is the ground's own, js/scenery.js)
    obstacles: [], feats: [], rocks: kept.map(r => [Math.round(r[0] * 10), Math.round(r[1] * 10), Math.round(r[2] * 100), Math.round(r[3] * 100)]), zones: [], free: true,
    play: { habitat: true, title: "Lost Basin", base: B, level: L, box: [-330, -330, 330, 330], river: river.map(q => q.map(r1)), pool: POOL, lagoon: LAGOON, isle: ISLE, wallow: WALLOW, mesa: MESA, vents: VENTS, bones: BONES, hill: NESTHILL, pillars: PILLARS, arches: [{ name: "The Gateway", x: -66, z: -36, hd: E0, half: 8, rise: 11, y: +ground(-66, -36).h.toFixed(2) }], runs, smash, nests,
      spots: spots.map(s => Object.assign({}, s, { hd: +s.hd.toFixed(4) })) },
    source: { route: "Not a real place: built for this game by tools/rig-hero/habitat.mjs", named: 1, note: "A home for the animals: a walled crater with plains, a river, a lagoon, crags and mud." }
  };
  fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta));
  const bytes = fs.readdirSync(out).reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0);
  if (!process.env.OUT) {      // (index.json is bake.py's file: this entry goes in as text, as in playground.mjs)
    const ip = path.join(OUT, "index.json"), entry = { id: ID, length: meta.length, gain: 0, lidar: 0, bytes, lat: meta.origin.lat, lon: meta.origin.lon, biome: meta.biome, elevMax: meta.elevMax, approx: false };
    const text = JSON.stringify({ [ID]: entry }, null, 1).slice(2, -2), raw = fs.readFileSync(ip, "utf8"), at = raw.indexOf('\n "' + ID + '": {');
    fs.writeFileSync(ip, at < 0 ? raw.replace(/\n}\s*$/, ",\n" + text + "\n}") : raw.slice(0, at + 1) + text + raw.slice(raw.indexOf("\n }", at) + 3));
  }
  console.log("wrote " + ID + ": " + (bytes / 1e6).toFixed(2) + " MB, " + tiles.length + " near tiles, " + kept.length + " rocks, " + spots.length + " places, " + smash.length + " to smash");
  for (const s of [...spots, ...nests.map(n => ({ name: "nest " + n[3], x: n[0], z: n[1] }))]) { const g = ground(s.x, s.z); if (g.h < L + 0.3 && !["rapids"].includes(s.id) || g.veg > 0.4) console.log("  look at " + s.name + ": " + (g.h - L).toFixed(1) + " m over the water, woods " + g.veg.toFixed(2)); }
  void gy;
}
