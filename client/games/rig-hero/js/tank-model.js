// The tank on screen (js/tracks.js is what drives it, js/cannon.js its gun). buildRig hands any rig with `tracks` to buildTank.
// The model file (tools/rig-hero/rigs/m1-abrams.mjs) holds the hull, the turret, the gun and one each of what there are many
// of: a roller, an idler, a sprocket and a link of track. Here the rollers sit where their springs have them, and the links
// are laid along a line round the sprocket, under the rollers, round the idler and back along the top, and carried on as it drives.
import * as THREE from "../vendor/three.module.min.js";
import { arm } from "./cannon.js";
import { diggerParts } from "./digger-model.js";

const PI = Math.PI, LINK = 0.047;      // from the middle of a link to its outer face, m: the line the links lie on runs this far inside the track's outside

export function buildTank(rig, veh, scene) {
  const T = rig.tracks, n = T.n, A = -veh.a, D = veh.b, r = veh.r, cg = veh.cgH, half = veh.halfTrack, track = veh.tracks, tops = T.top || [[-0.9, 0.98, 0.075], [0.35, 0.98, 0.075], [1.55, 0.98, 0.075]];      // tops: what carries the track back along the top [z, y, radius]
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); if (rig.cannon) arm(veh);
  const get = name => scene.getObjectByName(name), mats = new Map();
  scene.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = !o.material.transparent; mats.set(o.material.name, o.material); });
  const paint = mats.get("Paint"), tail = mats.get("Tail");
  const shell = get("Body"), turret = get("Turret"), gun = get("Gun"), barrel = get("Barrel");
  shell.position.y -= cg; body.add(shell); if (turret) { turret.position.y -= cg; body.add(turret); } const digger = rig.blade || rig.arm ? diggerParts(rig, veh, get, body) : null;      // (a bulldozer, an excavator)
  const rest = barrel ? barrel.position.z : 0;
  // many of one part: an instanced mesh for each of its materials, all moved by the same matrices
  const many = (name, count, shadow = true) => {
    const src = get(name), list = []; src.updateMatrixWorld(true); const inv = src.matrixWorld.clone().invert();
    src.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), m = new THREE.InstancedMesh(g, o.material, count); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.name = name; list.push(m); body.add(m); });
    if (src.parent) src.parent.remove(src);
    return { set(i, q) { for (const m of list) m.setMatrixAt(i, q); }, done() { for (const m of list) m.instanceMatrix.needsUpdate = true; }, list };
  };
  const rollers = many("Roller", n * 2), idlers = many("Idler", 2), sprockets = many("Sprocket", 2);

  // ---- the line the links lie on, one side at a time: circles in the order the track meets them, seen from the side (z, y)
  const zs = Array.from({ length: n }, (_, i) => A + (D - A) * i / (n - 1)), F = T.front, R = T.rear;
  const line = [new Float64Array(400), new Float64Array(400), new Float64Array(400)];      // z, y, and how far along
  let count = 0;
  const point = (z, y) => { const k = count ? Math.hypot(z - line[0][count - 1], y - line[1][count - 1]) : 0; if (count && k < 1e-4) return; line[0][count] = z; line[1][count] = y; line[2][count] = count ? line[2][count - 1] + k : 0; count++; };
  const circ = [];
  const lay = s => {
    circ.length = 0;
    circ.push([D + R[0], R[1], R[2] - LINK]); for (let i = n - 1; i >= 0; i--) circ.push([zs[i], r + track.st[s * n + i].c - veh.cs, r - LINK]); circ.push([A - F[0], F[1], F[2] - LINK]);
    for (const [z, y, q] of tops) circ.push([z, y, q + 0.027]);
    const m = circ.length, out = [], into = [];
    for (let i = 0; i < m; i++) {      // the straight between each circle and the next touches both on the same side
      const a = circ[i], b = circ[(i + 1) % m], dz = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dz, dy), sn = (a[2] - b[2]) / L, cs = Math.sqrt(Math.max(0, 1 - sn * sn)), uz = dz / L, uy = dy / L;
      const ang = Math.atan2(uz * cs + uy * sn, -uy * cs + uz * sn); out[i] = ang; into[(i + 1) % m] = ang;
    }
    count = 0;
    for (let i = 0; i < m; i++) {
      const [z, y, q] = circ[i]; let w = into[i] - out[i]; while (w < 0) w += 2 * PI; while (w >= 2 * PI) w -= 2 * PI;
      if (w > 4.6) { const a = into[i] + (2 * PI - w) / 2; point(z + q * Math.cos(a), y + q * Math.sin(a)); continue; }      // held up from below: it lies straight under this one
      const k = Math.max(1, Math.ceil(w / 0.16)); for (let j = 0; j <= k; j++) { const a = into[i] - w * j / k; point(z + q * Math.cos(a), y + q * Math.sin(a)); }
    }
    point(line[0][0], line[1][0]); return line[2][count - 1];
  };
  const N = Math.round((T.top ? lay(0) : 15.12) / T.pitch), links = many("Link", N * 2);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Yax = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), HID = new THREE.Matrix4().makeScale(0, 0, 0), flip = new THREE.Quaternion().setFromAxisAngle(Yax, PI);
  const at = (z, seg) => { while (seg < count - 2 && line[2][seg + 1] < z) seg++; return seg; };
  const was = [null, null];
  const belts = () => {
    for (let s = 0; s < 2; s++) {
      const x = s ? half : -half, run = track.run[s], gone = !!track.thrown[s];
      let key = run * 7 + (gone ? 1e7 : 0); for (let i = 0; i < n; i++) key += track.st[s * n + i].c * (i + 1.37) * 31; if (key === was[s]) continue; was[s] = key;
      const wheel = (set, i, y, z, ang) => { Q.setFromAxisAngle(X, -ang); if (!s) Q.multiply(flip); set.set(i, M.compose(P.set(x, y - cg, z), Q, ONE)); };      // the drawn one is a right-hand wheel: turned about for the left
      for (let i = 0; i < n; i++) wheel(rollers, s * n + i, r + track.st[s * n + i].c - veh.cs, zs[i], run / (r - LINK) + i * 0.7);
      const L = lay(s), p = L / N; wheel(idlers, s, F[1], A - F[0], run / (F[2] - LINK)); wheel(sprockets, s, R[1], D + R[0], run / p * 2 * PI / 11);
      let seg = 0, off = -(run % p); if (off < 0) off += p;
      for (let i = 0; i < N; i++) {
        if (gone) { links.set(s * N + i, HID); continue; }
        const d = off + i * p, put = q => { let u = q; if (u < 0) u += L; else if (u > L) u -= L; const k = at(u, u < d ? 0 : seg), f = (u - line[2][k]) / Math.max(1e-6, line[2][k + 1] - line[2][k]); return [line[0][k] + (line[0][k + 1] - line[0][k]) * f, line[1][k] + (line[1][k + 1] - line[1][k]) * f]; };
        seg = at(d, seg); const a = put(d - p * 0.46), b = put(d + p * 0.46);
        // its underside faces out of the loop: turned about X by the slope of the track there
        Q.setFromAxisAngle(X, Math.atan2(b[1] - a[1], -(b[0] - a[0]))); links.set(s * N + i, M.compose(P.set(x, (a[1] + b[1]) / 2 - cg, (a[0] + b[0]) / 2), Q, ONE));
      }
    }
    for (const q of [rollers, idlers, sprockets, links]) q.done();
  };

  // four empty groups where a wheeled rig has its wheels: the garage and the lamps look for them
  const wheels = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin); root.add(g); return { g, spin, fixed: [], rollSign: 1 }; });
  const mm = new THREE.Matrix4(); let lift = 0, placed = false, previous = veh.time;
  function sync(input) {
    if (tail) tail.emissiveIntensity = input?.brake > 0.05 || input?.handbrake ? 4 : 0.62;
    const dt = Math.max(0, veh.time - previous), m = veh.m, p = veh.p, world = veh.world; previous = veh.time;
    // where the road or pavement is drawn above the ground it drives on, it is stood on what is drawn (as in rig-model.js)
    let want = 0; if (world && world.shown) { for (const w of veh.wheels) want += world.shown(w.cx, w.cz, w.surf) / 4; } lift = placed ? lift + (want - lift) * (1 - Math.exp(-8 * dt)) : want; placed = true;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1);
    body.position.set(p[0], p[1] + lift, p[2]); body.quaternion.setFromRotationMatrix(mm);
    for (let i = 0; i < 4; i++) { const w = veh.wheels[i], g = wheels[i].g; g.position.set(w.cx, w.cy + lift, w.cz); g.quaternion.copy(body.quaternion); }
    const G = veh.gun; if (G) { turret.rotation.y = -G.yaw; gun.rotation.x = G.el; barrel.position.z = rest + G.kick; }
    if (digger) digger.sync(); belts();
  }
  function dispose() { const all = new Set(); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.material) all.add(o.material); }); all.forEach(m => m.dispose()); scene.userData.probe?.dispose(); }
  return { root, body, wheels, sync, paint, dispose, turret, gun, barrel, digger, view: undefined };
}
