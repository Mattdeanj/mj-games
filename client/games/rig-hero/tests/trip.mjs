// node tests/trip.mjs            VIEW=phone for one screen, SHOT=dir for pictures, DATA=1 for the ground files alone
// Picking a trail as planning a trip: the paper map on the rig's hood, the land that rises off it, the board at the trailhead.
// First, every trail that can be driven has its land in art/land, its route and its places as they are now (a new or changed trail needs
// tools/rig-hero/relief.mjs) and a spot on the paper map. Then on four screens: the pins answer to a finger, near ones spread,
// an obstacle tells its name and rating, the board's choices reach the drive, the plain list is a tap away and is remembered,
// no key is cut off or covered, and the picture and all it holds go when the drive starts.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "./serve.mjs";
import { spotOf } from "../js/paper-map.js";
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")), built = fs.readdirSync(path.join(ROOT, "data")).filter(d => fs.existsSync(path.join(ROOT, "data", d, "meta.json")));
assert.ok(built.length > 30); for (const id of built) {
  const f = path.join(ROOT, "art/land", id + ".bin"), m = json("data/" + id + "/meta.json"), again = ": run tools/rig-hero/relief.mjs " + id; assert.ok(fs.existsSync(f), id + " has no land" + again);
  const b = fs.readFileSync(f), H = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))), R = H.R; assert.ok(b.length < 64000, id + "'s land is too big to come up at once");
  for (const p of m.path) { const x = p[0] / 10, z = p[1] / 10; assert.ok(x >= R.x0 && z >= R.z0 && x <= R.x0 + (R.w - 1) * R.res && z <= R.z0 + (R.h - 1) * R.res, id + "'s route runs off its land" + again); }
  const now = m.obstacles && m.obstacles.length ? m.obstacles.map(o => [o.name, o.rating || 0, o.needs || o.note || ""]) : ((m.paved && m.paved.sections) || []).map(q => [q.name, 0, ""]); assert.deepEqual(H.stops.map(o => [o.name, o.rating, o.note]), now, id + "'s places have changed" + again);
  const o = 4 + b.readUInt32LE(0), px = R.x0 + b.readUInt16LE(o) / 65535 * (R.w - 1) * R.res, pz = R.z0 + b.readUInt16LE(o + 2) / 65535 * (R.h - 1) * R.res; assert.ok(Math.hypot(px - m.path[0][0] / 10, pz - m.path[0][1] / 10) < 5, id + "'s route has moved" + again);
}
// and on the paper: each trail as it is, and one place on each continent the map has a box for
const geo = json("art/map/paper.json"), inside = (p, b) => p && p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3];
for (const t of json("data/catalog.json").trails.filter(t => t.built)) assert.ok(spotOf(geo, t), t.id + " is not on the paper map: it needs a frame in tools/rig-hero/paper-map.py");
for (const [name, box, lat, lon] of [["Glamis", "us", 32.98, -115.1], ["Finland", "eu", 61.9, 25.1], ["the Amazon", "am", -4.7, -61.3], ["McMurdo Sound", "an", -77.8, 166.7], ["the South Pole", "an", -90, 0]]) assert.ok(inside(spotOf(geo, { built: { lat, lon } }), geo.frames[box].box), name + " is in its box");
console.log("ground: " + built.length + " trails, routes inside"); if (process.env.DATA) process.exit(0);
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, SHOT = process.env.SHOT;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const VIEWS = [["phone", 393, 660, true], ["side", 852, 393, true], ["ipad", 1024, 1366, true], ["laptop", 1280, 720, false]].filter(v => !process.env.VIEW || v[0] === process.env.VIEW);
async function check([view, width, height, touch]) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.stack)); page.setDefaultTimeout(20000);
  await page.emulateMedia({ reducedMotion: view === "laptop" ? "no-preference" : "reduce" });
  await page.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, last: "t34", best: { t34: { time: 900, rig: "ford-bronco" } }, settings: { quality: "low" } })); });
  const open = async () => { await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog); }; await open();
  const say = t => view + ": " + t, shot = n => SHOT ? page.screenshot({ path: SHOT + "/trip-" + view + "-" + n + ".png" }) : null, tap = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y), hit = l => touch ? l.tap() : l.click();
  const ready = at => page.waitForFunction(at => { const v = __rh.tripView, i = v && v.info(); return i && i.at === at && i.map && i.rig && !i.busy && (at !== "land" || i.rise === 1) && (at !== "board" || !document.querySelector(".trip-board").hidden); }, at).catch(async e => { throw new Error(say("never settled at the " + at + " " + JSON.stringify(await page.evaluate(() => __rh.tripView && __rh.tripView.info()))) + " " + errs.join("\n")); });
  // every key shown is on the screen, whole, and on top; what slides in its own list only has to be reachable there
  const keys = () => page.evaluate(() => [...document.querySelectorAll("#menu button:not(.pin):not(.stop)")].filter(b => b.getClientRects().length && !b.closest(".trip-rail")).filter(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !(e && b.contains(e)) || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent));
  const pins = () => page.evaluate(() => [...document.querySelectorAll(".pin")].filter(b => b.style.visibility !== "hidden").map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.id || "", many: b.classList.contains("many"), x: r.left + r.width / 2, y: r.top + r.height / 2, says: b.getAttribute("aria-label") }; }));
  // ---- the map
  await page.waitForSelector(".camp-still[data-key]", { timeout: 60000 }); await hit(page.locator("#menu button", { hasText: /^Trails/ }).first()); await ready("map");
  // the picture taken away and given back, as a phone does while another app is in front; and a race asked for on a board was for that drive only
  if (view === "phone") {
    await page.evaluate(() => { const x = __rh.tripView.renderer.getContext().getExtension("WEBGL_lose_context"); x.loseContext(); setTimeout(() => x.restoreContext(), 300); }); await page.waitForFunction(() => __rh.tripView.lost); await page.waitForFunction(() => !__rh.tripView.lost); await ready("map"); assert.ok(await page.evaluate(() => __rh.tripView.info().calls > 20), say("the map is drawn again after the phone took its picture away"));
    assert.equal(await page.evaluate(() => { __rh.mode = "race"; __rh._raceOnce = true; __rh.home(); __rh.raceScreen(); __rh.pickTrail(); return __rh.mode; }), "race", say("Race from the home screen is a race, also after one from a trailhead's board")); await page.evaluate(() => { __rh.goTo("crawl"); __rh.pickTrail(); }); await ready("map");
  } await shot("map"); assert.deepEqual(await keys(), [], say("map keys are whole"));
  assert.ok(await page.evaluate(() => __rh.tripView.info().hood), say("the map lies on the Bronco's hood")); let P = await pins(); const total = await page.evaluate(() => __rh.tripView.trails.length); assert.ok(P.length > 6, say(P.length + " pins: " + JSON.stringify(P)));
  for (const a of P) for (const b of P) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 30, say(a.says + " and " + b.says + " are too close to tell apart"));
  assert.equal(await page.evaluate(() => __rh.tripView.groups.reduce((n, g) => n + g.ids.length, 0)), total, say("every trail is on the map"));
  const row = await page.evaluate(() => [...document.querySelectorAll(".trip-card")].map(c => __rh.catalog.trails.find(t => t.id === c.dataset.id)).map(t => [t.state === "TRK" ? 1 : 0, t.built.lon])); assert.deepEqual(row, row.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), say("the cards run west to east, places after the trails"));
  const many = P.filter(p => p.many).sort((a, b) => parseInt(b.says) - parseInt(a.says))[0]; await tap(many.x, many.y); await ready("map"); assert.ok(await page.evaluate(() => __rh.tripView.view.w < 1000), say("a tap on a gathered pin looks closer"));
  await page.evaluate(() => __rh.tripView.lookAt(["t34", "t33", "t36"])); await ready("map"); P = await pins(); const near = P.filter(p => p.id); assert.ok(near.length >= 5, say("near to, each trail has its own pin")); assert.match(P.find(p => p.id === "t34").says, /finished/); await shot("near");
  assert.ok(await page.evaluate(() => { const c = [...document.querySelectorAll(".trip-card")].filter(c => !c.hidden).map(c => c.dataset.id); return c.includes("t34") && !c.includes("t38"); }), say("the cards are the trails in view"));
  const inView = () => page.evaluate(() => [...document.querySelectorAll(".trip-card")].filter(c => !c.hidden).map(c => c.dataset.id)); await page.evaluate(() => { const v = __rh.tripView, p = v.spotAt("t38"), a = v.spotAt("t34"); v.view.x += p[0] - a[0]; v.view.y += p[1] - a[1]; v._keep(); v.dirty = true; });
  await page.waitForFunction(() => { const c = document.querySelector('.trip-card[data-id="t38"]'); return c && !c.hidden; }).catch(() => { throw new Error(say("the cards follow a map moved sideways")); }); assert.ok(!(await inView()).includes("t34")); await page.evaluate(() => __rh.tripView.lookAt(["t34", "t33", "t36"])); await ready("map"); P = await pins();
  // ---- the land
  const one = P.find(p => p.id === "t34"); await tap(one.x, one.y); await ready("land"); assert.equal(await page.locator(".trip-bar h2").textContent(), "Hell's Revenge", say("a pin opens its trail")); assert.deepEqual(await keys(), [], say("land keys are whole"));
  const spots = await page.evaluate(() => [...document.querySelectorAll(".stop")].map(b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })), named = json("data/t34/meta.json").obstacles; assert.equal(spots.length, named.length, say("every obstacle is marked"));
  const free = await page.evaluate(() => __rh.tripView.clear()); for (const [x, y] of spots) assert.ok(x > free[0] && y > free[1] && x < free[0] + free[2] && y < free[1] + free[3], say("obstacles are in the picture"));
  const last = spots.length - 1; await tap(...spots[last]); await page.waitForFunction(n => document.querySelector(".trip-stop b") && document.querySelector(".trip-stop b").textContent === n, named[last].name).catch(() => { throw new Error(say("a tap on an obstacle names it")); }); assert.equal(await page.evaluate(() => (document.querySelector(".diamonds").textContent.match(/◆/g) || []).length), named[last].rating); await shot("land");
  const mx = free[0] + free[2] * 0.4, my = free[1] + free[3] * 0.5; await page.evaluate(([x, y]) => { const c = __rh.tripView.canvas, f = (t, x) => c.dispatchEvent(new PointerEvent(t, { pointerId: 5, clientX: x, clientY: y, bubbles: true })); f("pointerdown", x); for (let i = 1; i < 9; i++) f("pointermove", x + i * 9); f("pointerup", x + 72); }, [mx, my]); assert.ok(await page.evaluate(() => __rh.tripView.turn > 0.5), say("a finger turns the land"));
  // ---- the board
  await hit(page.locator("text=To the trailhead")); await ready("board"); assert.deepEqual(await keys(), [], say("the board's keys are whole")); const plank = async t => { await hit(page.locator(".plank", { hasText: new RegExp("^" + t + "$") })); await page.waitForTimeout(120); };
  assert.ok(await page.evaluate(() => { const [x, y, w, h] = __rh.tripView.faceBox(), r = document.querySelector(".trip-board").getBoundingClientRect(); return Math.abs(x - r.left) + Math.abs(y - r.top) + Math.abs(w - r.width) + Math.abs(h - r.height) < 4; }), say("the keys lie on the board"));
  await plank("Rain"); await plank("Night"); await plank("3 opponents"); await ready("board"); await shot("board"); assert.deepEqual(await keys(), [], say("with every row out they still are")); assert.equal(await page.locator(".board-go").textContent(), "Race"); assert.ok(await page.evaluate(() => { const r = document.querySelector(".board-rows"); return r.scrollHeight <= r.clientHeight + 2; }), say("nothing on the board has to be slid to"));
  await plank("No race"); await page.evaluate(() => { window.__old = __rh.tripView; }); await hit(page.locator(".board-go"));
  await page.waitForFunction(() => __rh.state === "drive" && __rh.game, null, { timeout: 60000 }); const d = await page.evaluate(() => ({ id: __rh.game.world.meta.id, night: !!__rh.game.night, wet: __rh.settings.weather, dead: __old.dead, view: __rh.tripView, left: __old.renderer.info.memory.geometries, canvas: document.querySelectorAll(".trip-live").length, race: __rh.mode }));
  assert.equal(d.id, "t34"); assert.ok(d.night, say("night was chosen")); assert.equal(d.wet, "rain"); assert.ok(d.dead && !d.view && !d.canvas, say("the map is put away for the drive")); assert.ok(d.left < 4, say("and lets go of what it held (" + d.left + ")")); assert.ok(!d.race);
  // ---- back out, and the plain list
  await page.evaluate(() => __rh.quit()); await ready("map"); await hit(page.locator(".trip-list")); assert.equal(await page.evaluate(() => __rh.tripView && !__rh.tripView.dead && __rh.tripView.canvas.isConnected), false); assert.ok(await page.locator(".states").count(), say("List is the plain list"));
  await open(); await page.evaluate(() => __rh.pickTrail()); assert.ok(await page.locator(".states").count(), say("and it is remembered")); await hit(page.locator("#menu .bar button", { hasText: /^Map$/ })); await ready("map"); assert.ok(await page.evaluate(() => !JSON.parse(localStorage.getItem("rig-hero-v1")).tripList), say("so is going back to the map"));
  // ---- the other ways in
  if (view === "phone") {
    await page.evaluate(() => __rh.home()); await hit(page.locator(".ways-key")); await hit(page.locator("#sheet .tile", { hasText: "Other places" })); await ready("map"); assert.ok(await page.evaluate(() => __rh.tripView.trails.every(t => t.state === "TRK" && t.id !== "k2")), say("Other places is the places alone, and no circuit"));
    await page.evaluate(() => { __rh.mode = "jobs"; __rh.pickTrail(); }); await ready("map"); assert.ok(await page.evaluate(() => __rh.tripView.trails.every(t => t.state !== "TRK")), say("jobs are on trails"));
    await page.evaluate(() => { __rh.mode = "race"; __rh.pickTrail(); }); await ready("map"); assert.ok(await page.evaluate(() => !__rh.tripView.trails.some(t => t.arena || t.id === "p1")), say("no race where there is none to be had"));
    // a race asked for on one board is for that drive only
    await page.evaluate(() => { __rh.mode = ""; __rh.pickTrail(); }); await ready("map"); await hit(page.locator('.trip-card[data-id="t34"]')); await ready("land"); await hit(page.locator("text=To the trailhead")); await ready("board"); await plank("1 opponent"); const went = await page.evaluate(() => { let id = ""; const was = __rh.drive; __rh.drive = t => { id = t; }; document.querySelector(".board-go").click(); __rh.drive = was; return [id, __rh.mode]; }); assert.deepEqual(went, ["t34", "race"]);
    await page.evaluate(() => __rh.pickTrail()); await ready("map"); assert.equal(await page.evaluate(() => __rh.mode), "", say("the next pick is a plain drive again"));
    // no second picture to be had: the list
    await page.evaluate(() => { const was = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : was.call(this, k, ...a); }; __rh.pickTrail(); HTMLCanvasElement.prototype.getContext = was; }); assert.ok(await page.locator(".states").count(), say("without 3D it is the list"));
  }
  assert.deepEqual(errs, []); await ctx.close(); console.log(view + ": map, land, board, drive and list");
}
try { for (let i = 0; i < VIEWS.length; i += 2) await Promise.all(VIEWS.slice(i, i + 2).map(check)); console.log("Trip planning check passed."); } finally { await browser.close(); s.close(); }
