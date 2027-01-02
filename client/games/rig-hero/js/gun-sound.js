// What every gun sounds like (the owner, 2027-01-02: "work on the guns sound effect it is not convincing"). Until then each was a puff of filtered hiss,
// the same for a tank's machine gun as for a helicopter's. Now they are recordings of real gunfire and explosions, one set a gun, made by
// tools/rig-hero/gun-sounds.py (sounds/CREDITS.txt says whose they are): a crack, the gun's own metal behind it, and the ground answering.
//
// One file holds them all, and MAP says where each lies. Its first sound is a click: decoders put a little silence in front, each its own, and the click
// says how much, so a shot starts on its crack in every browser. A gun has several takes of its shot, never the same one twice running and never quite at
// the same pitch. Far off, a shot is quieter, duller and late, and it comes from its own side of the view.
// The miniguns fire too fast for single shots: theirs is a loop that runs for as long as rounds are reported, and an end.
import { MAP } from "./gun-sound-map.js";
const LEVEL = { coax: 1.15, guns: 1.1, chin: 1.1, cannon: 1.25, mini: 0.85, tank: 2.2, blast: 1.6, pop: 0.9, rocket: 1.15, hydra: 1.05, lob: 1.1, laser: 0.85, wrist: 0.85, heavy: 1.2, breech: 1, empty: 1.3, ready: 1.3 };      // measured beside an engine flat out (tests/gun-sound.mjs)
const CARRY = { tank: 75, blast: 70, heavy: 60, mini: 40, cannon: 40 };      // metres off at which it is half as loud (others: 32)
const MOST = 40, HOLD = 0.1, TOP = 1.35, bank = new Map();      // voices at once; seconds a minigun's loop runs on after its last round; as loud as all of them together may get; the decoded file, shared by both halves of a split screen
const STREAMS = { guns: "guns", cannons: "cannon", coax: "coax", chin: "chin", lasers: "laser", wrist: "wrist" };      // STREAM (js/cannon.js): which sound each has

// Where the click is, in seconds: everything else is counted from it.
export function click(d, sr) { const n = Math.min(d.length, sr * 0.4); for (let i = 0; i < n; i++) if (Math.abs(d[i]) > 0.25) return i / sr; return 0.1; }
function fetchAll(ctx) {
  let B = bank.get(ctx.sampleRate); if (B) return B; bank.set(ctx.sampleRate, B = { buf: null, at: 0 });
  B.ready = (async () => { try { const r = await fetch(new URL("../sounds/guns.m4a", import.meta.url)); if (!r.ok) throw new Error(r.status); const b = await ctx.decodeAudioData(await r.arrayBuffer()); B.at = click(b.getChannelData(0), ctx.sampleRate); B.buf = b; } catch (e) { console.warn("the guns' sounds did not load", e); setTimeout(() => bank.delete(ctx.sampleRate), 15000); } })();      // the game goes on without them, and tries again a while later
  return B;
}

export class GunSound {
  // sound: the game's Sound (js/audio.js). cam(): the camera, whose place and right-hand side say how far off a shot is and on which side.
  // start(): opens the sound of a game where nobody has driven yet: a shot may come first.
  constructor(sound, cam, paused = () => false, start = null) { this.s = sound; this.start = start; this.cam = cam; this.paused = paused; this.last = {}; this.live = new Set(); this.loops = new Map(); this.load(); }
  load() { const c = this.s.ctx || this.s.card; if (c) { this.B = fetchAll(c); return this.B.ready; } }
  // All of them leave through one soft ceiling: several guns at once, or a shot on top of a blast, press against it instead of cracking the speaker.
  _way() {
    const s = this.s, c = s.ctx; if (this.way && this.way.to === s.master) return this.way.in; const a = c.createGain(), w = c.createWaveShaper(), b = c.createGain(), N = 1025, q = new Float32Array(N); for (let i = 0; i < N; i++) q[i] = Math.tanh((i / (N - 1) * 2 - 1) * 6);
    a.gain.value = 1 / (6 * TOP); w.curve = q; b.gain.value = TOP; a.connect(w); w.connect(b); b.connect(s.master); this.way = { in: a, to: s.master }; return a;
  }
  // How a sound at p reaches the ear: { k loudness, far m, side -1 to 1 }
  _hear(name, p) {
    if (!p) return { k: 1, far: 0, side: 0 }; const c = this.cam(), q = c.position, dx = p[0] - q.x, dy = p[1] - q.y, dz = p[2] - q.z, far = Math.hypot(dx, dy, dz), e = c.matrixWorld.elements;
    return { k: 1 / (1 + far / (CARRY[name] || 32)), far, side: far > 4 ? Math.max(-1, Math.min(1, (dx * e[0] + dy * e[1] + dz * e[2]) / far)) * 0.55 : 0 };
  }
  _out(v) { const s = this.s, c = s.ctx, g = c.createGain(); let n = g; if (v.far > 30) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.3; f.frequency.value = Math.max(900, 16000 * Math.exp(-(v.far - 30) / 90)); g.connect(f); n = f; } if (Math.abs(v.side) > 0.05 && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = v.side; n.connect(p); n = p; } n.connect(this._way()); g.end = n; return g; }
  get _on() { const s = this.s; if (!s.ctx && this.start && s.card && !s.away && !this.paused()) this.start(); if (!s.ctx || !s.master || s.on === false || s.away || this.paused()) return false; if (!this.B || bank.get(s.ctx.sampleRate) !== this.B) this.load(); return !!(this.B && this.B.buf); }
  // One sound, at p (none: right here). k: how loud, 1 as made; rate: how fast it is played; wait: seconds from now.
  play(name, p = null, k = 1, rate = 1, wait = 0) {
    if (!this._on) return null; const T = MAP[name], c = this.s.ctx, v = this._hear(name, p), loud = LEVEL[name] * k * v.k; if (loud < 0.004) return null;
    if (this.live.size >= MOST) { if (v.far > 20 && k <= 1) return null; const old = this.live.values().next().value; this.live.delete(old); old.stop(); }      // (a full house: the oldest makes room, and it is fading anyway)
    let i = Math.random() * T.length | 0; if (T.length > 1 && i === this.last[name]) i = (i + 1) % T.length; this.last[name] = i; const [at, secs] = T[i];
    const n = c.createBufferSource(), g = this._out(v), t = c.currentTime + wait + Math.min(1.2, v.far / 340); n.buffer = this.B.buf; n.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = loud * (0.9 + Math.random() * 0.2); n.connect(g); n.start(t, this.B.at + at, secs);
    this.live.add(n); n.onended = () => { this.live.delete(n); g.end.disconnect(); }; return n;
  }
  // A volley of a gun that fires a stream: `id` in STREAM, `by` the rig that fires it.
  volley(id, by) { if (id === "minis") this._mini(by); else if (STREAMS[id]) this.play(STREAMS[id], by.p); }
  // The loop is kept open from round to round on the sound card's own clock, so it stops by itself if the game does.
  _mini(by) {
    if (!this._on) return; const c = this.s.ctx, t = c.currentTime, v = this._hear("mini", by.p), loud = LEVEL.mini * v.k; let L = this.loops.get(by);
    if (!L || t > L.till + 0.03) { if (L) this._stop(by, L); const [at, secs] = MAP.mini[0], n = c.createBufferSource(), g = this._out(v); n.buffer = this.B.buf; n.loop = true; n.loopStart = this.B.at + at; n.loopEnd = n.loopStart + secs; g.gain.value = 0; n.connect(g); n.start(t, n.loopStart + Math.random() * secs); n.playbackRate.setValueAtTime(0.82, t); n.playbackRate.linearRampToValueAtTime(1, t + 0.16); L = { n, g }; this.loops.set(by, L); }      // (the barrels come up to speed)
    L.till = t + HOLD; L.p = by.p; const q = L.g.gain; q.cancelScheduledValues(t); q.setTargetAtTime(loud, t, 0.008); q.setTargetAtTime(0, L.till, 0.012);
  }
  _stop(by, L) { this.loops.delete(by); L.n.stop(); L.g.end.disconnect(); }
  // The tank's gun and anything as big; then, in the driver's own, the breech.
  cannon(p, mine) { this.play("tank", p); if (mine) this.play("breech", null, 1, 1, 0.62); }
  // A blast, k as loud as a tank's round landing (1); a small one is another sound, not the same one quieter.
  blast(p, k) { if (k >= 0.6) this.play("blast", p, k); else this.play("pop", p, 0.5 + k, 1.15 - k * 0.4); }
  hush() { for (const [by, L] of this.loops) this._stop(by, L); }
  // Once a frame: the file is fetched as soon as there is sound, before the first shot, and the miniguns that have stopped run down.
  update() { if (!this.B) this.load(); if (!this.loops.size || !this.s.ctx) return; const t = this.s.ctx.currentTime; for (const [by, L] of this.loops) if (t > L.till) { this._stop(by, L); this.play("mini-end", L.p); } }
}
LEVEL["mini-end"] = LEVEL.mini; CARRY["mini-end"] = CARRY.mini;
