// Side pipes and common rail. The two banks use the competition PCM framing.
// Slots 2–5 contain exhaust events on the M177, mechanical engagements on the six.
import { CompetitionVoice } from "./competition-sound.js";
const sat = (x) => Math.max(0, Math.min(1, x));
const lag = (a, b, dt, tau) => a + (b - a) * (1 - Math.exp(-dt / tau));

export class TorqueVoice extends CompetitionVoice {
  constructor(v, spec) {
    super(v, spec);
    this.diesel = v.e.fuel === "diesel";
    this.shafts = [];
    this.recent = this.attack = this.valve = this.duck = this.match = 0;
    this.previous = 0;
  }
  open(real) {
    super.open(real);
    const v = this.v,
      c = v.c;
    // Blend out procedural turbo nodes even if the bank arrived mid-pull.
    if (this.big) {
      for (const [, g] of v.wh) g.gain.setTargetAtTime(0, this.now, 0.02);
      v.hg.gain.setTargetAtTime(0, this.now, 0.02);
      for (let i = 0; i < v.wh.length; i++) {
        this.shafts.push({ speed: 0, compressor: this.play(7, 0, 1, true), air: this.play(6, 0, 1, true) });
      }
    }
    const cavity = c.createBiquadFilter(),
      drive = c.createWaveShaper();
    cavity.type = "peaking";
    cavity.frequency.value = this.diesel ? 118 : 96;
    cavity.Q.value = 0.88;
    cavity.gain.value = this.diesel ? 2.2 : 3.6;
    drive.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.76 * Math.tanh((i / 512 - 1) * 1.85));
    this.bus.disconnect();
    this.bus.connect(cavity);
    cavity.connect(drive);
    drive.connect(v.out);
  }
  induction(t, dt, rpm, load, boost, cut, stage) {
    const d = this.diesel,
      twin = this.shafts.length === 2;
    const flow = sat((rpm - 0.04) / (d ? 0.39 : 0.32));
    const target = flow * sat(0.73 * (boost ?? load) + 0.27 * load) * (0.22 + 0.78 * cut);
    const vent = Math.max(0, this.pressure - load * cut);
    this.pressure = lag(this.pressure, target, dt, 0.082);
    const pressure = (this.v.boost = this.pressure);
    const gate = sat((pressure - 0.76) * 4.2);
    const trim = (1 + stage * 0.19) * (twin ? 0.62 : 1);
    for (let i = 0; i < this.shafts.length; i++) {
      const s = this.shafts[i];
      const drive = Math.sqrt(pressure) * (0.94 + 0.06 * rpm) - 0.035 * gate;
      s.speed = lag(s.speed, drive, dt, (drive > s.speed ? (twin ? 0.11 : 0.22) : d ? 0.52 : 0.32) + 0.024 * i);
      const r = s.speed;
      const hz = ((d ? 490 : 760) + (d ? 1510 : 1890) * r) * (1 + 0.034 * i + 0.004 * Math.sin(t * 18 + i));
      s.compressor.rate.setTargetAtTime(hz / 1700, t, 0.022);
      s.compressor.gain.setTargetAtTime(trim * (d ? 0.232 : 0.086) * r * r, t, 0.026);
      s.air.rate.setTargetAtTime(0.43 + 0.61 * r + i * 0.075, t, 0.043);
      s.air.gain.setTargetAtTime(trim * (0.056 * pressure + 0.035 * gate + (d ? 0.02 : 0.13) * vent), t, 0.023);
    }
    this.spool.hz.setTargetAtTime(920 + 2350 * this.shafts[0].speed, t, 0.033);
    this.spool.gain.setTargetAtTime((0.072 + 0.015 * stage) * pressure, t, 0.035);
  }
  overrun(t, dt, rpm, demand, stage, shifting) {
    this.heat = lag(this.heat, demand * rpm, dt, demand > 0.4 ? 0.51 : 1.7);
    this.duck *= Math.exp(-dt * 2.1);
    if (!shifting && demand < 0.17 && this.last >= 0.17 && rpm > 0.26 && this.recent > 0.34) {
      this.energy = sat(0.53 * this.recent + 0.55 * this.heat + 0.055 * stage);
      this.duck = this.energy;
      this.left =
        this.energy > 0.68 ? 4 + Math.floor(Math.random() * 2) + (stage >= 2 ? 2 : 0) : 1 + (this.energy > 0.41);
      this.next = t + 0.052 + Math.random() * 0.05;
      this.until = t + 0.42 + this.energy * 0.94;
    }
    this.recent = Math.max(this.recent * Math.exp(-dt * 2.1), demand * Math.sqrt(rpm));
    if (demand > 0.27 || rpm < 0.145) this.until = 0;
    if (t < this.until && t >= this.next && this.left > 0) {
      this.previous = (this.previous + 1 + Math.floor(Math.random() * 3)) % 4;
      const hard = this.energy > 0.71 && Math.random() < 0.5;
      this.shot(
        2 + this.previous,
        (0.14 + 0.73 * this.energy) * (hard ? 1 : 0.71 + Math.random() * 0.18),
        hard ? 0.78 : 0.83 + Math.random() * 0.54,
      );
      this.energy *= 0.66 + Math.random() * 0.21;
      this.next = t + 0.084 + 0.32 * Math.random() ** 2;
      this.left--;
    }
  }
  update(t, dt, real, rpm, load, speed, dead, paused, gear, len, cut, blip, pedal, boost) {
    const v = this.v,
      d = this.diesel,
      stage = v.e.tune || 0;
    this.now = t;
    if (!this.bus) {
      if (!this.spec.clips || dead || paused) return;
      this.open(real);
      this.restart = t - this.created < 0.75;
      if (t - this.created < 0.06) v.original.gain.value = 0;
    }
    v.original.gain.setTargetAtTime(0, t, 0.018);
    if (dead || paused) {
      if (dead) this.restart = true;
      if (this.shots.size) this.stop(t);
      this.starter = this.gear = null;
      this.last =
        this.recent =
        this.heat =
        this.pressure =
        this.until =
        this.duck =
        this.match =
        this.attack =
        this.valve =
          0;
      for (const s of this.shafts) s.speed = 0;
      this.bus.gain.setTargetAtTime(0, t, 0.012);
      return;
    }
    const demand = sat(Math.max(load, pedal * (gear === 0 ? 0.58 : 0.82)));
    if (this.restart && speed < 0.7 && rpm < 0.16) {
      if (demand < 0.12) {
        this.starter = this.shot(0, 1, 1);
        this.fire = t + (d ? 1.03 : 0.68);
      } else this.shot(2, d ? 0.45 : 0.35, 0.9);
    }
    this.restart = false;
    if (this.starter && (demand >= 0.12 || speed > 0.8 || t > this.fire + 1.12)) {
      this.starter.setTargetAtTime(0, t, 0.017);
      this.starter = null;
    }
    const age = this.starter ? t - this.fire : 2;
    const run = sat(age * 26),
      flare = run * Math.exp(-Math.max(0, age) * (d ? 2.6 : 3.1));
    const idle = sat(1 - rpm * 7),
      cam = stage === 3 && !d ? Math.sin(t * 20) : 0;
    this.drift = lag(this.drift, Math.random() - 0.5, dt, 0.06);
    real += flare * (d ? 410 : 1430) + idle * (this.drift * (d ? 87 : 134) + cam * 43);
    const up = this.gear > 0 && gear > this.gear,
      down = gear > 0 && gear < this.gear;
    this.gear = gear;
    const power = Math.max(demand, this.last);
    if (up && power > 0.3)
      this.shot(
        2 + ((Math.random() * 4) | 0),
        (d ? 0.54 : 0.43) * power ** 1.45,
        0.8 + 0.21 * Math.random(),
        Math.max(0, len - 0.04),
      );
    if (down && rpm > 0.13) {
      this.match = t + len;
      this.shot(3, (d ? 0.28 : 0.19) * (0.46 + rpm), 0.94, len);
    }
    if (!d) this.overrun(t, dt, rpm, demand, stage, up || blip || t < v.shiftT);
    if (t < v.shiftT && !d) cut = 1 - (1 - cut) * (0.32 + 0.89 * power);
    // A soft fuel ceiling leaves the rotating and valve train components intact.
    const governor = d ? sat((rpm - 0.967) * 32) * demand : 0;
    const work =
      Math.max(flare, demand, t < this.match || blip ? (d ? 0.34 : 0.78) : 0) *
      (1 - governor * (0.3 + 0.13 * Math.sin(42 * t)));
    this.attack = Math.max(this.attack * Math.exp(-dt * 12), demand - this.last);
    this.last = demand;
    this.valve = lag(this.valve, sat(work * 1.38 + rpm * 0.44 - 0.39), dt, 0.088);
    if (this.big) this.induction(t, dt, rpm, work, boost, cut, stage);
    const body = (0.29 + 0.51 * work + 0.18 * this.attack + 0.065 * rpm) * (1 - 0.64 * this.duck) * cut;
    const edge =
      (d
        ? 0.41 - 0.27 * rpm + 0.16 * work
        : 0.059 + 0.12 * rpm + this.valve * (0.27 + 0.31 * rpm) + 0.21 * this.attack) *
      (1 + 0.13 * stage) *
      (d ? 0.49 + 0.51 * cut : cut) *
      (v.e.air === "na" ? 1.19 : 1);
    this.bus.gain.setTargetAtTime(run * (0.81 + 0.031 * stage) * (1 + idle * cam * 0.1), t, 0.014);
    this.idle.gain.setTargetAtTime((d ? 0.12 : 0.053) * (1 - 0.69 * rpm) * (1 + 0.09 * stage), t, 0.035);
    this.idle.rate.setTargetAtTime(0.92 + 0.48 * rpm, t, 0.05);
    this.pipe.hz.setTargetAtTime((d ? 110 : 90) + 135 * rpm, t, 0.024);
    this.pipe.gain.setTargetAtTime(0.08 + 0.25 * work * cut, t, 0.02);
    this.inlet.hz.setTargetAtTime((d ? 310 : 455) + rpm * 980, t, 0.026);
    this.inlet.gain.setTargetAtTime((0.023 + (0.094 + stage * 0.029) * work) * cut, t, 0.016);
    const speeds = this.spec.speeds;
    for (let i = 0; i < speeds.length; i++) {
      const l = this.layers[i],
        delta = real - speeds[i],
        next = speeds[i + (delta < 0 ? -1 : 1)];
      const x = next ? sat(delta / (next - speeds[i])) : 0;
      l.a.rate.setTargetAtTime(real / l.anchor, t, 0.008);
      l.b.rate.setTargetAtTime(real / l.anchor, t, 0.008);
      if (x === 1 && !l.active) continue;
      l.active = x < 1;
      const w = l.active ? Math.cos((x * Math.PI) / 2) / Math.sqrt(1 + 0.52 * Math.sin(Math.PI * x)) : 0;
      l.a.gain.setTargetAtTime(w * body, t, 0.007);
      l.b.gain.setTargetAtTime(w * edge, t, 0.007);
    }
  }
}
