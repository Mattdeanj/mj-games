// node tests/set-down.mjs [trails, comma separated] [metres between spots] : a rig set down on the trail stays where it is put.
// Three rigs (Wrangler, Jimny, Willys) on every trail: before each obstacle, as Retry and Skip do, and every so often
// along the way, as Back to trail does. Each is watched for 4.5 s with the brakes on. "Taken literally" is the trail's line
// at that very spot, which is how it was done before js/set-down.js. Prints "Set-down check passed."
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld } from "./harness.mjs";
const { Vehicle } = await import("../js/physics.js"), { RIG } = await import("../js/rigs.js"), { setDown } = await import("../js/set-down.js");
const ids = process.argv[2] ? process.argv[2].split(",") : fs.readdirSync(path.join(ROOT, "data")).filter(f => /^t\d+$/.test(f)), STEP = +(process.argv[3] || 120), HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
let fail = 0, all = 0, was = 0, worst = 0, slow = 0; const o = {};
const stands = (v, n) => { const x = v.p[0], z = v.p[2]; for (let i = 0; i < n; i++) { v.step(1 / 60, HOLD); if (v.upY < 0.5) return "rolled over"; } const d = Math.hypot(v.p[0] - x, v.p[2] - z); return d > 1 ? "slid " + d.toFixed(1) + " m" : ""; };
for (const id of ids) {
  const w = await loadWorld(id), spots = []; let n = 0, lit = 0, bad = [];
  for (const ob of w.obstacles) spots.push([Math.max(0, ob.s0 - 9), -1, ob.name], [Math.max(0, ob.s0 - 10), -1, ob.name]);
  for (let s = 15; s < w.length - 15; s += STEP) spots.push([s, 0, ""]);
  for (const rig of ["jeep-wrangler-jl", "suzuki-jimny", "willys-mb"]) for (const [s, way, name] of spots) {
    n++; if (w.restore) w.restore(); const mk = () => new Vehicle(RIG[rig], [], w, { rockMu: w.meta.biome === "slickrock" ? 1.16 : 1 });
    const a = mk(); w.pathAt(s, o); a.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); if (stands(a, 270)) lit++;
    const v = mk(), t0 = performance.now(), at = setDown(w, v, s, way); slow = Math.max(slow, performance.now() - t0); worst = Math.max(worst, Math.abs(at - s));
    const how = stands(v, 180); if (how || (way < 0 && at > s)) bad.push(rig + " at " + s.toFixed(0) + " m" + (name ? " (" + name + ")" : "") + " " + (how || "moved into the obstacle"));
  }
  all += n; was += lit; fail += bad.length; console.log((bad.length ? "FAIL " : "ok   ") + id.padEnd(4) + String(n).padStart(5) + " set-downs, " + bad.length + " slid or rolled (" + lit + " taken literally) " + bad.slice(0, 6).join("; "));
}
console.log(all + " set-downs: " + was + " slid or rolled taken literally, " + fail + " now. Moved at most " + worst.toFixed(0) + " m; the slowest took " + slow.toFixed(0) + " ms.");
console.log(fail ? fail + " failed." : "Set-down check passed."); process.exit(fail ? 1 : 0);
