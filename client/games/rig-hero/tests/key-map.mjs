// node tests/key-map.mjs : does every key do what the button that names it does? In the real game, each button on the driving
// screen that shows or names a key is clicked and its key pressed, and both must call the same thing. Found by hand once: G was
// down for two things, so it hid the rig controls and never fired the nitrous it was printed on. Ends "Key map check passed."
// PART=buttons, PART=list1 and PART=list2 run a part of it each, side by side.
import assert from "node:assert/strict";
import fs from "node:fs";
import { serve } from "./serve.mjs";
// no list of keys in the code names one twice (the first is silently lost)
for (const f of fs.readdirSync(new URL("../js/", import.meta.url)).filter(f => f.endsWith(".js"))) {
  for (const line of fs.readFileSync(new URL("../js/" + f, import.meta.url), "utf8").split("\n")) {
    const ks = [...line.matchAll(/[{,]\s*((?:Key[A-Z]|Digit\d|Bracket\w+)):/g)].map(m => m[1]), twice = ks.filter((k, i) => ks.indexOf(k) !== i); assert.deepEqual(twice, [], f + " gives a key two jobs");
  }
}
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const CODE = { "⌫": "Backspace", Esc: "Escape", ".": "Period", ",": "Comma", "[": "BracketLeft", "]": "BracketRight" }, code = k => CODE[k] || (/^\d$/.test(k) ? "Digit" + k : "Key" + k);
try {
  const PART = process.env.PART || ""; if (!PART || PART === "buttons") for (const [what, rig, gear, q] of [["a rig with every gear card", "jeep-wrangler-jl", ["nitrous", "winch", "traction-boards", "shovel", "air-lockers", "sway-bar-disconnect", "trail-lights"], "&convoy=ford-bronco"], ["a rig with none", "ford-bronco", [], ""], ["the Tumbler", "tumbler", ["nitrous"], ""], ["the DB5", "aston-db5", [], ""], ["the tank", "m1-abrams", [], ""]]) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.addInitScript(([rig, gear]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear, gearMine: 1, settings: { quality: "low" } })), [rig, gear]);
    await page.goto(s.url + "?trail=t10&rig=" + rig + q + "&hook=1");
    await page.waitForFunction(() => { const g = window.__rh && window.__rh.game; return g && g.veh && g.model && g.s >= 0 && g.busy <= 0 && g.hud; }, null, { timeout: 90000 });
    const list = await page.evaluate(() => {
      const g = window.__rh.game; g.running = false; window.__calls = [];
      // what a press comes to: the first of the game's own methods it calls, which are kept from doing anything
      const spy = (o, name) => { for (let p = Object.getPrototypeOf(o); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const n of Object.getOwnPropertyNames(p)) if (n !== "constructor" && !/^_|^(tick|frame|draw|look|say|has)/.test(n) && typeof Object.getOwnPropertyDescriptor(p, n).value === "function" && !Object.hasOwn(o, n)) o[n] = (...a) => { window.__calls.push(name + "." + n + "(" + a.filter(x => typeof x !== "object" && x !== undefined && x !== true && x !== false).join() + ")"); }; };
      window.__key = c => { window.__calls.length = 0; g._key(c); return window.__calls[0] || ""; }; window.__press = b => { window.__calls.length = 0; b.onclick ? b.onclick(new MouseEvent("click")) : b.click(); return window.__calls[0] || ""; };
      const all = [...g.hud.root.querySelectorAll("button")].map((b, i) => { const k = b.querySelector("kbd"), t = /\((.)\)\s*$/.exec(b.title || ""); return { b, k: k && k.textContent || t && t[1] || "", say: (b.getAttribute("aria-label") || b.textContent || "").slice(0, 40) }; });
      window.__btns = all; spy(g, "game"); spy(g.hud, "hud"); if (g.hud.shifter) spy(g.hud.shifter, "shifter");
      if (g.sight) for (const w of g.sight.list) w.press = () => window.__calls.push("fire." + w.id);      // the aimed weapons have their own keys (js/crosshair.js)
      return all.map(({ k, say }) => ({ k, say }));
    });
    let n = 0; for (let i = 0; i < list.length; i++) {
      const { k, say } = list[i]; if (!k) continue; n++;
      const [click, press] = await page.evaluate(([i, c]) => [window.__press(window.__btns[i].b), window.__key(c)], [i, code(k)]);
      assert.ok(click && click === press, `${what}: ${say} says ${k}, but the button does ${click || "nothing"} and the key ${press || "nothing"}`);
    }
    if (process.env.V) console.log(list); assert.deepEqual(errs, []); assert.ok(n > 8, what + ": too few buttons name a key (" + n + ")"); console.log(what + ": " + n + " buttons that name a key, each does the same"); await page.close();
  }
  // The list of keys in the pause menu: no key stands there for two things, every key the screen shows is in it, and where a rig has
  // weapons F, R and B are theirs, not the lockers'. And the map (Q, or M for whoever needs Q to drive) opens on its own key alone.
  // Found by hand: G was both the dragon's roar and the rig controls, the tank's guns were "lockers", and Q opened the map in mid-swing.
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 640 } })).newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { quality: "low" } }))); await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 });
  for (const [trail, rig, map] of [["k4", "caldera"], ["k4", "cowboy"], ["k4", "aston-db5"], ["k4", "m1-abrams"], ["k4", "tumbler"], ["k4", "grave-digger"], ["k4", "excavator"], ["p1", "apache", "M"], ["p1", "t-rex", "Q"], ["p1", "kestrel", "M"], ["p1", "meridian", "M"], ["p1", "jeep-wrangler-jl", "Q"]].filter((x, i) => !PART || PART === (i < 7 ? "list1" : "list2"))) {
    await page.evaluate(([t, r]) => { const a = window.__rh; if (!a.sheet.hidden) a.closeSheet(); a.drive(t, r); }, [trail, rig]); await page.waitForFunction(r => { const a = window.__rh, g = a.game; return g && g.rig.id === r && a.state === "drive" && g.busy <= 0 && g.veh.time > 0.1; }, rig, { timeout: 90000 });
    const shown = await page.evaluate(() => [...document.querySelectorAll("#hud kbd")].filter(k => k.getClientRects().length).map(k => k.textContent.trim()).filter(k => k && k !== "Esc")), arms = await page.evaluate(() => { const S = window.__rh.game.sight; return S ? S.list.map((w, i) => [S.codes[i].slice(3), w.name]) : []; });
    if (map) for (const k of map === "M" ? ["q", "m"] : ["q"]) {
      await page.keyboard.press(k); await page.waitForTimeout(60); const open = await page.evaluate(() => window.__rh.game.paused); assert.equal(open, k === map.toLowerCase(), rig + ": " + k + (open ? " opens" : " does not open") + " the map"); if (open) await page.keyboard.press("Escape");
    }
    await page.evaluate(() => window.__rh.game.togglePause()); const rows = await page.evaluate(() => [...document.querySelectorAll(".keys-help kbd")].map(k => [k.textContent, k.nextSibling.textContent])), has = new Map();
    for (const [k, t] of rows) for (const q of k.split(/\s+/)) { assert.ok(!has.has(q), `${rig}: the list has ${q} for "${has.get(q)}" and for "${t}"`); has.set(q, t); }
    for (const k of shown) assert.ok(has.has(k), `${rig}: the screen shows ${k}, and the list does not`);
    for (const [k, name] of arms) assert.ok(!/lockers|Sway bar|rig controls/.test(has.get(k)), `${rig}: ${k} is ${name}, and the list says "${has.get(k)}"`);
    await page.evaluate(() => { window.__rh.closeSheet(); window.__rh.home(); }); console.log(rig + ": " + has.size + " keys in the list, each once");
  }
  assert.deepEqual(errs, []);
  console.log("Key map check passed.");
} finally { await browser.close(); s.close(); }
