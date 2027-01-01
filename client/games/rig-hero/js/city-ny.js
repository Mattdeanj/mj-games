// New York (trail k22): what Midtown has that no other city here does, drawn over the plain town js/city.js makes from the map.
// The crown of the Chrysler Building, Grand Central's front, the library's lions, the cathedral's roof, the column in Columbus
// Circle, the flags at Rockefeller Center, the screens, the ball and the red steps of Times Square; water tanks on the roofs, fire
// escapes, subway stairs, food carts, steam from the street; and the rest of the city as a skyline. Everything is by eye in
// code: the outlines and heights are the map's, the details are not surveyed, and every advert is for something made up.
//
// The map is turned so that the avenues run along z (uptown is -z) and the streets along x (the east side is +x), so the fronts
// of buildings face straight along the axes.
import * as THREE from "../vendor/three.module.min.js";

const hash = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
const STONE = [0.40, 0.37, 0.30], PALE = [0.44, 0.42, 0.37], STEEL = [0.55, 0.57, 0.59], DARK = [0.03, 0.035, 0.04], GOLD = [0.72, 0.46, 0.08], GREEN = [0.05, 0.13, 0.09], BRONZE = [0.10, 0.20, 0.16], WARM = [0.62, 0.42, 0.18];

// limestone, buff brick, grey stone, brown brick, white brick, red-brown, sand, dark bronze
const OFFICE = [[0.38, 0.34, 0.27], [0.38, 0.28, 0.18], [0.27, 0.26, 0.245], [0.21, 0.13, 0.085], [0.46, 0.44, 0.40], [0.24, 0.11, 0.075], [0.42, 0.35, 0.25], [0.11, 0.095, 0.08], [0.34, 0.31, 0.26]];

// Coloured pieces gathered into one mesh.
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, col, x = 0, y = 0, z = 0, ry = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (ry) g.rotateY(ry); g.translate(x, y, z); const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); } for (let i = 0; i < P.length; i += 3) this.c.push(col[0], col[1], col[2]); g.dispose(); if (g !== geo) geo.dispose(); return this;
  }
  box(x, y, z, w, h, d, col, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y + h / 2, z, ry); }      // y: its foot
  rod(x, y, z, r0, r1, h, col, n = 8, ry = 0) { return this.add(new THREE.CylinderGeometry(r1, r0, h, n), col, x, y + h / 2, z, ry); }
  ball(x, y, z, r, col, sx = 1, sy = 1, sz = 1, n = 10) { const g = new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)); g.scale(sx, sy, sz); g.computeVertexNormals(); return this.add(g, col, x, y, z); }
  // an outline in the plane of a front [[along, up], ...], pushed out by d; side: which way it faces, "x", "-x", "z" or "-z"
  plate(pts, x, y, z, d, side, col) {
    const s = new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1]))), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    return this.add(g, col, x, y, z, { z: 0, x: Math.PI / 2, "-z": Math.PI, "-x": -Math.PI / 2 }[side]);
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a] of [["position", this.p], ["normal", this.n], ["color", this.c]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), 3)); g.computeBoundingSphere(); return g; }
}
// a round-headed opening, w wide and h high in all
export const arch = (w, h, n = 10) => { const P = [[-w / 2, 0], [w / 2, 0], [w / 2, h - w / 2]]; for (let i = 1; i < n; i++) { const a = Math.PI * i / n; P.push([Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2]); } P.push([-w / 2, h - w / 2]); return P; };

// ---------------------------------------------------------------- the adverts: eight wide ones over eight tall ones
const WIDE = [["NOVA COLA", "ICE COLD SINCE NEVER", "#c8102e", "#ffffff"], ["SKYLARK AIR", "WINDOW SEATS ONLY", "#0b4fa0", "#ffe14d"], ["MIDNIGHT HEIST", "IN THEATERS NOW", "#0a0a12", "#ffb02e"], ["LUMEN 9", "SEE EVERYTHING", "#5b1fb0", "#9bf6ff"], ["GRIPWELL", "TIRES THAT HOLD", "#f2b705", "#15171a"], ["BIG SLICE", "PIZZA, ALL NIGHT", "#e2531b", "#fff3d6"], ["HOTEL ORBIT", "STAY UP HERE", "#07323a", "#5df0c0"], ["RIG HERO", "TAKE THE LONG WAY", "#1f3b24", "#ffb02e"]];
const TALL = [["CITY", "LIGHTS", "THE MUSICAL", "#1b0f3b", "#ff5fa8"], ["MOXIE", "JEANS", "WEAR THEM OUT", "#14233c", "#f3ead8"], ["ZEST", "SODA", "LEMON OR NOT", "#ffe100", "#0c7a3c"], ["VAULT", "WATCHES", "TIME IS MONEY", "#0c0c0e", "#d9b45b"], ["DINO", "NIGHTS", "LIVE ON STAGE", "#0f3d1e", "#d7ff5c"], ["GLOW", "BEAUTY", "LIGHTS UP", "#ff86a8", "#3a0018"], ["RUN", "FASTER", "STRIDE SHOES", "#f4f4f4", "#e01f26"], ["TAXI", "TAXI!", "STAGE DOOR, 8 PM", "#f7b500", "#111111"]];
export function adverts(small, WIDE_ = WIDE, TALL_ = TALL) {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 1024; const x = c.getContext("2d"); x.textAlign = "center"; x.textBaseline = "middle";
  const back = (X, Y, w, h, a, b, k) => {
    const g = x.createLinearGradient(X, Y, X + w, Y + h); g.addColorStop(0, a); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(X, Y, w, h); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = b; x.strokeStyle = b; x.globalAlpha = 0.22;
    const m = k % 4; if (m === 0) for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(X + w * hash(k, i), Y + h * hash(i, k), 10 + 60 * hash(k, i, 2), 0, 7); x.fill(); } else if (m === 1) for (let i = -4; i < 12; i++) { x.beginPath(); x.moveTo(X + i * 64, Y + h); x.lineTo(X + i * 64 + h, Y); x.lineTo(X + i * 64 + h + 26, Y); x.lineTo(X + i * 64 + 26, Y + h); x.fill(); } else if (m === 2) for (let i = 0; i < 18; i++) { const q = 20 + 70 * hash(i, k); x.fillRect(X + i * w / 18 + 2, Y + h - q, w / 18 - 4, q); } else { x.lineWidth = 9; for (let r = 30; r < 420; r += 44) { x.beginPath(); x.arc(X + w / 2, Y + h * 0.5, r, 0, 7); x.stroke(); } } x.restore();
  }, fit = (t, X, Y, w, size, face) => { let s = size; do { x.font = "900 " + s + "px " + face; s -= 4; } while (x.measureText(t).width > w && s > 12); x.fillText(t, X, Y); };
  WIDE_.forEach(([a, b, bg, fg], i) => { const X = (i % 4) * 512, Y = (i >> 2) * 256; back(X, Y, 512, 256, bg, fg, i); x.fillStyle = fg; fit(a, X + 256, Y + 112, 452, 118, i % 2 ? "Georgia, serif" : "'Arial Black', Impact, sans-serif"); fit(b, X + 256, Y + 204, 420, 38, "Arial, sans-serif"); });
  TALL_.forEach(([a, b, d, bg, fg], i) => { const X = i * 256, Y = 512; back(X, Y, 256, 512, bg, fg, i + 1); x.fillStyle = fg; fit(a, X + 128, Y + 170, 222, 110, "'Arial Black', Impact, sans-serif"); fit(b, X + 128, Y + 270, 222, 84, i % 2 ? "'Arial Black', Impact, sans-serif" : "Georgia, serif"); fit(d, X + 128, Y + 410, 214, 32, "Arial, sans-serif"); });
  let from = c; if (small) { from = document.createElement("canvas"); from.width = 1024; from.height = 512; from.getContext("2d").drawImage(c, 0, 0, 1024, 512); c.width = c.height = 1; }
  const t = new THREE.CanvasTexture(from); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Lit panels that change their picture every few seconds, each in its own time.
export function screenMaterial(map, time, night, still) {
  const m = new THREE.MeshBasicMaterial({ map }); m.userData.night = night; m.userData.lit = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: time, uNight: night, uStill: { value: still ? 1 : 0 } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aAd;\nvarying vec4 vAd;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAd = aAd;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vAd;\nuniform float uTime, uNight, uStill;").replace("#include <map_fragment>", `
      float t = uStill > 0.5 ? 0.0 : uTime / (6.0 + 4.0 * fract(vAd.z * 0.37)) + vAd.z * 0.61, f = fract(t), n = floor(t);
      vec2 u = clamp(vAd.xy, 0.012, 0.988); n += step(u.y, smoothstep(0.93, 1.0, f));      // the next one rolls up from the foot
      float cell = mod(n * 3.0 + floor(vAd.z + 0.5), 8.0);
      vec2 at = vAd.w > 0.5 ? (vec2(cell, 0.0) + u) * vec2(0.125, 0.5) : (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + u) * vec2(0.25, 0.25);
      vec2 q = vAd.xy * vec2(vAd.w > 0.5 ? 0.5 : 2.0, 1.0);
      vec4 ad = textureGrad(map, at, dFdx(vAd.xy) * (vAd.w > 0.5 ? vec2(0.125, 0.5) : vec2(0.25)), dFdy(vAd.xy) * (vAd.w > 0.5 ? vec2(0.125, 0.5) : vec2(0.25)));
      diffuseColor.rgb = ad.rgb * (1.05 + 0.75 * uNight) + 0.02;`);
  };
  return m;
}

export class NewYork {
  // What the town should leave out, before it is built: the map has the Chrysler's crown as round slabs.
  static ready(D) { D.buildings = D.buildings.filter(b => !(b.k === "chrysler" && (b.r === "round" || b.r === "pyramidal")) && !(b.h > 20 && b.p.length < 40 && Math.hypot(b.p[0] / 10 + 274, b.p[1] / 10 + 1373) < 12));      // ... and the column in Columbus Circle as a block
    for (const b of D.buildings) if (b.s === 1 && !b.t && !b.k) b.t = OFFICE[(b.c * 7 + (b.c >> 3)) % OFFICE.length];
  }

  constructor(city, Buf) {
    this.city = city; const Y = city.Y, D = city.data, by = this.by = {}; this.time = { value: 0 }; this.night = { value: city.night }; this.cells = []; this.on = new Map(); this.fell = 0; this.lit = new Set();
    this.still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const b of D.buildings) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 2) { const x = b.p[i] / 10, z = b.p[i + 1] / 10; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } b._b = [x0, z0, x1, z1]; if (b.k) { const q = by[b.k] || (by[b.k] = { x0, z0, x1, z1 }); q.x0 = Math.min(q.x0, x0); q.z0 = Math.min(q.z0, z0); q.x1 = Math.max(q.x1, x1); q.z1 = Math.max(q.z1, z1); } }
    for (const k in by) { const q = by[k]; q.x = (q.x0 + q.x1) / 2; q.z = (q.z0 + q.z1) / 2; q.y = Y(q.x, q.z); }
    this.grid = new Map(); for (const b of D.buildings) { if (b.m > 2.5) continue; const [x0, z0, x1, z1] = b._b; for (let i = Math.floor(x0 / 32); i <= Math.floor(x1 / 32); i++) for (let j = Math.floor(z0 / 32); j <= Math.floor(z1 / 32); j++) { const k = i + "," + j; let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(b); } }
    const mat = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide }), metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.75, side: THREE.DoubleSide });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); glow.userData.night = this.night; glow.onBeforeCompile = sh => { sh.uniforms.uNight = this.night; sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 0.55 + 1.1 * uNight;"); };
    const room = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); room.onBeforeCompile = sh => { sh.uniforms.uNight = this.night; sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.02, 0.025, 0.03), diffuseColor.rgb, uNight);"); };      // great windows: dark by day, lit by night
    city.mats.push(mat, metal, glow, room); this.K = new Kit(); this.M = new Kit(); this.G = new Kit(); this.L = new Kit();
    this._skyline(Buf); this._chrysler(); this._central(); this._library(); this._cathedral(); this._columbus(); this._rockefeller(); this._tops(); this._times(); this._street(); this._tanks();
    if (!city.low) { this._escapes(); this._steam(); }
    for (const [k, m, sh] of [[this.K, mat, true], [this.M, metal, true], [this.G, glow, false], [this.L, room, false]]) if (k.p.length) city._add(k.geometry(), m, sh);
    this._stays(); for (const b of D.buildings) delete b._b; this.K = this.M = this.G = this.L = this.grid = null;
  }

  inside(x, z) { for (const b of this.grid.get(Math.floor(x / 32) + "," + Math.floor(z / 32)) || []) { const p = b.p; let hit = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1] / 10, zj = p[j + 1] / 10; if ((zi > z) !== (zj > z) && x < (p[j] - p[i]) / 10 * (z - zi) / (zj - zi) + p[i] / 10) hit = !hit; } if (hit) return b; } return null; }
  over(b, x, z) { return b._b[0] < x && b._b[2] > x && b._b[1] < z && b._b[3] > z; }
  // every wall of a building that reaches the ground: f(ax, az, bx, bz, length, outward x, outward z)
  walls(b, f) { const p = b.p, n = p.length; let a = 0; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } const s = a < 0 ? 1 : -1; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, ax = p[i] / 10, az = p[i + 1] / 10, bx = p[j] / 10, bz = p[j + 1] / 10, l = Math.hypot(bx - ax, bz - az); if (l > 0.5) f(ax, az, bx, bz, l, -(bz - az) / l * s, (bx - ax) / l * s); } }

  // ---------------------------------------------------------------- the rest of the city, past the barriers: plain blocks
  _skyline(Buf) {
    const S = this.city.data.skyline; if (!S) return; const B = new Buf(), Y = this.city.Y, uv = [0, 0], T = [[0.46, 0.43, 0.38], [0.36, 0.30, 0.25], [0.52, 0.50, 0.45], [0.30, 0.20, 0.15], [0.20, 0.25, 0.30], [0.42, 0.42, 0.41]];
    for (let i = 0; i < S.length; i += 7) {
      const [x, z, hw, hd, rot, h, c] = S.slice(i, i + 7), cs = Math.cos(rot), sn = Math.sin(rot), y = Math.max(-5, Math.min(40, Y(x, z))), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * hw * cs - b * hd * sn, z + a * hw * sn + b * hd * cs]), st = c % 6 === 4 ? 0 : 1; B.h = h;
      for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); B.quad([a[0], y - 12, a[1]], [b[0], y - 12, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], T[c % 6], st, c, 1, [0, -12], [l, -12], [l, h], [0, h], (a[0] + b[0]) / 2 - x, 0, (a[1] + b[1]) / 2 - z); }
      B.quad([q[0][0], y + h, q[0][1]], [q[1][0], y + h, q[1][1]], [q[2][0], y + h, q[2][1]], [q[3][0], y + h, q[3][1]], [0.22, 0.22, 0.22], 7, c, 0, uv, uv, uv, uv, 0, 1, 0);
    }
    this.city._add(B.geometry(), this.city.wall, false);
  }

  // ---------------------------------------------------------------- the Chrysler Building: seven arches one over another, a needle on top
  _chrysler() {
    const q = this.by.chrysler; if (!q) return; const M = this.M, x = 1096, z = -44.6, y = q.y + 199;
    for (let i = 0; i < 7; i++) {
      const w = 11.2 * (1 - i / 7.6), up = y + i * 7.4 + (i ? 3 : 0), h = w * 1.25 + 9, P = []; for (let k = 0; k <= 14; k++) { const a = Math.PI * k / 14; P.push([Math.cos(a) * w, h - w * 1.25 + Math.sin(a) * w * 1.25]); } const pts = [[-w, 0], [w, 0], ...P.slice(0)];
      for (const side of ["z", "x"]) { const d = 2 * (w + 0.35 - i * 0.02); M.plate(pts, side === "x" ? x - d / 2 : x, up, side === "x" ? z : z - d / 2, d, side, [0.62 + i * 0.01, 0.64, 0.66]); }
      // the lit triangles round each arch
      const R = [0.78, 1.02], n = 7 - (i >> 1); for (const side of ["z", "-z", "x", "-x"]) for (let k = 0; k < n; k++) { const a = Math.PI * (0.14 + 0.72 * (n > 1 ? k / (n - 1) : 0.5)), c = Math.cos(a), s = Math.sin(a), r0 = w * 0.62, r1 = w * 0.92, t = Math.min(0.9, w * 0.11), by = h - w * 1.25, tri = [[c * r0 - s * t, by + (s * r0 + c * t) * 1.25], [c * r0 + s * t, by + (s * r0 - c * t) * 1.25], [c * r1, by + s * r1 * 1.25]], d = w + 0.42; this.G.plate(tri, x + (side === "x" ? d : side === "-x" ? -d : 0), up, z + (side === "z" ? d : side === "-z" ? -d : 0), 0.05, side, [0.85, 0.72, 0.45]); }
    }
    M.rod(x, y + 52, z, 2.6, 0.9, 22, STEEL, 8); M.rod(x, y + 74, z, 0.9, 0.08, 46, STEEL, 6);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = new THREE.ConeGeometry(0.9, 6, 6); g.rotateX(Math.PI / 2); M.add(g, STEEL, x + a * 14.6, q.y + 186, z + b * 16, Math.atan2(a, b)); }      // the eagles look out from the corners
  }

  // ---------------------------------------------------------------- Grand Central: three great arches, paired columns, the clock with its figures
  _central() {
    const q = this.by.central; if (!q) return; const K = this.K, x = q.x, z = q.z1 + 0.1, y = q.y;
    K.box(x, y - 0.5, z + 0.5, 74, 34.5, 1, STONE); K.box(x, y + 34, z + 0.9, 78, 1.6, 2.4, PALE); K.box(x, y + 6.2, z + 1.05, 75, 0.7, 0.9, PALE);
    for (const k of [-1, 0, 1]) { const ax = x + k * 21; K.plate(arch(12.4, 22.6, 14), ax, y + 7.6, z + 0.9, 0.35, "z", PALE); this.L.plate(arch(10.6, 21, 14), ax, y + 7.9, z + 1.1, 0.25, "z", WARM); for (let i = -2; i <= 2; i++) K.box(ax + i * 2.1, y + 7.9, z + 1.38, 0.16, i ? 17 : 20, 0.1, GREEN); for (let i = 1; i < 5; i++) K.box(ax, y + 7.9 + i * 3.6, z + 1.38, 10.4, 0.16, 0.1, GREEN); this.L.plate(arch(6, 5.2, 8), ax, y, z + 1, 0.25, "z", WARM); this.G.box(ax, y + 4.3, z + 1.3, 5, 0.35, 0.1, [0.9, 0.72, 0.4]); }
    for (const k of [-1.5, -0.5, 0.5, 1.5]) for (const o of [-1.9, 1.9]) { const cx = x + k * 21 + o; K.rod(cx, y + 7.4, z + 1.9, 1.05, 0.9, 23.5, PALE, 14); K.box(cx, y + 6.8, z + 1.9, 2.5, 0.7, 2.2, PALE); K.box(cx, y + 30.9, z + 1.9, 2.5, 1.2, 2.2, PALE); K.box(cx, y, z + 1.4, 2.6, 6.8, 1.6, STONE); }
    K.box(x, y + 35.6, z + 0.6, 22, 3, 2.2, PALE); K.box(x, y + 38.6, z + 0.6, 9, 4.2, 2, PALE);
    const face = (r, c, o) => { const g = new THREE.CylinderGeometry(r, r, 0.3, 28); g.rotateX(Math.PI / 2); K.add(g, c, x, y + 40, z + 1.7 + o); }; face(2.6, GOLD, 0); face(2.15, [0.75, 0.72, 0.6], 0.12); K.box(x, y + 40, z + 2.05, 0.18, 1.7, 0.08, DARK); K.box(x + 0.5, y + 39.9, z + 2.05, 1.1, 0.18, 0.08, DARK);
    const man = (ox, oy, h, lean) => { K.rod(x + ox, y + oy, z + 0.7, h * 0.2, h * 0.13, h * 0.55, PALE, 8); K.ball(x + ox, y + oy + h * 0.62, z + 0.7, h * 0.2, PALE, 1.15, 1, 0.8, 8); K.ball(x + ox, y + oy + h * 0.9, z + 0.7, h * 0.1, PALE, 1, 1.15, 1, 8); const g = new THREE.CylinderGeometry(h * 0.05, h * 0.05, h * 0.55, 6); g.rotateZ(lean); K.add(g, PALE, x + ox + Math.sin(-lean) * h * 0.25, y + oy + h * 0.72, z + 0.7); };
    man(0, 42.8, 8.5, -1.9); man(-5.4, 38.6, 6, 1.1); man(5.4, 38.6, 6, -1.1); K.ball(x - 7.6, y + 39.5, z + 0.7, 1.6, PALE, 1.6, 0.8, 0.8); K.ball(x + 7.6, y + 39.5, z + 0.7, 1.6, PALE, 1.6, 0.8, 0.8);
    this._sign("GRAND CENTRAL TERMINAL", x, y + 32.7, z + 1.16, 34, 1.5, "z", "#4a4334", null);
  }

  // ---------------------------------------------------------------- the library: steps, six columns, and the two lions
  _library() {
    const q = this.by.library; if (!q) return; const K = this.K, x = q.x1, z = 82, y = q.y;
    K.box(x + 0.9, y - 0.4, z, 2.4, 20, 42, PALE); K.box(x + 1.6, y + 19.4, z, 4.4, 2.4, 44, PALE); K.box(x + 1.2, y + 21.8, z, 3, 4, 36, PALE);
    for (const k of [-1, 0, 1]) { this.L.plate(arch(5, 13.4, 10), x + 2.1, y + 1.4, z + k * 10.5, 0.25, "x", WARM); K.box(x + 2.45, y + 1.4, z + k * 10.5, 0.12, 6, 3, BRONZE); }
    for (const k of [-16.2, -14, -5.3, 5.3, 14, 16.2]) { K.rod(x + 3.2, y + 1.8, z + k, 0.95, 0.8, 16.6, PALE, 14); K.box(x + 3.2, y + 0.4, z + k, 2.2, 1.4, 2.2, PALE); K.box(x + 3.2, y + 18.3, z + k, 2.2, 1.1, 2.2, PALE); }
    for (let i = 0; i < 5; i++) K.box(x + 3.6 + i * 0.5, y, z, 7.4 - i * 1, 1.25 - i * 0.25, 32 + i * 1.6, PALE);
    for (const s of [-1, 1]) {      // Patience to the south, Fortitude to the north
      const lx = x + 8.6, lz = z + s * 19.5, ly = y + 2.1, c = [0.66, 0.62, 0.56]; K.box(lx, y, lz, 5.4, 2.1, 2.3, PALE);
      K.ball(lx - 0.5, ly + 0.75, lz, 0.85, c, 2.2, 0.95, 0.95); K.ball(lx - 1.7, ly + 0.8, lz, 0.95, c, 1.1, 1, 1.1); K.ball(lx + 0.95, ly + 1.3, lz, 0.95, c, 0.95, 1.25, 1); K.ball(lx + 1.35, ly + 2.25, lz, 0.85, c, 0.85, 1.1, 1.05); K.ball(lx + 1.95, ly + 2.2, lz, 0.5, c, 1.15, 0.9, 0.85); for (const o of [-0.5, 0.5]) { K.ball(lx + 1.9, ly + 0.28, lz + o, 0.28, c, 3, 1, 1, 8); K.ball(lx + 1.3, ly + 3.1, lz + o, 0.2, c, 1, 1, 1, 6); }
      this.city._dot(lx, lz, 1.9, y + 5);
    }
  }

  // ---------------------------------------------------------------- the cathedral: a steep roof, the rose window, pinnacles round the spires
  _cathedral() {
    const q = this.by.patrick; if (!q) return; const K = this.K, y = q.y, z = -681.5, slate = [0.13, 0.14, 0.15], x0 = 616, x1 = 700, g = new THREE.BufferGeometry(), top = y + 41.4, r = 15;
    const V = (x, h, o) => [x, top + h, z + o], t = (...v) => v.flat(), P = [...t(V(x0, 0, -11), V(x1, 0, -11), V(x1, r, 0)), ...t(V(x0, 0, -11), V(x1, r, 0), V(x0, r, 0)), ...t(V(x0, 0, 11), V(x1, r, 0), V(x1, 0, 11)), ...t(V(x0, 0, 11), V(x0, r, 0), V(x1, r, 0)), ...t(V(x1, 0, -11), V(x1, 0, 11), V(x1, r, 0)), ...t(V(x0, 0, 11), V(x0, 0, -11), V(x0, r, 0))];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3)); g.computeVertexNormals(); K.add(g, slate);
    const fx = q.x0 - 0.05; K.plate(arch(8.4, 15, 12), fx, y, z, 0.3, "-x", PALE); K.plate(arch(5.6, 11.6, 12), fx - 0.2, y, z, 0.25, "-x", [0.10, 0.06, 0.03]); const rose = (R, c, o) => { const d = new THREE.CylinderGeometry(R, R, 0.3, 24); d.rotateZ(Math.PI / 2); K.add(d, c, fx - o, y + 25, z); }; rose(4.6, PALE, 0.1); { const d = new THREE.CylinderGeometry(4, 4, 0.3, 24); d.rotateZ(Math.PI / 2); this.L.add(d, [0.16, 0.2, 0.5], fx - 0.2, y + 25, z); }; for (let i = 0; i < 6; i++) { const b = new THREE.BoxGeometry(0.12, 8, 0.22); b.rotateX(Math.PI * i / 6); K.add(b, PALE, fx - 0.4, y + 25, z); }
    K.plate([[-7.5, 0], [7.5, 0], [0, 13]], fx, y + 41, z, 0.9, "-x", PALE);
    for (const c of [-696, -666.5]) { K.plate(arch(3.8, 9, 8), fx - 0.1, y, c, 0.25, "-x", [0.10, 0.06, 0.03]); K.plate(arch(3, 13, 8), fx - 0.1, y + 47, c, 0.25, "-x", DARK); for (const a of [-4.2, 4.2]) for (const b of [-4.2, 4.2]) { K.box(612.3 + a, y + 41, c + b, 1, 22, 1, PALE); K.rod(612.3 + a, y + 63, c + b, 0.75, 0.02, 9, PALE, 4, Math.PI / 4); } K.rod(612.3, y + 100, c, 0.14, 0.14, 3.4, GOLD, 5); K.box(612.3, y + 101.8, c, 0.2, 0.2, 1.7, GOLD); }
    for (let x = 626; x < 700; x += 9) for (const s of [-1, 1]) K.rod(x, y + 41, z + s * 21.5, 0.7, 0.02, 6, PALE, 4, Math.PI / 4);
  }

  _columbus() {
    const s = this.city.data.sights.find(q => q[0] === "Columbus Circle"); if (!s) return; const K = this.K, x = s[1], z = s[2], y = this.city.Y(x, z) + 0.15;
    for (let i = 0; i < 4; i++) K.rod(x, y + i * 0.45, z, 5.2 - i * 0.8, 5.2 - i * 0.8, 0.45, PALE, 28); K.box(x, y + 1.8, z, 3, 4.6, 3, PALE); K.rod(x, y + 6.4, z, 0.95, 0.75, 13, PALE, 14); for (const h of [9, 12, 15]) for (const a of [-1, 1]) K.box(x + a * 0.95, y + h, z, 0.9, 0.5, 0.5, BRONZE); K.box(x, y + 19.4, z, 2.1, 0.8, 2.1, PALE); K.rod(x, y + 20.2, z, 0.75, 0.45, 2.4, PALE, 8); K.ball(x, y + 23, z, 0.36, PALE); this.city._dot(x, z, 4.6, y + 24);
  }

  // ---------------------------------------------------------------- Rockefeller Center: the ring of flags, the gold figure over the rink
  _rockefeller() {
    const s = this.city.data.sights.find(q => q[0] === "Rockefeller Center"); if (!s) return; const K = this.K, x = s[1] - 9, z = s[2] + 11, Y = this.city.Y, F = [[0.5, 0.03, 0.04], [0.03, 0.1, 0.34], [0.7, 0.45, 0.02], [0.02, 0.25, 0.1], [0.66, 0.66, 0.62], [0.6, 0.18, 0.02]];
    const spot = (px, pz) => { if (this.inside(px, pz) || !Number.isFinite(this.city.walkY(px, pz))) return; const y = this.city.walkY(px, pz), i = this.flags = (this.flags || 0) + 1; K.rod(px, y, pz, 0.09, 0.05, 9, STEEL, 6); K.ball(px, y + 9.1, pz, 0.16, GOLD, 1, 1, 1, 6); K.box(px + 0.85, y + 7.5, pz, 1.6, 0.36, 0.04, F[i % 6], 0); K.box(px + 0.85, y + 7.86, pz, 1.6, 0.36, 0.04, F[(i * 5 + 2) % 6]); K.box(px + 0.85, y + 8.22, pz, 1.6, 0.36, 0.04, F[i % 6]); this.city._dot(px, pz, 0.14, y + 9); };
    for (let a = -18; a <= 18; a += 4.5) { spot(x + a, z - 15); spot(x + a, z + 15); } for (let b = -10; b <= 10; b += 5) { spot(x - 20, z + b); spot(x + 20, z + b); }
    const y = Y(x, z) + 0.17; if (!this.inside(x, z)) { K.box(x, y, z, 24, 0.06, 15, [0.72, 0.8, 0.84]); K.box(x - 13, y, z, 1.2, 2.2, 16, PALE); this.M.ball(x - 11.8, y + 3.4, z, 1.5, GOLD, 0.7, 0.6, 1.5); this.M.ball(x - 11.8, y + 4.4, z + 1.3, 0.5, GOLD); this.M.add(new THREE.TorusGeometry(2.4, 0.16, 6, 28), GOLD, x - 11.8, y + 3.6, z, Math.PI / 2); this.city._dot(x - 12, z, 1.6, y + 5); }
  }

  // ---------------------------------------------------------------- tops of towers that show at night, and names on buildings
  _tops() {
    const G = this.G, K = this.K, e = this.by.empire, c = this.by.clock, m = this.by.metlife, g = this.by.garden, r = this.by.radio, f = this.by.flatiron;
    if (e) { const x = 503.6, z = 687, y = e.y, L = [0.72, 0.74, 0.8]; for (const s of [-1, 1]) { G.box(x + s * 18.9, y + 322, z, 0.2, 6, 18, L); G.box(x, y + 322, z + s * 10.4, 34, 6, 0.2, L); } this.M.rod(x, y + 330, z, 8, 6.6, 34, STEEL, 16); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; G.box(x + Math.cos(a) * 7.5, y + 334, z + Math.sin(a) * 7.5, 0.5, 28, 0.5, L, -a); } this.M.rod(x, y + 364, z, 6, 2.6, 16, STEEL, 16); this.M.rod(x, y + 380, z, 1.5, 0.9, 26, STEEL, 8); this.M.rod(x, y + 406, z, 0.7, 0.12, 38, STEEL, 6); G.ball(x, y + 443, z, 0.5, [1, 0.1, 0.06]); }
    if (c) { const x = 763.5, z = 1451, y = c.y + 105; for (const [side, dx, dz] of [["z", 0, 11], ["-z", 0, -11], ["x", 12.1, 0], ["-x", -12.1, 0]]) { const d = (R, col, o) => { const q = new THREE.CylinderGeometry(R, R, 0.3, 28); q.rotateX(Math.PI / 2); if (side[side.length - 1] === "x") q.rotateY(Math.PI / 2); K.add(q, col, x + dx * (1 + o), y, z + dz * (1 + o)); }; d(4, PALE, 0.005); d(3.5, [0.1, 0.12, 0.2], 0.02); } }
    { const q = this.city.data.buildings.find(b => b.m >= 30 && b.h > 270 && this.over(b, 1106, -914)); if (q) { const [x0, z0, x1, z1] = q._b, x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = this.city.Y(x, z), c = [0.5, 0.51, 0.52]; K.box(x, y, z, 14, q.m, 14, c); for (const [a, b] of [[x, z0 + 4], [x, z1 - 4], [x0 + 4, z], [x1 - 4, z]]) K.box(a, y, b, 7, q.m, 7, c); } }      // the tower that stands on four legs
    if (g) this._sign("THE GARDEN", g.x1 + 0.4, g.y + 30, g.z, 40, 6, "x", "#101014", "#ffffff");
    if (r) { const x = r.x0 - 1.1, z = r.z1 - 7, y = r.y; this._sign("RADIO CITY", x, y + 9, r.z1 + 1.3, 3.4, 27, "up", "#b0121b", "#ffe9b0"); this._sign("RADIO CITY MUSIC HALL", x - 0.5, y + 5.4, (r.z0 + r.z1) / 2 + 4, 46, 2.4, "-x", "#7a0e14", "#ffe9b0"); K.box(x + 0.4, y + 5.1, z - 18, 2.2, 0.3, 48, DARK); G.box(x + 0.4, y + 5, z - 18, 2, 0.08, 47, [0.9, 0.7, 0.35]); }
    if (f) { const b = this.city.data.buildings.find(q => q.k === "flatiron"); this.walls(b, (ax, az, bx, bz, l, nx, nz) => { if (l < 1.5) return; const mx = (ax + bx) / 2, mz = (az + bz) / 2; for (const [h, t, o] of [[85.6, 2.4, 1.3], [16, 0.9, 0.5], [70, 0.9, 0.5]]) K.box(mx + nx * o / 2, f.y + h, mz + nz * o / 2, l + o, t, o, [0.56, 0.50, 0.40], Math.atan2(-(bz - az), bx - ax)); }); }
  }
  // A lit board with words on it. side: the way it faces, or "up" for an upright one that reads from both sides along z.
  _sign(text, x, y, z, w, h, side, bg, fg) {
    const c = document.createElement("canvas"), up = side === "up", k = up ? h / w : w / h; c.width = up ? 128 : Math.min(1024, Math.round(128 * k / 32) * 32); c.height = up ? Math.min(1024, Math.round(128 * k)) : 128; const q = c.getContext("2d"); q.fillStyle = bg; q.fillRect(0, 0, c.width, c.height); q.fillStyle = q.strokeStyle = fg || "#e9dfc8"; q.textAlign = "center"; q.textBaseline = "middle"; q.lineWidth = 5; if (fg) q.strokeRect(6, 6, c.width - 12, c.height - 12);
    if (up) { const L = [...text], s = (c.height - 40) / L.length; q.font = "900 " + Math.min(86, s * 0.95) + "px Arial, sans-serif"; L.forEach((t, i) => q.fillText(t, c.width / 2, 20 + s * (i + 0.55))); } else { let s = 92; do { q.font = "900 " + s + "px Georgia, serif"; s -= 4; } while (q.measureText(text).width > c.width - 40 && s > 20); q.fillText(text, c.width / 2, c.height / 2 + 4); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = fg ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }); m.userData.lit = true; this.city.mats.push(m); this.city.texs.push(t);
    const g = up ? new THREE.BoxGeometry(w, h, 0.5) : new THREE.PlaneGeometry(w, h); if (!up) g.rotateY({ z: 0, x: Math.PI / 2, "-z": Math.PI, "-x": -Math.PI / 2 }[side]); g.translate(x, y + h / 2, z); this.city._add(g, m, false);
  }

  // ---------------------------------------------------------------- Times Square: a screen on every wall that looks onto it
  _times() {
    const C = this.city, Y = C.Y, pos = [], ad = [], idx = [], K = this.K; let n = 0;
    const panel = (cx, y, cz, nx, nz, w, h) => { const rx = nz, rz = -nx, tall = h > w * 1.05 ? 1 : 0, i = pos.length / 3; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(cx + rx * a * w / 2, y + b * h, cz + rz * a * w / 2); ad.push((a + 1) / 2, b, n, tall); } idx.push(i, i + 1, i + 2, i, i + 2, i + 3); n++; K.box(cx - nx * 0.5, y - 0.3, cz - nz * 0.5, w + 0.6, h + 0.6, 0.5, DARK, Math.atan2(nx, nz)); };
    for (const b of C.data.buildings) {
      const [x0, z0, x1, z1] = b._b; if (b.m > 2.5 || x0 > 95 || x1 < -95 || z0 > 70 || z1 < -500 || b.h < 14 || b.k === "onetimes") continue;
      this.walls(b, (ax, az, bx, bz, l, nx, nz) => {
        const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (l < 6 || Math.abs(mx) > 75 || mz > 62 || mz < -490 || this.inside(mx + nx * 2, mz + nz * 2) || this.inside(mx + nx * 12, mz + nz * 12)) return;
        // the closer to the middle of it, the more of a wall is lit; the side streets keep their windows
        const core = Math.abs(mx) < 75 && (Math.abs(nx) > 0.5 || l < 22), most = Math.min(b.h - 2, core ? 58 : 28), g = Y(mx, mz); let y = 6.2 + 2 * hash(mx, mz);
        for (let k = 0; y < most - 5 && k < 5; k++) { const r = hash(mx, mz, k), w = Math.min(l * (0.72 + 0.24 * r), 30), h = Math.min(most - y, w * (r < 0.45 ? 0.5 : r < 0.8 ? 0.9 : 1.7), 24); if (h < 3.5) break; if (hash(mz, mx, k) < (core ? 0.97 : 0.6)) this.lit.add(b), panel(mx + nx * 0.75, g + y, mz + nz * 0.75, nx, nz, w, h); y += h + 1.2; }
      });
    }
    const t = this.by.onetimes; if (t) {      // the narrow tower with the ball: screens all the way up the side that looks uptown
      const g = t.y; let y = 9; for (const h of [13, 13, 15, 15, 9]) { panel(21, g + y, -57.9, 0, -1, 12.4, h); y += h + 0.6; } panel(23.5, g + 84, -35.4, 0, -1, 17, 22); panel(13.4, g + 12, -44, -1, 0, 18, 26); panel(27.8, g + 12, -44, 1, 0, 16, 26);
      this.M.rod(23.5, g + 111, -25, 0.5, 0.3, 24, STEEL, 8); const B = new THREE.IcosahedronGeometry(2.6, 2); this.G.add(B, [0.75, 0.82, 1], 23.5, g + 130, -25);
    }
    // the red steps over the ticket booth at the north end
    { const x = -21, z = -372, g = Y(x, z) + 0.17; if (Number.isFinite(C.walkY(x, z))) { for (let i = 0; i < 16; i++) this.G.box(x, g + i * 0.3, z - i * 0.8, 13, 0.3, 0.84, [0.62, 0.02, 0.03]); for (const s of [-1, 1]) K.box(x + s * 6.7, g, z - 6, 0.12, 5.6, 13, [0.35, 0.42, 0.45]); K.box(x, g, z - 12.6, 13, 4.8, 0.3, PALE); for (const a of [-5, 0, 5]) for (const b of [-2, -7, -12]) C._dot(x + a, z + b, 2.4, g + 1); } }
    if (!pos.length) return; const map = adverts(C.low), m = screenMaterial(map, this.time, this.night, this.still); C.mats.push(m); C.texs.push(map);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("aAd", new THREE.BufferAttribute(new Float32Array(ad), 4)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); C._add(g, m, false); this.screens = n;
  }

  // Copies of one piece, in squares of `size`, each shown while the rig is within `far`.
  _many(geo, list, size, far, shadow = false) {
    if (!list.length) { geo.dispose(); return; } const C = this.city, cells = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(); C.geos.push(geo);
    for (const q of list) { const k = Math.floor(q.x / size) + "," + Math.floor(q.z / size); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(q); }
    for (const [k, L] of cells) { const m = new THREE.InstancedMesh(geo, this.mat, L.length); L.forEach((q, i) => { M.compose(P.set(q.x, q.y, q.z), Q.setFromAxisAngle(up, q.r || 0), S.setScalar(q.s || 1)); m.setMatrixAt(i, M); if (q.b) { let o = this.on.get(q.b); if (!o) this.on.set(q.b, o = []); o.push([m, i]); } }); m.computeBoundingSphere(); m.castShadow = shadow && !C.low; m.receiveShadow = true; C.group.add(m); const [i, j] = k.split(",").map(Number); this.cells.push({ m, x: (i + 0.5) * size, z: (j + 0.5) * size, far: far + size * 0.7 }); }
  }

  // ---------------------------------------------------------------- wooden water tanks on the older roofs
  _tanks() {
    const K = new Kit(), wood = [0.20, 0.13, 0.08], L = []; K.rod(0, 2.6, 0, 1.75, 1.75, 3.6, wood, 10); K.rod(0, 6.2, 0, 1.95, 0.05, 1.3, [0.14, 0.12, 0.11], 10); for (const h of [3, 4.2, 5.4]) K.rod(0, h, 0, 1.79, 1.79, 0.08, DARK, 10); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(a * 1.1, 0, b * 1.1, 0.16, 2.6, 0.16, DARK); K.box(0, 2.45, 0, 3.1, 0.18, 3.1, DARK);
    for (const b of this.city.data.buildings) { if (b.m || b.r || b.k || b.s === 0 || b.h < 16 || b.h > 110) continue; const [x0, z0, x1, z1] = b._b, r = hash(b.c, x0 + z1); if ((x1 - x0) * (z1 - z0) < 170 || r > 0.2) continue; const x = x0 + (x1 - x0) * (0.25 + 0.5 * hash(x0, z0)), z = z0 + (z1 - z0) * (0.25 + 0.5 * hash(z0, x0)); if ([[-2, -2], [2, -2], [2, 2], [-2, 2]].some(q => this.inside(x + q[0], z + q[1]) !== b)) continue; let y = -1e9; for (let i = 0; i < b.p.length; i += 2) y = Math.max(y, this.city.Y(b.p[i] / 10, b.p[i + 1] / 10)); L.push({ b, x, y: y + b.h - 0.8, z, r: r * 30, s: 0.95 + 0.4 * hash(z1, x1) }); }
    this._many(K.geometry(), L, 512, 1e9, false); this.tanks = L.length;
  }

  // ---------------------------------------------------------------- iron stairs down the fronts of the brick houses
  _escapes() {
    const K = new Kit(), I = [0.035, 0.035, 0.04], L = []; K.box(0, 0, 0.55, 3.6, 0.07, 1.1, I); for (const h of [0.5, 1]) { K.box(0, h, 1.08, 3.6, 0.04, 0.04, I); for (const s of [-1, 1]) K.box(s * 1.78, h, 0.55, 0.04, 0.04, 1.1, I); } for (let i = -3; i <= 3; i++) K.box(i * 0.59, 0, 1.08, 0.03, 1, 0.03, I);
    for (const o of [0.42, 0.86]) { const g = new THREE.BoxGeometry(0.06, 4.35, 0.1); g.rotateZ(0.5); K.add(g, I, 0.2, 1.95, o); }
    for (const b of this.city.data.buildings) { if (b.m || b.k || b.s !== 2 || b.h < 11 || b.h > 29 || hash(b.c, b._b[0]) > 0.5) continue; const top = Math.floor((b.h - 2) / 3.8); let done = false;
      this.walls(b, (ax, az, bx, bz, l, nx, nz) => { if (done || l < 5 || l > 40) return; const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (!this._onStreet(mx + nx * 9, mz + nz * 9) || this.inside(mx + nx * 2, mz + nz * 2)) return; done = true; const y = this.city.Y(mx, mz); for (let k = 1; k < top; k++) L.push({ b, x: mx + nx * 0.05, y: y + k * 3.8 + 0.5, z: mz + nz * 0.05, r: Math.atan2(nx, nz) + (0) }); }); }
    this._many(K.geometry(), L, 128, 130);
  }
  _onStreet(x, z) {
    if (!this.roads) { const G = this.roads = new Map(); for (const s of this.city.data.streets) for (let i = 0; i + 3 < s.p.length; i += 2) { const a = [s.p[i] / 10, s.p[i + 1] / 10, s.p[i + 2] / 10, s.p[i + 3] / 10, s.w / 2 + 1]; for (let u = Math.floor((Math.min(a[0], a[2]) - 14) / 48); u <= Math.floor((Math.max(a[0], a[2]) + 14) / 48); u++) for (let v = Math.floor((Math.min(a[1], a[3]) - 14) / 48); v <= Math.floor((Math.max(a[1], a[3]) + 14) / 48); v++) { const k = u + "," + v; let c = G.get(k); if (!c) G.set(k, c = []); c.push(a); } } }
    let best = null, bd = 1e9; for (const a of this.roads.get(Math.floor(x / 48) + "," + Math.floor(z / 48)) || []) { const dx = a[2] - a[0], dz = a[3] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) { bd = d; best = { d, w: a[4], tx: dx / Math.sqrt(l2), tz: dz / Math.sqrt(l2), x: a[0] + dx * t, z: a[1] + dz * t }; } } return best && best.d < best.w ? best : this.nearest = best, best && best.d < best.w ? best : null;
  }

  // ---------------------------------------------------------------- on the pavement: ways down to the subway, food carts, newsstands, hydrants
  _street() {
    const C = this.city, T = C.data.lamps, S = new Kit(), F = new Kit(), N = new Kit(), H = new Kit(), put = { s: [], f: [], n: [], h: [] };
    // (each stands with its long side along the kerb, its front to the walls)
    for (const s of [-1, 1]) { S.box(0, 0, s * 0.95, 4.4, 0.25, 0.14, [0.35, 0.35, 0.34]); for (const h of [0.55, 1.05]) S.box(0, h, s * 0.95, 4.4, 0.05, 0.05, GREEN); for (let i = -5; i <= 5; i++) S.box(i * 0.43, 0.2, s * 0.95, 0.03, 0.88, 0.03, GREEN); S.rod(2.2, 0, s * 0.95, 0.07, 0.06, 2.5, GREEN, 6); S.ball(2.2, 2.72, s * 0.95, 0.24, [0.06, 0.55, 0.2], 1, 1, 1, 8); } S.box(-2.2, 0, 0, 0.06, 1.1, 1.9, GREEN); S.box(0.2, 0.02, 0, 3.9, 0.03, 1.8, [0.015, 0.015, 0.017]); for (let i = 0; i < 4; i++) S.box(1.9 - i * 0.32, 0.03, 0, 0.3, 0.05 - i * 0.008, 1.8, [0.2 - i * 0.045, 0.2 - i * 0.045, 0.2 - i * 0.045]); S.box(2.2, 1.95, 0, 0.1, 0.42, 1.9, DARK);
    F.box(0, 0.45, 0, 2.3, 0.95, 1.05, STEEL); F.box(0, 1.4, 0, 2.4, 0.06, 1.15, [0.7, 0.7, 0.7]); F.box(0, 0.75, 0.54, 2.1, 0.5, 0.03, [0.7, 0.42, 0.03]); for (const a of [-0.8, 0.8]) for (const b of [-0.5, 0.5]) { const w = new THREE.CylinderGeometry(0.26, 0.26, 0.1, 10); w.rotateX(Math.PI / 2); F.add(w, DARK, a, 0.26, b); } F.rod(0.2, 1.4, 0, 0.03, 0.03, 1.3, STEEL, 5); for (let i = 0; i < 8; i++) { const g = new THREE.ConeGeometry(1.5, 0.55, 2, 1, true, i * Math.PI / 4, Math.PI / 4); F.add(g, i % 2 ? [0.72, 0.5, 0.03] : [0.05, 0.12, 0.42], 0.2, 2.7, 0); }
    N.box(0, 0, 0, 3.2, 2.5, 1.7, [0.06, 0.1, 0.1]); N.box(0, 2.5, 0.15, 3.5, 0.18, 2.2, STEEL); N.box(0, 0.9, 0.86, 2.6, 1.3, 0.05, [0.55, 0.5, 0.42]); for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) N.box(-1.12 + i * 0.32, 0.95 + j * 0.42, 0.9, 0.26, 0.34, 0.03, [0.15 + 0.6 * hash(i, j), 0.12 + 0.5 * hash(j, i, 1), 0.15 + 0.5 * hash(i, j, 2)]);
    H.rod(0, 0, 0, 0.17, 0.14, 0.6, [0.03, 0.03, 0.035], 8); H.ball(0, 0.62, 0, 0.16, [0.5, 0.5, 0.48], 1, 0.9, 1, 8); H.rod(0, 0.36, 0, 0.27, 0.27, 0.1, [0.5, 0.5, 0.48], 8);
    const used = []; for (let i = 0; i < T.length; i += 2) {
      const lx = T[i] / 10, lz = T[i + 1] / 10, r = hash(lx, lz); if (r > 0.62) continue; this._onStreet(lx, lz); const q = this.nearest || this._onStreet(lx, lz); this.nearest = null; if (!q || q.d > 22) continue;
      const kind = r < 0.022 ? "s" : r < 0.075 ? "f" : r < 0.1 ? "n" : r < 0.24 ? "h" : null; if (!kind) continue;
      const x = lx + q.tx * 3.6, z = lz + q.tz * 3.6, ox = lx - q.x, oz = lz - q.z, l = Math.hypot(ox, oz) || 1, in_ = kind === "h" ? 0 : 0.7, px = x + ox / l * in_, pz = z + oz / l * in_, half = kind === "h" ? 0.2 : 2.3; if (used.some(u => Math.hypot(u[0] - px, u[1] - pz) < 7) || C._onRoute(px, pz)) continue;
      let y = C.walkY(px, pz), ok = Number.isFinite(y); for (const [a, b] of [[-half, 0], [half, 0], [0, 1.1], [0, -1.1]]) { const ex = px + q.tx * a + ox / l * b * (half > 1 ? 1 : 0.2), ez = pz + q.tz * a + oz / l * b * (half > 1 ? 1 : 0.2); if (!Number.isFinite(C.walkY(ex, ez)) || this.inside(ex, ez)) { ok = false; break; } } if (!ok) continue;
      used.push([px, pz]); put[kind].push({ x: px, y, z: pz, r: Math.atan2(ox / l, oz / l) }); if (kind === "h") C._dot(px, pz, 0.18, y + 0.7); else for (const a of [-1.2, 0, 1.2]) C._dot(px + q.tx * a, pz + q.tz * a, 0.85, y + 1.4);
    }
    this._many(S.geometry(), put.s, 384, 260, true); this._many(F.geometry(), put.f, 384, 220, true); this._many(N.geometry(), put.n, 384, 260, true); this._many(H.geometry(), put.h, 384, 90); this.things = put;
  }

  // ---------------------------------------------------------------- steam out of the street, here and there
  _steam() {
    if (this.still) return; const P = [], A = []; for (const s of this.city.data.streets) { if (s.q || s.w < 9 || hash(s.p[0], s.p[1], 4) > 0.07) continue; const x = (s.p[0] + s.p[s.p.length - 2]) / 20, z = (s.p[1] + s.p[s.p.length - 1]) / 20; if (!this._onStreet(x, z)) continue; const y = this.city.Y(x, z); for (let k = 0; k < 6; k++) { P.push(x, y, z); A.push(k / 6 + hash(x, z), hash(x, z, k)); } } if (!P.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute("aPuff", new THREE.BufferAttribute(new Float32Array(A), 2)); this.high = { value: 700 };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: this.time, uNight: this.night, uHigh: this.high }, vertexShader: "attribute vec2 aPuff; uniform float uTime, uHigh; varying float vA; void main() { float t = fract(uTime * 0.16 + aPuff.x); vec3 p = position + vec3(sin(t * 4.0 + aPuff.y * 6.0) * 0.5 * t + t * 1.4, 0.3 + t * 5.5, cos(t * 3.0 + aPuff.y * 9.0) * 0.5 * t); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float far = -v.z; gl_PointSize = min(260.0, (0.7 + 2.6 * t) * uHigh / max(far, 1.0)); vA = smoothstep(0.0, 0.12, t) * (1.0 - t) * 0.3 * smoothstep(3.0, 8.0, far) * (1.0 - smoothstep(140.0, 220.0, far)); if (vA <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }", fragmentShader: "varying float vA; uniform float uNight; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(mix(0.85, 0.32, uNight)), vA * smoothstep(1.0, 0.1, d)); }" });
    this.city.mats.push(m); const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 3; this.city.group.add(p);
  }

  // What weapons cannot bring down (js/ruin.js): the landmarks, and the walls that carry a screen, which would be left hanging in the air. With each goes what stands in the same place.
  _stays() {
    const L = this.city.blocks || [], inside = (o, x, z) => { let hit = false; for (let i = 0, j = o.X.length - 1; i < o.X.length; j = i++) if (o.Z[i] > z !== o.Z[j] > z && x < o.X[i] + (z - o.Z[i]) * (o.X[j] - o.X[i]) / (o.Z[j] - o.Z[i])) hit = !hit; return hit; }, over = (o, q) => q.cx > o.x0 && q.cx < o.x1 && q.cz > o.z0 && q.cz < o.z1 && inside(o, q.cx, q.cz);
    const set = L.filter(o => o.keep = !!o.b.k || this.lit.has(o.b)); for (const o of L) if (!o.keep && set.some(q => over(o, q) || over(q, o))) o.keep = true;
  }
  // a building that has come down takes its water tank and its fire escape with it
  _gone() { const Z = new THREE.Matrix4().makeScale(0, 0, 0); this.fell = this.city.down.size; for (const b of this.city.down) { const L = this.on.get(b); if (!L) continue; for (const [m, i] of L) { m.setMatrixAt(i, Z); m.instanceMatrix.needsUpdate = true; } this.on.delete(b); } }

  step(dt, x, z, high) {
    if (this.city.down && this.city.down.size !== this.fell) this._gone();
    this.time.value = (this.time.value + dt) % 3600; if (this.high && high) this.high.value = high; if (this.at && Math.hypot(x - this.at[0], z - this.at[1]) < 8) return; this.at = [x, z];
    for (const c of this.cells) c.m.visible = Math.hypot(c.x - x, c.z - z) < c.far;
  }
}
