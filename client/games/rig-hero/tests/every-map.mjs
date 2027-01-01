// node tests/every-map.mjs [trail,trail] [rig] : opens every map on a small phone, drives a moment at five places along it and reads the
// screen at each: nothing throws, the rig stands on something, and no label says undefined, NaN or the like, or is cut off in its button.
// Ends "Every map check passed."
import assert from "node:assert/strict";
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve();
const ALL = JSON.parse(fs.readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8")).trails.map(t => t.id).filter(id => fs.existsSync(new URL("../data/" + id, import.meta.url)));
const [list = "", rig = "jeep-wrangler-jl"] = process.argv.slice(2), jobs = list ? list.split(",") : ALL, bad = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
await Promise.all(Array.from({ length: 3 }, async () => { while (jobs.length) {
  const id = jobs.shift(), c = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true }), page = await c.newPage(), say = t => bad.push(id + ": " + t); let at = "loading";
  page.on("pageerror", e => say(at + ": " + e.message + " " + (e.stack || "").split("\n")[1])); page.on("console", m => { if (m.type() === "error" && !/GL Driver/.test(m.text())) say(at + ": " + m.text().slice(0, 200)); });
  try {
    await page.addInitScript(rig => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, settings: { quality: "low" } })), rig); await page.goto(s.url + "?trail=" + id + "&rig=" + rig + "&hook=1");
    await page.waitForFunction(() => { const g = window.__rh && window.__rh.game; return g && g.veh && g.model && g.s >= 0 && g.busy <= 0 && g.hud; }, null, { timeout: 150000 });
    const L = await page.evaluate(() => { const g = window.__rh.game; g.running = false; return g.world.length || g.world.meta.length; });
    for (const f of [0, 0.25, 0.5, 0.75, 0.97]) {
      at = Math.round(f * 100) + "%"; const r = await page.evaluate(async f => {
        const g = window.__rh.game, w = g.world, L = w.length || w.meta.length, out = []; if (f) { g._spawn(f * L); for (let i = 0; i < 80 && g.busy > 0; i++) await new Promise(r => setTimeout(r, 50)); }
        window.__rh.hooks = { input: () => ({ drive: 0.4, brake: 0, steer: 0, reverse: false, handbrake: false }) }; for (let i = 0; i < 200; i++) { g.tick(1 / 60); g._camera(1 / 60); if (i % 50 === 0) { g.render(); await new Promise(r => setTimeout(r, 30)); } } g.render();
        const p = g.veh.p; if (![...p].every(Number.isFinite)) out.push("the rig is nowhere"); else if (p[1] < w.height(p[0], p[2]) - 1) out.push("the rig is " + (w.height(p[0], p[2]) - p[1]).toFixed(1) + " m under the ground");
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = walk.nextNode());) if (n.parentElement.offsetParent && !/SCRIPT|STYLE/.test(n.parentElement.tagName) && /\bundefined\b|\bNaN\b|\[object|\bnull\b|Infinity/.test(n.data)) out.push("says \"" + n.data.trim().slice(0, 80) + "\"");
        for (const b of document.querySelectorAll("button")) if (b.offsetParent && b.scrollWidth > b.clientWidth + 2 && b.textContent.trim() && getComputedStyle(b).overflow !== "visible") out.push("cut off: " + b.textContent.trim().slice(0, 40));
        return out; }, f); for (const t of r) say(at + ": " + t);
    }
    console.log(id + " " + Math.round(L) + " m");
  } catch (e) { say(at + ": " + e.message.split("\n")[0]); }
  await c.close();
} }));
await browser.close(); s.close(); for (const b of new Set(bad)) console.log("  " + b); assert.equal(bad.length, 0, bad.length + " wrong"); console.log("Every map check passed.");
