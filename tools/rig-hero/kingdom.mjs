#!/usr/bin/env node
// Builds the Kingdom of Rosemere (trail id p3), the princess's home: not a real place, so nothing is fetched. Every height comes from the functions here.
//   node tools/rig-hero/kingdom.mjs && node tools/rig-hero/catalog.mjs && node tools/rig-hero/relief.mjs p3
// The layout: a green valley 560 m across with hills all round. In the north a waterfall feeds a lake, and the castle stands on an island in it, with a long stone
// bridge down to the village. East of the village: the tournament field, and the steeplechase south of it. West: a windmill and a maze of roses. South-west: the
// fairy wood. North-east: the dragon's mountain, with a rock trail that winds up it, which is the kingdom's hard crawl.
// What stands and lives there is client/games/rig-hero/js/kingdom.js, which reads `meta.play`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sm, lin, vn, fbm, ridged, rng } from "./playground.mjs";
import { smooth, segD, writeGround, walk, writeMeta } from "./made-place.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const OUT = path.join(repo, "client/games/rig-hero/data"), ID = "p3";
const DIRT = 0, ROCK = 1, SAND = 2, GRASS = 5, GRAVEL = 6, BED = 7, PAVED = 8;

// ---------------------------------------------------------------- the layout (metres; x east, z south)
const L = 200, B = L + 2.6;                                   // the lake's level, and the valley's floor
const POOL = { x: 0, z: -274, r: 33, d: 6 };                  // under the waterfall (js/habitat.js draws the falls where the hills are notched at x = 0)
const MERE = { x: 0, z: -150, rx: 122, rz: 92, d: 5.5 };      // the lake
const RIVER = [[0, -258, 13], [0, -236, 14], [0, -215, 18]];
const CASTLE = { x: 0, z: -150, half: 46, top: L + 11 };       // the island's flat top; the walls stand 36 m out from its middle
const BRIDGE = { z0: -48, z1: -106, half: 6.5 };               // from the village up to the gate
const SQUARE = { x: 0, z: 34, r: 25 };
const LISTS = { x: 166, z: 30, hx: 47, hz: 25 };               // the tournament field
const CHASE = { x: 148, z: 128, rx: 62, rz: 34 };              // the steeplechase, once round
const MAZE = { x: -158, z: 92, n: 7, cell: 7.6 };
const MILL = { x: -188, z: -24, r: 34, h: 7 };
const GLADE = { x: -64, z: 206, r: 15 };                       // the fairy ring
const TOWER = { x: -110, z: 222, r: 9, door: -1.385, rise: 7, turns: 5 };      // the Nightingale Tower, deep in the wood: how wide inside, which way its door looks (atan2(z, x)), and how far a turn of the way up climbs, and how many
const MOUNT = { x: 200, z: -140, r: 82, h: 46, top: 17 };     // the dragon's mountain, and the hollow on top of it
// The way up the mountain: from the south foot, round the west side over the lake, and round again. [turn, radius, height over the floor]
const climbPts = []; for (let i = 0; i <= 44; i++) { const k = i / 44, a = Math.PI * (0.56 + 2.34 * k), r = 74 - 52 * Math.pow(k, 0.92); climbPts.push([MOUNT.x + Math.cos(a) * r, MOUNT.z + Math.sin(a) * r, MOUNT.h * sm(-0.04, 1.02, k) * 0.35 + MOUNT.h * 0.65 * k]); }
const climb = smooth(climbPts, false, 3);
// The bridle path: once round the whole kingdom, closed. It starts at the foot of the bridge.
const RING = [[0, -36], [-44, -42], [-104, -44], [-146, -66], [-196, -64], [-226, -26], [-214, 30], [-212, 96], [-196, 152], [-152, 184], [-104, 190], [-64, 228], [-10, 236], [46, 214], [96, 190], [150, 184], [206, 158], [226, 104], [232, 46], [214, -6], [166, -30], [112, -40], [60, -34]];
const ring = smooth(RING, true, 3);
const LANES = [[[0, -36], [0, 34], [0, 92], [-14, 150], [-10, 236]], [[0, 34], [60, 34], [112, 28]], [[0, 34], [-60, 40], [-122, 64]], [[112, 28], [104, 62], [148, 90]], [[-30, 120], [-58, 158], [-64, 204]], [[-122, 64], [-126, 92]], [[-60, 40], [-120, 8], [-164, -18]], [[-104, 190], [-106, 202], [-108.6, 214.5]], [[196, -36], [188, -58], [climbPts[0][0], climbPts[0][1]]]].map(l => smooth(l, false, 4));

const ell = (E, x, z) => Math.hypot((x - E.x) / E.rx, (z - E.z) / E.rz);
const wallR = t => 290 + 15 * Math.sin(3 * t + 1) + 8 * Math.sin(7 * t + 2) + 5 * Math.sin(13 * t);
const lineD = (P, x, z, reach = 30) => { let d = 1e9, at = 0, k = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1]; if (Math.abs(a[0] - x) > reach || Math.abs(a[1] - z) > reach) continue; const [q, t] = segD(x, z, a, P[i]); if (q < d) { d = q; at = i - 1 + t; k = t; } } void k; return [d, at]; };
const closed = [...ring, ring[0]];
function laneD(x, z) { let d = lineD(closed, x, z)[0]; for (const l of LANES) d = Math.min(d, lineD(l, x, z)[0]); return d; }
const inMaze = (x, z, pad = 0) => Math.max(Math.abs(x - MAZE.x), Math.abs(z - MAZE.z)) < MAZE.n * MAZE.cell / 2 + pad;
// No trees here: the places to go, and room for the camera behind them
const clearings = [[0, -40, 24], [SQUARE.x, SQUARE.z, 66], [0, 100, 20], [MILL.x, MILL.z, 42], [GLADE.x, GLADE.z, GLADE.r + 8], [-64, 176, 12], [148, 86, 20], [96, 100, 18], [-112, 92, 24], [176, -46, 22], [-150, -44, 34], [-10, 236, 14], [232, 46, 14], [-196, 152, 12], [70, -44, 20], [-206, 200, 12], [60, 236, 12], [TOWER.x, TOWER.z, 17], [-106, 204, 9]];

// The ground at a point: height, surface class, how wooded, how worn.
function ground(x, z) {
  const r = Math.hypot(x, z), th = Math.atan2(z, x), d = r - wallR(th);
  let h = B + (fbm(x, z, 80, 21) - 0.5) * 4.2 + 0.5, cls = GRASS, veg = 0, tread = 0;
  const wood = sm(70, 20, Math.hypot((x + 76) / 1.5, z - 196)) * 0.5;                   // the fairy wood is the thickest
  veg = sm(0.52 - wood, 0.64 - wood, fbm(x, z, 54, 87)) * 0.95;
  veg = Math.max(veg, sm(-30, -10, d) * 0.9 * sm(0.28, 0.48, fbm(x, z, 40, 88)));
  // --- the hills round it: steep and green, a belt of crags, then mountains far off
  if (d > -16) {
    const crag = ridged(x, z, 70, 35), up = sm(0, 64, d), fall = sm(30, 12, Math.abs(x)) * (z < 0 ? 1 : 0);
    h += 62 * (up * (1 - fall) + sm(0, 8, d) * fall) * (0.78 + 0.34 * crag) + sm(40, 170, d) * (20 + 56 * ridged(x, z, 280, 31)) - sm(160, 900, d) * 120 + sm(700, 4200, d) * 620 * Math.pow(ridged(x, z, 3100, 43), 1.6) + 3 * sm(-16, 4, d);
    if (Math.abs(x) < 56 && z < -285) h = Math.min(h, L + 42 - 0.03 * (z + 300) + 0.33 * Math.max(0, Math.abs(x) - 6) + 3 * (fbm(x, z, 9, 7) - 0.5) * sm(6, 12, Math.abs(x)));      // where the river comes over
    if (d > 4) { const steep = up > 0.12 && up < 0.9 && crag > 0.52; cls = steep || fall > 0.3 ? ROCK : GRASS; veg = steep || fall > 0.1 ? 0 : Math.max(veg, 0.86); }
  }
  for (const s of clearings) { const q = Math.hypot(x - s[0], z - s[1]); veg *= sm(s[2] - 3, s[2] + 5, q); }
  // --- the windmill's hill
  { const q = Math.hypot(x - MILL.x, z - MILL.z) / MILL.r; if (q < 1) h += MILL.h * sm(1, 0.22, q); }
  // --- the tournament field, the steeplechase's lawn, the maze: level ground
  const level = (k, y) => { h = h * (1 - k) + y * k; };
  { const k = sm(LISTS.hx + 26, LISTS.hx + 10, Math.abs(x - LISTS.x)) * sm(LISTS.hz + 24, LISTS.hz + 11, Math.abs(z - LISTS.z)); if (k > 0) { level(k, B + 0.5); veg *= 1 - k; const e = Math.max(Math.abs(x - LISTS.x) - LISTS.hx, Math.abs(z - LISTS.z) - LISTS.hz) + (vn(x / 4, z / 4, 71) - 0.5); if (e < 0) { cls = DIRT; tread = 0.5; } } }
  { const q = ell(CHASE, x, z), k = sm(1.45, 1.22, q); if (k > 0) { level(k * 0.85, B + 0.5 + 0.9 * Math.sin(x * 0.05) * Math.sin(z * 0.06)); veg *= 1 - k; } }
  { const e = Math.max(Math.abs(x - MAZE.x), Math.abs(z - MAZE.z)) - MAZE.n * MAZE.cell / 2, k = sm(14, 5, e); if (k > 0) { level(k, B + 0.6); veg = 0; if (e < 1) { cls = GRAVEL; tread = 0.3; } } }
  // --- the village stands level
  { const q = Math.hypot(x - SQUARE.x, (z - SQUARE.z) * 0.82), k = sm(86, 54, q); if (k > 0) level(k, B + 0.6); }
  // --- the fairy ring
  { const q = Math.hypot(x - GLADE.x, z - GLADE.z); if (q < GLADE.r + 5) { level(sm(GLADE.r + 5, GLADE.r - 2, q), B + 0.9); cls = GRASS; } }
  // --- the tower in the wood stands on a level lawn
  { const q = Math.hypot(x - TOWER.x, z - TOWER.z), k = sm(27, 16, q); if (k > 0) { level(k, B + 0.9); if (q < 17) cls = q < 9.9 ? PAVED : GRASS; } }
  // --- the dragon's mountain, its trail cut into it, and the hollow on top
  { const mx = x - MOUNT.x, mz = z - MOUNT.z, q = Math.hypot(mx, mz), rr = MOUNT.r * (0.94 + 0.16 * fbm(x, z, 30, 61));
    if (q < MOUNT.r + 14) {
      const k = Math.max(0, 1 - q / rr), rise = MOUNT.h * Math.min(1, 1.28 * Math.pow(k, 0.92)) * (1 + 0.1 * (ridged(x, z, 24, 63) - 0.5)) + 3.4 * sm(0, 0.3, k) * (ridged(x, z, 13, 64) - 0.4);
      if (k > 0) { h = Math.max(h, B + rise); if (rise > 3) { cls = ROCK; veg = 0; } else veg *= 0.4; }
      { const t = sm(MOUNT.top + 5, MOUNT.top - 2, q); if (t > 0) { level(t, B + MOUNT.h - 0.5 + 0.5 * fbm(x, z, 8, 65)); cls = q < MOUNT.top - 3 ? DIRT : ROCK; veg = 0; tread = 0.2; } }
      const [cd, at] = lineD(climb, x, z); if (cd < 13) { const i = Math.min(climb.length - 2, Math.floor(at)), f = at - i, y = B + climb[i][2] + (climb[i + 1][2] - climb[i][2]) * f - 0.35, c = sm(9.5, 4.6, cd); level(c, y); if (cd < 7.5) { veg = 0; if (cd < 5 + vn(x / 3, z / 3, 66) * 1.6) { cls = at < 9 || at > climb.length - 9 ? DIRT : fbm(x, z, 11, 67) > 0.5 ? ROCK : DIRT; tread = cd < 3.4 ? 0.55 : 0.15; } } }
    } }
  // --- the lanes
  { const q = laneD(x, z) + (vn(x / 5, z / 5, 62) - 0.5) * 1.1, dry = Math.hypot(x - MOUNT.x, z - MOUNT.z) > MOUNT.r - 14 || z > MOUNT.z + 60; if (q < 7 && dry && !inMaze(x, z, 1)) { veg = 0; if (q < 3.3 && cls !== ROCK) { cls = GRAVEL; tread = 0.75 * sm(3.4, 1.6, q); } h -= 0.12 * sm(4.4, 2, q); } else if (q < 11) veg *= sm(6, 11, q); }
  // --- the square and the street up to the bridge are cobbled
  { const q = Math.hypot(x - SQUARE.x, z - SQUARE.z); if (q < SQUARE.r || Math.abs(x) < 4.4 && z < SQUARE.z && z > -60) { cls = PAVED; veg = 0; tread = 0; } }
  // --- water: the pool, the river, the lake. Anything below L is under it.
  const wet = (k, bed) => { h = Math.min(h, h * (1 - k) + bed * k); };
  { const q = Math.hypot(x - POOL.x, z - POOL.z) / POOL.r; if (q < 1.35) { const n = sm(POOL.z + 4, POOL.z - 14, z); wet(1 - sm(0.45 + 0.5 * n, 1.25 - 0.17 * n, q), L - POOL.d * (1 - sm(0.1, 1.05, q)) - 0.3); veg *= sm(1.15, 1.35, q); } }
  { let e = 9; for (let i = 1; i < RIVER.length; i++) { const [q, t] = segD(x, z, RIVER[i - 1], RIVER[i]); e = Math.min(e, q / (RIVER[i - 1][2] + (RIVER[i][2] - RIVER[i - 1][2]) * t)); } if (e < 2.1) { wet(1 - sm(0.95, 1.9, e), L - 2.9 * (1 - sm(0.3, 1.05, e)) - 0.02); veg *= sm(1.3, 1.9, e); } }
  { const e = ell(MERE, x, z) + (fbm(x, z, 46, 55) - 0.5) * 0.14; if (e < 1.35) { wet(1 - sm(0.86, 1.22, e), L - MERE.d * (1 - sm(0.45, 0.98, e)) - 0.05); veg *= sm(1.1, 1.35, e); } }
  if (d < 6) { if (h < L - 0.05) { cls = h < L - 1.6 ? BED : SAND; veg = 0; tread = 0; } else if (h < L + 0.8 && cls !== PAVED) { cls = cls === ROCK ? cls : SAND; veg = 0; } }
  // --- the castle's island: a crag with its top cut flat, and cobbles inside the walls
  { const ax = Math.abs(x - CASTLE.x), az = Math.abs(z - CASTLE.z), q = Math.pow(Math.pow(ax, 5) + Math.pow(az, 5), 0.2) + (fbm(x, z, 11, 91) - 0.5) * 5 * sm(40, 46, Math.max(ax, az)), e = q - CASTLE.half; if (e < 16) { const k = sm(13, -1, e), y = CASTLE.top - 1.2 * sm(-4, 0, e); const was = h; h = Math.max(h, L - MERE.d + (y - L + MERE.d) * (k * (0.72 + 0.28 * sm(0.3, 0.7, fbm(x, z, 9, 92))) * (1 - sm(0.985, 1, k)) + sm(0.985, 1, k))); if (h > was + 0.01) { cls = h < L - 0.2 ? BED : ROCK; veg = 0; tread = 0; } if (ax < 35.5 && az < 35.5) cls = PAVED; else if (e < -2) cls = GRASS; } }
  // --- the bridge: solid ground under a stone bridge, straight up from the village to the gate
  { const ax = Math.abs(x); if (ax < BRIDGE.half + 1 && z < BRIDGE.z0 + 8 && z > BRIDGE.z1 - 8) { const y0 = B + 0.6, t = lin(BRIDGE.z0, BRIDGE.z1, z), y = y0 + (CASTLE.top - y0) * (t * 0.86 + 0.14 * sm(0, 1, t)); if (ax <= BRIDGE.half) { h = z > BRIDGE.z0 ? h * sm(BRIDGE.z0, BRIDGE.z0 + 8, z) + y0 * (1 - sm(BRIDGE.z0, BRIDGE.z0 + 8, z)) : Math.max(h, y); cls = PAVED; veg = 0; tread = 0; } } }
  return { h, cls, veg, tread };
}

// ---------------------------------------------------------------- the climb: where the four obstacles stand on it
const feats = [], rocks = [], R = rng(7719), at = k => { const f = k * (climb.length - 1), i = Math.min(climb.length - 2, Math.floor(f)), t = f - i, a = climb[i], b = climb[i + 1]; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
const climbLen = climb.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - climb[i][0], q[1] - climb[i][1]), 0), K = m => m / climbLen;
const F = (t, k, ...p) => { const q = at(k); feats.push([t, +q.x.toFixed(1), +q.z.toFixed(1), +q.a.toFixed(4), ...p]); };
const STAIR = 0.14, TEETH = 0.34, LEAN = 0.54, TAIL = 0.74;
for (let j = 0; j < 5; j++) F("L", STAIR + K(j * 5.4), [0.42, 0.5, 0.46, 0.56, 0.5][j], 3.2, 3.4, (j % 2 ? -1 : 1) * 0.5, 410 + j * 13);
for (let i = 0; i < 64; i++) { const q = at(TEETH + K(R() * 24)), o = (R() - 0.5) * 8.4, big = R(); rocks.push([q.x - Math.sin(q.a) * o, q.z + Math.cos(q.a) * o, 0.5 + big * 0.6, 0.24 + big * 0.42]); }
F("S", LEAN + K(11), 1.15, 3.1, 22, -1); F("L", LEAN + K(25), 0.52, 3.2, 4, 0.3, 733);
F("T", TAIL + K(11), 0.78, 3.2, 20); F("L", TAIL + K(26), 0.66, 3.2, 4, -0.5, 871);
// rocks round the lake, under the falls, on the mountain's foot, and the fairy ring has none
const loose = []; const put = (x, z, r, h) => loose.push([x, z, r, h]);
for (let i = 0; i < 40; i++) { const a = R() * 6.283, q = 0.75 + R() * 0.5; put(POOL.x + Math.cos(a) * q * POOL.r, POOL.z + Math.sin(a) * q * POOL.r, 0.7 + R() * 1.3, 0.5 + R() * 1.1); }
for (let i = 0; i < 60; i++) { const a = R() * 6.283, q = 1.06 + R() * 0.14; put(MERE.x + Math.cos(a) * q * MERE.rx, MERE.z + Math.sin(a) * q * MERE.rz, 0.5 + R() * 1.0, 0.3 + R() * 0.8); }
for (let i = 0; i < 70; i++) { const a = R() * 6.283, q = MOUNT.r * (0.3 + R() * 0.78); put(MOUNT.x + Math.cos(a) * q, MOUNT.z + Math.sin(a) * q, 0.6 + R() * 1.3, 0.5 + R() * 1.2); }
const clearOf = q => laneD(q[0], q[1]) > 6 && lineD(climb, q[0], q[1])[0] > 5.5 && !(Math.abs(q[0]) < 9 && q[1] > -112 && q[1] < -40) && Math.hypot(q[0] - MOUNT.x, q[1] - MOUNT.z) > MOUNT.top + 2;
const kept = [...rocks, ...loose.filter(clearOf)];

// ---------------------------------------------------------------- places to go. hd: 0 north, a quarter turn east. One with an end (ex, ez) is an obstacle.
const N0 = 0, E0 = Math.PI / 2, S0 = Math.PI, W0 = -Math.PI / 2, hdAt = (P, i) => { const a = P[i], b = P[Math.min(P.length - 1, i + 2)]; return Math.atan2(b[0] - a[0], -(b[1] - a[1])); };
const ob = (id, name, k, m, rating, note) => { const a = at(k - K(9)), b = at(k + K(m)); return { id, name, rating, x: +a.x.toFixed(1), z: +a.z.toFixed(1), hd: Math.atan2(Math.cos(a.a), -Math.sin(a.a)), ex: +b.x.toFixed(1), ez: +b.z.toFixed(1), note }; };
const spots = [
  { id: "bridge", name: "The long bridge", x: 0, z: -34, hd: N0, note: "The castle is straight ahead, over the lake. The gate is always open." },
  { id: "castle", name: "Castle Rosemere", x: 0, z: -128, hd: N0, note: "The courtyard, inside the walls. The great doors open for you: ride straight in. Come back at night, when every window is lit." },
  { id: "throne", name: "The throne room", x: 0, z: -164.5, hd: N0, inside: 1, note: "The middle throne is yours. The ballroom is through the arch on the left, the feast on the right." },
  { id: "ball", name: "The ballroom", x: -19.3, z: -162.5, hd: N0, inside: 1, note: "The music starts when you come in. Twice round the floor is a waltz." },
  { id: "room", name: "The princess's bedroom", x: 19.4, z: -171, hd: -0.72, inside: 2, note: "At the top of the stair, in a round tower of its own. The south door leads out onto the roof." },
  { id: "village", name: "Rosemere village", x: 0, z: 62, hd: N0, note: "The market square, its fountain and the chapel. Mind the people: they will step out of your way." },
  { id: "joust", name: "The joust", x: LISTS.x - LISTS.hx - 4, z: LISTS.z - 12, hd: E0, note: "Knock down all twelve straw knights against the clock. The princess's stars do it from a distance." },
  { id: "chase", name: "The steeplechase", x: CHASE.x - CHASE.rx, z: CHASE.z + 14, hd: N0, note: "Ten fences, once round. Jump as you reach each one: a fence you knock down costs two seconds." },
  { id: "gallop", name: "Queen's Gallop", x: -44, z: -42, hd: W0, note: "The bridle path, once round the whole kingdom, against the clock." },
  { id: "mill", name: "The windmill", x: MILL.x + 24, z: MILL.z + 8, hd: W0, note: "On its own hill over the meadows. Deer graze below it." },
  { id: "maze", name: "The rose maze", x: MAZE.x + MAZE.n * MAZE.cell / 2 + 7, z: MAZE.z, hd: W0, note: "Find the golden rose in the middle. The hedges are too tall to jump, and they do not give." },
  { id: "fairy", name: "The fairy ring", x: GLADE.x + 2, z: GLADE.z + 24, hd: N0, note: "A ring of toadstools in the deep wood. Go round inside it three times and see what happens. They glow at night." },
  { id: "tower", name: "The Nightingale Tower", x: +(TOWER.x + Math.cos(TOWER.door) * 17).toFixed(1), z: +(TOWER.z + Math.sin(TOWER.door) * 17).toFixed(1), hd: Math.atan2(-Math.cos(TOWER.door), Math.sin(TOWER.door)), note: "The tallest tower in the kingdom, alone in the wood. The way up winds five times round the inside, and something sings at the top." },
  { id: "climb", name: "Dragonback", x: +climb[0][0].toFixed(1), z: +climb[0][1].toFixed(1), hd: hdAt(climb, 0), note: "The rock trail up the mountain: four obstacles, and something asleep at the top. Air down first." },
  ob("stair", "The Giant's Stair", STAIR, 27, 3, "Five ledges, one after another. Keep it slow and let the tires climb."),
  ob("teeth", "The Dragon's Teeth", TEETH, 31, 3, "Boulders from side to side. Pick a line and keep the diffs off them."),
  ob("lean", "The Leaning Stone", LEAN, 33, 4, "A slab that tips you toward the lake, and a ledge while you are still leaning."),
  ob("tail", "The Dragon's Tail", TAIL, 34, 4, "Humps and holes that lift a wheel at a time, then the tallest ledge on the mountain."),
  { id: "dragon", name: "The dragon's hollow", x: +at(0.975).x.toFixed(1), z: +at(0.975).z.toFixed(1), hd: Math.atan2(MOUNT.x - at(0.975).x, -(MOUNT.z - at(0.975).z)), note: "Old Bramblewing sleeps on a heap of gold. Go close and it wakes. It means no harm." }
];
// Runs against the clock: a line of gates to go through in turn. `quick`: seconds for the challenge.
const every = (P, m) => { const o = []; let run = 0; for (let i = 1; i < P.length; i++) { run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (run >= m) { run = 0; o.push([Math.round(P[i][0]), Math.round(P[i][1])]); } } return o; };
const fromStart = (() => { let b = 0, bd = 1e9; ring.forEach((q, i) => { const d = Math.hypot(q[0] + 44, q[1] + 42); if (d < bd) { bd = d; b = i; } }); return [...ring.slice(b), ...ring.slice(0, b + 1)]; })();
const fences = Array.from({ length: 10 }, (_, i) => { const a = Math.PI + 0.5 + i * (2 * Math.PI - 0.62) / 9.4, x = CHASE.x + Math.cos(a) * CHASE.rx, z = CHASE.z + Math.sin(a) * CHASE.rz; return [+x.toFixed(1), +z.toFixed(1), +Math.atan2(-Math.sin(a) * CHASE.rx, -Math.cos(a) * CHASE.rz).toFixed(3)]; });      // x, z, the way over it
const knights = []; for (let i = 0; i < 6; i++) { knights.push([LISTS.x - 35 + i * 14, LISTS.z - 12 + (i % 2 ? 3.4 : -3.4)], [LISTS.x + 35 - i * 14, LISTS.z + 12 + (i % 2 ? 3.4 : -3.4)]); }
// The maze: cut by a wandering walk, always the same one, with the way in on the east and the rose in the middle. A few more gaps, so there is no long way back.
const maze = (() => {
  const n = MAZE.n, open = new Set(), S = rng(3021), seen = new Set(["3,3"]), st = [[3, 3]], key = (a, b) => a[0] < b[0] || a[1] < b[1] ? a + "|" + b : b + "|" + a;
  while (st.length) { const c = st[st.length - 1], o = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [c[0] + d[0], c[1] + d[1]]).filter(q => q[0] >= 0 && q[1] >= 0 && q[0] < n && q[1] < n && !seen.has(q + "")); if (!o.length || c[0] === 3 && c[1] === 3 && seen.size > 1) { st.pop(); continue; } const q = o[S() * o.length | 0]; seen.add(q + ""); open.add(key(c, q)); st.push(q); }
  for (let i = 0; i < 2; i++) { const a = [S() * (n - 1) | 0, S() * n | 0]; if (Math.abs(a[0] - 3) < 2 && a[1] === 3) continue; open.add(key(a, [a[0] + 1, a[1]])); }
  const walls = [], x0 = MAZE.x - n * MAZE.cell / 2, z0 = MAZE.z - n * MAZE.cell / 2, c = MAZE.cell, P = q => +q.toFixed(1);
  for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) { if (i === n && j === 3) continue; if (i === 0 || i === n || !open.has(key([i - 1, j], [i, j]))) walls.push([P(x0 + i * c), P(z0 + (j + 0.5) * c), 1]); if (i === 0 || i === n || !open.has(key([j, i - 1], [j, i]))) walls.push([P(x0 + (j + 0.5) * c), P(z0 + i * c), 0]); }      // x, z of its middle, and 1 for one that runs north to south
  // the way through, for the test's driver
  const from = [n - 1, 3], prev = { [from + ""]: null }, q = [from]; while (q.length) { const a = q.shift(); for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = [a[0] + d[0], a[1] + d[1]]; if (b[0] < 0 || b[1] < 0 || b[0] >= n || b[1] >= n || b + "" in prev || !open.has(key(a, b))) continue; prev[b + ""] = a; q.push(b); } }
  const way = []; for (let a = [3, 3]; a; a = prev[a + ""]) way.unshift([P(x0 + (a[0] + 0.5) * c), P(z0 + (a[1] + 0.5) * c)]);
  return { walls, way, reached: Object.keys(prev).length };
})();
const runs = [
  { id: "gallop", name: "Queen's Gallop", quick: 90, r: 8, gates: every(fromStart, 52) },
  { id: "joust", name: "The joust", quick: 40, smash: true, gates: knights },
  { id: "chase", name: "The steeplechase", quick: 45, jump: true, r: 5.5, gates: fences.map(f => [f[0], f[1]]) },
  { id: "maze", name: "The rose maze", quick: 50, r: 3.6, hide: true, gates: [[MAZE.x, MAZE.z]] },
  { id: "climb", name: "Dragonback", quick: 240, r: 6, gates: [...every(climb, 36).slice(0, -1), [Math.round(at(0.975).x), Math.round(at(0.975).z)]] }
];
// Eight fallen stars to find
const stars = [[30, -124, "inside the castle walls"], [-MERE.rx - 14, -148, "on the lake's west shore"], [MILL.x - 18, MILL.z - 6, "behind the windmill"], [-206, 200, "in the deep of the wood"], [60, 238, "under the south hills"], [LISTS.x + LISTS.hx + 9, LISTS.z + 21, "by the tournament tents"], [-46, 80, "behind the chapel"], [MOUNT.x + 8, MOUNT.z + 11, "beside the dragon"]].map(s => [+s[0].toFixed(1), +s[1].toFixed(1), s[2]]);

export { ground, L, B, spots, runs, stars, maze, climb };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // (the way sets out up the street, so that you start with the castle ahead of you, and then turns onto the road round the valley)
  const out = process.env.OUT || path.join(OUT, ID), land = writeGround(out, ground, 36), round = [...smooth(RING, true, 0.25), ring[0]], { pts, len } = walk([...smooth([[0, 4], [0, -12], [-1.5, -25], [-8, -35], round[84]], false, 0.25), ...round.slice(85)]);
  const meta = {
    id: ID, name: "The Kingdom of Rosemere", state: "TRK", difficulty: 4, stages: [], length: Math.round(len), gain: 0, elevMin: Math.round(L - MERE.d), elevMax: Math.round(B + MOUNT.h),
    origin: { lat: 47.2, lon: 13.1, utmZone: 33, e: 0, n: 0 }, biome: "forest", lidar: 0, pathStep: 2, path: pts, startHeading: N0,
    near: land.near, mid: land.mid, far: land.far, color: null,
    water: [{ x: 0, z: 0, rx: 300, rz: 300, rot: 0, level: L, lay: true }],
    obstacles: [], feats, rocks: kept.map(r => [Math.round(r[0] * 10), Math.round(r[1] * 10), Math.round(r[2] * 100), Math.round(r[3] * 100)]), zones: [], free: true,
    play: { habitat: true, kingdom: true, title: "Rosemere", base: B, level: L, box: [-330, -330, 330, 330], river: RIVER, pool: POOL, lagoon: MERE, castle: CASTLE, bridge: BRIDGE, square: SQUARE, lists: LISTS, mill: MILL, glade: GLADE, tower: TOWER, mount: MOUNT, maze: { ...MAZE, walls: maze.walls }, fences, runs, smash: knights.map(k => [k[0], k[1], 0, 1]), stars,
      spots: spots.map(s => Object.assign({}, s, { hd: +s.hd.toFixed(4) })) },
    source: { route: "Not a real place: built for this game by tools/rig-hero/kingdom.mjs", named: 1, note: "The princess's home: a castle on a lake, a village, a tournament field, a maze, a fairy wood and a dragon's mountain." }
  };
  const bytes = writeMeta(out, meta, !process.env.OUT);
  console.log("wrote " + ID + ": " + (bytes / 1e6).toFixed(2) + " MB, " + land.tiles + " near tiles, " + kept.length + " rocks, " + spots.length + " places; once round " + Math.round(len) + " m, the climb " + Math.round(climbLen) + " m, maze cells reached " + maze.reached + "/49, way " + maze.way.length);
  for (const s of [...spots, ...stars.map(n => ({ name: "star " + n[2], x: n[0], z: n[1] }))]) { const g = ground(s.x, s.z); if (g.h < L + 0.3 || g.veg > 0.4) console.log("  look at " + s.name + ": " + (g.h - L).toFixed(1) + " m over the water, woods " + g.veg.toFixed(2)); }
}
