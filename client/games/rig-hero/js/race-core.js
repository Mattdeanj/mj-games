// The rules of a race, with no drawing in them (js/race.js puts them on screen; tests/race.mjs runs them bare).
// A race is the trail from its start to a finish line, everyone away together on the green. Whoever is first over the
// line wins. A computer's rig has to drive all of it: when it is on its side, has fallen off the trail or has made no
// ground for GIVE_UP seconds (sooner for a better driver, `giveUp` in LEVELS) it is put back on the trail a little way back (RESET_HOLD is 0: the owner took the ten second hold out), which is what Back
// to trail costs the player in a race too. The third time at the same spot it is set down just past it, as the player's
// third Back to trail is, and held for SPOT_HOLD: nothing on the real ground can end anyone's race.
import { Vehicle } from "./physics.js";
import { setDown } from "./set-down.js";
import { touch, trunks } from "./contact.js";
import { RaceDriver, LEVELS } from "./race-driver.js";
import { Temper, asDriven } from "./rivals.js";

export { LEVELS };
export const GIVE_UP = 45, RESET_HOLD = 0, SPOT_HOLD = 25, GRID_GAP = 8, GRID_SIDE = 1.9, MAX_RIVALS = 11, POCKET_RIVALS = 7, SPLIT_RIVALS = 5;      // how many rivals a computer, a phone or tablet, and a split screen take
const AWAY = 4, CROWD = 4;      // once over the line a rig rolls to a stop and after this many seconds makes room for the next, in a field of more than this many
const IDLE = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
export const place = n => ORD[n - 1] || n + "th";

// Where a race over this trail can end: [id, name, metres along]. The short ones end just past an obstacle, so that a
// short race still has one in it; a circuit or a road with none is cut by distance.
export function raceEnds(world) {
  // (a road with a start and a finish line of its own, like Pikes Peak, is raced between them)
  const S0 = world.startS || 0, L = world.finishS > S0 ? world.finishS : world.length, obs = (world.obstacles || []).filter(o => o.s0 > S0 && o.s1 < L), out = [], add = (id, name, s) => { s = Math.min(L, s); if (s < L - 150 && !out.some(e => Math.abs(e[2] - s) < 150)) out.push([id, name, s]); };
  if (obs.length) { add("short", "First obstacle", obs[0].s1 + 60); if (obs.length > 3) add("medium", "Three obstacles", obs[2].s1 + 60); }
  else { add("short", "One mile", S0 + 1609); add("medium", "Three miles", S0 + 4828); }
  out.push(["full", world.meta.paved && world.meta.paved.loop ? "Whole lap" : "Whole trail", L]);
  return out;
}
export function raceEnd(world, id) { const all = raceEnds(world); return (all.find(e => e[0] === id) || all[0])[2]; }

// How far a rig may run to finish: a finish line inside the road is crossed where it is, a trail's end is 8 m short of its data.
export function finishAt(world, fin) { return world.finishS > 0 ? Math.min(world.finishS, fin) : Math.min(world.length - 8, fin); }
// The starting grid: two abreast, the rows GRID_GAP apart, slot 0 at the front on the left. Where the ground beside the
// line will not take a rig the row stands in single file. Returns the slot's place: metres along and metres to the right.
// `startS`: the road's own start line, where it has one; the front row stands just behind it.
// A big grid at a trailhead stands far enough up the road that the sign over it (14 m along) is behind you, not across your view.
export function gridSlot(k, n, startS = 0) { const rows = Math.ceil(n / 2), row = k >> 1, on = startS || n <= CROWD ? 0 : Math.max(0, 20 - (rows - 1 - (yourSlot(n) >> 1)) * GRID_GAP); return { s: on + Math.max(0, startS - 8 - (rows - 1) * GRID_GAP) + 5 + (rows - 1 - row) * GRID_GAP, lat: k & 1 ? GRID_SIDE : -GRID_SIDE }; }
// Your slot against the computer: at the front of a small field, in the middle of a big one, so there is somebody to pass.
// people: how many of the n are people. They stand side by side.
export function yourSlot(n, people = 1) { return n - people <= CROWD - 1 ? 0 : 2 * Math.floor(n / 4); }
// Stand a rig on its slot and let it settle. If it slides or leans there it goes on the line itself, a little further back.
export function standOn(world, veh, s, lat) {
  const o = {}; world.pathAt(s, o); const hd = Math.atan2(o.hx, -o.hz);
  if (lat) {
    veh.place(o.x - o.hz * lat, o.z + o.hx * lat, hd); const x = veh.p[0], z = veh.p[2];
    for (let i = 0; i < 110; i++) veh.step(1 / 60, IDLE);
    if (veh.upY > 0.9 && Math.hypot(veh.p[0] - x, veh.p[2] - z) < 0.5 && isFinite(veh.p[1])) return s;
  }
  return setDown(world, veh, s, 0);
}

// One rig the computer drives in a race.
export class Racer {
  constructor(world, rig, gear, level, opts = {}) {
    this.w = world; this.rig = rig; this.gear = gear instanceof Set ? gear : new Set(gear || []); this.L = typeof level === "object" ? level : LEVELS[level] || LEVELS.medium; this.name = opts.name || rig.name; this.cpu = true;
    this.who = opts.who || null; this.temper = this.who ? new Temper(this.who, this.L.id, opts.seed, opts.grudge, opts.told) : null; this.L = asDriven(this.L, this.who); this.crowd = !!opts.crowd; this.away = false; this.others = opts.others || null;
    this.veh = new Vehicle(rig, this.gear, world, { rockMu: world.meta.biome === "slickrock" ? 1.16 : 1 });
    this.finish = opts.finish || world.length;
    this.veh.wideOwn = true;      // a computer rival sets its own pace for every bend, and its levels were timed that way (physics.js, running wide)
    this.lap = opts.lap || null;      // a race over more than one lap (js/laps.js): `s` is then metres since the first start
    this.drv = new RaceDriver(this.lap || (opts.line ? opts.line.world : world), this.veh, this.L, { others: opts.others, room: opts.line && opts.line.room, finish: this.finish, seed: opts.seed, temper: this.temper, crowd: opts.crowd }); this.drv.gear = this.gear;
    this.s = 0; this.inp = IDLE; this.done = false; this.time = 0; this.resets = 0; this.spotted = 0; this.hold = 0; this.downT = 0; this.offT = 0; this.lastS = -99; this.here = 0; this.best = 0; this.bestT = 0; this.react = this.L.react * (0.7 + Math.random() * 0.6);
  }
  stand(s, lat) { this.s = standOn(this.w, this.veh, s, lat); this.veh.events.length = 0; this.drv.moved(this.s); this.w.pass(this.w.nearestOnPath(this.veh.p[0], this.veh.p[2], -1, 200), this.s); this.s = this.w.ns; }
  // where on the track's own line it is
  get spot() { return this.lap ? this.lap.local(this.s) : this.s; }
  // Is somebody standing there? In a big field there is a queue behind a rig that has been stuck: it is set down past the spot, and held, not on top of them.
  _taken(s) { for (const q of this.others ? this.others() : []) if (q.veh && q.veh !== this.veh && !q.veh.away && Math.abs(this.lap ? this.lap.apart(q.s - s) : q.s - s) < 5) return true; return false; }
  // Put back on the trail. Returns what happened, for whoever is watching.
  reset(why) {
    const v = this.veh, best = Math.max(this.s, this.best);
    if (why === "over" || why === "off") this.drv.slipped(0.8);
    if (this.temper) this.temper.clear(); this.resets++; this.here = Math.abs(best - this.lastS) < 15 ? this.here + 1 : 0; this.lastS = best;
    const past = this.here >= 2 || this.crowd && this._taken(best - 6); if (past) { this.here = 0; this.spotted++; }
    v.winch = null; v.strap = null;
    const aim = past ? best + 10 : best - 6, base = this.lap ? Math.max(0, this.lap.lapOf(aim)) * this.lap.L : 0;
    const to = base + setDown(this.w, v, Math.max(0, Math.min(this.w.length - 6, aim - base)), past ? 1 : 0);
    v.events.length = 0; this.drv.moved(to); this.s = to; this.best = Math.max(this.best, to); this.bestT = -1; this.hold = past ? SPOT_HOLD : RESET_HOLD; this.downT = 0; this.offT = 0;
    if (past) this.lastS = to;
    return { past, why, s: to };
  }
  // One physics step. t: seconds since the green (negative before it). Returns a reset's report, or null.
  step(dt, t) {
    const v = this.veh; let note = null;
    if (this.away) return null; if (this.done && (this.crowd || this.lap) && t - this.time > AWAY) { this.away = v.away = true; return null; }
    if (this.done) { this.inp = this.s < this.finish + 25 && v.fwdSpeed > 1 ? { drive: 0, brake: 0.5, steer: this.inp.steer * 0.9, reverse: false, handbrake: false } : IDLE; v.step(dt, this.inp); return null; }      // over the line: roll to a stop
    if (t < this.react) { this.inp = IDLE; v.step(dt, IDLE); return null; }
    if (this.hold > 0) { this.hold -= dt; this.inp = IDLE; v.step(dt, IDLE); return null; }
    const inp = this.inp = this.drv.input(dt); this.s = inp.s; if (this.drv.queued) this.bestT = Math.min(t, this.bestT + dt);      // (waiting its turn is not being stuck)
    if (this.bestT < 0 || this.s > this.best + 1) { this.best = Math.max(this.best, this.s); this.bestT = t; }
    v.step(dt, inp); trunks(v, this.w);
    this.downT = v.upY < 0.35 ? this.downT + dt : 0; this.offT = inp.off > 40 ? this.offT + dt : 0;
    if (!isFinite(v.p[0] + v.p[1] + v.p[2])) note = this.reset("lost");
    else if (this.downT > 2.5) note = this.reset("over");
    else if (this.offT > 3) note = this.reset("off");
    else if (t - this.bestT > (this.L.giveUp || GIVE_UP)) note = this.reset("stuck");
    if (this.s >= this.finish) { this.done = true; this.time = t; }
    return note;
  }
}

// Rigs that touch stop, turn and share their speed as anywhere else in the game (js/contact.js). `rigs`: every vehicle on the
// trail, the player's too. (It used to be a soft push with a limit: into the back of a rival at 30 mph and you came out of its front.)
// `apart`: how many of the first rigs have their touches with each other worked out elsewhere (a split screen's two drivers).
// Twice over, so three nose to tail do not press the middle one into its neighbours. told(i, hit, j): how hard rig i was hit, and by which. One that is `away` is off the road, parked.
export function shove(rigs, apart = 0, told = null) {
  for (const v of rigs) v.push = null;
  for (let n = 0, met = 1; n < 2 && met; n++) { met = 0;
    for (let i = 0; i < rigs.length; i++) for (let j = Math.max(i + 1, i < apart ? apart : 0); j < rigs.length; j++) { if (rigs[i].away || rigs[j].away) continue; const hit = touch(rigs[i], rigs[j]); if (hit) { met = 1; if (told && hit > 1.5) { told(i, hit, j); told(j, hit, i); } } } }
}
// The running order: finishers by their time, then everyone still out by how far along they are.
// `all`: [{ s, done, time }]. Returns the same objects, first to last.
export function order(all) { return all.slice().sort((a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0) || (a.done ? a.time - b.time : b.s - a.s)); }
