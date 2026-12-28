// A helicopter (the owner, 2026-12-28: "Yeah, I think I'd like a helicopter"; its controls "may or may not need different controls than our standard rigs.
// The helicopter definitely"). Its row in js/rigs.js has `tracks: { rotor: ... }`: like the tank and the walker it has no wheels that drive, so everything that asks a rig
// about tires and axles leaves it alone, and physics.js hands every small step to this file (`Vehicle._sub`). No other rig comes through here.
//
// How it flies:
//  - One force holds it up and moves it: the rotor's, along its own mast. To go somewhere it has to lean that way first, so it noses down to run and rears back to stop, and
//    nothing here moves it any other way. The tail rotor only turns it.
//  - Its own driver asks for a way and a speed over the ground (`input.fly`, made from the left stick by Game._pilot in js/game.js), up or down, and where to point the nose.
//    Let go of everything and it stops where it is and hovers.
//  - Low down it keeps its height over the ground, looking ahead at what is coming (LOOK), so a trail can be flown without watching the height; high up (HIGH) it keeps its height
//    above the sea, as a real one does. There is no ceiling ("If you want to be able to fly all the way up the trail, I think you should be able to", 2026-12-26), except the one a
//    derby sets (`cap`, js/derby.js).
//  - Held down at the bottom it lands, and the rotor idles. Up, or the stick, lifts it off again.
//  - Computers, friends' reports and Kid controls drive it with pedals and a wheel, like any rig: it then flies FLY_AT over the ground by itself.
//  - With its engines dead the rotor windmills: it comes down turning, not like a stone.
// `veh.wheels` stays four entries long because the marks, the dust, the coach and the gauges read it.
import { DIRT, SURFACES } from "./surfaces.js";
import { lines, carry } from "./tracks.js";

const G = 9.81, one = x => x < 0 ? 0 : x > 1 ? 1 : x, lim = (x, a) => x < -a ? -a : x > a ? a : x;
export const CLIMB = [9, 8];                // up and down with the control held, m/s
const LEAN = 0.62, LIFT = 1.9;               // the furthest it leans, rad; the most its rotor lifts, times its weight
const EAGER = 2, HOVER_AT = 2.6;           // how fast it answers the stick (1/s); how high it lifts off to, m under its wheels
const FLY_AT = 3.2, LOW = 0.9;               // pedal drivers fly at this; the least room it keeps under its wheels in the air
const LOOK = [0, 0.4, 0.8, 1.3, 2];          // how far ahead the ground is looked at, s
const HIGH = [30, 60];                       // from here the ground matters less and less to its height, and from there not at all, m
const TURN = 2.8, TURN_FAST = 1.1;           // how fast the nose comes round: hovering, and flat out, rad/s
const KP = 26, KD = 10.5;                     // how hard the rotor pulls it to the lean it wants
const POINTS_K = 90;

export class Chopper {
  constructor(veh, rubbed) {
    this.veh = veh; this.rubbed = rubbed; this.tq0 = veh.tq; const T = veh.rig.tracks;
    this.thrown = [false, false]; this.run = [0, 0]; this.vb = [0, 0]; this.slide = [0, 0];      // (the names the tank's tracks have, for whoever asks either: `thrown` is the tail rotor here)
    this.up = false;            // off the ground, or on its way
    this.rpm = 1;               // the rotor: 1 flying, IDLE of that on the ground, 0 stopped
    this.lift = 0; this.want = 0; this.gy = undefined; this.clear = 0; this.cap = Infinity; this.t = undefined; this.yaw = 0; this.pull = 0; this.lean = 0;
    const y = h => h - veh.cgH, P = [], pt = (x, h, z, kind, gear) => { if (x) P.push([-x, h, z, kind, gear]); P.push([x, h, z, kind, gear]); };
    pt(1.02, 0, -1.02, "belly", 1); pt(0, 0, 9.25, "belly", 1); pt(0, 0.86, -3.6, "belly"); pt(0, 0.86, 0.4, "belly"); pt(0, 1.4, 4.5, "belly"); pt(0, 1.2, -5.6, "bumper"); pt(2.5, 1.0, -0.5, "body"); pt(0, 2.9, -1.8, "roof"); pt(0, T.mast, 0, "roof"); pt(1.7, 1.7, 9.1, "body"); pt(0, 3.8, 8.95, "roof");
    veh.points = P.map(p => ({ x: p[0], y: y(p[1]), z: p[2], kind: p[3], gear: !!p[4], touching: false })); veh.bumperY = y(1.0);
  }
  reset() { this.up = false; this.rpm = 1; this.want = 0; this.gy = undefined; this.yaw = 0; this.pull = 0; this.clear = 0; this.run[0] = this.run[1] = 0; }
  // Already in the air: a race or a derby that starts, a rival set down on its line.
  hover(at = FLY_AT) { this.up = true; this.want = at; }
  stand() {}
  // What it flies over: the ground, or the water on it.
  _floor(x, z) { const w = this.veh.world, y = w.height(x, z); return w.waters && w.waters.length || w.sea != null ? y + Math.max(0, w.waterDepth(x, z, y)) : y; }

  // The air it pushes down, once a frame: dust off the ground under it, or spray off water, rolling outwards. far: how far from the camera's own rig.
  wash(g, dt, far = 0) {
    const V = this.veh, w = V.world, P = g.parts; if (!P || !w || far > 160 || this.rpm < 0.75 || this.clear > 13) return; const p = V.p, k = (1 - this.clear / 13) * (this.up ? 1 : 0.25), y0 = w.height(p[0], p[2]), wet = w.waterDepth(p[0], p[2], y0) > 0.1, s = SURFACES[w.surface(p[0], p[2])] || {}, much = (wet ? 0.8 : s.dust || 0.15) * k * (g.rain ? 0.2 : 1) * (g.q || 1); this.dust = (this.dust || 0) + dt * 70 * much;
    const [r, q, b] = wet ? [0.86, 0.92, 0.95] : (g.view.pal.cls[w.surface(p[0], p[2])] || [0.4, 0.35, 0.3]).map(c => Math.pow(c, 0.45) * 1.02); for (; this.dust > 1; this.dust--) { const a = Math.random() * 6.283, d = 4 + Math.random() * 4.5, x = p[0] + Math.cos(a) * d, z = p[2] + Math.sin(a) * d, sp = 5 + Math.random() * 5; P.emit(x, w.height(x, z) + 0.15 + (wet ? this._floor(x, z) - w.height(x, z) : 0), z, Math.cos(a) * sp + V.v[0] * 0.2, 0.4 + Math.random() * 1.1, Math.sin(a) * sp + V.v[2] * 0.2, r, q, b, 0.3 * Math.min(1, 0.4 + much), 0.7 + Math.random() * 0.9, 1 + Math.random() * 0.9, -0.1, 1.6); }
  }

  follow(W) {      // a friend's (js/remote.js): the rotor turns, and what it blows up comes from under it
    const V = this.veh; if (!V.world) return; const y = this._floor(V.p[0], V.p[2]); this.clear = V.p[1] - V.cgH - y; this.up = this.clear > 0.25; this.rpm += ((this.up ? 1 : IDLE) - this.rpm) * 0.05; this.pull = this.up ? 1 : 0.2; this._read(W, y);
  }
  _read(W, y) {
    const V = this.veh, m = V.m, l = Math.hypot(m[6], m[8]) || 1, on = this.clear < 0.12, n = V.mass * G / 4, nn = this._n || (this._n = [0, 1, 0]); if (V.world) V.world.normal(V.p[0], V.p[2], nn, 1);
    for (let i = 0; i < 4; i++) {
      const o = W[i], sx = i & 1 ? 1 : -1, e = i > 1 ? -V.b : V.a, x = V.p[0] - m[6] / l * e - m[8] / l * -sx * V.halfTrack, z = V.p[2] - m[8] / l * e + m[6] / l * -sx * V.halfTrack, g = on && V.world ? V.world.height(x, z) : y; o.contact = on; o.N = o.Na = on ? n : 0; o.nStatic = n; o.c = o.cf = o.ce = V.cs; o.surf = V.world ? V.world.surface(x, z) : DIRT;
      o.px = x; o.py = on ? g : V.p[1] - V.cgH; o.pz = z; o.nx = nn[0]; o.ny = nn[1]; o.nz = nn[2]; o.cx = x; o.cy = o.py + V.r; o.cz = z; o.vl = 0; o.vs = 0; o.spin = 0; o.spinDir = 1; o.slip = 0; o.water = 0; o.sink = o.sinkG = 0; o.wl = -1e9; o.subT = 0; o.board = false;
    }
  }

  sub(h, input) {
    const V = this.veh, m = V.m, p = V.p, v = V.v, w = V.w, world = V.world, mass = V.mass, Nn = this._nn || (this._nn = [0, 1, 0]);
    const rx = m[0], ry = m[1], rz = m[2], ux = m[3], uy = m[4], uz = m[5], bx = m[6], by = m[7], bz = m[8], F = [0, -mass * G, 0], T = [0, 0, 0];
    const at = (ox, oy, oz, X, Y, Z) => { F[0] += X; F[1] += Y; F[2] += Z; T[0] += oy * Z - oz * Y; T[1] += oz * X - ox * Z; T[2] += ox * Y - oy * X; };
    let fx = -bx, fz = -bz; { let l = Math.hypot(fx, fz); if (l < 0.2) { fx = ux; fz = uz; l = Math.hypot(fx, fz) || 1; } fx /= l; fz /= l; } const sx = -fz, sz = fx, u = v[0] * fx + v[2] * fz, vs = v[0] * sx + v[2] * sz, sp = Math.hypot(u, vs);

    // ---- 1. what is asked for: a speed over the ground (gx, gz), a climb, a heading
    const power = V.stalled > 0 ? 0 : Math.min(1.2, V.tq / this.tq0), alive = power > 0.02, fly = input.fly, hand = !!input.handbrake, brake = Math.max(0, input.brake || 0), top = (V.topOut || V.rig.vmax) * (0.55 + 0.45 * Math.min(1, power)) * (V.afterburner ? 1.2 : 1);
    let ax = 0, az = 0, climb = 0, turn = 0, busy = 0;
    if (fly) {
      busy = Math.min(1, Math.hypot(fly.x, fly.z)); climb = lim(fly.up || 0, 1); const s = hand ? 0 : top;
      ax = (fly.x * s - v[0]) * EAGER; az = (fly.z * s - v[2]) * EAGER;
      if (fly.face !== undefined) turn = lim(Math.atan2(Math.sin(fly.face - V.heading()), Math.cos(fly.face - V.heading())) * 4.5, TURN + (TURN_FAST - TURN) * one(sp / 45));
    } else {      // pedals and a wheel: the gas pushes, the brake holds back, and it flies where it points
      const d = lim(input.drive || 0, 1), st = lim(input.steer || 0, 1); busy = Math.abs(d); climb = lim(input.climb || 0, 1); let a = d * 6.5 - (busy > 0.02 ? 0 : lim(u * 0.5, 1.5)); if (brake > 0.02 || hand) a = lim(-u * 2.5, 7 * Math.max(brake, hand ? 1 : 0)) + (brake < 0.5 && !hand ? a : 0);
      if (u * Math.sign(d || 1) > top) a = 0; turn = st * 1.5 / (1 + Math.abs(u) * 0.045) * (d < 0 && u < 0.5 ? -1 : 1); const c = lim(-vs * 2 + u * turn, G * 0.8); ax = fx * a + sx * c; az = fz * a + sz * c;
    }
    const tail = (this.thrown[0] ? 1 : 0) + (this.thrown[1] ? 1 : 0); if (tail && this.up) turn = turn * 0.45 + 0.55 * tail * Math.sin(V.time * 0.9 + 1);      // (the tail rotor is hit: the nose wanders)

    // ---- 2. the height: what is under it and what is coming
    const here = this._floor(p[0], p[2]); this.clear = p[1] - V.cgH - here; let ahead = here; if (this.up) for (const t of LOOK) if (t && sp > 1) ahead = Math.max(ahead, this._floor(p[0] + v[0] * t, p[2] + v[2] * t));
    if (this.cap < 99) ahead = Math.min(ahead, here + 2);      // (a derby's stands are not ground to climb over)
    const was = this.gy; this.gy = was === undefined || Math.abs(was - ahead) > 60 ? ahead : was + (ahead - was) * Math.min(1, h * (ahead > was ? 8 : 2)); const rise = was === undefined ? 0 : this.gy - was;
    const cap = this.cap, least = Math.min(cap, LOW); let up = 0;
    if (!this.up) { this.want = 0; if (alive && (climb > 0.05 || (busy > 0.12 && climb >= 0 && !hand && brake < 0.5))) { this.up = true; this.want = fly ? HOVER_AT : FLY_AT; this.y = this.gy + this.want; } }
    else {
      if (this.y === undefined || this.y === null) this.y = this.gy + this.want;
      const base = p[1] - V.cgH; if (climb) { this.y = base + v[1] * 0.3; up = climb > 0 ? CLIMB[0] * climb : CLIMB[1] * climb; }
      else { this.y += rise * (1 - one((base - this.gy - HIGH[0]) / (HIGH[1] - HIGH[0]))); }
      if (this.y > this.gy + cap) this.y = this.gy + cap; { const g = Math.max(this.gy, here); if (climb >= 0 && this.y < g + least) this.y = g + least; }
      const hold = Math.max(-7, lim((this.y - base) * 2.2, 15) + (climb ? 0 : lim(rise / h, 10) * 0.6)); up = climb ? (climb > 0 ? Math.min(up, lim((this.gy + cap - base) * 2.2, 12)) : Math.max(up, -0.7 - Math.max(0, this.clear) * 1.1)) : hold;
      if (climb < 0 && this.clear < 0.14 || !alive && this.clear < 0.2) { this.up = false; this.y = null; }
    }
    this.want = this.up ? this.y - this.gy : 0;

    // ---- 3. the rotor: one pull along the mast, and the hands that lean it
    this.rpm += lim((alive ? this.up ? 1 : IDLE : this.clear > 0.3 ? 0.7 : 0) - this.rpm, h * 0.35); const lifting = this.up && alive, windmill = !alive && this.clear > 0.3;
    const drag = 0.6125 * V.sigma * V.cda * Math.hypot(v[0], v[1], v[2]) / mass; let pull = 0, wantUp = null;
    if (lifting || windmill) {
      let ay = lifting ? lim((up - v[1]) * 3.4, G * 0.85) + G : G * lim(1 + (-7.5 - v[1]) * 0.25, 1.05), X = lifting ? ax + drag * v[0] : -v[0] * 0.3, Z = lifting ? az + drag * v[2] : -v[2] * 0.3; if (ay < G * 0.3) ay = G * 0.3;
      const l = Math.hypot(X, Z), most = Math.min(Math.tan(LEAN) * Math.max(G * 0.8, ay), Math.sqrt(Math.max(4, (LIFT * G) ** 2 - ay * ay))); if (l > most) { X *= most / l; Z *= most / l; }
      const D = Math.hypot(X, ay, Z); wantUp = [X / D, ay / D, Z / D]; pull = Math.max(0, Math.min(LIFT * G * Math.max(0.6, V.altK), X * ux + ay * uy + Z * uz)); if (uy < 0.2) pull *= 0.4;
      F[0] += ux * pull * mass; F[1] += uy * pull * mass; F[2] += uz * pull * mass;
    } else if (this.clear < 0.6) wantUp = null;
    this.pull += (pull / G - this.pull) * Math.min(1, h * 8);
    if (wantUp) {
      let ex = uy * wantUp[2] - uz * wantUp[1], ey = uz * wantUp[0] - ux * wantUp[2], ez = ux * wantUp[1] - uy * wantUp[0]; if (uy < 0 && Math.hypot(ex, ey, ez) < 0.3) { ex = bx * 0.5; ey = by * 0.5; ez = bz * 0.5; }
      const spinning = windmill ? 2.4 : 0, wantW = -(windmill ? spinning : turn), a = [ex * KP - w[0] * KD, ey * KP - (w[1] - wantW) * (tail > 1 ? 2.5 : 6), ez * KP - w[2] * KD];
      // (turned into a torque about each of its own axes: it is far easier to roll than to pitch, and answers the same)
      const A = lim(a[0] * rx + a[1] * ry + a[2] * rz, 14) * V.Ix, B = lim(a[0] * ux + a[1] * uy + a[2] * uz, 14) * V.Iy, C = lim(a[0] * bx + a[1] * by + a[2] * bz, 14) * V.Iz; T[0] += rx * A + ux * B + bx * C; T[1] += ry * A + uy * B + by * C; T[2] += rz * A + uz * B + bz * C;
    }

    // ---- 4. the wheels and the hull against the ground
    const kc = mass * POINTS_K, cc = mass * 5.5, brakes = !busy || !this.up;
    for (const q of V.points) {
      const ox = rx * q.x + ux * q.y + bx * q.z, oy = ry * q.x + uy * q.y + by * q.z, oz = rz * q.x + uz * q.y + bz * q.z, X = p[0] + ox, Z = p[2] + oz, pen = world.height(X, Z) - p[1] - oy; if (pen <= 0) { q.touching = false; continue; }
      world.normal(X, Z, Nn, 0.4); const [a, b, c] = Nn, vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox, vn = vx * a + vy * b + vz * c, soft = q.gear ? 4.5 : 1.6;
      if (!q.touching) { q.touching = true; if (-vn > (q.rubV || 0)) q.rubV = -vn; if (vn < -soft) { V._hit((-vn - soft) * (q.kind === "roof" ? 5 : 2.4), q.gear ? "landing" : q.kind); if (V.harm) V.harm.ground(q.kind, -vn, q.x, q.y, q.z, a, b, c); } }
      const f = Math.max(0, Math.min(kc * Math.min(pen, 0.4) * b - cc * vn * 0.5, mass * G * 4)); if (!f) continue; if (!q.gear) V.bodyAt = V.time;
      const qx = vx - a * vn, qy = vy - b * vn, qz = vz - c * vn, tv = Math.hypot(qx, qy, qz), mu = q.gear ? brakes ? 0.7 : 0.12 : 0.5, g = tv > 1e-4 ? -Math.min(mu * f, tv * mass * 5) / tv : 0; if (!q.gear) this.rubbed(q, f, tv, h, X, Z); at(ox, oy, oz, a * f + qx * g, b * f + qy * g, c * f + qz * g);
    }

    // ---- 5. air, water, lines
    { const k = 0.6125 * V.sigma * V.cda * Math.hypot(v[0], v[1], v[2]); for (let i = 0; i < 3; i++) F[i] -= k * v[i]; }
    const wet = world.waters.length || world.sea != null ? Math.max(0, here - (p[1] - V.cgH + 0.9)) : 0; V.wade = wet; V.current = 0; V.wetVol = 0; V.afloat = 0;
    if (wet > 0 && here > world.height(p[0], p[2]) + 0.05) { const k = mass * 1.4 * Math.min(1.5, wet); for (let i = 0; i < 3; i++) F[i] -= k * v[i]; F[1] += mass * G * Math.min(0.95, wet * 0.6); if (wet > 1.2 && V.stalled <= 0) { V.engineWater += h; if (V.engineWater > 1.2) { V.stalled = 6; V.engineWater = 0; V._hit(18, "water"); V.events.push({ type: "stall" }); } } } else V.engineWater = Math.max(0, V.engineWater - h * 0.5);
    if (V.stalled > 0) V.stalled -= h; if (V.nitro > 0) V.nitro -= h;
    lines(V, F, at, h, busy); carry(V, F, T, h);

    // ---- 6. what the gauges, the sound and everything else read
    const work = lifting ? one(0.35 + 0.45 * (this.pull - 0.9) + 0.25 * busy) : alive ? 0.08 : 0; this.lean = Math.acos(lim(uy, 1)); this.yaw = turn;
    V.drive = 0; V.launch = 0; V.burn = false; V.crawling = false; V.pivoting = false; V.aid = 0; V.absOn = false; V.tcCut = false; V.jetOn = false; V.engF = work; V.engV = sp; V.engLow = 1; V.load = work; V.spinMax = 0; V.box.rev = V.box.backing = false; V.box.lc = false; V.box.plain = false; V.box.road = sp; V.box.loose = true;
    V.box.step(this.rpm * V.rig.vmax, V.rig.vmax * 1.05, work, 0, 0, h, work, false); V.rpm = this.rpm * (0.86 + 0.1 * work); V.gearNo = 1; V.shiftN = 0; V.shiftDir = 0; V.boxKind = V.box.feel; this._read(V.wheels, here);
  }
}
const IDLE = 0.62;
