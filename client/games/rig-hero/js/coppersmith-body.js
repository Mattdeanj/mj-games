// The Coppersmith standing up: what its legs and its fists do. Physics only, as js/legs.js and js/diggers.js are: js/coppersmith.js turns the truck into this and back, and
// js/coppersmith-model.js draws both. (The owner, 2026-12-31, yes to "punches, grabs and throws rigs, has an arm cannon".)
//
// The legs are the walker's, with one thing more: the truck comes out of the change as fast as it was driven, which is quicker than it can run. So it lands on
// its feet and slides, sparks and all, until it is slow enough to take a step.
// The fists are a `tool` like the excavator's arm (`kind: "arm"`), so whatever carries, throws, hurts and reports a rig in a bucket does it for one in these hands too.
import { Legs } from "./legs.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const SLIDES = 1.18, STEPS = 0.8;      // shares of its top speed: faster than the first and it slides, until it is down to the second
export class BotLegs extends Legs {
  constructor(veh, rubbed) { super(veh, rubbed); this.sliding = 0; }
  _step(h, u, side, yaw) {
    const V = this.veh, top = V.rig.vmax, sp = Math.hypot(u, side); if (sp > top * SLIDES && V.m[4] > 0.5) this.slid = true; else if (sp < top * STEPS) this.slid = false;
    if (!this.slid) { this.sliding = Math.max(0, this.sliding - h * 4); return super._step(h, u, side, yaw); }
    // one foot ahead of the other, side on to the way it goes, and both of them on the ground
    const w = V.world, reach = this.most + 0.25, hy = V.p[1] + V.m[4] * this.hipY; let down = false;
    for (const f of this.feet) { this._under(f, f.side * 0.55, f.side * 0.2); const y = w.height(f.tx, f.tz); if (hy - y > reach) { f.x = f.tx; f.z = f.tz; f.y = hy - this.most; f.on = false; f.sw = 0.6; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.ty = y; f.T = 0.3; f.lift = f.y; continue; } const was = f.on; this._plant(f, f.tx, f.tz, was ? 0 : 1); down = true; }
    this.sliding = down ? Math.min(1, this.sliding + h * 8) : 0;
  }
}

// Metres and seconds. REACH: from the middle of it to the nearest steel of the other rig, for a fist and for a hand.
const REACH = { punch: 3.9, grab: 4.2 }, WIDE = { punch: 0.95, grab: 1.15 }, LIFTS = 20000, HOLDS = 5, HURL = 15;      // how far off its aim something may be and still be met, rad; the heaviest rig it can pick up, kg; s it can hold one; m/s it throws it
export const PUNCH = { back: 0.16, hit: 0.27, over: 0.6 }, GRAB = { reach: 0.34, lift: 0.95 }, TOSS = { go: 0.26, over: 0.6 };
const OVERHEAD = 7.7, MODES = ["rest", "punch", "grab", "hold", "throw", "back"];
export class Fists {
  constructor(veh) { this.v = veh; this.kind = "arm"; this.fists = true; this.cap = 1; this.dig = false; this.z = 0; this.reset(); }
  reset() { this.mode = "rest"; this.t = 0; this.yaw = 0; this.left = true; this.prey = null; this.events = []; this.wait = 0; this.tossed = 0; this.threw = 0; this.load = this.cutting = this.shed = 0; this.landed = false; this.state = 0; this.no = 0; }
  get busy() { return this.mode !== "rest"; }
  // Both hands are full, or one is on its way: no time to shoot.
  get handsFull() { return this.mode === "grab" || this.mode === "hold" || this.mode === "throw"; }
  get aim() { return this.v.gun && this.v.gun.aim; }
  set aim(a) { /* the gun has it */ }
  get off() { return false; }
  _say(e, more) { if (this.events.length < 12) this.events.push({ e, ...more }); }
  _to(m) { this.mode = m; this.t = 0; this.landed = false; }
  // Which way it looks, on its own axes: the cannon and the fists go the same way.
  _way() { const G = this.v.gun; return G ? G.yaw : 0; }
  // How far the nearest steel of a rig is, from the middle of this one, and how far round.
  _gap(o) {
    const v = this.v, m = o.m, p = v.p, dx = p[0] - o.p[0], dz = p[2] - o.p[2], dy = p[1] - v.cgH - (o.p[1] - o.cgH), x = clamp(dx * m[0] + dz * m[2], -o.rig.w / 2, o.rig.w / 2), z = clamp(dx * m[6] + dz * m[8], o.noseZ ?? -o.L / 2, o.tailZ ?? o.L / 2);
    const X = o.p[0] + m[0] * x + m[6] * z - p[0], Z = o.p[2] + m[2] * x + m[8] * z - p[2], M = v.m, d = Math.hypot(X, Z), a = Math.atan2(X * M[0] + Z * M[2], -(X * M[6] + Z * M[8]));
    return { d, a: d < 0.8 ? 0 : a, x, z, up: -dy };
  }
  _pick(kind) {
    let best = null, top = 1e9; const way = this._way(), A = this.aim; for (const o of this.near ? this.near() : []) { if (o === this.v || !o.rig || o.p[1] < -900) continue; const q = this._gap(o); if (q.d > REACH[kind] || q.up > 4.5 || q.up < -3) continue; const off = Math.abs(wrap(q.a - way)); if (off > WIDE[kind] && q.d > 1.6) continue; const n = q.d + off * 2 - (A && A[3] === o ? 3 : 0); if (n < top) { top = n; best = { o, q }; } } return best;
  }
  // Is there somebody in reach of a hand?
  get within() { return this._pick("grab"); }
  punch() { if (this.busy || this.wait > 0) return ""; this.left = !this.left; this._to("punch"); return "punch"; }
  // Take hold of a rig, and with one in its hands, throw it.
  scoop() { if (this.mode === "hold") { if (this.t < 0.25) return ""; this._to("throw"); return "throw"; } if (this.busy || this.wait > 0) return ""; const P = this._pick("grab"); this.prey = P ? P.o : null; this._to("grab"); return "grab"; }
  smash() { return this.punch(); }
  drop() { if (this.mode !== "hold") return false; this.prey = null; this._to("back"); return true; }
  step(dt) {
    const v = this.v; if (!v.m || !isFinite(v.p[0])) return; this.t += dt; if (this.far) return; if (this.wait > 0) this.wait -= dt; if (this.tossed > 0) this.tossed -= dt; this.yaw = this._way(); const M = this.mode, P = this.prey;
    if (M !== "rest" && v.upY < 0.35) { this.prey = null; return this._to("rest"); }
    if (M === "punch") {
      if (!this.landed && this.t >= PUNCH.hit) { this.landed = true; const q = this._pick("punch"); if (q) { const o = q.o, m = o.m, X = o.p[0] - v.p[0], Z = o.p[2] - v.p[2], L = Math.hypot(X, Z) || 1, y = clamp(0.9 - q.q.up, 0.3, o.rig.roof - 0.2) - o.cgH; this._say("punch", { veh: o, p: [o.p[0] + m[0] * q.q.x + m[3] * y + m[6] * q.q.z, o.p[1] + m[1] * q.q.x + m[4] * y + m[7] * q.q.z, o.p[2] + m[2] * q.q.x + m[5] * y + m[8] * q.q.z], at: [q.q.x, y, q.q.z], dir: [X / L, -0.15, Z / L] }); } else this._say("swing"); }
      if (this.t >= PUNCH.over) { this._to("rest"); this.wait = 0.12; }
    } else if (M === "grab") {
      if (this.t < GRAB.reach) return; if (!P || this._gap(P).d > REACH.grab + 1) { this._say("missed"); this.prey = null; return this._to("back"); }
      const top = P.rig.roof - P.cgH; if (P.mass > LIFTS) { this._say("crush", { veh: P, at: [0, top, 0], heavy: true }); this.prey = null; this.wait = 1.6; return this._to("back"); } this._say("grab", { veh: P, at: [0, top, 0] }); this._to("hold");
    } else if (M === "hold") { if (!P || P.p[1] < -900 || Math.hypot(P.p[0] - v.p[0], P.p[2] - v.p[2]) > 12) { this.prey = null; return this._to("back"); } if (this.t > HOLDS) { this._say("slip"); this.prey = null; this._to("back"); } }
    else if (M === "throw") { if (!P) return this._to("back"); if (!this.landed && this.t >= TOSS.go) { this.landed = true; this._say("throw", { veh: P, v: this.fling(P) }); this.threw = P.no || 0; this.tossed = 0.7; this.prey = null; this.wait = 1.2; this._to("back"); this.t = TOSS.go; } }
    else if (M === "back" && this.t > 0.5) this._to("rest");
  }
  // How a rig leaves its hands, m/s in the world: the way it looks, and up.
  fling(P) { const m = this.v.m, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = HURL * Math.min(1, Math.sqrt(3600 / P.mass) + 0.25), x = s * m[0] - c * m[6], z = s * m[2] - c * m[8], l = Math.hypot(x, z) || 1, v = this.v.v; return [x / l * k + v[0] * 0.5, k * 0.3, z / l * k + v[2] * 0.5]; }
  // Where a rig is carried: over its head, its belly on the hands; on the way up first in front.
  hang(o) { const v = this.v, m = v.m, k = clamp(this.t / GRAB.lift, 0, 1), e = k * k * (3 - 2 * k), y = (2.6 + (OVERHEAD - 2.6) * e) + o.cgH - v.cgH, out = 3.4 * (1 - e) + 0.5, s = Math.sin(this.yaw) * out, c = -Math.cos(this.yaw) * out; return [0, 1, 2].map(i => v.p[i] + m[i] * s + m[3 + i] * y + m[6 + i] * c); }
  get teeth() { return this.hang({ cgH: 0.6 }); }
  sub() {}
  guard() { return 1; }
  get hits() { return 1; }
  // Three numbers for a friend's game (as the excavator's): which way it looks; what the hands do, which of them, since when, whom it holds (1) or has just thrown (2) and that one's number; nothing.
  tell() { const st = this.mode === "hold" || this.mode === "throw" ? 1 : this.tossed > 0 ? 2 : 0; return [this.yaw, MODES.indexOf(this.mode) + 8 * ((this.left ? 1 : 0) + 2 * (clamp(Math.round(this.t * 20), 0, 127) + 128 * (st + 4 * (st ? st === 1 && this.prey ? this.prey.no || 0 : this.threw || 0 : 0)))), 0]; }
  hear(a, b, f) {
    this.far = true; this.yaw = wrap(a[0] + wrap(b[0] - a[0]) * f); let n = b[1] || 0; const take = k => { const r = n % k; n = Math.floor(n / k); return r; }, mode = MODES[take(8)] || "rest", left = !!take(2), t = take(128) / 20, st = take(4); if (mode !== this.mode || left !== this.left || Math.abs(t - this.t) > 0.4) { this.mode = mode; this.left = left; this.t = t; }
    if (this.state === 1 && st === 2) this._say("tossed", { no: n }); this.state = st; this.no = n;
  }
}
