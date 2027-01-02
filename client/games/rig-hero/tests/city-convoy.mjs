// node tests/city-convoy.mjs [convoy rig] : the convoy rig in the two cities, with their real walls and traffic (js/city.js, js/city-traffic.js) and no
// screen. You drive the tour for four minutes at a town pace, waiting behind cars that stand in your way; the convoy rig follows, then leads.
// Counts what it runs into (a car, a wall, a post) and how well it stays with you.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld, makeRig } from "./harness.mjs";
// the city paints a few signs on a canvas: nothing here looks at them
const paint = new Proxy({}, { set: () => true, get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" || k === "createImageData" ? (a, b, c, d) => ({ data: new Uint8ClampedArray(4 * (c || a) * (d || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document = { fonts: { load: async () => [], check: () => true }, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paint, append() {}, addEventListener() {} }), createElementNS: () => ({ style: {}, addEventListener() {} }) };
globalThis.window = globalThis;
globalThis.location = { search: "" }; globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false }));
const THREE = await import("../vendor/three.module.min.js"), { City } = await import("../js/city.js"), { Convoy } = await import("../js/convoy.js"), { RIG } = await import("../js/rigs.js");
const DT = 1 / 60, MPH = 0.447, YOU = "jeep-wrangler-jl";

export async function cityRun(id, mate, mode, mph, secs = 240) {
  const w = await loadWorld(id); w.restore(); const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))), city = new City(new THREE.Scene(), w, data, "low", null), cars = city.traffic.cars;
  const v = makeRig(w, YOU, [], 20), g = { world: w, scene: new THREE.Scene(), veh: v, rig: RIG[YOU], convoyRig: RIG[mate], gear: new Set(), s: 20, pi: 0, bends: [], done: false, busy: 0, city }, c = g.convoy = new Convoy(g, RIG[mate], null), o = {}, a = {}, b = {};
  c.mode = mode; mode === "lead" ? c.place(33, 1) : c.place(9, -1); const st = { hits: [], caught: 0, gap: 0, t: 0, wide: 0, swings: 0 }; let stop = 0;
  for (; st.t < secs && g.s < w.length - 60; st.t += DT) {
    // you: along the tour, slower for bends, and stopping behind a car in front
    g.pi = w.stayOnPath(v.p[0], v.p[2], g.pi, 90); const s = g.s = w.ns; w.pathAt(s + 4 + v.fwdSpeed * 0.7, o);
    let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e)); let go = mph * MPH / (1 + Math.abs(e) * 2.5);
    for (const d of [12, 20, 30]) { w.pathAt(s + d - 3, a); w.pathAt(s + d + 3, b); const k = Math.abs(Math.atan2(a.hx * b.hz - a.hz * b.hx, a.hx * b.hx + a.hz * b.hz)) / 6; if (k > 0.02) go = Math.min(go, Math.sqrt(4 / k + 6 * (d - 8))); }
    for (const q of cars) if (q.on) { const x = q.x - v.p[0], z = q.z - v.p[2], f = -x * v.m[6] - z * v.m[8]; if (f > 0 && f < 35 && Math.abs(x * v.m[0] + z * v.m[2]) < 2) go = Math.min(go, Math.sqrt(Math.max(0, q.v * q.v + 8 * (f - 7)))); }
    if (mode === "lead") { const m = c.veh, x = m.p[0] - v.p[0], z = m.p[2] - v.p[2], f = -x * v.m[6] - z * v.m[8]; if (f > 0 && f < 35 && Math.abs(x * v.m[0] + z * v.m[2]) < 2) go = Math.min(go, Math.sqrt(Math.max(0, m.fwdSpeed * Math.abs(m.fwdSpeed) + 8 * (f - 7)))); }      // and behind the convoy rig, ahead of you
    v.step(DT, { drive: Math.max(0, Math.min(1, go - v.fwdSpeed)), brake: v.fwdSpeed > go + 0.7 ? Math.min(1, (v.fwdSpeed - go) * 0.5) : go < 0.2 ? 1 : 0, steer: Math.max(-1, Math.min(1, e * 2.5)), reverse: false, handbrake: false });
    if (c.step(DT)) st.caught++;
    if (c.off > 3.5) st.wide += DT; { const q = Math.abs(c.inp.steer) > 0.95 ? Math.sign(c.inp.steer) : 0; if (q && q !== stop) { if (stop) st.swings++; stop = q; } }      // well off the route; from full lock one way to full lock the other
    const was = Math.hypot(c.veh.v[0], c.veh.v[2]); city.step(g, DT); city.solid(g); const lost = was - Math.hypot(c.veh.v[0], c.veh.v[2]); if (lost > 1) st.hits.push(lost / MPH);      // the city stopped it: it ran into something
    st.gap += Math.hypot(v.p[0] - c.veh.p[0], v.p[2] - c.veh.p[2]) * DT; v.events.length = c.veh.events.length = 0;
  }
  st.gap /= st.t; st.far = g.s; st.hits.sort((x, y) => y - x); return st;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  // (You must get well past 1.5 km. Until run 55 you drove into the back of a convoy rig that stood ahead of you, and so shoved it through Boston and into
  // the backs of cars in Salt Lake City. Now that you stop behind it as a person would, the rig as it was stands across a hairpin at 304 m for good.)
  let bad = 0; const mate = process.argv[2] || "ford-bronco";
  for (const [id, mph] of [["k20", 30], ["k21", 25]]) for (const mode of ["follow", "lead"]) {
    const r = await cityRun(id, mate, mode, mph), ok = r.far > 1500 && r.hits.length <= 5 && !(r.hits[0] > 18) && r.gap < 40 && r.caught <= 1; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id} ${mode}, you at up to ${mph} mph: it ran into something ${r.hits.length} times${r.hits.length ? ` (at most ${r.hits[0].toFixed(0)} mph lost)` : ""}, ${r.gap.toFixed(0)} m apart on average over ${(r.far / 1000).toFixed(1)} km, set back ${r.caught} times`);
  }
  // Rigs that need more room than you to turn, and one that steers with all four wheels: neither a full circle at a corner nor a weave down the street
  for (const [rig, mph, wide, swings] of [["unimog", 30, 17, 32], ["gmc-hummer-ev", 35, 16, 30], ["grave-digger", 25, 9, 18]]) {
    const r = await cityRun("k21", rig, "follow", mph), ok = r.wide <= wide && r.swings <= swings; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} k21 ${rig} behind you at up to ${mph} mph: ${r.wide.toFixed(0)} s wide of the route (${wide} at most), from full lock to full lock ${r.swings} times (${swings} at most), set back ${r.caught} times`);
  }
  if (bad) process.exit(1); console.log("City convoy check passed.");
}
