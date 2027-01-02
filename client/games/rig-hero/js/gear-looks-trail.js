// The trail cards on the rig: winch, traction boards, rack, tent, cans, snorkel, shovel, and the hoop of an open rig. Called from
// gearLooks (gear-looks.js) with its own tools; every place comes from the survey of the bodywork (gear-fit.js), so each part is
// bolted to what is really there. Body axes: x to the right, y up (Y(h) is h metres over the ground on stock springs), the nose at -z.
import * as THREE from "../vendor/three.module.min.js";
import { steps } from "./gear-fit.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;

export function trailLooks({ rig, veh, has, body, finishes, Y, G, S, mesh, tube, copies, std, roof }) {
  if (rig.pod) return;
  const a = veh.a, b = veh.b, w = rig.w, zs = -(a - rig.ws), zr = b + rig.ro, black = finishes.get("Trim") || std("#17191c", 0.6, 0.3), steel = std("#8d949b", 0.38, 0.85), dark = std("#17191c", 0.5, 0.6);
  const box = (x, y, z, sx, sy, sz, mat, parent = body) => { const m = mesh(new THREE.BoxGeometry(sx, sy, sz), mat, parent); m.position.set(x, y, z); return m; };

  // ---- Winch: drum, rope, two end housings and a fairlead, on a tray bolted to the nose.
  if (has("winch") && !rig.alive) {      // not across the living car's face
    const ys = steps(G(veh.hApp) + 0.12, Y(rig.hood) - 0.1, 0.03, Math.min(Y(rig.clr + 0.47), G(veh.hApp) + 0.3)), wide = S.perch(-1, [0], ys, 0.25, 0.07), slim = S.perch(-1, [0], ys, 0.07, 0.05), k = wide && wide.share > 0.55 && wide.z < (slim ? slim.z + 0.12 : 9) ? 1 : 0.62, q = k === 1 ? wide : slim;
    if (q) {
      const g = new THREE.Group(), deep = Math.min(0.5, Math.max(0.02, q.mid - q.z + 0.03)), rope = std("#c9b26a", 0.85); g.position.set(0, q.y, q.z - 0.1 * k); body.add(g);
      box(0, -0.075 * k, 0.045 * k + deep / 2, 0.46 * k, 0.014, 0.19 * k + deep, steel, g); box(0, 0, 0.1 * k + deep / 2, 0.3 * k, 0.1 * k, deep, dark, g);      // the tray, and the bracket behind it
      mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.3 * k, 12).rotateZ(PI / 2), steel, g); mesh(new THREE.CylinderGeometry(0.052 * k, 0.052 * k, 0.19 * k, 18).rotateZ(PI / 2), rope, g); copies(new THREE.TorusGeometry(0.052 * k, 0.006 * k, 5, 18).rotateY(PI / 2), rope, g, 12, (o, i) => o.position.set((i - 5.5) * 0.0155 * k, 0, 0));
      for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.11 * k, 18).rotateZ(PI / 2), black, g).position.x = s * 0.17 * k; mesh(new THREE.CylinderGeometry(0.058 * k, 0.05 * k, 0.014, 18).rotateZ(-s * PI / 2), steel, g).position.x = s * 0.23 * k; }
      for (const y of [-1, 1]) box(0, y * 0.045 * k, -0.085 * k, 0.26 * k, 0.026 * k, 0.016, black, g); for (const s of [-1, 1]) { box(s * 0.12 * k, 0, -0.085 * k, 0.026 * k, 0.1 * k, 0.016, black, g); box(s * 0.12 * k, -0.05 * k, -0.045 * k, 0.02, 0.05 * k, 0.09 * k, dark, g); }
      tube(V(0, 0.02 * k, -0.04 * k), V(0.03, -0.004, -0.095 * k), 0.006, rope, g, 6); mesh(new THREE.TorusGeometry(0.022 * k, 0.007 * k, 6, 14, PI * 1.5), std("#c7261c", 0.45, 0.5), g).position.set(0.03, -0.012, -0.104 * k);
    }
  }

  // ---- What rides on the roof: a rack with feet on a truck, two bars on feet on a car, and nothing but straps over a rack the rig has.
  const boards = has("traction-boards"), tent = has("rooftop-tent"), cans = has("gas-cans"), side = rig.type === "open" || rig.type === "buggy" || rig.type === "f1";
  const board = g => {      // one traction board, lying along z on y = 0
    const orange = std("#d1621e", 0.75); mesh(new THREE.BoxGeometry(0.28, 0.014, 1.02), orange, g).position.y = 0.012; for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.022, 0.034, 1.08), orange, g).position.set(s * 0.14, 0.017, 0);
    copies(new THREE.BoxGeometry(0.2, 0.016, 0.022), orange, g, 11, (o, i) => o.position.set(0, 0.026, (i - 5) * 0.088)); for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.28, 0.034, 0.03), orange, g).position.set(0, 0.017, s * 0.525);
  };
  if (tent || boards && !side || cans && !side && (rig.type === "suv" || rig.type === "pickup")) {
    const truck = ["suv", "pickup", "monster", "unimog", "cyber"].includes(rig.type), z0 = roof.z0 + 0.06, z1 = Math.max(z0 + 0.5, roof.z1 - 0.06), len = Math.min(truck ? 1.84 : 0.66, z1 - z0), half = Math.min(truck ? w * 0.4 : w * 0.34, roof.half - 0.03), own = rig.rack && truck;
    // along a car's roof, where it is flattest and lowest
    let z = (z0 + z1) / 2, q = null, least = 9; for (const t of truck ? [z] : steps(z0 + len / 2, Math.max(z0 + len / 2, z1 - len / 2), 0.08)) { const p = S.topOf(-half, half, t - len / 2, t + len / 2); if (p && p.hi * 1.5 - p.mid < least) { least = p.hi * 1.5 - p.mid; q = p; z = t; } }
    if (q) {
      const y = q.hi + (own ? 0.012 : truck ? 0.06 : 0.045), bars = own ? [] : truck ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.5, 0.5];
      if (truck && !own) for (const s of [-1, 1]) box(s * half, y, z, 0.035, 0.035, len + 0.035, black);
      for (const t of bars) { box(0, y, z + t * len, half * 2, 0.026, 0.035, black); if (truck && Math.abs(t) !== 0.5 && t) continue;
        for (const s of [-1, 1]) { let x = half - 0.03, f = S.top(s * x, z + t * len); while (x > 0.2 && (f === null || f < q.hi - 0.16)) f = S.top(s * (x -= 0.03), z + t * len); if (f !== null) { const h = y - f + 0.012; box(s * x, y - h / 2, z + t * len, 0.045, h, 0.06, black); } } }
      const deck = y + (own ? 0 : 0.016);
      if (tent) { const tw = Math.min(w * 0.72, half * 2), tl = Math.min(1.3, truck ? len * 0.8 : 1.1); box(0, deck + 0.02, z, tw, 0.04, tl, black); box(0, deck + 0.14, z, tw - 0.03, 0.2, tl - 0.03, std("#5d5a4e", 0.95)); for (const d of [-0.3, 0.3]) box(0, deck + 0.13, z + d * tl, tw - 0.02, 0.232, 0.035, std("#24221e", 0.9)); }
      if (boards) {
        const g = new THREE.Group(), x = tent ? 0 : -Math.max(0.12, half - 0.15), strap = std("#16181b", 0.8); g.position.set(x, deck + (tent ? 0.24 : 0), z); body.add(g); board(g); const up = new THREE.Group(); up.position.y = 0.036; g.add(up); board(up);
        // the straps go round the boards and, where the roof rack is the rig's own, down to what is under it
        for (const t of [-0.36, 0.36]) { box(0, 0.077, t * Math.min(1, len), 0.312, 0.006, 0.035, strap, g); for (const s of [-1, 1]) { const dz = t * Math.min(1, len), f = S.top(x + s * 0.156, z + dz, null), d = own && f !== null ? Math.min(0.2, Math.max(0.01, deck - f + 0.01)) : 0.02; box(s * 0.156, (0.08 - d) / 2, dz, 0.006, 0.08 + d, 0.035, strap, g); } }
      }
    }
  }
  // An open rig has no roof to lay them on: they stand against its left side, on two brackets.
  if (boards && side) {
    const y0 = G(veh.hBelly) + 0.28, y1 = Math.max(y0, Y(rig.belt) - 0.12), z = (b - a) / 2; let best = null;
    for (const y of steps(y0, y1, 0.04, y1)) for (const dz of steps(-0.3, 0.3, 0.1, 0)) { const q = S.flankOf(-1, y - 0.12, y + 0.12, z + dz - 0.5, z + dz + 0.5); if (!q) continue; const cost = (q.hi - q.mid) * 2 + (1 - q.share) * 0.8 - q.hi * 0.3 + Math.abs(y - y1) * 0.25; if (!best || cost < best.cost) best = { cost, y, z: z + dz, x: q.hi }; }
    if (best) {
      const g = new THREE.Group(); g.position.set(-best.x - 0.012, best.y, best.z); g.rotation.z = PI / 2; body.add(g); board(g); const up = new THREE.Group(); up.position.y = 0.036; g.add(up); board(up);
      for (const d of [-0.3, 0.3]) { const z = best.z + d; let y = best.y, f = null; for (y of steps(best.y - 0.16, best.y + 0.1, 0.03, best.y)) if ((f = S.flank(-1, y, z)) !== null && f > best.x - 0.3) break; if (f === null) continue; const l = best.x - f + 0.05; box(-best.x + l / 2 - 0.014, y, z, l, 0.03, 0.03, dark); box(-best.x - 0.09, best.y, z, 0.008, 0.31, 0.035, dark); for (const s of [-1, 1]) box(-best.x - 0.04, best.y + s * 0.157, z, 0.11, 0.008, 0.035, dark); }
    }
  }

  // ---- Cans on the tail, in a tray each.
  if (cans) for (const s of [-1, 1]) {
    const q = S.perch(1, [0.3, 0.24, 0.36, 0.18].map(x => s * x * w), steps(G(veh.hDep) + 0.3, Y(rig.belt) + 0.05, 0.04, Y(rig.belt) - 0.05), 0.08, 0.16); if (!q) continue;
    const red = std("#a3261d", 0.6), z = q.z + 0.095, l = q.z - q.mid + 0.05; box(q.x, q.y, z, 0.32, 0.4, 0.15, red); box(q.x, q.y - 0.205, z, 0.34, 0.02, 0.17, dark); mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 14, PI).scale(1.3, 0.8, 1), red, body).position.set(q.x, q.y + 0.2, z); box(q.x, q.y, q.z + 0.03 - l / 2, 0.06, 0.06, l, dark);
  }

  // ---- Snorkel: out of the wing on an elbow, then up the screen pillar, following the body as it leans in, to a ram head above the roof.
  if (has("snorkel")) {
    const inner = rig.snorkelX && rig.snorkelX < w / 2 - 0.2 ? rig.snorkelX : 0;      // a body that narrows to the screen: it stands on the deck beside it
    const rad = 0.036, zb = zs + 0.02, yb = Y(rig.hood) - 0.09, high = Math.max(Y(rig.roof) + 0.02, yb + 0.5), P = []; let x = null, z = zb, y = yb;
    if (inner) { x = inner; y = S.top(x, zb, yb); } else for (const t of steps(yb - 0.25, yb + 0.06, 0.03, yb)) if ((x = S.flank(1, t, zb)) !== null && x > w * 0.25) { y = t; break; }
    if (x === null) x = w / 2 - 0.1;
    P.push(V(x - 0.05, y, z)); x += rad + 0.008; P.push(V(x, y, z)); let on = true;
    for (let t = y + 0.1; t < high; t += 0.1) {      // the front edge of the cabin at this height, which leans back and in as it rises
      let f = null, at = z; if (on) for (at = Math.max(z, zb); at < zs + rig.rake + 0.3; at += 0.03) { const q = S.flankOf(1, t - 0.03, t + 0.03, at - 0.04, at + 0.04); if (q && q.hi > x - 0.5 && q.hi > w * 0.22) { f = q.hi; break; } }
      if (f === null || f > x + 0.12) on = on && f !== null; else if (!inner) { x = f + rad + 0.006; z = at; } P.push(V(x, t, z));
    }
    for (let i = 1; i < P.length; i++) { tube(P[i - 1], P[i], rad, black, body, 12); mesh(new THREE.SphereGeometry(rad, 12, 8), black, body).position.copy(P[i]); }
    const e = P[P.length - 1]; mesh(new THREE.CylinderGeometry(rad * 1.3, rad * 1.1, 0.06, 14), dark, body).position.set(e.x, e.y + 0.03, e.z); box(e.x, e.y + 0.11, e.z - 0.015, 0.1, 0.12, 0.13, black); box(e.x, e.y + 0.11, e.z - 0.082, 0.082, 0.096, 0.006, dark);
    // a bracket where the pipe stands away from the pillar
    for (const q of P.slice(2)) { const f = S.flank(1, q.y, q.z); if (f !== null && q.x - f > rad + 0.01 && q.x - f < 0.2) { tube(V(f - 0.01, q.y, q.z), V(q.x, q.y, q.z), 0.009, dark, body, 6); break; } }
  }

  // ---- Shovel: along the right flank, blade to the rear, in two clamps.
  if (has("shovel")) {
    const mid = Y(rig.belt - 0.12), zf = -a + veh.r + 0.56, zl = Math.max(zf, zr - 0.6); let best = null;
    for (const y of steps(Math.max(G(veh.hBelly) + 0.22, mid - 0.36), mid + 0.02, 0.04, mid)) for (const z of steps(zf, zl, 0.1, Math.min(zl, zr - 0.95))) { const q = S.flankOf(1, y - 0.06, y + 0.06, z - 0.48, z + 0.48); if (!q) continue; const c = (q.hi - q.lo) * 1.5 + (1 - q.share) * 2 - q.hi * 0.5 + Math.abs(y - mid) * 0.3 + Math.abs(z - (zr - 0.95)) * 0.08; if (!best || c < best.cost) best = { cost: c, y, z, x: q.hi }; }
    if (best) {
      const g = new THREE.Group(), wood = std("#8a6a3c", 0.8), blade = std("#5f666d", 0.45, 0.8); g.position.set(best.x + 0.026, best.y, best.z); body.add(g);
      mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 10).rotateX(PI / 2), wood, g).position.z = -0.1; tube(V(0, 0, 0.2), V(0, 0, 0.3), 0.02, blade, g);
      const sh = new THREE.Shape(); sh.moveTo(-0.085, 0); sh.lineTo(0.085, 0); sh.lineTo(0.085, 0.13); sh.quadraticCurveTo(0.07, 0.19, 0, 0.215); sh.quadraticCurveTo(-0.07, 0.19, -0.085, 0.13); sh.closePath(); mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false, curveSegments: 6 }).rotateX(PI / 2).rotateZ(PI / 2), blade, g).position.set(0.003, 0, 0.27);
      for (const s of [-1, 1]) tube(V(0, 0, -0.42), V(0, s * 0.05, -0.47), 0.01, blade, g, 6); tube(V(0, -0.055, -0.475), V(0, 0.055, -0.475), 0.013, black, g, 8);
      for (const d of [-0.3, 0.14]) { let f = null, y = 0; for (y of [0, -0.04, 0.04, -0.08, 0.08]) if ((f = S.flank(1, best.y + y, best.z + d)) !== null && f > best.x - 0.35) break; if (f === null) continue; const l = best.x + 0.026 - f + 0.012; box(-l / 2, y / 2, d, l, 0.036 + Math.abs(y), 0.035, dark, g); box(0, 0, d, 0.042, 0.042, 0.03, dark, g); }
    }
  }

  // ---- The hoop of a rig with no roof: behind the seats, standing on the body, braced back to it.
  if (has("roll-cage") && (rig.type === "open" || rig.type === "f1" || rig.type === "buggy")) {
    const f1 = rig.type === "f1", z = f1 ? b - 0.95 : zs + 1.1, rad = f1 ? 0.02 : 0.027, peak = Math.max(Y(rig.belt) + (f1 ? 0.2 : 0.73), (S.topOf(-0.25, 0.25, z - 0.05, z + 0.05) || { hi: -9 }).hi + 0.05) - (rig.type === "buggy" ? 0.2 : 0), P = [];
    for (const s of [-1, 1]) { let x = w * 0.42, f = S.top(s * x, z); while (x > 0.2 && (f === null || f < Y(rig.belt) - 0.6)) f = S.top(s * (x -= 0.03), z); if (f === null) continue; const foot = V(s * x, f - 0.01, z), up = V(s * Math.max(f1 ? 0.14 : x - 0.04, 0.1), peak, z); tube(foot, up, rad, dark, body); mesh(new THREE.SphereGeometry(rad * 1.02, 12, 8), dark, body).position.copy(up); box(foot.x, f + 0.006, z, 0.09, 0.014, 0.09, dark); P.push(up);
      const zk = z + (f1 ? 0.5 : 0.62); let xb = x - 0.02, k = S.top(s * xb, zk); while (xb > 0.12 && (k === null || k < Y(rig.belt) - 0.6)) k = S.top(s * (xb -= 0.03), zk); if (k !== null && k < peak) tube(V(up.x, peak - 0.06, z), V(s * xb, k - 0.01, zk), rad * 0.85, dark, body); }
    if (P.length === 2) tube(P[0], P[1], rad, dark, body);
  }
}
