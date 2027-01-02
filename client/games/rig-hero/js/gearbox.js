// The gearbox. It answers "what revs is this engine turning right now", for the tachometer, the engine note, and the
// push: the driving model (physics.js) takes the engine's torque and power at those revs from its curve
// (powertrain.js). So the rig pulls harder as the revs climb toward the power peak, sags when a change drops them, is
// weak when caught in a tall gear until it kicks down, and loses drive for a moment in a hard change.
//
// Each rig has its own gearbox's real ratios (Matt: "let's go ahead and do each car's real ratios ... if you can't find
// it, just do what makes sense for that type of car"). They are from memory of the makers' and gearbox builders'
// figures, and estimated where marked. One gear, the reference, reaches the redline at the rig's top speed (or the
// low-range limit in 4L): the direct gear on a truck with overdrives above it, top gear on a sports or race car.
// A box with no ratios listed gets evenly spaced ones: a fifth apart (3:2) up to five gears, a fourth (4:3) for six
// to eight, a major third (5:4) for nine and ten.
// (2026-12-28) The reference gear's redline speed now comes from the real axle and tyre where they are known (redlineSpeed in tuning.js).
// When it changes depends on the right foot, as a driver or an automatic would: early and quiet on a light throttle,
// at the redline flat out, back down a gear or three when the throttle goes wide (kickdown), and down through the box
// under braking so the revs stay up, the way a car is driven into a corner.
// Pulling away, the converter or clutch slips: the revs follow the throttle until the road speed catches up.
//
// kind: "auto" torque-converter automatic, "manual" a clutch and a lever, "dct" twin-clutch, "seq" a race dog box.
//   t      seconds a change takes            up     revs (share of redline) it changes up at: up[0] + up[1] * throttle
//   brake  revs it holds above when braking   slip   (not used now: pulling away follows the engine's own launch revs)
import { biteOf } from "./bite.js";
export const BOX_KIND = {
  auto:   { t: 0.26, up: [0.32, 0.64], brake: 0.3, slip: 0.3 },
  manual: { t: 0.3, up: [0.4, 0.56], brake: 0.4, slip: 0.24 },
  dct:    { t: 0.09, up: [0.4, 0.57], brake: 0.52, slip: 0.2 },
  seq:    { t: 0.05, up: [0.55, 0.43], brake: 0.6, slip: 0.2 }
};
// What each rig has, as built: kind, gears, the ratios first to top, and (when it is not the gear nearest 1:1) the
// reference gear that reaches the redline at top speed. A rig not listed gets a ZF eight-speed automatic.
const ZF8 = [4.714, 3.143, 2.106, 1.667, 1.285, 1, 0.839, 0.667], F10 = [4.714, 2.997, 2.149, 1.769, 1.521, 1.275, 1, 0.853, 0.689, 0.636];
const F1 = [2.85, 2.23, 1.83, 1.55, 1.35, 1.2, 1.09];      // estimated: a close seven-speed
const BOX = {
  "willys-mb": ["manual", 3, [2.665, 1.564, 1]],                                   // Warner T-84
  "toyota-fj40": ["manual", 4, [3.555, 2.292, 1.41, 1]],                           // H42
  "chevy-k5": ["auto", 3, [2.52, 1.52, 1]],                                        // TH350
  "hitch": ["auto", 3, [2.48, 1.48, 1]],                                           // estimated: a heavy three-speed automatic
  "defender-classic": ["manual", 5, [3.321, 2.132, 1.397, 1, 0.77]],               // R380
  "toyota-older": ["auto", 4, [2.804, 1.531, 1, 0.705]],                           // A340
  "humvee": ["auto", 4, [2.48, 1.48, 1, 0.75]],                                    // 4L80-E
  "jeep-wrangler-jl": ["auto", 8, ZF8], "defender-new": ["auto", 8, ZF8],          // ZF 8HP
  "ineos-grenadier": ["auto", 8, [5, 3.2, 2.143, 1.72, 1.314, 1, 0.822, 0.64]],    // ZF 8HP51
  "ford-bronco": ["auto", 10, F10], "ford-ranger-raptor": ["auto", 10, F10], "ford-f150-raptor-r": ["auto", 10, [4.69, 2.98, 2.14, 1.76, 1.52, 1.27, 1, 0.85, 0.69, 0.63]],
  "toyota-trd-pro": ["auto", 8, [4.596, 2.724, 1.863, 1.464, 1.231, 1, 0.824, 0.685]],
  "lexus-gx": ["auto", 10, [4.923, 3.153, 2.349, 1.879, 1.462, 1.193, 1, 0.792, 0.64, 0.598]],
  "suzuki-jimny": ["manual", 5, [4.425, 2.304, 1.674, 1.19, 1]],
  "mercedes-g-class": ["auto", 9, [5.35, 3.24, 2.25, 1.64, 1.21, 1, 0.87, 0.72, 0.6]],      // 9G-Tronic
  "tumbler": ["auto", 4, [2.48, 1.48, 1, 0.75]],                                   // a film car: a heavy truck automatic
  "aston-db5": ["manual", 5, [2.73, 1.76, 1.23, 1, 0.83], 5],                      // ZF S5-325
  "unimog": ["manual", 8, [9.57, 6.635, 4.375, 3.219, 2.188, 1.517, 1, 0.736], 7, 3],    // UG 100; it pulls away in third on a road, the two below are for the field
  "dune-buggy": ["manual", 4, [3.8, 2.06, 1.26, 0.89], 4],                         // Beetle transaxle
  "audi-quattro-s1": ["manual", 6, [3.5, 2.25, 1.68, 1.32, 1.07, 0.89], 6],        // estimated: a close rally six-speed
  "lancia-delta-s4": ["manual", 5, [2.92, 1.94, 1.44, 1.13, 0.92], 5],             // estimated: a close rally five-speed
  "red-bull-rb1": ["seq", 7, F1, 7],
  "porsche-gt3-rs": ["dct", 7, [3.75, 2.38, 1.72, 1.34, 1.11, 0.96, 0.84], 7],     // PDK
  "corvette-zr1x": ["dct", 8, [2.91, 1.76, 1.22, 0.88, 0.65, 0.51, 0.4, 0.33], 7], // Tremec TR-9080
  "delorean": ["manual", 5, [3.36, 2.06, 1.38, 1.06, 0.82], 5],
  "cherry-bomb": ["manual", 4, [2.64, 1.75, 1.33, 1], 4],                         // estimated: a stock-car four-speed
  "toyota-supra-mk4": ["manual", 6, [3.827, 2.36, 1.685, 1.312, 1, 0.793]],        // Getrag V160
  "grave-digger": ["auto", 2, [1.8, 1]],                                           // two-speed, as monster trucks run
  "m1-abrams": ["auto", 4, [5.877, 3.021, 1.891, 1.278], 4],                      // Allison X1100-3B
  bulldozer: ["auto", 3, [3.2, 1.8, 1]], excavator: ["auto", 1, [1]],                // three speeds through a torque converter; hydraulic motors
  "apache": ["auto", 1, [1]],                                                      // the rotor turns at one speed
  "coppersmith": ["auto", 10, [7.2, 5.1, 3.8, 2.85, 2.15, 1.65, 1.28, 1, 0.8, 0.66]],      // a heavy truck's ten-speed automatic, closer than a real one
  "ibex-walker": ["auto", 1, [1]],                                                 // no gears: pumps and rams
  "utahraptor": ["auto", 1, [1]], "hippo": ["auto", 1, [1]], "crocodile": ["auto", 1, [1]], "princess": ["auto", 1, [1]], "cowboy": ["auto", 1, [1]], "tamarack": ["auto", 1, [1]], "caldera": ["auto", 1, [1]], "undertow": ["auto", 1, [1]], "t-rex": ["auto", 1, [1]],
  "batpod": ["seq", 6, [2.6, 1.9, 1.5, 1.25, 1.1, 1], 6]                           // estimated: a motorcycle box
};
BOX["chevy-c10"] = BOX["jeep-wrangler-jl"];
export function boxOf(rig, eng) {
  if (!eng || eng.lay === "ev") return { kind: "ev", n: 1, step: 1, r: [1], ref: 1, lo: 1 };
  const [kind, n, rr, rf, lo = 1] = eng.box || BOX[rig.id] || ["auto", 8, ZF8];      // a swapped engine brings its own box (SWAPS in rigs.js)
  const step = n <= 5 ? 1.5 : n <= 8 ? 4 / 3 : 1.25;
  let r = rr && rr.length === n ? rr : null, ref = rf || 0;
  if (!r) { r = []; for (let g = 1; g <= n; g++) r.push(Math.pow(step, n - g)); ref = n; }
  // the reference gear: the last one that is not an overdrive
  if (!ref) { ref = 1; for (let g = 1; g <= n; g++) if (r[g - 1] >= 0.95) ref = g; }
  return { kind, n, step, r, ref, lo };      // lo: the gear it pulls away in, in high range
}

// s it remembers how hard it was being driven after a lift, how quickly that then fades (share of the pedal a second), and the
// road speed this starts at (m/s)
// Loose ground (Matt: "does it shift too early on loose Ground?"). The box reads the driven wheels, so tyres spinning in sand or mud
// ran it up to third at a walking pace. While they turn more than SPIN_OVER (m/s, and a share of the road speed) past the rig itself,
// it now stays in the gear it has, on the rev limiter if need be, until the road speed reaches SPIN_ROAD of the change-up point.
// (On pavement too: floored from a stop, a big engine was in second at 4 mph and back in first at 12. Not with one side on the grass, `split`:
// there the tyres on the road can use the next gear.)
// SOFT_UP: the least revs it changes up at on loose ground, in low range and in the Sand, Mud and Slippery modes.
const SPIN_OVER = [1, 0.25], SPIN_ROAD = 0.8, SOFT_UP = [0.6, 0.55];
// UP_FOOT: how soon a deeper foot makes it hold a gear longer in high range (1: in step with the pedal). Under 1, a foot that is most of
// the way down is let build most of the revs, as a driver who is pressing on wants, and only a light one changes early.
// LOCKED: how quickly the needle follows the road (a second) once nothing is slipping.
// STALL: pulling away in high range the converter (or a slipped clutch) holds the engine near its launch revs until the road has almost caught
// up, and then they climb together. At 1 the revs sagged toward idle first, as they still do in low range, where the obstacles are graded.
// KICK: floored on pavement it takes the lower gear if that still leaves this much of the revs to use (0.72 otherwise).
const KICK = 0.84, UP_FOOT = 0.75, LOCKED = 20, STALL = 4;
// UP_LAST: floored on pavement, an engine that makes its power at the top (from PEAK_LATE of the redline up) is run out to this share of
// the redline before the change, just short of the limiter. The rest change at 0.96: past their peak more revs only cost speed.
// CLIMB_*: the power the next gear up must have over what the hill takes, the margin under which it looks for a lower one, the most revs
// that one may start at, and how long (s) the foot must have been down: what the hill takes is judged over half a second.
const CLIMB_WAIT = 0.6, CLIMB_UP = 1.12, CLIMB_DOWN = 1.04, CLIMB_X = 0.92;
const UP_LAST = 0.985, PEAK_LATE = 0.88;
const FOOT_HOLD = 1, FOOT_FALL = 0.35, HOLD_FROM = 5;
export class Gearbox {
  constructor(rig, eng, curve) {
    const b = boxOf(rig, eng); this.kind = b.kind; this.gears = b.n; this.r = b.r; this.ref = b.ref; this.lo = b.lo; this.rr = b.r[b.ref - 1]; this.K = BOX_KIND[b.kind] || null;
    this.idle = eng && eng.idle ? eng.idle : 700; this.red = eng && eng.red ? eng.red : 6000;
    // how quickly the revs can move: a race engine has almost no flywheel, a diesel a heavy one
    this.rate = !eng ? 8 : eng.fuel === "diesel" ? 5 : this.red > 7400 ? 14 : 9;
    this.g = 1; this.x = this.idle / this.red; this.shiftT = 0; this.shiftLen = 0; this.from = 0; this.hold = 0;
    this.n = 0; this.dir = 0; this.noUp = 0; this.hard = 0; this.foot = 0; this.footT = 0; this.plain = false;      // n counts changes (the sound watches it), dir is the last one: +1 up, -1 down
    // gate: in manual mode this box is worked as a clutch-and-lever manual with an H gate, whatever it is as built
    // (Matt: "most of the rigs to have the H pattern gate ... the F1 is okay not to have it"). Race sequential boxes keep their lever.
    this.gate = this.kind !== "seq" && this.kind !== "ev";
    // manual mode (the shifter on screen, shifter.js): the box changes only when the driver does. Gear 0 is neutral
    // and -1 reverse. rev: going backwards (in manual mode that is the gear; otherwise the driving model says so).
    // over: how far past the redline a change down has put the engine (0..1): the driving model brakes the rig with it.
    // clutch (a steering wheel's third pedal, rim-drive.js): e is how much of it is gripping, real that changes need it and the engine can stall, dump what the
    // flywheel still has to give after it was let out at high revs
    this.e = 1; this.real = false; this.dump = 0; this.full = { gears: b.n, r: b.r, lo: b.lo };
    this.manual = false; this.rev = false; this._v = 0; this._top = 50; this.refused = 0; this.over = 0;
    // the revs the engine is held at to pull away: a converter's stall speed, or where a driver slips the clutch (just under peak torque)
    const i0 = this.idle / this.red; this.xL = this.kind === "auto" || !curve || curve.ev ? i0 + 0.3 : Math.max(i0 + 0.2, Math.min(0.6, curve.xT * 0.85));
    this.loose = false; this.split = false; this.road = 0; this.soft = false; this.held = false;      // set by the driving model: off the pavement, the rig's own speed (m/s), a loose-ground mode picked. held: keeping a gear because the tyres are spinning
    this.upMost = curve && !curve.ev && curve.xP >= PEAK_LATE ? UP_LAST : 0.96;
    this.cv = curve && !curve.ev ? curve : null; this.need = 0;      // need: the share of its peak power that would hold the speed it has (set by the driving model; 0: not known)
    this.lc = false; this.xLC = this.kind === "auto" || !curve || curve.ev ? this.xL : Math.max(this.xL, Math.min(0.85, curve.xT));      // launch control's revs: where the torque peaks
  }
  // the ratio of gear g (reverse is about as short as first), and the road speed that puts it on the redline
  rat(g) { return this.r[Math.max(1, Math.min(this.gears, g)) - 1]; }
  vr(g, top) { return top * this.rr / this.rat(g); }
  // A lever with n gears on a box with more (a G920's has six, a Jeep's automatic eight): it gets n of the box's own ratios, first and top among them and the
  // rest as evenly spaced as they come. 0: all of them again.
  fit(n) {
    const F = this.full, was = this.gears, at = this.g > 0 ? this.rat(this.g) : 0; let pick = F.r.map((_, i) => i);
    if (n > 1 && F.gears > n) { pick = [0]; for (let s = 1; s < n; s++) { const t = F.r[0] * Math.pow(F.r[F.gears - 1] / F.r[0], s / (n - 1)); let b = pick[s - 1] + 1; for (let i = b; i <= F.gears - n + s; i++) if (Math.abs(Math.log(F.r[i] / t)) < Math.abs(Math.log(F.r[b] / t))) b = i; pick.push(b); } }
    this.r = pick.map(i => F.r[i]); this.gears = this.r.length; this.lo = pick.findIndex(i => i + 1 >= F.lo) + 1;
    if (at && this.gears !== was) { let b = 0; this.r.forEach((q, i) => { if (Math.abs(Math.log(q / at)) < Math.abs(Math.log(this.r[b] / at))) b = i; }); this.g = b + 1; }
    return this.gears !== was;
  }
  // The clutch pedal, 0 up to 1 down.
  press(t) { const e = this.manual && this.gate ? biteOf(t) : 1; if (e > this.e && this.g && this._top) this.dump = Math.max(this.dump, Math.min(0.6, this.x - Math.abs(this._v) / this.vr(this.g, this._top))); this.e = e; }
  // v: speed of the driven wheels (m/s). top: speed at the redline in the reference gear. thr, brake 0..1. spin: wheelspin (m/s).
  // Returns the revs as 0..1 of the way from idle to redline.
  // load: how hard the engine is being worked (0..1), whoever is asking: it kicks down and revs up for a climb at the
  // crawl pace as it would for a foot on the floor. low: low range, where the box holds its gears longer.
  step(v, top, thr, brake, spin, h, load, low) {
    thr = Math.max(thr, Math.min(1, load || 0));
    const i0 = this.idle / this.red;
    if (!this.K) { this.x += (Math.min(1, v / top) - this.x) * Math.min(1, 12 * h); return this.x; }      // electric: one gear, revs are road speed
    const K = this.K, N = this.gears, at = g => v / this.vr(g, top);
    this.held = !this.manual && !this.backing && (this.loose || !low && !this.split) && this.g >= 1 && v - this.road > SPIN_OVER[0] + SPIN_OVER[1] * this.road && this.road / this.vr(this.g, top) < SPIN_ROAD * thr;
    this.floorT = thr > 0.9 ? (this.floorT || 0) + h : 0;
    if (this.hold > 0) this.hold -= h; if (this.noUp > 0) this.noUp -= h;
    this._v = v; this._top = top; this._thr = thr; const own = this.manual;
    // how it is being driven: up with the foot at once, down again only after a while off it
    // (not in low range or at a crawl: there it answers the foot at once, and the trail obstacles are graded on that; nor
    // with the aids off, `plain`, where a slide is held with the pedal)
    if (low || this.plain || v - spin < HOLD_FROM || thr >= this.foot) { this.foot = thr; this.footT = FOOT_HOLD; } else if ((this.footT -= h) <= 0) this.foot = Math.max(thr, this.foot - FOOT_FALL * h);
    if (own) this.rev = this.g < 0;
    if (this.backing && !own) { this.g = low ? 1 : this.lo; this.shiftT = 0; }      // there is one reverse gear, about as short as the one it pulls away in
    else if (this.shiftT <= 0 && this.hold <= 0 && !own) {
      if (this.g < (low ? 1 : this.lo)) this.g = low ? 1 : this.lo;
      const x = at(this.g), up0 = Math.max(K.up[0], low ? this.loose ? SOFT_UP[0] : 0.5 : 0, this.loose && this.soft ? SOFT_UP[1] : 0), last = low || this.loose ? 0.96 : this.upMost, up = Math.min(Math.max(0.97, last), up0 + (last - up0) * (low || this.loose ? this.foot : Math.pow(this.foot, UP_FOOT)));
      const st = this.g > 1 ? this.rat(this.g - 1) / this.rat(this.g) : 1.5;      // the step to the next gear down
      // down when a lower gear would still sit under the change-up point with room to spare; under braking, sooner
      const down = Math.max(up / st * (!low && !this.loose && thr > 0.9 ? KICK : 0.72), brake > 0.2 && thr < 0.1 ? K.brake : 0);
      // Floored on a climb it uses the gear that pulls: no change up into one that could not hold the speed, and down one that has more to give.
      const pw = g => this.cv.pn(Math.min(1, at(g))), climb = this.cv && !low && thr > 0.9 && this.need > 0, stay = climb && this.g < N && pw(this.g + 1) < this.need * CLIMB_UP;
      const drop = climb && this.floorT > CLIMB_WAIT && this.g > this.lo && x * st < CLIMB_X && pw(this.g) < this.need * CLIMB_DOWN && pw(this.g - 1) > pw(this.g) * 1.08;
      let dir = 0;
      // no changing up while braking or just after changing down, unless the engine is about to run out of revs
      if (this.g < N && !this.held && !stay && (x > Math.max(0.97, last) || (x > up && brake < 0.1 && this.noUp <= 0))) dir = 1;
      else if (this.g > (low ? 1 : this.lo) && (drop || x < down && x * st < 0.95)) dir = -1;
      if (dir < 0) this.noUp = 1.6;
      if (dir) { this.hard = dir > 0 && thr > 0.5 && v > 4 ? this.kind : 0; this.from = this.x; this.g += dir; this.dir = dir; this.n++; this.shiftLen = this.shiftT = K.t * (dir > 0 ? 1 : 0.8); this.hold = this.shiftT + (dir > 0 ? 0.3 : 0.16); }
    }
    // neutral (manual mode): the engine is free, the revs follow the right foot
    if (this.g === 0) { this.shiftT = 0; this.over = 0; this.x += (i0 + thr * (0.96 - i0) - this.x) * Math.min(1, this.rate * 0.6 * h); return Math.max(0, Math.min(1, (this.x - i0) / (1 - i0))); }
    let x = at(this.g); this.dump = this.dump > 0 ? Math.max(0, this.dump - 2 * h) : 0;
    // the clutch slipping: the engine goes its own way with the foot, and is drawn to the road as much as the clutch grips
    if (this.e < 1) { this.shiftT = 0; const q = Math.max(i0, Math.min(1.02, x)); this.x += (i0 + thr * (0.96 - i0) - this.x) * (1 - this.e) * Math.min(1, this.rate * 0.6 * h) + (q - this.x) * this.e * Math.min(1, this.rate * h); return Math.max(0, Math.min(1, (this.x - i0) / (1 - i0))); }
    // pulling away: the converter or clutch lets the engine run ahead of the road
    // (in manual mode only first gear and reverse are slipped like that: in a taller gear the clutch just keeps the
    // engine from stalling, so the revs sit low and the engine bogs until the driver changes down)
    const xl = this.lc ? this.xLC : this.xL, slip = own && this.g > (low ? 1 : this.lo) ? i0 : i0 + thr * (xl - i0) * (1 - Math.pow(Math.min(1, x / (xl + 0.05)), low ? 1 : STALL));
    // (the wheels it is geared to are the spinning ones, so wheelspin is in x already. It was added a second time here: the
    // tachometer, the note and the power readout ran ahead of the engine that was doing the pushing.)
    x = Math.min(1.02, Math.max(x, slip, i0));
    if (this.shiftT > 0) {
      // the change itself: the revs slide from where they were to where the new gear puts them
      this.shiftT -= h; const s = Math.max(0, Math.min(1, 1 - this.shiftT / this.shiftLen)), e = s * s * (3 - 2 * s);
      this.x = this.from + (x - this.from) * e;
    } else this.x += (x - this.x) * Math.min(1, (this.g > 0 && x === at(this.g) && !low ? Math.max(LOCKED, this.rate) : this.rate) * h);      // once the clutch or converter is home the engine turns with the road
    return Math.max(0, Math.min(1, (this.x - i0) / (1 - i0)));
  }
  // The driver's lever, in manual mode: go to gear g (shiftTo) or one up or down (shiftBy). The clutch works itself.
  // Gear 0 is neutral, -1 reverse. A change up with the throttle down cuts the drive for the length of the change (the
  // driver's lift), and a change down slides the revs up to meet the lower gear (the blip, which engine-sound.js
  // voices), so with the clutch working itself every change is smooth. A change down always goes in: if it puts the
  // engine past its redline, the engine holds the rig back hard until the speed is down to the top of that gear
  // (Matt: "if you downshift, it just engine brakes like crazy to the top of that gear"). Reverse, and a forward gear
  // from reverse, need the rig all but stopped. Returns true when the change was made.
  shiftTo(g) {
    if (!this.K || !this.manual) return false;
    g = Math.max(-1, Math.min(this.gears, Math.round(g))); if (g === this.g) return true;
    if (g === 0) { this.g = 0; this.hard = 0; this.shiftT = 0; return true; }      // neutral: always there, the engine just lets go
    if ((g < 0 || this.g < 0) && this._v > 1.5) { this.refused++; return false; }
    const x = this._v / this.vr(g, this._top);
    // out of neutral counts as a change down when the engine has to be spun up to meet the road (the blip)
    const dir = this.g > 0 && g > 0 ? (g > this.g ? 1 : -1) : x > this.x ? -1 : 1;
    this.hard = dir > 0 && this.g > 0 && (this._thr || 0) > 0.5 && this._v > 4 ? this.feel : 0;
    this.from = this.x; this.g = g; this.rev = g < 0; this.dir = dir; this.n++; this.shiftLen = this.shiftT = (BOX_KIND[this.feel] || this.K).t * (dir > 0 ? 1 : 0.8); this.hold = this.shiftT;
    return true;
  }
  // what the box behaves and sounds like right now: a manual while the driver has the gate
  get feel() { return this.manual && this.gate ? "manual" : this.kind; }
  get neutral() { return this.manual && (this.g === 0 || this.e < 0.1); }
  shiftBy(d) { return this.shiftTo(this.g + d); }
  // the rig was set down somewhere (a retry, a skip, back to the trail): the lever goes back to first
  home() { if (this.manual) { this.g = 1; this.rev = false; } this.shiftT = 0; this.over = 0; }
  // What the engine can give right now in this gear at wheel speed v, for the driving model: torque as a share of the
  // peak (out[0]), power as a share of the peak (out[1]), and how much of the drive is getting through (out[2]).
  pull(curve, v, top, out, low) {
    this.over = 0;
    if (!this.K || curve.ev) { out[0] = 1; out[1] = 1; out[2] = 1; return out; }
    if (this.manual && this.g === 0) { out[0] = out[1] = 0.001; out[2] = 0; return out; }
    const xg = v / this.vr(this.g, top), i0 = this.idle / this.red;
    // pulling away the engine is held at its launch revs, and the converter (or a slipped clutch) makes up the torque
    // an engine lacks down there: deep in the gear the full first-gear figure is there, as the rig's numbers say
    // (launch control, `lc`: it holds the engine where its torque peaks and slips the clutch from there)
    const xl = this.lc ? this.xLC : this.xL, away = 1 - Math.pow(Math.min(1, xg / (xl + 0.05)), low ? 1 : STALL), x = Math.min(1.02, Math.max(xg, i0 + (xl - i0) * away)), t = curve.tn(x);
    // (Low range was once given the full figures whatever the engine was doing. It now runs on the engine too: the
    // gears are short, so a crawl is still on the converter and near full torque, but at pace in low the box is up a
    // gear or two and the engine gives what it has at those revs. Only a torque converter multiplies; a clutch does not.)
    out[0] = this.kind === "auto" ? t + (1 - t) * (1 - Math.min(1, xg / 0.4)) : t; out[1] = Math.max(curve.pn(x), 0.05);
    if (this.manual) {
      // Manual mode. At the redline the limiter holds the rig at that speed until the driver changes up; past it (a
      // change down at speed) the engine holds the rig back. In a gear above first the engine gets no help from a
      // slipped clutch: it gives what its curve has at those revs, through a ratio that much taller than first, so a
      // tall gear at low speed bogs.
      const L = low ? 1 : this.lo; if (this.g < L) out[0] *= this.rat(this.g) / this.rat(L);
      if (this.g > L) { const xb = Math.max(xg, i0); out[0] = curve.tn(xb) * this.rat(this.g) / this.rat(L); out[1] = Math.max(curve.pn(xb), 0.02); }
      out[2] = (this.shiftT > 0 && this.hard ? (this.hard === "manual" ? 0 : this.hard === "seq" ? 0.3 : this.hard === "dct" ? 0.9 : 0.7) : 1) * Math.max(0, Math.min(1, (1.015 - xg) / 0.02));
      if (this.e < 1) { const L1 = this.rat(this.g) / this.rat(L); out[0] = curve.tn(this.x) * L1; out[1] = Math.max(curve.pn(this.x), 0.02); }      // (slipping, it gives what it has at its own revs; physics.js lets through as much as grips)
      if (this.dump > 0) out[2] *= 1 + this.dump;
      this.over = Math.max(0, Math.min(1, (xg - 1.005) / 0.05)) * this.e;
      return out;
    }
    // a hard change up: a manual has the clutch in, a race box cuts the spark, an automatic and a twin-clutch ease it
    // (not in low range: there the drive never lets go, so a climb does not depend on where a change happens to fall)
    out[2] = this.shiftT > 0 && this.hard && !low ? (this.hard === "manual" ? 0 : this.hard === "seq" ? 0.3 : this.hard === "dct" ? 0.9 : 0.7) : 1;
    if (this.loose || !low && !this.backing) out[2] *= Math.max(0, Math.min(1, (1.03 - xg) / 0.04));      // the rev limiter, for tyres spinning in a gear it holds
    return out;
  }
}
