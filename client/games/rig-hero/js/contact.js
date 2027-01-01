// Two rigs that touch: the convoy rig and yours, a friend's and yours, one you came to rescue, race rivals, a derby's wrecks, the
// cars in a city. Each is a box as long and as wide as its body really is (js/bodies.js), seen from above and turned with it.
// They stop each other where the bodies meet, share the speed by weight, a hit off the middle turns them, and the bodies rock on
// their springs. One that comes down on top of another lands on its roof or hood and slides off.
// (They have been circles as wide as the rigs are long, then boxes with round ends about the centre of mass: with those a corner
// or a spare wheel went 0.4 m into the other rig, and on a steep climb one went through the other.)
import { ROUND } from "./physics.js";
import { BODY } from "./bodies.js";

const BOUNCE = 0.08, RUB = 0.25, LEVER = 0.6, SIDE = 0.12;      // what comes back of a hit, how hard they scrape, how much of the lever turns a rig (bodies give), m of body outside the tyres
const DT = 1 / 60, SLOP = 0.01, EASE = 0.05;                    // m of overlap left alone; m a step two rigs found inside each other are moved apart, over what they closed in that step
const CORNER = 1, CUT = 1.6;                                  // a hit on less of the width than this (m) glances: how far its push leans outwards at the very corner
const LOW = 0.28, ROCK = 1.1;                                   // how far below the centre of mass a bumper hits, m; the most one hit rocks a body, rad/s
const ON = 0.65, SKID = 4, CREEP = 0.6, TIP = 0.06;                                   // how deep in a roof still counts as on it, m; how a rig slides off one: gathering speed, m/s2, and never slower than this, m/s; the most one step tips it, rad/s

// The body as a box on the map: middle, the way it points, half its length and half its width. On its side it is as wide as it is tall.
const A = {}, B = {}, POLY = [], CLIP = [];
export const bodyOf = v => (v.rig || {}).body || BODY[(v.rig || {}).id] || (v.noseZ != null ? [-v.noseZ, v.tailZ, v.rig.w / 2] : [v.L / 2, v.L / 2, v.halfTrack + SIDE]);
// (v.body: its own measure once an end of it has been beaten in, js/derby-core.js, so that crushed metal meets metal and not the air where it was)
function box(v, o) {
  const m = v.m, r = v.rig || {}, S = v.body || (v.body = bodyOf(v));
  let fx = -m[6], fz = -m[8]; const l = Math.hypot(fx, fz); if (l < 0.3) { fx = m[3]; fz = m[5]; } const k = Math.hypot(fx, fz) || 1; fx /= k; fz /= k;      // (standing on its nose: the way its roof looks)
  const half = Math.max(S[2], v.halfTrack + SIDE), tall = (r.roof || 1.6) / 2, uf = m[3] * fx + m[5] * fz, ur = m[5] * fx - m[3] * fz, mid = (S[0] - S[1]) / 2 * l;
  o.fx = fx; o.fz = fz; o.x = v.p[0] + fx * mid; o.z = v.p[2] + fz * mid; o.l = (S[0] + S[1]) / 2 * l + tall * uf * uf; o.w = half * Math.sqrt(Math.max(0, 1 - ur * ur)) + tall * ur * ur; return o;
}
const reach = (o, x, z) => o.l * Math.abs(o.fx * x + o.fz * z) + o.w * Math.abs(o.fx * z - o.fz * x);      // half of a box, along (x, z)
// Where the two boxes overlap, as a shape: a's four corners cut by b's four sides. Its middle is where they touch.
function common() {
  let P = POLY, Q = CLIP; P.length = 0; for (const [i, j] of FOUR) P.push(A.x + A.fx * A.l * i - A.fz * A.w * j, A.z + A.fz * A.l * i + A.fx * A.w * j);
  for (const [nx, nz, h] of [[B.fx, B.fz, B.l], [-B.fx, -B.fz, B.l], [-B.fz, B.fx, B.w], [B.fz, -B.fx, B.w]]) {
    Q.length = 0; for (let i = 0, n = P.length; i < n; i += 2) {
      const x = P[i], z = P[i + 1], X = P[(i + 2) % n], Z = P[(i + 3) % n], d = (x - B.x) * nx + (z - B.z) * nz - h, e = (X - B.x) * nx + (Z - B.z) * nz - h;
      if (d <= 0) Q.push(x, z); if (d < 0 && e > 0 || d > 0 && e < 0) { const f = d / (d - e); Q.push(x + (X - x) * f, z + (Z - z) * f); }
    }
    [P, Q] = [Q, P]; if (!P.length) break;
  }
  return P;
}
const FOUR = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
// Heights over a point on the map, on the plane the rig stands on (two rigs nose to tail on a steep climb are metres apart in height,
// and still meet): the ground under its tyres, and the top of it there (the hood is lower than the roof).
function under(v, x, z) { const m = v.m, d = m[4] > 0.5 ? (m[3] * (x - v.p[0]) + m[5] * (z - v.p[2])) / m[4] : 0; return v.p[1] - v.cgH - d; }
function over(v, x, z) { const r = v.rig || {}, ahead = -(v.m[6] * (x - v.p[0]) + v.m[8] * (z - v.p[2])); return under(v, x, z) + (r.hood && ahead > v.a - r.ws ? r.hood : r.roof || 1.5); }
// What a push (x, z) at bumper height does to a body on its springs: it dips, or leans.
function rock(v, x, z) {
  if (!(v.Ix && v.Iz) || v.m[4] < 0.7) return; const tx = -LOW * z, tz = LOW * x, fx = -v.m[6], fz = -v.m[8], cap = q => Math.max(-ROCK, Math.min(ROCK, q)), roll = cap((tx * fx + tz * fz) / v.Iz), dip = cap((-tx * fz + tz * fx) / v.Ix);
  v.w[0] += fx * roll - fz * dip; v.w[2] += fz * roll + fx * dip;
}

// Where the last touch was, which way it pushed `a`, and over what width they met, m (js/derby-core.js reads it, straight after).
export const HIT = { px: 0, pz: 0, nx: 0, nz: 0, wide: 1 };
// Moves both; `mine`: b is driven by another game, which works out what the hit does to it (the derby online), so only a is moved.
// Returns how hard they met, m/s, 0 when they do not touch.
// Only the car being boarded is a platform. All other bumpers remain live.
function boarding(hero,car){
  const s=hero.tracks;
  return s && (s.ride===car || s.vault===car || s.haul===car || s.loose===car ||
    car.traffic && (s.ride?.traffic===car.traffic || s.vault?.traffic===car.traffic));
}
export function touch(a, b, mine = false) {
  if (a.rig?.slinger && boarding(a,b) || b.rig?.slinger && boarding(b,a)) return 0;
  const cx = a.p[0] - b.p[0], cz = a.p[2] - b.p[2], far = (a.L + b.L) / 2 + 2; if (Math.abs(cx) > far || Math.abs(cz) > far || Math.abs(a.p[1] - b.p[1]) > 7) return 0;
  box(a, A); box(b, B); const dx = A.x - B.x, dz = A.z - B.z, vx = a.v[0] - b.v[0], vz = a.v[2] - b.v[2];
  // The four ways out, along either box or across it. The one they came in by: least overlap, not counting what they closed in this step.
  let pen = 0, nx = 0, nz = 0, best = Infinity;
  for (let k = 0; k < 4; k++) {
    const o = k < 2 ? A : B; let x = k & 1 ? -o.fz : o.fx, z = k & 1 ? o.fx : o.fz; const d = dx * x + dz * z; if (d < 0) { x = -x; z = -z; }
    const q = reach(A, x, z) + reach(B, x, z) - Math.abs(d); if (q <= 0) return 0;
    const was = q - Math.max(0, -(vx * x + vz * z)) * DT; if (was < best - 1e-4) { best = was; pen = q; nx = x; nz = z; }
  }
  const P = common(); if (P.length < 4) return 0;
  let px = 0, pz = 0, lo = Infinity, hi = -Infinity; const tx = -nz, tz = nx, n = P.length / 2; for (let i = 0; i < P.length; i += 2) { px += P[i]; pz += P[i + 1]; const t = P[i] * tx + P[i + 1] * tz; lo = Math.min(lo, t); hi = Math.max(hi, t); } px /= n; pz /= n;
  const ia = a.inv, ib = b.inv, da = over(b, px, pz) - under(a, px, pz), db = over(a, px, pz) - under(b, px, pz); if (da <= 0 || db <= 0) return 0;      // one is clear over the other
  if (Math.min(da, db) < ON && pen > Math.min(da, db) * 0.7) return land(a, b, da < db ? 1 : -1, Math.min(da, db), px, pz, dx, dz, mine);
  // Corner on corner: it glances, the more the less of them meets.
  const wide = hi - lo, sa = (A.x - px) * tx + (A.z - pz) * tz, sb = (B.x - px) * tx + (B.z - pz) * tz;
  if (wide < CORNER && sa * sb < 0 && Math.abs(sa) > reach(A, tx, tz) - CORNER && Math.abs(sb) > reach(B, tx, tz) - CORNER) {
    const k = CUT * (1 - wide / CORNER) * Math.sign(sa), l = Math.hypot(1, k); nx = (nx + tx * k) / l; nz = (nz + tz * k) / l; pen = Math.min(pen * l, k ? wide * l / Math.abs(k) : Infinity);
  }
  const rax = (px - a.p[0]) * LEVER, raz = (pz - a.p[2]) * LEVER, rbx = (px - b.p[0]) * LEVER, rbz = (pz - b.p[2]) * LEVER, ka = raz * nx - rax * nz, kb = rbz * nx - rbx * nz;
  const rvx = vx + a.w[1] * raz - b.w[1] * rbz, rvz = vz - a.w[1] * rax + b.w[1] * rbx, vn = rvx * nx + rvz * nz;
  // apart: all of what they closed in this step at once; what was there before (one set down inside the other) a little a step
  const out = Math.min(Math.max(0, pen - SLOP), EASE + Math.max(0, -vn) * DT * 1.5), oa = mine ? out : out * ia / (ia + ib), ob = out - oa; a.p[0] += nx * oa; a.p[2] += nz * oa; b.p[0] -= nx * ob; b.p[2] -= nz * ob;
  if (vn >= 0) return 0;
  HIT.px = px; HIT.pz = pz; HIT.nx = nx; HIT.nz = nz; HIT.wide = wide;
  if (a.harm || b.harm) { const qa = Math.max(0, -(a.v[0] * nx + a.v[2] * nz)), qb = Math.max(0, b.v[0] * nx + b.v[2] * nz), q = qa + qb || 1; if (a.harm) a.harm.met(-vn, b, px, pz, nx, nz, qa / q); if (b.harm) b.harm.met(-vn, a, px, pz, -nx, -nz, qb / q); }      // (the Damage switch: js/harm.js)
  a.bumped = Math.max(a.bumped || 0, -vn); b.bumped = Math.max(b.bumped || 0, -vn);      // (for rub.js)
  const j = -(1 + BOUNCE) * vn / (ia + ib + ka * ka / a.Iy + kb * kb / b.Iy), ux = -nz, uz = nx, vt = rvx * ux + rvz * uz, f = -Math.sign(vt) * Math.min(RUB * j, Math.abs(vt) / (ia + ib));
  const ix = nx * j + ux * f, iz = nz * j + uz * f; a.v[0] += ix * ia; a.v[2] += iz * ia; a.w[1] += ka * j / a.Iy; rock(a, ix, iz);
  if (!mine) { b.v[0] -= ix * ib; b.v[2] -= iz * ib; b.w[1] -= kb * j / b.Iy; rock(b, -ix, -iz); }
  return -vn;
}
// One came down on the other (`up`: 1 when a is on top): it is held up there, tips towards the side it hangs over, and slides off.
function land(a, b, up, deep, px, pz, dx, dz, mine) {
  const t = up > 0 ? a : b, u = up > 0 ? b : a, it = t.inv, iu = u.inv, vn = t.v[1] - u.v[1], l = Math.hypot(dx, dz) || 1, x = dx / l, z = dz / l;
  const top = !(mine && up < 0), low = !(mine && up > 0); if (top) {      // (which of the two are ours to move)
    t.p[1] += Math.min(deep, EASE + Math.max(0, -vn) * DT * 1.5); t.p[0] += x * up * CREEP * DT; t.p[2] += z * up * CREEP * DT; t.v[0] += x * up * SKID * DT; t.v[2] += z * up * SKID * DT; }
  if (vn >= 0) return 0;
  const j = -vn / (it + iu); if (top) t.v[1] += j * it; if (low) u.v[1] -= j * iu;
  if (top && t.Ix) { const cap = q => Math.max(-TIP, Math.min(TIP, q)), I = (t.Ix + t.Iz) / 2; t.w[0] -= cap((pz - t.p[2]) * LEVER * j / I); t.w[2] += cap((px - t.p[0]) * LEVER * j / I); }
  if (t.harm) t.harm.under(-vn, "belly", 0, 0); if (u.harm) u.harm.fell(-vn, t, px, pz);
  HIT.px = px; HIT.pz = pz; HIT.nx = x; HIT.nz = z; HIT.wide = 1; a.bumped = Math.max(a.bumped || 0, -vn); b.bumped = Math.max(b.bumped || 0, -vn);
  return -vn;
}

// The trees round a rig: yours, a race rival's, the convoy rig's. A trunk stops whatever part of the rig meets it, up to the
// height of its top (a flight, a jump: over it). Trees are known where they are drawn, so a rig far from you, out of sight,
// meets none. Returns how hard it met the hardest, m/s.
const TREE_BOUNCE = 0.2, TREE_RUB = 0.3;
export function trunks(v, w) {
  if (!w.trees || v.rig.huge) return 0;      // (a giant walks through a wood as others through a field)
  const R = v.rig.w * 0.55, tx = Math.floor(v.p[0] / w.NS) + 32768, tz = Math.floor(v.p[2] / w.NS) + 32768, reach = v.L / 2 + R + 2; let most = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const t = w.near.get((tx + dx) * 65536 + tz + dz), a = t && w.trees.get(t); if (!a) continue;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - v.p[0]) > reach || Math.abs(a[i + 1] - v.p[2]) > reach || v.p[1] - 1.2 > a[i + 3]) continue;
      for (const k of [-0.5, 0, 0.5]) {      // the nose, the middle and the tail
        const ex = v.p[0] - v.m[6] * v.L * k - a[i], ez = v.p[2] - v.m[8] * v.L * k - a[i + 1], d = Math.hypot(ex, ez), min = R + a[i + 2];
        if (d >= min || d < 1e-3) continue;
        const nx = ex / d, nz = ez / d; v.p[0] += nx * (min - d) * 0.5; v.p[2] += nz * (min - d) * 0.5;
        most = Math.max(most, v.bump(-v.m[6] * v.L * k * ROUND, -v.m[8] * v.L * k * ROUND, nx, nz, TREE_BOUNCE, TREE_RUB));
      }
    }
  }
  return most;
}
