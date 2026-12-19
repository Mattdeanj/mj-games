// Exercise the portable game with real keyboard, pointer and canceled touch input.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-rig-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch:true, viewport:{width:393,height:852} });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.context().setOffline(true);
  await page.addInitScript(() => { localStorage.setItem("msg-tips","9"); localStorage.setItem("msg-mute","1"); });
  await page.goto(pathToFileURL(file).href + "?hook=1");
  await page.click("#btn-new");
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  await page.locator('[data-st="NH"]').press("Enter");
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => __msg.g.phase === "play" && !__msg.E.current(__msg.g).cpu);
  await page.click('.dock-tab[data-tab="rig"]');
  await page.waitForTimeout(500);
  const state = () => page.evaluate(() => {
    const g = __msg.g, p = __msg.E.current(g);
    return [g.t.used,p.tc,p.tire,p.front,p.mode];
  });
  const knob = page.locator(".tc-knob");
  const gauge = page.locator(".gauge");
  const cdp = await page.context().newCDPSession(page);
  async function cancel(a,b) {
    const r = await page.locator(".dash-svg").boundingBox();
    const point = ([x,y]) => ({ x:r.x+x*r.width/900, y:r.y+y*r.height/684 });
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", {type,touchPoints:pts});
    await touch("touchStart",[point(a)]);
    await touch("touchMove",[point(b)]);
    await touch("touchCancel",[]);
    await page.waitForTimeout(450);
  }
  const initial = await state();
  await cancel([101,134],[205,276]);
  assert.deepEqual(await state(),initial);
  assert.equal(await knob.locator("text").textContent(),"2H");
  assert.match(await knob.evaluate(el=>el.style.transform), /101px, 134px/);
  await cancel([720,110],[544,108]);
  assert.deepEqual(await state(),initial);
  assert.equal(await gauge.locator(".needle").evaluate(el=>el.style.transform),"rotate(52deg)");
  // Tap the physical switch even though Playwright correctly considers it disabled.
  const front = page.locator(".sw").first();
  assert.equal(await front.getAttribute("aria-disabled"), "true");
  const locked = await front.boundingBox();
  await page.touchscreen.tap(locked.x + locked.width / 2, locked.y + locked.height / 2);
  assert.deepEqual(await state(),initial);
  await page.locator(".tc-detent").nth(1).tap();
  await page.waitForTimeout(450);
  assert.equal((await state())[1],"4H");
  assert.match(await knob.evaluate(el=>el.style.transform), /205px, 276px/);
  await page.locator(".sw").first().press("Space");
  assert.equal((await state())[3],true);
  await gauge.press("ArrowLeft");
  assert.equal(await gauge.getAttribute("aria-valuetext"), "Medium");
  assert.equal(await gauge.getAttribute("aria-valuenow"), "2");
  assert.equal((await state())[0],3);
  // Give the current player enough remaining actions to test a mode change.
  await page.evaluate(() => { __msg.g.t.used=0; __msg.refresh(); });
  await page.locator('.terr-hit[aria-label="Rock"]').tap();
  assert.equal((await state())[4],"rock");
  await page.locator('.terr-hit[aria-label="Rock"]').tap();
  assert.equal((await state())[0],1);
  // Terrain keys: one Tab stop (the picked one); arrows move focus without spending an action; Enter picks.
  await page.evaluate(() => { __msg.g.t.used=0; __msg.refresh(); });
  assert.equal(await page.locator('.terr-hit[tabindex="0"]').count(), 1);
  assert.equal(await page.locator('.terr-hit[tabindex="0"]').getAttribute("aria-label"), "Rock");
  await page.locator('.terr-hit[aria-label="Rock"]').focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Auto");
  assert.equal((await state())[4],"rock");
  await page.keyboard.press("Enter");
  assert.equal((await state())[4],"auto");
  await page.evaluate(() => { localStorage.setItem("msg-calm","1"); window.MSG_REDUCED = true; window.dispatchEvent(new Event("msg-motion")); });
  await knob.press("ArrowUp");
  assert.match(await knob.evaluate(el=>el.style.transform), /101px, 134px/);
  assert.equal((await state())[3],false);
  // A rejected input must leave the original setting displayed.
  await page.evaluate(() => {
    const m = window.__msg;
    const dash = MSGDash.create(() => ({ok:false}));
    document.body.replaceChildren(dash.el);
    dash.update(m.g, m.E.current(m.g));
  });
  const box = await page.locator(".dash-svg").boundingBox();
  await page.touchscreen.tap(box.x + box.width * 544/900, box.y + box.height * 108/684);
  assert.equal(await gauge.locator(".needle").evaluate(el=>el.style.transform), "rotate(0deg)");
  await knob.press("ArrowDown");
  assert.equal(await knob.locator("text").textContent(), "2H");
  assert.deepEqual(errors,[]);
  console.log("Dashboard pointer cancellation, locked controls, taps, keyboard and reduced motion passed.");
} finally {
  await browser.close();
  rmSync(tmp, {recursive:true, force:true});
}
