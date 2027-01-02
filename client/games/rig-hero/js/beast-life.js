// What makes an animal look alive and heavy between its moves (the owner, 2027-01-01, wanted the animals' "animations ... feel a little bit more natural").
// js/beast-model.js bends the body to its steps, its turns and its moves; this adds, on top of any of them and in the same terms as a move's pose (js/beasts.js):
//  - weight: it rises and sinks with each step, a big one jars as its foot comes down, it leans into a turn, drops its nose to run and throws its chest up to stop;
//  - a start when something hits it, away from the side it was hit on, and a limp and a hanging head when it is badly hurt;
//  - with nothing to do it looks about, sniffs the ground, yawns, or shakes its head, whichever its kind does.
// It reads only what every game knows of every animal (its speed, its feet, how hurt it is), so a friend's animal and the computer's have it as well.
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hump = (t, a, b, c, d) => t < a || t > d ? 0 : t < b ? ease((t - a) / (b - a)) : t < c ? 1 : ease((d - t) / (d - c)), ease = t => t * t * (3 - 2 * t), G = 9.81;
// bob: how far it rises and sinks at a walk, m · thud: how much a footfall jars it · lean: how far into a turn, rad · dive: rad of pitch for each g of speeding up (two legs drop the nose, four lift the forehand) · rears: and of slowing down
// neck: how far the neck answers that · idle: what it does with nothing to do, [name, seconds, how much]
const KIND = {
  "t-rex": { bob: 0.085, thud: 1, lean: 0.12, dive: -0.22, rears: 0.1, neck: 0.5, idle: [["sniff", 4.2, 1], ["scan", 4.4, 0.75], ["yawn", 2.6, 0.9], ["shake", 1.3, 0.16]] },
  "utahraptor": { bob: 0.04, thud: 0.15, lean: 0.24, dive: -0.2, rears: 0.13, neck: 0.8, idle: [["scan", 2.2, 1], ["tilt", 1.8, 0.5], ["sniff", 2.6, 1.1], ["shake", 0.8, 0.3]] },
  "hippo": { bob: 0.022, thud: 0.6, lean: 0.06, dive: 0.05, rears: -0.07, neck: 0.5, idle: [["yawn", 3.4, 1.9], ["sniff", 4, 0.5], ["scan", 4, 0.5], ["shake", 1.1, 0.14]] },
  "crocodile": { bob: 0.008, thud: 0, lean: 0.03, dive: 0.02, rears: -0.02, neck: 0.2, idle: [["yawn", 7, 0.75], ["scan", 6, 0.35]] },
<<<<<<< HEAD
  "tamarack": { bob: 0.16, thud: 1, lean: 0.09, dive: 0.1, rears: -0.08, neck: 0.5, idle: [["scan", 4.6, 0.8], ["sniff", 4, 0.45], ["yawn", 2.8, 0.8], ["shake", 1.6, 0.14]] },
  "caldera": { bob: 0.12, thud: 1, lean: 0.1, dive: 0.08, rears: -0.08, neck: 0.6, idle: [["scan", 4.8, 0.8], ["stretch", 5, 1], ["sniff", 4, 0.9], ["ruffle", 1.7, 1], ["yawn", 3, 0.9], ["tilt", 3, 0.3]] },
=======
  "tamarack": { bob: 0.16, thud: 1, lean: 0.09, dive: 0.1, rears: -0.08, neck: 0.5, idle: [["scan", 4.6, 0.8], ["sniff", 4, 0.45], ["beat", 2.6, 1], ["yawn", 2.8, 0.8], ["scratch", 3.4, 1], ["shake", 1.6, 0.14]] },
>>>>>>> ee7bfbfc83978ca0a1ea1575ffe528c05e09bda4
  "undertow": { bob: 0.2, thud: 1, lean: 0.08, dive: -0.1, rears: 0.12, neck: 0.5, idle: [["scan", 5.4, 0.8], ["tilt", 3.2, 0.25], ["yawn", 3, 0.8]] },
  "horse": { bob: 0.02, thud: 0.1, lean: 0.17, dive: 0.09, rears: -0.1, neck: 1.5, idle: [["toss", 1.5, 1], ["scan", 3, 0.5], ["graze", 5.5, 0.9], ["shake", 0.9, 0.16]] }
};
const IDLES = {
  // (a great ape's: hands as in a move's pose, js/beasts.js, but on its chest as sculpted, wherever that is: the 1 at the end.) It draws itself up and drums on its chest, one hand and then the other
  beat: (t, k) => { const on = hump(t, 0, 0.2, 0.8, 1), d = hump(t, 0.2, 0.26, 0.72, 0.78), w = Math.cos(t * 2 * Math.PI * 9), h = s => [s * 1.1, 4.8 - d * 1.5 * (0.5 + 0.5 * w * s), -1.7, on * k, 1]; return { pitch: 0.16 * on, neck: 0.3 * on, y: 0.15 * on, open: 0.9 * hump(t, 0.15, 0.3, 0.75, 0.9), puff: 0.07 * on, twist: 0.1 * d * w, hands: { R: h(1), L: h(-1) } }; },
  // and a hand goes up to its ribs, under the other arm
  scratch: (t, k) => { const on = hump(t, 0, 0.2, 0.82, 1), q = hump(t, 0.2, 0.28, 0.74, 0.8) * Math.sin(t * 62); return { bank: 0.05 * on, twist: 0.22 * on, yaw: 0.35 * on, neck: -0.12 * on, squint: 0.5 * on, hands: { R: [-2, 4.3, -0.9 + 0.45 * q, on * k, 1], L: [-4.6, 4.9, -2.4, on * k, 1] } }; },
  sniff: (t, k) => { const on = hump(t, 0, 0.3, 0.75, 1), s = on * Math.sin(t * 46) * 0.03; return { neck: -0.85 * k * on, head: -0.12 * on + s, yaw: 0.45 * on * Math.sin((t - 0.3) * 7.5), pitch: -0.06 * k * on, puff: s * 0.5 }; },
  scan: (t, k) => { const a = hump(t, 0, 0.16, 0.42, 0.56), b = hump(t, 0.46, 0.64, 0.86, 1); return { yaw: 0.85 * k * (a - b), neck: 0.14 * k * (a + b), hip: -0.05 * k * (a - b) }; },
  // (a dragon's: the wings opened wide and shaken out, and settled on its back again)
  stretch: (t, k) => { const on = hump(t, 0.02, 0.36, 0.66, 0.94), q = Math.sin(t * 60) * hump(t, 0.56, 0.62, 0.68, 0.76) * 0.07; return { wings: 0.95 * k * on, lift: 0.35 * on + q, neck: 0.35 * on, head: -0.2 * on, pitch: 0.07 * on, puff: 0.05 * on, squint: 0.6 * on, tailUp: 0.05 * on }; },
  ruffle: (t, k) => { const on = hump(t, 0, 0.2, 0.7, 1); return { wings: 0.22 * k * on * (1 + 0.5 * Math.sin(t * 38)), lift: 0.3 * on, roll: 0.06 * on * Math.sin(t * 30) }; },
  tilt: (t, k) => { const a = hump(t, 0, 0.12, 0.45, 0.55), b = hump(t, 0.5, 0.6, 0.9, 1); return { roll: k * (a - b), yaw: 0.2 * (a - b), neck: 0.1 * (a + b) }; },
  yawn: (t, k) => { const on = hump(t, 0.05, 0.4, 0.68, 0.95); return { open: k * on, head: 0.24 * on, neck: 0.18 * on, squint: 0.8 * on, puff: 0.06 * hump(t, 0, 0.35, 0.4, 0.9) }; },
  shake: (t, k) => { const on = hump(t, 0, 0.15, 0.7, 1); return { yaw: k * on * Math.sin(t * 30), roll: k * 1.2 * on * Math.sin(t * 30 + 0.9), neck: -0.12 * on }; },
  toss: (t, k) => { const q = Math.sin(t * 6.283 * 1.5) * hump(t, 0, 0.2, 0.7, 1); return { neck: 0.3 * k * q, head: 0.22 * k * q, ears: 0.5 * hump(t, 0, 0.1, 0.8, 1) }; },
  graze: (t, k) => { const on = hump(t, 0, 0.25, 0.8, 1); return { neck: -1.75 * k * on, head: -0.25 * on + 0.03 * on * Math.sin(t * 60), yaw: 0.16 * on * Math.sin(t * 9) }; }
};

export class Life {
  constructor(veh, B, calm) { this.lies = (veh.rig.tracks.hip || 1) * (B.rider ? 0 : B.legs.length === 1 ? 0.42 : 0.3); this.v = veh; this.K = KIND[veh.rig.id] || KIND.horse; this.two = B.legs.length === 1; this.k = B.grow || 1; this.calm = calm; this.t = 0; this.at = { bob: 0, acc: 0, bank: 0, jar: 0, jv: 0, hx: 0, hz: 0, hy: 0, still: 0, nod: 0, rest: 0 }; this.was = null; this.hurt = null; this.on = []; this.idle = null; this.turn = (veh.no || 0) % 7; this.out = {}; }
  // s: what js/beast-model.js has worked out of how it goes. What comes back is added to the pose of whatever it is doing.
  pose(s) {
    const { dt, u, sp, go, run, gal, dead, act, busy } = s, v = this.v, K = this.K, A = this.at, O = this.out, q = r => 1 - Math.exp(-r * dt); this.t += dt;
    for (const n in O) O[n] = 0; if (!dt) return O; const quiet = this.calm ? 0.35 : 1, up = !dead && !s.down, w = this.was;
    // speeding up and slowing down; a knock
    if (w) {
      const dx = v.v[0] - w[0], dz = v.v[2] - w[1], d = Math.hypot(dx, dz), m = v.m; let hit = 0;
      if (d > 0.9 && d < 40 && !(act && act.lasts)) hit = clamp(d * 0.16, 0, 1); const hurt = s.hurt; if (this.hurt !== null && hurt - this.hurt > 0.012) hit = Math.max(hit, clamp((hurt - this.hurt) * 7, 0.2, 1)); this.hurt = hurt;
      if (hit && !dead) { const l = d > 0.3 ? 1 / d : 0; A.hx += hit * (l ? (dx * m[0] + dz * m[2]) * l : Math.sin(this.t * 9)); A.hz += hit * (dx * m[6] + dz * m[8]) * l; A.hy += hit; A.hx = clamp(A.hx, -1, 1); A.hz = clamp(A.hz, -1, 1); A.hy = Math.min(1, A.hy); this.idle = null; A.still = 0; }
      A.acc += (clamp((u - w[2]) / dt / G, -1, 1) * (d > 0.9 ? 0 : 1) - A.acc) * q(6);
    } this.was = [v.v[0], v.v[2], u];
    for (const n of ["hx", "hz", "hy"]) A[n] *= Math.exp(-dt * 4.2);
    // the steps: over the foot it stands on at a walk, and sunk on to it at a run
    const F = v.tracks.feet; let air = 0, came = 0; F.forEach((f, i) => { air += f.on ? 0 : Math.sin(Math.PI * clamp(f.sw)); if (f.on && this.on[i] === false) came++; this.on[i] = f.on; }); air = clamp(air / (F.length / 2));
    A.bob += ((air - 0.45) * (1 - 1.9 * run) * go * (1 - gal) - A.bob) * q(14); A.nod += (A.bob - A.nod) * q(9);
    if (came && up) A.jv -= K.thud * (0.9 + 1.2 * run) * quiet; if (act && this.hitN !== s.n && s.at >= act.hit[0]) { this.hitN = s.n; if (!act.dull) A.jv -= 1.6 * Math.max(0.3, K.thud) * quiet; }
    for (let n = Math.ceil(dt / 0.02), i = 0; i < n; i++) { A.jv += (-A.jar * 420 - A.jv * 16) * dt / n; A.jar += A.jv * dt / n; }      // (in small steps: at ten frames a second it grew instead of dying away)
    A.bank += ((up ? clamp(Math.atan(v.w[1] * u / G) * 0.42, -K.lean, K.lean) : 0) - A.bank) * q(5);
    const lame = up ? clamp((s.hurt - 0.55) * 2.2) : 0, off = F[0] && F[0].on && F[1] && !F[1].on ? go : 0; A.lame = (A.lame || 0) + (lame * off - (A.lame || 0)) * q(10);
    const a = A.acc * quiet, acc = a > 0 ? K.dive * a : K.rears * -a, free = act ? 0.35 : 1;
    O.y = K.bob * A.bob * quiet * free + A.jar * 0.9 * this.k * 0.55 - A.lame * 0.05 * this.k; O.pitch = up ? acc * free + 0.06 * A.hz * (this.two ? 1 : 0.5) - A.lame * 0.05 : 0; O.bank = A.bank + 0.13 * A.hx * (up ? 1 : 0) - A.lame * 0.05;
    O.neck = (a < 0 ? -a * 0.34 : -a * 0.16) * K.neck * free - 0.9 * K.bob / this.k * (A.nod - A.bob) * 4 * quiet + A.jar * 2.2 - lame * 0.22 * (1 - s.run) + 0.3 * A.hy * (act ? 0.3 : 1); O.head = -acc * 0.5 * free + A.jar * 1.4; O.yaw = -0.5 * A.hx * (act ? 0.3 : 1); O.roll = -0.2 * A.hx;
    O.tailUp = (a < 0 ? -a * 0.09 : a * 0.05) * (this.two ? 1 : 0) - A.jar * 0.5; O.tail = -1.1 * A.hx; O.arm = 0.35 * A.hy; O.wing = 0.5 * A.hy; O.squint = 0.8 * A.hy; O.ears = 0.8 * A.hy + 0.5 * clamp(-a); O.open = 0.5 * A.hy + Math.max(0, -A.jar) * 1.2;
    // lying down to heal (js/harm.js): sunk on its legs, head low, eyes shut, and long breaths
    A.rest += ((s.rest && up ? 1 : 0) - A.rest) * q(s.rest ? 2.2 : 3.5); if (A.rest > 0.01) { const r = A.rest, b = Math.sin(this.t * 1.15); O.y -= this.lies * r - 0.012 * this.lies * b * r; O.neck -= (this.lies ? 0.55 : 1.15) * r - 0.02 * b * r; O.head += 0.14 * r; O.squint = Math.max(O.squint, 0.97 * r); O.puff = (O.puff || 0) + 0.05 * b * r; O.tail += 0.5 * r; }
    // nothing to do
    if (!s.rest && sp < 0.3 && !act && !busy && up) A.still += dt; else { A.still = 0; if (this.idle) this.idle.go = true; }
    if (!this.idle && A.still > 2.6) { const L = K.idle, n = this.turn++; A.still = -1.5 - 2.5 * (0.5 + 0.5 * Math.sin(this.t * 3.7)); this.idle = { q: L[n % L.length], t: 0, k: 1, side: Math.sin(this.t * 5.1) < 0 ? -1 : 1 }; }
    if (this.idle) { const I = this.idle, was = I.t; I.t += dt / I.q[1]; if (I.q[0] === "beat" && I.t > 0.22 && I.t < 0.74 && Math.floor(was * 18) !== Math.floor(I.t * 18) && !I.go && v.tool && v.tool._say) v.tool._say("beat"); if (I.go) I.k = Math.max(0, I.k - dt * 4); if (I.t >= 1 || I.k <= 0) this.idle = null; else { const P = IDLES[I.q[0]](I.t, I.q[2] * (this.calm ? 0.6 : 1)); if (P.hands) { O.hands = P.hands; for (const n in P.hands) P.hands[n][3] *= I.k * (v.tracks.rise || 0); delete P.hands; } for (const n in P) O[n] = (O[n] || 0) + P[n] * I.k * (n === "yaw" || n === "roll" || n === "hip" ? I.side : 1); } }
    return O;
  }
}
// The two together: what it is doing, and this. (`open` is how wide the jaw is, and left out means: as it is at rest.)
export function both(P, L, rest) { const o = { ...P }; for (const n in L) if (L[n]) o[n] = n === "hands" ? P.hands || L.hands : n === "open" ? (P.open === undefined ? rest : P.open) + L[n] : (P[n] || 0) + L[n]; return o; }
