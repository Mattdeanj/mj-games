// The Coppersmith standing up: what its legs do (the arms and everything in them: js/coppersmith-combat.js). Physics only, as js/legs.js and js/diggers.js are: js/coppersmith.js turns the truck into this and back, and
// js/coppersmith-model.js draws both. (The owner, 2026-12-31, yes to "punches, grabs and throws rigs, has an arm cannon".)
//
// The legs are the walker's, with one thing more: the truck comes out of the change as fast as it was driven, which is quicker than it can run. So it lands on
// its feet and slides, sparks and all, until it is slow enough to take a step.
import { Legs } from "./legs.js";

const SLIDES = 1.18, STEPS = 0.8;      // shares of its top speed: faster than the first and it slides, until it is down to the second
export class BotLegs extends Legs {
  constructor(veh, rubbed) { super(veh, rubbed); this.sliding = 0; }
  // A step that goes with a blow is a quick one: the foot has to be there when the steel is.
  _lift(f, T) { const t = this.veh.tool; super._lift(f, t && (t.mode === "swing" || t.mode === "hook") ? T * 0.45 : T); }
  _step(h, u, side, yaw) {
    const V = this.veh, top = V.rig.vmax, sp = Math.hypot(u, side); if (sp > top * SLIDES && V.m[4] > 0.5) this.slid = true; else if (sp < top * STEPS) this.slid = false;
    if (!this.slid) { this.sliding = Math.max(0, this.sliding - h * 4); return super._step(h, u, side, yaw); }
    // one foot ahead of the other, side on to the way it goes, and both of them on the ground
    const w = V.world, reach = this.most + 0.25, hy = V.p[1] + V.m[4] * this.hipY; let down = false;
    for (const f of this.feet) { this._under(f, f.side * 0.55, f.side * 0.2); const y = w.height(f.tx, f.tz); if (hy - y > reach) { f.x = f.tx; f.z = f.tz; f.y = hy - this.most; f.on = false; f.sw = 0.6; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.ty = y; f.T = 0.3; f.lift = f.y; continue; } const was = f.on; this._plant(f, f.tx, f.tz, was ? 0 : 1); down = true; }
    this.sliding = down ? Math.min(1, this.sliding + h * 8) : 0;
  }
}
