// Two rigs that touch: the convoy rig and yours, a friend's and yours, one you came to rescue. Each is a rounded box as long and as
// wide as the rig, seen from above. They stop each other where the bodies meet, share the speed by weight, and a hit off the middle
// turns them. (They used to push each other apart as circles as wide as the rigs are long.)
import { ROUND } from "./physics.js";

const BOUNCE = 0.08, RUB = 0.25, LEVER = 0.6, SIDE = 0.12, TALL = 2.5;      // what comes back of a hit, how hard they scrape, how much of the lever turns a rig (bodies give), m of body outside the tyres, m of height apart at which one is over the other
const A = [0, 0, 0, 0], B = [0, 0, 0, 0], one = x => x < 0 ? 0 : x > 1 ? 1 : x;
function spine(v, o) {      // the middle line of the rounded box: tail, nose
  const fx = -v.m[6], fz = -v.m[8], l = Math.hypot(fx, fz) || 1, h = Math.max(0, v.L / 2 - v.halfTrack - SIDE) / l;
  o[0] = v.p[0] - fx * h; o[1] = v.p[2] - fz * h; o[2] = v.p[0] + fx * h; o[3] = v.p[2] + fz * h; return o;
}
// Where the last touch was and which way it pushed `a` (js/derby-core.js reads it, straight after).
export const HIT = { px: 0, pz: 0, nx: 0, nz: 0 };
// `mine`: b is a friend's, whose own game works out what the hit does to it: here only a is moved. Returns how hard they met, m/s, 0 when they do not touch.
export function touch(a, b, mine = false) {
  const far = (a.L + b.L) / 2 + 0.5, cx = a.p[0] - b.p[0], cz = a.p[2] - b.p[2]; if (Math.abs(cx) > far || Math.abs(cz) > far || Math.abs(a.p[1] - b.p[1]) > TALL) return 0;
  // the nearest points of the two middle lines
  spine(a, A); spine(b, B); const ux = A[2] - A[0], uz = A[3] - A[1], vx = B[2] - B[0], vz = B[3] - B[1], wx = A[0] - B[0], wz = A[1] - B[1];
  const uu = ux * ux + uz * uz, uv = ux * vx + uz * vz, vv = vx * vx + vz * vz, uw = ux * wx + uz * wz, vw = vx * wx + vz * wz, den = uu * vv - uv * uv;
  let s, t, d = Infinity, nx = 0, nz = 0, px = 0, pz = 0;
  const look = (i, j) => { const ax = A[0] + ux * i, az = A[1] + uz * i, bx = B[0] + vx * j, bz = B[1] + vz * j, e = Math.hypot(ax - bx, az - bz); if (e < d - 1e-4) { d = e; s = i; t = j; nx = ax - bx; nz = az - bz; px = (ax + bx) / 2; pz = (az + bz) / 2; } };
  if (den > 1e-4 * uu * vv) { const i = (uv * vw - vv * uw) / den, j = (uu * vw - uv * uw) / den; if (i >= 0 && i <= 1 && j >= 0 && j <= 1) look(i, j); }
  // side by side the lines run level for a stretch: the middle of it, not one end, or two rigs that lean on each other would turn
  if (den < 0.02 * uu * vv) { const i0 = one(-uw / uu), i1 = one((uv - uw) / uu), m = (i0 + i1) / 2; look(m, one((vw + m * uv) / vv)); }
  look(0, one(vw / vv)); look(1, one((vw + uv) / vv)); look(one(-uw / uu), 0); look(one((uv - uw) / uu), 1);
  const pen = a.halfTrack + b.halfTrack + 2 * SIDE - d; if (pen <= 0) return 0;
  if (d < 0.25) { nx = cx; nz = cz; }      // one right through the other: out by the middles
  let l = Math.hypot(nx, nz); if (l < 1e-3) { nx = 1; nz = 0; l = 1; } nx /= l; nz /= l;
  const ia = a.inv, ib = b.inv, out = Math.min(pen, 0.5) * 0.4 / (ia + ib); a.p[0] += nx * out * ia; a.p[2] += nz * out * ia; if (!mine) { b.p[0] -= nx * out * ib; b.p[2] -= nz * out * ib; }
  const rax = (px - a.p[0]) * LEVER, raz = (pz - a.p[2]) * LEVER, rbx = (px - b.p[0]) * LEVER, rbz = (pz - b.p[2]) * LEVER, ka = raz * nx - rax * nz, kb = rbz * nx - rbx * nz;
  const rvx = a.v[0] + a.w[1] * raz - b.v[0] - b.w[1] * rbz, rvz = a.v[2] - a.w[1] * rax - b.v[2] + b.w[1] * rbx, vn = rvx * nx + rvz * nz; if (vn >= 0) return 0;
  HIT.px = px; HIT.pz = pz; HIT.nx = nx; HIT.nz = nz;
  a.bumped = Math.max(a.bumped || 0, -vn); b.bumped = Math.max(b.bumped || 0, -vn);      // (for rub.js)
  const j = -(1 + BOUNCE) * vn / (ia + ib + ka * ka / a.Iy + kb * kb / b.Iy), tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, f = -Math.sign(vt) * Math.min(RUB * j, Math.abs(vt) / (ia + ib));
  const ix = nx * j + tx * f, iz = nz * j + tz * f; a.v[0] += ix * ia; a.v[2] += iz * ia; a.w[1] += ka * j / a.Iy;
  if (!mine) { b.v[0] -= ix * ib; b.v[2] -= iz * ib; b.w[1] -= kb * j / b.Iy; }
  return -vn;
}

// The trees round a rig: yours, a race rival's, the convoy rig's. A trunk stops whatever part of the rig meets it, up to the
// height of its top (a flight, a jump: over it). Trees are known where they are drawn, so a rig far from you, out of sight,
// meets none. Returns how hard it met the hardest, m/s.
const TREE_BOUNCE = 0.2, TREE_RUB = 0.3;
export function trunks(v, w) {
  if (!w.trees) return 0;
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
