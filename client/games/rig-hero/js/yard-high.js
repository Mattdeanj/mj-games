// High graphics only: what the demolition arenas in the open (js/derby-yard.js) are drawn with in place of their plain shapes.
// Scanned trees, mountains with real rock on them, a sea that moves, ice you look down into, a downtown with real fronts, jets,
// ribbed containers and loose stones. Looks only: every one stands where the plain shape stands, and nothing here can be hit
// that could not be hit before.
import * as THREE from "../vendor/three.module.min.js";
import { POCKET } from "./quality.js";
import { madeLook, GROUND } from "./made-high.js";
import { scannedTrees, treePair } from "./scenery.js";
import { Streets } from "./buildings-high.js";
import { Buf, STYLE_ROOF } from "./city-buf.js";
import { cityCar, carPaint } from "./city-cars.js";

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), lin = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const geometry = (P, I, C, N) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); if (C) g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); if (I) g.setIndex(I); if (N) g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals(); return g; };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let f = x - i, g = z - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g; };
const ridged = (x, z, n = 5) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < n; i++) { const r = 1 - Math.abs(noise(x, z) * 2 - 1); s += r * r * a * w; w = Math.min(1, r * 1.4); x = x * 2.03 + 17.3; z = z * 2.03 - 9.1; a *= 0.5; } return s; };

// Trees as the trails have them, where the plain arena stands cones. L: [x, y, z, size]
export function woods(k, L, type = "spruce", white = 0) {
  const d = k.d, group = k.g, kinds = [3, 20, 37], full = POCKET ? 8 : 26, near = L.slice().sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2])), rows = [], time = { value: 0 }, M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), blank = k.mat({ color: 0x2c3d28 }, THREE.MeshLambertMaterial);
  kinds.forEach((seed, v) => {
    const pair = treePair(type, seed), set = (geo, list, shade) => { const im = new THREE.InstancedMesh(geo, blank, Math.max(1, list.length)); im.count = list.length; list.forEach(([x, y, z, size], i) => { const t = 0.78 + hash(x, z) * 0.4; q.setFromAxisAngle(UP, hash(z, x) * TAU); im.setMatrixAt(i, M.compose(p.set(x, y - 0.15, z), q, s.set(size * 0.62, size * (0.6 + 0.16 * hash(x * 3, z)), size * 0.62))); im.setColorAt(i, c.setRGB(t, t, t * 0.96)); }); im.castShadow = shade; im.receiveShadow = true; im.frustumCulled = false; group.add(im); return im; };
    const mine = (_, i) => i % 3 === v; rows.push({ type, near: set(pair.near, near.slice(0, full).filter(mine), true), far: set(pair.far, near.slice(full).filter(mine), false) });
  });
  scannedTrees(rows, time, () => !group.parent, d.mats, white ? { value: white } : undefined); return t => { if (!k.calm) time.value = t; };
}

// Mountains far off: ridges and gullies, rock where it is steep, snow or green where it is not. o: { R, high, deep, h(angle), y, rock, low, snow (part of the height where it starts) }
export function mountains(k, o) {
  const n = POCKET ? 220 : 380, m = POCKET ? 12 : 20, P = [], C = [], I = [], H = new Float32Array((n + 1) * (m + 1)), rock = lin(o.rock), low = lin(o.low), snow = lin(0xc3ced9), at = (i, j) => H[j * (n + 1) + ((i + n) % n)];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU, t = j / m, r = o.R + o.deep * t, x = Math.cos(a) * r, z = Math.sin(a) * r, up = Math.pow(t, 0.85), f = ridged(x / (o.high * 1.5) + 3, z / (o.high * 1.5) + 7); H[j * (n + 1) + i] = o.high * (o.h(a) * up * (0.62 + 0.75 * f) + 0.05 * up * ridged(x / 60, z / 60, 3)); P.push(x, o.y + H[j * (n + 1) + i] - 2, z); }
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const h = at(i, j), dr = (at(i, Math.min(m, j + 1)) - at(i, Math.max(0, j - 1))) / (o.deep / m * 2), da = (at(i + 1, j) - at(i - 1, j)) / (TAU * (o.R + o.deep * j / m) / n * 2), steep = Math.hypot(dr, da), x = P[(j * (n + 1) + i) * 3], z = P[(j * (n + 1) + i) * 3 + 2], w = noise(x / 23, z / 23) * 0.5 + noise(x / 7, z / 7) * 0.3;
    const lie = o.snow == null ? 0 : THREE.MathUtils.smoothstep(h / o.high - o.snow + w * 0.18 - Math.max(0, steep - 0.75) * 0.35, 0, 0.1), bare = THREE.MathUtils.smoothstep(steep + w * 0.5, 0.75, 1.15), v = 0.75 + w * 0.5;
    for (let c = 0; c < 3; c++) C.push((low[c] * (1 - bare) + rock[c] * bare) * v * (1 - lie) + snow[c] * lie);
    if (i && j) { const q = j * (n + 1) + i; I.push(q - n - 2, q - 1, q - n - 1, q - n - 1, q - 1, q); }
  }
  const g = geometry(P, I, C), mat = madeLook(k.mat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { layer: GROUND.granite, view: k.view, wide: 75, much: 0.75, bump: 9 }); const mesh = k.mesh(g, mat); mesh.castShadow = false; return mesh;
}

// The sea to the horizon: four sizes of wave crossing one another, white where they break.
export function ocean(k, y, deep, shoal) { const m = seaLook(k, k.mat({ color: deep, envMapIntensity: 1.25 }), shoal), o = k.beyond(m, y, 1400); o.receiveShadow = false; return m.userData.go; }
// `small`: how many times finer the waves are (a pool)
export function seaLook(k, m, shoal, small = 1) {
  const T = { value: 0 }, A = new THREE.Color(shoal);
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = T; sh.uniforms.uWave = { value: k.view.bump }; sh.uniforms.uShoal = { value: A };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSea;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vSea; uniform float uT; uniform sampler2D uWave; uniform vec3 uShoal; vec2 seaN = vec2(0.0); float seaFar = 0.0, seaFoam = 0.0;
      vec2 swell(vec2 p, vec2 go, float s) { return texture2D(uWave, p * s + go * uT * s).ba - 0.5; }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 p = vSea.xz * ${small.toFixed(1)}; seaFar = length(vSea - cameraPosition); mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
        vec2 a = swell(p, vec2(2.1, 1.2), 0.0042), b = swell(r * p, vec2(-1.3, 2.0), 0.011), c = swell(p * r, vec2(1.1, -0.9), 0.031), e = swell(r * r * p, vec2(0.7, 0.6), 0.11);
        seaN = a * 0.55 + b * 0.5 + c * 0.42 * (1.0 - smoothstep(120.0, 420.0, seaFar)) + e * 0.34 * (1.0 - smoothstep(30.0, 140.0, seaFar));
        float crest = clamp(0.5 + (a.x + b.y) * 1.1 + c.x * 0.8, 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, uShoal, crest * ${small > 1 ? "0.18" : "0.5"});
        float lace = texture2D(uWave, p * 0.09 + uT * 0.01).b * 0.6 + texture2D(uWave, p * 0.31 - uT * 0.015).a * 0.5;
        seaFoam = ${small > 1 ? "0.0" : "1.0"} * smoothstep(0.8, 0.98, crest) * smoothstep(0.52, 0.74, lace) * (1.0 - smoothstep(120.0, 420.0, seaFar)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.85), seaFoam * 0.8); }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.07, 0.3, smoothstep(40.0, 500.0, seaFar)), 0.9, seaFoam);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vec3(seaN.x * ${small > 1 ? "0.3" : "1.1"}, 1.0, seaN.y * ${small > 1 ? "0.3" : "1.1"})), 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => "yard-sea" + small; m.userData.go = t => { if (!k.calm) T.value = t; }; return m;
}

// Lake ice: dark and clear where the wind has swept it, with the cracks going down into it, and old snow lying in drifts.
export function ice(k, m) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uPhoto = k.view.photo; sh.uniforms.uShape = k.view.relief; sh.uniforms.uReady = k.view.highOn; sh.uniforms.uWave = { value: k.view.bump };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vIce;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvIce = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vIce; uniform mediump sampler2DArray uPhoto, uShape; uniform float uReady; uniform sampler2D uWave; float iceSnow = 0.0; vec2 iceN = vec2(0.0);
      float ih(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float in2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ih(i), ih(i + vec2(1, 0)), f.x), mix(ih(i + vec2(0, 1)), ih(i + vec2(1, 1)), f.x), f.y); }
      // how near the edge between two plates: a crack is where that is nothing
      float plates(vec2 p) { p += 0.5 * vec2(in2(p * 1.7), in2(p * 1.7 + 9.0)); vec2 i = floor(p), f = fract(p), g, r, mr; float md = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { g = vec2(x, y); r = g + vec2(ih(i + g), ih(i + g + 31.7)) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; } }
        md = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { g = vec2(x, y); r = g + vec2(ih(i + g), ih(i + g + 31.7)) - f; if (dot(mr - r, mr - r) > 1e-4) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); } return md; }`)
      .replace("#include <map_fragment>", `
      { vec2 p = vIce.xz; vec3 V = vIce - cameraPosition; float dist = length(V); V /= dist; vec2 down = V.xz / max(-V.y, 0.22); float near = 1.0 - smoothstep(25.0, 80.0, dist), px = max(fwidth(p.x), fwidth(p.y));
        float cloudy = in2(p * 0.045) * 0.6 + in2(p * 0.17 + 5.0) * 0.4;
        vec3 c = mix(vec3(0.012, 0.045, 0.062), vec3(0.07, 0.15, 0.18), smoothstep(0.25, 0.85, cloudy));
        for (int i = 0; i < 4; i++) {      // the same crack, seen at four depths: a sheet of white standing down in the ice
          float z = float(i) * 0.075; vec2 q = p + down * z; float w = (0.003 + 0.022 * in2(q * 0.3) * in2(q * 0.9 + 3.0)) + px * 0.3, a = plates(q * 0.16) / 0.16, b = plates(q * 0.55 + 4.0) / 0.55;
          float line = (1.0 - smoothstep(w, w * 2.2 + 0.006, a)) + 0.4 * (1.0 - smoothstep(w * 0.4, w * 1.4 + 0.004, b)) * step(0.5, in2(q * 0.21 + 2.0));
          c = mix(c, vec3(0.62, 0.78, 0.84), clamp(line, 0.0, 1.0) * (i == 0 ? 0.6 : 0.26 - 0.05 * float(i)) * (1.0 - 0.6 * smoothstep(20.0, 70.0, dist))); }
        if (near > 0.01) for (int i = 1; i < 3; i++) { vec2 q = (p + down * 0.13 * float(i)) * 2.6, g = floor(q); float s = ih(g + float(i) * 7.0), r = length(fract(q) - 0.3 - 0.4 * vec2(ih(g + 3.0), ih(g + 5.0))); c = mix(c, vec3(0.45, 0.6, 0.66), near * step(0.9, s) * (1.0 - smoothstep(0.03 + 0.08 * fract(s * 9.0), 0.07 + 0.09 * fract(s * 9.0), r)) * 0.55); }      // air caught in it
        float d = in2(p * vec2(0.05, 0.11)) * 0.5 + in2(p * vec2(0.16, 0.34) + 3.0) * 0.3 + in2(p * 1.3) * 0.13; vec3 sp = vec3(p * 0.7, 7.0); float sh = mix(0.5, texture(uShape, sp).b, uReady);
        iceSnow = smoothstep(0.5, 0.58, d + (sh - 0.5) * 0.16); vec3 snow = vec3(0.6, 0.66, 0.74) * mix(vec3(1.0), texture(uPhoto, sp).rgb * 1.992, uReady * 0.6);
        c = mix(c, vec3(0.34, 0.45, 0.51), 0.35 * smoothstep(0.38, 0.5, d)); diffuseColor.rgb = mix(c, snow, iceSnow);
        iceN = mix((texture2D(uWave, p * 0.21).ba - 0.5) * 0.05, (texture(uShape, sp).rg - 0.5) * vec2(1.3, -1.3) * uReady, iceSnow); }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.13, 0.95, iceSnow);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(iceN.x, 0.0, iceN.y, 0.0)).xyz);");
  };
  m.customProgramCacheKey = () => "yard-ice"; return m;
}

// A box with real ribs down its sides and along its roof, as a shipping container has: w and h across, l along z
export function container(w, h, l) {
  const P = [], I = [], IN = 0.045, add = (A, B, C, D) => { const b = P.length / 3; P.push(...A, ...B, ...C, ...D); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const ribs = len => { const o = [], n = Math.round(len / 0.28), s = len / n; for (let i = 0; i < n; i++) { const a = -len / 2 + i * s; o.push([a, 0], [a + s * 0.36, 0], [a + s * 0.5, IN], [a + s * 0.86, IN]); } o.push([len / 2, 0]); return o; }, L = ribs(l), W = ribs(w);
  for (let i = 1; i < L.length; i++) { const [a, p] = L[i - 1], [b, q] = L[i]; for (const s of [-1, 1]) { const x = s * (w / 2 - p), y = s * (w / 2 - q); s > 0 ? add([x, -h / 2, a], [x, h / 2, a], [y, h / 2, b], [y, -h / 2, b]) : add([x, -h / 2, a], [y, -h / 2, b], [y, h / 2, b], [x, h / 2, a]); } add([-w / 2, h / 2 - p * 0.5, a], [-w / 2, h / 2 - q * 0.5, b], [w / 2, h / 2 - q * 0.5, b], [w / 2, h / 2 - p * 0.5, a]); }
  for (let i = 1; i < W.length; i++) { const [a, p] = W[i - 1], [b, q] = W[i]; add([a, -h / 2, l / 2 - p], [b, -h / 2, l / 2 - q], [b, h / 2, l / 2 - q], [a, h / 2, l / 2 - p]); }
  add([w / 2, -h / 2, -l / 2], [-w / 2, -h / 2, -l / 2], [-w / 2, h / 2, -l / 2], [w / 2, h / 2, -l / 2]);      // the doors are flat
  return geometry(P, I);
}

// Stones and clods lying about, a few centimetres high: the wheels go over them as if they were not there. at(): [x, y, z] of the next one, size()
export function scatter(k, n, at, size, colour, look) {
  const geo = new THREE.IcosahedronGeometry(0.5, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 0.72 + 0.5 * hash(Math.round(x * 9) + 3, Math.round(z * 9) + Math.round(y * 9) * 7); p.setXYZ(i, x * q, y * q * 0.7, z * q); } geo.computeVertexNormals(); if (POCKET) n >>= 1;
  const m = k.mat({ color: 0xffffff, roughness: 1, flatShading: true }), im = new THREE.InstancedMesh(geo, look ? madeLook(m, look) : m, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = at(), z = size(); q.setFromEuler(e.set(k.R() * 0.6, k.R() * TAU, k.R() * 0.6)); im.setMatrixAt(i, M.compose(v.set(a[0], a[1] + z * 0.1, a[2]), q, s.set(z * (0.8 + k.R() * 0.5), z * (0.6 + k.R() * 0.5), z))); im.setColorAt(i, c.set(colour[(k.R() * colour.length) | 0]).multiplyScalar(0.8 + k.R() * 0.4)); }
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false; k.g.add(im); return im;
}

// Downtown round the top of a garage, with the fronts of New York's buildings. sets: lists of [x, height, z, wide, long]
export function downtown(k, sets) {
  const g = k.d.g, city = { data: { streets: [], skyline: true }, high: true, night: 0, texs: k.d.texs, mats: k.d.mats, group: k.g }, S = new Streets(city, g.sky); k.d.mats.push(S.wall); k.d._hours.push(on => { city.night = on ? 1 : 0; });
  const B = new Buf(), TINT = [[0.16, 0.21, 0.26], [0.48, 0.44, 0.37], [0.3, 0.12, 0.08], [0.45, 0.44, 0.41]], R = k.R, y = k.ground + 0.15; let c = 7;
  const block = (x0, z0, x1, z1, y0, h, st, tint, seed, win) => { B.h = h; let u = 0; const C = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], N = [[0, 1], [1, 0], [0, -1], [-1, 0]]; for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); u = S.side({ s: st, c: seed, m: y0 > y + 1 ? 9 : 0 }, a[0], a[1], N[i][0], N[i][1], l, y0, h); B.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + h, b[1]], [a[0], y0 + h, a[1]], tint, st, seed, win, [u, 0], [u + l, 0], [u + l, h], [u, h], N[i][0], 0, N[i][1]); } const t = [0.2, 0.2, 0.2], e = [0, 0]; B.quad([x0, y0 + h, z0], [x1, y0 + h, z0], [x1, y0 + h, z1], [x0, y0 + h, z1], t, STYLE_ROOF, seed, 0, e, e, e, e, 0, 1, 0); };
  sets.forEach((L, i) => { for (const [x, h, z, w, l] of L) { const seed = ++c * 7 % 97, st = h > 46 ? [0, 1, 0, 3][(seed + i) % 4] : [1, 2, 2, 1][(seed + i) % 4], t = TINT[st === 2 ? 2 : st === 0 ? 0 : st === 3 ? 3 : 1].map(v => v * (0.75 + R() * 0.5)), set = h > 46 ? 0.62 + R() * 0.15 : 1, low = h * set;
    block(x - w / 2, z - l / 2, x + w / 2, z + l / 2, y, low, st, t, seed, 1); if (set < 1) block(x - w * 0.36, z - l * 0.36, x + w * 0.36, z + l * 0.36, y + low, h - low, st, t, seed, 1); const top = y + h; S.roof(x + w * 0.12, top, z - l * 0.1); S.roof(x - w * 0.16, top, z + l * 0.14); if (h < 46 && seed % 3 === 0) block(x - 2, z - 2, x + 2, z + 2, top, 3.2, 5, [0.3, 0.27, 0.24], seed, 0); } });
  const walls = k.mesh(B.geometry(), S.wall); walls.castShadow = true; S.seal(); let was = null;
  return { step: () => { const v = g.veh.p; if (was && Math.hypot(v[0] - was[0], v[2] - was[1]) < 7) return; was = [v[0], v[2]]; S.update(v[0], v[2]); } };
}
// the cars in its streets. L: [x, y, z, turn, scale, colour] as the plain boxes have them
export function streetCars(k, L) {
  const m = carPaint(0); k.d.mats.push(m); const kinds = ["sedan", "hatch", "suv", "truck"];
  kinds.forEach((kind, i) => { const A = L.filter((_, j) => j % 4 === i).map(e => [e[0], e[1] - 0.6, e[2], e[3], 1, e[5]]); if (A.length) k.many(cityCar(kind, true), m, A, false); });
}

// A twin-engined jet with its wings spread, nose toward -z, standing on its wheels: about the size and place of the plain one
export function jet() {
  const P = [], I = [], ring = (z, w, h, y, n, e = 2.6) => { const b = P.length / 3; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); P.push(Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * w, y + Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * h, z); } return b; };
  const loft = (L, n, x = 0) => { let was = -1; const from = P.length; for (const [z, w, h, y, e] of L) { const b = ring(z, w, h, y, n, e); if (was >= 0) for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(was + i, was + j, b + i, was + j, b + j, b + i); } was = b; } for (let i = from; i < P.length; i += 3) P[i] += x; };
  loft([[-6.5, 0.03, 0.03, 1.62], [-5.8, 0.24, 0.24, 1.66, 2], [-4.8, 0.46, 0.46, 1.74, 2], [-3.4, 0.62, 0.66, 1.84, 2.2], [-1.8, 0.78, 0.7, 1.82], [0.4, 0.95, 0.62, 1.8, 3], [3, 0.9, 0.52, 1.78, 3], [4.6, 0.6, 0.4, 1.76, 3]], 20);
  for (const s of [-1, 1]) {
    loft([[-1.7, 0.36, 0.42, 1.5, 5], [-1.68, 0.4, 0.46, 1.5, 5], [0.5, 0.46, 0.5, 1.52, 4], [3.2, 0.46, 0.46, 1.6, 2.4], [4.6, 0.42, 0.42, 1.64, 2], [5.3, 0.33, 0.33, 1.64, 2], [5.29, 0.28, 0.28, 1.64, 2], [4.4, 0.25, 0.25, 1.64, 2]], 14, s * 0.78);
    const fin = (A, B, t) => { const o = P.length / 3, [r0, r1, x0, y0] = A, [q0, q1, x1, y1] = B, mid = (a, b, f) => a + (b - a) * f, up = [-(y1 - y0), x1 - x0], n = Math.hypot(...up), ux = up[0] / n * t, uy = up[1] / n * t; for (const [a, b, x, y, f] of [[r0, r1, x0, y0, 1], [q0, q1, x1, y1, 0.45]]) for (const [z, h] of [[a, 0], [mid(a, b, 0.3), 1], [b, 0.15], [mid(a, b, 0.3), -1]]) P.push(s * (x + ux * h * f), y + uy * h * f, z); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; I.push(o + i, o + j, o + 4 + i, o + j, o + 4 + j, o + 4 + i); } I.push(o + 4, o + 5, o + 6, o + 4, o + 6, o + 7); };
    fin([-3, 0.4, 0.55, 1.98], [-0.6, 0.4, 1.15, 1.9], 0.05); fin([-0.7, 2.7, 0.8, 1.86], [1.5, 2.6, 3.9, 1.78], 0.09); fin([3.2, 5.2, 0.9, 1.72], [4.8, 5.9, 2.5, 1.66], 0.06); fin([2.3, 4.5, 0.82, 2], [4, 5.1, 1.35, 3.75], 0.06);
    const post = (x, z, r) => { const c = new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6).translate(x, 0.9, z), w = new THREE.CylinderGeometry(r, r, 0.24, 14).rotateZ(Math.PI / 2).translate(x, r, z); for (const q of [c, w]) { const o = P.length / 3; P.push(...q.attributes.position.array); for (const i of q.index.array) I.push(o + i); q.dispose(); } }; post(s * 1.15, 1.5, 0.36); if (s > 0) post(0, -3.6, 0.28);
    loft([[-1.6, 0.02, 0.02, 1.1], [-1, 0.17, 0.17, 1.1, 2], [1.2, 0.19, 0.19, 1.1, 2], [2.4, 0.05, 0.05, 1.1, 2]], 10, s * 2.2);
  }
  const g = geometry(P, I), q = g.toNonIndexed(); g.dispose(); q.computeVertexNormals();      // faces close to one plane share their light, so the body is smooth and the edges stay sharp
  const n = q.attributes.normal, p = q.attributes.position, at = new Map(); for (let i = 0; i < p.count; i++) { const key = [0, 1, 2].map(c => Math.round(p.array[i * 3 + c] * 500)).join(); let l = at.get(key); if (!l) at.set(key, l = []); l.push(i); }
  const N = new Float32Array(n.array.length); for (const l of at.values()) for (const i of l) { let x = 0, y = 0, z = 0; for (const j of l) if (n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j) > 0.72) { x += n.getX(j); y += n.getY(j); z += n.getZ(j); } const d = Math.hypot(x, y, z) || 1; N.set([x / d, y / d, z / d], i * 3); } n.array.set(N); return q;
}

// A boulder about a metre from its middle to its skin, with flats broken off it
export function lump(seed = 4) {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, cut = []; for (let i = 0; i < 11; i++) { const a = hash(i, seed) * TAU, y = hash(i, seed + 2) * 1.7 - 0.7, r = Math.sqrt(Math.max(0, 1 - y * y)); cut.push([Math.cos(a) * r, y, Math.sin(a) * r, 0.72 + hash(i, seed + 5) * 0.2]); }
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = 1 + 0.16 * (noise(x * 2.1 + 9, z * 2.1 + y * 1.7) - 0.5) + 0.07 * (noise(x * 6 + 3, z * 6 + y * 5) - 0.5); x *= f; y *= f; z *= f; for (const [a, b, c, d] of cut) { const o = x * a + y * b + z * c - d; if (o > 0) { x -= a * o * 0.92; y -= b * o * 0.92; z -= c * o * 0.92; } } p.setXYZ(i, x, y, z); }
  g.computeVertexNormals(); return g;
}
// A column with its flutes cut in
export function fluted(r0, r1, h) {
  const g = new THREE.CylinderGeometry(r0, r1, h, 120, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 - 0.07 * Math.pow(Math.abs(Math.sin(a * 10)), 0.6); p.setX(i, x * f); p.setZ(i, z * f); } g.computeVertexNormals(); return g;
}
