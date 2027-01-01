// The fight posters' picture (the owner, 2027-01-01, said yes to: "A scrapyard wall is covered in torn posters, one for each arena. Tap one and a
// junk model of that arena drops onto an oil drum, with bottle caps for the rigs. Then you're at the chain-link gate with a fight card"). It is a
// corner of the demolition menu's own scrapyard (js/yard-set.js), so the camera just walks over to it: nothing is loaded but one sheet of posters.
// The words and the keys are js/bill.js; the junk models js/junk.js; the posters art/posters.webp (tools/rig-hero/posters.mjs).
//
// A BillView is an EventView's `stage`. Where it can be (`at`): "yard" (the menu itself), "wall", "drum", "gate".
import * as THREE from "../vendor/three.module.min.js";
import { Bits, drawn } from "./camp.js";
import { Junk, SMALL } from "./junk.js";
import { shaders } from "./ready.js";

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = t => t * t * t * (t * (t * 6 - 15) + 10), seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647, TAN = Math.tan(19 * PI / 180);
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const WX = 11.7, WZ = -7.2, DRUM = [10.05, -12.4], TOP = 0.93, GATE = [4.4, -20.5], PW = 0.5, PH = PW * 536 / 384, GAP = 0.055;      // the wall faces -X; the drum stands at its left end; the gate faces +Z

// The sheet of posters: fetched once, before it is asked for (warmPosters), and kept as a picture for the page and the 3D both.
let sheet = null; const HERE = new URL("../art/", import.meta.url);
export const SHEET = new URL("posters.webp", HERE).href;
export function warmPosters() { return sheet || (sheet = Promise.all([fetch(new URL("posters.json", HERE)).then(r => r.json()), new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = SHEET; }).then(i => i.decode().then(() => i, () => i))]).then(([info, img]) => ({ info, img }), e => { sheet = null; throw e; })); }

// n posters in a space fw by fh: as many side by side as makes them biggest
export function hang(n, fw, fh) { let best = null; for (let c = 2; c <= n; c++) { const r = Math.ceil(n / c), w = c * (PW + GAP), h = r * (PH + GAP), s = Math.min(fw / w, fh / h) * (r * c > n ? 0.97 : 1); if (!best || s > best.s) best = { c, r, w, h, s }; } return best; }

export class BillView {
  constructor(view) {
    this.view = view; this.lite = view.lite; this.at = "yard"; this.from = null; this.k = 1; this.turn = this.tilt = 0; this.own = []; this.posters = []; this.junk = null; this.drop = 1; this.open = 0; this.near = 1; this.stopped = false; const G = this.group = new THREE.Group(); G.visible = false; view.scene.add(G); this._build(); this.ready = this._ready();
  }
  async _ready() {
    const { info, img } = await warmPosters(), v = this.view; if (v.dead) return; this._paper(info, img); const was = this.group.visible; this.group.visible = true; const wait = shaders(v.renderer, this.group, v.cam, v.scene, () => v.dead); this.group.visible = was; await wait; if (v.dead) return; try { v.renderer.initTexture(this.map); } catch (e) { /* with the first picture, then */ } this.up = true; v.dirty = true;
  }
  _tex(w, h, f) { const t = drawn(w, h, f); this.own.push(t); return t; }
  _put(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.group.add(m); return m; }
  // ---------------------------------------------------------------- what stands there
  _build() {
    const K = new Bits(), steel = new Bits(), glow = new Bits(), r = seeded(41), lite = this.lite;
    // the wall: rusty sheet on posts, long enough for a wide screen, with the drum in front of its far end
    const tin = this._tex(512, 256, (c, w, h) => { const R = seeded(23); c.fillStyle = "#6a4733"; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(0.35, "rgba(255,214,176,.2)"); g.addColorStop(1, "rgba(0,0,0,.28)"); c.fillStyle = g; c.fillRect(x, 0, 16, h); } for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * h, l = 20 + R() * 120, g = c.createLinearGradient(0, y, 0, y + l); const k = R() < 0.5 ? "190,96,42" : "28,16,12"; g.addColorStop(0, `rgba(${k},0)`); g.addColorStop(0.3, `rgba(${k},.42)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x, y, 3 + R() * 18, l); } }); tin.wrapS = THREE.RepeatWrapping; tin.repeat.x = 4;
    this._put(new THREE.PlaneGeometry(15, 4.1).rotateY(-PI / 2), new THREE.MeshStandardMaterial({ map: tin, roughness: 0.82, metalness: 0.2, emissive: "#ffffff", emissiveMap: tin, emissiveIntensity: 0.1 }), WX, 2.05, WZ - 2); K.box(0.16, 0.14, 15.1, "#3d2a1e", WX, 4.13, WZ - 2); for (let i = 0; i < 6; i++) K.box(0.14, 4.2, 0.14, "#2c1f17", WX + 0.1, 2.1, WZ + 5.3 - i * 2.9);
    for (const z of [WZ - 1.1, WZ + 1.1]) { steel.rod(V(WX, 4.1, z), V(WX - 0.75, 4.3, z), 0.025, "#6d655b", 6); steel.add(new THREE.ConeGeometry(0.2, 0.17, 16, 1, true), "#4e4a44", WX - 0.78, 4.25, z); glow.add(new THREE.SphereGeometry(0.07, 10, 8), "#ffe2ad", WX - 0.78, 4.17, z); }
    for (let i = 0; i < 9; i++) K.add(new THREE.TorusGeometry(0.27, 0.11, 8, 18), i % 2 ? "#17171a" : "#1f1e1f", WX - 0.5 - r() * 0.2, 0.12 + (i % 3) * 0.2, WZ + 2.6 + (i / 3 | 0) * 0.75, PI / 2, 0, r());
    // the drum, its rings and the sheet of steel on top
    const [dx, dz] = DRUM, R = 0.31; K.add(new THREE.CylinderGeometry(R, R, TOP - 0.02, 28, 1, true), "#8a4426", dx, TOP / 2, dz); for (const y of [0.03, 0.31, 0.61, TOP - 0.02]) K.add(new THREE.TorusGeometry(R + 0.006, 0.015, 6, 28).rotateX(PI / 2), "#54281a", dx, y, dz); K.add(new THREE.CylinderGeometry(R - 0.01, R - 0.01, 0.01, 28), "#6d3722", dx, TOP - 0.03, dz);
    for (const [x, z, y] of [[dx + 0.95, dz - 1, 0.2], [dx + 0.9, dz + 1, 0.2], [dx + 0.95, dz + 1.05, 0.55]]) K.add(new THREE.TorusGeometry(0.3, 0.13, 8, 18), "#1b1b1d", x, y, z, PI / 2, 0, r());
    const sh = this._tex(64, 64, c => { const q = c.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, "rgba(0,0,0,.85)"); q.addColorStop(0.55, "rgba(0,0,0,.5)"); q.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }); this.shade = new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false }); this._put(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-PI / 2), this.shade, dx, 0.03, dz);
    // the dust a model throws up when it lands
    const puff = this._tex(64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,.8)"); q.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }); this.dust = Array.from({ length: lite ? 0 : 14 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: "#c9a57c", transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData.a = i / 14 * 6.28; this.group.add(s); return s; });
    // ---- the gate: pipe frame, chain link, two leaves, and the arena's light and people behind it
    const [gx, gz] = GATE, link = this._tex(128, 128, c => { c.clearRect(0, 0, 128, 128); c.lineWidth = 7; for (const [col, o] of [["#3a3630", 3], ["#c5bdb0", 0]]) { c.strokeStyle = col; c.beginPath(); for (const [a, b, d, e] of [[-8, 56, 72, 136], [56, -8, 136, 72], [-8, 72, 72, -8], [56, 136, 136, 56]]) { c.moveTo(a, b + o); c.lineTo(d, e + o); } c.stroke(); c.lineWidth = 5; } }); link.wrapS = link.wrapT = THREE.RepeatWrapping;
    const mesh = (w, h) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 6.5, uv.getY(i) * h * 6.5); return new THREE.Mesh(g, this.wire); }; this.wire = new THREE.MeshStandardMaterial({ map: link, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3 });
    const LW = 2, LH = 3; this.leaves = [-1, 1].map(s => { const g = new THREE.Group(), b = new Bits(); for (const x of [0.04, LW - 0.04]) b.rod(V(-s * x, 0.06, 0), V(-s * x, LH, 0), 0.035, "#a29a8d", 8); for (const y of [0.08, LH * 0.5, LH]) b.rod(V(0, y, 0), V(-s * LW, y, 0), 0.03, "#a29a8d", 8); const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5 })), w = mesh(LW, LH); w.position.set(-s * LW / 2, LH / 2, 0); g.add(m, w); g.position.set(gx + s * LW, 0, gz); g.userData.s = s; this.group.add(g); return g; });
    for (const s of [-1, 1]) { steel.rod(V(gx + s * (LW + 0.12), 0, gz), V(gx + s * (LW + 0.12), 4.9, gz), 0.1, "#77706a", 10); for (let i = 0; i < 2; i++) { const w = mesh(4, LH); w.position.set(gx + s * (LW + 2.2 + i * 4), LH / 2, gz); this.group.add(w); steel.rod(V(gx + s * (LW + 4.2 + i * 4), 0, gz), V(gx + s * (LW + 4.2 + i * 4), LH + 0.1, gz), 0.045, "#8a8379", 8); } steel.rod(V(gx + s * (LW + 0.1), LH, gz), V(gx + s * (LW + 8.2), LH, gz), 0.03, "#8a8379", 7); for (let i = 0; i < 22; i++) steel.add(new THREE.TorusGeometry(0.19, 0.008, 4, 12), "#9d968b", gx + s * (LW + 0.3 + i * 0.37), LH + 0.17, gz, 0, 0.9, 0); }
    const say = this._tex(768, 288, (c, w, h) => { c.fillStyle = "#130e0b"; c.fillRect(0, 0, w, h); c.fillStyle = "#f0bf1a"; for (let x = -40; x < w; x += 64) for (const y of [0, h - 22]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 32, y); c.lineTo(x + 54, y + 22); c.lineTo(x + 22, y + 22); c.fill(); } c.font = "700 122px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.shadowColor = "#ff5a14"; c.shadowBlur = 26; c.fillStyle = "#ffe6b8"; c.fillText("RIGS ONLY", w / 2, h * 0.31, w - 60); c.fillText("PAST HERE", w / 2, h * 0.7, w - 60); }); this._put(new THREE.PlaneGeometry(2.56, 0.96), new THREE.MeshBasicMaterial({ map: say, fog: false }), gx, 3.9, gz + 0.1); K.box(2.7, 1.08, 0.12, "#1d1612", gx, 3.9, gz); steel.rod(V(gx - LW - 0.12, 4.5, gz), V(gx + LW + 0.12, 4.5, gz), 0.05, "#77706a", 8);
    // (behind it the stands, full, and dark at the edges so that no end of them shows)
    const crowd = this._tex(this.lite ? 1024 : 2048, 384, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#2a1620"); g.addColorStop(0.35, "#7a3a1f"); g.addColorStop(0.75, "#ffb35a"); g.addColorStop(1, "#ffe2a8"); c.fillStyle = g; c.fillRect(0, 0, w, h); const R2 = seeded(5); for (let row = 0; row < 9; row++) { const y = h * (0.3 + row * 0.066), s = 7 + row * 1.5; for (let x = 0; x < w; x += s * 1.15) { const k = R2(), a = 30 + row * 4; c.fillStyle = `rgb(${a + k * 30 | 0},${a * 0.55 + k * 12 | 0},${a * 0.4 | 0})`; const q = x + R2() * 5, up = R2() < 0.22; c.beginPath(); c.arc(q, y, s * 0.36, 0, 7); c.fill(); c.fillRect(q - s * 0.48, y + s * 0.3, s * 0.96, s * 1.4); if (up) { c.fillRect(q - s * 0.55, y - s * 0.9, s * 0.22, s * 1.5); c.fillRect(q + s * 0.34, y - s * 0.9, s * 0.22, s * 1.5); } } } c.globalCompositeOperation = "destination-out"; for (const [x0, y0, x1, y1] of [[0, 0, 0, h * 0.24], [0, 0, w * 0.2, 0], [w, 0, w * 0.8, 0]]) { const q = c.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, "#000"); q.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = q; c.fillRect(0, 0, w, h); } });
    this.people = this._put(new THREE.PlaneGeometry(64, 11), new THREE.MeshBasicMaterial({ map: crowd, fog: false, transparent: true, depthWrite: false }), gx, 4.6, gz - 15); this._put(new THREE.PlaneGeometry(90, 15).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: "#8a6540", roughness: 1, emissive: "#a8642a", emissiveIntensity: 0.35 }), gx, 0.02, gz - 7.6);
    const halo = this._tex(64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.2, "rgba(255,255,255,.42)"); q.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }); this.lights = []; for (const [x, y, z, k, color, o] of [[gx - 6.5, 8.4, gz - 11, 9, "#fff0cf", 0.95], [gx + 6.5, 8.4, gz - 11, 9, "#fff0cf", 0.95], [gx, 2.3, gz - 6, 15, "#ff9a46", 0.5], [WX - 0.9, 3.7, WZ - 1.1, 2.6, "#ffcf8a", 0.4], [WX - 0.9, 3.7, WZ + 1.1, 2.6, "#ffcf8a", 0.4]]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: o, fog: false })); s.position.set(x, y, z); s.scale.setScalar(k); this.group.add(s); if (k > 8) this.lights.push([s, o]); }
    for (const s of [-1, 1]) steel.rod(V(gx + s * 6.5, 0, gz - 11.2), V(gx + s * 6.5, 8.2, gz - 11.2), 0.12, "#4a423b", 8);
    const solid = (b, o) => { const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, ...o })); this.group.add(m); }; solid(K, { roughness: 0.82 }); solid(steel, { roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide }); this.group.add(glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    this.stand = new THREE.Group(); this.stand.scale.setScalar(SMALL); this.stand.position.set(dx, TOP, dz); this.group.add(this.stand);
  }
  // one poster: a sheet with its corners coming away
  _sheet(n, w, h, curl, seed) { const I = this.info, g = new THREE.PlaneGeometry(w, h, 8, 10), p = g.attributes.position, uv = g.attributes.uv, r = seeded(seed), c = [r(), r(), r(), r()], x0 = n % I.cols / I.cols, y1 = 1 - Math.floor(n / I.cols) / I.rows; for (let i = 0; i < p.count; i++) { const u = uv.getX(i), v = uv.getY(i); let z = 0; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b], k) => { const d = Math.max(0, 1 - (Math.abs(u - a) + Math.abs(v - b) * 1.3) / 0.42); z += d * d * curl * c[k]; }); z += 0.004 * Math.sin(u * 9 + seed) * Math.sin(v * 7 + seed); p.setZ(i, z); uv.setXY(i, x0 + u / I.cols, y1 - (1 - v) / I.rows); } g.computeVertexNormals(); return g.rotateY(-PI / 2); }
  _paper(info, img) {
    this.info = info; let pic = img; if (this.lite) { pic = document.createElement("canvas"); pic.width = img.naturalWidth >> 1; pic.height = img.naturalHeight >> 1; const c = pic.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(img, 0, 0, pic.width, pic.height); } const t = this.map = new THREE.Texture(pic); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; this.own.push(t);
    const mat = k => new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: k }), m = this.ink = mat(0.34);
    // what was up before: older ones, faded and half covered, all over the wall
    const r = seeded(7), P = [], U = [], N = info.ids.length; for (let i = 0; i < 64; i++) { const g = this._sheet((i * 7 + 3) % N, PW * (0.8 + r() * 0.5), PH * (0.8 + r() * 0.5), 0.05, i + 9).toNonIndexed(), a = (r() - 0.5) * 0.34; g.rotateX(a); g.translate(WX - 0.015 - i * 0.0003, 0.35 + r() * 3.2, WZ - 2 + (r() - 0.5) * 13.6); P.push(...g.attributes.position.array); U.push(...g.attributes.uv.array); g.dispose(); }
    const og = new THREE.BufferGeometry(); og.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); og.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); og.computeVertexNormals(); const faded = mat(0.05); faded.color.set("#6b5a49"); faded.emissive.set("#b98d66"); this._put(og, faded);
    this.posters = info.ids.map((id, n) => { const q = this._put(this._sheet(n, PW, PH, 0.07, n * 13 + 5), m); q.userData = { id, tip: (r() - 0.5) * 0.09, oy: (r() - 0.5) * 0.02, oz: (r() - 0.5) * 0.02, lift: 0 }; return q; });
    const b = this.big = this._put(this._sheet(0, 1.15, 1.15 * PH / PW, 0.05, 3), m, WX - 0.05, 1.5, DRUM[1]); b.rotation.x = 0.03; this.laid = ""; if (this.picked) this._behind(this.picked);
  }
  // the posters hung as the free part of the screen wants them: as many side by side as makes them biggest
  _hang(fw, fh) {
    const n = this.posters.length; if (!n) return; const best = hang(n, fw, fh);
    const key = best.c + "x" + best.r; if (key !== this.laid) { this.laid = key; const y0 = Math.max(best.h / 2 + 0.12, 2.02); this.grid = { ...best, y: y0 }; this.posters.forEach((q, i) => { const row = Math.floor(i / best.c), inRow = row === best.r - 1 ? n - row * best.c : best.c, col = i % best.c, d = q.userData; q.position.set(WX - 0.05 - (i % 3) * 0.004, y0 + best.h / 2 - (row + 0.5) * (PH + GAP) + d.oy, WZ - (inRow / 2 - col - 0.5) * (PW + GAP) + d.oz); q.rotation.x = d.tip; }); }
  }
  // ---------------------------------------------------------------- going from one to the next
  go(at, now) { if (at === this.at) return; const calm = now || still(); this.was = this.at; this.from = calm || !this.pos ? null : { ...this.pos }; this.k = calm ? 1 : 0; this.at = at; this.long = this.was === "yard" || at === "yard" ? 1.05 : 0.85; this.turn = this.tilt = 0; this.view.dirty = true; this.open = 0; this.near = 1; this.walk = null; }
  get busy() { return this.k < 1 || this.drop < 1 || !!this.walk; }
  get settled() { return this.k >= 1; }
  get quick() { return this.at !== "yard" || this.k < 1; }
  _behind(id) { const n = this.info.ids.indexOf(id); if (n < 0) return; this.big.geometry.dispose(); this.big.geometry = this._sheet(n, 1.15, 1.15 * PH / PW, 0.05, 3 + n); }
  // this arena's model, let fall onto the drum. land(): when it hits
  pick(id, rigs, land) {
    if (this.junk) this.junk.dispose(); this.picked = id; if (this.info) this._behind(id); const J = this.junk = new Junk(id, { lite: this.lite, rigs, calm: still() || this.lite }); this.stand.add(J.group); this.low = J.high + (J._dips() || id === "jumps" ? 2.2 : 1.5); this.turn = this.tilt = 0; this.land = land; this.view.dirty = true; this.hit = false; if (still()) { this.drop = 1; this.hit = true; land && land(); } else this.drop = this.at === "drum" && this.k >= 1 ? 0 : -0.55; this._fall();
  }
  _fall() { const t = clamp(this.drop, 0, 1) * 0.95, g = 9.8, T = 0.4; let y = 0, tip = 0; if (this.drop <= 0) y = 1.6; else if (t < T) y = g / 2 * (T * T - t * t); else if (t < T + 0.3) { const u = t - T; y = 1.47 * u - g / 2 * u * u; tip = Math.sin(u / 0.3 * PI) * 0.06; } else if (t < T + 0.45) { const u = t - T - 0.3; y = Math.max(0, 0.735 * u - g / 2 * u * u); tip = -Math.sin(u / 0.15 * PI) * 0.02; } this.stand.position.y = TOP + y + this.low * SMALL; this.stand.rotation.set(0, this.face(), tip); this.stand.visible = this.drop > 0; if (t >= T && !this.hit) { this.hit = true; this.puffed = 0; this.land && this.land(); } }
  face() { return PI / 2 - 0.32 + this.turn + (this.sway || 0); }
  // through the gate: it swings open and the camera goes in. done(): when it is time to drive
  enter(done) { if (still() || this.at !== "gate") return done(); this.walk = { t: 0, done }; }
  drag(dx, dy) { if (this.at === "yard") return false; if (this.at === "drum") { this.turn += dx * 0.009; this.tilt = clamp(this.tilt + dy * 0.004, -0.22, 0.5); this.held = 2.5; this._fall(); } else if (this.at === "wall") { this.turn = clamp(this.turn + dx * 0.002, -0.16, 0.16); this.tilt = clamp(this.tilt + dy * 0.002, -0.08, 0.1); } this.view.dirty = true; return true; }
  tick(dt, calm) {
    if (this.k < 1) { this.k = Math.min(1, this.k + Math.min(dt, 0.05) / this.long); this.view.dirty = true; if (this.k >= 1 && this.onthere) this.onthere(this.at); }
    if (this.drop < 1) { this.drop = Math.min(1, this.drop + Math.min(dt, 0.04) / 0.95); this._fall(); this.view.dirty = true; }
    if (this.walk) { const w = this.walk; w.t += Math.min(dt, 0.05); this.open = ease(clamp(w.t / 0.75, 0, 1)); this.near = 1 - 0.75 * ease(clamp((w.t - 0.25) / 1, 0, 1)); this.view.dirty = true; if (w.t > 1.15) { this.walk = null; w.done(); } }
    if (this.at === "yard") return; if (!calm && !(this.view.held && this.view.held())) { if (this.at === "drum") { this.held = Math.max(0, (this.held || 0) - dt); if (!this.held) this.slow = (this.slow || 0) + dt; this.sway = 0.24 * Math.sin((this.slow || 0) * 0.3); if (this.junk && this.drop >= 1) this.junk.step(Math.min(dt, 0.05)); if (this.drop >= 1) this._fall(); } }
    if (this.puffed < 1) { this.puffed += dt / 0.8; const u = clamp(this.puffed, 0, 1); for (const s of this.dust) { const a = s.userData.a, d = 0.3 + 0.35 * Math.sqrt(u); s.visible = u < 1; s.position.set(DRUM[0] + Math.cos(a) * d, TOP + 0.05 + u * 0.12 * (1 + Math.sin(a * 5)), DRUM[1] + Math.sin(a) * d); s.scale.setScalar(0.12 + u * 0.3); s.material.opacity = 0.5 * (1 - u); } this.view.dirty = true; }
  }
  draw() {
    const S = this.view.set, on = this.at !== "yard" || this.k < 1; this.group.visible = on; if (!on) return; const L = S.lamp, to = this.at === "yard" ? null : this.at === "gate" ? [GATE[0], 2.6, GATE[1] + 2.6, 30] : this.at === "drum" ? [DRUM[0] - 0.9, 2.3, DRUM[1] + 0.9, 13] : [WX - 2.3, 2.9, WZ, 24]; if (L) { if (!this.home) { this.home = L.position.clone(); this.warm = L.color.clone(); } if (to && (this.k > 0.25 || !this.from)) { L.position.set(to[0], to[1], to[2]); L.intensity = to[3]; L.color.set(this.at === "gate" ? "#ffb877" : "#ffe3c2"); } else if (!to) { L.position.copy(this.home); L.color.copy(this.warm); } }      // (one lamp carried along: another would have every shader built again)
    for (const g of this.leaves) g.rotation.y = g.userData.s * -1.75 * this.open; if (!still() && !this.lite) { const t = this.view.t; this.lights.forEach(([s, o], i) => { s.material.opacity = o * (0.93 + 0.07 * Math.sin(t * 7 + i * 2)); }); }
    for (const q of this.posters) { const d = q.userData, want = d.id === this.hover ? 1 : 0; if (d.lift !== want) { d.lift = want; q.position.x = WX - 0.05 - want * 0.05; q.scale.setScalar(1 + want * 0.05); } }
  }
  // Where the camera is: [x, y, z, the way it looks (rad, 0 toward +Z, a quarter turn to +X), how far down].
  _stand(at, fw, fh) {
    const asp = fw / fh;
    if (at === "wall") { this._hang(fw, fh); const g = this.grid || { w: 1.7, h: 3.1, y: 1.8 }, d = Math.max(g.h / 2 / TAN, g.w / 2 / (TAN * asp)) * 1.035, a = this.turn; return [WX - Math.cos(a) * d, g.y + Math.sin(this.tilt) * d, WZ + Math.sin(a) * d, PI / 2 + a, this.tilt]; }
    if (at === "drum") { const p = clamp(0.5 + this.tilt, 0.16, 1.05), d = Math.max(0.62 / (TAN * asp), 0.5 / TAN) * 1.0 + 0.12, y = TOP + (asp < 0.9 ? 0.2 : 0.1); return [DRUM[0] - Math.cos(p) * d, y + Math.sin(p) * d, DRUM[1], PI / 2, p]; }
    const d = (asp < 1 ? 5.9 : 5.2) * this.near; return [GATE[0], 1.75 + 0.1 * this.near, GATE[1] + d, PI, asp < 1 ? -0.14 * this.near : -0.17 * this.near];
  }
  pose(P, fw, fh) {
    const d = P.look.clone().sub(P.pos).normalize(), yard = [P.pos.x, P.pos.y, P.pos.z, Math.atan2(d.x, d.z), -Math.asin(d.y)]; let q = this.at === "yard" ? yard : this._stand(this.at, fw, fh); if (this.k < 1 && this.from) { const u = ease(this.k), f = this.from.q; q = q.map((v, i) => f[i] + (v - f[i]) * u); } this.pos = { q }; if (this.at === "yard" && this.k >= 1) return P;
    const [x, y, z, a, t] = q, pos = V(x, y, z); return { pos, look: V(x + Math.sin(a) * Math.cos(t), y - Math.sin(t), z + Math.cos(a) * Math.cos(t)) };
  }
  // where poster i is on the screen: [left, top, width, height]
  box(i) { const q = this.posters[i], v = this.view; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, y] = v.toScreen(V(q.position.x, q.position.y + b * PH / 2, q.position.z + a * PW / 2)); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1 - x0, y1 - y0]; }
  dispose() { if (this.junk) this.junk.dispose(); this.junk = null; for (const t of this.own) t.dispose(); this.own = []; }      // (the rest is the scene's, and goes with it)
}
// The stage of this EventView, built the first time it is asked for.
export const stageOf = view => view.stage || (view.stage = new BillView(view));
