// node tests/every-button.mjs [rig,rig] : every rig, every button on the driving screen and every key, pressed the way a player would,
// twice each, in the real game with time running. Nothing may throw, and the rig must still be somewhere and still driveable after.
// KID=1 with Kid controls; Q="&mode=chase" in another mode (with its own trail as the second argument). Ends "Every button check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
import { RIGS } from "../js/rigs.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve();
const [list = "", trail = "t10"] = process.argv.slice(2), jobs = list ? list.split(",") : RIGS.map(r => r.id), bad = [], KID = process.env.KID === "1";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const CARDS = ["nitrous", "winch", "traction-boards", "shovel", "air-lockers", "sway-bar-disconnect", "trail-lights"];
await Promise.all(Array.from({ length: 3 }, async () => { while (jobs.length) {
  const rig = jobs.shift(), c = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await c.newPage(), say = t => { bad.push(rig + ": " + t); };
  let at = "loading"; page.on("pageerror", e => say(at + ": " + e.message + " " + (e.stack || "").split("\n")[1])); page.on("console", m => { if (m.type() === "error" && !/GL Driver|Failed to load/.test(m.text())) say(at + ": " + m.text().slice(0, 200)); });
  try {
    await page.addInitScript(() => { Element.prototype.setPointerCapture = Element.prototype.releasePointerCapture = () => {}; });      // (made-up touches have nothing to capture)
    await page.addInitScript(([rig, gear, kid]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear, gearMine: 1, settings: { quality: "low", kid } })), [rig, CARDS, KID]);
    await page.goto(s.url + "?trail=" + trail + "&rig=" + rig + "&hook=1" + (process.env.Q || ""));
    await page.waitForFunction(() => { const g = window.__rh && window.__rh.game; return g && g.veh && g.model && g.s >= 0 && g.busy <= 0 && g.hud; }, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__rh.game; window.__go = n => { const was = g.running; g.running = false; for (let i = 0; i < n; i++) { g.tick(1 / 60); g._camera(1 / 60); } g.render(); g.running = was; }; g.running = false; });
    const press = async (name, f, arg) => { at = name; const r = await page.evaluate(([f, arg]) => { const g = window.__rh.game; if (!g) return "gone"; try { new Function("g", "a", f)(g, arg); window.__go(50); } catch (e) { return "threw " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" "); }
      const p = window.__rh.game && window.__rh.game.veh.p; return p && [...p].every(Number.isFinite) ? "" : "the rig is nowhere"; }, [f, arg]); if (r) say(name + ": " + r); };
    const names = () => page.evaluate(() => [...document.querySelectorAll("button")].filter(b => b.offsetParent && !b.disabled).map(b => (b.getAttribute("aria-label") || b.title || b.textContent).trim().slice(0, 40)));
    const seen = new Set(), LEAVE = /menu|full ?screen|quit|garage|^exit/i; let n = 0;
    for (let round = 0; round < 3; round++) for (const name of await names()) {
      if (LEAVE.test(name) || seen.has(name)) continue; seen.add(name); n++;
      for (let k = 0; k < 2; k++) await press("button \"" + name + "\"", `const b=[...document.querySelectorAll("button")].find(b=>b.offsetParent&&(b.getAttribute("aria-label")||b.title||b.textContent).trim().slice(0,40)===a); if(b){const o={bubbles:true,cancelable:true,pointerId:7,isPrimary:true,pointerType:"touch",clientX:b.getBoundingClientRect().x+9,clientY:b.getBoundingClientRect().y+9};b.dispatchEvent(new PointerEvent("pointerdown",o));b.dispatchEvent(new PointerEvent("pointerup",o));b.click();}`, name);
    }
    for (const k of [..."ABCDEFGHIJKLNOPQRSTUVWXYZ"].map(x => "Key" + x).concat([..."0123456789"].map(x => "Digit" + x), ["Space", "ShiftLeft", "Comma", "Period", "BracketLeft", "BracketRight", "Backspace", "ArrowUp", "ArrowLeft"])) {
      n++; await press("key " + k, `dispatchEvent(new KeyboardEvent("keydown",{code:a,key:a,bubbles:true}));`, k); await press("key " + k + " let go", `dispatchEvent(new KeyboardEvent("keyup",{code:a,key:a,bubbles:true}));`, k);
      await page.evaluate(() => { const g = window.__rh.game; if (g && g.paused) g.togglePause(); g.running = false; });
    }
    console.log(rig + ": " + n + " pressed");
  } catch (e) { say(at + ": " + e.message.split("\n")[0]); }
  await c.close();
} }));
await browser.close(); s.close(); for (const b of new Set(bad)) console.log("  " + b); assert.equal(bad.length, 0, bad.length + " wrong"); console.log("Every button check passed.");
