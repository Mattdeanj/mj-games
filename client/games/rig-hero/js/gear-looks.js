// What each gear card looks like on the rig, for the cards the stock models do
// not show: portal axles, mud and studded tyres, diff covers (air lockers,
// limited slip, re-gear), the V8 swap, the tow strap and a cage on closed bodies.
// Called from buildRig in rig-model.js. Everything here is added on top of the
// loaded model, so it works on every rig whatever its model.
import * as THREE from "../vendor/three.module.min.js";
import { roadLooks } from "./gear-looks-road.js";
import { trailLooks } from "./gear-looks-trail.js";
import { weld } from "./gear-weld.js";
import { survey, steps } from "./gear-fit.js";

// Where a rig's own tailpipes end, for rigs that do not have one each side: [metres right of centre, metres above hDep].
const PIPES = { "toyota-supra-mk4": [[-0.615, -0.044]] };

// Rigs with the engine behind the seats: how far behind the rear axle (ahead is less than nothing) a blower stands, in metres.
const AFT = { "dune-buggy": 0.25 };

export const PORTAL_DROP = 0.105; // metres the axle sits above the hub with portals

const UP = new THREE.Vector3(0, 1, 0);
const std = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function mesh(geo, mat, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.userData.gear = true;      // (tests/gear-fit.mjs looks for what hangs in the air)
  parent.add(m);
  return m;
}
// A tube between two points.
function tube(a, b, radius, mat, parent, seg = 10) {
  const d = new THREE.Vector3().subVectors(b, a),
    len = d.length();
  const m = mesh(new THREE.CylinderGeometry(radius, radius, len, seg), mat, parent);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
// Many copies of one shape, each placed by a callback.
function copies(geo, mat, parent, n, place) {
  const im = new THREE.InstancedMesh(geo, mat, n),
    o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, 1, 1);
    place(o, i);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  }
  im.castShadow = true;
  im.userData.gear = true;
  parent.add(im);
  return im;
}

const SKINS = new WeakMap();     // tyre treads already measured, by the tyre's own shape: wheels alike share one
export function gearLooks({ rig, veh, has, root, body, shell, wheels, axles, finishes, Y }) {
  const a = veh.a,
    b = veh.b,
    w = rig.w,
    cg = veh.cgH;
  const paint = finishes.get("Paint"),
    rubber = finishes.get("Rubber");
  // Where the bodywork is. Y(h) is a height over the ground of the stock rig; veh.hApp, hDep and hBelly have the lift in them
  // already and go through G, or a lifted rig's gear would ride up twice.
  const S = survey(shell, body), G = (h) => h - cg;

  const top = (x, z, fallback) => S.top(x, z, fallback);
  // The roof: where it begins and ends, and how far out it reaches before it falls away.
  let roofIs = null;
  const roofOf = () => {
    if (roofIs) return roofIs;
    const z0 = -(a - rig.ws) + rig.rake, zEnd = rig.type === "cyber" ? z0 + 1.3 : rig.cab ? -(a - rig.ws) + rig.cab - rig.tail : b + rig.ro - rig.tail * 0.5, high = Y(rig.roof);
    let z1 = z0 + 0.3; while (z1 < zEnd && (S.top(0, z1 + 0.04) ?? -9) > high - 0.2) z1 += 0.04;
    const mid = (z0 + z1) / 2, at = S.top(0, mid, high); let half = w * 0.2; while (half < w * 0.5 && (S.top(half + 0.02, mid) ?? -9) > at - 0.1 && (S.top(-half - 0.02, mid) ?? -9) > at - 0.1) half += 0.02;
    return (roofIs = { z0, z1, half });
  };

  // The tyres as modelled, each wheel its own: some rigs have other tyres behind than in front, or ones that stand off the hub.
  // In the wheel node's units: R, the middle x and the half width hx. wall(s, k): how far out the sidewall is at k of the radius, on
  // side s. In the wheel group's: in and out, how far it reaches inboard and outboard of the hub, and up, where its middle is.
  const tyres = wheels.map((wh, i) => {
    const node = wh.spin.children[0], parts = node.children.filter((o) => o.material?.name === "Rubber"), box = new THREE.Box3(), q = new THREE.Vector3(), out = Math.sign(veh.wheels[i].lx) || 1;
    for (const o of parts) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); o.updateMatrix(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix)); }
    const r0 = rig.tire * 0.0127; if (box.isEmpty()) box.set(new THREE.Vector3(-r0 * 0.34, -r0, -r0), new THREE.Vector3(r0 * 0.34, r0, r0));
    const R = Math.max(box.max.y, box.max.z), walls = new Map(), k = node.scale.x, flip = Math.abs(node.quaternion.y) > 0.9 ? -1 : 1, e = [box.min.x * k * flip * out, box.max.x * k * flip * out];
    const wall = (s, at) => { const key = s + ":" + at; if (walls.has(key)) return walls.get(key); let x = -Infinity; for (const o of parts) { const g = o.geometry.attributes.position; for (let n = 0; n < g.count; n++) { q.fromBufferAttribute(g, n).applyMatrix4(o.matrix); if (q.x * s > x && Math.abs(Math.hypot(q.y, q.z) / R - at) < 0.045) x = q.x * s; } } x = Number.isFinite(x) ? x * s : s > 0 ? box.max.x : box.min.x; walls.set(key, x); return x; };
    let rim = null; for (const o of node.children) if (o.material?.name === "Rim") { o.geometry.computeBoundingBox(); o.updateMatrix(); (rim ||= new THREE.Box3()).union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix)); }
    // the tread itself: how far out the rubber is at x and angle t, by 1 cm and a degree and a half (made only for the studs)
    let skin = null; const tread = (x, t) => {
      if (!skin) { const had = parts.length ? SKINS.get(parts[0].geometry) || SKINS.set(parts[0].geometry, {}).get(parts[0].geometry) : {}, as = parts.map((o) => o.geometry.id + ":" + o.matrix.elements.map((e) => e.toFixed(3))).join(); skin ||= had[as];
      if (!skin) { skin = new Map(); const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); for (const o of parts) { const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; for (let i = 0; i < n; i += 3) { [A, B, C].forEach((p, j) => p.fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i + j) : i + j).applyMatrix4(o.matrix)); if (Math.max(Math.hypot(A.y, A.z), Math.hypot(B.y, B.z), Math.hypot(C.y, C.z)) < R * 0.86) continue; const m = Math.min(24, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / 0.012)); for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { q.set(0, 0, 0).addScaledVector(A, u / m).addScaledVector(B, v / m).addScaledVector(C, (m - u - v) / m); const key = Math.round(q.x * 100) * 400 + Math.floor((Math.atan2(q.z, q.y) + Math.PI) * 38.2), r = Math.hypot(q.y, q.z); if (r > (skin.get(key) || 0)) skin.set(key, r); } } } had[as] = skin; } }
      return skin.get(Math.round(x * 100) * 400 + Math.floor((Math.atan2(Math.sin(t), Math.cos(t)) + Math.PI) * 38.2)) || 0;
    };
    return { node, R, tread, x: (box.min.x + box.max.x) / 2, hx: (box.max.x - box.min.x) / 2, wall, k, flip, in: -Math.min(...e), out: Math.max(...e), up: wh.spin.position.y, rim };
  });

  const { R, hx } = tyres[0], grow = veh.r / (rig.tire * 0.0127); // 40s scale the wheel node

  // ---- Mud tyres: tall staggered shoulder lugs and a broken centre rib.
  const tread = veh.tread ? veh.tread.id : "at";
  if (tread === "mt") {
    const n = 24,
      step = (Math.PI * 2) / n;
    for (const { node, R, hx, x, wall } of tyres) {
      const lug = new THREE.BoxGeometry(hx * 0.5, R * 0.06, R * 0.105), biter = new THREE.BoxGeometry(0.014, R * 0.1, R * 0.06);
      copies(lug, rubber, node, n * 2, (o, i) => {
        const s = i < n ? 1 : -1,
          t = ((i % n) + (s > 0 ? 0 : 0.5)) * step;
        o.rotation.x = t;
        o.position.set(x + s * hx * 0.76, Math.cos(t) * R * 0.988, Math.sin(t) * R * 0.988);
        o.rotateY(s * 0.22);
      });
      // Side biters: the blocks that run down onto the sidewall.
      copies(biter, rubber, node, n * 2, (o, i) => {
        const s = i < n ? 1 : -1,
          t = ((i % n) + (s > 0 ? 0 : 0.5)) * step;
        o.rotation.x = t;
        o.position.set(wall(s, 0.9) + s * 0.002, Math.cos(t) * R * 0.895, Math.sin(t) * R * 0.895);
      });
    }
  }

  // ---- Studded tyres: rows of steel studs, and the pale winter band on the sidewall.
  if (tread === "snow") {
    const stud = new THREE.CylinderGeometry(0.0045, 0.0065, 0.012, 6),
      metal = std("#e8edf2", 0.22, 1),
      band = std("#bfe3f5", 0.6);
    const rows = [-0.62, -0.22, 0.22, 0.62],
      n = 34;
    for (const { node, R, hx, x, wall, tread } of tyres) {
      const ring = new THREE.TorusGeometry(R * 0.8, 0.0045, 6, 56).rotateY(Math.PI / 2);
      copies(stud, metal, node, rows.length * n, (o, i) => {
        // a stud goes in rubber: on a block of the tread if there is one close by, else in the floor between them
        const row = Math.floor(i / n), t0 = ((i % n) + (row % 2) * 0.5) * ((Math.PI * 2) / n), sx = x + rows[row] * hx; let t = t0, rr = 0;
        for (const d of [0, 0.05, -0.05, 0.1, -0.1]) { const r = tread(sx, t0 + d); if (r > rr + 0.012) { rr = r; t = t0 + d; } }
        if (!rr) rr = R * 0.97; rr += 0.002;
        o.rotation.x = t;
        o.position.set(sx, Math.cos(t) * rr, Math.sin(t) * rr);
      });
      for (const s of [-1, 1]) mesh(ring, band, node).position.x = wall(s, 0.8);
    }
  }

  // ---- Sand paddles: scoops right across the tread that throw sand behind the tyre.
  if (tread === "sand") {
    const n = 12;
    for (const { node, R, hx, x } of tyres) copies(new THREE.BoxGeometry(hx * 1.86, R * 0.085, 0.02), rubber, node, n, (o, i) => { const t = i * Math.PI * 2 / n; o.rotation.x = t - 0.35; o.position.set(x, Math.cos(t) * R * 1.01, Math.sin(t) * R * 1.01); });
  }
  // ---- Road tyres: a smooth band over the block tread. Slicks are one band; performance tyres have two grooves cut
  // round them and street tyres three, shown as the gaps between narrower bands.
  if (tread === "slick" || tread === "perf" || tread === "street") {
    const cuts = tread === "slick" ? 0 : tread === "perf" ? 2 : 3, gap = 0.016, smooth = std("#121212", tread === "slick" ? 0.55 : 0.8);
    for (const { node, R, hx, x } of tyres) for (let i = 0, wAll = hx * 1.9, wOne = (wAll - cuts * gap) / (cuts + 1); i <= cuts; i++)
      mesh(new THREE.CylinderGeometry(R * 1.004, R * 1.004, wOne, 40, 1, true).rotateZ(Math.PI / 2), smooth, node).position.x = x - wAll / 2 + wOne / 2 + i * (wOne + gap);
  }

  // ---- Portal axles: a gear case at each hub that carries the axle above the
  // wheel centre. The axle beam itself is lifted in step() below.
  const portal = has("portal-axels");
  if (portal) {
    const alloy = std("#9ea5ac", 0.38, 0.8),
      dark = std("#24272b", 0.5, 0.6),
      brass = std("#c8932e", 0.35, 0.9);
    const r1 = 0.094,
      r2 = 0.07,
      P = PORTAL_DROP;
    // Outline of the case seen along the axle: two gear housings and the web between.
    const shape = new THREE.Shape(),
      k = Math.asin((r1 - r2) / P);
    shape.absarc(0, 0, r1, Math.PI + k, -k, false);
    shape.absarc(0, P, r2, -k, Math.PI + k, false);
    shape.closePath();
    const deep = 0.115;
    const caseGeo = new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 20 });
    caseGeo.rotateY(Math.PI / 2); // extrude along +x, outline in (z, y)
    const bolt = new THREE.CylinderGeometry(0.0075, 0.0075, 0.012, 6).rotateZ(Math.PI / 2),
      rib = new THREE.BoxGeometry(0.012, P + 0.05, 0.014),
      plug = new THREE.CylinderGeometry(0.014, 0.014, 0.014, 8).rotateZ(Math.PI / 2),
      tubeEnd = new THREE.CylinderGeometry(0.058, 0.066, 0.07, 14).rotateZ(Math.PI / 2);
    for (const [i, wh] of wheels.entries()) {
      const out = Math.sign(veh.wheels[i].lx) || 1,
        g = new THREE.Group();
      // Inboard of the wheel centre: from inside the barrel to just past the tyre's inner wall.
      const inner = Math.max(0.1, tyres[i].in) + 0.05;
      g.position.set(-out * inner, tyres[i].up, 0);
      g.scale.x = out;
      wh.g.add(g);
      mesh(caseGeo, alloy, g);
      // Cover bolts round the inboard face, and stiffening ribs.
      copies(bolt, dark, g, 12, (o, n) => {
        const u = n / 12,
          t = u * Math.PI * 2;
        const upper = Math.sin(t) > 0.2;
        o.position.set(-0.012, upper ? P + Math.sin(t) * (r2 - 0.014) : Math.sin(t) * (r1 - 0.016), Math.cos(t) * ((upper ? r2 : r1) - 0.015));
      });
      for (const z of [-0.03, 0.03]) mesh(rib, alloy, g).position.set(-0.011, P / 2, z);
      mesh(plug, brass, g).position.set(-0.014, -0.045, 0);
      mesh(tubeEnd, dark, g).position.set(-0.04, P, 0);
    }
  }

  // ---- Diff covers. Air lockers: red covers and a blue air line to each axle.
  // Limited slip: finned alloy cover. Re-gear: gold cover with the ratio tag.
  const air = has("air-lockers"),
    lsd = has("limited-slip-differential"),
    regear = has("re-gear-kit");
  const hoses = [];
  if (air || lsd || regear) {
    const cover = std(air ? "#c8281e" : regear ? "#c99a2c" : "#c9ced3", air ? 0.42 : 0.3, air ? 0.35 : 0.9),
      dark = std("#1d1f22", 0.5, 0.6),
      alloy = std("#d5d9dd", 0.3, 0.9),
      blue = std("#2a78d6", 0.5, 0.1);
    const disc = new THREE.CylinderGeometry(0.118, 0.126, 0.04, 20).rotateX(Math.PI / 2),
      dome = new THREE.SphereGeometry(0.105, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.42),
      bolt = new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6).rotateX(Math.PI / 2),
      fin = new THREE.BoxGeometry(0.17, 0.011, 0.03),
      tag = new THREE.BoxGeometry(0.05, 0.028, 0.006),
      fitting = new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8);
    const face = (parent, sign, reach) => {
      const g = new THREE.Group();
      g.position.z = sign * reach;
      g.scale.z = sign;
      parent.add(g);
      mesh(disc, cover, g);
      mesh(dome, cover, g).position.z = 0.02;
      copies(bolt, dark, g, 10, (o, n) => o.position.set(Math.cos(n * 0.628) * 0.108, Math.sin(n * 0.628) * 0.108, 0.024));
      if (lsd) for (let n = -2; n <= 2; n++) mesh(fin, air || regear ? cover : alloy, g).position.set(0, n * 0.034, 0.058 - Math.abs(n) * 0.008);
      if (regear) mesh(tag, alloy, g).position.set(0.055, -0.07, 0.027);
      return g;
    };
    const reach = Math.max(0.06, Math.min(veh.r - veh.clr, rig.diffR || 9)) + 0.004;
    for (const [i, axle] of axles.entries()) {
      const sign = i ? 1 : -1;
      if (axle.visible) face(axle.children[0], sign, reach);
      else {
        // Independent front: the case is on the chassis.
        const house = body.getObjectByName("Front differential");
        if (house) face(house, -1, 0.128);
      }
      if (air && axle.visible) {
        mesh(fitting, alloy, axle.children[0]).position.set(0.05, reach * 0.8, 0);
        const hose = mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6), blue, root);
        // it comes out of the floor of the car, wherever that is over the axle
        let at = null; for (const dz of [0.18, 0.1, 0.26, 0.34, 0.42, 0]) for (const x of [0.16, 0.1, 0.22, 0.04, 0.3]) { const z = i ? b - dz : -a + dz, y = S.under(x, z); if (y !== null && !at) at = { x, y: y + 0.015, z }; }
        hoses.push({ hose, axle, at: at || { x: 0.16, y: G(veh.hBelly) + 0.16, z: i ? b - 0.18 : -a + 0.18 } });
      }
    }
  }

  // ---- Supercharger (the card was the V8 swap; same id): a blower through the bonnet. No exhaust tips: every rig model already has its own.
  if (veh.eng && veh.eng.ind === "sc" && veh.eng.ind0 !== "sc" && !veh.ev) {      // a blower added in the garage (INDUCTIONS in rigs.js)
    const soot = std("#0c0c0d", 0.9),
      alloy = std("#3b3f45", 0.4, 0.75),
      polished = std("#e4e7ea", 0.16, 1),
      belt = std("#17181a", 0.8);
    const zf = -(a + rig.fo) + 0.08,
      zw = -(a - rig.ws),
      aft = AFT[rig.id],
      zc = aft ? b + aft : zf + (zw - zf) * (rig.type === "cyber" ? 0.62 : 0.56);
    const bw = Math.min(0.3, w * 0.155) * (rig.type === "f1" ? 0.7 : 1),
      bl = Math.min(0.4, aft ? 0.34 : (zw - zf) * 0.3);
    // Sit the case on the lowest bonnet height under it so no edge floats.
    let lo = Infinity,
      hi = -Infinity;
    for (const x of [-bw / 2, 0, bw / 2])
      for (const z of [zc - bl / 2, zc, zc + bl / 2]) {
        const y = top(x, z, Y(rig.hood));
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    const g = new THREE.Group();
    g.position.set(0, hi, zc);
    body.add(g);
    const sink = hi - lo + 0.02,
      ch = 0.12;
    mesh(new THREE.BoxGeometry(bw, ch + sink, bl), alloy, g).position.y = (ch - sink) / 2;
    // Ribbed case sides.
    for (const s of [-1, 1]) for (let n = 0; n < 5; n++) mesh(new THREE.BoxGeometry(0.012, 0.01, bl * 0.9), polished, g).position.set(s * (bw / 2 + 0.004), 0.02 + n * 0.022, 0);
    // Drive snout, pulley and belt at the front.
    mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 14).rotateX(Math.PI / 2), alloy, g).position.set(0, 0.065, -bl / 2 - 0.035);
    mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 18).rotateX(Math.PI / 2), polished, g).position.set(0, 0.065, -bl / 2 - 0.08);
    mesh(new THREE.BoxGeometry(0.1, 0.11 + sink, 0.022), belt, g).position.set(0, 0.01 - sink / 2, -bl / 2 - 0.08);
    // The intake scoop on top: three throats facing forward.
    const sw = bw * 0.86,
      sl = bl * 0.78,
      sh = 0.085,
      sy = ch + 0.012;
    mesh(new THREE.BoxGeometry(bw * 0.7, 0.03, bl * 0.6), alloy, g).position.y = ch + 0.006;
    const side = new THREE.Shape();
    side.moveTo(-sl / 2, 0);
    side.lineTo(-sl / 2, sh);
    side.lineTo(sl * 0.1, sh);
    side.lineTo(sl / 2, sh * 0.25);
    side.lineTo(sl / 2, 0);
    side.closePath();
    const hat = new THREE.ExtrudeGeometry(side, { depth: sw, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
    hat.translate(0, 0, -sw / 2).rotateY(-Math.PI / 2); // profile runs front (-z) to back
    mesh(hat, polished, g).position.y = sy;
    mesh(new THREE.BoxGeometry(sw * 0.9, sh * 0.74, 0.012), soot, g).position.set(0, sy + sh / 2, -sl / 2 - 0.004);
    for (const n of [-1, 1]) mesh(new THREE.BoxGeometry(0.012, sh * 0.8, 0.02), polished, g).position.set((n * sw * 0.9) / 6, sy + sh / 2, -sl / 2 - 0.004);
  }

  // ---- Tow strap: a rolled strap with its shackle, carried on the rear bumper.
  if (has("tow-strap") && !rig.wrecker) {
    const web = std("#e8b417", 0.85),
      red = std("#c7261c", 0.45, 0.5),
      steel = std("#9aa0a6", 0.35, 0.9);
    const g = new THREE.Group(), y = G(veh.hDep) + 0.2, on = S.perch(1, [0.3, 0.24, 0.18, 0.12, 0.34].map((x) => -x * w), steps(y - 0.06, y + 0.5, 0.03, y), 0.09, 0.08) || { x: -w * 0.3, y, z: b + rig.ro, mid: b + rig.ro };
    g.position.set(on.x, on.y, on.z + 0.045);
    body.add(g);
    const back = Math.max(0.03, on.z - on.mid + 0.05); mesh(new THREE.BoxGeometry(0.07, 0.07, back), std("#1b1c1e", 0.6, 0.5), g).position.z = -0.015 - back / 2; // the bracket it hangs on
    mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 22).rotateX(Math.PI / 2), web, g);
    for (let n = 1; n < 5; n++) mesh(new THREE.TorusGeometry(0.085 - n * 0.016, 0.0035, 4, 22), std("#a87f0c", 0.9), g).position.z = 0.045;
    mesh(new THREE.BoxGeometry(0.2, 0.022, 0.1), std("#1b1c1e", 0.8), g); // the tie that holds the roll
    mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 16, Math.PI * 1.25).rotateZ(-Math.PI * 0.125), red, g).position.set(0, -0.115, 0.01);
    mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.085, 8).rotateZ(Math.PI / 2), steel, g).position.set(0, -0.1, 0.01);
  }

  // ---- Nitrous: a blue bottle lying along the edge of the roof (clear of the Afterburner's cradles), valve to the rear with
  // a braided line down the back. Two empty marks under the tail are where game.js draws the blue flame; no pipes are
  // added, every rig has its own.
  if (has("nitrous") && !rig.pod) {
    const zr = b + (rig.ro || 0.8);
    // a rig whose model has one tailpipe gets one flame, out of that pipe (metres right of centre, metres above its departure height)
    const pipes = PIPES[rig.id];
    if (!veh.ev && rig.id === "corvette-zr1x") {
      // Four center tips on the body, measured from the rear axle.
      for (const x of [-.174, -.058, .058, .174]) {
        const o = new THREE.Object3D();
        o.name = "NosFlame";
        o.position.set(x, Y(.288), rig.wb * .51 + rig.ro - .014);
        body.add(o);
      }
    } else if (!veh.ev && pipes) for (const [x, dy] of pipes) { const o = new THREE.Object3D(); o.name = "NosFlame"; o.position.set(x, G(veh.hDep + dy), zr + 0.06); body.add(o); }
    else if (!veh.ev) for (const sx of [-1, 1]) { const o = new THREE.Object3D(); o.name = "NosFlame"; o.position.set(sx * w * 0.27, Y(Math.max(0.24, veh.r * 0.8)), zr - 0.04); body.add(o); }
    // the flattest place for it: on the right of the roof if that will do, else wherever behind the windscreen it can lie
    let spot = null; for (const x0 of [Math.max(0.3, w / 2 - 0.34), 0.3, 0.2, 0.45]) for (const z of steps(-(a - rig.ws) + rig.rake + 0.4, zr - 0.4, 0.12, -(a - rig.ws) + rig.rake + 1.0)) {
      const q = S.topOf(x0 - 0.09, x0 + 0.09, z - 0.26, z + 0.26); if (!q || q.share < 0.6) continue;
      const c = Math.max(0, q.hi - q.lo - 0.05) * 3 + Math.abs(z - (-(a - rig.ws) + rig.rake + 1.0)) * 0.15 + Math.abs(x0 - Math.max(0.3, w / 2 - 0.34)) * 0.2 + Math.max(0, Y(rig.belt - 0.25) - q.lo) * 2 + Math.max(0, q.hi - q.mid - 0.03) * 4 + Math.max(0, q.hi - Y(rig.roof)) * 3; if (!spot || c < spot.c) spot = { c, x: x0, z, hi: q.hi };
    }
    if (spot) {
      const x = spot.x, zB = spot.z, rad = 0.09, len = 0.66, cy = spot.hi + rad + 0.03, blue = std("#1f4fd0", 0.3, 0.55), steel = std("#b9bdc2", 0.3, 0.9), dark = std("#141517", 0.5, 0.6);
      mesh(new THREE.LatheGeometry([[0, -len / 2], [rad * 0.7, -len / 2 + 0.01], [rad, -len / 2 + 0.06], [rad, len / 2 - 0.1], [rad * 0.8, len / 2 - 0.04], [rad * 0.36, len / 2], [0.03, len / 2 + 0.01]].map(([r, z]) => new THREE.Vector2(r, z)), 20).rotateX(Math.PI / 2).translate(x, cy, zB), blue, body);
      mesh(new THREE.CylinderGeometry(rad + 0.002, rad + 0.002, 0.16, 20, 1, true).rotateX(Math.PI / 2).translate(x, cy, zB - 0.02), std("#e9edf2", 0.5, 0.1), body);   // the label band
      mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 10).rotateX(Math.PI / 2).translate(x, cy, zB + len / 2 + 0.04), steel, body);
      mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12).translate(x, cy + 0.055, zB + len / 2 + 0.045), std("#c22a22", 0.5, 0.3), body);
      for (const dz of [-0.2, 0.16]) { mesh(new THREE.TorusGeometry(rad + 0.008, 0.012, 6, 20, Math.PI).rotateY(Math.PI / 2).translate(x, cy, zB + dz), steel, body); mesh(new THREE.BoxGeometry(rad * 2.5, 0.03, 0.05).translate(x, cy - rad - 0.015, zB + dz), dark, body);
        for (const s of [-1, 1]) { const f = top(x + s * rad, zB + dz, null); if (f !== null && f < cy - rad - 0.02) mesh(new THREE.BoxGeometry(0.03, cy - rad - f + 0.01, 0.045).translate(x + s * rad, (cy - rad + f - 0.01) / 2, zB + dz), dark, body); } }
      const zEnd = Math.min(zr - 0.25, zB + 0.9), yEnd = top(x, zEnd, cy - rad);
      tube(new THREE.Vector3(x, cy, zB + len / 2 + 0.07), new THREE.Vector3(x, yEnd + 0.015, zEnd), 0.011, steel, body, 6);
    }
  }

  // ---- Thrusters: the Roadster's cold-gas pack on any rig. Four nozzles in a carbon bar across the tail (they fire at
  // full throttle), one pointing down at each corner (hover, jump and flips).
  if (has("thrusters") && !rig.rocket && !rig.pod) {
    const zr = b + (rig.ro || 0.8), zf = -(a + (rig.fo || 0.8)), carbon = std("#1a1c20", 0.45, 0.35), steel = std("#c3c8ce", 0.28, 0.95), dark = std("#0b0c0e", 0.6, 0.4);
    // Record the fitted lips, including any suspension lift, for the particle renderer.
    const outlets = root.userData.outlets = { rear: [], lift: [], roll: [] };
    const half = Math.min(0.72, w / 2 - 0.12), y0 = G(veh.hDep) + 0.07, bar = S.perch(1, [0], steps(y0 - 0.04, y0 + 0.3, 0.03, y0), half * 0.8, 0.05) || { y: y0, z: zr, mid: zr }, yT = bar.y, zT = bar.z + 0.03;
    mesh(new THREE.BoxGeometry(half * 2 + 0.2, 0.11, 0.09).translate(0, yT, zT), carbon, body);
    for (const s of [-1, 1]) for (const k of [0.62, 0.3]) { const f = S.tail(s * half * k, yT); if (f === null || f < zT - 0.6) continue; const l = Math.max(0.03, zT - f + 0.02); mesh(new THREE.BoxGeometry(0.06, 0.06, l).translate(s * half * k, yT, zT - l / 2), dark, body); break; } // its arms
    for (const x of [-half, -half * 0.45, half * 0.45, half]) {
      outlets.rear.push([x, yT + cg, zT + 0.165]);
      mesh(new THREE.LatheGeometry([[0.022, 0], [0.03, 0.02], [0.03, 0.05], [0.05, 0.13], [0.052, 0.135]].map(([r, z]) => new THREE.Vector2(r, z)), 16).rotateX(Math.PI / 2).translate(x, yT, zT + 0.03), steel, body);
      mesh(new THREE.CircleGeometry(0.03, 14).translate(x, yT, zT + 0.07), dark, body);
    }
    // One at each corner, on the flank ahead of the front wheel or behind the back one; where a rig has no body there, on what is nearest.
    for (const sx of [-1, 1]) for (const end of [-1, 1]) {
      const axle = end < 0 ? -a : b, tip = end < 0 ? zf : zr, y1 = G(end < 0 ? veh.hApp : veh.hDep) + 0.05; let at = null;
      for (const dy of [0, 0.06, 0.12, 0.2, 0.3, 0.45]) for (const dz of [0.3, 0.2, 0.4, 0.12, 0.5, 0.65, 0.9, 1.15]) {
        const z = tip - end * dz, f = S.flankOf(sx, y1 + dy - 0.04, y1 + dy + 0.04, z - 0.07, z + 0.07); if (!f || f.share < 0.4) continue;
        const c = Math.max(0, w / 2 - f.hi) + dy * 0.8 + Math.abs(dz - 0.3) * 0.5 + (f.hi - f.mid) + (Math.abs(z - axle) < veh.r + 0.1 && f.hi > w / 2 - 0.35 && y1 + dy < veh.r * 2 - cg ? 1 : 0); if (!at || c < at.c) at = { c, x: f.hi, in: f.mid, y: y1 + dy, z };
      }
      if (!at) continue;
      const x = sx * (at.x + 0.015), y = at.y - 0.05, l = at.x - at.in + 0.05;
      mesh(new THREE.BoxGeometry(0.07, 0.09, 0.16).translate(x, at.y, at.z), carbon, body); mesh(new THREE.BoxGeometry(l, 0.05, 0.08).translate(x - sx * l / 2, at.y, at.z), dark, body);
      outlets.lift.push([x, y + cg - 0.08, at.z]);
      mesh(new THREE.LatheGeometry([[0.018, 0], [0.024, -0.02], [0.04, -0.09]].map(([r, yy]) => new THREE.Vector2(r, yy)), 14).translate(x, y + 0.01, at.z), steel, body);
    }
    // The original kit had no physical mouths for the two roll jets.
    for (const sign of [-1, 1]) {
      let y = Math.max(Y(0.45), G(veh.hBelly) + 0.12), f = null; for (const t of steps(y - 0.06, Y(rig.belt), 0.04, y)) { const q = S.flank(sign, t, 0); if (q !== null && (f === null || q > f + 0.06)) { f = q; y = t; } }
      const x = sign * ((f ?? w / 2) + 0.058);
      mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.19, 16).rotateZ(Math.PI / 2).translate(x - sign * 0.095, y, 0), steel, body);
      mesh(new THREE.CircleGeometry(0.038, 16).rotateY(sign * Math.PI / 2).translate(x + sign * 0.001, y, 0), dark, body);
      outlets.roll.push([x, y + cg, 0]);
    }
  }

  // ---- Afterburner: a jet engine strapped to the roof, nozzle to the rear. The disc inside the nozzle carries a
  // material named Afterburner: game.js finds that mesh and draws the flame on it, as it does on the Tumbler.
  if (has("afterburner") && !rig.jet && !rig.pod) {
    const zA = -(a - rig.ws) + rig.rake + 0.1,
      len = 1.25,
      rad = 0.17,
      z0 = zA + len / 2 + 0.05;
    const roofY = Math.max(top(0, z0 - 0.35, Y(rig.roof)), top(0, z0 + 0.35, Y(rig.roof)), top(0.2, z0, Y(rig.roof))),
      cy = roofY + rad + 0.09;
    const casing = std("#3b3f45", 0.38, 0.85),
      dark = std("#141517", 0.5, 0.6),
      hot = std("#6b5a48", 0.45, 0.9),
      strap = std("#c8a53a", 0.8, 0);
    const lathe = (pts, mat) => mesh(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 28).rotateX(Math.PI / 2).translate(0, cy, z0), mat, body);
    // intake lip, compressor casing with two flanges, the hot section, and the nozzle petals closing in
    lathe([[rad * 0.72, -len / 2 + 0.04], [rad * 1.04, -len / 2], [rad * 1.08, -len / 2 + 0.06], [rad, -len / 2 + 0.14], [rad, 0.05], [rad * 1.07, 0.06], [rad * 1.07, 0.1], [rad, 0.11], [rad * 0.98, 0.34]], casing);
    lathe([[rad * 0.98, 0.34], [rad * 1.02, 0.36], [rad * 0.94, len / 2 - 0.08], [rad * 0.8, len / 2], [rad * 0.74, len / 2], [rad * 0.86, len / 2 - 0.1], [rad * 0.86, 0.3]], hot);
    lathe([[0, -len / 2 - 0.07], [rad * 0.3, -len / 2 + 0.03], [rad * 0.34, -len / 2 + 0.1], [0, -len / 2 + 0.1]], casing); // spinner
    for (let i = 0; i < 12; i++) { const f = mesh(new THREE.BoxGeometry(0.008, rad * 0.62, 0.05), dark, body); f.position.set(0, cy, z0 - len / 2 + 0.11); f.rotation.z = (i * Math.PI) / 6; f.translateY(rad * 0.62); f.rotateY(0.5); }
    lathe([[0, -len / 2 + 0.13], [rad * 0.97, -len / 2 + 0.13]], dark);
    mesh(new THREE.CircleGeometry(rad * 0.84, 24).translate(0, cy, z0 + len / 2 - 0.14), new THREE.MeshStandardMaterial({ name: "Afterburner", color: "#1a0d06", emissive: "#ff6a1a", emissiveIntensity: 0.9, roughness: 0.6 }), body);
    // fuel line along the side, then two cradles on feet and a ratchet strap over each
    tube(new THREE.Vector3(rad * 0.8, cy + rad * 0.72, z0 - len / 2 + 0.2), new THREE.Vector3(rad * 0.8, cy + rad * 0.72, z0 + 0.3), 0.012, dark, body, 6);
    for (const dz of [-0.36, 0.3]) {
      const z = z0 + dz;
      mesh(new THREE.BoxGeometry(rad * 2.5, 0.035, 0.07).translate(0, cy - rad - 0.02, z), dark, body);
      for (const sx of [-1, 1]) {
        const foot = top(sx * rad * 1.15, z, roofY);
        tube(new THREE.Vector3(sx * rad * 1.15, cy - rad - 0.02, z), new THREE.Vector3(sx * rad * 1.15, foot, z), 0.018, dark, body, 6);
        mesh(new THREE.BoxGeometry(0.09, 0.014, 0.09).translate(sx * rad * 1.15, foot + 0.007, z), dark, body);
      }
      mesh(new THREE.TorusGeometry(rad + 0.008, 0.012, 4, 20, Math.PI).scale(1, 1, 2.6).translate(0, cy, z + 0.09), strap, body);
      mesh(new THREE.BoxGeometry(0.05, 0.03, 0.07).translate(rad * 0.75, cy + rad * 0.72, z + 0.09), casing, body); // ratchet
    }
  }

  // ---- Trail Lights: one card, three sets of lamps. A light bar across the top of the windscreen, a ditch light on
  // each corner of the scuttle, and a rock light in each wheel arch. Every lens carries the material named TrailLamp:
  // js/night.js turns it up at night, and the light the lamps throw on the trail is made there too.
  // A rig whose model already has a row of lamps up top (BAR_OWN) keeps its own and gets no second bar.
  if (has("trail-lights") && !rig.pod) {
    const BAR_OWN = { "dune-buggy": 1 };
    const house = std("#121316", 0.5, 0.6), bracket = std("#1b1d21", 0.45, 0.8);
    const lens = new THREE.MeshStandardMaterial({ name: "TrailLamp", color: "#dfe6ee", emissive: "#eef4ff", emissiveIntensity: 0.25, roughness: 0.25, metalness: 0.1 });
    const zA = -(a - rig.ws) + rig.rake + 0.02;                       // the top of the windscreen
    const roofY = Math.max(top(0, zA + 0.08, null) ?? -9, top(w * 0.18, zA + 0.08, null) ?? -9, top(-w * 0.18, zA + 0.08, null) ?? -9);
    if (!BAR_OWN[rig.id] && roofY > Y(rig.hood) + 0.15) {
      // the roof edge: as wide as the roof is here, less a margin
      let half = w * 0.2;
      for (let x = w * 0.2; x < w * 0.5; x += 0.02) { const y = top(x, zA + 0.08, null); if (y === null || y < roofY - 0.1) break; half = x; }
      half = Math.max(0.3, Math.min(0.62, half - 0.05));
      const y = roofY + 0.075 + (has("roll-cage") && rig.type !== "open" && rig.type !== "tumbler" ? 0.07 : 0), z = zA - 0.02, n = Math.max(6, Math.round(half * 2 / 0.085));
      mesh(new THREE.BoxGeometry(half * 2, 0.07, 0.075).translate(0, y, z), house, body);
      mesh(new THREE.BoxGeometry(half * 2 - 0.03, 0.046, 0.012).translate(0, y, z - 0.04), lens, body);
      // the dividers between the LEDs, and a finned back
      copies(new THREE.BoxGeometry(0.008, 0.05, 0.016), house, body, n - 1, (o, i) => o.position.set(-half + ((i + 1) * half * 2) / n, y, z - 0.041));
      copies(new THREE.BoxGeometry(half * 2 - 0.04, 0.006, 0.02), bracket, body, 5, (o, i) => o.position.set(0, y - 0.026 + i * 0.013, z + 0.045));
      for (const sx of [-1, 1]) {
        mesh(new THREE.BoxGeometry(0.014, 0.1, 0.06).translate(sx * (half + 0.007), y - 0.02, z), bracket, body);
        const foot = top(sx * half, zA + 0.08, roofY);
        tube(new THREE.Vector3(sx * (half + 0.007), y - 0.06, z), new THREE.Vector3(sx * half, foot, zA + 0.08), 0.012, bracket, body, 6);
      }
    }
    // Ditch lights: a round pod on a stalk at each corner of the scuttle, turned outward.
    {
      const zc = -(a - rig.ws) - 0.06;
      for (const sx of [-1, 1]) {
        let x = sx * (w / 2 - 0.12), y0 = top(x, zc, null);
        if (y0 === null || y0 < Y(rig.hood) - 0.25) { x = sx * (w / 2 - 0.24); y0 = top(x, zc, null); }
        if (y0 === null || y0 > Y(rig.hood) + 0.3) continue;       // nothing to stand it on here (or a screen that comes this far forward)
        const g = new THREE.Group(); g.position.set(x, y0, zc); g.rotation.y = -sx * 0.38; body.add(g);
        tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.07, 0), 0.01, bracket, g, 6);
        mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.06, 16).rotateX(Math.PI / 2).translate(0, 0.105, 0), house, g);
        mesh(new THREE.CircleGeometry(0.041, 16).rotateY(Math.PI).translate(0, 0.105, -0.031), lens, g);
      }
    }
    const up = new THREE.Raycaster();
    // Rock lights: a small puck under the top of each wheel arch.
    for (const sx of [-1, 1]) for (const zz of [-a, b]) {
      // straight up from over the tyre to whatever is there; on a rig with open wheels, under the floor beside them
      let x = 0, y = null, z = zz; for (const k of [0.2, 0.1, 0.3, 0.02, 0.4]) { x = sx * Math.max(0.2, veh.halfTrack - k); up.set(new THREE.Vector3(x, G(veh.r * 1.5), zz), UP); up.far = veh.r + 0.7; const h = up.intersectObject(shell, true)[0]; if (h) { y = h.point.y - 0.008; break; } }
      if (y === null) for (const dz of [0, 0.25, 0.45, 0.65, 0.9]) { for (const k of [0.42, 0.34, 0.26, 0.18, 0.1]) { z = zz + (zz < 0 ? dz : -dz); const u = S.under(sx * k * w, z); if (u !== null) { x = sx * k * w; y = u - 0.007; break; } } if (y !== null) break; }
      if (y === null) continue;
      mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.018, 12).translate(x, y, z), house, body);
      mesh(new THREE.CircleGeometry(0.026, 12).rotateX(Math.PI / 2).translate(x, y - 0.0095, z), lens, body);
    }
  }

  // ---- Roll cage on a closed body: an outside cage that follows the roof.
  if (has("roll-cage") && rig.type !== "open" && rig.type !== "tumbler" && rig.type !== "f1" && rig.type !== "buggy") {
    const bar = std("#16181b", 0.42, 0.7),
      rad = 0.027;
    const zA = -(a - rig.ws) + rig.rake + 0.06; // top of the windscreen
    const cab = rig.cab || rig.type === "unimog", zEnd = cab ? roofOf().z1 - 0.06 : rig.type === "cyber" ? zA + 1.3 : b + rig.ro - rig.tail - 0.14;
    // Find the roof edge: step outward until the roof falls away.
    const mid = (zA + zEnd) / 2,
      roofMid = top(0, mid, Y(rig.roof));
    let xr = w * 0.26;
    for (let x = w * 0.26; x < w * 0.5; x += 0.02) {
      if (top(x, mid, -9) < roofMid - 0.09) break;
      xr = x;
    }
    xr -= 0.03;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const zs = [zA, zA + (zEnd - zA) * 0.36, zA + (zEnd - zA) * 0.7, zEnd];
    const rail = zs.map((z) => top(xr, z, roofMid) + rad + 0.03);
    for (const s of [-1, 1]) {
      for (let n = 0; n < 3; n++) tube(V(s * xr, rail[n], zs[n]), V(s * xr, rail[n + 1], zs[n + 1]), rad, bar, body);
      // Down the windscreen pillar to the scuttle, and down the back corner.
      const zc = -(a - rig.ws) - 0.03,
        xc = Math.min(w / 2 - 0.1, xr + 0.12);
      tube(V(s * xr, rail[0], zs[0]), V(s * xc, top(s * xc, zc, Y(rig.hood)) + rad, zc), rad, bar, body);
      // down the back corner of a boxy tail, or to the deck behind a sloping one
      if (rig.type !== "cyber" && !cab) {
        const x = w / 2 - 0.12, yb = Y(rig.belt - 0.05), zb = S.tail(s * x, yb), deck = S.top(s * (x - 0.06), b + rig.ro - 0.3);
        if (zb !== null && zb > zEnd - 0.1) tube(V(s * xr, rail[3], zs[3]), V(s * x, yb, zb + 0.02), rad, bar, body);
        else if (deck !== null && deck < rail[3]) tube(V(s * xr, rail[3], zs[3]), V(s * (x - 0.06), deck + rad * 0.6, b + rig.ro - 0.3), rad, bar, body);
      }
      for (const n of [0, 1, 2, 3]) mesh(new THREE.SphereGeometry(rad * 1.25, 10, 8), bar, body).position.set(s * xr, rail[n], zs[n]);
    }
    for (const n of [0, 1, 2, 3]) tube(V(-xr, rail[n], zs[n]), V(xr, rail[n], zs[n]), rad, bar, body);
    // Diagonals across the roof.
    tube(V(-xr, rail[1], zs[1]), V(xr, rail[2], zs[2]), rad * 0.8, bar, body);
    tube(V(xr, rail[1], zs[1]), V(-xr, rail[2], zs[2]), rad * 0.8, bar, body);
  }

  if (["winch", "traction-boards", "rooftop-tent", "gas-cans", "snorkel", "shovel", "roll-cage"].some(has)) { const from = body.children.length; trailLooks({ rig, veh, has, body, finishes, Y, G, S, mesh, tube, copies, std, roof: roofOf() }); weld(body, from); }
  // The racing, demolition and heist cards.
  roadLooks({ rig, veh, has, body, wheels, Y, G, S, top, mesh, tube, copies, std, tyres, roof: roofOf });

  // Monster truck tyres keep the rig's own wheel (owner's rule): the wheel node is scaled up whole for the tyre, so
  // everything in it that is not rubber is brought back to its stock diameter (its width stays the tyre's), and a
  // sloped sidewall fills from the stock rim's bead out to where the scaled tyre's own sidewall begins.
  if (veh.monster && grow > 1.2) {
    for (const wh of wheels) {
      const node = wh.spin.children[0]; if (!node) continue;
      let rim = 0;
      for (const part of node.children) {
        if (!part.isMesh || part.material?.name === "Rubber" || part.userData.gear) continue; // (gear in here is on the tyre: bands, studs, run-flat marks)
        part.geometry.computeBoundingBox(); part.updateMatrix();
        const bx = part.geometry.boundingBox.clone().applyMatrix4(part.matrix);
        if (part.material?.name === "Rim") rim = Math.max(rim, bx.max.y, bx.max.z);
        part.scale.y /= grow; part.scale.z /= grow; part.position.y /= grow; part.position.z /= grow;
      }
      if (!rim) rim = R * 0.55;
      // A tyre that is not centred on its wheel node (the Tumbler's paired rears and inboard fronts) has its walls where
      // it stands, at its own width.
      const at = node.children.filter((o) => o.isMesh && o.material?.name === "Rubber").map((o) => {
        o.geometry.computeBoundingBox();
        const { min, max } = o.geometry.boundingBox;
        return { x: (min.x + max.x) / 2, h: (max.x - min.x) / 2 };
      });
      const seats = at.some((t) => Math.abs(t.x) > 0.05) ? at : [{ x: 0, h: hx }];
      const side = new THREE.MeshStandardMaterial({ name: "Sidewall", color: rubber.color, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
      for (const t of seats) {
        const wall = new THREE.CylinderGeometry(rim * 1.04, (rim / grow) * 0.97, t.h * 0.16, 40, 1, true).rotateZ(-Math.PI / 2);
        for (const sx of [-1, 1]) { const m = new THREE.Mesh(wall, side); m.scale.x = sx; m.position.x = t.x + sx * t.h * 0.8; m.castShadow = true; node.add(m); }
      }
    }
  }
  // Monster truck tyres on a rig not built round them: the axles reach out to the wheels, so they are shown on every rig
  // (an open-wheel front too), heavier and in black, as a monster truck's are.
  const beams = [];
  if (veh.monster && !rig.pod) {
    const black = new THREE.MeshStandardMaterial({ name: "MonsterAxle", color: 0x17191c, roughness: 0.55, metalness: 0.6 });
    for (const [k, axle] of axles.entries()) {
      if (!axle.visible && !(k === 0 && rig.openFront)) continue; // a rig that draws its own axle keeps it
      axle.visible = true;
      axle.traverse((o) => { if (o.isMesh) o.material = black; });
      beams.push(axle);
    }
  }
  const v1 = new THREE.Vector3(),
    v2 = new THREE.Vector3(),
    p = [0, 0, 0];
  return {
    // Runs each frame once the axles are placed, before the suspension links follow them.
    sync() {
      const m = veh.m;
      for (const axle of beams) axle.scale.y = axle.scale.z = 1.8;
      if (portal) for (const axle of axles) axle.position.x += m[3] * PORTAL_DROP, (axle.position.y += m[4] * PORTAL_DROP), (axle.position.z += m[5] * PORTAL_DROP);
      for (const { hose, axle, at } of hoses) {
        veh.toWorld(at.x, at.y, at.z, p);
        v1.set(p[0], p[1], p[2]);
        v2.copy(axle.position).addScaledVector(v1.clone().sub(axle.position).normalize(), 0.05);
        v2.x += m[0] * 0.05;
        v2.y += m[1] * 0.05;
        v2.z += m[2] * 0.05;
        hose.position.lerpVectors(v1, v2, 0.5);
        hose.scale.y = v1.distanceTo(v2);
        hose.quaternion.setFromUnitVectors(UP, v1.sub(v2).normalize());
      }
    },
  };
}
