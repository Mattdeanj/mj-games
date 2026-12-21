// With Gas Cans working, the turn stays open at 0 actions while free moves are left (engine owed()).
// The rig card's head then says "3 free moves", not "0 actions", and its lamps read the free moves too.
// Run: node client/games/mud-steel-glory/tests/gas-cans-rig.mjs   ("Gas Cans rig check passed.")
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-gas-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 393, height: 852 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  await page.goto(pathToFileURL(file).href + "?hook=1");
  await page.click("#btn-new");
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  await page.locator('[data-st="NH"]').press("Enter");
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => __msg.g.phase === "play" && !__msg.E.current(__msg.g).cpu);
  const read = () => page.evaluate(() => ({ b: document.querySelector(".rig-head b").textContent, label: document.querySelector(".dash-lamps").getAttribute("aria-label") }));
  const r = await page.evaluate(() => {
    const { E, g, act } = __msg, p = E.current(g);
    p.mustClear = false; p.front = p.rear = false; p.gear = ["gas-cans"];
    act({ type: "play", card: "gas-cans" });
    let n = 0; while (E.left(g) > 0 && n++ < 10) act({ type: "tire", to: p.tire === "M" ? "L" : "M" });
    return { left: E.left(g), mine: E.current(g).id === p.id };
  });
  assert.deepEqual(r, { left: 0, mine: true }, "the turn waits at 0 actions with Gas Cans moves left");
  const zero = await read();
  assert.equal(zero.b, "3 free moves");
  assert.equal(zero.label, "0 of 6 actions left, plus 3 free moves");
  const moved = await page.evaluate(() => { const { E, g, act, D } = __msg, p = E.current(g); const to = D.states[p.at].adj.find((n) => D.states[n].kind === "trail") || D.states[p.at].adj[0]; const r = act({ type: "move", to }); return { ok: r.ok, error: r.error || null, free: g.t.freeMoves }; });
  assert.deepEqual(moved, { ok: true, error: null, free: 1 }, "a free move");
  await page.waitForTimeout(400);
  const one = await read();
  assert.equal(one.b, "2 free moves");
  assert.deepEqual(errors, []);
  console.log("Gas Cans rig check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
