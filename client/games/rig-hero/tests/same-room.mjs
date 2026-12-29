// Another Graphics setting in an online room: the room, the friend and the place stay.  node tests/same-room.mjs   ("Same room check passed.")
// Two browsers in one room, parked; first the host changes Graphics, then the guest.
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
const errs = [], fails = [];
const check = (ok, what, got) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (got !== undefined ? "  (" + (typeof got === "string" ? got : JSON.stringify(got)) + ")" : "")); if (!ok) fails.push(what); return ok; };

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const server = "http://127.0.0.1:" + hs.address().port;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const wait = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const quick = page => page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 15 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });      // drawing in software is slow; and everyone is parked
const up = page => wait(page, () => window.__rh && window.__rh.game && window.__rh.game.running && !window.__rh._loading, null, 180000);
const seen = page => wait(page, () => [...window.__rh.game.remotes.values()].some(r => r && r.seen), null, 60000);
async function driver(name, rig, query, view) {
  const ctx = await b.newContext({ viewport: view });
  await ctx.addInitScript(([name, rig]) => { localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: ["winch"], gearMine: 1, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } })); }, [name, rig]);
  const page = await ctx.newPage(); page.on("pageerror", e => errs.push(name + ": " + e.message + "\n" + (e.stack || "").split("\n").slice(1, 5).join("\n"))); page.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) errs.push(name + ": " + m.text().slice(0, 300)); });
  await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent(server)); await up(page); await quick(page); return page;
}

const A = await driver("Ann", "jeep-wrangler-jl", "?trail=t17&host=1", { width: 500, height: 320 }), code = await A.evaluate(() => window.__rh.game.net.code);
const B = await driver("Bo", "ford-bronco", "?room=" + code, { width: 500, height: 320 });
check(await seen(A) && await seen(B), "both in the room");
for (const [p, o, n] of [[A, B, "host"], [B, A, "guest"]]) {
  const was = await p.evaluate(() => { const g = window.__rh.game; window.__old = g; window.__net = g.net; g.togglePause(); const x = [...g.veh.p]; document.querySelector('#sheet [data-set="quality"]').querySelectorAll("button")[1].click(); return x; });
  check(await wait(p, () => window.__rh.game && window.__rh.game !== window.__old && !window.__rh._loading, null, 100000), n + ": Graphics changed");
  const r = await p.evaluate(() => { const g = window.__rh.game; return { same: g.net === window.__net, drawn: g.drawn, p: [...g.veh.p], paused: g.paused }; });
  check(r.same && r.paused && r.drawn === "medium" && Math.hypot(r.p[0] - was[0], r.p[2] - was[2]) < 0.5, n + ": same room, same place, still paused", { r, was });
  await p.evaluate(() => window.__rh.game.togglePause()); await quick(p); await p.evaluate(() => { for (const r of window.__rh.game.remotes.values()) if (r) r.seen = false; });
  check(await seen(p) && await seen(o), n + ": both see each other, on fresh reports");
  const c = await o.evaluate(() => [...window.__rh.game.remotes.values()].filter(Boolean).length); check(c === 1, n + ": one friend, not two", c);
}
check(!errs.length, "no page errors", errs.slice(0, 3)); await b.close(); console.log(fails.length ? fails.length + " failed" : "Same room check passed."); process.exit(fails.length ? 1 : 0);
