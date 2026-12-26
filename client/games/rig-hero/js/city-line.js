// The line race rivals drive through a city. The tour's own line turns street corners in two or three metres, close by the wall on the
// inside, with half a street free on the other side. This one is the same route, metre for metre (its stations keep their distances), with each
// station moved across the street: clear of walls, posts and parked cars where there is width, and bending as little as that allows.
const CLEAR = 2.3, REACH = 3.5, STEP = 0.25, SQUEEZE = 0.9;      // m kept from anything solid where there is room; the furthest a station moves; the offsets tried; the tightest gap it will move through to get to a wider place
const ROUNDS = 300, HOME = 0.004;                      // passes of the smoothing; how hard the line is drawn back to the tour's
const M = Math.round(REACH / STEP), N = 2 * M + 1;

// The nearest solid thing to (x, z), in metres, out to CLEAR.
function gap(cells, x, z, y) {
  let b = CLEAR;
  for (const c of cells) {
    const sg = c.seg, D = c.dot;
    for (let i = 0; i < sg.length; i += 7) {
      if (sg[i + 6] < y + 0.3) continue;
      const ax = sg[i], az = sg[i + 1], dx = sg[i + 2] - ax, dz = sg[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < b) b = d;
    }
    for (let i = 0; i < D.length; i += 4) { if (D[i + 3] < y + 0.3) continue; const d = Math.hypot(x - D[i], z - D[i + 1]) - D[i + 2]; if (d < b) b = d; }
  }
  return b;
}

// cellsAt(x, z): the parts of the city's grid of solid things round a place. Returns the world with its route on the new line.
export function cityLine(world, cellsAt) {
  const { px, pz } = world, n = px.length, nx = new Float64Array(n), nz = new Float64Array(n), lo = new Float64Array(n), hi = new Float64Array(n), d = new Float64Array(n), g = new Float64Array(N);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), hx = px[b] - px[a], hz = pz[b] - pz[a], l = Math.hypot(hx, hz) || 1; nx[i] = -hz / l; nz[i] = hx / l;
    const cells = cellsAt(px[i], pz[i]), y = world.height(px[i], pz[i]); if (!cells.length) { lo[i] = -REACH; hi[i] = REACH; continue; }
    for (let k = 0; k < N; k++) { const o = (k - M) * STEP; g[k] = gap(cells, px[i] + nx[i] * o, pz[i] + nz[i] * o, y); }
    // from the tour's line outwards both ways, as far as a rig fits: the roomiest place there, then all of the street round it that is as good
    let k0 = M, k1 = M; while (k0 > 0 && g[k0 - 1] > SQUEEZE) k0--; while (k1 < N - 1 && g[k1 + 1] > SQUEEZE) k1++;
    let at = M; for (let k = k0; k <= k1; k++) if (g[k] > g[at] + 1e-6 || g[k] > g[at] - 1e-6 && Math.abs(k - M) < Math.abs(at - M)) at = k;
    const ok = g[at] - 0.05; let p = at, q = at; while (p > k0 && g[p - 1] >= ok) p--; while (q < k1 && g[q + 1] >= ok) q++;
    lo[i] = (p - M) * STEP; hi[i] = (q - M) * STEP; d[i] = Math.max(lo[i], Math.min(hi[i], 0));
  }
  const X = Float64Array.from(px), Z = Float64Array.from(pz); for (let i = 0; i < n; i++) { X[i] += nx[i] * d[i]; Z[i] += nz[i] * d[i]; }
  for (let r = 0; r < ROUNDS; r++) for (let i = 2; i < n - 2; i++) {
    const ex = X[i - 2] - 4 * X[i - 1] + 6 * X[i] - 4 * X[i + 1] + X[i + 2], ez = Z[i - 2] - 4 * Z[i - 1] + 6 * Z[i] - 4 * Z[i + 1] + Z[i + 2];
    const to = Math.max(lo[i], Math.min(hi[i], d[i] - (ex * nx[i] + ez * nz[i]) / 5 - HOME * d[i])); if (to === d[i]) continue;
    d[i] = to; X[i] = px[i] + nx[i] * to; Z[i] = pz[i] + nz[i] * to;
  }
  const w = Object.create(world); w.px = X; w.pz = Z; return w;
}

// How a computer driver steers along that line: the curve to drive, 1/m, + to the right. `s`: how far along it the rig is, `lane`: metres to the
// right of it to drive, `ld`: how far ahead it looks, `sp`: its speed. Aiming at a point round a corner cuts the corner by a metre or two, which is
// where the wall is. So: the line's own curve just ahead, plus only what the aim says on top of what it would say to a rig that sat on the line.
const LEAD = 0.25, FIX = 3;      // s ahead that the wheel is turned for a bend: about what the steering and tyres take to answer; how much of a turn that is missing is asked for on top
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), A = {}, B = {};
export function lineBow(w, v, s, lane, ld, sp) {
  const at = (q, o) => { w.pathAt(q, o); o.x -= o.hz * lane; o.z += o.hx * lane; return o; }, way = o => Math.atan2(o.hx, -o.hz), to = (o, x, z) => Math.atan2(o.x - x, -(o.z - z));
  at(s - 1.5, A); at(s + 1.5, B); const h = Math.atan2(B.hx + A.hx, -(B.hz + A.hz)); at(s, A); at(s + ld, B);
  const own = Math.sin(wrap(to(B, A.x, A.z) - h)), aim = Math.sin(wrap(to(B, v.p[0], v.p[2]) - v.heading())), q = s + Math.abs(sp) * LEAD; w.pathAt(q - 2, A); w.pathAt(q + 2, B);
  let bow = 2 * (aim - own) / ld + wrap(way(B) - way(A)) / 4;
  if (sp > 6) bow += FIX * Math.max(-0.03, Math.min(0.03, bow + v.w[1] / sp));      // at speed a car turns less than its wheels point: more lock while it does
  return bow;
}
