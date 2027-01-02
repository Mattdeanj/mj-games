// What a spotter would call when the rig isn't getting anywhere: one thing to do at a time, in an order that gets it out.
// Kept apart from the game so tests/coach.mjs can do exactly what it says and count the places where that works.
import { MODES, SURFACES, SAND, MUD, SNOW } from "./surfaces.js";
import { alive, stuckWord } from "./character.js";

// Creeping: the gas down on sand, mud or snow, the tyres digging, and slower than this (m/s) for this long (s). It is never quite stuck,
// so nothing was said, and on street pressure a heavy rig went on at 1 to 4 mph for as long as the sand lasted.
const CREEP = 2.2, CREEP_FOR = 2.5, CREEP_SAYS = /^(4H|mode-|air)/;      // and what is called then: only what takes a tap and keeps the rig moving
// Labouring: the gas down in high range with the tyres holding, and still slower than CREEP: the engine is out of pull. Big tyres on
// a small engine do it on any grade up high, and the hints talked about lockers and tyre pressure while it stalled.
const LUG_FOR = 2.5, HOLDS = 0.6;      // for how long (s), and the most wheelspin (m/s) that still counts as holding
const MATE_AFTER = 1;      // other lines to try before calling on the convoy rig: its strap gets a rig out nearly every time, but it takes longer than backing up once
const TRIES = 3;      // other lines to try before the coach calls it: of 169 places a rig got out of, 152 took no more

// what this maker calls trail control
export const crawlName = rig => /^(toyota|lexus)/.test(rig.id) ? "Crawl Control" : "Trail Control";

export class Coach {
  constructor(rests = true) { this.rests = rests; this.stuckT = 0; this.slowT = 0; this.creepT = 0; this.lugT = 0; this.said = []; this.at = null; this.from = null; }
  // Watches the pedal and the rig. Stuck is standing still with the pedal down, or rocking and slewing about on one spot.
  watch(dt, v, drive, busy, s) {
    const on = (Math.abs(drive) > 0.35 || v.crawling) && !busy, x = v.p[0], z = v.p[2];
    this.stuckT = on && Math.abs(v.fwdSpeed) < 0.35 ? this.stuckT + dt : Math.max(0, this.stuckT - dt * 2);
    const digs = this.rests && on && drive > 0.6 && v.fwdSpeed < CREEP && v.wheels.filter(w => w.contact && (w.surf === SAND || w.surf === MUD || w.surf === SNOW)).length >= 2 && v.wheels.some(w => w.spin > 1.2 || w.sink + (w.rut || 0) > 0.12);
    this.creepT = digs ? this.creepT + dt : Math.max(0, this.creepT - dt * 2);
    this.lugT = on && drive > 0.6 && v.fwdSpeed < CREEP && labours(v) ? this.lugT + dt : Math.max(0, this.lugT - dt * 2);
    if (!this.from || Math.hypot(x - this.from[0], z - this.from[1]) > 1.5) { this.from = [x, z]; this.slowT = 0; } else if (on) this.slowT += dt; else if (this.rests && !busy && Math.abs(drive) < 0.05) this.slowT = Math.max(0, this.slowT - dt);      // (off the pedal it winds down: a rig parked and revved now and then is not stuck. Not for the convoy rig: it stops to wait for you in the middle of being stuck, and was left behind twice as often)
    // A new place, 8 m on: nothing has been tried here yet. With s (metres along the trail) backing up for another go is not a
    // new place: it used to be, so the same things were called again and again. Being set down somewhere else is.
    if (this.at && (s === undefined ? Math.hypot(x - this.at[0], z - this.at[1]) > 8 : s > this.at[2] + 8 || s < this.at[2] - 40 || Math.hypot(x - this.at[0], z - this.at[1]) > 45)) { this.at = null; this.said.length = 0; }      // (45 m in a straight line as well: far off the trail, and off the route in a town, the game holds s still)
    this.s = s;
  }
  // Something new is pulling (the strap has just gone on): give it time before calling anything else.
  easy() { this.stuckT = this.slowT = this.creepT = this.lugT = 0; }
  get stuck() { return Math.max(this.stuckT, this.slowT - 5); }
  get lugging() { return this.lugT > LUG_FOR; }
  get creeping() { return this.creepT > CREEP_FOR || this.rests && this.lugging; }
  // Everything has been tried at this spot and it still will not go: Back to trail then sets the rig down past it at once.
  get beaten() { return this.said.indexOf("past") >= 0; }
  // The next thing to call, or null. c: { drive, has: gear id -> true if fitted, boards: how many lie on the ground,
  // past: what the key that sets the rig back on the trail is called, where that can set it down past the spot,
  // mate: the convoy rig, if there is one: { name, ready: in front, standing still and in reach of the strap } }
  next(v, c) {
    const creep = this.stuck < 1.2; if (creep && !this.creeping) return null;
    if (v.crawling && Math.abs(c.drive) < 0.35) c.drive = c.drive < 0 ? -1 : 1;      // trail control has the pedals, and pushes as hard as it can
    let a = advise(v, { drive: c.drive, has: c.has, boards: c.boards, stuckT: this.stuck, lug: this.lugging, tried: id => this.said.filter(x => x === id).length });
    if (creep) return a && (CREEP_SAYS.test(a.do) || this.lugging && a.do === "4L") ? a : null;      // (not noted as tried: it is on its way)
    // nothing on board has done it, and there is another rig to pull: once a spot
    if (a && a.do === "line" && c.mate && this.said.filter(x => x === "line").length >= MATE_AFTER && !this.said.some(x => x === "mate" || x === "strap")) a = c.mate.ready ? { do: "strap", text: c.mate.name + " can pull you out. Hook the tow strap%.", key: "U" } : { do: "mate", text: c.mate.name + " can pull you out. Send it ahead with the Convoy key% and hold still.", key: "J" };
    // the last resort, another line, has failed TRIES times: say so rather than call it for ever
    if (a && a.do === "line" && c.past && this.said.filter(x => x === "line").length >= TRIES) a = { do: "past", text: (c.has("winch") || alive(v.rig) ? "Nothing left to try here. " : "Beaten here without a winch. ") + c.past + "% sets you down just past it.", key: "⌫" };
    if (a) { if (!this.at) this.at = [v.p[0], v.p[2], this.s]; this.said.push(a.do); }
    return a;
  }
}

// In high range with low range to go to, every tyre on the ground and none of them slipping.
const holds = v => v.wheels.every(w => w.contact && w.spin < HOLDS);
const labours = v => v.tc !== "4L" && v.kit.ranges.indexOf("4L") >= 0 && !v.ev && holds(v);

// The order. On soft ground the free and lasting things first (stop the wheelspin, air down), then the boards and the
// shovel once each: with those first, and dug again by the next go at full throttle, a rig was told to dig for ever.
// Returns { do, text, key }: `%` in the text is where the key goes on a keyboard.
export function advise(v, c) {
  const kit = v.kit, W = v.wheels, say = (id, text, key) => ({ do: id, text, key });
  if (alive(v.rig)) return c.stuckT > 3 ? say("line", stuckWord(v.rig)) : null;      // nobody here has an axle to lock
  const lifted = W.some(w => !w.contact || w.N < w.nStatic * 0.15), spinning = W.some(w => w.spin > 1.2), sunk = W.some(w => w.sink + (w.rut || 0) > 0.12);
  const on = k => W.filter(w => w.contact && w.surf === k).length, soft = on(SAND) + on(MUD) + on(SNOW) >= 2;
  const under = soft ? [SAND, MUD, SNOW].find(k => on(k) >= 2) : undefined, want = under === undefined ? null : MODES.find(m => m.matches.indexOf(SURFACES[under].terrain) >= 0);
  if (c.lug) return say("4L", "The engine is out of pull. Stop and shift to 4L%.", "3");
  if (v.tc === "4L" && !v.ev && holds(v) && c.drive > 0.6 && c.tried("run") < 2) return say("run", (v.crawl ? crawlName(v.rig) + " only creeps. Switch it off%, back up and take a run at it." : "Out of pull even in 4L. Back up and take a run at it.") + (v.gearing < 0.95 ? " Deeper axle gears in the Garage would help." : ""), v.crawl ? "K" : undefined);
  if (v.tc === "2H" && kit.ranges.indexOf("4H") >= 0) return say("4H", "Rear wheels only won't do it. Shift to 4H%.", "2");
  if (W.filter(w => w.clog > 0.7).length >= 2 && !spinning && c.tried("burst") < 2) return say("burst", "Mud has packed the tread. A burst of wheelspin throws it clear.");
  if (soft && (spinning || sunk) && want && v.mode !== want.id && kit.modes) return say("mode-" + want.id, "Digging in. Pick terrain mode " + want.name + "% to hold the wheelspin.", "M");
  if (soft && v.pressure < 2 && !v.tracks) return say("air", "Soft ground. Air the tyres down% so they float instead of digging.", "T");
  if (sunk && c.has("traction-boards") && !c.boards && c.tried("boards") < 1) return say("boards", "Dug in. Ease off and lay the traction boards%.", "V");
  if (sunk && c.has("shovel") && c.tried("dig") < 1) return say("dig", "Dug in. Dig the tyres out%.", "H");
  if (!c.tried("half") && soft && spinning && !(want && v.mode === want.id && kit.tcs) && Math.abs(c.drive) > 0.6) return say("half", "Digging in. Back up a little and come again on half throttle.");
  if (v.tc !== "4L" && kit.ranges.indexOf("4L") >= 0 && Math.abs(v.pitch) > 0.2) return say("4L", "Stop and shift to 4L% for the pulling force.", "3");
  if ((lifted || spinning) && !v.rearLock && kit.rl) return say("rear", "A wheel is spinning free. Lock the rear axle%.", "R");
  if ((lifted || spinning) && !v.frontLock && v.canLock(true)) return say("front", "Still spinning. Lock the front axle too%.", "F");
  if (lifted && !v.sway && kit.sway && v.tc !== "2H") return say("sway", "Disconnect the sway bar% so the front axle can reach the ground.", "B");
  if (v.pressure < 2 && !v.tracks) return say("air", "Air the tyres down% for more grip.", "T");
  if (c.has("winch") && !v.winch && c.stuckT > 3) return say("winch", "Out of grip. Run the winch%.", "X");
  if (sunk && c.tried("line") > c.tried("boards") && c.has("traction-boards") && !c.boards) return say("boards", "Dug in. Ease off and lay the traction boards%.", "V");
  if (kit.stock && !kit.rl && !v.tracks && (lifted || spinning) && c.stuckT > 5 && c.tried("line") > 0 && c.tried("fit") < 1) return say("fit", "This rig has no lockers from the factory. The Air Lockers card in the Garage adds them.");
  if (c.stuckT > 5) return say("line", "Try another line: back up and take it a little to one side.");
  return null;
}

// The hairpins of a trail, once per trail: { s: metres along, r: how tight over the whole bend (m), apex: over its tightest 6 m }.
export function hairpins(w) {
  const o = {}, H = [], out = [], L = 16;
  for (let s = 0; s <= w.length; s++) { w.pathAt(s, o); H.push(Math.atan2(o.hx, -o.hz)); }
  for (let i = 1; i < H.length; i++) H[i] = H[i - 1] + Math.atan2(Math.sin(H[i] - H[i - 1]), Math.cos(H[i] - H[i - 1]));
  for (let i = 0; i + L < H.length; i++) {
    if (Math.abs(H[i + L] - H[i]) < 1.75) continue;
    let k = i, at = i, most = 0;
    for (; k + L < H.length && Math.abs(H[k + L] - H[k]) > 1.6; k++) { const q = Math.abs(H[k + L] - H[k]); if (q > most) { most = q; at = k; } }
    let sharp = 0; for (let j = at; j + 6 <= at + L; j++) sharp = Math.max(sharp, Math.abs(H[j + 6] - H[j]));
    out.push({ s: at + L / 2, r: L / most, apex: 6 / sharp }); i = k + L;
  }
  return out;
}
// What to do about the hairpin coming up, or null. A locked rig will not come round one; a long one needs turn assist.
export function beforeBend(v, bend) {
  const kit = v.kit, own = (v.a + v.b) / Math.tan(v.rig.steer * Math.PI / 180), tight = bend.r < 1.3 * own;      // own: how tight the rig turns unlocked
  const rear = v.rearLock && !kit.rlAuto;
  if (v.frontLock) return { do: "unlock", text: "Hairpin ahead. Unlock " + (rear ? "both axles" : "the front axle") + "% or the rig runs wide.", key: rear ? "F, R" : "F" };
  if (rear) return { do: "unlock", text: "Hairpin ahead. Unlock the rear axle% to turn tighter.", key: "R" };
  if (tight && kit.turn && !v.turnAssist && v.tc !== "2H") return { do: "assist", text: "Tight hairpin ahead. Turn assist% swings the tail round.", key: "N" };
  if (bend.apex < 0.8 * own) return { do: "wide", text: "Switchback ahead. Swing wide before you turn, or stop and back up once." };
  return null;
}
