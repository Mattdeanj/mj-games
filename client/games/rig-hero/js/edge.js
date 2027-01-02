// Where a city ends (owner, 2027-01-02: "I've ran to a barren desert on every heist map where the map ends. We need to make it so you can't leave
// the map"). The rules alone, so the menu, the tests and the city share them; what stands there is js/city-edge.js.
//
// A city is a square of tiles, or a few side by side (`shape`, js/heist-cities.js). RIM metres in from its edge runs the line nobody gets past:
// not on wheels, not in the air, not the police. It does not depend on anything that stands there, so no weapon can open it.
import { CITIES } from "./heist-cities.js";

export const RIM = 2.5;      // m from the edge of the tiles (the barriers of New York, Paris and London were baked on this line)
const AIR = 55, SOFT = 1.1;      // in the air the wind takes over so far from the line, m: no faster out than SOFT times what is left, each second
export const KEEP = 16;      // m from the edge: nothing of a job, and no street the police or the traffic use, is nearer than this

// The outline of the boxes together: [{ ax, az, bx, bz, nx, nz }], the normal pointing out of town
export function outline(boxes) {
  const out = [], inside = (x, z) => boxes.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
  for (const b of boxes) for (const [side, at, lo, hi, n] of [["x", b[0], b[1], b[3], -1], ["x", b[2], b[1], b[3], 1], ["z", b[1], b[0], b[2], -1], ["z", b[3], b[0], b[2], 1]]) {
    const k = side === "x" ? 1 : 0, cuts = [lo, hi]; for (const q of boxes) for (const v of [q[k], q[k + 2]]) if (v > lo && v < hi) cuts.push(v); cuts.sort((a, c) => a - c);
    let run = null; const end = () => { if (run) out.push(side === "x" ? { ax: at, az: run[0], bx: at, bz: run[1], nx: n, nz: 0 } : { ax: run[0], az: at, bx: run[1], bz: at, nx: 0, nz: n }); run = null; };
    for (let i = 0; i + 1 < cuts.length; i++) { if (cuts[i + 1] - cuts[i] < 1e-6) continue; const m = (cuts[i] + cuts[i + 1]) / 2, open = side === "x" ? !inside(at + n * 0.1, m) : !inside(m, at + n * 0.1); if (!open) end(); else if (run) run[1] = cuts[i + 1]; else run = [cuts[i], cuts[i + 1]]; } end();
  }
  return out;
}

export class Edge {
  constructor(data, id) { this.boxes = (CITIES[id] || {}).shape || [data.box]; this.lines = outline(this.boxes); this.o = { d: 0, nx: 0, nz: 0 }; }
  inside(x, z) { return this.boxes.some(b => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]); }
  // How far in from the edge a spot is, m (less than 0 outside), and the way out from there
  at(x, z, out = this.o) {
    let best = Infinity, qx = 0, qz = 0, L = null; for (const l of this.lines) { const dx = l.bx - l.ax, dz = l.bz - l.az, u = Math.max(0, Math.min(1, ((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz))), px = l.ax + dx * u, pz = l.az + dz * u, d = Math.hypot(x - px, z - pz); if (d < best) { best = d; qx = px; qz = pz; L = l; } }
    const s = this.inside(x, z) ? 1 : -1; out.d = best * s; if (best > 1e-3) { out.nx = (qx - x) / best * s; out.nz = (qz - z) / best * s; } else { out.nx = L.nx; out.nz = L.nz; } return out;
  }
  depth(x, z) { return this.at(x, z).d; }
  // Keep a rig in: its nose, middle and tail, R wide. A hard stop on the ground, the wind in the air. up: how high it is off the ground, m.
  // Returns how hard it ran into the line, m/s (0: it did not).
  hold(v, R, up, bounce, rub) {
    const o = this.o, x = v.p[0], z = v.p[2], reach = RIM + R + v.L / 2 + 0.3; if (this.at(x, z).d > reach + (up > 3 ? AIR : 0)) return 0; let hit = 0;
    if (up > 3) for (const l of this.lines) {      // (each side by itself, so that a corner does not come as a surprise)
      const dx = l.bx - l.ax, dz = l.bz - l.az, u = Math.max(0, Math.min(1, ((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz))), qx = l.ax + dx * u - x, qz = l.az + dz * u - z, d = Math.hypot(qx, qz); if (d > reach + AIR || d < 1e-3) continue;
      const s = this.inside(x, z) ? 1 / d : -1 / d, nx = qx * s, nz = qz * s, out = v.v[0] * nx + v.v[2] * nz, most = Math.max(0, d - reach) * SOFT; if (out > most) { v.v[0] -= nx * (out - most); v.v[2] -= nz * (out - most); } }
    for (let k = -0.5; k <= 0.5; k += 0.5) { const ox = v.m[6] * v.L * k, oz = v.m[8] * v.L * k; this.at(v.p[0] - ox, v.p[2] - oz); const pen = RIM + 0.3 + R - o.d; if (pen <= 0) continue; v.p[0] -= o.nx * pen; v.p[2] -= o.nz * pen; hit = Math.max(hit, v.bump(-ox * 0.6, -oz * 0.6, -o.nx, -o.nz, bounce, rub)); }
    return hit;
  }
  // Every street that runs out of town: where it meets the line, which way it goes on (out), how wide it is
  ways(streets) {
    const out = []; for (const s of streets) { if (s.x) continue; const p = s.p; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i] / 10, az = p[i + 1] / 10, bx = p[i + 2] / 10, bz = p[i + 3] / 10, a = this.depth(ax, az) - RIM, b = this.depth(bx, bz) - RIM; if (a > 0 === b > 0) continue;
      let lo = 0, hi = 1; for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (this.depth(ax + (bx - ax) * m, az + (bz - az) * m) - RIM > 0 === a > 0) lo = m; else hi = m; } const x = ax + (bx - ax) * lo, z = az + (bz - az) * lo, l = Math.hypot(bx - ax, bz - az), g = a > 0 ? 1 : -1; this.at(x, z); out.push({ x, z, tx: (bx - ax) / l * g, tz: (bz - az) / l * g, nx: this.o.nx, nz: this.o.nz, w: s.w, q: !!s.q }); } }
    return out.filter(w => w.tx * w.nx + w.tz * w.nz > 0.1);
  }
}
