// node tests/lap.mjs [track] [rig] : one lap of a circuit in the real game (its barriers included) with a driver that
// brakes for the bends, and how it went: the lap time, the top speed, how often it touched a barrier, whether it ever
// left the road for good. `pit` as the fourth argument starts near the end of the lap and brings it home by the pit lane. Used for Monaco (k5), where the barriers stand at the road's edge.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const [track = "k5", rig = "jeep-wrangler-jl", grip = "6", way = "lap", limit = "1500"] = process.argv.slice(2);      // limit: seconds of driving allowed (a long road needs more)
const s = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
await page.goto(s.url + "?trail=" + track + "&rig=" + rig + "&hook=1");
await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
const r = await page.evaluate(async ([grip, pit, limit]) => {
  const g = window.__rh.game, w = g.world, v = g.veh, n = w.px.length, L = w.length; g.running = false;
  // how fast each point of the lap may be taken: the bend's radius and `grip` m/s2 across, then eased back so it can brake in time
  const sp = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = (i - 3 + n) % n, c = (i + 3) % n, ux = w.px[i] - w.px[a], uz = w.pz[i] - w.pz[a], vx = w.px[c] - w.px[i], vz = w.pz[c] - w.pz[i];
    const k = Math.abs(ux * vz - uz * vx) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) * Math.hypot(w.px[c] - w.px[a], w.pz[c] - w.pz[a]) / 2 + 1e-6); sp[i] = Math.min(70, Math.sqrt(grip / Math.max(k, 1e-4))); }
  for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; sp[i] = Math.min(sp[i], Math.sqrt(sp[j] * sp[j] + 2 * 5 * 2)); }
  let i = 0, hits = 0, top = 0, out = 0, t = 0, was = false; const P = w.meta.paved, R = i => w.halfAt(i) + (P.rail ?? 3.3); let inLane = 0, lane = 0, wide = 0; const q = w.pit;
  if (pit) { g._spawn(q.s0 - 120); i = w.nearestOnPath(v.p[0], v.p[2], -1); }
  window.__rh.hooks = { input: () => {
    i = w.nearestOnPath(v.p[0], v.p[2], i, 60); const o = {}, ahead = 5 + Math.abs(v.fwdSpeed) * 0.45, near = pit ? w.pitAt(v.p[0], v.p[2], 30) : -1, take = pit && (inLane || w.ns > q.s0 - 12); w.pathAt(w.ns + ahead, o);
    if (take) { const k = Math.min(q.n - 1, Math.max(0, Math.round(near)) + Math.round(ahead / 2)); o.x = q.x[k]; o.z = q.z[k]; }
    let err = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    let target = sp[Math.min(n - 1, i + 2)]; if (pit) target = Math.min(target, w.ns > q.s0 - 35 && near < 12 ? 8 : 16.7);      // the tight turn in, then the pit lane's 60 km/h
    let drive = Math.max(0, Math.min(1, (target - v.fwdSpeed) * 0.5)), brake = 0;
    if (v.fwdSpeed > target + 0.6) { brake = Math.min(1, (v.fwdSpeed - target) * 0.5); drive = 0; }
    return { drive, brake, steer: Math.max(-1, Math.min(1, err * 2.4)), reverse: false, handbrake: false }; } };
  const rails = g._rails.bind(g); g._rails = () => { const x = v.p[0], z = v.p[2]; rails(); const hit = x !== v.p[0] || z !== v.p[2]; if (hit && !was) hits++; was = hit; };
  await w.want(0);
  while (t < limit && !(g.s > L - 12 && t > 20) && !g.done) {
    g.tick(1 / 30); t += 1 / 30; top = Math.max(top, v.fwdSpeed);
    const k = w.nearestOnPath(v.p[0], v.p[2], i, 60), lat = Math.hypot(v.p[0] - w.px[k], v.p[2] - w.pz[k]); const pk = q ? w.pitAt(v.p[0], v.p[2]) : -1;
    if (pk >= 0 && !w.onLap(v.p[0], v.p[2])) { inLane = 1; lane++; wide = Math.max(wide, Math.abs(w.pl)); } else if (lat > R(k) + 1.5) out++;
    if (Math.round(t * 30) % 60 === 0) { g.view.update(v.p[0], v.p[2], 8, g.q); await new Promise(r => setTimeout(r, 0)); }
  }
  return { length: Math.round(L), reached: Math.round(g.s), seconds: +t.toFixed(1), topMph: Math.round(top * 2.237), barrierTouches: hits, ticksOffRoad: out, ...(pit ? { pitLaneSeconds: +(lane / 30).toFixed(1), offCentre: +wide.toFixed(1) } : {}), upright: +v.m[4].toFixed(2), finished: !!g.done || g.s > L - 12 };
}, [+grip, way === "pit", +limit]);
console.log(JSON.stringify(r)); if (errs.length) console.log(errs.slice(0, 5).join("\n"));
await b.close(); s.close();
if (!r.finished || r.ticksOffRoad > 0 || r.upright < 0.8 || (way === "pit" && r.pitLaneSeconds < 5) || errs.length) { console.log("Lap check FAILED"); process.exit(1); }
console.log("Lap check passed.");
