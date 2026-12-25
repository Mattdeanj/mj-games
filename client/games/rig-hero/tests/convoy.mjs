// node tests/convoy.mjs [convoy rig] [trails] [follow|lead] : does the computer's convoy rig keep up? The test driver takes your
// rig down the trail; the convoy rig follows (or leads) with the game's own code (js/convoy.js). Counts how often it has to be
// set back near you: on its side, or left behind. Going over the edge yourself, with it after you, is counted apart.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld, makeRig, Autopilot } from "./harness.mjs";
const { Convoy } = await import(process.env.CONVOY || "../js/convoy.js");
import { hairpins } from "../js/coach.js";
const DT = 1 / 60, V = process.env.V;
export function convoyRun(w, mate, mode, rig = "jeep-wrangler-jl", secs = 3 * 3600) {
  const gear = new Set(["air-lockers"]), v = makeRig(w, rig, ["air-lockers"], 12), ap = new Autopilot(w, v), g = { world: w, veh: v, gear, s: 12, bends: hairpins(w), done: false, busy: 0 };
  const c = new Convoy(g, w._rig(mate), null), st = { over: 0, left: 0, yours: 0, stuck: 0, late: 0, wait: 0, block: 0, you: 0, t: 0, at: [] };
  c.mode = mode; mode === "lead" ? c.place(25, 1) : c.place(1, -1);
  let best = 12, bestT = 0, down = 0, here = 0, last = -99, slow = 0, fell = -99;
  for (let t = 0; t < secs; t += DT) {
    let inp = ap.input(DT); g.s = inp.s; st.t = t;
    // you: wait for a rig that is close in front, and Back to trail when you are down or stuck yourself
    const dx = c.veh.p[0] - v.p[0], dz = c.veh.p[2] - v.p[2], ahead = Math.hypot(dx, dz) < 8.5 && c.ahead();
    if (ahead && slow < 20) { inp = { ...inp, drive: 0, brake: 1, reverse: false }; slow += DT; st.wait += DT; bestT = t; if (slow >= 20) st.block++; }
    v.step(DT, inp);
    if (g.s > best + 1) { best = g.s; bestT = t; slow = 0; }
    down = v.upY < 0.35 ? down + DT : 0;
    if (!(t % 0.5 > DT)) { w.nearestOnPath(v.p[0], v.p[2], -1, 200); if (w.nd > 12 || v.upY < 0.5) fell = t; }      // you went over the edge
    if (down > 2 || t - bestT > 45) { st.you++; here = Math.abs(g.s - last) < 12 ? here + 1 : 0; last = g.s; const to = Math.max(g.s, best) + (here >= 2 ? 10 : -4), o = {}; if (here >= 2) here = 0; w.pathAt(Math.max(0, to), o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); ap.i = Math.round(Math.max(0, to) / w.meta.pathStep); ap.back = ap.charge = ap.stuckT = 0; best = Math.max(best, to); bestT = t; down = 0; slow = 0; }
    const cs = c.s, off = c.off || 0, up = c.veh.upY, note = c.step(DT);
    if (note && /wheels|caught|is out/.test(note)) { const o = /wheels/.test(note), yours = t - fell < 45; st[yours ? "yours" : o ? "over" : "left"]++; const ob = w.obstacles.find(q => cs > q.s0 - 8 && cs < q.s1 + 6); st.at.push([Math.round(cs), yours ? "yours" : o ? "over" : "left", ob ? ob.rating : 0, 'off' + off.toFixed(0), 'up' + up.toFixed(1), 'you' + Math.round(g.s)]); }
    if (c.stuck) st.stuck += DT; if (Math.abs(c.s - g.s) > 40) st.late += DT;
    if (g.s > w.length - 40) break;
  }
  st.s = g.s; return st;
}
// You back up 15 m towards it, as you would for another go at a ledge, then drive on: how near do the two come, and does it follow again?
export function roomRun(w, mate, at, rig = "jeep-wrangler-jl") {
  const gear = new Set(["air-lockers"]), v = makeRig(w, rig, ["air-lockers"], at), g = { world: w, veh: v, gear, s: at, done: false, busy: 0 }, c = new Convoy(g, w._rig(mate), null), o = {};
  const ap = new Autopilot(w, v), gap = () => Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2]) - (c.veh.L + v.L) / 2, tick = inp => { v.step(DT, inp); w.nearestOnPath(v.p[0], v.p[2], -1, 200); g.s = w.ns; c.step(DT); };
  c.place(at - 11, -1); ap.i = Math.round(at / w.meta.pathStep); for (let t = 0; t < 15; t += DT) tick(ap.input(DT));      // rolling, with it behind
  for (let t = 0; t < 2; t += DT) tick({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false });
  let near = 99, went = 0, x = v.p[0], z = v.p[2];
  for (let t = 0; t < 25 && went < 15; t += DT) {
    w.nearestOnPath(v.p[0], v.p[2], -1, 200); w.pathAt(Math.max(0, w.ns - 4), o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading() - Math.PI; e = Math.atan2(Math.sin(e), Math.cos(e));
    tick({ drive: v.fwdSpeed > -1.5 ? -0.5 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -e * 2)), reverse: true, handbrake: false }); near = Math.min(near, gap()); went = Math.hypot(v.p[0] - x, v.p[2] - z);
  }
  ap.i = w.nearestOnPath(v.p[0], v.p[2], -1, 200); for (let t = 0; t < 30; t += DT) tick(ap.input(DT));
  return { near, went, after: gap() };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { RIG } = await import("../js/rigs.js");
  const mate = process.argv[2] || "ford-bronco", ids = (process.argv[3] || "t34,t9,t6,t35").split(","), sum = { over: 0, left: 0, block: 0, yours: 0, km: 0 };
  for (const id of ids) for (const mode of (process.argv[4] || "follow,lead").split(",")) {
    const w = await loadWorld(id); w._rig = q => RIG[q]; const r = convoyRun(w, mate, mode); sum.over += r.over; sum.left += r.left; sum.block += r.block; sum.yours += r.yours; sum.km += r.s / 1000;
    console.log(`${id.padEnd(4)} ${mode.padEnd(6)} ${(r.s / 1000).toFixed(1).padStart(5)} km in ${(r.t / 60).toFixed(0).padStart(3)} min: on its side ${r.over}, left behind ${r.left}, stuck ${r.stuck.toFixed(0)} s, over 40 m away ${(r.late / r.t * 100).toFixed(0)}% of the time, in your way ${r.block} times (${r.wait.toFixed(0)} s), you reset ${r.you}, set back after you went over the edge ${r.yours}` + (V ? "\n   " + r.at.map(a => a.join(":")).join(" ") : ""));
  }
  console.log(`${mate}: ${sum.over + sum.left} set back in ${sum.km.toFixed(0)} km (${sum.over} on its side, ${sum.left} left behind), in your way ${sum.block} times, ${sum.yours} after you went over the edge`);
  let bad = 0;
  { const w = await loadWorld("t34"); w._rig = q => RIG[q]; for (const at of [150, 900, 2500]) { const r = roomRun(w, mate, at), ok = r.near > 1 && r.went > 12 && r.after < 25; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} you back up at ${at} m: it makes room · you got ${r.went.toFixed(0)} m, ${r.near.toFixed(1)} m between the bumpers at the nearest, ${r.after.toFixed(0)} m half a minute after you drove on`); } }
  // The four hardest trails for it: the driver before run 25 was set back every 5 km there, this one every 9 to 10.
  if (sum.km > 50 && (sum.over + sum.left) / sum.km > 0.14) { bad++; console.log("FAIL set back more than once in 7 km"); }
  if (bad) process.exit(1); console.log("Convoy check passed.");
}
