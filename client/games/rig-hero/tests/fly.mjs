// node tests/fly.mjs : a flying rig climbs and descends on the steering, holds the height it is left at, has no
// ceiling, stays over its floor, and sets down softly from any height. Prints "Fly check passed."
import { loadWorld, makeRig } from "./harness.mjs";
const { FLY_ALT, FLY_RATE, FLY_CUT, FLY_TOP } = await import("../js/physics.js"), { RIG } = await import("../js/rigs.js");
const w = await loadWorld("t34"); let fail = 0;
const bad = (rig, m) => { fail++; console.log("FAIL " + rig + ": " + m); };
for (const [rig, gear] of [["tesla-roadster", []], ["delorean", []], ["jeep-wrangler-jl", ["thrusters"]], ["tumbler", ["thrusters"]], ["aston-db5", ["thrusters"]]]) {
  const v = makeRig(w, rig, gear, 40), inp = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0 };
  const alt = () => v.p[1] - v.cgH - w.ground(v.p[0], v.p[2]), run = (s, c) => { inp.climb = c; for (let i = 0; i < s * 60; i++) v.step(1 / 60, inp); };
  run(1, 0); v.man = { t: 0, hover: true, alt: FLY_ALT[2] }; run(3, 0);
  const a0 = alt(); if (Math.abs(a0 - FLY_ALT[2]) > 0.6) bad(rig, "hovers at " + a0.toFixed(1) + " m, not " + FLY_ALT[2]);
  run(3, 1); run(2, 0); const a1 = alt(), want = FLY_ALT[2] + 3 * FLY_RATE[0]; if (Math.abs(a1 - want) > 1.5) bad(rig, "after 3 s of climb it is at " + a1.toFixed(1) + " m, not " + want.toFixed(1));
  run(3, 0); const a2 = alt(); if (Math.abs(a2 - a1) > 0.5) bad(rig, "does not hold its height: " + a1.toFixed(1) + " then " + a2.toFixed(1));
  run(2, -0.5); run(2, 0); const a3 = alt(); if (!(a3 < a2 - 4 && a3 > a2 - 8)) bad(rig, "half stick down for 2 s went from " + a2.toFixed(1) + " to " + a3.toFixed(1));
  // no ceiling: it climbs for as long as the stick is held
  run(60, 1); run(2, 0); const top = alt(); if (top < a3 + 60 * FLY_RATE[0] - 3) bad(rig, "a minute of climb reached only " + top.toFixed(0) + " m");
  if (v.upY < 0.97) bad(rig, "not level up high");
  // all the way down on the stick: to the floor, and no lower
  run(90, -0.94); run(2, 0); const low = alt(); if (Math.abs(low - FLY_ALT[0]) > 0.5) bad(rig, "floor: at " + low.toFixed(1) + " m, not " + FLY_ALT[0]);
  if (v.wheels.some(x => x.contact) && !v.rig.hover) bad(rig, "touches the ground at the floor");
  // set down from the ceiling (the Fly key pressed up there)
  run(120, 1); const from = alt(); v.man = { t: 1, land: true }; inp.climb = 0; let hit = 0, t = 0;
  while (v.man && t < 90) { const vy = v.v[1]; v.step(1 / 60, inp); t += 1 / 60; if (!hit && v.wheels.some(x => x.contact)) hit = -vy; }
  if (v.man) bad(rig, "never set down"); else if (hit > 4.5) bad(rig, "came down at " + hit.toFixed(1) + " m/s"); else if (v.upY < 0.9) bad(rig, "not on its wheels after landing");
  run(2, 0); if (alt() > 1) bad(rig, "still off the ground after landing");
  console.log("ok   " + rig.padEnd(18) + " hover " + a0.toFixed(1) + " m, climbed to " + a1.toFixed(1) + ", a minute up " + top.toFixed(0) + ", floor " + low.toFixed(1) + ", set down from " + from.toFixed(0) + " m in " + t.toFixed(1) + " s at " + hit.toFixed(1) + " m/s");
}
// all the way down cuts the thrusters: a free fall; letting up stops the fall and holds; held to the ground, it lands there
for (const [rig, gear] of [["tesla-roadster", []], ["delorean", []], ["tumbler", ["thrusters"]]]) {
  const v = makeRig(w, rig, gear, 40), inp = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0 };
  const alt = () => v.p[1] - v.cgH - w.ground(v.p[0], v.p[2]), run = (s, c) => { inp.climb = c; for (let i = 0; i < s * 60 && v.man; i++) v.step(1 / 60, inp); };
  run(1, 0); v.man = { t: 0, hover: true, alt: FLY_ALT[2] }; run(30, 1); run(2, 0); const top = alt();
  run(2, -1); const vy = v.v[1], a1 = alt(); if (vy > -17 || vy < -20.5) bad(rig, "2 s of free fall: falling at " + (-vy).toFixed(1) + " m/s, not about 19.6");
  run(1.5, -0.5); if (v.v[1] < vy + 5) bad(rig, "part way down did not light the thrusters again (" + v.v[1].toFixed(1) + " m/s)");
  run(6, 0); const a2 = alt(); if (!v.man || Math.abs(v.v[1]) > 0.5 || a2 < 20 || v.upY < 0.97) bad(rig, "did not recover from the fall (" + a2.toFixed(0) + " m, " + v.v[1].toFixed(1) + " m/s)");
  run(3, 0.5); const a3 = alt(); if (a3 < a2 + 6) bad(rig, "does not climb again after a fall");
  // part way down is a held descent, thrusters on
  run(3, -0.6); if (!v.man || v.man.cut || v.v[1] < -FLY_RATE[1] - 1) bad(rig, "part way down is not a held descent (" + v.v[1].toFixed(1) + " m/s)");
  // and held all the way to the ground
  run(60, -1); let ok = !v.man; for (let i = 0; i < 300; i++) v.step(1 / 60, inp); const fin = v.p.every(Number.isFinite) && alt() < 1.5;
  if (!ok) bad(rig, "free fall to the ground did not end the flight"); else if (!fin) bad(rig, "not on the ground after falling to it (" + alt().toFixed(1) + " m)");
  else console.log("ok   " + rig.padEnd(18) + " free fall from " + top.toFixed(0) + " m: " + (-vy).toFixed(1) + " m/s after 2 s, caught and held at " + a2.toFixed(0) + " m, climbed again, then fell to the ground" + (v.upY > 0.5 ? "" : " (ended on its roof)"));
}
// flat out in flight: the rear thrusters take it to 100 mph and no faster; short of flat out it is the gentle push it was
for (const [rig, gear] of [["tesla-roadster", []], ["delorean", []], ["jeep-wrangler-jl", ["thrusters"]], ["tumbler", ["thrusters"]]]) {
  const v = makeRig(w, rig, gear, 40), inp = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0 };
  for (let i = 0; i < 60; i++) v.step(1 / 60, inp); v.man = { t: 0, hover: true, alt: 30 }; for (let i = 0; i < 600; i++) v.step(1 / 60, inp);
  const hs = () => Math.hypot(v.v[0], v.v[2]); let t60 = 0, t88 = 0; inp.drive = 1;
  for (let t = 0; t < 14; t += 1 / 60) { v.step(1 / 60, inp); if (!t60 && hs() > 26.8) t60 = t; if (!t88 && hs() > 39.34) t88 = t; }
  const top = hs(); inp.drive = 0.9; for (let i = 0; i < 900; i++) v.step(1 / 60, inp); const part = hs();
  const ok = Math.abs(top - FLY_TOP) < 1.2 && t60 > 0 && t60 < 3 && t88 > 0 && t88 < 7 && part < 24 && v.man && v.upY > 0.97;
  if (!ok) bad(rig, "flat out in flight: " + (top * 2.237).toFixed(0) + " mph, 60 in " + t60.toFixed(1) + " s, 88 in " + t88.toFixed(1) + " s, " + (part * 2.237).toFixed(0) + " mph at nine tenths throttle");
  else console.log("ok   " + rig.padEnd(18) + " flat out in flight " + (top * 2.237).toFixed(0) + " mph (60 in " + t60.toFixed(1) + " s, 88 in " + t88.toFixed(1) + " s); " + (part * 2.237).toFixed(0) + " mph at nine tenths throttle");
}
// a trick begun in flight (as js/gadgets.js sets it on the hover): low or high, moving or not, it comes round level and the flight goes on
for (const [axis, name] of [[2, "kickflip"], [0, "backflip"], [1, "flat spin"]]) for (const [alt0, drive] of [[FLY_ALT[0], 0], [2.2, 0], [40, 1]]) {
  const v = makeRig(w, "tesla-roadster", [], 40), inp = { drive, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0 };
  for (let i = 0; i < 60; i++) v.step(1 / 60, inp); v.man = { t: 0, hover: true, alt: alt0 }; for (let i = 0; i < 300; i++) v.step(1 / 60, inp);
  const mn = v.man; mn.alt = Math.max(mn.alt, 3.4); Object.assign(mn, { ang: 0, total: Math.PI * 2, T: 1.25, axis, dir: 1, t0: null });
  let low = 99, done = 0, hits = 0; for (let t = 0; t < 6 && v.man; t += 1 / 60) { v.step(1 / 60, inp); const a = v.p[1] - v.cgH - w.ground(v.p[0], v.p[2]); if (v.upY < 0.8) { low = Math.min(low, a); if (v.wheels.some(x => x.contact)) hits++; } if (!done && mn.ang >= mn.total && v.upY > 0.98) done = t; }
  const what = name + " from " + alt0 + " m" + (drive ? " at speed" : "");
  if (!v.man || !v.man.hover) bad("tesla-roadster", what + ": the flight ended"); else if (!done) bad("tesla-roadster", what + ": did not come round level"); else if (hits || low < 0.9) bad("tesla-roadster", what + ": touched the ground (lowest " + low.toFixed(2) + " m)");
  else console.log("ok   " + what.padEnd(34) + " round and level in " + done.toFixed(1) + " s, still flying");
}
// the take-off roll of the thruster rigs: one whole turn, clear of the ground, then a level hover
for (const [rig, gear] of [["tesla-roadster", []], ["jeep-wrangler-jl", ["thrusters"]], ["ford-f150-raptor-r", ["thrusters"]]]) {
  if (!RIG[rig]) { bad(rig, "no such rig"); continue; }
  const v = makeRig(w, rig, gear, 40), inp = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0 };
  for (let i = 0; i < 60; i++) v.step(1 / 60, inp);
  v.man = { t: 0, hover: true, alt: 3.4, ang: 0, total: Math.PI * 2, T: 1.25, axis: 2, dir: 1 }; v.v[1] += 6;
  let over = false, low = 9, t = 0, done = 0, hits = 0;
  for (; t < 6; t += 1 / 60) { v.step(1 / 60, inp); if (v.upY < 0) over = true; if (v.upY < 0.8) { low = Math.min(low, v.p[1] - v.cgH - w.ground(v.p[0], v.p[2])); if (v.wheels.some(x => x.contact)) hits++; } if (!done && v.man.ang >= v.man.total && v.upY > 0.98) done = t; }
  const a = v.p[1] - v.cgH - w.ground(v.p[0], v.p[2]);
  if (!over) bad(rig, "never went over"); else if (!done) bad(rig, "did not come round level"); else if (hits || low < 0.9) bad(rig, "touched or nearly touched the ground mid-roll (lowest " + low.toFixed(2) + " m)"); else if (!v.man || !v.man.hover || Math.abs(a - 3.4) > 0.6 || v.upY < 0.98) bad(rig, "not hovering level after the roll (" + a.toFixed(1) + " m)");
  else console.log("ok   " + rig.padEnd(18) + " take-off roll done and level " + done.toFixed(1) + " s after lift-off, never lower than " + low.toFixed(1) + " m while tilted, then hovering at " + a.toFixed(1) + " m");
}
console.log(fail ? fail + " failed." : "Fly check passed."); process.exit(fail ? 1 : 0);
