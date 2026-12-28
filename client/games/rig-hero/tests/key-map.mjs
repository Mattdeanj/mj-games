// node tests/key-map.mjs : does every key do what the button that names it does? In the real game, each button on the driving
// screen that shows or names a key is clicked and its key pressed, and both must call the same thing. Found by hand once: G was
// down for two things, so it hid the rig controls and never fired the nitrous it was printed on. Ends "Key map check passed."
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
  for (const [what, rig, gear, q] of [["a rig with every gear card", "jeep-wrangler-jl", ["nitrous", "winch", "traction-boards", "shovel", "air-lockers", "sway-bar-disconnect", "trail-lights"], "&convoy=ford-bronco"], ["a rig with none", "ford-bronco", [], ""], ["the Tumbler", "tumbler", ["nitrous"], ""], ["the DB5", "aston-db5", [], ""], ["the tank", "m1-abrams", [], ""]]) {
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
  console.log("Key map check passed.");
} finally { await browser.close(); s.close(); }
