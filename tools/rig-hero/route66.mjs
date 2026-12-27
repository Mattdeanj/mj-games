#!/usr/bin/env node
// Builds Radiator Springs (trail id k30): a small town on old Route 66 in red rock country. Not a real place, so nothing is
// fetched: every height comes from the functions in this file, written out in the form bake.py writes a surveyed trail.
//   node tools/rig-hero/route66.mjs && node tools/rig-hero/catalog.mjs
// The layout (metres; x east, z south): the old highway runs west to east across a plain and is Main Street for 600 m.
// A mesa stands north of town. Rimrock Road leaves the highway east of town, climbs a side canyon under three rock
// arches and ends on the mesa's far rim, above a deep canyon, at a motel that closed long ago. South of town a gravel
// road leads to a dirt oval on a dry lake bed. What stands on the ground (buildings, signs, the arches, the road
// surfaces) is drawn by client/games/rig-hero/js/town.js, which reads `meta.play`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sm, lin, vn, fbm, rng, png, png16 } from "./playground.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const OUT = path.join(repo, "client/games/rig-hero/data"), ID = "k30", NAME = "Radiator Springs, Route 66";
const NEAR = 128, MID = 2048, MIDRES = 8, HQ = 0.02, PACK = 24;
const DIRT = 0, ROCK = 1, SAND = 2, GRASS = 5, GRAVEL = 6, BED = 7, ASPHALT = 8;

// ---------------------------------------------------------------- the lie of the land
const B = 1500;                          // the plain the town stands on
const TOP = B + 90;                      // the mesa's first bench, the one that stands over the town
const TOP2 = B + 200;                    // its upper tier, where Rimrock Road ends: the drive is a climb of 200 m
const mix = (a, b, t) => a + (b - a) * t;
// the mesa's south rim, as a line of z for each x, and the deep canyon's axis beyond it
const rimZ = x => -400 + 70 * Math.sin(x / 310 + 1) + 40 * Math.sin(x / 120);
// the foot of the upper tier: it stands well back from the bench's rim, and comes forward in the west, where the road climbs it
const rim2Z = x => -900 + 255 * sm(-380, -620, x) + 30 * Math.sin(x / 170 + 2);
const gorgeZ = x => -1440 + 70 * Math.sin(x / 280);
const GORGE = { half: 180, depth: 165 };
// a cliff in two tiers with a bench between them: 0 at the foot of the talus, 1 on top. d is metres in from the rim.
function cliff(d) {
  if (d < -55) return 0;
  if (d < 0) return 0.26 * sm(-55, 0, d) * sm(-55, 0, d);
  if (d < 7) return 0.26 + 0.36 * (d / 7);
  if (d < 30) return 0.62 + 0.06 * (d - 7) / 23;
  if (d < 37) return 0.68 + 0.32 * (d - 30) / 7;
  return 1;
}
// buttes standing on the plain: [x, z, radius, height, seed]
const BUTTES = [[-930, -180, 150, 74, 3], [330, 760, 120, 58, 5], [980, 420, 210, 86, 7], [-760, 900, 190, 70, 9], [-1500, 500, 260, 96, 11], [1600, -200, 240, 92, 13], [1250, 1300, 300, 105, 15], [-250, 1500, 230, 84, 17]];
const plain = (x, z) => B + (fbm(x, z, 700, 3, 3) - 0.5) * 16 * sm(380, 1100, Math.hypot(x, z * 1.3));

function natural(x, z) {
  const base = plain(x, z);
  let h = base + (fbm(x, z, 34, 8, 3) - 0.5) * 0.7, cls = DIRT, veg = 0, tread = 0;
  { const n = fbm(x, z, 120, 21, 3); if (n > 0.54) cls = SAND; veg = 0.1 + 0.5 * sm(0.4, 0.7, fbm(x, z, 60, 33, 3)); }
  // the mesa
  const rag = (fbm(x, z, 90, 41, 3) - 0.5) * 60 + (vn(x / 9, z / 9, 43) - 0.5) * 3;
  let m = cliff(rimZ(x) - z + rag);
  if (m > 0) {
    // the deep canyon cut through it
    const dg = Math.abs(z - gorgeZ(x)) + (fbm(x, z, 70, 47, 3) - 0.5) * 40, k = cliff(dg - GORGE.half + 37);
    const t2 = cliff(rim2Z(x) - z + (fbm(x, z, 90, 141, 3) - 0.5) * 50);
    const top = TOP + (TOP2 - TOP) * t2 + (fbm(x, z, 260, 51, 3) - 0.5) * 8 + 36 * sm(0.55, 0.7, fbm(x, z, 900, 53, 2)) * sm(-1700, -2100, z);
    const floor = TOP - GORGE.depth + 5 * sm(0, 60, dg);
    const up = mix(floor, top, k);
    h = mix(h, up, m);
    if (m > 0.9) { cls = k < 0.02 ? (dg < 14 ? BED : SAND) : fbm(x, z, 40, 57, 2) > 0.5 ? ROCK : DIRT; veg = k > 0.98 ? 0.25 * sm(0.45, 0.7, fbm(x, z, 50, 59, 3)) : k < 0.02 ? 0.4 * sm(14, 30, dg) : 0; if (t2 > 0.05 && t2 < 0.99) { cls = t2 > 0.2 ? ROCK : DIRT; veg = 0; } }
    else { cls = DIRT; veg *= 1 - m * 3; if (veg < 0) veg = 0; }
  }
  for (const [bx, bz, br, bh, sd] of BUTTES) {
    const dx = x - bx, dz = z - bz, r = Math.hypot(dx, dz); if (r > br + 80) continue;
    const a = Math.atan2(dz, dx), edge = br * (0.78 + 0.2 * Math.sin(a * 3 + sd) + 0.1 * Math.sin(a * 7 + sd * 2)) + (fbm(x, z, 40, 60 + sd, 3) - 0.5) * 26;
    const k = cliff(edge - r), up = base + bh * k + (k >= 1 ? (fbm(x, z, 120, 70 + sd, 2) - 0.5) * 5 : 0);
    if (up > h) { h = up; if (k > 0.2) { cls = k > 0.99 ? ROCK : DIRT; veg = 0; } }
  }
  // mesas on the skyline, beyond where anyone will drive
  { const r = Math.hypot(x, z); if (r > 1700 && z > rimZ(x) - 200) h += sm(1700, 2300, r) * (95 * sm(0.52, 0.56, fbm(x, z, 1900, 81, 3)) + 60 * sm(0.58, 0.61, fbm(x, z, 1000, 83, 3))); }
  return { h, cls, veg, tread, wild: true };
}

// ---------------------------------------------------------------- roads
// A road is a line through control points, smoothed, with a point every 2 m. hw is half its width.
function line(ctrl, step = 2) {
  const P = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]], fine = [];
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, t2 = t * t, t3 = t2 * t, q = j => 0.5 * (2 * P[i][j] + (P[i + 1][j] - P[i - 1][j]) * t + (2 * P[i - 1][j] - 5 * P[i][j] + 4 * P[i + 1][j] - P[i + 2][j]) * t2 + (3 * P[i][j] - 3 * P[i + 1][j] + P[i + 2][j] - P[i - 1][j]) * t3);
    fine.push([q(0), q(1)]);
  }
  fine.push(ctrl[ctrl.length - 1]);
  const out = [fine[0]]; let acc = 0;
  for (let i = 1; i < fine.length; i++) {
    let a = fine[i - 1], b = fine[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc + l >= step) { const u = (step - acc) / l; a = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; out.push(a); l = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0; }
    acc += l;
  }
  return out;
}
const TOWN = 300;                        // Main Street runs from x = -TOWN to +TOWN along z = 0
const FRESH = [-154, 300];                // the stretch of it that was repaved
const HWY = line([[-1100, 70], [-860, 52], [-620, 18], [-440, 2], [-TOWN, 0], [-150, 0], [0, 0], [55, 0], [78, 0], [100, 9], [128, 34], [155, 39], [193, 17], [228, 0], [TOWN, 0], [382,-4], [425,-15], [520,-152], [660,-162], [780, -92], [860, -96], [905, -96]]);      // it ends at the state park's lot, under the mountains
// Rimrock Road: up the first canyon under two arches on to the bench, west along the bench past the valley view, then up
// the second canyon, under the third arch, to the top and the rim of the gorge. 3.4 km and 200 m of climbing.
const RIM = line([[380, -4], [392, -120], [372, -250], [335, -370], [300, -480], [370, -580], [490, -640], [540, -720], [480, -790], [350, -780], [180, -640], [60, -470], [-60, -432], [-250, -520], [-450, -560], [-620, -700], [-690, -880], [-640, -1040], [-480, -1130], [-280, -1120], [-100, -1140], [70, -1110], [190, -1120], [182, -1170], [156, -1218]]);
const VIEW = { x: -62, z: -400, r: 26 };  // the valley view: a gravel pull-out on the bench's rim, straight over the town
// The through route bends around the station square. The centreline continues to Stanley.
const SQUARE = line([[79, 0], [122, 0]]);
const MESA_ST = line([[0, -7], [0, -118]]);
const SPEEDWAY_RD = line([[0, 7], [2, 120], [-30, 250], [-90, 360], [-150, 432]]);
const OVAL = { x: -260, z: 520, a: 110, r: 70, hw: 9 };
const hwyHalf = x => 4.2 + 2.8 * sm(TOWN + 60, TOWN - 10, Math.abs(x));
const ROADS = [
  { id: "hwy", pts: HWY, hw: p => hwyHalf(p[0]), y: p => plain(p[0], p[1]), cls: ASPHALT },
  { id: "rim", pts: RIM, hw: () => 3.7, y: null, cls: ASPHALT },
  { id: "mesa", pts: MESA_ST, hw: () => 4, y: () => B, cls: ASPHALT },
  { id: "speedway", pts: SPEEDWAY_RD, hw: () => 3.4, y: p => plain(p[0], p[1]), cls: GRAVEL },
  { id: "square", pts: SQUARE, hw: () => 7, y: () => B, cls: ASPHALT }
];
{ // Rimrock Road's own height: the plain at the bottom, the mesa's top at the head of the canyon
  let s = 0; const S = RIM.map((p, i) => i ? (s += Math.hypot(p[0] - RIM[i - 1][0], p[1] - RIM[i - 1][1])) : 0), L = s;
  ROADS[1].S = S; ROADS[1].L = L;
  // the first canyon tops out on the bench after 1,100 m; the second climb starts where the road meets the upper tier
  let u0 = RIM.findIndex((p, i) => S[i] > 1500 && p[1] < rim2Z(p[0]) + 45); const U0 = S[u0], U1 = L - 150;
  ROADS[1].U0 = U0; ROADS[1].U1 = U1;
  ROADS[1].y = (p, i) => { const c = 0.5 * sm(300, 1100, S[i]) + 0.5 * lin(300, 1100, S[i]), c2 = 0.5 * sm(U0, U1, S[i]) + 0.5 * lin(U0, U1, S[i]); return mix(plain(p[0], p[1]), TOP, c) + (TOP2 - TOP) * c2; };
}
// the three arches over Rimrock Road: [metres up the road, half the span, height of the opening, name]
const ARCH_S = [[500, 11, 10.5, "Needle Gate"], [880, 13, 12, "The Eyebrow"], [Math.round(ROADS[1].U0 + 0.5 * (ROADS[1].U1 - ROADS[1].U0)), 12, 11, "Last Light Arch"]];
const CELL = 32, grid = new Map();
ROADS.forEach((r, ri) => {
  r.Y = r.pts.map((p, i) => r.y(p, i)); r.H = r.pts.map(p => r.hw(p));
  r.pts.forEach((p, i) => { const k = Math.floor(p[0] / CELL) + "," + Math.floor(p[1] / CELL); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(ri, i); });
});
// The nearest road to a point within 150 m: which, how far from its centre line, its height and half width there.
function roadNear(x, z, only = -1) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); let best = null, bd = 150 * 150, R = 5;
  for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
    const l = grid.get((cx + a) + "," + (cz + b)); if (!l) continue;
    for (let q = 0; q < l.length; q += 2) { if (only >= 0 && l[q] !== only) continue; const p = ROADS[l[q]].pts[l[q + 1]], d = (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z); if (d < bd) { bd = d; best = [l[q], l[q + 1]]; } }
  }
  if (!best) return null;
  const r = ROADS[best[0]], P = r.pts, i = best[1]; let d = Math.sqrt(bd), y = r.Y[i], hw = r.H[i];
  for (const j of [i - 1, i]) {          // the exact distance to the two pieces of line that meet at the nearest point
    if (j < 0 || j + 1 >= P.length) continue;
    const ax = P[j][0], az = P[j][1], ex = P[j + 1][0] - ax, ez = P[j + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), dd = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (dd <= d) { d = dd; y = r.Y[j] + (r.Y[j + 1] - r.Y[j]) * t; hw = r.H[j] + (r.H[j + 1] - r.H[j]) * t; }
  }
  return { r, ri: best[0], i, d, y, hw };
}

// ---------------------------------------------------------------- the town's lots
// Flat ground under each stop: [x0, x1, z0, z1, surface]. The buildings themselves are in town.js, placed from `SITES`.
const SITES = {
  welcome: { x: -452, z: -17, hd: 0 },
  tower: { x: -282, z: -46 },
  surplus: { x: -205, z: 36, lot: [-236, -172, 11, 62, GRAVEL] },
  theater: { x: -212, z: -20, lot: [-228, -196, -30, -11, GRAVEL] },
  tire: { x: 22, z: -12, lot: [9, 36, -30, -11, ASPHALT] },
  trading: { x: -95, z: 20, lot: [-106, -83, 11, 32, GRAVEL] },
  store: { x: -169, z: -19, lot: [-183,-155,-31,-11, GRAVEL] },
  court: { x: 134, z: 0, lot: [87,155,-23,23,ASPHALT] },
  sheriff: { x: 54, z: -19, lot: [46,62,-28,-11,GRAVEL] },
  impound: { x: 36, z: -62, lot: [9, 64, -90, -34, GRAVEL] },
  diner: { x: -35, z: 33, lot: [-65,-9,11,52,ASPHALT] },
  motel: { x: -115, z: -15, r: 36, lot: [-154,-76,-65,-11,GRAVEL] },
  garage: { x: -136, z: 22, lot: [-152,-120,11,35,GRAVEL] },
  curios: { x: -25, z: -14, lot: [-38,-10,-34,-11,GRAVEL] },
  billboard: { x: 344, z: 17 },
  lodge: { x: 0, z: 0 }                  // the closed motel on the rim: set below, from the end of Rimrock Road
};
const END = RIM[RIM.length - 1], PADR = 46;
SITES.lodge = { x: END[0] - 22, z: END[1] - 6, pad: PADR };
// Thunderhead Buttes State Park, at the east end of the highway under the mountains: a paved lot, and a gravel yard round it
const PARK = { x: 940, z: -96, pad: [900, 980, -146, -42], lot: [905, 975, -126, -66] }; PARK.y = plain(905, -96); SITES.park = { x: PARK.x, z: PARK.z, pad: PARK.pad, lot2: PARK.lot };
// The west turn of the oval runs up a wall of red rock: a quarter pipe 30 m in radius, 17 m wider than the track
const BANK = { w: 8, rad: 30, high: 15 };
const ovalD = (x, z) => Math.hypot(Math.max(Math.abs(x - OVAL.x) - OVAL.a, 0), z - OVAL.z) - OVAL.r;
// Turns three and four are the east end. The first half of it is the loose one: deep sand, sloping the wrong way.
const loose = (x, z) => sm(OVAL.x + OVAL.a - 6, OVAL.x + OVAL.a + 16, x) * sm(OVAL.z - 26, OVAL.z + 4, z);

// The ground at a point: height, surface class, how overgrown, how worn.
function ground(x, z) {
  const g = natural(x, z);
  // The talus below the balancing cap. The road skirts the north side.
  const radius = Math.hypot((x - 600) * 1.12, z - 8);
  if (radius < 188) {
    const k = sm(188, 49, radius);
    g.h = mix(g.h, B + 83 + 6 * (fbm(x, z, 21, 70, 4) - .5), k);
    if (k > .06) { g.cls = ROCK; g.veg = 0; g.wild = false; }
  }
  // --- the dirt oval on its dry lake bed
  { const d = ovalD(x, z), far = d - OVAL.hw;
    if (far < 110) {
      const y0 = plain(OVAL.x, OVAL.z) - 0.6, k = 1 - sm(40, 110, far); g.h = mix(g.h, y0 + (fbm(x, z, 20, 91, 2) - 0.5) * 0.12, k); if (far < 70) { g.veg *= sm(18, 70, far); if (g.cls === GRASS) g.cls = DIRT; }
      const lz = loose(x, z);
      if (far < 60 && g.cls !== ROCK) g.cls = SAND;                 // the lake bed is pale and bare
      if (Math.abs(d) <= OVAL.hw + 1.5) {
        const turn = sm(OVAL.a - 30, OVAL.a + 10, Math.abs(x - OVAL.x)), bank = mix(0.012, 0.075, turn) * (1 - lz) - 0.05 * lz;
        g.h = y0 + bank * (d + OVAL.hw) + lz * 0.06 * Math.sin(x * 1.9 + z * 0.7) * Math.sin(z * 1.3);
        g.cls = lz > 0.35 ? SAND : DIRT; g.tread = 1 - 0.6 * lz; g.veg = 0; g.wild = false;
      } else if (far > 0 && far < 26 && lz > 0.2) { g.h -= lz * 2.2 * sm(0, 16, far) * (1 - sm(16, 60, far)); g.cls = SAND; g.veg = Math.max(g.veg, 0.75 * lz * sm(7, 14, far)); g.wild = false; }      // off the outside of it the ground drops away into the cactus
      else {
        // a low bank of graded dirt along each edge of the track
        const e = Math.abs(d) - OVAL.hw - 1.5; if (e < 3.4) { const turn = sm(OVAL.a - 30, OVAL.a + 10, Math.abs(x - OVAL.x)), edge = y0 + (d > 0 ? mix(0.012, 0.075, turn) * 2 * OVAL.hw : 0); g.h = edge + 0.5 * Math.sin(Math.PI * e / 3.4); g.cls = DIRT; g.tread = 0.2; }
        if (d < 0 || far < 16) { g.veg = 0; g.wild = false; }
      }
      // the west turn: the track runs up on to slickrock, steeper the higher you ride, under a butte that wraps the turn
      const wk = sm(OVAL.x - OVAL.a + 15, OVAL.x - OVAL.a - 25, x), u = d + OVAL.hw;
      if (wk > 0 && u > 0 && far < 130) {
        const W = 2 * OVAL.hw + BANK.w, o = u - W; let hb;
        if (o <= 0) hb = y0 + BANK.rad - Math.sqrt(BANK.rad * BANK.rad - u * u);
        else if (o <= 7) hb = y0 + BANK.high + 8 * sm(0, 7, o);
        else hb = mix(g.h, y0 + BANK.high + 8 + (fbm(x, z, 30, 93, 3) - 0.5) * 6 * sm(7, 25, o), cliff(55 - o + (fbm(x, z, 60, 95, 3) - 0.5) * 30));
        const was = g.h; g.h = mix(g.h, hb, wk);
        if (g.h - was > 0.3 || o <= 0) { g.cls = u > 10 || o > 0 ? ROCK : DIRT; g.veg = 0; g.wild = false; g.tread = o <= 0 ? 1 : 0; }
      }
    } }
  // --- the town: level ground, and each stop's own lot
  { const kx = sm(TOWN + 90, TOWN, Math.abs(x)), kz = sm(150, 100, Math.abs(z + 8)), k = kx * kz;
    if (k > 0) { g.h = mix(g.h, B, k); g.veg *= 1 - sm(0.1, 0.7, k); if (k > 0.8 && g.cls === GRASS) g.cls = DIRT; }
    for (const id in SITES) { const L = SITES[id].lot; if (L && x >= L[0] && x <= L[1] && z >= L[2] && z <= L[3]) { g.cls = L[4]; g.tread = 1; g.veg = 0; g.h = B; g.wild = false; } }
    if (Math.abs(x) < TOWN - 6 && Math.abs(z) < 30) { g.veg = 0; g.wild = false; if (Math.abs(z) > 10.8 && g.cls !== ASPHALT && g.cls !== GRASS) { g.cls = GRAVEL; g.tread = 0.6; } }      // the pavements beside Main Street, and the lots the shops stand on
  }
  // --- the rim: a gravel yard round the closed motel, right on the edge
  { const d = Math.hypot(x - SITES.lodge.x, z - SITES.lodge.z); if (d < PADR + 30 && z > gorgeZ(x) + GORGE.half - 30) { const k = 1 - sm(PADR, PADR + 30, d); g.h = mix(g.h, TOP2, k); if (d < PADR) { g.cls = GRAVEL; g.tread = 0.8; g.veg = 0; g.wild = false; } else g.veg *= 1 - k; } }
  // --- the valley view on the bench's rim, and the state park's lot where the highway ends
  { const d = Math.hypot(x - VIEW.x, z - VIEW.z); if (d < VIEW.r + 16) { const k = 1 - sm(VIEW.r, VIEW.r + 16, d); g.h = mix(g.h, TOP, k); if (d < VIEW.r) { g.cls = GRAVEL; g.tread = 0.8; g.veg = 0; g.wild = false; } else g.veg *= 1 - k; } }
  { const [x0, x1, z0, z1] = PARK.pad, d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    if (d < 40) { const k = 1 - sm(6, 40, d); g.h = mix(g.h, PARK.y, k); g.veg *= 1 - k * 0.8; if (d < 6) { g.veg = 0; g.wild = false; g.tread = 1; g.cls = d === 0 && x <= PARK.lot[1] && z >= PARK.lot[2] && z <= PARK.lot[3] ? ASPHALT : GRAVEL; } } }
  // --- roads: level across, the ground beside them brought to meet them
  const n = roadNear(x, z);
  if (n) {
    const { r, d, y, hw } = n, canyon = r.id === "rim";
    if (d <= hw + 1.2) { g.h = y; g.cls = d <= hw + (r.cls === ASPHALT ? 0.3 : 0) ? r.cls : (r.cls === ASPHALT ? GRAVEL : g.cls); g.tread = 1; g.veg = 0; g.wild = false; }
    else if (canyon && g.h > y) {
      // the canyon Rimrock Road climbs: a rubble slope up from the road, a bench, then the wall
      const sr = r.S[n.i], pinch = Math.max(...ARCH_S.map(q => Math.exp(-Math.pow((sr - q[0]) / 26, 2)))), dn = hw + 1.2 + (d - hw - 1.2) * (1 + 3.2 * pinch) + (fbm(x, z, 26, 97, 3) - 0.5) * 22 * (1 - 0.75 * pinch) * sm(hw + 1.2, hw + 9, d),      // the walls close in where an arch spans them
      w = 0.2 * sm(hw + 1.2, 26, dn) + 0.8 * sm(40, 66, dn) * (0.82 + 0.18 * sm(66, 120, dn));
      g.h = y + (g.h - y) * w; if (d < 24) { g.veg *= sm(6, 24, d); if (d < hw + 5) { g.cls = DIRT; g.tread = 0.3; g.wild = false; } }
    } else {
      const k = 1 - sm(hw + 1.2, hw + (canyon ? 18 : 12), d); g.h = mix(g.h, y, k); if (d < hw + 5) { g.veg = 0; if (k > 0.5 && g.cls === GRASS) g.cls = DIRT; }
    }
  }
  return g;
}

// ---------------------------------------------------------------- rocks, places, the way through
const rocks = [];
{ const r = rng(6606);                  // fallen rock beside Rimrock Road, where it runs under the walls
  for (let i = 40; i < RIM.length - 30; i++) { if (r() > 0.22) continue; const a = RIM[i - 1], b = RIM[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, sd = r() < 0.5 ? -1 : 1, o = 11.4 + r() * 6, big = r();
    rocks.push([RIM[i][0] + nx * o * sd, RIM[i][1] + nz * o * sd, 0.5 + big * 1.3, 0.3 + big * 1.1]); }
  for (let i = 0; i < 40; i++) { const a = r() * 6.283, q = OVAL.r - OVAL.hw - 12 - r() * 30; rocks.push([OVAL.x + (r() - 0.5) * 2 * OVAL.a + Math.cos(a) * q * 0.3, OVAL.z + Math.sin(a) * q * 0.6, 0.4 + r() * 0.6, 0.2 + r() * 0.4]); } }

const N0 = 0, E0 = Math.PI / 2, S0 = Math.PI, W0 = -Math.PI / 2;
const at = (road, i) => { const P = road, a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return { x: P[i][0], z: P[i][1], hd: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }; };
const rimAt = s => { const S = ROADS[1].S; let i = 0; while (i < S.length - 1 && S[i] < s) i++; return i; };
// The three arches over Rimrock Road: where, which way the road runs under each, how wide and how tall.
const ARCHES = ARCH_S.map(([s, half, rise, name]) => Object.assign(at(RIM, rimAt(s)), { half, rise, name, y: ROADS[1].Y[rimAt(s)] }));
const spots = [
  { id: "limits", name: "Town limits", x: -470, z: 3.4, hd: E0, note: "Old Route 66 into Radiator Springs from the west. Follow the blacktop to the town square." },
  { id: "main", name: "Main Street", x: -58, z: 0, hd: E0, note: "Look past the blinking light toward Stanley and the mountains." },
  { id: "ramone", name: "Ramone’s House of Body Art", x: 22, z: 3, hd: S0, note: "Custom paint under the Art Deco tower." },
  { id: "curios", name: "Radiator Springs Curios", x: -25, z: -3, hd: N0, note: "Lizzie’s souvenirs and vintage pumps." },
  { id: "surplus", name: "Sarge’s Surplus", x: -205, z: 3, hd: E0, note: "Army surplus in a steel hut: crates, jerry cans and a parked half-track that has not moved since 1946." },
  { id: "tire", name: "Luigi’s Casa Della Tires", x: 21, z: -3, hd: E0, note: "Look for the Leaning Tower of Tires." },
  { id: "court", name: "Radiator Springs Courthouse", x: 102, z: 0, hd: E0, note: "Stanley guards the square beneath the round window." },
  { id: "impound", name: "Sheriff's impound yard", x: 30, z: -62, hd: E0, note: "Behind the sheriff's office on Mesa Street. Chain-link, a padlock, and whoever was speeding last night." },
  { id: "fresh", name: "The new blacktop", x: -30, z: 3.4, hd: E0, note: "Through the centre of town Main Street was torn up and laid again, black and smooth. West of it is the road as it was." },
  { id: "diner", name: "Flo’s V8 Café", x: -35, z: 17, hd: S0, note: "Pie, coffee and two grades of gasoline under the canopy." },
  { id: "motel", name: "Cozy Cone Motel", x: -115, z: -10, hd: N0, note: "Sleep in a traffic cone. Vacancy, by the look of the sign." },
  { id: "oval", name: "Dry Lake Speedway", x: OVAL.x + 40, z: OVAL.z - OVAL.r, hd: W0, note: "A dirt oval on the old lake bed, driven anticlockwise. Laps are timed from the line. Turn three is loose sand that slopes the wrong way: lift early." },
  { id: "dustpan", name: "The Dustpan (turn three)", x: OVAL.x + 20, z: OVAL.z + OVAL.r, hd: E0, note: "The loose one. Deep sand, off camber, and cactus on the outside." },
  { id: "rimrock", name: "Rimrock Road", ...(({ x, z, hd }) => ({ x, z, hd }))(at(RIM, 12)), note: "The scenic road north out of the valley: 200 m of climbing in two canyons, under three arches, to the rim." },
  ...ARCHES.map((a, k) => { const q = at(RIM, rimAt(ARCH_S[k][0] - 45)); return { id: "arch" + (k + 1), name: a.name, x: q.x, z: q.z, hd: q.hd, note: ["The first arch: a thin span over the road at the canyon's mouth.", "The second arch, low and heavy, halfway up.", "The third arch, in the upper canyon. The top is not far beyond it."][k] }; }),
  { id: "view", name: "Valley View", x: VIEW.x, z: VIEW.z - 8, hd: S0, note: "A pull-out on the rim of the first bench. The whole town is laid out below." },
  { id: "park", name: "Thunderhead Buttes State Park", x: PARK.lot[0] + 20, z: PARK.z + 8, hd: E0, note: "Where the highway ends: a lot, shade, picnic tables and a trailhead under the buttes." },
  { id: "bank", name: "The Red Wall (turns one and two)", x: OVAL.x - 30, z: OVAL.z - OVAL.r, hd: W0, note: "The west turn runs up on to red rock like half a pipe. The faster you go, the higher you ride." },
  { id: "lodge", name: "Sunset Rim Motel & Cafe", x: END[0] + 6, z: END[1] + 14, hd: N0, note: "Closed since the interstate went through. The view over Coyote Gorge is still open." }
];

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.env.OUT || path.join(OUT, ID); fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f));
  // the way through (the orange line): in from the west on the highway, down Main Street, left on to Rimrock Road, up to the rim
  const pts = []; { const j = HWY.findIndex(p => p[0] >= 366); for (let i = HWY.findIndex(p => p[0] >= -640); i < j; i++) pts.push(HWY[i]); const c = [HWY[j], [379, -1.5], RIM[4]]; for (let k = 1; k < 6; k++) { const t = k / 6; pts.push([(1 - t) * (1 - t) * c[0][0] + 2 * t * (1 - t) * c[1][0] + t * t * c[2][0], (1 - t) * (1 - t) * c[0][1] + 2 * t * (1 - t) * c[1][1] + t * t * c[2][1]]); } for (let i = 4; i < RIM.length; i++) pts.push(RIM[i]); }
  const ps = [0]; for (let i = 1; i < pts.length; i++) ps.push(ps[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  // close-up ground: every 128 m tile near something to drive on or stand beside
  const want = []; const near = (x, z, r) => want.push([x, z, r]);
  HWY.forEach((p, i) => { if (i % 8 === 0 && p[0] > -780) near(p[0], p[1], 150); }); near(PARK.x, PARK.z, 190); near(VIEW.x, VIEW.z, 120); RIM.forEach((p, i) => { if (i % 8 === 0) near(p[0], p[1], 170); }); SPEEDWAY_RD.forEach((p, i) => { if (i % 8 === 0) near(p[0], p[1], 110); });
  for (let x = -TOWN; x <= TOWN; x += 60) { near(x, -90, 110); near(x, 70, 110); }
  for (let a = 0; a < 6.283; a += 0.3) near(OVAL.x + Math.cos(a) * (OVAL.a + OVAL.r), OVAL.z + Math.sin(a) * OVAL.r * 1.1, 150);
  near(SITES.lodge.x, SITES.lodge.z, 260);
  const n1 = NEAR + 1, tiles = [];
  for (let tz = -14; tz <= 8; tz++) for (let tx = -8; tx <= 10; tx++) { const cx = (tx + 0.5) * NEAR, cz = (tz + 0.5) * NEAR; if (want.some(w => Math.hypot(Math.max(Math.abs(w[0] - cx) - NEAR / 2, 0), Math.max(Math.abs(w[1] - cz) - NEAR / 2, 0)) < w[2])) tiles.push([tx, tz]); }
  // packs in the order the way through meets them, each with the stretches of the way it is wanted for
  const sOf = ([tx, tz]) => { const cx = (tx + 0.5) * NEAR, cz = (tz + 0.5) * NEAR; let bd = 1e18, bi = 0; pts.forEach((p, i) => { const d = (p[0] - cx) * (p[0] - cx) + (p[1] - cz) * (p[1] - cz); if (d < bd) { bd = d; bi = i; } }); return ps[bi]; };
  tiles.forEach(t => t.push(sOf(t))); tiles.sort((a, b) => a[2] - b[2]);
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
        if (q.wild) { const a = g[j * n1 + Math.min(i + 1, n1 - 1)].h - g[j * n1 + Math.max(i - 1, 0)].h, b = g[Math.min(j + 1, n1 - 1) * n1 + i].h - g[Math.max(j - 1, 0) * n1 + i].h, sl = Math.hypot(a, b) / 2; if (sl > 0.55) { q.cls = ROCK; q.veg = 0; } else if (sl > 0.3) q.veg *= 0.3; }
        H[o] = Math.max(0, Math.min(65535, Math.round((q.h - base) / HQ)));
        S[o * 3] = q.cls; S[o * 3 + 1] = Math.round(q.tread * 255); S[o * 3 + 2] = Math.round(Math.max(0, Math.min(1, q.veg)) * 255);
      }
      list.push([tx, tz, base]);
    });
    const name = "near-" + String(pi / PACK).padStart(2, "0") + ".png", sname = "surf-" + String(pi / PACK).padStart(2, "0") + ".png";
    fs.writeFileSync(path.join(out, name), png16(cols * n1, rows * n1, H)); fs.writeFileSync(path.join(out, sname), png(cols * n1, rows * n1, S, 8, 2));
    packs.push({ h: name, s: sname, cols, tiles: list, s0: Math.round(part[0][2]), ss: [[0, Math.ceil(ps[ps.length - 1])]] });      // all of it is wanted from the start: town.js stands its buildings and roads on the close-up ground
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
  // the river on the floor of the gorge: a chain of long pools
  const water = []; for (let x = -1900; x <= 1900; x += 150) { const z0 = gorgeZ(x - 75), z1 = gorgeZ(x + 75); water.push({ x, z: (z0 + z1) / 2, rx: 92, rz: 9, rot: +Math.atan2(z1 - z0, 150).toFixed(4), level: TOP - GORGE.depth + 0.5 }); }
  const r1 = v => Math.round(v * 10) / 10;
  const roads = [];                     // what town.js lays a surface on: [x, z, half width, height] every 4 m, by how the surface looks
  { const r2 = v => Math.round(v * 100) / 100, cut = (id, look, ri, a, b, from = 0) => { const r = ROADS[ri]; roads.push({ id, look, p: r.pts.map((p, i) => [r1(p[0]), r1(p[1]), r2(r.H[i]), r2(r.Y[i]), i]).filter(p => (p[4] % 2 === 0 || p[4] === r.pts.length - 1) && p[4] >= from && p[0] >= a && p[0] <= b).map(p => p.slice(0, 4)) }); };
    // each old piece ends on the new one's first or last point, so no ground shows between them
    cut("west", "old", 0, -1100, FRESH[0] + 2); cut("fresh", "new", 0, FRESH[0], FRESH[1]); cut("east", "old", 0, FRESH[1] - 6, 1150); cut("rim", "old", 1, -1e9, 1e9, 2); cut("square", "new", 4, -1e9, 1e9); cut("mesa", "old", 2, -1e9, 1e9); }
  const meta = {
    id: ID, name: NAME, state: "TRK", difficulty: 1, stages: [], length: Math.round(ps[ps.length - 1]), gain: TOP2 - B, elevMin: B, elevMax: TOP2,
    origin: { lat: 35.02, lon: -110.3, utmZone: 12, e: 0, n: 0 }, biome: "slickrock", lidar: 0, pathStep: 2, path: pts.map(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)]), startHeading: +E0.toFixed(4),
    near: { size: NEAR, n: n1, q: HQ, packs }, mid: { size: MID, n: n2, res: MIDRES, q: 0.1, packs: [{ h: "mid-00.png", cols, tiles: mlist }] },
    far: { file: "far.png", x0: fx0, z0: fx0, size: fsize, n: fn, base: fbase, q: 0.1 }, color: null, water,
    obstacles: [], feats: [], rocks: rocks.map(r => [Math.round(r[0] * 10), Math.round(r[1] * 10), Math.round(r[2] * 100), Math.round(r[3] * 100)]), zones: [],
    free: true, mix: "route66",
    play: { town: true, title: "Radiator Springs", base: B, top: TOP, top2: TOP2, box: [-800, -1330, 1100, 720], main: TOWN, fresh: FRESH, roads, sites: SITES, oval: Object.assign({}, OVAL, { bank: { x: OVAL.x - OVAL.a, w: BANK.w } }), view: VIEW, arches: ARCHES.map(a => ({ x: r1(a.x), z: r1(a.z), hd: +a.hd.toFixed(3), half: a.half, rise: a.rise, y: r1(a.y), name: a.name })), gorge: { half: GORGE.half, depth: GORGE.depth }, spots: spots.map(s => Object.assign({}, s, { x: r1(s.x), z: r1(s.z), hd: +s.hd.toFixed(4) })) },
    source: { route: "Not a real place: built for this game by tools/rig-hero/route66.mjs", named: 1, note: "Radiator Springs on old Route 66: Main Street, a canyon road under three arches, a dirt oval." }
  };
  fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta));
  const bytes = fs.readdirSync(out).reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0);
  // index.json is bake.py's file: put this entry in as text, so its other lines stay byte for byte as Python wrote them
  const ip = path.join(OUT, "index.json"), entry = { id: ID, length: meta.length, gain: meta.gain, lidar: 0, bytes, lat: meta.origin.lat, lon: meta.origin.lon, biome: "slickrock", elevMax: meta.elevMax, approx: false };
  const text = JSON.stringify({ [ID]: entry }, null, 1).slice(2, -2), raw = fs.readFileSync(ip, "utf8"), ati = raw.indexOf('\n "' + ID + '": {');
  if (!process.env.OUT) fs.writeFileSync(ip, ati < 0 ? raw.replace(/\n}\s*$/, ",\n" + text + "\n}") : raw.slice(0, ati + 1) + text + raw.slice(raw.indexOf("\n }", ati) + 3));
  console.log("wrote " + ID + ": " + (bytes / 1e6).toFixed(1) + " MB, " + tiles.length + " near tiles in " + packs.length + " packs, " + rocks.length + " rocks, " + spots.length + " places, way " + meta.length + " m");
}
export { ground, spots, SITES, ROADS, OVAL, ARCHES, B, TOP };
