// Verify public discoveries and replay timing on the portable game.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-journey-"));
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
  await page.evaluate(() => {
    const {E,g,refresh}=__msg, p=E.current(g);
    p.at="CO"; p.mustClear=p.front=p.rear=false; p.tc="2H";
    g.obstacles.WY.revealed=false;
    delete p.peeked.WY;
    g.t.used=0;
    refresh();
  });
  await page.evaluate(()=>{
    const {g,E,refresh}=__msg, p=E.current(g);
    p.peeked.WY={...g.obstacles.WY};
    refresh();
  });
  assert.equal(await page.locator(".field-find,.reveal-ring").count(),0);
  await page.waitForSelector(".travel-trace",{state:"detached"});
  const moved=await page.evaluate(()=>{
    const {act,g}=__msg;
    const result=act({type:"move",to:"WY"});
    return [result.ok,g.obstacles.WY.revealed,document.querySelectorAll(".travel-trace circle").length];
  });
  assert.deepEqual(moved,[true,true,10]);
  assert.match(await page.locator(".field-find").innerText(),/Wyoming/);
  await page.waitForSelector(".travel-trace",{state:"detached"});
  const snapshot=await page.evaluate(()=>{
    const {g,E,winScreen}=__msg, p=E.current(g), q=g.players.find(i=>i.cpu);
    p.path=["NH","VT","NY","PA"]; p.pathR=[0,1,1,2]; p.at="PA";
    q.path=["VA","MD","PA"]; q.pathR=[0,1,2]; q.at="PA";
    p.badges=["t26"]; p.score=5; q.badges=["t16"]; q.score=2;
    g.phase="over"; g.winner=p.id; g.round=2;
    g.claimLog=[{player:q.id,state:"MD",round:1,trail:"t16"},{player:p.id,state:"PA",round:2,trail:"t26"}];
    winScreen();
    return JSON.stringify(g);
  });
  assert.equal(await page.locator(".finish-map .canada,.finish-map .mexico").count(),2);
  assert.equal(await page.locator(".fm-claim").count(),2);
  const distance=await page.evaluate(()=>{
    const [a,b]=[...document.querySelectorAll(".fm-end")].map(n=>n.getBoundingClientRect());
    return Math.hypot(a.x-b.x,a.y-b.y)/a.width;
  });
  assert.ok(distance>=1);
  await page.click(".rp-expand");
  const play=page.locator(".replay button").first(), range=page.locator(".replay input");
  await play.click();
  await page.waitForSelector(".finish-map.tracing");
  await play.click();
  const frozen=await page.locator(".finish-map").innerHTML();
  await page.waitForTimeout(250);
  assert.equal(await page.locator(".finish-map").innerHTML(),frozen);
  await range.fill("0");
  await range.dispatchEvent("input");
  assert.equal(await page.locator(".fm-claim").count(),0);
  assert.deepEqual(await page.locator(".rp-scores strong").allTextContents(),["0 pts","0 pts"]);
  await range.fill("1");
  await range.dispatchEvent("input");
  assert.equal(await page.locator(".fm-claim").count(),1);
  assert.match(await page.locator(".rp-label").innerText(),/Wolf Den Run/);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.click(".rp-rate");
  await play.click();
  await page.waitForFunction(()=>document.querySelector(".replay input").value==="2");
  assert.equal(await page.locator(".finish-map.tracing").count(),0);
  await page.waitForFunction(()=>document.querySelector(".replay button").textContent.includes("Replay"));
  assert.equal(await page.evaluate(()=>JSON.stringify(__msg.g)),snapshot);
  for (const [width,height] of [[393,852],[393,660],[852,393],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(350);
    assert.ok(await page.locator(".replay-theater :is(button,input):visible").evaluateAll(nodes=>nodes.length===4 && nodes.every(n=>{
      const r=n.getBoundingClientRect();
      return r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
    })),width+"x"+height);
  }
  await page.keyboard.press("Escape");
  await page.waitForSelector(".replay-theater",{state:"detached"});
  assert.ok(await page.locator("#sheet .rp-expand").isVisible());
  assert.deepEqual(errors,[]);
  console.log("Private peeks, discoveries, shared stops, scrub, pause, speed, motion settings and four replay layouts passed.");
} finally {
  await browser.close();
  rmSync(tmp,{recursive:true,force:true});
}
