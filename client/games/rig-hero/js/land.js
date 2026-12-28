// The real land of one trail as a small model: the surveyed ground round the route, coloured from the same picture the trail
// is drawn with, the route laid over it, and a post at every named place along it. It rises off the paper map when its pin
// is picked (js/trip-view.js). Its frame: 1 across its longer side, north away from the reader.
// Everything it needs is one file of about 25 KB, art/land/<id>.bin (tools/rig-hero/relief.mjs), so none of the trail's own
// megabytes come down for it, and the menu fetches those in view before they are asked for.
import * as THREE from "../vendor/three.module.min.js";
import { decode } from "./world.js";
import { picture } from "./game.js";

export const RATED = ["#7fb069", "#7fb069", "#c9b23f", "#e0a33a", "#e07a2f", "#cf3f2e"];      // an obstacle's rating, 0 to 5
const HERE = new URL("../art/land/", import.meta.url), kept = new Map();
async function bytes(id) { const r = await fetch(new URL(id + ".bin", HERE).href); if (!r.ok) throw new Error("land " + r.status); return new Uint8Array(await r.arrayBuffer()); }
// Fetched and read once, then kept: all of them together are a few megabytes.
export function loadLand(id) {
  let p = kept.get(id); if (p) return p;
  p = (async () => {
    const b = await bytes(id), D = new DataView(b.buffer, b.byteOffset), H = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + D.getUint32(0, true)))), R = H.R; let o = 4 + D.getUint32(0, true);
    const n = H.n, x = new Float32Array(n), z = new Float32Array(n); for (let i = 0; i < n; i++, o += 4) { x[i] = R.x0 + D.getUint16(o, true) / 65535 * (R.w - 1) * R.res; z[i] = R.z0 + D.getUint16(o + 2, true) / 65535 * (R.h - 1) * R.res; }
    const [img, pic] = await Promise.all([decode(b.slice(o, o + H.png)), picture(b.slice(o + H.png), "image/webp")]), h = new Float32Array(R.w * R.h), tint = new Uint8Array(h.length * 3); for (let i = 0; i < h.length; i++) { h[i] = R.base + img.data[i] * R.q; for (let k = 0; k < 3; k++) tint[i * 3 + k] = pic.data[i * 4 + k]; }
    return { id, biome: H.biome, dunes: !!H.dunes, arena: !!H.arena, R, h, tint, route: { x, z, n, loop: !!H.loop }, stops: H.stops };
  })();
  kept.set(id, p); p.catch(() => kept.delete(id)); return p;
}
// Get these ready, in order and two at a time, giving way to whatever is asked for meanwhile. Not with the data saver on.
let queue = [], busy = 0;
export function readyLands(ids) { if (navigator.connection && navigator.connection.saveData) return; queue = ids.filter(id => !kept.has(id)); while (busy < 2 && queue.length) { busy++; (async () => { while (queue.length) await loadLand(queue.shift()).catch(() => {}); busy--; })(); } }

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
    // World height keeps bedding continuous round the corners. Only the
    // exposed rim gets this treatment, on the original two triangles per edge.
    const sediment = {
      slickrock:["#c47848","#703321"], desert:["#c89762","#694031"],
      alpine:["#8c8b81","#46454c"], sierra:["#938673","#454141"],
      prairie:["#997446","#604333"], pine:["#795335","#43372f"],
      dunes:["#e0bd86","#a98352"], polar:["#c3d9e6","#6a5b50"], jungle:["#a4582f","#5b3222"]
    };
    const cut = (sediment[data.dunes ? "dunes" : data.biome] || ["#735437","#39322b"]).map(v=>new THREE.Color(v));
    const sp=[], sc=[], si=[], uv=[];
    rim.forEach((q,i)=>{
      const x=pos[q*3],y=pos[q*3+1],z=pos[q*3+2];
      sp.push(x,y,z,x,0,z); uv.push(x+z,y,x+z,0);
      for (const w of cut) sc.push(w.r,w.g,w.b);
      if(i) si.push(i*2-2,i*2,i*2-1,i*2-1,i*2,i*2+1);
    });
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3)); sg.setIndex(si); sg.computeVertexNormals();
    const side = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    if (!lite) {
      sg.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      side.material.onBeforeCompile = shader => {
        shader.vertexShader = "varying vec2 bed;\n"+shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n bed = uv;");
        shader.fragmentShader = "varying vec2 bed;\n"+shader.fragmentShader.replace("#include <color_fragment>", `
          #include <color_fragment>
          float grain = fract(52.982*fract(dot(floor(bed*510.),vec2(.06711,.00584))));
          float h = bed.y + .008*sin(bed.x*11.) + .002*sin(bed.x*43.) + grain*.001;
          float band = fract(h*52.);
          diffuseColor.rgb *= .78+.24*grain+.18*sin(h*156.)+.23*smoothstep(.06,.16,band);
          diffuseColor.rgb *= .74+.26*smoothstep(.0,.008,bed.y);
        `);
      };
    }
    // the route
    const n = Math.min(lite ? 260 : 520, P.n), pts = []; for (let i = 0; i < n; i++) { const q = Math.round(i / (n - 1) * (P.n - 1)), v = at(P.x[q], P.z[q], 0.006); if (!pts.length || v.distanceTo(pts[pts.length - 1]) > 0.0035) pts.push(v); }
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal"), tube = (r, color, lift, em) => { const t = new THREE.TubeGeometry(pts.length > 1 ? curve : new THREE.LineCurve3(pts[0], pts[0].clone().setX(pts[0].x + 0.01)), Math.min(lite ? 260 : 700, pts.length * 2), r, lite ? 4 : 6); t.translate(0, lift, 0); return new THREE.Mesh(t, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: em, roughness: 0.6 })); };
    const line = tube(0.0052, "#ffc34d", 0.002, 0.45), edge = tube(0.0086, "#2a1a0c", -0.0035, 0);
    g.add(top, side); if (!data.arena) g.add(edge, line); if (!lite) top.castShadow = side.castShadow = true; top.receiveShadow = true;
    // where it starts and ends, and the places between: a post with a coloured head. The menu puts a button on each head
    this.stops = data.stops.map(o => Object.assign({}, o, { p: at(o.x, o.z) }));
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
