// A demolition on the spot with friends in a room (js/brawl.js), over the real room server: one asks, everyone who is in is set down
// round the same place with damage on, whatever their own switch says; a friend who leaves is out; a Tumbler that breaks rides on as
// the Batpod in every game; the last one running wins on every screen; and each is put back as they were.
//   node client/games/rig-hero/tests/brawl-online.mjs [trail]      ("Online demolition check passed.")      Needs the repo's `npm ci`. SHOTS=dir keeps pictures.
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
const D = (p, fn, arg) => p.evaluate(fn, arg), mine = p => D(p, () => window.sum(window.__rh.game.harm.me)), theirs = (p, n) => D(p, n => window.sum(window.them(n)), n), shot = async (p, n) => { if (shots) { await D(p, () => { window.__draw = 1; }); await p.waitForTimeout(900); await p.screenshot({ path: shots + "/brawl-online-" + n + ".png" }); await D(p, () => { window.__draw = 0; }); } };
const trail = process.argv[2] || "t34", br = p => D(p, () => { const g = window.__rh.game, B = g.brawl; return { phase: B.phase, men: B.men, left: B.standing.length, on: g.harm.on, pod: !!g.pod, won: B.won, at: [Math.round(B.x), Math.round(B.z)], outs: B.outs.map(o => o.id + " " + o.why) }; });
const phase = (p, f, ms = 40000) => wait(p, f => window.__rh.game.brawl.phase === f, f, ms), press = (p, re) => D(p, re => { const g = window.__rh.game, k = [...g.check.box.querySelectorAll("button")].find(b => new RegExp(re, "i").test(b.textContent)); if (k) k.click(); return !!k; }, re);
try {
  const A = await driver("Ann", "aston-db5", "?trail=" + trail + "&host=1", true), code = (await D(A, () => window.__rh.net.code)).toLowerCase(), B = await driver("Bo", "tumbler", "?room=" + code, false, [], true), C = await driver("Cy", "chevy-k5", "?room=" + code, false);
  check(await wait(A, () => window.them("Bo") && window.them("Cy")) && await wait(B, () => window.them("Ann") && window.them("Cy")) && await wait(C, () => window.them("Ann") && window.them("Bo")), "three friends, one with the Damage switch on"); for (const p of [A, B, C]) await wait(p, () => !window.__rh.game.joinAt); await A.waitForTimeout(6000);
  const was = []; for (const p of [A, B]) was.push(await D(p, () => { const g = window.__rh.game; return { s: g.s, on: g.harm.on, open: !!(g.play || g.arena) }; }));
  await D(A, () => window.__rh.game.brawl.key.click()); check(await wait(B, () => window.__rh.game.check.box && /demolition/i.test(window.__rh.game.check.box.textContent)) && await wait(C, () => !!window.__rh.game.check.box), "Ann asks, the others are asked"); await shot(B, "ask");
  await press(B, "ready"); await press(C, "ready"); for (const p of [A, B, C]) await phase(p, "count", 60000); await shot(B, "count"); await phase(A, "run"); await phase(B, "run"); await phase(C, "run");
  const st = [await br(A), await br(B), await br(C)]; check(st.every(q => q.phase === "run" && q.left === 3 && q.on && String(q.at) === String(st[0].at)), "all three are in it, round the same place, damage on for all", st);
  const far = await D(A, () => { const g = window.__rh.game, P = [g.veh.p, window.them("Bo").veh.p, window.them("Cy").veh.p]; return [[0, 1], [0, 2], [1, 2]].map(([a, b]) => +Math.hypot(P[a][0] - P[b][0], P[a][2] - P[b][2]).toFixed(1)); }); check(far.every(d => d > 6 && d < 95), "apart from each other", far); await shot(A, "run");
  await C.context().close(); check(await wait(A, () => window.__rh.game.brawl.standing.length === 2, null, 30000) && await wait(B, () => window.__rh.game.brawl.standing.length === 2, null, 30000), "Cy leaves, and is out", (await br(A)).outs);
  await D(B, () => window.__rh.game.harm.me.dmg.kill("Engine dead")); check(await wait(B, () => window.__rh.game.pod) && await wait(A, () => window.them("Bo").r.pod && !window.them("Bo").dmg.dead), "Bo's Tumbler breaks: on the Batpod, in Ann's game too"); await B.waitForTimeout(1500); await shot(B, "pod"); await shot(A, "pod-seen");
  for (let i = 0; i < 8 && !await D(B, () => !!window.__rh.game.harm.me.dmg.dead); i++) { await D(B, () => { const g = window.__rh.game, v = g.veh, f = v.forward([0, 0, 0]); g.harm.strike({ kind: "rocket", by: window.them("Ann").veh, veh: v, power: 1, at: [0, 0, -0.8], dir: [-f[0], 0, -f[2]] }); }); await B.waitForTimeout(400); }
  check(await wait(A, () => window.them("Bo") && window.them("Bo").fall) && await D(B, () => !!window.__rh.game.harm.me.fall), "then the Batpod does, and Bo comes off it on both screens"); await B.waitForTimeout(1200); await shot(B, "off");
  check(await phase(A, "over") && await phase(B, "over"), "it is over"); const end = [await br(A), await br(B)]; check(end[0].won === 1 && end[1].won === 1, "Ann is the last one running, on both screens", end); await wait(B, () => window.__rh.game.brawl.box); await shot(B, "result"); await shot(A, "won");
  check(await phase(A, "") && await phase(B, ""), "and everyone drives on"); await A.waitForTimeout(2500); for (const [i, p] of [A, B].entries()) { const q = await D(p, () => { const g = window.__rh.game; return { s: g.s, on: g.harm.on, pod: !!g.pod, hurt: g.harm.me.dmg.taken, theirs: [...g.remotes.values()].map(r => r.pod), up: g.veh.upY }; }); check(q.on === was[i].on && !q.pod && !q.hurt && q.theirs.every(x => !x) && q.up > 0.7 && (was[i].open || Math.abs(q.s - was[i].s) < 14), (i ? "Bo" : "Ann") + ": whole, own switch, own place", { was: was[i], q }); }
  // called again, and turned down
  await D(B, () => window.__rh.game.brawl.key.click()); await wait(A, () => !!window.__rh.game.check.box); await press(A, "sit out|not"); await A.waitForTimeout(3000); check((await br(A)).phase === "" && (await br(B)).phase === "", "asked again and turned down: nothing happens to Ann");
} catch (e) { check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); io.close(); if (bad) { console.log(bad + " online demolition check(s) failed."); process.exit(1); } console.log("Online demolition check passed."); process.exit(0);
