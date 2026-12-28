// node tests/race-online.mjs [trail]      ("Online race check passed.")
// Two browsers in one online room: one presses Race, the other says Ready, both are lined up apart on the grid and held for the lights, both
// race to the same finish, and each screen shows the other's place and finishing time.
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
const [trail = "t17"] = process.argv.slice(2);
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig"));
await new Promise(r => hs.listen(0, "127.0.0.1", r));
const server = "http://127.0.0.1:" + hs.address().port;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errs = [], fails = [];
const check = (ok, what, detail) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (detail ? "  (" + detail + ")" : "")); if (!ok) fails.push(what); };
const wait = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
async function driver(name, rig, query) {
  const ctx = await b.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([name, rig]) => { localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: ["winch", "air-lockers"], settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } })); }, [name, rig]);
  const page = await ctx.newPage();
  page.on("pageerror", e => errs.push(name + " pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent(server));
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
  await page.evaluate(async () => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 12 === 0) draw(); };
    const m = await import("./js/race-driver.js"); let d = null, was = "";      // the driver: full gas until the lights go, then the racing computer
    window.__rh.hooks = { input: (g, dt) => { const st = g.race ? g.race.state : "idle"; if (st !== was) { was = st; d = window.__d = st === "run" ? new m.RaceDriver(g.world, g.veh, "medium", { finish: g.race.fin }) : null; } return d && window.__go ? d.input(dt) : { drive: st === "run" ? 0 : 1, brake: st === "run" ? 1 : 0, steer: 0, reverse: false, handbrake: false }; } }; });
  return page;
}
const see = page => page.evaluate(() => { const g = window.__rh.game, r = g.race; return { state: r.state, fin: r.fin, s: g.s, p: [...g.veh.p], v: g.veh.fwdSpeed, line: r.line(false), key: !!(r.key && r.key.offsetParent), done: g.done, sheet: document.getElementById("sheet").hidden ? "" : document.getElementById("sheet").innerText }; });
try {
  const A = await driver("Ann", "jeep-wrangler-jl", "?trail=" + trail + "&host=1");
  let a = await see(A);
  check(a.state === "idle" && a.key, "in a room there is a Race key, and no race until it is pressed");
  await A.evaluate(() => window.__rh.game.race.key.click());
  check((await see(A)).state === "idle", "alone in the room, Race does nothing but say so");
  const code = await A.evaluate(() => window.__rh.net.code);
  const B = await driver("Bo", "ford-bronco", "?room=" + code.toLowerCase());
  await wait(A, () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return o && o.seen; }); await wait(B, () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return o && o.seen; });
  // the friend presses Race
  await B.evaluate(() => window.__rh.game.race.key.click());
  await wait(A, () => window.__rh.game.check.open, null, 8000); check((await see(A)).state === "idle" && (await see(B)).state === "idle", "Race asks the host first"); await A.keyboard.press("Enter");
  check(await wait(A, () => window.__rh.game.race.state === "lights", null, 8000) && await wait(B, () => window.__rh.game.race.state === "lights", null, 8000), "Ready (Enter) from the last one starts the lights on both screens");
  a = await see(A); let bb = await see(B);
  check(Math.abs(a.fin - bb.fin) < 1, "both screens race to the same finish", a.fin.toFixed(0) + " m");
  const gap = Math.hypot(a.p[0] - bb.p[0], a.p[2] - bb.p[2]);
  check(gap > 2.5 && gap < 14, "the two are lined up apart at the trailhead", gap.toFixed(1) + " m apart");
  check(Math.abs(a.v) < 0.6 && Math.abs(bb.v) < 0.6, "both are held on the brakes for the lights, gas or no gas");
  check(/of 2/.test(a.line) && /of 2/.test(bb.line), "each screen counts two racers", a.line);
  check(!a.key && !bb.key, "the Race key is put away while a race is on");
  // green
  await A.evaluate(() => { window.__go = true; }); await B.evaluate(() => { window.__go = true; });
  check(await wait(A, () => window.__rh.game.race.state === "run" && window.__rh.game.s > 40, null, 60000) && await wait(B, () => window.__rh.game.s > 40, null, 60000), "after the lights both drive off");
  // one of them is over the line first
  await B.evaluate(() => { const g = window.__rh.game; g._spawn(g.race.fin - 15); window.__d.moved(g.race.fin - 15); });
  check(await wait(B, () => window.__rh.game.done, null, 60000), "the friend crosses the line");
  await wait(B, () => !document.getElementById("sheet").hidden, null, 15000); bb = await see(B); check(/you won/i.test(bb.sheet) && /Ann/.test(bb.sheet), "the friend's result says they won, with the host still out there", bb.sheet.replace(/\s+/g, " ").slice(0, 110));
  check(await wait(A, () => { const r = window.__rh.game.race; return r.order && r.order[0] && !r.order[0].me && r.order[0].done; }, null, 15000), "the host's screen has the friend first and finished");
  await B.evaluate(() => { const g = window.__rh.game; g._spawn(g.race.fin + 40, true); });      // (parked on the line, the friend would be in the way)
  await A.evaluate(() => { const g = window.__rh.game; g._spawn(g.race.fin - 15); window.__d.moved(g.race.fin - 15); });
  check(await wait(A, () => window.__rh.game.done, null, 60000), "the host crosses the line");
  await wait(A, () => !document.getElementById("sheet").hidden, null, 15000); a = await see(A); check(/you finished 2nd/i.test(a.sheet) && /1st · Bo/.test(a.sheet), "the host's result: second, behind the friend's time", a.sheet.replace(/\s+/g, " ").slice(0, 110));
} catch (e) { fails.push(String(e.stack || e)); }
for (const e of errs) { console.log("  FAIL " + e); fails.push(e); }
await b.close(); web.close(); io.close(); hs.close();
if (fails.length) { console.log(fails.join("\n")); process.exit(1); }
console.log("Online race check passed.");
