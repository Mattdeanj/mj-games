// The Playground with a friend online: hosted, joined by code, the friend set down beside the host wherever they are, and the
// things that move (the teeter-totter, the crush cars) the same on both screens.
// node tests/playground-online.mjs      ("Playground online check passed.")      Needs the repo's `npm ci`.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + JSON.stringify(more) + ")" : "")); if (!ok) bad++; return ok; };
const wait = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
async function driver(name, rig, query) {
  const page = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(); page.on("pageerror", e => check(false, name + ": page error " + e.message));
  await page.addInitScript(([name, rig]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: ["tow-strap"], gearMine: 1, settings: { quality: "low", sound: false, units: "mi" } })), [name, rig]);
  await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent("http://127.0.0.1:" + hs.address().port));
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
  await page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 12 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });
  return page;
}
const at = p => p.evaluate(() => { const g = window.__rh.game; return { p: [...g.veh.p], up: g.veh.upY, others: [...g.remotes.values()].filter(r => r && r.seen).map(r => [...r.veh.p]), tilt: g.play.tt.s, flat: g.play.cars.filter(c => c.q >= 1).length }; });
const go = (p, id) => p.evaluate(id => { const P = window.__rh.game.play; P.goTo(P.spots.findIndex(s => s.id === id)); }, id), gap = (a, c) => Math.hypot(a[0] - c[0], a[2] - c[2]);
try {
  const A = await driver("Ann", "jeep-wrangler-jl", "?trail=p1&host=1"), code = await A.evaluate(() => window.__rh.net.code); check(/^[A-Z]{4}$/.test(code), "the Playground can be hosted", code);
  await go(A, "teeter"); await wait(A, () => { const g = window.__rh.game; return g.world.groundIn(g.veh.p[0], g.veh.p[2], 30); }); await A.waitForTimeout(2500);
  const B = await driver("Bo", "ford-bronco", "?room=" + code); check(await wait(B, () => { const r = [...window.__rh.game.remotes.values()][0]; return r && r.seen && !window.__rh.game.joinAt; }), "a friend joins it"); await B.waitForTimeout(2500);
  let a = await at(A), c = await at(B); check(gap(a.p, c.p) > 5 && gap(a.p, c.p) < 30 && c.up > 0.9, "and is set down upright near the host, who had driven off to an obstacle", +gap(a.p, c.p).toFixed(1));
  // each obstacle in turn: the friend presses Jump and comes out beside the host, on its wheels and not in the lake
  const ids = await A.evaluate(() => window.__rh.game.play.spots.map(s => s.id)), miss = [];
  for (const id of ids) {
    await go(A, id); await A.waitForTimeout(700); await wait(B, ([x, z]) => { const r = [...window.__rh.game.remotes.values()][0]; return Math.hypot(r.veh.p[0] - x, r.veh.p[2] - z) < 4; }, await A.evaluate(() => { const v = window.__rh.game.veh; return [v.p[0], v.p[2]]; }), 5000);
    await B.evaluate(() => { const g = window.__rh.game; g.convoy = [...g.remotes.values()][0]; g.jumpT = null; g.play.jumpTo(g.convoy); }); await B.waitForTimeout(700); a = await at(A); c = await at(B); const d = gap(a.p, c.p); if (d < 4 || d > 60 || c.up < 0.75) miss.push([id, +d.toFixed(1), +c.up.toFixed(2)]);
  }
  check(!miss.length, "Jump works at all " + ids.length + " spots", miss.length ? miss : null);
  // the teeter-totter lies the same way on both screens
  for (const side of [5, -5]) { await A.evaluate(s => { const P = window.__rh.game.play; P._put(-33, P.tt.zc + s, 0); }, side); await A.waitForTimeout(6000); a = await at(A); c = await at(B); check(Math.sign(a.tilt) === Math.sign(side) && Math.abs(a.tilt - c.tilt) < 0.03, "the teeter-totter tips the same way for both", [+a.tilt.toFixed(3), +c.tilt.toFixed(3)]); }
  // the crush cars flattened by one are flat for the other, who gets no credit for it
  await A.evaluate(() => { const g = window.__rh.game, P = g.play; for (const c of P.cars) for (let k = 0; k < 60; k++) { const w = g.veh.wheels; w[0].contact = true; w[0].cx = -33; w[0].cz = c.zc; P._scores(1 / 60); } }); a = await at(A);
  check(a.flat === 8, "the host flattens the cars", a.flat);
  await B.evaluate(() => { const g = window.__rh.game, P = g.play, r = [...g.remotes.values()][0]; g.running = false; r.veh.p[0] = -33; for (const c of P.cars) for (let k = 0; k < 60; k++) { const w = r.veh.wheels; w[0].contact = true; w[0].cx = -33; w[0].cz = c.zc; P._scores(1 / 60); } }); c = await at(B);
  check(c.flat === 8, "they are flat on the friend's screen too", c.flat); check(await B.evaluate(() => { const P = window.__rh.game.play; return !P._crushed; }), "and the friend is not credited with it");
} catch (e) { check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); io.close(); hs.close(); if (bad) { console.log(bad + " Playground online check(s) failed."); process.exit(1); } console.log("Playground online check passed."); process.exit(0);
