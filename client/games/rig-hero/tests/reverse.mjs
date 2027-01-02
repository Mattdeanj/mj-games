// node tests/reverse.mjs : backing up and stopping on a hill, every rig. In reverse it runs out of revs at a sensible pace and full lock
// never swings it round, on asphalt, gravel and snow; with both feet off on a climb it stays where it stopped, and one touch of the gas
// drives it on. Prints "Reverse check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { ASPHALT, GRAVEL, SNOW } from "../js/surfaces.js";
globalThis.addEventListener = globalThis.addEventListener || (() => {});
const { Input } = await import("../js/input.js");
const w = await loadWorld("p1"), MPH = 0.447; let bad = 0;
const land = (surf, g) => Object.assign(Object.create(w), { height: (x, z) => -z * g, normal: (x, z, o) => { const l = Math.hypot(1, g); o[0] = 0; o[1] = 1 / l; o[2] = g / l; return o; }, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
const rig = (id, surf, g) => { w.restore(); const v = makeRig(land(surf, g), id, [], 0); v.place(0, 0, 0); v.setTC("4H"); v.pressure = 0; return v; };
function top(id) { const v = rig(id, ASPHALT, 0); for (let i = 0; i < 600; i++) v.step(1 / 60, { drive: -1, brake: 0, steer: 0, reverse: true, handbrake: false }); return -v.fwdSpeed / MPH; }
function lock(id, surf, mph) {      // full lock for three seconds: the furthest the tail gets out, in degrees
  const v = rig(id, surf, 0), V = mph * MPH; v.v[2] = V; for (const q of v.wheels) q.w = -V / v.r; let out = 0;
  for (let i = 0; i < 180; i++) { v.step(1 / 60, { drive: -Math.max(0, Math.min(1, (v.fwdSpeed + V) * 0.6 + 0.1)), brake: 0, steer: 1, reverse: true, handbrake: false }); out = Math.max(out, v.fwdSpeed > 0.5 ? 180 : Math.abs(Math.atan2(v.v[0] * v.m[0] + v.v[2] * v.m[2], -v.fwdSpeed) * 57.3)); }
  return out;
}
function hill(id, g) {      // up the hill, both feet off for eight seconds, then the gas: how far back it ever got, and the pace four seconds later
  const v = rig(id, ASPHALT, g), I = new Input(); let most = -1e9, back = 0; const go = (n, gas) => { for (let i = 0; i < n; i++) { I.touch.gas = gas; v.step(1 / 60, I.read(1 / 60, v.fwdSpeed)); most = Math.max(most, -v.p[2]); back = Math.max(back, most + v.p[2]); } };
  go(150, 0.7); go(480, 0); const held = back; go(240, 0.7); return { held, on: v.fwdSpeed / MPH };
}
for (const id in RIG) {
  if (RIG[id].tracks && RIG[id].tracks.rotor) continue;      // (a helicopter is flown, not backed up with a wheel: tests/chopper.mjs)
  if (RIG[id].beast) continue;      // (an animal steps back a little and would rather turn round: tests/beasts.mjs)
  if (RIG[id].slinger) continue;      // (on foot: it turns round and walks, it has no reverse gear and no tail to step out: tests/character.mjs)
  const t = top(id), l = [["asphalt", ASPHALT], ["gravel", GRAVEL], ["snow", SNOW]].map(([n, s]) => [n, Math.max(lock(id, s, 12), lock(id, s, 20), lock(id, s, 34))]), h = [0.15, 0.3].map(g => hill(id, g));
  const slow = RIG[id].blade || RIG[id].arm || RIG[id].tracks && RIG[id].tracks.legs;      // (a bulldozer and an excavator are slow both ways, and a walker steps backward at 12)
  const ok = t > (slow ? 7 : 12) && t < 40 && l.every(q => q[1] < 35) && h.every(q => q.held < 0.4 && q.on > (slow ? 2 : 3)); if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${id.padEnd(20)} tops out at ${t.toFixed(0)} mph backwards, tail out at full lock ${l.map(q => q[0] + " " + q[1].toFixed(0)).join(", ")} degrees | feet off on 15% and 30%: back ${h.map(q => q.held.toFixed(2)).join(" and ")} m, then away at ${h.map(q => q.on.toFixed(0)).join(" and ")} mph`);
}
console.log(bad ? bad + " failed." : "Reverse check passed."); process.exit(bad ? 1 : 0);
