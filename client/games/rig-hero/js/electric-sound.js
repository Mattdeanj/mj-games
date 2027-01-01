// Original Sound drive-unit textures, softened spectral peaks and equal-power loop joins.
// Same length/scale/PCM16 framing as sports-six. Order ratios are sound design,
// not measured rotor speeds, pole counts or reduction ratios.
const profiles = {
  "tesla-roadster": {
    file: "roadster",
    shaft: 262,
    poles: 4,
    mesh: 8,
    body: 0.27,
    gear: 0.135,
    pull: 0.095,
    regen: 0.32,
    surge: 0.31,
    attack: 0.018,
    warn: 213,
    orders: [1, 0.43, 0.08, 0, 0.06, 0.12]
  },
  "gmc-hummer-ev": {
    file: "hummer",
    shaft: 135,
    poles: 3,
    mesh: 8,
    body: 0.41,
    gear: 0.17,
    pull: 0.047,
    regen: 0.28,
    surge: 0.42,
    attack: 0.06,
    warn: 132,
    orders: [1, 0.58, 0, 0.1, 0.36, 0.12, 0.07]
  },
  cybertruck: {
    file: "cyber",
    shaft: 188,
    poles: 5,
    mesh: 11,
    body: 0.16,
    gear: 0.19,
    pull: 0.061,
    regen: 0.19,
    surge: 0.2,
    attack: 0.022,
    warn: 183,
    orders: [1, 0.08, 0.02, 0.14, 0, 0.08]
  },
  "rivian-r1t": {
    file: "rivian",
    shaft: 170,
    poles: 4,
    mesh: 7,
    body: 0.26,
    gear: 0.1,
    pull: 0.042,
    regen: 0.24,
    surge: 0.15,
    attack: 0.055,
    warn: 164,
    orders: [1, 0.32, 0.16, 0, 0.07]
  }
};
const sat = (x) => Math.max(0, Math.min(1, x));
function load(p, c) {
  if (!p.pending)
    p.pending = fetch(new URL("../sounds/ev-" + p.file + ".bin", import.meta.url))
      .then((r) => {
        if (!r.ok) throw Error(r.status);
        return r.arrayBuffer();
      })
      .then((raw) => {
        const d = new DataView(raw),
          clips = [];
        let pos = 0;
        for (let i = 0; i < 3; i++) {
          const n = d.getUint32(pos, true),
            scale = d.getFloat32(pos + 4, true);
          pos += 8;
          if (n < 16000 || n > 64000 || !(scale > 0 && scale < 8) || pos + 2 * n > d.byteLength) throw Error("EV clip");
          const b = c.createBuffer(1, n, 16000),
            a = b.getChannelData(0);
          for (let j = 0; j < n; j++, pos += 2) a[j] = (d.getInt16(pos, true) * scale) / 32768;
          clips.push(b);
        }
        if (pos !== raw.byteLength) throw Error("EV bank");
        return (p.clips = clips);
      })
      .catch(() => {
        p.pending = null;
      });
  return p.pending;
}

export function electricVoice(v) {
  const e = v.e,
    p = profiles[e.voice || e.swap || e.id.split("+")[0]];
  if (!p) return;
  const c = v.c,
    fallback = c.createGain();
  fallback.connect(v.out);
  const unit = { fallback, ready: load(p, c) };
  unit.ready.then((clips) => {
    if (!clips || v.stopped) return;
    unit.drive = new Drive(v, p, clips);
    const t = c.currentTime;
    fallback.gain.setTargetAtTime(0, t, 0.026);
    for (const n of unit.old) n.stop(t + 0.17);
    unit.old.length = 0;
  });
  return unit;
}

class Drive {
  constructor(v, p, clips) {
    this.p = p;
    this.v = v;
    this.prev = this.lift = this.hit = this.heat = this.stage = this.pull = this.regen = this.braking = 0;
    this.first = true;
    const c = v.c,
      bus = c.createBiquadFilter();
    bus.type = "lowpass";
    bus.Q.value = 0.52;
    bus.frequency.value = 2350;
    bus.connect(v.out);
    const layer = (s, param, to = bus) => {
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(g);
      g.connect(to);
      s.start();
      v.nodes.push(s);
      return (t, f, a, k = 0.045) => {
        param.setTargetAtTime(f, t, 0.032);
        g.gain.setTargetAtTime(a, t, k);
      };
    };
    const order = (partials) => {
      const s = c.createOscillator(),
        a = Float32Array.of(0, ...partials);
      s.setPeriodicWave(c.createPeriodicWave(new Float32Array(a.length), a));
      return layer(s, s.frequency);
    };
    const loop = (b, to) => {
      const s = c.createBufferSource();
      s.buffer = b;
      s.loop = true;
      return layer(s, s.playbackRate, to);
    };
    this.case = loop(clips[0]);
    this.bearing = loop(clips[1]);
    this.coast = loop(clips[2]);
    this.hub = order(p.orders);
    this.field = order(p.file === "cyber" ? [1, 0.14, 0.17] : [1, 0.22, 0.065, 0.04]);
    if (p.file === "roadster") this.upper = order([1, 0.15, 0.03]);
    this.bias = 0;
    this.returning = order([1, 0.16, 0.28, 0.08]);
    this.warning = order(p.orders);
    // Broad mesh band instead of a second detuned motor. No comb of beating tones.
    const mesh = c.createBiquadFilter();
    mesh.type = "bandpass";
    mesh.Q.value = p.file === "cyber" ? 8 : 4;
    mesh.connect(bus);
    this.mesh = mesh.frequency;
    this.teeth = loop(clips[1], mesh);
    this.rush = loop(v.noise);
  }

  engage(t) {
    const v = this.v,
      c = v.c;
    for (const [delay, f, a] of [
      [0.04, 1570, 0.17],
      [0.124, 430, 0.28]
    ]) {
      const s = c.createBufferSource(),
        b = c.createBiquadFilter(),
        g = c.createGain(),
        at = t + delay;
      s.buffer = v.noise;
      b.frequency.value = f;
      b.Q.value = 2;
      g.gain.setValueAtTime(a, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.085);
      s.connect(b);
      b.connect(g);
      g.connect(v.out);
      s.start(at, 0.2);
      s.stop(at + 0.09);
    }
  }

  update(t, dt, rpm, load, sp, quiet, pedal, veh, brake) {
    const p = this.p,
      road = p.file === "roadster",
      heavy = p.file === "hummer",
      sharp = p.file === "cyber";
    if (quiet) {
      this.speed = undefined;
      this.prev = this.pull = this.regen = this.hit = this.lift = this.braking = this.stage = this.bias = 0;
      return;
    }
    if (this.first) {
      this.first = false;
      this.engage(t);
      this.heat = 0.42;
    }
    const reverse = veh?.box?.backing || veh?.fwdSpeed < -0.25;
    const stage = veh?.launch === 1,
      air = veh?.airborne > 0;
    // physics.js feeds mean |wheel.vl| + wheel.spin to box.step, excluding
    // the front axle in 2H. rpm already includes slip and the low range.
    const x = sat(rpm),
      roll = sat(sp / 3),
      slip = sat((veh?.spinMax || 0) / 12);
    // Shape the balance of the drive units with actual axle slip. Keep a
    // common order reference so the layers cannot drift into audible beats.
    const w = veh?.wheels;
    const delta =
      w?.length >= 4 ? (road || veh.tc === "2H" ? w[2].spin - w[3].spin : (w[0].spin + w[1].spin - w[2].spin - w[3].spin) * 0.5) : 0;
    this.bias += (Math.tanh((delta || 0) / 5) - this.bias) * (1 - Math.exp(-dt / 0.11));
    const shaft = (heavy ? 35 : sharp ? 42 : road ? 34 : 39) + p.shaft * x,
      electric = shaft * p.poles;
    const signed = (veh?.drive || 0) * (veh?.fwdSpeed || 0);
    const demand = stage || signed < 0 ? 0 : sat(load) * (0.13 + 0.87 * sat(pedal * 4));
    const change = demand - this.prev;
    this.prev = demand;
    this.hit = Math.min(1, this.hit * Math.exp(-dt / (heavy ? 0.51 : 0.28)) + Math.max(0, change));
    this.lift = Math.min(1, this.lift * Math.exp(-dt / (road ? 0.46 : 0.31)) + Math.max(0, -change));
    this.stage += ((stage ? 1 : 0) - this.stage) * (1 - Math.exp(-dt / 0.28));
    this.pull += (demand - this.pull) * (1 - Math.exp(-dt / (change > 0 ? p.attack : 0.062)));
    this.heat += (this.pull - this.heat) * (1 - Math.exp(-dt / (this.pull > this.heat ? 0.9 : 3)));
    // Audio-only recovery estimate. Fd includes passive drag and creep.
    // Brake pressure and measured deceleration supply the sustained part,
    // a tip-out adds a short pulse. Reject airborne motion and speed resets.
    const dv = ((this.speed ?? sp) - sp) / dt;
    this.speed = sp;
    this.braking += (sat(dv > 18 ? 0 : dv / 7) - this.braking) * (1 - Math.exp(-dt / 0.13));
    const recovery =
      air || stage
        ? 0
        : sat(sp / 7) * (1 - sat(pedal * 3)) * sat(0.53 * brake + 0.46 * this.braking + 0.48 * this.lift + (signed < 0 ? 0.09 : 0));
    this.regen += (recovery - this.regen) * (1 - Math.exp(-dt / (demand > 0.2 ? 0.035 : 0.09)));
    const a = this.pull ** 1.28 * (air ? 0.48 : 1),
      r = this.regen,
      burst = this.hit * this.pull;
    const spin = sat(roll + slip + x * 4),
      high = sat((x - 0.28) * 1.8);
    const force = a * (1 - 0.26 * x),
      surge = p.surge * burst;
    this.case(
      t,
      (heavy ? 0.76 : 0.66) + x * (heavy ? 0.93 : 1.32),
      p.body * force * (1 - 0.18 * this.bias) + surge + 0.11 * this.stage + 0.06 * r + (sharp ? 0.002 : 0.008) * spin
    );
    this.hub(t, shaft, (heavy ? 0.081 : road ? 0.065 : 0.048) * (force + 0.38 * r) + 0.018 * this.stage);
    this.field(
      t,
      electric,
      (p.pull * force * (0.22 + 0.78 * spin) * (road ? 0.62 + 0.98 * high : 1) * (1 + 0.22 * this.bias)) / (1 + (electric / 1100) ** 2),
      p.attack
    );
    // The Roadster grows into its upper orders under load, then rolls
    // them off before they reach the ear's most sensitive range.
    if (this.upper) this.upper(t, shaft * 7, 0.048 * a * sat(x * 3.2) * sat((1.03 - x) * 2.8), 0.055);
    this.bearing(t, 0.63 + 0.96 * x, p.gear * a * (0.24 + 0.76 * x + 0.28 * slip) + (sharp ? 0.003 : 0.012) * spin + 0.032 * r);
    this.mesh.setTargetAtTime(Math.min(2160, shaft * p.mesh), t, 0.04);
    this.teeth(t, 0.93 + 0.29 * x, (sharp ? 0.41 : road ? 0.28 : 0.26) * (force + 0.44 * r) * (0.46 + high));
    this.coast(t, (sharp ? 1.04 : 0.67) + x * (road ? 1.68 : 1.09), p.regen * r);
    this.returning(t, shaft * (heavy ? 2 : sharp ? 4 : 3), r * (road ? 0.072 : sharp ? 0.049 : 0.038) * (1 - 0.25 * x));
    this.rush(t, 0.8 + 0.25 * x, 0.009 * this.heat + 0.024 * burst + 0.013 * high * a);
    const walk = sat(1 - sp / 9) * sat(sp * 2) * (0.63 + 0.37 * roll);
    this.warning(
      t,
      p.warn * (reverse ? (heavy ? 1.24 : sharp ? 1.74 : road ? 1.51 : 1.35) : 1) * (1 + 0.021 * sp),
      walk * (reverse ? 0.021 * (0.8 + 0.2 * Math.sin(t * (heavy ? 6 : sharp ? 11 : 8))) : 0.011),
      0.12
    );
  }
}
