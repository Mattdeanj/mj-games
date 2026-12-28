// Glamis, the Imperial Sand Dunes (trail k8): the real dune field, from the 1 m survey (tools/rig-hero/glamis.py). A place to
// roam with a Go to list and a map like the Playground, and a way through (the orange line) like the town, so it is built on
// the town's class. It is far too big to hold at once: the ground comes in round the rig (World.roam), and a jump across the
// map waits for the ground at the other end.
// Nothing stands on the dunes but what stands there: the flagpole and the swing set. The store, the highway and the railway are
// where the map has them; how they look, and the camp on the flats, are made up.
import * as THREE from "../vendor/three.module.min.js";
import { Kit, rnd, still, lapTime } from "./playground.js";
import { Town } from "./town.js";
import { sign } from "./signs.js";

const GOALS = [["olds", "Climb Oldsmobile Hill from the flat to the top"], ["comp", "Climb Competition Hill"], ["brawley", "Climb Brawley Slide"], ["air", "Stay in the air for a second and a half"], ["bowl", "Drop into the big bowl and drive back out"], ["swing", "Drive from the store to the Swingset, no map"]];
const LESSER = ["sandhwy", "oldstop", "brawleytop", "bowl", "eye", "razor", "honda", "osborne"];
const FOOT = 45, CREST = 5, WIDE = 150;      // m: how near the foot a climb begins · how far under the crest counts as the top · how far off to the side is another hill
const READY = 420;                            // m of ground that has to be in before a rig is set down

export class Dunes extends Town {
  _road() {
    super._road();
    this.named = this.spots.slice().sort((a, b) => LESSER.includes(a.id) - LESSER.includes(b.id));      // the map names the known places first, where they crowd
    this.sites = []; this.goals = GOALS; this.doneKey = "dunesDone"; this.nightKey = "dunesNight"; this.climb = null; this.air = 0; this.bowlIn = false; this.way = false;
  }
  _backbone() {}
  _camp() {
    const w = this.w, P = this.P, K = new Kit(), R = rnd(78), at = id => this.spots.find(s => s.id === id); this.flags = [];
    const wall = (x, z, hw, hd, yaw, top) => this.boxes.push([x, z, hw, hd, Math.hypot(hw, hd) + 4, Math.cos(yaw), Math.sin(yaw), top]);
    // the buildings, on their own ground plans: low blocks with a porch along the front of the store
    for (const b of P.builds) {
      const y = w.height(b.x, b.z), c = Math.cos(b.yaw), s = Math.sin(b.yaw), put = (W, H, D, u, v, h, col) => K.box(W, H, D, b.x + u * c + v * s, y + h, b.z - u * s + v * c, col, b.yaw), store = b.name.includes("Glamis");
      put(b.w, 5.4, b.d, 0, 0, 0.9, "#d8c7a6"); put(b.w + 0.7, 0.3, b.d + 0.7, 0, 0, 3.7, "#8c5a3c"); wall(b.x, b.z, b.w / 2, b.d / 2, b.yaw, y + 4);
      if (!store) continue;
      const front = b.d / 2, sg = Math.sign((at("store").x - b.x) * s + (at("store").z - b.z) * c) || 1;
      put(b.w, 0.16, 2.6, 0, sg * (front + 1.3), 2.9, "#7a4e34"); for (let u = -b.w / 2 + 0.3; u <= b.w / 2; u += (b.w - 0.6) / 4) put(0.16, 2.8, 0.16, u, sg * (front + 2.4), 1.4, "#6b4a2e");
      for (const u of [-0.32, 0.32]) put(b.w * 0.2, 1.1, 0.08, u * b.w, sg * (front + 0.03), 1.7, "#25343d"); put(1.1, 2.2, 0.08, 0, sg * (front + 0.03), 1.1, "#4a3422");
      sign(w, "banner", b.x + sg * (front + 2.7) * s, y + 3.6, b.z + sg * (front + 2.7) * c, b.yaw + (sg < 0 ? Math.PI : 0), Math.min(9, b.w * 0.8), 1.1, "GLAMIS BEACH STORE", { mounted: true });
    }
    // the railway: two rails and their sleepers along the surveyed bank
    { const ties = [], pos = [], idx = [];
      for (const r of P.rails) for (let i = 0; i + 1 < r.length; i++) {
        const [ax, az, ay] = r[i], [bx, bz, by] = r[i + 1], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, q = Math.atan2(-tz, tx);
        for (let u = 0.3; u < l; u += 0.75) ties.push([ax + tx * u, ay + (by - ay) * u / l + 0.05, az + tz * u, q]);
        for (const o of [-0.75, 0.75]) for (const [e, f, g, h] of [[-0.04, 0.3, 0.04, 0.3], [-0.04, 0.05, -0.04, 0.3], [0.04, 0.3, 0.04, 0.05]]) {      // the head of the rail and its two sides
          const k = pos.length / 3; for (const [x, z, y] of [[ax, az, ay], [bx, bz, by]]) pos.push(x - tz * (o + e), y + f, z + tx * (o + e), x - tz * (o + g), y + h, z + tx * (o + g)); idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      if (ties.length) {
        const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.16, 2.6), this._mat(new THREE.MeshStandardMaterial({ color: "#4b3f35", roughness: 1 })), ties.length), o = new THREE.Object3D();
        ties.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.rotation.y = t[3]; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); this.group.add(new THREE.Mesh(g, this._mat(new THREE.MeshStandardMaterial({ color: "#8d8078", metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }))));
      } }
    this.group.add(K.mesh(this.matKit));
    // What stands far from the start is put up when the ground under it has come in, so that it stands on it.
    this.sites = [
      // the flagpole
      [at("flag").x, at("flag").z, K => { const f = at("flag"), x = f.x + 9, z = f.z + 5, y = w.height(x, z); K.cyl(0.05, 0.09, 12, x, y + 6, z, "#c9ccd0", 10); K.add(new THREE.SphereGeometry(0.14, 10, 8), x, y + 12.05, z, "#d9b54a"); this.solid.push([x, z, 0.3]); this._flag(x, y + 10.7, z, 3.8, 2, this._stars()); }],
      // the swing set: two A-frames, a bar and four swings
      [at("swing").x, at("swing").z, K => { const f = at("swing"), x = f.x + 7, z = f.z - 8, y = w.height(x, z), red = "#b8442f", L = 5.6; K.cyl(0.05, 0.05, L, x, y + 2.7, z, red, 8, 0, Math.PI / 2);
      for (const e of [-1, 1]) for (const s of [-1, 1]) { K.cyl(0.045, 0.045, 3, x + e * L / 2, y + 1.32, z + s * 0.62, red, 8, s * 0.43); } for (const e of [-1, 1]) this.solid.push([x + e * L / 2, z, 0.9]);
      this.swings = []; const m = this._mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
      for (let i = 0; i < 4; i++) { const k = new Kit(); for (const e of [-0.24, 0.24]) k.cyl(0.012, 0.012, 2, e, -1, 0, "#9aa0a6", 5); k.box(0.56, 0.04, 0.24, 0, -2.02, 0, "#22252a"); const g = k.mesh(m); g.position.set(x - 2 + i * 1.33, y + 2.68, z); this.group.add(g); this.swings.push(g); } }],
      // a camp on the flats: motorhomes and trailers drawn up round a fire, the way in left open
      [P.camp[0], P.camp[1], K => { const [cx, cz] = P.camp, y = w.height(cx, cz);
        for (let i = 0; i < 7; i++) { const a = at("flats").hd + (i - 3) * 0.72; this._rv(K, cx + Math.sin(a) * 19, cz - Math.cos(a) * 19, -a, R, wall); }
        this.fire = [cx, y, cz]; for (let i = 0; i < 9; i++) K.box(0.34, 0.26, 0.26, cx + Math.cos(i * 0.7) * 0.8, y + 0.1, cz + Math.sin(i * 0.7) * 0.8, "#7c7770", -i * 0.7 + 1.57); for (let i = 0; i < 3; i++) K.cyl(0.07, 0.07, 0.9, cx, y + 0.2, cz, "#2c211a", 6, 1.2, i * 2.1); this.solid.push([cx, cz, 1]); }]];
    this.fireLight = new THREE.PointLight(0xff8a3a, 60, 40, 1.8); this.fireLight.position.set(P.camp[0], w.coarse(P.camp[0], P.camp[1]) + 1, P.camp[1]); this.fireLight.visible = false; this.group.add(this.fireLight);
    { const s = at("sandhwy"), x = s.x + Math.cos(s.hd) * 8 + Math.sin(s.hd) * 14, z = s.z + Math.sin(s.hd) * 8 - Math.cos(s.hd) * 14; sign(w, "land", x, w.coarse(x, z) + 1.7, z, -s.hd, 3.4, 1.1, "Sand Highway", { sub: "Imperial Sand Dunes" }); }
    this._whip();
  }
  _sites() {
    const v = this.g.veh, w = this.w;
    for (const q of this.sites) { if (q.up || Math.hypot(q[0] - v.p[0], q[1] - v.p[2]) > 560 || !w.groundIn(q[0], q[1], 40)) continue; q.up = true; const K = new Kit(); q[2](K); this.group.add(K.mesh(this.matKit)); }
  }
  _rv(K, x, z, yaw, R, wall) {
    const y = this.w.height(x, z), L = 8 + R() * 3, c = Math.cos(yaw), s = Math.sin(yaw), put = (W, H, D, u, v, h, col) => K.box(W, H, D, x + u * c + v * s, y + h, z - u * s + v * c, col, yaw), stripe = ["#7a3b2e", "#2f5570", "#8a6a34", "#3c5a48"][R() * 4 | 0];
    put(L, 2.6, 2.4, 0, 0, 2.05, "#e4e0d6"); put(L + 0.02, 0.35, 2.42, 0, 0, 1.6, stripe); put(L * 0.98, 0.1, 2.3, 0, 0, 3.4, "#cfcabd"); for (const u of [-0.3, 0.05, 0.32]) put(1.1, 0.7, 2.44, u * L, 0, 2.5, "#1e272c");
    for (const u of [-0.22, -0.12, 0.33]) for (const v of [-1, 1]) K.cyl(0.42, 0.42, 0.3, x + u * L * c + v * s, y + 0.42, z - u * L * s + v * c, "#1b1b1c", 12, Math.PI / 2, 0); put(3.4, 0.06, 2.4, 0, 2.4, 2.75, stripe); for (const u of [-1.6, 1.6]) put(0.05, 2.7, 0.05, u, 3.5, 1.35, "#c9ccd0");
    wall(x, z, L / 2, 1.25, yaw, y + 3.4); const fx = x - (L / 2 + 0.5) * c, fz = z + (L / 2 + 0.5) * s; K.cyl(0.03, 0.04, 6.4, fx, y + 3.2, fz, "#c9ccd0", 6); this._flag(fx, y + 5.8, fz, 1.5, 0.9, this._mat(new THREE.MeshStandardMaterial({ color: ["#d9542b", "#e0a33a", "#3f7f9a"][R() * 3 | 0], side: THREE.DoubleSide, roughness: 0.8 })));
  }
  _flag(x, y, z, wd, ht, mat) {
    const geo = new THREE.PlaneGeometry(wd, ht, 10, 3).translate(wd / 2, 0, 0), f = new THREE.Mesh(geo, mat); f.position.set(x, y, z); f.rotation.y = 0.35; f.castShadow = true; f.userData = { base: geo.attributes.position.array.slice(), ph: x }; this.group.add(f); this.flags.push(f); return f;
  }
  _stars() {
    const c = document.createElement("canvas"); c.width = 380; c.height = 200; const x = c.getContext("2d");
    for (let i = 0; i < 13; i++) { x.fillStyle = i % 2 ? "#f4f1ea" : "#b22234"; x.fillRect(0, i * 200 / 13, 380, 16); } x.fillStyle = "#3c3b6e"; x.fillRect(0, 0, 152, 108); x.fillStyle = "#f4f1ea";
    for (let r = 0; r < 9; r++) for (let q = 0; q < (r % 2 ? 5 : 6); q++) { x.beginPath(); x.arc(13 + q * 25 + (r % 2 ? 12.6 : 0), 11 + r * 10.8, 3.4, 0, 7); x.fill(); }
    const t = this._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return this._mat(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
  }
  // The whip: every rig here has to fly a flag 8 feet up, so the next one can see it coming over the crest.
  _whip() {
    const g = this.g, r = g.rig, wp = this.whip = new THREE.Group(), K = new Kit(); K.cyl(0.008, 0.014, 2.44, 0, 1.22, 0, "#f2f0ea", 6); wp.add(K.mesh(this.matKit));
    const geo = new THREE.PlaneGeometry(0.305, 0.152, 5, 1).translate(0.16, 0, 0), f = new THREE.Mesh(geo, this._mat(new THREE.MeshStandardMaterial({ color: "#ff5a14", side: THREE.DoubleSide, roughness: 0.7, emissive: "#ff5a14", emissiveIntensity: 0.25 })));
    f.position.y = 2.36; f.userData = { base: geo.attributes.position.array.slice(), ph: 0, k: 0.35 }; wp.add(f); this.whipFlag = f; this.wx = this.wz = 0;
    this.foot = this._whipFoot(); wp.position.copy(this.foot); g.model.body.add(wp);
  }
  // where the whip is bolted on: the rear left corner of the bodywork, on whatever is there
  _whipFoot() {
    const g = this.g, b = g.model.body, r = g.rig; b.updateWorldMatrix(true, true); const box = new THREE.Box3(), inv = b.matrixWorld.clone().invert(), p = new THREE.Vector3(), back = g.veh.L * 0.5, side = r.w * 0.36; let top = -1e9;
    b.traverse(o => { const a = o.isMesh && o.visible && o.geometry.attributes.position; if (!a) return; for (let i = 0; i < a.count; i += 3) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (Math.abs(p.z - back) < 0.3 && Math.abs(Math.abs(p.x) - side) < 0.2 && p.y > top) top = p.y; } });
    return new THREE.Vector3(-side, top > -1e8 ? top - 0.03 : 0.4, back);
  }
  night(on, quiet) {
    const sv = this.g.app.save; super.night(on, true); if (this.fireLight) this.fireLight.visible = !!on;
    if (quiet) return; if (sv) { sv.dunesNight = !!on; if (this.g.app.persist) this.g.app.persist(); } this.g.hud.say(on ? "Night. Camp is lit up on the flats." : "Day.", 3);
  }

  // The ground at the other end of a jump has to be here first. (`busy`: one jump at a time; the last one asked for wins.)
  async ready(x, z) {
    const n = this.jump = (this.jump || 0) + 1, w = this.w, g = this.g; if (w.groundIn(x, z, 60)) return true;
    g.hud.say("Going there…", 20); try { await w.wantAt(x, z, READY); } catch (e) { console.error(e); g.hud.say("That ground did not load. Try again.", 4); return new Promise(() => {}); }
    return n === this.jump && !g.gone ? true : new Promise(() => {});      // left, or sent somewhere else meanwhile
  }
  goTo(i) {
    const s = this.spots[i], g = this.g; if (!s || g.done || g.busy > 0) return Promise.resolve();
    this.list(false); this.way = s.id === "store"; this.climb = null; this.bowlIn = false;
    return this.ready(s.x, s.z).then(() => super.goTo(i));
  }
  jumpTo(c, back) { return this.ready(c.veh.p[0], c.veh.p[2]).then(() => super.jumpTo(c, back)); }
  _put(x, z, hd) { super._put(x, z, hd); this._sites(); this.climb = null; this.air = 0; this.fly = 0; if (this.g.view) for (let i = 0; i < 40; i++) if (!this.g.view.update(x, z, 6, this.g.q)) break; }
  reset() {
    const g = this.g, v = g.veh; if (g.done || g.busy > 0) return;
    this._put(v.p[0], v.p[2], v.heading()); g.hud.say("Set upright.", 2); g.resets++; g.hud.sync();
  }

  update(dt) {
    const g = this.g, v = g.veh, hud = g.hud, x = v.p[0], z = v.p[2], on = v.wheels.some(q => q.contact); this.t += dt; this._bump(); if ((this.look = (this.look || 0) - dt) <= 0) { this.look = 0.5; this._sites(); } let live = "";
    let near = null, nd = 160; for (const s of this.spots) { const d = Math.hypot(s.x - x, s.z - z); if (d < nd) { nd = d; near = s; } }
    // a climb: from the foot of the face, against the clock, until the rig is over the crest or has given up
    let C = this.climb;
    if (!C) { const c = this.P.climbs.find(q => Math.hypot(q.foot[0] - x, q.foot[1] - z) < FOOT); if (c && (this.off !== c.id || v.speed < 1)) this.climb = C = { c, t: 0, best: 0, go: false }; if (!c) this.off = null; }
    if (C) {
      const c = C.c, ax = c.top[0] - c.foot[0], az = c.top[1] - c.foot[1], L = Math.hypot(ax, az), u = ((x - c.foot[0]) * ax + (z - c.foot[1]) * az) / L, side = Math.abs((x - c.foot[0]) * -az + (z - c.foot[1]) * ax) / L, up = v.p[1] - v.cgH - c.y0, rise = c.y1 - c.y0;
      if (!C.go && v.speed > 1.5 && u > 0) C.go = true; if (C.go) C.t += dt; C.best = Math.max(C.best, up);
      if (C.go && up > 3) live = c.name + " · " + this._ft(up);
      const over = up > rise - CREST && on && v.upY > 0.6, quit = side > WIDE || u < -FOOT || u > L + 90 || C.best > 8 && up < C.best * 0.5;
      if (over || quit) { this.climb = null; this.off = c.id;
        if (over) { this._rec("climb-" + c.id, C.t, true, "Topped " + c.name, lapTime(Math.min(C.t, this.bests["climb-" + c.id] || C.t))); if (GOALS.some(q => q[0] === c.id)) this._goal(c.id); }
        else if (C.best > 8) hud.flash("Made " + this._ft(C.best), c.name + " is " + this._ft(rise) + " high"); }
    }
    // air
    if (!on && v.upY > 0.3) this.fly = (this.fly || 0) + dt; else { if (this.fly > 0.7 && !this.g.gadgets) { this._rec("air", this.fly, false, "Air " + this.fly.toFixed(1) + " s", (this.bests.air || this.fly).toFixed(1) + " s"); if (this.fly >= 1.5) this._goal("air"); } this.fly = 0; }
    // the big bowl: down to the floor and out over the rim
    { const b = this.bowl || (this.bowl = this.spots.find(s => s.id === "bowl")); if (b) { const d = Math.hypot(b.x - x, b.z - z), up = v.p[1] - v.cgH - b.y; if (d > 90) this.bowlFrom = true; if (d < 14 && up < 3) { if (this.bowlFrom && !this.bowlIn) hud.news("The bottom of the big bowl. Now drive out.", 4); this.bowlIn = this.bowlFrom; } if (this.bowlIn && up > 13 && on) { this.bowlIn = this.bowlFrom = false; this._goal("bowl"); } } }
    if (near && near.id === "store" && nd < 40) this.way = true; if (this.way && near && near.id === "swing" && nd < 30) { this.way = false; this._goal("swing"); }
    const line = live || (near ? near.name : this.w.ns < this.w.meta.dunes.mapped && this.w.nd < 40 ? "Sand Highway" : this.title); if (line !== this._line) { this._line = line; hud.stage.textContent = line; }
    const dl = C && C.go && live ? lapTime(C.t).slice(0, -1) : ""; if (hud.dist.textContent !== dl) hud.dist.textContent = dl;
    if (this.tip > 0 && (this.tip -= dt) <= 0) hud.tip("Air down, pick the Sand mode and keep your speed up. The orange line goes to the Swingset; Go to and the Map key set you down anywhere.", 9);
    if (!still) {
      for (const f of this.flags) if (Math.abs(f.position.x - x) < 260 && Math.abs(f.position.z - z) < 260) this._wave(f, this.t);
      if (this.swings && Math.hypot(this.swings[0].position.x - x, this.swings[0].position.z - z) < 200) this.swings.forEach((s, i) => { s.rotation.x = 0.13 * Math.sin(this.t * 2.1 + i * 1.3); });
      if (this.fire && this.isNight) { const d = Math.hypot(this.fire[0] - x, this.fire[2] - z); if (d < 200) { this.fireLight.intensity = 60 + 20 * Math.sin(this.t * 13) * Math.sin(this.t * 7.3); if (Math.random() < dt * 14) g.parts.emit(this.fire[0], this.fire[1] + 0.5, this.fire[2], (Math.random() - 0.5) * 0.5, 1.6 + Math.random(), (Math.random() - 0.5) * 0.5, 1, 0.45, 0.12, 0.8, 0.25, 0.7, -0.6, 0.6); } }
      // the whip leans away from the wind and from what the rig is doing
      const f = Math.max(-1, Math.min(1, v.fwdSpeed / 30)), k = Math.min(1, dt * 6), jolt = Math.sin(this.t * 17) * Math.min(1, v.speed / 12) * 0.05; this.wz += (f * 0.55 - this.wz) * k; this.whip.rotation.x = this.wz + jolt; this.whip.rotation.z = Math.sin(this.t * 3.1) * 0.04 + jolt * 0.7; this.whipFlag.rotation.y = v.speed > 3 ? -Math.PI / 2 : 0.8; this._wave(this.whipFlag, this.t * 2.4);
    }
  }
  _wave(f, t) { const p = f.geometry.attributes.position, b = f.userData.base, k = f.userData.k || 1; for (let i = 0; i < p.count; i++) { const u = b[i * 3]; p.array[i * 3 + 2] = Math.sin(u / k * 2.4 - t * 5 + f.userData.ph) * 0.16 * u; p.array[i * 3 + 1] = b[i * 3 + 1] - u * u * 0.03 + Math.sin(u * 1.7 - t * 3.1) * 0.03 * u; } p.needsUpdate = true; }
  dispose() { this.jump = -1; this.whip.removeFromParent(); this.whip.traverse(o => { if (o.geometry) o.geometry.dispose(); }); super.dispose(); }
}
