// Two rigs meeting on a flat road: driving past one, clipping one, running into one. node tests/contact.mjs
import { loadWorld, makeRig } from "./harness.mjs";
import { touch } from "../js/contact.js";
import { BODY } from "../js/bodies.js";
import { shove } from "../js/race-core.js";
import { ASPHALT } from "../js/surfaces.js";
const MPH = 0.447, w = await loadWorld("p1"), I = o => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, ...o });
const road = Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => ASPHALT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
// `a` comes up the road at mph; `b` stands 16 m ahead with its brakes on (or drives on at `going`), `side` m to the right, turned by `yaw`.
function meet(a, b, side, yaw, mph, { drive = 0.1, going = 0, by = touch, on = road } = {}) {
  w.restore(); const me = makeRig(on, a, [], 0), it = makeRig(on, b, [], 0); me.place(0, 0, 0); it.place(side, -16, yaw); me.setTC("4H"); it.setTC("4H");
  me.v[2] = -mph * MPH; it.v[0] = Math.sin(yaw) * going * MPH; it.v[2] = -Math.cos(yaw) * going * MPH; for (const q of me.wheels) q.w = mph * MPH / me.r; for (const q of it.wheels) q.w = going * MPH / it.r;
  const r = { near: 99, up: 1, hit: 0 };
  for (let i = 0; i < 180; i++) { me.step(1 / 60, I({ drive })); it.step(1 / 60, I(going ? { drive: 0.2 } : { brake: 1, handbrake: true })); r.hit = Math.max(r.hit, by(me, it)); r.near = Math.min(r.near, Math.hypot(me.p[0] - it.p[0], me.p[2] - it.p[2])); r.up = Math.min(r.up, me.upY, it.upY); }
  return Object.assign(r, { side: me.p[0], turn: me.heading() * 57.3, sp: me.fwdSpeed / MPH, gone: Math.hypot(it.p[0] - side, it.p[2] + 16), itTurn: (it.heading() - yaw) * 57.3, half: (me.L + it.L) / 2, wide: me.halfTrack + it.halfTrack });
}
let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what); }, f = (x, n = 1) => x.toFixed(n), W = "jeep-wrangler-jl", B = "ford-bronco";
for (const side of [2.4, 3.2]) { const r = meet(W, B, side, 0, 30, { drive: 0.3 }); say(!r.hit && Math.abs(r.side) < 0.1 && r.gone < 0.1, `past a parked rig, ${side} m from middle to middle: you move ${f(Math.abs(r.side))} m aside, it ${f(r.gone)} m`); }
{ const r = meet(W, B, 2.4, 0, 40, { drive: 0.5, going: 30 }); say(!r.hit && Math.abs(r.side) < 0.1, `passing one at 30 with 40 mph: you move ${f(Math.abs(r.side))} m aside`); }
for (const mph of [10, 30, 50]) { const r = meet(W, B, 0, 0, mph); say((!r.hit || r.near > r.half * 0.9) && r.up > 0.9 && r.sp > -4, `into the back of a parked one at ${mph} mph: ${f(r.near)} m between middles at the nearest (they are ${f(r.half)} m long on average), it is pushed ${f(r.gone)} m`); }
{ const r = meet(W, B, 1.5, 0, 30, { drive: 0.3 }); say(r.hit > 2 && r.turn < 0 && r.turn > -45 && r.sp > 12, `clipping its corner at 30 mph: you turn ${f(r.turn, 0)} degrees away and go on at ${f(r.sp, 0)} mph, it turns ${f(r.itTurn, 0)}`); }
{ const r = meet(W, B, 0, Math.PI / 2, 25); say(r.near > r.wide * 0.9 && r.up > 0.9, `into its side at 25 mph: ${f(r.near)} m between middles, both upright`); }
{ const a = meet("suzuki-jimny", "unimog", 0, 0, 25), b = meet("unimog", "suzuki-jimny", 0, 0, 25); say(a.gone < 1 && b.gone > 4 && b.sp > 5, `by weight: a Jimny moves a Unimog ${f(a.gone)} m, a Unimog moves a Jimny ${f(b.gone)} m`); }
// The bodies as they are drawn (js/bodies.js) must not go into each other, whichever way they meet.
const seen = v => { const b = BODY[v.rig.id], l = Math.hypot(v.m[6], v.m[8]), f = [-v.m[6] / l, -v.m[8] / l], m = (b[0] - b[1]) / 2 * l; return { x: v.p[0] + f[0] * m, z: v.p[2] + f[1] * m, f, l: (b[0] + b[1]) / 2 * l, w: b[2] }; };
const inside = (a, b) => { const A = seen(a), Q = seen(b); let best = 9; for (const o of [A, Q]) for (const n of [o.f, [-o.f[1], o.f[0]]]) { const e = q => q.l * Math.abs(q.f[0] * n[0] + q.f[1] * n[1]) + q.w * Math.abs(q.f[0] * n[1] - q.f[1] * n[0]); best = Math.min(best, e(A) + e(Q) - Math.abs((A.x - Q.x) * n[0] + (A.z - Q.z) * n[1])); } return best; };
const steep = g => Object.assign(Object.create(road), { height: (x, z) => -z * g, normal: (x, z, o) => { const l = Math.hypot(1, g); o[0] = 0; o[1] = 1 / l; o[2] = g / l; return o; } });
for (const [what, a, b, side, yaw, mph, on = road] of [["into the back", W, B, 0, 0, 30], ["corner on corner", W, B, 1.5, 0, 30], ["at 45 degrees", W, B, 0.6, 0.8, 25], ["into the tail of one across the road", W, B, 2.4, Math.PI / 2, 25], ["a tank into a Jimny", "m1-abrams", "suzuki-jimny", 0, Math.PI / 2, 20], ["up a 40 degree climb", W, B, 0, 0, 15, steep(0.84)]]) {
  let most = 0; meet(a, b, side, yaw, mph, { drive: 0.5, on, by: (x, y) => { const h = touch(x, y); most = Math.max(most, inside(x, y)); return h; } }); say(most < 0.12, `${what}: at most ${f(most * 100, 0)} cm inside each other`); }
{ w.restore(); const a = makeRig(road, W, [], 0), b = makeRig(road, B, [], 0); a.place(0, 0, 0); b.place(0, 0, 0); a.p[1] += 3; a.p[2] += 0.8; let on = 0; for (let i = 0; i < 840; i++) { a.step(1 / 60, I({ brake: 1 })); b.step(1 / 60, I({ brake: 1 })); if (touch(a, b) && a.p[1] > 1.9) on++; }
say(on > 10 && Math.min(a.upY, b.upY) > 0.9 && inside(a, b) < 0.05, `dropped on the roof of another: it lands up there, slides off and stands on its wheels beside it`); }
{ // Two friends online: each device has its own rig, and the other's as it was a moment ago. Both must feel one hit, once.
  globalThis.document ??= { fonts: { load: async () => [], check: () => true } };
  const { RemoteRig, pack } = await import("../js/remote.js");
  const far = (id, veh, me) => { const r = Object.create(RemoteRig.prototype); return Object.assign(r, { remote: true, w: road, id, rig: veh.rig, veh: makeRig(road, veh.rig.id, [], 0), model: { root: {} }, tag: { position: { set() {} }, scale: { set() {} }, material: {}, userData: { aspect: 1 } }, link: { heard() {} }, inp: {}, buf: [], lead: null, quiet: 0, delay: 0.13, kick: [0, 0, 0], off: [0, 0, 0], gave: null, got: [0, 0, 0], due: [], own: 0, g: { net: { you: me.id }, veh: me.veh, camera: { position: { distanceTo: () => 20 } }, hud: { sync() {} } } }); };
  road.pass = i => i; road.meta = w.meta;
  for (const lag of [0.03, 0.12, 0.25]) {
    w.restore(); const A = { id: "d1", veh: makeRig(road, W, [], 0) }, Q = { id: "d2", veh: makeRig(road, B, [], 0) }; A.veh.place(0, 0, 0); Q.veh.place(0, -30, 0); A.veh.v[2] = -30 * MPH; for (const q of A.veh.wheels) q.w = 30 * MPH / A.veh.r;
    A.sees = far("d2", Q.veh, A); Q.sees = far("d1", A.veh, Q); const mail = []; let most = 0, vA = 0, vQ = 0;
    for (let i = 0; i < 360; i++) { const t = i / 60;
      A.veh.step(1 / 60, I({ drive: 0.12 })); Q.veh.step(1 / 60, I({})); A.sees.step(); Q.sees.step();
      if (i % 4 === 0) { mail.push([t + lag, Q.sees, pack(A.veh, 0, null, t)], [t + lag, A.sees, pack(Q.veh, 0, null, t)]); } while (mail.length && mail[0][0] <= t) { const m = mail.shift(); m[1].take(m[2].slice(), t); }
      A.sees.advance(1 / 60, t); Q.sees.advance(1 / 60, t); if (A.sees.seen && Q.sees.seen) most = Math.max(most, inside(A.veh, A.sees.veh), inside(Q.veh, Q.sees.veh)); vA = Math.min(vA, A.veh.fwdSpeed); vQ = Math.max(vQ, Q.veh.fwdSpeed / MPH); }
    say(vQ > 10 && vQ < 26 && vA > -4 && most < 0.6, `friends online, ${lag * 1000} ms apart, 30 mph into the back of one: the one hit is thrown to ${f(vQ, 0)} mph, neither screen shows more than ${f(Math.max(0, most) * 100, 0)} cm of overlap`);
  }
}
// in a race: rivals go through the race's own loop over every pair (it once let you drive through one from 30 mph)
for (const [mph, going] of [[30, 0], [50, 0], [70, 40]]) { const r = meet("porsche-gt3-rs", "porsche-gt3-rs", 0, 0, mph, { going, by: (x, y) => { shove([x, y]); return 0; } }); say(r.near > r.half * 0.85 && r.up > 0.9, `a race: into the back of a rival, ${mph} mph into ${going}: ${f(r.near)} m between middles at the nearest (they are ${f(r.half)} m long)`); }
if (bad) process.exit(1); console.log("Contact check passed.");
