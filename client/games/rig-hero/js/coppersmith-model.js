// The Coppersmith on screen, truck, robot and everything between (js/coppersmith.js changes one into the other; js/coppersmith-pose.js says where each piece goes). buildRig hands it
// either form, and the model stays the same one through every change.
// The file (tools/rig-hero/rigs/coppersmith.mjs) has some 50 stiff pieces in 18 finishes, right-hand ones only. Drawn piece by piece that is near 300 draws. So here both sides are laid
// into one mesh for each finish, and every piece is a "bone" of it that moves all of its points alike: 18 draws, and nothing bends.
import * as THREE from "../vendor/three.module.min.js";
import { PARTS, place, SHOOT } from "./coppersmith-pose.js";
import { Puppet } from "./coppersmith-moves.js";
import { Weapons } from "./coppersmith-weapon-models.js";
import { arm } from "./cannon.js";

const AXLE = -3.15, CROUCH = SHOOT.drop, HIP = [0.72, 3.85], KNEE = 2.3, ANKLE = 0.42, clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// The wheels in the truck's drawing: [across, up, along] of the middle of each, m
const WHEELS = { WheelF: [1.12, 0.52, AXLE], WheelM: [1.02, 0.52, 2.25], WheelR: [1.02, 0.52, 3.4] }, TIRE = 0.52;

// Both sides of every piece, by finish.
function merge(scene, names) {
  const by = new Map(), v = new THREE.Vector3(), N = new THREE.Matrix3(), boxes = names.map(() => new THREE.Box3()); scene.updateMatrixWorld(true);
  names.forEach(([name, left], bone) => {
    const src = scene.getObjectByName(name); if (!src) throw new Error("The Coppersmith has no " + name); const home = src.matrixWorld.clone().premultiply(new THREE.Matrix4().copy(scene.matrixWorld).invert());      // (the pieces are drawn where the truck has them)
    src.traverse(o => { if (!o.isMesh) return; const key = o.material.name; if (!by.has(key)) by.set(key, { mat: o.material, list: [], n: 0, m: 0, tint: false }); const B = by.get(key), g = o.geometry; if (g.attributes.color) { B.tint = true; B.mat = o.material; } B.list.push({ o, bone, left, home }); B.n += g.attributes.position.count; B.m += g.index.count; });
  });
  const out = []; for (const [key, B] of by) {
    const P = new Float32Array(B.n * 3), Q = new Int8Array(B.n * 4), C = B.tint ? new Uint8Array(B.n * 4).fill(255) : null, I = new (B.n > 65535 ? Uint32Array : Uint16Array)(B.m), S = new Uint8Array(B.n * 4), W = new Uint8Array(B.n * 4); let at = 0, k = 0;
    for (const { o, bone, left } of B.list) {
      const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, M = o.matrixWorld, sx = left ? -1 : 1, flip = (M.determinant() < 0) !== !!left; N.getNormalMatrix(M);
      for (let i = 0; i < p.count; i++) {
        const j = at + i; v.fromBufferAttribute(p, i).applyMatrix4(M); v.x *= sx; P[j * 3] = v.x; P[j * 3 + 1] = v.y; P[j * 3 + 2] = v.z; boxes[bone].expandByPoint(v);
        v.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); Q[j * 4] = Math.round(v.x * sx * 127); Q[j * 4 + 1] = Math.round(v.y * 127); Q[j * 4 + 2] = Math.round(v.z * 127); S[j * 4] = bone; W[j * 4] = 255;
        if (C && c) { C[j * 4] = Math.round(c.getX(i) * 255); C[j * 4 + 1] = Math.round(c.getY(i) * 255); C[j * 4 + 2] = Math.round(c.getZ(i) * 255); }
      }
      const x = g.index; for (let i = 0; i < x.count; i += 3) { I[k++] = at + x.getX(i); I[k++] = at + x.getX(i + (flip ? 2 : 1)); I[k++] = at + x.getX(i + (flip ? 1 : 2)); } at += p.count;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(Q, 4, true)); if (C) g.setAttribute("color", new THREE.BufferAttribute(C, 4, true)); g.setAttribute("skinIndex", new THREE.BufferAttribute(S, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); out.push([key, g, B.mat]);
  }
  return { out, boxes };
}

export function buildCoppersmith(rig, veh, scene) {
  const names = []; for (const n of Object.keys(PARTS)) for (const left of PARTS[n].two ? [false, true] : [false]) names.push([n, left]);
  // (a model that was built before hands its merged pieces on: the garage and a race of them build it once)
  const made = scene.userData.merged || (scene.userData.merged = merge(scene, names)), root = new THREE.Group(), body = new THREE.Group(), draw = new THREE.Group(), mats = new Map(), list = names.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }), skin = new THREE.Skeleton(list, names.map(() => new THREE.Matrix4())); root.add(body); body.add(draw);
  const around = new THREE.Sphere(new THREE.Vector3(0, 2.5, 0), 9), one = new THREE.Box3(), all = new THREE.Box3();
  const extent = () => { all.makeEmpty(); list.forEach((b, i) => all.union(one.copy(made.boxes[i]).applyMatrix4(b.matrixWorld))); return all; };
  for (const [key, g, m] of made.out) { const q = new THREE.SkinnedMesh(g, m); q.name = key; q.bindMode = "detached"; q.bind(skin, new THREE.Matrix4()); q.castShadow = true; q.receiveShadow = true; q.userData.rig = true; q.boundingSphere = around; Object.defineProperty(q, "boundingBox", { get: extent, set() {} }); draw.add(q); mats.set(key, m); }
  const tail = mats.get("Tail"), forge = mats.get("Forge"), hot = forge ? forge.emissiveIntensity : 0, lit = tail ? tail.emissiveIntensity : 0;
  // four empty groups where a wheeled rig has its wheels: the garage and the lamps look for them
  const wheels = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin); root.add(g); return { g, spin, fixed: [], rollSign: 1 }; });
  const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4(), mm = M(), m2 = M(), q = new THREE.Quaternion(), inv = new THREE.Quaternion(), X = V(), Y = V(), Z = V(), hip = V(), ank = V(), knee = V(), d = V(), fwd = V(), up = V(), a = V(), spare = new Puppet(), more = { ax: 0, ay: 0, py: 0, pz: 0, cx: 0, cy: 0, cz: 0 }, weapons = new Weapons(draw, veh); let B = spare.B;
  const last = { p: V(), q: new THREE.Quaternion(), set: false, bot: !!rig.bot }, slipP = V(), slipQ = new THREE.Quaternion(), here = V(); let slip = 0, lift = 0, placed = false, before = veh.time, bob = 0, lean = 0, tilt = [V().set(0, 1, 0), V().set(0, 1, 0)], foot = [[0, 0], [0, 0]], heat = 0;

  // A limb's piece that rests straight down from `rest`, laid from `from` toward `to`, its front (-Z) as near `front` as it goes.
  function lay(out, from, to, front, rx, ry) { Y.subVectors(from, to).normalize(); Z.copy(front).multiplyScalar(-1).addScaledVector(Y, front.dot(Y)).normalize(); X.crossVectors(Y, Z); return out.makeBasis(X, Y, Z).setPosition(from).multiply(m2.makeTranslation(-rx, -ry, 0)); }

  // A hand drawn up into its forearm, so much of the way: the same bones, with that one on the way to where the truck keeps it.
  const inside = {}, handM = M(), s1 = V(), p2 = V(), q2 = new THREE.Quaternion();
  function drawn(left, u) { const h = "hand" + (left ? "L" : ""); Object.assign(inside, B); handM.multiplyMatrices(B["farm" + (left ? "L" : "")], m2.makeTranslation(0, 0.95, 0)).decompose(p2, q2, s1); B[h].decompose(a, q, s1); q.slerp(q2, u); a.lerp(p2, u); inside[h] = handM.compose(a, q, s1.set(1, 1, 1)); return inside; }
  function sync(input) {
    const F = veh.form, k = F ? F.k : veh.rig.bot ? 1 : 0, bot = !!veh.rig.bot, dt = clamp(veh.time - before, 0, 0.1), m = veh.m, p = veh.p, world = veh.world, L = bot && veh.tracks; before = veh.time; if (bot && !veh.gun) arm(veh);
    if (tail) tail.emissiveIntensity = input?.brake > 0.05 || input?.handbrake ? 4 : lit; heat += ((F && F.k !== F.to ? 1 : 0) - heat) * (1 - Math.exp(-6 * dt)); if (forge) forge.emissiveIntensity = hot * (1 + 1.6 * heat + (veh.gun && veh.gun.load > 0 ? 0.8 : 0));
    // where the road or pavement is drawn above the ground it stands on, it is stood on what is drawn (as in rig-model.js)
    let w4 = 0; if (world && world.shown) for (const w of veh.wheels) w4 += world.shown(w.cx, w.cz, w.surf) / 4; lift = placed ? lift + (w4 - lift) * (1 - Math.exp(-8 * dt)) : w4;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1); body.quaternion.setFromRotationMatrix(mm); body.position.set(p[0], p[1] + lift, p[2]);
    for (let i = 0; i < 4; i++) { const w = veh.wheels[i], g = wheels[i].g; g.position.set(w.cx, w.cy + lift, w.cz); g.quaternion.copy(body.quaternion); }
    // the drawing both forms share: its ground at the ground, and its z = 0 under the robot. What drives it is swapped half way, and that must not show: where it was drawn is left behind slowly.
    const tall = bot ? 0 : veh.clr - veh.rig.clr + veh.r - veh.rig.tire * 0.0127; draw.position.set(0, tall - veh.cgH, bot ? 0 : -AXLE - veh.a); draw.quaternion.identity();
    here.copy(draw.position).applyQuaternion(body.quaternion).add(body.position); if (last.set && last.bot !== bot && last.p.distanceTo(here) < 4) { slip = 1; slipP.copy(last.p).sub(here); slipQ.copy(body.quaternion).invert().multiply(last.q); } last.bot = bot;
    if (slip > 0) { const e = slip * slip * (3 - 2 * slip); inv.copy(body.quaternion).invert(); draw.position.add(a.copy(slipP).multiplyScalar(e).applyQuaternion(inv)); draw.quaternion.identity().slerp(slipQ, e); slip = Math.max(0, slip - dt / 0.4); }
    placed = true; body.updateMatrix(); draw.updateMatrix();

    // ---- the robot's joints
    const live = bot ? smooth(0.5, 0.95, k) : 0; if (k > 0) {
      if (L && !world) L.stand(); const A = L ? L.feet : null, go = L ? Math.min(1, Math.hypot(veh.v[0], veh.v[2]) / 2 + Math.abs(veh.w[1]) * 0.5) : 0, sw = A ? A[0].on ? A[1].on ? 0 : Math.sin(A[1].sw * Math.PI) : -Math.sin(A[0].sw * Math.PI) : 0; bob += (sw * go - bob) * (1 - Math.exp(-14 * dt));
      // (everything above the hips, and the hips, as the fight has them: js/coppersmith-moves.js. Here only his walk is laid over it.)
      const T = bot && veh.tool, Q = T && T.puppet || spare, slide = L && L.sliding || 0, quiet = T && T.mode !== "rest" ? 0.35 : 1, w = bob * live * quiet; Q.bob = -bob * quiet; Q.run = clamp(Math.abs(veh.fwdSpeed) / 12, 0, 1); if (T && !Q.set) T._pose(0); B = Q.B;
      more.ax = -0.09 * w; more.ay = -CROUCH * smooth(0.3, 0.95, k) + 0.04 * Math.abs(w); more.pz = -2.4 * w; more.py = -5 * w; more.cz = 3 * w; more.cy = 9 * w; more.cx = (-5 * clamp(veh.fwdSpeed / 12, -1, 1) * (slide ? -1 : 1) - 12 * slide) * live; Q.bones(Q.yaw || 0, Q.el || 0, null, live, more);
      // the legs, in the drawing's own space: each foot where the physics has it
      mm.copy(body.matrix).multiply(draw.matrix).invert(); fwd.set(0, 0, -1);
      for (let s = 0; s < 2; s++) {
        const tag = s ? "" : "L", sg = s ? 1 : -1, x = sg * HIP[0], t = tilt[s], f = A && A[s]; let point = 0; hip.set(x, HIP[1], 0).applyMatrix4(B.pelvis); ank.set(x, ANKLE, 0);
        if (f) {
          if (f.on) X.set(f.nx, f.ny, f.nz); else X.set(0, 1, 0); X.transformDirection(mm); t.lerp(X, 1 - Math.exp(-18 * dt)).normalize(); const u = f.on ? 1 : f.sw; point = f.on ? 0 : (u < 0.45 ? -0.7 * Math.sin(u / 0.45 * Math.PI) : 0.32 * Math.sin((u - 0.45) / 0.55 * Math.PI)) * Math.min(1, 0.3 + go) * Math.sign(veh.fwdSpeed || 1);
          foot[s][0] += (point - foot[s][0]) * (1 - Math.exp(-22 * dt)); point = foot[s][0]; a.set(f.x, f.y + lift, f.z).applyMatrix4(mm).addScaledVector(t, ANKLE + Math.abs(point) * 0.14); ank.lerp(a, live); up.set(0, 1, 0).lerp(t, live).normalize();
        } else up.set(0, 1, 0);
        d.subVectors(ank, hip); const TH = HIP[1] - KNEE, SH = KNEE - ANKLE, most = TH + SH - 0.015; let l = d.length(); if (l > most) { d.multiplyScalar(most / l); ank.copy(hip).add(d); l = most; } else if (l < 0.7) { d.set(0, -0.7, 0); ank.copy(hip).add(d); l = 0.7; }
        const g = (TH * TH - SH * SH + l * l) / (2 * l), h = Math.sqrt(Math.max(0, TH * TH - g * g)); d.divideScalar(l); a.set(sg * 0.14, 0, -1); a.addScaledVector(d, -a.dot(d)).normalize(); knee.copy(hip).addScaledVector(d, g).addScaledVector(a, h); const front = a.clone();
        lay(B["thigh" + tag], hip, knee, front, x, HIP[1]); lay(B["shin" + tag], knee, ank, front, x, KNEE);
        Y.copy(up); Z.set(0, 0, 1).addScaledVector(Y, -Y.z).normalize(); X.crossVectors(Y, Z); B["foot" + tag].makeBasis(X, Y, Z).multiply(m2.makeRotationX(point)).setPosition(ank).multiply(m2.makeTranslation(-x, -ANKLE, 0));
      }
    }

    weapons.sync(veh, B, live, dt, body); const tuck = weapons.tuck;
    // ---- every piece
    const roll = 1 - smooth(0, 0.22, k); names.forEach(([n, left], i) => {
      const o = list[i].matrixWorld; if (k > 0) { const up = (n === "Hand" || n === "Knuckle") && tuck[left ? 1 : 0]; place(n, k, up > 0 ? drawn(left, up) : B, left, o); if (left) o.multiply(FLIP); } else o.identity();
      const at = WHEELS[n]; if (!at || bot && k >= 1) return; const sx = left ? -1 : 1, W = veh.wheels[n === "WheelF" ? left ? 0 : 1 : left ? 2 : 3]; let dy = 0;
      if (!bot && W && world) { const ox = W.cx - p[0], oy = W.cy - p[1], oz = W.cz - p[2]; dy = m[3] * ox + m[4] * oy + m[5] * oz + veh.cgH - tall - at[1]; if (n !== "WheelF" && world && world.height && dt >= 0) { const c = m[6] * 0.58, e = m[8] * 0.58, h = clamp((world.height(W.cx - c, W.cz - e) - world.height(W.cx + c, W.cz + e)) / 2, -0.16, 0.16); dy += (n === "WheelM" ? h : -h) * (W.contact ? 1 : 0.3); } }
      dy = clamp(dy, -0.25, 0.3) * roll; const big = bot ? 1 : veh.r / TIRE; o.multiply(m2.makeTranslation(at[0] * sx, at[1] + dy, at[2])); if (n === "WheelF" && !bot) o.multiply(m2.makeRotationY(-(W ? W.steer : 0) * roll)); if (!bot && W) spun[i] = W.roll; o.multiply(m2.makeRotationX(-(spun[i] || 0))); if (Math.abs(big - 1) > 0.01) o.multiply(m2.makeScale(1, big, big)); o.multiply(m2.makeTranslation(-at[0] * sx, -at[1], -at[2]));
    });
    last.p.copy(draw.position).applyQuaternion(body.quaternion).add(body.position); last.q.copy(body.quaternion).multiply(draw.quaternion); last.set = true;
  }
  const spun = []; const self = { root, body, draw, wheels, sync, weapons, get bones() { return B; }, paint: mats.get("Paint"), view: undefined, dispose() { weapons.dispose(); for (const m of mats.values()) m.dispose(); skin.dispose(); for (const [, g] of made.out) g.dispose(); scene.userData.merged = null; scene.userData.probe?.dispose(); } };
  return self;
}
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
