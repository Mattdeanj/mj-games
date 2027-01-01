// The shade a hill throws: which ground the sun cannot reach because higher ground stands in the way, and which ground sits
// down in a gully or hollow where less of the sky is seen. The sun's own shadow picture only reaches a few dozen metres
// (trees, the rig); this is the rest of the country. It is worked out once when a trail loads, from the 8 m ground, a few
// rows at a time so nothing stalls, into one small picture every material reads: red is sunlight (0 in full shade), green
// is open sky (lower in a hollow).
import * as THREE from "../vendor/three.module.min.js";

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); white.needsUpdate = true;
// One for the whole game: the ground, the plants and the stones all look here.
//  map, box (x0, z0, 1 / width, 1 / depth), k (how much of it shows: 0 until it is ready, and at night),
//  rig (how bright the ground at the rig is against open ground: the sun lamp is dimmed by the shade at the rig, so
//  everything near it falls into shade together, and the far ground is given that much back)
export const SHADE = { map: { value: white }, box: { value: new THREE.Vector4(0, 0, 0, 0) }, k: { value: 0 }, rig: { value: 1 } };
// Something big going through the trees (js/hunted.js): x, z, how far round it leaves shake, m, and how much.
export const STIR = { value: new THREE.Vector4(0, 0, 9, 0) };
export const STIR_GLSL = `
#ifdef USE_INSTANCING
{ float q = uStir.w * (1.0 - smoothstep(0.0, uStir.z, distance(instanceMatrix[3].xz, uStir.xy))) * min(max(position.y, 0.0), 9.0); if (q > 0.0) { transformed.x += q * 0.05 * sin(uTime * 9.0 + position.y * 0.6); transformed.z += q * 0.05 * sin(uTime * 11.0 + position.y * 0.5 + 1.0); } }
#endif`;
export const SHADE_AMB = 0.55;      // how bright ground the sun cannot reach is, against ground it can
// What the materials add to their shaders. `rhShade(xz)` gives what to multiply the colour by.
export const SHADE_GLSL = `uniform sampler2D uShadeMap; uniform vec4 uShadeBox; uniform float uShadeK; uniform float uShadeRig; uniform vec4 uStir;
float rhShade(vec2 xz){ vec2 s = texture2D(uShadeMap, (xz - uShadeBox.xy) * uShadeBox.zw).rg; return mix(1.0, mix(${SHADE_AMB.toFixed(2)}, 1.0, s.r) * s.g, uShadeK) / uShadeRig; }
`;
export function shadeUniforms(u) { u.uShadeMap = SHADE.map; u.uShadeBox = SHADE.box; u.uShadeK = SHADE.k; u.uShadeRig = SHADE.rig; u.uStir = STIR; }

export class HillShade {
  // world: needs coarse(x, z) and its 8 m tiles (mid, MS); sunDir: unit vector toward the sun
  constructor(world, sunDir, maxSide = 640) {
    this.world = world; this.done = false; this.t = 0; this.night = false;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of world.mid.values()) { x0 = Math.min(x0, t.tx * world.MS); z0 = Math.min(z0, t.tz * world.MS); x1 = Math.max(x1, (t.tx + 1) * world.MS); z1 = Math.max(z1, (t.tz + 1) * world.MS); }
    if (!isFinite(x0) || sunDir.y < 0.02) { this.done = true; this.dead = true; return; }
    const cell = this.cell = Math.max(12, Math.max(x1 - x0, z1 - z0) / maxSide), w = this.w = Math.ceil((x1 - x0) / cell) + 1, h = this.h = Math.ceil((z1 - z0) / cell) + 1;
    this.x0 = x0; this.z0 = z0; this.H = new Float32Array(w * h); this.px = new Uint8Array(w * h * 4).fill(255);
    // one step of the walk toward the sun is one cell along the ground; rise is how much the sun's ray climbs in that step
    const hl = Math.hypot(sunDir.x, sunDir.z) || 1e-6; this.sx = sunDir.x / hl; this.sz = sunDir.z / hl; this.rise = sunDir.y / hl * cell;
    this.row = 0; this.stage = 0;
    SHADE.box.value.set(x0 - cell / 2, z0 - cell / 2, 1 / (w * cell), 1 / (h * cell)); SHADE.k.value = 0; SHADE.rig.value = 1; SHADE.map.value = white;
    this._work = () => { if (this.dead) return; const t0 = performance.now(); while (!this.done && performance.now() - t0 < 6) this._rows(4); if (!this.done) this._timer = setTimeout(this._work, 0); };
    this._timer = setTimeout(this._work, 0);
  }
  _rows(n) {
    const { w, h, cell, H, px, world } = this;
    for (let r = 0; r < n && !this.done; r++) {
      const j = this.row;
      if (this.stage === 0) { for (let i = 0; i < w; i++) H[j * w + i] = world.coarse(this.x0 + i * cell, this.z0 + j * cell); }
      else if (this.stage === 1) {
        // toward the sun: the lowest the ray passes over the ground (as a slope), up to 1.6 km off
        const steps = Math.min(140, Math.ceil(1600 / cell)), sx = this.sx, sz = this.sz, rise = this.rise;
        for (let i = 0; i < w; i++) {
          const h0 = H[j * w + i] + 1.5; let clear = 1;
          for (let k = 1; k <= steps; k++) {
            const fx = i + sx * k, fz = j + sz * k; if (fx < 0 || fz < 0 || fx > w - 1.001 || fz > h - 1.001) break;
            const a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, o = b * w + a, hh = (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + w] * (1 - u) + H[o + w + 1] * u) * v;
            const c = (h0 + rise * k - hh) / (k * cell); if (c < clear) { clear = c; if (c < -0.02) break; }
          }
          // a soft edge: the sun is a disc, so the ray clearing the ridge by a little is part shade
          const s = Math.min(1, Math.max(0, (clear + 0.01) / 0.05));
          // open sky: ground below the average of the country round it sees less of it
          let sum = 0, cnt = 0; for (let b = -6; b <= 6; b += 3) for (let a = -6; a <= 6; a += 3) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= w || z >= h) continue; sum += H[z * w + x]; cnt++; }
          const sunk = Math.max(0, sum / cnt - H[j * w + i]) / (cell * 5), sky = 1 - 0.38 * Math.min(1, sunk * 1.6);
          const o = (j * w + i) * 4; px[o] = Math.round(s * s * (3 - 2 * s) * 255); px[o + 1] = Math.round(sky * 255);
        }
      }
      if (++this.row >= h) { this.row = 0; if (++this.stage === 2) this._finish(); }
    }
  }
  _finish() {
    const { w, h, px } = this;
    // soften it once (the picture is stretched over 12 m or more a cell), and leave the outer edge open, so ground beyond it is unshaded
    const a = new Uint8Array(px);
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) for (let c = 0; c < 2; c++) { const o = (j * w + i) * 4 + c; px[o] = (a[o] * 4 + a[o - 4] * 2 + a[o + 4] * 2 + a[o - w * 4] * 2 + a[o + w * 4] * 2 + a[o - w * 4 - 4] + a[o - w * 4 + 4] + a[o + w * 4 - 4] + a[o + w * 4 + 4]) >> 4; }
    for (let i = 0; i < w; i++) for (const j of [0, h - 1]) { const o = (j * w + i) * 4; px[o] = px[o + 1] = 255; }
    for (let j = 0; j < h; j++) for (const i of [0, w - 1]) { const o = (j * w + i) * 4; px[o] = px[o + 1] = 255; }
    const t = this.tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    // where the valley floors lie and how much country stands above them, for the mist (js/post.js)
    { const s = Array.from(this.H.filter((_, i) => i % 23 === 0)).sort((a, b) => a - b); this.floor = s[Math.floor(s.length * 0.08)]; this.relief = s[Math.floor(s.length * 0.9)] - this.floor; }
    SHADE.map.value = t; this.done = true; this.H = null;
  }
  // How much sun reaches (x, z): 1 in the open, 0 in full shade. Read from the finished picture.
  sun(x, z) {
    if (!this.tex) return 1;
    const fx = Math.min(this.w - 1.001, Math.max(0, (x - this.x0) / this.cell)), fz = Math.min(this.h - 1.001, Math.max(0, (z - this.z0) / this.cell));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, p = this.px, w = this.w, o = (j * w + i) * 4;
    return ((p[o] * (1 - u) + p[o + 4] * u) * (1 - v) + (p[o + w * 4] * (1 - u) + p[o + w * 4 + 4] * u) * v) / 255;
  }
  // Once a frame: fade the shade in when it is ready (and out at night), and say how much sun the lamp should give at the rig.
  update(dt, x, z, night) {
    if (this.dead) return 1;
    const want = this.tex && !night ? 1 : 0, k = SHADE.k.value + Math.sign(want - SHADE.k.value) * Math.min(Math.abs(want - SHADE.k.value), dt / 1.2); SHADE.k.value = k;
    const s = 1 - k * (1 - this.sun(x, z)); this.at = this.at === undefined ? s : this.at + (s - this.at) * Math.min(1, dt * 3);
    SHADE.rig.value = SHADE_AMB + (1 - SHADE_AMB) * this.at;
    return this.at;
  }
  dispose() { this.dead = true; clearTimeout(this._timer); if (this.tex) this.tex.dispose(); SHADE.map.value = white; SHADE.k.value = 0; SHADE.rig.value = 1; }
}
