// The same digging for everybody in the room (js/earth.js is one game's sheet of moved ground). Whoever digs works it out, slides and all, and tells the others by how much
// each spot has changed; they add it to theirs. Somebody who has just come asks, and the driver who has been here longest sends all there is.
// It goes over the relay the derby uses (`rig:pit`: numbers only, 400 to a message), under a number of its own, for the trail it is on.
import { trailNo } from "./remote.js";
import { works } from "./diggers.js";
export const DIG = -8;
const NEWS = 0, ASK = 1, ALL = 2, MOST = 380, GAP = 0.25, UP = 700, WAIT = 4;      // what a message is; numbers in one; s between two rounds of them; so that a depth in cm is never below 0; s to wait for the answer to ASK
const no = id => +String(id).replace(/\D/g, "") || 0;

export class EarthLink {
  constructor(game) { this.g = game; this.net = game.net; const w = game.world; this.place = trailNo(w.meta.place || w.meta.id); this.out = []; this.t = 0; this.late = 0; this.net.onDig = this._on = (from, a) => { try { this.take(from, a); } catch (e) { console.error(e); } }; this.asked = this.net.drivers.length ? 0 : -1; if (this.asked === 0) this.net.pit([DIG, this.place, ASK]); }
  // A square's list [i, j, cell, cm, cell, cm ...] as numbers for the wire: i, j, how many, and a number for each cell
  _pack(what, l) { for (let k = 2; k < l.length;) { const n = Math.min(300, (l.length - k) / 2), r = [l[0], l[1], n]; for (let q = 0; q < n; q++, k += 2) r.push(l[k] + 256 * (Math.max(-UP, Math.min(UP, l[k + 1])) + UP)); this.out.push([what, r]); } }
  tick(dt) {
    const w = this.g.world, W = w.works; this.t += dt; if (this.asked >= 0 && (this.asked += dt) > WAIT) this.asked = -1; if (this.t < GAP) return; this.t = 0; if (!W) return;
    if ((this.late += GAP) > 1) { this.late = 0; W.retry(); } for (const l of W.news()) this._pack(NEWS, l);
    for (let n = 0; n < 4 && this.out.length; n++) { const what = this.out[0][0], a = [DIG, this.place, what]; while (this.out.length && this.out[0][0] === what && a.length + this.out[0][1].length <= MOST) a.push(...this.out.shift()[1]); this.net.pit(a); }
  }
  take(from, a) {
    if (a[1] !== this.place) return; const what = a[2], w = this.g.world;
    if (what === ASK) {      // the one here longest answers; not whoever asked
      const here = this.net.drivers.map(d => d.id).filter(id => id !== from && id !== this.net.you); if (here.some(id => no(id) < no(this.net.you) && this._here(id)) || !w.works) return; const W = w.works; W.news(1e9); this.out = this.out.filter(o => o[0] === NEWS); for (const l of W.whole()) this._pack(ALL, l); return;
    }
    if (what === ALL && this.asked < 0) return; if (what === ALL) this.asked = 0; const list = []; for (let i = 3; i + 2 < a.length;) { const n = a[i + 2], l = [a[i], a[i + 1]]; if (!(n > 0 && n <= MOST && Number.isInteger(n) && i + 3 + n <= a.length)) break;      // (a broken message: what is left of it is no use, and must not hold the game up)
      for (let q = 0; q < n; q++) { const x = a[i + 3 + q]; l.push(x & 255, (x >> 8) - UP); } i += 3 + n; list.push(l); } works(w).take(list, what === ALL);
  }
  _here(id) { const r = this.g.remotes.get(id); return !!r && r.seen; }
  dispose() { if (this.net.onDig === this._on) this.net.onDig = null; }
}
