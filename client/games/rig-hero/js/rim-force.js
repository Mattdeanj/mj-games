// Force feedback for the G920 (and the Xbox G923), from the page itself. The Gamepad API has no motor for a wheel, so this talks to it over WebHID
// (Chrome and Edge on a computer), in Logitech's HID++ 2.0: feature 0x8123, the one the Linux driver uses (hid-logitech-hidpp.c).
// Somebody has to pick the wheel in the browser's own box once; after that it comes back by itself.
//
// It is a motor strong enough to hurt a thumb, so:
// - each push is a constant force that lasts FADE ms unless it is renewed: if the page stops, so does the wheel;
// - nothing but one soft nudge is sent until that nudge has shown which way the motor turns (`find`). The wrong way round, a force that should
//   bring the wheel back would throw it over instead;
// - it is let go in every menu, on a pause, and when the page is hidden or closed.
// NOT TRIED ON A REAL WHEEL YET: tests/rim.mjs works it against a made-up one.
const FEATURE = [0x81, 0x23], RESET = 0x11, DOWNLOAD = 0x21, STOP = 0x31, CONSTANT = 0x00, AUTOSTART = 0x80, SHORT = 20;      // commands carry our mark (1) in the low half
const FADE = 250, EVERY = 16, WAIT = 400, MOST = 0.85;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const IDS = [0xc262, 0xc26e].map(productId => ({ vendorId: 0x046d, productId }));
const talks = d => d.collections.some(c => (c.outputReports || []).some(r => r.reportId === 0x11));

export class RimForce {
  constructor() { this.dev = null; this.state = "off"; this.slot = 0; this.last = 0; this.busy = false; this.now = 0; this.wait = null; this.dir = 0; this.feat = 0; }
  get can() { return typeof navigator !== "undefined" && !!navigator.hid; }
  get on() { return this.state === "on"; }
  // ask: from a click, with the browser's own box. Without it: a wheel this page was allowed before.
  async connect(ask) {
    if (!this.can || this.dev) return !!this.dev;
    try {
      let all = await navigator.hid.getDevices(); all = all.filter(d => IDS.some(i => i.vendorId === d.vendorId && i.productId === d.productId));
      if (!all.some(talks) && ask) all = await navigator.hid.requestDevice({ filters: IDS });
      const d = all.find(talks); if (!d) { this.state = ask && all.length ? "mute" : "off"; return false; }
      if (!d.opened) await d.open(); this.dev = d; this._on = e => this._heard(e); d.addEventListener("inputreport", this._on);
      const f = await this._ask(0, 0x01, FEATURE); this.feat = f && f[0]; if (!this.feat) { await this.close(); this.state = "mute"; return false; }
      await this._ask(this.feat, RESET, []); this.slot = 0; this.state = this.dir ? "on" : "lost"; return true;
    } catch (e) { await this.close(); this.state = "fail"; return false; }
  }
  _heard(e) { const w = this.wait; if (!w || e.reportId !== 0x11 && e.reportId !== 0x12) return; const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength); if (d[1] === w.feat && d[2] === w.fn) w.done(d.slice(3)); else if (d[1] === 0xff && d[2] === w.feat && d[3] === w.fn) w.done(null); }
  // One command, and its answer (null: refused, or none came).
  async _ask(feat, fn, params) {
    const b = new Uint8Array(SHORT - 1); b[0] = 0xff; b[1] = feat; b[2] = fn; b.set(params, 3); let t;
    const said = new Promise(r => { this.wait = { feat, fn, done: v => { clearTimeout(t); this.wait = null; r(v); } }; t = setTimeout(() => this.wait && this.wait.done(null), WAIT); });
    try { await this.dev.sendReport(0x11, b); } catch (e) { if (this.wait) this.wait.done(null); throw e; } return said;
  }
  // f: -1 to 1, the way the motor itself has it
  async _push(f, ms = FADE) {
    if (this.busy || !this.dev) return; this.busy = true; this.last = performance.now();
    const v = Math.round(Math.max(-MOST, Math.min(MOST, f)) * 32767) & 0xffff;
    try { const r = await this._ask(this.feat, DOWNLOAD, [this.slot, CONSTANT | AUTOSTART, ms >> 8, ms & 255, 0, 0, v >> 8, v & 255, 0, 0, 0, 0, 0, 0]); if (r && !this.slot) this.slot = r[0]; this.misses = r ? 0 : (this.misses || 0) + 1; if (this.misses > 20) throw new Error("gone"); }
    catch (e) { this.busy = false; await this.close(); this.state = "fail"; return; } this.busy = false;
  }
  // Which way is right? A soft nudge, and a look at which way the rim went. rim: () => its angle. Hands off, or there is nothing to see.
  async find(rim) {
    if (!this.dev || this.state === "find") return 0; this.state = "find"; let dir = 0;
    for (const f of [0.18, 0.28]) { const x = rim(); for (let i = 0; i < 6 && this.dev; i++) { await this._push(f); await sleep(50); } const d = rim() - x; await this.rest(true); if (Math.abs(d) > 0.008) { dir = Math.sign(d); break; } await sleep(200); }
    if (!this.dev) return 0; this.dir = dir; this.state = dir ? "on" : "lost"; return dir;
  }
  // Every frame while driving: f is -1 (pulls left) to 1 (right).
  drive(f) { if (!this.on) return; this.now += Math.max(-0.35, Math.min(0.35, f - this.now)); if (this.busy || performance.now() - this.last < EVERY) return; this.live = true; this._push(this.now * this.dir); }
  // Let go, now.
  async rest(force) {
    this.now = 0; if (!this.dev || !force && !this.live) return; this.live = false; for (let i = 0; i < 40 && this.busy; i++) await sleep(10);
    if (this.dev) { await this._push(0, 20); if (this.dev && this.slot) { this.busy = true; try { await this._ask(this.feat, STOP, [this.slot, 1]); } catch (e) { /* unplugged */ } this.busy = false; } }
  }
  async close() { const d = this.dev; if (!d) return; this.dev = null; this.state = "off"; this.live = false; if (this.wait) this.wait.done(null); try { d.removeEventListener("inputreport", this._on); if (d.opened) await d.close(); } catch (e) { /* unplugged */ } }
}
