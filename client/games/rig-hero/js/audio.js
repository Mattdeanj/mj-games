// Engine, exhaust, tyres on dirt and rock, water and knocks, all synthesised (no sound files).
export class Sound {
  constructor() { this.on = true; this.ctx = null; }
  start(ev) {
    if (this.ctx) { if (this.ev !== ev && this.o1) { this.ev = ev; this.o1.type = ev ? "sine" : "sawtooth"; this.o2.type = ev ? "triangle" : "square"; this.g3.gain.value = ev ? 0 : 0.2; if (ev) { this.lopeG.gain.value = 0; this.xg.gain.value = 0; } } this.unlock(); return; }
    if (!this.on) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.5; this.master.connect(c.destination);
      this.eg = c.createGain(); this.eg.gain.value = 0; const lp = this.lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500;
      // engine: two voices an octave apart plus a fifth, opened up by a filter as the revs and the load rise.
      // A slow wobble at a quarter of the firing note gives a petrol engine its lope at idle.
      this.o1 = c.createOscillator(); this.o1.type = ev ? "sine" : "sawtooth"; this.o2 = c.createOscillator(); this.o2.type = ev ? "triangle" : "square";
      this.o3 = c.createOscillator(); this.o3.type = "triangle";
      const g2 = c.createGain(); g2.gain.value = ev ? 0.25 : 0.5; const g3 = this.g3 = c.createGain(); g3.gain.value = ev ? 0 : 0.2;
      this.o1.connect(lp); this.o2.connect(g2); g2.connect(lp); this.o3.connect(g3); g3.connect(lp); lp.connect(this.eg); this.eg.connect(this.master);
      this.lope = c.createOscillator(); this.lope.type = "sine"; this.lopeG = c.createGain(); this.lopeG.gain.value = 0; this.lope.connect(this.lopeG); this.lopeG.connect(this.eg.gain);
      this.o1.start(); this.o2.start(); this.o3.start(); this.lope.start();
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const n = c.createBufferSource(); n.buffer = buf; n.loop = true;
      // one noise source, four colours: tyres rolling, exhaust rumble under load, rubber scrubbing on rock, water
      const band = (type, f, q) => { const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; n.connect(fl); fl.connect(g); g.connect(this.master); return [fl, g]; };
      [this.nf, this.ng] = band("bandpass", 900, 0.6);
      [this.xf, this.xg] = band("lowpass", 160, 0.7);
      [this.sf, this.sg] = band("bandpass", 2300, 3.5);
      [this.wf, this.wg] = band("bandpass", 1400, 0.4);
      n.start(); this.wet = 0;
      this.buf = buf; this.ev = ev;
    } catch (e) { this.ctx = null; }
  }
  // Phones only let sound start from a touch: call this from every tap until the context is running.
  unlock() { const c = this.ctx; if (c && c.state !== "running" && c.resume) c.resume().catch(() => {}); }
  update(veh, paused) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, ev = this.ev;
    const rpm = veh.rpm, load = veh.load, dead = veh.stalled > 0 || paused;
    const f = ev ? 180 + rpm * 900 : 38 + rpm * 150;
    this.o1.frequency.setTargetAtTime(f, t, 0.04); this.o2.frequency.setTargetAtTime(f * (ev ? 2.01 : 0.5), t, 0.04);
    this.lp.frequency.setTargetAtTime(ev ? 2500 : 260 + rpm * 1500 + load * 900, t, 0.05);
    this.eg.gain.setTargetAtTime(dead ? 0 : (ev ? 0.03 + load * 0.05 : 0.07 + load * 0.13 + rpm * 0.05), t, 0.06);
    if (!ev) {
      this.o3.frequency.setTargetAtTime(f * 1.5, t, 0.04); this.lope.frequency.setTargetAtTime(Math.max(4, f / 4), t, 0.05);
      this.lopeG.gain.setTargetAtTime(dead ? 0 : 0.035 * Math.max(0, 1 - rpm * 1.6), t, 0.08);
      this.xg.gain.setTargetAtTime(dead ? 0 : 0.05 + load * 0.22, t, 0.07); this.xf.frequency.setTargetAtTime(120 + rpm * 260, t, 0.06);
    }
    let slip = 0, soft = 0, scrub = 0, wet = 0;
    for (const w of veh.wheels) if (w.contact) {
      const sl = Math.max(w.spin * 0.25, w.slip > 0.85 ? Math.abs(w.vs) * 0.3 : 0);
      slip = Math.max(slip, sl); soft += w.surf === 1 ? 0 : 1;
      if (w.surf === 1) scrub = Math.max(scrub, sl, Math.abs(w.vs) * 0.5);      // rubber on rock chirps and squeals
      if (w.water > 0.03) wet++;
    }
    const sp = Math.abs(veh.fwdSpeed), roll = Math.min(1, sp / 14);
    this.nf.frequency.setTargetAtTime(soft > 1 ? 500 + roll * 600 : 1100 + slip * 500, t, 0.08);
    this.ng.gain.setTargetAtTime(paused ? 0 : Math.min(0.3, roll * 0.07 + Math.min(1, slip) * 0.16), t, 0.07);
    this.sf.frequency.setTargetAtTime(1900 + Math.min(1, scrub) * 900, t, 0.05);
    this.sg.gain.setTargetAtTime(paused ? 0 : Math.min(0.11, Math.max(0, scrub - 0.12) * 0.16), t, 0.04);
    this.wf.frequency.setTargetAtTime(900 + Math.min(1, sp / 6) * 1400, t, 0.1);
    this.wg.gain.setTargetAtTime(paused ? 0 : Math.min(0.26, wet * 0.02 + wet * Math.min(1, sp / 5) * 0.06), t, 0.1);
    if (wet > this.wet && sp > 1 && !paused) this.splash(Math.min(1, sp / 6));
    this.wet = wet;
  }
  // a tyre hitting water: a short burst of hiss that falls in pitch
  splash(k) {
    const c = this.ctx; if (!c) return;
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; n.buffer = this.buf;
    f.type = "bandpass"; f.Q.value = 0.5; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.45);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1 + k * 0.25, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    n.connect(f); f.connect(g); g.connect(this.master); n.start(t, Math.random()); n.stop(t + 0.6);
  }
  thump(strength) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = "sine"; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    g.gain.setValueAtTime(Math.min(0.7, 0.15 + strength * 0.06), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.3);
  }
  click() {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = "square"; o.frequency.value = 1400; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.06);
  }
  setOn(on) { this.on = on; if (this.master) this.master.gain.value = on ? 0.5 : 0; }
}
