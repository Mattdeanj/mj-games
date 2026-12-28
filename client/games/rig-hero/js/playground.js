// The Playground (trail p1): what the game adds to the ground tools/rig-hero/playground.mjs lays out.
// It is a place to roam, not a trail: nothing ends the run, "Back to trail" just sets the rig upright, and the Go to
// list puts it down at any spot. Obstacles have a start and an end: drive one to the other without help and it is
// conquered (kept in the logbook like a trail's). Laps of the oval are timed from the line.
// Drawn here: the oval's surface and start gantry, a sign at every spot, the camp, a grandstand, a dock, hot-air
// balloons and the snow peaks on the skyline. Everything comes from `meta.play`.
import * as THREE from "../vendor/three.module.min.js";
import { PlayMap } from "./play-map.js";
import { rigStats } from "./stats.js";

export const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const lapTime = t => Math.floor(t / 60) + ":" + (t % 60 < 10 ? "0" : "") + (t % 60).toFixed(2);
const level = n => "Difficulty " + n + (n > 5 ? ", past the trail scale" : " of 5");
export const pips = n => "◆".repeat(n) + "◇".repeat(Math.max(0, 5 - n));
// Things to tick off, listed under the places on the Go to list.
const GOALS = [["lap50", "Lap the oval in under 50 seconds"], ["moon", "Clear the Moon Shot gap and land it"], ["kahuna", "Summit Big Kahuna on street pressure"], ["wall", "Conquer The Wall"],
  ["back", "Conquer all four on Devil's Backbone"], ["five", "Conquer every five and six-diamond obstacle"], ["jump", "Jump 150 feet off the mega ramp"], ["rti", "Score 600 on the flex ramp"], ["steps", "Climb 5 steps of the pyramid"],
  ["teeter", "Cross the teeter-totter without falling off"], ["rally", "Run the rally loop in under 1:20"], ["hill", "Top the 30 degree hill climb"], ["crush", "Flatten all eight cars"]];

const CSS = `
.is-play .t-bar, .is-play .t-skip:not(.t-goto) { display: none !important; }
.t-goto { white-space: nowrap; }
.playlist { position: absolute; z-index: 30; top: calc(50px + var(--safe-t)); left: calc(8px + var(--safe-l)); width: min(330px, calc(100vw - 16px - var(--safe-l) - var(--safe-r))); max-height: min(70vh, 520px); overflow-y: auto; -webkit-overflow-scrolling: touch;
  padding: 8px; border-radius: 12px; background: rgba(16, 14, 11, .94); border: 1px solid var(--line); color: var(--bone); box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
.playlist h3 { margin: 2px 4px 8px; font: 700 13px/1.2 var(--display); letter-spacing: .06em; text-transform: uppercase; color: var(--amber); display: flex; justify-content: space-between; align-items: center; }
.playlist h3 button { font: 700 12px/1 var(--display); color: var(--ink); background: var(--amber); border: 0; border-radius: 6px; padding: 7px 10px; min-height: 30px; cursor: pointer; }
.playlist .spot { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; width: 100%; text-align: left; margin: 0 0 5px; padding: 8px 10px; min-height: 44px; border-radius: 8px; border: 1px solid var(--line); background: var(--panel); color: var(--bone); font: 600 14px/1.25 var(--body, inherit); cursor: pointer; }
.playlist .spot small { grid-column: 1 / -1; font-weight: 400; font-size: 12px; line-height: 1.3; color: #cfc6b3; }
.playlist .spot i { font-style: normal; font-size: 12px; color: var(--amber); white-space: nowrap; }
.playlist .spot i.done { color: #8fdc9a; }
.playlist .spot:active { background: #3a342b; }
.playlist h3 span { display: flex; gap: 6px; }
.playlist h4 { margin: 12px 4px 6px; font: 700 12px/1.2 var(--display); letter-spacing: .06em; text-transform: uppercase; color: var(--amber); }
.playlist .goal { display: flex; gap: 8px; align-items: baseline; margin: 0 0 4px; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--line); font-size: 13px; line-height: 1.3; color: #e6dcc8; }
.playlist .goal b { flex: none; width: 1.1em; color: #6f675a; } .playlist .goal.done b { color: #8fdc9a; } .playlist .goal.done { color: #bfe6c4; }
`;

// Painted boxes and cylinders gathered into one mesh.
export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.m = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion(); this.c = new THREE.Color(); }
  add(geo, x, y, z, color, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(this.m.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, "YXZ")), new THREE.Vector3(1, 1, 1)));
    const p = g.attributes.position.array, n = g.attributes.normal.array; this.c.set(color);
    for (let i = 0; i < p.length; i += 3) { this.pos.push(p[i], p[i + 1], p[i + 2]); this.nor.push(n[i], n[i + 1], n[i + 2]); this.col.push(this.c.r, this.c.g, this.c.b); }
    g.dispose(); if (g !== geo) geo.dispose();
  }
  box(w, h, d, x, y, z, color, ry, rx, rz) { this.add(new THREE.BoxGeometry(w, h, d), x, y, z, color, ry, rx, rz); }
  cyl(r0, r1, h, x, y, z, color, seg = 8, rx, rz) { this.add(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, color, 0, rx, rz); }
  mesh(mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
  }
}
export function board(text, sub, color, size = 58) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128; const g = c.getContext("2d");
  g.fillStyle = color; g.fillRect(0, 0, 512, 128); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, 512, 10); g.fillRect(0, 118, 512, 10);
  g.fillStyle = "#1b1c1e"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 " + size + "px Georgia, serif"; g.fillText(text, 256, sub ? 52 : 66, 490);
  if (sub) { g.font = "600 30px Georgia, serif"; g.fillText(sub, 256, 98, 490); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const ROAD_LIFT = 0.05;      // how far over the ground the loop road is drawn, m
export class Playground {
  constructor(game) {
    const g = this.g = game, w = this.w = g.world, P = this.P = w.meta.play, scene = g.scene;
    this.spots = P.spots; this.title = P.title || "The Playground"; this.goals = GOALS; this.doneKey = "playDone"; this.group = new THREE.Group(); scene.add(this.group); this.tex = []; this.mats = []; this.solid = []; this.t = 0;
    this.armed = null; this.away = new Set(); this.lapOn = false; this.lapT = 0; this.prevS = g.s; this.tip = 9;
    const save = g.app.save || {}; this.best = (save.playLap || {})[g.rig.id] || 0;
    if (g.app.logStart) g.app.logStart(g.trailId, this.spots.filter(s => s.ex != null).map(s => s.name));
    if (g.markers && g.markers.group && !P.town) g.markers.group.visible = false;       // no trail to mark (a town has a way through it, and keeps the orange line)
    this.matKit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }); this.mats.push(this.matKit);
    this.bests = ((save.playBest || {})[g.rig.id]) || {}; this.cur = {};
    this._road(); this._signs(); this._camp(); this._backbone(); this._stand(); this._dock(); this._balloons(); this._peaks(); this._structs(); this._extras();
    this._ui();
    if (save[this.nightKey || "playNight"]) this.night(true, true);
    this.map = new PlayMap(g, this);
  }

  // ---------------------------------------------------------------- what is drawn
  _tex(t) { this.tex.push(t); return t; }
  _mat(m) { this.mats.push(m); return m; }
  // The oval's surface: lane lines on asphalt, laid on the banked ground.
  _road() {
    const w = this.w, hw = this.P.oval.hw, n = w.px.length, px = w.px, pz = w.pz, ACROSS = 8;
    let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d");
    x.fillStyle = "#34353a"; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) { const v = 36 + R() * 40 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v + 3) + ",.55)"; x.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2); }
    const gr = x.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0.1, "rgba(0,0,0,0)"); gr.addColorStop(0.45, "rgba(0,0,0,.2)"); gr.addColorStop(0.9, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
    x.fillStyle = "#e3b23a"; x.fillRect(10, 0, 8, 512);                     // yellow on the inside
    x.fillStyle = "#e9e9e4"; x.fillRect(494, 0, 8, 512); x.fillRect(170, 0, 5, 256); x.fillRect(337, 0, 5, 256);      // white outside, dashes between lanes
    const tex = this._tex(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
    const mat = this.road = this._mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    // the road is drawn a little over the ground it lies on: a rig's model is stood on it, wheel by wheel (World.shown).
    // Only the oval is: the apron and the pads are asphalt too, with nothing laid on them.
    { const O = this.P.oval; w.walkY = (x, z) => Math.abs(Math.hypot(Math.max(Math.abs(x) - O.a, 0), z) - O.r) <= O.hw ? w.height(x, z) + ROAD_LIFT : NaN; }
    const m = n + 1, pos = new Float32Array(m * (ACROSS + 1) * 3), uv = new Float32Array(m * (ACROSS + 1) * 2), idx = [];
    for (let k = 0; k < m; k++) {
      const i = k % n, a = (i + n - 1) % n, b = (i + 1) % n, dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l;
      for (let j = 0; j <= ACROSS; j++) {
        // j = 0 is the inside edge: the lap runs anticlockwise, so the inside is on the left
        const o = (j / ACROSS * 2 - 1) * hw, q = k * (ACROSS + 1) + j, X = px[i] - tz * o, Z = pz[i] + tx * o;
        pos[q * 3] = X; pos[q * 3 + 1] = w.height(X, Z) + ROAD_LIFT; pos[q * 3 + 2] = Z; uv[q * 2] = j / ACROSS; uv[q * 2 + 1] = k * 2 / 9;
        if (k && j) { const p0 = q - ACROSS - 2, p1 = q - ACROSS - 1; idx.push(p0, p1, q - 1, p1, q, q - 1); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, mat); road.receiveShadow = true; this.group.add(road);
    // the line, and a gantry over it
    const li = 5, a = li - 1, b = li + 1, dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz), tx = dx / l, tz = dz / l, y = w.height(px[li], pz[li]);
    this.lineS = w.ps[li];
    const cq = document.createElement("canvas"); cq.width = 256; cq.height = 32; const q = cq.getContext("2d");
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { q.fillStyle = (i + j) % 2 ? "#111" : "#f2f2ee"; q.fillRect(i * 16, j * 16, 16, 16); }
    const ct = this._tex(new THREE.CanvasTexture(cq)); ct.colorSpace = THREE.SRGBColorSpace;
    { // a chequered band across the road, lying on its cross slope
      const lp = [], lu = [], N = 8;
      for (let r = 0; r < 2; r++) for (let j = 0; j <= N; j++) { const o = (j / N * 2 - 1) * hw, X = px[li] + tx * r * 1.3 - tz * o, Z = pz[li] + tz * r * 1.3 + tx * o; lp.push(X, w.height(X, Z) + 0.07, Z); lu.push(j / N, r); }
      const li2 = []; for (let j = 0; j < N; j++) li2.push(j, j + 1, N + 1 + j, j + 1, N + 2 + j, N + 1 + j);
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("uv", new THREE.Float32BufferAttribute(lu, 2)); lg.setIndex(li2); lg.computeVertexNormals();
      this.group.add(new THREE.Mesh(lg, this._mat(new THREE.MeshStandardMaterial({ map: ct, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 })))); }
    const K = new Kit(), span = hw + 2.2, top = y + 6.4;
    for (const sd of [-1, 1]) { const X = px[li] - tz * span * sd, Z = pz[li] + tx * span * sd, gy = w.height(X, Z); K.cyl(0.16, 0.2, top - gy + 0.4, X, (top + gy) / 2, Z, "#2b2d31", 8); this.solid.push([X, Z, 0.35]); }
    K.box(0.3, 0.9, span * 2 + 0.6, px[li], top, pz[li], "#2b2d31", Math.atan2(-tz, tx));
    this.group.add(K.mesh(this.matKit));
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 + 2, 1.5), this._mat(new THREE.MeshBasicMaterial({ map: this._tex(board("THE PLAYGROUND", "START · FINISH · ONE MILE", "#e0a33a")), side: THREE.DoubleSide })));
    ban.position.set(px[li] - tx * 0.2, top, pz[li] - tz * 0.2); ban.rotation.y = Math.atan2(-tx, -tz); this.group.add(ban);
  }
  // A sign at each spot, on the right of the way in, and the grade painted on posts along the fin.
  _signs() {
    const w = this.w, K = new Kit();
    const sign = (x, z, hd, text, sub, color, size) => {
      const y = w.height(x, z); K.cyl(0.07, 0.09, 2.7, x, y + 1.2, z, "#5a4632", 6);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), this._mat(new THREE.MeshBasicMaterial({ map: this._tex(board(text, sub, color, size)), side: THREE.DoubleSide })));
      b.position.set(x, y + 2.5, z); b.rotation.y = -hd; this.group.add(b);
    };
    for (const s of this.spots) {
      if (s.id === "oval") continue;
      const side = s.ex != null ? 5.2 : 4.2;
      sign(s.x + Math.cos(s.hd) * side + Math.sin(s.hd) * 3, s.z + Math.sin(s.hd) * side - Math.cos(s.hd) * 3, s.hd, s.name.toUpperCase(), s.rating ? pips(s.rating) : "", s.rating >= 4 ? "#d9783f" : "#d8c9a3", 50);
    }
    const F = this.P.fin;
    for (const [z, deg] of [[44, 25], [18, 30], [-10, 35], [-36, 40], [-62, 45]]) { const ww = F.h / Math.tan(deg * Math.PI / 180); sign(F.x - ww - 3.5, z + 5.5, Math.PI / 2, deg + "°", "", "#d8c9a3", 76); }
    this.group.add(K.mesh(this.matKit));
  }
  // The camp in the middle: a shelter with tables, a fire ring, flags, tents and a string of lights.
  _camp() {
    const w = this.w, K = new Kit(), y0 = w.height(0, -9), wood = "#6b4a2e", dark = "#4a3422";
    // shelter, 10 m by 6 m, open sides
    for (const sx of [-5, 0, 5]) for (const sz of [-12, -6]) { K.box(0.24, 3.2, 0.24, sx, y0 + 1.6, sz, wood); this.solid.push([sx, sz, 0.3]); }
    K.box(10.6, 0.2, 0.24, 0, y0 + 3.2, -12, dark); K.box(10.6, 0.2, 0.24, 0, y0 + 3.2, -6, dark); K.box(10.8, 0.22, 0.22, 0, y0 + 4.25, -9, dark);
    for (const sd of [-1, 1]) K.box(11.2, 0.1, 3.6, 0, y0 + 3.72, -9 + sd * 1.62, "#3d5a45", 0, sd * 0.34);
    for (const tx of [-3, 3]) { K.box(2.2, 0.08, 0.85, tx, y0 + 0.76, -9, wood); for (const sd of [-1, 1]) { K.box(2.2, 0.06, 0.3, tx, y0 + 0.45, -9 + sd * 0.75, wood); K.box(0.08, 0.76, 1.6, tx + sd * 0.9, y0 + 0.38, -9, dark); } }
    // fire ring with log seats
    const fx = 9, fz = 7, fy = w.height(fx, fz); this.fire = [fx, fy, fz];
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; K.box(0.34, 0.26, 0.26, fx + Math.cos(a) * 0.75, fy + 0.12, fz + Math.sin(a) * 0.75, "#7c7770", -a + 1.57); }
    for (let i = 0; i < 3; i++) K.cyl(0.07, 0.07, 0.9, fx, fy + 0.22, fz, "#2c211a", 6, 1.2, i * 2.1);
    for (let i = 0; i < 4; i++) { const a = 0.4 + i * 1.57; K.cyl(0.2, 0.2, 1.7, fx + Math.cos(a) * 2.3, fy + 0.2, fz + Math.sin(a) * 2.3, wood, 8, Math.PI / 2, 0); }
    this.solid.push([fx, fz, 1.0]);
    const cone = (r, h, col, op) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10, 1, true).translate(0, h / 2, 0), this._mat(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }))); return m; };
    this.flame = new THREE.Group(); this.flame.add(cone(0.42, 1.2, 0xff5a12, 0.55), cone(0.28, 0.9, 0xffb040, 0.75), cone(0.14, 0.6, 0xfff0c8, 0.9)); this.flame.position.set(fx, fy + 0.15, fz); this.group.add(this.flame);
    this.glow = new THREE.PointLight(0xff8a3a, 26, 22, 2); this.glow.position.set(fx, fy + 0.9, fz); this.group.add(this.glow);
    // tents
    for (const [tx, tz, col, ry] of [[-15, -3, "#c8553a", 0.5], [-17, 6, "#3f7f9a", -0.3], [16, -4, "#d9a83a", 2.2]]) { const ty = w.height(tx, tz); this.add4(K, tx, ty, tz, col, ry); this.solid.push([tx, tz, 1.3]); }
    // flag poles
    this.flags = [];
    [["#c8553a", -9], ["#e0a33a", -12], ["#3f7f9a", -15]].forEach(([col, px], k) => {
      const pz = 13, py = w.height(px, pz); K.cyl(0.05, 0.07, 7.4, px, py + 3.7, pz, "#c9ccd0", 8); this.solid.push([px, pz, 0.25]);
      const geo = new THREE.PlaneGeometry(2.6, 1.5, 10, 3).translate(1.3, 0, 0), f = new THREE.Mesh(geo, this._mat(new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.8 })));
      f.position.set(px, py + 6.5, pz); f.rotation.y = 0.5; f.castShadow = true; f.userData = { base: geo.attributes.position.array.slice(), ph: k * 1.7 }; this.group.add(f); this.flags.push(f);
    });
    // a string of lights from the shelter out to a pole by the fire
    const lp = [13, 3]; { const ly = w.height(lp[0], lp[1]); K.cyl(0.06, 0.08, 4.4, lp[0], ly + 2.2, lp[1], wood, 6); this.solid.push([lp[0], lp[1], 0.25]); }
    const bulbs = [], runs = [[[5, y0 + 3.3, -6], [lp[0], w.height(lp[0], lp[1]) + 4.3, lp[1]]], [[-5, y0 + 3.3, -6], [-9, w.height(-9, 13) + 5, 13]], [[5, y0 + 3.3, -6], [-5, y0 + 3.3, -6]]];
    for (const [a, b] of runs) { const n = Math.max(6, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.9)); for (let i = 1; i < n; i++) { const u = i / n; bulbs.push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * 0.7, a[2] + (b[2] - a[2]) * u); } }
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), this._mat(new THREE.MeshBasicMaterial({ color: 0xffd9a0 })), bulbs.length / 3), M = new THREE.Matrix4();
    for (let i = 0; i < bulbs.length / 3; i++) { M.makeTranslation(bulbs[i * 3], bulbs[i * 3 + 1], bulbs[i * 3 + 2]); im.setMatrixAt(i, M); } this.group.add(im);
    this.group.add(K.mesh(this.matKit));
  }
  // an A-frame tent: two sloped sides and a floor
  add4(K, x, y, z, col, ry) { for (const sd of [-1, 1]) K.box(2.6, 0.05, 1.9, x + Math.sin(ry) * sd * 0.62, y + 0.72, z + Math.cos(ry) * sd * 0.62, col, ry, sd * 0.86); K.box(2.6, 0.04, 2.3, x, y + 0.03, z, "#2e2a24", ry); }
  // Devil's Backbone: a timber gate at its foot, and a flag to reach at the top.
  _backbone() {
    const b = this.P.back; if (!b) return;
    const w = this.w, K = new Kit(), z = b.z + 2, y = w.height(b.x, z), fx = b.x + 7, fz = b.z - 216, fy = w.height(fx, fz);
    for (const sd of [-7, 7]) { const py = w.height(b.x + sd, z); K.cyl(0.24, 0.3, y + 6.6 - py, b.x + sd, (py + y + 6.6) / 2, z, "#4a3422", 8); this.solid.push([b.x + sd, z, 0.4]); }
    K.box(15.4, 0.4, 0.4, b.x, y + 6.4, z, "#4a3422");
    const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), this._mat(new THREE.MeshBasicMaterial({ map: this._tex(board("DEVIL'S BACKBONE", "PAST THE TRAIL SCALE", "#c8553a", 44)), side: THREE.DoubleSide })));
    s.position.set(b.x, y + 5.1, z + 0.1); this.group.add(s);
    K.cyl(0.05, 0.07, 7.4, fx, fy + 3.7, fz, "#c9ccd0", 8); this.solid.push([fx, fz, 0.25]);
    const geo = new THREE.PlaneGeometry(2.6, 1.5, 10, 3).translate(1.3, 0, 0), f = new THREE.Mesh(geo, this._mat(new THREE.MeshStandardMaterial({ color: "#c8553a", side: THREE.DoubleSide, roughness: 0.8 })));
    f.position.set(fx, fy + 6.5, fz); f.rotation.y = 0.5; f.castShadow = true; f.userData = { base: geo.attributes.position.array.slice(), ph: 2.3 }; this.group.add(f); this.flags.push(f);
    this.group.add(K.mesh(this.matKit));
  }
  // A covered grandstand outside the north straight.
  _stand() {
    const w = this.w, O = this.P.oval, K = new Kit(), z0 = -(O.r + O.hw + 15), len = 72, y0 = w.height(0, z0) + 0.2;
    for (let k = 0; k < 7; k++) { K.box(len, 0.45 * (k + 1), 0.9, 0, y0 + 0.225 * (k + 1), z0 - k * 0.9, k % 2 ? "#3a3d42" : "#4a4e55"); K.box(len - 0.6, 0.08, 0.42, 0, y0 + 0.45 * (k + 1) + 0.2, z0 - k * 0.9 - 0.1, ["#e0a33a", "#c8553a", "#3f7f9a"][k % 3]); }
    for (let x = -len / 2; x <= len / 2; x += 12) { K.box(0.22, 7.2, 0.22, x, y0 + 3.6, z0 - 6.6, "#2b2d31"); this.solid.push([x, z0 - 6.6, 0.4]); }
    K.box(len + 1, 0.14, 8.4, 0, y0 + 7.0, z0 - 2.9, "#3d5a45", 0, -0.1);
    for (let x = -len / 2 + 3; x <= len / 2; x += 6) this.solid.push([x, z0 - 3, 3.2]);
    // light masts round the oval
    for (const [x, z] of [[-O.a, -(O.r + O.hw + 9)], [O.a, -(O.r + O.hw + 9)], [-O.a, O.r + O.hw + 9], [O.a, O.r + O.hw + 9], [-(O.a + O.r + O.hw + 12), 0], [O.a + O.r + O.hw + 12, 0]]) {
      const y = w.height(x, z); K.cyl(0.14, 0.22, 16, x, y + 8, z, "#8d9299", 8); K.box(2.6, 1.1, 0.3, x, y + 16.3, z, "#e8e4d2", Math.atan2(-x, -z)); this.solid.push([x, z, 0.4]);
    }
    this.group.add(K.mesh(this.matKit));
  }
  // A dock on the lake's north shore, and two canoes pulled up on the beach.
  _dock() {
    const L = this.P.lake, K = new Kit(), x = L.x - 46, z0 = L.z - L.rz * Math.sqrt(1 - Math.pow(46 / L.rx, 2)) - 2, y = L.level + 0.55;
    K.box(2.6, 0.14, 19, x, y, z0 + 8.5, "#7a5a3c");
    for (let k = 0; k < 5; k++) for (const sd of [-1, 1]) K.cyl(0.11, 0.11, 2.6, x + sd * 1.2, y - 0.9, z0 + k * 4.4, "#4a3422", 6);
    for (let k = 0; k < 7; k++) this.solid.push([x, z0 + 1 + k * 2.8, 1.5]);
    for (const [cx, cz, col, ry] of [[L.x + 22, L.z - L.rz - 5, "#c8553a", 0.4], [L.x + 27, L.z - L.rz - 4, "#3f7f9a", 0.7]]) {
      const cy = this.w.height(cx, cz); K.add(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(2.4, 0.42, 0.45), cx, cy + 0.44, cz, col, ry); this.solid.push([cx, cz, 1.1]);
    }
    this.group.add(K.mesh(this.matKit));
  }
  // Hot-air balloons drifting over the valley.
  _balloons() {
    this.bal = [];
    const R = rnd(77), cols = [["#c8553a", "#f2e6c8"], ["#e0a33a", "#3f7f9a"], ["#3f7f9a", "#f2e6c8"], ["#7a4f9a", "#e0a33a"]];
    for (let k = 0; k < 4; k++) {
      const geo = new THREE.SphereGeometry(1, 16, 12), p = geo.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(cols[k][0]), b = new THREE.Color(cols[k][1]);
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), s = y < 0 ? 1 - 0.62 * y * y : 1; p.setXYZ(i, p.getX(i) * s * 9, y * (y < 0 ? 13 : 9.5), p.getZ(i) * s * 9);      // drawn in to a neck at the bottom
        const q = Math.floor((Math.atan2(p.getZ(i), p.getX(i)) / 6.2832 + 0.5) * 12 + 0.001) % 2 ? a : b; c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); geo.computeVertexNormals();
      const grp = new THREE.Group(), env = new THREE.Mesh(geo, this.matKit), bk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.2), this._mat(new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.9 })));
      bk.position.y = -17.5; grp.add(env, bk); this.group.add(grp);
      this.bal.push({ grp, r: 380 + R() * 520, a: R() * 6.283, h: this.P.base + 130 + R() * 190, w: (0.004 + R() * 0.004) * (k % 2 ? 1 : -1), ph: R() * 6 });
    }
    this._drift(0);
  }
  _drift(dt) { for (const b of this.bal) { if (!still) b.a += b.w * dt; b.grp.position.set(Math.cos(b.a) * b.r, b.h + Math.sin(this.t * 0.2 + b.ph) * 6, Math.sin(b.a) * b.r * 0.8 + 60); } }
  // Snow peaks on the skyline, beyond the ground the game draws.
  _peaks() {
    const R = rnd(2024), pos = [], col = [], idx = [], SEG = 22, RING = 10, snow = [0.93, 0.95, 1], rock = [0.3, 0.32, 0.37], wood = [0.12, 0.2, 0.17];
    const hsh = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
    for (let k = 0; k < 20; k++) {
      const ang = (k + R() * 0.7) / 20 * 6.2832, dist = 6200 + R() * 2600, H = 1700 + R() * 1300 + (Math.sin(ang) > 0.5 ? 500 : 0), br = H * (1.25 + R() * 0.5), cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist, v0 = pos.length / 3;
      for (let r = 0; r <= RING; r++) for (let s = 0; s < SEG; s++) {
        const u = r / RING, th = s / SEG * 6.2832, n1 = hsh(s, r, k), n2 = 0.5 + 0.5 * Math.sin(th * 3 + k) * Math.cos(th * 5 + k * 2.1);
        const rad = br * Math.pow(u, 0.9) * (0.8 + 0.4 * n2 + (r && r < RING ? 0.12 * (n1 - 0.5) : 0)), y = H * Math.pow(1 - u, 1.25) * (0.86 + 0.28 * n2) + (r ? (n1 - 0.5) * H * 0.05 : 0);
        pos.push(cx + Math.cos(th) * rad, this.P.base - 150 + y, cz + Math.sin(th) * rad);
        const yn = y / H, c = yn > 0.4 + 0.14 * n1 ? snow : yn > 0.2 + 0.08 * n1 ? rock : wood, sh = 0.85 + 0.3 * n1; col.push(c[0] * sh, c[1] * sh, c[2] * sh);
        if (r) { const a = v0 + (r - 1) * SEG + s, b = v0 + (r - 1) * SEG + (s + 1) % SEG, c2 = v0 + r * SEG + s, d = v0 + r * SEG + (s + 1) % SEG; idx.push(a, b, c2, b, d, c2); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this._mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }))); m.frustumCulled = false; this.group.add(m);
  }

  // Things built on the ground rather than in it: the flex ramp, the step pyramid, the teeter-totter and the crush
  // cars. Each is a height the rig can stand on, laid over the world's own (`world.height` is wrapped), and a mesh.
  _structs() {
    const w = this.w, K = new Kit(), base = w.height.bind(w), S = this.structs = [];
    const add = (x0, x1, z0, z1, f) => S.push({ x0, x1, z0, z1, f });
    { // flex ramp: 20 degrees, for the left wheels, climbed northward from z = zf
      const x0 = 35.2, x1 = 36.6, zf = 30, len = 13, t = Math.tan(20 * Math.PI / 180), gy = base(35.9, zf); this.rti = { x0, x1, zf, len, gy };
      add(x0, x1, zf - len, zf, (x, z) => gy + (zf - z) * t);
      K.box(1.4, 0.16, len / Math.cos(0.349), 35.9, gy + len * t / 2 - 0.09, zf - len / 2, "#d9a83a", 0, 0.349);
      for (const u of [0.35, 0.68, 1]) K.box(1.3, len * t * u, 0.18, 35.9, gy + len * t * u / 2 - 0.1, zf - len * u + 0.1, "#2b2d31");
      for (let m = 1; m < len; m++) K.box(1.42, 0.03, 0.08, 35.9, gy + m * t + 0.02, zf - m, m % 5 ? "#2b2d31" : "#f2f2ee", 0, 0.349);
    }
    { // step pyramid: eight 20 cm steps up and eight down, for the left wheels
      const x0 = 35.2, x1 = 36.6, zc = -20, gy = base(35.9, zc); this.pyr = { x0, x1, zc, gy };
      add(x0, x1, zc - 4.8, zc + 4.8, (x, z) => gy + 0.2 * (8 - Math.floor(Math.abs(z - zc) / 0.6)));
      for (let n = 1; n <= 8; n++) K.box(1.4, 0.2, 2 * (4.8 - (n - 1) * 0.6), 35.9, gy + 0.2 * n - 0.1, zc, n % 2 ? "#c8553a" : "#f2e6c8");
    }
    { // teeter-totter: a plank on a pivot, entered from its south end
      const zc = -18, gy = base(-33, zc), T = this.tt = { zc, gy, s: 1 / 7, on: false, from: 0 };
      add(-34.6, -31.4, zc - 7, zc + 7, (x, z) => gy + 1.0 - (z - zc) * T.s);
      const plank = this.plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 14.2), this._mat(new THREE.MeshStandardMaterial({ color: "#7a5a3c", roughness: 0.85 }))); plank.position.set(-33, gy + 0.92, zc); plank.castShadow = plank.receiveShadow = true; this.group.add(plank);
      K.add(new THREE.CylinderGeometry(0.62, 0.62, 3.4, 3), -33, gy + 0.36, zc, "#2b2d31", 0, 0, Math.PI / 2);
    }
    { // crush cars: eight in a row, a dirt ramp on and another off
      const gy = base(-33, 32), z0 = 24, gap = 2.0, C = this.cars = [], R = rnd(31), cols = ["#8a2f24", "#2f4f6a", "#b8b2a2", "#3f5a3a", "#6a6258", "#a8742a", "#27282b", "#7a8a94"];
      for (let i = 0; i < 8; i++) {
        const zc = z0 + i * gap, grp = new THREE.Group(), k2 = new Kit(), col = cols[i], sh = (R() - 0.5) * 0.5;
        k2.box(4.4, 0.42, 1.8, sh, 0.45, 0, col); k2.box(2.0, 0.36, 1.66, sh - 0.2, 0.82, 0, col); k2.box(1.9, 0.26, 1.7, sh - 0.2, 0.8, 0, "#1d2126");
        for (const sx of [-1.45, 1.45]) for (const sz of [-0.85, 0.85]) k2.cyl(0.3, 0.3, 0.22, sh + sx, 0.3, sz, "#17181a", 10, Math.PI / 2, 0);
        grp.add(k2.mesh(this.matKit)); grp.position.set(-33, gy, zc); this.group.add(grp); C.push({ zc, q: 0, grp });
      }
      const zl = z0 + 7 * gap + gap / 2, body = (x, z) => { const c = C[Math.max(0, Math.min(7, Math.round((z - z0) / gap)))]; return 1.0 * (1 - 0.5 * c.q); };
      add(-35.2, -30.8, z0 - 5, zl + 4, (x, z) => gy + (z < z0 - 1 ? 1.0 * (z - (z0 - 5)) / 4 : z > zl ? 1.0 * (1 - (z - zl) / 4) : body(x, z)));
      for (const [zc, sd] of [[z0 - 3, 1], [zl + 2, -1]]) K.box(4.4, 0.12, 4.12, -33, gy + 0.46, zc, "#6b4a2e", 0, -sd * 0.245);
    }
    this.group.add(K.mesh(this.matKit));
    w.height = function (x, z) {
      let h = base(x, z); if (x < -36 || x > 37 || z < -26 || z > 50) return h;
      for (let i = 0; i < S.length; i++) { const s = S[i]; if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) { const t = s.f(x, z); if (t > h) h = t; } }
      return h;
    };
  }
  // The rally gate, the hill's lane signs, the tug of war pad's lines.
  _extras() {
    const w = this.w, P = this.P, K = new Kit();
    { const [x, z] = P.rally[0]; for (const dz of [-5.5, 5.5]) { const y = w.height(x + 6, z + dz); K.cyl(0.14, 0.18, 5.4, x + 6, y + 2.7, z + dz, "#5a4632", 8); this.solid.push([x + 6, z + dz, 0.3]); }
      const b = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.4), this._mat(new THREE.MeshBasicMaterial({ map: this._tex(board("RALLY LOOP", "START · FINISH", "#e0a33a")), side: THREE.DoubleSide }))); b.position.set(x + 6, w.height(x + 6, z) + 4.7, z); b.rotation.y = -Math.PI / 2; this.group.add(b); }
    for (const [zc, deg] of P.hill.lanes) { const x = P.hill.x + 3, z = zc + 6, y = w.height(x, z); K.cyl(0.07, 0.09, 2.7, x, y + 1.2, z, "#5a4632", 6);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.1), this._mat(new THREE.MeshBasicMaterial({ map: this._tex(board(deg + "°", "", deg >= 40 ? "#d9783f" : "#d8c9a3", 80)), side: THREE.DoubleSide }))); b.position.set(x, y + 2.5, z); b.rotation.y = Math.PI / 2; this.group.add(b); }
    { const T = P.pad, y = w.height(T.x, T.z) + 0.04, m = this._mat(new THREE.MeshBasicMaterial({ color: "#f2f2ee", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      for (const [dx, wd] of [[0, 0.5], [-6, 0.2], [6, 0.2]]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(wd, T.hw * 2 - 2).rotateX(-Math.PI / 2), m); l.position.set(T.x + dx, y, T.z); this.group.add(l); } }
    this.group.add(K.mesh(this.matKit));
  }
  // Night and day. The sky, the stars and the rig's own lamps are the game's (js/night.js, the same night every trail
  // has); the Playground adds its four lamp heads and a brighter campfire.
  night(on, quiet) {
    const g = this.g; on = !!on;
    if (!this.lamps) { this.lamps = []; const O = this.P.oval;
      for (const [x, z] of [[-O.a, -(O.r + O.hw + 9)], [O.a, O.r + O.hw + 9], [-(O.a + O.r) * 0.55, 0], [(O.a + O.r) * 0.55, 0]]) { const l = new THREE.PointLight(0xfff0d0, 2600, 420, 1.6); l.position.set(x, this.P.base + 26, z); l.visible = false; this.group.add(l); this.lamps.push(l); } }
    this.isNight = on; g.night.set(on, true);
    for (const l of this.lamps) l.visible = on; this.glow.distance = on ? 40 : 22;
    const sv = g.app.save; if (sv && !quiet) { sv.playNight = on; if (g.app.persist) g.app.persist(); }
    if (!quiet) g.hud.say(on ? "Night. The lamps are on and so are your lights." : "Day.", 3);
    if (g.hud && g.hud.sync) g.hud.sync();
  }
  // A result worth keeping: best per rig, saved. lower: a time (less is better).
  _rec(id, val, lower, title, text) {
    const g = this.g, was = this.bests[id], best = was == null || (lower ? val < was : val > was);
    if (best) { this.bests[id] = +val.toFixed(2); const sv = g.app.save; if (sv) { (sv.playBest = sv.playBest || {})[g.rig.id] = this.bests; if (g.app.persist) g.app.persist(); } }
    g.hud.flash(title, best ? (was == null ? "First go in this rig" : "New best") + (text ? " · " + text : "") : "Best " + text); if (best) g.sound.click();
  }
  _goal(id) {
    const g = this.g, sv = g.app.save; if (!sv) return; const d = sv[this.doneKey] = sv[this.doneKey] || {}; if (d[id]) return;
    d[id] = 1; if (g.app.persist) g.app.persist(); const t = this.goals.find(q => q[0] === id); g.hud.say("Challenge done: " + t[1] + ". " + Object.keys(d).length + " of " + this.goals.length + ".", 6); g.sound.click();
  }
  _ft(m) { return this.g.settings.units === "km" ? m.toFixed(1) + " m" : Math.round(m * 3.281) + " ft"; }
  // Everything that is measured: the flex ramp, the pyramid, the teeter, the cars, the hill, the jump, the rally, the mud run, the tug.
  _scores(dt) {
    const g = this.g, v = g.veh, w = this.w, P = this.P, hud = g.hud, x = v.p[0], z = v.p[2], W = v.wheels, C = this.cur, up = v.upY > 0.75, others = this._others();
    const three = W[1].contact && W[2].contact && W[3].contact && W[1].N > 120 && W[2].N > 120 && W[3].N > 120;
    let live = "";
    // flex ramp
    { const R = this.rti, fl = W[0], on = fl.contact && fl.cx > R.x0 - 0.25 && fl.cx < R.x1 + 0.25 && fl.cz < R.zf && fl.cz > R.zf - R.len;
      if (on && up && three) C.rti = Math.max(C.rti || 0, (R.zf - fl.cz) / Math.cos(0.349) / v.L * 1000);
      C.rtiOff = on ? 0 : (C.rtiOff || 0) + dt;
      if (C.rti && up && C.rtiOff < 2.5) live = "Flex ramp · RTI " + Math.round(C.rti);
      else if (C.rti) { const sc = Math.round(C.rti); C.rti = 0; if (sc > 80) { this._rec("rti", sc, false, "RTI " + sc, String(Math.round(this.bests.rti || sc))); if (sc >= 600) this._goal("rti"); } } }
    // step pyramid
    { const Y = this.pyr, fl = W[0], on = fl.contact && fl.cx > Y.x0 - 0.25 && fl.cx < Y.x1 + 0.25 && Math.abs(fl.cz - Y.zc) < 4.8;
      if (on && up && three) C.steps = Math.max(C.steps || 0, 8 - Math.floor(Math.abs(fl.cz - Y.zc) / 0.6));
      C.stOff = on ? 0 : (C.stOff || 0) + dt;
      if (C.steps && up && C.stOff < 2.5) live = "Step pyramid · " + C.steps + (C.steps > 1 ? " steps" : " step");
      else if (C.steps) { const n = C.steps; C.steps = 0; this._rec("steps", n, false, n + (n > 1 ? " steps" : " step"), (this.bests.steps || n) + " steps"); if (n >= 5) this._goal("steps"); } }
    // teeter-totter: it tips toward whichever side of the pivot the rig is on
    { const T = this.tt, on = Math.abs(x + 33) < 1.9 && Math.abs(z - T.zc) < 7.4 && v.p[1] < T.gy + 4.5, dz = z - T.zc;
      let load = on ? dz : 0, any = on; for (const q of others) { const qz = q.p[2] - T.zc; if (Math.abs(q.p[0] + 33) < 1.9 && Math.abs(qz) < 7.4 && q.p[1] < T.gy + 4.5) { any = true; load += qz; } }      // (a friend's rig tips it too, so it lies the same way on every screen)
      if (any) { const want = load > 0.5 ? 1 / 7 : load < -0.5 ? -1 / 7 : T.s; T.s += Math.max(-dt * 0.11, Math.min(dt * 0.11, want - T.s)); this.plank.rotation.x = Math.atan(T.s); }
      if (on && !T.on) T.from = dz > 0 ? 1 : -1;
      if (!on && T.on && up && Math.abs(x + 33) < 1.9 && (z - T.zc) * T.from < -7) { hud.say("Across the teeter-totter.", 3); this._goal("teeter"); }
      T.on = on; }
    // crush cars
    { let flat = 0; const press = (c, wheels, mine) => { for (const wh of wheels) if (wh.contact && Math.abs(wh.cx + 33) < 2.2 && Math.abs(wh.cz - c.zc) < 1.0 && c.q < 1) { c.q = Math.min(1, c.q + dt * 2.5); c.grp.scale.y = 1 - 0.5 * c.q; if (mine) this._crushed = true; } };
      for (const c of this.cars) { press(c, W, true); for (const q of others) if (Math.abs(q.p[0] + 33) < 6) press(c, q.wheels, false); if (c.q >= 1) flat++; }
      if (flat === 8 && this._crushed) this._goal("crush"); }
    // hill climb ladder
    { const H = P.hill, k = Math.max(0, Math.min(3, Math.floor((z + 60) / 30)));
      const hNow = v.p[1] - v.cgH - (C.foot || 0); if (C.hillDone && (x > H.x + 2 || hNow < 0.6)) C.hillDone = false;
      if (x < H.x && x > H.x - 60 && Math.abs(z) < 60 && v.upY > 0.3 && !C.hillDone) { if (C.lane !== k) { C.lane = k; C.hill = 0; C.foot = w.height(H.x + 1, H.lanes[k][0]); } C.hill = Math.max(C.hill, v.p[1] - v.cgH - C.foot); live = "Hill climb " + H.lanes[k][1] + "° · " + this._ft(Math.max(0, C.hill)); }
      if (C.lane != null && (x > H.x + 3 || Math.abs(z) > 62 || v.upY < 0.3 || C.hill > H.h - 0.8 || x <= H.x - 60 || hNow < C.hill - 1.5)) { const d = H.lanes[C.lane][1], hgt = C.hill; C.lane = null; C.hillDone = true; live = ""; if (hgt > 1.5) { const top = hgt > H.h - 0.8; this._rec("hill" + d, Math.min(hgt, H.h), false, (top ? "Topped the " : "Hill climb ") + d + "°" + (top ? "" : ": " + this._ft(hgt)), this._ft(this.bests["hill" + d] || hgt)); if (top && d >= 30) this._goal("hill"); } } }
    // the mega ramp: measured from the lip to where the rig comes down
    { const M = P.ramp;
      if (!C.jump && Math.abs(x - M.x) < 7 && this.pz != null && this.pz <= M.z1 && z > M.z1 && v.v[2] > 6) C.jump = { x, z, t: 0 };
      if (C.jump) { C.jump.t += dt; const d = Math.hypot(x - C.jump.x, z - C.jump.z); live = "Jump · " + this._ft(d);
        if (C.jump.t > 0.15 && (W.some(q => q.contact) || v.p[1] < P.lake.level + 0.5) || C.jump.t > 12) { C.jump = null; if (d > 4) { this._rec("jump", d, false, "Jump " + this._ft(d), this._ft(this.bests.jump || d)); if (d >= 45.72) this._goal("jump"); } } } }
    // Moon Shot: in the air over the gap, then down on the landing
    { const inLane = Math.abs(x - 252) < 7;
      if (inLane && z < 32 && z > 19 && !W.some(q => q.contact) && v.p[1] > P.base + 3) C.moon = 3;
      else if (C.moon > 0) { C.moon -= dt; if (inLane && z < 17 && z > -16 && W.filter(q => q.contact).length >= 3 && up) { C.moon = 0; hud.say("Moon Shot cleared.", 4); this._goal("moon"); } } }
    // the rally loop
    { const Rl = P.rally, n = Rl.length; let bi = 0, bd = 1e9;
      if (z > 180) for (let i = 0; i < n; i++) { const d = (Rl[i][0] - x) * (Rl[i][0] - x) + (Rl[i][1] - z) * (Rl[i][1] - z); if (d < bd) { bd = d; bi = i; } }
      bd = Math.sqrt(bd);
      if (C.rally) {
        const r = C.rally; r.t += dt; live = "Rally · " + lapTime(r.t).slice(0, -1);
        if (bd > 13) { C.rally = null; hud.say("Off the road: that rally run is not timed.", 4); }
        else if (bi > r.max && bi - r.max < 14) r.max = bi;
        else if (r.max > n - 12 && bi <= 2) { C.rally = null; this._rec("rally", r.t, true, "Rally " + lapTime(r.t), lapTime(this.bests.rally || r.t)); if (r.t < 80) this._goal("rally"); }
      } else if (bd < 7 && bi >= 1 && bi <= 3 && v.v[0] > 1.5) { C.rally = { t: 0, max: bi }; hud.say("Rally run started. Stay on the gravel.", 3); } }
    // the mud run: stop on the line, wait for the lights, time to the far end
    { const M = P.mudrun, lane = M.x.findIndex(lx => Math.abs(x - lx) < 4.5), R = C.mud;
      if (!R) { if (lane >= 0 && z > M.z0 + 0.5 && z < M.z0 + 9 && v.speed < 0.4) { C.mudWait = (C.mudWait || 0) + dt; if (C.mudWait > 1.5) { C.mud = { t: -3, lane, n: 3 }; C.mudWait = 0; hud.flash("3", "Mud run · leave on GO"); } } else C.mudWait = 0; }
      else { R.t += dt;
        if (R.t < 0) { const n = Math.ceil(-R.t); if (n !== R.n) { R.n = n; hud.flash(String(n), "Mud run"); } if (z < M.z0 - 0.3) { C.mud = null; hud.flash("Jumped the start", "Line up again"); } }
        else { if (!R.go) { R.go = true; hud.flash("GO", "Mud run"); g.sound.click(); } live = "Mud run · " + lapTime(R.t).slice(0, -1);
          if (z < M.z1) { C.mud = null; this._rec("mud", R.t, true, "Mud run " + lapTime(R.t), lapTime(this.bests.mud || R.t)); } else if (lane < 0 || R.t > 120) C.mud = null; } } }
    // tug of war: strapped on the pad, whoever drags the pair 6 m wins
    { const c = g.convoy, T = P.pad;
      if (c && c.strap && Math.abs(x - T.x) < T.hl + 4 && Math.abs(z - T.z) < T.hw + 3) { const mid = (x + c.veh.p[0]) / 2; if (C.tug == null) { C.tug = mid; hud.say("Strap on. Pull!", 3); }
        else if (Math.abs(mid - C.tug) > 6) { const mine = (x - c.veh.p[0]) * (mid - C.tug) > 0; hud.flash(mine ? "You win" : (c.remote ? c.name : c.rig.name) + " wins", "Tug of war"); C.tug = mid; } live = live || "Tug of war"; }
      else C.tug = null; }
    this.pz = z; this.live = live;
  }

  // ---------------------------------------------------------------- the Go to list and the top-left box
  _ui() {
    const hud = this.g.hud, root = hud.root;
    if (!document.getElementById("play-css")) { const s = el("style"); s.id = "play-css"; s.textContent = CSS; document.head.append(s); }
    root.classList.add("is-play");
    const go = this.go = el("button", "t-skip t-goto", "Go to ▾"); go.type = "button"; go.title = "Jump to any spot in " + (this.P.town ? this.title : "the Playground"); go.setAttribute("aria-haspopup", "true"); go.onclick = () => this.list(this.panel.hidden);
    hud.stage.parentNode.append(go);
    const panel = this.panel = el("div", "playlist"); panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Go to a spot");
    root.append(panel);
    // "Back to trail" has no trail to go back to here
    const sync = hud.sync.bind(hud); hud.sync = () => { sync(); const r = hud.act && hud.act.reset; if (r) { r.firstChild.textContent = "Set upright"; r.title = "Set the rig back on its wheels where it stands. In an obstacle, back to its start."; } };
    hud.sync();
  }
  list(open) {
    const panel = this.panel; panel.hidden = !open; this.go.setAttribute("aria-expanded", open ? "true" : "false"); if (!open) return;
    panel.innerHTML = "";
    const head = el("h3", null, "Go to"), keys = el("span"), x = el("button", null, "Close"), nt = el("button", null, this.isNight ? "Day" : "Night"); x.type = nt.type = "button"; x.onclick = () => this.list(false);
    nt.title = "Switch between day and night"; nt.onclick = () => { this.night(!this.isNight); this.list(false); }; keys.append(nt, x); head.append(keys); panel.append(head);
    const log = ((this.g.app.save || {}).log || {})[this.g.trailId], clean = (log && log.clean) || {};
    this.spots.forEach((s, i) => {
      const b = el("button", "spot"); b.type = "button";
      b.append(el("span", null, s.name)); const r = el("i", clean[s.name] ? "done" : "", s.rating ? (clean[s.name] ? "✓ " : "") + pips(s.rating) : ""); b.append(r, el("small", null, this.g._obNote(s)));
      b.onclick = () => { this.list(false); this.goTo(i); }; panel.append(b);
    });
    const done = (this.g.app.save || {})[this.doneKey] || {}, GOALS = this.goals;
    panel.append(el("h4", null, "Challenges · " + GOALS.filter(q => done[q[0]]).length + " of " + GOALS.length));
    for (const [id, text] of GOALS) { const r = el("div", "goal" + (done[id] ? " done" : "")); r.append(el("b", null, done[id] ? "✓" : "○"), el("span", null, text)); panel.append(r); }
  }
  _settle() {
    const g = this.g, v = g.veh;
    for (let i = 0; i < 90; i++) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true });
    v.events.length = 0; g.camYaw = v.heading(); g.orbit = 0; g._camera(1, true); this.prevS = -1; this.lapOn = false;
  }
  _put(x, z, hd) {
    const g = this.g, v = g.veh; if (g.convoy && g.convoy.strap) g.convoy.unstrap(true);
    v.winch = null; v.strap = null; v.push = null; g.aim = false; g.world.boards.length = 0; v.place(x, z, hd); this._settle();
  }
  goTo(i) {
    const g = this.g, s = this.spots[i]; if (!s || g.done || g.busy > 0) return;
    this.list(false); this._put(s.x, s.z, s.hd); this.armed = s.ex != null ? s : null; this.away.delete(s.id); this.cur = {};
    if (s.id === "teeter" && this.tt) { this.tt.s = 1 / 7; this.plank.rotation.x = Math.atan(1 / 7); }
    if (s.id === "crush" && this.cars) { this._crushed = false; for (const c of this.cars) { c.q = 0; c.grp.scale.y = 1; } }
    g.hud.flash(s.name, s.rating ? level(s.rating) : this.title); g.hud.say(g._obNote(s), 7); g.hud.sync(); g.sound.click();
  }
  // "Back to trail" here: back to the start of the obstacle the rig is in, else upright where it stands (out of deep water).
  reset() {
    const g = this.g, v = g.veh, w = this.w; if (g.done || g.busy > 0) return;
    const s = this.armed;
    if (s) { this._put(s.x, s.z, s.hd); this.away.delete(s.id); g.hud.say("Back at the start of " + s.name + ".", 3); }
    else if (w.waterDepth(v.p[0], v.p[2], w.height(v.p[0], v.p[2])) > 0.8) { const c = this.spots.find(q => q.id === (Math.hypot(v.p[0] - this.P.lake.x, v.p[2] - this.P.lake.z) < 220 ? "lake" : "camp")); this._put(c.x, c.z, c.hd); g.hud.say("Pulled out of the water.", 3); }
    else { this._put(v.p[0], v.p[2], v.heading()); g.hud.say("Set upright.", 2); }
    g.resets++; g.hud.sync();
  }
  // Can a rig be set down here? Not in the trees, on a boulder, in deep water or in something built.
  clear(x, z) {
    const w = this.w, t = w.nearTile(x, z); if (!t || t.s[(Math.round(z - t.tz * w.NS) * w.NN + Math.round(x - t.tx * w.NS)) * 3 + 2] > 100) return false;
    if (w.hasRocks && Math.abs(w.rockAt(x, z)) > 0.3) return false; if (this.blocked && this.blocked(x, z, 2.5)) return false;
    return !this.solid.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + 2.5);
  }
  // The other rigs driven on this screen or seen from the room.
  _others() { const o = []; for (const r of this.g.remotes.values()) if (r && r.seen) o.push(r.veh); return o; }
  // Catch up with another driver wherever they are: set down a few lengths behind them, or on the nearest clear, level spot
  // round them (they may be up a ramp, or have a tree or another rig behind them).
  jumpTo(c, back = 9) {
    const cv = c.veh, hd = cv.heading(), x = cv.p[0] - Math.sin(hd) * back, z = cv.p[2] + Math.cos(hd) * back, w = this.w, rigs = this._others(), y0 = w.height(cv.p[0], cv.p[2]);
    const fit = (px, pz) => { if (!this.clear(px, pz) || rigs.some(q => Math.hypot(q.p[0] - px, q.p[2] - pz) < 6.5)) return false; const y = w.height(px, pz); if (Math.abs(y - y0) > 6 || w.waterDepth(px, pz, y) > 0.6) return false;
      for (let a = 0; a < 6; a++) if (Math.abs(w.height(px + Math.cos(a * 1.047) * 2, pz + Math.sin(a * 1.047) * 2) - y) > 0.8) return false; return true; };
    let to = fit(x, z) ? [x, z] : null; for (let r = back; r <= 45 && !to; r += 4) for (let a = 0; a < 12 && !to; a++) { const q = hd + Math.PI / 2 + a * 0.5236, px = cv.p[0] + Math.cos(q) * r, pz = cv.p[2] + Math.sin(q) * r; if (fit(px, pz)) to = [px, pz]; }
    if (!to) to = [x, z];
    this._put(to[0], to[1], hd); this.armed = null; this.g.hud.sync(); this.g.hud.say("Caught up with " + (c.remote ? c.name : c.rig.name) + ".", 3); this.g.sound.click();
  }

  // ---------------------------------------------------------------- every tick
  update(dt) {
    const g = this.g, v = g.veh, w = this.w, hud = g.hud, x = v.p[0], z = v.p[2]; this.t += dt;
    // things that stand in the way
    const R = g.rig.w * 0.55;
    for (const s of this.solid) {
      if (Math.abs(s[0] - x) > 12 || Math.abs(s[1] - z) > 12) continue;
      for (const k of [-0.5, 0, 0.5]) {
        const cx = v.p[0] - v.m[6] * v.L * k, cz = v.p[2] - v.m[8] * v.L * k, ex = cx - s[0], ez = cz - s[1], d = Math.hypot(ex, ez), min = R + s[2];
        if (d < min && d > 1e-3) { const nx = ex / d, nz = ez / d, vn = v.v[0] * nx + v.v[2] * nz; v.p[0] += nx * (min - d) * 0.5; v.p[2] += nz * (min - d) * 0.5; if (vn < 0) { v.v[0] -= nx * vn * 1.25; v.v[2] -= nz * vn * 1.25; if (vn < -1.5) v._hit((-vn - 1.5) * 4, "tree"); } }
      }
    }
    // obstacles: arm at the start, conquered at the end
    let near = null, nd = 60;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - x, s.z - z); if (d < nd) { nd = d; near = s; }
      if (s.ex == null) continue;
      if (d > 14) this.away.add(s.id);
      else if (d < 7 && !this.armed && this.away.has(s.id)) {
        this.away.delete(s.id); this.armed = s;
        hud.flash(s.name, level(s.rating)); hud.say(g._obNote(s), 8);
      }
    }
    const a = this.armed;
    if (a && !g.done) {
      const dEnd = Math.hypot(a.ex - x, a.ez - z), len = Math.hypot(a.ex - a.x, a.ez - a.z);
      if (dEnd < 5 && v.upY > 0.5) {
        this.armed = null; hud.say("Conquered: " + a.name + ".", 4); g.sound.click();
        if (g.app.conquer && !g.kid) g.app.conquer(g.trailId, a.name, g.rig.id, g.ci || (g.ci = rigStats(g.rig, [...g.gear]).score));
        if (g.net) g.net.event("conquer", { text: a.name });
        if (a.id === "wall") this._goal("wall"); if (a.id === "kahuna" && v.pressure === 0) this._goal("kahuna");
        { const lg = ((g.app.save || {}).log || {})[g.trailId]; if (lg && this.spots.every(q => !(q.rating >= 5 && q.rating <= 6) || lg.clean[q.name])) this._goal("five"); if (lg && ["knuckle", "rack", "marbles", "throne"].every(id => lg.clean[this.spots.find(q => q.id === id).name])) this._goal("back"); }
      } else if (Math.hypot(a.x - x, a.z - z) + dEnd > len + 44) this.armed = null;      // drove off somewhere else
    }
    this._scores(dt);
    const line = this.live || (a ? "▶ " + a.name + " " + (a.rating > 5 ? "◆" + a.rating : "◆".repeat(a.rating)) : near ? near.name : "The Playground");
    if (line !== this._line) { this._line = line; hud.stage.textContent = line; }
    // laps: timed from the line, as long as the rig stays on the road
    const on = w.nd < this.P.oval.hw + 2.5, s = g.s;
    if (this.lapOn) { this.lapT += dt; if (!on) this.lapOn = false; }
    if (on && this.prevS >= 0 && this.prevS < this.lineS && s >= this.lineS && s - this.prevS < 40 && v.fwdSpeed > 1) {
      if (this.lapOn) {
        const t = this.lapT, was = this.best;
        if (!was || t < was) { this.best = t; const sv = g.app.save; if (sv) { (sv.playLap = sv.playLap || {})[g.rig.id] = +t.toFixed(2); if (g.app.persist) g.app.persist(); } }
        if (t < 50) this._goal("lap50");
        hud.flash("Lap " + lapTime(t), was && t >= was ? "Best " + lapTime(was) : was ? "New best, by " + (was - t).toFixed(2) + " s" : "First timed lap in this rig");
      } else hud.say("Lap started. Stay on the road and it is timed.", 3);
      this.lapOn = true; this.lapT = 0;
    }
    this.prevS = on ? s : -1;
    const dl = this.lapOn ? "Lap " + lapTime(this.lapT).slice(0, -1) : this.best ? "Best lap " + lapTime(this.best) : "";
    if (hud.dist.textContent !== dl) hud.dist.textContent = dl;
    if (this.tip > 0 && (this.tip -= dt) <= 0) hud.say("Drive anywhere. Go to, top left, sets you down at any spot. Only laps of the oval are timed.", 8);
    // the fire, the flags, the balloons
    const df = Math.hypot(this.fire[0] - x, this.fire[2] - z);
    if (!still) {
      const f = 0.85 + 0.3 * Math.sin(this.t * 13) * Math.sin(this.t * 7.3); this.flame.scale.set(1, f, 1); this.glow.intensity = 22 + 8 * f;
      if (df < 90 && Math.random() < dt * 9) g.parts.emit(this.fire[0] + (Math.random() - 0.5) * 0.4, this.fire[1] + 0.9, this.fire[2] + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, 0.2, 0.19, 0.18, 0.35, 0.3 + Math.random() * 0.3, 2.2 + Math.random(), -0.6, 1.4);
      if (df < 160) for (const fl of this.flags) {
        const p = fl.geometry.attributes.position, b = fl.userData.base;
        for (let i = 0; i < p.count; i++) { const u = b[i * 3]; p.array[i * 3 + 2] = Math.sin(u * 2.4 - this.t * 5 + fl.userData.ph) * 0.16 * u; p.array[i * 3 + 1] = b[i * 3 + 1] - u * u * 0.03 + Math.sin(u * 1.7 - this.t * 3.1) * 0.03 * u; }
        p.needsUpdate = true;
      }
    }
    this._drift(dt);
  }
  dispose() {
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.group.removeFromParent();
    if (this.map) this.map.dispose();
    delete this.w.height;       // the world's own again
    for (const t of this.tex) t.dispose(); for (const m of this.mats) m.dispose();
  }
}
