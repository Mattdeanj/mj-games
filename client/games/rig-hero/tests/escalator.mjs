// node tests/escalator.mjs : the Escalator and Tip-Over Challenge of Hell's Revenge stand where they are in life
// (tools/rig-hero/escalator.mjs), and the game knows its way round the loop: the trail below the Escalator is driven twice.
import { loadWorld } from "./harness.mjs";
const w = await loadWorld("t34"), o = {}; let bad = 0;
const check = (ok, what, got) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what + "  (" + got + ")"); };
const E = w.obstacles.find(q => q.name === "The Escalator"), T = w.obstacles.find(q => q.name === "Tip-Over Challenge"), [a, b, c, d] = w.meta.rounds[0];
const spot = s => { w.pathAt(s, o); return [o.x, o.z]; }, y = s => { const [x, z] = spot(s); return w.height(x, z); };
// the middle of each mapped side track (OpenStreetMap ways 935565490 and 935565492), as metres on the trail's grid
const off = (q, x, z) => { let m = 1e9; for (let s = q.s0; s <= q.s1; s++) { const p = spot(s); m = Math.min(m, Math.hypot(p[0] - x, p[1] - z)); } return m; };
check(off(E, -1557.8, -1580.6) < 4, "the Escalator is in the mapped notch", off(E, -1557.8, -1580.6).toFixed(1) + " m from it");
check(off(T, -1644.4, -1240.3) < 7, "Tip-Over Challenge is on its mapped side track", off(T, -1644.4, -1240.3).toFixed(1) + " m from it");
{ const rise = y(E.s1) - y(E.s0), g = s => { const [x, z] = spot(s); return w.ground(x, z); }, real = g(E.s1) - g(E.s0); check(real > 13 && Math.abs(rise - real) < 0.6, "it climbs what the survey says", rise.toFixed(1) + " m, surveyed " + real.toFixed(1)); }
// a V: rock stands up on both sides of the bed of the notch
{ let n = 0, m = 0; for (let s = E.s0 + 14; s < E.s0 + 40; s += 1) { w.pathAt(s, o); const h = v => w.ground(o.x - o.hz * v, o.z + o.hx * v); m++; if (h(3) > h(0) + 0.8 && h(-3) > h(0) + 0.8) n++; } check(n > m * 0.75, "walls on both sides", n + " of " + m + " metres"); }
let same = true; for (let i = a; i <= b; i++) if (w.px[i] !== w.px[i + c - a] || w.pz[i] !== w.pz[i + c - a]) same = false;
check(same && d - c === b - a, "the stretch below it is the same trail both times", ((b - a) * w.meta.pathStep) + " m");
{ const i = (a + b) >> 1, k = i + c - a, n = w.nearestOnPath(w.px[i], w.pz[i]); check(w.pass(n, w.ps[i]) === i && w.pass(n, w.ps[k]) === k && Math.abs(w.ns - w.ps[k]) < 0.1, "set down on it, the game knows which time it is", i + " and " + k); }
// once round by the route, and once straight on past the turning
const drive = P => { let i = a - 20, cut = 0, back = 0, worst = 0; for (const [x, z] of P) { const j = w.stayOnPath(x, z, i, 90); if (w.cut) cut++; if (j < i - 3) back++; worst = Math.max(worst, w.nd); i = j; } return { i, cut, back, worst }; };
const line = (i0, i1) => Array.from({ length: i1 - i0 }, (_, k) => [w.px[i0 + k], w.pz[i0 + k]]);
{ const r = drive(line(a - 20, d + 60)); check(r.i >= d + 58 && !r.cut && !r.back, "round the loop: counted all the way", "ends at point " + r.i + " of " + (d + 60)); }
{ const r = drive([...line(a - 20, b), ...line(d, d + 60)]); check(r.i >= d + 58 && r.cut === 1, "straight on past the turning: it is picked up on the other side", "ends at point " + r.i + ", noticed " + r.cut + " time"); }
console.log(bad ? bad + " failed" : "Escalator check passed."); process.exitCode = bad ? 1 : 0;
