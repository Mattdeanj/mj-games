// A city to drive round: its buildings, kerbs and pavements, street markings, trees, lamps, traffic lights and tram
// rails, drawn from city.json (tools/rig-hero/city.py writes it from OpenStreetMap and Overture Maps), and what makes
// the buildings, trunks and posts solid. The streets themselves are the ground: `world.coarse(x, z)` is the street
// level anywhere in town, the blocks stand a kerb above it, and everything here is set on those heights.
import * as THREE from "../vendor/three.module.min.js";
import { CityMap } from "./city-map.js";

const CELL = 16;                      // m, the grid the solid things are found through
const KEY = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const KERB_Y = 0.15;                  // how high the pavement is drawn above the street
// Wall colours by kind of building (linear): glass tower, office block, brick, car park, house, stone, big hall
const TINT = [
  [[0.16, 0.24, 0.32], [0.10, 0.17, 0.20], [0.22, 0.26, 0.28], [0.06, 0.09, 0.12], [0.20, 0.18, 0.13], [0.12, 0.20, 0.18]],
  [[0.50, 0.47, 0.42], [0.36, 0.34, 0.31], [0.58, 0.52, 0.40], [0.28, 0.26, 0.25], [0.46, 0.36, 0.27], [0.62, 0.60, 0.56]],
  [[0.26, 0.07, 0.05], [0.33, 0.12, 0.07], [0.45, 0.31, 0.18], [0.18, 0.06, 0.05], [0.52, 0.46, 0.36], [0.22, 0.14, 0.10], [0.30, 0.09, 0.06]],
  [[0.46, 0.45, 0.42], [0.36, 0.35, 0.32]],
  [[0.62, 0.59, 0.50], [0.34, 0.40, 0.44], [0.46, 0.36, 0.22], [0.28, 0.11, 0.07], [0.68, 0.66, 0.58], [0.22, 0.28, 0.22], [0.50, 0.50, 0.48]],
  [[0.66, 0.65, 0.61]],
  [[0.40, 0.40, 0.38], [0.30, 0.33, 0.36], [0.50, 0.45, 0.36]]
];
const ROOF = [[0.20, 0.20, 0.21], [0.30, 0.30, 0.29], [0.14, 0.14, 0.15], [0.36, 0.34, 0.31]];
const SHINGLE = [[0.11, 0.10, 0.10], [0.17, 0.13, 0.10], [0.20, 0.20, 0.21], [0.24, 0.12, 0.09]];
const STYLE_ROOF = 7;

// Triangles gathered for one mesh.
class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.s = []; }
  // one triangle, turned to face `want` (wx, wy, wz)
  tri(a, b, c, col, st, seed, win, ua, ub, uc, wx, wy, wz) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    if (nx * wx + ny * wy + nz * wz < 0) { const t = b; b = c; c = t; const tu = ub; ub = uc; uc = tu; nx = -nx; ny = -ny; nz = -nz; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); this.s.push(st, seed, win); }
    this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  quad(a, b, c, d, col, st, seed, win, ua, ub, uc, ud, wx, wy, wz) { this.tri(a, b, c, col, st, seed, win, ua, ub, uc, wx, wy, wz); this.tri(a, c, d, col, st, seed, win, ua, uc, ud, wx, wy, wz); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute("aUv", new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute("aSt", new THREE.BufferAttribute(new Float32Array(this.s), 3)); g.computeBoundingSphere(); return g;
  }
}

// Walls whose windows are worked out in the shader from metres along the wall and up it, so they stay sharp near
// and settle to an even tone far off. aSt: kind of building, a number of its own, 1 where windows belong.
function facadeMaterial(night) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  m.userData.night = { value: night };
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aUv;\nattribute vec3 aSt;\nvarying vec2 vFuv;\nvarying vec3 vSt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFuv = aUv; vSt = aSt;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFuv;\nvarying vec3 vSt;\nuniform float uNight;\nfloat cWin = 0.0, cLit = 0.0;")
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        float st = floor(vSt.x + 0.5);
        float grain = fract(sin(dot(mod(floor(vFuv * vec2(1.6, 4.0)), 97.0), vec2(12.9898, 78.233))) * 43758.5453);
        if (st < 6.5) {
          vec2 cell = st < 0.5 ? vec2(1.7, 3.9) : st < 1.5 ? vec2(3.2, 3.7) : st < 2.5 ? vec2(2.9, 3.8) : st < 3.5 ? vec2(8.0, 3.1) : st < 4.5 ? vec2(3.6, 2.9) : st < 5.5 ? vec2(4.4, 5.6) : vec2(11.0, 6.5);
          vec2 lo = st < 0.5 ? vec2(0.03, 0.24) : st < 1.5 ? vec2(0.16, 0.30) : st < 2.5 ? vec2(0.26, 0.26) : st < 3.5 ? vec2(0.0, 0.40) : st < 4.5 ? vec2(0.32, 0.34) : st < 5.5 ? vec2(0.36, 0.16) : vec2(0.08, 0.58);
          vec2 hi = st < 0.5 ? vec2(0.97, 1.0) : st < 1.5 ? vec2(0.84, 0.82) : st < 2.5 ? vec2(0.74, 0.80) : st < 3.5 ? vec2(1.0, 0.94) : st < 4.5 ? vec2(0.68, 0.76) : st < 5.5 ? vec2(0.64, 0.84) : vec2(0.92, 0.86);
          // shop fronts at street level on the brick and office blocks
          if (st > 0.5 && st < 2.5 && vFuv.y < cell.y) { lo = vec2(0.07, 0.10); hi = vec2(0.93, 0.78); }
          vec2 g = vFuv / cell, id = floor(g), f = fract(g), fw = fwidth(g) * 0.75 + 1e-4;
          vec2 a = smoothstep(lo - fw, lo + fw, f) * (1.0 - smoothstep(hi - fw, hi + fw, f));
          float w = mix(a.x * a.y, (hi.x - lo.x) * (hi.y - lo.y), clamp(max(fw.x, fw.y) * 2.2 - 0.25, 0.0, 1.0));
          w *= step(0.0, vFuv.y) * vSt.z;
          float rnd = fract(sin(dot(mod(id, 61.0) + floor(vSt.y + 0.5) * 0.37, vec2(12.9898, 78.233))) * 43758.5453);
          bool park = st > 2.5 && st < 3.5;
          vec3 glass = park ? vec3(0.012) : mix(vec3(0.02, 0.03, 0.045), vec3(0.10, 0.15, 0.20), rnd * rnd);
          vec3 wall = diffuseColor.rgb * (0.92 + 0.16 * grain);
          if (st < 0.5) { glass = mix(glass, diffuseColor.rgb, 0.6); wall = diffuseColor.rgb * 0.3; }
          // courses of brick or stone, and a band at each floor on the plain blocks
          if (st > 1.5 && st < 2.5) wall *= 0.9 + 0.1 * step(0.12, fract(vFuv.y / 0.3));
          if (st > 4.5 && st < 5.5) wall *= 0.93 + 0.07 * step(0.06, fract(vFuv.y / 1.4));
          diffuseColor.rgb = mix(wall, glass, w);
          cWin = park ? 0.0 : w; cLit = park ? 0.0 : w * step(0.7, rnd);
        } else diffuseColor.rgb *= 0.9 + 0.2 * grain;
      }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, cWin);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.55, cWin);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.8, 0.5) * cLit * uNight * 0.9;");
  };
  return m;
}

function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

// A line on the map with distances along it.
class Line {
  constructor(flat, k = 0.1) {
    const n = flat.length / 2; this.x = new Float32Array(n); this.z = new Float32Array(n); this.s = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = flat[i * 2] * k; this.z[i] = flat[i * 2 + 1] * k; if (i) this.s[i] = this.s[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]); }
    this.len = this.s[n - 1]; this.i = 0;
  }
  // point at s, pushed `off` to the right of the way the line runs
  at(s, off, out) {
    const n = this.x.length; let i = this.i; if (i > n - 2) i = n - 2;
    while (i < n - 2 && this.s[i + 1] < s) i++; while (i > 0 && this.s[i] > s) i--; this.i = i;
    const d = Math.max(this.s[i + 1] - this.s[i], 1e-6), u = (s - this.s[i]) / d, tx = (this.x[i + 1] - this.x[i]) / d, tz = (this.z[i + 1] - this.z[i]) / d;
    out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * u - tz * off; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * u + tx * off; out.tx = tx; out.tz = tz; return out;
  }
}

export class City {
  static async read(read, meta) { return JSON.parse(new TextDecoder().decode(await read(meta.city.file))); }

  constructor(scene, world, data, quality, sky) {
    this.world = world; this.data = data; this.t = 0; this.seek = 0; this.seen = new Set(); this.told = false;
    const g = this.group = new THREE.Group(); scene.add(g);
    this.low = quality === "low"; this.mats = []; this.texs = [];
    this.grid = new Map();            // cell -> { seg: [ax, az, bx, bz, nx, nz, top, ...], dot: [x, z, r, top, ...] }
    const el = sky && sky.S ? sky.S.sunEl : 30; this.night = Math.max(0, Math.min(1, (9 - el) / 6));
    const Y = this.Y = (x, z) => world.coarse(x, z);
    this._buildings(); this._walls(); this._walks(); this._paint(); this._trees(); this._posts(); this._gate(); this._guide();
  }

  _cell(cx, cz) { const k = KEY(cx, cz); let c = this.grid.get(k); if (!c) this.grid.set(k, c = { seg: [], dot: [] }); return c; }
  _dot(x, z, r, top) { this._cell(Math.floor(x / CELL), Math.floor(z / CELL)).dot.push(x, z, r, top); }
  _seg(ax, az, bx, bz, nx, nz, top) {
    const P = 3;
    for (let cz = Math.floor((Math.min(az, bz) - P) / CELL); cz <= Math.floor((Math.max(az, bz) + P) / CELL); cz++) for (let cx = Math.floor((Math.min(ax, bx) - P) / CELL); cx <= Math.floor((Math.max(ax, bx) + P) / CELL); cx++) this._cell(cx, cz).seg.push(ax, az, bx, bz, nx, nz, top);
  }
  _add(geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); return m; }

  // ---------------------------------------------------------------- buildings
  _buildings() {
    const Y = this.Y, chunks = new Map(), mat = this.wall = facadeMaterial(this.night); this.mats.push(mat);
    let apex = null;
    for (const b of this.data.buildings) {
      const n = b.p.length / 2, X = new Float64Array(n), Z = new Float64Array(n); let area = 0, cx = 0, cz = 0, g0 = Infinity, g1 = -Infinity;
      for (let i = 0; i < n; i++) { X[i] = b.p[i * 2] / 10; Z[i] = b.p[i * 2 + 1] / 10; cx += X[i]; cz += Z[i]; const y = Y(X[i], Z[i]); if (y < g0) g0 = y; if (y > g1) g1 = y; }
      cx /= n; cz /= n;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += X[i] * Z[j] - X[j] * Z[i]; }
      const sign = area < 0 ? 1 : -1;       // which way the outside lies as the outline is walked
      const key = KEY(Math.floor(cx / 256), Math.floor(cz / 256)); let B = chunks.get(key); if (!B) chunks.set(key, B = new Buf());
      const st = b.s, tints = TINT[st] || TINT[1], col = tints[b.c % tints.length], seed = b.c;
      const rh = b.rh || 0, base = b.m ? g1 + b.m : g0 - 0.6, top = g1 + b.h, eave = top - rh;
      const solid = !b.m || b.m < 2.5, blank = st === 6 && b.c % 3 === 0 ? 0 : 1;
      let u = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = X[j] - X[i], dz = Z[j] - Z[i], l = Math.hypot(dx, dz); if (l < 0.05) continue;
        const nx = -dz / l * sign, nz = dx / l * sign;
        B.quad([X[i], base, Z[i]], [X[j], base, Z[j]], [X[j], eave, Z[j]], [X[i], eave, Z[i]], col, st, seed, l > 2.2 ? blank : 0,
          [u, base - g1], [u + l, base - g1], [u + l, eave - g1], [u, eave - g1], nx, 0, nz);
        if (solid) this._seg(X[i], Z[i], X[j], Z[j], nx, nz, top);
        u += l;
      }
      // the roof
      const shape = b.r, house = st === 4, rc = shape === "dome" || shape === "onion" ? [0.34, 0.37, 0.39] : st === 5 && shape ? col : house ? SHINGLE[b.c % 4] : ROOF[b.c % 4];
      const uv = [0, 0], P = i => [X[i], eave, Z[i]];
      if (shape === "pyramidal" || shape === "cone") {
        const a = [cx, top, cz]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.tri(P(i), P(j), a, rc, STYLE_ROOF, seed, 0, uv, uv, uv, (X[i] + X[j]) / 2 - cx, 1, (Z[i] + Z[j]) / 2 - cz); }
        if (b.k === "temple" && (!apex || top > apex[1])) apex = a;
      } else if (shape === "dome" || shape === "onion") {
        const K = 6; let prev = null;
        for (let k = 0; k <= K; k++) {
          const a = k / K * Math.PI / 2, sc = Math.cos(a) * (shape === "onion" ? 1 + 0.35 * Math.sin(a * 2) : 1), y = eave + Math.sin(a) * rh, ring = [];
          for (let i = 0; i < n; i++) ring.push([cx + (X[i] - cx) * sc, y, cz + (Z[i] - cz) * sc]);
          if (prev) for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(prev[i], prev[j], ring[j], ring[i], rc, STYLE_ROOF, seed, 0, uv, uv, uv, uv, X[i] + X[j] - 2 * cx, 0.6 + k, Z[i] + Z[j] - 2 * cz); }
          prev = ring;
        }
      } else if (shape === "gabled" || shape === "hipped") {
        // a ridge along the long way of the building; every corner runs up to it
        let ax = 1, az = 0, best = 0;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = X[j] - X[i], dz = Z[j] - Z[i], l = Math.hypot(dx, dz); if (l > best) { best = l; ax = dx / l; az = dz / l; } }
        let lo = Infinity, hi = -Infinity, wd = 0; const pr = i => (X[i] - cx) * ax + (Z[i] - cz) * az;
        for (let i = 0; i < n; i++) { const q = pr(i); if (q < lo) lo = q; if (q > hi) hi = q; wd = Math.max(wd, Math.abs(-(X[i] - cx) * az + (Z[i] - cz) * ax)); }
        const inset = shape === "hipped" ? Math.min(wd, (hi - lo) * 0.4) : 0, R = i => { const q = Math.max(lo + inset, Math.min(hi - inset, pr(i))); return [cx + ax * q, top, cz + az * q]; };
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, mx = (X[i] + X[j]) / 2 - cx, mz = (Z[i] + Z[j]) / 2 - cz; B.quad(P(i), P(j), R(j), R(i), rc, STYLE_ROOF, seed, 0, uv, uv, uv, uv, mx, 0.4, mz); }
      } else {
        const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(X[i], Z[i]));
        for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) B.tri([X[f[0]], top, Z[f[0]]], [X[f[1]], top, Z[f[1]]], [X[f[2]], top, Z[f[2]]], rc, STYLE_ROOF, seed, 0, uv, uv, uv, 0, 1, 0);
      }
    }
    for (const B of chunks.values()) if (B.p.length) this._add(B.geometry(), mat);
    // the gilded figure on the temple's tallest spire
    if (apex) {
      const gold = new THREE.MeshStandardMaterial({ color: 0xd9a520, metalness: 1, roughness: 0.28 }); this.mats.push(gold);
      const f = new THREE.Group(); f.position.set(apex[0], apex[1], apex[2]);
      const part = (geo, x, y, z, rz) => { const m = new THREE.Mesh(geo, gold); m.position.set(x, y, z); if (rz) m.rotation.z = rz; f.add(m); };
      part(new THREE.SphereGeometry(0.55, 12, 8), 0, 0.4, 0); part(new THREE.CylinderGeometry(0.24, 0.42, 2.5, 8), 0, 2.1, 0); part(new THREE.SphereGeometry(0.3, 10, 8), 0, 3.6, 0);
      part(new THREE.CylinderGeometry(0.04, 0.12, 1.7, 6), 0.95, 3.55, 0, -Math.PI / 2 + 0.15);
      this.group.add(f);
    }
  }

  // ---------------------------------------------------------------- garden walls (the wall round Temple Square)
  _walls() {
    const Y = this.Y, B = new Buf(), col = [0.6, 0.58, 0.53], T = 0.25;
    for (const w of this.data.walls || []) {
      const h = w.h, p = w.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i] / 10, az = p[i + 1] / 10, bx = p[i + 2] / 10, bz = p[i + 3] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 0.2) continue;
        const nx = -(bz - az) / l * T, nz = (bx - ax) / l * T, y0 = Math.min(Y(ax, az), Y(bx, bz)) - 0.4, y1 = Math.max(Y(ax, az), Y(bx, bz)) + h;
        for (const sd of [-1, 1]) {
          const a = [ax + nx * sd, y0, az + nz * sd], b = [bx + nx * sd, y0, bz + nz * sd], c = [bx + nx * sd, y1, bz + nz * sd], d = [ax + nx * sd, y1, az + nz * sd];
          B.quad(a, b, c, d, col, 5, 3, 0, [0, 0], [l, 0], [l, h], [0, h], nx * sd, 0, nz * sd);
          if (sd > 0) this._seg(a[0], a[2], b[0], b[2], nx / T, nz / T, y1); else this._seg(b[0], b[2], a[0], a[2], -nx / T, -nz / T, y1);
        }
        B.quad([ax - nx, y1, az - nz], [bx - nx, y1, bz - nz], [bx + nx, y1, bz + nz], [ax + nx, y1, az + nz], col, STYLE_ROOF, 3, 0, [0, 0], [0, 0], [0, 0], [0, 0], 0, 1, 0);
        for (const e of [[ax, az, -1], [bx, bz, 1]]) B.quad([e[0] - nx, y0, e[1] - nz], [e[0] + nx, y0, e[1] + nz], [e[0] + nx, y1, e[1] + nz], [e[0] - nx, y1, e[1] - nz], col, 5, 3, 0, [0, 0], [0.5, 0], [0.5, h], [0, h], (bx - ax) * e[2], 0, (bz - az) * e[2]);
      }
    }
    if (B.p.length) this._add(B.geometry(), this.wall);
  }

  // ---------------------------------------------------------------- pavements and kerbs
  _walks() {
    const Y = this.Y, tex = canvasTex(256, 256, x => {
      x.fillStyle = "#b4b1a8"; x.fillRect(0, 0, 256, 256); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 2600; i++) { const v = 150 + R() * 50 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 6) + ",.5)"; x.fillRect(R() * 256, R() * 256, 1 + R() * 2, 1 + R() * 2); }
      x.strokeStyle = "rgba(70,68,62,.55)"; x.lineWidth = 2; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 256); x.moveTo(0, i * 128); x.lineTo(256, i * 128); x.stroke(); }
    });
    this.texs.push(tex);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.mats.push(mat);
    const kerb = new THREE.MeshStandardMaterial({ color: 0x8f8d86, roughness: 0.85 }); this.mats.push(kerb);
    const chunks = new Map(), bucket = (x, z) => { const k = KEY(Math.floor(x / 512), Math.floor(z / 512)); let c = chunks.get(k); if (!c) chunks.set(k, c = { p: [], u: [], kp: [] }); return c; };
    for (const w of this.data.walks) {
      const ring = f => { const a = []; for (let i = 0; i < f.length; i += 2) a.push(new THREE.Vector2(f[i] / 10, f[i + 1] / 10)); return a; };
      const o = ring(w.o), holes = w.h.map(ring), all = o.concat(...holes), c = bucket(o[0].x, o[0].y);
      for (const f of THREE.ShapeUtils.triangulateShape(o, holes)) {
        // wound to face up
        const a = all[f[0]], b = all[f[1]], d = all[f[2]], up = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) < 0;
        for (const v of up ? [a, b, d] : [a, d, b]) { c.p.push(v.x, Y(v.x, v.y) + KERB_Y, v.y); c.u.push(v.x / 3, v.y / 3); }
      }
      // the kerb's face, all the way round the outside
      for (let i = 0; i < o.length; i++) {
        const a = o[i], b = o[(i + 1) % o.length], ya = Y(a.x, a.y), yb = Y(b.x, b.y);
        c.kp.push(a.x, ya - 0.05, a.y, b.x, yb - 0.05, b.y, b.x, yb + KERB_Y, b.y, a.x, ya - 0.05, a.y, b.x, yb + KERB_Y, b.y, a.x, ya + KERB_Y, a.y);
      }
    }
    for (const c of chunks.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.p), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(c.u), 2)); g.computeVertexNormals();
      this._add(g, mat, false);
      const k = new THREE.BufferGeometry(); k.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.kp), 3)); k.computeVertexNormals();
      const m = this._add(k, kerb, false); m.material.side = THREE.DoubleSide;
    }
  }

  // ---------------------------------------------------------------- what is painted on the streets, and the rails
  _paint() {
    const Y = this.Y, chunks = new Map(), o = {}, q = {};
    const WHITE = [0.82, 0.82, 0.78], YELLOW = [0.85, 0.6, 0.06], STEEL = [0.5, 0.5, 0.52], BED = [0.2, 0.2, 0.2];
    const quad = (a, b, c, d, col, dy) => {
      const k = KEY(Math.floor(a.x / 512), Math.floor(a.z / 512)); let B = chunks.get(k); if (!B) chunks.set(k, B = { p: [], c: [] });
      for (const v of [a, b, c, a, c, d]) { B.p.push(v.x, Y(v.x, v.z) + dy, v.z); B.c.push(col[0], col[1], col[2]); }
    };
    // a band along a line from s0 to s1, `hw` either side of `off`
    const band = (L, s0, s1, off, hw, col, dy = 0.035, step = 7) => {
      if (s1 - s0 < 0.2) return;
      const n = Math.max(1, Math.ceil((s1 - s0) / step)); let pl = null, pr = null;
      for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n; L.at(s, off - hw, o); L.at(s, off + hw, q);
        const l = { x: o.x, z: o.z }, r = { x: q.x, z: q.z };
        if (pl) quad(pl, l, r, pr, col, dy);
        pl = l; pr = r;
      }
    };
    const dashes = (L, s0, s1, off, col) => { for (let s = s0; s + 3 < s1; s += 12) band(L, s, s + 3, off, 0.07, col); };
    for (const st of this.data.streets) {
      const L = new Line(st.p), w = st.w, a = Math.min(st.a, L.len * 0.45), b = Math.min(st.b, L.len * 0.45), run = L.len - a - b;
      if (run < 6 || w < 7.5) continue;
      const m0 = a + (st.a ? 5.2 : 0), m1 = L.len - b - (st.b ? 5.2 : 0);
      // crossings: bars across the mouth of the street, and the line to stop at on the side that drives up to it
      if (st.a && run > 16) { for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 1.3) band(L, a, a + 3, x, 0.3, WHITE); if (!st.o) band(L, a + 4, a + 4.4, -w / 4, w / 4 - 0.3, WHITE); }
      if (st.b && run > 16) { for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 1.3) band(L, L.len - b - 3, L.len - b, x, 0.3, WHITE); band(L, L.len - b - 4.4, L.len - b - 4, st.o ? 0 : w / 4, st.o ? w / 2 - 0.4 : w / 4 - 0.3, WHITE); }
      if (m1 - m0 < 6) continue;
      const park = w >= 15 ? 2.4 : 0, lw = Math.max(2.8, Math.min(3.6, (w - park * 2) / Math.max(1, st.l)));
      if (st.o) { for (let k = 1; k < st.l; k++) dashes(L, m0, m1, (k - st.l / 2) * lw, WHITE); }
      else {
        band(L, m0, m1, -0.14, 0.06, YELLOW); band(L, m0, m1, 0.14, 0.06, YELLOW);
        for (let k = 1; k < Math.floor(st.l / 2); k++) { dashes(L, m0, m1, k * lw, WHITE); dashes(L, m0, m1, -k * lw, WHITE); }
      }
      if (park) { band(L, m0, m1, w / 2 - park, 0.05, WHITE); band(L, m0, m1, -w / 2 + park, 0.05, WHITE); }
    }
    for (const r of this.data.rails) {
      const L = new Line(r); if (L.len < 4) continue;
      band(L, 0, L.len, 0, 1.25, BED, 0.02); band(L, 0, L.len, -0.72, 0.045, STEEL, 0.045); band(L, 0, L.len, 0.72, 0.045, STEEL, 0.045);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }); this.mats.push(mat);
    for (const B of chunks.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(B.p), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(B.c), 3));
      const nrm = new Float32Array(B.p.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      this._add(g, mat, false);
    }
  }

  // ---------------------------------------------------------------- street trees
  _trees() {
    const Y = this.Y, T = this.data.trees, cells = new Map();
    for (let i = 0; i < T.length; i += 2) { const x = T[i] / 10, z = T[i + 1] / 10, k = KEY(Math.floor(x / 512), Math.floor(z / 512)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(x, z); }
    const crown = new THREE.IcosahedronGeometry(1, this.low ? 0 : 1); { const p = crown.attributes.position; for (let i = 0; i < p.count; i++) { const h = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7) * 43758.5; const k = 0.86 + 0.28 * (h - Math.floor(h)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } crown.computeVertexNormals(); }
    const trunk = new THREE.CylinderGeometry(0.12, 0.19, 1, 6); trunk.translate(0, 0.5, 0);
    const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), bark = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }); this.mats.push(leaf, bark);
    this.geos = [crown, trunk];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), C = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    for (const c of cells.values()) {
      const n = c.length / 2, a = new THREE.InstancedMesh(crown, leaf, n), b = new THREE.InstancedMesh(trunk, bark, n);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) {
        const x = c[i * 2], z = c[i * 2 + 1], h1 = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, r1 = h1 - Math.floor(h1), h2 = Math.sin(x * 39.34 + z * 11.13) * 24634.63, r2 = h2 - Math.floor(h2);
        const y = Y(x, z) + 0.08, H = 5.5 + 5 * r1, cr = 1.5 + 1.5 * r2, th = H - cr * 1.25;
        Q.setFromAxisAngle(up, r1 * 6.28); M.compose(Pv.set(x, y + th + cr * 0.8, z), Q, S.set(cr, cr * 1.05, cr)); a.setMatrixAt(i, M);
        M.compose(Pv.set(x, y - 0.2, z), Q, S.set(1 + r2, th + cr * 0.6, 1 + r2)); b.setMatrixAt(i, M);
        a.setColorAt(i, C.setRGB(0.05 + 0.04 * r2, 0.13 + 0.07 * r1, 0.03 + 0.02 * r2));
        this._dot(x, z, 0.24, y + 3);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y + H);
      }
      const sph = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 5);
      for (const m of [a, b]) { m.boundingSphere = sph; m.castShadow = !this.low; m.receiveShadow = false; this.group.add(m); }
    }
  }

  // ---------------------------------------------------------------- lamps and traffic lights
  _posts() {
    const Y = this.Y, D = this.data, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const dark = new THREE.MeshStandardMaterial({ color: 0x16201c, roughness: 0.6, metalness: 0.4 }); this.mats.push(dark);
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; this.group.add(m); this.geos.push(geo); return m; };
    { const n = D.lamps.length / 2, pole = new THREE.CylinderGeometry(0.06, 0.1, 4.3, 6); pole.translate(0, 2.15, 0);
      const globe = new THREE.MeshBasicMaterial({ color: this.night > 0.5 ? 0xfff2cc : 0xe9e6da }); this.mats.push(globe);
      const a = inst(pole, dark, n), b = inst(new THREE.SphereGeometry(0.27, 10, 8), globe, n);
      for (let i = 0; i < n; i++) { const x = D.lamps[i * 2] / 10, z = D.lamps[i * 2 + 1] / 10, y = Y(x, z) + KERB_Y; M.makeTranslation(x, y, z); a.setMatrixAt(i, M); M.makeTranslation(x, y + 4.5, z); b.setMatrixAt(i, M); this._dot(x, z, 0.14, y + 4.6); } }
    // traffic lights: a mast on the kerb, an arm out over the street, a head on the end of it
    { const n = D.signals.length / 4, H = 6.3;
      const pole = new THREE.CylinderGeometry(0.1, 0.15, H + 0.3, 6); pole.translate(0, (H + 0.3) / 2, 0);
      const arm = new THREE.BoxGeometry(1, 0.13, 0.13); arm.translate(0.5, 0, 0);
      const a = inst(pole, dark, n), b = inst(arm, dark, n), c = inst(new THREE.BoxGeometry(0.36, 1.1, 0.34), dark, n);
      const lamp = new THREE.SphereGeometry(0.115, 8, 6);
      // two sets, so the cross street's lights run opposite
      this.lights = [0, 1].map(() => [0xff2a1c, 0xffb21c, 0x2ee06a].map(col => { const m = new THREE.MeshBasicMaterial({ color: col }); m.userData.on = new THREE.Color(col); m.userData.off = new THREE.Color(col).multiplyScalar(0.13); this.mats.push(m); return m; }));
      const sets = [[], []];
      for (let i = 0; i < n; i++) {
        const px = D.signals[i * 4] / 10, pz = D.signals[i * 4 + 1] / 10, hx = D.signals[i * 4 + 2] / 10, hz = D.signals[i * 4 + 3] / 10, y = Y(px, pz) + KERB_Y;
        const dx = hx - px, dz = hz - pz, l = Math.hypot(dx, dz), ang = Math.atan2(-dz, dx);
        M.makeTranslation(px, y, pz); a.setMatrixAt(i, M);
        Q.setFromAxisAngle(up, ang); M.compose(Pv.set(px, y + H, pz), Q, S.set(l + 0.2, 1, 1)); b.setMatrixAt(i, M);
        M.compose(Pv.set(hx, y + H - 0.62, hz), Q, S.set(1, 1, 1)); c.setMatrixAt(i, M);
        sets[Math.abs(dx) > Math.abs(dz) ? 0 : 1].push([hx, y + H - 0.62, hz, -dz / l, dx / l]);
        this._dot(px, pz, 0.17, y + H);
      }
      sets.forEach((list, g) => { for (let k = 0; k < 3; k++) { const m = inst(lamp, this.lights[g][k], list.length * 2); list.forEach((q, i) => { for (const sd of [-1, 1]) { M.makeTranslation(q[0] + q[3] * 0.19 * sd, q[1] + (1 - k) * 0.34, q[2] + q[4] * 0.19 * sd); m.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), M); } }); } });
      this._lights(); }
  }
  _lights() {
    if (!this.lights) return;
    this.lights.forEach((set, g) => { const t = (this.t + g * 11) % 22, on = t < 9 ? 2 : t < 11 ? 1 : 0; set.forEach((m, k) => m.color.copy(k === on ? m.userData.on : m.userData.off)); });
  }

  // ---------------------------------------------------------------- Eagle Gate: four arms over State Street, an eagle on top
  _gate() {
    const s = this.data.sights.find(q => q[0] === "Eagle Gate"); if (!s) return;
    // the street it spans: the nearest one, and any carriageway running beside it (State Street is mapped as two)
    const near = [];
    for (const st of this.data.streets) { if (st.w <= 9) continue; let hit = null;
      for (let i = 0; i + 3 < st.p.length; i += 2) {
        const ax = st.p[i] / 10, az = st.p[i + 1] / 10, bx = st.p[i + 2] / 10, bz = st.p[i + 3] / 10, l = Math.hypot(bx - ax, bz - az) || 1;
        const t = Math.max(0, Math.min(1, ((s[1] - ax) * (bx - ax) + (s[2] - az) * (bz - az)) / (l * l))), qx = ax + (bx - ax) * t, qz = az + (bz - az) * t, d = Math.hypot(qx - s[1], qz - s[2]);
        if (d < 32 && (!hit || d < hit.d)) hit = { d, x: qx, z: qz, tx: (bx - ax) / l, tz: (bz - az) / l, w: st.w };
      }
      if (hit) near.push(hit); }
    near.sort((a, b) => a.d - b.d); const best = near[0]; if (!best) return;
    // how far the kerbs are to either side, across the way the street runs
    let lo = Infinity, hi = -Infinity;
    for (const q of near) { if (Math.abs(q.tx * best.tx + q.tz * best.tz) < 0.9) continue; const o = -(q.x - s[1]) * best.tz + (q.z - s[2]) * best.tx; lo = Math.min(lo, o - q.w / 2); hi = Math.max(hi, o + q.w / 2); }
    const mid = (lo + hi) / 2, span = (hi - lo) / 2 + 1.6, deep = 4.5, gx = s[1] - best.tz * mid, gz = s[2] + best.tx * mid;
    const y0 = this.Y(gx, gz), g = new THREE.Group(); g.position.set(gx, y0, gz); g.rotation.y = Math.atan2(-best.tx, -best.tz);
    const bronze = new THREE.MeshStandardMaterial({ color: 0x6b4a1e, metalness: 0.75, roughness: 0.42 }), stone = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 }); this.mats.push(bronze, stone);
    const c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * span, z = sz * deep, pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5, 1.5), stone); pier.position.set(x, 2.5, z); pier.castShadow = true; g.add(pier);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 5, z), new THREE.Vector3(x * 0.5, 13.5, z * 0.5), new THREE.Vector3(0, 11.4, 0));
      const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.22, 6), bronze); arm.castShadow = true; g.add(arm);
      this._dot(gx + x * c + z * sn, gz - x * sn + z * c, 1.05, y0 + 5);
    }
    const hive = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), bronze); hive.scale.y = 1.15; hive.position.y = 12; g.add(hive);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), bronze); body.scale.set(0.8, 1, 1.5); body.position.y = 13.5; g.add(body);
    for (const sd of [-1, 1]) { const wing = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.1, 1.1), bronze); wing.position.set(sd * 1.6, 13.95, 0); wing.rotation.z = sd * 0.32; g.add(wing); }
    this.group.add(g);
  }

  // ---------------------------------------------------------------- the tour: arrows on the street to follow
  _guide() {
    const w = this.world, Y = this.Y, p = [], o = {};
    for (let s = 20; s < w.length - 6; s += 13) {
      w.pathAt(s, o); const x = o.x, z = o.z, tx = o.hx, tz = o.hz, nx = -tz, nz = tx;
      const P = (a, b) => { const X = x + tx * a + nx * b, Z = z + tz * a + nz * b; p.push(X, Y(X, Z) + 0.06, Z); };
      for (const sd of [-1, 1]) { P(1.1, 0); P(-0.2, sd * 1.15); P(-0.75, sd * 1.15); P(1.1, 0); P(-0.75, sd * 1.15); P(0.5, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3));
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }); this.mats.push(mat);
    const m = new THREE.Mesh(g, mat); m.renderOrder = 2; this.group.add(m);
  }

  // ---------------------------------------------------------------- what is solid
  // Walls, trunks and posts stop a rig: tested at its nose, middle and tail, as the trail's trees are.
  collide(v, R) {
    let hit = 0;
    for (let k = -0.5; k <= 0.5; k += 0.5) {
      const cx = v.p[0] - v.m[6] * v.L * k, cz = v.p[2] - v.m[8] * v.L * k, c = this.grid.get(KEY(Math.floor(cx / CELL), Math.floor(cz / CELL))); if (!c) continue;
      const push = (nx, nz, pen) => {
        v.p[0] += nx * pen; v.p[2] += nz * pen;
        const vn = v.v[0] * nx + v.v[2] * nz;
        if (vn < 0) {
          v.v[0] -= nx * vn * 1.12; v.v[2] -= nz * vn * 1.12; v.v[0] *= 0.985; v.v[2] *= 0.985;
          v.w[1] += (k > 0 ? -1 : 1) * (v.m[0] * nx + v.m[2] * nz) * vn * 0.18;
          if (-vn > hit) hit = -vn;
        }
      };
      const sg = c.seg;
      for (let i = 0; i < sg.length; i += 7) {
        if (v.p[1] - 1.2 > sg[i + 6]) continue;
        const ax = sg[i], az = sg[i + 1], dx = sg[i + 2] - ax, dz = sg[i + 3] - az, l2 = dx * dx + dz * dz, t = ((cx - ax) * dx + (cz - az) * dz) / l2;
        if (t >= 0 && t <= 1) { const sd = (cx - ax) * sg[i + 4] + (cz - az) * sg[i + 5]; if (sd < R && sd > -3) push(sg[i + 4], sg[i + 5], R - sd); }
        else { const qx = t < 0 ? ax : sg[i + 2], qz = t < 0 ? az : sg[i + 3], ex = cx - qx, ez = cz - qz, d = Math.hypot(ex, ez); if (d < R && d > 1e-3 && ex * sg[i + 4] + ez * sg[i + 5] > -0.1) push(ex / d, ez / d, R - d); }
      }
      const dt = c.dot;
      for (let i = 0; i < dt.length; i += 4) {
        if (v.p[1] - 1.2 > dt[i + 3]) continue;
        const ex = cx - dt[i], ez = cz - dt[i + 1], d = Math.hypot(ex, ez), min = R + dt[i + 2];
        if (d < min && d > 1e-3) push(ex / d, ez / d, (min - d) * 0.6);
      }
    }
    if (hit > 1.5) v._hit((hit - 1.5) * 4, "wall");
  }

  // Once a frame: keep the rig out of the walls, run the lights, and keep track of the tour.
  step(game, dt) {
    const v = game.veh, w = this.world;
    if (!this.map && game.hud) this.map = new CityMap(game, this);      // the Map key, once the rig controls exist
    this.collide(v, game.rig.w * 0.55);
    if (game.convoy && game.convoy.veh && !game.convoy.remote) this.collide(game.convoy.veh, (game.convoyRig ? game.convoyRig.w : game.rig.w) * 0.55);
    this.t += dt; if ((this.t * 2 | 0) !== this._lt) { this._lt = this.t * 2 | 0; this._lights(); }
    // Off the tour and back on it somewhere else: pick the tour up from there.
    const i = game.pi, off = Math.hypot(w.px[i] - v.p[0], w.pz[i] - v.p[2]);
    if (off < 30) this.seen.add(Math.floor(game.s / 100));
    else if ((this.seek -= dt) <= 0) { this.seek = 0.5; const nd = w.nd, ns = w.ns, j = w.nearestOnPath(v.p[0], v.p[2]); if (w.nd < 25) game.pi = j; w.nd = nd; w.ns = ns; }
    // a run only counts as a time if most of the tour was driven
    if (!this.told && game.s > w.length - 40 && !game.done) {
      this.told = true;
      if (this.seen.size < Math.floor(w.length / 100) * 0.8) { game.skipped = true; game.hud.say("You cut the tour short, so this run will not count as a time.", 5); }
    }
  }

  dispose() {
    if (this.map) this.map.dispose();
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.mats) m.dispose(); for (const t of this.texs) t.dispose();
    this.group.removeFromParent();
  }
}
