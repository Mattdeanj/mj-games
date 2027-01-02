// What the animals sound like, worked out here and not recorded: a throat is a buzz of air pressure pushed through a few hollows that ring.
// Each call is drawn once into a buffer, sample by sample, and then only played. Nobody has a recording of a T-Rex; what is known is that its
// nearest living kin, crocodiles and big birds, boom with the mouth shut, so there is a boom under the roar that is felt more than heard.
const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
// f: the pitch over the call (points from 0 to 1 of it), Hz · rings: [Hz, how narrow, how loud] · rough: how much it growls · growl: how fast, Hz · air: breath in it · boom: [Hz, how loud] · env: loudness over the call
// a horse's: a whinny that starts high, shakes and runs down the scale; a snort through the nose; a squeal
const horse = k => ({
  roar: { T: 1.7, f: [[0, 560 * k], [0.08, 980 * k], [0.22, 1060 * k], [0.55, 760 * k], [0.8, 520 * k], [1, 330 * k]], rings: [[1050, 5, 1], [1900, 6, 0.7], [3100, 7, 0.35]], rough: 0.5, growl: 13, air: 0.28, boom: [90, 0], env: [[0, 0], [0.05, 0.9], [0.5, 1], [0.8, 0.55], [1, 0]] },
  grunt: { T: 0.55, f: [[0, 95], [0.3, 120], [1, 70]], rings: [[420, 2, 0.7], [1300, 2, 0.6], [2600, 2, 0.35]], rough: 0.75, growl: 24, air: 1.5, boom: [70, 0.1], env: [[0, 0], [0.08, 1], [0.35, 0.75], [1, 0]] },
  pain: { T: 0.6, f: [[0, 900 * k], [0.2, 1380 * k], [1, 760 * k]], rings: [[1250, 6, 1], [2500, 6, 0.6]], rough: 0.35, growl: 31, air: 0.35, boom: [90, 0.05], env: [[0, 0], [0.07, 1], [0.5, 0.7], [1, 0]] }
});
export const CALLS = {
  "cowboy": horse(0.9), "princess": horse(1.06),
  // a long hollow call that climbs, breaks and booms across a valley
  "tamarack": {
    roar: { T: 2.4, f: [[0, 58], [0.25, 84], [0.5, 132], [0.62, 150], [0.7, 92], [1, 48]], rings: [[170, 7, 1], [390, 7, 0.8], [820, 7, 0.3]], rough: 0.35, growl: 13, air: 0.3, boom: [33, 0.6], env: [[0, 0], [0.1, 0.5], [0.45, 0.9], [0.62, 1], [0.7, 0.6], [0.85, 0.4], [1, 0]] },
    grunt: { T: 0.55, f: [[0, 60], [0.3, 78], [1, 42]], rings: [[150, 5, 1], [340, 5, 0.6]], rough: 0.5, growl: 18, air: 0.4, boom: [36, 0.55], env: [[0, 0], [0.1, 1], [0.5, 0.6], [1, 0]] },
    pain: { T: 0.9, f: [[0, 96], [0.2, 150], [1, 60]], rings: [[240, 6, 1], [610, 6, 0.7]], rough: 0.5, growl: 22, air: 0.4, boom: [40, 0.3], env: [[0, 0], [0.08, 1], [0.5, 0.7], [1, 0]] }
  },
  // a rasp that climbs out of a deep chest, tears open at the top and falls away in gravel
  "caldera": {
    roar: { T: 2.5, f: [[0, 48], [0.12, 92], [0.3, 176], [0.42, 158], [0.6, 128], [0.8, 74], [1, 36]], rings: [[190, 5, 1], [470, 6, 0.95], [1080, 6, 0.55], [2500, 5, 0.24]], rough: 0.68, growl: 23, air: 0.75, boom: [34, 0.7], env: [[0, 0], [0.07, 0.6], [0.28, 1], [0.55, 0.95], [0.8, 0.5], [1, 0]] },
    grunt: { T: 0.5, f: [[0, 62], [0.25, 86], [1, 40]], rings: [[170, 4, 1], [430, 5, 0.6], [1900, 2, 0.16]], rough: 0.6, growl: 21, air: 0.7, boom: [38, 0.5], env: [[0, 0], [0.12, 1], [0.5, 0.6], [1, 0]] },
    pain: { T: 0.85, f: [[0, 130], [0.2, 235], [1, 70]], rings: [[290, 6, 1], [840, 6, 0.8], [2100, 5, 0.3]], rough: 0.55, growl: 27, air: 0.55, boom: [42, 0.25], env: [[0, 0], [0.08, 1], [0.5, 0.7], [1, 0]] }
  },
  // from deep water: two slow falling tones, like a ship's hull working, with a hiss of steam behind them
  "undertow": {
    roar: { T: 2.5, f: [[0, 88], [0.2, 74], [0.45, 52], [0.5, 96], [0.75, 60], [1, 34]], rings: [[130, 9, 1], [290, 9, 0.9], [1900, 2, 0.16]], rough: 0.25, growl: 9, air: 0.55, boom: [28, 0.7], env: [[0, 0], [0.08, 0.9], [0.4, 0.7], [0.47, 0.2], [0.53, 1], [0.8, 0.6], [1, 0]] },
    grunt: { T: 0.6, f: [[0, 50], [1, 36]], rings: [[140, 6, 1], [2400, 1.6, 0.4]], rough: 0.3, growl: 11, air: 0.9, boom: [31, 0.5], env: [[0, 0], [0.15, 1], [0.6, 0.6], [1, 0]] },
    pain: { T: 0.9, f: [[0, 130], [0.3, 88], [1, 46]], rings: [[220, 8, 1], [540, 7, 0.7], [2200, 2, 0.3]], rough: 0.35, growl: 14, air: 0.6, boom: [34, 0.35], env: [[0, 0], [0.08, 1], [0.5, 0.7], [1, 0]] }
  },
  "t-rex": {
    roar: { T: 2.3, f: [[0, 62], [0.18, 108], [0.5, 96], [0.8, 64], [1, 40]], rings: [[210, 5, 1], [520, 6, 0.8], [1150, 7, 0.42], [2300, 6, 0.16]], rough: 0.6, growl: 27, air: 0.5, boom: [38, 0.55], env: [[0, 0], [0.05, 0.7], [0.2, 1], [0.6, 0.9], [0.85, 0.4], [1, 0]] },
    grunt: { T: 0.42, f: [[0, 74], [0.3, 88], [1, 46]], rings: [[180, 4, 1], [420, 5, 0.6], [900, 6, 0.2]], rough: 0.5, growl: 31, air: 0.45, boom: [44, 0.4], env: [[0, 0], [0.1, 1], [0.5, 0.6], [1, 0]] },
    pain: { T: 0.7, f: [[0, 120], [0.2, 170], [1, 70]], rings: [[300, 5, 1], [760, 6, 0.8], [1700, 6, 0.35]], rough: 0.55, growl: 36, air: 0.5, boom: [50, 0.2], env: [[0, 0], [0.08, 1], [0.5, 0.7], [1, 0]] }
  },
  // the wheezing honks a hippo laughs with, deep and dry
  "hippo": {
    roar: { T: 2.1, f: [[0, 95], [0.1, 150], [0.3, 120], [0.45, 85], [0.52, 130], [0.7, 105], [1, 62]], rings: [[260, 5, 1], [560, 6, 0.75], [1050, 6, 0.3]], rough: 0.7, growl: 21, air: 0.35, boom: [48, 0.5], env: [[0, 0], [0.05, 1], [0.34, 0.9], [0.44, 0.15], [0.52, 0.9], [0.7, 0.7], [0.78, 0.2], [0.84, 0.6], [1, 0]] },
    grunt: { T: 0.38, f: [[0, 90], [0.3, 120], [1, 62]], rings: [[230, 4, 1], [500, 5, 0.55]], rough: 0.65, growl: 26, air: 0.4, boom: [52, 0.4], env: [[0, 0], [0.1, 1], [0.5, 0.6], [1, 0]] },
    pain: { T: 0.7, f: [[0, 150], [0.2, 215], [1, 95]], rings: [[330, 5, 1], [800, 6, 0.7], [1500, 6, 0.25]], rough: 0.6, growl: 30, air: 0.45, boom: [55, 0.2], env: [[0, 0], [0.08, 1], [0.5, 0.7], [1, 0]] }
  },
  // a bull crocodile's bellow: a rattle too low to have a note, and a hiss over it
  "crocodile": {
    roar: { T: 1.9, f: [[0, 34], [0.2, 52], [0.7, 46], [1, 30]], rings: [[150, 4, 1], [330, 5, 0.6], [2600, 2, 0.12]], rough: 0.8, growl: 17, air: 0.8, boom: [30, 0.7], env: [[0, 0], [0.12, 0.8], [0.5, 1], [0.8, 0.5], [1, 0]] },
    grunt: { T: 0.5, f: [[0, 40], [1, 34]], rings: [[900, 1.6, 0.5], [3200, 1.6, 0.7]], rough: 0.3, growl: 15, air: 1.3, boom: [40, 0.15], env: [[0, 0], [0.15, 1], [0.6, 0.6], [1, 0]] },
    pain: { T: 0.6, f: [[0, 70], [0.25, 105], [1, 50]], rings: [[260, 5, 1], [700, 5, 0.6], [2800, 2, 0.4]], rough: 0.7, growl: 24, air: 0.9, boom: [45, 0.25], env: [[0, 0], [0.1, 1], [0.5, 0.7], [1, 0]] }
  },
  // a big bird's: a rasping shriek that breaks, and a bark
  "utahraptor": {
    roar: { T: 0.95, f: [[0, 330], [0.12, 620], [0.45, 700], [0.7, 520], [1, 260]], rings: [[900, 6, 1], [1900, 7, 0.9], [3300, 7, 0.5], [5200, 6, 0.2]], rough: 0.55, growl: 62, air: 0.55, boom: [95, 0.12], env: [[0, 0], [0.05, 0.9], [0.5, 1], [0.8, 0.5], [1, 0]] },
    grunt: { T: 0.2, f: [[0, 260], [0.3, 430], [1, 190]], rings: [[620, 5, 1], [1500, 6, 0.7], [2900, 6, 0.3]], rough: 0.5, growl: 70, air: 0.5, boom: [90, 0.15], env: [[0, 0], [0.12, 1], [0.5, 0.6], [1, 0]] },
    pain: { T: 0.45, f: [[0, 700], [0.25, 980], [1, 420]], rings: [[1100, 6, 1], [2300, 7, 0.8], [4100, 6, 0.4]], rough: 0.4, growl: 75, air: 0.45, boom: [95, 0.05], env: [[0, 0], [0.08, 1], [0.5, 0.7], [1, 0]] }
  }
};
const at = (u, K) => { for (let i = 1; i < K.length; i++) if (u < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * (u - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return K[K.length - 1][1]; };
// One call as plain numbers, -1 to 1 (also what tests/beast-sound.mjs looks at).
export function voice(C, rate = 22050, seed = 7) {
  const n = Math.round(C.T * rate), out = new Float32Array(n); let s = seed, ph = 0, ph2 = 0, gp = 0, bp = 0, drift = 0, last = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647 * 2 - 1, R = C.rings.map(([f, q, a]) => { const w = TAU * f / rate, k = Math.exp(-w / (2 * q)); return { a, b1: 2 * k * Math.cos(w), b2: -k * k, g: (1 - k) * 2.2, x: 0, y: 0 }; });
  for (let i = 0; i < n; i++) {
    const u = i / n; drift += (r() - drift) * 0.002; const f = at(u, C.f) * (1 + drift * 1.6); ph = (ph + f / rate) % 1; ph2 = (ph2 + f * 0.503 / rate) % 1; gp += C.growl * (1 + drift * 3) / rate; bp += (C.boom[0] * (0.8 + 0.4 * at(u, C.env))) / rate;
    const pulse = ph < 0.62 ? Math.sin(Math.PI * ph / 0.62) ** 2 : -0.35 * Math.sin(Math.PI * (ph - 0.62) / 0.38), sub = ph2 < 0.5 ? 1 : -1, rough = 1 - C.rough * (0.5 + 0.5 * Math.sin(TAU * gp + 1.5 * Math.sin(TAU * gp * 0.37))), air = r() * C.air * (0.35 + 0.65 * Math.max(0, pulse)); let x = (pulse + sub * 0.22 * C.rough) * rough + air, y = x * 0.1;
    for (const q of R) { const z = x * q.g + q.b1 * q.x + q.b2 * q.y; q.y = q.x; q.x = z; y += z * q.a; }
    y = y * at(u, C.env) + Math.sin(TAU * bp) * C.boom[1] * at(u, C.env); last += (Math.tanh(y * 1.5) - last) * 0.85; out[i] = last;
  }
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.95 / (top || 1) * Math.min(1, i / 60, (n - i) / 400); return out;
}
const bank = new WeakMap();
const sample = (c, id, what) => { let B = bank.get(c); if (!B) bank.set(c, B = {}); const k = id + what; if (B[k]) return B[k]; const C = CALLS[id] && CALLS[id][what]; if (!C) return null; const d = voice(C), b = c.createBuffer(1, d.length, 22050); b.getChannelData(0).set(d); return B[k] = b; };
// s: the game's sound (js/audio.js). far: metres away
export function call(s, id, what, loud = 1, far = 0, rate = 1) {
  const c = s && s.ctx; if (!c || !s.master || s.on === false) return; const b = sample(c, id, what), vol = loud * 0.75 / (1 + far * far / 1600); if (!b || vol < 0.02) return; const o = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); o.buffer = b; o.playbackRate.value = rate * (0.94 + Math.random() * 0.12); f.type = "lowpass"; f.frequency.value = clamp(9000 - far * 90, 900, 9000); g.gain.value = vol; o.connect(f); f.connect(g); g.connect(s.master); o.start();
}
// Short noises: jaws that meet, a tail through the air, a splash of spit in it.
export function snap(s, hard, far = 0) { const c = s && s.ctx; if (!c || !s.buf || s.on === false) return; const t = c.currentTime, v = (0.1 + 0.3 * hard) / (1 + far * 0.07); if (v < 0.02) return; for (const [f0, f1, T, a, q] of [[1500, 500, 0.05, 1, 1.4], [320, 110, 0.12, 1.3, 1]]) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + T); g.gain.setValueAtTime(v * a, t); g.gain.exponentialRampToValueAtTime(0.0006, t + T); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, Math.random()); n.stop(t + T + 0.02); } }
// A jet of steam, T seconds of it
export function hiss(s, T, far = 0) { const c = s && s.ctx; if (!c || !s.buf || s.on === false) return; const t = c.currentTime, v = 0.3 / (1 + far * 0.03); if (v < 0.02) return; for (const [f0, q, a] of [[2600, 0.7, 1], [240, 0.8, 1.3]]) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; n.loop = true; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(f0 * 0.6, t); f.frequency.linearRampToValueAtTime(f0, t + 0.3); g.gain.setValueAtTime(0.0006, t); g.gain.linearRampToValueAtTime(v * a, t + 0.16); g.gain.setValueAtTime(v * a, t + T * 0.85); g.gain.linearRampToValueAtTime(0.0006, t + T); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, Math.random()); n.stop(t + T + 0.05); } }
// A hoof on the ground: a hollow knock, sharper on rock and road, duller in the soft. hard: 0 to 1
export function clop(s, hard, firm, far = 0) { const c = s && s.ctx; if (!c || !s.buf || s.on === false) return; const t = c.currentTime, v = (0.05 + 0.16 * hard) / (1 + far * 0.08); if (v < 0.012) return; const f0 = (firm ? 1050 : 300) * (0.9 + Math.random() * 0.2); for (const [f, T, a, q] of firm ? [[f0, 0.045, 1, 7], [f0 * 2.3, 0.02, 0.5, 4], [170, 0.06, 0.8, 1.2]] : [[f0, 0.07, 0.8, 2], [110, 0.1, 1.2, 1]]) { const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * 0.7, t + T); g.gain.setValueAtTime(v * a * (q > 3 ? 3 : 1), t); g.gain.exponentialRampToValueAtTime(0.0005, t + T); n.connect(b); b.connect(g); g.connect(s.master); n.start(t, Math.random()); n.stop(t + T + 0.02); } }
// Stars off a sceptre: a handful of small bells, climbing (or falling, when they land)
export function chime(s, loud, up, far = 0) { const c = s && s.ctx; if (!c || !s.master || s.on === false) return; const v = 0.07 * loud / (1 + far * 0.05); if (v < 0.006) return; const t0 = c.currentTime, N = [1319, 1568, 1976, 2349, 2637]; if (!up) N.reverse(); N.forEach((f, i) => { for (const [k, a] of [[1, 1], [2.76, 0.35]]) { const o = c.createOscillator(), g = c.createGain(), t = t0 + i * 0.045; o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 / k); o.connect(g); g.connect(s.master); o.start(t); o.stop(t + 0.55); } }); }
export function whoosh(s, k, far = 0) { const c = s && s.ctx; if (!c || !s.buf || s.on === false) return; const t = c.currentTime, v = 0.22 * k / (1 + far * 0.07), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; n.loop = true; f.type = "bandpass"; f.Q.value = 1.1; f.frequency.setValueAtTime(160, t); f.frequency.linearRampToValueAtTime(620, t + 0.28); f.frequency.linearRampToValueAtTime(180, t + 0.55); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.27); g.gain.linearRampToValueAtTime(0.0001, t + 0.58); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, Math.random()); n.stop(t + 0.6); }
// Breathing: in and out, faster and louder the harder it works. One for the driver's own.
export class Breath {
  constructor(s, size = 1, throat = true) { this.s = s; this.size = size; this.throat = throat; this.p = 0; }      // throat: a low rattle under each breath out, as big animals have; a horse has none
  step(dt, work) {
    const s = this.s, c = s && s.ctx; if (!c || !s.buf || !s.master) return; if (!this.n) { const o = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createBiquadFilter(), g = c.createGain(); o.buffer = s.buf; o.loop = true; f.type = "bandpass"; f.Q.value = 1.6; h.type = "lowpass"; h.frequency.value = 1400; g.gain.value = 0; o.connect(f); f.connect(h); h.connect(g); g.connect(s.master); o.start(); this.n = { o, f, g }; if (this.throat) { const q = c.createOscillator(), l = c.createBiquadFilter(), a = c.createGain(), m = c.createGain(), w = c.createOscillator(), d = c.createGain(); q.type = "sawtooth"; q.frequency.value = 46 / Math.sqrt(this.size); l.type = "lowpass"; l.frequency.value = 210; l.Q.value = 2; w.frequency.value = 17; d.gain.value = 0.5; a.gain.value = 0.5; m.gain.value = 0; w.connect(d); d.connect(a.gain); q.connect(l); l.connect(a); a.connect(m); m.connect(s.master); q.start(); w.start(); Object.assign(this.n, { q, w, m }); } }
    this.p = (this.p + dt * (0.28 + 0.85 * work) / Math.sqrt(this.size)) % 1; const u = this.p, out = u > 0.45, e = out ? Math.sin(Math.PI * (u - 0.45) / 0.55) : Math.sin(Math.PI * u / 0.45) * 0.55; this.n.g.gain.setTargetAtTime(e * (0.035 + 0.1 * work), c.currentTime, 0.05); this.n.f.frequency.setTargetAtTime((out ? 300 : 460) / Math.sqrt(this.size) * (1 + 0.5 * work), c.currentTime, 0.06);
    if (this.n.m) this.n.m.gain.setTargetAtTime(out ? e * e * (0.03 + 0.05 * work) * Math.min(1, this.size) : 0, c.currentTime, 0.05);
  }
  hush() { if (this.n && this.n.m) this.n.m.gain.setTargetAtTime(0, this.s.ctx.currentTime, 0.05); if (this.n) this.n.g.gain.setTargetAtTime(0, this.s.ctx.currentTime, 0.05); }
  dispose() { if (this.n) { try { this.n.o.stop(); if (this.n.q) { this.n.q.stop(); this.n.w.stop(); this.n.m.disconnect(); } } catch (e) { /* never started */ } this.n.g.disconnect(); this.n = null; } }
}
// A foot coming down that is flesh and not steel (the walker's, js/audio.js `step`, lets its hydraulics go): the weight, the pad meeting the ground, what that
// ground does (crunch, squelch, creak), and on something hard the claws a moment later. big: the weight, as loudness · low: its note, Hz · pad: how dull it lands, Hz · claw: how much of it · drag: how long it scuffs on, s
const FEET = {
  "t-rex": { big: 1, low: 58, pad: 260, claw: 0.55, drag: 0.1 }, "utahraptor": { big: 0.16, low: 120, pad: 620, claw: 0.9, drag: 0.03 }, "hippo": { big: 0.5, low: 82, pad: 240, claw: 0, drag: 0.05 },
  "crocodile": { big: 0.16, low: 95, pad: 420, claw: 0.5, drag: 0.24 }, "tamarack": { big: 1.35, low: 46, pad: 200, claw: 0.1, drag: 0.16 }, "caldera": { big: 1.25, low: 48, pad: 230, claw: 0.6, drag: 0.1 }, "undertow": { big: 1.5, low: 40, pad: 190, claw: 0.3, drag: 0.2 }
};
// what the ground adds: [Hz, how narrow, how loud, s], by js/surfaces.js' ids (dirt, rock, sand, mud, snow, grass, gravel, creek bed, asphalt, ice, packed snow)
const UNDER = [[700, 0.7, 0.5, 0.1], null, [1900, 0.5, 0.45, 0.16], [330, 2.6, 1.5, 0.2], [1500, 2.2, 0.55, 0.17], [2600, 0.6, 0.28, 0.13], [2100, 0.8, 0.8, 0.12], [1300, 0.8, 0.6, 0.12], null, null, [1700, 2, 0.4, 0.12]];
// hard: how hard it lands (js/legs.js `falls`). k: how much of that is left at this distance
export function paw(s, id, hard, surf, wet, k = 1) {
  const c = s && s.ctx, P = FEET[id]; if (!c || !P || !s.buf || s.on === false) return; const v = Math.min(1.3, 0.35 + 0.65 * hard) * k; if (v * P.big < 0.012) return; const t = c.currentTime, R = Math.random;
  const noise = (type, f0, f1, q, a, at, T, rise = 0.004) => { if (a < 0.0015) return; const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + T); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(a, t + at + rise); g.gain.exponentialRampToValueAtTime(0.0004, t + at + T); n.connect(f); f.connect(g); g.connect(s.master); n.start(t + at, R()); n.stop(t + at + T + 0.02); };
  const o = c.createOscillator(), g = c.createGain(), f = P.low * (0.92 + R() * 0.16), T = 0.16 + 0.16 * Math.min(1.5, P.big); o.type = "sine"; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f * 0.62, t + T); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34 * P.big * v + 0.0002, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0006, t + T); o.connect(g); g.connect(s.master); o.start(t); o.stop(t + T + 0.02);
  if (P.low < 100) { const h = c.createOscillator(), hg = c.createGain(); h.type = "triangle"; h.frequency.setValueAtTime(f * 3.1, t); h.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.11); hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.13 * P.big * v + 0.0002, t + 0.01); hg.gain.exponentialRampToValueAtTime(0.0005, t + 0.13); h.connect(hg); hg.connect(s.master); h.start(t); h.stop(t + 0.15); }      // (a phone's speaker has nothing below a hundred or so)
  const body = Math.sqrt(P.big); noise("lowpass", P.pad * 1.5, P.pad * 0.6, 0.8, 0.5 * body * v, 0, 0.1 + 0.07 * body, 0.01); if (wet > 0.05) { if (s.splash) s.splash(Math.min(1, (0.25 + 0.6 * body) * v)); return; }
  const U = UNDER[surf]; if (U) noise("bandpass", surf === 3 ? U[0] * 0.6 : U[0] * (0.85 + 0.3 * R()), surf === 3 ? U[0] * 1.9 : U[0] * 0.7, U[1], 0.17 * U[2] * body * v, 0.012, U[3] + P.drag, 0.02);
  else if (P.claw) for (let i = 0; i < 3; i++) noise("bandpass", (2300 + R() * 1500) / (1 + 0.5 * P.big), (1500 + R() * 600) / (1 + 0.5 * P.big), 5, 0.3 * P.claw * Math.sqrt(body) * v * (0.5 + 0.5 * R()), 0.008 + i * (0.012 + R() * 0.012), 0.03, 0.002);
  if (P.drag > 0.15 && P.big < 1) noise("bandpass", 1400, 700, 0.8, 0.045 * v, 0.03, P.drag, 0.06);      // (a belly that slides along with it)
}
// What it says to itself every so often with nothing going on: a low word in its throat. The chance of it is the caller's.
export const MURMUR = { "t-rex": [0.66, 0.42], "utahraptor": [1.25, 0.22], "hippo": [0.9, 0.34], "crocodile": [0.8, 0.3], "tamarack": [0.85, 0.4], "caldera": [0.75, 0.4], "undertow": [0.8, 0.4], "cowboy": [1, 0.34], "princess": [1.08, 0.32] };
