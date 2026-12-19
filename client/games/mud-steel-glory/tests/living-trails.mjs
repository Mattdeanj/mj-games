// Check recovery events through the offline game, including the last stage.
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
  const pull = async trail => page.evaluate(id => {
    const { E,g,act,refresh }=__msg, p=E.current(g);
    if (id) {
      p.at=E.trailById(id).state;
      p.mustClear=false;
      g.t.used=0;
      refresh();
      if (!act({type:"attemptTrail",trail:id}).ok) throw Error("Cannot start trail");
    }
    p.gear=["winch"];
    g.attempt.target=1000;
    if (!act({type:"commit",save:"winch"}).ok) throw Error("Recovery failed");
    return [p.gear.length,g.attempt?.stage,g.t.used];
  },trail);
  assert.deepEqual(await pull("t28"),[0,1,1]);
  await page.waitForSelector(".tray .trail-spray");
  await page.evaluate(()=>__msg.refresh());
  await page.waitForSelector(".tray .trail-spray");
  await page.waitForSelector(".tray .trail-spray",{state:"detached",timeout:5000});
  assert.deepEqual(await pull(null),[0,undefined,1]);
  await page.waitForSelector(".cer-art.crossing .trail-spray");
  const button=page.locator(".ceremony button");
  const before=await button.boundingBox();
  await page.waitForSelector(".cer-art .run-scene",{state:"hidden",timeout:5000});
  assert.deepEqual(await button.boundingBox(),before);
  // The badge fades in after the crossing; wait for its own animation to end, not just the scene to hide
  // (read mid-fade it was 0.98-0.9999 on a slow machine).
  assert.equal(await page.locator(".cer-art .badge").evaluate(async n=>{await Promise.all(n.getAnimations().map(a=>a.finished.catch(()=>{})));return getComputedStyle(n).opacity;}),"1");
  await button.click();
  await page.evaluate(()=>{
    const {E,g,act}=__msg, p=E.current(g);
    p.at="WY"; p.mustClear=true; p.gear=["winch"]; g.obstacles.WY.revealed=true;
    act({type:"attemptObstacle"});
    g.attempt.target=1000;
    act({type:"commit",save:"winch"});
  });
  await page.waitForSelector(".stamp.rescue .trail-spray");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForSelector(".trail-spray",{state:"detached"});
  assert.deepEqual(errors,[]);
  console.log("Mid-trail recovery, tray redraw, claim transition, obstacle winch and reduced motion passed.");
} finally {
  await browser.close();
  rmSync(tmp,{recursive:true,force:true});
}
