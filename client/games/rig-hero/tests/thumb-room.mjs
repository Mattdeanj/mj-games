// node tests/thumb-room.mjs : how much room does a thumb have on the smallest keys of the driving screen? Taps a grid of points round Menu,
// Full screen and the two folding arrows on small phones, and sees which key each point lands on. Every one must take at least 30 by 40,
// and none may take a point that is inside another key's own box. Ends "Thumb room check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const [q, W, H] of [["?trail=t10&rig=jeep-wrangler-jl", 375, 667], ["?trail=t10&rig=jeep-wrangler-jl&gear=winch,nitrous,traction-boards,shovel&convoy=ford-bronco", 393, 660], ["?trail=k5&mode=race&rig=porsche-gt3-rs&gear=nitrous", 375, 667], ["?trail=t10&rig=jeep-wrangler-jl&gear=winch,nitrous", 852, 393]]) {
    const c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true }), p = await c.newPage(); await p.goto(s.url + q + "&hook=1");
    await p.waitForFunction(() => window.__rh?.game?.hud && window.__rh.game.busy <= 0, null, { timeout: 120000 });
    const r = await p.evaluate(() => { const g = window.__rh.game; g.running = false; const all = [...document.querySelectorAll("button, input")].filter(b => b.offsetParent && b.getBoundingClientRect().width), out = [];
      for (const k of [".pause", ".fullk", ".acts-fold", ".d-hide"]) { const b = document.querySelector(k); if (!b || !b.offsetParent) continue; const R = b.getBoundingClientRect(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const took = new Set();
        for (let x = Math.max(0, R.left - 24); x < Math.min(innerWidth, R.right + 24); x++) for (let y = Math.max(0, R.top - 24); y < Math.min(innerHeight, R.bottom + 24); y++) { const t = document.elementFromPoint(x, y); if (!t || t.closest("button") !== b) continue;
          if (Math.abs(y - (R.top + R.bottom) / 2) < 1) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); } if (Math.abs(x - (R.left + R.right) / 2) < 1) { y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
          for (const o of all) { if (o === b || o.contains(b) || b.contains(o)) continue; const q = o.getBoundingClientRect(); if (x > q.left + 1 && x < q.right - 1 && y > q.top + 1 && y < q.bottom - 1) took.add((o.getAttribute("aria-label") || o.textContent).trim().slice(0, 20)); } }
        out.push({ k, box: Math.round(R.width) + "x" + Math.round(R.height), w: Math.round(x1 - x0), h: Math.round(y1 - y0), took: [...took] }); } return out; });
    for (const o of r) console.log(`${W}x${H} ${o.k}: ${o.box}, takes ${o.w}x${o.h}${o.took.length ? ", over " + o.took : ""}`);
    if (!process.env.LOOK) for (const o of r) { assert.ok(o.w >= 30 && o.h >= 40, `${W}x${H} ${o.k} takes only ${o.w}x${o.h}`); assert.deepEqual(o.took, [], o.k + " takes another key's place"); } assert.ok(r.length >= 3); await c.close();
  }
  console.log("Thumb room check passed.");
} finally { await browser.close(); s.close(); }
