// node tests/obstacles.mjs <trail>                    : does every named obstacle hold its grade? (see tools/rig-hero/obstacles-grade.mjs)
// node tests/obstacles.mjs <trail> <rig> [gear,gear]  : the test driver takes each obstacle on its own in that rig
//   OPEN=1 keeps both lockers off the whole way, to show which obstacles need them
// The grade check drives a Wrangler Rubicon four ways (open diffs on 35s, and locked on 33s, 35s and 37s, with 40s and
// a lift in reserve), each from three starting lines, and holds each obstacle to what its rating says:
//   5 stops locked 35s, goes on 37s (or 40s with a lift)
//   4 goes locked on 35s, and would stop them 15% taller
//   3 goes locked on 35s, and open diffs do not, or it would stop locked 35s a third taller
//   2 and 1 go with open diffs
import { loadWorld, makeRig, Autopilot, run, obstacleParts } from "./harness.mjs";
const [tid, rig, gear = ""] = process.argv.slice(2);
if (!tid) { console.error("which trail?"); process.exit(1); }
const w = await loadWorld(tid);
function drive(o, rigId, gearIds, open, [line, phase] = [0, 0]) {
  const v = makeRig(w, rigId, gearIds, 0), ap = new Autopilot(w, v, { phase });
  const p = {}; w.pathAt(o.s0 - 14, p); v.place(p.x - p.hz * line, p.z + p.hx * line, Math.atan2(p.hx, -p.hz)); ap.i = Math.round((o.s0 - 14) / w.meta.pathStep);
  let maxRoll = 0, maxPitch = 0;
  const r = run(w, v, ap, rig ? 240 : 150, o.s1 + 4, () => { if (open) { v.rearLock = false; v.frontLock = false; } maxRoll = Math.max(maxRoll, Math.abs(v.roll)); maxPitch = Math.max(maxPitch, Math.abs(v.pitch)); });
  return { ok: r.s >= o.s1 + 4 && v.upY > 0.4, r, v, maxRoll, maxPitch, tries: ap.recov };
}
if (rig) {
  let pass = 0; const out = [];
  for (const o of w.obstacles) {
    const { ok, r, v, maxRoll, maxPitch, tries } = drive(o, rig, gear ? gear.split(",") : [], !!process.env.OPEN); if (ok) pass++;
    out.push(`${ok ? "pass" : "FAIL"} ${o.kind.padEnd(9)} ${o.name.padEnd(24)} ${"*".repeat(o.rating).padEnd(5)} ${r.t.toFixed(0).padStart(3)}s for ${(o.s1 - o.s0 + 18).toFixed(0)} m  at ${(r.s - o.s0).toFixed(0)} m roll ${(maxRoll * 57.3).toFixed(0)} pitch ${(maxPitch * 57.3).toFixed(0)} ${v.tc}${v.rearLock ? " RL" : ""}${v.frontLock ? " FL" : ""}${tries ? " " + tries + " retries" : ""}`);
  }
  console.log(`${tid} ${rig} [${gear}] ${pass}/${w.obstacles.length}\n  ` + out.join("\n  "));
} else {
  const W = "jeep-wrangler-jl", LINES = [[0, 0], [-0.7, 0.5], [0.7, 0.25]];      // metres to the side, and where the driver's one-metre look at the ground begins
  const n = (o, g, open) => LINES.filter(l => drive(o, W, g, open, l).ok).length;
  let held = 0; const out = [];
  for (const o of w.obstacles) {
    const g = o.rating, pt = obstacleParts(w, o), l35 = n(o, [], false), open = g < 5 && (g < 4 || l35 >= 2) ? n(o, [], true) : 0;
    const taller = k => { pt.set(k); const m = n(o, [], false); pt.set(1); return m; };
    let ok, got = `locked 35s ${l35}/3` + (g < 5 ? `, open ${open}/3` : "");
    if (g >= 5) { const l37 = n(o, ["tire-37", "axle-4.88"], false), big = l37 >= 2 ? 3 : n(o, ["tire-40", "lift-3", "axle-5.13"], false); ok = l35 === 0 && (l37 >= 2 || big >= 2); got += `, 37s ${l37}/3${l37 < 2 ? `, 40s with a lift ${big}/3` : ""}`; }
    else if (g === 4) { const t = l35 >= 2 ? taller(1.15) : 9; ok = l35 >= 2 && t <= 1; got += `, 15% taller ${t}/3`; }
    else if (g === 3) { const t = l35 >= 2 && open > 1 ? taller(1.35) : 9; ok = l35 >= 2 && (open <= 1 || t <= 1); if (t < 9) got += `, a third taller ${t}/3`; }
    else ok = open >= 2 && l35 >= 2;
    if (ok) held++;
    out.push(`${ok ? "holds" : "OFF  "} ${o.kind.padEnd(9)} ${o.name.padEnd(26)} grade ${g}  ${got}`);
  }
  console.log(`${tid} ${w.meta.name}: ${held} of ${w.obstacles.length} obstacles hold their grade\n  ` + out.join("\n  "));
  if (held < w.obstacles.length) process.exitCode = 1;
}
