// Kestrel with Kid controls: what js/kid.js is for a rig on wheels. He walks, climbs, swings and fights on the grown-up's own rules (js/sling.js and
// js/sling-combat.js know nothing of this); this file only presses his buttons for a child.
//  - Nobody touching anything: he strolls along the trail or the street. Go: he runs. A side steers, wherever there is to go: a wall in the way is climbed,
//    and off a roof he drops down and strolls on.
//  - Swing held: up he jumps and swings on, one web and then the other, climbing. Go in the air keeps him swinging at the height he has. Neither: he comes down.
//  - Punch goes to whoever is nearest: he webs across to a car that is out of reach, lands on its roof and punches there. Held, he goes on punching.
//  - Web ties the nearest one up; held close by, he swings it round him and lets go when the button is let go. Burst, Flip (on a roof, Rip) and Jump are his own.
// No three.js in here, so tests/kid-sling.mjs can drive him in Node.
const { sin, cos, atan2, hypot, min, max, PI } = Math, wrap = a => atan2(sin(a), cos(a)), lim = (x, a) => max(-a, min(a, x));
const STROLL = 0.64, TURN = 1.7, TURN_AIR = 1.25;      // how hard the stick is pushed with nobody on Go; rad/s with a side held, on his feet and in the air
const HOLD = 0.95, GAP = 0.14;                            // seconds on a web, and between two
const CLIMB = 0.5, LEVEL = 0.2, SINK = -0.05;          // where he looks (rad): Swing held, Go held, and too high for the webs to reach anything
const HANDS = 1.6;                                        // seconds after a side is let go before he turns back to the way along
const REACH = 4.5, FAR = 48;                              // m: near enough to punch from here, and near enough to web across to
const ZIP = 3, RIDE = 3.5;                                // seconds a tap on Punch goes on trying to get there; and that he stays on a roof with nothing asked of him
const STILL = 5, STUCK = 11;                              // seconds without getting anywhere: a jump, and then he is set down further on
const HOME = { trail: [14, 30], city: [90, 170], free: [170, 300] };      // m from the way: where he starts to be turned back to it, and where he is all but taken there

export class KidSling {
  // opts.line: a city's { world } · opts.free: a place with no trail to keep to · opts.city
  constructor(world, veh, opts = {}) {
    this.w = opts.line ? opts.line.world : world; this.v = veh; this.free = !!opts.free; this.home = HOME[opts.free ? "free" : opts.city ? "city" : "trail"]; this.both = this.free || !!opts.city; this.way = 1;
    this.yaw = veh.heading(); this.why = ""; this.land = false; this.s = 0; this.lo = -1; this.hi = 1; this._o = {}; this.moved(0);
  }
  moved(s) { this.s = s; this.yaw = this.v.heading(); this.hint = -1; this.t = 0; this.hand = 0; this.hands = 0; this.up = false; this.still = 0; this.zip = 0; this.ride = 0; this.beat = 0; this.px = this.v.p[0]; this.py = this.v.p[1]; this.pz = this.v.p[2]; }
  _clear() { return 24; }      // (kid-ui.js asks how far it is clear when it sets a rig down: he can climb)

  // The way along from here: which way to look, and how far off it he is.
  _along(ahead) {
    const w = this.w, { p } = this.v, o = this._o; if (!w.px || w.px.length < 4) return null;
    this.hint = this.hint < 0 || this.both ? w.nearestOnPath(p[0], p[2]) : w.stayOnPath(p[0], p[2], this.hint, 80); const off = w.nd, s = this.s = w.ns;
    if (this.both) { w.pathAt(s, o); const d = Math.abs(wrap(atan2(o.hx, -o.hz) - this.yaw)); if (this.way > 0 ? d > 1.9 : d < 1.2) this.way = -this.way; if (s > w.length - 12 - ahead * 0.3) this.way = -1; else if (s < 12) this.way = 1; }
    w.pathAt(max(0, min(w.length, s + this.way * ahead)), o); return { off, yaw: atan2(o.x - p[0], -(o.z - p[2])) };
  }
  // Who is nearest, ahead of him or close by.
  _prey() {
    const s = this.v.tracks, { p } = this.v; let best = null, top = 1e9;
    for (const c of s.targets || []) { if (c === s.ride || c.rig && c.rig.slinger || c.m && c.m[4] < 0.65) continue; const x = c.p[0] - p[0], z = c.p[2] - p[2], d = hypot(x, c.p[1] - p[1], z); if (d > FAR) continue;
      const k = d * (1 + 0.5 * Math.abs(wrap(atan2(x, -z) - this.yaw))) * (c === this.prey ? 0.75 : 1); if (k < top) { top = k; best = c; } }
    return this.prey = best;
  }

  // dt; inp: steer, drive, brake, as Input.read gives them; ask: { swing, punch, web, burst, jump, flip }, what is held down. Returns inp with `way`, for his feet, and `kid`, his buttons.
  step(dt, inp, held, ask = {}) {
    const { v } = this, s = v.tracks, { p } = v; this.why = ""; const st = lim(inp.steer || 0, 1), go = (inp.drive || 0) > 0.1, stop = inp.brake > 0.1 || inp.handbrake, air = !s.ground && !s.wall && !s.ride && !s.perch;
    const out = Object.assign({}, inp, { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, way: { x: 0, y: 0 } }), u = { yaw: this.yaw, pitch: 0.18, left: 0, right: 0 }; out.kid = u;
    if (held) { this.px = p[0]; this.pz = p[2]; return out; }
    // ---- which way
    const along = this._along(air ? 45 : 9 + v.speed), rate = air ? TURN_AIR : TURN; let pull = 0;
    if (Math.abs(st) > 0.05) { this.yaw = wrap(this.yaw + st * rate * dt); this.hands = HANDS; } else this.hands -= dt;
    if (along) { const q = (along.off - this.home[0]) / (this.home[1] - this.home[0]); pull = max(this.hands <= 0 ? 1 : 0, min(1, max(0, q)) * 1.3); if (pull) this.yaw = wrap(this.yaw + lim(wrap(along.yaw - this.yaw) * 2.4, rate) * pull * dt); }
    u.yaw = this.yaw; u.sprint = go; out.way.y = stop ? 0 : go ? 1 : STROLL;
    // ---- fighting
    const prey = this._prey(), d = prey ? hypot(prey.p[0] - p[0], prey.p[1] - p[1], prey.p[2] - p[2]) : 99, tap = ask.punch && !this.was; this.was = !!ask.punch; this.beat = (this.beat + dt) % 0.5;
    const look = q => ({ yaw: atan2(q.p[0] - p[0], -(q.p[2] - p[2])), pitch: atan2(q.p[1] + 0.6 - p[1], hypot(q.p[0] - p[0], q.p[2] - p[2])) });
    if (tap) { this.zip = ZIP; this.beat = 0; this.hit = s.ride ? "roof" : ""; } this.zip = ask.punch ? max(this.zip, 0.3) : this.zip - dt;
    u.cannon = !!ask.web; u.bomb = !!ask.burst; u.jump = !!ask.jump; u.dodge = !!ask.flip;
    const face = prey && !s.haul ? look(prey) : null; u.fight = face ? Object.assign({}, face) : {};      // (what his hands are turned to; his feet go on the way they were)
    if (s.haul) { const h = s.haul; this.prey = null; let to = null, far = 1e9; for (const c of s.targets) { const q = hypot(c.p[0] - h.p[0], c.p[2] - h.p[2]); if (c !== h && q < far && q < 40) { far = q; to = c; } } u.fight = to ? look(to) : {}; }
    if (this.zip > 0) {
      if (s.ride) { u.melee = this.beat < 0.25; if (s.punch > 0) { if (!ask.punch) this.zip = 0; } }
      else if (d < REACH && s.ground) { u.yaw = face.yaw; u.melee = this.beat < 0.12; out.way.y = 0.4; if (s.punch > 0 && !ask.punch) this.zip = 0; }
      else if (face && !s.web.some(Boolean)) { u.yaw = face.yaw; u.pitch = face.pitch; u.strike = this.beat < 0.3; }
      else if (face) { u.yaw = face.yaw; u.pitch = face.pitch; }
      else if (s.ground) { u.melee = this.beat < 0.12; if (!ask.punch) this.zip = 0; }      // nobody about: a punch at the air
    }
    // ---- on a roof: off again when something else is asked, or after a moment
    if (s.ride) { this.ride += dt; if ((ask.swing || go && !this.goWas) && this.zip <= 0 || this.ride > RIDE && this.zip <= 0 && !ask.flip) u.jump = this.beat < 0.25; if (ask.punch || ask.flip) this.ride = 0; } else this.ride = 0;
    this.goWas = go;
    // ---- swinging
    if (ask.swing) this.up = true; else if (!go || s.ground && !s.web.some(Boolean)) this.up = false;
    const busy = this.zip > 0 || s.haul || ask.jump;
    if (this.up && !busy && !s.ride) {
      out.way.y = 1; u.sprint = true; u.pitch = ask.swing ? CLIMB : LEVEL;
      if (s.ground || s.wall || s.perch) { this.t = 0; u.jump = this.beat < 0.25; if (s.wall) u.pitch = LEVEL; }
      else { this.t += dt; if (this.t > HOLD + GAP) { this.t = 0; this.hand = 1 - this.hand; } if (this.t < HOLD) u[this.hand ? "right" : "left"] = 1; if (this.t > 0.3 && this.t < HOLD && !s.web.some(Boolean)) u.pitch = SINK; }      // nothing up there to hang from: lower down there is
    } else this.t = HOLD;
    // ---- getting nowhere
    const far = hypot(p[0] - this.px, p[1] - this.py, p[2] - this.pz); if (far > 1.5 || stop || busy || s.ride) { this.px = p[0]; this.py = p[1]; this.pz = p[2]; this.still = 0; } else this.still += dt;
    if (this.still > STILL && this.beat < 0.25) { u.jump = true; } if (this.still > STUCK) this.why = "stuck";
    return out;
  }
}

// The space ranger (Meridian): the same way along, and stuck is the same; the rest is his own (js/ranger.js). Nobody touching anything: he strolls on. Go: he runs,
// or flies fast. Up held: he jumps, opens his wings and climbs; let go, he comes down gently wherever he is. Boost is his jetpack's. The laser finds its own aim.
export class KidRanger extends KidSling {
  step(dt, inp, held, ask = {}, rise = false) {
    const { v } = this, s = v.tracks, { p } = v; this.why = ""; const st = lim(inp.steer || 0, 1), go = (inp.drive || 0) > 0.05, stop = inp.brake > 0.1 || inp.handbrake, boost = !!ask.boost;
    const out = Object.assign({}, inp, { way: { x: 0, y: 0 } }), u = { yaw: this.yaw, pitch: 0.18, jump: false, down: false, sprint: false, sink: rise ? 0 : 3 }; out.kid = u;
    if (held) { this.px = p[0]; this.py = p[1]; this.pz = p[2]; return out; }
    const along = this._along(s.fly ? 30 + v.speed : 9 + v.speed), rate = 1.9; let pull = 0;
    if (Math.abs(st) > 0.05) { this.yaw = wrap(this.yaw + st * rate * dt); this.hands = HANDS; } else this.hands -= dt;
    if (along) { const q = (along.off - this.home[0]) / (this.home[1] - this.home[0]); pull = max(this.hands <= 0 ? 1 : 0, min(1, max(0, q)) * 1.3); if (pull) this.yaw = wrap(this.yaw + lim(wrap(along.yaw - this.yaw) * 2.4, rate) * pull * dt); }
    out.way.y = stop ? 0 : go || boost ? 1 : s.fly ? 0.3 : STROLL;      // (in the air a stroll is slow, or he would skim the ground and never land)
    u.yaw = this.yaw; u.sprint = boost; u.jump = rise;
    const far = hypot(p[0] - this.px, p[1] - this.py, p[2] - this.pz); if (far > 1.5 || stop || rise) { this.px = p[0]; this.py = p[1]; this.pz = p[2]; this.still = 0; } else this.still += dt;
    this.over = (this.over || 0) - dt; if (this.still > 2.5 && !(this.over > -4)) this.over = 1.4; if (this.over > 0) { u.jump = true; u.sink = 0; }      // a wall or a rock in the way: up and over it
    if (this.still > STUCK) this.why = "stuck"; return out;
  }
}
