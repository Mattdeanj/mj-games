// node tests/home-screen.mjs
// Opened from the home screen, html and body must be in the flow and 100vh tall, which makes iOS give the page the whole screen
// (docs/rig-hero.md, "The strip at the bottom"). In a tab they stay pinned to the frame. Both ways up and after turning, the camp
// and the 3D view reach the bottom and nothing scrolls. Chrome does not have the iOS fault, so this holds the rule, not the cure.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const mode of ["browser", "standalone", "fullscreen"]) {
    const app = mode !== "browser", ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" }), page = await ctx.newPage(), errs = [];
    page.on("pageerror", e => errs.push(String(e)));
    // Chrome cannot be told it is an installed app, so the sheet is served with this mode's own query read as true
    await page.route("**/css/app.css*", async r => { const a = await r.fetch(), t = await a.text(), q = "(display-mode: " + mode + ")"; if (app) assert.ok(t.includes(q), "the sheet has a rule for " + mode); await r.fulfill({ response: a, body: t.replaceAll(q, "all") }); });
    await page.goto(s.url + "?hook=1"); await page.waitForSelector(".spot");
    for (const [width, height] of [[393, 852], [852, 393], [393, 852]]) {
      await page.setViewportSize({ width, height }); await page.waitForFunction(h => innerHeight === h && document.querySelector("#menu").clientHeight === h, height); await page.waitForTimeout(500);
      const r = await page.evaluate(() => {
        scrollTo(0, 500); const at = scrollY; scrollTo(0, 0); const b = q => Math.round(document.querySelector(q).getBoundingClientRect().bottom), c = q => getComputedStyle(document.querySelector(q)).position;
        return { at, html: c("html"), body: c("body"), tall: [b("html"), b("body"), b("#menu"), b("#view")], keys: Math.max(...[...document.querySelectorAll("#menu button")].map(k => k.getBoundingClientRect().bottom)) };
      }), say = mode + " " + width + "x" + height;
      assert.deepEqual([r.html, r.body], app ? ["static", "static"] : ["fixed", "absolute"], say); assert.deepEqual(r.tall, [height, height, height, height], say + ": all reach the bottom"); assert.equal(r.at, 0, say + ": nothing scrolls"); assert.ok(r.keys <= height, say + ": every key on the screen");
    }
    assert.deepEqual(errs, []); await ctx.close(); console.log(mode + ": ok");
  }
  console.log("Home screen check passed.");
} finally { await browser.close(); s.close(); }
