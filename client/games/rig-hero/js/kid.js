// Kid controls (a setting, off unless it is asked for): a small child holds the wheel and the rig looks after the rest.
//  - It drives itself along at BASE, about 10 mph, with nobody on the gas. Go is the throttle: held, it is flat out wherever
//    there is a straight to do it on, and the help brakes in time for a bend, rough ground, an obstacle, an edge or a car.
//  - Steering is theirs inside the room there is: the fit ground either side of a trail, the road, the space between the
//    walls of a street. As the rig nears the edge of that the wheel is taken over, a little at first, and it is brought back.
//    With nobody steering it follows the trail.
//  - It sets the rig up for an obstacle (low range, lockers, sway bar, tyre pressure) and drives it slowly.
//  - Stopped for STUCK seconds it gets a push; if that does not free it, it is set down past the place. On its side, off the
//    trail or fallen, it is put back.
//  - A rig that can fly goes up while Fly is held, stays level while Go is held, and floats down by itself with neither. The
//    higher it is the further it may wander; coming down it is brought home, and it is only set down over the trail.
//  - Where there is no trail, water is somewhere to go: a child who steers at it or holds Go drives in. What cannot swim floats
//    and paddles, and the engine never drowns. With nobody steering it keeps out.
// The reading of the ground, the pace and the rig's switches are the race rivals' own driver (race-driver.js). This is a
// layer on the controls: with the setting off none of it exists, and nothing in the physics knows about it.
// No three.js in here, so tests/kid.mjs can drive with it in Node. The buttons are in kid-ui.js.
import { RaceDriver } from "./race-driver.js";
import { SURFACES } from "./surfaces.js";

export const BASE = 4.47, TOP = 110;            // m/s: 10 mph with nobody on the gas; with Go held down no limit of its own, the rig runs out first
export const STUCK = 5, PUSH = 2.5;             // seconds without getting anywhere before the push, and how long the push lasts
const NOWHERE = 4, NOWHERE_FOR = 12;             // rocking about within this many metres for this long (s) is stuck as well
const PUSH_ACC = 6, PUSH_LIFT = 4.5, PUSH_TOP = 2;      // the push, m/s² along and up, and the speed it stops adding at, m/s
const DOWN = 1.4, OFF = 1.5, FAR = 9, FALL = 5; // seconds on its side; seconds off the trail; how far off (m) and how far below it (m) counts
const SLIP = 1, SLIP_OUT = 1, SLIP_FOR = 0.4;   // going over an edge: this far below the trail and past the room (m), for this long (s), and it is put back before it goes further
const LEAN = 0.16;                              // the outward slope across the rig that ends the room on that side: a rig slides down more than that
const LOOK = 1.1, EASE_IN = 0.9;                // seconds ahead the edge is watched for; metres short of it the wheel starts to be taken
const HANDS_FAST = 9, EDGE_EASE = 0.8;         // from this pace up (m/s) a child's full turn asks for less and less of the lock, or it would be a spin; the share of its pace it eases to near an edge with Go held
const INDOORS = 4.2;                       // in rooms and through doors no faster than this, m/s
const ROAM_FAR = 240, ROAM_BRAKE = 0.5, ROAM_FLY = 1.1;      // with no trail: the furthest it looks for something in the way (m), the share of the grip it counts on to brake, the pull off a crest or into a dip it allows (g)
const WET_ASK = 1.5, WET_SINK = 0.62, WET_MAX = 1.1;      // seconds the last touch still counts as asking for the water; the share of its height, and the most (m), a rig that cannot swim goes down before it floats
const PADDLE = 2.2, PADDLE_GO = 4.5, PADDLE_TURN = 0.7;      // afloat: m/s with hands off and with Go held, and how fast it comes round, rad/s
const HANDS = 0.7, ROUGH_HOLD = 0.55;           // how much lock a child's full turn is; the least share of the wheel the help keeps on an obstacle
const WIDEST = 3, NARROWEST = 0.35;             // the most and the least room given either side of the line on a trail, m
const FLY_GO = 15.6, FLY_FAR = 28;              // in the air: 35 mph with Go held down; the furthest from the trail it may wander, m
const FLY_REST = 1.2, FLY_LOW = 1.35, FLY_LEVEL = 3.4;      // seconds it stays level after Fly or Go is let go; the height setting that is as low as it flies; the height kept while Go is held, m
const FLY_STUCK = 2.5, FLY_LOST = 14, FLY_WAIT = 45;        // seconds held up by something in the air before it climbs over it, and before it is put back; the longest it looks for a place to land
// The driver it borrows: slow, careful with the grip, and one who sets the rig up in good time.
const LEVEL = { id: "kid", name: "Kid", pace: 0.8, grip: 0.5, brake: 0.45, top: TOP, react: 0, prep: true, think: 0, lift: 0, bump: 9, spin: 1.5, tip: 0.42, gas: 1, aim: 0.12 };
// The same with Go held: as quick as the ground allows with something in hand, braking for whatever comes next.
const QUICK = Object.assign({}, LEVEL, { pace: 1, grip: 0.72, brake: 0.6, bump: 14, tip: 0.5 });
// The pace asked for: a light pull on a trigger is a little more than the cruise, a full one everything.
const gas = g => BASE + (TOP - BASE) * one(g) ** 2;
const one = x => x < 0 ? 0 : x > 1 ? 1 : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class KidHelp {
  // opts.others(): rigs and cars in the way, as for RaceDriver · opts.line: a city's { world, room } · opts.free: a place with no
  // trail to keep to (the Playground, the town, the arena) · opts.solid(x, z): is something standing there? · opts.water: it may go into the water
  // opts.tight(x, z): is it rooms and doors there? It looks only a few steps ahead, goes gently, and leaves the way to the child.
  constructor(world, veh, opts = {}) {
    this.w = opts.line ? opts.line.world : world; this.v = veh; this.free = !!opts.free; this.water = !!opts.water && (this.w.waters.length > 0 || this.w.sea != null); this.wetT = 0; this.deep = 0; this.shore = []; this.solid = opts.solid || null; this.tight = opts.tight || null;
    this.drv = this.free ? null : new RaceDriver(this.w, veh, LEVEL, { others: opts.others, room: opts.line && opts.line.room });
    this.st = 0; this.w8 = 1; this.inAir = false; this.land = false; this.back = 0; this.turn = 1; this._o = {}; this._edge = new Map(); this.lo = -1; this.hi = 1; this._lookT = 0; this._t = 0;
    this.moved(0);
  }
  // Set down somewhere: start counting again.
  moved(s) { this.s = s; this.best = s; this.stillT = 0; this.pushT = 0; this.downT = 0; this.offT = 0; this.slipT = 0; this.back = 0; this.hereT = 0; this.hx = this.px = this.v.p[0]; this.hz = this.pz = this.v.p[2]; if (this.drv) { this.drv.moved(s); this.drv.tries = 0; } }

  // dt, the child's own controls, what the game is doing with the rig (`held`: it is not free to go) -> the controls the rig gets.
  // After it, `why` says if the rig needs setting down again: "over", "off", "stuck" or "".
  step(dt, inp, held) {
    const v = this.v; this.why = ""; this.land = false; this._t += dt;
    if (this.inAir && !v.man) { this.inAir = false; if (this.drv) { this.w.stayOnPath(v.p[0], v.p[2], this.drv.i, 60); this.moved(this.w.ns); } else this.moved(this.s); }      // down again: start counting from here
    this.st += (inp.steer - this.st) * Math.min(1, dt * 7); if (this.water) this._wet(dt, inp);
    if (v.upY < 0.35) { this.downT += dt; if (this.downT > DOWN) this.why = "over"; } else this.downT = 0;
    const stop = inp.brake > 0.1 || inp.handbrake || inp.reverse, out = this.free ? this._roam(dt, inp) : this._trail(dt, inp);
    const in1 = this.tight && v.rig.tracks && v.rig.tracks.legs && Math.abs(this.st) > 0.1 && this.tight(v.p[0], v.p[2]);      // (nosing at a wall indoors is not being stuck: she turns on the spot, so she stays where she is)
    if (held || stop || in1) { this.hereT = 0; this.stillT = this.pushT = 0; this.px = v.p[0]; this.pz = v.p[2]; this.best = this.s; if (this.drv) { this.drv._bestT = this.drv._t; this.drv.back = 0; } }
    else this._unstick(dt);
    if (this.free) { if (Math.hypot(v.p[0] - this.hx, v.p[2] - this.hz) > NOWHERE) { this.hereT = 0; this.hx = v.p[0]; this.hz = v.p[2]; } else if ((this.hereT += dt) > NOWHERE_FOR) this.why = this.why || "stuck"; }
    if (this.water && !held && !stop) this._paddle(dt, out, inp);
    out.drive = Math.min(out.drive, 0.95);      // never on the stop: that is what fires a jet or the rear thrusters
    if (stop) return Object.assign({}, out, { drive: 0, brake: Math.max(0.6, inp.brake, inp.handbrake ? 1 : 0), reverse: false, handbrake: v.speed < 0.6 });      // a grown-up on the brake: it stops and stays stopped, it does not back up
    return out;
  }
  // ---------------------------------------------------------------- in the water
  // How deep it is, whether the child is asking for it, and the last dry ground it stood on, a few lengths back (where it is put if it has to be fetched out).
  _wet(dt, inp) {
    const v = this.v, w = this.w, x = v.p[0], z = v.p[2]; this.deep = w.waterDepth(x, z, w.height(x, z)); this.wl = this.deep > 0 ? w.wl : -1e9;
    this.wetT = Math.abs(inp.steer) > 0.1 || inp.drive > 0.1 ? WET_ASK : this.wetT - dt; this.wade = this.wetT > 0 || this.deep > 0.7 || !!this.wade && this.deep > 0.1; v.engineWater = 0;      // (no engine drowns under a child)
    if (Math.hypot(x - this.lx, z - this.lz) > 12) this.shore.length = 0; this.lx = x; this.lz = z;      // (set down somewhere else: the bank behind it is not that one any more)
    const S = this.shore, l = S[S.length - 1]; if (this.deep < 0.05 && !(v.wade > 0.05) && v.upY > 0.8 && !v.man && (!l || Math.hypot(l[0] - x, l[1] - z) > 3) && Math.abs(v.p[1] - v.cgH - w.height(x, z)) < 0.6) { S.push([x, z]); if (S.length > 4) S.shift(); }
  }
  // What cannot swim is held up at about its belt, driven along the way it points and turned by the wheel: wheels do neither once they are off the bottom.
  _paddle(dt, out, inp) {
    const v = this.v, T = v.tracks; if (v.rig.swims || T && T.rotor || this.deep < 0.3) return;
    const sink = Math.min(WET_MAX, v.rig.roof * WET_SINK), low = this.wl - (v.p[1] - v.cgH) - sink, k = one((this.deep - 0.45 * sink) / (0.55 * sink)); if (!k) return;
    if (low > 0) v.v[1] += (9.81 * one(low / 0.3) + 3 * Math.min(1.5, low) - 2.5 * v.v[1]) * dt;
    const h = v.heading(), hx = Math.sin(h), hz = -Math.cos(h), to = out.drive < 0 ? -1.5 : out.drive > 0 || inp.drive > 0.1 ? PADDLE + (PADDLE_GO - PADDLE) * one(inp.drive) : 0, al = v.v[0] * hx + v.v[2] * hz, a = Math.max(-5, Math.min(5, (to - al) * 2)) * k;
    if (to && v.upY > 0.5 && (to - al) * to > 0) { v.v[0] += hx * a * dt; v.v[2] += hz * a * dt; }
    v.w[0] += (-5 * v.m[5] - 2 * v.w[0]) * k * dt; v.w[2] += (5 * v.m[3] - 2 * v.w[2]) * k * dt;      // (it rides level)
    v.w[1] += (-out.steer * PADDLE_TURN * Math.sign(to || 1) - v.w[1]) * Math.min(1, 3 * dt) * k;
  }
  // Getting nowhere: first a push, then it is time to be set down past it.
  _unstick(dt) {
    const v = this.v, far = this.free ? Math.hypot(v.p[0] - this.px, v.p[2] - this.pz) > 1.5 : this.s > this.best + 0.6;
    if (far) { this.best = Math.max(this.best, this.s); this.px = v.p[0]; this.pz = v.p[2]; this.stillT = 0; this.pushT = 0; return; }
    this.stillT += dt;
    if (this.stillT < STUCK) return;
    if (this.pushT < PUSH) {
      this.pushT += dt; let hx = -v.m[6], hz = -v.m[8];
      if (this.drv) { this.drv.back = 0; this.w.pathAt(this.s + 3, this._o); hx = this._o.x - v.p[0]; hz = this._o.z - v.p[2]; }
      else if (this.back > 0) { hx = -hx; hz = -hz; }
      const l = Math.hypot(hx, hz) || 1, k = one(1 - (v.v[0] * hx + v.v[2] * hz) / l / PUSH_TOP);
      if (v.upY > 0.5) { v.v[0] += hx / l * PUSH_ACC * k * dt; v.v[2] += hz / l * PUSH_ACC * k * dt; v.v[1] += PUSH_LIFT * k * dt; }
    } else this.why = this.why || "stuck";
  }

  // ---------------------------------------------------------------- on a trail or a road
  // The room either side of the line at metre k, as [left, right], metres from it (left is negative).
  _room(k) {
    const w = this.w, d = this.drv, v = this.v;
    if (d.room) { const r = d.room(k), a = v.halfTrack + 0.8 - r[0], b = r[1] - v.halfTrack - 0.8; return a > b ? [(a + b) / 2, (a + b) / 2] : [Math.max(-WIDEST, a), Math.min(WIDEST, b)]; }
    if (d.paved) { const h = Math.max(NARROWEST, (w.halfAt ? w.halfAt(Math.max(0, Math.min(w.px.length - 1, Math.round(k / w.meta.pathStep)))) : 4) - v.halfTrack - 0.7); return [-h, h]; }
    let e = this._edge.get(k); if (e) return e;
    // out from the line, a quarter of a metre at a time, until the ground there would tip the rig, hang it up or drop a wheel
    const o = this._o; w.pathAt(k, o); const x = o.x, z = o.z, hx = o.hx, hz = o.hz, H = l => w.height(x - hz * l, z + hx * l), out = v.halfTrack;
    e = [-1, 1].map(q => { let far = NARROWEST, h = H(0);
      for (let m = 0.25; m <= WIDEST; m += 0.25) {
        const j = Math.round((q * m + 3) / 0.25); d.cost(k, j); if (d._pace_.get(k * 64 + j) > 1.2) break;
        const a = H(q * (m + out)), b = H(q * (m + out + 0.8)); if (H(q * (m - out)) - a > LEAN * 2 * out) break;
        if (a - b > 0.55 || b - a > 0.7 || Math.abs(a - h) > 0.9 + 0.3 * m) break;
        if (this._tree(x - hz * q * m, z + hx * q * m)) break;
        far = Math.max(far, m);
      }
      return q * far; });
    if (this._edge.size > 400) this._edge.clear();
    this._edge.set(k, e); return e;
  }
  _tree(x, z) {
    const w = this.w; if (!w.trees) return false;
    const R = this.v.rig.w * 0.55 + 0.35, t = w.near.get((Math.floor(x / w.NS) + 32768) * 65536 + Math.floor(z / w.NS) + 32768), a = t && w.trees.get(t); if (!a) return false;
    for (let i = 0; i < a.length; i += 4) if (Math.hypot(a[i] - x, a[i + 1] - z) < R + a[i + 2]) return true;
    return false;
  }
  _trail(dt, inp) {
    const { v, drv: d, w } = this, o = this._o, cap = gas(inp.drive);
    d.L = one(inp.drive) > 0.6 ? QUICK : LEVEL;
    d.cap = this.slow ? Math.min(cap, Math.max(BASE * 0.7, inp.drive > 0.6 ? Math.abs(v.fwdSpeed) * EDGE_EASE : 0)) : cap; d.trust = 1;      // (a child pulling it wide is not the driver misjudging the grip)
    const a = d.input(dt), s = this.s = d.s, sp = Math.abs(v.fwdSpeed);
    // where it is heading: how far from the line it will be in a second
    w.pathAt(s, o); const turned = wrap(v.heading() - Math.atan2(o.hx, -o.hz)), lat = d.lat, to = lat + Math.sin(turned) * sp * LOOK;
    if ((this._lookT -= dt) <= 0) {
      this._lookT = 0.12; let lo = -99, hi = 99; const k0 = Math.max(1, Math.round(s)), top = Math.floor(w.length - 3);
      for (const k of [0, 2, 4, 2 + Math.round(sp * 1.4)]) { const e = this._room(Math.min(top, k0 + k)); lo = Math.max(lo, e[0]); hi = Math.min(hi, e[1]); }
      if (lo > hi) lo = hi = (lo + hi) / 2; this.lo = lo; this.hi = hi;
    }
    const over = Math.max(to - this.hi, this.lo - to), ease = Math.min(EASE_IN, 0.3 + (this.hi - this.lo) * 0.2);
    let edge = one((over + ease) / ease); edge = edge * edge * (3 - 2 * edge); if (Math.abs(turned) > 0.9) edge = 1;
    this.slow = edge > 0.8 && !d.back;
    const hands = one(Math.abs(this.st) * 1.4), hold = d.back > 0 ? 1 : d._rough > 0.5 ? ROUGH_HOLD : 0, want = Math.max(1 - hands, edge, hold);
    // the wheel changes hands over a moment, and quicker towards the help than back
    this.w8 += (want - this.w8) * Math.min(1, dt * (want > this.w8 ? 8 : 5));
    // off the trail, down a drop, or on the way over an edge
    w.pathAt(s, o); const low = w.height(o.x, o.z) - (v.p[1] - v.cgH);
    if (d.off > (d.paved ? (w.halfAt ? w.halfAt(Math.min(w.px.length - 1, d.i)) : 4) + 6 : FAR) || low > FALL) { this.offT += dt; if (this.offT > OFF) this.why = this.why || "off"; } else this.offT = 0;
    if (!d.paved && low > SLIP && (d.lat > this.hi + SLIP_OUT || d.lat < this.lo - SLIP_OUT)) { this.slipT += dt; if (this.slipT > SLIP_FOR) this.why = this.why || "off"; } else this.slipT = 0;
    return { drive: a.drive, brake: a.brake, steer: a.steer * this.w8 + this.st * HANDS * Math.min(1, (HANDS_FAST / Math.max(1, sp)) ** 1.5) * (1 - this.w8), reverse: a.reverse, handbrake: false };
  }

  // ---------------------------------------------------------------- in the air (v.man, the thrusters' hover in physics.js)
  // up: Fly is held. Returns the controls as step() does, with `climb`. `land` is true when it is time to set it down.
  fly(dt, inp, up) {
    const { v, w, drv: d } = this, o = this._o, mn = v.man; this.why = ""; this.land = false; this._t += dt;
    if (!this.inAir) { this.inAir = true; this.restT = FLY_REST; this.airT = this.lowT = this.overT = 0; this.ax = v.p[0]; this.ay = v.p[1]; this.az = v.p[2]; }
    this.st += (inp.steer - this.st) * Math.min(1, dt * 7);
    const x = v.p[0], z = v.p[2], foot = v.p[1] - v.cgH, alt = foot - w.ground(x, z), hd = v.heading(), sp = Math.hypot(v.v[0], v.v[2]), go = one(inp.drive), stop = inp.brake > 0.1 || inp.handbrake || inp.reverse;
    // ---- where the trail is, and how far from it it may be up here
    let near = true, lat = 0, want = null, turned = 0, way = 1, s = 0;
    if (d) { d.i = w.stayOnPath(x, z, d.i, 60); s = this.s = d.s = w.ns; }
    else if (w.px.length > 3) { w.nearestOnPath(x, z); s = w.ns; near = w.nd < 60; }      // (no trail to keep to: only not away over the edge of the place)
    if (w.px.length > 3) {
      w.pathAt(s, o); lat = (z - o.z) * o.hx - (x - o.x) * o.hz; if (!d && Math.cos(Math.atan2(o.hx, -o.hz) - hd) < 0) way = -1;
      turned = wrap(hd - Math.atan2(o.hx, -o.hz)); w.pathAt(Math.max(0, Math.min(w.length - 1, s + way * (6 + sp * 1.4))), o); want = wrap(Math.atan2(o.x - x, -(o.z - z)) - hd);
    }
    const room = Math.min(FLY_FAR, 2.5 + Math.max(0, alt)), to = lat + Math.sin(turned) * sp * 1.3, over = Math.abs(to) - room;
    const low = mn.alt < FLY_LEVEL - 0.1 && !up && !go;      // on the way in to land: the help has the wheel
    const edge = !d ? (near ? 0 : 1) : low ? 1 : one((over + 6) / 6), hands = one(Math.abs(this.st) * 1.4);
    this.w8 += ((want === null ? 0 : Math.max(1 - hands, edge)) - this.w8) * Math.min(1, dt * 6);
    const home = Math.max(-1, Math.min(1, (want || 0) * 1.3));
    // ---- how high. Fly climbs, Go keeps it level, and with neither it rests a moment and floats down, slower near the ground
    this.restT = up || go ? FLY_REST : this.restT - dt;
    let climb = up ? 1 : inp.climb < -0.3 ? -0.7 : go ? (mn.alt < FLY_LEVEL ? 0.3 : 0) : this.restT > 0 ? 0 : -Math.min(0.8, 0.2 + Math.max(0, alt) * 0.015);
    // the ground, or a tree, coming up in front: over it
    { const l = sp > 1 ? sp : 1, hx = sp > 1 ? v.v[0] / l : Math.sin(hd), hz = sp > 1 ? v.v[2] / l : -Math.cos(hd), t = v.halfTrack, on = low && d && Math.abs(lat) < 3 && Math.abs(turned) < 0.6, spare = on ? 0 : 0.7; let rise = -9;      // (low over the trail it follows the climb of it, and only something close and standing up is gone over)
      for (let m = 2; m <= (on ? 3 + sp * 0.5 : 7 + sp * 2.2); m += 1.5) for (const q of [-t, 0, t]) { const tx = x + hx * m - hz * q, tz = z + hz * m + hx * q; rise = Math.max(rise, w.height(tx, tz) - foot, this._top(tx, tz) - foot); }
      if (rise > -spare) { climb = 1; this.riseK = one((rise + spare) / 4); } else this.riseK = 0; }
    // held up by something it cannot see (a wall, a sign): climb over that too
    if (stop || Math.hypot(x - this.ax, v.p[1] - this.ay, z - this.az) > 2) { this.airT = 0; this.ax = x; this.ay = v.p[1]; this.az = z; } else if (!low || sp < 1) this.airT += dt;
    if (this.airT > FLY_STUCK) this.overT = 2; if ((this.overT -= dt) > 0) climb = 1;
    if (this.airT > FLY_LOST) this.why = "stuck";
    // over a drop it goes down on the thrusters, not in a fall, and over a cliff's edge from below it rises, it is not thrown up
    mn.alt = Math.min(Math.max(mn.alt < FLY_LEVEL ? FLY_LEVEL : 0, alt + 3.5), Math.max(mn.alt, alt - 1 - Math.min(1.6, Math.max(0, alt) * 0.04)));
    // ---- setting down: as low as it goes, over the trail and along it, and not into water
    if (low && mn.alt <= FLY_LOW && climb <= 0) {
      this.lowT += dt; let fit = this.water || w.waterDepth(x, z, w.height(x, z)) < 0.5;
      if (d) { const e = this._room(Math.max(1, Math.min(Math.floor(w.length - 3), Math.round(s)))); fit = fit && Math.abs(lat) < 2.4 && lat > e[0] - 0.4 && lat < e[1] + 0.4 && Math.abs(turned) < 0.5; }
      if (alt < 2.4 && (fit || this.lowT > FLY_WAIT)) this.land = true;
    } else this.lowT = 0;
    const cap = (low && mn.alt < 2.4 ? 3 : BASE + (FLY_GO - BASE) * go) * (1 - 0.8 * this.riseK) / (1 + Math.abs(low ? home : 0) * 0.8), drive = stop || mn.axis != null && mn.ang < mn.total ? 0 : Math.max(0, Math.min(0.9, cap * 0.043 + (cap - v.fwdSpeed) * 0.25));      // (0.043: the gas that holds a metre a second against the air)
    return { drive, brake: 0, steer: home * this.w8 + this.st * HANDS * (1 - this.w8), reverse: false, handbrake: false, climb };
  }
  // How high the tree standing there reaches, if there is one.
  _top(x, z) {
    const w = this.w; if (!w.trees) return -1e9;
    const R = this.v.rig.w * 0.55 + 0.5, t = w.near.get((Math.floor(x / w.NS) + 32768) * 65536 + Math.floor(z / w.NS) + 32768), a = t && w.trees.get(t); let top = -1e9; if (!a) return top;
    for (let i = 0; i < a.length; i += 4) if (a[i + 3] > top && Math.hypot(a[i] - x, a[i + 1] - z) < R + a[i + 2]) top = a[i + 3];
    return top;
  }

  // ---------------------------------------------------------------- where there is no trail
  // How far it is clear to drive along heading h, up to `far` metres: no wall, drop, deep water (but see `water`), or anything standing there.
  // `ease` is left as the pace (m/s) that the dips and crests on the way allow now, with room to brake for them.
  _clear(h, far) {
    const { v, w } = this, hx = Math.sin(h), hz = -Math.cos(h), t = v.halfTrack, x = v.p[0], z = v.p[2]; let la = null, lb = null, h1 = null, h2 = null, hm = -9, step = 0.75; const low = Math.min(0.62, (v.rig.clr || 0.3) + 0.3);      // the step it can take: less for a low car
    this.ease = 1e9; const wade = this.water && this.wade, sink = Math.min(WET_MAX, v.rig.roof * WET_SINK);
    for (let m = v.a * 0.5; m <= far; m += step) {      // (further off in longer steps: a look down a long street is not cheap)
      const up = low * (step > 1 ? 1.5 : 1); if (m > 36) step = 1.5;
      const cx = x + hx * m, cz = z + hz * m; let a = w.height(cx - hz * t, cz + hx * t), b = w.height(cx + hz * t, cz - hx * t); const deep = w.waterDepth(cx, cz, (a + b) / 2);
      if (wade && deep > 0) { a = Math.max(a, w.wl - sink); b = Math.max(b, w.wl - sink); }      // (afloat it has nothing to do with the bottom)
      if (la !== null && (Math.abs(a - la) > up || Math.abs(b - lb) > up || Math.abs(a - b) > 1.5)) return m;
      la = a; lb = b;
      if (m - hm > 2.9) { const c = (a + b) / 2; if (h2 !== null) { const k = Math.abs(c + h2 - 2 * h1) / 9; if (k > 0.01) this.ease = Math.min(this.ease, Math.sqrt(ROAM_FLY * 9.81 / k + 2 * this.stopping * Math.max(0, m - 5))); } h2 = h1; h1 = c; hm = m; }
      if (deep > 0.5 && !wade || this._tree(cx, cz) || this.solid && this.solid(cx, cz)) return m;
    }
    return far;
  }
  _roam(dt, inp) {
    const { v, w } = this, o = this._o, sp = Math.abs(v.fwdSpeed), hd = v.heading(), inn = this.tight ? this.tight(v.p[0], v.p[2]) : 0, cap = inn ? Math.min(inn === 3 ? INDOORS * 1.5 : INDOORS, gas(inp.drive)) : gas(inp.drive);
    let mu = 0, on = 0, spin = 0, soft = 0; for (const q of v.wheels) if (q.contact) { on++; mu += q.mu || 0.7; spin = Math.max(spin, q.spin); if (SURFACES[q.surf].soft > 0.4) soft++; }
    // sand, mud and snow: tyres aired down, and the gas fed in when they spin, or a rig with no traction control digs itself in
    if (soft > 1) { this.firmT = 0; if (v.pressure < 2 && !v.tracks) v.pressure = 2; } else if ((this.firmT = (this.firmT || 0) + dt) > 6 && v.pressure) v.pressure = 0;
    this.feed = Math.min(soft && spin > 3 ? Math.max(0.3, 5 / spin) : 1, (this.feed ?? 1) + dt * 1.5);
    const stopping = this.stopping = Math.max(2, (on ? mu / on : 0.7) * 9.81 * ROAM_BRAKE), far = inn ? v.a + 1.4 + sp * 0.6 : Math.min(ROAM_FAR, v.a + 4 + sp * 1.8 + sp * sp / (2 * stopping));
    if (this.back > 0) {      // nowhere to go but back
      this.back -= dt; const go = v.fwdSpeed > -1.6;
      return { drive: go ? -0.5 : 0, brake: go ? 0 : 0.3, steer: -this.turn, reverse: true, handbrake: false };
    }
    // which way the child is asking for; with nobody steering, along the road or path if there is one close by
    let ask = this.st * 0.7 * Math.min(1, HANDS_FAST / Math.max(1, sp)); this.s = 0;
    if (!inn && Math.abs(this.st) < 0.1 && w.px.length > 3) {
      w.nearestOnPath(v.p[0], v.p[2], this._pi ?? -1, 60); const nd = w.nd, ns = w.ns; if (nd > 40) this._pi = undefined; else this._pi = Math.round(ns / w.meta.pathStep);
      if (nd < 14) { w.pathAt(ns, o); const way = Math.cos(Math.atan2(o.hx, -o.hz) - hd) < 0 ? -1 : 1, at = ns + way * (4 + sp * 1.1); if (at > 0 && at < w.length) { w.pathAt(at, o); ask = Math.max(-0.7, Math.min(0.7, wrap(Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - hd))); } }
    }
    if ((this._lookT -= dt) <= 0) {
      this._lookT = 0.1; let open = inn === 2 ? far : this._clear(hd + ask * 0.8, far), best = ask; this._open = open; this._ease = this.ease;
      if (open < far - 0.8) { let score = open; for (const a of [-1.3, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.3]) { const c = this._clear(hd + a, Math.min(far, open + 30)), q = c - Math.abs(a - ask) * 1.2; if (q > score + 0.5) { score = q; best = a; this._open = c; this._ease = this.ease; } } }
      this._to = best;
      // turning away from something ahead takes room: slow enough to make the turn before it, or to stop
      if (Math.abs(best) > 0.05 && inn !== 2) { const c = Math.max(0, this._clear(hd, Math.min(far, 150)) - v.a - 2); if (c < Math.min(far, 150) - v.a - 3) this._ease = Math.min(this._ease, Math.sqrt(stopping * c * Math.max(2, 0.8 / Math.abs(best)))); }
      if (this._open < v.a + (inn ? 0.45 : 2.2) && sp < 2.5) { this.back = inn ? 1.2 : 2.2; this.turn = best < 0 ? -1 : 1; }
    }
    // indoors on legs the child does the steering, and turns on the spot at a wall: nothing in there can hurt, and the walls slide her along
    if (inn && v.rig.tracks && v.rig.tracks.legs && Math.abs(this.st) > 0.1) { this.back = 0; const c = inn === 2 ? far : this._clear(hd, far) - v.a, want = Math.min(cap, Math.max(1.2, c * 1.6)) * (1 - 0.55 * Math.abs(this.st)), gap = want - v.fwdSpeed; return { drive: one(gap * 0.9), brake: gap < -0.5 ? one(-gap * 0.5) : 0, steer: this.st, reverse: false, handbrake: false }; }
    const err = this._to, lock = v.rig.steer * Math.PI / 180, steer = Math.max(-1, Math.min(1, Math.atan((v.a + v.b) * 2 * Math.sin(err) / (3 + sp * 0.8)) / (lock / (1 + sp * 0.045))));
    const target = Math.min(cap, this._ease, Math.max(1.2, Math.min((this._open - v.a) * (inn ? 2 : 0.75), Math.sqrt(2 * stopping * Math.max(0, this._open - v.a - 2))))) / (1 + Math.abs(err) * 0.6), gap = target - v.fwdSpeed;
    return { drive: Math.min(this.feed, one(gap * 0.9 + Math.max(0, v.pitch) * 1.4 + (sp < 0.4 ? 0.3 + this.stillT * 0.15 : 0))), brake: gap < -0.6 ? one(-gap * 0.4) : 0, steer, reverse: false, handbrake: false };
  }
}
