// node tests/obstacles.mjs <trail> [rig] [gear,gear] : the autopilot takes each named obstacle on its own
// OPEN=1 keeps both lockers off the whole way, to show which obstacles need them
import { loadWorld, makeRig, Autopilot, run } from "./harness.mjs";
const [tid, rig = "jeep-wrangler-jl", gear = ""] = process.argv.slice(2);
const w = await loadWorld(tid); let pass = 0, out = [];
for (const o of w.obstacles) {
  const v = makeRig(w, rig, gear ? gear.split(",") : [], 0), ap = new Autopilot(w, v);
  const p = {}; w.pathAt(o.s0 - 14, p); v.place(p.x, p.z, Math.atan2(p.hx, -p.hz)); ap.i = Math.round((o.s0 - 14) / w.meta.pathStep);
  let maxRoll = 0, maxPitch = 0;
  const r = run(w, v, ap, 240, o.s1 + 4, () => { if (process.env.OPEN) { v.rearLock = false; v.frontLock = false; } maxRoll = Math.max(maxRoll, Math.abs(v.roll)); maxPitch = Math.max(maxPitch, Math.abs(v.pitch)); });
  const ok = r.s >= o.s1 + 4 && v.upY > 0.4; if (ok) pass++;
  out.push(`${ok ? "pass" : "FAIL"} ${o.kind.padEnd(9)} ${o.name.padEnd(24)} ${r.t.toFixed(0).padStart(3)}s for ${(o.s1 - o.s0 + 18).toFixed(0)} m  at ${(r.s - o.s0).toFixed(0)} m roll ${(maxRoll * 57.3).toFixed(0)} pitch ${(maxPitch * 57.3).toFixed(0)} ${v.tc}${v.rearLock ? " RL" : ""}${v.frontLock ? " FL" : ""}`);
}
console.log(`${tid} ${rig} [${gear}] ${pass}/${w.obstacles.length}\n  ` + out.join("\n  "));
