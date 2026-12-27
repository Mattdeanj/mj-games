// Painted Gap's buildings and everything that stands about them (js/town.js lays the roads and the arches).
// Every building here was designed for this game from the ordinary stock of an old highway town: a steel army hut, a
// brick tire shop, a railcar diner with a canopy and pumps, a court of stucco wigwam cabins, a sandstone courthouse,
// a sheriff's office with a fenced yard behind it, a closed picture house. The names and the signs are made up.
// A building is boxes and cylinders in one mesh (`Kit`), walls with a tiling picture, and a painted front.
import * as THREE from "../vendor/three.module.min.js";
import { Kit, rnd } from "./playground.js";
import { cityCar, carPaint } from "./city-cars.js";

const SANS = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif', SLAB = 'Rockwell, "American Typewriter", Georgia, serif', SCRIPT = '"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive';
const TILE = 3.2, TPX = 256;             // a wall picture is 3.2 m square
const R = rnd(1926);
const shade = (hex, k) => { const c = new THREE.Color(hex); return "rgb(" + [c.r, c.g, c.b].map(v => Math.max(0, Math.min(255, Math.round(Math.pow(v, 1 / 2.2) * 255 * k)))).join(",") + ")"; };
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(8, Math.round(w)); c.height = Math.max(8, Math.round(h)); return c; };

// ---------------------------------------------------------------- painting
function speckle(g, W, H, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = "rgba(" + (R() < 0.5 ? "0,0,0," : "255,255,255,") + (R() * a) + ")"; g.fillRect(R() * W, R() * H, 1 + R() * 2.5, 1 + R() * 2.5); } }
// rain and rust down a wall
function streaks(g, x, y, w, h, n, col = "60,36,20") { for (let i = 0; i < n; i++) { const sx = x + R() * w, len = h * (0.2 + R() * 0.6), gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, "rgba(" + col + "," + (0.1 + R() * 0.16) + ")"); gr.addColorStop(1, "rgba(" + col + ",0)"); g.fillStyle = gr; g.fillRect(sx, y, 2 + R() * 10, len); } }
// The wall pictures, each a square that repeats: brick, stucco, boards, adobe, corrugated steel, block, sandstone.
const WALLS = {
  brick(g, c) { g.fillStyle = shade(c, 0.62); g.fillRect(0, 0, TPX, TPX); for (let r = 0; r < 26; r++) for (let k = -1; k < 9; k++) { g.fillStyle = shade(c, 0.82 + R() * 0.36); g.fillRect(k * 32 + (r & 1) * 16 + 1, r * 10 + 1, 30, 8); } speckle(g, TPX, TPX, 900, 0.12); },
  stucco(g, c) { g.fillStyle = shade(c, 1); g.fillRect(0, 0, TPX, TPX); speckle(g, TPX, TPX, 2600, 0.09); },
  boards(g, c) { g.fillStyle = shade(c, 1); g.fillRect(0, 0, TPX, TPX); for (let r = 0; r < 16; r++) { g.fillStyle = shade(c, 0.9 + R() * 0.2); g.fillRect(0, r * 16, TPX, 14); g.fillStyle = "rgba(0,0,0,.33)"; g.fillRect(0, r * 16 + 14, TPX, 2); } speckle(g, TPX, TPX, 1200, 0.08); },
  adobe(g, c) { g.fillStyle = shade(c, 1); g.fillRect(0, 0, TPX, TPX); for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(" + (R() < 0.5 ? "90,50,30," : "255,230,200,") + R() * 0.08 + ")"; g.beginPath(); g.ellipse(R() * TPX, R() * TPX, 20 + R() * 50, 10 + R() * 24, 0, 0, 7); g.fill(); } speckle(g, TPX, TPX, 1500, 0.07); },
  steel(g, c) { for (let x = 0; x < TPX; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, shade(c, 0.72)); gr.addColorStop(0.5, shade(c, 1.16)); gr.addColorStop(1, shade(c, 0.72)); g.fillStyle = gr; g.fillRect(x, 0, 8, TPX); } speckle(g, TPX, TPX, 700, 0.1); },
  block(g, c) { g.fillStyle = shade(c, 0.72); g.fillRect(0, 0, TPX, TPX); for (let r = 0; r < 16; r++) for (let k = -1; k < 5; k++) { g.fillStyle = shade(c, 0.93 + R() * 0.14); g.fillRect(k * 64 + (r & 1) * 32 + 1, r * 16 + 1, 62, 14); } speckle(g, TPX, TPX, 1500, 0.08); },
  stone(g, c) { g.fillStyle = shade(c, 0.6); g.fillRect(0, 0, TPX, TPX); for (let r = 0; r < 8; r++) { let x = -(R() * 40); while (x < TPX) { const w = 36 + R() * 44; g.fillStyle = shade(c, 0.84 + R() * 0.3); g.fillRect(x + 1.5, r * 32 + 1.5, w - 3, 29); x += w; } } speckle(g, TPX, TPX, 1800, 0.09); }
};
function pane(g, x, y, w, h, frame = "#e9e2cf", bars = [1, 1]) {
  g.fillStyle = frame; g.fillRect(x - 3, y - 3, w + 6, h + 6);
  const gr = g.createLinearGradient(x, y, x + w * 0.3, y + h); gr.addColorStop(0, "#9db9c6"); gr.addColorStop(0.45, "#3d5361"); gr.addColorStop(1, "#16212a"); g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,255,255,.13)"; g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.2, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h * 0.6); g.closePath(); g.fill();
  g.fillStyle = frame; for (let i = 1; i < bars[0]; i++) g.fillRect(x + w * i / bars[0] - 1.5, y, 3, h); for (let i = 1; i < bars[1]; i++) g.fillRect(x, y + h * i / bars[1] - 1.5, w, 3);
}
function boarded(g, x, y, w, h) { g.fillStyle = "#3a3026"; g.fillRect(x - 3, y - 3, w + 6, h + 6); for (let i = 0; i < 4; i++) { g.fillStyle = shade("#a08256", 0.8 + R() * 0.3); g.fillRect(x, y + h * i / 4 + 1, w, h / 4 - 2); } g.fillStyle = "rgba(30,20,10,.5)"; for (let i = 0; i < 4; i++) { g.fillRect(x + 4, y + h * (i + 0.5) / 4 - 1, 2, 2); g.fillRect(x + w - 6, y + h * (i + 0.5) / 4 - 1, 2, 2); } }
function door(g, x, y, w, h, col, glass = true) {
  g.fillStyle = shade(col, 0.55); g.fillRect(x - 3, y - 3, w + 6, h + 3); g.fillStyle = shade(col, 1); g.fillRect(x, y, w, h);
  g.fillStyle = shade(col, 0.78); g.fillRect(x + w * 0.14, y + h * 0.56, w * 0.72, h * 0.36);
  if (glass) pane(g, x + w * 0.16, y + h * 0.1, w * 0.68, h * 0.36, shade(col, 0.7)); else { g.fillStyle = shade(col, 0.78); g.fillRect(x + w * 0.14, y + h * 0.08, w * 0.72, h * 0.4); }
  g.fillStyle = "#d8c27a"; g.beginPath(); g.arc(x + w * 0.86, y + h * 0.54, 2.6, 0, 7); g.fill();
}
// lettering: centred on (cx, cy), `px` tall, squeezed to `max` wide
function word(g, s, cx, cy, px, col, o = {}) {
  g.save(); g.font = (o.weight || 700) + " " + px + "px " + (o.font || SANS); g.textAlign = o.align || "center"; g.textBaseline = "middle";
  if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = px * 0.45; }
  if (o.stroke) { g.lineJoin = "round"; g.lineWidth = o.lw || px * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, cx, cy, o.max); }
  g.fillStyle = col; g.fillText(s, cx, cy, o.max); if (o.glow) g.fillText(s, cx, cy, o.max); g.restore();
}
// paint worn thin: scratch some of it away again
function worn(g, x, y, w, h, n, col) { g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(x + R() * w, y + R() * h, 2 + R() * 14, 1 + R() * 3); }

// ---------------------------------------------------------------- a place to build
// Local ground: x along the front, z toward the street (the front line is z = 0, the building runs back to -z), y up from the ground.
class Site {
  constructor(T, x, z, rot = 0) { this.T = T; this.x = x; this.z = z; this.rot = rot; this.c = Math.cos(rot); this.s = Math.sin(rot); this.y = T.w.height(x, z); this.K = new Kit(); }
  P(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
  box(w, h, d, lx, y, lz, col, ry = 0, rx = 0, rz = 0) { const [X, Z] = this.P(lx, lz); this.K.box(w, h, d, X, this.y + y, Z, col, ry + this.rot, rx, rz); }
  geo(g, lx, y, lz, col, ry = 0, rx = 0, rz = 0) { const [X, Z] = this.P(lx, lz); this.K.add(g, X, this.y + y, Z, col, ry + this.rot, rx, rz); }
  cyl(r0, r1, h, lx, y, lz, col, seg = 10, rx = 0, rz = 0, ry = 0) { this.geo(new THREE.CylinderGeometry(r0, r1, h, seg), lx, y, lz, col, ry, rx, rz); }
  // a wall with its tiling picture on every side: y is its foot
  block(w, h, d, lx, y, lz, kind, col, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / TILE, uv.getY(i) * dims[f][1] / TILE); }
    const m = new THREE.Mesh(g, this.T.wallMat(kind, col)), [X, Z] = this.P(lx, lz); m.position.set(X, this.y + y + h / 2, Z); m.rotation.y = ry + this.rot; m.castShadow = m.receiveShadow = true; this.T.group.add(m); return m;
  }
  // a painted picture standing up: its foot at y, facing local +z unless turned. o.px: pixels a metre; o.neon: lit, not shaded
  face(w, h, lx, y, lz, ry, draw, o = {}) {
    const px = Math.min(o.px || 40, 1024 / w, 1024 / h), c = canvas(w * px, h * px), g = c.getContext("2d"); draw(g, c.width, c.height, c.width / w);
    const t = this.T._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = this.T._mat(o.neon ? new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, transparent: !!o.clear, alphaTest: o.clear ? 0.5 : 0, side: o.both ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const m = new THREE.Mesh(o.geo || new THREE.PlaneGeometry(w, h), mat), [X, Z] = this.P(lx, lz); m.position.set(X, this.y + y + (o.geo ? 0 : h / 2), Z); m.rotation.y = ry + this.rot; if (o.tilt) m.rotation.x = o.tilt; if (!o.neon) m.receiveShadow = true; this.T.group.add(m); return m;
  }
  // the front of a wall: the wall's own picture with windows, doors and lettering painted over it
  front(w, h, lx, y, lz, ry, kind, col, draw, o) { const tile = this.T.wallTile(kind, col); return this.face(w, h, lx, y, lz, ry, (g, W, H, px) => { g.save(); g.scale(px * TILE / TPX, px * TILE / TPX); g.fillStyle = g.createPattern(tile, "repeat"); g.fillRect(0, 0, W * TPX / (px * TILE) + 1, H * TPX / (px * TILE) + 1); g.restore(); draw(g, W, H, px); }, o); }
  // a glowing sign: letters of light on nothing (put a board behind it)
  neon(w, h, lx, y, lz, ry, draw, blink) { const m = this.face(w, h, lx, y, lz, ry, draw, { neon: true, px: 48 }); if (blink) { m.userData[blink] = true; this.T.blink.push(m); } return m; }
  wall(lx, lz, hw, hd, top = 30, ry = 0) { const [X, Z] = this.P(lx, lz), a = this.rot + ry; this.T.boxes.push([X, Z, hw, hd, Math.hypot(hw, hd) + 4, Math.cos(a), Math.sin(a), this.y + top]); }
  post(lx, lz, r = 0.3) { const [X, Z] = this.P(lx, lz); this.T.solid.push([X, Z, r]); }
  // a board on two posts with a picture on its front (and the same board, plain or painted, on its back)
  board(w, h, lx, y, lz, ry, draw, back, col = "#3a3026") {
    const c = Math.cos(ry), s = Math.sin(ry); this.box(w + 0.3, h + 0.3, 0.16, lx, y + h / 2, lz, col, ry);
    for (const sd of [-1, 1]) { const px = lx + sd * (w / 2 - 0.5) * c, pz = lz - sd * (w / 2 - 0.5) * s; this.cyl(0.11, 0.13, y + h, px - 0.2 * s, (y + h) / 2, pz - 0.2 * c, "#4a3a2a", 6); this.post(px, pz, 0.25); }
    this.face(w, h, lx + 0.1 * s, y, lz + 0.1 * c, ry, draw); if (back) this.face(w, h, lx - 0.1 * s, y, lz - 0.1 * c, ry + Math.PI, back);
  }
  done() { this.T.group.add(this.K.mesh(this.T.matKit)); }
}

// A plain shop: walls, a flat roof behind a parapet, a painted front. o: w, d, h, par (parapet), kind, col, paint(g, W, H, px)
function shop(S, o) {
  const { w, d, h, par = 1.1 } = o;
  S.block(w, h + par, d, 0, 0, -d / 2 - 0.03, o.kind, o.col); S.box(w - 0.5, 0.2, d - 0.5, 0, h + 0.1, -d / 2, "#57524a");
  S.box(w + 0.24, 0.16, d + 0.24, 0, h + par + 0.08, -d / 2, shade(o.trim || o.col, 0.8)); S.box(w - 0.6, 0.3, d - 0.6, 0, h + par + 0.02, -d / 2, "#57524a");
  S.front(w, h + par, 0, 0, 0.0, 0, o.kind, o.col, o.paint); S.wall(0, -d / 2, w / 2, d / 2);
}
// a striped canvas awning over a shop front
function awning(S, w, y, a, b, lx = 0, out = 2.1) { const n = Math.round(w / 0.7); for (let i = 0; i < n; i++) S.box(w / n, 0.06, out, lx - w / 2 + (i + 0.5) * w / n, y - 0.24, out / 2, i & 1 ? a : b, 0, 0.24); S.box(w, 0.34, 0.05, lx, y - 0.66, out, a); }
function tyre(S, lx, y, lz, r = 0.36, flat = true, ry = 0) { S.geo(new THREE.TorusGeometry(r * 0.72, r * 0.3, 6, 14), lx, y, lz, "#1c1c1e", ry, flat ? Math.PI / 2 : 0); }
function drum(S, lx, lz, col, h = 0.9) { S.cyl(0.29, 0.29, h, lx, h / 2, lz, col, 10); S.cyl(0.3, 0.3, 0.04, lx, h * 0.33, lz, shade(col, 0.7), 10); S.cyl(0.3, 0.3, 0.04, lx, h * 0.66, lz, shade(col, 0.7), 10); }
function flag(S, lx, lz, h, draw) {
  S.cyl(0.05, 0.08, h, lx, h / 2, lz, "#c9ccd0", 8); S.geo(new THREE.SphereGeometry(0.11, 8, 6), lx, h + 0.05, lz, "#d8c27a"); S.post(lx, lz, 0.25);
  const c = canvas(256, 144), g = c.getContext("2d"); draw(g, 256, 144); const t = S.T._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(2.7, 1.5, 10, 3).translate(1.35, 0, 0), f = new THREE.Mesh(geo, S.T._mat(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }))), [X, Z] = S.P(lx, lz);
  f.position.set(X, S.y + h - 0.95, Z); f.rotation.y = 0.5; f.castShadow = true; f.userData = { base: geo.attributes.position.array.slice(), ph: lx }; S.T.group.add(f); S.T.flags.push(f);
}
const stripes = (g, W, H) => { for (let i = 0; i < 13; i++) { g.fillStyle = i & 1 ? "#f1ece0" : "#b3312b"; g.fillRect(0, i * H / 13, W, H / 13 + 1); } g.fillStyle = "#2d3f6e"; g.fillRect(0, 0, W * 0.42, H * 7 / 13); g.fillStyle = "#f1ece0"; for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) g.fillRect(8 + k * 16 + (r & 1) * 8, 7 + r * 14, 4, 4); };
function lamp(S, lx, lz, toward) { S.cyl(0.07, 0.1, 5.2, lx, 2.6, lz, "#2f4a44", 8); S.box(0.08, 0.08, 1.3, lx, 5.15, lz + toward * 0.6, "#2f4a44"); S.post(lx, lz, 0.22); const [X, Z] = S.P(lx, lz + toward * 1.2); S.T.glows.push([X, S.y + 4.95, Z, 1, 0.82, 0.5, 8]); }

// ---------------------------------------------------------------- the town
export function buildSites(T) {
  const P = T.P, G = P.sites, tiles = new Map(), wmats = new Map(), N = -11.6, So = 11.6;
  T.wallTile = (kind, col) => { const k = kind + col; let c = tiles.get(k); if (!c) { c = canvas(TPX, TPX); WALLS[kind](c.getContext("2d"), col); tiles.set(k, c); } return c; };
  T.wallMat = (kind, col) => { const k = kind + col; let m = wmats.get(k); if (!m) { const t = T._tex(new THREE.CanvasTexture(T.wallTile(kind, col))); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; m = T._mat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 })); wmats.set(k, m); } return m; };
  const north = x => new Site(T, x, N, 0), south = x => new Site(T, x, So, Math.PI);

  // ---- Dog Tag Surplus: a steel army hut set back from the street, its yard full of what the army left behind
  { const S = south(G.surplus.x), r = 7, len = 24, z0 = -13, olive = "#5d6a45";
    const K = S.K, RIBS = 48, ARC = 16;
    for (let j = 0; j < RIBS; j++) for (let i = 0; i < ARC; i++) {      // the roof, rib by rib, light and dark
      const a0 = Math.PI * i / ARC, a1 = Math.PI * (i + 1) / ARC, q = (lx, y, lz) => { const [X, Z] = S.P(lx, lz); return [X, S.y + y, Z]; }, za = z0 - j * len / RIBS, zb = z0 - (j + 1) * len / RIBS;
      const A = q(Math.cos(a0) * r, Math.sin(a0) * r, za), B = q(Math.cos(a1) * r, Math.sin(a1) * r, za), C = q(Math.cos(a1) * r, Math.sin(a1) * r, zb), D = q(Math.cos(a0) * r, Math.sin(a0) * r, zb), col = new THREE.Color(shade(olive, j & 1 ? 0.84 : 1.08)), am = (a0 + a1) / 2, [nx, nz] = [Math.cos(am) * S.c, -Math.cos(am) * S.s];
      for (const v of [A, D, C, A, C, B]) { K.pos.push(...v); K.nor.push(nx, Math.sin(am), nz); K.col.push(col.r, col.g, col.b); }
    }
    S.geo(new THREE.CircleGeometry(r, 24, 0, Math.PI), 0, 0, z0 - len, shade(olive, 0.8), Math.PI);
    S.front(2 * r, r, 0, 0, z0 + 0.02, 0, "steel", olive, (g, W, H, px) => {
      g.fillStyle = "#15130f"; g.fillRect(W / 2 - 2.3 * px, H - 3.5 * px, 4.6 * px, 3.5 * px);                      // the doors stand open
      g.fillStyle = "rgba(190,160,110,.25)"; g.fillRect(W / 2 - 1.6 * px, H - 1.5 * px, 1.1 * px, 1.5 * px); g.fillRect(W / 2 + 0.2 * px, H - 2.1 * px, 1.5 * px, 2.1 * px);
      for (const sd of [-1, 1]) { g.fillStyle = shade(olive, 0.7); g.fillRect(W / 2 + sd * 3.4 * px - 1.15 * px, H - 3.5 * px, 2.3 * px, 3.5 * px); g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 2; g.strokeRect(W / 2 + sd * 3.4 * px - 1.15 * px, H - 3.5 * px, 2.3 * px, 3.5 * px); }
      g.fillStyle = "#e8e2cf"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i & 1 ? 0.3 : 0.75) * px; g.lineTo(W / 2 + Math.cos(a) * rr, H - 5.4 * px + Math.sin(a) * rr); } g.fill();
      word(g, "DOG TAG SURPLUS", W / 2, H - 4.15 * px, 0.62 * px, "#e8e2cf", { font: SLAB, max: 8.5 * px }); streaks(g, 0, 0, W, H, 26);
    }, { geo: (() => { const q = new THREE.CircleGeometry(r, 24, 0, Math.PI), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) - 0.5) * 2); return q; })(), px: 44 });
    S.wall(0, z0 - len / 2, r - 0.3, len / 2);
    S.board(7.5, 2.2, -19, 2.6, -2.5, 0, (g, W, H, px) => { g.fillStyle = "#4c5738"; g.fillRect(0, 0, W, H); g.strokeStyle = "#e8e2cf"; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12); word(g, "DOG TAG SURPLUS", W / 2, H * 0.34, 0.62 * px, "#e8e2cf", { font: SLAB, max: W - 30 }); word(g, "TENTS · TOOLS · BOOTS · JEEP PARTS", W / 2, H * 0.72, 0.32 * px, "#e3c55a", { max: W - 30 }); worn(g, 0, 0, W, H, 60, "rgba(76,87,56,.8)"); });
    // an army truck that has not moved in years, crates, drums, jerry cans
    { const tx = 14, tz = -6, o = "#4f5a3a"; S.box(2.3, 0.3, 6.4, tx, 1.0, tz, "#2c2f26"); S.box(2.0, 1.0, 1.9, tx, 1.65, tz + 2.3, o); S.box(2.2, 1.5, 1.6, tx, 1.9, tz + 0.5, o); S.box(1.9, 0.6, 0.06, tx, 2.2, tz + 1.32, "#1c2327"); S.box(2.4, 0.9, 3.4, tx, 1.6, tz - 2.0, o);
      S.geo(new THREE.CylinderGeometry(1.2, 1.2, 3.3, 12, 1, false, 0, Math.PI), tx, 2.05, tz - 2.0, "#8a8566", Math.PI / 2, 0, Math.PI / 2);
      for (const dz of [2.3, -1.3, -2.7]) for (const sd of [-1, 1]) S.cyl(0.52, 0.52, 0.34, tx + sd * 1.05, 0.52, tz + dz, "#1c1c1e", 12, 0, Math.PI / 2);
      S.wall(tx, tz, 1.3, 3.3, 3.2); }
    for (const [cx, cz, s, n] of [[-12, -6, 1.2, 3], [-10.4, -6.6, 1.0, 2], [-12.6, -9, 1.4, 2], [6.5, -3.4, 1.1, 2], [8, -4, 0.9, 1]]) { for (let k = 0; k < n; k++) S.box(s, s * 0.8, s, cx + (R() - 0.5) * 0.2, s * 0.4 + k * s * 0.8, cz, shade("#8b7a4e", 0.85 + R() * 0.3), R() * 0.4); S.wall(cx, cz, s / 2, s / 2, 3); }
    for (const [dx, dz, c] of [[-8, -3, olive], [-7.3, -3.3, olive], [-7.7, -4, "#8c3a2a"], [9.6, -9, olive], [10.3, -9.3, "#3f5a78"]]) { drum(S, dx, dz, c); S.post(dx, dz, 0.3); }
    for (let k = 0; k < 6; k++) S.box(0.16, 0.46, 0.34, 5 + k * 0.24, 0.23, -7.6, k % 3 ? olive : "#8c3a2a");
    flag(S, -4.5, -3, 8.5, stripes); S.done(); }

  // ---- The Rio: a picture house that showed its last picture long ago
  { const S = north(G.theater.x), w = 15, h = 8.5, pink = "#d9b79a";
    shop(S, { w, d: 17, h, par: 1.6, kind: "stucco", col: pink, trim: "#2f6f6a", paint(g, W, H, px) {
      g.fillStyle = "#2f6f6a"; for (let i = 0; i < 5; i++) g.fillRect(W / 2 - (2.6 - i * 0.5) * px, i * 0.22 * px, (5.2 - i) * px, 0.14 * px);
      for (const sx of [-1, 1]) { g.fillStyle = "#2f6f6a"; g.fillRect(W / 2 + sx * 6.4 * px - 0.3 * px, 0, 0.6 * px, H); g.fillStyle = "#1d1a17"; g.fillRect(W / 2 + sx * 4.2 * px - 0.9 * px, H - 3.1 * px, 1.8 * px, 2.5 * px); g.fillStyle = "#c9b68a"; g.fillRect(W / 2 + sx * 4.2 * px - 0.75 * px, H - 2.95 * px, 1.5 * px, 2.2 * px); word(g, sx < 0 ? "COMING" : "NEVER", W / 2 + sx * 4.2 * px, H - 2.2 * px, 0.3 * px, "#6a3a2a", { max: 1.4 * px }); word(g, sx < 0 ? "SOON" : "MIND", W / 2 + sx * 4.2 * px, H - 1.7 * px, 0.3 * px, "#6a3a2a", { max: 1.4 * px }); }
      g.fillStyle = "#231c18"; g.fillRect(W / 2 - 2.6 * px, H - 2.9 * px, 5.2 * px, 2.9 * px); boarded(g, W / 2 - 2.3 * px, H - 2.6 * px, 1.9 * px, 2.5 * px); boarded(g, W / 2 + 0.4 * px, H - 2.6 * px, 1.9 * px, 2.5 * px);
      g.fillStyle = "#2f6f6a"; g.fillRect(W / 2 - 0.42 * px, H - 2.2 * px, 0.84 * px, 2.2 * px); pane(g, W / 2 - 0.3 * px, H - 1.9 * px, 0.6 * px, 0.7 * px, "#c9b68a");
      streaks(g, 0, 0, W, H, 30); } });
    S.box(7, 1.3, 2.6, 0, 3.9, 1.3, "#efe6cf"); S.box(7.2, 0.14, 2.8, 0, 4.6, 1.3, "#b3312b"); S.box(7.2, 0.14, 2.8, 0, 3.2, 1.3, "#b3312b");
    const mq = (g, W, H, px) => { g.fillStyle = "#f3ecd8"; g.fillRect(0, 0, W, H); g.strokeStyle = "#8a8272"; g.lineWidth = 1; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(0, H * i / 3); g.lineTo(W, H * i / 3); g.stroke(); } word(g, "NOW SHOWING", W / 2, H * 0.3, 0.4 * px, "#1d1a17", { max: W - 12 }); word(g, "NOTH NG SINCE 1964", W / 2, H * 0.7, 0.44 * px, "#1d1a17", { max: W - 12 }); };
    S.face(6.8, 1.2, 0, 3.3, 2.62, 0, mq); S.face(2.5, 1.2, 3.52, 3.3, 1.3, Math.PI / 2, (g, W, H, px) => { g.fillStyle = "#f3ecd8"; g.fillRect(0, 0, W, H); word(g, "RIO", W / 2, H / 2, 0.8 * px, "#b3312b", { font: SLAB }); }); S.face(2.5, 1.2, -3.52, 3.3, 1.3, -Math.PI / 2, (g, W, H, px) => { g.fillStyle = "#f3ecd8"; g.fillRect(0, 0, W, H); word(g, "RIO", W / 2, H / 2, 0.8 * px, "#b3312b", { font: SLAB }); });
    S.box(1.5, 6.4, 0.5, 0, 8.3, 0.6, "#7a2a26"); S.box(0.3, 1.4, 0.3, 0, 4.9, 0.6, "#3a3026");
    for (const sd of [1, -1]) S.neon(1.5, 6.4, sd * 0.02, 5.1, 0.6 + sd * 0.27, sd > 0 ? 0 : Math.PI, (g, W, H, px) => { ["R", "I", "O"].forEach((c, i) => word(g, c, W / 2, H * (0.2 + i * 0.3), 1.5 * px, "#ffe9c4", { font: SLAB, glow: "#ff7a3a" })); });
    S.done(); }

  // ---- Lug Nut Tire Co.: brick, two bays, and a whitewall the size of a room on the roof
  { const S = north(G.tire.x), w = 22, h = 5, red = "#9a5440";
    shop(S, { w, d: 13, h, kind: "brick", col: red, paint(g, W, H, px) {
      g.fillStyle = "#efe6cf"; g.fillRect(0, 0.15 * px, W, 1.25 * px); word(g, "LUG NUT TIRE CO.", W / 2, 0.8 * px, 0.95 * px, "#1d1a17", { max: W - 2 * px, font: SLAB }); worn(g, 0, 0.15 * px, W, 1.25 * px, 80, "rgba(154,84,64,.6)");
      for (const bx of [-7.6, -3.2]) { const x = W / 2 + bx * px; g.fillStyle = "#0f0e0d"; g.fillRect(x - 1.9 * px, H - 3.7 * px, 3.8 * px, 3.7 * px); g.fillStyle = "#39312a"; g.fillRect(x - 1.9 * px, H - 3.7 * px, 3.8 * px, 0.5 * px); g.fillStyle = "rgba(120,110,95,.5)"; g.fillRect(x - 0.9 * px, H - 1.5 * px, 1.8 * px, 0.12 * px); g.fillRect(x - 0.08 * px, H - 1.5 * px, 0.16 * px, 1.5 * px); for (let k = 0; k < 4; k++) { g.strokeStyle = "rgba(90,84,74,.8)"; g.lineWidth = 0.13 * px; g.beginPath(); g.arc(x + 1.3 * px, H - (0.4 + k * 0.42) * px, 0.26 * px, 0, 7); g.stroke(); } }
      door(g, W / 2 + 2.2 * px, H - 2.2 * px, 1.0 * px, 2.2 * px, "#2f4a44"); pane(g, W / 2 + 4.0 * px, H - 2.5 * px, 5.2 * px, 1.6 * px, "#efe6cf", [3, 1]);
      word(g, "RETREADS · TUBES · FLATS FIXED 50¢", W / 2 + 6.6 * px, H - 3.2 * px, 0.34 * px, "#efe6cf", { max: 7.4 * px }); streaks(g, 0, 1.4 * px, W, H, 20); } });
    // the whitewall on the roof, on a steel stand
    const ty = h + 1.1 + 2.75; S.geo(new THREE.TorusGeometry(2.0, 0.78, 12, 30), 0, ty, -2.2, "#1a1a1c"); S.geo(new THREE.TorusGeometry(2.0, 0.42, 6, 30).scale(1, 1, 0.3), 0, ty, -1.52, "#ece6d6"); S.geo(new THREE.TorusGeometry(2.0, 0.42, 6, 30).scale(1, 1, 0.3), 0, ty, -2.88, "#ece6d6"); S.geo(new THREE.CylinderGeometry(1.25, 1.25, 0.9, 20), 0, ty, -2.2, "#b3312b", 0, Math.PI / 2); S.geo(new THREE.CylinderGeometry(0.4, 0.4, 1.0, 12), 0, ty, -2.2, "#cfd2d4", 0, Math.PI / 2);
    for (const sd of [-1, 1]) { S.box(0.14, 2.2, 0.14, sd * 1.6, h + 1.1 + 0.3, -2.2, "#3a3a3c", 0, 0, sd * 0.5); }
    for (const [sx, sz, n] of [[-10.2, 1.1, 5], [-9.3, 1.3, 3], [9.8, 1.0, 4], [10.6, 1.4, 6], [0.6, 0.9, 4]]) { for (let k = 0; k < n; k++) tyre(S, sx + (R() - 0.5) * 0.08, 0.11 + k * 0.215, sz + (R() - 0.5) * 0.08); S.post(sx, sz, 0.4); }
    S.box(3.2, 0.06, 0.5, 6.2, 0.95, 0.9, "#3a3a3c"); for (const sd of [-1, 1]) S.box(0.06, 0.95, 0.5, 6.2 + sd * 1.6, 0.47, 0.9, "#3a3a3c"); for (let k = 0; k < 6; k++) tyre(S, 5 + k * 0.48, 1.32, 0.9, 0.36, false, Math.PI / 2); S.wall(6.2, 0.9, 1.7, 0.4, 2);
    S.done(); }

  // ---- Painted Gap Trading Post: adobe, with roof beams poking through and a porch of peeled logs
  { const S = south(G.trading.x), w = 19, h = 4.3, mud = "#c58d63";
    shop(S, { w, d: 12, h, par: 0.7, kind: "adobe", col: mud, paint(g, W, H, px) {
      door(g, W / 2 - 0.6 * px, H - 2.25 * px, 1.2 * px, 2.25 * px, "#2f9a94"); for (const bx of [-6, -3, 3.2, 6.2]) pane(g, W / 2 + bx * px - 0.85 * px, H - 2.4 * px, 1.7 * px, 1.4 * px, "#2f9a94", [2, 2]);
      for (let k = 0; k < 26; k++) { g.fillStyle = k & 1 ? "#b3312b" : "#2f6f6a"; g.beginPath(); const x = (k + 0.5) * W / 26; g.moveTo(x - W / 52, 1.5 * px); g.lineTo(x, 1.15 * px); g.lineTo(x + W / 52, 1.5 * px); g.lineTo(x, 1.85 * px); g.fill(); }
      streaks(g, 0, 0, W, H, 14, "120,70,40"); } });
    for (let k = 0; k < 10; k++) S.cyl(0.13, 0.13, 0.9, -8.1 + k * 1.8, h - 0.1, 0.3, "#6b4a2e", 8, Math.PI / 2);
    S.box(w - 1, 0.16, 2.6, 0, 3.0, 1.3, "#7a5a3c"); for (let k = 0; k < 14; k++) S.cyl(0.05, 0.05, 2.7, -8.4 + k * 1.3, 3.12, 1.3, "#8a6a48", 6, Math.PI / 2); for (const px of [-8.6, -4.3, 0, 4.3, 8.6]) { S.cyl(0.13, 0.15, 3.0, px, 1.5, 2.4, "#8a6a48", 8); S.post(px, 2.4, 0.22); }
    for (const px of [-1.5, 1.5]) for (let k = 0; k < 5; k++) S.geo(new THREE.SphereGeometry(0.11, 6, 5), px, 2.6 - k * 0.16, 0.3, "#a3241c");
    S.box(9, 1.3, 0.14, 0, h + 0.7 + 0.75, -0.5, "#3a3026"); S.face(8.8, 1.2, 0, h + 0.8, -0.42, 0, (g, W, H, px) => { g.fillStyle = "#efe2c4"; g.fillRect(0, 0, W, H); g.strokeStyle = "#2f6f6a"; g.lineWidth = 5; g.strokeRect(5, 5, W - 10, H - 10); word(g, "PAINTED GAP TRADING POST", W / 2, H * 0.4, 0.5 * px, "#a3241c", { font: SLAB, max: W - 30 }); word(g, "RUGS · SILVER · POTTERY · COLD POP", W / 2, H * 0.78, 0.25 * px, "#2f6f6a", { max: W - 30 }); });
    S.done(); }

  // ---- Gap Mercantile: a false front of yellow boards, a porch over the pavement
  { const S = north(G.store.x), w = 15, h = 6.6, yel = "#d9c07a";
    shop(S, { w, d: 15, h, par: 1.9, kind: "boards", col: yel, trim: "#7a2a26", paint(g, W, H, px) {
      g.fillStyle = "#7a2a26"; g.fillRect(0, 0, W, 0.22 * px); g.fillRect(0, 1.9 * px, W, 0.18 * px); word(g, "GAP MERCANTILE", W / 2, 0.95 * px, 1.05 * px, "#7a2a26", { font: SLAB, max: W - 1.4 * px }); word(g, "GROCERIES · HARDWARE · ICE · EST. 1926", W / 2, 1.62 * px, 0.3 * px, "#3a3026", { max: W - 1.4 * px });
      for (const bx of [-4.4, 0, 4.4]) pane(g, W / 2 + bx * px - 0.7 * px, 2.7 * px, 1.4 * px, 1.9 * px, "#efe6cf", [2, 2]);
      pane(g, W / 2 - 6.4 * px, H - 2.7 * px, 4.4 * px, 1.9 * px, "#7a2a26", [2, 1]); pane(g, W / 2 + 2.0 * px, H - 2.7 * px, 4.4 * px, 1.9 * px, "#7a2a26", [2, 1]); door(g, W / 2 - 1.0 * px, H - 2.3 * px, 0.95 * px, 2.3 * px, "#7a2a26"); door(g, W / 2 + 0.05 * px, H - 2.3 * px, 0.95 * px, 2.3 * px, "#7a2a26");
      streaks(g, 0, 2 * px, W, H, 16); } });
    S.box(w, 0.12, 2.7, 0, 3.3, 1.25, "#6f6a5e", 0, 0.1); for (const px of [-7, -2.4, 2.4, 7]) { S.box(0.16, 3.2, 0.16, px, 1.6, 2.4, "#efe6cf"); S.post(px, 2.4, 0.2); }
    S.box(1.6, 0.45, 0.5, -4.6, 0.33, 0.9, "#7a5a3c"); S.box(1.6, 0.06, 0.6, -4.6, 0.58, 0.9, "#8a6a48"); drum(S, 6.2, 0.8, "#7a5a3c", 0.8);
    S.done(); }

  // ---- Gap County Courthouse: red sandstone, white columns, a clock under a copper roof, set back on its square
  { const S = new Site(T, G.court.x, 43, Math.PI), w = 30, h = 9, d = 16, stone = "#b8795a";
    S.block(w, h, d, 0, 0, -d / 2, "stone", stone); S.box(w + 0.8, 0.5, d + 0.8, 0, h + 0.25, -d / 2, "#e9e2cf"); S.box(w - 1, 0.3, d - 1, 0, h + 0.6, -d / 2, "#57524a");
    S.front(w, h, 0, 0, 0.03, 0, "stone", stone, (g, W, H, px) => {
      for (const fl of [0, 1]) for (const bx of [-12.4, -9.4, -6.4, 6.4, 9.4, 12.4]) pane(g, W / 2 + bx * px - 0.75 * px, H - (fl ? 7.9 : 3.4) * px, 1.5 * px, 2.5 * px, "#e9e2cf", [2, 3]);
      g.fillStyle = "#e9e2cf"; g.fillRect(W / 2 - 5 * px, H - 5.0 * px, 10 * px, 0.9 * px); word(g, "GAP COUNTY COURTHOUSE", W / 2, H - 4.55 * px, 0.6 * px, "#3a3026", { font: SLAB, max: 9.4 * px });
      for (const bx of [-2.6, 2.6]) pane(g, W / 2 + bx * px - 0.7 * px, H - 8.0 * px, 1.4 * px, 2.4 * px, "#e9e2cf", [2, 3]); pane(g, W / 2 - 0.9 * px, H - 8.2 * px, 1.8 * px, 2.7 * px, "#e9e2cf", [2, 3]);
      door(g, W / 2 - 1.3 * px, H - 3.2 * px, 1.25 * px, 3.2 * px, "#4a3422"); door(g, W / 2 + 0.05 * px, H - 3.2 * px, 1.25 * px, 3.2 * px, "#4a3422"); streaks(g, 0, 0, W, H, 18); });
    // the portico: steps, four columns, a pediment
    for (let k = 0; k < 4; k++) S.box(12 - k * 0.5, 0.22, 4.4 - k * 0.6, 0, 0.11 + k * 0.22, 2.2 - k * 0.3, "#d6cfbd");
    for (const px of [-4.5, -1.5, 1.5, 4.5]) { S.cyl(0.42, 0.48, 6.6, px, 0.88 + 3.3, 3.2, "#efe9da", 14); S.box(1.2, 0.3, 1.2, px, 0.88 + 6.75, 3.2, "#efe9da"); S.post(px, 3.2, 0.6); }
    S.box(11.4, 0.7, 4.2, 0, 8.3, 2.0, "#efe9da");
    { const sh = new THREE.Shape(); sh.moveTo(-5.9, 0); sh.lineTo(5.9, 0); sh.lineTo(0, 2.3); sh.closePath(); S.geo(new THREE.ExtrudeGeometry(sh, { depth: 4.2, bevelEnabled: false }), 0, 8.65, -0.1, "#efe9da"); }
    S.face(3, 1.2, 0, 8.9, 4.13, 0, (g, W, H, px) => { g.clearRect(0, 0, W, H); word(g, "1911", W / 2, H / 2, 0.8 * px, "#8a8272", { font: SLAB }); }, { clear: true });
    // the clock tower
    S.block(5.4, 4.6, 5.4, 0, h + 0.6, -d / 2, "stone", stone); S.box(6.0, 0.3, 6.0, 0, h + 5.35, -d / 2, "#e9e2cf"); S.geo(new THREE.ConeGeometry(4.3, 4.0, 4), 0, h + 7.5, -d / 2, "#5f9a86", Math.PI / 4); S.cyl(0.05, 0.05, 2.2, 0, h + 10.4, -d / 2, "#d8c27a", 6);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; S.face(3.2, 3.2, Math.sin(a) * 2.72, h + 1.3, -d / 2 + Math.cos(a) * 2.72, a, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = "#f3ecd8"; g.beginPath(); g.arc(W / 2, H / 2, W * 0.46, 0, 7); g.fill(); g.strokeStyle = "#2c2620"; g.lineWidth = W * 0.035; g.stroke(); for (let i = 0; i < 12; i++) { const q = i * Math.PI / 6; g.beginPath(); g.moveTo(W / 2 + Math.sin(q) * W * 0.36, H / 2 - Math.cos(q) * W * 0.36); g.lineTo(W / 2 + Math.sin(q) * W * 0.42, H / 2 - Math.cos(q) * W * 0.42); g.stroke(); } g.lineCap = "round"; g.lineWidth = W * 0.045; g.beginPath(); g.moveTo(W / 2, H / 2); g.lineTo(W / 2 + W * 0.2, H / 2 - W * 0.12); g.stroke(); g.lineWidth = W * 0.03; g.beginPath(); g.moveTo(W / 2, H / 2); g.lineTo(W / 2 - W * 0.1, H / 2 - W * 0.33); g.stroke(); }, { clear: true, px: 48 }); }
    S.wall(0, -d / 2, w / 2, d / 2); S.wall(0, 2.2, 6, 2.2, 1.4);
    // the square: a walk up from the street, lamps, benches, the flag
    S.box(3.4, 0.08, 27.5, 0, 0.04, 18.2, "#c9c2b0"); for (const sd of [-1, 1]) { lamp(S, sd * 3.2, 9, 0); lamp(S, sd * 3.2, 24, 0); S.box(2.0, 0.08, 0.5, sd * 4.6, 0.46, 15, "#6b4a2e"); S.box(2.0, 0.5, 0.08, sd * 4.6 + 0, 0.75, 15 + sd * 0 - 0.22, "#6b4a2e"); for (const e of [-0.85, 0.85]) S.box(0.08, 0.46, 0.5, sd * 4.6 + e, 0.23, 15, "#2f4a44"); S.post(sd * 4.6, 15, 0.9); }
    flag(S, -9, 14, 11, stripes);
    S.board(3.6, 1.0, 10, 0.5, 27, 0, (g, W, H, px) => { g.fillStyle = "#b8795a"; g.fillRect(0, 0, W, H); word(g, "GAP COUNTY", W / 2, H * 0.32, 0.36 * px, "#f3ecd8", { font: SLAB }); word(g, "COURTHOUSE SQUARE", W / 2, H * 0.72, 0.3 * px, "#f3ecd8", { max: W - 16 }); }, null, "#8a5a44");
    S.done(); }

  // ---- The sheriff's office, and the impound yard behind it
  { const S = north(G.sheriff.x), w = 13, h = 4.2, cream = "#d8cdb2";
    shop(S, { w, d: 10, h, par: 0.8, kind: "block", col: cream, trim: "#3a4a5e", paint(g, W, H, px) {
      g.fillStyle = "#3a4a5e"; g.fillRect(0, 0.25 * px, W, 1.05 * px); word(g, "SHERIFF", W / 2, 0.8 * px, 0.85 * px, "#e3c55a", { font: SLAB }); word(g, "GAP COUNTY", W / 2 + 4.4 * px, 0.8 * px, 0.32 * px, "#efe6cf", { max: 3 * px });
      g.fillStyle = "#e3c55a"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i & 1 ? 0.2 : 0.48) * px; g.lineTo(W / 2 - 4.4 * px + Math.cos(a) * rr, 0.8 * px + Math.sin(a) * rr); } g.fill();
      door(g, W / 2 - 0.55 * px, H - 2.2 * px, 1.1 * px, 2.2 * px, "#3a4a5e"); pane(g, W / 2 - 5.2 * px, H - 2.5 * px, 3.2 * px, 1.5 * px, "#3a4a5e", [2, 1]);
      pane(g, W / 2 + 2.4 * px, H - 2.5 * px, 2.4 * px, 1.4 * px, "#3a4a5e", [1, 1]); g.fillStyle = "#23262a"; for (let k = 1; k < 8; k++) g.fillRect(W / 2 + 2.4 * px + k * 0.3 * px - 2, H - 2.5 * px, 4, 1.4 * px);
      word(g, "IMPOUND YARD AT REAR", W / 2 + 3.6 * px, H - 0.6 * px, 0.26 * px, "#3a4a5e", { max: 4 * px }); streaks(g, 0, 1.3 * px, W, H, 10); } });
    S.geo(new THREE.SphereGeometry(0.22, 10, 8), 0, 2.75, 0.3, "#5a8ad8"); S.box(0.1, 0.1, 0.4, 0, 2.95, 0.15, "#23262a");
    S.done();
    // the yard: chain link all round, the gate on Mesa Street standing open
    const L = G.impound.lot, Y = new Site(T, 0, 0, 0), H = 2.6, link = (() => { const c = canvas(64, 64), g = c.getContext("2d"); g.strokeStyle = "rgba(200,205,208,.95)"; g.lineWidth = 2.4; for (let k = -64; k < 128; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.stroke(); g.beginPath(); g.moveTo(k + 64, 0); g.lineTo(k, 64); g.stroke(); } const t = T._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const mesh = T._mat(new THREE.MeshStandardMaterial({ map: link, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }));
    const run = (x0, z0, x1, z1, solid = true) => {
      const len = Math.hypot(x1 - x0, z1 - z0), g = new THREE.PlaneGeometry(len, H), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 0.6, uv.getY(i) * H / 0.6);
      const m = new THREE.Mesh(g, mesh), a = Math.atan2(-(z1 - z0), x1 - x0); m.position.set((x0 + x1) / 2, Y.y + H / 2, (z0 + z1) / 2); m.rotation.y = a; T.group.add(m);
      const n = Math.max(1, Math.round(len / 3)); for (let k = 0; k <= n; k++) { const px = x0 + (x1 - x0) * k / n, pz = z0 + (z1 - z0) * k / n; Y.cyl(0.05, 0.05, H + 0.5, px, (H + 0.5) / 2, pz, "#9a9ea2", 6); Y.box(0.04, 0.04, 0.5, px, H + 0.42, pz, "#9a9ea2", a, 0, 0.6); }
      Y.box(len, 0.05, 0.05, (x0 + x1) / 2, H, (z0 + z1) / 2, "#9a9ea2", a); for (const dy of [0.28, 0.44]) Y.box(len, 0.02, 0.02, (x0 + x1) / 2, H + dy, (z0 + z1) / 2, "#6a6e72", a);
      if (solid) T.boxes.push([(x0 + x1) / 2, (z0 + z1) / 2, len / 2, 0.12, len / 2 + 4, Math.cos(a), Math.sin(a), Y.y + 3]);
    };
    const [x0, x1, z0, z1] = L, g0 = -66, g1 = -57;
    run(x0, z0, x1, z0); run(x1, z0, x1, z1); run(x1, z1, x0, z1); run(x0, z1, x0, g1); run(x0, g0, x0, z0); run(x0, g0, x0 + 7.4, g0 - 4.4, true);      // the last is the gate, swung in
    Y.board(4.4, 1.5, x0 - 0.6, 1.2, g1 + 4.2, -Math.PI / 2, (g, W, Hh, px) => { g.fillStyle = "#efe6cf"; g.fillRect(0, 0, W, Hh); g.strokeStyle = "#a3241c"; g.lineWidth = 5; g.strokeRect(5, 5, W - 10, Hh - 10); word(g, "GAP COUNTY IMPOUND", W / 2, Hh * 0.28, 0.36 * px, "#a3241c", { font: SLAB, max: W - 24 }); word(g, "VEHICLES HELD BY ORDER OF THE SHERIFF", W / 2, Hh * 0.56, 0.2 * px, "#1d1a17", { max: W - 24 }); word(g, "RELEASE FEE $15 · NO EXCEPTIONS", W / 2, Hh * 0.8, 0.2 * px, "#1d1a17", { max: W - 24 }); }, null, "#8a8272");
    // a hut for whoever minds it, a lamp on a pole, tyres, a wheel clamp nobody collected
    Y.block(3, 2.6, 3, x1 - 4, 0, z1 - 4, "boards", "#d8cdb2"); Y.box(3.5, 0.14, 3.5, x1 - 4, 2.7, z1 - 4, "#6f6a5e", 0, 0.06); Y.face(1.4, 1.0, x1 - 5.52, 1.2, z1 - 4, -Math.PI / 2, (g, W, Hh) => pane(g, 3, 3, W - 6, Hh - 6, "#3a4a5e", [2, 1])); T.boxes.push([x1 - 4, z1 - 4, 1.6, 1.6, 6, 1, 0, Y.y + 4]);
    Y.cyl(0.09, 0.13, 9, x1 - 2, 4.5, z0 + 2, "#6a6e72", 8); Y.box(1.6, 0.3, 0.5, x1 - 2.6, 9, z0 + 2.4, "#e8e4d2", 0.7); Y.post(x1 - 2, z0 + 2, 0.3);
    for (let k = 0; k < 4; k++) tyre(Y, x0 + 3, 0.11 + k * 0.215, z0 + 3); Y.post(x0 + 3, z0 + 3, 0.4);
    Y.box(0.5, 0.5, 0.16, 47.1, 0.34, -47.9, "#e3b320"); Y.box(0.9, 0.12, 0.12, 47.1, 0.2, -47.9, "#e3b320", 0, 0, 0.5);
    Y.done(); }

  // ---- Blue Mesa Diner & Gas: a railcar diner in bands of steel and blue, a flat canopy over two pumps out front
  { const S = north(G.diner.x), blue = "#2f8f9a", steel = "#c9ced2", len = 19, dz = -17.5, h = 3.3;
    S.box(len, 0.5, 6.4, 0, 0.25, dz, "#57524a");
    for (const [y, hh, col] of [[0.5, 1.0, steel], [1.5, 0.22, blue], [1.72, 1.25, steel], [2.97, 0.22, blue], [3.19, 0.6, steel]]) { S.box(len, hh, 6.2, 0, y + hh / 2, dz, col); for (const sd of [-1, 1]) S.cyl(3.1, 3.1, hh, sd * len / 2, y + hh / 2, dz, col, 20); }
    S.box(len + 1.6, 0.16, 6.9, 0, 3.87, dz, "#eef0f1"); for (const sd of [-1, 1]) S.cyl(3.45, 3.45, 0.16, sd * len / 2, 3.87, dz, "#eef0f1", 20); S.box(len - 2, 0.34, 3.6, 0, 4.12, dz, "#aeb4b8");
    S.face(len, 1.25, 0, 1.72, dz + 3.13, 0, (g, W, H, px) => { g.fillStyle = "#c9ced2"; g.fillRect(0, 0, W, H); for (let k = 0; k < 11; k++) { if (k === 5) continue; pane(g, (0.55 + k * 1.66) * px, 0.12 * px, 1.3 * px, 1.0 * px, "#eef0f1", [1, 1]); } });
    S.face(1.4, 2.6, 0, 0.5, dz + 3.14, 0, (g, W, H, px) => { g.fillStyle = "#c9ced2"; g.fillRect(0, 0, W, H); door(g, 0.2 * px, 0.25 * px, 1.0 * px, 2.35 * px, blue); });
    S.box(2.4, 0.22, 1.2, 0, 0.36, dz + 3.7, "#8a8272"); S.box(2.4, 0.22, 0.6, 0, 0.14, dz + 4.4, "#8a8272");
    S.face(len - 1, 0.95, 0, 0.52, dz + 3.13, 0, (g, W, H, px) => { g.fillStyle = "#c9ced2"; g.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 0.5 * px) { g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(x, 0, 2, H); } word(g, "BLUE MESA DINER", W / 2, H / 2, 0.62 * px, "#1d5a66", { font: SLAB, max: W * 0.6 }); });
    // the roof sign, in neon
    S.box(11, 1.9, 0.2, 0, 5.3, dz + 0.4, "#1d2a30"); for (const px of [-4, 4]) S.box(0.14, 1.0, 0.14, px, 4.6, dz + 0.3, "#3a3a3c");
    S.neon(10.8, 1.8, 0, 4.4, dz + 0.52, 0, (g, W, H, px) => { word(g, "Blue Mesa", W * 0.3, H * 0.5, 1.15 * px, "#d6fbff", { font: SCRIPT, glow: "#2fd0e8", max: W * 0.5 }); word(g, "DINER", W * 0.76, H * 0.52, 1.25 * px, "#fff1d6", { font: SANS, glow: "#ff5a3a", max: W * 0.4 }); });
    S.wall(0, dz, len / 2 + 3.1, 3.2);
    // the canopy and the pump island
    const cz = -5.2; S.box(13, 0.36, 7, 0, 4.5, cz, "#eef0f1"); S.box(13.1, 0.14, 7.1, 0, 4.46, cz, blue); S.box(13.1, 0.1, 7.1, 0, 4.66, cz, "#b3312b");
    for (const sd of [-1, 1]) { S.cyl(0.2, 0.26, 4.4, sd * 3.4, 2.2, cz, "#eef0f1", 12); S.post(sd * 3.4, cz, 0.4); }
    S.box(9.4, 0.18, 1.3, 0, 0.09, cz, "#b9b4a6");
    for (const [px, col] of [[-1.3, "#b3312b"], [1.3, blue]]) { S.box(0.62, 1.55, 0.46, px, 0.95, cz, col); S.box(0.5, 0.4, 0.5, px, 1.42, cz, "#efe6cf"); S.cyl(0.25, 0.25, 0.12, px, 2.02, cz, "#fff7df", 14, Math.PI / 2); S.box(0.08, 0.3, 0.08, px, 1.86, cz, "#3a3a3c"); S.post(px, cz, 0.45); }
    S.neon(12.6, 0.5, 0, 4.2, cz + 3.57, 0, (g, W, H, px) => { g.shadowColor = "#2fd0e8"; g.shadowBlur = 10; g.fillStyle = "#c8fbff"; g.fillRect(8, H / 2 - 3, W - 16, 6); });
    // the sign by the road
    S.cyl(0.2, 0.26, 9.5, 14.5, 4.75, -1.6, "#eef0f1", 10); S.post(14.5, -1.6, 0.4); S.box(3.4, 3.4, 0.3, 14.5, 9.6, -1.6, "#1d2a30"); S.box(3.0, 1.2, 0.3, 14.5, 7.0, -1.6, "#efe6cf");
    for (const sd of [1, -1]) { S.neon(3.3, 3.3, 14.5, 7.95, -1.6 + sd * 0.17, sd > 0 ? 0 : Math.PI, (g, W, H, px) => { g.strokeStyle = "#c8fbff"; g.shadowColor = "#2fd0e8"; g.shadowBlur = 14; g.lineWidth = 6; g.beginPath(); g.arc(W / 2, H / 2, W * 0.44, 0, 7); g.stroke(); word(g, "GAS", W / 2, H * 0.36, 1.0 * px, "#fff1d6", { glow: "#ff5a3a" }); word(g, "EAT", W / 2, H * 0.7, 1.0 * px, "#fff1d6", { glow: "#ff5a3a" }); });
      S.face(2.9, 1.1, 14.5, 6.45, -1.6 + sd * 0.16, sd > 0 ? 0 : Math.PI, (g, W, H, px) => { g.fillStyle = "#efe6cf"; g.fillRect(0, 0, W, H); word(g, "REGULAR 31⁹", W / 2, H * 0.3, 0.42 * px, "#1d1a17", { max: W - 10 }); word(g, "ETHYL 34⁹", W / 2, H * 0.72, 0.42 * px, "#a3241c", { max: W - 10 }); }); }
    S.done(); }

  // ---- Tumbleweed Motor Court: stucco wigwam cabins round a gravel court, the office and its sign by the street
  { const S = south(G.motel.x), n = 7, rad = 33;
    const wrap = (() => { const c = canvas(512, 256), g = c.getContext("2d"); g.fillStyle = "#efe6d2"; g.fillRect(0, 0, 512, 256); speckle(g, 512, 256, 2600, 0.07);
      g.fillStyle = "#a3241c"; g.beginPath(); g.moveTo(0, 232); for (let k = 0; k <= 32; k++) g.lineTo(k * 16, k & 1 ? 206 : 232); g.lineTo(512, 256); g.lineTo(0, 256); g.fill(); g.fillRect(0, 0, 512, 34); g.fillStyle = "#2f6f6a"; g.fillRect(0, 34, 512, 7); g.fillRect(0, 196, 512, 6);
      g.fillStyle = "#3a2a20"; g.fillRect(256 - 30, 150, 60, 106); g.fillStyle = "#2f9a94"; g.fillRect(256 - 23, 158, 46, 98); g.fillStyle = "#256f6a"; g.fillRect(256 - 16, 168, 32, 30); g.fillRect(256 - 16, 206, 32, 40);
      for (const u of [128, 384]) { g.fillStyle = "#3a2a20"; g.beginPath(); g.moveTo(u, 120); g.lineTo(u + 22, 150); g.lineTo(u, 180); g.lineTo(u - 22, 150); g.fill(); g.fillStyle = "#5a7a88"; g.beginPath(); g.moveTo(u, 128); g.lineTo(u + 16, 150); g.lineTo(u, 172); g.lineTo(u - 16, 150); g.fill(); }
      streaks(g, 0, 40, 512, 180, 22, "120,80,50"); const t = T._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const cone = T._mat(new THREE.MeshStandardMaterial({ map: wrap, roughness: 0.95 }));
    for (let k = 0; k < n; k++) {
      const a = (22 + k * 136 / (n - 1)) * Math.PI / 180, lx = Math.cos(a) * rad, lz = -4 - Math.sin(a) * rad, [X, Z] = S.P(lx, lz), turn = Math.atan2(-lx, 12 - lz) + S.rot;      // each door looks at the middle of the court
      const m = new THREE.Mesh(new THREE.ConeGeometry(3.7, 7.6, 18, 1, true), cone); m.position.set(X, S.y + 3.8, Z); m.rotation.y = turn + Math.PI; m.castShadow = m.receiveShadow = true; T.group.add(m);
      for (let q = 0; q < 4; q++) S.cyl(0.035, 0.035, 1.9, lx, 7.9, lz, "#6b4a2e", 5, 0.26, 0, q * Math.PI / 2 + 0.4);
      S.box(0.5, 0.36, 0.06, lx + Math.sin(turn - S.rot) * 3.9 + Math.cos(turn - S.rot) * 1.6, 0.6, lz + Math.cos(turn - S.rot) * 3.9 - Math.sin(turn - S.rot) * 1.6, "#efe6cf", turn - S.rot);
      T.solid.push([X, Z, 3.5]);
    }
    // the office
    const O = new Site(T, G.motel.x - 36, So, Math.PI);
    shop(O, { w: 9, d: 8, h: 3.6, par: 0.7, kind: "stucco", col: "#efe6d2", trim: "#a3241c", paint(g, W, H, px) { g.fillStyle = "#a3241c"; g.beginPath(); g.moveTo(0, 0.9 * px); for (let k = 0; k <= 18; k++) g.lineTo(k * W / 18, (k & 1 ? 0.55 : 0.9) * px); g.lineTo(W, 0); g.lineTo(0, 0); g.fill(); word(g, "OFFICE", W / 2, 1.45 * px, 0.6 * px, "#a3241c", { font: SLAB }); door(g, W / 2 - 2.6 * px, H - 2.2 * px, 1.0 * px, 2.2 * px, "#2f9a94"); pane(g, W / 2 - 0.6 * px, H - 2.4 * px, 3.6 * px, 1.5 * px, "#2f9a94", [3, 1]); streaks(g, 0, 0, W, H, 10); } });
    O.done();
    // the sign: a board on a tall post, the name in script, VACANCY stuttering under it
    const sx = -22, sz = -1.6; S.cyl(0.2, 0.28, 8.5, sx, 4.25, sz, "#2f6f6a", 10); S.post(sx, sz, 0.4); S.box(6.2, 3.6, 0.34, sx, 7.4, sz, "#1d2a30"); S.box(4.4, 0.9, 0.3, sx, 5.0, sz, "#1d2a30");
    { const sh = new THREE.Shape(); sh.moveTo(0, 0.9); sh.lineTo(1.5, 0); sh.lineTo(0, -0.9); sh.lineTo(0, -0.4); sh.lineTo(-1.6, -0.4); sh.lineTo(-1.6, 0.4); sh.lineTo(0, 0.4); sh.closePath(); S.geo(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }), sx + 1.2, 10.1, sz - 0.15, "#e3b320", 0, 0, -0.5); }
    for (const sd of [1, -1]) { const ry = sd > 0 ? 0 : Math.PI;
      S.neon(6.0, 3.5, sx, 5.65, sz + sd * 0.19, ry, (g, W, H, px) => { word(g, "Tumbleweed", W / 2, H * 0.3, 1.3 * px, "#ffe9c4", { font: SCRIPT, glow: "#ff8a2a", max: W - 20 }); word(g, "MOTOR COURT", W / 2, H * 0.68, 0.7 * px, "#d6fbff", { glow: "#2fd0e8", max: W - 30 }); word(g, "TV · AIR COOLED · ICE", W / 2, H * 0.9, 0.3 * px, "#fff1d6", { glow: "#ffb04a", max: W - 30 }); }, "steady");
      S.neon(4.2, 0.8, sx, 4.6, sz + sd * 0.17, ry, (g, W, H, px) => word(g, "VACANCY", W / 2, H / 2, 0.62 * px, "#ffd9d0", { glow: "#ff2a1a", max: W - 10 }), "stutter"); }
    S.cyl(0.9, 0.9, 0.5, 0, 0.25, -14, "#b9b4a6", 14); S.geo(new THREE.IcosahedronGeometry(0.9, 1), 0, 1.0, -14, "#8a7a52"); S.post(0, -14, 1.1);
    S.done(); }

  // ---- A garage that shut: block walls, two doors rolled down, the name gone to a ghost
  { const S = north(G.garage.x), w = 18, h = 5;
    shop(S, { w, d: 12, h, par: 1.4, kind: "block", col: "#cfc7b4", trim: "#7a6a58", paint(g, W, H, px) {
      word(g, "GARAGE", W / 2, 0.95 * px, 1.2 * px, "rgba(60,80,100,.42)", { font: SLAB }); word(g, "WELDING · RADIATORS · TOWING", W / 2, 1.85 * px, 0.34 * px, "rgba(120,50,40,.4)", { max: W - 2 * px });
      for (const bx of [-5.4, -0.8]) { const x = W / 2 + bx * px; g.fillStyle = "#3a3026"; g.fillRect(x - 2.05 * px, H - 3.75 * px, 4.1 * px, 3.75 * px); for (let k = 0; k < 12; k++) { g.fillStyle = shade(bx < -2 ? "#8c5a3a" : "#8a8f8c", 0.85 + R() * 0.25); g.fillRect(x - 1.9 * px, H - 3.6 * px + k * 0.3 * px, 3.8 * px, 0.27 * px); } streaks(g, x - 1.9 * px, H - 3.6 * px, 3.8 * px, 3.6 * px, 10, "110,50,20"); }
      boarded(g, W / 2 + 3.4 * px, H - 2.6 * px, 2.2 * px, 1.5 * px); door(g, W / 2 + 6.5 * px, H - 2.2 * px, 1.0 * px, 2.2 * px, "#6a6258", false); word(g, "CLOSED", W / 2 + 4.5 * px, H - 3.2 * px, 0.4 * px, "#a3241c", { max: 3 * px }); streaks(g, 0, 0, W, H, 40, "110,60,30"); } });
    S.box(0.6, 1.5, 0.45, -8, 0.75, 1.2, "#8c5a3a"); S.cyl(0.24, 0.24, 0.1, -8, 1.72, 1.2, "#cfc7b4", 12, Math.PI / 2); S.post(-8, 1.2, 0.45); for (let k = 0; k < 3; k++) tyre(S, 7.6, 0.11 + k * 0.215, 1.0); S.post(7.6, 1.0, 0.4);
    S.done(); }

  // ---- Cactus Curios: yellow boards, red letters, and an arrow the height of a house stuck in the yard
  { const S = south(G.curios.x), w = 16, h = 4.2;
    shop(S, { w, d: 11, h, par: 1.6, kind: "boards", col: "#e3b93a", trim: "#a3241c", paint(g, W, H, px) {
      word(g, "CACTUS CURIOS", W / 2, 0.9 * px, 1.1 * px, "#a3241c", { font: SLAB, max: W - px }); word(g, "MOCCASINS · AGATES · POSTCARDS · COLD DRINKS", W / 2, 1.72 * px, 0.3 * px, "#1d5a3a", { max: W - px });
      door(g, W / 2 - 0.55 * px, H - 2.2 * px, 1.1 * px, 2.2 * px, "#1d5a3a"); pane(g, W / 2 - 6.6 * px, H - 2.5 * px, 4.6 * px, 1.6 * px, "#a3241c", [3, 1]); pane(g, W / 2 + 2.0 * px, H - 2.5 * px, 4.6 * px, 1.6 * px, "#a3241c", [3, 1]); streaks(g, 0, 2 * px, W, H, 12); } });
    awning(S, 15, 3.6, "#a3241c", "#efe6cf");
    { const ax = 12.5, az = 1.5; S.cyl(0.16, 0.2, 7.6, ax, 3.8, az, "#7a6a58", 10); S.box(4.2, 0.9, 0.3, ax - 0.6, 7.2, az, "#e3b320"); S.cyl(0, 1.15, 1.9, ax - 3.6, 7.2, az, "#a3241c", 4, 0, Math.PI / 2); for (const sd of [1, -1]) S.face(3.6, 0.7, ax - 0.5, 6.85, az + sd * 0.16, sd > 0 ? 0 : Math.PI, (g, W, H, px) => { g.fillStyle = "#e3b320"; g.fillRect(0, 0, W, H); word(g, "CURIOS", W / 2, H / 2, 0.52 * px, "#a3241c", { font: SLAB, max: W - 10 }); }); S.post(ax, az, 0.4); }
    S.done(); }

  // ---- the rest of Main Street: a row of ordinary shop fronts in the gaps, some of them shut
  { const NAMES = ["MESA BARBER SHOP", "GAP DRUG & SODA", "FIRST BANK OF PAINTED GAP", "U.S. POST OFFICE", "HOTEL ARROYO", "COYOTE CAFE", "FEED & SEED", "RIM HARDWARE", "ROSA'S BAKERY", "WASHATERIA", "THE GAP GAZETTE", "FIVE & DIME", "DRY GOODS", "SADDLERY & BOOTS", "BILLIARDS", "ASSAY OFFICE", "RADIO & TV REPAIR", "ICE HOUSE", "LAND OFFICE", "PHOTO STUDIO", "PAINLESS DENTIST", "LUNCH COUNTER", "SHOE REPAIR", "NOTARY · INSURANCE", "PAWN & LOAN", "THE ARROYO BAR"];
    const LOOKS = [["brick", "#9a5440"], ["brick", "#8a4a3a"], ["brick", "#a8704e"], ["stucco", "#e3d5b8"], ["stucco", "#d9b79a"], ["stucco", "#c3cdbd"], ["boards", "#c9c2a8"], ["boards", "#a9b8b0"], ["adobe", "#c9966a"], ["block", "#d6cdb6"]], INK = ["#7a2a26", "#2f4a44", "#3a4a5e", "#1d1a17", "#8a5a1a"];
    let ni = 0;
    for (const [sd, a, b] of [[-1, -196, -152], [-1, -124, -84], [-1, -60, -9], [-1, 40, 63], [-1, 140, 184], [-1, 208, 288], [1, -168, -140], [1, -115, -88], [1, 9, 80], [1, 184, 214], [1, 238, 290], [-1, -290, -232], [1, -292, -240]]) {
      let x = a; while (b - x > 8.5) {
        const w = Math.min(b - x, 9 + Math.floor(R() * 6)), two = R() < 0.36, h = two ? 6.8 : 3.9 + R() * 0.8, par = 0.9 + R() * 0.9, [kind, col] = LOOKS[Math.floor(R() * LOOKS.length)], ink = INK[Math.floor(R() * INK.length)], shut = R() < 0.28, name = NAMES[ni++ % NAMES.length], aw = !shut && R() < 0.5;
        if (R() < 0.12 && b - x > 20) { x += 7 + R() * 5; continue; }       // an empty lot now and then
        const S = sd < 0 ? north(x + w / 2) : south(x + w / 2), light = kind === "brick" || kind === "adobe";
        shop(S, { w, d: 10 + Math.floor(R() * 6), h, par, kind, col, trim: ink, paint(g, W, H, px) {
          const top = par * px + (two ? 0 : 0), band = Math.min(1.25, par + 0.45) * px;
          g.fillStyle = light ? "#efe6cf" : shade(col, 0.82); g.fillRect(0.3 * px, 0.2 * px, W - 0.6 * px, band); word(g, name, W / 2, 0.2 * px + band / 2, Math.min(0.8 * px, band * 0.66), shut ? "rgba(60,50,40,.55)" : ink, { font: ni & 1 ? SLAB : SANS, max: W - 1.2 * px });
          if (two) for (let k = 0; k < Math.floor(w / 3.2); k++) pane(g, (1.2 + k * 3.2) * px + (w % 3.2) * px / 2 - 0.4 * px, top + 1.5 * px, 1.3 * px, 1.8 * px, "#efe6cf", [2, 2]);
          const dx = W * (0.5 + (R() - 0.5) * 0.3), wl = dx - 1.5 * px, wr = W - dx - 1.5 * px;
          for (const [x0, ww] of [[0.6 * px, wl - 0.2 * px], [dx + 0.9 * px, wr - 0.2 * px]]) if (ww > 1.2 * px) { if (shut) boarded(g, x0, H - 2.6 * px, ww, 1.7 * px); else pane(g, x0, H - 2.6 * px, ww, 1.7 * px, shade(ink, 1), [Math.max(1, Math.round(ww / (1.6 * px))), 1]); }
          door(g, dx - 0.5 * px, H - 2.2 * px, 1.0 * px, 2.2 * px, shut ? "#6a6258" : ink, !shut); if (shut) word(g, "CLOSED", dx, H - 2.55 * px, 0.26 * px, "#a3241c"); streaks(g, 0, band, W, H, shut ? 26 : 10);
        } });
        if (aw) awning(S, w - 1.2, 3.25, ink, "#efe6cf");
        S.done(); x += w + (R() < 0.3 ? 1.2 : 0.15);
      } } }

  // ---- by the road in: a welcome, a water tower, poles and wire; by the road out: a billboard
  { const S = new Site(T, G.welcome.x, G.welcome.z, 0);
    S.board(9, 3.6, 0, 1.6, 0, -Math.PI / 2, (g, W, H, px) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#f0c98a"); gr.addColorStop(0.55, "#e9956a"); gr.addColorStop(1, "#b3553a"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = "#8a3a2a"; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.72); g.lineTo(W * 0.12, H * 0.72); g.lineTo(W * 0.16, H * 0.6); g.lineTo(W * 0.3, H * 0.6); g.lineTo(W * 0.34, H * 0.76); g.lineTo(W * 0.62, H * 0.76); g.lineTo(W * 0.66, H * 0.64); g.lineTo(W * 0.86, H * 0.64); g.lineTo(W * 0.9, H * 0.74); g.lineTo(W, H * 0.74); g.lineTo(W, H); g.fill();
      word(g, "Welcome to", W / 2, H * 0.17, 0.62 * px, "#5a2a20", { font: SCRIPT }); word(g, "PAINTED GAP", W / 2, H * 0.42, 1.15 * px, "#f7efd8", { font: SLAB, stroke: "#5a2a20", max: W - 30 }); word(g, "POP. 87 · ELEV. 4,921 FT · GATEWAY TO COYOTE GORGE", W / 2, H * 0.89, 0.3 * px, "#f7efd8", { max: W - 30 }); streaks(g, 0, 0, W, H, 12); });
    S.done();
    const W2 = new Site(T, G.tower.x, G.tower.z, 0), ty = 13; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { W2.cyl(0.14, 0.18, ty + 0.4, a * 3.0, ty / 2, b * 3.0, "#8a8f8c", 8, b * 0.07, -a * 0.07); W2.post(a * 3.4, b * 3.4, 0.4); }
    for (const y of [4, 9]) for (let k = 0; k < 4; k++) W2.box(6.6 - y * 0.1, 0.07, 0.07, Math.sin(k * Math.PI / 2) * (3.2 - y * 0.03), y, Math.cos(k * Math.PI / 2) * (3.2 - y * 0.03), "#8a8f8c", k * Math.PI / 2);
    W2.cyl(3.4, 3.4, 4.6, 0, ty + 2.3, 0, "#d6d2c4", 24); W2.geo(new THREE.ConeGeometry(3.7, 1.8, 24), 0, ty + 5.5, 0, "#8a5a44"); W2.cyl(3.5, 3.5, 0.2, 0, ty + 0.5, 0, "#8a8f8c", 24); W2.cyl(0.3, 0.3, ty, 0, ty / 2, 0, "#8a8f8c", 8);
    { const c = canvas(1024, 128), g = c.getContext("2d"); g.fillStyle = "#d6d2c4"; g.fillRect(0, 0, 1024, 128); for (const x of [256, 768]) word(g, "PAINTED GAP", x, 64, 78, "#7a2a26", { font: SLAB, max: 440 }); streaks(g, 0, 0, 1024, 128, 40, "110,60,30"); const t = T._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(3.43, 3.43, 2.6, 32, 1, true), T._mat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }))); m.position.set(W2.x, W2.y + ty + 2.5, W2.z); m.rotation.y = 1.0; T.group.add(m); }
    W2.done();
    const B2 = new Site(T, G.billboard.x, G.billboard.z, 0);
    B2.board(10, 4, 0, 3, 0, Math.PI / 2, (g, W, H, px) => { g.fillStyle = "#f3ecd8"; g.fillRect(0, 0, W, H); g.fillStyle = "#2f8f9a"; g.fillRect(0, 0, W, H * 0.24); word(g, "LAST PIE FOR 66 MILES", W / 2, H * 0.12, 0.6 * px, "#f7efd8", { max: W - 30 }); word(g, "Blue Mesa", W * 0.36, H * 0.52, 1.3 * px, "#1d5a66", { font: SCRIPT }); word(g, "DINER", W * 0.76, H * 0.54, 1.2 * px, "#a3241c", { font: SLAB }); word(g, "1/4 MILE AHEAD · GAS · COFFEE 5¢", W / 2, H * 0.86, 0.42 * px, "#1d1a17", { max: W - 30 }); streaks(g, 0, 0, W, H, 16); },
      (g, W, H, px) => { g.fillStyle = "#e9d9a8"; g.fillRect(0, 0, W, H); word(g, "YOU ARE LEAVING", W / 2, H * 0.2, 0.5 * px, "#5a2a20", { max: W - 30 }); word(g, "PAINTED GAP", W / 2, H * 0.5, 1.2 * px, "#a3241c", { font: SLAB, max: W - 30 }); word(g, "Come back when you can stay longer", W / 2, H * 0.83, 0.5 * px, "#5a2a20", { font: SCRIPT, max: W - 30 }); streaks(g, 0, 0, W, H, 16); });
    B2.done(); }
  { // telephone poles down the north side of the highway, three wires between them; lamps and the blinking light in town
    const S = new Site(T, 0, 0, 0), hw = P.roads.filter(r => r.id !== "rim" && r.id !== "mesa").flatMap(r => r.p), tops = [], wire = [];
    for (let i = 0; i < hw.length; i += 12) { const p = hw[i], q = hw[Math.min(hw.length - 1, i + 1)]; if (Math.abs(p[0]) < P.main + 20 || Math.abs(p[0]) > 900 || Math.abs(p[0] - 380) < 30) { tops.push(null); continue; } const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = p[0] + (q[1] - p[1]) / l * 11, z = p[1] - (q[0] - p[0]) / l * 11, y = T.w.height(x, z) - S.y;
      S.cyl(0.11, 0.15, 8.6, x, y + 4.3, z, "#5a4632", 7); S.box(0.12, 0.12, 2.2, x, y + 8.0, z, "#5a4632", Math.atan2(q[0] - p[0], q[1] - p[1])); T.solid.push([x, z, 0.28]); tops.push([x, S.y + y + 8.1, z, (q[1] - p[1]) / l, -(q[0] - p[0]) / l]); }
    for (let i = 1; i < tops.length; i++) { const a = tops[i - 1], b = tops[i]; if (!a || !b) continue; for (const o of [-0.95, 0, 0.95]) for (let k = 0; k < 8; k++) { const u0 = k / 8, u1 = (k + 1) / 8, sag = u => -Math.sin(u * Math.PI) * 0.9; wire.push(a[0] + (b[0] - a[0]) * u0 + a[3] * o, a[1] + (b[1] - a[1]) * u0 + sag(u0), a[2] + (b[2] - a[2]) * u0 + a[4] * o, a[0] + (b[0] - a[0]) * u1 + a[3] * o, a[1] + (b[1] - a[1]) * u1 + sag(u1), a[2] + (b[2] - a[2]) * u1 + a[4] * o); } }
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3)); T.group.add(new THREE.LineSegments(g, T._mat(new THREE.LineBasicMaterial({ color: 0x1c1a18 })))); }
    for (let x = -270; x <= 270; x += 60) { if (Math.abs(x) < 20) continue; lamp(S, x, -8.2, 1); lamp(S, x + 30, 8.2, -1); }
    // the crossroads: one light on a wire, blinking amber both ways
    for (const [px, pz] of [[-7.6, -8.4], [7.6, 8.4]]) { S.cyl(0.1, 0.14, 7.4, px, 3.7, pz, "#5a4632", 7); S.post(px, pz, 0.25); }
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-7.6, S.y + 7.2, -8.4, 0, S.y + 6.6, 0, 0, S.y + 6.6, 0, 7.6, S.y + 7.2, 8.4], 3)); T.group.add(new THREE.LineSegments(g, T._mat(new THREE.LineBasicMaterial({ color: 0x1c1a18 })))); }
    S.box(0.5, 0.9, 0.5, 0, 6.05, 0, "#2c2c2e"); const amber = T._mat(new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false }));
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), amber); m.position.set(Math.sin(k * Math.PI / 2) * 0.26, S.y + 6.05, Math.cos(k * Math.PI / 2) * 0.26); m.rotation.y = k * Math.PI / 2; T.group.add(m); T.blink.push(m); }
    // where the new blacktop begins
    S.board(1.5, 1.5, P.fresh[0] - 6, 1.1, -8.6, -Math.PI / 2, (g, W, H, px) => { g.fillStyle = "#e3a320"; g.fillRect(0, 0, W, H); g.strokeStyle = "#1d1a17"; g.lineWidth = 4; g.strokeRect(5, 5, W - 10, H - 10); word(g, "FRESH", W / 2, H * 0.34, 0.4 * px, "#1d1a17"); word(g, "OIL", W / 2, H * 0.68, 0.4 * px, "#1d1a17"); }, null, "#8a8272");
    S.done(); }

  // ---- Sunset Rim Motel & Cafe, closed, on the edge of the gorge
  { const C = G.lodge, S = new Site(T, C.x, C.z, Math.PI), teal = "#5fa39a", pale = "#d9cdb4";
    // the motel wing down the west side: six doors that face the yard
    S.block(7, 3.2, 36, 33, 0, -8, "stucco", pale); S.box(8.6, 0.18, 37, 32.4, 3.3, -8, "#8a5a44", 0, 0, 0.05); S.box(2.2, 0.14, 36, 28.6, 2.75, -8, "#7a6a58", 0, 0, -0.08); for (let k = 0; k < 7; k++) { S.box(0.12, 2.7, 0.12, 27.7, 1.35, -26 + k * 6, "#efe6cf"); S.post(27.7, -26 + k * 6, 0.2); }
    S.front(36, 3.2, 29.47, 0, -8, -Math.PI / 2, "stucco", pale, (g, W, H, px) => { for (let k = 0; k < 6; k++) { const x = (1.2 + k * 5.9) * px; door(g, x, H - 2.15 * px, 0.95 * px, 2.15 * px, teal, false); word(g, String(k + 1), x + 0.47 * px, H - 2.5 * px, 0.3 * px, "#5a4a3a"); if (k % 3 === 1) pane(g, x + 1.6 * px, H - 2.3 * px, 2.4 * px, 1.3 * px, teal, [2, 1]); else boarded(g, x + 1.6 * px, H - 2.3 * px, 2.4 * px, 1.3 * px); } streaks(g, 0, 0, W, H, 60, "110,70,40"); });
    S.front(36, 3.2, 36.53, 0, -8, Math.PI / 2, "stucco", pale, (g, W, H, px) => { for (let k = 0; k < 6; k++) { const x = (2.2 + k * 5.9) * px; if (k % 2) boarded(g, x, H - 2.5 * px, 1.1 * px, 0.7 * px); else pane(g, x, H - 2.5 * px, 1.1 * px, 0.7 * px, teal, [2, 1]); g.fillStyle = "#8f8a80"; g.fillRect(x + 2.4 * px, H - 1.5 * px, 0.9 * px, 0.6 * px); g.fillStyle = "#5c5850"; for (let i = 0; i < 5; i++) g.fillRect(x + 2.45 * px, H - (1.44 - i * 0.11) * px, 0.8 * px, 0.04 * px); } streaks(g, 0, 0, W, H, 80, "110,70,40"); });
    S.wall(33, -8, 3.6, 18.1);
    // the cafe on the south side, its windows to the gorge
    const F = new Site(T, ...S.P(-2, 6), Math.PI);
    shop(F, { w: 22, d: 9, h: 3.6, par: 1.3, kind: "stucco", col: pale, trim: teal, paint(g, W, H, px) {
      g.fillStyle = teal; g.fillRect(0, 1.25 * px, W, 0.2 * px); const L = "SUNSET RIM CAFE"; let x = W / 2 - 5.2 * px; g.font = "700 " + 0.95 * px + "px " + SLAB; g.textBaseline = "middle"; for (const ch of L) { const wd = g.measureText(ch).width; if (ch !== "N" && ch !== "A") { g.fillStyle = "#8a3a2a"; g.fillText(ch, x, 0.68 * px); } else { g.fillStyle = "rgba(90,60,40,.18)"; g.fillText(ch, x, 0.68 * px); } x += wd + 0.06 * px; }
      for (const bx of [-8.6, -5.4, 2.4, 5.6]) boarded(g, W / 2 + bx * px, H - 2.5 * px, 2.6 * px, 1.5 * px); pane(g, W / 2 - 2.2 * px, H - 2.5 * px, 2.6 * px, 1.5 * px, teal, [2, 1]); door(g, W / 2 + 0.7 * px, H - 2.2 * px, 1.0 * px, 2.2 * px, teal); word(g, "CLOSED", W / 2 + 1.2 * px, H - 2.6 * px, 0.3 * px, "#a3241c"); streaks(g, 0, 0, W, H, 50, "110,70,40"); } });
    // the roof sign, on its frame: paint where the tubes were
    for (const e of [-3.4, 3.4]) F.box(0.14, 1.0, 0.14, e, 5.3, -1.6, "#5a5148"); F.box(8.2, 1.9, 0.22, 0, 6.6, -1.6, "#d9cdb4");
    for (const sd of [1, -1]) F.face(8.0, 1.7, 0, 5.75, -1.6 + sd * 0.12, sd > 0 ? 0 : Math.PI, (g, W, H, px) => { g.fillStyle = "#d9cdb4"; g.fillRect(0, 0, W, H); g.strokeStyle = teal; g.lineWidth = 0.12 * px; g.strokeRect(0.12 * px, 0.12 * px, W - 0.24 * px, H - 0.24 * px); word(g, "EAT", W * 0.27, H / 2, 1.25 * px, "#8a3a2a", { font: SLAB }); word(g, "with a view", W * 0.68, H / 2, 0.8 * px, "#5a4a3a", { font: SCRIPT, max: W * 0.46 }); streaks(g, 0, 0, W, H, 30, "110,70,40"); });
    F.box(0.6, 1.5, 0.45, -9.5, 0.75, 2.6, "#8c5a3a"); F.cyl(0.24, 0.24, 0.1, -9.5, 1.72, 2.6, "#cfc7b4", 12, Math.PI / 2); F.post(-9.5, 2.6, 0.45); F.done();
    // the sign: half its letters dark
    S.cyl(0.2, 0.26, 10, -14, 5, -24, "#7a6a58", 10); S.post(-14, -24, 0.4); S.box(6.4, 3.2, 0.34, -14, 9.4, -24, "#26323a", 0.5);
    for (const sd of [1, -1]) { const ry = sd > 0 ? 0.5 : 0.5 + Math.PI; S.face(6.2, 3.0, -14 + sd * 0.19 * Math.sin(0.5), 7.9, -24 + sd * 0.19 * Math.cos(0.5), ry, (g, W, H, px) => { g.fillStyle = "#26323a"; g.fillRect(0, 0, W, H); word(g, "Sunset Rim", W / 2, H * 0.32, 1.2 * px, "#c9a98a", { font: SCRIPT, max: W - 20 }); word(g, "MOTEL · CAFE", W / 2, H * 0.72, 0.62 * px, "#9aa8a6", { max: W - 30 }); streaks(g, 0, 0, W, H, 24, "120,70,40"); }); }
    // the rim: a log rail on stone piers, two brass scopes, a bench
    for (let k = -6; k <= 6; k++) { const lx = k * 5.5; S.box(0.8, 1.0, 0.8, lx, 0.5, 26.5, "#b08a6a"); S.box(0.95, 0.12, 0.95, lx, 1.05, 26.5, "#c9a98a"); if (k < 6) S.cyl(0.11, 0.11, 5.5, lx + 2.75, 0.72, 26.5, "#6b4a2e", 7, 0, Math.PI / 2); }
    S.wall(0, 26.5, 34, 0.4, 2);
    for (const lx of [-8, 9]) { S.cyl(0.07, 0.1, 1.2, lx, 0.6, 24.6, "#8a8f8c", 8); S.box(0.24, 0.24, 0.7, lx, 1.34, 24.7, "#b08d3a", 0, -0.18); S.post(lx, 24.6, 0.3); }
    S.box(2.2, 0.08, 0.5, 0, 0.46, 23.6, "#6b4a2e"); for (const e of [-0.95, 0.95]) S.box(0.08, 0.46, 0.5, e, 0.23, 23.6, "#3a3026"); S.post(0, 23.6, 1.0);
    S.board(4.6, 1.3, 20, 0.9, 24.6, 0.3 + Math.PI, (g, W, H, px) => { g.fillStyle = "#5a4632"; g.fillRect(0, 0, W, H); word(g, "COYOTE GORGE", W / 2, H * 0.36, 0.5 * px, "#f1e3b8", { font: SLAB, max: W - 20 }); word(g, "540 FT TO THE RIVER · KEEP BACK FROM THE EDGE", W / 2, H * 0.76, 0.2 * px, "#f1e3b8", { max: W - 20 }); }, null, "#4a3a2a");
    S.done(); }

  // ---- Dry Lake Speedway: boards for the crowd, a flag stand at the line, tyres round the inside of the turns
  { const O = P.oval, S = new Site(T, O.x, O.z, 0), zS = O.r + O.hw + 13, wood = "#8a6a48";
    for (let k = 0; k < 6; k++) { S.box(56, 0.42 * (k + 1), 0.95, 0, 0.21 * (k + 1), zS + k * 0.95, k & 1 ? "#7a5a3c" : wood); S.box(56, 0.06, 0.4, 0, 0.42 * (k + 1) + 0.2, zS + k * 0.95 + 0.1, "#a58a62"); }
    for (let x = -28; x <= 28; x += 8) { S.box(0.2, 5.6, 0.2, x, 2.8, zS + 5.9, "#5a4632"); S.box(0.2, 4.6, 0.2, x, 2.3, zS - 0.4, "#5a4632", 0, 0, 0); } S.box(57, 0.12, 7.4, 0, 5.2, zS + 2.7, "#8c5a3a", 0, 0.12); S.wall(0, zS + 2.8, 28.4, 3.4, 8);
    // the line on the north straight, with a banner over it and a stand for the flagman
    const lx = 20, lz = -O.r, span = O.hw + 2.6; for (const sd of [-1, 1]) { S.cyl(0.14, 0.2, 6.6, lx, 3.3, lz + sd * span, "#5a4632", 8); S.post(lx, lz + sd * span, 0.35); } S.box(0.3, 1.5, span * 2, lx, 6.1, lz, "#3a3026");
    for (const sd of [1, -1]) S.face(span * 2 - 0.6, 1.3, lx + sd * 0.17, 5.45, lz, sd * Math.PI / 2, (g, W, H, px) => { g.fillStyle = "#e9d9a8"; g.fillRect(0, 0, W, H); for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) if ((k + j) & 1) { g.fillStyle = "#1d1a17"; g.fillRect(k * H / 4, j * H / 4, H / 4, H / 4); g.fillRect(W - (k + 1) * H / 4, j * H / 4, H / 4, H / 4); } word(g, "DRY LAKE SPEEDWAY", W / 2, H / 2, 0.7 * px, "#a3241c", { font: SLAB, max: W - 3.6 * H }); });
    S.face(1.6, O.hw * 2, lx, 0.07, lz, 0, (g, W, H) => { const q = W / 4; for (let k = 0; k < 4; k++) for (let j = 0; j < H / q; j++) { g.fillStyle = (k + j) & 1 ? "#1d1a17" : "#efe6cf"; g.fillRect(k * q, j * q, q, q); } }, { tilt: -Math.PI / 2 }).position.y = T.w.height(O.x + lx, O.z + lz) + 0.07;
    S.box(2.2, 0.14, 2.2, lx + 4, 2.6, lz - span - 2.4, wood); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.box(0.14, 2.6, 0.14, lx + 4 + a, 1.3, lz - span - 2.4 + b, "#5a4632"); for (const [a, b, ww, dd] of [[0, -1.05, 2.2, 0.08], [0, 1.05, 2.2, 0.08], [1.05, 0, 0.08, 2.2]]) S.box(ww, 0.9, dd, lx + 4 + a, 3.1, lz - span - 2.4 + b, "#efe6cf"); S.wall(lx + 4, lz - span - 2.4, 1.2, 1.2, 5);
    // tyres half buried round the inside of each turn, painted white and red
    for (const sd of [-1, 1]) for (let k = 0; k <= 26; k++) { const a = -Math.PI / 2 + k * Math.PI / 26, rr = O.r - O.hw - 3.2, tx = sd * (O.a + Math.cos(a) * rr), tz = Math.sin(a) * rr; S.geo(new THREE.TorusGeometry(0.3, 0.13, 5, 10), tx, 0.5, tz, k & 1 ? "#efe6cf" : "#a3241c", sd > 0 ? -a : a, 0, 0); T.solid.push([S.x + tx, S.z + tz, 0.35]); }
    // the way in, and a word about turn three
    S.board(6, 1.6, O.a + 6, 3.4, -O.r - O.hw - 16, 0.5, (g, W, H, px) => { g.fillStyle = "#e9d9a8"; g.fillRect(0, 0, W, H); word(g, "DRY LAKE SPEEDWAY", W / 2, H * 0.34, 0.56 * px, "#a3241c", { font: SLAB, max: W - 20 }); word(g, "RACES SATURDAY NIGHT · RUN WHAT YOU BRUNG", W / 2, H * 0.74, 0.26 * px, "#1d1a17", { max: W - 20 }); streaks(g, 0, 0, W, H, 12); });
    S.board(4.4, 1.4, O.a - 26, 1.0, O.r + O.hw + 5, Math.PI + 0.25, (g, W, H, px) => { g.fillStyle = "#e3a320"; g.fillRect(0, 0, W, H); g.strokeStyle = "#1d1a17"; g.lineWidth = 4; g.strokeRect(5, 5, W - 10, H - 10); word(g, "THE DUSTPAN", W / 2, H * 0.34, 0.5 * px, "#1d1a17", { font: SLAB, max: W - 20 }); word(g, "LOOSE SAND · OFF CAMBER · LIFT EARLY", W / 2, H * 0.74, 0.24 * px, "#1d1a17", { max: W - 20 }); }, null, "#8a8272");
    for (const [px, pz] of [[-O.a - 30, -O.r - 30], [O.a + 30, O.r + 30], [-O.a - 30, O.r + 30]]) { S.cyl(0.14, 0.22, 13, px, 6.5, pz, "#8d9299", 8); S.box(2.4, 1.0, 0.3, px, 13.2, pz, "#e8e4d2", Math.atan2(-px, -pz)); S.post(px, pz, 0.4); }
    S.done(); }

  // ---- cars left about town: at the kerb, by the pumps, outside the cabins, three behind the sheriff's wire
  { const names = ["saloon", "pickup", "suv"], geos = names.map(k => cityCar(k, false)), mat = T._mat(carPaint(0)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const cars = [[0, -176, 5.7, 90, "#8a2f24"], [1, -96, -5.7, -90, "#3f6a5a"], [0, 56, 5.7, 90, "#d8cdb2"], [1, 112, -22.5, 170, "#2f4f6a"], [0, 92, -22.6, 185, "#7a6a3a"], [1, 150, 36, 30, "#a8742a"], [0, 106, 42, -40, "#5a6a78"], [1, -66, 5.7, 90, "#6a3a2a"], [0, 214, -5.7, -90, "#3a4a3a"],
      [0, 47, -48, 0, "#8a8f8c"], [1, 54, -74, 90, "#7a2a26"], [2, 22, -82, 75, "#4a5a3a"], [1, -214, 40, 200, "#4f5a3a"]];
    names.forEach((nm, k) => { const mine = cars.filter(c => c[0] === k); if (!mine.length) return; const im = new THREE.InstancedMesh(geos[k], mat, mine.length); im.castShadow = true;
      mine.forEach((c, i) => { const hd = c[3] * Math.PI / 180; M.compose(new THREE.Vector3(c[1], T.w.height(c[1], c[2]), c[2]), q.setFromAxisAngle(up, -hd), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, col.set(c[4])); T.boxes.push([c[1], c[2], 1.0, 2.5, 7, Math.cos(-hd), Math.sin(-hd), T.w.height(c[1], c[2]) + 2.2]); });
      im.instanceColor.needsUpdate = true; T.group.add(im); }); }

  // ---- lamps that come on at night (js/town.js switches them): the diner's canopy, the court of cabins, the crossroads, the square, the speedway
  // What the lamps and the neon throw at night, without a light apiece: a halo round each globe and a pool of its
  // colour on the ground under it. Two draws for the whole town, and only after dark.
  { const G2 = T.glows; for (const [x, z, r, g, b, rad] of [[G.diner.x, N + 6, 0.3, 0.85, 1, 15], [G.motel.x - 14, So - 3, 1, 0.55, 0.2, 12], [G.theater.x, N + 5, 1, 0.42, 0.2, 11], [G.tire.x, N + 5, 1, 0.3, 0.2, 9], [G.curios.x, So - 5, 1, 0.75, 0.2, 9], [G.trading.x, So - 5, 0.3, 1, 0.75, 9]]) G2.push([x, T.w.height(x, z), z, r, g, b, rad, true]);
    const cv = document.createElement("canvas"); cv.width = cv.height = 64; const c2 = cv.getContext("2d"), gr = c2.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.42)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c2.fillStyle = gr; c2.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv), pos = [], col = [], uv = [], idx = [], hp = [], hc = [];
    for (const [x, y, z, r, g, b, rad, flat] of G2) { const gy = (flat ? y : T.w.height(x, z)) + 0.16, v0 = pos.length / 3, k = flat ? 0.5 : 0.34;
      pos.push(x - rad, gy, z - rad, x + rad, gy, z - rad, x + rad, gy, z + rad, x - rad, gy, z + rad); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) col.push(r * k, g * k, b * k); idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
      if (!flat) { hp.push(x, y, z); hc.push(r, g, b); } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); pg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx);
    const pools = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); pools.renderOrder = 3;
    const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute("color", new THREE.Float32BufferAttribute(hc, 3));
    const halos = new THREE.Points(hg, new THREE.PointsMaterial({ map: tex, vertexColors: true, size: 3.4, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    // the globes themselves are unlit, so they are as bright at midnight as at noon
    const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1cc }), hp.length / 3), M4 = new THREE.Matrix4(); for (let i = 0; i < hp.length; i += 3) globes.setMatrixAt(i / 3, M4.makeTranslation(hp[i], hp[i + 1], hp[i + 2])); globes.frustumCulled = false; T.group.add(globes);
    for (const m of [pools, halos]) { m.visible = false; m.frustumCulled = false; T.group.add(m); T.lampsOn.push(m); } }
  for (const [x, y, z, col, pw, far] of [[G.diner.x, 4, N - 5, 0xcfffff, 60, 34], [G.motel.x, 6, So + 16, 0xffd9a0, 70, 46], [0, 7, 0, 0xffc060, 40, 40], [G.court.x, 6, 26, 0xffe2b0, 40, 36], [P.oval.x, 14, P.oval.z, 0xfff0d0, 700, 320], [G.lodge.x, 5, G.lodge.z, 0xffd9a0, 30, 40]]) { const l = new THREE.PointLight(col, pw, far, 1.7); l.position.set(x, T.w.height(x, z) + y, z); l.visible = false; T.group.add(l); T.lampsOn.push(l); }
}
