// node tools/rig-hero/rigs/hitch-art.mjs : draws hitch-art.svg to hitch-art.png (1024 x 512, clear ground), the sheet
// tools/rig-hero/rigs/hitch.mjs puts on Hitch. Needs Playwright's Chromium; ImageMagick's `convert`, when it is there,
// cuts the file down to a palette (the sheet is drawn with a hard edge, so nothing is lost).
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const svg = fs.readFileSync(new URL("hitch-art.svg", import.meta.url), "utf8"), out = fileURLToPath(new URL("hitch-art.png", import.meta.url));
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1024, height: 512 }, deviceScaleFactor: 1 });
await page.setContent("<style>html,body{margin:0;background:transparent}svg{display:block;width:1024px;height:512px}</style>" + svg);
await page.screenshot({ path: out, omitBackground: true });
await b.close();
try { execFileSync("convert", [out, "-channel", "A", "-threshold", "46%", "+channel", "-strip", "-colors", "96", "PNG8:" + out]); } catch (e) { console.warn("no convert: the sheet is left as true colour"); }
console.log("hitch-art.png", fs.statSync(out).size + " bytes");
