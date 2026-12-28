// Getting friends in and seeing how they are doing (js/friends.js): node tests/friends.mjs [trail] [shots dir]      ("Friends check passed.")
// The room server is asleep at first: the sheet says so and then that it is ready. The host's QR code; someone new opens its link, types a
// name and is in the room; the bars on both sides, a friend who stalls; how loud a friend is, on a direct link and on sound the server carries,
// and remembered. Runs the real room code (server/rigRooms.ts); needs the repo's `npm ci`. PART=join or PART=split runs one half.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
import { qr } from "../js/qr.js";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [trail = "t17", shots = ""] = process.argv.slice(2), PART = process.env.PART || "";
let asleep = true, knocks = 0;
const web = await serve(), hs = http.createServer((q, r) => { if (q.url.startsWith("/socket.io")) return; if (asleep) { knocks++; return q.socket.destroy(); } r.writeHead(200, { "access-control-allow-origin": "*" }); r.end("ok"); }), io = new Server(hs, { maxHttpBufferSize: 16 * 1024 });
attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r)); const server = "http://127.0.0.1:" + hs.address().port;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
const PHONE = { viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 };
async function open(who, q, o = {}) {
  const ctx = await b.newContext(o.ctx || { viewport: { width: 640, height: 360 } }), page = await ctx.newPage();
  page.on("pageerror", e => check(false, who + ": page error " + e.message)); page.on("console", m => { if (m.type() === "error" && !/404|WebSocket|ERR_|CORS/.test(m.text())) check(false, who + ": console " + m.text().slice(0, 200)); });
  await page.addInitScript(([name, alone]) => {
    if (window.parent !== window) return;
    if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig: "jeep-wrangler-jl", gear: [], gearMine: 1, last: "t17", split: { layout: "side", quality: "low" }, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } }));
    if (alone) { const P = RTCPeerConnection.prototype, sld = P.setRemoteDescription; P.addIceCandidate = async () => {}; P.setRemoteDescription = function (d) { return sld.call(this, { type: d.type, sdp: d.sdp.replace(/a=candidate.*\r\n/g, "") }); }; Object.defineProperty(P, "onicecandidate", { set() {}, get() { return null; } }); }
    if (name === "Duo") { const pad = index => ({ id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }); const pads = window.__pads = [pad(0), pad(1), null, null]; navigator.getGamepads = () => pads; }
  }, [who === "new" ? "" : who, !!o.alone]);
  await page.goto(/^http/.test(q) ? q + "&hook=1&post=0" : web.url + (q || "?") + "&hook=1&post=0&server=" + encodeURIComponent(server)); return page;
}
const wait = (f, fn, arg, ms = 20000) => f.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const up = async (page, f = page) => { await f.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 240000 }); await f.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 30 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; }); };
const line = (f, name) => f.evaluate(n => { const r = [...document.querySelectorAll(".friend")].find(x => x.querySelector("b").textContent.startsWith(n)); return r ? { level: r.querySelector(".friend-link").dataset.level, text: r.querySelector(".friend-link").textContent, loud: r.querySelector(".friend-loud").hidden ? "" : r.querySelector(".friend-loud").children[2].textContent } : null; }, name);
const fits = f => f.evaluate(() => { const b = document.querySelector(".sheet-box"), r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth && r.left >= 0 && r.right <= innerWidth; });
const shot = async (f, n) => { if (shots) { await f.waitForTimeout(400); await f.screenshot({ path: shots + "/friends-" + n + ".png" }); } };
const heard = (f, name) => f.evaluate(n => { const p = [...window.__rh.voice.peers.values()].find(x => x.name === n); return p ? { direct: p.direct, vol: p.vol, el: p.el ? p.el.volume : null, muted: p.el ? p.el.muted : null, gain: p.out ? p.out.gain.value : null, round: !!p.src } : null; }, name);
try {
  // ---- a sleeping server
  const A = await open("Ann", "", { ctx: PHONE }); await A.waitForSelector("#menu .tile"); check(await wait(A, () => true) && knocks > 0, "the server is woken as the game opens, for someone who has a name");
  await A.locator(".tile", { hasText: "Drive with friends" }).tap(); check(await wait(A, () => /Waking the game server/.test(document.querySelector(".server-line").textContent), null, 5000), "the sheet says it is waking"); await shot(A, "waking");
  asleep = false; check(await wait(A, () => /ready/.test(document.querySelector(".server-line").textContent), null, 8000), "and then that it is ready"); check(await fits(A), "the sheet fits the phone");
  const N = await open("new", ""); await N.waitForSelector("#menu .tile"); await N.close();
  // ---- the host's QR code
  await A.locator("select[aria-label='Trail to host']").selectOption(trail); await A.locator("#sheet button", { hasText: /^Host$/ }).tap(); await up(A); check(await wait(A, () => document.querySelector(".invite .qr") && !document.querySelector(".invite").hidden), "hosting ends at the QR code"); const code = await A.evaluate(() => window.__rh.net.code);
  const link = web.url + "?room=" + code + "&server=" + encodeURIComponent(server), dark = qr(link).reduce((n, r) => n + r.reduce((a, x) => a + x, 0), 0), drawn = await A.evaluate(() => [...document.querySelector(".qr path").getAttribute("d").matchAll(/h(\d+)v/g)].reduce((n, m) => n + +m[1], 0)); check(dark === drawn, "which holds the link into this room", link);
  check(await A.evaluate(() => window.__rh.game.paused && /Waiting for a friend/.test(document.querySelector("#sheet").textContent)) && await fits(A), "the rig waits, and it fits the phone"); await shot(A, "invite");
  if (PART !== "split") {
  // ---- someone new scans it
  const B = await open("new", link); await B.waitForSelector("#sheet .net-in"); check(await B.evaluate(c => document.querySelector("#sheet h2").textContent === "Join room " + c && !document.querySelector("#sheet .net-code"), code), "someone new is asked only for a name"); await shot(B, "new");
  await B.fill("#sheet .net-in", "Bo"); await B.keyboard.press("Enter"); await up(B); check(await B.evaluate(c => window.__rh.net.code === c, code), "and is in the room");
  check(await wait(A, () => [...document.querySelectorAll(".friend b")].some(x => x.textContent === "Bo")), "the host's sheet shows them"); check(await wait(A, () => [...document.querySelectorAll(".friend-link")].every(x => /ms/.test(x.textContent)), null, 25000), "with a connection for each", [await line(A, "Ann"), await line(A, "Bo")]);
  // ---- voice, and how loud
  await A.locator("#sheet [data-set=voice] button", { hasText: "On" }).tap(); await B.keyboard.press("j"); check(await wait(A, () => [...window.__rh.voice.peers.values()].some(p => p.direct)), "both have voice on, linked directly");
  check(await wait(A, () => !document.querySelectorAll(".friend")[1].querySelector(".friend-loud").hidden), "the friend's line has a volume", await line(A, "Bo")); await shot(A, "volume"); check(await fits(A), "and still fits");
  await A.locator(".friend .key", { hasText: "−" }).last().tap(); let h = await heard(A, "Bo"); check(h.vol === 0.75 && Math.abs(h.el - 0.75) < 0.01 && !h.muted, "turned down, the friend is quieter", h);
  for (let i = 0; i < 3; i++) await A.locator(".friend .key", { hasText: "+" }).last().tap(); h = await heard(A, "Bo"); check(h.vol === 1.5 && h.round && h.gain === 1.5 && h.muted, "turned up past 100%, the sound goes through a gain", h);
  check(await A.evaluate(async () => { const p = [...window.__rh.voice.peers.values()][0], c = window.__rh.voice.ctx, an = c.createAnalyser(); p.out.connect(an); const x = new Float32Array(an.fftSize); for (let i = 0; i < 100; i++) { an.getFloatTimeDomainData(x); if (x.some(v => Math.abs(v) > 0.01)) return true; await new Promise(r => setTimeout(r, 50)); } return false; }), "and it is heard there");
  check(await A.evaluate(() => { const V = window.__rh.voice, p = [...V.peers.values()][0], d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "volume"); Object.defineProperty(p.el, "volume", { get: () => 1, set() {}, configurable: true }); V.setVolume(p.id, 0.5); const ok = p.el.muted && p.out.gain.value === 0.5; V.setVolume(p.id, 0); const off = p.el.muted && !p.src; delete p.el.volume; V.setVolume(p.id, 1.5); return ok && off && !!d; }), "on a phone whose volume a page cannot set, down goes through the gain too, and 0 is silent");
  check(await A.evaluate(() => JSON.parse(localStorage.getItem("rig-hero-v1")).vol.Bo === 1.5), "it is remembered by name"); await B.evaluate(() => window.__rh.net.sock.io.engine.close()); check(await wait(A, () => { const p = [...window.__rh.voice.peers.values()][0]; return p && p.direct && p.vol === 1.5 && p.src; }, null, 40000), "and is there again after they drop out and come back");
  // ---- carried by the server
  const C = await open("Cy", link, { alone: true }); await up(C); await C.evaluate(() => window.__rh.setVoice(true)); check(await wait(A, () => [...window.__rh.voice.peers.values()].some(p => p.name === "Cy" && p.out), null, 30000), "a friend whose sound the server carries has a volume too"); await A.evaluate(() => { const V = window.__rh.voice; V.setVolume([...V.peers.values()].find(p => p.name === "Cy").id, 0.25); }); h = await heard(A, "Cy"); check(h.gain === 0.25 && !h.direct, "that works", h);
  // ---- a friend whose connection stalls
  await A.locator("#sheet button", { hasText: /^Drive$/ }).tap(); check(await A.evaluate(() => !window.__rh.game.paused && document.querySelector("#sheet").hidden), "Drive goes back to the trail"); check(await wait(A, () => [...window.__rh.game.remotes.values()].every(r => r && r.bars > 1), null, 15000), "the bars are on their name plates", await A.evaluate(() => [...window.__rh.game.remotes.values()].map(r => [r.name, r.bars])));
  await C.evaluate(() => { const n = window.__rh.net, s = n.state.bind(n); let t = 0; n.state = a => { const now = performance.now(); if (now - t > 1100) { t = now; s(a); } }; }); check(await wait(A, () => /Cy is lagging/.test(document.querySelector(".t-room").textContent), null, 15000), "a friend who lags is named in the room line", await A.evaluate(() => document.querySelector(".t-room").textContent)); if (shots) { await A.evaluate(() => { delete window.__rh.game.render; }); await A.waitForTimeout(2500); await shot(A, "lag"); }
  await A.locator(".t-room").tap(); check(await wait(A, () => document.querySelectorAll(".friend").length === 3), "the room line opens the sheet"); const cy = await line(A, "Cy"); check(cy.level === "1" && /Weak · uneven/.test(cy.text), "where their bars say so", cy); const bo = await line(A, "Bo"); check(+bo.level > 1, "and the others' do not", bo); await shot(A, "sheet");
  await A.evaluate(() => window.__rh.game.togglePause()); await A.evaluate(() => window.__rh.game.togglePause()); await A.locator("#sheet button", { hasText: "Friends and room code" }).tap(); await A.locator("#sheet button", { hasText: /^Back$/ }).tap(); check(await A.evaluate(() => document.querySelector("#sheet h2").textContent === "Paused" && window.__rh.game.paused), "from the pause menu, Back goes back there");
  await A.setViewportSize({ width: 760, height: 360 }); await A.evaluate(() => window.__rh.roomSheet()); check(await fits(A), "it fits a sideways phone"); await shot(A, "sideways");
  await B.close(); await C.close();
  }
  if (PART !== "join") {
  // ---- a split screen that hosts, and one friend: the code is in both halves' Garage
  const S = await open("Duo", "", { ctx: { viewport: { width: 1000, height: 560 } } }), press = async i => { for (const v of [1, 0]) { await S.evaluate(([i, v]) => { const x = window.__pads[i].buttons[0]; x.value = v; x.pressed = v > 0; }, [i, v]); await S.waitForTimeout(200); } }; await S.waitForSelector("#menu .tile");
  await S.evaluate(() => window.__rh.splitScreen()); await press(0); await press(1); check(!await S.locator(".server-line").count(), "split screen on its own says nothing of a server"); await S.locator("button", { hasText: /^Host a room$/ }).click(); check(await wait(S, () => /ready/.test(document.querySelector(".server-line").textContent), null, 8000), "hosting from it does");
  await S.evaluate(t => window.__rh.split.begin(t), trail); check(await wait(S, () => document.querySelectorAll(".split iframe").length === 2, null, 30000), "both halves open"); const half = n => S.frames().find(f => f.url().includes("seat=" + n)); await half(1).waitForSelector("text=Show QR code"); await half(1).locator("button", { hasText: "Show QR code" }).click(); await half(1).waitForTimeout(600); const two = await half(1).evaluate(() => ({ code: window.__rh.seat.room.code, shown: !!document.querySelector(".invite:not([hidden]) .qr"), names: [...document.querySelectorAll(".friend")].map(x => x.textContent) }));
  check(two.code && two.shown && two.names.length === 2 && two.names.every(x => /^Duo P/.test(x) && !/Offline/.test(x)) && await fits(half(1)), "a half's Garage shows the code and both drivers", two); await shot(S, "split"); await half(1).locator("#sheet button", { hasText: /^Done$/ }).click();
  for (const n of [1, 2]) await half(n).locator("button", { hasText: /^Ready$/ }).first().click(); for (const n of [1, 2]) await up(S, half(n)); const D = await open("Di", "?room=" + two.code); await up(D);
  await half(2).evaluate(() => window.__rh.roomSheet()); check(await wait(half(2), () => document.querySelectorAll(".friend").length === 3 && [...document.querySelectorAll(".friend")].some(x => /^Di/.test(x.textContent) && /ms/.test(x.textContent)) && [...document.querySelectorAll(".friend")].some(x => /On this screen/.test(x.textContent)), null, 25000), "driving, a half shows the friend's connection, and the other half as on this screen", await half(2).evaluate(() => [...document.querySelectorAll(".friend")].map(x => x.textContent)));
  }
} catch (e) { check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); io.close(); hs.close(); if (bad) { console.log(bad + " friends check(s) failed."); process.exit(1); } console.log("Friends check passed."); process.exit(0);
