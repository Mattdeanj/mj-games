// Shared racing wheel and metalwork for the Tumbler and the ejected bike.
// The right face is +X. The mesh is built in wheel space before any inboard offset.
import { T, mat } from "./bodykit.mjs";
const tau = 2 * Math.PI;
export function racingWheel(K, M, r, scale = 1) {
  const { solid, meshes } = K,
    h = 0.235 / scale;
  const lathe = (m, p, n = 72) =>
    solid(
      m,
      new T.LatheGeometry(
        p.map(([x, y]) => new T.Vector2(y * r, x * h)),
        n,
      ).rotateZ(-Math.PI / 2),
    );
  const shoulder = [
    [0, 0.987],
    [0.32, 0.984],
    [0.59, 0.972],
    [0.75, 0.951],
    [0.862, 0.912],
    [0.942, 0.856],
    [0.99, 0.78],
    [1, 0.691],
    [0.97, 0.58],
    [0.864, 0.49],
  ];
  lathe(M.rubber, [
    ...shoulder
      .slice(1)
      .reverse()
      .map(([x, y]) => [-x, y]),
    ...shoulder,
  ]);
  // The tread is a cylindrical grid. Wrap each shallow block over the shoulder instead
  // of laying a flat box across the tyre. Slightly stagger adjacent rows.
  const rows = [0, 0.18, 0.355, 0.523, 0.678, 0.805, 0.902];
  function tread(x) {
    let i = 1;
    while (shoulder[i][0] < x) i++;
    const [a, b] = shoulder[i - 1],
      [c, d] = shoulder[i];
    return b + ((d - b) * (x - a)) / (c - a);
  }
  for (const s of [-1, 1])
    for (let k = 0; k < rows.length - 1; k++)
      for (let j = 0; j < 68; j++) {
        const a = (tau * (j + 0.17 * (k % 2))) / 68;
        const corner = (x, angle, lift) => [
          x * h * s,
          (tread(x) + lift) * r * Math.cos(angle),
          (tread(x) + lift) * r * Math.sin(angle),
        ];
        const l = rows[k] + 0.009,
          u = rows[k + 1] - 0.009;
        const loop = (lift) => [
          corner(l, a - 0.041, lift),
          corner(u, a - 0.038, lift),
          corner(u, a + 0.041, lift),
          corner(l, a + 0.038, lift),
        ];
        let p = loop(0.013),
          b = loop(-0.007);
        if (s > 0) {
          p.reverse();
          b.reverse();
        }
        K.flat(M.rubber, p);
        for (let n = 0; n < 4; n++) {
          const m = (n + 1) % 4;
          K.flat(M.rubber, [p[n], b[n], b[m], p[m]]);
        }
      }
  for (const s of [-1, 1]) {
    for (const [x, y] of [
      [0.995, 0.724],
      [0.976, 0.611],
      [0.936, 0.556],
    ])
      solid(M.rubber, new T.TorusGeometry(y * r, 0.0026 / scale, 4, 52).rotateY(Math.PI / 2), x * h * s);
    const profile = [
      [0.05, 0.475],
      [0.803, 0.48],
      [0.886, 0.512],
      [0.909, 0.517],
      [0.93, 0.49],
      [0.833, 0.428],
      [0.55, 0.409],
      [0.32, 0.307],
      [0.28, 0.103],
      [0.31, 0],
    ];
    lathe(M.rim, s > 0 ? profile : profile.map(([x, y]) => [-x, y]).reverse(), 52);
    solid(M.steel, new T.TorusGeometry(0.47 * r, 0.005, 5, 48).rotateY(Math.PI / 2), s * h * 0.918);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      for (const [m, x, y, size, n] of [
        [M.trim, 0.363, 0.311, 0.057, 10],
        [M.steel, 0.333, 0.16, 0.026, 6],
      ]) {
        solid(
          m,
          new T.CylinderGeometry(r * size, r * size, 0.023, n).rotateZ(Math.PI / 2),
          s * h * x,
          y * r * Math.cos(a),
          y * r * Math.sin(a),
        );
      }
    }
    solid(M.steel, new T.CylinderGeometry(r * 0.093, r * 0.093, 0.064, 18).rotateZ(Math.PI / 2), s * h * 0.36);
  }
  return meshes("Wheel");
}
// Closed bevelled plate. Choose the winding from an outward hint so mirrored
// parts and the sides of the window reveals work with single-sided materials.
export function metalwork(K, M) {
  const edge = mat("Edge", 0x48484a, 0.51, 0.57);
  const vec = (p) => new T.Vector3(...p);
  function plate(m, p, out, depth = 0.046, bolts = false) {
    let n = vec(p[1])
      .sub(vec(p[0]))
      .cross(vec(p.at(-1)).sub(vec(p[0])))
      .normalize();
    if (n.dot(vec(out)) < 0) {
      p = p.slice().reverse();
      n.negate();
    }
    const c = p.reduce((a, b) => a.add(vec(b)), new T.Vector3()).multiplyScalar(1 / p.length);
    const ring = (t, d) => p.map((q) => vec(q).lerp(c, t).addScaledVector(n, d).toArray());
    const face = ring(0.026, 0),
      rim = ring(0, -Math.min(0.006, depth * 0.32)),
      base = ring(0, -depth);
    K.flat(m, face);
    K.flat(M.trim, base.slice().reverse());
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length;
      K.flat(m === M.glass ? M.trim : edge, [face[i], rim[i], rim[j], face[j]]);
      K.flat(M.trim, [rim[i], base[i], base[j], rim[j]]);
      if (bolts) {
        const b = vec(p[i]).lerp(c, 0.135);
        K.rod(M.steel, b.toArray(), b.addScaledVector(n, 0.005).toArray(), 0.009, 6);
      }
    }
  }
  return plate;
}

// Bake short-range contact shading per rigid assembly. A wheel must not
// carry the shadow of a stationary suspension link when it turns.
// Uses the same offline three-mesh-bvh dependency as export-levels.mjs.
export async function finish(root, rig) {
  const { MeshBVH } = await import("three-mesh-bvh");
  const { mergeGeometries } = await import("three/addons/utils/BufferGeometryUtils.js");
  const directions = Array.from({ length: 24 }, (_, i) => {
    const y = (i + 0.5) / 12 - 1,
      a = i * 2.399963,
      q = Math.sqrt(1 - y * y);
    return new T.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
  });
  const seen = new Set();
  for (const node of root.children) {
    const meshes = node.children.filter((o) => o.isMesh && !o.material.transparent && !seen.has(o.geometry));
    if (!meshes.length) continue;
    const tree = new MeshBVH(mergeGeometries(meshes.map((o) => o.geometry)));
    const point = new T.Vector3(),
      normal = new T.Vector3(),
      ray = new T.Ray();
    for (const { geometry: g, material: m } of meshes) {
      seen.add(g);
      if (m.emissive.getHex() !== 0) continue;
      const pos = g.attributes.position,
        colors = new Uint8Array(4 * pos.count).fill(255);
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i);
        normal.fromBufferAttribute(g.attributes.normal, i);
        ray.origin.copy(point).addScaledVector(normal, 0.001);
        let total = 0,
          shade = 0;
        for (const d of directions) {
          const w = d.dot(normal);
          if (w <= 0) continue;
          total += w;
          ray.direction.copy(d);
          const h = tree.raycastFirst(ray, T.DoubleSide, 0.0005, 0.168);
          if (h) shade += w * (1 - h.distance / 0.168);
        }
        const value = Math.round(255 * (1 - (0.83 * shade) / Math.max(0.001, total)) ** 1.3);
        colors.fill(value, i * 4, i * 4 + 3);
      }
      g.setAttribute("color", new T.BufferAttribute(colors, 4, true));
      m.vertexColors = true;
    }
  }
  const { save } = await import("./bodykit.mjs");
  await save(root, rig, null, true);
}
