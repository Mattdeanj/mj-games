// Every setting in the pause menu acts on the drive it is changed in: node tests/settings-live.mjs   ("Settings check passed.")
// (Graphics, time of day and weather are looked at in full in tests/same-spot.mjs.)
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push(e.message));
await page.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { look: 2, quality: "low" } })); });
await page.goto(s.url + "?trail=k5&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running && !window.__rh._loading, null, { timeout: 100000 });
// every row that is there, with each of its keys pressed: the setting must be kept and the key lit
const seen = await page.evaluate(() => { const A = window.__rh, g = A.game; window.__first = g; g.togglePause(); return [...document.querySelectorAll("#sheet [data-set]")].map(r => r.dataset.set); });
for (const k of ["kid", "aids", "launch", "units", "quality", "time", "night", "weather", "touchSteer", "brakeLine", "brakeHelp", "coDriver", "score", "damage", "tips", "news", "sound", "ambience", "music"]) assert(seen.includes(k), "row " + k);
const press = (k, i) => page.evaluate(([k, i]) => { const A = window.__rh; if (!A.game.paused) A.game.togglePause(); const x = document.querySelector('#sheet [data-set="' + k + '"]').querySelectorAll("button")[i]; x.click(); return x.getAttribute("aria-pressed"); }, [k, i]);
// what the drive itself shows, a moment after driving on
const after = async (k, i, src) => { assert.equal(await press(k, i), "true", k + " key lit"); await page.evaluate(() => window.__rh.game.togglePause()); await page.waitForTimeout(700); return page.evaluate(src); };
const both = async (k, i, j, src) => { const x = await after(k, i, src), y = await after(k, j, src); assert.notDeepEqual(x, y, k + " changes the drive: " + JSON.stringify([x, y])); console.log("  " + k, JSON.stringify(x), "->", JSON.stringify(y)); };
await both("units", 0, 1, () => window.__rh.game.hud.unit.textContent);
await both("aids", 0, 2, () => window.__rh.game.veh.aidMode);
await both("launch", 0, 1, () => window.__rh.game.veh.launchOn);
await both("damage", 0, 1, () => !!window.__rh.game.veh.harm);
await both("night", 1, 0, () => window.__rh.game.night.on);
await both("time", 3, 2, () => window.__rh.game.sky.sunDir.y.toFixed(3));
await both("weather", 2, 0, () => window.__rh.game.fall ? window.__rh.game.fall.kind : "");
await both("brakeLine", 0, 1, () => Number.isFinite(window.__rh.game.markers.guide.readS));
await both("kid", 1, 0, () => !!window.__rh.game.kid);
await both("touchSteer", 0, 2, () => window.__rh.input.feel);
await both("sound", 0, 1, () => window.__rh.sound.on);
await both("tips", 0, 1, () => { const h = window.__rh.game.hud, say = h.say; let n = 0; h.say = () => n++; h.tip("x"); h.say = say; return n; });
await both("news", 0, 1, () => { const h = window.__rh.game.hud, say = h.say; let n = 0; h.say = () => n++; h.news("x"); h.say = say; return n; });
// the rest are read from the settings each time they are used: brake help, co-driver, trail score, nature sounds, vibration
for (const [k, i, v] of [["brakeHelp", 1, true], ["coDriver", 2, "off"], ["score", 1, true], ["ambience", 2, "off"], ["music", 1, "quiet"]]) assert.equal(await after(k, i, "window.__rh.game.settings." + k), v, k);
assert(await page.evaluate(() => window.__rh.game === window.__first), "still the same drive");
// graphics: another drive in the same place, and the settings above still hold in it
await press("quality", 1); await page.waitForFunction(() => window.__rh.game && window.__rh.game !== window.__first && window.__rh.game.running && !window.__rh._loading, null, { timeout: 100000 });
assert.deepEqual(await page.evaluate(() => { const g = window.__rh.game; return [g.drawn, g.paused, g.hud.unit.textContent, g.veh.aidMode, g.veh.launchOn, !!g.harm && g.harm.on !== false]; }), ["medium", true, "km/h", 2, false, true], "after Graphics");
assert.deepEqual(errs, []); await b.close(); s.close && s.close(); console.log("Settings check passed."); process.exit(0);
