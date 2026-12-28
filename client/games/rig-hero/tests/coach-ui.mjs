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
    // turned round and driving the trail back: Back to trail sets the rig down facing that way, a little further up; driving on again, forward
    { const W = g.world, q = {}, dir = () => { W.nearestOnPath(v.p[0], v.p[2], -1, 200); W.pathAt(W.ns, q); return Math.sin(v.heading()) * q.hx - Math.cos(v.heading()) * q.hz; }, turned = c.at;
      const go = (s, way) => { g._spawn(s, false, 0); g.busy = 0; W.pathAt(s, q); v.place(q.x, q.z, Math.atan2(way * q.hx, -way * q.hz)); g.running = true; for (let i = 0; i < 1500 && way * (g.s - s) < 45; i++) { W.pathAt(g.s + way * 5, q); let e = Math.atan2(q.x - v.p[0], -(q.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e)); window.__rh.hooks = { input: () => ({ drive: v.fwdSpeed < 4 ? 0.7 : 0, brake: 0, steer: Math.max(-1, Math.min(1, e * 2)), reverse: false, handbrake: false }) }; g.tick(1 / 60); } g.running = false; window.__rh.hooks = null; g._resetN = 0; g._resetS = -99; const at = g.s; g.reset(); const d = dir(); return [Math.round(s - at), +(W.ns - at).toFixed(1), +d.toFixed(2)]; };
      out.back = go(500, -1); out.fwd = go(500, 1); g._spawn(415, false, 0); c.at = turned; }
    // far off the trail the game holds s still: another place there is still another place
    c.at = [v.p[0], v.p[2], 415]; c.said.push("line", "line"); const x0 = v.p[0]; c.watch(0.016, v, 1, false, 415); out.same = c.said.length; v.p[0] += 60; c.watch(0.016, v, 1, false, 415); v.p[0] = x0; out.away = c.said.length; return out;
  });
  // with a convoy rig: the hints call on it, say when it is in place, and when to take the strap off again
  await page.goto(s.url + "?trail=t10&rig=toyota-supra-mk4&convoy=ford-bronco&hook=1");
  await page.waitForFunction(() => { const g = window.__rh && window.__rh.game; return g && g.veh && g.model && g.convoy && g.s >= 0 && g.busy <= 0 && g.hud; }, null, { timeout: 90000 });
  const m = await page.evaluate(() => {
    const g = window.__rh.game, c = g.coach, v = g.veh, out = { told: [] }, text = () => g.hud.hint.textContent, idle = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; g.busy = 0; g.running = false;
    const stuck = () => { c.stuckT = 9; g.hintCool = 0; v.v.fill(0); g._coach(0.001, { drive: 1 }, 0); const r = g.hud.hint; out.told.push(text()); out.wide = Math.max(out.wide || 0, r.scrollWidth - r.clientWidth, r.getBoundingClientRect().right - 393); };
    g._spawn(300, false, 0); g.s = 300; g.busy = 0; v.tc = "4L"; v.rearLock = v.frontLock = v.sway = true; v.pressure = 2; c.said.length = 0; c.at = null; c.watch(0.016, v, 1, false, 300);
    for (let i = 0; i < 6 && !c.said.includes("mate"); i++) stuck();
    out.said = c.said.slice(); out.armed = g.mateFor !== null; g.toggleConvoy(); g.running = true; window.__rh.hooks = { input: () => idle };
    for (let i = 0; i < 2400 && g.mateFor !== null; i++) { g.hintCool = Math.min(g.hintCool, 1); g.tick(1 / 60); } out.place = text();
    g.toggleStrap(); out.on = g.convoy.strap && g.convoy.pulling; g.hintCool = 0; c.stuckT = 3; g._coach(0.001, { drive: 1 }, 0); out.quiet = text();
    g.s += 13; g.hintCool = 0; g._coach(0.001, { drive: 1 }, 0); out.off = text(); return out;
  });
  console.log(JSON.stringify(m));
  console.log(JSON.stringify(o));
  assert.ok(o.plain < 300, "Back to trail goes back a little when nothing has been tried");
  assert.ok(/^Beaten here without a winch\. (Back|Tow) to trail sets you down just past it\.$/.test(o.text), "the hint says what to do");
  assert.equal(o.said.filter(x => x === "line").length, 3, "after three other lines");
  assert.ok(o.box[0] >= 0 && o.box[1] <= 393 && o.wide <= 1, "the line fits a phone");
  assert.ok(o.past > 404 && o.past < 420, "one press sets the rig down past the spot");
  assert.ok(o.back[0] > 40 && o.back[1] > 0 && o.back[2] < -0.9, "driving the trail back, Back to trail leaves the rig facing back"); assert.ok(o.fwd[1] < 0 && o.fwd[2] > 0.9, "and facing forward when it is driving forward");
  assert.ok(!o.beaten, "and the next spot starts afresh"); assert.ok(o.same === 2 && o.away === 0, "60 m away with the trail position held still is a new place"); assert.deepEqual(errs, []);
  assert.deepEqual(m.said.slice(-2), ["line", "mate"], "one other line, then the convoy rig"); assert.ok(m.armed && /^Ford Bronco.* can pull you out\. Send it ahead with the Convoy key and hold still\.$/.test(m.told[m.told.length - 1]), "asks to send it ahead"); assert.ok(m.wide <= 1, "and that fits a phone");
  assert.ok(/ is in place\. Hook the tow strap\.$/.test(m.place) && m.on, "says when to hook the strap, and it goes on"); assert.ok(/will pull you/.test(m.quiet), "nothing else is called while it pulls"); assert.ok(/^You're through\. Take the strap off\.$/.test(m.off), "and when to take it off");
  console.log("Coach on the phone check passed.");
} finally { await browser.close(); s.close && s.close(); }
process.exit(0);
