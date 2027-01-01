// Somebody of the crew, on foot (js/heist-inside.js, and on the freight tram in js/heist.js): the driver's figure (js/driver.js) in their own
// colors, with what they wear on their head. It walks, runs, carries, kneels and works as js/mechanic.js does, on a flat floor of its own.
import * as THREE from "../vendor/three.module.min.js";
import { Mechanic } from "./mechanic.js";
import { Bits } from "./camp.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const HIP = 0.97, KNEEL = 0.53, FLAT = { height: () => 0 };
// the finishes the figure was drawn with (tools/rig-hero/driver.mjs, TONE), and what each becomes
const TONES = [["skin", 0xd4a68f], ["skin", 0xc77d68], ["skin", 0xbd7565], ["hair", 0x3a2b21], ["hair", 0x54402f], ["hair", 0x3f2d22], ["top", 0x4b4b41], ["tee", 0x7d8894], ["legs", 0x3a5877], ["legs", 0x6c8aa6]].map(([k, h]) => { const c = new THREE.Color(h), l = Math.hypot(c.r, c.g, c.b); return { k, c, u: [c.r / l, c.g / l, c.b / l], l }; });
const dyed = new WeakMap();
function dye(model, look, mask) {
  const key = [look.top, look.legs, look.skin, look.hair, mask].join(); let M = dyed.get(model); if (!M) dyed.set(model, M = new Map()); if (M.has(key)) return M.get(key); const out = {}, to = { top: new THREE.Color(look.top), legs: new THREE.Color(look.legs), skin: new THREE.Color(look.skin), hair: new THREE.Color(look.hair), tee: new THREE.Color(look.top).multiplyScalar(0.55), wool: new THREE.Color("#17181b") };
  for (const d of ["near", "far"]) {
    const m = model[d], g = m.geometry, c = g.attributes.color, p = g.attributes.position, sk = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = m.skeleton.bones.map(b => b.name), q0 = new THREE.Vector3(), head = names.indexOf("head"), neck = names.indexOf("neck"), A = new Float32Array(c.count * 4);
    for (let i = 0; i < c.count; i++) {
      const r = c.getX(i), q = c.getY(i), b = c.getZ(i), a = c.getW(i), l = Math.hypot(r, q, b) || 1e-6; let best = null, bd = 0.02; for (const t of TONES) { const dd = (r / l - t.u[0]) ** 2 + (q / l - t.u[1]) ** 2 + (b / l - t.u[2]) ** 2 + 0.004 * Math.abs(Math.log(l / t.l)); if (dd < bd) { bd = dd; best = t; } }
      let k = best && best.k, w = 0; for (let j = 0; j < 4; j++) if ([sk.getX(i), sk.getY(i), sk.getZ(i), sk.getW(i)][j] === head || [sk.getX(i), sk.getY(i), sk.getZ(i), sk.getW(i)][j] === neck) w += [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)][j];
      q0.fromBufferAttribute(p, i).applyMatrix4(m.skeleton.boneInverses[head]); const up = q0.y; if (k === "hair" && w < 0.5) k = null; if (k === "top" && w > 0.9 && up > 0.03) k = "hair"; if (k === "skin" && a > 0.9 && w < 0.5) k = null;
      if (mask && w > 0.5 && (k === "skin" || k === "hair") && !(up > mask[0] && up < mask[1] && q0.z < -0.03)) { A[i * 4] = to.wool.r; A[i * 4 + 1] = to.wool.g; A[i * 4 + 2] = to.wool.b; A[i * 4 + 3] = 0.95; continue; }
      const t = k && to[k], f = t ? clamp(l / best.l, 0.35, 1.25) * (k === "skin" ? 0.86 : 1) : 1; A[i * 4] = t ? Math.min(1, t.r * f) : r; A[i * 4 + 1] = t ? Math.min(1, t.g * f) : q; A[i * 4 + 2] = t ? Math.min(1, t.b * f) : b; A[i * 4 + 3] = a;
    }
    const n = new THREE.BufferGeometry(); for (const q in g.attributes) n.setAttribute(q, g.attributes[q]); n.setAttribute("color", new THREE.Float32BufferAttribute(A, 4)); n.setIndex(g.index); out[d] = { geometry: n, skeleton: m.skeleton, bindMatrix: m.bindMatrix };
  }
  M.set(key, out); return out;
}
// What is on the head, in the head joint's own axes: face toward -z, the crown about 0.14 above it
function hat(kind, look) {
  const b = new Bits(), C = look.top, D = "#1b1d21"; if (!kind || kind === "bald") return null;
  const dome = (r, y, h, col, cut = Math.PI / 2) => b.add(new THREE.SphereGeometry(r, 30, 16, 0, Math.PI * 2, 0, cut).scale(0.86, h, 1.06), col, 0, y, 0.012);
  if (kind === "cap") { dome(0.116, 0.066, 0.98, C); b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.012, 16, 1, false, Math.PI / 2, Math.PI).scale(0.92, 1, 1.25), C, 0, 0.074, -0.1, -0.1); } else if (kind === "beanie") { dome(0.118, 0.06, 1.1, C); b.add(new THREE.TorusGeometry(0.104, 0.014, 8, 22).rotateX(Math.PI / 2).scale(0.87, 1, 1.07), C, 0, 0.068, 0.012); } else if (kind === "flat") { b.add(new THREE.SphereGeometry(0.125, 18, 10).scale(0.9, 0.3, 1.12), C, 0, 0.113, -0.012, 0.12); }
  else if (kind === "bun") b.add(new THREE.SphereGeometry(0.05, 14, 10), look.hair, 0, 0.1, 0.115); else if (kind === "band") { b.add(new THREE.CylinderGeometry(0.105, 0.105, 0.026, 22, 1, true).scale(0.84, 1, 1.03), "#d9d2c2", 0, 0.088, 0.01, 0.1); b.add(new THREE.SphereGeometry(0.04, 12, 8).scale(0.8, 1.7, 0.8), look.hair, 0, 0.02, 0.125); }
  else if (kind === "phones") { b.add(new THREE.TorusGeometry(0.102, 0.009, 8, 22, Math.PI), D, 0, 0.045, 0.01); for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 14).rotateZ(Math.PI / 2), "#3f8f6a", s * 0.096, 0.022, 0.01); }
  if (kind === "glasses" || kind === "shades") { for (const s of [-1, 1]) { b.add(kind === "shades" ? new THREE.BoxGeometry(0.05, 0.032, 0.008) : new THREE.TorusGeometry(0.0225, 0.0042, 6, 20), D, s * 0.032, 0.027, -0.104); b.box(0.004, 0.005, 0.1, D, s * 0.072, 0.03, -0.05); } b.box(0.022, 0.004, 0.005, D, 0, 0.032, -0.104); }
  return b;
}

export const YOU = { top: "#4b4b41", legs: "#3a5877", skin: "#d4a68f", hair: "#3a2b21", head: "", size: 1 };
const hatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
export class Actor extends Mechanic {
  // look: a person (js/heist-crew.js) or YOU. mask: with a wool mask on, as on a job. parent: what it is put in.
  constructor(model, look, parent, { mask = true, shadow = true } = {}) {
    super({ scene: parent, world: FLAT }, dye(model, look, mask ? [0.068, 0.108] : null)); const g = this.group; this.look0 = look; this.size = look.size || 1; g.visible = true; g.scale.setScalar(this.size); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = shadow; }); this.at = [0, 0]; this.yaw = 0; this.pace = 0; this.phase = Math.random(); this.time = 0; this.work = 0; this.crouch = 0; this.lean = 0; this.last = [0, 0]; this.floor = 0;
    const kind = mask && look.head !== "phones" && look.head !== "glasses" && look.head !== "shades" ? "" : look.head, h = hat(kind, look); if (h) { const m = this.hat = h.mesh(hatMat); m.position.y = 0.062; m.castShadow = shadow; this.bones.head.add(m); } this.in = new THREE.Group(); g.add(this.in);      // (what is carried hangs in `in`, in front of the belly)
  }
  put(x, z, yaw) { this.at[0] = this.last[0] = x; this.at[1] = this.last[1] = z; this.yaw = yaw; this.pace = 0; }
  // Where it is now, and what it does there. hold: carries something in front · at [x, y, z]: what the hands work on · kneel · turn: the hands go to and fro · face: which way to look when standing still
  update(dt, { x = this.at[0], z = this.at[1], hold = false, at = null, kneel = false, turn = true, face = null } = {}) {
    const ease = r => 1 - Math.exp(-dt * r), g = this.group, dx = x - this.last[0], dz = z - this.last[1], step = Math.hypot(dx, dz); this.at[0] = this.last[0] = x; this.at[1] = this.last[1] = z; if (step > 2) this.pace = 0; else this.pace += ((dt > 0 ? step / dt : 0) - this.pace) * ease(12);
    let want = this.yaw; if (step > 0.004) want = Math.atan2(-dx, -dz); else if (at) want = Math.atan2(-(at[0] - x), -(at[2] - z)); else if (face != null) want = face; this.yaw += wrap(want - this.yaw) * ease(10);
    const S = this.size, pace = this.pace / S, moving = step > 0.004, busy = !!at && !moving, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); this.crouch += ((busy && kneel ? 1 : 0) - this.crouch) * ease(7); this.work += ((busy || hold ? 1 : 0) - this.work) * ease(9); if (busy && turn && !hold) this.time += dt; else if (!busy) this.time = 0;
    const c = smooth(this.crouch), run = clamp((pace - 1.2) / 2.5, 0, 1), move = clamp(pace / 0.7, 0, 1), cycle = clamp(0.95 + 0.42 * pace, 0.95, 2.4); this.phase = (this.phase + (step > 2 ? 0 : step) / S / cycle) % 1; const hy = mix(HIP - 0.035 * move - 0.05 * run, KNEEL, c) + Math.cos(this.phase * 4 * Math.PI) * 0.018 * move;
    g.position.set(x, this.floor + hy * S, z); g.rotation.set(0, this.yaw, 0);
    let lean = -0.03 - 0.05 * move - 0.16 * run + (hold ? 0.1 : 0); const T = this.look; let target = null;
    if (busy && !hold) { const a = at[0] - x, b = at[2] - z; T[0] = (a * cy - b * sy) / S; T[1] = Math.min((at[1] - this.floor) / S - hy, 1.72 - hy); T[2] = (a * sy + b * cy) / S; target = at; let best = 9; for (let q = -0.04; q > -1.15; q -= 0.03) { const far = Math.max(0, Math.hypot(T[1] - 0.487 * Math.cos(q), T[2] - 0.487 * Math.sin(q)) - 0.5) - q * 0.12; if (far < best) { best = far; lean = q; } } }
    else if (hold) { T[0] = 0; T[1] = 0.2; T[2] = -0.36; } this.lean += (lean - this.lean) * ease(8); const pw = this.pace; this.pace = pace; const fl = { height: () => this.floor };
    const scale = S !== 1; this._pose(c, move, run, 1, null, scale ? { height: () => g.position.y - hy } : fl, target); this.pace = pw; this.in.position.set(0, 0.14, -0.4);
  }
}
