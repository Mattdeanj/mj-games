// node tests/riders-online.mjs : a cowboy and a princess in one online room: each sees the other ride, throw and gallop, the rope hauls the other in its own game and the stars push back.
// SHOTS=<dir> keeps pictures. Runs the real room code (server/rigRooms.ts); needs the repo's `npm ci`. Prints "Animals online check passed."
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, SHOTS = process.env.SHOTS;
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r)); const server = "http://127.0.0.1:" + hs.address().port;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), errs = [], fails = [];
const check = (ok, what, detail) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (detail ? "  (" + detail + ")" : "")); if (!ok) fails.push(what); };
const wait = (page, fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
async function driver(name, rig, query) {
  const page = await (await b.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript(([name, rig]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: [], gearMine: 1, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } })), [name, rig]);
  page.on("pageerror", e => errs.push(name + ": " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent(server)); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 90000 });
  await page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 12 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });
  return page;
}
try {
  const A = await driver("Ann", "cowboy", "?trail=k10&host=1"), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "princess", "?room=" + code.toLowerCase());
  const seen = () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!(o && o.seen); }; check(await wait(A, seen) && await wait(B, seen), "they see each other");
  // eight metres apart along the road, face to face
  const at = await A.evaluate(() => { const g = window.__rh.game, v = g.veh; v.place(v.p[0], v.p[2], v.heading()); g._sit = 1; const h = v.heading(); return [v.p[0] + Math.sin(h) * 8, v.p[2] - Math.cos(h) * 8, h + Math.PI]; }); await B.evaluate(([x, z, h]) => window.__rh.game.veh.place(x, z, h), at); await A.waitForTimeout(1500);
  const o = () => { const r = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return { id: r.veh.rig.id, feet: r.veh.tracks.feet.length }; }, a = await A.evaluate(o), b2 = await B.evaluate(o); check(a.id === "princess" && b2.id === "cowboy" && a.feet === 4 && b2.feet === 4, "as who they are, on four feet");
  const watch = () => { const g = window.__rh.game, v = g.veh, p0 = [...v.p], t = g.tick.bind(g); window.__far = 0; window.__p0 = p0; if (!window.__w) { window.__w = 1; g.tick = dt => { t(dt); window.__far = Math.max(window.__far, Math.hypot(v.p[0] - window.__p0[0], v.p[2] - window.__p0[2])); }; } };
  const act = id => { const r = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!r.veh.tool.act && r.veh.tool.act.id === id; };
  await B.evaluate(watch); await A.evaluate(() => window.__rh.game.hunt.go("lasso")); check(await wait(B, act, "lasso", 5000), "Bo sees the rope thrown"); await A.waitForTimeout(900); if (SHOTS) await B.screenshot({ path: SHOTS + "/online-rope.jpg", type: "jpeg", quality: 85 }); check(await wait(B, () => window.__far > 1, null, 5000), "the rope hauls the princess in Bo's own game", await B.evaluate(() => window.__far.toFixed(1) + " m")); await A.waitForTimeout(2500);
  await B.evaluate(([x, z, h]) => window.__rh.game.veh.place(x, z, h), await A.evaluate(() => { const v = window.__rh.game.veh, h = v.heading(); return [v.p[0] + Math.sin(h) * 7, v.p[2] - Math.cos(h) * 7, h + Math.PI]; })); await A.waitForTimeout(1500); await A.evaluate(watch); await B.evaluate(() => window.__rh.game.hunt.go("star")); check(await wait(A, () => window.__far > 0.5, null, 5000), "the stars push the cowboy back in Ann's own game", await A.evaluate(() => window.__far.toFixed(1) + " m")); if (SHOTS) await A.screenshot({ path: SHOTS + "/online-star.jpg", type: "jpeg", quality: 85 });
  await A.waitForTimeout(1500); await B.evaluate(() => window.__rh.game.hunt.go("sprint")); check(await wait(A, act, "sprint", 4000), "Ann sees the princess set off at a gallop");
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Riders online check passed."); process.exit(fails.length ? 1 : 0);
