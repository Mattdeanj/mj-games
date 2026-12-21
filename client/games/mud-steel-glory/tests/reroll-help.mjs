// The dice tray's reroll help must only promise fresh rerolls on a next stage when the trail has one. On the last
// stage of a trail (and on a one-stage trail) it used to say "The next stage gets fresh rerolls." once they ran out.
// Run: node client/games/mud-steel-glory/tests/reroll-help.mjs   ("Reroll help check passed.")
//      SHOTS=/tmp/dir also saves the tray at 393x852 on a one-stage trail with no rerolls left.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-rrhelp-"));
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
  // Starts `trail` at `stage` (from 0) in 4H with `left` rerolls left, and reads the tray's help (short and long).
  const help = (state, trail, stage, left) => page.evaluate(({ state, trail, stage, left }) => {
    const { E, g, act, refresh } = __msg, p = E.current(g);
    g.attempt = null; g.claimed[trail] = undefined; delete g.claimed[trail];
    p.at = state; p.doneHere = null; p.tc = "4H"; p.tire = "H"; p.front = false; p.rear = false; p.mustClear = false; p.damage = 0;
    g.t.used = 0; g.t.fx = {};
    const r = act({ type: "attemptTrail", trail });
    if (!r.ok) return { err: r.error };
    const a = g.attempt;
    a.stage = stage;
    a.rerolls = E.rerollsLeft(g) + a.rerolls - left;
    refresh();
    const h = document.querySelector(".tray .tray-help");
    return { short: h.querySelector(".th-short").textContent, long: h.querySelector(".th-long").textContent, left: E.rerollsLeft(g) };
  }, { state, trail, stage, left });
  const cases = [
    // a one-stage trail (Bearwallow, West Virginia)
    ["WV", "t39", 0, 0, { no: /next stage/, long: /^No rerolls left on this trail's only stage\.$/ }],
    ["WV", "t39", 0, 1, { no: /Each stage gets fresh ones/, short: /^Rerolls are free: no action\.$/ }],
    // a two-stage trail (Beasley Knob, Georgia): first stage, then the last
    ["GA", "t12", 0, 0, { short: /^The next stage gets fresh rerolls\.$/, long: /next stage gets fresh ones/ }],
    ["GA", "t12", 0, 1, { short: /Each stage gets fresh ones\./ }],
    ["GA", "t12", 1, 0, { no: /next stage/, long: /^No rerolls left on this trail's last stage\.$/ }],
  ];
  if (process.env.SHOTS) {
    await help("WV", "t39", 0, 0);
    await page.click(".tray .roll-why"); // the help sits under "Why?"
    await page.locator(".tray .tray-help").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.SHOTS, "reroll-help-last-stage.png") });
  }
  for (const [state, trail, stage, left, want] of cases) {
    const got = await help(state, trail, stage, left);
    assert.ok(!got.err, `${trail}: ${got.err}`);
    assert.equal(got.left, left, `${trail} stage ${stage + 1}: rerolls left`);
    const where = `${trail} stage ${stage + 1}, ${left} left: short "${got.short}" long "${got.long}"`;
    if (want.no) assert.ok(!want.no.test(got.short) && !want.no.test(got.long), where);
    if (want.short) assert.match(got.short, want.short, where);
    if (want.long) assert.match(got.long, want.long, where);
  }
  assert.deepEqual(errors, []);
  console.log("Reroll help check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
