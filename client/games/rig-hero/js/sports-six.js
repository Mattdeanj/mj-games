const amg = { torque: true, race: true, valves: true, file: "m177", speeds: [650,950,1350,1850,2450,3150,3950,4800,5750,6800] };
const ram = { torque: true, race: true, valves: true, file: "cummins", speeds: [750,980,1250,1550,1900,2300,2800,3400] };
const predator = { predator: true, race: true, valves: true, file: "predator", speeds: [720,1050,1500,2100,2850,3650,4500,5350,6200,7000,7500] };
// 24 kHz mono, same length/scale/PCM16 framing as the Raptor.
// Starter, idle mechanics, four cracks, optional valve pair, then pipe/intake pairs.
const flat = { file: "gt3", speeds: [900,1250,1750,2350,3100,3950,4900,5800,6650,7400,8000,8500,9000] };
const six = { file: "2jz", speeds: [950,1350,1900,2600,3300,4100,5000,6000,7000,7700,8200] };
const rally = { race: true, valves: true, rate: 28000, file: "s1e2", speeds: [1100,1490,2000,2650,3400,4200,5100,6000,6850,7500,8000] };
const grandPrix = { race: true, rate: 36000, file: "tj05", speeds: [4000,5100,6500,8100,9900,11900,13900,15600,17000,18100,19000] };
const sat = x => Math.min(1, Math.max(0, x));
export function sportsBank(e) {
  const id = e.voice || e.swap || String(e.id).split("+")[0];
  if (e.lay === "v8" && (id === "mercedes-g-class" || id === "amg-63")) return amg;
  if (e.lay === "i6" && id === "cummins") return ram;
  if (e.lay === "v8" && (id === "ford-f150-raptor-r" || id === "predator")) return predator;
  if (id === "audi-quattro-s1" && e.lay === "i5") return rally;
  if (id === "red-bull-rb1" && e.lay === "v10") return grandPrix;
  if (id === "porsche-gt3-rs" && e.lay === "f6") return flat;
  if ((id === "toyota-supra-mk4" || id === "2jz") && e.lay === "i6") return six;
}
export function warmSports(spec) {
  if (!spec || spec.pending) return spec?.pending;
  spec.pending = fetch(new URL("../sounds/" + spec.file + ".bin", import.meta.url))
    .then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })
    .then(bytes => {
      const d = new DataView(bytes), clips = [];
      let p = 0;
      for (let i = 0; i < (spec === six || spec.valves ? 8 : 6) + spec.speeds.length * 2; i++) {
        const length = d.getUint32(p, true), scale = d.getFloat32(p + 4, true) / 32768;
        p += 8;
        if (!length || p + length * 2 > bytes.byteLength || !(scale > 0 && scale < 1)) throw Error("Bad audio bank");
        const clip = new AudioBuffer({ numberOfChannels: 1, length, sampleRate: spec.rate || 24000 });
        const a = clip.getChannelData(0);
        for (let j = 0; j < length; j++, p += 2) a[j] = d.getInt16(p, true) * scale;
        clips.push(clip);
      }
      if (p !== bytes.byteLength) throw Error("Bad audio bank size");
      spec.clips = clips;
    }).catch(() => { spec.pending = null; });
  return spec.pending;
}

export class SportsSix {
  constructor(v, spec) {
    this.v = v;
    this.spec = spec;
    this.jz = spec === six;
    this.big = this.jz && v.e.air === "turbo";
    this.created = v.c.currentTime;
    this.queue = [];
    this.heat = this.pressure = this.rotor = this.last = this.cool = this.closed = 0;
    warmSports(spec);
  }
  play(i, volume, rate, loop = false) {
    const c = this.v.c, s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.spec.clips[i]; s.loop = loop;
    s.playbackRate.value = rate; g.gain.value = volume;
    s.connect(g); g.connect(loop ? this.bus : this.v.out);
    s.start(this.now);
    if (loop) this.v.nodes.push(s);
    return { rate: s.playbackRate, gain: g.gain, duration: s.buffer.duration };
  }
  open(real) {
    const v = this.v, c = v.c;
    this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(v.out);
    this.idle = this.play(1, 0, 1, true);
    this.layers = this.spec.speeds.map((rpm, i) => {
      const index = (this.jz || this.spec.valves ? 8 : 6) + i * 2;
      const a = this.play(index, 0, 1, true), b = this.play(index + 1, 0, 1, true);
      const anchor = Math.round(a.duration * rpm / 120) * 120 / a.duration;
      a.rate.value = b.rate.value = real / anchor;
      return { a, b, anchor };
    });
    const breath = (hz, q) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = v.noise; s.loop = true;
      f.type = "bandpass"; f.frequency.value = hz; f.Q.value = q;
      g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.bus);
      s.start(this.now, Math.random()); v.nodes.push(s);
      return { hz: f.frequency, gain: g.gain };
    };
    this.inlet = breath(this.jz ? 490 : 815, .72);
    this.pipe = breath(180, .6);
    if (this.big) this.spool = breath(1800, 9);
  }
  turbo(t, dt, real, demand, up) {
    // Manifold dumps quickly, shaft inertia carries through a short clutch lift.
    const target = sat((real - 2380) / 2330) * demand;
    if (up) this.closed = t + .19;
    const shut = t < this.closed;
    const drive = shut ? 0 : target;
    this.rotor += (drive - this.rotor) * (1 - Math.exp(-dt / (drive > this.rotor ? .34 : .51)));
    if ((up || this.last - demand > .24 || demand < .13 && this.last >= .13) && this.pressure > .26 && t > this.cool) {
      const k = this.pressure;
      this.play(Math.random() < .54 ? 6 : 7, (up ? .049 : .099) * k ** 1.5, .92 + Math.random() * .22 + (up ? .32 : 0));
      this.pressure *= .12; this.cool = t + .32;
    }
    const want = Math.min(this.rotor, drive);
    this.pressure += (want - this.pressure) * (1 - Math.exp(-dt / (want > this.pressure ? .13 : .07)));
    const r = this.rotor, b = this.pressure, v = this.v;
    v.boost = b;
    const hz = 920 + r * 1730 + 310 * sat(real / 8200);
    this.spool.hz.setTargetAtTime(hz, t, .04);
    this.spool.gain.setTargetAtTime(.32 * r ** 1.3, t, .03);
    v.wh[0][0].frequency.setTargetAtTime(hz, t, .04);
    v.wh[0][1].gain.setTargetAtTime(.014 * r * r, t, .04);
    v.hf.frequency.setTargetAtTime(1750 + 2430 * b, t, .055);
    v.hg.gain.setTargetAtTime(.164 * b ** 1.6, t, .045);
  }
  update(t, dt, real, rpm, load, speed, dead, paused, gear, len, cut, blip, pedal) {
    this.now = t;
    const v = this.v, stage = v.e.tune || 0, quiet = dead || paused;
    if (!this.bus) {
      if (!this.spec.clips || quiet) return;
      this.open(real);
      this.restart = t - this.created < 1;
    }
    if (quiet) {
      if (dead && !paused) this.restart = true;
      this.queue.length = 0; this.last = this.heat = this.pressure = this.rotor = 0;
      this.gear = null;
      if (this.starter) this.starter.gain.setTargetAtTime(0, t, .02);
      this.starter = null;
      return;
    }
    if (this.restart && speed < .6 && rpm < .15 && load < .15) {
      this.starter = this.play(0, 1.15, 1); this.began = t;
    }
    this.restart = false;
    if (this.starter && (load > .15 || pedal > .15 || speed > .8 || t - this.began > 2.45)) {
      this.starter.gain.setTargetAtTime(0, t, .056); this.starter = null;
    }
    const run = this.starter ? sat((t - this.began - (this.jz ? 1.33 : 1.56)) / .68) : 1;
    this.bus.gain.setTargetAtTime(run * (1 + stage * .045), t, .022);
    v.original.gain.setTargetAtTime(run * (.065 + stage * .022), t, .022);
    const changed = gear > 0 && this.gear > 0 && gear !== this.gear;
    const up = changed && gear > this.gear;
    this.gear = gear;
    const demand = blip ? 0 : Math.max(load, pedal * (gear === 0 ? .78 : .38));
    if (this.big) this.turbo(t, dt, real, gear === 0 ? demand * .28 : demand, up);
    const work = Math.max(load, demand) * cut, hot = sat((real - 5300) / 3600);
    const pipe = (.065 + .033 * rpm + work * (.104 + .057 * v.boost)) * (.42 + .58 * cut);
    const intake = (.012 + rpm * .031 + work * (.049 + (this.jz ? .036 : .075) * hot + .023 * stage)) * sat(.3 + rpm * 3);
    this.inlet.gain.setTargetAtTime(.039 + .21 * work + .083 * rpm, t, .02);
    this.pipe.gain.setTargetAtTime(.11 + .21 * work + .09 * rpm, t, .025);
    this.idle.gain.setTargetAtTime(.021 * sat(1 - rpm * 7), t, .04);
    this.idle.rate.setTargetAtTime(1 + .88 * rpm, t, .03);
    const speeds = this.spec.speeds;
    for (let i = 0; i < speeds.length; i++) {
      const { a, b, anchor } = this.layers[i], d = real - speeds[i];
      const other = speeds[i + (d < 0 ? -1 : 1)];
      const x = other ? sat(d / (other - speeds[i])) : 0;
      const w = x === 1 ? 0 : Math.cos(x * Math.PI / 2) / Math.sqrt(1 + .48 * Math.sin(Math.PI * x));
      a.rate.setTargetAtTime(real / anchor, t, .011);
      b.rate.setTargetAtTime(real / anchor, t, .011);
      a.gain.setTargetAtTime(pipe * w, t, .009);
      b.gain.setTargetAtTime(intake * w, t, .009);
    }
    this.heat += (demand * rpm - this.heat) * Math.min(1, dt / (demand > .35 ? .77 : 1.55));
    if (demand > .32 && this.last <= .32) this.queue.length = 0;
    if (up && Math.max(this.last, demand) > .42) {
      this.queue.push([t + len * .81, this.jz ? .5 : .34, this.jz ? 2 : 0]);
    } else if (!blip && demand < .13 && this.last >= .13 && rpm > .24 && this.heat > .13) {
      const k = sat(this.heat * 1.32 + stage * .06);
      const count = 1 + Math.floor(k * (this.jz ? 3 : 2) * (.58 + .5 * Math.random()));
      let at = t + .082;
      for (let i = 0; i < count; i++) {
        const hard = Math.random() < k * (this.jz ? .67 : .29);
        this.queue.push([at, k * (hard ? .68 : .33) / (1 + .35 * i), hard ? 3 : Math.floor(Math.random() * 2)]);
        at += .14 + Math.random() * .32;
      }
      this.heat *= .19;
    }
    this.last = demand;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const [at, amp, clip] = this.queue[i];
      if (t < at) continue;
      this.queue.splice(i, 1);
      if (t - at < .12) this.play(2 + clip, amp, .82 + .32 * Math.random());
    }
  }
}
