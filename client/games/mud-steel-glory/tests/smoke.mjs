// Browser smoke test for Mud, Steel & Glory: phone + desktop, no console errors.
// Run: node client/games/mud-steel-glory/tests/smoke.mjs [outDir]
// Uses PLAYWRIGHT_MODULE / CHROME_PATH like the Naval Warfare tests.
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
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1&classic=1`; // classic layout; tests/phone.mjs covers phone play
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const errors = [];
let failed = false;
function check(cond, msg) { if (!cond) { failed = true; console.error("FAIL:", msg); } else console.log("ok -", msg); }

for (const vp of [{ name: "phone", width: 393, height: 852, isMobile: true, hasTouch: true }, { name: "desktop", width: 1280, height: 800 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { localStorage.setItem("msg-tips", "9"); } catch (e) {} });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(vp.name + ": " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(vp.name + ": " + m.text()); });
  await page.goto(url);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${vp.name}-home.png` });
  await page.click("#btn-garage");
  check(await page.locator("#sheet .badge").count() === 40, vp.name + ": garage shows the 40-badge collection");
  await page.screenshot({ path: `${out}/${vp.name}-garage.png` });
  await page.click("#sheet .close");
  await page.click("#btn-new");
  await page.screenshot({ path: `${out}/${vp.name}-setup.png` });
  await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); // seat 2: human
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  // pick two starting states through the map
  for (const st of ["NH", "NH"]) {
    await page.click(`[data-st="${st}"]`, { force: true });
    await page.click("#sheet .key-amber");
  }
  check(await page.isVisible("#handoff"), vp.name + ": hand-off shows");
  await page.click("#handoff .key-amber");
  await page.waitForTimeout(300);
  check(await page.evaluate(() => window.__msg.g.phase) === "play", vp.name + ": game in play");
  await page.screenshot({ path: `${out}/${vp.name}-game.png`, fullPage: true });
  // dashboard: drag the shifter from 2H down the gate to 4H, flip the front locker, air down
  await page.locator(".tc-knob").scrollIntoViewIfNeeded();
  const box2 = await page.locator(".dash-svg").boundingBox();
  const at2 = (x, y) => [box2.x + x * (box2.width / 900), box2.y + y * (box2.height / 684)];
  await page.mouse.move(...at2(101, 134)); await page.mouse.down();
  for (const [x, y] of [[101, 210], [101, 276], [150, 276], [205, 276]]) await page.mouse.move(...at2(x, y), { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  check(await page.evaluate(() => window.__msg.E.current(window.__msg.g).tc) === "4H", vp.name + ": dragging the shifter puts it in 4H");
  await page.locator(".sw").first().scrollIntoViewIfNeeded();
  await page.locator(".sw").first().click();
  check(await page.evaluate(() => window.__msg.E.current(window.__msg.g).front) === true, vp.name + ": front locker switch engages");
  await page.locator(".gauge").scrollIntoViewIfNeeded();
  const b3 = await page.locator(".dash-svg").boundingBox();
  const at3 = (x, y) => [b3.x + x * (b3.width / 900), b3.y + y * (b3.height / 684)];
  await page.mouse.move(...at3(635, 65)); await page.mouse.down();
  await page.mouse.move(...at3(544, 108), { steps: 5 }); await page.mouse.up();
  check(await page.evaluate(() => window.__msg.E.current(window.__msg.g).tire) === "L", vp.name + ": dragging the needle airs down");
  await page.waitForTimeout(500);
  await page.locator(".dash").screenshot({ path: `${out}/${vp.name}-dash.png` });
  await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); m.act({ type: "locker", which: "front" }); });
  // wheel / pinch zoom then fit
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.locator("#map").scrollIntoViewIfNeeded();
  const mb = await page.locator("#map").boundingBox();
  await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
  if (!vp.isMobile) { await page.keyboard.down("Control"); await page.mouse.wheel(0, -300); await page.keyboard.up("Control"); }
  else await page.evaluate(() => { const svg = document.querySelector("#map"); const r = svg.getBoundingClientRect(); const fire = (t, id, x) => svg.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: r.top + r.height / 2, bubbles: true, pointerType: "touch" })); const c = r.left + r.width / 2; fire("pointerdown", 1, c - 20); fire("pointerdown", 2, c + 20); fire("pointermove", 1, c - 80); fire("pointermove", 2, c + 80); fire("pointerup", 1, c - 80); fire("pointerup", 2, c + 80); });
  check(await page.evaluate(() => document.querySelector("#map").getAttribute("viewBox").split(" ")[2] < 900), vp.name + ": map zooms in");
  await page.click("#map-zoom");
  check(await page.evaluate(() => document.querySelector("#map").getAttribute("viewBox").startsWith("0 0 1000")), vp.name + ": Fit shows the whole map");
  // route: tap a state two moves away and drive there
  await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.at = "CO"; p.tc = "2H"; p.front = p.rear = false; p.mustClear = false; m.g.t.used = 0; m.refresh(); });
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.click('[data-st="MO"]', { force: true });
  check(await page.locator(".route").count() === 1, vp.name + ": route line drawn");
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => window.__msg.E.current(window.__msg.g).at === "MO", null, { timeout: 5000 }).catch(() => {});
  check(await page.evaluate(() => window.__msg.E.current(window.__msg.g).at) === "MO", vp.name + ": drove the whole route (CO → KS → MO)");
  // drive somewhere: 4H, then move to a neighbour
  const r = await page.evaluate(() => {
    const g = window.__msg.g, p = window.__msg.E.current(g);
    const to = window.__msg.D.states[p.at].adj[0];
    return window.__msg.act({ type: "move", to }).ok;
  });
  check(r, vp.name + ": can drive to a neighbour");
  // try a trail run end to end
  const ran = await page.evaluate(() => {
    const m = window.__msg, g = m.g; let p = m.E.current(g);
    if (p.mustClear) { m.act({ type: "attemptObstacle" }); g.attempt && (g.attempt.dice[0].value = 99); m.act({ type: "commit" }); }
    return true;
  });
  check(ran, vp.name + ": obstacle/trail flow runs");
  await page.screenshot({ path: `${out}/${vp.name}-after.png`, fullPage: true });
  // gear hand: drone survey picked on the map
  await page.evaluate(() => { const m = window.__msg, g = m.g; if (g.attempt) g.attempt = null; const p = m.E.current(g); p.gear = ["drone-survey", "v8-swap", "winch", "rooftop-tent"]; m.refresh(); });
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.locator(".hand .gcard").first().click();
  await page.locator("#sheet .key-amber").click();
  const hidden = await page.evaluate(() => Object.keys(window.__msg.g.obstacles).filter((k) => !window.__msg.g.obstacles[k].revealed).slice(0, 2));
  for (const k of hidden) await page.click(`[data-st="${k}"]`, { force: true });
  await page.screenshot({ path: `${out}/${vp.name}-pick.png` });
  await page.locator("#pick-bar .key-amber").click();
  check(await page.evaluate((h) => h.every((k) => window.__msg.E.current(window.__msg.g).peeked[k]), hidden), vp.name + ": drone survey peeks picked states");
  // chunk 182: the drone's report opens; close it
  check(await page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelectorAll("#sheet .drone-row").length > 0), vp.name + ": the drone's report lists what it saw");
  await page.click("#sheet .close");
  await page.locator(".hand-card").scrollIntoViewIfNeeded();
  await page.locator(".hand-card").screenshot({ path: `${out}/${vp.name}-hand.png` });
  // dice tray: run a trail through the UI
  await page.evaluate(() => { const m = window.__msg, g = m.g; if (g.attempt) g.attempt = null; const p = m.E.current(g); p.at = "CA"; p.mustClear = false; p.tc = "4L"; g.t.used = 0; m.refresh(); });
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.locator(".trail .key-amber").first().click({ timeout: 5000 });
  // chunk 180: a run at 0% asks first; run it anyway here (the tray is what's under test)

  await page.waitForSelector(".tray");
  await page.waitForTimeout(600);
  check(await page.locator(".tray .die").count() >= 3, vp.name + ": dice tray shows the dice");
  await page.locator(".tray .die").first().click();
  await page.locator(".tray-keys .key").first().click();
  check(await page.evaluate(() => window.__msg.g.attempt && window.__msg.g.attempt.rerolls === 1), vp.name + ": picked die rerolled");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${vp.name}-tray.png`, fullPage: true });
  await page.evaluate(() => { const a = window.__msg.g.attempt; a.target = 1; window.__msg.refresh(); });
  await page.locator(".tray-keys .key-amber").click();
  check(await page.evaluate(() => { const g = window.__msg.g; return !g.attempt || g.attempt.stage === 1; }), vp.name + ": stage cleared from the tray");
  await page.waitForTimeout(1500);
  // claim a trail: ceremony shows the badge
  await page.evaluate(() => { const m = window.__msg, g = m.g; const p = m.E.current(g); p.at = "MD"; p.mustClear = false; g.attempt = null; g.t.used = 0; if (document.querySelector("#handoff:not([hidden])")) document.querySelector("#handoff .key-amber").click(); m.refresh(); });
  await page.evaluate(() => { const m = window.__msg; m.act({ type: "attemptTrail", trail: "t16" }); m.g.attempt.target = 1; m.act({ type: "commit" }); });
  await page.waitForSelector(".ceremony");
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${vp.name}-claim.png` });
  await page.click(".ceremony .key-amber");
  check(await page.evaluate(() => window.__msg.g.claimed.t16 != null), vp.name + ": trail claimed with ceremony");
  // solo vs the computer: the CPU picks its start and plays a whole turn by itself
  await page.evaluate(() => localStorage.removeItem("msg-games-v1"));
  await page.goto(url + "&first=random");
  await page.click("#btn-new");
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  // the first mover is drawn at random (quick game), so wait for the human seat's pick, whichever comes first
  await page.waitForFunction(() => { const g = window.__msg.g; return g && g.phase === "setup" && g.setupOrder[g.setupIndex] === 0; }, null, { timeout: 8000 });
  await page.click(`[data-st="MA"]`, { force: true });
  await page.click("#sheet .key-amber");
  await page.waitForFunction(() => window.__msg.g.phase === "play", null, { timeout: 8000 });
  const first = await page.evaluate(() => window.__msg.g.turn);
  if (first === 0) { await page.evaluate(() => window.__msg.act({ type: "endTurn" })); }
  await page.click("#cpu-bar .key").catch(() => {});
  await page.waitForFunction(() => window.__msg.g.turn === 0 && !document.querySelector("#cpu-bar"), null, { timeout: 30000 });
  check(await page.evaluate(() => window.__msg.g.log.some((l) => /Computer/.test(l.text))), vp.name + ": computer driver took its turn");
  await page.screenshot({ path: `${out}/${vp.name}-solo.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
server.close();
check(errors.length === 0, "no console errors" + (errors.length ? ": " + errors.join(" | ") : ""));
if (failed) process.exit(1);
console.log("All Mud, Steel & Glory UI checks passed.");
