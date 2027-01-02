import { steady } from "./steady.js";
import { withThin } from "./thin.js";
import { marshal } from "./people-high.js";
import { boulderDetail } from "./ground-high.js";
import { Signs, sign } from "./signs.js";
// Everything in the world that isn't ground or rig: sky and light, trees, water, trail markers, dust and spray.
import * as THREE from "../vendor/three.module.min.js";
import { EXTENSION } from "./aim.js";
import { GuideLine } from "./guide-line.js";
import { DIRT, ROCK, SAND, MUD, SNOW, BED, GRASS, GRAVEL, ASPHALT, ICE, PACKED, SURFACES, TERRAIN_NAMES } from "./surfaces.js";
import { PALETTES, photoGround } from "./terrain-view.js";
import { SHADE_GLSL, STIR_GLSL, shadeUniforms } from "./hill-shade.js";
import { NATURAL, NATURAL_GLSL } from "./natural.js";
import { highPlants, highPlantMaterial, highPlantDepth } from "./plants-high.js";
import { photo } from "./work.js";
import { REFL_GLSL, reflUniforms } from "./reflect.js";

function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- sky and light
export const SKIES = {
  slickrock: { zenith: "#3f78b8", horizon: "#f1c9a0", sun: "#ffd9a8", sunEl: 27, sunAz: 235, fog: 0.00011, amb: 1.0 },
  desert: { zenith: "#3b74b6", horizon: "#f3d2ae", sun: "#ffdcae", sunEl: 30, sunAz: 240, fog: 0.00011, amb: 1.0 },
  alpine: { zenith: "#2f6cb8", horizon: "#cfe0ee", sun: "#fff0d6", sunEl: 38, sunAz: 215, fog: 0.00012, amb: 1.05 },
  sierra: { zenith: "#3270bb", horizon: "#dbe6ee", sun: "#fff1d8", sunEl: 40, sunAz: 220, fog: 0.00011, amb: 1.05 },
  jungle: { zenith: "#5f97c6", horizon: "#e9ecdc", sun: "#fff0cc", sunEl: 46, sunAz: 292, fog: 0.0009, amb: 1.2 },      // hot, wet air
  forest: { zenith: "#4a82bd", horizon: "#dfe6e2", sun: "#ffe8c4", sunEl: 34, sunAz: 225, fog: 0.00022, amb: 1.1 },
  boreal: { zenith: "#3f7cc0", horizon: "#e3e8e6", sun: "#fff0d4", sunEl: 36, sunAz: 215, fog: 0.00018, amb: 1.12 },      // a Finnish summer day
  pine: { zenith: "#4a86c2", horizon: "#f0dcc0", sun: "#ffe2b8", sunEl: 30, sunAz: 240, fog: 0.0002, amb: 1.1 },
  socal: { zenith: "#1a5fc2", horizon: "#cddbe6", sun: "#ffe3b6", sunEl: 35, sunAz: 242, fog: 0.00017, amb: 1.0, fair: 0.17 },      // Los Angeles: hardly a cloud, a warm sun and a little haze over the hills
  paris: { zenith: "#3a76bd", horizon: "#dfe3e2", sun: "#ffe0b4", sunEl: 33, sunAz: 196, fog: 0.00017, amb: 1.05, fair: 0.05 },      // Paris: a soft afternoon, small white clouds, the sun low enough to light the fronts
  manhattan: { zenith: "#1f63bd", horizon: "#d3dfe8", sun: "#ffeccd", sunEl: 47, sunAz: 191, fog: 0.00014, amb: 1.0, fair: 0.08 },      // New York: a clear day after rain, the sun nearly straight up the avenues (this map is turned to them)
  london: { zenith: "#3a72ae", horizon: "#d9dfe2", sun: "#fff0d4", sunEl: 36, sunAz: 205, fog: 0.00019, amb: 1.12, fair: 0.02 },      // London: a bright day between showers, high white cloud and soft air over the river
  prairie: { zenith: "#4382c4", horizon: "#e6e2cc", sun: "#ffe6bc", sunEl: 32, sunAz: 235, fog: 0.00016, amb: 1.1 },
  // Antarctica in summer: the sun low in the north all day, and air so clean the volcano 25 miles off looks close
  polar: { zenith: "#2f6fc0", horizon: "#d6e6f3", sun: "#fff0dc", sunEl: 24, sunAz: 322, fog: 0.000013, amb: 1.2 }
};
// Time of day and weather change the same sky: where the sun sits and its colour, how much cloud, how thick the air.
export const TIMES = { trail: null, morning: { sunEl: 16, turn: -95, sun: "#ffd9b0", horizon: "#f4d6c0", k: 0.9, amb: 1.15 }, noon: { sunEl: 62, turn: -30, sun: "#fff6e6", k: 1.08 }, golden: { sunEl: 9, turn: 25, sun: "#ffb36a", horizon: "#f6b98a", zenith: "#4a6fa8", k: 0.85, amb: 1.3 }, dusk: { sunEl: 3, turn: 35, sun: "#ff8a52", horizon: "#e8906e", zenith: "#3b4f86", k: 0.5, amb: 1.1 },
  // the freestyle arena on the trail's own time of day: a show under floodlights, the last light going out of the sky (not a choice in Settings)
  stadium: { sunEl: 58, turn: -60, sun: "#f4f6ff", horizon: "#5a3f5e", zenith: "#0a1130", k: 0.92, amb: 0.62 } };
export const WEATHER = { clear: null, overcast: { cloud: 1, sunK: 0.28, amb: 1.35, fog: 2.5, grey: 0.75 }, rain: { cloud: 1, sunK: 0.2, amb: 1.6, fog: 5, grey: 0.9, dark: 0.85, rain: 1 }, snow: { cloud: 1, sunK: 0.22, amb: 1.5, fog: 7, grey: 0.85, snow: 1 } };
// `plain` (Low graphics): the air and the sun with no clouds worked out at every pixel; a grey day is an even grey
export function buildSky(scene, renderer, biome, time, weather, plain = false) {
  const S = Object.assign({}, SKIES[biome] || SKIES.forest), T = TIMES[time], W = WEATHER[weather] || {};
  let sunK = 1;
  if (T) { S.sunEl = T.sunEl; S.sunAz += T.turn; S.sun = T.sun; if (T.horizon) S.horizon = T.horizon; if (T.zenith) S.zenith = T.zenith; sunK = T.k; S.amb *= T.amb || 1; }
  if (W.cloud) {
    const grey = new THREE.Color("#aab0b6").multiplyScalar(W.dark || 1);
    S.zenith = "#" + new THREE.Color(S.zenith).lerp(grey.clone().multiplyScalar(0.8), W.grey).getHexString(); S.horizon = "#" + new THREE.Color(S.horizon).lerp(grey, W.grey).getHexString();
    S.sun = "#" + new THREE.Color(S.sun).lerp(new THREE.Color("#e6e8ea"), 0.7).getHexString(); sunK *= W.sunK; S.amb *= W.amb; S.fog *= W.fog;
  }
  S.cloud = W.cloud || 0;
  const el = S.sunEl * Math.PI / 180, az = S.sunAz * Math.PI / 180;
  const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;      // clouds drift unless the system asks for less motion
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, defines: plain ? { RH_PLAIN: 1 } : {},
    uniforms: { uZ: { value: new THREE.Color(S.zenith) }, uH: { value: new THREE.Color(S.horizon) }, uS: { value: new THREE.Color(S.sun) }, uDir: { value: sunDir }, uCloud: { value: S.cloud }, uFair: { value: S.fair || 0 }, uT: { value: 0 }, uW: { value: new THREE.Color(1, 1, 1) } },   // uW: what colour thin cloud is (white by day, js/night.js darkens it)
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `uniform vec3 uZ, uH, uS, uDir, uW; uniform float uCloud, uFair, uT; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; } return s; }
      // how much cloud stands over a spot of the cloud deck: heaped shapes with soft, broken edges
      float deck(vec2 q, float det, float cov){ return smoothstep(cov, cov + 0.2, fbm(q) * 0.86 + det * 0.24); }
      void main(){ vec3 d = normalize(vD); float up = clamp(d.y, 0.0, 1.0), clear = 1.0 - uCloud * 0.93;
        // the air: pale and bright at the horizon, deeper overhead, warmer on the sun's side
        vec3 c = mix(uH, uZ, pow(up, 0.5)); c = mix(c, uZ * 0.78, pow(up, 1.6) * 0.4);
        float s = max(dot(d, uDir), 0.0);
        c += uS * pow(1.0 - up, 5.0) * (0.08 + 0.3 * s * s) * clear;
        c += uS * (pow(s, 8.0) * 0.2 + pow(s, 90.0) * 0.45 + smoothstep(0.99955, 0.99985, s) * 9.0) * clear;
        #ifdef RH_PLAIN
        c = mix(c, uH * 0.82, uCloud * 0.85 * smoothstep(0.0, 0.14, d.y));
        #else
        // clouds on a flat deck far overhead, drifting slowly; a second look toward the sun says which side is lit
        float k = 1.0 / (d.y + 0.14); vec2 q = d.xz * k * 0.95 + uT * vec2(0.0035, 0.0012);
        float det = fbm(q * 4.3 + 3.1), cov = mix(0.53 + uFair, 0.3, uCloud);
        float dn = deck(q, det, cov), ds = deck(q + normalize(uDir.xz + vec2(1e-4)) * 0.16, det, cov);
        // wisps of high thin cloud between the heaps
        float wisp = smoothstep(0.52, 0.9, fbm(q * vec2(0.35, 1.3) + 40.0)) * 0.35 * (1.0 - uCloud);
        float lit = clamp(1.0 - ds * 0.75 + (dn - ds) * 0.6, 0.0, 1.0);
        vec3 bright = mix(uW, uS, 0.35) * 1.06, dim = mix(mix(uH, uZ, 0.45) * 0.7, uW * 0.55, 0.4);
        vec3 cc = mix(dim, bright, lit) + uS * pow(s, 10.0) * dn * (1.0 - dn) * 2.2 * clear;      // a bright rim on the sun's side
        cc = mix(cc, uH * (0.62 + 0.36 * lit), uCloud);                                        // a grey sky has no bright side
        cc = mix(cc, uH, exp(-up * 7.0) * 0.7);                                               // far cloud fades into the horizon
        float fade = smoothstep(0.0, 0.14, d.y);
        c = mix(c, mix(uW, uS, 0.3), wisp * fade * 0.6);
        c = mix(c, cc, dn * fade * (0.92 + 0.08 * uCloud));
        #endif
        c = mix(uH * 0.9, c, smoothstep(-0.08, 0.02, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); dome.frustumCulled = false; dome.renderOrder = -10; dome.scale.setScalar(1000);
  scene.add(dome);
  scene.fog = new THREE.FogExp2(new THREE.Color(S.horizon).multiplyScalar(0.96), S.fog);
  const sun = new THREE.DirectionalLight(S.sun, 2.5 * sunK); sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 10; sc.far = 320;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  scene.add(sun); scene.add(sun.target);
  // the light of the whole sky, which is all that reaches shade: strong enough that a shadow is a cool, darker patch you can
  // still see into, not a black hole (the sun gave up the same amount, so open ground is as bright as before)
  const hemi = new THREE.HemisphereLight(new THREE.Color(S.zenith).lerp(new THREE.Color("#ffffff"), 0.4), new THREE.Color(S.horizon).multiplyScalar(0.6), 1.6 * S.amb);
  scene.add(hemi);
  // reflections for paint and glass, from the same sky
  const envScene = new THREE.Scene(); envScene.add(dome.clone());
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.horizon).multiplyScalar(0.45) })); ground.position.y = -30; envScene.add(ground);
  const pm = new THREE.PMREMGenerator(renderer); const envRT = pm.fromScene(envScene, 0.02), env = envRT.texture; pm.dispose(); ground.geometry.dispose(); ground.material.dispose();
  scene.environment = env;
  return {
    S, sunK, weather: W, sunDir, dome, sun,
    // Another time of day or weather in the middle of a drive (Game.setHour). Everything that looks at this sky holds its sun, its
    // colours or its reflection picture, so those stay the same things and only take the new sky's values.
    set(time, weather) {
      const tmp = new THREE.Scene(), n = buildSky(tmp, renderer, biome, time, weather, plain), h = tmp.children.find(o => o.isHemisphereLight), U = mat.uniforms, V = n.dome.material.uniforms;
      Object.assign(S, n.S); sunDir.copy(n.sunDir); for (const k of ["uZ", "uH", "uS", "uW"]) U[k].value.copy(V[k].value); U.uCloud.value = V.uCloud.value;
      scene.fog.color.copy(tmp.fog.color); scene.fog.density = tmp.fog.density; sun.color.copy(n.sun.color); sun.intensity = n.sun.intensity;
      hemi.color.copy(h.color); hemi.groundColor.copy(h.groundColor); hemi.intensity = h.intensity; this.sunK = n.sunK; this.weather = n.weather;
      const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: tmp.environment } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }" });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), was = renderer.getRenderTarget(); q.frustumCulled = false; s.add(q); renderer.setRenderTarget(envRT); renderer.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(was);
      m.dispose(); q.geometry.dispose(); n.dispose(); n.dome.geometry.dispose();
    },
    follow(p, cam) {
      dome.position.copy(cam); if (!still) mat.uniforms.uT.value = performance.now() / 1000;
      sun.target.position.set(p[0], p[1], p[2]); sun.position.set(p[0] + sunDir.x * 160, p[1] + sunDir.y * 160, p[2] + sunDir.z * 160);
    }, dispose() { envRT.dispose(); mat.dispose(); sun.dispose(); }      // (the sun's shadow picture is the biggest thing a drive holds, 128 MB: left behind, a few drives in a row fill a phone)
  };
}

// ---------------------------------------------------------------- trees and brush
function paintGeo(g, color) { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; }
function merge(list) {
  let n = 0, ni = 0; for (const g of list) { n += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), luv = new Float32Array(n * 2).fill(-1), idx = new Uint16Array(ni); let o = 0, oi = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); if (g.attributes.luv) luv.set(g.attributes.luv.array, o * 2);
    for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + o; o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); out.setAttribute("color", new THREE.BufferAttribute(col, 3)); out.setAttribute("luv", new THREE.BufferAttribute(luv, 2)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
let LOW = false;       // set while building the far-away version of a plant
// Leaf pictures, drawn once, four across and two down: 0 broad leaves, 1 a conifer bough, 2 small round leaves, 3 long-needle
// tufts, 4 a fern frond, 5 a clump of grass, 6 an open spray of small leaves on twigs.
let LEAVES = null;
const LEAF_PHOTO = { value: 0 };      // 1 once the photos are in: bark then comes from its photo too
function leafAtlas() {
  if (LEAVES) return LEAVES;
  const n = 1024, nh = 512, h = 256, c = document.createElement("canvas"); c.width = n; c.height = nh; const g = c.getContext("2d"), R = rnd(4242);
  const shade = (v, a = 1) => { const q = Math.round(v * 255); return "rgba(" + q + "," + q + "," + Math.round(q * 0.92) + "," + a + ")"; };
  const cell = (k, draw) => { g.save(); g.translate((k % 4) * h, (k >> 2) * h); g.beginPath(); g.rect(2, 2, h - 4, h - 4); g.clip(); draw(); g.restore(); };
  const leaf = (x, y, len, w, a, v) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = shade(v); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -w, len, 0); g.quadraticCurveTo(len * 0.5, w, 0, 0); g.fill(); g.strokeStyle = shade(v * 0.72); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.stroke(); g.restore(); };
  cell(0, () => { // a spray of broad leaves on twigs, darker ones behind
    // (a spray is a metre or two across, so a leaf this size is the length of a hand, not of a forearm)
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 230; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.6) * 112; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 13 + R() * 9, 4.5 + R() * 3.5, R() * 6.283, 0.4 + pass * 0.2 + R() * 0.2); }
  });
  cell(1, () => { // a bough: the twig runs up from the bottom middle, side twigs fan out, needles all along
    const twig = (x0, y0, x1, y1, d) => { const nn = Math.hypot(x1 - x0, y1 - y0) / 2.2, an = Math.atan2(y1 - y0, x1 - x0); g.lineWidth = 1.6; for (let i = 0; i < nn; i++) { const t = i / nn, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; for (const sgn of [-1, 1]) { const na = an + sgn * (0.9 + R() * 0.4), l = (9 + R() * 6) * (1 - t * 0.5); g.strokeStyle = shade(0.4 + R() * 0.5 + d * 0.1); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * l, y + Math.sin(na) * l); g.stroke(); } } g.strokeStyle = shade(0.3); g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    // the body of the bough first: a dark, ragged mass, so it reads as thick with needles and the sky does not show through it
    g.fillStyle = shade(0.3); g.beginPath(); g.moveTo(128, 254); for (let i = 0; i <= 24; i++) { const t = i / 24, wv = (0.25 + 0.75 * Math.sin(Math.min(1, t * 1.5) * 1.5708)) * (1 - t * 0.72) * 100 * (0.8 + R() * 0.3); g.lineTo(128 - wv, 250 - t * 236); } for (let i = 24; i >= 0; i--) { const t = i / 24, wv = (0.25 + 0.75 * Math.sin(Math.min(1, t * 1.5) * 1.5708)) * (1 - t * 0.72) * 100 * (0.8 + R() * 0.3); g.lineTo(128 + wv, 250 - t * 236); } g.fill();
    for (let i = 0; i < 15; i++) { const t = 0.06 + i * 0.058, y = 252 - t * 240, sp = (1 - t * 0.6) * 112; for (const sgn of [-1, 1]) twig(128, y, 128 + sgn * sp * (0.8 + R() * 0.3), y - 26 - R() * 30, t); }
    twig(128, 254, 128, 8, 1.5);
  });
  cell(2, () => { // many small round leaves
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 300; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.6) * 114, r = 3.6 + R() * 3; g.fillStyle = shade(0.42 + pass * 0.2 + R() * 0.18); g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r, r * 0.8, R() * 3, 0, 6.283); g.fill(); }
  });
  cell(3, () => { // bursts of long needles
    for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 84, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, v = 0.45 + R() * 0.25; g.lineWidth = 1.5; for (let k = 0; k < 34; k++) { const na = R() * 6.283, l = 20 + R() * 16; g.strokeStyle = shade(v + R() * 0.3); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * l, y + Math.sin(na) * l); g.stroke(); } }
  });
  cell(4, () => { // a fern frond: the stem runs up from the bottom middle, leaflets in pairs that shorten toward the tip
    g.strokeStyle = shade(0.35); g.lineWidth = 2.5; g.beginPath(); g.moveTo(128, 254); g.lineTo(128, 8); g.stroke();
    for (let i = 0; i < 26; i++) { const t = i / 26, y = 246 - t * 234, len = (0.25 + 0.75 * Math.sin(Math.min(1, t * 2.2 + 0.25) * 1.5708)) * (1 - t * 0.8) * 112; for (const sgn of [-1, 1]) leaf(128, y, len, 5.5 - t * 2.5, sgn > 0 ? -0.5 : Math.PI + 0.5, 0.5 + R() * 0.4); }
  });
  cell(5, () => { // a clump of grass: blades fanning up from the bottom middle, bent by their own weight, pale at the tips
    for (let i = 0; i < 90; i++) { const a = (R() - 0.5) * 1.9, l = 110 + R() * 135, x0 = 128 + (R() - 0.5) * 70, bx = Math.sin(a) * l, by = Math.cos(a) * l, bend = (R() - 0.3) * 60 * Math.sign(a || 1), w = 2.2 + R() * 2.4, v = 0.38 + R() * 0.5;
      g.fillStyle = shade(v); g.beginPath(); g.moveTo(x0 - w, 256); g.quadraticCurveTo(x0 + bx * 0.5 - w * 0.5, 256 - by * 0.6, x0 + bx + bend, 256 - by); g.quadraticCurveTo(x0 + bx * 0.5 + w * 0.5, 256 - by * 0.6, x0 + w, 256); g.fill(); }
  });
  cell(6, () => { // a twiggy spray of small round leaves with the sky between them (aspen, birch)
    for (let i = 0; i < 9; i++) { const a = R() * 6.283, l = 60 + R() * 55; g.strokeStyle = shade(0.3); g.lineWidth = 1.6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); g.stroke(); }
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 120; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.55) * 116, r = 4.2 + R() * 3; g.fillStyle = shade(0.45 + pass * 0.2 + R() * 0.2); g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r, r * 0.85, R() * 3, 0, 6.283); g.fill(); }
  });
  // keep the leaf colour under the see-through parts, so edges don't go dark when the picture is shrunk
  const img = g.getImageData(0, 0, n, nh), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 8) { d[i] = 150; d[i + 1] = 150; d[i + 2] = 138; d[i + 3] = 0; } else if (a < 255) { d[i] = Math.min(255, d[i] * 255 / a); d[i + 1] = Math.min(255, d[i + 1] * 255 / a); d[i + 2] = Math.min(255, d[i + 2] * 255 / a); } }
  const t = LEAVES = new THREE.DataTexture(new Uint8Array(d.buffer), n, nh, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  // The drawing above stands in until the photos arrive (textures/leaves.webp, the same cells from pictures of real
  // leaves, needles and bark: tools/rig-hero/leaf-atlas.py), and stays if they never do.
  photo(steady(new URL("../textures/leaves.webp", import.meta.url).href), "image/webp").then(im => {
    if (im.w !== n || im.h !== nh) return; const p = im.data;
    for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 150; p[i + 1] = 150; p[i + 2] = 138; p[i + 3] = 0; }
    t.image = { data: new Uint8Array(p.buffer), width: n, height: nh }; t.needsUpdate = true; LEAF_PHOTO.value = 1;
  }).catch(() => {});
  return t;
}
// A bough of a conifer (or a fern's frond): rooted at height y, reaching out along yaw and drooping (droop below 0 rises).
// It is two pieces end to end, so it sags in the middle and lifts at the tip (bend below 0 arches it over instead).
function bough(y, yaw, len, wid, droop, color, seed, cell = 1, bend = 0.09) {
  const g = new THREE.PlaneGeometry(wid, len, 1, 2), R = rnd(seed), p = g.attributes.position; g.translate(0, len / 2, 0);
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len; p.setZ(i, Math.sin(t * Math.PI) * len * bend); }
  g.rotateX(Math.PI / 2 + droop); g.rotateZ((R() - 0.5) * 0.5); g.rotateY(yaw); g.translate(0, y, 0);
  const nr = g.attributes.normal, uv = g.attributes.uv, luv = new Float32Array(p.count * 2), nx = Math.sin(yaw) * 0.45, nz = Math.cos(yaw) * 0.45, l = 1 / Math.hypot(nx, 0.85, nz);
  for (let i = 0; i < p.count; i++) { nr.setXYZ(i, nx * l, 0.85 * l, nz * l); luv[i * 2] = ((cell % 4) + 0.02 + uv.getX(i) * 0.96) / 4; luv[i * 2 + 1] = ((cell >> 2) + 0.02 + (1 - uv.getY(i)) * 0.96) / 2; }
  // dark at the trunk, bright at the tip
  paintGeo(g, color); const col = g.attributes.color.array; for (let i = 0; i < p.count; i++) { const k = (0.78 + 0.6 * uv.getY(i)) * (0.92 + R() * 0.16); col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k; }
  g.setAttribute("luv", new THREE.BufferAttribute(luv, 2)); return g;
}
// An upright card rooted on the ground (a clump of grass): w wide, h tall, turned to yaw, leaning a little.
function upright(w, h, yaw, cell, color, seed) {
  const g = new THREE.PlaneGeometry(w, h), R = rnd(seed); g.translate(0, h / 2, 0); g.rotateX((R() - 0.5) * 0.5); g.rotateY(yaw); g.translate((R() - 0.5) * w * 0.3, 0, (R() - 0.5) * w * 0.3);
  const nr = g.attributes.normal, uv = g.attributes.uv, luv = new Float32Array(8);
  for (let i = 0; i < 4; i++) { nr.setXYZ(i, Math.sin(yaw) * 0.2, 0.96, Math.cos(yaw) * 0.2); luv[i * 2] = ((cell % 4) + 0.02 + uv.getX(i) * 0.96) / 4; luv[i * 2 + 1] = ((cell >> 2) + 0.02 + (1 - uv.getY(i)) * 0.96) / 2; }
  paintGeo(g, color); const col = g.attributes.color.array; for (let i = 0; i < 4; i++) { const k = (0.7 + 0.5 * uv.getY(i)) * (0.9 + R() * 0.2); col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k; }
  g.setAttribute("luv", new THREE.BufferAttribute(luv, 2)); return g;
}
function solidBlob(r, y, sx, sy, color, seed, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, LOW ? 0 : detail), p = g.attributes.position;
  const g2 = g.index ? g : (() => { const t = new THREE.BufferGeometry(); t.setAttribute("position", p); t.setAttribute("normal", g.attributes.normal); const ix = new Uint16Array(p.count); for (let i = 0; i < p.count; i++) ix[i] = i; t.setIndex(new THREE.BufferAttribute(ix, 1)); return t; })();
  // move each corner by a hash of where it is, so the faces that share it stay joined
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Yv = p.getY(i), Z = p.getZ(i), hsh = Math.sin(X * 12.9898 + Yv * 78.233 + Z * 37.719 + seed) * 43758.5453, k = 0.8 + 0.4 * (hsh - Math.floor(hsh)); p.setXYZ(i, X * sx * k, Yv * sy * k + y, Z * sx * k); }
  { const nr = g2.attributes.normal; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Yv = (p.getY(i) - y) * sx / sy, Z = p.getZ(i), l = 1 / (Math.hypot(X, Yv, Z) || 1); nr.setXYZ(i, X * l, Yv * l * 0.8 + 0.25, Z * l); } }
  paintGeo(g2, color);
  // shaded underneath and inside, sunlit on top, with a few faces a shade off
  const c = g2.attributes.color.array, h = r * sy;
  for (let i = 0; i < p.count; i++) { const t = Math.max(0, Math.min(1, (p.getY(i) - y + h) / (2 * h))), q = Math.sin(i * 91.7 + seed) * 43758.5453, k = (0.62 + 0.5 * t) * (0.93 + 0.14 * (q - Math.floor(q))); c[i * 3] *= k; c[i * 3 + 1] *= k; c[i * 3 + 2] *= k; }
  return g2;
}
// (luv -2 marks wood: the leaf material gives it bark instead of a leaf picture)
function wood(g) { g.setAttribute("luv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-2), 2)); return g; }
function cyl(r0, r1, h, y, color, seg = 6) { if (LOW) seg = 4; const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1); g.translate(0, y + h / 2, 0); return wood(paintGeo(g, color)); }
// A limb from one point to another.
function limb(a, b, r0, r1, color, seg = 5) {
  if (LOW) seg = 3;
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a[0], a[1], a[2]);
  return wood(paintGeo(g, color));
}
// Emit the whole plant into one indexed buffer. Keep layout and detail on separate
// random streams so a missing twig in the distance never moves the next fork.
const TAU = Math.PI * 2, ORIGIN = [0, 0, 0];
function out(p, a, r, dy) { return [p[0] + Math.cos(a) * r, p[1] + dy, p[2] + Math.sin(a) * r]; }
function plant() {
  const pos = [], nor = [], col = [], uv = [], indices = [];
  function vertex(x, y, z, nx, ny, nz, c, k, u, v) {
    pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c.r * k, c.g * k, c.b * k); uv.push(u, v);
  }
  // Open tapered tubes. The ends are buried in the parent or hidden in leaves.
  function branch(p, q, r, tip, color, sides = 3) {
    const c = new THREE.Color(color), start = pos.length / 3;
    const d = new THREE.Vector3().subVectors(new THREE.Vector3(...q), new THREE.Vector3(...p)).normalize();
    const u = new THREE.Vector3(0, 0, 1);
    if (Math.abs(d.z) > 0.95) u.set(1, 0, 0);
    u.cross(d).normalize();
    const v = new THREE.Vector3().crossVectors(d, u);
    for (let i = 0; i < sides; i++) {
      const a = TAU * i / sides, s = Math.sin(a), t = Math.cos(a);
      const x = u.x*t + v.x*s, y = u.y*t + v.y*s, z = u.z*t + v.z*s;
      vertex(p[0]+x*r, p[1]+y*r, p[2]+z*r, x,y,z,c,0.86,-2,-2);
      vertex(q[0]+x*tip, q[1]+y*tip, q[2]+z*tip, x,y,z,c,1,-2,-2);
      const j = start + 2*i, k = start + 2*((i+1)%sides);
      indices.push(j,k,j+1, j+1,k,k+1);
    }
  }
  // At distance a taper seen against the sky needs just a single wedge.
  function forkSilhouette(p, q, a, r, color) {
    const j = pos.length/3, c = new THREE.Color(color);
    const x = Math.sin(a), z = Math.cos(a);
    for (const side of [-1, 1]) vertex(p[0]-side*r*z,p[1]+side*r*0.6,p[2]-side*r*x,x,0,z,c,0.86,-2,-2);
    vertex(...q,x,0,z,c,1,-2,-2);
    indices.push(j,j+1,j+2);
  }
  function trunk(top, r, tip, color) {
    if (LOW) return branch(ORIGIN, top, r, tip, color);
    const collar = [0, r*1.7, 0];
    branch(ORIGIN, collar, r*1.52, r, color, 7);
    branch(collar, top, r, tip, color, 7);
    for (let i = 0; i < 4; i++) {
      const a = i*1.61 + top[1], end = out(ORIGIN, a, r*(2.1 + (i%2)*0.85), r*0.09);
      branch([0,r*1.25,0], end, r*0.69, r*0.08, color);
    }
  }
  // A spray runs from p to q. Roll its edges out of the horizontal plane
  // and optionally bend the spine. Light follows the crown, not the flat sheet.
  function spray(p, q, a, width, cell, color, light, roll = 0, bend = 0) {
    const c = new THREE.Color(color), x = Math.cos(a), z = Math.sin(a);
    const w = width*0.5*Math.cos(roll), h = width*0.5*Math.sin(roll), steps = bend ? 2 : 1;
    for (let i = 0; i <= steps; i++) {
      const t = i/steps, j = pos.length/3, y = p[1]+(q[1]-p[1])*t + (i === 1 ? bend : 0);
      for (const side of [-1,1]) {
        vertex(p[0]+(q[0]-p[0])*t-z*w*side, y+h*side, p[2]+(q[2]-p[2])*t+x*w*side,
          x*0.44, 0.89, z*0.44, c, light*(0.58+0.8*t),
          ((cell%4)+0.5+side*0.48)/4, ((cell>>2)+0.98-0.96*t)/2);
      }
      if (i) indices.push(j-2,j-1,j, j,j-1,j+1);
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    for (const [key, data, size] of [["position",pos,3],["normal",nor,3],["color",col,3],["luv",uv,2]])
      g.setAttribute(key, new THREE.Float32BufferAttribute(data, size));
    return g.setIndex(indices);
  }
  return { branch, trunk, spray, forkSilhouette, finish };
}

function spire(seed, fir) {
  const R = rnd(seed + (fir ? 40 : 0)), detail = rnd(seed*73), { trunk, branch, spray, finish } = plant();
  const H = fir ? 9 + R()*1.6 : 7.2 + R()*1.4, width = (fir ? 1.53 : 1.87)*(0.88+R()*0.24);
  const base = H*((fir ? 0.16 : 0.13)+R()*0.09), bark = fir ? 0x594738 : 0x514032;
  const green = fir ? 0x406950 : 0x406f50, lean = (R()-0.5)*0.55, count = (fir ? 12 : 10) + Math.floor(R()*3);
  const axis = y => [lean*Math.max(0,(y-0.46)/H), y, 0];
  trunk(axis(H), 0.13+H*0.016, 0.012, bark);
  if (!LOW) for (let i = 0; i < 5; i++) {
    const a = i*2.4, p = axis(base*(0.45+i*0.14)), q = out(p,a,0.34+detail()*0.54,-0.15);
    branch(p,q,0.046,0.009,0x776452);
    if (i%2) branch(out(p,a,0.32,-0.08),out(q,a+1,0.23,0.09),0.022,0.004,bark);
  }
  let y = base;
  for (let i = 0; i < count; i++) {
    const f = i/count, next = base+(H-base)*(i+0.65+R()*0.55)/count;
    const radius = width*(1-0.92*Math.pow(f,fir ? 1.3 : 1))*(0.81+R()*0.28);
    const yaw = R()*TAU, n = 4+Math.floor(R()*3), light = 0.83+0.39*f;
    // A short, roughly upright inner spray fills the gap behind each whorl.
    // The distant version widens it to cover the drooping tips as well.
    const inner = axis(y-radius*(0.39-0.31*f)), high = axis(Math.min(H,next+radius*0.17));
    if (LOW) {
      const a = i*2.4, p = inner, q = high;
      spray(p,q,a,radius*2.02,1,green,light);
      if (i%4 === 0) spray(p,q,a+1.57,radius*1.58,1,green,light);
    } else {
      spray(inner,high,yaw,radius*1.34,1,green,light*0.86);
      spray(inner,high,yaw+1.57,radius*1.21,1,green,light*0.9);
    }
    if (!LOW) for (let j = 0; j < n; j++) {
      const a = yaw+(j+detail()*0.7)*TAU/n, p = axis(y+(detail()-0.5)*0.48);
      const r = radius*(0.74+detail()*0.49), drop = r*((fir ? -0.19 : -0.36)+f*0.55+detail()*0.25);
      const tip = out(p,a,r,drop), k = light*(0.82+detail()*0.38), w = r*0.69+0.34;
      spray(p,tip,a,w,1,green,k,(detail()-0.5)*1.35,-r*0.19);
      if (j%2 === 0 || i < 4) {
        const mid = out(p,a,r*0.5,drop*0.5-r*0.19), side = a+(j%3 ? 0.63 : -0.63);
        if (i < 2 && j%2 === 0) branch(p,mid,0.042,0.014,bark);
        spray(mid,out(mid,side,r*0.48,(fir ? 0.16 : -0.26)*r),side,w*0.81,1,green,k,1.04);
      }
    }
    y = next;
  }
  spray(axis(H-0.83),axis(H),lean*8,0.36,1,green,1.23);
  return finish();
}

// Height, trunk radius, first fork, lateral reach, spray scale, bark, foliage.
const TALL = [8];      // a tree of a kind HABIT does not list is taken to be this tall (m)
const HABIT = {
  oak:       [6.2, 0.27, 0.31, 2.65, 1.05, 0x554130, 0x56863d],
  street:    [8.1, 0.21, 0.40, 2.48, 1.04, 0x503b2d, 0x589441],
  aspen:     [7.3, 0.11, 0.43, 0.98, 0.69, 0xe2ded2, 0xe5b63b],
  birch:     [8.2, 0.10, 0.36, 1.25, 0.74, 0xe6e4dd, 0x6f9740],      // in summer leaf
  scots:     [10.5, 0.15, 0.55, 1.55, 0.84, 0x8f6a4c, 0x55804a],      // the tall slim pine of a Finnish wood
  pine:      [9.5, 0.26, 0.49, 2.05, 0.93, 0x995f37, 0x507d43],
  stonepine: [9.0, 0.27, 0.55, 3.05, 1.17, 0x765640, 0x577d3f],
  pinyon:    [3.8, 0.17, 0.29, 1.36, 0.65, 0x664935, 0x4f703f],
  juniper:   [3.2, 0.20, 0.24, 1.33, 0.61, 0x785d46, 0x647849],
  // the rainforest: a giant standing over the rest with a flat, wide top; the trees of the closed canopy; the pale, bare-stemmed
  // one that comes up first in a clearing; and the slim palm the açaí berries grow on
  kapok:     [15.5, 0.46, 0.66, 5.4, 2.5, 0x9a9282, 0x3f7a33],
  canopy:    [11.5, 0.25, 0.40, 3.3, 1.85, 0x6b5c48, 0x3d7a30],
  cecropia:  [8.2, 0.12, 0.74, 1.9, 1.2, 0xb9b2a2, 0x6f9c40],
  acai:      [9.5, 0.09, 0.86, 2.2, 1.0, 0x8d8573, 0x4f8a38],
};
function crown(seed, kind) {
  const [height, radius, fork, spread, scale, bark, green] = HABIT[kind];
  const R = rnd(seed*13+5), D = rnd(seed*97), { trunk, branch, spray, forkSilhouette, finish } = plant();
  const aspen = kind === "aspen" || kind === "birch", pine = kind === "pine" || kind === "scots", flat = kind === "stonepine" || kind === "kapok" || kind === "cecropia", leafy = kind === "oak" || kind === "street" || kind === "canopy" || flat && kind !== "stonepine", twisted = kind === "juniper";
  const leader = aspen || pine, H = height*(0.91+R()*0.17), W = spread*(0.85+R()*0.27);
  const y = H*(fork+R()*0.04), lean = (R()-0.5)*W*0.38, top = [lean,H-scale*0.6,0];
  const joint = [twisted ? 0.18 : 0,y,0], count = leader ? 9+Math.floor(R()*2) : 7+Math.floor(R()*3);
  const cell = aspen ? 2 : leafy ? 0 : 3;
  const scaffold = out(joint, seed, W*(twisted ? 0.31 : 0.11), (H-y)*(flat ? 0.22 : 0.41));
  if (leader && LOW) trunk(top,radius,0.014,bark);
  else {
    trunk(joint,radius,radius*0.76,bark);
    if (leader) branch(joint,top,radius*0.77,0.014,bark,5);
    else branch(joint,scaffold,radius*0.77,radius*0.31,bark,LOW ? 3 : 5);
  }

  if (!LOW && (pine || twisted)) {
    const p = pine ? [0,y*0.8,0] : joint, q = out(p,2,0.95,0.56);
    branch(p,q,0.085,0.038,0x93816c);
    branch(q,out(q,1.5,0.24,0.51),0.038,0.006,0xb6a48b);
  }
  for (let i = 0; i < count; i++) {
    const f = i/(count-1), a = i*2.4+R()*0.88, size = scale*(0.86+R()*0.29);
    const r = W*(0.73+R()*0.29)*(leader ? 1-Math.pow(f,aspen ? 4 : 1.7) : i === count-1 ? 0 : 1-0.47*f*f);
    const t = f*(aspen ? 0.85 : 0.92);
    // Stagger the crotches up the central stem, including on the silhouette.
    const start = leader ? [lean*t,y+(top[1]-y)*t,0] : joint.map((v,j) => v+(scaffold[j]-v)*f);
    const level = flat ? H-size*(1.05-0.35*f) : y+(H-y-size*0.75)*((aspen ? 0.24 : pine ? 0.09 : 0.43)*(1-f)+f);
    const end = out([lean,level+(R()-0.5)*size*0.54,0],a,r,0);
    const k = (0.78+0.48*f)*(0.84+R()*0.32);
    if (LOW) {
      const w = size*(aspen ? 1.43 : pine ? 1.96 : 2.08), h = size*(flat || pine ? 0.57 : aspen ? 0.74 : 0.86);
      forkSilhouette(start,end,a,radius*(leader ? 0.27 : 0.55),bark);
      const p = out(end,a,-size*0.32,-h), q = out(end,a,0.12*size,h);
      spray(p,q,a,w,aspen ? 6 : cell,green,k);
      spray(p,q,a+1.57,w,cell === 3 ? 3 : 6,green,k,0.22);
      continue;
    }
    const bend = twisted ? (i%2 ? 0.86 : -0.72) : (D()-0.5)*(leader ? 0.42 : 0.98);
    const mid = out(start,a+bend,r*(0.22+D()*0.49),(end[1]-start[1])*(pine ? 0.2 : 0.36+D()*0.36));
    const thick = radius*(aspen ? 0.29 : pine ? 0.32 : 0.44)*(1-0.45*f);
    branch(start,mid,thick,thick*0.62,bark,leader ? 3 : 4);
    branch(mid,end,thick*0.65,thick*0.18,bark);
    const forks = aspen ? 2 : 3+Math.floor(D()*2);
    for (let j = 0; j < forks; j++) {
      const angle = a+j*2.4+D()*0.64, length = size*(0.38+D()*0.38);
      const origin = j === 1 && !leader && !flat ? mid.map((v,axis) => 0.44*v+0.56*end[axis]) : end;
      const tip = out(origin,angle,length,size*(D()-0.29)*(flat ? 0.43 : 0.91));
      branch(origin,tip,thick*0.32,0.006,bark);
      // Scatter little fans along the twig. A full-size round-leaf cell
      // seen head-on otherwise reads as a single circular gold leaf.
      for (let b = 0; b < 5; b++) {
        const yaw = angle+b*2.4+D(), l = size*(0.72+D()*0.56)*(aspen ? 0.68 : 1);
        const rise = (flat || pine ? 0.32 : twisted ? 0.68 : 0.58)*(D()*1.5+0.45);
        const root = aspen ? out(tip,angle,-length*b*0.22,0.23*(D()-0.5)) : tip;
        const p = out(root,yaw,-l*0.36,-l*rise*0.47);
        spray(p,out(p,yaw,l*0.81,l*rise),yaw,l,(cell === 0 && b === 2) || (aspen && b !== 2) ? 6 : cell,green,k*(0.76+D()*0.45),(D()-0.5)*2.5);
      }
    }
  }
  return finish();
}

function snag(seed) {
  const R = rnd(seed+6), H = 4.5+R()*2.5, { trunk, branch, finish } = plant();
  const p = [0,H*0.6,0], q = [(R()-0.5)*0.46,H,0.1];
  trunk(p,0.2,0.12,0x847969);
  branch(p,q,0.12,0.041,0xada291,LOW ? 3 : 5);
  branch(q,out(q,2,0.13,0.34),0.04,0.002,0xbcb298);
  for (let i = 0; i < 7; i++) {
    const a = i*2.4+R(), f = 0.29+i*0.094, t = Math.max(0,(f-0.6)/0.4);
    const root = [t*q[0],H*f,t*q[2]], end = out(root,a,0.35+R(),R()*0.95-0.26);
    branch(root,end,0.06,0.014,0x908575);
    if (!LOW) branch(end,out(end,a+0.6,0.31,0.43),0.018,0.002,0xb4a997);
  }
  return finish();
}

// Sword leaves fold up from a narrow base and spread at the shoulder.
function blades(n, h, w, lean, color, seed, tip = 1.25) {
  if (LOW) { n = Math.ceil(n / 2); w *= 1.6; }
  const R = rnd(seed), pos = [], nor = [], col = [], idx = [], c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const a = (i + R() * 0.8) / n * 6.2832, hh = h * (0.6 + R() * 0.6), l = lean * (0.5 + R()), bx = Math.cos(a) * w * 0.8 * R(), bz = Math.sin(a) * w * 0.8 * R(), o = pos.length / 3;
    const px = -Math.sin(a) * w * 0.5, pz = Math.cos(a) * w * 0.5, k = 0.64 + R() * 0.2, t = tip * (0.9 + R() * 0.2);
    const x = Math.cos(a), z = Math.sin(a);
    function point(r, y, side, light) {
      pos.push(bx + x*r + side*px, y, bz + z*r + side*pz);
      nor.push(x*0.25, 0.95, z*0.25);
      col.push(c.r*light, c.g*light, c.b*light);
    }
    point(0,0,-(LOW ? 1 : 0.45),k);
    point(0,0,LOW ? 1 : 0.45,k);
    if (!LOW) {
      point(hh*l*0.36,hh*0.61,-1,1);
      point(hh*l*0.36,hh*0.61,1,1);
      idx.push(o+2,o+1,o+3,o+2,o+3,o+4);
    }
    point(hh*l,hh,0,t);
    idx.push(o,o+1,o+2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
// An asymmetric cobble with a worn shoulder, flanked by flakes and grit.
// One instance is a small drift. Beyond the cover range none are submitted.
function scree(seed) {
  const R = rnd(seed), pos = [], idx = [], col = [];
  const point = (x,y,z,k) => { pos.push(x,y,z); col.push(k,k*.98,k*.94); return pos.length/3-1; };
  const h = .29 + .42*R(), width = .54 + .45*R();
  point(.24*R(),h,-.17,1.27);
  for (let j=0;j<8;j++) {
    const a = j*Math.PI/4, r = .76+.28*R(), x = r*Math.cos(a), z = r*Math.sin(a)*width;
    const i = point(x*.72,h*(.48+.37*R()),z*.72,.89+.17*R()), b = 1+2*((j+1)%8);
    point(x,-.22,z,.45);
    idx.push(0,b,i,i,b,i+1,b,b+1,i+1);
  }
  for (let j=0;j<4;j++) {
    const x = (R()-.5)*4.3, z = (.8+R())*(j%2 ? 1 : -1), r = .09+.32*R()**2;
    const p = point(x,r*.75,z,.67+.65*R());
    for(let i=0;i<5;i++) {
      const a=i*1.25664+j;
      point(x+Math.cos(a)*r,-.09,z+Math.sin(a)*r*.69,.45);
      idx.push(p,p+1+(i+1)%5,p+1+i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  g.setAttribute("luv",new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2).fill(-1),2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function stone(seed) {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, R = rnd(seed), t = new THREE.BufferGeometry(), ix = new Uint16Array(p.count); for (let i = 0; i < p.count; i++) ix[i] = i;
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Yv = p.getY(i), Z = p.getZ(i), q = Math.sin(X * 12.9898 + Yv * 78.233 + Z * 37.719 + seed) * 43758.5453, k = 0.7 + 0.5 * (q - Math.floor(q)); p.setXYZ(i, X * k, Math.max(-0.25, Yv * k * 0.62), Z * k * (0.7 + 0.3 * R())); }
  t.setAttribute("position", p); t.setIndex(new THREE.BufferAttribute(ix, 1)); t.computeVertexNormals(); paintGeo(t, "#ffffff");
  const c = t.attributes.color.array; for (let i = 0; i < p.count; i += 3) { const k = 0.8 + R() * 0.3; for (let q = 0; q < 9; q++) c[i * 3 + q] = k * (0.75 + 0.25 * Math.max(0, p.getY(i + (q / 3 | 0)))); }
  return t;
}
// Every plant is built from a seed, so each kind comes in a few shapes.
function shrub(seed, kind, height, color) {
  const R = rnd(seed+23), { branch, spray, finish } = plant(), red = kind === "manzanita", yellow = kind === "rabbitbrush";
  const n = red ? 5 : 8, w = red ? 0.75 : height*0.83;
  for (let i = 0; i < n; i++) {
    const a = i*2.4+R()*0.43, r = w*(0.21+0.67*R()), h = height*(0.66+0.36*R()-0.23*r/w);
    const elbow = out(ORIGIN,a+0.55,r*0.48,h*0.39), tip = out(ORIGIN,a,r,h*0.76);
    const base = red ? elbow : ORIGIN, cell = kind === "sage" || yellow ? 2 : 0;
    if (red) {
      if (!LOW) branch(ORIGIN,elbow,0.049,0.034,0x8b3925);
      branch(LOW ? ORIGIN : elbow,tip,0.036,0.009,0x8b3925);
    }
    const top = out(tip,a,w*0.16,h*0.32);
    spray(base,top,a,w*0.87,cell,color,0.81+R()*0.38,0.33,LOW ? 0 : h*0.14);
    if (yellow) spray(tip,top,a+1.3,w*0.72,2,0xe2b638,1.1);
    if (!LOW) for (let j = -1; j <= 1; j++) {
      const b = a+j*1.78;
      spray(out(tip,b,-0.12*w,-0.16*h),out(tip,b,0.46*w,0.24*h),b,w*0.66,cell,color,1+j*0.14,j*0.87);
    }
  }
  return finish();
}

function groundSprays(seed, kind, height, width, count) {
  const { spray, finish } = plant(), R = rnd(seed+21), fern = kind === "fern", reed = kind === "reed";
  for (let i = 0; i < count; i++) {
    const a = i*2.4+R()*0.73, f = (i+1)/count;
    const p = out(ORIGIN,a,width*R()*(fern ? 0.08 : 0.32),0);
    const h = height*(0.74+0.34*R())*(1-(reed ? 0.09 : 0.48)*f);
    const r = height*(0.1+f*(fern ? 1.36 : reed ? 0.23 : 0.81));
    spray(p,out(p,a,r,h),a,width*(0.75+0.46*R()),fern ? 4 : 5,0xffffff,0.83+R()*0.28,
      (R()-0.5)*0.48,LOW || reed || i%3 === 0 ? 0 : r*(fern ? 0.34 : 0.22));
  }
  return finish();
}

// The açaí palm: a stem no thicker than a leg, a few arching fronds with drooping leaflets at the very top, often two or three stems from one root.
function acai(seed) {
  const R = rnd(seed * 7 + 3), { trunk, branch, spray, finish } = plant(), stems = LOW ? 2 : 2 + Math.floor(R() * 2);
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4 + R(), H = (i ? 5.6 + R() * 2.4 : 8.4 + R() * 1.4), foot = i ? out(ORIGIN, a, 0.45, 0) : ORIGIN, top = out(foot, a, 0.35 + R() * 0.7, H);
    if (i) branch(foot, top, 0.08, 0.055, 0x8d8573, LOW ? 3 : 5); else trunk(top, 0.09, 0.06, 0x8d8573);
    branch(top, out(top, 0, 0, 0.75), 0.075, 0.03, 0x7f9a3e, LOW ? 3 : 5);      // the green shaft the fronds come out of
    const n = LOW ? 6 : 9, crown = out(top, 0, 0, 0.6);
    for (let j = 0; j < n; j++) { const b = j * TAU / n + R() * 0.5, l = 1.9 + R() * 0.7, mid = out(crown, b, l * 0.55, 0.55 + R() * 0.45), end = out(crown, b, l, -0.35 - R() * 0.9);
      if (LOW) spray(crown, end, b, 1.0, 4, 0x4f8a38, 0.95, 0, 0.7); else { spray(crown, mid, b, 0.85, 4, 0x4f8a38, 0.85 + R() * 0.3, 0.3); spray(mid, end, b, 0.95, 4, 0x4f8a38, 1.0 + R() * 0.3, -0.2); } }
  }
  return finish();
}
const TREES = {
  acai, kapok: s => crown(s, "kapok"), canopy: s => crown(s, "canopy"), cecropia: s => crown(s, "cecropia"),
  // wild banana (heliconia): paddles taller than a door, and a few red flower heads
  banana: s => merge([blades(8, 2.5, 0.62, 0.42, "#5f9c36", s, 1.15), blades(6, 1.7, 0.55, 0.85, "#6fae3f", s + 1, 1.1), blades(s % 3 ? 2 : 4, 1.5, 0.16, 0.3, "#c8372a", s + 2, 1.3)]),
  palm, street: streetTree,
  spruce: s => spire(s, false),
  fir: s => spire(s, true),
  snag,
  oak: s => crown(s, "oak"),
  aspen: s => crown(s, "aspen"),
  birch: s => crown(s, "birch"),
  scots: s => crown(s, "scots"),
  pine: s => crown(s, "pine"),
  stonepine: s => crown(s, "stonepine"),
  pinyon: s => crown(s, "pinyon"),
  juniper: s => crown(s, "juniper"),
  sage: s => shrub(s, "sage", 0.62, 0x909878),
  rabbitbrush: s => shrub(s, "rabbitbrush", 0.76, 0x788649),
  bush: s => shrub(s, "bush", 1.03, 0x487d3c),
  manzanita: s => shrub(s, "manzanita", 1.28, 0x678555),
  yucca: s => merge([blades(16, 0.85, 0.09, 0.75, "#7f9a66", s, 1.15), cyl(0.025, 0.035, 1.5, 0.2, "#b9ab84", 4), solidBlob(0.16, 1.8, 0.8, 1.6, "#e6dfc0", s + 1, 0)]),
  pricklypear: s => { const R = rnd(s + 2), parts = []; for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = R() * 0.45; if (LOW && i%2) continue; parts.push(solidBlob(0.3, 0.26 + (i > 2 ? 0.42 : 0), 1.0, 1.1, i % 2 ? "#6d8f4e" : "#7c9a58", s + i, 0).scale(1, 1, 0.3).rotateY(a).translate(Math.cos(a * 1.7) * d, 0, Math.sin(a * 1.7) * d)); } return merge(parts); },
  saguaro: s => {
    const R = rnd(s+4), H = 4+R()*1.6, green = 0x55733f, { branch, finish } = plant();
    function stem(base, tip, r) {
      branch(base,tip,r,r*0.82,green,LOW ? 3 : 8);
      if (!LOW) branch(tip,out(tip,0,0,r*0.56),r*0.82,0.002,green,8);
    }
    stem(ORIGIN,[0,H,0],0.25);
    for (let i = 0; i < 1+s%3; i++) {
      const a = i*2.6+R()*1.2, start = [0,H*(0.35+R()*0.2),0], elbow = out(start,a,0.75,0.15);
      branch(start,elbow,0.14,0.14,green,LOW ? 3 : 7);
      stem(out(elbow,a,0,-0.11),out(elbow,a,0,0.85+R()*1.2),0.14);
    }
    return finish();
  },
  palmetto: s => merge([blades(18, 1.0, 0.22, 0.9, "#5c8a3e", s, 1.2), blades(8, 1.25, 0.18, 0.35, "#6a9a48", s + 1, 1.2)]),
  // ground cover: instance colour carries the shade
  tuft: s => groundSprays(s, "tuft", 0.48, 0.42, 7),
  reed: s => groundSprays(s, "reed", 1.16, 0.29, 6),
  fern: s => groundSprays(s, "fern", 0.74, 0.41, 11),
  clump: s => groundSprays(s, "clump", 0.69, 0.68, 5),
  log: s => { const R = rnd(s + 25), l = 2.2 + R() * 2.2, r = 0.16 + R() * 0.1, parts = [limb([-l / 2, r * 0.7, 0], [l / 2, r * 0.8 + R() * 0.15, 0], r, r * 0.8, "#6a5a48", 7)]; for (let i = 0; i < 2; i++) { const x = (R() - 0.5) * l * 0.7; parts.push(limb([x, r, 0], [x + 0.2, r + 0.35 + R() * 0.3, (R() - 0.5) * 0.8], 0.04, 0.015, "#6a5a48", 4)); } return merge(parts); },
  stone: s => stone(s)
};
export const TREE_VARIANTS = 6;
const SMALL = { banana: 1, sage: 1, rabbitbrush: 1, bush: 1, manzanita: 1, yucca: 1, pricklypear: 1, palmetto: 1, tuft: 1, reed: 1, stone: 1, fern: 1, clump: 1, log: 1 };
// what grows where: [type, share, trunk radius for bumping into (0 = drive through), scale]
const STANDS = new Set();      // everything in a mix that is not SMALL: what has a far shape of its own
const MIX = {
  slickrock: [["juniper", 0.22, 0.3, 1], ["pinyon", 0.08, 0.28, 1], ["sage", 0.4, 0, 1], ["rabbitbrush", 0.14, 0, 1], ["yucca", 0.12, 0, 0.9], ["snag", 0.04, 0.2, 0.6]],
  dunes: [["sage", 0.72, 0, 1.15], ["rabbitbrush", 0.28, 0, 1.1]],
  desert: [["sage", 0.46, 0, 1.1], ["pricklypear", 0.14, 0, 1], ["yucca", 0.12, 0, 1], ["juniper", 0.12, 0.3, 1], ["saguaro", 0.1, 0.3, 1], ["rabbitbrush", 0.06, 0, 1]],
  alpine: [["spruce", 0.45, 0.28, 1.45], ["fir", 0.3, 0.28, 1.35], ["aspen", 0.2, 0.2, 1.15], ["snag", 0.05, 0.22, 1.2]],
  sierra: [["fir", 0.34, 0.3, 1.45], ["pine", 0.3, 0.3, 1.25], ["spruce", 0.18, 0.3, 1.6], ["manzanita", 0.13, 0, 1.3], ["snag", 0.05, 0.25, 1.4]],
  forest: [["oak", 0.5, 0.28, 1.35], ["spruce", 0.14, 0.26, 1.3], ["aspen", 0.1, 0.2, 1.3], ["bush", 0.22, 0, 1.3], ["snag", 0.04, 0.22, 1.1]],
  boreal: [["scots", 0.38, 0.2, 1.3], ["spruce", 0.32, 0.24, 1.35], ["birch", 0.22, 0.15, 1.3], ["bush", 0.07, 0, 1], ["snag", 0.01, 0.2, 1.1]],      // Scots pine, spruce and birch
  jungle: [["canopy", 0.32, 0.26, 1.15], ["kapok", 0.1, 0.5, 1.12], ["acai", 0.13, 0.12, 1], ["cecropia", 0.07, 0.14, 1], ["banana", 0.18, 0, 1.15], ["bush", 0.2, 0, 2.3]],
  pine: [["pine", 0.55, 0.26, 1.05], ["palmetto", 0.3, 0, 1], ["oak", 0.15, 0.26, 1.1]],
  riviera: [["stonepine", 0.4, 0.28, 1], ["oak", 0.3, 0.28, 1.05], ["bush", 0.3, 0, 1.2]],      // a town by the Mediterranean (`paved.street`)
  prairie: [["oak", 0.3, 0.28, 1.15], ["bush", 0.4, 0, 1.2], ["sage", 0.3, 0, 1.2]],
  golden: [["bush", 0.55, 0, 1.25], ["sage", 0.3, 0, 1.2], ["manzanita", 0.15, 0, 1.2]],      // the coast hills of California (`meta.look`): chaparral between the oaks, which stand where the survey found them (`paved.speedway.trees`)
  polar: [["stone", 1, 0, 1]],      // (Antarctica: no plants at all)
  route66: [["sage", 0.4, 0, 1.1], ["saguaro", 0.13, 0.3, 1.15], ["pricklypear", 0.14, 0, 1.1], ["yucca", 0.13, 0, 1], ["rabbitbrush", 0.1, 0, 1], ["juniper", 0.07, 0.3, 0.9], ["snag", 0.03, 0.2, 0.6]]      // red rock with cactus (`meta.mix`, the town on Route 66)
};
for (const m of Object.values(MIX)) for (const [type] of m) if (!SMALL[type]) STANDS.add(type);
// ground cover by what the ground is: how often a spot has something, and what [dirt, rock, sand, mud, snow, grass, gravel, creek bed]
const COVER = [[0.22, "tuft", "stone"], [0.1, "stone", "stone"], [0.1, "tuft", "tuft"], [0, "reed", "tuft"], [0.03, "tuft", "stone"], [0.8, "tuft", "tuft"], [0.3, "stone", "tuft"], [0, "stone", "reed"], [0, "stone", "stone"]];
const DRY = { slickrock: 1, desert: 1 };
// Nothing grows in Antarctica: loose stones on the bare ground, none on snow or ice.
const BARREN = [[0.34, "stone", "stone"], [0.3, "stone", "stone"], [0, "stone", "stone"], [0, "stone", "stone"], [0, "stone", "stone"], [0, "stone", "stone"], [0.4, "stone", "stone"], [0, "stone", "stone"], [0, "stone", "stone"], [0, "stone", "stone"]];
// Under trees the floor is not bare: what stands on dirt, gravel and grass in wooded country (same shape as a row of COVER).
const WOODS = { boreal: { 0: [0.55, "fern", "clump", "stone"], 5: [0.9, "clump", "tuft"], 6: [0.12, "stone", "tuft"] }, jungle: { 0: [0.95, "fern", "clump", "log"], 5: [0.92, "clump", "fern"] }, forest: { 0: [0.5, "fern", "clump", "log"], 5: [0.9, "clump", "tuft"], 6: [0.35, "stone", "clump"] }, pine: { 0: [0.4, "clump", "tuft", "log"], 5: [0.9, "clump", "tuft"] },
  alpine: { 0: [0.4, "clump", "fern", "log"], 5: [0.9, "clump", "tuft"], 6: [0.35, "stone", "clump"] }, sierra: { 0: [0.36, "clump", "fern", "log"], 5: [0.9, "clump", "tuft"], 6: [0.35, "stone", "clump"] },
  prairie: { 0: [0.35, "clump", "tuft"], 5: [0.95, "clump", "tuft"] } };
const mownPark = m => !!m.city && (!!m.rows || m.sky === "london");      // the lawns of London and Paris
const FLAT = { stone: 1, log: 1 };      // cover the wind does not move
const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// A street tree for the cities: a clear trunk a rig's roof passes under, limbs forking out, a tall crown of leaf sprays.
function streetTree(s) { return crown(s, "street"); }

function buildPlant(type, seed, low) {
  LOW = !!low;
  try {
    const g = TREES[type](seed);
    if (!g.attributes.luv) g.setAttribute("luv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2).fill(-1), 2));
    return g;
  } finally { LOW = false; }
}

// Keep the top and footprint fixed when swapping sprays for crossed cards.
// Compare the combined horizontal extent so a sparse fork cannot stretch one axis.
function extent(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  return { height: max.y, width: max.x - min.x + max.z - min.z };
}
function matchCrown(far, near) {
  const a = extent(near), b = extent(far), width = a.width / b.width;
  return far.scale(width, a.height / b.height, width);
}
export function treePair(type, seed) {
  const near = buildPlant(type, seed, false);
  return { near, far: matchCrown(buildPlant(type, seed, true), near) };
}
// The greens (and not greens) of one city's street trees, a colour to a shape in turn
export const LEAVES_OF = { la: [[0.24, 0.35, 0.09], [0.29, 0.37, 0.12], [0.42, 0.28, 0.78], [0.24, 0.35, 0.09], [0.29, 0.37, 0.12], [0.2, 0.31, 0.095]], paris: [[0.20, 0.30, 0.08], [0.24, 0.33, 0.10], [0.16, 0.26, 0.085], [0.27, 0.34, 0.10]], london: [[0.17, 0.265, 0.08], [0.21, 0.30, 0.095], [0.145, 0.235, 0.08], [0.24, 0.31, 0.10]], ny: [[0.17, 0.27, 0.075], [0.27, 0.34, 0.09], [0.14, 0.235, 0.08]] };
export function cityTrees(time, bare = false, leaves = null, plane = false) {
  if (bare) { const g = barePlant("street", treePair("street", 3).far); return { near: [g], far: [g], mat: bareMaterial(), depth: leafDepth() }; }      // Low graphics: one plain solid tree
  const pairs = Array.from({ length: TREE_VARIANTS }, (_, i) => treePair("street", i*17+3));
  // (Los Angeles: dusty ficus and live oak, and every sixth shape a jacaranda in flower; New York: planes and honey locusts)
  if (leaves) pairs.forEach((p, i) => { const leaf = leaves[i % leaves.length]; for (const g of [p.near, p.far]) { const c = g.attributes.color, l = g.attributes.luv; let m = 0, n = 0; for (let k = 0; k < c.count; k++) if (l.getX(k) >= -1.5) { m += c.getY(k); n++; } m /= n || 1; for (let k = 0; k < c.count; k++) if (l.getX(k) >= -1.5) { const v = c.getY(k) / m; c.setXYZ(k, leaf[0] * v, leaf[1] * v, leaf[2] * v); } } });
  // (London and Paris are planted with planes: their bark is pale and flakes off in patches)
  if (plane) for (const p of pairs) for (const g of [p.near, p.far]) { const c = g.attributes.color, l = g.attributes.luv, q = g.attributes.position; for (let k = 0; k < c.count; k++) if (l.getX(k) < -1.5) { const v = 0.75 + 0.5 * Math.abs(Math.sin(q.getY(k) * 3.1 + q.getX(k) * 17)); c.setXYZ(k, 0.20 * v, 0.175 * v, 0.125 * v); } }
  return { near: pairs.map(p => p.near), far: pairs.map(p => p.far), mat: swayMaterial(0.0035, time), depth: leafDepth() };
}
// Fresh snow lying on plants and stones (falling-snow weather): the game sets it with the sky.
export const SNOWFALL = { value: 0 };
// Low graphics: a plant as a few solid faces (a trunk and a cone or a faceted ball, a mound for a shrub), the size and
// colours of the cheap shape it stands in for. No leaf cards: on an older tablet their cut-out pixels, drawn over each
// other, cost more than everything else that grows.
const SPIRE = { spruce: 1, fir: 1 }, ASIS = { snag: 1, saguaro: 1 };
function barePlant(type, from) {
  if (ASIS[type]) return from;
  const P = from.attributes.position, C = from.attributes.color, U = from.attributes.luv; from.computeBoundingBox();
  const bb = from.boundingBox, H = bb.max.y, W = (bb.max.x - bb.min.x + bb.max.z - bb.min.z) / 4, leaf = [0, 0, 0, 0], bark = [0, 0, 0, 0];
  for (let i = 0; i < P.count; i++) { const a = U && U.getX(i) >= 0 ? leaf : bark; a[0] += C.getX(i); a[1] += C.getY(i); a[2] += C.getZ(i); a[3]++; }
  const mean = (a, k) => new THREE.Color(a[0] / a[3] * k, a[1] / a[3] * k, a[2] / a[3] * k), wood = bark[3] ? mean(bark, 1) : new THREE.Color(0.2, 0.15, 0.1), green = leaf[3] ? mean(leaf, 0.62) : mean(bark, 1);
  const flat = g => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); n.setIndex(Array.from({ length: n.attributes.position.count }, (_, i) => i)); return n; };
  const parts = [];
  if (SMALL[type]) { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(W, H * 0.62, W); g.translate(0, H * 0.4, 0); parts.push(paintGeo(flat(g), green)); }
  else if (SPIRE[type]) {
    const t = new THREE.CylinderGeometry(H * 0.012, H * 0.02, H * 0.3, 4, 1); t.translate(0, H * 0.15, 0); parts.push(paintGeo(flat(t), wood));
    const c = new THREE.ConeGeometry(W, H * 0.86, 6, 1); c.translate(0, H * 0.57, 0); parts.push(paintGeo(flat(c), green));
  } else {
    const hab = HABIT[type], base = hab ? Math.min(0.6, Math.max(0.25, hab[2])) : 0.4, r = hab ? hab[1] * 0.5 : 0.12;
    const t = new THREE.CylinderGeometry(r * 0.7, r, H * (base + 0.15), 4, 1); t.translate(0, H * (base + 0.15) / 2, 0); parts.push(paintGeo(flat(t), wood));
    const c = new THREE.IcosahedronGeometry(1, 0); c.scale(W, H * (1 - base) / 2, W); c.translate(0, H * (1 + base) / 2, 0); parts.push(paintGeo(flat(c), green));
  }
  return merge(parts);
}
function bareMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    shadeUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vShade;\n" + SHADE_GLSL)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvShade = rhShade(vec2(instanceMatrix[3][0], instanceMatrix[3][2]));\n#else\nvShade = rhShade((modelMatrix * vec4(position, 1.0)).xz);\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShade;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vShade;");
  };
  return m;
}
function swayMaterial(amp, time) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = time; sh.uniforms.uAmp = { value: amp }; shadeUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uAmp;")
      .replace("#include <common>", "#include <common>\nattribute vec2 luv;\nvarying vec2 vLuv;\nvarying vec3 vLp;\nvarying float vShade;\n" + SHADE_GLSL)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLp = position;\nvLuv = luv;\n#ifdef USE_INSTANCING\nvShade = rhShade(vec2(instanceMatrix[3][0], instanceMatrix[3][2]));\n#else\nvShade = rhShade((modelMatrix * vec4(position, 1.0)).xz);\n#endif\n#ifdef USE_INSTANCING\n{ float ph = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17, hg = max(position.y, 0.0); float sw = (sin(uTime * 1.1 + ph) + 0.5 * sin(uTime * 2.7 + ph * 1.7 + position.x)) * uAmp * hg * sqrt(hg); transformed.x += sw; transformed.z += sw * 0.6; }\n#endif" + STIR_GLSL);
    // leaves and needles: light and dark clusters, so a crown is not one flat colour
    sh.uniforms.uLeaf = { value: leafAtlas() }; sh.uniforms.uSnowfall = SNOWFALL; sh.uniforms.uNatural = NATURAL; sh.uniforms.uLeafPhoto = LEAF_PHOTO;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uLeaf;\n" + NATURAL_GLSL + "uniform float uLeafPhoto;\nuniform float uSnowfall;\nvarying vec2 vLuv;\nvarying vec3 vLp;\nvarying float vShade;\nfloat rhH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\nfloat rhN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rhH(i), rhH(i + vec3(1,0,0)), f.x), mix(rhH(i + vec3(0,1,0)), rhH(i + vec3(1,1,0)), f.x), f.y), mix(mix(rhH(i + vec3(0,0,1)), rhH(i + vec3(1,0,1)), f.x), mix(rhH(i + vec3(0,1,1)), rhH(i + vec3(1,1,1)), f.x), f.y), f.z); }")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vShade;\nif (vLuv.x >= 0.0) { vec4 t = texture2D(uLeaf, vLuv); if (t.a < 0.42) discard; diffuseColor.rgb *= t.rgb * 1.6; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.92), uSnowfall * smoothstep(0.5, 0.72, t.r) * 0.85); } else if (vLuv.x < -1.5) {\n"
        // bark: deep furrows running up a dark trunk; a pale one (aspen, birch) is smooth with dark scars across it
        + "float pale = smoothstep(0.3, 0.5, dot(diffuseColor.rgb, vec3(0.333))), fur = rhN(vec3(vLp.x * 16.0, vLp.y * 1.7, vLp.z * 16.0)), fine = rhN(vLp * vec3(46.0, 7.0, 46.0)), scar = step(0.72, rhN(vec3(vLp.x * 4.0, vLp.y * 11.0, vLp.z * 4.0))) * step(0.35, rhN(vec3(vLp.x * 9.0, vLp.y * 2.0, vLp.z * 9.0)));\n"
        + "float furrow = (0.5 + 0.8 * smoothstep(0.25, 0.7, fur)) * (0.85 + 0.3 * fine);\n"
        // (a dark trunk wears the bark photo, wrapped round it; read with its own slopes so the wrap leaves no seam)
        + "if (uLeafPhoto > 0.5) { vec2 bu = vec2((vLp.x + vLp.z) * 0.9, vLp.y * 0.45); vec2 cu = (vec2(3.0, 1.0) + 0.03 + fract(bu) * 0.94) / vec2(4.0, 2.0); furrow = textureGrad(uLeaf, cu, dFdx(bu) * 0.235, dFdy(bu) * vec2(0.235, 0.47)).r * 1.9 * (0.75 + 0.5 * smoothstep(0.2, 0.75, fur)); }\n"
        + "diffuseColor.rgb *= mix(furrow, (0.92 + 0.14 * fine) * (1.0 - 0.72 * scar), pale); }\n"
        + "else { float n = rhN(vLp * 5.5) * 0.6 + rhN(vLp * 13.0) * 0.4; diffuseColor.rgb *= 0.62 + 0.76 * n * n * 1.6; }")
      .replace("#include <alphatest_fragment>", "if (uNatural > 0.0) diffuseColor.rgb = rhNatural(diffuseColor.rgb);\n#include <alphatest_fragment>")
      // sunlight coming through leaves: looking toward the sun, a crown glows a yellower green
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#if NUM_DIR_LIGHTS > 0\nif (vLuv.x >= 0.0) { float bl = max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.0); totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * vec3(1.0, 0.95, 0.5) * bl * bl * (0.14 + 0.14 * uNatural); }\n#endif")
      // a leaf is lit the same from both sides
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nif (vLuv.x >= 0.0) normal *= faceDirection;\n#endif");
  };
  return m;
}
function leafDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uLeaf = { value: leafAtlas() };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 luv;\nvarying vec2 vLuv;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLuv = luv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uLeaf;\nvarying vec2 vLuv;").replace("#include <map_fragment>", "if (vLuv.x >= 0.0 && texture2D(uLeaf, vLuv).a < 0.42) discard;");
  };
  return m;
}
// A tree wears its full shape within this many metres of the rig (times the quality's reach: 78 m on Low,
// 162 above it), and the lists are put in order again when the rig has moved RESORT metres.
const FULL_TREE = 130, RESORT = 6;
// Into the shadow picture go only the trees near enough to fall inside it: the front `sh` of the list.
// (on High, the near one of the sun's three pictures only: the wider two take every tree)
const nearSun = cam => cam.right < 40;
function shadowFewNear(r, o, c, sc) {
  this.userData.all = this.count; if (nearSun(sc)) this.count = this.userData.sh || 0;
  const t = this.geometry.userData.thin; if (t) this.geometry.setDrawRange(t[0], t[1]);      // a scanned tree (js/plants-high.js) throws its far shape's shadow
}
function shadowNone(r, o, c, sc) { this.userData.all = this.count; if (nearSun(sc)) this.count = 0; }
function shadowFew() { this.userData.all = this.count; this.count = this.userData.sh || 0; }
function shadowFewThin() { shadowFew.call(this); const t = this.geometry.userData.thin; if (t) this.geometry.setDrawRange(t[0], t[1]); }
function shadowAll() { this.count = this.userData.all; const t = this.geometry.userData.thin; if (t) this.geometry.setDrawRange(0, t[0]); }
// Trees for a town's streets and squares, near and far versions: a palm, a broad-leaved street tree and a pine.
function palm(seed) {
  const R = rnd(seed), H = 6.4 + R() * 1.8, parts = [], n = LOW ? 9 : 17, bend = (R() - 0.5) * 0.7, green = new THREE.Color("#5d8a3a");
  const top = [bend, H, bend * 0.4], stem = plant();
  stem.trunk(top,0.24,0.18,0x94795a);
  if (LOW) {
    for (let i = 0; i < n; i++) {
      const a = i*TAU/n;
      stem.spray(top,out(top,a,2.15+R()*0.46,-1.9+R()*0.59),a,1.05,4,green,1,0,1.05);
    }
    return stem.finish();
  }
  parts.push(stem.finish(),solidBlob(0.34,H,1,1.1,"#7a6a3c",seed,0).translate(bend,0,bend*0.4));
  const pos = [], nor = [], col = [], idx = [];
  for (let i = 0; i < n; i++) {
    // a frond: a spine that rises and then droops, a folded blade either side of it
    const a = (i + R() * 0.6) / n * 6.283, len = 2.5 + R() * 0.8, up = 0.25 + R() * 1.0, cx = Math.cos(a), cz = Math.sin(a), k = 5, c = green.clone().multiplyScalar(0.75 + R() * 0.5);
    for (let j = 0; j <= k; j++) { const t = j / k, r = len * t * (1 - 0.18 * t * t), y = H + 0.2 + up * t * 1.7 - (1.5 + up) * t * t * 1.35, w = 0.46 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) + 0.02, o = pos.length / 3;
      for (const sd of [-1, 0, 1]) { pos.push(top[0] + cx * r - cz * w * sd, y - Math.abs(sd) * w * 0.55, top[2] + cz * r + cx * w * sd); nor.push(cx * 0.3 - cz * sd * 0.4, 0.85, cz * 0.3 + cx * sd * 0.4); const q = sd ? 0.95 : 0.6; col.push(c.r * q, c.g * q, c.b * q); }
      if (j) for (const e of [0, 1]) idx.push(o - 3 + e, o + e, o - 2 + e, o - 2 + e, o + e, o + 1 + e); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return merge([...parts, g]);
}
export function townTrees(time) {
  const kinds = ["palm", "oak", "stonepine"].map((k, i) => treePair(k, 11 + i*17));
  return { kinds, mat: swayMaterial(0.0035, time), depth: leafDepth() };
}
// A tree by a road is pruned: its boughs start where a rig's roof passes under them. The foot of the trunk is drawn out, and
// what is above it moves up, closer together, so the tree stays as tall as it was.
function clearTrunk(g, top) {
  const p = g.attributes.position, foot = top * 0.16, lift = top * 0.2;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const h = y < foot ? Math.max(y, 0) * (foot + lift) / foot : foot + lift + (y - foot) * (top - foot - lift) / (top - foot), k = 0.5 + 0.5 * Math.min(1, h / (top * 0.55)) ** 2;      // (no wider at the foot than what a rig comes up against)
    p.setXYZ(i, p.getX(i) * k, y > 0 ? h : y, p.getZ(i) * k); }
  g.computeBoundingBox(); g.computeBoundingSphere();
}
// High: once the scanned plants are here (js/plants-high.js), a street's trees wear them too, each as tall as the one it was.
// `rows`: { type, near, far }, the instanced trees that share a shape. `gone` says whether the place has been left meanwhile;
// `own` takes what is to be thrown away with it.
export function scannedTrees(rows, time, gone, own, fall = SNOWFALL) {
  highPlants().then(p => {
    if (!p || gone()) return;
    const mat = highPlantMaterial(0.0025, 0.03, time, fall), depth = highPlantDepth(), made = new Map(); own.push(mat, depth);
    for (const { type, near, far } of rows) {
      const was = near.geometry;
      if (!made.has(was)) {
        let a, b;
        if (p.has(type)) { const v = type === "oak" ? 2 + 3 * (made.size % 2) : made.size; a = p.geo(type, v, false, was); b = matchCrown(p.geo(type, v, true, was), a); a.computeBoundingBox(); const top = a.boundingBox.max.y; if (type === "oak") { clearTrunk(a, top); clearTrunk(b, top); } p.withThin(a, b); }      // (2 and 5 are the oaks with a clear trunk)
        else { a = p.dress(was.clone()); b = p.dress(far.geometry.clone()); }
        made.set(was, [a, b]); own.push(a, b);
      }
      const [a, b] = made.get(was);
      for (const m of [near, far]) { m.geometry = m === near ? a : b; m.material = mat; m.customDepthMaterial = depth; m.receiveShadow = true; }
      if (a.userData.thin) { near.onBeforeShadow = function () { const t = this.geometry.userData.thin; this.geometry.setDrawRange(t[0], t[1]); }; near.onAfterShadow = function () { this.geometry.setDrawRange(0, this.geometry.userData.thin[0]); }; }
    }
  });
}
// What grows round a trailhead (js/trailhead.js): the biome's own trees and shrubs, a few shapes of each, light enough to
// stand about in a menu. `close` ones are the full shapes, for the few plants near the camera.
export function headPlants(biome, time, bare = false) {
  const kinds = (MIX[biome] || MIX.forest).map(([type, share, trunk, scale]) => ({ type, share, scale, tall: !!trunk, far: [3, 20].map(v => bare ? barePlant(type, buildPlant(type, v, true)) : trunk ? treePair(type, v).far : buildPlant(type, v, false)), close: bare || !trunk ? null : buildPlant(type, 37, false) }));
  return { kinds, mat: bare ? bareMaterial() : swayMaterial(0.0035, time) };
}
const CELL = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4), CLEAR = 2.6, CLEAR_LOW = 1.4;      // m from the driven line to the bark of the nearest tree, and to the middle of a bush
export class Forest {
  // `bare` (Low graphics): each square's plants of one kind are one mesh of plain solid shapes, with no ground cover
  constructor(scene, world, quality = 1, bare = false, full = false, lite = false) {
    this.lite = lite;      // a phone's Medium: the same trees in the same places, in full out to 98 m, each throwing its far shape's shadow
    this.all = full;      // High: every tree throws a shadow and wears its own (js/sun-cascade.js), and the greens are a real wood's
    this.trailDetail = !bare && photoGround(world.meta, full);
    this.bare = bare; if (bare) this.matBare = bareMaterial();
    this.scene = scene; this.world = world; this.q = quality; this.tiles = new Map(); this.time = { value: 0 };
    this.mat = swayMaterial(0.0045, this.time); this.matLow = swayMaterial(0.06, this.time); this.depth = leafDepth();
    this.geo = {}; this.mix = world.meta.paved && world.meta.paved.street ? MIX.riviera : MIX[world.meta.mix || world.meta.look] || MIX[world.meta.biome] || MIX.forest;
    this.spacing = { slickrock: 9, desert: 8, prairie: 9, jungle: bare ? 6.8 : 5.9 }[world.meta.biome] || 6.5;
    const pal = PALETTES[world.meta.look || world.meta.biome] || PALETTES.forest, g = pal.cls[GRASS];
    // grass the colour of this trail's grass; straw in dry country
    this.grass = world.meta.look === "golden" ? [0.74, 0.58, 0.32] : DRY[world.meta.biome] ? [0.46, 0.36, 0.14] : [g[0] * 1.25, g[1] * 1.25, g[2] * 1.25];
    this.rock = pal.cls[ROCK].map(c => c * 0.85);
    world.trees = new Map();
    this.line = new Map(); for (let i = 0; i < world.px.length; i++) { const k = CELL(world.px[i], world.pz[i]), a = this.line.get(k); if (a) a.push(i); else this.line.set(k, [i]); }      // the driven line, by 4 m squares
    if (full) highPlants().then(p => { if (p && !this.gone) this._grown(p); });
    this.onTrail = new Set(); for (let i = 0; i < world.px.length; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.onTrail.add((Math.floor(world.px[i] / 3) + a) * 100003 + Math.floor(world.pz[i] / 3) + b);
  }
  // High: the scanned plants are here. What already stands is planted again in them, a square a frame (see `update`).
  _grown(plants) {
    const old = [this.mat, this.matLow, this.depth, ...Object.values(this.geo)];
    this.plants = plants; this.geo = {}; this.mat = highPlantMaterial(0.0035, 0.035, this.time, SNOWFALL); this.matLow = highPlantMaterial(0.05, 0.012, this.time, SNOWFALL); this.depth = highPlantDepth();
    if (this.trailDetail) this.mat.defines = { RH_TRAIL_BARK: 1 };
    this.replant = [...this.tiles.keys()]; this.replanted = () => { for (const o of old) o.dispose(); };
  }
  _replant() {
    const tile = this.replant.shift(); if (this.tiles.has(tile)) { const solid = this.world.trees.get(tile); this.remove(tile); this.add(tile); this.world.trees.set(tile, solid); }      // (what a rig runs into stays the list it was: others have added to it, the jungle its giants)
    if (!this.replant.length) { this.replant = null; this.replanted(); }
  }
  _geo(type, v, low) {
    const key = type + v + (low ? "L" : "");
    if (this.geo[key]) return this.geo[key];
    if (this.plants && type !== "stone") {
      if (type === "litter" || type === "fern") return this.geo[key] = this.plants.groundShape(type,v);
      const stand = buildPlant(type, v * 17 + 3, low && !this.plants.has(type));
      if (!this.plants.has(type)) { this.plants.dress(stand, type === "log"); this.plants.weather(stand,type,v,low); if (low && !SMALL[type]) matchCrown(stand, this._geo(type, v, false)); return this.geo[key] = stand; }
      const geo = this.plants.geo(type, v, low, type === "fern" ? null : stand, this.trailDetail); stand.dispose();
      if (!low && this.plants.far(type) && !SMALL[type]) this.plants.withThin(geo, this._geo(type, v, true));
      return this.geo[key] = geo;
    }
    const geo = type === "stone" && this.trailDetail ? scree(v * 17 + 3) : buildPlant(type, v * 17 + 3, low);
    if (low && !SMALL[type]) matchCrown(geo, this._geo(type, v, false));
    this.geo[key] = geo; if (this.lite && !low && STANDS.has(type)) withThin(geo, this._geo(type, v, true));
    return geo;
  }
  // Does the driven line run within r metres of here? (The baked picture of where things grow is a metre or two out in places,
  // and stood trees in the middle of the trail.)
  _onLine(x, z, r) {
    const { px, pz } = this.world, n = px.length;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = this.line.get(CELL(x + a * 4, z + b * 4)); if (L) for (const i of L) {
      const j = Math.min(n - 1, i + 1), ux = px[j] - px[i], uz = pz[j] - pz[i], t = Math.max(0, Math.min(1, ((x - px[i]) * ux + (z - pz[i]) * uz) / (ux * ux + uz * uz || 1)));
      if (Math.hypot(x - px[i] - ux * t, z - pz[i] - uz * t) < r) return true;
    } }
    return false;
  }
  _surveyed(tile) {
    const S = this.world.meta.paved && this.world.meta.paved.speedway; if (!S) return [];
    if (!this.stood) { const NS = this.world.NS; this.stood = new Map(); for (const t of S.trees) { const k = Math.floor(t[0] / NS) + "," + Math.floor(t[1] / NS), a = this.stood.get(k); if (a) a.push(t); else this.stood.set(k, [t]); } }
    return this.stood.get(tile.tx + "," + tile.tz) || [];
  }
  add(tile) {
    const w = this.world, NS = w.NS, N = w.NN, x0 = tile.tx * NS, z0 = tile.tz * NS, R = rnd((tile.tx * 7919) ^ (tile.tz * 104729) ^ 5);
    function grade(x,z) {
      return [w.ground(x+.5,z)-w.ground(x-.5,z), w.ground(x,z+.5)-w.ground(x,z-.5)];
    }
    const canopy = this.plants && !w.meta.city && !w.meta.paved?.street ? new Map() : null;
    const sp = this.spacing / Math.sqrt(this.q), per = new Map(), trunks = [], dry = DRY[w.meta.biome];
    const put = (type, v, x, y, z, sc, rot, r, g, b) => { const key = type + "|" + v; let a = per.get(key); if (!a) per.set(key, a = []); a.push(x, y, z, sc, rot, r, g, b); };
    for (const [x, z, tall] of this._surveyed(tile)) {      // the real trees of the place, each as high as it was measured
      const shape = Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 9973) % TREE_VARIANTS, sc = Math.max(0.3, (tall / 1.1 - 0.4) / (HABIT.oak || TALL)[0]), y = w.ground(x, z), t = 0.72 + (Math.abs(x * 7.3 + z * 3.1) % 1) * 0.3;
      put("oak", shape, x, y - 0.1, z, sc, (x * 3.7 + z) % 6.283, t * 1.02, t * 0.76, t * 0.72); trunks.push(x, z, 0.3 * sc, y + tall);
    }
    for (let z = sp / 2; z < NS; z += sp) for (let x = sp / 2; x < NS; x += sp) {
      const px = x + (R() - 0.5) * sp * 0.9, pz = z + (R() - 0.5) * sp * 0.9, pick = R(), sc = 0.7 + R() * 0.7, rot = R() * 6.283, tint = 0.8 + R() * 0.4;
      const i = Math.min(N - 1, Math.max(0, Math.round(px))), j = Math.min(N - 1, Math.max(0, Math.round(pz))), o = (j * N + i) * 3;
      const veg = tile.s[o + 2] / 255, cls = tile.s[o];
      if (R() > veg * 1.15 || cls === BED || cls === MUD || cls === SAND && !dry) continue;
      if (w.feats.length && Math.abs(w.rockAtFeats(x0 + px, z0 + pz)) > 0.22) continue;      // nothing grows out of the rock of an obstacle
      const h = tile.h[j * N + i], sl = Math.abs(tile.h[j * N + Math.min(i + 1, N - 1)] - h) + Math.abs(tile.h[Math.min(j + 1, N - 1) * N + i] - h);
      if (sl > 0.8) continue;
      let acc = 0, k = 0; for (; k < this.mix.length - 1; k++) { acc += this.mix[k][1]; if (pick < acc) break; }
      if (this._onLine(x0 + px, z0 + pz, this.mix[k][2] ? CLEAR + this.mix[k][2] * sc : CLEAR_LOW)) continue;
      const m = this.mix[k], warm = 0.94 + ((px * 7.3 + pz * 3.1) % 1) * 0.12;
      // Keep at most three batches per species. Rotate the selection across
      // tiles without consuming any draws from the placement RNG.
      const v = (i + j * 3) % 3;
      const offset = Math.abs(tile.tx * 31 + tile.tz * 17);
      const shape = SMALL[m[0]] ? (dry ? offset : v % 2 + offset) % 3 : ((m[0] === "snag" ? 0 : v) + offset) % TREE_VARIANTS;
      put(m[0], shape, x0 + px, h - 0.08, z0 + pz, sc * m[3], rot, tint * warm, tint, tint * (2 - warm) * 0.96);
      const wetFloor=canopy && ["canopy","kapok","cecropia","acai"].includes(m[0]);
      if (canopy && (wetFloor || ["oak","aspen","birch","fir","pine","spruce","scots"].includes(m[0]))) {
        const X=x0+px, Z=z0+pz, broad=m[0]==="oak", light=m[0]==="birch", gold=m[0]==="aspen";
        const radius=Math.min(3.7,(wetFloor?3.12:broad?2.75:gold||light?1.27:1.93)*sc);
        const key=CELL(X,Z);
        if(!canopy.has(key)) canopy.set(key,[]);
        canopy.get(key).push([X,Z,radius]);
        // what it has dropped: a patch round the foot with a few roots, and leaves or needles lying about under the crown.
        // The needles' tint also picks their picture (js/plants-high.js): its red stays under .19 for evergreens only.
        const seed=rnd((tile.tx*65537) ^ (tile.tz*31469) ^ (i*131+j*977)), fall=wetFloor?[.223,.161,.103]:gold?[.62,.36,.05]:broad||light?[.29,.235,.14]:[.18,.105,.05];
        if(cls!==SNOW && cls!==ICE && sl<.43) for(let k=0;k<(wetFloor?10:light?5:broad?12:9);k++) {
          const a=seed()*6.283, d=k?radius*(.09+.95*Math.sqrt(seed())):0, lx=X+Math.cos(a)*d, lz=Z+Math.sin(a)*d, size=k?.58+.76*seed():.95+.25*seed(), t=.75+.5*seed();
          if(this._onLine(lx,lz,1.32+size*1.18)) continue;
          const y=w.ground(lx,lz), slope=grade(lx,lz), yaw=seed()*6.283;
          // Check the actual rotated patch. On a hummock shrink the drift
          // instead of letting the far edge float or losing the whole patch.
          const ux=Math.cos(yaw), uz=-Math.sin(yaw);
          let span=size;
          for(let attempt=0;attempt<2;attempt++,span*=.62) {
            let off=0;
            for(let q=0;q<8;q++) {
              const u=.8*span*Math.cos(q*Math.PI/4), v=.85*span*Math.sin(q*Math.PI/4);
              const dx=ux*u-uz*v, dz=uz*u+ux*v;
              off=Math.max(off,Math.abs(w.ground(lx+dx,lz+dz)-y-dx*slope[0]-dz*slope[1]));
              if(off>.045) break;
            }
            if(off>.045) continue;
            put("litter",wetFloor?2:k?1:0,lx,y+.055*(1-span),lz,span,yaw,
              Math.min(fall[0]*t,wetFloor||gold||broad||light?9:.185),fall[1]*t,fall[2]*t);
            break;
          }
        }
      }
      if (m[2]) trunks.push(x0 + px, z0 + pz, m[2] * sc, h + ((HABIT[m[0]] || TALL)[0] * 1.1 + 0.4) * sc * m[3]);      // where it stands, how thick, and how high its top is: a rig flying over it goes over it
    }
    if (this.bare) return this._addBare(tile, per, trunks, x0 + NS / 2, z0 + NS / 2);
    // In closed hardwood forest most tiles used to have no stone batches.
    // Keep just one there, rotating the four silhouettes between tiles.
    const parity = Math.abs(tile.tx + tile.tz) % 2;
    const stoneVariant = w.meta.biome === "forest"
      ? () => Math.abs(tile.tx * 3 + tile.tz) % 4
      : i => i % 2 + 2 * parity;
    // ground cover between them, kept off the driven line
    const cs = 2.6 / Math.sqrt(this.q), G = this.grass, K = this.rock, woods = w.meta.city || (w.meta.paved && w.meta.paved.street) ? null : WOODS[w.meta.biome], barren = w.meta.biome === "polar";
    for (let z = cs / 2; z < NS; z += cs) for (let x = cs / 2; x < NS; x += cs) {
      const px = x + (R() - 0.5) * cs, pz = z + (R() - 0.5) * cs, a = R(), b = R(), sc = 0.7 + R() * 0.8, rot = R() * 6.283;
      const i = Math.min(N - 1, Math.max(0, Math.round(px))), j = Math.min(N - 1, Math.max(0, Math.round(pz))), o = (j * N + i) * 3, cls = tile.s[o], cv = barren ? BARREN[cls] : woods && woods[cls] || COVER[cls];
      if (this.trailDetail && cls !== SNOW && cls !== MUD && cls !== ICE) {
        const k = j*N+i, H = tile.h, rim = tile.s[o+1], X = x0+px, Z = z0+pz;
        const hollow = i && j && i<N-1 && j<N-1 ? H[k-N]+H[k+N]+H[k-1]+H[k+1]-4*H[k] : 0;
        const fan = cls === BED || hollow > .32 || cls === GRAVEL || (rim > 12 && rim < 180);
        const drift = Math.sin(X*.49+Z*.27)+Math.cos(Z*.77-X*.28);
        if (a < (fan ? .44 : cls === ROCK ? .15 : .023) * (1 + drift*.49) && !this._onLine(X,Z,1.32)) {
          const size = (.058 + .21*b*b) * (rim > 12 ? .48 : cls === BED ? 1.18 : 1);
          const t = .72 + .48*sc;
          put("stone", stoneVariant(i), X, w.ground(X,Z)-size*.045, Z, size, rot, K[0]*t,K[1]*t,K[2]*t);
          continue;
        }
      }
      if (w.meta.city && cls === SAND || cls === GRASS && mownPark(w.meta)) continue;      // a town beach is raked, and a royal park mown
      if (w.meta.look === "airfield" && tile.s[o + 2] < 40) continue;      // mown: nothing stands over the blades outside the woods
      if (a > cv[0] * (w.meta.dunes ? tile.s[o + 2] / 255 * 2 : 1) || tile.s[o + 1] > 50 || this.onTrail.has(Math.floor((x0 + px) / 3) * 100003 + Math.floor((z0 + pz) / 3))) continue;
      if (w.feats.length && Math.abs(w.rockAtFeats(x0 + px, z0 + pz)) > 0.14) continue;      // grass stops where the bare rock starts
      const type = cv[3] && b > 0.965 ? cv[3] : cv[b < 0.7 ? 1 : 2], h = tile.h[j * N + i];
      if(canopy && (type==="tuft" || type==="clump")) {
        const X=x0+px, Z=z0+pz;
        let shade=0;
        for(let dx=-4;dx<=4;dx+=4) for(let dz=-4;dz<=4;dz+=4) {
          const group=canopy.get(CELL(X+dx,Z+dz));
          if(group) for(const [tx,tz,radius] of group)
            shade=Math.max(shade,1-Math.hypot(tx-X,tz-Z)/radius);
        }
        if(shade>0 && b<Math.min(.97,shade*1.65)) continue;
      }
      if (type === "log") { const t = 0.7 + a * 0.6; put("log", 0, x0 + px, h - 0.03, z0 + pz, 0.8 + sc * 0.4, rot, t, t * 0.97, t * 0.92); }
      else if (type === "fern") { const t = 0.7 + b * 0.5; put("fern", i % 2, x0 + px, h - 0.02, z0 + pz, 0.6 + sc * 0.4, rot, 0.085 * t, 0.19 * t, 0.055 * t); }
      else if (type === "stone") { const t = 0.75 + b * 0.5; put("stone", this.trailDetail ? stoneVariant(i) : i%3, x0 + px, this.trailDetail ? w.ground(x0+px,z0+pz)-.015 : h - 0.02, z0 + pz, (0.1 + sc * sc * 0.14), rot, K[0] * t, K[1] * t, K[2] * t); }
      else { const t = (0.75 + b * 0.5) * (type === "clump" ? (cls === GRASS ? 1.35 : 0.8) : 1), dryK = cls === GRASS ? b * 0.5 : type === "clump" ? 0.55 : 0.9, wet = type === "reed" ? 0.7 : 1; put(type, type === "clump" ? i % 2 : i % 3, x0 + px, h - 0.03, z0 + pz, sc * (cls === GRASS ? 1.15 : 0.9), rot, (G[0] + (0.45 - G[0]) * dryK * 0.6) * t * wet, (G[1] + (0.34 - G[1]) * dryK * 0.5) * t, (G[2] + (0.1 - G[2]) * dryK * 0.4) * t * wet); }
    }
    const meshes = [], pairs = [], cover = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const [key, arr] of per) {
      const [type, v] = key.split("|"), floorPatch = type === "litter", low = floorPatch || type === "tuft" || type === "reed" || type === "stone" || type === "fern" || type === "clump" || type === "log";
      // two versions of everything that stands up: full shape near the rig, a cheap one far off
      const pair = low ? null : { n: arr.length / 8, xz: new Float32Array(arr.length / 4) };
      if (pair) { for (let i = 0; i < arr.length; i += 8) { pair.xz[i / 4] = arr[i]; pair.xz[i / 4 + 1] = arr[i + 2]; } pairs.push(pair); }
      for (const lod of low ? [0] : [0, 1]) {
        const im = new THREE.InstancedMesh(this._geo(type, +v, lod), low && !floorPatch && !FLAT[type] ? this.matLow : this.mat, arr.length / 8);
        for (let i = 0; i < arr.length; i += 8) {
          p.set(arr[i], arr[i + 1], arr[i + 2]); q.setFromAxisAngle(Y, arr[i + 4]); s.set(arr[i + 3], arr[i + 3] * (low ? 1 : 0.85 + ((i * 0.37) % 1) * 0.3), arr[i + 3]);
          m4.compose(p, q, s);
          if (floorPatch || (this.trailDetail && type === "stone")) {
            const gx = w.ground(p.x+.5,p.z)-w.ground(p.x-.5,p.z), gz = w.ground(p.x,p.z+.5)-w.ground(p.x,p.z-.5);
            const e = m4.elements;
            e[1] = gx*e[0]+gz*e[2]; e[9] = gx*e[8]+gz*e[10];
          }
          im.setMatrixAt(i / 8, m4); c.setRGB(arr[i + 5], arr[i + 6], arr[i + 7]); im.setColorAt(i / 8, c);
        }
        if (!low && !lod) im.customDepthMaterial = this.depth; im.castShadow = !floorPatch && !SMALL[type] && (!lod || this.all); im.receiveShadow = this.all; if (this.all && lod && !low) { im.customDepthMaterial = this.depth; im.onBeforeShadow = shadowNone; im.onAfterShadow = shadowAll; } im.userData.kind = low ? 2 : lod; im.visible = false;
        // only drawn when some of it is in view (and only into the shadow picture when it is near enough to cast there): the ball round all of its plants, with room for the wind
        im.computeBoundingSphere(); im.boundingSphere.radius += 1.5;
        im.userData.type = type; if (pair) { if (lod) pair.far = im; else { pair.full = im; pair.m = im.instanceMatrix.array.slice(); pair.c = im.instanceColor.array.slice(); im.onBeforeShadow = this.all ? shadowFewNear : this.lite ? shadowFewThin : shadowFew; im.onAfterShadow = shadowAll; } } else cover.push(im);
        this.scene.add(im); meshes.push(im);
      }
    }
    // Past the reach of the full shapes a square's trees are drawn kind by kind, not shape by shape: one mesh for all its
    // oaks in the first oak's cheap shape, and so on, which is a third of the draw calls for the same trees.
    const kinds = new Map(), dist = [];
    for (const p of pairs) { const t = p.far.userData.type; let a = kinds.get(t); if (!a) kinds.set(t, a = []); a.push(p); }
    for (const [type, list] of kinds) {
      const n = list.reduce((a, p) => a + p.n, 0), im = new THREE.InstancedMesh(list[0].far.geometry, this.mat, n); let o = 0;
      for (const p of list) {
        const matrices = im.instanceMatrix.array;
        matrices.set(p.m, o * 16);
        // Once the whole tile is distant it shares one silhouette. Preserve
        // the original height and spread even when its seed changes.
        if (!SMALL[type] && p.far.geometry !== im.geometry) {
          const a = extent(p.far.geometry), b = extent(im.geometry);
          const width = a.width / b.width, height = a.height / b.height;
          for (let i = o*16; i < (o+p.n)*16; i += 16) {
            matrices[i] *= width; matrices[i+2] *= width; matrices[i+5] *= height;
            matrices[i+8] *= width; matrices[i+10] *= width;
          }
        }
        im.instanceColor || im.setColorAt(0, c);
        im.instanceColor.array.set(p.c, o * 3);
        o += p.n;
      }
      im.receiveShadow = this.all; if (this.all && !SMALL[type]) { im.castShadow = true; im.customDepthMaterial = this.depth; im.onBeforeShadow = shadowNone; im.onAfterShadow = shadowAll; } im.visible = false; im.userData.kind = 3; im.computeBoundingSphere(); im.boundingSphere.radius += 1.5;
      this.scene.add(im); meshes.push(im); dist.push(im);
    }
    // On trail tiles each placement lives entirely in the instance buffer.
    // Neither the wind shader nor the LOD sort moves the batch. Avoid
    // recomposing hundreds of identity transforms every frame.
    if (this.trailDetail) for (const batch of meshes) batch.matrixAutoUpdate = false;
    meshes.dist = dist;
    meshes.cx = x0 + NS / 2; meshes.cz = z0 + NS / 2; meshes.pairs = pairs; meshes.cover = cover; meshes.sx = meshes.sz = Infinity; meshes.out = null;
    this.tiles.set(tile, meshes); this.world.trees.set(tile, trunks); if (this.world.ruin) this.world.ruin.replant(tile, trunks);
  }
  // One mesh for everything that grows on the square: each plant's few faces written out where it stands (a draw call
  // a square, where a mesh for each kind was five or six).
  _addBare(tile, per, trunks, cx, cz) {
    let total = 0; const list = [];
    for (const [key, arr] of per) { const type = key.split("|")[0], geo = this.geo[type + "B"] || (this.geo[type + "B"] = barePlant(type, this._geo(type, 0, true)).toNonIndexed()); list.push([geo, arr]); total += geo.attributes.position.count * arr.length / 8; }
    const meshes = [];
    if (total) {
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), stand = []; let o = 0;
      for (const [geo, arr] of list) {
        const P = geo.attributes.position.array, N = geo.attributes.normal.array, C = geo.attributes.color.array, n = P.length;
        for (let i = 0; i < arr.length; i += 8) {
          stand.push(arr[i], arr[i + 2], o / 3, (o + n) / 3);      // (where each plant's corners are, so that one of them can be felled)
          const sc = arr[i + 3], sy = sc * (0.85 + ((i * 0.37) % 1) * 0.3), cs = Math.cos(arr[i + 4]), sn = Math.sin(arr[i + 4]);
          for (let v = 0; v < n; v += 3, o += 3) {
            const x = P[v] * sc, z = P[v + 2] * sc, nx = N[v] / sc, ny = N[v + 1] / sy, nz = N[v + 2] / sc, l = Math.hypot(nx, ny, nz) || 1;
            pos[o] = arr[i] + x * cs + z * sn; pos[o + 1] = arr[i + 1] + P[v + 1] * sy; pos[o + 2] = arr[i + 2] - x * sn + z * cs;
            nor[o] = (nx * cs + nz * sn) / l; nor[o + 1] = ny / l; nor[o + 2] = (-nx * sn + nz * cs) / l;
            col[o] = C[v] * arr[i + 5]; col[o + 1] = C[v + 1] * arr[i + 6]; col[o + 2] = C[v + 2] * arr[i + 7];
          }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.matBare); mesh.castShadow = mesh.receiveShadow = false; mesh.userData.stand = stand; mesh.dispose = () => g.dispose(); this.scene.add(mesh); meshes.push(mesh);
    }
    meshes.cx = cx; meshes.cz = cz; meshes.pairs = []; meshes.cover = []; meshes.dist = [];
    this.tiles.set(tile, meshes); this.world.trees.set(tile, trunks); if (this.world.ruin) this.world.ruin.replant(tile, trunks);
  }
  // Takes the tree at (x, z) out of its square, and gives what js/ruin.js needs to draw it falling: an empty list if nothing is drawn there.
  fell(tile, x, z) {
    const m = this.tiles.get(tile), out = []; if (!m) return out; const at = (a, i) => Math.abs(a[i + 12] - x) < 0.05 && Math.abs(a[i + 14] - z) < 0.05 && a[i + 5];
    const wipe = im => { const a = im.instanceMatrix.array; let hit = false; for (let i = 0; i < a.length; i += 16) if (at(a, i)) { for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) a[i + k] = 0; hit = true; } if (hit) im.instanceMatrix.needsUpdate = true; };
    for (const p of m.pairs) for (let i = 0; i < p.m.length; i += 16) if (at(p.m, i)) { out.push({ geo: p.full.geometry, mat: this.mat, depth: p.full.customDepthMaterial, cast: true, M: new THREE.Matrix4().fromArray(p.m, i), c: p.c.slice(i / 16 * 3, i / 16 * 3 + 3) }); for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) p.m[i + k] = 0; wipe(p.full); wipe(p.far); }
    if (out.length) for (const im of m.dist) wipe(im);
    for (const im of m) { const L = im.userData.stand; if (!L) continue; for (let i = 0; i < L.length; i += 4) if (Math.abs(L[i] - x) < 0.05 && Math.abs(L[i + 1] - z) < 0.05 && L[i + 3] > L[i + 2]) {
      const A = im.geometry.attributes, g = new THREE.BufferGeometry(), a = L[i + 2] * 3, b = L[i + 3] * 3; for (const k of ["position", "normal", "color"]) g.setAttribute(k, new THREE.BufferAttribute(A[k].array.slice(a, b), 3)); const mesh = new THREE.Mesh(g, this.matBare); mesh.userData.mine = true; out.push({ mesh, cast: false }); A.position.array.fill(0, a, b); A.position.needsUpdate = true; L[i + 3] = L[i + 2]; } }
    return out;
  }
  // Small plants and stones within r metres of (x, z) where the ground has been dug or buried are gone.
  cleared(works, x, z, r) {
    for (const M of this.tiles.values()) { if (Math.abs(M.cx - x) > 64 + r || Math.abs(M.cz - z) > 64 + r) continue;
      for (const im of M.cover) { const a = im.instanceMatrix.array; let hit = false; for (let i = 0; i < a.length; i += 16) { const px = a[i + 12], pz = a[i + 14]; if (a[i + 5] && Math.abs(px - x) < r && Math.abs(pz - z) < r && Math.abs(works.at(px, pz)) > 0.06) { for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) a[i + k] = 0; hit = true; } } if (hit) im.instanceMatrix.needsUpdate = true; } }
  }
  // Wind in the leaves, ground cover only drawn near the rig, and each tree in its full shape or its cheap one by how far
  // it is from the rig (not by which 128 m square it stands in). A square's trees of one kind are two meshes, full and
  // cheap; each draws the front of its list, so the lists are put in order of distance (nearest first for the full
  // shapes, farthest first for the cheap ones) every few metres the rig moves, a couple of squares a frame.
  update(dt, x, z) {
    if (this.bare) return;
    if (!still) this.time.value += dt;
    if (this.replant) this._replant();
    const R = this.plants ? 85 * (this.boost || 1) : FULL_TREE * (this.lite ? 0.75 : this.q) * (this.boost || 1), reach = this._reach(), far = Math.max(R, reach), half = this.world.NS * 0.7072;
    let a = null, b = null;
    for (const m of this.tiles.values()) {
      const d = Math.hypot(m.cx - x, m.cz - z);
      for (const im of m.cover) im.visible = d < 115;
      if (d - half > far + RESORT) { if (!m.out) { m.out = true; m.sx = Infinity; for (const p of m.pairs) p.full.visible = p.far.visible = false; for (const im of m.dist) im.visible = true; } continue; }
      m.moved = Math.hypot(x - m.sx, z - m.sz); if (m.moved < RESORT) continue;
      if (!a || m.moved > a.moved) { b = a; a = m; } else if (!b || m.moved > b.moved) b = m;
    }
    if (a) this._order(a, x, z, R, reach); if (b) this._order(b, x, z, R, reach);
  }
  // How far from the rig a tree can stand and still be inside the box the sun's shadow picture is drawn from.
  _reach() {
    if (this._sun === undefined) this._sun = this.scene.children.find(o => o.isDirectionalLight) || null;
    const L = this._sun; if (!L || !L.castShadow) return 0;
    const c = L.shadow.camera, dx = L.position.x - L.target.position.x, dy = L.position.y - L.target.position.y, dz = L.position.z - L.target.position.z;
    return Math.hypot(c.right, c.top) / Math.max(0.2, dy / (Math.hypot(dx, dy, dz) || 1)) + 12;
  }
  _order(m, x, z, R, reach) {
    m.sx = x; m.sz = z; if (m.out !== false) { m.out = false; for (const im of m.dist) im.visible = false; }
    for (const p of m.pairs) {
      const n = p.n, d = p.d || (p.d = new Float32Array(n)), o = p.o || (p.o = Array.from({ length: n }, (_, i) => i)); let k = 0, sh = 0;
      for (let i = 0; i < n; i++) { const e = Math.hypot(p.xz[i * 2] - x, p.xz[i * 2 + 1] - z); d[i] = e; if (e < R) { k++; if (e < reach) sh++; } }
      p.full.visible = k > 0; p.full.count = k; p.full.userData.sh = sh; p.far.visible = k < n; p.far.count = n - k;
      if (k === 0 || (k === n && (sh === 0 || sh === n))) continue;      // all one shape, and all or none of them in the shadow picture: the order does not matter
      o.sort((i, j) => d[i] - d[j]);
      const fm = p.full.instanceMatrix.array, fc = p.full.instanceColor.array, gm = p.far.instanceMatrix.array, gc = p.far.instanceColor.array;
      for (let r = 0; r < n; r++) {
        const i = o[r], q = n - 1 - r;
        for (let e = 0; e < 16; e++) fm[r * 16 + e] = gm[q * 16 + e] = p.m[i * 16 + e];
        for (let e = 0; e < 3; e++) fc[r * 3 + e] = gc[q * 3 + e] = p.c[i * 3 + e];
      }
      p.full.instanceMatrix.needsUpdate = p.full.instanceColor.needsUpdate = p.far.instanceMatrix.needsUpdate = p.far.instanceColor.needsUpdate = true;
    }
  }
  remove(tile) { const m = this.tiles.get(tile); if (m) for (const im of m) { this.scene.remove(im); im.dispose(); } this.tiles.delete(tile); this.world.trees.delete(tile); }
  dispose() { this.gone = true; for (const t of [...this.tiles.keys()]) this.remove(t); for (const k in this.geo) this.geo[k].dispose(); this.mat.dispose(); this.matLow.dispose(); this.depth.dispose(); if (this.matBare) this.matBare.dispose(); }
}

// ---------------------------------------------------------------- rocks
// The rocks of the rock gardens. Each one is the shape the physics drives over (world.rockAt), sheared to sit on the slope.
// Stone you can read: grain, joints, bedding on the faces, dark streaks down the steep sides and whatever grows on top.
const ROCK_TOP = { boreal: [[0.13, 0.19, 0.07], 0.7], jungle: [[0.08, 0.16, 0.05], 0.7], forest: [[0.1, 0.17, 0.05], 0.6], pine: [[0.12, 0.17, 0.06], 0.45], sierra: [[0.3, 0.33, 0.24], 0.4], alpine: [[0.32, 0.34, 0.27], 0.4], prairie: [[0.16, 0.2, 0.08], 0.35], desert: [[0.1, 0.07, 0.05], 0.25], slickrock: [[0.1, 0.06, 0.05], 0.22], polar: [[0.78, 0.82, 0.9], 0.55] };
function stoneLook(m, tex, biome, band) {
  const top = ROCK_TOP[biome] || ROCK_TOP.forest;
  m.onBeforeCompile = sh => {
    sh.uniforms.uDetail = { value: tex }; shadeUniforms(sh.uniforms); sh.uniforms.uSnowfall = SNOWFALL; sh.uniforms.uTop = { value: new THREE.Vector4(top[0][0], top[0][1], top[0][2], top[1]) }; sh.uniforms.uBand = { value: band };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n{ vec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nvWp = (modelMatrix * w).xyz; }");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;\n" + SHADE_GLSL + "uniform float uSnowfall;\nuniform vec4 uTop;\nuniform float uBand;\nvarying vec3 vWp;")
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec3 fn = normalize(cross(dFdx(vWp), dFdy(vWp))); fn *= sign(dot(fn, cameraPosition - vWp)); vec3 aw = abs(fn);
        vec2 uv = aw.y > 0.6 ? vWp.xz : (aw.x > aw.z ? vWp.zy : vWp.xy);
        vec4 r1 = texture2D(uDetail, uv * 0.57), r2 = texture2D(uDetail, uv * 0.093 + 0.3);
        float side = 1.0 - smoothstep(0.35, 0.8, aw.y);
        float strata = 0.8 + 0.4 * texture2D(uDetail, vec2(vWp.y * 0.83 + r2.g * 0.4, vWp.y * 0.11)).g;
        vec3 c = diffuseColor.rgb * (0.8 + 0.4 * r1.r) * (0.6 + 0.4 * r1.b) * (0.78 + 0.22 * r2.b) * mix(1.0, strata, side * (0.35 + uBand));
        c *= mix(1.0, 0.66, side * smoothstep(0.5, 0.72, texture2D(uDetail, vec2(uv.x * 0.21, uv.y * 0.027)).g));
        c = mix(c, uTop.rgb * (0.7 + 0.6 * r1.r), smoothstep(0.5, 0.9, fn.y) * smoothstep(0.42, 0.62, r2.g) * uTop.a);
        #ifdef RH_GARDEN
        vec2 planes = vec2(dot(vWp,vec3(.66,.27,-.39)),dot(vWp,vec3(.23,-.53,.78)));
        vec2 joints = abs(fract(planes + .18*r2.g + .024*r1.r)-.5);
        float seam = min(joints.x,joints.y+.007);
        c *= .83+.34*r1.g;
        c *= 1.0 - .58*(1.0-smoothstep(.003,.022,seam))*smoothstep(.31,.62,r2.r);
        c = mix(c,uTop.rgb, uTop.a * smoothstep(.57,.68,r1.g*.45+r2.g*.55) * .82);
        #endif
        c = mix(c, vec3(0.8, 0.84, 0.9), uSnowfall * smoothstep(0.45, 0.8, fn.y) * 0.92);
        diffuseColor.rgb = c * rhShade(vWp.xz);
      }`);
  };
  return m;
}
// Thick grass and undergrowth round the rig (not on Low): thousands of clumps on a grid fixed to the ground, so a
// clump stays where it is as the rig moves, drawn only within reach of the rig and shrinking to nothing toward the edge of
// that reach, so none is seen to appear. Grass grows on grass, thinner grass and ferns on a woodland floor, nothing on the
// driven line, on rock, sand or road, or under water. One mesh, one draw call; looks only (a tyre does not feel it).
const GRASS_REACH = 26, GRASS_STEP = 0.62, GRASS_MAX = 6500;
// On High, in the scanned grass (js/plants-high.js): farther out, closer together, three clumps and two ferns by turns, and
// worked out a few rows a frame, so that no frame has the whole field to do.
const MEADOW = { reach: 46, step: 0.46, max: 30000, rows: 26 };
export class Grass {
  constructor(scene, world, forest, view) {
    this.scene = scene; this.world = world; this.view = view; this.cx = Infinity; this.cz = Infinity; this.forest = forest;
    this.cut = world.meta.paved && world.meta.paved.speedway ? world.meta.look === "airfield" ? 0 : 0.5 : mownPark(world.meta) ? 0 : 1;      // the grass beside a race track is kept mown
    this.reach = GRASS_REACH; this.step = GRASS_STEP; this.max = GRASS_MAX; this.rows = Infinity;
    const R = rnd(977), parts = [];
    for (let i = 0; i < 2; i++) parts.push(upright(0.95, 0.62, i * 1.571 + R() * 0.5, 5, "#ffffff", 31 + i));
    const fern = []; for (let i = 0; i < 3; i++) fern.push(bough(0.03, i * 2.094 + R() * 0.6, 0.8, 0.34, -0.85, "#ffffff", 77 + i, 4, -0.2));
    const woods = WOODS[world.meta.biome];
    this.under = world.meta.city || (world.meta.paved && world.meta.paved.street) ? 0 : woods ? 0.3 : 0;      // how thickly a woodland floor is grown over
    this.col = forest.grass; const pal = PALETTES[world.meta.look || world.meta.biome] || PALETTES.forest; this.veg = pal.veg || this.col;
    this.kinds = [this._mesh(merge(parts)), this._mesh(merge(fern))];      // clumps of grass, then the ferns
    this.grassKinds = 1; this.kinds[1].im.visible = this.under > 0;
  }
  _mesh(geo, size = 1) {
    const im = new THREE.InstancedMesh(geo, this.forest.matLow, this.max); im.count = 0; im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(im);
    return { im, n: 0, size };
  }
  _scanned(plants) {
    for (const k of this.kinds) { this.scene.remove(k.im); k.im.geometry.dispose(); k.im.dispose(); }
    // The palette already accounts for the local grass colour. Reserve
    // most of the dry tips for open country, away from the ferns.
    this.dryTips = ({ forest: .20, pine: .36, sierra: .48, alpine: .32 })[this.world.meta.biome] ?? .85;
    Object.assign(this, MEADOW); this.high = true; if (!this.cut) this.cut = 0.16;      // (an airfield's turf: too short to draw but on High)
    this.under *= 2; this.meadow = !!(this.view && this.view.pal.direct); this.cx = Infinity; this.job = null;
    this.kinds = [this._mesh(plants.geo("tuft", 0), 1), this._mesh(plants.geo("clump", 1), 0.8), this._mesh(plants.geo("tuft", 2), 1.1), this._mesh(plants.groundShape("fern", 0), 0.95), this._mesh(plants.groundShape("fern", 1), 0.8)];
    this.grassKinds = 3; for (const k of this.kinds) { k.M = new Float32Array(this.max * 16); k.C = new Float32Array(this.max * 3); }
  }
  update(x, z) {
    if (this.forest.plants && !this.high) this._scanned(this.forest.plants);
    if (this.high && this.far && this.far !== this.reach && !this.job) { this.reach = this.far; this.cx = Infinity; }      // (js/pace.js: more of it on a computer with room)
    if (!this.job) {
      if (Math.hypot(x - this.cx, z - this.cz) < 2.5) return;
      const S = this.step, r = this.reach; this.cx = x; this.cz = z; for (const k of this.kinds) k.n = 0;
      this.job = { x, z, i0: Math.floor((x - r) / S), i1: Math.ceil((x + r) / S), j: Math.floor((z - r) / S), j1: Math.ceil((z + r) / S) };
    }
    const J = this.job; for (let r = 0; r < this.rows && J.j <= J.j1; r++, J.j++) this._row(J, J.j);
    if (J.j <= J.j1) return;
    this.job = null;
    for (const k of this.kinds) {
      if (k.M) { k.im.instanceMatrix.array.set(k.M.subarray(0, k.n * 16)); k.im.instanceColor.array.set(k.C.subarray(0, k.n * 3)); }
      k.im.count = k.n; k.im.instanceMatrix.needsUpdate = true; k.im.instanceColor.needsUpdate = true;
    }
  }
  // A mountain road's ground wears the satellite picture: grass grows on what is marked as rock wherever that picture is green.
  _green(x, z) { const v = this.view, t = v._tint; return v._sat(x, z) && t[1] > t[0] * 1.06 && t[1] > t[2] * 1.15; }
  _row(J, j) {
    const w = this.world, S = this.step, REACH = this.reach, { x, z } = J;
    for (let i = J.i0; i <= J.i1; i++) {
      let h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; h -= Math.floor(h);
      let h2 = Math.sin(i * 269.5 + j * 183.3) * 24634.6345; h2 -= Math.floor(h2);
      const px = (i + h) * S, pz = (j + h2) * S, d = Math.hypot(px - x, pz - z); if (d > REACH) continue;
      // past 40 m fewer clumps, each larger: which of them go is settled by place, so none jumps about as the rig moves
      const thin = this.high && d > 40 ? Math.pow(40 / d, 1.6) : 1; if (thin < 1) { let q = Math.sin(i * 41.3 + j * 97.7) * 9631.17; q -= Math.floor(q); if (q > thin) continue; }
      if (!w.nearTile(px, pz)) continue;
      const cls = w.surface(px, pz), grass = cls === GRASS || (this.meadow && cls === ROCK && this._green(px, pz)); if (!grass && !(cls === DIRT && this.under > 0)) continue;
      let h3 = Math.sin(i * 12.9898 + j * 78.233) * 13758.5453; h3 -= Math.floor(h3);
      if (h3 > (grass ? 0.9 : this.under)) continue;
      if (w.tread(px, pz) > 0.12 || w.works && Math.abs(w.works.at(px, pz)) > 0.05) continue;
      const y = w.ground(px, pz); if (w.waterDepth(px, pz, y) > 0) continue;
      const fade = Math.min(1, (REACH - d) / 8), sc = (0.6 + h * 0.75) * fade * this.cut * (thin < 1 ? Math.min(1.45, 1 / Math.sqrt(thin)) : 1); if (sc < 0.05) continue;
      // Group undergrowth in drifts. Keep the same cell, density limit and tread exclusions.
      let drift = 0;
      if (this.high && this.view.trailDetail) {
        const bend = Math.sin(px * .18 - pz * .143);
        drift = .46 * Math.sin(px * .57 + pz * .31 + 1.6 * bend)
              + .38 * Math.sin(pz * .83 - px * .27 - bend) + .16 * bend;
      }
      const fernHere = !grass && h2 < (this.high ? 0.16 + .135 * drift : 0.45), G = this.grassKinds, K = this.kinds[fernHere ? G + (i & 1) % (this.kinds.length - G) : (Math.imul(i, 7) + Math.imul(j, 13) >>> 0) % G];
      if (K.n >= this.max) continue;
      const yaw = h3 * 40, k = 0.8 + h2 * 0.45, A = K.M || K.im.instanceMatrix.array, C = K.C || K.im.instanceColor.array, o = K.n * 16;
      const s = fernHere ? (this.high ? K.size : 1.3) : this.high ? K.size : 1, c = Math.cos(yaw) * sc, sn = Math.sin(yaw) * sc, up = fernHere ? sc * s : sc * (0.8 + h3 * 0.7) * s;
      A[o] = c * s; A[o + 1] = 0; A[o + 2] = -sn * s; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = up; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = sn * s; A[o + 9] = 0; A[o + 10] = c * s; A[o + 11] = 0; A[o + 12] = px; A[o + 13] = y - (fernHere ? 0.02 : 0.03); A[o + 14] = pz; A[o + 15] = 1;
      if (drift) {
        const growth = 1 + drift * .32;
        A[o + 5] *= growth;
        if (fernHere) {
          const spread = .86 + .24 * drift;
          A[o] *= spread; A[o + 2] *= spread; A[o + 8] *= spread; A[o + 10] *= spread;
        }
      }
      const own = this.meadow && this.view._sat(px, pz) ? this.view._tint : null;      // and is as green as the picture is there
      const col = own ? [own[0] * 1.1, own[1] * 1.1, own[2] * 0.8] : fernHere ? this.veg : this.col, b = fernHere ? k * 1.5 : k; C[K.n * 3] = col[0] * b; C[K.n * 3 + 1] = col[1] * b; C[K.n * 3 + 2] = col[2] * b;
      if (drift) {
        const straw = Math.max(0, .42 - drift) * this.dryTips * (fernHere ? .18 : 1);
        C[K.n * 3] *= 1 + .35 * straw;
        C[K.n * 3 + 1] *= 1 - .16 * straw;
        C[K.n * 3 + 2] *= 1 - .09 * straw;
      }
      K.n++;
    }
  }
  dispose() { for (const k of this.kinds) { this.scene.remove(k.im); k.im.dispose(); k.im.geometry.dispose(); } }
}
// Each profile is a closed circuit of shoulders around the tyre contact patch.
// Stagger the samples on the crown to keep the longest chord short. Split the
// normals at a broken lip only. The skirts continue below the soil on slopes.
function weatheredRock(family, variant) {
  const R = rnd(703 + variant * 179), block = family === "granite", bed = family === "sandstone";
  const stream = family === "cobble", moss = family === "moss";
  const pos = [], col = [], idx = [], n = 20, phase = R() * 6.28, split = 2 + (R() * 5 | 0);
  const vertex = (x, y, z, k, green = 0) => {
    pos.push(x,y,z); col.push(k * (1 - green * .33), k * (1 + green * .16), k * (1 - green * .55));
    return pos.length / 3 - 1;
  };
  vertex(0,1,0,1.32);
  let prev = 0, cap;
  for (let i = 0; i < 8; i++) {
    const start = pos.length / 3, stagger = i < 5 && i % 2;
    for (let j = 0; j < n; j++) {
      const a = (j + .5 * stagger) * Math.PI * 2 / n, x = Math.cos(a), z = Math.sin(a);
      const wave = Math.sin(3*a + phase) + .56*Math.cos(5*a - phase);
      const joint = j === split || j === split + 10;
      const wall = block ? Math.min(1.09, (.87 + .047*Math.sin(phase)) / Math.max(Math.abs(x),Math.abs(z))) - (joint ? .07 : 0)
        : .98 + wave * (stream ? .034 : .066) + .045*Math.cos(2*a+phase);
      let r, y;
      if (i < 5) {
        r = [.18,.34,.48,.61,.72][i];
        // Small chord correction for the convex cap. Stay inside 1.4% of height.
        y = 1 - r ** 2.4 + .007 + .004 * Math.sin(a*2+phase);
      } else {
        r = i === 5 ? .72 + (wall - .72) * (block ? .8 : .54) : wall;
        const tilt = Math.cos(a+phase) * (block ? .13 : .06);
        y = i === 5 ? (block ? .31 : bed ? .24 : .34) + tilt + wave*.046 + (R()-.5)*.065 : i === 6 ? .042 + .045*wave : -.38;
      }
      const shade = (.38 + .87*Math.max(0,y)) * (.91 + .18*R()) * (joint && i >= 4 && !stream ? .55 : 1);
      vertex(r*x,y,r*z,shade,moss && i >= 3 ? Math.max(0, wave*.65) : 0);
    }
    let inner = prev;
    if (i === 6 && (block || bed)) {
      inner = pos.length/3;
      for (let j=0;j<n;j++) {
        const k=(prev+j)*3;
        vertex(pos[k],pos[k+1],pos[k+2],.39 + .63*pos[k+1]);
      }
    }
    for (let j=0;j<n;j++) {
      const c=start+j, d=start+(j+1)%n;
      if (!i) idx.push(0,d,c);
      else {
        const a=inner+(j+(stagger ? 1 : 0))%n, b=inner+(j+(stagger ? 2 : 1))%n;
        idx.push(a,d,c,a,b,d);
      }
    }
    if (i===4) cap=idx.length;
    prev=start;
  }
  // A lee-side fan, never a necklace. These chips stay at the original
  // socket when a loose stone rolls away.
  const foot = pos.length/3;
  for (let j=0;j<13;j++) {
    const a=phase+R()*1.8+(j%3 === 0 ? 3 : 0), d=1+R()*.38, x=d*Math.cos(a), z=d*Math.sin(a);
    const r=.022+.108*R()**2, k=.55+R()*.52, p=vertex(x,r*.87,z,k);
    for(let h=0;h<5;h++) {
      const q=h*1.25664+a;
      vertex(x+r*Math.cos(q),-.28*r,z+.78*r*Math.sin(q),k*.55);
      idx.push(p,p+1+(h+1)%5,p+1+h);
    }
  }
  return {pos,col,idx,foot,cap};
}

export class Rocks {
  constructor(scene, world, tex, view) {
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
    const c = (PALETTES[world.meta.look || world.meta.biome] || PALETTES.forest).cls[ROCK];
    // ledges, slabs, humps and notches: drawn from the same height function the rig drives on
    this.fby = new Map(); this.pending = new Set();
    for (const f of world.feats) { if (f.t === "K") continue;      // (a log: js/jungle.js lays it)
      const k = Math.floor(f.x / world.NS) + "," + Math.floor(f.z / world.NS); let l = this.fby.get(k); if (!l) this.fby.set(k, l = []); l.push(f); }
    if (view.trailDetail) { this.shapes = {}; this.parts = new WeakMap(); }
    this.view = view; this.fmat = view.rockMaterial();
    this.mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(c[0] * 0.7, c[1] * 0.68, c[2] * 0.66), vertexColors: true, roughness: 1, metalness: 0, flatShading: !this.shapes, envMapIntensity: 0.25 });
    if (this.shapes) this.mat.defines.RH_GARDEN = 1;
    if (tex) { const band = (PALETTES[world.meta.look || world.meta.biome] || PALETTES.forest).band; stoneLook(this.mat, tex, world.meta.biome, band); this.mat.color.multiplyScalar(1.25); }
    if (view.full && view.trailDetail && tex) boulderDetail(this.mat, view);
  }
  // On snow and ice (Antarctica) the loose blocks are broken ice: what to multiply the stone's own colour by, or null for stone.
  _ice(tile, i, j) {
    if (this.world.meta.biome !== "polar") return null; const c = tile.s[3 * (j * this.world.NN + i)]; if (c !== SNOW && c !== ICE) return null;
    const m = this.mat.color; return [0.42 / m.r, 0.62 / m.g, 0.74 / m.b];
  }
  // One indexed draw per tile, even where a creek cuts through a granite garden.
  // For a metre-wide tyre patch, a single tangent plane can miss the ground
  // by tens of centimetres. Sample the actual soil beneath each vertex.
  _garden(tile, list) {
    const w = this.world, m = w.meta, pos = [], col = [], idx = [];
    const family = { sierra:"granite", alpine:"granite", desert:"sandstone", slickrock:"sandstone", polar:"granite" }[m.biome] || "moss";
    const g = new THREE.BufferGeometry(), mesh = new THREE.Mesh(g, this.mat);
    for (const r of list) {
      const [x,z] = r.home || r, i = Math.round(x - tile.tx*w.NS), j = Math.round(z - tile.tz*w.NS);
      const kind = tile.s[3*(j*w.NN+i)] === BED ? "cobble" : family;
      const seed = Math.abs(Math.sin(x*13.21+z*2.63)*9317), variant = Math.floor(seed)%8, key = kind + variant;
      const shape = this.shapes[key] ||= weatheredRock(kind,variant), first = pos.length/3;
      const k = .66 + .59*(seed%1), warm = (variant - 3.5)*.035, ice = this._ice(tile, i, j);
      if (ice) for (let o=0;o<shape.col.length;o+=3) { const q = .62 + .38*Math.min(1.2,shape.col[o]); col.push(ice[0]*q*(1+warm*2),ice[1]*q,ice[2]*q); }
      else for (let o=0;o<shape.col.length;o+=3) col.push(shape.col[o]*k*(1+warm),shape.col[o+1]*k,shape.col[o+2]*k*(1-warm));
      for (const b of shape.idx) idx.push(first+b);
      r.im = mesh; r.ii = first; this.parts.set(r,shape);
      this._fit(r,pos,true);
    }
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
    g.setIndex(idx); g.computeVertexNormals();
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; // moved rocks edit vertex positions directly
    this.scene.add(mesh); this.tiles.set(tile,mesh);
  }
  _fit(r, out, grit) {
    const w = this.world, shape = this.parts.get(r), p = shape.pos, m = this._place(r).elements;
    const end = grit ? p.length : shape.foot*3;
    for (let i=0;i<end;i+=3) {
      const x = m[0]*p[i]+m[8]*p[i+2]+r[0], z = m[2]*p[i]+m[10]*p[i+2]+r[1], o = r.ii*3+i;
      out[o]=x; out[o+2]=z;
      out[o+1]=w.ground(x,z)+w.cutAt(x,z)+p[i+1]*(i < shape.foot*3 ? r[3] : Math.min(.75,r[2]));
    }
    // A wide cap can cross a sharp change of grade between metre samples.
    // Split the interpolation error between its corners and the interior.
    // No extra triangles, and no work for the little rolling stones.
    if (r[2] < .9) return;
    const index=shape.idx, base=r.ii*3;
    for (let pass=0;pass<2;pass++) {
      let adjusted=false;
      for (let j=0;j<shape.cap;j+=3) {
        const a=base+3*index[j], b=base+3*index[j+1], c=base+3*index[j+2];
        const x=(out[a]+out[b]+out[c])/3, z=(out[a+2]+out[b+2]+out[c+2])/3;
        const q=((x-r[0])**2+(z-r[1])**2)/(r[2]*r[2]);
        const target=w.ground(x,z)+w.cutAt(x,z)+r[3]*(1-q**1.2);
        const error=target-(out[a+1]+out[b+1]+out[c+1])/3;
        if (Math.abs(error)<.035) continue;
        const dy=Math.max(-.04,Math.min(.04,error*.53));
        out[a+1]+=dy; out[b+1]+=dy; out[c+1]+=dy;
        adjusted=true;
      }
      if (!adjusted) break;
    }
  }
  // One obstacle shape as a mesh, or null while a tile it stands on has not loaded yet.
  _feat(f) {
    const w = this.world, D = f.t === "R" ? 0.17 : 0.25, U0 = f.u0 - 2.5, nu = Math.ceil((f.u1 + 2.5 - U0) / D) + 1;      // a little past each end: the ground mesh is opened up round a cut
    // fine across the trail, coarser out where the shape thins into the ground
    const vs = []; for (let v = -f.vw; v < f.vw; v += Math.abs(v + 0.01) > f.core + 0.5 ? 0.6 : D) vs.push(v); vs.push(f.vw); const nv = vs.length;
    for (const [a, b] of [[f.u0, -f.vw], [f.u0, f.vw], [f.u1, -f.vw], [f.u1, f.vw]]) if (!w.nearTile(f.x + a * f.c - b * f.s, f.z + a * f.s + b * f.c)) return null;
    const pos = new Float32Array(nu * nv * 3), col = new Float32Array(nu * nv * 3), add = new Float32Array(nu * nv), on = new Uint8Array(nu * nv), idx = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = U0 + i * D, v = vs[j], x = f.x + u * f.c - v * f.s, z = f.z + u * f.s + v * f.c, a = w.rockAtFeats(x, z), o = (j * nu + i) * 3;
      // drawn wherever rock stands proud or is cut away, and over the strip beside a cut where the ground mesh has been dropped out of the way
      const live = a > 0.004 || a < -0.004 || w.cutNear(x, z, 2.4) < -0.015; on[j * nu + i] = live ? 1 : 0;
      add[j * nu + i] = a; pos[o] = x; pos[o + 1] = w.ground(x, z) + (live ? a : -0.12); pos[o + 2] = z;
    }
    // coloured as the ground itself, rock underfoot (TerrainView.shadeRock): darker in the hollows and on steep faces,
    // and worn dark along the two lines where everyone's tyres go
    const mat = new Uint8Array(nu * nv * 4), kls = new Uint8Array(nu * nv * 4);
    const hash = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
    const Y = (i, j) => pos[(Math.max(0, Math.min(nv - 1, j)) * nu + Math.max(0, Math.min(nu - 1, i))) * 3 + 1];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i, o = k * 3, a = add[k], v = vs[j];
      const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, nu - 1), j0 = Math.max(j - 1, 0), j1 = Math.min(j + 1, nv - 1);
      const du = (pos[(j * nu + i1) * 3 + 1] - pos[(j * nu + i0) * 3 + 1]) / ((i1 - i0) * D), dv = (pos[(j1 * nu + i) * 3 + 1] - pos[(j0 * nu + i) * 3 + 1]) / (vs[j1] - vs[j0]);
      const ny = 1 / Math.hypot(du, 1, dv);
      const ao = on[k] ? Math.max(0.58, Math.min(1.1, 1 + (pos[o + 1] - (Y(i - 3, j) + Y(i + 3, j) + Y(i, j - 3) + Y(i, j + 3)) / 4) * 1.1)) : 1;
      const track = Math.abs(Math.abs(v) - 0.85), wander = 0.12 * Math.sin((U0 + i * D) * 0.8 + f.x);
      const rub = Math.abs(a) > 0.02 ? Math.max(0, 1 - Math.abs(track + wander) / 0.3) * (0.45 + 0.4 * hash(i * 3.1, j * 0.2)) : 0;
      // Bare rock where the shape stands well proud of the ground, is cut into it, or is steep. Towards its edges the
      // ground it rises out of laps onto it (soil, grass, gravel: whatever is there), along an uneven line, so an
      // outcrop grows out of the trail and has no outline. On slickrock and granite the ground is rock already.
      const px_ = pos[o], pz_ = pos[o + 2], grain = 0.5 + 0.5 * Math.sin(px_ * 0.83 + pz_ * 0.47) * Math.sin(pz_ * 0.71 - px_ * 0.29) + 0.35 * (hash(Math.floor(px_ * 1.7), Math.floor(pz_ * 1.7)) - 0.5);
      if (w.earth) { this.view.shadeEdge(col, mat, kls, k, px_, pz_, ny, ao * (f.t === "R" ? 1 - 0.3 * Math.min(1, Math.max(0, -a)) : 1), 0, 0); continue; }      // dug in mud and earth, not rock
      let bare = (Math.abs(a) * (0.55 + 0.9 * grain) - 0.035) / 0.2; bare = bare <= 0 ? 0 : bare >= 1 ? 1 : bare * bare * (3 - 2 * bare);
      if (ny < 0.86) bare = Math.max(bare, Math.min(1, (0.86 - ny) * 8));
      this.view.shadeEdge(col, mat, kls, k, px_, pz_, ny, ao * (1 - rub * (f.t === "B" ? 0.6 : 0.3) * bare), rub, on[k] ? bare : 0);
    }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1;
      if (on[a] || on[b] || on[c] || on[d]) idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aMat", new THREE.BufferAttribute(mat, 4, true)); g.setAttribute("aCls", new THREE.BufferAttribute(kls, 4, true)); g.setIndex(idx); g.computeVertexNormals();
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
    if (this.shapes) return this._garden(tile,l);
    const w = this.world, im = new THREE.InstancedMesh(this.geo, this.mat, l.length), col = new THREE.Color();
    l.forEach((r, i) => {
      const x = r.home ? r.home[0] : r[0], z = r.home ? r.home[1] : r[1], t = 0.7 + ((x * 3.7 + z * 1.3) % 1 + 1) % 1 * 0.5;
      r.im = im; r.ii = i; im.setMatrixAt(i, this._place(r)); const ice = this._ice(tile, Math.round(x - tile.tx * w.NS), Math.round(z - tile.tz * w.NS)); if (ice) col.setRGB(ice[0], ice[1], ice[2]); else col.setScalar(t);
      im.setColorAt(i, col);
    });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
    this.scene.add(im); this.tiles.set(tile, im);
  }
  // Where a rock is drawn: on the ground under it, leaning with the slope. (A loose one keeps the turn it was baked
  // with, taken from where it first lay, and rolls a little as it is pushed along.)
  _place(r) {
    const w = this.world, m = this._m || (this._m = new THREE.Matrix4()), sh = this._sh || (this._sh = new THREE.Matrix4()), sc = this._sc || (this._sc = new THREE.Vector3());
    const x = r[0], z = r[1], hx = r.home ? r.home[0] : x, hz = r.home ? r.home[1] : z, e = 0.5, gx = (w.ground(x + e, z) - w.ground(x - e, z)) / (2 * e), gz = (w.ground(x, z + e) - w.ground(x, z - e)) / (2 * e);
    const a = (hx * 12.9898 + hz * 78.233) % 6.2832 + (r.home ? Math.hypot(x - hx, z - hz) * 1.6 : 0);
    m.makeRotationY(a).scale(sc.set(r[2], r[3], r[2]));
    sh.set(1, 0, 0, x, gx, 1, gz, w.ground(x, z) + w.cutAt(x, z), 0, 0, 1, z, 0, 0, 0, 1);
    return sh.multiply(m);
  }
  // Loose rocks that a tyre or a bumper has moved (world.moved) are drawn where they are now.
  sync() {
    const mv = this.world.moved;
    if (!mv.length) return;
    if (this.shapes) {
      const changed = new Set();
      for (const r of mv) {
        r.dirty = false;
        if (!r.im || !r.im.parent) continue;
        const g = r.im.geometry;
        this._fit(r,g.attributes.position.array,false);
        changed.add(g);
      }
      for (const g of changed) {
        g.attributes.position.needsUpdate = true;
        g.computeVertexNormals(); g.computeBoundingSphere();
      }
      mv.length = 0;
      return;
    }
    for (const r of mv) { r.dirty = false; if (r.im && r.im.parent) { r.im.setMatrixAt(r.ii, this._place(r)); r.im.instanceMatrix.needsUpdate = true; } }
    mv.length = 0;
  }
  remove(tile) {
    const im = this.tiles.get(tile); if (im) { this.scene.remove(im); if (this.shapes) im.geometry.dispose(); else im.dispose(); this.tiles.delete(tile); }
    if (this.live) this.live.delete(tile); this.pending.delete(tile);
    const key = tile.tx + "," + tile.tz, list = this.fmesh && this.fmesh.get(key);
    if (list) { for (const m of list.values()) { this.scene.remove(m); m.geometry.dispose(); } this.fmesh.delete(key); }
  }
  dispose() { for (const t of [...(this.live || [])]) this.remove(t); this.geo.dispose(); this.mat.dispose(); this.fmat.dispose(); }
}

// ---------------------------------------------------------------- water
// A river, a pool and a lake at one level (`water[].lay`): laid in squares wherever the ground is under it, each corner knowing how near the
// shore it is (aEdge: 1 at the water's edge, toward 0 as it gets deep), which is what an oval pool reads off its own shape.
function layWater(world, w) {
  const S = 2, n = Math.ceil(w.rx / S), m = Math.ceil(w.rz / S), at = new Map(), pos = [], edge = [], idx = [];
  const depth = (i, j) => w.level - world.height(w.x + i * S, w.z + j * S), corner = (i, j) => { const k = i * 4096 + j; let q = at.get(k); if (q === undefined) { const d = depth(i, j); at.set(k, q = edge.length); pos.push(w.x + i * S, 0, w.z + j * S); edge.push(d < 0 ? 1 - d * 0.3 : 1 - 0.78 * (1 - Math.exp(-d / 1.1))); } return q; };
  for (let j = -m; j < m; j++) { let was = [depth(-n, j), depth(-n, j + 1)]; for (let i = -n; i < n; i++) { const now = [depth(i + 1, j), depth(i + 1, j + 1)]; if (Math.max(...was, ...now) > -0.05 && Math.hypot((i + 0.5) * S / w.rx, (j + 0.5) * S / w.rz) < 1) { const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1); idx.push(a, c, b, b, c, d); } was = now; } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx); return g;
}
export function buildWater(scene, world, bump) {
  const wooded = { jungle: 1, forest: 1, boreal: 1, pine: 1, alpine: 1, sierra: 1, prairie: 1 }[world.meta.biome], clear = world.waters.some(w => w.lay), brown = world.earth && !clear, deep = new THREE.Color(world.meta.biome === "slickrock" || world.meta.biome === "desert" ? "#4a5a48" : brown ? "#3a2816" : clear ? "#14464c" : "#1f3f44");      // (the jungle's streams run brown; a crater lake is clear)
  const mat = new THREE.MeshPhysicalMaterial({ color: deep, transparent: true, opacity: 0.94, roughness: 0.06, metalness: 0.05, envMapIntensity: 1.25 });
  const time = { value: 0 }, see = { value: new THREE.Vector4(0, 0, 1, 0) };      // see: an animal under the water is seen through it, where it is: x, z, how far round, how clear (js/habitat.js)
  // Water you can read as water: clear and shallow over the bed at its edge, darker and closed over the deep middle; a
  // shoreline that wanders instead of a drawn oval; slow, broad ripples near and a calm sheet far off; the banks and what
  // grows on them mirrored along the far edge; a line of foam where it laps the shore
  // (none on rain standing in a pothole: nothing stirs it).
  if (bump) mat.onBeforeCompile = sh => {
    sh.uniforms.uBump = { value: bump }; sh.uniforms.uTime = time; sh.uniforms.uFoam = { value: brown ? 0.08 : world.waters.every(w => w.rain) ? 0 : 1 }; reflUniforms(sh.uniforms);
    sh.uniforms.uBank = { value: wooded ? new THREE.Color("#16260f") : new THREE.Color("#3a2a1e") }; sh.uniforms.uShallow = { value: deep.clone().lerp(new THREE.Color(brown ? "#7d4a27" : clear ? "#5f9a88" : wooded ? "#7a8a5a" : "#b0906a"), brown ? 0.7 : 0.55) };
    if (clear) { sh.uniforms.uSee = see; sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec4 uSee;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a *= 1.0 - uSee.w * (1.0 - smoothstep(0.35, 1.0, length(vWp.xz - uSee.xy) / uSee.z));"); }
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;\nvarying vec2 vLc;" + (clear ? "\nattribute float aEdge;" : "")).replace("#include <begin_vertex>", "#include <begin_vertex>\nvLc = " + (clear ? "vec2(aEdge, 0.0)" : "position.xz") + ";\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uBump;\nuniform float uTime;\nuniform float uFoam;\nuniform vec3 uBank;\nuniform vec3 uShallow;\nvarying vec3 vWp;\nvarying vec2 vLc;\nfloat rhEdge = 0.0, rhFoam = 0.0;\n" + REFL_GLSL)
      .replace("#include <color_fragment>", `#include <color_fragment>
        { vec4 w1 = texture2D(uBump, vWp.xz * 0.06), w2 = texture2D(uBump, vWp.xz * 0.21 + 0.4);
          float e = length(vLc) + (w1.b - 0.5) * 0.22 + (w2.a - 0.5) * 0.08; rhEdge = e;
          float depth = 1.0 - smoothstep(0.35, 0.98, e);                       // 0 at the shore, 1 over the deep middle
          diffuseColor.rgb = mix(uShallow, diffuseColor.rgb, depth);
          diffuseColor.a = mix(0.0, mix(0.5, diffuseColor.a, depth), smoothstep(1.0, 0.93, e));
          float fm = texture2D(uBump, vWp.xz * 0.9 + uTime * vec2(0.03, -0.02)).b * texture2D(uBump, vWp.xz * 0.37 - uTime * vec2(0.02, 0.03)).a;
          rhFoam = uFoam * smoothstep(0.86, 0.96, e + (fm - 0.25) * 0.3 + 0.02 * sin(uTime * 0.9 + vWp.x * 0.7 + vWp.z * 0.5)) * smoothstep(1.0, 0.95, e);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.88), rhFoam * 0.75); diffuseColor.a = max(diffuseColor.a, rhFoam * 0.8); }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { float rd = length(vWp - cameraPosition), calm = 1.0 - smoothstep(25.0, 120.0, rd);
          vec2 n = (texture2D(uBump, vWp.xz * 0.045 + uTime * vec2(0.012, 0.008)).ba - 0.5) * 1.2 + (texture2D(uBump, vWp.xz * 0.13 - uTime * vec2(0.011, 0.016)).ba - 0.5) * 0.6 * calm;
          normal = normalize(normal + (viewMatrix * vec4(n.x, 0.0, n.y, 0.0)).xyz * (0.05 + 0.09 * calm)); }`)
      .replace("#include <opaque_fragment>", `{ // the far bank standing in the water: dark along the edge, in wavering upright streaks, strongest at a low angle
          float fres = pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 3.0);
          float streak = texture2D(uBump, vec2(vWp.x * 0.35 + vWp.z * 0.21, uTime * 0.02)).b;
          float bank = smoothstep(0.45, 0.95, rhEdge + (streak - 0.5) * 0.35) * (1.0 - rhFoam) * (0.25 + 0.75 * fres);
          // with the mirrored picture (not on Low): the real far bank, trees, sky and rig, bent by the ripples; without it, the painted bank
          if (uReflOn > 0.5) outgoingLight = mix(outgoingLight, rhRefl(vWp, normal.xy * 0.035), clamp(0.1 + 0.85 * fres, 0.0, 0.92) * (1.0 - rhFoam) * smoothstep(1.0, 0.9, rhEdge));
          else outgoingLight = mix(outgoingLight, uBank * (0.7 + 0.6 * streak), bank * 0.7); }
        #include <opaque_fragment>`);
  };
  const list = [];
  for (const w of world.waters) {
    if (w.lay) { const m = new THREE.Mesh(layWater(world, w), mat); m.renderOrder = 2; m.position.y = w.level; scene.add(m); list.push(m); continue; }
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), mat);
    m.scale.set(w.rx, 1, w.rz); m.rotation.y = -w.rot; m.position.set(w.x, w.level, w.z); m.renderOrder = 2; scene.add(m); list.push(m);
  }
  return { mat, see, meshes: list, update(dt) { if (!still) time.value += dt; }, dispose() { for (const m of list) { scene.remove(m); m.geometry.dispose(); } mat.dispose(); } };
}

// ---------------------------------------------------------------- rain and snow
// Falling rain or snow in a box that travels with the camera.
export class Weather {
  constructor(scene, kind, n = 900, wide = 36) {      // wide: metres across the part of the air it falls in, about the camera
    this.kind = kind; this.n = n; this.wide = wide; const tall = this.tall = Math.min(16, wide); this.scene = scene; const snow = kind === "snow", R = Math.random;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.p[i * 3] = (R() - 0.5) * wide; this.p[i * 3 + 1] = (R() - 3 / 16) * tall; this.p[i * 3 + 2] = (R() - 0.5) * wide; this.v[i] = snow ? 1.2 + R() * 1.2 : 15 + R() * 6; }
    const g = this.geo = new THREE.BufferGeometry();
    if (snow) {
      this.pos = new Float32Array(n * 3); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
      this.mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true });
      this.obj = new THREE.Points(g, this.mat);
    } else {
      this.pos = new Float32Array(n * 6); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
      this.mat = new THREE.LineBasicMaterial({ color: 0xc8d4e0, transparent: true, opacity: 0.32, depthWrite: false });
      this.obj = new THREE.LineSegments(g, this.mat);
    }
    this.obj.frustumCulled = false; this.obj.renderOrder = 6; scene.add(this.obj); this.t = 0;
  }
  update(dt, cam) {
    const { p, v, n, pos } = this, snow = this.kind === "snow"; this.t += dt;
    for (let i = 0; i < n; i++) {
      p[i * 3 + 1] -= v[i] * dt; if (snow) { p[i * 3] += Math.sin(this.t * 0.9 + i) * 0.4 * dt; p[i * 3 + 2] += Math.cos(this.t * 0.7 + i * 1.3) * 0.4 * dt; } else p[i * 3] += 1.6 * dt;
      if (p[i * 3 + 1] < -3 / 16 * this.tall) p[i * 3 + 1] += this.tall; if (p[i * 3] > this.wide / 2) p[i * 3] -= this.wide;
      const x = cam.x + p[i * 3], y = cam.y + p[i * 3 + 1], z = cam.z + p[i * 3 + 2];
      // a flake right at the lens would fill the screen
      if (snow) { const close = p[i * 3] * p[i * 3] + p[i * 3 + 1] * p[i * 3 + 1] + p[i * 3 + 2] * p[i * 3 + 2] < 9; pos[i * 3] = x; pos[i * 3 + 1] = close ? y - 500 : y; pos[i * 3 + 2] = z; }
      else { pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z; pos[i * 6 + 3] = x - 0.045; pos[i * 6 + 4] = y + 0.42; pos[i * 6 + 5] = z; }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.obj); this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- tyre tracks
// What the tyres leave behind, kept as a picture of the ground around the rig that the ground shader reads: how deep each
// spot has been pressed (ruts in mud, snow and sand, a faint line on dirt) and how stained it is (wet or muddy prints
// carried onto hard ground). The picture follows the rig; what scrolls off the edge is forgotten.
const PRESS = [0.3, 0, 0.75, 1, 0.9, 0.4, 0.3, 0, 0, 0.08, 0.5];      // by ground type
// Rubber left on hard ground, 0 to 1: how fast the tyre's contact patch is sliding over it. A tyre at its limit in a bend
// (its sideways speed), a spinning one, and a rear tyre locked by the handbrake. Braking does not count: the brakes are
// anti-lock. Pavement takes it all; bare rock (slickrock's black lines) takes less. The same number makes the smoke.
const BURN_FROM = 1.5, BURN_FULL = 6, BURN_ROCK = 0.6;
export function tyreBurn(wh) {
  if (!wh.contact || wh.board || (wh.surf !== ASPHALT && wh.surf !== ROCK) || wh.water > 0.05 || wh.wet > 0.5) return 0;
  const slide = (wh.slip > 0.85 ? Math.abs(wh.vs || 0) : 0) + wh.spin * 0.6 + (wh.hbLock ? Math.abs(wh.vl || 0) : 0);
  return Math.sqrt(Math.max(0, Math.min(1, (slide - BURN_FROM) / (BURN_FULL - BURN_FROM)))) * (wh.surf === ASPHALT ? 1 : BURN_ROCK);
}

export class TrackMap {
  constructor(n = 512, cell = 0.125) {
    this.n = n; this.cell = cell; this.size = n * cell; this.data = new Uint8Array(n * n * 2); this.last = new Map(); this.ox = 1e9; this.oz = 1e9;
    const t = this.tex = new THREE.DataTexture(this.data, n, n, THREE.RGFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.uniform = { tex: { value: t }, o: { value: new THREE.Vector3(0, 0, 1 / this.size) } };
  }
  // keep the rig near the middle; move the picture in whole steps so nothing smears
  _centre(x, z) {
    const step = 8, cx = this.ox + this.size / 2, cz = this.oz + this.size / 2;
    if (Math.abs(x - cx) < 14 && Math.abs(z - cz) < 14) return;
    const nox = Math.round((x - this.size / 2) / step) * step, noz = Math.round((z - this.size / 2) / step) * step, n = this.n;
    const dx = Math.round((nox - this.ox) / this.cell), dz = Math.round((noz - this.oz) / this.cell), old = this.data, d = new Uint8Array(old.length);
    if (Math.abs(dx) < n && Math.abs(dz) < n) for (let j = Math.max(0, -dz); j < Math.min(n, n - dz); j++) { const x0 = Math.max(0, -dx), x1 = Math.min(n, n - dx); d.set(old.subarray(((j + dz) * n + x0 + dx) * 2, ((j + dz) * n + x1 + dx) * 2), (j * n + x0) * 2); }
    this.data = d; this.tex.image.data = d; this.ox = nox; this.oz = noz; this.uniform.o.value.set(nox, noz, 1 / this.size); this.dirty = true;
  }
  _stamp(x, z, press, stain) {
    const n = this.n, fx = (x - this.ox) / this.cell, fz = (z - this.oz) / this.cell, r = 1.5, d = this.data;
    for (let j = Math.max(0, Math.floor(fz - r)); j <= Math.min(n - 1, Math.ceil(fz + r)); j++) for (let i = Math.max(0, Math.floor(fx - r)); i <= Math.min(n - 1, Math.ceil(fx + r)); i++) {
      const k = Math.max(0, 1 - Math.hypot(i + 0.5 - fx, j + 0.5 - fz) / (r + 0.4)), o = (j * n + i) * 2, p = press * k * 255, s = stain * k * 255;
      if (p > d[o]) d[o] = p; if (s > d[o + 1]) d[o + 1] = s;
    }
  }
  update(veh, follow) {
    if (follow) this._centre(veh.p[0], veh.p[2]);
    for (const wh of veh.wheels) {
      let st = this.last.get(wh); if (!st) this.last.set(wh, st = { on: false, x: 0, z: 0 });
      if (!wh.contact || wh.water > 0.05 || wh.board) { st.on = false; continue; }
      const soft = PRESS[wh.surf] || 0, press = soft * Math.min(1, 0.55 + (wh.sink + (this.world && this.world.rutN ? this.world.rutAt(wh.px, wh.pz) : 0)) * 3 + wh.spin * 0.12), stain = soft > 0.5 ? 0 : Math.max(wh.clog * 0.9, wh.wet * 0.6, tyreBurn(wh));
      if (press < 0.03 && stain < 0.05) { st.on = false; continue; }
      const dx = wh.px - st.x, dz = wh.pz - st.z, dist = Math.hypot(dx, dz);
      if (st.on && dist < 0.06) continue;
      const steps = st.on && dist < 1.6 ? Math.ceil(dist / 0.1) : 1;
      for (let k = 1; k <= steps; k++) this._stamp(st.on && steps > 1 ? st.x + dx * k / steps : wh.px, st.on && steps > 1 ? st.z + dz * k / steps : wh.pz, press, stain);
      st.on = true; st.x = wh.px; st.z = wh.pz; this.dirty = true;
    }
  }
  flush() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }
  dispose() { this.tex.dispose(); }
}

// A road laid over the ground as its own mesh (the circuits) hides the ground's tyre prints: this lets its material show
// the rubber from the same picture. Standard material only. These roads were painted so near black that rubber on them could
// not be seen: the dark of the asphalt (not its lines) is lifted to a worn grey, WORN times lighter.
const WORN = "vec3(2.4, 2.3, 2.1)";
export function rubberOn(material, trackMap) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r);
    sh.uniforms.uRubber = trackMap.uniform.tex; sh.uniforms.uRubberO = trackMap.uniform.o;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vRubXZ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRubXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uRubber; uniform vec3 uRubberO; varying vec2 vRubXZ;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= mix(" + WORN + ", vec3(1.0), smoothstep(0.06, 0.3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));\n{ vec2 tuv = (vRubXZ - uRubberO.xy) * uRubberO.z; if (tuv.x > 0.002 && tuv.y > 0.002 && tuv.x < 0.998 && tuv.y < 0.998) { float g = texture2D(uRubber, tuv).g; diffuseColor.rgb *= 1.0 - g * 0.55 - g * g * 0.33; } }");
  };
  material.needsUpdate = true;
}

// ---------------------------------------------------------------- trail markers
function banner(text, sub, color, size = 58, ink = "#1b1c1e") {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128; const g = c.getContext("2d");
  g.fillStyle = color; g.fillRect(0, 0, 512, 128); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, 512, 10); g.fillRect(0, 118, 512, 10);
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 " + size + "px Georgia, serif"; g.fillText(text, 256, sub ? 52 : 66, 490);
  g.font = "600 30px Georgia, serif"; g.fillText(sub, 256, 98);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const TERRAIN_COLOR = { R: "#c9a27a", S: "#e2c078", W: "#7fb6cf", N: "#e8eef5", M: "#9a7a55" };
export class Markers {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.group = new THREE.Group(); scene.add(this.group);
    const m = world.meta;
    this.signs = new Signs(scene, world);
    const gate = (s, text, sub, end) => {
      const o = {}; world.pathAt(s, o);
      const half = 4.6;
      const ys = [-1, 1].map(sd => world.height(o.x - o.hz * half * sd, o.z + o.hx * half * sd)), top = Math.max(ys[0], ys[1], world.height(o.x, o.z)) + 4.6;
      sign(world, m.paved || m.city ? "banner" : end ? "endArch" : "arch", o.x, top - .5, o.z, Math.atan2(-o.hx, -o.hz), half * 2, end && !m.paved ? 1.96 : 2.3, text, { sub });
    };
    if (!(m.paved && (m.paved.raceday || m.paved.speedway))) {
      gate(Math.min(14, world.length * .05), m.name.toUpperCase(), (m.paved ? "START · " : "TRAILHEAD · ") + (world.length / 1609.34).toFixed(1) + " MILES", false);
      if (!m.dunes) gate(world.length - 8, m.paved ? "FINISH" : "TRAIL END", m.name.toUpperCase(), true);
    }
    // a trail sign before each named obstacle: its name, its rating, and which side the easier line is on
    for (const ob of world.obstacles) {
      const o = {}; world.pathAt(Math.max(2, ob.s0 - 7), o);
      const sd = ob.bypass ? -ob.bypass : 1, d = 4.4 * sd, x = o.x - o.hz * d, z = o.z + o.hx * d, y = world.height(x, z);
      sign(world, "obstacle", x, y + 2.3, z, Math.atan2(-o.hx, -o.hz), 3.4, .85, ob.name.toUpperCase(), { rating: ob.rating, dir: ob.bypass });
    }
    // a brown park sign where a real landmark is beside the trail: its name, and which way and how far if it is off the line
    // (`meta.marks`, from tools/rig-hero/obstacles-real.mjs). Set clear of an obstacle's own sign.
    for (const mk of m.marks || []) {
      const o = {}; let s = mk.s; for (const ob of world.obstacles) if (s > ob.s0 - 16 && s < ob.s1 + 6) s = ob.s0 - 16;
      world.pathAt(Math.max(24, s), o);
      const d = 4.6 * mk.side, x = o.x - o.hz * d, z = o.z + o.hx * d, y = world.height(x, z), ft = Math.round(mk.off * 3.281 / 10) * 10;
      sign(world, "land", x, y + 1.95, z, Math.atan2(-o.hx, -o.hz), 2.8, .7, mk.name, { distance: ft + " FT", dir: mk.off < 12 ? 0 : mk.side });
    }
    this.trailSigns = this.signs.items.slice();
    // painted dashes on rock, as on the slickrock trails; small cairns elsewhere
    this.dashGeo = new THREE.PlaneGeometry(0.16, 1.0).rotateX(-Math.PI / 2);
    this.dashMat = new THREE.MeshBasicMaterial({ color: "#efe9da", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
    this.dash = new THREE.InstancedMesh(this.dashGeo, this.dashMat, 90); this.dash.count = 0; this.dash.frustumCulled = false; this.group.add(this.dash);
    // the line to follow: chevrons on the ground, which on a paved road say how fast is too fast (guide-line.js)
    this.guide = new GuideLine(world); this.lineMat = this.guide.mat; this.group.add(this.guide.mesh);
    this.lastS = -1e9;
  }
  update(s, showLine, veh = null, brakeOn = false) {
    this.guide.update(s, showLine, brakeOn ? veh : null);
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
  }
  // Places that are not a trail (the Playground, the arena, the drag strip) have no use for its arches, signs and line.
  hide() { this.group.visible = false; const own = this.signs; own.items = own.items.filter(a => !this.trailSigns.includes(a)); own.dirty = true; }
  dispose() {
    this.signs.dispose();
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
    this.scene.remove(this.group);
  }
}

// ---------------------------------------------------------------- dust, mud, spray
export class Particles {
  // `plain` (Low graphics): every puff is a soft round dot, with no ragged shape worked out at each of its pixels
  constructor(scene, max = 700, plain = false) {
    this.n = max; this.i = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ttl = new Float32Array(max); this.grav = new Float32Array(max); this.grow = new Float32Array(max); this.seed = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1)); g.setAttribute("aSeed", new THREE.BufferAttribute(this.seed, 1));
    this.mat = new THREE.ShaderMaterial({
      // uLit: how much light there is to see dust by (js/night.js); uTint: the colour of the day's light (the game sets it from the sky)
      transparent: true, depthWrite: false, defines: plain ? { RH_PLAIN: 1 } : {}, uniforms: { uScale: { value: 600 }, uLit: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: "attribute vec4 aCol; attribute float aSize; attribute float aSeed; varying vec4 vC; varying float vSeed; varying float vHard; uniform float uScale; void main(){ vC = aCol; vSeed = aSeed; vHard = step(aSize, 0.13); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(-mv.z, 0.5); gl_Position = projectionMatrix * mv; }",
      // a thrown clod or drop is a small solid thing, lit from above; dust, smoke and mist are ragged puffs, each its own shape
      fragmentShader: `varying vec4 vC; varying float vSeed; varying float vHard; uniform float uLit; uniform vec3 uTint;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d), a; vec3 col = vC.rgb;
          if (vHard > 0.5) { a = smoothstep(0.5, 0.34, r); col *= 0.78 + 0.5 * (0.5 - d.y); }
          #ifdef RH_PLAIN
          else { a = smoothstep(0.5, 0.1, r) * 0.75; col *= 0.84 + 0.3 * (0.5 - d.y); }
          #else
          else { float cs = cos(vSeed), sn = sin(vSeed); vec2 q = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
            float n = nn(q * 5.0 + vSeed * 3.0) * 0.65 + nn(q * 11.0 - vSeed) * 0.35;
            a = smoothstep(0.5, 0.1, r + (n - 0.5) * 0.34) * (0.5 + 0.5 * n); col *= 0.84 + 0.3 * (0.5 - d.y) + (n - 0.5) * 0.18; }
          #endif
          if (a * vC.a < 0.01) discard; gl_FragColor = vec4(col * uTint * uLit, vC.a * a);
          #include <colorspace_fragment>
        }`
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points); this.scene = scene;
  }
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, ttl, grav, grow) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a; this.size[i] = size; this.life[i] = ttl; this.ttl[i] = ttl; this.grav[i] = grav; this.grow[i] = grow; this.seed[i] = Math.random() * 6.283;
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
    const g = this.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aSeed.needsUpdate = true;
    this.mat.uniforms.uScale.value = h * 0.9;
  }
  dispose() {
    this.scene.remove(this.points); this.points.geometry.dispose(); this.mat.dispose();
  }
}

// What the tyres throw up, by ground type. Called once a frame.
export function wheelSpray(parts, veh, palette, dt, budget) {
  const R = Math.random;
  for (let i = 0; i < 4; i++) {
    const wh = veh.wheels[i]; if (!wh.contact) continue;
    // hitting water throws a sheet of it up and out
    { const inW = wh.water > 0.06; if (inW && !wh._inW && Math.abs(wh.vl) > 0.8) { const n = Math.min(26, Math.round(6 + Math.abs(wh.vl) * 5 * budget)), fx = -veh.m[6], fz = -veh.m[8], side = (i & 1) ? 1 : -1, rx = veh.m[0], rz = veh.m[2], sp0 = Math.abs(wh.vl); for (let k = 0; k < n; k++) parts.emit(wh.px + (R() - 0.5) * 0.5, wh.py + wh.water, wh.pz + (R() - 0.5) * 0.5, fx * sp0 * (0.2 + R() * 0.5) + rx * side * sp0 * (0.3 + R() * 0.7) + (R() - 0.5), 1.5 + R() * 1.2 * sp0, fz * sp0 * (0.2 + R() * 0.5) + rz * side * sp0 * (0.3 + R() * 0.7) + (R() - 0.5), 0.88, 0.93, 0.96, 0.8, k % 3 ? 0.06 + R() * 0.06 : 0.2 + R() * 0.25, 1.1, 9.8, k % 3 ? 0 : 0.3);
        for (let k = 0; k < 3 * budget; k++) parts.emit(wh.px + (R() - 0.5) * 0.6, wh.py + wh.water + 0.2, wh.pz + (R() - 0.5) * 0.6, veh.v[0] * 0.3 + (R() - 0.5) * 2, 0.8 + R() * 1.2, veh.v[2] * 0.3 + (R() - 0.5) * 2, 0.9, 0.94, 0.96, 0.22, 0.6 + R() * 0.5, 1.3, 0.6, 1.2); } wh._inW = inW; }
    // tyre smoke off pavement: pale, slow, hanging and spreading, as much as the tyre is burning
    { const burn = wh.surf === ASPHALT ? tyreBurn(wh) : 0; if (burn > 0.2) { let n = burn * dt * 22 * budget; n = Math.floor(n) + (R() < n % 1 ? 1 : 0);
        for (let k = 0; k < n; k++) parts.emit(wh.px + (R() - 0.5) * 0.3, wh.py + 0.08, wh.pz + (R() - 0.5) * 0.3, veh.v[0] * 0.25 + (R() - 0.5) * 1.2, 0.5 + R() * 0.9, veh.v[2] * 0.25 + (R() - 0.5) * 1.2, 0.93, 0.93, 0.95, 0.22 * burn, 0.5 + R() * 0.5, 1.6 + R() * 1.2, -0.3, 1.8); } }
    const sp = Math.abs(wh.vl), act = wh.spin * 1.6 + sp * 0.25 * (wh.slip > 0.6 ? 1.5 : 0.6);
    if (act < 0.4) continue;
    const sd = SURFACES[wh.surf], c = palette.cls[wh.surf === PACKED ? SNOW : wh.surf], s = 1 / 0.45;
    const bx = -veh.m[6], bz = -veh.m[8], back = wh.spin > 0.5 ? -1 : -0.3, dirS = veh.drive < 0 ? -1 : 1;
    let n = Math.min(3, act * dt * 14 * budget); if (R() < n % 1) n++; n = Math.floor(n);
    for (let k = 0; k < n; k++) {
      const jx = (R() - 0.5) * 0.3, jz = (R() - 0.5) * 0.3;
      if (wh.water > 0.08) parts.emit(wh.px + jx, wh.py + wh.water, wh.pz + jz, bx * back * dirS * (1 + act) + (R() - 0.5) * 3, 2 + R() * 2.5 + sp * 0.3, bz * back * dirS * (1 + act) + (R() - 0.5) * 3, 0.86, 0.92, 0.95, 0.75, k ? 0.06 + R() * 0.06 : 0.18 + R() * 0.2, 0.9, 9.8, k ? 0 : 0.25);
      else if (wh.clog > 0.25 && wh.spin > 0.8 && wh.surf !== MUD) parts.emit(wh.px + jx, wh.py + 0.3, wh.pz + jz, bx * back * dirS * (2 + act) + (R() - 0.5) * 3, 2 + R() * 3, bz * back * dirS * (2 + act) + (R() - 0.5) * 3, 0.2, 0.14, 0.09, 1, 0.07 + R() * 0.08, 1.1, 9.8, 0);
      else if ((wh.surf === GRAVEL || wh.surf === SAND) && wh.spin > 0.7 && k === 0) parts.emit(wh.px + jx, wh.py + 0.1, wh.pz + jz, bx * back * dirS * (2 + act * 1.5) + (R() - 0.5) * 2, 1.2 + R() * 2.2, bz * back * dirS * (2 + act * 1.5) + (R() - 0.5) * 2, Math.pow(c[0], 0.45) * 0.9, Math.pow(c[1], 0.45) * 0.9, Math.pow(c[2], 0.45) * 0.9, 1, wh.surf === SAND ? 0.05 : 0.06 + R() * 0.05, 1.0, 9.8, 0);
      else if (wh.surf === MUD) parts.emit(wh.px + jx, wh.py + 0.1, wh.pz + jz, bx * back * dirS * (1.5 + act * 1.2) + (R() - 0.5) * 2, 1.5 + R() * 2.5 + act * 0.5, bz * back * dirS * (1.5 + act * 1.2) + (R() - 0.5) * 2, Math.pow(c[0], 0.45) * 0.42, Math.pow(c[1], 0.45) * 0.42, Math.pow(c[2], 0.45) * 0.42, 1, 0.035 + R() * 0.05, 1.2, 9.8, 0), wh.spin > 1.2 && k === 0 && parts.emit(wh.px + jx, wh.py + 0.25, wh.pz + jz, bx * back * dirS * (1 + act * 0.5) + (R() - 0.5), 0.8 + R(), bz * back * dirS * (1 + act * 0.5) + (R() - 0.5), Math.pow(c[0], 0.45) * 0.6, Math.pow(c[1], 0.45) * 0.6, Math.pow(c[2], 0.45) * 0.6, 0.16, 0.5 + R() * 0.3, 0.9, 1.5, 1.0);
      else if (wh.surf === SNOW || (wh.surf === ICE || wh.surf === PACKED) && k === 0) parts.emit(wh.px + jx, wh.py + 0.1, wh.pz + jz, bx * back * dirS * (1 + act) + (R() - 0.5) * 2, 1 + R() * 2, bz * back * dirS * (1 + act) + (R() - 0.5) * 2, 0.97, 0.98, 1, 0.75, 0.2 + R() * 0.25, 0.9, 5, 0.5);
      else if (sd.dust > 0.05) { const much = Math.min(1, Math.max(0, act - 0.45) * 0.55);      // crawling raises next to none; speed and wheelspin raise a plume
        parts.emit(wh.px + jx - bx * 0.3, wh.py + 0.12, wh.pz + jz - bz * 0.3, bx * back * dirS * (0.6 + act * 0.5) + veh.v[0] * 0.12 + (R() - 0.5) * 1.4, 0.3 + R() * 0.8 + much * 0.5, bz * back * dirS * (0.6 + act * 0.5) + veh.v[2] * 0.12 + (R() - 0.5) * 1.4,
          Math.pow(c[0], 0.45) * 1.02, Math.pow(c[1], 0.45) * 1.02, Math.pow(c[2], 0.45) * 1.02, 0.3 * sd.dust * much, 0.4 + R() * 0.45, 1.5 + R() * 1.3, -0.2, 0.75 + much * 0.5); }
    }
  }
}

// ---------------------------------------------------------------- winch line and traction boards
export class Recovery {
  constructor(scene) {
    this.scene = scene;
    this.cable = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: "#d8d2c4" }));
    // the extension rope, when one is on: the far end of the line, in orange, from the shackle that joins the two
    this.ext = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: "#ff7a1f" })); this.ext.frustumCulled = false; this.ext.visible = false; scene.add(this.ext);
    this.joint = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 12), new THREE.MeshStandardMaterial({ color: "#c23b2a", roughness: 0.5, metalness: 0.5 })); this.joint.visible = false; scene.add(this.joint);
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
    const w = veh.winch; this.cable.visible = !!w; this.anchor.visible = !!w && !w.rig;
    if (w && w.hx !== undefined) { const a = this.cable.geometry.attributes.position; a.setXYZ(0, w.hx, w.hy, w.hz); a.setXYZ(1, w.ax, w.ay + (w.double ? 0.3 : 0), w.az);
      // doubled: the line comes back from the block to the other side of the bumper
      if (w.double) { const dx = w.ax - w.hx, dz = w.az - w.hz, d = Math.hypot(dx, dz) || 1; a.setXYZ(2, w.hx - dz / d * 0.5, w.hy, w.hz + dx / d * 0.5); } else a.setXYZ(2, w.ax, w.ay, w.az);
      a.needsUpdate = true; this.anchor.position.set(w.ax, w.ay + 0.1, w.az); this.block.position.set(w.ax, w.ay + 0.3, w.az); this.block.rotation.y = Math.atan2(w.ax - w.hx, w.az - w.hz); }
    this.block.visible = !!(w && w.double); this.ext.visible = this.joint.visible = !!(w && w.ext && w.hx !== undefined);
    if (this.ext.visible) {
      // the last EXTENSION metres of the rope's way: to the anchor, or on round the block and back
      const a = this.cable.geometry.attributes.position, e = this.ext.geometry.attributes.position, P = i => [a.getX(i), a.getY(i), a.getZ(i)], A = P(0), B = P(1), C = P(2), len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const out = len(A, B), at = Math.max(0, out + len(B, C) - EXTENSION), mix = (p, q, t) => p.map((x, i) => x + (q[i] - x) * t), J = at < out ? mix(A, B, at / out) : mix(B, C, (at - out) / (len(B, C) || 1));
      e.setXYZ(0, ...J); e.setXYZ(1, ...(at < out ? B : J)); e.setXYZ(2, ...C); e.needsUpdate = true; this.joint.position.set(...J);
      // (the pale line stops at the join)
      a.setXYZ(at < out ? 1 : 2, ...J); if (at < out) a.setXYZ(2, ...J); a.needsUpdate = true;
    }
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
  dispose() { this.scene.remove(this.cable); this.scene.remove(this.ext); this.scene.remove(this.joint); this.scene.remove(this.block); this.scene.remove(this.strap); this.scene.remove(this.anchor); for (const m of this.boards) this.scene.remove(m); }
}

// The spotter: someone on foot at the obstacle, walking backwards ahead of the rig and calling the line with their arms.
const SPOT_SIGN = { come: ["COME AHEAD", "#d8c9a3"], left: ["◀ DRIVER LEFT", "#e0a33a"], right: ["DRIVER RIGHT ▶", "#e0a33a"], stop: ["STOP", "#d9583f"], easy: ["EASY · SLOW", "#d9783f"], good: ["YOU'RE THROUGH", "#9cc46a"] };
export class Spotter {
  constructor(scene, world) {
    this.scene = scene; this.world = world; const g = this.g = new THREE.Group(); g.visible = false; scene.add(g);
    this.high = NATURAL.value === 1 && world.meta.id !== "k30";
    if (this.high) {
      this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.arms = marshal(g);
    } else {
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
    }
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
    const [L, R] = this.arms, wave = this.calm ? 0 : Math.sin(this.t * 7), set = (a, rx, rz) => { a.rotation.x = rx; a.rotation.z = rz; };
    // the spotter faces the driver, so the driver's left is the spotter's right arm
    if (sig === "come") { set(L, -2.0 + wave * 0.45, 0.15); set(R, -2.0 + wave * 0.45, -0.15); }
    else if (sig === "left") { set(R, 0, 1.5 + wave * 0.12); set(L, -1.9 + wave * 0.4, 0.15); }
    else if (sig === "right") { set(L, 0, -1.5 - wave * 0.12); set(R, -1.9 + wave * 0.4, -0.15); }
    else if (sig === "stop") { set(L, 0, -2.75); set(R, 0, 2.75); }
    else if (sig === "easy") { set(L, -1.2 + wave * 0.3, -0.5); set(R, -1.2 + wave * 0.3, 0.5); }
    else { set(L, 0, -2.4 + wave * 0.2); set(R, 0, 2.4 - wave * 0.2); }
    return sig;
  }
  dispose() {
    if (this.high) {
      this.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      this.g.children[0].material.dispose(); this.sign.material.dispose();
      for (const t of Object.values(this.tex)) t.dispose();
    }
    this.scene.remove(this.g);
  }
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
