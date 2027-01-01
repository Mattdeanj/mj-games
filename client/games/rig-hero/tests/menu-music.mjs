// node tests/menu-music.mjs      ("Opening and menu music check passed.")
// The start button's engine and the menu's tune (index.html, js/music.js), on an iPhone's terms: sound starts only from a tap that
// holds still. Pressed before the game is there, the button's sound card is the one the game goes on with; the tune comes in when
// the camp is uncovered and is heard at the way out; it follows its setting and Sound; leaving the game stops it and coming back
// brings it back; each menu has its own tunes, racing, demolition and heist three in turn, with the sound of the place between; it is gone in a drive, with its memory; and with Sound off the button says nothing and fetches nothing.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function open(settings) {
  const p = await (await browser.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true })).newPage(); p.errs = []; p.got = []; p.on("pageerror", e => p.errs.push(e.message)); p.on("request", q => p.got.push(q.url())); p.setDefaultTimeout(40000);
  await p.addInitScript(set => {
    localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, last: "t34", settings: Object.assign({ quality: "low" }, set) }));
    let from = null, still = false; const at = e => e.changedTouches[0]; addEventListener("touchstart", e => { from = at(e); }, true); addEventListener("touchend", e => { still = !!from && Math.hypot(at(e).clientX - from.clientX, at(e).clientY - from.clientY) < 10; setTimeout(() => { still = false; }, 60); }, true);
    const Real = window.AudioContext; window.cards = []; window.AudioContext = class extends Real { constructor(...a) { super(...a); cards.push(this); this.may = still; if (!still) super.suspend(); } resume() { if (still) this.may = true; return this.may ? super.resume() : new Promise(() => {}); } };
    window.said = []; const go = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (w, a, ...r) { said.push([Math.round(this.buffer.duration), a || 0]); return go.call(this, w, a, ...r); };
    window.hide = on => { Object.defineProperty(document, "hidden", { value: on, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); };
    window.loud = async () => { const S = __rh.sound, c = S.card, a = c.createAnalyser(), d = new Float32Array(a.fftSize); S.gate.connect(a); let top = 0; for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 60)); a.getFloatTimeDomainData(d); for (const v of d) top = Math.max(top, Math.abs(v)); } S.gate.disconnect(a); return top; };
  }, settings); return p;
}
const URL2 = s.url + "?hook=1&opening=1", heard = async (p, what, yes = true) => { let v; for (let i = 0; i < 8; i++) { v = await p.evaluate(() => loud()); if (yes ? v > 0.01 : v < 0.001) return; } assert.fail(what + ": " + v); }, gone = p => p.waitForFunction(() => !document.getElementById("opening"));
try {
  {
    const p = await open({}); let go; const gate = new Promise(r => { go = r; }); await p.route("**/js/app.js", async r => { await gate; await r.continue(); }); await p.goto(URL2, { waitUntil: "commit" }); await p.waitForSelector("#opening.seen"); await p.waitForTimeout(700);
    await p.tap(".op-start"); await p.waitForFunction(() => said.length === 1 && cards[0].state === "running"); assert.deepEqual(await p.evaluate(() => said[0]), [10, 0]); console.log("ok   the engine starts with the press, before the game is there"); go();
    await gone(p); await p.waitForFunction(() => __rh.music.now); assert.deepEqual(await p.evaluate(() => [cards.length, said[1][0], said[1][1] > 7, said[2][0]]), [1, 10, true, 124]); await heard(p, "the tune"); console.log("ok   the roar, then the tune, on the one sound card");
    await p.evaluate(() => { __rh.settings.music = "off"; }); await p.waitForFunction(() => !__rh.music.now); await heard(p, "Menu music off", false); await p.evaluate(() => { __rh.settings.music = "quiet"; }); await heard(p, "Quiet"); assert.ok(await p.evaluate(() => said.at(-1)[1] > 0.5), "it goes on where it was");
    await p.evaluate(() => hide(true)); await p.waitForFunction(() => cards[0].state === "suspended" && !__rh.music.now); await p.evaluate(() => hide(false)); await p.touchscreen.tap(380, 14); await heard(p, "back in the game"); console.log("ok   its setting, and leaving the game");
    {      // from menu to menu
      const at = () => p.evaluate(() => { const M = __rh.music, N = M.now; return N && { file: N.file, place: N.place, late: +(N.from - N.c.currentTime).toFixed(2), extra: !!M.extra, held: [...M.bufs.keys()].sort() }; }), to = async (q, why) => { await p.evaluate(q => __rh.goTo(q), q); await p.waitForFunction(q => __rh.music.now && __rh.music.now.place === q, q); const a = await at(); assert.ok(a.extra, why + ": the sound between"); assert.deepEqual(a.held, ["menu-changes", a.file].sort(), "only the tune that plays is kept"); return a; };
      assert.ok(!p.got.some(u => /menu-(getaway|nightgrid|hotlap|stomp|crusher|fair|insidejob|vault|hotmoney)/.test(u)), "nothing of the other menus is fetched at the camp");
      const files = []; for (const q of ["race", "heist", "derby", "race", "heist", "derby", "race", "heist", "derby"]) files.push((await to(q, q)).file); assert.equal(new Set(files).size, 9, "three each, in turn: " + files); await p.waitForTimeout(1500); await heard(p, files[8]);
      const turn = f => ["menu-stomp", "menu-crusher", "menu-fair"][(["menu-stomp", "menu-crusher", "menu-fair"].indexOf(f) + 1) % 3]; await p.evaluate(() => { __rh.music.now.end = __rh.music.now.c.currentTime + 3; }); await p.waitForFunction(f => __rh.music.now.file === f, turn(files[8])); await p.waitForTimeout(600); await heard(p, "the next in turn"); assert.ok(!(await at()).extra || (await at()).late < 0);
      await p.evaluate(() => { __rh.goTo("race"); __rh.goTo("derby"); __rh.goTo("crawl"); }); await p.waitForFunction(() => __rh.music.now.place === "crawl" && __rh.music.now.from < __rh.music.now.c.currentTime); assert.equal((await at()).file, "trail"); await heard(p, "the camp's own tune"); console.log("ok   a tune for each menu, three in turn for racing, demolition and heist, and quick fingers");
      await p.route("**/menu-*.m4a*", r => r.abort()); await p.evaluate(() => __rh.goTo("race")); await p.waitForFunction(() => !__rh.music.now, null, { timeout: 6000 }); await p.evaluate(() => __rh.goTo("crawl")); await p.waitForFunction(() => __rh.music.now && __rh.music.now.file === "trail"); await p.unroute("**/menu-*.m4a*"); console.log("ok   a tune that will not come: quiet, and the camp's own is back at the camp");
    }
    await p.evaluate(() => { __rh.drive("t34", "jeep-wrangler-jl"); }); await p.waitForFunction(() => !__rh.music.now && !__rh.music.bufs.size); await p.waitForFunction(() => __rh.game && __rh.game.running); await p.waitForTimeout(700); assert.ok(await p.evaluate(() => !__rh.music.now && !__rh.music.bufs.size)); await p.evaluate(() => __rh.quit()); await p.waitForFunction(() => __rh.music.now); await heard(p, "home from the drive"); assert.equal(await p.evaluate(() => cards.length), 1); console.log("ok   gone in a drive, and there again after it");
    await p.evaluate(() => { __rh.settings.sound = false; }); await p.waitForFunction(() => !__rh.music.now); assert.deepEqual(p.errs, []); await p.context().close();
  }
  {
    const p = await open({ sound: false }); await p.goto(URL2); await p.tap(".op-start"); await gone(p); await p.waitForTimeout(900); assert.deepEqual(await p.evaluate(() => [said.length, cards.length]), [0, 0]); assert.ok(!p.got.some(u => /sounds\//.test(u))); assert.deepEqual(p.errs, []); console.log("ok   Sound off: a silent start"); await p.context().close();
  }
  console.log("Opening and menu music check passed.");
} finally { await browser.close(); s.close(); }
