// Move real, named obstacles to where they really are, and mark the real landmarks beside each trail. Works on the baked
// trail (data/<id>/meta.json) in place:  node tools/rig-hero/obstacles-real.mjs [t8 t9 ...]
// Then size the moved ones again, because the ground under them is new:
//   ONLY='Walker Hill=4;Little Sluice=5' node tools/rig-hero/obstacles-grade.mjs t8
//
// The places are OpenStreetMap's (© OpenStreetMap contributors, ODbL), read from api.openstreetmap.org on 2026-12-24.
// Where the map has the obstacle or landmark on the trail, our line passes within 1 to 3 m of it, so the mapped point
// and the route agree. A trail's x and z are metres on its UTM grid, which is turned a degree or two from true north
// away from the zone's middle: go through `utm` below, not a flat degrees-to-metres sum (450 m out by the far end of the Rubicon).
//  at     the mapped spot (Walker Hill and The Steps are points on the trail; the Little Sluice Bypass leaves the trail at 4,808 m and is back
//         on it at 5,148 m, so the Little Sluice is the stretch between)
//  reach  how far it may be slid to find ground that climbs like an obstacle; small where the spot is known
// An obstacle keeps its shapes, its rocks and the broken rock beside it. Ones made of water, mud, sand or snow cannot
// move (their ground is in the baked tiles).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { World } from "../../client/games/rig-hero/js/world.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "../../client/games/rig-hero/data");
const MARKS = JSON.parse(fs.readFileSync(path.join(HERE, "landmarks.json"), "utf8"));      // { trail: [[name, lat, lon]] }
const MOVES = {
  t8: {
    "Walker Hill": { at: 3304, reach: 30, how: "mapped" },
    "Little Sluice": { at: 4980, reach: 110, how: "mapped: between the two ends of its bypass" },
    "Granite Slab": { at: 6200, reach: 300, how: "order only: after Little Sluice, before Buck Island" },
    "Big Sluice": { at: 9300, reach: 350, how: "between Buck Island's dam (7,770 m) and the Rubicon River bridge (9,894 m), both mapped" },
    "Cadillac Hill": { at: 13150, reach: 350, how: "the climb from Rubicon Springs to Observation Point (13,696 m), both mapped" }
  },
  t9: { "The Steps": { at: 10240, reach: 0, how: "mapped at 10,216 m; its middle is 24 m on so a rig set down before it is not on the steep sidehill at 10,196 m" } },
  // csginger.com's guide: miles 2.3 and 2.8 from the car park, which is 190 m along our line
  t35: { "The Waterfall": { at: 3891, reach: 200, how: "guide" }, "The Wedgie": { at: 4700, reach: 90, how: "guide" } }
};

// latitude and longitude to UTM easting and northing (WGS84)
export function utm(lat, lon, zone) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep = e2 / (1 - e2), R = Math.PI / 180, p = lat * R, l = (lon - (zone * 6 - 183)) * R;
  const s = Math.sin(p), c = Math.cos(p), t = s / c, N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep * c * c, A = c * l;
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - 35 * e2 ** 3 / 3072 * Math.sin(6 * p));
  return [500000 + 0.9996 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5 / 120),
    0.9996 * (M + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6 / 720))];
}

async function run(id) {
  const dir = path.join(ROOT, id), file = path.join(dir, "meta.json"), meta = JSON.parse(fs.readFileSync(file, "utf8")), report = [];
  const w = new World(JSON.parse(JSON.stringify(meta)), async f => fs.readFileSync(path.join(dir, f)));
  await w.init();
  const L = w.length, o = {};
  // --- landmarks: how far along they are, which side, how far off
  if (MARKS[id]) {
    meta.marks = MARKS[id].map(([name, lat, lon]) => {
      const [e, n] = utm(lat, lon, meta.origin.utmZone), x = e - meta.origin.e, z = meta.origin.n - n;
      w.nearestOnPath(x, z, -1); const s = w.ns, d = w.nd; w.pathAt(s, o);
      return { name, s: Math.round(s), side: -(x - o.x) * o.hz + (z - o.z) * o.hx >= 0 ? 1 : -1, off: Math.round(d) };
    }).sort((a, b) => a.s - b.s);
    report.push("landmarks: " + meta.marks.map(m => `${m.name} ${m.s} m (${m.off} m ${m.side > 0 ? "right" : "left"})`).join(", "));
  }
  // --- obstacles
  const todo = Object.entries(MOVES[id] || {}).filter(([name, g]) => { const ob = meta.obstacles.find(q => q.name === name); return ob && ob.placed !== g.at; });
  if (todo.length) {
    await w.loadAll();
    const n = Math.floor(L), gx = new Float64Array(n), gz = new Float64Array(n), gy = new Float64Array(n), hx = new Float64Array(n), hz = new Float64Array(n), rock = new Uint8Array(n);
    w.rockGrid = new Map(); w.featGrid = new Map();      // the bare ground
    for (let s = 0; s < n; s++) { w.pathAt(s, o); gx[s] = o.x; gz[s] = o.z; hx[s] = o.hx; hz[s] = o.hz; gy[s] = w.height(o.x, o.z); rock[s] = w.surface(o.x, o.z) === 1 ? 1 : 0; }
    const at = (s, d) => { const i = Math.min(n - 1, Math.max(0, Math.round(s))), f = s - i; return [gx[i] + hx[i] * f - hz[i] * d, gz[i] + hz[i] * f + hx[i] * d, Math.atan2(hz[i], hx[i])]; };
    const sd = (x, z, c) => { let b = 0, bd = 1e9; for (let i = Math.max(0, Math.floor(c) - 90); i < Math.min(n, c + 90); i++) { const d = (gx[i] - x) ** 2 + (gz[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } const dx = x - gx[b], dz = z - gz[b]; return [b + dx * hx[b] + dz * hz[b], -dx * hz[b] + dz * hx[b], Math.sqrt(bd)]; };
    const onTrail = (x, z, c) => { for (let i = Math.max(0, Math.floor(c) - 200); i < Math.min(n, c + 200); i += 2) if ((gx[i] - x) ** 2 + (gz[i] - z) ** 2 < 3.7 * 3.7) return true; return false; };
    const moving = new Set(todo.map(([name]) => name)), jobs = [];
    // lift them all out first, each with its shapes and rocks held as metres along and metres to the side
    for (const [name, g] of todo) {
      const ob = meta.obstacles.find(q => q.name === name), c0 = (ob.s0 + ob.s1) / 2, F = [], R = [];
      meta.feats = meta.feats.filter(f => { const [s, d, r] = sd(f[1], f[2], c0); if (r < 2 && Math.abs(d) < 1.5 && s > ob.s0 - 14 && s < ob.s1 + 14) { F.push([f, s - c0]); return false; } return true; });
      meta.rocks = meta.rocks.filter(q => { const [s, d, r] = sd(q[0] / 10, q[1] / 10, c0); if (r < 18 && s > ob.s0 - 7 && s < ob.s1 + 7) { R.push([q, s - c0, d]); return false; } return true; });
      jobs.push({ ob, g, F, R, name });
    }
    const soft = (meta.zones || []).filter(z => "WMNS".includes(z.kind)), placed = meta.obstacles.filter(q => !moving.has(q.name)).map(q => [q.s0, q.s1]);
    for (const { ob, g, F, R, name } of jobs) {
      const len = ob.s1 - ob.s0, was = (ob.s0 + ob.s1) / 2; let c = null, bs = -1e9;
      for (let q = g.at - g.reach; q <= g.at + g.reach; q += 5) {
        const a = Math.round(q - len / 2), b = Math.round(q + len / 2);
        if (a < 60 || b > n - 60 || placed.some(p => a < p[1] + 45 && b > p[0] - 45) || soft.some(z => a < z.s1 + 6 && b > z.s0 - 6)) continue;
        const rise = (gy[b] - gy[a]) / (b - a); let steep = 0, bend = 0, rk = 0; const m = Math.round(q);
        for (let i = a; i < b; i += 2) { steep = Math.max(steep, Math.abs(gy[i + 6] - gy[i]) / 6); rk += rock[i]; bend = Math.max(bend, Math.abs((gx[i] - gx[m]) * -hz[m] + (gz[i] - gz[m]) * hx[m])); }
        const sc = -Math.abs(rise - 0.12) * 9 - Math.max(0, steep - 0.3) * 14 - bend * 0.22 + rk / ((b - a) / 2) * 0.6 - Math.abs(q - g.at) / Math.max(1, g.reach) * 0.4;
        if (sc > bs) { bs = sc; c = q; }
      }
      if (c == null) { if (g.reach) throw new Error(`${id} ${name}: no room within ${g.reach} m of ${g.at}`); c = g.at; }
      // what already lies in the wheel tracks there makes way; the rest of the ground's own rocks stay
      meta.rocks = meta.rocks.filter(q => { const [s, d, r] = sd(q[0] / 10, q[1] / 10, c); return !(r < 6 && Math.abs(d) < 4.6 && s > c - len / 2 - 1.5 && s < c + len / 2 + 1.5); });
      for (const [f, s] of F) { const p = at(c + s, 0); f[1] = +p[0].toFixed(1); f[2] = +p[1].toFixed(1); f[3] = +p[2].toFixed(3); meta.feats.push(f); }
      for (const [q, s, d] of R) { const p = at(c + s, d); if (Math.abs(d) >= 4.6 && onTrail(p[0], p[1], c)) continue; q[0] = Math.round(p[0] * 10); q[1] = Math.round(p[1] * 10); meta.rocks.push(q); }
      ob.s0 = +(c - len / 2).toFixed(1); ob.s1 = +(c + len / 2).toFixed(1); ob.placed = g.at; placed.push([ob.s0, ob.s1]);
      report.push(`${name}: ${Math.round(was)} m to ${Math.round(c)} m (${g.how}), ${F.length} shapes, ${R.length} rocks`);
    }
    meta.obstacles.sort((a, b) => a.s0 - b.s0);
  }
  if (!report.length) return;
  fs.writeFileSync(file, JSON.stringify(meta));
  console.log(id, meta.name + "\n  " + report.join("\n  "));
}
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : [...new Set([...Object.keys(MARKS), ...Object.keys(MOVES)])]) await run(id);
