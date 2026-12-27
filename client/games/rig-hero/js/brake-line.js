// The braking line on a paved road: how fast this rig, on these tyres, in this weather, can be going at each place ahead and still be slow enough
// for every bend after it. scenery.js (Markers) paints the line down the road with it: green where the rig's speed is fine, amber where it is only
// just, red and wider where it has to brake. No three.js in here, so tests/brake-line.mjs can drive by it in Node.
const G = 9.81, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const POINTS = 72;                // places along the line
const GRIP = 0.74, TIP = 0.6;            // the share of the tyres' grip, and of the cornering that would lift the inside wheels, that a bend is sized for
const BRAKE = 0.5, LAG = 0.35;           // the share of the grip braking is reckoned on (the pedal goes down further than that), and the seconds before anyone's foot is on it
const HALF = 8, TOP = 150;               // m either side of a place that a bend is measured over, m/s where the road is straight
export const AMBER = 0.94, RED = 1.1;    // the rig's speed as a share of what the place allows: green under the first, all red from the second

export class BrakeLine {
  constructor(world) { this.w = world; this.loop = !!(world.meta.paved && world.meta.paved.loop); this.v = new Float32Array(POINTS); this.s = new Float32Array(POINTS); this.step = 1.5; this.dir = 1; this.n = 0; this._a = {}; this._b = {}; }
  _at(s, o) { const L = this.w.length; if (this.loop) s = (s % L + L) % L; return this.w.pathAt(s, o); }
  // Read the road ahead of a rig that is `s` metres along it. The faster it goes the further the line reaches.
  read(veh, s) {
    const a = this._a, b = this._b, sp = Math.abs(veh.fwdSpeed), L = this.w.length; this._at(s, a);
    // a rig that has turned round and is driving back along the road is shown the bends that way
    { const h = veh.heading(), on = Math.sin(h) * a.hx - Math.cos(h) * a.hz; if (on < -0.3) this.dir = -1; else if (on > 0.3) this.dir = 1; }
    let mu = 0, m = 0; for (const wh of veh.wheels) if (wh.contact && wh.mu > 0) { mu += wh.mu; m++; } mu = m ? mu / m : this.mu || 0.9; this.mu = this.mu ? this.mu + (mu - this.mu) * 0.3 : mu;
    const lat = Math.min(GRIP * this.mu * G, TIP * veh.halfTrack / Math.max(0.3, veh.cgH) * G), brake = BRAKE * this.mu * G, reach = Math.max(90, sp * sp / (2 * brake) + sp * 2.5 + 40), step = this.step = Math.min(5, reach / POINTS), d = this.dir;
    this.from = s; this.n = POINTS;
    let v = TOP;
    for (let k = POINTS - 1; k >= 0; k--) {
      const at = s + d * (3 + k * step); this.s[k] = at;
      if (!this.loop && (at < 0 || at > L)) { this.v[k] = TOP; v = TOP; continue; }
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
  // the same for the stretch the driver has to act on: from the nose to about LAG seconds on (`on`: metres driven since the road was read)
  now(sp, on = 0) { let h = 0; for (let k = 0; k < this.n; k++) { const d = 3 + k * this.step - on; if (d < 0) continue; if (d > 4 + sp * LAG) break; h = Math.max(h, this.heat(k, sp)); } return h; }
}
