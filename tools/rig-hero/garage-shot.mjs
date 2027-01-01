// Pictures of the garages, to look at: node tools/rig-hero/garage-shot.mjs OUT [names]
// Names: a menu (crawl, race, derby, heist), a screen (phone, side, ipad, desk, low) and a part of the garage (lot, rig, tires, susp, axle, engine, gear, back, roof),
// as in race-phone-lot. WORDS=0 leaves the keys out, DPR=2 for a sharp one, RIG=id, TAB=id for the tab, TURN=radians to look from another side, GEAR=ids of cards fitted.
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const SIZE = { phone: [393, 852], side: [852, 393], ipad: [1024, 1366], desk: [1280, 720], low: [393, 852] }, [out = "/tmp/garages", names = "race-phone-lot"] = process.argv.slice(2), rig = process.env.RIG || "ford-bronco"; fs.mkdirSync(out, { recursive: true });
const CARD = { back: "gas-cans", roof: "rooftop-tent", front: "winch", side: "snorkel" };
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// one page for each menu and screen, and its parts one after another
async function shoot(key, parts) {
  const [place, size] = key.split("-"), [width, height] = SIZE[size], ctx = await browser.newContext({ viewport: { width, height }, isMobile: size !== "desk", hasTouch: size !== "desk", reducedMotion: "reduce", deviceScaleFactor: +process.env.DPR || 1 }), page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on("pageerror", e => console.log(key, e.stack)); page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(key, m.text().slice(0, 300)); });
  await page.addInitScript(([rig, quality, gear]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear, gearMine: 1, last: "t34", settings: { quality } })), [rig, size === "low" ? "low" : "medium", (process.env.GEAR || "").split(",").filter(Boolean)]);
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog && __rh.state === "menu");
  await page.evaluate(([p, tab]) => { __rh._shopReady = () => {}; __rh._in(p); __rh.garage(false, null, null, p === "crawl" ? undefined : { name: p, back() {}, tab }, tab); }, [place, process.env.TAB]); if (process.env.WORDS === "0") await page.addStyleTag({ content: "#menu > *:not(.rig-pic) { visibility: hidden; } .rig-pic img { display: none; }" });
  for (const part of parts) {
    if (part !== "lot") await page.evaluate(g => __rh.garagePlace(g ? "gear" : "shop"), part === "gear" || !!CARD[part]);
    await page.waitForFunction(() => { const v = __rh.shopView; return v && v.model && !v.info().busy; });
    await page.evaluate(([b, card, turn]) => { const v = __rh.shopView; v.bay(card ? "gear" : b, card); if (turn) { v.turn = turn; v.dirty = true; } }, [part, CARD[part], +process.env.TURN || 0]); await page.waitForTimeout(1500); await page.waitForFunction(() => !__rh.shopView.info().busy);
    const cost = await page.evaluate(() => JSON.stringify(__rh.shopView.info())); await page.screenshot({ path: `${out}/${key}-${part}.png` }); console.log(`${key}-${part}: ${cost}`);
  }
  await ctx.close();
}
const sets = {}; for (const n of names.split(",")) { const [a, b, c = "lot"] = n.split("-"); (sets[a + "-" + b] ||= []).push(c); }
try { const Q = Object.entries(sets); for (let i = 0; i < Q.length; i += 2) await Promise.all(Q.slice(i, i + 2).map(q => shoot(...q))); } finally { await browser.close(); s.close(); }
