// node tests/release.mjs : let go of the wheel in a full-lock bend and the rig has to come straight promptly, without
// swinging the other way. Every rig, on flat pavement, gravel and snow. Also: the first quarter of the thumb's travel is
// a gentle turn, not most of what the tyres have. Prints "Release check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { ASPHALT, GRAVEL, SNOW } from "../js/surfaces.js";
const w = await loadWorld("p1"); let bad = 0;
// (0.91: it was 0.88 until the turn-in change of 2026-12-26 let the tail of a rear-engined car on road tyres sit a little
// further out at full lock on gravel, which takes about 5% off what full lock holds there)
// slicks on gravel: what little grip they have is there in the first degree of lock, so the last figure is only shown
// the tank turns by its tracks, and at 50 mph all it has is under 10 degrees a second, which a quarter of the lock already asks for
const SLICK = ["cherry-bomb", "red-bull-rb1", "batpod"];
const flat = surf => Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
function bend(id, surf, mph, amp) {
  w.restore(); const v = makeRig(flat(surf), id, [], 0), V = mph * 0.447; v.place(0, 0, 0); v.setTC("4H"); v.pressure = 0; v.v[2] = -V; for (const wh of v.wheels) wh.w = V / v.r;
  const yaw = []; const go = (n, steer) => { for (let i = 0; i < n; i++) { v.step(1 / 60, { drive: Math.max(0, Math.min(1, (V - v.fwdSpeed) * 0.6 + 0.15)), brake: 0, steer, reverse: false, handbrake: false }); yaw.push(v.w[1] * 57.3); } };
  go(150, amp); const held = yaw.slice(120).reduce((a, b) => a + b) / 30; yaw.length = 0; go(150, 0);
  return { held: Math.abs(held), gone: yaw.findIndex(y => y * Math.sign(held) < 0.37 * Math.abs(held)) / 60, back: Math.max(0, ...yaw.map(y => -y * Math.sign(held))) };
}
for (const id in RIG) {
  if (RIG[id].slinger) continue;      // (on foot they do not reach these speeds and have no steering wheel to let go of: tests/character.mjs)
  const rows = [["pavement 60", ASPHALT, 60], ["gravel 50", GRAVEL, 50], ["snow 40", SNOW, 40]].map(([n, s, mph]) => [n, bend(id, s, mph, 1)]);
  const quarter = bend(id, GRAVEL, 50, 0.25).held / rows[1][1].held, ok = rows.every(([, r]) => r.gone > 0 && r.gone < 0.85 && r.back < 2.5) && (quarter < 0.91 || SLICK.includes(id) || !!RIG[id].tracks); if (!ok) bad++;
  console.log((ok ? "ok   " : "FAIL ") + id.padEnd(20) + rows.map(([n, r]) => `${n}: straight in ${r.gone.toFixed(2)} s, ${r.back.toFixed(1)} deg/s back`).join(" | ") + ` | quarter thumb on gravel ${(quarter * 100).toFixed(0)}%`);
}
console.log(bad ? bad + " failed." : "Release check passed."); process.exit(bad ? 1 : 0);
