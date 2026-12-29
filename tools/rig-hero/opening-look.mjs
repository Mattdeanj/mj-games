// The opening as it looks at each of its moments, without the game behind it (about 15 seconds):
//   node tools/rig-hero/opening-look.mjs OUT [phone,side,desk,short]
// OUT/phone-0.png is the start screen before the press; the rest are named by the tenths of a second after it.
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const out = process.argv[2] || "/tmp/opening-look", want = (process.argv[3] || "phone,side,desk,short").split(","), MOMENTS = [0.3, 0.98, 1.3, 1.87, 2.3, 3.1, 3.46, 4.6, 6]; fs.mkdirSync(out, { recursive: true });
const s = await serve(), browser = await chromium.launch();
await Promise.all([["phone", 393, 852], ["side", 852, 393], ["desk", 1440, 900], ["short", 393, 660]].filter(([n]) => want.includes(n)).map(async ([n, width, height]) => {
  const isMobile = n !== "desk", p = await (await browser.newContext({ viewport: { width, height }, isMobile, hasTouch: isMobile, deviceScaleFactor: isMobile ? 2 : 1 })).newPage(); p.on("pageerror", e => console.log(n, e.stack)); await p.route("**/js/app.js", () => {});
  await p.goto(s.url + "?hook=1&opening=1", { waitUntil: "commit" }); await p.waitForSelector("#opening.seen"); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}-0.png` }); await p.evaluate(() => document.querySelector(".op-start").click()); await p.waitForSelector("#opening.go");
  for (const t of MOMENTS) { await p.evaluate(t => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; } }, t); await p.screenshot({ path: `${out}/${n}-${String(Math.round(t * 10)).padStart(2, "0")}.png` }); }
}));
await browser.close(); s.close(); console.log(out);
