// Draws the ground: detailed 1 m tiles along the trail, 16 m tiles around them, one coarse sheet to the horizon.
// Coarser layers are pushed down under finer ones that are showing, so they never poke through.
import * as THREE from "../vendor/three.module.min.js";
import { DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED } from "./surfaces.js";

const lin = c => Math.pow(c / 255, 2.2);
const L = (r, g, b) => [lin(r), lin(g), lin(b)];
// Ground colours by landscape (sRGB bytes): dirt, rock, sand, mud, snow, grass, gravel, creek bed
export const PALETTES = {
  slickrock: { cls: [L(168, 116, 86), L(226, 176, 142), L(214, 152, 108), L(84, 56, 40), L(240, 242, 248), L(138, 132, 84), L(180, 140, 112), L(120, 92, 70)], far: L(196, 138, 104), cliff: L(190, 124, 92), veg: L(96, 104, 62), tint: 0.5, band: 1.0 },
  desert:    { cls: [L(150, 118, 88), L(150, 126, 110), L(206, 176, 132), L(82, 60, 44), L(240, 242, 248), L(140, 134, 84), L(166, 148, 124), L(118, 100, 80)], far: L(170, 140, 108), cliff: L(134, 108, 92), veg: L(104, 110, 66), tint: 0.55, band: 0.5 },
  alpine:    { cls: [L(112, 90, 68), L(136, 132, 128), L(180, 160, 128), L(66, 50, 38), L(242, 244, 250), L(104, 128, 66), L(140, 132, 122), L(104, 100, 92)], far: L(96, 112, 84), cliff: L(128, 124, 122), veg: L(52, 78, 48), tint: 0.5, band: 0.15 },
  sierra:    { cls: [L(128, 104, 80), L(176, 172, 164), L(200, 184, 150), L(72, 54, 40), L(242, 244, 250), L(112, 128, 70), L(160, 152, 138), L(120, 116, 106)], far: L(120, 124, 100), cliff: L(170, 166, 158), veg: L(58, 82, 50), tint: 0.5, band: 0.1 },
  forest:    { cls: [L(104, 80, 56), L(124, 118, 108), L(176, 152, 112), L(64, 46, 32), L(242, 244, 250), L(86, 122, 58), L(138, 126, 110), L(96, 88, 74)], far: L(66, 98, 60), cliff: L(118, 110, 100), veg: L(46, 82, 42), tint: 0.5, band: 0.2 },
  pine:      { cls: [L(128, 104, 74), L(132, 124, 112), L(214, 196, 152), L(70, 52, 36), L(242, 244, 250), L(104, 132, 66), L(160, 148, 126), L(110, 100, 82)], far: L(84, 110, 66), cliff: L(126, 116, 104), veg: L(58, 92, 48), tint: 0.5, band: 0.1 },
  prairie:   { cls: [L(120, 96, 66), L(140, 130, 116), L(196, 172, 128), L(68, 50, 34), L(242, 244, 250), L(128, 140, 70), L(156, 142, 120), L(104, 94, 78)], far: L(124, 136, 78), cliff: L(134, 122, 106), veg: L(76, 104, 50), tint: 0.55, band: 0.2 }
};
// how each class reads to the shader: [rockiness, smooth-sand, gloss, -]
const MAT = [[0.25, 0.2, 0, 0], [1, 0, 0.05, 0], [0, 1, 0, 0], [0.1, 0.5, 0.7, 0], [0, 0.9, 0.5, 0], [0.1, 0.3, 0, 0], [0.5, 0.2, 0, 0], [0.6, 0.2, 0.6, 0]];

function hash2(x, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}

function detailTexture() {
  // R fine grain, G soft blotches, B cracks, A pebbles. Tiles.
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d"), img = g.createImageData(n, n), d = img.data;
  const per = (x, z, s) => { // tiling value noise
    const f = n / s, X = x / s, Z = z / s, ix = Math.floor(X), iz = Math.floor(Z); let fx = X - ix, fz = Z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
    const w = (a, b) => hash2(((a % f) + f) % f + s * 131, ((b % f) + f) % f);
    return (w(ix, iz) + (w(ix + 1, iz) - w(ix, iz)) * fx) * (1 - fz) + (w(ix, iz + 1) + (w(ix + 1, iz + 1) - w(ix, iz + 1)) * fx) * fz;
  };
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const o = (z * n + x) * 4;
    const grain = per(x, z, 2) * 0.5 + per(x, z, 4) * 0.3 + hash2(x, z) * 0.2;
    const blot = per(x, z, 32) * 0.6 + per(x, z, 16) * 0.4;
    const cr = Math.abs(per(x, z, 16) * 0.6 + per(x, z, 8) * 0.4 - 0.5); const crack = Math.min(1, cr * 9);
    const peb = Math.pow(per(x, z, 4) * 0.6 + per(x, z, 8) * 0.4, 3) * 2.2;
    d[o] = grain * 255; d[o + 1] = blot * 255; d[o + 2] = crack * 255; d[o + 3] = Math.min(1, peb) * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.premultiplyAlpha = false;
  return t;
}

export class TerrainView {
  constructor(scene, world, colorImg) {
    this.scene = scene; this.world = world; this.meta = world.meta;
    this.pal = PALETTES[this.meta.biome] || PALETTES.forest;
    this.colorImg = colorImg;       // {data,w,h} of the satellite picture, or null
    if (colorImg) {
      // its mean, so the picture tints the ground types rather than replacing them
      let r = 0, g = 0, b = 0, n = 0; const d = colorImg.data;
      for (let i = 0; i < d.length; i += 4 * 37) { r += lin(d[i]); g += lin(d[i + 1]); b += lin(d[i + 2]); n++; }
      this.cmean = [r / n, g / n, b / n];
    }
    this.detail = detailTexture();
    this.mat = this._material(1);
    this.matFar = this._material(0);
    this.group = new THREE.Group(); scene.add(this.group);
    this.active = new Map();          // near tiles being drawn: key -> {mesh, lod, tile}
    this.midMesh = new Map();
    this.queue = [];
    this.onActive = null;             // callback(tile, on) for the scenery
    this._tint = [0, 0, 0];
    this._buildFar();
    for (const t of world.mid.values()) this._buildMid(t);
    this._depressFar();
  }

  _material(near) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    const tex = this.detail, band = this.pal.band;
    m.onBeforeCompile = sh => {
      sh.uniforms.uDetail = { value: tex }; sh.uniforms.uBand = { value: band };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aMat;\nvarying vec4 vMat;\nvarying vec3 vWp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMat = aMat;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;\nuniform float uBand;\nvarying vec4 vMat;\nvarying vec3 vWp;")
        .replace("#include <color_fragment>", `#include <color_fragment>
        {
          float dist = length(vWp - cameraPosition);
          float nearK = 1.0 - smoothstep(18.0, 90.0, dist);
          vec4 d1 = texture2D(uDetail, vWp.xz * 0.61);
          vec4 d2 = texture2D(uDetail, vWp.xz * 0.073 + 0.37);
          vec4 d3 = texture2D(uDetail, vWp.xz * 0.0091 + 0.11);
          float grain = mix(1.0, 0.8 + 0.4 * d1.r, nearK);
          float blotch = 0.9 + 0.2 * d2.g;
          float far = 0.9 + 0.2 * d3.g;
          float crack = mix(1.0, 0.82 + 0.18 * d2.b, vMat.x * 0.7) * mix(1.0, 0.7 + 0.3 * d1.b, vMat.x * nearK * 0.5);
          float pebble = mix(1.0, 1.0 - 0.45 * d1.a, (1.0 - vMat.y) * (1.0 - vMat.x * 0.5) * nearK);
          // sandstone banding follows the bedding, level across the slope
          float bandv = texture2D(uDetail, vec2(vWp.y * 0.19 + d3.g * 0.6, vWp.y * 0.023)).g;
          float band = mix(1.0, 0.86 + 0.28 * bandv, vMat.x * uBand);
          // ripples on sand
          float rip = mix(1.0, 0.93 + 0.14 * sin(vWp.x * 5.1 + vWp.z * 3.3 + d2.g * 9.0), vMat.y * nearK * 0.7);
          diffuseColor.rgb *= grain * blotch * far * crack * pebble * band * rip;
          // tyre marks on the worn line
          float tr = vMat.w * (0.55 + 0.45 * d2.r);
          diffuseColor.rgb *= 1.0 - 0.3 * tr * (0.6 + 0.4 * sin(vWp.x * 1.3) * sin(vWp.z * 1.7));
        }`)
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n{ float gloss = vMat.z; vec3 vd = normalize(cameraPosition - vWp); float fres = pow(1.0 - max(dot(vd, vec3(0.0, 1.0, 0.0)), 0.0), 3.0); gl_FragColor.rgb += gloss * fres * 0.22; }");
    };
    return m;
  }

  // Satellite colour at a point, linear rgb in this._tint; false if outside the picture.
  _sat(x, z) {
    const c = this.meta.color, im = this.colorImg;
    if (!c || !im) return false;
    const fx = (x - c.x0) / c.res - 0.5, fz = (z - c.z0) / c.res - 0.5;
    if (fx < 0 || fz < 0 || fx >= im.w - 1 || fz >= im.h - 1) return false;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, d = im.data, o = (j * im.w + i) * 4, t = this._tint;
    for (let k = 0; k < 3; k++) {
      const a = d[o + k], b = d[o + 4 + k], cc = d[o + im.w * 4 + k], dd = d[o + im.w * 4 + 4 + k];
      t[k] = lin((a * (1 - u) + b * u) * (1 - v) + (cc * (1 - u) + dd * u) * v);
    }
    return true;
  }

  // Colour of a ground point. Writes linear rgb into col[o..o+2].
  _shade(col, o, x, z, cls, tread, slopeY, ao, coarse) {
    const p = this.pal, c = p.cls[cls];
    let r = c[0], g = c[1], b = c[2];
    if (cls !== MUD && cls !== SNOW && cls !== BED && this._sat(x, z)) {
      const t = this._tint, m = this.cmean, k = p.tint * (cls === GRAVEL ? 0.5 : 1);
      // keep the class's own brightness, borrow the picture's hue and its light-and-dark
      r *= 1 + k * (Math.min(2.2, t[0] / m[0]) - 1); g *= 1 + k * (Math.min(2.2, t[1] / m[1]) - 1); b *= 1 + k * (Math.min(2.2, t[2] / m[2]) - 1);
    }
    if (slopeY < 0.72 && cls !== SNOW) { const k = Math.min(1, (0.72 - slopeY) * 4) * 0.6; r += (p.cliff[0] - r) * k; g += (p.cliff[1] - g) * k; b += (p.cliff[2] - b) * k; }
    const n = 0.9 + 0.2 * vnoise(x * 0.13, z * 0.13) + (coarse ? 0 : 0.08 * (vnoise(x * 0.9, z * 0.9) - 0.5));
    const k = n * ao;
    col[o] = r * k; col[o + 1] = g * k; col[o + 2] = b * k;
  }

  // ---------------------------------------------------------------- far and mid
  _grid(n, size, heightAt, colorAt, skirt) {
    const m = n, verts = m * m + (skirt ? 4 * m : 0);
    const pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), mat = new Uint8Array(verts * 4);
    const step = size / (m - 1);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const o = (j * m + i) * 3;
      pos[o] = i * step; pos[o + 1] = heightAt(i, j); pos[o + 2] = j * step;
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const o = (j * m + i) * 3;
      const hl = pos[(j * m + Math.max(i - 1, 0)) * 3 + 1], hr = pos[(j * m + Math.min(i + 1, m - 1)) * 3 + 1];
      const hu = pos[(Math.max(j - 1, 0) * m + i) * 3 + 1], hd = pos[(Math.min(j + 1, m - 1) * m + i) * 3 + 1];
      const sx = (i > 0 && i < m - 1) ? 2 * step : step, sz = (j > 0 && j < m - 1) ? 2 * step : step;
      let nx = -(hr - hl) / sx, nz = -(hd - hu) / sz, l = 1 / Math.hypot(nx, 1, nz);
      nor[o] = nx * l; nor[o + 1] = l; nor[o + 2] = nz * l;
      colorAt(col, o, i, j, l, mat);
    }
    const idx = new Uint32Array(((m - 1) * (m - 1) + (skirt ? 4 * (m - 1) : 0)) * 6); let q = 0;
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
      const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    if (skirt) {
      let s = m * m;
      const edge = (get, flip) => {
        for (let k = 0; k < m; k++) {
          const src = get(k), o = src * 3, t = (s + k) * 3;
          pos[t] = pos[o]; pos[t + 1] = pos[o + 1] - skirt; pos[t + 2] = pos[o + 2];
          col[t] = col[o]; col[t + 1] = col[o + 1]; col[t + 2] = col[o + 2]; nor[t] = nor[o]; nor[t + 1] = nor[o + 1]; nor[t + 2] = nor[o + 2];
          mat[(s + k) * 4] = mat[src * 4]; mat[(s + k) * 4 + 1] = mat[src * 4 + 1]; mat[(s + k) * 4 + 2] = mat[src * 4 + 2];
          if (k < m - 1) { const a = src, b = get(k + 1), c = s + k, d = s + k + 1; if (flip) { idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c; } else { idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; } }
        }
        s += m;
      };
      edge(k => k, true); edge(k => (m - 1) * m + k, false); edge(k => k * m, false); edge(k => k * m + m - 1, true);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("aMat", new THREE.BufferAttribute(mat, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  _coarseColor(col, o, x, z, y, ny, mat, elevSnow) {
    const cls = ny < 0.8 ? ROCK : (this.meta.biome === "slickrock" ? (ny < 0.985 ? ROCK : SAND) : DIRT);
    if (!this._sat(x, z) && cls !== ROCK) {
      // beyond the picture: the landscape's far colour
      const p = this.pal, n = 0.85 + 0.3 * vnoise(x * 0.004, z * 0.004);
      const k = Math.min(1, Math.max(0, (0.8 - ny) * 3));
      col[o] = (p.far[0] + (p.cliff[0] - p.far[0]) * k) * n; col[o + 1] = (p.far[1] + (p.cliff[1] - p.far[1]) * k) * n; col[o + 2] = (p.far[2] + (p.cliff[2] - p.far[2]) * k) * n;
    } else this._shade(col, o, x, z, cls, 0, ny, 1, true);
    const i4 = o / 3 * 4; mat[i4] = cls === ROCK ? 200 : 60; mat[i4 + 1] = cls === SAND ? 200 : 40; mat[i4 + 2] = 0; mat[i4 + 3] = 0;
  }

  _buildFar() {
    const f = this.world.far, n = f.n;
    const g = this._grid(n, f.res * (n - 1), (i, j) => f.h[j * n + i],
      (col, o, i, j, ny, mat) => this._coarseColor(col, o, f.x0 + i * f.res, f.z0 + j * f.res, 0, ny, mat), 0);
    const m = new THREE.Mesh(g, this.matFar); m.position.set(f.x0, 0, f.z0); m.matrixAutoUpdate = false; m.updateMatrix();
    m.frustumCulled = false; this.group.add(m); this.farMesh = m;
  }
  _depressFar() {
    const f = this.world.far, n = f.n, w = this.world, pos = this.farMesh.geometry.attributes.position;
    const has = (x, z) => w.mid.has((Math.floor(x / w.MS) + 32768) * 65536 + Math.floor(z / w.MS) + 32768);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = f.x0 + i * f.res, z = f.z0 + j * f.res, r = f.res * 1.01;
      if (has(x - r, z - r) && has(x + r, z - r) && has(x - r, z + r) && has(x + r, z + r) && has(x, z)) {
        let lo = Infinity;
        for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) lo = Math.min(lo, w.coarse(x + a * f.res / 2, z + b * f.res / 2));
        pos.array[(j * n + i) * 3 + 1] = lo - 12;
      }
    }
    pos.needsUpdate = true;
  }
  _buildMid(t) {
    const w = this.world, n = (w.MN - 1) / 2 + 1, x0 = t.tx * w.MS, z0 = t.tz * w.MS, st = w.MR * 2;
    const g = this._grid(n, w.MS, (i, j) => t.h[(j * 2) * w.MN + i * 2],
      (col, o, i, j, ny, mat) => this._coarseColor(col, o, x0 + i * st, z0 + j * st, 0, ny, mat), 70);
    const m = new THREE.Mesh(g, this.mat); m.position.set(x0, 0, z0); m.matrixAutoUpdate = false; m.updateMatrix();
    g.computeBoundingSphere(); m.receiveShadow = false;
    this.group.add(m);
    this.midMesh.set(t, { mesh: m, n, base: g.attributes.position.array.slice() });
  }
  // Push the 16 m sheet down wherever a detailed tile is showing (or put it back).
  _depress(tile, on) {
    const w = this.world, NS = w.NS, st = w.MR * 2;
    const x0 = tile.tx * NS, z0 = tile.tz * NS;
    const shown = (tx, tz) => this.active.has((tx + 32768) * 65536 + tz + 32768);
    for (let b = 0; b <= NS / st; b++) for (let a = 0; a <= NS / st; a++) {
      const x = x0 + a * st, z = z0 + b * st;
      // a vertex on a tile edge only drops when every tile round it is showing
      const all = shown(Math.floor((x - 1) / NS), Math.floor((z - 1) / NS)) && shown(Math.floor((x + 1) / NS), Math.floor((z - 1) / NS)) && shown(Math.floor((x - 1) / NS), Math.floor((z + 1) / NS)) && shown(Math.floor((x + 1) / NS), Math.floor((z + 1) / NS));
      // a mid vertex can sit on the seam of two mid tiles: move it in each
      for (let e = 0; e < 4; e++) {
        const mx = Math.floor((x - (e & 1 ? 0.5 : -0.5)) / w.MS), mz = Math.floor((z - (e & 2 ? 0.5 : -0.5)) / w.MS);
        const mt = w.mid.get((mx + 32768) * 65536 + mz + 32768); if (!mt) continue;
        const mm = this.midMesh.get(mt); if (!mm) continue;
        const i = Math.round((x - mx * w.MS) / st), j = Math.round((z - mz * w.MS) / st);
        if (i < 0 || j < 0 || i >= mm.n || j >= mm.n) continue;
        const o = (j * mm.n + i) * 3 + 1, arr = mm.mesh.geometry.attributes.position.array;
        if (on && all) {
          let lo = Infinity;
          for (let dz = -st; dz <= st; dz += 4) for (let dx = -st; dx <= st; dx += 4) lo = Math.min(lo, w.height(x + dx, z + dz));
          arr[o] = Math.min(mm.base[o], lo) - 0.6;
        } else arr[o] = mm.base[o];
        mm.mesh.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  // ---------------------------------------------------------------- near tiles
  _buildNear(tile, lod) {
    const w = this.world, N = w.NN, stride = 1 << lod, m = (N - 1) / stride + 1, x0 = tile.tx * w.NS, z0 = tile.tz * w.NS, h = tile.h, s = tile.s;
    const H = (i, j) => (i >= 0 && j >= 0 && i < N && j < N) ? h[j * N + i] : w.height(x0 + i, z0 + j);
    const g = this._grid(m, w.NS, (i, j) => h[(j * stride) * N + i * stride], (col, o, i, j, ny0, mat) => {
      const I = i * stride, J = j * stride, e = stride;
      const hc = h[J * N + I], hl = H(I - e, J), hr = H(I + e, J), hu = H(I, J - e), hd = H(I, J + e);
      const ao = Math.max(0.6, Math.min(1.12, 1 + (hc - (hl + hr + hu + hd) / 4) * (0.9 / e)));
      const so = (J * N + I) * 3, cls = s[so], tread = s[so + 1] / 255;
      const ny = 1 / Math.hypot((hr - hl) / (2 * e), 1, (hd - hu) / (2 * e));
      this._shade(col, o, x0 + I, z0 + J, cls, tread, ny, ao, false);
      const mm = MAT[cls], i4 = o / 3 * 4;
      mat[i4] = mm[0] * 255; mat[i4 + 1] = mm[1] * 255; mat[i4 + 2] = mm[2] * 255; mat[i4 + 3] = (cls === SNOW || cls === MUD || cls === BED ? 0.4 : 1) * tread * 255;
    }, 2.5);
    // true normals from the 1 m data, also across tile edges
    const nor = g.attributes.normal.array;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const I = i * stride, J = j * stride;
      const nx = -(H(I + 1, J) - H(I - 1, J)) / 2, nz = -(H(I, J + 1) - H(I, J - 1)) / 2, l = 1 / Math.hypot(nx, 1, nz), o = (j * m + i) * 3;
      nor[o] = nx * l; nor[o + 1] = l; nor[o + 2] = nz * l;
    }
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.position.set(x0, 0, z0); mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    g.computeBoundingSphere();
    mesh.receiveShadow = true; mesh.castShadow = lod === 0;
    return mesh;
  }

  // Call every frame with the camera position: brings tiles in and out and picks their detail.
  update(cx, cz, budget = 1, quality = 1) {
    const w = this.world, NS = w.NS, R = 430 * quality, R0 = 105 * quality, R1 = 250 * quality;
    const want = [];
    const t0 = Math.floor((cx - R) / NS), t1 = Math.floor((cx + R) / NS), u0 = Math.floor((cz - R) / NS), u1 = Math.floor((cz + R) / NS);
    for (let tz = u0; tz <= u1; tz++) for (let tx = t0; tx <= t1; tx++) {
      const key = (tx + 32768) * 65536 + tz + 32768, tile = w.near.get(key); if (!tile) continue;
      const dx = Math.max(tx * NS - cx, 0, cx - (tx + 1) * NS), dz = Math.max(tz * NS - cz, 0, cz - (tz + 1) * NS), d = Math.hypot(dx, dz);
      if (d > R) continue;
      const lod = d < R0 ? 0 : d < R1 ? 1 : 2, cur = this.active.get(key);
      if (!cur || (cur.lod !== lod && !(cur.lod < lod && d < (lod === 1 ? R0 : R1) + 24))) want.push({ key, tile, lod, d });
      if (cur) cur.seen = true;
    }
    want.sort((a, b) => a.d - b.d);
    let built = 0;
    for (const j of want) {
      if (built >= budget && j.d > 40) break;
      const cur = this.active.get(j.key);
      const mesh = this._buildNear(j.tile, j.lod); this.group.add(mesh);
      if (cur) { this.group.remove(cur.mesh); cur.mesh.geometry.dispose(); cur.mesh = mesh; cur.lod = j.lod; }
      else { this.active.set(j.key, { mesh, lod: j.lod, tile: j.tile, seen: true }); this._depress(j.tile, true); for (const nb of this._around(j.tile)) this._depress(nb, true); if (this.onActive) this.onActive(j.tile, true); }
      built++;
    }
    for (const [key, a] of this.active) {
      if (!a.seen) {
        this.group.remove(a.mesh); a.mesh.geometry.dispose(); this.active.delete(key);
        this._depress(a.tile, false); for (const nb of this._around(a.tile)) this._depress(nb, true);
        if (this.onActive) this.onActive(a.tile, false);
      }
      a.seen = false;
    }
    return want.length - built;
  }
  _around(tile) {
    const out = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const a = this.active.get((tile.tx + dx + 32768) * 65536 + tile.tz + dz + 32768); if (a) out.push(a.tile);
    }
    return out;
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.detail.dispose(); this.mat.dispose(); this.matFar.dispose();
  }
}
