// A paved circuit: the road surface with its edge lines, kerbs in the corners, guard rails and the start line.
// The ground under it is already level across the road (tools/rig-hero/bake.py, `paved`); this is what is drawn on it.
// meta.paved: width (m), y (the road's height at each path point, cm), sections (named parts of the lap).
// A circuit through a town (Monaco) also has: rail (how far outside the road's edge its barriers stand; 3.3 m if not
// given), tunnel ([from, to] in metres along the lap), sea (the level of the water), pools (the map's swimming pools).
export const TUNNEL_H = 5.6;      // road to ceiling, m
import { madeLook, MADE } from "./made-high.js";
import { POCKET } from "./quality.js";
import * as THREE from "../vendor/three.module.min.js";
import { Street } from "./street.js";
import { Speedway } from "./speedway.js";
import { Airfield } from "./airfield.js";

function canvas(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

export class Track {
  constructor(scene, world, view) {
    this.high = view && view.full;
    this.world = world; const P = world.meta.paved, n0 = world.lapN, RO = P.rail ?? 3.3;
    // Keep the asphalt clear of the terrain mesh. Rig visuals share this offset on the road.
    world.trackLift = P.flush ? 0.04 : 0.07;      // (`flush`: the course is laid out on an airfield's own paving, which is the ground)
    // A public road over a mountain (`road`, the Transfăgărășan): a centre line, no kerbs and no start line, a barrier
    // only on the side the bake found a drop (`rails`: 1 left, 2 right at each path point), none drawn under cover.
    const RD = this.road = !!P.road, WALL = RD && !P.raceday, RM = P.rails || null, cover = new Uint8Array(n0 + 1);
    if (RD) for (const [a, b] of P.tunnel || []) for (let i = 0; i < n0; i++) if (world.ps[i] >= a && world.ps[i] <= b) cover[i] = 1;
    // a lap meets itself: the road, its kerbs and its rails carry on from the last point of the line to the first
    const lap = P.loop && Math.hypot(world.px[0] - world.px[n0 - 1], world.pz[0] - world.pz[n0 - 1]) < 30, n = lap ? n0 + 1 : n0;
    const ext = (a, last) => { if (!lap) return a; const o = new Float32Array(n); o.set(a.subarray(0, n0)); o[n0] = last; return o; };
    const px = ext(world.px, world.px[0]), pz = ext(world.pz, world.pz[0]), ps = ext(world.ps, world.ps[n0 - 1] + Math.hypot(world.px[0] - world.px[n0 - 1], world.pz[0] - world.pz[n0 - 1])), Y = (i) => P.y[i === n0 ? 0 : i] / 100;
    const HW = i => world.halfAt(i);
    const g = this.group = new THREE.Group(); scene.add(g);
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const road = canvas(512, 512, x => {
      if (P.flush) {      // only the rubber laid down along it, and the grit swept to its edges: the paving under it shows
        const g = x.createLinearGradient(0, 0, 512, 0); [[0, 0], [0.16, 0.03], [0.34, 0.3], [0.5, 0.2], [0.66, 0.3], [0.84, 0.03], [1, 0]].forEach(([u, a]) => g.addColorStop(u, "rgba(16,16,18," + a + ")")); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 26; i++) { const u = 90 + R() * 320, w = 3 + R() * 7; x.fillStyle = "rgba(10,10,12," + (0.04 + R() * 0.09) + ")"; x.fillRect(u, 0, w, 512); } return; }
      x.fillStyle = RD ? "#5f6062" : "#313236"; x.fillRect(0, 0, 512, 512);      // a mountain road: sun-bleached, pale grey
      for (let i = 0; i < 5200; i++) { const v = (RD ? 74 : 34) + R() * 40 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v + 3) + ",.55)"; x.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2); }
      // the darker band tyres have laid down, patches, and the white lines at each edge
      const gr = x.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0.15, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(0,0,0,.22)"); gr.addColorStop(0.85, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
      if (!(view && view.full)) for (let i = 0; i < 5; i++) { x.fillStyle = P.raceday ? "rgba(20,20,22,.07)" : "rgba(20,20,22,.25)"; x.fillRect(40 + R() * 380, R() * 512, 30 + R() * 90, 40 + R() * 120); }
      x.fillStyle = "#e9e9e4"; x.fillRect(9, 0, 9, 512); x.fillRect(494, 0, 9, 512);
      if (P.raceday) { x.fillStyle = "#d9a520"; x.fillRect(247, 0, 6, 512); x.fillRect(259, 0, 6, 512); }      // an American mountain highway: a double yellow line
      else if (RD) x.fillRect(252, 0, 8, 256);      // the dashed centre line: the picture is 9 m long
    });
    const kerb = canvas(32, 64, x => { x.fillStyle = "#c8201c"; x.fillRect(0, 0, 32, 32); x.fillStyle = "#ecece6"; x.fillRect(0, 32, 32, 32); });
    const rail = canvas(64, 64, x => { x.fillStyle = "#9aa0a6"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#6c7278"; x.fillRect(0, 14, 64, 5); x.fillRect(0, 30, 64, 5); x.fillRect(0, 46, 64, 5); x.fillStyle = "#c3c8cc"; x.fillRect(0, 6, 64, 4); x.fillRect(0, 38, 64, 4); });
    rail.wrapS = THREE.RepeatWrapping;
    // a mountain road's parapet and the retaining wall under it: grey fieldstone laid in rough courses
    const stone = RD ? canvas(256, 256, x => {
      x.fillStyle = "#6f6d68"; x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++) for (let c0 = -20 + (r % 2) * 14 + R() * 10; c0 < 256;) { const w = 22 + R() * 30, v = 128 + R() * 62 | 0; x.fillStyle = "rgb(" + v + "," + (v - 3) + "," + (v - 10) + ")"; x.fillRect(c0 + 2, r * 32 + 2, w - 3, 28); x.fillStyle = "rgba(255,255,255,.1)"; x.fillRect(c0 + 2, r * 32 + 2, w - 3, 4); x.fillStyle = "rgba(0,0,0,.14)"; x.fillRect(c0 + 2, r * 32 + 25, w - 3, 5); c0 += w; }
      for (let i = 0; i < 900; i++) { x.fillStyle = R() < 0.5 ? "rgba(40,44,36,.16)" : "rgba(230,228,220,.12)"; x.fillRect(R() * 256, R() * 256, 2 + R() * 5, 1 + R() * 3); }
    }) : null;
    if (stone) stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
    const off = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
    this.mats = [
      new THREE.MeshStandardMaterial({ map: road, roughness: 0.86, metalness: 0, ...off, ...(P.flush ? { transparent: true, depthWrite: false } : {}) }),
      new THREE.MeshStandardMaterial({ map: kerb, roughness: 0.7, ...off, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
      new THREE.MeshStandardMaterial({ map: rail, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.6, metalness: 0.5 }),
    ];
    if (stone) this.mats.push(new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }));
    const STONE = this.mats.length - 1;
    // the way the road points at each path point, and how hard it bends there
    const tx = new Float32Array(n), tz = new Float32Array(n), bend = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l; }
    if (lap) { const dx = px[1] - px[n0 - 1], dz = pz[1] - pz[n0 - 1], l = Math.hypot(dx, dz) || 1; tx[0] = tx[n0] = dx / l; tz[0] = tz[n0] = dz / l; }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); bend[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / Math.max(1, ps[b] - ps[a]); }
    // the banking and kerbs the ground was given (world.js _bankInit): the road is laid to the same figures
    const BK = world.bank, bank = i => BK ? BK.slope[i === n0 ? 0 : i] : 0;
    const CH = 200, posts = [];
    for (let a = 0; a < n - 1; a += CH) {
      const b = Math.min(n - 1, a + CH), m = b - a + 1;
      // road: three points across
      if (P.gravel) this._gravel(a, m, px, pz, ps, tx, tz, Y, HW);
      else { const pos = new Float32Array(m * 9), uv = new Float32Array(m * 6), idx = [];
        for (let k = 0; k < m; k++) { const i = a + k, hw = HW(i), y = Y(i) + world.trackLift;
          for (let j = 0; j < 3; j++) { const o = (j - 1) * hw, q = (k * 3 + j); pos[q * 3] = px[i] - tz[i] * o; pos[q * 3 + 1] = y + bank(i) * o; pos[q * 3 + 2] = pz[i] + tx[i] * o; uv[q * 2] = j / 2; uv[q * 2 + 1] = ps[i] / 9; }
          if (k) for (let j = 0; j < 2; j++) { const p = (k - 1) * 3 + j, q = k * 3 + j; idx.push(p, p + 1, q, p + 1, q + 1, q); } }
        this._mesh(pos, uv, idx, 0, true); }
      // guard rails both sides, and kerbs where it bends
      for (const sd of [-1, 1]) {
        const pos = new Float32Array(m * 6), uv = new Float32Array(m * 4), idx = [];
        const kp = [], ku = [], ki = [], wp = [], wu = [], wi = []; let was = false;
        for (let k = 0; k < m; k++) { const i = a + k, hw = HW(i), o = sd * (hw + RO), x = px[i] - tz[i] * o, z = pz[i] + tx[i] * o, y = Y(i), open = !!P.speedway || world.pitAt(x, z) >= 0 || (RD && (cover[i] || !(RM && (RM.charCodeAt(i) - 48) & (sd > 0 ? 2 : 1))));      // no rail across the mouth of a pit lane
          pos.set([x, y + 0.3, z, x, y + 0.84, z], k * 6); uv.set([ps[i] / 4, 0, ps[i] / 4, 1], k * 4);
          if (WALL) {      // a stone parapet 0.75 m high and 0.45 m thick, its outer face carried down the bank as the retaining wall
            const o2 = o + sd * 0.45, x2 = px[i] - tz[i] * o2, z2 = pz[i] + tx[i] * o2, u = ps[i] / 2.4;
            wp.push(x, y - 0.1, z, x, y + 0.75, z, x, y + 0.75, z, x2, y + 0.75, z2, x2, y + 0.75, z2, x2, y - 3.4, z2); wu.push(u, 0, u, 0.35, u, 0.35, u, 0.54, u, 0.54, u, 2.27);
            if (k && !open && !was) for (let f = 0; f < 3; f++) { const p = (k - 1) * 6 + f * 2, q = k * 6 + f * 2; wi.push(p, q, p + 1, p + 1, q, q + 1); }
          } else if (k && !open && !was) { const p = (k - 1) * 2, q = k * 2; idx.push(p, q, p + 1, p + 1, q, q + 1); }
          was = open; if (!WALL && i % 2 === 0 && !open) posts.push(x - tz[i] * sd * 0.08, y + 0.42, z + tx[i] * sd * 0.08);
          const hardAt = q => RD ? false : BK ? !!(BK.kerb[q === n0 ? 0 : q] & (sd > 0 ? 2 : 1)) : Math.abs(bend[q]) > 0.0075, hard = hardAt(i), v0 = kp.length / 3;
          { const o1 = sd * (hw - 0.05), o2 = sd * (hw + 0.85); kp.push(px[i] - tz[i] * o1, y + 0.085 + bank(i) * o1, pz[i] + tx[i] * o1, px[i] - tz[i] * o2, y + 0.075 + bank(i) * o2 + (BK ? 0.05 : 0), pz[i] + tx[i] * o2); ku.push(0, ps[i] / 3, 1, ps[i] / 3);
            // (wound to face up on either side: the right-hand kerbs faced down and were never seen)
            if (k && hard && hardAt(i - 1)) { if (sd < 0) ki.push(v0 - 2, v0, v0 - 1, v0 - 1, v0, v0 + 1); else ki.push(v0 - 2, v0 - 1, v0, v0 - 1, v0 + 1, v0); } }
        }
        if (idx.length) this._mesh(pos, uv, idx, 2, false);
        if (wi.length) this._mesh(new Float32Array(wp), new Float32Array(wu), wi, STONE, true);
        if (ki.length) this._mesh(new Float32Array(kp), new Float32Array(ku), ki, 1, true);
      }
    }
    // rail posts, one every four metres each side
    { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.84, 0.09), this.mats[3], posts.length / 3), M = new THREE.Matrix4();
      for (let i = 0; i < posts.length / 3; i++) { M.makeTranslation(posts[i * 3], posts[i * 3 + 1], posts[i * 3 + 2]); im.setMatrixAt(i, M); } im.frustumCulled = false; g.add(im); this.posts = im; }
    // the start and finish line: a chequered band across the road
    if (!RD) { const t = canvas(256, 32, x => { if (P.flush) { x.fillStyle = "#e9e8e2"; x.fillRect(0, 0, 256, 32); return; } for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#f2f2ee"; x.fillRect(i * 16, j * 16, 16, 16); } });
      const i = world.startS ? Math.round(world.startS / world.meta.pathStep) : 3, m = new THREE.Mesh(new THREE.PlaneGeometry(HW(i) * 2, P.flush ? 0.5 : 1.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
      m.position.set(px[i], Y(i) + 0.085, pz[i]); m.rotation.y = Math.atan2(tx[i], tz[i]); g.add(m); this.mats.push(m.material); }
    if (P.tunnel) for (const [s0, s1] of P.tunnel) this._tunnel(px, pz, ps, tx, tz, Y, n, s0, s1, HW);
    if (P.bores && view) for (const b of P.bores) this._lid(b, view, px, pz, tx, tz, Y);
    if (P.lakes) this._lakes(P.lakes);
    if (P.spans && P.spans.length) this._spans(P.spans, px, pz, ps, tx, tz, Y, HW, RO);
    if (P.streams && P.streams.length) this._streams(P.streams, P.falls || []);
    if (P.falls && P.falls.length) this._falls(P.falls);
    if (P.cable) this._cable(P.cable, world);
    if (P.sea != null) this._sea(P.sea, world);
    if (P.pools) this._pools(P.pools, world);
    if (P.boats && P.boats.length) this._boats(P.boats, P.sea || 0);
    if (P.stands || P.speedway) this.street = new (P.speedway ? P.speedway.airfield ? Airfield : Speedway : Street)(this, world, { px, pz, ps, tx, tz, Y, n, HW, RO, bank });
    else if (P.side && P.side.length && !P.raceday) this._side(P.side, world);      // a hill climb's buildings are drawn with the rest of its race day (js/raceday.js)
  }
  // A gravel road (`paved.gravel`): graded stone worn pale and smooth where the wheels go, loose between them and at the
  // edges, where it thins out into the verge. Five points across: the outer two are past the road's edge and under the ground.
  _gravel(a, m, px, pz, ps, tx, tz, Y, HW) {
    if (this.gravelM === undefined) {
      const T = canvas(1024, 1024, x => {
        let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, W = 1024, track = u => Math.exp(-Math.pow((Math.abs(u - 0.5) - 0.115) / 0.062, 2));      // how much of a wheel track there is at u across
        const gr = x.createLinearGradient(0, 0, W, 0); for (let i = 0; i <= 40; i++) { const u = i / 40, k = track(u), v = 128 + 42 * k, e = Math.abs(u - 0.5) > 0.36 ? -14 : 0; gr.addColorStop(u, "rgb(" + (v + e + 16 | 0) + "," + (v + e + 3 | 0) + "," + (v + e - 20 | 0) + ")"); } x.fillStyle = gr; x.fillRect(0, 0, W, W);
        const wrap = (px, py, r, f) => { f(px, py); if (py < r) f(px, py + W); if (py > W - r) f(px, py - W); };
        for (let i = 0; i < 60; i++) { const px = R() * W, py = R() * W, r = 30 + R() * 90, v = R() < 0.5 ? "70,60,46" : "214,202,180"; wrap(px, py, r * 3, (X, Z) => { x.save(); x.translate(X, Z); x.scale(0.5, 2); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, "rgba(" + v + ",.13)"); g.addColorStop(1, "rgba(" + v + ",0)"); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.restore(); }); }
        for (let i = 0; i < 46000; i++) { const px = R() * W, k = track(px / W); if (R() < k * 0.72) continue; const py = R() * W, r = 0.6 + R() * R() * (3.4 - 1.9 * k), v = 92 + R() * 84 | 0, w = 4 + R() * 14 | 0;
          x.fillStyle = "rgba(38,33,27,.4)"; x.fillRect(px - r + 1, py - r + 1.4, r * 2, r * 2); x.fillStyle = "rgb(" + (v + w) + "," + v + "," + (v - w) + ")"; if (r > 1.7) { x.beginPath(); x.ellipse(px, py, r, r * (0.6 + R() * 0.4), R() * 3, 0, 7); x.fill(); } else x.fillRect(px - r, py - r, r * 2, r * 2); }
        // the edges are ragged: the stone stops here and there, more the farther out
        const D = x.getImageData(0, 0, W, W), P = D.data, N = new Float32Array(64 * 64); for (let i = 0; i < N.length; i++) N[i] = R();
        const noise = (u, v) => { const X = Math.floor(u), Z = Math.floor(v), f = u - X, g = v - Z, at = (i, j) => N[(i & 63) + (j & 63) * 64]; return (at(X, Z) * (1 - f) + at(X + 1, Z) * f) * (1 - g) + (at(X, Z + 1) * (1 - f) + at(X + 1, Z + 1) * f) * g; };
        for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const o = Math.min(i, W - 1 - i) / W; if (o > 0.13) continue; const e = noise(i / 16, j / 16) * 0.6 + noise(i / 4 + 9, j / 4) * 0.4; P[(j * W + i) * 4 + 3] = 255 * Math.max(0, Math.min(1, (o / 0.13 - e * 0.85) * 5 + 0.2)); }
        x.putImageData(D, 0, 0);
      });
      this.gravelM = this.mats[0]; this.gravelM.map.dispose(); this.gravelM.map = T; this.gravelM.roughness = 0.97; this.gravelM.envMapIntensity = 0.25; this.gravelM.transparent = true; this.gravelM.alphaTest = 0.04;
    }
    const pos = new Float32Array(m * 15), uv = new Float32Array(m * 10), idx = [], O = [-1.1, -0.82, 0, 0.82, 1.1], H = [-0.05, 1, 1, 1, -0.05];
    for (let k = 0; k < m; k++) { const i = a + k, hw = HW(i), y = Y(i);
      for (let j = 0; j < 5; j++) { const o = O[j] * hw, q = k * 5 + j; pos[q * 3] = px[i] - tz[i] * o; pos[q * 3 + 1] = y + this.world.trackLift * H[j]; pos[q * 3 + 2] = pz[i] + tx[i] * o; uv[q * 2] = 0.5 + O[j] / 2.2; uv[q * 2 + 1] = ps[i] / 8; }
      if (k) for (let j = 0; j < 4; j++) { const p = (k - 1) * 5 + j, q = k * 5 + j; idx.push(p, p + 1, q, p + 1, q + 1, q); } }
    this._mesh(pos, uv, idx, 0, true);
  }
  update(dt, x, z) {
    if (this.street) this.street.update(dt, x, z);
    if (this.flows) for (const f of this.flows) f[0].offset.y = (f[0].offset.y + dt * f[1]) % 1;      // the streams run and the falls fall
    if (this.lids) for (const l of this.lids) { let near = false; for (let k = 0; k < l.at.length && !near; k += 2) near = Math.hypot(l.at[k] - x, l.at[k + 1] - z) < 760; l.me.visible = near; }
  }
  // A tunnel: concrete walls just behind the barriers and a ceiling over the road, a lamp strip along each side of the
  // ceiling, and a portal face at each end. Whatever the map has standing over it starts above the roof (_side, `o`).
  _tunnel(px, pz, ps, tx, tz, Y, n, s0, s1, HW) {
    const RO = 0.45 + (this.world.meta.paved.rail ?? 3.3);
    let a = 0, b = n - 1; while (a < n - 1 && ps[a] < s0) a++; while (b > a && ps[b] > s1) b--;
    const m = b - a + 1; if (m < 2) return;
    const H = TUNNEL_H, TOP = H + 0.6;
    if (!this.tmat) {
      const conc = canvas(128, 128, x => { let sd = 5; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647; x.fillStyle = "#7c7b76"; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 700; i++) { const v = 100 + R() * 50 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 4) + ",.3)"; x.fillRect(R() * 128, R() * 128, 2 + R() * 5, 1 + R() * 3); } x.fillStyle = "rgba(40,40,40,.35)"; x.fillRect(0, 0, 128, 3); x.fillRect(0, 0, 3, 128); });
      conc.wrapS = THREE.RepeatWrapping;
      this.tmat = [new THREE.MeshStandardMaterial({ map: conc, roughness: 0.92, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: 0xffe9b8 })]; if (this.high && !POCKET) madeLook(this.tmat[0], { layer: MADE.concrete, much: 0.8 });
      this.mats.push(...this.tmat);
    }
    // a ring of eight points at each step: floor edge, wall top inside, and the outside of the box, both sides
    const ring = [[-1, -0.4], [-1, H], [1, H], [1, -0.4], [-1.08, -0.4], [-1.08, TOP], [1.08, TOP], [1.08, -0.4]];
    const pos = new Float32Array(m * 8 * 3), uv = new Float32Array(m * 8 * 2), idx = [], lp = [], li = [];
    for (let k = 0; k < m; k++) { const i = a + k, y = Y(i), half = HW(i) + RO;
      ring.forEach((q, j) => { const o = q[0] * half, v = k * 8 + j; pos[v * 3] = px[i] - tz[i] * o; pos[v * 3 + 1] = y + q[1]; pos[v * 3 + 2] = pz[i] + tx[i] * o; uv[v * 2] = ps[i] / 6; uv[v * 2 + 1] = j % 4 === 1 || j % 4 === 2 ? 1 : 0; });
      // the lamp strips: 0.5 m wide, just under the ceiling, lit one metre in two
      for (const sd of [-1, 1]) { const o1 = sd * (half - 0.9), o2 = sd * (half - 1.4); lp.push(px[i] - tz[i] * o1, y + H - 0.04, pz[i] + tx[i] * o1, px[i] - tz[i] * o2, y + H - 0.04, pz[i] + tx[i] * o2); }
      if (k) { const p0 = (k - 1) * 8, q0 = k * 8;
        for (const [u, v] of [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7]]) idx.push(p0 + u, q0 + u, p0 + v, p0 + v, q0 + u, q0 + v);
        if (k % 3) for (const e of [0, 2]) { const p1 = (k - 1) * 4 + e, q1 = k * 4 + e; li.push(p1, q1, p1 + 1, p1 + 1, q1, q1 + 1); } }
    }
    // the portal at each end: the face between the inside and the outside of the box
    for (const k of [0, m - 1]) { const v = k * 8; for (const [u, w, x2, y2] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6]]) idx.push(v + u, v + w, v + x2, v + u, v + x2, v + y2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const me = new THREE.Mesh(geo, this.tmat[0]); me.castShadow = me.receiveShadow = true; this.group.add(me);
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setIndex(li);
    const lm = new THREE.Mesh(lg, this.tmat[1]); this.tmat[1].side = THREE.DoubleSide; this.group.add(lm);
  }
  // The mountain over a bored tunnel. The baked ground has a slot through it for the road and its lining; this lays the
  // mountain's own surface back across the slot (five heights across at each path point, `bores` in meta.json), drawn
  // as the ground itself, and hangs a rock face from its first and last row down to the top of each mouth.
  _lid(b, view, px, pz, tx, tz, Y) {
    const m = b.y.length, W = b.w, c = W.length; if (m < 2) return;
    const P = [], CL = [], idx = [], HALF = this.world.halfAt(b.i) + 0.45 + (this.world.meta.paved.rail ?? 3.3) + 0.4;
    const put = (i, o, y, cls) => { P.push(px[i] - tz[i] * o, y, pz[i] + tx[i] * o); CL.push(cls); return P.length / 3 - 1; };
    for (let k = 0; k < m; k++) { for (let j = 0; j < c; j++) put(b.i + k, W[j], b.y[k][j] / 100 + 0.12, b.c ? +b.c[k * 2 + (j * 2 >= c ? 1 : 0)] : 0);
      if (k) for (let j = 0; j < c - 1; j++) { const p0 = (k - 1) * c + j, q0 = k * c + j; idx.push(p0, q0, p0 + 1, p0 + 1, q0, q0 + 1); } }
    // the rock face at each mouth: down to the ground either side of the lining, down to its top over the road
    for (const k of [0, m - 1]) { const i = b.i + k, top = o => { const f = (o - W[0]) / (W[c - 1] - W[0]) * (c - 1), j = Math.min(c - 2, Math.floor(f)); return (b.y[k][j] + (b.y[k][j + 1] - b.y[k][j]) * (f - j)) / 100 + 0.12; };
      const xs = [W[0], -HALF, HALF, W[c - 1]], lo = [Y(i) - 1.5, Y(i) + TUNNEL_H + 0.3, Y(i) - 1.5];
      for (let q = 0; q < 3; q++) { const a0 = put(i, xs[q], top(xs[q]), -1), a1 = put(i, xs[q + 1], top(xs[q + 1]), -1), b0 = put(i, xs[q], Math.min(lo[q], top(xs[q])), -1), b1 = put(i, xs[q + 1], Math.min(lo[q], top(xs[q + 1])), -1); idx.push(a0, b0, a1, a1, b0, b1); } }
    const nv = P.length / 3, pos = new Float32Array(P), col = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), mat = new Uint8Array(nv * 4), kls = new Uint8Array(nv * 4);
    for (let v = 0; v < nv; v++) { nor[v * 3 + 1] = 1; if (CL[v] < 0) view.shadeRock(col, mat, kls, v, pos[v * 3], pos[v * 3 + 2], 0.5, 0.8, 0); else view.shadeAs(CL[v], col, mat, kls, v, pos[v * 3], pos[v * 3 + 2], 0.9, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aMat", new THREE.BufferAttribute(mat, 4, true)); g.setAttribute("aCls", new THREE.BufferAttribute(kls, 4, true)); g.setIndex(idx); g.computeVertexNormals();
    if (!this.lmat) { this.lmat = view.rockMaterial(); this.lmat.side = THREE.DoubleSide; this.mats.push(this.lmat); }
    const me = new THREE.Mesh(g, this.lmat); me.castShadow = me.receiveShadow = true; me.renderOrder = 2; me.visible = false; this.group.add(me);
    // Only the close-up ground has the slot (the coarse mountain is whole), so the roof is only wanted near it.
    const at = []; for (let k = 0; k < m; k += 8) at.push(px[b.i + k], pz[b.i + k]); (this.lids || (this.lids = [])).push({ me, at });
  }
  // The map's lakes beside the road: level water inside the mapped shore (the bake put the bed a little under it).
  // A mapped bridge: the bake leaves the bank under it standing as a wall with the gully beyond. Each side is faced with
  // a stone arcade from the parapet down to the gully floor (the arches are painted: dark openings under stone rings),
  // and a stone shelf covers the top of the bank between the parapet and that face.
  _spans(list, px, pz, ps, tx, tz, Y, HW, RO) {
    let seed = 23; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const arch = canvas(256, 256, x => {
      x.fillStyle = "#77746e"; x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 12; r++) for (let c0 = -16 + (r % 2) * 12; c0 < 256;) { const w = 18 + R() * 22, v = 118 + R() * 56 | 0; x.fillStyle = "rgb(" + v + "," + (v - 3) + "," + (v - 9) + ")"; x.fillRect(c0 + 1, r * 21.4 + 1, w - 2, 19.4); c0 += w; }
      x.fillStyle = "#0e1013"; x.beginPath(); x.moveTo(40, 256); x.lineTo(40, 128); x.arc(128, 128, 88, Math.PI, 0); x.lineTo(216, 256); x.closePath(); x.fill();
      const gr = x.createLinearGradient(0, 40, 0, 256); gr.addColorStop(0, "rgba(60,62,60,.5)"); gr.addColorStop(0.5, "rgba(20,22,24,0)"); x.fillStyle = gr; x.beginPath(); x.moveTo(40, 256); x.lineTo(40, 128); x.arc(128, 128, 88, Math.PI, 0); x.lineTo(216, 256); x.closePath(); x.fill();
      x.strokeStyle = "#a9a59c"; x.lineWidth = 12; x.beginPath(); x.arc(128, 128, 94, Math.PI, 0); x.stroke();
      x.strokeStyle = "rgba(40,40,40,.5)"; x.lineWidth = 2; for (let a = 0; a <= 12; a++) { const t = Math.PI + a * Math.PI / 12; x.beginPath(); x.moveTo(128 + Math.cos(t) * 88, 128 + Math.sin(t) * 88); x.lineTo(128 + Math.cos(t) * 100, 128 + Math.sin(t) * 100); x.stroke(); }
      x.fillStyle = "#8d8a83"; x.fillRect(0, 0, 256, 10);
    });
    arch.wrapS = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: arch, roughness: 0.95, side: THREE.DoubleSide }), cap = new THREE.MeshStandardMaterial({ color: 0x8a877f, roughness: 0.95 }); if (this.high && !POCKET) for (const m of [mat, cap]) madeLook(m, { layer: MADE.concrete, much: 0.8 }); this.mats.push(mat, cap);
    const add = (pos, uv, idx, m) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const me = new THREE.Mesh(g, m); me.receiveShadow = true; this.group.add(me); };
    for (const sp of list) for (const sd of [-1, 1]) {
      const ft = sd < 0 ? sp.l : sp.r, m = ft.length; let deep = 0; for (let k = 0; k < m; k++) deep = Math.max(deep, Y(sp.i + k) - ft[k] / 100);
      if (deep < 2.2) continue;                                             // no gully on this side: plain bank
      const len = ps[sp.i + m - 1] - ps[sp.i], bays = Math.max(1, Math.round(len / Math.max(7, deep * 1.5))), wp = [], wu = [], wi = [], cp = [], cu = [], ci = [];
      for (let k = 0; k < m; k++) { const i = sp.i + k, hw = HW(i), y = Y(i), o0 = sd * (hw + RO + 0.4), o1 = sd * (hw + 3.15), end = Math.min(1, k / 2, (m - 1 - k) / 2);
        const x0 = px[i] - tz[i] * o0, z0 = pz[i] + tx[i] * o0, x1 = px[i] - tz[i] * o1, z1 = pz[i] + tx[i] * o1, u = (ps[i] - ps[sp.i]) / len * bays, bot = Math.min(y - 0.4, y - deep * end - 0.8);
        wp.push(x1, bot, z1, x1, y + 0.04, z1); wu.push(u, 0, u, 1); cp.push(x0, y + 0.04, z0, x1, y + 0.04, z1); cu.push(0, u, 1, u);
        if (k) { const p = (k - 1) * 2, q = k * 2; wi.push(p, q, p + 1, p + 1, q, q + 1); if (sd > 0) ci.push(p, q, p + 1, p + 1, q, q + 1); else ci.push(p, p + 1, q, p + 1, q + 1, q); } }
      add(wp, wu, wi, mat); add(cp, cu, ci, cap);
    }
  }

  // The mapped streams: a ribbon of water down each, teal where it runs quietly and whiter where it runs steep. The picture on
  // it slides downstream (js update), so a waterfall is seen to fall. Heights are the bake's (the ground at each point).
  _streams(list, falls) {
    let seed = 41; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tex = canvas(64, 256, x => { x.fillStyle = "#b9c4c8"; x.fillRect(0, 0, 64, 256); x.globalCompositeOperation = "source-over"; for (let i = 0; i < 150; i++) { const l = 10 + R() * 46, v = R(); x.fillStyle = v < 0.6 ? "rgba(255,255,255," + (0.25 + R() * 0.6) + ")" : "rgba(70,96,104," + (0.2 + R() * 0.3) + ")"; const xx = R() * 64, yy = R() * 256, w = 1 + R() * 3; x.fillRect(xx, yy, w, l); if (yy + l > 256) x.fillRect(xx, yy - 256, w, l); }
      // the water thins out to nothing at each bank, so a stream has no hard edge
      x.globalCompositeOperation = "destination-in"; const gr = x.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.3, "rgba(0,0,0,1)"); gr.addColorStop(0.7, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 256); });
    tex.wrapT = THREE.RepeatWrapping;
    if (!(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) (this.flows || (this.flows = [])).push([tex, 0.55]);
    const mat = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.3, metalness: 0, envMapIntensity: 0.5, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.mats.push(mat);
    const pos = [], uv = [], col = [], idx = [];
    for (const st of list) {
      const p = st.p, m = p.length / 3, hw = st.w / 2, v0 = pos.length / 3; let run = 0, was = true;
      // at a named fall the stream stops short of the lip and starts again below the pool: the fall itself is _falls
      const atFall = (x, z) => falls.some(f => { const a = (x - f.x) * f.ux + (z - f.z) * f.uz, l = Math.abs((x - f.x) * -f.uz + (z - f.z) * f.ux); return a > -2.5 && a < 11 && l < 16; });
      for (let j = 0; j < m; j++) {
        const a = Math.max(0, j - 2), b = Math.min(m - 1, j + 2), x = p[j * 3] / 10, z = p[j * 3 + 1] / 10, y = p[j * 3 + 2] / 100;
        let dx = (p[b * 3] - p[a * 3]) / 10, dz = (p[b * 3 + 1] - p[a * 3 + 1]) / 10; const l = Math.hypot(dx, dz) || 1, dy = (p[b * 3 + 2] - p[a * 3 + 2]) / 100, fall = Math.abs(dy) / l, out = dy < 0 ? 1 : -1; dx /= l; dz /= l;
        const foam = Math.min(1, Math.max(0, (fall - 0.22) / 0.4)), end = Math.min(1, j / 2, (m - 1 - j) / 2), w = hw * 1.5 * (0.35 + 0.65 * end), yy = y + 0.2 + foam * 0.25;
        if (j) run += Math.hypot(x - p[j * 3 - 3] / 10, z - p[j * 3 - 2] / 10, y - p[j * 3 - 1] / 100);
        const ox = dx * out * foam * 0.9, oz = dz * out * foam * 0.9;      // falling water stands off the rock
        pos.push(x - dz * w + ox, yy, z + dx * w + oz, x + dz * w + ox, yy, z - dx * w + oz); uv.push(0, -run / 7, 1, -run / 7);
        const wh = foam * 0.6, c = [0.2 + 0.78 * wh, 0.5 + 0.48 * wh, 0.52 + 0.48 * wh]; col.push(...c, ...c);      // whiter on a steep run; the named falls are _falls
        const gap = atFall(x, z); if (j && !gap && !was) { const q = v0 + j * 2, o = q - 2; idx.push(o, q, o + 1, o + 1, q, q + 1); } was = gap;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const me = new THREE.Mesh(g, mat); me.receiveShadow = true; this.group.add(me);
  }

  // A named waterfall. The bake stands a rock step in the stream there; over it falls water in three ragged veils that
  // leave the lip narrow, spread as they drop, keep close to the rock face (which the bake stands 3 m out from top to foot), and end in a pool of foam with spray standing over it.
  _falls(list) {
    let seed = 57; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const veil = canvas(128, 512, x => {
      for (let i = 0; i < 420; i++) { const l = 30 + R() * 150, xx = 10 + R() * 108, yy = R() * 512, w = 1.5 + R() * 5; x.fillStyle = "rgba(255,255,255," + (0.12 + R() * 0.5) + ")"; x.fillRect(xx, yy, w, l); if (yy + l > 512) x.fillRect(xx, yy - 512, w, l); }
      x.globalCompositeOperation = "destination-in"; const gr = x.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.28, "rgba(0,0,0,1)"); gr.addColorStop(0.72, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 512);
    });
    veil.wrapT = THREE.RepeatWrapping;
    const puff = canvas(128, 128, x => { const gr = x.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, "rgba(255,255,255,.85)"); gr.addColorStop(0.5, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
    if (!(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) (this.flows || (this.flows = [])).push([veil, 0.9]);
    const vm = new THREE.MeshBasicMaterial({ map: veil, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xf4f8fb }), pm = new THREE.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.75 });
    this.mats.push(vm, pm);
    const vp = [], vu = [], vi = [], pp = [], pu = [], pi = [];
    const quad = (a, b, c, d) => { const v0 = pp.length / 3; pp.push(...a, ...b, ...c, ...d); pu.push(0, 0, 1, 0, 1, 1, 0, 1); pi.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); };
    for (const f of list) {
      const H = f.y0 - f.y1, bx = -f.uz, bz = f.ux, N = 14; if (!(H > 4)) continue;
      for (const [side, w0, w1, lean, vs] of [[0, 2.6, 6.5, 0.3, 1], [-1.6, 1.4, 4.2, 0.55, 1.3], [1.9, 1.2, 3.6, 0.42, 0.8]]) {
        const v0 = vp.length / 3;
        for (let k = 0; k <= N; k++) { const t = k / N, out = -1.5 + (4.6 + lean) * Math.min(1, t * 1.12 + 0.12) + lean * t, y = t < 0.1 ? f.y0 + 0.25 - t * 3 : f.y0 - 0.05 - (H + 0.6) * (t - 0.1) / 0.9,      // over the lip, then down the face a hand's breadth off the rock
          w = w0 + (w1 - w0) * t, cx = f.x + f.ux * out + bx * side * (0.6 + t), cz = f.z + f.uz * out + bz * side * (0.6 + t);
          vp.push(cx - bx * w, y, cz - bz * w, cx + bx * w, y, cz + bz * w); vu.push(0, t * H / 14 * vs, 1, t * H / 14 * vs);
          if (k) { const q = v0 + k * 2, o = q - 2; vi.push(o, q, o + 1, o + 1, q, q + 1); } }
      }
      // the pool of foam at the foot, and spray standing over it
      const fx = f.x + f.ux * 5, fz = f.z + f.uz * 5, y = f.y1 + 0.35, r = 7;
      quad([fx - r, y, fz - r], [fx + r, y, fz - r], [fx + r, y, fz + r], [fx - r, y, fz + r]);
      for (const [a, s, h] of [[0, 7, 9], [1.05, 6, 7], [2.1, 8, 11]]) { const cx = Math.cos(a) * s, cz = Math.sin(a) * s; quad([fx - cx, y - 1, fz - cz], [fx + cx, y - 1, fz + cz], [fx + cx, y + h, fz + cz], [fx - cx, y + h, fz - cz]); }
    }
    if (!vi.length) return;
    const mk = (pos, uv, idx, mat, order) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const me = new THREE.Mesh(g, mat); me.renderOrder = order; this.group.add(me); };
    mk(vp, vu, vi, vm, 3); mk(pp, pu, pi, pm, 4);
  }

  _lakes(list) {
    const mat = new THREE.MeshStandardMaterial({ color: this.world && this.world.meta.look === "golden" ? 0x46625c : 0x1b8f8c, roughness: 0.3, metalness: 0, envMapIntensity: 0.4 }); this.mats.push(mat);
    const pos = [], idx = [];
    for (const l of list) { const v0 = pos.length / 3, tri = THREE.ShapeUtils.triangulateShape(l.p.map(q => new THREE.Vector2(q[0], q[1])), []);
      for (const q of l.p) pos.push(q[0], l.y, q[1]); for (const t of tri) idx.push(v0 + t[2], v0 + t[1], v0 + t[0]); }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const me = new THREE.Mesh(g, mat); mat.side = THREE.DoubleSide; me.receiveShadow = true; this.group.add(me);
  }
  // The map's cable car: its line from station to station over the mapped pylons. The pylons' height (22 m), the sag of
  // the ropes and the two cabins on them are a rule.
  _cable(c, world) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x8d949a, roughness: 0.5, metalness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.5, metalness: 0.2 }), rope = new THREE.LineBasicMaterial({ color: 0x23262a });
    this.mats.push(steel, red, rope);
    const isPylon = q => c.pylons.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2), sup = [];
    c.line.forEach((q, k) => { const ends = k === 0 || k === c.line.length - 1; if (ends || isPylon(q)) sup.push([q[0], world.coarse(q[0], q[1]) + (ends ? 7 : 22), q[1], ends]); });
    for (const q of sup) if (!q[3]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.5, 22.6, 4), steel); t.position.set(q[0], q[1] - 11.3, q[2]); t.castShadow = true; this.group.add(t);
      const h = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 1.2), steel); h.position.set(q[0], q[1], q[2]); h.rotation.y = Math.atan2(sup[1][0] - sup[0][0], sup[1][2] - sup[0][2]); this.group.add(h); }
    const at = (a, b, u, o) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sag = l * l / 9000; return new THREE.Vector3(a[0] + dx * u - dz / l * o, a[1] + (b[1] - a[1]) * u - 4 * sag * u * (1 - u), a[2] + dz * u + dx / l * o); };
    for (const o of [-2.6, 2.6]) { const pts = []; for (let k = 0; k < sup.length - 1; k++) for (let u = 0; u <= 1.0001; u += 0.05) pts.push(at(sup[k], sup[k + 1], Math.min(1, u), o)); this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), rope)); }
    for (const [k, u, o] of [[0, 0.55, -2.6], [Math.max(0, sup.length - 2), 0.4, 2.6]]) { if (sup.length < 2) break; const p = at(sup[k], sup[k + 1], u, o);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 3.6), red); cab.position.set(p.x, p.y - 3.4, p.z); cab.rotation.y = Math.atan2(sup[k + 1][0] - sup[k][0], sup[k + 1][2] - sup[k][2]); cab.castShadow = true; this.group.add(cab);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.18), steel); arm.position.set(p.x, p.y - 1.1, p.z); this.group.add(arm); }
  }
  // The sea: level water out to the horizon. The baked ground drops to its bed wherever the map's coastline has sea.
  _sea(level, world) {
    const t = canvas(512, 512, x => { let sd = 3; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647; x.fillStyle = "#1b5876"; x.fillRect(0, 0, 512, 512);
      // long, soft swells drawn so they join across the picture's edges, light on the crest and dark in the trough
      for (let i = 0; i < 520; i++) { const l = R() < 0.5, w = 30 + R() * 90, h = 1.5 + R() * 3, px0 = R() * 512, py0 = R() * 512; x.fillStyle = l ? "rgba(140,200,222,.10)" : "rgba(6,34,58,.13)";
        for (const ox of [0, -512]) for (const oy of [0, -512]) { x.beginPath(); x.ellipse(px0 + ox + w / 2, py0 + oy, w / 2, h, 0, 0, 6.283); x.fill(); } } });
    t.wrapS = THREE.RepeatWrapping; t.repeat.set(700, 700);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.14, metalness: 0.4, envMapIntensity: 1.3 }); this.mats.push(mat);
    const i = world.px.length >> 1, m = new THREE.Mesh(new THREE.PlaneGeometry(36000, 36000).rotateX(-Math.PI / 2), mat);
    m.position.set(world.px[i], level, world.pz[i]); m.receiveShadow = true; this.group.add(m);
  }
  // Boats at their moorings: one hull shape, drawn once for each [x, z, heading, length] at the water's level. The quays
  // they lie against are the map's; which berths are taken and by what size of boat is a rule (tools/rig-hero/coast.py).
  _boats(list, level) {
    const pos = [], col = [], idx = [];
    // a deck outline (bow at +z) pushed up between two heights, with a top
    const slab = (sc, z0, y0, y1, side, top) => { const o = [[-0.5, -0.5], [0.5, -0.5], [0.52, 0.05], [0.3, 0.36], [0, 0.5], [-0.3, 0.36], [-0.52, 0.05]].map(q => [q[0] * 0.27 * sc, q[1] * (sc < 1 ? sc * 0.8 : 1) + z0]), m = o.length, v0 = pos.length / 3;
      for (const q of o) { pos.push(q[0], y0, q[1], q[0], y1, q[1]); col.push(...side, ...side); }
      for (let k = 0; k < m; k++) { const a = v0 + k * 2, b = v0 + ((k + 1) % m) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const t0 = pos.length / 3; for (const q of o) { pos.push(q[0], y1, q[1]); col.push(...top); } for (let k = 1; k < m - 1; k++) idx.push(t0, t0 + k + 1, t0 + k); };
    const white = [0.93, 0.94, 0.95], glass = [0.07, 0.1, 0.14], teak = [0.62, 0.48, 0.33];
    slab(1, 0, -0.03, 0.075, white, teak); slab(0.74, -0.06, 0.075, 0.135, glass, white); slab(0.5, -0.09, 0.135, 0.185, glass, white);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide }); this.mats.push(mat);
    const im = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((b, k) => { Q.setFromAxisAngle(up, b[2]); S.setScalar(b[3]); T.set(b[0], level, b[1]); M.compose(T, Q, S); im.setMatrixAt(k, M); });
    im.frustumCulled = false; im.castShadow = true; this.group.add(im);
  }
  _pools(list, world) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2aa7c9, roughness: 0.15, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.mats.push(mat);
    const pos = [], idx = [];
    for (const p of list) { if (world.bank && p.some(q => world.onLap(q[0], q[1]))) continue;      // a pool mapped over the road is on a roof above a tunnel (Monaco's hotel): not laid on the road under it
      let y = -Infinity; for (const q of p) y = Math.max(y, world.height(q[0], q[1])); if (!isFinite(y)) continue;
      const v0 = pos.length / 3, tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []);
      for (const q of p) pos.push(q[0], y + 0.12, q[1]); for (const t of tri) idx.push(v0 + t[2], v0 + t[1], v0 + t[0]); }
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const me = new THREE.Mesh(geo, mat); mat.side = THREE.DoubleSide; me.receiveShadow = true; this.group.add(me);
  }
  // What stands beside the road, from the map (tools/rig-hero/trackside.py): buildings as their own footprints pushed up
  // to their height, grandstands as banks of seats under a roof facing the road, open roofs on posts.
  _side(list, world) {
    let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // a wall of two floors and four bays: stone courses, each window set back in its opening with a frame, a glazing bar,
    // glass that takes the sky (lighter toward the top), a sill with its shadow, and a band between the floors
    const wall = canvas(512, 512, x => {
      x.fillStyle = "#cfc8ba"; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2600; i++) { const v = 150 + R() * 70 | 0; x.fillStyle = "rgba(" + v + "," + (v - 4) + "," + (v - 12) + ",.22)"; x.fillRect(R() * 512, R() * 512, 3 + R() * 12, 1 + R() * 4); }
      x.fillStyle = "rgba(70,62,50,.12)"; for (let y = 0; y < 512; y += 32) x.fillRect(0, y, 512, 2);
      for (let r = 0; r < 2; r++) {
        x.fillStyle = "#b9b2a4"; x.fillRect(0, r * 256, 512, 12); x.fillStyle = "rgba(40,34,26,.3)"; x.fillRect(0, r * 256 + 12, 512, 4);
        for (let c = 0; c < 4; c++) { const wx = 28 + c * 128, wy = 52 + r * 256;
          x.fillStyle = "#ded8cc"; x.fillRect(wx - 8, wy - 8, 88, 140);                        // the surround
          x.fillStyle = "#1a2129"; x.fillRect(wx, wy, 72, 124);                               // the opening, in shadow
          const gl = x.createLinearGradient(0, wy, 0, wy + 124); gl.addColorStop(0, "#8fb4d2"); gl.addColorStop(0.45, "#3f5a72"); gl.addColorStop(1, "#1d2a36"); x.fillStyle = gl; x.fillRect(wx + 5, wy + 8, 62, 112);
          x.fillStyle = "rgba(255,255,255,.16)"; x.beginPath(); x.moveTo(wx + 5, wy + 70); x.lineTo(wx + 40, wy + 8); x.lineTo(wx + 58, wy + 8); x.lineTo(wx + 5, wy + 100); x.fill();      // a streak of sky across the pane
          x.fillStyle = "#e9e5dc"; x.fillRect(wx + 34, wy + 8, 4, 112); x.fillRect(wx + 5, wy + 56, 62, 4);                                                   // glazing bars
          if (R() < 0.4) { x.fillStyle = "rgba(226,220,204,.85)"; x.fillRect(wx + 5, wy + 8, 62, 18 + R() * 44); }                                           // a blind part way down
          x.fillStyle = "#9a9486"; x.fillRect(wx - 12, wy + 124, 96, 9); x.fillStyle = "rgba(40,34,26,.35)"; x.fillRect(wx - 10, wy + 133, 92, 5); }
      }
      x.fillStyle = "rgba(60,50,40,.35)"; x.fillRect(0, 488, 512, 24);
    });
    wall.wrapS = THREE.RepeatWrapping;
    // a bank of seats: sixteen rows stepping up, a shadow under each step, stairways between the blocks, most seats taken
    const seats = canvas(512, 512, x => {
      x.fillStyle = "#7d8088"; x.fillRect(0, 0, 512, 512);
      const cols = ["#c9302b", "#2c5fa8", "#e8e6df", "#d9a233", "#2e7d4f", "#1b1d22", "#e07a2e", "#7a3fa0", "#3aa0b8"];
      for (let r = 0; r < 16; r++) { x.fillStyle = "rgba(20,22,28,.45)"; x.fillRect(0, r * 32 + 27, 512, 5);
        for (let c = 0; c < 32; c++) { if (c % 8 === 7) { x.fillStyle = "#a9abb0"; x.fillRect(c * 16 + 2, r * 32, 12, 27); continue; }      // a stairway
          const full = R() < 0.74; x.fillStyle = full ? "#3c3f47" : "#4a4d55"; x.fillRect(c * 16 + 2, r * 32 + 12, 12, 15);
          if (full) { x.fillStyle = cols[R() * cols.length | 0]; x.fillRect(c * 16 + 3, r * 32 + 10, 10, 13); x.fillStyle = ["#e8c4a0", "#c99873", "#8a5a3c", "#f0d2b6"][R() * 4 | 0]; x.beginPath(); x.arc(c * 16 + 8, r * 32 + 6, 4, 0, 6.283); x.fill(); if (R() < 0.3) { x.fillStyle = cols[R() * cols.length | 0]; x.fillRect(c * 16 + 4, r * 32 + 1, 8, 3); } } }
      }
    });

    seats.wrapS = THREE.RepeatWrapping;
    const mats = [new THREE.MeshStandardMaterial({ map: wall, roughness: 0.9, vertexColors: true }), new THREE.MeshStandardMaterial({ map: seats, roughness: 0.85 }), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25, vertexColors: true, side: THREE.DoubleSide })];
    this.mats.push(...mats);
    const B = [0, 1, 2].map(() => ({ pos: [], uv: [], col: [], idx: [] }));
    const quad = (b, p, u, c) => { const v0 = b.pos.length / 3; b.pos.push(...p); b.uv.push(...u); for (let i = 0; i < 4; i++) b.col.push(...c); b.idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); };
    const tints = [[1, 1, 1], [0.93, 0.86, 0.76], [0.82, 0.85, 0.88], [0.96, 0.9, 0.82], [0.78, 0.74, 0.7], [0.9, 0.78, 0.66]], roofs = [[0.36, 0.2, 0.17], [0.24, 0.25, 0.28], [0.42, 0.26, 0.2], [0.3, 0.31, 0.33]];
    const box = (b, cx, cz, ax, az, l, wd, y0, y1, c) => {      // an upright post or beam: centre, long axis, length, width
      const bx = -az, bz = ax, hl = l / 2, hw2 = wd / 2, P = (i, j) => [cx + ax * hl * i + bx * hw2 * j, cz + az * hl * i + bz * hw2 * j];
      const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
      for (let k = 0; k < 4; k++) { const a = q[k], d = q[(k + 1) % 4]; quad(b, [a[0], y0, a[1], d[0], y0, d[1], d[0], y1, d[1], a[0], y1, a[1]], [0, 0, 1, 0, 1, 1, 0, 1], c); }
      quad(b, [q[0][0], y1, q[0][1], q[1][0], y1, q[1][1], q[2][0], y1, q[2][1], q[3][0], y1, q[3][1]], [0, 0, 1, 0, 1, 1, 0, 1], c);
    };
    for (const it of list) {
      const p = it.p, m = p.length; let cx = 0, cz = 0; for (const q of p) { cx += q[0]; cz += q[1]; } cx /= m; cz /= m;
      let y0 = Infinity, yT = -Infinity; for (const q of p) { const y = world.height(q[0], q[1]); if (y < y0) y0 = y; if (y > yT) yT = y; } if (!isFinite(y0)) continue;
      const tint = tints[R() * tints.length | 0], roof = roofs[R() * roofs.length | 0];
      if (it.k === "b" && this.road) {
        // a mountain cabin: pale walls on a stone foot, and a steep red roof with deep eaves over the footprint's long axis
        let ax = 1, az = 0, best = 0; for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l > best) { best = l; ax = (d[0] - a[0]) / l; az = (d[1] - a[1]) / l; } }
        const bx = -az, bz = ax; let l0 = Infinity, l1 = -Infinity, w0 = Infinity, w1 = -Infinity;
        for (const q of p) { const u = (q[0] - cx) * ax + (q[1] - cz) * az, v = (q[0] - cx) * bx + (q[1] - cz) * bz; if (u < l0) l0 = u; if (u > l1) l1 = u; if (v < w0) w0 = v; if (v > w1) w1 = v; }
        const at = (u, v) => [cx + ax * u + bx * v, cz + az * u + bz * v], eave = yT + Math.max(2.8, it.h * 0.62), dep = w1 - w0, ridge = eave + Math.min(6, Math.max(1.8, dep * 0.42)), wm = (w0 + w1) / 2, ov = 0.7;
        const wallC = [[0.96, 0.93, 0.86], [0.9, 0.86, 0.78], [0.7, 0.52, 0.36], [0.93, 0.9, 0.84]][R() * 4 | 0], red = [[0.62, 0.17, 0.12], [0.56, 0.2, 0.14], [0.66, 0.22, 0.13], [0.5, 0.16, 0.13]][R() * 4 | 0], foot = [0.5, 0.49, 0.47];
        const c4 = [at(l0, w0), at(l1, w0), at(l1, w1), at(l0, w1)], floors = Math.max(1, Math.round((eave - yT) / 3.2));
        for (let k = 0; k < 4; k++) { const a = c4[k], d = c4[(k + 1) % 4], len = Math.hypot(d[0] - a[0], d[1] - a[1]), u = Math.max(1, Math.round(len / 9));
          quad(B[2], [a[0], y0 - 1.5, a[1], d[0], y0 - 1.5, d[1], d[0], yT + 0.7, d[1], a[0], yT + 0.7, a[1]], [0, 0, 1, 0, 1, 1, 0, 1], foot);
          quad(B[0], [a[0], yT + 0.7, a[1], d[0], yT + 0.7, d[1], d[0], eave, d[1], a[0], eave, a[1]], [0, 0, u, 0, u, floors / 2, 0, floors / 2], wallC); }
        for (const e of [l0, l1]) { const a = at(e, w0), b2 = at(e, w1), t = at(e, wm); quad(B[2], [a[0], eave, a[1], b2[0], eave, b2[1], t[0], ridge, t[1], t[0], ridge, t[1]], [0, 0, 1, 0, 1, 1, 0, 1], wallC); }      // the gables
        const drop = ov * (ridge - eave) / (dep / 2);
        for (const sgn of [-1, 1]) { const we = sgn < 0 ? w0 - ov : w1 + ov, a = at(l0 - ov, we), b2 = at(l1 + ov, we), c = at(l1 + ov, wm), d = at(l0 - ov, wm);
          quad(B[2], [a[0], eave - drop, a[1], b2[0], eave - drop, b2[1], c[0], ridge + 0.06, c[1], d[0], ridge + 0.06, d[1]], [0, 0, 1, 0, 1, 1, 0, 1], red); }
        continue;
      }
      if (it.k === "b") {
        const top = yT + it.h, floors = Math.max(1, Math.round(it.h / 3.2));
        for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m], len = Math.hypot(d[0] - a[0], d[1] - a[1]), u = Math.max(1, Math.round(len / 9));
          quad(B[0], [a[0], y0 - 1.5, a[1], d[0], y0 - 1.5, d[1], d[0], top, d[1], a[0], top, a[1]], [0, 0, u, 0, u, floors / 2, 0, floors / 2], tint); }
        const tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []), v0 = B[2].pos.length / 3;
        for (const q of p) { B[2].pos.push(q[0], top + 0.05, q[1]); B[2].uv.push(0, 0); B[2].col.push(...roof); }
        for (const t of tri) B[2].idx.push(v0 + t[0], v0 + t[1], v0 + t[2]);
        continue;
      }
      // the footprint's long side, and which long side looks at the road
      let ax = 1, az = 0, best = 0; for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l > best) { best = l; ax = (d[0] - a[0]) / l; az = (d[1] - a[1]) / l; } }
      let bx = -az, bz = ax, l0 = Infinity, l1 = -Infinity, w0 = Infinity, w1 = -Infinity;
      for (const q of p) { const u = (q[0] - cx) * ax + (q[1] - cz) * az, v = (q[0] - cx) * bx + (q[1] - cz) * bz; if (u < l0) l0 = u; if (u > l1) l1 = u; if (v < w0) w0 = v; if (v > w1) w1 = v; }
      const i = world.nearestOnPath(cx, cz), toRoad = (world.px[i] - cx) * bx + (world.pz[i] - cz) * bz;
      if (toRoad < 0) { bx = -bx; bz = -bz; const t = w0; w0 = -w1; w1 = -t; }      // now +b looks at the road
      const len = l1 - l0, dep = w1 - w0, mx = cx + ax * (l0 + l1) / 2, mz = cz + az * (l0 + l1) / 2, at = (u, v) => [mx + ax * u + bx * v, mz + az * u + bz * v];
      const grey = [0.5, 0.52, 0.55], steel = [0.62, 0.64, 0.67];
      if (it.k === "roof") {
        const top = yT + it.h, q = [at(-len / 2, w0), at(len / 2, w0), at(len / 2, w1), at(-len / 2, w1)];
        quad(B[2], [q[0][0], top, q[0][1], q[1][0], top, q[1][1], q[2][0], top, q[2][1], q[3][0], top, q[3][1]], [0, 0, 1, 0, 1, 1, 0, 1], roof);
        for (const u of [-1, 1]) for (const v of [w0 + 0.3, w1 - 0.3]) { const c = at(u * (len / 2 - 0.3), v); box(B[2], c[0], c[1], ax, az, 0.25, 0.25, y0 - 1, top, steel); }
        continue;
      }
      // a grandstand: the seats climb away from the road, a wall behind and at each end, a roof on posts over the back half
      const h = Math.max(5, it.h), front = w1, back = w0, lo = yT + 1.1, hi = yT + h * 0.72, rows = Math.max(4, Math.round(dep / 0.85)), reps = Math.max(1, Math.round(len / 16));
      { const a = at(-len / 2, front), b2 = at(len / 2, front), c = at(len / 2, back), d = at(-len / 2, back);
        quad(B[1], [a[0], lo, a[1], b2[0], lo, b2[1], c[0], hi, c[1], d[0], hi, d[1]], [0, 0, reps, 0, reps, rows / 16, 0, rows / 16], [1, 1, 1]);
        quad(B[2], [a[0], y0 - 1.5, a[1], b2[0], y0 - 1.5, b2[1], b2[0], lo, b2[1], a[0], lo, a[1]], [0, 0, 1, 0, 1, 1, 0, 1], grey);             // the front wall
        quad(B[2], [d[0], y0 - 1.5, d[1], c[0], y0 - 1.5, c[1], c[0], hi + 1.1, c[1], d[0], hi + 1.1, d[1]], [0, 0, 1, 0, 1, 1, 0, 1], grey);     // the back wall
        for (const [e, f] of [[a, d], [b2, c]]) { const v0 = B[2].pos.length / 3; B[2].pos.push(e[0], y0 - 1.5, e[1], f[0], y0 - 1.5, f[1], f[0], hi + 1.1, f[1], e[0], lo, e[1]); B[2].uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let k = 0; k < 4; k++) B[2].col.push(...grey); B[2].idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); }
        const top = yT + h, r0 = at(-len / 2 - 0.4, back - 0.5), r1 = at(len / 2 + 0.4, back - 0.5), r2 = at(len / 2 + 0.4, front * 0.35 + back * 0.65 + dep * 0.55), r3 = at(-len / 2 - 0.4, front * 0.35 + back * 0.65 + dep * 0.55);
        quad(B[2], [r0[0], top, r0[1], r1[0], top, r1[1], r2[0], top + 1.2, r2[1], r3[0], top + 1.2, r3[1]], [0, 0, 1, 0, 1, 1, 0, 1], roof);
        const np = Math.max(2, Math.round(len / 9) + 1); for (let k = 0; k < np; k++) { const c2 = at(-len / 2 + len * k / (np - 1), back + 0.2); box(B[2], c2[0], c2[1], ax, az, 0.3, 0.3, hi, top, steel); }
      }
    }
    B.forEach((b, k) => { if (!b.idx.length) return; const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2)); if (k !== 1) geo.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx); geo.computeVertexNormals(); const me = new THREE.Mesh(geo, mats[k]); me.castShadow = me.receiveShadow = true; if (k === 0) mats[k].side = THREE.DoubleSide; if (k === 1) mats[k].side = THREE.DoubleSide; this.group.add(me); });
  }
  _mesh(pos, uv, idx, mat, shadow) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this.mats[mat]); m.receiveShadow = shadow; this.group.add(m);
  }
  dispose() { if (this.street) this.street.dispose(); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.mats) { if (m.map) m.map.dispose(); m.dispose(); } this.group.removeFromParent(); }
}
