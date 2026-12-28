// node tests/split-perf.mjs [trail] [WxH]      what split screen costs a frame, against one driver on the same screen.
// As in perf.mjs, the drawing here is done in software: what carries over to a real machine is draw calls, triangles, the
// pixels filled and the script time, not the drawing time. A split frame is both halves together.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, [trail = "t17", size = "1440x760"] = process.argv.slice(2), [W, H] = size.split("x").map(Number);
const web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-precise-memory-info"] });
const GO = () => {      // the same drive for each: gas on, straight down the trail, 90 frames counted with 6 of them drawn
  const wins = [window, ...[...document.querySelectorAll(".split iframe")].map(f => f.contentWindow)], g = wins.map(w => w.__rh && w.__rh.game).filter(Boolean), out = { tick: [], calls: [], tris: [], px: 0 };
  for (const x of g) { x.running = false; x.renderer.info.autoReset = false; x.app.hooks = { input: () => ({ drive: 0.25, brake: 0, steer: 0, reverse: false, handbrake: false }) }; }
  for (const x of g) { for (let i = 0; i < 40; i++) x.view.update(x.veh.p[0], x.veh.p[2], 8, x.q); x.render(); }
  for (let i = 0; i < 90; i++) {
    let t = performance.now(); for (const x of g) { x.tick(1 / 60); if (x.net) x._net(1 / 60); } t = performance.now() - t; out.tick.push(t);
    if (i % 15 === 14) { let c = 0, n = 0; for (const x of g) { const I = x.renderer.info; I.reset(); x.render(); c += I.render.calls; n += I.render.triangles; } out.calls.push(c); out.tris.push(n); }
  }
  for (const x of g) { const c = x.renderer.domElement; out.px += c.width * c.height; }
  const mid = a => a.sort((p, q) => p - q)[a.length >> 1], hi = a => a[Math.floor(a.length * 0.95)];
  return { games: g.length, "script ms": +mid(out.tick).toFixed(2), "script ms, 95%": +hi(out.tick).toFixed(2), "draw calls": mid(out.calls), "k triangles": Math.round(mid(out.tris) / 1000), "M pixels": +(out.px / 1e6).toFixed(2), "heap MB": Math.round(performance.memory.usedJSHeapSize / 1e6) };
};
async function open(q, split) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25 }), page = await ctx.newPage(); page.on("pageerror", e => console.log("page error " + e.message));
  await page.addInitScript(([q]) => { if (window.parent === window) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, split: { layout: "side", quality: q }, settings: { quality: q, sound: false } })); }, [q]);
  await page.goto(web.url + "?hook=1" + (split ? "" : "&trail=" + trail)); await page.waitForFunction(() => window.__rh);
  if (split) { await page.waitForSelector("#menu .tile"); await page.evaluate(t => { __rh.splitScreen(); __rh.drive(t); }, trail); await page.waitForFunction(() => { const f = [...document.querySelectorAll(".split iframe")]; return f.length === 2 && f.every(x => x.contentWindow.__rh && x.contentWindow.__rh.seat && x.contentWindow.document.querySelector("#menu .rig-grid")); }, null, { timeout: 60000 }); await page.evaluate(() => { for (const f of document.querySelectorAll(".split iframe")) f.contentWindow.__rh.seatReady(); }); }
  await page.waitForFunction(() => { const f = [...document.querySelectorAll(".split iframe")], a = f.length ? f.map(x => x.contentWindow) : [window]; return a.every(w => w.__rh && w.__rh.game && w.__rh.game.running); }, null, { timeout: 200000 });
  const r = await page.evaluate(GO); if (process.env.SHOT && split) { await page.evaluate(() => { for (const f of document.querySelectorAll(".split iframe")) { const g = f.contentWindow.__rh.game; g.render(); } }); await page.screenshot({ path: process.env.SHOT + "-" + q + ".png" }); }
  await ctx.close(); return r;
}
const only = process.env.Q ? [process.env.Q] : ["medium"];
for (const q of only) { console.log(trail, size, q, "one driver ", JSON.stringify(await open(q, false))); console.log(trail, size, q, "split screen", JSON.stringify(await open(q, true))); }
await b.close(); web.close();
