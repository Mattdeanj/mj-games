// Confirm profile compatibility, local finish recording and passport navigation.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-passport-"));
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
  const profile=await page.evaluate(()=>{
    const {g,winScreen}=__msg;
    localStorage.setItem("msg-profile",JSON.stringify({games:2,wins:1,points:18,badges:["t8"],recorded:[]}));
    const me=g.players.find(p=>!p.cpu), other=g.players.find(p=>p.cpu);
    me.rig="jeep-wrangler-jl"; me.badges=["t8","t34"]; me.score=19;
    g.phase="over"; g.winner=me.id; g.round=12;
    winScreen(); winScreen();
    other.cpu=false; g.round++;
    winScreen();
    return JSON.parse(localStorage.getItem("msg-profile"));
  });
  assert.deepEqual([profile.games,profile.wins,profile.points],[3,2,37]);
  assert.deepEqual(profile.badges,["t8","t34"]);
  assert.equal(profile.passport.trips.length,1);
  assert.equal(profile.passport.first.t8,undefined);
  assert.equal(profile.passport.first.t34.rig,"jeep-wrangler-jl");
  assert.match(profile.passport.first.t34.day,/^\d{4}-\d+-\d+$/);
  await page.click("#sheet .close");
  await page.click("#btn-menu");
  await page.getByRole("button",{ name:"Home",exact:true }).click();
  await page.reload();
  await page.click("#btn-garage");
  assert.equal(await page.locator("#sheet .badge").count(),40);
  await page.locator(".patch-open").first().click();
  assert.match(await page.locator(".page-notes").innerText(),/without a dated entry/);
  await page.keyboard.press("ArrowRight");
  assert.match(await page.locator(".page-rig").innerText(),/Wrangler/);
  assert.equal(await page.locator(".page-stages li").count(),5);
  await page.click(".page-patch");
  assert.ok(await page.locator(".expanded .page-patch").isVisible());
  await page.keyboard.press("Escape");
  await page.waitForSelector(".patch-view",{state:"detached"});
  assert.equal(await page.locator(".patch-open:focus").count(),1);
  await page.emulateMedia({reducedMotion:"reduce"});
  for (const [width,height] of [[393,852],[393,660],[852,393],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.click(".passport-nav button:nth-child(2)");
    assert.equal(await page.locator(".medals li:visible").count(),7);
    await page.click(".passport-nav button:nth-child(3)");
    await page.locator(".trip-log details button").last().click();
    assert.equal(await page.locator(".ink-mark").evaluate(n=>getComputedStyle(n).animationName),"none");
    const fits=await page.evaluate(()=>[...document.querySelectorAll(".patch-view button")].every(n=>{
      const r=n.getBoundingClientRect();
      return r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
    }));
    assert.ok(fits,width+"x"+height);
    await page.keyboard.press("Escape");
    await page.click(".passport-nav button:first-child");
    await page.locator(".patch-preview").first().click();
    assert.equal(await page.locator(".ink-mark.earned").count(),0);
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(errors,[]);
  console.log("Legacy badges, duplicate finishes, pass-and-play exclusion, four layouts and reduced motion passed.");
} finally {
  await browser.close();
  rmSync(tmp,{recursive:true,force:true});
}
