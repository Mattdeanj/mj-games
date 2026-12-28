// The picture behind the trail menu: your own rig at a trailhead with the paper map (js/paper-map.js) spread over its hood.
// Three places: "map", the hood; "land", one trail's real ground risen off the map (js/land.js); "board", the wooden
// board at that trail's own trailhead (js/trailhead.js). This file owns the rig, the map, the pins, the sky and the
// camera. The menu's words and keys are js/trip.js, which is told where the pins and posts are on the screen each frame.
//
// The rig's nose points down -Z and the reader stands in front of it looking +Z: east on the map is -X.
import * as THREE from "../vendor/three.module.min.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";
import { buildSky, Weather } from "./scenery.js";
import { Trailhead, TABLE } from "./trailhead.js";
import { WIDE, TALL, loadPaper, drawPaper, spotOf } from "./paper-map.js";
import { letDown } from "./ready.js";
import { Land, loadLand, readyLands } from "./land.js";

const FLOOR = { waters: [], boards: [], meta: {}, height() { return 0; }, normal(x, z, out) { out[0] = 0; out[1] = 1; out[2] = 0; return out; }, surface() { return 1; }, waterDepth() { return 0; }, board() { return null; } };
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = t => t * t * (3 - 2 * t), PI = Math.PI;
const CELL = 0.03, GX = 64, GY = 40;      // m between the heights read off a hood; the cloth's squares across and down
const CLOSE = 150, GATHER = 420;      // map units: the closest the map is looked at, and how wide a view gathers pins that crowd into one
const PIN = 46, HIGH = 34;      // px between pins at least, and how high a pin's head stands over its spot
export const LEVELS = [{ to: 3, name: "Easy", color: "#4d9a50", ink: "#0e1a0c" }, { to: 6, name: "Medium", color: "#e2a838", ink: "#1f1504" }, { to: 8, name: "Hard", color: "#e07530", ink: "#210e02" }, { to: 10, name: "Brutal", color: "#b32a2c", ink: "#ffffff" }];
export const PLACE = { name: "Tracks and places", color: "#2f6f9f", ink: "#ffffff" };
export const levelOf = t => t.state === "TRK" ? PLACE : LEVELS.find(l => t.difficulty <= l.to) || LEVELS[3];

// The shape of a rig's front from above: heights on a CELL grid, from its own triangles.
function frontOf(root, z0, deep, half) {
  const W = Math.round(half * 2 / CELL) + 1, D = Math.round(deep / CELL) + 1, h = new Float32Array(W * D).fill(-1), tip = h.slice(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible || o.isInstancedMesh) return; const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox.clone().applyMatrix4(o.matrixWorld); if (b.min.z > z0 + deep || b.max.y < 0.4) return;
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) { const q = ix ? ix.getX(i + k) : i + k; v[k].fromBufferAttribute(p, q).applyMatrix4(o.matrixWorld); }
      const [A, B, C] = v, x0 = Math.min(A.x, B.x, C.x), x1 = Math.max(A.x, B.x, C.x), q0 = Math.min(A.z, B.z, C.z), q1 = Math.max(A.z, B.z, C.z); if (q0 > z0 + deep || q1 < z0 || x0 > half || x1 < -half) continue;
      for (let k = 0; k < 3; k++) { const p0 = v[k], p1 = v[(k + 1) % 3], m = Math.min(80, Math.ceil(Math.hypot(p1.x - p0.x, p1.z - p0.z) / CELL)) || 1; for (let e = 0; e <= m; e++) { const f = e / m, c = Math.round((p0.x + (p1.x - p0.x) * f + half) / CELL), j = Math.round((p0.z + (p1.z - p0.z) * f - z0) / CELL), y = p0.y + (p1.y - p0.y) * f; if (c >= 0 && j >= 0 && c < W && j < D && y > tip[j * W + c]) tip[j * W + c] = y; } }
      const d = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z); if (Math.abs(d) < 1e-9) continue;
      for (let j = Math.max(0, Math.ceil((q0 - z0) / CELL)); j <= Math.min(D - 1, Math.floor((q1 - z0) / CELL)); j++) for (let c = Math.max(0, Math.ceil((x0 + half) / CELL)); c <= Math.min(W - 1, Math.floor((x1 + half) / CELL)); c++) {
        const x = c * CELL - half, z = z0 + j * CELL, a = ((B.z - C.z) * (x - C.x) + (C.x - B.x) * (z - C.z)) / d, b = ((C.z - A.z) * (x - C.x) + (A.x - C.x) * (z - C.z)) / d; if (a < -1e-3 || b < -1e-3 || a + b > 1.001) continue; const y = a * A.y + b * B.y + (1 - a - b) * C.y; if (y > h[j * W + c]) h[j * W + c] = y;
      }
    }
  });
  for (let i = 0; i < h.length; i++) if (h[i] > 0 && tip[i] > h[i] && tip[i] < h[i] + 0.07) h[i] = tip[i];      // edges too, for strips on it thinner than a square
  return { h, W, D, z0, half, at(x, z) { const c = Math.round((x + half) / CELL), j = Math.round((z - z0) / CELL); return c < 0 || j < 0 || c >= W || j >= D ? -1 : h[j * W + c]; } };
}
// Where on it a map can lie: the flattest stretch deep enough, or null for a rig with no such place (a racing car's nose, a
// wedge), which gets the folding table.
function hoodOf(F, high) {      // high: how high the rig is. Its roof is no hood
  const mid = (z, half = 0.42) => { const a = []; for (let x = -half; x <= half; x += CELL * 2) { const y = F.at(x, z); if (y > 0) a.push(y); } a.sort((p, q) => p - q); return a.length > 8 ? a[a.length >> 1] : -1; };
  let best = null;
  for (let j = 0; j < F.D; j++) for (const drop of [0.2, 0.09]) {      // out over the fenders where they are level with it, or only as wide as the hood
    const z = F.z0 + j * CELL, y = mid(z); if (y < 0.55 || y > high * 0.8) continue; let w = 0; while (w < F.half && F.at(w, z + 0.3) > y - drop && F.at(-w, z + 0.3) > y - drop) w += CELL; const width = clamp(w * 2 + 0.08, 0, 1.56), deep = width * TALL / WIDE; if (width < 0.84) continue;
    const ys = []; for (let q = 0; q <= 8; q++) ys.push(mid(z + deep * q / 8)); if (ys.some(v => v < 0)) continue; const slope = (ys[8] - ys[0]) / deep; if (slope > 0.34 || slope < -0.06) continue;
    let bad = 0, n = 0, top = 0; for (let a = 0; a <= 8; a++) for (let b = -4; b <= 4; b++) { const v = F.at(b / 4 * width * 0.45, z + deep * a / 8); if (v < 0) { bad += 0.05; n++; continue; } const e = v - (ys[0] + slope * deep * a / 8); bad += Math.abs(e); top = Math.max(top, e); n++; } bad /= n; if (bad > 0.075 || top > 0.2) continue;
    const score = bad + 0.12 * Math.abs(slope) - 0.05 * width; if (!best || score < best.score) best = { score, z: z + deep / 2, y: ys[4], width, slope };
  }
  return best;
}

export class TripView {
  // host: an element the canvas fills. clear(): the part of it the menu leaves free, [left, top, width, height].
  // onpins(groups): pins gathered or spread anew: [{ ids, key }]. onframe(): after each picture. ontap(): a tap on the picture.
  constructor(host, { quality = "medium", clear, onpins, onframe, ontap } = {}) {
    this.host = host; this.lite = quality === "low"; this.cap = quality === "low" ? 1 : quality === "high" ? 2 : 1.5; this.clear = clear; this.onpins = onpins || (() => {}); this.onframe = onframe || (() => {}); this.ontap = ontap || (() => {});
    const c = this.canvas = document.createElement("canvas"); c.className = "trip-live"; c.setAttribute("role", "img"); c.setAttribute("aria-label", "A trail map spread on your rig");
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: "low-power" }); r.debug.checkShaderErrors = false; /* asking makes the browser wait for each one */ r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.82; r.shadowMap.enabled = !this.lite; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(36, 1, 0.08, 2400); this.place = new Trailhead(this.scene, { lite: this.lite });
    this.at = "map"; this.view = { x: WIDE / 2, y: TALL / 2, w: WIDE }; this.now = null; this.turn = 0; this.tilt = 0; this.zoom = 1; this.idle = 0; this.rise = 0; this.trails = []; this.groups = []; this.dirty = this.shade = true; this.token = 0; this.top = null; this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
    this.setting({ biome: "slickrock" }); this._mapMesh(); this._pins(); this._touch(c); host.append(c);
    this._frame = this._frame.bind(this); this.last = performance.now(); this.raf = requestAnimationFrame(this._frame);
  }
  // ---- the country, the sky and the weather it stands under
  setting(o) {
    const S = this.sets = Object.assign({ biome: "slickrock", dunes: false, time: "trail", weather: "clear", night: false }, this.sets, o), country = S.biome + S.dunes + S.weather, key = country + S.time + S.night; if (key === this._setKey) return; this._setKey = key; const sc = this.scene;
    if (this.sky) { sc.remove(this.sky.dome, this.sky.sun, this.sky.sun.target, this.hemi); this.sky.dome.geometry.dispose(); this.sky.sun.shadow.map?.dispose(); this.sky.dispose(); }
    const sky = this.sky = buildSky(sc, this.renderer, S.biome, S.time, S.weather, this.lite), W = sky.weather; this.hemi = sc.children.find(q => q.isHemisphereLight);
    // the sky is turned until its sun stands behind the reader's left shoulder: the map and the board are always lit
    const D = sky.sunDir, turn = Math.atan2(0.62, -0.78) - Math.atan2(D.x, D.z); sky.dome.rotation.y = turn; this.sunDir = D.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); if (this.sunDir.y < 0.35) { this.sunDir.y = 0.35; this.sunDir.normalize(); }
    const sh = sky.sun.shadow; sh.mapSize.setScalar(1024); Object.assign(sh.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 1, far: 40 }); sh.camera.updateProjectionMatrix(); sh.normalBias = 0.02; sh.bias = -0.0004; sky.sun.castShadow = !this.lite;
    if (S.night) { const U = sky.dome.material.uniforms, C = h => new THREE.Color(h); U.uZ.value.copy(C("#04060d")); U.uH.value.copy(C("#141b2e")); U.uS.value.multiplyScalar(0.1); U.uW.value.copy(C("#1b2233")); sky.sun.color.set("#9db4ff"); sky.sun.intensity *= 0.16; this.hemi.intensity *= 0.16; sc.fog.color.set("#0b101b"); sc.environment = null; }
    if (country !== this._country) { this._country = country; this.place.country(S.biome, { rain: !!W.rain, snow: !!W.snow, dunes: S.dunes }); if (this.fall) { this.fall.obj.removeFromParent(); this.fall.geo.dispose(); this.fall.mat.dispose(); this.fall = null; } if (W.rain || W.snow) this.fall = new Weather(sc, W.snow ? "snow" : "rain", this.lite ? 700 : 1800, 6); if (W.snow) this.fall.mat.size = 0.028; if (this._board) this.board(...this._board); }
    this.place.night(S.night); this.dirty = this.shade = true;
  }
  // ---- the map
  _mapMesh() {
    const N = this.lite ? [1280, 800] : [2048, 1280], make = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    this.sheet = make(...N); this.detail = make(...(this.lite ? [768, 768] : [1280, 1280])); this.detail.generateMipmaps = false; this.detail.minFilter = THREE.LinearFilter; const U = this.mapU = { uDetail: { value: this.detail }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uSharp: { value: 0 }, uDim: { value: 0 } };
    const g = this.cloth = new THREE.PlaneGeometry(1, 1, GX, GY), m = this.mapMat = new THREE.MeshStandardMaterial({ map: this.sheet, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.45 });
    // the part looked at closely is drawn again, sharper, into a second picture that lies over the first
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.fragmentShader = "uniform sampler2D uDetail; uniform vec4 uRect; uniform float uSharp, uDim;\n" + s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n vec2 dq = (vMapUv - uRect.xy) / uRect.zw; vec2 de = smoothstep(vec2(0.0), vec2(0.03), dq) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - dq);\n diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uDetail, clamp(dq, 0.0, 1.0)).rgb, uSharp * de.x * de.y);\n if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.72, 0.66, 0.53);\n diffuseColor.rgb *= 1.0 - uDim;"); };
    this.map = new THREE.Mesh(g, m); this.map.receiveShadow = true; this.map.castShadow = !this.lite; this.map.frustumCulled = false; this.map.visible = false; this.scene.add(this.map); this._lay({ y: 1.05, z: -1.5, width: 1.45, slope: 0.06 }, null);
    this.ready = loadPaper().then(async P => { await Promise.all(["600 20px", "700 20px"].map(f => document.fonts.load(f + " 'Barlow Condensed'"))).catch(() => {}); if (this.dead) return; this.paper = P; drawPaper(this.sheet.image, P); this.sheet.needsUpdate = true; this.map.visible = true; this._spots(); this.dirty = this.shade = true; });
  }
  // The cloth let down over what is under it: it lies on the high points, bridges the dips and hangs at the edges.
  _lay(H, F) {
    const w = H.width, d = w * TALL / WIDE, nx = GX + 1, ny = GY + 1, y = new Float32Array(nx * ny), floor = new Float32Array(nx * ny), sx = w / GX, sz = d / GY, P = this.cloth.attributes.position; this.lie = { H, w, d, y, x: H.x || 0 };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = w / 2 - i * sx, z = H.z + d / 2 - j * sz, o = j * nx + i, plane = H.y + H.slope * (z - H.z); let f = F ? Math.max(F.at(x, z), F.at(x - CELL, z), F.at(x + CELL, z), F.at(x, z - CELL), F.at(x, z + CELL)) : plane; if (F && f > plane + (z > H.z + d * 0.3 ? 0.12 : 0.22)) f = plane; floor[o] = f < 0 ? -1 : f + (F ? 0.014 : 0.006); y[o] = plane + 0.12; }
    const steps = F ? 150 : 0; for (let k = 0; k < steps; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i; let s = 0, n = 0; if (i) { s += y[o - 1]; n++; } if (i < GX) { s += y[o + 1]; n++; } if (j) { s += y[o - nx]; n++; } if (j < GY) { s += y[o + nx]; n++; } y[o] = Math.max(floor[o], s / n - 0.0009, H.y + H.slope * (H.z + d / 2 - j * sz - H.z) - 0.1); }
    const r = (i, j) => 0.0016 * Math.sin(i * 0.9 + j * 0.35) + 0.0012 * Math.sin(j * 1.1 - i * 0.2); if (!F) for (let o = 0; o < y.length; o++) y[o] = floor[o];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i; y[o] += r(i, j) + 0.002; P.setXYZ(o, w / 2 - i * sx, y[o], H.z + d / 2 - j * sz); } P.needsUpdate = true; this.cloth.computeVertexNormals();
    const q = Math.hypot(1, H.slope); this.up = new THREE.Vector3(0, 1 / q, -H.slope / q); this.off = new THREE.Vector3(0, H.slope / q, 1 / q); this.shade = this.dirty = true;
  }
  // A spot on the sheet (map units), on the cloth, in the world.
  world(mx, my, out = new THREE.Vector3()) { const L = this.lie, u = clamp(mx / WIDE, 0, 1) * GX, v = clamp(my / TALL, 0, 1) * GY, i = Math.min(GX - 1, u | 0), j = Math.min(GY - 1, v | 0), a = u - i, b = v - j, o = j * (GX + 1) + i, y = L.y, h = (y[o] * (1 - a) + y[o + 1] * a) * (1 - b) + (y[o + GX + 1] * (1 - a) + y[o + GX + 2] * a) * b; return out.set(L.w / 2 - mx / WIDE * L.w, h, L.H.z + L.d / 2 - my / TALL * L.d); }
  _sharpen() {
    if (!this.paper || this.dead) return; const V = this.view, near = V.w < 1000; if (near) { const s = Math.min(TALL, V.w * 1.5), x = clamp(V.x - s / 2, 0, WIDE - s), y = clamp(V.y - s / 2, 0, TALL - s); drawPaper(this.detail.image, this.paper, { x, y, w: s }); this.detail.needsUpdate = true; this.mapU.uRect.value.set(x / WIDE, 1 - (y + s) / TALL, s / WIDE, s / TALL); }
    this.mapU.uSharp.value = near ? 1 : 0; this.dirty = true;
  }
  // ---- the rig
  async setRig(rig, gearIds) {
    const token = ++this.token; let asset; try { asset = await loadRig(rig, { empty: true }); } catch (e) { console.error(e); return; } if (this.dead || token !== this.token) return;
    const gear = new Set(gearIds), v = new Vehicle(rig, gear, FLOOR); v.place(0, 0, 0); await letDown(v, HOLD, true); if (this.dead || token !== this.token) return; let model; try { model = buildRig(rig, v, gear, asset); } catch (e) { console.error(e); return; }
    if (this.model) this._dropRig(); this.model = model; model.sync(HOLD); model.root.traverse(o => { if (o.isMesh) { o.castShadow = !this.lite; o.receiveShadow = !this.lite; } }); this.scene.add(model.root);
    const b = new THREE.Box3().setFromObject(model.root), F = frontOf(model.root, b.min.z, 2.6, 1.02), H = rig.track > 0.8 ? hoodOf(F, b.max.y) : null, T = this.place.table(!H, b.min.z); this.onHood = !!H; this.canvas.dataset.rig = rig.id;
    if (H) this._lay(H, F); else this._lay({ x: 0, y: T.y + 0.002, z: T.z, width: 1.5, slope: 0 }, null); this.now = null; this._group(true); this.shade = this.dirty = true;
    this.place.dress((x, y) => this.world(x, y), this.up);
  }
  _dropRig() { const m = this.model; this.model = null; m.root.removeFromParent(); m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const t of Object.values(o.material)) if (t && t.isTexture && t !== this.scene.environment) t.dispose(); }); m.dispose(); }
  // ---- the pins
  _pins() {
    const N = 64, S = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.62, envMapIntensity: 0.6 }, o)); this.pins = new THREE.Group(); this.scene.add(this.pins);
    // A hemmed pennant with a dipped free edge and two ripples in the cloth.
    const flag = new THREE.PlaneGeometry(1, 1, 10, 3), fp = flag.attributes.position, colors = [];
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i) + .5, y = fp.getY(i), wave = Math.sin(9*x + y*.7);
      fp.setXYZ(i, x*1.2, .66 + y*(1.32-.38*x) + .09*wave - .12*x*x, .12*wave);
      colors.push(...new THREE.Color(i%11 === 9 || i%11 === 10 ? "#c04426" : Math.abs(y) === .5 ? "#cfb88b" : "#ffffff").toArray());
    }
    flag.setAttribute("color", new THREE.Float32BufferAttribute(colors,3)); flag.computeVertexNormals();
    // The needle and its soft footprint share an instance. Cancel the tilt on
    // the footprint so even widely splayed pins keep the shadow at the tip.
    const shaft = new THREE.CylinderGeometry(1.15, .38, 1, 8, 1, true).toNonIndexed();
    const pos = Array.from(shaft.attributes.position.array), norm = Array.from(shaft.attributes.normal.array);
    for (let j=0; j<10; j++) for (const a of [null, (j+1)*PI/5, j*PI/5]) {
      pos.push(a === null ? 0 : Math.cos(a)*5, -1, a === null ? 0 : Math.sin(a)*4);
      norm.push(0,1,0);
    }
    shaft.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    shaft.setAttribute("normal",new THREE.Float32BufferAttribute(norm,3));
    shaft.deleteAttribute("uv");
    const nickel = S("#c6b79d", { metalness:.62, roughness:.28, transparent:true });
    nickel.onBeforeCompile = shader => {
      shader.vertexShader = "varying float vFoot;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vFoot = -1.;
        if (position.y < -.75) {
          float unit = length(instanceMatrix[0].xyz);
          vec3 offset = unit * vec3(position.x-.8,.27,position.z+.7);
          transformed = vec3(0.,-.5,0.) + vec3(dot(instanceMatrix[0].xyz,offset),dot(instanceMatrix[1].xyz,offset),dot(instanceMatrix[2].xyz,offset)) / vec3(unit*unit,dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),unit*unit);
          vFoot = length(position.xz) / 5.;
        }`);
      shader.fragmentShader = "varying float vFoot;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
        if (vFoot >= 0.) { outgoingLight = vec3(.022,.012,.005); diffuseColor.a = .58*(1.-smoothstep(0.,.85,vFoot)); }
        #include <opaque_fragment>`);
    };
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), S("#ffffff", { roughness:.5, envMapIntensity:.8 }), N);
    this.needles = new THREE.InstancedMesh(shaft, nickel, N);
    const cotton = S("#ffffff", { vertexColors:true, side:THREE.DoubleSide, roughness:.96, emissive:"#ffd9a8", emissiveIntensity:.1 });
    // Placement scales X and Y only. Keep the folds proportional to the
    // flag height at every zoom instead of projecting metres off the pin.
    // (The flag is tipped back to face the camera, so its height is the
    // length of the matrix column, not its Y.)
    cotton.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        transformed.z *= length(instanceMatrix[1].xyz);
      `).replace("#include <beginnormal_vertex>", `
        #include <beginnormal_vertex>
        objectNormal.z /= length(instanceMatrix[1].xyz);
      `);
    };
    this.flags = new THREE.InstancedMesh(flag, cotton, N);
    for (const m of [this.heads, this.needles, this.flags]) { m.frustumCulled = false; m.count = 0; this.pins.add(m); }
  }
  spotAt(id) { const t = this.trails.find(q => q.id === id); return t && t.spot; }
  setTrails(list) { this.trails = list; this._spots(); }
  _spots() { if (!this.paper) return; for (const t of this.trails) t.spot = spotOf(this.paper.geo, t); this.now = null; this._group(true); }
  // Pins too close to tell apart gather into one while the whole country is in view; closer in they lean away from each other.
  _group(force) {
    const V = this.view, list = this.trails.filter(t => t.spot), free = this.clear(), px = V.w / Math.max(1, free[2]), tall = px / Math.max(0.5, Math.sin(this._pitch())); if (!list.length) return; if (!force && this._gw && Math.abs(Math.log(V.w / this._gw)) < 0.1) return; this._gw = V.w; let groups = list.map(t => ({ list: [t], x: t.spot[0], y: t.spot[1], dx: 0, dy: 0 }));
    const far = (a, b) => Math.hypot((a.x - b.x) / px + a.dx - b.dx, (a.y - b.y) / tall + a.dy - b.dy);
    if (V.w > GATHER) for (let go = true; go;) { go = false; let best = PIN; let pair = null; for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const d = far(groups[i], groups[j]); if (d < best) { best = d; pair = [i, j]; } } if (pair) { const [i, j] = pair, a = groups[i], b = groups[j], n = a.list.length, m = b.list.length; groups[i] = { list: a.list.concat(b.list), x: (a.x * n + b.x * m) / (n + m), y: (a.y * n + b.y * m) / (n + m), dx: 0, dy: 0 }; groups.splice(j, 1); go = true; } }
    else for (let k = 0; k < 60; k++) { let hit = false; for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const a = groups[i], b = groups[j], d = far(a, b); if (d >= PIN + 2) continue; hit = true; let ux = (a.x - b.x) / px + a.dx - b.dx, uy = (a.y - b.y) / tall + a.dy - b.dy; if (d < 1) { ux = Math.cos(i * 2.4); uy = Math.sin(i * 2.4); } const L = Math.hypot(ux, uy), p = (PIN + 3 - d) / 2; a.dx += ux / L * p; a.dy += uy / L * p; b.dx -= ux / L * p; b.dy -= uy / L * p; } if (!hit) break; }
    for (const g of groups) { g.key = g.list.map(t => t.id).join("-"); g.ids = g.list.map(t => t.id); g.head = new THREE.Vector3(); } const key = groups.map(g => g.key).join(); if (key === this._gkey) groups = groups.map((g, i) => Object.assign(this.groups[i], { x: g.x, y: g.y, dx: g.dx, dy: g.dy }));      // the menu holds on to these
    this.groups = groups; this.dirty = this.moved = true; if (key !== this._gkey) { this._gkey = key; this.onpins(groups); }
  }
  _placePins(px) {      // px: metres to a pixel at the map
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), a = this._v, d = new THREE.Vector3(), c = new THREE.Color(), one = new THREE.Vector3(); let f = 0; this.groups.forEach((g, i) => {
      this.world(g.x, g.y, a); g.head.copy(a).addScaledVector(this.up, HIGH * px).addScaledVector(this.off, -g.dy * px).setX(a.x - g.dx * px); d.copy(g.head).sub(a); const L = d.length(), many = g.list.length > 1, r = (many ? 15 : 13) * px, lv = levelOf(g.list[0]);
      this.needles.setMatrixAt(i, M.compose(a.clone().addScaledVector(d, 0.5), Q.setFromUnitVectors(up, d.normalize()), one.set(1.5 * px, L, 1.5 * px))); this.heads.setMatrixAt(i, M.compose(g.head, Q.identity(), one.set(r, r, r))); this.heads.setColorAt(i, c.set(many ? "#f0e4c6" : g.ids[0] === this.lit ? "#fff2c8" : lv.color));
      if (!many && g.list[0].done) { // tipped back to face the camera, on the head's upper right: seen from any height, clear of the number and of the names of its neighbours
        const tip = this._pitch() - 0.2, at = g.head.clone(), C = Math.cos(tip), D = Math.sin(tip); at.x -= 3 * px; at.y += (7.5 * C + 17 * D) * px; at.z += (7.5 * D - 17 * C) * px; this.flags.setMatrixAt(f, M.compose(at, Q.set(0, Math.cos(tip / 2), Math.sin(tip / 2), 0), one.set(17 * px, 9.5 * px, 1))); this.flags.setColorAt(f++, c.set("#fff7e2")); }
    }); this.heads.count = this.needles.count = this.groups.length; this.flags.count = f; for (const m of [this.heads, this.needles, this.flags]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  // ---- going about
  // Look at these trails: all of them in the picture, no closer than CLOSE. With none, the whole sheet.
  lookAt(ids) {
    const l = (ids || []).map(id => this.trails.find(t => t.id === id)).filter(t => t && t.spot), V = this.view; if (!l.length) Object.assign(V, { x: WIDE / 2, y: TALL / 2, w: WIDE }); else { const xs = l.map(t => t.spot[0]), ys = l.map(t => t.spot[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), [, , fw, fh] = this.clear(), asp = fw / Math.max(1, fh) / 1.15; Object.assign(V, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: clamp(Math.max((x1 - x0) * 1.55, (y1 - y0) * 1.9 * asp), CLOSE, WIDE) }); }
    this._keep(); this.idle = 0; this.dirty = true;
  }
  _keep() { const V = this.view; V.w = clamp(V.w, CLOSE, WIDE); const m = V.w / 2; V.x = clamp(V.x, Math.min(WIDE / 2, m * 0.7), Math.max(WIDE / 2, WIDE - m * 0.7)); V.y = clamp(V.y, Math.min(TALL / 2, m * 0.4), Math.max(TALL / 2, TALL - m * 0.4)); this._settle = performance.now() + 160; this._group(); }
  // One trail's land up off the map. Resolves when it is there (or fails, and the menu says so).
  async pick(id) {
    const t = this.trails.find(q => q.id === id), token = this.landFor = {}; this.lit = id; this._dropLand(); this.at = "land"; this.turn = this.tilt = 0; this.zoom = 1; this.idle = 0; this.dirty = true; const data = await loadLand(id); if (this.dead || token !== this.landFor) return null;
    const L = this.land = new Land(data, { lite: this.lite }); L.from = t && t.spot ? this.world(...t.spot) : this.world(WIDE / 2, TALL / 2); this.rise = still() ? 1 : 0; this.stand = new THREE.Group(); this.stand.add(L.group); this.scene.add(this.stand); this.shade = this.dirty = true; return L;
  }
  back() { this.landFor = null; this.lit = null; this.at = "map"; this._dropLand(); this.turn = this.tilt = 0; this.zoom = 1; this.dirty = this.shade = true; }
  _dropLand() { if (!this.land) return; this.land.dispose(); this.stand.removeFromParent(); this.land = null; this.rise = 0; this.shade = true; }
  // need: how high the writing part has to be for the menu's keys, px. What is left over shows the sign and the country behind it
  board(name, sub, need) { this._board = [name, sub, need]; const [, , w, h] = this.clear(); this.share = clamp(need / Math.max(1, h), h > w ? 0.5 : 0.68, 0.96); this.broad = w > 700 && h > w ? 0.84 : 0.94; this.place.board(name, sub, w * this.broad / Math.max(1, h * this.share), this.share); this._bk = w + "x" + h; this.dirty = this.shade = true; }
  // To a trail's own trailhead: the picture goes dark, and it is there when it comes back.
  toBoard(name, sub, need, set) { this._cut(() => { this._dropLand(); this.at = "board"; this._board = null; this.setting(set); this.board(name, sub, need); this.set = false; }); }
  toMap(set) { this._cut(() => { this.at = "map"; this._board = null; this.lit = null; this.setting(set); this.set = false; this.lookAt(); }); }
  _cut(go) { if (still()) { go(); this.set = false; return; } this.canvas.classList.add("dark"); clearTimeout(this._ct); this._ct = setTimeout(() => { if (this.dead) return; go(); this.set = false; this.dirty = true; requestAnimationFrame(() => requestAnimationFrame(() => this.canvas.classList.remove("dark"))); }, 170); }
  _touch(c) {
    const down = new Map(); let gap = 0, far = 0; const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }, near = k => { if (this.at === "map") { this.view.w /= k; this._keep(); } else if (this.at === "land") this.zoom = clamp(this.zoom / k, 0.5, 1.5); this.idle = 0; this.dirty = true; }; c.style.touchAction = "none";
    c.addEventListener("pointerdown", e => { if (!down.size) far = 0; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 2) gap = spread(); try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } });
    c.addEventListener("pointermove", e => { const d = down.get(e.pointerId); if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; far += Math.abs(dx) + Math.abs(dy); if (down.size > 1) { far = 99; const g = spread(); if (gap > 0) near(g / gap); gap = g; return; } this.drag(dx, dy); });
    const up = e => { if (!down.delete(e.pointerId)) return; gap = down.size > 1 ? spread() : 0; if (!down.size && far < 8 && e.type === "pointerup") { const b = c.getBoundingClientRect(); this.ontap(e.clientX - b.left, e.clientY - b.top); } }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => { e.preventDefault(); near(Math.exp(-e.deltaY * 0.0012)); }, { passive: false }); c.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; });
    // a phone may take the picture away while another app is in front, and give it back: drawn again, with the light on it made anew
    c.addEventListener("webglcontextrestored", () => { if (this.dead) return; this.lost = false; this._setKey = ""; this.setting({}); });
  }
  drag(dx, dy) { this.idle = 0; this.dirty = true; if (this.at === "map") { const k = this.view.w / Math.max(1, this.clear()[2]); this.view.x -= dx * k; this.view.y -= dy * k / Math.sin(this._pitch()); this._keep(); } else if (this.at === "land") { this.turn += dx * 0.011; this.tilt = clamp(this.tilt + dy * 0.006, -0.45, 0.6); } }
  // ---- the camera
  _pitch() { const k = clamp((WIDE - this.view.w) / (WIDE - 420), 0, 1), [, , w, h] = this.clear ? this.clear() : [0, 0, 1, 1]; return (h > w * 0.9 ? 0.86 : 0.98) + 0.26 * smooth(k); }
  _aim(fw, fh) {      // where the camera wants to be: what it looks at, from which way, how far
    const tan = Math.tan(this.cam.fov * PI / 360), asp = fw / fh, look = new THREE.Vector3(); let pitch, reach;
    if (this.at === "board") { const F = this.place.face; const tall = Math.max(F.h / this.share, F.w / this.broad / asp); look.set(F.x, F.y - F.h / 2 - tall * 0.015 + tall / 2, F.z); return { look, pitch: 0, reach: tall / 2 / tan }; }
    if (this.at === "land" && this.land) { const s = this.span, L = this.land.size, r = Math.hypot(L.x, L.z) * s; look.copy(this.perch).setY(this.perch.y + L.y * s * 0.36); pitch = clamp(0.62 + this.tilt, 0.12, 1.35); const cp = Math.cos(pitch), sp = Math.sin(pitch), tall = L.y * s * 0.5 * cp + r * sp; reach = Math.max(r * 0.93 / tan / asp, tall * 0.98 / tan) + r * 0.45 * cp; return { look, pitch, reach: reach * this.zoom }; }
    const V = this.view, k = this.lie.w / WIDE; this.world(V.x, V.y, look); pitch = this._pitch(); const half = V.w * k / 2, deep = Math.min(this.lie.d / 2, half * fh / fw), near = deep * Math.cos(pitch); reach = Math.max(half * 1.03 / tan / asp, V.w > WIDE * 0.98 ? deep * Math.sin(pitch) * 1.1 / tan : 0) + near;
    if (V.w > WIDE * 0.9 && fh > fw * 0.9) look.z += (reach * tan - deep * Math.sin(pitch)) * 0.32 * smooth((V.w / WIDE - 0.9) * 10) / Math.max(0.5, Math.sin(pitch));      // height to spare shows the rig behind its map
    return { look, pitch, reach };
  }
  _frame(now) {
    if (this.dead) return; if (!this.canvas.isConnected) return this.dispose(); this.raf = requestAnimationFrame(this._frame); const dt = clamp((now - this.last) / 1000, 0, 0.1), quiet = still(); this.last = now; this.idle += dt; if (document.hidden || this.lost) return;
    const w = this.host.clientWidth | 0, h = this.host.clientHeight | 0; if (!w || !h) return; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(Math.min(this.cap, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); this.dirty = true; this._group(true); }
    const free = this.clear(), [fx, fy, fw, fh] = free, fk = free.join(); if (fk !== this._free) { this._free = fk; this.dirty = true; this._group(true); if (this.at === "board" && this._board && this._bk !== fw + "x" + fh) this.board(...this._board); }
    if (this._settle && now > this._settle) { this._settle = 0; this._sharpen(); }
    const L = this.land; if (L) {      // up off the map: from its pin to the middle, growing as it comes
      const was = this.rise; this.rise = Math.min(1, this.rise + (quiet ? 1 : dt / 0.45)); const t = 1 - Math.pow(1 - this.rise, 3), S = this.span = this.lie.w * 0.62; this.perch = this.perch || new THREE.Vector3(); this.world(WIDE / 2, TALL * 0.52, this.perch).addScaledVector(this.up, 0.05); this.stand.position.lerpVectors(L.from, this.perch, t); this.stand.scale.setScalar(Math.max(0.02, S * t));
      if (!quiet && !this.lite && this.idle > 3) { this.turn += dt * 0.12; this.dirty = true; } this.stand.rotation.y = PI + this.turn; if (was < 1) this.shade = this.dirty = true;
    }
    this.mapU.uDim.value = this.at === "land" ? 0.62 * (L ? Math.max(0.15, this.rise) : 0.15) : 0; this.pins.visible = this.at === "map" && !!this.paper;
    const A = this._aim(fw, fh), N = this.now || (this.now = { look: A.look.clone(), pitch: A.pitch, reach: A.reach }), ease = quiet || !this.set ? 1 : 1 - Math.exp(-dt * 6.5), d = N.look.distanceTo(A.look) + Math.abs(N.pitch - A.pitch) + Math.abs(N.reach - A.reach); this.going = d > 0.0008; if (this.going) this.dirty = true;
    if (this.fall && !quiet && this.at === "board") this.dirty = true; if (!this.dirty) return; if (d < 0.01 && !this.moved && now - (this.drawn || 0) < 30) return; this.drawn = now; this.dirty = this.moved = false; this.set = true; N.look.lerp(A.look, ease); N.pitch += (A.pitch - N.pitch) * ease; N.reach += (A.reach - N.reach) * ease;
    const c = this.cam; c.position.set(N.look.x, N.look.y + Math.sin(N.pitch) * N.reach, N.look.z - Math.cos(N.pitch) * N.reach); if (c.position.y < 0.3) c.position.y = 0.3; c.lookAt(N.look); c.aspect = fw / fh; c.setViewOffset(fw, fh, -fx, -fy, w, h); c.updateMatrixWorld();
    if (this.pins.visible) this._placePins(2 * Math.tan(c.fov * PI / 360) * (N.reach) / fh);
    const at = this.at === "board" ? this._v.set(this.place.face.x - 1.6, 0.8, -0.6) : this._v.set(0, 0.9, -1), S = this.sky.sun; S.target.position.copy(at); S.position.copy(at).addScaledVector(this.sunDir, 18); this.sky.dome.position.copy(c.position); this.place.update(quiet ? 0 : now / 1000); if (this.fall) this.fall.update(quiet ? 0 : dt, this._w.copy(c.position).setY(c.position.y - 1.6));
    if (this.shade) { this.renderer.shadowMap.needsUpdate = true; this.shade = false; } this.renderer.render(this.scene, c); this.onframe();
  }
  // Where a spot in the world is on the canvas, px.
  toScreen(v) { const p = this._v.copy(v).project(this.cam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h]; }
  headOf(i) { return this.land ? this.stand.localToWorld(this.land.heads[i].clone()) : null; }
  // The board's writing part on the screen: [left, top, width, height].
  faceBox() { const F = this.place.face, a = this.toScreen(new THREE.Vector3(F.x + F.w / 2, F.y + F.h / 2, F.z)), b = this.toScreen(new THREE.Vector3(F.x - F.w / 2, F.y - F.h / 2, F.z)); return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
  // For the tests.
  info() { const r = this.renderer.info; return { at: this.at, map: !!this.paper && this.map.visible, hood: this.onHood, rig: this.canvas.dataset.rig || "", w: this.view.w, rise: this.rise, pins: this.groups.length, calls: r.render.calls, triangles: r.render.triangles, textures: r.memory.textures, geometries: r.memory.geometries, busy: this.dirty || !!this.going || !!this._settle || this.canvas.classList.contains("dark") }; }
  dispose() {
    if (this.dead) return; this.dead = true; readyLands([]); /* a drive that is starting needs the line to itself */ cancelAnimationFrame(this.raf); clearTimeout(this._ct); this._dropLand(); if (this.model) this._dropRig(); this.place.dispose(); if (this.fall) { this.fall.geo.dispose(); this.fall.mat.dispose(); } this.sky.dispose(); this.sky.sun.shadow.map?.dispose(); this.sheet.dispose(); this.detail.dispose(); this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* already gone */ } this.canvas.remove();
  }
}
