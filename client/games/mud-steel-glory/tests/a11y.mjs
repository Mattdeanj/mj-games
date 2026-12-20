// Keyboard-only play and reduced-motion checks (desktop, no mouse).
// Run: node client/games/mud-steel-glory/tests/a11y.mjs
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
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let failed = false;
function check(cond, msg) { if (!cond) { failed = true; console.error("FAIL:", msg); } else console.log("ok -", msg); }
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
const page = await ctx.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url);
async function tabTo(sel, max = 400) {
  for (let i = 0; i < max; i++) { await page.keyboard.press("Tab"); if (await page.evaluate((s) => document.activeElement && document.activeElement.matches(s), sel)) return true; }
  return false;
}
for (const id of ["btn-howto", "btn-settings", "btn-online"]) {
  await page.focus("#" + id); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  check(await page.evaluate((i) => document.activeElement && document.activeElement.id === i, id), `Closing the sheet from #${id} puts focus back on it`);
}
check(await tabTo("#btn-new"), "Tab reaches New game");
await page.keyboard.press("Enter");
check(await tabTo("#btn-start"), "Tab reaches Start");
await page.keyboard.press("Enter");
for (const st of ["NH", "NH"]) {
  if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break;
  check(await tabTo(`[data-st="${st}"]`), `Tab reaches ${st} on the map`);
  await page.keyboard.press("Enter");
  check(await tabTo("#sheet .key-amber"), "Tab reaches the sheet's confirm key");
  await page.keyboard.press("Enter");
}
if (await page.isVisible("#handoff")) { check(await tabTo("#handoff .key-amber"), "Tab reaches handoff key"); await page.keyboard.press("Enter"); }
const tc0 = await page.evaluate(() => { const m = window.__msg; return m.E.current(m.g).tc; });
check(await tabTo(".tc-knob"), "Tab reaches the transfer-case knob");
await page.keyboard.press("ArrowDown");
const tc1 = await page.evaluate(() => { const m = window.__msg; return m.E.current(m.g).tc; });
check(tc0 !== tc1, `Arrow key shifts the transfer case (${tc0} -> ${tc1})`);
check(await tabTo(".gauge"), "Tab reaches the tire gauge");
check(await tabTo(".sw"), "Tab reaches a locker switch");
const missing = await page.evaluate(() => {
  const rules = []; for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) collect(r); } catch (e) {} }
  function collect(r) { if (r.cssRules) for (const c of r.cssRules) collect(c); if (r.selectorText) rules.push(r.selectorText); }
  const seen = new Set(); const out = [];
  for (const el of document.querySelectorAll('[tabindex="0"], button, .gcard')) {
    const cls = [...el.classList].find((c) => rules.some((s) => s.includes("." + c + ":focus-visible")));
    const tag = el.tagName.toLowerCase() + "." + [...el.classList].join(".");
    if (!cls && el.getAttribute("tabindex") === "0" && !seen.has(tag)) { seen.add(tag); out.push(tag); }
  }
  return out;
});
check(missing.length === 0, "Every custom focusable control has a focus-visible style" + (missing.length ? ": " + missing.join(", ") : ""));
// labels screen readers only read on an element with a role (a plain div or span's aria-label is ignored)
const lampName = await page.evaluate(() => { const l = document.querySelector(".dash-lamps"); return l && l.getAttribute("role") === "img" ? l.getAttribute("aria-label") : null; });
check(/^\d of \d actions left$/.test(lampName || ""), `The rig card's action lamps read as an image named "${lampName}"`);
await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); for (const t of m.D.states[p.at].trails) { if (m.act({ type: "attemptTrail", trail: t }) !== false && m.g.attempt) break; } });
await page.waitForTimeout(600);
const meterName = await page.evaluate(() => { const m = document.querySelector(".tray .meter"); return m && m.getAttribute("role") === "group" ? m.getAttribute("aria-label") : null; });
check(/^Roll \d+.* against \d+$/.test(meterName || ""), `The dice tray's roll meter reads as a group named "${meterName}"`);
await page.keyboard.press("Escape");
// recap: after the computer drives, you see what it did
await page.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); g.attempt = null; p.mustClear = false; m.act({ type: "endTurn" }); });
await page.waitForFunction(() => window.__msg.g.round > 1 && window.__msg.g.turn === 0 && !document.body.classList.contains("cpu-turn"), null, { timeout: 60000 });
const recap = await page.evaluate(() => { const r = document.querySelector("#side .yt-card"); return r ? r.textContent : ""; });
check(/Computer/.test(recap), "Side panel recaps the computer's turn (" + recap.slice(0, 80) + ")");
await page.click("#side .recap-x");
check(await page.locator("#side .recap").count() === 0, "Recap dismisses");
// quick rules: tapping the action lamps explains them; the tip links to How to play
// the desktop side panel now has pages: the turn card with the lamps is on the Gear page
if (await page.locator('#desk-keys [data-panel="gear"]').isVisible().catch(() => false)) await page.click('#desk-keys [data-panel="gear"]');
await page.locator("#side .lamps").first().click();
check(/Actions: 6 in 2H/.test(await page.locator("#tip").textContent().catch(() => "")), "Tapping the action lamps explains actions");
await page.click("#tip .tip-more");
check(await page.locator("#sheet h2", { hasText: "How to play" }).count() === 1, "Tip links to How to play");
await page.keyboard.press("Escape");
// trail run strip: a failed stage cracks in a brief overlay; a cleared stage lights up
await page.evaluate(() => window.MSGTray.failFlash("t9", 1));
await page.waitForTimeout(500); await page.locator(".run-flash").screenshot({ path: "/tmp/msg-shots/run-fail.png" });
check(await page.locator(".run-flash .run-stage.failed .crack").count() === 1, "Failed stage shows a crack");
check(await page.locator(".run-flash .run-stage.done").count() === 1, "Stages before the failure show as cleared");
await page.evaluate(() => document.body.append(Object.assign(window.MSGTray.strip(window.__msg.E.trailById("t10"), 2, { justDone: 1, from: 1 }), { id: "strip-test" })));
check(await page.locator("#strip-test .just-done").count() === 1, "Cleared stage gets the light-up state");
await page.evaluate(() => document.querySelector("#strip-test").remove());
// finish screen and rematch
const rigs0 = await page.evaluate(() => { const m = window.__msg, g = m.g; g.players[0].path = ["UT", "CO", "KS", "MO"]; g.phase = "over"; g.winner = 0; g.players[0].score = 31; g.players[0].badges = ["t9"]; m.winScreen(); return g.players.map((p) => p.rig).join(); });
check(await page.locator("#sheet .fp-row").count() === 2, "Finish screen ranks every driver");
check(await page.locator("#sheet .finish-map .fm-route").count() >= 1, "Finish screen draws the routes");
await page.setViewportSize({ width: 393, height: 852 });
await page.locator("#sheet").screenshot({ path: "/tmp/msg-shots/finish.png" });
await page.click("#sheet >> text=Rematch, same rigs");
const after = await page.evaluate(() => { const g = window.__msg.g; return { phase: g.phase, rigs: g.players.map((p) => p.rig).join() }; });
check(after.phase === "setup" && after.rigs === rigs0, "Rematch starts a new game with the same rigs");
// saves: game code export/import, and a damaged save doesn't break the home screen
if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
await page.click("#btn-menu");
await page.click('#sheet >> role=button[name="Game code (play on another device)"]');
const code = await page.locator("#sheet .code-box").inputValue();
check(code.startsWith("MSG1."), "Menu shows a game code");
await page.evaluate(() => localStorage.setItem("msg-games-v1", "{broken"));
await page.reload();
await page.waitForTimeout(800);
check(/damaged/.test(await page.evaluate(() => document.body.textContent)), "A damaged save shows a notice instead of breaking");
check(await page.isHidden("#btn-continue"), "No Continue button without a good save");
await page.click("#btn-code");
await page.fill("#sheet .code-box", code);
await page.click("#sheet >> text=Open game");
check(await page.evaluate(() => !!window.__msg.g && ["setup", "play"].includes(window.__msg.g.phase)), "A game code opens the game");
check(await page.evaluate(() => JSON.parse(localStorage.getItem("msg-games-v1")).length) === 1, "Opened game is saved locally");
const long = await page.evaluate(() => document.getAnimations().filter((a) => { const t = a.effect && a.effect.getTiming(); return t && (t.iterations === Infinity || Number(t.duration) > 400); }).length);
check(long === 0, `No long or looping animations with reduced motion (${long})`);
// A gear card key's label stands in for its text, so it names the band too: the group and when it's played.
const gearLabels = await page.evaluate(() => window.MSGData.gearIds.map((id) => {
  const c = window.MSGData.gear[id], b = window.MSGHand.card(id, { button: true, small: true });
  const band = b.querySelector(".gcard-band i").textContent, when = b.querySelector(".gcard-band b").textContent;
  const l = b.getAttribute("aria-label");
  return l.startsWith(c.name + ", " + band) && (!when || l.includes(when.toLowerCase())) && l.endsWith(c.text) ? "" : id + ": " + l;
}).filter(Boolean));
check(gearLabels.length === 0, "Gear card keys name their group and when they're played" + (gearLabels.length ? ": " + gearLabels.slice(0, 3).join(" | ") : ""));
check(errors.length === 0, "No page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
