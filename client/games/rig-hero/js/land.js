// The real land of one trail as a small model: the surveyed ground round the route (data/<id>/relief.png), coloured from
// the same picture the trail is drawn with, the route laid over it, and a post at every named place along it. It rises off
// the paper map when its pin is picked (js/trip-view.js). Its frame: 1 across its longer side, north away from the reader.
import * as THREE from "../vendor/three.module.min.js";
import { decode } from "./world.js";
import { reader, picture } from "./game.js";

export const RATED = ["#7fb069", "#7fb069", "#c9b23f", "#e0a33a", "#e07a2f", "#cf3f2e"];      // an obstacle's rating, 0 to 5
const BARE = { slickrock: ["#a8623c", "#c98a5a"], desert: ["#a98c62", "#cdb58a"], alpine: ["#66734e", "#938c80"], forest: ["#4f6a3c", "#7d7a58"], pine: ["#556b42", "#8a7d5a"], sierra: ["#6f7550", "#a39a86"], prairie: ["#7d8a4a", "#a59a63"] };
const DATA = new URL("../data/", import.meta.url), kept = new Map(); let list = null;
const get = async (u, how) => { const r = await fetch(u); if (!r.ok) throw new Error("land " + r.status); return r[how](); };

// Everything a model needs, fetched once and kept for the last few looked at. All of it but the ground itself is what the
// drive loads first, so a trail looked at here starts sooner.
export function loadLand(id) {
  let p = kept.get(id); if (p) { kept.delete(id); kept.set(id, p); return p; }
  p = (async () => {
    const dir = new URL(id + "/", DATA).href, [meta, all] = await Promise.all([get(dir + "meta.json", "json"), list || (list = get(new URL("relief.json", DATA), "json"))]), read = reader(dir, meta), R = all[id]; if (!R) throw new Error("no land for " + id);
    const [img, color] = await Promise.all([read("relief.png").then(decode), meta.color ? picture(read(meta.color.file)).catch(() => null) : null]), h = new Float32Array(R.w * R.h); for (let i = 0; i < h.length; i++) h[i] = R.base + img.data[i] * R.q;
    return { id, biome: meta.biome, arena: !!meta.arena, R, h, tint: tints(meta, R, h, color), route: route(meta), stops: stops(meta) };
  })();
  kept.set(id, p); p.catch(() => { kept.delete(id); list = null; }); if (kept.size > 6) kept.delete(kept.keys().next().value); return p;
}
function route(meta) { const n = meta.path.length, s = new Float32Array(n), x = Float32Array.from(meta.path, p => p[0] / 10), z = Float32Array.from(meta.path, p => p[1] / 10); for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); return { x, z, s, n, loop: !!(meta.paved && meta.paved.loop) }; }
// The places along the way: a trail's obstacles, or the named parts of a road, a circuit or a city.
function stops(meta) {
  if (meta.obstacles && meta.obstacles.length) return meta.obstacles.map(o => ({ name: o.name, s: (o.s0 + o.s1) / 2, rating: o.rating || 0, note: o.needs || o.note || "" }));
  return ((meta.paved && meta.paved.sections) || []).map(q => ({ name: q.name, s: q.s, rating: 0, note: "" }));
}
// The part of a survey picture that is a picture. Where the satellite's own ended, a few trails' files go on with its last
// line drawn out to the edge (Black Bear Pass, for one): those rows or columns are all alike.
// [left, top, right, bottom], or null where it is all one colour (the drag strip) and shows nothing.
function real({ data: d, w, h }) {
  const run = (n, m, at) => { let k = 0; for (; k < n - 1; k++) { let e = 0, c = 0; for (let i = 0; i < m; i += 5) { const a = at(0, i), b = at(k + 1, i); e += Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]); c += 3; } if (e / c > 6) break; } return k > 8 ? k : 0; };
  const u0 = run(w, h, (k, i) => (i * w + k) * 4), v0 = run(h, w, (k, i) => (k * w + i) * 4), u1 = w - 1 - run(w, h, (k, i) => (i * w + w - 1 - k) * 4), v1 = h - 1 - run(h, w, (k, i) => ((h - 1 - k) * w + i) * 4);
  return u1 - u0 < 40 || v1 - v0 < 40 ? null : [u0, v0, u1, v1];
}
// One colour to each point of the grid, as sRGB bytes: the survey picture where there is one, livened a little, since it is
// dull seen this small. Past its edges the ground goes on in the picture's own colours, darker on the slopes.
function tints(meta, R, h, pic) {
  const out = new Uint8Array(R.w * R.h * 3), box = pic && meta.color && real(pic), C = box && meta.color, span = Math.max(1, R.hi - R.lo), bare = (BARE[meta.biome] || BARE.forest).map(c => new THREE.Color(c).convertLinearToSRGB()).map(c => [c.r * 255, c.g * 255, c.b * 255]);
  const steep = (i, j) => { const dx = h[j * R.w + Math.min(R.w - 1, i + 1)] - h[j * R.w + Math.max(0, i - 1)], dz = h[Math.min(R.h - 1, j + 1) * R.w + i] - h[Math.max(0, j - 1) * R.w + i]; return Math.hypot(dx, dz) / (2 * R.res); };
  const seen = (u, v, c) => { const q = (v * pic.w + u) * 4, d = pic.data, m = (d[q] + d[q + 1] + d[q + 2]) / 3; for (let k = 0; k < 3; k++) c[k] = (m + (d[q + k] - m) * 1.35) * gain; return c; }, c = [0, 0, 0];
  const [u0, v0, u1, v1] = box || [0, 0, 0, 0]; let gain = 1;
  if (C) { const mean = [0, 0, 0]; let n = 0; for (let v = v0; v < v1; v += 9) for (let u = u0; u < u1; u += 9) { seen(u, v, c); for (let k = 0; k < 3; k++) mean[k] += c[k]; n++; } gain = Math.max(1, Math.min(1.9, 92 * 3 * n / (mean[0] + mean[1] + mean[2])));      // deep forest is nearly black from up there
    for (let k = 0; k < 3; k++) { bare[0][k] = mean[k] / n * gain; bare[1][k] = bare[0][k] * 0.8 + bare[1][k] * 0.12; } }
  const EDGE = 14;      // points of the picture over which the one fades into the other
  for (let j = 0, k = 0; j < R.h; j++) for (let i = 0; i < R.w; i++, k++) {
    let on = 0; if (C) { const u = (R.x0 + i * R.res - C.x0) / C.res, v = (R.z0 + j * R.res - C.z0) / C.res; on = Math.max(0, Math.min(1, Math.min(u - u0, v - v0, u1 - u, v1 - v) / EDGE)); if (on) seen(Math.round(u), Math.round(v), c); }
    const t = on < 1 ? Math.min(1, steep(i, j) * (C ? 1.1 : 1.6) + (C ? 0 : 0.35 * (h[k] - R.lo) / span)) : 0;
    for (let q = 0; q < 3; q++) { const plain = bare[0][q] + (bare[1][q] - bare[0][q]) * t; out[k * 3 + q] = Math.max(0, Math.min(255, plain + ((on ? c[q] : 0) - plain) * on)); }
  }
  return out;
}

export class Land {
  // lite: Low graphics (every other point of the ground, a plainer line)
  constructor(data, { lite = false } = {}) {
    const { R, h, route: P } = data, g = this.group = new THREE.Group(), step = lite ? 2 : 1, long = Math.max(R.w - 1, R.h - 1) * R.res, k = 1 / long, span = Math.max(1, R.hi - R.lo);
    // taller than life where the land is gentle, so that it reads as land: but never more than four times, nor a flat place made hilly
    const up = this.up = Math.min(4, Math.max(1, 0.24 / (span * k))) * (span < 12 ? 0.6 : 1), cx = R.x0 + (R.w - 1) * R.res / 2, cz = R.z0 + (R.h - 1) * R.res / 2, base = this.base = 0.055; this.data = data;
    const at = this.at = (x, z, lift = 0) => { const u = Math.max(0, Math.min(R.w - 1.001, (x - R.x0) / R.res)), v = Math.max(0, Math.min(R.h - 1.001, (z - R.z0) / R.res)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * R.w + i, y = (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + R.w] * (1 - a) + h[o + R.w + 1] * a) * b; return new THREE.Vector3((x - cx) * k, base + (y - R.lo) * k * up + lift, (z - cz) * k); };
    // the ground, and the cut sides of the block it stands on
    const W = Math.floor((R.w - 1) / step) + 1, H = Math.floor((R.h - 1) / step) + 1, pos = new Float32Array(W * H * 3), col = new Float32Array(W * H * 3), idx = [], c = new THREE.Color();
    const px = i => Math.min(R.w - 1, i * step);
    for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++, q += 3) { const o = Math.min(R.h - 1, j * step) * R.w + px(i); pos[q] = (R.x0 + px(i) * R.res - cx) * k; pos[q + 1] = base + (h[o] - R.lo) * k * up; pos[q + 2] = (R.z0 + Math.min(R.h - 1, j * step) * R.res - cz) * k; c.setRGB(data.tint[o * 3] / 255, data.tint[o * 3 + 1] / 255, data.tint[o * 3 + 2] / 255, THREE.SRGBColorSpace); col[q] = c.r; col[q + 1] = c.g; col[q + 2] = c.b; if (i < W - 1 && j < H - 1) { const n = j * W + i; idx.push(n, n + W, n + 1, n + 1, n + W, n + W + 1); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const top = this.top = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }));
    const rim = []; for (let i = 0; i < W; i++) rim.push(i); for (let j = 1; j < H; j++) rim.push(j * W + W - 1); for (let i = W - 2; i >= 0; i--) rim.push((H - 1) * W + i); for (let j = H - 2; j >= 0; j--) rim.push(j * W);
    const sp = [], sc = [], si = [], cut = [new THREE.Color("#6b4a2e"), new THREE.Color("#3a281a")]; rim.forEach((q, i) => { sp.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2], pos[q * 3], 0, pos[q * 3 + 2]); for (const w of cut) sc.push(w.r, w.g, w.b); if (i) si.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); });
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3)); sg.setIndex(si); sg.computeVertexNormals();
    const side = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    // the route
    const n = Math.min(lite ? 260 : 520, P.n), pts = []; for (let i = 0; i < n; i++) { const q = Math.round(i / (n - 1) * (P.n - 1)), v = at(P.x[q], P.z[q], 0.006); if (!pts.length || v.distanceTo(pts[pts.length - 1]) > 0.0035) pts.push(v); }
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal"), tube = (r, color, lift, em) => { const t = new THREE.TubeGeometry(pts.length > 1 ? curve : new THREE.LineCurve3(pts[0], pts[0].clone().setX(pts[0].x + 0.01)), Math.min(lite ? 260 : 700, pts.length * 2), r, lite ? 4 : 6); t.translate(0, lift, 0); return new THREE.Mesh(t, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: em, roughness: 0.6 })); };
    const line = tube(0.0052, "#ffc34d", 0.002, 0.45), edge = tube(0.0086, "#2a1a0c", -0.0035, 0);
    g.add(top, side); if (!data.arena) g.add(edge, line); if (!lite) top.castShadow = side.castShadow = true; top.receiveShadow = true;
    // where it starts and ends, and the places between: a post with a coloured head. The menu puts a button on each head
    this.stops = data.stops.map(o => { let i = 0; while (i < P.n - 1 && P.s[i] < o.s) i++; return Object.assign({}, o, { p: at(P.x[i], P.z[i]) }); });
    const start = at(P.x[0], P.z[0]), end = at(P.x[P.n - 1], P.z[P.n - 1]), heads = [], post = (p, L, color, r) => heads.push([p.clone().setY(p.y + L), color, r, L]);
    this.heads = this.stops.map(o => { post(o.p, 0.05, RATED[o.rating] || "#f1e8d6", 0.012); return o.p.clone().setY(o.p.y + 0.05); });
    post(start, 0.075, "#58b26a", 0.0145); if (!P.loop && start.distanceTo(end) > 0.03) post(end, 0.075, "#f1e8d6", 0.0145); this.start = start.clone().setY(start.y + 0.075); this.end = P.loop ? null : end.clone().setY(end.y + 0.075);
    const stick = this.sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5), new THREE.MeshStandardMaterial({ color: "#e8dcc0", roughness: 0.6 }), heads.length), ball = this.balls = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, flatShading: true }), heads.length), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    heads.forEach(([p, color, r, L], i) => { stick.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y - L / 2, p.z), q, new THREE.Vector3(1, L, 1))); ball.setMatrixAt(i, m.compose(p, q, new THREE.Vector3(r, r * 1.25, r))); ball.setColorAt(i, new THREE.Color(color)); }); stick.frustumCulled = ball.frustumCulled = false; g.add(stick, ball);
    this.size = { x: (R.w - 1) * R.res * k / 2, z: (R.h - 1) * R.res * k / 2, y: base + span * k * up + 0.09 };
  }
  // The one looked at stands out: its head is bigger.
  mark(i) { const m = new THREE.Matrix4(), q = new THREE.Quaternion(); this.heads.forEach((p, j) => { const r = j === i ? 0.016 : 0.012; this.balls.setMatrixAt(j, m.compose(p, q, new THREE.Vector3(r, r * 1.25, r))); }); this.balls.instanceMatrix.needsUpdate = true; }
  dispose() { this.group.removeFromParent(); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
}
