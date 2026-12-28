// Shared kit for the detailed rig models this game builds itself (truck.mjs and the files under rigs/).
// Metres, Y up, front -Z, ground Y = 0. Everything is drawn into batches by material, then flushed into a named node.
// What it adds over bodykit.mjs and loft.mjs: rounded and bevelled solids, sheets with their own smooth normals,
// sculpted tyres and wheels with brakes, a cabin you can see into, light that is occluded in seams and under arches
// (baked into vertex colours, as hero.mjs does), and a compressed file.
import * as T from "three";
import { MeshBVH } from "three-mesh-bvh";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const { PI, sin, cos, min, max, abs, sqrt, hypot, ceil, floor, atan2, pow } = Math;
export { T, PI };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// A line through points: straight between them.
export const line = (pts) => (s) => {
  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const [s0, a] = pts[i],
    [s1, b] = pts[i + 1];
  return a + ((b - a) * clamp((s - s0) / (s1 - s0))) ;
};
// A smooth line through points (monotone between them, so it never overshoots a flat run).
export const curve = (pts) => (s) => {
  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const [s0, a] = pts[i],
    [s1, b] = pts[i + 1];
  const t = clamp((s - s0) / (s1 - s0));
  const slope = (k) => {
    if (k <= 0 || k >= pts.length - 1) return 0;
    const d0 = (pts[k][1] - pts[k - 1][1]) / (pts[k][0] - pts[k - 1][0]),
      d1 = (pts[k + 1][1] - pts[k][1]) / (pts[k + 1][0] - pts[k][0]);
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
  };
  const m0 = slope(i) * (s1 - s0),
    m1 = slope(i + 1) * (s1 - s0),
    t2 = t * t,
    t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b + (t3 - t2) * m1;
};
// Round the corners of an outline [[x, y, radius?], ...]. Closed unless `open`.
export function fillet(pts, rad = 0, n = 4, open = false) {
  const out = [],
    N = pts.length;
  for (let i = 0; i < N; i++) {
    const p = pts[i],
      rr = p[2] ?? rad;
    if (!rr || (open && (i === 0 || i === N - 1))) {
      out.push([p[0], p[1]]);
      continue;
    }
    const a = pts[(i + N - 1) % N],
      b = pts[(i + 1) % N];
    const ua = [a[0] - p[0], a[1] - p[1]],
      ub = [b[0] - p[0], b[1] - p[1]],
      la = hypot(...ua),
      lb = hypot(...ub);
    const d = min(rr, la * 0.48, lb * 0.48);
    const A = [p[0] + (ua[0] / la) * d, p[1] + (ua[1] / la) * d],
      B = [p[0] + (ub[0] / lb) * d, p[1] + (ub[1] / lb) * d];
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        u = 1 - t;
      out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]);
    }
  }
  return out;
}
export const rect = (x, y, w, h, rad = 0, n = 4) => fillet([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], rad, n);
export const circle = (x, y, rad, n = 24) => seq(n, (i) => [x + rad * cos((i * 2 * PI) / n), y + rad * sin((i * 2 * PI) / n)]);

// A moulded box: its top is smaller than its base.
function taperBox(w, h, d, taper = 0.75) {
  const g = new T.BoxGeometry(w, h, d),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * taper);
      p.setZ(i, p.getZ(i) * taper);
    }
  g.computeVertexNormals();
  return g;
}
// One tyre about the X axis, handed to `add` a geometry at a time: a carcass with a bulged, moulded sidewall (rim
// guard, ribs, a band of raised blocks where the lettering sits, buttresses under the shoulder) and a tread.
//   tread "at" all-terrain | "mt" mud | "bar" military | "monster" | "paddle" sand | "road" grooved | "slick"
export function drawTyre(add, { R, tw, rimR = 0.52, tread = "at", pitches = 0, wall = 1 }) {
  const h = tw / 2;
  const put = (m, g) => add(g);
  const M = { rubber: null };
  const block = taperBox;
  const outward = (g, pts) => {
    // LatheGeometry about Y, then laid along X: make it face away from the middle of its outline
    const cr = pts.reduce((t, q) => t + q[0], 0) / pts.length,
      ca = pts.reduce((t, q) => t + q[1], 0) / pts.length,
      p = g.attributes.position,
      nn = g.attributes.normal;
    let dot = 0;
    for (let i = 0; i < p.count; i++) {
      const rad = hypot(p.getX(i), p.getZ(i)) || 1e-9;
      dot += ((nn.getX(i) * p.getX(i) + nn.getZ(i) * p.getZ(i)) / rad) * (rad - cr) + nn.getY(i) * (p.getY(i) - ca);
    }
    if (dot < 0) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
    }
    return g.rotateZ(-PI / 2);
  };
  const lx = (m, pts) => {
    const q = pts.map(([a, b]) => [a * R, b * h]);
    add(outward(new T.LatheGeometry(q.map(([a, b]) => new T.Vector2(a, b)), 52), q));
  };
  const ring = (m, x, y, z, rad, t, { n = 44, k = 4 } = {}) => add(new T.TorusGeometry(rad, t, k, n).rotateY(PI / 2).translate(x, y, z));
  const N0 = pitches || (tread === "monster" ? 16 : tread === "paddle" ? 12 : tread === "mt" ? 24 : tread === "bar" ? 22 : 30);
  const deep = tread === "monster" ? 0.06 : tread === "paddle" ? 0.07 : tread === "mt" ? 0.045 : tread === "bar" ? 0.04 : tread === "at" ? 0.03 : 0.012;
  const base = 1 - deep;
    const sw = 1.03 + 0.04 * wall;
    // one half of the carcass, from the bead out to the tread: [radius, how far out from the middle]
    const half = [[rimR - 0.005, 0.8], [rimR + 0.02, 0.9], [rimR + 0.045, 0.97], [rimR + 0.075, 0.99], [rimR + 0.1, sw - 0.035], [mix(rimR, base, 0.42), sw - 0.008], [mix(rimR, base, 0.6), sw], [base - 0.13, sw - 0.012], [base - 0.075, 0.99], [base - 0.03, 0.91], [base - 0.006, 0.74], [base, 0.4], [base, 0]];
    lx(M.rubber, [...half, ...half.slice(0, -1).reverse().map(([a, b]) => [a, -b])]);
    const wallX = (rad) => {
      let i = 0;
      while (i < half.length - 2 && rad > half[i + 1][0]) i++;
      return h * mix(half[i][1], half[i + 1][1], clamp((rad - half[i][0]) / (half[i + 1][0] - half[i][0])));
    };
    // the sidewall's moulding: a rim guard, two fine ribs, a band of raised blocks where the lettering sits, and
    // buttresses running down from the shoulder
    const span = base - rimR;
    for (const sx of [-1, 1]) {
      for (const [f, t] of [[0.2, 0.006], [0.34, 0.0028], [0.72, 0.0028]]) ring(M.rubber, sx * (wallX(rimR + span * f) + 0.001), 0, 0, R * (rimR + span * f), t, { axis: "x", n: 44, k: 4 });
      const rm = rimR + span * 0.53,
        bh = R * span * 0.22;
      for (const arc of [0, PI]) {
        let a = arc - 0.62;
        for (const len of [0.07, 0.11, 0.05, 0.09, 0.12, 0.06, 0.1, 0.08, 0.11, 0.05, 0.09]) {
          put(M.rubber, new T.BoxGeometry(0.006, bh, R * rm * len * 0.78).translate(sx * (wallX(rm) + 0.0015), R * rm, 0).rotateX(a + len / 2));
          a += len + 0.012;
        }
      }
      const nb = tread === "road" || tread === "slick" ? 0 : N0;
      for (let i = 0; i < nb; i++) put(M.rubber, new T.BoxGeometry(0.007, R * span * 0.16, R * 0.022).translate(sx * (wallX(base - 0.11) + 0.001), R * (base - 0.11), 0).rotateX((i * 2 * PI) / nb));
    }
    const N = pitches || (tread === "monster" ? 16 : tread === "paddle" ? 12 : tread === "mt" ? 24 : tread === "bar" ? 22 : 30),
      da = (2 * PI) / N,
      top = R * (1 - deep / 2),
      pl = R * da; // pitch length at the tread
    const blk = (w, len, x, a, { skew = 0, hgt = deep * R + 0.002, tilt = 0, rad = top, taper = 0.82 } = {}) => {
      const g = block(w, hgt, len, taper);
      if (skew) g.rotateY(skew);
      if (tilt) g.rotateZ(tilt);
      g.translate(x, rad, 0).rotateX(a);
      put(M.rubber, g);
    };
    for (let i = 0; i < N; i++) {
      const a = i * da;
      if (tread === "at") {
        blk(h * 0.3, pl * 0.6, -h * 0.17, a, { skew: 0.42 });
        blk(h * 0.3, pl * 0.6, h * 0.17, a + da / 2, { skew: 0.42 });
        blk(h * 0.27, pl * 0.56, -h * 0.5, a + da / 2, { skew: -0.3 });
        blk(h * 0.27, pl * 0.56, h * 0.5, a, { skew: -0.3 });
        for (const sx of [-1, 1]) {
          const o = sx > 0 ? 0 : da / 2;
          blk(h * 0.3, pl * (i % 2 ? 0.58 : 0.7), sx * h * 0.83, a + o, { tilt: -sx * 0.16, rad: top - 0.004 });
          blk(h * 0.1, pl * 0.5, sx * h * 0.99, a + o, { tilt: -sx * 1.25, rad: R * (base - 0.05), hgt: 0.014 });
        }
      } else if (tread === "mt") {
        blk(h * 0.46, pl * 0.5, -h * 0.22, a, { skew: 0.5 });
        blk(h * 0.46, pl * 0.5, h * 0.22, a + da / 2, { skew: 0.5 });
        for (const sx of [-1, 1]) {
          const o = sx > 0 ? da * 0.25 : da * 0.75;
          blk(h * 0.42, pl * 0.56, sx * h * 0.78, a + o, { tilt: -sx * 0.2, skew: -sx * 0.25, rad: top - 0.005 });
          blk(h * 0.14, pl * (i % 2 ? 0.5 : 0.36), sx * h * 1.0, a + o, { tilt: -sx * 1.2, rad: R * (base - 0.07), hgt: 0.022 });
        }
      } else if (tread === "monster") {
        // a flotation tyre: deep bars in a V, a long one and a short one by turns, wrapping the shoulder
        for (const sx of [-1, 1]) {
          const o = sx > 0 ? 0 : da / 2;
          blk(h * 1.0, pl * 0.36, sx * h * 0.52, a + o, { skew: sx * 0.62, taper: 0.8 });
          blk(h * 0.5, pl * 0.3, sx * h * 0.7, a + o + da / 2, { skew: sx * 0.62, taper: 0.8 });
          blk(h * 0.16, pl * 0.34, sx * h * 0.99, a + o + sx * 0.05, { tilt: -sx * 1.15, rad: R * (base - 0.08), hgt: 0.05 });
        }
      } else if (tread === "paddle") {
        blk(h * 1.8, pl * 0.16, 0, a, { taper: 0.6, skew: 0 });
      } else if (tread === "bar") {
        // military bias-ply: chevron bars from the centre out over each shoulder
        for (const sx of [-1, 1]) {
          const o = sx > 0 ? 0 : da / 2;
          blk(h * 1.0, pl * 0.42, sx * h * 0.5, a + o, { skew: sx * 0.5, taper: 0.86 });
          blk(h * 0.12, pl * 0.4, sx * h * 0.99, a + o + sx * 0.02, { tilt: -sx * 1.2, rad: R * (base - 0.06), hgt: 0.02 });
        }
      }
    }
    if (tread === "road" || tread === "slick") {
      // a road tyre: ribs between grooves round the tyre, with cross sipes on the shoulders
      const ribs = tread === "slick" ? [[-0.86, 0.86]] : [[-0.9, -0.58], [-0.5, -0.1], [0.1, 0.5], [0.58, 0.9]];
      for (const [a, b] of ribs) lx(M.rubber, [[base - 0.002, a], [1, a + 0.03], [1, b - 0.03], [base - 0.002, b]]);
      if (tread === "road") for (let i = 0; i < 64; i++) for (const sx of [-1, 1]) put(M.rubber, new T.BoxGeometry(h * 0.16, 0.004, R * 0.03).rotateZ(-sx * 0.5).translate(sx * h * 0.93, R * (base - 0.012), 0).rotateX((i + (sx > 0 ? 0 : 0.5)) * ((2 * PI) / 64)));
    }
  return { h, base, deep };
}

// Short-range ambient occlusion for a whole model, written to vertex colours (multiplied into any already there).
// Each child of the root (the body, a wheel, a moving part) is shaded by itself, so a wheel does not shade its arch.
export function bakeTree(root, { reach = 0.16, strength = 0.75, rays = 28 } = {}) {
  root.updateMatrixWorld(true);
  const done = new WeakSet();
  const dome = seq(rays, (i) => {
    const z = (2 * (i + 0.5)) / rays - 1,
      t = i * 2.399963,
      q = sqrt(1 - z * z);
    return new T.Vector3(q * cos(t), z, q * sin(t));
  });
  const ray = new T.Ray(),
    p = new T.Vector3(),
    nv = new T.Vector3();
  for (const top of root.children) {
    const meshes = [];
    top.traverse((o) => o.isMesh && !o.material.transparent && o.geometry.attributes.normal && meshes.push(o));
    if (!meshes.length) continue;
    const inv = top.matrixWorld.clone().invert();
    const parts = meshes.map((o) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", o.geometry.attributes.position.clone());
      if (o.geometry.index) g.setIndex(o.geometry.index.clone());
      return (g.index ? g.toNonIndexed() : g).applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    });
    const tree = new MeshBVH(mergeGeometries(parts));
    for (const o of meshes) {
      const g = o.geometry,
        material = o.material;
      if (material.emissiveIntensity !== 1 || done.has(g)) continue;
      done.add(g);
      const rel = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld),
        nm = new T.Matrix3().getNormalMatrix(rel);
      const { position, normal, color } = g.attributes,
        colors = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(rel);
        nv.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
        ray.origin.copy(p).addScaledVector(nv, 0.002);
        let total = 0,
          occluded = 0;
        for (const dir of dome) {
          const wgt = dir.dot(nv);
          if (wgt <= 0) continue;
          total += wgt;
          ray.direction.copy(dir);
          const hit = tree.raycastFirst(ray, T.DoubleSide, 0.0004, reach);
          if (hit) occluded += wgt * (1 - hit.distance / reach);
        }
        const k = pow(1 - strength * (occluded / max(total, 0.01)), 1.2);
        for (let c = 0; c < 3; c++) colors[3 * i + c] = k * (color ? color.getComponent(i, c) : 1);
      }
      material.vertexColors = true;
      g.setAttribute("color", new T.BufferAttribute(colors, 3));
    }
  }
}
// Compress a GLB the way the detailed rigs are (meshopt, names and materials kept) and return the bytes.
export function pack(glb) {
  const tmp = fs.mkdtempSync(os.tmpdir() + "/rig-");
  try {
    fs.writeFileSync(tmp + "/source.glb", glb);
    const cli = fileURLToPath(new URL("./node_modules/gltfpack/cli.js", import.meta.url));
    execFileSync(process.execPath, [cli, "-i", tmp + "/source.glb", "-o", tmp + "/out.glb", "-cc", "-kn", "-km", "-vpf", "-vp", "16", "-vn", "12"]);
    return fs.readFileSync(tmp + "/out.glb");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export function studio(id, opts = {}) {
  const rig = RIGS.find((r) => r.id === id),
    v = new Vehicle({ ...rig, rearW: undefined }, []); // every body is drawn with the centre of gravity 49% back; js/rig-model.js (cgShift) moves it for a rig whose weight is elsewhere
  { const { hApp, hDep, hBelly } = new Vehicle(rig, []); Object.assign(v, { hApp, hDep, hBelly }); } // but its underside sits where the rig as it drives has it
  const F = v.noseZ,
    Z = v.tailZ,
    L = Z - F,
    A = -v.a,
    D = v.b,
    r = v.r;
  const mat = (name, color, metalness, roughness, extra = {}) => new T.MeshPhysicalMaterial({ name, color, metalness, roughness, ...extra });
  const led = (name, c, i, base = c) => mat(name, base, 0.2, 0.22, { emissive: c, emissiveIntensity: i });
  const M = {
    paint: mat("Paint", rig.color, 0.3, 0.26, { clearcoat: 1, clearcoatRoughness: 0.07 }),
    roof: mat("Roof", rig.top || rig.color, 0.1, 0.42, { clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    glass: mat("Glass", 0x16282e, 0.3, 0.05, { clearcoat: 0.6, clearcoatRoughness: 0.05, transparent: true, opacity: 0.5 }),
    privacy: mat("Privacy", 0x0d161b, 0.35, 0.07, { clearcoat: 0.8, clearcoatRoughness: 0.08, transparent: true, opacity: 0.82 }),
    trim: mat("Trim", 0x1c1d1f, 0.08, 0.6),
    black: mat("Shadow", 0x070808, 0.04, 0.8),
    chrome: mat("Chrome", 0xe2e4e6, 1, 0.09),
    steel: mat("Gunmetal", 0x4a4c50, 0.7, 0.36),
    alloy: mat("Alloy", 0xb4b7ba, 0.86, 0.24),
    rubber: mat("Rubber", 0x2f2f2e, 0, 0.8),
    rim: mat("Rim", 0x8d9094, 0.8, 0.3),
    disc: mat("Disc", 0x77797c, 0.85, 0.42),
    caliper: mat("Caliper", 0x2a2b2d, 0.5, 0.4),
    leather: mat("Leather", 0x2a2725, 0.03, 0.62),
    cabin: mat("Cabin", 0x151515, 0.02, 0.85),
    lens: mat("Lens", 0xdfe6ea, 0.5, 0.06, { clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.42 }),
    bowl: mat("Reflector", 0xc9ccd0, 1, 0.14),
    ruby: mat("Ruby", 0x7c0612, 0.25, 0.16, { clearcoat: 1 }),
    tail: led("Tail", 0xf40812, 0.62),
    day: led("Daylight", 0xe6f0ff, 2.2, 0xf4f6ff),
    amber: led("Amber", 0xff7a08, 1.1),
    ...(opts.mats ? opts.mats(mat, led) : {}),
  };

  // --- batches -------------------------------------------------------------------------------------------------
  const batch = new Map();
  function put(m, g, x = 0, y = 0, z = 0) {
    if (!m) throw new Error("no material");
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    g.clearGroups();
    if (x || y || z) g.translate(x, y, z);
    if (!batch.has(m)) batch.set(m, []);
    batch.get(m).push(g);
    return g;
  }
  // The same solid on the other side of the rig.
  function mirrored(g) {
    const c = g.clone();
    c.scale(-1, 1, 1);
    const p = c.attributes.position.array,
      n = c.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9)
      for (const a of [p, n])
        for (let k = 0; k < 3; k++) {
          const t = a[i + 3 + k];
          a[i + 3 + k] = a[i + 6 + k];
          a[i + 6 + k] = t;
        }
    return c;
  }
  // put() on both sides: the solid is drawn for the right side (+X).
  function both(m, g, x = 0, y = 0, z = 0) {
    const a = put(m, g, x, y, z);
    batch.get(m).push(mirrored(a));
  }
  function flush(target) {
    for (const [m, list] of batch) {
      if (!list.length) continue;
      const geo = mergeVertices(mergeGeometries(list), 1e-5);
      const ix = geo.index.array,
        ok = [];
      for (let k = 0; k < ix.length; k += 3) if (ix[k] !== ix[k + 1] && ix[k + 1] !== ix[k + 2] && ix[k] !== ix[k + 2]) ok.push(ix[k], ix[k + 1], ix[k + 2]);
      geo.setIndex(ok);
      target.add(Object.assign(new T.Mesh(geo, m), { name: target.name + "_" + m.name }));
    }
    batch.clear();
    return target;
  }
  const node = (name) => Object.assign(new T.Group(), { name });

  // --- solids --------------------------------------------------------------------------------------------------
  const P = (m, two) => (two ? both : put).bind(null, m);
  function box(m, x, y, z, w, h, d, { b = 0, rx = 0, ry = 0, rz = 0, two = false, seg = 2 } = {}) {
    const g = b ? new RoundedBoxGeometry(w, h, d, seg, min(b, w / 2.01, h / 2.01, d / 2.01)) : new T.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    P(m, two)(g, x, y, z);
  }
  // A box whose top is smaller than its base (a moulded block).
  function block(w, h, d, taper = 0.75) {
    const g = new T.BoxGeometry(w, h, d),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0) {
        p.setX(i, p.getX(i) * taper);
        p.setZ(i, p.getZ(i) * taper);
      }
    g.computeVertexNormals();
    return g;
  }
  function disc(m, x, y, z, rad, depth, { axis = "z", n = 28, two = false, r2 = rad } = {}) {
    const g = new T.CylinderGeometry(r2, rad, depth, n);
    if (axis === "z") g.rotateX(PI / 2);
    if (axis === "x") g.rotateZ(-PI / 2);
    P(m, two)(g, x, y, z);
  }
  function ring(m, x, y, z, rad, t, { axis = "z", n = 32, two = false, k = 8 } = {}) {
    const g = new T.TorusGeometry(rad, t, k, n);
    if (axis === "x") g.rotateY(PI / 2);
    if (axis === "y") g.rotateX(PI / 2);
    P(m, two)(g, x, y, z);
  }
  function ball(m, x, y, z, rad, { sx = 1, sy = 1, sz = 1, two = false, n = 16 } = {}) {
    P(m, two)(new T.SphereGeometry(rad, n, ceil(n * 0.7)).scale(sx, sy, sz), x, y, z);
  }
  // A round rod from a to b.
  function rod(m, a, b, rad, { n = 8, two = false, r2 = rad } = {}) {
    const Av = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(Av),
      g = new T.CylinderGeometry(r2, rad, d.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
    P(m, two)(g, ...Av.addScaledVector(d, 0.5).toArray());
  }
  // A rectangular bar from a to b: w across (kept as level as it can be), d the other way, with eased edges.
  function bar(m, a, b, w, d, { bev = 0.006, two = false, up = [1, 0, 0] } = {}) {
    const Av = new T.Vector3(...a),
      dir = new T.Vector3(...b).sub(Av),
      len = dir.length();
    dir.normalize();
    const X = new T.Vector3(...up).addScaledVector(dir, -dir.dot(new T.Vector3(...up))).normalize(),
      Zv = new T.Vector3().crossVectors(X, dir);
    const g = bev ? new RoundedBoxGeometry(w, len, d, 1, min(bev, w / 2.01, d / 2.01)) : new T.BoxGeometry(w, len, d);
    g.applyMatrix4(new T.Matrix4().makeBasis(X, dir, Zv));
    P(m, two)(g, ...Av.addScaledVector(dir, len / 2).toArray());
  }
  function tube(m, pts, rad, { n = 8, seg = 0, two = false, closed = false } = {}) {
    const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed, "centripetal");
    P(m, two)(new T.TubeGeometry(c, seg || max(8, pts.length * 6), rad, n, closed));
  }
  // A grid surface: rows[i][j] = [x, y, z]. It faces away from `from` (default: the middle of the rig) unless `inside`.
  function sheet(m, rows, { two = false, inside = false, from = [0, 0.9, (F + Z) / 2], flat = false } = {}) {
    const nr = rows.length,
      nc = rows[0].length,
      pos = [],
      idx = [];
    for (const row of rows) for (const p of row) pos.push(p[0], p[1], p[2]);
    for (let i = 0; i < nr - 1; i++)
      for (let j = 0; j < nc - 1; j++) {
        const a = i * nc + j,
          b = a + 1,
          c = a + nc,
          d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    let g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // which way does it face?
    const n = g.attributes.normal,
      p = g.attributes.position;
    let dot = 0;
    for (let i = 0; i < p.count; i++) dot += n.getX(i) * (p.getX(i) - from[0]) + n.getY(i) * (p.getY(i) - from[1]) + n.getZ(i) * (p.getZ(i) - from[2]);
    if (dot < 0 !== inside) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    if (flat) {
      g = g.toNonIndexed();
      g.computeVertexNormals();
    }
    P(m, two)(g);
  }
  // A flat outline pushed out into a solid. plane "xy": seen from the front, pushed along +z from `at`.
  // "zy": seen from the side, pushed along +x from `at`. "xz": seen from above, pushed up from `at`.
  function extrude(m, outline, depth, { plane = "xy", at = 0, bevel = 0, holes = [], two = false, bs = 2 } = {}) {
    const sh = new T.Shape(outline.map((p) => new T.Vector2(p[0], p[1])));
    for (const h of holes) sh.holes.push(new T.Path(h.map((p) => new T.Vector2(p[0], p[1]))));
    const bv = min(bevel, depth / 2.2);
    const g = new T.ExtrudeGeometry(sh, { depth: depth - 2 * bv, bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelSegments: bs, bevelOffset: -bv, curveSegments: 6 });
    g.translate(0, 0, bv);
    if (plane === "zy") {
      g.rotateY(-PI / 2);
      g.translate(at + depth, 0, 0);
    } else if (plane === "xz") {
      g.rotateX(PI / 2);
      g.translate(0, at + depth, 0);
    } else g.translate(0, 0, at);
    P(m, two)(g);
  }
  // A solid of revolution about the X axis (wheels) or another axis: pts are [radius, along].
  // The surface faces away from the middle of its own outline unless `flip` (the inside of a barrel).
  function lathe(m, pts, { n = 48, axis = "x", x = 0, y = 0, z = 0, two = false, flip = false, face = null } = {}) {
    const g = new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), n);
    const cr = pts.reduce((t, q) => t + q[0], 0) / pts.length,
      ca = pts.reduce((t, q) => t + q[1], 0) / pts.length,
      p = g.attributes.position,
      nn = g.attributes.normal;
    let dot = 0;
    for (let i = 0; i < p.count; i++) {
      const rad = hypot(p.getX(i), p.getZ(i)) || 1e-9;
      const nr = (nn.getX(i) * p.getX(i) + nn.getZ(i) * p.getZ(i)) / rad;
      dot += face ? (face === "out" ? nr : -nr) : nr * (rad - cr) + nn.getY(i) * (p.getY(i) - ca);
    }
    if (dot < 0 !== flip) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
    }
    if (axis === "x") g.rotateZ(-PI / 2);
    if (axis === "z") g.rotateX(PI / 2);
    P(m, two)(g, x, y, z);
  }

  // --- wheels --------------------------------------------------------------------------------------------------
  // One road wheel in its own space: axle along X, outboard face at +X, centred on the hub.
  //   tw tread width · rimR rim radius as a share of the tyre's · tread "at" | "mt" | "bar" | "road" | "slick"
  //   face a function that draws it, or "steel" | "spoke" | "split" | "mesh" | "disc" | "wagon" · n spokes or slots · dish how far the face sits in
  function wheel(spec = {}) {
    const { tw = 0.27, rimR = 0.52, tread = "at", face = "spoke", n = 6, dish = 0.35, rimMat = M.rim, faceMat = rimMat, cap = M.chrome, capR = 0.2, pitches = 0, beadlock = false, calMat = M.caliper, lugs = 5, lip = null, R = r, brake = true, wall = 1 } = spec;
    const h = tw / 2,
      rr = R * rimR;
    const lx = (m, pts, o = {}) => lathe(m, pts.map(([a, b]) => [a * R, b * h]), { n: 52, ...o });
    const { base } = drawTyre((g) => put(M.rubber, g), { R, tw, rimR, tread, pitches, wall });
    // rim: outer lip, bead seats and barrel (drawn inside and out)
    const hw = 0.8,
      lipR = lip ?? 0.035;
    const barrel = [[rimR + 0.012, hw + 0.03], [rimR + 0.014, hw], [rimR - 0.004, hw - 0.06], [rimR - lipR, hw - 0.1], [rimR - lipR - 0.03, hw - 0.3], [rimR - lipR - 0.04, 0], [rimR - lipR - 0.03, -hw + 0.25], [rimR - 0.004, -hw + 0.06], [rimR + 0.014, -hw]];
    lx(rimMat, barrel, { face: "in" });
    lx(M.black, barrel.map(([a, b]) => [a - 0.004, b]), { face: "out" });
    if (beadlock) {
      lx(beadlock === true ? rimMat : beadlock, [[rimR - 0.035, hw + 0.01], [rimR - 0.03, hw + 0.06], [rimR + 0.035, hw + 0.06], [rimR + 0.04, hw + 0.01]]);
      for (let i = 0; i < 24; i++) put(M.steel, new T.CylinderGeometry(0.0065, 0.0065, 0.012, 6).rotateZ(PI / 2).translate(h * (hw + 0.07), rr, 0).rotateX((i * PI) / 12));
    }
    const xf = h * (hw - dish * 1.1); // where the face sits
    const hubR = rr * (face === "steel" || face === "wagon" ? 0.36 : 0.3);
    const inR = rr - R * lipR - 0.004;
    if (typeof face === "function") face({ put, lathe, lx, xf, inR, hubR, rr, h, R, M, box, T }); // the rig file draws its own centre
    else if (face === "steel" || face === "wagon") {
      // a pressed steel centre: a dished disc with slots, a domed hub and a trim ring or cap
      const holes = [];
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) * ((2 * PI) / n),
          rc = inR * 0.76;
        const o = face === "wagon" ? rect(0, 0, inR * 0.3, inR * 0.16, inR * 0.07, 3) : circle(0, 0, inR * (n > 8 ? 0.085 : 0.11), 12);
        holes.push(o.map(([x, y]) => [rc * cos(a) + x * -sin(a) + y * cos(a), rc * sin(a) + x * cos(a) + y * sin(a)]));
      }
      const g = new T.ExtrudeGeometry(Object.assign(new T.Shape(circle(0, 0, inR, 48).map((p) => new T.Vector2(...p))), { holes: holes.map((hh) => new T.Path(hh.map((p) => new T.Vector2(...p)))) }), { depth: 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 });
      // dish it: the further in, the further out it stands
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const rad = hypot(p.getX(i), p.getY(i)) / inR;
        p.setZ(i, p.getZ(i) + h * 0.3 * dish * (1 - smooth(0.42, 0.95, rad)) + 0.012 * sin(PI * smooth(0.5, 1, rad)));
      }
      g.computeVertexNormals();
      put(faceMat, g.rotateY(PI / 2), xf, 0, 0);
      const xh = xf + h * 0.3 * dish;
      lathe(cap, [[0, xh + 0.05], [hubR * 0.5, xh + 0.045], [hubR * 0.86, xh + 0.03], [hubR, xh + 0.006]], { n: 32 });
      if (face === "wagon") lx(M.chrome, [[rimR - lipR + 0.002, hw - 0.1], [rimR - 0.006, hw - 0.04], [rimR + 0.012, hw + 0.02], [rimR + 0.016, hw + 0.035]]);
      for (let i = 0; i < lugs; i++) put(M.chrome, new T.CylinderGeometry(0.008, 0.011, 0.018, 6).rotateZ(-PI / 2).translate(xh + 0.012, hubR * 1.28, 0).rotateX((i * 2 * PI) / lugs));
    } else if (face === "disc") {
      // an aero cover: a nearly flat disc with shallow radial vanes
      lathe(faceMat, [[0, xf + 0.02], [inR * 0.3, xf + 0.018], [inR * 0.9, xf + 0.004], [inR, xf - 0.006]], { n: 48 });
      for (let i = 0; i < n; i++) put(M.black, new T.BoxGeometry(0.004, inR * 0.5, 0.02).translate(xf + 0.012, inR * 0.62, 0).rotateX((i * 2 * PI) / n));
      lathe(cap, [[0, xf + 0.03], [inR * 0.16, xf + 0.027], [inR * 0.2, xf + 0.015]], { n: 24 });
    } else {
      // cast spokes, tapered and curved back from the hub to the rim
      const spokeGeo = (wIn, wOut, off = 0) => {
        const sh = fillet([[-wIn / 2 + off, hubR * 0.7], [wIn / 2 + off, hubR * 0.7], [wOut / 2 + off * 2.2, inR + 0.004], [-wOut / 2 + off * 2.2, inR + 0.004]], 0.004, 2);
        const g = new T.ExtrudeGeometry(new T.Shape(sh.map((p) => new T.Vector2(...p))), { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2, steps: 6 });
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const t = clamp((p.getY(i) - hubR * 0.7) / (inR - hubR * 0.7));
          p.setZ(i, p.getZ(i) - 0.011 + h * dish * 0.5 * (1 - t * t) - 0.02 * t * t);
        }
        g.computeVertexNormals();
        return g.rotateY(PI / 2).rotateX(-PI / 2); // radial along +Z... then spun about X
      };
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n;
        if (face === "split") for (const o of [-1, 1]) put(faceMat, spokeGeo(rr * 0.11, rr * 0.09, o * rr * 0.075).rotateX(a), xf, 0, 0);
        else if (face === "mesh") for (const o of [-1, 1]) put(faceMat, spokeGeo(rr * 0.07, rr * 0.06, 0).rotateX(a + o * 0.1 + (o > 0 ? 0 : 0)).rotateX(0), xf, 0, 0);
        else put(faceMat, spokeGeo(rr * (n > 7 ? 0.17 : 0.26), rr * (n > 7 ? 0.11 : 0.17)).rotateX(a), xf, 0, 0);
      }
      const xh = xf + h * dish * 0.5;
      lathe(faceMat, [[0, xh + 0.012], [hubR * 0.8, xh + 0.012], [hubR, xh], [hubR * 1.04, xh - 0.03]], { n: 32 });
      lathe(cap, [[0, xh + 0.022], [hubR * capR * 2.2, xh + 0.02], [hubR * capR * 2.6, xh + 0.01]], { n: 20 });
      for (let i = 0; i < lugs; i++) put(M.steel, new T.CylinderGeometry(0.008, 0.01, 0.016, 6).rotateZ(-PI / 2).translate(xh + 0.014, hubR * 0.68, 0).rotateX(((i + 0.5) * 2 * PI) / lugs));
    }
    if (brake) {
      // ventilated disc and a caliper (the game holds parts named Caliper still while the wheel turns)
      const dr = min(inR * 0.88, rr * 0.82),
        xd = h * 0.05;
      lathe(M.disc, [[dr * 0.42, xd + 0.03], [dr * 0.5, xd + 0.014], [dr, xd + 0.014], [dr, xd - 0.014], [dr * 0.5, xd - 0.014]], { n: 40 });
      lathe(M.black, [[0, xd + 0.034], [dr * 0.42, xd + 0.034], [dr * 0.44, xd - 0.04], [0, xd - 0.04]], { n: 20 });
      put(calMat, new RoundedBoxGeometry(0.075, dr * 0.3, dr * 0.72, 2, 0.012).translate(xd + 0.004, dr * 0.84, 0).rotateX(-0.9));
    }
    return { h, rr, xf };
  }
  // Draw a wheel, flush it, and bring its tallest lug out to the tyre's radius exactly (the game and its test want that).
  function wheelNode(name, spec, R = r) {
    const g = node(name);
    wheel({ ...spec, R });
    flush(g);
    let top = 0;
    for (const m of g.children) {
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      top = max(top, bb.max.y, -bb.min.y, bb.max.z, -bb.min.z);
    }
    for (const m of g.children) m.geometry.scale(1, R / top, R / top);
    return g;
  }

  // A wheel drawn into the current node (a spare): its outboard face turned to `face` ("back", "up", "front", "right").
  function spare(spec, [x, y, z], { face = "back", R = r, tiltX = 0 } = {}) {
    const held = new Map(batch);
    batch.clear();
    wheel({ ...spec, R, brake: false });
    const mine = new Map(batch);
    batch.clear();
    for (const [m, l] of held) batch.set(m, l);
    for (const [m, list] of mine)
      for (const g of list) {
        if (face === "back") g.rotateY(-PI / 2);
        else if (face === "front") g.rotateY(PI / 2);
        else if (face === "up") g.rotateZ(PI / 2);
        if (tiltX) g.rotateX(tiltX);
        put(m, g, x, y, z);
      }
  }

  // --- small parts ---------------------------------------------------------------------------------------------
  // A round lamp facing along z (dir -1 = forward): bezel, bowl, bulb and lens.
  function lampRound(x, y, z, rad, { dir = -1, bezel = M.chrome, glow = M.day, two = true, depth = 0.05, bw = 0.014, lens = true } = {}) {
    const o = { axis: "z", two };
    ring(bezel, x, y, z + dir * 0.004, rad, bw, { ...o, n: 28, k: 6 });
    disc(M.bowl, x, y, z - dir * depth * 0.5, rad * 0.98, depth, { ...o, r2: rad * 0.98 });
    ball(glow, x, y, z - dir * 0.004, rad * 0.9, { sz: 0.22, two });
    if (lens) ball(M.lens, x, y, z + dir * 0.006, rad * 0.97, { sz: 0.16, two });
  }
  // A rectangular lamp facing along z: frame, glowing face and lens.
  function lampRect(x, y, z, w, h, { dir = -1, bezel = M.chrome, glow = M.day, two = true, rad = 0.012, bw = 0.012, ry = 0, depth = 0.03 } = {}) {
    const g = (m, ww, hh, d, zz) => {
      const e = new T.ExtrudeGeometry(new T.Shape(rect(0, 0, ww, hh, rad, 3).map((p) => new T.Vector2(...p))), { depth: d, bevelEnabled: false });
      e.translate(0, 0, -d / 2);
      if (ry) e.rotateY(ry);
      (two ? both : put)(m, e, x, y, z + zz);
    };
    if (bezel) g(bezel, w + 2 * bw, h + 2 * bw, depth, -dir * depth * 0.35);
    g(glow, w, h, depth, -dir * depth * 0.2);
    g(M.lens, w, h, 0.004, dir * (depth * 0.3 + 0.002));
  }
  // A door mirror on an arm: from the body at p, standing out along +x.
  function mirror(p, { w = 0.19, h = 0.14, arm = 0.1, m = M.trim, back = m, drop = 0, round = false, two = true } = {}) {
    const [x, y, z] = p;
    bar(m, [x - 0.02, y, z], [x + arm, y + drop, z - 0.02], 0.035, 0.03, { two });
    if (round) {
      disc(back, x + arm + w / 2, y + drop + 0.02, z - 0.03, w / 2, 0.03, { two, axis: "z" });
      disc(M.chrome, x + arm + w / 2, y + drop + 0.02, z - 0.014, w / 2 - 0.008, 0.004, { two, axis: "z" });
    } else {
      box(back, x + arm + w / 2, y + drop + 0.02, z - 0.04, w, h, 0.07, { b: 0.025, two, seg: 3 });
      box(M.chrome, x + arm + w / 2, y + drop + 0.02, z - 0.003, w - 0.025, h - 0.025, 0.004, { two });
    }
  }
  // A wiper: arm and blade lying on the screen between two points.
  function wiper(a, b, { two = false, m = M.black } = {}) {
    rod(m, a, b, 0.006, { two, n: 5 });
    const d = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize(),
      sdir = new T.Vector3(d.x * 0.3 + 0.95, d.y, d.z).normalize();
    const p = new T.Vector3(...b);
    bar(m, p.clone().addScaledVector(sdir, -0.22).toArray(), p.clone().addScaledVector(sdir, 0.18).toArray(), 0.012, 0.018, { two, bev: 0 });
  }
  // Horizontal slats in a frame, facing forward at z.
  function slats(m, x, y, z, w, h, n, { t = 0.012, d = 0.03, tilt = 0.5, two = false, back = M.black } = {}) {
    if (back) box(back, x, y, z + d, w, h, 0.01, { two });
    for (let i = 0; i < n; i++) box(m, x, y - h / 2 + ((i + 0.5) * h) / n, z + d / 2, w, t, d, { rx: tilt, two });
  }
  // A mesh grille: bars both ways.
  function mesh(m, x, y, z, w, h, nx, ny, { t = 0.008, d = 0.014, two = false, back = M.black } = {}) {
    if (back) box(back, x, y, z + d + 0.01, w, h, 0.01, { two });
    for (let i = 0; i < nx; i++) box(m, x - w / 2 + ((i + 0.5) * w) / nx, y, z + d / 2, t, h, d, { two });
    for (let i = 0; i < ny; i++) box(m, x, y - h / 2 + ((i + 0.5) * h) / ny, z + d / 2, w, t, d, { two });
  }
  // A seat: cushion, bolstered back and head restraint. It faces forward; (x, y, z) is the front of the cushion at floor level.
  function seat(x, y, z, { w = 0.5, m = M.leather, back = 0.62, rake = 0.22, bench = false, head = true } = {}) {
    box(m, x, y + 0.26, z + 0.25, w, 0.14, 0.5, { b: 0.05, seg: 3 });
    box(M.cabin, x, y + 0.12, z + 0.25, w * 0.86, 0.2, 0.42, {});
    box(m, x, y + 0.3 + back / 2, z + 0.5 + rake * back * 0.5, w, back, 0.13, { b: 0.05, rx: rake, seg: 3 });
    if (!bench) for (const sx of [-1, 1]) box(m, x + sx * (w / 2 - 0.04), y + 0.32 + back * 0.42, z + 0.46 + rake * back * 0.42, 0.08, back * 0.7, 0.16, { b: 0.035, rx: rake, seg: 2 });
    if (head)
      for (const hx of bench ? [-w * 0.28, w * 0.28] : [0]) {
        box(m, x + hx, y + 0.34 + back + 0.1, z + 0.52 + rake * (back + 0.1), min(0.26, w * 0.5), 0.17, 0.1, { b: 0.04, rx: rake, seg: 3 });
        for (const sx of [-1, 1]) rod(M.chrome, [x + hx + sx * 0.05, y + 0.3 + back, z + 0.5 + rake * back], [x + hx + sx * 0.05, y + 0.36 + back + 0.06, z + 0.52 + rake * (back + 0.08)], 0.005, { n: 5 });
      }
  }
  // A steering wheel on its column: centre c, facing back and up.
  function steering(c, { rad = 0.185, m = M.trim, spokes = 3, tilt = 0.42 } = {}) {
    const g = new T.TorusGeometry(rad, 0.016, 8, 28).rotateX(-tilt);
    put(m, g, ...c);
    for (let i = 0; i < spokes; i++) {
      const a = PI / 2 + (i - (spokes - 1) / 2) * (spokes === 2 ? PI : (2 * PI) / 3) + (spokes === 3 ? PI : 0);
      put(m, new T.BoxGeometry(rad, 0.014, 0.03).translate(rad / 2, 0, 0).rotateZ(a).rotateX(-tilt), ...c);
    }
    put(m, new T.CylinderGeometry(0.05, 0.055, 0.04, 14).rotateX(PI / 2 - tilt), ...c);
    rod(M.cabin, c, [c[0], c[1] - 0.28 * sin(tilt), c[2] - 0.28 * cos(tilt)], 0.028, { n: 8 });
  }

  // --- light baked into the seams ---------------------------------------------------------------------------------
  // Short-range ambient occlusion per vertex, written to vertex colours of every opaque, unlit material in the node.
  function bake(root, { reach = 0.16, strength = 0.75, rays = 28 } = {}) {
    const objects = root.children.filter((o) => o.isMesh && !o.material.transparent);
    if (!objects.length) return;
    const tree = new MeshBVH(mergeGeometries(objects.map((o) => o.geometry.clone())));
    const ray = new T.Ray(),
      p = new T.Vector3(),
      nv = new T.Vector3();
    const dome = seq(rays, (i) => {
      const z = (2 * (i + 0.5)) / rays - 1,
        t = i * 2.399963,
        q = sqrt(1 - z * z);
      return new T.Vector3(q * cos(t), z, q * sin(t));
    });
    for (const { material, geometry: g } of objects) {
      if (material.emissiveIntensity !== 1) continue;
      const { position, normal } = g.attributes,
        colors = new Uint8Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i);
        nv.fromBufferAttribute(normal, i);
        ray.origin.copy(p).addScaledVector(nv, 0.002);
        let total = 0,
          occluded = 0;
        for (const dir of dome) {
          const wgt = dir.dot(nv);
          if (wgt <= 0) continue;
          total += wgt;
          ray.direction.copy(dir);
          const hit = tree.raycastFirst(ray, T.DoubleSide, 0.0004, reach);
          if (hit) occluded += wgt * (1 - hit.distance / reach);
        }
        colors.fill(Math.round(255 * pow(1 - strength * (occluded / max(total, 0.01)), 1.2)), 3 * i, 3 * i + 3);
      }
      material.vertexColors = true;
      g.setAttribute("color", new T.BufferAttribute(colors, 3, true));
    }
  }

  // --- assemble and save -----------------------------------------------------------------------------------------
  // body: the Body node, already flushed. front, rear: wheel specs. extra: other nodes for the root.
  async function save(body, { front, rear = front, extra = [], bakeOpts = {}, after = null } = {}) {
    const root = node(rig.id);
    root.add(body);
    for (const e of extra) root.add(e);
    const scale = rig.wheelScale || [1, 1];
    const wf = wheelNode("W", front, r * scale[0]),
      wr = rear === front && scale[0] === scale[1] ? wf : wheelNode("W", rear, r * scale[1]);
    if (!process.env.DRAFT) {
      bake(body, bakeOpts);
      bake(wf, bakeOpts);
      if (wr !== wf) bake(wr, bakeOpts);
      for (const e of extra) bake(e, bakeOpts);
    }
    for (const [i, wh] of v.wheels.entries()) {
      const src = i < 2 ? wf : wr,
        n = node(["FL", "FR", "RL", "RR"][i]);
      // the game scales a drawn wheel by wheelScale: the file holds it at the driving model's radius
      for (const m of src.children) {
        const c = new T.Mesh(m.geometry, m.material);
        c.name = n.name + "_" + m.material.name;
        if (scale[i < 2 ? 0 : 1] !== 1) c.scale.setScalar(1 / scale[i < 2 ? 0 : 1]);
        n.add(c);
      }
      n.position.set(wh.lx, r, wh.lz);
      if (wh.left) n.rotation.y = PI;
      root.add(n);
    }
    if (after) after(root);
    const glb = Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }));
    const out = fileURLToPath(new URL("../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url));
    const tmp = fs.mkdtempSync(os.tmpdir() + "/rig-");
    try {
      fs.writeFileSync(tmp + "/source.glb", opts.prepareGLB ? opts.prepareGLB(glb) : glb);
      const pack = fileURLToPath(new URL("./node_modules/gltfpack/cli.js", import.meta.url));
      execFileSync(process.execPath, [pack, "-i", tmp + "/source.glb", "-o", out, "-cc", "-kn", "-km", "-vpf", "-vp", "16", "-vn", "12"]);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    let tris = 0;
    root.traverse((o) => o.isMesh && (tris += o.geometry.index.count / 3));
    if (process.env.COUNT) root.traverse((o) => o.isMesh && console.log("  ", o.name, o.geometry.index.count / 3));
    console.log(rig.id, fs.statSync(out).size + " bytes", Math.round(tris) + " triangles");
    return root;
  }
  return { rig, v, F, Z, L, A, D, r, M, mat, led, put, both, mirrored, flush, node, box, block, disc, ring, ball, rod, bar, tube, sheet, extrude, lathe, wheel, wheelNode, spare, lampRound, lampRect, mirror, wiper, slats, mesh, seat, steering, bake, save };
}
