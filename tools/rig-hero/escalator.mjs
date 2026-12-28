// The Escalator and Tip-Over Challenge of Hell's Revenge, where they really are:  node tools/rig-hero/escalator.mjs
// (once, after hot-tubs.mjs, on data/t34/meta.json). Then rate them:
//   ONLY="The Escalator=4;Tip-Over Challenge=4" node tools/rig-hero/obstacles-grade.mjs t34
// and count the new length: data/index.json, then node tools/rig-hero/catalog.mjs
//
// Both are mapped by name as side tracks of the trail (© OpenStreetMap contributors, ODbL; read 2026-12-28: way 935565490,
// "Escalator", and way 935565492, "Tipover Challenge"), and the ground beside our line was surveyed with it. The Escalator is a
// V-shaped notch that climbs 13 m, with two steps and a hole over each, just as its drivers tell it; ours was a made-up notch on
// a gentle slope half a mile farther on. So the made-up ones go, and the line takes the real ones. See docs/rig-hero.md.
//
// The Escalator is a loop: up the notch from the trail, over the top, and back down to the trail 190 m before the place it left.
// The line then drives those 190 m again, as everybody does who climbs it. `meta.rounds` says where that is, for a rig that
// drives straight on instead (World.stayOnPath).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { World } from "../../client/games/rig-hero/js/world.js";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/data/t34/meta.json");
const text = fs.readFileSync(FILE, "utf8"), meta = JSON.parse(text), st = meta.pathStep;
if (!meta.tubs) throw new Error("run hot-tubs.mjs first: the metres below count its detours");
if (meta.rounds) throw new Error("this trail has them already: run this on a fresh bake");
if (meta.shelf || meta.ease) throw new Error("shelf and ease count path points: run this before shelves.mjs and ease.mjs");

const LEAVE = 7180, BACK = 7012, TIP = [7544, 7768];      // where the line leaves the trail for the Escalator, where it comes back to it, and the ends of the Tip-Over detour
// up the bed of the notch (its lowest line in the survey), over the top, down the easy side as the map has it
const UP = JSON.parse(process.env.UP || "null") || [[-1516, -1541.5], [-1527, -1545], [-1534.5, -1552.5], [-1539.5, -1562], [-1546, -1570], [-1552, -1574], [-1557, -1578.6], [-1561, -1583.5], [-1564.5, -1588], [-1569, -1592.3], [-1574, -1596.6], [-1579, -1602], [-1582.5, -1609], [-1580, -1618], [-1572.7, -1623.5], [-1560.5, -1624.3], [-1540, -1620.2], [-1520, -1613.8], [-1493, -1613.5], [-1475, -1620.6], [-1457.8, -1628.2], [-1446, -1630.5], [-1440, -1637], [-1435, -1648], [-1426, -1655], [-1415, -1657.5], [-1404, -1652], [-1395.5, -1642]];
// along the slope of the upper step, 2 to 6 m uphill of the map's rough line, where the survey leans a rig 36 degrees
const ACROSS = JSON.parse(process.env.ACROSS || "null") || [[-1619, -1249], [-1624, -1246], [-1631, -1244.8], [-1637.5, -1245], [-1644, -1246.8], [-1651, -1248.3], [-1660.5, -1248], [-1675, -1251], [-1687.5, -1253.9], [-1699.7, -1254.4], [-1709, -1249.5]];

const sums = P => { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return s; };
const P0 = meta.path.map(p => [p[0] / 10, p[1] / 10]), S0 = sums(P0), idx = s => { let i = 0; while (S0[i] < s) i++; return i; };
// a smooth curve (centripetal Catmull-Rom) through the points, a point every `st` metres, without its two ends
const curve = pts => {
  const out = [], lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 1; i + 2 < pts.length; i++) {
    const [a, b, c, d] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]], k = (p, q) => Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1])), t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d);
    for (let q = 0; q < 40; q++) { const t = t1 + (t2 - t1) * q / 40, A1 = lerp(a, b, t / t1), A2 = lerp(b, c, (t - t1) / (t2 - t1)), A3 = lerp(c, d, (t - t2) / (t3 - t2)), B1 = lerp(A1, A2, t / t2), B2 = lerp(A2, A3, (t - t1) / (t3 - t1)); out.push(lerp(B1, B2, (t - t1) / (t2 - t1))); }
  }
  out.push(pts[pts.length - 2]);
  const s = sums(out), n = Math.round(s[s.length - 1] / st), even = []; let j = 0;
  for (let q = 1; q < n; q++) { const w = q * s[s.length - 1] / n; while (s[j + 1] < w) j++; even.push(lerp(out[j], out[j + 1], (w - s[j]) / (s[j + 1] - s[j]))); }
  return even;
};
const a = idx(LEAVE), b = idx(BACK), c = idx(TIP[0]), d = idx(TIP[1]);
const loop = curve([P0[a - 1], P0[a], ...UP, P0[b], P0[b + 1]]), side = curve([P0[c - 1], P0[c], ...ACROSS, P0[d], P0[d + 1]]);
const P = [...P0.slice(0, a + 1), ...loop], b2 = P.length; P.push(...P0.slice(b, c + 1)); const a2 = b2 + a - b, c2 = P.length - 1; P.push(...side); const d2 = P.length; P.push(...P0.slice(d));
meta.path = P.map(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)]);
const N = meta.path.map(p => [p[0] / 10, p[1] / 10]), S1 = sums(N);
meta.length = Math.floor(S1[S1.length - 1]); meta.rounds = [[b, a, b2, a2]];
// a metre mark of the old line on the new one; between the ends of the Tip-Over detour there is no such mark
const move = s => +(s <= S0[a] ? s : s <= S0[c] ? s + S1[c2] - S0[c] : s < S0[d] ? NaN : s + S1[d2] - S0[d]).toFixed(4);
const slide = o => { const u = move(o.s0), v = move(o.s1); if (isNaN(u) || isNaN(v)) return false; o.s0 = u; o.s1 = v; return true; };

// --- the made-up ones: their shapes and the broken rock laid round them
const w = new World(JSON.parse(text), async f => fs.readFileSync(path.join(path.dirname(FILE), f))); await w.init(); await w.loadAll();
const old = meta.obstacles.filter(o => o.name === "The Escalator" || o.name === "Tip-Over Challenge"), n0 = [meta.feats.length, meta.rocks.length];
const by = (x, z, far) => { w.nearestOnPath(x, z, -1); const s = w.ns, r = w.nd; return old.some(o => r < far && s > o.s0 - (far < 5 ? 14 : 7) && s < o.s1 + (far < 5 ? 14 : 7)); };
meta.feats = meta.feats.filter(f => !by(f[1], f[2], 2)); meta.rocks = meta.rocks.filter(r => !by(r[0] / 10, r[1] / 10, 18));
console.log("taken out:", n0[0] - meta.feats.length, "shapes,", n0[1] - meta.rocks.length, "rocks");
meta.obstacles = meta.obstacles.filter(o => !old.includes(o)); if (!meta.obstacles.every(slide)) throw new Error("an obstacle on a stretch that is gone");
meta.zones = meta.zones.filter(slide);
for (const o of meta.marks) o.s = move(o.s);
for (const o of meta.near.packs) o.s0 = move(o.s0);

// --- the real ones. Nothing lies in the wheel tracks of the new stretches
const fresh = [...loop, ...side], n1 = meta.rocks.length;
meta.rocks = meta.rocks.filter(r => !fresh.some(([x, z]) => (x - r[0] / 10) ** 2 + (z - r[1] / 10) ** 2 < 2.6 * 2.6));
const at = ([x, z], from, to) => { let i = from; for (let q = from; q <= to; q++) if (Math.hypot(N[q][0] - x, N[q][1] - z) < Math.hypot(N[i][0] - x, N[i][1] - z)) i = q; return S1[i]; };
const E0 = at([-1538, -1560], a, b2), E1 = at([-1578, -1601], a, b2), T0 = at([-1620, -1250], c2, d2), T1 = at([-1660, -1244.5], c2, d2);
const y = q => w.ground(q[0], q[1]), rise = Math.round(y([-1578, -1601]) - y([-1538, -1560]));
meta.obstacles.push({ name: "The Escalator", kind: "notch", s0: +E0.toFixed(1), s1: +E1.toFixed(1), note: `The real one: a V-shaped notch that climbs ${rise} m in stair steps. Keep the tires up on the walls, or drive straight on past it.`, real: true, rating: 5, was: 3, scaled: 1, needs: "" });
meta.obstacles.push({ name: "Tip-Over Challenge", kind: "slab", s0: +T0.toFixed(1), s1: +T1.toFixed(1), note: "The real one: a steep, off-camber climb across the slickrock under a wall. Slow and steady, and turn downhill if it starts to go over.", real: true, rating: 4, was: 3, scaled: 1, needs: "" });
// The survey has the notch, its two steps and the holes over them, but heights a metre apart make a ramp of a ledge. These put
// the edges back (shape "L"): metres into the obstacle, height, run, tilt (it stands taller on one side), seed; graded after
const EDGES = { "The Escalator": [[13, 0.45, 4, -0.3, 1], [29, 0.4, 3, 0.3, 3], [38.5, 0.5, 3.5, -0.3, 5], [45, 0.35, 4, 0.3, 7], [52, 0.3, 4, -0.3, 9]], "Tip-Over Challenge": [[6, 0.35, 3.5, 0.3, 2], [22, 0.4, 3.5, 0.3, 4]] };
for (const [name, list] of Object.entries(EDGES)) for (const [m, h, run, tilt, seed] of list) {
  const s = meta.obstacles.find(o => o.name === name).s0 + m; let i = 0; while (S1[i + 1] < s) i++;
  const [p, q] = [N[i], N[i + 1]], u = (s - S1[i]) / (S1[i + 1] - S1[i]);
  meta.feats.push(["L", +(p[0] + (q[0] - p[0]) * u).toFixed(1), +(p[1] + (q[1] - p[1]) * u).toFixed(1), +Math.atan2(q[1] - p[1], q[0] - p[0]).toFixed(3), h, name === "The Escalator" ? 2.2 : 2.4, run, tilt, seed]);
}
meta.obstacles.sort((p, q) => p.s0 - q.s0);
fs.writeFileSync(process.env.OUT || FILE, JSON.stringify(meta) + (text.endsWith("\n") ? "\n" : ""));
console.log(`the line: ${meta.length} m (${Math.round(S1[S1.length - 1] - S0[S0.length - 1])} more). Escalator loop from ${S1[a].toFixed(0)} to ${S1[b2].toFixed(0)}, then the ${(S1[a2] - S1[b2]).toFixed(0)} m again; Tip-Over detour ${S1[c2].toFixed(0)} to ${S1[d2].toFixed(0)}; ${n1 - meta.rocks.length} rocks moved out of the way`);
for (const o of meta.obstacles) console.log("  ", o.name, o.s0, o.s1);
