// Verify the atlas on the self-contained build with the network disabled.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-atlas-"));
try {
  const file = join(tmp, "game.html");
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../../tools/msg-single.mjs", import.meta.url)), file]);
  const page = await browser.newPage({ hasTouch:true, viewport:{width:393,height:852} });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.context().setOffline(true);
  await page.addInitScript(() => { localStorage.setItem("msg-tips","9"); localStorage.setItem("msg-mute","1"); });
  await page.goto(pathToFileURL(file).href + "?hook=1");
  assert.equal(await page.locator(".hp-frame .canada,.hp-frame .mexico").count(),2);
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
  const state=k=>page.locator('[data-st="'+k+'"]');
  const location=()=>page.evaluate(()=>__msg.E.current(__msg.g).at);
  const bar=page.locator("#go-bar");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.click("#map-zoom");
  assert.equal(await page.locator("#map .st").count(),48);
  // Real land samples on the projected board, plus water in the Gulf of
  // California and Lake Superior. No neighbour is a destination.
  const context=await page.evaluate(()=>{
    const svg=document.querySelector("#map");
    const hit=(x,y)=>{
      const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());
      const n=document.elementFromPoint(p.x,p.y);
      n.dispatchEvent(new MouseEvent("click",{clientX:p.x,clientY:p.y,bubbles:true}));
      return n.classList.contains("canada")?"CA":n.classList.contains("mexico")?"MX":"water";
    };
    return [hit(400,20),hit(305,540),hit(195,567),hit(655,95)];
  });
  assert.deepEqual(context,["CA","MX","water","water"]);
  assert.equal(await bar.count(),0);
  assert.equal(await location(),"CO");
  await page.click("#atlas-return");
  assert.ok(await page.isVisible("#map-zoom"));
  for (const [width,height] of [[393,852],[393,660],[852,393],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.click("#atlas-guide"); await page.click("#sheet .tb-find");
    const search=page.locator(".trail-search");
    await search.fill("UT");
    assert.equal(await page.locator(".atlas-count").textContent(),"5 trails");
    assert.match(await page.locator(".shelf-h:visible").innerText(),/5$/);
    await page.selectOption(".atlas-find select","N");
    assert.equal(await page.locator(".atlas-count").textContent(),"No matching trails");
    await page.click(".atlas-find button");
    await search.fill("Pritchett");
    await page.locator(".guide .bcard-key:visible").press("Enter");
    await bar.waitFor();
    assert.equal(await location(),"CO");
    assert.equal(await page.locator(".go-go:focus").count(),1);
    assert.equal(await page.locator(".route").evaluate(n=>getComputedStyle(n).animationName),"none");
    assert.ok(await page.locator("#go-bar button,#atlas-guide").evaluateAll(nodes=>nodes.every(n=>{
      const r=n.getBoundingClientRect();
      return r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
    })),width+"x"+height);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".atlas-road path").count(),0);
    assert.equal(await location(),"CO");
  }
  await page.setViewportSize({width:393,height:852});
  await page.waitForSelector("body.phone");
  await state("WY").press("Enter");
  assert.match(await bar.innerText(),/hidden obstacle/);
  await state("MT").press("Enter");
  assert.equal(await page.locator(".road-later").count(),1);
  assert.match(await bar.innerText(),/Obstacle in Wyoming/);
  assert.match(await page.locator(".go-go").getAttribute("aria-label"),/Wyoming, 1 action$/);
  await page.click(".go-cancel");
  await page.evaluate(()=>{__msg.g.t.fx["gas-cans"]=true; __msg.g.t.freeMoves=2; __msg.refresh();});
  await state("MO").press("Enter");
  assert.match(await page.locator(".go-go").getAttribute("aria-label"),/Missouri, 1 action$/);
  await page.click(".go-go");
  await page.waitForFunction(()=>__msg.E.current(__msg.g).at==="MO");
  assert.deepEqual(await page.evaluate(()=>[__msg.g.t.used,__msg.g.t.freeMoves]),[1,3]);
  assert.deepEqual(errors,[]);
  console.log("Atlas search, terrain, tap targets, cancellation, route stops, private obstacles and free movement passed.");
} finally {
  await browser.close();
  rmSync(tmp,{recursive:true,force:true});
}
