// node tests/sound-start.mjs [trail|race|derby]      ("Sound start check passed."; name one to run only that)
// The sound is there from the first moment of a drive, on an iPhone's terms: there a page may start sound only from a tap
// that holds still, never from a finger that slid (a pedal, the steering pad). Chrome is not so strict, so the check gives it
// the iPhone's rule. One still tap in the menu, then a drive in which no key is ever tapped. Then a page that ran out of frames
// for a while, as a phone busy with a heavy scene does, and a page left and come back to within the same moment.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, only = process.argv[2] || "", s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const [mode, trail] of [["trail", "t34"], ["race", "t17"], ["derby", "k4"]]) {
  if (only && only !== mode) continue;
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.addInitScript(() => {
    let from = null, still = false; const at = e => e.changedTouches[0];
    addEventListener("touchstart", e => { from = at(e); }, true); addEventListener("touchend", e => { still = !!from && Math.hypot(at(e).clientX - from.clientX, at(e).clientY - from.clientY) < 10; setTimeout(() => { still = false; }, 0); }, true);
    const Real = window.AudioContext; window.__cards = [];
    window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__cards.push(this); this.may = still; if (!still) super.suspend(); }
      resume() { if (still) this.may = true; if (this.may) return super.resume(); return new Promise(() => {}); } };
    const raf = window.requestAnimationFrame.bind(window), held = []; window.__stop = false;
    window.requestAnimationFrame = f => raf(t => { if (window.__stop) held.push(f); else f(t); }); window.__frames = on => { window.__stop = !on; if (on) for (const f of held.splice(0)) window.requestAnimationFrame(f); };
    window.__hide = on => { Object.defineProperty(document, "hidden", { value: on, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); };
    // how loud it is at the very end, just before the speaker
    window.__loud = async () => { const S = window.__rh.sound, c = S.ctx, a = c.createAnalyser(), d = new Float32Array(a.fftSize); S.gate.connect(a); let top = 0; for (let i = 0; i < 10; i++) { await new Promise(r => setTimeout(r, 60)); a.getFloatTimeDomainData(d); for (const v of d) top = Math.max(top, Math.abs(v)); } S.gate.disconnect(a); return { state: c.state, top: +top.toFixed(4) }; };
  });
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.state, null, { timeout: 60000 });
  await page.touchscreen.tap(6, 6);
  await page.evaluate(([mode, trail]) => { const a = window.__rh; a.settings.quality = "low"; a.mode = mode === "trail" ? "" : mode; a.drive(trail, "jeep-wrangler-jl"); }, [mode, trail]);
  await page.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 120000 }); await page.evaluate(() => { window.__rh.game.render = () => {}; });
  // the gas, held and slid up, and let go: never a tap
  const cdp = await ctx.newCDPSession(page), slide = async () => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 340, y: 780, id: 1 }] }); for (let k = 1; k <= 5; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 340, y: 780 - k * 12, id: 1 }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  const heard = async what => { let r; for (let i = 0; i < 6; i++) { r = await page.evaluate(() => window.__loud()); if (r.state === "running" && r.top > 0.002) return; } assert.fail(mode + ": " + what + " " + JSON.stringify(r)); };
  await heard("the engine is heard before anything is touched"); await slide(); await heard("and after a slide"); assert.equal(await page.evaluate(() => window.__cards.length), 1, "one sound card"); console.log("ok   " + mode + ": sound from the start");
  if (mode === "derby") {
    await page.evaluate(() => window.__frames(false)); await page.waitForTimeout(5200); assert.ok((await page.evaluate(() => window.__loud())).top < 0.001, "no frames: silent"); assert.equal(await page.evaluate(() => window.__rh.sound.ctx.state), "running", "but the card is kept");
    await page.evaluate(() => window.__frames(true)); await heard("frames again, sound again"); assert.equal(await page.evaluate(() => window.__rh.game.paused), false); console.log("ok   derby: a stall does not cost the sound");
    await page.evaluate(() => { window.__hide(true); window.__hide(false); const g = window.__rh.game; if (g.paused) g.togglePause(); }); await page.waitForTimeout(300); await heard("left and back at once"); console.log("ok   derby: left and back at once");
  }
  if (mode === "derby") assert.ok(await page.evaluate(async () => { const { Sound } = await import("./js/audio.js"), own = window.RH_CARD = new window.AudioContext(), S = new Sound(), ok = S.open() === own && S.gate.context === own && !window.RH_CARD; own.close(); return ok; }), "a card made by the page before the game had loaded is taken over");
  assert.deepEqual(errs, []); await ctx.close();
}
await browser.close(); s.close(); console.log("Sound start check passed."); process.exit(0);
