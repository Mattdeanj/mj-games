// Online sign-in over a real Socket.IO connection (server/msgRooms.ts): a dropped connection comes back with
// the sign-in stored now (not the one it started with), and a sign-in refused on reconnection is said plainly
// instead of "Reconnecting to the server…" forever. Run: npx tsx client/games/mud-steel-glory/tests/online-signin.mjs
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const NW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const root = NW + "/client";
const rooms = await import(pathToFileURL(NW + "/server/msgRooms.ts").href);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { Server } = await import(pathToFileURL(NW + "/node_modules/socket.io/dist/index.js").href);
const io = new Server(server);
let valid = new Set(["T1"]);
rooms.resetMsgRoomsForTests();
rooms.attachMsgRooms(io.of("/msg"), (t) => { if (valid.has(t)) return { userId: 1, username: "ann" }; throw Error("Unauthorized"); });
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); if (!localStorage.getItem("naval-warfare-auth")) localStorage.setItem("naval-warfare-auth", JSON.stringify({ username: "ann", token: "T1" })); });
const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url); await page.waitForTimeout(500);
const r = await page.evaluate(() => window.MSGOnline.connect(() => {}, (m) => { window.__lastErr = m; }).then(() => window.MSGOnline.call("create", { seats: [{ kind: "human" }, { kind: "boss" }] })));
if (!r.ok) throw Error("no room: " + JSON.stringify(r));
await page.evaluate(() => window.MSGOnline.on("status", (s) => { window.__status = s; const b = document.getElementById("net-badge") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "net-badge" })); if (s === "reconnecting") b.textContent = "Reconnecting to the server…"; }));
let bad = 0; const check = (c, m) => { console.log((c ? "ok - " : "FAIL: ") + m); if (!c) bad++; };
// 1. signed in again elsewhere (new token): a dropped socket comes back with the new token
valid = new Set(["T9"]);
await page.evaluate(() => localStorage.setItem("naval-warfare-auth", JSON.stringify({ username: "ann", token: "T9" })));
[...io.of("/msg").sockets.values()][0].conn.close();
await page.waitForTimeout(4000);
check(await page.evaluate(() => window.MSGOnline.connected()), "after signing in again, a dropped connection comes back with the new sign-in");
// 2. the sign-in runs out while the connection is down
valid = new Set();
[...io.of("/msg").sockets.values()][0].conn.close();
await page.waitForTimeout(4000);
const badge = await page.evaluate(() => document.getElementById("net-badge")?.textContent || "");
const last = await page.evaluate(() => window.__lastErr || "");
check(/sign-in expired/i.test(last), "a refused sign-in on reconnection says so");
check(!/Reconnecting/.test(badge), "the badge no longer says Reconnecting");
// 3. sign in again: connect() starts afresh
valid = new Set(["T9"]);
const again = await page.evaluate(() => window.MSGOnline.connect(() => {}, () => {}).then(() => "ok", (e) => e.message));
check(again === "ok" && await page.evaluate(() => window.MSGOnline.connected()), "connecting again after signing in works: " + again);
check(!(await page.evaluate(() => document.getElementById("net-badge"))), "the sign-in badge goes once connected again");
check(!errors.length, "no page errors " + errors.join(" | "));
await browser.close(); await io.close(); rooms.resetMsgRoomsForTests();
if (!bad) console.log("Online sign-in checks passed.");
process.exit(bad ? 1 : 0);
