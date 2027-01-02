// node tests/convoy.mjs [convoy rig] [trails] [follow|lead] : does the computer's convoy rig keep up? The test driver takes your
// rig down the trail; the convoy rig follows (or leads) with the game's own code (js/convoy.js). Counts how often it has to be
// set back near you: on its side, or left behind. Going over the edge yourself, with it after you, is counted apart.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld, makeRig, Autopilot } from "./harness.mjs";
const { Convoy } = await import(process.env.CONVOY || "../js/convoy.js");
import { hairpins } from "../js/coach.js";
const DT = 1 / 60, V = process.env.V;
export function convoyRun(w, mate, mode, rig = "jeep-wrangler-jl", secs = 3 * 3600, from = 12, to = w.length - 40) {
  const gear = new Set(["air-lockers"]), v = makeRig(w, rig, ["air-lockers"], from), ap = new Autopilot(w, v), g = { world: w, veh: v, gear, s: from, bends: hairpins(w), done: false, busy: 0 };
  const c = new Convoy(g, w._rig(mate), null), st = { over: 0, left: 0, yours: 0, stuck: 0, late: 0, wait: 0, block: 0, you: 0, t: 0, at: [] };
  c.mode = mode; mode === "lead" ? c.place(from + 13, 1) : c.place(Math.max(1, from - 11), -1);
  if (from > 12) ap.i = Math.round(from / w.meta.pathStep);
  let best = from, bestT = 0, down = 0, here = 0, last = -99, slow = 0, fell = -99;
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
    if (g.s > to) break;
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
// You turn round and drive the trail back towards it: how long does it hold you up, and does it follow you that way?
export function backRun(w, mate, at, rig = "jeep-wrangler-jl") {
  const v = makeRig(w, rig, ["air-lockers"], at), g = { world: w, veh: v, gear: new Set(["air-lockers"]), s: at, bends: [], done: false, busy: 0 }, c = new Convoy(g, w._rig(mate), null), o = {}, ap = new Autopilot(w, v);
  c.place(at - 11, -1); let i = ap.i = w.nearestOnPath(v.p[0], v.p[2], -1, 200), held = 0; const tick = inp => { v.step(DT, inp); i = w.nearestOnPath(v.p[0], v.p[2], i, 60); g.s = w.ns; c.step(DT); };
  for (let t = 0; t < 90 && g.s < at + 60; t += DT) tick(ap.input(DT)); for (let t = 0; t < 2; t += DT) tick({ drive: 0, brake: 1, steer: 0 });
  v.frontLock = v.rearLock = false; v.setTC("4H"); w.pathAt(g.s, o); v.place(o.x, o.z, Math.atan2(-o.hx, o.hz)); const from = g.s;
  for (let t = 0; t < 60 && g.s > 8; t += DT) {
    const dx = c.veh.p[0] - v.p[0], dz = c.veh.p[2] - v.p[2], h = v.heading(), on = dx * Math.sin(h) - dz * Math.cos(h), shut = on > 0 && on < 8.5 + Math.max(0, v.fwdSpeed) * 0.6 && Math.abs(dx * Math.cos(h) + dz * Math.sin(h)) < v.halfTrack + c.veh.halfTrack + 0.5; if (shut) held += DT;
    w.pathAt(Math.max(0, g.s - 4 - v.fwdSpeed * 0.6), o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - h; e = Math.atan2(Math.sin(e), Math.cos(e)); const nudge = shut && t % 2 < 1;      // in your way: a touch of gas, and off it
    tick({ drive: shut ? (nudge ? 0.25 : 0) : Math.max(0, Math.min(1, 0.15 + (4.5 / (1 + Math.abs(e) * 1.5) - v.fwdSpeed) * 0.8)), brake: shut && !nudge ? 1 : 0, steer: Math.max(-1, Math.min(1, e * 2.2)), reverse: false, handbrake: false });
  }
  return { held, back: from - g.s, after: Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2]), behind: !c.ahead() };
}
// On a road: a computer racer drives your rig at a brisk pace, then you brake hard to a stop. Does the convoy rig stay with you, on
// the road, and stop short of you?
export async function roadRun(id, mate, mode, from = 20, rig = "jeep-wrangler-jl", dist = 1800) {
  const { Racer } = await import("../js/race-core.js"), { RIG } = await import("../js/rigs.js"), w = await loadWorld(id); w.restore(); w._rig = q => RIG[q];
  const s0 = (w.startS || 0) + from, r = new Racer(w, RIG[rig], ["air-lockers"], "medium", { finish: Math.min(w.length + 400, s0 + dist + 400) }); r.stand(s0, 0);
  const v = r.veh, g = { world: w, veh: v, gear: new Set(["air-lockers"]), s: s0, bends: [], done: false, busy: 0 }, c = new Convoy(g, RIG[mate], null), st = { caught: 0, far: 0, off: 0, near: 99, km: 0, t: 0 };
  c.mode = mode; mode === "lead" ? c.place(s0 + 25, 1) : c.place(s0 - 11, -1); let x = v.p[0], z = v.p[2];
  const tick = () => {
    w.nearestOnPath(v.p[0], v.p[2], -1, 200); g.s = w.ns; if (c.step(DT)) st.caught++; st.t += DT; st.km += Math.hypot(v.p[0] - x, v.p[2] - z) / 1000; x = v.p[0]; z = v.p[2];
    const d = Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z); if (d > 60) st.far += DT; w.nearestOnPath(c.veh.p[0], c.veh.p[2], -1, 200); if (w.nd > w.halfAt(Math.min(w.px.length - 1, c.i)) + 0.3) st.off += DT; return d;
  };
  for (let t = 0; t < 400 && st.km < dist / 1000; t += DT) { r.step(DT, t); tick(); }
  st.mph = st.km / st.t * 1000 / 0.447; st.was = v.fwdSpeed / 0.447; let d; for (let t = 0; t < 14; t += DT) { v.step(DT, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }); d = tick(); st.near = Math.min(st.near, d - (c.veh.L + v.L) / 2); }
  st.end = d; st.sp = Math.abs(c.veh.fwdSpeed); return st;
}
// You, along the middle of the road at a steady speed (m/s), 0 to brake to a stop.
function cruise(w, v, s, sp) {
  const o = w.pathAt((s + 4 + v.fwdSpeed * 0.7) % w.length, {}); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e));
  v.step(DT, { drive: Math.max(0, Math.min(1, sp - v.fwdSpeed)), brake: sp ? 0 : 1, steer: Math.max(-1, Math.min(1, e * 2.5)), reverse: false, handbrake: false });
}
// Over the line of a circuit at 30 mph, from 250 m before it to 300 m after: it stays with you, and is not set back.
export async function lineRun(id, mate, mode) {
  const { RIG } = await import("../js/rigs.js"), w = await loadWorld(id); w.restore(); w._rig = q => RIG[q]; const s0 = w.length - 250, v = makeRig(w, "jeep-wrangler-jl", [], s0), g = { world: w, veh: v, gear: new Set(), s: s0, bends: [], done: false, busy: 0 }, c = new Convoy(g, RIG[mate], null);
  c.mode = mode; mode === "lead" ? c.place(s0 + 15, 1) : c.place(s0 - 11, -1); let caught = 0, far = 0;
  for (let t = 0; t < 42; t += DT) {
    w.nearestOnPath(v.p[0], v.p[2], -1, 200); g.s = w.ns; cruise(w, v, g.s, 13.4); if (c.step(DT)) caught++; far = Math.max(far, Math.hypot(v.p[0] - c.veh.p[0], v.p[2] - c.veh.p[2]));
  }
  return { caught, far, s: g.s };
}
// A city car pulls in between you and it and stands there, then drives off: it stops short of the car, and comes on after.
export async function carRun(mate) {
  const { RIG } = await import("../js/rigs.js"), w = await loadWorld("k20"); w.restore(); w._rig = q => RIG[q];
  const v = makeRig(w, "jeep-wrangler-jl", [], 40), car = { on: false, x: 0, z: 0, tx: 1, tz: 0, v: 0 }, g = { world: w, veh: v, gear: new Set(), s: 40, bends: [], done: false, busy: 0, city: { traffic: { cars: [car], all: [car], spots: [car] } } }, c = new Convoy(g, RIG[mate], null);
  c.place(29, -1); let near = 99, stood = 99, since = 0, end = 0;
  for (let t = 0; t < 45; t += DT) {
    w.nearestOnPath(v.p[0], v.p[2], -1, 200); g.s = w.ns; cruise(w, v, g.s, g.s < 230 ? 11 : 0); c.step(DT);
    if (!since && c.s > 180) { const q = c.cr[c.cr.length - 2]; car.on = true; car.x = q[0]; car.z = q[1]; since = t; }
    if (car.on) { near = Math.min(near, Math.hypot(car.x - c.veh.p[0], car.z - c.veh.p[2])); if (t > since + 8) { stood = Math.abs(c.veh.fwdSpeed); car.on = false; } } end = Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2]);
  }
  return { near, stood, end };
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
  for (const [id, at] of [["t34", 720], ["t10", 1600], ["t17", 1000]]) { const w = await loadWorld(id); w.restore(); w._rig = q => RIG[q]; const r = backRun(w, mate, at), ok = r.held < 14 && r.behind && r.after < 130 && r.back > 100; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} you turn round on ${id} and drive back: held up ${r.held.toFixed(0)} s, ${r.back.toFixed(0)} m back in a minute, it is ${r.after.toFixed(0)} m ${r.behind ? "behind" : "ahead of"} you`); }
  // The four hardest trails for it: the driver before run 25 was set back every 5 km there, this one every 9 to 10.
  if (sum.km > 50 && (sum.over + sum.left) / sum.km > 0.14) { bad++; console.log("FAIL set back more than once in 7 km"); }
  // Two tight switchbacks, and two sandy starts: the places where it was left behind every time before run 45.
  for (const [id, mate, from, to] of [["t9", "ford-bronco", 9150, 9600], ["t9", "cybertruck", 9150, 9600], ["t9", "ford-bronco", 12200, 12650], ["t17", "cybertruck", 20, 350], ["t18", "cybertruck", 40, 370]]) {
    const w = await loadWorld(id); w.restore(); w._rig = q => RIG[q]; const q = convoyRun(w, mate, "follow", undefined, 900, from, to), n = q.over + q.left, ok = !n && q.s > to; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id} ${from} to ${to} m, ${mate}: set back ${n} times`);
  }
  // On roads and in cities (before run 36 it never went over 20 mph there, and was set back behind you every 200 to 300 m)
  for (const [id, mate, mode, from] of [["k6", "ford-bronco", "follow"], ["k7", "toyota-fj40", "follow"], ["k21", "ford-bronco", "follow"], ["k20", "ford-bronco", "follow"], ["k5", "ford-bronco", "follow", 400], ["k6", "ford-bronco", "lead"], ["k5", "ford-bronco", "lead", 400]]) {
    const r = await roadRun(id, mate, mode, from), ok = !r.caught && r.far / r.t < 0.12 && r.off < 2 && r.near > 1 && r.end < 45 && r.sp < 0.3; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} road ${id} ${mode}: you at ${r.mph.toFixed(0)} mph, it is set back ${r.caught} times, over 60 m away ${(r.far / r.t * 100).toFixed(0)}% of the time, off the road ${r.off.toFixed(1)} s · you brake hard from ${r.was.toFixed(0)} mph: ${r.near.toFixed(1)} m between the bumpers at the nearest, ${r.end.toFixed(0)} m apart after`);
  }
  { const r = await carRun(mate), ok = r.near > 4.5 && r.stood < 0.3 && r.end < 20; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} a city car stands in its way: it stops ${r.near.toFixed(1)} m from the middle of it, and is ${r.end.toFixed(0)} m behind you once the car has gone`); }
  for (const mode of ["follow", "lead"]) { const r = await lineRun("k5", mate, mode), ok = !r.caught && r.far < 45 && r.s < 600; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} over the line of a circuit, ${mode}: set back ${r.caught} times, ${r.far.toFixed(0)} m apart at the most`); }
  if (bad) process.exit(1); console.log("Convoy check passed.");
}
