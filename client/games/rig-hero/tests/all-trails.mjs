// node tests/all-trails.mjs [rig] [trail] : a simple autopilot drives every built trail end to end on the real ground.
// It uses Back to trail like a player would, and reports the spots it could not drive at all.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld, makeRig, Autopilot, run } from "./harness.mjs";
const rig = process.argv[2] || "jeep-wrangler-jl", only = process.argv[3];
const ids = Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, "data", "index.json"), "utf8"))).filter(id => !only || id === only);
let bad = 0;
for (const id of ids) {
  const w = await loadWorld(id), v = makeRig(w, rig, ["air-lockers"], 0), ap = new Autopilot(w, v), help = {};
  const end = w.length - 12, r = run(w, v, ap, 6 * 3600, end, null, { help });
  const ok = r.s >= end, skips = help.skips || [];
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${id.padEnd(4)} ${w.meta.name.padEnd(28)} ${(w.length / 1609.34).toFixed(1).padStart(5)} mi in ${(r.t / 60).toFixed(0).padStart(3)} min, back to trail ${String(help.resets || 0).padStart(3)} times, could not drive ${skips.length} spot(s)${skips.length ? " at m " + skips.slice(0, 12).join(", ") : ""}`);
}
if (bad) { console.log(bad + " trail(s) not finished"); process.exit(1); }
console.log("All trails driven.");
