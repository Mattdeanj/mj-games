// What the racing, demolition and heist gear cards look like on the rig (GEAR_IN in rigs.js). Called from gearLooks in
// gear-looks.js with its own tools. Every part asks the survey of the bodywork
// (gear-fit.js) where to go, so it sits on any rig.
// Body axes: x to the right, y up (Y(h) is h metres over the ground), the nose at -z.
import * as THREE from "../vendor/three.module.min.js";
import { steps } from "./gear-fit.js";
import { weld } from "./gear-weld.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
// A small picture drawn in code, for a material: nothing to download. null where there is no page (the tests in Node).
const drawn = (w, h, draw) => { if (typeof document === "undefined") return null; const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export const weave = (n = 1) => { const t = drawn(32, 32, g => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const q = g.createLinearGradient(x * 8, y * 8, x * 8 + 8, y * 8), on = (x + y) % 4 < 2; q.addColorStop(0, on ? "#2d3036" : "#101114"); q.addColorStop(1, on ? "#1b1d21" : "#181a1d"); g.fillStyle = q; g.fillRect(x * 8, y * 8, 8, 8); } }); if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(n, n); } return t; };
export const plateArt = (text = "N0T M3") => drawn(256, 128, g => { g.fillStyle = "#f2efe4"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#b5392c"; g.fillRect(0, 0, 256, 22); g.strokeStyle = "#28303c"; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118); g.fillStyle = "#1c2a4a"; g.font = "700 76px Arial, sans-serif"; g.textAlign = "center"; g.fillText(text, 128, 102, 226); });
// A wing's section, run out along x, width w and chord c.
export const foil = (w, c, t = 0.14) => { const s = new THREE.Shape(); s.moveTo(-c / 2, 0); s.bezierCurveTo(-c / 2, c * t, -c * 0.1, c * t * 0.9, c / 2, c * 0.1); s.lineTo(c / 2, c * 0.075); s.bezierCurveTo(0, -c * t * 0.9, -c / 2, -c * t * 0.8, -c / 2, 0); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -w / 2).rotateY(-PI / 2); };
// An arc of a ring, seen along x: a brake caliper, with r0 to r1 and half an angle.
export const arcOf = (r0, r1, half, deep) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, -half, half, false); s.absarc(0, 0, r0, half, -half, true); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -deep / 2).rotateY(PI / 2); };

export function roadLooks({ rig, veh, has, body, wheels, Y, G, S, top, mesh, tube, copies, std, tyres, roof }) {
  if (rig.pod) return;
  const a = veh.a, b = veh.b, w = rig.w, zf = -(a + (rig.fo || 0.8)), zr = b + (rig.ro || 0.8);
  const nose = (x, y, or = zf) => S.nose(x, y, or), flank = (s, y, z, or = w / 2 - 0.02) => S.flank(s, y, z, or);
  const dark = std("#17191c", 0.5, 0.6), bolt = new THREE.SphereGeometry(0.013, 8, 5);

  // ---- Rear Wing: a carbon plane across the tail on two swan necks, with end plates. Over a wing the rig already has, a second plane.
  if (has("rear-wing")) {
    const z = zr - 0.26, span = Math.min(1.72, w * 0.9), at = S.topOf(-span / 2, span / 2, z - 0.1, z + 0.3) || { hi: Y(rig.belt || 0.9), mid: Y(rig.belt || 0.9) }, base = at.hi, y = base + (base > Y(rig.roof - 0.4) || base - at.mid > 0.3 ? 0.17 : 0.32);
    // the necks stand where the deck is highest under the plane, the same each side
    let x = w * 0.27, best = -9; for (const q of steps(0.14, span / 2 - 0.05, 0.05, w * 0.27)) { const h = Math.min(top(q, z - 0.03, -9), top(-q, z - 0.03, -9), top(q, z + 0.06, -9), top(-q, z + 0.06, -9)) - Math.abs(q - w * 0.27) * 0.35; if (h > best + 0.02) { best = h; x = q; } }
    const carbon = new THREE.MeshStandardMaterial({ color: "#ffffff", map: weave(6), roughness: 0.35, metalness: 0.25 }); if (!carbon.map) carbon.color.set("#1b1d21");
    const plane = mesh(foil(span, 0.3), carbon, body); plane.position.set(0, y, z + 0.06); plane.rotation.x = -0.16;
    const flap = mesh(foil(span, 0.12), carbon, body); flap.position.set(0, y + 0.075, z + 0.24); flap.rotation.x = -0.55;
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.012, 0.2, 0.4), dark, body).position.set(s * span / 2, y + 0.02, z + 0.1);
      mesh(new THREE.BoxGeometry(0.014, 0.02, 0.4), std("#c8261c", 0.4, 0.2), body).position.set(s * span / 2, y + 0.11, z + 0.1);
      const foot = top(s * x, z - 0.04, base); tube(V(s * x, foot - 0.01, z - 0.04), V(s * x, y + 0.03, z - 0.02), 0.014, dark, body, 8); tube(V(s * x, Math.min(foot, top(s * x, z + 0.07, foot)) - 0.01, z + 0.07), V(s * x, y, z + 0.1), 0.014, dark, body, 8); mesh(new THREE.BoxGeometry(0.06, 0.012, 0.18), dark, body).position.set(s * x, foot + 0.006, z + 0.015);
    }
  }

  // ---- Big Brakes: a drilled disc turning in each wheel and a red six-piston caliper standing over it.
  if (has("big-brakes")) {
    const disc = std("#a9aeb4", 0.28, 0.95), red = std("#d12a1c", 0.35, 0.15), pin = std("#e6e8ea", 0.25, 0.9);
    for (const [i, wh] of wheels.entries()) {
      // in the middle of this wheel, inside its own rim; a hat carries the disc on the hub
      const t = tyres[i], out = Math.sign(veh.wheels[i].lx) || 1, half = (t.out + t.in) / 2, mid = (t.out - t.in) / 2, rimR = t.rim ? Math.max(t.rim.max.y, t.rim.max.z) / (veh.monster ? veh.r / (rig.tire * 0.0127) : 1) * t.k : t.R * t.k * 0.62, r1 = Math.min(t.R * t.k * 0.5, rimR * 0.84), x = out * (mid + half * 0.3);
      const d = new THREE.Group(); d.position.set(x / t.k * t.flip, 0, 0); d.scale.setScalar(1 / t.k); t.node.add(d); mesh(new THREE.CylinderGeometry(r1, r1, 0.026, 40).rotateZ(PI / 2), disc, d); mesh(new THREE.CylinderGeometry(r1 * 0.42, r1 * 0.5, half * 1.1, 24).rotateZ(PI / 2), disc, d).position.x = -out * t.flip * half * 0.53;
      copies(new THREE.CylinderGeometry(0.0065, 0.0065, 0.029, 6).rotateZ(PI / 2), dark, d, 48, (o, n) => { const t = n * PI / 8 + (n % 3) * 0.13, q = r1 * (0.62 + (n % 3) * 0.13); o.position.set(0, Math.cos(t) * q, Math.sin(t) * q); });
      const g = new THREE.Group(); g.position.set(x, t.up, 0); wh.g.add(g); const face = i < 2 ? PI * 0.22 : PI * 0.78; g.rotation.x = -face;
      mesh(arcOf(r1 * 0.58, r1 * 1.08, 0.62, 0.085), red, g); copies(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 12).rotateZ(PI / 2), pin, g, 3, (o, n) => { const t = (n - 1) * 0.38; o.position.set(0, Math.sin(t) * r1 * 0.84, -Math.cos(t) * r1 * 0.84); });
    }
  }

  // ---- Lightweight Kit: a carbon hood laid over the real one, its pins, and a red pull strap on the tail.
  if (has("lightweight-kit")) {
    const z0 = nose(0, Y(rig.hood - 0.1)) + 0.1, z1 = Math.max(z0 + 0.35, -(a - rig.ws) - 0.1), N = 16, P = [], UVs = [], I = [], H = [], zm = (z0 + z1) / 2, mid = top(0, zm, Y(rig.hood));
    // as wide as the hood is before it drops to the wheels, and only where there is a hood: each square lies on the metal under it or is left out
    let half = w * 0.33; while (half > 0.12 && Math.min(top(half, zm, -9), top(-half, zm, -9)) < mid - 0.16) half -= 0.02;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N * 2 - 1) * half, z = z0 + (z1 - z0) * j / N, q = S.topOf(x - 0.025, x + 0.025, z - 0.025, z + 0.025); H.push(q && q.mid); P.push(x, (q ? q.mid : mid) + 0.011, z); UVs.push(i / N, j / N); }
    const flat = (...k) => { const h = k.map(q => H[q]); return !h.includes(null) && Math.max(...h) - Math.min(...h) < 0.09 && Math.abs(h[0] - mid) < 0.3; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; if (flat(k, k + 1, k + N + 1, k + N + 2)) I.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UVs, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: weave(16), roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide }); if (!m.map) m.color.set("#1b1d21"); mesh(g, m, body);
    const pinned = std("#dfe3e7", 0.25, 0.9); for (const s of [-1, 1]) for (const z of [z0 + 0.07, z1 - 0.07]) { const y = top(s * half * 0.82, z, null); if (y === null || Math.abs(y - mid) > 0.3) continue; mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 14), pinned, body).position.set(s * half * 0.82, y + 0.012, z); mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.035, 8), pinned, body).position.set(s * half * 0.82, y + 0.03, z); }
    const y0 = G(veh.hDep) + 0.16, t = S.perch(1, [0.22, 0.16, 0.28, 0.1].map(x => x * w), steps(y0 - 0.06, y0 + 0.4, 0.03, y0), 0.045, 0.03); if (t) mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 18, PI).rotateZ(PI).scale(0.8, 1.5, 1), std("#d12a1c", 0.7), body).position.set(t.x, t.y, t.z + 0.006);
  }

  // ---- Armor Plating: three bolted steel plates down each side, standing just proud of the doors.
  if (has("armor-plating")) {
    const from = body.children.length, steel = std("#6b7076", 0.52, 0.7), seam = std("#8b6a4a", 0.7, 0.5), z0 = -a + veh.r + 0.13, z1 = b - veh.r - 0.13, n = 3, len = (z1 - z0) / n, yl = Math.max(G(veh.hBelly) + 0.1, Y(0.3)), yh = Math.max(yl + 0.3, Y((rig.belt || 1) - 0.06));
    if (len > 0.1) for (const s of [-1, 1]) {
      // the band of the flank that stands out: from where the body begins to where it leans in
      const rows = steps(yl, yh, 0.04).map(y => ({ y, q: S.flankOf(s, y - 0.02, y + 0.02, z0, z1) })).filter(r => r.q && r.q.share > 0.5), reach = Math.max(...rows.map(r => r.q.mid)), in_ = rows.filter(r => r.q.mid > reach - (rig.type === "f1" ? 0.34 : 0.2)); if (in_.length < 3) continue;
      const y0 = in_[0].y, y1 = Math.min(y0 + 0.75, in_[in_.length - 1].y);
      for (let i = 0; i < n; i++) {
        // each plate leans as the door behind it does, and stands off it on four spacers
        const z = z0 + len * (i + 0.5), h = y1 - y0 - (i === 1 ? 0 : 0.04), d = len / 2 - 0.03, lo = S.flankOf(s, y0, y0 + h * 0.35, z - d, z + d), hi = S.flankOf(s, y0 + h * 0.65, y0 + h, z - d, z + d), all = S.flankOf(s, y0, y0 + h, z - d, z + d); if (!all || all.share < 0.5 || h < 0.1) continue;
        const tilt = Math.max(-0.35, Math.min(0.35, lo && hi ? Math.atan2(lo.hi - hi.hi, h * 0.65) : 0)), g = new THREE.Group(); let x = 0; for (const t of [0.05, 0.28, 0.5, 0.72, 0.95]) { const q = S.flankOf(s, y0 + h * t - 0.02, y0 + h * t + 0.02, z - d, z + d); if (q) x = Math.max(x, q.hi + (t - 0.5) * h * Math.tan(tilt)); } x += 0.016;
        g.position.set(s * x, y0 + h / 2, z); g.rotation.z = s * tilt; body.add(g);
        mesh(new THREE.BoxGeometry(0.024, h, len - 0.022), steel, g); mesh(new THREE.BoxGeometry(0.014, 0.035, len - 0.07), seam, g).position.x = s * 0.014; copies(bolt, dark, g, 8, (o, k) => o.position.set(s * 0.013, -h / 2 + 0.045 + (k >> 2) * (h - 0.09), (k % 4 / 3 - 0.5) * (len - 0.1)));
        for (const ty of [-0.3, 0.3]) for (const tz of [-0.32, 0.32]) { const y = y0 + h / 2 + ty * h, px = x - ty * h * Math.tan(tilt), f = S.flank(s, y, z + tz * len); if (f !== null && px - f > 0.02 && px - f < 0.4) tube(V(s * (f - 0.01), y, z + tz * len), V(s * px, y, z + tz * len), 0.014, dark, body, 8); }
      }
    }
    weld(body, from);
  }

  const ram0 = Math.max(Y(0.24), Math.min(G(veh.hApp), Y(rig.hood) - 0.62)), ramTop = ram0 + 0.36;
  // ---- Ram Bumper: a steel wedge across the nose, ribbed behind, with a pipe along its top edge.
  if (has("ram-bumper")) {
    const steel = std("#565b61", 0.5, 0.75), edge = std("#d9a021", 0.55, 0.25), y0 = ram0, y = (y0 + ramTop) / 2, h = ramTop - y0, near = S.noseOf(-w * 0.27, w * 0.27, y0, ramTop), zn = (near ? near.lo : zf) - 0.03, half = w * 0.46, out = 0.2, run = Math.hypot(half, out), turn = Math.atan2(out, half);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * half / 2, y, zn - out / 2); g.rotation.y = -s * turn; body.add(g);
      mesh(new THREE.BoxGeometry(run, h, 0.03), steel, g); mesh(new THREE.BoxGeometry(run, 0.045, 0.036), edge, g).position.y = -h / 2 + 0.02; copies(new THREE.BoxGeometry(0.02, h * 0.86, 0.05), steel, g, 5, (o, i) => o.position.set((i / 4 - 0.5) * run * 0.86, 0, -0.03)); copies(bolt, dark, g, 6, (o, i) => o.position.set((i / 5 - 0.5) * run * 0.9 + 0.05, h * 0.34, -0.02));
      tube(V(0, ramTop, zn - out), V(s * half, ramTop, zn), 0.03, steel, body, 12); let arm = null; for (const k of [0.24, 0.18, 0.12, 0.3, 0.06]) for (const t of steps(y0 + 0.05, ramTop - 0.05, 0.04, y)) { const f = nose(s * w * k, t, null); if (f !== null && (!arm || f < arm.f - 0.05)) arm = { x: s * w * k, y: t, f }; } if (arm) tube(V(arm.x, arm.y, zn - out * (1 - Math.abs(arm.x) / half)), V(arm.x, arm.y, Math.max(zn + 0.04, Math.min(zn + 0.7, arm.f + 0.03))), 0.035, dark, body);
    }
    mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 12), steel, body).position.set(0, y, zn - out); mesh(new THREE.SphereGeometry(0.034, 12, 8), steel, body).position.set(0, ramTop, zn - out);
  }

  // ---- Radiator Guard: a welded cage of bars in front of the grille.
  if (has("radiator-guard")) {
    const bar = std("#2b2e33", 0.45, 0.8), /* the buggy's ram is tucked under its nose */ onRam = has("ram-bumper") && rig.type !== "buggy", low = onRam ? ramTop + 0.04 : G(veh.hApp) + 0.16, high = Math.max(Y(rig.hood) - 0.06, low + 0.24), half = rig.type === "f1" ? 0.17 : w * 0.27, tall = Math.max(0.22, Math.min(0.42, high - low));
    let q = S.perch(-1, [0], steps(low + tall / 2, Math.max(low + tall / 2, high - tall / 2), 0.03, high - tall / 2), half * 0.9, tall / 2 - 0.02);
    // it leans back as the nose does, and stands off it on four short arms
    if (onRam && high - low < 0.26) q = null;
    if (!q && onRam) { const n = S.noseOf(-w * 0.27, w * 0.27, ram0, ramTop), z = (n ? n.lo : zf) - 0.17; for (const s of [-1, 1]) { tube(V(s * 0.3, ramTop - 0.02, z + 0.05), V(s * 0.3, ramTop + 0.22, z + 0.05), 0.019, bar, body); } tube(V(-0.3, ramTop + 0.22, z + 0.05), V(0.3, ramTop + 0.22, z + 0.05), 0.019, bar, body); copies(new THREE.CylinderGeometry(0.0075, 0.0075, 0.24, 6), bar, body, 11, (o, i) => o.position.set((i - 5) * 0.05, ramTop + 0.1, z + 0.05)); copies(new THREE.CylinderGeometry(0.0075, 0.0075, 0.6, 6).rotateZ(PI / 2), bar, body, 3, (o, i) => o.position.set(0, ramTop + 0.055 + i * 0.055, z + 0.042)); }      // a nose too low for both: it stands on the bumper
    if (q) {
      const edge = k => { const e = S.noseOf(-half, half, q.y + k * tall * 0.5 - 0.05, q.y + k * tall * 0.5 + 0.05); return e ? e.lo : null; }, e0 = edge(-0.8), e1 = edge(0.8), lean = e0 !== null && e1 !== null ? Math.max(-0.2, Math.min(0.95, Math.atan2(e1 - e0, tall * 0.8))) : 0, g = new THREE.Group(), at = (u, v) => V(u, q.y + v * Math.cos(lean), zn + v * Math.sin(lean)); let zn = 9;
      for (const k of [-1, -0.5, 0, 0.5, 1]) { const v = k * tall / 2, e = S.noseOf(-half, half, q.y + v * Math.cos(lean) - 0.03, q.y + v * Math.cos(lean) + 0.03); if (e) zn = Math.min(zn, e.lo - v * Math.sin(lean)); } zn -= 0.05;
      g.position.set(0, q.y, zn); g.rotation.x = lean; body.add(g); const y0 = -tall / 2, y1 = tall / 2;
      for (const y of [y0, y1]) tube(V(-half, y, 0), V(half, y, 0), 0.019, bar, g); for (const s of [-1, 1]) { tube(V(s * half, y0, 0), V(s * half, y1, 0), 0.019, bar, g); for (const y of [y0, y1]) { mesh(new THREE.SphereGeometry(0.02, 10, 8), bar, g).position.set(s * half, y, 0);
        for (const k of [1, 0.8, 0.6, 0.4, 0.2, 0.05]) { const p = at(s * half * k, y), f = nose(p.x, p.y, null); if (f === null || f > p.z + 0.45) continue; tube(p, V(p.x, p.y, Math.max(p.z + 0.02, f + 0.02)), 0.013, bar, body, 8); break; } } }
      copies(new THREE.CylinderGeometry(0.0075, 0.0075, tall, 6), bar, g, 13, (o, i) => o.position.set(-half + (i + 1) * half * 2 / 14, 0, 0)); copies(new THREE.CylinderGeometry(0.0075, 0.0075, half * 2, 6).rotateZ(PI / 2), bar, g, 4, (o, i) => o.position.set(0, y0 + (i + 1) * tall / 5, -0.008));
    }
  }

  // ---- Run-Flat Tires: the orange band that marks the stiff wall, with its ticks.
  if (has("run-flats")) {
    const band = std("#ff7a1e", 0.6);
    for (const { node, R, wall } of tyres) for (const s of [-1, 1]) { mesh(new THREE.TorusGeometry(R * 0.83, 0.0065, 6, 56).rotateY(PI / 2), band, node).position.x = wall(s, 0.83) + s * 0.001; copies(new THREE.BoxGeometry(0.008, 0.045, 0.02), band, node, 12, (o, i) => { const t = i * PI / 6; o.rotation.x = t; o.position.set(wall(s, 0.77) + s * 0.001, Math.cos(t) * R * 0.77, Math.sin(t) * R * 0.77); }); }
  }

  // ---- Police Scanner: its box and two whips at the back of the roof.
  if (has("police-scanner")) {
    const z = Math.min(zr - 0.35, -(a - rig.ws) + rig.rake + 0.95, Math.max(-(a - rig.ws) + rig.rake + 0.4, roof().z1 - 0.1)), y = top(0, z, Y(rig.roof)), lamp = new THREE.MeshStandardMaterial({ color: "#2a0704", emissive: "#ff3a1e", emissiveIntensity: 2.2 });
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.13), dark, body).position.set(0, y + 0.027, z); mesh(new THREE.SphereGeometry(0.011, 8, 6), lamp, body).position.set(0.07, y + 0.054, z - 0.03);
    for (const [x0, l] of [[-0.3, 0.85], [0.3, 0.6]]) { let x = x0, f = top(x, z, -9); while (f < y - 0.12 && Math.abs(x) > 0.16) f = top(x -= Math.sign(x) * 0.03, z, -9); f = f < y - 0.3 ? y : f; mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.04, 14), dark, body).position.set(x, f + 0.02, z); mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 10), std("#c9ced3", 0.3, 0.9), body).position.set(x, f + 0.08, z); tube(V(x, f + 0.1, z), V(x * 1.06, f + l, z + l * 0.16), 0.0045, dark, body, 6); mesh(new THREE.SphereGeometry(0.009, 8, 6), dark, body).position.set(x * 1.06, f + l, z + l * 0.16); tube(V(x, f + 0.01, z), V(0, y + 0.02, z), 0.005, dark, body, 5); }
  }

  // ---- Fake Plates: a plate in a flipping frame at each end.
  if (has("fake-plates")) {
    const art = new THREE.MeshStandardMaterial({ color: "#ffffff", map: plateArt(), roughness: 0.5 }), frame = std("#0f1012", 0.5, 0.5);
    for (const s of [-1, 1]) {
      const ram = s < 0 && has("ram-bumper"), y0 = s > 0 ? Math.min(Math.max(G(veh.hDep) + 0.3, Y(0.55)), Y(1)) : Math.max(G(veh.hApp), Y(0.24)) + 0.18, q = S.perch(s, [0], steps(y0 - 0.06, y0 + 0.36, 0.03, y0), 0.17, 0.09), g = new THREE.Group(); if (!q && !ram) continue;
      const near = ram && S.noseOf(-w * 0.27, w * 0.27, ram0, ramTop), z = ram ? (near ? near.lo : zf) - 0.265 : q.z + s * 0.02, y = ram ? ramTop - 0.17 : q.y; g.position.set(0, y, z); if (s < 0) g.rotation.y = PI; body.add(g);
      if (!ram) { const l = Math.abs(q.z - q.mid) + 0.04; mesh(new THREE.BoxGeometry(0.1, 0.06, l), frame, g).position.z = -l / 2; }
      mesh(new THREE.BoxGeometry(0.36, 0.19, 0.03), frame, g); mesh(new THREE.PlaneGeometry(0.32, 0.155), art, g).position.z = 0.017; for (const q of [-1, 1]) mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10).rotateZ(PI / 2), std("#c9ced3", 0.3, 0.9), g).position.set(q * 0.2, 0, 0);
    }
  }
}
