// node tests/shot.mjs out.png "?trail=t34&hook=1" [width] [height] [seconds of autopilot] [mobile]
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const [out = "/tmp/w/shot.png", q = "", W = "1280", H = "720", secs = "0", mobile = ""] = process.argv.slice(2);
const s = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1, isMobile: !!mobile, hasTouch: !!mobile });
const page = await ctx.newPage();
const errs = [];
page.on("console", m => { if (m.type() === "error" || m.type() === "warning") errs.push(m.type() + ": " + m.text()); });
page.on("pageerror", e => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
if (process.env.PRE) await page.addInitScript("window.__pre = async function(g){" + process.env.PRE + "}");
if (process.env.QUALITY) await page.addInitScript(v => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: v[1], gear: [], gearMine: 1, settings: { quality: v[0], look: 2, sound: false } })), [process.env.QUALITY, process.env.RIG || "jeep-wrangler-jl"]);      // (high needs &high=1 as well)
await page.goto(s.url + q);
if (q.includes("trail=")) {
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 }).catch(e => errs.push("never started: " + e.message));
  const info = await page.evaluate(async (secs) => {
    const g = window.__rh.game; if (!g) return null;
    g.running = false;                      // stop the draw loop; step by hand
    const mod = await import("./tests/autopilot-browser.js").catch(() => null);
    const t0 = performance.now(); let n = 0;
    if (secs > 0 && mod) { const ap = mod.makeAutopilot(g); window.__rh.hooks = { input: (gm, dt) => ap(dt) }; for (let t = 0; t < secs; t += 1 / 30) { g.tick(1 / 30); n++; if (n % 30 === 0) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); } }
    if (window.__pre) await window.__pre(g);
    for (let i = 0; i < 30; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q);
    const t1 = performance.now(); g.render(); g.render(); const t2 = performance.now();
    return { s: g.s, speed: g.veh.fwdSpeed, damage: g.veh.damage, tickMs: (t1 - t0) / Math.max(n, 1), renderMs: (t2 - t1) / 2, tris: g.renderer.info.render.triangles, calls: g.renderer.info.render.calls, tiles: g.view.active.size, p: Array.from(g.veh.p) };
  }, +secs);
  console.log(JSON.stringify(info));
} else await page.waitForTimeout(1500);
await page.screenshot({ path: out });
console.log(errs.slice(0, 12).join("\n") || "no console errors");
await b.close(); s.close();
