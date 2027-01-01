// Pictures of the racing, demolition and heist menus, to look at: node tools/rig-hero/menu-shot.mjs OUT [names]
// Names: a place (race, derby, heist, crawl) and a screen (phone, short, side, desk, low), as in race-phone. WORDS=0 leaves the labels out, DPR=2 for a sharp one, RIG=id.
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const SIZE = { phone: [393, 852], short: [393, 660], side: [852, 393], desk: [1280, 720], low: [393, 852] }, [out = "/tmp/menus", names = "race-phone,derby-phone"] = process.argv.slice(2), rig = process.env.RIG || "ford-bronco"; fs.mkdirSync(out, { recursive: true });
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function shot(name) {
  const [place, size] = name.split("-"), [width, height] = SIZE[size], ctx = await browser.newContext({ viewport: { width, height }, isMobile: size !== "desk", hasTouch: size !== "desk", reducedMotion: "reduce", deviceScaleFactor: +process.env.DPR || 1 }), page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on("pageerror", e => console.log(name, e.stack)); page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(name, m.text().slice(0, 300)); });
  await page.addInitScript(([rig, quality]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, last: "t34", settings: { quality } })), [rig, size === "low" ? "low" : "medium"]);
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.state === "menu"); await page.evaluate(p => { __rh._shopReady = () => {}; __rh.goTo(p); }, place); await page.waitForSelector(".camp-still[data-key]"); if (process.env.WORDS === "0") await page.addStyleTag({ content: ".camp-marks, .camp-dock, .camp-top { display: none !important; }" });
  const cost = await page.evaluate(() => JSON.stringify((__rh.eventView || __rh.campView || { info: () => "a still" }).info())); await page.screenshot({ path: out + "/" + name + ".png" }); console.log(name + ": " + cost); await ctx.close();
}
try { const Q = names.split(","); for (let i = 0; i < Q.length; i += 3) await Promise.all(Q.slice(i, i + 3).map(shot)); } finally { await browser.close(); s.close(); }
