// Engine, tyres and knocks, all synthesised (no sound files).
export class Sound {
  constructor() { this.on = true; this.ctx = null; }
  start(ev) {
    if (this.ctx || !this.on) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.5; this.master.connect(c.destination);
      this.eg = c.createGain(); this.eg.gain.value = 0; const lp = this.lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500;
      this.o1 = c.createOscillator(); this.o1.type = ev ? "sine" : "sawtooth"; this.o2 = c.createOscillator(); this.o2.type = ev ? "triangle" : "square";
      const g2 = c.createGain(); g2.gain.value = ev ? 0.25 : 0.5;
      this.o1.connect(lp); this.o2.connect(g2); g2.connect(lp); lp.connect(this.eg); this.eg.connect(this.master); this.o1.start(); this.o2.start();
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const n = c.createBufferSource(); n.buffer = buf; n.loop = true;
      this.nf = c.createBiquadFilter(); this.nf.type = "bandpass"; this.nf.frequency.value = 900; this.nf.Q.value = 0.6;
      this.ng = c.createGain(); this.ng.gain.value = 0; n.connect(this.nf); this.nf.connect(this.ng); this.ng.connect(this.master); n.start();
      this.buf = buf; this.ev = ev;
    } catch (e) { this.ctx = null; }
  }
  update(veh, paused) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, ev = this.ev;
    const rpm = veh.rpm, load = veh.load, dead = veh.stalled > 0 || paused;
    const f = ev ? 180 + rpm * 900 : 38 + rpm * 150;
    this.o1.frequency.setTargetAtTime(f, t, 0.04); this.o2.frequency.setTargetAtTime(f * (ev ? 2.01 : 0.5), t, 0.04);
    this.lp.frequency.setTargetAtTime(ev ? 2500 : 260 + rpm * 1500 + load * 900, t, 0.05);
    this.eg.gain.setTargetAtTime(dead ? 0 : (ev ? 0.03 + load * 0.05 : 0.07 + load * 0.13 + rpm * 0.05), t, 0.06);
    let slip = 0, soft = 0; for (const w of veh.wheels) if (w.contact) { slip = Math.max(slip, w.spin * 0.25, w.slip > 0.85 ? Math.abs(w.vs) * 0.3 : 0); soft += w.surf === 1 ? 0 : 1; }
    const roll = Math.min(1, Math.abs(veh.fwdSpeed) / 14);
    this.nf.frequency.setTargetAtTime(soft > 1 ? 500 + roll * 600 : 1100 + slip * 500, t, 0.08);
    this.ng.gain.setTargetAtTime(paused ? 0 : Math.min(0.3, roll * 0.07 + Math.min(1, slip) * 0.16), t, 0.07);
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
