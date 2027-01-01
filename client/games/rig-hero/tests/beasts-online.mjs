// node tests/beasts-online.mjs : a hippo and a crocodile in one online room: each sees the other walk, swim and bite, and a toss throws the other in its own game.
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
  const A = await driver("Ann", "hippo", "?trail=k10&host=1"), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "crocodile", "?room=" + code.toLowerCase());
  const seen = () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!(o && o.seen); };
  check(await wait(A, seen) && await wait(B, seen), "they see each other");
  // (face to face beside the road, a hippo's reach apart)
  const at = await A.evaluate(() => { const g = window.__rh.game, v = g.veh; v.place(v.p[0], v.p[2], v.heading()); g._sit = 1; const h = v.heading(); return [v.p[0] + Math.sin(h) * 3.1, v.p[2] - Math.cos(h) * 3.1, h + 1.4]; }); await B.evaluate(([x, z, h]) => window.__rh.game.veh.place(x, z, h), at); await A.waitForTimeout(1500);
  const o = () => { const r = [...window.__rh.game.remotes.values()].filter(Boolean)[0], v = r.veh; return { id: r.rig.id, feet: v.tracks.feet.length, act: v.tool.act && v.tool.act.id, swims: v.tracks.swims, y: v.p[1] }; };
  const a = await A.evaluate(o), b2 = await B.evaluate(o); check(a.id === "crocodile" && b2.id === "hippo" && a.feet === 4 && b2.feet === 4, "as what they are, on four feet");
  await B.evaluate(() => window.__rh.game.hunt.go("roar")); check(await wait(A, () => { const r = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return r.veh.tool.act && r.veh.tool.act.id === "roar"; }, null, 4000), "Ann sees the crocodile bellow"); if (SHOTS) await A.screenshot({ path: SHOTS + "/online-bellow.jpg", type: "jpeg", quality: 85 }); await A.waitForTimeout(2500);
  await B.evaluate(() => { const g = window.__rh.game, v = g.veh, y0 = v.p[1], t = g.tick.bind(g), h = g.hunt, was = h._happened; window.__did = []; h._happened = function (w, E) { window.__did.push((w === v ? "me " : "far ") + E.e); return was.call(this, w, E); }; window.__hi = 0; g.tick = dt => { t(dt); window.__hi = Math.max(window.__hi, v.p[1] - y0); }; });
  const by = await A.evaluate(() => { const v = window.__rh.game.veh, h = v.heading(); return [v.p[0] + Math.sin(h) * 2.9, v.p[2] - Math.cos(h) * 2.9, h + 1.4]; }); await B.evaluate(([x, z, h]) => window.__rh.game.veh.place(x, z, h), by); await A.waitForTimeout(700);
  await A.evaluate(() => window.__rh.game.hunt.go("toss")); check(await wait(B, () => window.__hi > 0.25, null, 5000), "the hippo throws the crocodile up in Bo's own game", await B.evaluate(() => { const g = window.__rh.game, r = [...g.remotes.values()].filter(Boolean)[0].veh, m = r.m, v = g.veh, x = v.p[0] - r.p[0], z = v.p[2] - r.p[2]; return window.__hi.toFixed(1) + " m; " + window.__did.join(" ") + "; " + (-(x * m[6] + z * m[8])).toFixed(1) + " m ahead, " + (x * m[0] + z * m[2]).toFixed(1) + " aside"; })); await A.waitForTimeout(1500);
  // into the river beside the village
  for (const [p, n] of [[A, 0], [B, 7]]) await p.evaluate(async n => { const g = window.__rh.game; await g.world.want(g.world.ps ? g.world.ps[635] : 0); g.veh.place(-457.8 + n, 1149.6, 0); }, n); await A.waitForTimeout(3500);
  const wa = await A.evaluate(o), wb = await B.evaluate(o); check(wa.swims && !wb.swims && wa.y > wb.y + 1.5, "in the river the crocodile floats and the hippo is on the bottom, for both", wa.y.toFixed(1) + " and " + wb.y.toFixed(1)); if (SHOTS) await A.screenshot({ path: SHOTS + "/online-river.jpg", type: "jpeg", quality: 85 });
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Animals online check passed."); process.exit(fails.length ? 1 : 0);
