// The arena's crowd, synthesised (no sound files): a low murmur that is always there, a roar that swells with what the
// rig is doing, cheers sized to the trick just landed, applause after them, and a falling "ohhh" when a landing goes wrong.
//
// How a crowd is made here. Thousands of voices are not noise: each is a pitched shout that starts, wavers and stops,
// and the ear hears the sum as a roar with a vowel in it. So two loops are worked out once when the arena opens:
//   - `voices`: a few dozen shouting voices, each a soft buzz at its own wandering pitch with its own comings and
//     goings, summed. Played through filters set to the mouth's resonances it reads as "aaah" (cheer) or "ohh" (murmur).
//   - `claps`: a couple of thousand hand claps (short bursts of noise) scattered over three seconds.
// Everything heard is those two loops and the game's own noise loop through a few filters, with the levels moved by
// three numbers: the baseline, `excite` (what is happening now: air time, a flip in progress, a held wheelie) and
// `cheer` (set by a landed trick, then dying away). Loud is kept round and full instead of sharp: the top end is
// rolled off and nothing here is louder than the engine at full throttle.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

const SR = 32000;      // the loops' own sample rate: nothing in a crowd this far away is above a few kHz
function voicesLoop(secs, n, seed) {
  const sr = SR, len = Math.floor(sr * secs), d = new Float32Array(len);
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let v = 0; v < n; v++) {
    // one voice: a pitch between a low man's shout and a child's, sliding a little, heard in two or three bursts
    const f0 = 170 * Math.pow(2, R() * 1.7), bursts = 2 + ((R() * 3) | 0), amp = 0.5 + R() * 0.5;
    for (let b = 0; b < bursts; b++) {
      const start = Math.floor(R() * len), dur = Math.floor(sr * (0.35 + R() * 1.1)), bend = (R() - 0.35) * 0.25, vib = 4 + R() * 3, vd = 0.01 + R() * 0.02;
      let ph = R(), step = 0;
      for (let i = 0; i < dur; i++) {
        const t = i / dur, env = t < 0.25 ? Math.sin(Math.PI * 2 * t) : Math.pow(1 - (t - 0.25) / 0.75, 0.7);
        // the pitch is worked out every 64 samples (bend and vibrato are slow), the wave every sample
        if ((i & 63) === 0) step = f0 * (1 + bend * t + vd * Math.sin(6.283 * vib * i / sr)) / sr;
        ph += step; if (ph >= 1) ph -= 1;
        // a buzz rich in harmonics, as a shouting voice is: a sawtooth with its corner rounded, for the filters after it to shape
        const q = ph - 0.5, x = q * 2 * (1 - Math.pow(4 * q * q, 6));
        d[(start + i) % len] += x * env * amp;
      }
    }
  }
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(d[i])); const k = 0.9 / (pk || 1); for (let i = 0; i < len; i++) d[i] *= k;
  return d;
}
function clapsLoop(secs, n, seed) {
  const sr = SR, len = Math.floor(sr * secs), d = new Float32Array(len);
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let c = 0; c < n; c++) {
    const start = Math.floor(R() * len), dur = Math.floor(sr * (0.006 + R() * 0.012)), amp = 0.25 + R() * 0.75, tone = 0.25 + R() * 0.5; let lp = 0;
    for (let i = 0; i < dur; i++) { const w = R() * 2 - 1; lp += (w - lp) * tone; d[(start + i) % len] += lp * Math.exp(-5 * i / dur) * amp; }
  }
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(d[i])); const k = 0.9 / (pk || 1); for (let i = 0; i < len; i++) d[i] *= k;
  return d;
}

// The two loops, worked out ahead of time (the arena does it while the trail loads, so the first touch of the gas does not stutter).
export function bakeCrowd() { return { voices: voicesLoop(4, 90, 7), claps: clapsLoop(3, 2200, 13) }; }

export class CrowdSound {
  // ctx: the game's audio context; dest: where to play (the game's master gain); noise: the game's white noise loop; loops: from bakeCrowd()
  constructor(ctx, dest, noise, loops) {
    const c = this.c = ctx; this.nodes = []; this.srcs = [];
    this.excite = 0; this.cheerE = 0; this.cheerDecay = 1; this.clapE = 0; this.groanT = 0; this.lvl = 0;
    const out = this.out = c.createGain(); out.gain.value = 0;
    // the whole crowd is across the arena: roll the top off and let it sit behind the engine
    const air = c.createBiquadFilter(); air.type = "lowpass"; air.frequency.value = 5200; air.Q.value = 0.3; out.connect(air); air.connect(dest); this.nodes.push(out, air);
    const L = loops || bakeCrowd(), toBuf = d => { const b = c.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); return b; };
    const voices = this.voices = toBuf(L.voices), claps = toBuf(L.claps);
    const loop = (buf, rate, at) => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.playbackRate.value = rate; n.start(0, at % buf.duration); this.srcs.push(n); return n; };
    const chain = (src, type, f, q, gain) => { const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = gain; src.connect(fl); fl.connect(g); g.connect(out); this.nodes.push(fl, g); return [fl, g]; };
    // the murmur: the voices slowed and closed down to "ohh", and a bed of low noise under them
    const slow = loop(voices, 0.72, 0), mh = c.createBiquadFilter(); mh.type = "highpass"; mh.frequency.value = 300; mh.Q.value = 0.6; slow.connect(mh); this.nodes.push(mh);
    [, this.gMur] = chain(mh, "bandpass", 520, 0.9, 0);
    [, this.gBed] = chain(loop(noise, 1, 0.3), "bandpass", 520, 0.5, 0);
    // the roar: two copies of the voices at different speeds so no shout is heard twice together, through the two
    // resonances of an open mouth ("aah": about 800 and 1,250 Hz), and breath noise over them
    const a = loop(voices, 1, 1.1), b = loop(voices, 1.19, 2.6), hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 560; hp.Q.value = 0.6; a.connect(hp); this.nodes.push(hp);
    const hp2 = c.createBiquadFilter(); hp2.type = "highpass"; hp2.frequency.value = 760; hp2.Q.value = 0.6; b.connect(hp2); this.nodes.push(hp2);
    [this.fA1, this.gA1] = chain(hp, "bandpass", 800, 1.1, 0); [this.fA2, this.gA2] = chain(hp2, "bandpass", 1250, 1.3, 0);
    [this.fBr, this.gBr] = chain(loop(noise, 1, 1.2), "bandpass", 1500, 0.45, 0);
    [, this.gClap] = chain(loop(claps, 1, 0), "highpass", 700, 0.4, 0);
    this.wob = 0; this.wobT = 0;
  }
  // A cheer for a trick: k from 0 (a polite hand) to 1 (the place comes down).
  cheer(k) {
    k = clamp(k, 0, 1);
    if (k * 1.02 < this.cheerE) { this.clapE = Math.max(this.clapE, k); return; }      // a small one inside a big one changes nothing
    this.cheerE = Math.max(this.cheerE, k); this.cheerDecay = 0.9 + k * 2.6; this.clapE = Math.max(this.clapE, 0.25 + 0.75 * k); this.groanT = 0;
    if (k > 0.55) this._whistles(k);
  }
  // A landing that went wrong: the cheer is cut off and the crowd lets out a falling "ohhh".
  groan(k = 1) {
    const c = this.c, t = c.currentTime; if (t < (this._gAt || 0) + 1.2) return; this._gAt = t;
    this.cheerE *= 0.25; this.clapE = 0; this.excite *= 0.3; this.groanT = 1.4;
    // the voices loop once more, dropped a fourth and sliding down, through a closed "oh"
    const n = c.createBufferSource(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.voices; n.loop = true;
    n.playbackRate.setValueAtTime(0.86, t); n.playbackRate.exponentialRampToValueAtTime(0.56, t + 1.5);
    f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(640, t); f.frequency.exponentialRampToValueAtTime(400, t + 1.5);
    f2.type = "highpass"; f2.frequency.value = 240;
    const top = 0.9 + 1.1 * clamp(k, 0, 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(top, t + 0.22); g.gain.setValueAtTime(top, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.9);
    n.connect(f); f.connect(f2); f2.connect(g); g.connect(this.out); n.start(t, Math.random() * 3); n.stop(t + 2);
  }
  // a few people whistling through their fingers: quick rising notes, quiet, somewhere in the stands
  _whistles(k) {
    const c = this.c, t = c.currentTime, n = 1 + Math.round(k * 3);
    for (let i = 0; i < n; i++) { const o = c.createOscillator(), g = c.createGain(), t0 = t + 0.15 + Math.random() * 1.6, f = 1500 + Math.random() * 700, d = 0.22 + Math.random() * 0.25;
      o.type = "sine"; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * (1.25 + Math.random() * 0.3), t0 + d * 0.7); o.frequency.exponentialRampToValueAtTime(f * 1.1, t0 + d);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.012 + 0.012 * Math.random(), t0 + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(this.out); o.start(t0); o.stop(t0 + d + 0.02); }
  }
  // Every frame while the arena runs: `excite` is how much is going on right now (0 to 1).
  update(dt, excite) {
    const c = this.c, t = c.currentTime;
    this.excite += (clamp(excite, 0, 1) - this.excite) * Math.min(1, dt * (excite > this.excite ? 2.2 : 0.9));
    this.cheerE = Math.max(0, this.cheerE - dt / this.cheerDecay * Math.max(0.25, this.cheerE));
    this.clapE = Math.max(0, this.clapE - dt / (2.2 + this.cheerDecay));
    if (this.groanT > 0) this.groanT -= dt;
    // a crowd breathes: its level drifts a little all the time
    this.wobT -= dt; if (this.wobT <= 0) { this.wobT = 0.25 + Math.random() * 0.5; this.wobTo = Math.random(); } this.wob += ((this.wobTo || 0.5) - this.wob) * Math.min(1, dt * 2);
    const w = 0.85 + 0.3 * this.wob, hush = this.groanT > 0 ? 0.45 : 1;
    const loud = this.lvl = clamp(Math.max(this.cheerE, this.excite * 0.6) * hush, 0, 1), set = (g, v, tc = 0.09) => g.gain.setTargetAtTime(v, t, tc);
    set(this.gMur, (0.34 + 0.2 * this.excite) * w); set(this.gBed, 0.04 + 0.03 * this.excite);
    const pw = Math.pow(loud, 1.25); set(this.gA1, pw * 3.4 * w + this.excite * 0.1); set(this.gA2, pw * 2.5 * w);
    set(this.gBr, 0.008 + pw * 0.22); set(this.gClap, this.clapE * (0.14 + 0.2 * (1 - loud)) * hush, 0.15);
    // louder is also more open and a touch higher, as people go from "ooh" to "aaah"
    this.fA1.frequency.setTargetAtTime(700 + 170 * loud, t, 0.2); this.fA2.frequency.setTargetAtTime(1120 + 260 * loud, t, 0.2); this.fBr.frequency.setTargetAtTime(1300 + 900 * loud, t, 0.2);
    // heard only while the game is running: each frame renews the sound for half a second, so a pause fades it out
    const o = this.out.gain; o.cancelScheduledValues(t); o.setTargetAtTime(0.75, t, 0.12); o.setTargetAtTime(0, t + 0.5, 0.25);
  }
  dispose() { for (const n of this.srcs) { try { n.stop(); } catch (e) {} n.disconnect(); } for (const n of this.nodes) n.disconnect(); }
}
