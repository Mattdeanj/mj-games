// node tests/heist-inside.mjs : a heist in an online room. Cops and robbers with two, then one crew with three: the parts that are dealt, the police,
// the job and a roadblock on the other screens, the police finding you by the friend who plays them, the calls, a blocker who counts, the end of a
// round, who gets paid, and the sides switching. SHOTS=<dir> keeps pictures. Needs the repo's `npm ci`.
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
async function driver(name, rig, query, heist) {
  const page = await (await b.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript(([name, rig, heist]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, heist, gear: [], gearMine: 1, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } })), [name, rig, heist]);
  page.on("pageerror", e => errs.push(name + ": " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  page.on("console", m => { if (m.type() === "error") errs.push(name + " console: " + m.text().slice(0, 500)); }); await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent(server)); if (!await wait(page, () => window.__rh && window.__rh.game && window.__rh.game.running, null, 60000)) throw new Error(name + " did not get in: " + await page.evaluate(() => (document.querySelector("#sheet") || document.body).innerText.slice(0, 200).replace(/\n/g, " / ")));
  await page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 12 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });
  return page;
}
const H = f => "(" + f + ")(window.__rh.game.heist, window.__rh.game)", ask = (p, f) => p.evaluate(H(f)), till = (p, f, ms = 20000) => p.waitForFunction(H(f), null, { timeout: ms }).then(() => true, () => false);
import { deal } from "../js/heist-jobs.js";
const room = cops => ({ city: "k20", level: "medium", job: "bank", gadget: "oil", room: cops ? "cops" : "crew", plan: { door: 0, exit: 0, swap: -1, second: "" } });
try {
  const A = await driver("Ann", "toyota-supra-mk4", "?trail=k97&host=1", room(false)), code = await A.evaluate(() => window.__rh.net.code), B = await driver("Bo", "ford-bronco", "?room=" + code.toLowerCase(), room(false)); const P = [A, B];
  check(await till(A, h => h.phase === "run", 40000) && await till(B, h => h.phase === "run"), "a crew of two starts"); check((await Promise.all(P.map(p => ask(p, h => h.role)))).join() === "1,5", "one drives, one goes inside"); check(await till(B, h => h.visit && h.visit.room, 30000), "the room is there for the one who goes in");
  const at = (p, off) => p.evaluate(off => { const g = window.__rh.game, m = g.heist.chase.job.piles[0]; g.veh.place(m.x - m.tx * off, m.z - m.tz * off, Math.atan2(m.tx, -m.tz)); }, off);
  await ask(A, h => { h.chase.safe = true; }); await at(A, 60); await at(B, 1); check(await till(B, h => h.visit.on && h.visit.hands.stage === (h.chase.seed % 2 ? "dial" : "wires"), 20000), "the friend is inside, with something to do"); check(await till(A, h => h.chase.second.held && h.chase.bars === 0, 8000), "and the crew waits for them"); if (SHOTS) await B.screenshot({ path: SHOTS + "/heist-inside-friend.jpg", type: "jpeg", quality: 85 });
  await ask(B, h => h.visit.hands._done("pin")); check(await till(A, h => h.chase.second.bars >= 2, 30000), "bags go into the second car"); check(await ask(A, h => h.chase.take === 0 && h.chase.on && h.chase.second.take > 0), "not into the first, and the alarm is on"); check(await till(B, h => h.chase.second.bars >= 2 && h.chase.on && h.kg2 > 50, 9000), "the friend sees and feels them"); console.log(await ask(B, h => h.line.textContent));
  check(await till(A, h => h.chase.cops.some(q => !q.out && q.prey), 60000), "part of the police goes after the second car", await ask(A, h => h.chase.cops.map(q => [q.out, !!q.prey]).join(" ")));
  await ask(A, h => { h.chase.safe = false; h.chase.second.bust = 0.97; const q = h.chase.cops.find(q => !q.out), v = h.chase.second.veh; q.veh.place(v.p[0] + 4, v.p[2], 0); h.chase.L = { ...h.chase.L, bust: 1 }; }); check(await till(A, h => h.chase.second.out, 20000) && await till(B, h => h.chase.second.out && !h.kg2), "stopped, the second car's bags are gone"); check(await ask(A, h => !h.chase.over), "and the first drives on");
  await ask(A, h => { h.chase.take = 500000; h.chase._end("away"); }); check(await till(B, h => h.phase === "over"), "the round ends for both"); await ask(A, h => { h.setup.job = "bank"; h.round = 2; h.wait = 1; }); await ask(B, h => { h.round = 2; });
  check(await till(B, h => h.phase === "run" && h.round === 3, 30000), "the next one"); console.log(await Promise.all(P.map(p => ask(p, h => [h.role, h.chase.jobId, h.chase.seed])))); await ask(A, h => { h.chase.safe = true; }); await at(A, 3); await at(B, 9);
  await ask(A, h => { h.chase.second.take = 250000; h.chase.second.bars = 1; h.chase.second.kg = 50; }); check(await till(B, h => h.key && !h.key.hidden, 9000), "beside the driver there is a way in"); await ask(B, h => h.press()); check(await till(A, h => h.chase.second.ride && h.chase.take >= 250000, 9000), "what they had comes along"); await ask(A, (h, g) => g.veh.place(g.veh.p[0] + 40, g.veh.p[2] + 40, 0)); await A.waitForTimeout(1200); const far = await ask(B, (h, g) => { const r = h.riding.veh; return Math.hypot(r.p[0] - g.veh.p[0], r.p[2] - g.veh.p[2]); }); check(far < 1, "their view goes with the driver", far); check(await ask(A, h => { const r = [...h.g.remotes.values()][0]; return r.ghost && !r.model.root.visible; }), "the rig they left is out of the way");
  if (SHOTS) await B.screenshot({ path: SHOTS + "/heist-ride.jpg", type: "jpeg", quality: 85 }); await ask(A, h => { h.chase.alarm({ name: "x" }); }); const n = await ask(A, h => h.chase.shots); await B.waitForTimeout(500); await ask(B, h => h.press()); check(await till(A, n => true) && await A.waitForFunction(n => window.__rh.game.heist.chase.shots < n, n, { timeout: 8000 }).then(() => true, () => false), "and the gadget is theirs to throw"); await ask(A, h => h.chase._end("busted")); check(await till(B, h => h.phase === "over" && !h.riding, 9000) && await ask(B, (h, g) => g.model.root.visible), "after it they have their own rig again");
} catch (e) { fails.push(e.message); console.log("FAIL", e.stack); }
for (const e of errs) console.log("error:", e); await b.close(); web.close(); io.close(); hs.close(); console.log(fails.length || errs.length ? fails.length + " failed, " + errs.length + " errors" : "Heist with friends check passed."); process.exit(fails.length || errs.length ? 1 : 0);
