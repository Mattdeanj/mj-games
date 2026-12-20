// A die picked for a reroll that a mid-roll rig change then takes away (a locker switched off, fewer tires
// aired down, a terrain mode change) must not leave the Reroll key armed for nothing: pressing it used to
// spend one of the stage's rerolls and roll no die. Also checks the engine refuses a reroll that names no
// die it can roll (the bump die, ids not in the roll), so a reroll is never spent for nothing.
// Run: node client/games/mud-steel-glory/tests/stale-pick.mjs   ("Stale pick check passed.")
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-stale-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 393, height: 852 } });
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
  const r = await page.evaluate(() => {
    const { E, g, act, refresh } = __msg, p = E.current(g);
    p.at = "UT"; p.tc = "4H"; p.tire = "H"; p.front = true; p.rear = false; p.mustClear = false; p.damage = 0;
    g.t.used = 0;
    act({ type: "attemptTrail", trail: "t34" });
    const front = g.attempt.dice.find((d) => d.src === "front");
    const key = document.querySelector(`.die[aria-label^="Front"]`) || [...document.querySelectorAll(".die")].find((b) => /front/i.test(b.getAttribute("aria-label") || ""));
    key.click();
    const armedBefore = !document.querySelector(".rr-key").disabled;
    act({ type: "locker", which: "front" }); // the picked die goes with the locker
    refresh && refresh();
    const gone = !g.attempt.dice.some((d) => d.id === front.id);
    const rr = document.querySelector(".rr-key");
    const armedAfter = !rr.disabled;
    const rerollsBefore = g.attempt.rerolls;
    if (armedAfter) rr.click();
    return { armedBefore, gone, armedAfter, rerollsBefore, rerollsAfter: g.attempt.rerolls, label: rr.textContent };
  });
  assert.ok(r.armedBefore, "picking the front locker's die arms Reroll");
  assert.ok(r.gone, "switching the locker off takes its die away");
  assert.equal(r.armedAfter, false, `Reroll still armed after its die was taken away ("${r.label}")`);
  assert.equal(r.rerollsAfter, r.rerollsBefore, "no reroll spent");
  // The engine on its own (online, the server applies it).
  const e = await page.evaluate(() => {
    const { E, g } = __msg, a = g.attempt, copy = JSON.parse(JSON.stringify(g));
    copy.attempt.dice.push({ id: 999, src: "bump", sides: 8, value: 3, fresh: false }); copy.attempt.bumped = true;
    const was = copy.attempt.rerolls;
    return [E.apply(copy, { type: "reroll", dice: [999] }).error, E.apply(copy, { type: "reroll", dice: [12345] }).error,
      E.apply(copy, { type: "reroll", dice: String(a.dice[0].id) }).error, copy.attempt.rerolls === was];
  });
  assert.ok(e[0] && e[1] && e[2], "the engine refuses a reroll naming no die it can roll: " + JSON.stringify(e));
  assert.ok(e[3], "and spends no reroll");
  assert.deepEqual(errors, []);
  console.log("Stale pick check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
