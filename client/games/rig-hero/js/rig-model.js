// Builds each rig as a 3D model from its numbers in rigs.js (silhouette, paint, wheels), plus the gear it carries.
import * as THREE from "../vendor/three.module.min.js";

const BASIS = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
function extrude(shape, width, bevel = 0.03) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.applyMatrix4(BASIS);
  return g;
}
function box(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }

let tireTex = null, rimTex = {};
function tireTexture() {
  if (tireTex) return tireTex;
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d");
  g.fillStyle = "#17181a"; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 16; i++) {           // chunky lugs, staggered across the tread
    g.fillStyle = i % 2 ? "#2b2d30" : "#26282b";
    g.fillRect(i * 16 + 2, 2, 9, 18); g.fillRect(i * 16 + 8, 23, 9, 18); g.fillRect(i * 16 + 2, 44, 9, 18);
  }
  tireTex = new THREE.CanvasTexture(c); tireTex.wrapS = tireTex.wrapT = THREE.RepeatWrapping; tireTex.repeat.set(3, 1); tireTex.colorSpace = THREE.SRGBColorSpace;
  return tireTex;
}
function rimTexture(color, steel) {
  const key = color + steel; if (rimTex[key]) return rimTex[key];
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.fillStyle = "#101112"; g.fillRect(0, 0, 128, 128);
  g.translate(64, 64);
  g.fillStyle = color; g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill();
  g.fillStyle = "rgba(0,0,0,.55)";
  if (steel) { for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(Math.cos(i / 8 * 6.283) * 40, Math.sin(i / 8 * 6.283) * 40, 7, 0, 7); g.fill(); } }
  else { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i / 6 * 6.283); g.beginPath(); g.moveTo(-9, -22); g.lineTo(-17, -50); g.lineTo(17, -50); g.lineTo(9, -22); g.fill(); g.restore(); } }
  g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
  g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 58, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; rimTex[key] = t; return t;
}

export function buildRig(rig, veh, gear) {
  const has = id => gear.has ? gear.has(id) : gear.includes(id);
  const r = veh.r, a = veh.a, b = veh.b, cg = veh.cgH, lift = veh.clr - rig.clr;
  const Y = y => y + lift - cg;                 // height above the ground -> rig axes
  const fX = a + rig.fo, rX = -(b + rig.ro), w = rig.w;
  const sill = rig.clr + 0.07, belt = rig.belt, hood = rig.hood, roof = rig.roof, wsX = a - rig.ws;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: rig.color, metalness: rig.type === "cyber" ? 0.9 : 0.35, roughness: rig.type === "cyber" ? 0.32 : 0.38, clearcoat: rig.type === "cyber" ? 0 : 0.7, clearcoatRoughness: 0.25 });
  const top = rig.top ? new THREE.MeshStandardMaterial({ color: rig.top, roughness: 0.6, metalness: 0.1 }) : paint;
  const glass = new THREE.MeshPhysicalMaterial({ color: "#10181c", metalness: 0.6, roughness: 0.08, clearcoat: 1 });
  const black = new THREE.MeshStandardMaterial({ color: "#17181a", roughness: 0.75, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: rig.chrome ? "#d5d8dc" : "#3a3d42", roughness: rig.chrome ? 0.2 : 0.5, metalness: 0.85 });
  const add = (geo, mat, parent = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = false; parent.add(m); return m; };
  const Ra = r + 0.085;
  const arch = (s, cx) => { const t0 = Math.asin(Math.max(-0.95, Math.min(0.95, (sill + lift - r) / Ra))); s.absarc(cx, Y(r) - lift, Ra, t0, Math.PI - t0, false); };

  // ---- lower body
  const s = new THREE.Shape();
  if (rig.type === "cyber") {
    s.moveTo(rX + 0.04, Y(sill + 0.22)); s.lineTo(rX, Y(belt + 0.12)); s.lineTo(a - 1.55, Y(roof)); s.lineTo(fX - 0.1, Y(hood - 0.2)); s.lineTo(fX, Y(sill + 0.42)); s.lineTo(fX - 0.14, Y(sill + 0.1));
  } else {
    const nose = rig.flat ? 0.03 : 0.14;
    s.moveTo(rX + 0.06, Y(sill + 0.1)); s.lineTo(rX, Y(sill + 0.3)); s.lineTo(rX + 0.01, Y(belt));
    s.lineTo(wsX, Y(belt));
    if (hood < belt - 0.01) s.lineTo(wsX + 0.07, Y(hood + 0.01));
    s.lineTo(fX - nose, Y(hood - (rig.flat ? 0.01 : 0.05))); s.lineTo(fX, Y(hood - nose - 0.06)); s.lineTo(fX, Y(sill + 0.3)); s.lineTo(fX - 0.1, Y(sill + 0.1));
  }
  s.lineTo(a + Ra + 0.02, Y(sill)); arch(s, a); s.lineTo(-b + Ra + 0.02, Y(sill)); arch(s, -b); s.lineTo(rX + 0.06, Y(sill + 0.1));
  add(extrude(s, w, 0.045), paint);
  // inner arches and floor, so you can't see through the wheel wells
  add(box(w - 0.5, 0.08, a + b + 0.5, 0, Y(sill + 0.06), (b - a) / 2), black);

  // ---- cabin
  if (rig.type === "cyber") {
    const gs = new THREE.Shape(); gs.moveTo(a - 0.55, Y(hood + 0.22)); gs.lineTo(a - 1.5, Y(roof - 0.06)); gs.lineTo(a - 2.6, Y(roof - 0.38)); gs.lineTo(a - 2.6, Y(belt + 0.18)); gs.lineTo(a - 0.7, Y(belt + 0.1));
    add(extrude(gs, w + 0.012, 0), glass);
    const ws = new THREE.Shape(); ws.moveTo(a - 0.5, Y(hood + 0.2)); ws.lineTo(a - 1.5, Y(roof + 0.006)); ws.lineTo(a - 1.62, Y(roof - 0.03)); ws.lineTo(a - 0.56, Y(hood + 0.14));
    add(extrude(ws, w * 0.84, 0), glass);
    add(box(w * 0.9, 0.03, 0.06, 0, Y(hood - 0.22), -(fX - 0.07)), new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#fff6e0", emissiveIntensity: 1.6 }));
  } else if (rig.type === "open") {
    add(box(w * 0.9, 0.5, 0.04, 0, Y(belt + 0.27), -wsX), new THREE.MeshPhysicalMaterial({ color: "#9fb4bd", transparent: true, opacity: 0.35, roughness: 0.05 }));
    for (const sx of [-1, 1]) add(box(0.04, 0.56, 0.05, sx * w * 0.45, Y(belt + 0.27), -wsX), paint);
    add(box(w * 0.9, 0.04, 0.05, 0, Y(belt + 0.54), -wsX), paint);
    const seat = new THREE.MeshStandardMaterial({ color: "#6b5a3a", roughness: 0.9 });
    for (const sx of [-1, 1]) { add(box(0.45, 0.5, 0.12, sx * 0.36, Y(belt + 0.12), -(wsX - 0.95)), seat); add(box(0.45, 0.1, 0.45, sx * 0.36, Y(belt - 0.12), -(wsX - 0.7)), seat); }
    add(box(w * 0.86, 0.3, 0.9, 0, Y(belt - 0.3), -(wsX - 0.65)), black);
    add(new THREE.TorusGeometry(0.17, 0.018, 6, 16).rotateX(0.35).translate(-0.36, Y(belt + 0.12), -(wsX - 0.32)), black);
  } else {
    const cabEnd = rig.type === "pickup" ? wsX - rig.cab : rX + 0.03;
    const gs = new THREE.Shape();
    gs.moveTo(wsX, Y(belt - 0.02)); gs.lineTo(wsX - rig.rake, Y(roof - 0.03)); gs.lineTo(cabEnd + rig.tail + (rig.type === "pickup" ? 0.1 : 0.05), Y(roof - 0.03)); gs.lineTo(cabEnd, Y(belt - 0.02));
    add(extrude(gs, w * 0.9, 0.02), glass);
    // roof, pillars and the frame round the glass
    const roofLen = (wsX - rig.rake + 0.04) - (cabEnd + rig.tail);
    add(box(w * 0.91, 0.07, roofLen, 0, Y(roof), -((wsX - rig.rake + 0.04) + (cabEnd + rig.tail)) / 2), top);
    const pil = (x0, x1, lean0, lean1, wd) => {
      const ps = new THREE.Shape(); ps.moveTo(x0, Y(belt - 0.03)); ps.lineTo(x0 - lean0, Y(roof)); ps.lineTo(x1 - lean1, Y(roof)); ps.lineTo(x1, Y(belt - 0.03));
      for (const sx of [-1, 1]) { const g = extrude(ps, 0.05, 0); g.translate(sx * (w * 0.45 + 0.002), 0, 0); add(g, top); }
    };
    pil(wsX + 0.02, wsX - 0.1, rig.rake, rig.rake, 0);
    const span = wsX - rig.rake * 0.5 - cabEnd, doors = rig.type === "pickup" ? 2 : (rig.wb < 2.5 ? 1 : 2);
    for (let i = 1; i <= doors; i++) { const x = wsX - rig.rake * 0.4 - span * i / (doors + (rig.type === "pickup" ? 0 : 1)) * (rig.type === "pickup" ? 0.98 : 1); pil(x + 0.05, x - 0.05, 0, 0); }
    pil(cabEnd + 0.16, cabEnd, -rig.tail, -rig.tail - 0.02);
    if (rig.type === "pickup") {
      add(box(w * 0.82, 0.04, (cabEnd - 0.06) - (rX + 0.1), 0, Y(belt - 0.3), -((cabEnd - 0.06) + (rX + 0.1)) / 2), black);
      add(box(w * 0.84, 0.3, 0.02, 0, Y(belt - 0.14), -(cabEnd - 0.08)), black);
    }
  }
  // ---- face and tail
  const lightMat = new THREE.MeshStandardMaterial({ color: "#fff8e0", emissive: "#ffe9b0", emissiveIntensity: 1.3, roughness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: "#7a1010", emissive: "#c01818", emissiveIntensity: 0.9 });
  const zF = -(fX + 0.005), faceY = Y(hood - 0.24);
  if (rig.type !== "cyber") {
    const gw = w * (rig.round ? 0.42 : 0.6), gh = rig.flat ? 0.34 : 0.26;
    add(box(gw, gh, 0.05, 0, faceY, zF + 0.0), black);
    const slots = rig.id.indexOf("jeep") === 0 || rig.id === "willys-mb" ? 7 : (rig.id === "humvee" ? 7 : 0);
    for (let i = 0; i < slots; i++) add(box(gw / slots * 0.45, gh * 0.82, 0.03, (i - (slots - 1) / 2) * gw / slots, faceY, zF - 0.02), paint);
    if (!slots) for (let i = 0; i < 3; i++) add(box(gw * 0.94, 0.03, 0.03, 0, faceY - gh * 0.3 + i * gh * 0.3, zF - 0.02), steel);
    for (const sx of [-1, 1]) {
      const lx = sx * (w * (rig.round ? 0.33 : 0.38));
      if (rig.round) add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16).rotateX(Math.PI / 2).translate(lx, faceY + 0.02, zF - 0.01), lightMat);
      else if (rig.oval) add(new THREE.CapsuleGeometry(0.05, 0.22, 4, 10).translate(lx, faceY, zF - 0.01), lightMat);
      else add(box(0.26, 0.1, 0.05, lx, faceY + 0.04, zF - 0.01), lightMat);
      add(box(0.12, rig.type === "pickup" ? 0.3 : 0.18, 0.04, sx * (w * 0.44), Y(belt - 0.2), -(rX - 0.0)), tailMat);
    }
    if (rig.oval) add(box(w * 0.7, 0.03, 0.04, 0, faceY + 0.02, zF - 0.01), lightMat);
    if (rig.stripe) for (const sx of [-1, 1]) add(box(0.012, 0.16, (fX - rX) * 0.94, sx * (w / 2 + 0.002), Y(belt - 0.3), -(fX + rX) / 2), new THREE.MeshStandardMaterial({ color: rig.stripe, roughness: 0.5 }));
  } else for (const sx of [-1, 1]) add(box(w * 0.4, 0.03, 0.04, sx * w * 0.24, Y(belt + 0.06), -(rX - 0.0)), tailMat);
  // bumpers
  add(box(w * 0.96, 0.17, 0.2, 0, Y(sill + 0.24), -(fX + 0.06)), rig.chrome || rig.id === "chevy-k5" || rig.id === "toyota-fj40" ? steel : black);
  add(box(w * 0.96, 0.16, 0.18, 0, Y(sill + 0.24), -(rX - 0.05)), rig.id === "chevy-k5" || rig.id === "toyota-fj40" ? steel : black);
  // mirrors, steps
  if (rig.type !== "open") for (const sx of [-1, 1]) add(box(0.16, 0.12, 0.07, sx * (w / 2 + 0.09), Y(belt + 0.05), -(wsX - 0.1)), black);
  if (rig.clr > 0.24) for (const sx of [-1, 1]) add(box(0.12, 0.05, a + b - 2 * Ra - 0.1, sx * (w / 2 - 0.02), Y(sill - 0.02), (b - a) / 2), black);
  // flares
  if (rig.flares || rig.type === "open" || rig.id === "toyota-fj40" || rig.id === "defender-classic" || rig.id === "mercedes-g-class") {
    const fs = new THREE.Shape(); fs.absarc(0, 0, Ra + 0.07, -0.25, Math.PI + 0.25, false); fs.absarc(0, 0, Ra - 0.005, Math.PI + 0.25, -0.25, true);
    for (const cx of [a, -b]) for (const sx of [-1, 1]) { const g = extrude(fs, 0.11, 0); g.translate(sx * (w / 2 + 0.02), Y(r) - lift, -cx); add(g, black); }
  }
  // spare, rack, light bar
  if (rig.spare) {
    const sp = new THREE.CylinderGeometry(r * 0.96, r * 0.96, r * 0.6, 20).rotateX(Math.PI / 2).translate(rig.id === "willys-mb" ? 0 : 0.08, Y(belt - 0.12 + (rig.type === "open" ? 0 : 0.1)), -(rX - r * 0.34));
    add(sp, new THREE.MeshStandardMaterial({ color: "#1b1c1e", roughness: 0.9, map: tireTexture() }));
  }
  if (rig.rack || has("rooftop-tent") || has("traction-boards") || has("gas-cans")) {
    const rl = Math.min(2.0, (wsX - rig.rake) - (rX + rig.tail) - 0.3), rz = -((wsX - rig.rake) + (rX + rig.tail)) / 2, ry = Y(roof + 0.1);
    if (rig.type !== "open" && rig.type !== "cyber") {
      for (const sx of [-1, 1]) add(box(0.035, 0.035, rl, sx * w * 0.4, ry, rz), black);
      for (let i = 0; i < 5; i++) add(box(w * 0.8, 0.03, 0.035, 0, ry, rz - rl / 2 + i * rl / 4), black);
      if (has("rooftop-tent")) add(box(w * 0.72, 0.26, Math.min(1.3, rl * 0.7), 0, ry + 0.16, rz + rl * 0.12), new THREE.MeshStandardMaterial({ color: "#5d5a4e", roughness: 0.95 }));
      if (has("traction-boards")) for (let i = 0; i < 2; i++) add(box(0.05, 0.3, 1.1, -w * 0.44 - 0.03 * i, ry + 0.17, rz), new THREE.MeshStandardMaterial({ color: "#d1621e", roughness: 0.8 }));
    }
  }
  if (rig.lightbar) add(box(w * 0.7, 0.07, 0.07, 0, Y(roof + 0.08), -(wsX - rig.rake - 0.05)), lightMat);
  if (has("gas-cans")) for (const sx of [-1, 1]) add(box(0.16, 0.42, 0.32, sx * w * 0.3, Y(belt + 0.02), -(rX - 0.1)), new THREE.MeshStandardMaterial({ color: "#a3261d", roughness: 0.6 }));
  if (has("snorkel")) { add(box(0.09, roof - hood + 0.1, 0.09, w / 2 + 0.03, Y((roof + hood) / 2 + 0.05), -(wsX + 0.05)), black); add(box(0.13, 0.16, 0.13, w / 2 + 0.03, Y(roof + 0.12), -(wsX + 0.03)), black); }
  if (has("winch")) { add(box(0.5, 0.16, 0.2, 0, Y(sill + 0.4), -(fX + 0.07)), steel); add(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10).rotateZ(Math.PI / 2).translate(0, Y(sill + 0.4), -(fX + 0.13)), black); }
  if (has("roll-cage") && rig.type === "open") { for (const sx of [-1, 1]) add(box(0.05, 0.75, 0.05, sx * w * 0.42, Y(belt + 0.36), -(wsX - 1.1)), black); add(box(w * 0.84, 0.05, 0.05, 0, Y(belt + 0.73), -(wsX - 1.1)), black); }
  if (has("shovel")) add(box(0.05, 0.05, 1.0, w / 2 + 0.03, Y(belt - 0.12), -(rX + 1.0)), new THREE.MeshStandardMaterial({ color: "#8a6a3c" }));
  if (has("skid-plates")) add(box(w * 0.6, 0.02, a + b - 0.3, 0, Y(rig.clr) - lift * 0 + 0.0, (b - a) / 2), steel);

  // ---- wheels and axles (moved every frame from the physics)
  const tw = Math.min(0.36, r * 0.68);
  const prof = [[r * 0.6, -tw / 2], [r * 0.93, -tw / 2], [r, -tw / 2 + 0.05], [r, tw / 2 - 0.05], [r * 0.93, tw / 2], [r * 0.6, tw / 2]].map(p => new THREE.Vector2(p[0], p[1]));
  const tireGeo = new THREE.LatheGeometry(prof, 28).rotateZ(Math.PI / 2);
  // wrap the tread texture round the tyre
  { const uv = tireGeo.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, u * 4, v); } }
  const tireMat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: tireTexture(), roughness: 0.92 });
  const steelRim = /willys|fj40|k5|defender-classic|humvee|toyota-older/.test(rig.id);
  const rimColor = has("beadlock-wheels") ? "#8c7a3a" : steelRim ? (rig.id === "toyota-fj40" || rig.id === "defender-classic" ? "#e8e6df" : rig.id === "humvee" ? "#b79a63" : "#8f9499") : "#2a2c30";
  const rimMat = new THREE.MeshStandardMaterial({ map: rimTexture(rimColor, steelRim), roughness: 0.45, metalness: 0.5 });
  const rimGeo = new THREE.CircleGeometry(r * 0.62, 20);
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
    const t = new THREE.Mesh(tireGeo, tireMat); t.castShadow = true; spin.add(t);
    for (const sx of [-1, 1]) { const rm = new THREE.Mesh(rimGeo, rimMat); rm.rotation.y = sx * Math.PI / 2; rm.position.x = sx * tw * 0.38; spin.add(rm); }
    root.add(g); wheels.push({ g, spin });
  }
  const axMat = new THREE.MeshStandardMaterial({ color: "#232528", roughness: 0.7, metalness: 0.5 });
  const axles = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 8).rotateZ(Math.PI / 2), axMat); const d = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), axMat); m.add(d); m.castShadow = true; root.add(m); return m; });
  const shocks = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), new THREE.MeshStandardMaterial({ color: has("coilovers") ? "#c9372c" : "#c8a53a", roughness: 0.5, metalness: 0.4 })); root.add(m); return m; });

  const q = new THREE.Quaternion(), qs = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), mm = new THREE.Matrix4();
  const yAxis = new THREE.Vector3(0, 1, 0);
  function sync() {
    const m = veh.m, p = veh.p;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1);
    q.setFromRotationMatrix(mm);
    body.position.set(p[0], p[1], p[2]); body.quaternion.copy(q);
    for (let i = 0; i < 4; i++) {
      const wh = veh.wheels[i], W = wheels[i];
      W.g.position.set(wh.cx, wh.cy, wh.cz);
      qs.setFromAxisAngle(yAxis, -wh.steer); W.g.quaternion.copy(q).multiply(qs);
      W.spin.rotation.x = -wh.roll;
      // strut from the body to the wheel
      veh.toWorld(wh.lx * 0.78, Y(rig.clr + 0.55), wh.lz, _t); v1.set(_t[0], _t[1], _t[2]); v2.set(wh.cx, wh.cy, wh.cz).lerp(v1.clone().setY(wh.cy), 0.0);
      veh.toWorld(wh.lx * 0.8, 0, wh.lz, _t2); v2.set(wh.cx + (_t2[0] - (p[0] + m[0] * wh.lx + m[6] * wh.lz)) , wh.cy, wh.cz);
      v2.set(wh.cx - m[0] * wh.lx * 0.2, wh.cy - m[1] * wh.lx * 0.2, wh.cz - m[2] * wh.lx * 0.2);
      const s = shocks[i]; s.position.copy(v1).add(v2).multiplyScalar(0.5); s.scale.set(1, v1.distanceTo(v2), 1);
      s.quaternion.setFromUnitVectors(up, v1.sub(v2).normalize());
    }
    for (let k = 0; k < 2; k++) {
      const L = veh.wheels[k * 2], R = veh.wheels[k * 2 + 1], ax = axles[k];
      v1.set(L.cx, L.cy, L.cz); v2.set(R.cx, R.cy, R.cz);
      ax.position.copy(v1).add(v2).multiplyScalar(0.5); ax.scale.set(v1.distanceTo(v2), 1, 1); ax.children[0].scale.set(1 / v1.distanceTo(v2), 1, 1);
      ax.quaternion.setFromUnitVectors(_x, v2.sub(v1).normalize());
    }
  }
  return { root, body, sync, paint };
}
const _t = [0, 0, 0], _t2 = [0, 0, 0], _x = new THREE.Vector3(1, 0, 0);
