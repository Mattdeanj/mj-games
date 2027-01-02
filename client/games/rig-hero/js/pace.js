// Keeps the game smooth on whatever it is running on: it watches how long frames really take and, when the device
// cannot hold 60 a second, draws the 3D picture with fewer pixels (the HUD is not part of it and stays sharp), then tries the full picture
// again now and then. Most of a phone's or tablet's time on a frame goes on filling pixels, so this is the one control
// that helps everywhere, and an iPad has four times a phone's pixels to fill.
//
// The canvas is given fewer pixels and the page stretches it (app.fit() reads app.resScale), so everything that is
// sized by the picture's height (dust, rain, the finishing pass) stays in proportion.
//
// The other way round, a device with room in hand draws a sharper picture than the setting's own, and more of the fine
// detail round the rig, when the rig is going slowly enough for it to be seen (`extra`, 0 to 1; app.resExtra). It comes
// in a step a second while every second is a good one, goes as soon as the rig picks up speed, and a step that made
// a second slow is taken back and not tried again for a while.
// On High there is a dial as well (`rich`, 0 to 3): light in the air and bounced light (1 and up), full trees and grass
// farther out (2 and 3). It starts at 1, goes up a step while there is room, and is the first thing to go when there is not:
// the picture only loses sharpness once the dial is at 0.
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
export const CRAWL = 6, BRISK = 16;      // m/s: full extra detail at or under the first (13 mph), none from the second (36 mph)
const EXTRA_STEP = 0.125;                // the extra comes and goes in eighths, so the picture changes size at most eight times
const EXTRA_WAIT = 30000, EXTRA_WAIT_MAX = 600000;      // after a step that did not hold, this long before the next try (doubling)
const RICH = 3;
const SKIP_MS = 250;                     // a frame this long is a pause, a load or the app coming back, not the device's pace

export class Pace {
  // app: { settings, resScale, persist() }; quality: "low" | "lite" | "medium" | "high"
  constructor(app, quality) {
    this.app = app; this.quality = quality;
    this.min = quality === "low" ? 0.5 : 0.55;      // (Low is the setting for a device that cannot keep up: it may give up the most sharpness)
    const saved = app.settings && app.settings.pace && app.settings.pace[quality];
    this.scale = 1; this.fps = 60;
    this.last = 0; this.sum = 0; this.n = 0; this.long = 0; this.skip = 0; this.good = 0;
    this.extra = 0; this.extraTop = 1; this.extraAt = 0; this.extraWait = EXTRA_WAIT; this.app.resExtra = 0;
    this.upAt = 0; this.upWait = UP_WAIT; this.trial = null; this.probe = null; this.holdUntil = 0; this.hold = HOLD;
    const rich = app.settings && app.settings.rich; this.rich = quality === "high" ? (rich >= 0 && rich <= RICH ? rich | 0 : 1) : 0; this.richAt = 0; this.richWait = UP_WAIT;
    this.set(saved > 0 ? Math.max(this.min, Math.min(1, saved)) : 1);
  }
  set(k) {
    this.scale = k;
    this.app.resScale = k;
  }
  setExtra(k) { this.extra = k; this.app.resExtra = k; }
  // Call once a frame with the frame's time stamp (ms). idle: paused, so nothing is being asked of the device.
  // speed: how fast the rig is going, m/s (left out: no extra detail is given).
  frame(now, idle, speed) {
    const dt = now - this.last; this.last = now;
    // how much extra this speed allows; the rig speeding up takes it away at once, a step at a time as the speed climbs
    const want = speed >= 0 ? Math.max(0, Math.min(1, (BRISK - speed) / (BRISK - CRAWL))) : 0;
    if (this.extra > 0 && want < this.extra - EXTRA_STEP * 0.5) { this.setExtra(Math.floor(want / EXTRA_STEP + 0.5) * EXTRA_STEP); this.skip = Math.max(this.skip, 1); }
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
    if (slow && this.extra > 0) {
      // the extra is the first thing to go: the last step back, and no higher than that for a while
      this.extraTop = Math.max(0, this.extra - EXTRA_STEP); this.setExtra(Math.max(0, this.extra - EXTRA_STEP * 2));
      this.extraAt = now + this.extraWait; this.extraWait = Math.min(EXTRA_WAIT_MAX, this.extraWait * 2); this.skip = 1; this.good = 0; return;
    }
    if (slow && this.rich > 0) {
      this.rich--; this.richAt = now + this.richWait; this.richWait = Math.min(UP_WAIT_MAX, this.richWait * 2); this.skip = 1; this.good = 0; return;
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
    if (this.scale >= 1) {
      if (this.quality === "high" && this.rich < RICH && now >= this.richAt && ++this.good >= UP_AFTER) { this.rich++; this.skip = 2; this.good = 0; return; }
      if (now >= this.extraAt) this.extraTop = 1;
      if (this.extra + EXTRA_STEP <= Math.min(want, this.extraTop) + 1e-6) { this.setExtra(this.extra + EXTRA_STEP); this.skip = 1; }
      return;
    }
    if (++this.good >= UP_AFTER && this.scale < 1 && now >= this.upAt && now >= this.holdUntil) {
      this.trial = { from: this.scale }; this.set(Math.min(1, this.scale * STEP_UP)); this.skip = 1; this.good = 0;
    }
  }
  // Remember where this device settled, so the next drive starts there instead of finding it again.
  dispose() {
    const s = this.app.settings; if (!s) return;
    if (this.quality === "high" && s.rich !== this.rich) { s.rich = this.rich; if (this.app.persist) this.app.persist(); }
    const k = this.trial ? this.trial.from : this.scale, was = s.pace && s.pace[this.quality];
    if ((was || 1) === k) return;
    s.pace = Object.assign({}, s.pace, { [this.quality]: +k.toFixed(3) }); if (this.app.persist) this.app.persist();
  }
}
