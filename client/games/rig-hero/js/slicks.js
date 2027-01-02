// What the DB5 leaves behind it, as far as the rest of the world is concerned: oil on the ground (js/physics.js asks how slippery a
// tire is), smoke in the air (every computer driver asks what it can still see) and mines (what sets one off). Nothing is drawn
// here: js/qbranch.js does that. Owner, 2027-01-01: "the DB5's oil slick does not do much. It needs to make the environment much more
// slippery", mines "should probably be motion detecting", "I like the smoke screen to be effective", and the slashers "should do real
// damage. And pop tires." The figures are mine.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// ---------------------------------------------------------------- oil
// (the owner, 2027-01-02, once a tire on it had a tenth of its grip for a whole minute: it "should lose its slipperiness at some point, rigs shouldn't stay
// stuck there and they should still have some traction, just a lot less, so it takes some time to get outside ... or if they go into it with speed they
// might get out quickly but be sent sideways, following physics as best as possible")
// r: how far a patch spreads, m · gap: metres between two · spray: seconds a press lasts · life: seconds it stays · dry: the last of them, in which it soaks in
// and loses its slip · most: patches at once ·
// slow, fast: the share of its grip a tire has left on fresh oil. A tire that rolls slowly has time to press through the film to the ground; at speed, or
// spinning, it rides on it (`ride`: m/s for most of the way from one to the other) ·
// rub, pass: how much of a patch goes for each metre a tire spins on it, and each metre one rolls over it: a wheel that spins on the spot wipes its way down to the ground ·
// film: what a tire has left just after it, with the tread still oily · turn: the fastest it sets a rig turning when it is met at speed, rad/s
export const OIL = { r: 3.3, gap: 2.6, spray: 5, life: 40, dry: 25, most: 72, slow: 0.3, fast: 0.13, ride: 5, rub: 0.011, pass: 0.004, film: 0.5, turn: 1.5 };
// How slippery a patch still is: 1 fresh, 0 no longer. (t: seconds it has left, worn: what tires have taken off it.)
export const slickness = s => (s.t == null ? 1 : clamp(s.t / OIL.dry, 0, 1)) * (1 - (s.worn || 0));
const under = (s, x, y, z) => { const dx = x - s.x, dz = z - s.z; return dx * dx + dz * dz < s.r * s.r && (s.y == null || Math.abs(y - s.y) < 2.5); };
// How slippery the ground is at a spot, 0 to 1. wipe: what a tire there takes off every patch under it.
export function oiled(world, x, y, z, wipe = 0) {
  let k = 0; for (const S of [world.slicks, world.spill]) if (S) for (const s of S) if (under(s, x, y, z)) { k = Math.max(k, slickness(s)); if (wipe) s.worn = Math.min(1, (s.worn || 0) + wipe); }      // (spill: a heist's, js/heist-core.js)
  return k;
}
// The share of its grip a wheel has left, and the oil it carries on with: what a tread picked up wears off as it rolls and spins.
export function oilGrip(world, wh, h, roll) {
  const spin = Math.min(20, wh.spin), on = oiled(world, wh.px, wh.cy, wh.pz, h * (spin * OIL.rub + roll * OIL.pass)), was = wh.oil || 0;
  wh.oil = Math.max(on, was - h * (0.14 + roll * 0.02 + spin * 0.03)); if (!(wh.oil > 0)) return 1;
  const tread = 1 - (1 - OIL.film) * wh.oil; return on > 0 ? Math.min(tread, 1 - (1 - OIL.fast - (OIL.slow - OIL.fast) * Math.exp(-(roll + spin) / OIL.ride)) * on) : tread;
}

// ---------------------------------------------------------------- smoke
// r: how big a cloud grows, m · gap: metres between two · lay: seconds a press lasts · life: seconds it hangs · fade: the last of them, thinning ·
// blind: metres of it between a driver and what they look at before it is gone from sight
export const SMOKE = { r: 4.6, gap: 2.2, lay: 6, life: 16, fade: 5, most: 90, blind: 2.6 };
// How thick it is at a spot, 0 to 1. me: whose eyes: nobody is blinded by smoke of their own (they know what is in it).
export function smokeAt(world, x, y, z, me = null) {
  const S = world.smokes; if (!S || !S.length) return 0; let k = 0;
  for (const s of S) { if (s.by === me && me) continue; const d = Math.hypot(x - s.x, (y - s.y) * 0.8, z - s.z); if (d < s.r) k += s.k * Math.min(1, (1 - d / s.r) * 2); }
  return Math.min(1, k);
}
// Is b hidden from a by it? Along the ground: a cloud stands as high as anything that drives.
export function hidden(world, ax, az, bx, bz, me = null) {
  const S = world.smokes; if (!S || !S.length) return false; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 4) return false; let deep = 0;
  for (const s of S) {
    if (s.by === me && me) continue; const ex = s.x - ax, ez = s.z - az, t = (ex * dx + ez * dz) / L, off2 = ex * ex + ez * ez - t * t, q = s.r * s.r - off2; if (q <= 0) continue;
    const half = Math.sqrt(q), a = clamp(t - half, 0, L), b = clamp(t + half, 0, L); if ((deep += (b - a) * s.k) > SMOKE.blind) return true;
  }
  return false;
}

// ---------------------------------------------------------------- mines
// arm: seconds before it listens · near: how close to the side of a rig, m · moves: the slowest it notices, m/s · fuse: seconds from there to the bang ·
// life: seconds it waits (derby: in a demolition) · most: how many one rig may have lying
export const MINE = { arm: 1, near: 1.7, moves: 0.5, fuse: 0.1, life: 120, derby: 45, most: 3 };
// Does this rig set off a mine at (x, y, z)? It has to move, be close, and be down where the mine is.
export function trips(o, x, y, z) {
  if (!o || !o.p || !o.v || !o.m || o.p[1] < -900) return false; if (Math.hypot(o.v[0], o.v[2]) < MINE.moves) return false;
  const dx = x - o.p[0], dz = z - o.p[2], m = o.m, w = o.rig && o.rig.w ? o.rig.w / 2 : 0.95, l = (o.L || 4.4) / 2; if (dx * dx + dz * dz > (l + w + MINE.near) ** 2) return false; if (Math.abs(o.p[1] - (o.cgH || 0.6) - y) > 2) return false;
  const a = Math.max(0, Math.abs(dx * m[0] + dz * m[2]) - w), b = Math.max(0, Math.abs(dx * m[6] + dz * m[8]) - l); return Math.hypot(a, b) < MINE.near;
}

// ---------------------------------------------------------------- tire slashers
// every: seconds between two cuts · reach: how far out from a hub a cutter goes, m · gap: and how far past that the other rig may be · near: how far along
// it a cutter finds a wheel, m · pop: seconds beside a tire before it goes, where damage is not counted · flat: and for how long it then stays down
export const SLASH = { every: 0.1, reach: 0.35, gap: 0.6, near: 1.25, pop: 0.35, flat: 25 };
// Where the cutters on a rig's hubs meet another rig: [{ i: the wheel it is in, or -1, at: where, in the other rig's axes, s: the side it is on, x, y, z }]
export function cuts(by, veh, out = []) {
  out.length = 0; if (!veh.m || !veh.p || !by.wheels) return out; const m = by.m, n = veh.m, w = veh.rig && veh.rig.w ? veh.rig.w / 2 : 0.95, L = (veh.L || 4.4) / 2;
  if (Math.hypot(veh.p[0] - by.p[0], veh.p[2] - by.p[2]) > L + by.L / 2 + 1.5 || Math.abs(veh.p[1] - by.p[1]) > 2.5) return out;
  for (const h of by.wheels) {
    const s = Math.sign(h.lx), x = h.cx + m[0] * s * SLASH.reach, y = h.cy + m[1] * s * SLASH.reach, z = h.cz + m[2] * s * SLASH.reach, dx = x - veh.p[0], dy = y - veh.p[1], dz = z - veh.p[2];
    const X = n[0] * dx + n[1] * dy + n[2] * dz, Y = n[3] * dx + n[4] * dy + n[5] * dz, Z = n[6] * dx + n[7] * dy + n[8] * dz; if (Math.abs(X) > w + SLASH.gap || Math.abs(Z) > L + 0.2) continue;
    let i = -1, far = SLASH.near; if (veh.wheels && !veh.tracks) veh.wheels.forEach((q, k) => { const d = Math.abs(q.lz - Z); if (!q.gone && q.lx * X > 0 && d < far) { far = d; i = k; } });
    out.push({ i, at: i < 0 ? [clamp(X, -w, w), Y, Z] : [veh.wheels[i].lx, Y, veh.wheels[i].lz], s, x, y, z });
  }
  return out;
}
