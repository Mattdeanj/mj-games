// Voice chat in an online room (js/voice.js), with Chrome's made-up microphone, which beeps.
// node tests/voice.mjs [trail] [shots dir]      ("Voice chat check passed."; PART=friends and PART=split run the two halves of it apart, at the same time)
// Three friends: Ann and Bo reach each other directly; Cy's device can reach nobody, so the room server carries that sound. Off until
// asked for, mute, off, a refused microphone, a dropped connection, leaving. Then a split screen: one microphone for the two of them.
// Runs the real room code (server/rigRooms.ts); needs the repo's `npm ci`.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [trail = "t17", shots = ""] = process.argv.slice(2), PART = process.env.PART || "";
const web = await serve(), hs = http.createServer(), io = new Server(hs, { maxHttpBufferSize: 16 * 1024 }); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const server = encodeURIComponent("http://127.0.0.1:" + hs.address().port), GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-fake-device-for-media-stream"];
const b = await chromium.launch({ args: [...GL, "--use-fake-ui-for-media-stream"] }), shy = await chromium.launch({ args: GL });      // shy: says no when asked for the microphone
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
async function driver(name, o = {}) {
  const ctx = await (o.shy ? shy : b).newContext(o.ctx || { viewport: { width: 640, height: 360 } }), page = await ctx.newPage();
  page.on("pageerror", e => check(false, name + ": page error " + e.message)); page.on("console", m => { if ((m.type() === "error" || /voice/.test(m.text())) && !/404|WebSocket|ERR_/.test(m.text())) check(false, name + ": console " + m.text().slice(0, 200)); });
  await page.addInitScript(([name, alone]) => {
    if (window.parent !== window) return;
    localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig: "jeep-wrangler-jl", gear: [], gearMine: 1, split: { layout: "side", quality: "low" }, settings: { quality: "low", sound: true, units: "mi", time: "trail", weather: "clear" } }));
    if (alone) { const R = RTCPeerConnection, P = R.prototype, add = P.addIceCandidate; P.addIceCandidate = function () { return Promise.resolve(); }; const sld = P.setRemoteDescription; P.setRemoteDescription = function (d) { return sld.call(this, { type: d.type, sdp: d.sdp.replace(/a=candidate.*\r\n/g, "") }); }; const on = Object.getOwnPropertyDescriptor(P, "onicecandidate"); Object.defineProperty(P, "onicecandidate", { set() { on.set.call(this, null); }, get() { return null; } }); }
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__asked = 0; window.__tracks = [];
    navigator.mediaDevices.getUserMedia = async c => { window.__asked++; const s = await gum(c); window.__tracks.push(...s.getTracks()); return s; };
    if (name === "Duo") { const pad = index => ({ id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }); const pads = window.__pads = [pad(0), pad(1), null, null]; navigator.getGamepads = () => pads; }
  }, [name, !!o.alone]);
  await page.goto(web.url + (o.q || "?") + "&hook=1&post=0&server=" + server); if (o.menu) await page.waitForSelector("#menu .tile"); else await up(page); return page;
}
const up = async (page, f = page) => { await page.waitForTimeout(300); await f.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 240000 }); await f.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 30 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; }); };
const wait = (f, fn, arg, ms = 20000) => f.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const see = f => f.evaluate(() => { const V = window.__rh.voice; return { state: V.state, asked: window.__asked, open: (window.__tracks || []).filter(t => t.readyState === "live").length, peers: [...V.peers.values()].map(p => ({ name: p.name, direct: p.direct, talking: p.talking, muted: p.muted })), line: V.line }; });
const hears = (f, name, ms) => wait(f, n => [...window.__rh.voice.peers.values()].some(p => p.name === n && p.talking), name, ms), key = f => f.evaluate(() => window.__rh.game.hud.act.voice.textContent);
const quiet = async (f, name) => { if (!await wait(f, n => ![...window.__rh.voice.peers.values()].some(p => p.name === n && p.talking), name, 4000)) return false; for (let i = 0; i < 15; i++) { if ((await see(f)).peers.some(p => p.name === name && p.talking)) return false; await f.waitForTimeout(150); } return true; };
try {
  const A = await driver("Ann", { q: "?trail=" + trail + "&host=1", ctx: { viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 } }), code = await A.evaluate(() => window.__rh.net.code);
  let a = await see(A); if (PART !== "split") {
  check(a.state === "off" && a.asked === 0, "off until asked for: the microphone is not touched", a);
  const B = await driver("Bo", { q: "?room=" + code });
  await A.tap(".actions .key:has-text('Voice')"); check(await wait(A, () => window.__rh.voice.state === "on"), "the Voice key turns it on"); a = await see(A); check(a.asked === 1 && a.open === 1 && /Nobody else/.test(a.line), "with the microphone open, and nobody there yet", a.line);
  check(await A.evaluate(() => window.__rh.settings.voice && JSON.parse(localStorage.getItem("rig-hero-v1")).settings.voice), "and it is remembered for the next room");
  check(await wait(B, () => /Ann turned voice chat on/.test(window.__rh.game.hud.hint.textContent), null, 5000), "the friend is told"); check((await see(B)).asked === 0, "and is not made to join");
  await B.keyboard.press("j"); check(await wait(B, () => [...window.__rh.voice.peers.values()].some(p => p.direct)) && await wait(A, () => [...window.__rh.voice.peers.values()].some(p => p.direct)), "Ann and Bo are linked directly");
  check(await wait(A, () => /Bo joined the voice chat and can hear you/.test(window.__rh.game.hud.hint.textContent), null, 6000), "Ann is told that Bo can hear her"); check(await hears(A, "Bo"), "Ann hears Bo"); check(await hears(B, "Ann"), "Bo hears Ann");
  check(await wait(A, () => [...window.__rh.game.remotes.values()].some(r => r && r.talking), null, 8000), "Bo's name plate lights up while Bo talks"); check(await wait(A, () => window.__rh.sound.low === true, null, 8000), "and the game steps back in volume");
  if (shots) { await A.evaluate(() => { const g = window.__rh.game; delete g.render; }); await A.waitForTimeout(2500); await A.screenshot({ path: shots + "/voice-drive.png" }); }
  // ---- muted
  await A.tap(".actions .key:has-text('Mic on')"); check(/^Muted/.test(await key(A)), "the key mutes", await key(A)); check(await quiet(B, "Ann"), "a muted friend is not heard"); check(await hears(A, "Bo"), "but still hears"); check((await see(B)).peers[0].muted, "and shows as muted");
  await A.tap(".actions .key:has-text('Muted')"); check(await hears(B, "Ann"), "and is heard again when unmuted");
  // ---- Ann goes to another app and comes back (leave.js)
  const hide = on => A.evaluate(on => { Object.defineProperty(document, "hidden", { value: on, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, on);
  await hide(true); check(await wait(A, () => window.__tracks.every(t => t.readyState === "ended") && window.__rh.voice.ctx.state === "suspended" && [...window.__rh.voice.peers.values()].every(p => !p.el || p.el.paused)), "leaving the game closes the microphone and silences the friends"); check(await quiet(B, "Ann"), "Ann is not heard while away"); check(await wait(B, () => [...window.__rh.voice.peers.values()][0].muted, null, 5000), "and shows as muted");
  await hide(false); check(await wait(A, () => window.__tracks.filter(t => t.readyState === "live").length === 1), "back: one microphone open"); check(await hears(B, "Ann") && await hears(A, "Bo"), "and both hear each other again"); check(await wait(B, () => ![...window.__rh.voice.peers.values()][0].muted, null, 5000), "and Ann is no longer muted");
  await A.evaluate(() => { const g = window.__rh.game; if (g.paused) g.togglePause(); });
  // ---- the server carries it
  const C = await driver("Cy", { q: "?room=" + code, alone: true }); await C.keyboard.press("j"); check(await wait(C, () => window.__rh.voice.state === "on" && window.__rh.voice.peers.size === 2), "Cy joins the talk");
  check(await hears(C, "Ann", 25000) && await hears(C, "Bo"), "Cy, whom no device can reach, hears both"); check(await hears(A, "Cy") && await hears(B, "Cy"), "and both hear Cy"); let c = await see(C); check(c.peers.every(p => !p.direct), "through the server", c.peers); check((await see(A)).peers.find(p => p.name === "Bo").direct, "while Ann and Bo stay direct");
  // ---- a dropped connection
  await B.evaluate(() => window.__rh.net.sock.io.engine.close()); check(await wait(B, () => window.__rh.net.up && window.__rh.voice.peers.size === 2, null, 30000) && await hears(A, "Bo") && await hears(B, "Cy", 25000), "after a dropped connection Bo talks and hears again"); check((await see(A)).peers.length === 2, "and is there once", (await see(A)).peers);
  // ---- off, in the pause menu
  await A.evaluate(() => window.__rh.game.togglePause()); if (shots) { await A.waitForTimeout(500); await A.locator("[data-set=voice]").scrollIntoViewIfNeeded(); await A.screenshot({ path: shots + "/voice-pause.png" }); }
  await A.locator("[data-set=voice] button", { hasText: "Off" }).tap(); a = await see(A); check(a.state === "off" && a.open === 0 && !a.peers.length, "Off closes the microphone", a.line); check(await wait(B, () => window.__rh.voice.peers.size === 1), "and Ann is gone from the talk");
  await A.locator("[data-set=voice] button", { hasText: "On" }).tap(); check(await hears(A, "Bo") && await hears(B, "Ann"), "and On brings Ann back");
  await C.close();
  // ---- the host takes the room to the next trail: the talk goes on, through the loading and after it
  { const before = (await see(A)).asked, to = trail === "t5" ? "t17" : "t5"; await A.evaluate(id => window.__rh.goNext(id), to); check(await wait(B, () => window.__rh._loading, null, 8000) && await hears(B, "Ann") && await A.evaluate(() => window.__rh.voice.state === "on"), "on the way to the next trail they still hear each other");
    for (const p of [A, B]) await wait(p, id => window.__rh.game && window.__rh.game.trailId === id && window.__rh.game.running, to, 180000); check(await hears(A, "Bo") && await hears(B, "Ann"), "and there too"); a = await see(A); check(a.asked === before && a.open === 1, "without asking for the microphone again", a.asked); await A.evaluate(() => window.__rh.game.togglePause()); }
  // ---- a microphone that is refused
  const D = await driver("Di", { q: "?room=" + code, shy: true }); await D.keyboard.press("j"); check(await wait(D, () => window.__rh.voice.state === "listen"), "without a microphone a friend can still listen", (await see(D)).line); check(await hears(D, "Ann", 25000), "and hears the others"); await D.close();
  // ---- leaving
  await B.evaluate(() => window.__rh.leave()); let e = await see(B); check(e.state === "off" && e.open === 0, "leaving the room closes the microphone"); check(await wait(A, () => window.__rh.voice.peers.size === 0), "and the others drop the link"); await B.close();
  } else await A.evaluate(() => window.__rh.setVoice(true));
  // ---- a split screen in the same room: one microphone for the two
  if (PART === "friends") throw null;
  const S = await driver("Duo", { menu: true, ctx: { viewport: { width: 1000, height: 560 } } }), press = async i => { for (const v of [1, 0]) { await S.evaluate(([i, v]) => { const x = window.__pads[i].buttons[0]; x.value = v; x.pressed = v > 0; }, [i, v]); await S.waitForTimeout(200); } };
  await S.evaluate(() => window.__rh.splitScreen()); await press(0); await press(1); await S.locator("button", { hasText: /^Join a room$/ }).click(); await S.fill(".net-code", code); await S.locator("[data-set=voice] button", { hasText: "On" }).click(); check((await see(S)).asked === 0, "On before the room does not open the microphone yet"); if (shots) await S.screenshot({ path: shots + "/voice-split-menu.png", fullPage: true });
  await S.locator("button", { hasText: /^Join the room$/ }).click(); check(await wait(S, () => document.querySelectorAll(".split iframe").length === 2) && await hears(S, "Ann", 25000), "in the room it opens by itself, already in the Garage");
  const half = n => S.frames().find(f => f.url().includes("seat=" + n)); for (const n of [1, 2]) await half(n).waitForSelector("text=Ready"); for (const n of [1, 2]) await half(n).locator("button", { hasText: /^Ready$/ }).first().click(); for (const n of [1, 2]) await up(S, half(n));
  check(await hears(S, "Ann") && await hears(A, "Duo P1"), "and goes on once both drive", (await see(S)).peers); check((await see(S)).open === 1, "with one microphone open"); check((await see(A)).peers.length === 1, "and one voice for the two of them");
  await half(2).evaluate(() => window.__rh.game.hud.act.voice.click()); const keys = [await key(half(1)), await key(half(2))]; check(keys.every(k => /^Muted/.test(k)), "either driver's key mutes it, and both show it", keys); if (shots) await S.screenshot({ path: shots + "/voice-split.png" });
  await half(1).evaluate(() => { window.__rh.leave(); window.__rh.leave(); }); check(await wait(S, () => window.__rh.voice.state === "off" && window.__tracks.every(t => t.readyState === "ended")), "ending the split screen closes it");
  // ---- a room that is lost for good (the seat could not be taken again)
  check(await A.evaluate(() => { const n = window.__rh.net, ask = n._ask; n._ask = function (ev, p) { return ev === "join" ? Promise.resolve({ error: "The server didn't answer." }) : ask.call(this, ev, p); }; n.sock.io.engine.close(); return window.__tracks.some(t => t.readyState === "live"); }), "Ann's microphone is open"); check(await wait(A, () => window.__rh.net.code === "" && window.__rh.voice.state === "off" && window.__tracks.every(t => t.readyState === "ended")), "losing the room for good closes it", await see(A));
} catch (e) { if (e) check(false, "ran to the end: " + e.message); }
await b.close(); await shy.close(); web.close(); io.close(); hs.close(); if (bad) { console.log(bad + " voice chat check(s) failed."); process.exit(1); } console.log("Voice chat check passed."); process.exit(0);
