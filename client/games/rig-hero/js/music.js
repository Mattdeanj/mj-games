// The main menu's tune (sounds/trail.m4a, written for this game: tools/rig-hero/menu-sound/tune.py). It comes in when the camp is
// there and the phone allows sound (js/audio.js, `open`), plays through the menus, and fades out when a drive begins. It goes
// through the sound's own gate, so it stops with the rest when the player leaves the game (js/leave.js), and it is Off with Sound.
const LOOP = [4.1, 87.57826], LOUD = { on: 1.3, quiet: 0.55 }, RATE = 24000, IN = 1.4, OUT = 0.7;      // LOOP: seconds in the file. RATE: a dull old tune loses nothing at half the samples, and takes half the memory (17 MB)
export class Music {
  constructor(app) { this.app = app; this.buf = null; this.now = null; this.told = ""; setInterval(() => this.look(), 300); }
  // Is there to be music at this moment? In the menus only, and not over a friend's voice or the opening's engine.
  wanted() {
    const a = this.app, s = a.sound, o = window.RH_OPENING; return a.settings.sound && LOUD[a.settings.music] && !s.away && !document.hidden && !o && !(a.voice && a.voice.on) && a.state === "menu" && !a.game && !a._loading && !(a.split && a.split.root) ? LOUD[a.settings.music] : 0;
  }
  look() {
    const s = this.app.sound, k = this.wanted(), c = s.card, N = this.now;
    if (N && N.c !== c) this.now = null;
    if (!k) { if (this.now) this._out(); return; }
    if (!c || c.state !== "running") { this._load(); return; }
    if (!this.now) { if (this.buf) this._in(c, k); else this._load(); } else if (this.now.k !== k) { this.now.k = k; this.now.g.gain.setTargetAtTime(k, c.currentTime, 0.15); }
  }
  _load() {
    if (this.buf || this.coming || this.bad > 2 || navigator.connection?.saveData) return;
    this.coming = fetch(new URL("../sounds/trail.m4a", import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((yes, no) => {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, own = this.app.sound.card; let c = own; try { c = new O(2, 1, RATE); } catch (e) { if (!own) throw e; } c.decodeAudioData(b, yes, no);
    })).then(b => { this.buf = b; }, e => { this.bad = (this.bad || 0) + 1; console.warn("The menu's music did not load", e); }).then(() => { this.coming = null; if (this.app.game || this.app._loading) this.buf = null; });
  }
  _in(c, k) {
    const n = c.createBufferSource(), g = c.createGain(), t = c.currentTime; n.buffer = this.buf; n.loop = true; [n.loopStart, n.loopEnd] = LOOP; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + IN);
    n.connect(g); g.connect(this.app.sound.gate); const at = this.left && t - this.left.t < 90 ? this.left.at : 0; n.start(t, at); this.now = { c, n, g, k, t: t - at };      // back in the menus soon after: it goes on where it was
  }
  _out() {
    const { c, n, g, t } = this.now, a = c.currentTime, L = LOOP[1] - LOOP[0], at = a - t; this.now = null; this.left = { t: a, at: at < LOOP[1] ? at : LOOP[0] + (at - LOOP[0]) % L };
    try { g.gain.cancelScheduledValues(a); g.gain.setTargetAtTime(0, a, OUT / 4); n.stop(a + OUT * 1.6); } catch (e) { /* the card is closed */ }
    if (this.app.game || this.app._loading) this.buf = null;      // a drive needs the memory more
  }
}
