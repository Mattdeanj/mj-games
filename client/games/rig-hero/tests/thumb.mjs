// node tests/thumb.mjs : a thumb that lands beside the middle of the touch steering pad, on the pad's real size (a 43 px run
// each way on a 393 px wide phone), driven on the drag strip and at a crawl. The first number of each pair is the pad
// taken literally (as it was), the second is with the landing forgiven (landing and slideFrom in js/input.js).
// Prints "Thumb check passed." The thumb is made up: nobody has recorded a real one.
import { loadWorld } from "./harness.mjs";
globalThis.addEventListener ||= () => {};
const { Vehicle } = await import("../js/physics.js"), { RIG } = await import("../js/rigs.js"), { Input, landing, slideFrom, LAND_FULL } = await import("../js/input.js");
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const RUN = 43, w = await loadWorld("k3"), old = { land: () => 0, slide: x => Math.max(-1, Math.min(1, x)) }, now = { land: landing, slide: slideFrom };
// thumb(k) is where it is in px from the middle, frame by frame; null is lifted
function drive(id, mph, map, thumb, secs) {
  if (w.restore) w.restore(); const v = new Vehicle(RIG[id], new Set(), w, { rockMu: 1 }), o = w.pathAt(150, {}); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); v.setTC(mph < 10 ? "4H" : "2H");
  const I = new Input(), inp = { brake: 0, reverse: false, handbrake: false }; for (let n = 0; n < 3000 && v.fwdSpeed * 2.237 < mph; n++) v.step(1 / 60, { ...inp, drive: mph < 10 ? 0.12 : 1, steer: 0 });
  const h = v.heading(), x = v.p[0], z = v.p[2]; let off = 0, was = null, side = 0;
  for (let k = 0; k < secs * 60; k++) { const px = thumb(k); if (px !== null && was === null) off = map.land(px / RUN); was = px; const s = px === null ? 0 : map.slide(px / RUN, off); I.touch.steer = Math.abs(s) < 0.05 ? 0 : s;
    v.step(1 / 60, { ...inp, drive: mph < 10 ? 0.12 : 0.35, steer: I.read(1 / 60, v.fwdSpeed).steer }); const d = (v.p[0] - x) * Math.cos(h) + (v.p[2] - z) * Math.sin(h); if (Math.abs(d) > Math.abs(side)) side = d; }
  let turn = (v.heading() - h) * 57.3; while (turn > 180) turn -= 360; while (turn < -180) turn += 360; return { side, turn };
}
const f = (a, b, d = 2) => a.toFixed(d) + " / " + b.toFixed(d);
for (const id of ["jeep-wrangler-jl", "suzuki-jimny", "porsche-gt3-rs"]) for (const mph of [6, 25, 45, 70]) {
  // meant to go straight: the thumb comes down 6 or 12 px off and stays there for two seconds
  const none = Math.abs(drive(id, mph, now, () => null, 2).side), st = [6, 12].map(p => [old, now].map(m => Math.abs(drive(id, mph, m, () => p, 2).side)));
  // meant to change lane: lands 12 px left, dead on, 12 px right, then the same slide each time (17 px one way 0.6 s, the other way 0.6 s, back)
  const lane = [old, now].map(m => [-12, 0, 12].map(p => drive(id, mph, m, k => p + (k < 6 ? 0 : k < 42 ? 17 : k < 78 ? -17 : 0), 1.3).side)), spread = lane.map(l => Math.max(...l) - Math.min(...l));
  console.log(id.padEnd(17), String(mph).padStart(3) + " mph  straight, drift m: 6 px off " + f(...st[0]) + ", 12 px off " + f(...st[1]) + "   lane change from three landings, spread m: " + f(...spread) + "  dead on: " + f(lane[0][1], lane[1][1]));
  ok(st[0][1] < none + 0.01 && st[1][1] < none + 0.01, "a landing 6 or 12 px off does not steer"); ok(spread[1] < spread[0] * 0.25 + 0.05, "the same slide does the same thing wherever the thumb came down"); ok(Math.abs(lane[0][1] - lane[1][1]) < 1e-6, "a landing dead on is as it was");
}
// the shape of it: no jumps, never backwards, full lock both ways from any landing, a far landing untouched
let jump = 0, back = 0, lock = true, prev = null; for (let i = -100; i <= 100; i++) { const x = i / 100, s = slideFrom(x, landing(x)); if (prev !== null) { jump = Math.max(jump, s - prev); back = Math.min(back, s - prev); } prev = s; const o = landing(x); if (Math.abs(slideFrom(1, o) - 1) > 1e-9 || Math.abs(slideFrom(-1, o) + 1) > 1e-9) lock = false; }
ok(jump < 0.04 && back >= -1e-9, "landing further out always steers more, with no jumps (steepest step " + jump.toFixed(3) + ")"); ok(lock, "full lock is at both ends whatever the landing");
ok(slideFrom(LAND_FULL, landing(LAND_FULL)) === LAND_FULL && slideFrom(-0.9, landing(-0.9)) === -0.9, "a landing well out steers at once, by that much");
console.log(bad ? bad + " failed." : "Thumb check passed."); process.exit(bad ? 1 : 0);
