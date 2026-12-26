// The rules of a race, with no drawing in them (js/race.js puts them on screen; tests/race.mjs runs them bare).
// A race is the trail from its start to a finish line, everyone away together on the green. Whoever is first over the
// line wins. A computer's rig has to drive all of it: when it is on its side, has fallen off the trail or has made no
// ground for GIVE_UP seconds it is put back on the trail a little way back (RESET_HOLD is 0: the owner took the ten second hold out), which is what Back
// to trail costs the player in a race too. The third time at the same spot it is set down just past it, as the player's
// third Back to trail is, and held for SPOT_HOLD: nothing on the real ground can end anyone's race.
import { Vehicle } from "./physics.js";
import { setDown } from "./set-down.js";
import { RaceDriver, LEVELS } from "./race-driver.js";

export { LEVELS };
export const GIVE_UP = 45, RESET_HOLD = 0, SPOT_HOLD = 25, GRID_GAP = 8, GRID_SIDE = 1.9, MAX_RIVALS = 3;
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
export function gridSlot(k, n, startS = 0) { const rows = Math.ceil(n / 2), row = k >> 1; return { s: Math.max(0, startS - 8 - (rows - 1) * GRID_GAP) + 5 + (rows - 1 - row) * GRID_GAP, lat: k & 1 ? GRID_SIDE : -GRID_SIDE }; }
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
    this.w = world; this.rig = rig; this.gear = gear instanceof Set ? gear : new Set(gear || []); this.L = LEVELS[level] || LEVELS.medium; this.name = opts.name || rig.name; this.cpu = true;
    this.veh = new Vehicle(rig, this.gear, world, { rockMu: world.meta.biome === "slickrock" ? 1.16 : 1 });
    this.finish = opts.finish || world.length;
    this.drv = new RaceDriver(opts.line ? opts.line.world : world, this.veh, this.L, { others: opts.others, room: opts.line && opts.line.room, finish: this.finish, seed: opts.seed }); this.drv.gear = this.gear;
    this.s = 0; this.inp = IDLE; this.done = false; this.time = 0; this.resets = 0; this.spotted = 0; this.hold = 0; this.downT = 0; this.offT = 0; this.lastS = -99; this.here = 0; this.best = 0; this.bestT = 0; this.react = this.L.react * (0.8 + ((opts.seed || 0) * 0.37) % 0.4);
  }
  stand(s, lat) { this.s = standOn(this.w, this.veh, s, lat); this.veh.events.length = 0; this.drv.moved(this.s); this.w.nearestOnPath(this.veh.p[0], this.veh.p[2], -1, 200); this.s = this.w.ns; }
  // Put back on the trail. Returns what happened, for whoever is watching.
  reset(why) {
    const v = this.veh, best = Math.max(this.s, this.best);
    if (why === "over" || why === "off") this.drv.slipped(0.8);
    this.resets++; this.here = Math.abs(best - this.lastS) < 15 ? this.here + 1 : 0; this.lastS = best;
    const past = this.here >= 2; if (past) { this.here = 0; this.spotted++; }
    v.winch = null; v.strap = null;
    const to = setDown(this.w, v, Math.max(0, Math.min(this.w.length - 6, past ? best + 10 : best - 6)), past ? 1 : 0);
    v.events.length = 0; this.drv.moved(to); this.s = to; this.best = Math.max(this.best, to); this.bestT = -1; this.hold = past ? SPOT_HOLD : RESET_HOLD; this.downT = 0; this.offT = 0;
    if (past) this.lastS = to;
    return { past, why, s: to };
  }
  // One physics step. t: seconds since the green (negative before it). Returns a reset's report, or null.
  step(dt, t) {
    const v = this.veh; let note = null;
    if (this.done) { this.inp = this.s < this.finish + 25 && v.fwdSpeed > 1 ? { drive: 0, brake: 0.5, steer: this.inp.steer * 0.9, reverse: false, handbrake: false } : IDLE; v.step(dt, this.inp); return null; }      // over the line: roll to a stop
    if (t < this.react) { this.inp = IDLE; v.step(dt, IDLE); return null; }
    if (this.hold > 0) { this.hold -= dt; this.inp = IDLE; v.step(dt, IDLE); return null; }
    const inp = this.inp = this.drv.input(dt); this.s = inp.s;
    if (this.bestT < 0 || this.s > this.best + 1) { this.best = Math.max(this.best, this.s); this.bestT = t; }
    v.step(dt, inp);
    this.downT = v.upY < 0.35 ? this.downT + dt : 0; this.offT = inp.off > 40 ? this.offT + dt : 0;
    if (!isFinite(v.p[0] + v.p[1] + v.p[2])) note = this.reset("lost");
    else if (this.downT > 2.5) note = this.reset("over");
    else if (this.offT > 3) note = this.reset("off");
    else if (t - this.bestT > GIVE_UP) note = this.reset("stuck");
    if (this.s >= this.finish) { this.done = true; this.time = t; }
    return note;
  }
}

// Two rigs that touch push each other apart; they do not crash. `rigs`: every vehicle on the trail, the player's too.
// Each is as long as it is and as wide as it is (a line down its middle with its half width round it), so two can run
// side by side a hand apart without being pushed off the trail.
const _sa = [0, 0, 0, 0], _sb = [0, 0, 0, 0], clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
function spine(v, out) { const h = v.heading(), half = Math.max(0, (v.L - 2 * v.halfTrack - 0.3) / 2), fx = Math.sin(h) * half, fz = -Math.cos(h) * half; out[0] = v.p[0] - fx; out[1] = v.p[2] - fz; out[2] = v.p[0] + fx; out[3] = v.p[2] + fz; return out; }
export function shove(rigs) {
  for (const v of rigs) v.push = null;
  for (let i = 0; i < rigs.length; i++) for (let j = i + 1; j < rigs.length; j++) {
    const a = rigs[i], b = rigs[j], far = (a.L + b.L) * 0.5 + 0.5;
    if (Math.abs(b.p[0] - a.p[0]) >= far || Math.abs(b.p[2] - a.p[2]) >= far || Math.abs(a.p[1] - b.p[1]) > 2.5) continue;
    // the nearest points of the two middle lines
    const A = spine(a, _sa), B = spine(b, _sb), ux = A[2] - A[0], uz = A[3] - A[1], vx = B[2] - B[0], vz = B[3] - B[1], wx = A[0] - B[0], wz = A[1] - B[1];
    const uu = ux * ux + uz * uz, uv = ux * vx + uz * vz, vv = vx * vx + vz * vz, uw = ux * wx + uz * wz, vw = vx * wx + vz * wz, den = uu * vv - uv * uv;
    let sA = den > 1e-6 ? clamp01((uv * vw - vv * uw) / den) : 0.5, sB = vv > 1e-6 ? clamp01((uv * sA + vw) / vv) : 0.5; sA = uu > 1e-6 ? clamp01((uv * sB - uw) / uu) : 0.5;
    let dx = B[0] + vx * sB - (A[0] + ux * sA), dz = B[1] + vz * sB - (A[1] + uz * sA), d = Math.hypot(dx, dz);
    const reach = a.halfTrack + b.halfTrack + 0.4;
    if (d >= reach) continue;
    if (d < 0.05) { dx = b.p[0] - a.p[0]; dz = b.p[2] - a.p[2]; d = Math.hypot(dx, dz); if (d < 0.05) { dx = 1; dz = 0; d = 1; } }
    const f = Math.min(40000, (reach - d) * 30000), fx = dx / d * f, fz = dz / d * f, pa = a.push || (a.push = [0, 0]), pb = b.push || (b.push = [0, 0]);
    pa[0] -= fx; pa[1] -= fz; pb[0] += fx; pb[1] += fz;
  }
}
// The running order: finishers by their time, then everyone still out by how far along they are.
// `all`: [{ s, done, time }]. Returns the same objects, first to last.
export function order(all) { return all.slice().sort((a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0) || (a.done ? a.time - b.time : b.s - a.s)); }
