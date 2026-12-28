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
// The paved circuits (tools/rig-hero/tracks.json) are this game's own: they come after the states, under More.
// Cities to drive round (tools/rig-hero/cities.json, baked by city.py) are listed with them.
const tracks = { ...JSON.parse(fs.readFileSync(path.join(here, "tracks.json"), "utf8")), ...JSON.parse(fs.readFileSync(path.join(here, "cities.json"), "utf8")) };
states.TRK = "More";
for (const id of Object.keys(tracks)) {
  const t = tracks[id], b = index[id] && fs.existsSync(path.join(out, id, "meta.json")) ? index[id] : null;
  trails.push({ id, name: t.name, state: "TRK", difficulty: t.difficulty, stages: [], paved: true, drag: !!t.drag, arena: !!t.arena, city: !!t.city, ...(t.free ? { free: true } : {}), ...(t.rally ? { rally: true } : {}), ...(t.ferry ? { ferry: true } : {}), ...(t.blurb ? { blurb: t.blurb } : {}),
    built: b ? { length: b.length, gain: b.gain, lidar: b.lidar, mb: +(b.bytes / 1e6).toFixed(1), lat: b.lat, lon: b.lon, approx: !!b.approx } : null });
}
fs.writeFileSync(path.join(out, "catalog.json"), JSON.stringify({ states, trails }));
console.log(trails.filter(t => t.built).length + " of " + trails.length + " trails built");
