// node tests/trail-score.mjs : the trail score's points, bonuses and lines (js/trail-score.js), then in the running game: the switch is off by
// default and silent, and with it on the end of a trail shows the total. OUT=<dir> saves pictures of the settings and the end sheet.
import { TrailScore, LINES, lineFor, added } from "../js/trail-score.js";
import { serve } from "./serve.mjs";
let fail = 0; const ok = (t, c, x = "") => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + t + (c ? "" : "  " + JSON.stringify(x))); };
const ob = { rating: 4, kind: "ledges" }, rig = (o = {}) => ({ wheels: [{ contact: true }], upY: 1, r: 35 * 0.0127, skid: false, ...o });
// what: [kind, m/s, m dragged] touches, well apart; veh: changes to the rig; set: anything else on the card
function run(what = [], veh = {}, { boards, pulled, round, mods = 2, o = ob, before } = {}) {
  const c = new TrailScore(3), v = rig(veh); if (before) before(c); const tick = n => { for (let i = 0; i < n; i++) c.watch(1 / 60, 0, true, v, boards, pulled); };
  tick(10); for (const [k, s, d] of what) { c.touch(k, s, d); tick(80); } return { c, r: c.close(0, o, v, mods, round) };
}
const lock = { rearLock: true };
ok("nothing touched is 10 and clean", (r => r.score === 10 && r.level === "clean")(run([], lock).r));
ok("a scratch is 9, a close call", (r => r.score === 9 && r.level === "close")(run([["diff", 0.3, 0.1]], lock).r));
ok("a scrape is 8, a long one 7", run([["belly", 0.3, 1]], lock).r.score === 8 && run([["belly", 0.3, 4]], lock).r.score === 7);
ok("a hard hit is 7, a big one 6 and rough", run([["bumper", 1.5, 0]], lock).r.score === 7 && (r => r.score === 6 && r.level === "rough")(run([["bumper", 3, 0]], lock).r));
ok("skid plates cost half on the belly and sills, not on a bumper", run([["belly", 0.3, 4]], { ...lock, skid: true }).r.score === 8 && run([["bumper", 1.5, 0]], { ...lock, skid: true }).r.score === 7);
ok("more touches cost more, but not each its full price", (x => x < 9 && x >= 6)(run(Array(6).fill(["diff", 0.3, 0.1]), lock).r.score));
ok("rolling over takes 5", run([], { ...lock, upY: -0.5 }).r.score === 5);
ok("the winch takes 2, also on a rig that came with one, and keeps nothing added", (r => r.score === 8 && r.bonus === 1)(run([], { ...lock, winch: {} }, { mods: 0 }).r));
ok("boards take 2, a pull on the strap 2", run([], lock, { boards: true }).r.score === 8 && run([], lock, { pulled: true }).r.score === 8);
ok("a retry takes 1 and the touches start over", (() => { const { c } = run([["roof", 3, 3]], lock); c.again(0); c.watch(1 / 60, 0, true, rig(lock), false, false); return c.close(0, ob, rig(lock), 2, false).score === 9 && c.scores[0] === 9; })());
ok("a lift on the way to the obstacle is not charged to it", (() => { const c = new TrailScore(3), v = rig(lock); c.watch(1 / 60, 0, false, v); c.lifts = 3; c.past = true; for (let i = 0; i < 20; i++) c.watch(1 / 60, 0, i > 2, v); const r = c.close(0, ob, v, 2, false); return r && r.score === 10; })());
ok("getting through is worth at least 1", run(Array(9).fill(["roof", 4, 4]), { ...lock, upY: -1 }).r.score === 1);
ok("the easier line earns 5 at most and no bonus", (r => r.score === 5 && r.bonus === 0)(run([], {}, { round: true, mods: 0 }).r));
ok("flown over is not scored", run([], { wheels: [{ contact: false }] }).r === null);
ok("three bonus points: lockers off, small tires, nothing added", (r => r.bonus === 3)(run([], { r: 33 * 0.0127 }, { mods: 0 }).r));
ok("no locker or tire bonus where the obstacle does not call for them", run([], { r: 31 * 0.0127 }, { o: { rating: 2, kind: "ledges" } }).r.bonus === 0);
ok("a five calls for 37s", run([], { ...lock }, { o: { rating: 5, kind: "ledges" } }).r.bonus === 1 && run([], { ...lock, r: 37 * 0.0127 }, { o: { rating: 5, kind: "ledges" } }).r.bonus === 0);
ok("gear a rig comes with is not added", added({ comes: ["winch"] }, new Set(["winch", "stock"])) === 0 && added({}, new Set(["winch"])) === 1);
ok("skipped obstacles count 0 in the total", (t => t.got === 10 && t.of === 30)(run([], lock).c.total()));
{ const all = { kinds: new Set(["belly", "rocker", "diff", "body"]), skid: true, kind: "ledges" }, heard = {};
  for (const lv in LINES) { const n = LINES[lv].length, a = Array.from({ length: n }, () => lineFor(lv, heard, all)), b = lineFor(lv, heard, all); ok("no " + lv + " line repeats until all " + n + " are used", new Set(a).size === n && b !== a[n - 1]); }
  const no = Array.from({ length: 40 }, () => lineFor("rough", {}, { kinds: new Set(["bumper"]), skid: false, kind: "bog" })); ok("a line about a part or a rock is kept for when it fits", !no.some(l => /rock|sliders|underneath|armor|clearance/.test(l)), no); }
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
await page.goto(s.url + "?trail=t34&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
const pass = () => page.evaluate(() => { const g = window.__rh.game; g.running = false; g.obNext = 0; g.card.again(0); const o = g.world.obstacles[0], P = {}; g.hud.banner.innerHTML = ""; for (const x of [o.s0 - 6, o.s0 + 2, o.s1 + 7]) { g.world.pathAt(x, P); g.veh.place(P.x, P.z, Math.atan2(P.hx, -P.hz)); g.pi = Math.round(x / g.world.meta.pathStep); g.s = x; for (let i = 0; i < 45; i++) g.tick(1 / 60); } return { b: g.hud.banner.innerText, h: g.hud.hint.textContent }; });
const off = await pass(); ok("off by default: no score, the old words", await page.evaluate(() => window.__rh.game.app.settings.score === false) && !/\/10/.test(off.b) && /Conquered/.test(off.h), off);
await page.evaluate(() => { window.__rh.game.app.settings.score = true; }); const on = await pass(); ok("on: the score and what it was for", /\d+\/10/.test(on.b) && !/Conquered/.test(on.h), on);
if (process.env.OUT) { await page.evaluate(() => { const a = window.__rh.game.app; a.openSheet(...a.settingsRows()); document.querySelector('[data-set="score"]').scrollIntoView({ block: "center" }); }); await page.waitForTimeout(300); await page.screenshot({ path: process.env.OUT + "/settings.png" }); }
const end = await page.evaluate(async () => { const g = window.__rh.game; g.card.scores = [9, 6, undefined, 10, 7]; g.card.bonus = [1, 0, undefined, 2, 1]; g._finish(); await new Promise(r => setTimeout(r, 1900)); return g.app.sheet.innerText; });
const of = 10 * await page.evaluate(() => window.__rh.game.world.obstacles.length);
ok("the end of the trail shows the total, a skipped one as 0", end.toLowerCase().includes("32 out of " + of + ", plus 4 bonus"), end); if (process.env.OUT) await page.screenshot({ path: process.env.OUT + "/end.png" });
ok("no page errors", !errs.length, errs); await b.close(); s.close(); if (fail) process.exit(1); console.log("Trail score check passed.");
