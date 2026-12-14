// Phone play (393x852 portrait): full-screen map, dock tabs, pull-up drawer, camera follow.
// Run: node client/games/mud-steel-glory/tests/phone.mjs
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
function check(c, m) { if (!c) { failed = true; console.error("FAIL:", m); } else console.log("ok -", m); }
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
const page = await ctx.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url);
await page.click("#btn-new"); await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await page.click("#btn-start");
for (let i = 0; i < 2; i++) { if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break; await page.click('[data-st="NH"]', { force: true }); await page.click("#sheet .key-amber"); }
if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
await page.waitForTimeout(1800);
check(await page.evaluate(() => document.body.classList.contains("phone")), "phone layout is on");
check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2), "no page scroll during play");
const mapH = await page.evaluate(() => document.querySelector(".map").getBoundingClientRect().height);
check(mapH > 600, "map fills the screen (" + Math.round(mapH) + "px tall)");
const ny = await page.locator('[data-st="NH"] path.fill').boundingBox();
check(ny && ny.width > 12, "camera frames the driver's region (NH " + (ny ? Math.round(ny.width) : 0) + "px wide)");
await page.screenshot({ path: "/tmp/msg-shots/phone2-map.png" });
await page.click('.dock-tab[data-tab="rig"]');
await page.waitForTimeout(400);
check(await page.locator("#side.open .dash").isVisible(), "Rig tab opens the dashboard drawer");
const db = await page.locator("#side .dash").boundingBox();
check(db && db.y + db.height <= 852 - 60, "dashboard fits above the dock");
await page.screenshot({ path: "/tmp/msg-shots/phone2-rig.png" });
await page.click('.dock-tab[data-tab="here"]');
await page.waitForTimeout(400);
check(await page.locator("#side .here-card").isVisible(), "Here tab shows the state card");
await page.screenshot({ path: "/tmp/msg-shots/phone2-here.png" });
await page.click('.dock-tab[data-tab="here"]');
await page.waitForTimeout(400);
check(await page.evaluate(() => !document.querySelector("#side").classList.contains("open")), "tapping the open tab closes the drawer");
// tap to drive: first tap previews (Go bar), Go drives
await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.mustClear = false; m.refresh(); });
await page.locator('[data-st="MA"] path.fill').click({ force: true });
check(await page.locator("#go-bar").isVisible(), "tapping a neighbour shows the Go bar (no sheet)");
check(await page.isHidden("#sheet"), "no sheet for a plain move");
await page.screenshot({ path: "/tmp/msg-shots/phone2-go.png" });
await page.click("#go-bar .go-go");
await page.waitForTimeout(500);
check(await page.evaluate(() => window.__msg.E.current(window.__msg.g).at) === "MA", "Go drives there");
// snapping: a tap just off a reachable small state picks that state
await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.mustClear = false; m.refresh(); });
const ri = await page.evaluate(() => { const svg = document.querySelector("#map"), st = window.MSGMap.states.RI, pt = svg.createSVGPoint(); pt.x = st.x + 9; pt.y = st.y + 9; const sp = pt.matrixTransform(svg.getScreenCTM()); return [sp.x, sp.y]; });
await page.mouse.click(ri[0], ri[1]);
const pend = await page.evaluate(() => document.querySelector("#go-bar b") && document.querySelector("#go-bar b").textContent);
check(/Rhode Island|Connecticut|Massachusetts/.test(pend || ""), "a tap near a small state snaps to a reachable one (" + pend + ")");
await page.evaluate(() => { const b = document.querySelector("#go-bar"); if (b) b.remove(); });
// a trail run opens in the drawer over the map: tray first, rig controls reachable
await page.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; g.t.used = 0; m.refresh(); m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); });
await page.waitForTimeout(900);
check(await page.locator("#side.open .tray").isVisible(), "a trail run opens the tray in the drawer");
check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2), "still no page scroll during a run");
const trayBox = await page.locator("#side .tray .tray-keys").boundingBox();
check(trayBox && trayBox.y + trayBox.height <= 852 - 60, "roll keys are on screen without scrolling");
await page.screenshot({ path: "/tmp/msg-shots/phone2-run.png" });
// chunk 64: the Gear tab opens mid-run (it used to snap back to the tray); cards say when they help
await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.gear = ["coilovers", "winch"]; m.refresh(); });
await page.click('.dock-tab[data-tab="gear"]');
await page.waitForTimeout(300);
check(await page.locator("#side.open .gear-card").isVisible(), "Gear tab opens during a run");
check(await page.locator(".gear-card .gcard.ready").count() === 1 && /Saves a failure|Offered if you fall short/.test(await page.locator(".gear-card .gcard.later").innerText()), "playable gear glows, the save says when it works");
check(await page.evaluate(() => { const h = document.querySelector(".gear-card .hand.roomy"), cs = h ? [...h.querySelectorAll(".gcard")] : []; return cs.length === 2 && cs.every((c) => c.getBoundingClientRect().width >= 140 && getComputedStyle(c.querySelector(".gcard-text")).display !== "none") && Math.abs(cs[0].getBoundingClientRect().top - cs[1].getBoundingClientRect().top) < 2; }), "two cards sit two-up, large, with their text (chunk 102)");
await page.click('.dock-tab[data-tab="rig"]');
// chunk 63: score chips stay on one row with name and score / target apart
const chips = await page.evaluate(() => [...document.querySelectorAll("#scores .score")].map((b) => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top), pts: b.querySelector(".sc-pts").textContent }; }));
check(chips.length >= 2 && chips.every((c) => c.top === chips[0].top) && chips.every((c) => /^\d+\/\d+$/.test(c.pts)), "score chips on one row, score / target (" + chips.map((c) => c.pts).join(", ") + ")");
await page.evaluate(() => { const m = window.__msg, g = m.g; if (g.attempt) { g.attempt = null; m.refresh(); } });
// turn pill: actions left + transfer case on the map, opens the Rig panel
check(await page.locator("#turn-pill").isVisible(), "turn pill shows actions left on the map");
check(/\d+ actions?/i.test(await page.locator("#turn-pill").innerText()), "turn pill reads '" + (await page.locator("#turn-pill").innerText()).replace(/\s+/g, " ") + "'");
// setup advisor on the Here card: best setup that fits this turn, one key to make it
await page.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; p.tc = "2H"; p.front = p.rear = p.sway = false; p.tire = "H"; p.mode = "auto"; g.t.used = 0; m.refresh(); });
await page.click('.dock-tab[data-tab="here"]');
await page.waitForSelector(".advise-go", { timeout: 5000 });
const usedBefore = await page.evaluate(() => window.__msg.g.t.used);
await page.locator(".advise-go").first().click();
await page.waitForTimeout(400);
check(await page.evaluate((u) => { const m = window.__msg, p = m.E.current(m.g); return m.g.t.used === u && p.tc === "2H"; }, usedBefore) && await page.locator("#side.open .dash").isVisible(), "the advice's Dashboard key opens the dashboard and changes nothing itself (the rig is only set there)");
// chunk 100: the controls the advice names are ringed on the dashboard; a ring goes once its control is set
{
  const want = await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); return { tc: p.tc, rings: document.querySelectorAll("#side .dash .goal-ring.on").length, note: (document.querySelector("#side .dash-goalnote") || {}).textContent || "" }; });
  check(want.rings >= 1 && /ringed/.test(want.note), "the dashboard rings the advised controls (" + want.rings + " ringed, note '" + want.note + "')");
  const ringedTc = await page.evaluate(() => { const r = [...document.querySelectorAll("#side .tcase .goal-ring")].findIndex((n) => n.classList.contains("on")); return r < 0 ? null : ["2H", "4H", "4L"][r]; });
  if (ringedTc) {
    await page.evaluate((to) => { window.__msg.act({ type: "shift", to }); }, ringedTc);
    await page.waitForTimeout(200);
    check(await page.evaluate(() => !document.querySelector("#side .tcase .goal-ring.on")), "the transfer case ring goes once it's shifted to " + ringedTc);
  }
  // all labels on the dashboard are at least 9 px at 393 px (chunk 99)
  const small = await page.evaluate(() => { const svg = document.querySelector("#side .dash-svg"), k = svg.getBoundingClientRect().width / 900; return [...svg.querySelectorAll("text")].filter((t) => t.textContent && parseFloat(getComputedStyle(t).fontSize) * k < 9).map((t) => t.textContent); });
  check(!small.length, "every dashboard label is >= 9px on a phone" + (small.length ? " (" + small.join(", ") + ")" : ""));
  await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.tc = "2H"; p.front = p.rear = p.sway = false; m.refresh(); });
}
// chunk 65: the log groups by round; a line naming a state shows it on the map
await page.click('.dock-tab[data-tab="log"]').catch(() => {});
await page.waitForTimeout(300);
check(await page.locator("#side .log-round").count() >= 1, "trail log is grouped by round");
const seeLine = page.locator("#side button.log-line").first();
check(await page.evaluate(() => { const b = document.querySelector("#side button.log-line"); return !!b && !/map/i.test(b.innerText) && !!b.querySelector(".log-see svg") && b.getBoundingClientRect().height >= 40; }), "log rows are whole-row buttons with a pin, no 'Map' text (chunk 101)");
if (await seeLine.count()) {
  await seeLine.click();
  await page.waitForTimeout(300);
  check(await page.evaluate(() => !document.querySelector("#side").classList.contains("open") && !!document.querySelector(".st.ping")), "tapping a log line closes the drawer and marks the state");
} else check(false, "a log line names a state");
// chunk 66: the map hint suggests the next move and taps through to it
await page.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; p.front = p.rear = false; g.t.used = 0; m.refresh(); });
await page.waitForTimeout(200);
check(/run the trail here/i.test(await page.locator(".next-pill").innerText().catch(() => "")), "map hint: run the trail here");
await page.click(".next-pill");
await page.waitForTimeout(350);
check(await page.locator("#side.open .here-card").isVisible(), "tapping the hint opens Here");
await page.click('.dock-tab[data-tab="here"]');
await page.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.doneHere = p.at; m.refresh(); });
await page.waitForTimeout(200);
const nextTxt = await page.locator(".next-pill").innerText().catch(() => "");
check(/^Next · \w/i.test(nextTxt) && /pts/i.test(nextTxt), "after a run the hint names the next trail state (" + nextTxt + ")");
const pb = await page.locator(".next-pill").boundingBox(), dk = await page.locator("#dock").boundingBox();
check(pb && dk && pb.y + pb.height <= dk.y && pb.x >= 0 && pb.x + pb.width <= 393, "hint pill sits on the map above the dock");
await page.click(".next-pill");
await page.waitForTimeout(350);
check(await page.locator("#go-bar").isVisible(), "tapping the hint previews the drive (Go bar)");
await page.click('.dock-tab[data-tab="log"]'); await page.click('.dock-tab[data-tab="log"]');
await page.evaluate(() => { const m = window.__msg; m.g.t.used = m.E.limit(m.g); m.refresh(); });
check(/end your turn/i.test(await page.locator("#map-hint").innerText()), "out of actions: the hint says end your turn");
await page.evaluate(() => { const m = window.__msg; m.g.t.used = 0; m.refresh(); });
// End turn with actions left takes a second tap
const t0 = await page.evaluate(() => window.__msg.g.turn);
await page.click(".dock-end");
await page.waitForTimeout(200);
check(await page.evaluate((t) => window.__msg.g.turn === t, t0) && /left\?/i.test(await page.locator(".dock-end").innerText()), "first End turn tap with actions left asks again");
await page.click(".dock-end");
await page.waitForFunction(() => window.__msg.g.turn !== 0 || window.__msg.g.round > 1, null, { timeout: 30000 });
check(true, "End turn in the dock passes the turn");
check(await page.locator("#handoff").isVisible(), "pass-and-play hand-off appears for the next driver");
check(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
// Batch 12 (chunks 67-68): a short phone (393x660). Here keys side by side; mid-run the roll keys and
// the quick rig fit without scrolling the drawer, and the full dashboard folds behind one key.
{
  const c2 = await browser.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true });
  await c2.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); localStorage.setItem("msg-guided", "1"); });
  const p2 = await c2.newPage(); const e2 = []; p2.on("pageerror", (e) => e2.push(String(e)));
  await p2.goto(url);
  await p2.click("#btn-new"); await p2.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p2.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p2.evaluate(() => window.__msg.g.phase !== "setup")) break; await p2.click('[data-st="TN"]', { force: true }); await p2.click("#sheet .key-amber"); }
  if (await p2.isVisible("#handoff")) await p2.click("#handoff .key-amber");
  await p2.waitForTimeout(900);
  await p2.click('.dock-tab[data-tab="here"]');
  await p2.waitForSelector("#side .trail .advise-go", { timeout: 5000 });
  await p2.waitForTimeout(350);
  const sb = await p2.locator("#side .trail .advise-go").first().boundingBox(), rb = await p2.locator("#side .trail > .key-amber").first().boundingBox();
  check(sb && rb && Math.abs(sb.y - rb.y) < 4 && rb.y + rb.height < 600, "660 tall: Set it up and Run sit side by side on screen");
  await p2.click('.dock-tab[data-tab="here"]');
  await p2.evaluate(() => { const m = window.__msg; m.act({ type: "attemptTrail", trail: m.D.states.TN.trails[0] }); });
  await p2.waitForTimeout(600);
  const dock2 = await p2.locator("#dock").boundingBox();
  const keys2 = await p2.locator("#side .tray-keys .key").evaluateAll((ns) => ns.map((n) => n.getBoundingClientRect().bottom));
  check(keys2.length >= 2 && Math.max(...keys2) <= dock2.y, "660 tall: roll keys show without scrolling");
  check(await p2.locator("#side .quick-rig, #rig-panel, .dash-tools").count() === 0 && await p2.locator("#side .dash").count() === 1, "mid-run the dashboard is the one place to change the rig (no second set of switches)");
  // chunk 72: gear that helps the roll shows as one-tap chips under the roll keys
  await p2.evaluate(() => { const m = window.__msg, me = m.E.current(m.g); me.gear = ["re-gear-kit", "v8-swap", "winch"]; m.refresh(); });
  await p2.waitForTimeout(300);
  const chips = await p2.locator("#side .tray .tray-gear .tg-chip").allTextContents();
  check(chips.length === 3 && /Re-Gear Kit/.test(chips[0]) && chips.some((c) => /Winch/.test(c)) && chips.some((c) => /V8 Swap/.test(c)), "mid-run the tray shows the whole hand, what helps first (" + chips.join(", ") + ")");
  check(await p2.locator("#side .tray .tg-chip.ready").count() >= 1, "cards that help now are marked");
  const tgb = await p2.locator("#side .tray .tray-gear .tg-chip").first().boundingBox(), kb = await p2.locator("#side .tray-keys").boundingBox();
  check(tgb && kb && tgb.y >= kb.y + kb.height - 1 && tgb.y + tgb.height <= dock2.y, "the gear sits right under the roll keys, on screen");
  await p2.click("#side .tray .tray-gear .tg-chip");
  await p2.waitForTimeout(300);
  await p2.click("#sheet .key-amber");
  await p2.waitForTimeout(300);
  check(await p2.evaluate(() => { const m = window.__msg, me = m.E.current(m.g); return me.gear.indexOf("re-gear-kit") < 0 && !!m.g.t.fx["re-gear-kit"] && !!m.g.attempt; }), "tap a card, Use it: it plays on this roll mid-attempt");
  check((await p2.locator("#side .tray .tray-gear .tg-chip").count()) === 2, "the rest of the hand stays in view");
  await p2.evaluate(() => { const m = window.__msg; if (m.g.attempt) m.act({ type: "commit" }); });
  await p2.waitForTimeout(900);
  await p2.waitForTimeout(1500);
  if (await p2.isVisible("#handoff")) { await p2.click("#handoff .key-amber"); await p2.waitForTimeout(600); }
  // chunk 70: obstacle card keys side by side; no Repair key without damage
  await p2.evaluate(() => { const m = window.__msg, me = m.E.current(m.g); me.doneHere = null; me.damage = 0; m.g.t.used = 0; m.g.t.obstacleFailed = false; m.act({ type: "move", to: "MS" }); document.querySelectorAll(".callout,.stamp,.ceremony").forEach((n) => n.remove()); });
  await p2.waitForTimeout(900);
  if (!(await p2.locator("#side.open").count())) await p2.click('.dock-tab[data-tab="here"]');
  await p2.waitForSelector("#side .obs-block .advise-go, #side .obs-block .advise-none, #side .obs-block .odds", { timeout: 5000 });
  await p2.waitForTimeout(350);
  const ob = await p2.evaluate(() => { const b = (s) => { const n = document.querySelector(s); return n ? n.getBoundingClientRect().toJSON() : null; }; return { go: b("#side .obs-block .advise-go"), att: b("#side .obs-block .obs-go"), rep: !!document.querySelector("#side .here-repair"), mc: window.__msg.E.current(window.__msg.g).mustClear }; });
  check(ob.mc && ob.att && ob.att.bottom < 600 && (!ob.go || Math.abs(ob.go.y - ob.att.y) < 4), "660 tall: obstacle card puts Set it up and Attempt side by side on screen");
  check(!ob.rep, "no Repair key when there's no damage");
  // chunk 71: the hand-off names where the next driver is and what to do
  await p2.evaluate(() => { const m = window.__msg; m.act({ type: "endTurn" }); });
  await p2.waitForTimeout(900);
  const ho = await p2.evaluate(() => { const h = document.querySelector("#handoff"); return h && !h.hidden ? { at: (h.querySelector(".ho-at") || {}).textContent, next: (h.querySelector(".ho-next") || {}).textContent, fit: h.querySelector(".key-amber").getBoundingClientRect().bottom <= innerHeight || h.scrollHeight > h.clientHeight } : null; });
  check(ho && /You're in Tennessee/.test(ho.at) && /^Next: /.test(ho.next || "") && ho.fit, "hand-off shows the incoming driver's state and Next (" + (ho ? ho.at + " / " + ho.next : "none") + ")");
  check(e2.length === 0, "660 tall: no page errors" + (e2.length ? ": " + e2.join(" | ") : ""));
  await c2.close();
}
// Batch 13 (chunks 74-75) on a short phone, solo against the computer.
{
  const c3 = await browser.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true });
  await c3.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p3 = await c3.newPage(); const e3 = []; p3.on("pageerror", (e) => e3.push(String(e)));
  await p3.goto(url);
  await p3.click("#btn-new"); await p3.click("#btn-start");
  for (let i = 0; i < 6; i++) {
    if (await p3.evaluate(() => window.__msg.g.phase !== "setup")) break;
    if (await p3.evaluate(() => window.__msg.E.current(window.__msg.g).cpu)) { await p3.waitForTimeout(700); continue; }
    await p3.click('[data-st="TN"]', { force: true }); await p3.click("#sheet .key-amber");
  }
  await p3.waitForFunction(() => window.__msg.g.phase === "play" && !window.__msg.E.current(window.__msg.g).cpu, null, { timeout: 30000 });
  // chunk 75: after the computer's turn, the Here tab opens with "Your turn": where, Next and what it did
  await p3.evaluate(() => { const m = window.__msg; m.act({ type: "endTurn" }); });
  await p3.waitForFunction(() => window.__msg.g.round > 1 && !window.__msg.E.current(window.__msg.g).cpu && !document.body.classList.contains("cpu-turn"), null, { timeout: 60000 });
  await p3.waitForTimeout(600);
  await p3.click('.dock-tab[data-tab="here"]'); await p3.waitForTimeout(400);
  // chunk 171: on this 660 px tall phone a Next line that only points at the Here card is dropped
  const yt = await p3.evaluate(() => { const c = document.querySelector("#side .yt-card"); if (!c) return null; const r = c.getBoundingClientRect(); return { at: (c.querySelector(".ho-at") || {}).textContent, next: !!c.querySelector(".ho-next") || !!document.querySelector("#side .here-card .run-key"), recap: c.querySelectorAll(".recap-list li").length, top: r.top, first: c === document.querySelector("#side .tab-on:not(.drawer-grip)") }; });
  check(yt && /You're in/.test(yt.at) && yt.next && yt.recap > 0 && yt.first, "solo: Your turn card leads the Here tab with where, Next and the computer's moves (" + JSON.stringify(yt) + ")");
  await p3.click("#side .yt-card .recap-x"); await p3.waitForTimeout(300);
  check(await p3.locator("#side .yt-card").count() === 0, "Got it dismisses the Your turn card");
  // chunk 74: coming up short with a Winch and a Shovel: each key says what it does, the failure says what it costs
  await p3.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); const k = Object.keys(g.obstacles).filter((s) => !g.obstacles[s].revealed)[0]; p.at = k; p.mustClear = true; g.obstacles[k].revealed = true; g.t.obstacleFailed = false; p.gear.push("winch", "shovel"); m.act({ type: "attemptObstacle" }); g.attempt.target = 99; m.refresh(); });
  await p3.waitForTimeout(500);
  await p3.locator("#side .tray-keys .key-rust").last().click();
  await p3.waitForTimeout(400);
  const sv = await p3.evaluate(() => [...document.querySelectorAll("#sheet .save-opt")].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height, bottom: r.bottom }; }));
  check(sv.length === 3 && /Winch.*No damage/.test(sv[0].t) && /Shovel.*again/.test(sv[1].t) && /Take the failure.*d4 damage.*turn ends/.test(sv[2].t), "save prompt says what Winch, Shovel and the failure do (" + sv.map((s) => s.t).join(" | ") + ")");
  check(sv.length === 3 && sv.every((s) => s.h >= 52 && s.bottom <= 660), "save keys are thumb-sized and on screen at 660");
  await p3.click("#sheet .save-opt.key-amber");
  await p3.waitForTimeout(600);
  check(await p3.evaluate(() => !window.__msg.E.current(window.__msg.g).mustClear && !window.__msg.g.attempt), "Use Winch clears the obstacle");
  // chunk 76: outside a run, a ready non-roll card marks the pill and the dock; the Here card offers the run's guards
  await p3.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g), D = m.D;
    const k = Object.keys(D.states).filter((s) => D.states[s].kind === "trail" && D.states[s].trails.some((t) => g.claimed[t] == null))[0];
    p.at = k; p.mustClear = false; p.doneHere = null; p.damage = 5; p.gear = ["roll-cage", "spare-tire", "coilovers"]; m.refresh(); });
  await p3.waitForTimeout(400);
  check(await p3.locator("#turn-pill .tp-gear").count() === 1 && /2 gear cards ready/.test(await p3.getAttribute("#turn-pill", "aria-label")), "turn pill marks ready gear");
  // chunk 90: the longest pill (gear ready, 4L locked) still clears the Fit key
  await p3.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.tc = "4L"; p.front = true; p.dmg0 = p.damage; p.damage = 12; m.refresh(); });
  await p3.waitForTimeout(300);
  const pf = await p3.evaluate(() => { const a = document.querySelector("#turn-pill").getBoundingClientRect(), f = document.querySelector("#map-zoom"); const b = f && !f.hidden && f.offsetParent ? f.getBoundingClientRect() : null; return { r: Math.round(a.right), fit: b ? Math.round(b.left) : null, w: innerWidth, t: document.querySelector("#turn-pill").innerText.replace(/\s+/g, " ") }; });
  check(pf.r <= pf.w - 8 && (pf.fit == null || pf.r <= pf.fit - 4), "longest turn pill fits beside Fit ('" + pf.t + "', right " + pf.r + ", Fit at " + pf.fit + ")");
  await p3.screenshot({ path: out + "/phone660-pill.png", clip: { x: 0, y: 0, width: 393, height: 160 } });
  await p3.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.tc = "2H"; p.front = false; p.damage = p.dmg0; delete p.dmg0; m.refresh(); });
  check(await p3.locator('.dock-tab.hot[data-tab="gear"]').count() === 1, "dock Gear dot is green with gear ready outside a run");
  await p3.click('.dock-tab[data-tab="here"]'); await p3.waitForTimeout(400);
  const hg = await p3.evaluate(() => [...document.querySelectorAll("#side .here-gear .tg-chip")].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height }; }));
  check(hg.length === 2 && /Roll Cage.*Guards this run/.test(hg.map((x) => x.t).join("|")) && /Spare Tire.*Fixes 5/.test(hg.map((x) => x.t).join("|")) && hg.every((x) => x.h >= 40), "Here card offers Roll Cage and Spare Tire for the run, not the roll card (" + hg.map((x) => x.t).join(" | ") + ")");
  await p3.screenshot({ path: out + "/phone660-here-gear.png" });
  await p3.locator("#side .here-gear .tg-chip").first().click(); await p3.waitForTimeout(400);
  check(await p3.locator("#sheet .key-amber").filter({ hasText: "Use it this turn" }).count() === 1, "a Here gear chip opens the card with its Use key");
  await p3.click("#sheet .key-amber"); await p3.waitForTimeout(400);
  check(await p3.evaluate(() => window.__msg.E.current(window.__msg.g).gear.length === 2), "using it from the Here card plays the card");
  check(e3.length === 0, "batch 13: no page errors" + (e3.length ? ": " + e3.join(" | ") : ""));
  await c3.close();
}
// Batch 21 (393x852): Here card order, folded claimed trails, the Reroll key's caption, a 5-stage run fits
{
  const c4 = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await c4.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p4 = await c4.newPage(); const e4 = []; p4.on("pageerror", (e) => e4.push(String(e)));
  await p4.goto(url);
  await p4.click("#btn-new"); await p4.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p4.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p4.evaluate(() => window.__msg.g.phase !== "setup")) break; await p4.click('[data-st="NH"]', { force: true }); await p4.click("#sheet .key-amber"); }
  if (await p4.isVisible("#handoff")) await p4.click("#handoff .key-amber");
  await p4.waitForTimeout(800);
  await p4.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; const ts = m.D.states.UT.trails; g.claimed[ts[0]] = 1; g.claimed[ts[2]] = 1; m.refresh(); });
  await p4.click('.dock-tab[data-tab="here"]'); await p4.waitForTimeout(1500);
  const rows = await p4.evaluate(() => [...document.querySelectorAll("#side .here-card .trail")].map((li) => ({ claimed: li.classList.contains("is-claimed"), run: !!li.querySelector(".run-key"), h: li.getBoundingClientRect().height, dot: !!li.querySelector(".claim-dot") })));
  const firstClaimed = rows.findIndex((r) => r.claimed);
  check(rows.length === 5 && firstClaimed === 3 && rows.slice(0, 3).every((r) => r.run), "Here card: runnable trails first, claimed ones last (" + rows.map((r) => (r.claimed ? "C" : r.run ? "R" : "o")).join("") + ")");
  check(rows.filter((r) => r.claimed).every((r) => r.h <= 52 && r.dot), "claimed trails fold to one row with the claimer's dot (" + rows.filter((r) => r.claimed).map((r) => Math.round(r.h)).join(", ") + " px)");
  await p4.screenshot({ path: out + "/phone-b21-here.png" });
  await p4.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.tc = "4H"; m.refresh(); m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[1] }); });
  await p4.waitForTimeout(1200);
  const rr = await p4.evaluate(() => { const b = document.querySelector(".tray-keys .rr-key"); return { cap: b.querySelector(".k-cost").textContent, dis: b.disabled, op: getComputedStyle(b).opacity, over: document.querySelector("#side .tray").getBoundingClientRect().right - innerWidth }; });
  check(/^pick dice · \d left$/.test(rr.cap) && rr.dis && rr.op === "1", "Reroll key waits with a readable hint ('" + rr.cap + "')");
  check(rr.over <= 0, "a five-stage run's tray fits the phone's width (" + Math.round(rr.over) + " px over)");
  await p4.locator(".dice .die").first().click(); await p4.waitForTimeout(200);
  const rr2 = await p4.evaluate(() => { const b = document.querySelector(".tray-keys .rr-key"); return { cap: b.querySelector(".k-cost").textContent, dis: b.disabled }; });
  check(/^1 die · \d left$/.test(rr2.cap) && !rr2.dis, "picking a die arms Reroll ('" + rr2.cap + "')");
  await p4.screenshot({ path: out + "/phone-b21-tray.png" });
  check(e4.length === 0, "batch 21: no page errors" + (e4.length ? ": " + e4.join(" | ") : ""));
  await c4.close();
}
// Batch 22 (393x852): folded claimed trails open a claim note; five-stage chips keep icon + target;
// the tray keeps full rules behind Why?
{
  const c5 = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await c5.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p5 = await c5.newPage(); const e5 = []; p5.on("pageerror", (e) => e5.push(String(e)));
  await p5.goto(url);
  await p5.click("#btn-new"); await p5.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p5.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p5.evaluate(() => window.__msg.g.phase !== "setup")) break; await p5.click('[data-st="NH"]', { force: true }); await p5.click("#sheet .key-amber"); }
  if (await p5.isVisible("#handoff")) await p5.click("#handoff .key-amber");
  await p5.waitForTimeout(800);
  await p5.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; const ts = m.D.states.UT.trails; g.claimed[ts[0]] = 1; g.claimLog.push({ trail: ts[0], player: 1, round: 1, state: "UT" }); m.refresh(); });
  await p5.click('.dock-tab[data-tab="here"]'); await p5.waitForTimeout(1200);
  const fk = p5.locator("#side .here-card .trail.is-folded .fold-key").first();
  check(await fk.getAttribute("aria-expanded") === "false" && await p5.locator("#side .claim-note").first().isHidden(), "a folded claimed trail starts closed");
  await fk.click(); await p5.waitForTimeout(200);
  const note = await p5.evaluate(() => { const n = document.querySelector("#side .claim-note"); return n && !n.hidden ? n.textContent : ""; });
  check(/^Claimed by .+ in round 1 for \d+ points\.$/.test(note) && await fk.getAttribute("aria-expanded") === "true", "tapping it opens the claim note ('" + note + "')");
  const kh = await fk.boundingBox();
  check(kh && kh.height >= 32, "the folded row is a comfortable tap (" + (kh ? Math.round(kh.height) : 0) + " px)");
  await p5.screenshot({ path: out + "/phone-b22-here.png" });
  await p5.evaluate(() => { window.__msg.refresh(); }); await p5.waitForTimeout(300);
  check(await p5.evaluate(() => { const n = document.querySelector("#side .claim-note"); return !!n && !n.hidden; }), "the note stays open through a redraw");
  await p5.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.tc = "4H"; m.refresh(); m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[1] }); });
  await p5.waitForTimeout(1200);
  const chips = await p5.evaluate(() => [...document.querySelectorAll("#side .tray .run-stage")].map((li) => { const s = li.querySelector("small"); return { cut: s.scrollWidth > s.clientWidth + 1, ic: li.querySelector(".rs-ic").offsetWidth > 0, word: li.querySelector(".rs-word").offsetWidth > 0, title: li.title }; }));
  check(chips.length >= 5 && chips.every((c) => !c.cut && c.ic && /target \d+/.test(c.title)), "five stage chips: no cut-off words, icon always shown, word in the tooltip (" + chips.map((c) => (c.word ? "W" : "i")).join("") + ")");
  const why = p5.locator("#side .tray .roll-why"), notes = p5.locator("#side .tray .roll-notes");
  const hit = await why.boundingBox();
  check(hit && hit.width >= 44 && hit.height >= 44 && await notes.isHidden(), "Why? starts folded with a 44px target");
  await why.click();
  check(await why.getAttribute("aria-expanded") === "true" && await notes.locator(".th-long").isVisible() && /free/.test(await notes.innerText()), "Why? reveals the reroll rules");
  await why.click();
  check(await why.getAttribute("aria-expanded") === "false" && await notes.isHidden(), "Why? closes the notes");
  await p5.screenshot({ path: out + "/phone-b22-tray.png" });
  check(e5.length === 0, "batch 22: no page errors" + (e5.length ? ": " + e5.join(" | ") : ""));
  await c5.close();
}
// Batch 23: no failure flash over the finish screen (393x852); one-line, readable reasons in the
// three-card fan (393x852); the lockers reminder moves to the dashboard on short phones (393x660)
for (const [w, h] of [[393, 852], [393, 660]]) {
  const c6 = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await c6.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p6 = await c6.newPage(); const e6 = []; p6.on("pageerror", (e) => e6.push(String(e)));
  await p6.goto(url);
  await p6.click("#btn-new"); await p6.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p6.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p6.evaluate(() => window.__msg.g.phase !== "setup")) break; await p6.click('[data-st="NH"]', { force: true }); await p6.click("#sheet .key-amber"); }
  if (await p6.isVisible("#handoff")) await p6.click("#handoff .key-amber");
  await p6.waitForTimeout(800);
  if (h === 852) {
    await p6.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.gear = ["rooftop-tent", "winch", "spare-tire"]; g.players.forEach((o) => { if (o !== me) o.gear = []; }); me.damage = 0; m.refresh(); });
    await p6.click('.dock-tab[data-tab="gear"]'); await p6.waitForTimeout(800);
    const why = await p6.evaluate(() => {
      const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x = x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      return [...document.querySelectorAll("#side .hand .gcard.later .gcard-now")].map((n) => {
        const cs = getComputedStyle(n), a = parseFloat((cs.backgroundColor.match(/[\d.]+/g) || [])[3] || 0), bg = (cs.backgroundColor.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
        const card = [239, 227, 196], mix = card.map((c, i) => Math.round(c * (1 - a) + bg[i] * a)); // the card's darkest cream under the tint
        const l1 = lum(cs.color), l2 = lum("rgb(" + mix.join(",") + ")");
        return { t: n.innerText.trim(), cr: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), one: n.scrollWidth <= n.clientWidth + 1 && n.clientHeight <= parseFloat(cs.lineHeight) * 1.5 + 8 };
      });
    });
    check(why.length === 3 && why.every((x) => x.cr >= 4.5 && x.one), "fan reasons are one line and >= 4.5:1 (" + why.map((x) => x.t + " " + x.cr.toFixed(1)).join(", ") + ")");
    const lbl = await p6.locator("#side .hand .gcard").first().getAttribute("aria-label");
    check(/Rivals have no gear/.test(lbl), "the card's label keeps the full reason");
    await p6.screenshot({ path: out + "/phone-b23-fan.png" });
    await p6.evaluate(() => { const m = window.__msg, g = m.g; window.MSGTray.failFlash(m.D.states.UT.trails[0], 1, m.E.current(g).rig); g.winner = g.players[0].id; g.phase = "over"; m.winScreen(); });
    await p6.waitForTimeout(300);
    check(await p6.evaluate(() => !document.querySelector(".run-flash")), "the finish screen clears a failure flash");
  } else {
    await p6.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.front = me.rear = false; m.refresh(); });
    await p6.click('.dock-tab[data-tab="here"]'); await p6.waitForTimeout(1500);
    const st = await p6.evaluate(() => { const go = document.querySelector("#side .here-card .advise-go"); return { note: !!document.querySelector("#side .here-card .advise-note"), lockers: /lock the/.test((document.querySelector("#side .here-card .advise-best") || {}).textContent || ""), label: go ? go.getAttribute("aria-label") : "" }; });
    check(st.lockers && !st.note && /Lockers have to come off/.test(st.label), "393x660: the lockers reminder left the Here card for the Dashboard key");
    await p6.locator("#side .here-card .advise-go").first().click(); await p6.waitForTimeout(600);
    const goal = await p6.evaluate(() => (document.querySelector(".dash-goalnote") || {}).textContent || "");
    check(/lockers come off before you drive/.test(goal), "the dashboard's advice line says it ('" + goal + "')");
  }
  check(e6.length === 0, "batch 23 (" + w + "x" + h + "): no page errors" + (e6.length ? ": " + e6.join(" | ") : ""));
  await c6.close();
}
// Batch 24 (chunks 119-121): four stage chips on one row, the gear fan's reasons line up, and the
// landscape Dashboard key shows the dashboard's top
for (const [w, h] of [[393, 660], [360, 660], [852, 393]]) {
  const c7 = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await c7.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p7 = await c7.newPage(); const e7 = []; p7.on("pageerror", (e) => e7.push(String(e)));
  await p7.goto(url);
  await p7.click("#btn-new"); await p7.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p7.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p7.evaluate(() => window.__msg.g.phase !== "setup")) break; await p7.click('[data-st="NH"]', { force: true }); await p7.click("#sheet .key-amber"); }
  if (await p7.isVisible("#handoff")) await p7.click("#handoff .key-amber");
  await p7.waitForTimeout(800);
  await p7.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.front = me.rear = false; g.t.used = 0; m.refresh(); });
  if (w < h) {
    await p7.click('.dock-tab[data-tab="here"]'); await p7.waitForTimeout(1200);
    const rows = await p7.evaluate(() => [...document.querySelectorAll("#side .here-card .stages.n4")].map((s) => ({ rows: new Set([...s.children].map((c) => Math.round(c.getBoundingClientRect().top))).size, fits: s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().right <= s.closest(".trail").getBoundingClientRect().right, tight: s.classList.contains("tight") })));
    check(rows.length >= 2 && rows.every((r) => r.rows === 1 && r.fits), w + "x" + h + ": four-stage trails keep their chips on one row inside the card (" + JSON.stringify(rows) + ")");
    if (w === 393) check(rows.every((r) => !r.tight), "393 px: the chips keep their terrain words");
    if (w === 393) {
      await p7.evaluate(() => { const m = window.__msg, me = m.E.current(m.g); me.gear = ["winch", "limited-slip-differential", "snorkel"]; m.refresh(); });
      await p7.click('.dock-tab[data-tab="gear"]'); await p7.waitForTimeout(800);
      const feet = await p7.evaluate(() => [...document.querySelectorAll("#side .hand .gcard")].map((c) => { const n = c.querySelector(".gcard-now"); return n ? c.offsetHeight - (n.offsetTop + n.offsetHeight) : null; }));
      check(feet.length === 3 && feet.every((f) => f !== null && Math.abs(f - feet[0]) <= 1), "the gear fan's reason lines sit at the same height (" + feet.join(", ") + ")");
    }
  } else {
    await p7.waitForTimeout(1200);
    await p7.evaluate(() => { document.querySelector(".side").scrollTop = 9999; });
    await p7.locator(".here-card .advise-go").first().click(); await p7.waitForTimeout(1200);
    const r = await p7.evaluate(() => { const d = document.querySelector(".dash").getBoundingClientRect(), s = document.querySelector(".side").getBoundingClientRect(); return { dash: Math.round(d.top), side: Math.round(s.top) }; });
    check(r.dash >= r.side - 1, "landscape: the Dashboard key shows the dashboard's top (" + JSON.stringify(r) + ")");
  }
  check(e7.length === 0, "batch 24 (" + w + "x" + h + "): no page errors" + (e7.length ? ": " + e7.join(" | ") : ""));
  await c7.close();
}
// Batch 25 (chunks 122-124): steady advice odds, five-stage chips on one row, and the landscape
// dashboard's caption fits its column
for (const [w, h] of [[393, 660], [360, 660], [852, 393]]) {
  const c8 = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await c8.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p8 = await c8.newPage(); const e8 = []; p8.on("pageerror", (e) => e8.push(String(e)));
  await p8.goto(url);
  await p8.click("#btn-new"); await p8.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p8.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p8.evaluate(() => window.__msg.g.phase !== "setup")) break; await p8.click('[data-st="NH"]', { force: true }); await p8.click("#sheet .key-amber"); }
  if (await p8.isVisible("#handoff")) await p8.click("#handoff .key-amber");
  await p8.waitForTimeout(800);
  await p8.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.front = me.rear = false; g.t.used = 0; m.refresh(); });
  if (w < h) {
    await p8.click('.dock-tab[data-tab="here"]'); await p8.waitForTimeout(1200);
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      seen.add(await p8.evaluate(() => [...document.querySelectorAll("#side .here-card .advise-best b")].map((b) => b.textContent).join(" | ")));
      await p8.evaluate(() => { const m = window.__msg; m.g.rng = (m.g.rng * 31 + 7) | 0; m.refresh(); }); await p8.waitForTimeout(600);
    }
    check(seen.size === 1, w + "x" + h + ": the advice's odds stay the same when the card redraws (" + [...seen].join(" / ") + ")");
    const rows = await p8.evaluate(() => [...document.querySelectorAll("#side .here-card .stages.n5")].map((s) => ({ rows: new Set([...s.children].map((c) => Math.round(c.getBoundingClientRect().top))).size, fits: s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().right <= s.closest(".trail").getBoundingClientRect().right })));
    check(rows.length >= 1 && rows.every((r) => r.rows === 1 && r.fits), w + "x" + h + ": five-stage trails keep their chips on one row inside the card (" + JSON.stringify(rows) + ")");
  } else {
    await p8.waitForTimeout(1200);
    await p8.evaluate(() => { document.querySelector(".side").scrollTop = 9999; });
    await p8.locator(".here-card .advise-go").first().click(); await p8.waitForTimeout(1200);
    const r = await p8.evaluate(() => { const s = document.querySelector(".side").getBoundingClientRect(), cap = document.querySelector(".dash-pool").getBoundingClientRect(), gn = document.querySelector(".dash-goalnote"); return { cap: Math.round(cap.bottom), side: Math.round(s.bottom), vh: innerHeight, lines: Math.round(gn.getBoundingClientRect().height / parseFloat(getComputedStyle(gn).lineHeight || 14)), text: gn.innerText }; });
    check(r.cap <= Math.min(r.side, r.vh) + 1 && /ringed/.test(r.text), "landscape: the dashboard's caption ends inside its column (" + JSON.stringify(r) + ")");
  }
  check(e8.length === 0, "batch 25 (" + w + "x" + h + "): no page errors" + (e8.length ? ": " + e8.join(" | ") : ""));
  await c8.close();
}
// Batch 26 (chunks 125-127): the hand-off fits landscape phones, 0% trails say why, the recap says how the turn ended
for (const [w, h] of [[393, 852], [852, 393], [740, 360]]) {
  const c9 = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await c9.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const p9 = await c9.newPage(); const e9 = []; p9.on("pageerror", (e) => e9.push(String(e)));
  await p9.goto(url);
  await p9.click("#btn-new"); await p9.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await p9.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await p9.evaluate(() => window.__msg.g.phase !== "setup")) break; await p9.click('[data-st="NH"]', { force: true }); await p9.click("#sheet .key-amber"); }
  if (await p9.isVisible("#handoff")) await p9.click("#handoff .key-amber");
  await p9.waitForTimeout(800);
  await p9.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.front = me.rear = false; g.t.used = 0; m.refresh(); });
  if (w < h) {
    await p9.click('.dock-tab[data-tab="here"]'); await p9.waitForTimeout(2000);
    const z = await p9.evaluate(() => [...document.querySelectorAll("#side .here-card .trail")].filter((t) => /\b0% now/i.test(t.querySelector(".run-key")?.innerText || "")).map((t) => !!t.querySelector(".advise-best, .advise-none")));
    check(z.length >= 1 && z.every(Boolean), w + "x" + h + ": every 0% trail says why or how to do better (" + JSON.stringify(z) + ")");
  }
  // a failed run ends driver 1's turn: the hand-off's recap says so in words
  await p9.evaluate(() => { const m = window.__msg, g = m.g; g.t.used = 0; const t = m.D.trails.filter((x) => x.state === "UT").pop() || m.D.trails[0]; let n = 0; while (m.E.current(g).id === 0 && n++ < 40) { if (!g.attempt) m.act({ type: "attemptTrail", trail: t.id }); else m.act({ type: "commit" }); } });
  await p9.waitForFunction(() => !document.querySelector("#handoff").hidden, null, { timeout: 8000 }).catch(() => {}); await p9.waitForTimeout(400);
  const ho = await p9.evaluate(() => { const b = document.querySelector("#handoff"); if (!b || b.hidden) return null; const c = b.querySelector(".ho-card").getBoundingClientRect(), k = b.querySelector(".key-amber").getBoundingClientRect(); return { top: Math.round(c.top), keyBot: Math.round(k.bottom), vh: innerHeight, recap: b.querySelector(".recap")?.innerText || "" }; });
  check(ho && ho.top >= 0 && ho.keyBot <= ho.vh, w + "x" + h + ": the hand-off card and its key fit the screen (" + JSON.stringify(ho && { top: ho.top, keyBot: ho.keyBot, vh: ho.vh }) + ")");
  check(ho && !/parked in [^.]*\(failed\)/.test(ho.recap), w + "x" + h + ": the recap doesn't say 'parked in … (failed)' (" + (ho && ho.recap.replace(/\n/g, " / ")) + ")");
  check(e9.length === 0, "batch 26 (" + w + "x" + h + "): no page errors" + (e9.length ? ": " + e9.join(" | ") : ""));
  await c9.close();
}
// Batch 27 (chunks 128-130): long recaps on landscape phones, what a reroll can still do, the landscape Here card
for (const [w, h] of [[393, 852], [852, 393], [740, 360]]) {
  const cA = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cA.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pA = await cA.newPage(); const eA = []; pA.on("pageerror", (e) => eA.push(String(e)));
  await pA.goto(url);
  await pA.click("#btn-new"); await pA.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pA.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pA.evaluate(() => window.__msg.g.phase !== "setup")) break; await pA.click('[data-st="NH"]', { force: true }); await pA.click("#sheet .key-amber"); }
  if (await pA.isVisible("#handoff")) await pA.click("#handoff .key-amber");
  await pA.waitForTimeout(600);
  if (w > h) { // 130: the turn opens with the Here card's first trail in the column, not the dashboard
    const s = await pA.evaluate(() => { const sd = document.querySelector("#side"), r = sd.getBoundingClientRect(), t = sd.querySelector(".here-card .trail, .here-card .obs-block").getBoundingClientRect(); return { top: Math.round(t.top), colTop: Math.round(r.top), colBot: Math.round(r.bottom), scroll: sd.scrollTop }; });
    check(s.scroll > 0 && s.top >= s.colTop && s.top < s.colBot - 60, w + "x" + h + ": the turn opens on the Here card's first trail (" + JSON.stringify(s) + ")");
  }
  // 128: a long recap on a landscape phone shows the last 4 lines and how many are in the log
  await pA.evaluate(() => { const m = window.__msg, g = m.g; for (let i = 0; i < 8; i++) g.log.push({ text: "Driver 1 used gear number " + i + " for a while here.", kind: "good", n: 9000 + i }); m.act({ type: "endTurn" }); });
  await pA.waitForFunction(() => !document.querySelector("#handoff").hidden, null, { timeout: 8000 }).catch(() => {}); await pA.waitForTimeout(400);
  const ho = await pA.evaluate(() => { const b = document.querySelector("#handoff"); if (!b || b.hidden) return null; const k = b.querySelector(".key-amber").getBoundingClientRect(), c = b.querySelector(".ho-card").getBoundingClientRect(); return { top: Math.round(c.top), keyBot: Math.round(k.bottom), vh: innerHeight, shown: [...b.querySelectorAll(".recap-list li")].filter((l) => l.offsetParent).length, more: [...b.querySelectorAll(".recap-more")].filter((l) => l.offsetParent).map((l) => l.innerText).join("") }; });
  if (w > h) check(ho && ho.shown === 4 && /^\+\d+ earlier in the Trail log$/.test(ho.more) && ho.top >= 0 && ho.keyBot <= ho.vh, w + "x" + h + ": a long recap shows 4 lines and '+N earlier', the key on screen (" + JSON.stringify(ho) + ")");
  else check(ho && ho.shown === 7 && !ho.more, w + "x" + h + ": portrait keeps the whole recap (" + JSON.stringify(ho) + ")");
  if (ho) await pA.click("#handoff .key-amber");
  await pA.waitForTimeout(300);
  // 129: short with rerolls left: one line says what rerolling can do
  await pA.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "4L"; me.front = true; me.rear = false; me.damage = 0; g.t.used = 0; m.refresh(); const t = m.D.trails.filter((x) => x.state === "UT")[0]; m.act({ type: "attemptTrail", trail: t.id }); });
  await pA.waitForTimeout(500);
  const rc = await pA.evaluate(() => { const m = window.__msg, g = m.g, a = g.attempt; const tg = a.target; a.target = 99; m.refresh(); const out = { low: document.querySelector(".tray-reach")?.innerText || "" }; a.target = tg; a.dice.forEach((d) => d.value = Math.max(1, Math.round(d.sides * (d.sides === 20 ? 0.8 : 0.35)))); m.refresh(); out.can = document.querySelector(".tray-reach")?.innerText || ""; const tr = document.querySelector(".tray-reach").getBoundingClientRect(); out.bot = Math.round(tr.bottom); out.vh = innerHeight; return out; });
  check(/at most \d+|top out at \d+/.test(rc.low) && /can make it: \d+%|Best reroll: .*\d+%/.test(rc.can), w + "x" + h + ": the reroll line says hopeless / which dice (" + rc.low + " | " + rc.can + ")");
  if (w > h) check(rc.bot <= rc.vh, w + "x" + h + ": the reroll line is on screen (" + rc.bot + " of " + rc.vh + ")");
  check(eA.length === 0, "batch 27 (" + w + "x" + h + "): no page errors" + (eA.length ? ": " + eA.join(" | ") : ""));
  await cA.close();
}
// Batch 28 (chunks 131-133): the landscape Here card's Run it, gear under the tray's keys, a second reroll
for (const [w, h] of [[393, 852], [852, 393], [740, 360]]) {
  const cB = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cB.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pB = await cB.newPage(); const eB = []; pB.on("pageerror", (e) => eB.push(String(e)));
  await pB.goto(url);
  await pB.click("#btn-new"); await pB.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pB.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pB.evaluate(() => window.__msg.g.phase !== "setup")) break; await pB.click('[data-st="NH"]', { force: true }); await pB.click("#sheet .key-amber"); }
  if (await pB.isVisible("#handoff")) await pB.click("#handoff .key-amber");
  await pB.waitForTimeout(500);
  // 131: in Utah in 2H with no lockers set, the first trail's name, chips and Run it fit in the column
  await pB.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.front = false; me.rear = false; me.damage = 0; g.t.used = 0; m.refresh(); });
  await pB.waitForTimeout(800);
  if (w > h) {
    const hc = await pB.evaluate(() => { const sd = document.querySelector("#side"), t = sd.querySelector(".here-card .trail"); sd.scrollTop += t.getBoundingClientRect().top - sd.getBoundingClientRect().top - 4;
      const k = t.querySelector(".run-key").getBoundingClientRect(); return { h: Math.round(k.bottom - t.getBoundingClientRect().top), room: Math.round(sd.clientHeight), setupNow: /Your setup now/.test(t.innerText), lockers: /Lockers have to come off/.test(t.innerText), two: t.querySelector(".run-key .k-cost")?.innerText || "" }; });
    check(hc.h <= hc.room - 4 && !hc.setupNow && !hc.lockers && /1 action · .+ now/i.test(hc.two), w + "x" + h + ": the first trail's Run it fits the column with the short advice (" + JSON.stringify(hc) + ")");
  }
  // 132 + 133: mid-run in 4L with two gear cards and a roll that's short
  await pB.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.tc = "4L"; me.front = true; me.gear = Object.keys(m.D.gear).slice(0, 2); m.refresh(); const t = m.D.trails.filter((x) => x.state === "UT")[0]; m.act({ type: "attemptTrail", trail: t.id }); });
  await pB.waitForTimeout(500);
  const tr = await pB.evaluate(() => { const m = window.__msg, a = m.g.attempt; a.dice.forEach((d) => d.value = Math.max(1, Math.round(d.sides * (d.sides === 20 ? 0.8 : 0.35)))); m.refresh();
    const t = document.querySelector(".tray"), chips = [...t.querySelectorAll(".tg-chip")].map((c) => c.getBoundingClientRect());
    return { bot: Math.round(t.getBoundingClientRect().bottom), vh: innerHeight, rows: new Set(chips.map((r) => Math.round(r.top))).size, chipH: Math.max(...chips.map((r) => Math.round(r.height))), reach: document.querySelector(".tray-reach")?.innerText || "" }; });
  check(/with both|with 2\)/.test(tr.reach), w + "x" + h + ": with 2 rerolls left the reroll line gives the chance with both (" + tr.reach + ")");
  if (w > h) check(tr.bot <= tr.vh && tr.rows === 1 && tr.chipH <= 36, w + "x" + h + ": the tray with two gear cards fits, gear in one row of small chips (" + JSON.stringify(tr) + ")");
  await pB.locator(".tray .tg-chip").first().click(); await pB.waitForTimeout(300);
  check(await pB.evaluate(() => !!document.querySelector("#sheet:not([hidden]), .sheet.open, [role=dialog]:not([hidden])")), w + "x" + h + ": a gear chip in the tray opens its card");
  check(eB.length === 0, "batch 28 (" + w + "x" + h + "): no page errors" + (eB.length ? ": " + eB.join(" | ") : ""));
  await cB.close();
}
// Batch 29 (chunks 134-136): steady tray odds, a short reroll line once dice are picked, one-line advice on landscape
for (const [w, h] of [[393, 852], [852, 393], [740, 360]]) {
  const cC = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cC.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pC = await cC.newPage(); const eC = []; pC.on("pageerror", (e) => eC.push(String(e)));
  await pC.goto(url);
  await pC.click("#btn-new"); await pC.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pC.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pC.evaluate(() => window.__msg.g.phase !== "setup")) break; await pC.click('[data-st="NH"]', { force: true }); await pC.click("#sheet .key-amber"); }
  if (await pC.isVisible("#handoff")) await pC.click("#handoff .key-amber");
  await pC.waitForTimeout(500);
  // 136: Utah in 2H: "Best this turn" is one line on landscape phones, the full words on portrait
  await pC.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.tire = "H"; me.front = false; me.rear = false; me.sway = false; me.damage = 0; g.t.used = 0; m.refresh(); });
  if (w < h) { await pC.click('.dock-tab[data-tab="here"]'); }
  await pC.waitForTimeout(900);
  const adv = await pC.evaluate(() => [...document.querySelectorAll(".here-card .advise-best")].map((b) => { const sh = b.querySelector(".adv-short"), lg = b.querySelector(".adv-long"), r = b.getBoundingClientRect();
    return { h: Math.round(r.height), lh: parseFloat(getComputedStyle(b).lineHeight) || 16, cut: b.scrollWidth > b.clientWidth + 1, short: getComputedStyle(sh).display !== "none" && sh.getBoundingClientRect().width > 0, text: (getComputedStyle(sh).display !== "none" ? sh : lg).textContent, label: b.closest(".advise, .trail").querySelector(".advise-go")?.getAttribute("aria-label") || "" }; }));
  check(adv.length > 0, w + "x" + h + ": Utah's trails give advice (" + adv.length + ")");
  if (w > h) check(adv.every((a) => a.short && !a.cut && a.h <= a.lh * 1.5 && (/^Best: \S+ · \d actions?: .+ · \d+ left to run$/.test(a.text) || /^Best: only \S+ · needs more actions$/.test(a.text)) && /: .+(shift|air|lock|mode|sway)/.test(a.label)), w + "x" + h + ": each trail's advice is one uncut line, the full steps in the key's label (" + JSON.stringify(adv.map((a) => a.text + " / " + a.h)) + ")");
  else check(adv.every((a) => !a.short && /^Best this turn(:| is only) /.test(a.text)), w + "x" + h + ": portrait keeps the full advice (" + adv[0].text + ")");
  // 134: the fresh-roll odds don't depend on the game's dice
  const steady = await pC.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g), T = window.MSGTray, out = [];
    for (const [rng, tgt] of [[12345, 31], [987654, 32], [5, 33]]) { g.rng = rng; const seeded = Object.create(g); seeded.rng = 0x2f6b9c1d; out.push(T.odds(g, me.id, tgt, "R", 1200) === m.E.odds(seeded, me.id, tgt, "R", 1200)); }
    return out; });
  check(steady.every(Boolean), w + "x" + h + ": the tray's fresh-roll odds use a fixed seed (" + steady + ")");
  // 135: mid-run in 4L, short, one die picked: the short form leads with the pick and isn't cut
  await pC.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.tc = "4L"; me.front = true; me.gear = Object.keys(m.D.gear).slice(0, 2); m.refresh(); const t = m.D.trails.filter((x) => x.state === "UT")[0]; m.act({ type: "attemptTrail", trail: t.id }); });
  await pC.waitForTimeout(500);
  await pC.evaluate(() => { const m = window.__msg, a = m.g.attempt; a.dice.forEach((d) => d.value = Math.max(1, Math.round(d.sides * (d.sides === 20 ? 0.8 : 0.35)))); m.refresh(); });
  await pC.waitForTimeout(200);
  for (const which of ["small", "all"]) {
    const dice = pC.locator(".tray .die:not(.locked)");
    if (which === "small") await dice.last().click(); else { const n = await dice.count(); for (let i = 0; i < n - 1; i++) await dice.nth(i).click(); }
    await pC.waitForTimeout(250);
    const rc = await pC.evaluate(() => { const r = document.querySelector(".tray-reach"); if (!r) return null; const s = r.querySelector(".tr-short"), shortOn = getComputedStyle(s).display !== "none";
      return { shortOn, cut: r.scrollWidth > r.clientWidth + 1, brief: s.textContent, long: r.querySelector(".tr-long").textContent }; });
    if (!rc) { check(false, w + "x" + h + ": the reroll line shows"); break; }
    check(/^Your pick/.test(rc.brief) && /%/.test(rc.brief) && /^Your pick/.test(rc.long), w + "x" + h + " (" + which + "): with dice picked the line leads with the pick (" + rc.brief + " / " + rc.long + ")");
    if (w > h) check(rc.shortOn && !rc.cut, w + "x" + h + " (" + which + "): the picked short form fits without an ellipsis (" + rc.brief + ")");
  }
  check(eC.length === 0, "batch 29 (" + w + "x" + h + "): no page errors" + (eC.length ? ": " + eC.join(" | ") : ""));
  await cC.close();
}
// Batch 30 (chunks 137-139): the turn callout over the map, plain words for near-hopeless trails, tap for the full reroll line
for (const [w, h] of [[393, 852], [852, 393], [740, 360]]) {
  const cD = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cD.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pD = await cD.newPage(); const eD = []; pD.on("pageerror", (e) => eD.push(String(e)));
  await pD.goto(url);
  await pD.click("#btn-new"); await pD.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pD.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pD.evaluate(() => window.__msg.g.phase !== "setup")) break; await pD.click('[data-st="NH"]', { force: true }); await pD.click("#sheet .key-amber"); }
  if (await pD.isVisible("#handoff")) await pD.click("#handoff .key-amber");
  await pD.waitForTimeout(2000);
  // 137: the callout stays off the side column on landscape phones (and clear of the screen's edges)
  const co = await pD.evaluate(() => { const m = window.__msg; m.callout(m.E.current(m.g)); const c = document.querySelector(".callout").getBoundingClientRect(), s = document.querySelector("#side, .side").getBoundingClientRect();
    return { l: Math.round(c.left), r: Math.round(c.right), t: Math.round(c.top), b: Math.round(c.bottom), sideL: Math.round(s.left), sideW: Math.round(s.width), vw: innerWidth, map: document.querySelector(".callout").classList.contains("callout-map") }; });
  if (w > h) check(co.map && co.r <= co.sideL && co.l >= 0 && co.b <= h, w + "x" + h + ": the turn callout sits over the map, clear of the side column (" + JSON.stringify(co) + ")");
  else check(!co.map && co.l >= 0 && co.r <= co.vw, w + "x" + h + ": portrait keeps the centred callout (" + JSON.stringify(co) + ")");
  await pD.waitForTimeout(1900);
  // 138: in Utah in 2H, a best under 5% says so plainly, never as a recommendation
  await pD.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.tire = "H"; me.front = false; me.rear = false; me.sway = false; me.damage = 0; g.t.used = 0; m.refresh(); });
  if (w < h) { await pD.click('.dock-tab[data-tab="here"]'); }
  await pD.waitForTimeout(900);
  const adv = await pD.evaluate(() => [...document.querySelectorAll(".here-card .advise-best")].map((b) => { const sh = b.querySelector(".adv-short"), lg = b.querySelector(".adv-long"), shown = getComputedStyle(sh).display !== "none" ? sh : lg, m = /(\d+)%/.exec(lg.textContent);
    return { poor: b.classList.contains("advise-poor"), pct: m ? +m[1] : 0, text: shown.textContent, long: lg.textContent, cut: b.scrollWidth > b.clientWidth + 1, label: b.closest(".advise, .trail").querySelector(".advise-go")?.getAttribute("aria-label") || "" }; }));
  check(adv.some((a) => a.poor), w + "x" + h + ": at least one Utah trail is near hopeless in 2H (" + JSON.stringify(adv.map((a) => a.text)) + ")");
  check(adv.every((a) => a.poor === (a.pct < 5)) && adv.filter((a) => a.poor).every((a) => /only/.test(a.text) && /needs more actions|more actions than you have/.test(a.text) && /^Best this turn is only/.test(a.long) && /dashboard/.test(a.label) && !a.cut), w + "x" + h + ": a best under 5% reads plainly, the steps kept in the key's label (" + JSON.stringify(adv.filter((a) => a.poor).map((a) => a.text)) + ")");
  // 139: mid-run in 4L, short: on landscape phones a tap shows the full sentence in place, then it goes back
  await pD.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.tc = "4L"; me.front = true; me.gear = Object.keys(m.D.gear).slice(0, 2); m.refresh(); const t = m.D.trails.filter((x) => x.state === "UT")[0]; m.act({ type: "attemptTrail", trail: t.id }); });
  await pD.waitForTimeout(500);
  await pD.evaluate(() => { const m = window.__msg, a = m.g.attempt; a.dice.forEach((d) => d.value = Math.max(1, Math.round(d.sides * (d.sides === 20 ? 0.8 : 0.35)))); m.refresh(); });
  await pD.waitForTimeout(200);
  if (w > h) {
    const st = () => pD.evaluate(() => { const r = document.querySelector(".tray-reach"), lg = r.querySelector(".tr-long"), lr = lg.getBoundingClientRect();
      return { full: r.classList.contains("tr-full"), longVis: lr.width > 20 && lr.height > 8, shortVis: getComputedStyle(r.querySelector(".tr-short")).display !== "none", text: lg.textContent, bot: Math.round(r.getBoundingClientRect().bottom), vh: innerHeight }; });
    const before = await st();
    await pD.locator(".tray-reach").click(); await pD.waitForTimeout(200);
    const open = await st();
    check(!before.longVis && before.shortVis && open.full && open.longVis && !open.shortVis && /with both|with 2/.test(open.text) && open.bot <= open.vh, w + "x" + h + ": a tap on the reroll line shows the full sentence in its place (" + JSON.stringify(open) + ")");
    await pD.waitForTimeout(6300);
    const back = await st();
    check(!back.full && back.shortVis && !back.longVis, w + "x" + h + ": after a few seconds the short form is back");
    await pD.screenshot({ path: out + "/batch30-tray-" + w + "x" + h + ".png" });
  }
  check(eD.length === 0, "batch 30 (" + w + "x" + h + "): no page errors" + (eD.length ? ": " + eD.join(" | ") : ""));
  await cD.close();
}
// Batch 31 (chunks 140-141): quiet keys for near-hopeless trails, the turn line in a pill
for (const [w, h] of [[393, 852], [393, 660], [852, 393]]) {
  const cE = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cE.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pE = await cE.newPage(); const eE = []; pE.on("pageerror", (e) => eE.push(String(e)));
  await pE.goto(url);
  await pE.click("#btn-new"); await pE.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pE.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pE.evaluate(() => window.__msg.g.phase !== "setup")) break; await pE.click('[data-st="NH"]', { force: true }); await pE.click("#sheet .key-amber"); }
  if (await pE.isVisible("#handoff")) await pE.click("#handoff .key-amber");
  await pE.waitForTimeout(2000);
  // 141: while the callout shows, the map's bottom line is a pill (solid cream, dark ink), then the Next line returns
  const tl = await pE.evaluate(() => { const m = window.__msg; m.callout(m.E.current(m.g)); const s = document.querySelector("#map-hint .map-turn-line"); if (!s) return null; const cs = getComputedStyle(s), r = s.getBoundingClientRect();
    return { text: s.textContent, bg: cs.backgroundColor, color: cs.color, l: Math.round(r.left), r: Math.round(r.right), b: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; });
  check(tl && /turn, round/.test(tl.text) && tl.bg === "rgb(255, 248, 234)" && tl.color === "rgb(43, 33, 24)" && tl.l >= 0 && tl.r <= tl.vw && tl.b <= tl.vh, w + "x" + h + ": the turn line sits in a pill (" + JSON.stringify(tl) + ")");
  await pE.waitForTimeout(400);
  await pE.screenshot({ path: out + "/batch31-turnline-" + w + "x" + h + ".png" });
  await pE.waitForTimeout(1600);
  check(await pE.evaluate(() => !document.querySelector("#map-hint .map-turn-line")), w + "x" + h + ": the turn line gives way to the Next line");
  // 140: in Utah in 2H, near-hopeless trails get a quiet Dashboard key; trails worth setting up keep the dark key
  await pE.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.tire = "H"; me.front = false; me.rear = false; me.sway = false; me.damage = 0; g.t.used = 0; m.refresh(); });
  if (w < h) { await pE.click('.dock-tab[data-tab="here"]'); }
  await pE.waitForTimeout(900);
  const keys = await pE.evaluate(() => [...document.querySelectorAll(".here-card .advise-go")].map((k) => { const b = k.closest(".trail, .obs-block").querySelector(".advise-best"), cs = getComputedStyle(k), r = k.getBoundingClientRect();
    return { poor: b ? b.classList.contains("advise-poor") : false, quiet: k.classList.contains("advise-quiet"), bg: cs.backgroundImage + " " + cs.backgroundColor, color: cs.color, h: Math.round(r.height), label: k.getAttribute("aria-label") || "" }; }));
  check(keys.some((k) => k.poor) && keys.some((k) => !k.poor), w + "x" + h + ": Utah in 2H has both kinds of trail (" + keys.map((k) => k.poor).join(",") + ")");
  check(keys.every((k) => k.quiet === k.poor), w + "x" + h + ": only near-hopeless trails get the quiet key");
  check(keys.filter((k) => k.quiet).every((k) => /none/.test(k.bg) && /rgba\(0, 0, 0, 0\)/.test(k.bg) && k.color === "rgb(74, 50, 32)" && k.h >= 44 && /dashboard/.test(k.label)), w + "x" + h + ": the quiet key has no fill, dark ink, 44 px and the same label (" + JSON.stringify(keys.filter((k) => k.quiet)) + ")");
  check(keys.filter((k) => !k.quiet).every((k) => /gradient/.test(k.bg)), w + "x" + h + ": the other trails keep the dark key");
  const first = await pE.locator(".here-card .advise-quiet").first();
  await first.scrollIntoViewIfNeeded(); await pE.waitForTimeout(200);
  await pE.screenshot({ path: out + "/batch31-here-" + w + "x" + h + ".png" });
  check(eE.length === 0, "batch 31 (" + w + "x" + h + "): no page errors" + (eE.length ? ": " + eE.join(" | ") : ""));
  await cE.close();
}
// Batch 32 (chunks 142-144): the callout sized to its words, the landscape Here card's key row and one-row chips
for (const [w, h] of [[393, 852], [393, 660], [852, 393], [740, 360]]) {
  const cF = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cF.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pF = await cF.newPage(); const eF = []; pF.on("pageerror", (e) => eF.push(String(e)));
  await pF.goto(url);
  await pF.click("#btn-new"); await pF.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pF.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pF.evaluate(() => window.__msg.g.phase !== "setup")) break; await pF.click('[data-st="NH"]', { force: true }); await pF.click("#sheet .key-amber"); }
  if (await pF.isVisible("#handoff")) await pF.click("#handoff .key-amber");
  await pF.waitForTimeout(2000);
  // 142: the driver's name is one line and the callout stays on screen
  const co = await pF.evaluate(() => { const m = window.__msg; m.callout(m.E.current(m.g)); const c = document.querySelector(".callout"), b = c.querySelector("b"), s = c.querySelector(".callout-s"), r = c.getBoundingClientRect();
    return { nameH: Math.round(b.getBoundingClientRect().height), lineH: parseFloat(getComputedStyle(b).lineHeight) || parseFloat(getComputedStyle(b).fontSize) * 1.3, subH: Math.round(s.getBoundingClientRect().height), subFs: parseFloat(getComputedStyle(s).fontSize), l: Math.round(r.left), r: Math.round(r.right), vw: innerWidth }; });
  check(co.nameH < co.lineH * 1.6 && co.subH < co.subFs * 2.2 && co.l >= 0 && co.r <= co.vw, w + "x" + h + ": the callout's name and line don't wrap (" + JSON.stringify(co) + ")");
  await pF.waitForTimeout(1900);
  if (w > h) {
    await pF.evaluate(() => { const m = window.__msg, g = m.g, me = m.E.current(g); me.at = "UT"; me.mustClear = false; me.doneHere = null; me.tc = "2H"; me.tire = "H"; me.front = false; me.rear = false; me.sway = false; me.damage = 0; g.t.used = 0; m.refresh(); });
    await pF.waitForTimeout(900);
    const cards = await pF.evaluate(() => [...document.querySelectorAll(".here-card .trail")].filter((t) => t.querySelector(".advise-go")).map((t) => { const a = t.querySelector(".advise-go").getBoundingClientRect(), k = [...t.querySelectorAll(":scope > .key")].pop(), kr = k && k.getBoundingClientRect(), best = t.querySelector(".advise-best");
      const chips = [...t.querySelectorAll(".stages .stg")].map((c) => Math.round(c.getBoundingClientRect().top)), sr = t.querySelector(".stages"), tr = t.getBoundingClientRect();
      return { name: t.querySelector(".trail-head")?.textContent.trim().slice(0, 24), sameRow: !!kr && Math.abs(kr.top - a.top) < 2, adviceUnder: !best || best.getBoundingClientRect().top >= a.bottom - 1, oneRow: new Set(chips).size === 1, n: chips.length, inCard: sr.getBoundingClientRect().right <= tr.right + 1 }; }));
    check(cards.length > 0 && cards.every((c) => c.sameRow && c.adviceUnder), w + "x" + h + ": Dashboard and Run it sit side by side, the advice under them (" + JSON.stringify(cards) + ")");
    check(cards.filter((c) => c.n <= 4).every((c) => c.oneRow) && cards.every((c) => c.inCard), w + "x" + h + ": up to four stage chips sit on one row, inside the card");
    await pF.screenshot({ path: out + "/batch32-here-" + w + "x" + h + ".png" });
  }
  check(eF.length === 0, "batch 32 (" + w + "x" + h + "): no page errors" + (eF.length ? ": " + eF.join(" | ") : ""));
  await cF.close();
}
// Batch 33 (chunks 145-147): the finish keys under the standings, a cropped winner picture on portrait,
// side-by-side finish sheet and home screen on landscape phones
for (const [w, h] of [[393, 852], [393, 660], [852, 393], [740, 360]]) {
  const cG = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cG.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pG = await cG.newPage(); const eG = []; pG.on("pageerror", (e) => eG.push(String(e)));
  await pG.goto(url);
  const nb = await pG.locator("#btn-new").boundingBox(), hb = await pG.locator("#btn-howto").boundingBox();
  check(nb && nb.y + nb.height <= h && (w < h || hb.y + hb.height <= h), w + "x" + h + ": the home screen's keys are in view (New game ends " + Math.round(nb.y + nb.height) + ", How to play " + Math.round(hb.y + hb.height) + ")");
  check(await pG.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + "x" + h + ": the home screen doesn't scroll sideways");
  if (w > h) await pG.screenshot({ path: out + "/batch33-home-" + w + "x" + h + ".png" });
  await pG.click("#btn-new"); await pG.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pG.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pG.evaluate(() => window.__msg.g.phase !== "setup")) break; await pG.click('[data-st="NH"]', { force: true }); await pG.click("#sheet .key-amber"); if (await pG.isVisible("#handoff")) await pG.click("#handoff .key-amber"); }
  await pG.evaluate(() => { const m = window.__msg, g = m.g; g.players[0].path = ["NH", "VT", "NY"]; g.phase = "over"; g.winner = g.players[0].id; g.players[0].score = 31; g.players[0].badges = ["t9"]; m.winScreen(); });
  await pG.waitForTimeout(1200);
  const f = await pG.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e && e.getBoundingClientRect(); }; const k = r(".finish-keys"), p = r(".finish-podium"), fig = r(".finish-fig"), map = r(".finish-map");
    return { keysTop: Math.round(k.top), keysBottom: Math.round(k.bottom), podBottom: Math.round(p.bottom), figR: Math.round(fig.right), podL: Math.round(p.left), figB: Math.round(fig.bottom), mapTop: map ? Math.round(map.top) : null,
      keys: [...document.querySelectorAll(".finish-keys .key")].map((b) => b.textContent), scrollTop: document.querySelector("#sheet").scrollTop }; });
  check(f.keys.join("|") === "Rematch, same rigs|New game" && f.keysTop >= f.podBottom && (f.mapTop === null || f.mapTop > f.keysBottom), w + "x" + h + ": Rematch and New game sit under the standings, above the routes (" + JSON.stringify(f) + ")");
  check(f.scrollTop === 0 && f.keysBottom <= h, w + "x" + h + ": the finish keys are in view when the sheet opens (end at " + f.keysBottom + ")");
  if (w > h) check(f.podL >= f.figR, w + "x" + h + ": the winner's picture sits beside the standings");
  else check(f.figB - 0 < h * 0.6, w + "x" + h + ": the winner's picture leaves room for the standings (ends at " + f.figB + ")");
  await pG.screenshot({ path: out + "/batch33-finish-" + w + "x" + h + ".png" });
  check(eG.length === 0, "batch 33 (" + w + "x" + h + "): no page errors" + (eG.length ? ": " + eG.join(" | ") : ""));
  await cG.close();
}
// Batch 34 (chunks 148-150): two-up seats on landscape phones, the obstacle sheet's tile beside its words,
// the menu's game-code key and the empty hand
for (const [w, h] of [[852, 393], [740, 360], [393, 660]]) {
  const cH = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cH.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pH = await cH.newPage(); const eH = []; pH.on("pageerror", (e) => eH.push(String(e)));
  await pH.goto(url);
  await pH.click("#btn-new"); await pH.click('[data-count="4"]');
  await pH.waitForTimeout(300);
  const seats = await pH.evaluate(() => [...document.querySelectorAll(".seat")].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.bottom)]; }));
  if (w > h) {
    check(seats.length === 4 && seats[0][1] === seats[1][1] && seats[1][0] > seats[0][0], w + "x" + h + ": the seats sit two-up on landscape phones (" + JSON.stringify(seats) + ")");
    check(seats[3][2] - seats[0][1] < 2 * h - 40, w + "x" + h + ": four seats take under two screens (" + (seats[3][2] - seats[0][1]) + " px)");
    await pH.screenshot({ path: out + "/batch34-setup-" + w + "x" + h + ".png" });
  } else check(seats[1][1] > seats[0][2], w + "x" + h + ": portrait seats stay stacked");
  await pH.goto(url);
  await pH.click("#btn-new"); await pH.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pH.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pH.evaluate(() => window.__msg.g.phase !== "setup")) break; await pH.click('[data-st="NH"]', { force: true }); await pH.click("#sheet .key-amber"); if (await pH.isVisible("#handoff")) await pH.click("#handoff .key-amber"); }
  await pH.waitForTimeout(1900);
  await pH.locator('[data-st="NY"] path.fill').click({ force: true }); await pH.waitForTimeout(300);
  if (await pH.isVisible("#go-bar")) { await pH.click("#go-bar >> text=Info"); await pH.waitForTimeout(400); }
  const o = await pH.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e && e.getBoundingClientRect(); }; const t = r("#sheet .obs-tile"), k = r("#sheet .key-amber"), sh = r("#sheet"), ps = [...document.querySelectorAll("#sheet > div:last-child > p")].map((p) => p.getBoundingClientRect());
    return { obs: document.querySelector("#sheet").classList.contains("obs-sheet"), tileL: Math.round(t.left), tileB: Math.round(t.bottom), keyR: Math.round(k.right), keyB: Math.round(k.bottom), lastP: Math.round(Math.max(...ps.map((p) => p.bottom))), sheetTop: Math.round(sh.top) }; });
  if (w > h) {
    check(o.obs && o.tileL >= o.keyR && o.tileB <= h && o.lastP <= h, w + "x" + h + ": the obstacle sheet's tile sits beside its words and key, all in view (" + JSON.stringify(o) + ")");
    await pH.screenshot({ path: out + "/batch34-obstacle-" + w + "x" + h + ".png" });
  } else check(o.obs && o.tileL < o.keyR, w + "x" + h + ": the portrait obstacle sheet keeps the tile under the key");
  await pH.keyboard.press("Escape"); await pH.waitForTimeout(200);
  if (w < h) {
    await pH.click("#btn-menu"); await pH.waitForTimeout(300);
    const kb = await pH.locator("#sheet .key-two").boundingBox();
    const other = await pH.locator("#sheet >> text=Settings").boundingBox();
    check(kb && kb.height <= other.height + 16 && await pH.locator("#sheet .key-two small").isVisible(), w + "x" + h + ": the menu's game-code key reads Game code with a caption (" + (kb && Math.round(kb.height)) + " px tall)");
    await pH.screenshot({ path: out + "/batch34-menu-" + w + "x" + h + ".png" });
    await pH.keyboard.press("Escape"); await pH.waitForTimeout(200);
    await pH.click('.dock-tab[data-tab="gear"]'); await pH.waitForTimeout(400);
    check(await pH.evaluate(() => !document.querySelector("#side .hand-note") && /No gear yet/.test(document.querySelector("#side .hand-empty").textContent)), w + "x" + h + ": the empty hand is one paragraph");
    await pH.screenshot({ path: out + "/batch34-gear-" + w + "x" + h + ".png" });
  }
  check(eH.length === 0, "batch 34 (" + w + "x" + h + "): no page errors" + (eH.length ? ": " + eH.join(" | ") : ""));
  await cH.close();
}
// Batch 35 (chunks 151-153): the garage's medal progress and claimed-first badges, reading sheets on landscape phones
for (const [w, h] of [[393, 852], [852, 393], [740, 360]]) {
  const cG = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cG.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); localStorage.setItem("msg-profile", JSON.stringify({ games: 4, wins: 2, points: 41, badges: ["t33", "t34", "t1"], recorded: [] })); });
  const pG = await cG.newPage(); const eG = []; pG.on("pageerror", (e) => eG.push(String(e)));
  await pG.goto(url); await pG.click("#btn-garage"); await pG.waitForTimeout(400);
  const gm = await pG.evaluate(() => ({
    tags: [...document.querySelectorAll("#sheet .medals li")].map((li) => li.querySelector(".medal-tag").textContent),
    groups: [...document.querySelectorAll("#sheet .shelf-h")].map((e) => e.textContent),
    first: [...document.querySelectorAll("#sheet .shelf .bcard")].slice(0, 3).map((b) => b.classList.contains("locked")),
    cap: document.querySelector("#sheet .shelf .bcard figcaption small").textContent,
    badges: document.querySelectorAll("#sheet .badge").length
  }));
  check(gm.tags[0] === "Earned" && gm.tags[2] === "2 / 5" && gm.tags[6] === "2 / 5", w + "x" + h + ": medals show their progress (" + gm.tags.join(", ") + ")");
  check(gm.groups[0] === "Claimed · 3" && gm.groups[1] === "Still to claim · 37" && gm.first.every((x) => !x) && gm.badges === 40, w + "x" + h + ": claimed badges come first (" + gm.groups.join(" / ") + ")");
  check(/^[A-Z]{2} · \d+ pts$/.test(gm.cap), w + "x" + h + ": a badge card names its state and points (" + gm.cap + ")");
  await pG.screenshot({ path: out + "/batch35-garage-" + w + "x" + h + ".png" });
  if (w > h) {
    const box = await pG.evaluate(() => { const r = document.querySelector("#sheet").getBoundingClientRect(), s = document.querySelector("#sheet .stats").getBoundingClientRect(), k = document.querySelector("#sheet .rank").getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width), statsBeside: s.left > k.right - 2 && Math.abs(s.top - k.top) < 40, medalCols: getComputedStyle(document.querySelector("#sheet .medals")).gridTemplateColumns.split(" ").length }; });
    check(box.top <= 0.06 * h + 2 && box.w > 600 && box.statsBeside && box.medalCols === 2, w + "x" + h + ": the garage uses the landscape screen (" + JSON.stringify(box) + ")");
    for (const b of ["btn-howto", "btn-settings"]) {
      await pG.goto(url); await pG.click("#" + b); await pG.waitForTimeout(400);
      const two = await pG.evaluate(() => { const r = [...document.querySelectorAll("#sheet .howto-sec, #sheet .set-row")].slice(0, 2).map((e) => e.getBoundingClientRect()); return { side: r[1].left > r[0].right - 2 && Math.abs(r[1].top - r[0].top) < 4, top: Math.round(document.querySelector("#sheet").getBoundingClientRect().top) }; });
      check(two.side && two.top <= 0.06 * h + 2, w + "x" + h + ": " + b + " reads in two columns, sheet near the top (" + JSON.stringify(two) + ")");
      await pG.screenshot({ path: out + "/batch35-" + b + "-" + w + "x" + h + ".png" });
    }
  } else {
    const cols = await pG.evaluate(() => getComputedStyle(document.querySelector("#sheet .medals")).gridTemplateColumns.split(" ").length);
    check(cols === 1, w + "x" + h + ": portrait medals stay one column");
  }
  check(eG.length === 0, "batch 35 (" + w + "x" + h + "): no page errors" + (eG.length ? ": " + eG.join(" | ") : ""));
  await cG.close();
}
// Batch 36 (chunks 154-156): what damage cost in the log and recap, Repair under the state's name, uncut gear reasons in the tray
for (const [w, h] of [[393, 660], [393, 852], [852, 393]]) {
  const cD = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cD.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pD = await cD.newPage(); const eD = []; pD.on("pageerror", (e) => eD.push(String(e)));
  await pD.goto(url);
  await pD.click("#btn-new"); await pD.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pD.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pD.evaluate(() => window.__msg.g.phase !== "setup")) break; await pD.click('[data-st="NH"]', { force: true }); await pD.click("#sheet .key-amber"); }
  if (await pD.isVisible("#handoff")) await pD.click("#handoff .key-amber");
  await pD.waitForTimeout(1900);
  await pD.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.damage = 7; p.gear = ["spare-tire", "winch", "coilovers"]; p.at = "UT"; p.mustClear = false; p.doneHere = null; m.g.t.used = 0; m.refresh(); });
  if (w < h) await pD.click('.dock-tab[data-tab="here"]');
  await pD.waitForTimeout(400);
  const rp = await pD.evaluate(() => { const k = document.querySelector("#side .here-card .here-repair"), h3 = document.querySelector("#side .here-card h3"), t = document.querySelector("#side .here-card .trail-list"); if (!k) return null; const r = k.getBoundingClientRect(); return { label: k.innerText.replace(/\s+/g, " "), line: document.querySelector("#side .here-dmg-line").textContent, belowTitle: r.top >= h3.getBoundingClientRect().bottom - 1, aboveTrails: !t || r.bottom <= t.getBoundingClientRect().top, h: Math.round(r.height) }; });
  check(rp && /REPAIR −4/i.test(rp.label) && /leaves 3/i.test(rp.label) && /−7 damage comes off every roll/.test(rp.line) && rp.belowTitle && rp.aboveTrails && rp.h >= 44, w + "x" + h + ": Repair sits under the state's name, above the trails (" + JSON.stringify(rp) + ")");
  await pD.screenshot({ path: out + "/batch36-here-" + w + "x" + h + ".png" });
  const before = await pD.evaluate(() => window.__msg.g.t.used);
  await pD.locator("#side .here-repair").click();
  check(await pD.evaluate((u) => { const m = window.__msg, p = m.E.current(m.g); return p.damage === 3 && m.g.t.used === u + 1; }, before), w + "x" + h + ": the key repairs 4 damage for 1 action");
  await pD.evaluate(() => { const m = window.__msg; m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); });
  await pD.waitForTimeout(900);
  if (w < h) {
    const cut = await pD.evaluate(() => [...document.querySelectorAll("#side .tray .tg-chip .tg-text i")].filter((i) => getComputedStyle(i).display !== "none").map((i) => ({ t: i.textContent, cut: i.scrollWidth > i.clientWidth + 1 })));
    check(cut.length === 3 && cut.every((c) => !c.cut), w + "x" + h + ": the tray's gear reasons aren't cut off (" + cut.map((c) => c.t).join(", ") + ")");
    await pD.screenshot({ path: out + "/batch36-tray-" + w + "x" + h + ".png" });
  }
  // fail the run: the log line names the damage, and the recap drops the repeated "turn ended" line
  await pD.evaluate(() => { const m = window.__msg; m.g.attempt.dice.forEach((d) => { d.value = 1; }); const p = m.E.current(m.g); p.gear = []; m.act({ type: "commit" }); });
  await pD.waitForTimeout(500);
  const lg = await pD.evaluate(() => window.__msg.g.log.map((l) => l.text));
  check(lg.some((t) => /^Driver 1 failed stage 1 of .+ and took \d+ damage\.$/.test(t)), w + "x" + h + ": the failure line says what it cost (" + lg.filter((t) => /failed stage/.test(t)).join(" | ") + ")");
  if (await pD.waitForSelector("#handoff", { state: "visible", timeout: 6000 }).then(() => true, () => false)) {
    await pD.waitForTimeout(1200);
    const rc = await pD.evaluate(() => [...document.querySelectorAll("#handoff .recap-list li")].map((l) => l.textContent));
    check(rc.some((t) => /took \d+ damage/.test(t)) && !rc.some((t) => /turn ended in .* after a failed run/.test(t)), w + "x" + h + ": the hand-off recap shows the damage, once (" + rc.join(" | ") + ")");
    await pD.screenshot({ path: out + "/batch36-handoff-" + w + "x" + h + ".png" });
  } else check(false, w + "x" + h + ": the hand-off shows after a failed run");
  check(eD.length === 0, "batch 36 (" + w + "x" + h + "): no page errors" + (eD.length ? ": " + eD.join(" | ") : ""));
  await cD.close();
}
// Batch 37 (chunks 157-159): four drivers' chips on phones, a driver's sheet, the obstacle card's odds on the Attempt key
for (const [w, h] of [[393, 660], [360, 640], [393, 852], [852, 393]]) {
  const cE = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cE.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pE = await cE.newPage(); const eE = []; pE.on("pageerror", (e) => eE.push(String(e)));
  await pE.goto(url);
  await pE.click("#btn-new"); await pE.click('.setup-count .chip[data-count="4"]');
  for (let s = 1; s < 4; s++) await pE.locator(".seat").nth(s).locator(".seat-kind .chip").first().click();
  await pE.click("#btn-start");
  for (let i = 0; i < 4; i++) { if (await pE.evaluate(() => window.__msg.g.phase !== "setup")) break; await pE.click('[data-st="NH"]', { force: true }); await pE.click("#sheet .key-amber"); if (await pE.isVisible("#handoff")) await pE.click("#handoff .key-amber"); }
  if (await pE.isVisible("#handoff")) await pE.click("#handoff .key-amber");
  await pE.waitForTimeout(1900);
  // 157: scores stay readable with damage pills on three or four chips
  const chips = await pE.evaluate(() => { const m = window.__msg; m.g.players.forEach((p, i) => { p.score = [24, 22, 18, 9][i]; p.damage = [0, 7, 0, 12][i]; }); m.refresh();
    return [...document.querySelectorAll("#scores .score")].map((s) => { const b = s.querySelector(".sc-pts b").getBoundingClientRect(), sr = s.getBoundingClientRect(), d = s.querySelector(".sc-dmg"), dr = d && d.getBoundingClientRect();
      return { pts: s.querySelector(".sc-pts b").textContent, inChip: b.right <= sr.right - 1 && b.width > 6, overlap: !!dr && dr.right > b.left && dr.left < b.right && dr.bottom > b.top && dr.top < b.bottom }; }); });
  check(chips.length === 4 && chips.every((c) => c.inChip && !c.overlap), w + "x" + h + ": four drivers' scores are whole and clear of the damage pills (" + JSON.stringify(chips) + ")");
  if (w === 393 && h === 660) await pE.screenshot({ path: out + "/batch37-chips-" + w + "x" + h + ".png", clip: { x: 0, y: 0, width: w, height: 60 } });
  // 158: a rival's chip opens where they are and how they stand, with Show on map
  await pE.evaluate(() => { const m = window.__msg; m.g.log.push({ n: 999, r: m.g.round, text: "Driver 2 drove to Maine.", kind: "info" }); m.refresh(); });
  await pE.locator("#scores .score").nth(1).click(); await pE.waitForTimeout(400);
  const who = await pE.evaluate(() => { const sh = document.querySelector("#sheet"); return { h: sh.querySelector("h2").textContent, t: sh.innerText.replace(/\s+/g, " ") }; });
  check(who.h === "Driver 2" && /In New Hampshire/.test(who.t) && /22 of 25 points · 3 to win/.test(who.t) && /−7 damage/.test(who.t) && /Last: Driver 2 drove to Maine\./.test(who.t) && /BADGES · 0/i.test(who.t), w + "x" + h + ": a driver's sheet says where they are and how they stand (" + who.t.slice(0, 160) + ")");
  const seeBox = await pE.locator("#sheet .who-see").boundingBox();
  check(seeBox && seeBox.y + seeBox.height <= h && seeBox.height >= 44, w + "x" + h + ": Show on map is in view, 44 px tall");
  await pE.screenshot({ path: out + "/batch37-who-" + w + "x" + h + ".png" });
  await pE.click("#sheet .who-see"); await pE.waitForTimeout(500);
  check(await pE.evaluate(() => document.querySelector("#sheet").hidden && !!document.querySelector('[data-st="NH"].ping')), w + "x" + h + ": Show on map closes the sheet and marks their state");
  // 159: in an obstacle state the Attempt key carries the odds on phones
  await pE.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.at = "VT"; p.mustClear = true; m.g.t.used = 0; m.g.t.obstacleFailed = false; m.g.obstacles.VT.revealed = true; m.refresh(); });
  if (w < h) await pE.click('.dock-tab[data-tab="here"]');
  await pE.waitForTimeout(700);
  const ob = await pE.evaluate(() => { const k = document.querySelector("#side .obs-go"), c = document.querySelector("#side .obs-block"); return { key: k && k.innerText.replace(/\s+/g, " "), label: k && k.getAttribute("aria-label"), setupNow: /Your setup now/.test(c.innerText) }; });
  check(ob.key && /free · (\d+|<1|>99)% now/i.test(ob.key) && /Your setup now: .* to clear it/.test(ob.label) && !ob.setupNow, w + "x" + h + ": the Attempt key shows the odds, no separate \"Your setup now\" line (" + JSON.stringify(ob) + ")");
  await pE.screenshot({ path: out + "/batch37-obstacle-" + w + "x" + h + ".png" });
  check(eE.length === 0, "batch 37 (" + w + "x" + h + "): no page errors" + (eE.length ? ": " + eE.join(" | ") : ""));
  await cE.close();
}
// Batch 38 (chunks 160-162): watching a computer's turn, drivers' names on the chips
for (const [w, h] of [[393, 852], [393, 660], [852, 393], [740, 360]]) {
  const cF = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cF.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pF = await cF.newPage(); const eF = []; pF.on("pageerror", (e) => eF.push(String(e)));
  await pF.goto(url);
  await pF.click("#btn-new"); await pF.click('.setup-count .chip[data-count="3"]');
  await pF.locator(".seat").nth(1).locator(".seat-kind .chip").first().click();
  await pF.locator(".seat").nth(2).locator(".seat-kind .chip").nth(2).click();
  await pF.click("#btn-start");
  for (let i = 0; i < 12; i++) {
    await pF.waitForTimeout(300);
    if (await pF.evaluate(() => window.__msg.g.phase !== "setup")) break;
    if (await pF.isVisible("#handoff")) { await pF.click("#handoff .key-amber"); continue; }
    if (await pF.evaluate(() => { const g = window.__msg.g; return !!g.players[g.setupOrder[g.setupIndex]].cpu; })) { await pF.waitForTimeout(1200); continue; }
    await pF.click('[data-st="NH"]', { force: true }); await pF.click("#sheet .key-amber");
  }
  if (await pF.isVisible("#handoff")) await pF.click("#handoff .key-amber");
  await pF.waitForTimeout(1900);
  // 162: three drivers on a phone keep their whole names when they fit
  if (w < h) {
    const names = await pF.evaluate(() => [...document.querySelectorAll("#scores .sc-short")].map((s) => ({ t: s.textContent, cut: s.scrollWidth > s.clientWidth + 1 })));
    check(names.length === 3 && names[0].t === "Driver 1" && names[1].t === "Driver 2" && names.every((n) => !n.cut), w + "x" + h + ": three drivers' chips show whole names, none cut (" + JSON.stringify(names) + ")");
  }
  // hand the turn to the computer in Utah, then watch it
  await pF.evaluate(() => { const m = window.__msg; m.g.players[2].at = "UT"; m.g.players[2].mustClear = false; m.g.players[2].doneHere = null; });
  for (let i = 0; i < 3; i++) {
    if (await pF.isVisible("#handoff")) await pF.click("#handoff .key-amber");
    if (await pF.evaluate(() => { const m = window.__msg; return !!m.E.current(m.g).cpu; })) break;
    await pF.evaluate(() => window.__msg.act({ type: "endTurn" })); await pF.waitForTimeout(150);
  }
  if (w < h) await pF.evaluate(() => document.querySelector('.dock-tab[data-tab="here"]').click()); // checked at once: the computer's turn can be short
  const cpu = await pF.evaluate(() => {
    const b = document.querySelector("#cpu-bar"); if (!b) return null;
    const r = b.getBoundingClientRect(), m = document.querySelector("#map-wrap").getBoundingClientRect();
    const over = [...document.querySelectorAll("#scores .score")].some((s) => { const q = s.getBoundingClientRect(); return q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom; });
    const sd = document.querySelector("#side"), sr = sd.getBoundingClientRect(), drawerClear = !document.body.classList.contains("phone") || !sd.classList.contains("open") || r.bottom <= sr.top + 1;
    return { over, drawerClear, inMap: r.left >= m.left - 1 && r.right <= m.right + 1 && r.bottom <= m.bottom + 1, mono: /mono|courier/i.test(getComputedStyle(b).fontFamily),
      keys: document.querySelectorAll("#side .run-key, #side .obs-go").length, setupNow: /Your setup now|No better setup/.test(document.querySelector("#side").innerText),
      watch: (document.querySelector("#side .here-watch") || {}).textContent || "", dots: [...document.querySelectorAll(".dock-dot")].filter((d) => getComputedStyle(d).visibility !== "hidden").length };
  });
  check(cpu && !cpu.over && !cpu.mono && cpu.drawerClear && (w < h || cpu.inMap), w + "x" + h + ": the driving bar is clear of the chips" + (w < h ? " and the open drawer" : ", on the map") + " (" + JSON.stringify(cpu) + ")");
  check(cpu && cpu.keys === 0 && !cpu.setupNow && /Computer 1 is driving/.test(cpu.watch) && cpu.dots === 0, w + "x" + h + ": the computer's turn shows no Run it keys or advice, says who is driving, no dock dots (the only computer is Computer 1, chunk 192)");
  await pF.screenshot({ path: out + "/batch38-cpu-" + w + "x" + h + ".png" });
  check(eF.length === 0, "batch 38 (" + w + "x" + h + "): no page errors" + (eF.length ? ": " + eF.join(" | ") : ""));
  await cF.close();
}
// Batch 39 (chunks 163-165): the Go bar on landscape phones and what it says, Abandon asks first
for (const [w, h] of [[393, 660], [852, 393], [740, 360]]) {
  const cG = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cG.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pG = await cG.newPage(); const eG = []; pG.on("pageerror", (e) => eG.push(String(e)));
  await pG.goto(url);
  await pG.click("#btn-new"); await pG.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pG.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pG.evaluate(() => window.__msg.g.phase !== "setup")) break; await pG.click('[data-st="NH"]', { force: true }); await pG.click("#sheet .key-amber"); }
  if (await pG.isVisible("#handoff")) await pG.click("#handoff .key-amber");
  await pG.waitForTimeout(1900);
  await pG.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.at = "UT"; p.mustClear = false; m.refresh(); });
  await pG.waitForTimeout(300);
  // 163: a tap on a neighbour previews the drive in the Go bar (on the map off portrait), no sheet
  await pG.locator('[data-st="CO"] path.fill').click({ force: true }); await pG.waitForTimeout(300);
  const gb = await pG.evaluate(() => { const b = document.querySelector("#go-bar"), m = document.querySelector("#map-wrap"); if (!b) return null; const r = b.getBoundingClientRect(), q = m.getBoundingClientRect(); return { shown: getComputedStyle(b).display !== "none", inMap: r.left >= q.left - 1 && r.right <= q.right + 1 && r.bottom <= q.bottom + 1, sheet: !document.querySelector("#sheet").hidden, txt: b.innerText.replace(/\s+/g, " ") }; });
  check(gb && gb.shown && !gb.sheet && (w < h || gb.inMap), w + "x" + h + ": a tap on Colorado shows the Go bar" + (w < h ? "" : " on the map") + ", no sheet (" + JSON.stringify(gb) + ")");
  // 165: what's there
  check(gb && /2 trails · up to \d+ pts/.test(gb.txt), w + "x" + h + ": the Go bar gives the trails' points (" + (gb && gb.txt) + ")");
  await pG.locator('[data-st="WY"] path.fill').click({ force: true }); await pG.waitForTimeout(300);
  const wy = await pG.evaluate(() => document.querySelector("#go-bar") && document.querySelector("#go-bar").innerText);
  check(/hidden obstacle/.test(wy || ""), w + "x" + h + ": an unseen obstacle state reads \"hidden obstacle\" (" + wy + ")");
  await pG.screenshot({ path: out + "/batch39-go-" + w + "x" + h + ".png" });
  await pG.click("#go-bar .go-go"); await pG.waitForTimeout(500);
  check(await pG.evaluate(() => window.__msg.E.current(window.__msg.g).at === "WY" && !document.querySelector("#go-bar")), w + "x" + h + ": Go drives there and the bar goes");
  // a run started from the side column clears a pending drive
  await pG.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.at = "UT"; p.mustClear = false; p.doneHere = null; m.g.t.used = 0; m.refresh(); });
  await pG.locator('[data-st="NV"] path.fill').click({ force: true }); await pG.waitForTimeout(200);
  await pG.evaluate(() => { const m = window.__msg; m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); }); await pG.waitForTimeout(300);
  check(await pG.evaluate(() => !document.querySelector("#go-bar")), w + "x" + h + ": starting a run clears the Go bar");
  await pG.evaluate(() => { const m = window.__msg; m.g.attempt = null; m.refresh(); });
  // 164: Abandon asks first, Keep playing is lit; landscape menus fit
  await pG.click("#btn-menu"); await pG.waitForTimeout(200);
  const ab = await pG.evaluate(() => Math.round(document.querySelector(".menu-abandon").getBoundingClientRect().bottom));
  check(ab <= h, w + "x" + h + ": the menu's Abandon key is on screen (ends at " + ab + ")");
  await pG.click(".menu-abandon"); await pG.waitForTimeout(200);
  const cf = await pG.evaluate(() => ({ title: document.querySelector("#sheet h2").textContent, focus: document.activeElement.textContent, game: !!window.__msg.g }));
  check(cf.title === "Abandon this game?" && cf.focus === "Keep playing" && cf.game, w + "x" + h + ": Abandon asks first with Keep playing focused (" + JSON.stringify(cf) + ")");
  await pG.click("#sheet .key-amber");
  check(await pG.evaluate(() => !!window.__msg.g && document.querySelector("#sheet").hidden && !document.querySelector("#screen-game").hidden), w + "x" + h + ": Keep playing goes back to the game");
  await pG.click("#btn-menu"); await pG.click(".menu-abandon"); await pG.click("#sheet .key-rust");
  check(await pG.evaluate(() => !window.__msg.g && !document.querySelector("#screen-home").hidden), w + "x" + h + ": Abandon then ends the game");
  check(eG.length === 0, "batch 39 (" + w + "x" + h + "): no page errors" + (eG.length ? ": " + eG.join(" | ") : ""));
  await cG.close();
}
// Batch 40 (chunks 166-168): no cut terrain words in the run strip, a two-line Run key on desktop, gear four to a row
for (const [w, h] of [[393, 660], [360, 640], [852, 393], [1280, 800]]) {
  const desk = w >= 1000;
  const cK = await browser.newContext({ viewport: { width: w, height: h }, isMobile: !desk, hasTouch: !desk });
  await cK.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pK = await cK.newPage(); const eK = []; pK.on("pageerror", (e) => eK.push(String(e)));
  await pK.goto(url);
  await pK.click("#btn-new"); await pK.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await pK.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pK.evaluate(() => window.__msg.g.phase !== "setup")) break; await pK.click('[data-st="NH"]', { force: true }); await pK.click("#sheet .key-amber"); }
  if (await pK.isVisible("#handoff")) await pK.click("#handoff .key-amber");
  await pK.waitForTimeout(1900);
  // 168: four gear cards sit in one row
  await pK.evaluate(() => { const m = window.__msg, q = m.E.current(m.g); q.gear = ["re-gear-kit", "mud-tires", "rooftop-tent", "snorkel"]; m.refresh(); });
  if (await pK.locator('.dock-tab[data-tab="gear"]').count()) { await pK.click('.dock-tab[data-tab="gear"]'); await pK.waitForTimeout(500); }
  const gr = await pK.evaluate(() => { const cs = [...document.querySelectorAll("#side .hand .gcard")].map((c) => Math.round(c.getBoundingClientRect().top)), n = document.querySelector("#side .hand-note"), d = document.querySelector("#dock"); return { rows: new Set(cs).size, n: cs.length, noteOk: !d || !n || n.getBoundingClientRect().bottom <= d.getBoundingClientRect().top + 1 }; });
  check(gr.n === 4 && gr.rows === 1 && gr.noteOk, w + "x" + h + ": four gear cards sit in one row, the note above the dock (" + JSON.stringify(gr) + ")");
  // 167: the Run key is two lines, full width off phones
  await pK.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.gear = []; p.at = "UT"; p.mustClear = false; p.doneHere = null; g.t.used = 0; m.refresh(); });
  if (await pK.locator('.dock-tab[data-tab="here"]').count()) { await pK.click('.dock-tab[data-tab="here"]'); await pK.waitForTimeout(400); }
  await pK.waitForFunction(() => /% now/.test(document.querySelector("#side .run-key .k-cost")?.textContent || ""), null, { timeout: 4000 }).catch(() => {});
  const rk = await pK.evaluate(() => { const k = document.querySelector("#side .run-key"), t = k.closest(".trail"); return { verb: k.querySelector(".k-verb")?.textContent, cost: k.querySelector(".k-cost")?.textContent, h: Math.round(k.getBoundingClientRect().height), w: Math.round(k.getBoundingClientRect().width), tw: Math.round(t.getBoundingClientRect().width) }; });
  check(/% now/.test(rk.cost || "") && (desk ? rk.verb === "Run this trail" && rk.w >= rk.tw - 40 && rk.h <= 60 : rk.verb === "Run it"), w + "x" + h + ": the Run key reads \"" + rk.verb + "\" over \"" + rk.cost + "\" (" + JSON.stringify(rk) + ")");
  // 166: in a run, no stage chip shows a cut word
  await pK.evaluate(() => { const m = window.__msg; m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[1] }); }); await pK.waitForTimeout(900);
  const cut = await pK.evaluate(() => [...document.querySelectorAll(".run-strip .run-stage small")].filter((s) => s.offsetParent && s.scrollWidth > s.clientWidth + 1).length);
  check(cut === 0, w + "x" + h + ": no stage chip in the run strip cuts its word (" + cut + " cut)");
  await pK.screenshot({ path: out + "/batch40-run-" + w + "x" + h + ".png" });
  check(eK.length === 0, "batch 40 (" + w + "x" + h + "): no page errors" + (eK.length ? ": " + eK.join(" | ") : ""));
  await cK.close();
}
// Batch 41 (chunks 169-171): a computer's run is watched, the computer waits for the callout, a tighter turn summary on short phones
for (const [w, h] of [[393, 660], [393, 852], [852, 393]]) {
  const cW = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cW.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pW = await cW.newPage(); const eW = []; pW.on("pageerror", (e) => eW.push(String(e)));
  await pW.goto(url);
  await pW.click("#btn-new"); await pW.locator(".seat").nth(1).locator(".seat-kind .chip").nth(1).click(); await pW.click("#btn-start");
  for (let i = 0; i < 40; i++) {
    const ph = await pW.evaluate(() => { const g = window.__msg.g; return g.phase !== "setup" ? "play" : g.players[g.setupOrder[g.setupIndex]].cpu ? "cpu" : "me"; });
    if (ph === "play") break;
    if (ph === "me") { await pW.click('[data-st="NH"]', { force: true }); await pW.click("#sheet .key-amber"); }
    await pW.waitForTimeout(250);
  }
  await pW.waitForFunction(() => { const m = window.__msg; return m.g.phase === "play" && !m.E.current(m.g).cpu; }, null, { timeout: 30000 });
  await pW.waitForTimeout(1900);
  // 171: the turn summary drops a Next line that points at the Here card on short phones
  await pW.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; g.t.used = 0; m.refresh(); });
  if (await pW.locator('.dock-tab[data-tab="here"]').count()) { await pW.click('.dock-tab[data-tab="here"]'); await pW.waitForTimeout(400); }
  const yt = await pW.evaluate(() => { const c = document.querySelector("#side .yt-card"); return c && { next: !!c.querySelector(".ho-next"), lines: c.querySelectorAll(".recap-list li").length }; });
  if (yt) check(w === 393 && h <= 700 ? !yt.next && yt.lines <= 2 : yt.next, w + "x" + h + ": the turn summary's Next line " + (h <= 700 && w === 393 ? "goes" : "stays") + " (" + JSON.stringify(yt) + ")");
  else check(w > h, w + "x" + h + ": the turn summary shows");
  // 169: a computer's run shows no keys, reroll line or gear, and the dice can't be picked
  await pW.evaluate(() => { const m = window.__msg, p = m.E.current(m.g); p.gear = ["re-gear-kit", "winch"]; m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); p.cpu = true; m.refresh(); });
  await pW.waitForTimeout(400);
  const wt = await pW.evaluate(() => { const t = document.querySelector("#side .tray"); return { keys: !!t.querySelector(".tray-keys"), reach: !!t.querySelector(".tray-reach"), gear: !!document.querySelector("#side .tray-gear, #side .tray .gchip"), line: (t.querySelector(".tray-watching") || {}).textContent, dice: [...t.querySelectorAll(".die")].every((d) => d.getAttribute("aria-disabled") === "true"), roll: t.querySelector(".m-tot small").textContent }; });
  check(!wt.keys && !wt.reach && !wt.gear && wt.dice && /is running stage 1 of \d: its rolls show here/.test(wt.line || "") && wt.roll === "Roll", w + "x" + h + ": a computer's run is watched (" + JSON.stringify(wt) + ")");
  await pW.screenshot({ path: out + "/batch41-watch-" + w + "x" + h + ".png" });
  // 170: the computer's first move waits for the turn callout
  await pW.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.cpu = false; p.gear = []; g.attempt = null; m.refresh(); });
  const n0 = await pW.evaluate(() => { const m = window.__msg; m.act({ type: "endTurn" }); return m.g.log.length; });
  await pW.waitForTimeout(800);
  const early = await pW.evaluate(() => ({ n: window.__msg.g.log.length, cpu: window.__msg.E.current(window.__msg.g).cpu, callout: !!document.querySelector(".callout") }));
  check(early.cpu && early.n === n0 && early.callout, w + "x" + h + ": the computer waits under its callout (" + JSON.stringify(early) + ", log " + n0 + ")");
  await pW.waitForFunction((n) => window.__msg.g.log.length > n || !window.__msg.E.current(window.__msg.g).cpu, n0, { timeout: 8000 }).catch(() => {});
  check(await pW.evaluate((n) => window.__msg.g.log.length > n, n0), w + "x" + h + ": then the computer drives");
  check(eW.length === 0, "batch 41 (" + w + "x" + h + "): no page errors" + (eW.length ? ": " + eW.join(" | ") : ""));
  await cW.close();
}
// Batch 42 (chunks 172-175): the claim screen on landscape phones, a computer's claim, the landscape column's aim, whose starting pick
for (const [w, h] of [[393, 660], [852, 393], [740, 360]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  await pX.click("#btn-new"); await pX.locator(".seat").nth(1).locator(".seat-kind .chip").nth(1).click(); await pX.click("#btn-start");
  let sawPick = false;
  for (let i = 0; i < 40; i++) {
    const ph = await pX.evaluate(() => { const g = window.__msg.g; return g.phase !== "setup" ? "play" : g.players[g.setupOrder[g.setupIndex]].cpu ? "cpu" : "me"; });
    if (ph === "play") break;
    if (ph === "me") {
      await pX.click('[data-st="NH"]', { force: true });
      // 175: the pick sheet names whose pick it is
      const pk = await pX.evaluate(() => ({ who: (document.querySelector("#sheet .pick-who") || {}).textContent, key: document.querySelector("#sheet .key-amber").textContent }));
      check(/^Driver 1 is picking a starting state \(pick \d of 2\)\.$/.test(pk.who || "") && pk.key === "Driver 1 starts here", w + "x" + h + ": the pick sheet names the picker (" + JSON.stringify(pk) + ")");
      sawPick = true;
      await pX.click("#sheet .key-amber");
    }
    await pX.waitForTimeout(250);
  }
  check(sawPick, w + "x" + h + ": a starting pick was made");
  await pX.waitForFunction(() => { const m = window.__msg; return m.g.phase === "play" && !m.E.current(m.g).cpu; }, null, { timeout: 30000 });
  await pX.waitForTimeout(1900);
  // 174: on landscape phones the column's aim holds once the turn settles: no cut sliver of the summary at its top
  if (w > h) {
    const aim = await pX.evaluate(() => { const s = document.querySelector("#side"), t0 = s.getBoundingClientRect().top, r = (q) => { const n = s.querySelector(q); return n ? Math.round(n.getBoundingClientRect().top - t0) : null; }; return { here: r(".here-card"), yt: r(".yt-card") }; });
    check(aim.here !== null && (Math.abs(aim.here - 4) <= 3 || Math.abs(aim.yt - 4) <= 3), w + "x" + h + ": the side column opens on the summary or the Here card (" + JSON.stringify(aim) + ")");
  }
  // 172 / 173: the claim screen fits and says whose claim it is
  const tid = await pX.evaluate(() => { const t = window.__msg.D.states.UT.trails[0]; return t.id || t; });
  for (const who of [1, 0]) {
    await pX.evaluate(([who, tid]) => { const m = window.__msg; window.__cerDone = false; m.ceremony({ player: who, trail: tid, points: 6 }, function () { window.__cerDone = true; }); }, [who, tid]);
    await pX.waitForTimeout(1000);
    const c = await pX.evaluate(() => { const b = document.querySelector(".ceremony"), r = (q) => b.querySelector(q).getBoundingClientRect(); const bd = r(".badge"), k = r("button"); return { kick: b.querySelector(".cer-kicker").textContent, key: b.querySelector("button").textContent, auto: b.querySelector("button").classList.contains("cer-auto"), top: Math.round(bd.top), bot: Math.round(k.bottom) }; });
    check(c.top >= 0 && c.bot <= h, w + "x" + h + ": the claim screen fits (medallion top " + c.top + ", key foot " + c.bot + ")");
    if (who === 1) check(c.kick === "Computer 1 claimed a trail" && c.key === "Continue" && c.auto, w + "x" + h + ": a computer's claim reads as theirs (" + JSON.stringify(c) + ")");
    else check(c.kick === "Trail claimed" && c.key === "Keep driving" && !c.auto, w + "x" + h + ": your own claim is unchanged (" + JSON.stringify(c) + ")");
    await pX.screenshot({ path: out + "/batch42-claim" + who + "-" + w + "x" + h + ".png" });
    if (who === 1) { await pX.waitForFunction(() => window.__cerDone, null, { timeout: 5000 }).catch(() => {}); check(await pX.evaluate(() => window.__cerDone && !document.querySelector(".ceremony")), w + "x" + h + ": a computer's claim goes on by itself"); }
    else await pX.click(".ceremony button");
  }
  check(eX.length === 0, "batch 42 (" + w + "x" + h + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 43 (chunks 176-177): the Next line on a long-shot trail, the tray's dice in the dashboard's order
for (const [w, h] of [[393, 660], [360, 640], [852, 393]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  await pX.click("#btn-new"); await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  // 176: the hand-off and the map line don't push a trail whose best this turn is under 5%
  if (await pX.isVisible("#handoff")) {
    const hn = await pX.evaluate(() => (document.querySelector("#handoff .ho-next") || {}).textContent || "");
    check(!/run the trail here/i.test(hn), w + "x" + h + ": the hand-off doesn't push a long-shot trail (" + hn + ")");
    await pX.click("#handoff .key-amber");
  }
  await pX.waitForTimeout(1900);
  const pill = await pX.evaluate(() => { const b = document.querySelector(".next-pill"); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent, label: b.getAttribute("aria-label"), cut: b.scrollWidth > b.clientWidth + 1, right: Math.round(r.right) }; });
  check(pill && /^Trail here: only \d+% this turn/.test(pill.text) && /long shot this turn: about \d+% at best/.test(pill.label) && !pill.cut && pill.right <= w, w + "x" + h + ": the map line calls New Hampshire's trail a long shot (" + JSON.stringify(pill) + ")");
  await pX.screenshot({ path: out + "/batch43-longshot-" + w + "x" + h + ".png" });
  await pX.click(".next-pill");
  await pX.waitForTimeout(400);
  check(await pX.evaluate(() => !!document.querySelector("#side .here-card") && document.querySelector("#side .here-card").getBoundingClientRect().height > 0), w + "x" + h + ": the long-shot line still opens the Here card");
  // a trail worth running still gets "run the trail here"
  await pX.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; p.front = p.rear = false; g.t.used = 0; m.refresh(); });
  await pX.waitForTimeout(200);
  check(/run the trail here/i.test(await pX.locator(".next-pill").innerText().catch(() => "")), w + "x" + h + ": a trail worth running still reads 'run the trail here'");
  // 177: the tray's dice run biggest first, as the dashboard names them
  await pX.evaluate(() => { const m = window.__msg; m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); });
  await pX.waitForTimeout(700);
  const sides = await pX.$$eval("#side .tray .dice .die", (ds) => ds.map((d) => +((d.getAttribute("aria-label") || "").match(/d(\d+)/) || [0, 0])[1]));
  check(sides.length >= 3 && sides.every((v, i) => !i || sides[i - 1] >= v), w + "x" + h + ": the tray's dice run biggest first (" + sides.join(",") + ")");
  await pX.screenshot({ path: out + "/batch43-dice-" + w + "x" + h + ".png" });
  check(eX.length === 0, "batch 43 (" + w + "x" + h + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 44 (chunks 178-180): a failed run's last second, a hopeless Run it asks first
for (const [w, h] of [[393, 660], [852, 393], [740, 360]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  await pX.click("#btn-new"); await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  if (await pX.isVisible("#handoff")) await pX.click("#handoff .key-amber");
  await pX.waitForTimeout(1900);
  const tag = w + "x" + h;
  check(await pX.evaluate(() => window.__msg.g.players[1].cpu), tag + ": the second driver is a computer");
  await pX.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; p.damage = 0; g.t.used = 0; m.refresh(); });
  if (await pX.isVisible('.dock-tab[data-tab="here"]')) await pX.click('.dock-tab[data-tab="here"]');
  await pX.waitForFunction(() => [...document.querySelectorAll("#side .run-key")].some((k) => /\b0% now/.test(k.textContent)), null, { timeout: 4000 }).catch(() => {});
  // 180: a 0% Run it asks first; the lit key is focused; Run anyway still runs
  await pX.evaluate(() => { const k = [...document.querySelectorAll("#side .run-key")].find((k) => /\b0% now/.test(k.textContent)); k.scrollIntoView({ block: "center" }); k.click(); });
  await pX.waitForTimeout(300);
  const sh = await pX.evaluate(() => { const s = document.querySelector("#sheet"); return { open: !s.hidden, title: (s.querySelector("h2") || {}).textContent, focus: document.activeElement && document.activeElement.textContent, anyway: !![...s.querySelectorAll("button")].find((b) => /Run anyway/.test(b.textContent)), running: !!window.__msg.g.attempt, fits: [...s.querySelectorAll(".hope-keys .key")].every((b) => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && r.height >= 44; }) }; });
  check(sh.open && /^Run Fins and Things at 0%\?$/.test(sh.title) && /Set it up|Don't run/.test(sh.focus) && sh.anyway && !sh.running && sh.fits, tag + ": a 0% Run it asks first (" + JSON.stringify(sh) + ")");
  await pX.screenshot({ path: out + "/batch44-ask-" + tag + ".png" });
  await pX.evaluate(() => [...document.querySelectorAll("#sheet button")].find((b) => /Run anyway/.test(b.textContent)).click());
  await pX.waitForTimeout(500);
  check(await pX.evaluate(() => !!window.__msg.g.attempt && document.querySelector("#sheet").hidden), tag + ": Run anyway runs the trail");
  // 178: the failed run ends the turn; the camera holds on Utah under the stamp, then follows the computer
  const utIn = () => pX.evaluate(() => { const b = document.querySelector('[data-st="UT"] path.fill').getBoundingClientRect(), m = document.querySelector(".map").getBoundingClientRect(); const cx = b.left + b.width / 2, cy = b.top + b.height / 2; return cx > m.left && cx < m.right && cy > m.top && cy < m.bottom; });
  await pX.evaluate(() => { const k = [...document.querySelectorAll("#side .tray .tray-keys button")].find((b) => /Roll for damage|Send it/.test(b.textContent)); k.click(); });
  await pX.waitForTimeout(250);
  const failed = await pX.evaluate(() => window.__msg.g.turn === 1 && !!document.querySelector(".stamp.bad"));
  check(failed, tag + ": the 0% run failed and passed the turn under a Stuck stamp");
  check(await utIn(), tag + ": the camera stays on Utah while the stamp shows");
  await pX.screenshot({ path: out + "/batch44-stuck-" + tag + ".png" });
  // 179: off portrait the stamp and the flash card sit on the map; the toast sits above the flash card
  if (w > h) {
    const pos = await pX.evaluate(() => { const m = document.querySelector("#map-wrap").getBoundingClientRect(), s = document.querySelector(".stamp span").getBoundingClientRect(), f = document.querySelector(".run-flash").getBoundingClientRect(), t = document.querySelector("#toast"), tr = t.getBoundingClientRect();
      const inMap = (r) => r.left >= m.left - 2 && r.right <= m.right + 2;
      return { stamp: inMap(s) && s.top >= m.top - 20 && s.bottom <= f.top + 2, flash: inMap(f) && f.bottom <= m.bottom + 2, toast: !t.classList.contains("show") || tr.bottom <= f.top + 1, tb: Math.round(tr.bottom), ft: Math.round(f.top), tt: t.textContent }; });
    check(pos.stamp && pos.flash && pos.toast, tag + ": the stamp and the flash card sit on the map, the toast above the card (" + JSON.stringify(pos) + ")");
  }
  await pX.waitForTimeout(1500);
  check(!(await utIn()) || await pX.evaluate(() => { const b = document.querySelector('[data-st="AL"] path.fill').getBoundingClientRect(), m = document.querySelector(".map").getBoundingClientRect(); return b.left + b.width / 2 > m.left && b.left + b.width / 2 < m.right; }), tag + ": then the camera follows the computer");
  check(eX.length === 0, "batch 44 (" + tag + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 45 (chunks 181-183): playing gear cards on phones: the drone's pick bar, what it saw, gear sheets in view
for (const [w, h] of [[393, 660], [360, 640], [852, 393]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  await pX.click("#btn-new"); await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  if (await pX.isVisible("#handoff")) await pX.click("#handoff .key-amber");
  await pX.waitForTimeout(1900);
  const tag = w + "x" + h;
  await pX.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.gear = ["drone-survey", "rooftop-tent"]; g.players[1].gear = ["winch", "v8-swap"]; p.mustClear = false; m.refresh(); });
  const openCard = async (name) => {
    if (!(await pX.locator("#side .gcard", { hasText: name }).first().isVisible().catch(() => false)) && await pX.isVisible('.dock-tab[data-tab="gear"]')) { await pX.click('.dock-tab[data-tab="gear"]'); await pX.waitForTimeout(400); }
    await pX.locator("#side .gcard", { hasText: name }).first().scrollIntoViewIfNeeded();
    await pX.locator("#side .gcard", { hasText: name }).first().click(); await pX.waitForTimeout(400);
  };
  // 183: the card's sheet keeps its key in view
  await openCard("Drone");
  const ds = await pX.evaluate(() => { const s = document.querySelector("#sheet"), k = [...s.querySelectorAll("button")].find((b) => /Launch/.test(b.textContent)), r = k.getBoundingClientRect(); return { gear: s.classList.contains("gear-sheet"), bottom: Math.round(r.bottom), top: s.scrollTop }; });
  check(ds.gear && ds.bottom <= h && ds.top === 0, tag + ": the drone's sheet shows Launch without scrolling (" + JSON.stringify(ds) + ")");
  await pX.evaluate(() => [...document.querySelectorAll("#sheet button")].find((b) => /Launch/.test(b.textContent)).click());
  await pX.waitForTimeout(500);
  // 181: the drawer closes on phones; the pick bar sits at the map's foot, clear of the actions pill
  const pb = await pX.evaluate(() => { const b = document.querySelector("#pick-bar").getBoundingClientRect(), m = document.querySelector("#map-wrap").getBoundingClientRect(), t = document.querySelector("#turn-pill"), tr = t && t.getBoundingClientRect(), side = document.querySelector("#side"), keys = [...document.querySelectorAll("#pick-bar .key")].map((k) => Math.round(k.getBoundingClientRect().height)), c = document.querySelector("#pick-bar .pick-count"); return { inMap: b.left >= m.left && b.right <= m.right && b.bottom <= m.bottom && b.top > m.top + m.height / 2, clear: !tr || b.top >= tr.bottom || b.bottom <= tr.top, drawer: document.body.classList.contains("phone") ? !side.classList.contains("open") : true, keys, cut: c.scrollWidth > c.clientWidth + 1, text: c.textContent }; });
  check(pb.inMap && pb.clear && pb.drawer && pb.keys.every((k) => k >= 44) && !pb.cut, tag + ": the pick bar sits at the map's foot, uncut, with the drawer closed (" + JSON.stringify(pb) + ")");
  await pX.screenshot({ path: out + "/batch45-pick-" + tag + ".png" });
  // tap two hidden obstacles that are in view
  const picks = await pX.evaluate(() => { const g = window.__msg.g, m = document.querySelector("#map-wrap").getBoundingClientRect(), bar = document.querySelector("#pick-bar").getBoundingClientRect(), pill = document.querySelector("#turn-pill"), pr = pill ? pill.getBoundingClientRect() : null, fit = document.querySelector("#map-zoom").getBoundingClientRect();
    const hit = (x, y, r) => r && x > r.left - 4 && x < r.right + 4 && y > r.top - 4 && y < r.bottom + 4;
    return Object.keys(g.obstacles).filter((k) => !g.obstacles[k].revealed).map((k) => { const t = document.querySelector('.tile[data-k="' + k + '"]'); if (!t) return null; const r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { k, x, y }; })
      .filter((o) => o && o.x > m.left + 10 && o.x < m.right - 10 && o.y > m.top + 10 && o.y < m.bottom - 10 && !hit(o.x, o.y, bar) && !hit(o.x, o.y, pr) && !hit(o.x, o.y, fit) && document.elementFromPoint(o.x, o.y) && document.elementFromPoint(o.x, o.y).closest('[data-st="' + o.k + '"]')).slice(0, 2); });
  for (const o of picks) { await pX.mouse.click(o.x, o.y); await pX.waitForTimeout(250); }
  const chosen = await pX.evaluate(() => [...document.querySelectorAll(".tile.chosen text")].map((t) => t.textContent).sort().join(","));
  check(picks.length === 2 && chosen === "1,2", tag + ": picked tiles show their pick numbers (" + picks.map((o) => o.k).join(",") + ": " + chosen + ")");
  check(await pX.evaluate(() => /^2 of 3 picked$/.test(document.querySelector("#pick-bar .pick-count").textContent)), tag + ": the pick bar counts the picks");
  await pX.screenshot({ path: out + "/batch45-picked-" + tag + ".png" });
  await pX.evaluate(() => [...document.querySelectorAll("#pick-bar button")].find((b) => /Fly/.test(b.textContent)).click());
  await pX.waitForTimeout(400);
  // 182: what the drone saw, then Show on map frames the peeks
  const rep = await pX.evaluate(() => { const s = document.querySelector("#sheet"), k = [...s.querySelectorAll("button")].find((b) => /Show on map/.test(b.textContent)); return { open: !s.hidden, title: s.querySelector("h2").textContent, rows: [...s.querySelectorAll(".drone-row")].map((r) => r.textContent), key: k ? Math.round(k.getBoundingClientRect().bottom) : 999 }; });
  check(rep.open && rep.title === "The drone saw" && rep.rows.length === 2 && rep.rows.every((r) => /\d+ moves? away/.test(r)) && rep.key <= h, tag + ": the drone's report lists each peek with its distance (" + JSON.stringify(rep) + ")");
  await pX.screenshot({ path: out + "/batch45-report-" + tag + ".png" });
  await pX.evaluate(() => [...document.querySelectorAll("#sheet button")].find((b) => /Show on map/.test(b.textContent)).click());
  await pX.waitForTimeout(600);
  const inView = await pX.evaluate((ks) => { const m = document.querySelector("#map-wrap").getBoundingClientRect(); return document.querySelector("#sheet").hidden && ks.every((k) => { const r = document.querySelector('.tile[data-k="' + k + '"]').getBoundingClientRect(); return r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom; }); }, picks.map((o) => o.k));
  check(inView, tag + ": Show on map closes the report with the peeks in view");
  // 183: the Rooftop Tent's choices are in view
  await openCard("Rooftop");
  const ts = await pX.evaluate(() => { const s = document.querySelector("#sheet"), c = s.querySelector(".trade-row .gcard"), r = c.getBoundingClientRect(); return { bottom: Math.round(r.bottom), top: Math.round(r.top) }; });
  check(ts.bottom <= h + 2, tag + ": the Rooftop Tent's cards to trade for are in view (" + JSON.stringify(ts) + ")");
  await pX.screenshot({ path: out + "/batch45-tent-" + tag + ".png" });
  check(eX.length === 0, "batch 45 (" + tag + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 46 (chunks 184-187): the dashboard's lock words, the map's Next line, the leader's star, a done visit
for (const [w, h] of [[393, 660], [360, 640], [852, 393]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  await pX.click("#btn-new"); await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  if (await pX.isVisible("#handoff")) await pX.click("#handoff .key-amber");
  await pX.waitForTimeout(1900);
  const tag = w + "x" + h;
  // UT has two trails: claim the first for the other driver, run "done" this visit, both lockers on, the other driver leads
  await pX.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g), o = g.players.find((q) => q !== p), ts = m.D.states.UT.trails;
    p.at = "UT"; p.mustClear = false; p.doneHere = "UT"; p.tc = "4L"; p.front = true; p.rear = true; g.claimed[ts[0]] = o.id; o.score = 9; o.name = "Computer 1"; m.refresh(); });
  await pX.waitForTimeout(500);
  // 185: the Next line wraps instead of being cut
  const nl = await pX.evaluate(() => { const b = document.querySelector("#map-hint .next-pill"); if (!b) return null; const r = b.getBoundingClientRect(), m = document.querySelector("#map-wrap").getBoundingClientRect(); return { text: b.textContent, cut: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1, inMap: r.left >= m.left && r.right <= m.right && r.bottom <= m.bottom, h: Math.round(r.height) }; });
  check(nl && /Both lockers on/.test(nl.text) && !nl.cut && nl.inMap, tag + ": the map's Next line shows in full (" + JSON.stringify(nl) + ")");
  // 186: the leader's star sits clear of the name
  const star = await pX.evaluate(() => { const s = document.querySelector(".score.lead .sc-lead"), n = s && s.closest(".score").querySelector(".sc-name"); if (!s || !n) return null; const a = s.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { gap: Math.round(a.left - Math.min(b.right, n.getBoundingClientRect().right)) }; });
  check(star && star.gap >= 0, tag + ": the leader's star sits clear of the name (" + JSON.stringify(star) + ")");
  // 186: claimed-trail dots sit beside the pin, not on the state's name
  const dots = await pX.evaluate(() => { const pin = document.querySelector('.pin[data-k="UT"]'), lab = [...document.querySelectorAll(".st-label")].find((t) => t.textContent === "UT"); const ds = [...pin.querySelectorAll("circle:not(.o)")].map((c) => c.getBoundingClientRect()); const l = lab && lab.getBoundingClientRect();
    return { n: ds.length, lab: !!l, clear: !!l && ds.every((d) => d.bottom <= l.top + 1 || d.top >= l.bottom - 1 || d.right <= l.left + 1 || d.left >= l.right - 1) }; });
  check(dots.n === 1 && dots.clear, tag + ": a claimed trail's dot sits clear of the state's name (" + JSON.stringify(dots) + ")");
  // 187: after a run here this visit, the other trail shows the visit line and no odds
  if (await pX.isVisible('.dock-tab[data-tab="here"]')) { await pX.click('.dock-tab[data-tab="here"]'); await pX.waitForTimeout(400); }
  const tr = await pX.evaluate(() => { const li = [...document.querySelectorAll("#side .trail-list > li.trail")].find((l) => !l.classList.contains("is-claimed")); return li ? [...li.querySelectorAll("p")].map((p) => p.textContent) : null; });
  check(tr && tr.some((t) => /One trail per visit/.test(t)) && !tr.some((t) => /Your setup now|No better setup/.test(t)), tag + ": a trail you can't run this visit drops its odds (" + JSON.stringify(tr) + ")");
  await pX.screenshot({ path: out + "/batch46-here-" + tag + ".png" });
  // 184: the diff locks' state words don't run together
  if (await pX.isVisible('.dock-tab[data-tab="rig"]')) { await pX.click('.dock-tab[data-tab="rig"]'); await pX.waitForTimeout(500); }
  const lk = await pX.evaluate(() => { const st = [...document.querySelectorAll("#side .sw .sw-state")].map((t) => t.getBoundingClientRect()); return { words: [...document.querySelectorAll("#side .sw .sw-state")].map((t) => t.textContent), gaps: st.slice(1).map((r, i) => Math.round((r.left - st[i].right) * 10) / 10) }; });
  check(lk.words.slice(0, 2).join() === "LOCKED,LOCKED" && lk.gaps.every((x) => x >= 2), tag + ": the diff locks' words have space between them (" + JSON.stringify(lk) + ")");
  await pX.screenshot({ path: out + "/batch46-rig-" + tag + ".png" });
  check(eX.length === 0, "batch 46 (" + tag + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 47 (chunks 188-191): the trail guide as a route planner, tap to see a trail, readable game codes, badge ids
for (const [w, h] of [[393, 660], [360, 640], [852, 393]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  await pX.click("#btn-new"); await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  if (await pX.isVisible("#handoff")) await pX.click("#handoff .key-amber");
  await pX.waitForTimeout(1900);
  const tag = w + "x" + h;
  await pX.evaluate(() => { const m = window.__msg, g = m.g; g.claimed.t1 = 1; g.claimed.t9 = 0; m.refresh(); });
  await pX.click("#btn-menu"); await pX.waitForTimeout(350);
  await pX.locator("#sheet button", { hasText: /Trail guide/i }).first().click(); await pX.waitForTimeout(450);
  // 188: your state's trails first, the open ones nearest first with their distance, claimed ones last
  const gd = await pX.evaluate(() => { const hs = [...document.querySelectorAll("#sheet .shelf-h")].map((x) => x.textContent);
    const aw = [...document.querySelectorAll("#sheet .bcard-key .bcard-away")].map((x) => x.textContent === "here" ? 0 : parseInt(x.textContent, 10));
    return { hs, first: aw[0], sorted: aw.every((v, i) => i === 0 || v >= aw[i - 1]), n: aw.length }; });
  check(/Here in New Hampshire/.test(gd.hs[0]) && /Open · nearest first · 38/.test(gd.hs[1]) && /Claimed · 2/.test(gd.hs[2]) && gd.first === 0 && gd.sorted && gd.n === 38, tag + ": the trail guide lists your state's trails, then the open ones nearest first, claimed last (" + JSON.stringify(gd) + ")");
  // 191: a badge already drawn elsewhere (the Here card's medallion) still draws in the guide: no shared ids
  const dup = await pX.evaluate(() => { const ids = [...document.querySelectorAll("svg.badge-svg [id]")].map((x) => x.id); return ids.length - new Set(ids).size; });
  check(dup === 0, tag + ": every badge drawing has its own ids (" + dup + " repeated)");
  await pX.screenshot({ path: out + "/batch47-guide-" + tag + ".png" });
  // 189: tapping an open trail closes the guide and shows its state on the map
  const k = pX.locator("#sheet .bcard-key").nth(2); const lbl = await k.getAttribute("aria-label");
  const st = await pX.evaluate((l) => { const m = window.__msg; const t = m.D.trails.find((x) => l.startsWith(x.name + ",")); return t && t.state; }, lbl);
  await k.click(); await pX.waitForTimeout(300);
  const pinged = await pX.evaluate((s) => !!document.querySelector('[data-st="' + s + '"].ping'), st);
  check(await pX.isHidden("#sheet") && pinged && / away\. Show on map\.$/.test(lbl), tag + ": tapping a trail shows its state on the map (" + lbl + ", " + st + ")");
  // 190: the game code reads as dark ink on paper
  await pX.click("#btn-menu"); await pX.waitForTimeout(350);
  await pX.locator("#sheet button", { hasText: /Game code/i }).first().click(); await pX.waitForTimeout(350);
  const cr = await pX.evaluate(() => { const b = document.querySelector("#sheet .code-box"), cs = getComputedStyle(b); const L = (c) => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => { x = +x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const a = L(cs.color), bg = L(cs.backgroundColor); return Math.round((Math.max(a, bg) + 0.05) / (Math.min(a, bg) + 0.05) * 10) / 10; });
  check(cr >= 7, tag + ": the game code's text has strong contrast (" + cr + ":1)");
  await pX.screenshot({ path: out + "/batch47-code-" + tag + ".png" });
  check(eX.length === 0, "batch 47 (" + tag + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 48 (chunks 192-194): computers count from 1, the finish screen's badges name their trails, one overlay at a time
for (const [w, h] of [[393, 660], [852, 393]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  const tag = w + "x" + h;
  await pX.click("#btn-new"); await pX.waitForTimeout(200);
  // 192: a computer in seat 1 is "Computer 1", the one after it "Computer 2" (seat 1's computer was "Computer 0")
  await pX.locator(".seat").nth(0).locator(".seat-kind .chip").nth(1).click(); await pX.waitForTimeout(150);
  const names = await pX.evaluate(() => [...document.querySelectorAll(".seat input[type=text]")].map((x) => x.value));
  check(names.join("|") === "Computer 1|Computer 2", tag + ": computers count from 1 in seat order (" + names.join(", ") + ")");
  await pX.locator(".seat").nth(0).locator(".seat-kind .chip").nth(0).click(); await pX.waitForTimeout(150);
  const back = await pX.evaluate(() => [...document.querySelectorAll(".seat input[type=text]")].map((x) => x.value));
  check(back.join("|") === "Driver 1|Computer 1", tag + ": back to a person, the computer is Computer 1 again (" + back.join(", ") + ")");
  await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  if (await pX.isVisible("#handoff")) await pX.click("#handoff .key-amber");
  await pX.waitForTimeout(1900);
  // 194: the claim screen clears a turn callout and a stage stamp still showing; a new stamp replaces the old one
  const ov = await pX.evaluate(() => { const m = window.__msg, g = m.g, p = g.players[1];
    m.callout(p); const before = document.querySelectorAll(".callout").length;
    m.ceremony({ player: 1, trail: "t1", points: 5 });
    const r = { before, callouts: document.querySelectorAll(".callout").length, cer: document.querySelectorAll(".ceremony").length };
    document.querySelectorAll(".ceremony").forEach((n) => n.remove()); return r; });
  check(ov.before === 1 && ov.callouts === 0 && ov.cer === 1, tag + ": the claim screen stands alone (" + JSON.stringify(ov) + ")");
  // 193: the finish screen's badges are keys that name their trails
  await pX.evaluate(() => { const m = window.__msg, g = m.g; g.players[0].badges = ["t1", "t2", "t3", "t4", "t5", "t6"]; g.players[0].score = 31; g.players[1].badges = ["t9"]; g.phase = "over"; g.winner = 0; m.winScreen(); });
  await pX.waitForTimeout(1200);
  const bk = pX.locator("#sheet .fp-badge").nth(1);
  const lbl = await bk.getAttribute("aria-label");
  const hid = await pX.locator("#sheet .fp-pick").first().isHidden();
  await bk.click(); await pX.waitForTimeout(150);
  const pk = await pX.evaluate(() => { const c = document.querySelector("#sheet .fp-pick"), b = document.querySelectorAll("#sheet .fp-badge")[1], r = b.getBoundingClientRect();
    return { text: c.hidden ? "" : c.textContent, pressed: b.getAttribute("aria-pressed"), w: Math.round(r.width), h: Math.round(r.height), n: document.querySelectorAll("#sheet .fp-badge").length }; });
  const t2 = await pX.evaluate(() => { const t = window.__msg.D.trails.find((x) => x.id === "t2"); return t.name; });
  check(hid && pk.n === 7 && pk.pressed === "true" && pk.text.startsWith(t2 + " · ") && / pts$/.test(pk.text) && lbl.startsWith(t2 + ", ") && / points$/.test(lbl) && pk.w >= 44 && pk.h >= 44, tag + ": a finish badge names its trail when tapped (" + lbl + " / " + JSON.stringify(pk) + ")");
  await pX.screenshot({ path: out + "/batch48-finish-" + tag + ".png" });
  await bk.click(); await pX.waitForTimeout(100);
  check(await pX.locator("#sheet .fp-pick").first().isHidden(), tag + ": a second tap puts the name away");
  check(eX.length === 0, "batch 48 (" + tag + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
// Batch 49 (chunks 195-196): a hopeless obstacle attempt asks first; the advice counts Repair
for (const [w, h] of [[393, 660], [852, 393]]) {
  const cX = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await cX.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const pX = await cX.newPage(); const eX = []; pX.on("pageerror", (e) => eX.push(String(e)));
  await pX.goto(url);
  const tag = w + "x" + h, phone = w < 500;
  await pX.click("#btn-new"); await pX.click("#btn-start");
  for (let i = 0; i < 2; i++) { if (await pX.evaluate(() => window.__msg.g.phase !== "setup")) break; await pX.click('[data-st="NH"]', { force: true }); await pX.click("#sheet .key-amber"); }
  if (await pX.isVisible("#handoff")) await pX.click("#handoff .key-amber");
  await pX.waitForTimeout(1900);
  // into Vermont's obstacle, made Sand 45 (0% in 2H)
  await pX.evaluate(() => { const m = window.__msg, g = m.g; g.obstacles.VT.target = 45; g.obstacles.VT.terrain = "S"; const p = m.E.current(g); p.mustClear = false; m.act({ type: "move", to: "VT" }); });
  await pX.waitForTimeout(900);
  const openHere = async () => { if (phone && !(await pX.locator("#side.open .here-card").count())) { await pX.click('.dock-tab[data-tab="here"]'); await pX.waitForTimeout(450); } };
  await openHere();
  const line = await pX.locator(".here-card .obs-line").textContent();
  check(/getting stuck costs damage and ends your turn/.test(line) && /Red: beat it for a gear card\./.test(line), tag + ": the obstacle line says what getting stuck costs and that it's red (" + line + ")");
  // 195: Attempt at 0% asks first
  await pX.waitForTimeout(200);
  await pX.locator(".here-card .obs-go").click();
  await pX.waitForTimeout(400);
  const ask = await pX.evaluate(() => { const s = document.querySelector("#sheet"); if (!s || s.hidden) return null; const ks = [...s.querySelectorAll(".hope-keys .key")]; const lit = s.querySelector(".hope-keys .key-amber"); const r = lit && lit.getBoundingClientRect();
    return { h: s.querySelector("h2, .sheet-title, h3") ? s.querySelector("h2, .sheet-title, h3").textContent : "", why: (s.querySelector(".hope-why") || {}).textContent, keys: ks.map((k) => k.textContent), att: !!window.__msg.g.attempt, inView: !!r && r.bottom <= innerHeight && r.top >= 0 }; });
  check(ask && /Attempt Vermont's obstacle at 0%\?/.test(ask.h) && /getting stuck costs damage and ends your turn/.test(ask.why) && ask.keys.includes("Attempt anyway") && !ask.att && ask.inView, tag + ": a 0% obstacle attempt asks first (" + JSON.stringify(ask) + ")");
  await pX.screenshot({ path: out + "/batch49-ask-" + tag + ".png" });
  await pX.locator("#sheet .hope-keys .key", { hasText: "Attempt anyway" }).click(); await pX.waitForTimeout(300);
  check(await pX.evaluate(() => !!window.__msg.g.attempt && window.__msg.g.attempt.kind === "obstacle"), tag + ": Attempt anyway starts the attempt");
  // 196: a set-up but damaged rig: the advice names a repair, rings the Repair key, and the dashboard offers it
  await pX.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); g.attempt = null; g.t.obstacleFailed = false; g.t.used = 0; p.tc = "4H"; p.front = true; p.rear = true; p.tire = "L"; p.mode = "auto"; p.damage = 8; g.obstacles.VT.target = 40; m.refresh(); });
  await pX.waitForTimeout(300);
  await openHere();
  await pX.waitForTimeout(400);
  const adv = await pX.evaluate(() => { const c = document.querySelector(".here-card"); const a = c.querySelector(".advise"); return { text: a ? a.textContent : "", ringed: !!c.querySelector(".here-repair.advised") }; });
  check(/repair/i.test(adv.text) && adv.ringed, tag + ": the advice names a repair and rings the Repair key (" + JSON.stringify(adv) + ")");
  await pX.screenshot({ path: out + "/batch49-advice-" + tag + ".png" });
  await pX.locator(".here-card .advise-go").click(); await pX.waitForTimeout(600);
  const fk = pX.locator(".dash-goalnote .gn-fix");
  check(await fk.isVisible(), tag + ": the dashboard's advice line has a Repair key (" + (await pX.locator(".dash-goalnote").textContent()) + ")");
  await pX.screenshot({ path: out + "/batch49-dash-" + tag + ".png" });
  await fk.click(); await pX.waitForTimeout(400);
  const after = await pX.evaluate(() => ({ d: window.__msg.E.current(window.__msg.g).damage, fix: !!document.querySelector(".dash-goalnote .gn-fix") }));
  check(after.d === 4 && !after.fix, tag + ": the Repair key repairs and goes (" + JSON.stringify(after) + ")");
  check(eX.length === 0, "batch 49 (" + tag + "): no page errors" + (eX.length ? ": " + eX.join(" | ") : ""));
  await cX.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
