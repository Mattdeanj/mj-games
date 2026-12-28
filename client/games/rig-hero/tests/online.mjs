// Two browsers in one online room on the same trail: host, join by code, see each other move, strap, pull, leave.
// node tests/online.mjs [trail] [picture.png]      ("Online convoy check passed.")
// VIEW=1100x520 QUALITY=medium for a better picture (slower).
// Runs the real room code (server/rigRooms.ts) on a throwaway Socket.IO server; needs the repo's `npm ci`.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../..");
const require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json");
require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts"));
const { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const [trail = "t34", shot = ""] = process.argv.slice(2);
const [VW, VH] = (process.env.VIEW || "640x360").split("x").map(Number), QUALITY = process.env.QUALITY || "low";

// SITE=<folder>: drive the built MJ Games site (node tools/vercel-build.mjs <folder>) instead of the source page.
// FN=1: run the rooms as the Vercel function does (api/rig.ts, WebSocket at /api/rig).
let web, hs, io, server;
if (process.env.SITE) {
  const fs = await import("node:fs"), root = path.resolve(process.env.SITE), TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
  const st = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("not found"); } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => st.listen(0, "127.0.0.1", r));
  web = { url: "http://127.0.0.1:" + st.address().port + "/client/games/rig-hero/", close: () => st.close() };
} else web = await serve();
if (process.env.FN) { hs = require(path.join(repo, "api/rig.ts")).default; io = { close() {} }; }
else if (process.env.ROOMS) { hs = require(path.join(repo, "server/rigServer.ts")).rigServer; io = { close() {} }; }      // ROOMS=1: the stand-alone room server (Render)
else { hs = http.createServer(); io = new Server(hs); attachRigRooms(io.of("/rig")); }
await new Promise(r => hs.listen(0, "127.0.0.1", r));
server = "http://127.0.0.1:" + hs.address().port + (process.env.FN ? "/api/rig" : "");

// AT=https://host: drive against a room server that is already running (the live one on Render).
if (process.env.AT) server = process.env.AT;
const b = await chromium.launch({ ...(process.env.AT && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1,localhost" } } : {}), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errs = [];
async function driver(name, rig, query) {
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([name, rig, quality]) => { localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: ["winch", "air-lockers"], settings: { quality, sound: false, units: "mi", time: "trail", weather: "clear" } })); }, [name, rig, QUALITY]);
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errs.push(name + " error: " + m.text()); });
  page.on("pageerror", e => errs.push(name + " pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await page.goto(web.url + query + "&hook=1" + (QUALITY === "low" ? "&post=0" : "") + "&server=" + encodeURIComponent(server));
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
  // software drawing is slow: draw one frame in twelve so the driving itself runs at full speed
  await page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 12 === 0) draw(); }; });
  return page;
}
const fails = [];
const check = (ok, what, detail) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (detail ? "  (" + detail + ")" : "")); if (!ok) fails.push(what); };
const wait = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
// hold the pedal: drive along the trail with the test autopilot, or sit on the brake
const drive = (page, on) => page.evaluate(on => {
  const g = window.__rh.game, w = g.world;
  const ap = () => {
    const v = g.veh, s = g.s, o = {}; w.pathAt(s + 4 + Math.abs(v.fwdSpeed) * 0.9, o);
    let err = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    const a = {}, b = {}; w.pathAt(s + 2, a); w.pathAt(s + 9, b);
    const grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7, target = 5 / (1 + Math.abs(grade) * 5 + Math.abs(err) * 2.5);
    let drive = Math.max(-1, Math.min(1, (target - v.fwdSpeed) * 0.9 + Math.max(0, grade) * 1.2)), brake = 0;
    if (v.fwdSpeed > target + 1.2) { brake = Math.min(1, (v.fwdSpeed - target) * 0.4); drive = 0; }
    return { drive, brake, steer: Math.max(-1, Math.min(1, err * 2.2)), reverse: false, handbrake: false };
  };
  window.__rh.hooks = { input: () => on ? ap() : { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true } };
}, on);
const where = page => page.evaluate(() => { const g = window.__rh.game, o = [...g.remotes.values()].filter(Boolean)[0]; return { s: g.s, p: [...g.veh.p], speed: g.veh.speed, other: o ? { name: o.name, seen: o.seen, s: o.s, p: [...o.veh.p], strap: o.strap, rig: o.rig.id } : null, strap: !!g.veh.strap, room: g.hud.room.textContent, jump: g.hud.act.jump.hidden ? "" : g.hud.act.jump.firstChild.textContent, tens: g.veh.strap ? Math.round(g.veh.strap.tension) : 0, sd: g.veh.strap ? [g.veh.strap.dist, g.veh.strap.len] : null, tc: g.veh.tc, n: g.remotes.size }; });

try {
  const A = await driver("Ann", "jeep-wrangler-jl", "?trail=" + trail + "&host=1");
  const code = await A.evaluate(() => window.__rh.net.code);
  check(/^[A-Z]{4}$/.test(code), "the host gets a four-letter room code", code);
  let a = await where(A);
  check(/waiting for a friend/.test(a.room), "alone, the room line says it is waiting", a.room);
  await drive(A, true);
  check(await wait(A, () => window.__rh.game.s > 45, null, 90000), "the host drives off down the trail");   // under way before the friend arrives
  await drive(A, false); await A.waitForTimeout(1500);
  const B = await driver("Bo", "ford-bronco", "?room=" + code.toLowerCase());
  check(await B.evaluate(t => window.__rh.game.trailId === t, trail), "the friend lands on the host's trail");
  check(await wait(B, () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return o && o.seen; }), "the friend sees the host's rig");
  check(await wait(A, () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return o && o.seen; }), "the host sees the friend's rig");
  const named = await wait(B, () => /Ann/.test(window.__rh.game.hud.act.jump.textContent), null, 20000);      // seen comes with the message, the set-down with the friend's next frame
  a = await where(A); let bb = await where(B);
  if (!named) console.log("  (the friend never took the host for company)");
  check(a.other && a.other.name === "Bo" && a.other.rig === "ford-bronco", "the host sees the friend's name and rig", JSON.stringify(a.other && [a.other.name, a.other.rig]));
  check(/2 drivers/.test(a.room) && /2 drivers/.test(bb.room), "both room lines count two drivers", a.room);
  check(bb.jump === "Jump to Ann", "the friend's jump key names the host", bb.jump);
  const gap0 = Math.hypot(a.p[0] - bb.p[0], a.p[2] - bb.p[2]);
  check(gap0 > 6 && gap0 < 16 && bb.s < a.s, "joining a run in progress sets the friend down just behind the host", gap0.toFixed(1) + " m apart");

  // the host drives; on the friend's screen the host's rig follows the real one
  await drive(A, true); await wait(A, s => window.__rh.game.s > s + 45, a.s, 90000);
  a = await where(A); bb = await where(B);
  const lag = Math.hypot(a.p[0] - bb.other.p[0], a.p[1] - bb.other.p[1], a.p[2] - bb.other.p[2]);
  check(a.speed > 0.5 && lag < Math.max(2.5, a.speed * 0.8), "the host's rig on the friend's screen keeps up with the real one", "moving " + a.speed.toFixed(1) + " m/s, " + lag.toFixed(2) + " m behind");
  await drive(A, false); await A.waitForTimeout(4000);
  a = await where(A); bb = await where(B);
  const rest = Math.hypot(a.p[0] - bb.other.p[0], a.p[1] - bb.other.p[1], a.p[2] - bb.other.p[2]);
  check(rest < 0.25, "stopped, it stands where the real one stands", rest.toFixed(3) + " m off");

  // the friend jumps up behind the host, hooks a strap, and the host tows them
  await B.evaluate(() => window.__rh.game.jumpToConvoy()); await B.waitForTimeout(2500);
  bb = await where(B); a = await where(A);
  const gapJ = Math.hypot(a.p[0] - bb.p[0], a.p[2] - bb.p[2]);
  check(gapJ > 6 && gapJ < 16 && bb.s < a.s, "Jump sets the friend down behind the host", gapJ.toFixed(1) + " m apart, host at " + a.s.toFixed(1) + " m, friend at " + bb.s.toFixed(1) + " m, friend thinks host at " + bb.other.s.toFixed(1) + " m");
  await B.evaluate(() => window.__rh.game.toggleStrap());
  check(await wait(A, () => !!window.__rh.game.veh.strap, null, 8000), "a strap hooked by the friend shows up on the host's rig");
  bb = await where(B); const s0 = bb.s, a0 = (await where(A)).s;
  check(bb.strap, "and on the friend's own rig");
  await B.evaluate(() => { window.__rh.hooks = { input: () => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });   // friend: feet off
  await drive(A, true); await wait(A, s => window.__rh.game.s > s + 12, a.s, 60000); await drive(A, false); await A.waitForTimeout(1500);
  bb = await where(B); a = await where(A);
  check(bb.s - s0 > 2, "the host pulls the friend along on the strap", "towed " + (bb.s - s0).toFixed(1) + " m while the host moved " + (a.s - a0).toFixed(1) + " m, strap " + (bb.strap ? "still on" : "came off") + ", pull on host " + a.tens + " N, on friend " + bb.tens + " N, line " + JSON.stringify(bb.sd) + " " + a.tc);
  if (shot) { await B.evaluate(() => { const g = window.__rh.game; g.cam = 0; }); await B.evaluate(() => { const g = window.__rh.game; g.render = Object.getPrototypeOf(g).render.bind(g); }); await B.waitForTimeout(3000); await B.screenshot({ path: shot }); }
  await A.evaluate(() => window.__rh.game.toggleStrap());
  check(await wait(B, () => !window.__rh.game.veh.strap, null, 8000), "the host unhooks and the friend's strap drops");

  // the friend's winch on the host's rig: the host holds the brake and the friend is pulled up to them, then the other way about
  const pedals = (p, brake) => p.evaluate(brake => { window.__rh.hooks = { input: () => ({ drive: 0, brake, steer: 0, reverse: false, handbrake: !!brake }) }; }, brake);
  for (const [who, bA, bB] of [["friend", 1, 0], ["host", 0, 1]]) {
    await pedals(A, 1); await pedals(B, 1); const sA = (await where(A)).s; await B.evaluate(s => window.__rh.game._spawn(s - 18, true), sA); await B.waitForTimeout(2500);
    await B.evaluate(() => { const g = window.__rh.game, r = [...g.remotes.values()].filter(Boolean)[0]; g.useGear("winch"); g._hookRig(r); });
    check(await wait(A, () => !!window.__rh.game.veh.strap2 && window.__rh.game.tied().tie.told, null, 8000), "the friend's winch line is on the host's rig", await B.evaluate(() => window.__rh.game.hud.hint.textContent));
    const p0 = (await where(A)).p, q0 = (await where(B)).p; await pedals(A, bA); await pedals(B, bB); await B.evaluate(() => window.__rh.game.useGear("winch-pull"));
    for (let k = 0; k < 30; k++) { await B.waitForTimeout(1000); if (Math.hypot(...(await where(who === "friend" ? B : A)).p.map((v, i) => v - (who === "friend" ? q0 : p0)[i])) > 4) break; }      // (the clock runs slow on a busy machine)
    const p1 = await where(A), q1 = await where(B), D = (x, y) => Math.hypot(...x.map((v, i) => v - y[i])), mA = D(p0, p1.p), mB = D(q0, q1.p);
    check(who === "friend" ? mB > 3 && mA < mB * 0.35 : mA > 3 && mB < mA * 0.35, "with the other on the brake, the " + who + " is pulled in", "host moved " + mA.toFixed(1) + " m, friend " + mB.toFixed(1) + " m, " + D(p0, q0).toFixed(1) + " to " + D(p1.p, q1.p).toFixed(1) + " m apart, speeds " + p1.speed.toFixed(2) + " and " + q1.speed.toFixed(2));
    await B.evaluate(() => { const g = window.__rh.game; if (g.veh.winch) g.useGear("winch"); }); check(await wait(A, () => !window.__rh.game.veh.strap2, null, 8000), "and unhooked, it is off the host's rig");
  }
  await pedals(A, 1);

  // a dropped connection: the friend's link breaks and comes back on its own
  await B.evaluate(() => window.__rh.net.sock.io.engine.close());
  check(await wait(B, () => window.__rh.net.up && [...window.__rh.game.remotes.values()].filter(Boolean).some(o => o.seen), null, 30000), "after a dropped connection the friend is back in the room");
  check(await wait(A, () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean); return o.length === 1 && o[0].seen; }, null, 30000), "and the host sees them again, once");

  await B.close();
  check(await wait(A, () => window.__rh.game.remotes.size === 0, null, 15000), "when the friend leaves, their rig goes");
  a = await where(A).catch(() => null);
} catch (e) { fails.push("crashed"); console.log("  FAIL " + (e.stack || e)); }
if (errs.length) { console.log(errs.slice(0, 10).join("\n")); fails.push("console errors"); }
await b.close(); web.close(); io.close(); hs.close();
console.log(fails.length ? fails.length + " online check(s) failed." : "Online convoy check passed.");
process.exit(fails.length ? 1 : 0);
