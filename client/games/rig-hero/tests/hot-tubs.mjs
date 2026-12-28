// node tests/hot-tubs.mjs : the hot tubs of Hell's Revenge (tools/rig-hero/hot-tubs.mjs). Each is a bowl that is in the surveyed
// ground, no deeper in the game than it was measured; the line runs through the bottom of the three that have names; the rain in
// them lies inside the bowl; Retry before one and Skip past it set the rig down on its wheels and it stays there.
import { loadWorld, makeRig } from "./harness.mjs";
import { setDown } from "../js/set-down.js";
const w = await loadWorld("t34"), o = {}; let bad = 0;
const check = (ok, what, got) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what + "  (" + got + ")"); };
check(w.tubs.length === 4, "four bowls", w.tubs.length);
const named = w.obstacles.filter(q => q.kind === "tub");
check(named.map(q => q.name).join() === "Devil's Hot Tub,Car Wash,Mickey's Hot Tub", "three of them named, in order", named.map(q => q.name).join(", "));
for (const t of w.tubs) {
  let low = 1e9, was = 1e9, rim = 1e9;
  for (let x = -t.R; x <= t.R; x += 0.25) for (let z = -t.R; z <= t.R; z += 0.25) if (Math.hypot(x, z) < t.a) { low = Math.min(low, w.height(t.x + x, t.z + z)); was = Math.min(was, w.ground(t.x + x, t.z + z)); }
  // the lowest way out, found by filling the bowl from its floor
  for (let lvl = low + 0.2; lvl < low + 6 && rim > 1e8; lvl += 0.05) { const seen = new Set(["0,0"]), q = [[0, 0]]; while (q.length) { const [i, j] = q.pop(); if (Math.hypot(i, j) * 0.5 > t.R * 1.3) { rim = lvl; break; } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + "," + (j + b); if (!seen.has(k) && w.height(t.x + (i + a) * 0.5, t.z + (j + b) * 0.5) < lvl) { seen.add(k); q.push([i + a, j + b]); } } } }
  const name = (named.find(q => { w.nearestOnPath(t.x, t.z, -1); return w.nd < 2.5 && w.ns > q.s0 && w.ns < q.s1; }) || { name: "the one beside the trail" }).name;
  check(rim - low > 0.6 && was - low < 0.25, name + " is a closed bowl, as deep as the survey has it", (rim - low).toFixed(2) + " m to where it spills, floor " + (was - low).toFixed(2) + " m under the survey's");
  if (t.level > t.floor) check(t.level < rim - 0.05 && t.level > low + 0.05, name + ": the rain stays in it", (t.level - low).toFixed(2) + " m deep");
}
for (const q of named) for (const [s, what] of [[q.s0 - 14, "Retry before"], [q.s1 + 4, "Skip past"]]) {
  const v = makeRig(w, "jeep-wrangler-jl", [], 0); setDown(w, v, s); const x = v.p[0], z = v.p[2];
  for (let t = 0; t < 4; t += 1 / 60) v.step(1 / 60, { throttle: 0, brake: 1, steer: 0 });
  check(v.upY > 0.85 && Math.hypot(v.p[0] - x, v.p[2] - z) < 1, what + " " + q.name + " stands", "leaning " + (Math.acos(v.upY) * 57.3).toFixed(0) + " degrees, moved " + Math.hypot(v.p[0] - x, v.p[2] - z).toFixed(2) + " m");
}
console.log(bad ? bad + " failed" : "Hot tub check passed."); process.exitCode = bad ? 1 : 0;
