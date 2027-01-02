// The braking line on a paved road: how fast this rig, on these tyres, in this weather, can be going at each place ahead and still be slow enough
// for every bend after it. guide-line.js draws the line down the road with it: green where the rig's speed is fine, amber where it is only
// just, red and wider where it has to brake. No three.js in here, so tests/brake-line.mjs can drive by it in Node.
const G = 9.81, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const POINTS = 72;                // places along the line
const GRIP = 0.74, TIP = 0.6;            // the share of the tyres' grip, and of the cornering that would lift the inside wheels, that a bend is sized for
const BRAKE = 0.5, LAG = 0.35;           // the share of the grip braking is reckoned on (the pedal goes down further than that), and the seconds before anyone's foot is on it
const HALF = 8, TOP = 150;               // m either side of a place that a bend is measured over, m/s where the road is straight
export const AMBER = 0.94, RED = 1.1;    // the rig's speed as a share of what the place allows: green under the first, all red from the second

export class BrakeLine {
  constructor(world) { this.w = world; this.loop = !!(world.meta.paved && world.meta.paved.loop); this.v = new Float32Array(POINTS); this.s = new Float32Array(POINTS); this.step = 1.5; this.dir = 1; this.n = 0; this._a = {}; this._b = {}; }
  _at(s, o) { const L = this.w.lapL || this.w.length; if (this.loop) s = (s % L + L) % L; return this.w.pathAt(s, o); }
  // Read the road ahead of a rig that is `s` metres along it. The faster it goes the further the line reaches.
  read(veh, s) {
    const a = this._a, b = this._b, sp = Math.abs(veh.fwdSpeed), L = this.w.length; this._at(s, a);
    // a rig that has turned round and is driving back along the road is shown the bends that way
    { const h = veh.heading(), on = Math.sin(h) * a.hx - Math.cos(h) * a.hz; if (this.w.oneWay) this.dir = 1; else if (on < -0.3) this.dir = -1; else if (on > 0.3) this.dir = 1; }
    let mu = 0, m = 0; for (const wh of veh.wheels) if (wh.contact && wh.mu > 0) { mu += wh.mu; m++; } mu = m ? mu / m : this.mu || 0.9; this.mu = this.mu ? this.mu + (mu - this.mu) * 0.3 : mu;
    const lat = Math.min(GRIP * this.mu * G, TIP * veh.halfTrack / Math.max(0.3, veh.cgH) * G), brake = BRAKE * this.mu * G, reach = Math.max(90, sp * sp / (2 * brake) + sp * 2.5 + 40), step = this.step = Math.min(5, reach / POINTS), d = this.dir;
    this.from = s; this.n = POINTS;
    let v = TOP;
    for (let k = POINTS - 1; k >= 0; k--) {
      const at = s + d * (3 + k * step); this.s[k] = at;
      if (!this.loop && (at < 0 || at > L)) { v = this.v[k] = at > L && this.w.halt ? 4 : TOP; continue; }      // (halt: the way ends where you have to stop)
      this._at(at - HALF, a); this._at(at + HALF, b);
      const turn = Math.abs(wrap(Math.atan2(b.hx, b.hz) - Math.atan2(a.hx, a.hz))) / (2 * HALF);
      const grade = d * (this.w.height(b.x, b.z) - this.w.height(a.x, a.z)) / (2 * HALF);
      const slow = brake + G * Math.max(-0.25, Math.min(0.25, grade)), back = Math.sqrt(v * v + 2 * Math.max(1, slow) * step);      // downhill it takes longer to stop
      v = Math.min(TOP, back, turn > 1e-4 ? Math.sqrt(lat / turn) : TOP); this.v[k] = v;
    }
    return this;
  }
  // 0 (fine) to 1 (brake now) for place k, for a rig doing `sp` m/s
  heat(k, sp) { return Math.max(0, Math.min(1, (sp / this.v[k] - AMBER) / (RED - AMBER))); }
  // the slowest the road asks for over the stretch that is up to the driver now, m/s
  least(sp, on = 0) { let v = TOP; for (let k = 0; k < this.n; k++) { const d = 3 + k * this.step - on; if (d < 0) continue; if (d > 4 + sp * LAG) break; v = Math.min(v, this.v[k]); } return v; }
  // how hot the line is over that stretch: from the nose to about LAG seconds on (`on`: metres driven since the road was read)
  now(sp, on = 0) { let h = 0; for (let k = 0; k < this.n; k++) { const d = 3 + k * this.step - on; if (d < 0) continue; if (d > 4 + sp * LAG) break; h = Math.max(h, this.heat(k, sp)); } return h; }
}

// Brake help (a setting, off unless it is asked for): on a paved road the rig comes off the gas and brakes itself for a bend it is too fast for, and
// gives the pedals back as soon as it is not. Only what the driver is not already doing: more brake than this is theirs, and so is everything
// while they are backing up, on the handbrake, or off the road.
const GAS = [0.9, 0.98], PEDAL = [0.98, 1.14], EASE = 4;      // its speed as a share of what the road allows: the gas comes off over the first two, the brake goes on over the second; how fast its feet move (of the travel, per second)
export class BrakeHelp {
  constructor(world) { this.line = new BrakeLine(world); this.w = world; this.s = -1e9; this.foot = 0; this.gas = 1; this.on = false; }
  // What the pedals should do now. `near`: metres off the middle of the road, `half`: half its width there. Returns `inp` itself when there is nothing to add.
  step(dt, inp, veh, s, near, half) {
    const B = this.line, sp = veh.fwdSpeed;
    if (inp.reverse || inp.handbrake || sp < 3 || near > half + 2) { this.foot = 0; this.gas = 1; this.s = -1e9; this.on = false; return inp; }
    if (Math.abs(s - this.s) > 1.5) { B.read(veh, s); this.s = s; }
    const d0 = Math.abs(s - this.s), r = sp / B.least(sp, d0), up = (v, [a, b]) => Math.max(0, Math.min(1, (v - a) / (b - a))), go = (v, to) => v + Math.max(-EASE * dt, Math.min(EASE * dt, to - v));
    this.gas = go(this.gas, 1 - up(r, GAS)); this.foot = go(this.foot, up(r, PEDAL)); this.on = this.gas < 0.98 || this.foot > 0.02;
    return this.on ? Object.assign({}, inp, { drive: Math.min(inp.drive, this.gas), brake: Math.max(inp.brake, this.foot) }) : inp;
  }
}
