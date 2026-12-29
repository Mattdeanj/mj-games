// node tests/brawl-walker.mjs [trail] : the walker in a demolition on the spot with a friend online: its lasers, its legs, being beaten and put right. SHOTS=dir for pictures.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const shots = process.env.SHOTS || "", web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
const wait = (p, fn, arg, ms = 25000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
async function driver(name, rig, query, damage = true, gear = [], phone = false) {
  const p = await (await b.newContext(phone ? { viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 640, height: 400 }, deviceScaleFactor: shots ? 2 : 1 })).newPage(); p.on("pageerror", e => check(false, name + ": page error " + e.message + (e.stack || "").split("\n").slice(1, 4).join(" | "))); p.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) check(false, name + ": " + m.text().slice(0, 300)); });
  await p.addInitScript(([name, rig, damage, gear]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear, gearMine: 1, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear", damage } })), [name, rig, damage, gear]);
  await p.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent("http://127.0.0.1:" + hs.address().port)); await p.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running && window.__rh.game.harm && window.__rh.game.harm.me, null, { timeout: 90000 });
  await p.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (window.__draw || n++ % 25 === 0) draw(); }; window.__in = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; window.__rh.hooks = { input: () => window.__in };
    window.them = name => g.harm.cars.find(c => c.far && c.name === name); window.sum = c => c && { dead: c.dmg.dead, engine: Math.round(c.dmg.engine), off: Object.keys(c.dmg.parts).filter(k => c.dmg.parts[k] <= 0).sort().join(), flat: c.veh.wheels.map(w => w.gone ? 2 : w.flat ? 1 : 0).join(""), taken: c.dmg.taken > 0.5, wreck: !!c.wreck, fix: c.fix ? c.fix.phase + " " + c.fix.id : "" }; });
  return p;
}
const D = (p, fn, arg) => p.evaluate(fn, arg), mine = p => D(p, () => window.sum(window.__rh.game.harm.me)), theirs = (p, n) => D(p, n => window.sum(window.them(n)), n), shot = async (p, n) => { if (shots) { await D(p, () => { window.__draw = 1; }); await p.waitForTimeout(900); await p.screenshot({ path: shots + "/brawl-walker-" + n + ".png" }); await D(p, () => { window.__draw = 0; }); } };
const trail = process.argv[2] || "t34", br = p => D(p, () => { const B = window.__rh.game.brawl; return { phase: B.phase, left: B.standing.length, won: B.won, outs: B.outs.map(o => o.id + " " + o.why) }; });
const phase = (p, f, ms = 40000) => wait(p, f => window.__rh.game.brawl.phase === f, f, ms), press = (p, re) => D(p, re => { const g = window.__rh.game, k = [...g.check.box.querySelectorAll("button")].find(b => new RegExp(re, "i").test(b.textContent)); if (k) k.click(); return !!k; }, re);
// A turns its weapons on the other one, wherever it stands, and holds the trigger
const aim = (p, name) => D(p, name => { const g = window.__rh.game, C = g.cannon; C.look = () => { const v = window.them(name).veh; return [...v.p, v]; }; }, name);
try {
  const A = await driver("Ann", "ibex-walker", "?trail=" + trail + "&host=1", false), code = (await D(A, () => window.__rh.net.code)).toLowerCase(), B = await driver("Bo", "chevy-k5", "?room=" + code, false);
  check(await wait(A, () => window.them("Bo")) && await wait(B, () => window.them("Ann")), "a walker and a friend"); await A.waitForTimeout(4000);
  await D(A, () => window.__rh.game.brawl.key.click()); await A.getByRole("button", { name: "Ask everyone" }).click(); await wait(B, () => !!window.__rh.game.check.box); await press(B, "ready"); check(await phase(A, "run", 60000) && await phase(B, "run", 60000), "the walker calls a demolition, and it is on");
  const set = await D(A, () => { const v = window.__rh.game.veh; return { up: v.upY, feet: v.tracks.feet.map(f => f.on) }; }); check(set.up > 0.9 && set.feet.some(f => f), "it stands on its feet in the ring", set);
  await aim(A, "Bo"); await D(A, () => { const g = window.__rh.game, w = g.sight.list[1]; w.touch = true; g.sight.press(1); }); const seen = await wait(B, () => window.them("Ann").r && window.them("Ann").r.firing & 32, null, 15000); await A.waitForTimeout(5000); await shot(B, "green"); await D(A, () => { window.__rh.game.sight.list[1].touch = false; });
  const green = await mine(B); check(seen && green.taken, "the green lasers hurt Bo's rig, and Bo sees them", green);
  const h0 = await D(B, () => window.__rh.game.harm.me.dmg.taken); await D(A, () => window.__rh.game.sight.press(0)); const hit = await wait(B, h => window.__rh.game.harm.me.dmg.taken > h + 8, h0, 12000), wt = await D(A, () => { const g = window.__rh.game; return { full: g.veh.gun.full, load: g.veh.gun.load }; }); await shot(A, "red"); check(hit && wt.full > 6, "the red one does far more, and waits as long as in the derby", { was: h0, now: await D(B, () => window.__rh.game.harm.me.dmg.taken), ...wt });
  // both legs beaten out from under it, by Bo
  for (let i = 0; i < 30 && !await D(A, () => !!window.__rh.game.harm.me.dmg.dead); i++) { await D(A, () => { const g = window.__rh.game, v = g.veh; for (const x of [-0.9, 0.9]) g.harm.strike({ kind: "shell", by: window.them("Bo").veh, veh: v, power: 1, at: [x, -1.6, -0.4], dir: [0, 0, 1] }); }); await A.waitForTimeout(250); }
  check(await phase(A, "over") && await phase(B, "over"), "beaten, it is out"); const end = [await br(A), await br(B)]; check(end[0].won === end[1].won && end[0].outs.length === 1 && String(end[0].outs) === String(end[1].outs), "both screens say who won, and why", end); await shot(B, "won");
  check(await phase(A, "") && await phase(B, ""), "and everyone drives on"); await A.waitForTimeout(2500); const q = await D(A, () => { const g = window.__rh.game; return { hurt: g.harm.me.dmg.taken, thrown: g.veh.tracks.thrown, up: g.veh.upY, on: g.harm.on }; }); check(!q.hurt && !q.thrown.some(x => x) && q.up > 0.9 && !q.on, "the walker is whole again, on both legs", q);
} catch (e) { check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); io.close(); if (bad) { console.log(bad + " walker demolition check(s) failed."); process.exit(1); } console.log("Walker demolition check passed."); process.exit(0);
