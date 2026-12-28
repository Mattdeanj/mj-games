// node tests/hells-gate.mjs : Hell's Gate of Hell's Revenge stands where it is in life, out on its own spur
// (tools/rig-hero/hells-gate.mjs), and the game knows its way out there and back: the spur is driven both ways.
import { loadWorld } from "./harness.mjs";
const w = await loadWorld("t34"), o = {}; let bad = 0;
const check = (ok, what, got) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what + "  (" + got + ")"); };
const G = w.obstacles.find(q => q.name === "Hell's Gate"), R = w.meta.rounds.find(r => r[2] > r[3]), [a, b, c, d] = R;
const spot = s => { w.pathAt(s, o); return [o.x, o.z]; }, g = s => { const [x, z] = spot(s); return w.ground(x, z); };
// the mapped spot (OpenStreetMap node 8623737727), as metres on the trail's grid: at the foot of the notch
{ const [x, z] = spot(G.s0), far = Math.hypot(x + 1211.9, z + 3377.3); check(far < 6, "it begins at the mapped spot", far.toFixed(1) + " m from it"); }
{ const real = g(G.s1) - g(G.s0), h = (() => { const [x, z] = spot(G.s1), [p, q] = spot(G.s0); return w.height(x, z) - w.height(p, q); })(); check(real > 14 && Math.abs(h - real) < 0.8, "it climbs what the survey says", h.toFixed(1) + " m, surveyed " + real.toFixed(1)); }
{ let n = 0, m = 0; for (let s = G.s0 + 6; s < G.s1 - 8; s++) { w.pathAt(s, o); const h = v => w.ground(o.x - o.hz * v, o.z + o.hx * v); m++; if (h(4) > h(0) + 1.2 && h(-4) > h(0) + 1.2) n++; } check(n > m * 0.75, "walls on both sides", n + " of " + m + " metres"); }
{ let top = -1e9; for (let s = G.s0 - 220; s < G.s0; s++) top = Math.max(top, g(s)); check(top - g(G.s0) > 15, "a long way down before it", (top - g(G.s0)).toFixed(1) + " m"); }
let same = true; for (let i = a; i <= b; i++) if (w.px[i] !== w.px[c - i + a] || w.pz[i] !== w.pz[c - i + a]) same = false;
check(same && c - d === b - a, "the spur is the same trail out and back", Math.round(w.ps[b] - w.ps[a]) + " m");
for (const f of [0.2, 0.5, 0.9]) { const i = Math.round(a + (b - a) * f), k = c - (i - a), n = w.nearestOnPath(w.px[i], w.pz[i]); check(w.pass(n, w.ps[i]) === i && w.pass(n, w.ps[k]) === k && Math.abs(w.ns - w.ps[k]) < 0.1, "set down on it, the game knows which way it is going", i + " and " + k); }
const drive = P => { let i = a - 40, cut = 0, back = 0; for (const [x, z] of P) { const j = w.stayOnPath(x, z, i, 90); if (w.cut) cut++; if (j < i - 3) back++; i = j; } return { i, cut, back }; };
const line = (i0, i1) => Array.from({ length: i1 - i0 }, (_, k) => [w.px[i0 + k], w.pz[i0 + k]]);
{ const r = drive(line(a - 40, c + 80)); check(r.i >= c + 78 && !r.cut && !r.back, "out, round and back: counted all the way", "ends at point " + r.i + " of " + (c + 80)); }
// straight on where the spur leaves: from the last point on the trail across the few metres to where the spur comes back to it
{ let p = a; while (w.pz[p] < -2803.5) p--; let q = c; while (w.pz[q] < -2805) q++; const A = [w.px[p], w.pz[p]], B = [w.px[q], w.pz[q]], gap = Array.from({ length: 12 }, (_, k) => [A[0] + (B[0] - A[0]) * k / 12, A[1] + (B[1] - A[1]) * k / 12]);
  const r = drive([...line(a - 40, p), ...gap, ...line(q, c + 80)]); check(r.i >= c + 78 && r.cut === 1, "straight on past the spur: it is picked up on the trail", "ends at point " + r.i + ", noticed " + r.cut + " time"); }
// half way out, then turned round
{ const m = (a + b) >> 1, r = drive([...line(a - 40, m), ...line(a - 8, m).reverse(), ...line(c + 8, c + 80)]); check(r.i >= c + 78, "turned back half way out: it is picked up on the trail", "ends at point " + r.i + ", noticed " + r.cut + " time"); }
{ let bare = 0; for (let i = a - 10; i <= c + 10; i++) if (!w.groundIn(w.px[i], w.pz[i], 40)) bare++; const has = new Set(w.meta.near.packs.flatMap(p => p.tiles.map(t => t[0] + "," + t[1]))); let off = 0; for (let i = a; i <= c; i++) if (!has.has(Math.floor(w.px[i] / 128) + "," + Math.floor(w.pz[i] / 128))) off++; check(!bare && !off, "close-up ground all the way", off + " points without"); }
console.log(bad ? bad + " failed" : "Hell's Gate check passed."); process.exitCode = bad ? 1 : 0;
