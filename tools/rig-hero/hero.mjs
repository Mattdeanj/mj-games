// High detail Wrangler 392, Bronco Raptor, Jimny Sierra, Lexus GX and AMG G 63. Local axes: right, up, rear.
// Dimensions are in metres and tyre centres come from the existing suspension.
import { exportLevels } from "./export-levels.mjs";
import { buildSierra } from "./sierra.mjs";
import { panels } from "./panels.mjs";
import { cornerNose } from "./nose.mjs";
import { buildGX } from "./overtrail.mjs";
import { buildG63 } from "./gclass.mjs";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
import { fileURLToPath } from "node:url";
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
  const detail = closeup;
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
    glass.color.set(0x102536);
    glass.opacity = 0.62;
    glass.metalness = 0.12;
    glass.roughness = 0.045;
    tint.opacity = 0.81;
    tint.metalness = 0.22;
    gold.color.set(0xb39155);
    rim.color.set(0x927b58);
    rubber.color.set(0x242524);
  } else {
    paint.color.set(0xf74313);
    paint.metalness = 0.325;
    paint.roughness = 0.224;
    paint.clearcoatRoughness = 0.072;
    trim.color.set(0x272a30);
    trim.roughness = 0.53;
    steel.color.set(0x535659);
    rubber.color.set(0x2b2b2b);
    glass.metalness = 0.22;
    tint.metalness = 0.24;
    glass.opacity = 0.44;
    gold.color.set(0x979797);
    rim.color.set(0x313337);
    orange.emissive.set(0xff8306);
    orange.emissiveIntensity = 3.25;
  }

  const batch = new Map();
  // While set, everything drawn is turned with it. A lamp is drawn facing forward, then toed out with its panel.
  let swivel = null;
  const toe = (x, z, angle) => new T.Matrix4().makeTranslation(x, 0, z).multiply(new T.Matrix4().makeRotationY(angle)).multiply(new T.Matrix4().makeTranslation(-x, 0, -z));
  function put(m, g, x = 0, y = 0, z = 0) {
    g.deleteAttribute("uv");
    g.clearGroups();
    g.translate(x, y, z);
    if (swivel) g.applyMatrix4(swivel);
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
    const g = b ? new RoundedBoxGeometry(w, h, d, detail ? (b > 0.035 ? 4 : !j && b < 0.01 ? 1 : 2) : b > 0.049 ? 2 : 1, b) : new T.BoxGeometry(w, h, d);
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
    0: "10 30 41 45 36 16 05 01 10",
    5: "40 00 03 33 44 45 36 06",
    2: "01 10 30 41 42 06 46",
    3: "00 30 41 42 33 13/33 44 45 36 06",
    6: "40 10 01 05 16 36 45 44 33 03",
    8: "10 30 41 42 33 13 02 01 10/13 04 05 16 36 45 44 33",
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
    return rr(x, y, w, h, w * 0.21);
  }
  const special = { "suzuki-jimny": buildSierra, "lexus-gx": buildGX, "mercedes-g-class": buildG63 }[rig.id];
  if (special)
    return special({
      rig,
      v,
      root,
      body,
      wheel,
      detail,
      paint,
      trim,
      black,
      steel,
      alloy,
      glass,
      tint,
      leather,
      roof,
      lens,
      crystal,
      rim,
      rubber,
      red,
      white,
      orange,
      ruby,
      satin,
      gasket,
      stitch,
      put,
      flush,
      box,
      beam,
      disc,
      ring,
      tube,
      line,
      sheet,
      fillet,
      polygon,
      side,
      front,
      rr,
      lettering,
      punched,
    });
  // Curved panels, for the two noses (panels.mjs draws on `put`; `both` adds the mirror image).
  const { panel } = panels({
    put,
    both(m, g) {
      const c = g.clone().scale(-1, 1, 1);
      for (const k of ["position", "normal"]) {
        const a = c.attributes[k].array;
        for (let i = 0; i < a.length; i += 9) for (let n = 3; n < 6; n++) [a[i + n], a[i + n + 3]] = [a[i + n + 3], a[i + n]];
      }
      put(m, g);
      put(m, c);
    },
  });
  const ahead = { two: false, out: [0, 0, -1], rs: detail ? 3 : 1 },
    eachSide = { two: true, out: [0.6, 0, -0.8], rs: detail ? 3 : 1 };
  const round = (x, y, rad, n = detail ? 72 : 40) => seq(n, (i) => [x + rad * cos((i * tau) / n), y + rad * sin((i * tau) / n)]);
  function raptorFace() {
    // One black panel, corner to corner, that bows with the nose and turns into the wings at its ends. It sits under
    // the bonnet's leading edge, with the lamps let into it.
    const h = H - 0.213,
      face = nose - 0.074,
      half = snout.along(nose + 0.05, h);
    panel(trim, rr(0, h, half * 2, 0.362, 0.088), snout.wrap, {
      ...ahead,
      holes: [rr(0, h, half * 2 - 0.074, 0.3, 0.066)],
      lift: 0.024,
      th: 0.06,
      r: 0.009,
      step: 0.04,
    });
    panel(black, rr(0, h, half * 2 - 0.02, 0.35, 0.08), snout.wrap, { ...ahead, lift: 0.004, th: 0, r: 0 });
    // Painted chin and recessed opening beneath the lower grille surround.
    panel(paint, rr(0, h - 0.199, half * 2 - 0.03, 0.078, 0.036), snout.wrap, { ...ahead, lift: 0.017, th: 0.046, r: 0.009 });
    panel(gasket, fillet([[-0.55, h-0.174], [-0.484, h-0.142], [0.484, h-0.142], [0.55, h-0.174]], 0.008), snout.wrap,
      { ...ahead, lift: 0.029, th: 0.018, r: 0 });
    // Adjacent columns step half a cell. Each shared edge is drawn once.
    for (let row = -3; row <= 3; row++) {
      for (let k = -7; k <= 7; k++) {
        const x = 0.084 * k, y = h + (row + (k % 2) * 0.5) * 0.041;
        if (abs(y - h) > 0.131) continue;
        const pts = [[-0.056, 0], [-0.028, 0.0205], [0.028, 0.0205], [0.056, 0], [0.028, -0.0205], [-0.028, -0.0205]];
        for (const i of [0, 1, 2]) {
          const [u, v] = pts[i], [a, b] = pts[i + 1];
          const cx = x + (u + a) / 2, cy = y + (v + b) / 2;
          box(trim, cx, cy, snout.at(cx, cy, 0.012)[2], Math.hypot(a - u, b - v) + 0.002, 0.004, 0.018, 0, 0, 0, Math.atan2(b - v, a - u));
        }
      }
    }
    // Raised slab letters, with open counters in O, R and D.
    const place = (pts) => pts.map(([x, y]) => [x * 0.838, y * 0.755 + h]);
    const glyph = (points, holes = []) =>
      panel(steel, place(points), snout.wrap, { ...ahead, holes: holes.map(place), lift: 0.046, th: 0.05, r: 0.004, gu: 0.1, gv: 1 });
    const letter = (cx, pts) => pts.map(([x, y]) => [-cx - x, y]);
    glyph(
      letter(-0.399, [
        [-0.108, -0.074],
        [-0.108, 0.074],
        [0.108, 0.074],
        [0.108, 0.036],
        [-0.049, 0.036],
        [-0.049, 0.014],
        [0.064, 0.014],
        [0.064, -0.018],
        [-0.049, -0.018],
        [-0.049, -0.074],
      ]),
    );
    glyph(rr(0.138, 0, 0.242, 0.148, 0.021), [rr(0.138, 0, 0.146, 0.069, 0.014)]);
    glyph(
      letter(0.134, [
        [-0.112, -0.074],
        [-0.112, 0.074],
        [0.08, 0.074],
        [0.111, 0.05],
        [0.111, -0.002],
        [0.069, -0.023],
        [0.118, -0.074],
        [0.044, -0.074],
        [0.004, -0.025],
        [-0.055, -0.025],
        [-0.055, -0.074],
      ]),
      [rr(-0.131, 0.024, 0.108, 0.034, 0.009)],
    );
    glyph(
      letter(0.403, [
        [-0.11, -0.074],
        [-0.11, 0.074],
        [0.06, 0.074],
        [0.113, 0.04],
        [0.113, -0.04],
        [0.06, -0.074],
      ]),
      [rr(-0.399, 0, 0.112, 0.068, 0.013)],
    );
    panel(trim, fillet([[-0.294, h+0.153], [0.294, h+0.153], [0.253, h+0.108], [-0.253, h+0.108]], 0.009), snout.wrap,
      { ...ahead, lift: 0.036, th: 0.025, r: 0 });
    for (const i of [-1, 0, 1]) {
      const z = snout.at(0.182 * i, h, 0.036)[2];
      box(gasket, 0.182 * i, h + 0.127, z, 0.086, 0.034, 0.03, 0.009);
      box(orange, 0.182 * i, h + 0.127, z - 0.019, 0.045, 0.015, 0.01, 0.004);
    }
    // side markers, on the panel's ends where it turns the corner
    panel(orange, rr(half - 0.0185, h + 0.03, 0.013, 0.1, 0.005), snout.wrap, { ...eachSide, lift: 0.028, th: 0.01, r: 0.002 });
    for (const s of sides) {
      const x = s * 0.701,
        z = snout.at(x, h)[2];
      swivel = toe(x, z, -s * 0.13);
      disc(gasket, x, h, z + 0.035, 0.142, 0.09, "z", 64);
      disc(black, x, h, z - 0.008, 0.127, 0.023, "z", 64);
      ring(satin, x, h, z - 0.018, 0.124, 0.006, "z", 56);
      ring(orange, x, h, z - 0.036, 0.11, 0.006, "z", 64);
      for (const dir of sides) {
        const y = h + dir * 0.053;
        disc(steel, x, y, z - 0.015, 0.044, 0.022);
        if (detail) for (let k = -4; k <= 4; k++)
          box(satin, x + k * 0.015, y, z - 0.024, 0.003, 0.074 - abs(k)*0.009, 0.005);
        ring(alloy, x, y, z - 0.028, 0.031, 0.004);
        put(lens, new T.SphereGeometry(0.025, 24, 12).scale(1, 1, 0.54), x, y, z - 0.029);
        box(alloy, x, y + 0.005, z - 0.043, 0.023, 0.005, 0.003);
      }
      put(crystal, new T.SphereGeometry(0.133, 48, 16).scale(1, 1, 0.2), x, h, z - 0.019);
      // The bar reaches in to the lettering and crosses the outboard projector.
      const bx = x - s * 0.082;
      box(gasket, bx, h, z - 0.048, 0.343, 0.067, 0.039, 0.011);
      box(satin, bx, h, z - 0.067, 0.326, 0.043, 0.009, 0.004);
      box(orange, bx, h, z - 0.074, 0.317, 0.024, 0.009, 0.004);
      if (detail) for (let i = -14; i <= 14; i++)
        box(crystal, bx + i * 0.011, h, z - 0.079, 0.002, 0.022, 0.002);
      swivel = null;
      // Hood trail sights have an open centre.
      punched(
        gasket,
        rr(nose + 0.28, H + 0.01, 0.236, 0.062, 0.02),
        [rr(nose + 0.274, H + 0.01, 0.133, 0.028, 0.011)],
        0.032,
        0.004,
        (g) => g.rotateY(-PI / 2).translate(s * 0.82, 0, 0),
      );
      for (const d of sides) disc(satin, s * 0.82, H + 0.043, nose + 0.28 + d * 0.091, 0.009, 0.006, "y", 8);
    }
    disc(gasket, 0, h, face - 0.029, 0.027, 0.037);
    disc(lens, 0, h, face - 0.05, 0.017, 0.01);
  }

  function raptorFlare(s, a) {
    const frontAxle = a === A,
      outer = rig.w / 2;
    const curve = new T.CatmullRomCurve3(
      (frontAxle
        ? [
            [nose + 0.052, 0.868],
            [a - 0.525, 0.897],
            [a - 0.36, 1.041],
            [a - 0.21, 1.071],
            [a + 0.231, 1.063],
            [a + 0.448, 0.97],
            [a + 0.55, 0.811],
            [a + 0.658, sill + 0.018],
          ]
        : [
            [a - 0.644, sill + 0.018],
            [a - 0.524, 0.844],
            [a - 0.386, 1.011],
            [a - 0.2, 1.069],
            [a + 0.28, 1.067],
            [a + 0.474, 0.967],
            [a + 0.588, 0.828],
            [a + 0.666, v.hDep + 0.064],
          ]
      ).map(([z, y]) => vec(0, y, z)),
    );
    // Sweep an undercut lip and an arched crown outwards from the tub.
    const n = detail ? 88 : 36;
    const frames = seq(n + 1, (i) => [curve.getPointAt(i / n), curve.getTangentAt(i / n)]);
    const section = (i, x, h) => {
      const [p, t] = frames[i],
        taper = (frontAxle && i < n / 2 ? 0.167 : 0.042) * pow(abs((2 * i) / n - 1), 4);
      return [s * (x - taper), p.y + t.z * h, p.z - t.y * h];
    };
    // Enclose the back of the arch where the body turns toward the bumper.
    if (frontAxle) {
      side(
        black,
        fillet(
          [
            [nose - 0.011, 0.716],
            [nose + 0.015, 0.92],
            [a - 0.371, 1.084],
            [a - 0.326, 0.979],
            [a - 0.492, 0.744],
          ],
          0.024,
        ),
        s * 0.863,
        0.109,
        0.008,
      );
      box(trim, s * 0.92, 0.778, nose + 0.044, 0.116, 0.161, 0.119, 0.022);
    }
    const inner = frontAxle ? 0.816 : 0.847;
    const sweep = (mat, profile) => sheet(mat, n, profile.length - 1, (_, __, i, k) => section(i, ...profile[k]), s < 0);
    sweep(trim, [
      [inner, 0.103],
      [inner + 0.062, 0.132],
      [inner + 0.087, 0.134],
      [outer - 0.116, 0.124],
      [outer - 0.074, 0.095],
      [outer - 0.039, 0.078],
      [outer - 0.018, 0.069],
      [outer - 0.008, 0.059],
      [outer - 0.005, 0.017],
      [outer - 0.012, -0.002],
    ]);
    sweep(gasket, [
      [outer - 0.015, 0.021],
      [outer - 0.003, 0.023],
      [outer, 0.009],
      [outer - 0.005, -0.011],
      [outer - 0.022, -0.022],
      [inner, -0.028],
      [inner - 0.113, -0.028],
      [inner - 0.113, 0.09],
      [inner, 0.103],
    ]);
    for (const i of [0, n])
      sheet(trim, 1, 1, (_, __, u, v) => section(i, u ? outer - 0.009 : inner, v ? 0.096 : -0.018), (s === 1) !== (i === n));
    for (const k of [0.09, 0.215, 0.34, 0.5, 0.66, 0.8, 0.92]) {
      const [x, y, z] = section(Math.round(n * k), outer - 0.004, 0.048);
      disc(gasket, x, y, z, 0.009, 0.008, "x", 12);
      disc(satin, x + s * 0.005, y, z, 0.005, 0.007, "x", 6);
    }
    const [mx, my, mz] = section(Math.round(n * (frontAxle ? 0.22 : 0.76)), outer - 0.004, 0.042);
    box(gasket, mx, my, mz, 0.012, 0.024, 0.079, 0.005);
    box(frontAxle ? orange : ruby, mx+s*0.006, my, mz, 0.006, 0.012, 0.061, 0.002);
  }

  function raptorBody() {
    for (const s of sides) {
      // Body-coloured louvres behind the front arch, over the dark duct.
      const z = ws - 0.17;

      for (let k=0; k<4; k++) {
        const p=z-0.219+k*0.063, y=1.208;
        const px=s*(skin(y, p)+0.012);
        side(gasket, [[p-0.027, y-0.014], [p+0.018, y+0.012], [p+0.021, y-0.014]], px, 0.009, 0.001);
        box(paint, px, y+0.018, p-0.004, 0.032, 0.016, 0.063, 0.007, -0.38);
      }
      // Quarter graphic follows the shoulder rather than floating on a flat decal.
      const graphic = (u, y) => [s * (skin(y, u) + 0.004), y, u];
      for (const [u, v, mat] of [
        [last + 0.055, last + 0.106, satin],
        [last + 0.128, last + 0.161, trim],
        [last + 0.175, end - 0.067, gasket],
      ]) {
        sheet(mat, 22, 5, (q, t) => graphic(mix(u, v, q) - 0.049 * t, 1.217 + 0.086 * t), s > 0);
      }
      lettering(alloy, "RAPTOR", 0.414, 0.046, 0.005, (u, y) =>
        graphic(end - 0.359 - s * u, 1.259 + y).map((val, i) => (i ? val : val + s * 0.006)),
      );
      for (const [h, length, m] of [[0.65, 0.347, gasket], [0.736, 0.248, trim], [0.823, 0.195, satin], [0.946, 0.097, steel]]) {
        sheet(m, 12, 4, (u, t) => graphic(0.815-length*u+0.057*t+(h-0.65)*0.37, h+0.068*t), s<0);
      }
      // Tubular rock rails with bolt-on step pads.
      beam(trim, [s * 0.991, sill - 0.009, -0.795], [s * 0.991, sill - 0.009, 0.801], 0.034, 16);
      for (const k of [-0.57, 0.36]) {
        box(steel, s * 0.958, sill + 0.017, k + 0.119, 0.161, 0.038, 0.649, 0.018);
        for (let l = 0; l < 12; l++) box(gasket, s * 0.982, sill + 0.038, k - 0.136 + l * 0.047, 0.094, 0.006, 0.022);
      }
      for (const k of [-0.739, 0.033, 0.748]) beam(steel, [s * 0.781, sill - 0.011, k], [s * 0.988, sill - 0.011, k], 0.026, 12);
      // Wing protector, fender fasteners and side reflectors.
      box(trim, s * 0.921, v.hApp + 0.12, F + 0.119, 0.132, 0.125, 0.177, 0.026);
      for (const i of [-1, 1]) disc(alloy, s * 0.923, v.hApp + 0.119 + i * 0.033, F + 0.026, 0.008, 0.011, "z", 6);
      box(black, s * 0.979, v.hDep + 0.089, Z - 0.158, 0.072, 0.093, 0.154, 0.018);
      box(ruby, s * 1.015, v.hDep + 0.098, Z - 0.164, 0.007, 0.028, 0.111, 0.003);
      // Rear exhaust tips, number plate illumination and hatch hinges.
      tube(
        steel,
        [
          [s * 0.322, 0.456, 0.416],
          [s * 0.349, 0.468, D - 0.387],
          [s * 0.375, 0.624, D],
          [s * 0.426, 0.583, D + 0.36],
          [s * 0.541, v.hDep - 0.056, Z - 0.204],
        ],
        0.045,
      );
      disc(satin, s * 0.541, v.hDep - 0.067, Z - 0.132, 0.056, 0.199);
      disc(black, s * 0.541, v.hDep - 0.067, Z - 0.031, 0.049, 0.009);
      // Contrast stitching and the cross-braced roof structure.
      for (const zz of [ws + 0.789, ws + 1.634])
        for (const d of sides)
          tube(
            stitch,
            [
              [s * 0.376 + d * 0.154, B - 0.278, zz - 0.14],
              [s * 0.376 + d * 0.151, B - 0.064, zz - 0.13],
              [s * 0.376 + d * 0.145, B + 0.12, zz - 0.094],
            ],
            0.0025,
            12,
          );
      beam(black, [s * 0.678, R - 0.122, ws + 0.356], [s * 0.678, R - 0.122, end - 0.12], 0.051, 16);
      beam(trim, [s * 0.656, R - 0.136, split + 0.05], [-s * 0.654, R - 0.136, last + 0.13], 0.032, 12);
    }
    box(gasket, 0, B + 0.177, end + 0.156, 0.113, 0.603, 0.063, 0.023);
    disc(black, 0, B - 0.012, end + 0.474, 0.036, 0.082);
    disc(lens, 0, B - 0.012, end + 0.516, 0.017, 0.011);
  }

  function wranglerFace() {
    // Seven pierced intakes and two round lamp wells in one stamping. It bows in plan, leans back, rolls over at the top
    // to meet the bonnet and turns round to the wings at its sides.
    const y = H - 0.167,
      low = H - 0.452,
      top = (u) => H - 0.042 + crest(u) + (0.036 * PI) / 2,
      side = (v) => snout.along(front0 - 0.007, min(v, H - 0.042));
    const right = [
      [side(low) - 0.075, low],
      [side(low) - 0.036, low + 0.011],
      [side(low) - 0.011, low + 0.036],
      ...[0.075, 0.15, 0.24, 0.32, 0.4].map((d) => [side(low + d), low + d]),
    ];
    const uTop = side(H);
    const shell = [
      ...right,
      ...seq(17, (i) => uTop * (1 - i / 8)).map((u) => [u, top(u)]),
      ...right.map(([u, v]) => [-u, v]).reverse(),
    ];
    const pitch = 0.115,
      openings = seq(7, (i) => slot((i - 3) * pitch, y - 0.053, 0.086, 0.35));
    const lights = sides.map((s) => round(s * 0.528, y, 0.121));
    // Sample the tight roll above the lamps separately to keep the paint highlight continuous.
    const rows = [...seq(11, (i) => low + i * 0.038), ...seq(13, (i) => H - 0.07 + i * 0.008)];
    panel(paint, shell, snout.wrap, { ...ahead, out: [0, 0.3, -1], holes: [...openings, ...lights], th: 0.05, r: 0.006, gu: detail ? 0.035 : 0.06, gv: rows });
    tube(gasket, seq(65, (i) => {
      const u = (i / 32 - 1) * uTop;
      return snout.at(u, H - 0.036 + crest(u), 0.001);
    }), 0.004, 72);
    panel(black, [[-0.59, low + 0.07], [0.59, low + 0.07], [0.59, H - 0.05], [-0.59, H - 0.05]], snout.wrap, { ...ahead, lift: -0.029, th: 0, r: 0, gu: 0.1, gv: 1 });
    for (let i = -3; i <= 3; i++) {
      const x = i * pitch;
      panel(trim, slot(x, y - 0.053, 0.089, 0.353), snout.wrap, { ...ahead, holes: [slot(x, y - 0.053, 0.077, 0.33)], lift: 0.0035, th: 0.03, r: 0.002, gu: 1, gv: 0.1 });
      // Staggered hex cells share their walls. Clip the ends under the slot surround.
      const step = detail ? 0.024 : 0.031;
      for (let row = -8; row <= 8; row++) {
        const h = y - 0.053 + row * step * 0.866;
        if (abs(h - y + 0.053) > 0.171) continue;
        for (let col = -2; col <= 2; col++) {
          const u = (col + (row % 2) * 0.5) * step;
          if (abs(u) > 0.046) continue;
          const stalk = step / Math.sqrt(3);
          const pt = (dx, dy) => snout.at(x + u + dx, h + dy * stalk, -0.014);
          line(steel, [pt(-step / 2, 0.5), pt(0, 1), pt(step / 2, 0.5), pt(step / 2, -0.5)], 0.0019, 3);
        }
      }
    }
    for (const s of sides) {
      const x = s * 0.528,
        b = snout.at(x, y)[2] + 0.017;
      swivel = toe(x, b, -s * 0.1);
      disc(black, x, y, b + 0.02, 0.119, 0.07, "z", 64);
      ring(gasket, x, y, b - 0.013, 0.111, 0.0095, "z", 64);
      ring(satin, x, y, b - 0.016, 0.1, 0.0045, "z", 60);
      disc(lens, x, y, b - 0.015, 0.098, 0.017, "z", 56);
      // The two banks of fluted reflectors flank a dark projector behind a clear cover.
      for (const d of sides) {
        for (let k = -2; k <= 2; k++) {
          const dx = k * 0.026;
          const height = Math.sqrt(0.079 ** 2 - dx ** 2) - 0.036;
          sheet(alloy, detail ? 8 : 4, 3, (u, t) => [
            x + dx + (u - 0.5) * 0.024,
            y + d * (0.033 + height * t),
            b - 0.025 - 0.009 * ((2 * u - 1) ** 2 + t * t),
          ], d > 0);
          if (detail) box(white, x + dx, y + d * 0.041, b - 0.036, 0.009, 0.006, 0.003);
        }
        box(alloy, x, y + d * 0.029, b - 0.039, 0.15, 0.008, 0.009, 0.003);
      }
      box(gasket, x, y, b - 0.03, 0.166, 0.049, 0.021, 0.01);
      put(lens, new T.SphereGeometry(0.023, 24, 12).scale(2.15, 1, 0.56), x, y, b - 0.039);
      box(satin, x, y + 0.01, b - 0.05, 0.062, 0.004, 0.003);
      ring(white, x, y, b - 0.036, 0.091, 0.007, "z", 64);
      put(crystal, new T.SphereGeometry(0.103, 40, 16).scale(1, 1, 0.29), x, y, b - 0.025);
      swivel = null;
      // Combined repeater and running lamp below the painted flare.
      box(gasket, s * 0.818, 0.994, nose + 0.021, 0.294, 0.126, 0.226, 0.025);
      box(lens, s * 0.824, 1.011, nose - 0.084, 0.257, 0.065, 0.037, 0.012);
      box(white, s * 0.81, 1.026, nose - 0.105, 0.22, 0.029, 0.009, 0.004);
      box(orange, s * 0.942, 1.009, nose - 0.101, 0.021, 0.051, 0.016, 0.006);
      box(orange, s * 0.96, 1.009, nose - 0.046, 0.012, 0.046, 0.095, 0.005);
      for (let i = 0; i < 12; i++) box(satin, s * (0.714 + i * 0.018), 0.995, nose - 0.104, 0.009, 0.018, 0.003);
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
      const pocket = fillet([[0.47, 0.049], [0.753, 0.062], [0.859, 0.118], [0.86, 0.185],
        [0.47, 0.185]].map(([u, h]) => [s * u, base + h]), 0.036);
      front(gasket, pocket, F + 0.032, 0.019, 0.006);
      const fx = s * 0.615, fy = base + 0.119;
      front(trim, rr(fx, fy, 0.226, 0.113, 0.041), F + 0.013, 0.026, 0.005);
      disc(lens, fx, fy, F - 0.004, 0.054, 0.021);
      ring(alloy, fx, fy, F - 0.016, 0.048, 0.005);
      disc(white, fx, fy, F - 0.017, 0.036, 0.009);
      put(crystal, new T.SphereGeometry(0.045, 24, 10).scale(1, 1, 0.32), fx, fy, F - 0.016);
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
          [xx, base + 0.293, F + 0.042],
          [xx, base + 0.293, F + 0.013],
          [xx, base + 0.241, F + 0.006],
        ],
        0.018,
      );
      box(gasket, xx, base + 0.209, F + 0.109, 0.102, 0.033, 0.128, 0.013);
      box(trim, s * 0.788, base + 0.19, nose + 0.04, 0.215, 0.19, 0.217, 0.037);
    }
    // Flush cover between the lamp pods.
    front(steel, rr(0, base + 0.102, 0.476, 0.121, 0.042), F - 0.029, 0.021, 0.008);
    box(black, 0, base + 0.229, nose + 0.05, 1.04, 0.137, 0.158, 0.026);
    box(steel, 0, base - 0.066, F + 0.284, 0.951, 0.037, 0.418, 0.014, 0.474);
    for (let i = -3; i <= 3; i++) box(gasket, i * 0.112, base - 0.085, F + 0.274, 0.039, 0.017, 0.284, 0.008, 0.474);
  }
  // Sweep a bulbous painted section over two tangent bends. The underside
  // is matte black with a narrower outer lip and individual retaining rivets.
  function wranglerArch(s, a) {
    const frontAxle = a === A,
      outer = rig.w / 2,
      inner = frontAxle ? 0.671 : 0.739;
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
      [inner - (frontAxle ? 0.012 : 0.111), -0.027],
      [inner - (frontAxle ? 0.012 : 0.116), 0.085],
      [inner, 0.088],
    ]);
    for (const u of [0, 1]) {
      const a = section(u, inner, -0.011),
        b = section(u, outer, -0.011),
        c = section(u, outer, 0.086),
        d = section(u, inner, 0.086);
      sheet(trim, 1, 1, (_, __, i, k) => [a, b, d, c][i + 2 * k], (s === 1) !== (u === 1));
      if (frontAxle && u === 0) {
        front(paint, fillet([[0.672, 1.044], [0.676, 1.116], [0.875, 1.118],
          [0.939, 1.095], [0.957, 1.044]].map(([x, y]) => [s * x, y]), 0.033), nose - 0.038, 0.093, 0.009);
        box(gasket, s * 0.69, 0.913, nose + 0.067, 0.091, 0.258, 0.181, 0.022);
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
    top = ws + (j ? 0.289 : 0.253),
    edge = W - (j ? 0.079 : 0.115),
    belt = B - 0.049,
    upper = R - 0.107;
  const hoodWidth = j ? 0.66 : 0.854;
  // The nose turns into the wings. The Bronco's bodywork does it itself; the Wrangler's grille is a panel of its own,
  // leaning back and rolled over at the top, that the body and the bonnet butt up against.
  const crest = (u) => 0.02 * (1 - min(1, abs(u) / 0.66) ** 2);
  const snout = j
    ? cornerNose({
        width: (y) => 0.675 - 0.065 * T.MathUtils.smoothstep(H - 0.184 - y, 0, 0.296),
        start: (y) => nose - 0.062 + 0.11 * (y - H + 0.19) + 0.2 * max(0, y - H + 0.07),
        turn: 0.15,
        square: 4.2,
        refWidth: 0.675,
        roll: [(u) => H - 0.042 + crest(u), 0.036],
      })
    : cornerNose({ width: (y, z) => straight(y, z), start: () => nose - 0.05, turn: 0.17, square: 5, refWidth: 0.875 });
  const front0 = j ? nose + 0.094 : nose + 0.121; // where the straight bodywork begins
  const leftDoor = ws + 0.135,
    split = leftDoor + (j ? 0.96 : 0.971),
    last = split + (j ? 0.798 : 0.815);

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
  const skin = (y, z) => straight(y, z) * (j ? 1 : snout.corner((z - nose + 0.05) / 0.17));
  function straight(y, z) {
    const f = (y - sill) / (B - sill);
    const stamp = j
      ? 0.031 * sin(PI * f) - 0.023 * pow(1 - f, 4)
      : 0.024 * sin(PI * f) - 0.035 * pow(1 - f, 4) + 0.016 * Math.exp(-pow((f - 0.858) * 16, 2));
    const neck = j ? 0.138 : 0.029;
    const gap = Math.min(...[leftDoor, split, last].map((a) => abs(z - a)));
    const recessed =
      0.009 * (1 - T.MathUtils.smoothstep(gap, 0.003, 0.019)) + 0.012 * (1 - T.MathUtils.smoothstep(y - sill, 0.028, 0.071));
    // Give each door an independent crown, a waist crease and a shallow handle cup.
    const crown = 0.0085 * sin(PI * T.MathUtils.clamp(f, 0, 1)) * T.MathUtils.smoothstep(gap, 0, 0.39);
    const cup =
      0.013 * Math.exp(-pow((y - B + 0.129) * 17, 2) - pow(Math.min(abs(z - split + 0.156), abs(z - last + 0.156)) * 9, 2));
    const beltPress = j
      ? crown - cup + 0.013 * Math.exp(-pow((y - B + 0.069) * 30, 2)) - 0.009 * Math.exp(-pow((y - sill - 0.13) * 19, 2))
      : crown - cup + 0.012 * Math.exp(-pow((y - B + 0.066) * 35, 2)) - 0.009 * Math.exp(-pow((y - sill - 0.128) * 28, 2));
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
    if (z < nose) return frontCut[0][1];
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
      ...seq(88, (i) => mix(nose, end, i / 88)),
      ...[leftDoor, split, last].flatMap((a) => [-0.026, -0.016, -0.008, -0.004, 0, 0.004, 0.008, 0.016, 0.026].map((u) => a + u)),
      ...(j ? [front0] : [0.02, 0.05, 0.1, 0.16, 0.24, 0.34, 0.46, 0.6, 0.8, 1].map((t) => nose - 0.05 + 0.17 * t)),
    ]),
  )
    .filter((z) => !j || z >= front0)
    .sort((a, b) => a - b);
  const shoulder = (z) => mix(H - 0.049, belt + 0.018, T.MathUtils.smoothstep(z, nose, ws));
  for (const s of sides) {
    sheet(
      paint,
      path.length - 1,
      detail ? 43 : 27,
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
        return [s * (skin(y, z) - 0.051 * (1 - cos((t * PI) / 2))), y + 0.041 * (j ? 1 : T.MathUtils.smoothstep(z, front0 - 0.05, front0 + 0.03)) * sin((t * PI) / 2), z];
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
      else raptorFlare(s, a);
      liner();
      if (a === D) {
        box(trim, s * (W + 0.005), v.hDep + 0.088, end - 0.053, j ? 0.232 : 0.293, 0.155, j ? 0.46 : 0.349, 0.031);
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
  }
  for (const s of sides) box(trim, s * 0.486, sill + 0.064, 0.021, 0.126, 0.129, 3.936, 0.016);
  // Hood, recessed cowl and raised central induction duct.
  if (j) wranglerExtras();
  else raptorBody();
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
    return H - 0.006 + 0.059 * t - 0.037 * u * u + 0.031 * (1 - T.MathUtils.smoothstep(u, 0.49 + t * 0.06, 0.67 + t * 0.05)) + 0.014 * Math.exp(-pow((u - 0.89) * 14, 2)) + 0.009 * sin(t * PI);
  }
  const hoodHalf = (z) => hoodWidth + (0.042 * (z - hoodStart)) / (hoodZ - hoodStart);
  // The bonnet, in one sheet: its leading edge follows the nose round, and each column runs back from a point of that edge.
  {
    const level = H - 0.06,
      reach = snout.along(front0, level),
      inset = [j ? 0.063 : 0.03, snout.wrap(reach, level)[0] - hoodHalf(front0)];
    // Columns run straight ahead over the flat of the bonnet, along its pressed lines, and fan out only at the corners.
    const flat = 0.74,
      half = hoodHalf(front0),
      columns = detail ? 90 : 56,
      rows = detail ? 56 : 36,
      lead = detail ? 16 : 8;
    const lip = (f) => {
      const a = abs(f),
        u = a < flat ? a * half : mix(flat * half, reach, (a - flat) / (1 - flat)),
        p = snout.at(u, level, -mix(...inset, T.MathUtils.smoothstep(a, flat, 1))),
        n = snout.out(u, level),
        m = Math.sign(f) || 0;
      return { x: m * p[0], z: p[2], n: [m * n[0], n[2]] };
    };
    sheet(
      paint,
      columns,
      lead + rows,
      (u, v) => {
        const f = 2 * u - 1,
          row = v * (lead + rows),
          t = row / lead;
        if (row > lead) {
          const z = mix(front0, hoodZ, (row - lead) / rows),
            x = f * hoodHalf(z);
          return [x, hoodY(x, z), z];
        }
        const p = lip(f),
          x = mix(p.x, f * hoodHalf(front0), t),
          z = mix(p.z, front0, t);
        return [x, hoodY(x, z), z];
      },
      true,
    );
    sheet(
      paint,
      columns,
      7,
      (u, t) => {
        const p = lip(2 * u - 1),
          d = 0.021 * sin((t * PI) / 2);
        return [p.x + p.n[0] * d, mix(hoodY(p.x, p.z), shoulder(max(nose, p.z)) - 0.055, 1 - cos((t * PI) / 2)), p.z + p.n[1] * d];
      },
      false,
    );
  }
  box(black, 0, H - 0.079, hoodZ - 0.566, hoodWidth * 1.82, 0.092, 1.43, 0.043);
  box(paint, 0, B - 0.019, ws + 0.007, W * 1.953, 0.107, 0.238, 0.048);
  for (const s of sides) {
    sheet(
      paint,
      25,
      7,
      (t, u) => {
        const z = mix(front0, hoodZ, t),
          x = hoodHalf(z);
        return [s * (x + 0.021 * sin((PI * u) / 2)), mix(hoodY(x, z), shoulder(z) - 0.055, 1 - cos((u * PI) / 2)), z];
      },
      s < 0,
    );
    tube(
      black,
      seq(8, (i) => {
        const t = i / 7,
          z = mix(front0, hoodZ, t);
        return [s * (hoodHalf(z) + 0.018), shoulder(z) + 0.004, z];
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
      lettering(gold, "RUBICON", 0.56, 0.047, 0.0076, mark);
      lettering(black, "RUBICON", 0.56, 0.047, 0.005, (u, y) => {
        const p = mark(u, y);
        p[0] += s * 0.006;
        return p;
      });
    }
  }
  const scoop = hoodStart + (j ? 0.194 : 0.568),
    scoopLen = hoodZ - scoop - 0.092;
  if (j) {
    // 392 ram-air inlet. Each station runs from the centre of the crown,
    // around one cheek and back along the floor. The paint rolls through
    // the leading edge into a separate recessed rubber duct.
    const stations = detail ? 52 : 24;
    const profile = (w, topY, bottomY, depth) => {
      const h = topY - bottomY;
      return new T.CatmullRomCurve3([
        [0, topY], [w * 0.54, topY], [w - 0.049, topY - 0.002],
        [w - 0.021, topY - 0.005], [w - 0.006, topY - 0.012],
        [w, topY - h * 0.36], [w - 0.009, bottomY + h * 0.25],
        [w - 0.022, bottomY + 0.005], [w - 0.05, bottomY + 0.001],
        [w * 0.51, bottomY], [0, bottomY],
      ].map(([x, y]) => vec(x, H + y, scoop + depth + 0.014 * (x / w) ** 2)));
    };
    const rimRows = [
      profile(0.254, 0.1133, 0.016, 0.036),
      profile(0.251, 0.112, 0.016, 0.015),
      profile(0.248, 0.111, 0.018, 0.002),
      profile(0.241, 0.108, 0.022, -0.008),
      profile(0.233, 0.103, 0.028, -0.012),
      profile(0.226, 0.098, 0.033, -0.011),
      profile(0.222, 0.095, 0.036, -0.006),
      profile(0.22, 0.093, 0.038, 0.003),
    ];
    const throat = [rimRows.at(-1), profile(0.217, 0.091, 0.04, 0.008),
      profile(0.216, 0.09, 0.041, 0.016), profile(0.207, 0.087, 0.045, 0.133)];
    for (const s of sides) {
      const sweep = (material, rows) => sheet(material, stations, rows.length - 1, (u, t, i, k) => {
        const p = rows[k].getPoint(u);
        return [s * p.x, p.y, p.z];
      }, s < 0);
      sweep(paint, rimRows);
      sweep(gasket, throat);
      // Fan the shoulders into the hood, with a tangent runout at the cowl.
      const bonnet = (u, t) => {
        const p = rimRows[0].getPoint(u * 0.71);
        const flare = T.MathUtils.smoothstep(u, 0.54, 1);
        const x = p.x + 0.03 * u * t + 0.064 * flare * (1 - Math.exp(-t * 10));
        const z = mix(p.z, scoop + scoopLen, t);
        const lift = p.y - hoodY(p.x, p.z);
        const settle = T.MathUtils.smoothstep(t, 0.09, 1);
        return [s * x, hoodY(x, z) + mix(lift, -0.003, settle), z];
      };
      sheet(paint, detail ? 48 : 24, detail ? 42 : 18, bonnet, s > 0);
      lettering(gold, "392", 0.112, 0.03, 0.0032, (u, y) => {
        const [x, h, z] = bonnet(0.685 - (y + 0.015) * 5.5, 0.185 - s * u / scoopLen);
        return [x + s * 0.002, h + 0.002, z];
      });
      // Two narrow, round-nosed vanes divide the opening into three passages.
      box(trim, s * 0.094, H + 0.066, scoop + 0.066, 0.009, 0.053, 0.105, 0.004);
      box(satin, s * 0.094, H + 0.066, scoop + 0.013, 0.003, 0.046, 0.002);
    }
    box(black, 0, H + 0.065, scoop + 0.146, 0.426, 0.068, 0.018);
    for (let i = 0; i < 4; i++)
      box(gasket, 0, H + 0.049 + i * 0.011, scoop + 0.113, 0.396, 0.002, 0.012, 0, -0.14);
  } else {
    const crown = (u, t) => {
      const x = (u * 2 - 1) * 0.467 * (0.91 + 0.15 * t);
      const z = scoop + scoopLen * t;
      return [x, hoodY(x, z) + 0.023 * (1 - t * t) * (1 - pow(abs(2 * u - 1), 7)) + 0.003, z];
    };
    sheet(trim, 24, detail ? 38 : 14, crown, true);
    sheet(gasket, 32, 1, (u, t) => {
      const [x, y, z] = crown(u, 0);
      return [x, mix(hoodY(x, z), y, t), z];
    }, true);
    for (const s of sides)
      for (let k = 0; k < 12; k++) {
        const t = 0.103 + k * 0.061,
          [x, y, z] = crown(0.5 + s * 0.283, t);
        box(gasket, x, y + 0.004, z, 0.193, 0.012, 0.027, 0.004);
        box(steel, x, y + 0.011, z - 0.008, 0.178, 0.005, 0.009, 0.002);
      }
  }
  // Painted windscreen header overlaps the front pair of removable panels.
  if (!j) {
    box(paint, 0, R - 0.065, top - 0.057, 2 * edge + 0.052, 0.127, 0.129, 0.06);
    for (const s of sides) {
      box(gasket, s * 0.684, R - 0.059, top - 0.061, 0.006, 0.12, 0.123, 0.003);
      // Remote bypass reservoirs mount to the frame. The coil and damper
      // stroke with the wheels in wrangler.js.
      for (const a of [A, D]) {
        const x = s * 0.727, z = a + (a === A ? 0.289 : -0.289);
        disc(satin, x, 0.821, z, 0.037, 0.207, "y", 12);
        for (const y of [0.745, 0.901]) disc(gasket, x, y, z, 0.041, 0.022, "y", 12);
        if (detail) {
          tube(black, [[x, 0.92, z], [x, 0.976, z], [x, 0.996, a], [x, 0.9, a]], 0.009, 10);
          lettering(black, "FOX", 0.084, 0.024, 0.003, (u, h) => [x+s*0.037, 0.821+u, z+s*h]);
        }
      }
    }
  }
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
  for (const z of [split, j ? split + 0.03 : last]) box(black, 0, R - 0.006, z, edge * 2, 0.023, 0.013, 0.006);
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
    if (!reverse) {
      // Ceramic border under the rubber seal and folded visors behind the header.
      for (const s of sides) {
        const border = (u, t) => {
          const [x, y, z] = pos(0.5 + s * u * 0.5, t);
          return [x, y, z - 0.003];
        };
        sheet(gasket, 14, 1, (u, t) => border(u, 0.884 + 0.116 * t), s > 0);
        sheet(gasket, 4, 12, (u, t) => border(1 - u * (0.087 + 0.06 * t ** 10), 0.884 * t), s < 0);
        box(leather, s * 0.375, upper - 0.052, top + 0.126, 0.454, 0.088, 0.149, 0.024);
        box(trim, s * 0.375, B + 0.32, ws + 0.721, 0.222, 0.147, 0.035, 0.017, 0.094);
      }
    }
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
    {
      const pivot = [x + 0.176, B + 0.022, ws - 0.055];
      disc(gasket, ...pivot, 0.019, 0.029);
      beam(trim, pivot, [x - 0.047, B + 0.081, ws - 0.023], 0.008);
      box(gasket, x - 0.047, B + 0.081, ws - 0.023, 0.067, 0.021, 0.026, 0.005);
      beam(black, [x - 0.304, B + 0.063, ws - 0.03], [x + 0.222, B + 0.096, ws - 0.013], 0.009);
    }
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
        {
          for (const d of [-0.23, -0.093]) box(gasket, s * (x + 0.02), h + 0.005, z + d, 0.053, 0.046, 0.045, 0.014);
          box(black, s * (x + 0.043), h + 0.002, z - 0.163, 0.028, 0.033, 0.177, 0.011);
        }
        box(trim, s * (x + 0.047), h + 0.009, z - 0.162, 0.043, 0.034, 0.189, 0.016);
        disc(alloy, s * (x + 0.069), h + 0.01, z - 0.095, 0.009, 0.009, "x", 10);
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
    if (!j) box(crystal, mx + s * 0.051, B + 0.146, mz - 0.073, 0.097, 0.013, 0.009, 0.004);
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
  if (!j) {
    const dash = ws + 0.389;
    // Close the footwells out to the inner sills below the two seat rails.
    box(black, 0, sill + 0.145, 0.344, 1.706, 0.037, 1.864);
    if (detail) {
      // Backlit gauge ticks, switch legends and the steering wheel oval.
      for (const s of sides) {
        for (let i = 0; i < 13; i++) {
          const a = i * PI / 8 - PI / 4;
          box(white, -0.376 + s * 0.083 + 0.039 * cos(a), B - 0.01 + 0.039 * sin(a), dash + 0.002,
            0.006, 0.002, 0.002, 0, 0, 0, a);
        }
        for (const y of [B - 0.011, B + 0.003])
          box(satin, -0.378 + s * 0.107, y, ws + 0.501, 0.038, 0.008, 0.005);
        for (let i = 0; i < 6; i++) box(black, s * 0.212, B - 0.119 + i * 0.026, dash - 0.056, 0.044, 0.014, 0.049);
      }
      put(satin, new T.CylinderGeometry(0.042, 0.042, 0.005, 24).rotateX(PI / 2).scale(1, 0.46, 1), -0.378, B - 0.019, ws + 0.513);
      put(lens, new T.CylinderGeometry(0.037, 0.037, 0.004, 24).rotateX(PI / 2).scale(1, 0.42, 1), -0.378, B - 0.019, ws + 0.517);
      lettering(alloy, "FORD", 0.052, 0.012, 0.001, (u, y) => [-0.378 + u, B - 0.019 + y, ws + 0.521]);
      for (const [i, title] of ["NAV", "AUDIO", "PHONE", "TRAIL"].entries())
        lettering(white, title, 0.037, 0.009, 0.00073, (u, y) => [-0.111 + i * 0.074 + u, B - 0.039 + y, dash - 0.001]);
      lettering(white, "BRONCO", 0.079, 0.011, 0.001, (u, y) => [u, B - 0.003 + y, dash]);
    }
    // The passenger grab rail bolts to the lower dash.
    tube(trim, [[0.277, 1.147, dash-0.069], [0.299, 1.139, dash+0.018], [0.508, 1.139, dash+0.018], [0.531, 1.147, dash-0.069]], 0.017, 14);
    box(gasket, -0.376, B-0.009, dash-0.038, 0.327, 0.143, 0.058, 0.025);
    box(lens, -0.376, B-0.011, dash-0.006, 0.302, 0.121, 0.009, 0.004);
    for (const s of sides) {
      const x=-0.376+s*0.083;
      ring(satin, x, B-0.01, dash, 0.048, 0.003, "z", 22);
      beam(stitch, [x, B-0.01, dash+0.003], [x-0.032, B+0.009, dash+0.003], 0.002);
      box(trim, s*0.78, B-0.196, ws+0.58, 0.125, 0.086, 0.429, 0.033);
      beam(steel, [s*0.759, B-0.156, ws+0.619], [s*0.765, B-0.084, ws+0.412], 0.019);
      beam(trim, [s*0.75, B+0.152, ws+0.173], [s*0.747, B+0.386, top+0.031], 0.018);
      box(leather, s*0.375, upper-0.042, top+0.122, 0.442, 0.078, 0.145, 0.024);
      beam(trim, [-0.378+s*0.038, B-0.047, ws+0.491], [-0.378+s*0.069, B-0.163, ws+0.435], 0.015);
      for (let k=-2;k<=2;k++) box(black, s*0.592, B-0.079+k*0.021, dash-0.009, 0.099, 0.009, 0.013);
      for (const z of [ws+0.789, ws+1.634])
        box(leather, s*0.376, B-0.075, z-0.089, 0.279, 0.411, 0.04, 0.018, 0.119);
    }
    box(stitch, -0.378, B+0.146, ws+0.547, 0.019, 0.038, 0.04, 0.006);
    for (let k=-2;k<=2;k++) {
      disc(steel, k*0.061, B-0.176, dash-0.009, 0.022, 0.031);
      box(satin, k*0.061, B-0.168, dash+0.008, 0.004, 0.011, 0.003);
    }
    for (let k=0;k<3;k++) box(steel, 0, B+0.003-k*0.046, dash-0.005, 0.273, 0.002, 0.002);
    if (detail) for (let i=0;i<4;i++) {
      const x=-0.111+i*0.074;
      box(i === 0 ? stitch : satin, x, B-0.039, dash-0.004, 0.052, 0.021, 0.003);
      for (let k=0;k<3;k++) box(trim, x, B-0.072-k*0.012, dash-0.004, 0.052-k*0.006, 0.004, 0.003);
    }
    box(satin, 0, upper-0.071, ws+0.389, 0.213, 0.059, 0.006, 0.002);
  }
  if (j) wranglerFace();
  else raptorFace();
  // Steel bumpers, light pockets, fairlead and recovery eyes.
  for (const [z, y, d] of [
    [F, v.hApp, -1],
    [j ? Z : Z - 0.065, v.hDep, 1],
  ]) {
    if (!j) {
      if (d < 0) {
        box(trim, 0, y+0.184, F+0.094, 1.863, 0.076, 0.192, 0.028);
        box(gasket, 0, y+0.102, F+0.123, 1.63, 0.158, 0.112, 0.023);
        box(alloy, 0, y+0.029, F+0.043, 0.984, 0.058, 0.131, 0.016);
        for (let i=-4;i<=4;i++) box(black, i*0.065, y+0.091, F+0.057, 0.013, 0.12, 0.027);
        for (const s of sides) {
          const x=s*0.407, fx=s*0.734;
          box(satin, x, y+0.086, F+0.045, 0.27, 0.147, 0.129, 0.021);
          box(gasket, x, y+0.086, F-0.019, 0.119, 0.138, 0.026, 0.012);
          // Forged recovery eyes project through the skid cheeks.
          punched(alloy, rr(F+0.002, y+0.092, 0.147, 0.123, 0.046), [rr(F-0.013, y+0.095, 0.067, 0.061, 0.029)],
            0.038, 0.004, g=>g.rotateY(-PI/2).translate(x, 0, 0));
          front(trim, fillet([[s*0.529, y-0.004], [s*0.875, y+0.036], [s*0.937, y+0.184], [s*0.517, y+0.184]], 0.026), F+0.095, 0.173, 0.009);
          front(black, rr(fx, y+0.102, 0.277, 0.093, 0.027), F+0.002, 0.023, 0.005);
          for (const t of sides) {
            const u=fx+t*0.057;
            box(steel, u, y+0.101, F-0.011, 0.095, 0.068, 0.023, 0.011);
            box(lens, u, y+0.101, F-0.023, 0.081, 0.055, 0.011, 0.005);
            for (const a of sides) disc(white, u+a*0.017, y+0.101, F-0.03, 0.012, 0.005, "z", 10);
          }
          for (const u of [0.205, 0.33, 0.554, 0.862]) disc(steel, s*u, y+0.184, F-0.004, 0.011, 0.012, "z", 8);
        }
      } else {
        box(trim, 0, y+0.089, z-0.082, 1.895, 0.178, 0.251, 0.024);
        box(gasket, 0, y+0.162, z-0.075, 1.706, 0.021, 0.173, 0.009);
        box(black, 0, y-0.014, z-0.047, 0.115, 0.096, 0.182, 0.012);
        punched(steel, rr(0, y-0.012, 0.083, 0.083, 0.009), [rr(0, y-0.012, 0.056, 0.056, 0.005)], 0.038, 0.003, g=>g.translate(0, 0, z+0.045));
        for (const s of sides) {
          front(trim, fillet([[s*0.542, y], [s*0.84, y], [s*0.954, y+0.107], [s*0.945, y+0.157], [s*0.492, y+0.161]], 0.025), z-0.064, 0.189, 0.011);
          tube(steel, [[s*0.521, y+0.026, z-0.12], [s*0.509, y-0.037, z-0.056], [s*0.457, y-0.048, z-0.048], [s*0.433, y+0.022, z-0.09]], 0.014, 12);
          for (const x of [0.188, 0.716]) disc(gasket, s*x, y+0.08, z+(x>0.5?0.043:0.046), 0.014, 0.009, "z", 12);
        }
      }
      continue;
    }
    if (d < 0) continue;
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
        const fx = s * 0.756;
        front(steel, rr(fx, y + 0.093, 0.303, 0.144, 0.031), F + 0.008, 0.044, 0.009);
        front(gasket, rr(fx, y + 0.093, 0.269, 0.112, 0.022), F - 0.018, 0.025, 0.006);
        for (let k = -1; k <= 1; k++) {
          const lx = fx + k * 0.079;
          disc(lens, lx, y + 0.093, F - 0.034, 0.034, 0.019, "z", 20);
          ring(satin, lx, y + 0.093, F - 0.048, 0.032, 0.0035, "z", 20);
          disc(white, lx, y + 0.093, F - 0.046, 0.015, 0.008, "z", 16);
          put(crystal, new T.SphereGeometry(0.031, 16, 10).scale(1, 1, 0.42), lx, y + 0.093, F - 0.044);
        }
        for (const u of [-1, 1])
          for (const t of [-1, 1]) disc(satin, fx + u * 0.138, y + 0.093 + t * 0.053, F - 0.022, 0.007, 0.014, "z", 6);
      }
    }
  }
  if (!j) {
    box(black, 0, v.hApp + 0.149, F + 0.262, 1.248, 0.127, 0.203, 0.036);
    for (const s of sides) box(trim, s * (W - 0.094), v.hApp + 0.155, nose + 0.043, 0.14, 0.198, 0.17, 0.022);
    // Folded aluminium skid with dark backing behind the cooling slots.
    const mount = (g) => g.rotateX(-0.89).translate(0, v.hApp - 0.075, F + 0.222);
    punched(
      alloy,
      fillet(
        [
          [-0.362, -0.156],
          [0.362, -0.156],
          [0.476, 0.085],
          [0.451, 0.156],
          [-0.451, 0.156],
          [-0.476, 0.085],
        ],
        0.025,
      ),
      seq(7, (i) => rr((i - 3) * 0.102, 0.022, 0.066, 0.123, 0.017)),
      0.022,
      0.005,
      mount,
    );
    put(gasket, mount(new T.BoxGeometry(0.732, 0.162, 0.008).translate(0, 0.021, 0.022)));
    for (const s of sides)
      for (const h of [-0.085, 0.113])
        put(steel, mount(new T.CylinderGeometry(0.011, 0.011, 0.012, 6).rotateX(PI / 2).translate(s * 0.361, h, -0.019)));
    box(steel, 0, v.hApp + 0.023, F + 0.09, 0.943, 0.046, 0.112, 0.012);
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
    if (!j) {
      // Two individually pocketed 3 x 3 diode boards and a clear centre optic.
      const cy=B-0.193, cz=end+0.095;
      box(gasket, x, cy, cz, 0.173, 0.348, 0.108, 0.036);
      box(ruby, x, cy, cz+0.046, 0.151, 0.326, 0.051, 0.025);
      box(black, x, cy, cz+0.068, 0.132, 0.31, 0.027, 0.013);
      box(trim, x+s*0.051, cy, cz+0.077, 0.113, 0.091, 0.054, 0.024);
      box(satin, x, cy, cz+0.102, 0.093, 0.049, 0.014, 0.006);
      for (let i=-4;i<=4;i++) box(alloy, x+i*0.009, cy, cz+0.111, 0.004, 0.035, 0.005);
      for (const t of sides) {
        const ly=cy+t*0.097;
        box(ruby, x, ly, cz+0.081, 0.11, 0.103, 0.026, 0.012);
        for (let i=-1;i<=1;i++) for (let k=-1;k<=1;k++)
          disc(red, x+0.028*i, ly+0.027*k, cz+0.095, 0.009, 0.006, "z", detail?10:6);
      }
      box(trim, s*0.528, R-0.118, end+0.014, 0.078, 0.145, 0.079, 0.024);
      box(gasket, s*0.637, B-0.195, end+0.063, 0.006, 0.38, 0.016);
      box(ruby, s*0.782, v.hDep+0.089, Z-0.02, 0.086, 0.018, 0.009, 0.004);
      continue;
    }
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
  if (j) box(red, 0, B + 0.492, end + 0.169, 0.211, 0.045, 0.052, 0.018);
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
    // Chassis brackets, carriers and the plug socket next to the hitch.
    for (const sign of sides) {
      beam(steel, [sign*0.421, 0.54, D+0.26], [sign*0.455, v.hDep+0.05, Z-0.148], 0.042, 8);
      box(black, sign*0.28, v.hDep-0.054, Z-0.279, 0.393, 0.092, 0.221, 0.041);
      disc(satin, sign*0.541, v.hDep-0.067, Z-0.026, 0.053, 0.003);
      disc(black, sign*0.541, v.hDep-0.067, Z-0.023, 0.047, 0.005);
    }
    box(gasket, -0.096, v.hDep+0.004, Z-0.028, 0.063, 0.058, 0.052, 0.009);
    box(gasket, 0, B+0.49, end+0.182, 0.368, 0.058, 0.079, 0.025);
    box(ruby, 0, B+0.49, end+0.219, 0.334, 0.041, 0.024, 0.011);
    for (const k of [-1, 0, 1]) disc(red, k*0.131, B+0.49, end+0.233, 0.009, 0.007, "z", 12);
    box(black, -0.551, B-0.163, end+0.084, 0.077, 0.189, 0.036, 0.016);
    box(trim, -0.551, B-0.163, end+0.11, 0.033, 0.175, 0.042, 0.016);
    for (const y of [B-0.075, B-0.344]) {
      box(trim, 0.377, y, end+0.099, 0.501, 0.081, 0.045, 0.012);
      disc(paint, 0.635, y, end+0.103, 0.026, 0.099, "y", 12);
      for (const x of [0.506, 0.578]) disc(satin, x, y, end+0.125, 0.012, 0.014, "z", 6);
    }
    lettering(steel, "RAPTOR", 0.143, 0.024, 0.003, (u, y)=>[-0.554+u+y*0.22, 1.003+y, end+0.079]);
    // Raised bucking horse on the hinge side.
    front(steel, [[-66, 20], [-52, 24], [-38, 17], [-21, 23], [6, 17], [21, 34], [27, 44], [40, 47], [41, 55], [46, 45],
      [62, 34], [57, 25], [40, 31], [34, 7], [24, -4], [41, -6], [45, -22], [38, -23], [35, -13], [11, -14], [0, -6],
      [-18, -10], [-13, -27], [-26, -43], [-34, -42], [-24, -25], [-37, -11], [-53, -26], [-61, -22], [-47, -4],
      [-38, 10], [-52, 16], [-69, 9]].map(([x, y])=>[0.553+x*0.001, B-0.208+y*0.001]), end+0.08, 0.009, 0.001);
    box(gasket, -0.371, v.hDep + 0.09, Z - 0.036, 0.324, 0.166, 0.026, 0.011);
    box(alloy, -0.371, v.hDep + 0.09, Z - 0.02, 0.296, 0.143, 0.012, 0.006);
    lettering(steel, "UTAH", 0.081, 0.018, 0.002, (u, y) => [-0.371 + u, v.hDep + 0.137 + y, Z - 0.011]);
    lettering(black, "RAPTOR", 0.239, 0.056, 0.005, (u, y) => [-0.371 + u, v.hDep + 0.078 + y, Z - 0.008]);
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
      const stagger = j ? 0.038 * sin(i * tau / 3) : 0.032 * cos(i * tau / 3);
      const a = ((i + stagger + (s === 1 ? 0.47 : 0)) * tau) / 42;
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
        if (detail && x < 0.1) {
          // Diagonal sipe across each centre lug.
          put(black, new T.BoxGeometry(0.061, 0.002, 0.003).rotateY(s * 0.21)
            .rotateZ(-s * tilt).translate(s * x, r - 0.0015, 0).rotateX(a));
        }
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
          (j ? new RoundedBoxGeometry(0.021, 0.046, 0.024, 1, 0.004) : new RoundedBoxGeometry(0.019, i % 2 ? 0.047 : 0.029, 0.022, 1, 0.003))
            .rotateZ(s * 0.27)
            .translate(s * (hw - 0.003), r - 0.079, 0)
            .rotateX(a + 0.043),
        );
      }
      put(
        rubber,
        new T.BoxGeometry(0.027, j ? 0.049 : i % 2 ? 0.061 : 0.044, j ? 0.04 : 0.037)
          .rotateZ(s * 0.334)
          .translate(s * (hw - 0.012), r - 0.057, 0)
          .rotateX(a + 0.043),
      );
    }
  if (j || detail) for (const s of sides)
    lettering(j ? trim : rubber, s === 1 ? (j ? "ALL TERRAIN" : "ALL-TERRAIN T-A") : j ? "RUGGED TRAIL" : "BFGOODRICH", j ? 0.623 : 0.635, j ? 0.041 : 0.036, j ? 0.0042 : 0.0049, (u, y) => {
      const a = (s === 1 ? 0 : PI) - u / 0.322;
      return [hw * 1.033, (0.313 + y) * cos(a), (0.313 + y) * sin(a)];
    });
  // Machined lip, ventilated brake rotor and tapered split spokes.
  disc(black, 0, 0, 0, 0.227, hw * 1.44, "x", 48);
  disc(steel, hw * 0.766, 0, 0, 0.174, 0.021, "x", 48);
  for (const a of [0.118, 0.135, 0.152]) ring(j ? alloy : steel, hw * 0.843, 0, 0, a, 0.0013, "x", 48);
  // The runtime counter-rotates Caliper meshes about the wheel spindle.
  const brake = j ? gold : mat("Caliper", 0x56534d, 0.58, 0.37);
  box(brake, hw * 0.85, 0.008, -0.145, 0.043, 0.132, 0.054, 0.019);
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
  {
    // Bright machined edge, bead seat and recessed sidewall ribs.
    ring(alloy, hw * 1.012, 0, 0, 0.225, 0.0028, "x", 64);
    ring(satin, hw * 1.011, 0, 0, 0.198, 0.002, "x", 64);
    if (detail)
      for (let k = 0; k < 136; k++) {
        const a = (k * tau) / 136;
        if (abs(cos(a)) > 0.53) continue;
        put(
          rubber,
          new T.BoxGeometry(0.004, j ? 0.042 : 0.031, 0.003)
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
          gold,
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
        [s * 0.004, 0.062],
        [s * 0.022, 0.111],
        [s * 0.043, 0.087],
        [s * (j ? 0.057 : 0.076), 0.18],
        [s * (j ? 0.03 : 0.047), 0.181],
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
    for (const d of [-1, 1]) {
      put(
        satin,
        polygon(
          [
            [d * 0.021, 0.077],
            [d * 0.027, 0.077],
            [d * 0.069, 0.174],
            [d * 0.061, 0.174],
          ],
          0.004,
        )
          .rotateY(PI / 2)
          .rotateZ(-0.142)
          .translate(hw * 0.876, 0, 0)
          .rotateX(a),
      );
    }
    put(rim, new T.BoxGeometry(0.034, 0.065, 0.077).translate(hw * 0.864, 0.08, 0).rotateX(a));
  }
  disc(rim, hw * 0.871, 0, 0, 0.089, 0.047, "x", 32);
  disc(black, hw * 1.015, 0, 0, 0.048, 0.02, "x", 32);
  ring(j ? steel : rim, hw * 1.079, 0, 0, 0.044, 0.004, "x", 28);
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
  if (!j) {
    box(satin, hw * 1.085, 0, 0, 0.006, 0.017, 0.052, 0.003);
    ring(satin, hw * 1.075, 0, 0, 0.036, 0.002, "x", 32);
    if (detail)
      for (let i = 0; i < 42; i++) {
        const a = (tau * i) / 42;
        for (const t of [-1, 1])
          put(
            rubber,
            new T.BoxGeometry(0.012, 0.044, 0.012)
              .rotateZ(0.28)
              .translate(hw - 0.007, r - 0.061, t * 0.011)
              .rotateX(a + 0.043),
          );
      }
  }
  if (detail) {
    for (let i = 0; i < 96; i++) {
      const a = (tau * i) / 96;
      put(rubber, new T.BoxGeometry(0.004, 0.016, 0.002).translate(hw * 1.021, 0.265, 0).rotateX(a));
    }
    for (let i = 0; i < 48; i++) {
      const a = (tau * i) / 48;
      disc(j ? black : steel, hw * 0.84, 0.144 * cos(a), 0.144 * sin(a), 0.004, 0.005, "x", 6);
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
  // On this wheel the steel batch contains the rotor, score lines and drillings.
  if (!j) spare.remove(...spare.children.filter(m => m.material === brake || m.material === steel));
  spare.name = "Spare";
  spare.rotation.y = -PI / 2;
  spare.position.set(0, B - 0.012, end + 0.113 + hw);
  body.add(spare);
  return root;
}
export { model };
if (process.argv[1] === fileURLToPath(import.meta.url))
  await exportLevels(
    RIGS.find((r) => r.id === "ford-bronco"),
    model,
  );
