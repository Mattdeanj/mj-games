// Exercise actual game rolls and step the throw clock without advancing game time.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const tmp = mkdtempSync(join(tmpdir(), "msg-dice-"));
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
  const result=await page.evaluate(()=>{
    const {E,g,act,refresh}=__msg,p=E.current(g);
    p.at="UT"; p.tc="4L"; p.tire="H"; p.front=p.rear=true; p.mustClear=false;
    g.rng=783; g.t.used=0;
    const vibrate=[];
    Object.defineProperty(navigator,"vibrate",{value:ms=>{vibrate.push(ms);return true;}});
    const raf=window.requestAnimationFrame;
    let queue=[];
    window.requestAnimationFrame=fn=>queue.push(fn);
    const frame=t=>{const jobs=queue;queue=[];jobs.forEach(fn=>fn(t));};
    act({type:"attemptTrail",trail:"t34"});
    const snapshot=JSON.stringify(g);
    frame(1);
    const solids=()=>[...document.querySelectorAll(".die-solid")].map(n=>n.childElementCount);
    const faces=solids();
    frame(250);
    frame(380);
    frame(490);
    frame(700);
    const stable=JSON.stringify(g)===snapshot;
    const first=document.querySelector(".die");
    first.click();
    const picked=first.getAttribute("aria-pressed");
    const die=g.attempt.dice.find(d=>d.src==="front");
    // A real reroll can produce the same face.
    const value=die.value;
    for (let seed=1;seed<1000;seed++) {
      const copy=JSON.parse(snapshot);
      copy.rng=seed;
      E.apply(copy,{type:"reroll",dice:[die.id]});
      if (copy.attempt.dice.find(d=>d.id===die.id).value===value) { g.rng=seed; break; }
    }
    document.querySelector(".rr-key").click();
    frame(800);
    const reroll=solids();
    const repeat=g.attempt.dice.find(d=>d.id===die.id).value===value;
    refresh();
    frame(900);
    const redraw=solids();
    act({type:"bump"});
    frame(950);
    const bump=solids();
    const locked=document.querySelector(".die.locked").getAttribute("aria-disabled");
    localStorage.setItem("msg-nobuzz","1");
    const prior=vibrate.length;
    MSGDash.buzz(10);
    const silent=prior===vibrate.length;
    const shapes=[4,6,8,10,12,20].map(sides=>{
      const button=document.querySelector(".die").cloneNode(true);
      document.body.append(button);
      MSGDice.roll(button,{id:1,sides,value:1},0,true);
      frame(1000);
      const count=button.querySelectorAll(".die-solid polygon").length;
      button.remove();
      return count;
    });
    window.requestAnimationFrame=raf;
    refresh();
    return {stable,picked,faces,reroll,repeat,redraw,bump,locked,shapes,silent,prior};
  });
  assert.ok(result.stable && result.repeat && result.silent && result.prior>0);
  assert.equal(result.picked,"true");
  assert.deepEqual(result.faces,[20,20,10,6,4]);
  assert.deepEqual(result.shapes,[4,6,8,10,12,20]);
  assert.deepEqual(result.reroll,[20]);
  assert.deepEqual(result.redraw,[]);
  assert.deepEqual(result.bump,[8]);
  assert.equal(result.locked,"true");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(()=>{
    const {g,act}=__msg;
    act({type:"reroll",dice:[g.attempt.dice[0].id]});
  });
  assert.equal(await page.locator(".die.tumble,.die-solid").count(),0);
  for(const [width,height] of [[393,852],[393,660],[852,393],[1280,800]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(450);
    const bounds=await page.locator(".tray .die").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
    assert.ok(bounds.length===6 && bounds.every(r=>r.width>=44 && r.height>=44 && r.left>=0 && r.right<=width+1), JSON.stringify({width,height,bounds}));
    if (width===393) {
      const bottom=await page.locator(".tray-keys").evaluate(n=>n.getBoundingClientRect().bottom);
      assert.ok(bottom<=height-60, JSON.stringify({width,height,bottom}));
    }
  }
  assert.deepEqual(errors,[]);
  console.log("Six solids, same-value rerolls, bump, redraw, motion settings, vibration and four layouts passed.");
} finally {
  await browser.close();
  rmSync(tmp,{recursive:true,force:true});
}
