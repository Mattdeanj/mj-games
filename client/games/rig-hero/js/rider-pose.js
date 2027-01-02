// Whoever is in the saddle (js/rider-data.js), posed afresh every frame on top of the horse js/beast-model.js has just bent: how they sit and rise, where the
// hands go, where they look, what the hair and the gown do; and the lines between them and the world: the reins, and the cowboy's rope; and the princess's stars.
// Nothing here moves the horse or touches anybody: js/beasts.js does that, and this only reads how far along a move is.
import * as THREE from "../vendor/three.module.min.js";
import { ROPE } from "./beasts.js";

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q4 = () => new THREE.Quaternion(), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2, smooth = t => t * t * (3 - 2 * t);
const key = (u, K) => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u < K[i][0]) { const a = K[i - 1], b = K[i], t = smooth((u - a[0]) / (b[0] - a[0])); return Array.isArray(a[1]) ? a[1].map((v, n) => mix(v, b[1][n], t)) : mix(a[1], b[1], t); } return K[K.length - 1][1]; };
const X = V3(1, 0, 0), Y = V3(0, 1, 0);

// A line as thick as r through any points: its own small tube, laid again every frame.
class Cord {
  constructor(n, r, colour, closed) {
    this.n = n; this.r = r; this.closed = closed; this.pts = Array.from({ length: n }, () => V3()); const S = 5, I = []; this.S = S; for (let i = 0; i < n - (closed ? 0 : 1); i++) for (let k = 0; k < S; k++) { const a = i * S + k, b = i * S + (k + 1) % S, j = (i + 1) % n * S; I.push(a, j + k, b, b, j + k, j + (k + 1) % S); }
    const g = new THREE.BufferGeometry(); this.P = new THREE.BufferAttribute(new Float32Array(n * S * 3), 3); this.N = new THREE.BufferAttribute(new Float32Array(n * S * 3), 3); this.P.setUsage(THREE.DynamicDrawUsage); this.N.setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", this.P); g.setAttribute("normal", this.N); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75 })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  lay() {
    const { n, S, r, pts, P, N } = this, t = T1, u = T2, w = T3; for (let i = 0; i < n; i++) {
      const a = pts[this.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[this.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; t.subVectors(b, a); if (t.lengthSq() < 1e-10) t.set(0, 0, 1); t.normalize(); u.set(0, 1, 0); if (Math.abs(t.y) > 0.9) u.set(1, 0, 0); w.crossVectors(t, u).normalize(); u.crossVectors(w, t);
      for (let k = 0; k < S; k++) { const c = Math.cos(k / S * TAU), s = Math.sin(k / S * TAU), q = i * S + k, x = w.x * c + u.x * s, y = w.y * c + u.y * s, z = w.z * c + u.z * s; N.setXYZ(q, x, y, z); P.setXYZ(q, pts[i].x + x * r, pts[i].y + y * r, pts[i].z + z * r); }
    } P.needsUpdate = N.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const T1 = V3(), T2 = V3(), T3 = V3();
// A five-pointed star, thick in the middle
function starShape() { const P = []; for (const s of [1, -1]) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 1) / 10 * TAU, r = i % 2 ? 0.42 : 1, q = i % 2 ? 1 : 0.42, A = [Math.sin(a) * r, Math.cos(a) * r, 0], B = [Math.sin(b) * q, Math.cos(b) * q, 0]; P.push(0, 0, 0.28 * s, ...(s > 0 ? B : A), ...(s > 0 ? A : B)); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; }

// K: what js/beast-model.js has: B (the entry in beast-data.js), O the bones, rest where they were sculpted, hang(name, from, turn), euler(q, x, y, z), hide the group they are in
export function rider({ id, B, O, rest, hang, euler, hide, low }) {
  const cow = id === "cowboy", q = Q4(), q2 = Q4(), a = V3(), b = V3(), c = V3(), d = V3(), e = V3(), up = V3(), hint = V3(), hR = V3(), hL = V3(), foot = V3(), R = n => rest[n];
  const S = { post: 0, vy: 0, lean: 0, side: 0, yaw: 0, tip: 0, bump: 0, hair: 0, hairV: 0, flap: 0, drop: 0, y: undefined, rein: 0, spin: 0 };
  // two bones laid to a point: as the legs of an animal are, each keeping the turn it was sculpted with
  const m4 = new THREE.Matrix4(), frame = (from, to, bend, out) => { a.subVectors(to, from).normalize(); b.copy(bend).addScaledVector(a, -bend.dot(a)).normalize(); c.crossVectors(a, b); return out.setFromRotationMatrix(m4.makeBasis(a, b, c)); };
  const limb = (n0, n1, n2, guess) => { const A = R(n0), M = R(n1), Z = R(n2), ben = V3().copy(M).sub(A).sub(V3().copy(Z).sub(A).multiplyScalar(V3().copy(M).sub(A).dot(V3().copy(Z).sub(A)) / Z.distanceToSquared(A))); return { n0, n1, n2, l0: A.distanceTo(M), l1: M.distanceTo(Z), i0: frame(A, M, ben, Q4()).invert(), i1: frame(M, Z, ben, Q4()).invert(), ben: guess || ben.clone().normalize() }; };
  const reach = (L, from, to, bend) => {      // from: where the top joint is; to: where the end should be; both in the hide's own space
    d.subVectors(to, from); let l = d.length(); const most = (L.l0 + L.l1) * 0.995, least = Math.abs(L.l0 - L.l1) + 0.05; if (l > most) { to.copy(from).addScaledVector(d, most / l); l = most; } else if (l < least) l = least; d.normalize(); const al = (L.l0 * L.l0 - L.l1 * L.l1 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L.l0 * L.l0 - al * al)); e.copy(bend).addScaledVector(d, -bend.dot(d)).normalize(); hint.copy(from).addScaledVector(d, al).addScaledVector(e, h);
    const up = O[L.n0], lo = O[L.n1]; up.position.copy(from); frame(from, hint, e, up.quaternion).multiply(L.i0); lo.position.copy(hint); frame(hint, to, e, lo.quaternion).multiply(L.i1); O[L.n2].position.copy(to);
  };
  const arm = { R: limb("rArmR", "rForeR", "rHandR"), L: limb("rArmL", "rForeL", "rHandL") }, leg = { R: limb("rThighR", "rCalfR", "rFootR"), L: limb("rThighL", "rCalfL", "rFootL") };
  const of = (n, x, y, z, out) => out.set(x - R(n).x, y - R(n).y, z - R(n).z).applyQuaternion(O[n].quaternion).add(O[n].position);      // a point of the sculpted figure, where its bone is now

  // the reins, both to the left hand; the rope; the stars
  const reins = [1, -1].map(() => { const k = new Cord(12, 0.0065, cow ? 0x4a2614 : 0x47251a); hide.add(k.mesh); return k; }), via = [V3(), V3(), V3(), V3()], path = new THREE.CatmullRomCurve3(via, false, "centripetal"), BIT = cow ? [.12804,1.62806,-1.47825] : [.10428,1.53247,-1.49598], grip = V3(-0.085, 1.77, -0.305), held = V3(0.085, 1.77, -0.305);
  const line = cow ? new Cord(20, 0.0095, 0xc7a468) : null, loop = cow ? new Cord(26, 0.0095, 0xc7a468, true) : null; if (cow) { hide.add(line.mesh, loop.mesh); line.mesh.visible = loop.mesh.visible = false; }
  const stars = cow ? null : new THREE.InstancedMesh(starShape(), new THREE.MeshStandardMaterial({ color: 0xffcf4a, emissive: 0xffb020, emissiveIntensity: 1.6, roughness: 0.3 }), 9); if (stars) { stars.frustumCulled = false; stars.visible = false; const M0 = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001).setPosition(0, 1.2, 0); for (let i = 0; i < stars.count; i++) stars.setMatrixAt(i, M0); hide.add(stars); }
  const at = V3(), from = V3(), dummy = new THREE.Object3D(), tip = V3();

  // W: what the horse is doing: { dt, clock, go, run, gal, ph, vy: how fast it rises, upIn: which way is up in the horse's own space, look, tip, P: the move's pose, T: the tool, air, dead, still, turn, place(x, y, z, out): a point of the world in the hide's space }
  function pose(W) {
    const { dt, clock, P, T } = W, k = r => dt ? 1 - Math.exp(-r * dt) : 1, M = T && T.act, u = M ? clamp(T.t / M.T) : 0, trot = clamp((W.sp - 2) / 1.6) * (1 - W.gal);
    // ---- the seat: still at a walk, up and down with every other beat of a trot, off the saddle at a gallop, and the legs take a landing
    const beat = W.ph * TAU, dv = S.was === undefined ? 0 : clamp((W.vy - S.was), -3, 3); S.was = W.vy; S.vy += (-dv * 0.5 - S.drop * 90 * dt - S.vy * 11 * dt); S.drop = clamp(S.drop + S.vy * dt, -0.05, 0.09);
    const rise = (cow ? 0.012 : 0.045) * trot * Math.max(0, Math.sin(beat)) + (cow ? 0.03 : 0.055) * W.gal * (1 + 0.35 * Math.sin(beat + 1)) + 0.045 * W.air + Math.max(0, S.drop) + (P.seat || 0);
    up.copy(W.upIn); const hill = clamp(Math.atan2(up.z, up.y), -0.7, 0.7), tilt = clamp(-Math.atan2(up.x, up.y), -0.5, 0.5);
    const lean = hill * 0.75 - (cow ? 0.16 : 0.24) * W.gal - 0.05 * trot - 0.2 * W.air - W.push * 0.12 + (P.sit || 0) - (W.dead ? 0.55 : 0); S.lean += (lean - S.lean) * k(9); S.side += (tilt * 0.7 - S.side) * k(7); S.yaw += (clamp(W.look, -1, 1) - S.yaw) * k(9);
    const breath = 0.008 * Math.sin(clock * 1.7) * W.still, sway = 0.035 * W.go * (1 - W.gal) * Math.sin(beat), twist = P.twist || 0;
    hang("rHip", "spine1", euler(q, S.lean * 0.55, 0, S.side * 0.5 + sway * 0.3)); O.rHip.position.addScaledVector(a.set(0, 1, 0).applyQuaternion(O.spine1.quaternion), rise + 0.012 * W.go * (1 - W.gal) * Math.sin(beat * 2)); O.rHip.position.z -= 0.05 * W.gal;
    hang("rWaist", "rHip", euler(q, S.lean * 0.28 + breath, S.yaw * 0.12 + twist * 0.4, S.side * 0.3 - sway * 0.6)); hang("rBust", "rWaist", euler(q, S.lean * 0.17 - breath, S.yaw * 0.16 + twist * 0.6, S.side * 0.2 - sway * 0.3));
    hang("rHead", "rBust", euler(q, -S.lean * 0.85 + (W.dead ? -0.5 : clamp(W.tip, -0.25, 0.3) * 0.7) + (P.nodR || 0), S.yaw * 0.55 - twist * 0.8, -S.side * 0.5)); const chest = 1 + 0.006 * Math.sin(clock * 1.7); O.rBust.scale.set(chest, 1, chest);
    // ---- hair: it hangs, trails at speed, and is thrown by every stride
    const wind = clamp(W.sp / 15) * 0.46 + W.air * 0.14 + clamp(W.push, -1, 1) * 0.055; S.hairV += (-dv * 1.1 - S.hair * 60 * dt - S.hairV * 6 * dt); S.hair = clamp(S.hair + S.hairV * dt, -0.5, 0.25); const hw = -wind + clamp(S.hair, -0.16, 0.02) + 0.05 * wind * Math.sin(clock * 9); hang("rHair1", "rHead", euler(q, S.lean * 0.7 + hw * 0.5, -S.yaw * 0.45, 0.04 * W.go * Math.sin(beat))); hang("rHair2", "rHair1", euler(q, hw * 0.65 + 0.05 * wind * Math.sin(clock * 9 - 1.3), -S.yaw * 0.22 - S.side * 0.3, 0.07 * W.go * Math.sin(beat - 0.9)));
    // ---- legs: the feet stay in the stirrups, which hang from the horse
    for (const s of ["R", "L"]) { const g = s === "R" ? 1 : -1, T0 = R("rThigh" + s), F = R("rFoot" + s); of("rHip", T0.x, T0.y, T0.z, at); of("spine1", F.x + g * 0.02 * W.air, F.y + 0.012 * W.go * Math.sin(beat * 2 + g), F.z + 0.03 * W.gal * Math.sin(beat) - 0.05 * (P.brace || 0) * 2, foot); a.copy(leg[s].ben).applyQuaternion(O.spine1.quaternion); reach(leg[s], at, foot, from.copy(a)); O["rFoot" + s].quaternion.copy(O.spine1.quaternion).multiply(euler(q, 0.18 * (P.brace || 0) + 0.1 * W.gal, 0, 0)); }
    for (const s of ["R", "L"]) { const g = s === "R" ? 1 : -1, w = W.go * (0.05 + 0.1 * W.gal); hang("rFlap" + s, "spine1", euler(q, -0.05 * W.run - w * 0.5 * Math.sin(clock * 11 + g), 0, g * (0.02 + w * (0.9 + 0.8 * Math.sin(beat * 2 + g * 0.8)) + 0.16 * W.air))); }

    // ---- hands. The left has the reins and gives with the horse's head; the right does what there is to do, or rests
    S.rein += ((W.nod || 0) - S.rein) * k(14); hL.copy(R("rHandL")); of("rHip", hL.x + 0.03, hL.y + 0.02 * W.gal - (P.brace || 0) * 0.02, hL.z - 0.05 * W.gal - S.rein * 0.25 + (P.brace || 0) * 0.13 + 0.05 * W.air * -1, hL);
    const rH = R("rHandR"), idle = cow ? [0.235, 1.755, -0.2] : [rH.x + 0.07, rH.y + 0.04, rH.z - 0.03], act = M && HANDS[M.id] ? HANDS[M.id](u, clock, idle, T, M) : null, H = act || idle; of(act ? "rBust" : "rHip", H[0], H[1] + (act ? 0 : 0.012 * Math.sin(beat * 2) * W.go), H[2], hR);
    S.wrist = S.wrist === undefined || !dt ? (H[3] || 0) : S.wrist + ((H[3] || 0) - S.wrist) * k(22);
    for (const s of ["R", "L"]) { const g = s === "R" ? 1 : -1, A0 = R("rArm" + s), h = s === "R" ? hR : hL; of("rBust", A0.x, A0.y, A0.z, at); a.copy(arm[s].ben).applyQuaternion(O.rBust.quaternion); if (s === "R" && act) { a.lerp(b.set(0.9, -0.35, 0.35).applyQuaternion(O.rBust.quaternion), 0.75); } reach(arm[s], at, h, from.copy(a)); const hand = O["rHand" + s]; hand.quaternion.copy(O["rFore" + s].quaternion); if (s === "R" && S.wrist) hand.quaternion.multiply(q.setFromAxisAngle(X, S.wrist)); if (cow && s === "R" && !act) hand.quaternion.slerp(q2.copy(O.rHip.quaternion), 0.4); }

    // ---- the reins: from the bit, past the neck, to the left hand
    of("rHandL", grip.x, grip.y, grip.z, held); reins.forEach((C, i) => { const g = i ? -1 : 1; of("head", BIT[0] * g, BIT[1], BIT[2], via[0]); of("neck2", 0.149 * g, 1.6 - 0.02 * W.still, -0.98, via[1]); of("neck1", 0.125 * g, 1.64, -0.62, via[2]); via[2].y += 0.02; via[3].copy(held); for (let j = 0; j < C.n; j++) { path.getPoint(j / (C.n - 1), C.pts[j]); C.pts[j].y -= 0.05 * (1 - 0.6 * W.gal) * Math.sin(Math.PI * j / (C.n - 1)); } C.lay(); });
    if (cow) rope(W, u, M); else throwStars(W, u, M);
  }

  // The rope. Round and round over his head; out of his hand; round whoever it caught, and taut; or down on the ground, and gathered in.
  const mid = V3(), hand = V3(), tgt = V3(), prevMid = V3();
  function rope(W, u, M) {
    const on = !!M && M.id === "lasso" && u < 0.97; line.mesh.visible = loop.mesh.visible = on; if (!on) { S.at = null; return; } of("rHandR", 0.09, 1.79, -0.3, hand); const T = W.T, t0 = M.hit[0], k = clamp((u - t0) / (M.hit[1] - t0)), o = T.hitOn, fly = clamp(k / ROPE), back = key(u, [[0.9, 0], [0.97, 1]]); S.spin += W.dt * (5 + 7 * clamp(u / t0)); let rad, flat = 1;
    const head = of("rHead", 0, 2.85, -0.1, at), turnX = Math.sin(S.spin), turnZ = Math.cos(S.spin);
    if (u < t0) { const open = clamp(u / t0 * 2.2); rad = 0.1 + 0.5 * open; mid.copy(head); mid.y += 0.12 * open; mid.x += turnX * 0.16; mid.z += turnZ * 0.16; mid.lerp(hand, 1 - clamp(u / t0 * 2.5)); flat = 1; }
    else {
      if (o) W.place(o.p[0], o.p[1] - o.cgH + Math.min(o.rig.roof * 0.62, 1.9), o.p[2], tgt); else { tgt.set(0.3, 0.06 + 0.5 * (1 - fly), -1.2 - M.reach * 0.75); }
      const hug = o ? Math.min(2.4, Math.max(o.rig.w, 1) * 0.62 + 0.12) : 0.6, t = o ? fly : Math.min(1, fly); mid.copy(head).lerp(tgt, t); mid.y += Math.sin(Math.PI * t) * 1.1; rad = mix(0.6, hug, t); if (!o && k > ROPE) { mid.lerp(hand, smooth(clamp((k - ROPE * 1.5) / (1 - ROPE * 1.5)))); rad *= 1 - 0.8 * k; } if (o && back) { mid.lerp(hand, back); rad *= 1 - back * 0.9; }
    }
    // the loop lies level (round a car it hugs the body), and where it is run through is the side nearest to him
    const dx = hand.x - mid.x, dz = hand.z - mid.z, a0 = u < t0 ? S.spin : Math.atan2(dx, dz), n = loop.n; for (let i = 0; i < n; i++) { const w = a0 + i / n * TAU, L = o && fly > 0.6 ? 1 + 0.25 * Math.abs(Math.cos(w - a0)) : 1; loop.pts[i].set(mid.x + Math.sin(w) * rad * L, mid.y + (u < t0 ? 0.05 * Math.sin(w + 1) : 0.04 * Math.sin(w * 2)) + (o && k > ROPE ? 0 : 0.1 * Math.cos(w - a0) * flat), mid.z + Math.cos(w) * rad * L); } loop.lay();
    const end = loop.pts[0], far = end.distanceTo(hand), slack = u < t0 ? 0.04 : o && k >= ROPE ? 0.02 : 0.1 * far, N = line.n; for (let j = 0; j < N; j++) { const t = j / (N - 1); line.pts[j].lerpVectors(hand, end, t); line.pts[j].y -= slack * Math.sin(Math.PI * t) - (o && k < ROPE ? 0.05 * far * Math.sin(Math.PI * t * 3) * (1 - fly) : 0); } line.lay();
  }
  // The stars: a handful, turning over, from the end of the sceptre to whoever they were meant for.
  function throwStars(W, u, M) {
    const T = W.T, on = !!M && M.id === "star" && T.off && T.flown < T.flight + 0.02; stars.visible = on; if (!on) { S.at = null; return; } of("rHandR", 0.19, 2.15, -0.34, tip); if (!S.at) S.at = V3().copy(tip); const o = T.hitOn, t = clamp(T.flown / T.flight); if (o) W.place(o.p[0], o.p[1] - o.cgH + o.rig.roof * 0.55, o.p[2], tgt); else tgt.set(0, 1.2, -1.2 - M.reach);
    for (let i = 0; i < stars.count; i++) { const g = clamp(t * 1.25 - i * 0.03), w = i * 2.4, s = Math.sin(Math.PI * clamp(g * 0.9 + 0.1)) * (0.14 + 0.16 * (i % 3) / 2), wide = 0.5 * Math.sin(Math.PI * g); dummy.position.copy(S.at).lerp(tgt, g); dummy.position.x += Math.cos(w) * wide; dummy.position.y += Math.sin(w) * wide * 0.8 + 0.5 * Math.sin(Math.PI * g); dummy.rotation.set(W.clock * 5 + i, W.clock * 7 + i * 2, i); dummy.scale.setScalar(Math.max(0.001, s)); dummy.updateMatrix(); stars.setMatrixAt(i, dummy.matrix); } stars.instanceMatrix.needsUpdate = true;
  }
  return { pose, dispose() { for (const C of [...reins, line, loop]) if (C) C.dispose(); if (stars) { stars.geometry.dispose(); stars.material.dispose(); stars.dispose(); } } };
}
// Where the right hand goes in each move, in the terms it was sculpted in (and how far the wrist turns)
const HANDS = {
  lasso: (u, clock, idle, T, M) => { const t0 = M.hit[0], w = clock * 9, up = [0.27 + 0.07 * Math.sin(w), 2.56, -0.1 + 0.07 * Math.cos(w), 0]; return u < t0 ? key(u, [[0, [...idle, 0]], [0.1, up], [t0 - 0.05, up], [t0, [0.3, 2.5, 0.12, 0]]]) : key(u, [[t0, [0.3, 2.5, 0.12, 0]], [t0 + 0.07, [0.16, 2.16, -0.62, 0]], [t0 + 0.16, [0.12, 1.92, -0.42, 0]], [0.9, [0.14, 1.9, -0.32, 0]], [1, [...idle, 0]]]); },
  star: (u, clock, idle) => key(u, [[0, [...idle, 0]], [0.24, [0.3, 2.45, 0.1, -1.3]], [0.42, [0.2, 2.22, -0.6, -1.1]], [0.66, [0.16, 2.1, -0.56, -0.9]], [1, [...idle, 0]]]),
  sprint: cowUp, leap: null
};
function cowUp(u, clock, idle) { return key(u, [[0, [...idle, 0]], [0.5, [idle[0] + 0.05, idle[1] + 0.22, idle[2] - 0.12, 0]], [1, [...idle, 0]]]); }
