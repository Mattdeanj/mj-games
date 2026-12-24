// The gearbox. It answers "what revs is this engine turning right now", for the tachometer, the engine note, and the
// push: the driving model (physics.js) takes the engine's torque and power at those revs from its curve
// (powertrain.js). So the rig pulls harder as the revs climb toward the power peak, sags when a change drops them, is
// weak when caught in a tall gear until it kicks down, and loses drive for a moment in a hard change.
//
// Gears are spaced by a fixed ratio, so every change moves the note by the same musical interval, as a real close
// gearbox does: boxes with up to five gears step a fifth (3:2), six to eight a fourth (4:3), nine and ten a major
// third (5:4). Top gear reaches the redline at the rig's top speed (or the low-range limit in 4L).
// When it changes depends on the right foot, as a driver or an automatic would: early and quiet on a light throttle,
// at the redline flat out, back down a gear or three when the throttle goes wide (kickdown), and down through the box
// under braking so the revs stay up, the way a car is driven into a corner.
// Pulling away, the converter or clutch slips: the revs follow the throttle until the road speed catches up.
//
// kind: "auto" torque-converter automatic, "manual" a clutch and a lever, "dct" twin-clutch, "seq" a race dog box.
//   t      seconds a change takes            up     revs (share of redline) it changes up at: up[0] + up[1] * throttle
//   brake  revs it holds above when braking   slip   (not used now: pulling away follows the engine's own launch revs)
export const BOX_KIND = {
  auto:   { t: 0.26, up: [0.32, 0.64], brake: 0.3, slip: 0.3 },
  manual: { t: 0.3, up: [0.4, 0.56], brake: 0.4, slip: 0.24 },
  dct:    { t: 0.09, up: [0.4, 0.57], brake: 0.52, slip: 0.2 },
  seq:    { t: 0.05, up: [0.55, 0.43], brake: 0.6, slip: 0.2 }
};
// What each rig has, as built (from memory of the makers' specifications). A rig not listed gets an eight-speed automatic.
const BOX = {
  "willys-mb": ["manual", 3], "toyota-fj40": ["manual", 4], "chevy-k5": ["auto", 3], "defender-classic": ["manual", 5], "toyota-older": ["auto", 4], "humvee": ["auto", 4],
  "jeep-wrangler-jl": ["auto", 8], "ford-bronco": ["auto", 10], "toyota-trd-pro": ["auto", 8], "lexus-gx": ["auto", 10], "suzuki-jimny": ["manual", 5], "mercedes-g-class": ["auto", 9],
  "defender-new": ["auto", 8], "ineos-grenadier": ["auto", 8], "tumbler": ["auto", 4], "aston-db5": ["manual", 5], "unimog": ["manual", 8], "dune-buggy": ["manual", 4],
  "audi-quattro-s1": ["manual", 6], "lancia-delta-s4": ["manual", 5], "red-bull-rb1": ["seq", 7], "porsche-gt3-rs": ["dct", 7], "corvette-zr1x": ["dct", 8], "delorean": ["manual", 5],
  "grave-digger": ["auto", 2], "batpod": ["seq", 6], "ford-ranger-raptor": ["auto", 10], "ford-f150-raptor-r": ["auto", 10]
};
export function boxOf(rig, eng) {
  if (!eng || eng.lay === "ev") return { kind: "ev", n: 1, step: 1 };
  const [kind, n] = eng.box || BOX[rig.id] || ["auto", 8];      // a swapped engine brings its own box (SWAPS in rigs.js)
  return { kind, n, step: n <= 5 ? 1.5 : n <= 8 ? 4 / 3 : 1.25 };
}

export class Gearbox {
  constructor(rig, eng, curve) {
    const b = boxOf(rig, eng); this.kind = b.kind; this.gears = b.n; this.ratio = b.step; this.K = BOX_KIND[b.kind] || null;
    this.idle = eng && eng.idle ? eng.idle : 700; this.red = eng && eng.red ? eng.red : 6000;
    // how quickly the revs can move: a race engine has almost no flywheel, a diesel a heavy one
    this.rate = !eng ? 8 : eng.fuel === "diesel" ? 5 : this.red > 7400 ? 14 : 9;
    this.g = 1; this.x = this.idle / this.red; this.shiftT = 0; this.shiftLen = 0; this.from = 0; this.hold = 0;
    this.n = 0; this.dir = 0; this.noUp = 0; this.hard = 0;
    // manual mode (the shifter on screen, shifter.js): the box changes only when the driver does. rev is reverse gear.
    // gate: in manual mode this box is worked as a clutch-and-lever manual with an H gate, whatever it is as built
    // (Matt: "most of the rigs to have the H pattern gate ... the F1 is okay not to have it"). Race sequential boxes keep their lever.
    this.gate = this.kind !== "seq" && this.kind !== "ev";
    this.manual = false; this.rev = false; this._v = 0; this._top = 50; this.refused = 0;
    // the revs the engine is held at to pull away: a converter's stall speed, or where a driver slips the clutch (just under peak torque)
    const i0 = this.idle / this.red; this.xL = this.kind === "auto" || !curve || curve.ev ? i0 + 0.3 : Math.max(i0 + 0.2, Math.min(0.6, curve.xT * 0.85));      // n counts changes (the sound watches it), dir is the last one: +1 up, -1 down
  }
  // v: speed of the driven wheels (m/s). top: speed at the redline in top gear. thr, brake 0..1. spin: wheelspin (m/s).
  // Returns the revs as 0..1 of the way from idle to redline.
  // load: how hard the engine is being worked (0..1), whoever is asking: it kicks down and revs up for a climb at the
  // crawl pace as it would for a foot on the floor. low: low range, where the box holds its gears longer.
  step(v, top, thr, brake, spin, h, load, low) {
    thr = Math.max(thr, Math.min(1, load || 0));
    const i0 = this.idle / this.red;
    if (!this.K) { this.x += (Math.min(1, v / top) - this.x) * Math.min(1, 12 * h); return this.x; }      // electric: one gear, revs are road speed
    const K = this.K, N = this.gears, st = this.ratio, at = g => v / (top / Math.pow(st, N - g));
    if (this.hold > 0) this.hold -= h; if (this.noUp > 0) this.noUp -= h;
    this._v = v; this._top = top; this._thr = thr; const own = this.manual;
    if (own && this.rev && this.g !== 1) this.g = 1;      // reverse is its own gear, about as short as first
    if (this.shiftT <= 0 && this.hold <= 0 && !own) {
      const x = at(this.g), up0 = low ? Math.max(0.5, K.up[0]) : K.up[0], up = Math.min(0.97, up0 + (0.96 - up0) * thr);
      // down when a lower gear would still sit under the change-up point with room to spare; under braking, sooner
      const down = Math.max(up / st * 0.72, brake > 0.2 && thr < 0.1 ? K.brake : 0);
      let dir = 0;
      // no changing up while braking or just after changing down, unless the engine is about to run out of revs
      if (this.g < N && (x > 0.97 || (x > up && brake < 0.1 && this.noUp <= 0))) dir = 1;
      else if (this.g > 1 && x < down && x * st < 0.95) dir = -1;
      if (dir < 0) this.noUp = 1.6;
      if (dir) { this.hard = dir > 0 && thr > 0.5 && v > 4 ? this.kind : 0; this.from = this.x; this.g += dir; this.dir = dir; this.n++; this.shiftLen = this.shiftT = K.t * (dir > 0 ? 1 : 0.8); this.hold = this.shiftT + (dir > 0 ? 0.3 : 0.16); }
    }
    // neutral (manual mode): the engine is free, the revs follow the right foot
    if (this.g === 0) { this.shiftT = 0; this.x += (i0 + thr * (0.96 - i0) - this.x) * Math.min(1, this.rate * 0.6 * h); return Math.max(0, Math.min(1, (this.x - i0) / (1 - i0))); }
    let x = at(this.g);
    // pulling away: the converter or clutch lets the engine run ahead of the road
    // (in manual mode only first gear is slipped like that: in a taller gear the clutch just keeps the engine from
    // stalling, so the revs sit low and the engine bogs until the driver changes down)
    const slip = own && this.g > 1 ? i0 : i0 + thr * (this.xL - i0) * (1 - Math.min(1, x / (this.xL + 0.05)));
    x = Math.min(1.02, Math.max(x, slip, i0) + Math.min(0.3, spin * 0.04));
    if (this.shiftT > 0) {
      // the change itself: the revs slide from where they were to where the new gear puts them
      this.shiftT -= h; const s = Math.max(0, Math.min(1, 1 - this.shiftT / this.shiftLen)), e = s * s * (3 - 2 * s);
      this.x = this.from + (x - this.from) * e;
    } else this.x += (x - this.x) * Math.min(1, this.rate * h);
    return Math.max(0, Math.min(1, (this.x - i0) / (1 - i0)));
  }
  // The driver's lever, in manual mode: go to gear g (shiftTo) or one up or down (shiftBy). The clutch works itself.
  // A change down that would spin the engine past its redline is refused, as a gate lockout or the box's computer
  // would refuse it. Gear 0 is neutral. A change up with the throttle down cuts the drive for the length of the change (the
  // driver's lift), and a change down slides the revs up to meet the lower gear (the blip, which engine-sound.js voices),
  // so with the clutch working itself every change is smooth. Returns true when the change was made.
  shiftTo(g) {
    if (!this.K || !this.manual) return false;
    g = Math.max(0, Math.min(this.gears, Math.round(g))); if (g === this.g) return true;
    if (g === 0) { this.g = 0; this.hard = 0; this.shiftT = 0; return true; }      // neutral: always there, the engine just lets go
    const x = this._v / (this._top / Math.pow(this.ratio, this.gears - g));
    if ((g < this.g || !this.g) && x > 1.04) { this.refused++; return false; }
    // out of neutral counts as a change down when the engine has to be spun up to meet the road (the blip)
    const dir = this.g ? (g > this.g ? 1 : -1) : x > this.x ? -1 : 1;
    this.hard = dir > 0 && (this._thr || 0) > 0.5 && this._v > 4 ? this.feel : 0;
    this.from = this.x; this.g = g; this.dir = dir; this.n++; this.shiftLen = this.shiftT = (BOX_KIND[this.feel] || this.K).t * (dir > 0 ? 1 : 0.8); this.hold = this.shiftT;
    return true;
  }
  // what the box behaves and sounds like right now: a manual while the driver has the gate
  get feel() { return this.manual && this.gate ? "manual" : this.kind; }
  get neutral() { return this.manual && this.g === 0 && !this.rev; }
  shiftBy(d) { return this.shiftTo(this.g + d); }
  // What the engine can give right now in this gear at wheel speed v, for the driving model: torque as a share of the
  // peak (out[0]), power as a share of the peak (out[1]), and how much of the drive is getting through (out[2]).
  pull(curve, v, top, out, low) {
    if (!this.K || curve.ev) { out[0] = 1; out[1] = 1; out[2] = 1; return out; }
    const xg = v / (top / Math.pow(this.ratio, this.gears - this.g)), i0 = this.idle / this.red;
    // pulling away the engine is held at its launch revs, and the converter (or a slipped clutch) makes up the torque
    // an engine lacks down there: deep in the gear the full first-gear figure is there, as the rig's numbers say
    const away = 1 - Math.min(1, xg / (this.xL + 0.05)), x = Math.min(1.02, Math.max(xg, i0 + (this.xL - i0) * away)), t = curve.tn(x);
    // (In low range the gears are so short that the engine is always on its torque and its power: the full figures, exactly as
    // the crawl was set up. The hardest obstacles are tuned to within a few percent of what a stock rig can do.)
    out[0] = low ? 1 : t + (1 - t) * (1 - Math.min(1, xg / 0.4)); out[1] = Math.max(curve.pn(x), low ? 1 : 0.05);
    // a hard change up: a manual has the clutch in, a race box cuts the spark, an automatic and a twin-clutch ease it
    if (this.manual && this.g === 0 && !this.rev) { out[0] = out[1] = 0.001; out[2] = 0; return out; }
    if (this.manual) {
      // Manual mode. At the redline the limiter holds the rig at that speed until the driver changes up. In a gear above
      // first the engine gets no help from a slipped clutch: it gives what its curve has at those revs, through a
      // ratio that much taller than first, so a tall gear at low speed bogs.
      if (this.g > 1) { const xb = Math.max(xg, i0); out[0] = curve.tn(xb) / Math.pow(this.ratio, this.g - 1); out[1] = Math.max(curve.pn(xb), 0.02); }
      out[2] = (this.shiftT > 0 && this.hard ? (this.hard === "manual" ? 0 : this.hard === "seq" ? 0.3 : this.hard === "dct" ? 0.9 : 0.7) : 1) * Math.max(0, Math.min(1, (1.015 - xg) / 0.02));
      return out;
    }
    out[2] = this.shiftT > 0 && this.hard ? (this.hard === "manual" ? 0 : this.hard === "seq" ? 0.3 : this.hard === "dct" ? 0.9 : 0.7) : 1;
    return out;
  }
}
