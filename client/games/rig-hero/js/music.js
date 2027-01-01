// The main menus' music. Crawling has its one tune (sounds/trail.m4a, Outlaw Studio mix based on tools/rig-hero/menu-sound/theme.py); racing,
// demolition and heist have three each (tools/rig-hero/menu-sound/bands.py and heist.py), which take turns: one plays through, then the next, and every visit
// begins with the one after the last. It comes in when the menu is there and the phone allows sound (js/audio.js, `open`), plays through the
// menus, and fades out when a drive begins. It goes through the sound's own gate, so it stops with the rest when the player leaves the game
// (js/leave.js), and it is Off with Sound. From one menu to another the place itself makes the change: start lights and a launch, a crash,
// a safe coming open, an engine that dies and somebody whistling (sounds/menu-changes.m4a), and the new tune's first beat falls on its last.
const LOUD = { on: 0.55, quiet: 0.23 }, RATE = 24000, IN = 1.4, OUT = 0.7, FADE = 0.1, PATIENCE = 2500, BACK = 90;      // RATE: half the samples, half the memory (24 MB for the camp's tune, 11 to 15 for the others), for menu playback
// seconds in the file between which a tune goes round
const LOOP = { trail: [4.1, 124.1], "menu-getaway": [4.1, 58.1], "menu-nightgrid": [4.1, 55.00909], "menu-hotlap": [4.1, 57.43333], "menu-stomp": [4.1, 64.1], "menu-crusher": [4.1, 64.1], "menu-fair": [4.1, 59.75218], "menu-insidejob": [4.1, 74.44483], "menu-vault": [4.1, 67.85], "menu-hotmoney": [4.1, 77.43333] };
const TUNES = { crawl: ["trail"], race: ["menu-getaway", "menu-nightgrid", "menu-hotlap"], derby: ["menu-stomp", "menu-crusher", "menu-fair"], heist: ["menu-insidejob", "menu-vault", "menu-hotmoney"] };
const CHANGES = "menu-changes", CHANGE = { race: [0.1, 3.2, 1.2], derby: [3.6, 4, 1], crawl: [7.9, 5.2, 1.875], heist: [13.2, 4, 1.5] };      // where in that file, how long, and how far in the new tune begins
export class Music {
  constructor(app) {
    this.app = app; this.bufs = new Map(); this.coming = new Map(); this.bad = {}; this.now = null; this.left = null; this.aim = null; this.extra = null; this.since = 0;
    this.turn = {}; for (const q in TUNES) this.turn[q] = Math.floor(Math.random() * TUNES[q].length);
    addEventListener("rh-place", () => this.look()); setInterval(() => this.look(), 300);
  }
  // Is there to be music at this moment? In the menus only, and not over a friend's voice or the opening's engine.
  wanted() {
    const a = this.app, s = a.sound, o = window.RH_OPENING; return a.settings.sound && LOUD[a.settings.music] && !s.away && !document.hidden && !o && !(a.voice && a.voice.on) && a.state === "menu" && !a.game && !a._loading && !(a.split && a.split.root) ? LOUD[a.settings.music] * (a.hushed || 1) : 0;
  }
  look() {
    const s = this.app.sound, k = this.wanted(), c = s.card, place = TUNES[this.app.place] ? this.app.place : "crawl"; if (this.now && this.now.c !== c) { this.now = this.extra = null; }
    const N = this.now; if (!k) { if (N) this._out(); return; }
    if (!c || c.state !== "running") { this._load(this._next(place)); return; }
    if (!N) { const f = this._next(place); if (this.bufs.has(f)) this._in(c, k, f, place); else this._load(f); return; }
    if (N.k !== k) { N.k = k; N.g.gain.cancelScheduledValues(c.currentTime); N.g.gain.setTargetAtTime(k, c.currentTime, 0.15); }
    if (N.place === place) { this.since = 0; this._round(c, k, place); return; }
    // another menu: the old tune plays on until the new one is here, but not for long
    const f = this._next(place); this._load(f); this._load(CHANGES); if (!this.since) this.since = performance.now();
    if (this.bufs.has(f) && (this.bufs.has(CHANGES) || this.bad[CHANGES] > 2)) this._change(c, k, f, place); else if (performance.now() - this.since > PATIENCE) { this._out(); this.left = null; }
  }
  // The tune for this menu: the one it was left in if that was a moment ago (a drive called off, a voice call), else the next in turn.
  _next(place) {
    const A = this.aim, L = this.left, c = this.app.sound.card; if (A && A.place === place) return A.file; if (A && A.drawn) this.turn[A.place]--;      // chosen and never heard: it keeps its turn
    const all = TUNES[place];
    const again = L && L.place === place && c && c.currentTime - L.t < BACK, drawn = !again && all.length > 1, file = again ? L.file : drawn ? all[this.turn[place]++ % all.length] : all[0]; this.aim = { place, file, drawn }; return file;
  }
  // Where there are more than one: when a tune has gone round once the next one takes over, on the beat. Not here yet: once more round.
  _round(c, k, place) {
    const N = this.now, t = c.currentTime; if (TUNES[place].length < 2 || N.end - t > 15) return; const f = this._next(place); this._load(f);
    if (!this.bufs.has(f)) { if (N.end - t < 0.5) N.end += LOOP[N.file][1] - LOOP[N.file][0]; return; }
    if (N.end - t < 0.5) { const at = Math.max(t + 0.02, N.end), g = N.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(k, t); g.setValueAtTime(k, at); g.linearRampToValueAtTime(0, at + FADE); N.n.stop(at + FADE * 2); this._start(c, k, f, place, at, 0); }
  }
  _load(f) {
    if (this.bufs.has(f) || this.coming.has(f) || this.bad[f] > 2 || navigator.connection?.saveData) return;
    this.coming.set(f, fetch(new URL("../sounds/" + f + ".m4a", import.meta.url) + (f === "trail" ? "?v=25c1bc24" : "")).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((yes, no) => {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, own = this.app.sound.card; let c = own; try { c = new O(2, 1, RATE); } catch (e) { if (!own) throw e; } c.decodeAudioData(b, yes, no);
    })).then(b => { this.bufs.set(f, b); }, e => { this.bad[f] = (this.bad[f] || 0) + 1; console.warn("The menu's music did not load", e); }).then(() => { this.coming.delete(f); if (this.app.game || this.app._loading) this.bufs.clear(); else { this._tidy(); this.look(); } }));
  }
  // A phone has room for the tune that plays and the one that comes, and no more.
  _tidy() { for (const f of this.bufs.keys()) if (f !== CHANGES && !(this.now && this.now.file === f) && !(this.aim && this.aim.file === f)) this.bufs.delete(f); }
  _start(c, k, file, place, t, at) {
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.bufs.get(file); n.loop = true; [n.loopStart, n.loopEnd] = LOOP[file]; f.type = "lowpass"; f.frequency.value = RATE / 2; f.Q.value = 0.5; g.gain.value = k;
    n.connect(f); f.connect(g); g.connect(this.app.sound.gate); n.start(t, at); this.now = { c, n, f, g, k, file, place, t: t - at, from: t, end: t - at + LOOP[file][1] }; this.aim = null; this.since = 0; this._tidy();
  }
  _in(c, k, file, place) {
    const t = c.currentTime, L = this.left, at = L && L.file === file && t - L.t < BACK ? L.at : 0; this._start(c, k, file, place, t, at); this.left = null;      // back in the menus soon after: it goes on where it was
    const g = this.now.g.gain; g.setValueAtTime(0, t); g.linearRampToValueAtTime(k, t + IN);
  }
  _change(c, k, file, place) {
    const { n, f, g, from } = this.now, [a, long, hit] = CHANGE[place], t = c.currentTime + 0.03, at = t + hit, G = g.gain, W = f.frequency; this._hush(c); this.left = null;
    G.cancelScheduledValues(t); G.setValueAtTime(G.value, t); W.cancelScheduledValues(t); W.setValueAtTime(RATE / 2, t);
    if (from > t) { G.setValueAtTime(0, t); n.stop(t); }      // touched again before the last change was done: that one is dropped
    else if (place === "derby") { W.exponentialRampToValueAtTime(900, t + hit * 0.9); G.setValueAtTime(G.value, at - 0.02); G.linearRampToValueAtTime(0, at); n.stop(at + 0.05); }      // plays on, until something hits it
    else if (place === "race") { W.exponentialRampToValueAtTime(350, t + 0.5); G.setTargetAtTime(0, t + 0.05, 0.2); n.stop(at); }      // sinks behind the start lights
    else { const R = n.playbackRate; R.setValueAtTime(1, t); R.exponentialRampToValueAtTime(0.12, t + 0.75); W.exponentialRampToValueAtTime(500, t + 0.75); G.setTargetAtTime(0, t + 0.4, 0.12); n.stop(t + 1.2); }      // runs down like an engine somebody switched off; into heist too, and the safe's dial turns over it
    const b = this.bufs.get(CHANGES); if (b) { const x = c.createBufferSource(), y = c.createGain(); x.buffer = b; y.gain.value = k * 0.8; x.connect(y); y.connect(this.app.sound.gate); x.start(t, a, long); this.extra = { n: x, g: y }; }
    this._start(c, k, file, place, at, 0);
  }
  _hush(c) { const x = this.extra; this.extra = null; if (x) try { x.g.gain.setTargetAtTime(0, c.currentTime, 0.04); x.n.stop(c.currentTime + 0.3); } catch (e) { /* it had ended */ } }
  _out() {
    const { c, n, g, t, from, file, place } = this.now, a = c.currentTime, [x, y] = LOOP[file], at = Math.max(0, a - t); this.now = null; this.since = 0; this.left = { t: a, file, place, at: at < y ? at : x + (at - x) % (y - x) }; if (this.aim && this.aim.place === place) this.aim = null;
    this._hush(c); try { g.gain.cancelScheduledValues(a); if (from > a) n.stop(a); else { g.gain.setTargetAtTime(0, a, OUT / 4); n.stop(a + OUT * 1.6); } } catch (e) { /* the card is closed */ }
    if (this.app.game || this.app._loading) this.bufs.clear();      // a drive needs the memory more
  }
}
