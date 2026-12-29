// The Damage switch with friends in a room (js/harm.js: HarmLink), over the real room server: what breaks on one rig breaks on it in
// every game, a friend who arrives late sees it too, guns and rams between friends, a repair and a like-new rig seen by all, and a
// friend who has the switch off is not hurt.
//   node client/games/rig-hero/tests/harm-online.mjs      ("Online damage check passed.")      Needs the repo's `npm ci`. SHOTS=dir keeps pictures.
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
async function driver(name, rig, query, damage = true, gear = []) {
  const p = await (await b.newContext({ viewport: { width: 640, height: 400 }, deviceScaleFactor: shots ? 2 : 1 })).newPage(); p.on("pageerror", e => check(false, name + ": page error " + e.message + (e.stack || "").split("\n").slice(1, 4).join(" | "))); p.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) check(false, name + ": " + m.text().slice(0, 300)); });
  await p.addInitScript(([name, rig, damage, gear]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear, gearMine: 1, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear", damage } })), [name, rig, damage, gear]);
  await p.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent("http://127.0.0.1:" + hs.address().port)); await p.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running && window.__rh.game.harm && window.__rh.game.harm.me, null, { timeout: 90000 });
  await p.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (window.__draw || n++ % 25 === 0) draw(); }; window.__in = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; window.__rh.hooks = { input: () => window.__in };
    window.them = name => g.harm.cars.find(c => c.far && c.name === name); window.sum = c => c && { dead: c.dmg.dead, engine: Math.round(c.dmg.engine), off: Object.keys(c.dmg.parts).filter(k => c.dmg.parts[k] <= 0).sort().join(), flat: c.veh.wheels.map(w => w.gone ? 2 : w.flat ? 1 : 0).join(""), taken: c.dmg.taken > 0.5, wreck: !!c.wreck, fix: c.fix ? c.fix.phase + " " + c.fix.id : "" }; });
  return p;
}
const D = (p, fn, arg) => p.evaluate(fn, arg), mine = p => D(p, () => window.sum(window.__rh.game.harm.me)), theirs = (p, n) => D(p, n => window.sum(window.them(n)), n), shot = async (p, n) => { if (shots) { await D(p, () => { window.__draw = 1; }); await p.waitForTimeout(900); await p.screenshot({ path: shots + "/harm-online-" + n + ".png" }); await D(p, () => { window.__draw = 0; }); } };
const same = async (p, n, own, ms = 12000) => { const m = await mine(own), ok = await wait(p, ([n, m]) => { const q = window.sum(window.them(n)); return q && q.dead === m.dead && q.off === m.off && q.flat === m.flat && Math.abs(q.engine - m.engine) < 6 && q.taken === m.taken && q.wreck === m.wreck; }, [n, m], ms); return check(ok, "  " + n + "'s rig is the same on a friend's screen", { own: m, seen: await theirs(p, n) }); };
try {
  const A = await driver("Ann", "aston-db5", "?trail=t34&host=1"), code = (await D(A, () => window.__rh.net.code)).toLowerCase(), B = await driver("Bo", "jeep-wrangler-jl", "?room=" + code);
  check(await wait(A, () => window.them("Bo")) && await wait(B, () => window.them("Ann")), "two friends, both with the switch on"); for (const p of [A, B]) await wait(p, () => !window.__rh.game.joinAt); await A.waitForTimeout(6000);      // (whoever joins is set down beside the others a moment later)
  // Bo hits a wall
  await D(B, () => { const g = window.__rh.game, v = g.veh, f = v.forward([0, 0, 0]); for (let i = 0; i < 4; i++) g.harm.strike({ kind: "rocket", by: null, veh: v, power: 1, at: [0.6, 0, -v.L / 2], dir: [-f[0], 0, -f[2]] }); });
  await B.waitForTimeout(800); check((await mine(B)).taken && (await mine(B)).wreck, "Bo's rig is broken", await mine(B)); await same(A, "Bo", B); await shot(A, "broken");
  // set down again, and then with other gear cards: as broken as before, on both screens
  const was = await mine(B); await D(B, () => window.__rh.game.reset()); await B.waitForTimeout(900); check((await mine(B)).taken && (await mine(B)).off === was.off && (await mine(B)).flat === was.flat, "Back to trail mends nothing", [was, await mine(B)]); await same(A, "Bo", B);
  await D(B, () => { const g = window.__rh.game; window.__k = JSON.parse(JSON.stringify(g.snapshot())).harm; g.harm.fresh(); }); check(await wait(A, () => !window.them("Bo").wreck), "  whole for a moment"); await D(B, () => window.__rh.game.harm.give(window.__k)); await B.waitForTimeout(900); await same(A, "Bo", B);
  // Cy comes later, with the switch off
  const C = await driver("Cy", "chevy-k5", "?room=" + code, false); check(await wait(C, () => window.them("Bo") && window.them("Ann")), "a third arrives late"); await same(C, "Bo", B);
  // Ann's guns: at Bo they count, at Cy they do not
  const by = async p => { await D(p, () => window.__rh.game.harm.fresh()); }; 
  await by(B); check(await wait(A, () => !window.them("Bo").dmg.taken && !window.them("Bo").wreck), "like new again is seen too");
  const near = async (p, n) => { const at = await D(A, () => { const v = window.__rh.game.veh, f = v.forward([0, 0, 0]); return [v.p[0] + f[0] * 7, v.p[2] + f[2] * 7, v.heading()]; }); await D(p, a => window.__rh.game.veh.place(...a), at); await A.waitForTimeout(900); await D(A, n => { const c = window.them(n); window.__rh.game.guns().look = () => [...c.veh.p, c.veh]; }, n); };
  await near(B, "Bo"); for (let i = 0; i < 6; i++) { await D(A, () => { const G = window.__rh.game.gadgets; if (!G.on.guns && G.keys.guns) G.trigger("guns"); else if (G.keys.minis && !G.on.minis) G.trigger("minis"); for (const k in G.fire) G.fire[k] = 1.5; }); await A.waitForTimeout(1200); }
  const shotAt = await mine(B); check(shotAt.taken, "Ann's guns hurt Bo's rig", shotAt); await A.waitForTimeout(700); await same(A, "Bo", B); await D(B, () => window.__rh.game.veh.place(window.__rh.game.veh.p[0] + 30, window.__rh.game.veh.p[2], 0));
  await near(C, "Cy"); for (let i = 0; i < 3; i++) { await D(A, () => { const G = window.__rh.game.gadgets; for (const k of ["guns", "minis"]) if (G.keys[k] && !G.on[k]) { G.trigger(k); break; } for (const k in G.fire) G.fire[k] = 1.5; }); await A.waitForTimeout(1200); }
  check(!(await mine(C)).taken && !(await theirs(A, "Cy")).taken, "and do nothing to a friend who has it off"); await D(C, () => window.__rh.game.veh.place(window.__rh.game.veh.p[0] - 30, window.__rh.game.veh.p[2], 0));
  // Bo gets out and fixes it: seen by Ann, and let go halfway
  await D(B, () => { const g = window.__rh.game, v = g.veh, f = v.forward([0, 0, 0]); g.harm.fresh(); v.place(v.p[0], v.p[2], 0); for (let i = 0; i < 4; i++) g.harm.strike({ kind: "rocket", by: null, veh: v, power: 1, at: [0.6, 0, -v.L / 2], dir: [-f[0], 0, -f[2]] }); }); await B.waitForTimeout(1200); await same(A, "Bo", B);
  await D(B, () => { window.__rh.game.harm.hold(true); }); check(await wait(A, () => { const f = window.them("Bo").fix; return f && f.phase === "work"; }, null, 40000), "Ann sees Bo out of the car and at work", await D(A, () => window.them("Bo").fix)); await shot(A, "repair");
  await wait(B, () => { const f = window.__rh.game.harm.fix; return f && f.did >= 2 || !f; }, null, 60000); await D(B, () => window.__rh.game.harm.hold(false)); check(await wait(A, () => !window.them("Bo").fix, null, 20000), "and back in"); await same(A, "Bo", B); check((await mine(B)).taken, "let go halfway: not all of it is fixed", await mine(B));
  await D(B, () => { window.__in.brake = 0; window.__rh.game.harm.hold(true, true); }); check(await wait(B, () => !window.__rh.game.harm.fix && !window.__rh.game.harm.me.dmg.taken, null, 200000), "held to the end: good as new"); await same(A, "Bo", B); await same(C, "Bo", B); await shot(A, "fixed");
} catch (e) { check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); io.close(); if (bad) { console.log(bad + " online damage check(s) failed."); process.exit(1); } console.log("Online damage check passed."); process.exit(0);
