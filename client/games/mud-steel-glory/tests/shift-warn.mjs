// Dragging the transfer case knob paints the action lamps amber ("this shift ends your turn") only when the
// engine would end the turn: not while a trapped driver's free obstacle attempt is still owed (engine owed()).
// Run: node client/games/mud-steel-glory/tests/shift-warn.mjs   ("Shift warning check passed.")
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-shiftwarn-"));
const SHOT = process.env.SHOT || "";
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  await page.goto(pathToFileURL(file).href + "?hook=1");
  await page.click("#btn-new");
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  await page.locator('[data-st="NH"]').press("Enter");
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => __msg.g.phase === "play" && !__msg.E.current(__msg.g).cpu);
  // One action left in 2H; trapped (an obstacle state) or free (a trail state).
  const setUp = (trapped) => page.evaluate((trapped) => {
    const { E, g, D } = __msg, p = E.current(g);
    p.at = Object.keys(D.states).find((k) => D.states[k].kind === (trapped ? "obstacle" : "trail"));
    p.mustClear = trapped; p.front = p.rear = p.sway = false; p.tc = "2H"; p.gear = [];
    g.attempt = null; g.t.used = E.limit(g) - 1; g.t.obstacleFailed = false; g.t.fx = {}; g.t.freeMoves = 0;
    __msg.refresh();
  }, trapped);
  const drag = async () => {
    const knob = await page.locator(".tc-knob").first().boundingBox();
    const to = await page.locator(".tc-detent").nth(1).boundingBox();
    await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(knob.x + knob.width / 2 + (to.x + to.width / 2 - knob.x - knob.width / 2) * i / 8, knob.y + knob.height / 2 + (to.y + to.height / 2 - knob.y - knob.height / 2) * i / 8);
    return page.evaluate(() => !!document.querySelector(".warn-end"));
  };
  const release = async () => { await page.mouse.up(); };
  await page.click('.dock-tab[data-tab="rig"]');
  await page.waitForTimeout(SHOT ? 3000 : 500); // (screenshots: let the turn banner clear the rig card's head)
  await setUp(true);
  const trappedWarn = await drag();
  if (SHOT) await page.screenshot({ path: SHOT + "-trapped.png", clip: await page.evaluate(() => { const a = document.querySelector(".dash-lamps").getBoundingClientRect(), b = document.querySelector(".tc-knob").getBoundingClientRect(); const y = Math.min(a.top, b.top) - 10; return { x: 0, y, width: innerWidth, height: Math.max(a.bottom, b.bottom) - y + 10 }; }) });
  const trappedAfter = await page.evaluate(() => { const { E, g } = __msg; return { tc: E.current(g).tc, mine: !E.current(g).cpu, left: E.left(g) }; });
  await release();
  await page.waitForTimeout(300);
  const shifted = await page.evaluate(() => { const { E, g } = __msg, p = g.players[0]; return { tc: p.tc, turn: g.turn, mustClear: p.mustClear }; });
  assert.equal(trappedWarn, false, "trapped with the free attempt owed: the last shift doesn't end the turn, so no amber lamps");
  assert.equal(shifted.turn, 0, "the turn stayed with the trapped driver after the shift");
  // (the shift happened on release: the knob dragged to 4H)
  assert.equal(shifted.tc, "4H");
  void trappedAfter;
  // Free to drive: the last action's shift ends the turn, so the lamps warn.
  await setUp(false);
  const freeWarn = await drag();
  if (SHOT) await page.screenshot({ path: SHOT + "-free.png", clip: await page.evaluate(() => { const a = document.querySelector(".dash-lamps").getBoundingClientRect(), b = document.querySelector(".tc-knob").getBoundingClientRect(); const y = Math.min(a.top, b.top) - 10; return { x: 0, y, width: innerWidth, height: Math.max(a.bottom, b.bottom) - y + 10 }; }) });
  assert.equal(freeWarn, true, "free to drive: the last shift ends the turn, so the lamps warn");
  await page.evaluate(() => document.querySelector(".tc-knob").dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1, isPrimary: true, bubbles: true })));
  await page.mouse.up();
  assert.deepEqual(errors, []);
  console.log("Shift warning check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
