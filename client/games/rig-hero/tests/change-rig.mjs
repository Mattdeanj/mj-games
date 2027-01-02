// node tests/change-rig.mjs : Change rig, in the pause menu, while you drive another rig than the one you chose last (a rally stage's car, or the drive a
// link or a reload opened). The Garage opens on the one under you; out again without a change keeps your usual one; picking your usual one puts you in it
// (it used to close the Garage and change nothing); and somebody you play as is not something you sit in. Ends "Change rig check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
import { RIGS } from "../js/rigs.js";
import { aboard, alive, called } from "../js/character.js";
for (const r of RIGS) assert.ok(alive(r) === /^as /.test(aboard(r)) && (r.beast && !/^the /.test(called(r)) ? r.name !== "Dragon" : true), r.id + ": " + aboard(r));
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), page = await (await browser.newContext({ viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true })).newPage(), errs = [];
page.on("pageerror", e => errs.push(e.message)); await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: "low" } })));
await page.goto(s.url + "?hook=1&trail=k4&rig=apache");
const on = id => page.waitForFunction(id => { const a = window.__rh, g = a && a.game; return g && g.rig.id === id && a.state === "drive" && g.busy <= 0 && g.veh.time > 0.1 && !g.paused && a.hudEl.hidden === false; }, id, { timeout: 60000 }).then(() => true, () => false);
const change = id => page.evaluate(async id => { const a = window.__rh, tap = (root, f) => [...root.querySelectorAll("button")].find(b => b.offsetWidth && f.test(b.textContent)).click(); a.game.togglePause(); tap(a.sheet, /^Change rig/); await new Promise(r => setTimeout(r, 200)); const shown = a.menu.querySelector(".lot-name").textContent; if (id) a.menu.querySelector(`.card-pick[data-id="${id}"]`).click(); tap(a.menu, /^Drive on/); return shown; }, id);
assert.ok(await on("apache"), "the drive opens"); assert.match(await change(null), /Apache/i, "the Garage shows the rig under you");
assert.ok(await on("apache")); assert.equal(await page.evaluate(() => window.__rh.save.rig), "jeep-wrangler-jl", "no change: your usual rig is still that");
await change("jeep-wrangler-jl"); assert.ok(await on("jeep-wrangler-jl"), "your usual rig picked, and you are in it");
await change("kestrel"); assert.ok(await on("kestrel")); assert.match(await page.evaluate(() => window.__rh.hudEl.textContent), /Now as /, "you play as somebody");
assert.deepEqual(errs, []); console.log("Change rig check passed."); await browser.close(); process.exit();
