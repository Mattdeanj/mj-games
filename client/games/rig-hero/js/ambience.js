// What a place sounds like with the engine idling: birds in the woods, wind over the desert, a town going about its day (owner,
// 2026-12-28: "soft bird noises in the forest or a soft city sound ... easy wind ... not annoying ... enough variation to make it
// tolerable for long periods"). Real recordings, cut and brought to one loudness by tools/rig-hero/map-sounds.py (sounds/CREDITS.txt).
//
// Nothing here is a loop. Each layer plays a stretch of 10 to 24 seconds from anywhere in its recording, at a slightly different
// speed, loudness and side each time, and the next stretch comes in over the end of it. Birds fall quiet for a while and start
// again; single calls (a raven, a hawk, an owl) come minutes apart. So no two minutes are the same.
// It goes through Sound.master like everything else: Sound off, leaving the game and a friend talking all work on it.
const RATE = 24000, FADE = 3.5, LOUD = { on: 0.46, quiet: 0.22 };      // RATE: the files' own; a buffer kept at the phone's 48000 would take twice the memory
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, span = (a, b) => a + Math.random() * (b - a);

// Layers: [recording, how loud, what it is, more]. What it is says when it is heard (`_want`): bird (by day, dry, near the ground,
// under the tree line), wind, night, town, river (near running water), sea (near the shore), rain. two: one stretch each side at
// once, for what is all around; the rest is somewhere. rest: seconds of silence between spells, spell: how many stretches in one.
const wind = (a, b) => [["wind-1", a, "wind", { two: 1 }], ["wind-2", b, "wind", { rest: [6, 30], spell: 2 }]];
const NIGHT = ["crickets", 0.25, "night", { two: 1 }], RAIN = ["rain", 0.6, "rain", { two: 1 }], CREEK = ["river", 0.48, "river", { two: 1 }], some = { rest: [6, 26], spell: 3 }, few = { rest: [35, 110], spell: 1 };
const WOODS = [["birds-1", 0.62, "bird", some], ["birds-2", 0.42, "bird", some], ...wind(0.36, 0.2), NIGHT], PINES = [["birds-2", 0.6, "bird", some], ["birds-1", 0.28, "bird", few], ...wind(0.5, 0.3), NIGHT];
const DRY = [...wind(0.55, 0.42), ["birds-3", 0.2, "bird", few], NIGHT];
const TOWN = [["city-1", 0.72, "town", { two: 1 }], ["city-2", 0.42, "town", { rest: [4, 20], spell: 2 }], ["birds-2", 0.2, "bird", few], ["wind-1", 0.16, "wind"]];
const SHORE = [["waves", 0.52, "sea", { two: 1 }], ["gulls", 0.34, "sea", { rest: [25, 80], spell: 1 }]];
// Calls: [recording, how loud, by day or by night, seconds between two].
const OWL = ["owl", 0.4, "night", [50, 160]], RAVEN = ["raven", 0.22, "bird", [70, 220]], HAWK = ["hawk", 0.2, "bird", [80, 260]];
const SCENES = {
  forest: [WOODS, [OWL]], pine: [PINES, [OWL, RAVEN]], sierra: [PINES, [OWL, RAVEN]], boreal: [PINES, [OWL, RAVEN]], alpine: [PINES, [OWL, RAVEN, HAWK]],
  prairie: [[["birds-3", 0.6, "bird", some], ["birds-1", 0.24, "bird", few], ...wind(0.42, 0.24), NIGHT], [OWL]],
  desert: [DRY, [HAWK, RAVEN]], slickrock: [DRY, [HAWK, RAVEN]],
  jungle: [[["jungle", 0.8, "bird", { two: 1 }], ["jungle-night", 0.62, "night", { two: 1 }], ["wind-1", 0.16, "wind"]], []],
  polar: [wind(0.58, 0.52), []], city: [TOWN, []]
};
const PLACES = {
  k5: [[["city-1", 0.4, "town", { two: 1 }], ["birds-3", 0.24, "bird", few], ["wind-1", 0.2, "wind"], ...SHORE], []],      // Monaco: closed streets, a harbour
  k8: [wind(0.58, 0.45), []],                                 // open dunes: nothing to sing in
  k21: [[...TOWN, ...SHORE], []],                           // Boston, whose walk ends at the harbour
  k23: [[...TOWN, ...SHORE], []],                           // Los Angeles, with the beach along one side
  k25: [[...TOWN, ...SHORE], []]                            // London: gulls and the lap of the river
};
const SEA = { k5: [[295, -36, 330]], k21: [[600, -1880, 420], [330, -1480, 260]], k23: [[-1345, 1100, 420], [-1345, 620, 420], [-1345, 140, 420], [-1420, -330, 360]], k25: [[-960, 420, 260], [-800, -40, 260], [-420, -250, 260], [200, -380, 260], [800, -300, 260], [1350, -110, 260], [1900, 130, 260], [2340, 310, 260]] };      // where the shore is: x, z, how far it carries (m)
const TREES = { k6: 1650, k7: 3500, t9: 3500, t10: 3450 };      // the tree line (m), where a road climbs past it
// Is there anything to hear here? The arena has its crowd.
export function sceneOf(meta) { return meta.arena ? null : PLACES[meta.id] || SCENES[meta.biome] || SCENES.prairie; }

export class Ambience {
  // game: whose world, rig, night and rain it follows. It starts by itself once there is a sound card (frame).
  constructor(game) {
    this.g = game; this.id = game.world.meta.id; const S = sceneOf(game.world.meta); this.bufs = new Map(); this.look = 0; this.w = {}; this.out = null;
    const water = (game.world.waters || []).filter(p => !p.rain && !p.lay && Math.max(p.rx, p.rz) > 8), river = ((game.world.meta.jungle || {}).river || []).flat().concat((game.world.meta.play || {}).habitat ? game.world.meta.play.river : []); this.water = water; this.river = river;
    const wet = (water.length || river.length) && !/^(desert|slickrock|city|polar)$/.test(game.world.meta.biome) && this.id !== "p1";      // (the Playground's lake is still)
    this.beds = S ? [...S[0], ...(wet ? [CREEK] : []), RAIN].map(([file, k, what, o = {}]) => ({ file, k, what, two: 0, spell: 1e9, ...o, left: 0, next: [], was: [] })) : [];
    this.calls = S ? S[1].map(([file, k, what, every]) => ({ file, k, what, every, at: 0 })) : [];
    this.live = new Set();
  }
  // How much of each kind there is to hear at this moment, 0 to 1.
  _want() {
    const g = this.g, v = g.veh, x = v.p[0], y = v.p[1], z = v.p[2], dark = g.night && g.night.on ? 1 : 0, wet = g.rain ? 1 : 0, snow = g.sky && g.sky.weather && g.sky.weather.snow ? 1 : 0, up = Math.max(0, y - g.world.ground(x, z));
    const near = 1 - clamp((up - 25) / 120, 0, 1), line = TREES[this.id], high = line ? clamp((y - line + 100) / 250, 0, 1) : 0;
    let creek = 0, sea = 0;
    for (const p of this.water) creek = Math.max(creek, 1 - (Math.hypot(p.x - x, p.z - z) - Math.min(p.rx, p.rz)) / 45);
    for (const p of this.river) creek = Math.max(creek, 1.4 - Math.hypot(p[0] - x, p[1] - z) / 110);
    for (const [sx, sz, r] of SEA[this.id] || []) sea = Math.max(sea, 1.5 - Math.hypot(sx - x, sz - z) / r);
    const loud = 1 - (this.hush || 0);      // (the jungle falls silent round a T-Rex: js/hunted.js)
    return { bird: loud * (1 - dark) * (1 - 0.75 * wet) * (1 - 0.7 * snow) * near * (1 - 0.9 * high), wind: clamp(1 + 0.4 * high + 0.5 * (1 - near) - 0.4 * wet, 0, 1.6), night: loud * dark * (1 - 0.6 * wet) * (1 - snow) * near * (1 - high),
      town: (1 - 0.35 * dark) * (1 - 0.5 * clamp(sea, 0, 1)) * (0.35 + 0.65 * near), river: clamp(creek, 0, 1) ** 1.5 * near, sea: clamp(sea, 0, 1) * near, rain: wet };
  }
  // Every frame of the drive, and once more when it is paused.
  frame(sound, paused) {
    const c = sound.ctx, lv = LOUD[this.g.settings.ambience] || 0, on = c && sound.on && !sound.away && !paused && lv > 0 && this.beds.length;
    if (!on) { if (this.out) this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.15); this.quiet = true; return; }
    const t = c.currentTime; if (!this.out) this._open(c, sound.master, t);
    if (!this.quiet && t < this.look) return; this.look = t + 0.25;
    if (this.quiet) { this.quiet = false; this.calls.forEach(q => { q.at = Math.max(q.at, t + span(8, 40)); }); }
    // at speed the wind past the cab covers it, as it does in a real one; it comes back as the rig slows down
    this.out.gain.setTargetAtTime(lv * (1 - 0.6 * clamp((Math.abs(this.g.veh.fwdSpeed || 0) - 6) / 20, 0, 1)), t, 0.6);
    const w = this.w = this._want(); for (const k in this.bus) this.bus[k].gain.setTargetAtTime(w[k], t, 1.5);
    for (const L of this.beds) if (w[L.what] > 0.02) this._bed(L, t);
    for (const q of this.calls) if (t >= q.at) { if (w[q.what] > 0.4 && this._get(q.file)) this._play(q.file, q.k * span(0.4, 1), t, 0, 0, span(-0.8, 0.8), span(0.92, 1.05), this.bus[q.what]); q.at = t + span(...q.every); }
  }
  _open(c, master, t) {
    this.c = c; const o = this.out = c.createGain(); o.gain.value = 0; o.connect(master); this.bus = {};
    for (const k of ["bird", "wind", "night", "town", "river", "sea", "rain"]) { const g = this.bus[k] = c.createGain(); g.gain.value = 0; g.connect(o); }
    for (const L of this.beds) { L.left = L.spell; L.next = L.two ? [t, t + 2] : [t + (L.rest ? span(0, 5) : 0)]; }
    for (const q of this.calls) q.at = t + span(12, 60);
  }
  // A layer: on each side a new stretch comes in as the last one goes out; after a spell of them, a rest.
  _bed(L, t) {
    for (let i = 0; i < L.next.length; i++) {
      if (t < L.next[i] - 0.3) continue; const b = this._get(L.file); if (!b) return;
      const at = Math.max(t, L.next[i]), rate = span(0.94, 1.05), len = Math.min(span(10, 24), b.duration / rate - 0.5), room = b.duration - len * rate - 0.2; let from = 0, far = -1;
      for (let n = 0; n < 5; n++) { const f = span(0, room), d = Math.min(99, ...L.was.map(x => Math.abs(x - f))); if (d > far) { far = d; from = f; } } L.was = [from, ...L.was].slice(0, 2);      // well away from the last two
      this._play(L.file, L.k * span(0.6, 1) * (L.two ? 0.72 : 1), at, from, len, L.two ? (i ? 0.6 : -0.6) * span(0.7, 1) : span(-0.6, 0.6), rate, this.bus[L.what]);
      L.next[i] = at + len - FADE; if (--L.left <= 0) { L.left = 1 + Math.floor(Math.random() * L.spell); L.next[i] += FADE + span(...L.rest); }
    }
  }
  // One stretch, or with len 0 a whole call.
  _play(file, k, at, from, len, pan, rate, to) {
    const c = this.c, n = c.createBufferSource(), g = c.createGain(); n.buffer = this.bufs.get(file); n.playbackRate.value = rate; let end = g;
    if (c.createStereoPanner) { end = c.createStereoPanner(); end.pan.value = pan; g.connect(end); }
    n.connect(g); end.connect(to); this.live.add(n); n.onended = () => { this.live.delete(n); end.disconnect(); };
    if (!len) { g.gain.value = k; n.start(at); return; }
    g.gain.value = 0; g.gain.setValueCurveAtTime(RISE.map(x => x * k), at, FADE); g.gain.setValueCurveAtTime(FALL.map(x => x * k), at + len - FADE, FADE - 0.05); n.start(at, from, len * rate);
  }
  // A recording, fetched the first time something wants it: rain is never fetched on a dry day.
  _get(file) {
    const b = this.bufs.get(file); if (b && b.duration) return b; if (b || this.bad > 3) return null; this.bufs.set(file, 1);
    fetch(new URL("../sounds/map-" + file + ".m4a", import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(a => new Promise((yes, no) => {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; let c = this.c; try { c = new O(1, 1, RATE); } catch (e) { /* the phone's own rate, then */ } c.decodeAudioData(a, yes, no);
    })).then(d => { if (!this.gone) this.bufs.set(file, d); }, e => { this.bad = (this.bad || 0) + 1; this.bufs.delete(file); console.warn("The sound of this place did not load: " + file, e); });
    return null;
  }
  dispose() {
    this.gone = true; const o = this.out; if (o) { const t = this.c.currentTime; try { o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, 0.1); for (const n of this.live) n.stop(t + 0.6); } catch (e) { /* the card is closed */ } setTimeout(() => o.disconnect(), 900); }
    this.out = null; this.beds = []; this.bufs.clear();
  }
}
const RISE = Array.from({ length: 17 }, (_, i) => Math.sin(i / 16 * Math.PI / 2)), FALL = RISE.slice().reverse();      // the two together stay as loud as one
