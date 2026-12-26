// A hill climb road on race day (Pikes Peak, trail k7): what the organisers put out and who turns up.
// Where things stand comes from meta.paved.raceday (tools/rig-hero/pikes-peak.py says what is the map's, what is the
// organisers' and what is a rule); how they look is here.
//   the start line   a truss arch with the banner, the painted line, the timing beams, the starter with the green flag
//   the pits         canopies down both sides of the road below the line, cars and crews under them, a big screen that
//                    shows the climb, a row of toilets
//   spectator areas  the organisers' own list: crowd fences both sides, people behind them (stood, sat, a few
//                    canopies), cars in the car parks the map has
//   round the course hay bales on the outside of the tight bends, a marshal with a yellow flag and two cones at every
//                    reference point, the mile markers the map has, steel guard rail where the bake put a barrier
//   the summit       the finish arch and the chequered line, the summit house, finished cars in the car park, the cog
//                    railway's track and its train
// Everything is built a stretch at a time once the close-up ground under it has loaded, so that it stands on the
// ground the rig drives on and not on the coarse ground seen from far off.
import * as THREE from "../vendor/three.module.min.js";
import { cityCar, carPaint } from "./city-cars.js";

const CHUNK = 100;                  // metres of road built at a time
const REACH = 620;                  // a stretch is built when the rig is this near (m)
const PEOPLE = 16;                  // pictures of people in the sheet
const BALE_R = 38;                  // bends tighter than this radius (m) get hay bales round the outside
const TENT = [[0.93, 0.93, 0.9], [0.75, 0.1, 0.08], [0.1, 0.25, 0.62], [0.07, 0.07, 0.08], [0.93, 0.72, 0.1], [0.1, 0.45, 0.22], [0.9, 0.42, 0.08], [0.93, 0.93, 0.9]];
const PARKED = [[0.92, 0.92, 0.9], [0.62, 0.64, 0.66], [0.3, 0.31, 0.33], [0.04, 0.04, 0.045], [0.08, 0.14, 0.3], [0.5, 0.06, 0.06], [0.75, 0.76, 0.78], [0.2, 0.27, 0.22], [0.92, 0.92, 0.9], [0.45, 0.42, 0.36]];      // what a car park looks like
const PAINT = [[0.8, 0.06, 0.05], [0.05, 0.2, 0.7], [0.95, 0.95, 0.93], [0.03, 0.03, 0.035], [0.95, 0.6, 0.05], [0.1, 0.5, 0.2], [0.45, 0.47, 0.5], [0.9, 0.85, 0.1], [0.3, 0.05, 0.4], [0.75, 0.76, 0.78]];

function rng(seed) { seed = (seed % 2147483646) + 1; return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function tex(w, h, draw, opt = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), rng(opt.seed || 23));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (opt.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// One person, about 178 units tall in a 96 x 192 cell with their feet on the bottom edge, drawn at twice that size
// (192 x 384 px). Limbs and body are rounded with a light side and a shaded side, so nobody is a flat cut-out.
// kind: "stand", "cheer" (both arms up), "wave" (one arm up), "photo" (a camera to the face), "sit" (a camp chair),
// or a flag colour for an official: "yellow" (marshal), "green" (the starter), "chequer" (the finish).
function person(x, ox, R, kind) {
  const pick = a => a[Math.floor(R() * a.length)];
  const skin = pick(["#f0c9a4", "#dcaa80", "#a8703f", "#f4d6bc", "#7a4f2c", "#e6b88e"]);
  const official = kind === "yellow" || kind === "green" || kind === "chequer";
  const top = official ? "#f2791c" : pick(["#b8322a", "#2c5fa8", "#e8e6df", "#d9a233", "#2e7d4f", "#23262d", "#7a3fa0", "#3aa0b8", "#c2552d", "#5d6b7a", "#8a1f3c", "#d7d24a"]);
  const leg = official ? "#2a2d33" : pick(["#2f4468", "#3a3d45", "#6f6552", "#1f2228", "#4a5a78", "#7d7361"]);
  const c = document.createElement("canvas"); c.width = 192; c.height = 384; const g = c.getContext("2d"), cx = 48; g.scale(2, 2);
  const rr = (x0, y0, w, h, r) => { g.beginPath(); g.roundRect(x0, y0, w, h, r); g.fill(); };
  const limb = (x0, y0, x1, y1, w, col) => {
    const ln = (dx, lw, st) => { g.strokeStyle = st; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); g.moveTo(x0 + dx, y0); g.lineTo(x1 + dx, y1); g.stroke(); };
    ln(0, w + 1.2, "rgba(0,0,0,.28)"); ln(0, w, col);      // a dark rim where it turns away, then the limb
    if (w > 5) { ln(w * 0.27, w * 0.4, "rgba(0,0,0,.2)"); ln(-w * 0.2, w * 0.34, "rgba(255,255,255,.16)"); }      // round: shade down one side, light down the other
  };
  const sit = kind === "sit", base = sit ? 44 : 0;      // a sitter's head is this much lower
  if (sit) {      // the camp chair: back, seat, legs
    g.fillStyle = pick(["#27408b", "#7a1f1f", "#1f5a3a", "#33363d"]); rr(cx - 21, 78, 42, 52, 4); rr(cx - 23, 122, 46, 9, 3);
    limb(cx - 20, 130, cx - 24, 187, 3, "#9aa0a6"); limb(cx + 20, 130, cx + 24, 187, 3, "#9aa0a6"); limb(cx - 20, 187, cx + 20, 132, 2, "#80868c"); limb(cx + 20, 187, cx - 20, 132, 2, "#80868c");
  }
  // legs and shoes
  if (sit) { limb(cx - 9, 126, cx - 11, 150, 13, leg); limb(cx + 9, 126, cx + 11, 150, 13, leg); limb(cx - 11, 150, cx - 12, 180, 11, leg); limb(cx + 11, 150, cx + 12, 180, 11, leg); }
  else { limb(cx - 8, 100, cx - 10, 178, 14, leg); limb(cx + 8, 100, cx + 10, 178, 14, leg); }
  g.fillStyle = pick(["#1c1b1a", "#3a2a1c", "#e4e2dc", "#2b3a55"]); rr(cx - 19, 180, 15, 8, 3); rr(cx + 4, 180, 15, 8, 3); g.fillStyle = "#101010"; g.fillRect(cx - 19, 186.5, 15, 2.5); g.fillRect(cx + 4, 186.5, 15, 2.5);
  if (!sit) { g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(cx - 1.2, 104, 2.4, 74); }      // the gap between the legs
  // arms behind the body, then the body, then arms in front of it
  const sh = 44 + base, armW = 10;
  const up = kind === "cheer" ? [1, 1] : kind === "wave" ? [0, 1] : official ? [0, 1] : [0, 0];
  for (const sd of [-1, 1]) {
    const raised = up[sd < 0 ? 0 : 1];
    if (raised && !official) { limb(cx + sd * 20, sh, cx + sd * 30, sh - 22, armW, top); limb(cx + sd * 30, sh - 22, cx + sd * 27, sh - 44, armW - 1, top); g.fillStyle = skin; g.beginPath(); g.arc(cx + sd * 27, sh - 48, 5.5, 0, 7); g.fill(); }
    else if (raised) { limb(cx + sd * 20, sh, cx + sd * 34, sh + 6, armW, top); g.fillStyle = skin; g.beginPath(); g.arc(cx + sd * 38, sh + 6, 5.5, 0, 7); g.fill(); }
    else if (kind === "photo") { limb(cx + sd * 20, sh, cx + sd * 22, sh + 22, armW, top); limb(cx + sd * 22, sh + 22, cx + sd * 8, sh - 12 + (sit ? 6 : 0), armW - 1, top); }
    else { limb(cx + sd * 21, sh, cx + sd * 24, sh + 30, armW, top); limb(cx + sd * 24, sh + 30, cx + sd * 23, sh + 54, armW - 1, top); g.fillStyle = skin; g.beginPath(); g.arc(cx + sd * 23, sh + 58, 5.5, 0, 7); g.fill(); }
  }
  g.fillStyle = top; g.beginPath(); g.moveTo(cx - 21, sh - 4); g.quadraticCurveTo(cx, sh - 12, cx + 21, sh - 4); g.lineTo(cx + 17, sh + (sit ? 46 : 60)); g.lineTo(cx - 17, sh + (sit ? 46 : 60)); g.closePath(); g.fill();
  { // the body is round too: light on the chest, shade down its right and under the arms, a hem, and a collar open at the neck
    g.save(); g.clip(); const hem = sh + (sit ? 46 : 60);
    const gr = g.createLinearGradient(cx - 21, 0, cx + 21, 0); gr.addColorStop(0, "rgba(0,0,0,.22)"); gr.addColorStop(0.2, "rgba(255,255,255,.1)"); gr.addColorStop(0.45, "rgba(255,255,255,.04)"); gr.addColorStop(0.8, "rgba(0,0,0,.2)"); gr.addColorStop(1, "rgba(0,0,0,.4)"); g.fillStyle = gr; g.fillRect(cx - 24, sh - 14, 48, 80);
    const gv = g.createLinearGradient(0, sh - 10, 0, hem); gv.addColorStop(0, "rgba(255,255,255,.1)"); gv.addColorStop(0.5, "rgba(0,0,0,0)"); gv.addColorStop(1, "rgba(0,0,0,.22)"); g.fillStyle = gv; g.fillRect(cx - 24, sh - 14, 48, 80);
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(cx - 20, hem - 3, 40, 3);
    if (!official) { g.fillStyle = skin; g.beginPath(); g.moveTo(cx - 5, sh - 10); g.lineTo(cx, sh - 1); g.lineTo(cx + 5, sh - 10); g.closePath(); g.fill(); g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - 7, sh - 9); g.lineTo(cx, sh); g.lineTo(cx + 7, sh - 9); g.stroke(); }
    g.restore(); }
  if (official) { g.fillStyle = "#e9e23a"; g.fillRect(cx - 18, sh + 22, 36, 6); g.fillRect(cx - 12, sh - 4, 5, 50); g.fillRect(cx + 7, sh - 4, 5, 50); }      // the vest's bright stripes
  else if (R() < 0.4) { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(cx - 1.5, sh - 2, 3, 58); }                                                                // a zip
  // head: neck, face, then a beanie, a cap or hair, and sunglasses on most
  g.fillStyle = skin; g.fillRect(cx - 5, sh - 14, 10, 10); g.beginPath(); g.ellipse(cx, sh - 23, 10.5, 12, 0, 0, 7); g.fill();
  { const gh = g.createRadialGradient(cx - 3, sh - 26, 2, cx, sh - 23, 13); gh.addColorStop(0, "rgba(255,255,255,.14)"); gh.addColorStop(0.6, "rgba(0,0,0,0)"); gh.addColorStop(1, "rgba(0,0,0,.3)"); g.fillStyle = gh; g.beginPath(); g.ellipse(cx, sh - 23, 10.5, 12, 0, 0, 7); g.fill();
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(cx - 5, sh - 13, 10, 3);                                             // the chin's shadow on the neck
    g.fillStyle = "rgba(90,40,30,.5)"; g.fillRect(cx - 3, sh - 16.5, 6, 1.4); g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(cx - 0.8, sh - 22, 1.6, 4); }      // a mouth, the nose's shade
  const hat = R(), hatC = pick(["#23262d", "#b8322a", "#2c5fa8", "#e8e6df", "#d9a233", "#3a3d45"]), hair = pick(["#2a1c12", "#5a3a1e", "#b98a4a", "#111", "#8a8a88", "#3b2a1a"]);
  if (official || hat < 0.36) { g.fillStyle = official ? "#f2791c" : hatC; g.beginPath(); g.ellipse(cx, sh - 28, 11.5, 9.5, 0, Math.PI, 0); g.fill(); g.fillRect(cx - 11.5, sh - 29, 23, 4); g.fillRect(cx - 3, sh - 29, 17, 3); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(cx - 10, sh - 25.5, 21, 2.5); }      // a cap, its peak and the shade under it
  else if (hat < 0.62) { g.fillStyle = hatC; g.beginPath(); g.ellipse(cx, sh - 27, 11.5, 11, 0, Math.PI, 0); g.fill(); g.fillRect(cx - 11.5, sh - 29, 23, 5); g.beginPath(); g.arc(cx, sh - 39, 3.5, 0, 7); g.fill(); }                   // a beanie with a bobble
  else { g.fillStyle = hair; g.beginPath(); g.ellipse(cx, sh - 28, 11.5, 10, 0, Math.PI, 0); g.fill(); const long = R(); if (long < 0.5) { g.fillRect(cx - 11.5, sh - 29, 4, 16); g.fillRect(cx + 7.5, sh - 29, 4, 16); } if (long < 0.22) { g.beginPath(); g.roundRect(cx - 13, sh - 30, 5.5, 30, 2.5); g.roundRect(cx + 7.5, sh - 30, 5.5, 30, 2.5); g.fill(); } }
  if (kind === "photo") { g.fillStyle = "#17181b"; rr(cx - 11, sh - 28, 22, 13, 2); g.fillStyle = "#3d4148"; g.beginPath(); g.arc(cx, sh - 21, 5, 0, 7); g.fill(); g.fillStyle = skin; g.beginPath(); g.arc(cx - 9, sh - 14, 5, 0, 7); g.arc(cx + 9, sh - 14, 5, 0, 7); g.fill(); }
  else if (R() < 0.7) { g.fillStyle = "#15171a"; rr(cx - 9, sh - 26, 18, 5, 2); }
  // light from the left: the right of every figure is in its own shade
  g.globalCompositeOperation = "source-atop"; const sdw = g.createLinearGradient(cx - 24, 0, cx + 24, 0); sdw.addColorStop(0, "rgba(255,255,255,.1)"); sdw.addColorStop(0.55, "rgba(0,0,0,0)"); sdw.addColorStop(1, "rgba(0,0,0,.3)"); g.fillStyle = sdw; g.fillRect(0, 0, 96, 192);
  { const dn = g.createLinearGradient(0, 100, 0, 190); dn.addColorStop(0, "rgba(0,0,0,0)"); dn.addColorStop(1, "rgba(0,0,0,.2)"); g.fillStyle = dn; g.fillRect(0, 100, 96, 92); }      // and darker toward the ground
  g.globalCompositeOperation = "source-over";
  if (official) {      // the flag on its stick, held out
    const hx = cx + 38, hy = sh + 6; limb(hx, hy + 8, hx + 4, hy - 46, 2.5, "#d8d2c4");
    if (kind === "chequer") { for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#111" : "#f4f4f0"; g.fillRect(hx - 30 + i * 7, hy - 46 + j * 6, 7, 6); } }
    else { g.fillStyle = kind === "green" ? "#1f9d3f" : "#f2d21c"; g.beginPath(); g.moveTo(hx + 4, hy - 46); g.lineTo(hx - 28, hy - 42); g.lineTo(hx - 26, hy - 22); g.lineTo(hx + 3, hy - 24); g.closePath(); g.fill(); }
  }
  x.drawImage(c, ox * 2, 0);
}

// Flat-shaded pieces gathered into one mesh: boxes, panels and roofs, each corner with its colour and its place in a picture.
class Buf {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.idx = []; }
  quad(a, b, c, d, col = [1, 1, 1], u = [0, 0, 1, 0, 1, 1, 0, 1]) { const v = this.pos.length / 3; this.pos.push(...a, ...b, ...c, ...d); this.uv.push(...u); for (let i = 0; i < 4; i++) this.col.push(col[0], col[1], col[2]); this.idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  tri(a, b, c, col) { const v = this.pos.length / 3; this.pos.push(...a, ...b, ...c); this.uv.push(0, 0, 1, 0, 0.5, 1); for (let i = 0; i < 3; i++) this.col.push(col[0], col[1], col[2]); this.idx.push(v, v + 1, v + 2); }
  // a box: centre of its foot, its long axis (ax, az) on the ground, length, width, height; `ur`, `vr` repeat a picture along and up it
  box(cx, y0, cz, ax, az, L, W, H, col, ur = 1, vr = 1, top = col) {
    const bx = -az, bz = ax, hl = L / 2, hw = W / 2, P = (i, j, y) => [cx + ax * hl * i + bx * hw * j, y, cz + az * hl * i + bz * hw * j], y1 = y0 + H;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4], u = k % 2 ? ur * W / L : ur; this.quad(P(p[0], p[1], y0), P(q[0], q[1], y0), P(q[0], q[1], y1), P(p[0], p[1], y1), col, [0, 0, u, 0, u, vr, 0, vr]); }
    this.quad(P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1), top, [0, 0, ur, 0, ur, vr * W / Math.max(H, 0.01), 0, vr * W / Math.max(H, 0.01)]);
  }
  // an upright drum (a tyre on its side): the tread, and a top with a paler middle (the wheel)
  cyl(x, y0, z, r, h, col, hub = col) {
    const n = 10, y1 = y0 + h; for (let k = 0; k < n; k++) { const a0 = k / n * 6.2832, a1 = (k + 1) / n * 6.2832, p = [x + Math.cos(a0) * r, z + Math.sin(a0) * r], q = [x + Math.cos(a1) * r, z + Math.sin(a1) * r];
      this.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], col); this.tri([x, y1, z], [x + Math.cos(a0) * r * 0.55, y1, z + Math.sin(a0) * r * 0.55], [x + Math.cos(a1) * r * 0.55, y1, z + Math.sin(a1) * r * 0.55], hub);
      this.quad([x + Math.cos(a0) * r * 0.55, y1, z + Math.sin(a0) * r * 0.55], [p[0], y1, p[1]], [q[0], y1, q[1]], [x + Math.cos(a1) * r * 0.55, y1, z + Math.sin(a1) * r * 0.55], col); }
  }
  mesh(mat, shadow = true) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; return m;
  }
}

export class RaceDay {
  constructor(scene, world, quality) {
    this.world = world; this.low = quality === "low"; const P = this.P = world.meta.paved, D = this.D = P.raceday;
    this.group = new THREE.Group(); scene.add(this.group); this.sites = []; this.t = 0; this.geos = []; this.texs = [];
    const T = (...a) => { const t = tex(...a); this.texs.push(t); return t; };
    // --- pictures
    const people = T(192 * PEOPLE, 384, (x, R) => { const kinds = ["stand", "stand", "cheer", "wave", "photo", "stand", "cheer", "stand", "wave", "stand", "photo", "sit", "sit", "yellow", "green", "chequer"]; kinds.forEach((k, i) => person(x, i * 96, R, k)); }, { seed: 91 });
    const straw = T(128, 64, (x, R) => {
      x.fillStyle = "#c9a653"; x.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 900; i++) { const v = R(); x.strokeStyle = v < 0.5 ? "rgba(236,208,128,.55)" : "rgba(120,92,36,.45)"; x.lineWidth = 1; const px = R() * 128, py = R() * 64; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 5 + R() * 9, py + (R() - 0.5) * 3); x.stroke(); }
      x.fillStyle = "rgba(70,52,20,.55)"; x.fillRect(38, 0, 2, 64); x.fillRect(88, 0, 2, 64); x.fillStyle = "rgba(60,44,16,.25)"; x.fillRect(0, 56, 128, 8);
    }, { repeat: true });
    const fence = T(128, 64, x => {      // a crowd barrier: a steel frame, upright bars, two feet
      x.clearRect(0, 0, 128, 64); x.fillStyle = "#b9bec4"; x.fillRect(3, 6, 122, 4); x.fillRect(3, 48, 122, 4); x.fillRect(3, 6, 4, 54); x.fillRect(121, 6, 4, 54);
      for (let i = 14; i < 120; i += 9) x.fillRect(i, 9, 2.2, 40); x.fillStyle = "#8a9096"; x.fillRect(0, 59, 14, 5); x.fillRect(114, 59, 14, 5); x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(3, 6, 122, 1);
    }, { repeat: true });
    const truss = T(64, 64, x => {      // one bay of box truss: chords top and bottom, a post, two diagonals
      x.clearRect(0, 0, 64, 64); x.strokeStyle = "#c9ced3"; x.lineWidth = 7; x.strokeRect(3.5, 3.5, 57, 57); x.lineWidth = 4.5; x.beginPath(); x.moveTo(5, 5); x.lineTo(59, 59); x.moveTo(59, 5); x.lineTo(5, 59); x.stroke();
      x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(1, 2); x.lineTo(63, 2); x.stroke();
    }, { repeat: true });
    this.mats = {
      solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.2, side: THREE.DoubleSide }),
      straw: new THREE.MeshStandardMaterial({ map: straw, roughness: 1, vertexColors: true }),
      fence: new THREE.MeshStandardMaterial({ map: fence, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6, vertexColors: true }),
      truss: new THREE.MeshStandardMaterial({ map: truss, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.7, vertexColors: true }),
      car: carPaint(0),
      pad: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      people: new THREE.MeshLambertMaterial({ map: people, alphaTest: 0.5 }),
    };
    // people are flat pictures stood on end that turn to face the camera (round the upright only); each takes one of the
    // pictures in the sheet (`cell`), and is lit as if it faced the sky, so a crowd is evenly lit from any side
    this.mats.people.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float cell;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x + cell) / " + PEOPLE.toFixed(1) + ", uv.y);")
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
        .replace("#include <project_vertex>", "vec4 wc = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);\nvec3 tc = cameraPosition - wc.xyz; tc.y = 0.0; tc = normalize(tc + vec3(1e-5, 0.0, 0.0));\nfloat sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);\nvec4 mvPosition = viewMatrix * vec4(wc.xyz + vec3(tc.z, 0.0, -tc.x) * position.x * sx + vec3(0.0, position.y * sy, 0.0), 1.0);\ngl_Position = projectionMatrix * mvPosition;");
    };
    this.pGeo = new THREE.PlaneGeometry(0.96, 1.92).translate(0, 0.96, 0); this.geos.push(this.pGeo);
    this.cars = ["saloon", "suv", "pickup"].map(k => cityCar(k, this.low)); this.geos.push(...this.cars);
    // --- the road's own figures
    const n = world.px.length, st = world.meta.pathStep, hw = this.hw = P.width / 2;
    this.kap = new Float32Array(n);      // how hard the road bends at each path point (1/m), positive toward the driver's right
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 5), b = Math.min(n - 1, i + 5), m = Math.min(n - 1, Math.max(0, i)), ax = world.px[m] - world.px[a], az = world.pz[m] - world.pz[a], bx = world.px[b] - world.px[m], bz = world.pz[b] - world.pz[m];
      const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; this.kap[i] = Math.asin(Math.max(-1, Math.min(1, (ax * bz - az * bx) / (la * lb)))) / ((la + lb) / 2); }
    this.start = P.start || 0; this.finish = P.finish || world.length - 8;
    // --- what to build, a stretch at a time
    for (let a = 0; a < world.length; a += CHUNK) { const o = world.pathAt(Math.min(world.length, a + CHUNK / 2), {}); this.sites.push({ x: o.x, z: o.z, r: 90, build: () => this._stretch(a, Math.min(world.length, a + CHUNK)) }); }
    { const o = world.pathAt(this.start, {}); this.sites.push({ x: o.x, z: o.z, r: 40, build: () => this._startLine() }); }
    { const o = world.pathAt(this.finish, {}); this.sites.push({ x: o.x, z: o.z, r: 40, build: () => this._finishLine() }); }
    for (const it of P.side || []) { let cx = 0, cz = 0; for (const q of it.p) { cx += q[0]; cz += q[1]; } cx /= it.p.length; cz /= it.p.length; this.sites.push({ x: cx, z: cz, r: 30, build: () => this._house(it, cx, cz) }); }
    (D.lots || []).forEach((p, k) => { let cx = 0, cz = 0; for (const q of p) { cx += q[0]; cz += q[1]; } cx /= p.length; cz /= p.length; this.sites.push({ x: cx, z: cz, r: 40, build: () => this._lot(p, k) }); });
    { let h = null; for (const it of P.side || []) { let cx = 0, cz = 0; for (const q of it.p) { cx += q[0]; cz += q[1]; } cx /= it.p.length; cz /= it.p.length; const e = world.pathAt(world.length - 2, {}), d = Math.hypot(cx - e.x, cz - e.z); if (d < 250 && (!h || it.p.length > h.it.p.length)) h = { it, cx, cz }; }
      if (h) { const e = world.pathAt(world.length - 2, {}); this.sites.push({ x: (e.x + h.cx) / 2, z: (e.z + h.cz) / 2, r: 80, build: () => this._summit(h) }); } }
    this._cogSites();
  }

  // --- helpers
  _roadY(s) { const P = this.P, st = this.world.meta.pathStep, f = Math.max(0, Math.min(P.y.length - 1.001, s / st)), i = Math.floor(f); return (P.y[i] + (P.y[i + 1] - P.y[i]) * (f - i)) / 100; }
  // a point `d` metres to the right of the road's middle at `s` (left if negative): x, z, the road's direction, the ground's height
  _at(s, d, o = {}) { const w = this.world; w.pathAt(s, o); o.x += -o.hz * d; o.z += o.hx * d; o.y = w.height(o.x, o.z); return o; }
  // is this spot clear of every leg of the road (a hairpin's other leg is close by)?
  _clear(x, z, more = 2.5) { const w = this.world; w.nearestOnPath(x, z); return w.nd > this.hw + more; }
  _slope(x, z) { const w = this.world, e = 1.5; return Math.hypot(w.height(x + e, z) - w.height(x - e, z), w.height(x, z + e) - w.height(x, z - e)) / (2 * e); }
  _add(m) { if (m) { this.group.add(m); this.geos.push(m.geometry); } return m; }
  _people(list) {      // list: [x, y, z, cell, scale]
    if (!list.length) return;
    const g = this.pGeo.clone(); g.setAttribute("cell", new THREE.InstancedBufferAttribute(Float32Array.from(list, p => p[3]), 1));
    const im = new THREE.InstancedMesh(g, this.mats.people, list.length), M = new THREE.Matrix4(), C = new THREE.Color();
    list.forEach((p, i) => { M.makeScale(p[4], p[4], p[4]).setPosition(p[0], p[1] - 0.03, p[2]); im.setMatrixAt(i, M); const v = 0.86 + ((i * 7919) % 100) / 400; im.setColorAt(i, C.setRGB(v, v, v)); });
    im.computeBoundingSphere(); im.boundingSphere.radius += 2.5; im.castShadow = false; this.group.add(im); this.geos.push(g);
  }
  _cars(list) {      // list: [x, z, yaw, kind, paint]; each car sits on the ground under it, leant the way the ground leans
    const w = this.world;
    for (let k = 0; k < 3; k++) { const l = list.filter(c => c[3] === k); if (!l.length) continue;
      const im = new THREE.InstancedMesh(this.cars[k], this.mats.car, l.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
      l.forEach((c, i) => { const x = c[0], z = c[1], e = 1.3; N.set(w.height(x - e, z) - w.height(x + e, z), 2 * e, w.height(x, z - e) - w.height(x, z + e)).normalize(); T.setFromUnitVectors(up, N); Q.setFromAxisAngle(up, c[2]).premultiply(T);
        const y = (w.height(x - e, z) + w.height(x + e, z) + w.height(x, z - e) + w.height(x, z + e)) / 4; M.compose(V.set(x, y + 0.02, z), Q, S); im.setMatrixAt(i, M); const p = (c[5] ? PARKED : PAINT)[c[4] % PAINT.length]; im.setColorAt(i, C.setRGB(p[0], p[1], p[2])); });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im); }
  }
  // a pop-up canopy: four legs, a peaked roof with a valance, stood level on its highest corner's ground
  _canopy(B, x, z, ax, az, L, W, col) {
    const w = this.world, bx = -az, bz = ax, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => [x + ax * L / 2 * q[0] + bx * W / 2 * q[1], z + az * L / 2 * q[0] + bz * W / 2 * q[1]]);
    let y = -1e9; for (const q of c) y = Math.max(y, w.height(q[0], q[1]));
    for (const q of c) B.box(q[0], y - 1.6, q[1], ax, az, 0.06, 0.06, 3.7, [0.8, 0.82, 0.84]);
    const e = y + 2.1, p = [x, e + 0.85, z], dk = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
    for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; B.tri([a[0], e, a[1]], [b[0], e, b[1]], p, k % 2 ? dk : col); B.quad([a[0], e - 0.24, a[1]], [b[0], e - 0.24, b[1]], [b[0], e, b[1]], [a[0], e, a[1]], k % 2 ? col : dk); }
    return y;
  }
  // a truss arch over the road at `s` with a banner hung in it
  _arch(s, top, sub, colour, chequered) {
    const w = this.world, o = w.pathAt(s, {}), half = this.hw + 2.4, y = this._roadY(s), H = 6.4, B = new Buf(), nx = -o.hz, nz = o.hx;
    for (const sd of [-1, 1]) { const x = o.x + nx * half * sd, z = o.z + nz * half * sd, g = Math.min(y, w.height(x, z)); B.box(x, g - 0.6, z, o.hx, o.hz, 0.62, 0.62, y + H - g + 0.6, [1, 1, 1], 1, Math.round((y + H - g + 0.6) / 0.62)); }
    B.box(o.x, y + H - 0.62, o.z, nx, nz, half * 2 + 0.62, 0.62, 0.62, [1, 1, 1], Math.round((half * 2 + 0.62) / 0.62), 1);
    this._add(B.mesh(this.mats.truss));
    const t = tex(1024, 160, x => {
      x.fillStyle = colour; x.fillRect(0, 0, 1024, 160);
      if (chequered) for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? "#101012" : "#f3f3ef"; x.fillRect(i * 20, j * 20, 20, 20); x.fillRect(864 + i * 20, j * 20, 20, 20); }
      x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 86px system-ui, sans-serif"; x.fillText(top, 512, 62); x.font = "700 40px system-ui, sans-serif"; x.fillStyle = "#ffd98a"; x.fillText(sub, 512, 128);
    }); this.texs.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 0.7, 1.45), new THREE.MeshBasicMaterial({ map: t })); this.geos.push(m.geometry); (this.banners || (this.banners = [])).push(m.material);
    for (const back of [0, 1]) { const b = back ? m.clone() : m; b.position.set(o.x - o.hx * 0.02 * (back ? -1 : 1), y + H - 1.42, o.z - o.hz * 0.02 * (back ? -1 : 1)); b.rotation.y = Math.atan2(-o.hx, -o.hz) + back * Math.PI; this.group.add(b); }      // it reads the right way round from both sides
    return o;
  }
  // a band painted across the road at `s`
  _line(s, draw) {
    const o = this.world.pathAt(s, {}), t = tex(256, 32, draw); this.texs.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(this.hw * 2, 0.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
    m.position.set(o.x, this._roadY(s) + 0.085, o.z); m.rotation.y = Math.atan2(o.hx, o.hz); m.receiveShadow = true; this.group.add(m); this.geos.push(m.geometry); (this.banners || (this.banners = [])).push(m.material);
  }

  // --- the start: arch, painted line, timing beams, the starter, and the big screen beside the pits
  _startLine() {
    const w = this.world, s = this.start, hw = this.hw, B = new Buf();
    this._arch(s + 3, "PIKES PEAK HILL CLIMB", "START  ·  9,390 FT  ·  12.42 MILES  ·  156 TURNS", "#12357a", false);
    this._line(s, x => { x.fillStyle = "#f2f2ee"; x.fillRect(0, 0, 256, 32); });
    for (const sd of [-1, 1]) { const p = this._at(s, sd * (hw + 0.7)); B.box(p.x, p.y, p.z, p.hx, p.hz, 0.05, 0.05, 0.7, [0.1, 0.1, 0.11]); B.box(p.x, p.y + 0.7, p.z, p.hx, p.hz, 0.16, 0.12, 0.14, [0.85, 0.7, 0.1]); }
    const st = this._at(s + 1.5, hw + 1.3); this._people([[st.x, st.y, st.z, 14, 1.02]]);
    // the big screen, 34 m back from the line on the left: a frame on two truss legs, showing the climb
    const q = this._at(s - 34, -(hw + 7.5)), ax = q.hx, az = q.hz, y = Math.max(q.y, w.height(q.x + ax * 2.6, q.z + az * 2.6), w.height(q.x - ax * 2.6, q.z - az * 2.6));
    for (const e of [-1, 1]) B.box(q.x + ax * 2.9 * e, y - 1.5, q.z + az * 2.9 * e, ax, az, 0.4, 0.4, 6.6, [0.2, 0.21, 0.23]);
    B.box(q.x, y + 2.0, q.z, ax, az, 6.4, 0.35, 3.5, [0.06, 0.06, 0.07]);
    this._add(B.mesh(this.mats.solid));
    const P = this.P, t = tex(1024, 512, x => {
      x.fillStyle = "#081018"; x.fillRect(0, 0, 1024, 512); x.fillStyle = "#e23b2e"; x.fillRect(28, 26, 96, 44); x.fillStyle = "#fff"; x.font = "800 30px system-ui, sans-serif"; x.textBaseline = "middle"; x.fillText("LIVE", 42, 49);
      x.font = "800 40px system-ui, sans-serif"; x.fillText("THE CLIMB", 146, 49); x.font = "600 26px system-ui, sans-serif"; x.fillStyle = "#ffd98a"; x.textAlign = "right"; x.fillText("START 9,390 FT   ·   SUMMIT 14,115 FT", 996, 49); x.textAlign = "left";
      // the course's own profile, from its heights, with its reference points
      const n = P.y.length, i0 = Math.round(this.start / w.meta.pathStep), i1 = Math.round(this.finish / w.meta.pathStep), lo = P.y[i0], hi = P.y[i1], X = i => 40 + (i - i0) / (i1 - i0) * 944, Y = v => 452 - (v - lo) / (hi - lo) * 330;
      x.beginPath(); x.moveTo(X(i0), 470); for (let i = i0; i <= i1; i += 8) x.lineTo(X(i), Y(P.y[Math.min(n - 1, i)])); x.lineTo(X(i1), 470); x.closePath(); const gr = x.createLinearGradient(0, 110, 0, 470); gr.addColorStop(0, "#ffb02e"); gr.addColorStop(1, "#5a2c0a"); x.fillStyle = gr; x.fill();
      x.font = "600 19px system-ui, sans-serif"; x.fillStyle = "#dfe6ee"; let last = -99;
      for (const sc of P.sections) { const i = sc.s / w.meta.pathStep, px = X(i); if (i < i0 || px - last < 118) continue; last = px; const py = Y(P.y[Math.round(i)]); x.fillRect(px - 1, py - 26, 2, 26); x.save(); x.translate(px + 4, py - 30); x.rotate(-0.5); x.fillText(sc.name, 0, 0); x.restore(); }
      x.fillStyle = "#8fa2b4"; x.font = "600 20px system-ui, sans-serif"; x.fillText("12.42 MILES   ·   156 TURNS   ·   AVERAGE GRADE 7.2%", 40, 492);
    }); this.texs.push(t);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 3.2), new THREE.MeshBasicMaterial({ map: t })); this.geos.push(scr.geometry); this.banners.push(scr.material);
    scr.position.set(q.x - az * 0.19, y + 3.75, q.z + ax * 0.19); scr.rotation.y = Math.atan2(-az, ax); this.group.add(scr);      // faces the road
    // toilets: a row of six, 120 m back on the right
    this._toilets(s - 120, hw + 8.5, 6);
  }
  _toilets(s, d, count) {
    const B = new Buf(), q = this._at(s, d), sd = Math.sign(d);
    for (let i = 0; i < count; i++) { const x = q.x + q.hx * (i - count / 2) * 1.25, z = q.z + q.hz * (i - count / 2) * 1.25; if (!this._clear(x, z, 3)) continue; const y = this.world.height(x, z);
      B.box(x, y - 0.5, z, q.hx, q.hz, 1.12, 1.12, 2.75, [0.1, 0.42, 0.52], 1, 1, [0.9, 0.9, 0.88]);
      const fx = x + q.hz * sd * 0.57, fz = z - q.hx * sd * 0.57; B.box(fx, y + 0.12, fz, q.hx, q.hz, 0.74, 0.03, 1.9, [0.82, 0.86, 0.86]); }      // the door, on the road's side
    this._add(B.mesh(this.mats.solid));
  }
  _finishLine() {
    const s = this.finish, hw = this.hw, B = new Buf();
    this._arch(s, "FINISH", "PIKES PEAK SUMMIT  ·  14,115 FT", "#101012", true);
    this._line(s, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#f2f2ee"; x.fillRect(i * 16, j * 16, 16, 16); } });
    const f = this._at(s - 2, -(hw + 1.4)); this._people([[f.x, f.y, f.z, 15, 1.02]]);
    // the timing tent beside the line, and two officials at it
    const t = this._at(s + 5, hw + 4.2); if (this._clear(t.x, t.z, 1.5)) { const y = this._canopy(B, t.x, t.z, t.hx, t.hz, 3, 3, TENT[0]); B.box(t.x, y, t.z, t.hx, t.hz, 1.8, 0.7, 0.75, [0.3, 0.3, 0.32]); this._people([[t.x + t.hx * 0.6 - t.hz * 0.9, y, t.z + t.hz * 0.6 + t.hx * 0.9, 13, 1], [t.x - t.hx * 0.7 - t.hz * 0.8, y, t.z - t.hz * 0.7 + t.hx * 0.8, 0, 0.98]]); }
    this._add(B.mesh(this.mats.solid));
  }

  // --- one stretch of road: pits, hay bales, fences and crowd, marshals, mile markers
  _stretch(a, b) {
    const w = this.world, P = this.P, D = this.D, hw = this.hw, st = w.meta.pathStep, R = rng(1000 + a), o = {};
    const solid = new Buf(), straw = new Buf(), fence = new Buf(), people = [], cars = [], pick = l => l[Math.floor(R() * l.length)];
    const spect = () => Math.floor(R() * 11), seat = () => 11 + Math.floor(R() * 2), size = () => 0.9 + R() * 0.16;
    // the pits: below the start line, a canopy every 7.5 m each side, with a car or a workbench under it and its crew
    if (a < this.start - 14) for (let s = Math.max(a, 14); s < Math.min(b, this.start - 14); s += 7.5) for (const sd of [-1, 1]) {
      if (R() < 0.12) continue;
      const q = this._at(s, sd * (hw + 2.9)); if (this._slope(q.x, q.z) > 0.5) continue;
      const y = this._canopy(solid, q.x, q.z, q.hx, q.hz, 4.6, 3.2, pick(TENT));
      if (R() < 0.72) cars.push([q.x, q.z, Math.atan2(-q.hx, -q.hz) + (R() < 0.5 ? Math.PI : 0), R() < 0.6 ? 0 : R() < 0.5 ? 1 : 2, Math.floor(R() * PAINT.length)]);
      else {      // a tool chest with its drawers, a folding table, and two stacks of tyres
        const gy = w.height(q.x, q.z); solid.box(q.x, gy, q.z, q.hx, q.hz, 1.3, 0.5, 0.92, [0.7, 0.1, 0.08], 1, 1, [0.16, 0.16, 0.17]); for (let k = 0; k < 4; k++) solid.box(q.x, gy + 0.2 + k * 0.18, q.z, q.hx, q.hz, 1.32, 0.52, 0.025, [0.12, 0.12, 0.13]);
        const tx = q.x + q.hx * 1.5, tz = q.z + q.hz * 1.5, ty = w.height(tx, tz); solid.box(tx, ty + 0.7, tz, q.hx, q.hz, 1.5, 0.7, 0.04, [0.86, 0.86, 0.84]); for (const e of [-0.68, 0.68]) solid.box(tx + q.hx * e, ty, tz + q.hz * e, q.hx, q.hz, 0.04, 0.6, 0.7, [0.5, 0.52, 0.54]);
        for (const e of [-1.5, -0.75]) { const x = q.x + q.hx * e - q.hz * sd * 0.95, z = q.z + q.hz * e + q.hx * sd * 0.95, g0 = w.height(x, z); for (let k = 0; k < 4; k++) solid.cyl(x, g0 + k * 0.25, z, 0.33, 0.24, [0.05, 0.05, 0.055], [0.34, 0.35, 0.37]); } }
      for (let k = 0, m = 1 + Math.floor(R() * 3); k < m; k++) { const u = (R() - 0.5) * 4.4, v = sd * (1.9 + R() * 1.2), x = q.x + q.hx * u - q.hz * v, z = q.z + q.hz * u + q.hx * v; people.push([x, w.height(x, z), z, spect(), size()]); }
    }
    // hay bales, two high, round the outside of every tight bend that has a barrier
    for (let i = Math.ceil(a / st); i < Math.min(P.y.length - 1, b / st); i++) {
      const k = this.kap[i]; if (Math.abs(k) < 1 / BALE_R) continue; const sd = k > 0 ? -1 : 1;
      if (P.rails && !((P.rails.charCodeAt(i) - 48) & (sd > 0 ? 2 : 1))) continue;
      for (let h = 0; h < 2; h++) { const s = i * st + h * (st / 2), d = sd * (hw + (P.rail ?? 0.9) - 0.42); w.pathAt(s, o); const x = o.x - o.hz * d, z = o.z + o.hx * d, y = this._roadY(s) - 0.02, t = 0.93 + R() * 0.12, c = [t, t, t * 0.97], yaw = (R() - 0.5) * 0.16, ax = o.hx * Math.cos(yaw) - o.hz * Math.sin(yaw), az = o.hz * Math.cos(yaw) + o.hx * Math.sin(yaw);
        straw.box(x, y, z, ax, az, 0.98, 0.5, 0.42, c, 1, 1); if ((i + h) % 5) straw.box(x + o.hx * 0.4, y + 0.42, z + o.hz * 0.4, ax, az, 0.98, 0.5, 0.42, c, 1, 1); }
    }
    // spectator areas: a crowd fence each side where people can stand, people behind it in knots, a few canopies and chairs
    for (const c of D.crowds || []) {
      const s0 = Math.max(a, c.s0), s1 = Math.min(b, c.s1); if (s1 <= s0) continue;
      const pit = s => s < this.start - 10, ok = (x, z) => this._clear(x, z, 3) && this._slope(x, z) < 0.62;
      for (const sd of [-1, 1]) {
        let prev = null;
        for (let s = s0; s <= s1 + 0.01; s += 2.3) {
          const d = sd * (hw + (pit(s) ? 6.4 : 3.3)), q = this._at(Math.min(s, w.length - 1), d), good = ok(q.x, q.z) && Math.abs(q.y - this._roadY(s)) < 2.2 && !(Math.abs(s - this.start) < 5);
          const cur = good ? [q.x, q.y, q.z] : null;
          if (cur && prev) fence.quad([prev[0], prev[1] - 0.04, prev[2]], [cur[0], cur[1] - 0.04, cur[2]], [cur[0], cur[1] + 1.08, cur[2]], [prev[0], prev[1] + 1.08, prev[2]]);
          prev = cur;
        }
      }
      const want = c.n * (s1 - s0) / Math.max(1, c.s1 - c.s0) * (this.low ? 0.6 : 1); let made = 0, tries = 0;
      while (made < want && tries++ < want * 6) {
        const s = s0 + R() * (s1 - s0), sd = R() < 0.5 ? -1 : 1, d = sd * (hw + (pit(s) ? 7.2 : 4.1) + Math.abs(R() + R() - 1) * 13), q = this._at(s, d);
        if (!ok(q.x, q.z) || q.y - this._roadY(s) < -7) continue;
        const knot = 1 + Math.floor(R() * 5), camp = R() < 0.13 && Math.abs(d) > hw + 8;
        if (camp && this._slope(q.x, q.z) < 0.25) this._canopy(solid, q.x, q.z, q.hx, q.hz, 3, 3, pick(TENT));
        for (let k = 0; k < knot; k++) { const x = q.x + (R() - 0.5) * (camp ? 2.4 : 3.2), z = q.z + (R() - 0.5) * (camp ? 2.4 : 3.2); if (!ok(x, z)) continue; const sit = camp ? R() < 0.7 : R() < 0.12; people.push([x, w.height(x, z), z, sit ? seat() : spect(), size()]); made++; }
      }
      // toilets at the uphill end of every area but the pits (which have their own row)
      if (c.s0 >= this.start && c.s1 > a && c.s1 <= b) this._toilets(c.s1 - 12, (R() < 0.5 ? -1 : 1) * (hw + 9), 3);
    }
    // a marshal with a yellow flag, two cones beside them, at every reference point of the course
    for (const sc of P.sections) {
      if (sc.s < a || sc.s >= b || sc.s < this.start + 40 || sc.s > this.finish - 60) continue;
      const l = this._at(sc.s, -(hw + 2.3)), r = this._at(sc.s, hw + 2.3), q = (l.y > r.y ? l : r), sd = l.y > r.y ? -1 : 1;      // on the bank side, not over the drop
      if (!this._clear(q.x, q.z, 1.2)) continue; people.push([q.x, q.y, q.z, 13, 1]);
      for (const e of [-1.6, 1.7]) { const c = this._at(sc.s + e, sd * (hw + 1.5)); this._cone(solid, c.x, c.y, c.z); }
    }
    // the map's mile markers: a green plate on a post, on the right
    for (const m of D.miles || []) { if (m.s < a || m.s >= b) continue; const q = this._at(m.s, hw + 2.1); solid.box(q.x, q.y - 0.3, q.z, q.hx, q.hz, 0.07, 0.07, 2.2, [0.45, 0.47, 0.48]); this._plate(q, "MILE", String(m.n)); }
    this._add(solid.mesh(this.mats.solid)); this._add(straw.mesh(this.mats.straw)); this._add(fence.mesh(this.mats.fence, false)); this._people(people); this._cars(cars);
  }
  _cone(B, x, y, z) { const r = 0.17, c = [0.95, 0.38, 0.05], p = [x, y + 0.66, z]; B.box(x, y - 0.02, z, 1, 0, 0.42, 0.42, 0.05, [0.9, 0.34, 0.05]); for (let k = 0; k < 4; k++) { const a0 = k * Math.PI / 2 + 0.785, a1 = a0 + Math.PI / 2; B.tri([x + Math.cos(a0) * r, y + 0.03, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, y + 0.03, z + Math.sin(a1) * r], p, k % 2 ? c : [0.85, 0.32, 0.04]); } }
  _plate(q, top, big) {
    const t = tex(128, 160, x => { x.fillStyle = "#0d6b3a"; x.fillRect(0, 0, 128, 160); x.strokeStyle = "#fff"; x.lineWidth = 6; x.strokeRect(7, 7, 114, 146); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "800 34px system-ui, sans-serif"; x.fillText(top, 64, 46); x.font = "900 76px system-ui, sans-serif"; x.fillText(big, 64, 108); }); this.texs.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); this.geos.push(m.geometry); (this.banners || (this.banners = [])).push(m.material);
    m.position.set(q.x - q.hx * 0.05, q.y + 1.6, q.z - q.hz * 0.05); m.rotation.y = Math.atan2(-q.hx, -q.hz); this.group.add(m);
  }

  // --- a mapped building: the summit house is low, stone and glass under a flat roof; lower down, a log lodge under a green roof
  _house(it, cx, cz) {
    const w = this.world, B = new Buf(), p = it.p, m = p.length, summit = w.nearestOnPath(cx, cz) * w.meta.pathStep > this.finish - 600;
    let y0 = Infinity, yT = -Infinity; for (const q of p) { const y = w.height(q[0], q[1]); y0 = Math.min(y0, y); yT = Math.max(yT, y); }
    let ax = 1, az = 0, best = 0; for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l > best) { best = l; ax = (d[0] - a[0]) / l; az = (d[1] - a[1]) / l; } }
    if (summit) {
      const top = yT + Math.min(it.h, 6.5), wall = [0.6, 0.54, 0.48], glass = [0.05, 0.075, 0.1], cap = [0.26, 0.26, 0.27];
      for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m];
        B.quad([a[0], y0 - 1.5, a[1]], [d[0], y0 - 1.5, d[1]], [d[0], yT + 1.0, d[1]], [a[0], yT + 1.0, a[1]], [wall[0] * 0.9, wall[1] * 0.9, wall[2] * 0.9]);
        // a run of tall windows between stone piers, about one every five metres
        const len = Math.hypot(d[0] - a[0], d[1] - a[1]), bays = Math.max(1, Math.round(len / 5)), at = t => [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t];
        for (let j = 0; j < bays; j++) { const p0 = at(j / bays), p1 = at((j + 0.16) / bays), p2 = at((j + 1) / bays);
          B.quad([p0[0], yT + 1.0, p0[1]], [p1[0], yT + 1.0, p1[1]], [p1[0], top - 0.9, p1[1]], [p0[0], top - 0.9, p0[1]], wall);
          B.quad([p1[0], yT + 1.0, p1[1]], [p2[0], yT + 1.0, p2[1]], [p2[0], top - 0.9, p2[1]], [p1[0], top - 0.9, p1[1]], glass); }
        B.quad([a[0], top - 0.9, a[1]], [d[0], top - 0.9, d[1]], [d[0], top, d[1]], [a[0], top, a[1]], cap); }
      const tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []); for (const t of tri) B.tri([p[t[0]][0], top, p[t[0]][1]], [p[t[1]][0], top, p[t[1]][1]], [p[t[2]][0], top, p[t[2]][1]], [0.42, 0.43, 0.44]);
    } else {
      const bx = -az, bz = ax; let l0 = Infinity, l1 = -Infinity, w0 = Infinity, w1 = -Infinity;
      for (const q of p) { const u = (q[0] - cx) * ax + (q[1] - cz) * az, v = (q[0] - cx) * bx + (q[1] - cz) * bz; l0 = Math.min(l0, u); l1 = Math.max(l1, u); w0 = Math.min(w0, v); w1 = Math.max(w1, v); }
      const at = (u, v) => [cx + ax * u + bx * v, cz + az * u + bz * v], eave = yT + Math.max(2.6, it.h * 0.55), ridge = eave + Math.min(4, (w1 - w0) * 0.38), wm = (w0 + w1) / 2, log = [0.42, 0.28, 0.17], roof = [0.16, 0.3, 0.2], c4 = [at(l0, w0), at(l1, w0), at(l1, w1), at(l0, w1)];
      for (let k = 0; k < 4; k++) { const a = c4[k], d = c4[(k + 1) % 4]; B.quad([a[0], y0 - 1.5, a[1]], [d[0], y0 - 1.5, d[1]], [d[0], eave, d[1]], [a[0], eave, a[1]], k % 2 ? log : [log[0] * 0.86, log[1] * 0.86, log[2] * 0.86]); }
      for (const e of [l0, l1]) { const a = at(e, w0), d = at(e, w1), t = at(e, wm); B.tri([a[0], eave, a[1]], [d[0], eave, d[1]], [t[0], ridge, t[1]], log); }
      // a stone footing, and a window with a pale frame about every four metres along the long walls
      for (const sg of [-1, 1]) { const we = sg < 0 ? w0 - 0.04 : w1 + 0.04, n = Math.max(1, Math.floor((l1 - l0) / 4)), wq = (u0, u1, y0q, y1q, c) => { const a = at(u0, we), d = at(u1, we); B.quad([a[0], y0q, a[1]], [d[0], y0q, d[1]], [d[0], y1q, d[1]], [a[0], y1q, a[1]], c); };
        wq(l0, l1, y0 - 1.5, yT + 0.7, [0.47, 0.45, 0.42]);
        for (let j = 0; j < n; j++) { const u = l0 + (j + 0.5) * (l1 - l0) / n; wq(u - 0.75, u + 0.75, yT + 1.05, yT + 2.35, [0.8, 0.78, 0.7]); const we2 = we + sg * 0.03, a = at(u - 0.62, we2), d = at(u + 0.62, we2); B.quad([a[0], yT + 1.17, a[1]], [d[0], yT + 1.17, d[1]], [d[0], yT + 2.23, d[1]], [a[0], yT + 2.23, a[1]], [0.07, 0.09, 0.11]); } }
      for (const sg of [-1, 1]) { const we = sg < 0 ? w0 - 0.6 : w1 + 0.6, a = at(l0 - 0.6, we), d = at(l1 + 0.6, we), c = at(l1 + 0.6, wm), e = at(l0 - 0.6, wm); B.quad([a[0], eave - 0.35, a[1]], [d[0], eave - 0.35, d[1]], [c[0], ridge + 0.05, c[1]], [e[0], ridge + 0.05, e[1]], sg < 0 ? roof : [roof[0] * 0.85, roof[1] * 0.85, roof[2] * 0.85]); }
    }
    this._add(B.mesh(this.mats.solid));
  }

  // a hard surface laid on the ground a square at a time, wherever `inside` says and the ground is flat enough to park on
  _pad(inside, x0, x1, z0, z1, col, R, steep = 0.3) {
    const w = this.world, B = new Buf(), G = 2, H = (x, z) => w.height(x, z) + 0.07;
    for (let x = x0; x < x1; x += G) for (let z = z0; z < z1; z += G) { const mx = x + G / 2, mz = z + G / 2; if (!inside(mx, mz) || !this._clear(mx, mz, -1.5) || this._slope(mx, mz) > steep) continue; const t = 0.95 + R() * 0.08; B.quad([x, H(x, z), z], [x, H(x, z + G), z + G], [x + G, H(x + G, z + G), z + G], [x + G, H(x + G, z), z], [col[0] * t, col[1] * t, col[2] * t]); }
    this._add(B.mesh(this.mats.pad, false));
  }
  // --- the summit: the paved apron between the end of the road and the summit house, the cars that have finished, and the people round them
  _summit(h) {
    const w = this.world, R = rng(77), hw = this.hw, e = w.pathAt(w.length - 2, {}), ex = e.x, ez = e.z, p = h.it.p, m = p.length, dx = h.cx - ex, dz = h.cz - ez, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const inHouse = (x, z) => { let c = false; for (let i = 0, j = m - 1; i < m; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    const along = (x, z) => (x - ex) * ux + (z - ez) * uz, off = (x, z) => -(x - ex) * uz + (z - ez) * ux;
    const inside = (x, z) => { const a = along(x, z), o = Math.abs(off(x, z)); if (a > -14 && a < L + 22 && o < 30) return !inHouse(x, z); return Math.hypot(x - ex, z - ez) < 26; };
    this._pad(inside, Math.min(ex, h.cx) - 40, Math.max(ex, h.cx) + 40, Math.min(ez, h.cz) - 40, Math.max(ez, h.cz) + 40, [0.3, 0.31, 0.33], R, 0.4);
    // the cars that have made it up, in two rows with the way to the summit house between them, and people about
    const cars = [], people = [], free = (x, z, r) => this._clear(x, z, r) && this._slope(x, z) < 0.24 && !inHouse(x, z) && !inHouse(x + ux * 4, z + uz * 4) && !inHouse(x - uz * 4, z + ux * 4) && !inHouse(x + uz * 4, z - ux * 4);
    for (const o of [-15, 15]) for (let a = -4; a < L + 10; a += 3.1) { const x = ex + ux * a - uz * o, z = ez + uz * a + ux * o; if (R() < 0.25 || !free(x, z, 3)) continue; cars.push([x, z, Math.atan2(-uz, ux) + (o > 0 ? Math.PI : 0), R() < 0.6 ? 0 : R() < 0.5 ? 1 : 2, Math.floor(R() * PAINT.length)]); }
    for (let k = 0; k < (this.low ? 30 : 60); k++) { const a = R() * (L + 6), o = (R() - 0.5) * 22, x = ex + ux * a - uz * o, z = ez + uz * a + ux * o; if (!free(x, z, 2) || Math.abs(Math.abs(o) - 15) < 3.2) continue; people.push([x, w.height(x, z) + 0.07, z, Math.floor(R() * 11), 0.9 + R() * 0.16]); }
    this._cars(cars); this._people(people);
  }

  // --- a mapped car park on race day: full, in rows along its longer side
  _lot(p, k) {
    const w = this.world, R = rng(500 + k), m = p.length, cars = []; let cx = 0, cz = 0; for (const q of p) { cx += q[0]; cz += q[1]; } cx /= m; cz /= m;
    let ax = 1, az = 0, best = 0; for (let i = 0; i < m; i++) { const a = p[i], d = p[(i + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l > best) { best = l; ax = (d[0] - a[0]) / l; az = (d[1] - a[1]) / l; } }
    const bx = -az, bz = ax, inside = (x, z) => { let c = false; for (let i = 0, j = m - 1; i < m; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    // the car park's own surface, laid on the ground a square at a time: asphalt on top of the mountain, gravel lower down
    { const top = w.nearestOnPath(cx, cz) * w.meta.pathStep > this.finish - 600; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      this._pad(inside, x0, x1, z0, z1, top ? [0.3, 0.31, 0.33] : [0.4, 0.37, 0.33], R, 0.22); }
    for (let v = -60; v <= 60; v += 5.6 + 6.2) for (const row of [0, 5.6]) for (let u = -80; u <= 80; u += 2.75) {      // two rows nose to nose, then an aisle
      const x = cx + ax * u + bx * (v + row), z = cz + az * u + bz * (v + row); if (cars.length > 130 || R() < 0.14) continue;
      if (![[0, 0], [2.2, 0.9], [-2.2, 0.9], [2.2, -0.9], [-2.2, -0.9]].every(q => inside(x + bx * q[0] + ax * q[1], z + bz * q[0] + az * q[1])) || !this._clear(x, z, 3.2) || this._slope(x, z) > 0.3) continue;
      cars.push([x, z, Math.atan2(-bx, -bz) + (row ? Math.PI : 0), R() < 0.4 ? 0 : R() < 0.6 ? 1 : 2, Math.floor(R() * PARKED.length), 1]);
    }
    this._cars(cars);
  }

  // --- the cog railway where it comes up beside the road: ballast, two rails, and the train stood at the top
  _cogSites() {
    const w = this.world, lines = this.D.cog || []; let end = null, endD = 1e9;
    const fo = w.pathAt(this.finish, {});
    for (const l of lines) {
      const cum = [0]; for (let i = 1; i < l.length; i++) cum.push(cum[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
      const at = d => { let i = 1; while (i < l.length - 1 && cum[i] < d) i++; const u = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * u, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * u]; };
      for (let a = 0; a < cum[cum.length - 1]; a += 120) { const b = Math.min(cum[cum.length - 1], a + 120), mid = at((a + b) / 2); this.sites.push({ x: mid[0], z: mid[1], r: 70, build: () => this._rails(at, a, b) }); }
      for (const e of [0, l.length - 1]) { const d = Math.hypot(l[e][0] - fo.x, l[e][1] - fo.z); if (d < endD) { endD = d; end = { at, d0: e ? cum[cum.length - 1] : 0, dir: e ? -1 : 1 }; } }
    }
    if (end && endD < 400) { const c = end.at(end.d0 + end.dir * 30); this.sites.push({ x: c[0], z: c[1], r: 40, build: () => this._train(end) }); }
  }
  _rails(at, a, b) {
    const w = this.world, B = new Buf(), pts = []; for (let d = a; d <= b + 0.01; d += 3) { const p = at(Math.min(b, d)); pts.push([p[0], w.height(p[0], p[1]), p[1]]); }
    for (let i = 0; i < pts.length; i++) pts[i][1] = (pts[Math.max(0, i - 1)][1] + pts[i][1] + pts[Math.min(pts.length - 1, i + 1)][1]) / 3;      // a track bed is graded smooth
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const P = (pt, o, h) => [pt[0] + nx * o, pt[1] + h, pt[2] + nz * o];
      B.quad(P(p, -1.5, 0.12), P(p, 1.5, 0.12), P(q, 1.5, 0.12), P(q, -1.5, 0.12), [0.44, 0.4, 0.36]);
      for (const o of [-0.72, 0.72, 0]) { B.quad(P(p, o - 0.05, 0.3), P(p, o + 0.05, 0.3), P(q, o + 0.05, 0.3), P(q, o - 0.05, 0.3), o ? [0.5, 0.36, 0.3] : [0.3, 0.3, 0.32]); B.quad(P(p, o - 0.05, 0.12), P(q, o - 0.05, 0.12), P(q, o - 0.05, 0.3), P(p, o - 0.05, 0.3), [0.3, 0.22, 0.2]); B.quad(P(p, o + 0.05, 0.12), P(q, o + 0.05, 0.12), P(q, o + 0.05, 0.3), P(p, o + 0.05, 0.3), [0.3, 0.22, 0.2]); }
      for (let t = 0.25; t < l; t += 0.75) { const cx = p[0] + dx / l * t, cz = p[2] + dz / l * t, cy = p[1] + (q[1] - p[1]) * t / l; B.box(cx, cy + 0.12, cz, nx, nz, 2.3, 0.22, 0.1, [0.25, 0.2, 0.16]); } }
    this._add(B.mesh(this.mats.solid, false));
  }
  _train(end) {
    const w = this.world, B = new Buf();
    for (let k = 0; k < 2; k++) { const d = end.d0 + end.dir * (16 + k * 17.5), p = end.at(d), q = end.at(d + end.dir * 4), ax = q[0] - p[0], az = q[1] - p[1], l = Math.hypot(ax, az) || 1, y = Math.max(w.height(p[0], p[1]), w.height(q[0], q[1])) + 0.3, ux = ax / l, uz = az / l;
      B.box(p[0], y + 0.25, p[1], ux, uz, 15, 1.9, 0.5, [0.12, 0.12, 0.13]); B.box(p[0], y + 0.75, p[1], ux, uz, 16.2, 2.7, 1.0, [0.72, 0.08, 0.07]); B.box(p[0], y + 1.75, p[1], ux, uz, 16.0, 2.62, 1.0, [0.1, 0.14, 0.18]); B.box(p[0], y + 2.75, p[1], ux, uz, 16.2, 2.7, 0.42, [0.72, 0.08, 0.07], 1, 1, [0.82, 0.83, 0.84]);
      for (let i = -3; i <= 3; i++) B.box(p[0] + ux * i * 2.2, y + 1.75, p[1] + uz * i * 2.2, ux, uz, 0.22, 2.72, 1.0, [0.72, 0.08, 0.07]); }
    this._add(B.mesh(this.mats.solid));
  }

  // Build what has come within reach, one piece a call, once the ground under it is in.
  // build one site, noting what it put in the scene so that it can be taken out again once it is far behind
  _build(s) { const n = this.group.children.length; s.done = true; try { s.build(); } catch (e) { console.error(e); } s.objs = this.group.children.slice(n); }
  _release(s) {
    const own = new Set(Object.values(this.mats));
    for (const o of s.objs || []) { this.group.remove(o); if (o.geometry && o.geometry !== this.pGeo && !this.cars.includes(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); const m = o.material; if (m && !own.has(m)) { if (m.map) m.map.dispose(); m.dispose(); } }
    s.objs = null; s.done = false;
  }
  update(dt, x, z) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.12; const w = this.world;
    for (const s of this.sites) if (s.done && Math.hypot(s.x - x, s.z - z) > REACH + 260) this._release(s);
    for (const s of this.sites) { if (s.done) continue; const d = Math.hypot(s.x - x, s.z - z); if (d > REACH) continue; if (!w.groundIn(s.x, s.z, s.r)) continue; this._build(s); return; }
  }
  // everything within reach of a point, now (the tests and the first frame use it)
  settle(x, z) { const w = this.world; for (const s of this.sites) { if (s.done || Math.hypot(s.x - x, s.z - z) > REACH) continue; if (!w.groundIn(s.x, s.z, s.r)) continue; this._build(s); } }
  dispose() { for (const g of this.geos) g.dispose(); for (const t of this.texs) t.dispose(); for (const k in this.mats) this.mats[k].dispose(); for (const m of this.banners || []) m.dispose(); this.group.removeFromParent(); }
}
