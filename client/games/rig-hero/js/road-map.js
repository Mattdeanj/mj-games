// A road from above: a Map key in the rig controls opens it, and a tap sets the rig down on the road at that spot.
// It looks and works like the city's map (js/city-map.js) and the Playground's (js/play-map.js): drag, pinch, tap, Q to open.
// The picture is the trail's own satellite picture with the road drawn over it and every named stretch marked.
export class RoadMap {
  constructor(game) {
    this.game = game; this.open = false;
    const acts = game.app.hudEl.querySelector(".actions"); if (!acts) return;
    const b = this.key = document.createElement("button"); b.className = "key"; b.type = "button"; b.title = "See the road from above. Tap a spot to be set down there."; b.textContent = "Map";
    const k = document.createElement("kbd"); k.textContent = "Q"; b.append(k); b.onclick = () => this.toggle();
    acts.insertBefore(b, acts.querySelector(".acts-fold"));
    addEventListener("keydown", this._kd = e => { if (e.code === "KeyQ" && !e.repeat && !game.done) this.toggle(); else if (e.code === "Escape" && this.open) { e.stopPropagation(); this.toggle(); } }, true);
    // the box of ground the map shows: the road with room around it, inside the picture
    const w = game.world, n = w.px.length; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, w.px[i]); x1 = Math.max(x1, w.px[i]); z0 = Math.min(z0, w.pz[i]); z1 = Math.max(z1, w.pz[i]); }
    const pad = Math.max(250, 0.12 * Math.max(x1 - x0, z1 - z0)), c = w.meta.color;
    x0 -= pad; z0 -= pad; x1 += pad; z1 += pad;
    if (c) { x0 = Math.max(x0, c.x0); z0 = Math.max(z0, c.z0); x1 = Math.min(x1, c.x0 + c.w * c.res); z1 = Math.min(z1, c.z0 + c.h * c.res); }
    this.box = [x0, z0, x1, z1];
  }

  toggle() {
    const g = this.game; if (g.done || g.app._swap || this.busy) return;
    if (this.open) { this.open = false; this.el.remove(); this.el = null; g.paused = this._was; g.last = performance.now(); return; }
    if (g.paused) return;
    this.open = true; this._was = g.paused; g.paused = true;
    const el = this.el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:60;background:rgba(14,15,17,.94);display:flex;flex-direction:column;touch-action:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    const bar = document.createElement("div"); bar.style.cssText = "display:flex;align-items:center;gap:10px;padding:8px 10px;color:#f1e8d6;font:600 15px/1.2 var(--display, sans-serif);letter-spacing:.04em";
    const t = document.createElement("div"); t.style.flex = "1"; t.textContent = this.game.hunted ? "BROWN: SIDE TRACKS · BLUE: THE CREEK · PINCH TO ZOOM" : "TAP A SPOT TO GO THERE · PINCH TO ZOOM";
    const x = document.createElement("button"); x.className = "key"; x.type = "button"; x.textContent = "Close"; x.onclick = () => this.toggle();
    bar.append(t, x);
    const wrap = document.createElement("div"); wrap.style.cssText = "flex:1;min-height:0;position:relative;overflow:hidden";
    const c = this.canvas = document.createElement("canvas"); c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;cursor:crosshair;touch-action:none";
    wrap.append(c); el.append(bar, wrap); document.body.append(el);
    this._base(); this.zoom = 1; this.cx = null; if (g.hunted) { this.zoom = 7; this.cx = g.veh.p[0]; this.cz = g.veh.p[2]; } this._draw();      // (a hunt: the ways through the trees round you)
    // one finger drags the map, two pinch it, the wheel zooms; a tap that did not move goes there
    const pts = new Map(); let moved = 0, pinch = 0;
    const spread = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    c.addEventListener("pointerdown", e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) moved = 0; else { moved = 99; pinch = spread(); } });
    c.addEventListener("pointermove", e => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) { const d = spread(); if (pinch > 0) this.zoom = Math.max(1, Math.min(16, this.zoom * d / pinch)); pinch = d; this._draw(); return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) { this.cx -= dx / this.k; this.cz -= dy / this.k; this._draw(); }
    });
    const up = e => { const had = pts.delete(e.pointerId); if (had && e.type === "pointerup" && !pts.size && moved <= 8) { const r = c.getBoundingClientRect(); this._go(e.clientX - r.left, e.clientY - r.top); } };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => { e.preventDefault(); this.zoom = Math.max(1, Math.min(16, this.zoom * (e.deltaY < 0 ? 1.25 : 0.8))); this._draw(); }, { passive: false });
  }

  // The ground, drawn once: the satellite picture lakes, then the road itself.
  _base() {
    if (this.base) return;
    const g = this.game, w = g.world, [X0, Z0, X1, Z1] = this.box, S = Math.min(1, 2400 / Math.max(X1 - X0, Z1 - Z0));
    const c = this.base = document.createElement("canvas"); c.width = Math.round((X1 - X0) * S); c.height = Math.round((Z1 - Z0) * S);
    const x = c.getContext("2d"), PX = v => (v - X0) * S, PZ = v => (v - Z0) * S, mc = w.meta.color, im = g.view && g.view.colorImg;
    x.fillStyle = w.meta.biome === "polar" ? "#e9eef3" : "#56624a"; x.fillRect(0, 0, c.width, c.height);
    if (mc && im) {
      const t = document.createElement("canvas"); t.width = im.w; t.height = im.h; t.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(im.data.buffer, im.data.byteOffset, im.w * im.h * 4), im.w, im.h), 0, 0);
      x.imageSmoothingQuality = "high"; x.drawImage(t, PX(mc.x0), PZ(mc.z0), mc.w * mc.res * S, mc.h * mc.res * S);
    }
    const P = w.meta.paved || {};
    x.fillStyle = "#3f8fa8"; for (const l of P.lakes || []) { const p = l.p || l; if (!p.length) continue; x.beginPath(); for (let i = 0; i < p.length; i++) i ? x.lineTo(PX(p[i][0]), PZ(p[i][1])) : x.moveTo(PX(p[i][0]), PZ(p[i][1])); x.closePath(); x.fill(); }
    for (const p of w.meta.jungle ? w.meta.jungle.river : []) { x.fillStyle = "#6f6148"; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(PX(q[0]), PZ(q[1])) : x.moveTo(PX(q[0]), PZ(q[1]))); x.closePath(); x.fill(); }
    x.lineCap = "round"; x.lineJoin = "round";
    const road = () => { x.beginPath(); for (let i = 0; i < w.px.length; i += 2) i ? x.lineTo(PX(w.px[i]), PZ(w.pz[i])) : x.moveTo(PX(w.px[i]), PZ(w.pz[i])); };
    road(); x.strokeStyle = "rgba(20,20,22,.9)"; x.lineWidth = Math.max(5, 16 * S); x.stroke();
    road(); x.strokeStyle = "#ffd98a"; x.lineWidth = Math.max(2.2, 8 * S); x.stroke();
  }

  _draw() {
    const c = this.canvas, g = this.game, w = g.world, r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), v = g.veh;
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const [X0, Z0, X1, Z1] = this.box, fit = Math.min(r.width / (X1 - X0), r.height / (Z1 - Z0)), k = this.k = fit * this.zoom;
    if (this.cx === null || this.zoom <= 1.001) { this.cx = (X0 + X1) / 2; this.cz = (Z0 + Z1) / 2; }
    this.cx = Math.max(X0, Math.min(X1, this.cx)); this.cz = Math.max(Z0, Math.min(Z1, this.cz));
    this.ox = r.width / 2 - this.cx * k; this.oz = r.height / 2 - this.cz * k;
    const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height);
    const PX = q => q * k + this.ox, PZ = q => q * k + this.oz, o = {};
    x.imageSmoothingEnabled = true; x.drawImage(this.base, PX(X0), PZ(Z0), (X1 - X0) * k, (Z1 - Z0) * k);
    // over snow the road is drawn again as wide on the screen as it needs to be to be seen
    if (w.meta.biome === "polar") for (const [wide, col] of [[5, "rgba(24,28,34,.85)"], [2.4, "#ffb02e"]]) { x.beginPath(); for (let i = 0; i < w.px.length; i += 4) i ? x.lineTo(PX(w.px[i]), PZ(w.pz[i])) : x.moveTo(PX(w.px[i]), PZ(w.pz[i])); x.lineCap = x.lineJoin = "round"; x.lineWidth = wide; x.strokeStyle = col; x.stroke(); }
    if (g.hunted) for (const t of g.hunted.G.tracks) { x.beginPath(); for (let i = 0; i < t.pts.length; i += 3) i ? x.lineTo(PX(t.pts[i][0]), PZ(t.pts[i][1])) : x.moveTo(PX(t.pts[i][0]), PZ(t.pts[i][1])); x.lineCap = x.lineJoin = "round"; for (const [W, col] of [[Math.max(3, 5 * k), "rgba(20,20,22,.7)"], [Math.max(1.6, 3.4 * k), t.water ? "#55a7e6" : "#c08a5a"]]) { x.lineWidth = W; x.strokeStyle = col; x.stroke(); } }
    // the named stretches: a dot where each begins, named where the names have room (all of them once zoomed in)
    x.font = "600 11px system-ui, sans-serif"; x.textBaseline = "middle"; x.lineJoin = "round"; const used = []; this.dots = [];
    const named = w.sections || (w.meta.places ? [...w.meta.places, ...w.obstacles.map(q => ({ name: q.name, s0: Math.max(0, q.s0 - 10) }))].sort((a, b) => a.s0 - b.s0) : w.meta.places || []);      // (a trail: its places and its obstacles)
    const spots = g.hunted ? [{ name: "The ferry", s: 1300, end: true }] : [...named.map(q => ({ name: q.name, s: q.s0 })), { name: "Finish", s: w.finishS - 14, end: true }];
    const near = w.meta.places ? spots.map(q => { w.pathAt(q.s, o); return [PX(o.x), PZ(o.z), q]; }) : [];
    for (const q of spots) {
      w.pathAt(q.s, o); const a = PX(o.x), b = PZ(o.z); this.dots.push([a, b, q]);
      x.fillStyle = "#1b1408"; x.beginPath(); x.arc(a, b, 4.5, 0, 7); x.fill(); x.fillStyle = q.end ? "#fff" : "#ffb02e"; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill();
      const tw = x.measureText(q.name).width, free = (lx, y) => lx > 2 && lx + tw < r.width - 2 && !used.some(u => lx < u[0] + u[2] + 3 && lx + tw + 3 > u[0] && Math.abs(u[1] - y) < 13) && !near.some(d => d[2] !== q && d[0] > lx - 5 && d[0] < lx + tw + 5 && Math.abs(d[1] - y) < 9);
      // beside the dot; where spots stand close together (the places of a trail), above or below it too
      const at = [[a + 7, b], [a - 7 - tw, b], ...(near.length ? [[a - tw / 2, b - 13], [a - tw / 2, b + 13], [a - 6, b - 13], [a - 6, b + 13]] : [])].find(l => free(...l)); if (!at) continue; const [lx, y] = at; used.push([lx, y, tw]);
      x.lineWidth = 3; x.strokeStyle = "rgba(20,20,22,.85)"; x.strokeText(q.name, lx, y); x.fillStyle = "#fff"; x.fillText(q.name, lx, y);
    }
    // other rigs, then yours: an arrow the way it points
    const cv = g.convoy; if (cv && cv.veh) { x.fillStyle = "#4aa3ff"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.arc(PX(cv.veh.p[0]), PZ(cv.veh.p[2]), 5, 0, 7); x.stroke(); x.fill(); }
    x.save(); x.translate(PX(v.p[0]), PZ(v.p[2])); x.rotate(v.heading()); x.fillStyle = "#e23b2e"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  // A tap on (or within a thumb of) a named dot goes to the start of that stretch; anywhere else goes to the nearest
  // point of the road, facing the way the road runs. The ground there is fetched first, so the rig lands on it.
  async _go(sx, sy) {
    const g = this.game, w = g.world; if (this.busy) return;
    if (g.hunted) { g.hud.say("No jumping about in a hunt. Drive there.", 3); return this.toggle(); }
    let hit = null, hd = 22; for (const [a, b, q] of this.dots) { const d = Math.hypot(a - sx, b - sy); if (d < hd) { hd = d; hit = q; } }
    let s, name = hit && hit.name;
    if (hit) s = hit.s;
    else {
      const x = (sx - this.ox) / this.k, z = (sy - this.oz) / this.k; let bd = 1e18, bi = -1;
      for (let i = 0; i < w.px.length; i++) { const d = (w.px[i] - x) ** 2 + (w.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
      if (bi < 0 || Math.sqrt(bd) * this.k > 70) return;            // a tap far from the road goes nowhere
      s = bi * (w.meta.pathStep || w.length / (w.px.length - 1));
    }
    s = Math.max(0, Math.min(w.length - 12, s));
    this.busy = true; const t = this.el && this.el.firstChild.firstChild; if (t) t.textContent = "GOING THERE…";
    try { await w.want(s); } catch (e) { console.error(e); }
    this.busy = false; if (g.gone) return;
    if (this.open) this.toggle();
    if (g.convoy && g.convoy.strap) g.convoy.unstrap();
    if (s > g.s + 30) g.skipped = true;                              // jumping forward is a skip: the run is not a time
    g._spawn(s, false, 0);
    if (!w.sections) g.mapped();
    if (w.sections) { let n = 0; while (n < w.sections.length && w.sections[n].s0 - 5 <= g.s) n++; g.secNext = n; }
    if (g.view) for (let i = 0; i < 12; i++) if (!g.view.update(g.veh.p[0], g.veh.p[2], 6)) break;
    g.camYaw = g.veh.heading(); g._camera(0.1, true); if (g.hud.sync) g.hud.sync();
    g.hud.say(name && !hit.end ? "Set down at " + name + "." : "Set down here.", 2.5);
  }
  dispose() { if (this.open) { this.busy = false; this.toggle(); } if (this.key) this.key.remove(); if (this._kd) removeEventListener("keydown", this._kd, true); }
}
