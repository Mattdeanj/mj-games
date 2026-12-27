// node tests/kid-pad.mjs : a controller in the hand with Kid controls on (js/kid.js, js/gamepad.js), with a made-up DualSense.
// The rig goes along by itself; the trigger and the lower button are Go, the stick steers and cannot leave the trail, the brake trigger
// stops it without backing up, every other button is only the horn, Options pauses, and switching Kid controls off gives the
// controller everything back. Turn assist left on is put away. Prints "Kid controller check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
await page.addInitScript(() => { const p = { id: "DualSense Wireless Controller Extended Gamepad", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; window.__p = p; navigator.getGamepads = () => [p, null, null, null]; });
await page.goto(s.url + "?trail=t34&rig=jeep-wrangler-jl&gear=winch,nitrous&hook=1");
await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
await page.evaluate(() => {
  const rh = window.__rh, g = rh.game, p = window.__p; g.running = false; let t = performance.now() + 1e6;
  window.K = {
    set(i, v) { p.buttons[i].value = v; p.buttons[i].pressed = v > 0.12; },
    async go(secs) { const v = g.veh; let far = 0, top = 0, low = 9, off = 0, x = v.p[0], z = v.p[2], h = v.heading(), turn = 0; for (let i = 0; i < secs * 60; i++) { t += 1000 / 60; rh.padUI.frame(t); if (!g.paused) g.tick(1 / 60); far += Math.hypot(v.p[0] - x, v.p[2] - z); x = v.p[0]; z = v.p[2]; const n = v.heading(); turn += Math.atan2(Math.sin(n - h), Math.cos(n - h)); h = n; top = Math.max(top, v.fwdSpeed); low = Math.min(low, v.fwdSpeed); off = Math.max(off, g.offRoad); if (i % 30 === 0) { await g.world.want(g.s); await new Promise(r => setTimeout(r, 0)); } } return { far, top: top * 2.237, low: low * 2.237, off, turn, steer: g.inp.steer, now: v.fwdSpeed * 2.237 }; },
  };
});
const go = secs => page.evaluate(secs => window.K.go(secs), secs), set = (i, v) => page.evaluate(([i, v]) => window.K.set(i, v), [i, v]), stick = x => page.evaluate(x => { window.__p.axes[0] = x; }, x);
await page.evaluate(() => { const g = window.__rh.game; g.veh.turnAssist = true; g.setKid(true); });
assert.equal(await page.evaluate(() => window.__rh.game.veh.turnAssist), false, "turn assist is put away");
let r = await go(12); console.log("hands off", JSON.stringify(r)); assert.ok(r.far > 25 && r.top < 13, "it drives itself at 10 mph");
for (const [name, i] of [["right trigger", 7], ["lower button", 0]]) { await set(i, 1); r = await go(8); await set(i, 0); console.log(name, JSON.stringify(r)); assert.ok(r.top > 11.3 && r.top < 32, name + " is Go: " + r.top); await go(4); }
for (const x of [1, -1]) { await stick(x); r = await go(9); await stick(0); console.log("stick " + x, JSON.stringify(r)); assert.ok(r.far > 12 && r.off < 4.5, "the stick held over stays on the trail"); await go(2); }
{ const [a, c] = await page.evaluate(() => { const k = window.__rh.game.kid.help, out = []; for (const x of [1, -1]) { window.__p.axes[0] = x; window.__rh.padUI.frame(performance.now() + 2e6); const inp = window.__rh.game.input.read(1 / 60, 3, true); out.push(inp.steer); } window.__p.axes[0] = 0; return out; }); assert.ok(a > 0 && c < 0, "right is right: " + [a, c]); }
await set(6, 1); r = await go(4); const still = await go(3); await set(6, 0); console.log("brake", JSON.stringify(still)); assert.ok(Math.abs(still.now) < 0.3 && still.low > -0.5 && still.far < 0.6, "the brake stops it and it does not back up"); r = await go(5); assert.ok(r.far > 4, "and it goes on after");
const same = () => page.evaluate(() => { const g = window.__rh.game, v = g.veh; return JSON.stringify([g.cam, v.crawl, v.turnAssist, !!v.winch, g.uses.nitrous, v.nitro > 0, !!window.__rh.padUI.wheel, g.aim]); });
const was = await same(); for (const i of [1, 2, 3, 4, 5, 8, 10, 11, 12, 13, 14, 15]) { await set(i, 1); await go(0.1); await set(i, 0); await go(0.1); } assert.equal(await same(), was, "the other buttons switch nothing");
await set(9, 1); await go(0.1); await set(9, 0); assert.equal(await page.evaluate(() => window.__rh.game.paused), true, "Options pauses");
await page.evaluate(() => { const g = window.__rh.game; g.togglePause(); g.setKid(false); }); r = await go(5); assert.ok(Math.abs(r.now) < 6, "off: it no longer drives itself " + JSON.stringify(r));
const cam = await page.evaluate(() => window.__rh.game.cam), btn = await page.evaluate(() => window.__rh.padUI.pads.button("camera")); await set(btn, 1); await go(0.1); await set(btn, 0); await go(0.1); assert.notEqual(await page.evaluate(() => window.__rh.game.cam), cam, "off: the buttons are back");
await set(7, 1); r = await go(4); await set(7, 0); assert.ok(r.now > 8, "off: the trigger is the gas " + r.now);
assert.deepEqual(errs, []); await b.close(); s.close(); console.log("Kid controller check passed.");
