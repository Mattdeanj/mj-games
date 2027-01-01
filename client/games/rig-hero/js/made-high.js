// High graphics only: the things people made, and the floors of the arenas, close up. The drawn material keeps its own paint,
// lines and lettering; a photo of the real stuff (textures/high/made.webp, fetched only on High) is laid over it by place, a
// fixed size in metres: scratches and rust on steel, pits and stains in concrete, joints in stone, the pattern of tread
// plate. The photo's height turns the light, so ribs and chips catch the sun. The ground's own photos can be used the same
// way (`ground`), traced in depth, for floors that are drawn over the ground (the arenas in the open).
// Looks only: nothing here moves a surface, so what is hit stays what it was.
import * as THREE from "../vendor/three.module.min.js";
import { POCKET, letGo } from "./quality.js";
import { UNDER_GLSL, underUniforms } from "./shine.js";

// The layers of made.webp (tools/rig-hero/made-high.py)
export const MADE = { steel: 0, ribbed: 1, tread: 2, slab: 3, concrete: 4, blocks: 5, crag: 6, planks: 7 };
// ... and of the ground's photos (js/ground-high.js)
export const GROUND = { rock: 0, slickrock: 1, dirt: 2, gravel: 3, grass: 4, sand: 5, mud: 6, snow: 7, sandstone: 8, granite: 9 };
const N = 8, METRES = [2.6, 2.4, 0.9, 3, 3, 3.2, 3.4, 2.2];      // how wide one photo is laid, m

// One sheet for everything that wears it, let go with the last of them.
let sheet = null;
function theSheet() {
  if (sheet) return sheet;
  const size = POCKET ? 512 : 1024, blank = new THREE.DataArrayTexture(new Uint8Array(4).fill(128), 1, 1, 1), s = sheet = { tex: { value: blank }, on: { value: 0 }, n: 0, wait: [] }; blank.needsUpdate = true;
  (async () => {
    const all = new Uint8Array(size * size * 4 * N), c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d", { willReadFrequently: true });
    const [pic, shape] = await Promise.all(["made.webp", "made-shape.jpg"].map(f => fetch(new URL("../textures/high/" + f, import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: "none" }))));
    for (let i = 0; i < N && sheet === s; i++) {
      const at = i * size * size * 4; g.drawImage(pic, 0, i * pic.width, pic.width, pic.width, 0, 0, size, size); const a = g.getImageData(0, 0, size, size).data; all.set(a, at);
      g.drawImage(shape, 0, i * shape.width, shape.width, shape.width, 0, 0, size, size); const b = g.getImageData(0, 0, size, size).data; for (let k = 0; k < b.length; k += 4) all[at + k + 3] = b[k];
      await new Promise(r => setTimeout(r));
    }
    pic.close(); shape.close(); c.width = c.height = 0; if (sheet !== s) return;
    const t = letGo(new THREE.DataArrayTexture(all, size, size, N)); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = POCKET ? 4 : 12; t.needsUpdate = true;
    blank.dispose(); s.tex.value = t; s.on.value = 1; for (const f of s.wait.splice(0)) f();
  })().catch(() => {});      // no connection: the drawn material stays as it is
  return s;
}
function leave(s) { if (--s.n > 0) return; s.tex.value.dispose(); if (sheet === s) sheet = null; }

// Dress a standard material. o:
//   layer    which photo (MADE, or GROUND with `view`)
//   view     the drive's TerrainView: use the ground's photos in place of the made ones
//   wide     metres one photo covers (default: its own size)
//   much     how strongly the photo marks the paint, 0 to 1
//   bump     metres from the lowest to the highest of its surface, for the light
//   deep     metres of depth traced on level ground (floors only)
//   foot     [world height of the floor, metres up, [r, g, b] of the dirt, how much]: splashed and dusty toward the floor
//   turn     1: the photo lies on its side (ribs along instead of up)
//   rust     1: patches where the paint has gone
//   floor    the rig's shade falls on it, and it is stained many metres at a time
//   ready    called when the photos are there (a picture that is drawn only when something changes)
export function madeLook(material, o) {
  const own = o.view, s = own ? null : theSheet(); if (s) { s.n++; material.addEventListener("dispose", function gone() { material.removeEventListener("dispose", gone); leave(s); }); if (o.ready && !s.on.value) s.wait.push(o.ready); }
  const wide = o.wide || (own ? 1.1 : METRES[o.layer]), much = o.much === undefined ? 0.85 : o.much, bump = o.bump === undefined ? 0.012 : o.bump, prev = material.onBeforeCompile, f = o.foot, key = ["made", o.layer, own ? 1 : 0, o.deep ? 1 : 0, f ? 1 : 0, o.turn ? 1 : 0, o.floor ? 1 : 0, o.rust ? 1 : 0].join("-"), was = material.customProgramCacheKey;
  const U = { uMade: own ? own.photo : s.tex, uMadeOn: own ? own.highOn : s.on, uMadeK: { value: new THREE.Vector4(1 / wide, much, bump, o.deep || 0) } }; if (own) U.uMadeN = own.relief; if (f) { U.uFoot = { value: new THREE.Vector3(f[0], f[1], f[3] === undefined ? 0.7 : f[3]) }; U.uFootC = { value: new THREE.Color(...f[2]) }; }
  material.customProgramCacheKey = () => key + (prev ? prev.toString().length : 0) + (was === THREE.Material.prototype.customProgramCacheKey ? "" : was.call(material));
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(material, sh, r); Object.assign(sh.uniforms, U); if (o.floor) underUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMadeP, vMadeN, vMadeW;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      { mat4 mM = modelMatrix;
      #ifdef USE_INSTANCING
        mM = modelMatrix * instanceMatrix;
      #endif
        vec3 mS = vec3(length(mM[0].xyz), length(mM[1].xyz), length(mM[2].xyz));
        vMadeP = transformed * mS + fract(mM[3].xyz * vec3(0.37, 0.0, 0.61)) * 7.0;      // in the thing's own metres, so the marks ride along with it
        vMadeN = normal / max(mS, vec3(1e-4)); vMadeW = (mM * vec4(transformed, 1.0)).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform mediump sampler2DArray uMade; uniform float uMadeOn; uniform vec4 uMadeK; varying vec3 vMadeP, vMadeN, vMadeW; float mdRust = 0.0, mdH = 0.5, mdLum = 1.0, mdFoot = 0.0; vec2 mdSlope = vec2(0.0);
      ${own ? "uniform mediump sampler2DArray uMadeN;" : ""} ${f ? "uniform vec3 uFoot, uFootC;" : ""} ${o.floor ? UNDER_GLSL : ""}
      float mdR(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float mdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mdR(i), mdR(i + vec2(1, 0)), f.x), mix(mdR(i + vec2(0, 1)), mdR(i + vec2(1, 1)), f.x), f.y); }
      #define MD_RUST ${o.rust ? 1 : 0}
      #define MD_L ${o.layer.toFixed(1)}
      float mdHigh(vec2 u, vec2 a, vec2 b) { return ${own ? "textureGrad(uMadeN, vec3(u, MD_L), a, b).b" : "textureGrad(uMade, vec3(u, MD_L), a, b).a"}; }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
      if (uMadeOn > 0.5) {
        vec3 w3 = pow(abs(normalize(vMadeN)), vec3(6.0)); w3 /= w3.x + w3.y + w3.z; vec3 dx = dFdx(vMadeP), dy = dFdy(vMadeP), c = vec3(0.0); float dist = length(vMadeW - cameraPosition) / max(1.0, 0.4 / uMadeK.x), sum = 0.0, h = 0.0; vec2 sl = vec2(0.0);
        for (int q = 0; q < 3; q++) {
          float k = q == 0 ? w3.y : (q == 1 ? w3.x : w3.z); if (k < 0.06) continue;
          vec2 u = q == 0 ? vMadeP.xz : (q == 1 ? vMadeP.zy : vMadeP.xy), a = q == 0 ? dx.xz : (q == 1 ? dx.zy : dx.xy), b = q == 0 ? dy.xz : (q == 1 ? dy.zy : dy.xy);
          if (q > 0) { u.y = -u.y; a.y = -a.y; b.y = -b.y; } u *= uMadeK.x; a *= uMadeK.x; b *= uMadeK.x; ${o.turn ? "u = u.yx; a = a.yx; b = b.yx;" : ""}
          ${own ? "{ mat2 m = mat2(.83, .52, -.62, 1.09); vec2 p = m * u * .8; u += .1 * sin(p) + .03 * sin(p.yx * 2.5); }" : ""}
          ${o.deep ? `if (q == 0 && dist < 26.0) {      // the eye's ray followed down into the hollows
            vec3 ray = normalize(vMadeW - cameraPosition); float into = max(-ray.y, 0.16), n = floor(mix(20.0, 8.0, into)), st = 1.0 / n, at = 0.0, hh = 1.0, hw = 1.0; vec2 run = ray.xz / into * uMadeK.w * uMadeK.x * (1.0 - smoothstep(12.0, 26.0, dist)) * smoothstep(0.5, 0.9, k);
            for (int i = 0; i < 20; i++) { hh = mdHigh(u + run * at, a, b); if (1.0 - at <= hh || float(i) >= n) break; hw = hh; at += st; }
            { float p = hh - (1.0 - at), r = (1.0 - at + st) - hw; at = max(0.0, at - st * clamp(p / max(p + r, 0.001), 0.0, 1.0)); } u += run * at; }` : ""}
          vec4 t = textureGrad(uMade, vec3(u, MD_L), a, b); float hq = ${own ? "mdHigh(u, a, b)" : "t.a"};
          mat2 m = mat2(0.8, 0.6, -0.6, 0.8) * 0.19; vec3 far = textureGrad(uMade, vec3(${own ? "m * u" : "u * 0.19"} + 0.37, MD_L), a * 0.19, b * 0.19).rgb * 1.992;      // its large shapes again, so the repeat does not show as a grid
          c += k * t.rgb * 1.992 * mix(vec3(1.0), far, 0.3 + 0.4 * smoothstep(8.0, 50.0, dist)); h += k * hq; sum += k;
          sl += k * vec2(mdHigh(u + a, a, b) - hq, mdHigh(u + b, a, b) - hq);
        }
        c /= max(sum, 1e-3);
        #if MD_RUST
        { vec2 g = vec2(vMadeP.x + vMadeP.z, vMadeP.y); float n = mdN(g * vec2(1.1, 0.5)) * 0.5 + mdN(g * vec2(4.7, 1.3) + 3.0) * 0.3 + mdN(g * 13.0) * 0.2, edge = smoothstep(0.58, 0.72, n + (h / max(sum, 1e-3) - 0.5) * 0.25); vec3 r = mix(vec3(0.16, 0.055, 0.022), vec3(0.33, 0.13, 0.05), mdN(g * 31.0)); mdRust = edge; c *= mix(1.0, 0.75 + 0.4 * mdN(g * 0.6 + 8.0), 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, r, edge * 0.85); }
        #endif
        mdH = h / max(sum, 1e-3); mdSlope = sl / max(sum, 1e-3) * (1.0 - smoothstep(25.0, 70.0, dist)); mdLum = dot(c, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb *= mix(vec3(1.0), c, uMadeK.y) * mix(1.0, 0.72 + 0.5 * mdH, ${own ? "0.9" : "0.35"});
        ${o.floor || o.deep ? `{ vec2 p = vMadeW.xz; float st = mdN(p * 0.07) * 0.5 + mdN(p * 0.23 + 4.0) * 0.3 + mdN(p * 0.9 + 9.0) * 0.2; diffuseColor.rgb *= mix(0.66, 1.2, smoothstep(0.28, 0.66, st + (mdH - 0.5) * 0.12)); }      // older and newer, damp and dry, many metres at a time` : ""}
        ${f ? `{ float up = clamp((vMadeW.y - uFoot.x) / uFoot.y, 0.0, 1.0), ragged = mdH * 0.5 + mdLum * 0.35 + 0.12 * sin(vMadeW.x * 1.7 + vMadeW.z * 1.3) + 0.08 * sin(vMadeW.x * 4.9 - vMadeW.z * 4.1); mdFoot = uFoot.z * (1.0 - smoothstep(0.15, 0.75, up + (ragged - 0.45) * 0.7)); diffuseColor.rgb = mix(diffuseColor.rgb, uFootC * (0.7 + 0.5 * mdH), mdFoot); }` : ""}
      }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (uMadeOn > 0.5) roughnessFactor = clamp(roughnessFactor + (1.0 - mdLum) * 0.55 + (mdFoot + mdRust) * 0.5, 0.06, 1.0);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nif (uMadeOn > 0.5) metalnessFactor *= (1.0 - mdFoot) * (1.0 - mdRust) * clamp(1.0 - abs(mdLum - 1.0) * 0.6, 0.0, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      if (uMadeOn > 0.5) { vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); det *= faceDirection; vec2 s2 = mdSlope * uMadeK.z * (1.0 - 0.6 * mdFoot);
        vec3 g = sign(det) * (s2.x * r1 + s2.y * r2), bent = abs(det) * normal + g; if (dot(bent, bent) > 1e-20) normal = normalize(mix(normal, normalize(bent), 0.92)); }`);
    if (o.floor) sh.fragmentShader = sh.fragmentShader.replace("#include <aomap_fragment>", "#include <aomap_fragment>\n{ float u = 1.0 - rhUnder(vMadeW); reflectedLight.indirectDiffuse *= u; reflectedLight.indirectSpecular *= u; reflectedLight.directDiffuse *= u; }");
  };
  material.needsUpdate = true; return material;
}
