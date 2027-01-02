// node tests/kid-pad.mjs : a controller in the hand with Kid controls on (js/kid.js, js/gamepad.js), with a made-up DualSense.
// The rig goes along by itself; either trigger and the lower button are Go, either stick and the D-pad steer and cannot leave the
// trail, the top button flies, the rest (on a rig with no moves of its own: tests/kid-moves.mjs has those) are the horn or nothing, a press of Options is the menu, the screen shows each make's own
// buttons, and switching Kid controls off gives the controller everything back. Turn assist left on is put away. SHOTS=dir saves pictures. Prints "Kid controller check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
await page.addInitScript(() => { const p = { id: "DualSense Wireless Controller Extended Gamepad", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; window.__p = p; navigator.getGamepads = () => [p, null, null, null]; });
await page.goto(s.url + "?trail=t34&rig=jeep-wrangler-jl&gear=winch&hook=1");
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
for (const [name, i] of [["right trigger", 7], ["left trigger", 6], ["lower button", 0]]) { await set(i, 1); r = await go(8); await set(i, 0); console.log(name, JSON.stringify(r)); assert.ok(r.top > 11.3 && r.top < 32, name + " is Go: " + r.top); await go(4); }
for (const [name, put] of [["left stick", x => stick(x)], ["right stick", x => page.evaluate(x => { window.__p.axes[2] = x; }, x)], ["D-pad", x => page.evaluate(x => { window.K.set(15, x > 0 ? 1 : 0); window.K.set(14, x < 0 ? 1 : 0); }, x)]]) for (const x of [1, -1]) {
  await put(x); await go(0.5); const st = await page.evaluate(() => [window.__rh.game.input.steer, document.querySelector(".kid-side.lit")?.className || ""]); r = await go(6); await put(0); console.log(name + " " + x, r.far.toFixed(0) + " m", r.off.toFixed(1) + " m off"); assert.ok(st[0] * x > 0.8 && st[1].includes(x > 0 ? " r" : " l"), name + " steers and lights its side: " + st); assert.ok(r.far > 9 && r.off < 4.5, "held over stays on the trail"); await go(2); }
{ const [a, c] = await page.evaluate(() => { const k = window.__rh.game.kid.help, out = []; for (const x of [1, -1]) { window.__p.axes[0] = x; window.__rh.padUI.frame(performance.now() + 2e6); const inp = window.__rh.game.input.read(1 / 60, 3, true); out.push(inp.steer); } window.__p.axes[0] = 0; return out; }); assert.ok(a > 0 && c < 0, "right is right: " + [a, c]); }
const same = () => page.evaluate(() => { const g = window.__rh.game, v = g.veh; return JSON.stringify([g.cam, v.crawl, v.turnAssist, !!v.winch, g.uses.nitrous, v.nitro > 0, !!window.__rh.padUI.wheel, g.aim]); });
const was = await same(); for (const i of [1, 2, 3, 4, 5, 8, 10, 11, 12, 13, 16]) { await set(i, 1); await go(0.1); await set(i, 0); await go(0.1); } assert.equal(await same(), was, "the other buttons switch nothing");
for (const i of [1, 2, 3, 4, 5]) { await set(i, 1); await go(0.1); assert.ok(await page.evaluate(() => document.querySelector(".kid-horn").classList.contains("lit")), "button " + i + " is the horn"); await set(i, 0); await go(0.1); } assert.equal(await page.locator(".kid-horn.lit").count(), 0);
const paused = () => page.evaluate(() => window.__rh.game.paused);
await set(9, 1); await go(0.1); assert.equal(await paused(), true, "a press of Options is the menu"); await set(9, 0); await go(0.5); assert.equal(await paused(), true, "and it stays when the button comes up"); assert.ok((await page.locator(".pad-help").innerText()).includes("Horn"), "the menu tells the kid layout"); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/pad-menu.png" });
await set(9, 1); await go(1.5); assert.equal(await paused(), false, "pressed again it drives on, and held it does not come back"); await set(9, 0); await go(0.2);
await page.evaluate(() => { window.__rh.padUI.pads.cfg.map.pause = 8; }); await set(9, 1); await go(0.1); await set(9, 0); assert.equal(await paused(), true, "wherever the grown-up's pause is"); await page.evaluate(() => { delete window.__rh.padUI.pads.cfg.map.pause; window.__rh.game.togglePause(); }); await go(0.2);
// each make's own signs, nothing on anything else, on a phone, a tablet, a laptop and half of a laptop
for (const [id, signs] of [["DualSense Wireless Controller", ["\u2715", "R2", "\u25CB", "\u25B3", "Options"]], ["Xbox Wireless Controller", ["A", "RT", "B", "Y", "Menu"]], ["Nintendo Switch Pro Controller", ["B", "ZR", "A", "X", "+"]]]) {
  await page.evaluate(([id, fly]) => { window.__p.id = id; const g = window.__rh.game; if (!g.kid.flies) { g.gadgets = { canFly: true, list: [], on: {}, flying: false, set() {}, use() {}, dispose() {}, post() {}, step() {}, keys: {} }; g.setKid(false); g.setKid(true); } window.__rh.padUI.frame(performance.now() + 3e6); g.kid._pad(0); }, [id]);
  for (const [n, W, H] of [["side", 852, 393], ["up", 393, 660], ["ipad", 1180, 820], ["laptop", 1366, 700], ["half", 683, 700], ["strip", 1366, 350]]) {
    await page.setViewportSize({ width: W, height: H }); const q = await page.evaluate(() => { const b = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.textContent]; }; return { text: document.querySelector(".kidpad").textContent, all: [...document.querySelectorAll(".kid-signs"), document.querySelector(".kid-menu"), ...document.querySelectorAll(".kid-side > svg")].map(b), btns: [...document.querySelectorAll(".kid-btn")].map(b) }; });
    for (const t of signs) assert.ok(q.text.includes(t), id + " shows " + t + ": " + q.text); assert.equal(q.all.length, 8);
    const hit = (a, c) => a[0] < c[2] - 0.5 && c[0] < a[2] - 0.5 && a[1] < c[3] - 0.5 && c[1] < a[3] - 0.5; for (let i = 0; i < 8; i++) { const a = q.all[i]; assert.ok(a[0] >= 0 && a[1] >= 0 && a[2] <= W && a[3] <= H, n + " on the screen: " + a); for (let j = 0; j < i; j++) assert.ok(!hit(a, q.all[j]), id + " " + n + ": " + a[4] + " on " + q.all[j][4]); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(!hit(q.btns[i], q.btns[j]), n + ": buttons apart");
    if (process.env.SHOTS) { await page.evaluate(() => { const g = window.__rh.game; window.dispatchEvent(new Event("resize")); g.render(); }); await page.screenshot({ path: process.env.SHOTS + "/pad-" + signs[1] + "-" + n + ".png" }); }
  }
}
await page.setViewportSize({ width: 1180, height: 820 }); await page.evaluate(() => { const g = window.__rh.game; g.setKid(false); g.gadgets = null; window.__p.id = "DualSense Wireless Controller Extended Gamepad"; g.setKid(true); });
await page.evaluate(() => { window.__rh.game.setKid(false); }); r = await go(5); assert.ok(Math.abs(r.now) < 6, "off: it no longer drives itself " + JSON.stringify(r));
const cam = await page.evaluate(() => window.__rh.game.cam), btn = await page.evaluate(() => window.__rh.padUI.pads.button("camera")); await set(btn, 1); await go(0.1); await set(btn, 0); await go(0.1); assert.notEqual(await page.evaluate(() => window.__rh.game.cam), cam, "off: the buttons are back");
await set(7, 1); r = await go(4); await set(7, 0); assert.ok(r.now > 8, "off: the trigger is the gas " + r.now);
// the top button flies a rig that can: held, up; let go, down on the trail by itself
await page.goto(s.url + "?trail=t34&rig=tesla-roadster&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
r = await page.evaluate(async () => { const rh = window.__rh, g = rh.game, p = window.__p, v = g.veh; g.running = false; g.setKid(true); let t = performance.now() + 1e6; const run = async (secs, until) => { for (let i = 0; i < secs * 30; i++) { t += 1000 / 30; rh.padUI.frame(t); g.tick(1 / 30); if (i % 15 === 0) { await g.world.want(g.s); await new Promise(r => setTimeout(r, 0)); } if (until && until()) break; } }, alt = () => v.p[1] - v.cgH - g.world.ground(v.p[0], v.p[2]);
  const b = (i, x) => { p.buttons[i].value = x; p.buttons[i].pressed = x > 0.12; }; await run(6); p.axes[1] = -1; await run(3); const push = !!v.man; p.axes[1] = 0; b(3, 1); await run(4); const up = alt(), horn = document.querySelector(".kid-horn").classList.contains("lit"); b(3, 0); await run(75, () => !v.man); const down = !v.man; await run(3); return { push, up, horn, down, off: g.offRoad, lifts: g.resets }; });
console.log("flying", JSON.stringify(r)); assert.ok(!r.push && r.up > 12 && !r.horn && r.down && r.off < 5 && !r.lifts, "flown with the top button, and not by a stick pushed forward");
assert.deepEqual(errs, []); await b.close(); s.close(); console.log("Kid controller check passed.");
