// node tools/rig-hero/report.mjs : one row per built trail, to check it against the real thing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../../client/games/rig-hero/tests/harness.mjs";
const D = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/data");
const idx = JSON.parse(fs.readFileSync(path.join(D, "index.json"), "utf8"));
const ft = m => Math.round(m * 3.281).toLocaleString("en-US");
console.log("| Trail | State | Length | Climb | Steepest 30 m | Lidar | Start (lat, lon) | End (lat, lon) | Elevation, start to end |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const id of Object.keys(idx).sort((a, b) => +a.slice(1) - +b.slice(1))) {
  const w = await loadWorld(id), m = w.meta, o = {};
  const at = s => { w.pathAt(s, o); return w.height(o.x, o.z); };
  let up = 0, steep = 0, prev = at(0);
  for (let s = 10; s <= w.length; s += 10) { const h = at(s); if (h > prev) up += h - prev; prev = h; }
  for (let s = 0; s + 30 <= w.length; s += 5) steep = Math.max(steep, Math.abs(at(s + 30) - at(s)) / 30);
  w.pathAt(w.length, o);
  // local metres back to latitude and longitude (good to a few tens of metres)
  const lat = m.origin.lat - o.z / 111320, lon = m.origin.lon + o.x / (111320 * Math.cos(m.origin.lat * Math.PI / 180));
  console.log(`| ${m.name} | ${m.state} | ${(m.length / 1609.34).toFixed(1)} mi | ${ft(up)} ft | ${Math.round(Math.atan(steep) * 57.3)}° | ${Math.round(m.lidar * 100)}% | ${m.origin.lat.toFixed(4)}, ${m.origin.lon.toFixed(4)} | ${lat.toFixed(4)}, ${lon.toFixed(4)} | ${ft(at(0))} to ${ft(at(w.length))} ft |`);
}
