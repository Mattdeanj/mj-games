// A race over more than one lap. Everywhere else in the game a place on the track is metres from the start of its line, so the
// end of the lap and its beginning are as far apart as they can be. Here the lap is unrolled: metres since the first start,
// lap after lap (`at`), which is what the running order, the finish and the computer's drivers go by.
// LapRoad is the road as a driver sees it then (js/race-driver.js, js/rivals.js): endless, each lap joined to the next.

// Which laps can be asked for: on a long track only a few, or nobody would see the flag.
const COUNTS = [1, 2, 3, 5, 10], FAR = 42000;      // m: about half an hour at a good pace
export const lapsFor = metres => COUNTS.filter(n => n === 1 || n * metres <= FAR);
export const canLap = meta => !!(meta && meta.paved && meta.paved.loop && !meta.city);
// "Laps" as the save keeps it, kept to what this track offers.
export const lapsOn = (laps, metres) => { const all = lapsFor(metres); return all.includes(laps) ? laps : all.filter(n => n <= (laps || 1)).pop() || 1; };

export class LapRoad {
  constructor(world) {
    this.base = world; this.meta = world.meta; this.length = 1e9; this.px = { length: 1e9 }; this.obstacles = world.obstacles || []; this.N = world.lapN; this.ns = this.nd = 0; this.cut = false;
    // a line that stops short of its own beginning has a last piece nobody drew; one that runs on past it has none
    this.gap = this.N < world.px.length ? 0 : Math.hypot(world.px[0] - world.px[this.N - 1], world.pz[0] - world.pz[this.N - 1]); this.L = world.lapL + this.gap;
  }
  get smokes() { return this.base.smokes; }
  lapOf(s) { return Math.floor(s / this.L); }
  local(s) { return s - this.lapOf(s) * this.L; }
  // from one place to another by the shorter way round: a car a lap down is right in front of you, not miles behind
  apart(d) { return d - this.L * Math.round(d / this.L); }
  height(x, z) { return this.base.height(x, z); }
  surface(x, z) { return this.base.surface(x, z); }
  halfAt(i) { return this.base.halfAt(((i % this.N) + this.N) % this.N); }
  indexAt(s) { const k = this.lapOf(s), r = s - k * this.L, ps = this.base.ps; let i = Math.min(this.N - 1, Math.max(0, Math.round(r / this.meta.pathStep))); while (i < this.N - 1 && ps[i + 1] <= r) i++; while (i > 0 && ps[i] > r) i--; return k * this.N + i; }
  pathAt(s, out) {
    const w = this.base, r = this.local(s); if (r <= w.lapL || !this.gap) return w.pathAt(r, out);
    const a = this.N - 1, u = (r - w.lapL) / this.gap, dx = w.px[0] - w.px[a], dz = w.pz[0] - w.pz[a]; out.x = w.px[a] + dx * u; out.z = w.pz[a] + dz * u; out.hx = dx / this.gap; out.hz = dz / this.gap; return out;
  }
  _near(x, z, hint, reach) {
    const w = this.base, N = this.N; let best = hint, bd = Infinity;
    for (let i = hint - reach; i <= hint + reach; i++) { const j = ((i % N) + N) % N, dx = w.px[j] - x, dz = w.pz[j] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
    const k = Math.floor(best / N); this.nd = Math.sqrt(bd); this.ns = k * this.L + w.ps[best - k * N]; return best;
  }
  // (as in js/world.js: a track that runs beside or across itself, and the rig stays on the stretch it was on)
  stayOnPath(x, z, hint, reach = 80) { const i = this._near(x, z, hint, 10), d = this.nd, s = this.ns, j = this._near(x, z, hint, reach); if (d > this.nd + 4 || d > 12) return j; this.nd = d; this.ns = s; return i; }
}

// A lap that counts: the best one with its splits, and the fastest ever through each part. Returns what it beat.
export function keepLap(save, trail, rig, time, splits) {
  const best = save.best[trail], isBest = !best || !best.time || time < best.time; let parts = null;
  if (isBest) save.best[trail] = { time: Math.round(time), rig };
  if (splits) { const all = save.sect || (save.sect = {}), old = all[trail], had = old && old.length === splits.length;
    let fast = 0; const gold = splits.map((x, i) => { if (!had || x < old[i]) { fast++; return x; } return old[i]; });
    all[trail] = gold; if (isBest) save.best[trail].splits = splits;
    parts = { n: splits.length, fast: had ? fast : -1, ideal: gold.reduce((a, b) => a + b, 0) }; }
  return { isBest, was: best && best.time || 0, parts };
}
