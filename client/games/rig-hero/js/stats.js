// A rig's numbers as it sits right now, gear and all, worked out from the same driving model the trail uses, so a
// gear card that changes how the rig drives changes its numbers here too. Also the Crawl Index: one score for the build.
import { Vehicle, limiter } from "./physics.js";

const SIN20 = Math.sin(20 * Math.PI / 180);
// A flat floor with a block under the front left tyre that can be raised: a ramp travel index (RTI) test, done by
// lifting the tyre straight up instead of driving up the ramp (the same crossed-up stance, with nothing sliding).
const rig4 = { h: 0, zEdge: 0 };
const rampWorld = {
  waters: [], boards: [], meta: {},
  height(x, z) { return x < 0 && z < rig4.zEdge ? rig4.h : 0; },
  normal(x, z, out) { out[0] = 0; out[1] = 1; out[2] = 0; return out; },
  surface() { return 1; }, waterDepth() { return 0; }, board() { return null; }
};
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };

// Ramp travel index: how far one front tyre can climb a 20 degree ramp before another tyre comes off the ground, over
// the wheelbase, times 1000. Measured with the sway bar disconnected, the way it is done for real.
function* climb(rig, gear, connected) {
  const lifts = h => {
    rig4.h = 0; const v = new Vehicle(rig, gear, rampWorld); v.sway = !connected; rig4.zEdge = -v.a + rig.wb * 0.5;
    v.place(0, 0, 0);
    for (let i = 0; i < 380; i++) { rig4.h = h * Math.min(1, i / 180); v.step(1 / 60, HOLD); }
    rig4.h = 0;
    if (!(v.upY > 0.5)) return true;
    for (const wh of v.wheels) if (!wh.contact || wh.N < wh.nStatic * 0.05) return true;
    return false;
  };
  let lo = 0.02, hi = 1.4;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (lifts(mid)) hi = mid; else lo = mid; yield; }
  return Math.round(lo / SIN20 / rig.wb * 100) * 10;
}
const ramps = new Map(), keyOf = (rig, ids) => rig.id + "|" + [...ids].sort().join(",");
function rti(rig, gear, connected) {
  if (rig.tracks) return undefined;      // no wheels to cross up
  const key = keyOf(rig, gear) + "|" + connected; if (ramps.has(key)) return ramps.get(key);
  const c = climb(rig, gear, connected); let q; do q = c.next(); while (!q.done); ramps.set(key, q.value); return q.value;
}
// The angle a bumper or the belly really clears, from where its lowest point sits now (a lift or bigger tyres raise it).
function angle(reach, height, r, half) {
  let lo = 2, hi = 88;
  for (let i = 0; i < 30; i++) { const a = (lo + hi) / 2, t = a * Math.PI / 180, h = half ? (reach - r * Math.tan(t / 4)) * Math.tan(t / 2) : (reach - r * Math.tan(t / 2)) * Math.tan(t); if (h < height) lo = a; else hi = a; }
  return Math.round((lo + hi) * 5) / 10;
}

const cache = new Map(), ready = new Set();      // ready: those with their ramp test done ahead
export function rigStats(rig, gearIds) {
  const key = keyOf(rig, gearIds); if (cache.has(key)) return cache.get(key);
  const gear = new Set(gearIds), v = new Vehicle(rig, gear, rampWorld), kit = v.kit, boost = v.power / (rig.kw * 1000 * 0.85);
  const lb = Math.round((v.mass - 80) / 0.4536 / 10) * 10, hp = Math.round(rig.hp * boost), tire = Math.round(v.r * 2 / 0.0254 * 10) / 10;
  const s = {
    pull: Math.round(v.tq * (kit.ranges.indexOf("4L") >= 0 ? v.low : 1) / v.r / v.mass / 9.81 * 100) / 100,      // with no low range, first gear in high is all there is
    hp, lbft: Math.round(v.eng && (v.eng.swap || v.eng.mod) ? v.eng.lbft * (hp / v.eng.hp) : rig.lbft * boost), lb, p2w: Math.round(hp / (lb / 2000)),
    gc: Math.round(v.clr / 0.0254 * 10) / 10,
    app: angle(rig.fo, v.hApp, v.r), brk: angle(rig.wb / 2, v.hBelly, v.r, true), dep: angle(rig.ro, v.hDep, v.r),
    tire: rig.tracks ? undefined : tire, travel: Math.round(v.travel * 39.37 * 10) / 10,
    float: rig.tracks ? 190 : Math.round(100 / (v.mass * 9.81 / 4 / (v.r * v.r) * (0.4445 * 0.4445 / 5980))),
    wb: Math.round(rig.wb * 39.37), axles: rig.ax, limit: rig.limit ? limiter(rig, v.power) : 0      // (m/s; 0: nothing holds it)
  };
  // the angles a maker publishes are the truth for a stock rig; the worked-out ones only add what the gear changes
  if (v.clr === rig.clr && v.r === rig.tire * 0.0127) { s.app = rig.app; s.brk = rig.brk; s.dep = rig.dep; s.gc = rig.gc; }
  else { const b = rigStats(rig, []), k = (x, st, pub) => Math.round((pub + x - st) * 10) / 10; s.app = k(s.app, b._app, rig.app); s.brk = k(s.brk, b._brk, rig.brk); s.dep = k(s.dep, b._dep, rig.dep); s.gc = Math.round((rig.gc + (v.clr - rig.clr) / 0.0254) * 10) / 10; }
  if (!gearIds.length) { s._app = angle(rig.fo, v.hApp, v.r); s._brk = angle(rig.wb / 2, v.hBelly, v.r, true); s._dep = angle(rig.ro, v.hDep, v.r); }
  // the ramp test is slow, so it waits until its number, or the score it is part of, is asked for (the racing and demolition menus never do)
  const late = (k, f) => Object.defineProperty(s, k, { enumerable: true, configurable: true, get() { const value = f(); Object.defineProperty(s, k, { value, enumerable: true }); return value; } });
  late("rti", () => rti(rig, gear, !kit.sway)); late("rtiOn", () => rti(rig, gear, true));      // a sway bar that cannot be freed stays connected for the ramp
  late("score", () => Math.max(0, crawlIndex(s, gear) - stockCost(kit)));
  cache.set(key, s); return s;
}

// The same numbers worked out ahead of being asked for, one lift of the ramp test at a time (a whole rig in one go stops the picture
// for a quarter of a second or more). breath: waits, then says whether to carry on.
export async function statsAhead(rig, gearIds, breath) {
  if (ready.has(keyOf(rig, gearIds))) return true;
  const gear = new Set(gearIds), v = new Vehicle(rig, gear, rampWorld);
  if (gearIds.length && !(v.clr === rig.clr && v.r === rig.tire * 0.0127) && !await statsAhead(rig, [], breath)) return false;      // (its angles are read off the bare rig's)
  if (!rig.tracks) for (const on of new Set([!v.kit.sway, true])) {
    const key = keyOf(rig, gear) + "|" + on, c = climb(rig, gear, on);
    while (!ramps.has(key)) { if (!await breath()) return false; const q = c.next(); if (q.done) ramps.set(key, q.value); }
  }
  rigStats(rig, gearIds).score; ready.add(keyOf(rig, gearIds)); return true;
}

// The rows of the garage readout: [key, label, low end of the bar, high end, unit, digits]. The same ranges weigh the score.
export const STAT_ROWS = [
  ["pull", "Pulling force", 0.5, 5.5, " g", 2, 0.13], ["hp", "Power", 40, 1100, " hp", 0, 0], ["lbft", "Torque", 80, 1300, " lb-ft", 0, 0],
  ["lb", "Weight", 2000, 9500, " lb", 0, 0], ["p2w", "Power to weight", 40, 260, " hp/ton", 0, 0.08],
  ["gc", "Clearance", 7, 25, " in", 1, 0.14], ["app", "Approach", 22, 75, "°", 1, 0.09], ["brk", "Breakover", 18, 62, "°", 1, 0.09], ["dep", "Departure", 18, 70, "°", 1, 0.06],
  ["tire", "Tires", 26, 41, " in", 1, 0.10], ["travel", "Wheel travel", 6, 17, " in", 1, 0.04], ["rti", "Articulation", 250, 900, " RTI", 0, 0.17], ["float", "Flotation", 50, 135, "", 0, 0.05]
];
// Gear whose help does not show in any number above still makes the build more capable.
const EXTRA = { "air-lockers": 12, "limited-slip-differential": 14, "mud-tires": 12, "studded-tires": 8, "tread-mt": 12, "tread-snow": 8, "tread-sand": 4, "tread-street": -8, "tread-perf": -14, "tread-slick": -20, "beadlock-wheels": 12, "skid-plates": 14, "roll-cage": 8, snorkel: 10, winch: 16, "traction-boards": 6, shovel: 4, "tow-strap": 4, coilovers: 6 };
// Stock capability: what a build gives up in the score for each control the real rig never had (the weights are a
// judgement, like EXTRA above: drive to the front axle and a rear locker count most).
function stockCost(k) {
  if (!k.stock) return 0;
  return (k.ranges.indexOf("4H") < 0 ? 60 : 0) + (k.rl ? 0 : k.tv ? 6 : 30) + (k.fl ? 0 : k.tv ? 4 : 20) + (k.crawl ? 0 : 6) + (k.turn ? 0 : 3) + (k.modes ? 0 : 5) + (k.tcs || k.lsd ? 0 : 15) - (k.lsd ? 8 : 0);
}
export function crawlIndex(s, gear) {
  let sum = 0, wsum = 0;
  for (const [k, , lo, hi, , , w] of STAT_ROWS) { if (!w || s[k] === undefined) continue; sum += w * Math.max(0, Math.min(1.15, (s[k] - lo) / (hi - lo))); wsum += w; }
  let extra = 0; for (const id of gear) extra += EXTRA[id] || 0;
  return Math.round(sum / wsum * 900 + extra);
}
export const AXLE_NAMES = { ss: "Solid axles front and rear", is: "Independent front, solid rear axle", ii: "Independent suspension all round" };
