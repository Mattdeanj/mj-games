// Three-door Jimny Sierra. Surfaces are in metres, nose along -Z.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const { sin, cos, PI, abs, pow } = Math,
  tau = PI * 2;
const sides = [-1, 1],
  seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const mix = T.MathUtils.lerp,
  smooth = T.MathUtils.smoothstep;
export function buildSierra({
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
}) {
  const { noseZ: F, tailZ: Z, r, hApp: app, hDep: dep, hBelly: belly } = v;
  const A = -v.a,
    D = v.b,
    R = rig.roof,
    B = rig.belt,
    H = rig.hood,
    W = rig.w / 2;
  const nose = F + 0.147,
    end = Z - 0.178,
    sill = belly + 0.085,
    ws = A + rig.ws - 0.088,
    top = ws + 0.214,
    split = 0.771;
  const cx = 0.731,
    cap = 0.675,
    upper = R - 0.087;
  paint.color.set(rig.color);
  paint.metalness = 0.225;
  paint.roughness = 0.238;
  paint.clearcoatRoughness = 0.081;
  roof.color.set(0x1d2124);
  roof.clearcoat = 0.64;
  roof.clearcoatRoughness = 0.13;
  trim.color.set(0x303235);
  trim.roughness = 0.61;
  rim.color.set(0x51555a);
  glass.opacity = 0.47;
  tint.opacity = 0.76;
  rubber.color.set(0x2b2b2b);
  stitch.color.set(0xa8a99e);
  const circle = (x, y, r, n = 48) => seq(n, (i) => [x + r * cos((tau * i) / n), y + r * sin((tau * i) / n)]);
  const loop = (m, p, z, t) =>
    line(
      m,
      [...p, p[0]].map(([x, y]) => [x, y, z]),
      t,
    );
  // Folded S emblem with two polished faces and a dark bevel.
  function emblem(x, y, z, size) {
    const pts = [
      [-0.46, 0.23],
      [-0.094, 0.52],
      [0.442, 0.259],
      [0.213, 0.105],
      [-0.104, 0.263],
      [-0.175, 0.205],
      [0.453, -0.223],
      [0.073, -0.528],
      [-0.46, -0.251],
      [-0.225, -0.097],
      [0.081, -0.264],
      [0.173, -0.206],
    ];
    front(
      alloy,
      pts.map(([u, h]) => [x - size * u, y + size * h]),
      z,
      0.011,
      0.002,
    );
  }
  function arch(a) {
    return [
      [-0.465, sill + 0.02],
      [-0.413, 0.574],
      [-0.319, 0.726],
      [-0.21, 0.771],
      [0.21, 0.771],
      [0.329, 0.718],
      [0.408, 0.576],
      [0.463, sill + 0.02],
    ].map(([u, h]) => [a + u, h]);
  }
  const door = ws + 0.029;
  function skin(z, y) {
    const t = T.MathUtils.clamp((y - sill) / (B - sill), 0, 1);
    const gap = Math.min(abs(z - door), abs(z - split));
    const hip = 0.018 * sin(PI * t) - 0.017 * pow(1 - t, 5);
    const indent = 0.011 * Math.exp(-pow((y - 1.014) * 30, 2) - pow((z - split + 0.143) * 9, 2));
    return (
      cx +
      hip -
      0.025 * smooth(ws - z, 0, 0.725) -
      0.029 * smooth(z, end - 0.115, end) +
      0.007 * Math.exp(-pow((y - 1.078) * 47, 2)) -
      0.007 * (1 - smooth(gap, 0.002, 0.015)) -
      indent +
      0.013 * smooth(0.602 - y, 0, 0.043)
    );
  }
  const cuts = [arch(A), arch(D)];
  cuts[0][0][1] = app + 0.081;
  cuts[1][7][1] = dep + 0.073;

  function floor(z) {
    for (const cut of cuts)
      for (let i = 1; i < cut.length; i++) {
        const [a, y] = cut[i - 1],
          [b, h] = cut[i];
        if (a <= z && z <= b) return mix(y, h, (z - a) / (b - a));
      }
    if (z < cuts[0][0][0]) return app + 0.081;
    if (z > cuts[1][7][0]) return dep + 0.073;
    return sill;
  }
  const path = [
    ...new Set([
      ...seq(detail ? 135 : 73, (i) => mix(nose, end, i / (detail ? 134 : 72))),
      ...cuts.flat().map((p) => p[0]),
      ...[door, split].flatMap((z) => [-0.021, -0.012, -0.005, 0, 0.005, 0.012, 0.021].map((d) => z + d)),
    ]),
  ].sort((a, b) => a - b);
  function shoulder(z) {
    return mix(H - 0.044, B - 0.024, smooth(z, nose, ws));
  }
  for (const s of sides) {
    sheet(
      paint,
      path.length - 1,
      detail ? 46 : 24,
      (u, t, i) => {
        const z = path[i],
          y = mix(floor(z), shoulder(z), t);
        return [s * skin(z, y), y, z];
      },
      s > 0,
    );
    sheet(
      paint,
      path.length - 1,
      8,
      (u, t, i) => {
        const z = path[i],
          h = shoulder(z),
          a = (t * PI) / 2;
        return [s * (skin(z, h) - 0.054 * (1 - cos(a))), h + 0.031 * sin(a), z];
      },
      s > 0,
    );
    // Separate weather seal and shoulder ridge around the long door.
    for (const z of [door, split]) {
      const low = z === split ? 0.764 : sill + 0.049;
      line(
        gasket,
        seq(24, (i) => {
          const y = mix(low, B, i / 23);
          return [s * (skin(z, y) + 0.005), y, z];
        }),
        0.004,
      );
    }
    line(
      gasket,
      seq(37, (i) => {
        const z = mix(door, 0.688, i / 36),
          y = sill + 0.05;
        return [s * (skin(z, y) + 0.002), y, z];
      }),
      0.004,
    );
    line(
      paint,
      seq(51, (i) => {
        const z = mix(door + 0.012, 0.685, i / 50);
        return [s * (skin(z, 0.59) + 0.002), 0.59, z];
      }),
      0.006,
    );
    box(trim, s * 0.718, sill + 0.038, 0.013, 0.116, 0.082, 1.467, 0.019);
    box(gasket, s * 0.767, sill + 0.064, 0.024, 0.027, 0.018, 1.418, 0.008);
    for (const z of [split - 0.217, split - 0.074]) box(black, s * (skin(z, 1.014) + 0.012), 1.014, z, 0.042, 0.047, 0.043, 0.015);
    box(paint, s * 0.771, 1.021, split - 0.145, 0.028, 0.033, 0.177, 0.012);
    disc(alloy, s * 0.764, 0.965, split - 0.072, 0.011, 0.012, "x", 12);
    const x = skin(ws - 0.17, 0.922);
    disc(gasket, s * (x + 0.005), 0.922, ws - 0.17, 0.028, 0.013, "x");
    disc(orange, s * (x + 0.014), 0.922, ws - 0.17, 0.019, 0.011, "x");
    for (let k = 0; k < 5; k++)
      box(black, s * (skin(ws - 0.103 + k * 0.017, 1.04) + 0.006), 1.04, ws - 0.103 + k * 0.017, 0.009, 0.044, 0.009, 0.003, -0.13);
    // Broad moulded arches, shallow ridge at outer edge and dark liners.
    for (const a of [A, D]) {
      const pts = arch(a);
      if (a === A) {
        pts[0] = [nose - 0.034, app + 0.091];
        pts[1] = [a - 0.409, 0.602];
      } else pts[7] = [a + 0.488, dep + 0.043];
      const curve = new T.CatmullRomCurve3(pts.map(([z, h]) => new T.Vector3(0, h, z)));
      const n = detail ? 98 : 42,
        frames = seq(n + 1, (i) => [curve.getPointAt(i / n), curve.getTangentAt(i / n)]);
      const at = (i, x, h) => {
        const [p, t] = frames[i];
        return [s * x, p.y + h * t.z, p.z - h * t.y];
      };
      const sweep = (m, profile) => sheet(m, n, profile.length - 1, (u, t, i, k) => at(i, ...profile[k]), s < 0);
      sweep(trim, [
        [0.686, 0.076],
        [0.739, 0.088],
        [0.755, 0.086],
        [W - 0.041, 0.079],
        [W - 0.024, 0.068],
        [W - 0.014, 0.054],
        [W - 0.004, 0.023],
        [W, 0.009],
        [W - 0.003, -0.004],
        [W - 0.019, -0.011],
      ]);
      sweep(black, [
        [W - 0.006, 0.006],
        [W - 0.009, -0.012],
        [W - 0.026, -0.016],
        [0.636, -0.02],
        [0.565, -0.024],
        [0.565, 0.068],
        [0.697, 0.076],
      ]);
      for (const i of [0, n])
        sheet(trim, 1, 1, (_, __, u, t) => at(i, u ? W - 0.016 : 0.667, t ? 0.067 : -0.012), (s === 1) !== (i === n));
      side(black, fillet([...pts, [a + 0.26, 0.321], [a - 0.26, 0.321]], 0.052), s * 0.559, 0.041);
      if (a === A) box(trim, s * 0.677, 0.534, nose + 0.021, 0.129, 0.222, 0.165, 0.028);
      else box(trim, s * 0.705, dep + 0.101, end - 0.059, 0.132, 0.182, 0.252, 0.033);
    }
    box(steel, s * 0.424, 0.396, 0.006, 0.103, 0.12, 2.923, 0.021);
  }
  box(black, 0, 0.49, 0.028, 1.082, 0.31, 2.45, 0.066);
  box(gasket, 0, 0.571, 1.307, 1.011, 0.22, 0.526, 0.042);
  disc(black, 0, 0.6, 1.503, 0.18, 0.123, "y", 32);
  for (const s of sides) {
    box(trim, s * 0.697, 0.492, D + 0.416, 0.198, 0.29, 0.024, 0.012, -0.117);
    for (const d of sides) disc(satin, s * 0.697 + d * 0.063, 0.591, D + 0.421, 0.009, 0.011);
    box(trim, s * 0.722, 0.568, 1.597, 0.127, 0.138, 0.175, 0.023);
  }
  box(steel, 0, belly + 0.051, 0.005, 0.945, 0.102, 1.327, 0.022);
  // Hood with stamped outer channels and a narrow shut line.
  const hoodHeight = (x, t) =>
    H + 0.015 + 0.042 * t + 0.017 * (1 - pow(x, 2)) - 0.033 * pow(x, 10) + 0.009 * Math.exp(-pow((abs(x) - 0.84) * 19, 2));
  const hoodPoint = (x, t) => [x * (0.686 + 0.034 * t), hoodHeight(x, t), mix(nose - 0.057, ws - 0.069, t)];
  sheet(paint, detail ? 112 : 58, detail ? 39 : 17, (u, t) => hoodPoint(2 * u - 1, t), true);
  for (const s of sides) {
    sheet(
      paint,
      28,
      9,
      (u, t) => {
        const [x, y, z] = hoodPoint(s, u);
        return [x + s * 0.013 * sin((t * PI) / 2), mix(y, shoulder(z) + 0.016, t), z];
      },
      s < 0,
    );
    line(
      black,
      seq(28, (i) => {
        const [x, y, z] = hoodPoint(s, i / 27);
        return [x + s * 0.012, shoulder(z) + 0.016, z];
      }),
      0.005,
    );
  }
  sheet(paint, 64, 6, (u, t) => {
    const [x, y, z] = hoodPoint(u * 2 - 1, 0);
    return [x, mix(y, H - 0.019, t), z - 0.007 * sin(t * PI)];
  });
  box(paint, 0, H + 0.009, ws - 0.054, 1.426, 0.122, 0.166, 0.035);
  box(gasket, 0, H + 0.062, ws - 0.054, 1.298, 0.015, 0.084, 0.006);
  for (let k = -25; k <= 25; k++) box(trim, k * 0.024, H + 0.071, ws - 0.052, 0.014, 0.006, 0.054);
  // Five recessed grille openings between two round LED projectors.
  const face = nose - 0.052,
    hy = H - 0.159;
  front(paint, rr(0, hy - 0.029, 1.427, 0.372, 0.045), face + 0.057, 0.114, 0.018);
  box(gasket, 0, H - 0.016, face - 0.018, 1.356, 0.012, 0.017, 0.005);
  const slots = seq(5, (i) => rr((i - 2) * 0.142, hy, 0.11, 0.197, 0.012));
  punched(trim, rr(0, hy, 1.317, 0.291, 0.085), [...slots, ...sides.map((s) => circle(s * 0.515, hy, 0.124))], 0.044, 0.005, (g) =>
    g.translate(0, 0, face - 0.038),
  );
  for (let k = -2; k <= 2; k++) {
    const x = k * 0.142;
    front(black, rr(x, hy, 0.123, 0.212, 0.016), face - 0.022, 0.013, 0.004);
    punched(satin, rr(x, hy, 0.114, 0.201, 0.014), [rr(x, hy, 0.092, 0.179, 0.01)], 0.027, 0.002, (g) =>
      g.translate(0, 0, face - 0.058),
    );
    for (let i = -5; i <= 5; i++) {
      if (detail)
        for (let j = -2; j <= 2; j++) {
          const pts = seq(6, (t) => [x + j * 0.016 + 0.004 * (i % 2), hy + 0.014 * i + 0.008 * cos((t * PI) / 3), face - 0.039]);
          for (let l = 0; l < 6; l++) pts[l][0] += 0.009 * sin((l * PI) / 3);
          line(gasket, [...pts, pts[0]], 0.0016, 4);
        }
      else box(gasket, x, hy + i * 0.014, face - 0.042, 0.086, 0.005, 0.014);
    }
  }
  emblem(0, hy, face - 0.088, 0.115);
  for (const s of sides) {
    const x = s * 0.515;
    if (detail)
      for (let l = 0; l < 36; l++) {
        const a = (l * tau) / 36;
        beam(
          satin,
          [x + cos(a) * 0.057, hy + sin(a) * 0.057, face - 0.096],
          [x + cos(a) * 0.083, hy + sin(a) * 0.083, face - 0.103],
          0.0013,
          5,
        );
      }
    disc(black, x, hy, face - 0.044, 0.123, 0.054, "z", 56);
    ring(satin, x, hy, face - 0.069, 0.112, 0.007, "z", 56);
    disc(lens, x, hy, face - 0.077, 0.104, 0.018, "z", 56);
    ring(white, x, hy, face - 0.091, 0.089, 0.004, "z", 64);
    sheet(alloy, 56, 8, (u, t) => {
      const a = tau * u,
        r = 0.032 + 0.051 * t;
      return [x + cos(a) * r, hy + sin(a) * r, face - 0.088 - 0.014 * t * t];
    });
    ring(black, x, hy, face - 0.098, 0.048, 0.009);
    put(lens, new T.SphereGeometry(0.041, 32, 16).scale(1, 1, 0.42), x, hy, face - 0.101);
    box(white, x, hy + 0.008, face - 0.12, 0.032, 0.006, 0.004);
    put(crystal, new T.SphereGeometry(0.103, 48, 18).scale(1, 1, 0.286), x, hy, face - 0.097);
    const xx = s * 0.684;
    disc(gasket, xx, hy + 0.085, face - 0.019, 0.042, 0.024);
    ring(alloy, xx, hy + 0.085, face - 0.031, 0.035, 0.003);
    disc(orange, xx, hy + 0.085, face - 0.036, 0.032, 0.016);
    put(crystal, new T.SphereGeometry(0.034, 24, 12).scale(1, 1, 0.65), xx, hy + 0.085, face - 0.04);
  }
  // The central bumper undersides use the approach and departure datums.
  box(trim, 0, app + 0.145, F + 0.123, 1.534, 0.29, 0.246, 0.041);
  box(trim, 0, app + 0.272, F + 0.154, 1.474, 0.15, 0.212, 0.028);
  front(gasket, rr(0, app + 0.164, 0.876, 0.174, 0.022), F + 0.004, 0.036, 0.006);
  for (let i = -11; i <= 11; i++) box(steel, i * 0.036, app + 0.168, F - 0.018, 0.008, 0.151, 0.009, 0, 0, 0, 0.12);
  for (let i = -2; i <= 2; i++) box(black, 0, app + 0.17 + i * 0.032, F - 0.021, 0.841, 0.009, 0.018);
  front(black, rr(0, app + 0.151, 0.364, 0.164, 0.015), F - 0.042, 0.028, 0.004);
  front(alloy, rr(0, app + 0.151, 0.327, 0.132, 0.012), F - 0.06, 0.009, 0.001);
  lettering(black, "JIMNY", 0.267, 0.074, 0.006, (u, y) => [-u, app + 0.151 + y, F - 0.069]);
  box(satin, 0, app - 0.047, F + 0.227, 0.813, 0.033, 0.306, 0.012, 0.494);
  for (let k = -3; k <= 3; k++) box(black, k * 0.098, app - 0.061, F + 0.217, 0.035, 0.014, 0.191, 0.006, 0.494);
  for (const s of sides) {
    const x = s * 0.593;
    front(gasket, rr(x, app + 0.164, 0.229, 0.178, 0.061), F + 0.006, 0.051, 0.011);
    disc(black, x, app + 0.164, F - 0.028, 0.069, 0.024);
    ring(satin, x, app + 0.164, F - 0.042, 0.052, 0.006);
    disc(lens, x, app + 0.164, F - 0.046, 0.047, 0.018);
    disc(white, x, app + 0.164, F - 0.056, 0.022, 0.008);
    put(crystal, new T.SphereGeometry(0.047, 24, 12).scale(1, 1, 0.43), x, app + 0.164, F - 0.054);
    box(gasket, x, app + 0.303, F + 0.024, 0.123, 0.028, 0.038, 0.008);
    for (const t of sides) disc(satin, s * 0.144, app + 0.151 + t * 0.048, F - 0.067, 0.006, 0.006, "z", 8);
  }
  // Form the greenhouse from rounded apertures, inset glass and separate seals.
  const roofFront = top - 0.049,
    roofBack = end + 0.006;
  box(roof, 0, R - 0.058, (roofFront + roofBack) / 2, 1.408, 0.116, roofBack - roofFront + 0.096, 0.056);
  box(roof, 0, R - 0.088, (roofFront + roofBack) / 2, 1.46, 0.038, roofBack - roofFront + 0.13, 0.016);
  for (let k = -3; k <= 3; k++) box(roof, k * 0.17, R - 0.003, 0.79, 0.052, 0.022, 1.391, 0.011);
  const gx = (y) => mix(cx - 0.012, cap, (y - B) / (upper - B));
  for (const s of sides) {
    const sideP = (z, y, b = 0) => [s * (gx(y) + b), y, z];
    function panel(m, outline, b = 0) {
      const g = polygon(outline, 0.026, 0.006).rotateY(-PI / 2);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) + s * (gx(a.getY(i)) + b));
      g.computeVertexNormals();
      put(m, g);
    }
    function pane(m, profile) {
      const pts = fillet(profile, 0.059, 7);
      const center = pts.reduce(([z, h], [x, y]) => [z + x / pts.length, h + y / pts.length], [0, 0]);
      // A single centre fan removes the collapsed final row of triangles.
      const vertices = [],
        normals = [];
      for (let i = 0; i < pts.length; i++) {
        const p = sideP(...pts[i]),
          q = sideP(...pts[(i + 1) % pts.length]),
          mid = sideP(...center, 0.007);
        for (const v of s > 0 ? [q, p, mid] : [p, q, mid]) {
          vertices.push(...v);
          normals.push(
            ...new T.Vector3(s, (cx - 0.012 - cap) / (upper - B) + (v[1] - center[1]) * 0.154, (v[2] - center[0]) * 0.091)
              .normalize()
              .toArray(),
          );
        }
      }
      const geom = new T.BufferGeometry();
      geom.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      geom.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
      put(m, geom);
      const path = [...pts, pts[0]];
      for (const [m, d, r] of [
        [paint, -0.017, 0.041],
        [gasket, 0.007, 0.018],
        [trim, 0.013, 0.009],
      ]) {
        const c = new T.CurvePath();
        for (let i = 1; i < path.length; i++)
          c.add(new T.LineCurve3(new T.Vector3(...sideP(...path[i - 1], d)), new T.Vector3(...sideP(...path[i], d))));
        put(m, new T.TubeGeometry(c, detail ? 132 : 76, r, detail ? 10 : 7, true));
      }
    }
    pane(glass, [
      [ws + 0.049, B + 0.028],
      [split - 0.054, B + 0.028],
      [split - 0.054, upper - 0.042],
      [top + 0.055, upper - 0.042],
    ]);
    pane(tint, [
      [split + 0.055, B + 0.028],
      [end - 0.129, B + 0.028],
      [end - 0.129, upper - 0.042],
      [split + 0.055, upper - 0.042],
    ]);
    panel(paint, rr(split, (B + upper) / 2, 0.094, upper - B + 0.034, 0.018));
    panel(paint, rr(end - 0.063, (B + upper) / 2, 0.139, upper - B + 0.031, 0.033));
    line(black, [sideP(split, B, 0.021), sideP(split, upper, 0.021)], 0.005);
    box(paint, s * 0.71, B - 0.002, (ws + end) / 2, 0.05, 0.052, end - ws, 0.014);
    box(gasket, s * 0.735, B + 0.02, (ws + split) / 2, 0.017, 0.022, split - ws, 0.007);
    box(gasket, s * 0.706, upper + 0.01, (roofBack + roofFront) / 2, 0.031, 0.019, roofBack - roofFront, 0.007);
    const mz = ws + 0.184;
    panel(
      black,
      fillet(
        [
          [ws + 0.019, B + 0.007],
          [ws + 0.212, B + 0.007],
          [ws + 0.111, B + 0.189],
        ],
        0.022,
      ),
      0.016,
    );
    beam(trim, [s * 0.724, B + 0.042, mz], [s * 0.804, B + 0.104, mz], 0.032, 16);
    box(roof, s * 0.829, B + 0.153, mz, 0.172, 0.173, 0.121, 0.045);
    box(black, s * 0.829, B + 0.153, mz + 0.05, 0.157, 0.154, 0.026, 0.012);
    box(alloy, s * 0.829, B + 0.153, mz + 0.065, 0.138, 0.133, 0.009, 0.004);
    box(crystal, s * 0.829, B + 0.123, mz - 0.058, 0.122, 0.015, 0.009, 0.004);
  }
  function windowEnd(reverse) {
    const pos = (u, t) => {
      const x = 2 * u - 1;
      return [
        x * mix(0.69, 0.651, t),
        mix(B + 0.008, upper - 0.02, t),
        (reverse ? mix(end + 0.014, end - 0.012, t) : mix(ws, top, t)) + (reverse ? 0.016 : -0.036) * (1 - x * x),
      ];
    };
    sheet(reverse ? tint : glass, detail ? 56 : 26, 14, pos, !reverse);
    for (const e of [0, 1]) {
      const a = pos(e, 0),
        b = pos(e, 1);
      beam(black, a, b, 0.039, 16);
      a[0] += (e * 2 - 1) * 0.023;
      b[0] += (e * 2 - 1) * 0.022;
      beam(paint, a, b, 0.037, 20);
    }
    for (const t of [0, 1])
      tube(
        gasket,
        seq(9, (i) => pos(i / 8, t)),
        0.022,
        36,
      );
  }
  windowEnd(false);
  windowEnd(true);
  for (const s of sides) {
    const x = s * 0.312;
    beam(black, [x + 0.21, B + 0.006, ws - 0.058], [x - 0.055, B + 0.061, ws - 0.037], 0.009);
    beam(trim, [x - 0.266, B + 0.04, ws - 0.055], [x + 0.208, B + 0.099, ws - 0.014], 0.011);
  }
  // Pressed rain gutter, washer jets, latches and mirror glass.
  for (const s of sides) {
    tube(
      gasket,
      [
        [s * 0.708, B + 0.052, ws - 0.014],
        [s * 0.689, upper - 0.053, top - 0.017],
        [s * 0.681, upper - 0.015, top + 0.006],
        [s * 0.681, upper - 0.015, end - 0.105],
      ],
      0.007,
      48,
    );
    box(trim, s * 0.329, H + 0.079, ws - 0.106, 0.036, 0.012, 0.023, 0.006);
    box(black, s * 0.64, 1.028, 0.609, 0.038, 0.037, 0.147, 0.012);
    box(satin, s * 0.614, 1.03, 0.625, 0.015, 0.019, 0.082, 0.007);
    if (detail)
      for (let k = 0; k < 44; k++) {
        const z = 0.035 + k * 0.015;
        box(gasket, s * 0.709, R - 0.073, z, 0.007, 0.008, 0.012);
      }
  }
  // Interior including bolstered seats, round vents, gauges and manual shifter.
  box(black, 0, 0.643, 0.41, 1.321, 0.191, 1.891, 0.041);
  box(trim, 0, B - 0.126, ws + 0.122, 1.354, 0.238, 0.338, 0.052);
  box(black, 0, B - 0.077, ws + 0.306, 1.247, 0.129, 0.062, 0.021);
  for (const s of sides) {
    box(leather, s * 0.681, 0.899, 0.303, 0.061, 0.401, 1.341, 0.023);
    box(satin, s * 0.645, 1.003, 0.476, 0.027, 0.038, 0.167, 0.012);
    for (const zz of [0.388, 1.181]) {
      const x = s * 0.329;
      box(leather, x, 0.781, zz - 0.176, 0.463, 0.134, 0.427, 0.063);
      box(leather, x, 1.021, zz, 0.423, 0.545, 0.142, 0.067, 0.119);
      for (const d of sides) {
        box(trim, x + d * 0.174, 1.004, zz - 0.044, 0.084, 0.457, 0.144, 0.042, 0.115);
        tube(
          stitch,
          [
            [x + d * 0.139, 0.825, zz - 0.099],
            [x + d * 0.139, 1.022, zz - 0.089],
            [x + d * 0.138, 1.198, zz - 0.071],
          ],
          0.002,
        );
        disc(satin, x + d * 0.064, 1.312, zz + 0.032, 0.008, 0.131, "y");
      }
      for (let i = 0; i < 6; i++) box(trim, x, 0.915 + 0.05 * i, zz - 0.083 + i * 0.006, 0.237, 0.009, 0.012, 0.003);
      box(leather, x, 1.409, zz + 0.034, 0.258, 0.191, 0.136, 0.058, 0.12);
    }
    disc(trim, s * 0.543, 1.048, ws + 0.331, 0.067, 0.049);
    ring(satin, s * 0.543, 1.048, ws + 0.361, 0.053, 0.006);
    for (let i = -2; i <= 2; i++) box(black, s * 0.543, 1.048 + i * 0.017, ws + 0.36, 0.079, 0.007, 0.012);
    {
      const x = -0.319 + s * 0.067;
      disc(black, x, 1.061, ws + 0.34, 0.061, 0.048);
      ring(alloy, x, 1.061, ws + 0.371, 0.055, 0.003);
      if (detail)
        for (let k = 0; k < 22; k++) {
          const a = -2.25 + k * 0.21;
          beam(
            alloy,
            [x + 0.041 * sin(a), 1.061 + 0.041 * cos(a), ws + 0.373],
            [x + 0.049 * sin(a), 1.061 + 0.049 * cos(a), ws + 0.373],
            0.001,
            5,
          );
        }
      beam(white, [x, 1.061, ws + 0.375], [x + s * 0.032, 1.084, ws + 0.375], 0.002);
    }
  }
  box(gasket, 0, 1.083, ws + 0.335, 0.276, 0.184, 0.048, 0.014);
  box(lens, 0, 1.084, ws + 0.362, 0.224, 0.136, 0.008, 0.004);
  for (const x of [-0.077, 0, 0.077]) disc(satin, x, 0.931, ws + 0.359, 0.032, 0.028);
  beam(black, [-0.319, 1.003, ws + 0.311], [-0.319, 1.075, ws + 0.487], 0.037);
  put(leather, new T.TorusGeometry(0.156, 0.017, 12, 56).rotateX(-0.32), -0.319, 1.075, ws + 0.487);
  box(trim, -0.319, 1.075, ws + 0.487, 0.131, 0.099, 0.061, 0.027);
  for (const d of sides) beam(steel, [-0.319, 1.075, ws + 0.487], [-0.319 + d * 0.148, 1.091, ws + 0.482], 0.015);
  beam(trim, [0, 0.73, 0.065], [0, 0.962, 0.117], 0.014);
  put(black, new T.SphereGeometry(0.033, 20, 12), 0, 0.965, 0.117);
  box(black, 0, upper - 0.109, top + 0.103, 0.212, 0.073, 0.04, 0.016);
  beam(black, [0, upper, top + 0.083], [0, upper - 0.11, top + 0.103], 0.011);
  // Swing gate, hinge blocks, high brake light and bumper-mounted lamp clusters.
  box(paint, 0, (B + dep) / 2, end - 0.034, 1.472, B - dep + 0.078, 0.148, 0.046);
  box(gasket, 0, 0.919, end + 0.036, 1.245, 0.447, 0.029, 0.014);
  box(paint, 0, 0.919, end + 0.055, 1.226, 0.435, 0.038, 0.017);
  box(paint, 0, 1.106, end + 0.028, 1.274, 0.091, 0.076, 0.027);
  box(paint, 0, upper - 0.003, end - 0.008, 1.287, 0.079, 0.064, 0.026);
  box(black, 0, upper - 0.018, end + 0.033, 0.232, 0.044, 0.038, 0.014);
  box(red, 0, upper - 0.018, end + 0.056, 0.19, 0.024, 0.018, 0.008);
  for (const h of [0.84, 1.424]) {
    box(gasket, 0.645, h, end + 0.046, 0.1, 0.075, 0.043, 0.016);
    disc(trim, 0.65, h, end + 0.067, 0.025, 0.092, "y", 16);
  }
  box(paint, -0.482, 1.035, end + 0.091, 0.139, 0.035, 0.052, 0.015);
  disc(satin, -0.533, 0.979, end + 0.08, 0.009, 0.013);
  box(black, -0.341, B + 0.074, end + 0.059, 0.133, 0.044, 0.054, 0.017);
  beam(trim, [-0.342, B + 0.08, end + 0.08], [0.07, B + 0.108, end + 0.07], 0.01);
  beam(black, [-0.153, B + 0.121, end + 0.069], [0.274, B + 0.125, end + 0.058], 0.012);
  for (let i = 0; i < 8; i++) box(gasket, 0, 1.193 + i * 0.05, end + 0.027 - i * 0.003, 0.924, 0.0013, 0.003);
  lettering(alloy, "SUZUKI", 0.198, 0.038, 0.0041, (u, y) => [-0.477 + u, 0.838 + y, end + 0.082]);
  lettering(alloy, "JIMNY", 0.171, 0.042, 0.0048, (u, y) => [0.464 + u, 0.841 + y, end + 0.082]);
  box(trim, 0, dep + 0.086, Z - 0.112, 1.589, 0.172, 0.224, 0.038);
  box(black, 0, dep + 0.08, Z - 0.005, 0.388, 0.151, 0.04, 0.016);
  box(alloy, 0, dep + 0.084, Z + 0.017, 0.309, 0.128, 0.013, 0.006);
  lettering(black, "JIMNY", 0.24, 0.065, 0.006, (u, y) => [u, dep + 0.082 + y, Z + 0.031]);
  for (const s of sides) {
    const x = s * 0.534,
      h = dep + 0.09;
    box(gasket, x, h, Z - 0.006, 0.362, 0.134, 0.043, 0.019);
    box(ruby, x, h, Z + 0.013, 0.331, 0.108, 0.038, 0.016);
    box(red, x + s * 0.065, h, Z + 0.035, 0.152, 0.074, 0.015, 0.007);
    box(alloy, x - s * 0.058, h, Z + 0.034, 0.067, 0.071, 0.014, 0.005);
    box(orange, x - s * 0.122, h, Z + 0.034, 0.05, 0.071, 0.014, 0.005);
    for (let k = -6; k <= 6; k++) box(crystal, x + k * 0.022, h, Z + 0.047, 0.012, 0.084, 0.006, 0.002);
    box(crystal, x, h, Z + 0.053, 0.307, 0.091, 0.009, 0.004);
  }
  disc(steel, 0.385, dep - 0.068, Z - 0.127, 0.033, 0.187);
  disc(black, 0.385, dep - 0.068, Z - 0.03, 0.027, 0.011);
  const spareZ = end + 0.201,
    spareY = 1.157;
  disc(black, 0, spareY, end + 0.108, 0.169, 0.106);
  disc(roof, 0, spareY, spareZ + 0.121, 0.215, 0.058, "z", 64);
  ring(satin, 0, spareY, spareZ + 0.15, 0.201, 0.004, "z", 64);
  put(roof, new T.SphereGeometry(0.2, 48, 24).scale(1, 1, 0.12), 0, spareY, spareZ + 0.149);
  box(trim, 0, spareY, spareZ + 0.169, 0.384, 0.037, 0.015, 0.007);
  lettering(satin, "SUZUKI", 0.185, 0.021, 0.0025, (u, y) => [u, spareY + y, spareZ + 0.18]);
  flush(body);
  // Model one 15-inch alloy and tyre in local wheel space, then instance it.
  const lathe = (m, p) =>
    put(
      m,
      new T.LatheGeometry(
        p.map(([x, h]) => new T.Vector2(h, x)),
        detail ? 144 : 64,
      ).rotateZ(-PI / 2),
    );
  lathe(rubber, [
    [-0.084, 0.186],
    [-0.098, 0.219],
    [-0.103, 0.256],
    [-0.097, 0.296],
    [-0.088, r - 0.021],
    [-0.072, r - 0.013],
    [0, r - 0.011],
    [0.072, r - 0.013],
    [0.088, r - 0.021],
    [0.097, 0.296],
    [0.103, 0.256],
    [0.098, 0.219],
    [0.084, 0.186],
  ]);
  for (const radius of [0.204, 0.212, 0.278, 0.289]) ring(rubber, radius < 0.23 ? 0.097 : 0.101, 0, 0, radius, 0.002, "x", 64);
  for (let i = 0; i < 50; i++)
    for (const s of sides) {
      const a = (tau * (i + (s > 0 ? 0.47 : 0))) / 50;
      for (const [x, y, tilt] of [
        [0.021, r - 0.007, 0],
        [0.065, r - 0.011, 0.119],
      ]) {
        const shape = [
          [-0.022, -0.013],
          [-0.008, -0.019],
          [0.023, -0.011],
          [0.021, 0.013],
          [0.012, 0.018],
          [-0.022, 0.012],
        ];
        const g = polygon(shape, detail ? 0.011 : 0.013, detail ? 0.0014 : 0)
          .rotateX(-PI / 2)
          .rotateY(s * 0.24)
          .rotateZ(-s * tilt)
          .translate(s * x, y, 0);
        put(rubber, g.rotateX(a + (x > 0.05 ? 0.033 : 0)));
        if (detail)
          for (const d of sides)
            put(
              rubber,
              new T.BoxGeometry(0.029, 0.002, 0.002)
                .rotateY(s * 0.23)
                .translate(s * x, y + 0.006, d * 0.007)
                .rotateX(a + (x > 0.05 ? 0.033 : 0)),
            );
      }
      put(
        rubber,
        new T.BoxGeometry(0.017, 0.03, 0.026)
          .rotateZ(s * 0.34)
          .translate(s * 0.086, r - 0.029, 0)
          .rotateX(a + 0.033),
      );
      if (detail)
        put(
          rubber,
          new RoundedBoxGeometry(0.006, 0.023, 0.014, 1, 0.002)
            .rotateZ(s * 0.23)
            .translate(s * 0.097, r - 0.048, 0.005)
            .rotateX(a + 0.033),
        );
    }
  for (const s of sides)
    lettering(trim, s === 1 ? "ALL TERRAIN" : "SIERRA", s === 1 ? 0.467 : 0.294, 0.03, 0.0031, (u, y) => {
      const a = (s === 1 ? 0 : PI) - u / 0.247;
      return [0.103, (0.246 + y) * cos(a), (0.246 + y) * sin(a)];
    });
  lathe(rim, [
    [-0.086, 0.193],
    [-0.079, 0.198],
    [0.086, 0.196],
    [0.101, 0.192],
    [0.101, 0.174],
    [0.082, 0.163],
    [-0.074, 0.174],
    [-0.086, 0.193],
  ]);
  ring(alloy, 0.102, 0, 0, 0.189, 0.0035, "x", 56);
  ring(satin, 0.099, 0, 0, 0.174, 0.003, "x", 56);
  disc(steel, 0.002, 0, 0, 0.145, 0.026, "x", 48);
  disc(satin, 0.017, 0, 0, 0.132, 0.012, "x", 48);
  box(ruby, 0.037, 0.004, -0.118, 0.039, 0.107, 0.044, 0.018);
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    for (const d of sides) {
      const pts = [
        [d * 0.002, 0.047],
        [d * 0.035, 0.048],
        [d * 0.052, 0.129],
        [d * 0.081, 0.163],
        [d * 0.045, 0.176],
        [d * 0.015, 0.113],
      ];
      put(
        rim,
        polygon(fillet(pts, 0.006, 3), 0.026, 0.002)
          .rotateY(PI / 2)
          .rotateZ(-0.125)
          .translate(0.059, 0, 0)
          .rotateX(a),
      );
      put(
        satin,
        polygon(
          [
            [d * 0.019, 0.072],
            [d * 0.025, 0.072],
            [d * 0.062, 0.166],
            [d * 0.051, 0.171],
          ],
          0.004,
        )
          .rotateY(PI / 2)
          .rotateZ(-0.125)
          .translate(0.076, 0, 0)
          .rotateX(a),
      );
    }
    put(rim, new T.BoxGeometry(0.029, 0.063, 0.058).translate(0.073, 0.059, 0).rotateX(a));
    disc(gasket, 0.095, 0.059 * cos(a), 0.059 * sin(a), 0.015, 0.013, "x", 14);
    disc(alloy, 0.105, 0.059 * cos(a), 0.059 * sin(a), 0.01, 0.011, "x", 6);
  }
  disc(rim, 0.073, 0, 0, 0.077, 0.042, "x", 48);
  disc(black, 0.098, 0, 0, 0.044, 0.018, "x", 36);
  ring(satin, 0.108, 0, 0, 0.041, 0.003, "x", 32);
  lettering(alloy, "S", 0.043, 0.038, 0.004, (u, y) => [0.111, y, -u]);
  if (detail)
    for (let i = 0; i < 48; i++) {
      const a = (tau * i) / 48;
      disc(black, 0.024, 0.122 * cos(a), 0.122 * sin(a), 0.003, 0.005, "x", 8);
    }
  flush(wheel);
  for (const [i, w] of v.wheels.entries()) {
    const hub = wheel.clone();
    hub.name = ["FL", "FR", "RL", "RR"][i];
    hub.position.set(w.lx, r, w.lz);
    if (w.left) hub.rotation.y = PI;
    root.add(hub);
  }
  const spare = wheel.clone();
  spare.name = "Spare";
  spare.rotation.y = -PI / 2;
  spare.position.set(0, spareY, spareZ);
  body.add(spare);
  return root;
}
