// When the game is closed by itself, and what it does about it (js/black-box.js): node tests/black-box.mjs   ("Black box check passed.")
// The page is killed the way a phone does it, without a word: its note of where it was is left as it stood.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true }), errs = [];
await ctx.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { look: 2, quality: "low", sound: false } })); });
const open = async q => { const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.goto(s.url + "?hook=1" + q); return p; };
const driving = p => p.waitForFunction(() => { const A = window.__rh, g = A && A.game; return g && g.running && !A._loading; }, null, { timeout: 120000 }), home = p => p.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 });
const sheet = p => p.evaluate(() => document.getElementById("sheet").hidden ? "" : document.getElementById("sheet").innerText), store = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), k);
const press = (p, t) => p.evaluate(t => [...document.querySelectorAll("#sheet button")].find(b => b.textContent === t).click(), t);
// killed: what was stored when it happened is what the next opening finds
const kill = async p => { const was = await p.evaluate(() => ({ ...localStorage })); await p.close(); const q = await ctx.newPage(); await q.route("**/blank", r => r.fulfill({ contentType: "text/html", body: "" })); await q.goto(s.url + "blank"); await q.evaluate(w => { localStorage.clear(); for (const k in w) localStorage.setItem(k, w[k]); }, was); await q.close(); };
// --- a drive, closed in the middle
let p = await open("&trail=k5"); await driving(p);
const was = await p.evaluate(() => { const A = window.__rh, g = A.game; g._spawn(600); g.clock = 77; g.resets = 3; for (let i = 0; i < 30; i++) g.tick(1 / 60); A._note(); return { s: g.s, rig: g.rig.id }; });
assert.equal((await store(p, "rig-hero-here")).doing, "driving"); await kill(p);
p = await open(""); await home(p); let t = await sheet(p); assert(/cut short/i.test(t) && /carry on/i.test(t), "says so: " + t); assert(!/Low graphics/i.test(t)); assert(await p.evaluate(() => window.__rh.light), "a phone runs lighter"); assert.match(await p.evaluate(() => document.querySelector(".home-drive").innerText), /carry on where you were/i);
await p.screenshot({ path: "/tmp/box-sheet.png" });
await press(p, "Carry on"); await driving(p); const now = await p.evaluate(() => { const g = window.__rh.game; return { s: g.s, rig: g.rig.id, clock: g.clock, resets: g.resets, paused: !!g.paused, trail: g.trailId }; });
assert(Math.abs(now.s - was.s) < 12 && now.clock >= 77 && now.clock < 95 && now.resets === 3 && now.rig === was.rig && now.trail === "k5" && !now.paused, JSON.stringify([was, now])); console.log("  carried on at", now.s.toFixed(0), "m");
// --- the chip lets go of the picture, and gives it back
await p.evaluate(() => { window.__g = window.__rh.game; window.__x = window.__rh.renderer.getContext().getExtension("WEBGL_lose_context"); window.__x.loseContext(); }); await p.waitForFunction(() => window.__rh.game.stopped, null, { timeout: 20000 }); assert.match(await p.evaluate(() => document.getElementById("loading").innerText), /bringing the picture back/i);
await p.evaluate(() => window.__x.restoreContext()); await p.waitForFunction(() => window.__rh.game && window.__rh.game !== window.__g && !window.__rh._loading, null, { timeout: 120000 }); await p.waitForTimeout(500);
const again = await p.evaluate(() => { const A = window.__rh, g = A.game; g.togglePause(); return { s: g.s, lost: A.renderer.getContext().isContextLost(), stopped: !!g.stopped }; }); assert(Math.abs(again.s - now.s) < 40 && !again.lost && !again.stopped, JSON.stringify(again)); await p.waitForTimeout(1500); await p.screenshot({ path: "/tmp/box-again.png" });
// --- the same where the drive cannot be built again (a race, a derby): it goes on as it is, and does not stay behind "One moment"
await p.evaluate(() => { const g = window.__rh.game; if (!g.paused) g.togglePause(); g.togglePause(); Object.defineProperty(g, "canRedraw", { get: () => false, configurable: true }); window.__x.loseContext(); }); await p.waitForFunction(() => window.__rh.game.stopped, null, { timeout: 20000 }); await p.evaluate(() => window.__x.restoreContext());
await p.waitForFunction(() => !window.__rh.game.stopped && document.getElementById("loading").hidden, null, { timeout: 20000 }); await p.evaluate(() => { const g = window.__rh.game; delete g.canRedraw; if (g.paused) g.togglePause(); });
// --- a drive that fails at every picture does not stand frozen
errs.length = 0; await p.evaluate(() => { window.__rh._note(); window.__rh.game.tick = () => { throw new Error("made to fail"); }; }); await p.waitForFunction(() => /got stuck/i.test(document.getElementById("sheet").innerText), null, { timeout: 60000 }); assert(errs.every(e => /made to fail/.test(e))); errs.length = 0;
await press(p, "Carry on"); await driving(p); assert(Math.abs(await p.evaluate(() => window.__rh.game.s) - now.s) < 60);
// --- a second time in a day: Low is offered (it is on Medium here), and Settings has it written down
await p.evaluate(() => { const A = window.__rh; A.settings.quality = "medium"; A.persist(); A._note(); }); await kill(p); p = await open(""); await home(p); t = await sheet(p); assert(/Carry on with Low graphics/i.test(t), t); await press(p, "Not now");
await p.evaluate(() => window.__rh.settingsSheet()); t = await sheet(p); assert(/Closed by itself/i.test(t) && /driving .*Monaco/i.test(t), "in Settings"); await press(p, "Forget"); assert(!/Closed by itself/i.test(await sheet(p))); await p.evaluate(() => window.__rh.closeSheet());
// --- left the ordinary way: no crash; the drive is still there to carry on, and quitting it ends that
await p.evaluate(() => { document.querySelector(".home-drive").click(); }); await driving(p); await p.evaluate(() => window.__rh._note()); await p.reload(); await p.waitForTimeout(300); await home(p); assert.equal(await sheet(p), "", "a reload is no crash"); assert.equal(await p.evaluate(() => window.__rh.light), false);
assert.match(await p.evaluate(() => document.querySelector(".home-drive").innerText), /carry on where you were/i); await p.evaluate(() => document.querySelector(".home-drive").click()); await driving(p); await p.evaluate(() => window.__rh.quit()); assert.equal(await store(p, "rig-hero-drive"), null); assert(await p.evaluate(() => window.__rh.canvas.width) <= 1, "the drive's sheet is given back");
// --- the chip lets go of the picture in the menus: a trail waits for it, and says so if it does not come back
await p.evaluate(() => { const A = window.__rh; window.__x = A.renderer.getContext().getExtension("WEBGL_lose_context"); window.__x.loseContext(); }); await p.waitForTimeout(300); await p.evaluate(() => { window.__rh.drive("k5", "jeep-wrangler-jl"); }); await p.waitForFunction(() => /No 3D picture/i.test(document.getElementById("sheet").innerText), null, { timeout: 20000 }); await p.screenshot({ path: "/tmp/box-no3d.png" });
await press(p, "Not now"); await p.evaluate(() => { window.__rh.drive("k5", "jeep-wrangler-jl"); setTimeout(() => window.__x.restoreContext(), 500); }); await driving(p); assert.equal(await sheet(p), ""); await p.evaluate(() => window.__rh.quit());
// --- a second tab is not a crash
const two = await open(""); await home(two); assert.equal(await sheet(two), ""); assert.equal((await store(two, "rig-hero-closed") || []).length, 0);
// --- a browser that draws without the graphics chip says how to turn it on (this one does; a check is not told, so it is made to look like a person's)
const soft = await ctx.newPage(); await soft.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false })); await soft.goto(s.url + "?hook=1"); await home(soft); assert.match(await sheet(soft), /acceleration is off/i); await soft.screenshot({ path: "/tmp/box-soft.png" }); await press(soft, "OK"); assert.equal(await sheet(soft), "");
assert.deepEqual(errs, []); await b.close(); s.close(); console.log("Black box check passed."); process.exit(0);
