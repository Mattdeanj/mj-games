// node tests/weak-connection.mjs : a phone with a shaky connection. Every file the game needs is dropped once, or never answered once; the game asks
// again and the drive starts. With no connection at all it says so and keeps a Try again key; ground that is lost while driving comes when the
// connection does. Ends "Weak connection check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve(), SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), NEED = /\/data\/|\/models\//;
const open = async (trail, rule, W = 393, H = 852) => { const c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 900, hasTouch: W < 900 }), page = await c.newPage(); page.hit = new Set(); page.rule = rule;
  await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: "low" } })));
  await page.route("**/*", r => { const u = r.request().url().split("?")[0], what = NEED.test(u) ? page.rule(u, page.hit.has(u)) : ""; if (NEED.test(u)) page.hit.add(u); return what === "drop" ? r.abort("connectionreset") : what === "hang" ? undefined : what === "busy" ? r.fulfill({ status: 503, body: "" }) : r.continue(); });
  await page.goto(s.url + "?hook=1" + (trail ? "&trail=" + trail : "")); return page; };
const drives = (page, ms) => page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.state === "drive", null, { timeout: ms }).then(() => true, () => false);
await Promise.all([
  (async () => { const p = await open("t34", (u, again) => again ? "" : "drop"); assert.ok(await drives(p, 60000), "everything dropped once: it drives"); assert.ok(p.hit.size > 8, p.hit.size + " files"); console.log("ok   dropped once (" + p.hit.size + " files)"); await p.context().close(); })(),
  (async () => { const p = await open("p3", (u, again) => again ? "" : "busy"); assert.ok(await drives(p, 60000), "a busy server: it drives"); console.log("ok   a busy server"); await p.context().close(); })(),
  (async () => { const p = await open("t34", (u, again) => !again && /meta\.json|near/.test(u) ? "hang" : ""); await p.waitForFunction(() => /asking again/.test(document.getElementById("load-text").textContent), null, { timeout: 40000 }); assert.ok(await drives(p, 90000), "files that never answer: it drives"); console.log("ok   never answered"); await p.context().close(); })(),
]);
for (const [view, W, H] of [["phone", 393, 852], ["desktop", 1280, 720]]) {
  const p = await open("", () => "", W, H); await p.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 }); await p.evaluate(() => { if (window.RH_OPENING) RH_OPENING.end(); window.__rh.goTo("race"); });
  p.rule = u => /\/data\/k5\//.test(u) ? "drop" : ""; await p.evaluate(() => { window.__rh.mode = "race"; window.__rh.drive("k5"); }); const key = p.locator("#sheet button", { hasText: "Try again" }); await key.waitFor({ timeout: 30000 });
  const text = await p.evaluate(() => window.__rh.sheet.innerText); assert.match(text, /The connection dropped/, view + ": " + text); assert.ok(!/fetch|Error/.test(text), view + ": in plain words"); if (SHOTS) await p.screenshot({ path: SHOTS + "/lost-" + view + ".png" });
  p.rule = () => ""; await key.click(); assert.ok(await drives(p, 90000), view + ": Try again drives"); assert.ok(await p.evaluate(() => !!window.__rh.game.raceSetup && window.__rh.place === "race"), view + ": still the race that was asked for");
  console.log("ok   no connection, then Try again: " + view); await p.context().close();
}
// the signal goes while driving, and comes back
{ const p = await open("t10", () => ""); assert.ok(await drives(p, 90000)); const i = await p.evaluate(() => { const g = window.__rh.game; g.running = false; return g.world.packState.findIndex(q => !q); }); assert.ok(i > 0, "a trail with ground still to come");
  p.rule = () => "drop"; await p.evaluate(i => { window.__rh.game.world.loadPack(i).catch(() => {}); }, i); await p.waitForFunction(i => window.__rh.game.world.packState[i] === 0, i, { timeout: 40000 }); p.rule = () => ""; await p.evaluate(i => window.__rh.game.world.loadPack(i), i); assert.equal(await p.evaluate(i => window.__rh.game.world.packState[i], i), 2, "ground lost on the way comes later"); console.log("ok   lost while driving"); await p.context().close(); }
{ const p = await open("", u => /catalog/.test(u) ? "drop" : ""); const key = p.locator("button", { hasText: "Try again" }); await key.waitFor({ timeout: 30000 }); p.rule = () => ""; await key.click(); await p.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 }); console.log("ok   the trail list"); }
await browser.close(); s.close(); console.log("Weak connection check passed."); process.exit(0);
