// The gearbox behind the tachometer and the engine note. It moves nothing: the driving model (physics.js) works out
// force from torque, power and range on its own. This only answers "what revs would this engine be turning right now",
// so that the note rises through a gear, drops at the change, and comes back up on the way down through the box.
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
//   brake  revs it holds above when braking   slip   how far the throttle alone lifts the revs when pulling away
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
  "grave-digger": ["auto", 2], "batpod": ["seq", 6]
};
export function boxOf(rig, eng) {
  if (!eng || eng.lay === "ev") return { kind: "ev", n: 1, step: 1 };
  let [kind, n] = BOX[rig.id] || ["auto", 8];
  if (eng.swap === "cosworth-v10") { kind = "seq"; n = 7; }      // the F1 engine brings its own box
  return { kind, n, step: n <= 5 ? 1.5 : n <= 8 ? 4 / 3 : 1.25 };
}

export class Gearbox {
  constructor(rig, eng) {
    const b = boxOf(rig, eng); this.kind = b.kind; this.gears = b.n; this.ratio = b.step; this.K = BOX_KIND[b.kind] || null;
    this.idle = eng && eng.idle ? eng.idle : 700; this.red = eng && eng.red ? eng.red : 6000;
    // how quickly the revs can move: a race engine has almost no flywheel, a diesel a heavy one
    this.rate = !eng ? 8 : eng.fuel === "diesel" ? 5 : this.red > 7400 ? 14 : 9;
    this.g = 1; this.x = this.idle / this.red; this.shiftT = 0; this.shiftLen = 0; this.from = 0; this.hold = 0;
    this.n = 0; this.dir = 0; this.noUp = 0;      // n counts changes (the sound watches it), dir is the last one: +1 up, -1 down
  }
  // v: speed of the driven wheels (m/s). top: speed at the redline in top gear. thr, brake 0..1. spin: wheelspin (m/s).
  // Returns the revs as 0..1 of the way from idle to redline.
  step(v, top, thr, brake, spin, h) {
    const i0 = this.idle / this.red;
    if (!this.K) { this.x += (Math.min(1, v / top) - this.x) * Math.min(1, 12 * h); return this.x; }      // electric: one gear, revs are road speed
    const K = this.K, N = this.gears, st = this.ratio, at = g => v / (top / Math.pow(st, N - g));
    if (this.hold > 0) this.hold -= h; if (this.noUp > 0) this.noUp -= h;
    if (this.shiftT <= 0 && this.hold <= 0) {
      const x = at(this.g), up = Math.min(0.97, K.up[0] + K.up[1] * thr);
      // down when a lower gear would still sit under the change-up point with room to spare; under braking, sooner
      const down = Math.max(up / st * 0.72, brake > 0.2 && thr < 0.1 ? K.brake : 0);
      let dir = 0;
      // no changing up while braking or just after changing down, unless the engine is about to run out of revs
      if (this.g < N && (x > 0.97 || (x > up && brake < 0.1 && this.noUp <= 0))) dir = 1;
      else if (this.g > 1 && x < down && x * st < 0.95) dir = -1;
      if (dir < 0) this.noUp = 1.6;
      if (dir) { this.from = this.x; this.g += dir; this.dir = dir; this.n++; this.shiftLen = this.shiftT = K.t * (dir > 0 ? 1 : 0.8); this.hold = this.shiftT + (dir > 0 ? 0.3 : 0.16); }
    }
    let x = at(this.g);
    // pulling away: the converter or clutch lets the engine run ahead of the road
    const slip = i0 + thr * K.slip * (1 - Math.min(1, x / 0.4));
    x = Math.min(1.02, Math.max(x, slip, i0) + Math.min(0.3, spin * 0.04));
    if (this.shiftT > 0) {
      // the change itself: the revs slide from where they were to where the new gear puts them
      this.shiftT -= h; const s = Math.max(0, Math.min(1, 1 - this.shiftT / this.shiftLen)), e = s * s * (3 - 2 * s);
      this.x = this.from + (x - this.from) * e;
    } else this.x += (x - this.x) * Math.min(1, this.rate * h);
    return Math.max(0, Math.min(1, (this.x - i0) / (1 - i0)));
  }
}
