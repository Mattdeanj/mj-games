// node tests/tips.mjs
// Settings, Tips and Announcements: each switch takes its own kind of line off the driving screen, is remembered, and
// leaves the lines a driver needs (the answer to a key, a result that was asked for). Prints "Tips check passed."
// SHOT=dir keeps pictures of the Settings rows.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const [view, W, H, touch] of [["phone", 393, 852, true], ["phone-side", 852, 393, true], ["desktop", 1280, 800, false]]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: process.env.SHOT ? 2 : 1, isMobile: touch, hasTouch: touch });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  const open = async () => {
    await page.goto(s.url + "?trail=t34&rig=jeep-wrangler-jl&gear=winch&hook=1");
    await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
    await page.evaluate(() => { window.__rh.game.running = false; });      // the checks take the steps themselves
  };
  // what is on the screen after each of: coming up to the first obstacle, being stuck, clearing the obstacle, pressing a key
  const drive = () => page.evaluate(() => {
    const g = window.__rh.game, h = g.hud, out = {}, idle = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
    const wipe = () => { h.hint.classList.remove("show"); h.banner.classList.remove("show"); h.hintT = 0; h.lastHint = ""; };
    const read = () => ({ hint: h.hint.classList.contains("show") ? h.hint.textContent : "", banner: h.banner.classList.contains("show") ? h.banner.textContent : "" });
    const pass = to => { g._spawn(to, true); g.s = to; g.pi = g.world.nearestOnPath(g.veh.p[0], g.veh.p[2], -1, 90); wipe(); g.tick(1 / 60); return read(); };
    const o = g.world.obstacles[0]; g.obNext = 0; g.obTold = -1; g.obState.length = 0;
    out.near = pass(o.s0 - 20); out.past = pass(o.s1 + 8);
    wipe(); g.hintCool = 0; g.coach.said.length = 0; g.coach.stuckT = 4; g.coach.slowT = 0; g.veh.tc = "2H"; g._coach(1 / 60, { ...idle, drive: 1 }, 0); out.stuck = read();
    wipe(); g.setTC("4H"); g.setTC("2H"); out.key = read(); wipe(); return out;
  });
  const set = async (key, label) => {
    await page.evaluate(() => { const g = window.__rh.game; g.running = true; if (!g.paused) g.togglePause(); });
    const b = page.locator(`.row[data-set="${key}"] button`, { hasText: label }); await b.scrollIntoViewIfNeeded(); if (touch) await b.tap(); else await b.click();
    assert.equal(await b.getAttribute("aria-pressed"), "true", view + ": " + key + " " + label + " is lit");
    if (process.env.SHOT && key === "news") await page.screenshot({ path: process.env.SHOT + "/tips-" + view + ".png" });
    await page.evaluate(() => { const g = window.__rh.game; g.togglePause(); g.running = false; });
  };
  await open(); let r = await drive();
  assert.ok(r.near.hint && r.near.banner && r.past.hint && r.stuck.hint && r.key.hint, view + ": everything shows to begin with " + JSON.stringify(r));
  // a message that takes longer to read than a line may stay (3.5 s) comes a sentence or two at a time: all of it, each part long enough, and a new message ends it
  const long = await page.evaluate(() => { const h = window.__rh.game.hud, dt = 1 / 30, out = { one: [] }; let was = "", n = 0;
    const text = "Full stick sprints. Tap Jump, then tap it again in the air to fly. Hold Up and Down for height, tap Boost to go fast. Hold Laser to shoot, and slide on it to aim."; h.hintT = 0; h.say(text, 8);
    for (let i = 0; i < 600 && h.hint.classList.contains("show"); i++) { const now = h.hint.textContent, r = h.hint.getBoundingClientRect(); if (now !== was) { out.one.push({ text: now, secs: 0, high: Math.round(r.height), off: r.left < 0 || r.right > innerWidth }); was = now; } out.one[out.one.length - 1].secs += dt; h.frame(dt); n++; }
    h.say(text, 8); h.say("Front locker on.", 2); for (let i = 0; i < 120; i++) h.frame(dt); out.after = h.hint.classList.contains("show"); out.last = h.hint.textContent; out.all = text; return out; });
  assert.equal(long.one.map(q => q.text).join(" "), long.all, view + ": all of it is shown"); assert.ok(long.one.length > 1 && long.one.every(q => q.text.length <= 82 && q.text.length / q.secs < 24 && q.secs < 3.6 && !q.off), view + ": a readable part at a time " + JSON.stringify(long.one)); assert.ok(!long.after && long.last === "Front locker on.", view + ": a newer message ends it");
  await set("tips", "Off"); r = await drive();
  assert.ok(!r.near.hint && !r.stuck.hint, view + ": no tips " + JSON.stringify(r)); assert.ok(r.near.banner && r.past.hint && r.key.hint, view + ": the rest stays " + JSON.stringify(r));
  await set("tips", "On"); await set("news", "Off"); r = await drive();
  assert.ok(!r.near.banner && !r.past.hint, view + ": no announcements " + JSON.stringify(r)); assert.ok(r.near.hint && r.stuck.hint && r.key.hint, view + ": the tips stay " + JSON.stringify(r));
  await set("tips", "Off"); await open(); r = await drive();      // remembered by the next visit
  assert.ok(!r.near.hint && !r.near.banner && !r.past.hint && !r.stuck.hint, view + ": both off after a reload " + JSON.stringify(r)); assert.ok(r.key.hint, view + ": a key still answers");
  assert.deepEqual(errs, []); console.log("ok   " + view); await ctx.close();
}
await browser.close(); s.close && s.close(); console.log("Tips check passed."); process.exit(0);
