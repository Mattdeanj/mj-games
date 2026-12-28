// A friend who drives alone joins a split screen pair that is hosting, at the trailhead: the friend finds a place of their
// own and the hosts stay where they were.      node tests/split-solo.mjs [trail]      ("Split screen solo friend check passed.")
// Runs the real room code (server/rigRooms.ts) on a throwaway server; needs the repo's `npm ci`.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [trail = "t17"] = process.argv.slice(2);
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const server = encodeURIComponent("http://127.0.0.1:" + hs.address().port);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + JSON.stringify(more) + ")" : "")); if (!ok) bad++; };
const open = async more => {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 560 } }), page = await ctx.newPage(); page.on("pageerror", e => check(false, "page error " + e.message));
  await page.addInitScript(() => { if (window.parent === window) localStorage.setItem("rig-hero-v1", JSON.stringify({ name: "Ann", rig: "jeep-wrangler-jl", gear: [], gearMine: 1, split: { layout: "side", quality: "low" }, settings: { quality: "low", sound: false } })); });
  await page.goto(web.url + "?hook=1&post=0&server=" + server + (more || "")); return page;
};
try {
  const A = await open(); await A.waitForSelector("#menu .tile");
  await A.evaluate(t => { window.__rh.splitScreen(); window.__rh.split.online = "host"; window.__rh.drive(t); }, trail);
  await A.waitForFunction(() => { const f = [...document.querySelectorAll(".split iframe")]; return f.length === 2 && f.every(x => x.contentWindow.__rh && x.contentWindow.__rh.seat && x.contentWindow.document.querySelector("#menu button")); }, null, { timeout: 90000 });
  await A.evaluate(() => { for (const f of document.querySelectorAll(".split iframe")) f.contentWindow.__rh.seatReady(); });
  await A.waitForFunction(() => [...document.querySelectorAll(".split iframe")].every(f => { const g = f.contentWindow.__rh.game; return g && g.running && [...g.remotes.values()].some(r => r && r.seen); }), null, { timeout: 150000 });
  await A.waitForTimeout(2500);
  const hosts = () => A.evaluate(() => [...document.querySelectorAll(".split iframe")].map(f => [...f.contentWindow.__rh.game.veh.p])), was = await hosts();
  const C = await open("&room=" + await A.evaluate(() => window.__rh.split.room.code));
  await C.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running && [...window.__rh.game.remotes.values()].filter(r => r && r.seen).length === 2, null, { timeout: 150000 });
  await A.waitForFunction(() => [...document.querySelectorAll(".split iframe")].every(f => [...f.contentWindow.__rh.game.remotes.values()].filter(r => r && r.seen).length === 2), null, { timeout: 60000 });
  await A.waitForTimeout(6000);
  const now = await hosts(), solo = await C.evaluate(() => [...window.__rh.game.veh.p]), d = (a, c) => +Math.hypot(a[0] - c[0], a[2] - c[2]).toFixed(1);
  check(d(was[0], now[0]) < 12 && d(was[1], now[1]) < 12, "the hosts are not moved off their places (they may roll, or be nudged as the friend lands)", [d(was[0], now[0]), d(was[1], now[1])]);
  check(d(solo, now[0]) > 7 && d(solo, now[1]) > 7 && d(solo, now[0]) < 45, "the friend is set down clear of both", [d(solo, now[0]), d(solo, now[1])]);
} catch (e) { check(false, "stopped: " + e.message.slice(0, 200)); }
await b.close(); web.close(); hs.close();
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("Split screen solo friend check passed.");
