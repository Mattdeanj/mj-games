// What the police of a chase look like (js/heist.js puts them in the city): the patrol car, the pursuit car, the heavy SUV, the spike strip
// and the helicopter. All of it is drawn here from a handful of cross-sections, in this game's own colours and with made-up departments'
// names; nothing is copied from a real force or another game. Noses toward -z, wheels on y = 0.
import * as THREE from "../vendor/three.module.min.js";
import { Body, GLOSS, wheel } from "./car-shape.js";
import { COP_SIZE, charger, explorer, kitOut } from "./cop-cars.js";
import { COPS } from "./police.js";

const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const NAVY = [0.012, 0.022, 0.06], WHITE = [0.82, 0.83, 0.84], GOLD = [0.75, 0.42, 0.03], BLACK = [0.018, 0.018, 0.02], STEEL = [0.2, 0.21, 0.22];
// Which body, and how it is painted. Two-tone black and white in the one city, white with a blue band in the other; the cars that only chase are dark.
const LOOK = { patrol: "charger", pursuit: "charger", suv: "explorer", heavy: "explorer", quill: "charger" }, INK = [0.011, 0.011, 0.013], DEEP = [0.01, 0.016, 0.04], PLUM = [0.05, 0.006, 0.02];
const LIVERY = { west: { patrol: { a: INK, b: WHITE }, suv: { a: INK, b: WHITE }, pursuit: { a: [0.035, 0.037, 0.042], b: [0.035, 0.037, 0.042], light: true }, heavy: { a: INK, b: INK, light: true }, doors: true }, east: { patrol: { a: WHITE, b: WHITE }, suv: { a: WHITE, b: WHITE }, pursuit: { a: DEEP, b: DEEP, light: true }, heavy: { a: WHITE, b: WHITE }, band: [0.01, 0.06, 0.3] }, london: { patrol: { a: WHITE, b: WHITE }, suv: { a: WHITE, b: WHITE }, pursuit: { a: DEEP, b: DEEP, light: true }, heavy: { a: WHITE, b: WHITE }, band: [0.62, 0.72, 0.02] } };
const canvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// the lettering of one body, cut out of its own skin so that it lies on the doors and the tail
function words(b, B) {
  const a = b.decal("side", B.word), [w, y0, y1] = B.tail, t = b.decal("back", [-0.01, y0, w, y1]), g = new THREE.BufferGeometry(); { const u = a.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 0.38 + u.getY(i) * 0.62); } { const u = t.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 0.02 + u.getY(i) * 0.32); }
  for (const [k, n] of [["position", 3], ["normal", 3], ["uv", 2]]) { const A = a.attributes[k].array, T = t.attributes[k].array, o = new Float32Array(A.length + T.length); o.set(A); o.set(T, A.length); g.setAttribute(k, new THREE.BufferAttribute(o, n)); } return g;
}
// Everything the police cars share, made once a drive and let go of with it.
export class PoliceKit {
  constructor(o) {
    this.low = !!o.low; this.things = []; const keep = t => (this.things.push(t), t), L = this.L = {}; this.name = o.name || "CITY POLICE"; this.unit = 11;
    this.paint = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.1 })); this.night = { value: o.night || 0 };
    this.paint.onBeforeCompile = sh => { sh.uniforms.uNight = this.night; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float own;\nvarying float vOwn;").replace("#include <color_vertex>", "#include <color_vertex>\nvOwn = own;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vOwn;\nuniform float uNight;").replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (vOwn > 5.5) roughnessFactor = 0.3; else if (vOwn > 4.5) roughnessFactor = 0.2; else if (vOwn > 3.5) roughnessFactor = 0.25; else if (vOwn > 1.5) roughnessFactor = 0.08; else if (vOwn > 0.5) roughnessFactor = 0.8;").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nif (vOwn > 3.5 && vOwn < 4.5) metalnessFactor = 0.9; else if (vOwn > 0.5) metalnessFactor = 0.0;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (vOwn > 2.5) totalEmissiveRadiance += vColor.rgb * (0.2 + 1.8 * uNight);"); };
    // the bodies: two, each painted for the cars that wear it; `near` for up close, `far` for down the street (the only one on Low)
    const style = LIVERY[o.style] || LIVERY.west, lv = this.low ? 1 : 2, levels = this.low ? [1] : [2, 1], made = {}; const kinds = Object.keys(LOOK).filter(k => k !== "quill" || o.quill), ink = k => style[k] || { a: PLUM, b: PLUM, light: true }; for (const k of kinds) L[k] = { B: COP_SIZE[LOOK[k]], geo: [], light: !!ink(k).light };
    for (const l of levels) for (const [body, make] of [["charger", charger], ["explorer", explorer]]) { const B = COP_SIZE[body], b = make(l, { a: WHITE, b: WHITE, doors: style.doors, band: style.band }), bare = b.out.length;
      if (l === lv) made[body] = keep(words(b, B)); for (const k of kinds) if (LOOK[k] === body) { b.out.length = bare; kitOut(b.coat(ink(k)), body, k === "heavy"); L[k].geo.push(keep(b.geometry())); } }
    for (const k of kinds) { L[k].word = made[LOOK[k]]; L[k].hub = L[k].B.out; }
    // the wheels: black steel ones with a bright cap, one shape for all, 1 in radius, its outer face at 0
    { const g = l => { const w = new Body(l); w.out = wheel(l, { w: 0.67, rim: 0.66, look: "steel", col: [0.045, 0.045, 0.05], f: GLOSS }); return keep(w.geometry()); }; this.wheel = levels.map(g); }
    this.rubber = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15, side: THREE.DoubleSide }));
    // the lights: two bars of red and blue, and a glow round each that can be seen down a street
    { const b = new Body(this.low ? 1 : 2); b.pod([0, 0, 0], [0.5, 0.085, 0.27], { col: [1, 1, 1], f: 0 }, { n: 5 }); this.lens = keep(b.geometry()); } this.red = keep(new THREE.MeshBasicMaterial({ color: 0xff1a10, toneMapped: false })); this.blue = keep(new THREE.MeshBasicMaterial({ color: 0x1540ff, toneMapped: false })); this.dark = [keep(new THREE.MeshBasicMaterial({ color: 0x3a0503 })), keep(new THREE.MeshBasicMaterial({ color: 0x050b38 }))];
    const halo = keep(canvas(64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,255,255,.5)"); g.addColorStop(0.5, "rgba(255,255,255,.12)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); })); this.halo = [0xff2a1c, 0x2a5cff].map(color => keep(new THREE.SpriteMaterial({ map: halo, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false })));
    // the lettering: POLICE along the doors, the department under it, and a number on the roof
    const word = (ink) => canvas(512, 128, (x, w, h) => { x.textAlign = "center"; x.fillStyle = ink; x.font = "italic 800 84px Archivo, Arial, sans-serif"; x.fillText("POLICE", w / 2, 78, w - 20); x.font = "700 24px Archivo, Arial, sans-serif"; x.fillText(this.name, w / 2, 114, w - 40); });
    this.words = [word("#0b1638")].map(keep).map(map => keep(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5 })));
    // one sheet for a car: the doors above, the tail below
    const sheet = (ink, low2) => canvas(1024, 256, (x, w, h) => { x.textAlign = "center"; x.fillStyle = ink; x.font = "italic 800 128px Archivo, Arial, sans-serif"; x.fillText("POLICE", w / 2, 106, w - 240); x.font = "700 30px Archivo, Arial, sans-serif"; x.fillText(this.name, w / 2, 148, w - 120); x.fillStyle = low2; x.font = "800 84px Archivo, Arial, sans-serif"; x.fillText("POLICE", w / 2, 242, w - 200); });
    this.sheets = [sheet("#0b1638", o.style === "east" ? "#0b1638" : "#dfe2e6"), sheet("#dfe2e6", "#dfe2e6")].map(keep).map(map => keep(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    this.plane = keep(new THREE.PlaneGeometry(1, 1)); this.t = 0;
  }
  // The lights go side to side, twice a second (slowly, and without the glow's beat, for who asks for less motion).
  tick(dt) { this.t += dt; const s = (this.t * (CALM ? 0.5 : 1.9)) % 1; this.lit = s < 0.5 ? 0 : 1; const k = CALM ? 0.6 : 0.55 + 0.45 * Math.sin((s % 0.5) * 2 * Math.PI); this.halo[0].opacity = this.lit === 0 ? k : 0.05; this.halo[1].opacity = this.lit ? k : 0.05; }
  dispose() { for (const t of this.things) t.dispose(); this.things.length = 0; }
}

// One car. veh: what it stands on (a Vehicle), or a parked body of a roadblock ({ p, yaw, cgH }).
export class CopCar {
  constructor(kit, kind, scene, shadow) {
    const L = this.L = kit.L[kind], B = L.B, rig = COPS[kind]; this.kit = kit; this.kind = kind; this.scene = scene; const root = this.root = new THREE.Group(), body = this.body = new THREE.Group(); root.add(body); this.rig = rig; const shell = this.shell = new THREE.Mesh(L.geo[0], kit.paint); shell.castShadow = shadow; shell.receiveShadow = true; body.add(shell);
    this.wheels = [0, 1, 2, 3].map(i => { const w = new THREE.Mesh(kit.wheel[0], kit.paint); w.castShadow = shadow; root.add(w); return w; }); this.r = B.r; this.hub = L.hub; this.lv = 0;
    const [by, bz] = B.bar; this.lamps = [-1, 1].map((s, i) => { const m = new THREE.Mesh(kit.lens, i ? kit.blue : kit.red); m.position.set(s * 0.345, by + 0.1, bz); body.add(m); const h = new THREE.Sprite(kit.halo[i]); h.position.set(s * 0.36, by + 0.12, bz); h.scale.setScalar(2.3); body.add(h); m.userData.halo = h; return m; });
    this.word = new THREE.Mesh(L.word, kit.sheets[L.light ? 1 : 0]); this.word.receiveShadow = true; this.word.visible = kind !== "quill"; body.add(this.word);      // POLICE, on both sides and the tail
    this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Quaternion(); this.turn = 0; scene.add(root); this.stand = [0, 0, 0, 0]; this.light(true);
  }
  light(on) { this.on = on; for (const m of this.lamps) m.userData.halo.visible = on; if (!on) this.lamps.forEach((m, i) => { m.material = this.kit.dark[i]; }); }
  blink() { if (!this.on) return; const k = this.kit; this.lamps[0].material = k.lit === 0 ? k.red : k.dark[0]; this.lamps[1].material = k.lit === 1 ? k.blue : k.dark[1]; }
  // a car that drives: the body on its springs, each wheel where it is
  sync(v, dt) {
    const m = v.m, p = v.p, w = v.world, Y = new THREE.Vector3(0, 1, 0); this.M.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1); this.q.setFromRotationMatrix(this.M); let up = 0;
    v.wheels.forEach((wh, i) => { const want = w.shown ? w.shown(wh.cx, wh.cz, wh.surf) : 0; this.stand[i] += (want - this.stand[i]) * (1 - Math.exp(-14 * dt)); up += this.stand[i] / 4; });
    const dz = (v.b - v.a) / 2, dy = -v.cgH; this.body.position.set(p[0] + m[3] * dy + m[6] * dz, p[1] + m[4] * dy + m[7] * dz + up, p[2] + m[5] * dy + m[8] * dz); this.body.quaternion.copy(this.q);
    v.wheels.forEach((wh, i) => { const g = this.wheels[i], out = wh.left ? -1 : 1; const k = out * (this.hub - v.halfTrack); g.position.set(wh.cx + m[0] * k, wh.cy + m[1] * k + this.stand[i], wh.cz + m[2] * k); this.s.setFromAxisAngle(Y, -wh.steer + (wh.left ? Math.PI : 0)); g.quaternion.copy(this.q).multiply(this.s); this.s.setFromAxisAngle(this._x || (this._x = new THREE.Vector3(1, 0, 0)), wh.left ? wh.roll : -wh.roll); g.quaternion.multiply(this.s); g.scale.setScalar(v.r); }); this.blink();
  }
  // a car that stands across a street: on the ground under its two ends
  park(q, w) {
    const s = Math.sin(q.yaw), c = Math.cos(q.yaw), L = 1.5, h = (x, z) => w.coarse(x, z) + (w.shown ? w.shown(x, z, 8) : 0), ya = h(q.p[0] + s * L, q.p[2] - c * L), yb = h(q.p[0] - s * L, q.p[2] + c * L); this.body.position.set(q.p[0], (ya + yb) / 2, q.p[2]); this.body.rotation.set(Math.atan2(ya - yb, 2 * L), -q.yaw, 0, "YXZ"); this.q.copy(this.body.quaternion); const B = this.kit.L[this.kind].B, ht = this.hub, o = new THREE.Vector3();
    this.wheels.forEach((g, i) => { const left = i % 2 === 0; o.set(left ? -ht : ht, B.r, i < 2 ? -B.ax : B.ax).applyQuaternion(this.q).add(this.body.position); g.position.copy(o); this.s.setFromAxisAngle(new THREE.Vector3(0, 1, 0), left ? Math.PI : 0); g.quaternion.copy(this.q).multiply(this.s); g.scale.setScalar(B.r); }); this.blink();
  }
  // how far off it is, m: the plain body down the street
  far(d) { const l = this.kit.wheel.length < 2 ? 0 : d > (this.lv ? 24 : 30) ? 1 : 0; if (l === this.lv) return; this.lv = l; this.shell.geometry = this.L.geo[l]; for (const w of this.wheels) w.geometry = this.kit.wheel[l]; }
  show(on) { if (this.root.visible !== on) this.root.visible = on; }
  dispose() { this.scene.remove(this.root); }
}

// The strip: a folded lattice laid across the lane with its spikes up, and two small flags at the ends so that it can be seen in time.
export function spikeStrip(kit, scene, s, w) {
  const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz), P = [], C = [], n = Math.round(L / 0.3), y = u => w.coarse(s.ax + dx * u, s.az + dz * u) + (w.shown ? w.shown(s.ax + dx * u, s.az + dz * u, 8) : 0) + 0.02, nx = -dz / L, nz = dx / L, at = (u, o, h) => [s.ax + dx * u + nx * o, y(u) + h, s.az + dz * u + nz * o], tri = (a, b, c, col) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...col); };
  for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n; for (const k of [1, -1]) { const a = at(u, -0.17 * k, 0), b = at(u, -0.17 * k + 0.07, 0), c = at(v, 0.17 * k, 0), d = at(v, 0.17 * k - 0.07, 0), col = i % 2 ? [0.55, 0.5, 0.06] : [0.05, 0.05, 0.05]; tri(a, b, c, col); tri(b, d, c, col); tri(a, c, b, col); tri(b, c, d, col); } for (const o of [-0.13, 0, 0.13]) { const m = (u + v) / 2, a = at(m - 0.025 / L, o - 0.02, 0), b = at(m + 0.025 / L, o - 0.02, 0), c = at(m, o + 0.025, 0), t = at(m, o, 0.085); for (const q of [[a, b], [b, c], [c, a]]) { tri(q[0], q[1], t, [0.55, 0.57, 0.6]); tri(q[1], q[0], t, [0.55, 0.57, 0.6]); } } }
  for (const u of [0, 1]) { const a = at(u, 0, 0), t = at(u, 0, 0.75); for (const o of [0.018, -0.018]) tri([a[0] + o, a[1], a[2]], [a[0], a[1], a[2] + o], t, BLACK); const b = at(u, 0, 0.45), c = at(u, 0.36, 0.6); tri(b, t, c, [0.9, 0.16, 0.02]); tri(t, b, c, [0.9, 0.16, 0.02]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, kit.rubber); scene.add(m); return { m, dispose() { scene.remove(m); g.dispose(); } };
}

// The helicopter: a light four-seater with a glass nose, a slim boom and skids, and its lamp on you.
export class PoliceChopper {
  constructor(kit, scene, low) {
    this.scene = scene; this.kit = kit; const root = this.root = new THREE.Group(), keep = this.keep = [], K = t => (keep.push(t), t); const P = [], C = [], F = [], N = low ? 12 : 22, tri = (a, b, c, col, f) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { C.push(...col); F.push(f); } };
    // [z, middle height, half height, half width]
    const hull = [[-2.75, 1.02, 0.02, 0.02], [-2.6, 1.05, 0.3, 0.34], [-2.2, 1.13, 0.55, 0.62], [-1.6, 1.24, 0.74, 0.78], [-0.8, 1.32, 0.84, 0.84], [0.1, 1.36, 0.84, 0.83], [0.8, 1.42, 0.72, 0.7], [1.4, 1.56, 0.48, 0.46], [1.9, 1.66, 0.3, 0.27], [3.4, 1.78, 0.17, 0.15], [5.1, 1.9, 0.11, 0.09], [5.2, 1.9, 0.02, 0.02]], ring = q => Array.from({ length: N }, (_, j) => { const a = j / N * 6.2832; return [Math.sin(a) * q[3], q[1] + Math.cos(a) * q[2], q[0]]; });
    for (let i = 0; i + 1 < hull.length; i++) { const A = ring(hull[i]), B = ring(hull[i + 1]); for (let j = 0; j < N; j++) { const k = (j + 1) % N, a = (j + 0.5) / N * 6.2832, y = Math.cos(a), side = Math.abs(Math.sin(a)), z = (hull[i][0] + hull[i + 1][0]) / 2, glass = z < -1.1 && y > -0.35 || z < 0.1 && z > -1.1 && y > 0.12 && side > 0.45, col = glass ? [0.018, 0.024, 0.032] : z > -1.1 && z < 1.1 && y > -0.55 && y < 0.25 ? WHITE : NAVY; tri(A[j], B[j], B[k], col, glass ? 2 : 0); tri(A[j], B[k], A[k], col, glass ? 2 : 0); } }
    const box = (x, y, z, w, h, d, col, f = 1) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().attributes.position; for (let i = 0; i < g.count; i += 3) tri(...[0, 1, 2].map(q => [g.getX(i + q) + x, g.getY(i + q) + y, g.getZ(i + q) + z]), col, f); g.array && 0; };
    for (const s of [-1, 1]) { box(s * 0.98, 0.07, -0.3, 0.08, 0.08, 3.3, BLACK); box(s * 0.98, 0.13, -2, 0.07, 0.07, 0.24, BLACK); for (const z of [-1.1, 0.6]) { tri([s * 0.5, 0.72, z - 0.05], [s * 0.98, 0.1, z - 0.05], [s * 0.98, 0.1, z + 0.05], BLACK, 1); tri([s * 0.5, 0.72, z - 0.05], [s * 0.98, 0.1, z + 0.05], [s * 0.5, 0.72, z + 0.05], BLACK, 1); tri([s * 0.98, 0.1, z - 0.05], [s * 0.5, 0.72, z - 0.05], [s * 0.98, 0.1, z + 0.05], BLACK, 1); tri([s * 0.98, 0.1, z + 0.05], [s * 0.5, 0.72, z - 0.05], [s * 0.5, 0.72, z + 0.05], BLACK, 1); } }
    box(0, 2.34, -0.05, 0.62, 0.34, 1.5, NAVY, 0); box(0, 2.72, 0, 0.14, 0.5, 0.14, STEEL); box(0, 2.35, 5, 0.07, 1.15, 0.5, NAVY, 0); box(0, 1.6, 4.95, 0.06, 0.5, 0.4, NAVY, 0); box(0, 2, 4.2, 1.5, 0.05, 0.36, NAVY, 0); box(0, 0.42, -1.5, 0.34, 0.26, 0.34, STEEL); box(0, 0.42, -1.69, 0.24, 0.2, 0.05, [0.95, 0.95, 0.85], 3);
    const g = K(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("own", new THREE.Float32BufferAttribute(F, 1)); g.computeVertexNormals(); smooth(g); const body = new THREE.Mesh(g, kit.paint); body.castShadow = !low; root.add(body);
    const dark = K(new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, side: THREE.DoubleSide })), blade = K(new THREE.BoxGeometry(4.9, 0.03, 0.19)); blade.translate(2.55, 0, 0); this.main = new THREE.Group(); this.main.position.set(0, 2.98, 0); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(blade, dark); b.rotation.y = i * 2.0944; this.main.add(b); } root.add(this.main); const tb = K(new THREE.BoxGeometry(0.03, 1.3, 0.09)); this.tail = new THREE.Group(); this.tail.position.set(0.14, 1.92, 5); for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(tb, dark); b.rotation.x = i * Math.PI / 2; this.tail.add(b); } root.add(this.tail);
    const haze = K(new THREE.MeshBasicMaterial({ color: 0x14181c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })), disc = new THREE.Mesh(K(new THREE.CircleGeometry(5, 32)), haze); disc.rotation.x = -Math.PI / 2; disc.position.y = 3; root.add(disc);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(kit.plane, kit.words[0]); m.scale.set(1.45, 0.36, 1); m.position.set(s * 0.855, 1.12, 0); m.rotation.y = s * Math.PI / 2; root.add(m); }
    this.glow = new THREE.Sprite(kit.halo[0]); this.glow.position.set(0, 0.3, 0.6); this.glow.scale.setScalar(2.4); root.add(this.glow); this.glow2 = new THREE.Sprite(kit.halo[1]); this.glow2.position.set(0, 2.1, 4.6); this.glow2.scale.setScalar(2); root.add(this.glow2);
    // the lamp: a faint cone and a pool of light where it falls
    const cone = K(new THREE.CylinderGeometry(0.05, 1, 1, 20, 1, true)); cone.translate(0, -0.5, 0); this.beam = new THREE.Mesh(cone, K(new THREE.MeshBasicMaterial({ color: 0xf4f6ff, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); this.pool = new THREE.Mesh(K(new THREE.CircleGeometry(1, 28)), K(new THREE.MeshBasicMaterial({ map: kit.halo[0].map, color: 0xf4f6ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); this.pool.rotation.x = -Math.PI / 2; this.pool.renderOrder = 3; scene.add(this.beam, this.pool); scene.add(root); this.aim = [0, 0, 0]; this.spin = 0;
  }
  // h: the chase's helicopter; to: where its lamp is pointed; night: how dark it is, 0 to 1
  sync(h, to, w, dt, night) {
    const r = this.root; r.position.set(h.p[0], h.p[1] - 1.5, h.p[2]); r.rotation.set(h.tilt, -h.yaw, h.lean, "YXZ"); this.spin += dt; this.main.rotation.y = CALM ? this.spin * 3 : this.spin * 31; this.tail.rotation.x = this.spin * 47;
    const on = !h.home && !!to; this.beam.visible = this.pool.visible = on; if (!on) return; const A = this.aim, k = Math.min(1, dt * 3.5); if (Math.hypot(A[0] - to[0], A[2] - to[2]) > 90) { A[0] = to[0]; A[2] = to[2]; } A[0] += (to[0] - A[0]) * k; A[2] += (to[2] - A[2]) * k; A[1] = w.height(A[0], A[2]) + (w.shown ? w.shown(A[0], A[2], 8) : 0);
    const a = new THREE.Vector3(0, -1.05, -1.5).applyEuler(r.rotation).add(new THREE.Vector3(h.p[0], h.p[1], h.p[2])), b = new THREE.Vector3(...A), d = a.distanceTo(b); this.beam.position.copy(a); this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.clone().sub(a).normalize()); this.beam.scale.set(5, d, 5); this.beam.material.opacity = 0.007 + 0.09 * night; this.pool.position.set(A[0], A[1] + 0.06, A[2]); this.pool.scale.setScalar(7.5); this.pool.material.opacity = 0.3 + 0.55 * night;
  }
  dispose() { this.scene.remove(this.root, this.beam, this.pool); for (const t of this.keep) t.dispose(); }
}
// one normal where faces of a kind meet gently
function smooth(g) { const p = g.attributes.position, n = g.attributes.normal, own = g.attributes.own, at = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(q => Math.round(q * 400)).join() + "|" + (own.getX(i) === 2 || own.getX(i) === 0 ? 0 : 1); let l = at.get(k); if (!l) at.set(k, l = []); l.push(i); } const N = n.array.slice(); for (const l of at.values()) for (const i of l) { let x = 0, y = 0, z = 0; for (const j of l) if (N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2] > 0.7) { x += N[j * 3]; y += N[j * 3 + 1]; z += N[j * 3 + 2]; } const d = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / d, y / d, z / d); } }
