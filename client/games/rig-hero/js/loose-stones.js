// High graphics only: loose stones lying on the ground round the rig, 1 to 14 cm across. Looks only: the wheels roll
// over them as if they were not there, which is why none is bigger. Every half metre of ground has a stone or none, fixed
// by its place, so the same stones are there on the way back. The square of ground follows the rig: cells it leaves
// behind are given the ones it reaches, and only those are worked out.
import * as THREE from "../vendor/three.module.min.js";
import { ROCK, SAND, MUD, GRASS, GRAVEL, BED, DIRT } from "./surfaces.js";

const nearSun = cam => cam.right < 40;      // (the nearest of the sun's three pictures: js/sun-cascade.js)

const CELL = 0.5, G = 104, REACH = G * CELL / 2, SHAPES = 3;
// how many of the cells of each kind of ground hold a stone, and the biggest one there (metres across)
const LIE = { [DIRT]: [0.16, 0.08], [ROCK]: [0.07, 0.09], [SAND]: [0.03, 0.05], [MUD]: [0.05, 0.07], [GRASS]: [0.04, 0.08], [GRAVEL]: [0.62, 0.09], [BED]: [0.8, 0.14] };
const hash = (a, b, k) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 2147483629) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function stone(seed) {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position, cut = [];
  for (let i = 0; i < 6; i++) { const a = hash(i, seed, 1) * 6.283, y = hash(i, seed, 2) * 2 - 1, r = Math.sqrt(1 - y * y); cut.push([Math.cos(a) * r, y, Math.sin(a) * r, 0.3 + hash(i, seed, 3) * 0.14]); }
  for (let i = 0; i < p.count; i++) {      // flats broken off a round stone
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    for (const [a, b, c, d] of cut) { const o = x * a + y * b + z * c - d; if (o > 0) { x -= a * o; y -= b * o; z -= c * o; } }
    p.setXYZ(i, x, y * 0.72, z);
  }
  g.deleteAttribute("uv"); g.computeVertexNormals();
  return g;
}

export class LooseStones {
  constructor(scene, world, view) {
    this.scene = scene; this.world = world; this.view = view; this.at = null; this.centre = { value: new THREE.Vector2() };
    this.cells = new Int32Array(G * G * 2).fill(0x7fffffff); this.meshes = [];
    const mat = this.mat = new THREE.MeshLambertMaterial();
    const shrink = sh => { sh.uniforms.uMid = this.centre;
      // towards the edge of the square they sink away, so none is seen to appear
      sh.vertexShader = "uniform vec2 uMid;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed *= 1.0 - smoothstep(${(REACH - 7).toFixed(1)}, ${(REACH - 1.5).toFixed(1)}, length(instanceMatrix[3].xz - uMid));`); };
    mat.onBeforeCompile = shrink;
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.depth.onBeforeCompile = shrink;
    for (let k = 0; k < SHAPES; k++) {
      const m = new THREE.InstancedMesh(stone(k + 5), mat, G * G); m.count = G * G; m.frustumCulled = false; m.receiveShadow = m.castShadow = true; m.customDepthMaterial = this.depth;
      m.instanceMatrix.array.fill(0); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(G * G * 3), 3);
      m.onBeforeShadow = function (r, o, c, sc) { this.count = nearSun(sc) ? this.userData.n : 0; }; m.onAfterShadow = function () { this.count = this.userData.n; };
      m.userData.n = 0; m.userData.slot = new Int32Array(G * G).fill(-1); m.userData.cell = new Int32Array(G * G); m.count = 0;
      scene.add(m); this.meshes.push(m);
    }
    this.where = new Int32Array(G * G).fill(-1);      // which mesh holds a cell's stone (-1: none)
  }
  // take a cell's stone away: the last one of that shape moves into its place, so the drawn ones stay together
  _drop(s) {
    const k = this.where[s]; if (k < 0) return; this.where[s] = -1;
    const m = this.meshes[k], u = m.userData, i = u.slot[s], l = --u.n, a = m.instanceMatrix.array, c = m.instanceColor.array; u.slot[s] = -1;
    if (i !== l) { a.copyWithin(i * 16, l * 16, l * 16 + 16); c.copyWithin(i * 3, l * 3, l * 3 + 3); const o = u.cell[l]; u.cell[i] = o; u.slot[o] = i; }
    m.count = u.n; this.changed = true;
  }
  _lay(s, cx, cz) {
    const w = this.world, x = (cx + hash(cx, cz, 1)) * CELL, z = (cz + hash(cx, cz, 2)) * CELL, t = w.nearTile(x, z);
    if (!t) return false;      // its ground is not in yet: ask again
    const n = w.NN, i = Math.max(0, Math.min(n - 1, Math.round(x - t.tx * w.NS))), j = Math.max(0, Math.min(n - 1, Math.round(z - t.tz * w.NS))), so = (j * n + i) * 3, lie = LIE[t.s[so]];
    const tread = t.s[so + 1] / 255;
    if (!lie || hash(cx, cz, 3) > lie[0] * (1 - 0.45 * tread)) return true;
    if (w.hasRocks && w.rockAt(x, z) > 0.02 || w.cutNear(x, z, 0.6) < -0.01) return true;
    const k = Math.floor(hash(cx, cz, 4) * SHAPES), m = this.meshes[k], u = m.userData, at = u.n++, e = 0.3;
    const size = lie[1] * (0.2 + 0.8 * hash(cx, cz, 5) ** 2.2) * (1 - 0.35 * tread), turn = hash(cx, cz, 6) * 6.283, lean = (hash(cx, cz, 7) - 0.5) * 0.7, long = 0.8 + hash(cx, cz, 8) * 0.6;
    const gx = (w.ground(x + e, z) - w.ground(x - e, z)) / (2 * e), gz = (w.ground(x, z + e) - w.ground(x, z - e)) / (2 * e);
    M.makeRotationFromEuler(E.set(lean, turn, lean * 0.6)).scale(S.set(size * long, size, size));
    T.set(1, 0, 0, x, gx, 1, gz, w.ground(x, z) + size * 0.16, 0, 0, 1, z, 0, 0, 0, 1).multiply(M).toArray(m.instanceMatrix.array, at * 16);
    const tone = 0.75 + hash(cx, cz, 9) * 0.65, warm = (hash(cx, cz, 10) - 0.5) * 0.14, c = m.instanceColor.array;
    this.view.stoneShade(c, at * 3, x, z, t.s[so], tread);
    c[at * 3] *= tone * (1 + warm); c[at * 3 + 1] *= tone; c[at * 3 + 2] *= tone * (1 - warm);
    u.slot[s] = at; u.cell[at] = s; this.where[s] = k; m.count = u.n; this.changed = true;
    return true;
  }
  update(x, z) {
    this.centre.value.set(x, z);
    const cx = Math.round(x / CELL), cz = Math.round(z / CELL);
    if (this.at && this.at[0] === cx && this.at[1] === cz && !this.wait) return;
    this.at = [cx, cz]; this.changed = false; this.wait = 0; const H = G / 2, C = this.cells;
    for (let b = cz - H; b < cz + H; b++) for (let a = cx - H; a < cx + H; a++) {
      const s = ((b % G) + G) % G * G + ((a % G) + G) % G;
      if (C[s * 2] === a && C[s * 2 + 1] === b) continue;
      this._drop(s);
      if (this._lay(s, a, b)) { C[s * 2] = a; C[s * 2 + 1] = b; } else { C[s * 2] = 0x7fffffff; this.wait++; }
    }
    if (this.changed) for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  dispose() { for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); } this.mat.dispose(); this.depth.dispose(); }
}
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), E = new THREE.Euler(), S = new THREE.Vector3();
