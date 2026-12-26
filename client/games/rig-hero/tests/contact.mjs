// Two rigs meeting on a flat road: driving past one, clipping one, running into one. node tests/contact.mjs
import { loadWorld, makeRig } from "./harness.mjs";
import { touch } from "../js/contact.js";
import { shove } from "../js/race-core.js";
import { ASPHALT } from "../js/surfaces.js";
const MPH = 0.447, w = await loadWorld("p1"), I = o => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, ...o });
const road = Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => ASPHALT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
// `a` comes up the road at mph; `b` stands 16 m ahead with its brakes on (or drives on at `going`), `side` m to the right, turned by `yaw`.
function meet(a, b, side, yaw, mph, { drive = 0.1, going = 0, mine = false, by = touch } = {}) {
  w.restore(); const me = makeRig(road, a, [], 0), it = makeRig(road, b, [], 0); me.place(0, 0, 0); it.place(side, -16, yaw); me.setTC("4H"); it.setTC("4H");
  me.v[2] = -mph * MPH; it.v[0] = Math.sin(yaw) * going * MPH; it.v[2] = -Math.cos(yaw) * going * MPH; for (const q of me.wheels) q.w = mph * MPH / me.r; for (const q of it.wheels) q.w = going * MPH / it.r;
  const r = { near: 99, up: 1, hit: 0 };
  for (let i = 0; i < 180; i++) { me.step(1 / 60, I({ drive })); it.step(1 / 60, I(going ? { drive: 0.2 } : { brake: 1, handbrake: true })); r.hit = Math.max(r.hit, by(me, it, mine)); r.near = Math.min(r.near, Math.hypot(me.p[0] - it.p[0], me.p[2] - it.p[2])); r.up = Math.min(r.up, me.upY, it.upY); }
  return Object.assign(r, { side: me.p[0], turn: me.heading() * 57.3, sp: me.fwdSpeed / MPH, gone: Math.hypot(it.p[0] - side, it.p[2] + 16), itTurn: (it.heading() - yaw) * 57.3, half: (me.L + it.L) / 2, wide: me.halfTrack + it.halfTrack });
}
let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what); }, f = (x, n = 1) => x.toFixed(n), W = "jeep-wrangler-jl", B = "ford-bronco";
for (const side of [2.4, 3.2]) { const r = meet(W, B, side, 0, 30, { drive: 0.3 }); say(!r.hit && Math.abs(r.side) < 0.1 && r.gone < 0.1, `past a parked rig, ${side} m from middle to middle: you move ${f(Math.abs(r.side))} m aside, it ${f(r.gone)} m`); }
{ const r = meet(W, B, 2.4, 0, 40, { drive: 0.5, going: 30 }); say(!r.hit && Math.abs(r.side) < 0.1, `passing one at 30 with 40 mph: you move ${f(Math.abs(r.side))} m aside`); }
for (const mph of [10, 30, 50]) { const r = meet(W, B, 0, 0, mph); say((!r.hit || r.near > r.half * 0.9) && r.up > 0.9 && r.sp > -4, `into the back of a parked one at ${mph} mph: ${f(r.near)} m between middles at the nearest (they are ${f(r.half)} m long on average), it is pushed ${f(r.gone)} m`); }
{ const r = meet(W, B, 1.5, 0, 30, { drive: 0.3 }); say(r.hit > 2 && r.turn < 0 && r.turn > -45 && r.sp > 12, `clipping its corner at 30 mph: you turn ${f(r.turn, 0)} degrees away and go on at ${f(r.sp, 0)} mph, it turns ${f(r.itTurn, 0)}`); }
{ const r = meet(W, B, 0, Math.PI / 2, 25); say(r.near > r.wide * 0.9 && r.up > 0.9, `into its side at 25 mph: ${f(r.near)} m between middles, both upright`); }
{ const a = meet("suzuki-jimny", "unimog", 0, 0, 25), b = meet("unimog", "suzuki-jimny", 0, 0, 25); say(a.gone < 1 && b.gone > 4 && b.sp > 5, `by weight: a Jimny moves a Unimog ${f(a.gone)} m, a Unimog moves a Jimny ${f(b.gone)} m`); }
{ const r = meet(W, B, 0, 0, 30, { mine: true }); say(r.gone < 0.1 && r.near > r.half * 0.85, `a friend's rig is left to their own game: not moved here (${f(r.gone)} m), and you do not end up inside it (${f(r.near)} m)`); }
// in a race: rivals go through the race's own loop over every pair (it once let you drive through one from 30 mph)
for (const [mph, going] of [[30, 0], [50, 0], [70, 40]]) { const r = meet("porsche-gt3-rs", "porsche-gt3-rs", 0, 0, mph, { going, by: (x, y) => { shove([x, y]); return 0; } }); say(r.near > r.half * 0.85 && r.up > 0.9, `a race: into the back of a rival, ${mph} mph into ${going}: ${f(r.near)} m between middles at the nearest (they are ${f(r.half)} m long)`); }
if (bad) process.exit(1); console.log("Contact check passed.");
