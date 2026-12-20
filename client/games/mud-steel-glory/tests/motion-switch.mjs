// Reduce Motion switched on (or off) on the device while a game is open: the dice tray's trail run and the rig
// card's transfer case knob must follow it at once. They read the setting only when the page loaded, so after turning
// Reduce Motion on mid-game the rig still drove along the trail strip and the knob still slid.
// Run: node client/games/mud-steel-glory/tests/motion-switch.mjs   ("Motion switch check passed.")
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-motion-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 393, height: 852 }, reducedMotion: "no-preference" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  await page.goto(pathToFileURL(file).href + "?hook=1");
  await page.click("#btn-new");
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  await page.locator('[data-st="NH"]').press("Enter");
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => __msg.g.phase === "play" && !__msg.E.current(__msg.g).cpu);
  await page.evaluate(() => {
    window.__runs = 0; window.__slides = 0;
    const run = window.MSGTrailMotion;
    window.MSGTrailMotion = function () { window.__runs += 1; return run.apply(this, arguments); };
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = function (fn) { window.__slides += 1; return raf.call(window, fn); };
  });
  // The transfer case knob: with motion it slides, so right after the shift it is still where it was.
  const knob = (to) => page.evaluate(async (to) => {
    __msg.g.t.used = 0;
    const el = () => document.querySelector(".tc-knob");
    const r = __msg.act({ type: "shift", to });
    const now = el() && el().style.transform;
    await new Promise((done) => setTimeout(done, 900));
    return { slides: now !== (el() && el().style.transform) ? 1 : 0, ok: r && r.ok, now };
  }, to);
  const media = async (reducedMotion) => { await page.emulateMedia({ reducedMotion }); await page.waitForTimeout(150); };
  await page.waitForTimeout(300);
  await media("reduce");
  const knobReduced = await knob("4L");
  await page.waitForTimeout(400);
  await media("no-preference");
  const knobMoving = await knob("4H");
  await page.waitForTimeout(600);
  assert.ok(knobMoving.slides > 0, "with motion on, the transfer case knob slides (test sanity) " + JSON.stringify(knobMoving));
  assert.equal(knobReduced.slides, 0, "after Reduce Motion was turned on, the transfer case knob still slid");
  // A trail: stage 1 passed with motion on (the rig drives along the strip), stage 2 after turning Reduce Motion on.
  const pass = () => page.evaluate(() => {
    const { g, act } = __msg;
    window.__runs = 0; g.t.used = 0;
    if (!g.attempt) { const r = act({ type: "attemptTrail", trail: "t35" }); if (!g.attempt) return JSON.stringify(r) + " " + __msg.E.current(g).name + " turn " + g.turn + " ev " + JSON.stringify(window.__lastEv || null); }
    g.attempt.dice.forEach((d) => { d.value = d.sides; });
    g.attempt.target = 1; // a sure pass, well clear (no close-call damage)
    window.__lastEv = act({ type: "commit" });
    return window.__runs;
  });
  const started = await page.evaluate(() => {
    const { E, g, act } = __msg, p = E.current(g);
    p.at = "UT"; p.tc = "4H"; p.damage = 0; p.mustClear = false; g.t.used = 0;
    act({ type: "attemptTrail", trail: "t35" });
    return !!g.attempt;
  });
  assert.ok(started, "the trail attempt started");
  const runsMoving = await pass();
  await page.waitForTimeout(1700);
  await media("reduce");
  const runsReduced = await pass();
  assert.ok(typeof runsReduced === "number", "stage 2 attempt started: " + runsReduced);
  assert.ok(runsMoving > 0, "with motion on, passing a stage drives the rig along the strip (test sanity)");
  assert.equal(runsReduced, 0, "after Reduce Motion was turned on, the trail run still played");
  assert.deepEqual(errors, []);
  console.log("Motion switch check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
