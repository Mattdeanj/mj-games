// The arena's crowd, synthesised (no sound files): a low murmur of people talking that is always there, a roar that
// swells with what the rig is doing, cheers sized to the trick just landed, applause after them, and a falling "ohhh"
// when a landing goes wrong.
//
// How a crowd is made here: out of people. Every voice is sung by a small model of a throat and a mouth (`sing`):
// the buzz of the vocal folds at a pitch that moves, never quite steady from one cycle to the next, with breath in it,
// through the four resonances of a mouth saying a vowel, which move as the vowel changes. Men, women and children are
// the same model with a longer or shorter mouth and a lower or higher pitch. From that, once, while the arena loads:
//   - `talk`: a few dozen people talking (strings of syllables with pauses), far off. The murmur.
//   - `roar`: a few hundred shouts ("yeah!", "wooo!", "aaah!"), each starting, rising, falling and stopping. The cheer.
//   - `ohh`: a hundred people letting out one falling "ohhh". The groan.
//   - `shouts`: a handful of single voices close by, thrown in over a cheer so that people can be picked out of it.
//   - `claps`: a couple of thousand hand claps scattered over three seconds.
// The first three are given the echo of a big hall. The levels are moved by three numbers: the baseline, `excite` (what
// is happening now: air time, a flip in progress, a held wheelie) and `cheer` (set by a landed trick, then dying away).
// Nothing here is louder than the engine at full throttle.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

const SR = 22050;      // the loops' own sample rate: a mouth's resonances are all under 4 kHz
// the four resonances of a mouth on each vowel (Hz, an adult man), and how wide each is
const VOW = { a: [800, 1250, 2650, 3500], ae: [700, 1700, 2550, 3500], e: [520, 1900, 2600, 3500], i: [320, 2300, 3000, 3600], o: [500, 900, 2550, 3400], u: [350, 850, 2400, 3400], uh: [620, 1200, 2550, 3400], aw: [600, 950, 2600, 3400] };
const BW = [90, 110, 170, 260];
const rnd = seed => { let s = seed | 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; };
const at = (pts, t) => { let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++; const a = pts[i], b = pts[i + 1] || a, k = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0; return [a, b, k]; };

// One voice, added into d from sample `start` (wrapping round if `wrap`). v: dur (s), f0 (Hz), pitch [[t, times f0]...],
// vowels [[t, name]...] and env [[t, level]...] with t from 0 to 1, tract (mouth length: 1 a man, 1.17 a woman, 1.3 a
// child), tilt (Hz: how bright the buzz is, a shout is brighter than talk), breath (0 to 1), rough (cycle to cycle
// unsteadiness), amp.
function sing(d, start, wrap, v, R) {
  const sr = SR, n = Math.floor(v.dur * sr), len = d.length, tk = 1 - Math.exp(-6.283 * v.tilt / sr);
  const b1 = [0, 0, 0, 0], b2 = [0, 0, 0, 0], g = [0, 0, 0, 0], y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0];
  let ph = R(), step = 0, stepTo = 0, jit = 0, shim = 1, lp = 0, prev = 0, env = 0, envTo = 0, br = v.breath;
  const vibF = 4.5 + R() * 2, vibD = v.vib || 0;
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {      // the slow things, every millisecond and a half: pitch, the mouth's shape, loudness
      const t = i / n, [pa, pb, pk] = at(v.pitch, t), f0 = v.f0 * (pa[1] + (pb[1] - pa[1]) * pk) * (1 + vibD * Math.sin(6.283 * vibF * i / sr));
      stepTo = f0 / sr; if (!i) step = stepTo;
      const [va, vb, vk] = at(v.vowels, t), A = VOW[va[1]], B = VOW[vb[1]];
      for (let k = 0; k < 4; k++) {
        let F = (A[k] + (B[k] - A[k]) * vk) * (v.tract || 1); if (k === 0 && F < f0 * 1.02) F = f0 * 1.02;      // a high note opens the mouth to meet it
        F = Math.min(F, sr * 0.45); const r = Math.exp(-3.1416 * BW[k] * (1 + 0.4 * br) / sr); b1[k] = 2 * r * Math.cos(6.2832 * F / sr); b2[k] = -r * r; g[k] = 1 - b1[k] - b2[k];
      }
      const [ea, eb, ek] = at(v.env, t); envTo = (ea[1] + (eb[1] - ea[1]) * ek) * v.amp;
    }
    env += (envTo - env) * 0.01; step += (stepTo - step) * 0.004;      // nothing in a throat moves in a straight line with corners
    ph += step * (1 + jit); if (ph >= 1) { ph -= 1; jit = (R() - 0.5) * v.rough; shim = 1 + (R() - 0.5) * v.rough * 4; }
    // the folds: a buzz that snaps shut once a cycle, and breath that hisses most while they are open
    let x = (2 * ph - 1) * shim * (1 - br) + (R() * 2 - 1) * br * (ph < 0.6 ? 1.6 : 0.5);
    lp += (x - lp) * tk; x = lp;
    for (let k = 0; k < 4; k++) { const y = g[k] * x + b1[k] * y1[k] + b2[k] * y2[k]; y2[k] = y1[k]; y1[k] = y; x = y; }
    const o = x - prev; prev = x;      // out of the lips
    const j = start + i; if (j < len) d[j] += o * env; else if (wrap) d[j % len] += o * env;
  }
}
// Who is shouting: a man, a woman or a child, and how.
function person(R) { const k = R(); return k < 0.5 ? { f0: 120 + R() * 60, tract: 0.96 + R() * 0.1 } : k < 0.88 ? { f0: 200 + R() * 80, tract: 1.12 + R() * 0.1 } : { f0: 270 + R() * 70, tract: 1.26 + R() * 0.1 }; }
function shout(R, kind) {
  const p = person(R), k = kind || (R() < 0.4 ? "yeah" : R() < 0.2 ? "woo" : R() < 0.2 ? "wow" : R() < 0.15 ? "hey" : "aah"), v = { tract: p.tract, amp: 0.25 + Math.pow(R(), 3) * 1.5, rough: 0.02 + R() * 0.05, breath: 0.1 + R() * 0.2, tilt: 2000 + R() * 1600, vib: 0.003 + R() * 0.004 };
  if (k === "yeah") { v.dur = 0.5 + R() * 0.8; v.f0 = p.f0 * (1.45 + R() * 0.5); v.pitch = [[0, 0.85], [0.18, 1.12], [0.5, 1], [1, 0.72 + R() * 0.15]]; v.vowels = [[0, "i"], [0.1, "e"], [0.35, "ae"], [1, "a"]]; v.env = [[0, 0], [0.06, 1], [0.55, 0.8], [1, 0]]; }
  else if (k === "woo") { v.dur = 0.45 + R() * 0.7; v.f0 = Math.min(820, p.f0 * (2.4 + R() * 0.8)); v.pitch = [[0, 0.6], [0.2, 1.1], [0.45, 1], [1, 0.45 + R() * 0.2]]; v.amp *= 0.4; v.vowels = [[0, "u"], [1, "u"]]; v.env = [[0, 0], [0.1, 1], [0.7, 0.85], [1, 0]]; v.breath *= 1.3; v.tilt = 1500 + R() * 800; }
  else if (k === "wow") { v.dur = 0.5 + R() * 0.5; v.f0 = p.f0 * (1.5 + R() * 0.5); v.pitch = [[0, 0.8], [0.3, 1.15], [1, 0.7]]; v.vowels = [[0, "u"], [0.3, "a"], [0.7, "a"], [1, "u"]]; v.env = [[0, 0], [0.15, 1], [0.7, 0.8], [1, 0]]; }
  else if (k === "hey") { v.dur = 0.3 + R() * 0.3; v.f0 = p.f0 * (1.6 + R() * 0.5); v.pitch = [[0, 1], [0.3, 1.1], [1, 0.85]]; v.vowels = [[0, "e"], [0.6, "e"], [1, "i"]]; v.env = [[0, 0], [0.08, 1], [0.6, 0.8], [1, 0]]; v.breath += 0.15; }
  else { v.dur = 0.9 + R() * 1.4; v.f0 = p.f0 * (1.5 + R() * 0.6); v.pitch = [[0, 0.9], [0.12, 1.06], [0.7, 1], [1, 0.82]]; v.vowels = [[0, "uh"], [0.12, "a"], [0.8, "a"], [1, "uh"]]; v.env = [[0, 0], [0.08, 1], [0.3, 0.75 + R() * 0.25], [0.75, 0.7], [1, 0]]; }
  return v;
}
// The echo of a big hall, laid into a buffer (a few delays feeding back on themselves). A loop is gone round twice so that its end runs into its start.
function hall(d, wet, secs, loop) {
  const sr = SR, n = d.length, out = new Float32Array(n), combs = [1557, 1617, 1491, 1422, 1277].map(k => Math.round(k * sr / 44100 * 1.5)), aps = [225, 556].map(k => Math.round(k * sr / 44100));
  const cb = combs.map(k => ({ b: new Float32Array(k), i: 0, fb: Math.pow(0.001, k / sr / secs), lp: 0 })), ab = aps.map(k => ({ b: new Float32Array(k), i: 0 }));
  for (let pass = loop ? 0 : 1; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const x = d[i]; let w = 0;
    for (const c of cb) { const y = c.b[c.i]; c.lp += (y - c.lp) * 0.6; c.b[c.i] = x + c.lp * c.fb; if (++c.i >= c.b.length) c.i = 0; w += y; }
    w *= 0.2;
    for (const a of ab) { const y = a.b[a.i], v = w + y * 0.5; a.b[a.i] = v; if (++a.i >= a.b.length) a.i = 0; w = y - v * 0.5; }
    if (pass) out[i] = x * (1 - wet) + w * wet;
  }
  return out;
}
const level = (d, to) => { let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i]; const k = to / (Math.sqrt(q / d.length) || 1); for (let i = 0; i < d.length; i++) d[i] *= k; return d; };

// People talking, far off: each says a run of syllables, stops, and starts again.
function talkLoop(secs, n, seed) {
  const d = new Float32Array(Math.floor(SR * secs)), R = rnd(seed), names = Object.keys(VOW);
  for (let p = 0; p < n; p++) {
    const who = person(R), amp = 0.3 + R() * 0.4; let t = R() * secs;      // nobody near enough to follow (made-up syllables heard close are babble): all of them are the room
    for (let said = 0; said < secs * 0.62;) {
      const syl = 3 + (R() * 6 | 0), dur = syl * (0.15 + R() * 0.08), pitch = [], vowels = [], env = [];
      for (let k = 0; k < syl; k++) { const a = k / syl, b = (k + 1) / syl, m = (a + b) / 2, acc = 1.12 - 0.22 * a + (R() < 0.3 ? 0.14 : 0) + (R() - 0.5) * 0.08;
        pitch.push([m, acc]); vowels.push([a + (b - a) * 0.3, names[R() * names.length | 0]]); env.push([a, 0.08], [m - (b - a) * 0.15, 0.6 + R() * 0.4], [m + (b - a) * 0.2, 0.5], [b, R() < 0.3 ? 0 : 0.12]); }
      env.push([1, 0]);
      // some syllables start on a hiss or a tap of the tongue (s, t, k, f)
      for (let k = 0; k < syl; k++) if (R() < 0.4) sing(d, Math.floor((t + dur * k / syl) * SR) % d.length, true, { dur: 0.04 + R() * 0.06, f0: 200, tract: 1.35 + R() * 0.3, pitch: [[0, 1], [1, 1]], vowels: [[0, "i"], [1, "e"]], env: [[0, 0], [0.3, 1], [1, 0]], amp: amp * 0.22, rough: 0, breath: 1, tilt: 6000, vib: 0 }, R);
      sing(d, Math.floor(t * SR) % d.length, true, { dur, f0: who.f0 * (0.95 + R() * 0.2), tract: who.tract, pitch, vowels, env, amp, rough: 0.03, breath: 0.12 + R() * 0.1, tilt: 350 + R() * 300, vib: 0 }, R);
      said += dur; t += dur + 0.25 + R() * 1.1;
    }
  }
  return level(hall(d, 0.75, 1.8, true), 0.1);
}
function roarLoop(secs, n, seed) {
  const d = new Float32Array(Math.floor(SR * secs)), R = rnd(seed);
  for (let p = 0; p < n; p++) sing(d, Math.floor(R() * d.length), true, shout(R), R);
  return level(hall(d, 0.3, 1.7, true), 0.1);
}
// One falling "ohhh" from a hundred people, not quite together.
function ohhShot(n, seed) {
  const d = new Float32Array(Math.floor(SR * 3.6)), R = rnd(seed);
  for (let p = 0; p < n; p++) { const who = person(R), late = R() * R() * 0.45, fall = 0.62 + R() * 0.14;
    sing(d, Math.floor(late * SR), false, { dur: 1.0 + R() * 0.9, f0: who.f0 * (1.25 + R() * 0.3), tract: who.tract, pitch: [[0, 1.05], [0.12, 1], [1, fall]], vowels: [[0, "o"], [0.5, "o"], [1, "aw"]], env: [[0, 0], [0.1, 1], [0.45, 0.8], [1, 0]], amp: 0.4 + R() * 0.6, rough: 0.03, breath: 0.15 + R() * 0.15, tilt: 1100 + R() * 700, vib: 0.008 }, R); }
  return level(hall(d, 0.4, 1.6, false), 0.07);
}
// Single voices close by.
function shoutShots(seed) {
  const R = rnd(seed), out = [];
  for (const kind of ["woo", "yeah", "wow", "aah", "yeah", "woo", "hey", "yeah", "wow", "aah"]) { const d = new Float32Array(Math.floor(SR * 2.4)), v = shout(R, kind); v.amp = 1; sing(d, 200, false, v, R); out.push(level(hall(d, 0.25, 1.2, false), 0.09)); }
  return out;
}
function clapsLoop(secs, n, seed) {
  const sr = SR, len = Math.floor(sr * secs), d = new Float32Array(len), R = rnd(seed);
  for (let c = 0; c < n; c++) {
    // a clap: a snap of noise ringing for a few thousandths of a second in the hollow of the hands (1 to 2.5 kHz)
    const start = Math.floor(R() * len), dur = Math.floor(sr * (0.008 + R() * 0.014)), amp = 0.25 + R() * 0.75, F = 1000 + R() * 1500, r = 0.9, b1 = 2 * r * Math.cos(6.2832 * F / sr), b2 = -r * r; let y1 = 0, y2 = 0;
    for (let i = 0; i < dur; i++) { const y = (R() * 2 - 1) * Math.exp(-6 * i / dur) + b1 * y1 + b2 * y2; y2 = y1; y1 = y; d[(start + i) % len] += y * amp; }
  }
  return level(hall(d, 0.3, 1.2, true), 0.1);
}

// The loops, worked out ahead of time (the arena does it while the trail loads, so the first touch of the gas does not stutter).
export function bakeCrowd() { return { talk: talkLoop(7, 60, 5), roar: roarLoop(6, 240, 7), ohh: ohhShot(100, 11), shouts: shoutShots(17), claps: clapsLoop(3, 2200, 13) }; }

export class CrowdSound {
  // ctx: the game's audio context; dest: where to play (the game's master gain); noise: the game's white noise loop; loops: from bakeCrowd()
  constructor(ctx, dest, noise, loops) {
    const c = this.c = ctx; this.nodes = []; this.srcs = [];
    this.excite = 0; this.cheerE = 0; this.cheerDecay = 1; this.clapE = 0; this.groanT = 0; this.lvl = 0; this.shoutT = 2;
    const out = this.out = c.createGain(); out.gain.value = 0; out.connect(dest); this.nodes.push(out);
    const L = loops || bakeCrowd(), toBuf = d => { const b = c.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); return b; };
    this.ohh = toBuf(L.ohh); this.shouts = L.shouts.map(toBuf);
    const loop = (buf, rate, at) => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.playbackRate.value = rate; n.start(0, at % buf.duration); this.srcs.push(n); return n; };
    const chain = (src, type, f, q, gain) => { const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = gain; src.connect(fl); fl.connect(g); g.connect(out); this.nodes.push(fl, g); return [fl, g]; };
    // the murmur: people talking, heard from across the arena (the top rolled off), and the air of a big room under them
    [, this.gMur] = chain(loop(toBuf(L.talk), 1, 0), "lowpass", 1500, 0.5, 0);
    [, this.gBed] = chain(loop(noise, 1, 0.3), "bandpass", 420, 0.5, 0);
    // the roar: the shouts twice over, the second copy a little slower (bigger people, and no shout heard twice together).
    // Quiet, it is heard through a closed filter, an "oooh"; the louder it gets the more it opens
    const roar = toBuf(L.roar);
    [this.fA1, this.gA1] = chain(loop(roar, 1, 1.1), "lowpass", 1200, 0.5, 0); [this.fA2, this.gA2] = chain(loop(roar, 0.9, 3.7), "lowpass", 1200, 0.5, 0);
    [, this.gClap] = chain(loop(toBuf(L.claps), 1, 0), "highpass", 500, 0.4, 0);
    this.wob = 0; this.wobT = 0;
  }
  // A cheer for a trick: k from 0 (a polite hand) to 1 (the place comes down).
  cheer(k) {
    k = clamp(k, 0, 1);
    if (k * 1.02 < this.cheerE) { this.clapE = Math.max(this.clapE, k); return; }      // a small one inside a big one changes nothing
    this.cheerE = Math.max(this.cheerE, k); this.cheerDecay = 0.9 + k * 2.6; this.clapE = Math.max(this.clapE, 0.25 + 0.75 * k); this.groanT = 0;
    const n = 2 + Math.round(k * 7); for (let i = 0; i < n; i++) this._shout(0.05 + Math.random() * (0.6 + k * 1.8), 0.6 + 0.6 * k);
  }
  // one voice close by, somewhere in the stands
  _shout(after, vol) {
    const c = this.c, t = c.currentTime + after, n = c.createBufferSource(), g = c.createGain(); n.buffer = this.shouts[Math.random() * this.shouts.length | 0]; n.playbackRate.value = 0.9 + Math.random() * 0.22; g.gain.value = vol * (0.5 + Math.random() * 0.6);
    let last = g; if (c.createStereoPanner) { last = c.createStereoPanner(); last.pan.value = Math.random() * 1.6 - 0.8; g.connect(last); }
    n.connect(g); last.connect(this.out); n.start(t); n.onended = () => { n.disconnect(); g.disconnect(); last.disconnect(); };
  }
  // A landing that went wrong: the cheer is cut off and the crowd lets out a falling "ohhh".
  groan(k = 1) {
    const c = this.c, t = c.currentTime; if (t < (this._gAt || 0) + 1.2) return; this._gAt = t;
    this.cheerE *= 0.25; this.clapE = 0; this.excite *= 0.3; this.groanT = 1.4;
    const n = c.createBufferSource(), g = c.createGain(); n.buffer = this.ohh; n.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = 0.5 + 0.9 * clamp(k, 0, 1);
    n.connect(g); g.connect(this.out); n.start(t); n.onended = () => { n.disconnect(); g.disconnect(); };
  }
  // Every frame while the arena runs: `excite` is how much is going on right now (0 to 1).
  update(dt, excite) {
    const c = this.c, t = c.currentTime;
    this.excite += (clamp(excite, 0, 1) - this.excite) * Math.min(1, dt * (excite > this.excite ? 2.2 : 0.9));
    this.cheerE = Math.max(0, this.cheerE - dt / this.cheerDecay * Math.max(0.25, this.cheerE));
    this.clapE = Math.max(0, this.clapE - dt / (2.2 + this.cheerDecay));
    if (this.groanT > 0) this.groanT -= dt;
    // a crowd breathes: its level drifts a little all the time
    this.wobT -= dt; if (this.wobT <= 0) { this.wobT = 1 + Math.random() * 1.5; this.wobTo = Math.random(); } this.wob += ((this.wobTo || 0.5) - this.wob) * Math.min(1, dt * 0.8);
    const w = 0.92 + 0.16 * this.wob, hush = this.groanT > 0 ? 0.45 : 1;
    const loud = this.lvl = clamp(Math.max(this.cheerE, this.excite * 0.6) * hush, 0, 1), set = (g, v, tc = 0.09) => g.gain.setTargetAtTime(v, t, tc);
    set(this.gMur, (MUR + MUR * 0.5 * this.excite) * w * (1 - 0.5 * loud)); set(this.gBed, 0.03);
    const pw = Math.pow(loud, 1.25); set(this.gA1, (pw * ROAR + this.excite * ROAR * 0.04) * w); set(this.gA2, (pw * ROAR * 0.8 + this.excite * ROAR * 0.04) * w);
    set(this.gClap, this.clapE * (0.5 + 0.7 * (1 - loud)) * hush * CLAP, 0.15);
    // louder is also more open: people go from "oooh" to "aaah"
    const open = 2000 + 4500 * Math.pow(loud, 0.7); this.fA1.frequency.setTargetAtTime(open, t, 0.2); this.fA2.frequency.setTargetAtTime(open, t, 0.2);
    // now and then somebody shouts by themselves while something is going on
    this.shoutT -= dt * (0.3 + loud * 3); if (this.shoutT <= 0) { this.shoutT = 1.5 + Math.random() * 3; this._shout(0, loud > 0.12 ? 0.35 + 0.6 * loud : 0.1); }      // and, far off and seldom, even when nothing is
    // heard only while the game is running: each frame renews the sound for half a second, so a pause fades it out
    const o = this.out.gain; o.cancelScheduledValues(t); o.setTargetAtTime(0.75, t, 0.12); o.setTargetAtTime(0, t + 0.5, 0.25);
  }
  dispose() { for (const n of this.srcs) { try { n.stop(); } catch (e) {} n.disconnect(); } for (const n of this.nodes) n.disconnect(); }
}
const MUR = 0.3, ROAR = 2.6, CLAP = 0.6;      // how loud the talk, the roar and the applause are against each other
