// node tests/ruin-online.mjs : what weapons break is broken for everybody in a room, and for whoever comes later (js/ruin-link.js). Runs the real room code (server/rigRooms.ts); needs
// the repo's `npm ci`. Prints "Ruin online check passed."
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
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
  const A = await driver("Ann", "m1-abrams", "?trail=k20&host=1"), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "jeep-wrangler-jl", "?room=" + code.toLowerCase());
  const seen = () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!(o && o.seen); }; check(await wait(A, seen) && await wait(B, seen), "they see each other");
  const did = await A.evaluate(() => { const g = window.__rh.game, v = g.veh, C = g.city, Q = g.ruin; Q._near(0, 0, 1); const near = k => C.loose.filter(o => o.kind === k).sort((a, b) => Math.hypot(a.x - v.p[0], a.z - v.p[2]) - Math.hypot(b.x - v.p[0], b.z - v.p[2]))[0], t = near("tree"), c = near("car"); Q._break(t, [1, 0, 0]); Q._hurt(c, 999, [1, 0, 0]); Q._break(C.fences[2], [1, 0, 0]);
    const L = C.blocks.filter(o => !(o.b.m > 0) && o.area > 200 && o.area < 900 && o.eave - o.g1 > 6 && o.eave - o.g1 < 16).sort((a, b) => Math.hypot(a.cx - v.p[0], a.cz - v.p[2]) - Math.hypot(b.cx - v.p[0], b.cz - v.p[2])), [one, two] = L, hit = o => { const w = o.walls.reduce((a, b) => b.l > a.l ? b : a); Q._strike(o, [(w.ax + w.bx) / 2 + w.nx * 0.3, w.y0 + 3, (w.az + w.bz) / 2 + w.nz * 0.3], 130); }; hit(one); for (let i = 0; i < 20 && !two.gone; i++) hit(two); const m = C.traffic.cars.filter(c => c.on).sort((a, b) => Math.hypot(a.x - v.p[0], a.z - v.p[2]) - Math.hypot(b.x - v.p[0], b.z - v.p[2]))[0]; Q.struck(m, 999, [1, 0, 0], v); const o = Q.drove[0]; return { m: [o.x, o.z, o.n], t: C.loose.indexOf(t), c: C.loose.indexOf(c), one: one.i, two: two.i, hp: one.hp }; });
  const same = d => { const g = window.__rh.game, C = g.city, one = C.blocks[d.one], two = C.blocks[d.two]; const o = g.ruin.drove[0]; return o && !o.gone && o.kind === "wreck" && Math.hypot(o.x - d.m[0], o.z - d.m[1]) < 0.2 && o.n === d.m[2] && C.traffic.wrecks.length === 1 && C.loose[d.t].gone && C.loose[d.c].kind === "wreck" && C.fences[2].gone && two.gone && one.hp < one.full && Math.abs(one.hp - d.hp) < 3 && one.holes.size === 1 && g.world.heaps && g.world.heaps.at(two.cx, two.cz) > 0; };
  check(await wait(B, same, did, 15000), "what Ann's weapons broke is broken for Bo", await B.evaluate(d => { const C = window.__rh.game.city; return JSON.stringify([C.loose[d.t].gone, C.loose[d.c].kind, C.blocks[d.one].hp, d.hp, C.blocks[d.two].gone]); }, did));
  const C = await driver("Cy", "jeep-wrangler-jl", "?room=" + code.toLowerCase()); check(await wait(C, same, did, 60000), "and for Cy, who came later", await C.evaluate(d => { const g = window.__rh.game, C = g.city; return JSON.stringify([C.loose[d.t].gone, C.loose[d.c].kind, C.fences[2].gone, C.blocks[d.one].hp, d.hp, C.blocks[d.one].holes && C.blocks[d.one].holes.size, C.blocks[d.two].gone, g.ruin.link && g.ruin.link.wait, g.ruin.link.asks, g.net.you, g.net.drivers.length]); }, did)); check(await C.evaluate(() => !window.__rh.game.ruin.falls.length && !window.__rh.game.ruin.sinks.length), "without watching it happen again");
  // Ann runs into a parked car: for Bo it is gone from the kerb, and lies where it lies for her
  const rm = await A.evaluate(() => { const g = window.__rh.game, v = g.veh, Q = g.ruin, L = g.city.loose, o = L.filter(o => o.kind === "car" && !o.gone).sort((a, b) => Math.hypot(a.x - v.p[0], a.z - v.p[2]) - Math.hypot(b.x - v.p[0], b.z - v.p[2]))[0]; Q.rammed(v, [o.dots[0][0], o.dots[0][1], 25], 20, 0); const w = Q.drove[Q.drove.length - 1]; return { i: L.indexOf(o), gone: o.gone, n: Q.drove.length, x: w.x, z: w.z }; });
  check(rm.gone && rm.n === 2 && await wait(B, d => { const g = window.__rh.game, w = g.ruin.drove[1]; return g.city.loose[d.i].gone && !!w && Math.hypot(w.x - d.x, w.z - d.z) < 0.2; }, rm, 15000), "a parked car that Ann ran into is knocked away for Bo too", JSON.stringify(rm));
  // Bo's game does not count what Ann's shell does by itself: her own game says so
  const n = await B.evaluate(() => { const g = window.__rh.game, r = [...g.remotes.values()].filter(Boolean).find(q => q.rig.id === "m1-abrams"), t = g.city.loose.find(o => o.kind === "tree" && !o.gone); g.guns()._land({ by: r.veh, v: [1, 0, 0] }, { p: [t.x + 0.5, t.y + 1, t.z], veh: null, at: null }, 1); return !t.gone; }); check(n, "a friend's shell breaks nothing until their game says so");
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Ruin online check passed."); process.exit(fails.length ? 1 : 0);
