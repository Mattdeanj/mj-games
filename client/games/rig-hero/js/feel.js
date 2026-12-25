// What the hands feel: the ground through a controller's rumble motors, and single taps on a phone that can vibrate
// (Android; a web page on an iPhone or iPad cannot, so the setting is not shown there).
//
// Two things make up the ground. TEXTURE is what the surface is like to roll over, heavier with speed: gravel is a light
// quick buzz, sand and mud a low heavy drag, asphalt next to nothing. BUMPS come from the springs themselves: how fast
// each wheel is being pushed up into the body, so a ledge is one hit and a washboard is a run of them.
// Nothing here touches the page or the camera, and nothing here changes how the rig drives.

//                 dirt  rock  sand  mud   snow  grass gravel bed  asphalt   (the order in surfaces.js)
const WEAK   = [0.10, 0.05, 0.03, 0.03, 0.04, 0.04, 0.22, 0.16, 0.015];   // the light, quick motor
const STRONG = [0.05, 0.08, 0.10, 0.12, 0.05, 0.05, 0.06, 0.11, 0.01];    // the heavy, slow one
const GAP = 0.13;       // seconds between taps on a phone

export class Feel {
  // settings: the app's saved settings (vibrate: false turns the phone's part off; the controller has its own switch)
  constructor(settings, nav = typeof navigator !== "undefined" ? navigator : null) {
    this.settings = settings; this.nav = nav; this.c = [0, 0, 0, 0]; this.up = [true, true, true, true];
    this.weak = 0; this.strong = 0; this.bump = 0; this.t = 0; this.next = 0; this.limT = 0; this.taps = 0;
  }
  static can(nav = typeof navigator !== "undefined" ? navigator : null) { return !!(nav && typeof nav.vibrate === "function"); }
  // One tap on the phone, k 0..1. Taps never run together: a rough trail is a run of knocks, not one long buzz.
  tap(k, now = false) {
    if (this.settings.vibrate === false || this.quiet || !Feel.can(this.nav) || (!now && this.t < this.next)) return false;
    this.next = this.t + GAP; this.taps++;
    try { this.nav.vibrate(Math.round(10 + 35 * Math.min(1, k))); } catch (e) { /* not allowed here */ }
    return true;
  }
  // Once a frame while driving. How hard a spring has to move to be felt goes up with speed: at a crawl each rock
  // counts, at speed only the real hits do. limit: the engine is on its rev limiter. Sets weak and strong, 0..1.
  step(veh, dt, limit) {
    this.t += dt; if (!(dt > 0)) return;
    const ws = veh.wheels, sp = Math.abs(veh.fwdSpeed), pace = Math.min(1, sp / 16); let w = 0, s = 0, hit = 0;
    for (let i = 0; i < ws.length; i++) {
      const h = ws[i], was = this.c[i]; this.c[i] = h.c;
      if (!h.contact) { this.up[i] = true; continue; }
      const sf = h.surf | 0; w += WEAK[sf] || 0; s += STRONG[sf] || 0;
      // a wheel coming down from the air is a landing, which has a hit of its own when it is hard
      if (was && h.c != null) hit = Math.max(hit, (was - h.c) / dt * (this.up[i] ? 0.5 : 1));
      this.up[i] = false;
    }
    const n = Math.max(1, ws.length), k = Math.max(0, Math.min(1, (hit - 0.35 - 0.6 * pace) / (1.3 + 1.7 * pace)));
    this.bump = Math.max(k, this.bump * Math.exp(-dt / 0.07));
    this.weak = w / n * pace + this.bump * 0.25; this.strong = s / n * pace + this.bump * 0.6;
    if (k > 0.12) this.tap(k * 0.7);
    if (limit) { if (this.t > this.limT) { this.limT = this.t + 0.2; this.tap(0.05); } } else this.limT = 0;
  }
  // set down somewhere else on the trail: the springs jump, which is not a bump
  reset() { this.c = [0, 0, 0, 0]; this.up = [true, true, true, true]; this.bump = this.weak = this.strong = 0; }
}
