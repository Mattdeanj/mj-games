// The helicopter on screen (js/chopper.js is what flies it, js/cannon.js its gun and rockets). buildRig hands any rig with `tracks.rotor` to buildChopper.
// The model file (tools/rig-hero/rigs/apache.mjs) holds the body, the rotor, the tail rotor and the chin gun. Here the rotors turn, the blades hang when it is parked and bend up as
// they take its weight, and the gun looks where it is aimed.
import * as THREE from "../vendor/three.module.min.js";
import { arm } from "./cannon.js";

const SPIN = 30.3, TAIL = 5;       // the real one's rotor turns 289 times a minute; the tail rotor about five times for each of those
const SHOW = 0.55;                 // rad/s: how fast the rotor turns in the garage, for show
// What the eye sees of blades that turn too fast to follow: a ring of haze, darker towards the tips, with a yellow edge from the painted tips.
function haze(r, color, edge) {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), q = g.createRadialGradient(128, 128, 8, 128, 128, 127); q.addColorStop(0, "rgba(255,255,255,0.75)"); q.addColorStop(0.25, "rgba(255,255,255,0.35)"); q.addColorStop(0.9, "rgba(255,255,255,0.5)"); q.addColorStop(0.985, "rgba(255,255,255,0.6)"); q.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.globalAlpha = 0.5; for (let i = 0; i < 26; i++) { const a = i * 2.4; g.strokeStyle = i & 1 ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.3)"; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 20 + i * 4, a, a + 1.4); g.stroke(); }
  const t = new THREE.CanvasTexture(c), m = new THREE.MeshBasicMaterial({ color, map: t, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: true }), o = new THREE.Mesh(new THREE.CircleGeometry(r, 48), m); o.name = "Haze"; o.renderOrder = 2; void edge; return o;
}
export function buildChopper(rig, veh, scene) {
  const T = rig.tracks, cg = veh.cgH, fly = veh.tracks, root = new THREE.Group(), body = new THREE.Group(), get = name => scene.getObjectByName(name), mats = new Map(); root.add(body); if (rig.cannon) arm(veh);
  scene.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = !o.material.transparent; mats.set(o.material.name, o.material); });
  const hull = get("Body"), rotor = get("Rotor"), tail = get("TailRotor"), turret = get("Turret"), gun = get("Gun"), one = get("Blade0"), lamp = mats.get("Tail"); for (const g of [hull, rotor, tail, turret]) { g.position.y -= cg; body.add(g); }
  const blades = [0, 1, 2, 3].map(i => { const b = i ? one.clone() : one; if (i) rotor.add(b); b.rotation.set(0, i * Math.PI / 2 + Math.PI / 4, 0, "YXZ"); return b; }), rest = gun.position.z;      // (the file has one blade)
  const disc = haze(T.rotor, "#2a2b2b"), tdisc = haze(1.4, "#2a2b2b"); disc.rotation.x = -Math.PI / 2; disc.position.set(0, rotor.position.y + 0.1, 0); tdisc.rotation.y = Math.PI / 2; tdisc.position.copy(tail.position); body.add(disc, tdisc);
  // its own blade paint: it thins out as the blades blur
  const paint = mats.get("Blade"), tips = mats.get("Mark"), solid = o => { for (const m of [paint]) if (m) { const t = o < 0.99; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = o; m.depthWrite = !t; } }; void tips;
  const wheels = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin); root.add(g); return { g, spin, fixed: [], rollSign: 1 }; });
  const mm = new THREE.Matrix4(); let previous = veh.time, clock = performance.now(), lift = 0, placed = false, a = 0.4, cone = 0;
  function sync(input) {
    const now = performance.now(), world = veh.world && veh.world.meta && veh.world.meta.id ? veh.world : null,      // (null in the garage and at camp, which hand it a bare floor)
       dt = world ? Math.max(0, Math.min(0.1, veh.time - previous)) : Math.min(0.1, (now - clock) / 1000); previous = veh.time; clock = now;
    if (lamp) lamp.emissiveIntensity = input?.brake > 0.05 ? 4 : 0.62;
    const m = veh.m, p = veh.p; let want = 0; if (world && world.shown && fly.clear < 0.3) for (const w of veh.wheels) want += world.shown(w.cx, w.cz, w.surf) / 4; lift = placed ? lift + (want - lift) * (1 - Math.exp(-8 * dt)) : want; placed = true;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1); body.quaternion.setFromRotationMatrix(mm); body.position.set(p[0], p[1] + lift, p[2]);
    for (let i = 0; i < 4; i++) { const w = veh.wheels[i], g = wheels[i].g; g.position.set(w.cx, w.cy + lift, w.cz); g.quaternion.copy(body.quaternion); }
    const rpm = world ? fly.rpm : Math.max(0, fly.show || 0) ** 1.5; a += Math.max(rpm * SPIN, world ? 0 : SHOW) * dt; rotor.rotation.y = a % (Math.PI * 2); tail.rotation.x = (a * TAIL) % (Math.PI * 2);
    cone += ((world ? 0.02 * rpm + 0.05 * Math.min(1.6, fly.pull) : 0) - cone) * (1 - Math.exp(-6 * dt)); for (const b of blades) b.rotation.z = cone;
    const blur = Math.max(0, Math.min(1, (rpm - 0.25) / 0.6)); solid(1 - 0.62 * blur); disc.visible = tdisc.visible = blur > 0.01; disc.material.opacity = 0.2 * blur; tdisc.material.opacity = 0.3 * blur; disc.position.y = rotor.position.y + 0.02 + cone * T.rotor * 0.35;
    const G = veh.gun; if (G) { turret.rotation.y = -(G.gyaw === undefined ? G.yaw : G.gyaw); gun.rotation.x = G.gel === undefined ? G.el : G.gel; gun.position.z = rest + (G.tap || 0); }
  }
  function dispose() { const all = new Set(); root.traverse(o => { if (o.material) all.add(o.material); }); all.forEach(m => { if (m.map && m.name === "") m.map.dispose(); m.dispose(); }); disc.geometry.dispose(); tdisc.geometry.dispose(); scene.userData.probe?.dispose(); }
  return { root, body, wheels, sync, paint: mats.get("Paint"), dispose, turret, gun, barrel: gun, rotor, stands: [[-1.02, -1.02], [1.02, -1.02], [0, 9.25]], view: undefined };      // stands: where its three wheels are, for the shade under them in the menus
}
