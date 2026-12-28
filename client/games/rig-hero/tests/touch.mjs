// node tests/touch.mjs : fingers on a phone. The pedals and the steering pad come on the moment they are touched and go
// off the moment the finger leaves, with several fingers down at once and when the browser loses track of one; and the
// browser's own gestures (page drag, zoom, long-press menu, text selection) stay out of the game, while the menus still
// scroll. Real multi-touch through the browser's own input, on a phone and a tablet. Prints "Touch check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let fail = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fail++; };

for (const [name, w, h] of [["phone upright", 393, 852], ["phone on its side", 852, 393], ["tablet", 1024, 768]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.on("pageerror", e => ok(false, name + ": page error: " + e.message));
  await page.goto(s.url + "?trail=t34&rig=jeep-wrangler-jl&hook=1");
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 }); await page.waitForTimeout(800);
  await page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 30 === 0) draw(); }; });      // the picture is not what is tested, and drawn in software it holds the touches up
  const cdp = await ctx.newCDPSession(page), T = () => page.evaluate(() => ({ ...window.__rh.input.touch }));
  // the fingers now on the glass, by id; every change is sent as the whole set, as a screen does
  const down = new Map(), send = async type => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...down].map(([id, p]) => ({ id, x: p.x, y: p.y })) });
  const press = async (id, x, y) => { down.set(id, { x, y }); await send("touchStart"); };
  const move = async (id, x, y) => { down.set(id, { x, y }); await send("touchMove"); };
  const lift = async id => { const p = down.get(id); down.delete(id); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ id, x: p.x, y: p.y }] }); };      // the finger named is the one that lifts
  const box = sel => page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, w: r.width, h: r.height }; }, sel);
  const gas = await box(".pedal.gas"), brk = await box(".pedal.brake"), pad = await box(".steer");
  let t;

  // --- comes on at a touch, goes off at the lift, every time
  let on = 0, off = 0; for (let i = 0; i < 25; i++) { const x = gas.l + 6 + (gas.w - 12) * ((i * 7) % 10) / 9, y = gas.t + 6 + (gas.h - 12) * ((i * 3) % 10) / 9; await press(1, x, y); if ((await T()).gas > 0) on++; await lift(1); if ((await T()).gas === 0) off++; }
  ok(on === 25 && off === 25, name + ": 25 quick taps all over the gas: on " + on + " times, off " + off + " times");
  on = 0; off = 0; for (let i = 0; i < 25; i++) { await press(1, brk.l + 6 + (brk.w - 12) * ((i * 7) % 10) / 9, brk.t + 6 + (brk.h - 12) * ((i * 3) % 10) / 9); if ((await T()).brake > 0) on++; await lift(1); if ((await T()).brake === 0) off++; }
  ok(on === 25 && off === 25, name + ": 25 quick taps all over the brake: on " + on + " times, off " + off + " times");
  // --- the gap between the pedals still gets one
  await press(1, (brk.r + gas.l) / 2, gas.b - 20); t = await T(); ok(t.gas > 0 || t.brake > 0, name + ": a thumb in the gap between the pedals gets a pedal"); await lift(1); t = await T(); ok(!t.gas && !t.brake, name + ": and lets it go");
  // --- the gas is still a pedal: a press is the base, sliding up (on past the top of the key) is the rest
  await press(1, gas.x, gas.b - 20); const base = (await T()).gas; for (let i = 1; i <= 8; i++) await move(1, gas.x - i * 3, gas.b - 20 - i * 18); const top = (await T()).gas;
  ok(base > 0.1 && base < 0.3 && top === 1, name + ": a press is " + base.toFixed(2) + ", slid up 144 px (above the key, drifting 24 px left) is " + top.toFixed(2)); await lift(1); ok((await T()).gas === 0, name + ": lifted from up there, the gas is off");
  // --- slid well off to the side it lets go, and takes up again when the thumb comes back
  await press(1, gas.x, gas.y); await move(1, gas.l - 30, gas.y); const near = (await T()).gas; await move(1, gas.l - 60, gas.y); const far = (await T()).gas; await move(1, gas.x, gas.y); const back = (await T()).gas; await lift(1);
  ok(near > 0 && far === 0 && back > 0 && (await T()).gas === 0, name + ": 30 px off the side still holds, 60 px off lets go, back on the key takes up again");
  // --- several fingers: each control has its own
  await press(1, pad.x + pad.w * 0.3, pad.y); await press(2, gas.x, gas.y); await press(3, brk.x, brk.y); t = await T(); ok(t.steer !== 0 && t.gas > 0 && t.brake > 0, name + ": steering, gas and brake held by three fingers");
  await lift(3); t = await T(); ok(t.steer !== 0 && t.gas > 0 && t.brake === 0, name + ": lifting the brake finger leaves the gas and the steering");
  await lift(1); t = await T(); ok(t.steer === 0 && t.gas > 0, name + ": lifting the steering thumb leaves the gas");
  await press(1, pad.x - pad.w * 0.3, pad.y); await lift(2); t = await T(); ok(t.steer !== 0 && t.gas === 0, name + ": lifting the gas finger leaves the steering"); await lift(1);
  // a finger on the view (the camera) and one on the gas
  await press(1, w / 2, h * 0.4); await press(2, gas.x, gas.y); await move(1, w / 2 + 40, h * 0.4); await lift(1); ok((await T()).gas > 0, name + ": a camera drag ending does not let the gas go"); await lift(2); ok((await T()).gas === 0, name + ": and the gas lifts after it");
  // a second finger on the same pedal takes it over; the first lifting changes nothing
  await press(1, gas.x - 10, gas.y); await press(2, gas.x + 10, gas.y + 10); await lift(1); const kept = (await T()).gas; await lift(2); ok(kept > 0 && (await T()).gas === 0, name + ": two fingers on the gas: it holds till the last one lifts");

  // --- a finger the browser loses track of
  await press(1, gas.x, gas.y); down.clear(); await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] }); await page.waitForTimeout(80);      // (the browser says it is sent before the page has heard of it)
  ok((await T()).gas === 0, name + ": a cancelled touch lets the gas go");
  // a made-up finger that never lifts (no pointerup, no capture): the pedal still works, and it is cleaned up
  await page.evaluate(() => document.querySelector(".pedal.gas").dispatchEvent(new PointerEvent("pointerdown", { pointerId: 77, pointerType: "touch", bubbles: true, cancelable: true, clientX: 0, clientY: 0, isPrimary: true })));
  const ghost = (await T()).gas; await press(1, brk.x, brk.y); await lift(1); t = await T(); ok(ghost >= 0 && t.gas === 0 && t.brake === 0, name + ": a finger never reported as lifted: with no finger on the screen nothing is held");
  await page.evaluate(() => document.querySelector(".pedal.gas").dispatchEvent(new PointerEvent("pointerdown", { pointerId: 78, pointerType: "pen", bubbles: true, cancelable: true, clientX: 0, clientY: 0 })));
  await press(1, gas.x, gas.y); const took = (await T()).gas; await lift(1); ok(took > 0 && (await T()).gas === 0, name + ": a stuck pedal is taken over by the next press and let go by its lift");
  // --- the page losing focus, being hidden, a pause, the controls going away
  for (const [what, js] of [["the window losing focus", "window.dispatchEvent(new Event('blur'))"], ["the page being hidden", "Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden"], ["a pause", "window.__rh.game.togglePause()"], ["the touch controls going away", "document.body.classList.add('pad')"]]) {
    await press(1, gas.x, gas.y); await press(2, brk.x, brk.y); await press(3, pad.x + pad.w * 0.3, pad.y); const before = await T(); await page.evaluate(js); await page.waitForTimeout(120); t = await T();
    ok(before.gas > 0 && before.brake > 0 && !t.gas && !t.brake && !t.steer && !t.hand, name + ": " + what + " lets everything go");
    await lift(1); await lift(2); await lift(3); await page.evaluate(() => { document.body.classList.remove("pad"); const g = window.__rh.game; if (g.paused) g.togglePause(); }); await page.waitForTimeout(60);
    await press(1, gas.x, gas.y); const again = (await T()).gas; await lift(1); ok(again > 0 && (await T()).gas === 0, name + ": and the gas works again after " + what);
  }

  // --- the browser keeps out
  const css = await page.evaluate(() => { const g = (q, p) => getComputedStyle(document.querySelector(q))[p]; return { ta: ["#view", "#hud", ".pedal.gas", ".pedal.brake", ".steer", ".actions .key", ".pause"].map(q => g(q, "touchAction")), os: [g("html", "overscrollBehaviorY"), g("body", "overscrollBehaviorY")], us: [g("body", "userSelect"), g(".pedal.gas", "userSelect"), g("#view", "userSelect")], vp: document.querySelector("meta[name=viewport]").content }; });
  ok(css.ta.every(v => v === "none"), name + ": touch-action is none on the view, the HUD and its controls (" + [...new Set(css.ta)] + ")");
  ok(css.os.every(v => v === "none"), name + ": overscroll-behavior is none on html and body"); ok(css.us.every(v => v === "none"), name + ": nothing is selectable");
  ok(/maximum-scale=1/.test(css.vp) && /user-scalable=no/.test(css.vp), name + ": the viewport does not zoom (" + css.vp + ")");
  const ev = await page.evaluate(() => { const out = {}, at = (q, type, init) => { const e = new (init && init.touch ? Event : MouseEvent)(type, { bubbles: true, cancelable: true }); document.querySelector(q).dispatchEvent(e); return e.defaultPrevented; };
    for (const q of ["#view", ".pedal.gas", ".actions .key", ".hud-top"]) { out[q] = ["contextmenu", "dblclick", "selectstart", "dragstart"].map(t => at(q, t)).concat(["gesturestart", "gesturechange"].map(t => at(q, t, { touch: 1 }))); } return out; });
  ok(Object.values(ev).every(a => a.every(Boolean)), name + ": long-press menu, double click, selection, drag and pinch gestures are all refused on the view and the controls");
  // a fast drag up the view does not move the page
  await press(1, w / 2, h * 0.7); for (let i = 1; i <= 6; i++) await move(1, w / 2, h * 0.7 - i * 60); await lift(1);
  const scr = await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollTop, document.body.scrollTop, visualViewport.scale, visualViewport.offsetTop]); ok(scr.slice(0, 4).every(v => v === 0) && scr[4] === 1 && scr[5] === 0, name + ": a fast swipe up the view leaves the page where it was");
  // two quick taps on a key are two presses, no more and no fewer (the second is kept from the browser's zoom)
  const cam = await box(".actions .key:not([hidden])"); await page.evaluate(() => { window.__n = 0; document.querySelector(".actions .key:not([hidden])").addEventListener("click", e => { window.__n++; e.stopImmediatePropagation(); }, true); });
  for (let i = 0; i < 3; i++) { await press(1, cam.x, cam.y); await lift(1); await page.waitForTimeout(60); } await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__n) === 3, name + ": three quick taps on a key are three presses (" + await page.evaluate(() => window.__n) + ")");
  // --- full screen
  const fk = await page.evaluate(() => { const k = document.querySelector(".fullk"); if (!k) return null; const r = k.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; });
  ok(fk && fk.in, name + ": the full screen key is on the driving screen");
  if (fk) { await page.touchscreen.tap(fk.x, fk.y); await page.waitForTimeout(500); const went = await page.evaluate(() => !!document.fullscreenElement); ok(went, name + ": tapping it goes full screen"); if (went) { await page.evaluate(() => document.exitFullscreen()); await page.waitForTimeout(300); } }
  // --- the menus still scroll
  await page.evaluate(() => { const g = window.__rh.game; if (!g.paused) g.togglePause(); }); await page.waitForTimeout(200);
  const sb = await page.evaluate(() => { const b = document.querySelector(".sheet-box"), r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.7, more: b.scrollHeight - b.clientHeight }; });
  if (sb.more > 40) { await press(1, sb.x, sb.y); for (let i = 1; i <= 6; i++) { await move(1, sb.x, sb.y - i * 25); await page.waitForTimeout(16); } await lift(1); await page.waitForTimeout(300); ok(await page.evaluate(() => document.querySelector(".sheet-box").scrollTop) > 20, name + ": the pause sheet still scrolls under a finger"); }
  else console.log("     " + name + ": the pause sheet fits, nothing to scroll");
  await ctx.close();
}
// the home screen app
{ const m = await (await fetch(s.url + "manifest.webmanifest")).json(), html = await (await fetch(s.url)).text();
  ok(m.display === "fullscreen" && m.icons.length >= 2 && m.start_url && /rel="manifest"/.test(html) && /apple-mobile-web-app-capable" content="yes"/.test(html), "the home screen app: a manifest with display fullscreen, icons, and the iPhone's own tag"); }
await browser.close(); s.close();
console.log(fail ? fail + " failed." : "Touch check passed."); process.exit(fail ? 1 : 0);
