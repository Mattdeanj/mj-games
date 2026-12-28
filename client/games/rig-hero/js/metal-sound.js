// The rig's metal on the ground: skid plates dragging, a frame rail or a diff grinding over a ledge, a sill or a bumper
// scratching along, and the knock when any of them comes down. No recordings. Each is worked out the way the real thing makes
// it: a rough face under a sheet or a bar is thousands of tiny knocks, never evenly spaced, and what is heard is the metal's own
// notes answering them, damped short because the rock is leaning on it. Those are baked once into loops (a second or two), then
// played faster or slower with how fast the rig slides, brighter and louder with how hard it leans.
// Kept low and dull on purpose: nothing rings above about 4 kHz, where metal turns to screeching.
// note: [Hz, how long it rings (s), how loud]. grit: knocks a second. sticks: how much it catches and lets go. top: Hz, the bright end.
const DRAGS = {
  plate: { notes: [[96, 0.09, 1], [171, 0.08, 0.95], [263, 0.07, 0.8], [418, 0.05, 0.6], [655, 0.035, 0.42], [1040, 0.02, 0.25], [1720, 0.012, 0.14]], grit: 900, sticks: 0.55, hiss: 0.1, top: 2600, secs: 2.3 },      // a big flat sheet: a hollow drone under the grinding
  frame: { notes: [[142, 0.03, 0.9], [305, 0.028, 1], [520, 0.022, 0.9], [880, 0.016, 0.6], [1390, 0.012, 0.4], [2250, 0.008, 0.22]], grit: 1500, sticks: 0.7, hiss: 0.16, top: 3400, secs: 1.9 },      // thick steel: a dry, heavy grind
  panel: { notes: [[330, 0.03, 0.4], [690, 0.026, 0.7], [1180, 0.02, 1], [1810, 0.014, 0.85], [2620, 0.009, 0.5], [3500, 0.006, 0.25]], grit: 2200, sticks: 0.85, hiss: 0.2, top: 4200, secs: 1.6 }      // thin sheet: a lighter, higher scratch
};
const HITS = {
  plate: { notes: [[88, 0.2, 1], [167, 0.18, 0.9], [259, 0.16, 0.7], [421, 0.12, 0.5], [702, 0.08, 0.3], [1130, 0.05, 0.16]], crunch: 0.5, top: 3000 },
  frame: { notes: [[118, 0.08, 1], [246, 0.09, 0.9], [463, 0.07, 0.65], [815, 0.05, 0.4], [1370, 0.03, 0.2]], crunch: 0.7, top: 3600 },
  panel: { notes: [[74, 0.11, 1], [139, 0.1, 0.8], [318, 0.07, 0.5], [604, 0.05, 0.4], [1090, 0.035, 0.25], [1760, 0.02, 0.12]], crunch: 0.6, top: 3200 }
};
function rnd(s) { return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }
// The metal's notes answering a run of knocks: one damped ringing filter for each.
function ring(x, notes, sr, bend = 1) {
  const y = new Float32Array(x.length);
  for (const [hz, t, g] of notes) { const w = 2 * Math.PI * hz * bend / sr, r = Math.exp(-1 / (t * 0.35 * sr)), a = 2 * r * Math.cos(w), b = -r * r, k = g * Math.sin(w) * Math.sqrt(1 - r) * 6; let p = 0, q = 0; for (let i = 0; i < x.length; i++) { const v = a * p + b * q + x[i] * k; q = p; p = v; y[i] += v; } }
  return y;
}
function dull(y, top, sr) { const k = 1 - Math.exp(-2 * Math.PI * top / sr); let a = 0, b = 0; for (let i = 0; i < y.length; i++) { a += (y[i] - a) * k; b += (a - b) * k; y[i] = b; } }
export function bakeDrag(kind, sr) {
  const D = DRAGS[kind], n = Math.round(D.secs * sr), over = Math.round(0.25 * sr), N = n + over, R = rnd(kind.charCodeAt(0) * 7919 + 11), x = new Float32Array(N);
  // it catches, loads up and slips, several times a second and never regularly: `grip` is how hard it is biting now
  let grip = 0.6, want = 0.6, hold = 0;
  for (let i = 0; i < N; i++) {
    if (--hold <= 0) { hold = (0.02 + R() * R() * 0.16) * sr; want = 1 - D.sticks * R(); }
    grip += (want - grip) * (want > grip ? 0.004 : 0.0009);
    if (R() < D.grit * (0.3 + grip) / sr) x[i] += (R() * 2 - 1) * Math.pow(R(), 2.2) * 5 * grip * grip;
    x[i] += (R() * 2 - 1) * D.hiss * grip * grip;
  }
  const y = ring(x, D.notes, sr); dull(y, D.top, sr);
  // the end is laid over the beginning, so the loop has no seam
  const out = new Float32Array(n); for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1; out[i] = y[i] * Math.sqrt(k) + (i < over ? y[n + i] * Math.sqrt(1 - k) : 0); }
  let q = 0; for (const v of out) q += v * v; q = 0.16 / Math.sqrt(q / n); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * q);
  return out;
}
export function bakeHit(kind, sr, take) {
  const H = HITS[kind], n = Math.round(0.62 * sr), R = rnd(kind.charCodeAt(1) * 104729 + take * 7717 + 3), x = new Float32Array(n), body = 0.0016 * sr;
  for (let i = 0; i < body * 2; i++) x[i] += 0.5 * (1 - Math.cos(Math.PI * i / body)) * 1.4;      // the blow itself: a push of three thousandths of a second, not a click
  // and the rock crumbling under it: grit for a moment, then a second, smaller contact as the rig settles
  const two = Math.round((0.045 + R() * 0.05) * sr);
  for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-t / 0.028) + (i > two ? 0.4 * Math.exp(-(t - two / sr) / 0.035) : 0); if (R() < 0.12) x[i] += (R() * 2 - 1) * H.crunch * 2.4 * e; }
  const y = ring(x, H.notes, sr, 0.94 + R() * 0.12); dull(y, H.top, sr);
  let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) y[i] *= 0.9 / pk * Math.min(1, (n - i) / (0.05 * sr));
  return y;
}

const PARTS = ["plate", "frame", "panel"], TAKES = 3, bank = new Map();      // the baked sounds, shared by both halves of a split screen
const DRAG_LOUD = 1.05, HIT_LOUD = 1.15;
export class MetalSound {
  constructor(ctx, out) {
    this.c = ctx; this.out = out; this.drag = {}; this.t = 0;
    let B = bank.get(ctx.sampleRate); if (!B) bank.set(ctx.sampleRate, B = {});
    this.B = B; this.todo = []; for (const p of PARTS) { if (!B[p]) this.todo.push(p); for (let k = 0; k < TAKES; k++) if (!B[p + k]) this.todo.push(p + k); }
  }
  // Baked one a frame (a few ms each), so starting the engine is not held up.
  _bake() {
    const id = this.todo.shift(), p = id.replace(/\d/, ""), sr = this.c.sampleRate; if (this.B[id]) return;
    const d = id === p ? bakeDrag(p, sr) : bakeHit(p, sr, +id.slice(-1)), b = this.c.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); this.B[id] = b;
  }
  _loop(p) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.B[p]; s.loop = true; f.type = "lowpass"; f.Q.value = 0.4; f.frequency.value = 900; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.out); s.start(0, Math.random()); return this.drag[p] = { s, f, g, k: 0 };
  }
  // S: what the rig is touching this frame (`now` in rub.js).
  update(S, paused) {
    if (this.todo.length) this._bake();
    const t = this.c.currentTime;
    for (const p of PARTS) {
      const k = paused || !S ? 0 : S[p]; let L = this.drag[p]; if (!L) { if (k <= 0 || !this.B[p]) continue; L = this._loop(p); }
      if (k <= 0 && L.k <= 0) continue; L.k = k;
      const sp = Math.min(1, (S ? S.speed : 0) / 5), hard = S ? S.hard : 1;
      L.g.gain.setTargetAtTime(k <= 0 ? 0 : DRAG_LOUD * Math.pow(k, 0.8) * (0.3 + 0.7 * hard), t, k > 0 ? 0.03 : 0.07);      // on dirt the ground gives: quieter, and only the low part of it
      if (k > 0) { L.s.playbackRate.setTargetAtTime(0.72 + 0.5 * sp, t, 0.12); L.f.frequency.setTargetAtTime((500 + 4200 * (0.35 * sp + 0.65 * k)) * (0.18 + 0.82 * hard), t, 0.05); }
    }
    if (!S || paused || !S.hits.length) return;
    // of all that came down at once, the hardest is heard
    let h = S.hits[0]; for (const q of S.hits) if (q.k > h.k) h = q; if (t < this.t) return; this.t = t + 0.1; this.hit(h.part, h.k, h.hard);
  }
  hit(part, k, hard = 1) {
    const c = this.c, b = this.B[part + Math.floor(Math.random() * TAKES)]; if (!b) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = b; s.playbackRate.value = (0.92 + Math.random() * 0.16) * (1.06 - 0.12 * k);
    f.type = "lowpass"; f.frequency.value = (600 + 3400 * k) * (0.15 + 0.85 * hard); g.gain.value = HIT_LOUD * (0.12 + 0.88 * Math.pow(k, 0.9)) * (0.4 + 0.6 * hard);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t);
  }
}
