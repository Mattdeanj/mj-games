// node tests/ferry.mjs : the jungle road's river ferry and log bridges (js/crossings.js), driven without a browser.
import { loadWorld, makeRig, Autopilot, run } from "./harness.mjs";
let bad = 0; const check = (name, ok, note = "") => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + name + (note ? "  (" + note + ")" : "")); };
const w = await loadWorld("k10"), X = w.cross, F = X.ferry, said = []; X.onEvent = (type, left) => said.push(type + (left ? " left" : ""));
{ // driven on, carried over, driven off; the rig stays on the deck and dry all the way
  const v = makeRig(w, "jeep-wrangler-jl", [], F.s0 - 60), ap = new Autopilot(w, v); ap.i = Math.round((F.s0 - 60) / w.meta.pathStep); X.meet(v.p[0], v.p[2]); let wet = 0, low = 1e9, held = 0;
  const r = run(w, v, ap, 180, F.s1 + 40, () => { wet = Math.max(wet, v.wade || 0); if (F.state === "sail") { held++; low = Math.min(low, v.p[1] - F.y); } });
  check("the ferry carries a rig across", r.s >= F.s1 + 40, "in " + r.t.toFixed(0) + " s, " + said.join(", ")); check("dry and on its wheels", wet < 0.05 && v.upY > 0.9 && low > 0.2, "lowest " + low.toFixed(2) + " m over the deck, " + (held / 60).toFixed(0) + " s on the water");
}
{ // back the other way: it waits on whichever side the driver is
  const o = w.pathAt(F.s1 + 60, {}), v = makeRig(w, "jeep-wrangler-jl", [], 0); v.place(o.x, o.z, Math.atan2(-o.hx, o.hz)); X.meet(o.x, o.z); check("it waits on the side the rig is set down on", F.bank === 1 && F.at > F.wide / 2);
  const q = w.pathAt(F.s0 - 30, {}); for (let i = 0; i < 60 * 60; i++) X.update(1 / 60, [{ p: [q.x, 0, q.z], speed: 0, L: 4, v: [0, 0, 0] }]); check("it sails back empty for a rig on the other bank", F.bank === 0 && F.state === "wait");
}
{ // nobody is set down in the river, whatever the map or Back to trail asks for
  let in_ = 0; for (let s = F.s0 - 20; s < F.s1 + 20; s += 1) { const k = X.safe(s); if (k > F.s0 - 7.9 && k < F.s1 + 7.9) in_++; } check("Back to trail and the map never set a rig down in the river", !in_);
}
for (const q of X.decks) if (q.k !== "ruin") { // every bridge from both its ends, a touch to each side
  const v = makeRig(w, "jeep-wrangler-jl", [], q.s - q.half - 16), ap = new Autopilot(w, v); ap.i = Math.round((q.s - q.half - 16) / w.meta.pathStep); let low = 1e9; const r = run(w, v, ap, 60, q.s + q.half + 8, () => { low = Math.min(low, v.p[1] - q.y); });
  check("over the " + ({ runs: "two rows of logs", gaps: "deck with planks gone", deck: "long bridge" })[q.k], r.s >= q.s + q.half + 8 && low > -0.1, "in " + r.t.toFixed(0) + " s, lowest " + low.toFixed(2) + " m");
}
console.log(bad ? bad + " failed" : "Ferry and bridges checked."); process.exit(bad ? 1 : 0);
