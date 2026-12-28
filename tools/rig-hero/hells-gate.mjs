// Hell's Gate of Hell's Revenge, where it really is:  node tools/rig-hero/hells-gate.mjs
// (once, after escalator.mjs and  python3 tools/rig-hero/add-ground.py t34 hells-gate.json, which brings the ground). Then
//   ONLY="Hell's Gate=5" node tools/rig-hero/obstacles-grade.mjs t34
// and count the new length: data/index.json, then node tools/rig-hero/catalog.mjs
//
// It lies 600 m north of the trail on a spur of its own, to the overlook over the Colorado River. OpenStreetMap has it as a named
// spot (node 8623737727, © OpenStreetMap contributors, ODbL; read 2026-12-28) and no line to it, so the line here
// (hells-gate.json) was read off the 1 m survey: the spur's wheel tracks, the long drop into the wash west of them, the sandy
// floor, and the V-shaped notch that climbs back out to the east. See docs/rig-hero.md.
//
// The line goes out along the spur, round through the Gate, and back along the same spur. `meta.rounds` has that stretch with
// its second pair running backward; a rig that drives on past the spur is picked up again on the trail (World.stayOnPath).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { World } from "../../client/games/rig-hero/js/world.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), FILE = path.join(HERE, "../../client/games/rig-hero/data/t34/meta.json");
const text = fs.readFileSync(FILE, "utf8"), meta = JSON.parse(text), st = meta.pathStep, L = JSON.parse(fs.readFileSync(path.join(HERE, "hells-gate.json"), "utf8")), GATE = "Hell's Gate";
if (!meta.rounds) throw new Error("run escalator.mjs first");
if (meta.rounds.length > 1) throw new Error("this trail has it already: run this on a fresh bake");
if (!meta.near.packs.some(p => p.spur)) throw new Error("run add-ground.py first: there is no close-up ground out there");
if (meta.shelf || meta.ease) throw new Error("shelf and ease count path points: run this before shelves.mjs and ease.mjs");

const sums = P => { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return s; };
const near = (P, [x, z], from = 0, to = P.length - 1) => { let i = from; for (let q = from; q <= to; q++) if (Math.hypot(P[q][0] - x, P[q][1] - z) < Math.hypot(P[i][0] - x, P[i][1] - z)) i = q; return i; };
const P0 = meta.path.map(p => [p[0] / 10, p[1] / 10]), S0 = sums(P0);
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
// out and round in one curve; the way back is the same points backward, from where the loop comes in to where the spur's own fork begins
const a = near(P0, L.leave), z = near(P0, L.again, a), way = curve([P0[a - 1], P0[a], ...L.in, ...L.out, L.turn, ...L.loop, L.join, L.out[L.out.length - 4]]);
const turn = near(way, L.turn), b0 = near(way, L.join, 0, turn), a0 = near(way, L.out[0], 0, turn);
while (Math.hypot(way[way.length - 1][0] - way[b0][0], way[way.length - 1][1] - way[b0][1]) < 1.2) way.pop();
const tail = curve([way[a0 + 1], way[a0], ...L.back, P0[z], P0[z + 1]]);
const P = [...P0.slice(0, a + 1), ...way], c = P.length, b = a + 1 + b0, a1 = a + 1 + a0; for (let i = b0; i >= a0; i--) P.push(way[i]); const d = P.length - 1; P.push(...tail); const z2 = P.length; P.push(...P0.slice(z));
meta.path = P.map(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)]);
const N = meta.path.map(p => [p[0] / 10, p[1] / 10]), S1 = sums(N);
meta.length = Math.floor(S1[S1.length - 1]); meta.rounds = meta.rounds.map(r => r.map(i => i + z2 - z)); meta.rounds.push([a1, b, d, c]);
const more = S1[z2] - S0[z], move = s => +(s <= S0[a] ? s : s < S0[z] ? NaN : s + more).toFixed(4);
const slide = o => { const u = move(o.s0), v = move(o.s1); if (isNaN(u) || isNaN(v)) return false; o.s0 = u; o.s1 = v; return true; };

// --- the made-up one: its shapes and the broken rock laid round it
const w = new World(JSON.parse(text), async f => fs.readFileSync(path.join(path.dirname(FILE), f))); await w.init(); await w.loadAll();
const old = meta.obstacles.filter(o => o.name === GATE), n0 = [meta.feats.length, meta.rocks.length];
const by = (x, y, far) => { w.nearestOnPath(x, y, -1); const s = w.ns, r = w.nd; return old.some(o => r < far && s > o.s0 - (far < 5 ? 14 : 7) && s < o.s1 + (far < 5 ? 14 : 7)); };
meta.feats = meta.feats.filter(f => !by(f[1], f[2], 2)); meta.rocks = meta.rocks.filter(r => !by(r[0] / 10, r[1] / 10, 18));
console.log("taken out:", n0[0] - meta.feats.length, "shapes,", n0[1] - meta.rocks.length, "rocks");
meta.obstacles = meta.obstacles.filter(o => !old.includes(o)); if (!meta.obstacles.every(slide)) throw new Error("an obstacle on a stretch that is gone");
const nz = meta.zones.length; meta.zones = meta.zones.filter(slide); if (nz > meta.zones.length) console.log("zones on the fork itself, taken out:", nz - meta.zones.length);
for (const o of meta.marks) o.s = move(o.s);
// the close-up ground: the new squares are wanted all along the spur, and the ones before the fork again after it
const K = meta.near.packs, s0 = K.map(p => p.s0), fork = P0[a], reach = p => p.tiles.some(t => Math.hypot((t[0] + 0.5) * 128 - fork[0], (t[1] + 0.5) * 128 - fork[1]) < 420);
K.forEach((p, i) => { if (p.spur) { delete p.spur; p.s0 = meta.length; p.ss = [[Math.round(S1[a]), Math.round(S1[z2])]]; return; } p.s0 = move(s0[i]); });
K.forEach((p, i) => { const e = K[i + 1] ? K[i + 1].s0 : meta.length; if (!p.ss && reach(p) && e < S1[z2]) p.ss = [[Math.round(p.s0), Math.round(e)], [Math.round(S1[z2]), Math.round(S1[z2]) + 1]]; });

// --- the real one. Nothing lies in the wheel tracks of the new stretch
const n1 = meta.rocks.length; meta.rocks = meta.rocks.filter(r => ![...way, ...tail].some(([x, y]) => (x - r[0] / 10) ** 2 + (y - r[1] / 10) ** 2 < 2.6 * 2.6));
const at = q => S1[near(N, q, a, c)], G0 = at([-1212, -3380]), G1 = at([-1172.5, -3363]), y = q => w.ground(q[0], q[1]), rise = Math.round(y([-1172.5, -3363]) - y([-1212, -3380])), drop = Math.round(y([-1201, -3442]) - y([-1257, -3441]));
meta.obstacles.push({ name: GATE, kind: "notch", s0: +G0.toFixed(1), s1: +G1.toFixed(1), note: `The real one: down ${drop} m into the wash, then a V-shaped notch that climbs ${rise} m back out. Tires up on the walls, steady on the gas.`, real: true, rating: 5, was: 4, scaled: 1, needs: "" });
// The survey has the notch, but heights a metre apart make a ramp of a shelf. These put the shelves back (shape "L"): metres into
// the obstacle, height, run, tilt (it stands taller on one side), seed; graded after
const EDGES = [[9, 0.35, 4, 0.3, 11], [18, 0.4, 3.5, -0.3, 13], [27, 0.35, 3.5, 0.3, 15], [35.5, 0.5, 3, -0.35, 17]];
for (const [m, h, run, tilt, seed] of EDGES) {
  const s = G0 + m; let i = 0; while (S1[i + 1] < s) i++;
  const [p, q] = [N[i], N[i + 1]], u = (s - S1[i]) / (S1[i + 1] - S1[i]);
  meta.feats.push(["L", +(p[0] + (q[0] - p[0]) * u).toFixed(1), +(p[1] + (q[1] - p[1]) * u).toFixed(1), +Math.atan2(q[1] - p[1], q[0] - p[0]).toFixed(3), h, 2.2, run, tilt, seed]);
}
meta.obstacles.sort((p, q) => p.s0 - q.s0);
// the overlook the spur leads to (OpenStreetMap node 1556400347, "Colorado River Overlook")
{ const o = [-1176.5, -3527.9], i = near(N, o, a, c), hx = N[i + 1][0] - N[i][0], hz = N[i + 1][1] - N[i][1]; meta.marks.push({ name: "Colorado River Overlook", s: Math.round(S1[i]), side: -(o[0] - N[i][0]) * hz + (o[1] - N[i][1]) * hx >= 0 ? 1 : -1, off: Math.round(Math.hypot(o[0] - N[i][0], o[1] - N[i][1])) }); meta.marks.sort((p, q) => p.s - q.s); }
fs.writeFileSync(process.env.OUT || FILE, JSON.stringify(meta) + (text.endsWith("\n") ? "\n" : ""));
console.log(`the line: ${meta.length} m (${Math.round(more)} more). Spur from ${S1[a].toFixed(0)}, the turning ${S1[a + 1 + turn].toFixed(0)}, back on the spur ${S1[c].toFixed(0)}, back on the trail ${S1[z2].toFixed(0)}; ${n1 - meta.rocks.length} rocks moved out of the way; rounds ${JSON.stringify(meta.rounds)}`);
for (const o of meta.obstacles) console.log("  ", o.name, o.s0, o.s1);
