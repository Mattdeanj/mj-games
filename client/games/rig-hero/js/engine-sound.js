// The engine's voice, built per engine (ENGINES in rigs.js) with no sound files.
// A piston engine is a train of exhaust pulses: one per cylinder every two turns of the crank. Each pulse rings the exhaust
// like a struck pipe. What makes a V8 a V8 is the order the two banks fire in (left, right, right, left, right, left, left,
// right): each bank's pipe gets an uneven beat, and that is the burble. A straight four or six fires evenly into one pipe
// and hums or howls instead. So: bake a few engine cycles of those pulses into a loop, one loop voiced for low revs and
// one for high, play them faster as the revs rise and cross-fade between the two. On top: intake noise under load (a
// carburettor roars and stumbles), diesel clatter, turbo whistle that builds with boost and a blow-off or wastegate
// flutter when the throttle shuts, pops on the overrun for the loud V8s. Electric rigs have no pulses at all: motor
// whine tied to road speed, because there are no gears to change.
const BANKS = { v8: [0, 1, 1, 0, 1, 0, 0, 1], v6: [0, 1, 0, 1, 0, 1], i4: [0, 0, 0, 0], i5: [0, 0, 0, 0, 0], i6: [0, 0, 0, 0, 0, 0], f6: [0, 1, 0, 1, 0, 1], v8f: [0, 1, 0, 1, 0, 1, 0, 1], v10: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1] };
// exhaust pipe note (Hz) for the two banks, ring time (s), rasp (noise in the pulse), brightness
const VOICE = {
  v8: { f: [82, 97], ring: 0.034, rasp: 0.34, bright: 0.5 },
  v6: { f: [108, 116], ring: 0.024, rasp: 0.22, bright: 0.6 },
  i4: { f: [128, 128], ring: 0.018, rasp: 0.3, bright: 0.8 },
  i5: { f: [104, 104], ring: 0.022, rasp: 0.2, bright: 0.5 },
  i6: { f: [112, 112], ring: 0.024, rasp: 0.18, bright: 0.7 },
  f6: { f: [118, 126], ring: 0.02, rasp: 0.3, bright: 0.85 },       // a flat six: even, hard-edged, howls at the top
  v8f: { f: [112, 120], ring: 0.02, rasp: 0.3, bright: 0.85 },      // a flat-plane V8 fires side to side: no burble
  v10: { f: [150, 162], ring: 0.012, rasp: 0.22, bright: 1 }        // a racing V10: a scream
};
const LOW_RPM = 900, HIGH_RPM = 3400;
function rnd(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// A loop of `cycles` engine cycles at `rpm`, voiced for that part of the rev range.
function bake(ctx, e, rpm, cycles, high) {
  const sr = ctx.sampleRate, bank = BANKS[e.lay], V = VOICE[e.lay], n = bank.length;
  const cyc = 120 / rpm, len = Math.round(cyc * cycles * sr), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), R = rnd(e.lay.length * 7919 + rpm);
  const turbo = e.air !== "na", diesel = e.fuel === "diesel", carb = e.fuel === "carb";
  const ring = V.ring * (high ? 0.5 : 1) * (turbo ? 0.8 : 1) * (diesel ? 0.8 : 1), rasp = V.rasp * (turbo ? 0.5 : 1) * (high ? 1.5 : 1) * (carb ? 1.3 : 1);
  const tail = Math.round(ring * 7 * sr);
  for (let c = 0; c < cycles; c++) for (let k = 0; k < n; k++) {
    // cylinders never fire alike; a carburettor feeds them unevenly and now and then one fires weak at low revs
    let amp = 1 + (R() - 0.5) * (carb ? 0.5 : diesel ? 0.3 : 0.16); if (carb && !high && R() < 0.07) amp *= 0.35;
    const b = bank[k], f1 = V.f[b] * (high ? 1.25 : 1) * (diesel ? 0.86 : 1), f2 = f1 * (2.6 + V.bright * 1.6), ph = R() * 0.6;
    const at = Math.round((c + (k + (R() - 0.5) * (carb ? 0.05 : 0.015)) / n) * cyc * sr), g = amp * (b ? 0.92 : 1);
    let lpn = 0;
    for (let i = 0; i < tail; i++) {
      const t = i / sr, env = Math.exp(-t / ring), rise = 1 - Math.exp(-t / 0.0007);
      lpn += ((R() * 2 - 1) - lpn) * (high ? 0.55 : 0.3);
      let v = Math.sin(6.2832 * f1 * t) * env + Math.sin(6.2832 * f2 * t + ph) * Math.exp(-t / (ring * 0.35)) * V.bright * (high ? 0.75 : 0.4) * (turbo ? 0.6 : 1) + lpn * Math.exp(-t / (ring * 0.5)) * rasp;
      // diesel knock: the hard crack of the fuel lighting off, loudest at idle
      if (diesel) v += Math.sin(6.2832 * (1900 + b * 500) * t) * Math.exp(-t / 0.0022) * (high ? 0.35 : 0.8);
      d[(at + i) % len] += v * rise * g;
    }
  }
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(d[i])); const k = 0.9 / (pk || 1); for (let i = 0; i < len; i++) d[i] *= k;
  return buf;
}

export class EngineVoice {
  constructor(ctx, out, noise, e) {
    this.c = ctx; this.e = e; this.noise = noise; this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(out); this.nodes = [];
    this.boost = 0; this.lastLoad = 0; this.lastT = ctx.currentTime; this.popT = 0; this.bovT = 0;
    const keep = n => { this.nodes.push(n); return n; };
    if (e.lay === "ev") {
      // motor whine (two motors a touch apart), the gear mesh above it, the inverter's thin high note, a low hum under load
      this.m = [0, 1, 2, 3].map(i => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = i === 2 ? "triangle" : "sine"; g.gain.value = 0; o.connect(g); g.connect(this.out); o.start(); return [o, g]; });
      return;
    }
    const src = (buf) => { const s = keep(ctx.createBufferSource()), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g); s.start(0, Math.random() * buf.duration); return [s, g]; };
    [this.sl, this.gl] = src(bake(ctx, e, LOW_RPM, 4, false)); [this.sh, this.gh] = src(bake(ctx, e, HIGH_RPM, 8, true));
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.Q.value = 0.8; this.gl.connect(this.lp); this.gh.connect(this.lp);
    // a little drive: loud engines square off, which is where the bark under load comes from
    this.sh2 = ctx.createWaveShaper(); const cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } this.sh2.curve = cv;
    this.lp.connect(this.sh2); this.sh2.connect(this.out);
    const nz = (type, f, q) => { const s = keep(ctx.createBufferSource()), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.out); s.start(0, Math.random()); return [fl, g]; };
    [this.inf, this.ing] = nz("bandpass", 420, 0.9);                       // air going in
    // A belt-driven blower: the rotors' whine (a note and the one above it, a hair apart so it beats) and the rush of air through them.
    if (e.blower) { this.sc = [[1, "sawtooth"], [1.006, "sawtooth"], [2, "sine"]].map(([k, type]) => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = type; g.gain.value = 0; o.connect(g); g.connect(this.scf || (this.scf = ctx.createBiquadFilter())); o.start(); return [o, g, k]; }); this.scf.type = "bandpass"; this.scf.Q.value = 1.4; this.scf.connect(this.out); [this.sf, this.sg] = nz("bandpass", 3000, 1.8); }
    if (e.jet) { [this.jf, this.jg] = nz("lowpass", 420, 0.9); [this.jf2, this.jg2] = nz("bandpass", 2300, 0.5); }      // the jet: a low roar and the tearing hiss over it
    if (e.air !== "na") { this.wh = (e.air === "twin" ? [1, 1.07] : [1]).map(k => { const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = "sine"; g.gain.value = 0; o.connect(g); g.connect(this.out); o.start(); return [o, g, k]; }); [this.hf, this.hg] = nz("bandpass", 5200, 2.5); }
  }
  // rpm 0..1 of the rev range, load 0..1, sp road speed m/s
  update(rpm, load, sp, dead, paused) {
    const c = this.c, t = c.currentTime, e = this.e, dt = Math.min(0.1, Math.max(0.001, t - this.lastT)); this.lastT = t;
    this.out.gain.setTargetAtTime(dead || paused ? 0 : 1, t, 0.05);
    if (e.lay === "ev") {
      const f = 190 + sp * 62, a = dead ? 0 : 0.02 + load * 0.085 + Math.min(1, sp / 12) * 0.02;
      const set = (i, fq, g) => { this.m[i][0].frequency.setTargetAtTime(fq, t, 0.03); this.m[i][1].gain.setTargetAtTime(g, t, 0.05); };
      set(0, f, a); set(1, f * 1.012, a * 0.7); set(2, f * 3.02, a * (0.18 + load * 0.3)); set(3, 5200 + sp * 110 + load * 900, dead ? 0 : 0.0025 + load * 0.006);
      return;
    }
    const real = e.idle + rpm * (e.red - e.idle), x = Math.max(0, Math.min(1, (real - 1500) / 1300)), turbo = e.air !== "na", diesel = e.fuel === "diesel", carb = e.fuel === "carb";
    this.sl.playbackRate.setTargetAtTime(real / LOW_RPM, t, 0.03); this.sh.playbackRate.setTargetAtTime(real / HIGH_RPM, t, 0.03);
    const vol = 0.11 + load * 0.6 + rpm * 0.14;
    this.gl.gain.setTargetAtTime(vol * Math.cos(x * 1.5708), t, 0.05); this.gh.gain.setTargetAtTime(vol * Math.sin(x * 1.5708) * 0.85, t, 0.05);
    this.lp.frequency.setTargetAtTime((diesel ? 520 : 380) + rpm * 2600 + load * (turbo ? 1700 : 3200), t, 0.05);
    this.inf.frequency.setTargetAtTime(300 + rpm * 1100, t, 0.06); this.ing.gain.setTargetAtTime(load * load * (carb ? 0.2 : 0.07) * (0.4 + rpm), t, 0.06);
    if (this.sc) {
      // geared to the crank, so the pitch is the revs and nothing else; it is there at idle and screams under load
      const f = real * 0.4, a = (0.012 + Math.pow(load, 1.3) * 0.13) * (0.45 + rpm * 0.75);
      for (const [o, g, k] of this.sc) { o.frequency.setTargetAtTime(f * k, t, 0.03); g.gain.setTargetAtTime(a * (k === 2 ? 0.5 : 0.6), t, 0.05); }
      this.scf.frequency.setTargetAtTime(f * 1.5, t, 0.03); this.sf.frequency.setTargetAtTime(1800 + rpm * 2600, t, 0.05); this.sg.gain.setTargetAtTime(load * (0.3 + rpm) * 0.05, t, 0.05);
    }
    if (turbo) {
      // boost builds a moment behind the throttle and falls away fast; the whistle rides it
      const want = load * Math.max(0, Math.min(1, (rpm - 0.12) / 0.3)); this.boost += (want - this.boost) * Math.min(1, dt / (want > this.boost ? (e.air === "twin" ? 0.3 : 0.45) : 0.12));
      const b = this.boost;
      for (const [o, g, k] of this.wh) { o.frequency.setTargetAtTime((2100 + b * 6400 + rpm * 900) * k, t, 0.05); g.gain.setTargetAtTime(Math.pow(b, 1.6) * (diesel ? 0.03 : 0.02), t, 0.05); }
      this.hf.frequency.setTargetAtTime(3800 + b * 3200, t, 0.05); this.hg.gain.setTargetAtTime(b * b * 0.035, t, 0.05);
      if (this.peak == null || b > this.peak) this.peak = b;
      if (load < 0.12 && this.lastLoad >= 0.12 && this.peak > 0.4 && t > this.bovT && !dead && !paused) { this.bovT = t + 0.5; this.blowOff(this.peak, diesel); this.peak = 0; }
      if (load < 0.12) this.peak = Math.max(0, (this.peak || 0) - dt * 2);
    }
    // overrun: unburnt fuel popping in a hot exhaust when the throttle shuts at revs
    if (e.pops && load < 0.06 && rpm > 0.42 && t > this.popT && !dead && !paused) { this.popT = t + 0.06 + Math.random() * 0.22; if (Math.random() < 0.6) this.pop(0.4 + Math.random() * 0.6); }
    this.lastLoad = load;
  }
  // The turbo letting go: a petrol engine's blow-off valve sighs, a diesel's wastegate chatters ("stu-tu-tu").
  blowOff(k, flutter) {
    const c = this.c, t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise;
    f.type = "bandpass"; f.Q.value = 1.1; f.frequency.setValueAtTime(flutter ? 2400 : 5200, t); f.frequency.exponentialRampToValueAtTime(flutter ? 900 : 1700, t + 0.4);
    const a = 0.05 + k * 0.1; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.02);
    if (flutter) for (let i = 1; i <= 6; i++) { g.gain.exponentialRampToValueAtTime(a * 0.12, t + i * 0.055 - 0.02); g.gain.exponentialRampToValueAtTime(a * Math.pow(0.72, i), t + i * 0.055); }
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
    n.connect(f); f.connect(g); g.connect(this.out); n.start(t, Math.random()); n.stop(t + 0.5);
  }
  pop(k) {
    const c = this.c, t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise;
    f.type = "lowpass"; f.frequency.value = 500 + k * 900; g.gain.setValueAtTime(0.1 + k * 0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + k * 0.03);
    n.connect(f); f.connect(g); g.connect(this.out); n.start(t, Math.random()); n.stop(t + 0.1);
  }
  // k 0..1: the jet lit or not
  jet(k) { if (!this.jg) return; const t = this.c.currentTime; this.jg.gain.setTargetAtTime(k * 0.5, t, k ? 0.06 : 0.18); this.jg2.gain.setTargetAtTime(k * 0.16, t, k ? 0.06 : 0.18); this.jf.frequency.setTargetAtTime(k ? 620 : 300, t, 0.2); }
  stop() { const t = this.c.currentTime; this.out.gain.setTargetAtTime(0, t, 0.02); for (const n of this.nodes) { try { n.stop(t + 0.15); } catch (e) {} } setTimeout(() => { try { this.out.disconnect(); } catch (e) {} }, 400); }
}
