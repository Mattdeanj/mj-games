// What stands on the jungle road (trail k10) that is not ground or trees: the river and its ferry, the log bridges, the logs
// lying across the road, the village on stilts, the truck that never got out, and the forest roof beyond the trees. Where they
// are and what they carry is js/crossings.js and the world's own shapes; this file only draws them, and gives the solid ones
// to the rig as if they were trees.
import * as THREE from "../vendor/three.module.min.js";
import { RUN_IN, RUN_OUT, RUN_SIDE, RUN_DROP, GAP_DROP, DECK_HALF, KERB_LOG, STUB } from "./crossings.js";
const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const rnd = s => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), WOOD = "#86705a", GREY = "#8d8272", WET = "#5c4a39", RUST = "#8a4a2c";
const LOG_NEAR = 340, VILLAGE_NEAR = 700, HOUSE_UP = 1.15, ROOF = 480, ROOF_FAR = 1250;      // how close the rig is when the logs and the houses are made (m), and how high a floor stands on its stilts; the squares of forest roof, and how far off they are laid

// Shapes gathered into one mesh: every box and pole has its own colour, and runs the wood's grain along its length.
export class Kit {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; this.R = rnd(seed); this.m = new THREE.Matrix4(); this.C = new THREE.Color(); this.v = new THREE.Vector3(); }
  // everything after this is placed by the matrix: x, y, z, turn about upright
  at(x, y, z, yaw = 0, pitch = 0, roll = 0) { this.m.makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ")).setPosition(x, y, z); return this; }
  _v(x, y, z, nx, ny, nz, u, v) { this.v.set(x, y, z).applyMatrix4(this.m); this.p.push(this.v.x, this.v.y, this.v.z); this.v.set(nx, ny, nz).transformDirection(this.m); this.n.push(this.v.x, this.v.y, this.v.z); this.c.push(this.C.r, this.C.g, this.C.b); this.u.push(u, v); }
  _col(color, vary) { this.C.set(color).multiplyScalar(1 + (this.R() - 0.5) * vary); }
  // a box: middle, size, colour, and a turn about each axis
  box(x, y, z, w, h, d, color, { yaw = 0, pitch = 0, roll = 0, vary = 0.22 } = {}) {
    this._col(color, vary); const keep = this.m.clone(); this.m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ")).setPosition(x, y, z));
    const a = [w / 2, h / 2, d / 2], long = w >= h && w >= d ? 0 : d >= h ? 2 : 1, o = this.R() * 7;
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const b = (ax + 1) % 3, c = (ax + 2) % 3, k = this.p.length / 3, n = [0, 0, 0]; n[ax] = s;
      for (const [q, r] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0]; v[ax] = s * a[ax]; v[b] = q * a[b]; v[c] = r * a[c]; const e = long === ax ? b : long; this._v(v[0], v[1], v[2], n[0], n[1], n[2], v[e] * 0.35 + o, v[e === b ? c : b] * 0.8 + o); }
      if (s > 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
    this.m.copy(keep); return this;
  }
  // a pole from a to b, r0 thick at a and r1 at b; `flat` presses it down (a log lying in the ground)
  pole(a, b, r0, r1, color, sides = 6, { vary = 0.22, flat = 1, ends = true } = {}) {
    this._col(color, vary); const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.length(); D.divideScalar(l || 1);
    const S = Math.abs(D.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(D, UP).normalize(), T = new THREE.Vector3().crossVectors(S, D), k = this.p.length / 3, o = this.R() * 5, slope = (r0 - r1) / (l || 1);
    for (let j = 0; j <= sides; j++) { const t = j / sides * TAU, x = Math.cos(t), y = Math.sin(t); for (const [q, r, u] of [[0, r0, 0], [l, r1, l]]) {
      const N = S.clone().multiplyScalar(x).addScaledVector(T, y), P = A.clone().addScaledVector(D, q).addScaledVector(S, x * r).addScaledVector(T, y * r * flat); N.addScaledVector(D, slope).normalize(); this._v(P.x, P.y, P.z, N.x, N.y, N.z, u * 0.35 + o, j / sides * 2.4 + o); } }
    for (let j = 0; j < sides; j++) this.i.push(k + j * 2, k + j * 2 + 2, k + j * 2 + 1, k + j * 2 + 1, k + j * 2 + 2, k + j * 2 + 3);
    if (ends) { this.C.offsetHSL(0.01, 0, 0.09); for (const [q, r, s] of [[0, r0, -1], [l, r1, 1]]) { const c = this.p.length / 3, P = A.clone().addScaledVector(D, q); this._v(P.x, P.y, P.z, D.x * s, D.y * s, D.z * s, 0, 0);
      for (let j = 0; j <= sides; j++) { const t = j / sides * TAU, Q = P.clone().addScaledVector(S, Math.cos(t) * r).addScaledVector(T, Math.sin(t) * r * flat); this._v(Q.x, Q.y, Q.z, D.x * s, D.y * s, D.z * s, Math.cos(t) * 0.2, Math.sin(t) * 0.2); if (j) s > 0 ? this.i.push(c, c + j, c + j + 1) : this.i.push(c, c + j + 1, c + j); } } }
    return this;
  }
  // a flat piece with four corners, seen from both sides
  quad(a, b, c, d, color, vary = 0.12) {
    this._col(color, vary); const E = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), F = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), N = E.clone().cross(F).normalize(), l = E.length(), w = F.length();
    for (const s of [1, -1]) { const k = this.p.length / 3; [[a, 0, 0], [b, l, 0], [c, l, w], [d, 0, w]].forEach(([q, u, v]) => this._v(q[0], q[1], q[2], N.x * s, N.y * s, N.z * s, v * 0.35, u * 0.8)); s > 0 ? this.i.push(k, k + 1, k + 2, k, k + 2, k + 3) : this.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }
    return this;
  }
  mesh(mat, shadow = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; return m;
  }
}

// Weathered grain, light and dark streaks along u with cracks and a few knots; the shapes' own colours are laid over it.
function grain() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), R = rnd(9); g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) { const y = R() * 256, l = 40 + R() * 200, x = R() * 256, k = 150 + R() * 105 | 0; g.strokeStyle = `rgba(${k},${k},${k},.4)`; g.lineWidth = 0.6 + R() * 1.8; for (const o of [0, -256]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + l / 2, y + (R() - 0.5) * 7, x + o + l, y); g.stroke(); } }
  for (let i = 0; i < 26; i++) { const y = R() * 256, x = R() * 256, l = 20 + R() * 90; g.strokeStyle = "rgba(46,38,32,.55)"; g.lineWidth = 0.8 + R(); for (const o of [0, -256]) { g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + o + l, y + R() * 2); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Jungle {
  constructor(g) {
    this.g = g; const w = this.w = g.world, low = this.low = g.settings.quality === "low"; this.t = 0; this.seek = 0;
    this.root = new THREE.Group(); g.scene.add(this.root); this.tex = grain();
    const M = o => low ? new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex, ...o }) : new THREE.MeshStandardMaterial({ vertexColors: true, map: this.tex, roughness: 0.86, bumpMap: this.tex, bumpScale: 1.2, ...o });
    this.wood = M(); this.steel = low ? this.wood : M({ roughness: 0.55, metalness: 0.25, bumpScale: 0.4 }); this.mats = [this.wood, this.steel]; this.logs = new Map(); this.solids = new Map();
    for (const q of w.cross.decks) this.root.add(this._bridge(q));
    this._river(); this._ferry(); this._truck(); this._sign();
    w.cross.onEvent = (type, left) => this._tell(type, left);
  }
  // What the driver is told about the ferry, and the convoy rig that missed it is brought over.
  _tell(type, left) {
    const h = this.g.hud, c = this.g.convoy; if (!h) return;
    if (type === "aboard") h.say("You're on the ferry. It holds you still until the far bank.", 5);
    else if (type === "ashore") { h.call("Across the river", "Drive off when you're ready"); if (left && c && !c.remote && !c.isJob) { c.placeBehind(); h.say(c.rig.name + " came over behind you.", 4); } }
  }

  // ---------------------------------------------------------------- log bridges
  // Drawn along x with the middle of the deck at 0, 0 and the deck at height 0, then turned and set in its place.
  _bridge(q) {
    const K = new Kit(q.s), R = K.R, H = q.half, low = this.low, n = low ? 5 : 8, lie = u => -0.16 * Math.max(0, 1 - (H - Math.abs(u)) / 1.3), under = q.k === "gaps" ? GAP_DROP : 0.13;
    const whole = q.k !== "ruin", piles = whole ? Math.max(2, Math.round(H * 2 / 5)) : 4;
    // the beams: whole trunks from bank to bank
    const top = q.k === "runs" ? -RUN_DROP - 0.2 : -under;
    if (whole) for (const v of q.k === "runs" ? [-0.86, 0.86] : [-1.45, -0.5, 0.5, 1.45]) for (let j = 0, m = Math.ceil(H / 6); j < m; j++) { const a = -H + j * 2 * H / m, b = a + 2 * H / m + 0.25, r = 0.23 + R() * 0.03; K.pole([a, top - r, v], [Math.min(b, H), top - r, v], r, r * 0.92, WET, n); }
    else for (const s of [-1, 1]) for (const v of [-1.3, 1.3]) K.pole([s * H, top - 0.24, v], [s * (H - STUB - 0.5 - R() * 2), top - 0.24 - R() * 0.9, v], 0.24, 0.2, WET, n);
    // the piles, with a cap across each pair and a brace
    for (let i = 0; i < piles; i++) {
      const u = -H + 1.4 + (2 * H - 2.8) * i / (piles - 1), cap = top - 0.62, deep = -q.deep - 1.4;
      for (const v of [-1.75, 1.75]) K.pole([u + (R() - 0.5) * 0.2, deep, v * 1.12], [u, whole ? cap : cap + 0.4 - R() * 1.3, v], 0.19, 0.17, WET, n);
      if (whole) { K.pole([u, cap, -2.2], [u, cap, 2.2], 0.17, 0.16, WET, n); if (q.deep > 2.6) K.pole([u, cap - 0.2, -1.8], [u, cap - Math.min(2.2, q.deep * 0.6), 1.85], 0.08, 0.08, WET, 5); }
    }
    if (q.k === "runs") {      // cross logs, and on them two rows of three squared logs, one for each side's tires
      const each = low ? 0.62 : 0.31; for (let u = -H + 0.1; u < H; u += each) K.pole([u, -RUN_DROP - 0.13 + lie(u), -RUN_SIDE - R() * 0.35], [u, -RUN_DROP - 0.13 + lie(u), RUN_SIDE + R() * 0.35], each * 0.47, each * 0.45, R() < 0.3 ? WET : WOOD, low ? 5 : 7);
      const wide = (RUN_OUT - RUN_IN) / 3; for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const v = s * (RUN_IN + wide * (j + 0.5)), cut = (R() - 0.5) * 3; for (const [a, b] of [[-H + 1.3, cut], [cut + 0.03, H - 1.3]]) K.box((a + b) / 2, -0.15, v, b - a, 0.3, wide - 0.02, GREY); for (const e of [-1, 1]) K.box(e * (H - 0.65), -0.23, v, 1.32, 0.3, wide - 0.02, GREY, { roll: -e * 0.123 }); }
    } else {                   // planks across, a log along each edge
      for (let u = -H + 0.13; u < H; u += 0.26) {
        if (!whole && Math.abs(u) < H - STUB) continue; if (q.k === "gaps" && this.w.cross.gap(q, u)) continue;
        const loose = !whole && Math.abs(u) < H - STUB + 0.6, l = DECK_HALF * 2 + (R() - 0.5) * 0.26; K.box(u, -0.045 + lie(u) - (loose ? 0.1 : 0) - R() * 0.012, (R() - 0.5) * 0.08, 0.243, 0.09, loose ? l * 0.7 : l, R() < 0.2 ? WOOD : GREY, { yaw: (R() - 0.5) * (loose ? 0.3 : 0.012), roll: loose ? Math.sign(u) * 0.2 : 0, vary: 0.34 });
      }
      if (whole) for (const v of [-1, 1]) for (let a = -H + 0.2; a < H - 0.5; a += 6) K.pole([a, 0.06 + lie(a), v * (DECK_HALF - 0.12)], [Math.min(a + 5.9, H - 0.2), 0.06 + lie(Math.min(a + 5.9, H - 0.2)), v * (DECK_HALF - 0.12)], KERB_LOG - 0.05, KERB_LOG - 0.06, WOOD, n);
    }
    const m = K.mesh(this.wood); m.position.set(q.x, q.y, q.z); m.rotation.y = -q.rot; return m;
  }

  // ---------------------------------------------------------------- logs across the road
  // A trunk lies along the ground, whatever that does under it, so it is laid once the ground there is loaded.
  _log(f, i) {
    const w = this.w, K = new Kit(i + 40), R = K.R, h = f.p[0], L = f.p[1], T = f.p[2], big = L > 4, sides = this.low ? 6 : big ? 12 : 8, bark = big ? ["#6e5f4e", "#7a6a55", "#5d5345"][i % 3] : R() < 0.4 ? WET : WOOD, P = [];
    const end = big ? L + 1.6 : L, step = big ? 1.4 : L; for (let v = -end; v <= end + 0.01; v += step) { const x = f.x - f.s * v, z = f.z + f.c * v, g = w._bare(x, z); if (g < -1e8) return null; P.push([x, g + 0.01, z]); }
    if (big) { const c = w._bare(f.x, f.z); for (const q of P) q[1] = c + 0.01; }      // a tree that size lies straight: the road is level under it (amazon.py)
    const thin = q => big ? 1 - 0.12 * q / P.length : 1; for (let j = 0; j + 1 < P.length; j++) K.pole(P[j], P[j + 1], T * thin(j), T * thin(j + 1), bark, sides, { flat: h / T, vary: 0.05, ends: big ? j === 0 || j + 2 === P.length : true });
    if (big) {      // the root plate at one end, stubs of branches, and moss where no tires go
      const e = P[0], a = Math.atan2(P[1][2] - e[2], P[1][0] - e[0]); for (let j = 0; j < 9; j++) { const b = j / 9 * TAU, r = 0.75 + R() * 0.7; K.pole(e, [e[0] - Math.cos(a) * 0.3 - Math.sin(a) * Math.cos(b) * r, e[1] + 0.2 + Math.sin(b) * r, e[2] - Math.sin(a) * 0.3 + Math.cos(a) * Math.cos(b) * r], 0.14, 0.03, "#5a4636", 5); }
      for (let j = 0; j + 1 < P.length; j++) if (Math.abs(j - P.length / 2) > 3) K.box(P[j][0], P[j][1] + h * 0.92, P[j][2], 1.2, 0.09, T * 0.8, "#56642f", { yaw: -a, vary: 0.3 });
    }
    return K.mesh(this.wood);
  }

  // ---------------------------------------------------------------- the river
  // Its mapped shores filled in at the water's level: brown as strong tea, with the current's ripples and the sky in it.
  _river() {
    const w = this.w, bump = this.g.view.bump, J = w.meta.jungle, pos = [], idx = [];
    for (const r of J.river) {
      const P = r.map(q => new THREE.Vector2(q[0], q[1])); if (P.length > 1 && P[0].distanceTo(P[P.length - 1]) < 0.1) P.pop();
      const o = pos.length / 3; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P, [])) { const A = P[a], B = P[b], C = P[c], up = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y) > 0; idx.push(o + a, o + (up ? b : c), o + (up ? c : b)); }
      for (const q of P) pos.push(q.x, w.sea, q.y);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const time = this.time = { value: 0 }, m = this.water = this.low ? new THREE.MeshLambertMaterial({ color: "#6a5436" }) : new THREE.MeshStandardMaterial({ color: "#4a3520", roughness: 0.14, metalness: 0, envMapIntensity: 0.8 });
    const see = this.see = { value: new THREE.Vector4(0, 0, 0, 0) };      // (an animal under the water is seen through it, dimly, where it is: x, z, how far round, how clear)
    m.onBeforeCompile = sh => {
      sh.uniforms.uSee = see; if (this.low || !bump) { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec4 uSee; varying vec3 vWp;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= 1.0 - uSee.w * (1.0 - smoothstep(0.3, 1.0, length(vWp.xz - uSee.xy) / uSee.z));"); return; }
      sh.uniforms.uBump = { value: bump }; sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uBump; uniform float uTime; uniform vec4 uSee; varying vec3 vWp;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          { float a = texture2D(uBump, vWp.xz * 0.011 + uTime * vec2(0.0015, 0.0006)).b, b = texture2D(uBump, vWp.xz * 0.05 + uTime * vec2(0.006, 0.002)).a; diffuseColor.rgb *= 0.72 + 0.55 * a + 0.18 * b; diffuseColor.a *= 1.0 - uSee.w * (1.0 - smoothstep(0.3, 1.0, length(vWp.xz - uSee.xy) / max(0.1, uSee.z))); }`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          { float rd = length(vWp - cameraPosition), calm = 1.0 - smoothstep(30.0, 220.0, rd);
            vec2 n = (texture2D(uBump, vWp.xz * 0.035 + uTime * vec2(0.011, 0.005)).ba - 0.5) * 1.3 + (texture2D(uBump, vWp.xz * 0.16 + uTime * vec2(0.02, -0.013)).ba - 0.5) * 0.8 * calm;
            normal = normalize(normal + (viewMatrix * vec4(n.x, 0.0, n.y, 0.0)).xyz * (0.05 + 0.13 * calm)); }`);
    };
    const me = new THREE.Mesh(g, m); me.receiveShadow = true; this.root.add(me); this.mats.push(m);
    // two pink river dolphins that come up beside the ferry
    const K = new Kit(3); K.at(0, 0, 0); const skin = "#d79a98", ring = [[-1.05, 0.03, 0.05], [-0.6, 0.12, 0.14], [0, 0.2, 0.25], [0.55, 0.16, 0.2], [0.8, 0.1, 0.14], [0.88, 0.05, 0.04], [1.25, 0.01, 0.025]];
    for (let i = 0; i + 1 < ring.length; i++) K.pole([ring[i][0], ring[i][1] * 0.4, 0], [ring[i + 1][0], ring[i + 1][1] * 0.4, 0], ring[i][2], ring[i + 1][2], skin, 8, { vary: 0, ends: false });
    K.quad([-0.35, 0.24, 0], [0.15, 0.3, 0], [0.05, 0.42, 0], [-0.3, 0.36, 0], skin, 0); K.quad([-1.0, 0.02, 0], [-1.3, 0.02, -0.3], [-1.18, 0.02, 0], [-1.3, 0.02, 0.3], skin, 0);
    for (const s of [-1, 1]) K.quad([0.4, 0, s * 0.15], [0.2, -0.1, s * 0.5], [0.08, -0.1, s * 0.48], [0.18, 0, s * 0.17], skin, 0);
    this.fish = [0, 1].map(i => { const f = K.mesh(this.steel, false); f.visible = false; f.userData.t = 2 + i * 1.7; this.root.add(f); return f; });
  }
  // Through the water to an animal that is down in it. The spot is where the line of sight to it meets the surface.
  _through(dt) {
    const v = this.g.veh, S = this.see && this.see.value, L = v && v.tracks; if (!S) return; const on = v.rig.beast && L && L.deep > v.rig.roof, k = Math.min(1, dt * 4); S.w += ((on ? 0.62 : 0) - S.w) * k; if (!on && S.w < 0.02) { S.w = 0; if (this.water.transparent) { this.water.transparent = false; this.water.needsUpdate = true; } return; }
    if (!this.water.transparent) { this.water.transparent = true; this.water.needsUpdate = true; } const c = this.g.camera.position, h = this.w.sea, t = c.y > h && v.p[1] < h ? (c.y - h) / (c.y - v.p[1]) : 1; S.x = c.x + (v.p[0] - c.x) * t; S.y = c.z + (v.p[2] - c.z) * t; S.z = v.rig.wb / 2 + v.rig.fo + 2.6;
  }
  // They surface, roll over and go down again, now one and now the other, while the ferry is out on the water.
  _swim(dt) {
    const f = this.w.cross.ferry, out = f.state === "sail" && !still, side = f.w / 2 + 7;
    this.fish.forEach((m, i) => {
      const d = m.userData; d.t += dt; const T = 6.5, k = (d.t % T) / 1.9; if (!out || k > 1) { m.visible = false; d.set = false; return; }
      if (!d.set) { d.set = true; d.u = (i ? 4 : -3) + Math.sin(d.t * 3) * 6; d.v = (i ? 1 : 1.25) * side; d.x = f.x + f.ux * d.u + f.uz * d.v; d.z = f.z + f.uz * d.u - f.ux * d.v; }
      const go = (k - 0.5) * 3.4, dir = f.to ? 1 : -1; m.visible = true; m.position.set(d.x + f.ux * go * dir, f.level - 0.42 + Math.sin(k * Math.PI) * 0.75, d.z + f.uz * go * dir); m.rotation.set(0, Math.atan2(-f.uz * dir, f.ux * dir), Math.cos(k * Math.PI) * 0.75, "YXZ");
    });
  }

  // ---------------------------------------------------------------- the ferry
  // A steel barge with a ramp at each end and a small boat lashed to its side that does the pushing. Drawn along x, deck at 0.
  _ferry() {
    const f = this.w.cross.ferry; if (!f) return; const F = this.boat = new THREE.Group(), K = new Kit(5), L = f.len / 2, W = f.w / 2, low = this.low, draft = f.y - f.level + 0.45, HULL = "#7c2f24", DECK = "#6c6f6b", YEL = "#d9a520", BLUE = "#2f6a8f";
    K.box(0, -0.06, 0, f.len, 0.12, f.w, DECK, { vary: 0 }); K.box(0, -0.1 - draft / 2, 0, f.len - 0.4, draft - 0.05, f.w - 0.3, HULL, { vary: 0 }); K.box(0, -0.24, 0, f.len + 0.04, 0.22, f.w + 0.06, "#3a3c3b", { vary: 0 });
    for (let u = -L + 1.5; u < L; u += 1.5) K.box(u, 0.012, 0, 0.05, 0.024, f.w - 1, "#5b5e5a");      // the deck's welded ribs
    for (const v of [-1.75, 1.75]) K.box(0, 0.016, v, f.len - 1, 0.02, 0.1, YEL); K.box(-L + 0.35, 0.016, 0, 0.3, 0.02, f.w - 0.8, YEL); K.box(L - 0.35, 0.016, 0, 0.3, 0.02, f.w - 0.8, YEL);
    for (const v of [-W + 0.14, W - 0.14]) { for (let u = -L + 0.3; u < L; u += 2.45) K.box(u, 0.45, v, 0.09, 0.9, 0.09, YEL, { vary: 0.08 }); for (const y of [0.45, 0.88]) K.box(0, y, v, f.len - 0.5, 0.07, 0.07, YEL, { vary: 0.05 }); }
    // old tires hung along the hull, bollards, a winch post by each ramp
    for (const v of [-1, 1]) for (let u = -L + 2; u < L; u += low ? 7.5 : 3.6) { const n = low ? 6 : 10; for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU; K.pole([u + Math.cos(a) * 0.36, -0.42 + Math.sin(a) * 0.36, v * (W + 0.13)], [u + Math.cos(b) * 0.36, -0.42 + Math.sin(b) * 0.36, v * (W + 0.13)], 0.12, 0.12, "#1d1d1e", low ? 4 : 6, { ends: false, vary: 0.05 }); } }
    for (const u of [-L + 0.5, L - 0.5]) for (const v of [-3.55, 3.55]) { K.box(u, 1.15, v, 0.2, 2.3, 0.2, YEL, { vary: 0.05 }); K.pole([u, 0.35, v * 1.1], [u, 0.35, v * 1.2], 0.16, 0.16, "#3b3d3d", 8); }
    // the pusher: hull, cabin with a roof on posts, stack, all on the left side
    const S = -W - 1.75, B = "#e4e0d2"; K.box(-0.4, -0.72, S, 8.4, 0.95, 2.6, BLUE, { vary: 0 }); K.box(4.35, -0.62, S, 1.5, 0.75, 1.84, BLUE, { yaw: Math.PI / 4, vary: 0 }); K.box(-0.4, -0.22, S, 8.5, 0.1, 2.72, "#c8472f", { vary: 0 }); K.box(-0.4, -0.18, S, 8.2, 0.06, 2.4, "#8b7355");
    K.box(-0.6, 0.55, S, 3.8, 1.35, 1.95, B, { vary: 0 }); for (const v of [-1, 1]) for (let j = 0; j < 3; j++) K.box(-1.8 + j * 1.2, 0.78, S + v * 0.98, 0.78, 0.56, 0.03, "#22313a", { vary: 0.1 }); K.box(1.32, 0.78, S, 0.03, 0.56, 1.5, "#22313a");
    for (const u of [-4.2, -2.6, 1.3, 2.9]) for (const v of [-1.02, 1.02]) K.pole([u, -0.2, S + v], [u, 1.95, S + v], 0.045, 0.045, B, 5); K.box(-0.6, 2, S, 7.8, 0.09, 2.6, "#c8472f", { vary: 0.05 }); K.box(-0.6, 1.93, S, 7.6, 0.08, 2.44, B, { vary: 0 }); K.pole([-3.3, -0.2, S + 0.5], [-3.3, 2.9, S + 0.5], 0.1, 0.1, "#2b2b2b", 8);
    K.box(-3.4, 0.2, S, 1.1, 0.7, 0.9, "#4c5a48"); for (let j = 0; j < 3; j++) K.pole([2.1 + j * 0.62, -0.16, S - 0.6], [2.1 + j * 0.62, 0.68, S - 0.6], 0.27, 0.27, ["#2f6a8f", "#b0352a", "#4a6b3a"][j], low ? 6 : 10);
    // the hull's flat bow and the lashings
    for (const u of [-3, 3]) K.pole([u, 0.1, -W + 0.2], [u + 0.5, -0.1, S + 1.2], 0.03, 0.03, "#c9b98d", 4);
    F.add(K.mesh(this.steel)); this.stack = new THREE.Vector3(-3.3, 3, S + 0.5);
    // the ramps, hinged at the ends of the deck
    this.ramps = [0, 1].map(e => { const Q = new Kit(6 + e); Q.box(1.55, -0.07, 0, 3.1, 0.12, 6.6, DECK, { vary: 0 }); for (let u = 0.3; u < 3; u += 0.42) Q.box(u, 0.005, 0, 0.07, 0.04, 6.4, "#4d504d"); for (const v of [-3.25, 3.25]) Q.box(1.55, 0.02, v, 3.1, 0.12, 0.1, YEL); for (let u = 0.5; u < 3; u += 0.8) Q.box(u, -0.18, 0, 0.1, 0.14, 6.4, HULL); const m = Q.mesh(this.steel), G = new THREE.Group(); G.add(m); G.position.set(e ? L : -L, 0, 0); G.rotation.y = e ? 0 : Math.PI; F.add(G); m.userData.a = 0; return m; });
    F.rotation.y = -Math.atan2(f.uz, f.ux); this.root.add(F); this._float(0);
  }
  _float(dt) {
    const f = this.w.cross.ferry, F = this.boat; if (!f) return; F.position.set(f.x, f.y, f.z);
    this.ramps.forEach((m, e) => { const want = this.w.cross.gate(e) ? 1.05 : -0.05, a = m.userData.a; m.userData.a = dt && !still ? a + Math.max(-dt * 0.7, Math.min(dt * 0.7, want - a)) : want; m.rotation.z = m.userData.a; });
  }

  // ---------------------------------------------------------------- the village
  // The mapped houses, each from its own outline: planks painted long ago, a tin roof, stilts against the floods, a veranda.
  _village() {
    const w = this.w, K = new Kit(21), low = this.low, H = w.meta.jungle.houses, PAINT = ["#4f9a94", "#c77f6a", "#d8cfa9", "#7fa4b8", "#8d7a62", "#c9a24a", "#9bb27c", "#a89a86", "#b86a5a"], TIN = ["#8f9698", "#9a8f86", "#8a5a40", "#a3a8a6"];
    this.wall = [];
    H.forEach((q, i) => {
      const P = q.p, R = K.R, n = P.length; let a = 0, best = 0; for (let j = 0; j < n; j++) { const b = P[(j + 1) % n], l = Math.hypot(b[0] - P[j][0], b[1] - P[j][1]); if (l > best) { best = l; a = Math.atan2(b[1] - P[j][1], b[0] - P[j][0]); } }
      const c = Math.cos(a), s = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of P) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const L = Math.max(3.6, u1 - u0), W = Math.max(3.2, v1 - v0), um = (u0 + u1) / 2, vm = (v0 + v1) / 2, X = um * c - vm * s, Z = um * s + vm * c, gnd = (u, v) => { const x = X + u * c - v * s, z = Z + u * s + v * c; return w.nearTile(x, z) ? w._bare(x, z) : w.coarse(x, z); };
      let hi = -1e9; for (const u of [-L / 2, 0, L / 2]) for (const v of [-W / 2, 0, W / 2]) hi = Math.max(hi, gnd(u, v)); const y = hi + HOUSE_UP * (0.55 + R() * 0.5), big = L * W > 130, tall = big ? 3 : 2.4, col = PAINT[Math.floor(R() * PAINT.length)], trim = R() < 0.5 ? "#e2ddcc" : "#5d4a38", tin = TIN[Math.floor(R() * TIN.length)];
      // which long side faces the road: the veranda goes there
      const near = w.nearestOnPath(X, Z), rx = w.px[near] - X, rz = w.pz[near] - Z, F = -rx * s + rz * c > 0 ? 1 : -1; K.at(X, y, Z, -a);
      const bay = Math.max(2, Math.round(L / 2.6)); for (let j = 0; j <= bay; j++) for (const v of [-W / 2 + 0.1, W / 2 - 0.1]) { const u = -L / 2 + 0.1 + (L - 0.2) * j / bay; K.pole([u, Math.min(gnd(u, v) - y, 0) - 0.4, v], [u, 0, v], 0.1, 0.09, WET, 5); }
      K.box(0, -0.07, F * 0.75, L + 0.1, 0.14, W + 1.6, WOOD); K.box(0, tall / 2, 0, L, tall, W, col, { vary: 0.1 });
      if (!low) for (const v of [-1, 1]) for (let h = 0.3; h < tall; h += 0.3) K.box(0, h, v * W / 2, L + 0.02, 0.035, 0.035, col, { vary: 0.5 });
      for (const u of [-1, 1]) for (const v of [-1, 1]) K.box(u * L / 2, tall / 2, v * W / 2, 0.1, tall, 0.1, trim, { vary: 0.08 });
      // a door and shuttered windows on the front, windows behind
      const doors = L > 9 ? [-L / 4, L / 4] : [L * 0.12]; for (const d of doors) { K.box(d, 0.98, F * (W / 2 + 0.03), 0.9, 1.96, 0.06, R() < 0.5 ? "#3c2f26" : trim); }
      for (let u = -L / 2 + 1.1; u < L / 2 - 0.7; u += 2.1) for (const v of [F, -F]) { if (v === F && doors.some(d => Math.abs(d - u) < 1.1)) continue; K.box(u, 1.4, v * (W / 2 + 0.02), 0.8, 0.85, 0.05, "#1f1d1b", { vary: 0.1 }); for (const e of [-1, 1]) K.box(u + e * 0.6, 1.4, v * (W / 2 + 0.05), 0.4, 0.9, 0.05, trim, { yaw: e * v * 0.18 }); }
      // the veranda: posts, a rail, steps down
      const G = F * (W / 2 + 1.45); for (let j = 0; j <= bay; j++) { const u = -L / 2 + 0.1 + (L - 0.2) * j / bay; K.box(u, tall / 2 - 0.12, G, 0.09, tall - 0.24, 0.09, trim); K.pole([u, gnd(u, G) - y - 0.4, G], [u, 0, G], 0.09, 0.09, WET, 5); }
      for (const [u0_, u1_] of [[-L / 2 + 0.1, doors[0] - 0.7], [doors[doors.length - 1] + 0.7, L / 2 - 0.1]]) if (u1_ - u0_ > 0.6) for (const h of [0.45, 0.85]) K.box((u0_ + u1_) / 2, h, G, u1_ - u0_, 0.06, 0.05, trim);
      const drop = -(gnd(doors[0], G + F * 0.8) - y), st = Math.max(1, Math.round(drop / 0.24)); for (let j = 0; j < st; j++) K.box(doors[0], -0.05 - (j + 0.5) * drop / st, G + F * (0.2 + j * 0.25), 1.1, 0.05, 0.27, WOOD);
      // the roof: two slopes of tin past the walls, running out over the veranda, and the gable ends
      const e = 0.45, rise = Math.min(1.7, W * 0.26), yr = tall + rise, back = W / 2 + e, front = W / 2 + 1.75, x0 = -L / 2 - e, x1 = L / 2 + e, slope = rise / (W / 2), Q = (v, d) => [yr - slope * Math.abs(v) * (v * F > W / 2 ? 0.86 : 1) + d];
      K.quad([x0, yr + 0.05, 0], [x1, yr + 0.05, 0], [x1, Q(-F * back, 0.05)[0], -F * back], [x0, Q(-F * back, 0.05)[0], -F * back], tin); K.quad([x0, yr + 0.05, 0], [x1, yr + 0.05, 0], [x1, Q(F * front, 0.05)[0], F * front], [x0, Q(F * front, 0.05)[0], F * front], tin);
      if (!low) for (let u = x0 + 0.3; u < x1; u += 0.62) for (const v of [-F * back, F * front]) { const y1 = Q(v, 0.075)[0], y0 = yr + 0.075; K.quad([u, y0, 0], [u + 0.09, y0, 0], [u + 0.09, y1, v], [u, y1, v], R() < 0.12 ? RUST : tin, 0.3); }
      K.box(0, yr + 0.07, 0, L + e * 2, 0.06, 0.3, tin); for (const u of [-L / 2, L / 2]) { K.quad([u, tall, -W / 2], [u, tall, W / 2], [u, yr, 0], [u, yr, 0], col); }
      // solid: posts of the whole outline, a rig's width apart, in the way tree trunks are
      const cu = Math.max(1, Math.round(L / 2.4)), cv = Math.max(1, Math.round((W + 1.5) / 2.4)); for (let j = 0; j <= cu; j++) for (let k = 0; k <= cv; k++) if (j === 0 || k === 0 || j === cu || k === cv) { const u = -L / 2 + 0.6 + (L - 1.2) * j / cu, v = (-W / 2 + 0.6) * F + F * (W + 0.3) * k / cv; this.wall.push([X + u * c - v * s, Z + u * s + v * c, 0.75, y + tall]); }
    });
    K.at(0, 0, 0); this.homes = K.mesh(this.wood); this.root.add(this.homes); for (const q of this.wall) this._solid(...q);
  }

  // ---------------------------------------------------------------- the lorry that stayed
  _truck() {
    const w = this.w; for (const q of w.meta.jungle.props || []) {
      const o = w.pathAt(q.s, {}), x = o.x - o.hz * q.d, z = o.z + o.hx * q.d, K = new Kit(31), low = this.low, CAB = "#b8622e", MUD = "#7a4527", n = low ? 7 : 14;
      const m = new THREE.Group(); m.userData.s = q.s;
      K.box(0, 0.85, 0, 7.6, 0.24, 0.9, "#2d2a27"); K.box(-1.2, 1.12, 0, 5.4, 0.16, 2.4, WOOD); for (const v of [-1.18, 1.18]) for (const y of [1.45, 1.8, 2.15]) K.box(-1.2, y, v, 5.4, 0.26, 0.06, y > 2 ? "#3f6f8c" : WOOD); for (const v of [-1.2, 1.2]) for (let u = -3.8; u < 1.6; u += 1.06) K.box(u, 1.7, v, 0.09, 1.3, 0.09, WET);
      for (const y of [1.45, 1.8, 2.15]) { K.box(1.5, y, 0, 0.06, 0.26, 2.4, WOOD); if (y < 2) K.box(-3.9, y, 0, 0.06, 0.26, 2.4, WOOD); }
      K.box(2.6, 1.75, 0, 1.6, 1.7, 2.2, CAB, { vary: 0 }); K.box(3.85, 1.35, 0, 1.2, 0.95, 1.75, CAB, { vary: 0 }); K.box(4.48, 1.3, 0, 0.08, 0.7, 1.3, "#2a2826"); K.box(4.6, 0.85, 0, 0.16, 0.25, 2.3, "#cfc9ba"); K.box(3.42, 2.12, 0, 0.04, 0.66, 1.9, "#26343c"); for (const v of [-1.11, 1.11]) { K.box(2.72, 2.12, v, 0.9, 0.6, 0.03, "#26343c"); K.box(3.8, 1.02, v * 0.93, 1.35, 0.14, 0.5, CAB, { vary: 0 }); K.pole([4.5, 1.42, v * 0.72], [4.56, 1.42, v * 0.72], 0.13, 0.13, "#e8e2cf", 10); }
      for (const [u, v] of [[3.75, -1], [3.75, 1], [-1.6, -1], [-1.6, 1], [-2.75, -1], [-2.75, 1]]) { K.pole([u, 0.52, v * 0.78], [u, 0.52, v * 1.16], 0.52, 0.52, "#2b2521", n, { vary: 0.1 }); K.pole([u, 0.52, v * 1.1], [u, 0.52, v * 1.18], 0.24, 0.2, MUD, 8); }
      for (let j = 0; j < 7; j++) K.box(-3 + j * 0.62, 1.35 + (j % 2) * 0.2, (j % 3 - 1) * 0.6, 0.6, 0.36, 0.7, ["#b9a77e", "#a8946a"][j % 2], { yaw: j }); m.add(K.mesh(this.steel)); m.position.set(x, w.coarse(x, z) - 0.55, z); m.rotation.set(0.17, -Math.atan2(o.hz, o.hx) + 0.12, -0.05, "YXZ"); this.root.add(m); (this.trucks = this.trucks || []).push({ m, x, z });
      for (const u of [-3, -0.8, 1.4, 3.6]) this._solid(x + o.hx * u, z + o.hz * u, 1.2, m.position.y + 2.4);
    }
  }
  // The highway's own sign at the trailhead: what this road joins.
  _sign() {
    const w = this.w, o = w.pathAt(64, {}), K = new Kit(8), c = document.createElement("canvas"); c.width = 512; c.height = 320; const g = c.getContext("2d");
    g.fillStyle = "#11603c"; g.fillRect(0, 0, 512, 320); g.strokeStyle = "#e9e6da"; g.lineWidth = 9; g.strokeRect(14, 14, 484, 292); g.fillStyle = "#e9e6da"; g.beginPath(); g.moveTo(40, 52); g.lineTo(168, 52); g.lineTo(168, 122); g.quadraticCurveTo(160, 158, 104, 172); g.quadraticCurveTo(48, 158, 40, 122); g.fill(); g.fillStyle = "#161616"; g.textAlign = "center"; g.font = "bold 34px sans-serif"; g.fillText("BR", 104, 90); g.font = "bold 52px sans-serif"; g.fillText("319", 104, 138);
    g.fillStyle = "#e9e6da"; g.textAlign = "left"; g.font = "bold 46px sans-serif"; g.fillText("Rodovia", 200, 92); g.fillText("Manaus–Porto Velho", 40, 226, 432); g.font = "bold 38px sans-serif"; g.fillText("Balsa 1 km", 40, 280); g.fillStyle = "rgba(122,72,40,.34)"; for (let i = 0; i < 90; i++) { const r = rnd(i + 3); g.beginPath(); g.arc(r() * 512, 320 - r() * r() * 190, 2 + r() * 9, 0, TAU); g.fill(); }
    const t = this.signTex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const x = o.x - o.hz * 5.4, z = o.z + o.hx * 5.4, G = new THREE.Group(); for (const v of [-0.75, 0.75]) K.pole([0.08, -0.8, v], [0.08, 2.75, v], 0.06, 0.06, WOOD, 6); K.box(0.03, 2.05, 0, 0.05, 1.5, 2.4, "#8b8d8c"); G.add(K.mesh(this.wood));
    const mat = new THREE.MeshLambertMaterial({ map: t }), b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), mat); b.position.set(-0.002, 2.05, 0); b.rotation.y = -Math.PI / 2; G.add(b); this.mats.push(mat); G.position.set(x, w.coarse(x, z), z); G.rotation.y = -Math.atan2(o.hz, o.hx) - 0.12; this.root.add(G); this.board = { m: G, x, z }; this._solid(x, z, 0.3, G.position.y + 2.8);
  }

  // ---------------------------------------------------------------- the forest roof
  // Trees stand only on the detailed ground either side of the road. Past it, over the water and from the air, the forest is
  // one lumpy roof of leaves on the coarse ground, in squares that come and go with the rig, with its edge along the river.
  _roof() {
    const w = this.w, S = ROOF, [x, , z] = this.g.veh.p, far = this.low ? 800 : ROOF_FAR, L = this.roofs || (this.roofs = new Map()); let best = null, bd = far;
    if (!this.stood) { this.stood = new Set(); for (const p of w.meta.near.packs) for (const t of p.tiles) this.stood.add(t[0] + "," + t[1]); }
    for (const [k, m] of L) { const [i, j] = k.split(",").map(Number); if (Math.hypot((i + 0.5) * S - x, (j + 0.5) * S - z) > far + S) { if (m) { this.root.remove(m); m.geometry.dispose(); } L.delete(k); } }
    for (let j = Math.floor((z - far) / S); j <= Math.floor((z + far) / S); j++) for (let i = Math.floor((x - far) / S); i <= Math.floor((x + far) / S); i++) { const d = Math.hypot((i + 0.5) * S - x, (j + 0.5) * S - z); if (d < bd && !L.has(i + "," + j)) { bd = d; best = [i, j]; } }
    if (best) L.set(best.join(), this._leaves(...best)); return !!best;
  }
  _leaves(ci, cj) {
    const w = this.w, n = this.low ? 20 : 48, D = ROOF / n, N = n + 1, pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), up = new Uint8Array(N * N), idx = [], h2 = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
    const none = (x, z) => this.stood.has(Math.floor(x / w.NS) + "," + Math.floor(z / w.NS));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, a = ci * n + i, b = cj * n + j, x = a * D + (h2(a, b) - 0.5) * D * 0.7, z = b * D + (h2(b, a + 9) - 0.5) * D * 0.7, g = w.coarse(x, z); if (g < -1e8) return null;
      const on = g > w.sea + 0.8 && !none(x, z), r = h2(a * 3 + 1, b * 7), big = h2(Math.floor(a / 3), Math.floor(b / 3)); up[k] = on ? 1 : 0; pos[k * 3] = x; pos[k * 3 + 1] = on ? g + 8.5 + 4.5 * r + (r > 0.93 ? 5 : 0) + 2.5 * big : g - 0.6; pos[k * 3 + 2] = z;
      const t = on ? 0.55 + 0.75 * r : 0.3; col[k * 3] = (0.045 + 0.03 * big) * t; col[k * 3 + 1] = (0.125 + 0.03 * h2(b, a)) * t; col[k * 3 + 2] = 0.03 * t;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; if (up[a] + up[b] + up[c] + up[d] > 0) (i + j) % 2 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
    if (!idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (!this.leaf) {      // crowns, by a picture of light and dark laid over it from above, and on its edges from the side
      this.mats.push(this.leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); const tex = this.g.view.detail;
      this.leaf.onBeforeCompile = sh => { sh.uniforms.uDetail = { value: tex }; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uDetail; varying vec3 vWp;").replace("#include <color_fragment>", `#include <color_fragment>
          { vec2 q = vWp.xz + vWp.y * vec2(0.9, 0.7); vec4 a = texture2D(uDetail, q * 0.013), b = texture2D(uDetail, q * 0.052); float k = smoothstep(0.3, 0.72, a.r * 0.5 + b.g * 0.5); diffuseColor.rgb *= (0.35 + 1.5 * k) * mix(vec3(0.85, 1.0, 0.9), vec3(1.25, 1.05, 0.7), smoothstep(0.45, 0.65, a.a)); }`); };
    }
    const m = new THREE.Mesh(g, this.leaf); this.root.add(m); return m;
  }

  // ---------------------------------------------------------------- what the rig can hit, and what is laid as the ground loads
  _solid(x, z, r, top) { const NS = this.w.NS, k = Math.floor(x / NS) + "," + Math.floor(z / NS); let a = this.solids.get(k); if (!a) this.solids.set(k, a = []); a.push(x, z, r, top); const t = this.w.nearTile(x, z), live = t && this.w.trees.get(t); if (live) live.push(x, z, r, top); }
  // A square of near ground has come up with its trees: the solid things on it stand among their trunks.
  near(tile) { const a = this.solids.get(tile.tx + "," + tile.tz), t = this.w.trees.get(tile); if (a && t) t.push(...a); }
  _lay() {
    const w = this.w, [x, , z] = this.g.veh ? this.g.veh.p : [w.px[0], 0, w.pz[0]];
    w.feats.forEach((f, i) => {
      if (f.t !== "K") return; const d = Math.hypot(f.x - x, f.z - z), m = this.logs.get(i);
      if (!m && d < LOG_NEAR) { const k = this._log(f, i); if (k) { this.logs.set(i, k); this.root.add(k); if (f.p[1] > 4) for (const v of [-1, 1]) this._solid(f.x - f.s * v * (f.p[1] + 0.9), f.z + f.c * v * (f.p[1] + 0.9), 0.4, w.ground(f.x, f.z) + 1.2); } }
      else if (m) m.visible = d < LOG_NEAR + 60;
    });
    for (const q of [...(this.trucks || []), this.board]) if (q && !q.set && w.nearTile(q.x, q.z)) { q.set = true; q.m.position.y = w._bare(q.x, q.z) - (q === this.board ? 0 : 0.42); }
    const h = w.meta.jungle.houses[0]; if (h && !this.homes && Math.hypot(h.p[0][0] - x, h.p[0][1] - z) < VILLAGE_NEAR && w.nearTile(h.p[0][0], h.p[0][1])) this._village();
  }
  update(dt) {
    this.t += dt; if (!still) this.time.value += dt; this._through(dt); if ((this.seek -= dt) <= 0) { this.seek = 0.5; this._lay(); }
    if (this.g.veh && (this.wait = (this.wait || 0) - dt) <= 0) this.wait = this._roof() ? 0.04 : 1;      // one square at a time
    if (this.boat) { this._float(dt); this._swim(dt); }
  }
  dispose() { this.g.scene.remove(this.root); this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.mats) m.dispose(); this.tex.dispose(); this.signTex.dispose(); this.w.cross.onEvent = null; }
}
