// The plants of the High graphics: cards that wear photographs of real scanned branches, on real trunks (Poly Haven, CC0;
// made by tools/rig-hero/plants-high.py). Fetched only on High. js/scenery.js plants its usual plants until they are here,
// and again wherever a kind has no scanned twin.
import * as THREE from "../vendor/three.module.min.js";
import { SHADE_GLSL, STIR_GLSL, shadeUniforms } from "./hill-shade.js";
import { POCKET, letGo } from "./quality.js";

const BARKS = 3, MEAN = 0.3;       // the pictures are all brought to this brightness; the plant's own colour is on its corners
const LEAVES = { value: null }, LEAVES_N = { value: null }, BARK = { value: null }, BARK_N = { value: null };
const at = f => new URL("../textures/high/" + f, import.meta.url);
const picture = async (f, most) => { const r = await fetch(at(f)); if (!r.ok) throw new Error(f + " " + r.status); return createImageBitmap(await r.blob(), Object.assign({ colorSpaceConversion: "none", premultiplyAlpha: "none" }, most ? { resizeWidth: most, resizeHeight: most, resizeQuality: "high" } : null)); };

const WILD = { value: null }, WILD_CUT = { value: new Float32Array(128).fill(.5) };
const EXTRA = { value: null }, SPRAY_CUT = { value: new Float32Array(128).fill(.5) };
let trees;
let loading = null;
// Resolves to `{ geo(type, v, low) }`, or to null with no connection.
export function highPlants(aniso = 8) {
  return loading || (loading = Promise.all([fetch(at("plants.bin")).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), sheet("leaves.webp", true, aniso), sheet("leaves-n.webp", false, aniso), stack("bark-", true, aniso), stack("bark-n-", false, aniso), import("./trees-high.js").then(async mod => { trees = mod; [EXTRA.value,WILD.value] = await Promise.all([mod.treeSheet(aniso,SPRAY_CUT.value),mod.wildSheet(aniso,WILD_CUT.value)]); })])
    .then(([bin, a, b, c, d]) => { LEAVES.value = a; LEAVES_N.value = b; BARK.value = c; BARK_N.value = d; return new Plants(bin); })
    .catch(() => (loading = null)));
}
async function sheet(name, color, aniso) {
  const t = letGo(new THREE.Texture(await picture(name, POCKET && name === "leaves.webp" ? 2048 : 0))); t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso;
  if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
async function stack(name, color, aniso) {
  const ims = await Promise.all(Array.from({ length: BARKS }, (_, i) => picture(name + i + ".webp"))), n = ims[0].width, all = new Uint8Array(n * n * 4 * BARKS);
  const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d", { willReadFrequently: true });
  ims.forEach((im, i) => { g.drawImage(im, 0, 0); im.close(); all.set(g.getImageData(0, 0, n, n).data, i * n * n * 4); });
  c.width = c.height = 0; const t = letGo(new THREE.DataArrayTexture(all, n, n, BARKS)); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso;
  if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

// A trunk is as thick as the old one, since that is what a rig comes up against: thickest at the foot, by nothing at the top.
function trunk(g) {
  const p = g.attributes.position, u = g.attributes.luv, q = []; for (let i = 0; i < p.count; i++) if (u.getX(i) < -1.5 && p.getY(i) > 0.15 && p.getY(i) < 1.6) q.push([p.getX(i), p.getZ(i)]);
  if (q.length < 3) return 0; const x = q.reduce((a, b) => a + b[0], 0) / q.length, z = q.reduce((a, b) => a + b[1], 0) / q.length;
  const r = q.map(a => Math.hypot(a[0] - x, a[1] - z)).sort((a, b) => a - b); return r[r.length >> 1];
}
function stout(g, old) {
  const more = trunk(old) - trunk(g); if (more <= 0.005 || !trunk(g)) return;
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.luv; g.computeBoundingBox(); const H = g.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) if (u.getX(i) < -1.5) { const d = more * Math.max(0, 1 - p.getY(i) / (H * 0.9)); p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i), p.getZ(i) + n.getZ(i) * d); }
}

// the old sheet's pictures (js/scenery.js leafAtlas) and the new ones that stand in for them
const TWIN = [4, 0, 15, 2, 9, 11, 15];
const GROUND = { tuft: 1, clump: 1, reed: 1, fern: 1 };      // these take their colour from where they stand
// A scanned tree is shared by many instances. Bake the light lost under
// its own crown once, in the existing colour attribute. Use a vertical
// envelope per height slice so the top of a fir doesn't read as a dark core.
function shapeTree(g, type, far, variant) {
  const { position: p, normal: n, color: c, luv: uv } = g.attributes;
  const conifer = type === "fir" || type === "pine" || type === "spruce";
  if (!conifer && !["oak", "aspen", "juniper", "pinyon"].includes(type)) return;
  g.computeBoundingBox();
  const H = g.boundingBox.max.y;
  if (H < 2.5) return;
  const widths = new Float32Array(12), out = new THREE.Vector3();
  let bottom = H, foot = 0, count = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i));
    if (uv.getX(i) >= 0) {
      bottom = Math.min(bottom, y);
      const j = Math.floor(11 * Math.max(0, y) / H);
      for (let k = Math.max(0, j - 1); k <= Math.min(11, j + 1); k++) widths[k] = Math.max(widths[k], r);
    } else if (uv.getX(i) < -1.5 && y < 0.45 && r < 0.8) {
      foot += r; count++;
    }
  }
  foot /= Math.max(1, count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    let light = 1, warmth = 0;
    if (uv.getX(i) >= 0) {
      const layer = Math.max(0, y / H) * 11, j = Math.floor(layer);
      const width = THREE.MathUtils.lerp(widths[j], widths[Math.min(11, j + 1)], layer - j);
      const rim = Math.min(1, r / Math.max(width, 0.1));
      const sky = THREE.MathUtils.smoothstep(y, bottom, H);
      const exposed = 0.55 * rim + 0.45 * sky;
      light = 0.70 + exposed * 0.47;
      warmth = (exposed - 0.53) * 0.27;
      // Give clumps some of the crown's curvature without losing the
      // photographed normals or changing the cutout on either side.
      out.set(x, (y - H * 0.46) * 0.43, z).normalize();
      out.multiplyScalar(conifer ? 0.19 : 0.32);
      out.set(out.x + n.getX(i), out.y + n.getY(i), out.z + n.getZ(i)).normalize();
      n.setXYZ(i, out.x, out.y, out.z);
    } else if (uv.getX(i) < -1.5) {
      const base = 1 - THREE.MathUtils.smoothstep(y, 0, 1.05);
      light = 1 - 0.29 * base;
      // Only the bottom of the scanned stem. Ridges die out below the
      // first branches. Leave the straight far silhouette alone.
      if (!far && foot > 0.06 && r < foot * 2.1 && base > 0) {
        const a = Math.atan2(z, x) + variant;
        const ridge = Math.max(0, Math.sin(5 * a + Math.sin(3 * a))) ** 2;
        const k = 1 + base * base * (0.08 + 0.29 * ridge);
        p.setXYZ(i, x * k, y - 0.12 * base * base, z * k);
      }
    }
    c.setXYZ(i, c.getX(i) * light * (1 + warmth), c.getY(i) * light, c.getZ(i) * light * (1 - warmth));
  }
  g.computeBoundingBox();
}

class Plants {
  constructor(bin) {
    const n = new DataView(bin).getUint32(0, true); this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))); this.bin = bin; this.start = 4 + n; CUT.value.set(this.head.cut);
  }
  custom(type) { return ["canopy","kapok","cecropia","acai","banana","scots"].includes(type); }
  has(type) { return this.custom(type) || type === "birch" || type !== "cut" && type in this.head; }
  far(type) { return this.custom(type) || type === "birch" || this.head[type][1].length > 0; }
  // `old`: the plant this one stands in for, whose height it keeps (a trunk is hit, and flown over, where the old one was)
  geo(type, v, low, old, trail = false) {
    if (this.custom(type)) return trees.rainTree(this.dress(old.clone()),type,v,low);
    if (type === "birch") return trees.refine(this.dress(old.clone()), type, v, low);
    const list = this.head[type][low ? 1 : 0], k = v % list.length, [nv, ni, size] = list[k]; let o = this.start + list[k][3];
    const take = (T, n) => { const a = new T(this.bin, o, n); o += (n * T.BYTES_PER_ELEMENT + 3) & ~3; return a; };
    const p = take(Int16Array, nv * 3), nor = take(Int8Array, nv * 3), c = take(Uint8Array, nv * 3), u = take(Int16Array, nv * 2), f = take(Uint8Array, nv), i = take(Uint16Array, ni);
    const P = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = new Float32Array(nv * 2), dim = GROUND[type] ? 0.55 : 1;
    for (let j = 0; j < P.length; j++) { P[j] = p[j] / 32767 * size; C[j] = (c[j] / 255) ** 2 * dim; }
    for (let j = 0; j < U.length; j++) U[j] = u[j] / 8191;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor.slice(), 3, true)); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    g.setAttribute("luv", new THREE.BufferAttribute(U, 2)); g.setAttribute("flex", new THREE.BufferAttribute(f.slice(), 1, true)); g.setIndex(new THREE.BufferAttribute(i.slice(), 1));
    if (old) {
      g.computeBoundingBox(); if (!old.boundingBox) old.computeBoundingBox();
      const a = g.boundingBox, b = old.boundingBox, wide = q => q.max.x - q.min.x + q.max.z - q.min.z, k = b.max.y / a.max.y, w = Math.min(k, wide(b) * 1.25 / wide(a));
      g.scale(w, k, w); if (b.max.y > 2.5) stout(g, old);
    }
    trees.refine(g, type, v, low);
    if (trail) shapeTree(g, type, low, k);
    return g;
  }
  // The near shape with the far one's corners behind it, drawn only into the sun's wide shadow pictures (`thin`, js/scenery.js).
  withThin(near, far) {
    const n = near.attributes.position.count, m = far.attributes.position.count, a = near.index, b = far.index, big = n + m > 65535, i = new (big ? Uint32Array : Uint16Array)(a.count + b.count);
    i.set(a.array); for (let k = 0; k < b.count; k++) i[a.count + k] = b.array[k] + n;
    for (const key of Object.keys(near.attributes)) {
      const p = near.attributes[key], q = far.attributes[key], s = p.itemSize, T = p.array.constructor, all = new T((n + m) * s); all.set(p.array); all.set(q.array, n * s); near.setAttribute(key, new THREE.BufferAttribute(all, s, p.normalized));
    }
    near.setIndex(new THREE.BufferAttribute(i, 1)); near.setDrawRange(0, a.count); near.userData.thin = [a.count, b.count]; return near;
  }
  // a plant with no scanned twin: its own shape, in the new pictures
  groundShape(type,v) { return trees.groundShape(type,v); }
  weather(g,type,v,low) { return trees.weather(g,type,v,low); }
  dress(g, lying = false) {
    const u = g.attributes.luv, c = g.attributes.color, n = u.count, flex = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = u.getX(i), y = u.getY(i); if (x < 0) { if (lying) u.setY(i, 1); continue; }      // (a log's bark runs along it, not up)
      const cx = Math.min(3, Math.floor(x * 4)), cy = Math.min(1, Math.floor(y * 2)), t = TWIN[cy * 4 + cx] ?? 4, fx = x * 4 - cx, fy = y * 2 - cy;
      u.setXY(i, (t % 4 + fx) / 4, ((t >> 2) + fy) / 4); c.setXYZ(i, c.getX(i) * 0.55, c.getY(i) * 0.55, c.getZ(i) * 0.55); flex[i] = 1 - fy;
    }
    g.setAttribute("flex", new THREE.BufferAttribute(flex, 1)); return g;
  }
}

// A small picture of a leaf averages its outline away, and far trees would go thin: the limit for "see-through" is read from
// a list, by picture and by how small it is drawn, that keeps as much of the picture as there was (made with the pictures).
const CUT = { value: new Float32Array(128).fill(0.5) };
const OUTLINE = `
uniform sampler2D uWild;
uniform vec4 uWildCut[32];
vec3 rhPlate(vec2 st,float column) {
  vec2 uv=vec2(column,.755)+fract(st)*.24;
  // Keep wide footprints inside the bark cell, away from wet leaves.
  vec2 dx=dFdx(st)*.24, dy=dFdy(st)*.24;
  float k=min(1.,.0039*inversesqrt(max(1e-12,max(dot(dx,dx),dot(dy,dy)))));
  return textureGrad(uWild,uv,dx*k,dy*k).rgb;
}
uniform sampler2D uExtra;
uniform vec4 uSprayCut[32];
// Limit the footprint on edge-on cards. At very coarse mips a single
// sample otherwise mixes the crown with its neighbour or the bark row.
// Both colour and shadow draws use this exact footprint and border.
vec4 rhSpray(vec2 uv) {
  vec2 st=uv-vec2(2.,step(1.,uv.y));
  vec2 dx=dFdx(st),dy=dFdy(st);
  float width2=max(dot(dx,dx),dot(dy,dy));
  // read one size sharper than usual: the leaves' own size is what keeps a crown from melting into sheets
  float scale=min(.5,.03125*inversesqrt(max(width2,1e-14)));
#ifdef RH_CAST
  // a shadow picture needs the outline only: one plain read at that size, a small part of the cost
  float size=log2(max(1.,2048.*scale*sqrt(width2)));
  vec4 sampleRGBA=uv.y>=1. ? textureLod(uWild,st,size) : textureLod(uExtra,st,size);
#else
  vec4 sampleRGBA=uv.y>=1. ? textureGrad(uWild,st,dx*scale,dy*scale) : textureGrad(uExtra,st,dx*scale,dy*scale);
#endif
  vec2 edge=.5-abs(fract(st*4.)-.5);
  float fade=smoothstep(.0,min(.102,.004+3.*sqrt(width2)),min(edge.x,edge.y));
  return sampleRGBA*fade;
}
float sprayLimit(int i,bool wild) { return wild ? uWildCut[i/4][i%4] : uSprayCut[i/4][i%4]; }
uniform float uCut[128]; float rhCutAt = 0.5;
bool rhGone(float a, vec2 u) {
  if(u.x>1.5) {
    vec2 dx=dFdx(u)*1024., dy=dFdy(u)*1024.;
    float m=clamp(.5*log2(max(dot(dx,dx),dot(dy,dy))+1e-6),0.,6.);
    int tile=int(clamp((u.x-2.)*4.,0.,3.))+4*int(clamp((u.y-step(1.,u.y))*4.,0.,3.));
    int base=tile*8+int(m);
    rhCutAt=mix(sprayLimit(base,u.y>=1.),sprayLimit(base+1,u.y>=1.),fract(m));
    return a<rhCutAt;
  }
   vec2 dx = dFdx(u) * 4096.0, dy = dFdy(u) * 4096.0; float l = clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-6), 0.0, 6.999); int k = (int(clamp(u.y * 4.0, 0.0, 3.0)) * 4 + int(clamp(u.x * 4.0, 0.0, 3.0))) * 8 + int(l); rhCutAt = mix(uCut[k], uCut[k + 1], fract(l)); return a < rhCutAt; }`;
// Wind in three sizes: the whole plant leans, its branches nod, the leaves at their ends tremble.
// Bark charts repeat every 1.25 m. Offset both colour and normal charts
// together, by the same amount on both detail levels of a standing tree.
const BARK_ORIGIN = `
#ifdef USE_INSTANCING_COLOR
  if(luv.x>2.49 && luv.y>.75 && luv.y<1. && instanceColor.r<.19) vLuv.x+=.25;
#endif
#ifdef USE_INSTANCING
  if (luv.x < -5.) vLp.xz += fract(instanceMatrix[3].xz * vec2(.213,.573));
#endif
#if defined(RH_TRAIL_BARK) && defined(USE_INSTANCING)
  if (luv.x > -5.0 && luv.x < -1.5 && luv.y < .5) {
    vec2 root = instanceMatrix[3].xz;
    vLp.xz += fract(root * vec2(.38197, .61803));
    vLp.y += fract(dot(root, vec2(.151, .273))) * 3.7;
  }
#endif
`;
// A distant tile shares a single tree geometry. Seed autumn colour from
// world position so every crown keeps its own colour across that switch.
const FALL_COLOR = `
#if defined(USE_INSTANCING) && (defined(USE_COLOR) || defined(USE_INSTANCING_COLOR))
  if(luv.x>1.5 && luv.y<.25) {
    vec2 root=instanceMatrix[3].xz;
    float season=fract(dot(root,vec2(.37193,.61731)));
    vec3 gold=mix(vec3(.6,.53,.045),vec3(.89,.56,.04),smoothstep(.0,.4,season));
    gold=mix(gold,vec3(.93,.294,.022),smoothstep(.78,1.,season));
    vColor.rgb*=gold;
  }
#endif
`;
const WIND = `
#ifdef USE_INSTANCING
{ float ph = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17, hg = max(position.y, 0.0), gust = 0.65 + 0.35 * sin(uTime * 0.37 + ph * 0.3);
  float sw = (sin(uTime * 1.1 + ph) + 0.5 * sin(uTime * 2.7 + ph * 1.7)) * uAmp * hg * sqrt(hg) * gust; transformed.x += sw; transformed.z += sw * 0.6;
  float q = ph * 5.0 + dot(position, vec3(2.1, 1.3, 1.7));
  transformed.y += flex * gust * uNod * sin(uTime * 2.2 + q); transformed += normal * flex * gust * uNod * 0.35 * sin(uTime * 6.5 + q * 5.0); }
#endif`;

export function highPlantMaterial(amp, nod, time, snowfall) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: time, uAmp: { value: amp }, uNod: { value: nod }, uWild: WILD, uWildCut: WILD_CUT, uExtra: EXTRA, uSprayCut: SPRAY_CUT, uLeaf: LEAVES, uLeafN: LEAVES_N, uBark: BARK, uBarkN: BARK_N, uCut: CUT, uSnowfall: snowfall }); shadeUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime, uAmp, uNod;\nattribute vec2 luv;\nattribute float flex;\nvarying float vExposure;\nvarying vec2 vLuv;\nvarying vec3 vLp, vLn;\nvarying float vShade;\n" + SHADE_GLSL)
      .replace("#include <color_vertex>", "#include <color_vertex>\n" + FALL_COLOR)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvExposure = smoothstep(.12, .56, length(position.xz) / max(1., position.y) + .28 * normal.y + .019 * position.y); vLp = position; vLn = normal; vLuv = luv;\n#ifdef USE_INSTANCING\nvShade = rhShade(vec2(instanceMatrix[3][0], instanceMatrix[3][2]));\n#else\nvShade = rhShade((modelMatrix * vec4(position, 1.0)).xz);\n#endif" + BARK_ORIGIN + WIND + STIR_GLSL);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D uLeaf, uLeafN; uniform sampler2DArray uBark, uBarkN; uniform float uSnowfall;
varying float vExposure; varying vec2 vLuv; varying vec3 vLp, vLn; varying float vShade;
float rhCover = 1.0;     // how much of this pixel the leaf's edge covers: the picture's four samples a pixel share it out
float rhThin = 0.0;      // how much light a leaf lets through
vec3 rhBump = vec3(0.0, 0.0, 1.0); vec2 rhBu = vec2(0.0);
float rhH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float rhN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rhH(i), rhH(i + vec3(1,0,0)), f.x), mix(rhH(i + vec3(0,1,0)), rhH(i + vec3(1,1,0)), f.x), f.y), mix(mix(rhH(i + vec3(0,0,1)), rhH(i + vec3(1,0,1)), f.x), mix(rhH(i + vec3(0,1,1)), rhH(i + vec3(1,1,1)), f.x), f.y), f.z); }` + OUTLINE)
      .replace("#include <color_fragment>", `#include <color_fragment>
diffuseColor.rgb *= vShade;
if (vLuv.x >= 0.0) {
  bool extra=vLuv.x>1.5;
  vec4 t = extra ? rhSpray(vLuv) : texture2D(uLeaf, vLuv); rhGone(t.a, vLuv); rhCover = clamp((t.a - rhCutAt) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0);
  // small in the picture, a spray is as thin as its leaves are: sky shows between them, not a cut-out with a smooth edge
  if (extra) { vec2 q = max(abs(dFdx(vLuv)), abs(dFdy(vLuv))) * 1024.0; rhCover = mix(rhCover, clamp(t.a * 1.25 - 0.06, 0.0, 1.0), 0.75 * smoothstep(0.8, 4.0, max(q.x, q.y))); }
  if (rhCover < 0.05) discard;
  diffuseColor.rgb *= 1. + .115*(1.-vExposure);
  rhThin = !extra || (vLuv.y>=1. && vLuv.y<1.75) ? 1. : vLuv.y>.75 ? 0. : vLuv.y<.25 ? .55 : 1.;      // (gold leaves are pale already: all of it burnt them out)
  if(extra) {
    t.rgb/=max(.08,t.a);
    if((vLuv.y>=1. && vLuv.y<1.75) || vLuv.y<.5 || (vLuv.y<.75 && vLuv.x<2.75)) {
      vec2 slope=clamp((t.rb-.5)*2.28,vec2(-.85),vec2(.85));
      rhBump=normalize(vec3(slope,1.));
      t.rgb=t.g*(vLuv.y<.25 ? vec3(1.1,1.,.72) : vec3(.94,1.,.89));
    }
  } else rhBump=texture2D(uLeafN,vLuv).xyz*2.-1.;
  diffuseColor.rgb *= t.rgb / ${MEAN.toFixed(2)};
  rhBu=vec2(vLuv.x,-vLuv.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.92), uSnowfall * smoothstep(0.12, 0.4, t.g * (0.5 + 0.5 * vLn.y)) * 0.85);
} else if (vLuv.x < -10.5) {
  float blend=smoothstep(.32,.74,abs(normalize(vLn).x));
  // Project onto each face before blending. Interpolating the two UVs
  // pinched the scales into streaks along the diagonal of the trunk.
  float warp=.018*rhN(vLp*8.);
  vec2 front=vLp.xy+warp, side=vLp.zy+warp;
  vec2 a=front*vec2(1.16,.69), b=side*vec2(1.16,.69);
  vec2 c=front*vec2(1.34,.94), d=side*vec2(1.34,.94);
  vec3 old=mix(rhPlate(a,.255),rhPlate(b,.255),blend);
  vec3 young=mix(rhPlate(c,.505),rhPlate(d,.505),blend);
  float peel=smoothstep(2.65,5.6,vLp.y+1.36*(rhN(vLp*3.)-.5));
  rhBu=blend>.5?side:front;
  rhBump=texture(uBarkN,vec3(rhBu,0.)).rgb*2.-1.;
  diffuseColor.rgb*=mix(old,young,peel)*(.72+.48*rhN(vLp*43.));
} else if (vLuv.x < -7.) {
  vec2 st=vec2(dot(vLp.xz,vec2(.79,.61)),vLp.y);
  rhBu=st;
  vec3 grain=texture(uBark,vec3(st*.78,0.)).rgb;
  rhBump=mix(rhBump,texture(uBarkN,vec3(st*.78,0.)).rgb*2.-1.,.48);
  diffuseColor.rgb*=mix(vec3(.67),grain/.3,.56);
  if(vLuv.x > -8.5) {
    float ring=fract(vLp.y*5.7+.18*rhN(vLp*5.));
    diffuseColor.rgb*=.61+.54*smoothstep(.0,.11,ring)-.21*smoothstep(.12,.23,ring);
  } else {
    float damp=rhN(vLp*vec3(4.,1.6,4.))+.19*rhN(vLp*18.)-.09*vLp.y;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.074,.017)*vShade,smoothstep(.52,.84,damp));
  }
} else if (vLuv.x < -5.) {
  vec2 a=vec2(vLp.x*.65,-vLp.y*.62), b=vec2(vLp.z*.65+.37,a.y);
  float blend=smoothstep(.33,.67,abs(vLn.x));
  vec2 uvA=vec2(.003,.753)+fract(a)*vec2(.494,.244);
  vec2 uvB=vec2(.003,.753)+fract(b)*vec2(.494,.244);
  vec3 paper=mix(textureGrad(uExtra,uvA,dFdx(a)*vec2(.494,.244),dFdy(a)*vec2(.494,.244)).rgb,
                 textureGrad(uExtra,uvB,dFdx(b)*vec2(.494,.244),dFdy(b)*vec2(.494,.244)).rgb,blend);
  float foot=1.-smoothstep(.16,1.12,vLp.y+.51*rhN(vLp*vec3(14.,2.,14.))-.22);
  rhBu=mix(a,b,blend);
  vec3 rough=texture(uBark,vec3(rhBu,0.)).rgb;
  rhBump=mix(rhBump,texture(uBarkN,vec3(rhBu,0.)).rgb*2.-1.,foot);
  paper*=mix(vec3(.78,.88,.79),vec3(1.08,1.01,.96),rhN(vLp*vec3(1.6,.75,1.6)));
  diffuseColor.rgb*=mix(paper,rough*vec3(.43,.36,.29),foot);
} else if (vLuv.x < -1.5) {
  float pale = smoothstep(0.3, 0.5, dot(diffuseColor.rgb, vec3(0.333)) / max(vShade, 0.05)), layer = floor(-vLuv.x - 1.5);
  // wrapped round the trunk from two sides
  float side = smoothstep(0.35, 0.65, abs(vLn.x) / (abs(vLn.x) + abs(vLn.z) + 1e-3)); vec2 ua = vec2(vLp.x, vLp.y) * 0.8, ub = vec2(vLp.z + 0.37, vLp.y) * 0.8;
  if (vLuv.y > 0.5) { side = smoothstep(0.35, 0.65, abs(vLn.y) / (abs(vLn.y) + abs(vLn.z) + 1e-3)); ua = vec2(vLp.y, vLp.x) * 0.8; ub = vec2(vLp.z + 0.37, vLp.x) * 0.8; }
  #ifdef RH_TRAIL_BARK
  if (vLuv.y < .5) {
    // Long vertical grain with a shallow twist and uneven growth.
    vec2 bend = sin(vLp.y * vec2(1.27, 2.03) + vLp.xz * .6);
    ua += vec2(.046 * bend.x, .09 * bend.y);
    ub += vec2(.054 * bend.y, .09 * bend.y);
  }
  #endif
  vec3 b = mix(texture(uBark, vec3(ua, layer)).rgb, texture(uBark, vec3(ub, layer)).rgb, side) / ${MEAN.toFixed(2)};
  rhBu = side > 0.5 ? ub : ua; rhBump = mix(texture(uBarkN, vec3(rhBu, layer)).xyz * 2.0 - 1.0, vec3(0.0, 0.0, 1.0), pale);
  float scar = step(0.72, rhN(vec3(vLp.x * 4.0, vLp.y * 11.0, vLp.z * 4.0))) * step(0.35, rhN(vec3(vLp.x * 9.0, vLp.y * 2.0, vLp.z * 9.0)));      // an aspen's white bark, with dark scars across it
  diffuseColor.rgb *= mix(b, vec3((0.92 + 0.14 * rhN(vLp * vec3(46.0, 7.0, 46.0))) * (1.0 - 0.72 * scar)), pale);
} else { float n = rhN(vLp * 5.5) * 0.6 + rhN(vLp * 13.0) * 0.4; diffuseColor.rgb *= 0.62 + 0.76 * n * n * 1.6; }`)
      // the photograph knows which way each leaf of it faces
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
if (rhThin > 0.5) normal *= faceDirection;      // a leaf is lit the same from both sides
if (vLuv.x >= 0.0 || vLuv.x < -1.5) {
  vec3 dp = dFdx(-vViewPosition), dq = dFdy(-vViewPosition); vec2 du = dFdx(rhBu), dv = dFdy(rhBu); float det = du.x * dv.y - du.y * dv.x;
  vec3 T = (dp * dv.y - dq * du.y) * sign(det), B = (dq * du.x - dp * dv.x) * sign(det); T -= normal * dot(T, normal); B -= normal * dot(B, normal); float s = 1.0 / sqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  if (abs(det) > 1e-14) normal = normalize(T * s * rhBump.x * (rhThin > 0.5 ? 0.8 : 1.1) + B * s * rhBump.y * (rhThin > 0.5 ? 0.8 : 1.1) + normal * max(rhBump.z, 0.35));
}`)
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.a = rhCover;")
      // sunlight comes through the leaves: warmer and greener from behind, brightest looking into the sun
      .replace("#include <lights_lambert_pars_fragment>", THREE.ShaderChunk.lights_lambert_pars_fragment.replace("vec3 irradiance = dotNL * directLight.color;", `vec3 irradiance = dotNL * directLight.color;
if (rhThin > 0.5) {
  // directLight.color already includes the cascade shadow. Suppress
  // transmission in indirect light, terrain shadow and dim overcast.
  float sun = smoothstep(.78,.995,vShade) * smoothstep(.85,1.65,directLight.color.g);
  float into = max(dot(-geometryViewDir,directLight.direction),0.);
  float forward = into*into*into;
  float through = saturate(.46-dot(geometryNormal,directLight.direction));
  float rim = mix(.32,1.,vExposure*vExposure);
  irradiance += rhThin * directLight.color * vec3(1.48,1.12,.48) * sun * rim *
                (.34*through+forward*(.8+1.55*forward));
}`));
  };
  m.customProgramCacheKey = () => "plants-high";
  return m;
}
export function highPlantDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uWild = WILD; sh.uniforms.uWildCut = WILD_CUT; sh.uniforms.uExtra = EXTRA; sh.uniforms.uSprayCut = SPRAY_CUT; sh.uniforms.uLeaf = LEAVES; sh.uniforms.uCut = CUT;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 luv;\nvarying vec2 vLuv;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLuv = luv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n#define RH_CAST\nuniform sampler2D uLeaf;\nvarying vec2 vLuv;" + OUTLINE).replace("#include <map_fragment>", "if (vLuv.x >= 0.0 && rhGone(vLuv.x>1.5 ? rhSpray(vLuv).a : texture2D(uLeaf, vLuv).a, vLuv)) discard;");
  };
  m.customProgramCacheKey = () => "plants-high-depth";
  return m;
}
