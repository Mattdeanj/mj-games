// High detail Wrangler 392 and Bronco Raptor. Local axes: right, up, rear.
// Dimensions are in metres and tyre centres come from the existing suspension.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
import { writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const { sin, cos, PI, abs, min, max, pow } = Math,
  tau = PI * 2,
  sides = [-1, 1];
const vec = (...a) => new T.Vector3(...a);
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const mix = (a, b, t) => a + (b - a) * t;
function model(rig, closeup = false) {
  const j = rig.id === "jeep-wrangler-jl",
    v = new Vehicle(rig, []);
  const F = v.noseZ,
    Z = v.tailZ,
    A = -v.a,
    D = v.b,
    r = v.r,
    B = rig.belt,
    R = rig.roof,
    H = rig.hood;
  const detail = j && closeup;
  const node = (name) => Object.assign(new T.Group(), { name });
  const root = node(rig.id),
    body = node("Body"),
    wheel = node("RoadWheel");
  root.add(body);
  const mat = (name, color, metalness, roughness, options = {}) =>
    new T.MeshPhysicalMaterial({ name, color, metalness, roughness, ...options });
  const paint = mat("Paint", j ? 0x2b5e3f : 0xf66c0e, j ? 0.51 : 0.38, 0.203, { clearcoat: 1, clearcoatRoughness: 0.056 });
  const trim = mat("Trim", 0x242628, 0.07, 0.57),
    black = mat("Shadow", 0x08090a, 0.04, 0.77),
    roof = mat("Roof", 0x292c2e, 0.12, 0.49);
  const steel = mat("Gunmetal", 0x45474a, 0.69, 0.34),
    alloy = mat("Alloy", 0xafb2b6, 0.85, 0.24),
    gold = mat("Bronze", j ? 0xc59957 : 0x75746f, 0.72, 0.29);
  const rubber = mat("Rubber", 0x30302f, 0, 0.84),
    rim = mat("Rim", j ? 0x625c54 : 0x55565b, 0.76, 0.31);
  const glass = mat("Glass", 0x13282f, 0.32, 0.066, { clearcoat: 0.6, clearcoatRoughness: 0.06, transparent: true, opacity: 0.58 });
  const tint = mat("Privacy", 0x0e1920, 0.37, 0.078, {
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.84,
  });
  const leather = mat("Leather", 0x282728, 0.04, 0.58),
    lens = mat("Optic", 0x354552, 0.68, 0.11, { clearcoat: 1 });
  const led = (n, c, i) => mat(n, c, 0.24, 0.21, { emissive: c, emissiveIntensity: i });
  const red = led("Tail", 0xf40812, 0.62),
    white = led("Daylight", 0xdcefff, 2.4),
    orange = led("Amber", 0xff6904, 1.46);
  const ruby = mat("Lens", 0x920516, 0.29, 0.175, { clearcoat: 1 });
  if (j) {
    paint.color.set(0x245638);
    paint.roughness = 0.255;
    paint.metalness = 0.31;
    paint.clearcoatRoughness = 0.075;
    glass.opacity = 0.53;
    glass.metalness = 0.24;
    glass.roughness = 0.045;
    tint.opacity = 0.81;
    tint.metalness = 0.22;
    gold.color.set(0xb39155);
    rim.color.set(0x696966);
    rubber.color.set(0x292a29);
  }
  const batch = new Map();
  function put(m, g, x = 0, y = 0, z = 0) {
    g.deleteAttribute("uv");
    g.clearGroups();
    g.translate(x, y, z);
    if (!batch.has(m)) batch.set(m, []);
    batch.get(m).push(g.index ? g.toNonIndexed() : g);
  }
  function flush(target) {
    for (const [m, list] of batch) {
      const geo = mergeVertices(mergeGeometries(list), 0.000005),
        ix = geo.index.array,
        ok = [];
      for (let k = 0; k < ix.length; k += 3) {
        const a = ix[k],
          b = ix[k + 1],
          c = ix[k + 2];
        if (a !== b && b !== c && a !== c) ok.push(a, b, c);
      }
      geo.setIndex(ok);
      const mesh = new T.Mesh(geo, m);
      mesh.name = target.name + "_" + m.name;
      target.add(mesh);
    }
    batch.clear();
  }
  function box(m, x, y, z, w, h, d, b = 0, rx = 0, ry = 0, rz = 0) {
    const g = b ? new RoundedBoxGeometry(w, h, d, detail ? (b > 0.035 ? 4 : 2) : b > 0.049 ? 2 : 1, b) : new T.BoxGeometry(w, h, d);
    put(m, g.rotateX(rx).rotateY(ry).rotateZ(rz), x, y, z);
  }
  function disc(m, x, y, z, rad, depth, axis = "z", n = 32) {
    const g = new T.CylinderGeometry(rad, rad, depth, n);
    if (axis === "z") g.rotateX(PI / 2);
    if (axis === "x") g.rotateZ(PI / 2);
    put(m, g, x, y, z);
  }
  function ring(m, x, y, z, rad, t, axis = "z", n = 40) {
    const g = new T.TorusGeometry(rad, t, detail ? 10 : 6, detail ? n * 2 : n);
    if (axis === "x") g.rotateY(PI / 2);
    put(m, g, x, y, z);
  }
  function beam(m, a, b, t, n = 7) {
    const u = vec(...b).sub(vec(...a)),
      p = vec(...a).lerp(vec(...b), 0.5);
    const g = new T.CylinderGeometry(t, t, u.length(), n);
    put(m, g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), u.normalize())), ...p.toArray());
  }
  function line(m, points, t, n = 6) {
    for (let i = 1; i < points.length; i++) beam(m, points[i - 1], points[i], t, n);
  }
  function tube(m, pts, t, segments = 24) {
    put(m, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => vec(...p))), segments, t, 8, false));
  }
  // Smooth parametric sheets. Grid columns follow one section, rows follow its sweep.
  function sheet(m, n, k, sample, flip = false) {
    const g = new T.BufferGeometry(),
      points = [],
      indices = [];
    for (let i = 0; i <= n; i++)
      for (let l = 0; l <= k; l++) {
        points.push(...sample(i / n, l / k, i, l));
        const a = i * (k + 1) + l,
          b = a + k + 1;
        if (i < n && l < k) indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setIndex(flip ? indices.reverse() : indices);
    g.computeVertexNormals();
    put(m, g);
  }
  // Ease the corners on a closed outline, keeping the straight runs straight.
  function fillet(pts, t, n = 4) {
    const out = [];
    pts.forEach(([x, y], i) => {
      function towards(index) {
        const [u, v] = pts[(index + pts.length) % pts.length],
          d = Math.hypot(x - u, y - v),
          s = min(0.49, t / d);
        return [mix(x, u, s), mix(y, v, s)];
      }
      const [a, b] = towards(i - 1),
        [c, d] = towards(i + 1);
      for (let l = 0; l <= n; l++) {
        const f = l / n,
          e = 1 - f;
        out.push([e * e * a + 2 * f * e * x + f * f * c, e * e * b + 2 * f * e * y + f * f * d]);
      }
    });
    return out;
  }
  function polygon(pts, d, b = 0) {
    return new T.ExtrudeGeometry(new T.Shape(pts.map((p) => new T.Vector2(...p))), {
      depth: d,
      bevelEnabled: !!b,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 1,
    }).translate(0, 0, -d / 2);
  }
  function side(m, pts, x, d, b = 0) {
    put(m, polygon(pts, d, b).rotateY(-PI / 2), x);
  }
  function front(m, pts, z, d, b = 0) {
    put(m, polygon(pts, d, b), 0, 0, z);
  }
  function rr(x, y, w, h, b) {
    return fillet(
      [
        [x - w / 2, y - h / 2],
        [x + w / 2, y - h / 2],
        [x + w / 2, y + h / 2],
        [x - w / 2, y + h / 2],
      ],
      b,
      5,
    );
  }
  // Block lettering drawn from strokes, with each letter mapped to its panel.
  const type = {
    A: "06 10 30 46/14 34",
    B: "06 00 30 41 42 33 03/33 44 45 36 06",
    C: "41 30 10 01 05 16 36 45",
    D: "00 30 41 45 36 06 00",
    E: "40 00 06 46/03 33",
    F: "40 00 06/03 33",
    G: "41 30 10 01 05 16 36 45 43 23",
    H: "00 06/40 46/03 43",
    I: "10 30/20 26/16 36",
    J: "40 45 36 16 05",
    K: "00 06/40 03 46",
    L: "00 06 46",
    M: "06 00 23 40 46",
    N: "06 00 46 40",
    O: "10 30 41 45 36 16 05 01 10",
    P: "06 00 30 41 42 33 03",
    R: "06 00 30 41 42 33 03/23 46",
    S: "40 10 01 02 13 33 44 45 36 06",
    T: "00 40/20 26",
    U: "00 05 16 36 45 40",
    V: "00 26 40",
    W: "00 16 23 36 40",
    X: "00 46/40 06",
    Y: "00 23 40/23 26",
    Z: "00 40 06 46",
    2: "01 10 30 41 42 06 46",
    3: "00 30 41 42 33 13/33 44 45 36 06",
    9: "06 36 45 41 30 10 01 02 13 43",
    "-": "03 43",
  };
  function lettering(m, text, w, h, t, map) {
    for (let i = 0; i < text.length; i++)
      for (const stroke of (type[text[i]] || "").split("/")) {
        if (!stroke) continue;
        line(
          m,
          stroke.split(" ").map(([x, y]) => map(((i + (+x + 1.35) / 6.7) / text.length - 0.5) * w, (0.5 - y / 6) * h)),
          t,
          5,
        );
      }
  }
  // Wrangler-specific stampings and running gear. Keep local helpers here so the
  // exporter uses identical batches, materials and wheel pivots on all levels.

  const gasket = mat("Gasket", 0x121416, 0.04, 0.65);
  const satin = mat("Satin", 0x676665, 0.71, 0.335);
  const crystal = mat("Crystal", 0xc9e5eb, 0.07, 0.08, {
    transparent: true,
    opacity: 0.19,
    clearcoat: 1,
    clearcoatRoughness: 0.032,
  });
  const stitch = mat("Stitch", 0xcb994f, 0.22, 0.56);
  function punched(m, outline, holes, depth, bevel, transform) {
    const path = (pts) => pts.map((p) => new T.Vector2(...p)),
      shape = new T.Shape(path(outline));
    for (const hole of holes) shape.holes.push(new T.Path(path(hole)));
    const g = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: detail ? 4 : 2,
    });
    g.translate(0, 0, -depth / 2);
    transform(g);
    put(m, g);
  }
  function slot(x, y, w, h) {
    return rr(x, y, w, h, w * 0.48);
  }
  function wranglerFace() {
    const y = H - 0.175,
      z = nose - 0.051;
    // Seven pierced intakes and two round headlight wells in one rolled panel.
    const shell = rr(0, y - 0.044, 1.336, 0.462, 0.087);
    const openings = seq(7, (i) => slot((i - 3) * 0.119, y - 0.057, 0.103, 0.359));
    const lights = sides.map((s) => seq(64, (i) => [s * 0.52 + cos((i * tau) / 64) * 0.127, y + sin((i * tau) / 64) * 0.127]));
    // Sweep the outer cheeks back into the hood. Preserve the flat lamp seats.
    const tilt = (g) => {
      const a = g.attributes.position,
        n = g.attributes.normal,
        normal = new T.Vector3();
      // Transform the normals with the same bend. Face normals would expose
      // the irregular triangulation between the slots and the circular holes.
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
          t = T.MathUtils.clamp((abs(x) - 0.552) / 0.124, 0, 1);
        const slope = (0.031 * 6 * t * (1 - t) * Math.sign(x)) / 0.124;
        a.setZ(i, a.getZ(i) + 0.031 * t * t * (3 - 2 * t));
        normal.fromBufferAttribute(n, i);
        normal.x -= normal.z * slope;
        normal.normalize();
        n.setXYZ(i, normal.x, normal.y, normal.z);
      }
      return g.translate(0, -y, 0).rotateX(0.145).translate(0, y, z);
    };
    const depthAt = (h) => z + (h - y) * 0.146;
    punched(paint, shell, [...openings, ...lights], 0.066, 0.006, tilt);
    box(black, 0, y - 0.067, z + 0.049, 1.284, 0.441, 0.078, 0.023, 0.145);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.119;
      punched(satin, slot(x, y - 0.057, 0.1, 0.359), [slot(x, y - 0.057, 0.083, 0.333)], 0.036, 0.002, (g) => {
        g.translate(0, 0, -0.026);
        tilt(g);
      });
      punched(gasket, slot(x, y - 0.057, 0.085, 0.341), [slot(x, y - 0.057, 0.071, 0.323)], 0.021, 0.0015, (g) => {
        g.translate(0, 0, -0.018);
        tilt(g);
      });
      if (detail) {
        for (let row = -10; row <= 10; row++)
          for (let col = -2; col <= 2; col++) {
            const u = x + col * 0.014 + (row % 2 ? 0.004 : 0),
              h = y - 0.057 + row * 0.014;
            const pts = seq(6, (k) => [u + 0.0075 * cos((k * PI) / 3), h + 0.0083 * sin((k * PI) / 3), depthAt(h) - 0.001]);
            line(trim, [...pts, pts[0]], 0.0013, 3);
          }
      } else {
        for (let row = -10; row <= 10; row++) {
          const h = y - 0.057 + row * 0.014;
          box(trim, x, h, depthAt(h) - 0.002, 0.076, 0.002, 0.006);
        }
        for (let col = -2; col <= 2; col++) box(trim, x + col * 0.014, y - 0.057, z - 0.009, 0.002, 0.306, 0.003, 0, 0.145);
      }
    }
    for (const s of sides) {
      const x = s * 0.52,
        b = z - 0.028;
      disc(black, x, y, b + 0.014, 0.125, 0.058, "z", 64);
      ring(gasket, x, y, b - 0.018, 0.115, 0.011, "z", 64);
      ring(satin, x, y, b - 0.018, 0.104, 0.005, "z", 60);
      disc(lens, x, y, b - 0.019, 0.099, 0.017, "z", 56);
      // Parabolic reflector bowls and a convex outer cover.
      for (const d of sides) {
        const yy = y + d * 0.042;
        sheet(alloy, 32, 6, (u, t) => {
          const a = tau * u,
            rr = 0.016 + 0.019 * t;
          return [x + cos(a) * rr, yy + sin(a) * rr, b - 0.029 - 0.018 * t * t];
        });
        disc(black, x, yy, b - 0.035, 0.021, 0.014);
        put(lens, new T.SphereGeometry(0.017, 20, 10).scale(1, 1, 0.51), x, yy, b - 0.044);
        box(white, x, yy + 0.006, b - 0.053, 0.018, 0.004, 0.004);
      }
      ring(white, x, y, b - 0.04, 0.089, 0.0038, "z", 64);
      box(steel, x, y, b - 0.045, 0.181, 0.025, 0.012, 0.006);
      box(white, x, y, b - 0.052, 0.142, 0.006, 0.005, 0.002);
      put(crystal, new T.SphereGeometry(0.105, 40, 16).scale(1, 1, 0.302), x, y, b - 0.027);
      // Combined repeater and running lamp below the painted flare.
      box(gasket, s * 0.81, 1.019, nose + 0.071, 0.297, 0.095, 0.236, 0.033, 0.052);
      box(lens, s * 0.812, 1.022, nose - 0.082, 0.273, 0.062, 0.037, 0.018);
      box(white, s * 0.787, 1.031, nose - 0.105, 0.206, 0.021, 0.009, 0.004);
      box(orange, s * 0.916, 1.026, nose - 0.104, 0.044, 0.034, 0.016, 0.007);
      box(orange, s * 0.958, 1.02, nose + 0.014, 0.012, 0.035, 0.096, 0.005);
      for (let i = 0; i < 6; i++) box(alloy, s * (0.716 + i * 0.029), 1.009, nose - 0.105, 0.002, 0.016, 0.003);
    }
    // Centre bumper and upswept wings. Bottom datum is the simulation bumper.
    const base = v.hApp;
    box(steel, 0, base + 0.101, F + 0.113, 0.952, 0.202, 0.226, 0.036);
    front(gasket, rr(0, base + 0.099, 0.693, 0.14, 0.042), F + 0.002, 0.017, 0.006);
    front(trim, rr(0, base + 0.099, 0.65, 0.11, 0.038), F - 0.01, 0.019, 0.005);
    box(black, 0, base + 0.22, F + 0.171, 0.958, 0.074, 0.153, 0.025);
    for (const s of sides) {
      const wing = [
        [0.39, 0.005],
        [0.803, 0.036],
        [0.893, 0.096],
        [0.898, 0.207],
        [0.521, 0.202],
        [0.39, 0.164],
      ].map(([a, h]) => [s * a, base + h]);
      front(steel, fillet(wing, 0.046, 7), F + 0.145, 0.182, 0.019);
      front(gasket, rr(s * 0.663, base + 0.13, 0.307, 0.106, 0.058), F + 0.038, 0.021, 0.006);
      disc(lens, s * 0.64, base + 0.13, F + 0.022, 0.047, 0.032);
      ring(satin, s * 0.64, base + 0.13, F + 0.001, 0.046, 0.005);
      disc(white, s * 0.64, base + 0.13, F + 0.001, 0.024, 0.011);
      for (const u of [0.377, 0.46, 0.753, 0.804])
        for (const a of [0.078, 0.166]) disc(satin, s * u, base + a, F + (u > 0.5 ? 0.025 : -0.003), 0.008, 0.01, "z", 6);
      // Recessed parking sensors and exposed fasteners on the steel bumper.
      for (const offset of [0.277, 0.785]) {
        const depth = F + (offset > 0.5 ? 0.019 : -0.025);
        disc(gasket, s * offset, base + 0.105, depth, 0.021, 0.015, "z", 16);
        disc(satin, s * offset, base + 0.105, depth - 0.008, 0.014, 0.005, "z", 16);
      }
      const xx = s * 0.411;
      tube(
        gold,
        [
          [xx, base + 0.19, F + 0.127],
          [xx, base + 0.227, F + 0.082],
          [xx, base + 0.268, F + 0.042],
          [xx, base + 0.268, F + 0.013],
          [xx, base + 0.241, F + 0.006],
        ],
        0.018,
      );
      box(gasket, xx, base + 0.209, F + 0.109, 0.102, 0.033, 0.128, 0.013);
      box(trim, s * 0.788, base + 0.19, nose + 0.04, 0.215, 0.19, 0.217, 0.037);
    }
    // Removable fairlead blank and inset vent above the skid.
    front(steel, rr(0, base + 0.102, 0.413, 0.115, 0.027), F - 0.029, 0.021, 0.006);
    front(gasket, rr(0, base + 0.102, 0.291, 0.061, 0.023), F - 0.047, 0.012, 0.005);
    for (const s of sides) disc(alloy, 0.176 * s, base + 0.102, F - 0.045, 0.011, 0.013, "z", 6);
    for (let i = -5; i <= 5; i++) box(black, i * 0.05, base + 0.032, F - 0.007, 0.036, 0.012, 0.014);
    box(black, 0, base + 0.229, nose + 0.036, 1.23, 0.137, 0.158, 0.026);
    box(steel, 0, base - 0.066, F + 0.284, 0.951, 0.037, 0.418, 0.014, 0.474);
    for (let i = -3; i <= 3; i++) box(gasket, i * 0.112, base - 0.085, F + 0.274, 0.039, 0.017, 0.284, 0.008, 0.474);
  }
  // Sweep a bulbous painted section over two tangent bends. The underside
  // is matte black with a narrower outer lip and individual retaining rivets.
  function wranglerArch(s, a) {
    const frontAxle = a === A,
      outer = rig.w / 2,
      inner = frontAxle ? 0.621 : 0.739;
    const path = frontAxle
      ? [
          [nose - 0.067, 1.013],
          [A - 0.398, 1.03],
          [A + 0.275, 1.026],
          [A + 0.39, 0.991],
          [A + 0.49, 0.814],
          [A + 0.607, sill + 0.018],
        ]
      : [
          [D - 0.622, sill + 0.023],
          [D - 0.485, 0.864],
          [D - 0.357, 0.993],
          [D - 0.214, 1.028],
          [D + 0.293, 1.026],
          [D + 0.433, 0.965],
          [D + 0.596, v.hDep + 0.055],
        ];
    const curve = new T.CatmullRomCurve3(path.map(([z, y]) => vec(0, y, z)));
    const section = (u, d, h) => {
      const p = curve.getPointAt(u),
        t = curve.getTangentAt(u);
      return [s * d, p.y + t.z * h, p.z - t.y * h];
    };
    function sweep(m, profile) {
      sheet(
        m,
        detail ? 88 : 38,
        profile.length - 1,
        (u, t, i, k) => {
          const [x, h] = profile[k];
          return section(u, x, h);
        },
        s < 0,
      );
    }
    sweep(paint, [
      [inner, 0.088],
      [inner + 0.022, 0.102],
      [mix(inner, outer, 0.39), 0.105],
      [outer - 0.055, 0.099],
      [outer - 0.034, 0.095],
      [outer - 0.022, 0.088],
      [outer - 0.013, 0.072],
      [outer - 0.009, 0.054],
      [outer - 0.011, 0.033],
      [outer - 0.022, 0.025],
    ]);
    sweep(trim, [
      [outer - 0.025, 0.04],
      [outer - 0.006, 0.034],
      [outer + 0.003, 0.023],
      [outer + 0.007, 0.009],
      [outer + 0.007, -0.009],
      [outer + 0.001, -0.016],
      [outer - 0.035, -0.013],
      [inner, -0.009],
    ]);
    sweep(black, [
      [inner, -0.01],
      [inner - 0.111, -0.027],
      [inner - 0.116, 0.085],
      [inner, 0.088],
    ]);
    for (const u of [0, 1]) {
      const a = section(u, inner, -0.011),
        b = section(u, outer, -0.011),
        c = section(u, outer, 0.086),
        d = section(u, inner, 0.086);
      sheet(trim, 1, 1, (_, __, i, k) => [a, b, d, c][i + 2 * k], (s === 1) !== (u === 1));
      if (frontAxle && u === 0) {
        box(paint, s * 0.795, 1.087, nose - 0.043, 0.306, 0.068, 0.073, 0.018, 0.056);
        box(trim, s * 0.796, 1.038, nose - 0.055, 0.327, 0.069, 0.059, 0.014);
        box(gasket, s * 0.683, 0.938, nose + 0.038, 0.078, 0.27, 0.195, 0.022);
      }
    }
    for (let k = 1; k < 10; k++) disc(gasket, ...section(k / 10, outer + 0.008, 0.009), 0.006, 0.005, "x", 6);
  }
  function wranglerExtras() {
    // Rear corner protection, body side badging and exposed hardware.
    for (const s of sides) {
      const z = ws + 0.057;
      disc(alloy, s * (skin(1.136, z) + 0.005), 1.136, z, 0.035, 0.008, "x");
      disc(ruby, s * (skin(1.136, z) + 0.011), 1.136, z, 0.027, 0.006, "x");
      const mark = (u, y) => [s * (skin(0.754 + y, ws - 0.048 - s * u) + 0.007), 0.754 + y, ws - 0.048 - s * u];
      lettering(alloy, "JEEP", 0.187, 0.056, 0.0063, mark);
      lettering(satin, "WRANGLER", 0.181, 0.022, 0.0025, (u, y) => mark(u, y - 0.058));
      // Paired exhausts and a heat shield.
      tube(
        steel,
        [
          [s * 0.319, 0.45, 0.547],
          [s * 0.32, 0.45, D - 0.42],
          [s * 0.376, 0.612, D],
          [s * 0.518, 0.612, D + 0.332],
          [s * 0.536, v.hDep - 0.057, Z - 0.206],
        ],
        0.041,
      );
      for (const i of [-1, 1]) {
        disc(steel, s * 0.525 + i * 0.05, v.hDep - 0.074, Z - 0.126, 0.046, 0.226);
        disc(black, s * 0.525 + i * 0.05, v.hDep - 0.074, Z - 0.012, 0.039, 0.009);
        ring(satin, s * 0.525 + i * 0.05, v.hDep - 0.074, Z - 0.011, 0.044, 0.0026);
      }
      for (const h of [sill + 0.17, B - 0.194]) {
        for (const a of [leftDoor, split]) {
          const xx = s * (skin(h, a) + 0.029);
          for (const sign of sides) disc(satin, xx, h + sign * 0.044, a, 0.014, 0.009, "y", 10);
        }
      }
      // Side bolsters, contrast seams, seat ribs and headrest piping.
      for (const zz of [ws + 0.789, ws + 1.634]) {
        for (const u of sides)
          tube(
            stitch,
            [
              [s * 0.376 + u * 0.159, B - 0.289, zz - 0.145],
              [s * 0.376 + u * 0.15, B - 0.089, zz - 0.132],
              [s * 0.376 + u * 0.155, B + 0.117, zz - 0.094],
            ],
            0.002,
            10,
          );
        for (let i = 0; i < 6; i++) box(trim, s * 0.376, B - 0.231 + i * 0.043, zz - 0.118 + 0.005 * i, 0.238, 0.011, 0.015, 0.004);
      }
      // Interior handles, upper cage rails and padded crossbars.
      beam(black, [s * 0.652, R - 0.131, ws + 0.31], [s * 0.652, R - 0.131, end - 0.16], 0.046, 12);
      for (const zz of [split - 0.224, last - 0.234]) box(steel, s * 0.714, B - 0.089, zz, 0.019, 0.04, 0.146, 0.008);
      box(gasket, s * 0.385, B + 0.015, ws + 0.215, 0.266, 0.125, 0.077, 0.032);
      for (const u of sides) {
        const cx = s * 0.385 + 0.069 * u;
        disc(lens, cx, B + 0.025, ws + 0.255, 0.052, 0.02);
        ring(satin, cx, B + 0.025, ws + 0.268, 0.05, 0.004);
        beam(red, [cx, B + 0.018, ws + 0.272], [cx + 0.024, B + 0.048, ws + 0.272], 0.0025);
      }
    }
    for (const z of [split + 0.07, last]) beam(black, [-0.657, R - 0.129, z], [0.657, R - 0.129, z], 0.046);
    box(satin, 0, v.hDep - 0.056, D + 0.457, 1.189, 0.113, 0.291, 0.041);
    // Fuel cap, rear reinforcement and a camera in the centre of the spare.
    disc(black, -W - 0.015, 1.183, D + 0.531, 0.089, 0.035, "x", 44);
    disc(trim, -W - 0.038, 1.183, D + 0.531, 0.073, 0.014, "x", 44);
    ring(steel, -W - 0.047, 1.183, D + 0.531, 0.067, 0.004, "x");
    box(gasket, -W - 0.051, 1.183, D + 0.531, 0.012, 0.014, 0.114, 0.005);
    for (const h of [0.95, 1.187]) {
      box(trim, 0.482, h, end + 0.103, 0.254, 0.081, 0.037, 0.015);
      disc(steel, 0.596, h, end + 0.126, 0.023, 0.106, "y", 16);
      for (const x of [0.412, 0.541]) disc(satin, x, h, end + 0.127, 0.011, 0.017, "z", 6);
    }
    for (let i = 0; i < 10; i++) box(gasket, 0, B + 0.058 + i * 0.045, end + 0.047 - i * 0.005, 0.997, 0.0017, 0.002);
    disc(black, 0, B - 0.012, end + 0.472, 0.038, 0.107);
    disc(lens, 0, B - 0.012, end + 0.527, 0.019, 0.009);
  }

  const W = j ? 0.802 : 0.909,
    nose = F + (j ? 0.177 : 0.166),
    end = Z - 0.196,
    sill = v.hBelly + 0.117;
  const ws = A + (j ? 0.913 : 0.962),
    top = ws + (j ? 0.289 : 0.36),
    edge = W - (j ? 0.079 : 0.115),
    belt = B - 0.049,
    upper = R - 0.107;
  const hoodWidth = j ? 0.66 : 0.854;
  const leftDoor = ws + 0.135,
    split = leftDoor + (j ? 0.96 : 1.018),
    last = split + (j ? 0.798 : 0.795);

  // Rolled fender lips follow the opening rather than a circular wheel cutout.
  function arch(a, offset) {
    const points = j
      ? [
          [-0.608, 0.475],
          [-0.477, 0.851],
          [-0.345, 1.013],
          [0.337, 1.013],
          [0.464, 0.892],
          [0.618, 0.475],
        ]
      : [
          [-0.663, 0.51],
          [-0.587, 0.82],
          [-0.399, 1.028],
          [-0.218, 1.078],
          [0.261, 1.078],
          [0.445, 0.995],
          [0.576, 0.829],
          [0.654, 0.51],
        ];
    return points.map(([x, y]) => [a + x + (offset * x) / 0.61, y + offset * min(1, (y - 0.464) / 0.41)]);
  }
  const frontCut = arch(A, 0),
    rearCut = arch(D, 0);
  frontCut[0] = [nose, v.hApp + 0.106];
  rearCut[rearCut.length - 1] = [end, v.hDep + 0.049];
  // Body side in horizontal slices. The narrow waist rolls into the shoulder crease.
  function skin(y, z) {
    const f = (y - sill) / (B - sill);
    const stamp = j
      ? 0.031 * sin(PI * f) - 0.023 * pow(1 - f, 4)
      : 0.032 * sin(PI * f) - 0.024 * pow(1 - f, 4) + 0.024 * Math.exp(-pow((f - 0.81) * 11, 2));
    const neck = j ? 0.138 : 0.046;
    const gap = j ? Math.min(...[leftDoor, split, last].map((a) => abs(z - a))) : 1;
    const recessed = j
      ? 0.009 * (1 - T.MathUtils.smoothstep(gap, 0.003, 0.019)) + 0.012 * (1 - T.MathUtils.smoothstep(y - sill, 0.028, 0.071))
      : 0;
    // Give each door an independent crown, a waist crease and a shallow handle cup.
    const crown = j ? 0.0085 * sin(PI * T.MathUtils.clamp(f, 0, 1)) * T.MathUtils.smoothstep(gap, 0, 0.39) : 0;
    const cup = j
      ? 0.013 * Math.exp(-pow((y - B + 0.129) * 17, 2) - pow(Math.min(abs(z - split + 0.156), abs(z - last + 0.156)) * 9, 2))
      : 0;
    const beltPress = j
      ? crown - cup + 0.013 * Math.exp(-pow((y - B + 0.069) * 30, 2)) - 0.009 * Math.exp(-pow((y - sill - 0.13) * 19, 2))
      : 0;
    return (
      W +
      stamp +
      beltPress -
      recessed -
      neck * T.MathUtils.smoothstep(ws - z, 0, 0.37) -
      0.027 * pow(max(0, (z - end + 0.22) / 0.22), 2)
    );
  }
  function bottom(z) {
    for (const curve of [frontCut, rearCut])
      for (let i = 1; i < curve.length; i++) {
        const [a, h] = curve[i - 1],
          [b, k] = curve[i];
        if (z >= a && z <= b) return mix(h, k, (z - a) / (b - a));
      }
    return sill;
  }
  const path = Array.from(
    new Set([
      nose,
      end,
      ...frontCut.map((p) => p[0]),
      ...rearCut.map((p) => p[0]),
      ...seq(j ? 88 : 58, (i) => mix(nose, end, i / (j ? 88 : 58))),
      ...(j
        ? [leftDoor, split, last].flatMap((a) => [-0.026, -0.016, -0.008, -0.004, 0, 0.004, 0.008, 0.016, 0.026].map((u) => a + u))
        : []),
    ]),
  ).sort((a, b) => a - b);
  const shoulder = (z) => mix(H - 0.049, belt + 0.018, T.MathUtils.smoothstep(z, nose, ws));
  for (const s of sides) {
    sheet(
      paint,
      path.length - 1,
      j ? (detail ? 43 : 27) : 18,
      (u, t, i) => {
        const z = path[i],
          y = mix(bottom(z), shoulder(z), t);
        return [s * skin(y, z), y, z];
      },
      s > 0,
    );
    sheet(
      paint,
      path.length - 1,
      6,
      (u, t, i) => {
        const z = path[i],
          y = shoulder(z);
        return [s * (skin(y, z) - 0.051 * (1 - cos((t * PI) / 2))), y + 0.041 * sin((t * PI) / 2), z];
      },
      s > 0,
    );
    for (const [a, cut] of [
      [A, frontCut],
      [D, rearCut],
    ]) {
      const liner = () =>
        side(black, fillet([...cut, [a + 0.38, 0.455], [a - 0.38, 0.455]], 0.044), s * (v.halfTrack - (j ? 0.213 : 0.217)), 0.04);
      if (j) wranglerArch(s, a);
      else {
        const band = 0.127;
        // Both radii terminate against the same bumper plane.
        const envelope = (offset) => {
          const p = arch(a, offset);
          if (a === A) {
            p[0] = [nose - 0.018, v.hApp + 0.115 + offset];
            p[1][0] = Math.max(nose + 0.011, p[1][0]);
          } else {
            p[p.length - 1] = [D + 0.654 + offset * 0.49, v.hDep + 0.042];
            p[p.length - 2] = [D + 0.543 + offset * 0.78, 0.897 + offset * 0.426];
          }
          return p;
        };
        const contour = envelope(band);
        const fender = fillet([...envelope(0), ...contour.slice().reverse()], 0.088, 4);
        const outer = rig.w / 2,
          inner = a === A ? hoodWidth - 0.039 : W - 0.058;
        side(trim, fender, (s * (outer + inner)) / 2, outer - inner - 0.023, 0.011);
        const lip = fillet([...envelope(0.001), ...envelope(0.024).reverse()], 0.034, 3);
        side(black, lip, s * (outer - 0.009), 0.018, 0.005);
        for (const [z, y] of envelope(0.081).slice(a === A ? 2 : 1, -1)) {
          disc(black, s * (outer + 0.001), y, z, 0.014, 0.009, "x", 10);
          disc(steel, s * (outer + 0.006), y, z, 0.008, 0.006, "x", 6);
        }
        box(orange, s * (outer + 0.004), 1.129, a, 0.011, 0.025, 0.08, 0.005);
        liner();
        side(black, fillet([...envelope(0.008), ...envelope(0.069).reverse()], 0.043), s * (W - 0.134), 0.328);
      }
      if (j) liner();

      if (a === D) {
        box(trim, s * (W + 0.005), v.hDep + 0.088, end - 0.053, j ? 0.232 : 0.293, 0.155, 0.46, 0.031);
        box(black, s * (W - 0.011), v.hDep + 0.017, end - 0.111, 0.235, 0.119, 0.255, 0.021);
      }
    }
    box(black, s * (W - 0.012), sill + 0.035, 0.011, 0.101, 0.111, 1.86, 0.034);
    box(steel, s * (W + 0.039), sill + 0.001, 0.021, 0.155, 0.077, 1.819, 0.027);
    for (let k = 0; k < 4; k++) box(trim, s * (W + 0.074), sill + 0.042, k * 0.43 - 0.645, 0.078, 0.015, 0.36, 0.007);
  }
  box(steel, 0, v.hBelly + 0.055, 0.02, 1.04, 0.11, 1.66, 0.023);
  box(black, 0, sill + 0.178, 0.05, 1.18, 0.303, 3.64, 0.055);
  box(black, 0, B - 0.304, 1.507, 1.487, 0.483, 1.545, 0.049);
  for (const s of sides) {
    box(trim, s * (W - 0.063), B - 0.334, 0.34, 0.076, 0.619, 1.863, 0.023);
    if (!j)
      for (const z of [A, D]) {
        beam(steel, [s * 0.362, sill - 0.016, z - 0.36], [s * 0.641, r, z], 0.03, 10);
        beam(trim, [s * 0.37, sill + 0.008, z + 0.35], [s * 0.606, r, z], 0.029, 10);
      }
  }
  for (const s of sides) box(trim, s * 0.486, sill + 0.064, 0.021, 0.126, 0.129, 3.936, 0.016);
  // Hood, recessed cowl and raised central induction duct.
  if (j) wranglerExtras();
  const hoodZ = ws - 0.088,
    hoodStart = nose - 0.009;
  function hoodY(x, z) {
    const u = abs(x) / hoodWidth,
      t = (z - hoodStart) / (hoodZ - hoodStart);
    if (j)
      return (
        H -
        0.012 +
        0.05 * t +
        0.026 * (1 - u * u) -
        0.029 * pow(u, 6) +
        0.008 * Math.exp(-pow((u - 0.78) * 15, 2)) +
        0.009 * sin(PI * t)
      );
    return H - 0.006 + 0.059 * t - 0.037 * u * u + 0.024 * (1 - T.MathUtils.smoothstep(u, 0.53, 0.62)) + 0.009 * sin(t * PI);
  }
  sheet(
    paint,
    detail ? 96 : 44,
    detail ? 52 : 25,
    (u, t) => {
      const z = mix(hoodStart, hoodZ, t),
        x = (2 * u - 1) * (hoodWidth + 0.042 * t);
      return [x, hoodY(x, z), z];
    },
    true,
  );
  box(black, 0, H - 0.079, hoodZ - 0.566, hoodWidth * 1.82, 0.092, 1.43, 0.043);
  box(paint, 0, B - 0.019, ws + 0.007, W * 1.953, 0.107, 0.238, 0.048);
  for (const s of sides) {
    sheet(
      paint,
      25,
      7,
      (t, u) => {
        const z = mix(hoodStart, hoodZ, t),
          x = hoodWidth + 0.042 * t;
        return [s * (x + 0.021 * sin((PI * u) / 2)), mix(hoodY(x, z), shoulder(z) - 0.055, 1 - cos((u * PI) / 2)), z];
      },
      s < 0,
    );
    tube(
      black,
      seq(8, (i) => {
        const t = i / 7,
          z = mix(hoodStart, hoodZ, t);
        return [s * (hoodWidth + 0.042 * t + 0.018), shoulder(z) + 0.004, z];
      }),
      0.005,
    );
    // Bonnet vents and hinge hardware.
    for (let i = 0; i < 10; i++) {
      const z = hoodZ - 0.4 + i * 0.022,
        x = j ? 0.462 : 0.537;
      box(trim, s * x, hoodY(x, z) + 0.004, z, 0.142, 0.018, 0.014, 0.005, 0, 0, -s * 0.088);
    }
    if (j) {
      box(black, s * 0.669, H - 0.068, nose + 0.173, 0.061, 0.135, 0.068, 0.012, -0.11);
      box(steel, s * 0.694, H - 0.062, nose + 0.173, 0.021, 0.094, 0.031, 0.01);
      box(paint, s * 0.508, B + 0.021, hoodZ, 0.095, 0.026, 0.144, 0.013);
      disc(paint, s * 0.508, B + 0.037, hoodZ, 0.019, 0.108, "x", 16);
      const mark = (u, y) => [s * (0.703 - 0.028 * s * u), H - 0.052 + y, A + 0.234 - s * u];
      lettering(gold, "RUBICON", 0.675, 0.061, 0.0102, mark);
      lettering(black, "RUBICON", 0.675, 0.061, 0.0068, (u, y) => {
        const p = mark(u, y);
        p[0] += s * 0.006;
        return p;
      });
    } else {
      box(trim, s * 0.825, H + 0.012, nose + 0.28, 0.04, 0.062, 0.264, 0.02, 0.053);
      box(steel, s * 0.825, H + 0.047, nose + 0.28, 0.045, 0.021, 0.227, 0.01, 0.053);
      box(black, s * 0.944, 1.027, ws - 0.275, 0.029, 0.204, 0.185, 0.011);
      for (let i = 0; i < 6; i++) box(steel, s * 0.964, 0.958 + i * 0.026, ws - 0.275, 0.013, 0.012, 0.154);
    }
  }
  const scoop = hoodStart + (j ? 0.235 : 0.304),
    scoopLen = hoodZ - scoop - 0.092;
  const crown = (u, t) => {
    const x = (u * 2 - 1) * (j ? 0.298 : 0.467) * (0.91 + 0.15 * t);
    const z = scoop + scoopLen * t;
    if (j) {
      const q = abs(2 * u - 1);
      const f = 1 - T.MathUtils.smoothstep(q, 0.58, 0.997);
      const y = hoodY(x, z) + (0.108 - 0.009 * q * q) * (1 - T.MathUtils.smoothstep(t, 0.22, 1)) * f + 0.002;
      return [x, y, z];
    }
    return [x, hoodY(x, z) + (j ? 0.098 : 0.05) * (1 - t * t) * (1 - pow(abs(2 * u - 1), 7)) + 0.003, z];
  };
  sheet(j ? paint : trim, j ? (detail ? 78 : 36) : 24, detail ? 38 : 14, crown, true);
  if (j) {
    front(
      paint,
      fillet(
        [
          [-0.254, H + 0.033],
          [0.254, H + 0.033],
          [0.211, H + 0.116],
          [-0.211, H + 0.116],
        ],
        0.017,
      ),
      scoop,
      0.024,
      0.005,
    );
    front(
      gasket,
      fillet(
        [
          [-0.218, H + 0.045],
          [0.218, H + 0.045],
          [0.189, H + 0.106],
          [-0.189, H + 0.106],
        ],
        0.012,
      ),
      scoop - 0.018,
      0.018,
      0.004,
    );
    for (let i = -12; i <= 12; i++) box(trim, i * 0.015, H + 0.074, scoop - 0.03, 0.004, 0.044, 0.006);
    for (let k = 0; k < 3; k++) box(trim, 0, H + 0.058 + k * 0.016, scoop - 0.03, 0.378, 0.003, 0.006);
    for (const s of sides) {
      const z = scoop + 0.143;

      lettering(gold, "392", 0.14, 0.039, 0.005, (u, y) => [s * (0.225 - y * 0.76 - s * u * 0.042), H + 0.089 + y, z - s * u]);
    }
  } else
    for (const s of sides)
      for (let k = 0; k < 11; k++)
        box(black, s * 0.275, H + 0.077 + 0.001 * k, scoop + 0.11 + 0.023 * k, 0.204, 0.014, 0.013, 0.005);
  // Four doors, black weather seals and the split hardtop.
  const xGlass = (y) => mix(W - 0.013, edge, (y - belt) / (upper - belt));
  const roofEnd = end - 0.059,
    roofStart = top - 0.028;
  const roofLength = roofEnd - roofStart;
  box(j ? paint : roof, 0, R - 0.066, (roofStart + roofEnd) / 2, edge * 2 + 0.064, 0.132, roofLength + 0.113, 0.063);
  for (const s of sides) {
    box(trim, s * (edge + 0.034), upper + 0.018, (roofStart + roofEnd) / 2, 0.037, 0.032, roofLength + 0.04, 0.012);
    box(black, s * (edge + 0.035), upper + 0.028, split, 0.043, 0.08, 0.021, 0.009);
  }
  for (const z of [split, split + 0.03]) box(black, 0, R - 0.006, z, edge * 2, 0.023, 0.013, 0.006);
  for (let i = -3; i <= 3; i++)
    box(j ? paint : roof, i * 0.181, R - 0.001, (split + roofEnd) / 2, 0.069, 0.026, roofEnd - split - 0.218, 0.013);
  box(black, 0, R - 0.003, (split + roofStart) / 2, 0.009, 0.015, split - roofStart, 0.004);
  // Windshield and rear hatch. Front and rear panes are single-sided.
  function endGlass(mat, base, tip, reverse) {
    const pos = (u, t) => {
      const x = 2 * u - 1;
      return [
        x * mix(W - 0.043, edge, t),
        mix(belt + 0.021, upper + 0.013, t),
        mix(base, tip, t) + (reverse ? 1 : -1) * 0.037 * (1 - x * x),
      ];
    };
    sheet(mat, 20, 6, pos, !reverse);
    for (const u of [0, 1]) {
      beam(trim, pos(u, 0), pos(u, 1), 0.046, 10);
      const a = pos(u, 0),
        b = pos(u, 1);
      a[0] += (2 * u - 1) * 0.03;
      b[0] += (2 * u - 1) * 0.02;
      beam(reverse ? roof : paint, a, b, 0.043, 10);
    }
    for (const t of [0, 1])
      tube(
        trim,
        seq(7, (i) => pos(i / 6, t)),
        0.024,
      );
  }
  endGlass(glass, ws, top, false);
  endGlass(tint, end, roofEnd, true);
  for (const s of sides) {
    const x = s * 0.346;
    beam(trim, [x + 0.181, B + 0.012, ws - 0.046], [x - 0.118, B + 0.103, ws - 0.01], 0.012);
    beam(black, [x - 0.304, B + 0.089, ws - 0.032], [x + 0.237, B + 0.144, ws - 0.005], 0.014);
  }
  beam(trim, [0, B + 0.097, end + 0.051], [0.483, B + 0.141, end + 0.046], 0.013);
  box(black, 0, B + 0.063, end + 0.049, 0.13, 0.055, 0.059, 0.025);
  for (const s of sides) {
    // Side glass cutouts and concentric mouldings.
    function pane(m, outline, pillar, b) {
      const points = fillet(outline, b, 6);
      const sidePos = ([z, y], e = 0) => [s * (xGlass(y) + e), y, z];
      const middle = outline.reduce(([z, y], [p, q]) => [z + p / outline.length, y + q / outline.length], [0, 0]);
      const positions = [],
        normals = [];
      points.forEach((p, i) => {
        const a = sidePos(p),
          b = sidePos(points[(i + 1) % points.length]),
          c = sidePos(middle, 0.011);
        const tri = s === 1 ? [b, a, c] : [a, b, c];
        for (const q of tri) {
          positions.push(...q);
          normals.push(
            ...vec(s, (W - edge) / (upper - belt) + (q[1] - middle[1]) * 0.14, (q[2] - middle[0]) * 0.095)
              .normalize()
              .toArray(),
          );
        }
      });
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
      put(m, g);
      // Continuous rounded section around each pane.
      const pts = [...points, points[0]];
      for (const [material, t, d] of [
        [pillar, 0.038, -0.016],
        [black, 0.018, 0.008],
      ]) {
        const curve = new T.CurvePath();
        for (let i = 1; i < pts.length; i++)
          curve.add(new T.LineCurve3(vec(...sidePos(pts[i - 1], d)), vec(...sidePos(pts[i], d))));
        put(material, new T.TubeGeometry(curve, 64, t, 7, true));
      }
    }
    const frame = j ? paint : trim;
    pane(
      glass,
      [
        [ws + 0.058, B + 0.03],
        [split - 0.052, B + 0.03],
        [split - 0.052, upper - 0.029],
        [top + 0.067, upper - 0.029],
      ],
      frame,
      0.061,
    );
    pane(
      tint,
      [
        [split + 0.052, B + 0.03],
        [last - 0.051, B + 0.03],
        [last - 0.051, upper - 0.029],
        [split + 0.052, upper - 0.029],
      ],
      frame,
      0.057,
    );
    pane(
      tint,
      [
        [last + 0.061, B + 0.03],
        [end - 0.074, B + 0.03],
        [roofEnd - 0.059, upper - 0.029],
        [last + 0.061, upper - 0.029],
      ],
      j ? paint : roof,
      0.084,
    );
    for (const z of [split, last]) {
      box(
        j ? paint : z === last ? roof : frame,
        (s * (W + edge - 0.057)) / 2,
        (upper + B) / 2,
        z,
        0.064,
        upper - B + 0.033,
        0.107,
        0.02,
        0,
        0,
        s * Math.atan2(W - edge, upper - belt),
      );
      box(
        black,
        (s * (W + edge - 0.02)) / 2,
        (upper + B) / 2,
        z,
        0.013,
        upper - B,
        0.016,
        0.005,
        0,
        0,
        s * Math.atan2(W - edge, upper - belt),
      );
    }
    box(
      j ? paint : roof,
      (s * (W + edge - 0.041)) / 2,
      (upper + B) / 2,
      end - 0.049,
      0.082,
      upper - B + 0.046,
      0.14,
      0.033,
      -0.086,
      0,
      s * 0.188,
    );
    box(j ? paint : trim, s * (W + 0.001), B - 0.002, (end + ws) / 2, 0.036, 0.044, end - ws, 0.015);
    for (const z of [leftDoor, split, last]) {
      const low = z === last ? 1.038 : sill + 0.027;
      const points = seq(22, (i) => {
        const y = mix(low, B, i / 21);
        return [s * (skin(y, z) + 0.004), y, z];
      });
      line(black, points, 0.005);
      if (z !== leftDoor) {
        const h = B - 0.126,
          x = skin(h, z - 0.157);
        if (j) {
          for (const d of [-0.23, -0.093]) box(gasket, s * (x + 0.02), h + 0.005, z + d, 0.053, 0.046, 0.045, 0.014);
          box(black, s * (x + 0.043), h + 0.002, z - 0.163, 0.028, 0.033, 0.177, 0.011);
        } else box(black, s * (x + 0.009), h, z - 0.156, 0.029, 0.066, 0.202, 0.014);
        box(trim, s * (x + (j ? 0.047 : 0.033)), h + 0.009, z - 0.162, 0.043, 0.034, 0.189, 0.016);
        disc(alloy, s * (x + (j ? 0.069 : 0.054)), h + 0.01, z - 0.095, 0.009, 0.009, "x", 10);
      }
      if (j && z !== last)
        for (const y of [sill + 0.17, B - 0.194]) {
          const x = skin(y, z);
          box(paint, s * (x + 0.017), y, z + 0.054, 0.027, 0.058, 0.112, 0.012);
          disc(paint, s * (x + 0.028), y, z, 0.017, 0.094, "y", 12);
          for (const p of [0.035, 0.083]) disc(steel, s * (x + 0.033), y, z + p, 0.007, 0.006, "x", 6);
        }
    }
    line(
      black,
      [
        [s * (W - 0.006), sill + 0.031, leftDoor],
        [s * (W - 0.006), sill + 0.031, D - 0.653],
        [s * (W + 0.004), 0.87, D - 0.49],
      ],
      0.006,
    );
    if (j) {
      // Recessed extractor behind the front flare and a textured rock rail.
      const vent = ws - 0.115;
      side(
        gasket,
        fillet(
          [
            [vent - 0.126, 1.16],
            [vent + 0.068, 1.16],
            [vent + 0.009, 1.022],
            [vent - 0.065, 1.022],
          ],
          0.022,
        ),
        s * (skin(1.09, vent) + 0.008),
        0.023,
        0.004,
      );
      for (let i = 0; i < 4; i++)
        box(trim, s * (skin(1.09, vent) + 0.02), 1.135 - i * 0.025, vent - 0.029, 0.014, 0.011, 0.147 - 0.016 * i, 0.004);
      for (let i = 0; i < 4; i++)
        for (const d of [-1, 1]) box(gasket, s * (W + 0.074 + d * 0.019), sill + 0.051, i * 0.43 - 0.645, 0.007, 0.005, 0.318);
      for (const d of [-0.756, -0.18, 0.35, 0.772]) disc(satin, s * (W + 0.118), sill, d, 0.009, 0.009, "x", 6);
      // Separate mirror cap, lower seam and door lock.
      box(black, s * (W + 0.159), B + 0.118, ws + 0.159, 0.234, 0.011, 0.15, 0.005);
      disc(satin, s * (skin(B - 0.179, split - 0.096) + 0.005), B - 0.179, split - 0.096, 0.012, 0.012, "x", 16);
    }
    // Mirrors and fixed side step.
    const mx = s * (W + 0.159),
      mz = ws + 0.159;
    box(trim, s * W, B + 0.063, mz, 0.091, 0.168, 0.169, 0.035);
    beam(trim, [s * W, B + 0.048, mz], [mx, B + 0.126, mz], 0.039, 12);
    box(trim, mx, B + 0.16, mz, 0.233, 0.172, 0.149, 0.052);
    if (j) {
      box(gasket, mx, B + 0.166, mz - 0.068, 0.156, 0.081, 0.019, 0.009);
      box(trim, mx, B + 0.166, mz - 0.074, 0.148, 0.074, 0.013, 0.006);
    }
    box(black, mx, B + 0.16, mz + 0.063, 0.214, 0.154, 0.032, 0.016);
    box(alloy, mx, B + 0.16, mz + 0.082, 0.189, 0.125, 0.014, 0.007);
    if (!j) box(orange, mx, B + 0.146, mz - 0.073, 0.176, 0.013, 0.009, 0.004);
  }
  // Seats, bolsters, dash, instruments, wheel and centre stack.
  box(black, 0, B - 0.063, ws + 0.103, W * 1.86, 0.202, 0.386, 0.056);
  box(leather, 0, B - 0.128, ws + 0.257, 1.334, 0.282, 0.165, 0.057);
  box(steel, 0, B - 0.054, ws + 0.342, 0.348, 0.218, 0.06, 0.022);
  box(lens, 0, B - 0.053, ws + 0.375, 0.317, 0.181, 0.013, 0.006);
  for (const s of sides) {
    for (const z of [ws + 0.789, ws + 1.634]) {
      const x = s * 0.376;
      box(leather, x, B - 0.351, z - 0.17, 0.511, 0.149, 0.515, 0.059);
      box(leather, x, B - 0.088, z, 0.469, 0.649, 0.166, 0.076, 0.119);
      for (const u of sides) {
        box(trim, x + u * 0.185, B - 0.082, z - 0.061, 0.092, 0.526, 0.119, 0.044, 0.119);
        disc(steel, x + u * 0.074, B + 0.256, z + 0.03, 0.009, 0.145, "y", 10);
      }
      box(leather, x, B + 0.326, z + 0.018, 0.289, 0.214, 0.159, 0.062, 0.094);
      for (let i = -2; i <= 2; i++) box(black, x + i * 0.041, B - 0.071, z - 0.087, 0.006, 0.367, 0.01, 0, 0.119);
    }
    disc(trim, s * 0.592, B - 0.079, ws + 0.353, 0.082, 0.04);
    ring(alloy, s * 0.592, B - 0.079, ws + 0.377, 0.064, 0.006);
  }
  box(trim, 0, B - 0.304, ws + 0.589, 0.204, 0.226, 0.642, 0.046);
  beam(steel, [0, B - 0.221, ws + 0.538], [0, B - 0.121, ws + 0.609], 0.017);
  box(leather, 0, B - 0.106, ws + 0.609, 0.064, 0.079, 0.086, 0.03);
  box(trim, -0.38, B + 0.011, ws + 0.224, 0.367, 0.118, 0.198, 0.05);
  put(trim, new T.TorusGeometry(0.176, 0.019, 9, 40).rotateX(0.348), -0.378, B - 0.019, ws + 0.487);
  disc(leather, -0.378, B - 0.019, ws + 0.477, 0.073, 0.069);
  for (const s of sides) beam(steel, [-0.378, B - 0.023, ws + 0.48], [-0.378 + s * 0.169, B, ws + 0.495], 0.018);
  box(black, 0, upper - 0.071, ws + 0.366, 0.237, 0.078, 0.043, 0.018);
  beam(trim, [0, upper, top], [0, upper - 0.072, ws + 0.364], 0.012);
  if (j) wranglerFace();
  else {
    // Model-specific fascia. Grille slots and projector units sit behind their surrounds.
    const hy = H - 0.14,
      face = nose - 0.036;
    box(paint, 0, hy - 0.038, nose + 0.04, hoodWidth * 2 + 0.021, 0.465, 0.18, 0.069);
    front(trim, rr(0, hy, 1.767, 0.365, 0.095), face - 0.018, 0.044, 0.013);
    front(black, rr(0, hy, 1.728, 0.319, 0.084), face - 0.051, 0.016, 0.004);
    for (const s of sides) {
      for (let k = 0; k < 3; k++) {
        const y = hy + s * (0.073 + 0.035 * k);
        box(steel, 0, y, face - 0.064, 1.252, 0.009, 0.015);
        for (let i = -12; i <= 12; i++) box(trim, i * 0.045, y, face - 0.071, 0.009, 0.044, 0.016, 0, 0, (k % 2 ? 1 : -1) * 0.44);
      }
    }
    box(trim, 0, hy, face - 0.069, 1.14, 0.125, 0.039, 0.015);
    lettering(steel, "FORD", 1.071, 0.107, 0.024, (u, y) => [-u, hy + y, face - 0.099]);
    lettering(alloy, "FORD", 1.071, 0.107, 0.018, (u, y) => [-u, hy + y, face - 0.115]);
    for (const i of [-1, 0, 1]) box(orange, 0.172 * i, hy + 0.148, face - 0.087, 0.063, 0.024, 0.028, 0.01);
    for (const s of sides) {
      const x = s * 0.694,
        z = face - 0.085,
        rad = 0.134;
      disc(black, x, hy, z + 0.019, rad + 0.013, 0.059, "z", 48);
      disc(lens, x, hy, z - 0.009, rad, 0.026, "z", 48);
      ring(steel, x, hy, z - 0.024, rad - 0.007, 0.008);
      ring(orange, x, hy, z - 0.032, rad - 0.024, 0.009, "z", 64);
      for (const t of sides) {
        const y = hy + t * 0.039;
        disc(black, x, y, z - 0.028, 0.032, 0.018);
        ring(alloy, x, y, z - 0.037, 0.029, 0.004);
        disc(lens, x, y, z - 0.039, 0.022, 0.012);
        box(white, x, y + 0.009, z - 0.046, 0.025, 0.006, 0.006);
      }
      box(black, x + s * 0.024, hy, z - 0.042, 0.345, 0.061, 0.026, 0.012);
      box(orange, x + s * 0.024, hy, z - 0.06, 0.337, 0.026, 0.015, 0.006);
      box(orange, s * 0.863, hy + 0.051, z - 0.014, 0.027, 0.114, 0.012, 0.005);
    }
  }
  // Steel bumpers, light pockets, fairlead and recovery eyes.
  for (const [z, y, d] of [
    [F, v.hApp, -1],
    [Z, v.hDep, 1],
  ]) {
    if (j && d < 0) continue;
    box(trim, 0, y + 0.089, z - d * 0.113, rig.w - 0.212, 0.178, 0.226, 0.043);
    box(steel, 0, y + 0.091, z - d * 0.023, 0.946, 0.137, 0.052, 0.025);
    box(black, 0, y + 0.093, z + d * 0.005, 0.357, 0.096, 0.017, 0.008);
    for (const s of sides) {
      const x = s * 0.484;
      box(black, x, y + 0.091, z - d * 0.024, 0.18, 0.198, 0.152, 0.031);
      box(steel, x, y + 0.089, z + d * 0.047, 0.115, 0.139, 0.042, 0.017);
      if (d < 0 || s > 0) {
        const m = j ? gold : steel;
        tube(
          m,
          [
            [x - 0.042, y + 0.155, z + 0.019 * d],
            [x - 0.05, y + 0.091, z + 0.094 * d],
            [x - 0.033, y + 0.036, z + 0.092 * d],
            [x + 0.033, y + 0.036, z + 0.092 * d],
            [x + 0.05, y + 0.091, z + 0.094 * d],
            [x + 0.042, y + 0.155, z + 0.019 * d],
          ],
          0.017,
          24,
        );
      }
      for (const u of [0.219, 0.365, 0.445, 0.523])
        for (const a of [0.05, 0.135]) disc(alloy, u * s, y + a, z + d * (u > 0.4 ? 0.072 : 0.009), 0.008, 0.009, "z", 6);
      if (d < 0) {
        const fx = s * (j ? 0.704 : 0.752);
        box(black, fx, y + 0.091, z - 0.005, 0.213, 0.105, 0.029, 0.013);
        if (j) {
          disc(lens, fx, y + 0.09, z - 0.026, 0.046, 0.026);
          ring(alloy, fx, y + 0.09, z - 0.043, 0.041, 0.006);
          disc(white, fx, y + 0.09, z - 0.046, 0.025, 0.012);
        } else
          for (let k = -1; k <= 1; k++) {
            disc(lens, fx + k * 0.061, y + 0.09, z - 0.019, 0.028, 0.026, "z", 16);
            disc(white, fx + k * 0.061, y + 0.09, z - 0.033, 0.013, 0.01, "z", 16);
          }
      }
    }
  }
  if (!j) {
    box(black, 0, v.hApp + 0.221, F + 0.205, 1.248, 0.173, 0.203, 0.036);
    for (const s of sides) box(trim, s * (W - 0.094), v.hApp + 0.155, nose + 0.043, 0.14, 0.198, 0.17, 0.022);
    box(j ? steel : alloy, 0, v.hApp - 0.081, F + 0.261, 0.898, 0.036, 0.441, 0.014, 0.496);
    for (let i = -3; i <= 3; i++) box(black, i * 0.107, v.hApp - 0.102, F + 0.253, 0.039, 0.017, 0.278, 0.008, 0.496);
  }
  // Tailgate and the full-size swing-away spare.
  box(paint, 0, (B + v.hDep) / 2, end - 0.023, W * 1.981, B - v.hDep + 0.03, 0.162, 0.069);
  box(paint, 0, (B + v.hDep) / 2, end + 0.046, W * 1.445, B - v.hDep - 0.046, 0.056, 0.027);
  box(black, 0, B - 0.104, end + 0.086, 0.309, 0.057, 0.043, 0.018);
  for (const s of sides) {
    const x = s * (W - 0.105),
      y = B - (j ? 0.176 : 0.159),
      z = end + 0.091;
    const tw = j ? 0.178 : 0.153,
      th = j ? 0.208 : 0.315;
    box(black, x, y, z, tw + 0.046, th + 0.033, 0.136, 0.041);
    box(ruby, x, y, z + 0.064, tw, th, 0.059, 0.027);
    box(trim, x, y, z + 0.09, tw - 0.042, th - 0.053, 0.031, 0.014);
    const p = rr(x, y, tw - 0.027, th - 0.039, 0.037);
    line(
      red,
      [...p, p[0]].map(([a, b]) => [a, b, z + 0.103]),
      0.009,
    );
    box(alloy, x, y, z + 0.108, tw - 0.074, 0.034, 0.009, 0.004);
    for (let i = -1; i <= 1; i++) box(red, x + i * 0.027, y - 0.048, z + 0.107, 0.012, 0.034, 0.009);
    for (const h of [v.hDep + 0.212, B - 0.12]) box(trim, s * 0.517, h, end + 0.086, 0.148, 0.042, 0.037, 0.015);
    box(ruby, s * 0.705, v.hDep + 0.096, Z + 0.002, 0.147, 0.038, 0.015, 0.006);
  }
  box(black, 0, B - 0.018, end + 0.148, 0.398, 0.351, 0.176, 0.037);
  box(trim, 0, B + 0.301, end + 0.133, 0.076, 0.396, 0.079, 0.023);
  box(red, 0, B + 0.492, end + 0.169, 0.211, 0.045, 0.052, 0.018);
  if (j) {
    // Rear plate, frame, fasteners, tailgate seal and release.
    const py = v.hDep + 0.099;
    box(gasket, -0.328, py, Z + 0.048, 0.334, 0.17, 0.027, 0.012);
    box(alloy, -0.328, py, Z + 0.065, 0.303, 0.144, 0.011, 0.005);
    lettering(black, "JL 392", 0.241, 0.071, 0.006, (u, y) => [-0.328 + u, py + y - 0.009, Z + 0.075]);
    lettering(steel, "UTAH", 0.093, 0.019, 0.002, (u, y) => [-0.328 + u, py + y + 0.047, Z + 0.073]);
    for (const d of sides) {
      for (const h of sides) disc(steel, -0.328 + d * 0.132, py + h * 0.055, Z + 0.073, 0.006, 0.008, "z", 8);
      box(gasket, d * 0.581, (B + v.hDep) / 2, end + 0.06, 0.008, B - v.hDep - 0.113, 0.011);
    }
    box(trim, -0.498, 1.164, end + 0.109, 0.134, 0.036, 0.043, 0.013);
  } else {
    box(steel, -0.334, v.hDep + 0.083, Z + 0.017, 0.272, 0.114, 0.017, 0.008);
    lettering(black, j ? "JL 392" : "RAPTOR", 0.239, 0.056, 0.005, (u, y) => [u, v.hDep + 0.083 + y, Z + 0.031]);
  }
  flush(body);
  // Wheel local +X is outboard. One sculpted carcass shared by all five hubs.
  const hw = j ? 0.158 : 0.165;
  const lathe = (m, p) =>
    put(
      m,
      new T.LatheGeometry(
        p.map(([x, y]) => new T.Vector2(y, x)),
        detail ? 144 : 64,
      ).rotateZ(-PI / 2),
    );
  lathe(rubber, [
    [-hw, 0.224],
    [-hw * 1.026, 0.287],
    [-hw, 0.353],
    [-hw * 0.923, r - 0.052],
    [-hw * 0.789, r - 0.024],
    [-hw * 0.488, r - 0.019],
    [0, r - 0.017],
    [hw * 0.488, r - 0.019],
    [hw * 0.778, r - 0.024],
    [hw * 0.939, r - 0.048],
    [hw, r - 0.092],
    [hw * 1.031, 0.301],
    [hw, 0.224],
  ]);
  for (const radius of [0.235, 0.25, 0.356, r - 0.069]) ring(rubber, hw + 0.001, 0, 0, radius, 0.003, "x", 64);
  // Alternating chamfered shoulder blocks, split centre rows, raised side lugs.
  for (let i = 0; i < 42; i++)
    for (const s of sides) {
      const a = ((i + (s === 1 ? 0.47 : 0)) * tau) / 42;
      const center = [
        [-0.049, -0.02],
        [0.011, -0.028],
        [0.052, -0.007],
        [0.043, 0.021],
        [-0.009, 0.016],
        [-0.048, 0.027],
      ];
      const edgeBlock = [
        [-0.041, -0.019],
        [-0.011, -0.03],
        [0.042, -0.023],
        [0.047, 0.018],
        [0.001, 0.026],
        [-0.048, 0.015],
      ];
      for (const [x, y, shape, tilt] of [
        [0.042, r - 0.013, center, 0.033],
        [0.115, r - 0.022, edgeBlock, 0.188],
      ]) {
        const g = polygon(shape, detail ? 0.0205 : 0.023, detail ? 0.00125 : 0)
          .rotateX(-PI / 2)
          .rotateZ(-s * tilt)
          .translate(s * x, y, 0);
        put(rubber, g.rotateX(a + (x > 0.1 ? 0.043 : 0)));
      }
      if (detail) {
        for (const d of [-1, 1])
          put(
            rubber,
            new T.BoxGeometry(0.046, 0.004, 0.0025)
              .rotateY(s * 0.27)
              .translate(s * 0.105, r - 0.012, d * 0.011)
              .rotateX(a + 0.043),
          );
        put(
          rubber,
          new RoundedBoxGeometry(0.021, 0.046, 0.024, 1, 0.004)
            .rotateZ(s * 0.27)
            .translate(s * (hw - 0.003), r - 0.079, 0)
            .rotateX(a + 0.043),
        );
      }
      put(
        rubber,
        new T.BoxGeometry(0.027, 0.049, 0.04)
          .rotateZ(s * 0.334)
          .translate(s * (hw - 0.012), r - 0.057, 0)
          .rotateX(a + 0.043),
      );
    }
  for (const s of sides)
    lettering(trim, s === 1 ? "ALL TERRAIN" : "RUGGED TRAIL", 0.623, 0.041, 0.0042, (u, y) => {
      const a = (s === 1 ? 0 : PI) - u / 0.322;
      return [hw * 1.033, (0.313 + y) * cos(a), (0.313 + y) * sin(a)];
    });
  // Machined lip, ventilated brake rotor and tapered split spokes.
  disc(black, 0, 0, 0, 0.227, hw * 1.44, "x", 48);
  disc(steel, hw * 0.766, 0, 0, 0.174, 0.021, "x", 48);
  for (const a of [0.118, 0.135, 0.152]) ring(alloy, hw * 0.843, 0, 0, a, 0.0013, "x", 48);
  box(j ? gold : ruby, hw * 0.85, 0.008, -0.145, 0.043, 0.132, 0.054, 0.019);
  lathe(rim, [
    [-hw * 0.81, 0.234],
    [hw * 0.917, 0.23],
    [hw * 0.971, 0.214],
    [hw * 0.92, 0.184],
    [hw * 0.798, 0.18],
  ]);
  lathe(gold, [
    [hw * 0.913, 0.23],
    [hw * 1.006, 0.225],
    [hw * 1.018, 0.202],
    [hw * 1.001, 0.194],
    [hw * 0.951, 0.19],
    [hw * 0.883, 0.191],
  ]);
  if (j) {
    // Bright machined edge, bead seat and recessed sidewall ribs.
    ring(alloy, hw * 1.012, 0, 0, 0.225, 0.0028, "x", 64);
    ring(satin, hw * 1.011, 0, 0, 0.198, 0.002, "x", 64);
    if (detail)
      for (let k = 0; k < 136; k++) {
        const a = (k * tau) / 136;
        if (abs(cos(a)) > 0.53) continue;
        put(
          rubber,
          new T.BoxGeometry(0.004, 0.042, 0.003)
            .rotateX(0.33)
            .translate(hw * 1.029, 0.313, 0)
            .rotateX(a),
        );
      }
  }
  const spokes = j ? 8 : 6;
  for (let i = 0; i < spokes; i++) {
    const a = (i * tau) / spokes;
    if (j) {
      const pts = [
        [-0.029, 0.069],
        [-0.038, 0.142],
        [-0.057, 0.192],
        [-0.013, 0.199],
        [0.0, 0.153],
        [0.013, 0.199],
        [0.057, 0.192],
        [0.038, 0.142],
        [0.029, 0.069],
      ];
      put(
        rim,
        polygon(fillet(pts, 0.009, 3), 0.027, 0.003)
          .rotateY(PI / 2)
          .rotateZ(-0.135)
          .translate(hw * 0.778, 0, 0)
          .rotateX(a),
      );
      for (const d of sides)
        put(
          satin,
          polygon(
            [
              [0.022 * d, 0.082],
              [0.029 * d, 0.082],
              [0.048 * d, 0.19],
              [0.039 * d, 0.19],
            ],
            0.003,
          )
            .rotateY(PI / 2)
            .rotateZ(-0.135)
            .translate(hw * 0.885, 0, 0)
            .rotateX(a),
        );
      continue;
    }
    for (const s of sides) {
      const shape = [
        [s * 0.004, 0.061],
        [s * 0.032, 0.061],
        [s * (j ? 0.057 : 0.079), 0.194],
        [s * (j ? 0.03 : 0.05), 0.196],
      ];
      put(
        rim,
        polygon(shape, 0.029, 0.0036)
          .rotateY(PI / 2)
          .rotateZ(-0.142)
          .translate(hw * 0.778, 0, 0)
          .rotateX(a),
      );
    }
    put(rim, new T.BoxGeometry(0.034, 0.065, 0.077).translate(hw * 0.864, 0.08, 0).rotateX(a));
  }
  disc(rim, hw * 0.871, 0, 0, 0.089, 0.047, "x", 32);
  disc(black, hw * 1.015, 0, 0, 0.048, 0.02, "x", 32);
  ring(steel, hw * 1.079, 0, 0, 0.044, 0.004, "x", 28);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    disc(black, hw * 1.014, 0.211 * cos(a), 0.211 * sin(a), 0.008, 0.008, "x", 8);
    disc(alloy, hw * 1.048, 0.211 * cos(a), 0.211 * sin(a), 0.005, 0.007, "x", 6);
  }
  for (let i = 0; i < (j ? 5 : 6); i++) {
    const a = (i * tau) / (j ? 5 : 6);
    disc(black, hw * 1.018, 0.068 * cos(a), 0.068 * sin(a), 0.016, 0.009, "x", 10);
    disc(alloy, hw * 1.079, 0.068 * cos(a), 0.068 * sin(a), 0.011, 0.021, "x", 6);
  }
  if (detail) {
    for (let i = 0; i < 96; i++) {
      const a = (tau * i) / 96;
      put(rubber, new T.BoxGeometry(0.004, 0.016, 0.002).translate(hw * 1.021, 0.265, 0).rotateX(a));
    }
    for (let i = 0; i < 48; i++) {
      const a = (tau * i) / 48;
      disc(black, hw * 0.84, 0.144 * cos(a), 0.144 * sin(a), 0.004, 0.005, "x", 6);
    }
  }
  flush(wheel);
  for (const [i, w] of v.wheels.entries()) {
    const axis = wheel.clone();
    axis.name = ["FL", "FR", "RL", "RR"][i];
    axis.position.set(w.lx, r, w.lz);
    if (w.left) axis.rotation.y = PI;
    root.add(axis);
  }
  const spare = wheel.clone();
  spare.name = "Spare";
  spare.rotation.y = -PI / 2;
  spare.position.set(0, B - 0.012, end + 0.113 + hw);
  body.add(spare);
  return root;
}
export { model };
const tmp = mkdtempSync(tmpdir() + "/rig-");
try {
  for (const rig of RIGS.filter((r) => r.id === "ford-bronco" && process.argv[1] === fileURLToPath(import.meta.url))) {
    const group = model(rig);
    let tri = 0;
    group.traverse((m) => {
      if (m.isMesh) tri += m.geometry.index.count / 3;
    });
    const data = await new GLTFExporter().parseAsync(group, { binary: true });
    console.log(rig.id, tri, "triangles (including instances)", data.byteLength, "bytes before packing");
    writeFileSync(tmp + "/source.glb", Buffer.from(data));
    const dest = fileURLToPath(new URL("../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url));
    execFileSync(process.execPath, [
      fileURLToPath(new URL("./node_modules/gltfpack/cli.js", import.meta.url)),
      "-i",
      tmp + "/source.glb",
      "-o",
      dest,
      "-cc",
      "-ce",
      "ext",
      "-kn",
      "-km",
      "-vpf",
      "-vp",
      "16",
      "-vn",
      "12",
    ]);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
