// The rig's metal on the ground: a skid plate dragging, a frame rail or a diff grinding over a ledge, a sill scratching along, and
// the blow when any of them comes down. Real recordings, cut by tools/rig-hero/contact-sounds.py (sounds/CREDITS.txt says whose).
// A synthesized version came first; the owner, 2026-12-27: "they sound more like someone sucking out of a straw".
// They have their own way out to the speakers and know nothing of the engine: any engine at any speed plays beside them.
// The takes are the owner's picks (2026-12-27), two of each: a touch gets one or the other, and the next touch the other.
// Loops: seconds round. The files carry LEAD seconds of themselves at both ends, because decoders add a little silence in front.
const LOOPS = { "scrape-2": 3.22, "scrape-3": 2.7, "plate-1": 3.5668, "plate-3": 4.4734 }, HITS = ["hit-2", "hit-3"], LEAD = 0.1;
const TAKES = { panel: ["scrape-2", "scrape-3"], frame: ["scrape-3", "scrape-2"], plate: ["plate-1", "plate-3"] };
// A light touch is a scratch: one short stroke of the three in the file [starts at, lasts], and another every so often while it goes on.
const SCRATCH = "scratch-4", STROKES = [[0, 0.34], [0.56, 0.2], [0.88, 0.42]], LIGHT = 0.28, SCRATCH_LOUD = 1.7;      // LIGHT: how hard a rub (0 to 1) is a scrape instead
const DRAG_LOUD = 1.4, HIT_LOUD = 1.0, BIG_AT = 0.6, ANEW = 0.6;      // how hard a blow (0 to 1) takes the big crash; seconds clear of the ground before the other take is used
const PARTS = Object.keys(TAKES), bank = new Map();      // the decoded sounds, shared by both halves of a split screen

function fetchAll(ctx) {
  let B = bank.get(ctx.sampleRate); if (B) return B;
  bank.set(ctx.sampleRate, B = {});
  B.ready = Promise.all([...Object.keys(LOOPS), SCRATCH, ...HITS].map(async n => {
    try { const r = await fetch(new URL("../sounds/" + n + ".m4a", import.meta.url)); if (!r.ok) throw new Error(r.status); B[n] = await ctx.decodeAudioData(await r.arrayBuffer()); }
    catch (e) { console.warn("sound " + n + " did not load", e); bank.delete(ctx.sampleRate); }      // the game goes on without it, and the next drive tries again
  }));
  return B;
}

export class MetalSound {
  constructor(ctx, out) { this.c = ctx; this.out = out; this.drag = {}; this.t = 0; this.next = 0; this.last = -1; this.B = fetchAll(ctx); this.ready = this.B.ready; }
  _loop(p, n) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), secs = LOOPS[n]; s.buffer = this.B[n]; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + secs;
    f.type = "lowpass"; f.Q.value = 0.4; f.frequency.value = 6000; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.out); s.start(0, LEAD + Math.random() * secs); return this.drag[p] = { s, f, g, k: 0, n, off: 0 };
  }
  // S: what the rig is touching this frame (`now` in rub.js).
  update(S, paused) {
    const t = this.c.currentTime; let light = 0;
    for (const p of PARTS) {
      let k = paused || !S ? 0 : S[p], L = this.drag[p];
      if (p !== "plate" && k > 0 && k < LIGHT && !(L && L.k > 0)) { light = Math.max(light, k); k = 0; }      // a scrape that eases off stays a scrape; a plate never scratches
      if (k > 0 && (!L || L.k <= 0 && t - L.off > ANEW)) { const n = TAKES[p][L && L.n === TAKES[p][0] ? 1 : 0]; if (!this.B[n]) continue; if (L) L.s.stop(); L = this._loop(p, n); }
      if (!L || k <= 0 && L.k <= 0) continue; if (k <= 0) L.off = t; L.k = k;
      const sp = Math.min(1, (S ? S.speed : 0) / 5), hard = S ? S.hard : 1;
      L.g.gain.setTargetAtTime(k <= 0 ? 0 : DRAG_LOUD * Math.pow(k, 0.8) * (0.3 + 0.7 * hard), t, k > 0 ? 0.02 : 0.05);      // on dirt the ground gives: quieter, and only the low part of it
      if (k > 0) { L.s.playbackRate.setTargetAtTime(0.82 + 0.4 * sp, t, 0.12); L.f.frequency.setTargetAtTime((2200 + 10300 * (0.35 * sp + 0.65 * k)) * (0.1 + 0.9 * hard), t, 0.05); }
    }
    if (light && t >= this.next) this.scratch(light, S.hard);
    if (!S || paused || !S.hits.length) return;
    // of all that came down at once, the hardest is heard
    let h = S.hits[0]; for (const q of S.hits) if (q.k > h.k) h = q; if (t < this.t) return; this.t = t + 0.1; this.hit(h.part, h.k, h.hard);
  }
  scratch(k, hard = 1) {
    const c = this.c, b = this.B[SCRATCH]; if (!b) return;
    let i = Math.floor(Math.random() * 2); if (i >= this.last) i++; if (this.last < 0) i = Math.floor(Math.random() * 3); this.last = i; const [at, secs] = STROKES[i];      // never the same stroke twice running
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = b; s.playbackRate.value = 0.94 + Math.random() * 0.12;
    f.type = "lowpass"; f.frequency.value = 9000 * (0.1 + 0.9 * hard); g.gain.value = SCRATCH_LOUD * Math.pow(k, 0.8) * (0.3 + 0.7 * hard);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, at, secs + 0.06); this.next = t + secs + 0.08 + Math.random() * 0.25;
  }
  hit(part, k, hard = 1) {
    const c = this.c, b = this.B[HITS[k >= BIG_AT ? 1 : 0]]; if (!b) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.playbackRate.value = (0.9 + Math.random() * 0.2) * (part === "plate" ? 0.88 : part === "panel" ? 1.08 : 1);      // a plate is heavier than a door
    f.type = "lowpass"; f.frequency.value = (4000 + 8000 * k) * (0.08 + 0.92 * hard); g.gain.value = HIT_LOUD * (0.15 + 0.85 * Math.pow(k, 0.9)) * (0.4 + 0.6 * hard);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(c.currentTime);
  }
}
