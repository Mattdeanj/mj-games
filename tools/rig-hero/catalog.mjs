#!/usr/bin/env node
// Writes client/games/rig-hero/data/catalog.json: every Mud, Steel, and Glory trail, and which ones are built for driving.
//   node tools/rig-hero/catalog.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const D = createRequire(import.meta.url)(path.join(repo, "client/games/mud-steel-glory/js/data.js"));
const out = path.join(repo, "client/games/rig-hero/data");
const index = fs.existsSync(path.join(out, "index.json")) ? JSON.parse(fs.readFileSync(path.join(out, "index.json"), "utf8")) : {};
const states = {};
for (const k of Object.keys(D.states)) if (D.states[k].trails.length) states[k] = D.states[k].name;
const trails = D.trails.map(t => {
  const b = index[t.id] && fs.existsSync(path.join(out, t.id, "meta.json")) ? index[t.id] : null;
  return { id: t.id, name: t.name, state: t.state, difficulty: t.difficulty, stages: t.stages,
    built: b ? { length: b.length, gain: b.gain, lidar: b.lidar, mb: +(b.bytes / 1e6).toFixed(1), lat: b.lat, lon: b.lon, approx: !!b.approx } : null };
});
fs.writeFileSync(path.join(out, "catalog.json"), JSON.stringify({ states, trails }));
console.log(trails.filter(t => t.built).length + " of " + trails.length + " trails built");
