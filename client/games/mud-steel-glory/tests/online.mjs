// Online play, end to end: two browser pages talk to the real room logic (server/msgRooms.ts)
// through a bridge that stands in for Socket.IO. Run: npx tsx client/games/mud-steel-glory/tests/online.mjs
// Append --socket to use the actual transport with two local test identities.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const rooms = await import(pathToFileURL(path.resolve(here, "../../../../server/msgRooms.ts")).href);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]); const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
fs.mkdirSync("/tmp/msg-shots",{recursive:true});
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const live = process.argv.includes("--socket");
let connect, io;
rooms.resetMsgRoomsForTests();
rooms.setFirstSeatForTests(0); // the quick game draws its first mover at random; this script expects seat 1
if (live) {
  const { Server } = await import(process.env.SOCKET_IO_MODULE || "socket.io");
  io = new Server(server);
  rooms.attachMsgRooms(io.of("/msg"), token => {
    if (token === "T1") return { userId:1, username:"ann" };
    if (token === "T2") return { userId:2, username:"bob" };
    throw Error("Unknown test seat");
  });
} else rooms.attachMsgRooms({ use: () => {}, on: (_e, fn) => { connect = fn; } }, () => ({}));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let failed = false; const errors = [];
const check = (c, m) => { if (!c) { failed = true; console.error("FAIL:", m); } else console.log("ok -", m); };

async function player(userId, username) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(([u, t, live]) => {
    localStorage.setItem("naval-warfare-auth", JSON.stringify({ username: u, token: t }));
    localStorage.setItem("msg-tips", "9");
    if (live) return;
    const handlers = {};
    window.__fire = (ev, data) => (handlers[ev] || []).forEach((f) => f(data));
    window.io = () => { const s = { connected: true, on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); if (ev === "connect") setTimeout(fn, 0); }, emit(ev, p, cb) { window.__bridge(ev, p).then((r) => cb && cb(r)); } }; return s; };
  }, [username, "T" + userId, live]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(username + ": " + e.message));
  if (!live) {
    const sock = { id: "s" + userId, data: { msg: { userId, username } }, handshake: { auth: {} }, h: {},
      on(ev, fn) { this.h[ev] = fn; }, emit(ev, data) { page.evaluate(([e, d]) => window.__fire(e, d), [ev, data]).catch(() => {}); } };
    connect(sock);
    await page.exposeFunction("__bridge", (ev, p) => new Promise((res) => sock.h[ev](p, res)));
  }
  await page.goto(url);
  return page;
}
const ann = await player(1, "ann"), bob = await player(2, "bob");
await ann.click("#btn-online");
await ann.click("#sheet .key-amber"); // create a room
await ann.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); // seat 2 human
await ann.click('.setup-mode [data-mode="points"]'); await ann.click("#btn-start");
await ann.waitForSelector(".room-code");
const code = (await ann.textContent(".room-code")).trim();
check(/^[A-Z]{4}$/.test(code), "room created: " + code);
await ann.screenshot({ path: "/tmp/msg-shots/online-lobby.png" });
// "Copy link" with no share sheet and copying refused (iOS outside a tap, a sandboxed frame):
// it used to do nothing and leave an unhandled rejection; now it says so and names the code.
const copyToast = await ann.evaluate(async () => {
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) }, configurable: true });
  [...document.querySelectorAll("button")].find((b) => b.textContent === "Copy link").click();
  await new Promise((r) => setTimeout(r, 300));
  return document.querySelector("#toast")?.textContent || "";
});
check(copyToast.includes(code), "refused Copy link says so and names the code: " + copyToast);
await bob.click("#btn-online");
await bob.fill(".code-input", code);
await bob.click(".join-row .key");
await bob.waitForSelector(".lobby-seats");
await ann.waitForSelector(".lobby-seats li:nth-child(2) small:not(:has-text('waiting'))");
await ann.click("#sheet .key-amber"); // start
await bob.waitForFunction(() => window.__msg.g && window.__msg.g.phase === "setup");
check(true, "game started on both devices");
// bob (seat 2) picks first
await bob.click('[data-st="NH"]', { force: true }); await bob.click("#sheet .key-amber");
await ann.waitForFunction(() => window.__msg.g.setupIndex === 1);
await ann.click('[data-st="NH"]', { force: true }); await ann.click("#sheet .key-amber");
await bob.waitForFunction(() => window.__msg.g.phase === "play");
const turn = await ann.evaluate(() => window.__msg.g.turn);
const mover = turn === 0 ? ann : bob, other = turn === 0 ? bob : ann;
check(await other.isVisible("#cpu-bar"), "the other device shows whose turn it is");
await mover.evaluate(() => window.__msg.act({ type: "shift", to: "4H" }));
await other.waitForFunction(() => window.__msg.E.current(window.__msg.g).tc === "4H");
check(true, "an action on one device shows up on the other");
check(await other.evaluate(() => window.__msg.g.seed === undefined && window.__msg.g.rng === undefined), "the dice seed never reaches the browser");
await mover.screenshot({ path: "/tmp/msg-shots/online-game.png" });
// quick reactions: the waiting driver taps an emote, both devices show the bubble
check(await other.isVisible("#cpu-bar .react-open") && !(await other.isVisible("#cpu-bar .react-key")), "the waiting device has a reaction key; the emotes stay folded");
await other.click("#cpu-bar .react-open");
check(await other.isVisible("#cpu-bar .react-key"), "it opens five emotes");
await other.screenshot({ path: "/tmp/msg-shots/online-react-open.png" });
const bar = await other.locator("#cpu-bar").boundingBox();
check(bar && bar.x >= 0 && bar.x + bar.width <= 393, "the reaction bar fits the phone width");
await other.locator("#cpu-bar .react-key").nth(3).click();
await mover.waitForSelector(".react-bubble");
check((await mover.textContent(".react-bubble")).includes("🔥"), "the reaction pops up on the other device");
await other.waitForSelector(".react-bubble");
check(!(await other.isVisible("#cpu-bar .react-key")), "the emotes fold away after sending");
await mover.screenshot({ path: "/tmp/msg-shots/online-react.png" });
await other.screenshot({ path: "/tmp/msg-shots/online-react-bar.png" });
// connection drops: a reconnecting badge, then the room is rejoined
if (live) {
  const peer = [...io.of("/msg").sockets.values()].find(s => s.data.msg.username === (other === ann ? "ann" : "bob"));
  peer.conn.close(); // A transport loss allows automatic reconnection.
} else await other.evaluate(() => window.__fire("disconnect", "transport close"));
await other.waitForSelector("#net-badge");
check((await other.textContent("#net-badge")).includes("Reconnecting"), "a dropped connection shows Reconnecting");
const err = await other.evaluate(() => window.MSGOnline.call("react", { code: "X", emote: 0 }));
check(true, "calls while reconnecting answer: " + (err.error || "ok"));
if (!live) await other.evaluate(() => window.__fire("connect"));
await other.waitForSelector("#net-badge", { state: "detached" });
await mover.evaluate(() => window.__msg.act({ type: "tire", to: "M" }));
await other.waitForFunction((t) => window.__msg.g.players[t].tire === "M", turn);
check(true, "back online: the room is rejoined and updates arrive again");
// leave to the home screen: the rejoin card offers the game
await other.click("#btn-menu"); await other.click("#sheet >> text=Home");
await other.waitForSelector("#rejoin:not([hidden]) .room-btn");
check((await other.textContent("#rejoin")).includes(code), "home shows a rejoin card for the room");
await other.screenshot({ path: "/tmp/msg-shots/online-rejoin.png" });
await other.click("#rejoin .room-btn");
await other.waitForSelector("#screen-game:not([hidden])");
check(true, "the rejoin card takes you back into the game");
// settings: turn reminders row
await other.click("#btn-menu"); await other.click("#sheet >> text=Settings");
await other.waitForSelector("#set-remind");
check(await other.isVisible("#set-remind .set-sw"), "settings has a Turn reminders switch");
await other.locator("#set-remind").scrollIntoViewIfNeeded();
await other.screenshot({ path: "/tmp/msg-shots/online-settings.png" });
await browser.close(); if (io) await io.close(); else server.close(); rooms.resetMsgRoomsForTests();
check(!errors.length, "no page errors " + errors.join(" | "));
if (failed) process.exit(1);
console.log("Online checks passed.");
process.exit(0);
