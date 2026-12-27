// node tools/rig-hero/shelves.mjs [trails] : where a trail runs along a mountainside and its flat part is narrower than a one lane
// road (the survey's 1 m grid rounds the edges of a shelf off, so a 3 m road comes out about 2 m wide), writes the
// stretch into the trail file as `shelf`, and js/world.js cuts it to a one lane bench as the ground loads. The line's own
// rise and fall stays as surveyed. Named obstacles, water and slickrock (where the lean is the trail) are left alone.
// Run it again after a re-bake or after an obstacle is moved. DRY=1 only reports.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../client/games/rig-hero/tests/harness.mjs";
import { World, SHELF_HALF } from "../../client/games/rig-hero/js/world.js";
const ids = (process.argv[2] || fs.readdirSync(path.join(ROOT, "data")).filter(f => /^t\d+$/.test(f)).join()).split(",");
const NARROW = 3, KEEP = 24, NEAR = 14, LEAN = 20, EASE = 3, JOIN = 6;      // m of flat ground; m left alone either side of an obstacle, or only NEAR where the road there leans over more than LEAN degrees (above The Steps on Black Bear Pass it leaned 35, and every rig slid off the mountain); points of the line eased in and out; gap (points) closed up
let all = 0;
for (const id of ids) {
  const file = path.join(ROOT, "data", id, "meta.json"), text = fs.readFileSync(file, "utf8"), meta = JSON.parse(text), had = !!meta.shelf; delete meta.shelf;
  const out = [];
  if (meta.biome !== "slickrock" && !meta.paved) {
    const w = new World(JSON.parse(JSON.stringify(meta)), async f => fs.readFileSync(path.join(ROOT, "data", id, f))); await w.init(); await w.loadAll();      // the surveyed ground: `shelf` is out of the file
    const n = w.px.length, y = new Float64Array(n), on = new Uint8Array(n), free = new Uint8Array(n), close = new Uint8Array(n), o = {};      // close: free, but within KEEP of an obstacle
    for (let i = 0; i < n; i++) {
      w.pathAt(w.ps[i], o); const g = q => w.ground(o.x - o.hz * q, o.z + o.hx * q); y[i] = g(0);
      const keep = Math.atan2(Math.abs(g(1) - g(-1)), 2) * 57.3 > LEAN ? NEAR : KEEP;
      free[i] = !w.obstacles.some(b => w.ps[i] > b.s0 - keep && w.ps[i] < b.s1 + keep) && !(w.waterDepth(o.x, o.z, y[i]) > 0);
      const by = m => w.obstacles.some(b => w.ps[i] > b.s0 - m && w.ps[i] < b.s1 + m); close[i] = by(KEEP) && !by(NEAR) ? 1 : 0;
      if (!free[i]) continue;
      const a = g(-3) - y[i], b = g(3) - y[i], lo = Math.min(a, b), hi = Math.max(a, b); if (lo > -0.7 || hi < 0.4) continue;      // down on one side, up on the other
      const k = a < b ? -1 : 1; let d = 0, u = 0; while (d < 3 && g(k * d) - y[i] > -0.2) d += 0.1; while (u < 3 && g(-k * u) - y[i] < 0.2) u += 0.1;
      if (d + u < NARROW) on[i] = 1;
    }
    for (let i = 0, last = -99; i < n; i++) if (on[i]) { if (i - last <= JOIN) { let ok = true; for (let j = last + 1; j < i; j++) if (!free[j]) ok = false; if (ok) for (let j = last + 1; j < i; j++) on[j] = 1; } last = i; }
    for (let i = 0; i < n;) {
      if (!on[i]) { i++; continue; } let e = i; while (e + 1 < n && on[e + 1]) e++;
      let a = i, b = e; for (let k = 0; k < EASE && a > 0 && (free[a - 1] || close[i] && close[a - 1]); k++) a--; for (let k = 0; k < EASE && b < n - 1 && (free[b + 1] || close[e] && close[b + 1]); k++) b++;
      if (b - a >= 2) out.push([a, ...Array.from({ length: b - a + 1 }, (_, k) => Math.round(y[a + k] * 100))]); i = e + 1;
    }
  }
  const m = out.reduce((t, q) => t + q.length - 1, 0) * (meta.pathStep || 2); all += m;
  if (out.length) meta.shelf = out;
  console.log(id.padEnd(4), String(out.length).padStart(3), "stretches,", m, "m, bench", SHELF_HALF * 2, "m");
  if (!process.env.DRY && (out.length || had)) fs.writeFileSync(file, JSON.stringify(meta) + (text.endsWith("\n") ? "\n" : ""));
}
console.log((all / 1000).toFixed(1), "km in all");
