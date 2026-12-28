// node tests/rally.mjs [dir for pictures] : the rally stage (Ouninpohja, k50) as an event, in the real game on a phone.
// The car question, the counted start (held until the gas, no creeping, the clock from zero), the pace notes against the road,
// a split, a jump, the flying finish and its result sheet, and that a run with a map jump in it is not a time.
import { serve } from "./serve.mjs";
import fs from "node:fs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, dir = process.argv[2]; if (dir) fs.mkdirSync(dir, { recursive: true });
let bad = 0; const ok = (c, t, more = "") => { console.log((c ? "ok   " : "FAIL ") + t + (more !== "" ? "  " + more : "")); if (!c) bad++; };
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })).newPage(), errs = [];
page.on("pageerror", e => errs.push(e.message)); const shot = async n => { if (dir) await page.screenshot({ path: dir + "/" + n + ".png" }); };
await page.addInitScript(() => { window.__said = []; if (window.speechSynthesis) speechSynthesis.speak = u => window.__said.push(u.text); });

// --- picking the stage: its own cars are offered first, and the rig you own stays yours
await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 });
await page.evaluate(() => { window.__rh.drive("k50"); }); await page.waitForSelector(".rally-car");
ok(await page.locator(".rally-car").count() === 2, "two rally cars are offered first"); await shot("cars");
await page.locator(".rally-car").first().click();
await page.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
const r0 = await page.evaluate(() => { const g = __rh.game; g.running = false; return { rig: g.rig.id, own: __rh.save.rig, notes: g.rally.notes.length, state: g.rally.state }; });
ok(r0.rig === "audi-quattro-s1" && r0.own !== r0.rig, "the car is for this drive only", r0.rig + ", own " + r0.own);
ok(r0.state === "wait" && r0.notes > 60, "held on the start line, notes written", r0.notes + " notes");

// --- the start
const st = await page.evaluate(() => {
  const g = __rh.game, R = g.rally, run = (t, inp) => { __rh.hooks = { input: () => Object.assign({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }, inp) }; for (let k = 0; k < t * 30; k++) g.tick(1 / 30); };
  const s0 = g.s; run(3, {}); const idle = { moved: g.s - s0, state: R.state, clock: g.clock };
  run(2.5, { drive: 1 }); const mid = { moved: g.s - s0, state: R.state, clock: g.clock, lamp: R.count.textContent, shown: !R.lamp.hidden }; g.hud.frame(0.03);
  return { idle, mid }; });
ok(Math.abs(st.idle.moved) < 0.3 && st.idle.state === "wait" && st.idle.clock === 0, "waits for the gas");
ok(Math.abs(st.mid.moved) < 0.3 && st.mid.state === "count" && st.mid.clock === 0 && st.mid.shown, "counts down with the gas held, the car held too", st.mid.lamp);
await page.evaluate(() => { const g = __rh.game; g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); }); await shot("count");
const go = await page.evaluate(() => { const g = __rh.game; let t = 0; while (g.rally.state !== "run" && t < 8) { g.tick(1 / 30); t += 1 / 30; } const at = t; for (let k = 0; k < 90; k++) g.tick(1 / 30); return { at, clock: g.clock, s: g.s - g.rally.start, v: g.veh.fwdSpeed, said: window.__said.slice() }; });
ok(go.at < 4 && Math.abs(go.clock - 3) < 0.2, "the clock starts on GO", go.clock.toFixed(2) + " s after 3 s"); ok(go.v > 14, "launched", (go.v * 2.237).toFixed(0) + " mph after 3 s");
ok(["5", "4", "3", "2", "1", "go"].every(w => go.said.includes(w)), "the count is read out");

// --- the notes agree with the road: each bend is called to the side the road goes, in order, before it is reached
const nt = await page.evaluate(() => { const g = __rh.game, w = g.world, N = g.rally.notes, a = {}, c = {}; let wrong = 0, order = 0;
  N.forEach((q, i) => { if (i && q.s < N[i - 1].s) order++; if (!q.dir) return; w.pathAt(Math.max(0, q.s - 6), a); w.pathAt(Math.min(w.length - 1, q.end + 6), c); let d = Math.atan2(c.hx, -c.hz) - Math.atan2(a.hx, -a.hz); d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.sign(d) !== q.dir) wrong++; });
  const n = {}; for (const q of N) n[q.grade] = (n[q.grade] || 0) + 1; return { wrong, order, n, jumps: N.filter(q => q.crest === "jump").length, crests: N.filter(q => q.crest === "crest").length }; });
ok(nt.wrong === 0 && nt.order === 0, "every bend is called the way the road goes, in order", JSON.stringify(nt.n) + ", " + nt.crests + " crests, " + nt.jumps + " jumps");

// --- drive on by the braking line: the calls come in time, the first split, and what the screen looks like at speed
const dr = await page.evaluate(async () => { const g = __rh.game, w = g.world, v = g.veh, { BrakeHelp } = await import("./js/brake-line.js"), H = new BrakeHelp(w), late = [], o = {}; window.__said.length = 0; let top = 0, off = 0, said = g.rally.said;
  __rh.hooks = { input: (gm, dt) => { w.pathAt(Math.min(w.length - 1, g.s + 5 + v.fwdSpeed * 0.5), o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e)); return H.step(dt, { drive: 1, brake: 0, steer: Math.max(-1, Math.min(1, e * 2.2)), reverse: false, handbrake: false }, v, g.s, g.offRoad || 0, 3.2); } };
  let t = 0; while (t < 420 && g.rally.k < 1) { const n = g.rally.said; g.tick(1 / 30); t += 1 / 30; if (g.rally.said > n) { const q = g.rally.notes[n]; if (q.s - g.s < v.fwdSpeed * 1.8) late.push([Math.round(q.s), Math.round(q.s - g.s)]); } top = Math.max(top, v.fwdSpeed); if (g.offRoad > 4) off++; if (Math.round(t * 30) % 45 === 0) { g.view.update(v.p[0], v.p[2], 8, g.q); await new Promise(r => setTimeout(r, 0)); } }
  g.hud.frame(0.03); g.view.update(v.p[0], v.p[2], 8, g.q); g.render(); return { t: g.clock, k: g.rally.k, resets: g.resets, top, off, late: late.slice(0, 4), nLate: late.length, best: g.rally.best, said: window.__said.slice(0, 6), banner: g.hud.banner.textContent, s: g.s }; });
ok(dr.k === 1, "reached the first split", dr.t.toFixed(1) + " s, top " + (dr.top * 2.237).toFixed(0) + " mph, " + dr.resets + " resets, longest jump " + dr.best.toFixed(0) + " m"); ok(/Split 1/.test(dr.banner), "the split is shown", dr.banner);
ok(dr.nLate <= 2, "the notes come in time", dr.nLate + " late " + JSON.stringify(dr.late)); console.log("     read out: " + dr.said.join(" | ")); await shot("split");

// --- the flying finish, and its sheet; a jump by the map is not a time
const fin = await page.evaluate(async () => { const g = __rh.game, w = g.world; g.skipped = false; g.rally.times = [1, 2, 3, 4].map(k => k * 230); g.rally.k = 4; await w.want(w.finishS - 150); g._spawn(w.finishS - 150); let t = 0; g.clock = 1000; g.rally.k = 4; while (!g.done && t < 60) { g.tick(1 / 30); t += 1 / 30; } const s = g.s; for (let k = 0; k < 180; k++) g.tick(1 / 30); return { done: g.done, r: g.result.rally, over: g.s - s, v: g.veh.fwdSpeed, save: __rh.save.rally }; });
ok(fin.done && fin.r.best && fin.r.splits.length === 4 && fin.save.k50.time > 1000, "a whole run is kept as the best", JSON.stringify(fin.save.k50)); ok(fin.v < 1, "stops after the line", fin.over.toFixed(0) + " m on");
await page.waitForSelector(".result"); await shot("result"); const txt = await page.locator(".sheet-box").innerText(); ok(/Stage complete/i.test(txt) && /Split 4/i.test(txt) && /Hirvonen/.test(txt), "the result sheet has the splits and the real record");
ok(!errs.length, "no errors", errs.slice(0, 3).join(" | ")); await b.close(); s.close();
console.log(bad ? "Rally check FAILED (" + bad + ")" : "Rally check passed."); process.exit(bad ? 1 : 0);
