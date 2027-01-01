// What the racing, demolition and heist gear cards look like on the rig (GEAR_IN in rigs.js). Called from gearLooks in
// gear-looks.js with its own tools. Every part finds the bodywork with a ray first, so it sits on any rig.
// Body axes: x to the right, y up (Y(h) is h metres over the ground), the nose at -z.
import * as THREE from "../vendor/three.module.min.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
// A small picture drawn in code, for a material: nothing to download. null where there is no page (the tests in Node).
const drawn = (w, h, draw) => { if (typeof document === "undefined") return null; const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export const weave = (n = 1) => { const t = drawn(32, 32, g => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const q = g.createLinearGradient(x * 8, y * 8, x * 8 + 8, y * 8), on = (x + y) % 4 < 2; q.addColorStop(0, on ? "#2d3036" : "#101114"); q.addColorStop(1, on ? "#1b1d21" : "#181a1d"); g.fillStyle = q; g.fillRect(x * 8, y * 8, 8, 8); } }); if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(n, n); } return t; };
export const plateArt = (text = "N0T M3") => drawn(256, 128, g => { g.fillStyle = "#f2efe4"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#b5392c"; g.fillRect(0, 0, 256, 22); g.strokeStyle = "#28303c"; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118); g.fillStyle = "#1c2a4a"; g.font = "700 76px Arial, sans-serif"; g.textAlign = "center"; g.fillText(text, 128, 102, 226); });
// A wing's section, run out along x, width w and chord c.
export const foil = (w, c, t = 0.14) => { const s = new THREE.Shape(); s.moveTo(-c / 2, 0); s.bezierCurveTo(-c / 2, c * t, -c * 0.1, c * t * 0.9, c / 2, c * 0.1); s.lineTo(c / 2, c * 0.075); s.bezierCurveTo(0, -c * t * 0.9, -c / 2, -c * t * 0.8, -c / 2, 0); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -w / 2).rotateY(-PI / 2); };
// An arc of a ring, seen along x: a brake caliper, with r0 to r1 and half an angle.
export const arcOf = (r0, r1, half, deep) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, -half, half, false); s.absarc(0, 0, r0, half, -half, true); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -deep / 2).rotateY(PI / 2); };

export function roadLooks({ rig, veh, has, body, shell, wheels, Y, top, mesh, tube, copies, std, R, hx, grow }) {
  if (rig.pod) return;
  const a = veh.a, b = veh.b, w = rig.w, zf = -(a + (rig.fo || 0.8)), zr = b + (rig.ro || 0.8), ray = new THREE.Raycaster();
  const hit = (from, way, far) => { ray.set(from, way); ray.near = 0; ray.far = far; const h = ray.intersectObject(shell, true)[0]; return h ? h.point : null; };
  const nose = (x, y, or = zf) => { const h = hit(V(x, y, zf - 1), V(0, 0, 1), 2.2); return h ? h.z : or; }, tail = (x, y, or = zr) => { const h = hit(V(x, y, zr + 1), V(0, 0, -1), 2.2); return h ? h.z : or; };
  const flank = (s, y, z, or = w / 2 - 0.02) => { const h = hit(V(s * (w / 2 + 0.8), y, z), V(-s, 0, 0), w * 0.8); return h ? Math.abs(h.x) : or; };
  const dark = std("#17191c", 0.5, 0.6), bolt = new THREE.SphereGeometry(0.013, 8, 5);

  // ---- Rear Wing: a carbon plane across the tail on two swan necks, with end plates. Over a wing the rig already has, a second plane.
  if (has("rear-wing")) {
    const z = zr - 0.26, x = w * 0.27, rim = [-1, 1].map(s => Math.max(top(s * x, z, Y(rig.belt || 0.9)), top(s * (w / 2 - 0.14), z, -9))), base = Math.max(...rim), y = base + (base > Y(rig.roof - 0.4) ? 0.17 : 0.32), span = Math.min(1.72, w * 0.9);
    const carbon = new THREE.MeshStandardMaterial({ color: "#ffffff", map: weave(6), roughness: 0.35, metalness: 0.25 }); if (!carbon.map) carbon.color.set("#1b1d21");
    const plane = mesh(foil(span, 0.3), carbon, body); plane.position.set(0, y, z + 0.06); plane.rotation.x = -0.16;
    const flap = mesh(foil(span, 0.12), carbon, body); flap.position.set(0, y + 0.075, z + 0.24); flap.rotation.x = -0.55;
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.012, 0.2, 0.4), dark, body).position.set(s * span / 2, y + 0.02, z + 0.1);
      mesh(new THREE.BoxGeometry(0.014, 0.02, 0.4), std("#c8261c", 0.4, 0.2), body).position.set(s * span / 2, y + 0.11, z + 0.1);
      const foot = top(s * x, z - 0.04, base); tube(V(s * x, foot, z - 0.04), V(s * x, y + 0.03, z - 0.02), 0.014, dark, body, 8); tube(V(s * x, foot, z + 0.07), V(s * x, y, z + 0.1), 0.014, dark, body, 8); mesh(new THREE.BoxGeometry(0.06, 0.012, 0.18), dark, body).position.set(s * x, foot + 0.006, z + 0.015);
    }
  }

  // ---- Big Brakes: a drilled disc turning in each wheel and a red six-piston caliper standing over it.
  if (has("big-brakes")) {
    const disc = std("#a9aeb4", 0.28, 0.95), red = std("#d12a1c", 0.35, 0.15), pin = std("#e6e8ea", 0.25, 0.9), r1 = R * grow * 0.5;
    for (const [i, wh] of wheels.entries()) {
      const out = Math.sign(veh.wheels[i].lx) || 1, x = out * hx * grow * 0.42, d = mesh(new THREE.CylinderGeometry(r1, r1, 0.026, 40).rotateZ(PI / 2), disc, wh.spin.children[0]); d.scale.setScalar(1 / grow); d.position.x = x / grow;
      copies(new THREE.CylinderGeometry(0.0065, 0.0065, 0.029, 6).rotateZ(PI / 2), dark, d, 48, (o, n) => { const t = n * PI / 8 + (n % 3) * 0.13, q = r1 * (0.62 + (n % 3) * 0.13); o.position.set(0, Math.cos(t) * q, Math.sin(t) * q); });
      const g = new THREE.Group(); g.position.x = x; wh.g.add(g); const face = i < 2 ? PI * 0.22 : PI * 0.78; g.rotation.x = -face;
      mesh(arcOf(r1 * 0.58, r1 * 1.1, 0.62, 0.085), red, g); copies(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 12).rotateZ(PI / 2), pin, g, 3, (o, n) => { const t = (n - 1) * 0.38; o.position.set(0, Math.sin(t) * r1 * 0.84, -Math.cos(t) * r1 * 0.84); });
    }
  }

  // ---- Lightweight Kit: a carbon hood laid over the real one, its pins, and a red pull strap on the tail.
  if (has("lightweight-kit")) {
    const z0 = nose(0, Y(rig.hood - 0.1)) + 0.1, z1 = Math.max(z0 + 0.35, -(a - rig.ws) - 0.1), half = w * 0.33, N = 6, P = [], UVs = [], I = [], H = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H.push(top((i / N * 2 - 1) * half, z0 + (z1 - z0) * j / N, null));
    const known = H.filter(h => h !== null).sort((p, q) => p - q), mid = known.length ? known[known.length >> 1] : Y(rig.hood);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * (N + 1) + i, h = H[k] === null || Math.abs(H[k] - mid) > 0.24 ? mid : H[k]; P.push((i / N * 2 - 1) * half, h + 0.013, z0 + (z1 - z0) * j / N); UVs.push(i / N, j / N); if (i < N && j < N) I.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UVs, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: weave(16), roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide }); if (!m.map) m.color.set("#1b1d21"); mesh(g, m, body);
    const pinned = std("#dfe3e7", 0.25, 0.9); for (const s of [-1, 1]) for (const z of [z0 + 0.07, z1 - 0.07]) { const y = top(s * half * 0.82, z, mid); mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 14), pinned, body).position.set(s * half * 0.82, y + 0.02, z); mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.035, 8), pinned, body).position.set(s * half * 0.82, y + 0.036, z); }
    const y = Y(veh.hDep + 0.16), zt = tail(w * 0.22, y); mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 18, PI).rotateZ(PI).scale(0.8, 1.5, 1), std("#d12a1c", 0.7), body).position.set(w * 0.22, y, zt + 0.014);
  }

  // ---- Armor Plating: three bolted steel plates down each side, standing just proud of the doors.
  if (has("armor-plating")) {
    const steel = std("#6b7076", 0.52, 0.7), weld = std("#8b6a4a", 0.7, 0.5), z0 = -a + veh.r + 0.13, z1 = b - veh.r - 0.13, y0 = Y(Math.max(veh.hBelly + 0.17, 0.34)), y1 = Math.max(y0 + 0.3, Y((rig.belt || 1) - 0.06)), n = 3, len = (z1 - z0) / n;
    if (len > 0.1) for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const z = z0 + len * (i + 0.5), xs = [y0 + 0.08, (y0 + y1) / 2, y1 - 0.06].map(y => flank(s, y, z)), x = Math.min(w / 2 + 0.1, Math.max(...xs)) + 0.022, h = y1 - y0 - (i === 1 ? 0 : 0.05);
      mesh(new THREE.BoxGeometry(0.024, h, len - 0.022), steel, body).position.set(s * x, y0 + h / 2, z); mesh(new THREE.BoxGeometry(0.014, 0.035, len - 0.07), weld, body).position.set(s * (x + 0.014), y0 + h * 0.5, z);
      copies(bolt, dark, body, 8, (o, k) => o.position.set(s * (x + 0.013), y0 + 0.045 + (k >> 2) * (h - 0.09), z + (k % 4 / 3 - 0.5) * (len - 0.1)));
    }
  }

  const ramTop = Y(Math.max(veh.hApp, 0.24) + 0.36);
  // ---- Ram Bumper: a steel wedge across the nose, ribbed behind, with a pipe along its top edge.
  if (has("ram-bumper")) {
    const steel = std("#565b61", 0.5, 0.75), edge = std("#d9a021", 0.55, 0.25), y0 = Y(Math.max(veh.hApp, 0.24)), y = (y0 + ramTop) / 2, h = ramTop - y0, zn = Math.min(nose(0, y), nose(w * 0.25, y), nose(-w * 0.25, y)) - 0.05, half = w * 0.46, out = 0.2, run = Math.hypot(half, out), turn = Math.atan2(out, half);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * half / 2, y, zn - out / 2); g.rotation.y = -s * turn; body.add(g);
      mesh(new THREE.BoxGeometry(run, h, 0.03), steel, g); mesh(new THREE.BoxGeometry(run, 0.045, 0.036), edge, g).position.y = -h / 2 + 0.02; copies(new THREE.BoxGeometry(0.02, h * 0.86, 0.05), steel, g, 5, (o, i) => o.position.set((i / 4 - 0.5) * run * 0.86, 0, -0.03)); copies(bolt, dark, g, 6, (o, i) => o.position.set((i / 5 - 0.5) * run * 0.9 + 0.05, h * 0.34, -0.02));
      tube(V(0, ramTop, zn - out), V(s * half, ramTop, zn), 0.03, steel, body, 12); tube(V(s * w * 0.24, y, zn - 0.06), V(s * w * 0.24, y, zn + 0.22), 0.035, dark, body);
    }
    mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 12), steel, body).position.set(0, y, zn - out); mesh(new THREE.SphereGeometry(0.034, 12, 8), steel, body).position.set(0, ramTop, zn - out);
  }

  // ---- Radiator Guard: a welded cage of bars in front of the grille.
  if (has("radiator-guard")) {
    const bar = std("#2b2e33", 0.45, 0.8), half = w * 0.27, y1 = Math.max(Y(rig.hood - 0.07), ramTop + 0.16), y0 = Math.max(has("ram-bumper") ? ramTop + 0.05 : Y(Math.max(veh.hApp, 0.24) + 0.2), y1 - 0.42), zn = Math.min(...[-half, 0, half].flatMap(x => [nose(x, y0 + 0.03, 9), nose(x, (y0 + y1) / 2, 9), nose(x, y1 - 0.03, 9)]), zf + 0.5) - 0.07;
    for (const y of [y0, y1]) tube(V(-half, y, zn), V(half, y, zn), 0.019, bar, body); for (const s of [-1, 1]) { tube(V(s * half, y0, zn), V(s * half, y1, zn), 0.019, bar, body); for (const y of [y0, y1]) { mesh(new THREE.SphereGeometry(0.02, 10, 8), bar, body).position.set(s * half, y, zn); tube(V(s * half, y, zn), V(s * half, y, nose(s * half, y, zn + 0.1) + 0.03), 0.013, bar, body, 8); } }
    copies(new THREE.CylinderGeometry(0.0075, 0.0075, y1 - y0, 6), bar, body, 13, (o, i) => o.position.set(-half + (i + 1) * half * 2 / 14, (y0 + y1) / 2, zn)); copies(new THREE.CylinderGeometry(0.0075, 0.0075, half * 2, 6).rotateZ(PI / 2), bar, body, 4, (o, i) => o.position.set(0, y0 + (i + 1) * (y1 - y0) / 5, zn - 0.008));
  }

  // ---- Run-Flat Tires: the orange band that marks the stiff wall, with its ticks.
  if (has("run-flats")) {
    const band = std("#ff7a1e", 0.6), ring = new THREE.TorusGeometry(R * 0.83, 0.0065, 6, 56).rotateY(PI / 2);
    for (const wh of wheels) for (const s of [-1, 1]) { const node = wh.spin.children[0]; mesh(ring, band, node).position.x = s * (hx - 0.003); copies(new THREE.BoxGeometry(0.008, 0.045, 0.02), band, node, 12, (o, i) => { const t = i * PI / 6; o.rotation.x = t; o.position.set(s * (hx - 0.002), Math.cos(t) * R * 0.77, Math.sin(t) * R * 0.77); }); }
  }

  // ---- Police Scanner: its box and two whips at the back of the roof.
  if (has("police-scanner")) {
    const z = Math.min(zr - 0.35, -(a - rig.ws) + rig.rake + 0.95), y = top(0, z, Y(rig.roof)), lamp = new THREE.MeshStandardMaterial({ color: "#2a0704", emissive: "#ff3a1e", emissiveIntensity: 2.2 });
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.13), dark, body).position.set(0, y + 0.027, z); mesh(new THREE.SphereGeometry(0.011, 8, 6), lamp, body).position.set(0.07, y + 0.054, z - 0.03);
    for (const [x, l] of [[-0.3, 0.85], [0.3, 0.6]]) { const f = top(x, z, y); mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.04, 14), dark, body).position.set(x, f + 0.02, z); mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 10), std("#c9ced3", 0.3, 0.9), body).position.set(x, f + 0.08, z); tube(V(x, f + 0.1, z), V(x * 1.06, f + l, z + l * 0.16), 0.0045, dark, body, 6); mesh(new THREE.SphereGeometry(0.009, 8, 6), dark, body).position.set(x * 1.06, f + l, z + l * 0.16); tube(V(x, f + 0.01, z), V(0, y + 0.02, z), 0.005, dark, body, 5); }
  }

  // ---- Fake Plates: a plate in a flipping frame at each end.
  if (has("fake-plates")) {
    const art = new THREE.MeshStandardMaterial({ color: "#ffffff", map: plateArt(), roughness: 0.5 }), frame = std("#0f1012", 0.5, 0.5);
    for (const s of [-1, 1]) {
      const y = s > 0 ? Y(Math.min(Math.max(veh.hDep + 0.3, 0.55), 1)) : has("ram-bumper") ? ramTop - 0.17 : Y(Math.max(veh.hApp, 0.24) + 0.18), find = s > 0 ? tail : nose, zs = [-0.15, 0, 0.15].map(x => find(x, y)), z = (s > 0 ? Math.max(...zs) : Math.min(...zs) - (has("ram-bumper") ? 0.29 : 0)) + s * 0.03, g = new THREE.Group(); g.position.set(0, y, z); if (s < 0) g.rotation.y = PI; body.add(g);
      mesh(new THREE.BoxGeometry(0.36, 0.19, 0.03), frame, g); mesh(new THREE.PlaneGeometry(0.32, 0.155), art, g).position.z = 0.017; for (const q of [-1, 1]) mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10).rotateZ(PI / 2), std("#c9ced3", 0.3, 0.9), g).position.set(q * 0.2, 0, 0);
    }
  }
}
