// Friends in one online room, one of them in the excavator: they see its arm move and the same ground dug, somebody who comes later gets all of it, a friend's rig is
// picked up and thrown in its own game, and the bulldozer's cut is there for everybody. node tests/digger-online.mjs [trail] [picture.png]      ("Digger online check passed.")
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
const { chromium } = pw.default || pw, [trail = "t34", shot = ""] = process.argv.slice(2);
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
  const A = await driver("Ann", "excavator", "?trail=" + trail + "&host=1"), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "jeep-wrangler-jl", "?room=" + code.toLowerCase());
  const seen = () => { const o = [...window.__rh.game.remotes.values()].filter(Boolean)[0]; return !!(o && o.seen); }, other = () => [...window.__rh.game.remotes.values()].filter(Boolean)[0];
  check(await wait(A, seen) && await wait(B, seen), "they see each other");
  // on soft ground near the start, with room to dig: the nearest place where all that lies ahead of the rig can be dug (this trail is half bare rock, which cannot)
  const soft = await A.evaluate(() => {
    const g = window.__rh.game, v = g.veh, w = g.world, h = v.heading(), s = Math.sin(h), c = Math.cos(h), ok = (x, z) => ![1, 8, 9].includes(w.surface(x, z)); let best = [0];
    for (let r = 6; r <= 30; r += 2) for (let a = 0; a < 16; a++) { const x = v.p[0] + Math.sin(a * Math.PI / 8) * r, z = v.p[2] + Math.cos(a * Math.PI / 8) * r; let n = 0; for (let i = -4; i <= 4; i++) for (let q = 2; q <= 9; q++) n += ok(x + s * q + i * c, z - c * q + i * s) ? 1 : 0; if (n > best[0]) best = [n, x, z]; }
    v.place(best[1], best[2], h); g._sit = 1; return best[0] / 72;
  }); check(soft > 0.9, "there is soft ground to dig", (soft * 100).toFixed(0) + "% of it"); await A.waitForTimeout(1500);
  const dig = () => A.evaluate(async () => { const g = window.__rh.game, T = g.veh.tool, until = f => new Promise(r => { const t0 = performance.now(), k = setInterval(() => { if (f() || performance.now() - t0 > 12000) { clearInterval(k); r(); } }, 30); }); T.scoop(); await until(() => !T.busy); const took = T.load; g.camYaw += 1.1; await new Promise(r => setTimeout(r, 1500)); T.scoop(); await until(() => !T.busy); g.camYaw -= 1.1; await new Promise(r => setTimeout(r, 1200)); return took; });
  const took = await dig(); check(took > 0.5, "Ann digs", took.toFixed(2) + " m³"); await A.waitForTimeout(1500);
  const sheet = () => { const W = window.__rh.game.world.works, o = {}; if (W) for (const s of W.sq.values()) s.d.forEach((d, i) => { if (Math.abs(d) > 0.02) o[s.si + "," + s.sj + "," + i] = d; }); return o; }, same = (a, b) => { const k = new Set([...Object.keys(a), ...Object.keys(b)]); let top = 0; for (const q of k) top = Math.max(top, Math.abs((a[q] || 0) - (b[q] || 0))); return [k.size, top]; };
  let [n, off] = same(await A.evaluate(sheet), await B.evaluate(sheet)); check(n > 15 && off < 0.04, "Bo has the same hole and heap", n + " spots, " + (off * 100).toFixed(1) + " cm off at most");
  const pose = v => { const T = v.tool; return [T.yaw, T.x, T.y, T.curl]; }, pa = await A.evaluate("(" + pose + ")(window.__rh.game.veh)"), pb = await B.evaluate("(" + pose + ")([...window.__rh.game.remotes.values()].filter(Boolean)[0].veh)"); check(pa.every((x, i) => Math.abs(x - pb[i]) < 0.12), "and sees the arm where it is", pa.map(x => x.toFixed(2)) + " and " + pb.map(x => x.toFixed(2)));
  const C = await driver("Cy", "bulldozer", "?room=" + code.toLowerCase()); await wait(C, seen); await C.waitForTimeout(2500); [n, off] = same(await A.evaluate(sheet), await C.evaluate(sheet)); check(n > 15 && off < 0.04, "Cy, who comes later, gets it all", n + " spots, " + (off * 100).toFixed(1) + " cm");
  // Bo's rig is taken by the bucket
  const spot = await A.evaluate(() => { const g = window.__rh.game, v = g.veh, a = g.sightLine(); return [v.p[0] + Math.sin(a) * 7.5, v.p[2] - Math.cos(a) * 7.5, a + 1.2]; }); await B.evaluate(([x, z, h]) => window.__rh.game.veh.place(x, z, h), spot); await A.waitForTimeout(1500);
  await B.evaluate(() => { const g = window.__rh.game, v = g.veh, y0 = v.p[1], x = v.p[0], z = v.p[2], t = g.tick.bind(g); window.__hi = 0; window.__far = 0; g.tick = dt => { t(dt); window.__hi = Math.max(window.__hi, v.p[1] - y0); window.__far = Math.max(window.__far, Math.hypot(v.p[0] - x, v.p[2] - z)); }; });
  const grab = await A.evaluate(async () => { const g = window.__rh.game, T = g.veh.tool; const what = T.scoop(); for (let i = 0; i < 120 && T.mode !== "hold" && T.busy; i++) await new Promise(r => setTimeout(r, 30)); return [what, T.mode]; }); await wait(B, () => window.__hi > 1.5, null, 4000); const up = await B.evaluate(() => window.__hi); check(grab[0] === "grab" && up > 1.5, "the bucket lifts Bo's rig in Bo's own game", grab + ", " + up.toFixed(1) + " m"); if (shot) await B.screenshot({ path: shot });
  await A.evaluate(() => window.__rh.game.veh.tool.scoop()); await A.waitForTimeout(3000); const far = await B.evaluate(() => window.__far); check(far > 6, "and throws it", far.toFixed(0) + " m");
  // the blade of Cy's bulldozer, as Ann sees it
  await C.evaluate(() => { window.__rh.game.veh.tool.want = 0.4; }); await C.waitForTimeout(1800); const blade = await A.evaluate(() => [...window.__rh.game.remotes.values()].filter(r => r && r.rig.blade)[0].veh.tool.at), own = await C.evaluate(() => window.__rh.game.veh.tool.at); check(Math.abs(blade - own) < 0.05 && own < 0.9, "a friend sees the blade where it is", blade.toFixed(2) + " and " + own.toFixed(2) + " m");      // (it is held over the ground ahead, so how high it is over its own tracks depends on the place)
} catch (e) { check(false, "stopped: " + e.message.split("\n")[0]); }
check(!errs.length, "no page errors", errs.join("\n"));
await b.close(); io.close(); hs.close(); web.close(); console.log(fails.length ? fails.length + " failed" : "Digger online check passed."); process.exit(fails.length ? 1 : 0);
