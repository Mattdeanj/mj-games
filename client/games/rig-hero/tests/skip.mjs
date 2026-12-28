// node tests/skip.mjs
// Skip must never make the driver clear an obstacle first: from inside one, Skip goes to the next; a tap on any marker
// of the progress bar sets the rig down at that obstacle, ahead or behind. Checked with real taps on phone screens.
// Skip itself must take every tap, also with a thumb on the gas. VIEW=phone (phone-short, phone-side) for one screen.
// SHOT=file saves a picture of the bar.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const G = fn => `(() => { const g = window.__rh.game; return (${fn})(g); })()`;
for (const [view, W, H, trail = "t34"] of [["phone", 393, 852], ["phone-short", 393, 660], ["phone-side", 852, 393], ["phone-side-short", 760, 340], ["phone, 16 obstacles", 393, 852, "t3"]].filter(v => !process.env.VIEW || v[0] === process.env.VIEW)) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url + "?trail=" + trail + "&rig=jeep-wrangler-jl&gear=winch&hook=1");
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
  await page.evaluate(() => { window.__rh.game.running = false; });      // the checks move the rig themselves
  const st = () => page.evaluate(G(g => { g.hud.frame(0); return { n: g.obNext, s: g.s, state: g.obState.slice(), skipped: !!g.skipped, off: g.hud.skip.disabled, obs: g.world.obstacles.map(o => [o.s0, o.s1]) }; }));
  const settle = () => page.evaluate(G(g => { g.busy = 0; const w = g.world, v = g.veh; g.pi = w.nearestOnPath(v.p[0], v.p[2], -1, 90); g.s = w.ns; }));
  const tapMark = async k => { const b = await page.evaluate(k => { const r = window.__rh.game.hud.obMarks[k].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k); await page.touchscreen.tap(b[0], b[1] + 6); await settle(); };      // a little low, as a thumb lands
  let a = await st(); const N = a.obs.length; assert.ok(N >= 3, "the trail has obstacles");
  assert.equal(a.off, false, view + ": Skip is live on the plain trail");
  // Skip from the trailhead: the first obstacle's start
  await page.tap(".t-skip:not(.t-again)"); await settle(); a = await st();
  assert.equal(a.n, 0); assert.ok(Math.abs(a.s - (a.obs[0][0] - 10)) < 3, view + ": set down before obstacle 1, at " + a.s);
  // at the obstacle Skip stays live, and goes on to the next one without it being driven
  assert.equal(a.off, false, view + ": Skip is live at an obstacle");
  await page.tap(".t-skip:not(.t-again)"); await settle(); a = await st();
  assert.equal(a.n, 1, view + ": Skip at obstacle 1 moves on to obstacle 2"); assert.equal(a.state[0], "skip"); assert.ok(Math.abs(a.s - (a.obs[1][0] - 10)) < 3);
  // a tap on the last marker
  await tapMark(N - 1); a = await st();
  assert.equal(a.n, N - 1, view + ": tap on the last marker"); assert.ok(Math.abs(a.s - (a.obs[N - 1][0] - 10)) < 3); assert.ok(a.state.slice(0, N - 1).every(x => x === "skip")); assert.ok(a.skipped);
  // and back to an earlier one: it and the ones after are ahead again
  await tapMark(1); a = await st();
  assert.equal(a.n, 1, view + ": tap on an earlier marker goes back"); assert.ok(Math.abs(a.s - (a.obs[1][0] - 10)) < 3); assert.equal(a.state[0], "skip"); assert.ok(a.state.slice(1).every(x => !x));
  // Skip from the last obstacle sets the rig down past it
  await tapMark(N - 1); await page.tap(".t-skip:not(.t-again)"); await settle(); a = await st();
  assert.equal(a.n, N); assert.equal(a.state[N - 1], "skip"); assert.ok(a.s > a.obs[N - 1][1], view + ": past the last obstacle"); assert.equal(a.off, true);
  // every marker takes its own tap (none hidden under another control)
  for (let k = 0; k < N; k++) { await tapMark(k); a = await st(); assert.equal(a.n, k, view + ": marker " + (k + 1) + " of " + N + " takes its tap"); }
  // finger down on one marker, slide to another, lift: goes to the one under the finger at the lift; sliding off calls it off
  const slide = (from, to, dy) => page.evaluate(([from, to, dy]) => { const h = window.__rh.game.hud, bar = h.bar, c = k => { const r = h.obMarks[k].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const ev = (t, [x, y]) => bar.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 7, pointerType: "touch", bubbles: true, cancelable: true }));
    const a = c(from), b = c(to); ev("pointerdown", a); ev("pointermove", [(a[0] + b[0]) / 2, a[1]]); ev("pointermove", [b[0], b[1] + dy]); const aimed = h.obMarks.findIndex(m => m.classList.contains("aim")), hint = h.hint.textContent; ev("pointerup", [b[0], b[1] + dy]); return { aimed, hint }; }, [from, to, dy]);
  await tapMark(0); let sl = await slide(0, 2, 0); await settle(); a = await st();
  assert.equal(sl.aimed, 2, view + ": the marker under the finger is picked out"); assert.match(sl.hint, /Skip to 3 of/); assert.equal(a.n, 2, view + ": lifting on marker 3 goes there");
  sl = await slide(2, N - 1, 90); await settle(); a = await st();
  assert.equal(sl.aimed, -1); assert.equal(a.n, 2, view + ": sliding off the bar calls the skip off");
  // Skip as it is really pressed: a thumb on the gas, a thumb that slides a little, one that lands low or beside the label, two quick taps. One tap, one skip.
  { const cdp = await ctx.newCDPSession(page), down = new Map(), box = q => page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, w: r.width, h: r.height }; }, q);
    const send = type => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...down].map(([id, p]) => ({ id, ...p })) });
    const press = (id, x, y) => { down.set(id, { x, y }); return send("touchStart"); }, move = (id, x, y) => { down.set(id, { x, y }); return send("touchMove"); };
    const lift = async id => { const p = down.get(id); down.delete(id); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ id, ...p }] }); };
    await page.evaluate(() => { const g = window.__rh.game; window.__skips = 0; window.__marks = 0; g.skipAhead = () => { window.__skips++; }; g.skipTo = () => { window.__marks++; }; });
    const k = await box(".t-skip:not(.t-again)"), gas = await box(".pedal.gas"), cam = await box(".actions .key:not([hidden])");
    const taps = async (what, dx = 0, dy = 0, slide = 0, gap = 450) => { await page.evaluate(() => { window.__skips = window.__marks = 0; });
      for (let i = 0; i < 4; i++) { await press(2, k.x + dx, k.y + dy); if (slide) await move(2, k.x + dx + slide, k.y + dy); await lift(2); await page.waitForTimeout(gap); }
      await page.waitForTimeout(450); assert.deepEqual(await page.evaluate(() => [window.__skips, window.__marks]), [4, 0], view + ": 4 taps on Skip, " + what + ": [skips, taps taken by the bar]"); };
    await taps("alone"); await taps("quick ones", 0, 0, 0, 60); await taps("sliding 24 px", -12, 0, 24); await taps("landing low", 0, k.h / 2 + 3); await taps("landing high", 0, -k.h / 2 - 8); await taps("landing right of it", k.w / 2 + 6, 0);
    await press(1, gas.x, gas.y); await taps("with a thumb on the gas"); await taps("with a thumb on the gas, quick ones", 0, 0, 0, 60); assert.ok(await page.evaluate(() => window.__rh.input.touch.gas) > 0, view + ": the gas stays on through it");
    // any other key on the driving screen too
    await page.evaluate(() => { window.__n = 0; document.querySelector(".actions .key:not([hidden])").addEventListener("click", e => { window.__n++; e.stopImmediatePropagation(); }, true); });
    await press(2, cam.x, cam.y); await lift(2); await page.waitForTimeout(300); assert.equal(await page.evaluate(() => window.__n), 1, view + ": a gear key takes one tap with a thumb on the gas"); await lift(1);
    // lifted well away from it, it was not meant
    await page.evaluate(() => { window.__skips = 0; }); await press(2, k.x, k.y); await move(2, k.x, k.y + 120); await lift(2); assert.equal(await page.evaluate(() => window.__skips), 0, view + ": slid away, no skip");
    await page.evaluate(() => { const g = window.__rh.game; delete g.skipAhead; delete g.skipTo; g._busy(3, "Laying the traction boards", () => {}); g.skipAhead(); }); assert.match(await page.evaluate(() => window.__rh.game.hud.hint.textContent), /Skip works again in 3 s/, view + ": Skip says why it waits"); }
  if (process.env.SHOT && view === "phone") await page.screenshot({ path: process.env.SHOT });
  assert.deepEqual(errs, [], view + ": page errors");
  await ctx.close(); console.log("ok   " + view + ": " + N + " obstacles");
}
// the Playground has a Go to list in Skip's place: its key, its rows and its scrolling take a finger, also with a thumb on the gas
if (!process.env.VIEW || process.env.VIEW === "playground") {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url + "?trail=p1&rig=jeep-wrangler-jl&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
  await page.evaluate(() => { const g = window.__rh.game; g.running = false; window.__went = []; g.play.goTo = i => window.__went.push(i); });
  const at = (q, n = 0) => page.evaluate(([q, n]) => { const r = document.querySelectorAll(q)[n].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, [q, n]), open = () => page.evaluate(() => !window.__rh.game.play.panel.hidden), went = () => page.evaluate(() => window.__went.splice(0));
  const touch = (type, ...pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
  const key = await at(".t-goto"), gas = { ...await at(".pedal.gas"), id: 1 };
  await page.touchscreen.tap(key.x, key.y); await page.waitForTimeout(400); assert.ok(await open(), "Go to opens its list");
  let row = await at(".playlist .spot", 1); await page.touchscreen.tap(row.x, row.y); await page.waitForTimeout(400); assert.deepEqual(await went(), [1], "a tap on a spot goes there, once"); assert.ok(!await open());
  await touch("touchStart", gas); await touch("touchStart", gas, { ...key, id: 2 }); await touch("touchEnd", { ...key, id: 2 }); await page.waitForTimeout(300); assert.ok(await open(), "Go to opens with a thumb on the gas");
  row = { ...await at(".playlist .spot", 1), id: 2 }; await touch("touchStart", gas, row); await touch("touchEnd", row); await page.waitForTimeout(400); assert.deepEqual(await went(), [1], "a spot takes one tap with a thumb on the gas"); await touch("touchEnd", gas);
  await page.touchscreen.tap(key.x, key.y); await page.waitForTimeout(300); await touch("touchStart", { x: 150, y: 480, id: 1 }); for (let i = 1; i <= 8; i++) { await touch("touchMove", { x: 150, y: 480 - i * 30, id: 1 }); await page.waitForTimeout(16); } await touch("touchEnd"); await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => window.__rh.game.play.panel.scrollTop) > 60, "the list scrolls under a finger"); assert.deepEqual(await went(), [], "and scrolling it goes nowhere"); assert.deepEqual(errs, []); await ctx.close(); console.log("ok   playground: the Go to list");
}
await browser.close(); s.close();
console.log("Skip check passed.");
