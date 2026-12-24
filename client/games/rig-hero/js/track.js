// A paved circuit: the road surface with its edge lines, kerbs in the corners, guard rails and the start line.
// The ground under it is already level across the road (tools/rig-hero/bake.py, `paved`); this is what is drawn on it.
// meta.paved: width (m), y (the road's height at each path point, cm), sections (named parts of the lap).
import * as THREE from "../vendor/three.module.min.js";

function canvas(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

export class Track {
  constructor(scene, world) {
    const P = world.meta.paved, hw = P.width / 2, n = world.px.length, px = world.px, pz = world.pz, ps = world.ps, Y = (i) => P.y[i] / 100;
    const g = this.group = new THREE.Group(); scene.add(g);
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const road = canvas(512, 512, x => {
      x.fillStyle = "#313236"; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 5200; i++) { const v = 34 + R() * 40 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v + 3) + ",.55)"; x.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2); }
      // the darker band tyres have laid down, patches, and the white lines at each edge
      const gr = x.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0.15, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(0,0,0,.22)"); gr.addColorStop(0.85, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 5; i++) { x.fillStyle = "rgba(20,20,22,.25)"; x.fillRect(40 + R() * 380, R() * 512, 30 + R() * 90, 40 + R() * 120); }
      x.fillStyle = "#e9e9e4"; x.fillRect(9, 0, 9, 512); x.fillRect(494, 0, 9, 512);
    });
    const kerb = canvas(32, 64, x => { x.fillStyle = "#c8201c"; x.fillRect(0, 0, 32, 32); x.fillStyle = "#ecece6"; x.fillRect(0, 32, 32, 32); });
    const rail = canvas(64, 64, x => { x.fillStyle = "#9aa0a6"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#6c7278"; x.fillRect(0, 14, 64, 5); x.fillRect(0, 30, 64, 5); x.fillRect(0, 46, 64, 5); x.fillStyle = "#c3c8cc"; x.fillRect(0, 6, 64, 4); x.fillRect(0, 38, 64, 4); });
    rail.wrapS = THREE.RepeatWrapping;
    const off = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
    this.mats = [
      new THREE.MeshStandardMaterial({ map: road, roughness: 0.86, metalness: 0, ...off }),
      new THREE.MeshStandardMaterial({ map: kerb, roughness: 0.7, ...off, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
      new THREE.MeshStandardMaterial({ map: rail, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.6, metalness: 0.5 }),
    ];
    // the way the road points at each path point, and how hard it bends there
    const tx = new Float32Array(n), tz = new Float32Array(n), bend = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l; }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); bend[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / Math.max(1, ps[b] - ps[a]); }
    const CH = 200, posts = [];
    for (let a = 0; a < n - 1; a += CH) {
      const b = Math.min(n - 1, a + CH), m = b - a + 1;
      // road: three points across
      { const pos = new Float32Array(m * 9), uv = new Float32Array(m * 6), idx = [];
        for (let k = 0; k < m; k++) { const i = a + k, y = Y(i) + 0.045;
          for (let j = 0; j < 3; j++) { const o = (j - 1) * hw, q = (k * 3 + j); pos[q * 3] = px[i] - tz[i] * o; pos[q * 3 + 1] = y; pos[q * 3 + 2] = pz[i] + tx[i] * o; uv[q * 2] = j / 2; uv[q * 2 + 1] = ps[i] / 9; }
          if (k) for (let j = 0; j < 2; j++) { const p = (k - 1) * 3 + j, q = k * 3 + j; idx.push(p, q, p + 1, p + 1, q, q + 1); } }
        this._mesh(pos, uv, idx, 0, true); }
      // guard rails both sides, and kerbs where it bends
      for (const sd of [-1, 1]) {
        const pos = new Float32Array(m * 6), uv = new Float32Array(m * 4), idx = [], o = sd * (hw + 3.3);
        const kp = [], ku = [], ki = [];
        for (let k = 0; k < m; k++) { const i = a + k, x = px[i] - tz[i] * o, z = pz[i] + tx[i] * o, y = Y(i);
          pos.set([x, y + 0.3, z, x, y + 0.84, z], k * 6); uv.set([ps[i] / 4, 0, ps[i] / 4, 1], k * 4);
          if (k) { const p = (k - 1) * 2, q = k * 2; idx.push(p, q, p + 1, p + 1, q, q + 1); }
          if (i % 2 === 0) posts.push(x - tz[i] * sd * 0.08, y + 0.42, z + tx[i] * sd * 0.08);
          const hard = Math.abs(bend[i]) > 0.0075, v0 = kp.length / 3;
          { const o1 = sd * (hw - 0.05), o2 = sd * (hw + 0.85); kp.push(px[i] - tz[i] * o1, y + 0.06, pz[i] + tx[i] * o1, px[i] - tz[i] * o2, y + 0.035, pz[i] + tx[i] * o2); ku.push(0, ps[i] / 3, 1, ps[i] / 3);
            if (k && hard && Math.abs(bend[i - 1]) > 0.0075) ki.push(v0 - 2, v0, v0 - 1, v0 - 1, v0, v0 + 1); }
        }
        this._mesh(pos, uv, idx, 2, false);
        if (ki.length) this._mesh(new Float32Array(kp), new Float32Array(ku), ki, 1, true);
      }
    }
    // rail posts, one every four metres each side
    { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.84, 0.09), this.mats[3], posts.length / 3), M = new THREE.Matrix4();
      for (let i = 0; i < posts.length / 3; i++) { M.makeTranslation(posts[i * 3], posts[i * 3 + 1], posts[i * 3 + 2]); im.setMatrixAt(i, M); } im.frustumCulled = false; g.add(im); this.posts = im; }
    // the start and finish line: a chequered band across the road
    { const t = canvas(256, 32, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#f2f2ee"; x.fillRect(i * 16, j * 16, 16, 16); } });
      const i = 3, m = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 1.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
      m.position.set(px[i], Y(i) + 0.05, pz[i]); m.rotation.y = Math.atan2(tx[i], tz[i]); g.add(m); this.mats.push(m.material); }
  }
  _mesh(pos, uv, idx, mat, shadow) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this.mats[mat]); m.receiveShadow = shadow; this.group.add(m);
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.mats) { if (m.map) m.map.dispose(); m.dispose(); } this.group.removeFromParent(); }
}
