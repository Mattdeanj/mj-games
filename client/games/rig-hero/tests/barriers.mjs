// node tests/barriers.mjs [track] [rig] : do the barriers that stand where the real ones do (js/walls.js) hold?
// From points all round the lap the rig is turned off the road, left and right, and driven flat out for 9 s. It must be
// stopped or turned by a barrier and never end up on the far side of one. Ends "Barrier check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, [track = "k11", rig = "porsche-gt3-rs", N = "14"] = process.argv.slice(2);
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 320, height: 180 } })).newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
await page.goto(s.url + "?trail=" + track + "&rig=" + rig + "&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 60000 });
const r = await page.evaluate(async N => {
  const g = window.__rh.game, w = g.world, v = g.veh, seg = w.meta.paved.speedway.walls.flatMap(q => q.p.slice(1).map((e, i) => [q.p[i], e])), out = { runs: 0, hits: 0, crossed: [], far: 0, over: 0, top: 0 }; g.running = false; await w.loadAll();
  window.__rh.hooks = { input: () => ({ drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }) };
  const bump = g._bump.bind(g); let hit = 0; g._bump = (...a) => { hit = 1; return bump(...a); };
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let k = 0; k < (w.meta.paved.flush ? 0 : N); k++) for (const turn of [-0.6, 0.6]) {
    const s = 20 + (w.lapL - 40) * k / N, o = {}; w.pathAt(s, o); g._spawn(s, false, 0); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz) + turn); g.walls = null; hit = 0; let was = [v.p[0], v.p[2]], bad = 0;
    for (let i = 0; i < 270; i++) { g.tick(1 / 30); const at = [v.p[0], v.p[2]]; out.top = Math.max(out.top, v.fwdSpeed); for (const [a, b] of seg) if (side(a, b, was) * side(a, b, at) < 0 && side(was, at, a) * side(was, at, b) < 0) bad = [Math.round(s), turn, at.map(Math.round)]; was = at; }
    w.nearestOnPath(...was); out.far = Math.max(out.far, Math.round(w.nd)); out.runs++; out.hits += hit; if (bad) out.crossed.push(bad); if (v.upY < 0.3) out.over++;
    await new Promise(r => setTimeout(r, 0));
  }
  // an open airfield (the Top Gear test track) has few barriers and no edge to keep to: there it is driven straight at what stands on it
  if (w.meta.paved.flush) { out.open = 1; const all = w.meta.paved.speedway.walls;
    for (let k = 0; k < 2 * N; k++) { const q = all[Math.floor((k + 0.5) * all.length / (2 * N))].p, i = q.length >> 1, a = q[i - 1], b = q[i], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; const cx = q.reduce((t, p) => t + p[0], 0) / q.length, cz = q.reduce((t, p) => t + p[1], 0) / q.length; if ((x - cx) * nx + (z - cz) * nz < 0) { nx = -nx; nz = -nz; }
      w.nearestOnPath(x, z); if (w.nd > 220) continue; g._spawn(w.ns ?? 200, false, 0); v.place(x + nx * 22, z + nz * 22, Math.atan2(-nx, nz)); g.walls = null; hit = 0; let was = [v.p[0], v.p[2]], bad = 0;
      for (let i = 0; i < 200; i++) { g.tick(1 / 30); const at = [v.p[0], v.p[2]]; for (const [a, b] of seg) if (side(a, b, was) * side(a, b, at) < 0 && side(was, at, a) * side(was, at, b) < 0) bad = [q[0], at.map(Math.round)]; was = at; } out.runs++; out.hits += hit; if (bad) out.crossed.push(bad); await new Promise(r => setTimeout(r, 0)); } }
  return out;
}, +N);
console.log(JSON.stringify(r)); if (errs.length) console.log(errs.slice(0, 5).join("\n")); await b.close(); s.close();
if (r.crossed.length || r.hits < r.runs / 3 || r.far > 115 || errs.length) { console.log("Barrier check FAILED"); process.exit(1); } console.log("Barrier check passed.");
