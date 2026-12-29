// Setting a rig down on the trail (Retry, Skip, Back to trail, catching up) so that it stays where it is put. The trail's
// line crosses ground a parked rig cannot stand on here and there: a sidehill it slides off, a slab that tips it over.
// So the spot is tried out first, brakes on, for as long as it takes to be sure; if the rig slides or leans too far, the next
// spot along is tried. Nearly every spot is good at the first try, and that costs what letting the springs settle always did.
const BRAKED = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const SETTLE = 90, WATCH = 150, SLID = 0.35, UP = 0.8;      // steps of 1/60 s; metres; the lean allowed (cosine: 37 degrees)
const NEAR = [0, 2, 4, 6, 9, 12, 16, 20];                   // how far along to look

const facing = (o, back) => Math.atan2(back ? -o.hx : o.hx, back ? o.hz : -o.hz);
function tryAt(world, veh, s, o, stalled, back) {
  veh.stalled = stalled;      // a pool tried and left does not drown the engine
  world.pathAt(s, o); veh.place(o.x, o.z, facing(o, back));
  let x = 0, z = 0;
  for (let i = 0; i < SETTLE + WATCH; i++) {
    veh.step(1 / 60, BRAKED);
    if (i === 20) { x = veh.p[0]; z = veh.p[2]; }
    if (i >= SETTLE && Math.hypot(veh.v[0], veh.v[1], veh.v[2]) < 0.02 && Math.hypot(veh.w[0], veh.w[1], veh.w[2]) < 0.02) return 0;      // standing still: no need to watch on
    if (veh.upY < UP || !isFinite(veh.p[1])) return 9;
    if (i > 20 && Math.hypot(veh.p[0] - x, veh.p[2] - z) > SLID) return 1 + Math.hypot(veh.v[0], veh.v[2]);
  }
  return 0;
}
// way: -1 only looks back down the trail (before an obstacle), 1 only ahead (past one), 0 back first and then ahead.
// back: facing down the trail, for a rig that is driving it the other way. Returns where the rig now stands, settled.
export function setDown(world, veh, s, way = 0, back = false) {
  const hurt = veh.harm; if (hurt) veh.harm = null;      // trying a spot out breaks nothing (js/harm.js)
  try { return look(world, veh, s, way, back); } finally { if (hurt) veh.harm = hurt; }
}
function look(world, veh, s, way, back) {
  const o = {}, top = world.length - 4, at = []; for (const d of NEAR) { if (way <= 0) at.push(s - d); if (way >= 0 && (d || way > 0)) at.push(s + d); }
  const stalled = veh.stalled; let best = s, least = Infinity;
  for (const a of at) { if (a < 0 || a > top) continue; const bad = tryAt(world, veh, a, o, stalled, back); if (!bad) return a; if (bad < least) { least = bad; best = a; } }
  world.pathAt(best, o); veh.place(o.x, o.z, facing(o, back)); for (let i = 0; i < SETTLE; i++) veh.step(1 / 60, BRAKED);      // nowhere is good: the least bad, as before
  return best;
}
