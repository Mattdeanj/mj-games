// Everything in the world that isn't ground or rig: sky and light, trees, water, trail markers, dust and spray.
import * as THREE from "../vendor/three.module.min.js";
import { ROCK, SAND, MUD, SNOW, BED, GRASS, SURFACES, TERRAIN_NAMES } from "./surfaces.js";
import { PALETTES } from "./terrain-view.js";

function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- sky and light
export const SKIES = {
  slickrock: { zenith: "#3f78b8", horizon: "#f1c9a0", sun: "#ffd9a8", sunEl: 27, sunAz: 235, fog: 0.00011, amb: 1.0 },
  desert: { zenith: "#3b74b6", horizon: "#f3d2ae", sun: "#ffdcae", sunEl: 30, sunAz: 240, fog: 0.00011, amb: 1.0 },
  alpine: { zenith: "#2f6cb8", horizon: "#cfe0ee", sun: "#fff0d6", sunEl: 38, sunAz: 215, fog: 0.00012, amb: 1.05 },
  sierra: { zenith: "#3270bb", horizon: "#dbe6ee", sun: "#fff1d8", sunEl: 40, sunAz: 220, fog: 0.00011, amb: 1.05 },
  forest: { zenith: "#4a82bd", horizon: "#dfe6e2", sun: "#ffe8c4", sunEl: 34, sunAz: 225, fog: 0.00022, amb: 1.1 },
  pine: { zenith: "#4a86c2", horizon: "#f0dcc0", sun: "#ffe2b8", sunEl: 30, sunAz: 240, fog: 0.0002, amb: 1.1 },
  prairie: { zenith: "#4382c4", horizon: "#e6e2cc", sun: "#ffe6bc", sunEl: 32, sunAz: 235, fog: 0.00016, amb: 1.1 }
};
export function buildSky(scene, renderer, biome) {
  const S = SKIES[biome] || SKIES.forest;
  const el = S.sunEl * Math.PI / 180, az = S.sunAz * Math.PI / 180;
  const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uZ: { value: new THREE.Color(S.zenith) }, uH: { value: new THREE.Color(S.horizon) }, uS: { value: new THREE.Color(S.sun) }, uDir: { value: sunDir } },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `uniform vec3 uZ, uH, uS, uDir; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec3 d = normalize(vD); float t = pow(clamp(d.y, 0.0, 1.0), 0.55);
        vec3 c = mix(uH, uZ, t); float s = max(dot(d, uDir), 0.0);
        c += uS * (pow(s, 6.0) * 0.25 + pow(s, 600.0) * 6.0);
        // thin high cloud
        vec2 q = d.xz / (d.y + 0.25) * 1.6; float cl = n(q) * 0.55 + n(q * 2.3) * 0.3 + n(q * 5.1) * 0.15;
        cl = smoothstep(0.6, 0.9, cl) * smoothstep(0.02, 0.3, d.y);
        c = mix(c, mix(vec3(1.0), uS, 0.3), cl * 0.6);
        c = mix(uH * 0.9, c, smoothstep(-0.08, 0.02, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); dome.frustumCulled = false; dome.renderOrder = -10; dome.scale.setScalar(1000);
  scene.add(dome);
  scene.fog = new THREE.FogExp2(new THREE.Color(S.horizon).multiplyScalar(0.96), S.fog);
  const sun = new THREE.DirectionalLight(S.sun, 2.7); sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 10; sc.far = 320;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(new THREE.Color(S.zenith).lerp(new THREE.Color("#ffffff"), 0.45), new THREE.Color(S.horizon).multiplyScalar(0.55), 1.15 * S.amb);
  scene.add(hemi);
  // reflections for paint and glass, from the same sky
  const envScene = new THREE.Scene(); envScene.add(dome.clone());
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.horizon).multiplyScalar(0.45) })); ground.position.y = -30; envScene.add(ground);
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(envScene, 0.02).texture; pm.dispose();
  scene.environment = env;
  return {
    sunDir, dome, sun, follow(p, cam) {
      dome.position.copy(cam);
      sun.target.position.set(p[0], p[1], p[2]); sun.position.set(p[0] + sunDir.x * 160, p[1] + sunDir.y * 160, p[2] + sunDir.z * 160);
    }, dispose() { env.dispose(); mat.dispose(); }
  };
}

// ---------------------------------------------------------------- trees and brush
function paintGeo(g, color) { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; }
function merge(list) {
  let n = 0, ni = 0; for (const g of list) { n += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint16Array(ni); let o = 0, oi = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + o; o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); out.setAttribute("color", new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
function blob(r, y, sx, sy, color, seed) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, R = rnd(seed);
  const g2 = g.index ? g : (() => { const t = new THREE.BufferGeometry(); t.setAttribute("position", p); t.setAttribute("normal", g.attributes.normal); const ix = new Uint16Array(p.count); for (let i = 0; i < p.count; i++) ix[i] = i; t.setIndex(new THREE.BufferAttribute(ix, 1)); return t; })();
  // move each corner by a hash of where it is, so the faces that share it stay joined
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Yv = p.getY(i), Z = p.getZ(i), hsh = Math.sin(X * 12.9898 + Yv * 78.233 + Z * 37.719 + seed) * 43758.5453, k = 0.8 + 0.4 * (hsh - Math.floor(hsh)); p.setXYZ(i, X * sx * k, Yv * sy * k + y, Z * sx * k); }
  g2.computeVertexNormals(); return paintGeo(g2, color);
}
function cyl(r0, r1, h, y, color, seg = 6) { const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1); g.translate(0, y + h / 2, 0); return paintGeo(g, color); }
function cone(r, h, y, color) { const g = new THREE.ConeGeometry(r, h, 7, 1); g.translate(0, y + h / 2, 0); return paintGeo(g, color); }
const TREES = {
  conifer: () => merge([cyl(0.12, 0.2, 2.2, 0, "#4b3a2a"), cone(1.5, 2.6, 1.3, "#2d5236"), cone(1.15, 2.4, 2.9, "#315a3a"), cone(0.75, 2.2, 4.4, "#37633f")]),
  pine: () => merge([cyl(0.13, 0.2, 5.2, 0, "#6a4a32"), blob(1.5, 6.2, 1.1, 0.7, "#3e6a3c", 3), blob(1.1, 7.2, 1.0, 0.7, "#487642", 5)]),
  juniper: () => merge([cyl(0.1, 0.18, 0.9, 0, "#5a4634"), blob(1.1, 1.5, 1.0, 0.85, "#5d6f45", 7), blob(0.8, 2.1, 0.9, 0.8, "#66784a", 9)]),
  shrub: () => merge([blob(0.55, 0.3, 1.0, 0.6, "#7c8456", 11)]),
  leafy: () => merge([cyl(0.13, 0.22, 2.6, 0, "#4d3b2b"), blob(1.7, 3.6, 1.0, 0.85, "#4f8a3c", 13), blob(1.3, 4.7, 0.95, 0.8, "#5c9644", 15), blob(1.1, 3.2, 1.2, 0.7, "#457c36", 17)]),
  aspen: () => merge([cyl(0.08, 0.12, 3.8, 0, "#dcd8c8"), blob(1.1, 4.4, 0.9, 1.15, "#d9b13a", 19)]),
  saguaro: () => merge([cyl(0.22, 0.25, 4.2, 0, "#55733f", 8), cyl(0.13, 0.13, 1.5, 2.0, "#55733f", 6).translate(0.55, 0, 0), cyl(0.13, 0.13, 0.5, 1.9, "#55733f", 6).rotateZ(Math.PI / 2).translate(1.2, 1.75, 0)]),
  palmetto: () => merge([blob(0.8, 0.5, 1.1, 0.6, "#5c8a3e", 21)])
};
// what grows where: [type, share, trunk radius for bumping into (0 = drive through), scale]
const MIX = {
  slickrock: [["juniper", 0.35, 0.3, 1], ["shrub", 0.65, 0, 1]], desert: [["shrub", 0.75, 0, 1], ["juniper", 0.15, 0.3, 1], ["saguaro", 0.1, 0.3, 1]],
  alpine: [["conifer", 0.8, 0.28, 1.5], ["aspen", 0.2, 0.2, 1.3]], sierra: [["conifer", 0.7, 0.3, 1.7], ["pine", 0.2, 0.3, 1.3], ["shrub", 0.1, 0, 1.2]],
  forest: [["leafy", 0.65, 0.28, 1.4], ["conifer", 0.2, 0.26, 1.3], ["shrub", 0.15, 0, 1.3]], pine: [["pine", 0.6, 0.26, 1.3], ["palmetto", 0.3, 0, 1], ["leafy", 0.1, 0.26, 1.1]],
  prairie: [["leafy", 0.35, 0.28, 1.2], ["shrub", 0.65, 0, 1.2]]
};
export class Forest {
  constructor(scene, world, quality = 1) {
    this.scene = scene; this.world = world; this.q = quality; this.tiles = new Map();
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.geo = {}; this.mix = MIX[world.meta.biome] || MIX.forest;
    this.spacing = { slickrock: 9, desert: 8, prairie: 9 }[world.meta.biome] || 6.5;
    world.trees = new Map();
  }
  add(tile) {
    const w = this.world, NS = w.NS, N = w.NN, x0 = tile.tx * NS, z0 = tile.tz * NS, R = rnd((tile.tx * 7919) ^ (tile.tz * 104729) ^ 5);
    const sp = this.spacing / Math.sqrt(this.q), per = this.mix.map(() => []), trunks = [];
    for (let z = sp / 2; z < NS; z += sp) for (let x = sp / 2; x < NS; x += sp) {
      const px = x + (R() - 0.5) * sp * 0.9, pz = z + (R() - 0.5) * sp * 0.9, pick = R(), sc = 0.7 + R() * 0.7, rot = R() * 6.283, tint = 0.8 + R() * 0.4;
      const i = Math.min(N - 1, Math.max(0, Math.round(px))), j = Math.min(N - 1, Math.max(0, Math.round(pz))), o = (j * N + i) * 3;
      const veg = tile.s[o + 2] / 255, cls = tile.s[o];
      if (R() > veg * 1.15 || cls === BED || cls === MUD || cls === SAND && w.meta.biome !== "slickrock" && w.meta.biome !== "desert") continue;
      const h = tile.h[j * N + i], sl = Math.abs(tile.h[j * N + Math.min(i + 1, N - 1)] - h) + Math.abs(tile.h[Math.min(j + 1, N - 1) * N + i] - h);
      if (sl > 0.8) continue;
      let acc = 0, k = 0; for (; k < this.mix.length - 1; k++) { acc += this.mix[k][1]; if (pick < acc) break; }
      per[k].push(x0 + px, h - 0.08, z0 + pz, sc * this.mix[k][3], rot, tint);
      if (this.mix[k][2]) trunks.push(x0 + px, z0 + pz, this.mix[k][2] * sc);
    }
    const meshes = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    per.forEach((arr, k) => {
      if (!arr.length) return;
      const type = this.mix[k][0]; if (!this.geo[type]) this.geo[type] = TREES[type]();
      const im = new THREE.InstancedMesh(this.geo[type], this.mat, arr.length / 6);
      for (let i = 0; i < arr.length; i += 6) {
        p.set(arr[i], arr[i + 1], arr[i + 2]); q.setFromAxisAngle(Y, arr[i + 4]); s.set(arr[i + 3], arr[i + 3] * (0.85 + (arr[i + 5] - 0.8) * 0.6), arr[i + 3]);
        m4.compose(p, q, s); im.setMatrixAt(i / 6, m4); c.setScalar(arr[i + 5]); im.setColorAt(i / 6, c);
      }
      im.castShadow = type !== "shrub" && type !== "palmetto"; im.receiveShadow = false; im.frustumCulled = false;
      this.scene.add(im); meshes.push(im);
    });
    this.tiles.set(tile, meshes); this.world.trees.set(tile, trunks);
  }
  remove(tile) { const m = this.tiles.get(tile); if (m) for (const im of m) { this.scene.remove(im); im.dispose(); } this.tiles.delete(tile); this.world.trees.delete(tile); }
  dispose() { for (const t of [...this.tiles.keys()]) this.remove(t); for (const k in this.geo) this.geo[k].dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- rocks
// The rocks of the rock gardens. Each one is the shape the physics drives over (world.rockAt), sheared to sit on the slope.
export class Rocks {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.tiles = new Map(); this.by = new Map();
    for (const r of world.rocks) { const k = Math.floor(r[0] / world.NS) + "," + Math.floor(r[1] / world.NS); let l = this.by.get(k); if (!l) this.by.set(k, l = []); l.push(r); }
    const pos = [], idx = [], RING = [0, 0.3, 0.55, 0.78, 0.93, 1, 1.04], SEG = 9, R = rnd(77);
    pos.push(0, 1, 0);
    for (let i = 1; i < RING.length; i++) for (let j = 0; j < SEG; j++) {
      const a = (j + (i % 2) * 0.5) / SEG * 6.2832, q = RING[i], last = i === RING.length - 1, w = last ? 1 : 0.84 + R() * 0.28;
      pos.push(Math.cos(a) * q * w, last ? -0.7 : (1 - Math.pow(Math.min(q, 1), 2.4)) * (0.86 + R() * 0.2), Math.sin(a) * q * w);
    }
    for (let j = 0; j < SEG; j++) idx.push(0, 1 + (j + 1) % SEG, 1 + j);
    for (let i = 1; i < RING.length - 1; i++) for (let j = 0; j < SEG; j++) {
      const a = 1 + (i - 1) * SEG + j, b = 1 + (i - 1) * SEG + (j + 1) % SEG, c = a + SEG, d = b + SEG;
      idx.push(a, b, c, b, d, c);
    }
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); this.geo.setIndex(idx);
    // each boulder: darker at the foot and in bands, paler on the worn top
    { const cc = []; for (let i = 0; i < pos.length; i += 3) { const y = pos[i + 1], band = Math.sin(y * 9 + pos[i] * 1.5) > 0.6 ? 0.86 : 1; const g = (0.66 + Math.max(0, y) * 0.42) * band * (0.93 + R() * 0.14); cc.push(g, g * 0.985, g * 0.96); } this.geo.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3)); }
    this.geo.computeVertexNormals();
    const c = (PALETTES[world.meta.biome] || PALETTES.forest).cls[ROCK];
    // ledges, slabs, humps and notches: drawn from the same height function the rig drives on
    this.fby = new Map(); this.pending = new Set();
    for (const f of world.feats) { const k = Math.floor(f.x / world.NS) + "," + Math.floor(f.z / world.NS); let l = this.fby.get(k); if (!l) this.fby.set(k, l = []); l.push(f); }
    this.fmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true, envMapIntensity: 0.25 });
    this.fcol = [c[0] * 0.5, c[1] * 0.47, c[2] * 0.45];
    this.mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(c[0] * 0.7, c[1] * 0.68, c[2] * 0.66), vertexColors: true, roughness: 1, metalness: 0, flatShading: true, envMapIntensity: 0.25 });
  }
  // One obstacle shape as a mesh, or null while a tile it stands on has not loaded yet.
  _feat(f) {
    const w = this.world, D = 0.25, nu = Math.ceil((f.u1 - f.u0) / D) + 1, nv = Math.ceil(2 * f.vw / D) + 1;
    for (const [a, b] of [[f.u0, -f.vw], [f.u0, f.vw], [f.u1, -f.vw], [f.u1, f.vw]]) if (!w.nearTile(f.x + a * f.c - b * f.s, f.z + a * f.s + b * f.c)) return null;
    const pos = new Float32Array(nu * nv * 3), col = new Float32Array(nu * nv * 3), add = new Float32Array(nu * nv), idx = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = f.u0 + i * D, v = -f.vw + j * D, x = f.x + u * f.c - v * f.s, z = f.z + u * f.s + v * f.c, a = w.featAdd(f, x, z), o = (j * nu + i) * 3;
      add[j * nu + i] = a; pos[o] = x; pos[o + 1] = w.ground(x, z) + (a > 0.004 ? a : -0.12); pos[o + 2] = z;
    }
    // colour: bedding layers that follow height, darker steep faces and hollows, a pale worn crest, grain, and the
    // black rubber two lines of tyres leave where everyone drives
    const hash = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i, o = k * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2], a = add[k], v = -f.vw + j * D;
      const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, nu - 1), j0 = Math.max(j - 1, 0), j1 = Math.min(j + 1, nv - 1);
      const du = (pos[(j * nu + i1) * 3 + 1] - pos[(j * nu + i0) * 3 + 1]) / ((i1 - i0) * D), dv = (pos[(j1 * nu + i) * 3 + 1] - pos[(j0 * nu + i) * 3 + 1]) / ((j1 - j0) * D);
      const steep = Math.min(1, Math.hypot(du, dv) / 1.4);
      const warp = Math.sin(x * 0.9 + z * 0.6) * 0.07 + Math.sin(x * 0.23 - z * 0.31) * 0.12;
      const layer = Math.sin((y + warp) * 15), bed = layer > 0.5 ? 1.16 : layer < -0.6 ? 0.74 : 1;
      let n = (0.86 + ((Math.sin(x * 2.3 + z * 1.7) + Math.sin(x * 0.71 - z * 1.13)) * 0.5 + 1) * 0.12) * (1 - 0.34 * steep) * (1 + (bed - 1) * (0.35 + 0.65 * steep)) * (0.94 + hash(i + f.x, j + f.z) * 0.12);
      if (steep < 0.35 && a > 0.05) n *= 1.08;                                      // worn, sun-bleached tops
      const track = Math.abs(Math.abs(v) - 0.85), wander = 0.12 * Math.sin((f.u0 + i * D) * 0.8 + f.x);
      const rub = a > 0.02 ? Math.max(0, 1 - Math.abs(track + wander) / 0.3) * (0.45 + 0.4 * hash(i * 3.1, j * 0.2)) : 0;
      const m = n * (1 - rub * 0.55), tint = Math.sin(x * 0.37 + z * 0.29) * 0.04;
      col[o] = this.fcol[0] * m * (1 + tint) + rub * 0.012; col[o + 1] = this.fcol[1] * m + rub * 0.012; col[o + 2] = this.fcol[2] * m * (1 - tint) + rub * 0.014;
    }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1;
      if (add[a] > 0.004 || add[b] > 0.004 || add[c] > 0.004 || add[d] > 0.004) idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.fmat); m.castShadow = true; m.receiveShadow = true; return m;
  }
  _feats(tile) {
    const key = tile.tx + "," + tile.tz, l = this.fby.get(key); if (!l) return;
    const made = this.fmesh = this.fmesh || new Map(); let list = made.get(key); if (!list) made.set(key, list = new Map());
    let wait = false;
    for (const f of l) { if (list.has(f)) continue; const m = this._feat(f); if (m) { list.set(f, m); this.scene.add(m); } else wait = true; }
    if (wait) this.pending.add(tile); else this.pending.delete(tile);
  }
  add(tile) {
    this.live = this.live || new Set(); this.live.add(tile);
    this._feats(tile); for (const t of [...this.pending]) if (t !== tile) this._feats(t);
    const l = this.by.get(tile.tx + "," + tile.tz); if (!l || this.tiles.has(tile)) return;
    const w = this.world, im = new THREE.InstancedMesh(this.geo, this.mat, l.length), m = new THREE.Matrix4(), sh = new THREE.Matrix4(), col = new THREE.Color();
    l.forEach((r, i) => {
      const x = r[0], z = r[1], e = 0.5, gx = (w.ground(x + e, z) - w.ground(x - e, z)) / (2 * e), gz = (w.ground(x, z + e) - w.ground(x, z - e)) / (2 * e);
      const a = (x * 12.9898 + z * 78.233) % 6.2832, t = 0.7 + ((x * 3.7 + z * 1.3) % 1 + 1) % 1 * 0.5;
      m.makeRotationY(a).scale(new THREE.Vector3(r[2], r[3], r[2]));
      sh.set(1, 0, 0, x, gx, 1, gz, w.ground(x, z), 0, 0, 1, z, 0, 0, 0, 1);
      im.setMatrixAt(i, sh.multiply(m)); im.setColorAt(i, col.setScalar(t));
    });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
    this.scene.add(im); this.tiles.set(tile, im);
  }
  remove(tile) {
    const im = this.tiles.get(tile); if (im) { this.scene.remove(im); im.dispose(); this.tiles.delete(tile); }
    if (this.live) this.live.delete(tile); this.pending.delete(tile);
    const key = tile.tx + "," + tile.tz, list = this.fmesh && this.fmesh.get(key);
    if (list) { for (const m of list.values()) { this.scene.remove(m); m.geometry.dispose(); } this.fmesh.delete(key); }
  }
  dispose() { for (const t of [...(this.live || [])]) this.remove(t); this.geo.dispose(); this.mat.dispose(); this.fmat.dispose(); }
}

// ---------------------------------------------------------------- water
export function buildWater(scene, world) {
  const mat = new THREE.MeshPhysicalMaterial({ color: world.meta.biome === "slickrock" ? "#5a6a58" : "#31575c", transparent: true, opacity: 0.78, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.6 });
  const list = [];
  for (const w of world.waters) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), mat);
    m.scale.set(w.rx, 1, w.rz); m.rotation.y = -w.rot; m.position.set(w.x, w.level, w.z); m.renderOrder = 2; scene.add(m); list.push(m);
  }
  return { dispose() { for (const m of list) { scene.remove(m); m.geometry.dispose(); } mat.dispose(); } };
}

// ---------------------------------------------------------------- trail markers
function banner(text, sub, color, size = 58) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128; const g = c.getContext("2d");
  g.fillStyle = color; g.fillRect(0, 0, 512, 128); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, 512, 10); g.fillRect(0, 118, 512, 10);
  g.fillStyle = "#1b1c1e"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 " + size + "px Georgia, serif"; g.fillText(text, 256, 52, 490);
  g.font = "600 30px Georgia, serif"; g.fillText(sub, 256, 98);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const TERRAIN_COLOR = { R: "#c9a27a", S: "#e2c078", W: "#7fb6cf", N: "#e8eef5", M: "#9a7a55" };
export class Markers {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.group = new THREE.Group(); scene.add(this.group);
    const m = world.meta, post = new THREE.MeshStandardMaterial({ color: "#5a4632", roughness: 0.9 });
    const gate = (s, text, sub, color) => {
      const o = {}; world.pathAt(s, o);
      const g = new THREE.Group(), half = 4.6;
      const ys = [-1, 1].map(sd => world.height(o.x - o.hz * half * sd, o.z + o.hx * half * sd)), top = Math.max(ys[0], ys[1], world.height(o.x, o.z)) + 4.6;
      [-1, 1].forEach((sd, i) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, top - ys[i] + 0.9, 8), post); p.position.set(o.x - o.hz * half * sd, (top + ys[i] + 0.3) / 2, o.z + o.hx * half * sd); p.castShadow = true; g.add(p); });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 0.5), new THREE.MeshBasicMaterial({ map: banner(text, sub, color), side: THREE.DoubleSide }));
      b.position.set(o.x, top - 0.5, o.z); b.rotation.y = Math.atan2(-o.hx, -o.hz); g.add(b);
      this.group.add(g);
    };
    gate(Math.min(14, world.length * 0.05), m.name.toUpperCase().slice(0, 26), "TRAILHEAD · " + (world.length / 1609.34).toFixed(1) + " MILES", "#e0a33a");
    gate(world.length - 8, "TRAIL END", m.name.toUpperCase().slice(0, 26), "#e0a33a");
    // a trail sign before each named obstacle: its name, its rating, and which side the easier line is on
    for (const ob of world.obstacles) {
      const o = {}; world.pathAt(Math.max(2, ob.s0 - 7), o);
      const sd = ob.bypass ? -ob.bypass : 1, d = 4.4 * sd, x = o.x - o.hz * d, z = o.z + o.hx * d, y = world.height(x, z);
      const sub = (ob.rating ? "◆".repeat(ob.rating) + "◇".repeat(5 - ob.rating) : "") + (ob.bypass ? (ob.bypass > 0 ? "   EASIER LINE →" : "   ← EASIER LINE") : "");
      const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 6), post); p.position.set(x, y + 1.15, z); p.castShadow = true; g.add(p);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map: banner(ob.name.toUpperCase().slice(0, 24), sub, ob.rating >= 4 ? "#d9783f" : "#d8c9a3", 44), side: THREE.DoubleSide }));
      b.position.set(x, y + 2.3, z); b.rotation.y = Math.atan2(-o.hx, -o.hz); g.add(b);
      this.group.add(g);
    }
    // painted dashes on rock, as on the slickrock trails; small cairns elsewhere
    this.dashGeo = new THREE.PlaneGeometry(0.16, 1.0).rotateX(-Math.PI / 2);
    this.dashMat = new THREE.MeshBasicMaterial({ color: "#efe9da", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
    this.dash = new THREE.InstancedMesh(this.dashGeo, this.dashMat, 90); this.dash.count = 0; this.dash.frustumCulled = false; this.group.add(this.dash);
    this.lineMat = new THREE.MeshBasicMaterial({ color: "#f0a530", transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide });
    this.line = new THREE.Mesh(new THREE.BufferGeometry(), this.lineMat); this.line.frustumCulled = false; this.line.visible = false; this.group.add(this.line);
    this.linePos = new Float32Array(60 * 2 * 3);
    this.line.geometry.setAttribute("position", new THREE.BufferAttribute(this.linePos, 3));
    const idx = []; for (let i = 0; i < 59; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.line.geometry.setIndex(idx);
    this.lastS = -1e9;
  }
  update(s, showLine) {
    const w = this.world;
    if (Math.abs(s - this.lastS) > 12) {
      this.lastS = s;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), n = [0, 1, 0], up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), o = {};
      let k = 0;
      for (let d = Math.max(0, Math.floor((s - 60) / 9) * 9); d < s + 420 && d < w.length && k < 90; d += 9) {
        w.pathAt(d, o);
        if (w.surface(o.x, o.z) !== ROCK) continue;
        w.normal(o.x, o.z, n, 0.6); nv.set(n[0], n[1], n[2]);
        q.setFromUnitVectors(up, nv); q2.setFromAxisAngle(up, Math.atan2(o.hx, o.hz)); q.multiply(q2);
        p.set(o.x, w.height(o.x, o.z) + 0.03, o.z); m4.compose(p, q, sc); this.dash.setMatrixAt(k++, m4);
      }
      this.dash.count = k; this.dash.instanceMatrix.needsUpdate = true;
    }
    this.line.visible = !!showLine;
    if (showLine) {
      const o = {}, a = this.linePos;
      for (let i = 0; i < 60; i++) {
        w.pathAt(s + 3 + i * 1.5, o);
        for (let sd = 0; sd < 2; sd++) { const k = sd ? 0.22 : -0.22, x = o.x - o.hz * k, z = o.z + o.hx * k, j = (i * 2 + sd) * 3; a[j] = x; a[j + 1] = w.height(x, z) + 0.06; a[j + 2] = z; }
      }
      this.line.geometry.attributes.position.needsUpdate = true;
    }
  }
  dispose() { this.scene.remove(this.group); }
}

// ---------------------------------------------------------------- dust, mud, spray
export class Particles {
  constructor(scene, max = 700) {
    this.n = max; this.i = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ttl = new Float32Array(max); this.grav = new Float32Array(max); this.grow = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } },
      vertexShader: "attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uScale; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(-mv.z, 0.5); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.12, length(d)); if (a * vC.a < 0.01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a);\n#include <colorspace_fragment>\n}"
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points); this.scene = scene;
  }
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, ttl, grav, grow) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a; this.size[i] = size; this.life[i] = ttl; this.ttl[i] = ttl; this.grav[i] = grav; this.grow[i] = grow;
  }
  update(dt, h) {
    const { pos, vel, life, col, size, n } = this;
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) { if (col[i * 4 + 3] !== 0) col[i * 4 + 3] = 0; continue; }
      life[i] -= dt; vel[i * 3 + 1] -= this.grav[i] * dt;
      const k = 1 - Math.min(1, dt * (this.grav[i] > 3 ? 0.3 : 1.6)); vel[i * 3] *= k; vel[i * 3 + 2] *= k;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      size[i] += this.grow[i] * dt;
      col[i * 4 + 3] *= 1 - Math.min(1, dt / Math.max(life[i], 0.05) * 0.9);
      if (life[i] <= 0) col[i * 4 + 3] = 0;
    }
    const g = this.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
    this.mat.uniforms.uScale.value = h * 0.9;
  }
  dispose() { this.scene.remove(this.points); this.points.geometry.dispose(); this.mat.dispose(); }
}
// What the tyres throw up, by ground type. Called once a frame.
export function wheelSpray(parts, veh, palette, dt, budget) {
  const R = Math.random;
  for (let i = 0; i < 4; i++) {
    const wh = veh.wheels[i]; if (!wh.contact) continue;
    const sp = Math.abs(wh.vl), act = wh.spin * 1.6 + sp * 0.25 * (wh.slip > 0.6 ? 1.5 : 0.6);
    if (act < 0.4) continue;
    const sd = SURFACES[wh.surf], c = palette.cls[wh.surf], s = 1 / 0.45;
    const bx = -veh.m[6], bz = -veh.m[8], back = wh.spin > 0.5 ? -1 : -0.3, dirS = veh.drive < 0 ? -1 : 1;
    let n = Math.min(3, act * dt * 14 * budget); if (R() < n % 1) n++; n = Math.floor(n);
    for (let k = 0; k < n; k++) {
      const jx = (R() - 0.5) * 0.3, jz = (R() - 0.5) * 0.3;
      if (wh.water > 0.08) parts.emit(wh.px + jx, wh.py + wh.water, wh.pz + jz, bx * back * dirS * (1 + act) + (R() - 0.5) * 3, 2 + R() * 2.5 + sp * 0.3, bz * back * dirS * (1 + act) + (R() - 0.5) * 3, 0.86, 0.92, 0.95, 0.7, 0.18 + R() * 0.2, 0.9, 9.8, 0.25);
      else if (wh.surf === MUD) parts.emit(wh.px + jx, wh.py + 0.1, wh.pz + jz, bx * back * dirS * (1.5 + act * 1.2) + (R() - 0.5) * 2, 1.5 + R() * 2.5 + act * 0.5, bz * back * dirS * (1.5 + act * 1.2) + (R() - 0.5) * 2, Math.pow(c[0], 0.45) * 0.8, Math.pow(c[1], 0.45) * 0.8, Math.pow(c[2], 0.45) * 0.8, 1, 0.09 + R() * 0.1, 1.2, 9.8, 0);
      else if (wh.surf === SNOW) parts.emit(wh.px + jx, wh.py + 0.1, wh.pz + jz, bx * back * dirS * (1 + act) + (R() - 0.5) * 2, 1 + R() * 2, bz * back * dirS * (1 + act) + (R() - 0.5) * 2, 0.97, 0.98, 1, 0.75, 0.2 + R() * 0.25, 0.9, 5, 0.5);
      else if (sd.dust > 0.05) parts.emit(wh.px + jx, wh.py + 0.15, wh.pz + jz, bx * back * dirS * (0.5 + act * 0.4) + (R() - 0.5) * 1.2, 0.4 + R() * 0.9, bz * back * dirS * (0.5 + act * 0.4) + (R() - 0.5) * 1.2,
        Math.pow(c[0], 0.45) * 1.05, Math.pow(c[1], 0.45) * 1.05, Math.pow(c[2], 0.45) * 1.05, 0.26 * sd.dust * Math.min(1, act * 0.5), 0.7 + R() * 0.6, 1.6 + R() * 1.2, -0.25, 1.4);
    }
  }
}

// ---------------------------------------------------------------- winch line and traction boards
export class Recovery {
  constructor(scene) {
    this.scene = scene;
    this.cable = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: "#d8d2c4" }));
    // the snatch block: a pulley at the anchor, with the line run back to the rig
    this.block = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 14).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#c23b2a", roughness: 0.5, metalness: 0.5 })); this.block.visible = false; scene.add(this.block);
    this.cable.frustumCulled = false; this.cable.visible = false; scene.add(this.cable);
    // the tow strap between two rigs: a flat yellow band that sags when slack
    this.strap = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9 * 3), 3)), new THREE.LineBasicMaterial({ color: "#f2c230" }));
    this.strap.frustumCulled = false; this.strap.visible = false; scene.add(this.strap);
    this.anchor = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 8), new THREE.MeshStandardMaterial({ color: "#e0a33a", emissive: "#6a4a10" })); this.anchor.visible = false; scene.add(this.anchor);
    this.boardGeo = new THREE.BoxGeometry(0.34, 0.05, 1.15); this.boardMat = new THREE.MeshStandardMaterial({ color: "#d1621e", roughness: 0.8 }); this.boards = [];
  }
  update(veh, world) {
    const w = veh.winch; this.cable.visible = this.anchor.visible = !!w;
    if (w && w.hx !== undefined) { const a = this.cable.geometry.attributes.position; a.setXYZ(0, w.hx, w.hy, w.hz); a.setXYZ(1, w.ax, w.ay + (w.double ? 0.3 : 0), w.az);
      // doubled: the line comes back from the block to the other side of the bumper
      if (w.double) { const dx = w.ax - w.hx, dz = w.az - w.hz, d = Math.hypot(dx, dz) || 1; a.setXYZ(2, w.hx - dz / d * 0.5, w.hy, w.hz + dx / d * 0.5); } else a.setXYZ(2, w.ax, w.ay, w.az);
      a.needsUpdate = true; this.anchor.position.set(w.ax, w.ay + 0.1, w.az); this.block.position.set(w.ax, w.ay + 0.3, w.az); this.block.rotation.y = Math.atan2(w.ax - w.hx, w.az - w.hz); }
    this.block.visible = !!(w && w.double);
    const st = veh.strap; this.strap.visible = !!(st && st.hx !== undefined);
    if (this.strap.visible) {
      const a = this.strap.geometry.attributes.position, d = Math.hypot(st.ax - st.hx, st.ay - st.hy, st.az - st.hz), sag = Math.max(0, st.len - d) * 0.6 + 0.05;
      for (let i = 0; i < 9; i++) { const t = i / 8, x = st.hx + (st.ax - st.hx) * t, z = st.hz + (st.az - st.hz) * t, y = st.hy + (st.ay - st.hy) * t - sag * 4 * t * (1 - t); a.setXYZ(i, x, Math.max(y, world.height(x, z) + 0.04), z); }
      a.needsUpdate = true;
    }
    while (this.boards.length > world.boards.length) { const m = this.boards.pop(); this.scene.remove(m); }
    while (this.boards.length < world.boards.length) {
      const b = world.boards[this.boards.length], m = new THREE.Mesh(this.boardGeo, this.boardMat), n = [0, 1, 0];
      world.normal(b.x, b.z, n, 0.5);
      m.position.set(b.x, world.height(b.x, b.z) + 0.03, b.z);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], n[1], n[2]));
      m.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(b.ax, b.az)));
      m.castShadow = true; m.receiveShadow = true; this.scene.add(m); this.boards.push(m);
    }
  }
  dispose() { this.scene.remove(this.cable); this.scene.remove(this.block); this.scene.remove(this.strap); this.scene.remove(this.anchor); for (const m of this.boards) this.scene.remove(m); }
}

// The spotter: someone on foot at the obstacle, walking backwards ahead of the rig and calling the line with their arms.
const SPOT_SIGN = { come: ["COME AHEAD", "#d8c9a3"], left: ["◀ DRIVER LEFT", "#e0a33a"], right: ["DRIVER RIGHT ▶", "#e0a33a"], stop: ["STOP", "#d9583f"], easy: ["EASY · SLOW", "#d9783f"], good: ["YOU'RE THROUGH", "#9cc46a"] };
export class Spotter {
  constructor(scene, world) {
    this.scene = scene; this.world = world; const g = this.g = new THREE.Group(); g.visible = false; scene.add(g);
    const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const part = (geo, c, x, y, z, to = g) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.castShadow = true; to.add(m); return m; };
    part(new THREE.CylinderGeometry(0.09, 0.08, 0.86, 7), "#3c4a5c", -0.11, 0.43, 0); part(new THREE.CylinderGeometry(0.09, 0.08, 0.86, 7), "#3c4a5c", 0.11, 0.43, 0);
    part(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 9), "#e8782a", 0, 1.17, 0);                    // bright vest, easy to pick out
    part(new THREE.CylinderGeometry(0.205, 0.2, 0.07, 9), "#f2e9c8", 0, 1.2, 0);
    part(new THREE.SphereGeometry(0.125, 10, 8), "#c99b76", 0, 1.63, 0);
    part(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), "#6b5a3c", 0, 1.73, 0); part(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 10), "#6b5a3c", 0, 1.78, 0);
    // arms hang from the shoulders; each is a group so a signal is just two rotations
    this.arms = [-1, 1].map(sd => { const a = new THREE.Group(); a.position.set(sd * 0.25, 1.42, 0); g.add(a);
      part(new THREE.CylinderGeometry(0.055, 0.05, 0.6, 6), "#e8782a", 0, -0.3, 0, a); part(new THREE.SphereGeometry(0.065, 7, 6), "#c99b76", 0, -0.63, 0, a); return a; });
    this.tex = {}; for (const k in SPOT_SIGN) this.tex[k] = banner(SPOT_SIGN[k][0], "", SPOT_SIGN[k][1], 64);
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.come, depthTest: false, transparent: true })); this.sign.scale.set(3.0, 0.75, 1); this.sign.position.set(0, 2.5, 0); g.scale.setScalar(1.12); this.sign.renderOrder = 5; g.add(this.sign);
    this.ps = null; this.t = 0; this.sig = "";
  }
  // returns the signal being given, or "" when there is no obstacle to spot
  update(dt, veh, s, ob) {
    const w = this.world;
    if (!ob || s < ob.s0 - 32 || s > ob.s1 + 9) { this.g.visible = false; this.ps = null; return this.sig = ""; }
    this.t += dt; this.g.visible = true;
    // stay a few lengths ahead, inside the obstacle, and walk rather than jump
    const want = Math.max(ob.s0 - 10, Math.min(ob.s1 + 7, s + 8));
    if (this.ps === null || Math.abs(want - this.ps) > 25) this.ps = want; else this.ps += Math.max(-2.2 * dt, Math.min(2.2 * dt, want - this.ps));
    const o = this._o || (this._o = {}), side = (ob.bypass ? -ob.bypass : 1) * 2.5;
    w.pathAt(this.ps, o); const x = o.x - o.hz * side, z = o.z + o.hx * side;
    this.g.position.set(x, w.height(x, z), z); this.g.rotation.y = Math.atan2(veh.p[0] - x, veh.p[2] - z);
    // where the nose is heading, against the line
    const t = this._t || (this._t = [0, 0, 0]); veh.toWorld(0, 0, -veh.a - 3.5, t); w.pathAt(s + veh.a + 3.5, o);
    const lat = (t[0] - o.x) * -o.hz + (t[2] - o.z) * o.hx, sp = Math.abs(veh.fwdSpeed);
    let sig = s > ob.s1 + 1 ? "good" : veh.upY < 0.82 ? "stop" : sp > 4.5 && s > ob.s0 - 8 ? "easy" : lat > 0.75 ? "left" : lat < -0.75 ? "right" : "come";
    if (sig !== this.sig) { this.sig = sig; this.sign.material.map = this.tex[sig]; this.sign.material.needsUpdate = true; }
    const [L, R] = this.arms, wave = Math.sin(this.t * 7), set = (a, rx, rz) => { a.rotation.x = rx; a.rotation.z = rz; };
    // the spotter faces the driver, so the driver's left is the spotter's right arm
    if (sig === "come") { set(L, -2.0 + wave * 0.45, 0.15); set(R, -2.0 + wave * 0.45, -0.15); }
    else if (sig === "left") { set(R, 0, 1.5 + wave * 0.12); set(L, -1.9 + wave * 0.4, 0.15); }
    else if (sig === "right") { set(L, 0, -1.5 - wave * 0.12); set(R, -1.9 + wave * 0.4, -0.15); }
    else if (sig === "stop") { set(L, 0, -2.75); set(R, 0, 2.75); }
    else if (sig === "easy") { set(L, -1.2 + wave * 0.3, -0.5); set(R, -1.2 + wave * 0.3, 0.5); }
    else { set(L, 0, -2.4 + wave * 0.2); set(R, 0, 2.4 - wave * 0.2); }
    return sig;
  }
  dispose() { this.scene.remove(this.g); }
}

// The survey drone: a small quadcopter that lifts off the rig and flies the next obstacle.
export class Drone {
  constructor(scene) {
    this.scene = scene; const g = this.g = new THREE.Group(); g.visible = false; scene.add(g);
    const body = new THREE.MeshStandardMaterial({ color: "#2a2d31", roughness: 0.5 }), blade = new THREE.MeshBasicMaterial({ color: "#d8d2c4", transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.34), body));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshBasicMaterial({ color: "#ff5a3a" })); lamp.position.set(0, 0, 0.18); g.add(lamp);
    this.rotors = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.34), body); arm.position.set(sx * 0.17, 0, sz * 0.17); arm.rotation.y = sx * sz * 0.78; g.add(arm);
      const r = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12).rotateX(-Math.PI / 2), blade); r.position.set(sx * 0.28, 0.05, sz * 0.28); g.add(r); this.rotors.push(r);
    }
  }
  place(x, y, z, yaw, t) { this.g.visible = true; this.g.position.set(x, y, z); this.g.rotation.set(Math.sin(t * 3) * 0.05, yaw, Math.cos(t * 2.3) * 0.05); for (const r of this.rotors) r.rotation.y = t * 40; }
  hide() { this.g.visible = false; }
  dispose() { this.scene.remove(this.g); }
}
