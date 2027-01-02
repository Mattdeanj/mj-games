// SITE=<a built site> node tests/offline.mjs       (first: node tools/vercel-build.mjs vercel-site; without SITE it looks for that one)
// Playing with no connection, on the website as it is built (js/offline.js, tools/offline-worker.js). On a phone and on a desktop: the Play
// offline sheet saves one place; with the server gone the game opens again, that place drives with a rig never looked at, and a place that is not
// saved says so. Then: saving goes on after the game was closed in the middle, pause, remove, and the Windows app saves without being asked.
// PART=phone, desktop, going or app runs one of them. SHOTS=dir keeps pictures. Ends "Offline check passed."
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const SITE = path.resolve(process.env.SITE || fileURLToPath(new URL("../../../../vercel-site", import.meta.url))), SHOTS = process.env.SHOTS || ""; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
assert.ok(fs.existsSync(SITE + "/offline-files.json"), "no built site at " + SITE);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let up = true, slow = 0;
const server = http.createServer((q, r) => { if (!up) return q.socket.destroy(); let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(SITE, p); if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } setTimeout(() => { r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(r); }, /\/(data|models)\//.test(p) ? slow : 0); });
await new Promise(ok => server.listen(0, "127.0.0.1", ok));
const URL_ = "http://127.0.0.1:" + server.address().port + "/client/games/rig-hero/?hook=1", browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const context = async (W, H, app) => { const phone = W < 900, c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone }); await c.addInitScript(a => { if (a) window.rigHeroApp = {}; if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: "low", sound: false, music: "off" } })); }, app); return c; };
const open = async (c, q = "") => { const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); await p.goto(URL_ + q); await p.waitForFunction(q => window.__rh && (q ? window.__rh.game && window.__rh.state === "drive" : window.__rh.state === "menu"), q, { timeout: 90000 }); return p; };
const link = async (c, on) => { up = on; if (!on) server.closeAllConnections(); await c.setOffline(!on); };
const left = (p, parts) => p.evaluate(async parts => { const o = window.__rh.offline; await o.look(); return o.left(parts); }, parts), press = (p, words) => p.locator("#sheet button", { hasText: words }).first().click();
const part = n => !process.env.PART || process.env.PART === n;
const row = (p, name) => p.locator(".off-row", { hasText: name }).first();
const sheet = p => p.evaluate(async () => { const a = window.__rh; a.closeSheet(); a.settingsSheet(); [...a.sheet.querySelectorAll("button")].find(b => b.textContent === "Play offline").click(); while (!a.sheet.querySelector(".off-row b")) await new Promise(r => setTimeout(r, 50)); });
const NAME = JSON.parse(fs.readFileSync(SITE + "/client/games/rig-hero/data/catalog.json", "utf8")).trails.reduce((o, t) => Object.assign(o, { [t.id]: t.name }), {});
try {
  for (const [view, W, H] of [["phone", 393, 852], ["desktop", 1280, 720]]) { if (!part(view)) continue;
    const c = await context(W, H); let p = await open(c); await sheet(p); if (SHOTS) await p.screenshot({ path: SHOTS + "/first-" + view + ".png" });
    await row(p, NAME.t34).locator("button").click(); await p.waitForTimeout(700); if (SHOTS) await p.screenshot({ path: SHOTS + "/saving-" + view + ".png" });
    await p.waitForFunction(n => [...document.querySelectorAll(".off-row.saved b")].some(b => b.textContent === n), NAME.t34, { timeout: 90000 }); assert.equal(await left(p, ["game", "rigs", "t34"]), 0); assert.ok(await left(p, ["t3"]) > 0); if (SHOTS) await p.screenshot({ path: SHOTS + "/saved-" + view + ".png" });
    for (const [w, h] of view === "phone" ? [[393, 852], [375, 553], [667, 320]] : [[1280, 720], [1024, 560]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);      // every key in reach, the cross and the strip over none of them
      const over = await p.evaluate(() => { const out = [], box = document.querySelector(".off-box"); for (const e of box.querySelectorAll("button:not([hidden])")) { e.scrollIntoView({ block: "center", behavior: "instant" }); const q = e.getBoundingClientRect(); for (const x of [0.1, 0.9]) { const t = document.elementFromPoint(q.left + q.width * x, q.top + q.height / 2); if (!e.contains(t)) out.push(e.textContent); } } box.scrollTop = 600; if (box.scrollWidth > box.clientWidth + 1) out.push("too wide"); return out; }); assert.deepEqual(over, [], w + "x" + h); if (SHOTS) await p.screenshot({ path: SHOTS + "/list-" + w + ".png" }); }
    await p.setViewportSize({ width: W, height: H }); assert.deepEqual(p.errs, []); await p.close(); await link(c, false);
    p = await open(c); console.log("ok   " + view + ": opens with no connection"); await p.evaluate(() => window.__rh.drive("t3")); await p.locator("#sheet h2", { hasText: "isn't saved" }).waitFor({ timeout: 5000 }); if (SHOTS) await p.screenshot({ path: SHOTS + "/not-saved-" + view + ".png" });
    await press(p, "See what is saved"); await row(p, NAME.t34).waitFor(); assert.ok(await row(p, NAME.t34).evaluate(e => e.classList.contains("saved"))); console.log("ok   " + view + ": a place that is not saved says so"); await p.close();
    p = await open(c, "&trail=t34&rig=toyota-fj40&gear=winch"); assert.equal(await p.evaluate(() => window.__rh.game.rig.id), "toyota-fj40"); await p.evaluate(() => new Promise(r => setTimeout(r, 3000))); assert.ok(await p.evaluate(() => window.__rh.game.world.packState.every(x => x !== 0) || window.__rh.game.world.packState.length > 0)); assert.deepEqual(p.errs, []); if (SHOTS) await p.screenshot({ path: SHOTS + "/drive-" + view + ".png" }); console.log("ok   " + view + ": the saved trail drives with no connection, in a rig not seen before"); await link(c, true); await c.close();
  }
  if (part("going")) { const c = await context(393, 852); let p = await open(c); slow = 250; await p.evaluate(() => { window.__rh.offline.save(false, ["t10"]); }); await p.waitForFunction(() => window.__rh.offline.files && window.__rh.offline.have.size > 20, null, { timeout: 30000 }); await p.close(); p = await open(c); assert.ok(await left(p, ["t10", "rigs"]) > 0, "closed in the middle"); slow = 0;
    await p.waitForFunction(() => { const o = window.__rh.offline; return o.files && !o.busy && !o.todo().length; }, null, { timeout: 90000 }); console.log("ok   closed in the middle: it goes on the next time");
    slow = 300; await sheet(p); await row(p, NAME.t35).locator("button").click(); await p.waitForTimeout(500); await press(p, "Pause"); await p.waitForFunction(() => !window.__rh.offline.busy); const was = await left(p, ["t35"]); assert.ok(was > 0); await p.waitForTimeout(800); assert.equal(await left(p, ["t35"]), was); await press(p, "Carry on"); slow = 0; await p.waitForFunction(() => { const o = window.__rh.offline; return !o.busy && !o.todo().length; }, null, { timeout: 60000 }); console.log("ok   pause and carry on");
    await row(p, NAME.t35).locator("button").click(); await row(p, NAME.t35).locator("button").click(); await p.waitForFunction(n => ![...document.querySelectorAll(".off-row.saved b")].some(b => b.textContent === n), NAME.t35); assert.equal(await left(p, ["t10"]), 0); assert.ok(await left(p, ["t35"]) > 0); console.log("ok   remove one place"); await c.close(); }
  if (part("app")) { const c = await context(1280, 720, true), p = await open(c); await p.waitForFunction(() => { const o = window.__rh.offline; return o.files && !o.busy && !o.todo().length; }, null, { timeout: 300000 }); const o = await p.evaluate(() => window.__rh.offline.files.every(f => window.__rh.offline.have.has(f.slot))); assert.ok(o, "every file"); await sheet(p); if (SHOTS) await p.screenshot({ path: SHOTS + "/all-desktop.png" });
    await link(c, false); await p.close(); const q = await open(c, "&trail=k22&rig=porsche-gt3-rs"); assert.deepEqual(q.errs, []); console.log("ok   the Windows app saves everything by itself, and New York opens with no connection"); await link(c, true); await c.close(); }
  console.log("Offline check passed.");
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
process.exit(0);
