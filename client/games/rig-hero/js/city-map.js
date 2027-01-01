// The city from above: a Map key in the rig controls opens it, and a tap on it sets the rig down at that spot.
// Drawn once from city.json (streets, buildings, lawns of trees, the tour and its sights), north up.
export class CityMap {
  constructor(game, city) {
    this.game = game; this.city = city; this.open = false;
    const acts = game.app.hudEl.querySelector(".actions"); if (!acts) return;
    const b = this.key = document.createElement("button"); b.className = "key"; b.type = "button"; b.title = "See the city from above. Tap a spot to be set down there."; b.textContent = "Map";
    const k = document.createElement("kbd"); k.textContent = "Q"; b.append(k); b.onclick = () => this.toggle();
    acts.insertBefore(b, acts.querySelector(".acts-fold"));
    addEventListener("keydown", this._kd = e => { if (e.code === "KeyQ" && !e.repeat && !game.done) this.toggle(); else if (e.code === "Escape" && this.open) { e.stopPropagation(); this.toggle(); } }, true);
  }

  toggle() {
    const g = this.game; if (g.done || g.app._swap) return;
    if (this.open) { this.open = false; this.el.remove(); this.el = null; g.paused = this._was; g.last = performance.now(); return; }
    if (g.paused) return;
    this.open = true; this._was = g.paused; g.paused = true;
    const el = this.el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:60;background:rgba(14,15,17,.94);display:flex;flex-direction:column;touch-action:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    const bar = document.createElement("div"); bar.style.cssText = "display:flex;align-items:center;gap:10px;padding:8px 10px;color:#f1e8d6;font:600 15px/1.2 var(--display, sans-serif);letter-spacing:.04em";
    const t = document.createElement("div"); t.style.flex = "1"; t.textContent = this.game.heist ? "RED: POLICE · AMBER: THE JOB · PINCH TO ZOOM" : "TAP A SPOT TO GO THERE · PINCH TO ZOOM";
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
    const up = e => { const had = pts.delete(e.pointerId); if (had && e.type === "pointerup" && !pts.size && moved <= 8) { const r = c.getBoundingClientRect(); this._go((e.clientX - r.left - this.ox) / this.k, (e.clientY - r.top - this.oz) / this.k); } };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => { e.preventDefault(); this.zoom = Math.max(1, Math.min(8, this.zoom * (e.deltaY < 0 ? 1.25 : 0.8))); this._draw(); }, { passive: false });
  }

  // The city itself, drawn once at 1.5 pixels a metre.
  _base() {
    if (this.base) return;
    const D = this.city.data, [X0, Z0, X1, Z1] = D.box, S = 1.5, c = this.base = document.createElement("canvas"); c.width = (X1 - X0) * S; c.height = (Z1 - Z0) * S;
    const x = c.getContext("2d"), PX = v => (v - X0) * S, PZ = v => (v - Z0) * S;
    x.fillStyle = "#b9b6ad"; x.fillRect(0, 0, c.width, c.height);
    const line = (p, s = 0.1) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) { const a = PX(p[i] * s), b = PZ(p[i + 1] * s); if (i) x.lineTo(a, b); else x.moveTo(a, b); } };
    if (D.water) { x.fillStyle = "#6f93aa"; for (const w of D.water.polys) { x.beginPath(); for (const r of [w.o, ...w.h]) { for (let i = 0; i < r.length; i += 2) { const a = PX(r[i] / 10), b = PZ(r[i + 1] / 10); if (i) x.lineTo(a, b); else x.moveTo(a, b); } x.closePath(); } x.fill("evenodd"); } }
    x.lineCap = "round"; x.lineJoin = "round";
    if (D.made) {      // Los Angeles: the sand, the pier and the river bed, which can all be driven
      const area = (rings, col) => { x.fillStyle = col; for (const r of rings) { x.beginPath(); r.forEach((q, i) => i ? x.lineTo(PX(q[0]), PZ(q[1])) : x.moveTo(PX(q[0]), PZ(q[1]))); x.closePath(); x.fill(); } }, R = D.made.river;
      area(D.made.beach, "#e3cf9f"); area(D.made.pier, "#8f7454"); area([[[R.x - R.rim, R.z0], [R.x + R.rim, R.z0], [R.x + R.rim, R.z1], [R.x - R.rim, R.z1]]], "#d5d1c4"); area([[[R.x - 5, R.z0], [R.x + 5, R.z0], [R.x + 5, R.z1], [R.x - 5, R.z1]]], "#5f7f86");
    }
    x.strokeStyle = "#4a4b4f";
    for (const st of D.streets) { if (st.x) continue; line(st.p); x.lineWidth = Math.max(1.2, st.w * S); x.stroke(); }
    x.fillStyle = "#3f8a3a"; for (let i = 0; i < D.trees.length; i += 2) { x.beginPath(); x.arc(PX(D.trees[i] / 10), PZ(D.trees[i + 1] / 10), 2.6, 0, 7); x.fill(); }
    const P = D.palms || []; x.fillStyle = "#6f9a3c"; for (let i = 0; i < P.length; i += 2) { x.beginPath(); x.arc(PX(P[i] / 10), PZ(P[i + 1] / 10), 2, 0, 7); x.fill(); }
    for (const b of D.buildings) { if (b.m > 2.5) continue; line(b.p); x.closePath(); x.fillStyle = b.k ? "#e9dcc0" : b.h > 60 ? "#5c6f86" : b.h > 25 ? "#7d7f86" : b.s === 4 ? "#8f8474" : "#8a7468"; x.fill(); }
    x.strokeStyle = "#6b6258"; x.lineWidth = 1.5; for (const wl of D.walls || []) { line(wl.p); x.stroke(); }
    for (const sh of D.ships || []) { x.save(); x.translate(PX(sh.x), PZ(sh.z)); x.rotate(-sh.rot); x.fillStyle = "#2a2623"; x.beginPath(); x.ellipse(0, 0, sh.beam / 2 * S, sh.len / 2 * S, 0, 0, 7); x.fill(); x.restore(); }
  }

  _draw() {
    const c = this.canvas, D = this.city.data, w = this.game.world, r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), v = this.game.veh;
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const [X0, Z0, X1, Z1] = D.box, fit = Math.min(r.width / (X1 - X0), r.height / (Z1 - Z0)), k = this.k = fit * this.zoom;
    if (this.cx === null) { this.cx = (X0 + X1) / 2; this.cz = (Z0 + Z1) / 2; }
    if (this.zoom <= 1.001) { this.cx = (X0 + X1) / 2; this.cz = (Z0 + Z1) / 2; }
    this.cx = Math.max(X0, Math.min(X1, this.cx)); this.cz = Math.max(Z0, Math.min(Z1, this.cz));
    this.ox = r.width / 2 - this.cx * k; this.oz = r.height / 2 - this.cz * k;
    const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height);
    const PX = q => q * k + this.ox, PZ = q => q * k + this.oz;
    x.drawImage(this.base, PX(X0), PZ(Z0), (X1 - X0) * k, (Z1 - Z0) * k);
    // the tour
    x.strokeStyle = "#ffb02e"; x.lineWidth = 2.5; x.setLineDash([6, 5]); x.beginPath();
    for (let i = 0; i < w.px.length; i += 3) { const a = PX(w.px[i]), b = PZ(w.pz[i]); if (i) x.lineTo(a, b); else x.moveTo(a, b); } x.stroke(); x.setLineDash([]);
    // the sights, named
    x.font = "600 11px system-ui, sans-serif"; x.textBaseline = "middle"; x.lineJoin = "round";
    const used = [];
    for (const s of D.sights) {
      const a = PX(s[1]), b = PZ(s[2]); x.fillStyle = "#1b1408"; x.beginPath(); x.arc(a, b, 4.5, 0, 7); x.fill(); x.fillStyle = "#ffb02e"; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill();
      // a name goes to the right of its dot, or to the left where that is taken; where both are, the dot stands alone until the map is zoomed
      const tw = x.measureText(s[0]).width, free = lx => lx > 2 && lx + tw < r.width - 2 && !used.some(q => lx < q[0] + q[2] + 3 && lx + tw + 3 > q[0] && Math.abs(q[1] - b) < 13);
      const lx = free(a + 7) ? a + 7 : free(a - 7 - tw) ? a - 7 - tw : null; if (lx === null) continue; used.push([lx, b, tw]);
      x.lineWidth = 3; x.strokeStyle = "rgba(20,20,22,.85)"; x.strokeText(s[0], lx, b); x.fillStyle = "#fff"; x.fillText(s[0], lx, b);
    }
    if (this.game.heist) this.game.heist.onMap(x, PX, PZ);
    // the rig: an arrow the way it points
    x.save(); x.translate(PX(v.p[0]), PZ(v.p[2])); x.rotate(v.heading()); x.fillStyle = "#e23b2e"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  // Set the rig down at a tapped spot: on the nearest street if the spot is inside a building, facing along the street.
  _go(x, z) {
    const D = this.city.data, g = this.game, [X0, Z0, X1, Z1] = D.box;
    if (x < X0 + 4 || x > X1 - 4 || z < Z0 + 4 || z > Z1 - 4 || g._fight()) return; if (g.heist) { g.hud.say("No jumping about in a chase. Drive there.", 3); return this.toggle(); }
    let best = null, bd = 1e9;
    for (const st of D.streets) for (let i = 0; i + 3 < st.p.length; i += 2) {
      const ax = st.p[i] / 10, az = st.p[i + 1] / 10, bx = st.p[i + 2] / 10, bz = st.p[i + 3] / 10, l = Math.hypot(bx - ax, bz - az) || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l))), qx = ax + (bx - ax) * t, qz = az + (bz - az) * t, d = Math.hypot(qx - x, qz - z);
      if (d < bd) { bd = d; best = { x: qx, z: qz, tx: (bx - ax) / l, tz: (bz - az) / l }; }
    }
    let inside = false;
    for (const b of D.buildings) {
      if (b.m > 2.5) continue; const p = b.p; let hit = false;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i] / 10, zi = p[i + 1] / 10, xj = p[j] / 10, zj = p[j + 1] / 10; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; }
      if (hit) { inside = true; break; }
    }
    // clear of walls and trunks: nudge onto the street when the spot is in or hard against something
    if (best && (inside || this._near(x, z))) { x = best.x; z = best.z; }
    const hd = best && bd < 60 ? Math.atan2(best.tx, -best.tz) : g.veh.heading();
    g.veh.place(x, z, hd); g.veh.winch = null; g.veh.strap = null; g.aim = false;
    for (let i = 0; i < 60; i++) g.veh.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true });
    const w = g.world; g.pi = w.nearestOnPath(x, z); if (w.nd < 30) g.s = w.ns; g.camYaw = g.veh.heading();
    if (this.open) this.toggle(); g._camera(0.1, true); g.hud.say("Set down here.", 2);
  }
  _near(x, z) {
    const c = this.city.grid.get((Math.floor(x / 16) + 32768) * 65536 + Math.floor(z / 16) + 32768); if (!c) return false;
    for (let i = 0; i < c.seg.length; i += 7) { const ax = c.seg[i], az = c.seg[i + 1], dx = c.seg[i + 2] - ax, dz = c.seg[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 3.5) return true; }
    for (let i = 0; i < c.dot.length; i += 4) if (Math.hypot(c.dot[i] - x, c.dot[i + 1] - z) < 2.5) return true;
    return false;
  }
  dispose() { if (this.open) this.toggle(); if (this.key) this.key.remove(); if (this._kd) removeEventListener("keydown", this._kd, true); }
}
