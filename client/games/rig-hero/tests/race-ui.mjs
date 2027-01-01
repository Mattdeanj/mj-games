// node tests/race-ui.mjs
// Race mode as a player meets it, on phone screens: the Race screen's pickers, a rival's own rig and gear through the
// Garage (yours untouched), the convoy rig's own gear, then a race on a trail: the grid, the lights holding every rig,
// rivals that drive, Back to trail as a real hold, a skip that makes the result not count, and the results sheet.
// SHOT=dir saves pictures. ONLY=race skips the screens before the race.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SHOT = process.env.SHOT, shot = (page, name) => SHOT ? page.screenshot({ path: SHOT + "/" + name + ".png" }) : null;
const fits = async (page, what) => { const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 1, what + ": nothing runs off the side of the screen (" + o + " px)"); };
const save = page => page.evaluate(() => JSON.parse(localStorage.getItem("rig-hero-v1")));
const open = async (W, H, q = "", start) => {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(e.message));
  if (start) await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", v); }, JSON.stringify(start));
  await page.goto(s.url + "?hook=1" + q); await page.waitForFunction(() => window.__rh && window.__rh.save); return page;
};

// ---- the screens before the race
for (const [view, W, H] of process.env.ONLY === "race" ? [] : [["phone", 393, 852], ["phone-short", 393, 660], ["phone-side", 852, 393]]) {
  const page = await open(W, H, "", { gear: ["winch", "air-lockers", "coilovers"], rivals: { brick: { g: 0.8, w: 1, b: 2, l: 0 } }, settings: { quality: "low" } });
  await page.evaluate(() => window.__rh.raceScreen()); await fits(page, view + " race screen"); await shot(page, "race-" + view);
  assert.equal(await page.locator(".race-car").count(), 8, view + ": a full grid on a phone is you and seven rivals");
  assert.match(await page.locator('.race-car[data-who="brick"]').innerText(), /grudge.*wrecked this one once.*lead 2 to 0/i, view + ": what is between you and a driver is on the card");
  const names = () => page.evaluate(() => window.__rh.save.race.cars.map(c => c.who)), was = await names(); assert.equal(new Set(was).size, was.length, view + ": nobody is on the grid twice");
  await page.locator('.race-car[data-who="brick"]').getByText("Swap driver").tap(); const now = await names(); assert.notEqual(now[0], "brick"); assert.equal(new Set(now).size, now.length, view + ": a swapped driver changes places");
  await page.getByText("Sports cars", { exact: true }).tap(); assert.ok(await page.evaluate(() => new Set(window.__rh.save.race.cars.map(c => c.rig)).size >= 6), view + ": all rivals dealt new cars"); await page.getByText("Off-road mix", { exact: true }).tap(); await fits(page, view + " race screen, dealt");
  const mine = await page.evaluate(() => JSON.parse(JSON.stringify(window.__rh.save)));
  // the three pickers
  await page.locator('[aria-label="Computer opponents"] button').nth(2).tap(); await page.locator('[aria-label="Difficulty"] button').nth(0).tap(); await page.locator('[aria-label="Length"] button').nth(1).tap();
  let a = await save(page); assert.deepEqual([a.race.n, a.race.level, a.race.end], [3, "easy", "medium"], view + ": rivals, difficulty and length are kept");
  assert.equal(await page.locator(".race-car").count(), 4, view + ": one card for you and one for each rival");
  // a rival's own rig and gear, through the Garage
  await page.getByText("Change rig and setup", { exact: true }).first().tap(); await page.waitForSelector(".card-pick:not([hidden])"); await fits(page, view + " rival's garage"); await shot(page, "rival-" + view);
  const pick = await page.evaluate(() => { const was = window.__rh.save.race.cars[0]; const rig = [...document.querySelectorAll(".card-pick:not(.gear-pick)")].find(c => !c.hidden && c.dataset.id !== was.rig && !c.disabled).dataset.id; return { rig, had: was.gear.slice() }; });
  await page.locator('.card-pick:not(.gear-pick)[data-id="' + pick.rig + '"]').tap();
  const card = await page.evaluate(() => { const c = [...document.querySelectorAll(".gear-pick")].find(c => !c.disabled && !c.hidden); return c.dataset.id; });
  await page.getByRole("button", { name: "Gear", exact: true }).tap(); await page.locator('.gear-pick[data-id="' + card + '"]').tap();
  await page.locator("#menu .key:visible", { hasText: /^Done$/ }).first().tap(); await page.waitForSelector(".race-car");
  a = await save(page);
  assert.equal(a.race.cars[0].rig, pick.rig, view + ": the rival drives the rig picked for it");
  assert.notEqual(a.race.cars[0].gear.includes(card), pick.had.includes(card), view + ": the rival's gear card changed");
  assert.equal(a.rig, mine.rig, view + ": your own rig is untouched"); assert.deepEqual(a.gear, mine.gear, view + ": your own gear is untouched"); assert.deepEqual(a.fit, mine.fit, view + ": your own mods are untouched");
  // the convoy rig's own gear
  await page.evaluate(() => { const a = window.__rh; a.mode = ""; a.garage(false); a.garagePlace("shop"); });
  await page.selectOption(".convoy-pick select", { index: 2 }); await page.getByText("Gear and mods", { exact: true }).tap(); await page.getByRole("button", { name: "Gear", exact: true }).tap(); await page.waitForSelector(".gear-pick"); await fits(page, view + " convoy rig's garage");
  const before = await save(page); const card2 = await page.evaluate(() => [...document.querySelectorAll(".gear-pick")].find(c => !c.disabled && c.getAttribute("aria-pressed") === "true").dataset.id);      // one it carries: the deck may be full
  await page.locator('.gear-pick[data-id="' + card2 + '"]').tap(); await page.locator("#menu .key:visible", { hasText: /^Done$/ }).first().tap(); await page.waitForSelector(".convoy-pick");
  a = await save(page);
  assert.ok(a.convoyBuild && a.convoy, view + ": the convoy rig has a setup of its own");
  assert.notEqual(a.convoyBuild.gear.includes(card2), before.kits.race.includes(card2), view + ": its gear differs from yours by the card changed");
  assert.deepEqual(a.gear, mine.gear, view + ": your gear is still untouched");
  const cg = await page.evaluate(() => { const g = window.__rh.convoyGear(); return g ? [...g] : null; }); assert.ok(cg && cg.includes(card2) !== before.kits.race.includes(card2), view + ": the game is handed the convoy rig's own gear");
  assert.deepEqual(page.errs, [], view + ": no errors"); await page.context().close();
  console.log(view.padEnd(12), "race screen, a rival's setup and the convoy rig's setup");
}

// ---- a race
for (const [view, W, H] of [["phone", 393, 852], ["phone-side", 852, 393]]) {
  const page = await open(W, H, "&trail=t17&mode=race", { race: { grid: 1, n: 3, level: "easy", end: "short", cars: ["ford-bronco", "toyota-older", "defender-new"].map(rig => ({ rig, gear: ["air-lockers"], fit: {} })) }, settings: { quality: "low" } });
  await page.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
  const st = n => page.evaluate(async n => { const g = window.__rh.game, r = g.race; for (let i = 0; i < n * 60; i++) { g.tick(1 / 60); if (i % 30 === 0) await new Promise(f => setTimeout(f, 4)); } g.hud.frame(0);      // (game time run fast, with pauses in which ground can load)
    return { state: r.state, s: g.s, v: g.veh.fwdSpeed, busy: g.busy, line: r.line(false), fin: r.fin, cars: r.cars.map(c => ({ s: c.s, v: c.veh.fwdSpeed, done: !!c.done })), lamps: !!document.querySelector(".racelamps"), marks: document.querySelectorAll(".t-bar .rv").length,
      change: [...document.querySelectorAll("#hud button")].filter(b => /change rig/i.test(b.textContent) && b.offsetParent).length }; }, n);
  await page.evaluate(() => { window.__rh.hooks = { input: () => ({ drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });      // a thumb on the gas from the start
  await page.evaluate(() => { window.__rh.game.running = false; });      // the check runs the clock itself
  let a = await st(2); await shot(page, "grid-" + view);
  assert.equal(a.cars.length, 3, view + ": three rivals on the grid"); assert.equal(a.state, "lights"); assert.ok(a.lamps, view + ": the start lights show");
  assert.ok(Math.abs(a.v) < 0.5 && a.cars.every(c => Math.abs(c.v) < 0.5), view + ": nobody moves before the lights, gas or no gas");
  assert.equal(a.marks, 3, view + ": each rival has a mark on the progress bar"); assert.equal(a.change, 0, view + ": no rig swap in a race"); assert.match(a.line, /of 4/);
  const s0 = a.cars.map(c => c.s);
  // the lights go out: hand the wheel to a driver, and the rivals go too
  await page.evaluate(async () => { const m = await import("./js/race-driver.js"), g = window.__rh.game, d = new m.RaceDriver(g.world, g.veh, "hard", { finish: g.race.fin, others: () => g.race.field }); window.__rh.hooks = { input: (g, dt) => d.input(dt) }; window.__d = d; });
  a = await st(12); await shot(page, "run-" + view);
  assert.equal(a.state, "run"); assert.ok(a.s > 20, view + ": you are away, at " + a.s.toFixed(0) + " m"); assert.ok(a.cars.every((c, k) => c.s > s0[k] + 15), view + ": every rival is racing: " + JSON.stringify(a.cars.map((c, k) => [s0[k].toFixed(0), c.s.toFixed(0), c.v.toFixed(1)])));
  // you run into one of them, and it goes over: said out loud, and remembered
  if (W < H) { const m = await page.evaluate(() => { const r = window.__rh.game.race, c = r.cars[1]; r._met(c, r.me, 0.5); const none = c.temper.anger; const s = c.s; c.s = r.me.s + 3; r._met(c, r.me, 6); c.s = s; const hit = c.temper.anger; r._wreck(c); return { none, hit, now: c.temper.anger, w: c.wrecked, who: c.who.id, other: r.cars[0].temper.anger, say: document.querySelector("#hud").innerText }; });
    assert.ok(m.none === 0 && m.hit > 0 && m.now > 0.5 && m.w === 1 && m.other === 0, view + ": only the one you wrecked minds, and it minds: " + JSON.stringify(m)); assert.match(m.say, /You wrecked/, view + ": and says so"); page.sore = m.who; }
  // Back to trail costs real seconds, not clock seconds
  const clock = await page.evaluate(() => { const g = window.__rh.game; g.reset(); return [g.busy, g.penalty]; });
  assert.ok(!clock[0] && clock[1] === 0, view + ": Back to trail in a race costs no hold and no clock seconds (" + clock + ")");
  a = await st(5); assert.ok(!a.busy && a.v > 1, view + ": driving again straight away");
  if (W > H) {      // on its side: a skip, and the result must say it does not count
    await page.evaluate(() => { window.__rh.game.busy = 0; }); await page.tap(".t-skip:not(.t-again)");
    assert.ok(await page.evaluate(() => { const g = window.__rh.game, ok = !!g.skipped; g.busy = 0; g._spawn(g.race.fin - 12); window.__d.moved(g.race.fin - 12); return ok; }), view + ": Skip still works in a race");
    for (let k = 0; k < 20 && !(await page.evaluate(() => window.__rh.game.done)); k++) await st(3);
    assert.ok(await page.evaluate(() => window.__rh.game.done), view + ": over the line " + JSON.stringify(await page.evaluate(() => { const g = window.__rh.game; return [g.s, g.race.fin, g.busy, g.veh.fwdSpeed, g.inp, g.race.state, g.world.length]; }))); await page.waitForSelector("#sheet:not([hidden])");
    const txt = await page.locator("#sheet").innerText(); assert.match(txt, /not counted/i, view + ": a skipped race is not counted"); assert.ok(!(await save(page)).raceBest, view + ": and it leaves no best");
  } else {
    for (let k = 0; k < 60 && !(await page.evaluate(() => window.__rh.game.done)); k++) await st(5);
    await page.waitForSelector("#sheet:not([hidden])"); await shot(page, "result-" + view); await fits(page, view + " results");
    const txt = await page.locator("#sheet").innerText(); assert.match(txt, /you won|you finished/i); assert.match(txt, /race again/i);
    assert.equal((txt.match(/\b(1st|2nd|3rd|4th)\b/g) || []).length >= 4, true, view + ": all four places are listed");
    const b = (await save(page)).raceBest; assert.ok(b && b.t17 && b.t17.of === 4 && b.t17.level === "easy", view + ": the result is kept as the trail's best");
    const mem = (await save(page)).rivals; assert.ok(mem && mem[page.sore].g > 0.4 && mem[page.sore].w === 1 && Object.keys(mem).length === 3, view + ": what happened is kept for the next race: " + JSON.stringify(mem)); assert.match(txt, /wrecked them/i);
    assert.equal(b.t17.pos, 1, view + ": a Hard driver in the same rig beats Easy rivals after one put-back");
  }
  assert.deepEqual(page.errs, [], view + ": no errors"); await page.context().close();
  console.log(view.padEnd(12), "grid, lights, race, Back to trail,", W > H ? "skip not counted" : "results");
}
await browser.close(); s.close();
console.log("Race screens check passed.");
