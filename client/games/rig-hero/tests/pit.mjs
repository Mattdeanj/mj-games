// node tests/pit.mjs            VIEW=phone for one part
// The racing menu's pit wall (js/pit.js, js/pit-view.js): every racing map on the crew's table, a tap brings one up off it with your
// times at its corners and the car going round, the board on the grid sets the race, and Back goes back the same way. The plain list is
// remembered; Low and a browser without 3D get there too. Then a race of two laps driven over the line. Prints "Pit wall check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SECT = [14.2, 11.8, 9.6, 8.1, 9.9, 7.4, 6.2, 8.8, 7.9, 6.6, 62.3];
const open = async (width, height, touch, quality, still = "reduce") => {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: still }), page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(e.stack)); page.setDefaultTimeout(60000);
  await page.addInitScript(([quality, sect]) => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, last: "t34", settings: { quality, sound: false }, race: { n: 3, level: "easy", end: "short", grid: 1, cars: [] }, best: { k11: { time: 152, rig: "toyota-supra", splits: sect } }, sect: { k11: sect } })); }, [quality, SECT]);
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.state === "menu"); await page.evaluate(() => { window.__went = []; __rh._drive0 = __rh.drive; __rh.drive = id => { __went.push([id, __rh.mode, !!__rh.cruise, __rh.trip ? __rh.trip.night : ""].join()); }; __rh._shopReady = () => {}; __rh.goTo("race"); }); page.hit = l => touch ? l.tap() : l.click(); return page;
};
const there = (page, step, id) => page.waitForFunction(([step, id]) => { const v = __rh.eventView, g = v && v.guest; return __rh.menu.dataset.step === step && g && g.settled && (!id || g.land && g.id === id) && (step !== "board" || !document.querySelector(".pit-board").hidden); }, [step, id]);
const info = page => page.evaluate(() => __rh.eventView.guest.info()), middle = (page, id) => page.evaluate(id => { const r = document.querySelector(`.pit-sheet[data-id="${id}"]`).getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; }, id);
const opt = (page, o) => page.evaluate(o => { const k = document.querySelector(`.pit-board [data-opt="${o}"]`); k.click(); return document.querySelector(`.pit-board [data-opt="${o}"]`).getAttribute("aria-checked"); }, o);
const looks = (view, w, h, touch, quality) => async () => {
  const page = await open(w, h, touch, quality), say = t => view + ": " + t; await page.waitForSelector(".camp-still[data-key]"); await page.hit(page.locator(".spot", { hasText: "Tracks" })); await there(page, "map");
  // the table: every racing map, its name on its own sheet and no two sheets in each other's way
  const T = await page.evaluate(() => [...document.querySelectorAll(".pit-sheet")].map(b => { const r = b.getBoundingClientRect(), n = b.firstChild.getBoundingClientRect(); return { id: b.dataset.id, x0: r.left, x1: r.right, y0: r.top, y1: r.bottom, over: b.firstChild.scrollWidth - b.clientWidth, font: parseFloat(getComputedStyle(b.firstChild).fontSize), in: n.top > r.top && n.bottom < r.bottom + 1 }; }));
  assert.deepEqual(T.map(q => q.id).sort(), ["k1", "k11", "k12", "k2", "k3", "k5", "k50", "k6", "k7"]); for (const q of T) assert.ok(q.x0 > -2 && q.x1 < w + 2 && q.y0 > 30 && q.y1 < h && q.x1 - q.x0 > 70 && q.over <= 1 && q.in && q.font >= 11.5, say("a sheet whole and readable " + JSON.stringify(q)));
  for (const a of T) for (const b of T) if (a !== b) assert.ok(a.x1 < b.x0 + 9 || b.x1 < a.x0 + 9 || a.y1 < b.y0 + 9 || b.y1 < a.y0 + 9, say("sheets apart " + a.id + " " + b.id)); assert.match(await page.locator('.pit-sheet[data-id="k11"]').textContent(), /2:32/);
  // a tap on the picture, where the sheet lies, brings that track up
  const [x, y] = await middle(page, "k11"); await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await there(page, "land", "k11"); await page.waitForTimeout(250); const i = await info(page); assert.ok(i.calls < 215 && i.triangles < 435000, say("too heavy " + JSON.stringify(i)));
  const C = await page.evaluate(() => [...document.querySelectorAll(".chalk")].map(b => { const r = b.getBoundingClientRect(); return { t: b.textContent, on: getComputedStyle(b).visibility === "visible", x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }; })), up = C.filter(q => q.on); assert.equal(C.length, 11); assert.match(C[0].t, /^14\.2/); assert.match(C[10].t, /^1:02\.3/); assert.ok(up.length >= 6, say("only " + up.length + " corners chalked"));
  for (const a of up) { assert.ok(a.x0 >= 0 && a.x1 <= w && a.y0 > 30 && a.y1 <= h, say("chalk on the screen")); for (const b of up) if (a !== b) assert.ok(a.x1 <= b.x0 + 3 || b.x1 <= a.x0 + 3 || a.y1 <= b.y0 + 1 || b.y1 <= a.y0 + 1, say("chalk over chalk: " + a.t + " " + b.t)); } assert.match(await page.locator(".trip-info").textContent(), /2\.3 mi.*Best time 2:32.*added up: 2:3/);
  await page.evaluate(() => { [...document.querySelectorAll(".chalk")].find(b => /Corkscrew/.test(b.textContent)).click(); }); assert.match(await page.locator(".pit-live").textContent(), /Corkscrew.*8\.8 s/);
  // the board
  await page.hit(page.locator(".trip-acts .key-amber")); await there(page, "board"); const B = await page.evaluate(() => { const b = document.querySelector(".pit-board"), R = b.getBoundingClientRect(); return { rows: [...b.querySelectorAll(".board-row")].map(r => r.dataset.name), out: [...b.querySelectorAll("button")].filter(k => { const r = k.getBoundingClientRect(); return r.left < R.left || r.right > R.right + 1 || r.top < R.top || r.bottom > R.bottom + 1 || r.bottom > innerHeight || r.height < 34 || k.scrollWidth > k.clientWidth + 1; }).map(k => k.textContent) }; });
  assert.deepEqual(B.rows.filter(r => r !== "Go"), ["Opponents", "How good", "Laps", "Weather", "Hour"]); assert.deepEqual(B.out, [], say("every key on the board"));
  for (const o of ["Opponents:5", "How good:hard", "Laps:lap3", "Weather:rain", "Hour:night"]) assert.equal(await opt(page, o), "true", say(o)); await page.waitForTimeout(150); { const q = await info(page); assert.ok(q.falls && q.sky === "night,rain", say("rain in the picture " + JSON.stringify(q))); }
  const S = await page.evaluate(() => { const R = __rh.save.race; return [R.n, R.level, R.end, R.laps, __rh.settings.weather]; }); assert.deepEqual(S, [5, "hard", "full", 3, "rain"]); await page.evaluate(() => document.querySelector(".pit-board .board-go").click()); await opt(page, "Go:free"); await page.evaluate(() => document.querySelector(".pit-board .board-go").click()); assert.deepEqual(await page.evaluate(() => __went), ["k11,race,false,true", "k11,,true,true"]);
  // back the way you came, and the menu has its own picture again
  const back = () => page.hit(page.locator(".trip-bar .key", { hasText: "Back" })); await back(); await there(page, "land", "k11"); assert.ok(await page.locator(".chalk").count(), say("the corners again")); await back(); await there(page, "map"); await back(); await page.waitForSelector(".event .places"); if (quality !== "low") { await page.waitForFunction(() => __rh.eventView && !__rh.eventView.guest && __rh.eventView.stood); assert.ok(await page.evaluate(() => { const v = __rh.eventView; return v.scene.fog.far === 170 && v.sun.target.position.x === 0 && v.hemi.intensity === 0.75; }), say("the night as it was")); }
  assert.match(await page.locator(".home-drive").textContent(), /5 opponents · hard · 3\slaps/); assert.deepEqual(page.errs, []); await page.context().close();
};
// Two laps over the line: round on to the next lap with the lap kept, backward over the line and on again, and home after the second
const drive = id => async () => {
  const page = await open(393, 660, true, "low"); await page.evaluate(id => { __rh.drive = __rh._drive0; Object.assign(__rh.save.race, { n: 1, end: "full", laps: 2 }); __rh.save.best = {}; __rh.save.sect = {}; __rh.mode = "race"; __rh.drive(id); }, id); await page.waitForFunction(() => __rh.game && __rh.state === "drive");
  const r = await page.evaluate(async () => {
    const g = __rh.game, w = g.world, R = g.race, out = { laps: R.laps, log: [] }; g.running = false; await w.loadAll(); let inp = { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }; __rh.hooks = { input: () => inp }; const go = (n, test) => { for (let i = 0; i < n && !test(); i++) g.tick(1 / 60); return test(); }, note = () => out.log.push([R.lap, R.turns, Math.round(g.s), !!g.done, R.line(false)]);
    R.cars[0].frozen = true; R.cars[0].hold = 1e9; go(900, () => R.state === "run"); const line = w.finishS; g._spawn(line - 25); out.before = R.lap; out.over = go(900, () => R.lap === 2 && R.turns === 1); note(); out.best = __rh.save.best[g.trailId]; out.clock = g.clock;
    g.veh.v.fill(0); inp = { drive: -0.6, brake: 0, steer: 0, reverse: true, handbrake: false }; { const o = w.pathAt(g.s, {}); g.veh.place(o.x, o.z, Math.atan2(-o.hx, o.hz)); } inp = { drive: 0.7, brake: 0, steer: 0, reverse: false, handbrake: false }; out.back = go(900, () => R.turns === 0); note(); out.lapStill = R.lap;
    { const o = w.pathAt(g.s, {}); g.veh.v.fill(0); g.veh.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); } out.again = go(900, () => R.turns === 1); note(); g._spawn(line - 25); out.home = go(900, () => g.done); note(); out.result = g.result && g.result.race; return out;
  });
  assert.equal(r.laps, 2); assert.ok(r.over && r.before === 1 && !r.log[0][3] && r.log[0][2] < 160, JSON.stringify(r)); assert.match(r.log[0][4], /^1st of 2 · lap 2 of 2$/); assert.ok(r.best && Math.abs(r.best.time - r.clock) < 3, "the first lap is on record " + JSON.stringify(r.best)); assert.ok(r.back && r.lapStill === 2 && r.again && r.log[2][0] === 2, "over the line and back is no lap " + JSON.stringify(r.log)); assert.ok(r.home && r.result.laps === 2 && r.result.pos === 1 && r.result.best > 0, JSON.stringify(r.result));
  await page.waitForSelector("#sheet:not([hidden])"); assert.match(await page.locator("#sheet").textContent(), /You won.*2 laps, .* miles · best lap/); assert.deepEqual(page.errs, []); await page.context().close();
};
const PARTS = {
  phone: looks("phone", 393, 852, true, "medium"), short: looks("short", 393, 660, true, "low"), side: looks("side", 852, 393, true, "medium"), desk: looks("desk", 1280, 720, false, "medium"),
  // moving: the camera gets there, and the car drives
  async moving() {
    const page = await open(393, 660, true, "medium", "no-preference"); await page.locator(".spot", { hasText: "Tracks" }).tap(); await there(page, "map"); await page.evaluate(() => document.querySelector('.pit-sheet[data-id="k5"]').click()); await there(page, "land", "k5"); const at = () => page.evaluate(() => { const g = __rh.eventView.guest; return [g.lap, ...g.car.position.toArray()]; }), a = await at(); await page.waitForTimeout(900); const b = await at(); assert.ok(b[0] > a[0] && Math.hypot(b[1] - a[1], b[3] - a[3]) > 0.005, "the car goes round"); assert.match(await page.locator(".trip-info").textContent(), /No times on the corners yet/);
    await page.evaluate(() => __rh.home()); await page.waitForFunction(() => __rh.eventView && !__rh.eventView.guest); assert.deepEqual(page.errs, []); await page.context().close();
  },
  // a tap before the first frame is drawn
  async quick() {
    const page = await open(393, 660, true, "low"); await page.evaluate(async () => { const { loadLand } = await import("./js/land.js"); await loadLand("k1"); document.querySelector('.spot[data-id="tracks"]').click(); document.querySelector('.pit-sheet[data-id="k1"]').click(); }); await there(page, "land", "k1"); assert.deepEqual(page.errs, []); await page.context().close();
  },
  // the list, remembered, and back to the table; and where there is no 3D, the list
  async list() {
    const page = await open(393, 852, true, "low"); await page.locator(".spot", { hasText: "Tracks" }).tap(); await page.locator(".trip-list").tap(); assert.ok(await page.locator(".event-screen").count()); await page.evaluate(() => __rh.home()); await page.locator(".spot", { hasText: "Tracks" }).tap(); assert.ok(await page.locator(".event-screen").count(), "the list is remembered"); await page.locator("#menu .bar .key", { hasText: /^Map$/ }).tap(); await there(page, "map");
    await page.evaluate(() => { __rh.home(); __rh._letGo(); const was = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : was.call(this, k, ...a); }; [...document.querySelectorAll(".spot")].find(b => b.dataset.id === "tracks").click(); HTMLCanvasElement.prototype.getContext = was; }); assert.ok(await page.locator(".event-screen").count(), "without 3D it is the list"); assert.deepEqual(page.errs, []); await page.context().close();
  },
  lagunaLaps: drive("k11"), monacoLaps: drive("k5")
};
const bad = []; const todo = Object.entries(PARTS).filter(([n]) => !process.env.VIEW || process.env.VIEW.split(",").includes(n)), one = async () => { for (let p; (p = todo.shift());) { const [n, f] = p; try { await f(); console.log(n + " ok"); } catch (e) { bad.push(n); console.log("FAIL " + n + ": " + e.message); } } };
try { await Promise.all([one(), one(), one()]); } finally { await browser.close(); s.close(); }      // three at a time: more and the software 3D starves
if (bad.length) process.exit(1); console.log("Pit wall check passed.");
