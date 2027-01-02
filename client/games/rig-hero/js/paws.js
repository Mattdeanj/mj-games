// A vehicle on four legs: the hippo and the crocodile (the owner, 2026-12-31: "I'd like to add a hippo and a crocodile as well"), and the two riders' horses.
// It is js/legs.js with four feet: how it chooses a foothold, pushes the body along, holds it up, falls, gets up and swims is all there.
// What is different is whose turn it is to step, and that the back lies along the ground between the front feet and the hind ones.
//
//  - Feet are in the order of a rig's wheels: front left, front right, hind left, hind right.
//  - A clock runs with the distance covered. At a walk each foot has its own moment (hind left, front left, hind right, front right), and three are
//    down; faster, the two at opposite corners go together, a trot. A hippo never does anything else, and for a moment all four can be off the ground.
//  - A horse (`gait.gallop`: from which speed to which it changes over, m/s) has a third way: a gallop, hind feet first and then the front ones, and a moment with none of them down.
//  - Its row says where the legs are: `tracks.fore` and `tracks.aft`, how far the front and the hind ones stand from the middle of its mass, m.
import { Legs } from "./legs.js";

const WALK = [0.25, 0.75, 0, 0.5], TROT = [0.5, 1, 0, 0.5], HORSE = [[0.75, 0.25, 0, 0.5], [0.5, 0, 0, 0.5], [0.58, 0.45, 0, 0.88]], one = x => x < 0 ? 0 : x > 1 ? 1 : x, mix = (a, b, t) => a + (b - a) * t;

export class Paws extends Legs {
  constructor(veh, rubbed) {
    super(veh, rubbed); const T = veh.rig.tracks; this.fore = T.fore; this.aft = T.aft; this.ph = this.gal = 0; this.thrown = [false, false, false, false]; this._s = [0, 1, 0]; this.nose = veh.rig.wb / 2 + veh.rig.fo;
    this.feet = [0, 1, 2, 3].map(s => ({ ...this.feet[s & 1], s, side: s & 1 ? 1 : -1, fore: s < 2 ? T.fore : -T.aft }));
  }
  reset(sp) { this.ph = 0; super.reset(sp); }
  // The ground under it as its four feet feel it: which way is up, seen from there. (And the head is lifted over what comes up in front of it.)
  _slope() {
    const V = this.veh, A = this.feet, m = V.m, l = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / l, fz = -m[8] / l, y = f => f.on ? f.y : f.fy + (f.ty - f.fy) * f.sw, ramp = ((y(A[0]) + y(A[1])) - (y(A[2]) + y(A[3]))) / 2 / (this.fore + this.aft), mid = (y(A[0]) + y(A[1]) + y(A[2]) + y(A[3])) / 4, rise = (V.world.height(V.p[0] + fx * this.nose, V.p[2] + fz * this.nose) - mid - V.clr * 0.4) / this.nose, up = Math.max(ramp, Math.min(ramp + 0.5, rise)), side = ((y(A[1]) + y(A[3])) - (y(A[0]) + y(A[2]))) / 2 / (2 * this.veh.halfTrack) * 0.8, x = -fx * up + fz * side, z = -fz * up - fx * side, L = Math.hypot(x, 1, z); this._s[0] = x / L; this._s[1] = 1 / L; this._s[2] = z / L; return this._s;
  }
  _step(h, u, side, yaw) {
    const V = this.veh, m = V.m, p = V.p, w = V.world, A = this.feet, g = this.g, au = Math.hypot(u, side), turn = Math.abs(yaw), eff = au + turn * (this.fore + this.aft) * 0.45, run = one((au - g.trot[0]) / (g.trot[1] - g.trot[0])), S = Math.min(g.stride[2], g.stride[0] + g.stride[1] * eff), rate = eff / S, gal = this.gal = g.gallop ? one((au - g.gallop[0]) / (g.gallop[1] - g.gallop[0])) : 0, duty = mix(mix(g.duty[0], g.duty[1], run), g.duty[2] || 0, gal), two = this.two, turnOf = g.gallop ? s => mix(mix(HORSE[0][s], HORSE[1][s], run), HORSE[2][s], gal) : s => mix(WALK[s], TROT[s], run), going = eff > 0.14, spring = g.gallop ? 0.15 * run + 0.15 * gal : 0;      // (at a gallop the shoulder and the back give as well)
    if (going) this.ph = (this.ph + rate * h) % 1; const stance = going ? duty / rate : 0, base = A.reduce((s, f) => s + (f.on ? f.y : f.fy), 0) / 4, stood = two ? 2 : 4, paddling = !A.some(f => f.on);
    const hip = f => { const x = f.side * this.hipX, y = this.hipY, z = -f.fore; return [p[0] + m[0] * x + m[3] * y + m[6] * z, p[1] + m[1] * x + m[4] * y + m[7] * z, p[2] + m[2] * x + m[5] * y + m[8] * z]; };
    for (const f of A) {
      if (two && f.s < 2) { this._held(f); continue; }      // (upright: a hand, js/ape.js)
      const limp = this.thrown[f.s], H = hip(f); this._under(f, 0, 0); const hx = f.tx, hz = f.tz;
      if (f.on) {
        const far = Math.hypot(f.x - H[0], f.y - H[1], f.z - H[2]); if (far > this.most + 0.1 + spring) { this._lift(f, g.swing[1]); continue; }
        const c = (this.ph + turnOf(f.s)) % 1, due = going && c < (1 - duty) * 0.6, stray = Math.hypot(f.x - hx, f.z - hz), others = A.filter(q => q.on).length;
        if (due && !f.went || !going && stray > g.stray && others === stood) { this._lift(f, going ? Math.max(g.swing[1], Math.min(g.swing[0], (1 - duty) / rate)) : g.swing[0] * 0.8); f.went = true; } else if (c > 0.5) f.went = false;
        continue;
      }
      // in the air: on its way to a foothold, which it goes on choosing until it is half way there
      const was = f.sw; f.sw = Math.min(1, f.sw + h / (f.T * (limp ? 1.5 : 1))); if (f.sw > 0.999) f.sw = 1; const left = f.T * (1 - f.sw);
      if (was < 0.6 || paddling) {
        const t = left + stance / 2, rx = hx - p[0], rz = hz - p[2], wy = -yaw; let dx = (V.v[0] + wy * rz) * t, dz = (V.v[2] - wy * rx) * t; const L = Math.hypot(dx, dz), most = Math.min(S * 0.6, this.most * 0.75) + au * left; if (L > most) { dx *= most / L; dz *= most / L; }
        let ok = false; for (let k = 1; !ok && k >= 0; k -= 0.5) { f.tx = hx + dx * k; f.tz = hz + dz * k; ok = this._seek(f, f.fy); if (!ok) this.block = Math.max(this.block, 0.25); } if (!ok) { f.tx = f.fx; f.tz = f.fz; f.ty = w.height(f.tx, f.tz); }
        let top = Math.max(f.fy, f.ty); for (const k of [0.33, 0.67]) top = Math.max(top, w.height(f.fx + (f.tx - f.fx) * k, f.fz + (f.tz - f.fz) * k)); f.lift = Math.max(f.lift, top + (limp ? 0.03 : g.high + Math.min(g.high, au * 0.02)));
      }
      const k = f.sw, e = k * k * (3 - 2 * k); f.x = f.fx + (f.tx - f.fx) * e; f.z = f.fz + (f.tz - f.fz) * e; const flat = f.fy + (f.ty - f.fy) * e; f.y = Math.max(w.height(f.x, f.z) + 0.01, flat + (f.lift - Math.max(f.fy, f.ty) + Math.abs(f.ty - f.fy) * 0.5) * Math.pow(4 * k * (1 - k), 0.75));
      if (k >= 1) {
        if (Math.hypot(f.tx - H[0], f.ty - H[1], f.tz - H[2]) < this.most + 0.06 + spring) { this._plant(f, f.tx, f.tz, g.tread + Math.min(g.gallop ? 0.4 : 0.9, au * (g.gallop ? 0.025 : 0.08) + Math.max(0, -V.v[1]) * 0.2)); this.last = f.s; }
        else { f.fx = f.x = f.tx = hx; f.fz = f.z = f.tz = hz; f.sw = 0.5; f.y = f.fy = H[1] - this.most + 0.12; f.ty = w.height(hx, hz); f.lift = f.y + 0.03; }      // nothing under it: it hangs, and feels for the ground
      }
    }
    if (base > 1e8) this.block = 0;
  }
  stamp() { return false; }
  follow(W) {
    const V = this.veh, t = V.time, h = this.t === undefined ? 0 : Math.min(0.1, t - this.t); this.t = t; if (!V.world) return; if (!h || Math.hypot(this.feet[0].x - V.p[0], this.feet[0].z - V.p[2]) > Math.max(7, this.fore + this.most * 1.5)) this.reset();
    const m = V.m, u = V.fwdSpeed, s = V.v[0] * m[0] + V.v[1] * m[1] + V.v[2] * m[2], wet = V.world.waters.length || V.world.sea != null; for (const f of this.feet) f.wet = wet ? Math.max(0, V.world.waterDepth(f.x, f.z, f.y)) : 0; for (let i = 0; i < 3; i++) this._step(h / 3, u, s, -(V.w[1] || 0)); this.run[0] += u * h; this.run[1] += u * h; if (this.g.swim) { const deep = this.deep = wet ? V.world.waterDepth(V.p[0], V.p[2], V.p[1] - V.cgH) : 0; this.swims = this.g.swim.lift > 1 && deep > this.g.swim.draft * 0.5 && V.world.height(V.p[0], V.p[2]) < V.p[1] - V.cgH - 0.15; } this._read(W, h);
  }
  _read(W) {
    const V = this.veh, n = this.feet.filter(f => f.on).length || 1, each = (this.N || V.mass * 9.81) / n;
    for (let i = 0; i < 4; i++) {
      const f = this.feet[i], o = W[i], on = f.on; o.contact = on; o.N = o.Na = on ? each : 0; o.nStatic = V.mass * 9.81 / 4; o.c = o.cf = o.ce = V.cs; o.surf = f.surf; o.mu = o.muNow = f.mu; o.px = f.x; o.py = f.y; o.pz = f.z; o.nx = f.nx; o.ny = f.ny; o.nz = f.nz; o.cx = f.x; o.cy = f.y + V.r; o.cz = f.z; o.vl = on ? 0 : V.fwdSpeed; o.vs = 0; o.spin = on && f.slip > 0.4 ? f.slip : 0; o.spinDir = 1; o.slip = Math.min(1, f.slip); o.roll = this.run[i & 1] / V.r; o.w = 0; o.steer = 0;
      o.water = f.wet; o.sink = o.sinkG = 0; o.wl = f.wet > 0 ? f.y + f.wet : -1e9; o.subT = f.wet; o.board = false;
    }
  }
}
