// The pit wall (the owner, 2027-01-01, of the racing menu's answer to the trail menu: "You're at the crew's table with a track map
// pinned down. Tap a track and it rises up as a 3D model, with a little car running the lap and your best time chalked beside each
// corner. Then you walk out to the starting grid, where a board sets opponents, laps and weather"). The words and keys are js/pit.js.
//
// It is a guest in the picture the racing menu already has up (js/event-view.js, js/grid-set.js), so there is nothing to wait for: the
// crew's table stands in front of the timing stand, the camera only walks over to it, and then out to your rig on the grid. The
// land of a track is the trail menu's (js/land.js). Metres; as there, the camera looks toward +Z, so the left of the screen is +X.
import * as THREE from "../vendor/three.module.min.js";
import { Bits, drawn } from "./camp.js";
import { Land, loadLand } from "./land.js";
import { FarRig, farReady } from "./rival-far.js";
import { Weather } from "./scenery.js";

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAN = Math.tan(38 * PI / 360);
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const TABLE = V(7.3, 0.95, 5.3), YAW = 0.3, PAPER = "#f4ecd8", INK = "#1c2230";      // where the middle of the table's top is; the way the camera looks at the board
const WALK = 1.05, LEAN = 0.75, RISE = 0.5;      // s: out to the grid, over to the table, a track up off it
// The sheets on the table: so many across and down, each so big, and the table under them. Upright screens, and wide ones.
const LAY = { tall: { cols: 3, w: 0.62, d: 0.775, gap: 0.04 }, wide: { cols: 5, w: 0.62, d: 0.775, gap: 0.045 } };
// The sky over the grid by the hour: [zenith, horizon, ground], fog, the light and how strong, the light from above and below
const HOUR = {
  night: null,
  trail: [["#3c7cc6", "#cfe1f0", "#565d66"], "#bccddb", "#fff3de", 3, ["#dce9fb", "#6d665c", 1.5]],
  morning: [["#5d93cf", "#f2dfc6", "#5d5f63"], "#dccfbf", "#ffe2b8", 2.9, ["#dbe4f4", "#6f6558", 1.35]],
  noon: [["#2f74c6", "#c4dcf1", "#5a6068"], "#bdd0e0", "#ffffff", 3.4, ["#e4eefc", "#70695f", 1.6]],
  golden: [["#47699f", "#ffb76e", "#5a4a42"], "#d79a6b", "#ffc27a", 3, ["#cdb9b0", "#6b5142", 1.15]],
  dusk: [["#202a55", "#d0766a", "#33303c"], "#6c5266", "#ffb4a0", 1.9, ["#a59bcb", "#4a3c40", 0.95]]
};
const GREY = { overcast: 0.62, rain: 0.8, snow: 0.72 };

// What the lap is driven at, for the little car: slower the sharper the road turns. Returns the time each route point is passed at, s.
function pace(x, z, loop) {
  const n = x.length, d = new Float32Array(n), v = new Float32Array(n), W = i => loop ? (i + n) % n : clamp(i, 0, n - 1); let long = 0;
  for (let i = 1; i < n; i++) { d[i] = Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); long += d[i]; }
  for (let i = 0; i < n; i++) { const a = W(i - 2), b = W(i + 2), ax = x[i] - x[a], az = z[i] - z[a], bx = x[b] - x[i], bz = z[b] - z[i], la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1, turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / ((la + lb) / 2); v[i] = Math.min(75, Math.sqrt(14 / Math.max(turn, 1e-4))); }
  for (let r = 0; r < 2; r++) { for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 7 * d[i])); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 11 * d[i + 1])); if (loop) v[0] = v[n - 1] = Math.min(v[0], v[n - 1]); }
  const t = new Float32Array(n); for (let i = 1; i < n; i++) t[i] = t[i - 1] + d[i] / Math.max(6, (v[i] + v[i - 1]) / 2);
  const k = clamp(long / 260, 15, 30) / t[n - 1]; for (let i = 0; i < n; i++) t[i] *= k; return t;      // (however long the lap, somebody will watch it)
}

export class PitWall {
  // maps: [{ id, name }] in the order they lie on the table. room(): the part of the screen the words leave free. onframe(): after each picture.
  constructor(view, maps, { room, onframe }) {
    Object.assign(this, { view, maps, room, onframe }); this.at = "table"; this.land = null; this.turn = this.tilt = this.rise = this.idle = this.lap = 0; this.zoom = 1; this.own = []; this.dim = 1; this.dirty = true; this.moving = null; this.free = null; this.share = [0.6, 0.94];
    const g = this.group = new THREE.Group(); g.visible = false; view.scene.add(g); this.home = { sky: view.set.sky, fog: view.scene.fog.color.clone(), near: view.scene.fog.near, far: view.scene.fog.far, sun: view.sun.color.clone(), k: view.sun.intensity, pos: view.sun.position.clone(), hemi: [view.hemi.color.clone(), view.hemi.groundColor.clone(), view.hemi.intensity], rough: view.set.floor.material.roughness };
    this._maps(); this._boards(); this.now = view.seen ? { pos: view.cam.position.clone(), look: view.seen.look.clone() } : null; view.guest = this; view.dirty = true; if (this.now) this._go(LEAN);
    view._warm(g).then(() => { if (this.gone) return; g.visible = true; this.dirty = this.shade = true; }, () => { g.visible = true; });
  }
  // ---- the sheets: every track's own line, drawn on paper. One picture for all of them
  _maps() {
    const C = this.cell = this.view.lite ? 256 : 400, side = Math.ceil(Math.sqrt(this.maps.length)), t = this.atlas = drawn(C * side, C * 1.25 * side, (c, w, h) => { c.fillStyle = PAPER; c.fillRect(0, 0, w, h); }); this.side = side; this.own.push(t);
    this.paper = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false }); this.maps.forEach((m, i) => { this._draw(i, null); loadLand(m.id).then(L => { if (!this.gone) { this._draw(i, L.route); t.needsUpdate = true; this.dirty = true; } }).catch(() => {}); });
  }
  _draw(i, R) {
    const C = this.cell, S = this.side, c = this.atlas.image.getContext("2d"), q = C / 400; c.save(); c.translate(i % S * C, (i / S | 0) * C * 1.25); c.scale(q, q); c.beginPath(); c.rect(0, 0, 400, 500); c.clip(); c.fillStyle = PAPER; c.fillRect(0, 0, 400, 500);
    c.strokeStyle = "rgba(52,98,150,.17)"; c.lineWidth = 1.5; c.beginPath(); for (let k = 20; k < 500; k += 30) { if (k < 400) { c.moveTo(k, 0); c.lineTo(k, 500); } c.moveTo(0, k); c.lineTo(400, k); } c.stroke(); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(9, 9, 382, 482);
    if (R) {
      let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (let k = 0; k < R.n; k++) { a = Math.min(a, R.x[k]); b = Math.max(b, R.x[k]); e = Math.min(e, R.z[k]); f = Math.max(f, R.z[k]); }
      const k = Math.min(320 / Math.max(b - a, 1), 262 / Math.max(f - e, 1)), ox = 200 - (a + b) / 2 * k, oy = 186 - (e + f) / 2 * k, line = (w, col) => { c.beginPath(); for (let p = 0; p < R.n; p++) c.lineTo(ox + R.x[p] * k, oy + R.z[p] * k); if (R.loop) c.closePath(); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
      c.lineJoin = c.lineCap = "round"; line(15, INK); line(7, "#e8432e"); const d = (p, col) => { c.beginPath(); c.arc(ox + R.x[p] * k, oy + R.z[p] * k, 11, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); }; d(0, "#ffffff"); if (!R.loop) d(R.n - 1, "#ffcf3a");
    } c.restore();
  }
  // The table and the sheets on it, laid out for this shape of screen
  _lay(tall) {
    if (this.tall === tall) return; this.tall = tall; if (this.desk) { this.desk.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.desk.removeFromParent(); }
    const L = LAY[tall ? "tall" : "wide"], n = this.maps.length, rows = Math.ceil(n / L.cols), W = this.W = L.cols * (L.w + L.gap) + 0.13, D = this.D = rows * (L.d + L.gap) + 0.12, g = this.desk = new THREE.Group(), K = new Bits(), steel = new Bits(), y = 0, H = TABLE.y; g.position.copy(TABLE); this.group.add(g);
    K.box(W, 0.05, D, "#2b3038", 0, y - 0.025, 0).box(W + 0.03, 0.075, 0.03, "#c8202a", 0, y - 0.02, -D / 2 - 0.01); for (const a of [-1, 1]) for (const b of [-1, 1]) steel.rod(V(a * (W / 2 - 0.1), y - 0.05, b * (D / 2 - 0.1)), V(a * (W / 2 - 0.1), -H, b * (D / 2 - 0.1)), 0.03, "#aeb6bf", 8); steel.box(W - 0.2, 0.03, 0.03, "#aeb6bf", 0, -H + 0.25, D / 2 - 0.1);
    const pos = [], uv = [], idx = []; this.spots = this.maps.map((m, i) => {
      const r = i / L.cols | 0, c = i % L.cols, last = r === rows - 1 ? n - r * L.cols : L.cols, x = (c - (last - 1) / 2) * (L.w + L.gap), z = ((rows - 1) / 2 - r) * (L.d + L.gap), turn = ((i * 37) % 7 - 3) * 0.007, C = Math.cos(turn), S = Math.sin(turn), at = (a, b) => [-(x + a * C - b * S), 0.004 + i * 0.0004, z + a * S + b * C], k = pos.length / 3, U = i % this.side / this.side, T = 1 - (i / this.side | 0) / this.side, q = 1 / this.side;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...at(a * L.w / 2, b * L.d / 2)); uv.push(U + (a + 1) / 2 * q, T - (1 - b) / 2 * q); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      K.flat([at(-L.w / 2 - 0.008, -L.d / 2 - 0.012), at(L.w / 2 + 0.014, -L.d / 2 - 0.012), at(L.w / 2 + 0.014, L.d / 2), at(-L.w / 2 - 0.008, -L.d / 2 - 0.012), at(L.w / 2 + 0.014, L.d / 2), at(-L.w / 2 - 0.008, L.d / 2)].map(p => [p[0], 0.002, p[2]]), "#0d0f13");
      const pin = at(0, L.d / 2 - 0.035); K.add(new THREE.SphereGeometry(0.016, 12, 8), "#e0271f", pin[0], 0.022, pin[2]); steel.add(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 5), "#d8dde2", pin[0], 0.01, pin[2]);
      return { mid: V(...at(0, 0)).add(TABLE), foot: V(...at(0, -L.d * 0.33)).add(TABLE), a: V(...at(-L.w / 2, 0)).add(TABLE), b: V(...at(L.w / 2, 0)).add(TABLE), top: V(...at(0, L.d / 2)).add(TABLE), low: V(...at(0, -L.d / 2)).add(TABLE) }; });
    // what a crew leaves lying about: a mug, a stopwatch, two markers
    const ex = W / 2 - 0.045, ez = D / 2 - 0.05; steel.add(new THREE.CylinderGeometry(0.04, 0.036, 0.095, 18, 1), "#e9edf0", -ex + 0.02, 0.048, ez); K.add(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 16), "#2a170c", -ex + 0.02, 0.097, ez); steel.add(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 20), "#c9ced4", ex, 0.01, -ez + 0.02); K.add(new THREE.CylinderGeometry(0.03, 0.03, 0.003, 20), "#f4f6f8", ex, 0.019, -ez + 0.02); for (const [q, c] of [[0, "#e0271f"], [0.03, "#1c6fd0"]]) K.add(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), c, ex - 0.005, 0.01, ez - 0.16 - q, PI / 2, 0, 0.15);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); g.add(new THREE.Mesh(geo, this.paper));
    this.matK = this.matK || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); this.matS = this.matS || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.5 });
    for (const [b, m] of [[K, this.matK], [steel, this.matS]]) { const q = b.mesh(m); q.castShadow = q.receiveShadow = !this.view.lite; g.add(q); } this.dirty = this.shade = true;
  }
  // ---- a track, up off the table
  async pick(id) {
    const i = this.maps.findIndex(m => m.id === id), token = this.want = {}; this._drop(); this.turn = this.tilt = 0; this.zoom = 1; this._to("land"); const data = await loadLand(id); if (this.gone || token !== this.want) return null;
    if (!this.spots) { const [, , w, h] = this.room(); this._lay(h > w); }      // a tap so quick that no frame has been drawn yet
    const L = this.land = new Land(data, { lite: this.view.lite }), P = data.route, n = P.n, h = this.stand = new THREE.Group(); this.id = id; this.from = this.spots[Math.max(0, i)].mid.clone(); h.add(L.group); this.group.add(h); this.rise = still() ? 1 : 0; this.lap = 0;
    // the lap the little car drives: where it is at each moment, and which part of it that is
    const path = this.path = []; for (let k = 0; k < n; k++) path.push(L.at(P.x[k], P.z[k], 0.009)); this.t = pace(P.x, P.z, P.loop); this.loop = P.loop; let from = 0;
    this.turns = L.stops.map(s => { let b = 1e18, at = from; for (let k = from; k < n; k++) { const d = (P.x[k] - s.x) ** 2 + (P.z[k] - s.z) ** 2; if (d < b - 1) { b = d; at = k; } } from = at; return at; });
    if (data.arena || n < 3) this.path = null; else { this.car = this.car || this._car(); L.group.add(this.car); this._own(); } this.idle = 0; this.dirty = this.shade = true; return L;
  }
  // A little car: your own rig, cut down from the one on the grid (js/rival-far.js); until that is made, and where it cannot be, a plain one
  _car() {
    const g = new THREE.Group(), K = new Bits(), red = this.view.model && this.view.model.paint ? "#" + this.view.model.paint.color.getHexString() : "#e0271f"; K.box(0.022, 0.0075, 0.05, red, 0, 0.0085, 0).box(0.018, 0.0075, 0.022, "#12161c", 0, 0.0155, 0.004).box(0.0165, 0.002, 0.018, red, 0, 0.02, 0.004).box(0.024, 0.002, 0.005, red, 0, 0.018, 0.023); for (const a of [-1, 1]) for (const b of [-1, 1]) K.add(new THREE.CylinderGeometry(0.0058, 0.0058, 0.006, 12).rotateZ(PI / 2), "#101113", a * 0.0105, 0.0058, b * 0.0155); K.p = K.p.map(q => q * 1.25);
    const m = K.mesh(this.matK); m.name = "plain"; g.add(m); return g;
  }
  async _own() {
    const v = this.view, M = v.model; if (!M || v.lite || this.mini || this.minis) return; this.minis = true;
    try { await farReady(); await new Promise(r => setTimeout(r, 700)); if (this.gone || !this.car || v.model !== M) return; const f = FarRig.of(v.coming, M), b = v.box; if (!f) return; f.sync(); const k = 0.074 / (b.max.z - b.min.z), h = new THREE.Group(); h.scale.setScalar(k); h.position.set(0, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k); h.add(f.root); f.root.traverse(o => { o.castShadow = false; }); await v._warm(h); if (this.gone) return f.dispose(); this.mini = f; this.car.clear(); this.car.add(h); this.dirty = true; } catch (e) { console.warn("The plain car will have to do", e); }
  }
  _drive(dt) {
    const P = this.path, T = this.t; if (!P) return; const n = P.length, all = T[n - 1]; this.lap += dt; const hold = this.loop ? 0 : 1.6, u = this.lap % (all + hold), q = Math.min(u, all); let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= q) lo = m; else hi = m; } const f = (q - T[lo]) / Math.max(1e-4, T[hi] - T[lo]), c = this.car;
    c.position.lerpVectors(P[lo], P[hi], clamp(f, 0, 1)); const a = P[Math.max(0, lo - 1)], b = P[Math.min(n - 1, hi + 1)], d = this._d || (this._d = V(0, 0, 0)); d.subVectors(b, a).normalize(); const h = Math.atan2(-d.x, -d.z), e = this._e || (this._e = new THREE.Euler(0, 0, 0, "YXZ")); e.set(Math.asin(clamp(d.y, -1, 1)), h, 0); c.quaternion.setFromEuler(e);
    let s = -1; for (let i = 0; i < this.turns.length; i++) if (this.turns[i] <= lo + 2) s = i; this.part = s < 0 && this.loop ? this.turns.length - 1 : s;
  }
  _drop() { if (!this.land) return; if (this.car) this.car.removeFromParent(); this.land.dispose(); this.stand.removeFromParent(); this.land = this.path = null; this.shade = true; }
  back() { this.want = null; this._drop(); this.turn = this.tilt = 0; this.zoom = 1; this._to("table"); }
  // ---- the board on the grid: a black pit board on a stand, by the nose of your rig
  _boards() {
    const g = this.pit = new THREE.Group(), K = new Bits(); this.slab = new THREE.Group(); K.box(1.05, 1.03, 0.05, "#eef1f4", 0, 0, -0.035).box(1.02, 1.004, 0.06, "#0e1116", 0, 0, -0.03); this.matK = this.matK || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); const m = K.mesh(this.matK), B = new Bits(); m.castShadow = !this.view.lite; this.slab.add(m);
    for (const s of [-1, 1]) { B.rod(V(s * 0.42, 1.2, -0.12), V(s * 0.5, 0, -0.1), 0.022, "#c3cad1", 8); B.rod(V(s * 0.42, 1.2, -0.12), V(s * 0.5, 0, -0.75), 0.022, "#c3cad1", 8); } this.matS = this.matS || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.5 }); this.legs = B.mesh(this.matS); g.add(this.slab, this.legs); g.rotation.y = PI - YAW; g.visible = false; this.group.add(g); this.face = { w: 1, h: 1 };
  }
  // need: how high the writing part has to be for the keys, px. Upright the board fills the width; on a wide screen it leaves your rig in view
  board(need) { const [, , w, h] = this.room(), tall = h > w; this.need = need; this.share = [clamp(need / Math.max(1, h), tall ? 0.5 : 0.7, 0.965), tall ? w > 700 ? 0.8 : 0.95 : clamp(600 / w, 0.5, 0.72)]; this._bk = [w, h].join(); this.pit.visible = true; this._face(w, h); if (this.at !== "board") this._to("board"); this.dirty = this.shade = true; }
  _face(w, h) { const F = this.face, [sh, sw] = this.share; F.h = 1.5; F.w = F.h * (w * sw) / (h * sh); this.slab.scale.set(F.w, F.h, 1); this.legs.scale.set(F.w, 1, 1); this.slab.position.y = 0.3 + F.h / 2; const nose = this.view.box ? this.view.box.min.z : -2.3, tall = h > w; this.pit.position.set(tall ? 0.5 : -1.7, 0, Math.min(nose - (tall ? 1.1 : 0.5), -2.9)); this.pit.updateMatrixWorld(true); }
  faceBox() { const v = this.view, p = this._p || (this._p = V(0, 0, 0)), at = (x, y) => v.toScreen(this.slab.localToWorld(p.set(x, y, 0))), a = at(-0.5, 0.5), b = at(0.5, -0.5); return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
  // The hour and the weather over the grid, as they are picked. null: the night it always is there.
  setting(s) {
    const v = this.view, S = s && s.weather !== "clear" ? s.weather : "", T = s && !s.night ? HOUR[s.time] || HOUR.trail : null, key = T || S ? [s.night ? "night" : s.time, S].join() : ""; if (key === (this.key || "")) return; this.key = key; const H = this.home, U = v.dome.material.uniforms, g = GREY[S] || 0, grey = S === "snow" ? "#c9d2dc" : S === "rain" ? "#79848f" : "#a5afb8", night = !T, mix = (c, k = g) => new THREE.Color(c).lerp(new THREE.Color(grey).multiplyScalar(night ? 0.16 : 1), k), fog = v.scene.fog;
    const [a, b, c] = T ? T[0] : H.sky; U.a.value.copy(mix(a)); U.b.value.copy(mix(b)); U.g.value.copy(mix(c, g * 0.4)); fog.color.copy(mix(T ? T[1] : H.fog)); fog.near = S ? 24 : H.near; fog.far = S === "snow" ? 90 : S === "rain" ? 110 : H.far; v.sun.color.copy(T ? mix(T[2], g * 0.7) : H.sun); v.sun.intensity = (T ? T[3] : H.k) * (1 - g * (night ? 0.25 : 0.72)); const [q, r, k] = T ? T[4] : H.hemi; v.hemi.color.copy(mix(q, g * 0.6)); v.hemi.groundColor.copy(mix(r, 0)); v.hemi.intensity = k;
    const F = v.set.floor.material; F.roughness = S === "rain" ? 0.22 : H.rough; F.color.set(S === "snow" ? "#d7dde4" : S === "rain" ? "#8f959d" : "#ffffff"); if (S === "snow") F.color.multiplyScalar(night ? 2.2 : 2.6);
    if (this.fall) { this.fall.dispose(); this.fall = null; } if (S === "rain" || S === "snow") this.fall = new Weather(v.scene, S, v.lite ? 260 : 700, 22); if (this.fall) this.fall.update(0, v.cam.position); this.dirty = true;
  }
  // ---- going about
  _to(at) { if (this.at === at) return; const far = (this.at === "board") !== (at === "board"); this.at = at; this.idle = 0; this._go(far ? WALK : LEAN); }
  _go(secs) { const quick = still(); this.moving = this.now && !quick ? { t: 0, secs, pos: this.now.pos.clone(), look: this.now.look.clone(), free: this.free } : null; this.dirty = this.shade = true; this.free = quick ? null : this.free; }
  get settled() { return !this.moving && this.rise >= (this.land ? 1 : 0) && this.group.visible; }
  drag(dx, dy) { this.idle = 0; this.dirty = true; if (this.at === "land") { this.turn += dx * 0.011; this.tilt = clamp(this.tilt + dy * 0.006, -0.42, 0.6); } }
  near(k) { if (this.at !== "land") return; this.idle = 0; this.zoom = clamp(this.zoom / k, 0.42, 1.4); this.dirty = true; }
  // the part of the screen the picture is framed in, going from one to the next along with the camera
  rect() { const R = this.room(), m = this.moving; if (!m || !m.free) return this.free = R; const k = this._ease(m); return this.free = R.map((q, i) => Math.round(m.free[i] + (q - m.free[i]) * k)); }
  _ease(m) { const u = clamp(m.t / m.secs, 0, 1); return u * u * (3 - 2 * u); }
  step(dt, now, calm) {
    if (this.gone) return false; const v = this.view, quiet = still(), m = this.moving, [, , w, h] = this.room(); this.idle += dt; if (m) { m.t += dt; if (m.t >= m.secs) this.moving = null; this.dirty = true; } const tall = h > w; if (!m || this.tall === undefined) this._lay(tall); if (this.at === "board" && this._bk !== [w, h].join()) this.board(this.need);
    const L = this.land, held = v.held && v.held(); if (L) {
      if (this.rise < 1) { this.rise = Math.min(1, this.rise + (quiet ? 1 : dt / RISE)); this.dirty = this.shade = true; } const t = 1 - Math.pow(1 - this.rise, 3), S = this.S = this.tall ? 1.62 : 1.72, to = this._to3 || (this._to3 = V(0, 0, 0)); to.copy(TABLE); to.y += 0.07; this.stand.position.lerpVectors(this.from, to, t); this.stand.scale.setScalar(Math.max(0.02, S * t)); if (!quiet && !v.lite && !held && this.idle > 3.5 && this.at === "land") this.turn += dt * 0.1; this.stand.rotation.y = PI + this.turn;
      if (this.path) { this._drive(quiet || v.lite || held ? 0 : dt); if (!quiet && !v.lite && !held) this.run = true; }
    }
    const dim = L ? 1 - 0.72 * this.rise : 1; if (dim !== this.dim) { this.dim = dim; this.paper.color.setScalar(dim); } this.pit.visible = this.at === "board" || !!m && this.pit.visible;
    if (this.shade) { const a = this.at === "board" ? V(this.pit.position.x + 0.5, 0, this.pit.position.z + 2) : TABLE, s = v.sun; s.target.position.copy(a); s.position.copy(this.home.pos).add(a); v.shade = true; this.shade = false; this.dirty = true; }
    if (this.fall && !calm) { this.fall.update(dt, v.cam.position); this.dirty = true; } const draw = this.dirty || this.run && now - (v.drawn || 0) > 30; this.dirty = this.run = false; return draw;
  }
  // Where the camera wants to be
  _aim(fw, fh) {
    const asp = fw / fh; if (this.at === "board") { const F = this.face, [sh, sw] = this.share, P = this.pit.position, tall = Math.max(F.h / sh, F.w / sw / asp), f = V(-Math.sin(YAW), 0, Math.cos(YAW)), r = V(-Math.cos(YAW), 0, -Math.sin(YAW)), wide = tall * asp, look = V(P.x, 0.3 - tall * 0.018 + tall / 2, P.z); look.addScaledVector(r, fh > fw ? 0 : -(wide - F.w) / 2 + wide * 0.016); return { look, pos: look.clone().addScaledVector(f, -tall / 2 / TAN) }; }
    const land = this.at === "land" && this.land, pitch = this.at === "land" ? clamp(0.68 + this.tilt, 0.16, 1.4) : fh > fw ? 1.18 : 1.04, back = V(0, Math.sin(pitch), -Math.cos(pitch)), up = V(0, Math.cos(pitch), Math.sin(pitch)), look = TABLE.clone(); let reach;
    if (this.at === "land") { const Z = land ? land.size : { x: 0.5, z: 0.5, y: 0.25 }, S = this.S || 1.65, r = Math.hypot(Z.x, Z.z) * S, tall = Z.y * S * 0.5 * Math.cos(pitch) + r * Math.sin(pitch); look.y += 0.07 + Z.y * S * 0.34; reach = (Math.max(r * 0.96 / TAN / asp, tall * 1.05 / TAN) + r * 0.45 * Math.cos(pitch)) * this.zoom; }
    else { const W = this.W / 2, D = this.D / 2; reach = Math.max(W * 1.03 / TAN / asp + D * Math.cos(pitch), D * Math.sin(pitch) * 1.07 / TAN + D * Math.cos(pitch)); const spare = reach * TAN - D * Math.sin(pitch) * 1.07; look.addScaledVector(up, Math.max(0, spare) * 0.25); }
    return { look, pos: look.clone().addScaledVector(back, reach) };
  }
  pose(fw, fh) { const A = this._aim(fw, fh), m = this.moving; if (m) { const k = this._ease(m); A.pos.lerpVectors(m.pos, A.pos, k); A.look.lerpVectors(m.look, A.look, k); } return this.now = A; }
  // ---- where things are on the screen, px
  sheetBox(i) { const v = this.view, s = this.spots[i], a = v.toScreen(s.a), b = v.toScreen(s.b), f = v.toScreen(s.foot), t = v.toScreen(s.top), l = v.toScreen(s.low); return { x: f[0], y: f[1], w: Math.abs(b[0] - a[0]), top: t[1], low: l[1], left: Math.min(a[0], b[0]), right: Math.max(a[0], b[0]) }; }
  headOf(i) { return this.view.toScreen(this.stand.localToWorld((this._h || (this._h = V(0, 0, 0))).copy(this.land.heads[i]))); }
  info() { return Object.assign(this.view.info(), { at: this.at, land: this.land ? this.id : "", rise: this.rise, part: this.part, own: !!this.mini, settled: this.settled, sky: this.key || "", falls: !!this.fall }); }
  // The racing menu has its picture back, as it was
  leave() {
    if (this.gone) return; this.gone = true; this.want = null; this.setting(null); this._drop(); const v = this.view, H = this.home; v.guest = null; v.sun.position.copy(H.pos); v.sun.target.position.set(0, 0, 0); this.group.removeFromParent(); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (this.car) this.car.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    if (this.mini) this.mini.dispose(); for (const m of [this.paper, this.matK, this.matS]) if (m) m.dispose(); for (const t of this.own) t.dispose(); v.shade = v.dirty = true;
  }
}
