// High graphics only: the ground close up. Sharper photos of each kind of ground (textures/high/, fetched only on High),
// whole cliff faces over big walls, and depth: the surface is traced through its height map, so stones stand proud of the
// soil, hide what is behind them and throw small shadows. The traced surface lies at and below the drawn ground, never
// above it, so the tyres still stand on what the physics drives on.
import * as THREE from "../vendor/three.module.min.js";
import { UNDER_GLSL, underUniforms } from "./shine.js";

const HIGH_GROUND = ["rock", "slickrock", "dirt", "gravel", "grass", "sand", "mud", "snow", "sandstone cliff", "granite cliff"];
export const HIGH_LAYERS = HIGH_GROUND.length;

// Ten pictures stacked into one array texture. They are read one at a time, with a breath between, so the game keeps
// running while they come in; until all are here the ground wears the photos Medium uses.
export function highTexture(size, name, aniso, start) {
  const t = start;
  (async () => {
    const all = new Uint8Array(size * size * 4 * HIGH_LAYERS), c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d", { willReadFrequently: true });
    const blobs = Array.from({ length: HIGH_LAYERS }, (_, i) => fetch(new URL("../textures/high/" + name(i), import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }));
    for (const b of blobs) b.catch(() => {});      // (one missing picture is dealt with below, once)
    for (let i = 0; i < HIGH_LAYERS; i++) {
      const im = await createImageBitmap(await blobs[i], { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      if (t.gone) return im.close();
      g.drawImage(im, 0, 0, size, size); im.close();
      all.set(g.getImageData(0, 0, size, size).data, i * size * size * 4);
      await new Promise(r => setTimeout(r));
    }
    if (t.gone) return;
    const full = new THREE.DataArrayTexture(all, size, size, HIGH_LAYERS);
    full.format = THREE.RGBAFormat; full.wrapS = full.wrapT = THREE.RepeatWrapping; full.generateMipmaps = true;
    full.minFilter = THREE.LinearMipmapLinearFilter; full.magFilter = THREE.LinearFilter; full.anisotropy = aniso; full.needsUpdate = true;
    t.swap && t.swap(full);
  })().catch(() => {});      // no connection: the Medium photos stay
}

// Declarations for the ground's fragment shader.
export const HIGH_GLSL = `
#ifdef RH_HIGH
float rhMicro = 1.0, rhCav = 1.0;      // sun and sky left in the hollows of the traced surface
uniform float uHighOn;                 // 0 until the High photos are here
// a photo near to; farther off its own large shape is laid over it, turned, so the repeat never shows as a grid
vec3 rhTap(vec2 p, float s, float l, vec2 px, vec2 py) {
  vec3 a = textureGrad(uPhoto, vec3(p * s, l), px * s, py * s).rgb;
  float k = smoothstep(6.0, 45.0, length(vWp - cameraPosition)) * 0.75;
  if (k < 0.02) return a;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8) * 0.23; float q = s;
  vec3 b = textureGrad(uPhoto, vec3(m * p * q + 0.37, l), m * px * q, m * py * q).rgb;
  return a * mix(vec3(1.0), b * 1.992, k);
}
#endif
`;

// Where one kind of ground gives way to another the drawn ground only knows it to the nearest metre, a soft smear. Here the
// kinds contend for each spot with a ragged line between them, as soil laps onto rock, and the colour goes with the winner.
export const HIGH_EDGE = `
{
  float edgeK = 1.0 - smoothstep(30.0, 90.0, rhDist);
  float sum = rockK + sandK + wetK + snowK + grassK + gravK, bare = max(0.0, 1.0 - sum), big = max(max(max(rockK, sandK), max(wetK, snowK)), max(max(grassK, gravK), bare));
  if (edgeK > 0.0 && big < 0.98) {
    vec4 v = texture2D(uDetail, vWp.xz * 0.21 + 0.13); float rough = clamp((v.g * 0.42 + d2.g * 0.3 + d1.g * 0.18 + d1.r * 0.1 - 0.5) * 1.9 + 0.5, 0.0, 1.0);
    vec4 a = vec4(rockK * (0.35 + 1.3 * rough), sandK * (1.4 - 0.8 * rough), wetK * (1.5 - rough), snowK * (0.6 + 0.8 * d2.r)), b = vec4(grassK * (0.5 + 0.7 * d2.r + 0.5 * v.a), gravK * (0.65 + 0.7 * d1.a), bare * (1.45 - 0.9 * rough), 0.0);
    a *= a; a *= a; b *= b; b *= b;
    float t = max(sum + bare, 0.001) / max(dot(a, vec4(1.0)) + dot(b, vec4(1.0)), 1e-6); a *= t; b *= t;
    vec3 was = rockK * uSoil[0] + sandK * uSoil[5] + wetK * uSoil[6] + snowK * uSoil[7] + grassK * uSoil[4] + gravK * uSoil[3] + bare * uSoil[2];
    vec3 now = a.x * uSoil[0] + a.y * uSoil[5] + a.z * uSoil[6] + a.w * uSoil[7] + b.x * uSoil[4] + b.y * uSoil[3] + b.z * uSoil[2];
    rhTurn = mix(vec3(1.0), clamp(now / max(was, vec3(0.02)), 0.3, 3.0), edgeK);
    rockK = mix(rockK, a.x, edgeK); sandK = mix(sandK, a.y, edgeK); wetK = mix(wetK, a.z, edgeK); snowK = mix(snowK, a.w, edgeK); grassK = mix(grassK, b.x, edgeK); gravK = mix(gravK, b.y, edgeK);
  }
}
`;

// Per kind of ground: how deep its hollows go (metres), in the order of the sheet.
const DEPTH = [0.16, 0.10, 0.07, 0.075, 0.06, 0.03, 0.09, 0.03];

// Before the photos are read for one of the three directions: trace the eye's ray into the height map and move the
// place the photos are read from (pu) to where it lands. Expects pi, w, pu, px, py, and the k of each kind.
export const HIGH_TRACE = `
#ifdef RH_HIGH
{
  float tw[8]; tw[0] = tw[1] = 0.0; tw[int(uRockL)] = rockK * (1.0 - snowK); tw[2] = dirtK; tw[3] = min(gravK, 1.0) * (1.0 - rockK) * (1.0 - snowK); tw[4] = grassK; tw[5] = sandK * (1.0 - rockK); tw[6] = wetK * (1.0 - gravK); tw[7] = snowK;
  float top = 0.0, tl = 0.0; for (int q = 0; q < 8; q++) if (tw[q] > top) { top = tw[q]; tl = float(q); }
  const float TS[8] = float[8](0.55, 0.55, 1.1, 1.3, 1.0, 1.0, 0.8, 0.7);
  const float TD[8] = float[8](${DEPTH.map(d => d.toFixed(3)).join(", ")});
  float reach = uHighOn * smoothstep(0.5, 0.85, top) * smoothstep(0.55, 0.85, w) * (1.0 - smoothstep(12.0, 30.0, rhDist)) * (1.0 - rhPudH);
  if (reach > 0.02) {
    float ts = TS[int(tl)], deep = TD[int(tl)] * reach;
    vec3 ray = (vWp - cameraPosition) / rhDist;
    vec3 ax = abs(rhWn);
    float an = pi == 0 ? ax.y : (pi == 1 ? ax.x : ax.z);
    vec2 rt = pi == 0 ? ray.xz : (pi == 1 ? ray.zy : ray.xy), su = pi == 0 ? uSun.xz : (pi == 1 ? uSun.zy : uSun.xy);
    float into = max(-dot(ray, rhWn), 0.16);
    vec2 run = rt * an / into * deep * 0.34;      // how far the photo slides by the bottom of the deepest hollow
    float n = floor(mix(22.0, 9.0, into)), st = 1.0 / n, at = 0.0, h = 1.0, was = 1.0; vec2 tx = px * ts, ty = py * ts;
    for (int q = 0; q < 22; q++) {
      h = textureGrad(uRelief, vec3((pu + run * at) * ts, tl), tx, ty).b;
      if (1.0 - at <= h || float(q) >= n) break;
      was = h; at += st;
    }
    { float a = h - (1.0 - at), b = (1.0 - at + st) - was; at = max(0.0, at - st * clamp(a / max(a + b, 0.001), 0.0, 1.0)); }
    pu += run * at;
    h = 1.0 - at;
    rhCav = mix(rhCav, 0.5 + 0.62 * smoothstep(0.0, 0.75, h), reach * w);
    float up = dot(uSun, rhWn);
    if (up > 0.05) {      // and from there up towards the sun: what stands in the way throws its shadow here
      vec2 go = su * an / max(up, 0.2) * deep * 0.34; float hid = 0.0;
      for (int q = 1; q <= 6; q++) { float u = float(q) / 6.0 * (1.0 - h); hid = max(hid, textureGrad(uRelief, vec3((pu + go * u) * ts, tl), tx, ty).b - h - u); }
      rhMicro = mix(rhMicro, 1.0 - smoothstep(0.02, 0.2, hid), reach * w);
    }
  }
}
#endif
`;

// Bare rock wears a whole cliff face, 13 to 20 m across: cracks, slabs and stains far bigger than the close photo holds.
// Expects c, pn, and the same names as above; runs after the loop.
export const HIGH_CLIFF = `
#ifdef RH_HIGH
float cliffK = rockK * smoothstep(0.4, 0.8, rockK) * (1.0 - snowK) * uHighOn * (1.0 - smoothstep(260.0, 420.0, rhDist));
if (cliffK > 0.02) {
  float sand = step(0.5, uRockL), cl = 9.0 - sand, cs = mix(0.062, 0.076, sand); vec3 cc = vec3(0.0), cn = vec3(0.0); float cw = 0.0;
  vec3 pw3 = pow(abs(rhWn), vec3(4.0)); pw3 /= pw3.x + pw3.y + pw3.z;
  vec3 ex = dFdx(vWp) * cs, ey = dFdy(vWp) * cs, bent = vWp + vec3(d3.g, 0.0, d3.r) * 5.0;
  for (int q = 0; q < 3; q++) {
    float k = q == 0 ? pw3.y : (q == 1 ? pw3.x : pw3.z); if (k < 0.04) continue;
    vec2 u = (q == 0 ? bent.xz : (q == 1 ? bent.zy : bent.xy)) * cs, ux = q == 0 ? ex.xz : (q == 1 ? ex.zy : ex.xy), uy = q == 0 ? ey.xz : (q == 1 ? ey.zy : ey.xy);
    cc += k * textureGrad(uPhoto, vec3(u, cl), ux, uy).rgb * 1.992;
    vec2 r = textureGrad(uRelief, vec3(u, cl), ux, uy).rg - 0.5; cw += k;
    cn += k * (q == 0 ? vec3(r.x, 0.0, -r.y) : (q == 1 ? vec3(0.0, -r.y, r.x) : vec3(r.x, -r.y, 0.0)));
  }
  cc /= max(cw, 0.001); cliffK *= mix(0.55, 1.0, 1.0 - smoothstep(0.7, 0.95, rhWn.y));
  c *= mix(vec3(1.0), cc, cliffK * 0.85); rhN += cn.xz * cliffK * 1.9; rhNy += cn.y * cliffK * 1.9;
}
#endif
`;

// A paved road (js/track.js, js/town.js, js/playground.js): the grain of real asphalt, and thirty metres at a time of its
// stains, cracks and old skid marks, laid by place over the drawn surface and its lines. Standard material only.
export function roadLook(material) {
  const load = (f, aniso) => { const t = new THREE.TextureLoader().load(new URL("../textures/high/" + f, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; };
  const pics = [load("road.webp", 16), load("road-shape.jpg", 8), load("road-wear.webp", 16)], prev = material.onBeforeCompile;
  material.addEventListener("dispose", () => { for (const t of pics) t.dispose(); });
  const on = { value: 0 }, wait = setInterval(() => { if (pics.every(t => t.image && t.image.complete)) { on.value = 1; clearInterval(wait); } }, 200); setTimeout(() => clearInterval(wait), 60000);
  material.onBeforeCompile = (sh, r) => { if (prev) prev.call(material, sh, r);
    sh.uniforms.uRoad = { value: pics[0] }; sh.uniforms.uRoadN = { value: pics[1] }; sh.uniforms.uWear = { value: pics[2] }; sh.uniforms.uRoadOn = on; underUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoadW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoadW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uRoad, uRoadN, uWear; uniform float uRoadOn; varying vec3 vRoadW; float rhPaint = 0.0, rhWear = 1.0;" + UNDER_GLSL)
      .replace("#include <map_fragment>", `#include <map_fragment>
      if (uRoadOn > 0.5) {
        vec2 q = vRoadW.xz; rhPaint = smoothstep(0.25, 0.6, max(diffuseColor.r, diffuseColor.g));
        float grit = texture2D(uRoad, q * 0.62).r * 1.992, wide = texture2D(uRoad, mat2(0.8, 0.6, -0.6, 0.8) * q * 0.137).r * 1.992;
        rhWear = texture2D(uWear, q * 0.033).r * 1.992 * mix(1.0, texture2D(uWear, mat2(0.6, 0.8, -0.8, 0.6) * q * 0.0121 + 0.4).r * 1.992, 0.6);
        diffuseColor.rgb *= mix(1.0, grit, 0.7) * mix(1.0, wide, 0.15) * mix(1.0, rhWear, mix(0.95, 0.5, rhPaint));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10), rhPaint * smoothstep(0.98, 0.72, grit * rhWear) * 0.55);      // paint worn off the high stones
      }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (uRoadOn > 0.5) roughnessFactor = clamp(roughnessFactor + (rhWear - 1.0) * 0.5 - 0.06, 0.35, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      if (uRoadOn > 0.5) { vec2 n = (texture2D(uRoadN, vRoadW.xz * 0.62).rg - 0.5) * 1.5 * (1.0 - 0.6 * rhPaint); normal = normalize(normal + (viewMatrix * vec4(n.x, 0.0, -n.y, 0.0)).xyz); }`)
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\n{ float u = 1.0 - rhUnder(vRoadW); reflectedLight.indirectDiffuse *= u; reflectedLight.indirectSpecular *= u; reflectedLight.directDiffuse *= u; }");
  };
  material.needsUpdate = true;
}
