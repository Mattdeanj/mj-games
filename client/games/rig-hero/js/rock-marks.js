// Marks a rig leaves on hard ground where its metal touched: pale scraped stone along the way it dragged, with streaks of what
// scraped it (steel off the belly and bumpers, paint off the body), and a bruise where it came down hard. They are thin strips laid
// on the ground, all in one mesh; they stay for the whole drive, the oldest going first once there are MAX of them.
import * as THREE from "../vendor/three.module.min.js";
import { SHADE_GLSL, shadeUniforms } from "./hill-shade.js";
const MAX = 2600, STEP = 0.09, GAP = 1.6, LIFT = 0.012;      // strips kept, m of each, m between two frames past which it is not one scrape, m above the ground
const WIDE = { belly: 0.26, diff: 0.18, rocker: 0.13, bumper: 0.2, body: 0.11, roof: 0.2 };
const STEEL = new THREE.Color("#3a3c40"), A = new THREE.Vector3(), N = new THREE.Vector3(), SIDE = new THREE.Vector3(), OUT = [0, 0, 0];

// The picture: red is scraped stone, green what was left on it. Left half: a scrape, running along v and repeating. Right half: a bruise.
function picture() {
  const n = 256, F = new Float32Array(n * n * 2), d = new Uint8Array(n * n * 4); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // a soft dot: r of scraped stone, g of metal or paint; kept inside its half (x0..x1); round the ends of the strip where `wrap`
  const dot = (cx, cy, w, r, g, x0, x1, wrap) => { for (let y = Math.floor(cy - w); y <= cy + w; y++) for (let x = Math.max(x0, Math.floor(cx - w)); x <= Math.min(x1, cx + w); x++) { const k = 1 - Math.hypot(x - cx, y - cy) / w; if (k <= 0 || !wrap && (y < 3 || y > n - 4)) continue; const o = (((y % n) + n) % n * n + x) * 2; F[o] = Math.max(F[o], r * k); F[o + 1] = Math.max(F[o + 1], g * k); } };
  for (let i = 0; i < 40; i++) {      // scratches: each a line along v that comes and goes a whole number of times, so the strip repeats
    const cx = 14 + (R() + R()) * 0.5 * 100, a = 0.45 + R() * 0.6, k = 1 + Math.floor(R() * 3), ph = R() * 6.28, cut = R() * 1.2 - 0.8, metal = R() < 0.26, w = 1.2 + R() * R() * 3, lean = (R() - 0.5) * 3, p2 = R() * 6.28;
    for (let y = 0; y < n; y++) { const q = Math.sin(y / n * 6.283 * k + ph) - cut; if (q <= 0) continue; const e = Math.min(1, q * 1.6), x = cx + lean * Math.sin(y / n * 6.283 + p2); dot(x, y, w * (0.6 + 0.4 * e), metal ? 0 : a * e * 1.4, metal ? a * e * 0.95 : 0, 3, 124, true); }
  }
  const soft = new Float32Array(33 * 33); for (let i = 0; i < soft.length; i++) soft[i] = R(); for (let i = 0; i < 33; i++) { soft[i * 33 + 32] = soft[i * 33]; soft[32 * 33 + i] = soft[i]; }
  const cloud = (x, y) => { const u = x / 8, v = y / 8, a = u | 0, b = v | 0, f = u - a, g = v - b, o = b * 33 + a; return (soft[o] * (1 - f) + soft[o + 1] * f) * (1 - g) + (soft[o + 33] * (1 - f) + soft[o + 34] * f) * g; };
  for (let y = 0; y < n; y++) for (let x = 4; x < 124; x++) { const e = 1 - Math.pow(Math.abs(x - 64) / 60, 2), o = (y * n + x) * 2; F[o] = Math.max(F[o], 0.62 * e * cloud(x, y)); }      // the powder between them
  // a bruise: powder thickest in the middle, thinning out unevenly, with short strokes through it all one way
  for (let y = 4; y < n - 4; y++) for (let x = 132; x < 252; x++) { const q = Math.hypot((x - 192) / 58, (y - 128) / 120), k = 1 - q - 0.6 * cloud(x - 128, y); if (k > 0) F[(y * n + x) * 2] = Math.min(1, k * 1.5) * (0.55 + 0.45 * cloud(x, 255 - y)); }
  for (let i = 0; i < 46; i++) { const x0 = 192 + (R() + R() - 1) * 46, y0 = 128 + (R() + R() - 1) * 80, a = 1.571 + (R() - 0.5) * 0.7, len = 12 + R() * 40, metal = R() < 0.3, w = 1.2 + R() * 2.2; for (let q = -1; q <= 1; q += 0.04) { const e = 1 - q * q; dot(x0 + Math.cos(a) * len * q, y0 + Math.sin(a) * len * q, w * (0.4 + 0.6 * e), metal ? 0 : 0.9 * e, metal ? 0.6 * e : 0, 131, 252, false); } }
  for (let i = 0; i < n * n; i++) { d[i * 4] = Math.min(1, F[i * 2]) * 255; d[i * 4 + 1] = Math.min(1, F[i * 2 + 1]) * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export class RockMarks {
  constructor(scene, world, rock) {
    this.scene = scene; this.w = world; this.i = 0; this.n = 0; this.from = -1; this.more = 0;
    const g = this.geo = new THREE.BufferGeometry(), at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * 4 * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.pos = at("position", 3); this.nor = at("normal", 3); this.uv = at("uv", 2); this.col = at("color", 4);
    const idx = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    const m = this.mat = new THREE.MeshLambertMaterial({ map: this.tex = picture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    // freshly broken stone is the rock's own colour, much paler, and still its own hue
    const dust = { value: new THREE.Vector3(...(rock || [0.4, 0.38, 0.35]).map(c => Math.min(0.95, c * 1.35) * 0.45 + 0.52)) };
    m.onBeforeCompile = sh => {
      sh.uniforms.uDust = dust; shadeUniforms(sh.uniforms);
      // drawn a hand's breadth nearer than they are: the rock is drawn in flat pieces that stand a little off its true shape
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vMk;").replace("#include <project_vertex>", "#include <project_vertex>\nvMk = position.xz;\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - 0.09 / max(0.6, length(mvPosition.xyz))), 1.0);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uDust; varying vec2 vMk;\n" + SHADE_GLSL)
        .replace("#include <map_fragment>", "vec4 mk = texture2D(map, vMapUv);").replace("#include <color_fragment>", "diffuseColor = vec4(mix(uDust, vColor.rgb, clamp(mk.g * 1.6 / (mk.r + mk.g + 0.02), 0.0, 1.0)) * rhShade(vMk), min(1.0, (mk.r + mk.g) * 1.35) * vColor.a);");
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.visible = false; scene.add(this.mesh);
  }
  // A loose stone does not keep a mark: it may not be there in a minute.
  _loose(x, z) { const w = this.w; if (!w.nLoose) return false; const l = w.rockGrid.get((Math.floor(x / 4) + 32768) * 65536 + Math.floor(z / 4) + 32768); if (l) for (const r of l) if (r.home && Math.hypot(x - r[0], z - r[1]) < r[2]) return true; return false; }
  // One body point (`o`) on the ground at (x, z): pressed with `f` of the rig's weight, met at `v` m/s, on a rig painted `paint`.
  add(o, x, z, f, v, paint) {
    const w = this.w; if (w.waterDepth(x, z, w.height(x, z)) > 0.05 || this._loose(x, z)) { o.mark = null; return; }
    const a = Math.min(0.95, 0.42 + Math.sqrt(f) * 0.6), wide = WIDE[o.kind] || 0.1, c = o.kind === "body" || o.kind === "rocker" || o.kind === "roof" ? paint : STEEL;
    if (v > 0.45) this._bruise(x, z, wide * (0.9 + Math.min(1.4, v * 0.6)), Math.min(0.95, 0.35 + v * 0.3), c);
    const p = o.mark; if (!p) { o.mark = { x, z, t: Math.random(), l: null, dx: 0, dz: 0, at: -1 }; return; }
    let dx = x - p.x, dz = z - p.z; const d = Math.hypot(dx, dz); if (d < STEP) return; dx /= d; dz /= d;
    const turn = p.dx * dx + p.dz * dz; if (d > GAP || p.l && turn < 0.3) { o.mark = { x, z, t: Math.random(), l: null, dx: 0, dz: 0, at: -1 }; return; }      // jumped, or turned on its heel: a new scrape
    // the point it touches at wanders from frame to frame; the strip follows the way it is going on the whole
    if (p.l) { dx = p.dx * 0.6 + dx * 0.4; dz = p.dz * 0.6 + dz * 0.4; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } p.dx = dx; p.dz = dz;
    const k = Math.max(1, Math.round(d / STEP)), sx = p.x, sz = p.z; if (!p.l) { p.l = this._edge(sx, sz, dx, dz, wide * 0.7, 0); p.l.v = p.t; }
    for (let i = 1; i <= k; i++) {
      const l = this._edge(sx + (x - sx) * i / k, sz + (z - sz) * i / k, dx, dz, wide * (0.8 + 0.3 * Math.sin(p.t * 9) * Math.sin(p.t * 23)), 0); l.v = p.t += d / k / 0.9;
      // the end of a scrape always fades to nothing; when it goes on, what was the end is filled in
      if (p.at >= 0) { this._tip(p.at, p.a); p.l.a = p.a; } p.at = this._strip(p.l, l, c); p.a = a; p.l = l;
    }
    p.x = x; p.z = z;
  }
  _tip(i, a) { const C = this.col.array; C[i * 16 + 11] = C[i * 16 + 15] = a; this.col.addUpdateRange(i * 16, 16); this.col.needsUpdate = true; }
  _edge(x, z, dx, dz, wide, a) {
    const w = this.w; w.normal(x, z, OUT, 0.12); N.set(OUT[0], OUT[1], OUT[2]); SIDE.set(-dz, 0, dx); SIDE.addScaledVector(N, -SIDE.dot(N)).normalize();
    const h = wide / 2, y = w.height(x, z) + (w.shown ? w.shown(x, z, w.surface(x, z)) : 0); A.set(x, y, z).addScaledVector(N, LIFT);
    return { a, n: [N.x, N.y, N.z], L: [A.x - SIDE.x * h, A.y - SIDE.y * h, A.z - SIDE.z * h], R: [A.x + SIDE.x * h, A.y + SIDE.y * h, A.z + SIDE.z * h] };
  }
  _strip(a, b, c, u0 = 0.01, u1 = 0.49) {
    const i = this.i * 4, P = this.pos.array, M = this.nor.array, U = this.uv.array, C = this.col.array;
    [[a.L, a, u0], [a.R, a, u1], [b.L, b, u0], [b.R, b, u1]].forEach(([p, e, u], k) => { const o = i + k; P.set(p, o * 3); M.set(e.n, o * 3); U[o * 2] = u; U[o * 2 + 1] = e.v; C[o * 4] = c.r; C[o * 4 + 1] = c.g; C[o * 4 + 2] = c.b; C[o * 4 + 3] = e.a; });
    if (this.from < 0) this.from = this.i; this.more = Math.min(MAX, this.more + 1);
    const was = this.i; this.i = (this.i + 1) % MAX; if (this.n < MAX) this.geo.setDrawRange(0, ++this.n * 6); this.mesh.visible = true; return was;
  }
  _bruise(x, z, r, a, c) { const t = Math.random() * 6.283, dx = Math.cos(t), dz = Math.sin(t), p = this._edge(x - dx * r / 2, z - dz * r / 2, dx, dz, r, a), q = this._edge(x + dx * r / 2, z + dz * r / 2, dx, dz, r, a); p.v = 0.02; q.v = 0.98; this._strip(p, q, c, 0.51, 0.99); }
  // Once a frame: send the graphics card the strips laid since the last one, and only those.
  flush() {
    if (!this.more) return; const a = this.from, b = a + this.more;
    for (const at of [this.pos, this.nor, this.uv, this.col]) { const q = 4 * at.itemSize; at.addUpdateRange(a * q, (Math.min(b, MAX) - a) * q); if (b > MAX) at.addUpdateRange(0, (b - MAX) * q); at.needsUpdate = true; }
    this.from = -1; this.more = 0;
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
