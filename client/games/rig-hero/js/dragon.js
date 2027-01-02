// A dragon's legs and wings (the owner, 2027-01-02: "I would like a dragon. Should be the same size as the monkey. Fly ...", and "It should be able to climb as
// well"). On the ground it is js/paws.js, four feet and nothing else; on a building js/facade.js, as the giant ape. This adds the air:
//  - Up (`input.climb`, 0 to 1) has it crouch and spring off the ground, a roof or a wall. In the air Up climbs and Down sinks, and comes in to land; let go of both and it keeps
//    its height. It lands on roofs as on the ground, and flown or pushed at a wall it takes hold of it. Dropped from high up it opens its wings by itself.
//  - It flies nose first: the stick says where to, it banks round to there and is carried on by what speed it has. Let go of, it rears back and hangs on its beating wings.
//  - `flap` is what the wings do, for whoever draws and sounds them (js/dragon-pose.js, js/beast-ui.js): they beat hard to climb, hover and start off, and at cruising speed it beats
//    a few times and glides. A friend's is worked out here from nothing but where that dragon is and how it moves, so no message had to be added for it.
//  - In a demolition nobody can bump what stays in the air, so there its wings tire (`limited`), as Meridian's pack does (js/ranger.js).
import { Ape } from "./ape.js";
import { Paws } from "./paws.js";

const { hypot, sin, cos, atan, atan2, min, max, abs, PI } = Math, G = 9.81, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, wrap = a => atan2(sin(a), cos(a)), near = (x, to, d) => x + clamp(to - x, -d, d), ease = t => t * t * (3 - 2 * t);
const TOP = 27, PIT = 16, DIVE = 13;         // flat out, and over a pit, m/s; how much more it gets out of a steep dive
const UP = 10, DOWN = 13;                    // climbing and sinking, m/s
const TURN = [1.9, 1.15];                    // how fast it comes round: hanging still, and flat out, rad/s
const LOFT = 16;                             // and how high over a pit, m
const AIR = 9, REST = 0.55;                  // in a demolition: seconds its wings last, and how much of them comes back in a second on the ground (as a share of a second flown)
const SPRING = 8.5, CROUCH = 0.16;           // how hard it leaves the ground, m/s, and how long it gathers itself, s
const REEL = 6;                              // a blow that changes its speed by this much knocks it out of its stride, m/s
// Where the feet are in the air, from the ground under it as it stands, m: [out, up, back], the front pair and the hind. Tucked and trailing; and reaching for the ground
const TUCK = [[1.45, 2.75, -2.7], [1.35, 2.9, 6.6]], REACH = [[1.9, -0.1, -3.4], [1.75, -0.2, 1.1]];

export class Wyrm extends Ape {
  constructor(veh, rubbed) {
    super(veh, rubbed); this.wings = true; this.rise = 0; this.two = false; this.pack = 1; this.hot = this.limited = false; this.auto = null; this._ground();
    this.flap = { open: 0, ph: 0, amp: 0, tuck: 0, brake: 0, steer: 0, n: 0, hard: 0, t: 0 };
  }
  _at() {}      // (its hind feet are always where they are)
  _ground() { this.fly = false; this.air = this.set = this.crouch = this.reel = this.yr = this.bank = this.tilt = this.legs = 0; this.seen = null; }
  reset(sp = 0) { if (this.climb) this.climb.reset(); this._ground(); this.auto = null; this.two = false; this.rise = 0; Paws.prototype.reset.call(this, sp); }
  _step(h, u, side, yaw) { this.two = false; this.rise = 0; Paws.prototype._step.call(this, h, u, side, yaw); }
  // The ground as it can stand on it, roofs and all, and how high over that (or over the water) its feet are
  _land() { const C = this.climb, w = this.veh.world; if (!C || !w) return w; C._at(this.veh.p[0], this.veh.p[2]); return C.land(w); }
  _floor(L, x, z, wet = true) { const y = L.height(x, z); return wet && (L.waters && L.waters.length || L.sea != null) ? y + max(0, L.waterDepth(x, z, y)) : y; }
  // How high it is, for the gauges
  get clear() { const V = this.veh, L = V.world && this._land(); return L ? max(0, V.p[1] - V.cgH - this._floor(L, V.p[0], V.p[2])) : 0; }

  sub(h, I) {
    const V = this.veh, T = V.tool, C = this.climb, rise = this.auto ? this._self(h) : clamp(I.climb || 0, -1, 1), fit = !(V.stalled > 0) && !(T && T.out) && !this.hot && !V.winch && !V.strap && !V.strap2; if (this.auto && this.auto.to !== undefined) I = { drive: this.auto.m, brake: 0, steer: 0, stick: { m: this.auto.m, to: this.auto.to, rel: 0 } };
    if (!this.limited) { this.pack = 1; this.hot = false; } else if (this.fly) { this.pack = max(0, this.pack - h / AIR); if (!this.pack) this.hot = true; } else if (this.up && this.up.length || this.on) { this.pack = min(1, this.pack + h * REST / AIR * (this.hot ? 1.5 : 1)); if (this.pack > 0.99) this.hot = false; }
    if (!this.fly) {
      const held = this.on, stood = this.up && this.up.length || this.swims; this.crouch = rise > 0.3 && fit && (held || (stood || this.crouch > 0) && V.m[4] > 0.6) ? this.crouch + h : 0;      // (at a run there are moments with no foot down)
      if (this.crouch > CROUCH) this._off(held, I); else if (fit && !held && !stood && V.v[1] < -5.5 && V.m[4] > 0.55 && !(this.off > 0) && this.clear > 5) this._open();      // (walked off a roof, or thrown high: the wings come out)
      if (this.off > 0) this.off -= h;
    }
    if (this.fly) { if (C) { if (rise > 0.25 || this.reel > 0) C.free = max(C.free, 0.15); if (C.sub(h, I)) { this._ground(); this.two = true; this._beat(h, 0, 0); return; } } return this._fly(h, I, rise, fit); }
    super.sub(h, I); this._beat(h, 0, 0);
  }
  _open() { this.fly = true; this.air = 0; this.yr = this.bank = 0; this.tilt = Math.asin(clamp(-this.veh.m[7], -1, 1)); this.seen = null; this.up = []; this.ref = undefined; }
  // Up off whatever it is on. From a wall it springs away backwards and wheels round.
  _off(wall, I) {
    const V = this.veh, v = V.v; this.crouch = 0; if (wall) { const C = this.climb, n = C.n; C.fall(); C.free = 1.4; v[0] = n[0] * 9; v[2] = n[1] * 9; v[1] = 5; } else v[1] = max(v[1], 0) + SPRING; if (this.climb) this.climb.free = max(this.climb.free, 0.8);
    for (const f of this.feet) this._lift(f, 0.4); this._open(); this.flap.ph = 0.97; this.flap.amp = 1; this.leapt = 1;      // (its first beat comes with the spring)
  }
  // Down on its feet, with the speed it has
  _set(L, hard) {
    const V = this.veh, w = V.world, sp = hypot(V.v[0], V.v[2]); this._ground(); V.world = L; for (const f of this.feet) { this._under(f, 0, 0); this._plant(f, f.tx, f.tz, hard); } V.world = w; this.up = this.feet.slice(); this.ref = undefined; this.want = sp; this.off = 0.35; V.v[1] = 0; V.w[0] = V.w[2] = 0; this.came = hard;
  }
  _fly(h, I, rise, fit) {
    const V = this.veh, p = V.p, v = V.v, w = V.world, L = this._land(), T = V.tool, hd = V.heading(), fx = sin(hd), fz = -cos(hd); this.air += h;
    // ---- a hard blow: it loses its stride, and some height
    if (this.seen) { const d = hypot(v[0] - this.seen[0], v[1] - this.seen[1], v[2] - this.seen[2]); if (d > REEL) { this.reel = min(1.4, d * 0.1); this.spun = (v[0] - this.seen[0]) * -fz + (v[2] - this.seen[2]) * fx > 0 ? 1 : -1; } } this.reel = max(0, this.reel - h);
    // ---- where to
    const S = I.stick, lost = this.reel > 0 || !fit, m = lost ? 0 : S ? S.m : I.go ? min(1, hypot(I.go.x, I.go.z)) : max(0, I.drive || 0) * (I.brake > 0.3 ? 0 : 1), top = this.limited ? PIT : TOP, s = v[0] * fx + v[2] * fz, side = v[0] * -fz + v[2] * fx, q = clamp(s / TOP);
    const sq = T && T.square && m < 0.2 ? T.square() : undefined, to = sq !== undefined ? sq : S ? m > 0.05 ? S.to : undefined : I.go ? m > 0.05 ? I.go.face : undefined : undefined, off = to === undefined ? 0 : wrap(to - hd), most = mix(TURN[0], TURN[1], q); let turn = to === undefined ? (S || I.go ? 0 : clamp(I.steer || 0, -1, 1) * most) : clamp(off * 2.4, -most, most); if (this.reel > 0) turn = this.spun * 2;
    this.yr = near(this.yr, turn, h * 3.4);
    const sole = p[1] - V.cgH, foot = V.rig.wb / 2, here = max(this._floor(L, p[0], p[2]), this._floor(L, p[0] + fx * foot, p[2] + fz * foot), this._floor(L, p[0] - fx * foot, p[2] - fz * foot)), gap = sole - here;
    let down = rise < -0.15 || lost || !rise && m < 0.05 && gap < 1.4 && this.air > 1.4; this.set = near(this.set, down && gap < 9 ? 1 : 0, h * 2.2);      // set: coming in to land
    let ahead = top * m * (1 - 0.45 * clamp(abs(off) / 1.6)) + (m > 0.3 ? max(0, -v[1]) * DIVE / DOWN : 0); if (down && gap < 9) ahead = min(ahead, V.rig.vmax * (0.55 + 0.45 * m) + gap * 1.6);
    const a = ahead - s, push = clamp(a * 1.5, -(6 + 5 * this.set), 8.5), ds = lost ? -s * 0.4 : push, dx = -side * (1.3 + 1.2 * (1 - q)); v[0] += (fx * ds - fz * dx) * h; v[2] += (fz * ds + fx * dx) * h;
    // ---- how high: over whatever is coming up, unless it is told to go down
    let vy = rise > 0 ? rise * UP : rise * DOWN; if (this.limited && vy > 0) vy *= clamp((LOFT - gap) / 4); if (lost) vy = -7; if (down) vy = gap < 9 ? max(vy || -3, -(1.3 + gap * 1.25)) : vy || -3;
    else { let hill = -1e9; for (const t of [0.4, 0.9, 1.5]) hill = max(hill, this._floor(L, p[0] + v[0] * t, p[2] + v[2] * t)); const low = max(hill, here) + min(3.2, 0.9 + s * 0.16); if (sole < low) vy = max(vy, min(UP * 1.3, (low - sole) * 2.2)); }
    v[1] += clamp((vy - v[1]) * 2.6, -13, 15) * h; for (let i = 0; i < 3; i++) p[i] += v[i] * h;
    // ---- the ground
    const floor = max(this._floor(L, p[0], p[2]), here - 0.6), under = p[1] - V.cgH - floor;
    if (under <= (v[1] > 0 ? 0 : 0.04)) {
      const hit = -v[1]; if (L.waterDepth && (L.waters && L.waters.length || L.sea != null) && L.waterDepth(p[0], p[2], floor - 1) > V.clr && down) { this._ground(); v[1] = -1; this.off = 0.5; }      // (into deep water: it swims)
      else if (down || rise <= 0 && hit > 4) { p[1] = max(p[1], floor + V.cgH); if (hit > 9) V._hit((hit - 9) * 2, "belly"); this._set(L, 0.9 + min(0.9, max(0, hit) * 0.16)); } else { p[1] = floor + V.cgH; v[1] = max(0, v[1]); }
    }
    this.seen = [v[0], v[1], v[2]]; if (!this.fly) { this._beat(h, 0, 0); return; }
    // ---- how it holds itself: reared up to hang still or to land, flat out to cruise, and over on its side to turn
    const hang = 1 - ease(clamp(s / 13)), want = clamp(0.5 * hang + clamp(v[1], -13, 9) * (v[1] < 0 ? 0.034 : 0.03) * (1 - 0.6 * hang) - 0.05 + 0.3 * this.set * clamp(s / 8) - clamp(push, -6, 6) * 0.018 + (this.reel > 0 ? 0.25 * sin(this.air * 11) : 0), -0.62, 0.72);
    this.tilt += (want - this.tilt) * min(1, h * 2.6); this.bank += (clamp(atan(this.yr * max(s, 3) / G) * 0.95, -0.95, 0.95) * (1 - 0.7 * this.set) + (this.reel > 0 ? this.spun * 0.5 : 0) - this.bank) * min(1, h * 3.2); this.legs += ((this.set > 0.3 ? 1 : 0) - this.legs) * min(1, h * 3.5);
    this._hold(hd + this.yr * h); v[0] += 0; V.w[0] = V.w[2] = 0; V.w[1] = -this.yr; this._dangle(h);
    const work = clamp(0.24 + max(0, v[1]) * 0.075 + min(0, v[1]) * 0.07 + 0.6 * hang + max(0, push) * 0.05 + abs(this.yr) * 0.08 + 0.3 * this.set); this._beat(h, 1, work, s, this.set);
    this.up = []; this.N = 0; this.ref = undefined; this.hill = 0; this.top = this.down = 0; this.lying = this.swims = false; this.deep = 0; this.yaw = 0; this.block = 0; V.wade = 0; V.drive = 0; V.engF = V.load = 0.2 + 0.6 * work; V.engV = hypot(...v); V.nitro = max(0, (V.nitro || 0) - h); if (V.stalled > 0) V.stalled -= h; for (const o of V.points) o.touching = false; this._read(V.wheels, h);
  }
  // Turned: hd on the map, `tilt` nose up, `bank` over to the right
  _hold(hd) { const V = this.veh, a = -hd / 2, b = this.tilt / 2, c = -this.bank / 2, sy = sin(a), cy = cos(a), sx = sin(b), cx = cos(b), sz = sin(c), cz = cos(c); V.q = [cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz]; V._basis(); }
  // The feet: drawn up and trailing, or out for the ground
  _dangle(h) {
    const V = this.veh, m = V.m, p = V.p, k = min(1, h * 9), e = ease(clamp(this.legs)); for (const f of this.feet) {
      const i = f.s < 2 ? 0 : 1, A = TUCK[i], B = REACH[i], x = f.side * mix(A[0], B[0], e), y = mix(A[1], B[1], e) - V.cgH, z = mix(A[2], B[2], e), X = p[0] + m[0] * x + m[3] * y + m[6] * z, Y = p[1] + m[1] * x + m[4] * y + m[7] * z, Z = p[2] + m[2] * x + m[5] * y + m[8] * z;
      if (f.on || f.rel === undefined || this.air < 0.05) { f.on = false; f.rel = [f.x - p[0], f.y - p[1], f.z - p[2]]; } const r = f.rel; r[0] += (X - p[0] - r[0]) * k; r[1] += (Y - p[1] - r[1]) * k; r[2] += (Z - p[2] - r[2]) * k; f.x = f.fx = f.tx = p[0] + r[0]; f.y = f.fy = f.ty = p[1] + r[1]; f.z = f.fz = f.tz = p[2] + r[2]; f.lift = f.y; f.sw = 0.5; f.T = 0.4; f.slip = 0; f.wet = 0; f.nx = m[3]; f.ny = m[4]; f.nz = m[5]; }
  }
  // The wings. open: 1 in the air · work: how hard they beat, 0 to 1 · s: how fast it goes
  _beat(h, open, work, s = 0, brake = 0) {
    const F = this.flap; F.open = near(F.open, open, h * (open ? 2.8 : 1.5)); F.brake = near(F.brake, open * brake, h * 3); F.steer += ((open ? this.yr || 0 : 0) - F.steer) * min(1, h * 5); if (!open) { F.amp = near(F.amp, 0, h * 2); F.tuck = near(F.tuck, 0, h * 2); return; }
    F.tuck = near(F.tuck, clamp((-this.veh.v[1] - 6) / 7) * clamp((s - 8) / 8) * (1 - brake), h * 1.6);      // (a dive: half shut)
    // a few beats and a glide, for as long as little is asked of them
    F.t += h; if (work > 0.42) F.t = F.glide ? 9 : 0; if (F.glide ? F.t > 2.3 : F.t > 2.6) { F.glide = !F.glide && work < 0.42; F.t = 0; }
    const hard = work < 0.06 || F.glide ? 0.05 : mix(0.42, 1, clamp(work)), was = F.ph; F.amp = near(F.amp, hard, h * 2.2); F.hard = work; F.ph = (F.ph + h * mix(0.55, 1.02, clamp(work)) * (F.amp > 0.1 ? 1 : 0.4)) % 1; if (F.ph < was && F.amp > 0.2) F.n++;      // (n: the beats so far, counted at the top of the stroke)
  }

  // A computer's: up, over to whoever it is after, and down beside them. `v`: that one
  hop(v) { if (this.fly || this.auto || this.hot || this.pack < 0.9 || !this.up || !this.up.length) return false; this.auto = { v, t: 0, m: 0 }; return true; }
  _self(h) {
    const A = this.auto, V = this.veh, o = A.v, dx = o.p[0] + o.v[0] * 0.5 - V.p[0], dz = o.p[2] + o.v[2] * 0.5 - V.p[2], d = hypot(dx, dz); A.t += h; if (A.t > 1 && !this.fly || A.t > 9 || V.tool && V.tool.out) { this.auto = null; return 0; }
    A.to = this.fly ? atan2(dx, -dz) : undefined; A.m = this.fly ? clamp(d / 14, 0.15, 1) : 0; const c = this.clear; return d < 11 || A.t > 6 ? -1 : A.t < 0.9 || c < 3.5 ? 1 : c > 7 ? -0.1 : 0;
  }

  // A friend's dragon: where it is says what it is doing
  follow(W) {
    const V = this.veh, v = V.v, t = V.time, h = this.t === undefined ? 0 : min(0.1, t - this.t), C = this.climb; if (!V.world) return super.follow(W); const fast = hypot(v[0], v[2]) > 6.5, L = this._land(), gap = V.p[1] - V.cgH - this._floor(L, V.p[0], V.p[2]), deep = (V.world.waters.length || V.world.sea != null) && V.world.waterDepth(V.p[0], V.p[2], V.p[1] - V.cgH) > 0.5;
    if (h && C && !fast && gap > 1 && C.follow(h)) { if (this.fly) { this._ground(); } this.t = t; this._beat(h, 0, 0); this._read(W, h); return; }
    if (h && !deep && gap > (this.fly ? 0.5 : 1.8)) {
      if (!this.fly) { this._open(); for (const f of this.feet) this._lift(f, 0.4); } this.t = t; this.air += h; if (C && C.mode) C.reset(); const m = V.m, s = -(v[0] * m[6] + v[2] * m[8]); this.yr = -(V.w[1] || 0); this.set = near(this.set, v[1] < -0.8 && gap < 7 ? 1 : 0, h * 2.2); this.legs += ((this.set > 0.3 ? 1 : 0) - this.legs) * min(1, h * 3.5); this.up = []; this._dangle(h);
      const acc = this.lastS === undefined ? 0 : clamp((s - this.lastS) / h, -6, 8); this.lastS = s; this._beat(h, 1, clamp(0.24 + max(0, v[1]) * 0.075 + min(0, v[1]) * 0.07 + 0.6 * (1 - ease(clamp(s / 13))) + max(0, acc) * 0.04 + 0.3 * this.set), s, this.set); this._read(W, h); return;
    }
    if (this.fly) { this._ground(); this.reset(hypot(v[0], v[2])); } super.follow(W); if (h) this._beat(h, 0, 0);
  }
}
