// The giant ape's legs (the owner, 2027-01-02: "I would like the big monkey to be on two feet if he's standing or walking, running he can do on all four. Also
// he should be able to climb buildings"). On four feet it is js/paws.js as it was. This adds:
//  - Upright. Standing and walking, it is on its hind feet and its hands hang; from `tracks.upright[1]` m/s up it drops on to them and runs on all fours, and below
//    `upright[0]` it stands up again. On a steep hill, in deep water, hurt or lying down it is on four. `rise` is how far up it is, 0 to 1, for whoever draws it (js/beast-model.js).
//  - Roofs and walls, where there are any (`climbs`, given by js/beast-ui.js in a city): js/facade.js.
import { Paws } from "./paws.js";

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, STEEP = 0.93, RISE = 0.75, UNDER = 0.5;      // how level the ground must be to stand up on (cosine); how long it takes, s; how far behind the middle of its mass its feet then are, m

export class Ape extends Paws {
  constructor(veh, rubbed) { super(veh, rubbed); this.rise = 1; this.two = true; this._at(); }
  reset(sp = 0) { this.two = sp < this.veh.rig.tracks.upright[1]; this.rise = +this.two; this._at(); super.reset(sp); }
  _at() { const e = this.rise * this.rise * (3 - 2 * this.rise); for (const f of this.feet) if (f.s > 1) f.fore = -this.aft + (this.aft - UNDER) * e; }
  _step(h, u, side, yaw) {
    const V = this.veh, [low, high] = V.rig.tracks.upright, sp = Math.hypot(u, side), s = this._slope(), was = this.two;
    this.two = sp < (was ? high : low) && s[1] > (was ? STEEP - 0.03 : STEEP) && V.m[4] > 0.8 && !this.swims && !(this.deep > V.clr) && !this.thrown.some(t => t) && !(V.tool && (V.tool.rest || V.tool.out));
    if (was && !this.two) for (const f of this.feet) if (f.s < 2) { this._held(f); this._lift(f, 0.34 + 0.08 * f.s); }      // down on to its hands, one and then the other
    this.rise = clamp(this.rise + (this.two ? h : -h * 1.6) / RISE); this._at(); super._step(h, u, side, yaw);
  }
  // A hand that hangs: as far as the legs are concerned it is over the ground under its shoulder, and carries nothing.
  _held(f) { const w = this.veh.world; this._under(f, 0, 0); f.on = false; f.went = false; f.sw = 0; f.slip = 0; f.x = f.fx = f.tx; f.z = f.fz = f.tz; const A = this.feet, mid = (A[2].on ? A[2].y : A[2].fy) * 0.5 + (A[3].on ? A[3].y : A[3].fy) * 0.5; f.y = f.fy = f.ty = clamp(w.height(f.x, f.z), mid - 1.5, mid + 1.5); f.lift = f.y; }
}
