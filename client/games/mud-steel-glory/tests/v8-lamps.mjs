// Both V8 Swaps in one turn (two of each card are dealt, so one hand can hold both): 2H's 6 actions plus 4 is 10.
// The rig card's lamps must show all 10, one going out per action, and stay inside the rig card's head.
// Run: node client/games/mud-steel-glory/tests/v8-lamps.mjs   ("V8 lamps check passed.")   SHOT=dir for screenshots
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-v8-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  for (const [w, h, mobile] of [[393, 852, true], [393, 660, true], [852, 393, true], [1280, 800, false]]) {
    const page = await browser.newPage({ hasTouch: mobile, isMobile: mobile, viewport: { width: w, height: h } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
    await page.goto(pathToFileURL(file).href + "?hook=1");
    await page.click("#btn-new");
    await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
    await page.locator('[data-st="NH"]').press("Enter");
    await page.click("#sheet .key-amber");
    await page.waitForFunction(() => __msg.g.phase === "play" && !__msg.E.current(__msg.g).cpu);
    const read = () => page.evaluate(() => {
      const bar = document.querySelector(".dash-lamps"), head = document.querySelector(".rig-head");
      const shown = [...bar.children].filter((l) => getComputedStyle(l).display !== "none");
      const hb = head.getBoundingClientRect();
      return {
        shown: shown.length, on: shown.filter((l) => l.classList.contains("on")).length,
        b: head.querySelector("b").textContent, label: bar.getAttribute("aria-label"),
        inside: shown.every((l) => { const r = l.getBoundingClientRect(); return r.left >= hb.left - 0.5 && r.right <= hb.right + 0.5; }),
        clip: [head, head.querySelector("b")].some((e) => e.scrollWidth > e.clientWidth + 1),
      };
    });
    await page.evaluate(() => {
      const { E, g, act } = __msg, p = E.current(g);
      if (p.tc !== "2H") act({ type: "shift", to: "2H" });
      g.t.used = 0; p.gear = ["v8-swap", "v8-swap"];
      act({ type: "play", card: "v8-swap" }); act({ type: "play", card: "v8-swap" });
    });
    if (await page.locator('.dock-tab[data-tab="rig"]').isVisible()) await page.click('.dock-tab[data-tab="rig"]');
    await page.waitForTimeout(2600); // the round banner fades
    const ten = await read();
    if (process.env.SHOT) await page.locator(".rig-head").screenshot({ timeout: 5000, path: join(process.env.SHOT, `v8-lamps-${w}x${h}.png`) }).catch(() => page.screenshot({ path: join(process.env.SHOT, `v8-lamps-${w}x${h}-page.png`) }));
    const where = `${w}x${h}`;
    assert.equal(ten.label, "10 of 10 actions left", where);
    assert.equal(ten.b, "10 actions", where);
    assert.deepEqual([ten.shown, ten.on], [10, 10], `${where}: 10 lamps, all lit`);
    assert.ok(ten.inside && !ten.clip, `${where}: lamps and text inside the rig card's head`);
    await page.evaluate(() => { const { act, E, g } = __msg, p = E.current(g); act({ type: "tire", to: p.tire === "M" ? "L" : "M" }); act({ type: "tire", to: p.tire === "M" ? "L" : "M" }); });
    await page.waitForTimeout(300);
    const eight = await read();
    assert.deepEqual([eight.shown, eight.on, eight.label], [10, 8, "8 of 10 actions left"], `${where}: two actions spent`);
    assert.deepEqual(errors, [], where);
    await page.close();
  }
  console.log("V8 lamps check passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
