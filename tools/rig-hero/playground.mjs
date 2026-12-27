#!/usr/bin/env node
// Builds the Playground (trail id p1): not a real place, so nothing is fetched. Every height comes from the functions in
// this file, written out in the same form bake.py writes a surveyed trail (near, mid and far heights, surfaces, meta.json).
//   node tools/rig-hero/playground.mjs && node tools/rig-hero/catalog.mjs
// The layout: a one mile banked oval with everything inside it. West to east: a snow peak, two lanes of rock obstacles,
// a pit, a boulder field, a rock fin that steepens from 25 to 45 degrees, the camp in the middle with a mud bog north of it
// and a pond south, a dune field with one big dune, and a jump park. A lake, forest and mountains lie outside.
// What the game adds on top (road surface, signs, the camp, the Go to list) is in client/games/rig-hero/js/playground.js,
// which reads `meta.play`.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const OUT = path.join(repo, "client/games/rig-hero/data"), ID = "p1";
const NEAR = 128, MID = 2048, MIDRES = 8, HQ = 0.02, PACK = 24;
const DIRT = 0, ROCK = 1, SAND = 2, MUD = 3, SNOW = 4, GRASS = 5, GRAVEL = 6, BED = 7, ASPHALT = 8;

// ---------------------------------------------------------------- the layout (metres; x east, z south)
const B = 2100;                         // the valley floor
const A = 210, R = 120, HW = 8;         // oval: half the straight, turn radius to the centre line, half the road width
const BANK0 = 0.035, BANK1 = 0.25;      // cross slope on the straights (2 degrees) and in the turns (14 degrees)
const LAKE = { x: -20, z: 318, rx: 190, rz: 84, level: B - 1.25 };
const PEAK = { x: -232, z: 0, h: 20, e: 48, w: 80, ns: 95 };
const LANE1 = -160, LANE2 = -124;       // the two lanes of rock obstacles, driven northward
const FIN = { x: -58, h: 10 };          // the rock fin
const PIT = { x: -94, z: 58, d: 4.3, e: 12, w: 17 };
const BOG = { x: 0, z: -66, rx: 36, rz: 26, level: B - 1.05 };
const POND = { x: 0, z: 68, rx: 32, rz: 24, level: B - 0.2 };
const DUNE = { x: 112, z: 6, h: 16, r: 26 };
const RAMP = { x: 90, z0: 150, z1: 204, h: 8.5 };                 // the mega ramp: run-up from z0, lip at z1, the lake beyond
const HILL = { x: -372, h: 14, lanes: [[-45, 20], [-15, 30], [15, 40], [45, 50]] };      // hill climb ladder: [lane centre z, degrees], climbed westward
const MUDRUN = { x: [372, 386], z0: 40, z1: -40 };                // two mud lanes side by side, raced northward
const PAD = { x: 379, z: 92, hl: 16, hw: 7 };                     // the tug of war pad (long axis east-west)
// Devil's Backbone: a rock trail up the valley side north of the oval, every obstacle on it past the trails' five.
// Driven northward; u is metres from its foot. SPINE is its height along the way: [u, metres above the valley floor].
const BACK = { x: 80, z: -160, len: 226, w: 9, SPINE: [[0, 0], [52, 1.5], [100, 3.5], [152, 7], [166, 8], [196, 17], [226, 18]] };
const spine = u => { const S = BACK.SPINE; if (u <= 0) return 0; for (let i = 1; i < S.length; i++) if (u < S[i][0]) return S[i - 1][1] + (S[i][1] - S[i - 1][1]) * (u - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return S[S.length - 1][1]; };
// The rally loop: a gravel road round the lake. Its centre line is the lake's ellipse scaled by rallyF(angle).
const rallyF = t => 1.30 + 0.10 * Math.sin(3 * t) + 0.05 * Math.sin(5 * t);
function rallyD(x, z) {
  const ux = (x - LAKE.x) / LAKE.rx, uz = (z - LAKE.z) / LAKE.rz, le = Math.hypot(ux, uz); if (le < 0.9 || le > 1.75) return 99;
  return Math.abs(le - rallyF(Math.atan2(uz, ux))) * Math.hypot(x - LAKE.x, z - LAKE.z) / le;
}
const NORTH = -Math.PI / 2;             // a shape's angle when it is driven northward

const sm = (a, b, t) => { t = (t - a) / (b - a); return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };
const lin = (a, b, t) => Math.max(0, Math.min(1, (t - a) / (b - a)));
function hash(ix, iz, seed) { let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vn(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}
function fbm(x, z, scale, seed, oct = 4) { let a = 0, amp = 1, tot = 0; for (let o = 0; o < oct; o++) { a += amp * vn(x / scale, z / scale, seed + o * 7); tot += amp; amp *= 0.5; scale *= 0.5; } return a / tot; }
function ridged(x, z, scale, seed) { let a = 0, amp = 1, tot = 0; for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(2 * vn(x / scale, z / scale, seed + o * 5) - 1); a += amp * n * n; tot += amp; amp *= 0.5; scale *= 0.48; } return a / tot; }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }

// Distance from the oval's centre line: negative inside it.
const ovalD = (x, z) => Math.hypot(Math.max(Math.abs(x) - A, 0), z) - R;
const bankOf = x => BANK0 + (BANK1 - BANK0) * sm(A - 70, A + 25, Math.abs(x));

// The country outside the oval: meadow, a lake to the south, wooded hills and then mountains.
function outside(x, z) {
  const o = ovalD(x, z) - HW, r = Math.hypot(x, z);
  const south = sm(0.15, 0.8, z / (r + 1));                       // the valley opens toward the lake
  const roll = (fbm(x, z, 90, 11) - 0.5) * 5 * sm(15, 140, o);
  const hills = sm(70, 620, o) * (16 + 80 * fbm(x, z, 420, 23, 5)) * (1 - 0.88 * south);
  const mtn = sm(520, 3400, r) * (110 + 640 * ridged(x, z, 2600, 31)) * (1 - 0.55 * south) + sm(1800, 9000, r) * 520 * fbm(x, z, 6000, 41);
  let h = B + roll + hills + mtn, cls = GRASS;
  const wood = sm(0.44, 0.6, fbm(x, z, 150, 77)) * sm(18, 46, o);
  let veg = Math.min(1, wood * 0.9 + 0.05 * sm(30, 60, o));
  if (wood > 0.55) cls = DIRT;
  const le = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  if (le < 1.4) {
    const k = 1 - sm(0.92, 1.36, le), bed = B - 1.45 - 3.8 * (1 - sm(0.25, 0.95, le));
    h = h * (1 - k) + bed * k;
    if (le < 1.0) { cls = BED; veg = 0; } else if (le < 1.2) { cls = SAND; veg = 0; } else veg *= sm(1.3, 1.75, le);
  }
  let tread = 0, wild = true;
  // --- the rally loop
  { const d = rallyD(x, z); if (d < 9) { veg = 0; if (d < 4.2) { cls = GRAVEL; tread = 1; wild = false; } } }
  // --- the mega ramp: a long kicker aimed at the lake
  if (Math.abs(x - RAMP.x) < 13 && z > RAMP.z0 - 12 && z < RAMP.z1 + 8) {
    veg = 0; const ax = sm(9.5, 6, Math.abs(x - RAMP.x));
    const j = z < RAMP.z0 ? 0 : z <= RAMP.z1 ? RAMP.h * Math.pow((z - RAMP.z0) / (RAMP.z1 - RAMP.z0), 2.2) : z < RAMP.z1 + 1.5 ? RAMP.h * (1 - (z - RAMP.z1) / 1.5) : 0;
    h += j * ax; if (ax > 0.2 && z <= RAMP.z1 + 1.5) { cls = DIRT; tread = 0.9; wild = false; }
  }
  // --- the hill climb ladder: four lanes up one dirt hill, each steeper than the last
  if (x < HILL.x + 16 && x > HILL.x - 140 && Math.abs(z) < 76) {
    veg = 0; const L = HILL.lanes, run = HILL.x - x;
    if (run > 0) {
      const rn = run < 5 ? run * run / 10 : run - 2.5, rise = k => Math.min(HILL.h, rn * Math.tan(L[k][1] * Math.PI / 180));      // a rounded foot, so a bumper does not meet the face square
      let k = Math.max(0, Math.min(3, Math.floor((z + 60) / 30))), up = rise(k);
      const e = (z + 60) / 30 - k; if (e > 0.93 && k < 3) up += (rise(k + 1) - up) * (e - 0.93) / 0.14; else if (e < 0.07 && k > 0) up += (rise(k - 1) - up) * (0.07 - e) / 0.14;
      h += up * sm(68, 60, Math.abs(z)) * sm(HILL.x - 132, HILL.x - 84, x); cls = DIRT; tread = 0.5; wild = false;
    } else if (Math.abs(z) < 62) { cls = DIRT; tread = 0.5; }
  }
  // --- the mud run and the tug of war pad, east of the oval
  if (x > 358 && x < 400 && z > -110 && z < 116) {
    veg = 0;
    for (const lx of MUDRUN.x) if (Math.abs(x - lx) < 5) {
      if (z <= MUDRUN.z0 && z >= MUDRUN.z1) { const e = sm(5, 3, Math.abs(x - lx)) * sm(MUDRUN.z0, MUDRUN.z0 - 5, z) * sm(MUDRUN.z1, MUDRUN.z1 + 5, z); h -= e * (0.55 + 0.16 * Math.sin(x * 2.3 + 0.5 * Math.sin(z * 0.3))); if (e > 0.1) { cls = MUD; tread = 0.7; wild = false; } }
      else if (z > MUDRUN.z0 && z < MUDRUN.z0 + 12 || z < MUDRUN.z1 && z > MUDRUN.z1 - 12) { cls = GRAVEL; tread = 1; wild = false; }
    }
    const k = sm(PAD.hl + 5, PAD.hl, Math.abs(x - PAD.x)) * sm(PAD.hw + 5, PAD.hw, Math.abs(z - PAD.z));
    if (k > 0) { h = h * (1 - k) + (B + 0.6) * k; if (k > 0.6) { cls = GRAVEL; tread = 1; wild = false; } }
  }
  // --- Devil's Backbone: a shelf of bare rock, cut into the hill or standing out of it, that runs into the ground beside it
  { const u = BACK.z - z, ax = Math.abs(x - BACK.x);
    if (u > -8 && u < BACK.len + 14 && ax < 30) {
      const k = sm(28, BACK.w, ax) * sm(-8, 2, u) * sm(BACK.len + 14, BACK.len, u), top = (spine(u - 3) + spine(u) + spine(u + 3)) / 3;
      h = h * (1 - k) + (B + 0.3 + top + 0.4 * (fbm(x, z, 14, 9) - 0.5)) * k; if (ax < 24) veg = 0;
      if (ax < BACK.w + 3 + 3 * vn(x / 5, z / 5, 61) && u > -4 && u < BACK.len + 6) { cls = ROCK; veg = 0; tread = ax < 5 ? 0.45 : 0.1; wild = false; }
    } }
  return { h, cls, veg, tread, wild };
}

// Everything inside the oval.
function infield(x, z) {
  let h = B + 0.25 * (fbm(x, z, 30, 5) - 0.5), cls = GRASS, veg = 0, tread = 0;
  // --- the snow peak: gentle from the south and north, steeper from the west, a chute on the east face
  { const ux = x - PEAK.x, uz = z - PEAK.z, rn = Math.hypot(ux / (ux > 0 ? PEAK.e : PEAK.w), uz / PEAK.ns);
    if (rn < 1) { const f = 1 - sm(0, 1, rn); h += PEAK.h * f + (uz > 0 ? 0.3 * Math.sin(x * 0.55) * Math.sin(z * 0.5) * f * (1 - f) * 4 : 0); if (f > 0.012) cls = SNOW; } }
  // --- the rock slab the two lanes run on
  { const k = sm(0, 6, x + 178) * sm(0, 6, -106 - x) * sm(0, 6, 98 - Math.abs(z));
    if (k > 0) { h += k * (0.15 + 0.5 * (fbm(x, z, 14, 9) - 0.5)); if (k > 0.5) { cls = ROCK; tread = 0.4; } } }
  // --- Stairway: a rock ramp in lane 2 that the ledges stand on, with a steep slide down its far side
  { const ax = sm(15, 6, Math.abs(x - LANE2));
    if (ax > 0 && z < -8 && z > -86) { const p = z > -58 ? lin(-8, -58, z) : z > -66 ? 1 : 1 - lin(-66, -86, z); h += 9 * p * ax; cls = ROCK; } }
  // --- the fin: 25 degrees up its west face at the south end, 45 at the north end, 30 down the east face
  { const kz = sm(78, 58, z) * sm(-94, -74, z);
    if (kz > 0) {
      const tanW = 0.466 + (1 - 0.466) * sm(50, -66, z), ww = FIN.h / tanW, we = FIN.h / 0.577;
      let t = x < FIN.x ? 1 - (FIN.x - x) / ww : 1 - (x - FIN.x) / we;
      // the west foot is rounded over 5 m, so a rig that carries speed rides up on to the face instead of ramming it
      if (x < FIN.x) { const c = 2.5 * tanW / FIN.h; if (t < c) t = t > -c ? (t + c) * (t + c) / (4 * c) : 0; }
      if (t > 0) { if (t > 0.8) t = 0.8 + (t - 0.8) - (t - 0.8) * (t - 0.8) / 0.4; h += FIN.h * kz * t; cls = ROCK; tread = 0.3; }
    } }
  // --- the pit: a rock bowl with a rim, its east wall the steeper one
  { const ux = x - PIT.x, uz = z - PIT.z, rn = Math.hypot(ux / (ux > 0 ? PIT.e : PIT.w), uz / 13);
    if (rn < 1.35) { h += -PIT.d * (1 - sm(0.45, 1, rn)) + 0.45 * Math.exp(-Math.pow((rn - 1.06) / 0.13, 2)); if (rn < 1.22) { cls = ROCK; tread = 0.3; } } }
  // --- the boulder field's floor
  if (Math.abs(x + 95) < 7 && z < -3 && z > -87 && cls === GRASS) { cls = GRAVEL; tread = 0.5; }
  // --- the camp: a gravel yard, with trees round its corners
  { const r = Math.hypot(x, z);
    if (r < 31) { const k = 1 - sm(24, 31, r); h = h * (1 - k) + (B + 0.35) * k; if (r < 26) { cls = GRAVEL; tread = 1; } }
    else if (r < 43 && Math.abs(Math.sin(2 * Math.atan2(z, x))) > 0.82 && !(Math.abs(Math.abs(x) - 34) < 8 && Math.abs(z) < 52)) veg = 0.95; }
  // --- the mud bog: deep ruts and three holes
  { const e = Math.hypot((x - BOG.x) / BOG.rx, (z - BOG.z) / BOG.rz);
    if (e < 1) {
      h -= 1.5 * (1 - sm(0.7, 1, e)) - 0.2 * Math.sin(z * 2.1 + 0.6 * Math.sin(x * 0.2)) * (1 - e);
      for (const [px, pz] of [[-16, -62], [2, -72], [18, -60]]) h -= 0.3 * Math.exp(-((x - px) * (x - px) + (z - pz) * (z - pz)) / 14);
      if (e < 0.97) { cls = MUD; tread = 0.6; }
    } }
  // --- the pond: shallow round the edge, over the bonnet in the middle
  { const e = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
    if (e < 1) { h -= 1.3 * (1 - sm(0.25, 1, e)); if (e < 0.96) { cls = BED; tread = 0.3; } } }
  // --- the dunes: a gentle windward side and a slip face on each, and one big dune among them
  { const env = sm(0, 14, x - 46) * sm(0, 14, 176 - x) * sm(0, 14, 96 - Math.abs(z));
    if (env > 0) {
      const p = (x * 0.878 + z * 0.479) / 40 + (fbm(x, z, 60, 51) - 0.5), fr = p - Math.floor(p);
      const saw = fr < 0.72 ? sm(0, 0.72, fr) : 1 - sm(0.72, 1, fr), amp = 3.0 + 1.8 * fbm(x, z, 90, 52);
      const rb = Math.hypot(x - DUNE.x, z - DUNE.z) / DUNE.r, big = rb >= 1 ? 0 : (rb < 0.15 ? 0.925 - rb * rb / 0.3 : 1 - rb) / 0.925;      // a cone with a rounded top: the slope does not let up
      h += env * (0.5 + amp * saw * (1 - big * 0.8) + DUNE.h * big);
      if (env > 0.3) cls = SAND;
    } }
  // --- the jump park
  if (x > 186) {
    const k = sm(186, 194, x); if (k > 0.5 && cls === GRASS) { cls = DIRT; tread = 0.5; }
    { const ax = sm(8.5, 5, Math.abs(x - 214)); let top = 0;         // three tabletops in a row
      for (const zc of [-56, 0, 56]) { const u = Math.abs(z - zc); top = Math.max(top, u < 5 ? 1 : 1 - lin(5, 14, u)); }
      h += 2.0 * top * ax; if (top * ax > 0.05) tread = 0.9; }
    { const ax = sm(9.5, 6, Math.abs(x - 252)); let j = 0;           // Moon Shot: a kicker, a gap and a landing
      if (z <= 62 && z >= 34) j = 5.6 * Math.pow((62 - z) / 28, 1.6);
      else if (z < 34 && z > 32.5) j = 5.6 * (z - 32.5) / 1.5;
      else if (z <= 18 && z > 16) j = 4.6 * (18 - z) / 2;
      else if (z <= 16 && z > 12) j = 4.6;
      else if (z <= 12 && z > -16) j = 4.6 * (z + 16) / 28;
      h += j * ax; if (j * ax > 0.05) tread = 0.9; }
    { const ax = sm(8, 5, Math.abs(x - 288)), ez = sm(60, 52, Math.abs(z));      // whoops
      h += 0.55 * (0.5 - 0.5 * Math.cos(z * 2 * Math.PI / 7.5)) * ax * ez; if (ax * ez > 0.3) tread = 0.9; }
  }
  return { h, cls, veg, tread };
}

// The ground at a point: height, surface class, how wooded, how worn.
function ground(x, z) {
  const d = ovalD(x, z), bank = bankOf(x), top = B + bank * 2 * HW;
  if (Math.abs(d) <= HW) return { h: B + bank * (d + HW), cls: ASPHALT, veg: 0, tread: 1 };
  if (d > HW) {
    const o = d - HW, g = outside(x, z), sh = top - Math.max(0, o - 2.5) * 0.36;       // a shoulder, then the bank falls away
    if (sh >= g.h) { g.h = sh; g.cls = o < 0.6 ? ASPHALT : GRASS; g.veg = 0; g.wild = false; if (o < 0.6) g.tread = 1; }
    else if (o < 16) g.veg = 0;
    return g;
  }
  const inn = -d - HW;
  if (inn < 2.5) return { h: B, cls: ASPHALT, veg: 0, tread: 1 };                     // the apron
  const g = infield(x, z), k = sm(2.5, 15, inn);
  g.h = B + (g.h - B) * k; if (k < 0.3) { g.cls = GRASS; g.veg = 0; g.tread = 0; }
  return g;
}

// ---------------------------------------------------------------- shapes, rocks, water, places to go
const feats = [], rocks = [];
const F = (t, x, zc, along, ...p) => feats.push([t, x, +(zc - along).toFixed(1), +NORTH.toFixed(4), ...p]);
// Sizes are set by tests/playground.mjs: a five made of rock stops a Wrangler on 35s with both lockers in and lets a built one
// through. A ledge that tilts a lot has an easy end, so these hardly do; a deep notch leans a wide rig further than a narrow
// one and put 40s on their side while 35s walked it, so the Vise is shallower and its ledge does the stopping.
// Widowmaker: offset holes, then a ledge as tall as a tyre, then another
F("T", LANE1, 50, -11, 0.62, 3.2, 14); F("L", LANE1, 50, 0, 1.1, 3.4, 6, 0.15, 311); F("L", LANE1, 50, 8.5, 1.08, 3.2, 3.5, -0.25, 97);
// The Vise: a deep notch and a ledge out of it
F("N", LANE1, -46, 0, 0.75, 3.2, 34); F("L", LANE1, -46, 21, 0.94, 3.2, 4, -0.4, 512);
// Twisted Sister: a hard lean, then holes that lift a wheel, then a ledge
F("S", LANE2, 62, 0, 1.55, 3, 24, 1); F("T", LANE2, 36, 0, 0.92, 3.2, 26); F("L", LANE2, 36, 17.5, 0.7, 3.2, 4, -1, 44);
// Stairway: eight ledges up the ramp
for (let j = 0; j < 8; j++) F("L", LANE2, -11, j * 5.6, [0.66, 0.73, 0.79, 0.68, 0.86, 0.75, 0.81, 0.88][j], 3.2, 3.6, (j % 2 ? -1 : 1) * 0.8, 700 + j * 13);
// Devil's Backbone. Sizes are set by tests/playground.mjs too: see "past the trail scale" there.
const KB = (process.env.BACK || "1,1,1,1").split(",").map(Number), U = u => BACK.z - u;      // BACK=1.1,1,1,1 tries other sizes
// Knucklebuster: three ledges, each taller than a 40 inch tyre's axle
[[22, 1.27, 0.15], [31, 1.37, -0.2], [40, 1.47, 0.1]].forEach(([u, h, tilt], i) => F("L", BACK.x, U(u), 0, +(h * KB[0]).toFixed(2), 4, 5, tilt, 900 + i * 17));
// The Rack: a cross-axle of humps and holes deep enough to pick up two wheels, on a lean
F("T", BACK.x, U(76), 0, +(1.88 * KB[1]).toFixed(2), 4, 36); F("L", BACK.x, U(94), 0, +(0.66 * KB[1]).toFixed(2), 4, 4, -0.3, 951);
// The Throne: a 27 degree face with four ledges standing on it
[[169, 1.45], [179, 1.52], [190, 1.6]].forEach(([u, h], i) => F("L", BACK.x, U(u), 0, +(h * KB[3]).toFixed(2), 4, 4, (i % 2 ? -1 : 1) * 0.1, 980 + i * 13));
{ const r = rng(977);                    // Giant's Marbles: boulders as tall as the tyres are
  for (let i = 0; i < 120; i++) { const big = r(); rocks.push([BACK.x + (r() - 0.5) * 13, U(110 + r() * 38), 0.8 + big * 0.95, (0.67 + big * 1.01) * KB[2]]); } }
{ const r = rng(4242);                    // the boulder field: nothing in it is small
  for (let i = 0; i < 130; i++) { const z = -8 - r() * 76, x = -95 + (r() - 0.5) * 11, big = r(); rocks.push([x, z, 0.55 + big * 0.85, (0.34 + big * 0.68 + r() * 0.1) * 0.9]); }
  for (let i = 0; i < 34; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 0.8; rocks.push([POND.x + Math.cos(a) * q * POND.rx, POND.z + Math.sin(a) * q * POND.rz, 0.4 + r() * 0.5, 0.14 + r() * 0.3]); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, q = 0.5 + r() * 0.45; rocks.push([PIT.x + Math.cos(a) * q * (Math.cos(a) > 0 ? PIT.e : PIT.w), PIT.z + Math.sin(a) * q * 13, 0.4 + r() * 0.5, 0.15 + r() * 0.3]); } }
const water = [
  { x: LAKE.x, z: LAKE.z, rx: LAKE.rx * 1.08, rz: LAKE.rz * 1.08, rot: 0, level: LAKE.level },
  { x: POND.x, z: POND.z, rx: POND.rx * 0.97, rz: POND.rz * 0.97, rot: 0, level: POND.level },
  { x: BOG.x, z: BOG.z, rx: BOG.rx * 0.8, rz: BOG.rz * 0.8, rot: 0, level: BOG.level }
];
// Places on the Go to list. hd is the way the rig faces (0 north, quarter turn east). One with an end (ex, ez) is an
// obstacle: reach the end from the start without help and it is conquered. rating is diamonds, as on the trails; a 6 is past the trail
// scale (owner's ask: the Playground has things harder than any 5). A built rig on 40s is beaten or lucky there.
const N0 = 0, E0 = Math.PI / 2, S0 = Math.PI, W0 = -Math.PI / 2;
const spots = [
  { id: "oval", name: "The oval", x: -100, z: R, hd: E0, note: "One mile, banked 14 degrees in the turns. Laps are timed from the line." },
  { id: "camp", name: "Camp", x: 0, z: 14, hd: N0, note: "The middle of everything." },
  { id: "knuckle", name: "Knucklebuster", kind: "waterfall", rating: 7, x: BACK.x, z: U(4), hd: N0, ex: BACK.x, ez: U(52), note: "The way in to Devil's Backbone: three ledges, the tallest nearly 150 cm. 40s will not do it. Bring 66s, or Grave Digger." },
  { id: "rack", name: "The Rack", kind: "slab", rating: 7, x: BACK.x, z: U(52), hd: N0, ex: BACK.x, ez: U(102), note: "36 m of humps and holes that pick up two wheels at a time, then a ledge while you are still crossed up. Go slow." },
  { id: "marbles", name: "Giant's Marbles", kind: "boulders", rating: 7, x: BACK.x, z: U(103), hd: N0, ex: BACK.x, ez: U(154), note: "38 m of boulders as tall as a 40 inch tire, side by side. There is no way round." },
  { id: "throne", name: "The Throne", kind: "ledges", rating: 8, x: BACK.x, z: U(156), hd: N0, ex: BACK.x, ez: U(206), note: "The top of Devil's Backbone: 9 m up over three ledges, 145 to 160 cm each. Only Grave Digger has made it in testing." },
  { id: "widow", name: "Widowmaker", kind: "waterfall", rating: 6, x: LANE1, z: 84, hd: N0, ex: LANE1, ez: 24, note: "Offset holes, then two ledges in a row, each about 130 cm. Past the trail scale: 40s with a lift are not enough. Bring 66s, or Grave Digger." },
  { id: "vise", name: "The Vise", kind: "notch", rating: 5, x: LANE1, z: -10, hd: N0, ex: LANE1, ez: -84, note: "A 34 m notch cut in the rock, its walls bulging in turn, and a 126 cm ledge to climb out of it. Bring 37s or bigger." },
  { id: "sister", name: "Twisted Sister", kind: "slab", rating: 5, x: LANE2, z: 90, hd: N0, ex: LANE2, ez: 8, note: "A slab that leans the rig hard to the right for 24 m, then 26 m of holes that hang a wheel, then a ledge." },
  { id: "stairs", name: "Stairway", kind: "ledges", rating: 6, x: LANE2, z: 1, hd: N0, ex: LANE2, ez: -62, note: "Eight ledges up a rock ramp, the tallest 123 cm. Past the trail scale: 40s with a lift are not enough. A steep slide down the far side." },
  { id: "pit", name: "The Cauldron", kind: "pit", rating: 4, x: PIT.x, z: 82, hd: N0, ex: PIT.x, ez: 36, note: "A rock bowl over 4 m deep. Dropping in is easy; the walls are 40 degrees, and steeper on the east." },
  { id: "boulders", name: "Boulder Alley", kind: "boulders", rating: 5, x: -95, z: 2, hd: N0, ex: -95, ez: -90, note: "76 m of boulders up to a metre tall with no clear line. Pick each tyre's rock." },
  { id: "fin", name: "The Whaleback", kind: "climb", rating: 3, x: -92, z: 44, hd: E0, ex: -30, ez: 44, note: "A rock fin. 25 degrees up at this end; every metre north is steeper." },
  { id: "wall", name: "The Wall", kind: "climb", rating: 4, x: -82, z: -62, hd: E0, ex: -32, ez: -62, note: "The north end of the fin: 45 degrees of bare rock, 10 m up. Air down, lock up, and do not lift." },
  { id: "bog", name: "Hog Wallow", kind: "bog", rating: 3, x: -46, z: -66, hd: E0, ex: 46, ez: -66, note: "70 m of mud with ruts and three deep holes. Momentum, and do not stop." },
  { id: "pond", name: "Gator Hole", kind: "creek", rating: 4, x: -42, z: 68, hd: E0, ex: 42, ez: 68, note: "A pond over a metre deep in the middle, with rocks on its bed. Straight through wants a snorkel; the edges are shallower." },
  { id: "dunes", name: "Little Sahara", x: 50, z: -40, hd: E0, note: "A dune field: gentle up the windward side, a slip face down the other." },
  { id: "kahuna", name: "Big Kahuna", kind: "wash", rating: 3, x: 62, z: 6, hd: E0, ex: DUNE.x, ez: DUNE.z, note: "A 16 m dune, 34 degrees of soft sand on every side. Fit sand tires, air down and carry speed to the top." },
  { id: "tables", name: "Tabletops", x: 214, z: 92, hd: N0, note: "Three tabletop jumps in a row, 2 m tall." },
  { id: "moon", name: "Moon Shot", x: 252, z: 100, hd: N0, note: "A kicker, a 16 m gap and a landing ramp. About 35 mph clears it." },
  { id: "whoops", name: "The Whoops", x: 288, z: 72, hd: N0, note: "110 m of whoops. Fast enough and the rig skims the tops." },
  { id: "peak", name: "Mount Frostbite", kind: "drift", rating: 3, x: PEAK.x, z: 98, hd: N0, ex: PEAK.x, ez: PEAK.z, note: "A 20 m snow peak. This south side is the gentle one." },
  { id: "chute", name: "Avalanche Chute", kind: "drift", rating: 4, x: -174, z: 0, hd: W0, ex: PEAK.x, ez: PEAK.z, note: "The peak's east face: 32 degrees of snow straight to the summit." },
  { id: "pyramid", name: "Step pyramid", x: 36.75, z: -8, hd: N0, note: "Left wheels up the steps, right wheels on the ground. Count the steps before a tyre lifts." },
  { id: "rti", name: "Flex ramp", x: 36.75, z: 34, hd: N0, note: "A 20 degree ramp for the left wheels. Your score is how far up you get before a tyre lifts, over the wheelbase, times 1000." },
  { id: "teeter", name: "Teeter-totter", x: -33, z: -5, hd: N0, note: "A 14 m plank on a pivot. Creep to the middle, let it tip, and ease down the far side." },
  { id: "crush", name: "Crush cars", x: -33, z: 12, hd: S0, note: "Eight junk cars in a row. They flatten as you drive over them." },
  { id: "rally", name: "Rally loop", x: -20, z: 205, hd: E0, note: "A gravel stage round the lake, timed from this gate. Stay on the road." },
  { id: "mega", name: "Mega ramp", x: RAMP.x, z: RAMP.z0 - 8, hd: S0, note: "Flat out up the ramp and into the lake. The jump is measured." },
  { id: "hill", name: "Hill climb ladder", x: HILL.x + 12, z: -45, hd: W0, note: "Four lanes up one hill: 20, 30, 40 and 50 degrees. How high can you get?" },
  { id: "mudrun", name: "Mud run", x: MUDRUN.x[0], z: MUDRUN.z0 + 6, hd: N0, note: "Two mud lanes side by side, 80 m. Stop on the line and the lights start." },
  { id: "tug", name: "Tug of war", x: PAD.x - 6, z: PAD.z, hd: W0, note: "Back up to another rig, hook the strap, and pull. First to drag the other 6 m wins." },
  { id: "lake", name: "The lake", x: -20, z: 222, hd: S0, note: "A beach, a dock and the view." }
];

// ---------------------------------------------------------------- write it out
function crcTable() { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CRC = crcTable();
function crc(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "ascii"); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
// PNG with the Sub filter on every row. bytes: w * h * bpp, big-endian for 16-bit grey.
function png(w, h, bytes, depth, ctype) {
  const bpp = (ctype === 2 ? 3 : 1) * depth / 8, stride = w * bpp, raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (stride + 1)] = 1; for (let x = 0; x < stride; x++) raw[y * (stride + 1) + 1 + x] = (bytes[y * stride + x] - (x >= bpp ? bytes[y * stride + x - bpp] : 0)) & 255; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = depth; ihdr[9] = ctype;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
function png16(w, h, u16) { const b = Buffer.alloc(w * h * 2); for (let i = 0; i < w * h; i++) b.writeUInt16BE(u16[i], i * 2); return png(w, h, b, 16, 0); }

export { ground, spots, feats, B, A, R, HW, sm, lin, hash, vn, fbm, ridged, rng, png, png16 };      // the noise and the PNG writer are shared with route66.mjs
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.env.OUT || path.join(OUT, ID); fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f));
  const n1 = NEAR + 1, tiles = [];
  for (let tz = -3; tz <= 3; tz++) for (let tx = -4; tx <= 3; tx++) tiles.push([tx, tz]);
  const packs = [];
  for (let pi = 0; pi < tiles.length; pi += PACK) {
    const part = tiles.slice(pi, pi + PACK), cols = 6, rows = Math.ceil(part.length / cols);
    const H = new Uint16Array(rows * n1 * cols * n1), S = Buffer.alloc(rows * n1 * cols * n1 * 3), list = [];
    part.forEach(([tx, tz], k) => {
      const g = new Array(n1 * n1); let lo = Infinity;
      for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const q = g[j * n1 + i] = ground(tx * NEAR + i, tz * NEAR + j); if (q.h < lo) lo = q.h; }
      const base = Math.floor(lo), r = Math.floor(k / cols), c = k % cols;
      for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
        const q = g[j * n1 + i], o = (r * n1 + j) * cols * n1 + c * n1 + i;
        // wild ground that is steep is bare rock, and nothing grows on it
        if (q.wild && q.cls !== BED && q.cls !== SAND) { const a = g[j * n1 + Math.min(i + 1, n1 - 1)].h - g[j * n1 + Math.max(i - 1, 0)].h, b = g[Math.min(j + 1, n1 - 1) * n1 + i].h - g[Math.max(j - 1, 0) * n1 + i].h; if (Math.hypot(a, b) / 2 > 0.62) { q.cls = ROCK; q.veg = 0; } }
        H[o] = Math.max(0, Math.min(65535, Math.round((q.h - base) / HQ)));
        S[o * 3] = q.cls; S[o * 3 + 1] = Math.round(q.tread * 255); S[o * 3 + 2] = Math.round(Math.max(0, Math.min(1, q.veg)) * 255);
      }
      list.push([tx, tz, base]);
    });
    const name = "near-" + String(pi / PACK).padStart(2, "0") + ".png", sname = "surf-" + String(pi / PACK).padStart(2, "0") + ".png";
    fs.writeFileSync(path.join(out, name), png16(cols * n1, rows * n1, H)); fs.writeFileSync(path.join(out, sname), png(cols * n1, rows * n1, S, 8, 2));
    packs.push({ h: name, s: sname, cols, tiles: list, s0: 0 });
  }
  const n2 = MID / MIDRES + 1, midTiles = [[-1, -1], [0, -1], [-1, 0], [0, 0]], cols = 4;
  const MH = new Uint16Array(n2 * cols * n2), mlist = [];
  midTiles.forEach(([tx, tz], k) => {
    const g = new Float32Array(n2 * n2); let lo = Infinity;
    for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) { const h = g[j * n2 + i] = ground(tx * MID + i * MIDRES, tz * MID + j * MIDRES).h; if (h < lo) lo = h; }
    const base = Math.floor(lo); for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) MH[j * cols * n2 + k * n2 + i] = Math.min(65535, Math.round((g[j * n2 + i] - base) / 0.1));
    mlist.push([tx, tz, base]);
  });
  fs.writeFileSync(path.join(out, "mid-00.png"), png16(cols * n2, n2, MH));
  const fn = 257, fx0 = -MID - 14000, fsize = 2 * MID + 28000, fres = fsize / (fn - 1), FH = new Uint16Array(fn * fn), fh = new Float32Array(fn * fn); let fbase = Infinity;
  for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) { const h = fh[j * fn + i] = ground(fx0 + i * fres, fx0 + j * fres).h; if (h < fbase) fbase = h; }
  fbase = Math.floor(fbase); for (let i = 0; i < fn * fn; i++) FH[i] = Math.min(65535, Math.round((fh[i] - fbase) / 0.1));
  fs.writeFileSync(path.join(out, "far.png"), png16(fn, fn, FH));
  // the route is one lap of the oval's centre line, anticlockwise, from the middle of the south straight
  const lap = 4 * A + 2 * Math.PI * R, pts = [];
  for (let s = 0; s < lap - 1; s += 2) {
    let u = (s + A - 100) % lap, x, z;
    if (u < 2 * A) { x = -A + u; z = R; } else if ((u -= 2 * A) < Math.PI * R) { const a = u / R; x = A + R * Math.sin(a); z = R * Math.cos(a); }
    else if ((u -= Math.PI * R) < 2 * A) { x = A - u; z = -R; } else { const a = (u - 2 * A) / R; x = -A - R * Math.sin(a); z = -R * Math.cos(a); }
    pts.push([Math.round(x * 10), Math.round(z * 10)]);
  }
  const rally = []; for (let k = 0; k < 180; k++) { const t = -Math.PI / 2 + k / 180 * 2 * Math.PI, f = rallyF(t); rally.push([Math.round((LAKE.x + Math.cos(t) * f * LAKE.rx) * 10) / 10, Math.round((LAKE.z + Math.sin(t) * f * LAKE.rz) * 10) / 10]); }
  const meta = {
    id: ID, name: "The Playground", state: "TRK", difficulty: 10, stages: [], length: Math.round(lap), gain: 0, elevMin: B, elevMax: B + PEAK.h,
    origin: { lat: 38.9, lon: -106.9, utmZone: 13, e: 0, n: 0 }, biome: "alpine", lidar: 0, pathStep: 2, path: pts, startHeading: +E0.toFixed(4),
    near: { size: NEAR, n: n1, q: HQ, packs }, mid: { size: MID, n: n2, res: MIDRES, q: 0.1, packs: [{ h: "mid-00.png", cols, tiles: mlist }] },
    far: { file: "far.png", x0: fx0, z0: fx0, size: fsize, n: fn, base: fbase, q: 0.1 }, color: null, water,
    obstacles: [], feats, rocks: rocks.map(r => [Math.round(r[0] * 10), Math.round(r[1] * 10), Math.round(r[2] * 100), Math.round(r[3] * 100)]), zones: [],
    free: true, play: { base: B, oval: { a: A, r: R, hw: HW }, lake: LAKE, back: { x: BACK.x, z: BACK.z, len: BACK.len }, peak: PEAK, fin: FIN, dune: DUNE, ramp: RAMP, hill: HILL, mudrun: MUDRUN, pad: PAD, rally, spots: spots.map(s => Object.assign({}, s, { hd: +s.hd.toFixed(4) })) },
    source: { route: "Not a real place: built for this game by tools/rig-hero/playground.mjs", named: 1, note: "Every terrain type, the hardest obstacles in the game, a mile oval and a jump park." }
  };
  fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta));
  const bytes = fs.readdirSync(out).reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0);
  // index.json is bake.py's file: put this entry in as text, so its other lines stay byte for byte as Python wrote them
  const ip = path.join(OUT, "index.json"), entry = { id: ID, length: meta.length, gain: 0, lidar: 0, bytes, lat: meta.origin.lat, lon: meta.origin.lon, biome: "alpine", elevMax: meta.elevMax, approx: false };
  const text = JSON.stringify({ [ID]: entry }, null, 1).slice(2, -2), raw = fs.readFileSync(ip, "utf8"), at = raw.indexOf('\n "' + ID + '": {');
  fs.writeFileSync(ip, at < 0 ? raw.replace(/\n}\s*$/, ",\n" + text + "\n}") : raw.slice(0, at + 1) + text + raw.slice(raw.indexOf("\n }", at) + 3));
  console.log("wrote " + ID + ": " + (bytes / 1e6).toFixed(1) + " MB, " + tiles.length + " near tiles, " + feats.length + " shapes, " + rocks.length + " rocks, " + spots.length + " places");
}
