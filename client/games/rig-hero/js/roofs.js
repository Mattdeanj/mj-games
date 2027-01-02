// The shape of a building's roof, in one place: js/city.js draws it and js/sling-sites.js stands on it.
//   eave: where the walls end · top: the highest point · at(x, z): the height of the roof over that point
export const PARAPET = 0.8;      // m, how far the walls of a flat roof stand up round it
const POINTED = new Set(["pyramidal", "cone", "obelisk"]), ROUND = new Set(["dome", "onion"]);
// Shapes drawn as a ridge along the building. The maps name more kinds than there are ways to draw them.
const RIDGE = new Set(["gabled", "hipped", "gambrel", "saltbox", "round"]);
// b: a building of city.json · Y(x, z): the street level
// all: every building of the place. The maps draw a pitched roof as several parts that each slope one way; which way is not in
// the data, so a part is low at its longest outside wall and rises to where it meets the others.
export function roofOf(b, Y, all) {
  const n = b.p.length / 2, X = [], Z = []; let cx = 0, cz = 0, ground = -Infinity;
  for (let i = 0; i < n; i++) { X.push(b.p[i * 2] / 10); Z.push(b.p[i * 2 + 1] / 10); cx += X[i]; cz += Z[i]; ground = Math.max(ground, Y(X[i], Z[i])); }
  cx /= n; cz /= n;
  const rh = b.rh || 0, top = ground + b.h, R = { X, Z, cx, cz, top, rh, kind: "flat", eave: top };
  const named = POINTED.has(b.r) ? "point" : ROUND.has(b.r) ? "dome" : RIDGE.has(b.r) ? "ridge" : b.r === "skillion" ? "lean" : "";
  // a leaning storey of slate round a flat top (Paris): the walls end at its foot
  if (b.r === "mansard" && b.w && rh > 0) { R.kind = "mansard"; R.eave = top - rh; R.deck = top; R.at = () => top; return R; }
  // Drawn with a roof shape but no height for it, or none at all: flat.
  if (!named || !(rh > 0)) { const deck = b.h > 7 && b.s !== 4 ? top - PARAPET : top; R.deck = deck; R.at = () => deck; return R; }
  R.kind = named; R.eave = top - rh;
  if (named === "point" || named === "dome") {
    // 1 at the middle, 0 at the walls, along the line from the middle through the point
    const inward = (x, z) => { const dx = x - cx, dz = z - cz; let far = Infinity; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = X[j] - X[i], ez = Z[j] - Z[i], d = dx * ez - dz * ex; if (!d) continue; const ox = X[i] - cx, oz = Z[i] - cz, t = (ox * ez - oz * ex) / d, u = (ox * dz - oz * dx) / d; if (t > 0 && u >= 0 && u <= 1 && t < far) far = t; } return far === Infinity ? 1 : Math.max(0, 1 - 1 / far); };
    R.at = named === "point" ? (x, z) => R.eave + rh * inward(x, z) : (x, z) => { const k = 1 - inward(x, z); return R.eave + rh * Math.sqrt(Math.max(0, 1 - k * k)); };
    return R;
  }
  // along the longest wall, and how far the building reaches along and across it from its middle
  let ax = 1, az = 0, best = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = X[j] - X[i], dz = Z[j] - Z[i], l = Math.hypot(dx, dz); if (l > best) { best = l; ax = dx / l; az = dz / l; } }
  const along = R.along = (x, z) => (x - cx) * ax + (z - cz) * az, across = R.across = (x, z) => -(x - cx) * az + (z - cz) * ax; let lo = Infinity, hi = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (let i = 0; i < n; i++) { const a = along(X[i], Z[i]), c = across(X[i], Z[i]); lo = Math.min(lo, a); hi = Math.max(hi, a); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
  const wd = Math.max(-c0, c1, 0.01); Object.assign(R, { ax, az, lo, hi, wd });
  if (named === "lean") {
    const k = lowWall(b, X, Z, all), j = (k + 1) % n, l = Math.hypot(X[j] - X[k], Z[j] - Z[k]) || 1, nx = -(Z[j] - Z[k]) / l, nz = (X[j] - X[k]) / l; let d0 = 0, d1 = 0;
    for (let i = 0; i < n; i++) { const d = (X[i] - X[k]) * nx + (Z[i] - Z[k]) * nz; d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
    const s = d1 > -d0 ? 1 : -1, far = Math.max(d1, -d0, 0.01); R.at = (x, z) => R.eave + rh * Math.max(0, Math.min(1, ((x - X[k]) * nx + (z - Z[k]) * nz) * s / far)); return R;
  }
  const inset = R.inset = b.r === "hipped" ? Math.min(wd, (hi - lo) * 0.4) : 0;
  // Every wall's own piece of the roof, from its two corners to the ridge: as it is drawn, so an L-shaped house is right too.
  const up = R.ridge = i => { const q = Math.max(lo + inset, Math.min(hi - inset, along(X[i], Z[i]))); return [cx + ax * q, top, cz + az * q]; }, T = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = [X[i], R.eave, Z[i]], b = [X[j], R.eave, Z[j]], c = up(j), d = up(i); T.push([a, b, c], [a, c, d]); }
  R.at = (x, z) => {
    let y = R.eave;
    for (const [a, b, c] of T) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-6) continue; const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) y = Math.max(y, u * a[1] + v * b[1] + (1 - u - v) * c[1]); }
    return y;
  };
  return R;
}
const LEANS = new WeakMap();      // for each place, the corners of its one-way slopes, to the metre
function lowWall(b, X, Z, all) {
  const n = X.length, key = (x, z) => Math.round(x) + "," + Math.round(z); let M = all && LEANS.get(all);
  if (all && !M) { M = new Map(); for (const o of all) if (o.r === "skillion" && o.rh > 0) for (let i = 0; i < o.p.length; i += 2) { const k = key(o.p[i] / 10, o.p[i + 1] / 10); M.set(k, (M.get(k) || 0) + 1); } LEANS.set(all, M); }
  const met = i => M && (M.get(key(X[i], Z[i])) || 0) > 1; let best = 0, top = -1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(X[j] - X[i], Z[j] - Z[i]) * (met(i) && met(j) ? 0.4 : 1); if (l > top) { top = l; best = i; } }
  return best;
}
