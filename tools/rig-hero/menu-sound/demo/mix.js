// The three menus' music and the change from one to the next. Works on a live AudioContext or an OfflineAudioContext.
// hit: the second in a change's sound at which the new tune's first beat falls. loop: seconds. bpm: for leaving on a beat.
const TUNES = {
  trail: { bpm: 96, loop: [4.1, 124.1] },
  getaway: { bpm: 160, loop: [4.1, 58.1] }, nightgrid: { bpm: 132, loop: [4.1, 55.00909] }, hotlap: { bpm: 126, loop: [4.1, 57.43333] },
  stomp: { bpm: 104, loop: [4.1, 64.1] }, crusher: { bpm: 144, loop: [4.1, 64.1] }, fair: { bpm: 138, loop: [4.1, 59.75218] },
};
const HIT = { event_race: 1.2, event_derby: 1, event_crawl: 1.875, fill_getaway: 1.5, fill_crawl: 2.5, fill_nightgrid: 1.8182, fill_hotlap: 1.9048, fill_stomp: 2.3077, fill_crusher: 1.6667, fill_fair: 1.7391, radio: 0.95 };
// Which sound takes you to this tune in this manner.
const changeFile = (way, place, tune) => way === "radio" ? "radio" : way === "event" ? "event_" + place : "fill_" + (place === "crawl" ? "crawl" : tune);
class Deck {
  constructor(ctx, out) { const m = ctx.createDynamicsCompressor(), g = ctx.createGain(); m.threshold.value = -5; m.knee.value = 2; m.ratio.value = 20; m.attack.value = 0.002; m.release.value = 0.12; g.gain.value = 0.72; m.connect(g); g.connect(out); this.c = ctx; this.out = m; this.now = null; this.extra = []; }
  _start(buf, tune, at) {
    const c = this.c, n = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createBiquadFilter(), g = c.createGain(); n.buffer = buf; n.loop = true; [n.loopStart, n.loopEnd] = TUNES[tune].loop;
    f.type = "lowpass"; f.frequency.value = 20000; f.Q.value = 0.5; h.type = "highpass"; h.frequency.value = 10; h.Q.value = 0.5; n.connect(f); f.connect(h); h.connect(g); g.connect(this.out); n.start(at, 0); return { n, f, h, g, tune, at };
  }
  _shot(buf, at, loud = 0.8) { const c = this.c, n = c.createBufferSource(), g = c.createGain(); n.buffer = buf; g.gain.value = loud; n.connect(g); g.connect(this.out); n.start(at); this.extra.push({ n, g }); return n; }
  // No change, just this tune.
  play(buf, tune, t = this.c.currentTime + 0.05) { this.stop(t, 0.12); this.now = this._start(buf, tune, t + (this.was ? 0.08 : 0)); return this.now.at; }
  stop(t = this.c.currentTime, fade = 0.3) {
    const end = (v) => { try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 3); v.n.stop(t + fade * 2); } catch (e) { /* it had ended */ } };
    this.was = !!this.now; if (this.now) end(this.now); this.extra.forEach(end); this.extra = []; this.now = null;
  }
  // From the tune that plays to this one. between: a third tune, heard for a moment while the radio turns past it.
  change(way, place, tune, buf, sound, between, t0 = this.c.currentTime + 0.03) {
    const old = this.now; if (!old || t0 < old.at) { this.stop(t0, 0.1); this.was = true; }      // touched again before the last change was done: that one is dropped
    const from = this.now, c = this.c, hit = HIT[changeFile(way, place, tune)]; this.extra.forEach(v => { v.g.gain.setTargetAtTime(0, t0, 0.05); }); this.extra = []; let t = t0;
    if (from) {
      const { n, f, h, g } = from, G = g.gain, W = f.frequency; G.setValueAtTime(1, t0);
      if (way === "fill") {      // leaves on its own half beat, and the new band is in
        const half = 30 / TUNES[from.tune].bpm; t = from.at + Math.ceil((t0 - from.at) / half) * half; G.setValueAtTime(1, t); G.setTargetAtTime(0, t, 0.05); n.stop(t + 0.6);
      } else if (way === "radio") {      // the old station, thin, and gone
        h.frequency.setValueAtTime(500, t0); h.frequency.exponentialRampToValueAtTime(1800, t0 + 0.16); W.setValueAtTime(3200, t0); G.setTargetAtTime(0, t0 + 0.09, 0.03); n.stop(t0 + 0.5);
      } else if (place === "derby") {      // plays on, until something hits it
        W.setValueAtTime(20000, t0); W.exponentialRampToValueAtTime(900, t0 + hit * 0.9); G.setValueAtTime(1, t0 + hit - 0.02); G.linearRampToValueAtTime(0, t0 + hit); n.stop(t0 + hit + 0.05);
      } else if (place === "race") {      // sinks behind the start lights
        W.setValueAtTime(20000, t0); W.exponentialRampToValueAtTime(350, t0 + 0.5); G.setTargetAtTime(0, t0 + 0.05, 0.2); n.stop(t0 + hit);
      } else {      // runs down like an engine somebody switched off
        n.playbackRate.setValueAtTime(1, t0); n.playbackRate.exponentialRampToValueAtTime(0.12, t0 + 0.75); W.setValueAtTime(20000, t0); W.exponentialRampToValueAtTime(500, t0 + 0.75); G.setTargetAtTime(0, t0 + 0.4, 0.12); n.stop(t0 + 1.2);
      }
    }
    this._shot(sound, t);
    if (way === "radio" && between) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), a = t + 0.34; n.buffer = between; f.type = "bandpass"; f.frequency.value = 1700; f.Q.value = 0.8; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.9, a + 0.04); g.gain.setValueAtTime(0.9, a + 0.2); g.gain.linearRampToValueAtTime(0, a + 0.27); n.connect(f); f.connect(g); g.connect(this.out); n.start(a, 12, 0.3); this.extra.push({ n, g }); }
    this.now = this._start(buf, tune, t + hit); return t + hit;
  }
}
