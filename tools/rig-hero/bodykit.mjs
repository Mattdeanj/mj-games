// Shared helpers for the rig models this game builds itself (tools/rig-hero/grenadier.mjs, tumbler.mjs).
// The same panel method as cybertruck.mjs: metres, Y up, front -Z, ground Y=0. A body side is described by four
// lines along the rig (s = metres back from the nose): the upper edge (bonnet side, screen pillar, roof edge) as a
// height yU and half width xU, and the shoulder crease as yC and xC. Side-view polygons are laid onto that surface.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import fs from "node:fs";
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const { PI, min, max, hypot } = Math;
export const mat = (name, color, metalness, roughness, extra = {}) => new T.MeshPhysicalMaterial({ name, color, metalness, roughness, ...extra });
export const line = (pts) => (s) => {
  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const [s0, a] = pts[i],
    [s1, b] = pts[i + 1];
  return a + ((b - a) * (s - s0)) / (s1 - s0);
};

// F: z of the nose. yU, xU, yC, xC: the body lines. KINKS: stations where a line bends. Y_LOW: bottom of the body
// side. IN_LOW: how far the side tucks in at its bottom. STRIP: how finely a panel is cut along the rig.
export function kit({ F, yU, xU, yC, xC, KINKS = [], Y_LOW = 0.5, IN_LOW = 0, STRIP = 0.05 }) {
function side(zone, s, y) {
  const yc = yC(s),
    xc = xC(s);
  if (zone === "u") {
    const t = (y - yc) / (yU(s) - yc);
    return [xc + (xU(s) - xc) * t, y, F + s];
  }
  return [xc - (IN_LOW * (yc - y)) / (yc - Y_LOW), y, F + s];
}
function sideNormal(zone, s, y) {
  const e = 1e-3,
    a = side(zone, s - e, y),
    b = side(zone, s + e, y),
    c = side(zone, s, y - e),
    d = side(zone, s, y + e);
  const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]));
  if (n.x < 0) n.negate();
  return n.normalize();
}
const batches = new Map(); // material -> { pos, nor, uv }
function bucket(m) {
  if (!batches.has(m)) batches.set(m, { pos: [], nor: [], uv: [] });
  return batches.get(m);
}
// One triangle with its own normals and brushed-grain coordinates.
function tri(m, p, n, uv) {
  const b = bucket(m);
  for (let i = 0; i < 3; i++) {
    b.pos.push(...p[i]);
    b.nor.push(...n[i]);
    b.uv.push(...uv[i]);
  }
}
// A flat polygon (corners in order, counter-clockwise seen from outside).
function flat(m, pts, grain = (p) => [p[2] / 0.6, p[1] / 0.3]) {
  const a = new T.Vector3(...pts[0]),
    n = new T.Vector3(...pts[1]).sub(a).cross(new T.Vector3(...pts[2]).sub(a)).normalize().toArray();
  for (let i = 1; i < pts.length - 1; i++) tri(m, [pts[0], pts[i], pts[i + 1]], [n, n, n], [grain(pts[0]), grain(pts[i]), grain(pts[i + 1])]);
}
// Any three.js geometry, placed.
function solid(m, geo, x = 0, y = 0, z = 0) {
  const g = (geo.index ? geo.toNonIndexed() : geo).translate(x, y, z),
    p = g.attributes.position.array,
    n = g.attributes.normal.array,
    b = bucket(m);
  for (let i = 0; i < p.length; i += 3) {
    b.pos.push(p[i], p[i + 1], p[i + 2]);
    b.nor.push(n[i], n[i + 1], n[i + 2]);
    b.uv.push(p[i + 2] / 0.6, p[i + 1] / 0.3);
  }
}
const box = (m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => solid(m, new T.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz), x, y, z);
function rod(m, a, b, rad, n = 8) {
  const A = new T.Vector3(...a),
    d = new T.Vector3(...b).sub(A),
    g = new T.CylinderGeometry(rad, rad, d.length(), n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
  solid(m, g, ...A.addScaledVector(d, 0.5).toArray());
}
// Cut a convex polygon in (s, y) to s0 <= s <= s1.
function clip(poly, s0, s1) {
  for (const [lim, keep] of [
    [s0, (p) => p[0] >= s0 - 1e-9],
    [s1, (p) => p[0] <= s1 + 1e-9],
  ]) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length],
        ka = keep(a),
        kb = keep(b);
      if (ka) out.push(a);
      if (ka !== kb) {
        const t = (lim - a[0]) / (b[0] - a[0]);
        out.push([lim, a[1] + (b[1] - a[1]) * t]);
      }
    }
    poly = out;
    if (poly.length < 3) return [];
  }
  return poly;
}
// Lay a convex side-view polygon onto both body sides. `off` lifts it off the
// surface (metres, outward); `thick` adds an edge wall back down to the surface;
// `inside` turns it to face the cabin.
function lay(m, zone, poly, { off = 0, thick = 0, inside = false } = {}) {
  const lo = min(...poly.map((p) => p[0])),
    hi = max(...poly.map((p) => p[0]));
  const cuts = new Set([lo, hi, ...KINKS.filter((k) => k > lo && k < hi)]);
  for (let s = Math.ceil(lo / STRIP) * STRIP; s < hi; s += STRIP) cuts.add(+s.toFixed(4));
  const edges = [...cuts].sort((a, b) => a - b);
  const at = (p, mirror, lift = off) => {
    const q = side(zone, p[0], p[1]),
      n = sideNormal(zone, p[0], p[1]);
    const pos = [q[0] + n.x * lift, q[1] + n.y * lift, q[2] + n.z * lift],
      nor = inside ? [-n.x, -n.y, -n.z] : [n.x, n.y, n.z];
    if (mirror) (pos[0] = -pos[0]), (nor[0] = -nor[0]);
    return { pos, nor, uv: [p[0] / 0.6, p[1] / 0.2] };
  };
  for (const mirror of [false, true]) {
    for (let k = 0; k < edges.length - 1; k++) {
      if (edges[k + 1] - edges[k] < 1e-6) continue;
      const piece = clip(poly, edges[k], edges[k + 1]);
      if (piece.length < 3) continue;
      const pts = piece.map((p) => at(p, mirror));
      // Side view runs s to the right and y up: seen from the right of the truck that is
      // nose to the left, so a counter-clockwise polygon here faces outward on the right.
      for (let i = 1; i < pts.length - 1; i++) {
        const order = mirror !== inside ? [0, i + 1, i] : [0, i, i + 1];
        const t = order.map((j) => pts[j]);
        tri(m, t.map((q) => q.pos), t.map((q) => q.nor), t.map((q) => q.uv));
      }
    }
    if (thick) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length],
          n = Math.max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
        for (let j = 0; j < n; j++) {
          const p = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n],
            q = [a[0] + ((b[0] - a[0]) * (j + 1)) / n, a[1] + ((b[1] - a[1]) * (j + 1)) / n];
          const quad = [at(p, mirror).pos, at(q, mirror).pos, at(q, mirror, off - thick).pos, at(p, mirror, off - thick).pos];
          flat(m, mirror ? quad : quad.reverse());
        }
      }
    }
  }
}
// Polygons are written nose-left: put them counter-clockwise for lay().
const ccw = (poly) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a < 0 ? poly : poly.slice().reverse(); // s grows toward +z: clockwise in (s, y) is outward on the right side
};
const panel = (m, zone, poly, opt) => lay(m, zone, ccw(poly), opt);
// A strip of the flat top between two stations. x0 and x1 are insets from the upper edge
// (a number) or a fixed half width (a function of s). Both sides unless `across`.
function topStrip(m, s0, s1, { inset = 0, to = null, across = false, lift = 0 } = {}) {
  const stations = [s0, ...KINKS.filter((k) => k > s0 + 1e-6 && k < s1 - 1e-6), s1];
  for (let k = 0; k < stations.length - 1; k++) {
    const a = stations[k],
      b = stations[k + 1];
    const up = new T.Vector3(0, b - a, -(yU(b) - yU(a))).normalize(); // normal of the sloping top
    const P = (s, x) => [x, yU(s) + up.y * lift, F + s + up.z * lift];
    const outer = (s) => xU(s) - inset,
      inner = (s) => (to === null ? 0 : xU(s) - to);
    const grain = (p) => [p[2] / 0.6, p[0] / 0.3];
    if (across) flat(m, [P(a, -outer(a)), P(b, -outer(b)), P(b, outer(b)), P(a, outer(a))], grain);
    else
      for (const sx of [-1, 1]) {
        const q = [P(a, sx * inner(a)), P(b, sx * inner(b)), P(b, sx * outer(b)), P(a, sx * outer(a))];
        flat(m, sx > 0 ? q : q.reverse(), grain);
      }
  }
}
// Mirror a list of flat polygons (right-hand side, counter-clockwise from outside) to both sides.
function both(m, pts) {
  flat(m, pts);
  flat(m, pts.map((p) => [-p[0], p[1], p[2]]).reverse());
}
function meshes(prefix) {
  const out = [];
  for (const [m, b] of batches) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(b.nor, 3));
    out.push(Object.assign(new T.Mesh(mergeVertices(g, 1e-5), m), { name: prefix + "_" + m.name }));
  }
  batches.clear();
  return out;
}
  return { side, sideNormal, tri, flat, both, solid, box, rod, lay, panel, topStrip, meshes, batches };
}

// One road wheel: axle along X, outer face at +X, centred on the hub. r tyre radius, tw tread width.
// `face(solid, lathe, h)` draws the wheel centre; the tyre is an all-terrain or (lug > 1) a bias-ply mud tyre.
export function tyre(K, M, r, tw, { blocks = 30, lug = 1, rimR = 0.56 } = {}) {
  const h = tw / 2,
    { solid } = K;
  const lathe = (m, pts, n = 72) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  lathe(M.rubber, [[rimR, 1], [rimR + 0.1, 1.03], [0.82, 1.0], [0.925, 0.9], [0.958, 0.7], [0.965, 0], [0.958, -0.7], [0.925, -0.9], [0.82, -1.0], [rimR + 0.1, -1.03], [rimR, -1], [rimR, 1]]);
  const N = blocks;
  for (let i = 0; i < N; i++) {
    const a = (i * 2 * PI) / N;
    if (lug === 0) {
      // A racing tyre: square shouldered, with only shallow cross grooves.
      solid(M.rubber, new T.BoxGeometry(h * 1.84, r * 0.008, r * 0.07).translate(0, r * 0.963, 0).rotateX(a));
      for (const sx of [-1, 1]) solid(M.rubber, new T.BoxGeometry(0.01, r * 0.06, r * 0.04).translate(sx * h * 0.985, r * 0.9, 0).rotateX(a + PI / N));
    } else if (lug > 1) {
      // Deep staggered paddles that wrap the shoulder, like a swamp tyre.
      for (const sx of [-1, 1]) {
        solid(M.rubber, new T.BoxGeometry(h * 1.05, r * 0.05, r * 0.11).rotateY(sx * 0.42).translate(sx * h * 0.46, r * 0.972, 0).rotateX(a + (sx > 0 ? 0 : PI / N)));
        solid(M.rubber, new T.BoxGeometry(0.03, r * 0.16, r * 0.1).translate(sx * h * 0.97, r * 0.86, 0).rotateX(a + (sx > 0 ? 0 : PI / N)));
      }
    } else {
      for (const [x, wd, len, skew, ph] of [[0, 0.3, 0.115, 0.5, 0], [0.42, 0.3, 0.12, -0.35, 0.5], [-0.42, 0.3, 0.12, 0.35, 0.5]])
        solid(M.rubber, new T.BoxGeometry(h * wd * 2 * 0.62, r * 0.05, r * len).rotateY(skew).translate(x * h, r * 0.972, 0).rotateX(a + (ph * 2 * PI) / N));
      for (const sx of [-1, 1]) {
        solid(M.rubber, new T.BoxGeometry(h * 0.36, r * 0.05, r * 0.105).rotateY(sx * 0.2).translate(sx * h * 0.83, r * 0.962, 0).rotateX(a + (sx > 0 ? 0 : PI / N)));
        solid(M.rubber, new T.BoxGeometry(0.012, r * 0.085, r * 0.07).translate(sx * h * 0.985, r * 0.885, 0).rotateX(a + (sx > 0 ? 0 : PI / N)));
      }
    }
  }
  for (const [rad, x] of [[0.8, 1.012], [rimR + 0.15, 1.03], [rimR + 0.04, 1.018]]) for (const sx of [-1, 1]) solid(M.rubber, new T.TorusGeometry(r * rad, 0.004, 5, 64).rotateY(PI / 2), sx * h * x, 0, 0);
  return { h, lathe };
}

export async function save(root, rig, edit) {
  let file = Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }));
  if (edit) file = edit(file);
  fs.writeFileSync(new URL("../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url), file);
  let tris = 0;
  root.traverse((o) => o.isMesh && (tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3));
  console.log(rig.id, file.length + " bytes", Math.round(tris) + " triangles");
}
export { T };
