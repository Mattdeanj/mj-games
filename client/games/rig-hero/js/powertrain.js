// Every engine's torque curve, and the horsepower curve that follows from it.
// Torque is what the engine twists with at each speed; power is torque times speed (hp = lb-ft x rpm / 5252). So a
// curve of torque against revs fixes the power curve too, and the two published peaks (peak torque, peak power) pin it
// down: the shape below is how that kind of engine breathes, and the last stretch to the redline is fitted so that
// the power peak comes out at the published horsepower.
//   - a naturally aspirated engine builds torque with revs and holds most of it to the top: power keeps climbing
//     almost to the redline, more so the higher it revs
//   - a carburetted or flathead engine makes its torque low and runs out of breath early
//   - a turbo engine is soft until the turbo is spinning, then flat as a table; one big turbo wakes up late and hard
//   - a diesel makes everything low down and is done by the middle
//   - a belt-driven blower fills in the bottom: nearly flat from idle
//   - an electric motor gives full torque from rest, then constant power
// x is revs as a share of the redline. tn(x) is torque as a share of peak torque, pn(x) power as a share of peak power.
// The driving model (physics.js) uses them at the revs the gearbox (gearbox.js) puts the engine at.
const SHAPE = {
  turbine: { pts: [[0.1, 0.98], [0.33, 1], [0.6, 0.9]] },      // a gas turbine's own output wheel: most of its twist down low, and it only fades
  na:     { pts: [[0.1, 0.72], [0.45, 0.93], [0.68, 1]] },
  rev:    { pts: [[0.1, 0.6], [0.4, 0.8], [0.76, 1]] },
  race:   { pts: [[0.2, 0.5], [0.5, 0.75], [0.84, 1]] },
  carb:   { pts: [[0.12, 0.78], [0.52, 1]] },
  turbo:  { pts: [[0.1, 0.5], [0.22, 0.62], [0.34, 1], [0.62, 1]] },
  twin:   { pts: [[0.1, 0.55], [0.2, 0.7], [0.29, 1], [0.62, 1]] },
  big:    { pts: [[0.1, 0.35], [0.4, 0.5], [0.56, 1], [0.8, 1]] },
  diesel: { pts: [[0.2, 0.7], [0.36, 1], [0.6, 1]] },
  blower: { pts: [[0.1, 0.82], [0.4, 0.97], [0.6, 1], [0.72, 1]] }
};
export function shapeOf(e) {
  if (!e || e.lay === "ev") return "ev";
  if (e.lay === "turbine") return "turbine";
  if (e.fuel === "diesel") return "diesel";
  // another induction than the engine was built with (INDUCTIONS in rigs.js): its curve is that induction's
  if (e.ind && e.ind !== e.ind0) return e.ind === "sc" ? "blower" : e.ind === "twin" ? "twin" : e.ind === "turbo" ? "turbo" : e.tune === 3 || e.red > 7400 ? "rev" : "na";
  if (e.voice === "2jz") return "big";
  if (e.air === "twin") return "twin";
  if (e.air === "turbo") return "turbo";
  if (e.blower) return "blower";
  if (e.lay === "v10") return "race";
  if (e.fuel === "carb") return "carb";
  if (e.tune === 3) return "rev";      // a big cam: the torque moves up the revs
  return e.red > 7400 ? "rev" : "na";
}
const lerp = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return pts[pts.length - 1][1]; };
const cache = new Map();
// e: the engine (engineOf in rigs.js), with its hp, lbft and redline.
export function curveOf(e) {
  const kind = shapeOf(e);
  if (kind === "ev") return { kind, ev: true, tn: () => 1, pn: () => 1, xT: 0, xP: 1, k: 1 };
  const hp = e.hp || 300, lbft = e.lbft || 300, red = e.red || 6000, key = kind + "|" + hp + "|" + lbft + "|" + red;
  if (cache.has(key)) return cache.get(key);
  // what the two published peaks ask for: peak power over (peak torque x redline), in the curve's own units
  const want = Math.max(0.45, Math.min(0.99, hp * 5252 / (lbft * red))), base = SHAPE[kind].pts;
  const build = end => base.concat([[1, end]]), peak = pts => { let m = 0, at = 1; for (let i = 10; i <= 100; i++) { const x = i / 100, p = lerp(pts, x) * x; if (p > m) { m = p; at = x; } } return [m, at]; };
  // fit the torque left at the redline so that the best of torque x revs is the published power
  let lo = 0.2, hi = 1;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (peak(build(mid))[0] < want) lo = mid; else hi = mid; }
  const pts = build((lo + hi) / 2), [k, xP] = peak(pts);
  let xT = pts[0][0]; for (const p of pts) if (p[1] >= 0.999) { xT = p[0]; break; }
  const c = { kind, ev: false, pts, k, xT, xP, tn: x => lerp(pts, Math.max(0, Math.min(1.02, x))), pn: x => { const q = Math.max(0, Math.min(1.02, x)); return Math.min(1, lerp(pts, q) * q / k); } };
  cache.set(key, c); return c;
}
