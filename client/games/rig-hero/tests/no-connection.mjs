// node tests/no-connection.mjs      ("No connection check passed.")
// What the game says when something is missing. With no internet, Friends says so at once (it used to "wake the server" for a minute and a half);
// a link to a rig this copy does not have drives the saved one; and a load that breaks says so in plain words, with a way to try again.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (q, W = 393, H = 660) => { const c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 900, hasTouch: W < 900 }), p = await c.newPage(); await c.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", settings: { quality: "low", sound: false, music: "off" } })); }); await p.goto(s.url + "?hook=1&server=https://rooms.invalid" + q); await p.waitForFunction(() => window.__rh && (window.__rh.state === "menu" || window.__rh.game && window.__rh.game.running), null, { timeout: 90000 }); return { c, p }; };
try {
  for (const [view, W, H] of [["phone", 393, 660], ["desktop", 1280, 720]]) {
    const { c, p } = await open("", W, H); await c.setOffline(true); await p.evaluate(() => window.__rh.onlineSheet()); await p.waitForTimeout(700);
    assert.match(await p.locator(".server-line").textContent(), /no internet/i, view + ": the sheet says there is no connection");
    await p.locator('#sheet input[aria-label="Your name"]').fill("Sam"); await p.locator("#sheet button", { hasText: /^Host$/ }).click(); await p.waitForFunction(() => /connect to the internet/i.test(document.querySelector("#sheet .net-msg").textContent), null, { timeout: 2000 });
    const over = await p.evaluate(() => { const a = document.querySelector(".server-line").getBoundingClientRect(), b = document.querySelector("#sheet .net-msg").getBoundingClientRect(); return a.bottom - b.top; }); assert.ok(over <= 0.5, view + ": the two lines lie " + over + " px over each other");
    const fits = await p.evaluate(() => { const b = document.querySelector("#sheet"), r = [...b.querySelectorAll("p,button")].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1); return r.map(e => e.textContent); }); assert.deepEqual(fits, [], view + ": words out of their box");
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/friends-" + view + ".png" });
    await c.setOffline(false); await p.waitForFunction(() => !/no internet/i.test(document.querySelector(".server-line").textContent), null, { timeout: 3000 }); console.log("ok   " + view + ": no internet is said at once, and goes when there is some again"); await c.close();
  }
  { const { c, p } = await open("&trail=t34&rig=no-such-rig"); assert.equal(await p.evaluate(() => window.__rh.game && window.__rh.game.rig.id), "ford-bronco"); console.log("ok   a link to a rig that is not here drives the saved one"); await c.close(); }
  { const { c, p } = await open(""); await p.evaluate(() => { const a = window.__rh; a.drive("t34", "no-such-rig"); }); const h = p.locator("#sheet h2", { hasText: "didn't load" }); await h.waitFor({ timeout: 60000 });
    const t = await p.locator("#sheet").textContent(); assert.ok(!/undefined|reading|not a function/.test(t), "code words: " + t); assert.ok(await p.locator("#sheet button", { hasText: "Try again" }).isVisible()); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/broke.png" }); console.log("ok   a load that breaks says so in plain words"); await c.close(); }
  console.log("No connection check passed.");
} finally { await browser.close(); process.exit(process.exitCode || 0); }
