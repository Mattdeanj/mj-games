// The dice tray's "Why?" help in 2H must fit the roll it explains: on a trail "Shift to 4H or 4L for rerolls on
// every stage", on an obstacle (one roll, no stages) "for rerolls on this obstacle". It used to say "every stage"
// on obstacles too.
// Run: node client/games/mud-steel-glory/tests/twoh-help.mjs   ("2H help check passed.")
//      SHOTS=/tmp/dir also saves the tray at 393x852 on an obstacle in 2H with Why? open.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-2h-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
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
  // Starts a roll in 2H with no rerolls (no Re-Gear Kit) and reads the tray's long help line.
  const help = (kind) => page.evaluate((kind) => {
    const { E, g, act, refresh } = __msg, p = E.current(g);
    g.attempt = null; g.t.used = 0; g.t.fx = {}; g.t.obstacleFailed = false;
    p.tc = "2H"; p.front = false; p.rear = false; p.sway = false; p.damage = 0;
    if (kind === "obstacle") { p.at = Object.keys(g.obstacles).find((s) => g.obstacles[s]) ; p.mustClear = true; act({ type: "attemptObstacle" }); }
    else { p.at = "UT"; p.mustClear = false; act({ type: "attemptTrail", trail: "t34" }); }
    refresh();
    const why = document.querySelector(".tray .roll-why");
    if (why && why.getAttribute("aria-expanded") !== "true") why.click();
    return { kind: g.attempt && g.attempt.kind, rerolls: E.rerollsLeft(g), text: (document.querySelector(".tray .tray-help .th-long") || {}).textContent };
  }, kind);
  const trail = await help("trail");
  assert.equal(trail.kind, "trail"); assert.equal(trail.rerolls, 0);
  assert.equal(trail.text, "No rerolls in 2H. Shift to 4H or 4L for rerolls on every stage.");
  const obstacle = await help("obstacle");
  assert.equal(obstacle.kind, "obstacle"); assert.equal(obstacle.rerolls, 0);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "twoh-obstacle-help.png") });
  assert.equal(obstacle.text, "No rerolls in 2H. Shift to 4H or 4L for rerolls on this obstacle.");
  assert.deepEqual(errors, []);
  console.log("2H help check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
