// The two competition banks use the sports bank framing and synchronized 720° pairs.
// Rates move together even on silent layers so a crossfade never resets crank phase.
import { SportsSix } from "./sports-six.js";
const sat = x => Math.max(0, Math.min(1, x));
const follow = (x, y, dt, tau) => x + (y - x) * (1 - Math.exp(-dt / tau));
export class CompetitionVoice extends SportsSix {
  constructor(v, spec) {
    super(v, spec);
    this.f1 = v.e.lay === "v10";
    this.big = !this.f1 && v.e.air !== "na";
    this.shots = new Set();
    this.next = this.until = this.energy = 0;
    this.drift = 0;
  }
  shot(index, gain, rate, delay = 0) {
    const c = this.v.c, s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.spec.clips[index];
    s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g); g.connect(this.v.out);
    this.shots.add(s);
    s.onended = () => { this.shots.delete(s); s.disconnect(); g.disconnect(); };
    s.start(this.now + delay);
    return g.gain;
  }
  stop(t) {
    for (const s of this.shots) s.stop(t + .045);
    this.shots.clear();
  }
  turbo(t, dt, real, demand, up, boost, rpm, len) {
    const v = this.v, twin = v.e.air === "twin";
    const flow = sat((real - (twin ? 1950 : 2570)) / 2130);
    if (up) this.closed = t + len * .85;
    const target = t < this.closed ? 0 : flow * Math.min(demand, boost ?? demand);
    const lift = demand < .13 && this.last >= .13;
    const k = this.pressure;
    if ((up || lift) && k > .24 && t > this.cool) {
      this.shot(6 + (Math.random() < .5 ? 1 : 0), (up ? .16 : .39) * k, .89 + Math.random() * .24 + (up ? .33 : 0));
      this.cool = t + .24;
      if (k > .4 && rpm > .25) {
        this.energy = (up ? .66 : 1) * k * (.55 + .45 * this.heat);
        this.until = t + (up ? len : .35 + v.P.als * k * 1.1);
        this.next = t + (up ? .056 : .086);
      }
    }
    if ((demand > .22 && t >= this.closed) || rpm < .2) this.until = 0;
    const burning = t < this.until;
    if (burning && t >= this.next) {
      const hard = Math.random() < .24;
      const a = this.energy * (.45 + .55 * sat((this.until - t) * 1.7));
      this.shot(hard ? 5 : 2 + Math.floor(Math.random() * 3), a * (hard ? 1.33 : .50 + Math.random() * .54),
        (hard ? .73 : .96) + .33 * Math.random());
      this.next = t + .041 + Math.random() ** 2 * .153 + (hard ? .04 : 0);
    }
    const drive = Math.max(target, burning ? .73 * this.energy : 0);
    this.rotor = follow(this.rotor, drive, dt, drive > this.rotor ? (twin ? .14 : .26) : .54);
    this.pressure = follow(k, Math.min(this.rotor, target), dt, target > k ? .1 : .077);
    const r = this.rotor, b = v.boost = this.pressure;
    const hz = 910 + 2150 * r + 175 * rpm;
    this.spool.hz.setTargetAtTime(hz, t, .025);
    this.spool.gain.setTargetAtTime(.56 * r ** 1.45, t, .03);
    for (const [o, g, ratio] of v.wh) {
      o.frequency.setTargetAtTime(hz * ratio * 1.14, t, .033);
      g.gain.setTargetAtTime(.032 * r * r, t, .025);
    }
    v.hf.frequency.setTargetAtTime(1350 + 3170 * b, t, .03);
    v.hg.gain.setTargetAtTime(.21 * b * b * (1 + .17 * Math.sin(t * 107)), t, .01);
  }
  update(t, dt, real, rpm, load, speed, dead, paused, gear, len, cut, blip, pedal, boost) {
    this.now = t;
    const v = this.v, f = this.f1, stage = v.e.tune || 0;
    if (!this.bus) {
      if (!this.spec.clips || dead || paused) return;
      this.open(real);
      if (t - this.created < .08) v.original.gain.value = 0;
      this.restart = t - this.created < 1;
    }
    if (dead || paused) {
      if (dead && !paused) this.restart = true;
      if (this.shots.size) this.stop(t);
      this.gear = this.starter = null;
      this.last = this.heat = this.rotor = this.pressure = this.until = this.closed = v.boost = 0;
      this.bus.gain.setTargetAtTime(0, t, .018);
      return;
    }
    if (this.restart && speed < .6 && rpm < .15 && load < .15 && pedal < .15) {
      this.starter = this.shot(0, 1, 1);
      this.fire = t + (f ? .57 : .76);
    }
    this.restart = false;
    if (this.starter && (pedal > .15 || load > .15 || speed > .8 || t > this.fire + 1.2)) {
      this.starter.setTargetAtTime(0, t, .025);
      this.starter = null;
    }
    const age = this.starter ? t - this.fire : 2;
    const run = sat(age * 33), flare = run * Math.exp(-Math.max(0, age) * 3.9);
    // Small, non-periodic combustion variation at idle. Never detune the loaded sweep.
    this.drift = follow(this.drift, Math.random() - .5, dt, .066);
    real += this.drift * (f ? 235 : 125) * sat(1 - rpm * 9);
    real += flare * (f ? 2850 : 1250);
    this.bus.gain.setTargetAtTime(run * (1 + stage * .045), t, .012);
    v.original.gain.setTargetAtTime(run * (.072 + stage * .018), t, .018);
    const down = gear > 0 && gear < this.gear;
    const up = this.gear > 0 && gear > this.gear;
    this.gear = gear;
    const demand = Math.max(blip ? 0 : load, pedal * (gear === 0 ? .76 : .68));
    if (this.big) this.turbo(t, dt, real, gear === 0 ? demand * .23 : demand, up, boost, rpm, len);
    if (up && Math.max(this.last, demand) > .35) {
      this.shot(4, f ? .76 : .63, (f ? 1.59 : 1.01) + .15 * Math.random(), Math.max(0, len - .009));
    } else if (down && f && blip && rpm > .25) {
      this.shot(2, .31 + .18 * rpm, 1.56 + Math.random() * .26, len);
    } else if (!blip && demand < .13 && this.last >= .13 && this.heat > .26 && t >= this.until) {
      this.shot(3, this.heat * (f ? .37 : .72), 1.03 + Math.random() * .32);
    }
    this.last = demand;
    this.heat = follow(this.heat, demand * rpm, dt, demand > .3 ? .48 : 1.1);
    const work = Math.max(flare * .81, load, demand, blip ? .82 : 0);
    const pipe = (.068 + .042 * rpm + work * ((f ? .124 : .172) + .038 * v.boost)) * cut;
    // The airbox remains audible during a short ignition cut.
    const intake = (.013 + .018 * rpm + work * (.048 + (f ? .075 : .064) * rpm + stage * .014)) * (f ? .34 + .66 * cut : .18 + .82 * cut);
    this.idle.gain.setTargetAtTime((f ? .006 : .008) + .013 * sat(1 - rpm * 6), t, .03);
    this.idle.rate.setTargetAtTime(.94 + .56 * rpm, t, .09);
    this.inlet.hz.setTargetAtTime((f ? 760 : 380) + rpm * (f ? 1260 : 630), t, .025);
    this.inlet.gain.setTargetAtTime(.05 + .26 * work * cut, t, .015);
    this.pipe.hz.setTargetAtTime(f ? 285 + 140 * rpm : 155 + 95 * rpm, t, .04);
    this.pipe.gain.setTargetAtTime(.12 + .24 * work + (f ? .42 : .17) * rpm, t, .03);
    const speeds = this.spec.speeds;
    for (let i = 0; i < speeds.length; ++i) {
      const l = this.layers[i], delta = real - speeds[i], next = speeds[i + (delta < 0 ? -1 : 1)];
      const x = next ? sat(delta / (next - speeds[i])) : 0;
      l.a.rate.setTargetAtTime(real / l.anchor, t, .008);
      l.b.rate.setTargetAtTime(real / l.anchor, t, .008);
      if (x === 1 && !l.active) continue;
      l.active = x < 1;
      const w = l.active ? Math.cos(x * Math.PI / 2) / Math.sqrt(1 + .55 * Math.sin(Math.PI * x)) : 0;
      l.a.gain.setTargetAtTime(pipe * w, t, .005);
      l.b.gain.setTargetAtTime(intake * w, t, .006);
    }
  }
}
