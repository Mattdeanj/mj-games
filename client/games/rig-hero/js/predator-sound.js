// Paired port and exhaust loops contain whole 720-degree cycles.
import { CompetitionVoice } from "./competition-sound.js";
const sat = x => Math.min(1, Math.max(0, x));
const follow = (x, y, dt, tau) => x + (y - x) * (1 - Math.exp(-dt / tau));

export class Predator extends CompetitionVoice {
  constructor(v, spec) {
    super(v, spec);
    this.big = false; // aftermarket turbos use EngineVoice's turbo path
    this.truck = !v.e.swap;
    this.ratio = this.truck ? 2.32 : 6.75 / 3.085; // truck is an acoustic estimate
    this.attack = this.vent = this.previousPop = this.recent = this.lift = 0;
  }
  open(real) {
    super.open(real);
    // Fixed cavity resonance. Keep the starter and pops outside the drive.
    const c = this.v.c, cavity = c.createBiquadFilter(), drive = c.createWaveShaper();
    cavity.type = "peaking";
    cavity.frequency.value = this.truck ? 121 : 735;
    cavity.Q.value = this.truck ? 1.02 : .81;
    cavity.gain.value = this.truck ? 3.6 : 2.1;
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = .88 * Math.tanh((i / 512 - 1) * 1.84);
    drive.curve = curve;
    this.bus.disconnect();
    this.bus.connect(cavity); cavity.connect(drive); drive.connect(this.v.out);
    if (!this.v.e.blower) return;
    this.flow = this.play(6, 0, 1, true);
    this.belt = this.play(7, 0, 1, true);
    // Four-lobe pass and interleaving rotor discharge with sidebands.
    const order = partials => {
      const s = c.createOscillator(), g = c.createGain();
      s.setPeriodicWave(c.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials)));
      g.gain.value = 0;
      s.connect(g); g.connect(this.bus); s.start(this.now);
      this.v.nodes.push(s);
      return { hz: s.frequency, gain: g.gain };
    };
    this.rotors = order([0,.14,0,.105,1,-.12,0,.08,.36,.04,0,0,-.16]);
    this.mesh = order([0,0,.11,0,0,0,0,.14,1,-.09,0,0,.18,0,0,0,.095]);
  }
  blower(t, dt, real, rpm, work, cut, stage) {
    const hz = real * this.ratio / 60;
    const target = sat((work - .14) * 1.21) ** 1.55 * (.19 + .81 * cut);
    this.vent = follow(this.vent, Math.max(0, this.pressure - target), dt, .046);
    this.pressure = follow(this.pressure, target, dt, target > this.pressure ? .021 : .061);
    const p = this.pressure, high = sat((rpm - .37) * 1.65);
    const power = p * (.34 + .66 * Math.sqrt(rpm)) * (this.truck ? .82 : 1) * (1 + .045 * stage);
    this.rotors.hz.setTargetAtTime(hz, t, .008);
    this.mesh.hz.setTargetAtTime(hz, t, .008);
    this.rotors.gain.setTargetAtTime(.0007 + power * (.073 - .005 * high), t, .012);
    this.mesh.gain.setTargetAtTime(power * (.017 + .042 * high), t, .013);
    this.flow.rate.setTargetAtTime(.52 + .52 * rpm, t, .021);
    this.flow.gain.setTargetAtTime(power * .086 + this.vent * .24, t, .017);
    this.belt.rate.setTargetAtTime(.38 + .57 * rpm, t, .012);
    this.belt.gain.setTargetAtTime(.006 + .011 * rpm + .019 * p, t, .024);
  }
  update(t, dt, real, rpm, load, speed, dead, paused, gear, len, cut, blip, pedal) {
    const v = this.v, truck = this.truck, stage = v.e.tune || 0;
    this.now = t;
    if (!this.bus) {
      if (!this.spec.clips || dead || paused) return;
      this.open(real);
      this.restart = t - this.created < .65;
      if (t - this.created < .06) v.original.gain.value = 0;
    }
    v.original.gain.setTargetAtTime(0, t, .022);
    if (dead || paused) {
      if (!paused) this.restart = true;
      if (this.shots.size) this.stop(t);
      this.starter = this.gear = null;
      this.last = this.heat = this.pressure = this.attack = this.vent = this.until = this.recent = this.lift = 0;
      this.bus.gain.setTargetAtTime(0, t, .014);
      return;
    }
    const demand = sat(Math.max(load, pedal * (gear === 0 ? .7 : .84)));
    if (this.restart && speed < .65 && rpm < .15 && demand < .12) {
      this.starter = this.shot(0, (truck ? .91 : 1.08) * (stage ? .68 : 1), truck ? .96 : 1.15);
      this.fire = t + (truck ? .712 : .595);
    }
    this.restart = false;
    if (this.starter && (demand > .12 || speed > .8 || t > this.fire + 1)) {
      this.starter.setTargetAtTime(0, t, .018);
      this.starter = null;
    }
    const age = this.starter ? t - this.fire : 2;
    const run = sat(age * 22), flare = run * Math.exp(-Math.max(0, age) * 3.1);
    const idle = sat(1 - rpm * 7), cam = stage === 3 ? Math.sin(t * 22) : 0;
    this.drift = follow(this.drift, Math.random() - .5, dt, .055);
    real += idle * (this.drift * 149 + cam * 43) + flare * (truck ? 1080 : 1640);
    const up = this.gear > 0 && gear > this.gear, down = gear > 0 && gear < this.gear;
    this.gear = gear;
    if (truck && cut < 1 && t < v.shiftT) cut += (1 - cut) * .72 * sat(1 - demand);
    if (up && Math.max(demand, this.last) > .45) {
      this.shot(truck ? 2 : 5, (truck ? .54 : .69) * Math.max(this.last, demand), (truck ? .82 : 1.16) + Math.random() * .12, Math.max(0, len - .029));
    } else if (down && rpm > .23) {
      this.shot(truck ? 2 : 3, .31 + rpm * .25, truck ? .78 : 1.23, len + .032);
    }
    // Short blips can leave fuel behind before the pipes are hot.
    const release = demand < .16 && this.last >= .16 && !blip && !up;
    if (release && rpm > .26 && this.recent > .33 && t >= v.shiftT) {
      this.energy = sat(.58 * this.recent + .44 * this.heat + stage * .052);
      this.lift = this.energy;
      this.remaining = this.energy > .69 ? (truck ? 3 : 4) + (stage >= 2 ? 1 : 0) : 1 + (this.energy > .46 ? 1 : 0);
      this.until = t + .48 + .61 * this.energy;
      this.next = t + .072;
      this.recent = 0;
    }
    if (demand > .24 || rpm < .18) this.until = 0;
    if (t < this.until && this.remaining && t >= this.next) {
      const index = (this.previousPop + 1 + (Math.random() * 3 | 0)) % 4;
      this.previousPop = index;
      const gain = (.16 + .94 * this.energy) * (.76 + Math.random() * .24);
      this.shot(2 + index, gain, (truck ? .69 : .81) + .58 * Math.random());
      this.remaining--;
      this.energy *= .62 + .19 * Math.random();
      this.next = t + .092 + Math.random() ** 2 * .29;
    }
    this.recent = Math.max(this.recent * Math.exp(-dt * 2.9), blip ? 0 : demand * Math.sqrt(rpm));
    this.lift *= Math.exp(-dt * 2.4);
    this.heat = follow(this.heat, demand * rpm, dt, demand > .35 ? .42 : 1.18);
    this.attack = Math.max(this.attack * Math.exp(-dt * 11), demand - this.last);
    this.last = demand;
    const work = Math.max(flare, demand, blip ? .84 : 0);
    if (this.flow) this.blower(t, dt, real, rpm, work, cut, stage);
    const top = truck ? 0 : sat((real - 6900) / 600);
    const body = (.30 - .092 * rpm + .50 * work + .14 * this.attack) * (1 - .66 * this.lift) * (truck ? 1.09 : .93);
    const bite = (.012 + .048 * rpm + work * (.36 + .57 * rpm + .12 * top) + this.attack * .22)
      * (truck ? .79 : 1) * (stage >= 2 ? 1.18 : 1) * (v.e.air === "na" ? 1 : .78);
    this.bus.gain.setTargetAtTime(run * (.83 + stage * .037) * (1 + idle * cam * .13), t, .013);
    this.idle.gain.setTargetAtTime(.006 + .008 * work + .004 * stage, t, .025);
    this.idle.rate.setTargetAtTime(.72 + rpm * .67, t, .034);
    this.pipe.hz.setTargetAtTime((truck ? 96 : 125) + 91 * rpm, t, .03);
    this.pipe.gain.setTargetAtTime(.048 + .23 * work * cut, t, .02);
    this.inlet.hz.setTargetAtTime((truck ? 360 : 525) + 950 * rpm, t, .018);
    this.inlet.gain.setTargetAtTime((.004 + .115 * work + .035 * stage * work) * cut, t, .014);
    const speeds = this.spec.speeds;
    for (let i = 0; i < speeds.length; i++) {
      const l = this.layers[i], d = real - speeds[i], neighbor = speeds[i + (d < 0 ? -1 : 1)];
      const x = neighbor ? sat(d / (neighbor - speeds[i])) : 0;
      l.a.rate.setTargetAtTime(real / l.anchor, t, .008);
      l.b.rate.setTargetAtTime(real / l.anchor, t, .008);
      if (x === 1 && !l.active) continue;
      l.active = x < 1;
      const w = l.active ? Math.cos(x * Math.PI / 2) / Math.sqrt(1 + .69 * Math.sin(Math.PI * x)) : 0;
      l.a.gain.setTargetAtTime(w * body * cut, t, .006);
      l.b.gain.setTargetAtTime(w * bite * cut, t, .005);
    }
  }
}
