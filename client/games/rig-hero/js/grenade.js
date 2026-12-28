// The walker's grenade launcher, on its right shoulder (the owner, 2026-12-28: "where the red laser did come out of, let's have be a grenade launcher.
// That'll kind of work like the rocket. So they actually have 3 weapons", "I want it to be on its right"): a fat round thrown in an arc at whatever the
// middle of the view is on, slow enough to be watched all the way, with a thread of smoke behind it. It bursts on the first thing it meets, as hard as a rocket.
// js/cannon.js fires it, flies it and lands it. No page here: tests/walker-guns.mjs works out arcs with `lob`.
import * as THREE from "../vendor/three.module.min.js";
const R = Math.random, G = 9.81;
export const THROW = 52;      // m/s it leaves at: a hundred metres in two seconds, 275 m at the most
// The way to throw it from o so that it comes down on T: the flatter of the two arcs, or as far as it goes. Returns { d: unit vector, el: rad up, t: seconds on its way, short: it does not reach }.
export function lob(o, T, V = THROW) {
  const x = T[0] - o[0], y = T[1] - o[1], z = T[2] - o[2], far = Math.max(0.5, Math.hypot(x, z)), q = V ** 4 - G * (G * far * far + 2 * y * V * V), short = q < 0, el = short ? Math.PI / 4 : Math.atan2(V * V - Math.sqrt(q), G * far), c = Math.cos(el);
  return { d: [x / far * c, Math.sin(el), z / far * c], el, t: far / (V * c), short };
}
let kit = null;
export class Grenade {
  // a: where it leaves from, v: how fast, by: whose
  constructor(scene, parts, a, v, by) {
    if (!kit) { const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.4, ...o }), z = g => g.rotateX(-Math.PI / 2); kit = { case: z(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 14)), nose: new THREE.SphereGeometry(0.13, 14, 8, 0, 6.2832, 0, 1.5708).rotateX(-Math.PI / 2).translate(0, 0, -0.17), band: z(new THREE.CylinderGeometry(0.136, 0.136, 0.07, 14)).translate(0, 0, -0.1), tail: new THREE.SphereGeometry(0.1, 10, 8).translate(0, 0, 0.2), steel: std(0x59604f), brass: std(0xd8a23a, { metalness: 0.7 }), ember: new THREE.MeshBasicMaterial({ color: 0xffa040, fog: false }) }; }
    const m = this.m = new THREE.Group(), k = kit; for (const [g, q] of [[k.case, k.steel], [k.nose, k.brass], [k.band, k.brass], [k.tail, k.ember]]) m.add(new THREE.Mesh(g, q)); m.children[0].castShadow = true;
    this.scene = scene; this.P = parts; this.by = by; this.p = [...a]; this.v = [...v]; this.t = 0; this.gap = 0; this.far = 0; this.draw(); scene.add(m);
    const L = Math.hypot(...v) || 1; for (let i = 0; i < 14; i++) { const c = 0.6 + R() * 0.2, s = 3 + R() * 7; parts.emit(a[0], a[1], a[2], v[0] / L * s + (R() - 0.5) * 3, v[1] / L * s + (R() - 0.5) * 3, v[2] / L * s + (R() - 0.5) * 3, c, c, c, 0.55, 0.25 + R() * 0.3, 0.7 + R() * 0.6, -0.3, 2.6); }
  }
  // After it has been moved: where it is, which way it points, and its smoke, one puff to every metre of the way whatever the frame rate.
  draw(was = null) {
    const p = this.p, v = this.v; this.m.position.set(p[0], p[1], p[2]); this.m.lookAt(p[0] - v[0], p[1] - v[1], p[2] - v[2]); this.m.rotateZ(this.t * 9); if (!was) return;
    const far = Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2]); for (this.gap += far; this.gap > 0.8; this.gap -= 0.8) { const u = 1 - this.gap / (far || 1), c = 0.7 + R() * 0.14; this.P.emit(was[0] + (p[0] - was[0]) * u, was[1] + (p[1] - was[1]) * u, was[2] + (p[2] - was[2]) * u, (R() - 0.5) * 0.4, 0.1 + R() * 0.3, (R() - 0.5) * 0.4, c, c, c, 0.34, 0.16 + R() * 0.1, 1.1 + R() * 0.5, -0.1, 1); }
    this.P.emit(p[0], p[1], p[2], 0, 0, 0, 1, 0.62, 0.25, 0.8, 0.3, 0.07, 0, 0);
  }
  end() { this.scene.remove(this.m); }
}
