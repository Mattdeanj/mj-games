// The computer test driver: it drives the way a capable person does, so that a pass or a fail says something about
// the rig and the ground and not about the script.
//  - It reads the ground ahead. For every line it could take (up to LAT metres either side of the trail line) it sets
//    the rig down on the surveyed ground a metre at a time and asks what that does to it: how far it leans, how far
//    the axles are twisted against each other, whether the belly or a diff would sit on rock, how tall a face the
//    front tyres meet. It then takes the cheapest line through the next HORIZON metres, not the middle of the trail.
//  - It slows for what it sees, shifts to low range and drops the sway bar before the rough part, and locks the rear
//    axle for the hard ones. The front locker (which binds the steering) goes in only when a wheel is spinning.
//  - It works the throttle: it leans on a ledge with a steady pedal, adds power while the rig is stopped, and backs
//    off when the tyres spin, because a spinning tyre grips less than one that is just turning.
//  - When it stops making ground it does what a driver with a spotter does: airs down, backs off a couple of metres,
//    shifts the line a little to one side or the other and takes it again with a bit more pace each time.
//  - It will not drive the rig onto its side: leaning too far, it stops, backs down and tries a line further over.
// Same interface as the driver it replaces (`new Autopilot(world, vehicle, { cruise, smart })`, `input(dt)`), which
// is kept as `SimpleAutopilot` in harness.mjs.
import { SURFACES } from "../js/surfaces.js";
const LOOKS = [-1 / 3, 0, 1 / 3], LAT = 1.6, DSTEP = 0.2, ND = Math.round(2 * LAT / DSTEP) + 1, HORIZON = 16;
const ROUGH_SLOW = 0.5, ROUGH_CRAWL = 1.6;        // what the plan costs per metre where the driver slows, and where it crawls
const SHIFTS = [0.5, -0.5, 1.0, -1.0, 0.25, -0.25, 1.4, -1.4, 0];      // where each new attempt aims, metres off the first line

export class Autopilot {
  constructor(world, v, opts = {}) {
    this.w = world; this.v = v; this.i = 0; this.stuckT = 0; this.cruise = opts.cruise || 5; this.smart = opts.smart !== false; this.ph = opts.phase || 0;
    this.log = []; this.back = 0; this.recov = 0; this.charge = 0; this.tries = 0;
    this._cost = new Map(); this._pace_ = new Map(); this._plan = null; this._planT = 0; this._d = 0; this._rough = 0;
    this._bestS = -1e9; this._bestT = 0; this._t = 0; this._push = 0; this._kitT = 0; this._smooth = 0; this._aim = 0; this._aimS = -1e9; this._spinT = 0;
    this._o = {}; this._q = {};
  }
  // What the ground does to the rig set down at s metres along, d metres to the right of the line. 0 is plain ground.
  // Looked at every third of a metre, keeping the worst of the three: with one look a metre a ledge could fall between two.
  cost(si, di) {
    const key = si * 64 + di; let c = this._cost.get(key); if (c !== undefined) return c;
    c = 0; let pace = 0; for (const q of LOOKS) { const [a, b] = this._look(si + q, di); c = Math.max(c, a); pace = Math.max(pace, b); }
    this._pace_.set(key, pace); this._cost.set(key, c); return c;
  }
  _look(si, di) {
    const { w, v } = this, o = this._q, d = (di - (ND - 1) / 2) * DSTEP;
    w.pathAt(si + this.ph, o); const hx = o.hx, hz = o.hz, cx = o.x - hz * d, cz = o.z + hx * d;
    const H = (f, l) => w.height(cx + hx * f - hz * l, cz + hz * f + hx * l);
    const ht = v.halfTrack, a = v.a, b = v.b, r = v.r;
    const fl = H(a, -ht), fr = H(a, ht), rl = H(-b, -ht), rr = H(-b, ht);
    const lean = Math.abs(((fr + rr) - (fl + rl)) / 2 / (2 * ht)), twist = Math.abs((fr - fl) - (rr - rl));
    // the belly: the ground between the axles against the line the wheels hold the rig on
    const plane = f => ((fl + fr) / 2 * (f + b) + (rl + rr) / 2 * (a - f)) / (a + b);
    let hang = -1;
    for (const f of [-b * 0.45, (a - b) / 2, a * 0.45]) for (const l of [-ht * 0.55, 0, ht * 0.55]) hang = Math.max(hang, H(f, l) - plane(f) - v.hBelly);
    // the diffs: the ground between the two tyres of an axle
    const diff = Math.max(H(a, 0) - (fl + fr) / 2, H(-b, 0) - (rl + rr) / 2) - v.clr;
    // the face the front tyres meet: how much the ground rises in the next half metre, against the size of the tyre
    const face = Math.max(H(a + 0.5, -ht) - fl, H(a + 0.5, ht) - fr) - 0.4 * r;
    // the body: rock standing beside the tyres that the sills, the doors or a bumper corner would meet
    let wall = 0;
    for (const f of [a + 0.7, a * 0.5, -b * 0.5, -b - 0.7]) for (const l of [-ht - 0.22, ht + 0.22]) wall = Math.max(wall, H(f, l) - plane(Math.max(-b, Math.min(a, f))) - v.clr - 0.12);
    // what the rig has to slow for (rock under it, beside it and in front of it, and being twisted), and on top of
    // that what only matters to the choice of line (leaning: a side slope is no reason to crawl until it is steep)
    const pace = 25 * Math.max(0, wall) + 6 * Math.max(0, twist - 0.22) + 30 * Math.max(0, hang + 0.03) + 30 * Math.max(0, diff + 0.03) + 10 * Math.max(0, face) + 400 * Math.max(0, lean - 0.36) ** 2;
    return [pace + 400 * Math.max(0, lean - 0.16) ** 2, pace];
  }
  // The cheapest line through the next HORIZON metres from where the rig is, as an offset for each metre.
  plan(s, d) {
    const s0 = Math.max(1, Math.round(s)), n = Math.min(HORIZON, Math.floor(this.w.length - this.ph - 2 - s0)), mid = (ND - 1) / 2;
    if (n < 2) return this._plan = { s0, d: [0], c: [0] };
    const aim = s0 < this._aimS + 14 ? this._aim : 0, wAim = aim || s0 < this._aimS + 14 ? 1.2 : 0.12;
    const best = [], from = [];
    for (let k = n; k >= 0; k--) {
      best[k] = new Float64Array(ND); from[k] = new Int8Array(ND);
      for (let j = 0; j < ND; j++) {
        const off = (j - mid) * DSTEP, own = this.cost(s0 + k, j) + wAim * (off - aim) ** 2;
        let m = 0, mj = j;
        if (k < n) { m = 1e9; for (let q = Math.max(0, j - 1); q <= Math.min(ND - 1, j + 1); q++) { const c = best[k + 1][q] + (q !== j ? 0.06 : 0); if (c < m) { m = c; mj = q; } } }
        best[k][j] = own + m; from[k][j] = mj;
      }
    }
    // start from the offset the rig is at now (it cannot jump sideways), then follow the cheapest way on
    let j = Math.max(0, Math.min(ND - 1, Math.round(d / DSTEP + mid)));
    const out = [], cs = [];
    for (let k = 0; k <= n; k++) { out.push((j - mid) * DSTEP); this.cost(s0 + k, j); cs.push(this._pace_.get((s0 + k) * 64 + j)); j = from[k][j]; }
    return this._plan = { s0, d: out, c: cs };
  }
  input(dt) {
    const { w, v } = this, o = this._o; this._t += dt;
    this.i = w.nearestOnPath(v.p[0], v.p[2], this.i, 60);
    // where the rig is against the line: metres along, metres to the right
    w.pathAt(w.ns, o);
    const dx = v.p[0] - o.x, dz = v.p[2] - o.z, s = w.ns + dx * o.hx + dz * o.hz - this.ph, lat = -dx * o.hz + dz * o.hx, off = w.nd;
    const sp = v.fwdSpeed;
    // ---- read the ground and choose the line
    if (!this._plan || this._t >= this._planT || Math.abs(s - this._plan.s0) > 3) { this.plan(s, Math.abs(lat) < LAT + 0.6 ? lat : 0); this._planT = this._t + 0.4; }
    const P = this._plan, at = q => { const k = Math.max(0, Math.min(P.d.length - 1, q - P.s0)), i = Math.floor(k), f = k - i; return P.d[i] + ((P.d[Math.min(P.d.length - 1, i + 1)]) - P.d[i]) * f; };
    let rough = 0, near = 0;
    for (let k = 0; k < P.c.length; k++) { const ahead = P.s0 + k - s; if (ahead > -1 && ahead < 9) rough = Math.max(rough, P.c[k]); if (ahead > -1 && ahead < 4) near = Math.max(near, P.c[k]); }
    this._rough = rough;
    const look = s + 3.2 + Math.abs(sp) * 0.9; w.pathAt(look + this.ph, o);
    const dl = Math.abs(lat) < LAT + 0.6 ? at(look) : 0, tx = o.x - o.hz * dl, tz = o.z + o.hx * dl;
    const hd = v.heading(), want = Math.atan2(tx - v.p[0], -(tz - v.p[2]));
    let err = want - hd; while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    // ---- pace: slow for grade, bends and what the plan says is coming
    const a = {}, b = {}; w.pathAt(s + 2 + this.ph, a); w.pathAt(s + 9 + this.ph, b);
    const grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7;
    let target = this.cruise / (1 + Math.abs(grade) * 5 + Math.abs(err) * 2.5), why = "line";
    const cap = (t, w) => { if (t < target) { target = t; why = w; } };
    if (grade < -0.2) cap(2.2, "descent");
    const c1 = {}, c2 = {}; w.pathAt(s + 1 + this.ph, c1); w.pathAt(s + 10 + this.ph, c2);
    const bend = Math.abs(Math.atan2(c1.hx * c2.hz - c1.hz * c2.hx, c1.hx * c2.hx + c1.hz * c2.hz));
    if (bend > 0.6) cap(1.3, "bend");
    if (rough > ROUGH_SLOW) cap(2.8, "rough ahead");
    if (near > ROUGH_SLOW) cap(near > ROUGH_CRAWL * 3 ? 1.0 : near > ROUGH_CRAWL ? 1.4 : 2.0, "rough");
    this.why = why;      // what set the pace, for whoever is watching
    // soft ground wants momentum: crawling into sand, mud or snow is how a rig gets bogged
    const soft = SURFACES[w.surface(v.p[0], v.p[2])].soft > 0.4;
    if (soft) target = Math.max(target, Math.min(this.cruise, 3.4));
    const lean = Math.abs(v.roll);
    if (lean > 0.4) { target = Math.min(target, 0.7); this.why = "leaning"; }
    // ---- the kit, used before it is needed
    const hard = rough > ROUGH_SLOW;
    if (this.smart) {
      if (hard) {
        this._smooth = 0;
        if (Math.abs(sp) < 3.5) { if (v.tc !== "4L") v.setTC("4L"); v.sway = true; }
        if (rough > ROUGH_CRAWL && Math.abs(sp) < 3) v.rearLock = true;
      } else if (rough < 0.05) {
        this._smooth += Math.abs(sp) * dt;
        if (this._smooth > 6 && !this._stuck) { v.frontLock = false; }
        if (this._smooth > 14) { v.rearLock = false; }
        if (this._smooth > 40 && v.tc === "4L" && Math.abs(grade) < 0.18) { v.setTC("4H"); }
      }
    }
    // ---- throttle
    let spin = 0, lifted = 0; for (const wh of v.wheels) { if (wh.spin > spin) spin = wh.spin; if (!wh.contact) lifted++; }
    let steer = Math.max(-1, Math.min(1, err * 2.2)), brake = 0;
    // leaning on something: add pedal while the rig is stopped, ease it when the tyres let go
    if (sp < 0.25 && this.back <= 0) this._push = Math.min(1, this._push + dt * 0.45); else this._push = Math.max(0, this._push - dt * (sp > target * 0.6 ? 1.5 : 0.4));
    let drive = Math.max(-1, Math.min(1, (target - sp) * 0.9 + Math.max(0, grade) * 1.2));
    if (sp < target * 0.5) drive = Math.max(drive, 0.25 + 0.75 * this._push);
    if (spin > 1.2 && sp < 0.6 && !soft) { this._spinT += dt; drive = Math.min(drive, spin > 3 ? 0.3 : 0.55); } else this._spinT = Math.max(0, this._spinT - dt * 0.5);
    if (sp > target + 1.2) { brake = Math.min(1, (sp - target) * 0.4); drive = 0; }
    if (this.charge > 0 && this.back <= 0) { this.charge -= dt; if (sp < this._pace) drive = Math.max(drive, 0.75); }      // take a run at it
    // ---- making ground, or not
    if (s > this._bestS + 0.25) { this._bestS = s; this._bestT = this._t; if (this._stuck && s > this._stuckS + 2.5) { this._stuck = false; this.tries = 0; } }
    const still = this._t - this._bestT;
    if (this.back > 0) {
      // back off down the way it came, wheels straight, then come again
      this.back -= dt; steer = Math.max(-1, Math.min(1, -err * 1.2)); this._push = 0;
      if (sp > -1.1) { drive = -0.55; brake = 0; } else { drive = 0; brake = 0.5; }
      if (this.back <= 0) { this._bestT = this._t; this._bestS = Math.min(this._bestS, s + 0.6); this._planT = 0; }
    } else if (lean > 0.62 && this.smart && Math.abs(sp) < 2.5) {
      // about to go over: stop, back down, take a line further over next time
      this._retry(s); brake = 1; drive = 0;
    } else if (drive > 0.2 && sp < 0.3) {      // under the 0.3 it eases to when the tyres spin, or it would sit there spinning
      this.stuckT += dt;
      if (this.smart) {
        // a wheel spinning or in the air and the rig not moving: lock up, rear first. Still not moving: the sway bar,
        // then air down, then back off and come again.
        if (this._t > this._kitT && (this._spinT > 0.4 || lifted && this.stuckT > 0.8 || still > 2)) {
          if (still > 2) { this._stuck = true; if (this._stuckS == null || Math.abs(s - this._stuckS) > 4) { this._stuckS = s; this.tries = 0; } }
          if (v.tc !== "4L") v.setTC("4L");
          else if (!v.rearLock) v.rearLock = true;
          else if (!v.frontLock && v.canLock(true)) v.frontLock = true;
          else if (!v.sway) v.sway = true;
          else if (still > 2.6) { if (v.pressure < 2) v.pressure = 2; else this._retry(s); }
          this._kitT = this._t + 0.5;
        }
      }
    } else this.stuckT = Math.max(0, this.stuckT - dt);
    this.lat = lat;
    return { drive, brake, steer, reverse: drive < 0, handbrake: false, s: s + this.ph, off };
  }
  // Back off and come again on another line, a little quicker each time.
  _retry(s) {
    if (this._stuckS == null || Math.abs(s - this._stuckS) > 4) { this._stuckS = s; this.tries = 0; }
    this._stuck = true;
    const k = this.tries++; this.recov++;
    this._aim = Math.max(-LAT, Math.min(LAT, (this._base ?? (this._base = this._plan ? this._plan.d[0] : 0)) + SHIFTS[k % SHIFTS.length]));
    if (k % SHIFTS.length === 0) this._base = this._plan ? this._plan.d[0] : 0;
    this._aimS = s - 4; this.back = 2.2 + 0.3 * Math.min(4, k); this._pace = Math.min(4.2, 1.8 + 0.5 * k); this.charge = this.back + 3.5; this._push = 0; this._planT = 0;
    this.log.push([Math.round(s), "retry", k, this._aim]);
  }
}
