// What one frame costs, scene by scene.
//   node tests/perf.mjs [trail ids, comma separated] [quality] [width] [height] [pixel ratio]
//   node tests/perf.mjs t34,k1,k4,p1,k20 medium 393 852 3      (SECS=2 for a longer drive, PARTS=0 to skip the part-by-part count)
// Headless Chrome draws with a software renderer here, so the milliseconds for drawing say little about a phone's
// graphics chip. What carries over: draw calls, triangles, how many pixels are filled, what is held in memory, and the
// time the game's own script takes per frame (a phone is several times slower at that than this machine).
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const [ids = "t34", quality = "medium", W = "393", H = "852", DPR = "3"] = process.argv.slice(2);
const SECS = +(process.env.SECS || 0.5), PARTS = process.env.PARTS !== "0", Q = process.env.Q || "";
const s = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-precise-memory-info"] });
const rows = [];
for (const id of ids.split(",")) {
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; let bytes = 0, reqs = 0;
  page.on("pageerror", e => errs.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  page.on("response", r => { reqs++; r.body().then(x => { bytes += x.length; }).catch(() => {}); });
  await page.addInitScript(q => { try { const k = "rig-hero-v1", o = JSON.parse(localStorage.getItem(k) || "{}"); o.settings = Object.assign({}, o.settings, { quality: q, look: 3, sound: false }); localStorage.setItem(k, JSON.stringify(o)); } catch (e) { /* ignore */ } }, quality);
  const t0 = Date.now();
  await page.goto(s.url + "?trail=" + id + "&hook=1" + Q);
  const ok = await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 }).then(() => true, e => (errs.push("never started: " + e.message), false));
  const loadMs = Date.now() - t0;
  if (!ok) { rows.push({ id, errs }); await ctx.close(); continue; }
  const info = await page.evaluate(async ({ secs, parts }) => {
    const g = window.__rh.game, r = g.renderer, I = r.info;
    g.running = false; I.autoReset = false;
    const mod = await import("./tests/autopilot-browser.js").catch(() => null);
    if (mod) { const ap = mod.makeAutopilot(g); window.__rh.hooks = { input: (gm, dt) => ap(dt), dt: 1 / 60 }; }
    const gl = r.getContext(), px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);      // reading a pixel back is what makes the drawing finish
    // script time is the game's step plus everything render() does before the picture is handed to the graphics chip
    const frame = () => { I.reset(); const a = performance.now(); g.tick(1 / 60); g.render(); const c = performance.now(); wait(); const d = performance.now(); return [c - a, d - c]; };
    // warm up, then drive: the worst frames are the ones where new ground arrives
    for (let i = 0; i < 20; i++) frame();
    const tick = [], draw = [];
    const calls = [], tris = [];
    for (let i = 0; i < secs * 60; i++) { const [a, c] = frame(); tick.push(a); draw.push(c); calls.push(I.render.calls); tris.push(I.render.triangles); }
    const pct = (a, p) => { const x = a.slice().sort((m, n) => m - n); return +x[Math.min(x.length - 1, Math.floor(x.length * p))].toFixed(2); };
    const view = g.model.view; g.model.view = null;      // the rig's mirror picture is redrawn every few frames: leave it out of the part-by-part count
    I.reset(); g.render(); wait();
    const full = { calls: I.render.calls, tris: I.render.triangles };
    const out = { s: Math.round(g.s), speed: +g.veh.fwdSpeed.toFixed(1), tickMed: pct(tick, 0.5), tickP99: pct(tick, 0.99), tickMax: pct(tick, 1), drawMed: pct(draw, 0.5), drawMax: pct(draw, 1),
      calls: pct(calls, 0.5), callsMax: pct(calls, 1), tris: pct(tris, 0.5), trisMax: pct(tris, 1), geometries: I.memory.geometries, textures: I.memory.textures, programs: I.programs.length,
      px: r.domElement.width + "x" + r.domElement.height, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null, tiles: g.view.active.size };
    let objs = 0, meshes = 0, noCull = 0; g.scene.traverse(o => { objs++; if (o.isMesh || o.isPoints || o.isLine) { meshes++; if (!o.frustumCulled) noCull++; } }); Object.assign(out, { objs, meshes, noCull });
    if (parts) {
      // what each part of the scene adds: hide it, draw again, see what is saved
      const name = o => o.name || (o.userData && o.userData.perf) || o.type, by = {};
      const sets = {}; for (const o of g.scene.children) if (o.visible) (sets[name(o)] || (sets[name(o)] = [])).push(o);
      I.reset(); const a0 = performance.now(); g.render(); wait(); const fullMs = performance.now() - a0;
      for (const k in sets) { for (const o of sets[k]) o.visible = false; I.reset(); const a = performance.now(); g.render(); wait(); const ms = performance.now() - a; for (const o of sets[k]) o.visible = true;
        by[k] = { calls: full.calls - I.render.calls, tris: full.tris - I.render.triangles, n: sets[k].length, ms: fullMs - ms }; }
      out.parts = Object.entries(by).sort((a, c) => c[1].ms - a[1].ms).slice(0, 16).map(([k, e]) => k + " x" + e.n + ": " + e.calls + " calls, " + Math.round(e.tris / 1000) + "k tris, " + Math.round(e.ms) + " ms");
      out.fullMs = Math.round(fullMs);
    }
    g.model.view = view;
    return out;
  }, { secs: SECS, parts: PARTS }).catch(e => ({ err: e.message }));
  rows.push(Object.assign({ id, quality, loadMs, reqs, mb: +(bytes / 1e6).toFixed(1) }, info, errs.length ? { errs: errs.slice(0, 5) } : {}));
  await ctx.close();
}
for (const r of rows) { const p = r.parts; delete r.parts; console.log(JSON.stringify(r)); if (p) console.log("  " + p.join("\n  ")); }
await b.close(); s.close();
