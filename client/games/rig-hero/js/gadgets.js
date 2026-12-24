// Q Branch and the Tumbler's weapons: the gadgets of the two film cars. Each is a key in a panel that opens from one
// key in the rig's action column, so the view stays clear until they are wanted. Nothing here breaks or damages a rig:
// guns kick up dust, blasts shove, oil makes the ground slick for a while.
import * as THREE from "../vendor/three.module.min.js";

const PLATES = ["BMT 216A", "4711-EA-62", "LU 6789"];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export class Gadgets {
  constructor(game) {
    this.g = game; this.bond = !!game.rig.bond; this.t = 0; this.on = {}; this.keys = {}; this.mines = []; this.rockets = []; this.slickMesh = [];
    this.fire = { guns: 0, minis: 0, cannons: 0 }; this.fireT = 0; this.oilT = 0; this.smokeT = 0; this.washT = 0; this.ramT = 0; this.ramK = 0; this.shieldK = 0; this.slashK = 0;
    this.seat = null; this.camT = 0; this.plate = 0; this.plateT = 0; this.obSeen = game.obNext; this.cork = 0;
    game.world.slicks = [];
    this.bind();
    this._panel();
    const cam = game._camera.bind(game);
    game._camera = (dt, snap) => { cam(dt, snap); if (this.camT > 0 && this.seat) { const p = this.seat.getWorldPosition(new THREE.Vector3()), c = game.camera, v = game.veh; c.position.set(v.p[0] + 0.5, Math.max(p.y + 7, v.p[1] + 9), v.p[2] + 0.5); c.lookAt(v.p[0], v.p[1], v.p[2]); } };
  }
  _panel() {
    const game = this.g, B = this.bond, list = this.list = game.pod ? [
      ["cannons", "Cannons", "Fire the twin blast cannons beside the front wheel", true],
      ["guns", "Machine guns", "Fire the machine guns under the cannons", true],
      ["grapple", "Grapple", "Fire the grappling hook into the ground ahead and reel the Batpod to it"],
    ] : B ? [
      ["seat", "Ejector seat", "Fire the passenger out through the roof"],
      ["plates", "Plates", "Revolve the number plates: British, French, Swiss"],
      ["guns", "Machine guns", "Fire the guns behind the front lamps", true],
      ["minis", "Miniguns", "Fire the miniguns behind the headlamps", true],
      ["shield", "Rear shield", "Raise the bulletproof plate behind the rear window. It stops a blast from behind.", true],
      ["oil", "Oil slick", "Spray oil behind you. Tyres that cross it lose most of their grip."],
      ["smoke", "Smoke screen", "Lay smoke from the tail"],
      ["slash", "Tyre slashers", "Wind the cutters out of the wheel hubs. A rig alongside is pushed off.", true],
      ["rams", "Bumper rams", "Punch the over-riders out. A rig close ahead is shoved forward."],
      ["map", "Tracker", "The dashboard tracking map: the trail, the next obstacle and other rigs", true],
      ["wash", "Water jets", "Rear water jets: wash the mud and dust off, yours and a rig behind"],
      ["phone", "Door phone", "Call Q for the next obstacle"],
      ["fizz", "Champagne", "Open the armrest cooler. It also opens itself after a clean obstacle."],
      ["mine", "Mines", "Drop a mine from the tail. It goes off after two and a half seconds and shoves any rig near it."],
    ] : [
      ["cannons", "Cannons", "Fire the twin cannons between the front wheels", true],
      ["rocket", "Rockets", "Fire a rocket ahead. The blast shoves any rig near it."],
      ["mine", "Mines", "Drop a mine from the tail. It goes off after two and a half seconds and shoves any rig near it."],
      ["stealth", "Stealth", "Lights out and the engine hushed", true],
    ];
    // the keys
    if (this.open) { this.open.remove(); this.panel.remove(); } this.keys = {}; for (const k in this.on) if (k !== "map") this.on[k] = false; for (const k in this.fire) this.fire[k] = 0;
    const hud = game.hud, acts = hud.root.querySelector(".actions");
    const open = this.open = el("button", "key", B ? "Q Branch" : "Weapons"); this.open = open; open.type = "button"; open.title = B ? "Open the gadget panel" : "Open the weapons panel"; open.setAttribute("aria-expanded", "false");
    const panel = this.panel = el("div", "gadgets"); panel.hidden = true; panel.setAttribute("role", "group"); panel.setAttribute("aria-label", B ? "Q Branch gadgets" : "Weapons");
    open.onclick = () => { panel.hidden = !panel.hidden; open.setAttribute("aria-expanded", String(!panel.hidden)); open.setAttribute("aria-pressed", String(!panel.hidden)); };
    for (const [id, label, title, toggle] of list) { const b = el("button", "key", label); b.type = "button"; b.title = title; if (toggle) b.setAttribute("aria-pressed", "false"); b.onclick = () => this.use(id); panel.append(b); this.keys[id] = b; }
    if (acts) acts.insertBefore(open, acts.firstChild); hud.root.append(panel);
  }
  // Find the gadget parts in the rig model (again after the Tumbler becomes the Batpod).
  bind() {
    const root = this.g.model.root, n = (name) => root.getObjectByName(name);
    this.n = { shield: n("Shield"), rams: n("Rams"), guns: n("Guns"), minis: n("Minis"), hatch: n("Hatch"), pass: n("Passenger"), pf: n("PlateF"), pr: n("PlateR") };
    this.slashers = []; root.traverse(o => { if (o.name.startsWith("Slasher") && !o.isMesh) this.slashers.push(o); });   // the loader numbers repeated names
    this.lamps = []; root.traverse(o => { if (o.isMesh && o.material && (o.material.name === "Daylight" || o.material.name === "Tail")) this.lamps.push([o.material, o.material.emissiveIntensity]); });
    for (const k of ["guns", "minis", "pass"]) if (this.n[k]) this.n[k].visible = false;
    for (const s of this.slashers) s.visible = false;
    if (this.n.shield) { this.shield0 = this.n.shield.position.y; this.n.shield.visible = false; }
    if (this.n.rams) this.ram0 = this.n.rams.position.z;
    if (this.n.pf && typeof document !== "undefined") {
      const c = this.plateC = document.createElement("canvas"); c.width = 512; c.height = 128;
      const tex = this.plateTex = new THREE.CanvasTexture(c); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const m = new THREE.MeshStandardMaterial({ name: "Plate", map: tex, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
      this.n.pf.material = this.n.pr.material = m; this._plate();
    }
  }
  _plate() {
    const c = this.plateC, x = c.getContext("2d"); x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, 512, 128); x.strokeStyle = "#cfd2d4"; x.lineWidth = 5; x.strokeRect(6, 6, 500, 116);
    x.fillStyle = "#e4e6e7"; x.font = "700 84px 'Arial Narrow', Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.save(); x.translate(0, 136); x.scale(1, -1); x.fillText(PLATES[this.plate], 256, 68, 470); x.restore(); this.plateTex.needsUpdate = true;
  }
  // A point on the rig, in the world: x right, y up from the ground under the rig, z back, in metres.
  at(x, y, z, out = []) { const v = this.g.veh, m = v.m, p = v.p; y -= v.cgH; out[0] = p[0] + m[0] * x + m[3] * y + m[6] * z; out[1] = p[1] + m[1] * x + m[4] * y + m[7] * z; out[2] = p[2] + m[2] * x + m[5] * y + m[8] * z; return out; }
  others() { const g = this.g, o = []; if (g.net) { for (const r of g.remotes.values()) if (r && r.veh) o.push(r.veh); } else if (g.convoy) o.push(g.convoy.veh); return o; }
  set(id, on) { this.on[id] = on; const b = this.keys[id]; if (b) b.setAttribute("aria-pressed", String(!!on)); }
  use(id) {
    const g = this.g, v = g.veh, hud = g.hud, say = (t, s = 3.5) => hud.say(t, s);
    if (g.paused || g.done) return;
    switch (id) {
      case "seat": {
        if (this.seat) return;
        const h = this.n.hatch, p = this.n.pass; if (!p) return;
        p.visible = true; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); this.seat = p; this.seatV = 17; this.seatT = 0; this.camT = 4;
        if (h) { this.hatchV = [-(2 + Math.random()), 7, 3]; }
        this.boom(0.5); g.sound.clunk(); say("Ejector seat. You're joking. The passenger has left the car.", 5);
        const a = this.at(-0.34, 1.35, 0.5); for (let i = 0; i < 26; i++) g.parts.emit(a[0], a[1], a[2], (Math.random() - 0.5) * 3, 3 + Math.random() * 5, (Math.random() - 0.5) * 3, 0.85, 0.85, 0.85, 0.6, 0.3, 0.9, -0.5, 1.6);
        break;
      }
      case "plates": if (this.plateT <= 0) { this.plateT = 0.7; this.plateSw = false; g.sound.clunk(); } break;
      case "guns": case "minis": case "cannons": {
        const on = !this.on[id]; this.set(id, on); this.fire[id] = on ? (id === "minis" ? 4 : 3) : 0;
        if (this.n[id]) this.n[id].visible = on; if (on) g.sound.clunk();
        break;
      }
      case "shield": this.set(id, !this.on[id]); g.sound.clunk(); break;
      case "slash": this.set(id, !this.on[id]); g.sound.clunk(); break;
      case "oil": if (this.oilT <= 0) { this.oilT = 3; say("Oil away. Mind your own tyres if you back up."); } break;
      case "smoke": if (this.smokeT <= 0) { this.smokeT = 5; this.hiss(1.2); } break;
      case "rams": if (this.ramT <= 0) { this.ramT = 1.3; this.ramHit = false; g.sound.clunk(); } break;
      case "map": this.set(id, !this.on[id]); this._map(); break;
      case "wash": if (this.washT <= 0) { this.washT = 3; g.sound.splash(1); } break;
      case "phone": {
        const ob = g.world.obstacles[g.obNext], km = g.settings.units === "km";
        if (!ob) say("Q here. Nothing left ahead but the end of the trail, 007.", 5);
        else { const d = Math.max(0, ob.s0 - g.s); say("Q here. Next is " + ob.name + (ob.rating ? ", difficulty " + ob.rating + " of 5" : "") + ", " + (d < 20 ? "right in front of you" : "in " + (km ? (d >= 1000 ? (d / 1000).toFixed(1) + " km" : Math.round(d / 10) * 10 + " m") : (d >= 320 ? (d / 1609.34).toFixed(1) + " miles" : Math.round(d * 3.281 / 10) * 10 + " feet"))) + ". Do try to bring the car back in one piece.", 7); }
        g.sound.click(); break;
      }
      case "fizz": this.pop("Bollinger, properly chilled."); break;
      case "mine": {
        if (this.mines.length >= 3) return say("Three mines down already.");
        const a = this.at(0, 0.3, v.tailZ + 0.3), m = new THREE.Mesh(this.mineGeo || (this.mineGeo = new THREE.SphereGeometry(0.16, 12, 8)), this.mineMat || (this.mineMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.7, roughness: 0.4, emissive: 0xff2010, emissiveIntensity: 0 })));
        m.castShadow = true; m.position.set(a[0], g.world.ground(a[0], a[2]) + 0.12, a[2]); g.scene.add(m); this.mines.push({ m, t: 2.5 }); g.sound.clunk(); break;
      }
      case "rocket": {
        if (this.rockets.length >= 2) return;
        const a = this.at(0, 0.75, v.noseZ - 0.2), mt = v.m, f = [-mt[6], -mt[7], -mt[8]];
        const m = new THREE.Mesh(this.rkGeo || (this.rkGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 8).rotateX(Math.PI / 2)), this.rkMat || (this.rkMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, metalness: 0.6, roughness: 0.4 })));
        m.position.set(a[0], a[1], a[2]); g.scene.add(m);
        this.rockets.push({ m, v: [v.v[0] + f[0] * 48, v.v[1] + f[1] * 48 + 3, v.v[2] + f[2] * 48], t: 3 }); this.hiss(0.9); this.boom(0.35);
        break;
      }
      case "grapple": {
        if (v.winch) { v.winch = null; say("Grapple released."); break; }
        const w = g.world, mt = v.m, d = 24, x = v.p[0] - mt[6] * d, z = v.p[2] - mt[8] * d, h = v.hook(1, []), y = w.height(x, z) + 0.2, dist = Math.hypot(x - h[0], y - h[1], z - h[2]);
        v.winch = { ax: x, ay: y, az: z, len: Math.max(1.5, dist - 0.15), pull: true, auto: true, fast: 8, end: 1, tension: 0, dist };
        this.hiss(0.4); this.shot(true); for (let i = 0; i < 8; i++) g.parts.emit(x, y, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.6, 0.48, 0.36, 0.7, 0.25, 0.8, 2, 1.4);
        say("Grapple in. Reeling.", 3); break;
      }
      case "stealth": {
        const on = !this.on[id]; this.set(id, on);
        for (const [m, e] of this.lamps) m.emissiveIntensity = on ? 0 : e;
        const s = g.sound; if (s.master && s.on) s.master.gain.value = on ? 0.14 : 0.5;
        say(on ? "Stealth: lights out, engine hushed." : "Stealth off."); break;
      }
    }
  }
  // ---- sound: a noise buffer of our own, shaped per effect
  _noise() { const c = this.g.sound.ctx; if (!c) return null; if (!this.nb || this.nbC !== c) { const b = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nbC = c; } return c; }
  _burst(freq, type, q, gain, len) {
    const c = this._noise(), s = this.g.sound; if (!c || !s.master) return;
    const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, Math.random() * 0.5); n.stop(t + len + 0.02);
  }
  shot(heavy) { this._burst(heavy ? 420 : 900, "bandpass", 0.7, heavy ? 0.5 : 0.3, heavy ? 0.16 : 0.07); if (heavy) this.g.sound.thump(0.6); }
  hiss(len) { this._burst(2600, "highpass", 0.5, 0.16, len); }
  boom(k) { this._burst(160, "lowpass", 0.6, 0.9 * k + 0.2, 0.9); this.g.sound.thump(2 + k * 3); }
  // A blast at a point: fire, smoke, dirt, and a shove for every rig near it (a raised shield stops one from behind).
  blast(x, y, z, reach, push) {
    const g = this.g, P = g.parts, R = Math.random;
    for (let i = 0; i < 70; i++) { const a = R() * 6.283, e = R() * 1.5, s = 3 + R() * 11, hot = R(); P.emit(x, y + 0.2, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2, Math.sin(a) * Math.cos(e) * s, 1, 0.4 + hot * 0.5, 0.1 + hot * 0.2, 0.9, 0.3 + R() * 0.7, 0.5 + R() * 0.5, 4, 2.2); }
    for (let i = 0; i < 40; i++) { const a = R() * 6.283, s = 1 + R() * 4; P.emit(x, y + 0.3, z, Math.cos(a) * s, 2 + R() * 4, Math.sin(a) * s, 0.2, 0.19, 0.18, 0.7, 0.8 + R(), 2 + R() * 1.5, -0.6, 2.4); }
    for (let i = 0; i < 40; i++) { const a = R() * 6.283, s = 3 + R() * 6; P.emit(x, y + 0.1, z, Math.cos(a) * s, 4 + R() * 7, Math.sin(a) * s, 0.45, 0.33, 0.24, 0.9, 0.12 + R() * 0.12, 1.2, 9.8, 0); }
    this.boom(1);
    if (navigator.vibrate && g.settings.sound !== false) navigator.vibrate(60);
    const mine = g.veh;
    for (const v of [mine, ...this.others()]) {
      const dx = v.p[0] - x, dz = v.p[2] - z, d = Math.hypot(dx, dz); if (d > reach) continue;
      if (v === mine && this.on.shield) { const m = v.m, back = dx * -m[6] + dz * -m[8]; if (back > 0) { g.hud.say("The shield took it.", 3); continue; } }
      const k = push * (1 - d / reach), n = Math.max(0.5, d); v.v[0] += dx / n * k; v.v[2] += dz / n * k; v.v[1] += k * 0.45;
    }
  }
  pop(text) {
    const g = this.g, a = this.at(-0.2, 1.0, 0.4), R = Math.random; this._burst(1200, "bandpass", 3, 0.5, 0.09);
    for (let i = 0; i < 30; i++) g.parts.emit(a[0], a[1], a[2], (R() - 0.5) * 2, 3 + R() * 3, (R() - 0.5) * 2, 1, 0.97, 0.85, 0.8, 0.06 + R() * 0.05, 0.9, 9.8, 0.1);
    g.parts.emit(a[0], a[1], a[2], (R() - 0.5) * 3, 9, (R() - 0.5) * 3, 0.75, 0.6, 0.4, 1, 0.09, 1.6, 9.8, 0);
    g.hud.say(text, 4);
  }
  // Guns: tracers from each muzzle, dust where they land.
  _fire(dt) {
    const g = this.g, v = g.veh, m = v.m, P = g.parts, R = Math.random, w = g.world;
    let any = false; for (const k in this.fire) if (this.fire[k] > 0) { this.fire[k] -= dt; any = true; if (this.fire[k] <= 0) { this.set(k, false); if (this.n[k]) this.n[k].visible = false; } }
    if (!any) return; this.fireT -= dt; if (this.fireT > 0) return;
    const heavy = this.fire.cannons > 0; this.fireT = heavy ? 0.16 : this.fire.minis > 0 ? 0.045 : 0.085; this.shot(heavy);
    const f = [-m[6], -m[7], -m[8]], muz = [];
    if (this.fire.guns > 0) muz.push(...(g.pod ? [[0.3, 0.38], [-0.3, 0.38]] : [[0.5, 0.455], [-0.5, 0.455]]));
    if (this.fire.minis > 0) muz.push([0.49, 0.6], [-0.49, 0.6]);
    if (heavy) muz.push(g.pod ? [0.3, 0.5] : [0.22, 0.62], g.pod ? [-0.3, 0.5] : [-0.22, 0.62]);
    for (const [x, y] of muz) {
      const a = this.at(x, y, v.noseZ - 0.3), sp = 0.012, d = [f[0] + (R() - 0.5) * sp, f[1] + (R() - 0.5) * sp, f[2] + (R() - 0.5) * sp];
      P.emit(a[0], a[1], a[2], v.v[0], v.v[1], v.v[2], 1, 0.85, 0.4, 1, heavy ? 0.5 : 0.28, 0.05, 0, 0);
      for (let i = 0; i < 3; i++) { const s = 150 - i * 9; P.emit(a[0] + d[0] * i * 0.5, a[1] + d[1] * i * 0.5, a[2] + d[2] * i * 0.5, d[0] * s, d[1] * s, d[2] * s, 1, 0.9, 0.5, 1, heavy ? 0.12 : 0.07, 0.3, 3.01, 0); }
      // where it lands: step along the line until it is under the ground
      for (let t = 4; t < 70; t += 2.5) { const px = a[0] + d[0] * t, py = a[1] + d[1] * t - 0.02 * t, pz = a[2] + d[2] * t, gy = w.ground(px, pz);
        if (py < gy) { for (let i = 0; i < (heavy ? 5 : 2); i++) P.emit(px, gy + 0.05, pz, (R() - 0.5) * 2, 1.5 + R() * 2.5, (R() - 0.5) * 2, 0.6, 0.48, 0.36, 0.7, 0.2 + R() * 0.2, 0.7, 2, 1.4); break; } }
    }
    const k = heavy ? 0.05 : 0.012; v.v[0] -= f[0] * k; v.v[2] -= f[2] * k;
  }
  _map() {
    if (!this.mapC) { const c = this.mapC = el("canvas", "tracker"); c.width = c.height = 220; c.setAttribute("role", "img"); c.setAttribute("aria-label", "Tracking map"); this.g.hud.root.append(c); }
    this.mapC.hidden = !this.on.map;
  }
  _drawMap() {
    const g = this.g, v = g.veh, c = this.mapC, x = c.getContext("2d"), S = 220, R = 250, k = S / 2 / R, hd = Math.atan2(-v.m[6], v.m[8]), cs = Math.cos(hd), sn = Math.sin(hd);
    const to = (wx, wz) => { const dx = wx - v.p[0], dz = wz - v.p[2]; return [S / 2 + (dx * cs + dz * sn) * k, S / 2 + (-dx * sn + dz * cs) * k]; };
    x.clearRect(0, 0, S, S); x.fillStyle = "rgba(8,20,12,.88)"; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, 6.3); x.fill();
    x.strokeStyle = "rgba(90,220,120,.35)"; x.lineWidth = 1; for (const r of [0.33, 0.66, 1]) { x.beginPath(); x.arc(S / 2, S / 2, (S / 2 - 3) * r, 0, 6.3); x.stroke(); }
    x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 3, 0, 6.3); x.clip();
    const o = this._po || (this._po = {}); x.strokeStyle = "#63e07f"; x.lineWidth = 2.5; x.beginPath();
    for (let s = Math.max(0, g.s - 260), i = 0; s < Math.min(g.world.length, g.s + 320); s += 12, i++) { g.world.pathAt(s, o); const p = to(o.x, o.z); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); }
    x.stroke();
    const ob = g.world.obstacles[g.obNext]; if (ob) { g.world.pathAt(ob.s0, o); const p = to(o.x, o.z), dx = p[0] - S / 2, dy = p[1] - S / 2, d = Math.hypot(dx, dy), lim = S / 2 - 12, q = d > lim ? lim / d : 1; x.fillStyle = "#ffb22e"; x.save(); x.translate(S / 2 + dx * q, S / 2 + dy * q); x.rotate(0.785); x.fillRect(-6, -6, 12, 12); x.restore(); }
    for (const r of this.others()) { const p = to(r.p[0], r.p[2]); if (Math.sin(this.t * 7) > -0.3) { x.fillStyle = "#ff5a4a"; x.beginPath(); x.arc(p[0], p[1], 6, 0, 6.3); x.fill(); } }
    x.restore(); x.fillStyle = "#eafff0"; x.beginPath(); x.moveTo(S / 2, S / 2 - 9); x.lineTo(S / 2 + 6, S / 2 + 7); x.lineTo(S / 2 - 6, S / 2 + 7); x.fill();
  }
  update(dt) {
    const g = this.g, v = g.veh, P = g.parts, R = Math.random, m = v.m, n = this.n, ease = (a, on, r) => a + ((on ? 1 : 0) - a) * Math.min(1, dt * r);
    this.t += dt; if (this.camT > 0) this.camT -= dt;
    this._fire(dt);
    // the moving parts
    if (n.shield) { this.shieldK = ease(this.shieldK, this.on.shield, 6); n.shield.visible = this.shieldK > 0.02; n.shield.position.y = this.shield0 + this.shieldK * 0.44; }
    if (n.rams) {
      if (this.ramT > 0) this.ramT -= dt; this.ramK = ease(this.ramK, this.ramT > 0.5, 22); n.rams.position.z = this.ram0 - this.ramK * 0.34;
      if (this.ramT > 0.5 && !this.ramHit) for (const o of this.others()) { const dx = o.p[0] - v.p[0], dz = o.p[2] - v.p[2], fw = dx * -m[6] + dz * -m[8], side = dx * m[0] + dz * m[2]; if (fw > 0 && fw < -v.noseZ + 5.2 && Math.abs(side) < 1.4) { this.ramHit = true; o.v[0] += -m[6] * 4.5; o.v[2] += -m[8] * 4.5; o.v[1] += 0.8; v.v[0] -= -m[6] * 0.8; v.v[2] -= -m[8] * 0.8; g.sound.thump(4); g.hud.say("Rams: that moved them along.", 3); } }
    }
    this.slashK = ease(this.slashK, this.on.slash, 5);
    for (const s of this.slashers) { s.visible = this.slashK > 0.02; s.position.x = -(1 - this.slashK) * 0.3; }
    if (this.on.slash) for (const o of this.others()) { const dx = o.p[0] - v.p[0], dz = o.p[2] - v.p[2], fw = dx * -m[6] + dz * -m[8], side = dx * m[0] + dz * m[2]; if (Math.abs(fw) < 2.6 && Math.abs(side) < 2.5) { const s = Math.sign(side) || 1; o.v[0] += m[0] * s * 6 * dt; o.v[2] += m[2] * s * 6 * dt; const a = this.at(s * 1.0, 0.34, 0); for (let i = 0; i < 3; i++) P.emit(a[0], a[1], a[2], m[0] * s * (2 + R() * 4) + (R() - 0.5) * 3, 1 + R() * 3, m[2] * s * (2 + R() * 4) + (R() - 0.5) * 3, 1, 0.8, 0.35, 1, 0.05, 0.35, 9.8, 0); if (R() < 0.2) this._burst(3200, "bandpass", 4, 0.2, 0.08); } }
    if (this.plateT > 0 && n.pf) { this.plateT -= dt; const k = 1 - Math.max(0, this.plateT) / 0.7; if (k > 0.5 && !this.plateSw) { this.plateSw = true; this.plate = (this.plate + 1) % PLATES.length; this._plate(); } n.pf.rotation.x = n.pr.rotation.x = k * Math.PI * 2; if (this.plateT <= 0) { n.pf.rotation.x = n.pr.rotation.x = 0; g.hud.say("Plates: " + PLATES[this.plate] + (this.plate === 0 ? ", valid in all countries." : "."), 3); } }
    // the passenger, and the roof panel that went first; both are back a few seconds later
    if (this.seat) {
      this.seatT += dt; this.seatV -= 9.8 * dt; const p = this.seat; p.position.y += this.seatV * dt; p.position.z += 2.2 * dt; p.rotation.x -= 2.4 * dt;
      const h = n.hatch; if (h && this.hatchV) { h.position.x += this.hatchV[0] * dt; h.position.y += this.hatchV[1] * dt; h.position.z += this.hatchV[2] * dt; this.hatchV[1] -= 9.8 * dt; h.rotation.z += 5 * dt; h.rotation.x += 3 * dt; }
      if (this.seatT > 5) { p.visible = false; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); this.seat = null; if (h) { h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); } this.hatchV = null; g.sound.clunk(); }
    }
    // from the tail: oil, smoke, water
    const tail = (y) => this.at((R() - 0.5) * 0.8, y, v.tailZ + 0.1);
    if (this.oilT > 0) {
      this.oilT -= dt; this.oilD = (this.oilD || 0) - dt;
      for (let i = 0; i < 2; i++) { const a = tail(0.4); P.emit(a[0], a[1], a[2], v.v[0] + m[6] * 3, v.v[1], v.v[2] + m[8] * 3, 0.03, 0.03, 0.03, 0.9, 0.1, 0.5, 9.8, 0.3); }
      if (this.oilD <= 0) { this.oilD = 0.22; const a = this.at(0, 0, v.tailZ + 1.2), w = g.world; w.slicks.push({ x: a[0], z: a[2], r: 1.9, t: 45 });
        const d = new THREE.Mesh(this.oilGeo || (this.oilGeo = new THREE.CircleGeometry(1.9, 18).rotateX(-Math.PI / 2)), this.oilMat || (this.oilMat = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })));
        const nn = [0, 1, 0]; w.normal(a[0], a[2], nn); d.position.set(a[0], w.ground(a[0], a[2]) + 0.03, a[2]); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nn[0], nn[1], nn[2]).normalize()); d.scale.setScalar(0.85 + R() * 0.3); d.renderOrder = 2; g.scene.add(d); this.slickMesh.push(d); }
    }
    { const s = g.world.slicks; for (let i = s.length - 1; i >= 0; i--) { s[i].t -= dt; if (s[i].t <= 0) { s.splice(i, 1); const d = this.slickMesh.splice(i, 1)[0]; if (d) g.scene.remove(d); } } }
    if (this.smokeT > 0) { this.smokeT -= dt; for (let i = 0; i < 3; i++) { const a = tail(0.45), c = 0.55 + R() * 0.2; P.emit(a[0], a[1], a[2], v.v[0] * 0.3 + m[6] * 2 + (R() - 0.5) * 2, 0.6 + R(), v.v[2] * 0.3 + m[8] * 2 + (R() - 0.5) * 2, c, c, c, 0.75, 0.7 + R() * 0.6, 5 + R() * 3, -0.25, 1.5); } }
    if (this.washT > 0) {
      this.washT -= dt;
      for (let i = 0; i < 5; i++) { const sx = i % 2 ? 1 : -1, a = this.at(sx * 0.45, 0.5, v.tailZ + 0.1); P.emit(a[0], a[1], a[2], v.v[0] + m[6] * (5 + R() * 3) + m[0] * sx * R() * 2, 3 + R() * 3, v.v[2] + m[8] * (5 + R() * 3) + m[2] * sx * R() * 2, 0.75, 0.86, 0.95, 0.7, 0.1 + R() * 0.08, 0.9, 9.8, 0.5); }
      const wash = (gr) => { if (gr) { gr.mud = Math.max(0, gr.mud - dt * 0.6); gr.dust = Math.max(0, gr.dust - dt * 0.6); gr.wet = 1; } };
      wash(g.grime); if (g.convoy && !g.net) { const o = g.convoy.veh, dx = o.p[0] - v.p[0], dz = o.p[2] - v.p[2], back = dx * m[6] + dz * m[8]; if (back > 0 && back < 12 && Math.hypot(dx, dz) < 12) wash(g.convoy.grime); }
    }
    // mines and rockets
    for (let i = this.mines.length - 1; i >= 0; i--) { const mn = this.mines[i]; mn.t -= dt; mn.m.material.emissiveIntensity = Math.sin(this.t * (mn.t < 1 ? 30 : 12)) > 0 ? 3 : 0; if (mn.t <= 0) { const p = mn.m.position; g.scene.remove(mn.m); this.mines.splice(i, 1); this.blast(p.x, p.y, p.z, 9, 7); } }
    for (let i = this.rockets.length - 1; i >= 0; i--) { const r = this.rockets[i], p = r.m.position; r.t -= dt; r.v[1] -= 4 * dt; p.x += r.v[0] * dt; p.y += r.v[1] * dt; p.z += r.v[2] * dt; r.m.lookAt(p.x + r.v[0], p.y + r.v[1], p.z + r.v[2]);
      for (let k = 0; k < 2; k++) P.emit(p.x, p.y, p.z, (R() - 0.5), (R() - 0.5), (R() - 0.5), 0.8, 0.8, 0.8, 0.6, 0.25, 1.2, -0.3, 1.2); P.emit(p.x, p.y, p.z, 0, 0, 0, 1, 0.7, 0.3, 1, 0.3, 0.06, 0, 0);
      let hit = p.y < g.world.ground(p.x, p.z) + 0.1 || r.t <= 0; for (const o of this.others()) if (Math.hypot(o.p[0] - p.x, o.p[1] - p.y, o.p[2] - p.z) < 2.2) hit = true;
      if (hit) { g.scene.remove(r.m); this.rockets.splice(i, 1); this.blast(p.x, p.y, p.z, 8, 6); } }
    // a clean obstacle earns a glass
    if (this.bond && g.obNext !== this.obSeen) { if (g.obNext > this.obSeen && g.obState[g.obNext - 1] === "done") this.cork = 1.6; this.obSeen = g.obNext; }
    if (this.cork > 0) { this.cork -= dt; if (this.cork <= 0) this.pop("Clean. The cooler has opened itself: Bollinger."); }
    if (this.on.map && this.mapC) { this.mapD = (this.mapD || 0) - dt; if (this.mapD <= 0) { this.mapD = 0.1; this._drawMap(); } }
  }
  // The Tumbler has become the Batpod, or the Batpod a Tumbler again: new parts, new keys.
  podded() { if (this.on.stealth) this.use("stealth"); for (const mn of this.mines) this.g.scene.remove(mn.m); this.mines.length = 0; this.bind(); this._panel(); }
  dispose() { const g = this.g; for (const d of this.slickMesh) g.scene.remove(d); for (const mn of this.mines) g.scene.remove(mn.m); for (const r of this.rockets) g.scene.remove(r.m); g.world.slicks = []; if (this.on.stealth && g.sound.master && g.sound.on) g.sound.master.gain.value = 0.5; this.open.remove(); this.panel.remove(); if (this.mapC) this.mapC.remove(); }
}
