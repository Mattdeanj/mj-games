// Keeping friends together: Regroup, the host's pick of the next trail, and the ready check before a race.
// node tests/together.mjs [first trail] [next trail] [dir for pictures]      ("Together check passed.")
// PART=rules, race or move for one part of it.
// First the rule for who is set down where (no browser), then two browsers in one online room.
// For split screen see split.mjs, for four drivers on two computers split-online.mjs.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
import { plan, places } from "../js/together.js";
const repo = path.resolve(ROOT, "../../..");
const require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json");
require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts"));
const { Server } = require("socket.io");
const [trail = "t17", next = "t5", shots = ""] = process.argv.slice(2);
const errs = [], fails = [];
const check = (ok, what, got) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (got !== undefined ? "  (" + (typeof got === "string" ? got : JSON.stringify(got)) + ")" : "")); if (!ok) fails.push(what); return ok; };

// ---- who is set down where
{
  const w = { length: 1000, obstacles: [{ s0: 200, s1: 230 }, { s0: 242, s1: 260 }, { s0: 600, s1: 640 }] }, bad = s => w.obstacles.some(o => s > o.s0 - 4 && s < o.s1 + 2);
  const go = (...s) => { const p = plan(w, s.map((x, i) => ({ id: "d" + (i + 1), s: x }))); return { kind: p.kind, lead: p.lead && p.lead.id, to: Object.fromEntries(p.to) }; };
  let p = go(100, 400, 20, 390); check(p.kind === "lead" && p.lead === "d2" && !p.to.d2 && !p.to.d4 && p.to.d1 < 385 && p.to.d3 < p.to.d1 && p.to.d1 > 340, "those left behind go to the rig in front; it and the one beside it stay", p);
  p = go(210, 20, 30, 40); check(p.kind === "lead" && Object.values(p.to).every(s => s < 194 && s > 140 && !bad(s)) && new Set(Object.values(p.to)).size === 3, "with the lead in an obstacle they line up before it", p);
  p = go(p.lead === "d1" ? 210 : 0, 191, 180, 169); check(p.kind === "next" && p.to.d1 === 233, "and waiting there counts as together", p);
  p = go(500, 495, 480, 470); check(p.kind === "next" && p.to.d1 === 591 && Object.values(p.to).every(s => !bad(s)), "everyone together: all go to the next obstacle, the lead first", p);
  p = go(700, 690); check(p.kind === "", "none left ahead: nothing to do", p); check(go(100).kind === "", "alone: nothing to do");
  p = go(4, 60, 2, 1); check(p.kind === "lead" && Object.values(p.to).every(s => s >= 2), "near the start of the trail too", p);
  const q = places(w, 6, 3); check(q.length === 3 && q.every(s => s > 6 && s < 60), "with no trail behind the line is in front", q);
  let min = 1e9, wrong = 0; for (let k = 0; k < 4000; k++) { const s = [0, 1, 2, 3].map(() => Math.random() * 980), r = go(...s); if (!r.kind) continue; const at = s.map((x, i) => r.to["d" + (i + 1)] ?? x); for (const [i, x] of at.entries()) { if (r.to["d" + (i + 1)] === undefined) continue; if (bad(x) || x < 0 || x > 990) wrong++; for (const [j, y] of at.entries()) if (i !== j) min = Math.min(min, Math.abs(x - y)); } }
  check(!wrong && min >= 7.9, "4,000 mixes of four: nobody is put in an obstacle or on another rig", "closest " + min.toFixed(1) + " m, " + wrong + " wrong");
}
if (process.env.PART === "rules") done();

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const server = "http://127.0.0.1:" + hs.address().port;
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const wait = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const quick = page => page.evaluate(() => { const g = window.__rh.game, draw = g.render.bind(g); let n = 0; g.render = () => { if (n++ % 15 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });      // drawing in software is slow; and everyone is parked
const up = page => wait(page, () => window.__rh && window.__rh.game && window.__rh.game.running && !window.__rh._loading, null, 180000);
const seen = page => wait(page, () => [...window.__rh.game.remotes.values()].some(r => r && r.seen), null, 60000);
async function driver(name, rig, query, view) {
  const ctx = await b.newContext({ viewport: view, deviceScaleFactor: shots ? 2 : 1 });
  await ctx.addInitScript(([name, rig]) => { localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: ["winch"], gearMine: 1, settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } })); }, [name, rig]);
  const page = await ctx.newPage(); page.on("pageerror", e => errs.push(name + ": " + e.message + "\n" + (e.stack || "").split("\n").slice(1, 5).join("\n"))); page.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) errs.push(name + ": " + m.text().slice(0, 300)); });
  await page.goto(web.url + query + "&hook=1&post=0&server=" + encodeURIComponent(server)); await up(page); await quick(page); return page;
}
const see = page => page.evaluate(() => { const g = window.__rh.game, box = document.querySelector(".readycard"), R = g.regroup && g.regroup.key, sh = document.getElementById("sheet"); return { trail: g.trailId, s: g.s, p: [...g.veh.p], race: g.race.state, t: g.race.t, card: box ? box.innerText.replace(/\s+/g, " ") : "", cardIn: box ? box.parentNode.className : "", key: R && !R.hidden ? R.firstChild.textContent : "", paused: g.paused, done: g.done, sheet: sh.hidden ? "" : sh.innerText.replace(/\s+/g, " "), menu: document.getElementById("menu").hidden ? "" : document.getElementById("menu").innerText.replace(/\s+/g, " ").slice(0, 80), code: g.net.code, you: g.net.you, up: g.net.up, state: g.obState.slice(), next: g.obNext, hint: g.hud.hint.textContent, skipped: !!g.skipped }; });
const click = (page, re) => page.evaluate(re => { const k = [...document.querySelectorAll("button")].find(x => x.getClientRects().length && !x.disabled && new RegExp(re, "i").test(x.textContent.trim())); if (k) k.click(); return !!k; }, re);
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + "/" + name + ".png" }); } };
const dist = (a, c) => Math.hypot(a.p[0] - c.p[0], a.p[2] - c.p[2]);
try {
  const A = await driver("Ann", "jeep-wrangler-jl", "?trail=" + trail + "&host=1", { width: 900, height: 520 }); let a = await see(A); const code = a.code;
  check(a.key === "", "alone in the room there is no Regroup key"); await A.evaluate(() => window.__rh.game.race.press()); check(!(await see(A)).card, "and no race to call");
  let bb; const only = process.env.PART || "";
  const B = await driver("Bo", "ford-bronco", "?room=" + code, { width: 393, height: 852 }); await seen(A); await seen(B); await A.waitForTimeout(1500);

  // ---- Regroup
  if (!only) {
  await A.evaluate(() => { const g = window.__rh.game; g._spawn(g.world.obstacles[0].s1 + 60, true); g.obNext = 1; }); for (const p of [A, B]) await wait(p, () => { const R = window.__rh.game.regroup.key; return R && !R.hidden && R.firstChild.textContent === "Regroup"; });
  bb = await see(B); check(bb.key === "Regroup" && (await see(A)).key === "Regroup", "with a friend left behind both have a Regroup key"); await shot(B, "1-regroup");
  await A.evaluate(() => window.__rh.game.regroup.key.click()); await B.waitForTimeout(1500); a = await see(A); bb = await see(B);
  check(dist(a, bb) > 5 && dist(a, bb) < 45, "the host in front presses it: the friend is set down behind", dist(a, bb).toFixed(1) + " m apart"); check(bb.state[0] === "skip" && bb.next === 1 && bb.skipped, "what was jumped over is not conquered, and the run is not a time", bb.state); check(/Ann/.test(bb.hint), "and told who called it", bb.hint);
  await B.waitForTimeout(3500); a = await see(A); check(a.key === "Next obstacle", "now everyone is together the key takes all to the next obstacle", a.key);
  await B.keyboard.press("6"); await A.waitForTimeout(2000); a = await see(A); bb = await see(B); const ob = await A.evaluate(() => window.__rh.game.world.obstacles[1].s0);
  check(ob - a.s > 0 && ob - a.s < 45 && ob - bb.s > 0 && ob - bb.s < 45 && dist(a, bb) > 5, "the friend presses it: both are at its start, clear of each other", [a.s, bb.s, ob].map(Math.round));
  const was = a.s; await A.evaluate(() => window.__rh.game.regroup.press()); await A.waitForTimeout(800); check(Math.abs((await see(A)).s - was) < 2, "a second press right after does nothing");
  await B.waitForTimeout(3500); await B.evaluate(() => { const g = window.__rh.game; g._spawn(10, true); g.obNext = 0; }); await B.waitForTimeout(1000); await A.evaluate(() => window.__rh.game.togglePause()); await B.keyboard.press("6"); await B.waitForTimeout(1500); a = await see(A); bb = await see(B);
  check(dist(a, bb) < 45 && a.paused, "the one left behind can press it too, and a paused friend stays paused", dist(a, bb).toFixed(1) + " m apart"); await A.evaluate(() => window.__rh.game.togglePause());

  }
  // ---- the ready check
  if (only !== "move") {
  await A.evaluate(() => window.__rh.game.togglePause()); await B.evaluate(() => window.__rh.game.race.key.click()); await wait(A, () => document.querySelector(".readycard"), null, 8000); a = await see(A); bb = await see(B);
  check(a.race === "idle" && bb.race === "idle" && /Bo calls a race/i.test(a.card) && /You call/i.test(bb.card), "Race asks first: nothing starts", [a.card, bb.card]); check(/sheet-box/.test(a.cardIn), "a friend in the pause menu sees the call there"); await shot(A, "2-call-paused"); await shot(B, "3-call");
  await B.waitForTimeout(3000); check((await see(B)).race === "idle", "and it waits for them, for as long as it takes");
  await click(A, "^Sit out$"); await wait(B, () => !document.querySelector(".readycard"), null, 5000); bb = await see(B); check(bb.race === "idle" && !bb.card, "nobody else in: the call closes", bb.hint); await A.waitForTimeout(700); check(!(await see(A)).card, "on both screens");
  await A.evaluate(() => window.__rh.game.togglePause());
  await B.evaluate(() => window.__rh.game.race.key.click()); await wait(A, () => document.querySelector(".hud-msg .readycard"), null, 8000); await shot(A, "4-call-driving"); await click(B, "^Call it off$"); check(await wait(A, () => !document.querySelector(".readycard"), null, 4000), "the caller can take it back");
  // both call at the same moment
  await Promise.all([A, B].map(p => p.evaluate(() => window.__rh.game.race.press()))); check(await wait(A, () => window.__rh.game.race.state === "lights", null, 8000) && await wait(B, () => window.__rh.game.race.state === "lights", null, 8000), "both call at once: that is both ready, and one race starts");
  { const at = await Promise.all([A, B].map(p => p.evaluate(() => Date.now() + (window.__rh.game.race.zero - performance.now())))); check(Math.abs(at[0] - at[1]) < 60, "the green comes at the same moment on both screens", Math.abs(at[0] - at[1]).toFixed(0) + " ms apart"); }
  a = await see(A); bb = await see(B); check(dist(a, bb) > 2.4 && dist(a, bb) < 14, "side by side on the grid", dist(a, bb).toFixed(1) + " m"); check(await wait(A, () => window.__rh.game.race.state === "run", null, 30000), "green");
  const finish = p => p.evaluate(() => { const g = window.__rh.game; g._spawn(g.race.fin - 9, true); window.__rh.hooks = { input: () => ({ drive: 0.7, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });
  await finish(A); check(await wait(A, () => window.__rh.game.done && !document.getElementById("sheet").hidden, null, 60000), "the host is over the line");
  await click(A, "^Race again$"); await A.waitForTimeout(1500); a = await see(A); check(/Still racing/i.test(a.card) && !(await see(B)).card, "Race again asks, and does not bother the one still racing", a.card);
  await A.evaluate(() => { const g = window.__rh.game; g._spawn(g.race.fin + 40, true); });      // (out of the friend's way)
  await finish(B); check(await wait(B, () => window.__rh.game.done && !document.getElementById("sheet").hidden, null, 60000), "the friend is over the line too", await B.evaluate(() => { const g = window.__rh.game, r = g.race; return [r.state, r.t, r.fin, g.s, g.veh.fwdSpeed, g.busy, g.paused, g.veh.tc, g.offRoad].map(x => typeof x === "number" ? +x.toFixed(1) : x); })); check(await wait(B, () => document.querySelector(".sheet-box .readycard"), null, 8000), "and finds the next call on the result"); await shot(B, "5-again");
  for (const p of [A, B]) await quick(p); await click(B, "^Ready$"); check(await wait(A, () => window.__rh.game.race.state === "lights" && !window.__rh.game.done, null, 8000) && await wait(B, () => window.__rh.game.race.state === "lights" && document.getElementById("sheet").hidden, null, 8000), "Ready: straight into the next race, no loading");
  await wait(B, () => window.__rh.game.race.state === "run", null, 30000);

  }
  // ---- the host picks the next trail
  if (only !== "race") {
  const seats = [(await see(A)).you, (await see(B)).you]; await A.evaluate(() => { window.__link = window.__rh.net; window.__shut = 0; window.__link.sock.on("disconnect", () => window.__shut++); });
  await B.evaluate(() => window.__rh.game.togglePause()); bb = await see(B); check(/Ann picks the next trail/i.test(bb.sheet) && !(await click(B, "^Next trail$")), "a guest sees who picks, and has no key for it");
  await A.evaluate(() => window.__rh.game.togglePause()); await shot(A, "6-pause"); check(await click(A, "^Next trail$"), "the host has Next trail in the pause menu"); a = await see(A); check(/next trail for everyone/i.test(a.menu), "which opens the list of trails", a.menu); await shot(A, "7-pick");
  await click(A, "^Back$"); a = await see(A); check(a.paused && /Paused/i.test(a.sheet) && !a.menu, "Back returns to the pause menu"); await click(A, "^Next trail$");
  await A.evaluate(id => window.__rh.goNext(id), next); check(await wait(B, id => window.__rh.net && window.__rh.net.trail === id && window.__rh._loading, next, 8000), "one pick, and the friend's game loads it too, out of a pause menu");
  check(await up(A) && await up(B), "both are driving again"); await quick(A); await quick(B); await seen(A); await seen(B); await A.waitForTimeout(1500); a = await see(A); bb = await see(B);
  check(a.trail === next && bb.trail === next, "on the trail the host picked", [a.trail, bb.trail]); check(a.code === code && bb.code === code && a.you === seats[0] && bb.you === seats[1], "in the same room and the same seats"); check(await A.evaluate(() => window.__rh.net === window.__link && !window.__shut), "over the same connection, which voice chat runs on");
  check(dist(a, bb) > 7 && dist(a, bb) < 26, "lined up at the trailhead, clear of each other", dist(a, bb).toFixed(1) + " m");
  // the host goes on while the friend is still loading
  await A.evaluate(id => window.__rh.goNext(id), trail); await wait(B, () => window.__rh._loading, null, 8000); await A.evaluate(id => window.__rh.net.move(id), next);
  check(await up(A) && await up(B), "two picks in a row: both finish loading"); await A.waitForTimeout(500); await up(A); await up(B); a = await see(A); bb = await see(B); check(a.trail === next && bb.trail === next, "on the last one", [a.trail, bb.trail]); await quick(A); await quick(B); await seen(A); await seen(B);
  // a friend who was cut off when the room moved
  await B.evaluate(() => window.__rh.net.sock.io.engine.close()); await wait(B, () => !window.__rh.net.up, null, 5000); await A.evaluate(id => window.__rh.goNext(id), trail);
  check(await wait(B, id => window.__rh.game && window.__rh.game.trailId === id && window.__rh.game.running, trail, 180000), "a friend cut off when the room moved follows as soon as they are back"); await up(A); await quick(A); await quick(B); check(await seen(A) && await seen(B), "and they see each other again");
  // the host leaves
  await A.evaluate(() => window.__rh.quit()); check(await wait(B, () => window.__rh.net.isHost, null, 8000), "the host leaves: the friend picks from now on"); for (let i = 0; i < 16 && !/host now/i.test((await see(B)).hint); i++) await B.waitForTimeout(300); check(/host now/i.test((await see(B)).hint), "and is told", (await see(B)).hint);
  }
} catch (e) { fails.push(String(e.stack || e)); }
await b.close(); web.close(); io.close(); hs.close(); done();
function done() {
  for (const e of errs) { console.log("  FAIL " + e); fails.push(e); }
  if (fails.length) { console.log(fails.length + " failed:\n" + fails.join("\n")); process.exit(1); }
  console.log("Together check passed."); process.exit(0);
}
