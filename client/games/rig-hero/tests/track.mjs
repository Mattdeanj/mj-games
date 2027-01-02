// node tests/track.mjs : the road, track and rally side of the driving model, on made-up flat ground.
// Prints what each rig does and checks it against what the model is meant to give. Ends "Track physics check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { ASPHALT, GRAVEL, ROCK, GRASS, SNOW } from "../js/surfaces.js";
import { RIG } from "../js/rigs.js";
import { rearDrive } from "../js/stock.js";
const w = await loadWorld("p1"); let bad = 0;
const flat = surf => Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false, meta: Object.assign({}, w.meta, { paved: surf === ASPHALT }) });
const MPH = 0.44704, IN = (d, b, s, x) => Object.assign({ drive: d, brake: b, steer: s, reverse: false, handbrake: false }, x);
export function rig(id, surf, mph, o = {}) {
  const v = makeRig(flat(surf), id, o.gear || [], 0); v.place(0, 0, 0); if (o.tc !== "") v.setTC(o.tc || "4H"); v.pressure = 0; if (o.mode != null) v.aidMode = o.mode; if (o.launch != null) v.launchOn = o.launch; if (o.rain) v.rain = true;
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
// turn-in: straight at speed, then the wheel hard over with the gas let go, for two seconds: how far round the nose gets in the
// first second, and the most the tail is out
export function swing(id, surf, mph, o = {}) {
  const v = rig(id, surf, mph, o); let most = 0, h1 = 0, acc = 0, hp = v.heading();
  for (let i = 0; i < 120; i++) { v.step(1 / 60, IN(0, 0, 1)); const d = v.heading() - hp; acc += Math.atan2(Math.sin(d), Math.cos(d)); hp = v.heading(); most = Math.max(most, Math.abs(beta(v))); if (i === 59) h1 = Math.abs(acc) * 57.3; }
  return { h1, most, up: v.upY };
}
// A slalom, the wheel from stop to stop every 1.3 s: seconds with a wheel off the ground, and the cornering it kept up (g)
export function slalom(id, mph, o = {}) {
  const v = rig(id, ASPHALT, mph, o), V = mph * MPH; let up = 0, g = 0, st = 0, hp = v.heading();
  for (let i = 0; i < 480; i++) { const want = Math.floor(i / 80) % 2 ? -1 : 1; st += Math.max(-0.083, Math.min(0.083, want - st)); v.step(1 / 60, IN(v.fwdSpeed < V ? 0.7 : 0, 0, st)); if (v.wheels.some(w => !w.contact)) up += 1 / 60; const d = v.heading() - hp; hp = v.heading(); g += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 60 * v.speed / 9.81 / 480; }
  return { up, g };
}
// held at full lock at a steady speed: how many degrees more the front tyres slip sideways than the rear (more: it pushes wide)
export function push(id, mph, o = {}) {
  const v = rig(id, ASPHALT, mph, Object.assign({ tc: "" }, o)), V = mph * MPH; let u = 0, n = 0; const a = i => Math.atan2(v.wheels[i].vs, Math.abs(v.wheels[i].vl)) * 57.3;
  for (let i = 0; i < 180; i++) { v.step(1 / 60, IN(hold(v, V), 0, 1)); if (i >= 120) { u += (Math.abs(a(0) + a(1)) - Math.abs(a(2) + a(3))) / 2; n++; } }
  return u / n;
}
// a driver up a stretch of a real road, slowing for each bend to `grip` g and flooring it out: seconds taken, and seconds of a wheel spinning, of stability control at work and with a tyre off the road
export function climb(w, id, from, to, mode, grip = 0.6) {
  const v = makeRig(w, id, [], from); v.aidMode = mode; v.pressure = 0; const n = w.px.length, sp = new Float64Array(n), o = {}; let st = 0, t = 0, spin = 0, esc = 0, off = 0, near = w.nearestOnPath(v.p[0], v.p[2], -1);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 4), c = Math.min(n - 1, i + 4), ux = w.px[i] - w.px[a], uz = w.pz[i] - w.pz[a], vx = w.px[c] - w.px[i], vz = w.pz[c] - w.pz[i], k = Math.abs(ux * vz - uz * vx) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) * Math.hypot(w.px[c] - w.px[a], w.pz[c] - w.pz[a]) / 2 + 1e-6); sp[i] = Math.min(75, Math.sqrt(grip * 9.81 / Math.max(k, 1e-4))); }
  for (let i = n - 2; i >= 0; i--) sp[i] = Math.min(sp[i], Math.sqrt(sp[i + 1] ** 2 + 31));
  while (w.ns < to && t < 120) { near = w.nearestOnPath(v.p[0], v.p[2], near, 60); w.pathAt(w.ns + 4 + Math.abs(v.fwdSpeed) * 0.42, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e));
    st += Math.max(-0.12, Math.min(0.12, Math.max(-1, Math.min(1, e)) - st)); const T = sp[Math.min(n - 1, near + 2)], b = v.fwdSpeed > T + 0.6 ? Math.min(1, (v.fwdSpeed - T) * 0.4) : 0;
    v.step(1 / 60, IN(b ? 0 : Math.max(0, Math.min(1, (T - v.fwdSpeed) * 0.5)) * (v.speed > 4 ? Math.max(0, Math.min(1, 1.6 - Math.abs(beta(v)) / 10)) : 1), b, st)); t += 1 / 60;
    if (v.spinMax > 1) spin += 1 / 60; if (v.esc > 0) esc += 1 / 60; if (v.wheels.some(q => q.contact && q.surf !== ASPHALT)) off += 1 / 60; }
  return { t, spin, esc, off, there: w.ns >= to };
}
const f = (x, n = 2) => x.toFixed(n);
if (process.argv[1].endsWith("track.mjs")) {
  const only = process.argv[2];
  let R = {}; const sec = (n, fn) => { if (!only || only === n) { console.log("\n== " + n); R = {}; fn(); } };
  sec("corner", () => {
    for (const [id, mph] of [["jeep-wrangler-jl", 60], ["suzuki-jimny", 60], ["porsche-gt3-rs", 60], ["porsche-gt3-rs", 120], ["red-bull-rb1", 90], ["red-bull-rb1", 160], ["audi-quattro-s1", 60]]) {
      const c = corner(id, ASPHALT, mph); R[id + mph] = c; console.log(`     ${id.padEnd(18)} ${mph} mph pavement: ${f(c.g)} g, tail ${f(c.beta, 1)} deg, upright ${f(c.up)}`); }
    for (const id of ["jeep-wrangler-jl", "audi-quattro-s1", "lancia-delta-s4"]) { const c = corner(id, GRAVEL, 50); console.log(`     ${id.padEnd(18)} 50 mph gravel: ${f(c.g)} g, tail ${f(c.beta, 1)} deg`); }
    check(R["jeep-wrangler-jl60"].g > 0.55 && R["jeep-wrangler-jl60"].g < 0.8, "a Wrangler corners at 0.55 to 0.8 g on pavement");
    check(R["porsche-gt3-rs60"].g > 1 && R["porsche-gt3-rs60"].g < 1.4 && R["porsche-gt3-rs120"].g > R["porsche-gt3-rs60"].g + 0.05, "a GT3 RS corners past 1 g, and harder at 120 mph than at 60 (downforce)");
    check(R["red-bull-rb1160"].g > 3 && R["red-bull-rb1160"].g > R["red-bull-rb190"].g * 1.4, "the Formula 1 car corners past 3 g at 160 mph, far more than at 90");
    check(Object.values(R).every(c => c.up > 0.9 && c.beta < 6), "none of them tips or spins in a steady bend with the aids on");
    for (const su of ["susp-crawl", "", "susp-fast"]) { const c = corner("jeep-wrangler-jl", ASPHALT, 60, { gear: su ? [su] : [] }); console.log(`     wrangler ${su || "all-round"}: ${f(c.g)} g, tail ${f(c.beta, 1)} deg`); }
  });
  // stickier tires than its own put a tall rig on two wheels, and rollover control then took the grip away: it ran wide where its own tires held
  sec("sticky", () => {
    let up = 0, less = 0;
    for (const id of ["jeep-wrangler-jl", "ford-bronco", "ford-f150-raptor-r"]) for (const mph of [45, 55]) { const a = slalom(id, mph), b = slalom(id, mph, { gear: ["tread-slick"] }); up += b.up; if (b.g < a.g) less++;
      console.log(`     ${id.padEnd(18)} ${mph} mph slalom on slicks: ${f(b.g)} g (own tires ${f(a.g)}), a wheel up ${f(b.up, 1)} s of 8`); }
    check(up < 18.5, `tall rigs on slicks keep their wheels down through a slalom: ${f(up, 1)} s with one up in 48 (22 before)`); check(!less, "and corner harder than on their own tires");
  });
  sec("stop", () => {
    for (const [id, mph] of [["willys-mb", 50], ["toyota-fj40", 60], ["jeep-wrangler-jl", 60], ["mercedes-g-class", 60], ["grave-digger", 60], ["aston-db5", 60], ["toyota-supra-mk4", 60], ["porsche-gt3-rs", 60], ["porsche-gt3-rs", 150], ["audi-quattro-s1", 60], ["red-bull-rb1", 60], ["red-bull-rb1", 180]]) {
      const s = stop(id, ASPHALT, mph); R[id + mph] = s; console.log(`     ${id.padEnd(18)} ${mph} to 0 pavement: ${f(s.m, 1)} m, average ${f(s.avg)} g, peak ${f(s.peak)} g`); }
    { const a = stop("jeep-wrangler-jl", ASPHALT, 60), b = stop("jeep-wrangler-jl", ASPHALT, 60, { gear: ["40s-with-a-lift"] }), c = stop("jeep-wrangler-jl", ROCK, 25), d = stop("jeep-wrangler-jl", GRAVEL, 50), e = stop("jeep-wrangler-jl", ASPHALT, 60, { rain: true });
      console.log(`     wrangler: stock ${f(a.m, 1)} m, on 40s ${f(b.m, 1)} m, rock from 25 ${f(c.m, 1)} m, gravel from 50 ${f(d.m, 1)} m, wet pavement ${f(e.m, 1)} m`);
      check(a.m > 38 && a.m < 48, "a Wrangler stops from 60 mph in 38 to 48 m (the real one: about 41)");
      check(e.m > a.m * 1.1 && e.m < a.m * 1.4, "wet pavement adds 10 to 40% to its stop"); check(Math.abs(b.m - a.m) < 4, "bigger tires do not shorten it"); }
    check(R["porsche-gt3-rs60"].m < 31 && R["toyota-supra-mk460"].m < 35 && R["porsche-gt3-rs60"].m < R["toyota-supra-mk460"].m, "the GT3 RS stops from 60 mph inside 31 m and shorter than the Supra");
    check(R["willys-mb50"].avg < R["jeep-wrangler-jl60"].avg - 0.08 && R["toyota-fj4060"].avg < R["jeep-wrangler-jl60"].avg, "drum brakes (Willys, FJ40) stop less hard than a modern Wrangler");
    check(R["red-bull-rb1180"].avg > 2.5 && R["red-bull-rb1180"].peak > 4 && R["red-bull-rb160"].avg < 2.2, "the Formula 1 car brakes past 4 g at speed and far less once the downforce is gone");
    check(R["porsche-gt3-rs150"].peak > R["porsche-gt3-rs60"].peak + 0.3, "the GT3 RS brakes harder from 150 mph than from 60");
  });
  sec("upset", () => {
    for (const [id, surf, mph, tc] of [["porsche-gt3-rs", ASPHALT, 50, "2H"], ["toyota-supra-mk4", ASPHALT, 50, "2H"], ["jeep-wrangler-jl", ASPHALT, 45, "2H"], ["audi-quattro-s1", GRAVEL, 50, "4H"], ["lancia-delta-s4", GRAVEL, 50, "4H"], ["jeep-wrangler-jl", GRAVEL, 40, "4H"]])
      for (const what of ["power", "lift", "brake", "handbrake"]) console.log(`     ${id.padEnd(18)} ${surf === ASPHALT ? "pavement" : "gravel"} ${mph} ${what.padEnd(9)}: ` + [0, 1, 2].map(m => { const u = upset(id, surf, mph, what, { tc, mode: m }); R[id + (surf === ASPHALT ? "p" : "g") + what + m] = u; return ["on", "sport", "off"][m] + ` tail ${f(u.most, 0)} deg, ${f(u.mph, 0)} mph` + (u.up < 0.5 ? " ROLLED" : ""); }).join(" | "));
    const P = (id, m) => R[id + "power" + m].most;
    check(Object.keys(R).filter(k => /power0$/.test(k)).every(k => R[k].most < 6), "aids On: full power in a bend never puts the tail out 6 degrees");
    check(["porsche-gt3-rsp", "toyota-supra-mk4p", "jeep-wrangler-jlp"].every(k => P(k, 1) > P(k, 0) + 2 && P(k, 1) < 30), "Sport: rear-drive on pavement lets the tail out more than On, and catches it before 30 degrees");
    check(Object.keys(R).filter(k => /power2$/.test(k)).every(k => R[k].most > 45), "Off: full power in a bend spins it, on pavement and on gravel");
    check(Object.keys(R).filter(k => /brake\d$/.test(k) && !/handbrake/.test(k)).every(k => R[k].most < 15 && R[k].up > 0.9), "braking into a bend at half pedal stays under 15 degrees of tail in every mode (trail braking)");
    check(Object.values(R).every(u => u.up > 0.5), "nothing rolled");
  });
  sec("drift", () => {
    for (const [id, surf, mph, tc, hand] of [["porsche-gt3-rs", ASPHALT, 45, "2H"], ["toyota-supra-mk4", ASPHALT, 45, "2H"], ["jeep-wrangler-jl", ASPHALT, 40, "2H"], ["audi-quattro-s1", GRAVEL, 50, "4H"], ["lancia-delta-s4", GRAVEL, 50, "4H"], ["jeep-wrangler-jl", GRAVEL, 40, "4H"], ["audi-quattro-s1", GRAVEL, 50, "4H", true], ["ford-bronco", GRAVEL, 45, "4H", true]])
      console.log(`     ${id.padEnd(18)} ${surf === ASPHALT ? "pavement" : "gravel"} ${mph}${hand ? " handbrake in" : ""}: ` + [0, 1, 2].map(m => { const d = drift(id, surf, mph, { tc, mode: m, hand }); if (m === 2) d.held = (d.held + drift(id, surf, mph, { tc, mode: m, hand, aim: 18 }).held + drift(id, surf, mph, { tc, mode: m, hand, aim: 32 }).held) / 3;      // (Off: one run is a coin toss once it spins, so three slides of different angles)
        R[id + (surf === ASPHALT ? "p" : "g") + (hand ? "h" : "") + m] = d; return ["on", "sport", "off"][m] + ` held ${f(d.held * 100, 0)}%, most ${f(d.most, 0)} deg, ${f(d.mph, 0)} mph` + (d.up < 0.5 ? " ROLLED" : ""); }).join(" | "));
    check(Object.keys(R).filter(k => /0$/.test(k)).every(k => R[k].held < 0.05), "aids On: no slide can be held");
    check(Object.keys(R).filter(k => /2$/.test(k)).every(k => R[k].held > 0.2), "aids Off: every one of them can be held in a slide for part of five seconds, by a simple driver");
    check(R["toyota-supra-mk4p1"].held > 0.5 && R["ford-broncogh2"].held > 0.6, "the Supra holds a slide in Sport, and the Bronco holds one on gravel after a handbrake turn-in");
  });
  // two wheels off the edge: the right side on something slippery, flat out from 5 mph for five seconds, kept straight. mph, and the most the nose swung
  sec("split", () => {
    for (const [id, surf, least] of [["porsche-gt3-rs", GRASS, 34], ["toyota-supra-mk4", GRASS, 31], ["red-bull-rb1", GRASS, 29], ["corvette-zr1x", GRASS, 49], ["porsche-gt3-rs", SNOW, 11], ["toyota-supra-mk4", SNOW, 9], ["delorean", SNOW, 10], ["jeep-wrangler-jl", SNOW, 34]]) {
      const v = rig(id, ASPHALT, 5, { tc: rearDrive(RIG[id]) ? "2H" : "4H" }); v.world = Object.assign(Object.create(v.world), { surface: x => x > 0 ? surf : ASPHALT }); let yaw = 0;
      for (let i = 0; i < 300; i++) { const h = v.heading(); yaw = Math.max(yaw, Math.abs(h) * 57.3); v.step(1 / 60, IN(1, 0, Math.max(-1, Math.min(1, -h * 2 - v.p[0] * 0.15)))); }
      check(v.fwdSpeed / MPH >= least && yaw < 6, `${id.padEnd(18)} right wheels on ${surf === GRASS ? "grass" : "snow"}: ${f(v.fwdSpeed / MPH, 0)} mph after 5 s flat out (${least} at least), nose off line ${f(yaw, 0)} deg at most`);
    }
  });
  // the wheel held at its stop with the foot in, from 45 mph: three seconds on, the circle must not open up
  sec("wide", () => {
    const hold3 = (id, surf, mode, steer = () => 1, gas = 1, from = 45) => { const v = rig(id, surf, from, { tc: "", mode }); let R = 0, cut = 0; for (let i = 0; i < 180; i++) { v.step(1 / 60, IN(gas, 0, steer(i / 60))); cut = Math.max(cut, v.wideK); if (i >= 120) R += v.speed / Math.abs(v.w[1]) / 60; } return { R, mph: v.fwdSpeed / MPH, up: v.upY, cut }; };
    for (const [id, most] of [["jeep-wrangler-jl", 42], ["ford-bronco", 39], ["unimog", 58], ["chevy-c10", 34], ["grave-digger", 45]]) {
      const on = hold3(id, ASPHALT, 0);
      check(on.R <= most && on.mph > 22 && on.mph < 45 && on.up > 0.9, `${id.padEnd(18)} full lock and full gas from 45 mph: ${f(on.R, 0)} m circle at ${f(on.mph, 0)} mph (${most} m at most)`);
    }
    // a car that is low for its width is not braked down for the driver: the engine is held so it gains nothing, and it goes on cornering as hard as its tyres can at the speed it had
    for (const [id, g] of [["toyota-supra-mk4", 0.93], ["porsche-gt3-rs", 1.08], ["corvette-zr1x", 1.05]]) {
      const on = hold3(id, ASPHALT, 0), pull = (on.mph * MPH) ** 2 / on.R / 9.81;
      check(on.mph > 41 && on.mph < 46.5 && pull > g && on.cut > 0.5, `${id.padEnd(18)} full lock and full gas from 45 mph: keeps ${f(on.mph, 0)} mph, gains none, and corners at ${f(pull)} g (over ${g})`);
    }
    // on dirt the same from 18 mph, a brisk trail pace: the gas used to take the front tyres' grip and the rig went straight on
    for (const [id, most] of [["jeep-wrangler-jl", 12], ["toyota-trd-pro", 12], ["ford-f150-raptor-r", 12], ["audi-quattro-s1", 12]]) {
      const on = hold3(id, GRAVEL, 0, () => 1, 1, 18);
      check(on.R <= most && on.mph > 10 && on.up > 0.9, `${id.padEnd(18)} full lock and full gas on gravel from 18 mph: ${f(on.R, 0)} m circle at ${f(on.mph, 0)} mph (${most} m at most)`);
    }
    check(hold3("jeep-wrangler-jl", ASPHALT, 0, t => Math.sin(t * 9)).cut < 0.2 && hold3("jeep-wrangler-jl", ASPHALT, 0, () => 0.75).cut === 0, "quick flicks to the stop and back, or three quarters of the wheel, do not hold the engine back");
  });
  sec("dirt", () => {
    // the foot in and a little wheel on gravel from a jog: the power used to bring the tail right round
    for (const [id, tc, st] of [["dune-buggy", "2H", 0.35], ["corvette-zr1x", "4H", 0.5], ["toyota-supra-mk4", "2H", 0.35]]) {
      const v = rig(id, GRAVEL, 9, { tc }); let most = 0; for (let i = 0; i < 150; i++) { v.step(1 / 60, IN(1, 0, st)); most = Math.max(most, Math.abs(beta(v))); }
      check(most < 7 && v.upY > 0.9, `${id.padEnd(18)} full gas and some steering on gravel from 9 mph: tail out ${f(most, 0)} deg at most (under 7)`);
    }
    // the same on pavement on the slipperiest tyres there, round a tight corner with the wheel straightened half way
    { const v = rig("dune-buggy", ASPHALT, 17, { tc: "2H" }); let most = 0; for (let i = 0; i < 150; i++) { v.step(1 / 60, IN(0.7, 0, i < 60 ? 0.9 : 0.2)); most = Math.max(most, Math.abs(beta(v))); }
      check(most < 4 && v.upY > 0.9, `dune-buggy         on paddles on pavement, gas in through a tight corner: tail out ${f(most, 0)} deg at most (under 4)`); }
  });
  sec("launch", () => {
    for (const [id, tc] of [["porsche-gt3-rs", "2H"], ["toyota-supra-mk4", "2H"], ["corvette-zr1x", "4H"], ["audi-quattro-s1", "4H"], ["jeep-wrangler-jl", "4H"], ["jeep-wrangler-jl", "2H"], ["red-bull-rb1", "2H"], ["tesla-roadster", "2H"]]) {
      const a = launch(id, ASPHALT, "mash", { tc }), b = launch(id, ASPHALT, "staged", { tc }), c = launch(id, ASPHALT, "staged", { tc, launch: false }); R[id + tc] = { a, b, c };
      console.log(`     ${id.padEnd(18)} ${tc} 0-60: foot down ${f(a.t60)} s (spin ${f(a.spin, 1)}) | launch control ${f(b.t60)} s (spin ${f(b.spin, 1)}, crept ${f(b.moved, 1)} m) | burnout then go ${f(c.t60)} s (spin while held ${f(c.staged, 1)}, crept ${f(c.moved, 1)} m)`); }
    const L = Object.values(R);
    check(L.every(x => x.b.t60 <= x.a.t60 + 0.06 && x.b.t60 <= x.c.t60 + 0.06), "launch control is never slower than flooring it or a burnout start (within three frames: traction control now brakes a spinning wheel as launch control does)");
    check(L.every(x => x.b.moved < 0.3 && x.c.moved < 0.6), "held on the brake, nothing creeps off the line");
    check(L.every(x => x.c.staged > 10), "launch control off: gas and brake together is a burnout");
    check(L.every(x => x.b.spin < 8), "a launch control start keeps wheelspin small");
  });
  sec("turnin", () => {
    // the first second at full lock, in degrees of heading: with the aids on it used to be a fifth to a third less than with them off
    for (const [id, surf, mph, least] of [["jeep-wrangler-jl", ASPHALT, 40, 21], ["jeep-wrangler-jl", GRAVEL, 40, 17.5], ["audi-quattro-s1", GRAVEL, 55, 17], ["toyota-supra-mk4", ASPHALT, 55, 25], ["porsche-gt3-rs", ASPHALT, 70, 24]]) {
      const r = [0, 1, 2].map(m => swing(id, surf, mph, { tc: "", mode: m }));
      check(r[0].h1 >= least && r[0].h1 <= r[2].h1 + 1 && r[0].most < 10 && r.every(x => x.up > 0.9), `${id.padEnd(18)} ${surf === ASPHALT ? "pavement" : "gravel"} ${mph} mph: ` + r.map((x, m) => ["on", "sport", "off"][m] + ` ${f(x.h1, 0)} deg round, tail ${f(x.most, 0)}`).join(" | ") + `  (on: at least ${least}, tail under 10)`); }
  });
  // the GT3 RS as the owner asked for it: no pushing wide, a slide it holds on the gas in Sport, and no wheel spinning up out of Pikes Peak's hairpins
  // (the inside rear tyre lifts there, and a limited-slip differential can hand nothing across from a tyre with no load)
  const hill = !only || only === "gt3" || only === "hill" ? await loadWorld("k7") : null;
  // Every low road car, not one: a steady bend on flat pavement at 11 to 16 mph used to set the wheels hopping on their tyres (each tyre's load
  // swinging by up to twice its resting load, many times a second), because the damping that stops it only woke at 16 mph. Sampled every step.
  sec("hop", () => {
    const worst = {};
    for (const id of ["toyota-supra-mk4", "porsche-gt3-rs", "corvette-zr1x", "cherry-bomb", "aston-db5", "delorean", "chevy-c10", "red-bull-rb1", "audi-quattro-s1", "jeep-wrangler-jl"]) { let most = 0;
      for (const mph of [11, 13, 16, 20]) { const V = mph * MPH, v = rig(id, ASPHALT, mph, { tc: "" }), lo = [9, 9, 9, 9], hi = [0, 0, 0, 0];
        for (let i = 0; i < 1920; i++) { v.step(1 / 240, IN(Math.max(0, Math.min(1, (V - v.fwdSpeed) * 0.6 + 0.15)), 0, 0.5)); if (i >= 1200) v.wheels.forEach((q, k) => { const n = q.N / q.nStatic; lo[k] = Math.min(lo[k], n); hi[k] = Math.max(hi[k], n); }); }
        most = Math.max(most, ...hi.map((h, k) => h - lo[k])); }
      worst[id] = most; }
    console.log("     a tyre's load in a steady bend at 11 to 20 mph swings by at most: " + Object.keys(worst).map(k => `${k} ${f(worst[k])}`).join(", "));
    check(Object.values(worst).every(x => x < 0.15), "no road car's wheels hop on smooth pavement in a slow bend (under 0.15 of a tyre's resting load; the low cars were 1.0 to 2.0)");
  });
  // and Pikes Peak's hairpins in the other powerful rear-drive cars: the inside rear tyre goes light, and what the differential and traction control do about it is every car's now
  sec("hill", () => {
    for (const id of ["toyota-supra-mk4", "cherry-bomb", "aston-db5", "delorean"]) { let on = 0; for (const m of [0, 1]) { const c = climb(hill, id, 12000, 13400, m); if (!m) on = c.t;      // (Sport lets the tyres slip by design, so there it is held to getting up the hill as fast as On does)
      check(c.there && (m ? c.t < on + 4 : c.spin < 1.5) && c.off < 2, `${id.padEnd(18)} Pikes Peak hairpins, aids ${m ? "Sport" : "On"}: ${f(c.t, 1)} s, a wheel spinning ${f(c.spin, 1)} s, stability control ${f(c.esc, 1)} s, a tyre off the road ${f(c.off, 1)} s`); } }
  });
  sec("gt3", () => {
    const id = "porsche-gt3-rs", u = [40, 60].map(mph => push(id, mph)), p = [0, 1].map(m => upset(id, ASPHALT, 50, "power", { tc: "2H", mode: m }).most);
    console.log(`     full lock, the front slipping more than the rear: ${f(u[0], 1)} deg at 40 mph, ${f(u[1], 1)} at 60 | full power in a bend from 50 mph: tail On ${f(p[0], 0)}, Sport ${f(p[1], 0)} deg`);
    check(u[0] < 7.2 && u[1] < 4.8, "held at full lock it does not push wide");
    check(p[1] > 8 && p[1] < 16, "Sport: full power brings the tail out 8 to 16 degrees and no further");
    for (const m of [0, 1]) { const c = climb(hill, id, 12000, 13400, m); check(c.there && c.spin < 1 && c.off < 2, `Pikes Peak hairpins, aids ${m ? "Sport" : "On"}: ${f(c.t, 1)} s, a wheel spinning ${f(c.spin, 1)} s, stability control ${f(c.esc, 1)} s, a tyre off the road ${f(c.off, 1)} s`); }
  });
  sec("cars", () => {
    // off the line as the game hands the car over (its own drive mode), launch control on: 0 to 60, the quarter mile, and top speed.
    // `real` is what the real car is known for; the bands are wide because street-tire launches vary a lot.
    const run = (id, o = {}) => { const v = rig(id, ASPHALT, 0, Object.assign({ tc: "" }, o)); let t = 0, t60 = 0, tq = 0, trap = 0, spinT = 0;
      if (!o.mash) for (let i = 0; i < 60; i++) v.step(1 / 60, IN(1, 1, 0));
      const z0 = v.p[2];
      while (t < 45) { v.step(1 / 60, IN(1, 0, 0)); t += 1 / 60; if (!t60 && v.fwdSpeed >= 60 * MPH) t60 = t; if (!tq && Math.abs(v.p[2] - z0) >= 402.3) { tq = t; trap = v.fwdSpeed / MPH; } if (v.spinMax > 1) spinT += 1 / 60; }
      return { t60, tq, trap, top: v.fwdSpeed / MPH, spinT, hp: v.eng.hp, tc: v.tc }; };
    for (const [id, real, lo60, hi60, loQ, hiQ, loTop, hiTop] of [
      ["toyota-supra-mk4", "1,000 hp street build: 60 in 3.5 to 4.5 s, quarter 10 to 11.5 s at 140 to 155 mph", 3.4, 5, 10.2, 12, 200, 245],
      ["porsche-gt3-rs", "3.0 s, 10.9 s at 128 mph, 184 mph", 2.8, 3.9, 10.6, 11.9, 172, 192],
      ["corvette-zr1x", "under 2 s on a prepared strip, under 9 s at over 150 mph, 233 mph", 1.9, 2.7, 8.6, 9.6, 215, 240],
      ["red-bull-rb1", "about 2.6 s, 0 to 100 in about 4 s", 2.2, 3.1, 8.4, 9.6, 185, 235],
      ["audi-quattro-s1", "about 3.1 s on gravel gearing", 2.8, 3.8, 10.4, 11.8, 130, 170],
      ["lancia-delta-s4", "about 2.5 to 3 s", 2.5, 3.5, 10.2, 11.6, 130, 170],
      ["aston-db5", "about 7 to 8 s, 142 mph", 5.5, 8.5, 14, 16.5, 125, 150]]) {
      const c = run(id); R[id] = c;
      check(c.t60 >= lo60 && c.t60 <= hi60 && c.tq >= loQ && c.tq <= hiQ && c.top >= loTop && c.top <= hiTop, `${id.padEnd(18)} ${c.hp} hp in ${c.tc}: 0-60 ${f(c.t60)} s, quarter ${f(c.tq)} s at ${f(c.trap, 0)} mph, top ${f(c.top, 0)} mph  (real: ${real})`); }
    check(R["toyota-supra-mk4"].hp === 1000 && R["toyota-supra-mk4"].tc === "2H", "the Supra has its 1,000 hp engine and starts in rear-wheel drive");
    const on = run("toyota-supra-mk4", { mash: true, mode: 0 }), off = run("toyota-supra-mk4", { mash: true, mode: 2 }), slick = run("toyota-supra-mk4", { gear: ["tread-slick"] });
    console.log(`     Supra, foot flat from rest: aids On ${f(on.t60)} s to 60 with ${f(on.spinT, 1)} s of wheelspin; Off ${f(off.t60)} s with ${f(off.spinT, 1)} s; on slicks with launch control ${f(slick.t60)} s, quarter ${f(slick.tq)} s`);
    check(off.spinT > 5 && off.spinT > on.spinT * 2 && on.spinT < 3.5, "1,000 hp with the aids off spins its tires for seconds; On reins it in");
    check(slick.t60 < R["toyota-supra-mk4"].t60 - 0.5, "slicks put the power down better");
  });
  console.log(bad ? "\n" + bad + " failed." : "\nTrack physics check passed."); process.exit(bad ? 1 : 0);
}
