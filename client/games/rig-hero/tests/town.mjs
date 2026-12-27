// node tests/town.mjs : Radiator Springs (k30) in the real game, buildings and all.
//  1. A driver follows the orange line from the highway through town and up Rimrock Road to the rim: it must get there
//     upright, without leaving the road, under all three arches.
//  2. Two laps of Dry Lake Speedway, anticlockwise: a lap must be timed.
//  3. Every place on the Go to list sets the rig down upright, on the ground, clear of walls.
//  4. The map opens and closes.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await page.goto(s.url + "?trail=k30&rig=jeep-wrangler-jl&hook=1");
await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
const r = await page.evaluate(async () => {
  const g = window.__rh.game, w = g.world, v = g.veh, T = g.play, P = w.meta.play, n = w.px.length; g.running = false;
  const turn = (tx, tz) => { let e = Math.atan2(tx - v.p[0], -(tz - v.p[2])) - v.heading(); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return Math.max(-1, Math.min(1, e * 2.4)); };
  const pedals = target => { let drive = Math.max(0, Math.min(1, (target - v.fwdSpeed) * 0.5)), brake = 0; if (v.fwdSpeed > target + 0.6) { brake = Math.min(1, (v.fwdSpeed - target) * 0.5); drive = 0; } return { drive, brake }; };
  const breathe = async t => { if (Math.round(t * 30) % 60 === 0) { g.view.update(v.p[0], v.p[2], 8, g.q); await new Promise(r => setTimeout(r, 0)); } };
  const out = {};
  // 1. the drive to the rim
  { const sp = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 3), c = Math.min(n - 1, i + 3), ux = w.px[i] - w.px[a], uz = w.pz[i] - w.pz[a], vx = w.px[c] - w.px[i], vz = w.pz[c] - w.pz[i];
      const k = Math.abs(ux * vz - uz * vx) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) * Math.hypot(w.px[c] - w.px[a], w.pz[c] - w.pz[a]) / 2 + 1e-6); sp[i] = Math.min(20, Math.sqrt(4 / Math.max(k, 1e-4))); }
    for (let i = n - 2; i >= 0; i--) sp[i] = Math.min(sp[i], Math.sqrt(sp[i + 1] * sp[i + 1] + 2 * 4 * 2)); sp[n - 1] = 3;
    let i = 0, t = 0, off = 0, wide = 0; const o = {}, lodge = T.spots.find(q => q.id === "lodge");
    window.__rh.hooks = { input: () => { i = w.nearestOnPath(v.p[0], v.p[2], i, 60); w.pathAt(w.ns + 5 + Math.abs(v.fwdSpeed) * 0.45, o); return { ...pedals(sp[Math.min(n - 1, i + 2)]), steer: turn(o.x, o.z), reverse: false, handbrake: false }; } };
    while (t < 640 && Math.hypot(v.p[0] - lodge.x, v.p[2] - lodge.z) > 18) { g.tick(1 / 30); t += 1 / 30; const k = w.nearestOnPath(v.p[0], v.p[2], i, 60), lat = Math.hypot(v.p[0] - w.px[k], v.p[2] - w.pz[k]); wide = Math.max(wide, lat); if (lat > 5) off++; await breathe(t); }
    out.route = { metres: Math.round(w.length), seconds: +t.toFixed(1), reached: Math.hypot(v.p[0] - lodge.x, v.p[2] - lodge.z) < 22, widest: +wide.toFixed(1), ticksOffRoad: off, arches: T.under.size, upright: +v.m[4].toFixed(2), called: [...T.seen].length, at: [Math.round(v.p[0]), Math.round(v.p[2]), Math.round(w.ns), +v.fwdSpeed.toFixed(1)] }; }
  // 2. the speedway
  { const O = P.oval, line = T.spots.find(q => q.id === "oval"); T.goTo(T.spots.indexOf(line)); T.best = 0; let t = 0, u = 0;
    // a point on the middle of the track `d` metres on, anticlockwise seen from above (east along the south straight is x rising)
    const at = (x, z, d) => { const per = 4 * O.a + 2 * Math.PI * O.r; let q; { const dx = x - O.x, dz = z - O.z; if (Math.abs(dx) <= O.a) q = dz > 0 ? O.a + dx : 3 * O.a + Math.PI * O.r - dx; else if (dx > 0) q = 2 * O.a + O.r * (Math.PI / 2 - Math.atan2(dz, dx - O.a)); else q = 4 * O.a + Math.PI * O.r + O.r * Math.atan2(-(dx + O.a), -dz); }
      q = ((q + d) % per + per) % per; const L = 2 * O.a, A = Math.PI * O.r;
      if (q < L) return [O.x - O.a + q, O.z + O.r]; q -= L; if (q < A) { const a = Math.PI / 2 - q / O.r; return [O.x + O.a + Math.cos(a) * O.r, O.z + Math.sin(a) * O.r]; } q -= A;
      if (q < L) return [O.x + O.a - q, O.z - O.r]; q -= L; const a = -Math.PI / 2 - q / O.r; return [O.x - O.a + Math.cos(a) * O.r, O.z + Math.sin(a) * O.r]; };
    window.__rh.hooks = { input: () => { const [tx, tz] = at(v.p[0], v.p[2], (out.dir || 1) * (9 + v.fwdSpeed * 0.5)); return { ...pedals(Math.abs(v.p[0] - O.x) > O.a ? 12 : 17), steer: turn(tx, tz), reverse: false, handbrake: false }; } };
    for (const d of [1, -1]) { out.dir = d; T.goTo(T.spots.indexOf(line)); const p = at(v.p[0], v.p[2], d * 12); v.place(v.p[0], v.p[2], Math.atan2(p[0] - v.p[0], -(p[1] - v.p[2]))); T.best = 0; t = 0;
      while (t < 150 && !T.best) { g.tick(1 / 30); t += 1 / 30; await breathe(u += 1 / 30); } if (T.best) break; }
    out.oval = { lap: +(+T.best).toFixed(1), way: out.dir, upright: +v.m[4].toFixed(2) }; delete out.dir; }
  // 2b. the same lap ridden high on the red wall of the west turn, and faster: still upright, still timed
  if (P.oval.bank) { const O = P.oval, line = T.spots.find(q => q.id === "oval"), cx = O.x - O.a; T.goTo(T.spots.indexOf(line)); T.best = 0; let t = 0, high = 0, up = 1;
    const at = d => { const dx = v.p[0] - cx, dz = v.p[2] - O.z; if (dx > 0) return null; const a = Math.atan2(dz, dx) - d / O.r, r = O.r + 11; return [cx + Math.cos(a) * r, O.z + Math.sin(a) * r]; };
    const keep = window.__rh.hooks.input; window.__rh.hooks = { input: () => { const p = at(10 + v.fwdSpeed * 0.5); if (!p) return keep(); return { ...pedals(21), steer: turn(p[0], p[1]), reverse: false, handbrake: false }; } };
    out.dir = 1;
    while (t < 200 && !T.best) { g.tick(1 / 30); t += 1 / 30; if (v.p[0] < cx) high = Math.max(high, v.p[1] - w.height(O.x, O.z)); up = Math.min(up, v.m[4]); await breathe(t); }
    out.wall = { lap: +(+T.best).toFixed(1), high: +high.toFixed(1), leastUpright: +up.toFixed(2) }; delete out.dir; }
  // 3. the Go to list
  { window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; const bad = [];
    for (let i = 0; i < T.spots.length; i++) { const q = T.spots[i]; T.goTo(i); for (let k = 0; k < 45; k++) g.tick(1 / 30);
      const moved = Math.hypot(v.p[0] - q.x, v.p[2] - q.z), high = v.p[1] - w.height(v.p[0], v.p[2]);
      if (v.m[4] < 0.9 || moved > 2 || high > 2.5 || high < 0 || T.blocked(q.x, q.z, 1.2)) bad.push(q.name + " (up " + v.m[4].toFixed(2) + ", moved " + moved.toFixed(1) + ", high " + high.toFixed(1) + (T.blocked(q.x, q.z, 1.2) ? ", in a wall" : "") + ")"); }
    out.places = { count: T.spots.length, bad }; }
  // 4. the map
  { T.map.toggle(); const open = T.map.open && !!T.map.el; await new Promise(r => setTimeout(r, 300)); T.map.toggle(); out.map = { opened: open, closed: !T.map.open }; }
  return out;
});
console.log(JSON.stringify(r, null, 1)); if (errs.length) console.log(errs.slice(0, 5).join("\n"));
await b.close(); s.close();
const R = r.route, bad = [];
if (!R.reached || R.upright < 0.8) bad.push("the drive did not reach the rim upright");
if (R.ticksOffRoad > 0) bad.push("the driver left the road");
if (R.arches !== 3) bad.push("not under all three arches");
if (!(r.oval.lap > 20 && r.oval.lap < 90)) bad.push("no timed lap of the speedway");
if (r.wall && !(r.wall.lap > 20 && r.wall.high > 3 && r.wall.leastUpright > 0.5)) bad.push("the high line round the red wall did not work");
if (r.places.bad.length) bad.push("bad set-downs: " + r.places.bad.join("; "));
if (!r.map.opened || !r.map.closed) bad.push("the map did not open and close");
if (errs.length) bad.push("page errors");
if (bad.length) { console.log("Town check FAILED: " + bad.join(" | ")); process.exit(1); }
console.log("Town check passed.");
