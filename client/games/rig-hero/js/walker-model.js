// The walker on screen (js/legs.js is what walks it, js/cannon.js its weapons). buildRig hands any rig with `tracks.legs` to buildWalker.
// The model file (tools/rig-hero/rigs/ibex-walker.mjs) holds the hips, the cab with a weapon on each shoulder, and one right leg in three pieces. Here the
// legs are bent so that each hoof is exactly where the physics put it, knees to the front (or back, where the front is rock), and the cab turns to what is aimed at.
import * as THREE from "../vendor/three.module.min.js";
import { arm } from "./cannon.js";

// Two of its weapons are fitted here and not in the model file, so that whichever walker's model is loaded has them: the launcher in place of whatever stands on
// the right shoulder, and the heavy laser's gun under the chin, for a cab that has none of its own (one that reaches past CHIN ahead of the ring has).
const CHIN = -1.9;
function fit(cab, gunR, mats) {
  const M = n => mats.get(n) || mats.get("Frame"), put = (to, geo, mat, x, y, z) => { const q = new THREE.Mesh(geo, M(mat)); q.position.set(x, y, z); q.castShadow = true; to.add(q); return q; }, tube = (r, len, n = 18, r2 = r) => new THREE.CylinderGeometry(r2, r, len, n).rotateX(-Math.PI / 2), box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  const front = new THREE.Box3(); cab.updateMatrixWorld(true); for (const q of cab.children) if (q.isMesh) { q.geometry.computeBoundingBox(); front.union(q.geometry.boundingBox); }
  for (const q of gunR.children) q.visible = false; const L = new THREE.Group(); gunR.add(L);
  put(L, box(0.3, 0.27, 0.52), "Paint", 0.16, 0, 0.02); put(L, box(0.2, 0.12, 0.24), "Gunmetal", 0.0, -0.02, 0); put(L, box(0.02, 0.17, 0.36), "Frame", 0.32, 0, 0.02);      // the breech, its trunnion, a side plate
  put(L, tube(0.215, 0.36, 24), "Gunmetal", 0.16, 0, -0.43); for (const z of [-0.245, -0.615]) put(L, tube(0.226, 0.035, 24), "Cream", 0.16, 0, z);      // the drum
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + 0.52; put(L, tube(0.052, 0.012, 14), "Shadow", 0.16 + Math.sin(a) * 0.145, Math.cos(a) * 0.145, -0.638); }
  put(L, tube(0.118, 0.5), "Frame", 0.16, 0, -0.86); put(L, tube(0.142, 0.12), "Paint", 0.16, 0, -1.09); put(L, tube(0.092, 0.012), "Shadow", 0.16, 0, -1.152);      // a short fat barrel
  const own = front.min.z < CHIN, z = own ? front.min.z : -2.07, y = 0.32, x = own ? 0.109 : 0.1, C = new THREE.Group(); cab.add(C);
  if (!own) { put(C, box(0.46, 0.26, 0.5), "Frame", 0, y, -1.42); put(C, box(0.36, 0.2, 0.2), "Gunmetal", 0, y, -1.72); for (const s of [-1, 1]) { put(C, tube(0.05, 0.4), "Gunmetal", s * x, y, -1.86); put(C, tube(0.066, 0.1), "Trim", s * x, y, -2.01); } }
  for (const s of [-1, 1]) put(C, tube(0.034, 0.012, 14), "BeamR", s * x, y, z - 0.008).castShadow = false; return C;
}

export function buildWalker(rig, veh, scene) {
  const T = rig.tracks, cg = veh.cgH, legs = veh.tracks, root = new THREE.Group(), body = new THREE.Group(), get = name => scene.getObjectByName(name), mats = new Map(); root.add(body); if (rig.cannon) arm(veh);
  scene.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = !o.material.transparent; mats.set(o.material.name, o.material); });
  const hips = get("Body"), cab = get("Cab"), gunL = get("GunL"), gunR = get("GunR"), rest = [gunL.position.z, gunR.position.z], tail = mats.get("Tail"), glow = [mats.get("BeamG"), mats.get("BeamR")]; hips.position.y -= cg; cab.position.y -= cg; body.add(hips, cab); const chin = fit(cab, gunR, mats);
  // a right leg and, turned inside out, a left one
  const part = name => { const src = get(name); if (src.parent) src.parent.remove(src); src.position.set(0, 0, 0); return [1, 0].map(right => { const g = new THREE.Group(), q = right ? src : src.clone(); if (!right) q.scale.x = -1; g.add(q); root.add(g); return g; }).reverse(); };
  const thigh = part("Thigh"), shin = part("Shin"), hoof = part("Hoof");
  // four empty groups where a wheeled rig has its wheels: the garage and the lamps look for them
  const wheels = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin); root.add(g); return { g, spin, fixed: [], rollSign: 1 }; });
  const V = () => new THREE.Vector3(), hip = V(), ank = V(), knee = V(), d = V(), fwd = V(), side = V(), up = V(), X = V(), Y = V(), Z = V(), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = [V().set(0, 1, 0), V().set(0, 1, 0)];
  // a piece from joint a to joint b: its own -Y runs down it, its -Z looks toward `front`
  const lay = (g, a, b, front) => { Y.subVectors(a, b).normalize(); Z.copy(front).multiplyScalar(-1).addScaledVector(Y, front.dot(Y)).normalize(); X.crossVectors(Y, Z); g.position.copy(a); g.quaternion.setFromRotationMatrix(mm.makeBasis(X, Y, Z)); };
  // Which way each knee bends, radians round the line from hip to ankle: 0 to the front, on past the outside, PI to the back like a goat's hind leg. To the front
  // unless rock is in the way there (a steep climb), and then wherever the leg is clear of it.
  const bend = [0, 0], goal = [0, 0], out = V(), kn = V(), pt = V(), TH = T.thigh, SH = T.shin;
  const aim = (v, a) => v.copy(ahead).multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a));
  function inRock(world, a, along, h) {      // how deep the leg would be in the ground with its knee that way, m (under 0: how far clear)
    aim(kn, a).multiplyScalar(h).add(hip).addScaledVector(d, along); let deep = -9;
    for (const [from, to, k, r] of PROBE) { pt.lerpVectors(from ? kn : hip, to ? ank : kn, k); deep = Math.max(deep, world.height(pt.x, pt.z) + lift + r - pt.y); }
    return deep;
  }
  function choose(world, s, along, h, dt) {
    if (!world) { bend[s] = goal[s] = 0; return 0; }
    if (inRock(world, 0, along, h) < (goal[s] ? -0.15 : 0)) goal[s] = 0;
    else { let best = 1e9, to = 0; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI, c = Math.max(-0.05, inRock(world, a, along, h)) + 0.12 * Math.sin(a) + 0.02 * a - (Math.abs(a - goal[s]) < 0.1 ? 0.08 : 0); if (c < best) { best = c; to = a; } } goal[s] = to; }
    const left = goal[s] - bend[s], most = 9 * dt; return bend[s] += Math.max(-most, Math.min(most, left * (1 - Math.exp(-14 * dt))));
  }
  let lift = 0, placed = false, previous = veh.time, bob = 0;
  function sync(input) {
    if (tail) tail.emissiveIntensity = input?.brake > 0.05 || input?.handbrake ? 4 : 0.62;
    const dt = Math.max(0, veh.time - previous), m = veh.m, p = veh.p, world = veh.world; previous = veh.time;
    // where the road or pavement is drawn above the ground it walks on, it is stood on what is drawn (as in rig-model.js)
    let want = 0; if (world && world.shown) { for (const w of veh.wheels) want += world.shown(w.cx, w.cz, w.surf) / 4; } lift = placed ? lift + (want - lift) * (1 - Math.exp(-8 * dt)) : want; placed = true;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1); body.quaternion.setFromRotationMatrix(mm); fwd.set(-m[6], -m[7], -m[8]); side.set(m[0], m[1], m[2]); up.set(m[3], m[4], m[5]);
    // the hull dips and sways a little over the hoof that carries it: weight you can see, none of it in the physics
    if (!world) legs.stand();      // (the garage floor)
    const A = legs.feet, go = Math.min(1, Math.abs(veh.fwdSpeed) / 2 + Math.abs(veh.w[1]) * 0.5), sw = A[0].on ? A[1].on ? 0 : Math.sin(A[1].sw * Math.PI) : -Math.sin(A[0].sw * Math.PI); bob += (sw * go - bob) * (1 - Math.exp(-14 * dt));
    body.position.set(p[0], p[1] + lift, p[2]).addScaledVector(side, -0.07 * bob).addScaledVector(up, 0.035 * Math.abs(bob) - 0.02 * go); q.setFromAxisAngle(Z.set(0, 0, 1), 0.035 * bob); hips.quaternion.copy(q); cab.position.x = 0;
    for (let i = 0; i < 4; i++) { const w = veh.wheels[i], g = wheels[i].g; g.position.set(w.cx, w.cy + lift, w.cz); g.quaternion.copy(body.quaternion); }
    for (let s = 0; s < 2; s++) {
      const f = A[s], sg = s ? 1 : -1; hip.copy(body.position).addScaledVector(up, T.hip - cg).addScaledVector(side, sg * T.hipX);
      // the hoof: flat on the ground it stands on, toes down as it lifts off and up as it comes in
      const k = f.on ? 1 : f.sw, ease = tilt[s]; if (f.on) X.set(f.nx, f.ny, f.nz); else if (k > 0.5 && world) { world.normal(f.x, f.z, nn, 0.3); X.set(nn[0], nn[1], nn[2]); } else X.set(0, 1, 0); ease.lerp(X, 1 - Math.exp(-18 * dt)).normalize(); const point = f.on ? 0 : (k < 0.45 ? -0.75 * Math.sin(k / 0.45 * Math.PI) : 0.35 * Math.sin((k - 0.45) / 0.55 * Math.PI)) * Math.min(1, 0.3 + go) * Math.sign(veh.fwdSpeed || 1);
      Y.copy(ease); Z.copy(fwd).multiplyScalar(-1); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); q.setFromRotationMatrix(mm.makeBasis(X, Y, Z)); hoof[s].quaternion.copy(q).multiply(ROT.setFromAxisAngle(XX, point));
      ank.set(f.x, f.y + lift, f.z).addScaledVector(ease, T.ankle + Math.abs(point) * 0.12); d.subVectors(ank, hip); let L = d.length(); const most = T.thigh + T.shin - 0.015; if (L > most) { d.multiplyScalar(most / L); ank.copy(hip).add(d); L = most; } else if (L < 0.45) { d.set(0, -0.45, 0); ank.copy(hip).add(d); L = 0.45; }
      hoof[s].position.copy(ank);
      // where the knee is: ahead of the line from hip to ankle
      const a = (T.thigh * T.thigh - T.shin * T.shin + L * L) / (2 * L), h = Math.sqrt(Math.max(0, T.thigh * T.thigh - a * a)); d.divideScalar(L);
      ahead.copy(fwd).addScaledVector(side, sg * 0.12); ahead.addScaledVector(d, -ahead.dot(d)).normalize(); out.crossVectors(ahead, d).multiplyScalar(-1); if (out.dot(side) * sg < 0) out.negate();
      const turn = choose(world, s, a, h, dt); aim(FR, turn); knee.copy(FR).multiplyScalar(h).add(hip).addScaledVector(d, a);
      lay(thigh[s], hip, knee, FR); lay(shin[s], knee, ank, FR); if (turn) { q.setFromAxisAngle(YY, sg * turn); thigh[s].quaternion.multiply(q); shin[s].quaternion.multiply(q); }      // (each piece goes on facing the front)
    }
    const G = veh.gun; if (G) { cab.rotation.y = -G.yaw; gunL.rotation.x = G.el; gunR.rotation.x = G.lob === undefined ? G.el : G.lob; gunR.position.z = rest[1] + (G.back || 0); chin.position.z = (G.kick || 0) * 0.3; gunL.position.z = rest[0] + (G.tap || 0); if (glow[1]) glow[1].emissiveIntensity = G.load > 0 ? 0.25 + 1.2 * Math.max(0, 1 - G.load / (G.full || 4.5)) : 2.4; }
  }
  function dispose() { const all = new Set(); root.traverse(o => { if (o.material) all.add(o.material); }); all.forEach(m => m.dispose()); scene.userData.probe?.dispose(); }
  return { root, body, wheels, hooves: hoof, bend, sync, paint: mats.get("Paint"), dispose, turret: cab, gun: gunR, barrel: gunR, view: undefined };
}
const nn = [0, 1, 0], ROT = new THREE.Quaternion(), XX = new THREE.Vector3(1, 0, 0), FR = new THREE.Vector3(), YY = new THREE.Vector3(0, 1, 0), ahead = new THREE.Vector3();
// where a leg is felt for rock: from hip (0) or knee (1), to knee (0) or ankle (1), how far along, how thick it is there, m
const PROBE = [[0, 0, 0.45, 0.24], [0, 0, 0.75, 0.22], [1, 1, 0, 0.27], [1, 1, 0.3, 0.2], [1, 1, 0.65, 0.12]];
