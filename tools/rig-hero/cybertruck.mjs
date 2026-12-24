// node tools/rig-hero/cybertruck.mjs : builds client/games/rig-hero/models/cybertruck.glb.
// The detailed Cybertruck. Metres, Y up, front -Z, ground Y=0, like models.mjs.
//
// The truck is flat panels, so the body is drawn as polygons in side view (s = metres
// back from the nose, y = height) and laid onto the body side, which is described by
// four lines: the rocker, the crease (the widest line), the upper edge (bonnet side,
// screen pillar, roof edge, bed rail) and the flat top between the two upper edges.
// The stainless finish is a brushed-grain normal and roughness map made here and
// packed into the file.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import fs from "node:fs";
import zlib from "node:zlib";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const { PI, sin, cos, min, max, abs, hypot } = Math;
const rig = RIGS.find((r) => r.id === "cybertruck"),
  v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  aF = -v.a - F,
  aR = v.b - F,
  r = v.r;

// ---------------------------------------------------------------- finishes
const mat = (name, color, metalness, roughness, extra = {}) => new T.MeshPhysicalMaterial({ name, color, metalness, roughness, ...extra });
const M = {
  paint: mat("Paint", 0xffffff, 1, 1), // the maps carry the real values
  glass: mat("Glass", 0x10171d, 0.3, 0.06, { transparent: true, opacity: 0.9 }),
  roof: mat("RoofGlass", 0x07090c, 0.4, 0.05, { transparent: true, opacity: 0.98 }),
  trim: mat("Trim", 0x17181b, 0.1, 0.62),
  rubber: mat("Rubber", 0x1c1c1e, 0, 0.92),
  steel: mat("Gunmetal", 0x3b3e43, 0.7, 0.42),
  alloy: mat("Alloy", 0xb9bec4, 0.9, 0.3),
  rim: mat("Rim", 0x565a61, 0.8, 0.36),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  day: mat("Daylight", 0xeaf6ff, 0.1, 0.2, { emissive: 0xe4f3ff, emissiveIntensity: 2.4 }),
  amber: mat("Amber", 0xff9a1f, 0.1, 0.3, { emissive: 0xff8a10, emissiveIntensity: 0.5 }),
  cabin: mat("Cabin", 0x1d1f22, 0, 0.85),
  seat: mat("Seat", 0xd9d8d3, 0, 0.7),
  screen: mat("Screen", 0x10161c, 0.2, 0.15, { emissive: 0x6f8fa8, emissiveIntensity: 0.55 }),
  cover: mat("Tonneau", 0x26282c, 0.5, 0.5),
};

// ---------------------------------------------------------------- the body lines
const line = (pts) => (s) => {
  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const [s0, a] = pts[i],
    [s1, b] = pts[i + 1];
  return a + ((b - a) * (s - s0)) / (s1 - s0);
};
const BASE = 1.15, // foot of the windscreen
  PEAK = 2.55; // top of the roof
const yU = line([[0, 1.115], [BASE, 1.25], [PEAK, rig.roof], [L, 1.4]]), // upper edge height
  xU = line([[0, 0.86], [BASE, 0.83], [PEAK, 0.62], [L, 0.9]]), // upper edge half width
  yC = line([[0, 1.065], [L, 1.25]]), // crease height
  xC = line([[0, 0.9], [0.35, 1.0], [L - 0.3, 1.0], [L, 0.97]]); // crease half width
const Y_LOW = 0.6, // bottom of the stainless
  Y_ROCK = v.hBelly + 0.05,
  IN_LOW = 0.04; // how far the door tucks in at its bottom
const KINKS = [0.35, BASE, PEAK, L - 0.3];
const yBelt = (s) => yC(s) + 0.07, // bottom of the side glass
  yHead = (s) => yU(s) - 0.06; // top of the side glass

// A point on the right-hand body side. zone "u": crease up to the upper edge. "l": crease down.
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

// ---------------------------------------------------------------- geometry batches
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
const STRIP = 0.05;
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

// ---------------------------------------------------------------- body sides
const C = (s) => [s, yC(s)],
  U = (s, d = 0) => [s, yU(s) - d],
  Bt = (s) => [s, yBelt(s)],
  Hd = (s) => [s, yHead(s)];
// Wheel openings: a flat-topped arch with sloping legs, and the flare that frames it.
const ARCH_TOP = 2 * r + 0.096,
  FLARE_TOP = ARCH_TOP + 0.09;
const arch = (ax) => ({
  inF: [ax - 0.64, Y_LOW], inTF: [ax - 0.4, ARCH_TOP], inTR: [ax + 0.4, ARCH_TOP], inR: [ax + 0.64, Y_LOW],
  outF: [ax - 0.74, Y_LOW], outTF: [ax - 0.47, FLARE_TOP], outTR: [ax + 0.47, FLARE_TOP], outR: [ax + 0.74, Y_LOW],
});
const fa = arch(aF),
  ra = arch(aR);
const BUMP = 0.8; // top of the black bumpers
const onLeg = (p, q, y) => p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
// Door cut lines (side view stations).
const DOOR_F = 1.74,
  PILLAR_B = [2.76, 2.86],
  DOOR_R = 3.82,
  Q0 = 1.38,
  Q1 = 1.56,
  GLASS_F = 1.62,
  GLASS_R = [3.62, 3.74];
const GAP = 0.0045; // half width of a shut line

// Stainless below the crease, split at the door cuts so each panel is its own piece.
const lowerPanels = [
  // nose corner, ahead of the front wheel
  [[0, BUMP], [onLeg(fa.outF, fa.outTF, BUMP), BUMP], fa.outTF, [fa.outTF[0], yC(fa.outTF[0])], C(0)],
  // over the front wheel
  [fa.outTF, fa.outTR, C(fa.outTR[0]), C(fa.outTF[0])],
  // front wing behind the wheel, up to the door
  [fa.outR, [DOOR_F - GAP, Y_LOW], C(DOOR_F - GAP), C(fa.outTR[0]), fa.outTR],
  // front door
  [[DOOR_F + GAP, Y_LOW], [PILLAR_B[0] + 0.05 - GAP, Y_LOW], C(PILLAR_B[0] + 0.05 - GAP), C(DOOR_F + GAP)],
  // rear door (its back edge follows the rear flare)
  [[PILLAR_B[0] + 0.05 + GAP, Y_LOW], [DOOR_R - GAP, Y_LOW], C(DOOR_R - GAP), C(PILLAR_B[0] + 0.05 + GAP)],
  // bed side ahead of the rear wheel
  [[DOOR_R + GAP, Y_LOW], ra.outF, ra.outTF, C(ra.outTF[0]), C(DOOR_R + GAP)],
  // over the rear wheel
  [ra.outTF, ra.outTR, C(ra.outTR[0]), C(ra.outTF[0])],
  // tail corner
  [ra.outTR, [onLeg(ra.outR, ra.outTR, BUMP), BUMP], [L, BUMP], C(L), C(ra.outTR[0])],
];
for (const p of lowerPanels) panel(M.paint, "l", p);
// Stainless above the crease, around the glass.
const upperPanels = [
  [C(0), C(BASE), U(BASE), U(0)], // wing top
  [C(BASE), C(DOOR_F - GAP), Bt(DOOR_F - GAP), Bt(BASE)], // belt, ahead of the door
  [C(DOOR_F + GAP), C(PILLAR_B[0] + 0.05 - GAP), Bt(PILLAR_B[0] + 0.05 - GAP), Bt(DOOR_F + GAP)], // belt, front door
  [C(PILLAR_B[0] + 0.05 + GAP), C(DOOR_R - GAP), Bt(DOOR_R - GAP), Bt(PILLAR_B[0] + 0.05 + GAP)], // belt, rear door
  [C(DOOR_R + GAP), C(L), Bt(L), Bt(DOOR_R + GAP)], // belt, bed side
  [Bt(BASE), Bt(Q0), Hd(Q0), Hd(BASE)], // screen pillar foot
  [Bt(Q0), [Q1, yU(Q1) - 0.095], Hd(Q1), Hd(Q0)], // above the quarter light
  [Bt(Q1), Bt(GLASS_F), Hd(GLASS_F), Hd(Q1)].map((p, i) => (i === 0 ? [Q1 + 0.004, yBelt(Q1)] : p)), // post between quarter light and door glass
  [Hd(BASE), Hd(PEAK), U(PEAK), U(BASE)], // screen pillar
  [Hd(PEAK), Hd(GLASS_R[0]), U(GLASS_R[0]), U(PEAK)], // roof rail
  [Bt(GLASS_R[1]), Bt(L), U(L), U(GLASS_R[0]), Hd(GLASS_R[0])], // sail panel
];
for (const p of upperPanels) panel(M.paint, "u", p);
// Side glass, the black pillar between the doors, and the quarter light.
panel(M.glass, "u", [Bt(Q0 + 0.012), Bt(Q1 - 0.004), [Q1 - 0.004, yU(Q1) - 0.1]]);
panel(M.glass, "u", [Bt(GLASS_F), Bt(PILLAR_B[0]), Hd(PILLAR_B[0]), Hd(PEAK), Hd(GLASS_F)]);
panel(M.trim, "u", [Bt(PILLAR_B[0]), Bt(PILLAR_B[1]), Hd(PILLAR_B[1]), Hd(PILLAR_B[0])]);
panel(M.glass, "u", [Bt(PILLAR_B[1]), Bt(GLASS_R[1]), Hd(GLASS_R[0]), Hd(PILLAR_B[1])]);
// Dark seal round the glass.
for (const [a, b] of [[GLASS_F, PILLAR_B[0]], [PILLAR_B[1], GLASS_R[1]]]) panel(M.trim, "u", [Bt(a), Bt(b), [b, yBelt(b) + 0.012], [a, yBelt(a) + 0.012]], { off: 0.002 });
// The shut lines read as dark gaps: a strip of the body underneath shows through.
for (const s of [DOOR_F, PILLAR_B[0] + 0.05, DOOR_R]) {
  panel(M.trim, "l", [[s - GAP, Y_LOW], [s + GAP, Y_LOW], C(s + GAP), C(s - GAP)], { off: -0.004 });
  panel(M.trim, "u", [C(s - GAP), C(s + GAP), Bt(s + GAP), Bt(s - GAP)], { off: -0.004 });
}
// Cabin lining behind the stainless, so the inside is trimmed when seen through the glass.
for (const p of upperPanels.slice(1)) panel(M.cabin, "u", p, { off: -0.02, inside: true });
panel(M.cabin, "l", [[BASE + 0.05, 0.8], [3.9, 0.8], C(3.9), C(BASE + 0.05)], { off: -0.03, inside: true });
// Wheel-arch flares: proud black frames.
for (const a of [fa, ra]) {
  const f = { off: 0.05, thick: 0.05 };
  panel(M.trim, "l", [a.outF, a.inF, a.inTF, a.outTF], f);
  panel(M.trim, "l", [a.outTF, a.inTF, a.inTR, a.outTR], f);
  panel(M.trim, "l", [a.outTR, a.inTR, a.inR, a.outR], f);
  // Small amber marker on the front flare, red on the rear.
  panel(a === fa ? M.amber : M.tail, "l", [[a.outTF[0] + 0.05, FLARE_TOP - 0.05], [a.outTF[0] + 0.13, FLARE_TOP - 0.05], [a.outTF[0] + 0.13, FLARE_TOP - 0.028], [a.outTF[0] + 0.05, FLARE_TOP - 0.028]], { off: 0.053 });
}
// Rocker cladding between the wheels, and the bumper ends wrapping onto the sides.
panel(M.trim, "l", [[fa.outR[0] - 0.02, Y_ROCK], [ra.outF[0] + 0.02, Y_ROCK], [ra.outF[0], Y_LOW], [fa.outR[0], Y_LOW]], { off: 0.012, thick: 0.03 });
panel(M.trim, "l", [[0, v.hApp + 0.02], [fa.inF[0] - 0.05, Y_LOW - 0.02], fa.outF, [onLeg(fa.outF, fa.outTF, BUMP), BUMP], [0, BUMP]], { off: 0.012, thick: 0.03 });
panel(M.trim, "l", [[L, v.hDep + 0.04], [L, BUMP], [onLeg(ra.outR, ra.outTR, BUMP), BUMP], ra.outR, [ra.inR[0] + 0.05, Y_LOW - 0.02]], { off: 0.012, thick: 0.03 });

// ---------------------------------------------------------------- the flat top
const TOP_BAND = 0.06; // stainless rail each side of the glass
topStrip(M.paint, 0, 1.11, { across: true }); // bonnet
topStrip(M.trim, 1.11, BASE + 0.045, { across: true }); // scuttle
topStrip(M.paint, BASE + 0.045, 3.93, { inset: 0, to: TOP_BAND }); // pillars and roof rails
topStrip(M.glass, BASE + 0.045, PEAK - 0.045, { inset: TOP_BAND, across: true }); // windscreen
topStrip(M.paint, PEAK - 0.045, PEAK + 0.05, { inset: TOP_BAND, across: true }); // header
topStrip(M.roof, PEAK + 0.05, 3.8, { inset: TOP_BAND, across: true }); // glass roof
topStrip(M.paint, 3.8, 3.93, { inset: TOP_BAND, across: true }); // back of the roof
topStrip(M.paint, 3.93, L, { inset: 0, to: 0.075 }); // bed rails
topStrip(M.cover, 3.93, L - 0.05, { inset: 0.075, across: true }); // bed cover
topStrip(M.paint, L - 0.05, L, { inset: 0.075, across: true }); // top of the tailgate
// Slats of the roll-up bed cover.
{
  const slope = Math.atan2(yU(L) - yU(PEAK), L - PEAK);
  for (let s = 4.0; s < L - 0.09; s += 0.085) box(M.cover, 0, yU(s) + 0.003, F + s, 2 * (xU(s) - 0.085), 0.008, 0.062, slope);
}
// Bonnet shut lines and the black screen surround.
topStrip(M.trim, 0.045, 0.053, { across: true, inset: 0.04, lift: 0.0015 });
topStrip(M.trim, 0.053, 1.11, { inset: 0.04, to: 0.048, lift: 0.0015 });
topStrip(M.trim, BASE + 0.045, BASE + 0.11, { inset: TOP_BAND, across: true, lift: 0.002 });
topStrip(M.trim, BASE + 0.11, PEAK - 0.045, { inset: TOP_BAND, to: TOP_BAND + 0.035, lift: 0.002 });
topStrip(M.trim, PEAK - 0.08, PEAK - 0.045, { inset: TOP_BAND, across: true, lift: 0.002 });
// The single big wiper, parked up the driver's pillar.
{
  const P = (s, x, h) => [x, yU(s) + h, F + s];
  const x0 = -(xU(1.3) - 0.14),
    x1 = -(xU(2.3) - 0.105);
  rod(M.trim, P(1.24, x0, 0.02), P(2.32, x1, 0.022), 0.011, 6);
  rod(M.trim, P(1.5, x0 + 0.01, 0.012), P(2.3, x1 + 0.006, 0.012), 0.016, 4);
  box(M.trim, x0, yU(1.22) + 0.012, F + 1.22, 0.07, 0.03, 0.08);
}

// ---------------------------------------------------------------- nose
const zN = F,
  wide = (p) => [p[0] / 0.6, p[1] / 0.3]; // grain runs across the nose and tail
{
  const xc0 = xC(0),
    xu0 = xU(0),
    yc0 = yC(0),
    yu0 = yU(0);
  // Stainless face under the light bar.
  flat(M.paint, [[-xc0, BUMP + 0.03, zN], [-xc0, yc0, zN], [xc0, yc0, zN], [xc0, BUMP + 0.03, zN]], wide);
  flat(M.paint, [[-xc0, yc0, zN], [-xu0, yu0, zN], [xu0, yu0, zN], [xc0, yc0, zN]], wide);
  // Full-width light bar along the leading edge, brighter at the ends.
  box(M.day, 0, yc0 + 0.022, zN - 0.004, 2 * xc0 - 0.06, 0.02, 0.012);
  for (const sx of [-1, 1]) box(M.day, sx * (xc0 - 0.13), yc0 + 0.022, zN - 0.007, 0.2, 0.026, 0.012);
  // Dark slot between the face and the bumper, with the headlamps set in it.
  box(M.trim, 0, BUMP + 0.012, zN + 0.012, 2 * xc0 - 0.01, 0.05, 0.03);
  for (const sx of [-1, 1]) {
    box(M.day, sx * 0.66, BUMP + 0.012, zN - 0.006, 0.3, 0.03, 0.012);
    box(M.steel, sx * 0.66, BUMP + 0.012, zN - 0.002, 0.34, 0.044, 0.01);
  }
  // Bumper: a blunt black beam, undercut for the approach angle.
  // Its underside just behind the nose is the rig's approach point (tests/models.mjs measures it).
  const yb = v.hApp,
    prof = [[-0.045, BUMP - 0.012], [-0.05, 0.72], [-0.012, yb], [0.1, yb], [0.32, yb - 0.09], [0.32, BUMP - 0.012]];
  const shape = new T.Shape(prof.map(([z, y]) => new T.Vector2(z, y)));
  const beam = new T.ExtrudeGeometry(shape, { depth: 2 * xc0, bevelEnabled: false });
  beam.translate(0, 0, -xc0).rotateY(-PI / 2); // profile z -> world z, extrusion -> x
  solid(M.trim, beam, 0, 0, zN);
  // Lower intake, tow-hook covers and the steel skid plate tucked under.
  box(M.cabin, 0, 0.725, zN - 0.052, 1.0, 0.05, 0.012);
  for (let i = -4; i <= 4; i++) box(M.steel, i * 0.11, 0.725, zN - 0.055, 0.012, 0.046, 0.012);
  for (const sx of [-1, 1]) box(M.steel, sx * 0.68, 0.735, zN - 0.054, 0.1, 0.06, 0.012);
  flat(M.steel, [[-0.62, yb - 0.003, zN + 0.11], [0.62, yb - 0.003, zN + 0.11], [0.62, yb - 0.11, zN + 0.44], [-0.62, yb - 0.11, zN + 0.44]]);
}
// ---------------------------------------------------------------- tail
{
  const zT = F + L,
    xc1 = xC(L),
    xu1 = xU(L),
    yc1 = yC(L),
    yu1 = yU(L);
  flat(M.paint, [[xc1, BUMP + 0.02, zT], [xc1, yc1, zT], [-xc1, yc1, zT], [-xc1, BUMP + 0.02, zT]], wide);
  flat(M.paint, [[xc1, yc1, zT], [xu1, yu1, zT], [-xu1, yu1, zT], [-xc1, yc1, zT]], wide);
  // Tailgate outline and its release.
  for (const sx of [-1, 1]) box(M.trim, sx * (xc1 - 0.14), (BUMP + yc1) / 2 + 0.02, zT + 0.0005, 0.009, yc1 - BUMP - 0.05, 0.003);
  box(M.trim, 0, BUMP + 0.045, zT + 0.0005, 2 * (xc1 - 0.14), 0.009, 0.003);
  box(M.trim, 0, yc1 - 0.035, zT + 0.002, 0.26, 0.03, 0.008);
  // Full-width tail light bar, with taller lamps at the ends.
  box(M.tail, 0, yc1 + 0.06, zT + 0.004, 2 * (xu1 + 0.02), 0.022, 0.012);
  for (const sx of [-1, 1]) box(M.tail, sx * (xu1 - 0.1), yc1 + 0.06, zT + 0.007, 0.28, 0.04, 0.012);
  // Bumper with the corner steps.
  // Underside just ahead of the tail is the rig's departure point.
  const yb = v.hDep,
    prof = [[0.05, BUMP], [0.055, 0.62], [0.015, yb], [-0.12, yb], [-0.3, yb + 0.06], [-0.3, BUMP]];
  const shape = new T.Shape(prof.map(([z, y]) => new T.Vector2(z, y)));
  const beam = new T.ExtrudeGeometry(shape, { depth: 2 * xc1, bevelEnabled: false });
  beam.translate(0, 0, -xc1).rotateY(-PI / 2);
  solid(M.trim, beam, 0, 0, zT);
  box(M.steel, 0, BUMP + 0.004, zT + 0.02, 1.1, 0.012, 0.09); // step tread
  for (let i = -5; i <= 5; i++) box(M.trim, i * 0.095, BUMP + 0.011, zT + 0.02, 0.05, 0.006, 0.07);
  for (const sx of [-1, 1]) box(M.tail, sx * 0.78, 0.7, zT + 0.058, 0.16, 0.035, 0.008);
  box(M.cabin, 0, 0.66, zT + 0.056, 0.12, 0.09, 0.012); // hitch cover
  box(M.alloy, 0, 0.74, zT + 0.058, 0.3, 0.14, 0.004); // number plate
}

// ---------------------------------------------------------------- underneath
{
  // Chassis spine, wheel-well liners and the flat battery pack.
  box(M.cabin, 0, (Y_ROCK + 1.02) / 2, F + L / 2, 0.9, 1.02 - Y_ROCK, L - 0.5);
  box(M.steel, 0, v.hBelly + 0.03, F + (aF + aR) / 2, 1.9, 0.06, aR - aF - 1.26);
  for (const a of [fa, ra]) {
    const well = [a.inF, a.inTF, a.inTR, a.inR];
    for (const sx of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const p = well[i],
          q = well[i + 1];
        const o = (pt) => { const w = side("l", pt[0], pt[1]); return [sx * (w[0] + 0.01), w[1], w[2]]; },
          inn = (pt) => [sx * 0.45, pt[1], F + pt[0]];
        const quad = [o(p), o(q), inn(q), inn(p)];
        flat(M.cabin, sx > 0 ? quad.reverse() : quad);
      }
    // Liner wall closing the well front and back above the rocker.
  }
  // Suspension arms and half shafts, visible in the wells.
  for (const ax of [aF, aR])
    for (const sx of [-1, 1]) {
      rod(M.steel, [sx * 0.42, r + 0.02, F + ax], [sx * 0.78, r, F + ax], 0.028, 8);
      rod(M.steel, [sx * 0.42, r - 0.1, F + ax - 0.16], [sx * 0.76, r - 0.13, F + ax], 0.022, 6);
      rod(M.steel, [sx * 0.42, r - 0.1, F + ax + 0.16], [sx * 0.76, r - 0.13, F + ax], 0.022, 6);
      rod(M.alloy, [sx * 0.6, r + 0.42, F + ax + 0.02], [sx * 0.72, r + 0.05, F + ax + 0.02], 0.05, 10); // air spring
    }
}

// ---------------------------------------------------------------- mirrors
for (const sx of [-1, 1]) {
  const foot = side("u", 1.5, yBelt(1.5) + 0.03);
  rod(M.trim, [sx * foot[0], foot[1], foot[2]], [sx * (foot[0] + 0.1), foot[1] + 0.05, foot[2] - 0.01], 0.018, 6);
  const g = new T.BoxGeometry(0.2, 0.115, 0.075);
  // Wedge the housing: narrower at the front.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setY(i, p.getY(i) * 0.55);
  g.computeVertexNormals();
  solid(M.trim, g, sx * (foot[0] + 0.19), foot[1] + 0.07, foot[2] - 0.01);
  box(M.alloy, sx * (foot[0] + 0.19), foot[1] + 0.07, foot[2] + 0.029, 0.17, 0.09, 0.004);
}

// ---------------------------------------------------------------- cabin
{
  const z = (s) => F + s,
    FLOOR = 0.8;
  box(M.cabin, 0, FLOOR - 0.01, z(2.55), 1.84, 0.02, 2.75); // floor
  box(M.cabin, 0, (FLOOR + yU(3.92)) / 2, z(3.93), 2 * xU(3.93) - 0.04, yU(3.92) - FLOOR - 0.03, 0.03); // back wall
  // Dash: a low, deep slab like the real one, with the wide screen and the squared wheel.
  const dashY = yC(BASE) + 0.06;
  box(M.cabin, 0, (FLOOR + dashY) / 2, z(1.5), 1.56, dashY - FLOOR, 0.68);
  box(M.seat, 0, dashY + 0.004, z(1.62), 1.5, 0.012, 0.4);
  box(M.screen, 0, dashY + 0.15, z(1.86), 0.44, 0.25, 0.012, -0.22);
  box(M.cabin, 0, dashY + 0.15, z(1.853), 0.46, 0.27, 0.012, -0.22);
  box(M.cabin, 0, dashY + 0.02, z(1.85), 0.1, 0.06, 0.05);
  rod(M.cabin, [-0.4, dashY - 0.02, z(1.75)], [-0.4, dashY + 0.07, z(1.98)], 0.022, 6);
  solid(M.cabin, new T.TorusGeometry(0.165, 0.017, 6, 4, PI * 2).rotateZ(PI / 4).scale(1.12, 0.82, 1).rotateX(-0.38), -0.4, dashY + 0.085, z(2.0));
  box(M.cabin, 0, FLOOR + 0.2, z(2.5), 0.3, 0.38, 1.3); // centre console
  box(M.seat, 0, FLOOR + 0.4, z(2.45), 0.28, 0.02, 0.6);
  // Seats: two in front, a bench behind.
  const chair = (x, s, w) => {
    box(M.seat, x, FLOOR + 0.27, z(s), w, 0.13, 0.5);
    box(M.cabin, x, FLOOR + 0.11, z(s), w - 0.04, 0.2, 0.44);
    box(M.seat, x, FLOOR + 0.56, z(s + 0.29), w, 0.52, 0.12, 0.2);
    box(M.seat, x, FLOOR + 0.87, z(s + 0.36), min(w, 0.3) - 0.04, 0.14, 0.09, 0.12);
    for (const k of [-1, 1]) box(M.seat, x + (k * (w - 0.07)) / 2, FLOOR + 0.54, z(s + 0.265), 0.07, 0.46, 0.15, 0.2); // bolsters
  };
  chair(-0.4, 2.3, 0.5);
  chair(0.4, 2.3, 0.5);
  box(M.seat, 0, FLOOR + 0.27, z(3.2), 1.46, 0.13, 0.48);
  box(M.cabin, 0, FLOOR + 0.11, z(3.2), 1.42, 0.2, 0.42);
  box(M.seat, 0, FLOOR + 0.52, z(3.49), 1.46, 0.46, 0.11, 0.16);
  for (const x of [-0.5, 0, 0.5]) box(M.seat, x, FLOOR + 0.78, z(3.55), 0.22, 0.12, 0.08, 0.1);
}

// ---------------------------------------------------------------- assemble
function meshes(prefix) {
  const out = [];
  for (const [m, b] of batches) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(b.nor, 3));
    if (m === M.paint) g.setAttribute("uv", new T.Float32BufferAttribute(b.uv, 2));
    out.push(Object.assign(new T.Mesh(mergeVertices(g, 1e-5), m), { name: prefix + "_" + m.name }));
  }
  batches.clear();
  return out;
}
const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));

// ---------------------------------------------------------------- wheels
// Axle along X, outer face at +X, centred on the hub. 35 x 12.5 all-terrain on the
// seven-blade aero wheel.
{
  const tw = 0.318,
    h = tw / 2;
  const lathe = (m, pts, n = 72) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  // Carcass: squared shoulders, a slightly crowned tread.
  lathe(M.rubber, [[0.56, 1], [0.66, 1.03], [0.82, 1.0], [0.925, 0.9], [0.958, 0.7], [0.965, 0], [0.958, -0.7], [0.925, -0.9], [0.82, -1.0], [0.66, -1.03], [0.56, -1], [0.56, 1]]);
  // Tread: three ribs of staggered blocks, open shoulder lugs that run onto the sidewall.
  const N = 30;
  for (let i = 0; i < N; i++) {
    const a = (i * 2 * PI) / N;
    for (const [x, wd, len, skew, ph] of [[0, 0.3, 0.115, 0.5, 0], [0.42, 0.3, 0.12, -0.35, 0.5], [-0.42, 0.3, 0.12, 0.35, 0.5]])
      solid(M.rubber, new T.BoxGeometry(h * wd * 2 * 0.62, r * 0.05, r * len).rotateY(skew).translate(x * h, r * 0.972, 0).rotateX(a + (ph * 2 * PI) / N));
    for (const sx of [-1, 1]) {
      solid(M.rubber, new T.BoxGeometry(h * 0.36, r * 0.05, r * 0.105).rotateY(sx * 0.2).translate(sx * h * 0.83, r * 0.962, 0).rotateX(a + (sx > 0 ? 0 : PI / N)));
      solid(M.rubber, new T.BoxGeometry(0.012, r * 0.085, r * 0.07).translate(sx * h * 0.985, r * 0.885, 0).rotateX(a + (sx > 0 ? 0 : PI / N)));
    }
  }
  // Sidewall rings: the raised bands round the lettering and the rim guard.
  for (const [rad, x] of [[0.8, 1.012], [0.71, 1.03], [0.6, 1.018]]) for (const sx of [-1, 1]) solid(M.rubber, new T.TorusGeometry(r * rad, 0.004, 5, 64).rotateY(PI / 2), sx * h * x, 0, 0);
  // Wheel barrel and the brake behind it.
  lathe(M.steel, [[0.54, 0.98], [0.57, 1.0], [0.575, 0.86], [0.5, 0.8], [0.5, -0.95], [0.57, -1.0], [0.54, -0.98], [0.47, -0.9], [0.47, 0.7], [0.54, 0.98]], 56);
  solid(M.alloy, new T.CylinderGeometry(r * 0.4, r * 0.4, 0.03, 40).rotateZ(PI / 2), h * 0.25, 0, 0);
  solid(M.cabin, new T.CylinderGeometry(r * 0.47, r * 0.47, 0.012, 40).rotateZ(PI / 2), -h * 0.2, 0, 0);
  solid(mat("Caliper", 0xc8201c, 0.3, 0.4), new T.BoxGeometry(0.07, r * 0.26, r * 0.16).translate(h * 0.25, r * 0.36, 0).rotateX(-0.9));
  // Aero cover: seven swept blades on a dished disc, each blade a raised facet.
  const face = h * 0.93;
  solid(M.cabin, new T.CylinderGeometry(r * 0.555, r * 0.5, 0.03, 56).rotateZ(-PI / 2), face - 0.03, 0, 0);
  const blade = new T.Shape();
  blade.moveTo(0.11 * r, -0.03 * r);
  blade.lineTo(0.5 * r, -0.2 * r);
  blade.lineTo(0.548 * r, -0.075 * r);
  blade.lineTo(0.548 * r, 0.06 * r);
  blade.lineTo(0.13 * r, 0.055 * r);
  blade.closePath();
  for (let i = 0; i < 7; i++) {
    const g = new T.ExtrudeGeometry(blade, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 1 });
    g.rotateY(PI / 2).rotateX((i * 2 * PI) / 7); // shape plane -> wheel face, extrude outward
    solid(M.rim, g, face - 0.012, 0, 0);
  }
  solid(M.rim, new T.TorusGeometry(r * 0.548, 0.009, 6, 56).rotateY(PI / 2), face - 0.008, 0, 0);
  solid(M.steel, new T.CylinderGeometry(r * 0.13, r * 0.15, 0.03, 7).rotateZ(-PI / 2), face + 0.012, 0, 0);
  solid(M.alloy, new T.CylinderGeometry(r * 0.06, r * 0.06, 0.008, 20).rotateZ(-PI / 2), face + 0.03, 0, 0);
  const wheel = new T.Group();
  for (const m of meshes("Wheel")) wheel.add(m);
  for (const [i, wh] of v.wheels.entries()) {
    const node = wheel.clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
}

// ---------------------------------------------------------------- brushed stainless maps
// Fine grain running the length of the truck: each row of the map is its own streak.
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4),
      body = Buffer.concat([Buffer.from(type), data]),
      crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
function brushed() {
  const n = 256,
    hgt = new Float32Array(n * n);
  let seed = 20241;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < n; y++) {
    const base = rnd(),
      waves = [1, 2, 3, 5, 8].map((f) => [f, rnd() * 2 * PI, (rnd() * 0.5) / f]);
    for (let x = 0; x < n; x++) {
      let hh = base;
      for (const [f, ph, amp] of waves) hh += amp * sin((x / n) * 2 * PI * f + ph);
      hgt[y * n + x] = hh;
    }
  }
  // Soften row to row a little so the grain is streaks, not noise.
  const soft = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) soft[y * n + x] = 0.5 * hgt[y * n + x] + 0.25 * (hgt[((y + 1) % n) * n + x] + hgt[((y + n - 1) % n) * n + x]);
  const normal = Buffer.alloc(n * n * 3),
    rough = Buffer.alloc(n * n * 3);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        dx = (soft[y * n + ((x + 1) % n)] - soft[y * n + ((x + n - 1) % n)]) * 0.6,
        dy = (soft[((y + 1) % n) * n + x] - soft[((y + n - 1) % n) * n + x]) * 1.5;
      const l = hypot(dx, dy, 1);
      normal[i * 3] = 128 - (127 * dx) / l;
      normal[i * 3 + 1] = 128 - (127 * dy) / l;
      normal[i * 3 + 2] = 128 + 127 / l;
      rough[i * 3] = 255;
      rough[i * 3 + 1] = max(0, min(255, 255 * (0.38 + 0.05 * (soft[i] - 0.5)))); // roughness
      rough[i * 3 + 2] = 255; // metal
    }
  return { normal: png(n, n, normal), rough: png(n, n, rough) };
}
// Pack the maps into the exported file and point the stainless at them.
function withMaps(glb, maps) {
  const jsonLen = glb.readUInt32LE(12),
    json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  let bin = glb.subarray(20 + jsonLen + 8);
  const add = (data) => {
    const pad = (4 - (bin.length % 4)) % 4;
    bin = Buffer.concat([bin, Buffer.alloc(pad), data]);
    json.bufferViews.push({ buffer: 0, byteOffset: bin.length - data.length, byteLength: data.length });
    return json.bufferViews.length - 1;
  };
  json.images = [{ bufferView: add(maps.normal), mimeType: "image/png" }, { bufferView: add(maps.rough), mimeType: "image/png" }];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  json.textures = [{ sampler: 0, source: 0 }, { sampler: 0, source: 1 }];
  const paint = json.materials.find((m) => m.name === "Paint");
  paint.pbrMetallicRoughness = { baseColorFactor: [0.6, 0.62, 0.64, 1], metallicFactor: 1, roughnessFactor: 1, metallicRoughnessTexture: { index: 1 } };
  paint.normalTexture = { index: 0, scale: 0.14 };
  delete paint.extensions;
  const pad = (4 - (bin.length % 4)) % 4;
  bin = Buffer.concat([bin, Buffer.alloc(pad)]);
  json.buffers[0].byteLength = bin.length;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12),
    jh = Buffer.alloc(8),
    bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  jh.writeUInt32LE(text.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, text, bh, bin]);
}

const out = Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }));
const file = withMaps(out, brushed());
fs.writeFileSync(new URL("../../client/games/rig-hero/models/" + rig.id + ".glb", import.meta.url), file);
let tris = 0;
root.traverse((o) => o.isMesh && (tris += o.geometry.attributes.position.count / 3));
console.log(rig.id, file.length + " bytes", Math.round(tris) + " triangles");
