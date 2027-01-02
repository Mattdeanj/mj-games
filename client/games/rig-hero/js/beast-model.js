// The animals on screen: one skin over a skeleton (js/beast-data.js, tools/rig-hero/beasts/), bent afresh every frame. Nothing here is a recorded
// animation. js/legs.js says where each foot is and the legs are bent to it; the back, the neck and the tail follow from how it walks, turns and looks;
// js/beasts.js says what it is doing (a bite, a swing of the tail) and how far along it is.
import * as THREE from "../vendor/three.module.min.js";
import { BEASTS } from "./beast-data.js";
import { hideOf } from "./beast-skin.js";
import { rider } from "./rider-pose.js";
import { Life, both } from "./beast-life.js";
import { Wings } from "./dragon-pose.js";

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q4 = () => new THREE.Quaternion(), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const per = (x, k) => Array.isArray(x) ? x[k] : x;      // (one number for every leg, or one for the front pair and one for the hind)
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// The model file's skin, with its points back in metres and its bones free to be posed.
function unpack(scene, J, mat) {
  const names = Object.keys(J), bones = names.map(n => { const b = new THREE.Bone(); b.name = n; return b; }), skel = new THREE.Skeleton(bones, names.map(n => new THREE.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2]))), out = {};
  scene.traverse(o => {
    if (!o.isSkinnedMesh) return; const src = o.geometry, S = o.skeleton, first = S.bones[0].name, M = new THREE.Matrix4().makeTranslation(...J[first]).multiply(S.boneInverses[0]), P = src.attributes.position, n = P.count, pos = new Float32Array(n * 3), v = V3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); for (const a of ["normal", "color", "skinWeight"]) g.setAttribute(a, src.attributes[a]); g.setIndex(src.index);
    const I = src.attributes.skinIndex, at = S.bones.map(b => names.indexOf(b.name)), idx = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) idx[i * 4 + k] = at[I.getComponent(i, k)]; g.setAttribute("skinIndex", new THREE.BufferAttribute(idx, 4));
    const m = new THREE.SkinnedMesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.bind(skel, new THREE.Matrix4()); out[o.material.name] = m;
  });
  return { bones, skel, near: out.Near, far: out.Far || out.Near, of: Object.fromEntries(names.map((n, i) => [n, bones[i]])) };
}

export function buildBeast(rig, veh, scene) {
  const B = BEASTS[rig.id], J = B.joints, M = B.pose, cg = veh.cgH, root = new THREE.Group(), body = new THREE.Group(), hide = new THREE.Group(), low = !!scene.userData.low; let env = null; scene.traverse(o => { if (o.isMesh && o.material.envMap) env = o.material.envMap; });
  const mat = hideOf(B.hide, { low, envMap: env }), K = unpack(scene, J, mat), O = K.of, j = n => V3(...J[n]), rest = Object.fromEntries(Object.keys(J).map(n => [n, j(n)])); hide.position.set(0, -cg, B.at); hide.add(...K.bones, K.near); if (K.far !== K.near) { hide.add(K.far); K.far.visible = false; } body.add(hide); root.add(body);
  const wheels = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin); root.add(g); return { g, spin, fixed: [], rollSign: 1 }; }), hooves = veh.tracks.feet.map(() => { const g = new THREE.Group(); root.add(g); return g; });
  const q1 = Q4(), q2 = Q4(), q3 = Q4(), e1 = new THREE.Euler(0, 0, 0, "YXZ"), mm = new THREE.Matrix4(), a1 = V3(), a2 = V3(), a3 = V3(), bq = Q4(), bi = Q4();
  const euler = (q, x, y, z = 0) => q.setFromEuler(e1.set(x, y, z));
  // a bone that hangs from another one, turned by q against it
  const hang = (n, from, q) => { const b = O[n], p = O[from]; b.position.subVectors(rest[n], rest[from]).applyQuaternion(p.quaternion).add(p.position); b.quaternion.multiplyQuaternions(p.quaternion, q); };
  // legs: every piece as sculpted, so that it can be laid along any other line
  const frame = (from, to, side, q) => { a1.subVectors(from, to).normalize(); a2.copy(side).addScaledVector(a1, -side.dot(a1)).normalize(); a3.crossVectors(a2, a1); return q.setFromRotationMatrix(mm.makeBasis(a2, a1, a3)); };
  const chains = []; B.legs.forEach((L, k) => { for (const s of [1, -1]) { const N = s > 0 ? L : L.map(n => n.slice(0, -1) + "L"), P = N.map(j), end = P[P.length - 1], seg = P.slice(0, -1).map((p, i) => frame(p, P[i + 1], X, Q4()).invert()), len = P.slice(0, -1).map((p, i) => p.distanceTo(P[i + 1])), line = a1.subVectors(P[0], end); chains.push({ names: N, side: s, pair: k, P, seg, len, sole: end.y, lean: Math.atan2(line.z, line.y), last: Math.atan2(P[P.length - 2].z - end.z, P[P.length - 2].y - end.y), from: (B.hangs || ["pelvis"])[k], bend: (B.bends || [1])[k], yaw: 0, tilt: V3(0, 1, 0), curl: 0 }); } });
  const order = chains.map(c => c.pair * 2 + (c.side > 0 ? 1 : 0)), ball = V3(), hip = V3(), ank = V3(), dm = V3(), knee = V3(), dir = V3(), fwd = V3(), side = V3(), tmp = V3();
  const lidQ = {}; for (const n of ["lidR", "lidL"]) if (J[n]) { const s = n === "lidR" ? 1 : -1; lidQ[n] = Q4().setFromUnitVectors(V3(B.lid.up[0] * s, B.lid.up[1], B.lid.up[2]).normalize(), V3(B.lid.look[0] * s, B.lid.look[1], B.lid.look[2]).normalize()); }

  const up = B.rider ? rider({ id: rig.id, B, O, rest, hang, euler, hide, low }) : null, upIn = V3();      // (whoever rides it)
  // What it carries from one frame to the next
  const S = { t: 0, lift: 0, placed: false, g: [], turn: [], lastYaw: 0, look: 0, tip: 0, open: M.jaw, blink: 0, next: 2, tailUp: 0, noseUp: 0, run: 0, low: 0, hurt: 0, sway: 0, wet: 0, sp: 0, sw: 0, ready: 0, loft: 0 }; let previous = veh.time || 0, clock = 0;
  const n = B.spine.length, nt = B.tail.length; for (let i = 0; i <= nt + 1; i++) { S.g.push(0); S.turn.push(0); }
  const life = new Life(veh, B, CALM), wings = B.wings ? new Wings(B, O, CALM) : null;
  const toBody = (v, x, y, z) => v.set(x - body.position.x, y - body.position.y, z - body.position.z).applyQuaternion(bi).sub(hide.position);

  function sync(input) {
    const time = veh.time || 0, world = veh.tracks.land || veh.world, dt = clamp(time - previous, 0, 0.1), T = veh.tool, F = veh.tracks, m = veh.m, p = veh.p, k = r => 1 - Math.exp(-r * dt); previous = time; clock += dt;
    const cling = veh.tracks.cling || 0; let want = 0; if (world && world.shown && !veh.tracks.land) for (const w of veh.wheels) want += world.shown(w.cx, w.cz, w.surf) / 4; S.lift = S.placed ? S.lift + (want - S.lift) * k(8) : want; S.placed = true;
    mm.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1); body.quaternion.copy(bq.setFromRotationMatrix(mm)); bi.copy(bq).invert(); body.position.set(p[0], p[1] + S.lift, p[2]); if (!world) F.stand();
    for (let i = 0; i < 4; i++) { const w = veh.wheels[i], g = wheels[i].g; g.position.set(w.cx, w.cy + S.lift, w.cz); g.quaternion.copy(bq); }

    // ---- how it goes
    const sp = Math.hypot(veh.v[0], veh.v[2]), u = veh.fwdSpeed, go = clamp(sp / 2.5), fast = clamp((sp - 3) / (rig.vmax - 3)); S.run += (fast - S.run) * k(4); S.sp += (sp - S.sp) * k(6);
    const A = F.feet, pair = F.two ? 2 : 0, step = z => { toBody(tmp, A[z].x, A[z].y, A[z].z); return tmp.z; }, stride = clamp((step(pair) - step(pair + 1)) / M.stride, -1, 1) * Math.sign(u || 1);      // the left foot behind the right one: 1
    S.g[0] += (stride * go - S.g[0]) * k(16); S.turn[0] += (clamp(veh.w[1], -2, 2) - S.turn[0]) * k(5); for (let i = 1; i < S.g.length; i++) { S.g[i] += (S.g[i - 1] - S.g[i]) * k(M.wave); S.turn[i] += (S.turn[i - 1] - S.turn[i]) * k(M.wave * 0.7); }
    const a = T && T.act, c = a ? T.pose(a) : null; let P = c || NONE; const breath = Math.sin(clock * (1.3 + 2.2 * S.run)) * (CALM ? 0.3 : 1), down = veh.m[4] < 0.45 || F.lying, dead = !!(T && T.out), still = (1 - go) * (dead ? 0 : 1);
    const air = A.reduce((s, f) => s + (f.on ? 0 : Math.sin(Math.PI * f.sw) * f.side), 0) / Math.max(1, A.length / 2); S.sway += (air * go - S.sway) * k(12);

    P = both(P, life.pose({ dt, u, sp, go, run: S.run, gal: F.gal || 0, dead, down, hurt: T && T.hurt || 0, act: a, at: a ? T.t / a.T : 0, n: T ? T.n : 0, busy: !!(T && T.aim && T.aim[3]), rest: !!(T && T.rest) }), M.jaw);      // (its weight, a start when it is hit, and what it does when there is nothing to do)
    if (wings) P = wings.body(P, F, veh, dt, go);      // (a dragon: js/dragon-pose.js)
    hide.position.set(0, -cg, B.at); hide.quaternion.identity(); S.sw += ((F.swims && M.swim ? 1 : P.tuck2 || 0) - S.sw) * k(P.tuck2 ? 14 : 4); const W = M.swim, beat = W && F.swims ? S.sw * (0.3 + 0.7 * go) * W.tail * 0.11 : 0;

    // a gallop: the whole of it rocks, forehand up as the hind feet come under it and down as the front ones take the weight, and the back folds between
    const gal = F.gal || 0, rock = a => gal ? gal * Math.cos(2 * Math.PI * ((F.ph || 0) - a)) : 0, big = M.bound || 1, rP = 0.075 * big * rock(0.94), bow = 0.1 * big * rock(0.68), rY = 0.035 * (B.grow || 1) * rock(0.68); if (gal) { P = { ...P, pitch: (P.pitch || 0) + rP, y: (P.y || 0) + rY, neck: (P.neck || 0) - rP * 1.9, head: (P.head || 0) + rP * 0.3 }; }
    // ---- a great ape upright (js/ape.js): the hips forward and up over the feet, the back raised on them, the neck bent forward again. A move that reaches down stoops (`stand`)
    const Up = M.up, tall = Up ? ease(F.rise || 0) * (P.stand === undefined ? 1 : P.stand) : 0; if (tall) { const c = 1 - 0.75 * tall; P = { ...P, bank: (P.bank || 0) - Up.list * S.sway * tall, twist: (P.twist || 0) - Up.twist * S.g[1] * go * tall, pitch: (P.pitch || 0) * c + tall * (Up.pitch - Math.asin(clamp(-m[7], -1, 1))), y: (P.y || 0) + tall * Up.y, neck: (P.neck || 0) - tall * Up.neck }; }
    if (Up) S.loft += ((A.some(f => f.on) || F.on ? 0 : 1) - S.loft) * k(8);
    S.ready += ((tall && T && T.aim && T.aim[3] && !P.hands && !dead && !cling && Math.hypot(T.aim[0] - p[0], T.aim[2] - p[2]) < 30 ? 1 - 0.6 * S.run : 0) - S.ready) * k(5); if (S.ready > 0.01 && tall) P = { ...P, pitch: P.pitch - 0.16 * S.ready, y: P.y - 0.35 * S.ready };
    // ---- the hips, and the back forward from them
<<<<<<< HEAD
    const pelvis = O.pelvis, g0 = S.g[0], tn = S.turn[0]; pelvis.position.copy(rest.pelvis); pelvis.position.x -= M.sway * S.sway; pelvis.position.z += tall * (Up ? Up.z : 0) + (P.z || 0); pelvis.position.y += (P.y || 0) + M.breath * 0.4 * breath * still - 0.02 * go; const lay = W && W.lay ? W.lay * S.sw : 0; euler(pelvis.quaternion, (P.pitch || 0) + M.lean * S.run - lay, M.hipYaw * g0 + (P.hip || 0), M.hipRoll * S.sway + (P.bank || 0)); if (gal) pelvis.quaternion.multiply(euler(q3, -bow, 0));
=======
    const pelvis = O.pelvis, g0 = S.g[0], tn = S.turn[0]; pelvis.position.copy(rest.pelvis); pelvis.position.x -= M.sway * S.sway; pelvis.position.z += tall * (Up ? Up.z : 0) + (P.z || 0); if (tall) pelvis.position.x -= Up.shift * S.sway * tall; pelvis.position.y += (P.y || 0) + M.breath * 0.4 * breath * still - 0.02 * go; const lay = W && W.lay ? W.lay * S.sw : 0; euler(pelvis.quaternion, (P.pitch || 0) + M.lean * S.run - lay, M.hipYaw * g0 + (P.hip || 0), M.hipRoll * S.sway + (P.bank || 0)); if (gal) pelvis.quaternion.multiply(euler(q3, -bow, 0));
>>>>>>> ee7bfbfc83978ca0a1ea1575ffe528c05e09bda4
    const seen = T ? T.yaw : 0, lookY = clamp(seen + M.into * tn * (1 - still) + (still ? 0.1 * Math.sin(clock * 0.41) * Math.sin(clock * 0.23) * (T && T.busy ? 0 : 1) : 0), -M.neck, M.neck) * (dead ? 0.3 : 1) + (P.yaw || 0), lookP = (T ? T.pitch : 0) + (P.head || 0); S.look += (lookY - S.look) * (c ? 1 - Math.exp(-22 * dt) : k(7)); S.tip += (lookP - S.tip) * k(c ? 24 : 6);
    // the ground ahead of its nose, and under its tail: both keep clear of it
    if (world) { const q = O.head.position; tmp.copy(q).addScaledVector(Z, -M.snout).add(hide.position).applyQuaternion(bq).add(body.position); const gap = world.height(tmp.x, tmp.z) + S.lift + M.clear - tmp.y; S.noseUp = clamp(S.noseUp + clamp(gap, -0.5, 0.5) * dt * 6, 0, 0.5) * (P.pitch < -0.1 ? 0.98 : 1); }
    const lowered = S.run * M.stretch + (dead ? 0.35 : 0); let prev = "pelvis";
    for (let i = 0; i < n; i++) { const w = M.share[i], f = i / (n - 1); euler(q1, (P.neck || 0) * M.nod[i] + S.noseUp * M.nod[i] - lowered * M.nod[i] + lay * 0.55 * M.nod[i] + 0.012 * breath * still * f + M.gaitNod * (i > 1 ? 1 : 0) * Math.abs(g0) * 0.3, S.look * w - M.hipYaw * g0 * (i < 2 ? 0.9 : 0) + M.into * 0.25 * tn * (i < 2 ? 1 : 0), -M.hipRoll * S.sway * (i < 2 ? 0.5 : 0)); if (gal && i < 2) q1.multiply(euler(q3, bow * 0.5, 0)); hang(B.spine[i], prev, q1); if (P.twist && i < 2) O[B.spine[i]].quaternion.premultiply(euler(q3, 0, P.twist * 0.5, 0)); prev = B.spine[i]; }      // (twist: the shoulders turned against the hips, about the upright whatever way the back lies)
    // the head holds steady while the body works under it, as a bird's does
    const head = O.head; euler(q1, S.tip + (P.pitch || 0) * (0.3 - 0.3 * tall) - (dead ? 0.15 : 0), S.look, (P.roll || 0)); head.quaternion.slerp(q1, M.steady);
    const chest = O[M.chest || "chest"]; if (chest) { const b = 1 + M.breath * 0.35 * breath + (P.puff || 0); chest.scale.set(b, 1 + (b - 1) * 0.6, 1); }
    if (wings) wings.pose(P, F, { dt, sp, still, clock, dead });
    // the jaw, the eyes
    let open = P.open !== undefined ? P.open : M.jaw + 0.02 * breath + 0.1 * S.run; if (dead) open = 0.45; S.open = c ? open : S.open + (open - S.open) * k(9); euler(q1, B.opens ? -B.opens * S.open : B.gape * (1 - S.open) + (B.shut || 0) * Math.max(0, 1 - S.open * 4), 0); hang("jaw", "head", q1);
    if (!dt) { /* a still picture: eyes open */ } else if ((S.next -= dt) < 0) { S.blink = 1; S.next = 2.2 + 4 * (0.5 + 0.5 * Math.sin(clock * 7.7)); } S.blink = Math.max(0, S.blink - dt * 6); const shut = dead ? 1 : Math.max(Math.sin(Math.min(1, S.blink) * Math.PI), P.squint || 0); for (const L in lidQ) { q2.identity().slerp(lidQ[L], shut); hang(L, "head", q2); }
    // the tail: each bone a little later than the one before it
    prev = "pelvis"; let under = 0; for (let i = 0; i < nt; i++) { const f = (i + 1) / nt; euler(q1, M.droop[i] * (1 - 0.8 * S.run) + lay * (LAID[i] || 0) - S.tailUp * (0.4 + f) + (P.tailUp || 0) * (i < 3 ? -1 : -0.4) + (dead ? 0.05 : 0) + 0.008 * breath * still, -M.tail * S.g[i + 1] * (0.5 + f) - M.drag * S.turn[i + 1] * (0.6 + f * 0.6) + (P.tail || 0) * (0.5 + 0.9 * f) * (1 / nt) + (beat ? beat * (0.4 + f) * Math.sin(clock * W.f - i * 0.9) : 0) + still * 0.035 * Math.sin(clock * 0.9 - i * 0.8) * f); hang(B.tail[i], prev, q1); prev = B.tail[i]; if (world && i > 0) { tmp.copy(i < nt - 1 ? rest[B.tail[i + 1]] : a1.fromArray(B.tip)).sub(rest[prev]).applyQuaternion(O[prev].quaternion).add(O[prev].position).add(hide.position).applyQuaternion(bq).add(body.position); under = Math.max(under, (world.height(tmp.x, tmp.z) + S.lift + M.thick * (1 - f) + 0.08 - tmp.y) / (1 + f * 2)); } } S.tailUp = clamp(S.tailUp + clamp(under, -0.15, 0.6) * dt * 2.6, 0, 0.3);
    // arms that carry nothing
    if (B.arms) for (const s of [1, -1]) { const nm = i => s > 0 ? B.arms[i] : B.arms[i].slice(0, -1) + "L", w = (P.arm || 0), sw = 0.14 * g0 * s * go + 0.04 * breath * still; hang(nm(0), M.chest || "chest", euler(q1, M.armIn * S.run + sw + w * 0.5, 0, s * (w * 0.35 + (P.wing || 0)))); hang(nm(1), nm(0), euler(q1, -0.1 * S.run - w * 0.5 - sw * 0.6, 0)); hang(nm(2), nm(1), euler(q1, w * 0.4 + sw, 0)); }
    // a horse's ears and mane: the ears go back at a run and round to what it hears, each lock lifts and falls with the stride
    if (J.earR) { const back = clamp(0.15 * S.run + 0.5 * gal + (P.ears || 0) + (dead ? 0.4 : 0)); for (const s of [1, -1]) hang(s > 0 ? "earR" : "earL", "head", euler(q1, 0.75 * back, still * 0.35 * Math.sin(clock * 0.7 + s * 1.9) * Math.max(0, Math.sin(clock * 0.31 + s)), -s * 0.12 * back)); for (let i = 0; i < 3; i++) { const w = S.run * (0.55 + 0.25 * Math.sin(clock * 10 - i * 1.1)) + 0.1 * go * Math.sin(2 * Math.PI * (F.ph || 0) * 2 - i); hang("mane" + (i + 1), ["neck2", "neck3", "head"][i], euler(q1, -0.35 * w, 0, 0.28 * w)); } }

    // ---- the legs
    chains.forEach((C, i) => {
      const f = A[order[i]], sg = C.side, N = C.names, L = C.len, last = L.length - 1, from = O[C.from]; hip.copy(C.P[0]).sub(rest[C.from]).applyQuaternion(from.quaternion).add(from.position);
      let free = 0; const t = f.on ? 1 : f.sw; if (f.on) tmp.set(f.nx, f.ny, f.nz); else if (t > 0.55 && world) { world.normal(f.x, f.z, nn, 0.3); tmp.set(nn[0], nn[1], nn[2]); } else tmp.copy(Y).applyQuaternion(bq); C.tilt.lerp(tmp, k(18) || 1).normalize();
      // which way the toes point: a planted foot keeps its heading while the body turns over it
      const hd = Math.atan2(-m[6], m[8]); if (!f.on || C.was === undefined) C.yaw += Math.atan2(Math.sin(hd - C.yaw), Math.cos(hd - C.yaw)) * (C.was === undefined ? 1 : k(14)); C.was = f.on; const off = clamp(Math.atan2(Math.sin(C.yaw - hd), Math.cos(C.yaw - hd)), -0.7, 0.7);
      toBody(ball, f.x, f.y + S.lift, f.z); dir.copy(C.tilt).applyQuaternion(bi); ball.addScaledVector(dir, C.sole); if (P.hoof && P.hoof[C.pair]) { const h = P.hoof[C.pair], w = h[2] || 0; if (w) ball.lerp(tmp.copy(C.P[C.P.length - 1]).applyQuaternion(pelvis.quaternion), w); ball.y += h[0]; ball.z += h[1]; } if (M.glide) hip.addScaledVector(Z, clamp((ball.z - hip.z) * M.glide, -0.09, 0.09) * (C.pair ? 0.3 : 1)); if (!f.on && P.tuck) { ball.y += P.tuck; ball.z -= P.kick || 0; } hooves[i].position.set(f.x, f.y + S.lift, f.z); hooves[i].quaternion.copy(bq);
      if (tall && C.pair === 0 && cling < 1) { const w = ease(F.rise) * (1 - cling), sw = -sg * S.g[1] * go, H = Up.hang, r = S.ready; free = w; tmp.set(hip.x + sg * (H[0] - 0.9 * r), hip.y - H[1] + (sw > 0 ? 0.9 : 0.25) * sw * sw + 0.05 * breath + r * (1.9 + (sg > 0 ? 0.3 : 0)), hip.z + H[2] - Up.swing * (sw > 0 ? 1 : 0.7) * sw - 2.4 * r); ball.lerp(tmp, w); }      // (its arms hang from the shoulders and swing as it walks, a little behind the legs; with somebody to fight they are up in front of it)
      if (P.hands && C.pair === 0) { const H = P.hands[sg > 0 ? "R" : "L"]; if (H && H[3] > 0) { tmp.set(H[0], H[1], H[2]); if (H[4]) tmp.sub(rest.chest).applyQuaternion(O.chest.quaternion).add(O.chest.position); else if (Up) { const l = Math.asin(clamp(-m[7], -1, 1)) * Math.max(F.rise || 0, S.loft); tmp.y -= cg; tmp.applyQuaternion(euler(q1, -l, 0)); tmp.y += cg; } ball.lerp(tmp, H[3]); free = Math.max(free, H[3]); } }      // (a giant ape uses its hands)
      if (P.at && C.pair === 0 && a) { const o = T.hitOn || T.prey, w = P.at[sg > 0 ? "R" : "L"] || 0; if (o && w > 0) { const wide = P.at.wide || 0; toBody(tmp, o.p[0], o.p[1] + (P.at.up || 0) + S.lift, o.p[2]); tmp.x += sg * wide; const near = clamp((12.5 - Math.hypot(tmp.x, tmp.z)) / 3); tmp.sub(hip); const d = tmp.length(), most = L[0] + L[1] + 0.3; if (d > most) tmp.multiplyScalar(most / d); ball.lerp(tmp.add(hip), w * near); } }      // (and they go to the one it means, wherever that is by now)
      if (P.step && C.pair === 1) { const q = P.step[sg > 0 ? "R" : "L"]; if (q) { ball.y += q[0]; ball.z += q[1]; } }
      if (S.sw > 0.01 && W) { tmp.copy(C.P[C.P.length - 1]); tmp.y += W.up; tmp.z += W.back + W.amp * (0.3 + go) * Math.sin(clock * W.f + (sg > 0 ? 0 : Math.PI) + C.pair * Math.PI); ball.lerp(tmp, S.sw); }
      const swing = f.on ? 0 : Math.sin(Math.PI * Math.min(1, t * 1.25)) * Math.min(1, 0.4 + go) * (t < 0.8 ? 1 : 0); C.curl += (swing - C.curl) * (dt ? k(16) : 1);
      const lean = Math.atan2(hip.z - ball.z, hip.y - ball.y) - C.lean; let bent = C.last + lean * mix(per(M.roll, C.pair), 1, P.hoof && P.hoof[C.pair] && P.hoof[C.pair][3] || 0) - Math.max(C.curl, P.curl ? P.curl[C.pair] : 0) * per(M.fold, C.pair); fwd.set(Math.sin(off) * 0.6, 0, -1).normalize(); fwd.x += sg * M.splay; if (cling) fwd.lerp(tmp.set(sg * C.bend, C.pair ? 0.45 : 0.6, C.pair ? -0.25 : -0.2), cling); fwd.normalize();      // (on a wall: knees and elbows out to the sides)
      // the foot's own long bone, then the two above it
      const most = L[0] + L[1] - 0.015, lay = b => dm.set(0, Math.cos(b), 0).addScaledVector(fwd, -Math.sin(b)); lay(bent); ank.copy(ball).addScaledVector(dm, L[last]);
      if (last > 1) for (let z = 0.25; z <= 1 && ank.distanceTo(hip) > most; z += 0.25) { tmp.subVectors(hip, ball).normalize(); dm.lerp(tmp, z).normalize(); ank.copy(ball).addScaledVector(dm, L[last]); } else ank.copy(ball);
      tmp.subVectors(ank, hip); let d = tmp.length(); if (d > most) { tmp.multiplyScalar(most / d); knee.copy(hip).add(tmp).sub(ank); ank.add(knee); ball.add(knee); d = most; } else if (d < Math.abs(L[0] - L[1]) + 0.12) { d = Math.abs(L[0] - L[1]) + 0.12; } dir.subVectors(ank, hip).normalize();
      const al = (L[0] * L[0] - L[1] * L[1] + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L[0] * L[0] - al * al)); knee.copy(fwd).multiplyScalar(C.bend).addScaledVector(dir, -C.bend * fwd.dot(dir)).normalize(); side.crossVectors(dir, knee).multiplyScalar(C.bend).normalize(); knee.multiplyScalar(h).add(hip).addScaledVector(dir, al);
      const put = (q, a, b) => { const o = O[N[q]]; o.position.copy(a); frame(a, b, side, o.quaternion).multiply(C.seg[q]); }; put(0, hip, knee); put(1, knee, ank); if (last > 1) put(2, ank, ball);
      const toe = O[N[N.length - 1]]; toe.position.copy(ball); dir.copy(C.tilt).applyQuaternion(bi); q1.setFromUnitVectors(Y, dir); euler(q2, -Math.max(C.curl, P.curl ? P.curl[C.pair] : 0) * per(M.toes, C.pair), -off); toe.quaternion.multiplyQuaternions(q1, q2);
      if (free > 0) { dm.subVectors(knee, ball).normalize(); tmp.set(sg * 0.8, 0.15, -0.6).addScaledVector(dm, -tmp.dot(dm)).normalize(); dir.crossVectors(tmp, dm).normalize(); q3.setFromRotationMatrix(mm.makeBasis(dir, tmp, dm)).multiply(euler(q2, 0.3, 0)); toe.quaternion.slerp(q3, free * (1 - cling)); }      // (a hand with nothing under it goes on along its forearm, its back outwards)
    });
    if (up) { upIn.copy(Y).applyQuaternion(bi); S.ac = (S.ac || 0) + (clamp((u - (S.lu ?? u)) / (dt || 1) / 9, -1, 1) - (S.ac || 0)) * k(4); S.lu = u; const fl = !A.some(f => f.on) && veh.p[1] - veh.cgH - (world ? world.height(p[0], p[2]) : p[1] - veh.cgH) > 0.25 ? 1 : 0; S.air = (S.air || 0) + (fl - (S.air || 0)) * k(8); up.pose({ dt, clock, sp, go, run: S.run, gal, ph: F.ph || 0, vy: veh.v[1] + rY * 20 * gal, upIn, look: S.look, tip: S.tip, nod: -rP, P, T, air: S.air, dead, still, push: S.ac, place: (x, y, z, out) => toBody(out, x, y + S.lift, z) }); }
    if (P.spin) { q1.setFromAxisAngle(Z, P.spin); tmp.copy(rest.pelvis); tmp.z = 0; hide.position.add(tmp); tmp.applyQuaternion(q1); hide.position.sub(tmp); hide.quaternion.copy(q1); }      // the death roll: all of it, round its own middle
    const hurt = T && T.hurt || 0; S.hurt += (hurt - S.hurt) * k(3); const wet = clamp(Math.max(...A.map(f => f.wet || 0)) / 1.5); S.wet = Math.max(wet, S.wet - dt * 0.05); const U = mat.userData.u; U.hurt.value = S.hurt; U.wet.value = S.wet; if (U.glow) { S.glow = (S.glow || 0) + ((P.glow || 0) + (dead ? 0 : 0.12 + 0.05 * breath) - (S.glow || 0)) * k(12); U.glow.value = S.glow; }
    if (!sync.held) { const far = eyeFar(veh); K.near.visible = !far || K.near === K.far; if (K.far !== K.near) K.far.visible = far; }
  }
  // Which of the two skins: the fine one as far as it can be told apart
  let far = false; const eyeFar = v => { const c = buildBeast.eye; if (!c) return false; const d = Math.hypot(c.x - v.p[0], c.y - v.p[1], c.z - v.p[2]), lim = (low ? 16 : 45) * Math.sqrt(B.grow || 1); return far = d > lim * (far ? 0.9 : 1); };
  function dispose() { if (up) up.dispose(); mat.dispose(); K.near.geometry.dispose(); K.far.geometry.dispose(); K.skel.dispose(); scene.userData.probe?.dispose(); }
  const at = (n, x, y, z, out = V3()) => out.set(x - J[n][0], y - J[n][1], z - J[n][2]).applyQuaternion(O[n].quaternion).add(O[n].position).add(hide.position).applyQuaternion(bq).add(body.position);      // a point of the sculpted animal, where that bone has taken it in the world
  if (wings && veh.tool) { const N = B.nose, z = N[2] + 0.7, y = N[1] - 0.25; veh.tool.muzzle = () => { const q = at("head", 0, y, z, a3); return [q.x, q.y, q.z]; }; }
  return { root, body, wheels, hooves, sync, paint: null, dispose, view: undefined, beast: { at, bones: O, near: K.near, far: K.far, state: S } };
}
const nn = [0, 1, 0], NONE = {}, LAID = [0.15, -0.05, 0.05, 0.08, 0.15, 0.2];      // (one that stands upright lies down to swim, and its tail straightens out behind it)
