// Slow-phone performance check (measurement, not pass/fail): 393x852, CPU throttled 4x.
// Prints long tasks, refresh() cost, turn-change and run-action costs, frame times while panning,
// and the top self-time functions. Run: node client/games/mud-steel-glory/tests/perf.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."); // the client/ folder
const out = process.argv[2] || "/tmp/msg-shots";
fs.mkdirSync(out, { recursive: true });
const pwPath = process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(pathToFileURL(pwPath).href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  let f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let failed = false;
function check(c, m) { if (!c) { failed = true; console.error("FAIL:", m); } else console.log("ok -", m); }
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1");
  window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.duration), window.__tag || ""]))).observe({ type: "longtask", buffered: true }); });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.goto(url);
await page.click("#btn-new"); await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
for (let i = 0; i < 2; i++) { if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break; await page.click('[data-st="NH"]', { force: true }); await page.click("#sheet .key-amber"); }
if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
await page.waitForTimeout(2000);
await page.evaluate(() => { window.__lt.length = 0; window.__tag = "endturn"; });
await page.evaluate(() => { const m = window.__msg; m.g.t.used = m.E.limit(m.g) - 1; m.refresh(); }); // one tap ends it
const t0 = Date.now(); await page.click(".dock-end"); await page.waitForTimeout(1500);
if (await page.isVisible("#handoff")) { await page.evaluate(() => window.__tag = "handoff"); await page.click("#handoff .key-amber"); await page.waitForTimeout(2000); }
await page.evaluate(() => { window.__tag = "pan"; window.__fr = []; let last = performance.now(); (function f(t) { window.__fr.push(t - last); last = t; if (window.__fr.length < 400) requestAnimationFrame(f); })(performance.now()); });
const box = await page.locator("#map").boundingBox();
await page.mouse.move(box.x + 200, box.y + 300); await page.mouse.down();
for (let i = 0; i < 30; i++) { await page.mouse.move(box.x + 200 - i * 4, box.y + 300 + i * 3); await page.waitForTimeout(16); }
await page.mouse.up(); await page.waitForTimeout(500);
console.log("pan frames:", await page.evaluate(() => { const f = window.__fr.slice(2, 60).sort((a, b) => a - b); return { n: f.length, median: Math.round(f[f.length >> 1]), p95: Math.round(f[Math.floor(f.length * .95)]), max: Math.round(f[f.length - 1]) }; }));
await page.evaluate(() => window.__tag = "move");
const st = await page.evaluate(() => { const g = window.__msg.g, p = window.__msg.E.current(g); return window.__msg.E.moveOptions(g, p.id)[0]; });
await page.evaluate((k) => window.__msg.act({ type: "move", to: k }), st); await page.waitForTimeout(1500);
console.log("long tasks (ms, phase):", JSON.stringify(await page.evaluate(() => window.__lt)));
console.log("refresh ms:", await page.evaluate(() => { const ts = []; for (let i = 0; i < 8; i++) { const t = performance.now(); window.__msg.refresh(); ts.push(Math.round(performance.now() - t)); } return ts; }));
console.log("endTurn+handoff+move sync ms:", await page.evaluate(() => { const m = window.__msg, out = [];
  for (let i = 0; i < 6; i++) { const g = m.g, p = m.E.current(g); let t = performance.now();
    if (p.cpu) break;
    const opts = m.E.moveOptions(g, p.id); if (opts.length && m.E.left(g) > 0) { m.act({ type: "move", to: opts[0] }); out.push("move " + Math.round(performance.now() - t)); }
    t = performance.now(); m.act({ type: "endTurn" }); out.push("end " + Math.round(performance.now() - t));
    const h = document.querySelector("#handoff .key-amber"); if (h) { t = performance.now(); h.click(); out.push("hand " + Math.round(performance.now() - t)); } }
  return out.join(" "); }));
await page.evaluate(() => { window.__prof = {}; const wrap = (o, k, name) => { const f = o[k]; o[k] = function () { const t = performance.now(); const r = f.apply(this, arguments); window.__prof[name] = (window.__prof[name] || 0) + performance.now() - t; return r; }; };
  wrap(window.MSGTray, "render", "tray"); wrap(window.MSGTray, "odds", "uiodds"); wrap(window.MSGEngine, "apply", "apply"); wrap(window.MSGEngine, "odds", "engodds"); if (window.MSGDash) wrap(window.MSGDash, "create", "dash"); if (window.MSGHand) Object.keys(window.MSGHand).forEach(k => typeof window.MSGHand[k] === "function" && wrap(window.MSGHand, k, "hand." + k)); });
await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 200 }); await cdp.send("Profiler.start");
console.log("run sync ms:", await page.evaluate(() => { const m = window.__msg, out = []; const g = m.g, p = m.E.current(g);
  for (let i = 0; i < 30 && !p.cpu; i++) { const a = window.MSGAI.next(g, "boss"); const t = performance.now(); m.act(a); out.push(a.type + " " + Math.round(performance.now() - t));
    if (g.attempt && !out.some(x => x.startsWith("R:"))) { const rs = []; for (let j = 0; j < 4; j++) { const t2 = performance.now(); m.refresh(); rs.push(Math.round(performance.now() - t2)); } out.push("R:" + rs.join("/")); } if (m.E.current(g) !== p) break; }
  return out.join(", ") + " PROF " + JSON.stringify(Object.fromEntries(Object.entries(window.__prof).map(([k, v]) => [k, Math.round(v)]))); }));
{ const { profile } = await cdp.send("Profiler.stop"); const self = {}; const byId = {}; profile.nodes.forEach(n => byId[n.id] = n);
  const dt = profile.timeDeltas; profile.samples.forEach((id, i) => { const n = byId[id]; const k = n.callFrame.functionName + " " + n.callFrame.url.split("/").pop() + ":" + n.callFrame.lineNumber; self[k] = (self[k] || 0) + (dt[i] || 0) / 1000; });
  console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => Math.round(v) + "ms " + k).join("\n")); }

await browser.close(); server.close();
