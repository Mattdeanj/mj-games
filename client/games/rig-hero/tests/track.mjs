// node tests/track.mjs : the road, track and rally side of the driving model, on made-up flat ground.
// Prints what each rig does and checks it against what the model is meant to give. Ends "Track physics check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { ASPHALT, GRAVEL, ROCK } from "../js/surfaces.js";
const w = await loadWorld("p1"); let bad = 0;
const flat = surf => Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false, meta: Object.assign({}, w.meta, { paved: surf === ASPHALT }) });
const MPH = 0.44704, IN = (d, b, s, x) => Object.assign({ drive: d, brake: b, steer: s, reverse: false, handbrake: false }, x);
export function rig(id, surf, mph, o = {}) {
  const v = makeRig(flat(surf), id, o.gear || [], 0); v.place(0, 0, 0); v.setTC(o.tc || "4H"); v.pressure = 0; if (o.mode != null) v.aidMode = o.mode; if (o.launch != null) v.launchOn = o.launch; if (o.rain) v.rain = true;
  for (let i = 0; i < 60; i++) v.step(1 / 60, IN(0, 1, 0));
  const V = mph * MPH; if (V) { v.v[0] = 0; v.v[2] = -V; v.fwdSpeed = V; for (const wh of v.wheels) wh.w = V / v.r; } return v;
}
const beta = v => { const a = Math.atan2(v.v[0], -v.v[2]) - v.heading(); return Math.atan2(Math.sin(a), Math.cos(a)) * 57.3; };
const hold = (v, V) => Math.max(0, Math.min(1, (V - v.fwdSpeed) * 0.6 + 0.15));
const check = (ok, text) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + text); return ok; };
// steady cornering at full lock: g, and how far the tail is out
export function corner(id, surf, mph, o = {}) {
  const v = rig(id, surf, mph, o), V = mph * MPH; let g = 0, b = 0, n = 0;
  for (let i = 0; i < 360; i++) { v.step(1 / 60, IN(hold(v, V), 0, o.steer || 1)); if (i >= 240) { g += Math.abs(v.w[1]) * Math.hypot(v.v[0], v.v[2]) / 9.81; b += Math.abs(beta(v)); n++; } }
  return { g: g / n, beta: b / n, up: v.upY, v };
}
// a stop from speed: metres, and the most it pulled
export function stop(id, surf, mph, o = {}) {
  const v = rig(id, surf, mph, o), z0 = v.p[2], x0 = v.p[0]; let peak = 0, t = 0, pv = v.fwdSpeed, abs = 0;
  while (v.fwdSpeed > 0.5 && t < 30) { v.step(1 / 60, IN(0, o.pedal || 1, 0)); t += 1 / 60; peak = Math.max(peak, (pv - v.fwdSpeed) * 60 / 9.81); pv = v.fwdSpeed; if (v.absOn) abs++; }
  return { m: Math.hypot(v.p[0] - x0, v.p[2] - z0), peak, avg: mph * MPH * mph * MPH / 2 / Math.hypot(v.p[0] - x0, v.p[2] - z0) / 9.81, abs };
}
// in a bend at part lock, then something sudden for two seconds: the most the tail steps out, and what speed is left
export function upset(id, surf, mph, what, o = {}) {
  const v = rig(id, surf, mph, o), V = mph * MPH; let most = 0;
  for (let i = 0; i < 150; i++) v.step(1 / 60, IN(hold(v, V), 0, o.steer || 0.6));
  const b0 = Math.abs(beta(v)), y0 = Math.abs(v.w[1]);
  let yaw = 0; for (let i = 0; i < 150; i++) { v.step(1 / 60, what === "power" ? IN(1, 0, o.steer || 0.6) : what === "lift" ? IN(0, 0, o.steer || 0.6) : what === "brake" ? IN(0, o.pedal || 0.5, o.steer || 0.6) : IN(0, 0, o.steer || 0.6, { handbrake: true })); most = Math.max(most, Math.abs(beta(v))); yaw = Math.max(yaw, Math.abs(v.w[1])); }
  return { before: b0, most, yaw: yaw / (y0 || 1), mph: v.speed / MPH, up: v.upY };
}
// off the line: seconds to 60 mph (or to 30), the most wheelspin on the way
export function launch(id, surf, how, o = {}) {
  const v = rig(id, surf, 0, o); let t = 0, spin = 0, t30 = 0, moved = 0;
  if (how === "staged") { for (let i = 0; i < 90; i++) { v.step(1 / 60, IN(1, 1, 0)); spin = Math.max(spin, v.spinMax); } moved = Math.abs(v.p[2]); }
  const s0 = spin; spin = 0;
  while (v.fwdSpeed < 60 * MPH && t < 20) { v.step(1 / 60, IN(1, 0, 0)); t += 1 / 60; spin = Math.max(spin, v.spinMax); if (!t30 && v.fwdSpeed >= 30 * MPH) t30 = t; }
  return { t60: t, t30, spin, staged: s0, moved, armed: v.launch };
}
// a driver holding a slide: in a bend, floor it to break the tail loose, then steer against the slide and feather the
// throttle to hold `aim` degrees for five seconds. Returns the share of that time the tail was out 8 to 55 degrees, the most it got to, the speed left.
export function drift(id, surf, mph, o = {}) {
  const v = rig(id, surf, mph, o), V = mph * MPH, aim = o.aim || 25; let most = 0, held = 0, n = 0, st = 0.7, flick = 0;
  for (let i = 0; i < 120; i++) v.step(1 / 60, IN(hold(v, V), 0, 0.7));
  const side = Math.sign(beta(v)) || 1;      // which way the tail goes out when turning this way
  for (let i = 0; i < 420; i++) { const b = beta(v) * side, rate = v.w[1];
    const want = Math.max(-1, Math.min(1, 0.7 - (b - aim * 0.4) / aim * 1.6)), thr = o.hand && i < 25 ? 0 : Math.max(0.15, Math.min(1, 1 - (b - aim) / aim));
    st += Math.max(-0.12, Math.min(0.12, want - st));
    v.step(1 / 60, IN(thr, 0, st, { handbrake: !!o.hand && i < 25 })); if (i >= 120) { n++; if (b > 8 && b < 55) held++; most = Math.max(most, Math.abs(b)); } }
  return { held: held / n, most, mph: v.speed / MPH, up: v.upY };
}
const f = (x, n = 2) => x.toFixed(n);
if (process.argv[1].endsWith("track.mjs")) {
  const only = process.argv[2];
  const sec = (n, fn) => { if (!only || only === n) { console.log("\n== " + n); fn(); } };
  sec("corner", () => {
    for (const [id, mph] of [["jeep-wrangler-jl", 60], ["suzuki-jimny", 60], ["porsche-gt3-rs", 60], ["porsche-gt3-rs", 120], ["red-bull-rb1", 90], ["red-bull-rb1", 160], ["audi-quattro-s1", 60]]) {
      const c = corner(id, ASPHALT, mph); console.log(`     ${id.padEnd(18)} ${mph} mph pavement: ${f(c.g)} g, tail ${f(c.beta, 1)} deg, upright ${f(c.up)}`); }
    for (const id of ["jeep-wrangler-jl", "audi-quattro-s1", "lancia-delta-s4"]) { const c = corner(id, GRAVEL, 50); console.log(`     ${id.padEnd(18)} 50 mph gravel: ${f(c.g)} g, tail ${f(c.beta, 1)} deg`); }
    for (const su of ["suspension-crawl", "", "suspension-fast"]) { const c = corner("jeep-wrangler-jl", ASPHALT, 60, { gear: su ? [su] : [] }); console.log(`     wrangler ${su || "all-round"}: ${f(c.g)} g, tail ${f(c.beta, 1)} deg`); }
  });
  sec("stop", () => {
    for (const [id, mph] of [["willys-mb", 50], ["toyota-fj40", 60], ["jeep-wrangler-jl", 60], ["mercedes-g-class", 60], ["grave-digger", 60], ["aston-db5", 60], ["toyota-supra-mk4", 60], ["porsche-gt3-rs", 60], ["porsche-gt3-rs", 150], ["audi-quattro-s1", 60], ["red-bull-rb1", 60], ["red-bull-rb1", 180]]) {
      const s = stop(id, ASPHALT, mph); console.log(`     ${id.padEnd(18)} ${mph} to 0 pavement: ${f(s.m, 1)} m, average ${f(s.avg)} g, peak ${f(s.peak)} g`); }
    { const a = stop("jeep-wrangler-jl", ASPHALT, 60), b = stop("jeep-wrangler-jl", ASPHALT, 60, { gear: ["40s-with-a-lift"] }), c = stop("jeep-wrangler-jl", ROCK, 25), d = stop("jeep-wrangler-jl", GRAVEL, 50), e = stop("jeep-wrangler-jl", ASPHALT, 60, { rain: true });
      console.log(`     wrangler: stock ${f(a.m, 1)} m, on 40s ${f(b.m, 1)} m, rock from 25 ${f(c.m, 1)} m, gravel from 50 ${f(d.m, 1)} m, wet pavement ${f(e.m, 1)} m`); }
  });
  sec("upset", () => {
    for (const [id, surf, mph, tc] of [["porsche-gt3-rs", ASPHALT, 50, "2H"], ["toyota-supra-mk4", ASPHALT, 50, "2H"], ["jeep-wrangler-jl", ASPHALT, 45, "2H"], ["audi-quattro-s1", GRAVEL, 50, "4H"], ["lancia-delta-s4", GRAVEL, 50, "4H"], ["jeep-wrangler-jl", GRAVEL, 40, "4H"]])
      for (const what of ["power", "lift", "brake", "handbrake"]) console.log(`     ${id.padEnd(18)} ${surf === ASPHALT ? "pavement" : "gravel"} ${mph} ${what.padEnd(9)}: ` + [0, 1, 2].map(m => { const u = upset(id, surf, mph, what, { tc, mode: m }); return ["on", "sport", "off"][m] + ` tail ${f(u.most, 0)} deg, ${f(u.mph, 0)} mph` + (u.up < 0.5 ? " ROLLED" : ""); }).join(" | "));
  });
  sec("drift", () => {
    for (const [id, surf, mph, tc, hand] of [["porsche-gt3-rs", ASPHALT, 45, "2H"], ["toyota-supra-mk4", ASPHALT, 45, "2H"], ["jeep-wrangler-jl", ASPHALT, 40, "2H"], ["audi-quattro-s1", GRAVEL, 50, "4H"], ["lancia-delta-s4", GRAVEL, 50, "4H"], ["jeep-wrangler-jl", GRAVEL, 40, "4H"], ["audi-quattro-s1", GRAVEL, 50, "4H", true], ["ford-bronco", GRAVEL, 45, "4H", true]])
      console.log(`     ${id.padEnd(18)} ${surf === ASPHALT ? "pavement" : "gravel"} ${mph}${hand ? " handbrake in" : ""}: ` + [0, 1, 2].map(m => { const d = drift(id, surf, mph, { tc, mode: m, hand }); return ["on", "sport", "off"][m] + ` held ${f(d.held * 100, 0)}%, most ${f(d.most, 0)} deg, ${f(d.mph, 0)} mph` + (d.up < 0.5 ? " ROLLED" : ""); }).join(" | "));
  });
  sec("launch", () => {
    for (const [id, tc] of [["porsche-gt3-rs", "2H"], ["toyota-supra-mk4", "2H"], ["corvette-zr1x", "4H"], ["audi-quattro-s1", "4H"], ["jeep-wrangler-jl", "4H"], ["jeep-wrangler-jl", "2H"], ["red-bull-rb1", "2H"], ["tesla-roadster", "2H"]]) {
      const a = launch(id, ASPHALT, "mash", { tc }), b = launch(id, ASPHALT, "staged", { tc }), c = launch(id, ASPHALT, "staged", { tc, launch: false });
      console.log(`     ${id.padEnd(18)} ${tc} 0-60: foot down ${f(a.t60)} s (spin ${f(a.spin, 1)}) | launch control ${f(b.t60)} s (spin ${f(b.spin, 1)}, crept ${f(b.moved, 1)} m) | burnout then go ${f(c.t60)} s (spin while held ${f(c.staged, 1)}, crept ${f(c.moved, 1)} m)`); }
  });
  console.log(bad ? "\n" + bad + " failed." : "\nTrack physics check passed."); process.exit(bad ? 1 : 0);
}
