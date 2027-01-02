// Draws the ground: detailed 1 m tiles along the trail, 16 m tiles around them, one coarse sheet to the horizon.
// Coarser layers are pushed down under finer ones that are showing, so they never poke through.
import { slimColor } from "./city-buf.js";
import { steady } from "./steady.js";
import * as THREE from "../vendor/three.module.min.js";
import { UNDER_GLSL, underUniforms } from "./shine.js";
import { DIRT, ROCK, SAND, MUD, SNOW, GRASS, GRAVEL, BED, ASPHALT, ICE } from "./surfaces.js";
import { SHADE_GLSL, shadeUniforms } from "./hill-shade.js";
import { EarthView } from "./earth-view.js";
import { NATURAL, NATURAL_GLSL } from "./natural.js";
import { photo } from "./work.js";
import { REFL_GLSL, reflUniforms } from "./reflect.js";
import { HIGH_GLSL, HIGH_EDGE, HIGH_TRACE, HIGH_GRAIN, HIGH_CLIFF, highTexture } from "./ground-high.js";

const lin = c => Math.pow(c / 255, 2.2);
// the same curve from a table, for the picture colours read at every point of the ground (16 steps to a byte, read between them)
const LIN = new Float32Array(255 * 16 + 2); for (let i = 0; i < LIN.length; i++) LIN[i] = Math.pow(i / (255 * 16), 2.2);
const FAR_PARTS = 4, MID_PARTS = 1, MID_DROP = 80;      // the far sheet and each 16 m sheet are drawn in this many pieces a side (a draw call each: the 16 m sheets gain too little to be worth theirs)
const linT = c => { const f = c * 16, i = f | 0; return LIN[i] + (LIN[i + 1] - LIN[i]) * (f - i); };
const L = (r, g, b) => [lin(r), lin(g), lin(b)];
const TOWN = L(152, 148, 140);      // a town's pavements and squares (a circuit with `paved.street`): pale stone, not road black
// Ground colours by landscape (sRGB bytes): dirt, rock, sand, mud, snow, grass, gravel, creek bed
// How much of the far country is under trees, by the kind of country (what the trail's own trees would add up to from a distance).
export const isTrail = m => /^t[0-9]+$/.test(m.id) || m.biome === "jungle";      // the real trails wear the photographed ground; so does the jungle road
// On High every other place wears it too: the pits and arenas, the circuits, the mountain roads, the park. Not open dunes (sand
// with its own ripples) or a town's ground (asphalt and concrete).
export const photoGround = (m, full) => isTrail(m) || m.biome === "polar" || (!!full && !m.dunes && !m.city && !(m.paved && (m.paved.street || m.paved.flush)));
const TREE_COVER = { boreal: 0.92, jungle: 1, forest: 0.95, pine: 0.8, alpine: 0.75, sierra: 0.65, prairie: 0.3, desert: 0.14, slickrock: 0.1 };
export const PALETTES = {
  slickrock: { cls: [L(168, 116, 86), L(226, 176, 142), L(214, 152, 108), L(84, 56, 40), L(240, 242, 248), L(138, 132, 84), L(180, 140, 112), L(120, 92, 70), L(54, 55, 58)], far: L(196, 138, 104), cliff: L(190, 124, 92), veg: L(96, 104, 62), tint: 0.5, band: 1.0 },
  desert:    { cls: [L(150, 118, 88), L(150, 126, 110), L(206, 176, 132), L(82, 60, 44), L(240, 242, 248), L(140, 134, 84), L(166, 148, 124), L(118, 100, 80), L(54, 55, 58)], far: L(170, 140, 108), cliff: L(134, 108, 92), veg: L(104, 110, 66), tint: 0.55, band: 0.5 },
  // open dunes (`meta.dunes`): pale gold all over, the hard flats a shade greyer
  dunes:     { cls: [L(232, 204, 166), L(150, 126, 110), L(240, 203, 153), L(82, 60, 44), L(240, 242, 248), L(140, 134, 84), L(180, 158, 128), L(118, 100, 80), L(54, 55, 58)], far: L(170, 140, 108), cliff: L(222, 186, 138), veg: L(104, 110, 66), tint: 0.3, band: 0 },
  alpine:    { cls: [L(112, 90, 68), L(136, 132, 128), L(180, 160, 128), L(66, 50, 38), L(242, 244, 250), L(104, 128, 66), L(140, 132, 122), L(104, 100, 92), L(54, 55, 58)], far: L(96, 112, 84), cliff: L(128, 124, 122), veg: L(52, 78, 48), tint: 0.5, band: 0.15 },
  sierra:    { cls: [L(128, 104, 80), L(176, 172, 164), L(200, 184, 150), L(72, 54, 40), L(242, 244, 250), L(112, 128, 70), L(160, 152, 138), L(120, 116, 106), L(54, 55, 58)], far: L(120, 124, 100), cliff: L(170, 166, 158), veg: L(58, 82, 50), tint: 0.5, band: 0.1 },
  jungle:    { cls: [L(168, 94, 56), L(132, 112, 92), L(196, 160, 116), L(122, 66, 38), L(242, 244, 250), L(80, 112, 46), L(166, 112, 78), L(112, 76, 48), L(54, 55, 58)], far: L(48, 86, 40), cliff: L(150, 92, 60), veg: L(36, 78, 32), tint: 0.3, band: 0.1 },
  forest:    { cls: [L(104, 80, 56), L(124, 118, 108), L(176, 152, 112), L(64, 46, 32), L(242, 244, 250), L(86, 122, 58), L(138, 126, 110), L(96, 88, 74), L(54, 55, 58)], far: L(66, 98, 60), cliff: L(118, 110, 100), veg: L(46, 82, 42), tint: 0.5, band: 0.2 },
  boreal:    { cls: [L(98, 84, 60), L(132, 130, 124), L(186, 166, 128), L(66, 50, 36), L(242, 244, 250), L(96, 128, 62), L(172, 158, 138), L(98, 90, 76), L(54, 55, 58)], far: L(58, 88, 58), cliff: L(120, 118, 112), veg: L(42, 74, 42), tint: 0.5, band: 0.05 },      // pale granite gravel
  pine:      { cls: [L(128, 104, 74), L(132, 124, 112), L(214, 196, 152), L(70, 52, 36), L(242, 244, 250), L(104, 132, 66), L(160, 148, 126), L(110, 100, 82), L(54, 55, 58)], far: L(84, 110, 66), cliff: L(126, 116, 104), veg: L(58, 92, 48), tint: 0.5, band: 0.1 },
  prairie:   { cls: [L(120, 96, 66), L(140, 130, 116), L(196, 172, 128), L(68, 50, 34), L(242, 244, 250), L(128, 140, 70), L(156, 142, 120), L(104, 94, 78), L(54, 55, 58)], far: L(124, 136, 78), cliff: L(134, 122, 106), veg: L(76, 104, 50), tint: 0.55, band: 0.2 },
  // the hills behind Monterey in a dry summer (`meta.look`, Laguna Seca): straw-gold grass, pale sandy earth
  golden:    { cls: [L(176, 150, 112), L(150, 138, 118), L(206, 184, 144), L(84, 64, 46), L(242, 244, 250), L(190, 162, 100), L(178, 166, 146), L(104, 94, 78), L(70, 71, 74)], far: L(176, 156, 102), cliff: L(150, 132, 106), veg: L(88, 96, 56), tint: 0.5, band: 0.1 },
  // an English airfield (`meta.look`, the Top Gear test track): mown grass, and paving weathered grey
  airfield:  { cls: [L(104, 84, 60), L(124, 118, 108), L(176, 152, 112), L(64, 46, 32), L(242, 244, 250), L(98, 126, 62), L(138, 126, 110), L(96, 88, 74), L(108, 109, 111)], far: L(84, 110, 66), cliff: L(118, 110, 100), veg: L(52, 84, 44), tint: 0.5, band: 0.2 },
  // Ross Island, Antarctica: dark volcanic gravel and lava, white snow, bare blue ice (the tenth colour)
  polar:     { cls: [L(134, 117, 103), L(116, 102, 92), L(150, 136, 122), L(90, 76, 66), L(250, 250, 250), L(236, 239, 243), L(142, 126, 112), L(120, 111, 104), L(54, 55, 58), L(140, 186, 212)], far: L(246, 247, 250), cliff: L(96, 84, 76), veg: L(108, 99, 91), tint: 0.12, band: 0.35 },
  // a city (js/city.js): open ground is concrete, lawns are kept green
  city:      { cls: [L(168, 166, 158), L(150, 146, 138), L(196, 180, 150), L(84, 70, 56), L(242, 244, 250), L(84, 124, 58), L(150, 146, 138), L(110, 104, 94), L(98, 98, 101)], far: L(150, 140, 118), cliff: L(134, 122, 106), veg: L(70, 100, 50), tint: 0.25, band: 0.2 }
};
// how each class reads to the shader: [rockiness, smooth-sand, gloss, -]
// and what it is made of: [wet, snow, grass, loose stone]
const KLS = [[0, 0, 0, 0.22], [0, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0.55, 0, 0, 0.75], [0, 0, 0, 0], [0, 0, 1, 0]];      // (ice: Antarctica has no grass, so its ground reads the grass channel as ice, RH_POLAR)
const MAT = [[0.25, 0.2, 0, 0], [1, 0, 0.05, 0], [0, 1, 0, 0], [0.1, 0.5, 0.7, 0], [0, 0.9, 0.5, 0], [0.1, 0.3, 0, 0], [0.5, 0.2, 0, 0], [0.6, 0.2, 0.6, 0], [0.25, 0.2, 0, 0], [0, 0, 0.8, 0]];

// Trail photos need actual coverage, separate from the old mixed recipe
// (e.g. 22% gravel in every dirt sample). Keep gloss and the creek mixture.
const COVERAGE = MAT.map((m,i) => [+(i === ROCK), +(i === SAND), m[2], 0]);
const CLASSES = KLS.map((k,i) => i === DIRT ? [0,0,0,0] : k);

// The points `_ease` looks at round a point of the ground: dx, dz, weight.
const EASE_AT = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = i * i + j * j; if (d < 6) EASE_AT.push(i, j, Math.exp(-d * 0.42)); }
const EASE_K = new Uint8Array(EASE_AT.length / 3);

// Signed distance to the path at mesh corners. The sign matters: interpolating
// absolute distance across the crown would merge the tracks on diagonal trails.
// Only rasterise segments within reach of the tile. Never touch world.ns/nd.
function trailMargins(g, w, tile, n, step) {
  const ox = tile.tx*w.NS, oz = tile.tz*w.NS, {px,pz} = w;
  const attr = new Int8Array(g.attributes.position.count*3);
  for (let i=0;i<attr.length;i+=3) attr[i]=127;
  if (step <= 2 && (isTrail(w.meta) || w.meta.biome === "polar")) {      // (wheel lanes: only where the line is a trail, not an arena's floor or a race track's)
    const dist = new Float32Array(n*n).fill(16);
    for (let k=1;k<px.length;k++) {
      const x=px[k-1]-ox, z=pz[k-1]-oz, dx=px[k]-px[k-1], dz=pz[k]-pz[k-1];
      if (x < -8 || z < -8 || x>w.NS+8 || z>w.NS+8) continue;
      const l2=dx*dx+dz*dz;
      if (!l2) continue;
      const right=Math.min(n-1,(x+8)/step), end=Math.min(n-1,(z+8)/step);
      for (let j=Math.max(0,Math.ceil((z-8)/step));j<=end;j++)
        for (let i=Math.max(0,Math.ceil((x-8)/step));i<=right;i++) {
          const a=i*step-x, b=j*step-z, u=Math.max(0,Math.min(1,(a*dx+b*dz)/l2));
          const r=(a-dx*u)**2+(b-dz*u)**2, q=j*n+i;
          if (r>=dist[q]) continue;
          dist[q]=r;
          attr[3*q]=Math.round(Math.sqrt(r)*(b*dx>a*dz ? 31 : -31));
        }
    }
  }
  g.setAttribute("aBank",new THREE.BufferAttribute(attr,3,true));
}

// Every near tile of one fineness joins its points up the same way, so they share one list of triangles; a tile that is dug has
// its own (js/earth-view.js). Its directions and colours go in 8 bytes a point each, not 12. A tile that goes lets go of the list
// first (`dropGround`), or the chip would throw it away under the others.
const JOINED = new Map();
function slimGround(g) {
  const k = g.index.array.length + "|" + g.attributes.position.count; let ix = JOINED.get(k); if (!ix) { JOINED.set(k, ix = g.index); ix.shared = true; } g.setIndex(ix);
  const A = g.attributes.normal.array, n = A.length / 3, d = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, A[i * 3 + c])) * 32767);
  g.setAttribute("normal", new THREE.BufferAttribute(d, 4, true)); slimColor(g);
}
function dropGround(mesh) { const g = mesh.geometry; if (g.index && g.index.shared) g.index = null; g.dispose(); }

// Added after Forest has placed the trunks. Stamp damp soil around their bases.
function rootShade(g, w, tile) {
  const bank=g.attributes.aBank, trunks=w.trees?.get(tile);
  if (!bank || !trunks?.length) return;
  const n=g.userData.bankSize, step=w.NS/(n-1);
  if (step>2) return;
  for (let t=0;t<trunks.length;t+=4) {
    const x=(trunks[t]-tile.tx*w.NS)/step, z=(trunks[t+1]-tile.tz*w.NS)/step;
    for (let j=Math.max(0,Math.floor(z)-1);j<=Math.min(n-1,z+2);j++)
      for (let i=Math.max(0,Math.floor(x)-1);i<=Math.min(n-1,x+2);i++) {
        const q=3*(j*n+i)+2;
        bank.array[q]=Math.max(bank.array[q],127-52*step*step*((i-x)**2+(j-z)**2));
      }
  }
}

function hash2(x, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}

// A four metre repeat. Red encodes shadow through sunlit leaf, green is
// exposed wood. Wrap stamps at all four sides before building mipmaps.
function duffTexture(hardwood) {
  const c=document.createElement("canvas"), n=512;
  c.width=c.height=n;
  const g=c.getContext("2d");
  g.fillStyle="#800000"; g.fillRect(0,0,n,n);
  let seed=812;
  const random=()=>hash2(seed++,98);
  function stamp(x,y,a,reach,draw) {
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const u=x+i*n, v=y+j*n;
      if (u < -reach || u>n+reach || v < -reach || v>n+reach) continue;
      g.setTransform(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),u,v);
      draw();
    }
  }
  g.lineCap="round";
  for (let i=0;i<(hardwood?790:2400);i++) {
    const length=3+random()*6, cone=!hardwood && i%97===0;
    const width=cone ? 3 : hardwood ? length*.54 : .49;
    const tone=155+Math.floor(random()*100);
    stamp(random()*n,random()*n,random()*6.283,14,()=>{
      g.fillStyle="#410000"; g.beginPath(); g.ellipse(1,1,length,width+.6,0,0,6.284); g.fill();
      g.fillStyle='rgb('+tone+',0,0)'; g.beginPath(); g.ellipse(0,0,length,width,0,0,6.284); g.fill();
      if (cone || hardwood) {
        g.strokeStyle="#8e0000"; g.lineWidth=.9; g.beginPath();
        g.moveTo(-length-2,0); g.lineTo(length,0);
        for(let x=-length*.55;x<length*.6;x+=3) { g.moveTo(x,0); g.lineTo(x+1,width*.78); g.moveTo(x,0); g.lineTo(x+1,-width*.78); }
        g.stroke();
      }
    });
  }
  for(let i=0;i<36;i++) {
    const root=i<6, len=root?128:29+random()*23, bend=14*random()-7;
    stamp(n*random(),n*random(),6.28*random(),len+12,()=>{
      for (let j=0;j<3;j++) {
        g.strokeStyle=["#310000","#87aa00","#b5ed00"][j];
        g.lineWidth=(root?8:3)-j*(root?3:1);
        g.beginPath(); g.moveTo(0,0); g.bezierCurveTo(len*.26,bend*3,len*.59,-bend*2,len,bend);
        g.moveTo(len*.62,0); g.lineTo(len*.83,10); g.stroke();
        g.translate(0,-.7);
      }
    });
  }
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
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

// Slopes of two tiling height fields, for light to catch: RG broken rock, BA lumps and stones.
function bumpTexture() {
  const n = 256, d = new Uint8Array(n * n * 4);
  const per = (x, z, s, k) => {
    const f = n / s, X = x / s, Z = z / s, ix = Math.floor(X), iz = Math.floor(Z); let fx = X - ix, fz = Z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
    const w = (a, b) => hash2(((a % f) + f) % f + s * 57 + k, ((b % f) + f) % f + k * 13);
    return (w(ix, iz) + (w(ix + 1, iz) - w(ix, iz)) * fx) * (1 - fz) + (w(ix, iz + 1) + (w(ix + 1, iz + 1) - w(ix, iz + 1)) * fx) * fz;
  };
  const rock = new Float32Array(n * n), lump = new Float32Array(n * n);
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const ridge = v => 1 - Math.abs(v * 2 - 1);
    rock[z * n + x] = ridge(per(x, z, 32, 1)) * 0.5 + ridge(per(x, z, 16, 2)) * 0.3 + per(x, z, 8, 3) * 0.14 + per(x, z, 4, 4) * 0.06;
    lump[z * n + x] = Math.pow(per(x, z, 8, 5), 2) * 0.55 + per(x, z, 16, 6) * 0.3 + per(x, z, 4, 7) * 0.15;
  }
  const at = (a, x, z) => a[((z + n) % n) * n + (x + n) % n];
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const o = (z * n + x) * 4, e = v => Math.max(0, Math.min(255, 127.5 + v * 127.5));
    d[o] = e((at(rock, x + 1, z) - at(rock, x - 1, z)) * 5); d[o + 1] = e((at(rock, x, z + 1) - at(rock, x, z - 1)) * 5);
    d[o + 2] = e((at(lump, x + 1, z) - at(lump, x - 1, z)) * 5); d[o + 3] = e((at(lump, x, z + 1) - at(lump, x, z - 1)) * 5);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = false;
  return t;
}

// Photos of real ground, one layer per ground type (textures/README.md). Each is a photo divided by its own
// average, so it puts real grain on the ground's colour and leaves the colour to the trail. Grey until it loads.
const PHOTO_N = 512, PHOTO_LAYERS = 8;
function photoTexture(file = "ground.jpg", aniso = 4) {
  const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  const url = new URL("../textures/" + file, import.meta.url).href;
  photo(steady(url), "image/jpeg").then(p => {      // (its pixels are read by a worker: js/work.js)
    if (t.gone || p.w !== PHOTO_N || p.h !== PHOTO_N * PHOTO_LAYERS) return;
    const full = new THREE.DataArrayTexture(new Uint8Array(p.data.buffer), PHOTO_N, PHOTO_N, PHOTO_LAYERS);
    full.format = THREE.RGBAFormat; full.wrapS = full.wrapT = THREE.RepeatWrapping; full.generateMipmaps = true;
    full.minFilter = THREE.LinearMipmapLinearFilter; full.magFilter = THREE.LinearFilter; full.anisotropy = aniso; full.needsUpdate = true;
    t.swap && t.swap(full);
  }).catch(() => {});      // no connection: the ground goes without its grain
  return t;
}

export class TerrainView {
  constructor(scene, world, colorImg, photos = true, bare = false, full = false) {
    this.full = full && photos; this.highOn = { value: 0 };      // High graphics: the sharper photos and the traced ground (js/ground-high.js)
    this.bare = bare;      // Low graphics: the plain ground (`_bareMaterial`), and fine ground only close to the rig
    this.scene = scene; this.world = world; this.meta = world.meta;
    this.polar = this.meta.biome === "polar"; this.trailDetail = !bare && photoGround(this.meta, this.full);
    this.layer = this.trailDetail ? COVERAGE : MAT; this.classes = this.trailDetail ? CLASSES : KLS;
    this.pal = PALETTES[this.meta.dunes ? "dunes" : this.meta.look || this.meta.biome] || PALETTES.forest;
    if (this.meta.clay) { const c = this.pal.cls.slice(); c[DIRT] = this.full ? L(142, 108, 82) : L(196, 152, 108); this.pal = { ...this.pal, cls: c, tint: 0 }; }      // the derby's pit: dry clay, not the arena's dark, damp floor
    if (this.meta.rows) { const c = this.pal.cls.slice(); c[DIRT] = L(206, 190, 158); this.pal = { ...this.pal, cls: c, tint: 0.15 }; }      // Paris: the gardens are laid out in pale sand
    // Where a city ends, the far ground goes on as town: gray, and not the bare hills of the picture (js/city-edge.js builds on it)
    if (this.meta.city) { const T = world.NS, q = (this.meta.near.packs || []).flatMap(p => p.tiles); this.cityBox = this.meta.rows || (q.length ? [[Math.min(...q.map(t => t[0])) * T, Math.min(...q.map(t => t[1])) * T, (Math.max(...q.map(t => t[0])) + 1) * T, (Math.max(...q.map(t => t[1])) + 1) * T]] : null); }
    // A city on High: the photographed asphalt is darker than the plain colour it is laid over, and a street came out coal black
    if (this.full && this.meta.city) { const c = this.pal.cls.slice(); c[ASPHALT] = this.meta.rows ? L(102, 107, 116) : L(130, 129, 128); this.pal = { ...this.pal, cls: c }; }
    else if (!bare && this.meta.city && (this.meta.rows || this.meta.sky === "london")) { const c = this.pal.cls.slice(); c[ASPHALT] = this.meta.rows ? L(116, 120, 127) : L(126, 127, 129); c[GRASS] = L(98, 118, 66); this.pal = { ...this.pal, cls: c }; }      // (London and Paris on Medium: worn grey streets, mown lawns)
    // A mountain road baked with a graded summer picture (`paved.summer`): the ground takes nearly all its hue and its
    // light and dark from that picture, so meadows, scree, rock ribs and old snow show as they lie, near and far.
    if (this.meta.paved && this.meta.paved.summer) { const c = this.pal.cls.slice(); c[GRASS] = L(112, 150, 64); c[ROCK] = L(150, 148, 142); c[DIRT] = L(120, 116, 86); this.pal = { ...this.pal, cls: c, tint: 0.92, direct: 0.85, cliff: L(104, 103, 100) }; }
    // A road whose ground takes its colour from the satellite picture as it is (`paved.picture`: how much of it)
    if (this.meta.paved && this.meta.paved.picture) this.pal = { ...this.pal, tint: 0.92, direct: this.meta.paved.picture };
    if (this.meta.paved && this.meta.paved.street) {      // where the town is: a circle round the lap, with room for its edges
      const P = this.meta.path; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const q of P) { x0 = Math.min(x0, q[0] / 10); x1 = Math.max(x1, q[0] / 10); z0 = Math.min(z0, q[1] / 10); z1 = Math.max(z1, q[1] / 10); }
      this.town = [(x0 + x1) / 2, (z0 + z1) / 2, (Math.hypot(x1 - x0, z1 - z0) / 2 + 250) ** 2];
    }
    this.colorImg = colorImg;       // {data,w,h} of the satellite picture, or null
    if (colorImg) {
      // its mean, so the picture tints the ground types rather than replacing them
      let r = 0, g = 0, b = 0, n = 0; const d = colorImg.data;
      for (let i = 0; i < d.length; i += 4 * 37) { r += lin(d[i]); g += lin(d[i + 1]); b += lin(d[i + 2]); n++; }
      this.cmean = [r / n, g / n, b / n];
    }
    this.detail = detailTexture(); this.bump = bumpTexture();
    if (photos) { this.photo = { value: photoTexture() }; this.photo.value.swap = full => { this.photo.value.dispose(); this.photo.value = full; };
      // the shape of the same eight surfaces (textures/relief.jpg): slope in red and green, for the light to catch
      this.relief = { value: photoTexture("relief.jpg", 1) }; this.relief.value.swap = full => { this.relief.value.dispose(); this.relief.value = full; }; }
    if (this.full) this._sharpen();
    // the sun and sky the wet and snowy ground shines with (the game sets these from its sky)
    this.light = { sun: { value: new THREE.Vector3(0.5, 0.6, 0.5).normalize() }, sunCol: { value: new THREE.Color(1, 0.92, 0.8) }, sky: { value: new THREE.Color(0.6, 0.72, 0.9) }, rain: { value: 0 }, snow: { value: 0 }, time: { value: 0 }, fine: { value: 0 },      // snow: fresh snow lying (falling-snow weather); time: seconds, for rain rings
      rig: { value: new THREE.Vector4(0, -1e5, 0, 0) }, rigBox: { value: new THREE.Vector4(1, 0, 1, 2.4) } };      // where the rig stands (x, y, z), its heading (cos, sin) and half its width and length: the ground under it is in its shade
    // the picture of tyre tracks around the rig (the game supplies it)
    this.track = { tex: { value: null }, o: { value: new THREE.Vector3(0, 0, 0) }, bind: () => { this.track.uo.value = this.track.o.value; }, uo: { value: null } };
    this.track.uo.value = this.track.o.value;
    if (this.trailDetail && TREE_COVER[this.meta.biome]>=.6) this.duff=duffTexture(this.meta.biome==="forest" || this.meta.biome==="jungle");
    this.mat = bare ? this._bareMaterial(1) : this._material(1);
    this.matMid = bare ? this._bareMaterial(2) : this._material(2);      // the 16 m sheets beyond the detailed ground: the same look, plus the tree cover no tree stands there to give
    this.matFar = bare ? this._bareMaterial(0) : this._material(0);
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

  // The ground on Low graphics: the colours the tiles were built with, one read of grain, the hills' shade, tyre tracks,
  // falling snow and rain, the dark under the rig and the far woods. No photos, bumps, shine or puddles: the full
  // ground above reads a dozen and more textures at every pixel, which is most of a frame on an older tablet.
  _bareMaterial(near) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    const tex = this.detail, L = this.light;
    const cover = this.meta.dunes || this.meta.city || (this.meta.paved && this.meta.paved.street) ? 0 : TREE_COVER[this.meta.biome] || 0;
    m.defines = {};
    if (near && this.meta.biome === "jungle") m.defines.RH_JUNGLE = 1;
    if (near) m.defines.RH_NEAR = 1; else m.defines.RH_SHADE_PIX = 1;
    if (near !== 1 && cover > 0) m.defines.RH_TREES = 1;
    if (this.meta.rows) m.defines.RH_QUAY = 1;      // (a river between quay walls: the ground's slope down to its bed is not drawn, or it would stick out through the walls)
    m.onBeforeCompile = sh => {
      if (m.defines.RH_QUAY) sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\n{ vec3 rhQ = normalize(cross(dFdx(vWp), dFdy(vWp))); if (abs(rhQ.y) < 0.93) discard; }");
      sh.uniforms.uDetail = { value: tex }; sh.uniforms.uTrack = this.track.tex; sh.uniforms.uTrackO = this.track.uo;
      shadeUniforms(sh.uniforms); sh.uniforms.uRain = L.rain; sh.uniforms.uSnow = L.snow; sh.uniforms.uRig = L.rig; sh.uniforms.uRigBox = L.rigBox;
      sh.uniforms.uVeg = { value: new THREE.Vector4(this.pal.veg[0], this.pal.veg[1], this.pal.veg[2], cover) };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aMat;\nattribute vec4 aCls;\nvarying vec3 vWp;\nvarying vec4 vK;\n#ifndef RH_SHADE_PIX\nvarying float vHill;\n" + SHADE_GLSL + "#endif")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;\nvK = vec4(aMat.x, aMat.w, aCls.x, aCls.y);\n#ifndef RH_SHADE_PIX\nvHill = rhShade(vWp.xz);\n#endif");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;\n#ifdef RH_SHADE_PIX\n" + SHADE_GLSL + "#else\nvarying float vHill;\n#endif\nuniform sampler2D uTrack;\nuniform vec3 uTrackO;\nuniform float uRain;\nuniform float uSnow;\nuniform vec4 uRig;\nuniform vec4 uRigBox;\nuniform vec4 uVeg;\nvarying vec3 vWp;\nvarying vec4 vK;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            // (vK: rock, the driven line, wet ground, snow)
            vec3 c = diffuseColor.rgb;
            float upY = dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            #ifdef RH_NEAR
            vec4 d = texture2D(uDetail, vWp.xz * 0.073 + 0.37);
            #ifdef RH_JUNGLE
            c = mix(c, vec3(0.085, 0.056, 0.03), smoothstep(0.08, 0.2, c.r - c.g) * (1.0 - vK.y) * (1.0 - vK.z) * 0.85);      // rotting leaves off the road, as the full ground has
            #endif
            c *= (0.84 + 0.32 * d.g) * (1.0 - 0.2 * vK.y);
            #else
            vec4 d = texture2D(uDetail, vWp.xz * 0.0091 + 0.11);
            c *= 0.84 + 0.32 * d.g;
            #endif
            if (uSnow > 0.0) c = mix(c, vec3(0.8, 0.84, 0.9), uSnow * smoothstep(0.6, 0.86, upY) * smoothstep(0.1, 0.28, d.g) * (1.0 - vK.y * 0.75) * (1.0 - vK.z) * 0.94);
            #ifdef RH_TREES
            { float rhDist = length(vWp - cameraPosition);
              vec4 t1 = texture2D(uDetail, vWp.xz * 0.011);
              float cov = smoothstep(0.62 - uVeg.w * 0.5, 0.74 - uVeg.w * 0.42, t1.r * 0.6 + t1.a * 0.4) * smoothstep(0.7, 0.86, upY) * (1.0 - vK.x * 0.85) * (1.0 - vK.w) * (1.0 - vK.z) * (1.0 - vK.y) * smoothstep(70.0, 190.0, rhDist);
              c = mix(c, uVeg.rgb * (0.62 + 0.5 * t1.g), cov * 0.9); }
            #endif
            #ifdef RH_SHADE_PIX
            c *= rhShade(vWp.xz);
            #else
            c *= vHill;
            #endif
            #ifdef RH_NEAR
            vec2 tuv = (vWp.xz - uTrackO.xy) * uTrackO.z;
            if (tuv.x > 0.002 && tuv.y > 0.002 && tuv.x < 0.998 && tuv.y < 0.998) {
              vec2 t0 = texture2D(uTrack, tuv).rg;
              c *= (1.0 - 0.3 * t0.r) * (1.0 - t0.g * 0.55 - t0.g * t0.g * 0.33);
            }
            { vec2 rd = vWp.xz - uRig.xz; rd = vec2(rd.x * uRigBox.x + rd.y * uRigBox.y, rd.y * uRigBox.x - rd.x * uRigBox.y) / uRigBox.zw;
              c *= 1.0 - 0.5 * (1.0 - smoothstep(0.55, 1.5, length(rd))) * (1.0 - smoothstep(0.5, 2.2, uRig.y - vWp.y)); }
            #endif
            diffuseColor.rgb = c * (1.0 - uRain * 0.3 * (1.0 - vK.w));
          }`);
    };
    return m;
  }

  // High: fetch the sharper photos and their shapes, and change over once both are here.
  _sharpen() {
    const got = {}, slot = this.sharp = { photo: {}, relief: {} };
    const take = (k, t) => { got[k] = t; if (!got.photo || !got.relief) return;
      for (const j of ["photo", "relief"]) { this[j].value.gone = true; this[j].value.dispose(); this[j].value = got[j]; } this.highOn.value = 1; };
    for (const k of ["photo", "relief"]) slot[k].swap = t => take(k, t);
    const town = this.meta.city || (this.meta.paved && (this.meta.paved.street || this.meta.paved.flush));      // a town's open ground is asphalt and concrete, not soil
    highTexture(2048, i => (town && i === 2 ? "road" : i) + ".webp", 16, slot.photo); highTexture(1024, i => (town && i === 2 ? "road" : i) + "-shape.jpg", 8, slot.relief);
  }
  _material(near) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    const tex = this.detail, bump = this.bump, band = this.pal.band, L = this.light;
    if (near) { m.defines = { RH_NEAR: 1 }; if (this.photo) m.defines.RH_PHOTO = 1; if (this.full) m.defines.RH_HIGH = 1; }
    else m.defines = { RH_SHADE_PIX: 1 };      // the far sheet's corners are 141 m apart: it reads the hills' shade at every pixel; nearer ground reads it at its corners, which costs nothing per pixel
    const cover = this.meta.dunes || this.meta.city || (this.meta.paved && this.meta.paved.street) ? 0 : TREE_COVER[this.meta.biome] || 0;
    if (near !== 1 && cover > 0) (m.defines || (m.defines = {})).RH_TREES = 1;
    if (this.trailDetail && (near === 1 || near === true) && this.photo) m.defines.RH_TRAIL = 1;
    if (this.trailDetail && near !== 1 && near !== true && !this.polar) m.defines.RH_COUNTRY=1;
    if (this.polar) m.defines.RH_POLAR = 1;
    if (m.defines.RH_TRAIL && this.duff) m.defines.RH_DUFF=1;
    if (m.defines.RH_TRAIL && this.meta.biome==="slickrock") m.defines.RH_FINS=1;
    if (near === 1 && m.defines.RH_TRAIL) m.defines.RH_BANK = 1;
    if (near && cover >= 0.6) m.defines.RH_WOODS = 1; if (near && this.meta.biome === "jungle") m.defines.RH_JUNGLE = 1;
    if (this.meta.dunes) m.defines.RH_DUNES = 1;
    if (this.meta.rows) m.defines.RH_QUAY = 1;      // (a river between quay walls: the ground's slope down to its bed is not drawn, or it would stick out through the walls)
    m.onBeforeCompile = sh => {
      if (m.defines.RH_QUAY) sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\n{ vec3 rhQ = normalize(cross(dFdx(vWp), dFdy(vWp))); if (abs(rhQ.y) < 0.93) discard; }");
      sh.uniforms.uDetail = { value: tex }; sh.uniforms.uBump = { value: bump }; sh.uniforms.uBand = { value: band };
      if (m.defines.RH_DUFF) sh.uniforms.uDuff={value:this.duff};
      if (m.defines.RH_TRAIL) sh.uniforms.uSoil = { value: [ROCK,ROCK,DIRT,GRAVEL,GRASS,SAND,MUD,SNOW].map(i => new THREE.Vector3(...this.pal.cls[i])) };
      if (m.defines.RH_HIGH) sh.uniforms.uHighOn = this.highOn;
      if (this.photo) { sh.uniforms.uPhoto = this.photo; sh.uniforms.uRelief = this.relief; sh.uniforms.uRockL = { value: this.meta.biome === "slickrock" || this.meta.biome === "desert" ? 1 : 0 }; }
      sh.uniforms.uTrack = this.track.tex; sh.uniforms.uTrackO = this.track.uo;
      if (m.defines && m.defines.RH_HIGH) underUniforms(sh.uniforms); sh.uniforms.uSun = L.sun; sh.uniforms.uSunCol = L.sunCol; sh.uniforms.uSkyCol = L.sky; shadeUniforms(sh.uniforms); reflUniforms(sh.uniforms); sh.uniforms.uNatural = NATURAL; sh.uniforms.uRain = L.rain; sh.uniforms.uSnow = L.snow; sh.uniforms.uTime = L.time; sh.uniforms.uFine = L.fine; sh.uniforms.uRig = L.rig; sh.uniforms.uRigBox = L.rigBox; sh.uniforms.uVeg = { value: new THREE.Vector4(this.pal.veg[0], this.pal.veg[1], this.pal.veg[2], cover) };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aMat;\nattribute vec4 aCls;\nvarying vec4 vMat;\nvarying vec4 vCls;\nvarying vec3 vWp;\n#ifndef RH_SHADE_PIX\nvarying float vHill;\n" + SHADE_GLSL + "#endif")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMat = aMat;\nvCls = aCls;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;\n#ifndef RH_SHADE_PIX\nvHill = rhShade(vWp.xz);\n#endif");
      if (m.defines.RH_BANK) sh.vertexShader = "attribute vec3 aBank; varying vec3 vBank;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvBank=aBank;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n#ifdef RH_HIGH\n" + UNDER_GLSL + "#endif\n#ifdef RH_PHOTO\nuniform sampler2DArray uPhoto;\n#ifdef RH_TRAIL\nuniform vec3 uSoil[8];\n#ifdef RH_DUFF\nuniform sampler2D uDuff;\n#endif\n#ifdef RH_BANK\nvarying vec3 vBank;\n#endif\n#endif\nuniform sampler2DArray uRelief;\nuniform float uRockL;\n#endif\nuniform sampler2D uDetail;\nuniform sampler2D uBump;\n#ifdef RH_SHADE_PIX\n" + SHADE_GLSL + "#else\nvarying float vHill;\n#endif\n" + REFL_GLSL + NATURAL_GLSL + "uniform sampler2D uTrack;\nuniform vec3 uTrackO;\nuniform float uBand;\nuniform vec3 uSun;\nuniform vec3 uSunCol;\nuniform vec3 uSkyCol;\nuniform float uRain;\nuniform float uSnow;\nuniform float uTime;\nuniform float uFine;\nuniform vec4 uRig;\nuniform vec4 uRigBox;\nuniform vec4 uVeg;\nvarying vec4 vMat;\nvarying vec4 vCls;\nvarying vec3 vWp;" + (m.defines.RH_HIGH ? HIGH_GLSL : ""))
        .replace("#include <color_fragment>", `#include <color_fragment>
          float rhDist = length(vWp - cameraPosition);
          #ifdef RH_HIGH
          float rhFine = 1.0;      // High: always all of it
          #else
          float rhFine = uFine;
          #endif
          float fineD = 1.0 + rhFine * 0.8;      // going slowly on a device with room: the fine detail reaches farther out
          float nearK = 1.0 - smoothstep(18.0 * fineD, 90.0 * fineD, rhDist);
          float closeK = 1.0 - smoothstep(8.0, 45.0, rhDist);
          vec4 d1 = texture2D(uDetail, vWp.xz * 0.61);
          vec4 d2 = texture2D(uDetail, vWp.xz * 0.073 + 0.37);
          vec4 d3 = texture2D(uDetail, vWp.xz * 0.0091 + 0.11);
          // a steep face is read from its side, not from above, so its grain is not drawn out into streaks down the slope
          // (not on Low, which keeps the cheaper ground it had)
          float steepK = 0.0, rhNy = 0.0; vec2 sideW = vec2(0.5);
          #ifdef RH_PHOTO
          vec3 rhWn = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
          steepK = (1.0 - smoothstep(0.62, 0.8, rhWn.y)) * (1.0 - smoothstep(55.0, 100.0, rhDist));      // only as far out as a smear can be seen
          sideW = rhWn.xz * rhWn.xz; sideW /= max(sideW.x + sideW.y, 0.0001);
          #endif
          if (steepK > 0.02) {
            d1 = mix(d1, texture2D(uDetail, vWp.zy * 0.61) * sideW.x + texture2D(uDetail, vWp.xy * 0.61) * sideW.y, steepK);
            d2 = mix(d2, texture2D(uDetail, vWp.zy * 0.073 + 0.37) * sideW.x + texture2D(uDetail, vWp.xy * 0.073 + 0.37) * sideW.y, steepK);
          }
          // what the ground is here: x wet (mud, creek bed), y snow, z grass, w loose stone
          float wetK = vCls.x, snowK = vCls.y, grassK = vCls.z, gravK = vCls.w, rockK = vMat.x, iceK = 0.0;
          #ifdef RH_POLAR
          iceK = grassK; grassK = 0.0;
          #endif
          // snow that is falling lies where it can: on ground level enough to hold it, thin on the driven line, none in water,
          // with the ground still showing through in patches
          float snowW = 0.0;
          if (uSnow > 0.0) { float upY = dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            snowW = uSnow * smoothstep(0.6, 0.86, upY) * smoothstep(0.22, 0.42, d2.g * 0.55 + d3.g * 0.6 + d1.r * 0.12 * nearK) * (1.0 - vMat.w * 0.75) * (1.0 - wetK);
            snowK = max(snowK, snowW); grassK *= 1.0 - snowW; gravK *= 1.0 - snowW * 0.8; }
          float sandK = vMat.y * (1.0 - snowK) * (1.0 - wetK); vec3 rhTurn = vec3(1.0);
          ` + (m.defines.RH_HIGH && m.defines.RH_TRAIL ? HIGH_EDGE : "") + `
          vec2 rhN = vec2(0.0); float rhSpec = 0.0, rhShine = 28.0, rhSpark = 0.0, rhPud = 0.0;
          {
            vec3 c = mix(diffuseColor.rgb * rhTurn, vec3(0.8, 0.84, 0.9), snowW * 0.94);
            float grain = mix(1.0, 0.8 + 0.4 * d1.r, nearK);
            float blotch = 0.9 + 0.2 * d2.g;
            float far = 0.9 + 0.2 * d3.g;
            // rock: joints at two sizes, bedding that runs level across the slope, pale lichen and dark water stain
            float crack = mix(1.0, 0.76 + 0.24 * d2.b, rockK * 0.8) * mix(1.0, 0.6 + 0.4 * d1.b, rockK * nearK * 0.6);
            float bandv = texture2D(uDetail, vec2(vWp.y * 0.19 + d3.g * 0.6, vWp.y * 0.023)).g;
            float band = mix(1.0, 0.84 + 0.32 * bandv, rockK * uBand);
            float pebble = mix(1.0, 1.0 - 0.45 * d1.a, (1.0 - vMat.y) * (1.0 - rockK * 0.5) * (1.0 - grassK) * (1.0 - snowK * 0.8) * (1.0 - iceK) * (1.0 - wetK * 0.6) * nearK);
            c *= grain * blotch * far * crack * band * pebble;
            c = mix(c, c * vec3(0.84, 0.9, 0.8) + 0.015, rockK * smoothstep(0.58, 0.78, d3.g * 0.45 + d2.g * 0.55) * 0.45);
            c *= mix(1.0, 0.8, rockK * smoothstep(0.42, 0.25, d3.r * 0.5 + d2.r * 0.5) * 0.6);
            // plain dirt: drier pale patches, damp dark ones, and a scatter of pale stones and litter
            float dirtK = clamp(1.0 - rockK - sandK - wetK - snowK - grassK - iceK - max(gravK - 0.25, 0.0) * 1.3, 0.0, 1.0);
            #ifdef RH_TRAIL
            dirtK = max(0.0, 1.0 - rockK - sandK - wetK - snowK - grassK - gravK - iceK);
            #endif
            #ifdef RH_POLAR
            // bare ice: deep blue where it is clear, milky with bubbles, white healed cracks running through it, a film of blown snow
            if (iceK > 0.01) {
              float vein = max(1.0 - smoothstep(0.02, 0.16, d2.b), (1.0 - smoothstep(0.04, 0.3, d3.b)) * 0.8), fine = (1.0 - smoothstep(0.03, 0.2, d1.b)) * nearK * 0.4;
              vec3 ice = mix(vec3(0.11, 0.33, 0.47), vec3(0.36, 0.6, 0.72), smoothstep(0.3, 0.7, d2.g * 0.6 + d3.g * 0.4));
              ice = mix(ice, vec3(0.68, 0.8, 0.88), clamp(vein * 0.75 * (1.0 - smoothstep(60.0, 260.0, rhDist)) + fine, 0.0, 0.85));
              ice = mix(ice, vec3(0.79, 0.83, 0.9), smoothstep(0.52, 0.68, d3.r * 0.4 + d2.r * 0.35 + d3.g * 0.25) * 0.85);
              ice = mix(ice, vec3(0.52, 0.7, 0.8), 0.6 * smoothstep(120.0, 600.0, rhDist));      // (from far off it is paler: blown snow lies all over it)
              c = mix(c, ice, iceK);
            }
            // packed snow: long low ridges the wind has carved, all one way
            { float w1 = texture2D(uDetail, vec2(vWp.x * 0.028 + vWp.z * 0.011, vWp.z * 0.19 - vWp.x * 0.075)).g; float wr = smoothstep(0.42, 0.62, w1);
              c = mix(c, c * mix(vec3(0.9, 0.925, 0.96), vec3(1.06), wr), snowK * (1.0 - smoothstep(120.0, 420.0, rhDist)) * (1.0 - iceK)); }
            #endif
            c = mix(c, c * vec3(1.22, 1.16, 1.05), dirtK * smoothstep(0.5, 0.75, d2.g * 0.6 + d3.r * 0.4) * 0.6);
            c *= mix(1.0, 0.8, dirtK * smoothstep(0.45, 0.25, d2.r) * 0.7);
            c = mix(c, c * vec3(1.7, 1.5, 1.2) + 0.01, dirtK * nearK * step(0.78, d1.a) * step(0.5, d1.g) * 0.55);
            #ifdef RH_WOODS
            // a woodland floor is not bare earth: moss and low green in patches off the driven line, and a litter of fallen
            // leaves and needles, paler and warmer than the soil, lying thickest between them
            { float off = (1.0 - vMat.w) * dirtK;
              #ifdef RH_JUNGLE
              c = mix(c, vec3(0.078, 0.05, 0.026) * (0.55 + 0.9 * d2.a) * (0.7 + 0.6 * d1.g), off * 0.88);      // rainforest: the red earth only shows where it is driven on or cut; the rest is rotting leaves
              #endif
              float moss = off * smoothstep(0.4, 0.6, d2.g * 0.6 + d3.g * 0.5 - d2.r * 0.15);
              c = mix(c, uVeg.rgb * (0.7 + 0.7 * d1.g) * (0.9 + 0.5 * d2.a), moss * 0.62);
              float leafy = off * (1.0 - moss * 0.8) * smoothstep(0.35, 0.6, d2.a * 0.7 + d3.r * 0.4);
              c = mix(c, c * vec3(1.55, 1.25, 0.85) + vec3(0.012, 0.007, 0.0), leafy * (0.25 + 0.55 * step(0.55, d1.a) * nearK)); }
            #endif
            // loose stone: each stone its own shade, some warm, some grey
            c *= mix(1.0, 0.66 + 0.7 * d1.a, gravK * nearK);
            c = mix(c, c * vec3(1.1, 1.0, 0.9), gravK * d2.r * 0.45);
            // grass: blades, dry straw patches and darker lush ones
            #ifdef RH_TRAIL
            // Broken swathes of faded seed and cool, damp thatch. Warp the
            // direction of the fibres with the local clump, even without relief.
            float straw = smoothstep(.40,.68,.53*d3.g+.36*d2.g+.11*d1.g+.12*vMat.w);
            float leaf = texture2D(uDetail,vec2(vWp.x*1.64+vWp.z*.67+.38*d1.g,vWp.z*.28-vWp.x*.13)).r;
            vec3 turf = mix(c*.65 + uVeg.rgb*.24, c*vec3(1.45,1.02,.92)+vec3(.033,.017,.009),straw);
            c = mix(c,turf*(1.0+(leaf-.5)*1.05*nearK),grassK);
            #else
            #ifdef RH_NEAR
            float blade = texture2D(uDetail, vec2(vWp.x * 2.3 + vWp.z * 0.4, vWp.z * 0.33 - vWp.x * 0.06)).r;
            c *= mix(1.0, 0.68 + 0.64 * blade, grassK * nearK * (1.0 - steepK));
            #endif
            c = mix(c, c * vec3(1.28, 1.12, 0.68), grassK * smoothstep(0.5, 0.78, d2.g) * 0.5);
            c = mix(c, c * vec3(0.72, 0.9, 0.7), grassK * smoothstep(0.5, 0.22, d3.g) * 0.5);
            #endif
            // sand: wind ripples that catch the light
            #ifdef RH_DUNES
            // open sand: the wind's ripples, a hand and a half apart, wandering, joining and dying out in patches; from further off only their sheen
            { vec2 wind = vec2(0.8, 0.6); float bend = d2.g * 7.0 + d3.g * 5.0, ph = dot(vWp.xz, wind) * 21.0 + bend * 1.6 + d1.g * 1.2, far = 1.0 - smoothstep(9.0, 34.0, rhDist), patchy = smoothstep(0.3, 0.55, d2.r * 0.5 + d3.g * 0.5);
              float ripK = sandK * far * mix(0.35, 1.0, patchy), wave = sin(ph + 0.45 * cos(ph));
              c *= 1.0 + 0.075 * wave * ripK; rhN -= wind * cos(ph) * 0.3 * ripK;
              float ph2 = dot(vWp.xz, wind) * 2.1 + d3.g * 11.0; c *= 1.0 + 0.03 * sin(ph2) * sandK * nearK; }
            #else
            float ph = vWp.x * 5.1 + vWp.z * 3.3 + d2.g * 9.0, ripK = sandK * nearK * 0.7;
            c *= mix(1.0, 0.95 + 0.1 * sin(ph), ripK);
            rhN -= vec2(5.1, 3.3) * cos(ph) * 0.05 * ripK;
            #endif
            // mud: standing water in the low spots, churned and lumpy between them
            rhPud = wetK * smoothstep(0.43, 0.385, d2.g + (d3.g - 0.5) * 0.3) * (1.0 - gravK);
            c *= mix(1.0, 0.7, rhPud);
            c = mix(c, c * vec3(1.25, 1.14, 1.0), wetK * (1.0 - rhPud) * smoothstep(0.55, 0.75, d2.g) * 0.7);
            c *= mix(1.0, 0.82 + 0.36 * d1.g, wetK * (1.0 - rhPud) * nearK);
            // snow: wind drifts, a cold tint in the hollows
            c = mix(c, c * vec3(0.9, 0.94, 1.0), snowK * smoothstep(0.6, 0.3, d2.g) * 0.7);
            #ifdef RH_PHOTO
            // real ground: the photo for whatever is underfoot, read only for the types that are here
            { vec3 pc = vec3(0.0), pn = vec3(0.0), gx = dFdx(vWp) * 0.34, gy = dFdy(vWp) * 0.34; float pw = 0.0, k;
              #ifdef RH_HIGH
              float fine = 1.0 - smoothstep(60.0, 160.0, rhDist), rhPudH = max(rhPud, smoothstep(0.0, 0.5, uRain) * smoothstep(0.39, 0.35, d2.g));
              #define RH_TAP(S,LAYER) rhTap(pu,S,LAYER,px,py)
              #define RH_DIRT_S 1.1
              #else
              float fine = 1.0 - smoothstep(10.0 * fineD, 30.0 * fineD, rhDist);
              #define RH_TAP(S,LAYER) textureGrad(uPhoto, vec3(pu * S, LAYER), px * S, py * S).rgb
              #define RH_DIRT_S 1.1
              #endif
              #ifdef RH_TRAIL
              vec3 natural = vec3(0.0), resolved = vec3(0.0); float total = 0.0;
              float edge = 1.0 - smoothstep(7.0,32.0,rhDist);
              // On a single material the weighted ratio is exactly one.
              // Keep the original projection weights there, even on cliffs.
              float dominant = max(max(rockK,grassK),max(dirtK,max(gravK,max(wetK,max(snowK,sandK)))));
              bool compete = edge>0.0 && iceK<.001 && (dominant<.999 || (snowK>.001 && snowK<.999));
              #endif
              for (int pi = 0; pi < 3; pi++) {
                float w = pi == 0 ? 1.0 - steepK : (pi == 1 ? steepK * sideW.x : steepK * sideW.y);
                if (w < 0.03) continue;
                vec2 pu = (pi == 0 ? vWp.xz : (pi == 1 ? vWp.zy : vWp.xy)) * 0.34, px = pi == 0 ? gx.xz : (pi == 1 ? gx.zy : gx.xy), py = pi == 0 ? gy.xz : (pi == 1 ? gy.zy : gy.xy);
                ` + (m.defines.RH_HIGH ? HIGH_TRACE : "") + `vec2 rn = vec2(0.0); float s, l, bk = 0.0, bs = 1.0, bl = 0.0, kw = 0.0;
                #ifdef RH_TRAIL
                // Bias the competition by each photo's own luminance. The
                // fourth power narrows the transition without a hard threshold.
                // Preserve projection weight, and steer the relief to the winner.
                #define RH_LAYER(K,S,LAYER,BODY) \\
                  k=(K); if (k*w>.02) { \\
                    s=S; l=LAYER; vec3 albedo=BODY; float vote=k*w; \\
                    if (compete) { \\
                      float h=max(.05,k+(.83*albedo.g-.416)+.14*(d1.g-.5)); \\
                      vote*=mix(1.0,h*h*h*h,edge); \\
                      total+=k*w; natural+=k*w*uSoil[int(l)]; resolved+=vote*uSoil[int(l)]; \\
                    } \\
                    pc+=vote*albedo; pw+=vote; kw+=k*w; \\
                    if(vote>bk){bk=vote; bs=s; bl=l;} \\
                  }
                #else
                #define RH_LAYER(K, S, LAYER, BODY) k = (K) * w; if (k > 0.02) { s = S; l = LAYER; pc += k * (BODY); pw += k; kw += k; if (k > bk) { bk = k; bs = s; bl = l; } }
                #endif
                RH_LAYER(rockK * (1.0 - snowK), 0.55, uRockL, RH_TAP(s, l))
                #ifdef RH_DUNES
                RH_LAYER(sandK * (1.0 - rockK), 1.0, 5.0, mix(vec3(0.502), RH_TAP(s, l), 0.16))      // (the photo is of trodden sand, clods and all)
                #else
                RH_LAYER(sandK * (1.0 - rockK), 1.0, 5.0, RH_TAP(s, l))
                #endif
                RH_LAYER(wetK * (1.0 - gravK), 0.8, 6.0, RH_TAP(s, l))
                RH_LAYER(snowK, 0.7, 7.0, mix(vec3(0.502), RH_TAP(s, l), 0.5))
                RH_LAYER(grassK, 1.0, 4.0, RH_TAP(s, l))
                RH_LAYER(min(gravK, 1.0) * (1.0 - rockK) * (1.0 - snowK), 1.3, 3.0, RH_TAP(s, l))
                RH_LAYER(dirtK, RH_DIRT_S, 2.0, RH_TAP(s, l))
                // the relief is read once, for whichever ground there is most of here (reading it for every kind cost as much again as the photos)
                // and only while the frame-rate keeper has room to spare (uFine, js/pace.js): it fades in at a crawl and costs nothing at speed or on a phone that is already busy
                float rk = min(1.0, rhFine * 3.0);
                if (rk * fine > 0.02 && bk > 0.0) rn = (textureGrad(uRelief, vec3(pu * bs, bl), px * bs, py * bs).rg - 0.5) * kw * rk;
                ` + (m.defines.RH_HIGH && m.defines.RH_TRAIL ? HIGH_GRAIN : "") + `
                // the photo's own slope, turned to lie on the face it was read from (green is up the picture)
                pn += pi == 0 ? vec3(rn.x, 0.0, -rn.y) : (pi == 1 ? vec3(0.0, -rn.y, rn.x) : vec3(rn.x, -rn.y, 0.0));
              }
              #ifdef RH_TRAIL
              if (compete) {
                natural /= max(.001,total);
                c *= clamp(1.0 + .91*(resolved/max(.0001,pw)-natural)/max(natural,vec3(.035)),.4,1.9);
                pc *= total/max(.0001,pw); pw=total;
              }
              #endif
              float pk = min(pw, 1.0) * (1.0 - smoothstep(30.0 * fineD, 110.0 * fineD, rhDist));
              c *= mix(vec3(1.0), pc / max(pw, 0.001) * 1.992, pk);
              pn *= fine * 2.6 * (1.0 - snowK * 0.5) / max(pw, 0.001); rhN += pn.xz; rhNy += pn.y;
              ` + (m.defines.RH_HIGH ? HIGH_CLIFF : "") + `}
            #endif
            #ifdef RH_TRAIL
            if (rhDist < 34.0) {
              float local = (1.0-smoothstep(6.0,34.0,rhDist))*(1.0-snowK);
              if (rockK>.02) {
                // Break bedding at joints. Soften the
                // bright lip of the ledge.
                vec2 plane = vec2(dot(vWp,vec3(.29,.083,-.18)),dot(vWp,vec3(.09,-.21,.34)));
                vec2 fault = abs(fract(plane+.21*d3.r+.075*d2.g+.009*d1.g)-.5);
                float seam = min(fault.x,fault.y);
                float joint = (1.0-smoothstep(.001,.012,seam))*smoothstep(.28,.58,d2.r);
                #ifdef RH_HIGH
                joint *= .2;      // the photos have cracks of their own
                #endif
                float layer = vWp.y*.73+dot(vWp.xz,vec2(.069,.041))+.39*d2.g;
                float ledge = fract(layer);
                float lip = smoothstep(.02,.09,ledge)*(1.0-smoothstep(.09,.2,ledge));
                float shade = 1.0-smoothstep(.0,.12,ledge);
                vec3 face = c*(1.0-.63*joint+(.25*lip-.31*shade)*(.25+.75*steepK));
                #ifdef RH_FINS
                float bed = layer*6.0 + .73*d3.g + 1.38*ledge*(d2.g-.5);
                float ribs = 1.0-smoothstep(.0,.19,abs(fract(bed)-.5));
                float varnish = smoothstep(.58,.74,d2.g*.68+d3.r*.32);
                float pit = smoothstep(.64,.72,d2.r*.65+d1.g*.35);
                face *= 1.0-.19*ribs-.44*varnish-.24*pit;
                #ifdef RH_BANK
                float drift = clamp(.73*vBank.y+.51*joint,0.0,1.0)*smoothstep(.31,.61,d1.r);
                face=mix(face,uSoil[5]*(.67+.68*d1.g),drift);
                face=mix(face,uVeg.rgb,joint*smoothstep(.65,.74,d2.g));
                #endif
                #else
                face=mix(face,uVeg.rgb*1.15,.37*smoothstep(.59,.71,.66*d2.g+.34*d1.g)*(1.0-steepK*.72));
                #endif
                c=mix(c,face,local*rockK);
              }
              #ifdef RH_DUFF
              if (dirtK>.01) {
              vec2 floorUV = vWp.xz*.25 + .095*d2.rg;
              vec2 litter = texture2D(uDuff,floorUV).rg;
              float base = 0.0;
              #ifdef RH_BANK
              base = vBank.z;
              #endif
              float bedK = local*dirtK*(1.0-.78*vMat.w);
              c = mix(c,uVeg.rgb*(.46+.71*d1.g),bedK*base);
              float leafK = (litter.r-.502)*bedK*smoothstep(.26,.59,d2.g);
              c *= 1.0 + leafK*vec3(2.18,1.45,.52);
              c = mix(c,vec3(.117,.068,.032)*(.42+litter.r),local*dirtK*litter.g*(.56+.41*base));
              }
              #endif
              if (rhFine>.01 && rhDist<9.0) {
                vec2 uv = steepK>.5 ? (sideW.x>.5?vWp.zy:vWp.xy) : vWp.xz;
                vec4 grit=texture2D(uDetail,uv*3.17);
                c *= 1.0+(grit.r-.5)*.66*rhFine*(1.0-smoothstep(3.0,9.0,rhDist))*(1.0-snowK);
              }
            }
            #endif
            #ifdef RH_BANK
            // Positive sentinel outside the corridor can meet a negative
            // distance. Suppress that interpolation by the baked tread mask.
            float lateral = abs(vBank.x*4.097 + .18*(d2.r-.5) + .09*(d1.g-.5));
            float lane = smoothstep(.13,.55,vMat.w)*nearK*(1.0-snowK);
            float wheel = lane*(1.0-smoothstep(.105,.355,abs(lateral-.83)));
            float earth = dirtK+.72*gravK;
            float crown = lane*(1.0-smoothstep(.23,.64,lateral))*earth;
            c *= 1.0 - .31*vBank.y*earth*nearK;
            c = mix(c, c*.62+uVeg.rgb*.45, crown*smoothstep(.27,.72,d2.g));
            c = mix(c, c*vec3(1.31,1.29,1.23)+.012, wheel*earth);
            rhN *= 1.0-.52*wheel*earth;
            c *= 1.0-wheel*rockK*.32;
            #else
            // tyre marks on the worn line
            float tr = vMat.w * (0.55 + 0.45 * d2.r);
            c *= 1.0 - 0.3 * tr * (0.6 + 0.4 * sin(vWp.x * 1.3) * sin(vWp.z * 1.7));
            #endif
            #ifdef RH_COUNTRY
            // Use existing world-space samples on both distant sheets.
            float exposed = smoothstep(.37,.68,.52*d3.g+.48*d2.g);
            float pale = smoothstep(.38,.74,c.b);
            c *= mix(vec3(.81,.88,.83),vec3(1.18,1.09,.99),exposed);
            c = mix(c,uVeg.rgb*.79,(1.0-exposed)*(.19+.24*pale)*smoothstep(95.0,240.0,rhDist));
            #endif
            #ifndef RH_NEAR
            // far country: broad patches of light and dark, bedding on the bare slopes, and the clumped look of tree cover
            { vec4 f1 = texture2D(uDetail, vWp.xz * 0.0023 + 0.5), f2 = texture2D(uDetail, vWp.xz * 0.019);
              c *= 0.86 + 0.28 * f1.g;
              float green = smoothstep(0.0, 0.06, c.g - max(c.r, c.b) * 0.98);
              c *= mix(1.0, 0.62 + 0.7 * smoothstep(0.35, 0.65, f2.r * 0.5 + f2.a * 0.5), green * 0.8);
              c *= mix(1.0, 0.86 + 0.28 * texture2D(uDetail, vec2(vWp.y * 0.021 + f1.g * 0.3, vWp.y * 0.003)).g, (1.0 - green) * 0.8);
              // ridges and gullies too small for the far sheet's own shape: lit on the sun's side, dark on the other
              float rel = texture2D(uDetail, vWp.xz * 0.0043).b - texture2D(uDetail, vWp.xz * 0.0043 + uSun.xz * 0.011).b;
              c *= clamp(1.0 + rel * 2.4 * (1.0 - green * 0.6), 0.7, 1.28); }
            #endif
            #ifdef RH_TREES
            // country no tree is drawn on: woods seen from far off. Clumps of crowns on ground level enough to hold them, each
            // clump lit on the side the sun is on, with the bare ground showing between them and on rock, water and snow
            { float upY = dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
              vec2 tp = vWp.xz * 0.011; vec4 t1 = texture2D(uDetail, tp), t2 = texture2D(uDetail, vWp.xz * 0.0019 + 0.3), t3 = texture2D(uDetail, tp + uSun.xz * 0.02);
              float clump = t1.r * 0.45 + t1.a * 0.25 + t2.g * 0.5;
              float cov = smoothstep(0.78 - uVeg.w * 0.5, 0.9 - uVeg.w * 0.42, clump) * smoothstep(0.7, 0.86, upY) * (1.0 - rockK * 0.85) * (1.0 - snowK) * (1.0 - wetK) * (1.0 - vMat.w);
              cov *= smoothstep(70.0, 190.0, rhDist);
              float side = clamp(0.8 + (t1.r - t3.r) * 2.6, 0.45, 1.25);
              c = mix(c, uVeg.rgb * side * (0.62 + 0.5 * t1.g), cov * 0.9); }
            #endif
            #ifdef RH_SHADE_PIX
            if (uNatural > 0.0) c = rhNatural(c);
            diffuseColor.rgb = c * rhShade(vWp.xz);      // the shade of the hills (js/hill-shade.js)
            #else
            if (uNatural > 0.0) c = rhNatural(c);
            diffuseColor.rgb = c * vHill;
            #endif
            #ifdef RH_NEAR
            vec4 b1 = texture2D(uBump, vWp.xz * 0.43);
            vec4 b2 = texture2D(uBump, vWp.xz * 0.097 + 0.21);
            vec2 rk = (b1.rg - 0.5) * 0.9 + (b2.rg - 0.5) * 1.5, lp = (b1.ba - 0.5) * 1.2 + (b2.ba - 0.5) * 0.6;
            rhN -= (rk * rockK * 1.1 + lp * (0.3 + gravK * 1.0 + wetK * (1.0 - rhPud) * 0.5 + snowK * 0.2 + grassK * 0.5) * (1.0 - rockK * 0.7)) * nearK * (1.0 - steepK * 0.75);
            #endif
            // tyre tracks: pressed-in ruts catch the light on their walls, hold water in mud, and prints stain hard ground
            {
              vec2 tuv = (vWp.xz - uTrackO.xy) * uTrackO.z;
              if (tuv.x > 0.002 && tuv.y > 0.002 && tuv.x < 0.998 && tuv.y < 0.998) {
                float e = uTrackO.z * 0.14;
                vec2 t0 = texture2D(uTrack, tuv).rg;
                float tx = texture2D(uTrack, tuv + vec2(e, 0.0)).r - texture2D(uTrack, tuv - vec2(e, 0.0)).r, tz = texture2D(uTrack, tuv + vec2(0.0, e)).r - texture2D(uTrack, tuv - vec2(0.0, e)).r;
                float deep = wetK + snowK * 0.9 + sandK * 0.8 + (1.0 - wetK - snowK - sandK) * 0.45;
                rhN += vec2(tx, tz) * deep * 1.5;
                vec3 floorTone = mix(vec3(0.8), vec3(0.74, 0.82, 0.95), snowK); floorTone = mix(floorTone, vec3(0.58), wetK);
                diffuseColor.rgb *= mix(vec3(1.0), floorTone, t0.r * deep);
                rhPud = max(rhPud, t0.r * wetK * 0.75);
                diffuseColor.rgb *= 1.0 - t0.g * 0.55 - t0.g * t0.g * 0.33;      // (the square: laid rubber goes nearly black, a muddy print stays a stain)
              }
            }
            // rain: everything darkens and shines, and water stands in the low spots of bare ground
            if (uRain > 0.0) { float low = d2.g + (d3.g - 0.5) * 0.3, rp = uRain * (1.0 - snowK) * (1.0 - grassK * 0.7) * smoothstep(0.385, 0.35, low) * (1.0 - rockK * 0.6); rhPud = max(rhPud, rp);
              diffuseColor.rgb *= 1.0 - uRain * (0.28 + 0.22 * smoothstep(0.47, 0.385, low) * (1.0 - rp)) * (1.0 - snowK); }      // (wet all over, and darker still in a ring round each puddle)
            rhN *= 1.0 - 0.92 * rhPud;      // standing water lies flat
            #ifdef RH_NEAR
            // right under the rig the sky is shut out as well as the sun: a soft dark patch that sits it on the ground
            { vec2 rd = vWp.xz - uRig.xz; rd = vec2(rd.x * uRigBox.x + rd.y * uRigBox.y, rd.y * uRigBox.x - rd.x * uRigBox.y) / uRigBox.zw;
              float under = (1.0 - smoothstep(0.55, 1.5, length(rd))) * (1.0 - smoothstep(0.5, 2.2, uRig.y - vWp.y));
              #ifdef RH_HIGH
              under = 2.0 * rhUnder(vWp);
              #endif
              diffuseColor.rgb *= 1.0 - 0.5 * under; }
            #endif
            rhSpec = uRain * 0.3 * (1.0 - snowK) + wetK * (0.14 + 0.86 * rhPud) + uRain * rhPud * 0.5 + snowK * 0.1 + sandK * 0.04 + iceK * 0.55;
            rhShine = mix(26.0, 220.0, max(rhPud, iceK * 0.5));
            rhSpark = (snowK * 1.0 + sandK * 0.35) * closeK * step(0.82, d1.a) * step(0.55, d1.r);
          }`)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(rhN.x, rhNy, rhN.y, 0.0)).xyz);")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>" + (m.defines.RH_HIGH ? "\nreflectedLight.directDiffuse *= rhMicro * mix(1.0, rhCav, 0.35); reflectedLight.indirectDiffuse *= rhCav;" : ""))
        .replace("#include <opaque_fragment>", `{
          vec3 vd = normalize(cameraPosition - vWp), wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz), hv = normalize(vd + uSun);
          float lit = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.002) * 1.6, 0.0, 1.0);
          float fres = pow(1.0 - max(dot(vd, wn), 0.0), 4.0);
          outgoingLight += uSunCol * pow(max(dot(wn, hv), 0.0), rhShine) * rhSpec * lit * 1.4;
          // what standing water and a wet road show: the sky's colour, or (not on Low) the mirrored picture of what stands over them
          vec3 rhSky = uSkyCol, rhMir = uSkyCol * 0.62; float rhWetK = 0.0;
          if (uReflOn > 0.5 && (rhPud > 0.03 || uRain > 0.0)) { rhMir = rhRefl(vWp, wn.xz * 0.06 * (1.0 - rhPud * 0.6)); rhSky = rhMir; rhWetK = uRain * vMat.z * 0.45 * (1.0 - smoothstep(40.0, 120.0, rhDist)); }
          outgoingLight += rhSky * fres * (vMat.z * 0.3 + rhPud * 0.35);
          outgoingLight = mix(outgoingLight, rhMir, max(rhPud * (0.14 + 0.62 * fres), rhWetK * fres));
          #ifdef RH_NEAR
          if (uRain > 0.0 && rhPud > 0.05) {      // rain on standing water: a ring opens from each drop and fades
            vec2 gq = vWp.xz * 2.6, id = floor(gq), f = fract(gq) - 0.5; float hsh = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453), t = fract(uTime * (0.7 + hsh * 0.5) + hsh * 7.0), r = length(f + (vec2(hsh, fract(hsh * 13.7)) - 0.5) * 0.4);
            outgoingLight += uSkyCol * smoothstep(0.045, 0.0, abs(r - t * 0.42)) * (1.0 - t) * rhPud * uRain * 0.5 * (1.0 - smoothstep(20.0, 60.0, rhDist)); }
          #endif
          outgoingLight += uSunCol * rhSpark * lit * 1.3 * step(0.55, fract(dot(vd, vec3(31.0, 17.0, 23.0)) + d1.g * 9.0));
          #ifdef RH_POLAR
          // the sun is low here all day: ground it only grazes is not in shade, and the snow all round throws light into what is
          outgoingLight = mix(outgoingLight, dot(outgoingLight, vec3(0.3, 0.55, 0.15)) * vec3(1.06, 1.07, 1.12), snowK * 0.55);
          #else
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.8, 0.9, 1.14), snowK * (1.0 - lit) * 0.8);
          #endif
        }
        #include <opaque_fragment>`);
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
      t[k] = linT((a * (1 - u) + b * u) * (1 - v) + (cc * (1 - u) + dd * u) * v);
    }
    return true;
  }

  // Colour of a ground point. Writes linear rgb into col[o..o+2].
  _shade(col, o, x, z, cls, tread, slopeY, ao, coarse) {
    const p = this.pal, T = this.town;
    // in a town everything that is not the road itself is paved pale: the near ground off the tread, and the coarse ground round it
    const c = T && (cls === ASPHALT ? tread < 0.5 : coarse && cls === DIRT && (x - T[0]) ** 2 + (z - T[1]) ** 2 < T[2]) ? TOWN : p.cls[cls];
    let r = c[0], g = c[1], b = c[2];
    if (cls !== MUD && cls !== SNOW && cls !== BED && cls !== ICE && !(cls === ASPHALT && this.meta.look === "airfield") && this._sat(x, z)) {
      const t = this._tint, m = this.cmean, k = p.tint * (cls === GRAVEL ? 0.5 : 1);
      if (p.direct && cls !== ASPHALT) { const q = p.direct * (cls === GRAVEL ? 0.45 : 1); r += (t[0] - r) * q; g += (t[1] - g) * q; b += (t[2] - b) * q; } else {
      // keep the class's own brightness, borrow the picture's hue and its light-and-dark
      r *= 1 + k * (Math.min(2.2, t[0] / m[0]) - 1); g *= 1 + k * (Math.min(2.2, t[1] / m[1]) - 1); b *= 1 + k * (Math.min(2.2, t[2] / m[2]) - 1); }
    }
    if (slopeY < 0.72 && cls !== SNOW && cls !== ICE) { const k = Math.min(1, (0.72 - slopeY) * 4) * 0.6; r += (p.cliff[0] - r) * k; g += (p.cliff[1] - g) * k; b += (p.cliff[2] - b) * k; }
    const n = 0.9 + 0.2 * vnoise(x * 0.13, z * 0.13) + (coarse ? 0 : 0.08 * (vnoise(x * 0.9, z * 0.9) - 0.5));
    const k = n * ao;
    col[o] = r * k; col[o + 1] = g * k; col[o + 2] = b * k;
    if (this.world.tubs.length && !coarse) this._tub(col, o, x, z, slopeY);
  }
  // A pothole that has held rain for a few thousand years shows it: silt washed into the bottom, damp rock over the water, a
  // brown tide mark and pale lines of mineral at the levels it has stood at, and dark varnish run down the walls from the rim.
  _tub(col, o, x, z, slopeY) {
    for (const t of this.world.tubs) {
      const dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz > t.R * t.R) continue;
      const w = this.world, sm = (a, b, q) => { q = Math.max(0, Math.min(1, (q - a) / (b - a))); return q * q * (3 - 2 * q); };
      const u = dx * t.c + dz * t.s, v = -dx * t.s + dz * t.c, a = (u * t.ec + v * t.es) / t.a, b = (-u * t.es + v * t.ec) / t.b, q = Math.hypot(a, b), in_ = 1 - sm(1.3, 1.95, q);
      if (in_ <= 0) continue;
      const y = w.ground(x, z) + w.cutAt(x, z), hf = y - t.floor, hw = y - t.level, ang = Math.atan2(b, a), wob = 0.16 * (vnoise(x * 0.8 + 7, z * 0.8) - 0.5);
      const wet = t.level > t.floor, P = this.pal.cls;
      // varnish: streaks that keep to their own bearing round the bowl, on the steep part and just over the rim
      const st = sm(0.5, 0.78, vnoise(Math.cos(ang) * 7 + t.x, Math.sin(ang) * 7 + t.z) * 0.75 + 0.25 * vnoise(Math.cos(ang) * 19, Math.sin(ang) * 19 + q)) * sm(0.35, 0.9, hf) * Math.max(0.25, 1 - sm(0.78, 0.97, slopeY)) * in_;
      const tide = (1 - sm(0.55, 0.85, hf + wob)) * in_, line = h => Math.max(0, 1 - Math.abs(hf + wob * 0.5 - h) / 0.07), pale = Math.min(1, line(0.8) + 0.7 * line(1.12) + 0.45 * line(1.5)) * in_;
      let k = (1 - 0.5 * st) * (1 - 0.24 * tide); if (wet) k *= 1 - 0.34 * (1 - sm(0.02, 0.3, hw + wob * 0.6));
      const silt = (1 - sm(0.1, 0.3, hf + wob)) * sm(0.8, 0.93, slopeY) * 0.8;
      for (let c = 0; c < 3; c++) { let m = col[o + c] * k; m += (Math.min(1, col[o + c] * 1.25 + 0.1) - m) * pale * 0.42; m += (P[SAND][c] * (wet && hw < 0.06 ? 0.55 : 0.92) - m) * silt; col[o + c] = m; }
      return;
    }
  }

  // ---------------------------------------------------------------- far and mid
  _grid(n, size, heightAt, colorAt, skirt) {
    const m = n, verts = m * m + (skirt ? 4 * m : 0);
    const pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), mat = new Uint8Array(verts * 4), kls = new Uint8Array(verts * 4);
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
      colorAt(col, o, i, j, l, mat, kls);
    }
    const idx = new (verts < 65536 ? Uint16Array : Uint32Array)(((m - 1) * (m - 1) + (skirt ? 4 * (m - 1) : 0)) * 6); let q = 0;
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
          for (let c = 0; c < 4; c++) { if (c < 3) mat[(s + k) * 4 + c] = mat[src * 4 + c]; kls[(s + k) * 4 + c] = kls[src * 4 + c]; }
          if (k < m - 1) { const a = src, b = get(k + 1), c = s + k, d = s + k + 1; if (flip) { idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c; } else { idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; } }
        }
        s += m;
      };
      edge(k => k, true); edge(k => (m - 1) * m + k, false); edge(k => k * m, false); edge(k => k * m + m - 1, true);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("aMat", new THREE.BufferAttribute(mat, 4, true)); g.setAttribute("aCls", new THREE.BufferAttribute(kls, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  // Is this far ground part of the dunes? By the picture from above: open sand is far brighter than the desert round it.
  _sand(x, z) { return this._sat(x, z) && Math.min(this._tint[0], this._tint[1]) > 0.42; }

  _coarseColor(col, o, x, z, y, ny, mat, elevSnow, kls) {
    if (this.polar) return this._polarColor(col, o, x, z, ny, mat, kls);
    let cls = this.meta.dunes && this._sand(x, z) ? SAND : ny < 0.8 ? ROCK : (this.meta.biome === "slickrock" ? (ny < 0.985 ? ROCK : SAND) : DIRT);
    // above a mountain road's tree line (`paved.treeline`, m) the far ground is grass with no woods painted on it
    const TL = this.meta.paved && this.meta.paved.treeline, high = TL ? Math.min(1, Math.max(0, (this.world.coarse(x, z) - TL[0]) / (TL[1] - TL[0]))) : 0;
    if (high > 0.5 && this._sat(x, z)) { const t = this._tint; cls = Math.min(t[0], t[1], t[2]) > 0.62 ? SNOW : t[1] > t[0] * 1.1 && ny > 0.62 ? GRASS : cls === DIRT ? (t[1] > t[0] * 1.04 ? GRASS : ROCK) : cls; }
    else if ((high > 0.5 || this.meta.look === "airfield") && cls === DIRT) cls = GRASS;
    if (!this._sat(x, z) && cls !== ROCK && cls !== SAND) {
      // beyond the picture: the landscape's far colour
      const p = this.pal, n = 0.85 + 0.3 * vnoise(x * 0.004, z * 0.004);
      const k = Math.min(1, Math.max(0, (0.8 - ny) * 3));
      col[o] = (p.far[0] + (p.cliff[0] - p.far[0]) * k) * n; col[o + 1] = (p.far[1] + (p.cliff[1] - p.far[1]) * k) * n; col[o + 2] = (p.far[2] + (p.cliff[2] - p.far[2]) * k) * n;
    } else this._shade(col, o, x, z, cls, 0, ny, 1, true);
    if (this.cityBox) { let d = Infinity; for (const b of this.cityBox) d = Math.min(d, Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]))); if (d > 0 && d < 2600) { const k = Math.min(1, (2600 - d) / 1700) * Math.min(1, Math.max(0, (ny - 0.86) * 12)), n = 0.56 + 0.1 * vnoise(x * 0.03, z * 0.03); for (let i = 0; i < 3; i++) col[o + i] += (TOWN[i] * (n + i * 0.035) - col[o + i]) * k; } }
    const i4 = o / 3 * 4; mat[i4] = cls === ROCK ? 200 : 60; mat[i4 + 1] = cls === SAND ? 200 : 40; mat[i4 + 2] = 0; mat[i4 + 3] = high * 255;
  }

  // Antarctica far and near: white where the picture is white (or where it stops), blue ice, dark lava, and open sea where
  // it is dark at the level of the sea.
  _polarColor(col, o, x, z, ny, mat, kls) {
    let cls = ny < 0.76 ? ROCK : SNOW, sea = false;
    if (this._sat(x, z)) {
      const t = this._tint, hi = Math.max(t[0], t[1], t[2]);
      cls = hi < 0.2 && t[2] < t[0] * 1.5 ? (ny < 0.88 ? ROCK : GRAVEL) : t[2] > t[0] * 1.85 && t[0] < 0.5 ? ICE : SNOW;
      sea = cls !== SNOW && cls !== ICE && this.world.coarse(x, z) < 3;
    }
    if (sea) { col[o] = 0.012; col[o + 1] = 0.03; col[o + 2] = 0.045; } else this._shade(col, o, x, z, cls, 0, ny, 1, true);
    const i4 = o / 3 * 4, mm = this.layer[sea ? ROCK : cls], kk = this.classes[cls];
    for (let c = 0; c < 4; c++) { mat[i4 + c] = c < 3 ? mm[c] * 255 : 0; kls[i4 + c] = sea ? 0 : kk[c] * 255; }
  }

  // A sheet of ground as several meshes that share its points, so the parts of it outside the view are not drawn
  // (one mesh for the whole sheet is drawn whole whenever any of it shows). m: points along a side; parts: pieces along a side.
  _pieces(g, m, parts, mat, x0, z0, drop) {
    const idx = g.index.array, pos = g.attributes.position.array, out = [], per = Math.ceil((m - 1) / parts);
    const piece = (sub, i0, i1, j0, j1) => {
      const cg = new THREE.BufferGeometry(); for (const k in g.attributes) cg.setAttribute(k, g.attributes[k]);
      cg.setIndex(new THREE.BufferAttribute(sub, 1));
      const mesh = new THREE.Mesh(cg, mat); mesh.position.set(x0, 0, z0); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.receiveShadow = false;
      mesh.userData.rect = [i0, i1, j0, j1, m, drop]; this._bound(mesh, pos);
      this.group.add(mesh); out.push(mesh);
    };
    if (parts === 1) { piece(idx, 0, m - 1, 0, m - 1); return out; }
    for (let cj = 0; cj < parts; cj++) for (let ci = 0; ci < parts; ci++) {
      const i0 = ci * per, i1 = Math.min(m - 1, i0 + per), j0 = cj * per, j1 = Math.min(m - 1, j0 + per); if (i0 >= i1 || j0 >= j1) continue;
      const sub = new idx.constructor((i1 - i0) * (j1 - j0) * 6); let q = 0;
      for (let j = j0; j < j1; j++) { const o = (j * (m - 1) + i0) * 6; sub.set(idx.subarray(o, o + (i1 - i0) * 6), q); q += (i1 - i0) * 6; }
      piece(sub, i0, i1, j0, j1);
    }
    const main = (m - 1) * (m - 1) * 6; if (idx.length > main) piece(idx.slice(main), 0, m - 1, 0, m - 1);      // the skirt round the edge
    return out;
  }
  // The ball round a piece that the view test uses: its points as they are now, and room below for ones that get pushed down.
  _bound(mesh, pos) {
    const [i0, i1, j0, j1, m, drop] = mesh.userData.rect; let lo = Infinity, hi = -Infinity;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const y = pos[(j * m + i) * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; }
    lo -= drop;
    const a = (j0 * m + i0) * 3, b = (j1 * m + i1) * 3, g = mesh.geometry;
    if (!g.boundingSphere) g.boundingSphere = new THREE.Sphere();
    g.boundingSphere.center.set((pos[a] + pos[b]) / 2, (lo + hi) / 2, (pos[a + 2] + pos[b + 2]) / 2);
    g.boundingSphere.radius = Math.hypot(pos[b] - pos[a], hi - lo, pos[b + 2] - pos[a + 2]) / 2 + 1;
  }
  _buildFar() {
    const f = this.world.far, n = f.n;
    const g = this._grid(n, f.res * (n - 1), (i, j) => f.h[j * n + i],
      (col, o, i, j, ny, mat, kls) => this._coarseColor(col, o, f.x0 + i * f.res, f.z0 + j * f.res, 0, ny, mat, 0, kls), 0);
    this.farMeshes = this._pieces(g, n, FAR_PARTS, this.matFar, f.x0, f.z0, 0); this.farMesh = this.farMeshes[0];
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
    for (const m of this.farMeshes) this._bound(m, pos.array);
  }
  // Every how many stored points (8 m apart) the mid sheet has one: Low 4, else 2, and all of them where the ground is waves
  // of sand a hundred metres long, which a point every 16 m would blur (`meta.mid.fine`, the squares round the dunes).
  _midStep(t) {
    if (this.bare) return 4;
    const f = this._fine || (this._fine = new Set((this.meta.mid.fine || []).map(q => q[0] + "," + q[1]))); return f.has(t.tx + "," + t.tz) ? 1 : 2;
  }
  _buildMid(t) {
    const w = this.world, k = this._midStep(t), n = (w.MN - 1) / k + 1, x0 = t.tx * w.MS, z0 = t.tz * w.MS, st = w.MR * k;      // (Low: a point every 32 m, not 16)
    const g = this._grid(n, w.MS, (i, j) => t.h[(j * k) * w.MN + i * k],
      (col, o, i, j, ny, mat, kls) => this._coarseColor(col, o, x0 + i * st, z0 + j * st, 0, ny, mat, 0, kls), 70);
    // (a point of this sheet is pushed down under detailed ground that is showing: MID_DROP is room for that in the view test)
    const all = this._pieces(g, n, MID_PARTS, this.matMid, x0, z0, MID_DROP), m = all[0];
    this.midMesh.set(t, { mesh: m, n, base: g.attributes.position.array.slice() });
  }
  // Where a city's harbor or river runs on past its edge (`pools`, js/city-edge.js), the land the far ground has there goes under it.
  sink(pools, y) {
    const w = this.world, in_ = (x, z) => pools.some(p => { const t = (x - p.l.ax) * p.tx + (z - p.l.az) * p.tz, f = (x - p.l.ax) * p.l.nx + (z - p.l.az) * p.l.nz; return f > -1 && f < 1110 && t > p.a - 4 && t < p.b + 4; });
    for (const [t, e] of this.midMesh) { const x0 = t.tx * w.MS, z0 = t.tz * w.MS, st = w.MS / (e.n - 1), P = e.mesh.geometry.attributes.position; let any = false;
      for (let j = 0; j < w.MN; j++) for (let i = 0; i < w.MN; i++) if (t.h[j * w.MN + i] > y - 3 && in_(x0 + i * w.MR, z0 + j * w.MR)) t.h[j * w.MN + i] = y - 3;
      for (let j = 0; j < e.n; j++) for (let i = 0; i < e.n; i++) { const o = (j * e.n + i) * 3 + 1; if (e.base[o] > y - 3 && in_(x0 + i * st, z0 + j * st)) { e.base[o] = y - 3; P.array[o] = Math.min(P.array[o], y - 3); any = true; } } if (any) P.needsUpdate = true; }
  }
  // Push the 16 m sheet down wherever a detailed tile is showing (or put it back).
  _depress(tile, on) {
    const w = this.world, NS = w.NS, st = w.MR * (this.bare ? 4 : this.meta.mid.fine ? 1 : 2);
    const x0 = tile.tx * NS, z0 = tile.tz * NS;
    const shown = (tx, tz) => this.active.has((tx + 32768) * 65536 + tz + 32768);
    for (let b = 0; b <= NS / st; b++) for (let a = 0; a <= NS / st; a++) {
      const x = x0 + a * st, z = z0 + b * st;
      // a vertex on a tile edge only drops when every tile round it is showing
      const all = shown(Math.floor((x - 1) / NS), Math.floor((z - 1) / NS)) && shown(Math.floor((x + 1) / NS), Math.floor((z - 1) / NS)) && shown(Math.floor((x - 1) / NS), Math.floor((z + 1) / NS)) && shown(Math.floor((x + 1) / NS), Math.floor((z + 1) / NS));
      // a mid vertex can sit on the seam of two mid tiles: move it in each
      // (a point in the middle of a tile is found four times over: the lowest ground round it is worked out once, and
      // a point that is already where it should be is left alone, so the sheet is only sent to the graphics chip again when it moved)
      let lo = Infinity, settled = 1, pmx = NaN, pmz = NaN, qmx = NaN, qmz = NaN;
      for (let e = 0; e < 4; e++) {
        const mx = Math.floor((x - (e & 1 ? 0.5 : -0.5)) / w.MS), mz = Math.floor((z - (e & 2 ? 0.5 : -0.5)) / w.MS);
        if ((mx === pmx && mz === pmz) || (mx === qmx && mz === qmz)) continue; qmx = pmx; qmz = pmz; pmx = mx; pmz = mz;
        const mt = w.mid.get((mx + 32768) * 65536 + mz + 32768); if (!mt) continue;
        const mm = this.midMesh.get(mt); if (!mm) continue;
        const own = w.MR * this._midStep(mt), i = Math.round((x - mx * w.MS) / own), j = Math.round((z - mz * w.MS) / own);      // (a coarser sheet has no point at some of these)
        if (i * own !== x - mx * w.MS || j * own !== z - mz * w.MS) continue;
        if (i < 0 || j < 0 || i >= mm.n || j >= mm.n) continue;
        const o = (j * mm.n + i) * 3 + 1, arr = mm.mesh.geometry.attributes.position.array, down = mm.down || (mm.down = new Uint8Array(mm.n * mm.n)), di = j * mm.n + i;
        if (on && all) {
          if (down[di] === 2) continue;
          if (lo === Infinity) {
            for (let dz = -st; dz <= st; dz += 4) for (let dx = -st; dx <= st; dx += 4) lo = Math.min(lo, w.height(x + dx, z + dz));
            // settled once all the detailed ground it was measured on has arrived (until then part of it was the coarse ground)
            const a0 = Math.floor((x - st) / NS), a1 = Math.floor((x + st) / NS), b0 = Math.floor((z - st) / NS), b1 = Math.floor((z + st) / NS);
            settled = w.near.has((a0 + 32768) * 65536 + b0 + 32768) && w.near.has((a1 + 32768) * 65536 + b0 + 32768) && w.near.has((a0 + 32768) * 65536 + b1 + 32768) && w.near.has((a1 + 32768) * 65536 + b1 + 32768) ? 2 : 1;
          }
          arr[o] = Math.min(mm.base[o], lo) - 0.6; down[di] = settled;
        } else { if (!down[di]) continue; arr[o] = mm.base[o]; down[di] = 0; }
        mm.mesh.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  // ---------------------------------------------------------------- near tiles
  _buildNear(tile, lod) {
    const w = this.world, N = w.NN, stride = 1 << lod, m = (N - 1) / stride + 1, x0 = tile.tx * w.NS, z0 = tile.tz * w.NS, h = tile.h, s = tile.s;
    const H = (i, j) => (i >= 0 && j >= 0 && i < N && j < N) ? h[j * N + i] : w.height(x0 + i, z0 + j);
    // where an obstacle is cut into the rock, the ground mesh drops out of the way and the obstacle's own mesh shows the cut
    const open = w.featTiles && w.featTiles.has((tile.tx + 32768) * 65536 + (tile.tz + 32768)), X0 = tile.tx * w.NS, Z0 = tile.tz * w.NS;
    const blend = this.full && this.trailDetail && lod < 2;
    const g = this._grid(m, w.NS, !open ? (i, j) => h[(j * stride) * N + i * stride] : (i, j) => { const c = w.cutNear(X0 + i * stride, Z0 + j * stride, 1.1); return h[(j * stride) * N + i * stride] + (c < -0.02 ? c - 0.3 : 0); }, (col, o, i, j, ny0, mat, kls) => {
      const I = i * stride, J = j * stride, e = stride;
      const hc = h[J * N + I], hl = H(I - e, J), hr = H(I + e, J), hu = H(I, J - e), hd = H(I, J + e);
      const ao = Math.max(0.6, Math.min(1.12, 1 + (hc - (hl + hr + hu + hd) / 4) * (0.9 / e)));
      const so = (J * N + I) * 3, cls = s[so], tread = s[so + 1] / 255;
      const ny = 1 / Math.hypot((hr - hl) / (2 * e), 1, (hd - hu) / (2 * e));
      this._shade(col, o, x0 + I, z0 + J, cls, tread, ny, ao, false);
      const mm = this.layer[cls], i4 = o / 3 * 4;
      const kk = this.classes[cls]; kls[i4] = kk[0] * 255; kls[i4 + 1] = kk[1] * 255; kls[i4 + 2] = kk[2] * 255; kls[i4 + 3] = kk[3] * 255;
      mat[i4] = mm[0] * 255; mat[i4 + 1] = mm[1] * 255; mat[i4 + 2] = mm[2] * 255; mat[i4 + 3] = (cls === SNOW || cls === MUD || cls === BED || cls === ICE ? 0.4 : 1) * tread * 255;
      if (blend) this._ease(tile, col, o, I, J, cls, mat, kls);
    }, 2.5);
    if (this.trailDetail) {
      trailMargins(g,w,tile,m,stride);
      g.userData.bankSize=m;
    }
    // true normals from the 1 m data, also across tile edges
    const nor = g.attributes.normal.array;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const I = i * stride, J = j * stride;
      const nx = -(H(I + 1, J) - H(I - 1, J)) / 2, nz = -(H(I, J + 1) - H(I, J - 1)) / 2, l = 1 / Math.hypot(nx, 1, nz), o = (j * m + i) * 3;
      if (this.trailDetail) {
        const bowl=H(I+1,J)+H(I-1,J)+H(I,J+1)+H(I,J-1)-4*h[J*N+I];
        g.attributes.aBank.array[o+1]=Math.min(127,Math.max(0,360*bowl));
      }
      nor[o] = nx * l; nor[o + 1] = l; nor[o + 2] = nz * l;
    }
    slimGround(g);
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.position.set(x0, 0, z0); mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    g.computeBoundingSphere();
    mesh.receiveShadow = true; mesh.castShadow = lod === 0;
    return mesh;
  }

  // High: a point of ground takes a share of the kinds within two metres of it, so the ground shader has a band to lay a
  // ragged edge across (js/ground-high.js HIGH_EDGE) instead of the metre squares the kinds are baked in.
  _ease(tile, col, o, I, J, cls, mat, kls) {
    const w = this.world, N = w.NN, s = tile.s, x0 = tile.tx * w.NS, z0 = tile.tz * w.NS, A = EASE_AT; let other = false;
    for (let q = 0; q < A.length; q += 3) {
      const i = I + A[q], j = J + A[q + 1]; let k = cls;
      if (i >= 0 && j >= 0 && i < N && j < N) k = s[(j * N + i) * 3];
      else { const t = w.nearTile(x0 + i, z0 + j); if (t) k = t.s[((z0 + j - t.tz * w.NS) * N + x0 + i - t.tx * w.NS) * 3]; }
      EASE_K[q / 3] = k; if (k !== cls) other = true;
    }
    if (!other || cls === ASPHALT) return;
    const i4 = o / 3 * 4, c0 = this.pal.cls[cls]; let sum = 0, r = 0, g = 0, b = 0, m0 = 0, m1 = 0, k0 = 0, k1 = 0, k2 = 0, k3 = 0;
    for (let q = 0; q < EASE_K.length; q++) {
      const k = EASE_K[q]; if (k === ASPHALT) continue;
      const f = A[q * 3 + 2], c = this.pal.cls[k], M = this.layer[k], K = this.classes[k]; sum += f; r += c[0] * f; g += c[1] * f; b += c[2] * f;
      m0 += M[0] * f; m1 += M[1] * f; k0 += K[0] * f; k1 += K[1] * f; k2 += K[2] * f; k3 += K[3] * f;
    }
    col[o] *= r / sum / c0[0]; col[o + 1] *= g / sum / c0[1]; col[o + 2] *= b / sum / c0[2]; const e = 255 / sum;
    mat[i4] = m0 * e; mat[i4 + 1] = m1 * e; kls[i4] = k0 * e; kls[i4 + 1] = k1 * e; kls[i4 + 2] = k2 * e; kls[i4 + 3] = k3 * e;
  }

  // For the obstacle shapes (scenery.js `Rocks`): they are drawn as this same ground, rock underfoot, so a ledge or a
  // slot has the grain, colour, light and wet of the slickrock or granite it is cut from and no seam shows.
  rockMaterial() { const m = this._material(true); m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; return m; }
  shadeRock(col, mat, kls, k, x, z, ny, ao, tread) {
    this._shade(col, k * 3, x, z, ROCK, tread, ny, ao, false);
    const mm = this.layer[ROCK], kk = this.classes[ROCK], i4 = k * 4;
    for (let c = 0; c < 4; c++) kls[i4 + c] = kk[c] * 255;
    mat[i4] = mm[0] * 255; mat[i4 + 1] = mm[1] * 255; mat[i4 + 2] = mm[2] * 255; mat[i4 + 3] = tread * 255;
  }

  // The colour of a loose stone lying on this ground (js/loose-stones.js): half the ground's own, half the rock's round here.
  stoneShade(col, o, x, z, cls, tread) {
    const E = this._edge || (this._edge = new Float32Array(3));
    this._shade(E, 0, x, z, cls, tread, 1, 1, false); this._shade(col, o, x, z, cls === GRAVEL || cls === BED ? cls : ROCK, tread, 1, 1, false);
    for (let c = 0; c < 3; c++) col[o + c] = (col[o + c] + E[c]) * 0.5;
  }

  // The same for any kind of ground (a surface class): the roof over a bored tunnel is drawn as the mountain round it.
  shadeAs(cls, col, mat, kls, k, x, z, ny, ao) {
    this._shade(col, k * 3, x, z, cls, 0, ny, ao, false);
    const mm = this.layer[cls], kk = this.classes[cls], i4 = k * 4;
    for (let c = 0; c < 4; c++) kls[i4 + c] = kk[c] * 255;
    mat[i4] = mm[0] * 255; mat[i4 + 1] = mm[1] * 255; mat[i4 + 2] = mm[2] * 255; mat[i4 + 3] = 0;
  }

  // The same, for a point that is only part bare rock (bare 0 to 1): the rest is whatever ground the shape stands in
  // there, with that ground's own colour, grain and tyre wear, so soil laps onto the edge of an outcrop.
  shadeEdge(col, mat, kls, k, x, z, ny, ao, tread, bare) {
    const w = this.world;
    // Antarctica: on snow and ice the shapes are packed snow, with blue ice showing in the steep faces
    if (this.polar) {
      const t = w.nearTile(x, z), n = w.NN, c = t ? t.s[(Math.max(0, Math.min(n - 1, Math.round(z - t.tz * w.NS))) * n + Math.max(0, Math.min(n - 1, Math.round(x - t.tx * w.NS)))) * 3] : ROCK;
      if (c === SNOW || c === ICE) return this.shadeAs(ny < 0.76 && bare > 0.3 ? ICE : bare > 0.15 ? SNOW : c, col, mat, kls, k, x, z, ny, Math.min(1, ao));
    }
    const t = bare < 1 ? w.nearTile(x, z) : null;
    if (!t) return this.shadeRock(col, mat, kls, k, x, z, ny, ao, tread);
    const n = w.NN, i = Math.max(0, Math.min(n - 1, Math.round(x - t.tx * w.NS))), j = Math.max(0, Math.min(n - 1, Math.round(z - t.tz * w.NS))), so = (j * n + i) * 3, cls = t.s[so];
    if (cls === ROCK) return this.shadeRock(col, mat, kls, k, x, z, ny, ao, tread);
    const gt = t.s[so + 1] / 255, E = this._edge || (this._edge = new Float32Array(3)), o = k * 3, i4 = k * 4, g = 1 - bare;
    this._shade(E, 0, x, z, cls, gt, ny, ao, false); this._shade(col, o, x, z, ROCK, tread, ny, ao, false);
    for (let c = 0; c < 3; c++) col[o + c] = col[o + c] * bare + E[c] * g;
    const mr = this.layer[ROCK], kr = this.classes[ROCK], mg = this.layer[cls], kg = this.classes[cls];
    for (let c = 0; c < 4; c++) kls[i4 + c] = (kr[c] * bare + kg[c] * g) * 255;
    for (let c = 0; c < 3; c++) mat[i4 + c] = (mr[c] * bare + mg[c] * g) * 255;
    mat[i4 + 3] = (tread * bare + (cls === SNOW || cls === MUD || cls === BED ? 0.4 : 1) * gt * g) * 255;
  }

  // Call every frame with the camera position: brings tiles in and out and picks their detail.
  update(cx, cz, budget = 1, quality = 1) {
    const w = this.world, NS = w.NS, B = this.bare, R = 430 * quality, R0 = (B ? 55 : 105) * quality, R1 = (B ? 190 : 250) * quality;      // (Low: 1 m ground only on the tiles round the rig)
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
      if (cur) { this.group.remove(cur.mesh); dropGround(cur.mesh); cur.mesh = mesh; cur.lod = j.lod; }
      else { this.active.set(j.key, { mesh, lod: j.lod, tile: j.tile, seen: true }); this._depress(j.tile, true); for (const nb of this._around(j.tile)) this._depress(nb, true); if (this.onActive) this.onActive(j.tile, true); }
      if (this.trailDetail) rootShade(mesh.geometry,this.world,j.tile);
      if (this.dug) { this.dug.open(mesh, j.tile.tx, j.tile.tz, j.lod); this.dug.show(j.tile.tx, j.tile.tz, true); }
      built++;
    }
    for (const [key, a] of this.active) {
      if (!a.seen) {
        this.group.remove(a.mesh); dropGround(a.mesh); this.active.delete(key); if (this.dug) this.dug.show(a.tile.tx, a.tile.tz, false);
        this._depress(a.tile, false); for (const nb of this._around(a.tile)) this._depress(nb, true);
        if (this.onActive) this.onActive(a.tile, false);
      }
      a.seen = false;
    }
    if (w.works) { if (!this.dug) this.dug = new EarthView(this, w.works); this.dug.update(cx, cz); }      // ground that has been moved (js/earth.js)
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
    if (this.dug) this.dug.dispose();
    this.scene.remove(this.group);
    this.group.traverse(o => { if (o.geometry) dropGround(o); });
    if (this.sharp) this.sharp.photo.gone = this.sharp.relief.gone = true;
    if (this.photo) { this.photo.value.gone = true; this.photo.value.dispose(); this.relief.value.gone = true; this.relief.value.dispose(); }
    this.duff?.dispose();
    this.detail.dispose(); this.bump.dispose(); this.mat.dispose(); this.matMid.dispose(); this.matFar.dispose();
  }
}
