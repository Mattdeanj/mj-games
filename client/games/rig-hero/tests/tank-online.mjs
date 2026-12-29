// Two browsers in one online room, one of them in the tank: the friend sees the turret turn and the tracks run, hears of the
// shot, and is thrown by it. node tests/tank-online.mjs [trail] [picture.png]      ("Tank online check passed.")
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
const { chromium } = pw.default || pw, [trail = "t34", shot = ""] = process.argv.slice(2), ARMED = process.env.RIG || "m1-abrams";      // RIG=ibex-walker: the same with the walker and its lasers; RIG=apache: with the helicopter, its rockets and its chin gun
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
  const seen = () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!(o && o.seen); };
  check(await wait(A, seen) && await wait(B, seen), "they see each other");
  check(await B.evaluate(id => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return o.rig.id === id && !!o.veh.gun && !!o.model.turret; }, ARMED), "the friend sees a tank with a gun");
  // the friend stands 20 to 40 m off to the tank's right front or left front, where nothing is in the way; the tank aims at them
  const at = await A.evaluate(() => { const g = window.__rh.game, v = g.veh, w = g.world; let best = null;
    for (let a = 0.5; a < 1.6; a += 0.1) for (const k of [1, -1]) for (let d = 20; d < 40; d += 4) { const h = v.heading() + a * k, x = v.p[0] + Math.sin(h) * d, z = v.p[2] - Math.cos(h) * d, y0 = v.p[1] + 1, y1 = w.height(x, z) + 0.9; let room = Math.abs(Math.atan((y1 - y0) / d)) < 0.15 ? 9 : -9; const n = [0, 0, 0]; w.normal(x, z, n); if (n[1] < 0.95) room = -9;
      for (let t = 0.2; t < 0.93; t += 0.04) room = Math.min(room, y0 + (y1 - y0) * t - w.height(v.p[0] + (x - v.p[0]) * t, v.p[2] + (z - v.p[2]) * t)); if (!best || room > best[3]) best = [x, z, h, room]; } return best; });
  await B.evaluate(([x, z, h]) => window.__rh.game.veh.place(x, z, h + 1.5), at); await B.waitForTimeout(1200);
  if (ARMED === "apache") {      // up first: a friend sees it rise, the rotor turning, both weapons at work, and the wind-up of a landing
    await A.evaluate(() => { window.__fly = { x: 0, z: 0, up: 1 }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, way: { x: 0, y: 0 }, climb: window.__fly.up }) }; }); await A.waitForTimeout(2500); await A.evaluate(() => { window.__fly.up = 0; }); await A.waitForTimeout(2500);
    const see = await B.evaluate(() => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return [o.veh.p[1] - o.veh.world.height(o.veh.p[0], o.veh.p[2]), o.veh.tracks.up, o.veh.p[1]]; }), own = await A.evaluate(() => window.__rh.game.veh.p[1]); check(see[0] > 4 && Math.abs(see[2] - own) < 0.5, "the helicopter is up on both screens", see.map(q => +q.toFixed ? q.toFixed(1) : q).join(", "));
    const r0 = await B.evaluate(() => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; let q; o.model.root.traverse(m => { if (m.name === "Rotor") q = m; }); window.__rot = q; return q ? q.rotation.y : null; }); await B.waitForTimeout(700); const r1 = await B.evaluate(() => window.__rot && window.__rot.rotation.y); check(r0 !== null && r0 !== r1, "its rotor turns on the friend's screen");
    await B.evaluate(() => { const c = window.__rh.game.cannon, V = c.volley.bind(c); window.__v = { chin: 0, hydra: 0 }; c.volley = (by, id) => { window.__v[id]++; return V(by, id); }; });
    for (const [i, id] of [[0, "hydra"], [1, "chin"]]) { await A.evaluate(i => { const S = window.__rh.game.sight; S.list[i].touch = true; S.press(i); }, i); await A.waitForTimeout(1800); await A.evaluate(i => { window.__rh.game.sight.list[i].touch = false; }, i); await B.waitForTimeout(1500); const n = await B.evaluate(() => ({ ...window.__v })); await B.waitForTimeout(900); const m = await B.evaluate(() => ({ ...window.__v })); check(n[id] > 1 && m[id] === n[id] && (i || !n.chin), "the friend sees the " + (i ? "chin gun" : "rockets") + ", and sees them stop", JSON.stringify(n)); }
    if (shot) await B.screenshot({ path: shot }); check(!errs.length, "no page errors", errs.join("\n")); await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Tank online check passed."); process.exit(fails.length ? 1 : 0);
  }
  await A.evaluate(() => { const g = window.__rh.game, o = [...g.remotes.values()].filter(Boolean)[0]; g.cannon.look = () => [...o.veh.p, o.veh]; });
  await A.waitForTimeout(2500);
  const yaw = await A.evaluate(() => window.__rh.game.veh.gun.yaw), yb = await B.evaluate(() => [...window.__rh.game.remotes.values()].filter(Boolean)[0].veh.gun.yaw);
  check(Math.abs(yaw) > 0.35 && Math.abs(yaw - yb) < 0.08, "the turret turns on both screens", yaw.toFixed(2) + " and " + yb.toFixed(2) + " rad");
  await B.evaluate(() => { const g = window.__rh.game, v = g.veh, p0 = [...v.p], t = g.tick.bind(g); window.__far = 0; window.__blast = 0; const l = g.cannon._land.bind(g.cannon); g.cannon._land = (s, e) => { window.__blast++; window.__at = [...e.p.map((q, i) => q - v.p[i]), !!e.veh]; l(s, e); }; g.tick = dt => { t(dt); window.__far = Math.max(window.__far, Math.hypot(v.p[0] - p0[0], v.p[1] - p0[1], v.p[2] - p0[2])); }; });
  await A.evaluate(() => window.__rh.game.cannon.press());
  const hit = await wait(B, () => window.__far > 1.5, null, 15000), far = await B.evaluate(() => [window.__far, window.__blast]);
  check(hit && far[1] === 1, "the shell lands on the friend's screen, once, and throws their Jeep", far[0].toFixed(1) + " m, " + far[1] + " blast, " + JSON.stringify(await B.evaluate(() => window.__at)));
  check(await A.evaluate(() => Math.abs(window.__rh.game.veh.gun.n) === 1), "one round fired");
  // its machine gun: streaks and dust on the friend's screen for as long as it is held
  await B.evaluate(() => { const c = window.__rh.game.cannon, r = c._round.bind(c); window.__mg = 0; c._round = (...a) => { window.__mg++; const h = r(...a); window.__lit = Math.max(window.__lit || 0, c.sparks.filter(f => f.t > 0 && f.m.visible).length); return h; }; });
  await A.evaluate(() => { const S = window.__rh.game.sight; S.list[1].touch = true; S.press(1); });
  check(await wait(B, () => window.__mg > 5, null, 15000), "the friend sees the machine gun firing"); check(await B.evaluate(() => window.__lit > 0), "and its muzzle flash"); await A.evaluate(() => { window.__rh.game.sight.list[1].touch = false; }); await B.waitForTimeout(1500);
  const n1 = await B.evaluate(() => window.__mg); await B.waitForTimeout(1200); check(await B.evaluate(() => window.__mg) === n1, "and stopping", n1 + " rounds seen");
  // the walker's third weapon: one press, one grenade on both screens, and it bursts near the same place on both
  if (ARMED === "ibex-walker") {
    for (const p of [A, B]) await p.evaluate(() => { const c = window.__rh.game.cannon, L = c.lob.bind(c), U = c.burst.bind(c); window.__g = { up: 0, at: null }; c.lob = v => { window.__g.up++; return L(v); }; c.burst = (q, o) => { window.__g.at = [...q]; return U(q, o); }; });
    await A.evaluate(() => { const S = window.__rh.game.sight; S.press(2); }); const both = await wait(A, () => !!window.__g.at, null, 15000) && await wait(B, () => !!window.__g.at, null, 15000), a = await A.evaluate(() => window.__g), b = await B.evaluate(() => window.__g);
    check(both && a.up === 1 && b.up === 1 && Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) < 6, "a grenade is seen on both screens, once, and bursts in the same place", JSON.stringify([a.up, b.up]) + ", " + (both ? Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]).toFixed(1) : "?") + " m apart"); await A.waitForTimeout(600);
  }
  if (shot) { await B.waitForTimeout(500); await B.screenshot({ path: shot }); }
  // the Tumbler's rockets and mines travel the same way, as blasts (js/remote.js): the friend's own turn to fire, at the tank and then at bare ground
  const gone = await A.evaluate(() => { const g = window.__rh.game; window.__n = 0; const b = g.cannon.burst.bind(g.cannon); g.cannon.burst = (...a) => { window.__n++; window.__size = a[1].size; b(...a); }; return [...g.veh.p]; });
  await B.evaluate(p => { const v = window.__rh.game.veh; v.blasts = { n: 0, p: [0, 0, 0], size: 1 }; setTimeout(() => { v.blasts.n = 1; v.blasts.p = [p[0] + 3, p[1] - 1, p[2]]; v.blasts.size = 0.35; }, 700); }, gone);
  check(await wait(A, () => window.__n === 1 && Math.abs(window.__size - 0.35) < 0.01, null, 10000), "a Tumbler's blast is seen by its friends, once, at its own size");
  // and a rocket can be watched on its way: up when they say it has gone, away when they say where it burst
  // (watched frame by frame: on a slope it can be down again a quarter of a second later, between two looks from out here)
  await A.evaluate(() => { const g = window.__rh.game, t = g.tick.bind(g), S = new Set(); window.__up = [0, 0]; g.tick = dt => { t(dt); for (const q of g.cannon.sent) { S.add(q.r); window.__up = [S.size, Math.max(window.__up[1], q.r.t)]; } }; });
  await B.evaluate(() => { const v = window.__rh.game.veh; v.sight = { yaw: 0, el: 0.2, far: 90, aim: null, off: false }; v.launched = 1; });
  check(await wait(A, () => window.__up[0] === 1 && window.__up[1] > 0.1, null, 10000), "a friend's rocket is seen flying"); await B.evaluate(p => { const v = window.__rh.game.veh; v.blasts.size = 1; v.blasts.p = [p[0] + 30, p[1] - 1, p[2]]; v.blasts.n = 2; }, gone);
  check(await wait(A, () => window.__n === 2 && !window.__rh.game.cannon.sent.length, null, 10000), "and is gone where it bursts"); check(await A.evaluate(() => window.__up[0]) === 1, "and it was one rocket, not two");
  // and backwards: the friend changes nothing for the tank, whose tracks run on the friend's screen as it drives
  const r0 = await B.evaluate(() => [...window.__rh.game.remotes.values()].filter(Boolean)[0].veh.tracks.run[0]); await A.evaluate(() => { window.__rh.hooks = { input: () => ({ drive: 0.4, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });
  check(await wait(B, r => Math.abs([...window.__rh.game.remotes.values()].filter(Boolean)[0].veh.tracks.run[0] - r) > 1, r0, 20000), "the tracks run on the friend's screen");
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Tank online check passed."); process.exit(fails.length ? 1 : 0);
