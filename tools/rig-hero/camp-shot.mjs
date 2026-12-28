// Pictures of the camp on the home screen, to look at: node tools/rig-hero/camp-shot.mjs OUT [names]   (about 20 s, all together)
// Names: day, golden, night, forest, desert, side, low, garage (part of the ride there), map (leaned in). WORDS=0 leaves the labels out.
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const NOON = "2026-07-15T12:30:00-06:00", GOLD = "2026-07-15T19:30:00-06:00", NIGHT = "2026-12-28T20:30:00-07:00";
const ALL = { day: [393, 852, NOON, "ford-bronco", "t34"], golden: [393, 852, GOLD, "ford-bronco", "t34"], night: [393, 852, NIGHT, "ford-bronco", "t9"], forest: [393, 852, NOON, "ford-bronco", "t38"], desert: [1280, 720, GOLD, "tumbler", "t3"], side: [852, 393, NIGHT, "ford-bronco", "t34"], low: [393, 852, NOON, "ford-bronco", "t34", "low"], garage: [393, 852, NIGHT, "ford-bronco", "t34"], map: [393, 852, NIGHT, "ford-bronco", "t34"] };
const [out = "/tmp/camp", names = Object.keys(ALL).join(",")] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function shot(name) {
  const [width, height, time, rig, last, quality = "medium"] = ALL[name], ctx = await browser.newContext({ viewport: { width, height }, isMobile: width !== 1280, hasTouch: true, reducedMotion: "reduce", timezoneId: "America/Denver" }), page = await ctx.newPage(); page.setDefaultTimeout(90000); page.on("pageerror", e => console.log(name, e.stack));
  await page.clock.setFixedTime(new Date(time)); await page.addInitScript(([rig, last, quality]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, last, mud: { [rig]: { m: 0.5, d: 0.35, c: [[0.2, 0.12, 0.07], [0.6, 0.42, 0.3]] } }, settings: { quality } })), [rig, last, quality]);
  await page.goto(s.url + "?hook=1"); await page.waitForSelector(".camp-still[data-key]"); if (process.env.WORDS === "0") await page.addStyleTag({ content: ".camp-marks, .camp-dock, .camp-top { display: none !important; }" });
  const cost = await page.evaluate(() => { const i = __rh.campView && __rh.campView.info(); return i ? i.calls + " calls, " + i.triangles + " triangles, " + i.light : "a still"; });
  if (name === "map") { await page.evaluate(() => document.querySelector(".spot").click()); await page.waitForFunction(() => { const v = __rh.tripView, i = v && v.info(); return i && i.at === "map" && i.pins > 3 && !i.busy; }); }
  if (name === "garage") { await page.emulateMedia({ reducedMotion: "no-preference" }); await page.evaluate(() => { const v = __rh.campView; cancelAnimationFrame(v.raf); document.querySelectorAll(".spot")[1].click(); cancelAnimationFrame(v.raf); for (let i = 0; i < 8; i++) { v._frame(v.last + 50); cancelAnimationFrame(v.raf); } }); }
  await page.screenshot({ path: out + "/" + name + ".png" }); console.log(name + ": " + cost); await ctx.close();
}
try { const Q = names.split(","); for (let i = 0; i < Q.length; i += 3) await Promise.all(Q.slice(i, i + 3).map(shot)); } finally { await browser.close(); s.close(); }
