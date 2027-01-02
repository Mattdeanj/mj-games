// Where a rig's bodywork is, so that gear can be bolted to it: js/gear-looks.js, -trail.js and -road.js ask here for every
// place they use. Three pictures of the model are taken, from above, from the front and from the side, each keeping the
// nearest and the farthest surface in every 2 cm square. A row of rays would find a surface only where each one lands; a
// picture can be asked what is in the way of a whole part, on a car of any shape.
// Body axes: x to the right, y up, the nose at -z. Each picture is taken the first time it is asked for.
import * as THREE from "../vendor/three.module.min.js";

const CELL = 0.02;

export function survey(shell, body) {
  const box = new THREE.Box3(), list = [];
  body.updateMatrixWorld(true); const home = body.matrixWorld.clone().invert(), p = new THREE.Vector3();
  const points = () => {
    if (list.length) return list;
    shell.traverse(o => {
      if (!o.isMesh || !o.visible) return; const a = o.geometry.attributes.position, m = new THREE.Matrix4().multiplyMatrices(home, o.matrixWorld), P = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m); P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; box.expandByPoint(p); }
      list.push({ P, ix: o.geometry.index ? o.geometry.index.array : null, n: o.geometry.index ? o.geometry.index.count : a.count });
    });
    return list;
  };
  // U and V are the axes across the picture, W the one into it (0 x, 1 y, 2 z)
  const picture = (U, V, W) => {
    const L = points(), lo = box.min.toArray(), hi = box.max.toArray(), u0 = lo[U], v0 = lo[V], nu = Math.ceil((hi[U] - u0) / CELL) + 1, nv = Math.ceil((hi[V] - v0) / CELL) + 1, near = new Float32Array(nu * nv).fill(Infinity), far = new Float32Array(nu * nv).fill(-Infinity);
    const put = (i, j, w) => { const k = j * nu + i; if (w < near[k]) near[k] = w; if (w > far[k]) far[k] = w; };
    for (const { P, ix, n } of L) for (let t = 0; t < n; t += 3) {
      const a = (ix ? ix[t] : t) * 3, b = (ix ? ix[t + 1] : t + 1) * 3, c = (ix ? ix[t + 2] : t + 2) * 3;
      const au = (P[a + U] - u0) / CELL, av = (P[a + V] - v0) / CELL, bu = (P[b + U] - u0) / CELL, bv = (P[b + V] - v0) / CELL, cu = (P[c + U] - u0) / CELL, cv = (P[c + V] - v0) / CELL;
      put(au | 0, av | 0, P[a + W]); put(bu | 0, bv | 0, P[b + W]); put(cu | 0, cv | 0, P[c + W]);
      const i0 = Math.ceil(Math.min(au, bu, cu) - 0.5), i1 = Math.floor(Math.max(au, bu, cu) - 0.5), j0 = Math.ceil(Math.min(av, bv, cv) - 0.5), j1 = Math.floor(Math.max(av, bv, cv) - 0.5); if (i1 < i0 || j1 < j0) continue;
      const d = (bu - au) * (cv - av) - (cu - au) * (bv - av); if (Math.abs(d) < 1e-9) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i + 0.5 - au, y = j + 0.5 - av, s = (x * (cv - av) - (cu - au) * y) / d, q = ((bu - au) * y - x * (bv - av)) / d; if (s < -1e-6 || q < -1e-6 || s + q > 1 + 1e-6) continue;
        put(i, j, P[a + W] + s * (P[b + W] - P[a + W]) + q * (P[c + W] - P[a + W]));
      }
    }
    // one square, or the nearest beside it that holds something
    const at = (m, u, v) => { const i = Math.floor((u - u0) / CELL), j = Math.floor((v - v0) / CELL); for (const [di, dj] of ROUND) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= nu || y >= nv) continue; const w = m[y * nu + x]; if (Number.isFinite(w)) return w; } return null; };
    // all of a patch: its lowest and highest surface with the odd stray left out, and how much of it holds anything
    const patch = (m, ua, ub, va, vb) => { const o = []; let all = 0; for (let j = Math.floor((va - v0) / CELL); j <= Math.floor((vb - v0) / CELL); j++) for (let i = Math.floor((ua - u0) / CELL); i <= Math.floor((ub - u0) / CELL); i++) { all++; if (i < 0 || j < 0 || i >= nu || j >= nv) continue; const w = m[j * nu + i]; if (Number.isFinite(w)) o.push(w); } o.sort((x, y) => x - y); const q = Math.floor(o.length * 0.015); return o.length ? { lo: o[q], hi: o[o.length - 1 - q], mid: o[o.length >> 1], share: o.length / all } : null; };
    return { near, far, at, patch };
  };
  let above, ahead, beside; const A = () => above ||= picture(0, 2, 1), F = () => ahead ||= picture(0, 1, 2), B = () => beside ||= picture(2, 1, 0), or = (x, y) => x === null ? y : x;
  const S = {
    top: (x, z, no = null) => or(A().at(A().far, x, z), no), under: (x, z, no = null) => or(A().at(A().near, x, z), no),
    topOf: (x0, x1, z0, z1) => A().patch(A().far, x0, x1, z0, z1),
    nose: (x, y, no = null) => or(F().at(F().near, x, y), no), tail: (x, y, no = null) => or(F().at(F().far, x, y), no),
    noseOf: (x0, x1, y0, y1) => F().patch(F().near, x0, x1, y0, y1), tailOf: (x0, x1, y0, y1) => F().patch(F().far, x0, x1, y0, y1),
    // how far out the body is at a height, on the right (s 1) or the left (-1). Nothing but the far side there counts as nothing.
    flank: (s, y, z, no = null) => { const x = B().at(s > 0 ? B().far : B().near, z, y); return x === null || x * s < 0.12 ? no : x * s; },
    flankOf: (s, y0, y1, z0, z1) => { const q = B().patch(s > 0 ? B().far : B().near, z0, z1, y0, y1); return !q ? null : s > 0 ? q : { lo: -q.hi, hi: -q.lo, mid: -q.mid, share: q.share }; },
    // The best place on the nose (end -1) or the tail (1) for a part so wide and so high (half sizes): of the spots offered, the one that
    // stands out, is flat and is all there, and the nearer the first spot the better. z: clear of everything under it. back: how deep it goes.
    perch(end, xs, ys, hw, hh) {
      let best = null; for (const x of xs) for (const y of ys) { const q = end < 0 ? S.noseOf(x - hw, x + hw, y - hh, y + hh) : S.tailOf(x - hw, x + hw, y - hh, y + hh); if (!q) continue;
        const z = end < 0 ? q.lo : q.hi, back = end < 0 ? q.hi : q.lo, cost = -z * end + Math.min(0.6, Math.abs(z - q.mid)) * 1.2 + (1 - q.share) * 0.5 + Math.abs(x - xs[0]) * 0.3 + Math.abs(y - ys[0]) * 0.3; if (!best || cost < best.cost) best = { x, y, z, back, mid: q.mid, share: q.share, cost }; }
      return best;
    }
  };
  return S;
}
const ROUND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
// From `from` to `to` in steps, the nearest to `first` first.
export const steps = (from, to, by, first = from) => { const o = []; for (let x = from; x <= to + 1e-6; x += by) o.push(x); return o.sort((a, b) => Math.abs(a - first) - Math.abs(b - first)); };
