// Reload test, mid-roll: a reload (the claude.ai offline copy reloads on every publish) while a trail run is
// open brings back the same run at the same stage with the dice tray showing, and a reload while a computer
// is in the middle of a run lets the computer finish its turn and hand the game back. Serves client/ itself.
// Run: node client/games/mud-steel-glory/tests/reload-roll.mjs   ("Reload mid-roll checks passed.")
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let bad = 0; const check = (c, m) => { console.log((c ? "ok - " : "FAIL: ") + m); if (!c) bad++; };
const snap = (page) => page.evaluate(() => { const g = window.__msg.g; const a = g.attempt;
  return { phase: g.phase, turn: g.turn, round: g.round, attempt: a ? { kind: a.kind, stage: a.stage, dice: (a.dice || []).length } : null }; });
async function newGame(page) {
  await page.goto(url); await page.waitForTimeout(600);
  await page.click("#btn-new"); await page.waitForTimeout(200);
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start"); await page.waitForTimeout(800);
}
// Plays until `want` holds: people pick a start and open a run (or end the turn); computers play on their own.
async function playUntil(page, want, ownRun) {
  for (let i = 0; i < 300; i++) {
    const s = await page.evaluate(() => { const g = window.__msg.g; const seat = g.phase === "setup" ? g.setupOrder[g.setupIndex] : g.turn;
      return { phase: g.phase, human: !g.players[seat].cpu, attempt: !!g.attempt }; });
    if (want(s)) return true;
    await page.evaluate(() => { document.querySelector(".handoff:not([hidden]) .key-amber")?.click(); });
    if (s.human) await page.evaluate((ownRun) => { const g = window.__msg.g, D = window.__msg.D, act = window.__msg.act;
      if (g.phase === "setup") { act({ type: "chooseStart", state: "AL" }); if (window.__msg.g.phase === "setup" && window.__msg.g.setupOrder[window.__msg.g.setupIndex] === g.turn) act({ type: "chooseStart", state: "GA" }); return; }
      if (ownRun && !g.attempt) {
        const here = D.states[g.players[g.turn].at];
        for (const t of here.trails || []) { act({ type: "attemptTrail", trail: t }); if (window.__msg.g.attempt) return; }
        const next = here.adj.find((st) => (D.states[st].trails || []).length);
        if (next && act({ type: "move", to: next }) !== false && window.__msg.g.players[g.turn].at === next) return;
      }
      act({ type: "endTurn" });
    }, ownRun);
    await page.waitForTimeout(150);
  }
  return false;
}
for (const size of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  const ctx = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("msg-tips", "9"); } catch (e) {} });
  let page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const tag = size.width + "x" + size.height;
  await newGame(page);
  check(await playUntil(page, (s) => s.phase === "play" && s.human && s.attempt, true), tag + ": a trail run is open on your turn");
  const before = await snap(page);
  await page.reload(); await page.waitForTimeout(1500);
  const after = await snap(page);
  check(JSON.stringify(after) === JSON.stringify(before), tag + ": the same run at the same stage after a reload " + JSON.stringify(after));
  check(await page.evaluate(() => { const s = document.getElementById("screen-game"); return !s.hidden && s.classList.contains("rolling"); }), tag + ": the dice tray shows again");
  // A computer in the middle of a run.
  await page.evaluate(() => localStorage.clear()); await page.close();
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await ctx.addInitScript(() => { try { localStorage.setItem("msg-tips", "9"); } catch (e) {} });
  await newGame(page);
  check(await playUntil(page, (s) => s.phase === "play" && !s.human && s.attempt, false), tag + ": a computer is mid-run");
  const cpu = await snap(page);
  await page.reload(); await page.waitForTimeout(1000);
  let handedBack = false;
  for (let i = 0; i < 40 && !handedBack; i++) { await page.waitForTimeout(500); const s = await snap(page); handedBack = s.turn !== cpu.turn || s.round !== cpu.round; }
  check(handedBack, tag + ": after a reload the computer finishes its turn and hands the game on");
  check(!errors.length, tag + ": no console errors " + errors.join(" | "));
  await ctx.close();
}
await browser.close(); server.close();
console.log(bad ? `Reload mid-roll checks FAILED (${bad}).` : "Reload mid-roll checks passed.");
process.exit(bad ? 1 : 0);
