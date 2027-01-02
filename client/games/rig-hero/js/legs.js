// A vehicle on two legs (the owner, 2026-12-28: "let's build a walker that will crush crawling ... it will be able to walk up steep
// inclines and have good traction and slippery surfaces and all that stuff").
// Its row in js/rigs.js has `tracks: { legs: true, ... }`: like the tank it has no wheels, so everything that asks a rig about wheels, tires and
// axles leaves both alone, and physics.js hands every small step to this file (`Vehicle._sub`). No other rig comes through here.
//
// How it walks:
//  - A hoof that is down stays where it was put. The hull moves over it, and when it has fallen half a stride behind, the leg swings
//    forward to a new foothold. Faster is longer steps, not a different machine: it hardly ever has both hooves off the ground, even flat out.
//  - It chooses its footholds. Round the spot where the next step would land it looks for the flattest, and lifts the hoof over whatever
//    is in between, so a ledge as high as its knee is a step and not a wall.
//  - The legs push up to hold the hull at its height over the hooves, and along the ground to go where it is steered. All of that has to come
//    out of the hooves' grip: more than the ground gives and they slide.
//  - Its own driver steers it with one stick ("We'll just have his steering controls go in all directions ... forwards and backwards and left and
//    right or diagonal, and that's the way he goes", 2026-12-28): `input.go`, the way and how fast on the map, and the way to face (Input.walk in
//    js/input.js, `_walk` in js/game.js). Computers, friends and Kid controls drive it with pedals and a wheel, like any rig.
//  - Gyros hold the hull level. A hard enough hit beats them and it goes over; then it gathers its legs under it and gets up again.
// `veh.wheels` stays four entries long, front and back of each hoof, because the marks, the dust, the coach and the gauges read it.
import { SURFACES, DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT, ICE, PACKED } from "./surfaces.js";
import { lines, carry } from "./tracks.js";

const G = 9.81, one = x => x < 0 ? 0 : x > 1 ? 1 : x, lim = (x, a) => x < -a ? -a : x > a ? a : x;
// Grip of a split hoof with a steel claw at each toe: it bites where a tire smears, and stands on points on ice.
const GRIP = []; GRIP[DIRT] = 1.25; GRIP[ROCK] = 1.4; GRIP[SAND] = 0.98; GRIP[MUD] = 0.92; GRIP[SNOW] = 0.88; GRIP[GRASS] = 1.15; GRIP[GRAVEL] = 1.02; GRIP[BED] = 1.08; GRIP[ASPHALT] = 1.1; GRIP[ICE] = 0.74; GRIP[PACKED] = 0.92;
const GRIP_MOST = 1.6;      // (an animal's own: `gait.holds`)
// How one of them walks, if its row does not say otherwise (`tracks.gait` in js/rigs.js: the animals' rows do):
const GAIT = {
  grip: 1,                                // its feet against the walker's claws
  up: 1.5, down: 2.2,                     // the highest ledge it puts a hoof on, and the deepest hole it reaches down into, m
  stride: [0.6, 0.38, 3.1],               // how long a step is: standing start, and more for each m/s, up to
  swing: [0.5, 0.17],                     // how long a hoof is in the air: at a walk, and at the least, s
  behind: 0.42, apart: 0.3,               // a hoof is picked up this share of a step behind its hip; two that stand closer than this share of one along the way are a hop in the making
  foot: [[-0.36, 0], [0, -0.27], [0, 0.27], [0.36, 0], [0.62, -0.18], [0.62, 0.18]],      // heel, sides, ball and toes of a hoof, ahead of its ankle and to the right, m
  pace: 1.4,                              // the pedal's first touch, m/s (3 mph)
  push: 0.62, hold: 1.0,                  // how hard it can speed up and slow down, in g, if the hooves hold
  pivot: 1.5, side: 0.55,                 // turning where it stands, rad/s; the sideways pull a turn at speed may ask for (share of the grip)
  bob: [0.025, 0.011, 0.11], sway: 0.045, // the weight in its walk: the hull rises over the leg that stands and sinks between steps (m: at a walk, more for each m/s, at most), and leans over that leg (rad)
  lie: 0.22,                              // how much of a hill's own slope its back takes on
  right: 1.0, rise: 1.1,                  // how hard the gyros (or its own balance) hold it up (m of lever on its weight); seconds lying before it gets up
  astern: 0.45, abeam: 0.42, face: 2.1,   // walking backwards and sideways, as shares of flat out; how fast it turns to face the way it is told, rad/s
  turn: 0, ease: 0, wheel: 3,             // nose first, as its own driver has an animal go (js/nose.js): how fast it comes round (0: as `face`), how quickly the turn builds up (rad/s a second; 0: at once), and how much it slows for one
  ford: 2.6                               // how deep it wades, m
};
const FALLEN = 0.35;                       // the lean it cannot come back from (cosine)
const AIR_SPIN = [4, 8];                   // in the air its balance holds it in full up to this much pitch and roll (rad/s) and not at all past this much
const LOOK = [-0.4, 0, 0.4], WIDE = [-0.22, 0, 0.22];      // where round the next spot a better foothold is looked for, m: along, across
const CLEAR = [-0.4, 0.4, 0.75, 1.1];      // where the ground is looked at to keep a swinging hoof over it: heel, ball, toes and what comes next
const HULL_K = 170;

export class Legs {
  constructor(veh, rubbed) {
    this.veh = veh; this.rubbed = rubbed; const T = veh.rig.tracks; this.g = { ...GAIT, ...T.gait };
    this.hipY = T.hip - veh.cgH; this.hipX = T.hipX; this.most = T.thigh + T.shin + T.ankle - 0.06;      // the hip below the middle of the hull; how far a hoof reaches from it
    this.thrown = [false, false]; this.run = [0, 0]; this.vb = [0, 0]; this.slide = [0, 0];      // (the names the tank's tracks have, for whoever asks either)
    this.tq0 = veh.tq; this.falls = [];      // every hoof set down since the game last looked: { x, y, z, s, surf, hard } (js/walker.js: the thud and the dust)
    this.want = 0; this.yaw = 0; this.down = 0; this.top = 0; this.last = 1; this.block = 0; this.t = undefined; this.N = 0;
    this.feet = [0, 1].map(s => ({ s, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, on: false, sw: 0, T: 0.4, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, lift: 0.3, surf: 0, mu: 1, slip: 0, side: s ? 1 : -1, off: 0, wet: 0 }));
    // the hull where it can touch: the belly, and the cab above it
    const y = h => h - veh.cgH, F = -(veh.a + veh.rig.fo), Z = veh.b + veh.rig.ro, w = veh.rig.w / 2 - 0.06, P = [], pt = (x, h, z, kind) => { if (x) P.push([-x, h, z, kind]); P.push([x, h, z, kind]); };
    pt(0, veh.clr, 0, "belly"); pt(0.5, veh.clr, -0.5, "belly"); pt(0.5, veh.clr, 0.5, "belly"); for (const h of [veh.clr + 0.45, (veh.clr + veh.rig.roof) / 2]) { pt(w, h, F + 0.15, "body"); pt(w, h, Z - 0.1, "body"); }
    pt(w * 0.85, veh.rig.roof - 0.1, F + 0.7, "roof"); pt(w * 0.85, veh.rig.roof - 0.1, Z - 0.4, "roof"); pt(0, veh.clr + 0.5, F, "bumper"); pt(0, veh.clr + 0.5, Z, "bumper");
    veh.points = P.map(p => ({ x: p[0], y: y(p[1]), z: p[2], kind: p[3], touching: false })); veh.bumperY = y(veh.clr + 0.35);
  }
  // Set down somewhere: both hooves under it.
  reset(sp = 0) { const V = this.veh; this.want = sp; this.yaw = 0; this.down = 0; this.top = 0; this.block = 0; this.falls.length = 0; if (!V.world) return this.stand(); for (const f of this.feet) { this._under(f, 0, 0); this._plant(f, f.tx, f.tz, 0); } }
  // On a flat floor with no ground to ask, the garage's: a hoof under each hip.
  stand() { const p = this.veh.p; for (const f of this.feet) { this._under(f, 0, 0); f.x = f.tx; f.z = f.tz; f.y = p[1] - this.veh.cgH; f.nx = f.nz = 0; f.ny = 1; f.on = true; f.sw = 0; } }
  // The spot under a hip, moved (ahead, right) metres in the hull's own directions on the map. In f.tx, f.tz.
  _under(f, ahead, right) {
    ahead += f.fore || 0;     const m = this.veh.m, p = this.veh.p; let fx = -m[6], fz = -m[8], l = Math.hypot(fx, fz); if (l < 0.2) { fx = m[3]; fz = m[5]; l = Math.hypot(fx, fz) || 1; } fx /= l; fz /= l;
    const x = f.side * this.veh.halfTrack + right; f.tx = p[0] + fx * ahead - fz * x; f.tz = p[2] + fz * ahead + fx * x; return f;
  }
  // How far a ledge would stand into a hoof set down here, toes or heel, m.
  _toe(w, x, y, z, ax, az, n) { const g = -(ax * n[0] + az * n[2]) / n[1], c = -(ax * n[2] - az * n[0]) / n[1]; let deep = 0; for (const [d, e] of this.g.foot) deep = Math.max(deep, w.height(x + ax * d - az * e, z + az * d + ax * e) - y - g * d - c * e); return Math.min(1, deep); }
  // Settle a hoof on the ground where it is: as flat on it as it goes, and up on whatever stands under its toes or heel.
  _rest(f) { const w = this.veh.world, m = this.veh.m, l = Math.hypot(m[6], m[8]) || 1, n = this._n || (this._n = [0, 1, 0]), y = w.height(f.x, f.z); w.normal(f.x, f.z, n, 0.45); f.nx = n[0]; f.ny = n[1]; f.nz = n[2]; f.y = y + Math.min(0.35, Math.max(0, this._toe(w, f.x, y, f.z, -m[6] / l, -m[8] / l, n) - 0.03)); }
  // The best foothold near f.tx, f.tz: near where it was wanted, flat, and no higher than it can step. False when all of it is a wall or a drop.
  _seek(f, base) {
    const w = this.veh.world, m = this.veh.m, l = Math.hypot(m[6], m[8]) || 1, ax = -m[6] / l, az = -m[8] / l, n = this._n || (this._n = [0, 1, 0]); let best = 1e9, bx = f.tx, bz = f.tz, by = 0;
    for (const a of LOOK) for (const b of WIDE) {
      const x = f.tx + ax * a - az * b, z = f.tz + az * a + ax * b, y = w.height(x, z), up = y - base; if (up > this.g.up || up < -this.g.down) continue;
      w.normal(x, z, n, 0.22); const cost = Math.hypot(a, b) * 0.55 + (1 - n[1]) * 2.4 + Math.max(0, -up - 0.8) * 0.5 + this._toe(w, x, y, z, ax, az, n) * 1.6; if (cost < best) { best = cost; bx = x; bz = z; by = y; }
    }
    if (best > 1e8) return false; f.tx = bx; f.tz = bz; f.ty = by; return true;
  }
  _plant(f, x, z, hard) {
    const w = this.veh.world; f.x = x; f.z = z; this._rest(f);
    f.on = true; f.sw = 0; if (f.high) { f.high = 0; hard = 1.8; this.stomped = f; } f.surf = w.surface(x, z); const sd = SURFACES[f.surf] || {}; f.off = 0;
    f.mu = Math.min(this.g.holds || GRIP_MOST, this.g.grip * GRIP[f.surf] * (this.veh.rain ? 0.92 : 1) * (f.surf === ROCK ? this.veh.rockMu : 1));
    if (hard && this.falls.length < 8) this.falls.push({ x, y: f.y, z, s: f.s, surf: f.surf, hard });
    if (hard && sd.soft > 0.4 && w.press) { w.press(x, z, 0.07 * sd.soft, 0.34); this._rest(f); }
  }
  // Pick a hoof up. ahead: how far beyond its hip it is to come down, m; T: in how long, s
  _lift(f, T) { f.on = false; f.sw = 1e-6; f.T = T; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.lift = 0; }

  // Stamp: a foot is raised high, and comes down hard t seconds from now (js/beasts.js). False if it has none to spare.
  stamp(t) { const V = this.veh, A = this.feet; if (!A.every(f => f.on) && !(Math.hypot(V.v[0], V.v[2]) > 1 && this.up && this.up.length)) return false; this.stomped = null; const f = A.find(f => !f.on) || A[1 - this.last]; if (f.on) this._lift(f, t); else f.T = Math.max(f.T, t); f.high = 0.85; return true; }
  // The hooves, h seconds on. u: speed ahead, side: to the right, yaw: turning, rad/s. Used by the driver's own and by a friend's.
  _step(h, u, side, yaw) {
    const V = this.veh, m = V.m, p = V.p, w = V.world, A = this.feet, au = Math.hypot(u, side), turn = Math.abs(yaw), cu = au > 0.05 ? u / au : 1, cs = au > 0.05 ? side / au : 0, S = Math.min(this.g.stride[2], this.g.stride[0] + this.g.stride[1] * au) * (1 - 0.4 * Math.abs(cs)), hx = p[0] + m[3] * this.hipY, hy = p[1] + m[4] * this.hipY, hz = p[2] + m[5] * this.hipY;
    const T = Math.max(this.g.swing[1], Math.min(this.g.swing[0], S / Math.max(0.1, au) * (0.92 - 0.12 * Math.min(1, au / 3)), turn > 0.3 ? 0.36 : 1)), held = A[0].on || A[1].on, base = A[0].on && A[1].on ? Math.min(A[0].y, A[1].y) : A[0].on ? A[0].y : A[1].on ? A[1].y : hy - this.most + 0.4;
    for (const f of A) {
      const limp = this.thrown[f.s];
      if (f.on) {      // still in reach? (thrown into the air, or slid away from it)
        const d = Math.hypot(f.x - hx - m[0] * f.side * this.hipX, f.y - hy - m[1] * f.side * this.hipX, f.z - hz - m[2] * f.side * this.hipX); if (d > this.most + 0.12) this._lift(f, this.g.swing[1]); continue;
      }
      // in the air: on its way to a foothold, which it goes on choosing until it is half way there
      // (and down in time to take over: before the one that stands is out of reach behind)
      const o = A[1 - f.s]; let left = f.T * (1 - f.sw) * (limp ? 1.7 : 1); if (o.on && au > 1 && !limp) { this._under(o, 0, 0); const room = S * 0.5 + (o.x - o.tx) * V.v[0] / au + (o.z - o.tz) * V.v[2] / au; left = Math.max(h, Math.min(left, Math.max(this.g.swing[1] * 0.5 * (1 - f.sw), room / au))); }
      const was = f.sw; f.sw = Math.min(1, f.sw + h * (1 - f.sw) / left); if (f.sw > 0.999) f.sw = 1;
      if (was < 0.55 || !held) {
        const lead = au > 0.15 ? S / 2 * Math.min(1, au / 0.5) + au * left : 0; this._under(f, cu * lead, cs * lead); const wx = f.tx, wz = f.tz; let ok = this._seek(f, base);
        for (let k = 0.7; !ok && k >= 0; k -= 0.35) { f.tx = p[0] + (wx - p[0]) * k - m[8] * -f.side * V.halfTrack * (1 - k); f.tz = p[2] + (wz - p[2]) * k + m[6] * -f.side * V.halfTrack * (1 - k); ok = this._seek(f, base); this.block = Math.max(this.block, 0.35); }
        if (!ok) { f.ty = w.height(f.tx, f.tz); if (f.ty > base + this.g.up) { f.tx = f.fx; f.tz = f.fz; f.ty = w.height(f.tx, f.tz); } }
        // over whatever is between here and there
        let top = Math.max(f.fy, f.ty); for (const k of [0.25, 0.5, 0.75]) top = Math.max(top, w.height(f.fx + (f.tx - f.fx) * k, f.fz + (f.tz - f.fz) * k)); f.lift = Math.max(f.lift, top + (limp ? 0.08 : (this.g.high || 0.24) + Math.min(0.3, au * 0.05)) + (f.high || 0));      // (high: a foot raised to be brought down hard)
      }
      const k = f.sw, e = k * k * (3 - 2 * k); f.x = f.fx + (f.tx - f.fx) * e; f.z = f.fz + (f.tz - f.fz) * e;
      const arc = 4 * k * (1 - k), flat = f.fy + (f.ty - f.fy) * e; f.y = Math.max(w.height(f.x, f.z) + 0.02, flat + (f.lift - Math.max(f.fy, f.ty) + Math.abs(f.ty - f.fy) * 0.5) * Math.pow(arc, 0.75));
      { const l = Math.hypot(m[6], m[8]) || 1, ax = -m[6] / l, az = -m[8] / l, way = u < -0.1 ? -1 : 1, near = Math.min(1, (1 - k) * 5, k * 5); let y = f.y; for (const d of CLEAR) y = Math.max(y, w.height(f.x + ax * d * way, f.z + az * d * way) + 0.05 - Math.max(0, d - 0.75) * 2.5); f.y += (y - f.y) * near; }
      if (k >= 1) {
        const reach = Math.hypot(f.tx - hx - m[0] * f.side * this.hipX, f.ty - hy, f.tz - hz - m[2] * f.side * this.hipX);
        if (reach < this.most + 0.05) { this._plant(f, f.tx, f.tz, 0.4 + Math.min(1.4, au * 0.09 + Math.max(0, -V.v[1]) * 0.25)); this.last = f.s; }
        else { this._under(f, u * 0.1, 0); f.fx = f.x = f.tx; f.fz = f.z = f.tz; f.sw = 0.6; f.y = f.fy = hy - this.most + 0.25; f.ty = w.height(f.tx, f.tz); f.lift = f.y + 0.05; }      // nothing under it: it hangs, and feels for the ground
      }
    }
    // whose turn it is: the one that has fallen further behind, and only with the other one down
    if (A[0].on && A[1].on) {
      let worst = 0, pick = null;
      for (const f of A) { this._under(f, 0, 0); const dx = f.x - f.tx, dz = f.z - f.tz, vx = V.v[0], vz = V.v[2], v = Math.hypot(vx, vz), back = -(dx * vx + dz * vz) / (v || 1) / S, far = au > 0.25 ? back / this.g.behind + (f.s === this.last ? -0.15 : 0) : 0, stray = Math.hypot(dx, dz) / (au > 0.25 ? S * 0.75 + 0.2 : this.g.stray || (turn > 0.15 ? 0.3 : 0.26)), n = Math.max(far, stray); if (n > worst) { worst = n; pick = f; } }
      // moving, and both hooves side by side: they would run out of reach together, and it would hop. The one that has stood longer goes now, and one stride later they take turns again
      const v = Math.hypot(V.v[0], V.v[2]), apart = v > 1 ? Math.abs((A[0].x - A[1].x) * V.v[0] + (A[0].z - A[1].z) * V.v[2]) / v / S : 1;
      if (apart < this.g.apart && au > 1) this._lift(A[1 - this.last], T * 0.6);
      else if (pick && worst > 0.95) this._lift(pick, T);
    }
  }

  _slope() { return [0, 1, 0]; }

  // A friend's walker, which nothing here drives (js/remote.js): it walks under the hull its driver reports, on this game's own ground.
  follow(W) {
    const V = this.veh, m = V.m, t = V.time, h = this.t === undefined ? 0 : Math.min(0.1, t - this.t); this.t = t; if (!V.world) return;
    if (!h || Math.hypot(this.feet[0].x - V.p[0], this.feet[0].z - V.p[2]) > 6) { if (this.t0 === undefined || h) { this.t0 = 1; this.reset(); } }
    const u = V.fwdSpeed, s = V.v[0] * m[0] + V.v[1] * m[1] + V.v[2] * m[2]; if (this.g.swim) { const deep = this.deep = V.world.waters.length || V.world.sea != null ? V.world.waterDepth(V.p[0], V.p[2], V.p[1] - V.cgH) : 0; this.swims = this.g.swim.lift > 1 && deep > this.g.swim.draft * 0.5 && V.world.height(V.p[0], V.p[2]) < V.p[1] - V.cgH - 0.15; }
    for (let i = 0; i < 3; i++) this._step(h / 3, u, s, V.w[1] || 0); this.run[0] += u * h; this.run[1] += u * h; this._read(W, h);
  }
  // The four readings everything else looks at.
  _read(W, h) {
    const V = this.veh, m = V.m, l = Math.hypot(m[6], m[8]) || 1, half = this.N / 4 || V.mass * G / 4;
    for (let i = 0; i < 4; i++) {
      const f = this.feet[i & 1], o = W[i], e = i > 1 ? -0.3 : 0.3, x = f.x - m[6] / l * e, z = f.z - m[8] / l * e, on = f.on; o.contact = on; o.N = o.Na = on ? half * (this.feet[1 - f.s].on ? 1 : 2) : 0; o.nStatic = V.mass * G / 4; o.c = o.cf = o.ce = V.cs; o.surf = f.surf; o.mu = o.muNow = f.mu;
      o.px = x; o.py = f.y; o.pz = z; o.nx = f.nx; o.ny = f.ny; o.nz = f.nz; o.cx = x; o.cy = f.y + V.r; o.cz = z; o.vl = on ? 0 : V.fwdSpeed; o.vs = 0; o.spin = on && f.slip > 0.4 ? f.slip : 0; o.spinDir = 1; o.slip = Math.min(1, f.slip); o.roll = this.run[f.s] / V.r; o.w = 0; o.steer = 0;
      o.water = f.wet; o.sink = o.sinkG = 0; o.wl = f.wet > 0 ? f.y + f.wet : -1e9; o.subT = f.wet; o.board = false;
    }
  }

  sub(h, input) {
    const V = this.veh, m = V.m, p = V.p, v = V.v, w = V.w, world = V.world, mass = V.mass, A = this.feet, Nn = this._nn || (this._nn = [0, 1, 0]);
    const rx = m[0], ry = m[1], rz = m[2], ux = m[3], uy = m[4], uz = m[5], bx = m[6], by = m[7], bz = m[8], F = [0, -mass * G, 0], T = [0, 0, 0];
    const at = (ox, oy, oz, X, Y, Z) => { F[0] += X; F[1] += Y; F[2] += Z; T[0] += oy * Z - oz * Y; T[1] += oz * X - ox * Z; T[2] += ox * Y - oy * X; };
    // the way it faces, on the map
    let fx = -bx, fz = -bz; { let l = Math.hypot(fx, fz); if (l < 0.2) { fx = ux; fz = uz; l = Math.hypot(fx, fz) || 1; } fx /= l; fz /= l; } const sx = -fz, sz = fx;
    const u = v[0] * fx + v[2] * fz, vs = v[0] * sx + v[2] * sz, au = Math.abs(u), four = A.length > 2, out = this.thrown.reduce((n, t) => n + (t ? 1 : 0), 0), lame = four ? [1, 0.62, 0.4, 0.3, 0.3][out] : out ? 0.3 : 1, yawNow = -w[1];
    this.block = Math.max(0, this.block - h);
    if (V.bolts && V.rush > 1 && !(input.brake > 0.3)) input = { ...input, drive: 1, go: input.go ? Math.hypot(input.go.x, input.go.z) > 0.3 ? input.go : { ...input.go, x: fx, z: fz } : undefined };      // a charge: it runs by itself, and is only steered

    // ---- 1. what the pedals and the wheel ask for
    const drive = V.stalled > 0 ? 0 : input.drive, brake = Math.max(0, input.brake || 0), dAbs = input.go ? Math.min(1, Math.hypot(input.go.x, input.go.z)) * (V.stalled > 0 || brake >= 0.5 || input.handbrake ? 0 : 1) : Math.abs(drive), hand = !!input.handbrake, go = input.go && !hand && brake < 0.5 && !(V.stalled > 0) ? input.go : null, gm = go ? Math.min(1, Math.hypot(go.x, go.z)) : 0, gc = gm > 0.02 ? (go.x * fx + go.z * fz) / Math.hypot(go.x, go.z) : 1, gs = gm > 0.02 ? (go.x * sx + go.z * sz) / Math.hypot(go.x, go.z) : 0, dir = (go ? gc : drive) < 0 ? -1 : 1, over = Math.max(0, (dAbs - 0.18) / 0.82);
    const on = A.filter(f => f.on), sd = SURFACES[on.length ? on[0].surf : 0] || {}, heavy = Math.min(0.35, (sd.rr || 0) * 0.9), top = V.rig.vmax * (go ? 1 / Math.hypot(gc / (gc < 0 ? this.g.astern : 1), gs / this.g.abeam) : dir < 0 ? this.g.astern : 1) * (1 - heavy) * lame * (this.wetK || 1) * (V.jetOn ? 1.25 : 1) * (V.rush || 1);
    let nx = 0, ny = 0, nz = 0, mu = 0; for (const f of on) { nx += f.nx; ny += f.ny; nz += f.nz; mu += f.mu / on.length; } const nl = Math.hypot(nx, ny, nz) || 1; if (on.length) { nx /= nl; ny /= nl; nz /= nl; } else ny = 1;
    const fall = Math.max(0, (go ? gm > 0.02 ? (nx * go.x + nz * go.z) / gm : 0 : (nx * fx + nz * fz) * dir) / Math.max(0.4, ny) - 0.3), pace = dAbs > 0.02 ? (Math.min(1, dAbs / 0.18) * this.g.pace * (1 - over) + top * Math.pow(over, 1.1)) / (1 + 2.2 * fall) : 0, goal = pace * (go ? gc : dir),      // (it picks its way down a steep drop)
      led = V.strap2 && V.strap2.max !== undefined && V.strap2.tension > 300 && dAbs < 0.02 || V.box.neutral;
    V.jetOn = V.afterburner && drive > 0.96 && V.stalled <= 0;
    const strong = Math.min(1.4, V.tq / this.tq0) * V.altK;      // (a hurt engine: js/derby-core.js takes it out of V.tq)
    const power = V.power * strong / (mass * Math.max(1.5, au)); let ask = (goal - u) * (dAbs > 0.02 || go ? 3.2 : 1.8); const faster = ask * (u || goal) > 0;
    ask = lim(ask, G * (faster ? Math.min(this.g.push * strong, power / G) : brake || hand || go || fall > 0 ? this.g.hold : 0.4)); if (brake > 0.02 || hand) { const b = hand ? 1 : Math.pow(brake, 0.8); ask = lim(-u * 5, G * this.g.hold * b) + (dAbs > 0.02 ? ask * (1 - b) : 0); } if (this.block > 0 && ask * dir > 0 && au > 0.8) ask = -Math.sign(u) * 3;
    let across = lim((go ? pace * gs - vs : -vs) * 5, G * 0.8); if (this.block > 0 && go && across * gs > 0 && Math.abs(vs) > 0.8) across = -Math.sign(vs) * 3; if (led) { ask *= 0.05; }
    // (pushed off with both at once, so that it leaves the way it was sent and does not curve into it)
    if (go && !go.nose && !(this.block > 0) && !led) { let a = (goal - u) * 3.4, c = (pace * gs - vs) * 3.4; const L = Math.hypot(a, c), most = G * ((goal - u) * goal + (pace * gs - vs) * pace * gs > 0 ? Math.min(this.g.push * strong, power / G) : 0.8); if (L > most) { a *= most / L; c *= most / L; } ask = a; across = c; }
    // turning: rolling along, the circle a car with this much wheel would drive; standing, round on the spot. Backwards the tail follows, as in a car
    const st = Math.abs(input.steer || 0) < 0.04 ? 0 : lim(input.steer, 1), circle = Math.tan(st * V.rig.steer * Math.PI / 180 / (1 + au * 0.06)) / 2.6 * au, spot = st * this.g.pivot * Math.max(0.25, 1 - au / 9), back = (drive < -0.05 && u < 0.6) || u < -0.8 ? -1 : 1;
    let yaw = (Math.abs(circle) > Math.abs(spot) ? circle : spot) * back; yaw = lim(yaw, this.g.side * Math.min(1.2, mu || 1) * G / Math.max(1, au)) * (out ? 0.5 : 1); if (go) yaw = go.face === undefined ? 0 : lim(Math.atan2(Math.sin(go.face - V.heading()), Math.cos(go.face - V.heading())) * (go.nose ? 4.5 : 3.2), (go.nose ? Math.min(this.g.turn || this.g.face, Math.min(2, (mu || 1) * 0.85) * G / Math.max(1, au)) : this.g.face) * (out ? 0.5 : 1)); if (V.stalled > 0) yaw = 0; this.yaw += lim(yaw - this.yaw, h * (go ? go.nose && this.g.ease || 12 : 7));
    if (!go || go.nose) across += u * this.yaw * 0.98;      // (what holds it on the curve)

    // ---- 2. the hooves
    this._step(h, u, vs, yawNow); this.up = A.filter(f => f.on && out < A.length);

    const going = Math.hypot(u, vs), air = four ? null : this.up.length === 1 ? A[1 - this.up[0].s] : null, over1 = air ? Math.sin(Math.PI * air.sw) : 0, k1 = Math.min(1, Math.max(0, (going - 0.4) / 1.5)), bob = four ? 0 : k1 * Math.min(this.g.bob[2], this.g.bob[0] + this.g.bob[1] * going) * (over1 - 1), sway = k1 * this.g.sway / (1 + going * 0.12) * (air ? -air.side * over1 : 0);
    // ---- 2b. water deep enough to carry it (the animals: `gait.swim`). Most float; a hippo does not, and runs along the bottom
    const Sw = this.g.swim; let lift = 0, sub = 0; this.swims = false;
    if (Sw && (world.waters.length || world.sea != null)) {
      const sole = p[1] - V.cgH, deep = world.waterDepth(p[0], p[2], sole), d0 = V.clr * 0.7; sub = one((deep - d0) / (Sw.draft - d0)); this.deep = deep;
      if (sub > 0) { lift = G * Math.min(Sw.lift, (deep - d0) / (Sw.draft - d0)); F[1] += mass * (lift - v[1] * 2.6 * sub); const k = V.stalled > 0 ? 0 : 1, wx = (fx * goal + sx * (go ? pace * gs : 0)) * k, wz = (fz * goal + sz * (go ? pace * gs : 0)) * k, fl = world.flowAt ? world.flowAt(p[0], p[2]) : null, hold = (dAbs > 0.02 ? 1.5 : 0.7) * sub; F[0] += mass * lim((wx + (fl ? fl[0] : 0) - v[0]) * hold, 6); F[2] += mass * lim((wz + (fl ? fl[1] : 0) - v[2]) * hold, 6); this.swims = sub > 0.8 && !this.up.length; }
    } else this.deep = 0;
    this.wetK = Sw ? 1 + (Sw.top / V.rig.vmax - 1) * sub : 1;      // (how fast it is in water this deep, next to on land)
    // A bank too steep to walk up, from the water: it heaves itself out (a hippo off the bottom, the others with their forefeet on the edge)
    if (Sw && (this.deep > V.clr || this.haul > 0) && dAbs > 0.3 && V.stalled <= 0) {
      const gx = go ? (fx * gc + sx * gs) : fx * dir, gz = go ? (fz * gc + sz * gs) : fz * dir, far = V.rig.wb / 2 + V.rig.fo + 0.5, sole = p[1] - V.cgH; let wall = 0; for (const d of [far * 0.4, far * 0.7, far]) wall = Math.max(wall, world.height(p[0] + gx * d, p[2] + gz * d) - sole);
      const along = v[0] * gx + v[2] * gz; this.stuck = wall > this.g.up * 0.6 && wall < 4.5 && (along < 0.7 || this.haul > 0) ? (this.stuck || 0) + h : 0; if (this.stuck > 0.3) this.haul = 0.7;
      const back = V.rig.wb / 2, over = this.haul > 0 && wall <= 0.05 && (this.hauled = (this.hauled || 0) + h) < 2.5 && world.height(p[0] - gx * back, p[2] - gz * back) < sole - 0.4; if (wall > 0.05) this.hauled = 0;      // (over: the front half is on the bank and the rest still hangs out behind)
      if (this.haul > 0) { this.haul -= over ? 0 : h; if (over) F[1] += mass * (G - Math.min(G, lift) + lim(-v[1] * 6, 9)); else if (wall > 0.05) F[1] += mass * (G - Math.min(G, lift) + lim((1.7 - v[1]) * 6, 9)); F[0] += mass * lim((gx * 1.5 - v[0]) * 4, 7); F[2] += mass * lim((gz * 1.5 - v[2]) * 4, 7); }
    } else { this.haul = 0; this.stuck = 0; }
    const afloat = sub > 0.6 || this.haul > 0;

    // ---- 3. standing: the push of the legs, out of the hooves' grip
    const stood = uy > FALLEN, lying = !stood || (this.top > 0.2 && !this.up.length); if (!stood && !afloat) this.down += h; else if (uy > 0.9) this.down = 0;
    const rise = !stood && this.down > this.g.rise && out < 2 && V.stalled <= 0;      // gathering its legs under it
    // (on four legs the back lies along the hill, so a foot is as low as it is under that and not under the level)
    const hil = four ? this._slope() : null, flat = hil ? f => (hil[0] * (f.x - p[0]) + hil[2] * (f.z - p[2])) / Math.max(0.3, hil[1]) : () => 0;
    let N = 0, slid = 0; const low = Math.min(...(this.up.length ? this.up.map(f => f.y + flat(f)) : [1e9]));
    if ((this.up.length || afloat) && (stood || rise || afloat)) {
      // how high the hull should be: over the middle of its hooves and the next foothold, but never higher than the lower leg reaches
      let mid = 0, k = 0; for (const f of A) { mid += (f.on ? f.y : f.sw > 0 ? f.fy + (f.ty - f.fy) * f.sw : f.y) + flat(f); k++; } mid /= k; const stand = V.cgH, most = this.most - 0.1 - this.hipY, want = Math.min(mid + stand, low + most) - (out ? four ? 0.08 : 0.25 : 0) - (rise ? 0.6 : 0) + bob;
      this.ref = this.ref === undefined || Math.abs(this.ref - want) > 1.2 ? want : this.ref + lim(want - this.ref, h * (2.2 + au * 0.8)); const y0 = world.height(p[0], p[2]), q0 = u < 0 ? -1.3 : 1.3, hill = lim(Math.max(-1.3, Math.min(1.3, (world.height(p[0] + fx * q0, p[2] + fz * q0) - y0) / 1.3)) * au, 5); this.hill = (this.hill || 0) + (hill - (this.hill || 0)) * Math.min(1, h * 8); const ay = G - lift + 70 * (this.ref - p[1]) - 13 * (v[1] - this.hill);      // (climbing with the hill, not dragged up behind it on bent legs)
      const ax = fx * ask + sx * across, az = fz * ask + sz * across; if (p[1] < low + most + 0.5) for (const f of this.up) {
        const q = 1 / this.up.length, RX = mass * ax * q, RY = mass * Math.max(0, Math.min(3.4 * G, ay)) * q, RZ = mass * az * q; let n = RX * f.nx + RY * f.ny + RZ * f.nz; if (n <= 0) continue;
        let tx = RX - f.nx * n, ty = RY - f.ny * n, tz = RZ - f.nz * n; const t = Math.hypot(tx, ty, tz), can = f.mu * n * (this.thrown[f.s] ? 0.5 : 1); f.slip = t / can;
        if (t > can) {      // it lets go: the hoof is dragged the way the hull goes, and holds a little less than before
          const j = can * 0.92 / t; tx *= j; ty *= j; tz *= j; const g = 1 - 1 / f.slip; f.x += v[0] * h * g; f.z += v[2] * h * g; this._rest(f); slid = Math.max(slid, f.slip); }
        F[0] += f.nx * n + tx; F[1] += f.ny * n + ty; F[2] += f.nz * n + tz; N += n;
        if (world.nLoose && f.surf === ROCK) world.shove(f.x, f.z, -tx * 0.3, n, -tz * 0.3, h, au);
      }
      // the turn, and the gyros: level, with a little of the hill in it and a lean into where it is going
      if (this.haul > 0 || afloat && !this.up.length) { nx = nz = 0; ny = 1; } else if (four) { const s = this._slope(); nx = s[0]; ny = s[1]; nz = s[2]; } const can = mass * G * this.g.right * (rise ? 2.6 : 1) * Math.min(1, 0.4 + 0.6 * (mu || 1)), lie = this.g.lie > 0.5 ? this.g.lie / Math.max(0.35, ny) : this.g.lie, lx = nx * lie + fx * lim(ask / G, 0.5) * 0.22 + sx * (lim(across / G, 0.5) * 0.3 + sway), lz = nz * lie + fz * lim(ask / G, 0.5) * 0.22 + sz * (lim(across / G, 0.5) * 0.3 + sway), L = Math.hypot(lx, 1, lz), Ux = lx / L, Uy = 1 / L, Uz = lz / L;
      let ex = uy * Uz - uz * Uy, ey = uz * Ux - ux * Uz, ez = ux * Uy - uy * Ux; if (rise && uy < 0 && Math.hypot(ex, ey, ez) < 0.3) { ex = bx * 0.5; ey = by * 0.5; ez = bz * 0.5; }
      const I = V.Ix, kp = 60 * I, kd = 13 * I; let X = ex * kp - w[0] * kd, Y = ey * kp, Z = ez * kp - w[2] * kd; const q = Math.hypot(X, Y, Z), j = q > can ? can / q : 1; T[0] += X * j; T[1] += Y * j; T[2] += Z * j;
      T[1] += lim((-this.yaw - w[1]) * 9 * V.Iy, mass * G * 0.8 * Math.min(1, mu || 1));
      if (rise) { v[0] *= 1 - 2 * h; v[2] *= 1 - 2 * h; }
    } else { this.ref = undefined; this.hill = 0; for (const f of A) f.slip = 0;
      // Off the ground with nothing under a hoof (off a ramp, a ledge, a crest at a run): its balance still works. An animal
      // keeps its feet under it with its tail and its back, the walker with its gyros, as hard as they hold it on the
      // ground and no harder. Without this it kept whatever turn it left the ground with and came down on its back off
      // any jump. Only while it is turning slowly, though (AIR_SPIN, rad/s): one thrown spinning by a hit is tumbling, and
      // goes over as it always did.
      if (stood && !this.up.length && !afloat) { const I = V.Ix, sp = Math.hypot(w[0], w[2]), can = mass * G * this.g.right * Math.max(0, Math.min(1, (AIR_SPIN[1] - sp) / (AIR_SPIN[1] - AIR_SPIN[0]))); let X = -uz * 60 * I - w[0] * 13 * I, Z = ux * 60 * I - w[2] * 13 * I; const q = Math.hypot(X, Z), j = q > can ? can / q : 1; T[0] += X * j; T[2] += Z * j; } }
    this.N = N; this.lying = lying;

    // ---- 4. the hull against the ground
    const kc = mass * HULL_K * 0.5, cc = mass * 5; this.top = Math.max(0, this.top - h);
    for (const q of V.points) {
      const ox = rx * q.x + ux * q.y + bx * q.z, oy = ry * q.x + uy * q.y + by * q.z, oz = rz * q.x + uz * q.y + bz * q.z, X = p[0] + ox, Z = p[2] + oz, pen = world.height(X, Z) - p[1] - oy; if (pen <= 0) { q.touching = false; continue; }
      world.normal(X, Z, Nn, 0.4); const [a, b, c] = Nn, vx = v[0] + w[1] * oz - w[2] * oy, vy = v[1] + w[2] * ox - w[0] * oz, vz = v[2] + w[0] * oy - w[1] * ox, vn = vx * a + vy * b + vz * c; this.top = 0.3;
      if (!q.touching) { q.touching = true; if (-vn > (q.rubV || 0)) q.rubV = -vn; if (vn < -1.6) { V._hit((-vn - 1.6) * (q.kind === "roof" ? 5 : 2), q.kind); if (V.harm) V.harm.ground(q.kind, -vn, q.x, q.y, q.z, a, b, c); } }
      const f = Math.max(0, Math.min(kc * Math.min(pen, 0.4) * b - cc * vn, mass * G * 4)); if (!f) continue; V.bodyAt = V.time;
      const qx = vx - a * vn, qy = vy - b * vn, qz = vz - c * vn, tv = Math.hypot(qx, qy, qz), g = tv > 1e-4 ? -Math.min(0.55 * f, tv * mass * 6) / tv : 0; this.rubbed(q, f, tv, h, X, Z); at(ox, oy, oz, a * f + qx * g, b * f + qy * g, c * f + qz * g);
    }

    // ---- 5. air, water, lines
    const vv = Math.hypot(v[0], v[1], v[2]); { const k = 0.6125 * V.sigma * V.cda; for (let i = 0; i < 3; i++) F[i] -= k * vv * v[i]; }
    let wade = 0; if (world.waters.length || world.sea != null) for (const f of A) { const d = f.wet = Math.max(0, world.waterDepth(f.x, f.z, f.y)); if (d > wade) wade = d; }
    V.wade = wade; V.current = 0; V.wetVol = 0;
    if (wade > 0 && Sw) { const k = mass * 0.22 * Math.min(1, wade / V.clr) * (1 - sub); F[0] -= k * v[0]; F[2] -= k * v[2]; }
    else if (wade > 0) { const k = 900 * wade; F[0] -= k * v[0] * (1 + vv * 0.4); F[2] -= k * v[2] * (1 + vv * 0.4); const fl = world.flowAt ? world.flowAt(p[0], p[2]) : null; if (fl) { const qx = fl[0] - v[0], qz = fl[1] - v[2], qs = Math.hypot(qx, qz), kw = 260 * Math.min(wade, 1.8) * qs; F[0] += kw * qx; F[2] += kw * qz; V.current = qs; } }      // two thin legs: a river finds little to push on
    V.afloat = 0;
    if (!Sw && wade > (V.snorkel ? this.g.ford + 1 : this.g.ford) && V.stalled <= 0) { V.engineWater += h; if (V.engineWater > 1.6) { V.stalled = 6; V.engineWater = 0; V._hit(18, "water"); V.events.push({ type: "stall" }); } } else V.engineWater = Math.max(0, V.engineWater - h * 0.5);
    if (V.stalled > 0) V.stalled -= h; if (V.nitro > 0) V.nitro -= h;
    lines(V, F, at, h, dAbs); carry(V, F, T, h);

    // ---- 6. what the gauges, the sound and everything else read
    const work = one(Math.abs(ask) / (G * this.g.push) * 0.7 + one(-(v[1] < 0 ? 0 : -v[1]) * 0.5) + (Math.abs(this.yaw) > 0.1 ? 0.25 : 0)), sp = (go ? Math.hypot(u, vs) : au) + Math.abs(this.yaw) * 0.5, boxTop = V.rig.vmax * 1.05; for (let s = 0; s < 2; s++) { this.run[s] += u * h; this.vb[s] = u; this.slide[s] = slid > 1 ? au : 0; }
    V.drive = mass * ask * (faster ? 1 : 0); V.launch = 0; V.burn = false; V.crawling = false; V.pivoting = false; V.aid = 0; V.absOn = false; V.tcCut = false; V.engF = dAbs > 0.02 ? Math.max(0.12, work) : work * 0.3; V.engV = sp; V.engLow = 1; V.load = dAbs > 0.02 || st ? Math.max(0.15, work) : 0;
    V.spinMax = 0; V.box.rev = V.box.backing = !!input.reverse; V.box.lc = false; V.box.plain = false; V.box.road = sp; V.box.loose = V.wheels[0].surf !== ASPHALT; V.rpm = V.box.step(sp, boxTop, Math.max(over, st && au < 2 ? 0.3 * Math.abs(st) : 0), brake, 0, h, V.load, false); V.gearNo = V.box.g; V.shiftN = V.box.n; V.shiftDir = V.box.dir; V.boxKind = V.box.feel;
    if (mu) this.muNow = mu; this._read(V.wheels, h);
  }
}
