// Shared by the lofted rig models (gravedigger.mjs and the cars after it): one smooth body surface, surf(s, u), drawn
// from a handful of lines along the car, with glass, lamps and shut lines as patches of that surface. It is the method
// of db5.mjs and roadster.mjs made reusable. Metres, Y up, front -Z, ground Y = 0; s is metres back from the nose and
// u runs round half the section: 0 the middle of the floor, 2 the sill, 5 the shoulder (deck), 8 the middle of the roof.
import { T, kit, line, mat, tyre, save } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
const { PI, sqrt, max, min, abs, sin, floor, ceil } = Math;
export { T, line, mat, tyre, PI };

// A smooth curve through points (Catmull-Rom), for the lines along the car.
export const curve = (pts) => (s) => {
  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const p = (k) => pts[max(0, min(pts.length - 1, k))];
  const [s1, b] = p(i),
    [s2, c] = p(i + 1),
    a = p(i - 1),
    d = p(i + 2);
  const t = max(0, min(1, (s - s1) / (s2 - s1)));
  const m1 = i > 0 ? ((c - a[1]) / (s2 - a[0])) * (s2 - s1) : c - b,
    m2 = i < pts.length - 2 ? ((d[1] - b) / (d[0] - s1)) * (s2 - s1) : c - b;
  const t2 = t * t,
    t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2;
};
export const smooth = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Everything a generator needs for one rig: its figures from the game, the default materials, and the mesh helpers.
export function car(id, mats = {}) {
  const rig = RIGS.find((r) => r.id === id),
    v = new Vehicle(rig, []);
  const F = v.noseZ,
    L = v.tailZ - F,
    aF = -v.a - F,
    aR = v.b - F,
    r = v.r;
  const M = {
    paint: mat("Paint", rig.color, 0.3, 0.38, { clearcoat: 0.7, clearcoatRoughness: 0.25 }),
    glass: mat("Glass", 0x10161a, 0.3, 0.06, { transparent: true, opacity: 0.9 }),
    trim: mat("Trim", 0x101113, 0.2, 0.7),
    chrome: mat("Chrome", 0xd8dbde, 1, 0.12),
    rubber: mat("Rubber", 0x161617, 0, 0.92),
    steel: mat("Gunmetal", 0x3a3d42, 0.8, 0.4),
    rim: mat("Rim", 0x2a2c30, 0.9, 0.3),
    disc: mat("Disc", 0x6a6d72, 0.9, 0.45),
    tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 1.2 }),
    day: mat("Daylight", 0xf4f6ff, 0.1, 0.2, { emissive: 0xeaf2ff, emissiveIntensity: 2.4 }),
    amber: mat("Amber", 0xff9a1f, 0.1, 0.3, { emissive: 0xff8a10, emissiveIntensity: 0.5 }),
    cabin: mat("Cabin", 0x0a0a0b, 0, 0.9),
    ...mats,
  };
  const flatLine = line([[0, 1], [L, 1]]);
  const K = kit({ F, yU: flatLine, xU: flatLine, yC: flatLine, xC: flatLine });
  const { both, solid, box, rod, meshes } = K;
  const extra = []; // meshes built by hand (vertex colours), added to the body as they are

  // The body surface. yTop: the centre line over the top; yDeck, xDeck: the shoulder's height and half width;
  // yBot: the floor. plan(s): how the width draws in at the ends (1 = full). RA: wheel arch radius (0 for none).
  // tuck: [a, b], the greenhouse's half width as a share of the shoulder's, low roof to tall. waist(s, yd): the height
  // of the widest point. bulge: how far the flank stands outside the shoulder.
  function shell({ yTop, yDeck, xDeck, yBot, plan = () => 1, RA = r + 0.05, tuck = [0.66, 0.54], waist = (s, yd) => min(0.56, yd - 0.14), bulge = 0.028, crown = [0.8, 0.96], archUp = 0.9 }) {
    const arch = (s) => {
      if (!RA) return 0;
      for (const z of [aF, aR]) if (abs(s - z) < RA) return r + archUp * sqrt(RA * RA - (s - z) * (s - z));
      return 0;
    };
    function ring(s) {
      const yt = yTop(s),
        yd = yDeck(s),
        xd = xDeck(s),
        xw = xd + bulge,
        h = yt - yd,
        k = smooth(0.12, 0.34, h),
        ya = arch(s),
        y0 = max(ya, yBot(s)),
        f = plan(s);
      const ys = ya > yBot(s) ? ya + 0.015 : y0 + 0.06;
      const y3 = min(max(waist(s, yd), ys + 0.03), yd - 0.05),
        y4 = min(max(yd - 0.09, y3 + 0.02), yd - 0.02);
      const x6 = xd * (tuck[0] + (tuck[1] - tuck[0]) * k);
      return [
        [0, y0],
        [(xw - 0.1) * f, y0],
        [(xw - 0.03) * f, ys],
        [xw * f, y3],
        [(xw - 0.012) * f, y4],
        [xd * f, yd],
        [x6 * f, yd + h * (crown[0] + 0.12 * k)],
        [x6 * 0.5 * f, yd + h * (crown[1] + 0.03 * k)],
        [0, yt],
      ];
    }
    // A point on the surface. Between ring points the section is a smooth curve, but the floor (u 0..1) stays flat.
    function surf(s, u) {
      const R = ring(s),
        i = max(0, min(7, floor(u))),
        t = u - i;
      if (i === 0) return [R[1][0] * t, R[0][1], F + s];
      const p = (k) => R[max(1, min(8, k))];
      const a = p(i - 1),
        b = p(i),
        c = p(i + 1),
        d = p(i + 2);
      const cr = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      return [i === 7 && t > 0.999 ? 0 : max(0, cr(0)), cr(1), F + s];
    }
    function normal(s, u) {
      const e = 2e-3,
        du = new T.Vector3(...surf(s, min(8, u + e))).sub(new T.Vector3(...surf(s, max(0, u - e)))),
        ds = new T.Vector3(...surf(min(L, s + e), u)).sub(new T.Vector3(...surf(max(0, s - e), u)));
      const n = du.cross(ds).normalize();
      if (u > 7.99) n.x = 0;
      return n.normalize();
    }
    // A patch of the surface as a mesh on both sides of the car (or one side), `off` metres proud of it. With
    // `colour(s, y, side)` the patch carries vertex colours and is its own mesh, in material m (which must be white).
    function patch(m, s0, s1, u0, u1, off = 0, sides = [1, -1], ns = 0, nu = 0, colour = null) {
      ns = ns || max(2, ceil((s1 - s0) / 0.03));
      nu = nu || max(2, ceil((u1 - u0) * 3));
      for (const sx of sides) {
        const pos = [],
          nor = [],
          col = [],
          idx = [];
        for (let i = 0; i <= ns; i++)
          for (let j = 0; j <= nu; j++) {
            const s = s0 + ((s1 - s0) * i) / ns,
              u = u0 + ((u1 - u0) * j) / nu,
              p = surf(s, u),
              n = normal(s, u);
            pos.push(sx * (p[0] + n.x * off), p[1] + n.y * off, p[2] + n.z * off);
            nor.push(sx * n.x, n.y, n.z);
            if (colour) col.push(...colour(s, p[1], sx));
          }
        for (let i = 0; i < ns; i++)
          for (let j = 0; j < nu; j++) {
            const a = i * (nu + 1) + j,
              b = a + 1,
              c = a + nu + 1,
              d = c + 1;
            if (sx > 0) idx.push(a, b, c, b, d, c);
            else idx.push(a, c, b, b, c, d);
          }
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
        g.setIndex(idx);
        if (colour) {
          g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
          extra.push(Object.assign(new T.Mesh(g, m), { name: "Body_" + m.name + (sx > 0 ? "R" : "L") }));
        } else solid(m, g);
      }
    }
    // Close the nose and the tail with a fan of triangles.
    function caps(mNose = M.paint, mTail = M.paint) {
      for (const s of [0, L]) {
        const pts = [];
        for (let j = 0; j <= 32; j++) pts.push(surf(s, (j / 32) * 8));
        const c = [0, (pts[0][1] + pts[32][1]) / 2, F + s];
        for (let j = 0; j < 32; j++) both(s === 0 ? mNose : mTail, s === 0 ? [c, pts[j + 1], pts[j]] : [c, pts[j], pts[j + 1]]);
      }
    }
    return { ring, surf, normal, patch, caps, arch };
  }

  // Assemble and save. `parts` were made with part(); wheel(tw, front) returns a group for one road wheel.
  const parts = [];
  const part = (name, build, at) => {
    const held = meshes("Body"); // what is drawn so far stays with the body
    bodyMeshes.push(...held);
    build();
    const g = Object.assign(new T.Group(), { name });
    const ms = meshes(name);
    if (at) {
      g.position.set(...at);
      for (const m of ms) m.geometry.translate(-at[0], -at[1], -at[2]);
    }
    g.add(...ms);
    parts.push(g);
    return g;
  };
  const bodyMeshes = [];
  async function finish(wheel, { widths = [0.28, 0.28] } = {}) {
    bodyMeshes.push(...meshes("Body"));
    const root = Object.assign(new T.Group(), { name: rig.id }),
      body = Object.assign(new T.Group(), { name: "Body" });
    root.add(body);
    body.add(...bodyMeshes, ...extra);
    for (const p of parts) root.add(p);
    const mk = (tw, front) => {
      wheel(tw, front);
      const ms = meshes("Wheel");
      // the tread is drawn a little inside the tyre's radius: bring the tallest lug out to it exactly
      let top = 0;
      for (const m of ms) {
        m.geometry.computeBoundingBox();
        const bb = m.geometry.boundingBox;
        top = max(top, bb.max.y, -bb.min.y, bb.max.z, -bb.min.z);
      }
      const scale = r / top;
      for (const m of ms) m.geometry.scale(scale, scale, scale);
      const g = new T.Group();
      g.add(...ms);
      return g;
    };
    const wf = mk(widths[0], true),
      wr = mk(widths[1], false);
    for (const [i, wh] of v.wheels.entries()) {
      const node = (i < 2 ? wf : wr).clone();
      node.name = ["FL", "FR", "RL", "RR"][i];
      node.position.set(wh.lx, r, wh.lz);
      if (wh.left) node.rotation.y = PI;
      root.add(node);
    }
    await save(root, rig);
    return root;
  }
  const lathe = (m, pts, n = 48, sx = 1, sy = 1) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a * sx, b * sy)), n).rotateZ(-PI / 2));
  return { rig, v, F, L, aF, aR, r, M, K, both, solid, box, rod, meshes, shell, part, finish, lathe };
}
