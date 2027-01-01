// The two 3.0 L Raptors share one bank. Above 6200 the Ranger continues
// pitching the last pair up to its own redline.
export const isRaptorV6 = id => id === "ford-bronco" || id === "ford-ranger-raptor";
// PCM bank: starter, idle, four afterfires, then pipe and induction pairs at each speed.
// Each mono clip is a uint32 sample count, float32 scale and signed 16-bit PCM, LE, 24 kHz.
// The two layers span matching whole 720-degree cycles with a common crank origin.
const speeds = [700, 1000, 1450, 2050, 2750, 3600, 4650, 5500, 6200];
const sat = x => Math.max(0, Math.min(1, x));
let bank, loading;
export function warmV6() {
  if (!loading) loading = fetch(new URL("../sounds/raptor-v6.bin", import.meta.url))
    .then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })
    .then(bytes => {
      const data = new DataView(bytes), clips = [];
      let p = 0;
      for (let i = 0; i < 6 + 2 * speeds.length; i++) {
        const n = data.getUint32(p, true), scale = data.getFloat32(p + 4, true) / 32768;
        p += 8;
        if (!n || p + 2 * n > bytes.byteLength || !(scale > 0 && scale < 1)) throw Error("Invalid clip");
        const buf = new AudioBuffer({ length: n, sampleRate: 24000, numberOfChannels: 1 });
        const d = buf.getChannelData(0);
        for (let j = 0; j < n; j++, p += 2) d[j] = data.getInt16(p, true) * scale;
        clips.push(buf);
      }
      if (p !== bytes.byteLength) throw Error("Unexpected bank length");
      bank = clips;
    }).catch(() => { loading = null; }); // keep the procedural voice and retry on the next drive
  return loading;
}

export class RaptorV6 {
  constructor(voice) {
    this.v = voice;
    this.c = voice.c;
    this.last = 0;
    this.heat = 0;
    this.queue = [];
    this.gear = null;
    this.next = 0;
    warmV6();
  }
  source(index, loop, gain, rate, out) {
    const c = this.c, b = c.createBufferSource(), g = c.createGain();
    b.buffer = bank[index]; b.loop = loop; b.playbackRate.value = rate;
    g.gain.value = gain; b.connect(g); g.connect(out); b.start(c.currentTime);
    if (loop) this.v.nodes.push(b);
    return [b, g.gain];
  }
  start(t, parked) {
    const c = this.c, v = this.v;
    this.bus = c.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(v.out);
    // Intake turbulence and pipe rasp stay at fixed frequencies as the crank accelerates.
    const breath = (hz, q) => {
      const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      n.buffer = v.noise; n.loop = true;
      f.type = "bandpass"; f.frequency.value = hz; f.Q.value = q;
      g.gain.value = 0; n.connect(f); f.connect(g); g.connect(this.bus);
      n.start(c.currentTime, Math.random()); v.nodes.push(n);
      return g.gain;
    };
    this.spool = breath(2850, 1.15);
    this.air = breath(210, 0.65);
    this.grit = breath(1040, 0.56);
    this.idle = this.source(1, true, 0, 1, this.bus);
    this.layers = speeds.map((rpm, i) => {
      const a = this.source(6 + i * 2, true, 0, 700 / rpm, this.bus);
      const b = this.source(7 + i * 2, true, 0, 700 / rpm, this.bus);
      // Compensate for rounding to whole samples when baking the cycles.
      const dur = a[0].buffer.duration;
      return { a, b, rpm: Math.round(dur * rpm / 120) * 120 / dur };
    });
    if (parked) this.starter = this.source(0, false, 1.43, 1, v.out)[1];
    this.began = t;
    this.crank = parked;
  }
  update(t, dt, real, rpm, load, speed, quiet, gear, shiftLen, cut) {
    const v = this.v, stage = v.e.tune || 0;
    if (!this.bus && bank && !quiet) this.start(t, speed < 0.3 && rpm < 0.14 && load < 0.12 && t - v.created < 1);
    if (!this.bus) return;
    if (quiet || load > 0.14 || speed > 0.6) {
      if (this.starter) this.starter.setTargetAtTime(0, t, 0.045);
      this.starter = null; this.crank = false;
    }
    const run = this.crank ? sat((t - this.began - 0.88) / 0.4) : 1;
    this.bus.gain.setTargetAtTime(run * 1.72 * (1 + stage * 0.045), t, 0.026);
    v.original.gain.setTargetAtTime(run * (0.108 + stage * 0.055), t, 0.025);
    const body = 0.77 + 0.23 * sat(rpm * 4) + 0.04 * load;
    const coast = sat(rpm * 2) * (1 - load);
    const pipe = body * (0.044 + 0.034 * rpm + 0.051 * load * cut);
    const intake = body * (0.011 + (0.057 + v.boost * 0.051) * load * cut + 0.030 * coast) * (0.3 + 0.7 * sat(rpm * 6));
    this.spool.setTargetAtTime(0.046 * v.boost ** 2, t, 0.065);
    this.air.setTargetAtTime(0.069 + 0.155 * load * cut + 0.07 * coast, t, 0.04);
    this.grit.setTargetAtTime(0.011 + 0.072 * rpm + 0.135 * load * load * cut, t, 0.028);
    this.idle[1].setTargetAtTime(0.047 * body * sat(1 - rpm * 6), t, 0.045);
    this.idle[0].playbackRate.setTargetAtTime(1 + rpm * 1.6, t, 0.055);
    for (let i = 0; i < speeds.length; i++) {
      const { a, b, rpm: anchor } = this.layers[i], d = real - speeds[i];
      const other = speeds[i + (d < 0 ? -1 : 1)];
      const fraction = other ? sat(d / (other - speeds[i])) : 0;
      const w = fraction === 1 ? 0 : Math.cos(Math.PI * 0.5 * fraction);
      a[0].playbackRate.setTargetAtTime(real / anchor, t, 0.016);
      b[0].playbackRate.setTargetAtTime(real / anchor, t, 0.016);
      a[1].setTargetAtTime(pipe * w, t, 0.019);
      b[1].setTargetAtTime(intake * w, t, 0.019);
    }
    if (quiet) {
      this.queue.length = 0; this.last = this.heat = 0; this.gear = null;
      return;
    }
    // A lift spends the energy of the preceding pull. A steady descent can't retrigger it.
    this.heat += (load * rpm - this.heat) * Math.min(1, dt / (load > 0.3 ? 0.64 : 1.5));
    if (load > 0.28 && this.last <= 0.28) this.queue.length = 0;
    if (load < 0.12 && this.last >= 0.12 && rpm > 0.29 && t > this.next) {
      const k = sat(this.heat * 1.25 + 0.14 * rpm + 0.05 * stage);
      const pattern = k > 0.68 ? [[.19,.34],[.29,.20],[.52,.26],[.82,.12]]
        : k > 0.26 ? [[.13,.18],[.31,.10]] : [[.12,.045]];
      for (const [delay, amp] of pattern) this.queue.push([t + delay, amp * (0.86 + 0.24 * Math.random())]);
      this.heat *= 0.3; this.next = t + 0.42;
    }
    if (gear > 0 && this.gear > 0 && gear !== this.gear) {
      const up = gear > this.gear;
      if (up && load > 0.23 || !up && load < 0.12 && rpm > 0.2 && t > this.next) {
        this.queue.push([t + (shiftLen || (up ? 0.26 : 0.208)) * 0.92, up ? 0.021 + 0.068 * load : 0.077]);
        this.next = t + (up ? 0.16 : 1.05);
      }
    }
    this.gear = gear; this.last = load;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const [when, k] = this.queue[i];
      if (t < when) continue;
      this.queue.splice(i, 1);
      if (t - when < 0.14) this.source(2 + Math.floor(Math.random() * 4), false, k * 0.64, 0.91 + Math.random() * 0.18, this.bus);
    }
  }
}
