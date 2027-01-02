// Metal that bends and comes off, for the demolition derby (js/derby.js). The rules of what is hurt are in js/derby-core.js;
// this only shows them, from the log a Damage keeps, so any screen that has the log can draw the same wreck.
//
// A rig's drawn body is taken apart once, at the start: its triangles are thinned to a budget, cut along the lines where
// panels meet (hood, doors, fenders, bumpers, tailgate), and its big flat pieces divided so they have somewhere to fold.
// Everything still sits in the same few buffers, so ten panels cost nothing until one works loose. A hit then pushes the
// points near it the way the blow went, unevenly, and works out their shading again. What moves on its own (axles, a
// shield, a face, a turret) is left as the rig's model has it.
import * as THREE from "../vendor/three.module.min.js";
import { thin, thinReady } from "./lighter.js";
import { folds } from "./derby-core.js";

const LEAVE = /^(Axle|Link|Arms|Coil|Shield|Rams|Guns|Minis|Hatch|Passenger|Fan|Skirts|Wing|Lids|Mouth|Eye|Buck|Drum|Cable|Hook|Turret|Gun|Track|Wheel|Sprocket|Idler|Barrel|Muzzle)/;
const HULL = 0, NAMES = ["", "bumperF", "bumperR", "hood", "trunk", "fenderFL", "fenderFR", "doorL", "doorR", "fenderRL", "fenderRR"];
// a cheap noise that depends only on the place, so two points drawn on top of each other always move together
const noise = (x, y, z, k) => { const s = Math.sin(Math.round(x * 90) * 12.9898 + Math.round(y * 90) * 78.233 + Math.round(z * 90) * 37.719 + k * 53.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
// and one that changes slowly over the metal, for folds rather than crumbs
const fold = (x, y, z, k) => Math.sin(x * 9.1 + k * 2.1 + z * 5.3) * 0.5 + Math.sin(y * 13.7 + z * 11.3 + k) * 0.35 + Math.sin((x + y) * 21 + k * 3.7) * 0.15;

class Pool {
  constructor(mat, kind, merged) { this.mat = mat; this.kind = kind; this.merged = merged; this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = []; this.tag = []; this.useUv = !merged && !!mat.map; }
  get n() { return this.pos.length / 3; }
  mid(a, b, t) {
    const P = this.pos, N = this.nor, C = this.col, U = this.uv, i = this.n; for (let k = 0; k < 3; k++) { P.push(P[a * 3 + k] + (P[b * 3 + k] - P[a * 3 + k]) * t); N.push(N[a * 3 + k] + (N[b * 3 + k] - N[a * 3 + k]) * t); C.push(C[a * 3 + k] + (C[b * 3 + k] - C[a * 3 + k]) * t); }
    if (this.useUv) for (let k = 0; k < 2; k++) U.push(U[a * 2 + k] + (U[b * 2 + k] - U[a * 2 + k]) * t); return i;
  }
  // Everything of the hull inside a box becomes a panel, cut along the box's sides.
  carve(box, tag) {
    const P = this.pos, idx = this.idx, tags = this.tag, outI = [], outT = [], cuts = new Map(), n0 = idx.length / 3;
    const cut = (a, b, ax, at) => { const key = a < b ? a + "," + b + "," + ax + "," + at : b + "," + a + "," + ax + "," + at; let i = cuts.get(key); if (i == null) { const pa = P[a * 3 + ax], pb = P[b * 3 + ax]; i = this.mid(a, b, (at - pa) / (pb - pa)); P[i * 3 + ax] = at; cuts.set(key, i); } return i; };
    for (let t = 0; t < n0; t++) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2]; let miss = tags[t] !== HULL;
      for (let k = 0; k < 3 && !miss; k++) { const u = P[a * 3 + k], v = P[b * 3 + k], w = P[c * 3 + k]; miss = Math.max(u, v, w) <= box[k][0] + 1e-4 || Math.min(u, v, w) >= box[k][1] - 1e-4; }
      if (miss) { outI.push(a, b, c); outT.push(tags[t]); continue; }
      let poly = [a, b, c];
      for (let k = 0; k < 3 && poly.length > 2; k++) for (let s = 0; s < 2 && poly.length > 2; s++) {
        const at = box[k][s], sg = s ? -1 : 1; if (!isFinite(at)) continue; const inn = [], out = [];
        for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], dp = (P[p * 3 + k] - at) * sg, dq = (P[q * 3 + k] - at) * sg; if (dp >= -1e-5) inn.push(p); if (dp <= 1e-5) out.push(p); if (dp > 1e-5 && dq < -1e-5 || dp < -1e-5 && dq > 1e-5) { const m = cut(p, q, k, at); inn.push(m); out.push(m); } }
        for (let i = 1; i + 1 < out.length; i++) { outI.push(out[0], out[i], out[i + 1]); outT.push(HULL); } poly = inn;
      }
      for (let i = 1; i + 1 < poly.length; i++) { outI.push(poly[0], poly[i], poly[i + 1]); outT.push(tag); }
    }
    this.idx = outI; this.tag = outT;
  }
  // Long edges are halved until none is longer than `max`: whether an edge is cut depends on the edge alone, so neighbours agree.
  // skin(x, y, z): how fine it has to be there, for `max` 1: the ends fold most, the roof least, and seats and floors keep
  // their big triangles (Infinity).
  divide(max, cap, skin) {
    for (let pass = 0; pass < 5; pass++) {
      const P = this.pos, idx = this.idx, I = [], T = [], mids = new Map(), m2 = max * max * 0.999; let any = false; if (idx.length / 3 > cap) return;
      const half = (a, b) => { const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2]; const l2 = dx * dx + dy * dy + dz * dz; if (l2 <= m2) return -1; const f = skin((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2); if (l2 <= m2 * f * f) return -1; const k = a < b ? a * 1048576 + b : b * 1048576 + a; let i = mids.get(k); if (i == null) { i = this.mid(a, b, 0.5); mids.set(k, i); } return i; };
      for (let t = 0; t < idx.length / 3; t++) {
        const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], ab = half(a, b), bc = half(b, c), ca = half(c, a), g = this.tag[t], put = (x, y, z) => { I.push(x, y, z); T.push(g); };
        if (ab < 0 && bc < 0 && ca < 0) { put(a, b, c); continue; } any = true;
        if (ab >= 0 && bc >= 0 && ca >= 0) { put(a, ab, ca); put(ab, b, bc); put(ca, bc, c); put(ab, bc, ca); }
        else if (ab >= 0 && bc >= 0) { put(ab, b, bc); put(a, ab, bc); put(a, bc, c); } else if (bc >= 0 && ca >= 0) { put(bc, c, ca); put(b, bc, ca); put(b, ca, a); } else if (ca >= 0 && ab >= 0) { put(ca, a, ab); put(c, ca, ab); put(c, ab, b); }
        else if (ab >= 0) { put(a, ab, c); put(ab, b, c); } else if (bc >= 0) { put(b, bc, a); put(bc, c, a); } else { put(c, ca, b); put(ca, a, b); }
      }
      this.idx = I; this.tag = T; if (!any) return;
    }
  }
}

const tri = q => { q = q / 4 - Math.floor(q / 4); return q < 0.5 ? 1 - 4 * q : 4 * q - 3; }, soft = (x, a, b) => { x = (x - a) / (b - a); return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };      // a crease and the next one back; a smooth step
const PLEAT = 0.17, TENT = 0.55;      // m from a crease to where the sheet bulges next; how much of the folding stands up as one tent and not as pleats

export { thinReady as wreckReady };

export class Wreck {
  // o: { triangles: budget for the body, wheel: for each wheel, merged: few plain materials (a rival) or the rig's own (yours), fold: longest edge }
  constructor(rig, veh, model, scrap, o) {
    this.rig = rig; this.v = veh; this.model = model; this.scrap = scrap; this.o = o; this.state = {}; this.panels = []; this.bend = [0, 0, 0, 0]; this.gone = [false, false, false, false]; this.pocks = 0; this.char = 0; this.seed = (rig.id.length * 1.7) % 6; this.old = []; this.time = 0; this.was = { view: model.view, seen: [], wheels: [], mats: [] };
    const shell = this.shell = model.body.children.find(c => c.name === "Body") || model.body; this.zShift = 0.49 * (veh.a + veh.b) - veh.a;
    model.view = undefined;      // (its own distance models and mirror would put the whole body back)
    this._take(shell); this._wheels(); this._cut(); this._guts(); this._build();
  }
  // vehicle axes, from the centre of mass -> the shell's own
  _in(p) { return [p[0], p[1] - this.shell.position.y, p[2] - this.zShift]; }

  _take(shell) {
    const list = [], pools = this.pools = new Map(); shell.updateMatrix(); const root = shell === this.model.body ? new THREE.Matrix4() : shell.matrix.clone().invert(); let total = 0;
    const walk = (o, m, top) => { if (!top && (LEAVE.test(o.name) || !o.visible)) return; if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.geometry.attributes.position) { list.push([o, m]); total += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } for (const c of o.children) { c.updateMatrix(); walk(c, m.clone().multiply(c.matrix), false); } };
    for (const c of this.model.body.children) { c.updateMatrix(); walk(c, root.clone().multiply(c.matrix), c === shell); }
    const keep = Math.min(1, this.o.triangles / total), v = new THREE.Vector3(), nm = new THREE.Matrix3(), c0 = new THREE.Color();
    for (const [o, m] of list) {
      const g = o.geometry, mat = o.material, idx = thin(g, keep, this.o.merged ? 0.09 : 0.02), glass = mat.name === "Glass" || mat.transparent && mat.opacity < 0.9, lamp = !!mat.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0.05;
      const own = !this.o.merged || lamp || !!mat.map || glass, gloss = mat.metalness > 0.45 || mat.clearcoat > 0.2, key = own ? mat.uuid : gloss ? "gloss" : "matte";
      if (!pools.has(key)) pools.set(key, new Pool(own ? mat : null, glass ? "glass" : lamp ? "lamp" : gloss ? "gloss" : "matte", !own)); const p = pools.get(key), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, base = p.n, map = new Int32Array(P.count).fill(-1);
      nm.getNormalMatrix(m); const flip = m.determinant() < 0; if (own || !mat.color) c0.setRGB(1, 1, 1); else c0.copy(mat.color); let n = base;
      for (const i of idx) if (map[i] < 0) {
        map[i] = n++; v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m); p.pos.push(v.x, v.y, v.z); if (N) v.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize(); else v.set(0, 1, 0); p.nor.push(v.x, v.y, v.z);
        const k = C && mat.vertexColors; p.col.push(c0.r * (k ? C.getX(i) : 1), c0.g * (k ? C.getY(i) : 1), c0.b * (k ? C.getZ(i) : 1)); if (p.useUv) p.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      }
      for (let i = 0; i + 2 < idx.length; i += 3) { p.idx.push(map[idx[i]], map[idx[i + (flip ? 2 : 1)]], map[idx[i + (flip ? 1 : 2)]]); p.tag.push(HULL); }
      this.old.push(o); this.was.seen.push([o, o.visible, o.layers.mask]); o.visible = false; if (o.children.length) { o.visible = true; o.layers.disableAll(); }
    }
  }
  _wheels() {      // the same points, fewer triangles
    const seen = new Map(); let total = 0; const W = this.model.wheels[0]; if (!W) return; W.spin.traverse(o => { if (o.isMesh) total += (o.geometry.index ? o.geometry.index.count : 0) / 3; }); const keep = this.o.wheel / (total || 1); if (keep >= 0.95) return;
    for (const w of this.model.wheels) w.spin.traverse(o => { if (!o.isMesh || !o.geometry.index) return; let g = seen.get(o.geometry); if (!g) { const s = o.geometry; g = new THREE.BufferGeometry(); for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(new THREE.BufferAttribute(thin(s, keep, 0.02), 1)); g.boundingSphere = s.boundingSphere; g.boundingBox = s.boundingBox; seen.set(s, g); } this.was.wheels.push([o, o.geometry]); o.geometry = g; });
    this.thinned = [...seen.values()];
  }
  _cut() {
    const r = this.rig, w = r.w / 2, wb = r.wb, zF = -(0.49 * wb + r.fo), zR = 0.51 * wb + r.ro, fa = -0.49 * wb, ra = 0.51 * wb, tr = r.tire * 0.0127, scr = fa + r.ws, I = Infinity, low = r.clr + 0.02;
    const top = low + (r.hood - low) * 0.52, belt = r.belt || r.hood, dF = Math.min(0.26, r.fo * 0.45), dR = Math.min(0.24, r.ro * 0.4), door0 = Math.max(scr + 0.12, fa + tr + 0.12), door1 = Math.max(door0 + 0.5, Math.min(ra - tr - 0.02, door0 + 1.15));
    const boxes = this.boxes = { bumperF: [[-I, I], [-I, top], [-I, zF + dF]], bumperR: [[-I, I], [-I, top], [zR - dR, I]], hood: [[-w * 0.74, w * 0.74], [r.hood - 0.17, I], [zF + dF * 0.5, Math.max(scr - 0.06, zF + 0.5)]], trunk: [[-w * 0.8, w * 0.8], [top, Math.max(belt + 0.04, top + 0.2)], [zR - 0.2, I]],
      fenderFL: [[-I, -w * 0.74], [top * 0.8, r.hood + 0.2], [zF + dF, door0]], fenderFR: [[w * 0.74, I], [top * 0.8, r.hood + 0.2], [zF + dF, door0]], doorL: [[-I, -w * 0.78], [low + 0.12, belt], [door0, door1]], doorR: [[w * 0.78, I], [low + 0.12, belt], [door0, door1]],
      fenderRL: [[-I, -w * 0.76], [top * 0.8, belt], [door1, zR - 0.2]], fenderRR: [[w * 0.76, I], [top * 0.8, belt], [door1, zR - 0.2]] };
    const skin = (x, y, z) => { if (y < low + 0.1) return I; const end = z < zF + 0.8 || z > zR - 0.6, out = Math.abs(x) > w * 0.72; return y > belt + 0.1 && y > r.hood ? out || y > r.roof - 0.2 ? 3.2 : I : z < zF + 0.35 || z > zR - 0.3 || end && out ? 1 : y > r.hood - 0.16 && z < scr ? 1.5 : out ? 1.8 : I; };
    for (const p of this.pools.values()) { for (let k = 1; k < NAMES.length; k++) p.carve(boxes[NAMES[k]], k); if (p.kind !== "glass" && p.kind !== "lamp") p.divide(this.o.fold, this.o.triangles * 1.6, skin); }
  }
  // What shows when a panel has gone: an engine and a radiator, a dark floor under them.
  _guts() {
    const r = this.rig, w = r.w, wb = r.wb, p = this.pools.get("matte") || new Pool(null, "matte", true); this.pools.set("matte", p); if (r.type === "pod" || r.id === "red-bull-rb1" || r.id === "dune-buggy") return;
    const zF = -(0.49 * wb + r.fo), fa = -0.49 * wb, scr = fa + r.ws, low = r.clr + 0.14, box = (x0, x1, y0, y1, z0, z1, c) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), b = p.n; p.pos.push(...g.attributes.position.array); p.nor.push(...g.attributes.normal.array); for (let i = 0; i < 24; i++) p.col.push(...c); for (const i of g.index.array) p.idx.push(b + i); for (let i = 0; i < 12; i++) p.tag.push(HULL); g.dispose(); };
    const dark = [0.012, 0.012, 0.013], iron = [0.06, 0.058, 0.055], alu = [0.24, 0.24, 0.235], h = r.hood - 0.24, zs = Math.max(scr - 0.12, zF + 0.6);
    box(-w * 0.34, w * 0.34, low, low + 0.05, zF + 0.3, zs, dark); box(-w * 0.36, w * 0.36, low, r.hood - 0.14, zs, zs + 0.05, dark);
    if (r.ev) box(-w * 0.3, w * 0.3, low + 0.05, h, zF + 0.42, zs - 0.15, iron); else {
      box(-w * 0.27, w * 0.27, low + 0.1, h, zF + 0.27, zF + 0.32, alu); box(-0.27, 0.27, low + 0.05, h - 0.1, fa - 0.18, Math.min(zs - 0.06, fa + 0.5), iron); box(-0.2, -0.06, h - 0.1, h - 0.02, fa - 0.12, Math.min(zs - 0.1, fa + 0.42), alu); box(0.06, 0.2, h - 0.1, h - 0.02, fa - 0.12, Math.min(zs - 0.1, fa + 0.42), alu); box(w * 0.22, w * 0.32, low + 0.2, h - 0.05, fa + 0.1, fa + 0.34, dark); }
  }
  _build() {
    const group = this.group = new THREE.Group(); group.name = "Wreck"; this.shell.add(group); this.parts = []; this.mats = []; const env = this.o.env || null;
    for (const p of this.pools.values()) {
      if (!p.idx.length) continue; let mat = p.mat;
      if (!mat) { mat = p.kind === "gloss" ? new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.38, envMapIntensity: 1.2 }) : new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.08 }); if (env) mat.envMap = env; this.mats.push(mat); }
      else this.was.mats.push([mat, mat.side, mat.shadowSide, mat.vertexColors]);
      if (p.kind !== "glass") { mat.side = THREE.DoubleSide; mat.shadowSide = THREE.DoubleSide; } mat.vertexColors = true; mat.needsUpdate = true;
      const at = { position: new THREE.BufferAttribute(new Float32Array(p.pos), 3), normal: new THREE.BufferAttribute(new Float32Array(p.nor), 3), color: new THREE.BufferAttribute(new Float32Array(p.col), 3) }; if (p.useUv) at.uv = new THREE.BufferAttribute(new Float32Array(p.uv), 2); for (const k in at) at[k].setUsage(THREE.DynamicDrawUsage);
      const part = { kind: p.kind, mat, at, idx: new Uint32Array(p.idx), tag: new Uint8Array(p.tag), rest: new Float32Array(p.pos), nor: new Float32Array(p.nor), hue: new Float32Array(p.col), whole: p.kind === "glass" ? new Uint32Array(p.idx) : null, loose: new Map() }; part.mesh = this._mesh(part, HULL); group.add(part.mesh); this.parts.push(part);
    }
    // whatever still uses the rig's own materials needs a colour per point too
    const mine = new Set(this.parts.map(p => p.mat)); this.model.root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && mine.has(o.material) && !o.geometry.attributes.color) o.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3).fill(1), 3)); });
    this.pools = null;
  }
  get triangles() { let n = 0; for (const p of this.parts) n += p.idx.length / 3; return n; }
  _pick(part, want) { const { idx, tag } = part, out = []; for (let t = 0; t < tag.length; t++) if (want(tag[t])) out.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); return new Uint32Array(out); }
  _mesh(part, tag) {      // the hull and every panel still on it, or one panel
    const g = new THREE.BufferGeometry(); for (const k in part.at) g.setAttribute(k, part.at[k]); g.setIndex(new THREE.BufferAttribute(this._pick(part, tag === HULL ? t => !this.state[NAMES[t]] : t => t === tag), 1)); if (!g.index.count) { g.dispose(); if (tag !== HULL) return null; }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), this.rig.wb + 2.5); const m = new THREE.Mesh(g, part.mat); m.castShadow = part.kind !== "glass"; m.receiveShadow = part.kind !== "glass"; m.renderOrder = part.kind === "glass" ? 1 : 0; return m;
  }
  _hull() { for (const p of this.parts) p.mesh.geometry.setIndex(new THREE.BufferAttribute(this._pick(p, t => !this.state[NAMES[t]]), 1)); }

  // One line of the Damage's log.
  play(e, quiet = false) {
    this.quiet = quiet;
    if (e.t === "crush") return this.crush(e, quiet); if (e.t === "part") return this.panel(e.id, e.s, e.dir, e.hard, quiet);
    if (e.t === "tire") { this.bend[e.i] = Math.max(this.bend[e.i], 0.06); if (!quiet) { const w = this.v.wheels[e.i]; this.scrap.bits(w.cx, w.cy, w.cz, 7, "rubber"); } } else if (e.t === "wheel") this.wheel(e.i, quiet);
  }
  crush(e, quiet) {
    let d = e.d; const [x, y, z] = this._in(e.at), gun = e.kind === "mini" || e.kind === "gun" || e.kind === "cannon" || e.kind === "chin" || e.kind === "wrist"; if (gun) { this.pocks += d; if (!quiet && Math.random() < 0.3) this._sparks(e, 2); if (this.pocks < 2) return; this.pocks = 0; return this._push(x, y, z, e.dir, 0.22, 0.035, 0.75, 0.3, false); }
    if (d < 0.6) return; if ((e.kind === "ram" || e.kind === "wall") && d > 2.5 && e.side !== "top") { this._crumple(x, y, z, e); d *= 0.45; }
    const R = 0.48 + Math.min(0.75, d * 0.024), deep = Math.min(0.44, 0.03 * Math.pow(d, 0.85)), blast = e.kind !== "ram" && e.kind !== "wall";
    this._push(x, y, z, e.dir, blast ? R * 1.2 : R, deep, Math.min(0.7, d * 0.03) + (blast ? 0.25 : 0), e.side === "front" || e.side === "rear" ? 0.62 : 0.3, d > 4.5); if (!quiet) this._sparks(e, Math.min(14, d));
  }
  _sparks(e, n) { this.v.toWorld(e.at[0], e.at[1], e.at[2], T3); this.scrap.sparks(T3[0], T3[1], T3[2], n); }
  // A crash folds a side of the body the way sheet metal goes: what was struck stays flat against what struck it, over the whole width they met on, and the metal
  // behind has to go somewhere. It goes up out of the hood and out of the fenders, in pleats that stay in the same place hit after hit and get steeper.
  // The line the metal is pressed to, and how far back it gives (never past the windshield), are the body's own.
  _crumple(x, y, z, e) {
    const r = this.rig, end = e.side === "front" || e.side === "rear", l = Math.hypot(e.dir[0], e.dir[2]); if (l < 0.3) return; const ux = e.dir[0] / l, uz = e.dir[2] / l, tx = -uz, tz = ux, w = r.w / 2, zF = -(0.49 * r.wb + r.fo), zR = 0.51 * r.wb + r.ro, scr = -0.49 * r.wb + r.ws;
    const way = Math.min(ux ? (ux > 0 ? x + w : w - x) / Math.abs(ux) : 9, uz ? (uz > 0 ? z - zF : zR - z) / Math.abs(uz) : 9), s0 = x * ux + z * uz - Math.max(0, way), t0 = x * tx + z * tz;      // (the hit is somewhere inside: back out to the side it came in by)
    const len = end ? e.side === "front" ? Math.max(0.5, Math.min(1.25, scr - zF - 0.1)) : 0.85 : 0.5, deep = folds(e.d) * (end ? 1 : 0.62), half = Math.max(0.3, Math.min(2.4, e.wide || 1) / 2), ease = end ? 0.5 : 0.8, belt = r.belt || r.hood, hood = e.side === "front" ? r.hood : belt, most = end ? 0.62 : 0.34, amp = PLEAT * 1.15 * Math.sqrt(deep / len);
    this._shape((sx, sy, sz, a) => {
      const s = sx * ux + sz * uz - s0; if (s >= len) return 0; const k = 1 - Math.max(0, s) / len, t = Math.abs(sx * tx + sz * tz - t0), wt = 1 - soft(t, half, half + ease), up = 1 - soft(sy, hood - 0.05, end ? hood + 0.35 : belt + 0.3); let W = wt * (end ? up : 0.18 + 0.82 * up); if (W < 0.01) return 0;
      // pleats: across the way the blow went, each leaning a little, along the metal's own length so that hit after hit finds the same ones
      const q = (end ? Math.abs(sz - (e.side === "front" ? zF : zR)) : Math.max(0, sy - r.clr)) / PLEAT, lean = Math.sin(sx * 3.1 + this.seed) * 0.35 + fold(sx * 0.35, sy * 0.3, sz * 0.2, this.seed) * 0.25, f = tri(q * 1.0 + lean), A = amp * W * Math.sqrt(k) * (s < 0.03 ? 0.35 : 1), c = deep * W * k;
      if (end) { const top = soft(sy, hood - 0.34, hood - 0.08), out = soft(Math.abs(sx) / w, 0.62, 0.95) * soft(sy, r.clr + 0.05, r.clr + 0.3), tent = Math.sin(Math.min(1, Math.max(0, s) / len) * Math.PI); a[0] = ux * c + Math.sign(sx) * out * A * (0.25 + f); a[1] = top * (A * f * (1 - TENT) + (amp * 1.5 * tent) * W * TENT); a[2] = uz * c; }
      else { a[0] = ux * (c + A * f * 0.5); a[1] = 0; a[2] = uz * (c + A * f * 0.5); }
      a[3] = (most * (0.25 + 0.75 * k) + 0.05) * (0.9 + 0.12 * f); a[4] = 0.35 * (1 - f) * W * Math.min(1, e.d / 12); return W;
    }, (sx, sy, sz) => end ? sx * ux + sz * uz - s0 < deep * 1.1 && sy < belt + 0.1 : false);
  }
  _push(x, y, z, dir, R, deep, scrape, most, glass) {
    const R2 = R * R, [dx, dy, dz] = dir;
    return this._shape((sx, sy, sz, a, px, py, pz) => {
      const ax = px - x, ay = (py - y) * 0.62, az = pz - z, r2 = ax * ax + ay * ay + az * az; if (r2 >= R2) return 0; const w = (1 - r2 / R2) ** 2; if (w < 0.004) return 0;
      const q = deep * w, k = q * (1 + 0.55 * fold(sx, sy, sz, 1)); a[0] = dx * k + (fold(sy, sz, sx, 2) * 0.34 + noise(sx, sy, sz, 1) * 0.09) * q; a[1] = dy * k + (fold(sz, sx, sy, 5) * 0.34 + noise(sx, sy, sz, 2) * 0.09) * q; a[2] = dz * k + (fold(sx, sz, sy, 8) * 0.3 + noise(sx, sy, sz, 3) * 0.09) * q;
      a[3] = most * (0.85 + 0.3 * fold(sx, sy, sz, 4)); a[4] = scrape * w * (0.62 + 0.55 * noise(sx, sy, sz, 7)); return w;
    }, glass ? () => true : null, [x, y, z]);
  }
  // Moves every point of the metal that `move` has something to say about. It is given where the point was when the rig was whole, and where it is; it answers how much it is
  // meant (0: not at all) and leaves in a: the way it goes, how far from whole it may ever be, how much paint it loses. glass(x, y, z): does a pane that moved there break?
  _shape(move, glass, from) {
    let broke = 0, bx = 0, by = 0, bz = 0; const a = MOVE;
    for (const p of this.parts) {
      const P = p.at.position.array, N = p.at.normal.array, C = p.at.color.array, S = p.rest, n = P.length / 3, moved = MOVED.length >= n ? MOVED : (MOVED = new Uint8Array(n * 2)); let any = false; moved.fill(0, 0, n);
      for (let i = 0; i < n; i++) {
        const j = i * 3, sx = S[j], sy = S[j + 1], sz = S[j + 2], w = move(sx, sy, sz, a, P[j], P[j + 1], P[j + 2]); if (!(w > 0)) continue; any = true; moved[i] = w > 0.12 ? glass && glass(sx, sy, sz) ? 2 : 1 : 1;
        let ux = P[j] + a[0] - sx, uy = P[j + 1] + a[1] - sy, uz = P[j + 2] + a[2] - sz; const l = Math.hypot(ux, uy, uz), lim = a[3]; if (l > lim) { const q = lim / l; ux *= q; uy *= q; uz *= q; }
        P[j] = sx + ux; P[j + 1] = Math.max(0.05, sy + uy); P[j + 2] = sz + uz;
        if (p.kind !== "glass") { const s = 1 - Math.max(0, Math.min(0.8, a[4])); C[j] = C[j] * s + 0.012 * (1 - s); C[j + 1] = C[j + 1] * s + 0.011 * (1 - s); C[j + 2] = C[j + 2] * s + 0.01 * (1 - s); }
      }
      if (!any) continue; p.at.position.needsUpdate = true; p.at.color.needsUpdate = true; const I = p.idx;
      if (p.kind === "glass") { if (glass) { for (let t = 0; t < I.length; t += 3) if (I[t] !== I[t + 1] && (moved[I[t]] === 2 || moved[I[t + 1]] === 2 || moved[I[t + 2]] === 2)) { { const q = I[t] * 3; bx = S[q]; by = S[q + 1]; bz = S[q + 2]; } I[t + 1] = I[t + 2] = I[t]; broke++; } this.reglaze = true; } continue; }
      // the shading of what moved, from the triangles that touch it
      for (let i = 0; i < n; i++) if (moved[i]) N[i * 3] = N[i * 3 + 1] = N[i * 3 + 2] = 0;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2]; if (!moved[a] && !moved[b] && !moved[c]) continue; const A = a * 3, B = b * 3, D = c * 3, ex = P[B] - P[A], ey = P[B + 1] - P[A + 1], ez = P[B + 2] - P[A + 2], fx = P[D] - P[A], fy = P[D + 1] - P[A + 1], fz = P[D + 2] - P[A + 2], qx = ey * fz - ez * fy, qy = ez * fx - ex * fz, qz = ex * fy - ey * fx;
        if (moved[a]) { N[A] += qx; N[A + 1] += qy; N[A + 2] += qz; } if (moved[b]) { N[B] += qx; N[B + 1] += qy; N[B + 2] += qz; } if (moved[c]) { N[D] += qx; N[D + 1] += qy; N[D + 2] += qz; }
      }
      for (let i = 0; i < n; i++) if (moved[i]) { const j = i * 3, l = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; N[j] /= l; N[j + 1] /= l; N[j + 2] /= l; } p.at.normal.needsUpdate = true;
    }
    if (broke && this.reglaze) { this.reglaze = false; for (const p of this.parts) if (p.kind === "glass") p.mesh.geometry.setIndex(new THREE.BufferAttribute(this._pick(p, t => !this.state[NAMES[t]]), 1)); if (from) [bx, by, bz] = from; if (!this.quiet) { this.v.toWorld(bx, by + this.shell.position.y, bz + this.zShift, T3); this.scrap.bits(T3[0], T3[1] + 0.2, T3[2], 9, "glass"); } }
  }
  // A panel works loose (1), hanging by what still holds it, or comes away (2).
  panel(id, s, dir, hard = 5, quiet = false) {
    const was = this.state[id] || 0; if (s <= was) return; this.state[id] = s; const tag = NAMES.indexOf(id), b = this.boxes[id];
    if (s === 1) {
      const h = HINGE[id], fin = (v, d) => isFinite(v) ? v : d, w = this.rig.w / 2, zF = -(0.49 * this.rig.wb + this.rig.fo), zR = 0.51 * this.rig.wb + this.rig.ro, lo = [fin(b[0][0], -w), fin(b[1][0], this.rig.clr), fin(b[2][0], zF)], hi = [fin(b[0][1], w), fin(b[1][1], this.rig.hood), fin(b[2][1], zR)], at = h.at.map((k, i) => lo[i] + (hi[i] - lo[i]) * k);
      const g = new THREE.Group(); g.position.set(...at); let n = 0; for (const p of this.parts) { const m = this._mesh(p, tag); if (m) { m.position.set(-at[0], -at[1], -at[2]); g.add(m); n++; } } this.group.add(g); this.panels.push({ id, g, h, a: 0, va: 0, to: h.open * (0.55 + Math.random() * 0.6), n }); this._hull(); return;
    }
    const k = this.panels.findIndex(q => q.id === id); let from = null; if (k >= 0) { from = this.panels[k]; this.panels.splice(k, 1); } else this._hull();
    // its own copy, as bent as it was, thrown clear
    const piece = new THREE.Group(), c = [0, 0, 0]; let n = 0; const got = [];
    for (const p of this.parts) { const idx = this._pick(p, t => t === tag); if (!idx.length) continue; got.push([p, idx]); for (const i of idx) { c[0] += p.at.position.array[i * 3]; c[1] += p.at.position.array[i * 3 + 1]; c[2] += p.at.position.array[i * 3 + 2]; n++; } }
    if (from) { this.group.remove(from.g); from.g.traverse(o => o.geometry && o.geometry.dispose()); }
    if (n < 30 || quiet) return; c[0] /= n; c[1] /= n; c[2] /= n;
    for (const [p, idx] of got) { const map = new Map(), g = new THREE.BufferGeometry(), I = new Uint32Array(idx.length); idx.forEach((v, i) => { if (!map.has(v)) map.set(v, map.size); I[i] = map.get(v); }); for (const a in p.at) { const s0 = p.at[a], z = s0.itemSize, out = new Float32Array(map.size * z); for (const [v, i] of map) for (let q = 0; q < z; q++) out[i * z + q] = s0.array[v * z + q] - (a === "position" ? c[q] : 0); g.setAttribute(a, new THREE.BufferAttribute(out, z)); } g.setIndex(new THREE.BufferAttribute(I, 1)); const m = new THREE.Mesh(g, p.mat); m.castShadow = true; m.receiveShadow = true; piece.add(m); }
    const v = this.v, m = v.m, w = v.toWorld(c[0], c[1] + this.shell.position.y, c[2] + this.zShift, [0, 0, 0]), out = [c[0] / this.rig.w * 2.4, 0, c[2] / this.rig.wb * 1.6], push = Math.min(5, 1.2 + hard * 0.14), wx = m[0] * out[0] + m[6] * out[2], wz = m[2] * out[0] + m[8] * out[2];
    piece.quaternion.copy(this.model.body.quaternion); this.scrap.add(piece, w, [v.v[0] * 0.75 + wx * push, 1.5 + Math.random() * 2 + push * 0.4, v.v[2] * 0.75 + wz * push], 0.05);
  }
  wheel(i, quiet) {
    if (this.gone[i]) return; this.gone[i] = true; const W = this.model.wheels[i]; if (!W) return; W.g.visible = false; if (quiet) return; const v = this.v, wh = v.wheels[i], sx = Math.sign(wh.lx), m = v.m, g = new THREE.Group(), s = W.spin.clone(true); W.g.updateMatrixWorld(true); s.position.set(0, 0, 0); g.add(s); g.quaternion.copy(W.g.quaternion);
    this.scrap.add(g, [wh.cx, wh.cy, wh.cz], [v.v[0] * 0.8 + m[0] * sx * 3, 2.5, v.v[2] * 0.8 + m[2] * sx * 3], v.rig.tireW ? v.rig.tireW * 0.0127 : 0.14, true);
  }
  // ---------------------------------------------------------------- put right again (js/harm.js; a derby never does)
  // The metal goes back a part of the way to how it was: k of what is left, 1 for all of it.
  heal(k) {
    for (const p of this.parts) { for (const [a, b] of [[p.at.position, p.rest], [p.at.normal, p.nor], [p.at.color, p.hue]]) { const A = a.array; for (let i = 0; i < A.length; i++) A[i] += (b[i] - A[i]) * k; a.needsUpdate = true; } }
    if (k >= 1) for (const p of this.parts) if (p.whole) { p.idx.set(p.whole); p.mesh.geometry.setIndex(new THREE.BufferAttribute(this._pick(p, t => !this.state[NAMES[t]]), 1)); }
  }
  // One panel is straightened, or a new one is hung.
  mend(id) {
    const tag = NAMES.indexOf(id), k = this.panels.findIndex(q => q.id === id); if (k >= 0) { const q = this.panels.splice(k, 1)[0]; this.group.remove(q.g); q.g.traverse(o => o.geometry && o.geometry.dispose()); } delete this.state[id];
    for (const p of this.parts) { let any = false; for (let t = 0; t < p.tag.length; t++) if (p.tag[t] === tag) { any = true; for (let q = t * 3; q < t * 3 + 3; q++) { if (p.whole) p.idx[q] = p.whole[q]; const j = p.idx[q] * 3; for (let i = j; i < j + 3; i++) { p.at.position.array[i] = p.rest[i]; p.at.normal.array[i] = p.nor[i]; p.at.color.array[i] = p.hue[i]; } } } if (any) for (const a of ["position", "normal", "color"]) p.at[a].needsUpdate = true; }
    this._hull();
  }
  // A panel opened for somebody to work under it, and shut again as it was. loose: it is to go on hanging loose, as it did before. Gives back whether it is open.
  prop(id, on, loose) {
    let q = this.panels.find(q => q.id === id); if (on) { if (this.state[id] === 2) return false; if (!q) { this.panel(id, 1, null, 5, true); q = this.panels.find(q => q.id === id); if (!q) return false; q.ours = true; } if (q.was === undefined) q.was = q.to; q.to = q.h.open * 1.66; return true; }
    if (!q || q.was === undefined) return false; if (loose || !q.ours) { q.to = loose && q.ours ? q.h.open : q.was; q.was = undefined; q.ours = false; return false; } q.to = 0; if (Math.abs(q.a) > 0.05) return true;
    this.panels.splice(this.panels.indexOf(q), 1); this.group.remove(q.g); q.g.traverse(o => o.geometry && o.geometry.dispose()); delete this.state[id]; this._hull(); return false;
  }
  wheelBack(i) { this.bend[i] = 0; if (!this.gone[i]) return; this.gone[i] = false; if (this.model.wheels[i]) this.model.wheels[i].g.visible = true; }
  // What it looks like now, to be put back a little later (js/replay.js). into: an older one, whose arrays are used again.
  save(into) {
    const o = into || { parts: this.parts.map(p => ({ pos: new Float32Array(p.at.position.array.length), nor: new Float32Array(p.at.normal.array.length), col: new Float32Array(p.at.color.array.length), idx: p.whole ? new Uint32Array(p.idx.length) : null })) };
    this.parts.forEach((p, i) => { const q = o.parts[i]; q.pos.set(p.at.position.array); q.nor.set(p.at.normal.array); q.col.set(p.at.color.array); if (q.idx) q.idx.set(p.idx); }); o.state = { ...this.state }; o.bend = this.bend.slice(); o.gone = this.gone.slice(); o.pocks = this.pocks; o.char = this.char; return o;
  }
  get whole() { return { parts: this.parts.map(p => ({ pos: p.rest, nor: p.nor, col: p.hue, idx: p.whole })), state: {}, bend: [0, 0, 0, 0], gone: [false, false, false, false], pocks: 0, char: 0 }; }
  load(o) {
    this.parts.forEach((p, i) => { const q = o.parts[i]; for (const [a, b] of [[p.at.position, q.pos], [p.at.normal, q.nor], [p.at.color, q.col]]) { a.array.set(b); a.needsUpdate = true; } if (q.idx) p.idx.set(q.idx); });
    for (const q of this.panels) { this.group.remove(q.g); q.g.traverse(m => m.geometry && m.geometry.dispose()); } this.panels = []; this.state = {}; for (const id in o.state) if (o.state[id] === 2) this.state[id] = 2; for (const id in o.state) if (o.state[id] === 1) this.panel(id, 1, null, 5, true); this._hull();
    for (let i = 0; i < 4; i++) if (this.gone[i] && !o.gone[i]) this.wheelBack(i); this.bend = o.bend.slice(); this.pocks = o.pocks; this.char = o.char;
  }
  // The model exactly as it was before any of this, with its own distance shapes again.
  restore() {
    for (let i = 0; i < 4; i++) this.wheelBack(i); this.dispose(); const W = this.was; for (const [o, v, m] of W.seen) { o.visible = v; o.layers.mask = m; } for (const [o, g] of W.wheels) o.geometry = g;
    for (const [m, a, b, c] of W.mats) { m.side = a; m.shadowSide = b; m.vertexColors = c; m.needsUpdate = true; } this.model.view = W.view;
  }
  // A dead rig is left darker, for a burnt one.
  burn(dt) { if (this.char > 0.55) return; const k = dt * 0.05; this.char += k; this._charT = (this._charT || 0) + dt; if (this._charT < 0.5) return; const q = 1 - 0.05 * this._charT; this._charT = 0; for (const p of this.parts) if (p.kind !== "glass") { const C = p.at.color.array, S = p.rest, front = this.o.engine === "rear" ? 1 : -1; for (let j = 0; j < C.length; j += 3) { const f = Math.max(0, Math.min(1, 0.35 + S[j + 2] * front * 0.5)); const s = 1 - (1 - q) * f; C[j] *= s; C[j + 1] *= s; C[j + 2] *= s; } p.at.color.needsUpdate = true; } }
  // Each frame, after the model has been set in its place: loose panels swing with the rig, bent wheels lean.
  update(dt) {
    const v = this.v, W = this.model.wheels; const ax = (v.v[0] - (this._vx || 0)) / Math.max(dt, 1e-3), az = (v.v[2] - (this._vz || 0)) / Math.max(dt, 1e-3), ay = (v.v[1] - (this._vy || 0)) / Math.max(dt, 1e-3); this._vx = v.v[0]; this._vy = v.v[1]; this._vz = v.v[2]; const m = v.m, fore = -(ax * m[6] + az * m[8]), side = ax * m[0] + az * m[2];
    for (const p of this.panels) { const h = p.h, lift = p.id === "hood" ? Math.min(1.1, Math.max(0, v.fwdSpeed) * 0.035) : 0, jolt = Math.max(-60, Math.min(60, (h.axis === 1 ? fore * Math.sign(h.open) : ay) + side * 0.2)); p.va += ((p.to * (1 + lift) - p.a) * 90 - p.va * 5 - jolt * 0.9 * Math.sign(h.open)) * Math.min(dt, 0.03); p.a += p.va * Math.min(dt, 0.03); const lo = Math.min(0, h.open * 1.7), hi = Math.max(0, h.open * 1.7); if (p.a < lo) { p.a = lo; p.va *= -0.3; } else if (p.a > hi) { p.a = hi; p.va *= -0.3; } p.g.rotation.set(h.axis === 0 ? p.a : 0, h.axis === 1 ? p.a : 0, h.axis === 2 ? p.a : 0); }
    for (let i = 0; i < 4; i++) if (this.bend[i] && W[i] && !this.gone[i]) W[i].g.quaternion.multiply(Q1.setFromAxisAngle(Z1, this.bend[i] * (i % 2 ? 1 : -1)));
  }
  dispose() { for (const p of this.parts) { p.mesh.geometry.dispose(); } for (const q of this.panels) q.g.traverse(o => o.geometry && o.geometry.dispose()); for (const m of this.mats) m.dispose(); if (this.thinned) for (const g of this.thinned) g.dispose(); this.group.removeFromParent(); }
}
let MOVED = new Uint8Array(4096); const MOVE = [0, 0, 0, 0, 0]; const T3 = [0, 0, 0], Q1 = new THREE.Quaternion(), Z1 = new THREE.Vector3(0, 0, 1);
// What a loose panel hangs from: a place in its own box (0 to 1), the axis it turns about, and how far it opens.
const HINGE = { hood: { at: [0.5, 0.5, 1], axis: 0, open: 0.5 }, trunk: { at: [0.5, 0, 0], axis: 0, open: 0.7 }, doorL: { at: [0, 0.5, 0], axis: 1, open: -0.7 }, doorR: { at: [1, 0.5, 0], axis: 1, open: 0.7 }, bumperF: { at: [0, 1, 0.5], axis: 2, open: -0.17 }, bumperR: { at: [1, 1, 0.5], axis: 2, open: 0.17 },
  fenderFL: { at: [0.5, 1, 1], axis: 1, open: 0.16 }, fenderFR: { at: [0.5, 1, 1], axis: 1, open: -0.16 }, fenderRL: { at: [0.5, 1, 0], axis: 1, open: -0.16 }, fenderRR: { at: [0.5, 1, 0], axis: 1, open: 0.16 } };

// A tank: nothing in the pit folds its plate, and its turret and tracks must go on turning, so it keeps the model it came
// with. A hit throws sparks, and js/tank-model.js draws a thrown track as gone.
export class Hull {
  constructor(rig, veh, model, scrap) { this.v = veh; this.scrap = scrap; this.parts = []; this.panels = []; this.triangles = 0; }
  play(e, quiet = false) { if (quiet || e.t !== "crush" || !(e.d > 3)) return; const p = this.v.toWorld(e.at[0], e.at[1], e.at[2], [0, 0, 0]); this.scrap.sparks(p[0], p[1], p[2], Math.min(8, 2 + e.d * 0.2 | 0)); }
  burn() {}
  heal() {}
  mend() {}
  prop() { return false; }
  wheelBack() {}
  restore() {}
  update() {}
  dispose() {}
}
// Everything lying about: panels and wheels that fall, tumble and stay where they land (the oldest go first), kicked along by
// whoever drives over them, and small bits of glass, rubber and sparks.
export class Scrap {
  constructor(scene, pit, parts, max = 26) { this.scene = scene; this.pit = pit; this.parts = parts; this.max = max; this.list = []; this.n = 0; }
  add(o, p, v, thick, round = false) {
    const box = new THREE.Box3(), size = new THREE.Vector3(); o.position.set(0, 0, 0); const q = o.quaternion.clone(); o.quaternion.identity(); box.setFromObject(o); box.getSize(size); o.quaternion.copy(q); const ax = size.x <= size.y && size.x <= size.z ? 0 : size.y <= size.z ? 1 : 2;
    o.position.set(p[0], p[1], p[2]); this.scene.add(o); this.list.push({ n: ++this.n, o, p: o.position, v, w: [(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 9], thick: Math.max(thick, [size.x, size.y, size.z][ax] / 2), big: Math.max(size.x, size.y, size.z) / 2, ax, still: false, round, t: 0 });
    while (this.list.length > this.max) this._drop(this.list.shift());
  }
  // Everything that has come off since there were n pieces is taken away again: it is about to come off once more (js/replay.js).
  since(n) { for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].n > n) this._drop(this.list.splice(i, 1)[0]); }
  // One lying near p is picked up and put back on: a wheel, or a piece of the body.
  pick(p, round) { let k = -1, far = 12; this.list.forEach((s, i) => { const d = Math.hypot(s.p.x - p[0], s.p.z - p[2]); if (!!s.round === round && d < far) { far = d; k = i; } }); if (k >= 0) this._drop(this.list.splice(k, 1)[0]); }
  _drop(s) { this.scene.remove(s.o); s.o.traverse(o => { if (o.isMesh && !s.round) o.geometry.dispose(); }); }
  update(dt, cars) {
    const pit = this.pit;      // (its floor: one height, or the ground of a trail under each piece)
    for (const s of this.list) {
      const y0 = pit.floor ? s.still ? s.y0 : (s.y0 = pit.floor(s.p.x, s.p.z)) : pit.y0;
      for (const c of cars) { const v = c.veh, dx = s.p.x - v.p[0], dz = s.p.z - v.p[2], sp = Math.hypot(v.v[0], v.v[2]); if (sp > 1.5 && dx * dx + dz * dz < (v.L * 0.42) ** 2 && s.t > 0.6 && s.p.y < y0 + 1) { const l = Math.hypot(dx, dz) || 1; s.v[0] = v.v[0] * 0.7 + dx / l * 2; s.v[2] = v.v[2] * 0.7 + dz / l * 2; s.v[1] = 0.8 + Math.random() * 1.4; s.w = [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6]; s.still = false; s.t = 0; } }
      s.t += dt; if (s.still) continue; s.v[1] -= 9.8 * dt; s.p.x += s.v[0] * dt; s.p.y += s.v[1] * dt; s.p.z += s.v[2] * dt; const w = Math.hypot(...s.w); if (w > 0.01) s.o.quaternion.premultiply(Q1.setFromAxisAngle(V1.set(s.w[0] / w, s.w[1] / w, s.w[2] / w), w * dt));
      // how high its middle sits as it is turned now: flat on the ground, or on its edge
      V1.set(s.ax === 0 ? 1 : 0, s.ax === 1 ? 1 : 0, s.ax === 2 ? 1 : 0).applyQuaternion(s.o.quaternion); const up = Math.abs(V1.y), h = s.thick * up + s.big * 0.8 * Math.sqrt(Math.max(0, 1 - up * up));
      if (s.p.y < y0 + h) {      // down: it bounces a little, slides, and falls over onto its flat side
        s.p.y += (y0 + h - s.p.y) * Math.min(1, dt * 25); if (s.v[1] < 0) s.v[1] *= -0.25; const f = Math.exp(-dt * (s.round && up < 0.5 ? 0.5 : 3.2)); s.v[0] *= f; s.v[2] *= f; const g = Math.exp(-dt * 4); s.w[0] *= g; s.w[1] *= g; s.w[2] *= g;
        V2.crossVectors(V1.multiplyScalar(V1.y < 0 ? -1 : 1), UP); const l = V2.length(); if (l > 0.02) { const k = Math.min(1, dt * 4.5) * Math.asin(Math.min(1, l)); s.o.quaternion.premultiply(Q1.setFromAxisAngle(V2.divideScalar(l), k)); }
        if (up > 0.995 && Math.hypot(s.v[0], s.v[2]) < 0.25 && Math.abs(s.v[1]) < 0.6) { s.still = true; s.p.y = y0 + s.thick * 0.9; }
      }
      if (this.pit.out(s.p.x, s.p.z) > -0.4) { const l = Math.hypot(s.p.x, s.p.z) || 1, vn = (s.v[0] * s.p.x + s.v[2] * s.p.z) / l; if (vn > 0) { s.v[0] -= 1.5 * vn * s.p.x / l; s.v[2] -= 1.5 * vn * s.p.z / l; } }
    }
  }
  sparks(x, y, z, n) { const P = this.parts; if (P) for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 6; P.emit(x, y, z, Math.cos(a) * s, 1 + Math.random() * 4, Math.sin(a) * s, 1, 0.75, 0.35, 1, 0.045 + Math.random() * 0.04, 0.25 + Math.random() * 0.35, 9.8, 0.4); } }
  bits(x, y, z, n, kind) { const P = this.parts, c = kind === "glass" ? [0.75, 0.85, 0.85] : [0.03, 0.03, 0.03]; if (P) for (let i = 0; i < n * 2; i++) { const a = Math.random() * 6.28, s = 0.8 + Math.random() * 3; P.emit(x, y, z, Math.cos(a) * s, 1 + Math.random() * 3, Math.sin(a) * s, c[0], c[1], c[2], 0.9, 0.05 + Math.random() * 0.06, 0.5 + Math.random() * 0.5, 9.8, 0.4); } }
  dispose() { for (const s of this.list) this._drop(s); this.list = []; }
}
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
