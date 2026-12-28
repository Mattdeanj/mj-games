// node tests/coach.mjs [rig] [trails] : does the coach get a player out? The made-up player here knows nothing: they follow the
// middle of the trail, hold the gas flat to about 10 mph, touch no switch by themselves, and when stuck do exactly what
// the hint says, a second and a half after it shows. Counts the places where the hints did not get the rig through.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld, makeRig } from "./harness.mjs";
const { Coach } = await import(process.env.COACH || "../js/coach.js");
import { DEFAULT_GEAR, RIG } from "../js/rigs.js";
import { Convoy, STRAP_REACH } from "../js/convoy.js";
const DT = 1 / 60, CRAWL = process.env.CRAWL, V = process.env.V, GEAR = process.env.GEAR === undefined ? DEFAULT_GEAR : process.env.GEAR.split(",").filter(Boolean);      // GEAR="" drives with no gear cards, as a new player does. CRAWL=1 drives in 4L with trail control on and off the pedals. FROM, TO: metres, a part of the trail. MATE=<rig> drives with a convoy rig, MATE_OFF=1 never lets the hints call on it
export function play(w, rig, from, to) {
  const v = makeRig(w, rig, GEAR, from), mate = process.env.MATE || "", o = {}, st = { places: 0, solved: 0, past: 0, over: 0, unsolved: [], hints: {}, time: 0 };
  let i = Math.round(from / w.meta.pathStep), t = 0, s = from, act = null, actT = 0, busy = 0, then = null, back = 0, half = 0, shift = 0, best = from, bestT = 0, place = null, hold = 0, windS = 0;
  const coach = new Coach(); let cool = 0;
  const fresh = () => { v.setTC("4H"); v.rearLock = v.frontLock = v.sway = false; v.pressure = 0; v.mode = "auto"; v.winch = null; shift = 0; half = 0; if (CRAWL) { v.setTC("4L"); v.crawl = true; v.crawlSpeed = 1; } };
  const put = q => { home(); w.pathAt(q, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); v.winch = null; w.boards.length = 0; i = Math.round(q / w.meta.pathStep); back = half = busy = 0; act = null; then = null; coach.stuckT = coach.slowT = 0; s = q; if (c) c.placeBehind(); v.step(DT, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }); };
  // the convoy rig follows, and is sent ahead and strapped on when the hints say so
  const g = { world: w, veh: v, gear: new Set(), s: from, bends: [], done: false, busy: 0 }, c = mate ? new Convoy(g, RIG[mate], null) : null; let waitM = 0;
  if (c) { c.placeBehind(); const own = v.step.bind(v); v.step = (dt, inp) => { own(dt, inp); g.s = s; c.step(dt); }; }
  const ready = () => { const a = v.hook(1, []), b = c.veh.hook(-1, []); return c.ahead() && c.veh.speed < 0.5 && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < STRAP_REACH; };
  const hook = () => { c.strapOn(); coach.easy(); };
  const home = () => { waitM = 0; if (c) { c.unstrap(); c.mode = "follow"; } };
  fresh(); w.boards.length = 0;
  const does = id => {
    if (id === "4H" || id === "4L") { hold = 0.6; then = () => v.setTC(id); }
    else if (id === "boards") { busy = 3; then = () => { const fx = -v.m[6], fz = -v.m[8], l = Math.hypot(fx, fz) || 1; for (const wh of v.wheels) { w.boards.push({ x: wh.cx + fx / l * 0.45, z: wh.cz + fz / l * 0.45, ax: fx / l, az: fz / l, hl: 0.62, hw: 0.2 }); } for (const wh of v.wheels) { wh.sink *= 0.4; w.fill(wh.px, wh.pz, 0.8, 0.5); } }; }
    else if (id === "dig") { busy = 5; then = () => { for (const wh of v.wheels) { wh.sink = 0; w.fill(wh.px, wh.pz, 1.1, 0.15); } }; }
    else if (id === "air") { busy = 0; v.pressure = Math.min(2, v.pressure + 1); }
    else if (id.startsWith("mode-")) v.mode = id.slice(5);
    else if (id === "rear") v.rearLock = true; else if (id === "front") v.frontLock = true; else if (id === "sway") v.sway = true;
    else if (id === "half") { back = 2.5; half = 12; }
    else if (id === "run") { back = 3; v.crawl = false; }
    else if (id === "line") { back = 3; shift = shift > 0 ? -0.8 : 0.8; }
    else if (id === "mate") { c.mode = "lead"; waitM = 40; }
    else if (id === "strap") hook();
    else if (id === "past") { put(Math.max(s, best) + 10); best = Math.max(s, best); bestT = t; }      // Back to trail, which then sets the rig down past the spot
    else if (id === "winch") { w.pathAt(Math.min(w.length, s + 22), o); const y = w.height(o.x, o.z), d = Math.hypot(o.x - v.p[0], y - v.p[1], o.z - v.p[2]); v.winch = { ax: o.x, ay: y + 0.3, az: o.z, len: Math.max(1.5, d - 0.15), pull: true, auto: true, end: 1, tension: 0, dist: d }; windS = s; }
  };
  const done = ok => { if (!place) return; home(); if (place.did.some(x => x === "mate" || x === "strap")) { st.pulls = (st.pulls || 0) + 1; if (ok && !place.did.includes("past")) st.pulled = (st.pulled || 0) + 1; } st.places++; if (ok) { st.solved++; if (place.did.includes("past")) st.past++; } else st.unsolved.push([Math.round(place.s), place.did.join(">")]); st.time += t - place.t; if (V) console.log((ok ? "  out   " : "  NOT   ") + Math.round(place.s) + " " + (t - place.t).toFixed(0) + "s " + place.did.join(" > ")); place = null; };
  while (s < to && t < 5 * 3600) {
    t += DT; i = w.nearestOnPath(v.p[0], v.p[2], i, 60); w.pathAt(w.ns, o); s = w.ns + (v.p[0] - o.x) * o.hx + (v.p[2] - o.z) * o.hz;
    if (s > best + 0.5) { best = s; bestT = t; }
    if (place && s > place.s + 8) done(true);
    if (!place && place === null && s > (st.last ?? -99) + 40 && (v.rearLock || v.pressure || CRAWL && !v.crawl || v.tc !== (CRAWL ? "4L" : "4H") || v.mode !== "auto" || v.sway)) { fresh(); }
    if (v.winch && (s > windS + 14 || Math.hypot(v.winch.ax - v.p[0], v.winch.az - v.p[2]) < 6)) v.winch = null;
    if (w.boards.length && !w.boards.some(b => Math.hypot(b.x - v.p[0], b.z - v.p[2]) < 6)) w.boards.length = 0;
    // on its side, or a minute and a half without getting past: this is where a player gives up and taps Back to trail
    if (v.upY < 0.35) { st.over++; if (V) console.log("  over  " + Math.round(s) + (place ? " after " + place.did.join(" > ") : "")); place = null; st.last = best; put(best + 10); best += 10; bestT = t; fresh(); continue; }
    if (t - bestT > 90 || place && t - place.t > 150) { if (!place) place = { s, t: bestT, did: ["(no hint)"] }; done(false); st.last = best; put(best + 10); best += 10; bestT = t; fresh(); continue; }
    if (waitM > 0) { waitM -= DT; bestT = t; if (waitM < 39 && ready()) { waitM = 0; hook(); if (V) console.log("      strap on after " + (40 - waitM).toFixed(0) + " s"); } else if (waitM <= 0) { c.mode = "follow"; if (V) console.log("      never got ahead"); } v.step(DT, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }); continue; }
    if (busy > 0 || hold > 0) { busy -= DT; hold -= DT; if (busy <= 0 && hold <= 0 && then) { then(); then = null; } v.step(DT, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }); continue; }
    w.pathAt(s + 3.5 + Math.abs(v.fwdSpeed) * 0.9, o);
    let e = Math.atan2(o.x - o.hz * shift - v.p[0], -(o.z + o.hx * shift - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e));
    const target = Math.abs(e) > 0.35 ? 2 : 4.5; let drive = v.fwdSpeed < target ? 1 : 0, brake = v.fwdSpeed > target + 1 ? 0.5 : 0, steer = Math.max(-1, Math.min(1, e * 2.2));
    if (back > 0) { back -= DT; drive = -0.5; brake = 0; steer = -steer * 0.5; } else if (half > 0) { half -= DT; drive = Math.min(drive, 0.5); }
    if (v.crawl && back <= 0) drive = brake = 0;      // feet off the pedals
    v.step(DT, { drive, brake, steer, reverse: drive < 0, handbrake: false });
    coach.watch(DT, v, drive, false, s); cool -= DT;
    if (act) { actT -= DT; if (actT <= 0) { const id = act; act = null; if (place) place.did.push(id); does(id); } }
    else if (cool <= 0 && back <= 0 && !(c && c.strap && c.pulling && coach.stuck < 10)) {
      const a = coach.next(v, { drive, has: id => GEAR.indexOf(id) >= 0, boards: w.boards.length, past: "Back to trail", mate: c && !process.env.MATE_OFF && !c.strap ? { name: c.rig.name, ready: ready() } : null });
      if (a) { if (!place) { place = { s, t, did: [] }; st.last = s; } act = a.do; actT = 1.5; cool = 6; }
    }
  }
  st.t = t; st.s = s; return st;
}
// Creeping on soft ground with the gas flat is not quite stuck, but it needs the same words: a Hummer EV on street pressure in sand.
async function creeps() {
  const w = await loadWorld("t17"); w.restore(); const flat = Object.assign(Object.create(w), { surface: () => 2, ground: () => 0, height: () => 0, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; } });
  const v = makeRig(flat, "gmc-hummer-ev", [], 0), coach = new Coach(), said = []; v.place(0, 0, 0); v.setTC("4H"); let cool = 0;
  for (let t = 0; t < 40; t += DT) {
    v.step(DT, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); coach.watch(DT, v, 1, false); cool -= DT;
    const a = cool <= 0 && coach.next(v, { drive: 1, has: () => false, boards: 0, past: "" }); if (!a) continue;
    said.push(a.do); cool = 4; if (a.do === "air") v.pressure = Math.min(2, v.pressure + 1); else if (a.do.startsWith("mode-")) v.mode = a.do.slice(5);
  }
  console.log(`creeping in sand: told ${said.join(", ") || "nothing"}; ${(v.fwdSpeed / 0.447).toFixed(0)} mph after 40 s`);
  if (!said.includes("air") || v.fwdSpeed < 8) { console.log("FAIL a rig that creeps through sand should be told to air down, and get going"); process.exit(1); }
}
// A small engine on 40s, on a grade up high: high range has no pull left there, and low range is the only thing that helps.
async function labours() {
  const w = await loadWorld("t17"), G = 0.22; let bad = 0;
  const hill = Object.assign(Object.create(w), { meta: { ...w.meta, elevMin: 3000 }, surface: () => 0, ground: (x, z) => 3200 - z * G, height: (x, z) => 3200 - z * G, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false, normal: (x, z, o) => { const l = Math.hypot(1, G); o[0] = 0; o[1] = 1 / l; o[2] = G / l; return o; } });
  for (const [rig, gear, want] of [["willys-mb", ["tire-40", "lift-3"], true], ["jeep-wrangler-jl", [], false]]) {
    const v = makeRig(hill, rig, gear, 0), coach = new Coach(), said = []; v.place(0, 0, 0); v.setTC("4H"); let cool = 0;
    for (let t = 0; t < 25; t += DT) {
      v.step(DT, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); coach.watch(DT, v, 1, false); cool -= DT;
      const a = cool <= 0 && (coach.stuck > 1.2 || coach.creeping) && coach.next(v, { drive: 1, has: () => false, boards: 0, past: "" }); if (!a) continue;
      said.push(a.do); cool = 4; if (a.do === "4L") v.setTC("4L");
    }
    console.log(`${rig} up a 22% grade at 10,500 ft: told ${said.join(", ") || "nothing"}; ${(v.fwdSpeed / 0.447).toFixed(1)} mph after 25 s`);
    if ((said[0] === "4L") !== want || said.length > 1 || v.fwdSpeed < 2) bad++;
  }
  if (bad) { console.log("FAIL a rig out of pull should be told to use low range, first and only that, and one with pull to spare nothing"); process.exit(1); }
  // trail control on and feet off the pedals, up a 20% grade to a bank it cannot climb: still stuck, still told what to do. Without the bank, nothing is said
  for (const bank of [true, false]) {
    const y = z => 3200 - z * 0.2 + (bank ? Math.max(0, Math.min(3, (-6 - z) * 3)) : 0), slope = Object.assign(Object.create(hill), { ground: (x, z) => y(z), height: (x, z) => y(z), normal: (x, z, o) => { const g = (y(z - 0.1) - y(z + 0.1)) / 0.2, l = Math.hypot(1, g); o[0] = 0; o[1] = 1 / l; o[2] = g / l; return o; } });
    const v = makeRig(slope, "jeep-wrangler-jl", [], 0), coach = new Coach(), said = []; v.place(0, 0, 0); v.setTC("4L"); v.crawl = true; v.crawlSpeed = 1; let cool = 0;
    for (let t = 0; t < 30; t += DT) { v.step(DT, { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }); coach.watch(DT, v, 0, false, -v.p[2]); cool -= DT; const a = cool <= 0 && (coach.stuck > 1.2 || coach.creeping) && coach.next(v, { drive: 0, has: () => false, boards: 0, past: "" }); if (a) { said.push(a.do); cool = 4; } }
    console.log(`trail control ${bank ? "into a bank" : "up a 20% grade"}: told ${said.join(", ") || "nothing"}`); if (said.length > 0 !== bank) { console.log("FAIL a rig stuck on trail control should be told what to do, and one that climbs should not"); process.exit(1); }
  }
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  await creeps(); await labours();
  const rig = process.argv[2] || "jeep-wrangler-jl", ids = (process.argv[3] || fs.readdirSync(path.join(ROOT, "data")).filter(f => /^t\d+$/.test(f)).join()).split(","), sum = { places: 0, solved: 0, past: 0, over: 0, time: 0, obs: 0 }, plain = [];
  for (const id of ids) {
    const w = await loadWorld(id), r = play(w, rig, +(process.env.FROM || 0), Math.min(w.length - 15, +(process.env.TO || 1e9))), inOb = q => w.obstacles.find(ob => q > ob.s0 - 8 && q < ob.s1 + 4);
    const off = r.unsolved.filter(u => !inOb(u[0])); for (const u of off) plain.push(id + " " + u[0] + " " + u[1]);
    sum.places += r.places; sum.solved += r.solved; sum.past += r.past; sum.over += r.over; sum.pulls = (sum.pulls || 0) + (r.pulls || 0); sum.pulled = (sum.pulled || 0) + (r.pulled || 0); sum.time += r.time;
    console.log(`${id.padEnd(4)} stuck at ${String(r.places).padStart(3)} places, the hints got it out of ${String(r.solved).padStart(3)}, on its side ${r.over}; not out: ${r.unsolved.map(u => u[0] + (inOb(u[0]) ? "(" + inOb(u[0]).rating + ")" : "")).join(", ")}`);
  }
  console.log(`${rig}: stuck at ${sum.places}, out of ${sum.solved} (${sum.past} of them by being set down past it), ${(sum.time / Math.max(1, sum.places)).toFixed(0)} s a place, on its side ${sum.over}${process.env.MATE ? `; the convoy rig was asked at ${sum.pulls} and got it out of ${sum.pulled}` : ""}; plain trail not out ${plain.length}\n` + (V ? plain.join("\n") : ""));
  if (sum.solved < 0.96 * sum.places) { console.log("FAIL the hints leave the rig stuck too often"); process.exit(1); }
  console.log("Coach check passed.");
}
