// node tests/ape-online.mjs : two in a city online, one the giant ape (or RIG=caldera, the dragon): the other sees it upright, sees it climb a building and stand on the roof. Runs the real room code
// (server/rigRooms.ts); needs the repo's `npm ci`. SHOTS=<dir> keeps pictures. Prints "Ape online check passed."
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, SHOTS = process.env.SHOTS, ID = process.env.RIG || "tamarack", FLIES = ID === "caldera";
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
  const A = await driver("Ann", ID, "?trail=k20&host=1"), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "jeep-wrangler-jl", "?room=" + code.toLowerCase());
  const other = () => { const r = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; if (!r || !r.seen) return null; const v = r.veh, F = v.tracks, g = window.__rh.game; return F.climb ? { on: F.on, cling: F.cling, two: F.two, y: v.p[1], up: v.p[1] - v.cgH - g.world.height(v.p[0], v.p[2]), feet: F.feet.map(f => f.y - (v.p[1] - v.cgH)), p: [v.p[0], v.p[2]] } : null; };
  check(await wait(B, other), "Bo sees the ape, in a city it can climb");
  const at = await A.evaluate(() => { const g = window.__rh.game, v = g.veh, C = v.tracks.climb, S = C.sites; for (const b of [...new Set([...S.grid.values()].flat())].filter(q => q.b && q.edges).sort((a, b) => Math.hypot(a.x0 - v.p[0], a.z0 - v.p[2]) - Math.hypot(b.x0 - v.p[0], b.z0 - v.p[2]))) for (const e of b.edges) { const q = d => [e.x + e.dx / 2 + e.nx * d, e.z + e.dz / 2 + e.nz * d], [x, z] = q(9), y = g.world.height(x, z), r = S.rim(e, 0.5) - y; if (e.L < 14 || r < 18 || r > 30 || b.bottom > y) continue; C._at(x, z); let ok = true; for (let d = 0.5; d < 24 && ok; d++) { const t = q(d); if (C.roof(t[0], t[1], 1e9) > -1e8) ok = false; } if (!ok) continue; const a = Math.atan2(-e.nx, e.nz); window.__go = 1; const I = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }; window.__rh.hooks.input = () => { const k = window.__go; return { ...I, go: { x: Math.sin(a) * k, z: -Math.cos(a) * k, face: a, nose: true }, stick: { m: k, to: a, rel: 0 } }; }; v.place(x, z, a); return [...q(24), a, r]; } });
  await B.evaluate(([x, z, a]) => window.__rh.game.veh.place(x, z, a), at);
  const mine = () => { const v = window.__rh.game.veh, F = v.tracks; return { on: F.on, mode: F.climb.mode, y: v.p[1], up: v.p[1] - v.cgH - window.__rh.game.world.height(v.p[0], v.p[2]) }; };
  check(await wait(A, () => { const v = window.__rh.game.veh; return v.tracks.climb.mode === "wall" && v.p[1] - v.cgH - window.__rh.game.world.height(v.p[0], v.p[2]) > 7; }, null, 60000), "Ann climbs"); await A.evaluate(() => { window.__go = 0; }); await A.waitForTimeout(2500);
  const a = await A.evaluate(mine), b2 = await B.evaluate(other); check(a.on && b2.on && b2.cling > 0.9 && (b2.two || FLIES) && Math.abs(a.y - b2.y) < 0.4 && Math.max(...b2.feet) > 7, "Bo sees it holding on to the wall at the same height, hands over its head", a.y.toFixed(1) + " and " + b2.y.toFixed(1) + " m, hands " + Math.max(...b2.feet).toFixed(1) + " m over its soles"); if (SHOTS) await B.screenshot({ path: SHOTS + "/ape-online-wall.jpg", type: "jpeg", quality: 88 });
  await A.evaluate(() => { window.__go = 1; }); check(await wait(A, r => { const v = window.__rh.game.veh; return !v.tracks.on && v.p[1] - v.cgH - window.__rh.game.world.height(v.p[0], v.p[2]) > r - 4; }, at[3], 60000), "Ann is on the roof"); await A.evaluate(() => { window.__go = 0; }); await A.waitForTimeout(3000);
  const c = await A.evaluate(mine), d = await B.evaluate(other); check(!c.on && !d.on && d.cling < 0.1 && (d.two || FLIES) && Math.abs(c.y - d.y) < 0.4 && d.feet.slice(2).every(q => Math.abs(q) < 1), "Bo sees it standing on the roof, feet on it", "feet " + d.feet.slice(2).map(q => q.toFixed(2)).join(" and ") + " m from its soles"); if (SHOTS) await B.screenshot({ path: SHOTS + "/ape-online-roof.jpg", type: "jpeg", quality: 88 });
  if (FLIES) { await A.evaluate(() => { const was = window.__rh.hooks.input; window.__rh.hooks.input = () => ({ ...was(), climb: 1 }); }); await A.waitForTimeout(2500); const sky = () => { const v = (window.__rh.game.rig.id === "caldera" ? window.__rh.game.veh : [...window.__rh.game.remotes.values()].filter(Boolean)[0].veh), f = v.tracks.flap; return { open: f.open, n: f.n, y: v.p[1] }; }, [e, f] = await Promise.all([A.evaluate(sky), B.evaluate(sky)]);
    check(f.open > 0.9 && f.n > 0 && Math.abs(e.y - f.y) < 4, "Bo sees it fly, wings beating", f.y.toFixed(1) + " and " + e.y.toFixed(1) + " m, " + f.n + " beats"); await A.evaluate(() => window.__rh.game.veh.tool.press("fire")); check(await wait(B, () => { const r = [...window.__rh.game.remotes.values()].filter(Boolean)[0], g = window.__rh.game; return r.veh.tool.act && r.veh.tool.act.id === "fire" && g.hunt.drake && g.hunt.drake.fl.g.instanceCount > 10; }, null, 6000), "Bo sees it breathe fire"); if (SHOTS) await B.screenshot({ path: SHOTS + "/dragon-online.jpg", type: "jpeg", quality: 88 }); }
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Ape online check passed."); process.exit(fails.length ? 1 : 0);
