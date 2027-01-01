// node tests/hunted-online.mjs : Hunted in an online room: one friend is the T-Rex, the other runs. Same jungle, the start, the lights, a bite that
// counts in the other's own game, a shell, caught, the next hunt, the short cut, and the ferry. SHOTS=<dir> keeps pictures. Needs the repo's `npm ci`.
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
  page.on("console", m => { if (m.type() === "error") errs.push(name + " console: " + m.text().slice(0, 500)); }); await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent(server)); if (!await wait(page, () => window.__rh && window.__rh.game && window.__rh.game.running, null, 15000)) throw new Error(name + " did not get in: " + await page.evaluate(() => (document.querySelector("#sheet") || document.body).innerText.slice(0, 200).replace(/\n/g, " / ")));
  await page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 12 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });
  return page;
}
try {
  const A = await driver("Ann", "jeep-wrangler-jl", "?trail=k98&host=1"), code = await A.evaluate(() => window.__rh.net.code);
  check(await A.evaluate(() => { const h = window.__rh.game.hunted; return h.online && !h.rex && !h.core.veh && h.state === "wait"; }), "alone in the room nothing starts, and no computer T-Rex walks about"); const B = await driver("Bo", "t-rex", "?room=" + code.toLowerCase());
  check(await B.evaluate(() => window.__rh.game.hunted.rex && window.__rh.game.hunted.G.nooks.length) === await A.evaluate(() => window.__rh.game.hunted.G.nooks.length), "both have the same jungle"); const same = () => window.__rh.game.hunted.G.nooks.map(n => n.x.toFixed(2)).join(); check(await A.evaluate(same) === await B.evaluate(same), "to the last hiding place");
  const on = () => window.__rh.game.hunted.state === "run"; check(await wait(A, on, null, 40000) && await wait(B, on), "the hunt starts once there is a T-Rex and someone to hunt");
  check(await B.evaluate(() => window.__rh.game.hunted.hold > 0 && !!window.__rh.game.hunted.key.textContent.includes("Ambush")), "the T-Rex has to wait a moment");
  // lights out, and the other game knows
  await A.evaluate(() => window.__rh.game.hunted.press()); check(await wait(B, () => [...window.__rh.game.hunted.others.values()][0]?.lit === 0), "Bo's game knows Ann's lights are out"); if (SHOTS) await A.screenshot({ path: SHOTS + "/hunted-runner.jpg", type: "jpeg", quality: 85 });
  // the T-Rex, right behind her
  const go = async () => { const at = await A.evaluate(() => { const v = window.__rh.game.veh, h = v.heading(); return [v.p[0] - Math.sin(h) * 6.2, v.p[2] + Math.cos(h) * 6.2, h]; }); await B.evaluate(([x, z, h]) => { const g = window.__rh.game; g.hunted.hold = 0; g.veh.place(x, z, h); g.camYaw = h; }, at); await A.waitForTimeout(1500); await B.evaluate(() => window.__rh.game.hunt.go("bite")); };
  await go(); if (!await wait(A, () => window.__rh.game.hunted.core.health < 100, null, 3000)) await go();      // (the first may be lost while her game is still catching up with where the T-Rex has been put)
  check(await wait(A, () => window.__rh.game.hunted.core.health < 100, null, 6000), "its bite counts in Ann's own game", await A.evaluate(() => window.__rh.game.hunted.core.health.toFixed(0) + " left")); check(await wait(A, () => window.__rh.game.hunted.hush > 0.3), "the jungle falls silent round Ann"); check(await wait(A, () => { const h = window.__rh.game.hunted; return h.core.health < 100 && Math.abs(parseFloat(h.fill.style.width) - h.core.health) < 3; }, null, 5000), "and her bar shows it", await A.evaluate(() => { const h = window.__rh.game.hunted; return [h.core.health, h.fill.style.width, h.round, h.state].join(); })); if (SHOTS) { await A.screenshot({ path: SHOTS + "/hunted-bite.jpg", type: "jpeg", quality: 85 }); await B.screenshot({ path: SHOTS + "/hunted-rex.jpg", type: "jpeg", quality: 85 }); }
  // a weapon drives a friend's T-Rex off
  await A.evaluate(() => { const g = window.__rh.game; g.hunted.strike({ kind: "shell", veh: [...g.remotes.values()][0].veh, power: 1 }); }); check(await wait(B, () => window.__rh.game.hunted.hold > 4, null, 5000), "a shell stops the friend's T-Rex for a moment");
  await A.evaluate(() => { const c = window.__rh.game.hunted.core; c.health = 4; c.spared = 0; }); await go(); check(await wait(A, () => window.__rh.game.hunted.core.state === "caught", null, 6000), "and the last one is the end"); check(await wait(B, () => window.__rh.game.hunted.ended, null, 6000), "Bo is told");
  check(await wait(A, () => window.__rh.game.hunted.round === 2 && window.__rh.game.hunted.state === "run", null, 60000) && await wait(B, () => window.__rh.game.hunted.round === 2), "and there is another hunt after it"); check(await A.evaluate(() => window.__rh.game.hunted.core.health === 100 && !window.__rh.game.done), "with everybody whole again");
  // the short way through the trees, and the ferry
  check(await B.evaluate(() => { const g = window.__rh.game, h = g.hunted; h.hold = 0; h.cutT = 0; const r = [...g.remotes.values()][0].veh, [s] = h.G.of(r.p[0], r.p[2]); h.cut(); const [b] = h.G.of(g.veh.p[0], g.veh.p[2]); return b < s - 60 && h.cutT > 30; }), "a short cut brings the T-Rex out ahead of her");
  await A.evaluate(async () => { const g = window.__rh.game, [x, z, hx, hz] = g.hunted.G.at(1310, 0); await g.world.want(1310); g.veh.place(x, z, Math.atan2(-hx, hz)); }); check(await wait(A, () => window.__rh.game.hunted.core.boat !== "far") && await wait(B, () => window.__rh.game.world.cross.ferry.to === 1), "the ferry is called over, and the T-Rex sees it coming"); check(await wait(A, () => window.__rh.game.hunted.core.boat === "here", null, 50000), "it lands");
  await A.evaluate(() => { const g = window.__rh.game, f = g.world.cross.ferry; g.veh.place(f.x, f.z, Math.atan2(-f.ux, f.uz)); }); check(await wait(A, () => window.__rh.game.hunted.core.state === "safe", null, 20000) && await wait(B, () => window.__rh.game.hunted.ended), "aboard, across and safe, and Bo has lost");
  // the only one it was after leaves in the middle of a hunt: whoever comes next still gets one
  check(await wait(B, () => window.__rh.game.hunted.state === "run" && !window.__rh.game.hunted.ended, null, 60000), "a third hunt"); await A.context().close(); const C = await driver("Cy", "suzuki-jimny", "?room=" + code.toLowerCase()); check(await wait(C, on, null, 60000) && await wait(B, on), "Ann leaves in the middle of it, and Cy, who joins after her, is hunted too");
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Hunted online check passed."); process.exit(fails.length ? 1 : 0);
