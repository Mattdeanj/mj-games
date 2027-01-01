// Two browsers in one online room, one of them in the DB5: the friend sees its oil, its smoke and its mine, slides on the oil, is blinded by the
// smoke, and sets off the mine by driving up to it. node tests/db5-online.mjs [trail]      ("DB5 online check passed.")
// Runs the real room code (server/rigRooms.ts); needs the repo's `npm ci`.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, [trail = "k20"] = process.argv.slice(2), ARMED = "aston-db5";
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
  const A = await driver("Ann", ARMED, "?trail=" + trail + "&host=1"), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "jeep-wrangler-jl", "?room=" + code.toLowerCase());
  const seen = () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!(o && o.seen); }; check(await wait(A, seen) && await wait(B, seen), "they see each other");
  const stow = await B.evaluate(() => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0], out = []; o.model.root.traverse(m => { if (/^Slasher/.test(m.name) && !m.isMesh && m.visible) out.push(m.name); }); return out; }); check(!stow.length, "its weapons are put away on the friend's screen", stow.join(", "));
  for (const p of [A, B]) await p.evaluate(() => { const T = window.__rh.game.city && window.__rh.game.city.traffic; if (T) { T.update = () => {}; for (const c of T.cars) c.on = false; } });      // (the city's own cars set mines off too)
  // the DB5 in front, rolling; the Jeep well behind
  const put = s => { const g = window.__rh.game, o = {}; g.world.pathAt(s, o); g.veh.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); }; await A.evaluate(put, 120); await B.evaluate(put, 60); await A.waitForTimeout(1500);
  await A.evaluate(() => { window.__rh.hooks = { input: () => ({ drive: window.__rh.game.veh.fwdSpeed < 7 ? 0.5 : 0, brake: 0, steer: 0, reverse: false, handbrake: false }) }; window.__rh.game.gadgets.use("oil"); window.__rh.game.gadgets.use("smoke"); });
  check(await wait(B, () => (window.__rh.game.world.slicks || []).length > 3 && (window.__rh.game.world.smokes || []).length > 3, null, 15000), "the friend's game has the oil and the smoke", await B.evaluate(() => window.__rh.game.world.slicks.length + " patches, " + window.__rh.game.world.smokes.length + " clouds"));
  const fog = await B.evaluate(async () => { const g = window.__rh.game, q = g.world.smokes[1], o = g.world.slicks[1]; const h = g.veh.heading(); g.veh.place(q.x, q.z, h); await new Promise(r => setTimeout(r, 900)); const k = g.laid.haze; g.veh.place(o.x, o.z, h); await new Promise(r => setTimeout(r, 400)); return [k, g.veh.wheels.filter(w => w.oil > 0.5).length]; }); check(fog[0] > 0.4, "and is blinded in the smoke", "veil " + fog[0].toFixed(2)); check(fog[1] > 0, "and has oil on their tires", fog[1] + " wheels");
  await A.evaluate(put, 200); await B.evaluate(put, 175); await A.evaluate(() => { window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; }); await A.waitForTimeout(1200); await A.evaluate(() => window.__rh.game.gadgets.use("mine"));
  check(await wait(B, () => [...window.__rh.game.laid.friends.values()][0].mines.length === 1, null, 6000), "the friend sees the mine lying there"); await B.waitForTimeout(2500); check(await A.evaluate(() => window.__rh.game.gadgets.mines.length) === 1, "it waits while nobody moves near it");
  await B.evaluate(() => { const g = window.__rh.game, v = g.veh, l = g.cannon._land.bind(g.cannon), t = g.tick.bind(g); window.__b = 0; g.cannon._land = (...a) => { if (!window.__b) window.__d = Math.hypot(a[1].p[0] - v.p[0], a[1].p[2] - v.p[2]); window.__b++; return l(...a); }; window.__up = 0; g.tick = dt => { t(dt); if (window.__b) window.__up = Math.max(window.__up, v.v[1]); }; window.__rh.hooks = { input: () => ({ drive: window.__b ? 0 : v.fwdSpeed < 5 ? 0.6 : 0, brake: window.__b ? 1 : 0, steer: 0, reverse: false, handbrake: false }) }; });
  check(await wait(B, () => window.__b > 0, null, 25000), "the friend drives up to it and it goes off", await B.evaluate(() => (window.__d || 0).toFixed(1) + " m away")); await B.waitForTimeout(1200); check(await B.evaluate(() => [...window.__rh.game.laid.friends.values()][0].mines.length) === 0, "and it is gone from the road"); const up = await B.evaluate(() => window.__up); check(up > 0.8, "and they are thrown", up.toFixed(1) + " m/s up, " + await B.evaluate(() => (window.__d || 0).toFixed(1)) + " m away");
} catch (e) { check(false, "ran to the end", e.message); }
check(!errs.length, "no page errors", errs.join("\n")); await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "DB5 online check passed."); process.exit(fails.length ? 1 : 0);
