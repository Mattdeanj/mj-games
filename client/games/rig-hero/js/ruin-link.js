// The same ruins for everybody in the room (js/ruin.js). Whoever's weapon it was works out what it broke and tells the others. Somebody who has just come asks, and the
// driver who has been here longest sends all there is. It goes over the relay that the digging uses (js/earth-link.js), under a number of its own.
import { trailNo } from "./remote.js";
export const RUIN = -11;      // (-8 digging, -9 Hunted, -10 a heist: js/net.js)
const NEWS = 0, ASK = 1, ALL = 2, MOST = 380, GAP = 0.2, LONG = { 0: 1, 1: 6, 2: 6, 3: 2, 4: 2, 5: 5 }, no = id => +String(id).replace(/\D/g, "") || 0;      // LONG: how many numbers each kind of news has

export class RuinLink {
  constructor(game, ruin) { this.g = game; this.r = ruin; this.net = game.net; const w = game.world; this.place = trailNo(w.meta.place || w.meta.id); this.out = []; this.t = 0; this.net.onRuin = this._on = (from, a) => { try { this.take(from, a); } catch (e) { console.error(e); } }; this.asks = this.net.drivers.length ? 4 : 0; this.wait = 0; this.got = new Set(); this._ask(); }
  // (again if nobody has answered: a phone that is still loading the place can miss it)
  _ask() { if (this.asks-- > 0) { this.wait = 5; this.got.clear(); this.net.pit([RUIN, this.place, ASK]); } }
  // Back in the room after the connection dropped: what was broken meanwhile
  again() { if (this.net.drivers.length) { this.asks = 3; this._ask(); } }
  say(rec) { this.out.push([NEWS, rec]); }
  tick(dt) { if (this.wait > 0 && (this.wait -= dt) <= 0) this._ask(); if ((this.t += dt) < GAP) return; this.t = 0; for (let n = 0; n < 2 && this.out.length; n++) { const what = this.out[0][0], a = [RUIN, this.place, what]; while (this.out.length && this.out[0][0] === what && a.length + this.out[0][1].length <= MOST) a.push(...this.out.shift()[1]); this.net.pit(a); } }
  take(from, a) {
    if (a[1] !== this.place) return; const what = a[2];
    if (what === ASK) { const here = this.net.drivers.map(d => d.id).filter(id => id !== from && id !== this.net.you); if (here.some(id => no(id) < no(this.net.you) && this._here(id))) return; const all = this.r.whole(); for (const r of all.length ? all : [[0]]) this.out.push([ALL, r]); return; }
    if (what === ALL) { if (!(this.wait > 0)) return; this.asks = 0; this.wait = 5; } for (let i = 3; i < a.length;) { const n = LONG[a[i]]; if (!n || i + n > a.length) break; if (what === ALL && a[i] === 2) { if (this.r.hurt.has(a[i + 1]) && !this.got.has(a[i + 1])) { i += n; continue; } this.got.add(a[i + 1]); } if (a[i]) this.r.take(a.slice(i, i + n), what === ALL); i += n; }
  }
  _here(id) { const r = this.g.remotes.get(id); return !!r && r.seen; }
  dispose() { if (this.net.onRuin === this._on) this.net.onRuin = null; }
}
