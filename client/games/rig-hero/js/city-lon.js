// London (trail k25): what it has that no other city here does, drawn over the plain town js/city.js makes from the map.
// Big Ben's clock, the pinnacles of Parliament, the London Eye turning, Tower Bridge to drive over, Nelson on his column with the four
// lions, the palace and its memorial, the screens of Piccadilly Circus, HMS Belfast, the railway and foot bridges, the arches of the
// road bridges; and in the streets red phone boxes, pillar boxes, bus stops, chimney pots and double yellow lines. By eye, in code:
// outlines and heights are the map's, the details are not surveyed, and every advert is for something made up.
//
// Positions are metres on the game's map (x east, z south, the whole town turned by 8 degrees). An angle is the way something runs:
// its long side points along (cos, sin) in x and z.
import * as THREE from "../vendor/three.module.min.js";
import { mason } from "./city-paris.js";
import { Kit, NewYork, adverts, arch, screenMaterial } from "./city-ny.js";

const hash = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
const STONE = [0.42, 0.35, 0.24], PALE = [0.60, 0.57, 0.50], STEEL = [0.55, 0.57, 0.59], DARK = [0.02, 0.023, 0.028], GOLD = [0.72, 0.46, 0.08], BRONZE = [0.055, 0.06, 0.05], RED = [0.46, 0.012, 0.016], BLUE = [0.10, 0.29, 0.44], SLATE = [0.085, 0.095, 0.11], WHITE = [0.78, 0.78, 0.75], WARM = [0.62, 0.42, 0.18], GREEN = [0.05, 0.13, 0.09];

// What the walls are made of: Portland stone and cream stucco in the West End and the City, stock brick and red brick by the yard
const PORTLAND = [[0.44, 0.41, 0.345], [0.39, 0.365, 0.31], [0.48, 0.45, 0.385], [0.34, 0.32, 0.275], [0.44, 0.375, 0.27]], STUCCO = [[0.56, 0.505, 0.39], [0.58, 0.55, 0.47], [0.52, 0.46, 0.35]], STOCK = [[0.40, 0.31, 0.19], [0.33, 0.25, 0.16], [0.46, 0.37, 0.24], [0.23, 0.18, 0.13]], REDS = [[0.36, 0.13, 0.08], [0.42, 0.17, 0.10], [0.29, 0.10, 0.07]], GLASSY = [[0.085, 0.105, 0.12], [0.05, 0.06, 0.07], [0.17, 0.18, 0.18], [0.075, 0.10, 0.095], [0.13, 0.105, 0.08]];
const bayKind = c => { const q = Math.sin(c * 12.9898) * 43758.5453; return q - Math.floor(q); }, NUM = [...Array(256).keys()], SASH = NUM.filter(c => bayKind(c) > 0.45 && bayKind(c) < 0.79), PIER = NUM.filter(c => bayKind(c) < 0.43), BAND = NUM.filter(c => bayKind(c) > 0.81);      // (js/buildings-high.js: which fronts a number gives an office block)
const southOf = [[-900, -420], [-400, -260], [400, -200], [1000, -110], [1500, 40], [2000, 190], [2560, 330]], south = (x, z) => { if (x < -900) return false; for (let i = 1; i < southOf.length; i++) { const [a, b] = southOf[i - 1], [c, d] = southOf[i]; if (x <= c) return z > b + (d - b) * (x - a) / (c - a); } return true; };

// the landmarks' own stone
const MARK = { bigben: STONE, parliament: STONE, victoria: STONE, abbey: [0.50, 0.47, 0.40], palace: [0.55, 0.52, 0.44], gallery: [0.48, 0.45, 0.38], paul: [0.53, 0.51, 0.45], white: [0.47, 0.42, 0.33], courts: [0.45, 0.42, 0.36], somerset: [0.50, 0.47, 0.41], county: [0.50, 0.47, 0.40], exchange: [0.48, 0.45, 0.38], bank: [0.45, 0.43, 0.38], guards: [0.47, 0.43, 0.34], martins: [0.55, 0.53, 0.47], monument: [0.53, 0.50, 0.44], market: [0.40, 0.33, 0.24], tate: [0.34, 0.23, 0.15], oxo: [0.30, 0.20, 0.14], globe: [0.64, 0.60, 0.50], via: [0.33, 0.24, 0.16], tower: [0.42, 0.37, 0.29] };

const GOTHIC = ["bigben", "parliament", "victoria", "abbey", "courts", "white", "monument", "tower"];      // (pointed and round-headed windows, and no columns)

const WIDE = [["NOVA COLA", "ICE COLD SINCE NEVER", "#c8102e", "#ffffff"], ["SKYLARK AIR", "WINDOW SEATS ONLY", "#0b4fa0", "#ffe14d"], ["MIND THE HEIST", "IN CINEMAS NOW", "#0a0a12", "#ffb02e"], ["LUMEN 9", "SEE EVERYTHING", "#5b1fb0", "#9bf6ff"], ["GRIPWELL", "TYRES THAT HOLD", "#f2b705", "#15171a"], ["CRUMPET & CO", "TOASTED ALL DAY", "#e2531b", "#fff3d6"], ["BROLLY", "IT WILL RAIN", "#07323a", "#5df0c0"], ["RIG HERO", "TAKE THE LONG WAY", "#1f3b24", "#ffb02e"]];
const TALL = [["WEST", "END", "THE MUSICAL", "#1b0f3b", "#ff5fa8"], ["MOXIE", "JEANS", "WEAR THEM OUT", "#14233c", "#f3ead8"], ["ZEST", "SODA", "LEMON OR NOT", "#ffe100", "#0c7a3c"], ["VAULT", "WATCHES", "TIME IS MONEY", "#0c0c0e", "#d9b45b"], ["DINO", "NIGHTS", "LIVE ON STAGE", "#0f3d1e", "#d7ff5c"], ["GLOW", "BEAUTY", "LIGHTS UP", "#ff86a8", "#3a0018"], ["RUN", "FASTER", "STRIDE SHOES", "#f4f4f4", "#e01f26"], ["KETTLE", "ON", "A PROPER BREW", "#8c1a1a", "#ffe9b0"]];

// A place to build from: a along its long side, b across it, h up.
class Frame {
  constructor(K, x, y, z, ang) { this.K = K; this.x = x; this.y = y; this.z = z; this.a = ang; this.c = Math.cos(ang); this.s = Math.sin(ang); }
  X(a, b) { return this.x + a * this.c - b * this.s; } Z(a, b) { return this.z + a * this.s + b * this.c; }
  on(K) { return new Frame(K, this.x, this.y, this.z, this.a); }
  add(g, col, a, h, b, turn = 0) { this.K.add(g, col, this.X(a, b), this.y + h, this.Z(a, b), turn - this.a); return this; }
  box(a, h, b, w, t, d, col) { return this.add(new THREE.BoxGeometry(w, t, d), col, a, h + t / 2, b); }
  rod(a, h, b, r0, r1, t, col, n = 8) { return this.add(new THREE.CylinderGeometry(r1, r0, t, n), col, a, h + t / 2, b); }
  ball(a, h, b, r, col, sx = 1, sy = 1, sz = 1, n = 10) { const g = new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)); g.scale(sx, sy, sz); g.computeVertexNormals(); return this.add(g, col, a, h, b); }
  roof(a, h, b, w, d, t, col, top = 0) { const g = new THREE.CylinderGeometry(Math.SQRT1_2 * top, Math.SQRT1_2, t, 4, 1); g.rotateY(Math.PI / 4); g.scale(w, 1, d); g.computeVertexNormals(); return this.add(g, col, a, h + t / 2, b); }      // four slopes to a point
  // an outline [[along, up], ...] standing at (a, b), d thick; turn: 0 faces +b, PI faces -b, PI / 2 faces +a
  plate(P, a, h, b, d, col, turn = 0) { return this.add(new THREE.ExtrudeGeometry(new THREE.Shape(P.map(q => new THREE.Vector2(q[0], q[1]))), { depth: d, bevelEnabled: false, curveSegments: 4 }), col, a, h, b, turn); }
  beam(p, q, r, col, n = 6) { const A = new THREE.Vector3(this.X(p[0], p[2]), this.y + p[1], this.Z(p[0], p[2])), B = new THREE.Vector3(this.X(q[0], q[2]), this.y + q[1], this.Z(q[0], q[2])), l = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, l, n, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).divideScalar(l))); this.K.add(g, col, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return this; }
  // something a rig cannot drive through: w along, d across, up to h
  solid(city, a, b, w, d, h) { const P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(q => [this.X(a + q[0] / 2, b + q[1] / 2), this.Z(a + q[0] / 2, b + q[1] / 2)]), cx = this.X(a, b), cz = this.Z(a, b); P.forEach((p, i) => { const q = P[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]); let nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; if (nx * (p[0] - cx) + nz * (p[1] - cz) < 0) { nx = -nx; nz = -nz; } city._seg(p[0], p[1], q[0], q[1], nx, nz, this.y + h); }); return this; }
}

export class London {
  // What the map leaves out, before the town is built: which stone or brick each building is, and a slate roof for the small ones.
  static ready(D) {
    const B = (D.spots || {}).belfast;
    D.buildings = D.buildings.filter(b => { if (b.k || !B) return true; const x = b.p[0] / 10 - B[0] / 10, z = b.p[1] / 10 - B[1] / 10; return Math.abs(x * 0.995 + z * 0.1) > 105 || Math.abs(z * 0.995 - x * 0.1) > 16; });      // (the ship is drawn below)
    // what the map shows as a tower of some other kind where this file builds the real thing: the bridge's towers, the memorial, Nelson, Eros
    { const S = D.spots || {}, at = [["tower_n", 22], ["tower_s", 22], ["victoria", 16], ["nelson", 10], ["eros", 7]].filter(q => S[q[0]]); D.buildings = D.buildings.filter(b => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); } return !at.some(([k, r]) => Math.hypot((x0 + x1) / 2 - S[k][0], (z0 + z1) / 2 - S[k][1]) < r * 10 && Math.max(x1 - x0, z1 - z0) < 500) && !(b.m > 20 && Math.hypot(x0 + x1 - 47660, z0 + z1 - 3740) < 300); }); }      // (the last: a gatehouse's roof with no gatehouse under it)
    for (const b of D.buildings) {
      if (b.s === 6 && !b.k) { const x = b.p[0] / 10, z = b.p[1] / 10; if (x > -1410 && x < -1230 && z > -515 && z < -395) { b.k = "gallery"; b.s = 5; } else if (b.h > 14) b.s = 1; }      // (public buildings the map gives no style: windows, not blank walls)
      if (b.k) { const m = MARK[b.k]; if (m) b.t = m; if (b.s === 5 && GOTHIC.includes(b.k)) b.o = 1; if (b.r && b.rh && b.s !== 0 && b.k !== "market") b.slate = 1; if (b.k === "bigben" && b.m > 60) b.t = [0.13, 0.13, 0.12]; }
      if (b.k || b.t) continue; const x = b.p[0] / 10, z = b.p[1] / 10, r = hash(x, z), r2 = hash(z, x, 3), pick = L => L[Math.floor(r2 * L.length)], S = south(x, z), city = x > 700 && !S, west = x < -1500;
      let A = 0, n = b.p.length; for (let i = 0; i < n; i += 2) A += b.p[i] * b.p[(i + 3) % n] - b.p[(i + 2) % n] * b.p[i + 1]; A = Math.abs(A) / 200;
      if (b.s === 1 || b.s === 2) {
        const modern = b.h > 24 && r < (city ? 0.34 : 0.13); if (modern) { b.s = 0; b.t = pick(GLASSY); continue; }
        if (r2 < (S ? 0.68 : west ? 0.3 : city ? 0.3 : 0.42)) { b.s = 2; b.t = pick(S || r < 0.4 ? STOCK : REDS); }
        else { b.s = 1; b.t = pick(west || r < 0.22 ? STUCCO : PORTLAND); const q = r < 0.78 ? SASH : r < 0.975 ? PIER : BAND; b.c = q[Math.floor(hash(x, z, 7) * q.length)]; }
        if (!b.r && !b.m && A > 50 && A < 420 && n <= 16 && b.h < 24) { b.r = A < 180 ? "gabled" : "hipped"; b.rh = 2.2 + 1.6 * r; b.slate = 1; }
      } else if (b.s === 0) b.t = pick(GLASSY);
    }
  }

  constructor(city, Buf) {
    this.city = city; const Y = city.Y, D = city.data, by = this.by = {}; this.time = { value: 0 }; this.night = { value: city.night }; this.cells = []; this.on = new Map(); this.fell = 0; this.lit = new Set();
    this.still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; this.S = D.spots || {};
    for (const b of D.buildings) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 2) { const x = b.p[i] / 10, z = b.p[i + 1] / 10; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } b._b = [x0, z0, x1, z1]; if (b.k) (by[b.k] || (by[b.k] = [])).push(b); }
    this.grid = new Map(); for (const b of D.buildings) { if (b.m > 2.5) continue; const [x0, z0, x1, z1] = b._b; for (let i = Math.floor(x0 / 32); i <= Math.floor(x1 / 32); i++) for (let j = Math.floor(z0 / 32); j <= Math.floor(z1 / 32); j++) { const k = i + "," + j; let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(b); } }
    const two = THREE.DoubleSide, mat = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: two }), metal = this.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.3, side: two });
    mat.onBeforeCompile = sh => { mason(sh); sh.fragmentShader = sh.fragmentShader.replace("float sj = 0.0;", "diffuseColor.rgb *= 1.0 - 0.24 * smoothstep(0.28, 0.5, dot(diffuseColor.rgb, vec3(0.33)));"); };      // (cut stone, weathered)
    const byNight = (day, dark) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: two }); m.userData.night = this.night; m.onBeforeCompile = sh => { sh.uniforms.uNight = this.night; sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(" + day + ", " + dark + ", uNight);"); }; m.customProgramCacheKey = () => day + dark; return m; };
    const glow = this.glow = byNight("diffuseColor.rgb * 0.6", "diffuseColor.rgb * 1.6"), room = byNight("vec3(0.02, 0.025, 0.03)", "diffuseColor.rgb");      // lit things; great windows, dark by day
    city.mats.push(mat, metal, glow, room); this.K = new Kit(); this.M = new Kit(); this.G = new Kit(); this.L = new Kit();
    this._skyline(Buf); this._bigben(); this._parliament(); this._eye(); this._towerBridge(); this._trafalgar(); this._arch(); this._palace(); this._piccadilly(); this._paul(); this._belfast(); this._needle(); this._rail(); this._arches(); this._power(); this._street(); this._lines(); if (!city.low) { this._pots(); this._look(); }
    for (const [k, m, sh] of [[this.K, mat, true], [this.M, metal, true], [this.G, glow, false], [this.L, room, false]]) if (k.p.length) city._add(k.geometry(), m, sh);
    this._stays(); for (const b of D.buildings) delete b._b; this.K = this.M = this.G = this.L = this.grid = this.roads = null;
  }
  // the spot called n: [x, z] in metres, or null
  spot(n, i = 0) { const s = this.S[n]; return s && s.length > i * 2 + 1 ? [s[i * 2] / 10, s[i * 2 + 1] / 10] : null; }
  frame(K, x, z, ang, y = this.city.Y(x, z)) { return new Frame(K, x, y, z, ang); }
  water(x, z) { const W = this.city.data.water; if (!W) return false; const X = x * 10, Z = z * 10, inn = p => { let hit = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > Z) !== (p[j + 1] > Z) && X < (p[j] - p[i]) * (Z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit; return hit; }; return W.polys.some(w => inn(w.o) && !w.h.some(inn)); }
  // a picture on a flat board, both sides
  board(tex, x, y, z, w, h, ang, lit = true) { const m = lit ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }); m.userData.lit = true; this.city.mats.push(m); const g = new THREE.PlaneGeometry(w, h); g.rotateY(-ang); g.translate(x, y, z); this.city._add(g, m, false); return m; }
  tex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.city.texs.push(t); return t; }

  // ---------------------------------------------------------------- Big Ben: four clock faces, gilding, the lantern
  _bigben() {
    const x = -1136.8, z = 500.4, ang = 0.212, F = this.frame(this.K, x, z, ang), M = F.on(this.M), G = F.on(this.G), r = 6.72;
    const t = this.tex(256, 256, q => { q.fillStyle = "#6b4d17"; q.fillRect(0, 0, 256, 256); q.fillStyle = "#1d2a33"; for (const [a, b] of [[0, 0], [256, 0], [0, 256], [256, 256]]) { q.beginPath(); q.arc(a, b, 40, 0, 7); q.fill(); } q.beginPath(); q.arc(128, 128, 124, 0, 7); q.fillStyle = "#b8892b"; q.fill(); q.beginPath(); q.arc(128, 128, 114, 0, 7); q.fillStyle = "#f6efd6"; q.fill(); q.strokeStyle = "#16324a"; q.lineWidth = 4; for (const a of [112, 84, 40]) { q.beginPath(); q.arc(128, 128, a, 0, 7); q.stroke(); }
      q.fillStyle = "#16324a"; q.font = "bold 26px Georgia, serif"; q.textAlign = "center"; q.textBaseline = "middle"; ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"].forEach((s, i) => { q.save(); q.translate(128, 128); q.rotate(i * Math.PI / 6); q.fillText(s, 0, -97); q.restore(); }); for (let i = 0; i < 12; i++) { q.lineWidth = 1.5; q.beginPath(); q.moveTo(128, 128); q.lineTo(128 + Math.sin(i * 0.5236) * 84, 128 - Math.cos(i * 0.5236) * 84); q.stroke(); }
      q.lineCap = "round"; q.strokeStyle = "#0b1a26"; q.lineWidth = 11; q.beginPath(); q.moveTo(128, 128); q.lineTo(128 + 52 * Math.sin(5.1), 128 - 52 * Math.cos(5.1)); q.stroke(); q.lineWidth = 7; q.beginPath(); q.moveTo(128, 128); q.lineTo(128 + 92 * Math.sin(0.95), 128 - 92 * Math.cos(0.95)); q.stroke(); });
    for (let k = 0; k < 4; k++) { const a = ang + k * Math.PI / 2, nx = -Math.sin(a), nz = Math.cos(a), m = this.board(t, x + nx * (r + 0.16), F.y + 54.6, z + nz * (r + 0.16), 8.4, 8.4, a); m.color.setScalar(0.8 + 0.5 * this.city.night); m.side = THREE.FrontSide; }
    for (const a of [-1, 1]) for (const b of [-1, 1]) { F.rod(a * 6.5, 46, b * 6.5, 0.75, 0.75, 16, STONE, 8); M.rod(a * 6.5, 62, b * 6.5, 0.75, 0.02, 4.4, GOLD, 8); }
    F.box(0, 48.1, 0, 14.4, 0.7, 14.4, STONE); M.box(0, 60.2, 0, 14.6, 0.5, 14.6, GOLD); for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) { M.rod(i * 1.45, 60.7, s * 7, 0.18, 0.02, 1.5, GOLD, 4); M.rod(s * 7, 60.7, i * 1.45, 0.18, 0.02, 1.5, GOLD, 4); }
    for (let k = 0; k < 4; k++) for (let i = -2; i <= 2; i++) F.add(new THREE.BoxGeometry(0.5, 36, 0.34), STONE, [i * 2.5, 6.7, i * 2.5, -6.7][k], 29, [6.7, i * 2.5, -6.7, i * 2.5][k], k % 2 ? Math.PI / 2 : 0);      // the piers that run up it
    G.box(0, 70.9, 0, 4.8, 2.6, 4.8, [0.9, 0.75, 0.4]); M.rod(0, 88, 0, 0.3, 0.05, 6, GOLD, 6); M.ball(0, 90.6, 0, 0.55, GOLD); this.ben = [x, z];
  }
  // rows of stone pinnacles along the walls of a Gothic building: every `step` metres, h high
  _pinnacles(list, step, h, top, col = STONE) {
    const K = new Kit(), L = []; K.box(0, -0.5, 0, 0.27, 0.72, 0.27, col); K.rod(0, 0.22, 0, 0.18, 0.01, 0.72, col, 4, Math.PI / 4); K.box(0, 0.16, 0, 0.34, 0.08, 0.34, col);
    for (const b of list) this.walls(b, (ax, az, bx, bz, l, nx, nz) => { if (l < 5) return; const n = Math.max(1, Math.round(l / step)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = ax + (bx - ax) * t + nx * 0.2, z = az + (bz - az) * t + nz * 0.2; L.push({ x, y: this.city.Y(x, z) + b.h - (b.rh || 0), z, r: Math.atan2(nx, nz), s: h * (0.85 + 0.3 * (i % 2)) }); } });
    this._many(K.geometry(), L, 384, top, false);
  }
  _parliament() {
    const P = (this.by.parliament || []).filter(b => !b.m && b.h > 20), V = (this.by.victoria || []), A = (this.by.abbey || []).filter(b => !b.m && b.h > 20), C = (this.by.courts || []).filter(b => !b.m && b.h > 20);
    this._pinnacles(P.concat(C), 6.5, 2.6, 700); this._pinnacles(A, 6, 3.2, 700, PALE);
    if (V.length) { const F = this.frame(this.K, -1217.8, 757.9, 0.225), M = F.on(this.M); for (const a of [-1, 1]) for (const b of [-1, 1]) { F.rod(a * 9.6, 0, b * 9.6, 2.1, 2, 70, STONE, 8); F.rod(a * 9.6, 70, b * 9.6, 2.1, 0.1, 8, STONE, 8); M.ball(a * 9.6, 78.4, b * 9.6, 0.5, GOLD); } F.box(0, 62.6, 0, 20.6, 1.6, 20.6, STONE); F.roof(0, 63, 0, 16, 16, 7, SLATE, 0.3); M.rod(0, 70, 0, 0.35, 0.16, 28, STEEL, 6); this._flags.push([F.x, F.y + 94, F.z, 9, 4.6, -0.4]); }
  }
  get _flags() { return this.fl || (this.fl = []); }

  // ---------------------------------------------------------------- the London Eye: 120 m across, 32 cabins, turning
  _eye() {
    const s = this.spot("eye"); if (!s) return; const C = this.city, ang = 1.862, R = 60, H = 73, y0 = C.Y(s[0], s[1]), F = this.frame(this.K, s[0], s[1], ang, y0), K = new Kit(), W = [0.72, 0.74, 0.76], N = 32;
    const ring = (r, o, t, n = 96) => { const g = new THREE.TorusGeometry(r, t, 5, n); g.translate(0, 0, o); K.add(g, W); }; ring(R, -1.9, 0.22); ring(R, 1.9, 0.22); ring(R - 3.4, 0, 0.3);
    const bar = (a, b, r, n = 4) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, l, n, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).divideScalar(l))); K.add(g, W, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
    const p = (r, a, o) => [Math.cos(a) * r, Math.sin(a) * r, o], st = Math.PI * 2 / 64;
    for (let i = 0; i < 64; i++) { const a = i * st; bar(p(R, a, -1.9), p(R, a, 1.9), 0.1, 3); bar(p(R, a, i % 2 ? 1.9 : -1.9), p(R - 3.4, a + st / 2, 0), 0.11, 3); bar(p(R - 3.4, a + st / 2, 0), p(R, a + st, i % 2 ? 1.9 : -1.9), 0.11, 3); bar(p(R - 3.4, a, 0), p(1.5, a + 0.1, i % 2 ? 4 : -4), 0.055, 3); }
    { const g = new THREE.CylinderGeometry(1.7, 1.7, 12, 16); g.rotateX(Math.PI / 2); K.add(g, W); }
    for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * Math.PI * 2, q = p(R + 2.7, a, 0), g = new THREE.SphereGeometry(1, 12, 8); g.scale(2.05, 2.05, 3.9); g.computeVertexNormals(); K.add(g, [0.10, 0.15, 0.19], ...q); for (const o of [-1.5, 1.5]) { const t = new THREE.TorusGeometry(2.1, 0.11, 4, 14); K.add(t, W, q[0], q[1], o); } }
    const g = this.wheel = new THREE.Group(); g.position.set(s[0], y0 + H, s[1]); g.rotation.y = -ang; const spin = this.spin = new THREE.Group(); g.add(spin); C.group.add(g); const m = new THREE.Mesh(K.geometry(), this.metal); m.castShadow = !C.low; spin.add(m);
    { const r = new THREE.TorusGeometry(R - 0.3, 0.16, 4, 96); r.setAttribute("color", new THREE.BufferAttribute(new Float32Array(r.attributes.position.count * 3).map((_, i) => [1.1, 0.06, 0.22][i % 3]), 3)); const e = new THREE.Mesh(r, this.glow); spin.add(e); }
    // the legs stand on the bank behind it
    let b = this.water(F.X(0, 26), F.Z(0, 26)) ? -1 : 1; for (const q of [-1, 1]) { const x = F.X(q * 27, b * 23), z = F.Z(q * 27, b * 23), y = C.Y(x, z) - y0 - 1; F.beam([0, H, b * 6], [q * 27, y, b * 23], 1.15, W, 10); C._dot(x, z, 1.9, y0 + 8); F.rod(q * 27, y, b * 23, 2.2, 1.9, 2.2, PALE, 10); } for (const q of [-1, 1]) F.beam([0, H, b * 6], [q * 9, 2, b * 46], 0.14, W, 4); F.box(0, H - 1, b * 6, 3, 2, 3, W); F.box(0, 0.1, b * 7, 46, 1, 7, STEEL); F.box(0, -4, 0, 40, 4.6, 12, [0.3, 0.3, 0.3]);
  }

  // ---------------------------------------------------------------- Tower Bridge: the road goes through both towers
  _towerBridge() {
    const n = this.spot("tower_n"), s = this.spot("tower_s"), C = this.city; if (!n || !s) return; const ang = Math.atan2(s[1] - n[1], s[0] - n[0]), L = Math.hypot(s[0] - n[0], s[1] - n[1]), wy = C.data.water ? C.data.water.y : 0, TS = [0.47, 0.42, 0.33], TP = [0.58, 0.54, 0.45], W = 19, A = 15, hw = 5.3;
    const gate = [[-W / 2, 0], [-hw, 0], [-hw, 6.4]]; for (let i = 1; i < 12; i++) { const a = Math.PI * (1 - i / 12); gate.push([Math.cos(a) * hw, 6.4 + Math.sin(a) * 4.6]); } gate.push([hw, 6.4], [hw, 0], [W / 2, 0], [W / 2, 14], [-W / 2, 14]);
    for (const q of [n, s]) {
      const F = this.frame(this.K, q[0], q[1], ang), M = F.on(this.M), I = F.on(this.L); F.box(0, wy - 3 - F.y, 0, 25, F.y - wy + 2.3, 46, TS);
      F.plate(gate, -A / 2, 0, 0, A, TS, Math.PI / 2); F.box(0, 14, 0, A - 0.6, 29, W - 0.6, TS); for (const h of [13.6, 23, 32.6, 42.4]) F.box(0, h, 0, A + 0.5, 0.8, W + 0.5, TP);
      for (const e of [-1, 1]) { F.solid(C, 0, e * (hw + W / 2) / 2, A, W / 2 - hw, 14);
        for (const h of [15.4, 24.6, 34.2]) { for (const k of [-4.4, 0, 4.4]) { F.plate(arch(3.1, 6.4, 6), e * (A / 2 - 0.25), h, k, 0.16, TP, e * Math.PI / 2); I.plate(arch(2.3, 5.5, 6), e * (A / 2 - 0.08), h + 0.4, k, 0.16, WARM, e * Math.PI / 2); } for (const k of [-2.9, 2.9]) { F.plate(arch(2.8, 6.4, 6), k, h, e * (W / 2 - 0.25), 0.16, TP, e > 0 ? 0 : Math.PI); I.plate(arch(2, 5.5, 6), k, h + 0.4, e * (W / 2 - 0.08), 0.16, WARM, e > 0 ? 0 : Math.PI); } }
        F.plate([[-4, 0], [4, 0], [4, 3.5], [0, 10], [-4, 3.5]], e * (A / 2 - 0.9), 43, 0, 1, TP, e * Math.PI / 2); F.plate([[-3.4, 0], [3.4, 0], [3.4, 3], [0, 9], [-3.4, 3]], 0, 43, e * (W / 2 - 0.9), 1, TP, e > 0 ? 0 : Math.PI);
        for (const k of [-1, 1]) { const a = e * (A / 2 - 0.3), b = k * (W / 2 - 0.3); F.rod(a, 0, b, 1.9, 1.75, 47, TS, 8); for (const h of [13.4, 32.4, 46.4]) F.rod(a, h, b, 2.15, 2.15, 0.8, TP, 8); F.rod(a, 47.2, b, 1.8, 0.1, 9.4, SLATE, 8); M.rod(a, 56.4, b, 0.14, 0.05, 2.6, GOLD, 5); C._dot(F.X(a, b), F.Z(a, b), 1.9, F.y + 47); } }
      F.roof(0, 43, 0, A - 2.4, W - 2.4, 16, SLATE, 0.14); M.rod(0, 59, 0, 0.5, 0.05, 6.5, GOLD, 6);
    }
    // the walkways high between them, the chains either side, the rails of the road
    const F = this.frame(this.M, (n[0] + s[0]) / 2, (n[1] + s[1]) / 2, ang), y = F.y, E = L / 2, G = F.on(this.G), sky = [0.16, 0.38, 0.52], deckY = a => C.Y(F.X(a, 0), F.Z(a, 0)) - y;
    for (const b of [-5.6, 5.6]) { for (const h of [37, 41.6]) F.box(0, h, b, L - A + 1, 0.7, 3, sky); const m = Math.round((L - A) / 4.4); for (let i = 0; i < m; i++) { const a0 = -(L - A) / 2 + (L - A) * i / m, a1 = a0 + (L - A) / m; for (const o of [-1.4, 1.4]) { F.beam([a0, 37.5, b + o], [a1, 41.8, b + o], 0.13, WHITE, 4); F.beam([a0, 41.8, b + o], [a1, 37.5, b + o], 0.13, WHITE, 4); } } G.box(0, 41.3, b, L - A, 0.12, 2.6, [0.5, 0.6, 0.75]); }
    for (const e of [-1, 1]) for (const b of [-8.3, 8.3]) { const far = E + 80, N = 16, low = 0.62, at = u => [e * (E + A / 2 + (far - E - A / 2) * u), (u < low ? 5 + 34 * Math.pow(1 - u / low, 1.9) : 5 + 15 * Math.pow((u - low) / (1 - low), 1.6)) + deckY(e * (E + 40)), b], thick = u => 2.6 * Math.sin(Math.PI * (u < low ? u / low : (u - low) / (1 - low))) + 0.25;
      for (let i = 0; i < N; i++) { const p = at(i / N), q = at((i + 1) / N), t0 = thick(i / N), t1 = thick((i + 1) / N); F.beam(p, q, 0.34, sky, 5); F.beam([p[0], p[1] - t0, b], [q[0], q[1] - t1, b], 0.34, sky, 5); F.beam([p[0], p[1] - t0, b], q, 0.12, WHITE, 4); if (i) { F.beam(p, [p[0], deckY(p[0]) + 1, b], 0.09, WHITE, 4); } } }
    for (const b of [-9.1, 9.1]) for (let a = -E - 78; a < E + 78; a += 6) { const m = a + 3; if (Math.abs(Math.abs(m) - E) < A / 2 + 2 || !this.water(F.X(m, b * 1.25), F.Z(m, b * 1.25))) continue; F.box(m, deckY(m) + 0.25, b, 6.05, 0.9, 0.16, Math.round(a / 6) % 2 ? sky : [0.19, 0.44, 0.58]); F.box(m, deckY(m) + 1.15, b, 6.05, 0.14, 0.3, WHITE); }
  }

  // ---------------------------------------------------------------- Trafalgar Square: Nelson, his lions, the fountains' bowls
  _lion(F, a, b, turn) {      // lying, head up, looking outward along `turn`
    const c = Math.cos(turn), s = Math.sin(turn), P = (u, v) => [a + u * c - v * s, b + u * s + v * c], ball = (u, h, v, r, sx, sy, sz) => { const [p, q] = P(u, v), g = new THREE.SphereGeometry(r, 9, 7); g.scale(sx, sy, sz); g.computeVertexNormals(); F.add(g, BRONZE, p, h, q, -turn); };
    { const [p, q] = P(0, 0); F.add(new THREE.BoxGeometry(6.6, 2.3, 2.9), [0.36, 0.35, 0.33], p, 1.15, q, -turn); }
    ball(-0.9, 3.2, 0, 0.95, 2.1, 0.95, 1); ball(-2.1, 3.25, 0, 1.05, 1, 1, 1.1); ball(0.8, 3.7, 0, 1.05, 0.95, 1.3, 1); ball(1.2, 4.75, 0, 0.95, 0.9, 1.1, 1.08); ball(1.85, 4.7, 0, 0.55, 1.15, 0.9, 0.9); for (const o of [-0.6, 0.6]) { ball(1.9, 2.6, o, 0.3, 3, 1, 1); ball(-1.8, 2.7, o * 1.5, 0.45, 1.7, 1, 0.8); }
    this.city._dot(F.X(a, b), F.Z(a, b), 2.2, F.y + 5);
  }
  _trafalgar() {
    const s = this.spot("nelson"); if (!s) return; const F = this.frame(this.K, s[0], s[1], -0.14, this.city.Y(s[0], s[1]) + 0.1), G = [0.45, 0.44, 0.41];
    for (let i = 0; i < 3; i++) F.box(0, i * 0.45, 0, 15 - i * 1.6, 0.45, 15 - i * 1.6, G); F.box(0, 1.35, 0, 6.6, 7.4, 6.6, G); F.box(0, 8.75, 0, 7.4, 0.8, 7.4, G); F.box(0, 9.5, 0, 5, 1.6, 5, G); for (const [a, b] of [[3.35, 0], [-3.35, 0], [0, 3.35], [0, -3.35]]) F.box(a, 3, b, a ? 0.14 : 5, 4.4, a ? 5 : 0.14, BRONZE);
    F.rod(0, 11.1, 0, 1.85, 1.5, 31, G, 20); for (let i = 0; i < 14; i++) { const t = i / 14 * 6.283; F.rod(Math.cos(t) * 1.68, 11.5, Math.sin(t) * 1.68, 0.16, 0.13, 30, [0.38, 0.37, 0.35], 4); } F.rod(0, 42, 0, 1.6, 2.4, 2.4, BRONZE, 12); F.box(0, 44.4, 0, 4.2, 0.7, 4.2, G); F.rod(0, 45.1, 0, 1.1, 0.95, 1.4, G, 12);
    F.rod(0, 46.5, 0, 0.75, 0.55, 2.7, PALE, 8); F.ball(0, 49.6, 0, 0.72, PALE, 1.2, 1.15, 0.8); F.ball(0, 50.8, 0, 0.4, PALE); F.box(0, 51, 0, 1.5, 0.35, 0.35, PALE); F.beam([0.7, 49, 0.2], [0.9, 46.6, 0.5], 0.06, PALE, 4);
    this.city._dot(s[0], s[1], 4.6, F.y + 45); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this._lion(F, a * 9.4, b * 9.4, Math.atan2(b, a));
    // the National Gallery's porch, looking down over the square
    { const Q = this.frame(this.K, -1306.5, -403.6, -0.17), P = [0.50, 0.47, 0.40]; Q.box(0, 0, 3.4, 27, 2.6, 7.4, P); for (let i = 0; i < 4; i++) Q.box(0, 0, 7.4 + i * 0.5, 24, 2.1 - i * 0.55, 0.5, P); for (let i = 0; i < 8; i++) { Q.rod(-11.9 + i * 3.4, 2.6, 6, 0.72, 0.6, 11.2, P, 12); Q.box(-11.9 + i * 3.4, 13.5, 6, 1.7, 0.5, 1.7, P); } Q.box(0, 14, 3.2, 27, 1.7, 7.4, P); Q.plate([[-13.9, 0], [13.9, 0], [0, 4.4]], 0, 15.7, 0, 7.2, P, 0); Q.solid(this.city, 0, 4.6, 27, 9, 14); }
    for (const w of this.city.data.water ? this.city.data.water.polys : []) { let x = 0, z = 0; const n = w.o.length / 2; for (let i = 0; i < n; i++) { x += w.o[i * 2] / 10 / n; z += w.o[i * 2 + 1] / 10 / n; } const d = Math.hypot(x - s[0], z - s[1]); if (d > 90 || n < 5) continue; const Q = this.frame(this.K, x, z, 0), y = (w.y === undefined ? this.city.data.water.y : w.y) - Q.y; Q.rod(0, y, 0, 1, 0.7, 2.6, G, 10); Q.rod(0, y + 2.6, 0, 0.8, 3.1, 0.9, G, 18); Q.rod(0, y + 3.5, 0, 0.5, 0.4, 1.5, G, 8); Q.rod(0, y + 5, 0, 0.4, 1.5, 0.5, G, 14); Q.rod(0, y + 5.4, 0, 0.22, 0.05, 2.6, [0.8, 0.86, 0.9], 6); }
  }

  // ---------------------------------------------------------------- Admiralty Arch, across the top of the Mall
  _along(x, z) { this.nearest = null; const q = this._onStreet(x, z) || this.nearest; this.nearest = null; return q; }
  _arch() {
    const s = this.spot("arch"), v = this.spot("victoria"); if (!s || !v) return; const q = this._along(s[0] - 7, s[1] - 1) || { x: s[0], z: s[1], tx: -0.88, tz: 0.48 }, ang = Math.atan2(q.tz, q.tx), F = this.frame(this.K, q.x, q.z, ang), M = F.on(this.L), D = 13, w = 30, P = [0.53, 0.50, 0.43], gap = 7.1, r = 3.1;
    // three arches for the road, a lane through each, and a small one either side to walk through
    const hole = (c, r, h) => { const o = [[c - r, -1.4], [c - r, h]]; for (let i = 1; i < 10; i++) { const a = Math.PI * (1 - i / 10); o.push([c + Math.cos(a) * r, h + Math.sin(a) * r]); } o.push([c + r, h], [c + r, -1.4]); return o; }, side = gap + r + 4.5;
    F.plate([[-w, -1.4], ...hole(-side, 1.8, 3.6), ...hole(-gap, r, 7.4), ...hole(0, r, 7.4), ...hole(gap, r, 7.4), ...hole(side, 1.8, 3.6), [w, -1.4], [w, 13], [-w, 13]], -D / 2, 0, 0, D, P, Math.PI / 2); F.box(0, 13, 0, D + 1.2, 1, w * 2 + 1.2, PALE); F.box(0, 14, 0, D, 8, w * 2, P); F.box(0, 22, 0, D + 0.9, 0.9, w * 2 + 0.9, PALE);
    for (const e of [-1, 1]) { for (let b = -w + 3; b <= w - 2; b += 4) { M.box(e * (D / 2 + 0.03), 15.4, b, 0.08, 4, 1.7, WARM); F.box(e * (D / 2 + 0.2), 14, b + 2, 0.5, 8, 0.8, PALE); } F.solid(this.city, 0, e * (side + 1.8 + w) / 2, D, w - side - 1.8, 22); F.solid(this.city, 0, e * (gap + r + side - 1.8) / 2, D, side - 1.8 - gap - r, 22); F.solid(this.city, 0, e * gap / 2, D, gap - 2 * r, 22); }
    this.mall = [F.x, F.z, v[0], v[1]];
  }

  // ---------------------------------------------------------------- Buckingham Palace and the memorial in front of it; flags down the Mall
  _palace() {
    const v = this.spot("victoria"), K = this.K; if (v) {
      const F = this.frame(K, v[0], v[1], 0.48, this.city.Y(v[0], v[1]) + 0.1), M = F.on(this.M), W = [0.50, 0.485, 0.44]; for (let i = 0; i < 4; i++) F.rod(0, i * 0.5, 0, 13 - i * 1.7, 13 - i * 1.7, 0.5, W, 32); F.rod(0, 2, 0, 5, 4.4, 5, W, 12); F.box(0, 7, 0, 5, 4, 5, W); F.rod(0, 11, 0, 2.2, 1.5, 5.4, W, 12);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); F.ball(c * 3, 8.6, s * 3, 1.2, W, 1, 1.7, 1); F.ball(c * 3, 11, s * 3, 0.55, W); F.rod(c * 9, 2, s * 9, 1.1, 0.9, 1.6, W, 8); F.ball(c * 9, 4.4, s * 9, 0.9, BRONZE, 1.2, 1.2, 0.9); }
      M.ball(0, 17, 0, 0.8, GOLD); M.rod(0, 17, 0, 0.9, 0.4, 3.6, GOLD, 8); M.ball(0, 21, 0, 0.5, GOLD); for (const s of [-1, 1]) M.plate([[0, 0], [2.8 * s, 2.6], [2.2 * s, 0.2], [0.2 * s, -1.6]], 0, 19.3, 0, 0.2, GOLD, 0); M.beam([0, 20, 0], [0.9, 22.6, 0], 0.12, GOLD, 5); this.city._dot(v[0], v[1], 11.5, F.y + 20);
    }
    const P = (this.by.palace || []).filter(b => !b.m && b.h > 20).sort((a, b) => Math.hypot(a._b[0] + a._b[2] + 4462, a._b[1] + a._b[3] - 521) - Math.hypot(b._b[0] + b._b[2] + 4462, b._b[1] + b._b[3] - 521))[0]; if (!P || !v) return;
    // the front: pilasters, three pediments, the balcony, a flag
    let best = null; this.walls(P, (ax, az, bx, bz, l, nx, nz) => { const d = nx * (v[0] - (ax + bx) / 2) + nz * (v[1] - (az + bz) / 2); if (d > 0 && l > 8 && nx * (v[0] + 2326) + nz * (v[1] - 312) > 60) { const t = Math.atan2(bz - az, bx - ax); for (let i = 0, n = Math.round(l / 4.4); i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; K.add(new THREE.BoxGeometry(0.85, 14, 0.7), PALE, x + nx * 0.3, this.city.Y(x, z) + 14, z + nz * 0.3, -t); } if (!best || l > best.l) best = { ax, az, bx, bz, l, nx, nz }; } });
    const cx = -2326.3, cz = 312.4, ang = 62.2 * Math.PI / 180, F = this.frame(K, cx, cz, ang), e = -Math.sin(ang) * (v[0] - cx) + Math.cos(ang) * (v[1] - cz) > 0 ? 1 : -1, f = e > 0 ? 0 : Math.PI;
    for (const [a, w] of [[0, 20], [-46, 14], [46, 14]]) F.plate([[-w / 2, 0], [w / 2, 0], [0, w * 0.2]], a, 22.6, e * 12.9, 1, PALE, f); F.box(0, 22.2, 0, 109, 0.9, 27, PALE); F.box(0, 7.2, e * 13.4, 16, 0.7, 2.6, PALE); F.box(0, 7.9, e * 14.6, 16, 1, 0.2, PALE); for (let i = 0; i < 27; i++) F.box(-52 + i * 4, 23.1, e * 13, 0.7, 1.2, 0.5, PALE);
    F.rod(0, 24, 0, 0.16, 0.1, 15, WHITE, 6); this._flags.push([F.x, F.y + 36.6, F.z, 6, 3, 0.5]);
    if (this.mall) { const [x0, z0, x1, z1] = this.mall, l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l; for (let d = 34; d < l - 40; d += 34) for (const s of [-1, 1]) { let q = this._along(x0 + tx * d, z0 + tz * d); if (!q) continue; for (let o = q.w + 1; o < q.w + 12; o += 0.5) { const x = q.x - tz * o * s, z = q.z + tx * o * s, y = this.city.walkY(x, z); if (!Number.isFinite(y) || this.inside(x, z)) continue; this.M.rod(x, y, z, 0.1, 0.07, 9, WHITE, 6); this.M.ball(x, y + 9.1, z, 0.18, GOLD, 1, 1, 1, 6); this.city._dot(x, z, 0.14, y + 9); this._flags.push([x - tx * 0.95, y + 6.9, z - tz * 0.95, 1.75, 3.6, Math.atan2(tz, tx), 1]); break; } } }
  }
  _flagMesh() {      // the Union flag, flying or hung
    const t = this.tex(256, 128, q => { q.fillStyle = "#00247d"; q.fillRect(0, 0, 256, 128); const X = (w, c, o) => { q.strokeStyle = c; q.lineWidth = w; q.beginPath(); q.moveTo(0, o); q.lineTo(256, 128 + o); q.moveTo(256, o); q.lineTo(0, 128 + o); q.stroke(); }; X(26, "#fff", 0); X(9, "#cf142b", 0); q.fillStyle = "#fff"; q.fillRect(107, 0, 42, 128); q.fillRect(0, 43, 256, 42); q.fillStyle = "#cf142b"; q.fillRect(115, 0, 26, 128); q.fillRect(0, 51, 256, 26); });
    const P = [], U = [], I = []; for (const [x, y, z, w, h, a, hung] of this._flags) { const n = 6, c = Math.cos(a), s = Math.sin(a), b = P.length / 3; for (let i = 0; i <= n; i++) for (const k of [0, 1]) { const u = i / n, wave = Math.sin(u * 5 + x) * 0.09 * w * (hung ? 0.3 : u), ox = hung ? (u - 0.5) * w : u * w; P.push(x + c * ox - s * wave, y + (k - 0.5) * h - (hung ? 0 : u * 0.08 * w), z + s * ox + c * wave); U.push(...(hung ? [1 - k, u] : [u, k])); if (i && !k) { const j = b + i * 2; I.push(j - 2, j, j - 1, j, j + 1, j - 1); } } }
    if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.85 }); this.city.mats.push(m); this.city._add(g, m, false);
  }

  // ---------------------------------------------------------------- Piccadilly Circus: the wall of screens, and Eros on his fountain
  _piccadilly() {
    const s = this.spot("eros"), C = this.city; if (!s) return; const K = this.K, F = this.frame(K, s[0], s[1], 0, C.Y(s[0], s[1]) + 0.1), M = F.on(this.M);
    for (let i = 0; i < 4; i++) F.add(new THREE.CylinderGeometry(6.2 - i * 0.9, 6.2 - i * 0.9, 0.35, 8), [0.4, 0.39, 0.37], 0, 0.17 + i * 0.35, 0); F.rod(0, 1.4, 0, 1.9, 2.5, 1.3, BRONZE, 8); F.rod(0, 2.7, 0, 1.1, 0.8, 1.8, BRONZE, 8); F.rod(0, 4.5, 0, 0.7, 1.5, 0.6, BRONZE, 8); F.rod(0, 5.1, 0, 0.5, 0.3, 1.5, BRONZE, 8); { const A = [0.5, 0.52, 0.53]; M.beam([0, 6.6, 0], [0.25, 7.7, 0], 0.14, A, 6); M.beam([0.25, 7.7, 0], [-0.9, 7.9, 0], 0.11, A, 5); M.ball(0.4, 8.2, 0, 0.3, A, 0.8, 1.6, 0.7); M.ball(0.6, 8.95, 0, 0.19, A); M.beam([0.5, 8.5, 0], [1.3, 8.9, 0.1], 0.07, A, 5); for (const q of [-1, 1]) M.plate([[0, 0], [-1, 1.2], [-1.4, 0.5], [-0.5, -0.3]], 0.3, 8.4, q * 0.15, 0.05, A, q * 0.5); const bow = new THREE.TorusGeometry(0.6, 0.035, 4, 12, 3); bow.rotateZ(-1.5); M.add(bow, A, 1.25, 8.9, 0.1); } C._dot(s[0], s[1], 6, F.y + 8);
    const pos = [], ad = [], idx = []; let n = 0;
    const panel = (cx, y, cz, nx, nz, w, h) => { const rx = nz, rz = -nx, tall = h > w * 1.05 ? 1 : 0, i = pos.length / 3; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(cx + rx * a * w / 2, y + b * h, cz + rz * a * w / 2); ad.push((a + 1) / 2, b, n, tall); } idx.push(i, i + 1, i + 2, i, i + 2, i + 3); n++; K.box(cx - nx * 0.5, y - 0.4, cz - nz * 0.5, w + 0.8, h + 0.8, 0.5, DARK, Math.atan2(nx, nz)); };
    for (const b of C.data.buildings) { if (b.m > 2.5 || b.h < 12 || b.k) continue; const [x0, z0, x1, z1] = b._b; if (x0 > s[0] + 85 || x1 < s[0] - 85 || z0 > s[1] + 20 || z1 < s[1] - 85) continue;
      this.walls(b, (ax, az, bx, bz, l, nx, nz) => { const mx = (ax + bx) / 2, mz = (az + bz) / 2, dx = s[0] - mx, dz = s[1] - mz, d = Math.hypot(dx, dz); if (l < 4 || d > 78 || mz > s[1] - 6 || (nx * dx + nz * dz) / d < 0.5 || this.inside(mx + nx * 3, mz + nz * 3) || this.inside(mx + nx * 14, mz + nz * 14)) return; const g = C.Y(mx, mz), top = Math.min(b.h - 1.5, 24); let y = 5.4; for (let k = 0; y < top - 4 && k < 3; k++) { const w = l * 0.95, h = Math.min(top - y, w > 14 ? w * 0.5 : w * (k ? 0.9 : 1.5), 15); if (h < 3) break; this.lit.add(b); panel(mx + nx * 0.75, g + y, mz + nz * 0.75, nx, nz, w, h); y += h + 1; } }); }
    this.screens = n; if (!n) return; const map = adverts(C.low, WIDE, TALL), m = screenMaterial(map, this.time, this.night, this.still); C.mats.push(m); C.texs.push(map);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("aAd", new THREE.BufferAttribute(new Float32Array(ad), 4)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); C._add(g, m, false);
  }

  // ---------------------------------------------------------------- St Paul's: the ring of columns under the dome, the west front
  _paul() {
    if (!this.by.paul) return; const F = this.frame(this.K, 823.2, -766, 0), M = F.on(this.M), P = [0.56, 0.54, 0.48], LEAD = [0.27, 0.31, 0.34];
    for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; F.rod(Math.cos(a) * 18.4, 42, Math.sin(a) * 18.4, 0.75, 0.62, 10.4, P, 8); } F.add(new THREE.CylinderGeometry(19.6, 19.6, 1.3, 32), P, 0, 53, 0);
    { const g = new THREE.SphereGeometry(16.6, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 1.2, 1); g.computeVertexNormals(); F.add(g, LEAD, 0, 65.6, 0); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; let p = null; for (let k = 0; k <= 7; k++) { const t = k / 7 * 1.45, q = [Math.cos(a) * 16.7 * Math.cos(t), 65.6 + Math.sin(t) * 20.1, Math.sin(a) * 16.7 * Math.cos(t)]; if (p) F.beam(p, q, 0.26, [0.34, 0.38, 0.41], 4); p = q; } } }
    F.rod(0, 84.6, 0, 3.4, 3.2, 2, P, 12); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; F.rod(Math.cos(a) * 2.5, 86.6, Math.sin(a) * 2.5, 0.4, 0.4, 8, P, 6); } F.rod(0, 86.6, 0, 1.9, 1.9, 8, P, 10); F.rod(0, 94.6, 0, 3, 3, 0.8, P, 12); { const g = new THREE.SphereGeometry(2.4, 12, 6, 0, 6.3, 0, 1.57); F.add(g, LEAD, 0, 95.4, 0); } M.rod(0, 97.6, 0, 0.5, 0.3, 4, GOLD, 8); M.ball(0, 103, 0, 1.5, GOLD); M.rod(0, 104, 0, 0.22, 0.18, 7, GOLD, 5); M.box(0, 108, 0, 0.3, 0.4, 3.4, GOLD);
    // the west front looks down Ludgate Hill (-x)
    const x = -81, f = -84.6; for (const h of [0.9, 17]) { for (let i = -5; i <= 5; i += 1) if (i % 2 || h < 10) F.rod(f - 2.4, h, i * 2.9, 0.95, 0.8, h < 10 ? 14 : 11, P, 10); F.box(f - 1.4, h + (h < 10 ? 14 : 11), 0, 4.6, 1.5, 33, P); } for (let i = -4; i <= 4; i += 2) this.L.box(F.x + f - 0.15, F.y + 1, F.z + i * 2.9, 0.2, i ? 5 : 8, i ? 1.9 : 3.2, WARM); F.plate([[-12, 0], [12, 0], [0, 6]], f - 3.2, 29.5, 0, 3, P, -Math.PI / 2); for (let i = 0; i < 5; i++) F.box(f - 4 - i * 0.7, 0, 0, 1.5, 0.95 - i * 0.18, 34 + i * 1.4, P);
    for (const s of [-1, 1]) { const b = s * 21; F.box(x + 5, 29, b, 10.5, 9, 10.5, P); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.39; F.rod(x + 5 + Math.cos(a) * 4.4, 38, b + Math.sin(a) * 4.4, 0.6, 0.55, 12, P, 8); } F.rod(x + 5, 38, b, 3.1, 3.1, 12, P, 8); F.rod(x + 5, 50, b, 5.3, 5.3, 1, P, 8); F.rod(x + 5, 51, b, 3.9, 2.6, 5, P, 8); F.ball(x + 5, 57, b, 2.7, LEAD, 1, 1.5, 1); M.rod(x + 5, 60.5, b, 0.5, 0.1, 4, GOLD, 6); }
  }

  // ---------------------------------------------------------------- HMS Belfast, moored above Tower Bridge
  _belfast() {
    const s = this.spot("belfast"), W = this.city.data.water; if (!s || !W) return; const F = this.frame(this.M, s[0], s[1], 0.1, W.y), A = [0.36, 0.42, 0.47], B = [0.16, 0.22, 0.28], D = [0.3, 0.25, 0.19], P = []; for (const [a, w] of [[-93, 2], [-88, 6], [-70, 8.4], [-20, 9.6], [30, 9.6], [65, 7], [85, 2.6], [94, 0.15]]) P.push([a, w]);
    const g = (k, h, lean) => P.map(([a, w]) => [a * (1 + lean), w * k]), low = g(0.84, 0, -0.03), up = g(1, 7, 0), pos = [], V = (p, h) => [F.X(p[0], p[1]) - F.x, h, F.Z(p[0], p[1]) - F.z];
    for (const e of [-1, 1]) for (let i = 1; i < P.length; i++) { const a = [low[i - 1][0], low[i - 1][1] * e], b = [low[i][0], low[i][1] * e], c = [up[i][0], up[i][1] * e], d = [up[i - 1][0], up[i - 1][1] * e], h0 = 6.4 + Math.max(0, up[i - 1][0]) * 0.02, h1 = 6.4 + Math.max(0, up[i][0]) * 0.02; pos.push(...V(a, -1), ...V(b, -1), ...V(c, h1), ...V(a, -1), ...V(c, h1), ...V(d, h0)); }
    { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); q.computeVertexNormals(); this.M.add(q, A, F.x, F.y, F.z); const k = []; for (let i = 1; i < P.length; i++) { const h0 = 6.3 + Math.max(0, up[i - 1][0]) * 0.02, h1 = 6.3 + Math.max(0, up[i][0]) * 0.02, a = [up[i - 1][0], -up[i - 1][1]], b = [up[i][0], -up[i][1]], c = [up[i][0], up[i][1]], d = [up[i - 1][0], up[i - 1][1]]; k.push(...V(a, h0), ...V(c, h1), ...V(b, h1), ...V(a, h0), ...V(d, h0), ...V(c, h1)); } const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.BufferAttribute(new Float32Array(k), 3)); t.computeVertexNormals(); this.M.add(t, D, F.x, F.y, F.z); }
    F.box(8, 6.4, 0, 74, 3, 12, A); F.box(20, 9.4, 0, 22, 4, 9, B); F.box(23, 13.4, 0, 12, 4, 8, A); F.box(23, 17.4, 0, 7, 2.6, 9.5, A); F.box(-28, 9.4, 0, 14, 3.4, 8, B); for (const a of [6, -14]) { const f = new THREE.CylinderGeometry(2.3, 2.7, 11, 14); f.scale(1.35, 1, 1); F.add(f, A, a, 15, 0); F.rod(a, 20, 0, 2.5, 2.5, 0.9, [0.03, 0.03, 0.03], 14); }
    for (const a of [14, -21]) { F.rod(a, 9, 0, 0.5, 0.25, 31, A, 6); for (const e of [-1, 1]) F.beam([a, 30, 0], [a - 4, 9, e * 4], 0.25, A, 5); F.box(a, 29, 0, 0.4, 0.4, 9, A); F.box(a, 33, 0, 2.6, 1.5, 0.3, A); }
    for (const [a, h, e] of [[62, 7.6, 1], [50, 10, 1], [-52, 9.4, -1], [-64, 6.6, -1]]) { F.rod(a, 6, 0, 3.4, 3.4, h - 5.8, A, 12); F.box(a, h, 0, 7.4, 2.5, 6.6, h > 9 ? B : A); for (const o of [-1.9, 0, 1.9]) F.beam([a + e * 3.4, h + 1.4, o], [a + e * 12.5, h + 2.5, o], 0.24, A, 6); }
  }
  _needle() {      // Cleopatra's Needle and its two sphinxes
    const s = this.spot("needle"); if (!s) return; const ang = 0.9, F = this.frame(this.K, s[0], s[1], ang, this.city.Y(s[0], s[1]) + 0.1), G = [0.40, 0.33, 0.27]; F.box(0, 0, 0, 6, 1.4, 6, PALE); F.box(0, 1.4, 0, 3.6, 2.6, 3.6, PALE); F.roof(0, 4, 0, 2.4, 2.4, 16.6, G, 0.66); F.roof(0, 20.6, 0, 1.58, 1.58, 1.9, G); for (const e of [-1, 1]) { F.box(e * 6.4, 0, 0, 5.4, 1.5, 2.2, PALE); F.ball(e * 6, 2.3, 0, 0.9, BRONZE, 2.3, 0.85, 0.9); F.ball(e * 7.7, 3.1, 0, 0.75, BRONZE, 0.9, 1.35, 0.9); F.ball(e * 7.8, 4, 0, 0.62, BRONZE, 0.95, 1, 1.1); } this.city._dot(s[0], s[1], 3.2, F.y + 20);
  }

  // ---------------------------------------------------------------- the bridges that are not for cars
  // where a straight line from a to b runs over the water: [from, to] in metres along it
  _wet(a, b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); let lo = null, hi = null; for (let d = -60; d <= l + 60; d += 3) if (this.water(a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l)) { if (lo === null) lo = d; hi = d; } return lo === null ? null : [lo - 8, hi + 8]; }
  _span(name, w, top, f) { const a = this.spot(name, 0), b = this.spot(name, 1); if (!a || !b) return; const wet = this._wet(a, b); if (!wet) return; const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), m = (wet[0] + wet[1]) / 2, F = new Frame(this.K, a[0] + Math.cos(ang) * m, this.city.data.water.y, a[1] + Math.sin(ang) * m, ang), L = wet[1] - wet[0]; F.box(0, top - 1.1, 0, L, 1.1, w, [0.2, 0.21, 0.22]); f(F, F.on(this.M), L); }
  _rail() {
    const GREY = [0.27, 0.32, 0.31];
    this._span("hungerford", 17, 9, (F, M, L) => {      // Charing Cross railway bridge between its two white footbridges
      for (const b of [-7.8, 7.8]) { const n = Math.round(L / 8); M.box(0, 9, b, L, 0.7, 0.8, GREY); M.box(0, 14.4, b, L, 0.7, 0.8, GREY); for (let i = 0; i < n; i++) { const a0 = -L / 2 + L * i / n, a1 = a0 + L / n; M.beam([a0, 9.4, b], [a1, 14.6, b], 0.22, GREY, 4); M.beam([a0, 14.6, b], [a1, 9.4, b], 0.22, GREY, 4); M.box(a0, 9, b, 0.5, 5.8, 0.5, GREY); } }
      for (let a = -L / 2 + 24; a < L / 2 - 10; a += 48) { for (const b of [-6, 6]) F.rod(a, -3, b, 2.2, 2.2, 11.5, [0.32, 0.25, 0.2], 12); for (const e of [-1, 1]) { const b = e * 15.5; M.beam([a, -2, b + e * 2], [a, 31, b + e * 7.5], 0.5, WHITE, 8); for (const k of [-20, -12, -5, 5, 12, 20]) { M.beam([a, 30, b + e * 7.2], [a + k, 8.2, b - e * 1.9], 0.07, WHITE, 3); M.beam([a, 30, b + e * 7.2], [a + k, 8.2, b + e * 1.9], 0.07, WHITE, 3); } F.rod(a, -3, b, 1.6, 1.6, 4, PALE, 10); } } for (const e of [-1, 1]) { F.box(0, 7.4, e * 15.5, L, 0.5, 4.4, PALE); for (const o of [-2.2, 2.2]) M.box(0, 9, e * 15.5 + o, L, 0.08, 0.08, STEEL); }
    });
    this._span("blackfriars", 32, 8.6, (F, M, L) => {      // the station that stands on the river, with its roof of solar panels; the red stumps of the old bridge beside it
      F.box(0, 15.6, 0, L, 0.5, 30, [0.5, 0.52, 0.53]); for (const b of [-11, -4, 4, 11]) for (let i = 0, n = Math.round(L / 7); i < n; i++) { const g = new THREE.BoxGeometry(5.8, 0.15, 5); g.rotateX(0.18); M.add(g, [0.02, 0.035, 0.08], -L / 2 + (i + 0.5) * L / n, 16.6, b); } for (const b of [-15, 15]) { M.box(0, 9, b, L, 6.2, 0.14, [0.10, 0.16, 0.19]); for (let a = -L / 2; a <= L / 2; a += 7) M.box(a, 8.6, b, 0.3, 7.2, 0.4, WHITE); }
      for (let a = -L / 2 + 20; a < L / 2 - 8; a += 42) { F.box(a, -3, 0, 5, 10.6, 33, [0.44, 0.42, 0.38]); for (const b of [-22, -29]) { F.rod(a, -3, b, 1.9, 1.9, 9, RED, 14); F.rod(a, 6, b, 2.3, 2.3, 1, WHITE, 14); } }
    });
    this._span("cannon", 26, 8.6, (F, M, L) => { for (const b of [-12.6, 12.6]) { M.box(0, 8.4, b, L, 2, 0.6, [0.17, 0.30, 0.24]); } for (let a = -L / 2 + 20; a < L / 2 - 8; a += 40) for (const b of [-10, -3.3, 3.3, 10]) F.rod(a, -3, b, 1.7, 1.7, 10.6, PALE, 14); for (const b of [-14, 14]) { const h = [0.42, 0.33, 0.21], e = L / 2 + 4; F.box(e, -3, b, 7, 33, 7, h); F.box(e, 30, b, 8, 1, 8, PALE); const d = new THREE.SphereGeometry(3.7, 12, 7, 0, 6.3, 0, 1.57); F.add(d, [0.25, 0.3, 0.33], e, 31, b); F.rod(e, 34.5, b, 0.7, 0.05, 6, [0.25, 0.3, 0.33], 6); } });
    this._span("millennium", 4.2, 7.4, (F, M, L) => { for (const a of [-L * 0.2, L * 0.24]) { F.rod(a, -3, 0, 3, 2.4, 5, PALE, 14); for (const e of [-1, 1]) M.beam([a, 1.5, 0], [a, 9.4, e * 7.4], 0.55, STEEL, 8); } for (const e of [-1, 1]) { M.box(0, 8.5, e * 2.1, L, 0.07, 0.07, STEEL); for (const o of [5, 5.6, 6.2, 6.8]) { let p = null; for (let i = 0; i <= 24; i++) { const a = -L / 2 + L * i / 24, d = Math.min(Math.abs(a + L * 0.2), Math.abs(a - L * 0.24)), q = [a, 7.2 + 2.2 * Math.max(0, 1 - d / (L * 0.24)), e * o]; if (p) M.beam(p, q, 0.07, STEEL, 3); p = q; } } } for (let i = 1; i < 30; i++) M.box(-L / 2 + L * i / 30, 7.3, 0, 0.25, 0.25, 12.5, STEEL); });
  }
  // the road bridges: a dark arch in the side of each every so often, with the water running under, and piers between
  _arches() {
    const W = this.city.data.water; if (!W) return; const K = this.K, step = 26; let n = 0;
    for (const w of W.polys) if (w.y === undefined) for (const p of [w.o]) { let left = step / 2; for (let i = 0, m = p.length; i < m; i += 2) { const ax = p[i] / 10, az = p[i + 1] / 10, bx = p[(i + 2) % m] / 10, bz = p[(i + 3) % m] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 0.01) continue; const tx = (bx - ax) / l, tz = (bz - az) / l;
      for (; left < l; left += step) { const x = ax + tx * left, z = az + tz * left; let nx = -tz, nz = tx; if (!this.water(x + nx * 2, z + nz * 2)) { nx = -nx; nz = -nz; } if (!this.water(x + nx * 2, z + nz * 2)) continue; let over = false; for (const d of [12, 18, 24, 32, 40]) if (this.water(x - nx * d, z - nz * d)) over = true; if (!over) continue;
        const y = W.y - 0.2, h = Math.max(2.2, this.city.Y(x - nx * 4, z - nz * 4) - y - 0.9), P = [[-11, 0], [11, 0]]; for (let k = 1; k < 12; k++) { const a = Math.PI * k / 12; P.push([Math.cos(a) * 11, Math.sin(a) * h]); } const ry = Math.atan2(nx, nz); K.add(new THREE.ExtrudeGeometry(new THREE.Shape(P.map(q => new THREE.Vector2(...q))), { depth: 0.12, bevelEnabled: false }), [0.012, 0.016, 0.018], x + nx * 1.7, y, z + nz * 1.7, ry); { const B = P.slice(1).map(q => [q[0] * 1.06, q[1] * 1.1]); let a = B[0]; for (const b of B.slice(1).concat([[-11.6, 0]])) { const g = new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.2, 0.5, 0.5); g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.3); K.add(g, PALE, x + nx * 1.6, y, z + nz * 1.6, ry); a = b; } }
        K.add(new THREE.CylinderGeometry(1.7, 2, h + 1.6, 10), PALE, x + tx * step / 2 + nx * 1.9, y + h / 2, z + tz * step / 2 + nz * 1.9); n++; } left -= l; } } this.archN = n;
  }
  _power() {      // the chimney of the old power station, if the map has none; the light bands on the tower of the Oxo wharf
    const T = this.by.tate; if (T && !T.some(b => b.h > 80)) { const F = this.frame(this.K, 677, -121, 0.178), B = [0.27, 0.17, 0.11]; F.box(0, 0, 0, 10, 99, 10, B); for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * 4.4, 0, b * 4.4, 2, 97, 2, [0.3, 0.19, 0.12]); this.G.box(F.x, F.y + 92, F.z, 9.2, 5, 9.2, [0.5, 0.48, 0.55], -0.178); this.city._dot(F.x, F.z, 5.5, F.y + 90); }
  }

  // ---------------------------------------------------------------- on the pavement: phone boxes, pillar boxes, bus stops, ways down to the trains
  _street() {
    const C = this.city, T = C.data.lamps, P = new Kit(), B = new Kit(), S = new Kit(), U = new Kit(), O = new Kit(), put = { p: [], b: [], s: [], u: [], o: [] };
    // (each stands with its long side along the kerb, its front to the walls)
    { const R = RED, w = 0.92; P.box(0, 0, 0, w, 0.16, w, [0.05, 0.05, 0.05]); for (const a of [-1, 1]) for (const b of [-1, 1]) P.box(a * 0.4, 0.16, b * 0.4, 0.12, 2.1, 0.12, R); P.box(0, 0.16, 0, 0.84, 0.34, 0.84, R); P.box(0, 0.5, 0, 0.78, 1.62, 0.78, [0.16, 0.2, 0.22]); for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) { const y = 0.5 + i * 0.215; P.box(0, y, s * 0.4, 0.74, 0.03, 0.04, R); P.box(s * 0.4, y, 0, 0.04, 0.03, 0.74, R); } for (const o of [-0.2, 0.2]) { P.box(o, 0.5, s * 0.4, 0.03, 1.65, 0.04, R); P.box(s * 0.4, 0.5, o, 0.04, 1.65, 0.03, R); } P.box(0, 2.2, s * 0.43, 0.66, 0.17, 0.05, WHITE); P.box(s * 0.43, 2.2, 0, 0.05, 0.17, 0.66, WHITE); } P.box(0, 2.13, 0, 0.94, 0.3, 0.94, R); { const g = new THREE.SphereGeometry(0.64, 12, 5, 0, 6.3, 0, 1); g.scale(0.84, 0.5, 0.84); P.add(g, R, 0, 2.26, 0); } }
    B.rod(0, 0, 0, 0.27, 0.27, 0.14, [0.03, 0.03, 0.03], 12); B.rod(0, 0.14, 0, 0.23, 0.23, 1.2, RED, 14); B.rod(0, 1.34, 0, 0.28, 0.28, 0.09, RED, 14); B.rod(0, 1.43, 0, 0.25, 0.08, 0.13, RED, 14); B.box(0, 1.13, 0.225, 0.26, 0.05, 0.03, DARK); B.box(0, 0.84, 0.228, 0.17, 0.2, 0.02, WHITE);
    { const I = [0.06, 0.065, 0.07], W = [0.3, 0.38, 0.42]; for (const a of [-2, 2]) for (const b of [-0.6, 0.6]) S.box(a, 0, b, 0.08, 2.45, 0.08, I); S.box(0, 2.45, 0.1, 4.4, 0.1, 1.7, RED); S.box(0, 0.35, -0.62, 3.9, 1.9, 0.03, W); S.box(-2, 0.35, 0, 0.03, 1.9, 1.1, [0.5, 0.38, 0.1]); S.box(0, 0.5, -0.35, 3, 0.07, 0.3, RED); S.rod(3.1, 0, -0.5, 0.05, 0.05, 3.1, [0.5, 0.5, 0.5], 6); S.box(3.1, 2.55, -0.5, 0.62, 0.62, 0.05, RED); S.box(3.1, 2.78, -0.5, 0.5, 0.13, 0.07, WHITE); S.box(3.1, 1.3, -0.44, 0.4, 0.7, 0.05, WHITE); }
    for (const s of [-1, 1]) { U.box(0, 0, s * 1.05, 4.6, 0.9, 0.2, PALE); U.box(0, 0.9, s * 1.05, 4.6, 0.1, 0.28, [0.5, 0.48, 0.42]); U.rod(2.3, 0, s * 1.05, 0.07, 0.06, 3, DARK, 6); } U.box(-2.3, 0, 0, 0.2, 1, 2.2, PALE); U.box(0.2, 0.02, 0, 4, 0.03, 1.9, [0.015, 0.015, 0.017]); for (let i = 0; i < 4; i++) U.box(1.95 - i * 0.32, 0.03, 0, 0.3, 0.04, 1.9, [0.2 - i * 0.045, 0.2 - i * 0.045, 0.2 - i * 0.045]); U.box(2.3, 2.35, 0, 0.14, 0.5, 2.2, [0.01, 0.045, 0.24]); for (const s of [-1, 1]) U.box(2.3 + s * 0.08, 2.5, 0, 0.02, 0.2, 1.6, WHITE);
    for (const k of [-1.6, 0, 1.6]) { O.rod(k, 0, 0, 0.1, 0.075, 0.95, DARK, 8); O.ball(k, 0.98, 0, 0.1, DARK, 1, 1, 1, 6); O.rod(k, 0.74, 0, 0.1, 0.1, 0.06, WHITE, 8); }
    const used = [], stand = (kind, px, pz, ox, oz, tx, tz) => { const long = { s: 2.6, u: 2.6, o: 1.7 }[kind] || 0.5, deep = { s: 0.8, u: 1.1 }[kind] || 0.45; if (used.some(u => Math.hypot(u[0] - px, u[1] - pz) < 5) || C._onRoute(px, pz)) return false; const y = C.walkY(px, pz); if (!Number.isFinite(y)) return false; for (const [a, b] of [[-long, 0], [long, 0], [0, deep], [0, -deep]]) { const ex = px + tx * a + ox * b, ez = pz + tz * a + oz * b; if (!Number.isFinite(C.walkY(ex, ez)) || this.inside(ex, ez)) return false; }
      used.push([px, pz]); put[kind].push({ x: px, y, z: pz, r: Math.atan2(ox, oz) }); for (const a of kind === "s" || kind === "u" ? [-1.5, 0, 1.5] : kind === "o" ? [-1.6, 0, 1.6] : [0]) C._dot(px + tx * a, pz + tz * a, kind === "b" ? 0.28 : kind === "p" ? 0.5 : kind === "o" ? 0.12 : 0.8, y + (kind === "o" ? 0.9 : 2)); return true; };
    const from = (x, z) => { const q = this._along(x, z); if (!q) return null; const ox = x - q.x, oz = z - q.z, l = Math.hypot(ox, oz) || 1; return { q, ox: ox / l, oz: oz / l }; };
    for (const [n, kind] of [["tubes", "u"], ["phones", "p"], ["posts", "b"], ["stops", "s"]]) for (let i = 0, s = this.S[n] || []; i + 1 < s.length; i += 2) { const x = s[i] / 10, z = s[i + 1] / 10, f = from(x, z); if (!f || f.q.d > 22) continue; for (const o of [f.q.w + 0.6, f.q.w + 1.3, f.q.d, f.q.w + 2]) if (stand(kind, f.q.x + f.ox * o, f.q.z + f.oz * o, f.ox, f.oz, f.q.tx, f.q.tz)) break; }
    for (let i = 0; i < T.length; i += 2) { const lx = T[i] / 10, lz = T[i + 1] / 10, r = hash(lx, lz); if (r > 0.3) continue; const f = from(lx, lz); if (!f || f.q.d > 22) continue; const kind = r < 0.05 ? "p" : r < 0.085 ? "b" : r < 0.1 ? "s" : "o", in_ = kind === "o" ? 0 : 0.5, side = kind === "s" ? 5 : 2.7; stand(kind, lx + f.q.tx * side + f.ox * in_, lz + f.q.tz * side + f.oz * in_, f.ox, f.oz, f.q.tx, f.q.tz); }
    this._many(P.geometry(), put.p, 256, 300, true); this._many(B.geometry(), put.b, 384, 160, true); this._many(S.geometry(), put.s, 384, 260, true); this._many(U.geometry(), put.u, 384, 260, true); this._many(O.geometry(), put.o, 256, 110); this.things = put; this._flagMesh();
  }

  // ---------------------------------------------------------------- double yellow lines along the kerbs, and the red tarmac of the Mall
  _lines() {
    const C = this.city, Y = C.Y, cells = new Map(), put = (k, v, u) => { let c = cells.get(k); if (!c) cells.set(k, c = { p: [], u: [], i: [] }); const n = c.p.length / 3; c.p.push(...v); c.u.push(...u); c.i.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    for (const w of C.data.walks) { const o = w.o, n = o.length; let A = 0; for (let i = 0; i < n; i += 2) A += o[i] * o[(i + 3) % n] - o[(i + 2) % n] * o[i + 1]; const s = A < 0 ? 1 : -1;
      for (let i = 0; i < n; i += 2) { const ax = o[i] / 10, az = o[i + 1] / 10, bx = o[(i + 2) % n] / 10, bz = o[(i + 3) % n] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 0.5 || ax === bx && ax % 32 === 0 || az === bz && az % 32 === 0) continue; const nx = -(bz - az) / l * s, nz = (bx - ax) / l * s, mx = (ax + bx) / 2, mz = (az + bz) / 2, q = this._along(mx + nx * 1.2, mz + nz * 1.2); if (!q || q.d > q.w || q.w < 4.3 || this.water(mx + nx, mz + nz)) continue;
        const v = []; for (const [x, z, d] of [[ax, az, 0.2], [bx, bz, 0.2], [bx, bz, 0.5], [ax, az, 0.5]]) v.push(x + nx * d, Y(x + nx * d, z + nz * d) + 0.03, z + nz * d); put(Math.floor(mx / 512) + "," + Math.floor(mz / 512), v, [0, 0, 0, 0, 0, 1, 0, 1]); } }
    const t = this.tex(4, 32, q => { q.clearRect(0, 0, 4, 32); q.fillStyle = "#d9a514"; q.fillRect(0, 0, 4, 9); q.fillRect(0, 23, 4, 9); }), m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); C.mats.push(m);
    const mesh = (c, mat) => { const g = new THREE.BufferGeometry(), N = new Float32Array(c.p.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(c.u), 2)); g.setIndex(c.i); C._add(g, mat, false); };
    for (const c of cells.values()) mesh(c, m);
    if (this.mall) { const [x0, z0, x1, z1] = this.mall, l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l, c = { p: [], u: [], i: [] }; for (const st of C.data.streets) { const p = st.p, n = p.length, far = i => Math.abs((p[i] / 10 - x0) * tz - (p[i + 1] / 10 - z0) * tx), on = i => { const d = (p[i] / 10 - x0) * tx + (p[i + 1] / 10 - z0) * tz; return d > -2 && d < l + 8; }; if (far(0) > 14 || far(n - 2) > 14 || !on(0) || !on(n - 2) || st.w < 8) continue;
        for (let i = 0; i + 3 < n; i += 2) { const ax = p[i] / 10, az = p[i + 1] / 10, bx = p[i + 2] / 10, bz = p[i + 3] / 10, d = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(d / 4)), ux = (bx - ax) / d, uz = (bz - az) / d, hw = st.w / 2 - 0.05; for (let j = 0; j < k; j++) for (let t = -1; t < 0.99; t += 0.5) { const b = c.p.length / 3; for (const [e, s] of [[j / k, t], [(j + 1) / k, t], [(j + 1) / k, t + 0.5], [j / k, t + 0.5]]) { const x = ax + (bx - ax) * e - uz * hw * s, z = az + (bz - az) * e + ux * hw * s; c.p.push(x, Y(x, z) + 0.016, z); c.u.push(x / 4, z / 4); } c.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } } }
      if (c.i.length) { const r = new THREE.MeshStandardMaterial({ color: 0x8a4a3c, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); C.mats.push(r); mesh(c, r); this.redN = c.i.length / 6; } }
  }
  // LOOK RIGHT, painted at the kerb where people cross
  _look() {
    const C = this.city, sig = C.data.signals || [], p = [], u = [], idx = []; for (const st of C.data.streets) { if (st.q || st.x || st.w < 8.4 || st.o) continue; const n = st.p.length, P = st.p; for (const [i, j, r] of [[0, 2, st.a], [n - 2, n - 4, st.b]]) { if (!r) continue; const x = P[i] / 10, z = P[i + 1] / 10; let near = false; for (let k = 0; k < sig.length && !near; k += 4) near = Math.hypot(sig[k + 2] / 10 - x, sig[k + 3] / 10 - z) < 24; if (!near) continue;
        const l = Math.hypot(P[j] / 10 - x, P[j + 1] / 10 - z), tx = (P[j] / 10 - x) / l, tz = (P[j + 1] / 10 - z) / l; if (l < r + 4) continue; for (const s of [-1, 1]) { const o = st.w / 2 - 1.3, cx = x + tx * (r + 1.5) - tz * o * s, cz = z + tz * (r + 1.5) + tx * o * s, ux = tx * s, uz = tz * s, b = p.length / 3; for (const [a, d] of [[-1.15, 0.55], [1.15, 0.55], [1.15, -0.55], [-1.15, -0.55]]) { const X = cx + ux * a + uz * d * -1 * -1, Z = cz + uz * a - ux * d; p.push(X, C.Y(X, Z) + 0.04, Z); } u.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } } }
    if (!idx.length) return; const t = this.tex(256, 128, q => { q.clearRect(0, 0, 256, 128); q.fillStyle = "#e9e9e2"; q.textAlign = "center"; q.font = "900 58px Arial, sans-serif"; q.fillText("LOOK", 128, 54); q.fillText("RIGHT \u2192", 128, 116, 246); }), m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), g = new THREE.BufferGeometry(), N = new Float32Array(p.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; C.mats.push(m);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(u), 2)); g.setIndex(idx); C._add(g, m, false); this.looks = idx.length / 6;
  }

  // ---------------------------------------------------------------- chimney stacks with their pots, on the older roofs
  _pots() {
    const K = new Kit(), L = [], POT = [0.42, 0.17, 0.09]; K.box(0, -2.4, 0, 2.5, 3.9, 0.75, [0.27, 0.19, 0.13]); K.box(0, 1.5, 0, 2.7, 0.2, 0.95, [0.36, 0.33, 0.28]); for (const a of [-0.9, -0.3, 0.3, 0.9]) K.rod(a, 1.7, 0, 0.17, 0.13, 0.62, POT, 7);
    for (const b of this.city.data.buildings) { if (b.m || b.k || (b.s !== 1 && b.s !== 2) || b.h > 27 || b.h < 7) continue; const P = b.p, n = P.length; let j = -1, best = 0; for (let i = 0; i < n; i += 2) { const l = Math.hypot(P[(i + 2) % n] - P[i], P[(i + 3) % n] - P[i + 1]) / 10; if (l > best) { best = l; j = i; } } if (best < 6 || hash(P[0], P[1], 9) > 0.62) continue;
      const ax = P[j] / 10, az = P[j + 1] / 10, bx = P[(j + 2) % n] / 10, bz = P[(j + 3) % n] / 10, tx = (bx - ax) / best, tz = (bz - az) / best, m = best > 24 ? 2 : 1; let y = -1e9; for (let i = 0; i < n; i += 2) y = Math.max(y, this.city.Y(P[i] / 10, P[i + 1] / 10)); for (let k = 0; k < m; k++) { const d = m > 1 ? best * (0.1 + 0.8 * k) : best * 0.12, x = ax + tx * d, z = az + tz * d; for (const s of [1, -1]) { const X = x - tz * 1.5 * s, Z = z + tx * 1.5 * s; if (this.inside(X, Z) !== b) continue; L.push({ b, x: X, y: y + b.h - (b.rh ? b.rh * 0.3 : 0.3), z: Z, r: -Math.atan2(tz, tx) + Math.PI / 2 }); break; } } }
    this._many(K.geometry(), L, 384, 620, false); this.stacks = L.length;
  }

  step(dt, x, z) {
    if (this.city.down && this.city.down.size !== this.fell) this._gone();
    this.time.value = (this.time.value + dt) % 3600; if (this.spin && !this.still) this.spin.rotation.z = (this.spin.rotation.z + dt * 0.0035 * 3) % (Math.PI * 2);      // (once round in ten minutes; in life, half an hour)
    if (this.at && Math.hypot(x - this.at[0], z - this.at[1]) < 8) return; this.at = [x, z];
    for (const c of this.cells) c.m.visible = Math.hypot(c.x - x, c.z - z) < c.far;
  }
}
// (what New York's file already knows how to do)
for (const k of ["inside", "walls", "over", "_skyline", "_many", "_onStreet", "_stays", "_gone"]) London.prototype[k] = NewYork.prototype[k];
