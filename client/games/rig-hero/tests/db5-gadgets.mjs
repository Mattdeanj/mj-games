// What the DB5 leaves behind it, by its rules (js/slicks.js), with no browser: how slippery oil is, what sets a mine off, what smoke hides, and
// what the cutters in its hubs do to a rig beside it.
// node tests/db5-gadgets.mjs      ("DB5 gadgets check passed.")
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { OIL, SMOKE, MINE, slickness, oiled, smokeAt, hidden, trips, cuts } from "../js/slicks.js";
import { Damage, slashed, strike } from "../js/derby-core.js";
const w = await loadWorld("k4"), fails = [], say = (ok, what, d) => { console.log((ok ? "  ok   " : "  FAIL ") + what + "  (" + d + ")"); if (!ok) fails.push(what); };
const y0 = w.meta.arena.y, REST = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }, car = (id, x = 0, z = 0, h = 0) => { const v = new Vehicle(RIG[id], new Set(), w); v.place(x, z, h); for (let i = 0; i < 40; i++) v.step(1 / 60, { ...REST, brake: 1 }); return v; };
const spill = (x0, x1) => { w.slicks = []; for (let x = x0; x <= x1; x += OIL.gap) w.slicks.push({ x, y: w.height(x, 0), z: 0, r: OIL.r, t: 60 }); };
const slip = v => { const m = v.m; return Math.hypot(v.v[0], v.v[2]) < 2 ? 0 : Math.abs(Math.atan2(v.v[0] * m[0] + v.v[2] * m[2], -(v.v[0] * m[6] + v.v[2] * m[8]))) * 57.3; };
// stop from 45 mph, and a full turn at 45 mph, in a straight run down the floor of the coliseum: dry, and with twenty metres of oil in the way
const run = (id, oil, inp) => {
  w.slicks = []; const v = car(id, -34, 0, Math.PI / 2), m = v.m; for (let i = 0; i < 3; i++) v.v[i] = -m[6 + i] * 20; if (oil) spill(-30, 30); const h0 = v.heading(), v0 = 20; let t = 0, d = 0, slid = 0;
  for (; t < 1.5; t += 1 / 60) { v.step(1 / 60, { ...REST, ...inp }); slid = Math.max(slid, slip(v)); d += Math.hypot(v.v[0], v.v[2]) / 60; } const vx = v.v[0], vz = v.v[2], turn = Math.abs(Math.atan2(vx, -vz) - h0) * 57.3; return { lost: v0 - Math.hypot(vx, vz), turn, slid };
};
for (const id of ["jeep-wrangler-jl", "aston-db5", "police-sedan"].filter(i => RIG[i])) {
  const a = run(id, 0, { brake: 1 }), b = run(id, 1, { brake: 1 }), c = run(id, 0, { steer: 1 }), d = run(id, 1, { steer: 1 });
  say(b.lost < a.lost * 0.6, RIG[id].name + ": brakes hardly work on oil", "speed lost in 1.5 s: " + (a.lost * 2.237).toFixed(0) + " mph dry, " + (b.lost * 2.237).toFixed(0) + " on oil"); say(d.turn < c.turn * 0.75 || d.slid > 30, RIG[id].name + ": and it will not turn", c.turn.toFixed(0) + " degrees dry, " + d.turn.toFixed(0) + " on oil");
}
// nobody is left sitting in it: from a standstill in the middle of 24 m of it, across and along, on half the pedal and all of it
for (const id of ["jeep-wrangler-jl", "toyota-older", "aston-db5", "tumbler", "porsche-gt3-rs"]) for (const [way, h] of [["across", 0], ["along", Math.PI / 2]]) for (const gas of [0.5, 1]) {
  w.restore(); w.slicks = []; const v = car(id, 0, 0, h); spill(-10.4, 10.5); let t = 0; for (; t < 30 && v.wheels.some(q => oiled(w, q.px, q.cy, q.pz)); t += 1 / 60) { for (const s of w.slicks) s.t -= 1 / 60; v.step(1 / 60, { ...REST, drive: gas }); }
  say(t > 1.2 && t < 12, RIG[id].name + ": gets out of it, " + way + (gas < 1 ? ", half throttle" : ", floored"), t.toFixed(1) + " s");
}
// at 45 mph with the wheel turned a little, a road car goes through it sideways
{ const c = run("aston-db5", 0, { steer: 0.3 }), d = run("aston-db5", 1, { steer: 0.3 }); say(d.slid > 30 && c.slid < 8, "at speed it sends a car sideways", c.slid.toFixed(0) + " degrees dry, " + d.slid.toFixed(0) + " on oil"); }
// and it goes away: with time, and sooner under spinning wheels
{ say(slickness({ t: OIL.life }) === 1 && Math.abs(slickness({ t: OIL.dry / 2 }) - 0.5) < 0.01 && slickness({ t: 0 }) === 0, "it dries up", OIL.life + " s, the last " + OIL.dry + " of them losing its slip"); w.slicks = [{ x: 0, y: y0, z: 0, r: OIL.r, t: OIL.life }]; for (let i = 0; i < 600; i++) oiled(w, 0, y0, 0, 10 * OIL.rub / 60); say(slickness(w.slicks[0]) === 0, "a wheel that spins on it wipes it away", "10 s at 10 m/s"); }
{ w.slicks = []; const v = car("jeep-wrangler-jl"); spill(0, 1); v.step(1 / 60, { ...REST, brake: 1 }); const on = v.wheels.filter(h => h.oil > 0).length; w.slicks = []; for (let i = 0; i < 30; i++) v.step(1 / 60, REST); const k = v.wheels[0].oil; for (let i = 0; i < 600; i++) v.step(1 / 60, REST); say(on > 0 && k > 0.3 && !v.wheels[0].oil, "tires stay greasy for a while after", on + " wheels, " + k.toFixed(2) + " left after half a second, " + (v.wheels[0].oil || 0) + " after ten"); say(!oiled(w, 0, y0, 0), "and a dry floor is dry", "none"); }
// mines
{ const v = car("jeep-wrangler-jl", 0, 0, 0), y = v.p[1] - v.cgH, at = (x, z, vx = 2) => { v.v.fill(0); v.v[0] = vx; return trips(v, v.p[0] + x, y, v.p[2] + z); };
  say(at(0, 0), "a rig moving over a mine sets it off", "2 m/s"); say(!at(0, 0, 0), "one standing still beside it does not", "0 m/s"); say(at(2.4, 0) && !at(4, 0), "and it has to be close", "2.4 m yes, 4 m no"); v.p[1] += 5; say(!at(0, 0), "flying over it does not", "5 m up"); }
// smoke
{ const A = {}, c = (x, by = A) => ({ x, y: y0 + 1, z: 0, r: SMOKE.r, k: 1, by }); w.smokes = [c(20)];
  say(hidden(w, 0, 0, 40, 0), "one full cloud hides a rig behind it", "40 m"); say(!hidden(w, 0, 0, 40, 30), "not one seen past it", "30 m to the side"); say(!hidden(w, 0, 0, 40, 0, A), "nobody is blinded by their own", "same"); say(smokeAt(w, 20, y0 + 1, 0) > 0.9 && !smokeAt(w, 30, y0, 0), "thick in the middle, clear outside", "1 and 0"); w.smokes[0].k = 0.1; say(!hidden(w, 0, 0, 40, 0), "gone as it thins", "0.1"); w.smokes = []; }
// the cutters
for (const id of ["jeep-wrangler-jl", "ford-bronco-raptor", "m1-abrams"].filter(i => RIG[i])) {
  const a = car("aston-db5", 0, 0, 0), b = car(id, 0, 0, 0), gap = a.rig.w / 2 + b.rig.w / 2 + 0.25; b.place(gap, 0, 0); const A = { veh: a, dmg: new Damage(a.rig, a) }, B = { veh: b, dmg: new Damage(b.rig, b) }, cars = [A, B]; let t = 0, first = 0; const h0 = B.dmg.health, done = () => B.dmg.wheels.filter(q => q <= 50).length;
  for (; t < 4; t += 0.1) { slashed(a, b, 0.1, s => strike(cars, s, t)); if (!first && done()) first = t + 0.1; if (Math.abs(t - 1.9) < 0.06) console.log("       " + RIG[id].name + ": after 2 s health " + B.dmg.health.toFixed(0) + ", wheels " + B.dmg.wheels.map(q => q.toFixed(0))); }
  const tracked = !!b.tracks; say(tracked || first > 0 && first <= 1, RIG[id].name + ": a tire pops within a second", first.toFixed(1) + " s, " + done() + " down after 4 s"); say(tracked || B.dmg.health < h0 - 15, RIG[id].name + ": and it is hurt", h0.toFixed(0) + " to " + B.dmg.health.toFixed(0));
  b.place(gap + 2, 0, 0); say(!cuts(a, b).length, RIG[id].name + ": out of reach two metres off", "none");
}
console.log(fails.length ? fails.length + " failed" : "DB5 gadgets check passed."); process.exit(fails.length ? 1 : 0);
