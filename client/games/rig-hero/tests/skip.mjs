// node tests/skip.mjs
// Skip must never make the driver clear an obstacle first: from inside one, Skip goes to the next; a tap on any marker
// of the progress bar sets the rig down at that obstacle, ahead or behind. Checked with real taps on phone screens.
// SHOT=file saves a picture of the bar.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const G = fn => `(() => { const g = window.__rh.game; return (${fn})(g); })()`;
for (const [view, W, H, trail = "t34"] of [["phone", 393, 852], ["phone-short", 393, 660], ["phone-side", 852, 393], ["phone, 16 obstacles", 393, 852, "t3"]]) {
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
  if (process.env.SHOT && view === "phone") await page.screenshot({ path: process.env.SHOT });
  assert.deepEqual(errs, [], view + ": page errors");
  await ctx.close(); console.log("ok   " + view + ": " + N + " obstacles");
}
await browser.close(); s.close();
console.log("Skip check passed.");
