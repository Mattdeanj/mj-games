// A steering wheel at work while driving: the gear lever and the clutch pedal on the rig's gearbox, and what the motor in the wheel is told.
// Called once a step by the game, before the pedals are read. What the wheel says comes from rim.js.
import { SLOTS } from "./rim.js";

export class RimDrive {
  constructor(game) { this.g = game; this.key = ""; this.box = null; this.sh = null; this.told = 0; this.grind = false; this.x = 0; }
  step(dt) {
    const g = this.g, P = g.input.pads, R = P && P.connected && P.rim, v = g.veh, sh = g.hud.shifter;
    v.direct = !!R && !g.kid; if (!v.direct) return this._off();
    const c = P.cfg.rim, box = v.box;
    if (R.gear && !c.shift) { c.shift = "h"; if (g.app && g.app.persist) g.app.persist(); }      // a lever, and it is being used
    const own = v.ev || v.tracks || g.sticks || g.rig.bot || !box.K || !sh.el, way = own ? "none" : c.shift || "paddles";      // (no gears to change: electric, tracks, legs)
    if (this.key !== way || this.box !== box || this.sh !== sh) {
      if (this.box && this.box !== box) this._loose(this.box); this.key = way; this.box = box; this.sh = sh; this.was = undefined;
      P.lever = way === "h" && box.gate; if (!own) { sh.lever(P.lever ? SLOTS : 0); sh.set(way !== "auto", true); }
    }
    box.real = c.clutch === "real" && P.lever && box.manual; box.press(R.clutch);
    if (P.lever) this._lever(R, sh, box, v);
    this._force(R, P, v, dt);
  }
  _lever(R, sh, box, v) {
    const say = (t, s) => this.g.hud.say(t, s || 2), moved = R.gear !== this.was; if (moved) { this.told = this.grind = false; if (R.gear && this.was !== undefined && !box.manual) sh.set(true, true); } this.was = R.gear;
    if (!box.manual) return; let want = R.gear;
    if (want > box.gears) { if (!this.told) { this.told = true; say("This one has " + box.gears + (box.gears === 1 ? " gear." : " gears.")); } want = 0; }
    if (want === box.g) return; if (!want) return void box.shiftTo(0);
    // Real clutch: a gear only goes in with the pedal down. Until then it grinds, and the lever is in nothing.
    if (box.real && box.e > 0.4) { if (!this.grind) { this.grind = true; this.g.sound.clunk(); say("Clutch in first."); } return void (box.g > 0 || box.g < 0 ? box.shiftTo(0) : 0); }
    if (!box.shiftTo(want)) { box.shiftTo(0); if (!this.told) { this.told = true; say("Stop first."); } }      // (reverse goes in by itself once the rig has all but stopped)
  }
  // What comes up the steering column: the front tires pulling the wheel straight (and going light once they slide), a soft pull to the middle, rocks
  // knocking it about, a little weight, and the end of the steering. 1 is pulling to the right.
  _force(R, P, v, dt) {
    const F = P.force, k = P.cfg.rim.force; if (!F || !F.on) return; if (!(k > 0) || this.g.done) return void F.rest();
    const sp = Math.abs(v.fwdSpeed), W = v.wheels; let u = 0; for (const w of [W[0], W[1]]) if (w.contact && w.N > 0) u += (w.fyWant || 0) / Math.max(1, w.mu * w.N) / 2;
    u = Math.max(-4, Math.min(4, u)); const vel = dt > 0 ? (R.raw - this.x) / dt : 0; this.x = R.raw; this.vel = (this.vel || 0) + (vel - (this.vel || 0)) * 0.3;
    const go = Math.min(1, sp / 7), knock = Math.max(-0.3, Math.min(0.3, ((W[0].zd || 0) - (W[1].zd || 0)) * 0.1)) * Math.min(1, sp / 1.5);
    let f = -1.5 * u / (1 + u * u * 1.2) * go - Math.max(-1, Math.min(1, R.over)) * 0.25 * go + knock - Math.max(-0.25, Math.min(0.25, this.vel * (0.1 - 0.05 * go)));
    f *= k; const past = Math.abs(R.over) - 1; if (past > 0) f -= Math.sign(R.over) * Math.min(0.7, past * 6);
    F.drive(Math.max(-1, Math.min(1, f)));
  }
  _loose(b) { b.real = false; b.press(0); b.fit(0); }
  // The wheel is put down (or unplugged, or Kid controls are on): the gearbox is as the settings had it.
  _off() { if (!this.key) return; const g = this.g, P = g.input.pads, sh = this.sh; this.key = ""; if (P) P.lever = false; if (this.box) this._loose(this.box); if (sh === g.hud.shifter) { sh.lever(0); sh.set(!!g.settings.manual && !g.kid, true); } this.box = this.sh = null; }
}
