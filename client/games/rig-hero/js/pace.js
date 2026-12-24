// Keeps the game smooth on whatever it is running on: it watches how long frames really take and, when the device
// cannot hold 60 a second, draws the 3D picture with fewer pixels (the HUD is not part of it and stays sharp), then tries the full picture
// again now and then. Most of a phone's or tablet's time on a frame goes on filling pixels, so this is the one control
// that helps everywhere, and an iPad has four times a phone's pixels to fill.
//
// The canvas is given fewer pixels and the page stretches it (app.fit() reads app.resScale), so everything that is
// sized by the picture's height (dust, rain, the finishing pass) stays in proportion.
// No three.js in here, so tests/pace.mjs can run it in Node.
export const TARGET_MS = 1000 / 60;
const WINDOW_MS = 1000;                  // judge a second of frames at a time
const SLOW = 1.12, FAST = 1.04;          // a second is slow past this many times the target, and has room to spare under this
const LONG = 1.5, LONG_SHARE = 0.2;      // or when this share of its frames ran this many times over
const STEP_MIN = 0.7, STEP_MAX = 0.93;   // one step down keeps between these shares of the current size
const STEP_UP = 1.1, UP_AFTER = 4;       // one step up, after this many good seconds in a row
const UP_WAIT = 20000, UP_WAIT_MAX = 300000;      // after a step up that did not hold, wait this long before the next (doubling)
const GAIN = 0.05;                       // at the smallest picture, less than this much faster than at the start: pixels are not what is slow
const HOLD = 60000, HOLD_MAX = 600000;   // then leave the picture alone this long (doubling)
const SKIP_MS = 250;                     // a frame this long is a pause, a load or the app coming back, not the device's pace

export class Pace {
  // app: { settings, resScale, persist() }; quality: "low" | "medium" | "high"
  constructor(app, quality) {
    this.app = app; this.quality = quality;
    this.min = quality === "low" ? 0.7 : 0.55;
    const saved = app.settings && app.settings.pace && app.settings.pace[quality];
    this.scale = 1; this.fps = 60;
    this.last = 0; this.sum = 0; this.n = 0; this.long = 0; this.skip = 0; this.good = 0;
    this.upAt = 0; this.upWait = UP_WAIT; this.trial = null; this.probe = null; this.holdUntil = 0; this.hold = HOLD;
    this.set(saved > 0 ? Math.max(this.min, Math.min(1, saved)) : 1);
  }
  set(k) {
    this.scale = k;
    this.app.resScale = k;
  }
  // Call once a frame with the frame's time stamp (ms). idle: paused, so nothing is being asked of the device.
  frame(now, idle) {
    const dt = now - this.last; this.last = now;
    if (idle || !(dt > 0) || dt > SKIP_MS) { this.sum = this.n = this.long = 0; return; }
    this.sum += dt; this.n++; if (dt > TARGET_MS * LONG) this.long++;
    if (this.sum < WINDOW_MS) return;
    const mean = this.sum / this.n, longShare = this.long / this.n; this.sum = this.n = this.long = 0;
    if (this.skip > 0) { this.skip--; return; }      // the second after a change of size is not judged: the change itself costs a frame or two
    this.fps = 1000 / mean;
    const slow = mean > TARGET_MS * SLOW || longShare > LONG_SHARE, fast = mean < TARGET_MS * FAST && longShare <= 0.05;
    if (this.trial) {
      // a step up is being tried: keep it if the second went well, take it back if not
      if (slow) { this.set(this.trial.from); this.upAt = now + this.upWait; this.upWait = Math.min(UP_WAIT_MAX, this.upWait * 2); this.skip = 1; }
      this.trial = null; this.good = 0; return;
    }
    if (slow) {
      this.good = 0;
      if (now < this.holdUntil) return;
      if (!this.probe) this.probe = { from: this.scale, mean };
      if (this.scale > this.min + 1e-3) {
        this.set(Math.max(this.min, this.scale * Math.max(STEP_MIN, Math.min(STEP_MAX, Math.sqrt(TARGET_MS * 0.92 / mean))))); this.skip = 1;
      } else if (this.probe.from > this.min + 1e-3 && mean > this.probe.mean * (1 - GAIN)) {
        // the smallest picture is no faster than the one we started from: something else is the limit (a frame-rate cap
        // such as Low Power Mode, or the processor), so the sharp picture goes back and stays for a while
        this.set(this.probe.from); this.probe = null; this.holdUntil = now + this.hold; this.hold = Math.min(HOLD_MAX, this.hold * 2); this.skip = 1;
      }
      return;
    }
    this.probe = null;
    if (!fast) { this.good = 0; return; }
    if (++this.good >= UP_AFTER && this.scale < 1 && now >= this.upAt && now >= this.holdUntil) {
      this.trial = { from: this.scale }; this.set(Math.min(1, this.scale * STEP_UP)); this.skip = 1; this.good = 0;
    }
  }
  // Remember where this device settled, so the next drive starts there instead of finding it again.
  dispose() {
    const s = this.app.settings; if (!s) return;
    const k = this.trial ? this.trial.from : this.scale, was = s.pace && s.pace[this.quality];
    if ((was || 1) === k) return;
    s.pace = Object.assign({}, s.pace, { [this.quality]: +k.toFixed(3) }); if (this.app.persist) this.app.persist();
  }
}
