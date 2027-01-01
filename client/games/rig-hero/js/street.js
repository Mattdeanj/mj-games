// What stands round a circuit through a town (Monaco): its buildings, the pit lane and pit building, grandstands with
// people in them, catch fences, crash barriers, lamps, trees and the painted grid. Where things stand comes from
// meta.paved (tools/rig-hero/trackside.py and street.py say what is the map's and what is a rule); how they look is here.
import * as THREE from "../vendor/three.module.min.js";
import { townTrees, scannedTrees } from "./scenery.js";

const CELL = 160;            // buildings are drawn in squares this size, so the ones behind the camera cost nothing
const SHOP = 3.9, FLOOR = 3.2;
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function tex(w, h, draw, repeatY = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), rng(17));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t;
}
const grain = (x, w, h, R, n, a) => { for (let i = 0; i < n; i++) { const v = R() < 0.5 ? 0 : 255; x.fillStyle = "rgba(" + v + "," + v + "," + v + "," + a + ")"; x.fillRect(R() * w, R() * h, 2 + R() * 9, 1 + R() * 3); } };
// Pictures of a wall. Each covers two floors up (6.4 m) and `bay` metres along; white so the building's own colour tints it.
const WALLS = {
  belle: { bay: 7, draw(x, R) {            // stucco, tall windows with louvred shutters, stone surrounds, small iron balconies
    x.fillStyle = "#f4f1ea"; x.fillRect(0, 0, 256, 256); grain(x, 256, 256, R, 500, 0.03);
    for (let r = 0; r < 2; r++) { const y = r * 128; x.fillStyle = "#ffffff"; x.fillRect(0, y + 120, 256, 6); x.fillStyle = "rgba(60,50,40,.35)"; x.fillRect(0, y + 126, 256, 2);
      for (let c = 0; c < 2; c++) { const wx = 44 + c * 128, wy = y + 22;
        x.fillStyle = "#ffffff"; x.fillRect(wx - 5, wy - 7, 50, 90); x.fillStyle = "rgba(60,50,40,.3)"; x.fillRect(wx - 5, wy - 1, 50, 2);
        x.fillStyle = "#27323b"; x.fillRect(wx, wy, 40, 82); x.fillStyle = "#54697a"; x.fillRect(wx + 3, wy + 3, 15, 34); x.fillStyle = "#3b4c59"; x.fillRect(wx + 22, wy + 3, 15, 34); x.fillStyle = "#efeadf"; x.fillRect(wx + 18, wy, 4, 82); x.fillRect(wx, wy + 38, 40, 3);
        for (const sx of [wx - 25, wx + 45]) { x.fillStyle = "#7f9a90"; x.fillRect(sx, wy, 20, 82); x.fillStyle = "rgba(20,40,35,.35)"; for (let k = 0; k < 14; k++) x.fillRect(sx + 2, wy + 3 + k * 5.6, 16, 2); }
        x.fillStyle = "rgba(25,25,28,.85)"; x.fillRect(wx - 6, wy + 56, 52, 2); x.fillRect(wx - 6, wy + 81, 52, 3); for (let k = 0; k < 11; k++) x.fillRect(wx - 5 + k * 5, wy + 56, 1.5, 26); } } } },
  grand: { bay: 5.4, draw(x, R) {           // cut stone, tall arched windows between pilasters, garlands under a heavy cornice
    x.fillStyle = "#f5f1e8"; x.fillRect(0, 0, 256, 256); grain(x, 256, 256, R, 400, 0.025);
    for (let r = 0; r < 2; r++) { const y = r * 128;
      for (let c = 0; c < 2; c++) { const wx = 34 + c * 128, wy = y + 46; x.fillStyle = "#ffffff"; x.beginPath(); x.arc(wx + 30, wy, 38, Math.PI, 0); x.fill(); x.fillRect(wx - 8, wy, 76, 66); x.fillStyle = "rgba(90,75,50,.35)"; x.fillRect(wx - 8, wy + 66, 76, 3);
        x.fillStyle = "#28333b"; x.beginPath(); x.arc(wx + 30, wy, 30, Math.PI, 0); x.fill(); x.fillRect(wx, wy, 60, 64); x.fillStyle = "rgba(170,195,210,.3)"; x.fillRect(wx + 4, wy + 4, 22, 56); x.fillStyle = "#e9e2d0"; x.fillRect(wx + 28, wy - 30, 4, 94); x.fillRect(wx, wy - 1, 60, 4);
        x.fillStyle = "rgba(90,75,50,.22)"; x.fillRect(wx - 26, y + 8, 2, 112); x.fillStyle = "#ffffff"; x.fillRect(wx - 24, y + 8, 12, 112); x.fillStyle = "rgba(90,75,50,.3)"; x.fillRect(wx - 12, y + 8, 2, 112); x.fillStyle = "#cdb074"; x.fillRect(wx - 25, y + 10, 14, 5);
        x.fillStyle = "rgba(25,25,28,.8)"; x.fillRect(wx, wy + 44, 60, 2); for (let k = 0; k < 12; k++) x.fillRect(wx + 1 + k * 5, wy + 44, 1.5, 20); }
      x.fillStyle = "#ffffff"; x.fillRect(0, y + 118, 256, 8); x.fillStyle = "rgba(60,50,40,.4)"; x.fillRect(0, y + 126, 256, 2); } } },
  tower: { bay: 9, draw(x, R) {             // floor-deep glass doors in shade behind the balcony slabs
    x.fillStyle = "#efece6"; x.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 2; r++) { const y = r * 128; x.fillStyle = "#4a4f55"; x.fillRect(0, y + 10, 256, 104);
      for (let c = 0; c < 4; c++) { const wx = 6 + c * 64; x.fillStyle = ["#2c3a45", "#36454f", "#26323b"][R() * 3 | 0]; x.fillRect(wx, y + 18, 44, 96); x.fillStyle = "rgba(170,200,220,.28)"; x.fillRect(wx + 3, y + 20, 12, 92); x.fillStyle = "#d8d6d0"; x.fillRect(wx + 21, y + 18, 3, 96);
        if (R() < 0.4) { x.fillStyle = ["#d9c9a8", "#c9d2d6", "#e8e2d2"][R() * 3 | 0]; x.fillRect(wx, y + 18, 44, 18 + R() * 40); } x.fillStyle = "#e6e2da"; x.fillRect(wx + 46, y + 10, 12, 104); }
      x.fillStyle = "#ffffff"; x.fillRect(0, y + 112, 256, 16); x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(0, y, 256, 12); } } },
  plain: { bay: 8, draw(x, R) {             // bands of glass between pale panels
    x.fillStyle = "#eceae5"; x.fillRect(0, 0, 256, 256); grain(x, 256, 256, R, 300, 0.03);
    for (let r = 0; r < 2; r++) { const y = r * 128; x.fillStyle = "#2d3b46"; x.fillRect(0, y + 28, 256, 70); for (let c = 0; c < 8; c++) { x.fillStyle = "rgba(160,195,215," + (0.12 + R() * 0.25) + ")"; x.fillRect(c * 32 + 2, y + 30, 28, 66); x.fillStyle = "#c9ccce"; x.fillRect(c * 32, y + 28, 2, 70); } x.fillStyle = "rgba(0,0,0,.18)"; x.fillRect(0, y + 98, 256, 3); } } }
};
const shops = (x, R) => {                   // a row of shop fronts, 24 m along and one storey up
  x.fillStyle = "#d9d3c6"; x.fillRect(0, 0, 768, 128); const cols = ["#7c2d2b", "#26483c", "#24364f", "#c8b78c", "#4b4038", "#e6e1d5"];
  for (let c = 0; c < 6; c++) { const sx = c * 128; x.fillStyle = "#1f2930"; x.fillRect(sx + 10, 40, 108, 80); x.fillStyle = "rgba(255,226,170,.32)"; x.fillRect(sx + 14, 44, 44, 72); x.fillStyle = "rgba(255,240,210,.18)"; x.fillRect(sx + 70, 44, 40, 72); x.fillStyle = "#cfc8b8"; x.fillRect(sx + 62, 40, 5, 80);
    x.fillStyle = cols[c]; x.fillRect(sx + 6, 22, 116, 20); if (c % 2) for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? "#f1ede2" : cols[c]; x.fillRect(sx + 6 + k * 14.5, 26, 14.5, 24); } else { x.fillStyle = "rgba(255,255,255,.75)"; x.fillRect(sx + 30, 30, 66, 4); } }
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, 768, 8); x.fillStyle = "rgba(40,35,30,.5)"; x.fillRect(0, 120, 768, 8);
};
const garages = (x, R) => {                 // four pit garages, 6 m each: open doors, lit inside, a numbered panel over each
  x.fillStyle = "#e9ebee"; x.fillRect(0, 0, 512, 128); const cols = ["#b3261e", "#1f4e8c", "#e0a33a", "#2b7a5b"];
  for (let c = 0; c < 4; c++) { const sx = c * 128; const g = x.createLinearGradient(0, 36, 0, 128); g.addColorStop(0, "#3a4048"); g.addColorStop(1, "#15181c"); x.fillStyle = g; x.fillRect(sx + 8, 34, 112, 94);
    x.fillStyle = "#f6f4e6"; x.fillRect(sx + 16, 40, 96, 4); x.fillStyle = cols[c]; x.fillRect(sx + 14, 62, 20, 60); x.fillRect(sx + 94, 62, 20, 60); x.fillStyle = "#0c0d0f"; x.fillRect(sx + 40, 78, 48, 44); x.fillStyle = "#8c949c"; x.fillRect(sx + 44, 82, 18, 14); x.fillStyle = cols[c]; x.fillRect(sx + 8, 8, 112, 22); x.fillStyle = "#fff"; x.font = "bold 18px sans-serif"; x.textAlign = "center"; x.fillText(String(c + 1), sx + 64, 25); }
};
const crowd = (x, R) => {                   // one row of people sat side by side, 16 m of it; clear between and above them
  x.clearRect(0, 0, 1024, 64); const tops = ["#c9302b", "#2c5fa8", "#f2efe6", "#d9a233", "#2e7d4f", "#23262c", "#e07a2e", "#8fb7d9", "#e6dccb", "#b0343c"], skin = ["#e8c4a0", "#c99873", "#8a5a3c", "#f0d2b6"], hair = ["#2a1d14", "#5b3d22", "#b98f52", "#111", "#c9302b", "#f2efe6"];
  for (let i = 0; i < 32; i++) { if (R() < 0.1) continue; const cx = i * 32 + 16 + (R() - 0.5) * 5, y = 10 + R() * 7; x.fillStyle = tops[R() * tops.length | 0]; x.fillRect(cx - 11, y + 17, 22, 48); x.fillStyle = skin[R() * 4 | 0]; x.beginPath(); x.arc(cx, y + 9, 7, 0, 7); x.fill(); x.fillStyle = hair[R() * hair.length | 0]; x.beginPath(); x.arc(cx, y + 7, 7.6, Math.PI, 0); x.fill();
    if (R() < 0.12) { x.fillStyle = tops[R() * 5 | 0]; x.fillRect(cx + 6, y - 9, 13, 9); x.fillRect(cx + 5, y - 9, 2, 26); } }
};
const mesh = x => { x.clearRect(0, 0, 64, 64); x.strokeStyle = "rgba(190,196,202,.85)"; x.lineWidth = 2.2; for (let i = 0; i <= 64; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); } };

export class Street {
  constructor(track, world, lap) {
    this.t = track; this.w = world; this.lap = lap; this.P = world.meta.paved; this.time = { value: 0 }; this.own = []; this.cells = new Map();
    const std = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.88, ...o }); this.own.push(m); return m; };
    const wall = k => std({ map: tex(256, 256, WALLS[k].draw), vertexColors: true, side: THREE.DoubleSide });
    this.mat = { belle: wall("belle"), grand: wall("grand"), tower: wall("tower"), plain: wall("plain"), shop: std({ map: tex(768, 128, shops, false), side: THREE.DoubleSide }), solid: std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }),
      garage: std({ map: tex(512, 128, garages, false), side: THREE.DoubleSide }), crowd: std({ map: tex(1024, 64, crowd, false), alphaTest: 0.5, side: THREE.DoubleSide }),
      fence: std({ map: tex(64, 64, mesh), transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5 }), lane: std({ color: 0x3b3d41, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), paint: std({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }) };
    this._buildings(this.P.side || []); this._stands(this.P.stands); if (this.P.pit) this._pits(this.P.pit); this._fences(); this._blocks(); this._lamps(); this._grid(); this._trees();
    this._flush();
  }
  // --- shapes, gathered by material and by square
  _b(mat, x, z) { const k = mat + "|" + Math.floor(x / CELL) + "|" + Math.floor(z / CELL); let b = this.cells.get(k); if (!b) this.cells.set(k, b = { mat, pos: [], uv: [], col: [], idx: [] }); return b; }
  _quad(mat, p, c = [1, 1, 1], u = [0, 0, 1, 0, 1, 1, 0, 1]) { const b = this._b(mat, p[0], p[2]), v = b.pos.length / 3; b.pos.push(...p); b.uv.push(...u); for (let i = 0; i < 4; i++) b.col.push(c[0], c[1], c[2]); b.idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  _tri(mat, p, c) { const b = this._b(mat, p[0], p[2]), v = b.pos.length / 3; b.pos.push(...p); b.uv.push(0, 0, 1, 0, 0, 1); for (let i = 0; i < 3; i++) b.col.push(...c); b.idx.push(v, v + 1, v + 2); }
  // an upright box round (x, z), its long side along (ax, az)
  _box(x, z, ax, az, l, w, y0, y1, c, mat = "solid") {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + ax * l / 2 * i - az * w / 2 * j, z + az * l / 2 * i + ax * w / 2 * j]);
    for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; this._quad(mat, [a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], c); }
    this._quad(mat, [q[0][0], y1, q[0][1], q[1][0], y1, q[1][1], q[2][0], y1, q[2][1], q[3][0], y1, q[3][1]], c);
  }
  _flat(p, y, c) { const b = this._b("solid", p[0][0], p[0][1]), v = b.pos.length / 3; for (const q of p) { b.pos.push(q[0], y, q[1]); b.uv.push(0, 0); b.col.push(...c); } for (const t of THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), [])) b.idx.push(v + t[0], v + t[1], v + t[2]); }
  _flush() {
    for (const b of this.cells.values()) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2)); if (this.mat[b.mat].vertexColors) g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3)); g.setIndex(b.idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mat[b.mat]); m.castShadow = b.mat !== "fence" && b.mat !== "lane" && b.mat !== "paint" && b.mat !== "bay" && b.mat !== "tar"; m.receiveShadow = true; this.t.group.add(m); }
    this.cells.clear();
  }

  // --- the town
  _buildings(list) {
    const w = this.w, R = rng(23), top = new Map(), look = new Map(), lo = [], hi = [];
    list.forEach((it, k) => { let a = Infinity, b = -Infinity; for (const q of it.p) { const y = w.height(q[0], q[1]); a = Math.min(a, y); b = Math.max(b, y); } lo[k] = a; hi[k] = b; if (isFinite(b) && !it.o) top.set(it.g, Math.max(top.get(it.g) ?? -Infinity, b + it.h)); });
    const STUCCO = [[0.93, 0.78, 0.5], [0.92, 0.66, 0.42], [0.88, 0.55, 0.42], [0.95, 0.88, 0.72], [0.86, 0.68, 0.4], [0.93, 0.74, 0.62], [0.78, 0.8, 0.74]], PALE = [[0.9, 0.87, 0.8], [0.84, 0.77, 0.66], [0.76, 0.78, 0.8], [0.9, 0.8, 0.65]], TILE = [[0.45, 0.17, 0.09], [0.5, 0.21, 0.12], [0.4, 0.16, 0.1]], DECK = [[0.42, 0.4, 0.37], [0.34, 0.34, 0.33]];
    list.forEach((it, k) => {
      let y0 = lo[k]; if (!isFinite(y0)) return; const p = it.p, m = p.length, l = it.l || "plain"; let cx = 0, cz = 0, area = 0;
      for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % m]; cx += a[0] / m; cz += a[1] / m; area += a[0] * b[1] - b[0] * a[1]; }
      const out = area > 0 ? 1 : -1; let y1 = top.get(it.g) ?? hi[k] + it.h; if (it.o) { y0 = hi[k] + 7.7; y1 = Math.max(y1, y0 + 6); }
      if (it.k === "roof") { const h = hi[k] + it.h; this._flat(p, h, [0.8, 0.78, 0.73]); for (let i = 0; i < m; i += Math.max(1, m >> 2)) this._box(p[i][0] * 0.97 + cx * 0.03, p[i][1] * 0.97 + cz * 0.03, 1, 0, 0.25, 0.25, y0 - 1, h, [0.7, 0.71, 0.73]); return; }
      if (l === "church") return this._church(it, y0, hi[k], cx, cz);
      let s = look.get(it.g); if (!s) { const old = l === "belle" || l === "grand" || l === "casino"; s = { c: l === "casino" || l === "grand" ? [0.95, 0.85, 0.64] : old ? STUCCO[R() * STUCCO.length | 0] : PALE[R() * PALE.length | 0], r: l === "casino" || l === "grand" ? [0.2, 0.36, 0.3] : old ? TILE[R() * 3 | 0] : DECK[R() * 2 | 0] }; look.set(it.g, s); }
      const kind = l === "tower" || l === "plain" ? l : l === "casino" || l === "grand" ? "grand" : "belle", floor = l === "casino" ? 6.4 : kind === "grand" ? 3.9 : FLOOR, bay = WALLS[kind].bay, shade = [s.c[0] * 0.93, s.c[1] * 0.93, s.c[2] * 0.93];
      for (let i = 0; i < m; i++) {
        const a = p[i], b = p[(i + 1) % m], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
        const nx = (b[1] - a[1]) / len * out, nz = -(b[0] - a[0]) / len * out, u = Math.max(1, Math.round(len / bay));
        let foot = y0 - 1.5;
        if (it.n && !it.o && kind !== "grand" && y1 - hi[k] > 7 && len > 5) {      // a ground floor of shops, standing on the ground along this wall
          const g = Math.max(w.height(a[0], a[1]), w.height(b[0], b[1])) + SHOP; if (g < y1 - 3) { this._quad("solid", [a[0], foot, a[1], b[0], foot, b[1], b[0], g - SHOP, b[1], a[0], g - SHOP, a[1]], [0.6, 0.57, 0.52]); this._quad("shop", [a[0], g - SHOP, a[1], b[0], g - SHOP, b[1], b[0], g, b[1], a[0], g, a[1]], undefined, [i * 0.37, 0, i * 0.37 + len / 24, 0, i * 0.37 + len / 24, 1, i * 0.37, 1]); foot = g; } }
        const v = (y1 - foot) / (2 * floor); this._quad(kind, [a[0], foot, a[1], b[0], foot, b[1], b[0], y1, b[1], a[0], y1, a[1]], s.c, [0, -v, u, -v, u, 0, 0, 0]);
        if (!it.n || len < 1.5) continue;
        const ledge = (y, d, h, c) => { const e = 0.0, A = [a[0] + nx * d, a[1] + nz * d], B = [b[0] + nx * d, b[1] + nz * d]; this._quad("solid", [A[0], y, A[1], B[0], y, B[1], B[0], y + h, B[1], A[0], y + h, A[1]], c); this._quad("solid", [a[0], y, a[1], b[0], y, b[1], B[0], y, B[1], A[0], y, A[1]], [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75]); this._quad("solid", [a[0], y + h, a[1], b[0], y + h, b[1], B[0], y + h, B[1], A[0], y + h, A[1]], c); };
        if (kind === "tower" && len > 4) for (let y = y1 - FLOOR; y > foot + 1; y -= FLOOR) ledge(y - 0.22, 1.25, 1.15, shade);      // balconies
        else if (kind === "belle" || kind === "grand") { ledge(y1 - 0.45, 0.55, 0.6, [0.97, 0.95, 0.9]); if (y1 - foot > 9) ledge(foot, 0.3, 0.35, [0.95, 0.92, 0.86]); }
      }
      // the roof: tiled and pitched on a small four-sided house, else flat behind a low wall, with its lift housing
      if (kind === "belle" && m === 4 && l === "belle") { const h = Math.min(3.2, Math.sqrt(Math.abs(area) / 2) * 0.18); for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], e = 1.04, q = v => [cx + (v[0] - cx) * e, cz + (v[1] - cz) * e], A = q(a), B = q(b); this._tri("solid", [A[0], y1 + 0.1, A[1], B[0], y1 + 0.1, B[1], cx, y1 + h, cz], s.r.map(c => c * (0.88 + 0.08 * i))); } }
      else { this._flat(p, y1 + 0.02, s.r); if (Math.abs(area) > 500 && m < 9 && l !== "casino") this._box(cx, cz, 1, 0, 6, 4, y1, y1 + 2.6, shade); }
      if (l === "casino") this._casino(it, y1, cx, cz, s);
    });
  }
  // The casino: two towers with green copper caps at the ends of the front that looks across the square, and a clock gable between.
  _casino(it, y1, cx, cz, s) {
    // the front is the stretch of wall, about 45 m, nearest the middle of the square (mapped)
    const p = it.p, sq = [505, -510]; let best = null, bd = Infinity;
    for (const a of p) for (const b of p) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 38 || l > 48) continue; const d = Math.hypot(a[0] - sq[0], a[1] - sq[1]) + Math.hypot(b[0] - sq[0], b[1] - sq[1]); if (d < bd) { bd = d; best = [a, b, l]; } }
    if (!best) return; let [a, b, l] = best; const ax = (b[0] - a[0]) / l, az = (b[1] - a[1]) / l, green = [0.16, 0.38, 0.3], cream = [0.95, 0.85, 0.64], ins = (cx - a[0]) * -az + (cz - a[1]) * ax > 0 ? 4.5 : -4.5; a = [a[0] - az * ins, a[1] + ax * ins]; b = [b[0] - az * ins, b[1] + ax * ins];
    for (const e of [6, l - 6]) { const x = a[0] + ax * e, z = a[1] + az * e; this._box(x, z, ax, az, 5.4, 5.4, y1 - 4, y1 + 5.5, cream); this._box(x, z, ax, az, 6.2, 6.2, y1 + 5.5, y1 + 6.1, [1, 0.98, 0.92]);
      for (let k = 0; k < 4; k++) this._box(x + ax * (k < 2 ? 2.75 : -2.75) * (k % 2 ? 0 : 1) - az * (k % 2 ? (k < 2 ? 2.75 : -2.75) : 0), z + az * (k < 2 ? 2.75 : -2.75) * (k % 2 ? 0 : 1) + ax * (k % 2 ? (k < 2 ? 2.75 : -2.75) : 0), k % 2 ? ax : -az, k % 2 ? az : ax, 1.8, 0.1, y1 + 0.8, y1 + 4.4, [0.16, 0.2, 0.24]);
      this._cap(x, z, 2.9, y1 + 6.1, 4.2, green); }
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; this._box(x, z, ax, az, 7, 2, y1, y1 + 3.6, cream); this._cap(x, z, 1.3, y1 + 3.6, 1.8, green);
  }
  // a dome of eight sides with a finial
  _cap(x, z, r, y, h, c) { const N = 8, ring = [[1, 0], [0.96, 0.3], [0.75, 0.62], [0.4, 0.85], [0.08, 1]]; for (let j = 0; j < 4; j++) for (let k = 0; k < N; k++) { const a = k / N * 6.283 + 0.39, b = (k + 1) / N * 6.283 + 0.39, [r0, h0] = ring[j], [r1, h1] = ring[j + 1], f = 0.85 + 0.2 * (k % 2); this._quad("solid", [x + Math.cos(a) * r * r0, y + h * h0, z + Math.sin(a) * r * r0, x + Math.cos(b) * r * r0, y + h * h0, z + Math.sin(b) * r * r0, x + Math.cos(b) * r * r1, y + h * h1, z + Math.sin(b) * r * r1, x + Math.cos(a) * r * r1, y + h * h1, z + Math.sin(a) * r * r1], c.map(q => q * f)); } this._box(x, z, 1, 0, 0.12, 0.12, y + h, y + h + 1.4, [0.85, 0.7, 0.3]); }
  // A church (the chapel of Sainte-Dévote among them): pale walls, a tiled gable along its length, a bell tower at the end nearest the road.
  _church(it, y0, yT, cx, cz) {
    const p = it.p, m = p.length, cream = [0.92, 0.8, 0.58], tile = [0.45, 0.18, 0.1]; let ax = 1, az = 0, best = 0;
    for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ax = (b[0] - a[0]) / l; az = (b[1] - a[1]) / l; } }
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const q of p) { const u = (q[0] - cx) * ax + (q[1] - cz) * az, v = -(q[0] - cx) * az + (q[1] - cz) * ax; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const H = Math.min(9, 4.5 + (v1 - v0) * 0.35), y1 = yT + H, at = (u, v) => [cx + ax * u - az * v, cz + az * u + ax * v];
    for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]); this._quad("solid", [a[0], y0 - 1.5, a[1], b[0], y0 - 1.5, b[1], b[0], y1, b[1], a[0], y1, a[1]], cream);
      const n = Math.floor(l / 4.5), dx = (b[0] - a[0]) / (l || 1), dz = (b[1] - a[1]) / (l || 1); for (let k = 0; k < n; k++) { const e = (k + 0.5) * l / n; this._box(a[0] + dx * e, a[1] + dz * e, dx, dz, 1.0, 0.16, yT + 2.2, yT + H * 0.75, [0.2, 0.26, 0.34]); } }
    const mv = (v0 + v1) / 2, rise = (v1 - v0) * 0.32, A = at(u0, v0), B = at(u1, v0), C = at(u1, v1), D = at(u0, v1), E = at(u0, mv), F = at(u1, mv);
    this._quad("solid", [A[0], y1, A[1], B[0], y1, B[1], F[0], y1 + rise, F[1], E[0], y1 + rise, E[1]], tile); this._quad("solid", [D[0], y1, D[1], C[0], y1, C[1], F[0], y1 + rise, F[1], E[0], y1 + rise, E[1]], tile.map(c => c * 0.88));
    this._tri("solid", [A[0], y1, A[1], D[0], y1, D[1], E[0], y1 + rise, E[1]], cream); this._tri("solid", [B[0], y1, B[1], C[0], y1, C[1], F[0], y1 + rise, F[1]], cream);
    const i = this.w.nearestOnPath(cx, cz), sg = ((this.w.px[i] - cx) * ax + (this.w.pz[i] - cz) * az) > 0 ? u1 - 2 : u0 + 2, T = at(sg, v0 + 1.9), th = y1 + rise + 4.5;
    this._box(T[0], T[1], ax, az, 3.6, 3.6, y0 - 1.5, th, cream); for (const d of [1, -1]) { this._box(T[0] + ax * 1.8 * d, T[1] + az * 1.8 * d, -az, ax, 1.1, 0.12, th - 3, th - 0.9, [0.12, 0.13, 0.15]); this._box(T[0] - az * 1.8 * d, T[1] + ax * 1.8 * d, ax, az, 1.1, 0.12, th - 3, th - 0.9, [0.12, 0.13, 0.15]); }
    this._cap(T[0], T[1], 2.5, th, 3.2, tile);
  }

  // --- the race: grandstands on scaffolding, rows of seats climbing away from the road with people in them
  _stands(list) {
    const deck = [0.62, 0.64, 0.67], seat = [0.2, 0.33, 0.55], steel = [0.72, 0.74, 0.77];
    for (const st of list) {
      const rows = Math.round(st.d / 0.82), n = st.f.length, base = st.y + 1.3, up = 0.44, at = (i, r) => { const k = r / rows; return [st.f[i][0] + (st.b[i][0] - st.f[i][0]) * k, st.f[i][1] + (st.b[i][1] - st.f[i][1]) * k]; };
      let run = 0; const low = i => Math.min(this.w.height(st.f[i][0], st.f[i][1]), this.w.height(st.b[i][0], st.b[i][1])) - 0.5, hi = base + rows * up;
      for (let i = 0; i + 1 < n; i++) {
        const l = Math.hypot(st.f[i + 1][0] - st.f[i][0], st.f[i + 1][1] - st.f[i][1]), g = Math.min(low(i), low(i + 1)), A = at(i, 0), B = at(i + 1, 0), C = at(i + 1, rows), D = at(i, rows), aisle = i % 5 === 4;
        this._quad("solid", [A[0], st.y - 0.6, A[1], B[0], st.y - 0.6, B[1], B[0], base, B[1], A[0], base, A[1]], i % 6 < 3 ? [0.55, 0.05, 0.05] : [0.7, 0.71, 0.72]);
        this._quad("solid", [D[0], hi - 1.2, D[1], C[0], hi - 1.2, C[1], C[0], hi + 1.1, C[1], D[0], hi + 1.1, D[1]], [0.8, 0.82, 0.84]);
        for (let r = 0; r < rows; r++) { const y = base + r * up, a = at(i, r), b = at(i + 1, r), c = at(i + 1, r + 1), d = at(i, r + 1);
          this._quad("solid", [a[0], y, a[1], b[0], y, b[1], c[0], y, c[1], d[0], y, d[1]], deck); this._quad("solid", [d[0], y, d[1], c[0], y, c[1], c[0], y + up, c[1], d[0], y + up, d[1]], aisle ? deck : seat);
          if (!aisle) { const e = at(i, r + 0.6), f = at(i + 1, r + 0.6), u = ((run / 16 + r * 0.379) % 1); this._quad("crowd", [e[0], y + 0.05, e[1], f[0], y + 0.05, f[1], f[0], y + 1.05, f[1], e[0], y + 1.05, e[1]], undefined, [u, 0, u + l / 16, 0, u + l / 16, 1, u, 1]); } }
        run += l;
        // the scaffold under it: legs every other bay, front, middle and back, and a cross brace along the back
        if (i % 2 === 0) for (const r of [0.05, rows * 0.5, rows * 0.97]) { const q = at(i, r); this._box(q[0], q[1], 1, 0, 0.14, 0.14, g, base + r * up, steel); }
        if (i % 2 === 0) { const y = hi - 1.2, dx = (C[0] - D[0]) / l * 0.07, dz = (C[1] - D[1]) / l * 0.07; this._quad("solid", [D[0] - dx, st.y, D[1] - dz, D[0] + dx, st.y, D[1] + dz, C[0] + dx, y, C[1] + dz, C[0] - dx, y, C[1] - dz], steel); }
        if (st.r) { const a = at(i, rows + 0.4), b = at(i + 1, rows + 0.4), c = at(i + 1, rows * 0.35), d = at(i, rows * 0.35); this._quad("solid", [a[0], hi + 2.7, a[1], b[0], hi + 2.7, b[1], c[0], hi + 3.5, c[1], d[0], hi + 3.5, d[1]], [0.72, 0.73, 0.75]); if (i % 3 === 0) this._box(a[0], a[1], 1, 0, 0.18, 0.18, hi - 1, hi + 2.8, steel); }
      }
      for (const i of [0, n - 1]) { const a = at(i, 0), d = at(i, rows); this._quad("solid", [a[0], base - 0.7, a[1], d[0], hi - 0.7, d[1], d[0], hi + 1.1, d[1], a[0], base + 1.1, a[1]], [0.7, 0.71, 0.73]); }
    }
  }
  // --- the pit lane: its road, edge lines, the wall on the harbour side; the pit building with its garages open to the lane
  _pits(pit) {
    const w = this.w, q = w.pit, n = q.n, tx = [], tz = []; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), l = Math.hypot(q.x[b] - q.x[a], q.z[b] - q.z[a]) || 1; tx.push((q.x[b] - q.x[a]) / l); tz.push((q.z[b] - q.z[a]) / l); }
    const at = (i, o) => [q.x[i] - tz[i] * o, q.z[i] + tx[i] * o], H = q.half, y = i => q.y[i] + 0.06, white = [0.92, 0.92, 0.9], off = (i, o) => { const a = at(i, o); return !w.onLap(a[0], a[1], -0.6); };
    const strip = (mat, i, o0, o1, dy, c) => { const a = at(i, o0), b = at(i, o1), d = at(i + 1, o0), e = at(i + 1, o1); this._quad(mat, [a[0], y(i) + dy, a[1], b[0], y(i) + dy, b[1], e[0], y(i + 1) + dy, e[1], d[0], y(i + 1) + dy, d[1]], c); };
    for (let i = 0; i + 1 < n; i++) {
      for (let k = -2; k < 2; k++) if (off(i, H / 2 * k) && off(i, H / 2 * (k + 1)) && off(i + 1, H / 2 * k) && off(i + 1, H / 2 * (k + 1))) strip("lane", i, H / 2 * k, H / 2 * (k + 1), 0);
      if (off(i, 0) && off(i + 1, 0)) { if (off(i, H - 0.5)) strip("paint", i, H - 0.6, H - 0.48, 0.015, white); if (off(i, -H)) strip("paint", i, -1.1, -0.95, 0.015, white); }
      // walls: concrete, a metre high; none where the lane still shares the lap's road, nor in front of the garages
      for (const sd of [-1, 1]) { const a = at(i, sd * (H + 0.05)), b = at(i + 1, sd * (H + 0.05)); if (w.onLap(a[0], a[1], 0.1) || w.onLap(b[0], b[1], 0.1)) continue; if (sd < 0 && this._housed(pit.house, a)) continue;
        const c = at(i, sd * (H + 0.35)), d = at(i + 1, sd * (H + 0.35)), col = i % 6 < 3 ? [0.68, 0.68, 0.66] : [0.6, 0.6, 0.59]; this._quad("solid", [a[0], y(i) - 0.3, a[1], b[0], y(i + 1) - 0.3, b[1], b[0], y(i + 1) + 0.95, b[1], a[0], y(i) + 0.95, a[1]], col); this._quad("solid", [a[0], y(i) + 0.95, a[1], b[0], y(i + 1) + 0.95, b[1], d[0], y(i + 1) + 0.95, d[1], c[0], y(i) + 0.95, c[1]], col); this._quad("solid", [c[0], y(i) - 0.6, c[1], d[0], y(i + 1) - 0.6, d[1], d[0], y(i + 1) + 0.95, d[1], c[0], y(i) + 0.95, c[1]], col); }
    }
    const h = pit.house, m = h.f.length, G = 4.3, U = 8.4, wallc = [0.8, 0.81, 0.83]; let run = 0;
    for (let i = 0; i + 1 < m; i++) {
      const a = h.f[i], b = h.f[i + 1], c = h.b[i + 1], d = h.b[i], y0 = h.y[i], y1 = h.y[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [run / 24, (run + l) / 24]; run += l;
      const o = [(a[0] - d[0]) / 10, (a[1] - d[1]) / 10], A = [a[0] + o[0] * 2.2, a[1] + o[1] * 2.2], B = [b[0] + o[0] * 2.2, b[1] + o[1] * 2.2];
      this._quad("garage", [a[0], y0 - 0.2, a[1], b[0], y1 - 0.2, b[1], b[0], y1 + G, b[1], a[0], y0 + G, a[1]], undefined, [u[0], 0, u[1], 0, u[1], 1, u[0], 1]);
      this._quad("plain", [a[0], y0 + G, a[1], b[0], y1 + G, b[1], b[0], y1 + U, b[1], a[0], y0 + U, a[1]], wallc, [u[0] * 3, 0.42, u[1] * 3, 0.42, u[1] * 3, 0.98, u[0] * 3, 0.98]);
      this._quad("plain", [d[0], y0 - 1.5, d[1], c[0], y1 - 1.5, c[1], c[0], y1 + U, c[1], d[0], y0 + U, d[1]], wallc, [u[0] * 3, 0, u[1] * 3, 0, u[1] * 3, 1.5, u[0] * 3, 1.5]);
      this._quad("solid", [A[0], y0 + U, A[1], B[0], y1 + U, B[1], c[0], y1 + U, c[1], d[0], y0 + U, d[1]], [0.6, 0.62, 0.64]); this._quad("solid", [A[0], y0 + U - 0.4, A[1], B[0], y1 + U - 0.4, B[1], B[0], y1 + U, B[1], A[0], y0 + U, A[1]], [0.75, 0.16, 0.14]); this._quad("solid", [A[0], y0 + U - 0.4, A[1], B[0], y1 + U - 0.4, B[1], b[0], y1 + U - 0.4, b[1], a[0], y0 + U - 0.4, a[1]], [0.7, 0.71, 0.73]);
    }
    for (const i of [0, m - 1]) { const a = h.f[i], d = h.b[i], y0 = h.y[i]; this._quad("plain", [a[0], y0 - 1.5, a[1], d[0], y0 - 1.5, d[1], d[0], y0 + U, d[1], a[0], y0 + U, a[1]], wallc, [0, 0, 1.4, 0, 1.4, 1.5, 0, 1.5]); }
  }
  _housed(h, a) { for (const q of h.f) if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 1.8) return true; return false; }

  // --- along the barriers
  _side(sd, o, i) { const L = this.lap, h = sd * (L.HW(i) + L.RO + o); return [L.px[i] - L.tz[i] * h, L.pz[i] + L.tx[i] * h]; }
  _fences() {
    const L = this.lap, tun = this.P.tunnel || [], done = new Set();
    for (const [s0, s1, sd] of this.P.fence || []) for (let i = 0; i + 1 < L.n; i++) {
      const s = L.ps[i]; if (s < s0 || s > s1 || done.has(i * 2 + (sd > 0)) || tun.some(t => s > t[0] - 3 && s < t[1] + 1)) continue; done.add(i * 2 + (sd > 0));
      const a = this._side(sd, 0.2, i), b = this._side(sd, 0.2, i + 1); if (this.w.pitAt(a[0], a[1], 0.5) >= 0 || this.w.pitAt(b[0], b[1], 0.5) >= 0) continue;
      const y0 = L.Y(i), y1 = L.Y(i + 1), H = 3.4; this._quad("fence", [a[0], y0 + 0.8, a[1], b[0], y1 + 0.8, b[1], b[0], y1 + H, b[1], a[0], y0 + H, a[1]], undefined, [s / 1.2, 0, (s + 2) / 1.2, 0, (s + 2) / 1.2, 2.2, s / 1.2, 2.2]);
      if (i % 2 === 0) this._box(a[0], a[1], L.tx[i], L.tz[i], 0.08, 0.08, y0, y0 + H, [0.6, 0.62, 0.65]); }
  }
  _blocks() {
    const L = this.lap; for (const [s0, s1, sd] of this.P.blocks || []) for (let i = 0; i + 1 < L.n; i++) { const s = L.ps[i]; if (s < s0 || s > s1) continue; const a = this._side(sd, 0.55, i); if (this.w.pitAt(a[0], a[1], 1) >= 0) continue; this._box(a[0], a[1], L.tx[i], L.tz[i], 1.92, 0.6, L.Y(i) - 0.2, L.Y(i) + 1.15, i % 2 ? [0.78, 0.14, 0.12] : [0.93, 0.93, 0.92]); }
  }
  _lamps() {
    for (const [x, z, yaw] of this.P.lamps || []) { const y = this.w.height(x, z), dx = Math.sin(yaw), dz = Math.cos(yaw), iron = [0.16, 0.2, 0.19]; this._box(x, z, 1, 0, 0.34, 0.34, y - 0.3, y + 0.9, iron); this._box(x, z, 1, 0, 0.13, 0.13, y + 0.9, y + 6.6, iron); this._box(x + dx * 0.7, z + dz * 0.7, dx, dz, 1.6, 0.08, y + 6.3, y + 6.4, iron); this._box(x + dx * 1.4, z + dz * 1.4, 1, 0, 0.36, 0.36, y + 5.75, y + 6.3, [1, 0.96, 0.82]); }
  }
  // twenty painted grid slots behind the start line, two by two, one side eight metres behind the other
  _grid() {
    const L = this.lap, n0 = this.w.px.length, len = L.ps[n0 - 1], c = [0.93, 0.93, 0.9];
    for (let k = 0; k < 20; k++) { const s = len - 6 - k * 8; let i = n0 - 1; while (i > 0 && L.ps[i] > s) i--; const sd = k % 2 ? 1 : -1, px = L.px[i], pz = L.pz[i], tx = L.tx[i], tz = L.tz[i], o = sd * L.HW(i) * 0.48;
      const rect = (f0, f1, r0, r1) => { const q = (f, r) => [px + tx * f - tz * (o + r), pz + tz * f + tx * (o + r)], y = r => L.Y(i) + 0.085 + L.bank(i) * (o + r), a = q(f0, r0), b = q(f0, r1), d = q(f1, r1), e = q(f1, r0); this._quad("paint", [a[0], y(r0), a[1], b[0], y(r1), b[1], d[0], y(r1), d[1], e[0], y(r0), e[1]], c); };
      rect(0, 0.18, -1.15, 1.15); rect(-1.1, 0, -1.15, -1.0); rect(-1.1, 0, 1.0, 1.15); }
  }
  _trees() {
    const T = townTrees(this.time), list = this.P.trees || [], R = rng(41); this.own.push(T.mat, T.depth); this.groves = [];
    T.kinds.forEach((g, k) => { const at = list.filter(q => q[2] === k); if (!at.length) { g.near.dispose(); g.far.dispose(); return; }
      const M = at.map(q => new THREE.Matrix4().compose(new THREE.Vector3(q[0], this.w.height(q[0], q[1]) - 0.1, q[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.283), new THREE.Vector3().setScalar(0.85 + R() * 0.4)));
      const make = geo => { const im = new THREE.InstancedMesh(geo, T.mat, at.length); im.customDepthMaterial = T.depth; im.frustumCulled = false; im.count = 0; this.t.group.add(im); return im; }; const near = make(g.near), far = make(g.far); near.castShadow = true; this.groves.push({ at, M, near, far, kind: ["palm", "oak", "stonepine"][k] }); });
    this._lod(this.w.px[0], this.w.pz[0]);
    if (this.t.high) scannedTrees(this.groves.map(g => ({ type: g.kind, near: g.near, far: g.far })), this.time, () => this.gone, this.own);
  }
  _lod(x, z) { this.lx = x; this.lz = z; for (const g of this.groves) { let a = 0, b = 0; g.at.forEach((q, i) => { if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < 8100) g.near.setMatrixAt(a++, g.M[i]); else g.far.setMatrixAt(b++, g.M[i]); }); g.near.count = a; g.far.count = b; g.near.instanceMatrix.needsUpdate = g.far.instanceMatrix.needsUpdate = true; } }
  update(dt, x, z) { this.time.value += dt; if (Math.hypot(x - this.lx, z - this.lz) > 20) this._lod(x, z); }
  dispose() { this.gone = true; for (const m of this.own) { if (m.map) m.map.dispose(); m.dispose(); } }
}
