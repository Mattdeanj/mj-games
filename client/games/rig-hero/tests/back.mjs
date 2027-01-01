// node tests/back.mjs
// Back, from every menu, by every way there is: the key on the screen, B on a controller, Esc, and the phone's own back. Each goes one
// step the same way, and the phone's own never leaves the game before the home screen. Prints "Back check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const PAD = () => {
  const p = { id: "Xbox Wireless Controller", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; let on = false;
  navigator.getGamepads = () => on ? [p] : []; window.pressB = async () => { on = true; const two = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await two(); p.buttons[1] = { pressed: true, value: 1 }; await two(); p.buttons[1] = { pressed: false, value: 0 }; await two(); };
};
// Each way back has a window of its own, and the drive another, side by side.
const NAMES = ["the key on the screen", "B on a controller", "Esc", "the phone's back"];
await Promise.all([...NAMES, "drive"].map(async part => {
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => { if (page.url() !== "about:blank") errs.push(e.message); });
await page.addInitScript(PAD); await page.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { quality: "low", sound: false, music: "off" } })); });
// the 3D pictures of the menus take seconds a frame without a graphics chip; this is about the keys (the trail map needs its own, LIVE below)
await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) && this.className === "rig-live" ? null : g.call(this, t, ...a); }; });
await page.goto("about:blank"); await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 }); await page.evaluate(() => { if (window.RH_OPENING) window.RH_OPENING.end(); });
const settled = () => page.waitForFunction(() => { const b = window.__rh.back; return !b.wait && b.level() === b.at; });
const where = () => page.evaluate(() => { const a = window.__rh, m = a.menu, h = e => e && e.querySelector("h2") ? e.querySelector("h2").textContent : ""; if (a._loading) return "loading"; if (a.game && m.hidden) return a.sheet.hidden ? "driving" : "sheet:" + h(a.sheet); return (m.classList.contains("camp") ? { crawl: "home", race: "racing", derby: "demolition" }[a.place] : m.classList.contains("shop") ? "garage " + (m.classList.contains("at-shop") ? "shop" : "lot") : m.classList.contains("trip") ? "trip " + m.dataset.step : h(m)) + (a.sheet.hidden ? "" : " + " + h(a.sheet)); });
const tap = async t => { const k = page.locator("#sheet:not([hidden]) button:visible, #menu button:visible").getByText(t, { exact: true }).first(); await k.scrollIntoViewIfNeeded(); await k.tap(); };
const key = () => page.evaluate(() => { const b = window.__rh.back, k = b.key(b.scope()); if (!k) return null; k.scrollIntoView({ block: "nearest" }); const r = k.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const WAYS = {
  "the key on the screen": async () => { const at = await key(); assert.ok(at, "a way back on the screen: " + await where()); await page.touchscreen.tap(...at); },
  "B on a controller": () => page.evaluate(() => window.pressB()),
  "Esc": () => page.keyboard.press("Escape"),
  "the phone's back": () => page.evaluate(() => history.back()),
};
const reach = async (want, say) => { await page.waitForFunction(() => !window.__rh._loading, null, { timeout: 180000 }); for (let i = 0; i < 60; i++) { if (await where() === want) { await settled(); return; } await page.waitForTimeout(50); } assert.equal(await where(), want, say); };
const home = async () => { await page.evaluate(() => { window.__rh.closeSheet(); window.__rh.place = "crawl"; window.__rh.home(); }); await reach("home", "home"); };
const list = v => page.evaluate(v => { window.__rh.save.tripList = v; }, v), tile = t => page.locator("#menu .tile, #sheet .tile").filter({ hasText: t }).first().tap();
const mods = () => tap("Mods and gear"), garage = async () => { await tile("Garage"); await reach("garage lot"); }, menu = async t => { await tap(t); await reach(t.toLowerCase()); };
// [name, how to get there, what each Back shows]
const PATHS = [
  ["settings", () => tile("Settings"), ["home"]],
  ["the Controller sheet", async () => { await tile("Settings"); await page.evaluate(() => window.__rh.padUI.sheet()); }, ["home + Settings", "home"]],
  ["friends", () => tile("Friends"), ["home"]],
  ["ways to play", () => tap("Ways to play"), ["home"]],
  ["the logbook", () => tile("Logbook"), ["home"]],
  ["the shop", async () => { await garage(); await mods(); }, ["garage lot", "home"]],
  ["trails by way of the garage", async () => { await list(true); await garage(); await tap("Continue to trails"); }, ["garage lot", "home"]],
  ["trails", async () => { await list(true); await tile("Trails"); }, ["home"]],
  ["a rival's shop", async () => { await menu("Racing"); await tile("Opponents"); await tap("Change rig and setup"); await mods(); }, ["garage lot", "Race", "racing", "home"]],
  ["the events", async () => { await menu("Racing"); await page.evaluate(() => { __rh.save.pitList = true; }); await tile("Tracks"); }, ["racing", "home"]],
  ["the rivals, from the events", async () => { await menu("Racing"); await page.evaluate(() => { __rh.save.pitList = true; }); await tile("Tracks"); await page.locator(".event-say .key").tap(); }, ["Pick your event", "racing", "home"]],
  ["the racing menu's garage", async () => { await menu("Racing"); await tile("Garage"); await reach("garage lot"); }, ["racing", "home"]],
  ["the arenas", async () => { await menu("Demolition"); await tile("Arena"); }, ["demolition", "home"]],
  ["your rig, from the fight card", async () => { await menu("Demolition"); await tile("Arena"); await reach("trip map"); await page.evaluate(() => document.querySelector(".bill-post").click()); await reach("trip land"); await tap("To the gate"); await reach("trip board"); await page.evaluate(() => document.querySelector(".bill-you").click()); await reach("garage lot"); }, ["trip board", "trip land", "trip map", "demolition", "home"]],
  ["your rig for the derby", async () => { await menu("Demolition"); await tile("Opponents"); await tap("Change your rig"); }, ["Demolition derby", "demolition", "home"]],
  ["the convoy rig", async () => { await garage(); await mods(); await page.selectOption(".convoy-pick select", { index: 2 }); await tap("Gear and mods"); }, ["garage shop", "garage lot", "home"]],
];
if (process.env.LIVE) PATHS.push(["a trail's board", async () => { await list(false); await tile("Trails"); await reach("trip map"); await page.locator('.trip-card[data-id="t34"]').tap(); await reach("trip land"); await tap("To the trailhead"); await reach("trip board"); }, ["trip land", "trip map", "home"]]);
if (part !== "drive") {
for (const [name, go, steps] of PATHS) { const way = part, press = WAYS[way];
  await home(); await go(); await settled();
  for (const want of steps) { await press(); await reach(want, name + ", by " + way); }
}
assert.deepEqual(errs, []); console.log(PATHS.length + " places in the menus, by " + part); return ctx.close();
}
// a thumb that slides a little on the key, and one that lands just beside it
for (const [x, y, dx, dy] of [[0, 0, 16, 10], [0, -24, 0, 0]]) {
  await home(); await garage(); const at = await key(), cdp = await ctx.newCDPSession(page), P = (a, b) => [{ x: at[0] + a, y: at[1] + b }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: P(x, y) }); if (dx) for (const k of [0.5, 1]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: P(x + dx * k, y + dy * k) }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await reach("home", "a rough tap " + [x, y, dx, dy]);
}
console.log("rough taps");
// back at once after a key, before the page has drawn anything: the way in is already there to go back over
await home(); assert.deepEqual(await page.evaluate(() => { const a = window.__rh, k = [...document.querySelectorAll("#menu .tile")].find(e => /Settings/.test(e.textContent)), was = a.back.at; k.click(); return [was, a.back.at]; }), [0, 1], "a step in is known in the tap itself"); await page.evaluate(() => history.back()); await reach("home", "a very quick back");
// called off while the server is being reached: nobody is taken into the room after all
await home(); assert.equal(await page.evaluate(async () => { const a = window.__rh; a.save.name = "Ann"; let go, shut = 0, made = 0; a._link = () => new Promise(r => { go = () => r({ peek: async () => ({}), create: async () => { made++; }, close() { shut++; } }); });
  a.onlineSheet(); if (!a._netMsg || !a._netMsg.isConnected) { const m = a._netMsg = document.createElement("p"); a.openSheet(m); } const p = a.hostRoom("t34"); a.back.press(); go(); await p; return [shut, made, !!a._loading, !!a.game].join(); }), "1,0,false,false", "a room called off");
// Esc pressed in a menu does not pause the drive that follows
await page.evaluate(() => window.__rh.home()); await page.keyboard.press("Escape"); await page.evaluate(() => { window.__rh.drive("t34"); }); await reach("driving", "on the trail"); await page.waitForTimeout(500); assert.equal(await where(), "driving", "no pause left over from the menu");
for (const [way, press] of Object.entries(WAYS)) {
  if (/phone|Esc/.test(way)) { await press(); await reach("sheet:Paused", way + " pauses the drive"); } else { await page.evaluate(() => window.__rh.game.togglePause()); await reach("sheet:Paused"); }
  await page.evaluate(() => window.__rh.padUI.sheet()); await settled(); await press(); await reach("sheet:Paused", way + " from the Controller sheet"); await press(); await reach("driving", way + " resumes");
  // change the rig, and back to the drive
  await page.evaluate(() => window.__rh.game.togglePause()); await tap("Change rig"); await reach("garage lot"); await press(); await reach("driving", way + " from the garage to the drive");
}
// the result: Back is not dead, and not so quick that a press meant for the finish line takes it away
await list(true); await page.evaluate(() => { const a = window.__rh, g = a.game; g.done = true; a.finished({ trail: "t34", time: 60, clean: 0, total: 0, names: [], rig: g.rig.id, gear: [], resets: 0 }); });
assert.ok(await page.evaluate(() => { const a = window.__rh, t = a.sheetAt; a.sheetAt = Infinity; return t > 0 && t <= performance.now(); }));      // (held at "just now": a frame of the drive can take longer than the wait here)
await page.evaluate(() => window.pressB()); assert.match(await where(), /^sheet:Trail complete/, "still up at once after the finish"); await page.evaluate(() => { window.__rh.sheetAt = 1; }); await page.evaluate(() => window.pressB()); await reach("Pick a state, then a trail", "from the result to the trails"); await page.evaluate(() => history.back()); await reach("home", "and home");
console.log("driving, pausing and the result");
// and from the home screen the phone's own back does leave
await page.goBack().catch(() => {}); await page.waitForTimeout(500); assert.equal(page.url(), "about:blank", "back from the home screen leaves the game");
assert.deepEqual(errs, []);
}));
await browser.close(); s.close?.(); console.log("Back check passed."); process.exit(0);
