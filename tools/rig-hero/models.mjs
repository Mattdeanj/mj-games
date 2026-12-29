// Offline asset source. Metres, Y up, front -Z, ground Y=0. See docs/rig-hero.md.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import fs from "node:fs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const { PI, sin, cos, min, max } = Math,
  sides = [-1, 1];
const vec = (...a) => new T.Vector3(...a);
function build(rig) {
  const v = new Vehicle(rig, []),
    { w, hood: H, belt: B, roof: R } = rig;
  const F = v.noseZ,
    Z = v.tailZ,
    A = -v.a,
    D = v.b,
    r = v.r,
    M = (A + D) / 2;
  const is = (id) => rig.id === id,
    open = rig.type === "open",
    cyber = rig.type === "cyber",
    pickup = !!rig.cab;
  const jl = is("jeep-wrangler-jl"),
    br = is("ford-bronco"),
    g = is("mercedes-g-class"),
    hum = is("humvee"),
    fj = is("toyota-fj40"),
    k5 = is("chevy-k5"),
    lc = is("toyota-older"),
    classic = is("defender-classic"),
    octa = is("defender-new"),
    jim = is("suzuki-jimny"),
    trd = is("toyota-trd-pro"),
    gx = is("lexus-gx"),
    riv = is("rivian-r1t"),
    gmc = is("gmc-hummer-ev");
  const group = (name) => Object.assign(new T.Group(), { name });
  const root = group(rig.id),
    body = group("Body");
  root.add(body);
  function material(name, color, metalness = 0, roughness = 0.5, extra = {}) {
    return new T.MeshPhysicalMaterial({ name, color, metalness, roughness, ...extra });
  }
  const paint = material("Paint", rig.color, cyber ? 0.85 : 0.32, cyber ? 0.34 : 0.27, {
    clearcoat: cyber ? 0 : 1,
    clearcoatRoughness: 0.14,
  });
  const top = rig.top ? material("Roof", rig.top, 0.1, 0.45) : paint;
  const glass = material("Glass", 0x253d52, 0.45, 0.082, {
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    side: open ? T.DoubleSide : T.FrontSide,
    ...(open && { transparent: true, opacity: 0.45 }),
  });
  const trim = material("Trim", 0x202329, 0.12, 0.56),
    rubber = material("Rubber", 0x242426, 0, 0.91);
  const silver = material("Alloy", 0xb5bbc1, 0.8, 0.27),
    steel = material("Gunmetal", 0x42454a, 0.62, 0.37);
  const lamp = (name, color, n) => material(name, color, 0.15, 0.2, { emissive: color, emissiveIntensity: n });
  const red = lamp("Tail", 0xff1420, 0.62),
    white = lamp("Daylight", 0xe4f6ff, 2.2),
    amber = lamp("Amber", 0xff750a, 0.85);
  const rim = material(
    "Rim",
    open ? rig.color : classic || fj ? 0xf6f2dc : hum ? rig.color : k5 || lc ? 0xbbc0c1 : jl ? 0x9d8155 : 0x424650,
    0.61,
    0.33,
  );
  // Batch in object space by finish. Wheels instance one set of buffers.
  let batch = new Map();
  function put(mat, geo, x = 0, y = 0, z = 0) {
    if (!batch.has(mat)) batch.set(mat, []);
    geo.deleteAttribute("uv");
    geo.clearGroups();
    geo.translate(x, y, z);
    batch.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function flush(node) {
    for (const [mat, list] of batch) {
      const geo = mergeVertices(mergeGeometries(list), 0.00001);
      // Subtle pressed curvature on door skins.
      if (node === body && mat === paint && !cyber) {
        const { position: p, normal: n } = geo.attributes;
        for (let i = 0; i < p.count; i++) {
          if (Math.abs(n.getX(i)) > 0.99 && Math.abs(Math.abs(p.getX(i)) - half - 0.022) < 0.001) {
            n.setY(i, (p.getY(i) - B + 0.28) * 0.53);
            n.setZ(i, (p.getZ(i) - M) * 0.035);
          }
        }
        geo.normalizeNormals();
      }
      const idx = geo.index.array,
        clean = [];
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i],
          b = idx[i + 1],
          c = idx[i + 2];
        if (a !== b && a !== c && b !== c) clean.push(a, b, c);
      }
      geo.setIndex(clean);
      node.add(Object.assign(new T.Mesh(geo, mat), { name: node.name + "_" + mat.name }));
    }
    batch.clear();
  }
  function box(mat, x, y, z, l, h, d, bevel = 0, rx = 0, rz = 0) {
    const geo = bevel ? new RoundedBoxGeometry(l, h, d, 1, bevel) : new T.BoxGeometry(l, h, d);
    put(mat, geo.rotateX(rx).rotateZ(rz), x, y, z);
  }
  function disk(mat, x, y, z, rad, depth, axis = "z", n = 24) {
    const geo = new T.CylinderGeometry(rad, rad, depth, n);
    if (axis === "z") geo.rotateX(PI / 2);
    if (axis === "x") geo.rotateZ(PI / 2);
    put(mat, geo, x, y, z);
  }
  function rod(mat, a, b, d, n = 6) {
    const dir = vec(...b).sub(vec(...a)),
      mid = vec(...a).lerp(vec(...b), 0.5);
    const geo = new T.CylinderGeometry(d, d, dir.length(), n);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), dir.normalize()));
    put(mat, geo, ...mid.toArray());
  }
  function quad(mat, a, b, c, d) {
    // Use a shallow crown to get a moving reflection across each pane.
    const center = vec(...a)
      .add(vec(...b))
      .add(vec(...c))
      .add(vec(...d))
      .multiplyScalar(0.25);
    const out = vec(...b)
      .sub(vec(...a))
      .cross(vec(...d).sub(vec(...a)))
      .normalize();
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    const normals = [a, b, c, a, c, d].flatMap((p) =>
      out
        .clone()
        .addScaledVector(vec(...p).sub(center), 0.113)
        .normalize()
        .toArray(),
    );
    geo.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    put(mat, geo);
  }
  // Longitudinal profiles specified as (z,y) pairs.
  function side(mat, points, width, x = 0, bevel = 0) {
    const shape = new T.Shape(points.map(([z, y]) => new T.Vector2(-z, y)));
    const geo = new T.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: !!bevel,
      bevelSegments: 2,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    put(mat, geo.translate(0, 0, -width / 2).rotateY(PI / 2), x);
  }
  const narrow = jl || open || classic || fj || g;
  const half = w / 2 - (narrow ? 0.128 : br ? 0.14 : rig.flares ? 0.09 : 0.054);
  const sill = v.hBelly + 0.095,
    fa = v.hApp,
    ra = v.hDep;
  const arch = r + 0.095,
    flare = cyber || gmc || hum || jim ? 4 : jl || br || classic || trd || gx ? 6 : 14;
  function curve(z, radius) {
    return Array.from({ length: flare + 1 }, (_, i) => {
      const angle = (PI * i) / flare;
      return [z - radius * cos(angle), r + 0.048 + radius * sin(angle)];
    });
  }
  const front = F + 0.105,
    rear = Z - 0.105;
  const cut = (z, lo, hi) => curve(z, arch).map(([p, y], i) => [p, i === 0 ? lo : i === flare ? hi : y]);
  const nose = max(fa + 0.065, r + 0.07),
    tail = max(ra + 0.06, r + 0.07);
  const outline = [
    [front, nose],
    ...cut(A, nose, sill),
    ...cut(D, sill, tail),
    [rear, tail],
    [rear, B - 0.052],
    [D, B - 0.022],
    [A + rig.ws, B - 0.022],
    [A + 0.22, H - 0.026],
    [front, H - 0.066],
  ];
  side(paint, outline, half * 2, 0, 0.022);
  box(steel, 0, v.hBelly + 0.05, M, w * 0.54, 0.1, rig.wb * 0.56, 0.018);
  const bumper = classic || open || k5 || fj || lc || g ? silver : steel;
  for (const [z, y, dir] of [
    [F, fa, -1],
    [Z, ra, 1],
  ]) {
    box(bumper, 0, y + 0.083, z - dir * 0.115, w - 0.06, 0.166, 0.23, 0.038);
    box(trim, 0, y + 0.135, z - dir * 0.026, w - 0.18, 0.026, 0.042);
    for (const s of sides) {
      box(trim, s * w * 0.335, y + 0.095, z - dir * 0.11, 0.19, 0.18, 0.218, 0.03);
      if (jl || br || trd || gmc || octa) box(jl ? rim : red, s * w * 0.27, y + 0.065, z - dir * 0.034, 0.074, 0.058, 0.068, 0.012);
    }
  }
  for (const s of sides) {
    for (const z of [A, D]) {
      const inner = curve(z, arch - 0.009),
        outer = curve(z, arch + 0.064);
      // Trim the ends where a steep departure line cuts through the arch.
      for (const path of [inner, outer])
        for (const p of path) {
          const t = z === A ? A - p[0] : p[0] - D;
          p[1] = max(p[1], t > 0 ? ((z === A ? fa : ra) * t) / (z === A ? rig.fo : rig.ro) + 0.045 : sill);
        }
      side(open ? paint : trim, [...inner, ...outer.reverse()], w / 2 - half + 0.02, s * ((w / 2 + half) / 2 - 0.01), 0.007);
    }
    box(trim, s * (half + 0.035), sill - 0.013, M, 0.132, 0.064, rig.wb - 2 * arch - 0.12, 0.018);
  }
  // Raised centre stamping and bonnet details.
  const hoodEnd = A + rig.ws,
    hoodLen = hoodEnd - front;
  if (!cyber) {
    box(paint, 0, H - 0.031, (front + hoodEnd) / 2, w * (narrow ? 0.59 : 0.69), 0.104, hoodLen - 0.04, 0.045, -0.032);
    if (jl || trd || gmc || hum) {
      box(paint, 0, H + 0.037, A + 0.19, w * 0.38, 0.105, 0.74, 0.045, -0.075);
      box(trim, 0, H + 0.067, A - 0.166, w * 0.32, 0.045, 0.034, 0.013);
    }
    if (hum || classic || octa || br)
      for (const s of sides)
        for (let i = 0; i < 7; i++) box(trim, s * w * 0.318, H + 0.037, hoodEnd - 0.41 + i * 0.044, 0.175, 0.018, 0.02);
  }
  // Cabin glazing follows the A and D pillars. Pillar spacing, taper and
  // rear quarter windows vary independently from the wheelbase.
  const ws = hoodEnd,
    end = pickup ? ws + rig.cab : Z - 0.096;
  const peak = ws + rig.rake,
    back = hum ? D - 0.25 : end - rig.tail;
  const base = half - 0.012,
    cap = base - (narrow || jim || hum ? 0.034 : cyber ? 0.028 : riv || lc || trd ? 0.137 : 0.082);
  const y0 = B - 0.023,
    y1 = R - 0.061;
  const windshield = (x0, x1, y, z, yt, zt) => {
    quad(glass, [x0, y, z], [-x0, y, z], [-x1, yt, zt], [x1, yt, zt]);
    for (const s of sides) rod(paint, [s * x0, y, z], [s * x1, yt, zt], 0.041, 8);
    rod(trim, [-x0, y, z], [x0, y, z], 0.03);
    rod(open ? paint : trim, [-x1, yt, zt], [x1, yt, zt], 0.035);
  };
  windshield(base, cap, y0, ws, y1, peak);
  for (const s of sides) {
    const p = (x, t) => [x, y0 + (y1 - y0) * t, ws + (peak - ws) * t - 0.028];
    if (!cyber || s === -1) {
      rod(trim, p(s * 0.32, 0.025), p(s * 0.32 - 0.26, 0.123), 0.012);
      rod(trim, p(s * 0.32 - 0.49, 0.102), p(s * 0.32 + 0.124, 0.157), 0.015);
    }
  }
  if (open) {
    rod(paint, [0, y0, ws], [0, y1, peak], 0.024);
    for (const s of sides) {
      box(trim, s * 0.337, B + 0.15, ws + 0.67, 0.47, 0.456, 0.109, 0.049, -0.14);
      box(trim, s * 0.337, B + 0.029, ws + 0.45, 0.47, 0.11, 0.44, 0.042);
      box(paint, s * base, B, ws + 1.35, 0.089, 0.218, 0.82, 0.022);
    }
    box(paint, 0, B + 0.019, end - 0.04, base * 2, 0.195, 0.099, 0.02);
    put(trim, new T.TorusGeometry(0.18, 0.018, 6, 24).rotateX(-0.63), -0.33, B + 0.225, ws + 0.29);
    rod(steel, [-0.33, B, ws + 0.1], [-0.33, B + 0.225, ws + 0.29], 0.034);
  } else if (cyber) {
    for (const s of sides) {
      const x = s * (base + 0.013);
      side(
        paint,
        [
          [F + 0.09, H - 0.09],
          [ws, B],
          [D - 0.15, B + 0.16],
          [end, B + 0.19],
          [end, B - 0.11],
        ],
        0.081,
        s * (base - 0.018),
      );
      side(
        paint,
        [
          [D - 0.15, B + 0.16],
          [D - 0.44, R - (D - 0.44 - peak) * 0.131],
          [end, B + 0.19],
        ],
        0.085,
        s * (base - 0.02),
      );
      const p = [x, B, ws],
        q = [x, B + 0.16, D - 0.15],
        u = [x, R - 0.028, peak],
        t = [x, R - (D - 0.44 - peak) * 0.131, D - 0.44];
      if (s < 0) quad(glass, p, q, t, u);
      else quad(glass, q, p, u, t);
      rod(trim, u, t, 0.032);
      rod(trim, [x, B + 0.08, peak + 0.18], [x, R - 0.07, peak + 0.18], 0.035);
      rod(paint, p, u, 0.038);
      for (const z of [ws + 0.32, peak + 0.18, D - 0.34])
        rod(
          trim,
          [s * (half + 0.025), B, z],
          [s * (half + 0.025), max(sill + 0.04, r + (Math.abs(z - D) < arch ? arch + 0.092 : 0.04)), z],
          0.006,
        );
    }
    const angle = Math.atan2(R - B - 0.18, end - peak);
    for (const s of sides) rod(paint, [s * base, R - 0.022, peak], [s * base, B + 0.175, end], 0.034);
    box(steel, 0, (R + B + 0.18) / 2, (peak + end) / 2, base * 2, 0.05, (end - peak) / cos(angle), 0, angle);
    box(paint, 0, B + 0.07, end, base * 2, 0.219, 0.129);
    for (let i = 0; i < 17; i++) {
      const z = D - 0.51 + 0.086 * i;
      box(trim, 0, R + 0.025 - (z - peak) * Math.tan(angle), z, base * 1.89, 0.016, 0.017, 0, angle);
    }
  } else {
    const two = fj || k5 || classic || jim;
    const mid = ws + (two ? 1.12 : hum ? 0.905 : 1.025);
    const quarter = min(end - 0.33, mid + (gx || trd ? 0.93 : 0.89));
    const roofMat = k5 ? paint : top;
    const roofEnd = back + 0.045;
    box(roofMat, 0, R - 0.052, (peak + roofEnd) / 2, cap * 2 + 0.09, 0.104, roofEnd - peak + 0.13, 0.046);
    if (k5) box(top, 0, R - 0.049, (mid + roofEnd) / 2, cap * 2 + 0.103, 0.105, roofEnd - mid + 0.11, 0.04);
    if (!k5 && !g && !riv)
      for (let i = -3; i <= 3; i++) box(top, i * cap * 0.23, R + 0.002, (peak + back) / 2, 0.033, 0.013, back - peak - 0.26, 0.006);
    const glassEnd = hum ? back + 0.04 : end;
    for (const s of sides) {
      // A narrow inset shoulder picks up a highlight below the glazing.
      const x = s * (half + 0.02);
      box(paint, x, B - 0.075, (ws + rear) / 2, 0.028, 0.052, rear - ws - 0.04, 0.013);
      const doorStart = ws + 0.048;
      rod(trim, [x + s * 0.005, B - 0.069, doorStart], [x + s * 0.005, sill + 0.018, doorStart], 0.007);
      if (jl || br || classic || g || trd || octa) {
        box(trim, x, B - 0.176, ws - 0.117, 0.031, 0.068, 0.173, 0.012);
        for (let i = 0; i < 4; i++) box(steel, x + s * 0.017, B - 0.176, ws - 0.173 + i * 0.037, 0.016, 0.05, 0.011);
      }
      if (jl || br || classic || g) {
        box(paint, s * (half + 0.047), r + arch + 0.101, A, 0.151, 0.079, arch * 1.66, 0.027);
        box(trim, x, H - 0.114, A - 0.28, 0.058, 0.147, 0.054, 0.015);
      }
      const start = [s * base, y0, ws],
        finish = [s * base, y0, glassEnd],
        upper = [s * cap, y1, back],
        leading = [s * cap, y1, peak];
      if (s < 0) quad(glass, start, finish, upper, leading);
      else quad(glass, finish, start, leading, upper);
      rod(trim, start, finish, 0.036);
      rod(trim, leading, upper, 0.032);
      const pillar = (z, zt, l, mat) => {
        const tilt = Math.atan2(base - cap, y1 - y0);
        box(
          mat,
          (s * (base + cap)) / 2,
          (y0 + y1) / 2,
          (z + zt) / 2,
          0.077,
          (y1 - y0) / cos(tilt) + 0.012,
          l,
          0.014,
          Math.atan2(zt - z, y1 - y0),
          s * tilt,
        );
      };
      pillar(mid, mid, hum ? 0.16 : 0.112, rig.flat || fj ? paint : trim);
      if (!two && !pickup && !hum)
        pillar(quarter, quarter + 0.046, octa ? 0.33 : trd ? 0.188 : 0.119, octa || jl || trd ? paint : trim);
      pillar(glassEnd - 0.057, back - 0.057, fj || classic ? 0.226 : 0.145, rig.top ? top : paint);
      if (fj || classic || k5) rod(top, [s * base, y0, mid], [s * base, y0, glassEnd], 0.045);
      if (g || k5 || lc || gx) rod(silver, [s * base, y0 + 0.03, ws], [s * base, y0 + 0.03, glassEnd], 0.013);
      for (const z of two ? [mid] : [mid, hum ? back : quarter]) {
        const x = s * (half + 0.027);
        const low = max(sill + 0.02, r + 0.065 + Math.sqrt(max(0, (arch + 0.06) ** 2 - (z - D) ** 2)));
        rod(trim, [x, low, z], [x, B - 0.052, z], 0.008);
        box(g || k5 || lc ? silver : trim, x, B - 0.13, z - 0.144, 0.055, 0.041, 0.19, 0.015);
        if (jl || classic || g || hum)
          for (const y of [B - 0.22, B - 0.402]) box(paint, x, y, z - 0.853, 0.05, 0.059, 0.078, 0.008);
        if (hum) {
          rod(paint, [x, sill + 0.18, z - 0.66], [x, B - 0.14, z - 0.08], 0.03);
          rod(paint, [x, B - 0.14, z - 0.66], [x, sill + 0.18, z - 0.08], 0.03);
        }
      }
      if (g || k5 || lc || classic)
        box(k5 ? top : trim, s * (half + 0.023), B - 0.212, M, 0.031, k5 ? 0.147 : 0.055, rear - front - 0.1, 0.013);
    }
    if (hum) {
      const a = Math.atan2(y1 - y0, end - back);
      box(paint, 0, (y1 + y0) / 2, (end + back) / 2, 2 * base, 0.062, (end - back) / cos(a), 0.02, a);
      for (const s of sides)
        side(
          paint,
          [
            [back, y0],
            [back, y1],
            [end, y0],
          ],
          0.06,
          s * base,
        );
      box(glass, 0, (y1 + y0) / 2 + 0.043, (end + back) / 2, 1, 0.034, 0.35, 0, a);
    } else {
      quad(glass, [-base, y0, end], [base, y0, end], [cap, y1, back], [-cap, y1, back]);
      rod(trim, [-base, y0, end], [base, y0, end], 0.027);
      if (fj) rod(top, [0, y0, end], [0, y1, back], 0.035);
      if (!pickup) {
        rod(trim, [-0.03, y0 + 0.059, end + 0.025], [0.495, y0 + 0.095, end + 0.025 - 0.07 * rig.tail], 0.012);
        box(top, 0, R - 0.055, back + 0.054, cap * 1.94, 0.065, 0.133, 0.024);
        if (!two) box(red, 0, R - 0.067, back + 0.119, 0.39, 0.031, 0.016, 0.007);
      }
    }
    if (pickup) {
      box(trim, 0, B + 0.016, (end + rear) / 2, base * 2, 0.049, rear - end, 0.021);
      for (const s of sides) box(paint, s * base, B + 0.053, (end + rear) / 2, 0.117, 0.13, rear - end, 0.028);
      for (let i = 0; i < 12; i++) box(steel, 0, B + 0.044, end + ((rear - end) * (i + 0.5)) / 12, base * 1.88, 0.011, 0.019);
      if (gmc)
        for (const s of sides)
          side(
            top,
            [
              [end - 0.1, B],
              [end - 0.1, R - 0.063],
              [end + 0.59, B],
            ],
            0.16,
            s * (base - 0.075),
          );
    }
  }
  for (const s of sides) {
    const x = s * (w / 2 + 0.064);
    rod(trim, [s * base, B, ws + 0.11], [x, B + 0.11, ws + 0.156], 0.033);
    box(narrow ? trim : paint, x, B + 0.146, ws + 0.16, 0.219, 0.144, 0.127, 0.041);
    box(silver, x, B + 0.146, ws + 0.223, 0.175, 0.105, 0.012, 0.005);
  }
  // Front fascia. Recess the grille between bezels, with model-specific
  // headlamp patterns and separate running lights.
  const face = F + 0.06,
    ht = H - 0.19,
    round = rig.round || classic || hum;
  const plate = (x, y, z, dir) => {
    box(trim, x, y, z, 0.318, 0.144, 0.018, 0.008);
    box(silver, x, y, z + dir * 0.011, 0.294, 0.116, 0.009);
    for (let i = 0; i < 7; i++) box(trim, x + (i - 3) * 0.033, y, z + dir * 0.018, i % 3 ? 0.021 : 0.011, 0.057, 0.007);
  };
  const panel = rig.ev ? paint : fj ? top : br || g || hum || jim || gx || trd ? trim : paint;
  const chin = min(H - 0.17, fa + 0.14);
  box(panel, 0, (chin + H - 0.028) / 2, face, half * 2 - 0.01, H - 0.028 - chin, 0.107, 0.033);
  if (!rig.ev) {
    const width = half * (round ? 1.09 : 0.96),
      n = open ? 9 : jim ? 5 : g ? 15 : 7;
    if (!jl && !open && !jim && !hum) box(trim, 0, ht, face - 0.056, width, 0.24, 0.027, 0.012);
    if (jl || open || jim || hum || g) {
      for (let i = 0; i < n; i++)
        box(
          g ? silver : trim,
          ((i - (n - 1) / 2) * width) / n,
          ht,
          face - 0.068 + 0.023,
          g ? 0.017 : (width / n) * 0.65,
          0.247,
          0.076,
          0.027,
        );
    } else {
      for (let i = 0; i < (gx ? 7 : 4); i++)
        box(k5 || lc || fj || classic ? silver : steel, 0, ht - 0.09 + i * (gx ? 0.031 : 0.059), face - 0.077, width, 0.018, 0.012);
    }
    if (gx || trd || octa || lc || k5) {
      const gw = trd ? 0.99 : gx ? 1.125 : octa ? 0.89 : 0.83;
      const gy = trd || gx ? ht - 0.089 : ht;
      const gh = trd || gx ? 0.405 : 0.24;
      box(trim, 0, gy, F + 0.017, gw, gh, 0.088, 0.04);
      for (let i = 0; i < (gx ? 7 : 4); i++)
        box(k5 || lc ? silver : steel, 0, gy - gh * 0.37 + (i * gh * 0.74) / (gx ? 6 : 3), F - 0.033, gw - 0.053, 0.018, 0.023);
      if (trd || gx)
        for (const s of sides) {
          box(paint, s * 0.676, gy - 0.161, F + 0.014, 0.226, 0.195, 0.151, 0.037, 0, s * 0.29);
          box(trim, s * 0.676, gy - 0.162, F - 0.064, 0.134, 0.104, 0.031, 0.014);
          box(white, s * 0.676, gy - 0.162, F - 0.081, 0.077, 0.036, 0.018, 0.008);
        }
    }
    if (g) {
      disk(silver, 0, ht, F - 0.034, 0.111, 0.018);
      disk(trim, 0, ht, F - 0.045, 0.099, 0.013);
      for (let i = 0; i < 3; i++)
        rod(silver, [0, ht, F - 0.055], [0.09 * sin((i * 2 * PI) / 3), ht + 0.09 * cos((i * 2 * PI) / 3), F - 0.055], 0.009);
    }
    if (jl || br || g || gx || trd || octa || gmc || riv) {
      box(steel, 0, fa + 0.065, F - 0.008, 0.793, 0.106, 0.046, 0.019);
      for (let i = -3; i <= 3; i++) box(trim, i * 0.09, fa + 0.065, F - 0.033, 0.057, 0.039, 0.009);
      for (const s of sides) disk(white, s * w * 0.379, fa + 0.082, F - 0.009, 0.045, 0.023);
    }
    if (br || trd) for (let i = -1; i <= 1; i++) box(amber, i * 0.156, H - 0.062, F + 0.002, 0.056, 0.027, 0.028);
  }
  for (const s of sides) {
    const x = s * half * 0.759;
    if (round) {
      disk(trim, x, ht, face - 0.054, 0.144, 0.051);
      disk(silver, x, ht, face - 0.081, 0.119, 0.016);
      disk(white, x, ht, face - 0.093, 0.105, 0.013);
      if (jl || g || br || jim) disk(steel, x, ht, face - 0.103, 0.082, 0.014);
      if (br) box(amber, x - s * 0.098, ht, face - 0.117, 0.298, 0.034, 0.018, 0.008);
      else box(amber, s * (half + 0.023), ht - 0.104, front + 0.02, 0.087, 0.048, 0.106, 0.013);
    } else if (riv) {
      box(trim, x, ht, F + 0.005, 0.158, 0.326, 0.066, 0.033);
      box(white, x, ht, F - 0.023, 0.133, 0.296, 0.084, 0.042);
      box(glass, x, ht, F - 0.065, 0.079, 0.217, 0.053, 0.026);
    } else if (!cyber) {
      box(trim, x, ht, F + 0.025, 0.397, 0.185, 0.089, 0.036);
      box(white, x, ht + 0.038, F - 0.021, 0.339, k5 || lc ? 0.089 : 0.031, 0.027, 0.01);
      for (let i = -1; i <= 1; i++) box(silver, x + i * 0.098, ht - 0.038, F - 0.021, 0.076, 0.047, 0.021, 0.009);
      box(amber, x + s * 0.172, ht, F - 0.025, 0.021, 0.114, 0.019);
      if (trd || gx) box(white, x + s * 0.142, ht - 0.018, F - 0.033, 0.025, 0.122, 0.024);
      if (octa) disk(white, x, ht, F - 0.037, 0.062, 0.016);
    }
  }
  if (rig.ev) box(white, 0, cyber ? H - 0.064 : ht + 0.041, F - 0.001, w * 0.89, cyber ? 0.035 : 0.062, 0.054, 0.016);
  if (gmc) for (let i = -3; i <= 3; i++) box(steel, 0.143 * i, ht + 0.04, F - 0.031, 0.107, 0.056, 0.029);
  // Tailgate, lamp lenses, recessed handle, split doors and tow receiver.
  const tz = Z - 0.062,
    ty = B - 0.184;
  box(paint, 0, (tail + B) / 2, tz, half * 1.94, B - tail - 0.01, 0.092, 0.031);
  for (const s of sides) box(trim, s * half * 0.696, (tail + B) / 2, tz + 0.047, 0.009, B - tail - 0.045, 0.005);
  if (riv || gx || cyber) {
    box(trim, 0, B - 0.093, tz + 0.041, half * 1.97, 0.101, 0.065, 0.023);
    box(red, 0, B - 0.093, tz + 0.077, half * 1.92, 0.037, 0.021, 0.009);
    if (riv) for (const s of sides) box(red, s * (half + 0.022), B - 0.093, rear - 0.078, 0.019, 0.038, 0.221);
  } else
    for (const s of sides) {
      const x = s * half * 0.837;
      if (classic || fj || open || hum) {
        for (let i = 0; i < 2; i++) {
          disk(trim, x, ty - i * 0.104, tz + 0.041, 0.054, 0.049);
          disk(i ? red : amber, x, ty - i * 0.104, tz + 0.071, 0.043, 0.023);
        }
      } else if (octa) {
        for (let i = 0; i < 2; i++) {
          box(trim, x, ty - i * 0.153, tz + 0.045, 0.156, 0.152, 0.068, 0.03);
          box(red, x, ty - i * 0.153, tz + 0.083, 0.124, 0.119, 0.022, 0.01);
          box(glass, x, ty - i * 0.153, tz + 0.099, 0.079, 0.075, 0.019, 0.009);
          disk(red, x + s * 0.122, ty - i * 0.153, tz + 0.06, 0.025, 0.031);
        }
      } else {
        const wide = g || jim || trd,
          lh = wide ? 0.11 : br || gmc || k5 ? 0.315 : 0.229,
          lw = wide ? 0.272 : jl ? 0.171 : 0.138;
        const y = wide ? ra + 0.099 : ty;
        const t = wide ? Z : tz + 0.05;
        box(trim, x, y, t, lw + 0.04, lh + 0.041, 0.079, 0.027);
        box(red, x, y, t + 0.04, lw, lh, 0.046, 0.018);
        box(br || jl || gmc ? trim : silver, x, y, t + 0.066, lw * 0.67, lh * (br || jl || gmc ? 0.62 : 0.212), 0.017, 0.007);
        if (jl || br || gmc) box(silver, x, y - 0.014, t + 0.077, lw * 0.46, 0.027, 0.013);
        if (lc || k5) box(amber, x, y + 0.073, t + 0.067, lw, 0.051, 0.018);
      }
    }
  if (!rig.spare) {
    box(trim, 0, ty + 0.091, tz + 0.049, half * 1.38, 0.016, 0.02);
    if (!rig.ev) box(silver, 0, ty + 0.076, tz + 0.053, half * 0.96, 0.016, 0.019);
    box(trim, 0, ty + 0.015, tz + 0.046, 0.305, 0.049, 0.043, 0.012);
    plate(0, max(ra + 0.095, ty - 0.147), Z, 1);
  } else plate(-half * 0.61, ra + 0.083, Z, 1);
  box(steel, 0, ra + 0.033, Z, 0.132, 0.101, 0.062, 0.01);
  box(trim, 0, ra + 0.033, Z + 0.034, 0.079, 0.064, 0.015);
  if (!rig.ev)
    for (const s of g ? sides : [-1]) {
      disk(steel, s * half * 0.68, ra + 0.037, Z - 0.03, 0.047, 0.131);
      disk(trim, s * half * 0.68, ra + 0.037, Z + 0.038, 0.036, 0.011);
    }
  if (rig.rack) {
    const len = min(1.84, back - peak - 0.12),
      center = (back + peak) / 2;
    for (const s of sides) {
      for (const i of sides) box(trim, s * cap * 0.9, R + 0.051, center + i * len * 0.42, 0.052, 0.093, 0.068);
      box(trim, s * cap * 0.9, R + 0.106, center, 0.051, 0.047, len, 0.021);
    }
    for (let i = -3; i <= 3; i++) box(trim, 0, R + 0.09, center + i * len * 0.158, cap * 1.84, 0.033, 0.042);
  }
  if (rig.lightbar) {
    box(trim, 0, R + 0.063, peak + 0.06, w * 0.68, 0.091, 0.113, 0.021);
    for (let i = -8; i <= 8; i++) box(white, i * w * 0.038, R + 0.065, peak, 0.067, 0.046, 0.018);
  }

  // ---- Detail pass (2026-12-24, the owner asked for these ten to be finished and unlocked): what the tyres hang
  // from, what turns them, and the small fittings each rig is known by. Nothing here sits below the belly line.
  {
    const lx = v.wheels[1].lx,
      ev = !!rig.ev,
      old = open || fj || k5 || classic || lc,
      leaf = open || fj || k5,
      belly = v.hBelly;
    const chrome = material("Chrome", 0xdfe3e6, 1, 0.12),
      hook = material("Hook", gmc ? 0xd21a1a : riv ? 0x2f9a48 : 0x3a3d42, 0.4, 0.45),
      damper = material("Damper", old ? 0xe6e2d6 : 0xd8b21a, 0.3, 0.45),
      spring = material("Spring", old ? 0x1c1d20 : octa || trd ? 0xb01818 : 0x2a2c30, 0.5, 0.45);
    const tor = (mat, x, y, z, rad, t, ax = "z", arc = PI * 2) => {
      const geo = new T.TorusGeometry(rad, t, 6, 18, arc);
      if (ax === "x") geo.rotateY(PI / 2);
      if (ax === "y") geo.rotateX(PI / 2);
      put(mat, geo, x, y, z);
    };
    const ball = (mat, x, y, z, rad, sx = 1, sy = 1, sz = 1) => put(mat, new T.SphereGeometry(rad, 14, 10).scale(sx, sy, sz), x, y, z);
    // Chassis rails and cross members.
    const railX = max(0.3, min(lx - 0.36, half - 0.28)),
      railY = belly + 0.16;
    for (const s of sides) box(steel, s * railX, railY, (F + Z) / 2, 0.07, 0.11, Z - F - 0.42, 0.012);
    for (const z of [A - 0.3, A + 0.34, D - 0.36, D + 0.3]) if (z > F + 0.2 && z < Z - 0.2) rod(steel, [-railX, railY, z], [railX, railY, z], 0.03, 8);
    // Axles. A solid axle is a tube with its differential; an independent end has arms, a fixed diff (or a motor) and
    // half shafts down to the hubs.
    const dr = max(0.07, min(0.125, r - belly - 0.012)),
      armY = max(r - 0.11, belly + 0.035);
    for (const [z, kind, front] of [[A, rig.ax[0], true], [D, rig.ax[1], false]]) {
      const dx = front && !ev ? 0.2 : 0,
        away = front ? -1 : 1;
      if (kind === "s") {
        rod(steel, [-lx + 0.1, r, z], [lx - 0.1, r, z], 0.043, 12);
        ball(steel, dx, r, z, dr, 1.05, 1, 1.1);
        disk(trim, dx, r, z + away * dr * 0.98, dr * 0.74, 0.03, "z", 16);
        for (let i = 0; i < 10; i++) disk(silver, dx + dr * 0.62 * cos((i * PI) / 5), r + dr * 0.62 * sin((i * PI) / 5), z + away * (dr * 0.98 + 0.016), 0.008, 0.008, "z", 6);
        rod(steel, [dx, r, z - away * dr], [dx, r, z - away * (dr + 0.13)], 0.04, 8);
        for (const s of sides) ball(steel, s * (lx - 0.13), r, z, 0.075, 0.7, 1, 1);
      } else {
        if (ev) {
          disk(steel, 0, r + 0.03, z, min(0.14, r - belly), 0.46, "x", 20);
          for (const s of sides) disk(silver, s * 0.24, r + 0.03, z, min(0.15, r - belly + 0.01), 0.02, "x", 20);
          box(material("Cable", 0xf26a12, 0.1, 0.5), 0, r + 0.15, z - away * 0.2, 0.05, 0.04, 0.3);
        } else {
          ball(steel, dx, r + 0.02, z, dr * 0.95, 1.2, 1, 1.1);
          rod(steel, [dx, r + 0.02, z - away * dr], [dx, r + 0.02, z - away * (dr + 0.13)], 0.04, 8);
        }
        for (const s of sides) {
          rod(steel, [s * 0.2, r + 0.02, z], [s * (lx - 0.12), r, z], 0.021, 8);
          for (const q of [0.04, 0.93]) ball(rubber, s * (0.2 + (lx - 0.32) * q), r + 0.02 * (1 - q), z, 0.045, 1.5, 1, 1);
          for (const dz of [-0.17, 0.17]) {
            rod(steel, [s * railX, armY + 0.02, z + dz], [s * (lx - 0.13), armY, z], 0.022, 6);
            rod(steel, [s * railX, r + 0.17, z + dz * 0.8], [s * (lx - 0.16), r + 0.16, z], 0.017, 6);
          }
          box(steel, s * (lx - 0.14), r + 0.03, z, 0.05, 0.3, 0.1, 0.012);
        }
      }
      // Dampers, and coil or leaf springs.
      for (const s of sides) {
        const bx = s * (lx - 0.2),
          tx = s * (lx - 0.27),
          zz = z - away * 0.1;
        rod(silver, [bx, kind === "s" ? r - 0.02 : armY + 0.03, zz], [tx, r + 0.42, zz], 0.014, 8);
        rod(damper, [bx + (tx - bx) * 0.38, r + 0.15, zz], [tx, r + 0.42, zz], 0.03, 10);
        if (leaf) {
          const x = s * (lx - 0.25);
          for (let i = 0; i < 4; i++) box(spring, x, r - 0.062 - i * 0.012, z, 0.058, 0.01, 1.02 - i * 0.2);
          for (const e of [-1, 1]) rod(steel, [x, r - 0.06, z + e * 0.5], [x, railY, z + e * 0.5], 0.012, 6);
          box(steel, x, r - 0.075, z, 0.075, 0.07, 0.07);
        } else {
          const zs = z + away * 0.1,
            x0 = s * (lx - 0.24);
          for (let i = 0; i < 7; i++) tor(spring, x0, (kind === "s" ? r + 0.05 : armY + 0.09) + i * 0.043, zs, 0.052, 0.011, "y");
          disk(steel, x0, r + 0.37, zs, 0.066, 0.02, "y", 14);
        }
      }
    }
    // Steering: tie rod and damper behind the front axle.
    rod(steel, [-lx + 0.18, r - 0.02, A + 0.15], [lx - 0.18, r - 0.02, A + 0.15], 0.015, 6);
    rod(damper, [-0.05, r - 0.02, A + 0.19], [0.3, r - 0.02, A + 0.19], 0.022, 8);
    if (!ev) {
      // Transfer case, both propshafts with their joints, and the exhaust: pipe, silencer, tail pipe.
      const ty = belly + 0.17;
      box(steel, 0.1, ty + 0.03, M - 0.1, 0.3, 0.2, 0.42, 0.04);
      rod(silver, [0.2, ty, M - 0.3], [0.2, r, A + dr + 0.13], 0.03, 10);
      rod(silver, [0, ty, M + 0.1], [0, rig.ax[1] === "s" ? r : r + 0.02, D - dr - 0.13], 0.034, 10);
      for (const [x, z] of [[0.2, M - 0.3], [0, M + 0.1]]) ball(steel, x, ty, z, 0.05);
      for (const s of k5 ? sides : [-1]) {
        const x = s * min(railX + 0.12, half - 0.16),
          y = belly + 0.12;
        rod(steel, [x, y, M - 0.5], [x, y, D - 0.55], 0.026, 8);
        disk(steel, x, y + 0.02, M + 0.25, 0.075, 0.5, "z", 14);
        rod(steel, [x, y, D - 0.55], [x, r + 0.2, D], 0.026, 8);
        rod(steel, [x, r + 0.2, D], [x, ra + 0.1, Z - 0.16], 0.026, 8);
        rod(old ? chrome : steel, [x, ra + 0.1, Z - 0.16], [x, ra + 0.09, Z + 0.03], 0.032, 10);
        disk(trim, x, ra + 0.09, Z + 0.031, 0.025, 0.004, "z", 10);
      }
    }
    // Recovery points: shackles on the front bumper, and a hitch pin loop at the back.
    for (const s of sides) {
      box(hook, s * w * 0.2, fa + 0.085, F - 0.018, 0.045, 0.06, 0.05, 0.008);
      tor(hook, s * w * 0.2, fa + 0.075, F - 0.055, 0.032, 0.011, "x");
      if (old || hum) tor(hook, s * w * 0.2, ra + 0.075, Z + 0.05, 0.03, 0.01, "x");
    }
    // Mud flaps, fuel filler or charge door, hinges, aerial, side markers.
    if (old || trd) for (const s of sides) box(rubber, s * (lx - 0.01), max(belly + 0.08, r * 0.62) + r * 0.2, D + arch + 0.04, r * 0.75, r * 0.72, 0.012);
    if (ev) box(trim, -(half + 0.022), B - 0.13, riv ? A + arch + 0.1 : D + arch + 0.02, 0.008, 0.1, 0.13, 0.003);
    else if (!open && !hum) {
      disk(paint, -(half + 0.022), B - 0.2, D + (pickup ? 0.5 : arch * 0.2), 0.062, 0.012, "x", 20);
      tor(trim, -(half + 0.027), B - 0.2, D + (pickup ? 0.5 : arch * 0.2), 0.063, 0.004, "x");
    }
    if (old || hum)
      for (const s of sides)
        for (const y of [sill + 0.2, B - 0.1]) {
          box(open ? paint : trim, s * (half + 0.03), y, ws + 0.02, 0.016, 0.045, 0.085, 0.005);
          disk(steel, s * (half + 0.036), y, ws + 0.02, 0.009, 0.05, "y", 6);
        }
    if (old && !open) {
      disk(chrome, half - 0.06, H + 0.012, hoodEnd - 0.08, 0.02, 0.024, "y", 10);
      rod(chrome, [half - 0.06, H, hoodEnd - 0.08], [half - 0.06, H + 0.78, hoodEnd + 0.02], 0.0035, 5);
    } else if (!open && !hum) put(trim, new T.ConeGeometry(0.035, 0.16, 8).rotateX(-PI / 2 - 0.5).scale(0.6, 1, 1), 0, R + 0.03, (pickup ? ws + rig.cab : Z) - 0.42);
    if (!open && !hum)
      for (const s of sides) {
        box(amber, s * (half + 0.024), H - 0.17, F + 0.2, 0.012, 0.034, 0.09, 0.004);
        box(red, s * (half + 0.024), B - 0.2, Z - 0.16, 0.012, 0.034, 0.08, 0.004);
      }
    // Bonnet catches on the ones that have them outside.
    if (open || fj || classic || hum) for (const s of sides) {
      box(rubber, s * (half - 0.015), H - 0.035, F + (hoodEnd - F) * 0.4, 0.026, 0.07, 0.035, 0.006);
      box(steel, s * (half - 0.004), H - 0.06, F + (hoodEnd - F) * 0.4, 0.012, 0.03, 0.05);
    }
    // ---- one of a kind
    if (open) {
      // Willys MB: the white star, shovel and axe on the driver's side, a jerry can, grab handles.
      const star = new T.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5,
          q = i % 2 ? 0.085 : 0.22;
        star[i ? "lineTo" : "moveTo"](q * sin(a), q * cos(a));
      }
      put(material("Star", 0xf2f0e6, 0, 0.7), new T.ShapeGeometry(star).rotateX(-PI / 2), 0, H + 0.034, F + (hoodEnd - F) * 0.52);
      const x = -(half + 0.03),
        y = sill + 0.3,
        wood = material("Wood", 0x8a6238, 0, 0.75);
      rod(wood, [x, y, ws - 0.25], [x, y, ws + 0.55], 0.016, 8);
      box(steel, x, y, ws - 0.38, 0.012, 0.17, 0.26, 0.004);
      rod(wood, [x, y - 0.13, ws - 0.1], [x, y - 0.13, ws + 0.5], 0.014, 8);
      box(steel, x, y - 0.13, ws - 0.14, 0.02, 0.12, 0.09, 0.004);
      box(paint, -(r + 0.16), B - 0.12, Z + 0.1, 0.16, 0.44, 0.32, 0.03);
      disk(steel, -(r + 0.16), B + 0.12, Z + 0.02, 0.025, 0.03, "y", 10);
      box(trim, -(r + 0.16), B - 0.12, Z + 0.1, 0.18, 0.03, 0.34);
      for (const s of sides) for (const z of [ws + 0.55, D - 0.1]) tor(paint, s * (half + 0.03), B - 0.1, z, 0.06, 0.009, "x", PI);
      box(material("Blackout", 0x15171a, 0.2, 0.5), -(half - 0.12), H + 0.05, F + 0.2, 0.07, 0.06, 0.1, 0.02);
    }
    if (hum) {
      // Humvee: lifting loops on the bonnet, a brush guard, a whip aerial on its spring.
      for (const s of sides) tor(steel, s * 0.5, H + 0.022, F + 0.55, 0.035, 0.009, "x");
      for (const x of [-0.62, -0.25, 0.25, 0.62]) rod(trim, [x, fa + 0.16, F - 0.1], [x, H - 0.06, F - 0.06], 0.022, 8);
      for (const y of [fa + 0.3, H - 0.1]) rod(trim, [-0.62, y, F - 0.09], [0.62, y, F - 0.07], 0.02, 8);
      for (let i = 0; i < 6; i++) tor(steel, -(half - 0.1), B + 0.04 + i * 0.014, Z - 0.25, 0.018, 0.005, "y");
      rod(trim, [-(half - 0.1), B + 0.12, Z - 0.25], [-(half - 0.1), B + 1.5, Z - 0.1], 0.005, 5);
      box(trim, 0, B + 0.02, ws + 0.02, 0.03, 0.02, 0.06);
    }
    if (octa) {
      // Defender OCTA: the side gear carrier and the roof ladder.
      box(trim, half + 0.065, B + 0.2, D + 0.28, 0.1, 0.36, 0.52, 0.03);
      box(steel, half + 0.118, B + 0.2, D + 0.28, 0.006, 0.05, 0.12);
      for (const z of [D - 0.12, D + 0.12]) rod(trim, [-(half + 0.05), B + 0.02, z], [-(half + 0.02), R + 0.03, z], 0.012, 6);
      for (let i = 0; i < 5; i++) rod(trim, [-(half + 0.048 - i * 0.006), B + 0.08 + i * 0.1, D - 0.12], [-(half + 0.048 - i * 0.006), B + 0.08 + i * 0.1, D + 0.12], 0.01, 6);
    }
    if (classic) {
      // Defender: wing-top vents, bonnet hinges, the rear step.
      for (const s of sides) {
        box(trim, s * (half + 0.024), H - 0.13, ws - 0.24, 0.008, 0.07, 0.22, 0.003);
        box(steel, s * 0.3, H + 0.008, hoodEnd - 0.03, 0.09, 0.014, 0.05, 0.004);
      }
      box(steel, half - 0.3, ra + 0.02, Z + 0.1, 0.34, 0.02, 0.16);
      for (const dx of [-0.15, 0.15]) rod(steel, [half - 0.3 + dx, ra + 0.03, Z + 0.1], [half - 0.3 + dx, ra + 0.14, Z - 0.02], 0.012, 6);
    }
    if (lc) box(paint, 0, R + 0.015, Z - 0.16, w * 0.72, 0.03, 0.2, 0.012);
    if (riv)
      for (const s of sides) {
        // Rivian: the gear tunnel door between the cab and the rear wheel.
        const z0 = ws + rig.cab + 0.06,
          z1 = D - arch - 0.1,
          x = s * (half + 0.023);
        for (const z of [z0, z1]) box(trim, x, B - 0.36, z, 0.004, 0.36, 0.008);
        for (const y of [B - 0.54, B - 0.18]) box(trim, x, y, (z0 + z1) / 2, 0.004, 0.008, z1 - z0);
      }
    if (gmc || riv) for (const s of sides) box(amber, s * (half - 0.06), H + 0.012, F + 0.5, 0.05, 0.012, 0.03, 0.004);
  }
  flush(body);
  // Tyre carcass, staggered blocks, machined rim, spokes and studs.
  const wheel = group("Wheel"),
    tw = r * (open ? 0.56 : br || hum ? 0.819 : 0.719),
    h = tw / 2;
  const lathe = (mat, path, n = 36) =>
    put(
      mat,
      new T.LatheGeometry(
        path
          .slice()
          .reverse()
          .map(([a, b]) => new T.Vector2(r * a, h * b)),
        n,
      ).rotateZ(-PI / 2),
    );
  lathe(rubber, [
    [0.51, 1],
    [0.67, 1.024],
    [0.83, 0.96],
    [0.935, 0.808],
    [0.966, 0.59],
    [0.966, -0.59],
    [0.935, -0.808],
    [0.83, -0.96],
    [0.67, -1.024],
    [0.51, -1],
    [0.51, 1],
  ]);
  for (let i = 0; i < 32; i++)
    for (const s of sides) {
      const a = ((i + s * 0.21) * PI) / 16;
      put(
        rubber,
        new T.BoxGeometry(tw * 0.494, 0.052 * r, 0.126 * r)
          .rotateY(s * 0.285)
          .translate(s * h * 0.489, 0.971 * r, 0)
          .rotateX(a),
      );
    }
  disk(steel, 0, 0, 0, 0.56 * r, (tw * 1.63) / 2, "x", 32);
  lathe(rim, [
    [0.45, 0.784],
    [0.48, 1.023],
    [0.555, 1.023],
    [0.57, 0.78],
    [0.45, 0.784],
  ]);
  lathe(rubber, [
    [0.775, 0.998],
    [0.787, 1.006],
    [0.802, 0.983],
  ]);
  lathe(silver, [
    [0.545, 1.024],
    [0.56, 1.024],
    [0.574, 0.97],
  ]);
  if (jl || br || hum || octa || trd || gmc)
    for (let i = 0; i < 18; i++) {
      const a = (i * 2 * PI) / 18;
      disk(silver, h * 1.027, 0.514 * r * cos(a), 0.514 * r * sin(a), 0.009, 0.013, "x", 6);
    }
  const spokes = g ? 14 : br ? 6 : jl ? 5 : cyber ? 7 : hum ? 8 : open || fj ? 5 : 9;
  for (let i = 0; i < spokes; i++) {
    const a = (i * PI * 2) / spokes;
    put(
      rim,
      new T.BoxGeometry(0.193 * h, 0.374 * r, r * (cyber ? 0.198 : open || classic || fj ? 0.185 : 0.104))
        .translate(0.93 * h, 0.323 * r, 0)
        .rotateX(a),
    );
    disk(silver, h * 1.115, 0.136 * r * cos(a), 0.136 * r * sin(a), 0.012, 0.023, "x", 6);
  }
  if (!open && !fj && !classic && !cyber)
    for (let i = 0; i < spokes; i++) {
      const a = (i * PI * 2) / spokes;
      put(jl ? rim : silver, new T.BoxGeometry(0.046 * h, 0.281 * r, 0.035 * r).translate(1.032 * h, 0.332 * r, 0).rotateX(a));
    }
  disk(rim, h * 0.97, 0, 0, r * 0.208, h * 0.22, "x");
  disk(trim, h * 1.09, 0, 0, r * 0.091, 0.017, "x");
  // Brake behind the spokes, a second row of shoulder lugs and sidewall ribs, and the wheel each era wore.
  {
    const old = open || fj || k5 || classic || lc,
      face = material("Disc", 0x777a80, 0.9, 0.45);
    for (let i = 0; i < 32; i++)
      for (const s of sides) {
        const a = ((i + 0.5 + s * 0.21) * PI) / 16;
        put(rubber, new T.BoxGeometry(0.014, 0.1 * r, 0.085 * r).translate(s * h * 0.99, 0.875 * r, 0).rotateX(a));
        put(rubber, new T.BoxGeometry(tw * 0.2, 0.05 * r, 0.1 * r).translate(s * h * 0.12, 0.972 * r, 0).rotateX(a + PI / 32));
      }
    for (const q of [0.62, 0.7]) for (const s of sides) put(rubber, new T.TorusGeometry(r * q, 0.004, 5, 48).rotateY(PI / 2), s * h * 1.012, 0, 0);
    if (old || hum) {
      // A drum, and a steel wheel: dished centre, vent slots, and a chrome cap or (Humvee) a ring of bolts.
      disk(steel, -h * 0.3, 0, 0, r * 0.4, h * 0.5, "x", 24);
      lathe(rim, [
        [0.46, 0.8],
        [0.3, 0.98],
        [0.2, 1.0],
        [0.2, 0.9],
        [0.3, 0.88],
        [0.46, 0.72],
      ]);
      const n = hum ? 12 : open ? 5 : 8;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) * 2 * PI) / n;
        if (hum) disk(silver, h * 1.0, 0.33 * r * cos(a), 0.33 * r * sin(a), 0.014, 0.03, "x", 6);
        else put(trim, new T.CylinderGeometry(0.03 * r, 0.03 * r, 0.02, 10).rotateZ(PI / 2).scale(1, 1, 2.1).translate(h * 0.92, 0.38 * r, 0).rotateX(a));
      }
      if (hum) disk(steel, h * 1.05, 0, 0, r * 0.13, 0.08, "x", 12);
      else put(material("Chrome", 0xdfe3e6, 1, 0.12), new T.SphereGeometry(r * 0.2, 16, 8, 0, PI * 2, 0, PI / 2).rotateZ(-PI / 2).scale(0.45, 1, 1), h * 1.0, 0, 0);
    } else {
      // A drilled disc and a caliper.
      disk(face, -h * 0.15, 0, 0, r * 0.46, 0.03, "x", 32);
      for (let i = 0; i < 24; i++) disk(trim, -h * 0.15 + 0.016, r * (0.3 + (i % 2) * 0.09) * cos((i * PI) / 12), r * (0.3 + (i % 2) * 0.09) * sin((i * PI) / 12), 0.008, 0.004, "x", 6);
      put(material("Caliper", gmc || octa ? 0xc01818 : trd ? 0xc01818 : riv ? 0xe0b020 : 0x3a3d42, 0.4, 0.4), new T.BoxGeometry(0.07, r * 0.2, r * 0.36).translate(-h * 0.15, r * 0.4, 0).rotateX(-0.7));
    }
  }
  flush(wheel);
  for (const [i, wh] of v.wheels.entries()) {
    const node = wheel.clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
  if (rig.spare) {
    const spare = wheel.clone();
    spare.name = "Spare";
    spare.rotation.y = -PI / 2;
    spare.position.set(0, max(B - 0.043, ra + r + 0.032), Z + h + 0.012);
    body.add(spare);
    if (gx || trd || octa || lc || k5) {
      const gw = trd ? 0.99 : gx ? 1.125 : octa ? 0.89 : 0.83;
      const gy = trd || gx ? ht - 0.089 : ht;
      const gh = trd || gx ? 0.405 : 0.24;
      box(trim, 0, gy, F + 0.017, gw, gh, 0.088, 0.04);
      for (let i = 0; i < (gx ? 7 : 4); i++)
        box(k5 || lc ? silver : steel, 0, gy - gh * 0.37 + (i * gh * 0.74) / (gx ? 6 : 3), F - 0.033, gw - 0.053, 0.018, 0.023);
      if (trd || gx)
        for (const s of sides) {
          box(paint, s * 0.676, gy - 0.161, F + 0.014, 0.226, 0.195, 0.151, 0.037, 0, s * 0.29);
          box(trim, s * 0.676, gy - 0.162, F - 0.064, 0.134, 0.104, 0.031, 0.014);
          box(white, s * 0.676, gy - 0.162, F - 0.081, 0.077, 0.036, 0.018, 0.008);
        }
    }
    if (g) {
      disk(silver, 0, spare.position.y, spare.position.z, r * 1.01, tw * 1.18, "z", 48);
      disk(paint, 0, spare.position.y, spare.position.z + h * 1.18, r * 0.934, 0.032, "z", 48);
    } else if (jl || br || jim) {
      box(trim, 0, spare.position.y + r * 0.766, Z + 0.041, 0.062, r * 0.65, 0.073);
      box(red, 0, spare.position.y + r + 0.029, Z + 0.08, 0.217, 0.046, 0.057, 0.012);
    }
    flush(body);
  }
  return root;
}
for (const rig of RIGS) {
  // Separate panel and wheel source for the two detailed trims.
  if (["jeep-wrangler-jl", "ford-bronco", "suzuki-jimny", "lexus-gx", "mercedes-g-class", "cybertruck", "ineos-grenadier", "tumbler", "aston-db5", "tesla-roadster", "grave-digger", "delorean", "unimog", "dune-buggy", "audi-quattro-s1", "lancia-delta-s4", "red-bull-rb1", "porsche-gt3-rs", "corvette-zr1x",
    "willys-mb", "toyota-fj40", "chevy-k5", "chevy-c10", "defender-classic", "toyota-older", "humvee", "toyota-trd-pro", "defender-new", "rivian-r1t", "gmc-hummer-ev"].includes(rig.id)) continue; // the ten older rigs: tools/rig-hero/rigs/<id>.mjs; // cybertruck: tools/rig-hero/cybertruck.mjs
  const out = await new GLTFExporter().parseAsync(build(rig), { binary: true });
  fs.writeFileSync(new URL("../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url), Buffer.from(out));
  console.log(rig.id, out.byteLength);
}
