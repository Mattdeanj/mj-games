// The Playground from above: a Map key in the rig controls opens it, and a tap sets the rig down at that spot.
// It looks and works like the city's map (js/city-map.js on the Salt Lake City branch): drag, pinch, tap, Q to open.
// The picture is drawn once from the ground itself (surface type, shaded by slope), with every place named.
// red rock country (the town on Route 66): the same nine surfaces, in its colours
const RED = [[176, 124, 92], [214, 160, 126], [222, 170, 124], [92, 64, 46], [236, 240, 244], [150, 140, 92], [186, 150, 122], [128, 100, 78], [64, 64, 68]];
const COL = [[124, 96, 66], [128, 124, 118], [214, 190, 132], [74, 56, 40], [236, 240, 244], [84, 128, 62], [150, 144, 132], [140, 132, 120], [58, 60, 64]];
// the crater: red clay and green
// the kingdom: pale cobbles
const PALE = COL.slice(); PALE[8] = [196, 184, 160];
const CLAY = COL.slice(); CLAY[0] = [168, 104, 66]; CLAY[3] = [96, 56, 34]; CLAY[5] = [92, 124, 56];
const DUNE = [226, 190, 140], LOW = [176, 152, 122];      // the dunes: open sand, and the hard flats between and round them
const BOX0 = [-540, -410, 470, 470];      // the Playground; another place gives its own (`meta.play.box`)
export class PlayMap {
  constructor(game, play) {
    this.game = game; this.play = play; this.open = false; this.box = play.P.box || BOX0;
    const acts = game.app.hudEl.querySelector(".actions"); if (!acts) return;
    const b = this.key = document.createElement("button"); b.className = "key"; b.type = "button"; b.title = "See " + (play.P.town || play.P.habitat ? play.title : "the Playground") + " from above. Tap a spot to be set down there."; b.textContent = "Map";
    const k = document.createElement("kbd"); k.textContent = "Q"; b.append(k); b.onclick = () => this.toggle();
    acts.insertBefore(b, acts.querySelector(".acts-fold"));
    addEventListener("keydown", this._kd = e => { if (e.code === "KeyQ" && !e.repeat && !game.done) this.toggle(); else if (e.code === "Escape" && this.open) { e.stopPropagation(); this.toggle(); } }, true);
  }

  toggle() {
    const g = this.game; if (g.done || g.app._swap) return;
    if (this.open) { this.open = false; this.el.remove(); this.el = null; g.paused = this._was; g.last = performance.now(); return; }
    if (g.paused) return;
    this.play.list(false); this.open = true; this._was = g.paused; g.paused = true;
    const el = this.el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:60;background:rgba(14,15,17,.94);display:flex;flex-direction:column;touch-action:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    const bar = document.createElement("div"); bar.style.cssText = "display:flex;align-items:center;gap:10px;padding:8px 10px;color:#f1e8d6;font:600 15px/1.2 var(--display, sans-serif);letter-spacing:.04em";
    const t = document.createElement("div"); t.style.flex = "1"; t.textContent = "TAP A SPOT TO GO THERE · PINCH TO ZOOM";
    const x = document.createElement("button"); x.className = "key"; x.type = "button"; x.textContent = "Close"; x.onclick = () => this.toggle();
    bar.append(t, x);
    const wrap = document.createElement("div"); wrap.style.cssText = "flex:1;min-height:0;position:relative;overflow:hidden";
    const c = this.canvas = document.createElement("canvas"); c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;cursor:crosshair;touch-action:none";
    wrap.append(c); el.append(bar, wrap); document.body.append(el);
    this._base(); this.zoom = 1; this.cx = null; this._draw();
    // one finger drags the map, two pinch it, the wheel zooms; a tap that did not move goes there
    const pts = new Map(); let moved = 0, pinch = 0;
    const spread = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    c.addEventListener("pointerdown", e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) moved = 0; else { moved = 99; pinch = spread(); } });
    c.addEventListener("pointermove", e => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) { const d = spread(); if (pinch > 0) this.zoom = Math.max(1, Math.min(8, this.zoom * d / pinch)); pinch = d; this._draw(); return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) { this.cx -= dx / this.k; this.cz -= dy / this.k; this._draw(); }
    });
    const up = e => { const had = pts.delete(e.pointerId); if (had && e.type === "pointerup" && !pts.size && moved <= 8) { const r = c.getBoundingClientRect(); this._go(e.clientX - r.left, e.clientY - r.top); } };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => { e.preventDefault(); this.zoom = Math.max(1, Math.min(8, this.zoom * (e.deltaY < 0 ? 1.25 : 0.8))); this._draw(); }, { passive: false });
  }

  // The dunes from above: miles of one colour, so it is the light on them that draws the picture. Read from the coarse ground,
  // which is all there (the close-up ground comes and goes with the rig), a pixel every 8 m.
  _baseDunes() {
    const w = this.game.world, [X0, Z0, X1, Z1] = this.box, S = 8, W = (X1 - X0) / S, H = (Z1 - Z0) / S, c = this.base = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d"), im = x.createImageData(W, H), d = im.data, h = new Float32Array((W + 1) * (H + 1));
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) h[j * (W + 1) + i] = w.coarse(X0 + i * S, Z0 + j * S);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const o = j * (W + 1) + i, sh = Math.max(0.45, Math.min(1.25, 0.95 + (h[o + W + 2] - h[o]) / S * 1.1)), k = Math.max(0, Math.min(1, (h[o] - 68) / 70)), q = (j * W + i) * 4;
      for (let e = 0; e < 3; e++) d[q + e] = (LOW[e] + (DUNE[e] - LOW[e]) * k) * sh; d[q + 3] = 255;
    }
    x.putImageData(im, 0, 0); x.lineJoin = x.lineCap = "round";
    const line = (p, n, col, wide) => { x.strokeStyle = col; x.lineWidth = wide; x.beginPath(); for (let i = 0; i < n; i++) x[i ? "lineTo" : "moveTo"]((p(i)[0] - X0) / S, (p(i)[1] - Z0) / S); x.stroke(); };
    for (const r of this.play.P.roads) line(i => r.p[i], r.p.length, "#3a3b40", 2.6);
    for (const r of this.play.P.rails || []) line(i => r[i], r.length, "#6d5c50", 1.4);
  }
  // The ground, drawn once at a pixel every 2 m: its surface colour, darker in the trees, lit from the north-west.
  _base() {
    if (this.base) return; if (this.play.P.dunes) return this._baseDunes();
    const w = this.game.world, [X0, Z0, X1, Z1] = this.box, S = (X1 - X0) * (Z1 - Z0) > 1.2e6 ? 4 : 2, W = (X1 - X0) / S, H = (Z1 - Z0) / S, c = this.base = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d"), im = x.createImageData(W, H), d = im.data, hgt = w._baseHeight || w.height.bind(w), town = !!this.play.P.town, PAL = town ? RED : this.play.P.kingdom ? PALE : this.play.P.habitat ? CLAY : COL;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const px = X0 + i * S, pz = Z0 + j * S, t = w.nearTile(px, pz), o = (j * W + i) * 4, h = w.height(px, pz);
      let col = PAL[town ? 0 : 5], veg = 0;
      if (t) { const q = (Math.round(pz - t.tz * w.NS) * w.NN + Math.round(px - t.tx * w.NS)) * 3; col = PAL[t.s[q]] || PAL[5]; veg = t.s[q + 2] / 255; }
      let r = col[0], g = col[1], b = col[2];
      if (veg > 0.5 && !town) { r = 46; g = 82; b = 48; }
      const sh = Math.max(0.55, Math.min(1.3, 1 + ((w.height(px + 3, pz + 3) - h) / 3) * 0.9));
      r *= sh; g *= sh; b *= sh;
      if (w.waterDepth(px, pz, h) > 0.05) { const k = Math.min(1, w.waterDepth(px, pz, h) / 2.5); r = 70 - 30 * k; g = 140 - 40 * k; b = 180 - 20 * k; }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
  }

  _draw() {
    const c = this.canvas, P = this.play, r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), v = this.game.veh;
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const [X0, Z0, X1, Z1] = this.box, fit = Math.min(r.width / (X1 - X0), r.height / (Z1 - Z0)), k = this.k = fit * this.zoom;
    if (this.cx === null || this.zoom <= 1.001) { this.cx = (X0 + X1) / 2; this.cz = (Z0 + Z1) / 2; }
    this.cx = Math.max(X0, Math.min(X1, this.cx)); this.cz = Math.max(Z0, Math.min(Z1, this.cz));
    this.ox = r.width / 2 - this.cx * k; this.oz = r.height / 2 - this.cz * k;
    const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height);
    const PX = q => q * k + this.ox, PZ = q => q * k + this.oz;
    x.imageSmoothingEnabled = true; x.drawImage(this.base, PX(X0), PZ(Z0), (X1 - X0) * k, (Z1 - Z0) * k); if (P.plan) P.plan(x, PX, PZ, k);      // what stands there, where a place draws it
    if (P.P.dunes) {      // the line: the mapped Sand Highway solid, the way over open sand after it in dashes
      const w = this.game.world, n = w.px.length, m = Math.round(w.meta.dunes.mapped / w.meta.pathStep); x.lineJoin = x.lineCap = "round"; x.lineWidth = 2.5; x.strokeStyle = "#d9480f";
      for (const [a, b, dash] of [[0, m, []], [m, n - 1, [3, 6]]]) { x.setLineDash(dash); x.beginPath(); for (let i = a; i <= b; i += 4) x[i > a ? "lineTo" : "moveTo"](PX(w.px[i]), PZ(w.pz[i])); x.stroke(); } x.setLineDash([]);
    }
    // the places: every one a dot, named where the names have room (all of them once zoomed in)
    x.font = "600 11px system-ui, sans-serif"; x.textBaseline = "middle"; x.lineJoin = "round"; const used = []; this.dots = [];
    for (const s of P.named || P.spots) {
      const a = PX(s.x), b = PZ(s.z); this.dots.push([a, b, s]);
      x.fillStyle = "#1b1408"; x.beginPath(); x.arc(a, b, 4.5, 0, 7); x.fill(); x.fillStyle = s.rating ? "#ffb02e" : "#fff"; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill();
      const tw = x.measureText(s.name).width, lx = a + 7 + tw > r.width - 4 ? a - 7 - tw : a + 7, box = [lx - 2, b - 7, lx + tw + 2, b + 7];
      if (used.some(u => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) continue; used.push(box);
      x.lineWidth = 3; x.strokeStyle = "rgba(20,20,22,.85)"; x.strokeText(s.name, lx, b); x.fillStyle = "#fff"; x.fillText(s.name, lx, b);
    }
    // other rigs, then yours: an arrow the way it points
    const seen = this.game.net ? [...this.game.remotes.values()].filter(r => r && r.seen) : [this.game.convoy]; for (const cv of seen) if (cv && cv.veh) { x.fillStyle = "#4aa3ff"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.arc(PX(cv.veh.p[0]), PZ(cv.veh.p[2]), 5, 0, 7); x.stroke(); x.fill(); }
    x.save(); x.translate(PX(v.p[0]), PZ(v.p[2])); x.rotate(v.heading()); x.fillStyle = "#e23b2e"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  // A tap on (or within a thumb of) a named place goes to its start, ready to be attempted; anywhere else sets the rig
  // down right there, facing the way it was. A tap on a tree or a rock is nudged to the nearest clear ground.
  _go(sx, sy) {
    const g = this.game, w = g.world, P = this.play, [X0, Z0, X1, Z1] = this.box;
    let hit = null, hd = 22; for (const [a, b, s] of this.dots) { const d = Math.hypot(a - sx, b - sy); if (d < hd) { hd = d; hit = s; } }
    if (hit) { this.toggle(); P.goTo(P.spots.indexOf(hit)); return; }
    let x = (sx - this.ox) / this.k, z = (sy - this.oz) / this.k; if (x < X0 + 4 || x > X1 - 4 || z < Z0 + 4 || z > Z1 - 4) return;
    if (P.ready) { this.toggle(); P.ready(x, z).then(() => this._down(x, z)); return; }      // its ground may not be here yet
    this._down(x, z);
  }
  _down(x, z) {
    const g = this.game, P = this.play; if (g.gone || g.done || g._fight()) return;
    const bad = (px, pz) => !P.clear(px, pz);
    if (bad(x, z)) { let ok = false; for (let r = 4; r <= 60 && !ok; r += 4) for (let a = 0; a < 12; a++) { const px = x + Math.cos(a * 0.5236) * r, pz = z + Math.sin(a * 0.5236) * r; if (!bad(px, pz)) { x = px; z = pz; ok = true; break; } } if (!ok) return; }
    if (this.open) this.toggle(); P._put(x, z, g.veh.heading()); P.armed = null; P.cur = {}; g.camYaw = g.veh.heading(); g._camera(0.1, true); g.hud.say("Set down here.", 2);
  }
  dispose() { if (this.open) this.toggle(); if (this.key) this.key.remove(); if (this._kd) removeEventListener("keydown", this._kd, true); }
}
