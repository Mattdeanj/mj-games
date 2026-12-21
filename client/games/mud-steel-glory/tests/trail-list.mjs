// The trail list game (8 trails each) from the New game screen to the finish: seat 1 a person,
// played by script through the real UI's act(), seat 2 a computer, on a phone and a short phone.
// Run: node client/games/mud-steel-glory/tests/trail-list.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."); // client/
const out = process.argv[2] || "/tmp/msg-shots";
fs.mkdirSync(out, { recursive: true });
const pwPath = process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(pathToFileURL(pwPath).href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let failed = false;
function check(c, m) { if (!c) { failed = true; console.error("FAIL:", m); } else console.log("ok -", m); }

for (const [name, vp, mobile] of [["phone", { width: 393, height: 852 }, true], ["short phone", { width: 393, height: 660 }, true]]) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url);
  await page.click("#btn-new");
  await page.locator(".seat").nth(1).locator(".seat-kind .chip").nth(1).click(); // seat 2: computer
  check(await page.locator('.setup-mode [data-mode="expedition"]').getAttribute("aria-checked") === "true" && !(await page.locator(".setup-foot .target").isVisible()), name + ": Trail list is the default game");
  await page.click('.setup-mode [data-mode="points"]');
  check(await page.locator(".setup-foot .target").isVisible(), name + ": the quick game shows its points target");
  await page.click('.setup-mode [data-mode="expedition"]');
  check(await page.locator('.setup-mode [data-mode="expedition"]').getAttribute("aria-checked") === "true" && await page.locator('.setup-count [data-count="2"]').getAttribute("aria-checked") === "true", name + ": Trail list is picked and the driver count stays");
  check(!(await page.locator(".setup-foot .target").isVisible()) && /dealt 4 trails/.test(await page.locator("#mode-note").innerText()), name + ": the points target goes and the note explains the list");
  await page.click("#btn-start");
  await page.waitForTimeout(900);
  const s0 = await page.evaluate(() => { const g = window.__msg.g, E = window.__msg.E; return { mode: g.mode, dealt: g.players.map((p) => p.tickets.length), dark: document.querySelectorAll("#map .no-start").length, rings: document.querySelectorAll("#map .pin-mine").length, held: document.querySelectorAll("#map .pin-held").length, scores: document.querySelector("#scores").innerText.replace(/\s+/g, " "), starts: E.startStates(g).length }; });
  check(s0.mode === "expedition" && s0.dealt.join() === "4,4", name + ": each driver is dealt 4 trails");
  check(s0.dark === 0 && s0.starts > 40, name + ": every state can be a start");
  check(s0.rings >= 2 && s0.rings <= 4 && s0.held === 8, name + ": the picker's dealt trails are ringed (" + s0.rings + " states) and all 8 dealt trails are marked");
  check(/0\s*\/\s*8/.test(s0.scores) && !/\/\s*30/.test(s0.scores), name + ": the chips count trails out of 8 (" + s0.scores + ")");
  await page.getByRole("button", { name: "See the trail lists" }).click();
  await page.waitForTimeout(400);
  const s1 = await page.evaluate(() => { const sh = document.querySelector("#sheet"); return { rows: sh.querySelectorAll(".tl-row").length, todo: sh.querySelectorAll("button.tl-slot.todo").length, words: [...sh.querySelectorAll("button.tl-slot .tl-state")].every((n) => n.textContent === "To claim"), wide: [...sh.querySelectorAll(".tl-row")].some((r) => r.getBoundingClientRect().right > innerWidth + 1), small: [...sh.querySelectorAll(".tl-txt small")].some((n) => parseFloat(getComputedStyle(n).fontSize) < 11) }; });
  check(s1.rows === 8 && s1.todo === 8 && s1.words, name + ": the lists sheet shows both drivers' 4 dealt trails, each marked To claim");
  check(!s1.wide && !s1.small, name + ": the list rows fit the screen");
  // Opened before any start is picked, the sheet's bottom row used to sit below the screen. Two
  // drivers' lists now fit a 852 px phone whole; a shorter one scrolls inside the sheet to the end.
  const s2 = await page.evaluate(async () => { const sh = document.querySelector("#sheet"), r = sh.getBoundingClientRect(); const fits = sh.scrollHeight <= sh.clientHeight + 1; sh.scrollTop = sh.scrollHeight; await new Promise((f) => setTimeout(f, 100)); const last = [...sh.querySelectorAll(".tl-row")].pop().getBoundingClientRect(); const out = { fits, top: r.top, bottom: Math.round(sh.getBoundingClientRect().bottom), lastBottom: Math.round(last.bottom), h: innerHeight }; sh.scrollTop = 0; return out; });
  check(s2.top >= 0 && s2.bottom <= s2.h && s2.lastBottom <= s2.h, name + ": the lists sheet stays on screen and its last row can be reached (" + JSON.stringify(s2) + ")");
  if (vp.height >= 800) check(s2.fits, name + ": both drivers' lists fit without scrolling");
  await page.screenshot({ path: path.join(out, "trail-list-" + name.replace(" ", "-") + "-lists.png") });
  await page.locator("#sheet .close").first().click().catch(() => {});
  const t0 = Date.now();
  let shotMid = false, bookSeen = false;
  let steps = 0, stuck = 0, lastSig = "";
  while (Date.now() - t0 < 600000) {
    const st = await page.evaluate(() => {
      const m = window.__msg, g = m.g;
      if (!g) return "none";
      if (g.phase === "over") return "over";
      const vis = (s) => { const n = document.querySelector(s); return n && !n.hidden && n.offsetParent !== null; };
      if (vis("#handoff")) { document.querySelector("#handoff .key-amber").click(); return "handoff"; }
      const cer = document.querySelector(".ceremony button"); if (cer) { cer.click(); return "ceremony"; }
      const cur = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : m.E.current(g);
      if (cur.cpu) { const skip = [...document.querySelectorAll(".cpu-bar button")].find((b) => b.textContent === "Skip"); if (skip) skip.click(); return "cpu"; }
      if (vis("#sheet")) { const c = document.querySelector("#sheet .close"); if (c) c.click(); }
      const a = window.MSGAI.next(g, "boss");
      const r = m.act(a);
      return (r && r.ok === false ? "bad:" + a.type + ":" + r.error : "act:" + a.type) + "|" + g.round + ":" + g.turn + ":" + g.log.length;
    });
    if (st === "over") break;
    if (!shotMid && st.startsWith("act:") && await page.evaluate(() => window.__msg.g.round >= 8 && !window.__msg.g.attempt)) {
      shotMid = true;
      // the Trails key: a page per driver, colour for claimed, grey for dealt and unclaimed, rings for open picks
      await page.click("#atlas-guide"); await page.waitForTimeout(350);
      const bk = await page.evaluate(() => { const sh = document.querySelector("#sheet"), pg = sh.querySelector(".tb-pager"), g = window.__msg.g, E = window.__msg.E; const pr = E.progress(g, g.players[0]); const first = pg.children[0];
        return { pages: pg.children.length, pressed: [...sh.querySelectorAll(".tb-tab")].map((b) => b.getAttribute("aria-pressed")).join(), need: first.querySelectorAll(".tb-cell.need").length, wantNeed: pr.slots.filter((s) => s.kind === "assigned" && !s.done).length, rings: first.querySelectorAll(".tb-ring").length, wantRings: pr.slots.filter((s) => s.kind === "choice" && !s.done).length, have: first.querySelectorAll(".tb-cell.have").length, badges: g.players[0].badges.length, wide: sh.scrollWidth > sh.clientWidth + 1, small: [...sh.querySelectorAll("button.tb-cell, .tb-tab")].some((b) => b.getBoundingClientRect().height < 40) }; });
      check(bk.pages === 2 && bk.pressed === "true,false", name + ": the Trails key opens on the driver's own page, one page per driver");
      check(bk.need === bk.wantNeed && bk.rings === bk.wantRings && bk.have === bk.badges, name + ": claimed trails in colour (" + bk.have + "), dealt ones still needed in grey (" + bk.need + "), open picks as rings (" + bk.rings + ")");
      check(!bk.wide && !bk.small, name + ": the Trails page fits and its keys are finger-sized");
      await page.evaluate(() => { const pg = document.querySelector(".tb-pager"); pg.scrollTo({ left: pg.clientWidth, behavior: "auto" }); }); await page.waitForTimeout(300);
      check(await page.evaluate(() => [...document.querySelectorAll(".tb-tab")].map((b) => b.getAttribute("aria-pressed")).join()) === "false,true", name + ": swiping shows the other driver's trails");
      await page.screenshot({ path: path.join(out, "trail-list-" + name.replace(" ", "-") + "-trails-key.png") });
      await page.locator("#sheet .close").first().click();
      await page.evaluate(() => { const c = document.querySelector("#scores .score"); if (c) c.click(); });
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => { const sh = document.querySelector("#sheet"), g = window.__msg.g, E = window.__msg.E; return { rows: sh ? sh.querySelectorAll(".tl-row").length : 0, done: sh ? sh.querySelectorAll(".tl-slot.done").length : -1, filled: E.progress(g, g.players[0]).filled }; });
      check(m.rows === 4 && m.done === m.filled, name + ": a driver's chip opens their list, " + m.filled + " slots shown filled by round 8");
      await page.screenshot({ path: path.join(out, "trail-list-" + name.replace(" ", "-") + "-mid.png") });
    }
    if (st.startsWith("bad:")) { stuck++; if (stuck > 50) { check(false, name + ": the script's action keeps failing (" + st + ")"); break; } }
    if (st === lastSig) { stuck++; if (stuck > 400) { check(false, name + ": game stalled at " + st); break; } } else if (!st.startsWith("bad:")) stuck = 0;
    lastSig = st; steps++;
    await page.waitForTimeout(st === "cpu" ? 120 : 30);
  }
  const over = await page.evaluate(() => window.__msg.g.phase === "over");
  check(over, name + ": the game reached the finish (" + steps + " steps, " + Math.round((Date.now() - t0) / 1000) + "s)");
  await page.waitForTimeout(600);
  const last = page.locator(".ceremony button"); if (await last.count()) await last.first().click(); // "See the finish"
  await page.waitForTimeout(1200);
  check(await page.locator(".finish-podium").first().isVisible().catch(() => false), name + ": the finish screen shows");
  const fin = await page.evaluate(() => { const g = window.__msg.g, E = window.__msg.E, w = g.players[g.winner]; return { won: E.progress(g, w).filled, best: Math.max(...g.players.map((p) => E.progress(g, p).filled)), sub: document.querySelector("#sheet").innerText, stolen: g.players.some((p) => p.badges.some((id) => { const o = E.reservedFor(g, id); return o != null && o !== p.id; })), first: document.querySelector(".fp-row").classList.contains("won") }; });
  check(fin.won === fin.best && fin.first && /trail list|8-trail/i.test(fin.sub) && /of 8 on the list/.test(fin.sub), name + ": the winner has the fullest list (" + fin.won + " of 8) and the finish says so");
  check(!fin.stolen, name + ": nobody claimed a trail dealt to another driver");
  await page.screenshot({ path: path.join(out, "trail-list-" + name.replace(" ", "-") + "-finish.png") });
  // the replay scrubs: round 0 shows only the starts, mid-game shows fewer claim pins than the end
  const pins = async () => page.locator("#sheet .fm-claim").count();
  const endPins = await pins();
  const rng = page.locator('#sheet input[aria-label="Replay round"]');
  check(await rng.count() === 1 && endPins > 0, name + ": the replay scrubber shows claim pins (" + endPins + ")");
  if (await rng.count()) {
    await rng.fill("0"); await rng.dispatchEvent("input");
    check(await pins() === 0, name + ": round 0 shows no claims");
    const mid = await page.evaluate(() => Math.floor(window.__msg.g.round / 2));
    await rng.fill(String(mid)); await rng.dispatchEvent("input");
    const mp = await pins(); check(mp <= endPins, name + ": mid-game shows " + mp + " of " + endPins + " claims");
    await page.screenshot({ path: path.join(out, "trail-list-" + name.replace(" ", "-") + "-replay.png") });
  }
  // a finished game: the finish can be closed and brought back, and Home says what its key opens
  await page.locator("#sheet .close").first().click();
  await page.waitForTimeout(300);
  const pill = page.locator("#map-hint .next-pill");
  check(await pill.count() === 1 && /won/i.test(await pill.innerText()), name + ": with the finish closed, the map line offers it again");
  await pill.click(); await page.waitForTimeout(700);
  check(await page.locator(".finish-podium").first().isVisible().catch(() => false), name + ": the finish screen reopens");
  await page.reload(); await page.waitForTimeout(900);
  const home = page.locator("#btn-continue");
  check(await home.isVisible() && /finished/i.test(await home.innerText()), name + ": Home offers to see the finished game, not to continue it");
  await home.click(); await page.waitForTimeout(1500);
  check(await page.locator(".finish-podium").first().isVisible().catch(() => false), name + ": opening the finished game shows its finish");
  check(errors.length === 0, name + ": no console errors" + (errors.length ? " (" + errors.slice(0, 3).join(" | ") + ")" : ""));
  await ctx.close();
}
await browser.close();
server.close();
if (failed) process.exit(1);
console.log("Trail list checks passed.");
