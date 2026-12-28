// A front end drawn on one surface. In plan the nose is a squircle: square to the road on the centre line, tangent to
// the wing at the end of the turn. `wrap(u, y)` walks along it from the centre line (negative u is the other side), so
// lamps, grilles and badges drawn as outlines in (u, y) bend round into the wing with the bodywork (see panels.mjs).
//   width(y, z)  half width of the bodywork there, as if it ran straight on   start(y)  z of the face on the centre line
//   turn         how far back the corner runs                                 square    2 is round, higher is boxier
//   roll         [height(u), radius]: above that height the surface rolls back over the top, and u, y carry on over it
const { hypot, max, min, sqrt, sign, abs, sin, cos, PI } = Math;
export function cornerNose({ width, start, turn, square = 3, refWidth, roll = null }) {
  const N = 600,
    walk = [[0, 0]];
  for (let i = 1, x0 = 0, t0 = 0; i <= N; i++) {
    const x = i / N,
      t = 1 - sqrt(max(0, 1 - x ** square));
    walk.push([walk[i - 1][0] + hypot((x - x0) * refWidth, (t - t0) * turn), t]);
    (x0 = x), (t0 = t);
  }
  const round = walk[N][0];
  const look = (v, a, b) => {
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (walk[m][a] <= v) lo = m;
      else hi = m;
    }
    const d = walk[hi][a] - walk[lo][a];
    return walk[lo][b] + (walk[hi][b] - walk[lo][b]) * (d ? min(1, max(0, (v - walk[lo][a]) / d)) : 0);
  };
  const corner = (t) => (t >= 1 ? 1 : t <= 0 ? 0 : (1 - (1 - t) ** 2) ** (1 / square));
  const flat = (u, y) => {
    const a = abs(u),
      past = max(0, a - round),
      t = past ? 1 : look(a, 0, 1),
      z = start(y) + turn * t + past;
    return [(sign(u) || 0) * corner(t) * width(y, z), y, z];
  };
  // The way out of the surface at u, level with the ground.
  const out = (u, y) => {
    const a = flat(u - 1e-3, y),
      b = flat(u + 1e-3, y),
      l = hypot(b[0] - a[0], b[2] - a[2]);
    return [(b[2] - a[2]) / l, 0, -(b[0] - a[0]) / l];
  };
  const wrap = (u, v) => {
    const [h, r] = roll ? [roll[0](u), roll[1]] : [Infinity, 1];
    if (v <= h) return flat(u, v);
    const a = min(PI / 2, (v - h) / r),
      p = flat(u, h),
      n = out(u, h),
      d = r * (1 - cos(a)) + max(0, v - h - (r * PI) / 2);
    return [p[0] - n[0] * d, h + r * sin(a), p[2] - n[2] * d];
  };
  // A point standing `lift` proud of the surface.
  const at = (u, y, lift = 0) => {
    const p = wrap(u, y),
      n = out(u, y);
    return [p[0] + n[0] * lift, p[1], p[2] + n[2] * lift];
  };
  // How far along the surface the station z is.
  const along = (z, y) => {
    const t = (z - start(y)) / turn;
    return t >= 1 ? round + z - start(y) - turn : look(max(0, t), 1, 0);
  };
  return { corner, wrap, out, at, along, round };
}
