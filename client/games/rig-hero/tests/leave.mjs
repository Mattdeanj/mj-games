// node tests/leave.mjs
// Leaving the game: another tab or app, a closed page, a copy that is told nothing and only gets no more frames, a page
// stopped dead. Each time the sound stops, the drive waits, and both can be taken up again. Prints "Leave check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window), held = []; window.__noFrames = false;
  window.requestAnimationFrame = f => raf(t => { if (window.__noFrames) held.push(f); else f(t); }); window.__frames = on => { window.__noFrames = !on; if (on) for (const f of held.splice(0)) window.requestAnimationFrame(f); };
  window.__hide = on => { Object.defineProperty(document, "hidden", { value: on, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); };
  window.__said = []; if (window.speechSynthesis) speechSynthesis.cancel = () => window.__said.push("cancel"); });
await page.goto(s.url + "?trail=t34&rig=jeep-wrangler-jl&gear=winch&hook=1");
await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
await page.evaluate(() => { window.__rh.game.render = () => {}; });      // no picture: software drawing would hold the frames up
const now = () => page.evaluate(() => { const a = window.__rh, S = a.sound; return { ctx: S.ctx.state, keep: S.keep ? !S.keep.paused : null, gate: S.gate.gain.value, paused: a.game.paused, sheet: !a.sheet.hidden, clock: a.game.clock, away: a.here.away }; });
const on = () => page.waitForFunction(() => { const S = window.__rh.sound; return S.ctx.state === "running" && S.keep && !S.keep.paused && S.gate.gain.value > 0.9; }, null, { timeout: 8000 }).then(() => true, () => false);
const silent = async (what, paused = true) => { await page.waitForTimeout(400); const r = await now(); assert.ok(r.ctx === "suspended" && r.keep === false, what + ": silent " + JSON.stringify(r)); if (paused) assert.ok(r.paused && r.sheet, what + ": paused " + JSON.stringify(r)); return r; };
const resume = async () => { await page.locator("#sheet button", { hasText: "Resume" }).tap(); assert.equal((await now()).paused, false); };
await page.touchscreen.tap(200, 300); assert.ok(await on(), "a touch starts the sound " + JSON.stringify(await now()));
await page.waitForTimeout(5000); assert.ok(await on(), "and it stays on while the game draws");

// another tab, another app, a locked phone
await page.evaluate(() => window.__hide(true)); const a = await silent("the page hidden"); assert.ok(await page.evaluate(() => window.__said.length > 0), "the co-driver stops talking");
await page.evaluate(() => { window.__rh.sound.unlock(); window.__rh.sound.start({ id: "other", lay: "v8", air: "na", fuel: "petrol", idle: 700, red: 6000 }); }); await silent("nothing starts it again while nobody is here");
await page.evaluate(() => window.__hide(false)); assert.ok(await on(), "back: the sound is there " + JSON.stringify(await now())); const b = await now(); assert.ok(b.paused && b.clock === a.clock, "and the drive waited"); await resume(); console.log("ok   hidden");
// left in the pause menu: it stays there
await page.evaluate(() => { window.__rh.game.togglePause(); window.__hide(true); }); await silent("hidden in the pause menu"); await page.evaluate(() => window.__hide(false)); assert.ok((await now()).paused, "still paused"); await resume(); console.log("ok   hidden while paused");
// the page put away, and kept by the browser
await page.evaluate(() => window.dispatchEvent(new Event("pagehide"))); await silent("the page closed"); await page.evaluate(() => window.dispatchEvent(new Event("pageshow"))); assert.ok(await on(), "back from the browser's store"); await resume(); console.log("ok   closed");
// told it was closed, never told it was opened again: a touch is enough
await page.evaluate(() => window.dispatchEvent(new Event("pagehide"))); await silent("closed again"); await page.touchscreen.tap(200, 5); assert.ok(await on(), "a touch brings the sound back"); if ((await now()).paused) await resume(); console.log("ok   a touch");
// a copy inside another app, told nothing: only the frames stop
await page.evaluate(() => window.__frames(false)); await page.waitForTimeout(5500); { const r = await now(); assert.ok(r.gate < 0.01 && r.ctx === "running" && !r.paused, "no more frames: silent, the sound card kept " + JSON.stringify(r)); } await page.waitForTimeout(16000); await silent("no frames for twenty seconds: gone"); await page.evaluate(() => window.__frames(true)); assert.ok(await on(), "frames again, sound again"); await resume(); console.log("ok   no frames");
// stopped so dead that no script runs: the way out closes by the sound card's clock
const dead = await page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 5000); return new Promise(r => setTimeout(() => r(0), 0)).then(() => window.__rh.sound.gate.gain.value); }), dip = await page.evaluate(() => window.__rh.sound.ctx.state);
assert.ok(dead < 0.5, "no script for five seconds: closed " + dead); assert.equal(dip, "running"); assert.ok(await on(), "and open again"); console.log("ok   stopped dead");
// sound off in Settings stays off
await page.evaluate(() => { window.__rh.sound.setOn(false); window.__hide(true); window.__hide(false); }); await page.waitForTimeout(300); assert.equal(await page.evaluate(() => window.__rh.sound.master.gain.value), 0, "Sound off stays off");
assert.deepEqual(errs, []); await browser.close(); s.close(); console.log("Leave check passed."); process.exit(0);
