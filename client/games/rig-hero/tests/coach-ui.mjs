// node tests/coach-ui.mjs : in the real game on a phone, a stuck rig with nothing left to try is told that Back to trail sets it
// down past the spot, the line fits the screen, and one press does it. Without the hint, the first press goes back as always.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })).newPage(), errs = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url + "?trail=t10&rig=toyota-supra-mk4&hook=1");
  await page.waitForFunction(() => { const g = window.__rh && window.__rh.game; return g && g.veh && g.model && g.s >= 0 && g.busy <= 0 && g.hud; }, null, { timeout: 90000 });
  const o = await page.evaluate(() => {
    const g = window.__rh.game, c = g.coach, v = g.veh, out = {}; g.running = false; g.busy = 0;
    g._spawn(300, false, 0); g.s = 300; g.reset(); out.plain = g.world.nearestOnPath(v.p[0], v.p[2], -1, 200) && g.world.ns; g._resetN = 0; g._resetS = -99; g.busy = 0;
    g._spawn(400, false, 0); g.s = 400; c.said.length = 0; c.at = null; c.watch(0.016, v, 1, false, 400);
    v.tc = "4L"; v.rearLock = v.frontLock = v.sway = true; v.pressure = 2;
    for (let i = 0; i < 12 && !c.beaten; i++) { c.stuckT = 9; g.hintCool = 0; v.v.fill(0); g._coach(0.001, { drive: 1 }, 0); }
    out.said = c.said.slice(); out.text = g.hud.hint.textContent; const r = g.hud.hint.getBoundingClientRect(); out.box = [r.left, r.right]; out.wide = g.hud.hint.scrollWidth - g.hud.hint.clientWidth;
    g.reset(); g.world.nearestOnPath(v.p[0], v.p[2], -1, 200); out.past = g.world.ns; out.beaten = c.beaten;
    // far off the trail the game holds s still: another place there is still another place
    c.at = [v.p[0], v.p[2], 415]; c.said.push("line", "line"); const x0 = v.p[0]; c.watch(0.016, v, 1, false, 415); out.same = c.said.length; v.p[0] += 60; c.watch(0.016, v, 1, false, 415); v.p[0] = x0; out.away = c.said.length; return out;
  });
  console.log(JSON.stringify(o));
  assert.ok(o.plain < 300, "Back to trail goes back a little when nothing has been tried");
  assert.ok(/^Beaten here without a winch\. (Back|Tow) to trail sets you down just past it\.$/.test(o.text), "the hint says what to do");
  assert.equal(o.said.filter(x => x === "line").length, 3, "after three other lines");
  assert.ok(o.box[0] >= 0 && o.box[1] <= 393 && o.wide <= 1, "the line fits a phone");
  assert.ok(o.past > 404 && o.past < 420, "one press sets the rig down past the spot");
  assert.ok(!o.beaten, "and the next spot starts afresh"); assert.ok(o.same === 2 && o.away === 0, "60 m away with the trail position held still is a new place"); assert.deepEqual(errs, []);
  console.log("Coach on the phone check passed.");
} finally { await browser.close(); s.close && s.close(); }
process.exit(0);
