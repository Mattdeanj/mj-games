// What the Kingdom of Rosemere (js/kingdom.js) is built of: a castle, a village, tents, hedges. Every wall, roof and window is one shape with one material:
// the stones, the timber, the tiles and the leaded glass are worked out in the graphics chip from where a point is on its wall, in metres (`uv`), and what the
// wall is made of (`aKind`). Nothing is downloaded, there are no pictures to keep in memory, and a whole site is one thing to draw.
// The designs are this game's own, after stone castles and half-timbered towns in general and nobody's in particular.
import * as THREE from "../vendor/three.module.min.js";

export const PLAIN = 0, STONE = 1, TIMBER = 2, TILES = 3, GLASS = 4, STRIPES = 5, CLOTH = 6, HEDGE = 7, GOLD = 8, PLANKS = 9, LAMP = 10, WATER = 11, COBBLES = 12, GLOW = 13, STAINED = 14, MARBLE = 15, CARPET = 16, DAMASK = 17, FLAME = 18;
const TAU = Math.PI * 2;
export const INK = { stone: "#cfc2a8", pale: "#e6dcc6", dark: "#9a8e7c", rose: "#a8465e", plum: "#7d3650", slate: "#5d5f78", gold: "#e9b645", cream: "#f1e7d2", night: "#35457e", timber: "#4b3323", green: "#3f6d3a" };

const NOISE = `
float mH(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float mN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mH(i), mH(i + vec2(1, 0)), f.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), f.x), f.y); }`;
// The material all of it shares. U: { time, lit } (lit: 0 by day, 1 with the lamps and windows on)
// `edged` is for the cobbles: aEdge is how far in from their edge a point is, and nothing is drawn past it.
// `inside`: for what is indoors, where no sky lights it: a little light of its own, and the day comes in through its coloured glass.
export function masonry(U, low, edged, inside) {
  const m = low ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  if (edged) m.defines = { ...m.defines, EDGED: "" }; if (inside) m.defines = { ...m.defines, INSIDE: "" };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.time; sh.uniforms.uLit = U.lit;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aKind; attribute vec2 aUv; varying float vKind; varying vec2 vM; uniform float uTime;\n#ifdef EDGED\nattribute float aEdge; varying float vEdge;\n#endif")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vKind = aKind; vM = aUv;
#ifdef EDGED
        vEdge = aEdge;
#endif
        if (aKind > 5.5 && aKind < 6.5) { float w = sin(aUv.x * 2.1 - uTime * 4.2 + position.x * 0.7 + position.z * 0.9) * 0.11 * min(aUv.x, 3.0); transformed += normalize(normal + vec3(1e-4)) * w; transformed.y += sin(aUv.x * 1.5 - uTime * 3.1) * 0.03 * aUv.x; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
#ifdef EDGED
varying float vEdge;
#endif
varying float vKind; varying vec2 vM; uniform float uTime; uniform float uLit; float mRough = 0.9, mMetal = 0.0, mBump = 0.0; vec3 mGlow = vec3(0.0);` + NOISE)
      .replace("#include <color_fragment>", `#include <color_fragment>
      { int k = int(vKind + 0.5); vec2 p = vM; float px = max(fwidth(p.x), fwidth(p.y)), near = 1.0 - smoothstep(0.04, 0.16, px), mid = 1.0 - smoothstep(0.16, 0.7, px); vec3 c = diffuseColor.rgb;
        float grime = mN(p * 0.35) * 0.5 + mN(p * 1.3) * 0.3 + mN(p * 5.1) * 0.2;
        if (k == 1) {                 // dressed stone in courses
          float r = floor(p.y / 0.46), o = p.x / (0.92 + 0.3 * mH(vec2(r, 3.0))) + 0.5 * mod(r, 2.0) + mH(vec2(r, 7.0)), id = mH(vec2(floor(o), r)); vec2 f = vec2(fract(o), fract(p.y / 0.46)), e = min(f, 1.0 - f) * vec2(0.95, 0.46); float j = smoothstep(0.008, 0.035, min(e.x, e.y));
          c *= mix(1.0, (0.84 + 0.3 * id) * mix(0.58, 1.0, j), mid) * (0.78 + 0.42 * grime); c = mix(c, c * vec3(1.06, 0.97, 0.86), id * 0.6 * mid); mBump = (j * 0.022 + 0.02 * mN(p * 9.0)) * near; mRough = 0.92;
        } else if (k == 2) {          // plaster between dark timbers
          vec2 q = vec2(mod(p.x + 0.08, 1.7), mod(p.y + 0.08, 2.7)); float cell = floor((p.x + 0.08) / 1.7), d = (mod(cell, 3.0) < 1.0 ? q.x / 1.7 : mod(cell, 3.0) < 2.0 ? 1.0 - q.x / 1.7 : 9.0) * 2.7, w = max(px, 0.012), t = max(1.0 - smoothstep(0.16, 0.16 + w, q.x), 1.0 - smoothstep(0.17, 0.17 + w, q.y)); t = max(t, 1.0 - smoothstep(0.1, 0.1 + w, abs(q.y - d)));
          c *= 0.86 + 0.26 * grime; vec3 wood = vec3(0.075, 0.042, 0.025) * (0.7 + 0.7 * mN(p * vec2(26.0, 3.0))); c = mix(c, wood, t); mBump = t * 0.03 * near; mRough = 0.9;
        } else if (k == 3) {          // scalloped clay tiles
          float r = floor(p.y / 0.3); vec2 f = vec2(fract(p.x / 0.26 + 0.5 * mod(r, 2.0)), fract(p.y / 0.3)); float id = mH(vec2(floor(p.x / 0.26 + 0.5 * mod(r, 2.0)), r)), lap = smoothstep(0.0, 0.16, f.y - 0.42 * abs(f.x - 0.5) * abs(f.x - 0.5) * 4.0 * 0.5), gap = smoothstep(0.02, 0.09, min(f.x, 1.0 - f.x));
          c *= mix(1.0, (0.74 + 0.5 * id) * mix(0.5, 1.0, lap) * mix(0.72, 1.0, gap) * (1.12 - 0.3 * f.y), mid) * (0.74 + 0.5 * grime); mBump = (0.03 * (1.0 - f.y) * lap) * near; mRough = 0.72;
        } else if (k == 4) {          // leaded glass: dark by day, warm at night
          vec2 q = vec2(p.x + p.y, p.x - p.y) / 0.26, f = abs(fract(q) - 0.5); float lead = smoothstep(0.43, 0.47, max(f.x, f.y)) * mid, id = mH(floor(q)); vec3 pane = mix(vec3(0.03, 0.05, 0.075), c, 0.22) * (0.7 + 0.6 * id); c = mix(pane, vec3(0.02), lead);
          mGlow = vec3(1.0, 0.5, 0.15) * (0.6 + 0.5 * id) * (1.0 - lead) * uLit * mix(0.5, 0.75, mid); mRough = 0.12 + 0.5 * lead; 
        } else if (k == 5) { float s = fract(p.x / 1.0); s = smoothstep(0.25 - px, 0.25 + px, abs(s - 0.5)); c = mix(c, vec3(0.86, 0.79, 0.66), s) * (0.84 + 0.26 * grime); }
        else if (k == 6) { c *= 0.9 + 0.16 * sin(p.x * 2.1 - uTime * 4.2); }
        else if (k == 7) {            // a clipped hedge with roses in it
          float a = mN(p * 7.0), b = mN(p * 19.0 + 4.0); c *= 0.35 + 0.55 * a + 0.75 * b * b * mix(0.6, 1.0, near); vec2 g = p / 0.62, i = floor(g), f = fract(g) - 0.5 - 0.5 * (vec2(mH(i + 3.0), mH(i + 9.0)) - 0.5); float h = mH(i), r = length(f);
          if (h > 0.66) { float s = 1.0 - smoothstep(0.15, 0.15 + max(0.03, px * 2.0), r), sp = 0.72 + 0.28 * sin(atan(f.y, f.x) * 3.0 + r * 46.0); c = mix(c, (h > 0.9 ? vec3(0.82, 0.68, 0.62) : h > 0.78 ? vec3(0.55, 0.05, 0.13) : vec3(0.78, 0.25, 0.36)) * sp, s * mix(0.55, 1.0, mid)); } mBump = 0.07 * a * near; }
        else if (k == 8) { mMetal = 1.0; mRough = 0.28 + 0.2 * grime; mGlow = c * 0.05; }
        else if (k == 9) { float r = floor(p.y / 0.24), f = fract(p.y / 0.24); c *= mix(1.0, (0.8 + 0.34 * mH(vec2(r, floor(p.x / 2.3 + mH(vec2(r, 1.0)) * 3.0)))) * mix(0.5, 1.0, smoothstep(0.02, 0.09, min(f, 1.0 - f))), mid) * (0.72 + 0.5 * mN(p * vec2(2.0, 30.0))); }
        else if (k == 10) { mGlow = c * (0.25 + 3.2 * uLit); }
        else if (k == 11) { float w = mN(p * 2.2 + uTime * 0.7) + mN(p * 3.7 - uTime * 0.9); c *= 0.6 + 0.5 * w; mRough = 0.1; }
        else if (k == 12) {           // rounded cobbles
          float r = floor(p.y / 0.19), o = p.x / 0.215 + 0.5 * mod(r, 2.0) + 0.22 * mH(vec2(r, 2.0)); vec2 f = vec2(fract(o), fract(p.y / 0.19)) - 0.5; float id = mH(vec2(floor(o), r)), d = 1.0 - smoothstep(0.28, 0.5, length(f * vec2(0.95, 1.0)) + 0.06 * id);
          c *= mix(0.74, (0.72 + 0.42 * id) * mix(0.5, 1.06, d), 1.0 - smoothstep(0.045, 0.19, px)) * (0.72 + 0.5 * grime); mBump = 0.03 * d * near; mRough = 0.8;
#ifdef EDGED
          float e = vEdge + 0.05 * mN(p * 3.0); if (e < 0.0) discard; if (e < 0.36) { float q = fract((p.x + p.y * 1.01) / 0.9), j = smoothstep(0.01, 0.05, min(min(q, 1.0 - q) * 0.9, 0.36 - e)); c = diffuseColor.rgb * 1.12 * mix(0.55, 1.0, j) * (0.78 + 0.4 * grime); mBump = 0.05 * j * near; }      // its edge, and the kerb along it
#endif
        }
        else if (k == 13) { mGlow = c * (0.12 + 1.5 * uLit); c *= 0.8 + 0.3 * grime; }
        else if (k == 14) {           // coloured glass from indoors, in rounds and diamonds, bright with the day behind it
          vec2 q = vec2(p.x + p.y, p.x - p.y) / 0.5, i = floor(q), f = abs(fract(q) - 0.5); float d = length(f), id = mH(i), lead = max(smoothstep(0.42, 0.47, max(f.x, f.y)), smoothstep(0.03, 0.0, abs(d - 0.25))) * mid; vec3 t = mix(c, id > 0.66 ? vec3(1.0, 0.72, 0.28) : id > 0.33 ? c.gbr : vec3(0.92, 0.95, 1.0), d < 0.25 ? 0.5 : 0.12); c = mix(t * 0.25, vec3(0.03), lead); mGlow = t * (1.0 - lead) * mix(1.25, 0.3, uLit); mRough = 0.15;
        } else if (k == 15) {         // polished squares, pale and the floor's own colour
          vec2 q = vec2(p.x + p.y, p.x - p.y) / 1.9, f = fract(q), i = floor(q); float w = clamp(px * 0.9, 0.004, 0.5), j = smoothstep(0.0, 0.008 + w, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))), v = mN(p * 1.6 + 4.0 * mN(p * 0.9)), e = mod(i.x + i.y, 2.0); c = mix(c, vec3(0.86, 0.79, 0.7), e) * (0.84 + 0.24 * smoothstep(0.25, 0.75, v)) * mix(0.72, 1.0, j); mRough = 0.24 + 0.2 * v;
        } else if (k == 16) { vec2 q = p / 0.55, f = abs(fract(q + vec2(0.5 * mod(floor(q.y), 2.0), 0.0)) - 0.5); float s = smoothstep(0.17 + px, 0.17 - px, f.x + f.y); c = mix(c, c * 1.9 + vec3(0.05, 0.03, 0.0), s * 0.55 * mid) * (0.86 + 0.24 * mN(p * 40.0) * near); mRough = 1.0; }      // carpet with a small pattern in it
        else if (k == 17) { vec2 q = p / vec2(0.62, 0.9); float row = floor(q.y); vec2 f = vec2(fract(q.x + 0.5 * mod(row, 2.0)) - 0.5, fract(q.y) - 0.5) * vec2(0.62, 0.9); float a = atan(f.x, f.y), d = length(f), s = smoothstep(0.012 + px, -px, d - 0.2 * (0.55 + 0.45 * abs(cos(a * 2.5)))) - 0.8 * smoothstep(0.012 + px, -px, d - 0.075); c = mix(c, c * 1.32 + 0.02, clamp(s, 0.0, 1.0) * mid) * (0.93 + 0.12 * grime); }      // silk on the walls, a flower in every other place
        else if (k == 18) { mGlow = c * (0.95 + 0.1 * sin(uTime * 9.0 + p.x * 40.0 + p.y * 7.0)); }
        else c *= 0.86 + 0.28 * grime;
#ifdef INSIDE
        mGlow += c * vec3(1.0, 0.86, 0.7) * mix(0.1, 0.2, uLit); c *= mix(0.74, 1.0, uLit);
#endif
        diffuseColor.rgb = c; }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += mGlow;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mRough;").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mMetal;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      ${low ? "" : "{ vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), r1 = cross(b, normal), r2 = cross(normal, a); float det = dot(a, r1); det *= faceDirection; vec3 g = sign(det) * (dFdx(mBump) * r1 + dFdy(mBump) * r2); if (abs(det) > 1e-9) normal = normalize(abs(det) * normal - g); }"}`);
  };
  m.customProgramCacheKey = () => "masonry-" + !!low + !!edged + !!inside; return m;
}

// Gathers walls, roofs and the rest into one shape. `at` sets where the pieces that follow are: x, y, z and which way they are turned.
export class Mason {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.k = []; this.i = []; this.col = new THREE.Color(); this.at(0, 0, 0); }
  at(x, y, z, turn = 0) { this.X = x; this.Y = y; this.Z = z; this.C = Math.cos(turn); this.S = Math.sin(turn); this.turn = turn; return this; }
  out(x, z) { return [this.X + x * this.C + z * this.S, this.Z - x * this.S + z * this.C]; }
  // a flat piece with any number of corners, each [x, y, z, u, v]; it faces the way its corners go round
  face(q, kind, colour) {
    const o = this.p.length / 3, W = q.map(v => { const [x, z] = this.out(v[0], v[2]); return [x, this.Y + v[1], z]; }); this.col.set(colour); let nx = 0, ny = 0, nz = 0;
    for (let j = 0; j < W.length; j++) { const a = W[j], b = W[(j + 1) % W.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); } const l = Math.hypot(nx, ny, nz) || 1;
    W.forEach((w, j) => { this.p.push(...w); this.n.push(nx / l, ny / l, nz / l); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(q[j][3] || 0, q[j][4] || 0); this.k.push(kind); }); for (let j = 1; j + 1 < W.length; j++) this.i.push(o, o + j, o + j + 1); return this;
  }
  // a box standing on y: w across, h up, d deep
  box(w, h, d, x, y, z, kind, colour, turn = 0, bare = false) {
    const c = Math.cos(turn), s = Math.sin(turn), a = w / 2, b = d / 2, off = x * 0.37 + z * 0.61, K = [[-a, b], [a, b], [a, -b], [-a, -b]].map(([u, t]) => [x + u * c + t * s, z - u * s + t * c]);
    for (let j = 0; j < 4; j++) { const p = K[j], q = K[(j + 1) % 4], l = off + (j % 2 ? d : w); this.face([[p[0], y, p[1], off, y], [q[0], y, q[1], l, y], [q[0], y + h, q[1], l, y + h], [p[0], y + h, p[1], off, y + h]], kind, colour); }
    if (!bare) this.face(K.map((q, j) => [q[0], y + h, q[1], j === 1 || j === 2 ? a : -a, j < 2 ? b : -b]), kind === TIMBER ? PLAIN : kind, colour); return this;
  }
  // a tower, a cone, a post: r0 at its foot, r1 at its top
  round(r0, r1, h, x, y, z, kind, colour, n = 16, cap = false, turn = 0) {
    const o = this.p.length / 3, r = Math.max(r0, r1), sl = Math.hypot(h, r0 - r1) || 1, ny = (r0 - r1) / sl, nr = h / sl; this.col.set(colour);
    for (let j = 0; j <= n; j++) { const a = j / n * TAU + turn, c = Math.cos(a), s = Math.sin(a); for (const t of [0, 1]) { const q = t ? r1 : r0, [X, Z] = this.out(x + c * q, z + s * q), [NX, NZ] = this.out(c * nr, s * nr); this.p.push(X, this.Y + y + t * h, Z); this.n.push(NX - this.X, ny, NZ - this.Z); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(-a * r, kind === TILES ? t * sl : y + t * h); this.k.push(kind); } if (j) { const q = o + j * 2; this.i.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
    if (cap) this.face(Array.from({ length: n }, (_, j) => { const a = -j / n * TAU + turn; return [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1, Math.cos(a) * r1, Math.sin(a) * r1]; }), kind, colour); return this;
  }
  // a pitched roof, its ridge along x, hanging over the walls by `lap`; and the two gable ends under it
  roof(w, h, d, x, y, z, colour, { lap = 0.45, turn = 0, gable = TIMBER, wall = INK.cream } = {}) {
    const keep = [this.X, this.Y, this.Z, this.turn], [X, Z] = this.out(x, z); this.at(X, this.Y + y, Z, this.turn + turn); const a = w / 2, b = d / 2, sl = Math.hypot(h, b), e = lap / b, L = a + lap * 0.7, t = 0.16;
    for (const s of [1, -1]) { const lo = [b * (1 + e) * s, -h * e]; this.face(s > 0 ? [[-L, lo[1] + t, lo[0], 0, 0], [L, lo[1] + t, lo[0], 2 * L, 0], [L, h + t, 0, 2 * L, sl * (1 + e)], [-L, h + t, 0, 0, sl * (1 + e)]] : [[L, lo[1] + t, lo[0], 0, 0], [-L, lo[1] + t, lo[0], 2 * L, 0], [-L, h + t, 0, 2 * L, sl * (1 + e)], [L, h + t, 0, 0, sl * (1 + e)]], TILES, colour);
      this.face([[s * a, 0, s * b, 0, 0], [s * a, 0, -s * b, d, 0], [s * a, h, 0, b, h]], gable, wall); for (const q of [1, -1]) { const A = [s * L, lo[1] + t, b * (1 + e) * q], B = [s * L, h + t, 0]; this.face([[...A, 0, 0], [...B, sl, 0], [B[0], B[1] - 0.24, 0, sl, 0.24], [A[0], A[1] - 0.24, A[2], 0, 0.24]], PLANKS, INK.timber); } }
    this.at(...keep); return this;
  }
  // a round-headed shape standing up, facing +z before `turn`: a window, a door, the dark under a bridge
  arch(w, h, x, y, z, kind, colour, turn = 0, n = 10, point = 1) {
    const c = Math.cos(turn), s = Math.sin(turn), a = w / 2, rise = Math.min(h * 0.6, a * point), v = [[-a, 0], [a, 0]]; for (let j = 0; j <= n; j++) { const t = j / n * Math.PI; v.push([Math.cos(t) * a, h - rise + Math.sin(t) * rise]); } return this.face(v.map(([u, q]) => [x + u * c, y + q, z - u * s, u, q]), kind, colour);
  }
  window(w, h, x, y, z, turn = 0, colour = "#8fb0c8", frame = INK.pale, point = 1.15) { const c = Math.cos(turn), s = Math.sin(turn), q = k => [x + s * k, z + c * k], [a, b] = q(0.05), [e, f] = q(0.1); this.arch(w + 0.34, h + 0.24, a, y - 0.1, b, PLAIN, frame, turn, 8, point); return this.arch(w, h, e, y + 0.04, f, GLASS, colour, turn, 8, point); }
  // a wall with a way through it: opening 2a wide, straight up to `s`, then a half round
  gate(w, h, d, a, s, x, y, z, kind, colour) {
    const N = 12, arc = [[a, 0]]; for (let j = 0; j <= N; j++) { const t = j / N * Math.PI; arc.push([Math.cos(t) * a, s + Math.sin(t) * a]); } arc.push([-a, 0]);
    for (const f of [1, -1]) { const q = z + f * d / 2, put = v => this.face((f > 0 ? v : v.slice().reverse()).map(e => [x + e[0], y + e[1], q, e[0], y + e[1]]), kind, colour); put([[a, 0], [w / 2, 0], [w / 2, h], [a, h]]); put([[-w / 2, 0], [-a, 0], [-a, h], [-w / 2, h]]); for (let j = 1; j + 2 < arc.length; j++) put([arc[j + 1], arc[j], [arc[j][0], h], [arc[j + 1][0], h]]); }
    let run = 0; for (let j = 0; j + 1 < arc.length; j++) { const A = arc[j], B = arc[j + 1], l = Math.hypot(A[0] - B[0], A[1] - B[1]); this.face([[x + A[0], y + A[1], z + d / 2, run, 0], [x + A[0], y + A[1], z - d / 2, run, d], [x + B[0], y + B[1], z - d / 2, run + l, d], [x + B[0], y + B[1], z + d / 2, run + l, 0]], kind, colour); run += l; }
    return this.face([[x - w / 2, y + h, z + d / 2, 0, 0], [x + w / 2, y + h, z + d / 2, w, 0], [x + w / 2, y + h, z - d / 2, w, d], [x - w / 2, y + h, z - d / 2, 0, d]], kind, colour);
  }
  // battlements along a straight top, and round a tower's
  teeth(len, x, y, z, colour, turn = 0, thick = 0.5) { const n = Math.max(2, Math.round(len / 1.7)), c = Math.cos(turn), s = Math.sin(turn); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * len - len / 2; this.box(len / n * 0.56, 0.95, thick, x + u * c, y, z - u * s, STONE, colour, turn); } return this; }
  crown(r, x, y, z, colour, n = 10) { for (let i = 0; i < n; i++) { const a = i / n * TAU; this.box(TAU * r / n * 0.55, 0.9, 0.45, x + Math.cos(a) * r, y, z + Math.sin(a) * r, STONE, colour, -a + Math.PI / 2); } return this; }
  // cloth on a pole: a pennant (a point) or a banner that hangs straight down
  pennant(x, y, z, len, h, colour, turn = 0) { const c = Math.cos(turn), s = Math.sin(turn), N = 6; for (let j = 0; j < N; j++) { const a = j / N, b = (j + 1) / N, q = (t, e) => [x + len * t * c, y + e * h / 2 * (1 - t), z - len * t * s, len * t, e]; this.face(j < N - 1 ? [q(a, -1), q(b, -1), q(b, 1), q(a, 1)] : [q(a, -1), q(1, 0), q(a, 1)], CLOTH, colour); } return this; }
  banner(x, y, z, w, h, colour, turn = 0) { const c = Math.cos(turn), s = Math.sin(turn), q = (u, v) => [x + u * c, y - v, z - u * s, 0.01, 0]; this.face([q(-w / 2, 0), q(-w / 2, h), q(0, h * 0.84), q(w / 2, h), q(w / 2, 0)].reverse(), PLAIN, colour); const k = [x + s * 0.03, z + c * 0.03]; return this.star(k[0], y - h * 0.36, k[1], w * 0.3, INK.gold, turn); }
  // a five-pointed star, standing up
  star(x, y, z, r, colour, turn = 0, kind = GOLD) { const c = Math.cos(turn), s = Math.sin(turn), v = i => { const a = i / 10 * TAU + Math.PI / 2, q = i % 2 ? r * 0.44 : r; return [x + Math.cos(a) * q * c, y + Math.sin(a) * q, z - Math.cos(a) * q * s, 0, 0]; }; for (let i = 0; i < 5; i++) this.face([[x, y, z, 0, 0], v(i * 2 - 1), v(i * 2), v(i * 2 + 1)], kind, colour); return this; }
  bunting(a, b, sag, n) { const cols = [INK.rose, INK.cream, INK.night, INK.gold], at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 0.86) / n), m = at((i + 0.43) / n); this.face([[...p, 0, 0], [m[0], m[1] - 0.72, m[2], 0.2, 0], [...q, 0, 0]], CLOTH, cols[i % 4]); } return this; }
  lantern(x, y, z, post = 3) { this.round(0.09, 0.07, post, x, y, z, PLAIN, "#2b2724", 6).box(0.34, 0.5, 0.34, x, y + post, z, LAMP, "#ffc873"); return this.round(0.34, 0.02, 0.28, x, y + post + 0.5, z, PLAIN, "#2b2724", 4, false, 0.785); }
  geometry() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f("position", this.p, 3); f("normal", this.n, 3); f("color", this.c, 3); f("aUv", this.u, 2); f("aKind", this.k, 1); g.setIndex(this.i); return g; }
}

// ---------------------------------------------------------------- the castle. T: the place it stands in (walls and posts go to T.wall and T.post)
export function tower(M, T, x, z, y, r, h, roof, { kind = STONE, colour = INK.stone, cap = INK.rose, n = 18, wins = 3, flag = true, solid = true } = {}) {
  M.round(r * 1.1, r, 2.2, x, y, z, kind, INK.dark, n).round(r, r * 0.97, h - 2.2, x, y + 2.2, z, kind, colour, n).round(r * 0.97, r * 1.16, 0.9, x, y + h - 0.9, z, STONE, INK.pale, n).round(r * 1.16, r * 1.16, 0.5, x, y + h, z, STONE, INK.pale, n, true).crown(r * 1.1, x, y + h + 0.5, z, INK.pale, Math.round(r * 2.3) + 4);
  M.round(r * 0.9, r * 0.9, 1.3, x, y + h + 0.5, z, STONE, colour, n).round(r * 1.1, 0.05, roof, x, y + h + 1.7, z, TILES, cap, n); const top = y + h + 1.7 + roof; M.round(0.06, 0.05, 1.9, x, top - 0.2, z, GOLD, INK.gold, 5).round(0.02, 0.2, 0.2, x, top + 0.5, z, GOLD, INK.gold, 8).round(0.2, 0.02, 0.2, x, top + 0.7, z, GOLD, INK.gold, 8); if (flag) M.pennant(x, top + 1.45, z, 2.3, 0.85, INK.gold, 0.5);
  for (let i = 0; i < wins; i++) for (const a of [0.4, 2.5, 4.6]) { const t = a + i * 0.9, q = y + 4 + i * (h - 6) / Math.max(1, wins), R = r * 0.985 * Math.cos(Math.PI / n); M.window(0.62, 1.6, x + Math.sin(t) * R, q, z + Math.cos(t) * R, t); }
  if (solid) { const q = M.out(x, z); T.post(q[0], q[1], r * 1.08); }
}
export function castle(M, T, P) {
  const C = P.castle, y = C.top - 0.4, W = 36, H = 9;
  M.at(C.x, y, C.z);
  // the curtain wall, with a walk along its top, and a round tower at each corner
  const side = (x, z, len, turn) => { M.box(len, H, 2.2, x, 0, z, STONE, INK.stone, turn).box(len, 0.35, 2.9, x, H, z, STONE, INK.pale, turn); const s = Math.sin(turn), c = Math.cos(turn); M.teeth(len, x + s * 1.2, H + 0.35, z + c * 1.2, INK.pale, turn); T.wall(C.x + x, C.z + z, len / 2, 1.2, y + H, turn); };
  side(0, -W, 2 * W, Math.PI); side(-W, 0, 2 * W, -Math.PI / 2); side(W, 0, 2 * W, Math.PI / 2); side(-(W + 9) / 2, W, W - 9, 0); side((W + 9) / 2, W, W - 9, 0);
  for (const [x, z, cap] of [[-W, -W, INK.plum], [W, -W, INK.plum], [-W, W, INK.rose], [W, W, INK.rose]]) tower(M, T, x, z, 0, 4.9, 15.5, 9.5, { cap });
  // the gatehouse: two towers and the way in between them, its portcullis drawn up
  for (const s of [-1, 1]) tower(M, T, s * 7.6, W + 0.6, 0, 3.5, 14, 7, { cap: INK.rose, wins: 2 });
  M.gate(13, 11.4, 5, 3.9, 3.4, 0, 0, W, STONE, INK.stone).teeth(10, 0, 11.4, W + 2.3, INK.pale).teeth(10, 0, 11.4, W - 2.3, INK.pale); for (let i = -4; i <= 4; i++) M.box(0.12, 2.1, 0.12, i * 0.85, 5.3 + (4 - Math.abs(i)) * 0.18, W + 1.9, PLAIN, "#33302c"); M.star(0, 9.6, W + 2.56, 0.95, INK.gold); for (const s of [-1, 1]) { M.banner(s * 7.6, 10.6, W + 4.2, 1.5, 4.6, s > 0 ? INK.rose : INK.night); }
  T.wall(C.x - 4.9, C.z + W, 0.95, 2.6, y + 11, 0); T.wall(C.x + 4.9, C.z + W, 0.95, 2.6, y + 11, 0);
  // (the keep behind the yard is hollow: js/kingdom-inside.js)
  // against the walls: stables one side, a smithy the other, and beds of roses
  for (const s of [-1, 1]) { M.box(5, 3.4, 17, s * (W - 4), 0, 7, TIMBER, INK.cream).roof(17, 2.8, 5, s * (W - 4), 3.4, 7, s > 0 ? INK.slate : INK.plum, { turn: Math.PI / 2 }); T.wall(C.x + s * (W - 4), C.z + 7, 2.5, 8.5, y + 3.4, 0); for (let i = 0; i < 4; i++) M.box(0.1, 2.1, 2.2, s * (W - 6.55), 0, 1 + i * 4, PLANKS, "#7a4f31").box(0.14, 0.9, 1.9, s * (W - 6.56), 1.2, 1 + i * 4, PLAIN, "#1d1713"); M.box(3, 0.9, 10, s * 18, 0, 11, HEDGE, INK.green).box(3.4, 0.35, 10.4, s * 18, 0, 11, STONE, INK.pale); T.wall(C.x + s * 18, C.z + 11, 1.7, 5.2, y + 0.9, 0); }
  for (const [x, z] of [[-9, 24], [9, 24], [-9, 2], [9, 2], [-24, 24], [24, 24]]) { M.lantern(x, 0, z, 3.1); T.post(C.x + x, C.z + z, 0.2); } T.lamps.push([C.x, y + 9, C.z + 10, 420, 60], [C.x, C.top + 6, C.z + W + 8, 120, 30]);
  // strings of little flags across the yard
  for (const z of [14, 30]) for (const s of [-1, 1]) M.bunting([0, 9.5, z - 20], [s * (W - 1.5), 8.4, z], 1.5, 22);
}

// The long bridge: the road is solid ground; this is the stone on its two sides, and the arches you see in them over the water.
export function bridge(M, T, P, height) {
  const B = P.bridge, L = P.level, x = 6.62; M.at(0, 0, 0);
  for (let z = B.z0 + 4; z > B.z1; z -= 2) { const y = height(0, z - 1) + 1.05; for (const s of [-1, 1]) M.box(1, y - L + 2.5, 2.02, s * x, L - 2.5, z - 1, STONE, INK.stone).box(1.2, 0.18, 2.02, s * x, y, z - 1, STONE, INK.pale); }
  for (const s of [-1, 1]) { T.wall(s * x, (B.z0 + 4 + B.z1) / 2, 0.5, (B.z0 + 4 - B.z1) / 2, 1e3, 0); for (const z of [-62, -75, -88]) { const top = height(0, z) - L; M.arch(8.6, top - 0.2, s * (x + 0.53), L, z, STONE, INK.pale, s * Math.PI / 2, 14).arch(7.4, top - 1, s * (x + 0.57), L, z, PLAIN, "#2b3a3d", s * Math.PI / 2, 14); }
    for (const z of [-55.5, -68.5, -81.5, -94.5]) { const y = height(0, z); M.round(1.9, 1.5, y - L + 3.5, s * (x + 0.5), L - 3, z, STONE, INK.stone, 8).round(1.5, 1.7, 0.5, s * (x + 0.5), y + 0.5, z, STONE, INK.pale, 8).round(1.7, 1.7, 0.4, s * (x + 0.5), y + 1, z, STONE, INK.pale, 8, true).lantern(s * (x + 0.5), y + 1.4, z, 2); } }
  for (const s of [-1, 1]) { const y = height(0, B.z0 + 5); M.box(1.7, 3, 1.7, s * (x + 0.2), y - 0.3, B.z0 + 5, STONE, INK.stone).box(2, 0.3, 2, s * (x + 0.2), y + 2.7, B.z0 + 5, STONE, INK.pale).star(s * (x + 0.2), y + 3.9, B.z0 + 5, 0.9, INK.gold).star(s * (x + 0.2), y + 3.9, B.z0 + 4.96, 0.9, INK.gold, Math.PI); T.post(s * (x + 0.2), B.z0 + 5, 0.9); }
}

// ---------------------------------------------------------------- the village
function house(M, T, x, z, y, turn, R, o = {}) {
  const w = o.w || 7 + R() * 2.2, d = o.d || 6.6 + R() * 1.6, two = R() > 0.3, wall = [INK.cream, "#ecd9b4", "#e9c9b6", "#d9dcc9", "#e7cf9d"][R() * 5 | 0], tile = [INK.rose, INK.plum, "#a3573c", INK.slate][R() * 4 | 0], h1 = 2.8, h2 = two ? 2.7 : 0, j = two ? 0.45 : 0, rh = 3.2 + R() * 1.3;
  M.at(x, y - 0.5, z, turn).box(w, h1 + 0.5, d, 0, 0, 0, STONE, INK.stone); if (two) M.box(w + j, h2, d + j, 0, h1 + 0.5, 0, TIMBER, wall); const t = h1 + h2 + 0.5; M.roof(w + j, rh, d + j, 0, t, 0, tile, { wall }); const f = d / 2, g = f + j / 2, side = R() < 0.5 ? -1 : 1, dx = side * w * 0.22;
  M.arch(1.35, 2.3, dx, 0.5, f + 0.05, PLANKS, ["#6b3f2a", "#3d5a4c", "#39496e", "#7b2f3c"][R() * 4 | 0]).box(1.7, 0.22, 0.8, dx, 0.3, f + 0.4, STONE, INK.pale); for (const q of [-side * w * 0.2]) { M.box(1.9, 1.35, 0.06, q, 1.35, f + 0.02, PLAIN, INK.timber).box(1.65, 1.1, 0.04, q, 1.48, f + 0.06, GLASS, "#9ab7c6").box(1.95, 0.3, 0.36, q, 1.06, f + 0.2, PLANKS, "#6a4630").box(1.8, 0.26, 0.3, q, 1.34, f + 0.2, HEDGE, "#5c8f48"); }
  if (two) for (const q of [-0.27, 0.27]) M.box(1.35, 1.35, 0.06, q * w, h1 + 1.2, g + 0.02, PLAIN, INK.timber).box(1.12, 1.12, 0.04, q * w, h1 + 1.31, g + 0.06, GLASS, "#9ab7c6").box(1.4, 0.24, 0.3, q * w, h1 + 1, g + 0.17, HEDGE, "#5c8f48"); M.box(0.95, 0.95, 0.05, 0, t + rh * 0.3, -0, PLAIN, wall); for (const s of [-1, 1]) M.box(0.06, 1, 0.9, s * (w + j) / 2, h1 + 1, 0, PLAIN, INK.timber).box(0.05, 0.8, 0.7, s * ((w + j) / 2 + 0.04), h1 + 1.1, 0, GLASS, "#9ab7c6");
  const c = [side * -w * 0.3, -d * 0.18]; M.box(0.95, rh + 1.3, 0.95, c[0], t, c[1], STONE, INK.dark).box(1.15, 0.25, 1.15, c[0], t + rh + 1.3, c[1], STONE, INK.pale); const [cx, cz] = M.out(c[0], c[1]); T.smoke.push([cx, y + t + rh + 1.2, cz]); T.wall(x, z, w / 2 + 0.1, d / 2 + 0.1, y + t + rh * 0.6, turn);
}
// Which way the market stalls stand from the fountain: clear of the four roads into the square
export const STALLS = [32, 61, 119, 148, 212, 322].map(d => d * Math.PI / 180);
export function village(M, T, P, height, R) {
  const S = P.square, at = (x, z, face, o) => house(M, T, x, z, height(x, z), face, R, o), ring = (deg, r = 37) => { const a = deg * Math.PI / 180, x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r; at(x, z, Math.atan2(S.x - x, S.z - z)); };
  for (const d of [19, 43, 68, 161, 199, 223, 247, 293, 318, 342]) ring(d); for (const [x, z] of [[12.5, -3], [-12.5, -5], [12.5, -16], [-12.5, -18], [13, 80], [14, 95], [-14, 99]]) at(x, z, x > 0 ? -Math.PI / 2 : Math.PI / 2);
  // the chapel, with a bell tower
  { const x = -27, z = 68, y = height(x, z) - 0.5, t = Math.atan2(S.x - x, S.z - z); M.at(x, y, z, t).box(9, 6.5, 15, 0, 0, -4, STONE, INK.pale).roof(15, 6, 9, 0, 6.5, -4, INK.slate, { turn: Math.PI / 2, gable: STONE, wall: INK.pale }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) M.window(1, 3.4, s * 4.5, 1.9, -8.5 + i * 4.5, s * Math.PI / 2, "#a76a8f"); const q = M.out(0, -4); T.wall(q[0], q[1], 4.6, 7.6, y + 9, t);
    M.box(5, 15, 5, 0, 0, 5.6, STONE, INK.pale).box(5.6, 0.5, 5.6, 0, 15, 5.6, STONE, INK.dark).box(3.9, 3.2, 3.9, 0, 15.5, 5.6, STONE, INK.pale).round(3.5, 0.03, 9, 0, 18.7, 5.6, TILES, INK.slate, 4, false, Math.PI / 4).star(0, 28.3, 5.6, 0.8, INK.gold); M.arch(2, 3.6, 0, 0.5, 8.15, PLANKS, "#5b3625"); M.arch(1.9, 2.5, 0, 15.8, 7.58, PLAIN, "#1f1a17"); M.round(0.75, 0.3, 1, 0, 16.3, 6.9, GOLD, INK.gold, 10); for (const [r, c, e] of [[1.3, INK.gold, 0.06], [1.12, "#f4ecd9", 0.1]]) M.face(Array.from({ length: 18 }, (_, i) => { const a = i / 18 * TAU; return [Math.cos(a) * r, 12.3 + Math.sin(a) * r, 8.1 + e, 0, 0]; }), c === INK.gold ? GOLD : GLOW, c); M.box(0.1, 0.95, 0.02, 0, 12.3, 8.24, PLAIN, "#2b211a").box(0.7, 0.1, 0.02, 0.33, 12.26, 8.24, PLAIN, "#2b211a"); const e = M.out(0, 5.6); T.wall(e[0], e[1], 2.6, 2.6, y + 15, t); T.bell = [e[0], y + 17, e[1]]; }
  // the fountain in the middle: a horse would drink from it
  { const y = height(S.x, S.z) - 0.1; M.at(S.x, y, S.z).round(3.4, 3.3, 0.8, 0, 0, 0, STONE, INK.pale, 20).round(3.3, 2.95, 0.02, 0, 0.8, 0, STONE, INK.pale, 20).round(2.95, 2.95, 0.02, 0, 0.55, 0, WATER, "#7fb2bd", 20, true).round(0.75, 0.5, 2, 0, 0, 0, STONE, INK.stone, 10).round(0.4, 1.55, 0.5, 0, 2, 0, STONE, INK.pale, 16).round(1.45, 1.45, 0.02, 0, 2.36, 0, WATER, "#7fb2bd", 16, true).round(0.3, 0.2, 1.1, 0, 2.3, 0, STONE, INK.stone, 8).star(0, 4, 0, 0.75, INK.gold).star(0, 4, -0.05, 0.75, INK.gold, Math.PI); T.post(S.x, S.z, 3.4); T.fountain = [S.x, y + 3.5, S.z]; }
  // market stalls, each with something to sell, and strings of flags from post to post
  const posts = []; for (let i = 0; i < 6; i++) { const a = STALLS[i], x = S.x + Math.cos(a) * 17, z = S.z + Math.sin(a) * 17, y = height(x, z), t = Math.atan2(S.x - x, S.z - z), c = [INK.rose, INK.night, "#4d7d4b", INK.gold, INK.plum, "#3f7c86"][i]; M.at(x, y, z, t).box(3.4, 0.95, 1.3, 0, 0, 0, PLANKS, "#8a6240"); for (const s of [-1, 1]) for (const e of [-1, 1]) M.round(0.06, 0.06, e > 0 ? 2.4 : 2.9, s * 1.75, 0, e * 1.1, PLANKS, "#6a4630", 5);
    M.face([[-2, 2.35, 1.6, 0, 0], [2, 2.35, 1.6, 4, 0], [2, 3, -1.3, 4, 3], [-2, 3, -1.3, 0, 3]], STRIPES, c).face([[-2, 2.02, 1.6, 0, 0], [2, 2.02, 1.6, 4, 0], [2, 2.35, 1.6, 4, 0.3], [-2, 2.35, 1.6, 0, 0.3]], STRIPES, c); const goods = [["#c8372f", "#e0a63a"], ["#8fb6c9", "#d8d2c4"], ["#d7a25a", "#b8793a"], ["#c9d36a", "#e5803a"], ["#d98bb0", "#f0e3c8"], ["#7a9f4b", "#c04a3c"]][i]; for (let j = 0; j < 14; j++) M.round(0.15, 0.02, 0.2, -1.4 + (j % 7) * 0.47, 0.95, (j > 6 ? 0.28 : -0.28), PLAIN, goods[j % 2], 6); T.wall(x, z, 2, 1.3, y + 3, t); }
  for (let i = 0; i < 8; i++) { const a = (22.5 + i * 45) * Math.PI / 180, x = S.x + Math.cos(a) * 23, z = S.z + Math.sin(a) * 23, y = height(x, z); M.at(0, 0, 0).round(0.11, 0.08, 6, x, y, z, PLANKS, "#5b3f2b", 6); M.pennant(x, y + 5.9, z, 1.5, 0.6, [INK.rose, INK.night][i % 2], 0.5); posts.push([x, y + 5.3, z]); T.post(x, z, 0.16); if (i % 2) M.lantern(x + 0.5, y, z, 3); }
  M.at(0, 0, 0); for (let i = 0; i < 4; i++) { M.bunting(posts[i], posts[i + 4], 1.1, 34); } T.lamps.push([S.x + 6, height(S.x, S.z) + 7, S.z - 6, 260, 46]);
}

// ---------------------------------------------------------------- the tournament field, the steeplechase's fences, the maze, the mill
export function lists(M, T, P, height) {
  const A = P.lists, y = height(A.x, A.z); M.at(A.x, y, A.z);
  for (let i = 0; i < 14; i++) { const x = -35 + i * 5.2; M.box(0.16, 1.15, 0.16, x, 0, 0, PLANKS, "#7c5738"); } M.box(68, 0.5, 0.1, -1, 0.6, 0, STRIPES, INK.rose); T.wall(A.x - 1, A.z, 34, 0.2, y + 1.1, 0);
  // the stand on the north side: three steps of benches under an awning, a taller box in the middle for the crown
  const z = -A.hz - 6; for (let i = 0; i < 3; i++) M.box(58, 0.7 + i * 0.7, 1.7, 0, 0, z + 1.7 - i * 1.7, PLANKS, "#87603f"); T.wall(A.x, A.z + z, 29, 2.8, y + 2.2, 0); for (let i = 0; i <= 12; i++) { const x = -29 + i * 58 / 12; for (const q of [2.6, -2.7]) M.round(0.08, 0.08, q > 0 ? 4 : 5, x, 0, z + q, PLANKS, "#5b3f2b", 5); M.pennant(x, 5.4, z + 2.6, 1.5, 0.6, [INK.rose, INK.gold, INK.night][i % 3], 0.4).round(0.05, 0.05, 1.5, x, 4, z + 2.6, PLANKS, "#5b3f2b", 4); }
  for (const s of [-1, 1]) M.face([[s * 17.5 - 11.5, 4, z + 3.2, 0, 0], [s * 17.5 + 11.5, 4, z + 3.2, 23, 0], [s * 17.5 + 11.5, 5, z - 3, 23, 6], [s * 17.5 - 11.5, 5, z - 3, 0, 6]], STRIPES, INK.rose); M.box(10, 2.6, 5.4, 0, 0, z, STRIPES, INK.night).face([[-6, 6, z + 3.8, 0, 0], [6, 6, z + 3.8, 12, 0], [6, 7.6, z - 3, 12, 7], [-6, 7.6, z - 3, 0, 7]], STRIPES, INK.night); for (const s of [-1, 1]) M.round(0.12, 0.12, 6.4, s * 5.4, 0, z + 2.9, GOLD, INK.gold, 6); M.star(0, 6.9, z + 3.9, 0.8, INK.gold);
  // rails at both ends, and the knights' tents along the south
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const q = s * (A.hx + 0.5), w = -21 + i * 14; if (i === 1 || i === 2) continue; M.box(0.12, 0.14, 11, q, 0.95, w, PLANKS, "#87603f").box(0.12, 0.14, 11, q, 0.5, w, PLANKS, "#87603f"); for (const e of [-5.4, 0, 5.4]) M.box(0.18, 1.2, 0.18, q, 0, w + e, PLANKS, "#6b4a30"); T.wall(A.x + q, A.z + w, 0.15, 5.5, y + 1.1, 0); }
  [INK.rose, INK.night, "#4d7d4b", INK.gold, INK.plum].forEach((c, i) => { const x = -36 + i * 16, q = A.hz + 8 + (i % 2) * 2.4, g = height(A.x + x, A.z + q) - y; M.round(2.7, 2.7, 2.5, x, g, q, STRIPES, c, 18).round(3, 0.06, 3, x, g + 2.5, q, STRIPES, c, 18).round(0.05, 0.05, 1.3, x, g + 5.3, q, GOLD, INK.gold, 5).pennant(x, g + 6.3, q, 1.7, 0.7, c, 0.6).arch(1.5, 2.1, x, g + 0.02, q - 2.72, PLAIN, "#241c18", Math.PI); T.post(A.x + x, A.z + q, 2.8); });
}
// The posts of a fence: its rails are another shape, because they fall (js/kingdom.js).
export function fence(M, T, x, y, z, turn) { M.at(x, y, z, turn); for (const s of [-1, 1]) { M.box(0.34, 1.9, 0.5, s * 3.5, 0, 0, STONE, INK.pale).box(0.5, 0.18, 0.66, s * 3.5, 1.9, 0, STONE, INK.dark).round(0.22, 0.22, 0.05, s * 3.5, 2.08, 0, PLAIN, INK.green, 8).round(0.34, 0.05, 0.7, s * 3.5, 2.1, 0, HEDGE, "#5c8f48", 8).pennant(s * 3.5, 3.3, 0, 0.9, 0.45, s < 0 ? INK.cream : INK.rose, 0.5).round(0.03, 0.03, 1.1, s * 3.5, 2.5, 0, PLANKS, "#5b3f2b", 4); const q = M.out(s * 3.5, 0); T.post(q[0], q[1], 0.3); } }
export function rails() { const M = new Mason(); for (const [h, c] of [[0.34, INK.rose], [0.68, INK.cream], [1.02, INK.rose]]) { const t = M.p.length; M.round(0.075, 0.075, 6.6, 0, 0, 0, STRIPES, c, 8, true); for (let i = t; i < M.p.length; i += 3) { const a = M.p[i], b = M.p[i + 1]; M.p[i] = b - 3.3; M.p[i + 1] = a + h; const p = M.n[i]; M.n[i] = M.n[i + 1]; M.n[i + 1] = p; } for (let i = t / 3; i < M.p.length / 3; i++) { const u = M.u[i * 2]; M.u[i * 2] = M.u[i * 2 + 1] * 0.75; M.u[i * 2 + 1] = u; } } for (let i = 0; i < M.i.length; i += 3) { const a = M.i[i]; M.i[i] = M.i[i + 1]; M.i[i + 1] = a; } return M.geometry(); }
export function maze(M, T, P, height) {
  const Z = P.maze, c = Z.cell, y = height(Z.x, Z.z), H = 2.5; M.at(0, y - 0.1, 0); for (const [x, z, ns] of Z.walls) { M.box(ns ? 1.2 : c + 1.19, H, ns ? c + 1.19 : 1.2, x, 0, z, HEDGE, INK.green); T.wall(x, z, ns ? 0.6 : c / 2 + 0.5, ns ? c / 2 + 0.5 : 0.6, y + H, 0); }
  // the golden rose on its pillar: small enough to go round
  M.round(0.8, 0.6, 0.4, Z.x, 0, Z.z, STONE, INK.pale, 12).round(0.36, 0.3, 1.2, Z.x, 0.4, Z.z, STONE, INK.pale, 10).round(0.03, 0.03, 0.9, Z.x, 1.6, Z.z, GOLD, "#4e8a46", 5); for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 0.5, r = 0.5 - k * 0.14, h = 2.5 + k * 0.1, w = 0.5; M.face([[Z.x, h - 0.16, Z.z, 0, 0], [Z.x + Math.cos(a - w) * r, h + 0.1, Z.z + Math.sin(a - w) * r, 0, 0], [Z.x + Math.cos(a) * r * 1.2, h + 0.24 + k * 0.08, Z.z + Math.sin(a) * r * 1.2, 0, 0], [Z.x + Math.cos(a + w) * r, h + 0.1, Z.z + Math.sin(a + w) * r, 0, 0]], GOLD, INK.gold); } T.post(Z.x, Z.z, 0.7);
  const gx = Z.x + Z.n * c / 2; for (const s of [-1, 1]) { M.box(1.5, 3.4, 1.5, gx, 0, Z.z + s * (c / 2 + 0.1), STONE, INK.pale).round(0.8, 0.8, 1.1, gx, 3.4, Z.z + s * (c / 2 + 0.1), HEDGE, "#5c8f48", 10, true); } for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI; M.box(1.1, 0.8, 1.55, gx, 3.1 + Math.sin(a) * 1.9, Z.z + Math.cos(a) * c * 0.48, HEDGE, INK.green); }
}
export function mill(M, T, P, height) {
  const A = P.mill, y = height(A.x, A.z) - 0.4; M.at(A.x, y, A.z).round(4.1, 3.5, 3, 0, 0, 0, STONE, INK.stone, 14).round(3.5, 2.6, 7, 0, 3, 0, PLANKS, "#e4d9c1", 14).round(3.3, 3.3, 0.16, 0, 3, 0, PLANKS, "#7a5536", 14, true).round(3, 0.06, 3, 0, 10, 0, TILES, INK.rose, 14); M.arch(1.5, 2.4, 3.75, 0.3, 0, PLANKS, "#39496e", Math.PI / 2); for (const q of [5, 8]) M.window(0.8, 1.2, 3.3 - (q - 3) * 0.13, q, 0, Math.PI / 2); M.box(2.4, 0.35, 0.35, 2.4, 9.1, 0, PLANKS, "#4b3323"); T.post(A.x, A.z, 4);
  const S = new Mason(); S.box(0.5, 0.5, 0.5, 0, -0.25, 0, PLANKS, "#4b3323"); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = (u, v, e) => [0.1 + e, u * s + v * c, u * c - v * s, v, u]; S.face([q(0, -0.1, 0), q(7.4, -0.1, 0), q(7.4, 0.1, 0), q(0, 0.1, 0)], PLANKS, "#4b3323"); S.face([q(1.4, 0.1, 0.1), q(7.3, 0.1, 0.1), q(7.3, 1.7, -0.12), q(1.4, 1.5, -0.12)], STRIPES, INK.cream); for (let k = 0; k < 7; k++) { const u = 1.4 + k * 0.97; S.face([q(u, -0.5, 0.13), q(u + 0.08, -0.5, 0.13), q(u + 0.08, 1.7, 0), q(u, 1.7, 0)], PLANKS, "#5b3f2b"); } } return { geo: S.geometry(), at: [A.x + 3.7, y + 9.3, A.z] };
}
// A toadstool, its foot at the ground. s: how tall
export function toadstool(M, x, y, z, s, colour) { M.at(x, y - 0.1, z).round(0.2 * s, 0.13 * s, 0.8 * s, 0, 0, 0, PLAIN, "#efe4cf", 8).round(0.14 * s, 0.62 * s, 0.06 * s, 0, 0.74 * s, 0, GLOW, "#f5d9c0", 12).round(0.64 * s, 0.5 * s, 0.16 * s, 0, 0.8 * s, 0, GLOW, colour, 12).round(0.5 * s, 0.24 * s, 0.17 * s, 0, 0.96 * s, 0, GLOW, colour, 12).round(0.24 * s, 0.01, 0.07 * s, 0, 1.13 * s, 0, GLOW, colour, 12); for (let i = 0; i < 7; i++) { const a = i * 0.9, r = (i % 2 ? 0.52 : 0.3) * s; M.round(0.075 * s, 0.05 * s, 0.05 * s, Math.cos(a) * r, (i % 2 ? 0.92 : 1.07) * s, Math.sin(a) * r, GLOW, "#fff6e4", 6, true); } }
