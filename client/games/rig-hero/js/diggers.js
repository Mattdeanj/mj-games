// The bulldozer's blade and the excavator's arm (the owner, 2026-12-28: "a helicopter, an excavator, and a bulldozer. Also, see what you
// can do by having the excavator and the bulldozer actually move terrain around"). Physics only: js/digger-model.js draws them,
// js/digger-ui.js has the keys, the dust and the sound, and js/earth.js is the ground they move.
//
// A rig with `blade` or `arm` on its row (js/rigs.js) gets one of these as `veh.tool`. Vehicle.step works it once a step, whoever drives.
//  - `dig` is off until the game says this rig may move the ground (its driver's own, and not on a stadium's floor).
//  - What it takes is counted: `load` m³ of loose earth, `cap` at most. What does not fit falls beside it. None of it is lost.
//  - `guard` says what a shell or a bumper still does to the rig behind the steel (js/derby-core.js asks).
import { Earth } from "./earth.js";
import { ROCK, ASPHALT, ICE } from "./surfaces.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), to = (a, b, d) => a + clamp(b - a, -d, d);
export const works = w => w.works || (w.works = new Earth(w));
export const toolOf = veh => veh.rig.blade ? new Blade(veh) : veh.rig.arm ? new Arm(veh) : null;
const spot = (v, x, y, z) => { const m = v.m, p = v.p; return [p[0] + m[0] * x + m[3] * y + m[6] * z, p[1] + m[1] * x + m[4] * y + m[7] * z, p[2] + m[2] * x + m[5] * y + m[8] * z]; };

// ---------------------------------------------------------------- the blade
// It is held to a grade and not to the rig: the height it is set to is over a plane that follows the ground under the tracks slowly, so
// a rough patch comes out flat, and a cut stays as deep as it was set while the tracks go down into it.
const RATE = 0.95, STOPS = [-0.4, -0.2, 0], MOVES = 0.2, TAP = 0.34;      // m/s; where a tap takes it: a deep cut, a cut, level with the ground (and all the way up); s a key is down before the blade goes with it, and s a press may last and still be a tap
const HUMP = 0.22;                  // a heap or a hollow more than this off the grade, m, does not bend it any further: it is cut through, or filled
const FLOW = 9;                      // how fast it drops what it holds, m³/s
const HEAVY = 9500, MOST = 460e3;    // N to push a m³ along the ground, and the most that is ever asked of the tracks
export class Blade {
  constructor(veh) { const B = veh.rig.blade; this.v = veh; this.kind = "blade"; this.w = B.w; this.h = B.h; this.up = B.up; this.cap = B.cap; this.z = -veh.a - B.out; this.dig = false; this.reset(); }
  reset() { this.lift = this.want = this.up; this.load = 0; this.F = 0; this.hold = 0; this.heldT = 0; this.stay = 0; this.ref = null; this.at = this.up; this.tilt = 0; this.floor = 0; this.cutting = 0; this.shed = 0; this.met = 0; this.stall = 0; }
  // The two keys: dir 1 up, -1 down, 0 let go. A tap goes to the next stop; held, it moves for as long as it is held, and waits a moment at ground level.
  key(dir) {
    if (dir === this.hold) return; if (!dir) { if (this.heldT < TAP) { this.want = this.had; this.nudge(this.hold); } else this.want = this.lift; } else this.had = this.want; this.hold = dir; this.heldT = 0; this.stay = 0;
  }
  nudge(dir) { const S = [...STOPS, this.up], now = this.want; this.want = dir > 0 ? S.find(s => s > now + 0.02) ?? this.up : [...S].reverse().find(s => s < now - 0.02) ?? S[0]; }
  get name() { const l = this.want; return l > this.up - 0.06 ? "up" : l > 0.03 ? "raised" : l > -0.03 ? "level" : Math.round(-l * 39.37) + " in"; }
  step(dt) {
    const v = this.v, w = v.world, was = this.lift; if (!v.tracks || !v.m) return;
    if (this.hold) { this.heldT += dt; if (this.heldT > MOVES) { if (this.stay > 0) this.stay -= dt; else { const n = clamp(this.lift + this.hold * RATE * dt, -0.6, this.up); if (n * this.lift < 0) { this.lift = 0; this.stay = 0.35; } else this.lift = n; this.want = this.lift; } } }
    else this.lift = to(this.lift, this.want, RATE * 1.6 * dt);
    this.met = Math.max(0, this.met - dt); this.cutting = Math.max(0, this.cutting - dt * 4); this.shed = Math.max(0, this.shed - dt * 3);
    const m = v.m, l = Math.hypot(m[6], m[8]) || 1, hx = -m[6] / l, hz = -m[8] / l, reach = -this.z, base0 = -v.cgH, E = spot(v, 0, base0, this.z), sl = -m[7] / l, side = m[1] / (Math.hypot(m[0], m[2]) || 1), ds = v.fwdSpeed * dt;
    if (!this.dig || v.upY < 0.6 || v.airborne > 0.15 || this.lift > 0.75) { this.at = to(this.at, this.lift, dt * 3); this.tilt = to(this.tilt, 0, dt); this.ref = null; this.F = 0; this.floor = 0; if (this.load > 0 && this.dig) this._drop(E, hx, hz, dt); return; }
    // the grade it is held to: height at the blade, fall along the way, fall across
    let G = 0; for (const a of [-1.3, 0, 1.3]) G += w.ground(E[0] + hx * 0.9 - hz * a, E[2] + hz * 0.9 + hx * a) / 3; G -= sl * 0.9;      // (the ground just ahead of it, not yet touched)
    const R = this.ref || (this.ref = { y: G, s: sl, c: side }), go = Math.abs(ds) + Math.abs(v.w[1]) * dt * 1.6; R.y += R.s * ds + clamp(G - R.y, -HUMP, HUMP) * Math.min(1, go / 2.2); R.s += (sl - R.s) * Math.min(1, go / 6); R.c += (side - R.c) * Math.min(1, go / 5);
    if (this.stall > 0.5 && this.lift < 0) { this.ease = Math.min(0.35, (this.ease || 0) + dt * 0.12); } else this.ease = Math.max(0, (this.ease || 0) - dt * 0.03);      // (too deep for the engine: it comes up by itself until the rig moves)
    let y = R.y + this.lift + this.floor + this.ease; y = clamp(y, E[1] - 0.75, E[1] + this.up); this.at = to(this.at, y - E[1], dt * 2.5); y = E[1] + this.at; this.tilt = to(this.tilt, clamp(R.c - side, -0.12, 0.12), dt * 0.6); const half = this.w / 2, edge = a => y + R.c * a, world = works(w);
    this.floor = Math.max(0, this.floor - dt * 0.5);
    let work = 0;
    if (ds > 2e-4) {
      const c = world.cut(E[0], E[2], hx, hz, half, -0.2, 0.3 + ds, edge, 3, 0.6); this.load += c.v; work = c.f * 0.25 / ds; if (c.v > 0.002) this.cutting = 1; if (c.hard > 0.02) { this.floor = Math.min(0.7, this.floor + Math.min(c.hard, dt * 1.6)); this.met = Math.min(1, c.hard * 3 + 0.3); }
      if (this.load > 0) { const lay = world.spread(E[0], E[2], hx, hz, half, -0.35 - ds, 0.15, edge, Math.min(this.load, FLOW * dt)); this.load -= lay; if (lay > 0.003) this.shed = 1; }
      const over = this.load - this.cap; if (over > 0) { for (const s of [-1, 1]) { const q = s * (half + 0.3); world.tip(E[0] - hz * q + hx * 0.3, E[2] + hx * q + hz * 0.3, 0.95, over / 2); } this.load = this.cap; this.shed = 1; }
      const kg = w.plow ? w.plow(E[0], E[2], hx, hz, half, ds) : 0; work += kg * 9.81 * 0.55 / 1000;
    } else if (ds < -2e-3 && this.load > 0) this._drop(E, hx, hz, dt);
    const F = ds > 2e-4 ? Math.min(MOST, work * 1000 + this.load * HEAVY) : 0; this.F += (F - this.F) * Math.min(1, dt * (F > this.F ? 7 : 12)); this.stall = v.fwdSpeed < 0.5 && this.pushing ? this.stall + dt : 0;
  }
  _drop(E, hx, hz, dt) { const v = Math.min(this.load, FLOW * dt), got = works(this.v.world).tip(E[0] + hx * 1.1, E[2] + hz * 1.1, 1.5, v); this.load -= got || v; if (this.load < 1e-3) this.load = 0; this.shed = 1; }
  // Each small step of the physics: what the ground does to the blade. at(ox, oy, oz, X, Y, Z) puts a force on the rig.
  sub(at, input) { this.pushing = input.drive > 0.4; if (!(this.F > 50)) return; const v = this.v, m = v.m, sp = v.fwdSpeed, F = -this.F * Math.tanh(Math.max(0, sp) / 0.25), l = Math.hypot(m[6], m[8]) || 1, x = m[3] * (0.5 - v.cgH) + m[6] * this.z, y = m[4] * (0.5 - v.cgH) + m[7] * this.z, z = m[5] * (0.5 - v.cgH) + m[8] * this.z; at(x, y, z, -m[6] / l * F, 0, -m[8] / l * F); }
  // The share of a hit that gets past the steel: at, dir in the rig's own axes (it looks down -z).
  guard(at, dir, kind) { if (kind === "smash" || kind === "crush") return 0.6; if (!(dir[2] > 0.5)) return 1; return kind === "ram" ? 0.4 : kind === "wall" ? 0.5 : this.lift > this.up * 0.45 ? 0.1 : 0.45; }
  // what it adds to a rig it runs into
  get hits() { return 2; }
  // For a friend's game: how high it is, how it is tilted, how full. hear: between two reports, f of the way.
  tell() { return [this.at, this.tilt, this.load]; }
  hear(a, b, f) { this.far = true; this.at = a[0] + (b[0] - a[0]) * f; this.tilt = a[1] + (b[1] - a[1]) * f; this.load = b[2]; }
}

// ---------------------------------------------------------------- the arm
// Lengths and places in metres: the house turns about `z` (from the rig's centre of gravity); the boom's foot is `foot` = [ahead of that, up].
export const ARM = { foot: [0.75, 1.95], boom: 5.7, stick: 2.95, tip: 1.55, wide: 1.7, near: 3.7, far: 9.1 };
const SLEW = 1.15, REACH_V = 5.5, CURL = 4.2, HOLDS = 4.5, THROW = 13;      // rad/s, m/s, rad/s; s it holds one; m/s it throws it
export const GRABS = 26000;      // the heaviest rig it can lift, kg
const OPEN = -1.45, HELD = -3.45, SPILL = -1.1;      // which way the bucket's teeth look, from straight ahead (0) round under to the cab (-pi)
export class Arm {
  constructor(veh) { this.v = veh; this.kind = "arm"; this.cap = veh.rig.arm.cap; this.dig = false; this.z = veh.rig.arm.z || 0; this.reset(); }
  reset() { this.yaw = 0; this.x = 5.2; this.y = 3.4; this.curl = HELD; this.load = 0; this.mode = "rest"; this.t = 0; this.aim = null; this.prey = null; this.held = 0; this.events = []; this.cutting = 0; this.shed = 0; this.wait = 0; this.tossed = 0; this.threw = 0; }
  get busy() { return this.mode !== "rest"; }
  // Where the bucket's hinge is, in the rig's own axes; and the same in the world.
  hinge(x = this.x, y = this.y) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [s * x, y - this.v.cgH, this.z - c * x]; }
  world(x, y) { const q = this.hinge(x, y); return spot(this.v, q[0], q[1], q[2]); }
  get teeth() { return this.world(this.x + ARM.tip * Math.cos(this.curl), this.y + ARM.tip * Math.sin(this.curl)); }
  // Boom, stick and bucket as angles from level, for whoever draws them.
  pose() {
    const dx = this.x - ARM.foot[0], dy = this.y - ARM.foot[1], A = ARM.boom, B = ARM.stick, d = clamp(Math.hypot(dx, dy), Math.abs(A - B) + 0.05, A + B - 0.02), up = Math.atan2(dy, dx) + Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1));
    return [up, Math.atan2(this.y - ARM.foot[1] - A * Math.sin(up), this.x - ARM.foot[0] - A * Math.cos(up)), this.curl];
  }
  // The aim in the house's own terms: which way, how far out, and how high the ground (or what is there) is, over the ground the rig stands on.
  _aim() {
    const v = this.v, m = v.m, A = this.aim; if (!A) return { yaw: 0, r: 6.2, y: this._ground(0, 6.2), far: false };
    const dx = A[0] - v.p[0], dy = A[1] - v.p[1], dz = A[2] - v.p[2], x = dx * m[0] + dy * m[1] + dz * m[2], z = dx * m[6] + dy * m[7] + dz * m[8] - this.z, yaw = Math.atan2(x, -z), R = Math.hypot(x, z), r = clamp(R, ARM.near, ARM.far); return { yaw, r, y: this._ground(yaw, r), far: R > ARM.far + 1.2 };
  }
  // The height of the ground at (yaw, r) round the house, in the rig's axes, from where its tracks stand
  _ground(yaw, r) { const v = this.v, w = v.world, q = spot(v, Math.sin(yaw) * r, -v.cgH, this.z - Math.cos(yaw) * r); return (w.height(q[0], q[2]) - q[1]) * Math.max(0.5, v.m[4]); }
  _go(x, y, curl, dt, k = 1) { const dx = x - this.x, dy = y - this.y, L = Math.hypot(dx, dy), s = REACH_V * k * dt; if (L > s) { this.x += dx / L * s; this.y += dy / L * s; } else { this.x = x; this.y = y; } this.curl = to(this.curl, curl, CURL * k * dt); const X = this.x - ARM.foot[0], Y = this.y - ARM.foot[1], d = Math.hypot(X, Y), most = ARM.boom + ARM.stick - 0.05; if (d > most) { this.x = ARM.foot[0] + X / d * most; this.y = ARM.foot[1] + Y / d * most; } return L <= s && Math.abs(this.curl - curl) < 0.05; }
  _say(e, more) { if (this.events.length < 12) this.events.push({ e, ...more }); }
  // The keys. rig: the one the view is on, if it is near enough to be reached.
  scoop() {
    if (this.wait > 0) return "";
    if (this.mode === "hold") { this._to("throw"); return "throw"; } if (this.busy) return "";
    if (this.load > 0.05) { this._to("dump"); return "dump"; }
    const P = this._prey(); if (P) { this.prey = P; this._to("grab"); return "grab"; } if (!this.dig) { this._say("nodig"); return ""; }
    const A = this._aim(); this.from = { yaw: A.yaw, r: Math.max(A.r, ARM.near + 1.6) }; this._to("reach"); return "dig";
  }
  drop() { if (this.mode === "hold") { this.prey = null; this._to("rest"); return true; } if (!this.busy && this.load > 0.05) { this._to("dump"); return true; } return false; }
  smash() { if (this.busy || this.wait > 0) return ""; const A = this._aim(); this.from = { yaw: A.yaw, r: A.r }; if (this.load > 0) { this._to("dump"); return "dump"; } this._to("raise"); return "smash"; }
  _to(m) { this.mode = m; this.t = 0; this.hit = false; }
  // A rig it can take hold of: the one the view is on, or the nearest to the bucket.
  _prey(r = 3.4) { let best = null, top = r; const T = this.near ? this.near() : [], q = this.aim ? this.aim : this.world(6.2, 1); for (const o of T) { if (o === this.v) continue; const L = this._from(o); if (L > ARM.far + 1.4) continue; const d = this.aim && this.aim[3] === o ? 0 : Math.hypot(o.p[0] - q[0], o.p[2] - q[2]); if (d < top) { top = d; best = o; } } return best; }
  _from(o) { const c = spot(this.v, 0, 0, this.z); return Math.hypot(o.p[0] - c[0], o.p[2] - c[2]); }
  step(dt) {
    const v = this.v; if (!v.m || !isFinite(v.p[0])) return; if (this.far) return; this.t += dt; this.cutting = Math.max(0, this.cutting - dt * 4); this.shed = Math.max(0, this.shed - dt * 3); if (this.wait > 0) this.wait -= dt; if (this.tossed > 0) this.tossed -= dt;
    const A = this._aim(), M = this.mode, slew = (yaw, k = 1) => { const d = wrap(yaw - this.yaw), s = SLEW * k * dt; this.yaw = wrap(this.yaw + clamp(d, -s, s)); return Math.abs(d); }; this.off = A.far;
    if (M === "rest") {
      slew(A.yaw); const full = this.load > 0.05, over = Math.max(A.y, 0), r = clamp(A.r - (full ? 0.2 : 0.3), 4.2, 8); this._go(r, over + (full ? 3.1 : 2.55), full ? HELD : OPEN, dt, 0.8);
    } else if (M === "reach") {      // over the spot, teeth down
      const f = this.from, g = this._ground(f.yaw, f.r), ok = slew(f.yaw, 1.3) < 0.04; if (this._go(f.r - ARM.tip * Math.cos(OPEN), g + 0.25 - ARM.tip * Math.sin(OPEN), OPEN, dt, 1.3) && ok || this.t > 3) { this._to("dig"); this.g0 = g; this.took = 0; this.deep = 0; }
    } else if (M === "dig") {      // in, along toward the cab, and round
      const f = this.from, k = clamp(this.t / 1.5, 0, 1), inn = Math.min(1, k * 3.2), pull = clamp((k - 0.18) / 0.72, 0, 1), curl = OPEN + (-2.75 - OPEN) * Math.pow(k, 1.6), r = f.r - 2.7 * pull, y = Math.min(this.g0, this._ground(f.yaw, Math.max(2.4, r - 0.8)) + 0.2) - 0.85 * inn + 0.35 * Math.max(0, pull - 0.7) + this.deep; this.x = to(this.x, Math.max(2.9, r) - ARM.tip * Math.cos(curl), 6 * dt); this.y = to(this.y, y - ARM.tip * Math.sin(curl), 6 * dt); this.curl = curl;
      if (this.dig) {
        const q = this.teeth, c = spot(v, 0, 0, this.z), dx = q[0] - c[0], dz = q[2] - c[2], L = Math.hypot(dx, dz) || 1, W = works(v.world), room = this.cap - this.load, got = room > 0.01 ? W.cut(q[0], q[2], dx / L, dz / L, ARM.wide / 2, -0.3, 0.35, () => q[1], room, 0.5) : { v: 0, hard: 0 };
        this.load += got.v; this.took += got.v; if (got.v > 0.003) this.cutting = 1; if (got.hard > 0.05) { this.deep += Math.min(got.hard, dt * 2.2); this.met = 1; if (!this.hit) { this.hit = true; this._say("rock"); } }
      }
      if (k >= 1 || this.load >= this.cap - 0.02 && this.curl < -2.4) { this._to("lift"); this._say("full", { v: this.took }); }
    } else if (M === "lift") { if (this._go(clamp(this.x, 4.4, 7.5), Math.max(this.g0, 0) + 3, HELD, dt, 1.1) || this.t > 1.6) this._to("rest"); }
    else if (M === "dump") {
      const ok = slew(A.yaw) < 0.12, r = clamp(A.r - 0.5, 4, 8); if (this.t < 0.02) this.poured = 0; if (!this.poured && !(ok && Math.abs(this.x - r) < 0.5) && this.t < 2.4) { this._go(r, Math.max(A.y, 0) + 3.1, HELD, dt); return; }
      this._go(r, Math.max(A.y, 0) + 3.2, SPILL, dt, 0.8); if (this.curl > -2.3 && this.load > 0) { this.poured = 1; const q = this.world(this.x + 0.6, this.y), n = Math.min(this.load, this.cap * 2.2 * dt); this.shed = 1; if (this.dig) works(v.world).tip(q[0], q[2], 1.25, n); this.load -= n; if (this.load < 1e-3) this.load = 0; } if (!this.load && this.curl > SPILL - 0.1 || this.t > 5) { this.load = 0; this._to("rest"); }
    } else if (M === "raise") { slew(this.from.yaw, 1.5); if (this._go(this.from.r - 0.4, Math.max(A.y, 0) + 5, -2.1, dt, 1.7) || this.t > 0.7) this._to("slam"); }
    else if (M === "slam") {      // straight down with the back of the bucket
      const g = this._ground(this.yaw, this.x), q = this.world(this.x, this.y - 0.7); this.y -= (6 + 34 * this.t) * dt; const T = this.near ? this.near() : []; let on = null; for (const o of T) if (o !== v && !on) { const m = o.m, dx = q[0] - o.p[0], dy = q[1] - o.p[1], dz = q[2] - o.p[2], X = dx * m[0] + dy * m[1] + dz * m[2], Y = dx * m[3] + dy * m[4] + dz * m[5], Z = dx * m[6] + dy * m[7] + dz * m[8]; if (Math.abs(X) < o.rig.w / 2 + 0.7 && Math.abs(Z) < o.L / 2 + 0.7 && Y < o.rig.roof - o.cgH + 0.1 && Y > -o.cgH - 1) on = [o, [clamp(X, -o.rig.w / 2, o.rig.w / 2), Math.min(Y, o.rig.roof - o.cgH), clamp(Z, -o.L / 2, o.L / 2)]]; }
      if (on || this.y < g + 0.75) { this._say("slam", { p: q, veh: on && on[0], at: on && on[1] }); this._to("back"); this.wait = 1.6; }
    } else if (M === "back") { if (this.t > 0.35 && (this._go(5.6, Math.max(A.y, 0) + 3, OPEN, dt) || this.t > 1.6)) this._to("rest"); }
    else if (M === "grab" || M === "hold" || M === "throw") this._seize(M, dt, slew, A);
  }
  _seize(M, dt, slew, A) {
    const v = this.v, P = this.prey; if (!P || P.p[1] < -900 || M !== "throw" && this._from(P) > ARM.far + 2.5) { this.prey = null; return this._to("rest"); }
    const m = v.m, dx = P.p[0] - v.p[0], dy = P.p[1] - v.p[1], dz = P.p[2] - v.p[2], x = dx * m[0] + dy * m[1] + dz * m[2], z = dx * m[6] + dy * m[7] + dz * m[8] - this.z, y = dx * m[3] + dy * m[4] + dz * m[5] + v.cgH, r = Math.hypot(x, z), top = P.rig.roof - P.cgH;
    if (M === "grab") {
      const off = slew(Math.atan2(x, -z), 1.7), there = this._go(clamp(r, ARM.near, ARM.far - 0.4), y + top + 0.35, -1.9, dt, 1.6);
      if (there && off < 0.12) { if (P.mass > GRABS) { this._say("crush", { veh: P, at: [0, top, 0] }); this.prey = null; this._to("back"); this.wait = 2.2; } else { this._say("grab", { veh: P, at: [0, top, 0] }); this._to("hold"); } } else if (this.t > 1.8) { this._say("missed"); this.prey = null; this._to("rest"); }
      return;
    }
    if (M === "hold") { slew(A.yaw); this._go(6.4, 5.2, -2.5, dt, 0.8); if (this.t > HOLDS) { this._say("slip"); this.prey = null; this._to("rest"); } return; }
    // thrown: a swing out and up, and it lets go
    this._go(8.2, 6.6, -0.9, dt, 2.2); if (this.t > 0.22) { this._say("throw", { veh: P, v: this.fling(P) }); this.threw = P.no || 0; this.tossed = 0.7; this.prey = null; this.wait = 1.2; this._to("back"); }
  }
  // How a rig leaves the bucket, m/s in the world
  fling(P) { const m = this.v.m, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = THROW * Math.min(1, Math.sqrt(3200 / P.mass) + 0.25), u = [s * k, k * 0.42, -c * k]; return [0, 1, 2].map(i => m[i] * u[0] + m[3 + i] * u[1] + m[6 + i] * u[2]); }
  // Where a rig hangs from the bucket: its centre, in the world.
  hang(o) { const q = this.world(this.x, this.y); q[1] -= (o.rig.roof - o.cgH) * 0.8 + 0.35; return q; }
  sub() {}
  guard(at, dir, kind) { if (kind === "ram" || kind === "wall") return 1; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return -(dir[0] * s - dir[2] * c) > 0.7 ? 0.4 : 1; }      // (what comes from where the arm points meets the bucket first)
  get hits() { return 1; }
  // Three numbers for a friend's game: which way the house looks; the bucket's place and turn, whom it has hold of (1) or has just thrown (2), and that one's number, in one; how full it is.
  tell() { const st = this.mode === "hold" || this.mode === "throw" ? 1 : this.tossed > 0 ? 2 : 0, q = (x, n) => Math.max(0, Math.min(n, Math.round(x))); return [this.yaw, q(this.x * 10, 127) + 128 * (q((this.y + 6) * 10, 255) + 256 * (q((this.curl + 5) * 25, 255) + 256 * (st + 4 * (st ? st === 1 && this.prey ? this.prey.no || 0 : this.threw || 0 : 0)))), this.load]; }
  _read(n) { const take = k => { const r = n % k; n = Math.floor(n / k); return r; }; return [take(128) / 10, take(256) / 10 - 6, take(256) / 25 - 5, take(4), n]; }
  hear(a, b, f) {
    this.far = true; const p = this._read(a[1]), q = this._read(b[1]), L = i => p[i] + (q[i] - p[i]) * f; this.yaw = wrap(a[0] + wrap(b[0] - a[0]) * f); this.x = L(0); this.y = L(1); this.curl = L(2); this.load = b[2]; if (this.state === 1 && q[3] === 2) this._say("tossed", { no: q[4] }); this.state = q[3]; this.no = q[4];
  }
}
// A rig that hangs from a bucket is carried to where that is: pulled there, not set there, so it swings and its weight is felt.
export function carried(o, P, dt) { const k = 7, most = 9; for (let i = 0; i < 3; i++) { const want = clamp((P[i] - o.p[i]) * k, -most, most); o.v[i] += (want - o.v[i]) * Math.min(1, dt * 9); o.w[i] *= Math.exp(-dt * 2.5); } o.bumped = Math.max(o.bumped || 0, 0.1); }
export const thrown = (o, u) => { for (let i = 0; i < 3; i++) o.v[i] = u[i]; o.w[0] += u[2] * 0.18; o.w[2] -= u[0] * 0.18; };

// What a bucket does to the other rig when one of its `events` says so. blow: the hit as a derby counts it (js/derby-core.js strike), or null; struck: how it is thrown about.
const BLOWS = { slam: ["smash", 1, [0, -1, 0]], crush: ["crush", 1, [0, -1, 0]], grab: ["crush", 0.4, [0, -1, 0]], throw: ["thrown", 1, [0, 1, 0]], punch: ["punch", 1, [0, 0, 0]] };
export const blow = (v, E) => { const B = E.veh && BLOWS[E.e]; return B ? { kind: B[0], by: v, veh: E.veh, direct: true, power: B[1], p: E.p || v.tool.teeth, at: E.at || [0, 0.2, 0], dir: E.dir || B[2], speed: 12 } : null; };
export function struck(v, E) {
  const o = E.veh; if (!o) return; if (E.e === "throw") return thrown(o, E.v);
  if (E.e === "punch") { const k = 7.5 * Math.min(1.35, Math.sqrt(2400 / o.mass)), d = E.dir; o.v[0] += d[0] * k; o.v[2] += d[2] * k; o.v[1] += k * 0.28; o.w[0] += d[2] * 0.14 * k; o.w[2] -= d[0] * 0.14 * k; o.w[1] += Math.max(-1.4, Math.min(1.4, ((E.p[2] - o.p[2]) * d[0] - (E.p[0] - o.p[0]) * d[2]) * 0.14 * k)); if (o._hit) o._hit(2.5, "blast"); return; }
  if (E.e !== "slam") return;
  const ux = o.p[0] - v.p[0], uz = o.p[2] - v.p[2], L = Math.hypot(ux, uz) || 1, k = 4.5 * Math.min(1.3, Math.sqrt(2200 / o.mass)); o.v[0] += ux / L * k; o.v[2] += uz / L * k; o.v[1] -= 1.5; o.w[0] += uz / L * 0.5; o.w[2] -= ux / L * 0.5; if (o._hit) o._hit(3, "blast");
}
