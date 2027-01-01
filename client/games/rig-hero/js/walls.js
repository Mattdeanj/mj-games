// Barriers that stand wherever the real ones do (Laguna Seca), instead of a fixed way out from the road's edge: each is a
// line of points on the ground, and a rig that drives into one is held on the side it came from. No three.js in here.
// kinds: c concrete, t tyres (an outline), w the pit wall (an outline too), g a closed gate, f a chain-link fence, h a building or what stands under an aircraft (drawn elsewhere). TALL: how high each stands, m.
export const TALL = { c: 0.95, t: 1.0, w: 1.05, g: 1.1, f: 2.4, h: 3 };
const CELL = 12, SKIN = 0.14, KEY = (i, j) => i * 100003 + j;
export class Walls {
  constructor(world, list) {
    this.w = world; this.seg = []; this.grid = new Map(); this.was = null; this.n = 0;
    for (const q of list) for (let i = 0, p = q.p; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.02) continue;
      const s = { ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, top: TALL[q.k] + (q.f ? 2 : 0), seen: 0 }; this.seg.push(s);
      const put = new Set(); for (let d = 0; d <= l; d = d < l ? Math.min(l, d + CELL / 3) : l + 1) put.add(KEY(Math.floor((ax + s.dx * d) / CELL), Math.floor((az + s.dz * d) / CELL)));
      for (const k of put) { const c = this.grid.get(k); if (c) c.push(s); else this.grid.set(k, [s]); }
    }
  }
  // Does the way from (ax, az) to (bx, bz) cross a barrier a rig this high off the ground cannot clear? How far beyond it the end is, with the
  // barrier's normal on the near side in nx, nz; 0 if the way is clear.
  through(ax, az, bx, bz, foot = -1e9) {
    let best = 0; this.n++; const x0 = Math.floor(Math.min(ax, bx) / CELL), x1 = Math.floor(Math.max(ax, bx) / CELL), z0 = Math.floor(Math.min(az, bz) / CELL), z1 = Math.floor(Math.max(az, bz) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const s of this.grid.get(KEY(i, j)) || []) {
      if (s.seen === this.n) continue; s.seen = this.n;
      const a = (ax - s.ax) * -s.dz + (az - s.az) * s.dx, b = (bx - s.ax) * -s.dz + (bz - s.az) * s.dx, sg = a < 0 ? -1 : 1, in_ = SKIN - b * sg; if (in_ <= 0 || Math.abs(a) < 1e-9) continue;
      const f = a * sg <= SKIN ? 0 : Math.min(1, (a * sg - SKIN) / ((a - b) * sg)), u = (ax + (bx - ax) * f - s.ax) * s.dx + (az + (bz - az) * f - s.az) * s.dz; if (u < 0 || u > s.l) continue;
      if (in_ <= best) continue; if (foot > this.w.height(s.ax + s.dx * u, s.az + s.dz * u) + s.top - 0.15) continue;
      best = in_; this.nx = -s.dz * sg; this.nz = s.dx * sg;
    }
    return best;
  }
  // One step of a rig among them. bump(depth, rx, rz, nx, nz): push it back out (game.js _bump).
  hold(v, bump) {
    const x = v.p[0], z = v.p[2], o = this.was; if (!o || Math.hypot(x - o[0], z - o[1]) > 12) { this.was = [x, z]; return; }      // (just set down)
    let foot = Infinity; for (const wh of v.wheels) foot = Math.min(foot, wh.cy - v.r);
    const m = v.m, hl = v.L / 2, hw = v.halfTrack + 0.16;
    for (let pass = 0; pass < 2; pass++) {      // (twice, for a corner between two of them)
      let pen = 0, rx = 0, rz = 0, nx = 0, nz = 0;
      for (let k = 0; k < 5; k++) {
        const f = k === 4 ? 0 : k < 2 ? hl : -hl, r = k === 4 ? 0 : k % 2 ? hw : -hw, ox = -m[6] * f + m[0] * r, oz = -m[8] * f + m[2] * r, d = this.through(o[0], o[1], v.p[0] + ox, v.p[2] + oz, foot);
        if (d > pen) { pen = d; rx = ox; rz = oz; nx = this.nx; nz = this.nz; }
      }
      if (!pen) break; bump(pen, rx, rz, nx, nz);
    }
    o[0] = v.p[0]; o[1] = v.p[2];
  }
}
