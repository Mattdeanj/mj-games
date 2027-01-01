// The clouds of the High graphics: heaps with real depth, lit through by the sun, worked out into a picture of the whole sky
// a small square a frame. The sky dome (js/scenery.js buildSky) looks that picture up, slid along by the wind, so a frame
// pays for next to nothing; every half minute a fresh one, in which the clouds have changed shape, fades in over it.
import * as THREE from "../vendor/three.module.min.js";

const GRID = 16, TILES = GRID * GRID, EVERY = 30, FADE = 6;      // squares across, seconds between pictures, seconds to fade
const NOISE = 96, BASE = 1300, WIND = new THREE.Vector2(9, 3.2);      // height of the cloud floor (m) and the wind up there (m/s)

const HEAPS = { slickrock: 0.3, desert: 0.27, prairie: 0.4, socal: 0.2 };      // how much cloud stands in a clear day's sky

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
// A block of noise that repeats: r billows (lumps on lumps), g and a small lumps to fray the edges with, b broad drifts.
const NOISE_FRAG = `precision highp float; varying vec2 vUv; uniform float uZ;
vec3 h3(vec3 p, float n) { p = mod(p, n); p = fract(p * vec3(0.1031, 0.1030, 0.0973) + n * 0.013); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float worley(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i; float d = 1.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), q = o + h3(i + o, n) - f; d = min(d, dot(q, q)); } return 1.0 - sqrt(d); }
float grad(vec3 i, vec3 f, vec3 o, float n) { return dot(h3(i + o, n) * 2.0 - 1.0, f - o); }
float perlin(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(grad(i, f, vec3(0, 0, 0), n), grad(i, f, vec3(1, 0, 0), n), u.x), mix(grad(i, f, vec3(0, 1, 0), n), grad(i, f, vec3(1, 1, 0), n), u.x), u.y),
             mix(mix(grad(i, f, vec3(0, 0, 1), n), grad(i, f, vec3(1, 0, 1), n), u.x), mix(grad(i, f, vec3(0, 1, 1), n), grad(i, f, vec3(1, 1, 1), n), u.x), u.y), u.z); }
void main() { vec3 p = vec3(vUv, uZ);
  float w4 = worley(p, 4.0), w8 = worley(p, 8.0), w16 = worley(p, 16.0), w32 = worley(p, 32.0);
  float pf = perlin(p, 4.0) + 0.5 * perlin(p, 8.0) + 0.25 * perlin(p, 16.0), lumps = w4 * 0.625 + w8 * 0.25 + w16 * 0.125;
  float billow = clamp(mix(lumps, 1.0, clamp(pf * 0.6 + 0.5, 0.0, 1.0)), 0.0, 1.0);
  gl_FragColor = vec4(clamp((billow - 0.45) / 0.55, 0.0, 1.0), w8 * 0.625 + w16 * 0.25 + w32 * 0.125, clamp((perlin(p, 3.0) + 0.5 * perlin(p, 6.0)) * 0.75 + 0.5, 0.0, 1.0), w16 * 0.65 + w32 * 0.35); }`;

// r sunlight, g skylight, b how far off, each times how solid (a) it is there
const MARCH = `precision highp float; precision highp sampler3D; varying vec2 vUv; uniform sampler3D uNoise; uniform vec3 uDir; uniform vec2 uGo; uniform float uAge, uGrey, uCover;
const float R = 6.36e6;
float deckTop() { return mix(2300.0, 1000.0, uGrey); }
float shell(float dy, float h) { float b = R * dy; return (2.0 * R * h + h * h) / (b + sqrt(b * b + 2.0 * R * h + h * h)); }
float thick(vec3 p, bool fine) {
  float h = (p.y + dot(p.xz, p.xz) / (2.0 * R) - ${BASE.toFixed(1)}) / deckTop(); if (h < 0.0 || h > 1.0) return 0.0;
  p.xz -= uGo; float broad = texture(uNoise, vec3(p.xz / 21000.0, 0.31)).b, mid = texture(uNoise, vec3(p.zx / 7600.0, 0.77)).b;
  float cover = clamp((broad * 0.55 + mid * 0.45 - 0.5) * 2.6 + uCover, 0.0, 1.0);
  // flat floors, heaped tops: the more cloud there is over a spot, the taller it stands
  float tall = mix(0.16, 1.0, cover * cover), shape = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(tall * 0.35, tall, h));
  float b = texture(uNoise, p / 2700.0 + vec3(0.0, uAge, 0.0)).r * shape, d = clamp((b - (1.0 - cover)) / max(cover, 0.05), 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  if (fine) { vec4 e = texture(uNoise, p / 640.0 + vec3(uAge * 2.0, 0.0, 0.0)); float fray = mix(1.0 - e.g, e.g, clamp(h * 6.0, 0.0, 1.0)) * 0.62 + (1.0 - texture(uNoise, p / 170.0).a) * 0.22; d = clamp((d - fray * (1.0 - d * 0.6)) / (1.0 - fray), 0.0, 1.0); }
  return d * mix(0.55, 1.0, h);
}
float hg(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
void main() {
  vec2 q = (vUv * 2.0 - 1.0) * 1.04; float rr = dot(q, q); if (rr > 1.09) { gl_FragColor = vec4(0.0); return; }
  vec3 d = vec3(2.0 * q.x, 1.0 - rr, 2.0 * q.y) / (1.0 + rr); d.y = max(d.y, 0.004); d = normalize(d);
  float a = shell(d.y, ${BASE.toFixed(1)}), b = min(shell(d.y, ${BASE.toFixed(1)} + deckTop()), a + 14000.0), n = 96.0, st = (b - a) / n;
  float T = 1.0, sun = 0.0, sky = 0.0, far = 0.0, w = 0.0, c = dot(d, uDir), t = a + st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 L = normalize(vec3(uDir.x, max(uDir.y, 0.12), uDir.z)); float phase = mix(hg(c, 0.72) * 0.55 + 0.25, hg(c, -0.2), 0.45), soft = mix(hg(c, 0.3), 1.0, 0.5);
  for (float i = 0.0; i < n; i++) {
    vec3 p = d * t; float k = thick(p, true);
    if (k > 0.002) {
      float s = 0.0, l = 45.0, at = 0.0; for (int j = 0; j < 6; j++) { at += l; s += thick(p + L * at, j < 2) * l; l *= 1.75; }
      float ext = k * 0.04, od = s * 0.03, tr = exp(-ext * st), h = clamp((p.y + dot(p.xz, p.xz) / (2.0 * R) - ${BASE.toFixed(1)}) / deckTop(), 0.0, 1.0);
      // light straight from the sun, and light that has bounced about inside and come out softer
      float lit = exp(-od) * phase + 0.55 * exp(-od * 0.28) * soft + 0.22 * exp(-od * 0.07); lit *= 1.0 - 0.45 * exp(-k * 9.0) * (1.0 - max(c, 0.0));
      float e = T * (1.0 - tr); sun += e * lit; sky += e * mix(0.38, 1.0, sqrt(h)); far += e * t; w += e; T *= tr; if (T < 0.01) break;
    }
    t += st;
  }
  gl_FragColor = vec4(sun, sky, w * (1.0 - exp(-(w > 0.0 ? far / w : 0.0) / 26000.0)), 1.0 - T);
}`;

// what the dome does with it (in place of its flat deck of cloud)
const LOOK = `
  #define RH_AT(tex, go) texture2D(tex, rhSky(d, go))
  if (d.y > 0.0) {
    vec4 v = mix(RH_AT(uSkyA, uGoA), RH_AT(uSkyB, uGoB), uSkyMix); float fade = smoothstep(0.0, 0.05, d.y) * uSkyOn;
    vec3 sunny = mix(uW, uS, 0.4) * mix(0.86, 0.5, uCloud), air = mix(mix(uH, uZ, 0.35), uW * dot(uH, vec3(0.333)), 0.35) * mix(0.62, 0.95, uCloud);
    float o = max(v.a, 1e-3); vec3 cc = sunny * v.r / o + air * v.g / o;
    cc = mix(cc, uH * 1.02, clamp(v.b / o, 0.0, 1.0)); c = mix(c, cc, v.a * fade);
  }`;
const LOOK_HEAD = `
uniform sampler2D uSkyA, uSkyB; uniform vec2 uGoA, uGoB; uniform float uSkyMix, uSkyOn;
vec2 rhSky(vec3 d, vec2 go) { d = normalize(vec3(d.x - go.x * d.y, max(d.y, 0.004), d.z - go.y * d.y)); return d.xz / (1.0 + d.y) / 1.04 * 0.5 + 0.5; }
`;

export class Clouds {
  // `sky`: what buildSky made; `size`: how many pixels across the picture is. The dome keeps its own clouds until the first picture is whole.
  constructor(renderer, sky, biome, still, size = 2048) {
    this.r = renderer; this.size = size; this.still = still; this.biome = biome; this.t = 0; this.tile = 0; this.shown = -1; this.wait = 0; this.age = [0, 0]; this.mix = 0;
    const full = f => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false, uniforms: {} });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.noise = new THREE.WebGL3DRenderTarget(NOISE, NOISE, NOISE, { depthBuffer: false }); const N = this.noise.texture; N.wrapS = N.wrapT = N.wrapR = THREE.RepeatWrapping; N.minFilter = N.magFilter = THREE.LinearFilter; N.generateMipmaps = false;
    this.nm = full(NOISE_FRAG); this.nm.uniforms.uZ = { value: 0 }; this.slice = 0;
    this.pics = [0, 1].map(() => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
    const S = sky.S, grey = S.cloud || 0; this.mm = full(MARCH);
    this.mm.uniforms = { uNoise: { value: N }, uDir: { value: sky.sunDir }, uGo: { value: new THREE.Vector2() }, uAge: { value: 0 }, uGrey: { value: grey }, uCover: { value: grey ? 1.12 : HEAPS[biome] ?? 0.42 } };
    const m = sky.dome.material, U = m.uniforms; this.U = U;
    Object.assign(U, { uSkyA: { value: this.pics[0].texture }, uSkyB: { value: this.pics[1].texture }, uGoA: { value: new THREE.Vector2() }, uGoB: { value: new THREE.Vector2() }, uSkyMix: { value: 0 }, uSkyOn: { value: 0 } });
    m.fragmentShader = m.fragmentShader.replace("void main()", LOOK_HEAD + "void main()").replace("c = mix(c, cc, dn * fade", "c = mix(c, cc, (1.0 - uSkyOn) * dn * fade").replace("c = mix(uH * 0.9, c, smoothstep(-0.08", LOOK + "\n        c = mix(uH * 0.9, c, smoothstep(-0.08"); m.needsUpdate = true;
  }
  // Another time of day or weather: the picture is worked out afresh, and the dome shows its own clouds until it is whole.
  again(sky) { const grey = sky.S.cloud || 0, u = this.mm.uniforms; u.uGrey.value = grey; u.uCover.value = grey ? 1.12 : HEAPS[this.biome] ?? 0.42; this.tile = 0; this.shown = -1; this.wait = 0; this.U.uSkyOn.value = 0; }
  _draw(mat, to, layer) { this.quad.material = mat; this.r.setRenderTarget(to, layer); this.r.render(this.scene, this.cam); }
  // `n`: squares to work out in this call (the first picture is hurried along)
  update(dt, n = this.shown < 0 ? 6 : 1) {
    const r = this.r, U = this.U, was = r.getRenderTarget(), auto = r.autoClear; dt = Math.min(dt, 0.1); if (!this.still) this.t += dt;
    r.autoClear = false;
    if (this.slice < NOISE) { for (let k = 0; k < 6 * n && this.slice < NOISE; k++, this.slice++) { this.nm.uniforms.uZ.value = (this.slice + 0.5) / NOISE; this._draw(this.nm, this.noise, this.slice); } r.setRenderTarget(was); r.autoClear = auto; return; }
    if (this.tile < TILES) {
      const i = this.shown < 0 ? 0 : 1 - this.shown, p = this.pics[i], u = this.mm.uniforms, w = this.size / GRID;
      if (!this.tile) { this.age[i] = this.t; u.uGo.value.copy(WIND).multiplyScalar(this.t); u.uAge.value = this.t * 0.0011; }
      p.scissorTest = true; for (let k = 0; k < n && this.tile < TILES; k++, this.tile++) { p.scissor.set(this.tile % GRID * w, Math.floor(this.tile / GRID) * w, w, w); this._draw(this.mm, p); } p.scissorTest = false;
      if (this.tile === TILES) { this.last = this.shown; this.shown = i; this.fade = 0; this.wait = 0; if (this.last < 0) U.uSkyMix.value = i; }
    } else {
      this.fade += dt; const f = this.still ? 1 : Math.min(1, this.fade / FADE), s = f * f * (3 - 2 * f);
      if (this.last < 0) U.uSkyOn.value = Math.min(1, this.still ? 1 : this.fade / 1.5); else U.uSkyMix.value = this.shown ? s : 1 - s;
      if (!this.still && (this.wait += dt) > EVERY) this.tile = 0;
    }
    // the wind carries each picture on from the moment it was made
    [U.uGoA, U.uGoB].forEach((q, i) => q.value.copy(WIND).multiplyScalar((this.t - this.age[i]) / (BASE + 350)));
    r.setRenderTarget(was); r.autoClear = auto;
  }
  dispose() { this.noise.dispose(); for (const p of this.pics) p.dispose(); this.nm.dispose(); this.mm.dispose(); this.quad.geometry.dispose(); }
}
