// The giant ape's legs (the owner, 2027-01-02: "I would like the big monkey to be on two feet if he's standing or walking, running he can do on all four. Also
// he should be able to climb buildings"). On four feet it is js/paws.js as it was. This adds:
//  - Upright. Standing and walking, it is on its hind feet and its hands hang; from `tracks.upright[1]` m/s up it drops on to them and runs on all fours, and below
//    `upright[0]` it stands up again. On a steep hill, in deep water, hurt or lying down it is on four. `rise` is how far up it is, 0 to 1, for whoever draws it (js/beast-model.js).
//  - Roofs and walls, where there are any (`climbs`, given by js/beast-ui.js in a city): js/facade.js.
import { Paws } from "./paws.js";
import { Facade } from "./facade.js";

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, STEEP = 0.93, RISE = 0.75, UNDER = -0.1;      // how level the ground must be to stand up on (cosine); how long it takes, s; how far behind the middle of its mass its feet then are, m

export class Ape extends Paws {
  constructor(veh, rubbed) { super(veh, rubbed); this.rise = 1; this.two = true; this.climb = null; this.own = { lie: this.g.lie, right: this.g.right }; this._at(); }
  // In a city: the buildings are there to be climbed.
  climbs(sites, city) { this.climb = new Facade(this, sites, city); }
  get on() { return !!this.climb && this.climb.on; }
  get cling() { return this.climb ? this.climb.cling : 0; }
  get land() { return this.climb && this.climb.base === this.veh.world ? this.climb.world : null; }      // (the ground with the roofs in it, for whoever draws it)
  sub(h, input) { const C = this.climb, V = this.veh, w = V.world; if (!C) return super.sub(h, input); const L = C.land(w); if (C.sub(h, input)) return; this.g.lie = C.high ? 0 : this.own.lie; this.g.right = this.own.right * (C.high ? 2 : 1); V.world = L; try { super.sub(h, input); } finally { V.world = w; } }
  follow(W) { const C = this.climb, V = this.veh, w = V.world; if (!C || !w) return super.follow(W); const L = C.land(w), h = this.t === undefined ? 0 : Math.min(0.1, V.time - this.t); if (C.follow(h)) { this.t = V.time; this._read(W, h); return; } V.world = L; try { super.follow(W); } finally { V.world = w; } }
  reset(sp = 0) { if (this.climb) this.climb.reset(); this.two = sp < this.veh.rig.tracks.upright[1]; this.rise = +this.two; this._at(); super.reset(sp); }
  _at() { const e = this.rise * this.rise * (3 - 2 * this.rise); for (const f of this.feet) if (f.s > 1) f.fore = -this.aft + (this.aft - UNDER) * e; }
  _step(h, u, side, yaw) {
    const V = this.veh, [low, high] = V.rig.tracks.upright, sp = Math.hypot(u, side), s = this._slope(), was = this.two, steep = this.climb && this.climb.high ? 0.4 : STEEP;      // (on a pitched roof it keeps its feet under it: there is no room for its hands)
   
    this.two = sp < (was ? high : low) && s[1] > (was ? steep - 0.03 : steep) && V.m[4] > 0.8 && !this.swims && !(this.deep > V.clr) && !this.thrown.some(t => t) && !(V.tool && (V.tool.rest || V.tool.out));
    if (was && !this.two) for (const f of this.feet) if (f.s < 2) { this._held(f); this._lift(f, 0.34 + 0.08 * f.s); }      // down on to its hands, one and then the other
    this.rise = clamp(this.rise + (this.two ? h : -h * 1.6) / RISE); this._at(); super._step(h, u, side, yaw);
  }
  // A hand that hangs: as far as the legs are concerned it is over the ground under its shoulder, and carries nothing.
  _held(f) { const w = this.veh.world; this._under(f, 0, 0); f.on = false; f.went = false; f.sw = 0; f.slip = 0; f.x = f.fx = f.tx; f.z = f.fz = f.tz; const A = this.feet, mid = (A[2].on ? A[2].y : A[2].fy) * 0.5 + (A[3].on ? A[3].y : A[3].fy) * 0.5; const y = w.height(f.x, f.z); f.y = f.fy = f.ty = Math.abs(y - mid) < 1.5 ? y : mid; f.lift = f.y; }
}
