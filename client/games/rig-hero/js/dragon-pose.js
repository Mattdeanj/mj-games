// A dragon's wings and how it carries itself with them: js/beast-model.js has the back, the neck and the legs, js/dragon.js says how the wings beat (`flap`).
//  - Each wing is an arm of two bones and three long fingers of two (`wings` in js/beast-data.js). Two postures are known for every bone, spread (as sculpted) and folded along the back,
//    and it is always somewhere between them: open wide on the way down, half shut on the way up, the fingers a little later than the arm, which is what makes a beat look like one.
//  - On a wall the whole body is stood up against it, the tail hanging.
import * as THREE from "../vendor/three.module.min.js";
const { sin, cos, PI, max, min } = Math, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), V3 = (...a) => new THREE.Vector3(...a), Q4 = () => new THREE.Quaternion();
// The folded wing: which way each bone runs along the back, [right, up, back], and which way its skin then faces
const SHUT = { arm: [[0.2, 0.3, 0.93], [0.06, 0.34, -0.94]], fingers: [[[0.05, -0.2, 0.98], [-0.1, -0.3, 0.95]], [[0.03, -0.27, 0.96], [-0.09, -0.37, 0.92]], [[0.0, -0.37, 0.93], [-0.06, -0.5, 0.86]]], out: [0.96, 0.25, 0.1] };

export class Wings {
  constructor(B, O, calm) {
    this.O = O; this.calm = calm; this.J = Object.fromEntries(Object.entries(B.joints).map(([n, a]) => [n, V3(...a)])); this.sides = []; this.t = 0; this.open = 0; this.cling = 0; this.q = [Q4(), Q4(), Q4()]; this.e = new THREE.Euler(0, 0, 0, "ZYX"); this.v = V3(); const m = new THREE.Matrix4(), W = B.wings;
    const frame = (d, n) => { const a = d.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(), c = V3().crossVectors(a, b); return Q4().setFromRotationMatrix(m.makeBasis(a, b, c)); };
    for (const s of [1, -1]) {
      const name = n => s > 0 ? n : n.slice(0, -1) + "L", at = a => V3(a[0] * s, a[1], a[2]), bone = (n, from, to, shut, j, k) => ({ n: name(n), from: from && name(from), shut: frame(at(shut), at(SHUT.out)).multiply(frame(to.clone().sub(this.J[name(n)]), V3(0, 1, 0)).invert()), j, k }), L = []; const [a, b] = W.arm, tip = B.wings.tips, G = B.grow || 1;
      L.push(bone(a, null, this.J[name(b)], SHUT.arm[0], 0, 0), bone(b, a, this.J[name(W.fingers[0][0])], SHUT.arm[1], 1, 0)); W.fingers.forEach((f, i) => { L.push(bone(f[0], b, this.J[name(f[1])], SHUT.fingers[i][0], 2, i), bone(f[1], f[0], at(tip[i]).multiplyScalar(G), SHUT.fingers[i][1], 3, i)); }); this.sides.push({ s, L });
    }
  }
  // What it adds to the pose of the body. F: its legs and wings (js/dragon.js)
  body(P, F, veh, dt, go) {
    const f = F.flap, o = ease(clamp(f ? f.open : 0)), c = this.cling = F.cling || 0, m = veh.m, tilt = Math.asin(clamp(-m[7], -1, 1)), q = { ...P }, add = (n, x) => { q[n] = (q[n] || 0) + x; }, K = this.calm ? 0.4 : 1;
    if (o > 0) { const lift = -cos(2 * PI * this.warp(f.ph)) * f.amp * o * K; add("y", 0.55 * lift); add("pitch", -0.05 * lift); add("neck", (-0.55 - tilt * 0.95) * o * (1 - 0.35 * f.brake) + 0.1 * lift); add("head", (0.3 - tilt * 0.3) * o); add("tailUp", (0.16 * tilt - 0.05 * lift) * o); }
    if (F.crouch > 0) { const k = ease(clamp(F.crouch / 0.16)); add("y", -1.1 * k); add("neck", -0.3 * k); }
    if (c) { const k = ease(c); add("pitch", 1.28 * k); add("y", -1.55 * k); add("z", -1.7 * k); add("neck", -0.5 * k); add("tailUp", 0.1 * k); }
    return q;
  }
  warp(ph) { return ph < 0.56 ? ph / 0.56 * 0.5 : 0.5 + (ph - 0.56) / 0.44 * 0.5; }      // (down takes longer than up)
  // Once the back is where it is: every bone of both wings. P: the pose, in which a move may open them (`wings`, 0 to 1) and raise them (`lift`, rad)
  pose(P, F, { dt, sp, still, clock, dead }) {
    const f = F.flap || NONE, [q, a, b] = this.q, O = this.O, J = this.J, chest = O.chest, e = this.e, want = P.wings || 0; this.open += (want - this.open) * (dt ? 1 - Math.exp(-9 * dt) : 1); const own = this.open * (1 - f.open), jog = this.calm ? 0 : min(1, sp / 9) * (1 - f.open);
    const up = 0.1 + 0.16 * f.brake, K = this.calm ? 0.6 : 1;
    for (const { s, L } of this.sides) {
      const inner = clamp(s * f.steer * 0.45, -0.3, 0.3);      // (in a turn the wing on the inside is drawn in a little and held lower)
      for (const g of L) {
        const late = [0, 0.045, 0.1, 0.17][g.j], ph = 2 * PI * this.warp((f.ph - late + 1) % 1), big = [0.62, 0.72, 0.84, 1.0][g.j], rising = max(0, -sin(ph)) * f.amp;
        let open = max(f.open * (1 - f.tuck * (g.j < 2 ? 0.34 : 0.5)) * (1 - rising * (g.j < 1 ? 0.18 : g.j < 2 ? 0.3 : 0.36)) * (1 - max(0, inner) * 0.35), own * (g.j < 2 ? 1 : 0.94)); open = g.j < 2 ? ease(clamp(open * 1.25)) : ease(clamp(open * 1.15 - 0.15));
        const th = f.open * (up + cos(ph) * f.amp * big * K - inner * 0.35 + 0.03 * sin(clock * 1.7 + g.j)) + own * ((P.lift === undefined ? 0.5 : P.lift) * [1, 1.1, 1.15, 1.05][g.j]), sweep = f.open * (-0.3 * f.brake * (1 - f.amp * 0.4) - 0.16 * sin(ph) * f.amp) + own * (P.sweep || 0), twist = f.open * (0.45 * f.brake - 0.22 * sin(ph) * f.amp * (g.j > 1 ? 1 : 0.5));
        a.setFromEuler(e.set(twist, -s * sweep, s * th)); b.copy(g.shut).premultiply(q.setFromEuler(e.set(0.012 * sin(clock * 1.3) * still + 0.05 * jog * sin(clock * 9 + s), 0, -s * (dead ? 0.5 : 0) * (g.j < 2 ? 1 : 0.6)))); q.slerpQuaternions(b, a, open);
        const B = O[g.n], from = g.from ? O[g.from] : chest; B.quaternion.multiplyQuaternions(chest.quaternion, q); B.position.copy(J[g.n]).sub(J[g.from || "chest"]).applyQuaternion(from.quaternion).add(from.position);
      }
    }
  }
}
const NONE = { open: 0, ph: 0, amp: 0, tuck: 0, brake: 0, steer: 0 };
