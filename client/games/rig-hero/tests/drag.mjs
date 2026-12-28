// The drag strip (js/drag.js): one press of Line up is the next run, and nothing takes a rig off the line before it.
// node tests/drag.mjs      ("Drag strip check passed.")   PART=solo or friends for one part. (About a minute.)
// Solo: a whole run, Line up, the lights by themselves; a thumb left on the gas; the time machine caught in mid jump.
// Friends: two browsers in a room; one comes back in a new seat, so the lanes change over; a rig standing in the lane; a
// driver who never left the line.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const part = process.env.PART || "", web = await serve(); let bad = 0, hs, io;
const check = (ok, what, got) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (got !== undefined ? "  (" + JSON.stringify(got) + ")" : "")); if (!ok) bad++; return ok; };
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function driver(rig, query, name = "Ann") {
  const ctx = await b.newContext({ viewport: { width: 640, height: 400 } }), page = await ctx.newPage(); page.on("pageerror", e => check(false, rig + ": page error " + e.message));
  await page.addInitScript(([name, rig]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: [], gearMine: 1, settings: { quality: "low", sound: false } })), [name, rig]);
  await page.goto(web.url + query + "&hook=1&post=0&rig=" + rig); await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running && !__rh._loading, null, { timeout: 120000 });
  // the pedals are ours; `go` moves the game on by itself, as fast as it can
  await page.evaluate(() => { const g = __rh.game, D = g.drag, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 20 === 0) draw(); }; window.inp = {};
    __rh.hooks = { input: () => Object.assign({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }, window.inp) };
    window.go = async (s, inp, till) => { window.inp = inp; const run = g.running; g.running = false; for (let k = 0; k < s * 60 && !(till && till()); k++) { g.tick(1 / 60); if (k % 200 === 199) await new Promise(r => setTimeout(r, 0)); } if (run) { g.running = true; g.last = performance.now(); requestAnimationFrame(g._frame); } };
    window.see = () => ({ state: D.state, key: D.go.textContent, nose: +D.nose(g.veh).toFixed(2), lane: +D.side(g.veh.p).toFixed(1), cpu: g.convoy && !g.convoy.remote ? +D.nose(g.convoy.veh).toFixed(2) : null, t: +D.t.toFixed(1), et: D.me && D.me.et, foul: !!(D.me && D.me.foul), rt: D.me && D.me.rt }); });
  return page;
}
const online = s => s.nose > -0.5 && s.nose < 0.3;
async function solo() {
  const [P, T] = await Promise.all([driver("jeep-wrangler-jl", "?trail=k3"), driver("delorean", "?trail=k3")]);
  const r = await P.evaluate(async () => { const D = __rh.game.drag, o = {}; D.go.click(); await go(9, {}, () => D.t >= 0); await go(40, { drive: 1 }, () => D.me.et != null); await go(3, { brake: 1 }); o.done = see();
    D.go.click(); o.line = see(); await go(1, {}); o.wait = see(); await go(9, {}, () => D.t >= 0); o.green = see(); await go(40, { drive: 1 }, () => D.me.et != null); o.again = see();
    D.go.click(); await go(9, { drive: 1 }, () => D.t >= 0); o.thumb = see(); await go(1.5, { drive: 1 }); o.left = see();
    D.go.click(); await go(1, {}); await go(1, { drive: 1 }); o.jump = see(); await go(2.5, { drive: 1 }); o.back = see(); return o; });
  check(r.done.et > 5 && r.done.key === "Line up", "a run is timed and Line up is offered", r.done);
  check(online(r.line) && r.line.lane === 4.5 && Math.abs(r.line.cpu + 0.12) < 0.1, "Line up: both rigs are on the line, each in its own lane", r.line);
  check(r.line.state === "tree" && online(r.wait), "and the lights start by themselves", r.wait); check(online(r.green) && r.again.et > 5, "that run is timed too", r.again);
  check(online(r.thumb) && !r.thumb.foul && r.left.nose > 0.3 && r.left.rt > 0.3, "a thumb never lifted off the gas: the rig waits on the line and leaves late", [r.thumb, r.left]);
  check(r.jump.foul && r.back.state === "tree" && online(r.back), "gas pressed before the green is still a red light, and the lights run again", [r.jump, r.back]);
  const t = await T.evaluate(async () => { const g = __rh.game, D = g.drag, T = g.gadgets.tj, o = {}; if (!g.gadgets.on.circuits) g.gadgets.use("circuits"); await go(60, { drive: 1 }, () => T.state === "gone"); o.mid = T.state; D.go.click(); await go(3.5, {}, () => D.t > -0.5); o.line = see(); o.shown = g.model.root.visible; return o; });
  check(t.mid === "gone" && online(t.line) && t.shown, "Line up in the middle of a jump through time: the car stays on the line", t);
}
async function friends() {
  const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json")); process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
  const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io"); hs = http.createServer(); io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
  const at = "&server=" + encodeURIComponent("http://127.0.0.1:" + hs.address().port);
  const A = await driver("jeep-wrangler-jl", "?trail=k3&host=1" + at), code = await A.evaluate(() => __rh.game.net.code), B = await driver("ford-bronco", "?room=" + code + at, "Bo");
  const seen = async p => p.waitForFunction(() => { const l = [...__rh.game.remotes.values()]; return l.length === 1 && l[0] && l[0].seen; }, null, { timeout: 60000 }), see = p => p.evaluate(() => window.see()), rest = ms => A.waitForTimeout(ms);
  const start = async (p, q) => { await p.evaluate(() => { window.inp = {}; __rh.game.drag.go.click(); }); await rest(500); await q.evaluate(() => { window.inp = {}; const C = __rh.game.check; if (C && C.open) C.press(); }); await rest(700); };
  const apart = (x, y) => Math.abs(x.lane - y.lane) > 4; await seen(A); await seen(B); await rest(1200); let a = await see(A), c = await see(B); check(online(a) && online(c) && apart(a, c), "two friends stand on the line side by side", [a, c]);
  // the host comes back in a new seat, as after a change of rig or a dropped connection: the order of the seats, and so the lanes, turn over. The friend is parked where the host's lane now is.
  await B.evaluate(() => { const D = __rh.game.drag; D.state = "done"; }); await A.evaluate(() => { __rh.game.net.sock.io.engine.close(); }); await A.waitForFunction(() => { const n = __rh.game.net; return n.up && n.you !== "d1"; }, null, { timeout: 30000 }); await seen(A); await seen(B); await rest(500);
  await A.evaluate(() => { const D = __rh.game.drag; D.state = "done"; D.go.click(); }); await rest(1800); a = await see(A); c = await see(B); check(online(a) && Math.abs(Math.abs(a.lane) - 4.5) < 0.3, "the host lines up where the friend is parked: nobody is pushed off the line", [a, c]);
  await B.evaluate(() => { const C = __rh.game.check; if (C && C.open) C.press(); else __rh.game.drag.go.click(); }); await rest(1000); a = await see(A); c = await see(B);
  check([a, c].every(s => online(s) && (s.state === "tree" || s.state === "run")) && apart(a, c), "both set: the lights run for both, each in a lane of its own", [a, c]);
  // one drives, the other never leaves the line; then the first lines up again
  await Promise.all([A, B].map(p => p.waitForFunction(() => __rh.game.drag.t >= 0, null, { timeout: 60000 }))); await A.evaluate(() => go(30, { drive: 1 }, () => __rh.game.drag.me.et != null)); await B.evaluate(() => go(20, {}, () => __rh.game.drag.t > 10.5)); await start(A, B); a = await see(A); c = await see(B);
  check([a, c].every(s => online(s) && (s.state === "tree" || s.state === "run") && s.t < 3) && apart(a, c), "a friend who never left the line is in the next run, not still in the last", [a, c]);
}
try { await Promise.all([part !== "friends" && solo(), part !== "solo" && friends()]); } catch (e) { check(false, e.message.slice(0, 300)); }
await b.close(); web.close && web.close(); if (io) io.close(); if (hs) hs.close();
console.log(bad ? bad + " failed." : "Drag strip check passed."); process.exit(bad ? 1 : 0);
