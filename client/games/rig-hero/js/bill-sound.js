// What is heard at the fight posters (js/bill.js): the crowd behind the scrapyard, a murmur at the wall and louder at the gate the longer you stand
// there ("the crowd gets louder until you drive in"), the cheer when you do, and the clang of a model landing on the drum. It goes through the
// sound's own gate, as the music does (js/music.js), so it stops with the rest when the player leaves the game, and it is Off with Sound.
const CROWD = "crowd-gate", TALK = [0.25, 7.25], ROAR = [7.75, 13.75], RATE = 22050, RISE = 16;      // where each goes round in the file (tools/rig-hero/crowd-gate.mjs); RISE: s at the gate until they are as loud as they get
const LOUD = { wall: [0.1, 0], drum: [0.17, 0.015], gate: [0.26, 0.05, 0.3, 0.42], in: [0.2, 0.75] };      // the talk and the roar; at the gate, from and to
export class BillSound {
  constructor(app) { this.app = app; this.bufs = new Map(); this.coming = new Map(); this.now = null; this.at = ""; this.t0 = 0; this.timer = 0; }
  _load(f) {
    if (this.bufs.has(f)) return Promise.resolve(this.bufs.get(f)); if (this.coming.has(f)) return this.coming.get(f);
    const p = fetch(new URL("../sounds/" + f + ".m4a", import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((yes, no) => { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; new O(1, 1, RATE).decodeAudioData(b, yes, no); })).then(b => { this.bufs.set(f, b); return b; }, () => null); this.coming.set(f, p); return p;
  }
  ok() { const a = this.app, s = a.sound; return !!a.settings.sound && !s.away && !document.hidden && !(a.voice && a.voice.on) && !!s.card && s.card.state === "running" ? s.card : null; }
  // at: "wall", "drum", "gate", or "in" on the way through the gate. It goes on by itself until the posters are left, and through the loading into the fight.
  go(at) { if (at !== this.at) { this.at = at; this.t0 = performance.now(); } this._load(CROWD); if (!this.timer) this.timer = setInterval(() => this.look(), 250); this.look(); }
  look() {
    const a = this.app, here = !a.game && (a._loading || a.menu.classList.contains("bill") && !a.menu.hidden); if (!here) return this.stop(); a.hushed = a._loading ? 1 : this.at === "gate" || this.at === "in" ? 0.4 : this.at === "drum" ? 0.75 : 1;
    const c = this.ok(), b = this.bufs.get(CROWD); if (this.now && (!c || this.now.c !== c)) this._out(); if (!c || !b) return;
    if (!this.now) { const play = ([x, y]) => { const n = c.createBufferSource(), g = c.createGain(); n.buffer = b; n.loop = true; n.loopStart = x; n.loopEnd = y; g.gain.value = 0; n.connect(g); g.connect(f); n.start(0, x + Math.random() * (y - x)); return { n, g }; }, f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = RATE / 2; f.connect(a.sound.gate); this.now = { c, f, talk: play(TALK), roar: play(ROAR) }; }
    const L = LOUD[this.at], u = Math.min(1, (performance.now() - this.t0) / 1000 / RISE), [x, y] = L.length > 2 ? [L[0] + (L[2] - L[0]) * u, L[1] + (L[3] - L[1]) * u] : L, far = a._loading ? 0.5 : 1, t = c.currentTime, slow = this.at === "in" ? 0.12 : 0.5; this.now.talk.g.gain.setTargetAtTime(x * far, t, slow); this.now.roar.g.gain.setTargetAtTime(y * far, t, slow); this.now.f.frequency.setTargetAtTime(this.at === "wall" ? 1100 : this.at === "drum" ? 1900 : a._loading ? 2600 : 6000, t, 0.4);      // (from behind a wall, or right there)
  }
  _out() { const N = this.now; this.now = null; if (N) try { const t = N.c.currentTime; for (const q of [N.talk, N.roar]) { q.g.gain.setTargetAtTime(0, t, 0.35); q.n.stop(t + 2); } } catch (e) { /* the card is closed */ } }
  stop() { clearInterval(this.timer); this.timer = 0; this.at = ""; this.app.hushed = 1; this._out(); if (this.app.game) { this.bufs.clear(); this.coming.clear(); } }
  // one knock: the model on the drum, the gate's bolt
  async hit(f, k = 0.5, rate = 1) { const b = await this._load(f), c = this.ok(); if (!b || !c) return; const n = c.createBufferSource(), g = c.createGain(); n.buffer = b; n.playbackRate.value = rate; g.gain.value = k; n.connect(g); g.connect(this.app.sound.gate); n.start(); }
  ready() { this._load(CROWD); this._load("plate-1"); this._load("hit-2"); }
}
