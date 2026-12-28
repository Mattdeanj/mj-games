// The rigs move in sixtieths of a second (js/physics.js). A screen that shows 120 or 144 pictures a second falls between
// those steps, and a rig drawn only where a step left it stutters against a camera that glides. On High graphics each
// picture shows the rigs part way from the step before to the latest one, as far as its own moment lies between them.
// Only what is drawn moves: `show` before a picture, `back` after it, and the driving never knows.
// No three.js in here, so tests/between.mjs can run it in Node.
const WHEEL = ["cx", "cy", "cz", "px", "py", "pz", "roll", "steer", "c"], FAR = 4;      // m in one step: put somewhere else, not driven there

export class Between {
  constructor() { this.was = new WeakMap(); this.now = []; }
  // Before a step of the driving: remember where each rig is.
  step(rigs) {
    for (const v of rigs) {
      let s = this.was.get(v); if (!s) this.was.set(v, s = { p: new Float64Array(3), m: new Float64Array(9), w: [] });
      s.p.set(v.p); s.m.set(v.m); v.wheels.forEach((w, i) => { const q = s.w[i] || (s.w[i] = new Float64Array(WHEEL.length)); for (let k = 0; k < WHEEL.length; k++) q[k] = w[WHEEL[k]]; });
    }
  }
  // `k`: how far this picture is from the step before (0) to the latest (1).
  show(rigs, k) {
    this.now.length = 0;
    for (const v of rigs) {
      const s = this.was.get(v); if (!s || Math.hypot(v.p[0] - s.p[0], v.p[1] - s.p[1], v.p[2] - s.p[2]) > FAR) continue;
      this.now.push({ v, p: Array.from(v.p), m: Array.from(v.m), w: v.wheels.map(w => WHEEL.map(f => w[f])) });
      for (let i = 0; i < 3; i++) v.p[i] = s.p[i] + (v.p[i] - s.p[i]) * k;
      // the three directions of the body, blended and put back at right angles
      const m = v.m; for (let i = 0; i < 9; i++) m[i] = s.m[i] + (m[i] - s.m[i]) * k;
      let l = 1 / (Math.hypot(m[3], m[4], m[5]) || 1); m[3] *= l; m[4] *= l; m[5] *= l;
      const d = m[0] * m[3] + m[1] * m[4] + m[2] * m[5]; m[0] -= d * m[3]; m[1] -= d * m[4]; m[2] -= d * m[5]; l = 1 / (Math.hypot(m[0], m[1], m[2]) || 1); m[0] *= l; m[1] *= l; m[2] *= l;
      m[6] = m[1] * m[5] - m[2] * m[4]; m[7] = m[2] * m[3] - m[0] * m[5]; m[8] = m[0] * m[4] - m[1] * m[3];
      v.wheels.forEach((w, i) => { const q = s.w[i]; for (let f = 0; f < WHEEL.length; f++) { const a = q[f], b = w[WHEEL[f]]; if (typeof b === "number") w[WHEEL[f]] = a + (b - a) * k; } });
    }
  }
  back() { for (const { v, p, m, w } of this.now) { for (let i = 0; i < 3; i++) v.p[i] = p[i]; for (let i = 0; i < 9; i++) v.m[i] = m[i]; v.wheels.forEach((q, i) => WHEEL.forEach((f, k) => { q[f] = w[i][k]; })); } this.now.length = 0; }
}
