// Lost Basin (trail p2): the animals' habitat (the owner, 2027-01-01: "you also need to build like a habitat for them to play in"). The crater of a
// dead volcano, laid out by tools/rig-hero/habitat.mjs: a waterfall, a river and a deep lagoon, plains, crags, mud, smoking rocks and a field of bones.
// A place to roam with a Go to list and a map, like the Playground, so it is built on the town's class.
//  - Herds: runners graze on the plains and bolt when something comes at them (slower, if it creeps); fish in the lagoon. An animal catches them by mouth.
//  - Giants walk the worn path round the basin, pterosaurs circle over it, and white birds on the sandbank go up when anything comes near or roars.
//  - Runs: a line of rings against the clock, one made for each animal and one for anybody. Mounds and dead trees can be smashed. Eight nests to find.
// The herds are each screen's own: with friends in the room, everybody has their own runners to chase. Who is caught counts for the one who caught it.
import * as THREE from "../vendor/three.module.min.js";
import { Kit, rnd, still, lapTime } from "./playground.js";
import { Town } from "./town.js";
import { sign } from "./signs.js";
import { Herd, Body, C, mottle } from "./critters.js";

const R = Math.random, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const GOALS = [["catch", "Catch a runner on the plains"], ["five", "Catch five runners in a minute"], ["fish", "Catch three fish in a minute"], ["thunder", "Thunder Road: smash all twelve in under 45 seconds"], ["leaps", "The Leaps: up to the mesa in under 30 seconds"],
  ["rapids", "River Run: swim it in under a minute"], ["sunken", "Sunken Road: along the bottom in under a minute"], ["tour", "Finish the Grand Tour"], ["nests", "Find all eight nests"], ["roar", "Roar from the top of the mesa"], ["geyser", "Get thrown by the big geyser"], ["under", "Walk under a giant"]];
const TIMES = { thunder: 45, leaps: 30, rapids: 60, sunken: 60, tour: 1e9 };
const RUNNERS = 14, FISH = 21, BIRDS = 14, FLYERS = 5, GIANTS = 3;
const FRESH = 12, TIRED = 7.6, WIND = 5;            // how fast a runner bolts, m/s, and comes down to, and for how many seconds it has the first of them
const GONE = 11;                                       // s until another runner walks out of the trees in place of one that was caught
const ERUPTS = 30, LASTS = 5;                          // the big geyser: every so many seconds, for so many

export class Habitat extends Town {
  // ---------------------------------------------------------------- what the Playground's constructor asks for, in its order
  _road() {
    const sv = this.g.app.save || {}; this.goals = GOALS; this.doneKey = "habDone"; this.nightKey = "habNight"; this.low = this.g.settings.quality === "low"; this.boxes = []; this.flags = []; this.lampsOn = []; this.blink = []; this.seen = new Set(); this.under = new Set();
    this.found = new Set(sv.habNests || []); this.run = null; this.off = null; this.caught = []; this.total = 0; this.fished = []; this.roarT = 0; this.puffs = [];
  }
  _signs() {
    const w = this.w; for (const s of this.spots) { const x = s.x + Math.cos(s.hd) * 5 + Math.sin(s.hd) * 5, z = s.z + Math.sin(s.hd) * 5 - Math.cos(s.hd) * 5, y = w.height(x, z); if (w.waterDepth(x, z, y) > 0.3) continue; const r = this.P.runs.find(q => q.id === s.id); sign(w, "land", x, y + 1.7, z, -s.hd, 3.6, 1.1, s.name, { sub: r ? "Against the clock" : "Lost Basin" }); }
  }
  _camp() { this._falls(); this._bones(); this._nests(); this._smashables(); this._vents(); }
  _backbone() {
    this._arches(); const m = this.group.children[this.group.children.length - 1], p = m.geometry.attributes.position, c = m.geometry.attributes.color, n = p.count;
    for (let i = 0; i < n; i++) { if (i < 14 || i >= n - 14) p.setY(i, p.getY(i) - 5); c.setXYZ(i, c.getX(i) * 0.5, c.getY(i) * 0.4, c.getZ(i) * 0.33); }      // the red of the walls here; its feet go well into the ground
    m.material.side = THREE.DoubleSide; m.material.onBeforeCompile = sh => mottle(sh, 0.8, 0.8);
  }
  _extras() { this._wild(); this._rings(); this._below(); }
  _shape(B, rough = 0.95) { const m = new THREE.Mesh(B.geometry(), this.bare || (this.bare = this._mat(this.low ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide })))); this.bare.onBeforeCompile = sh => mottle(sh, 0.5, 0.75); m.castShadow = m.receiveShadow = true; this.group.add(m); return m; }

  // The waterfall: two sheets of falling water, one behind the other, from the notch in the rim to the pool, and the stream that feeds it.
  _falls() {
    const w = this.w, L = this.P.level, c = document.createElement("canvas"); c.width = 256; c.height = 512; const x = c.getContext("2d"), q = rnd(5);
    for (let i = 0; i < 900; i++) { const a = q() * 256, b = q() * 512, l = 50 + q() * 190, k = 205 + q() * 50 | 0; x.strokeStyle = `rgba(${k - 18},${k - 4},${k},${0.1 + q() * 0.3})`; x.lineWidth = 0.8 + q() * 3.4; for (const o of [0, -512]) { x.beginPath(); x.moveTo(a, b + o); x.lineTo(a + (q() - 0.5) * 7, b + o + l); x.stroke(); } }
    const t = this.sheet = this._tex(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    let lip = -288; while (lip > -345 && w.height(0, lip) < L + 36) lip -= 0.5; const top = Math.max(L + 38, w.height(0, lip - 2) + 0.8), N = 26, W = 10; this.lip = [0, top, lip]; this.foot = [0, L, lip + 6.5];
    const sheet = (wide, out, rep, op) => {
      const pos = [], uv = [], idx = [];
      for (let j = 0; j <= N; j++) { const s = j / N, flat = j < 5, y = flat ? top : top - (top - L + 0.6) * Math.pow((s - 4 / N) / (1 - 4 / N), 1.15), z = flat ? lip - 26 + j * 6.6 : lip + 0.9 + out + 4.6 * Math.sqrt((s - 4 / N) / (1 - 4 / N));
        for (let i = 0; i <= W; i++) { const u = i / W * 2 - 1, e = wide * (1 + 0.18 * s) * u; pos.push(e, y - (flat ? 0.5 * u * u : 0), z - 1.6 * u * u * (flat ? 0 : 1) + (flat ? 0 : 0.35 * Math.sin(u * 9 + out * 3))); uv.push(i / W * rep, -s * (flat ? 3.2 : 3.2)); if (i && j) { const p = j * (W + 1) + i; idx.push(p - W - 2, p - 1, p - W - 1, p - W - 1, p - 1, p); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this._mat(new THREE.MeshLambertMaterial({ map: t, color: "#e9f6f6", transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, emissive: "#9fc0c4", emissiveIntensity: 0.22 }))); m.renderOrder = 3; this.group.add(m); return m;
    };
    sheet(6.2, -0.5, 1.4, 1); sheet(5.2, 0.5, 1, 0.9);
    // the foam where it lands
    const f = this.foam = new THREE.Mesh(new THREE.RingGeometry(0.2, 11, 30, 3).rotateX(-Math.PI / 2), this._mat(new THREE.MeshLambertMaterial({ map: t, color: "#f2fbfa", transparent: true, opacity: 0.55, depthWrite: false }))); f.position.set(0, L + 0.06, this.foot[2] + 1); f.scale.z = 0.62; f.renderOrder = 4; this.group.add(f);
  }
  // What is left of something 30 m long: the spine half sunk in the ground, ribs to walk under, a skull as long as a rig.
  _bones() {
    const w = this.w, P = this.P.bones, B = new Body(), old = C("#a89a78"), dark = C("#6a5d45"), col = (k, u) => old.clone().lerp(dark, clamp(0.35 - u * 0.4, 0, 0.8)), hd = 0.5, c = Math.cos(hd), s = Math.sin(hd);
    const at = (u, v, h) => { const x = P.x + u * c - v * s, z = P.z + u * s + v * c; return [x, w.height(P.x + u * c, P.z + u * s) + h, z]; }, tube = (pts, sides = 7) => B.tube(pts.map(q => [...at(q[0], q[1], q[2]), q[3], q[4] || q[3]]), sides, col);
    for (let i = 0; i < 34; i++) { const u = -19 + i * 1.02, h = i < 20 ? 3.9 * Math.sin(Math.min(1, (i + 2) / 11) * 1.57) : 3.9 - (i - 20) * 0.28, r = i < 20 ? 0.42 * Math.min(1, (i + 3) / 11) : 0.4 - (i - 20) * 0.012; tube([[u, 0, h, r * 0.8], [u + 0.32, 0, h, r], [u + 0.66, 0, h, r * 0.8]]); tube([[u + 0.3, 0, h, r * 0.4, r * 0.25], [u + 0.55, 0, h + r * 2.3, r * 0.2, r * 0.12]], 5); }
    for (let i = 0; i < 11; i++) for (const e of [-1, 1]) { if (i === 3 && e > 0 || i === 8 && e < 0) continue; const u = -7.6 + i * 1.3, k = Math.sin((i + 1.6) / 13 * Math.PI), a = []; for (let j = 0; j <= 9; j++) { const q = j / 9 * 2.5; a.push([u + j * 0.06, e * (0.2 + Math.sin(q) * 2.9 * k), 3.75 + 0.5 * Math.sin(q * 1.2) - (1 - Math.cos(q)) * 2.25, 0.17 - j * 0.008]); } tube(a, 6); if (i % 2 === 0) { const f = a[7], W = at(f[0], f[1], 0); this.solid.push([W[0], W[2], 0.35]); } }
    { const u = 16.8, K = [[u, 0, 0.55, 0.5, 0.45], [u + 0.9, 0, 0.75, 0.75, 0.62], [u + 1.9, 0, 0.72, 0.62, 0.52], [u + 2.9, 0, 0.55, 0.5, 0.34], [u + 3.6, 0, 0.45, 0.3, 0.2]]; tube(K, 9); for (const e of [-1, 1]) { const q = at(u + 1.3, e * 0.62, 0.98); B.tube([[q[0], q[1], q[2], 0.2, 0.2], [q[0] + 0.02, q[1] + 0.05, q[2] + 0.02, 0.02, 0.02]], 7, () => C("#241e16")); } const W = at(u + 1.6, 0, 0); this.solid.push([W[0], W[2], 1.7]); }
    for (const [u, v, l, a] of [[-4, 6, 3.4, 0.5], [3, -6.5, 2.9, 2.1], [8.5, 5.4, 2.5, -0.4], [-10, -5, 2.2, 1.2]]) { const q = (k, h) => [u + Math.cos(a) * l * k, v + Math.sin(a) * l * k, h]; tube([[...q(-0.5, 0.3), 0.42], [...q(-0.4, 0.3), 0.26], [...q(0, 0.28), 0.19], [...q(0.4, 0.3), 0.27], [...q(0.5, 0.3), 0.44]]); }
    this._shape(B);
  }
  // Eight nests: a ring of branches, and eggs.
  _nests() {
    const w = this.w, B = new Body(), q = rnd(88), bark = [C("#6b5238"), C("#7d6546"), C("#544130")], shell = ["#b8a982", "#8fa598", "#a88f6c", "#7f9ba2"].map(C); this.nests = this.P.nests.map(n => ({ x: n[0], z: n[1], r: n[2], at: n[3] }));
    this.nests.forEach((n, k) => {
      const y = w.height(n.x, n.z); for (let i = 0; i < 48; i++) { const a = i / 48 * TAU + q() * 0.2, r = n.r * (0.92 + q() * 0.2), l = n.r * (0.35 + q() * 0.25), h = y + 0.08 + (i % 3) * 0.13 * Math.min(1.6, n.r), t = a + Math.PI / 2 + (q() - 0.5) * 0.7, c = bark[i % 3], x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r, e = 0.036 * Math.min(1.8, n.r); B.tube([[x - Math.cos(t) * l, h, z - Math.sin(t) * l, e, e], [x + Math.cos(t) * l, h + (q() - 0.3) * 0.18, z + Math.sin(t) * l, e * 0.6, e * 0.6]], 5, () => c); }
      const s = 0.2 * Math.min(1.5, n.r), c = shell[k % 4]; for (let i = 0; i < 5; i++) { const a = i * 1.257 + k, r = n.r * 0.36, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; B.tube([[x, y - 0.05, z, s * 0.3, s * 0.3], [x, y + s * 0.3, z, s * 0.85, s * 0.85], [x, y + s * 0.9, z, s, s], [x, y + s * 1.7, z, s * 0.72, s * 0.72], [x, y + s * 2.15, z, s * 0.2, s * 0.2]], 8, (u, v) => c); }
    });
    this._shape(B);
  }
  // Termite mounds and dead trees, each of them good for one hit by something heavy or quick enough.
  _smashables() {
    const w = this.w, q = rnd(31), M = new Body(), T = new Body(), red = C("#a4653e"), deep = C("#6d3f27"), grey = C("#8d8271"), gd = C("#5e564a"); for (const [x, z, h, r] of [[0, 0, 2.5, 0.75], [0.55, 0.25, 1.6, 0.5], [-0.45, 0.4, 1.3, 0.45], [0.1, -0.6, 1.15, 0.42]]) M.tube(Array.from({ length: 7 }, (_, i) => { const k = i / 6; return [x + (q() - 0.5) * 0.14, h * k - 0.15, z + (q() - 0.5) * 0.14, r * (1 - 0.82 * k) * (0.9 + q() * 0.25), r * (1 - 0.82 * k) * (0.9 + q() * 0.25)]; }), 8, (k, u) => deep.clone().lerp(red, 0.35 + 0.65 * k));
    T.tube([[0, -0.3, 0, 0.36, 0.36], [0.03, 0.7, 0, 0.23, 0.23], [0.12, 2.2, 0.06, 0.18, 0.18], [0.05, 3.6, 0.2, 0.13, 0.13], [0.22, 4.7, 0.24, 0.03, 0.03]], 8, k => gd.clone().lerp(grey, 0.4 + k * 0.6)); for (const [y, a, l] of [[2.1, 0.4, 1.5], [2.7, 2.6, 1.7], [3.3, 4.4, 1.2], [3.7, 1.5, 0.9]]) T.tube([[0.1, y, 0.06, 0.09, 0.09], [0.1 + Math.cos(a) * l * 0.55, y + l * 0.3, 0.06 + Math.sin(a) * l * 0.55, 0.06, 0.06], [0.1 + Math.cos(a) * l, y + l * 0.85, 0.06 + Math.sin(a) * l, 0.015, 0.015]], 5, () => grey);
    const all = this.things = this.P.smash.map((s, i) => ({ i, x: s[0], z: s[1], kind: s[2], size: s[3], y: w.height(s[0], s[1]), yaw: q() * TAU, up: true, back: 0, solid: [s[0], s[1], (s[2] ? 0.35 : 0.8) * s[3]] })), o = new THREE.Object3D(), mat = this._mat(this.low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    mat.onBeforeCompile = sh => mottle(sh, 0.45, 0.8);
    this.standing = [M, T].map((B, k) => { const list = all.filter(t => t.kind === k), im = new THREE.InstancedMesh(B.geometry(), mat, list.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; list.forEach((t, j) => { t.im = im; t.j = j; }); this.group.add(im); return im; });
    this._stand1 = t => { o.position.set(t.x, t.up ? t.y : -9999, t.z); o.rotation.y = t.yaw; o.scale.setScalar(t.size); o.updateMatrix(); t.im.setMatrixAt(t.j, o.matrix); t.im.instanceMatrix.needsUpdate = true; if (t.up) { if (!this.solid.includes(t.solid)) this.solid.push(t.solid); } else { const k = this.solid.indexOf(t.solid); if (k >= 0) this.solid.splice(k, 1); } };
    all.forEach(this._stand1);
    this._pool(red);
  }
  // the pieces that fly off
  _pool(red) {
    const o = new THREE.Object3D(); this.bits = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.22, 0), this._mat(new THREE.MeshLambertMaterial({ color: "#ffffff" })), this.low ? 30 : 60); this.bits.frustumCulled = false; this.bits.castShadow = true; this.bitN = 0; this.bit = Array.from({ length: this.bits.count }, () => ({ t: 0 })); this.bo = o; o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < this.bits.count; i++) { this.bits.setMatrixAt(i, o.matrix); this.bits.setColorAt(i, red); } this.group.add(this.bits);
  }
  _break(t, vx, vz, mine) {
    const g = this.g, P = g.parts, c = t.col ? t.col : t.kind ? [0.5, 0.46, 0.4] : [0.55, 0.33, 0.2], d = Math.hypot(t.x - g.veh.p[0], t.z - g.veh.p[2]), near = 1 / (1 + d / 20); t.up = false; t.back = 45; this._stand1(t);
    const col = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); for (let i = 0; i < (this.low ? 7 : 13); i++) { const k = this.bitN = (this.bitN + 1) % this.bit.length, h = 0.3 + R() * (t.kind ? 3.4 : 2) * t.size; Object.assign(this.bit[k], { t: 2.6, x: t.x + (R() - 0.5) * 0.8, y: t.y + h, z: t.z + (R() - 0.5) * 0.8, vx: vx * (0.3 + R() * 0.7) + (R() - 0.5) * 5, vy: 1.5 + R() * 4.5, vz: vz * (0.3 + R() * 0.7) + (R() - 0.5) * 5, s: (0.5 + R() * 1.1) * t.size, l: t.kind ? 2.6 : 1, a: R() * 6, w: 3 + R() * 8 }); this.bits.setColorAt(k, col); }
    this.bits.instanceColor.needsUpdate = true; for (let i = 0; i < 12; i++) P.emit(t.x + (R() - 0.5), t.y + R() * 2, t.z + (R() - 0.5), vx * 0.3 + (R() - 0.5) * 2, 0.6 + R() * 1.6, vz * 0.3 + (R() - 0.5) * 2, c[0], c[1], c[2], 0.5, 0.5 + R() * 0.5, 1 + R() * 0.8, 0.4, 1.6);
    g.sound.thump(6 * near); if (g.sound.knock) g.sound.knock(near); if (mine && g.feel) g.feel.tap(0.6, true);
    const r = this.run; if (mine && r && r.R.smash && t.i < r.R.gates.length && !r.got.has(t.i)) { r.got.add(t.i); this._next(); }
  }
  _pieces(dt) {
    const o = this.bo; let any = false; this.bit.forEach((b, i) => { if (b.t <= 0) return; any = true; b.t -= dt; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; const gy = this.w.height(b.x, b.z) + 0.1; if (b.y < gy) { b.y = gy; b.vy = Math.abs(b.vy) * 0.3; b.vx *= 0.55; b.vz *= 0.55; b.w *= 0.5; } o.position.set(b.x, b.y, b.z); o.rotation.set(b.a, b.a * 0.7, 0); const s = b.s * clamp(b.t * 2, 0, 1); o.scale.set(s, s, s * b.l); o.updateMatrix(); this.bits.setMatrixAt(i, o.matrix); });
    o.rotation.set(0, 0, 0); if (any) this.bits.instanceMatrix.needsUpdate = true;
  }
  // Is something knocked down? By whoever runs into it hard enough, or by a bite, a tail, a stamp or a claw that reaches it.
  _smash(dt) {
    const v = this.g.veh, all = [v, ...this._others()];
    for (const t of this.things) {
      if (!t.up) { if ((t.back -= dt) <= 0 && all.every(o => Math.hypot(o.p[0] - t.x, o.p[2] - t.z) > 25) && !(this.run && this.run.R.smash && t.i < this.run.R.gates.length)) { t.up = true; this._stand1(t); } continue; }
      for (const o of all) { const dx = t.x - o.p[0], dz = t.z - o.p[2], d = Math.hypot(dx, dz); const T = o.tool && o.tool.kind === "beast" ? o.tool : null, far = T && T.act && T.act.reach && T.t > T.act.hit[0] * T.act.T + d / 62 && T.struck !== T.act && T.act.reach + 0.5; if (!T || !T.act) { if (T) T.struck = null; } if (d > (far || 9)) continue; const B = T && T.B, reach = o.rig.w * 0.55 + o.L * 0.5 + 0.9 * t.size, toward = (o.v[0] * dx + o.v[2] * dz) / (d || 1), heavy = toward * Math.sqrt(o.rig.mass / 1000);
        const hit = d < reach + 0.35 && heavy > 3.4 || T && T.act && !T.act.dull && T.t > T.act.hit[0] * T.act.T && d < (B.tailAt && T.act.id === "tail" ? B.tailAt.r : T.act.r ? T.act.r * 0.6 : Math.abs(B.mouth.neck) + B.mouth.out) + 0.5 * t.size && (T.act.id === "tail" || T.act.id === "stomp" || toward > -1 && (-o.m[6] * dx - o.m[8] * dz) > 0);
        const shot = !hit && far && (-o.m[6] * dx - o.m[8] * dz) > d * 0.93; if (shot) T.struck = T.act;      // (a rider's stars or rope, at whatever is ahead: one a throw)
        if (hit || shot) { this._break(t, o.v[0] + dx / (d || 1) * 2, o.v[2] + dz / (d || 1) * 2, o === v); break; } }
    }
  }

  // ---------------------------------------------------------------- steam
  _vents() { const V = this.P.vents, q = rnd(17), w = this.w, K = new Kit(); this.vents = [[V.x, V.z, 1]]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + q(), r = V.r * (0.4 + q() * 0.45); this.vents.push([V.x + Math.cos(a) * r, V.z + Math.sin(a) * r, 0.3 + q() * 0.3]); }
    for (const [x, z, k] of this.vents) { const y = w.height(x, z), n = k === 1 ? 14 : 8; for (let i = 0; i < n; i++) { const a = i / n * TAU, r = k === 1 ? 1.5 : 0.6; K.add(new THREE.DodecahedronGeometry(r * 0.34, 0).scale(1, 0.55, 1), x + Math.cos(a) * r, y + 0.06, z + Math.sin(a) * r, i % 3 ? "#b9ad96" : "#d9cfa4", a); } K.cyl(k === 1 ? 1.35 : 0.5, k === 1 ? 1.35 : 0.5, 0.04, x, y + 0.03, z, "#1d2a2c", 14); }
    this.group.add(K.mesh(this.matKit)); }
  _steam(dt) {
    const g = this.g, v = g.veh, P = g.parts, c = g.camera.position, V = this.P.vents, d = Math.hypot(c.x - V.x, c.z - V.z), was = this.gey || 0, t = this.gey = this.t % ERUPTS, on = t > ERUPTS - LASTS, k = on ? Math.sin((t - ERUPTS + LASTS) / LASTS * Math.PI) : 0;
    if (on && was <= ERUPTS - LASTS && d < 160) g.sound.thump(5 / (1 + d / 30));
    if (d < 190) { const thin = this.low ? 0.4 : 1; for (const [x, z, s] of this.vents) if (R() < dt * (s === 1 ? 5 : 3.5) * thin * (still ? 0.3 : 1)) P.emit(x + (R() - 0.5) * 0.5, this.w.height(x, z) + 0.2, z + (R() - 0.5) * 0.5, (R() - 0.5) * 0.5 + 0.35, 1.1 + R() * 1.1, (R() - 0.5) * 0.5, 0.92, 0.94, 0.95, 0.3, 0.4 + R() * 0.5, 3 + R() * 2, -0.25, 1.2);
      if (on) { const y = this.w.height(V.x, V.z); for (let n = dt * 90 * k * thin; n > R(); n--) P.emit(V.x + (R() - 0.5) * 1.2, y + 0.3, V.z + (R() - 0.5) * 1.2, (R() - 0.5) * 2.4, (9 + R() * 8) * k, (R() - 0.5) * 2.4, 0.9, 0.95, 0.97, 0.55, 0.35 + R() * 0.6, 1.6 + R(), 7, 1.1); } }
    if (on && k > 0.3 && Math.hypot(v.p[0] - V.x, v.p[2] - V.z) < 2.2 && !this.thrown) { this.thrown = true; v.v[1] += Math.min(11, 7 + 2600 / v.rig.mass); g.hud.news("Up you go.", 2.5); this._goal("geyser"); } if (!on) this.thrown = false;
    this._mist(dt);
  }
  // the mist under the falls, and the water going down them
  _mist(dt) {
    const P = this.g.parts, c = this.g.camera.position, f = this.foot; if (Math.hypot(c.x - f[0], c.z - f[2]) < 170 && R() < dt * (this.low ? 7 : 20)) P.emit(f[0] + (R() - 0.5) * 12, f[1] + 0.3, f[2] + (R() - 0.2) * 5, (R() - 0.5) * 1.6, 1 + R() * 2.2, 0.6 + R() * 1.6, 0.9, 0.95, 0.96, 0.34, 0.8 + R() * 1.1, 2 + R() * 1.6, 0.4, 1.4);
    if (!still) { this.sheet.offset.y = (this.sheet.offset.y + dt * 0.55) % 1; this.foam.rotation.y += dt * 0.05; }
  }

  // ---------------------------------------------------------------- what lives here
  _wild() {
    this.herds = []; const low = this.low, add = (k, n, sh) => { const h = new Herd(k, n, low, sh && this.g.settings.quality !== "low"); this.group.add(h.mesh); this.herds.push(h); return h; }, q = rnd(404), w = this.w, L = this.P.level;
    this.herd = add("runner", RUNNERS, true); this.run1 = Array.from({ length: RUNNERS }, (_, i) => { const a = i * 2.4, r = 6 + Math.sqrt(i) * 7; return { x: 150 + Math.cos(a) * r, z: -48 + Math.sin(a) * r, hd: q() * TAU, v: 0, ph: q() * 6, size: 1.25 + q() * 0.4, head: 1, mood: q() * 6, wind: WIND, fear: 0, gone: 0 }; });
    this.big = add("giant", GIANTS, true); this.giants = [[0.95, 1], [1.13, 0.86], [1.2, 0.42]].map(([a, size]) => ({ a, size, ph: q() * 6, head: 0, want: 0, t: 4 + q() * 8, s: [[0, 0, 0], [0, 0, 0]] })); for (const b of this.giants) this.solid.push(...b.s);
    this.sky = add("ptero", FLYERS, true); this.flyers = Array.from({ length: FLYERS }, (_, i) => ({ a: q() * TAU, r: 70 + i * 34, h: L + 46 + q() * 34, v: (9 + q() * 4) * (i % 2 ? 1 : -1), ph: q() * 6, cx: (q() - 0.5) * 60, cz: (q() - 0.5) * 60 }));
    this.flock = add("bird", BIRDS, false); const I = this.P.isle; this.birds = Array.from({ length: BIRDS }, () => { const a = q() * TAU, r = Math.sqrt(q()) * 0.7; return { x: I.x + Math.cos(a) * r * I.rx * 0.7, z: I.z + Math.sin(a) * r * I.rz * 0.6, hd: q() * TAU, ph: q() * 6, k: q() }; }); this.up = 0;
    this.shoal = add("fish", FISH, false); const G = this.P.lagoon; this.fish = Array.from({ length: FISH }, (_, i) => { const s = i % 3, c = [[G.x - 62, G.z + 4], [G.x + 6, G.z - 40], [G.x - 4, G.z + 40]][s]; return { s, hx: c[0], hz: c[1], x: c[0] + (q() - 0.5) * 9, z: c[1] + (q() - 0.5) * 9, hd: q() * TAU, v: 1, ph: q() * 6, size: 0.9 + q() * 0.9, d: 0.5 + q() * 1.1, gone: 0 }; });
    this.puff = new THREE.Color();
  }
  // Who is about, how loud they are, and where their mouths are.
  _about() {
    const v = this.g.veh; return [v, ...this._others(), ...(this.g.convoy && !this.g.convoy.remote && this.g.convoy.veh ? [this.g.convoy.veh] : [])].map(o => { const T = o.tool && o.tool.kind === "beast" ? o.tool : null, sp = Math.hypot(o.v[0], o.v[2]), loud = sp < 2.3 ? 9 : sp < 4.5 ? 20 : 33, M = T && T._mouth(); return { o, T, sp, loud: T && T.act && T.act.id === "roar" ? 90 : o.rig.beast ? loud : loud * 0.8, size: T ? T.B.size || 1 : 1, mouth: M && T.spot(M[0], M[1]) }; });
  }
  _catches(c, x, z, more = 0) { if (!c.mouth || c.o !== this.g.veh) return false; const k = 0.9 + c.size * 1.1 + (c.T.act && !c.T.act.dull ? 0.9 : 0) + more; return Math.hypot(c.mouth[0] - x, c.mouth[2] - z) < k || Math.hypot(c.o.p[0] - x, c.o.p[2] - z) < 0.4 + c.size * 1.3; }
  _tally(list, n, what, key, goal) {
    const g = this.g, t = this.t; list.push(t); while (list.length && t - list[0] > 60) list.shift(); g.sound.click(); if (list.length > (this.bests[key] || 0) && list.length > 1) { this.bests[key] = list.length; const sv = g.app.save; if (sv) { (sv.playBest = sv.playBest || {})[g.rig.id] = this.bests; if (g.app.persist) g.app.persist(); } }
    g.hud.flash(list.length > 1 ? list.length + " in a minute" : what, list.length > 1 ? "Your best is " + this.bests[key] : "Catch another: the minute is running"); if (list.length >= n) this._goal(goal);
  }
  _runners(dt, who) {
    const g = this.g, w = this.w, H = this.herd, home = [150, -46], L = this.P.level; let mx = 0, mz = 0, n = 0; for (const r of this.run1) if (!r.gone) { mx += r.x; mz += r.z; n++; } mx /= n || 1; mz /= n || 1;
    this.run1.forEach((r, i) => {
      if (r.gone) { if ((r.gone -= dt) > 0) return; r.gone = 0; for (let k = 0; k < 20; k++) { const a = R() * TAU, d = 60 + R() * 26; r.x = home[0] - 10 + Math.cos(a) * d; r.z = home[1] + Math.sin(a) * d; if (Math.hypot(r.x - g.veh.p[0], r.z - g.veh.p[2]) > 45 && w.waterDepth(r.x, r.z, w.height(r.x, r.z)) < 0.1 && Math.hypot(r.x, r.z) < 262) break; } r.wind = WIND; r.v = 2; }
      // what it is afraid of: the nearest thing it has noticed
      let fx = 0, fz = 0, fear = 0; for (const c of who) { const dx = r.x - c.o.p[0], dz = r.z - c.o.p[2], d = Math.hypot(dx, dz) || 1, far = r.fear > 0 ? Math.max(c.loud, 26) : c.loud; if (d < far) { const k = (1 - d / far) + 0.15; fx += dx / d * k; fz += dz / d * k; fear = Math.max(fear, k); } if (this._catches(c, r.x, r.z)) { this._catch(r, i); return; } }
      if (r.gone) return; if (fear) r.fear = 2.2; else r.fear = Math.max(0, r.fear - dt);
      let want, go; if (r.fear > 0) { if (fear) { want = Math.atan2(fx, -fz); r.to = want; } else want = r.to; r.mood -= dt; if (r.mood <= 0) { r.mood = 0.7 + R() * 1.3; r.juke = (R() - 0.5) * 1.5; } want += r.juke || 0; r.wind = Math.max(0, r.wind - dt); go = TIRED + (FRESH - TIRED) * Math.min(1, r.wind / 2); }
      else { r.wind = Math.min(WIND, r.wind + dt * 0.5); r.mood -= dt; if (r.mood <= 0) { r.mood = 3 + R() * 7; r.walk = R() < 0.45; r.to = Math.atan2(home[0] + (R() - 0.5) * 90 - r.x, -(home[1] + (R() - 0.5) * 80 - r.z)); } want = r.to; go = r.walk ? 1.3 : 0; if (Math.hypot(r.x - home[0], r.z - home[1]) > 85) { r.walk = true; go = 3; want = Math.atan2(home[0] - r.x, -(home[1] - r.z)); } }
      // not into the water, the walls, the trees' dark or each other
      if (go > 0.5) { const look = 3 + r.v * 0.7, y = w.height(r.x, r.z), bad = a => { const x = r.x + Math.sin(a) * look, z = r.z - Math.cos(a) * look, h = w.height(x, z); return Math.abs(h - y) > 1.2 + look * 0.28 || h < L - 0.35 || Math.hypot(x, z) > 268 || this.solid.some(s => Math.abs(s[0] - x) < 3 && Math.hypot(s[0] - x, s[1] - z) < s[2] + 0.9); }; if (bad(want)) for (const e of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.7]) if (!bad(want + e)) { want += e; if (r.fear > 0) r.to = want; break; } }
      for (let j = 0; j < RUNNERS; j++) { const q = this.run1[j]; if (j === i || q.gone) continue; const dx = r.x - q.x, dz = r.z - q.z, d = dx * dx + dz * dz; if (d < 9 && d > 0.001) { const k = (3 - Math.sqrt(d)) * dt * 1.4; r.x += dx * k; r.z += dz * k; } }
      const turn = clamp(wrap(want - r.hd), -1, 1) * (r.fear > 0 ? 4.4 : 1.6) * dt; if (go > 0.3) r.hd += turn; r.v += clamp(go - r.v, -12 * dt, (r.fear > 0 ? 15 : 3) * dt); r.x += Math.sin(r.hd) * r.v * dt; r.z -= Math.cos(r.hd) * r.v * dt;
      r.head += ((r.fear > 0 || r.v > 0.6 ? (r.v > 5 ? 0.16 : 0) : Math.sin(this.t * 0.35 + i * 1.7) > -0.3 ? 1 : 0) - r.head) * Math.min(1, dt * 3); r.ph += r.v * dt * (r.v > 4 ? 2.1 : 3.1) / r.size; const y = w.height(r.x, r.z), up = Math.max(0, r.v - 5) * 0.012;
      H.set(i, r.x, y + Math.abs(Math.sin(r.ph)) * up, r.z, r.hd, r.size, r.ph, clamp(r.v * 0.13, 0, 0.92), r.head, 0, clamp(-turn * 4, -0.2, 0.2));
    }); H.send();
  }
  _catch(r, i) {
    const g = this.g, P = g.parts, y = this.w.height(r.x, r.z); for (let k = 0; k < 22; k++) { const t = k % 3 === 0; P.emit(r.x + (R() - 0.5) * 0.9, y + 0.8 + R(), r.z + (R() - 0.5) * 0.9, (R() - 0.5) * 3.4, 1 + R() * 2.6, (R() - 0.5) * 3.4, t ? 0.2 : 0.62, t ? 0.42 : 0.52, t ? 0.43 : 0.36, 0.9, 0.1 + R() * 0.12, 1.6 + R() * 1.4, 1.2, 0.1); }
    this.herd.hide(i); r.gone = GONE; for (const q of this.run1) if (!q.gone && Math.hypot(q.x - r.x, q.z - r.z) < 50) { q.fear = 3; q.to = Math.atan2(q.x - r.x, -(q.z - r.z)); } this.total++; this._goal("catch"); this._tally(this.caught, 5, "Caught one", "hab-runners", "five");
  }
  _fishes(dt, who) {
    const w = this.w, L = this.P.level, c = this.g.camera.position, G = this.P.lagoon; if (Math.hypot(c.x - G.x, c.z - G.z) > 230) return; const H = this.shoal, heart = [0, 1, 2].map(s => { const a = this.t * 0.09 + s * 2; return [Math.cos(a) * 13, Math.sin(a) * 9]; });
    this.fish.forEach((f, i) => { if (f.gone) { if ((f.gone -= dt) > 0) return; f.gone = 0; f.x = f.hx; f.z = f.hz; }
      let want = Math.atan2(f.hx + heart[f.s][0] - f.x, -(f.hz + heart[f.s][1] - f.z)) + Math.sin(this.t * 0.7 + i) * 0.7, go = 1.1;
      for (const q of who) { const dx = f.x - q.o.p[0], dz = f.z - q.o.p[2], d = Math.hypot(dx, dz), deep = w.waterDepth(q.o.p[0], q.o.p[2], w.height(q.o.p[0], q.o.p[2])); if (deep < 0.3) continue; if (d < 7) { want = Math.atan2(dx, -dz) + Math.sin(i * 7 + this.t * 2) * 0.5; go = 3.6; } if (this._catches(q, f.x, f.z, 0.2)) { f.gone = 14; H.hide(i); for (let k = 0; k < 14; k++) this.g.parts.emit(f.x, L + 0.1, f.z, (R() - 0.5) * 3, 2 + R() * 3, (R() - 0.5) * 3, 0.85, 0.93, 0.95, 0.7, 0.16 + R() * 0.15, 0.9, 9, 0.3); this._tally(this.fished, 3, "Caught a fish", "hab-fish", "fish"); return; } }
      f.hd += clamp(wrap(want - f.hd), -1, 1) * 3.2 * dt; f.v += (go - f.v) * Math.min(1, dt * 4); const nx = f.x + Math.sin(f.hd) * f.v * dt, nz = f.z - Math.cos(f.hd) * f.v * dt, deep = L - w.height(nx, nz); if (deep > 1) { f.x = nx; f.z = nz; } else f.hd += dt * 5; f.ph += dt * (5 + f.v * 4); H.set(i, f.x, L - Math.min(f.d, Math.max(0.35, deep - 0.5)), f.z, f.hd, f.size, f.ph, 1, 0);
    }); H.send();
  }
  // Round the worn path, one step every two seconds and a bit. Nothing worries them.
  _giants(dt) {
    const w = this.w, n = w.px.length; this.giants.forEach((b, i) => {
      const sp = 1.15; if (!b.s0) b.s0 = b.a / TAU * n * 2; b.s0 = (b.s0 + sp * dt) % (n * 2); const at = s => { const k = ((s / 2) % n + n) % n, a = Math.floor(k), c = (a + 1) % n, f = k - a; return [w.px[a] + (w.px[c] - w.px[a]) * f, w.pz[a] + (w.pz[c] - w.pz[a]) * f]; }, z = b.size, A = at(b.s0 + 2.2 * z), B = at(b.s0 - 2.2 * z), x = (A[0] + B[0]) / 2, q = (A[1] + B[1]) / 2, ya = w.height(A[0], A[1]), yb = w.height(B[0], B[1]), hd = Math.atan2(A[0] - B[0], -(A[1] - B[1]));
      if ((b.t -= dt) <= 0) { b.t = 7 + R() * 10; b.want = b.want > 0.3 ? -0.12 : R() < 0.6 ? 0.9 : 0.25; } if (this.roarT > 0) b.want = -0.25; b.head += clamp(b.want - b.head, -0.16 * dt, 0.16 * dt); b.ph += sp * dt * 1.25 / z; b.p = [x, q]; b.hd = hd;
      b.s[0][0] = A[0]; b.s[0][1] = A[1]; b.s[1][0] = B[0]; b.s[1][1] = B[1]; const small = this.g.rig.roof && this.g.rig.roof < 2.3 * z; for (const s of b.s) s[2] = small ? -9 : 1.5 * z;      // (the small ones walk between its legs)
      this.big.set(i, x, (ya + yb) / 2 - 0.05, q, hd, z, b.ph, 0.34, b.head, Math.atan2(ya - yb, 4.4 * z));
      const v = this.g.veh, d = Math.hypot(v.p[0] - x, v.p[2] - q); if (small && z > 0.8 && d < 1.3) this._goal("under"); if (d < 45) { const k = Math.floor(b.ph / Math.PI); if (k !== b.step) { b.step = k; this.g.sound.step(0.9 * z / (1 + d / 9)); } }
    }); this.big.send();
  }
  _fliers(dt, who) {
    for (let i = 0; i < FLYERS; i++) { const f = this.flyers[i]; f.a += f.v / f.r * dt; f.ph += dt * 3.4; const beat = clamp(Math.sin(this.t * 0.4 + i * 2) * 1.6 - 0.5, 0, 1), s = Math.sign(f.v), x = f.cx + Math.cos(f.a) * f.r, z = f.cz + Math.sin(f.a) * f.r; this.sky.set(i, x, f.h + Math.sin(this.t * 0.2 + i) * 5, z, f.a + (s > 0 ? Math.PI : 0), 1.15, f.ph, 0.08 + 0.55 * beat, 0, 0.03, -s * 0.28); } this.sky.send();
    const I = this.P.isle; if (this.up <= 0 && (this.roarT > 0 || who.some(c => Math.hypot(c.o.p[0] - I.x, c.o.p[2] - I.z) < I.rx + 7))) { this.up = 26; this.g.sound && this.up; } if (this.up > 0 && !(this.up < 6 && who.some(c => Math.hypot(c.o.p[0] - I.x, c.o.p[2] - I.z) < I.rx + 12))) this.up -= dt;
    const k = this.up <= 0 ? 0 : Math.min(1, (26 - this.up) / 3, this.up / 5), e = k * k * (3 - 2 * k); this.birds.forEach((b, i) => { b.ph += dt * (k > 0 ? 15 : 0); const a = this.t * (0.42 + b.k * 0.1) + i * 0.33, r = 24 + b.k * 20, ax = I.x + Math.cos(a) * r, az = I.z + Math.sin(a) * r, x = b.x + (ax - b.x) * e, z = b.z + (az - b.z) * e, y0 = Math.max(this.P.level, this.w.height(b.x, b.z)) + 0.2; this.flock.set(i, x, y0 + (9 + b.k * 9) * e, z, k > 0.05 ? a + Math.PI : b.hd, 0.24, b.ph, k > 0 ? 1.1 : 0, 0, 0, k > 0.5 ? -0.3 : 0); if (k === 0) this.flock.gait.setXYZ(i, -Math.PI / 2, 0.45, 0); }); this.flock.send();
  }

  // ---------------------------------------------------------------- under the surface
  // The view goes under with the hippo: the water closes in (the scene's own fog, so that everything drawn fades into it), the surface is seen from below.
  _below() {
    const g = this.g, top = new THREE.Mesh(g.water.meshes[0].geometry, this._mat(new THREE.MeshBasicMaterial({ color: "#4f9c9c", side: THREE.BackSide, transparent: true, opacity: 0.85 }))), dome = new THREE.Mesh(new THREE.SphereGeometry(140, 16, 10), this._mat(new THREE.MeshBasicMaterial({ color: "#1f6468", side: THREE.BackSide, fog: false }))); top.position.y = this.P.level; dome.renderOrder = -2; top.visible = dome.visible = false; this.group.add(top, dome); this.sea = { top, dome, on: false, was: null };
  }
  _dive(force) {
    const S = this.sea, g = this.g, c = g.camera.position, F = g.scene.fog, on = !force && c.y < this.P.level - 0.05 && this.w.waterDepth(c.x, c.z, this.w.height(c.x, c.z)) > 0; if (on) S.dome.position.copy(c); if (on === S.on) return; S.on = on; S.top.visible = S.dome.visible = on; if (g.water.meshes[0]) g.water.meshes[0].visible = !on;
    if (on) { S.was = [F.color.clone(), F.density]; const k = this.isNight ? 0.2 : 1; F.color.set("#1f6468").multiplyScalar(k); S.dome.material.color.copy(F.color); F.density = 0.042; } else { F.color.copy(S.was[0]); F.density = S.was[1]; }
  }

  // ---------------------------------------------------------------- runs against the clock
  _rings() {
    const t = new THREE.TorusGeometry(1, 0.045, 8, 40), mk = (op, c) => { const m = new THREE.Mesh(t, this._mat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, fog: false }))); m.visible = false; m.renderOrder = 5; this.group.add(m); return m; }; this.ring = [mk(0.95, "#ffb02e"), mk(0.4, "#ffe2a6")];
    const b = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 46, 12, 1, true).translate(0, 23, 0), this._mat(new THREE.MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }))); b.visible = false; b.renderOrder = 5; this.group.add(b);
  }
  _arm(id) { const Q = this.P.runs.find(r => r.id === id), s = this.spots.find(q => q.id === id); if (!Q) return; this.run = { R: Q, s, i: 0, t: 0, lost: 0, go: false, got: new Set() }; if (Q.smash) for (const t of this.things) if (t.i < Q.gates.length && !t.up) { t.up = true; this._stand1(t); } this._show(); }
  _gate(i) { const r = this.run, G = r.R.gates, q = G[i]; if (!q) return null; const gy = this.w.height(q[0], q[1]), L = this.P.level, y = r.R.under ? gy + 1.6 : r.R.top ? gy + 1.9 : gy < L ? L + 0.5 : gy + 2, a = G[i - 1] || [r.s.x, r.s.z]; return [q[0], y, q[1], Math.atan2(q[0] - a[0], q[1] - a[1])]; }
  _next() {
    const r = this.run, n = r.R.gates.length; r.lost = 0; if (r.R.smash) r.i = r.got.size; else r.i++; this.g.sound.click(); if (r.i < n) return this._show();
    const id = r.R.id, key = "hab-" + id, t = r.t; this.run = null; this.off = id; this._show(); this._rec(key, t, true, r.R.name + " " + lapTime(t), lapTime(Math.min(t, this.bests[key] || t))); if (t < (this.P.runs.find(q => q.id === id).quick || TIMES[id])) this._goal(id);
  }
  _show() {
    const r = this.run, [A, B] = this.ring; A.visible = B.visible = this.beam.visible = false; if (!r || r.R.hide) return;
    if (r.R.smash) { let best = null, bd = 1e9; r.R.gates.forEach((q, i) => { const d = Math.hypot(q[0] - this.g.veh.p[0], q[1] - this.g.veh.p[2]); if (!r.got.has(i) && d < bd) { bd = d; best = q; } }); if (best) { this.beam.visible = true; this.beam.position.set(best[0], this.w.height(best[0], best[1]) + 2.6, best[1]); } return; }
    const size = (r.R.r || 6) * 0.72; [A, B].forEach((m, k) => { const q = this._gate(r.i + k); if (!q) return; m.visible = true; m.position.set(q[0], q[1], q[2]); m.rotation.y = q[3]; m.scale.setScalar(r.R.top || r.R.under ? Math.min(size, 2.6) : size * 0.6); }); { const q = this._gate(r.i); if (q) { this.beam.visible = true; this.beam.position.set(q[0], q[1] + (r.R.under ? 3 : 2), q[2]); } }
  }
  _running(dt) {
    const g = this.g, v = g.veh, x = v.p[0], z = v.p[2]; let r = this.run;
    if (!r) { const s = this.spots.find(q => this.P.runs.some(k => k.id === q.id) && Math.hypot(q.x - x, q.z - z) < 4.5); if (!s) { const o = this.off && this.spots.find(q => q.id === this.off); if (!o || Math.hypot(o.x - x, o.z - z) > 12) this.off = null; } else if (this.off !== s.id) { this._arm(s.id); this.off = s.id; g.hud.flash(s.name, s.note); } return; }
    const from = Math.hypot(r.s.x - x, r.s.z - z); if (!r.go) { if (from > 5) { r.go = true; g.hud.news("Go!", 1.5); } else return; } r.t += dt; r.lost += dt;
    if (r.R.smash) { if ((r.look = (r.look || 0) - dt) < 0) { r.look = 0.25; this._show(); } }
    else { const q = r.R.gates[r.i], d = Math.hypot(q[0] - x, q[1] - z), low = v.p[1] - v.cgH, gy = this.w.height(q[0], q[1]); if (d < (r.R.r || 6) && (!r.R.under || v.p[1] < this.P.level - 0.6) && (!r.R.top || low > gy - 1.2)) { this._next(); return; } }
    if (r.lost > 45 || r.R.smash && from > 190) { this.run = null; this._show(); g.hud.news(r.R.name + " stopped. Go back to its sign to try again.", 4); }
  }

  // ---------------------------------------------------------------- the rest
  night(on, quiet) { this._dive(true); const sv = this.g.app.save, was = sv && sv.townNight; super.night(on, true); if (sv && was === undefined) delete sv.townNight; if (quiet) return; if (sv) { sv[this.nightKey] = !!on; if (this.g.app.persist) this.g.app.persist(); } this.g.hud.say(on ? this.dark || "Night in the basin." : "Day.", 3); }
  goTo(i) { const s = this.spots[i]; if (!s || this.g.done || this.g.busy > 0 || this.g._fight()) return; this.run = null; this._show(); this.off = null; super.goTo(i); if (this.P.runs.some(r => r.id === s.id)) { this._arm(s.id); this.off = s.id; } }
  _put(x, z, hd) { super._put(x, z, hd); this.thrown = false; }
  reset() {
    const g = this.g, v = g.veh, w = this.w; if (g.done || g.busy > 0) return; const deep = w.waterDepth(v.p[0], v.p[2], w.height(v.p[0], v.p[2])) > 0.8;
    if (this.run && this.run.go) { const id = this.run.R.id; this.goTo(this.spots.findIndex(s => s.id === id)); g.hud.say("Back at the start.", 2); } else if (deep && !v.rig.swims || Math.hypot(v.p[0], v.p[2]) > 300) { const c = this.spots[0]; this._put(c.x, c.z, c.hd); g.hud.say(deep ? "Pulled out of the water." : this.back || "Back in the basin.", 3); } else { this._put(v.p[0], v.p[2], v.heading()); g.hud.say("Set upright.", 2); }
    g.resets++; g.hud.sync();
  }
  update(dt) {
    const g = this.g, v = g.veh, hud = g.hud, x = v.p[0], z = v.p[2]; this.t += dt; if (!(dt > 0)) return; this._smash(dt); this._bump(); const who = this._about();
    if (who.some(c => c.T && c.T.act && c.T.act.id === "roar" && Math.hypot(c.o.p[0], c.o.p[2]) < 320)) { this.roarT = 2; const M = this.P.mesa, c = who[0]; if (c.T && c.T.act && c.T.act.id === "roar" && Math.hypot((x - M.x) / M.rx, (z - M.z) / M.rz) < 1 && v.p[1] > this.P.base + M.h - 2) this._goal("roar"); } else this.roarT = Math.max(0, this.roarT - dt);
    this._runners(dt, who); this._fishes(dt, who); this._giants(dt); this._fliers(dt, who); this._pieces(dt); this._steam(dt); this._running(dt); this._dive();
    // through the water to an animal that is down in it: where the line of sight to it meets the surface
    { const S = g.water.see.value, T = v.tracks, on = v.rig.beast && T && T.deep > v.rig.roof, c = g.camera.position, h = this.P.level; S.w += ((on ? 0.72 : 0) - S.w) * Math.min(1, dt * 4); if (S.w > 0.01) { const t = c.y > h && v.p[1] < h ? (c.y - h) / (c.y - v.p[1]) : 1; S.x = c.x + (x - c.x) * t; S.y = c.z + (z - c.z) * t; S.z = v.rig.wb / 2 + v.rig.fo + 3; } }
    this.nests.forEach((n, i) => { if (this.found.has(i) || Math.hypot(n.x - x, n.z - z) > n.r + 3.2) return; this.found.add(i); const sv = g.app.save; if (sv) { sv.habNests = [...this.found]; if (g.app.persist) g.app.persist(); } hud.flash("Nest " + this.found.size + " of 8", "Found " + n.at); g.sound.click(); if (this.found.size === 8) this._goal("nests"); });
    let near = null, nd = 46; for (const s of this.spots) { const d = Math.hypot(s.x - x, s.z - z); if (d < nd) { nd = d; near = s; } } const r = this.run, hot = [this.caught, this.fished].find(l => l.length && this.t - l[0] < 60), line = r ? "▶ " + r.R.name + " " + r.i + "/" + r.R.gates.length : near ? near.name : this.title; if (line !== this._line) { this._line = line; hud.stage.textContent = line; }
    const dl = r ? r.go ? lapTime(r.t).slice(0, -1) : this.bests["hab-" + r.R.id] ? "Best " + lapTime(this.bests["hab-" + r.R.id]) : "Clock waits for you" : hot ? hot.length + " caught · " + Math.ceil(60 - (this.t - hot[0])) + " s" : ""; if (hud.dist.textContent !== dl) hud.dist.textContent = dl;
    if (this.tip > 0 && (this.tip -= dt) <= 0) { const id = g.rig.id, own = { "t-rex": "Thunder Road", utahraptor: "The Leaps", hippo: "Sunken Road", crocodile: "River Run" }[id]; hud.tip(own ? "Lost Basin is yours. " + own + " was made for you, and there is a herd on the plains. Go to, top left, and the Map key set you down anywhere." : "The animals' home: runners on the plains, giants on the path, fish in the lagoon. Any rig can look round, but it takes one of the animals to catch anything.", 10); }
  }
  dispose() { this._dive(true); for (const h of this.herds) h.dispose(); if (this.g.water && this.g.water.see) this.g.water.see.value.w = 0; super.dispose(); }
}
