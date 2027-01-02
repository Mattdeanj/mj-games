// Radiator Springs (trail k30): a made-up town on old Route 66, laid out by tools/rig-hero/route66.mjs. Like the Playground it
// is a place to roam with a Go to list and a map, so it is built on the Playground's class and keeps its keys; unlike
// it there is a way through (the orange line): in on the highway, down Main Street, up Rimrock Road to the rim.
// Drawn here: the road surfaces (the old cracked highway and the stretch of new blacktop), the pavements, the three rock
// arches over Rimrock Road. The buildings and everything that stands about them are in town-sites.js.
import * as THREE from "../vendor/three.module.min.js";
import { Playground, Kit, rnd, still, lapTime } from "./playground.js";
import { buildSites } from "./town-sites.js";

const EDGE = 0.6;                      // the surface is drawn this much wider than the road each side, over the ragged edge of the ground's own asphalt
const LIFT = 0.05, WALK = 0.1;          // how far over the ground the roads and the pavements are drawn, m
const GOALS = [["stops", "Call at every stop on Main Street"], ["arches", "Drive under all three arches"], ["rim", "Reach Sunset Rim by road from the town limits"], ["lap", "Lap Dry Lake Speedway in under 45 seconds"], ["jail", "Park in the sheriff's impound yard"]];
const STOPS = ["surplus", "tire", "court", "diner", "motel"];

export class Town extends Playground {
  // ---------------------------------------------------------------- what the Playground's constructor asks for, in its order
  _road() {
    const g = this.g, w = this.w, P = this.P, save = g.app.save || {};
    this.best = (save.townLap || {})[g.rig.id] || 0; this.goals = GOALS; this.doneKey = "townDone"; this.nightKey = "townNight";
    this.boxes = []; this.seen = new Set(); this.under = new Set(); this.blink = []; this.lampsOn = []; this.glows = []; this.run = false; this.gate = 0;
    const R = rnd(66), tex = look => {
      const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"), fresh = look === "new";
      x.fillStyle = fresh ? "#222326" : "#575148"; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 7000; i++) { const v = fresh ? 26 + R() * 30 : 52 + R() * 56; x.fillStyle = "rgba(" + (v | 0) + "," + (v | 0) + "," + ((v - 4) | 0) + ",.5)"; x.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2); }
      if (!fresh) {
        // sixty years of sun: wheel paths worn pale, tar poured into the cracks, patches that never matched
        for (const u of [150, 362]) { const gr = x.createLinearGradient(u - 46, 0, u + 46, 0); gr.addColorStop(0, "rgba(120,114,104,0)"); gr.addColorStop(0.5, "rgba(120,114,104,.3)"); gr.addColorStop(1, "rgba(120,114,104,0)"); x.fillStyle = gr; x.fillRect(u - 46, 0, 92, 512); }
        for (let i = 0; i < 5; i++) { { const v = 50 + R() * 34 | 0; x.fillStyle = "rgba(" + v + "," + (v - 2) + "," + (v - 5) + ",.8)"; } x.fillRect(40 + R() * 380, R() * 512, 40 + R() * 80, 26 + R() * 60); }
        x.lineCap = "round"; x.lineJoin = "round";
        for (let i = 0; i < 22; i++) { let a = R() * 512, b = R() * 512, along = R() < 0.55; x.strokeStyle = "rgba(26,24,22," + (0.45 + R() * 0.3) + ")"; x.lineWidth = 0.8 + R() * 1.2; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 9; k++) { a += along ? (R() - 0.5) * 26 : 18 + R() * 40; b += along ? 22 + R() * 40 : (R() - 0.5) * 30; x.lineTo(a, b); } x.stroke(); }
      }
      // a double yellow down the middle, a white line near each edge: crisp on the new, worn through on the old
      const paint = (u, wd, col, gaps) => { x.fillStyle = col; if (!gaps) return x.fillRect(u, 0, wd, 512); for (let y = 0; y < 512; y += 8) if (R() > 0.3) { x.globalAlpha = 0.35 + R() * 0.45; x.fillRect(u, y, wd, 8); } x.globalAlpha = 1; };
      if (fresh) { x.fillStyle="#edae38"; x.fillRect(253,0,6,182); } else { paint(249, 5, fresh ? "#f0bf2c" : "#b89a45", !fresh); paint(259, 5, fresh ? "#f0bf2c" : "#b89a45", !fresh); } paint(22, 6, fresh ? "#ecece6" : "#b9b6ab", !fresh); paint(484, 6, fresh ? "#ecece6" : "#b9b6ab", !fresh);
      const t = this._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
    };
    const mats = { old: this._mat(new THREE.MeshStandardMaterial({ map: tex("old"), roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), new: this._mat(new THREE.MeshStandardMaterial({ map: tex("new"), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })) };
    this.road = mats.old; this.road2 = mats.new;
    // every piece of road goes in an 8 m grid, so that a wheel can be stood on the surface drawn under it (World.shown)
    const cells = this.cells = new Map(), ACROSS = 6;
    for (const rd of P.roads) {
      const p = rd.p, n = p.length, pos = new Float32Array(n * (ACROSS + 1) * 3), uv = new Float32Array(n * (ACROSS + 1) * 2), idx = []; let s = 0;
      const side = rd.id === "square" || rd.id === "mesa" || rd.id === "rim" ? LIFT - 0.012 : LIFT;      // where two roads meet, the highway is the one on top
      for (let k = 0; k < n; k++) {
        const a = p[Math.max(0, k - 1)], b = p[Math.min(n - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, hw = p[k][2] + EDGE;
        if (k) s += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
        for (let j = 0; j <= ACROSS; j++) {
          const o = (j / ACROSS * 2 - 1) * hw, q = k * (ACROSS + 1) + j, X = p[k][0] - tz * o, Z = p[k][1] + tx * o;
          pos[q * 3] = X; pos[q * 3 + 1] = p[k][3] + side; pos[q * 3 + 2] = Z; uv[q * 2] = j / ACROSS; uv[q * 2 + 1] = s / 12;
          if (k && j) { const p0 = q - ACROSS - 2, p1 = q - ACROSS - 1; idx.push(p0, p1, q - 1, p1, q, q - 1); }
        }
        if (k) { const c = p[k - 1], x0 = Math.min(c[0], p[k][0]) - hw, x1 = Math.max(c[0], p[k][0]) + hw, z0 = Math.min(c[1], p[k][1]) - hw, z1 = Math.max(c[1], p[k][1]) + hw, seg = [c[0], c[1], p[k][0], p[k][1], hw, c[3] + side, p[k][3] + side];
          for (let cz = Math.floor(z0 / 8); cz <= Math.floor(z1 / 8); cz++) for (let cx = Math.floor(x0 / 8); cx <= Math.floor(x1 / 8); cx++) { const key = cx + "," + cz, li = cells.get(key); if (li) li.push(seg); else cells.set(key, [seg]); } }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mats[rd.look]); m.receiveShadow = true; this.group.add(m);
    }
    // the pavements beside Main Street: slabs a kerb high, with a gap for the cross street
    const K = new Kit(), M = P.main;
    for (const sd of [-1, 1]) for (let x = -M; x < M; x += 3) { if (x > 75 || Math.abs(x + 1.5) < 6.5) continue; K.box(2.96, WALK + 0.3, 3.5, x + 1.5, P.base + WALK / 2 - 0.15, sd * 9.05, (x / 3 & 1) ? "#a2937c" : "#ab9c84"); }
    this.group.add(K.mesh(this.matKit));
    w.walkY = (x, z) => {
      const az = Math.abs(z); if (x < 78 && az >= 7.3 && az <= 10.8 && Math.abs(x) < M && Math.abs(x) > 6.5) return P.base + WALK;
      const li = cells.get(Math.floor(x / 8) + "," + Math.floor(z / 8)); if (!li) return NaN;
      let best = 1e9, y = NaN;      // the nearest piece of road: the ribbon is flat across, and where the ground stands over its edge the ground is what shows
      for (const q of li) { const ex = q[2] - q[0], ez = q[3] - q[1], t = Math.max(0, Math.min(1, ((x - q[0]) * ex + (z - q[1]) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - q[0] - ex * t, z - q[1] - ez * t); if (d <= q[4] - 0.05 && d < best) { best = d; y = q[5] + (q[6] - q[5]) * t; } }
      return y === y ? Math.max(y, w.height(x, z)) : NaN;
    };
  }
  _signs() {}
  _camp() { this.flags = []; buildSites(this); }
  _backbone() { this._arches(); }
  _stand() {} _dock() {} _balloons() { this.bal = []; } _drift() {} _peaks() {} _structs() {} _extras() {}

  // The three arches over Rimrock Road. Each is a rib of red rock swept over the road from one canyon wall to the
  // other: thick at the feet, thin at the crown, banded like the cliffs it grew out of. Only the feet are solid.
  _arches() {
    const pos = [], col = [], idx = [], w = this.w;
    const bands = [[0.66, 0.44, 0.33], [0.59, 0.38, 0.28], [0.72, 0.54, 0.42], [0.54, 0.34, 0.25], [0.69, 0.48, 0.36], [0.70, 0.51, 0.39]].map(c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));
    this.P.arches.forEach((a, n) => {
      const R = rnd(900 + n * 31), rx = Math.cos(a.hd), rz = Math.sin(a.hd), fx = Math.sin(a.hd), fz = -Math.cos(a.hd), RING = 14, SEG = 44, v0 = pos.length / 3;
      const span = a.half + 3, top = a.rise + 2, lean = (R() - 0.5) * 3, ph = R() * 6;
      const feet = [-1, 1].map(sd => w.height(a.x + rx * span * sd, a.z + rz * span * sd));
      for (let i = 0; i <= SEG; i++) {
        const q = i / SEG, ang = Math.PI * q, sn = Math.sin(ang), cu = -Math.cos(ang) * span, base = a.y + (feet[1] - a.y) * q + (feet[0] - a.y) * (1 - q) - 2.5, cv = sn * (top + a.y - base + 2.5) + base;
        // across the road and up, the way the rib runs here; `thick` is its radius, more at the shoulders than the crown
        const tu = Math.sin(ang) * span, tv = Math.cos(ang) * top, tl = Math.hypot(tu, tv) || 1, nu = -tv / tl, nv = tu / tl;
        const thick = (5.2 - 2.3 * Math.pow(sn, 0.7)) * (1 + 0.16 * Math.sin(q * 15 + ph) + 0.1 * Math.sin(q * 37 + ph * 2)) + 1.6 * Math.exp(-Math.pow((q - 0.2) / 0.09, 2)) + 1.2 * Math.exp(-Math.pow((q - 0.83) / 0.08, 2));
        for (let j = 0; j < RING; j++) {
          const th = j / RING * 6.2832, bump = 1 + 0.22 * (R() - 0.5) + 0.12 * Math.sin(th * 3 + q * 9 + ph), du = Math.cos(th) * thick * bump, dw = Math.sin(th) * thick * 1.35 * bump;
          const u = cu + nu * du, y = cv + nv * du, t = dw + lean * sn;
          pos.push(a.x + rx * u + fx * t, y, a.z + rz * u + fz * t);
          const c = bands[Math.abs(Math.floor((y + 0.8 * Math.sin(u * 0.3 + n)) / 1.7)) % bands.length], sh = 0.9 + 0.2 * R(); col.push(c.r * sh, c.g * sh, c.b * sh);
          if (i) { const p0 = v0 + (i - 1) * RING + j, p1 = v0 + (i - 1) * RING + (j + 1) % RING, p2 = v0 + i * RING + j, p3 = v0 + i * RING + (j + 1) % RING; idx.push(p0, p1, p2, p1, p3, p2); }
        }
      }
      for (const sd of [-1, 1]) this.solid.push([a.x + rx * span * sd, a.z + rz * span * sd, 4.2]);
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this._mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }))); m.castShadow = m.receiveShadow = true; this.group.add(m);
  }

  // Night and day: the sky and the rig's lamps are the game's (js/night.js). The town's own lamps come on with it; the
  // neon is lit the clock round, as it would be.
  night(on, quiet) {
    const g = this.g; on = !!on; this.isNight = on; g.night.set(on, true);
    for (const l of this.lampsOn || []) l.visible = on;
    const sv = g.app.save; if (sv && !quiet) { sv.townNight = on; if (g.app.persist) g.app.persist(); }
    if (!quiet) g.hud.say(on ? "Night. The neon has been on all day; now you can see it." : "Day.", 3);
    if (g.hud && g.hud.sync) g.hud.sync();
  }
  // Is there a building, a fence or a post within `pad` of a point? (The map asks before it sets a rig down.)
  blocked(x, z, pad = 0) {
    for (const b of this.boxes) { const dx = x - b[0], dz = z - b[1], lx = dx * b[5] - dz * b[6], lz = dx * b[6] + dz * b[5]; if (Math.abs(lx) < b[2] + pad && Math.abs(lz) < b[3] + pad) return true; }
    return false;
  }
  reset() {
    const g = this.g, v = g.veh, w = this.w; if (g.done || g.busy > 0) return;
    if (w.waterDepth(v.p[0], v.p[2], w.height(v.p[0], v.p[2])) > 0.8 || v.p[1] < this.P.top - this.P.gorge.depth + 60 && v.p[2] < -1100) { const c = this.spots.find(q => q.id === "lodge"); this._put(c.x, c.z, c.hd); g.hud.say("Hauled back up to the rim.", 3); }
    else { this._put(v.p[0], v.p[2], v.heading()); g.hud.say("Set upright.", 2); }
    g.resets++; g.hud.sync();
  }

  // ---------------------------------------------------------------- every tick
  _bump() {
    const g = this.g, v = g.veh;
    // what stands in the way: posts and feet (circles), walls and fences (boxes)
    const R = g.rig.w * 0.55;
    let at = 0; const shove = (nx, nz, deep) => { const vn = v.v[0] * nx + v.v[2] * nz; v.p[0] += nx * deep * 0.5; v.p[2] += nz * deep * 0.5; if (vn < 0) { if (v.harm) v.harm.solid(-vn, -v.m[6] * v.L * at, -v.m[8] * v.L * at, nx, nz); v.v[0] -= nx * vn * 1.25; v.v[2] -= nz * vn * 1.25; if (vn < -1.5) v._hit((-vn - 1.5) * 4, "tree"); } };
    for (const k of [-0.5, 0, 0.5]) { at = k;
      const cx = v.p[0] - v.m[6] * v.L * k, cz = v.p[2] - v.m[8] * v.L * k;
      for (const s of this.solid) { const ex = cx - s[0], ez = cz - s[1]; if (Math.abs(ex) > 9 || Math.abs(ez) > 9) continue; const d = Math.hypot(ex, ez), min = R + s[2]; if (d < min && d > 1e-3) shove(ex / d, ez / d, min - d); }
      for (const b of this.boxes) {
        const dx = cx - b[0], dz = cz - b[1]; if (Math.abs(dx) > b[4] || Math.abs(dz) > b[4]) continue;
        const lx = dx * b[5] - dz * b[6], lz = dx * b[6] + dz * b[5], px = b[2] + R - Math.abs(lx), pz = b[3] + R - Math.abs(lz); if (px <= 0 || pz <= 0 || v.p[1] - v.cgH > b[7] - (b[8] > -1e8 ? 0.2 : 0) || v.p[1] < b[8]) continue;      // (b[8]: its foot, for a wall upstairs)
        if (px < pz) { const sg = lx < 0 ? -1 : 1; shove(sg * b[5], -sg * b[6], px); } else { const sg = lz < 0 ? -1 : 1; shove(sg * b[6], sg * b[5], pz); }
      }
    }
  }
  update(dt) {
    const g = this.g, v = g.veh, hud = g.hud, P = this.P, x = v.p[0], z = v.p[2]; this.t += dt; this._bump();
    // where you are, and what you have called at
    let near = null, nd = 70;
    for (const s of this.spots) { const d = Math.hypot(s.x - x, s.z - z); if (d < nd) { nd = d; near = s; } if (d < 16 && !this.seen.has(s.id)) { this.seen.add(s.id); if (STOPS.every(id => this.seen.has(id))) this._goal("stops"); } }
    if (near && near.id === "limits" && nd < 30) this.run = true;          // the drive to the rim counts from the town limits
    if (this.run && near && near.id === "lodge" && nd < 22) { this.run = false; this._goal("rim"); }
    P.arches.forEach((a, i) => { if (!this.under.has(i) && Math.hypot(a.x - x, a.z - z) < 7) { this.under.add(i); hud.news(a.name + ".", 3); if (this.under.size === P.arches.length) this._goal("arches"); } });
    { const L = P.sites.impound.lot, inYard = x > L[0] + 2 && x < L[1] - 2 && z > L[2] + 2 && z < L[3] - 2;
      if (inYard && v.speed < 0.3) { this.gate += dt; if (this.gate > 1.5 && !this.jailed) { this.jailed = true; hud.news("Impounded. Lucky for you the gate is open.", 5); this._goal("jail"); } } else { this.gate = 0; if (!inYard) this.jailed = false; } }
    const line = near ? near.name : z < -330 ? "Rimrock Road" : this.title;
    if (line !== this._line) { this._line = line; hud.stage.textContent = line; }
    // laps of the speedway: anticlockwise, timed from the line on the north straight, as long as the rig stays on the dirt
    const O = P.oval, d = Math.hypot(Math.max(Math.abs(x - O.x) - O.a, 0), z - O.z) - O.r, on = Math.abs(d) < O.hw + 3 || !!O.bank && x < O.bank.x + 15 && d > 0 && d < O.hw + O.bank.w + 1.5, lineX      /* the west turn is ridden high on the rock */ = O.x + 20;
    if (this.lapOn) { this.lapT += dt; if (!on) { this.lapOn = false; hud.news("Off the track: that lap is not timed.", 3); } }
    if (on && z > O.z && Math.abs(x - O.x) < O.a * 0.6) this.half = true;
    if (on && z < O.z && this.ovx != null && this.ovx > lineX && x <= lineX && v.fwdSpeed > 1) {
      if (this.lapOn && this.half) {
        const t = this.lapT, was = this.best;
        if (!was || t < was) { this.best = t; const sv = g.app.save; if (sv) { (sv.townLap = sv.townLap || {})[g.rig.id] = +t.toFixed(2); if (g.app.persist) g.app.persist(); } }
        if (t < 45) this._goal("lap");
        hud.call("Lap " + lapTime(t), was && t >= was ? "Best " + lapTime(was) : was ? "New best, by " + (was - t).toFixed(2) + " s" : "First timed lap in this rig");
      } else hud.news("Lap started. Stay on the dirt and it is timed.", 3);
      this.lapOn = true; this.lapT = 0; this.half = false;
    }
    this.ovx = on ? x : null;
    const dl = this.lapOn ? "Lap " + lapTime(this.lapT).slice(0, -1) : this.best && Math.abs(d) < 120 ? "Best lap " + lapTime(this.best) : "";
    if (hud.dist.textContent !== dl) hud.dist.textContent = dl;
    if (this.tip > 0 && (this.tip -= dt) <= 0) hud.tip("Radiator Springs. Follow the orange line through town and up to the rim, or drive anywhere. Go to, top left, and the Map key set you down at any stop.", 9);
    // the crossroads light blinks, the Vacancy sign stutters, the flags fly
    if (!still) {
      const b = Math.floor(this.t * 1.1) % 2 === 0; for (const m of this.blink) m.visible = m.userData.steady ? true : m.userData.stutter ? Math.sin(this.t * 31) + Math.sin(this.t * 7.3) > -1.3 : b;
      if (Math.abs(x) < 520 || z > 300 || z < -1100) for (const fl of this.flags) {
        const p = fl.geometry.attributes.position, bs = fl.userData.base;
        for (let i = 0; i < p.count; i++) { const u = bs[i * 3]; p.array[i * 3 + 2] = Math.sin(u * 2.4 - this.t * 5 + fl.userData.ph) * 0.16 * u; p.array[i * 3 + 1] = bs[i * 3 + 1] - u * u * 0.03 + Math.sin(u * 1.7 - this.t * 3.1) * 0.03 * u; }
        p.needsUpdate = true;
      }
    }
  }
  dispose() { this.w.walkY = null; super.dispose(); }
}
