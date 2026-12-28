// node tests/recovery-jobs.mjs [folder for screenshots] : recovery jobs in a real browser at phone size.
// From the home screen to the results: a stuck rig stays put with nobody pulling, a hard one beats high range and gives in
// to low range with the lockers on, the winch hooks to it with a tap, and every job done brings up the score.
// Prints "Recovery jobs check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, out = process.argv[2];
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
async function open(q, w = 393, h = 852) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: out ? 2 : 1, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  page.on("pageerror", e => ok(false, "page error: " + e.message));
  await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: ["winch"], settings: { quality: "low" } })));
  await page.goto(s.url + q); return page;
}
const shot = (page, n) => out ? page.screenshot({ path: out + "/" + n + ".png" }) : null;
const started = page => page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running, null, { timeout: 120000 });
// Hands the drive to the test: the draw loop stops and time is stepped by hand.
const hold = page => page.evaluate(() => {
  const g = __rh.game, sleep = ms => new Promise(r => setTimeout(r, ms)); g.running = false;
  const T = window.T = { inp: { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }, draw() { g._camera(1, true); for (let i = 0; i < 40; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); g.render(); },
    run(t, until) { let k = 0; for (; k < t && !(until && until()); k += 1 / 60) g.tick(1 / 60); return k; },
    async near() { const j = g.jobs.job; g.skipAhead(); for (let i = 0; i < 300 && !j.state; i++) { T.run(0.1); await sleep(25); } return !!j.state; },
    // park on the trail past the stuck rig, nose away from it
    park(m, level) { const j = g.jobs.job, c = g.jobs.c, o = g.world.pathAt(j.s + m, {}); if (level) j.level = level; g.veh.winch = null; c.set(); j.state = "wait"; g.veh.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); g.veh.setTC("4H"); g.veh.rearLock = g.veh.frontLock = false; g.veh.pressure = 0; T.inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; T.run(1.5); },
    gas(d) { T.inp = { drive: d, brake: 0, steer: 0, reverse: false, handbrake: false }; } };
  __rh.hooks = { input: () => T.inp };
});

// ---- the way in: home, the trail list, the trail
{
  const page = await open("?hook=1"); await page.waitForSelector(".tile");
  await shot(page, "home");
  await page.locator(".ways-key").click(); await page.getByRole("button", { name: /Recovery jobs/ }).click(); await page.waitForSelector(".trip-card"); await shot(page, "pick");
  ok(await page.evaluate(() => __rh.mode === "jobs" && !/Race circuits|Drag strip/.test(document.getElementById("menu").textContent)), "the tile opens the trail map in jobs mode, trails only");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  ok(await page.evaluate(() => __rh.mode === ""), "going home puts the plain mode back"); await page.context().close();
}
// ---- the pulls, on a trail with ordinary ground
{
  const page = await open("?trail=t22&mode=jobs&hook=1&seed=7&stuck=humvee&gear=winch"); await started(page); await hold(page);
  const r = await page.evaluate(async () => {
    const g = __rh.game, J = g.jobs, R = { n: J.list.length, names: J.list.map(j => j.rig.id) };
    R.near = await T.near(); if (!R.near) return R; const c = J.c, j = J.job;
    T.park(9, 3); const p = [c.veh.p[0], c.veh.p[2]]; T.run(3); R.drift = Math.hypot(c.veh.p[0] - p[0], c.veh.p[2] - p[1]);
    g.toggleStrap(); R.strap = c.strap; T.gas(0.35); T.run(12, () => j.state === "done"); R.high = j.state; c.unstrap();
    T.park(9, 3); T.run(0.5); R.key = !g.hud.act.strap.hidden; return R;
  });
  ok(r.n === 4 && new Set(r.names).size === r.n && !r.names.includes("jeep-wrangler-jl"), "four different rigs are stuck, none of them yours");
  ok(r.near, "Skip sets you down by the first one"); ok(r.drift < 0.05, "it stays put with nobody pulling (moved " + (r.drift || 0).toFixed(3) + " m)");
  ok(r.strap && r.key, "the Strap key shows and hooks up"); ok(r.high !== "done", "a hard one does not come out in 4H on open axles");
  await page.evaluate(() => T.draw()); await shot(page, "strap-ready");
  const w = await page.evaluate(() => {
    const g = __rh.game, J = g.jobs, j = J.job, c = J.c; g.veh.setTC("4L"); g.veh.rearLock = g.veh.frontLock = true; g.veh.pressure = 2;
    g.toggleStrap(); T.gas(0.7); const t = T.run(30, () => j.state === "done"); const R = { done: j.state, t, total: J.total, score: j.score }; T.draw(); return R;
  });
  ok(w.done === "done" && w.total > 1500, "4L, lockers and low tyres pull it out in " + w.t.toFixed(1) + " s for " + w.total); await shot(page, "strap-out");
  // the next one by winch: aim, then tap the rig on screen
  const tap = await page.evaluate(async () => {
    T.inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; T.run(4); const near = await T.near(); if (!near) return null; T.park(17, 1);
    const g = __rh.game, c = g.jobs.c; g.useGear("winch"); g.orbit = Math.PI; for (let i = 0; i < 60; i++) g._camera(0.05); T.draw();
    const v = g.camera.position.clone().set(c.veh.p[0], c.veh.p[1], c.veh.p[2]).project(g.camera), r = g.app.canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, z: v.z };
  });
  ok(tap && tap.z < 1, "the second rig is there and in view"); if (tap) await page.evaluate(q => __rh.game._aimAt({ clientX: q.x, clientY: q.y }), tap);
  const m = await page.evaluate(() => { const g = __rh.game, J = g.jobs, j = J.job, c = J.c, on = c.winched; T.inp.brake = 1; T.run(1.5); T.draw(); return { on, j: J.i }; });
  ok(m.on, "a tap on it hooks the winch to it"); await shot(page, "winch");
  const n = await page.evaluate(() => { const J = __rh.game.jobs, j = J.job; T.run(40, () => j.state === "done"); return { st: j.state, how: j.how }; });
  ok(n.st === "done" && n.how === "winch", "the winch pulls it out with your brakes on");
  // changing rig keeps the jobs done
  const k = await page.evaluate(() => { const J = __rh.game.jobs, a = J.snapshot(); J.resume(JSON.parse(JSON.stringify(a))); return J.i === a.i && J.total === a.total && J.list[0].state === "done"; });
  ok(k, "a change of rig keeps the jobs done and the score");
  // the rest, then the results
  await page.evaluate(async () => { const g = __rh.game, J = g.jobs; while (J.job) { const j = J.job; T.inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; T.run(3.5); if (!await T.near()) break; T.park(9, 1); g.veh.setTC("4L"); g.veh.rearLock = g.veh.frontLock = true; g.veh.pressure = 2; g.toggleStrap(); T.gas(0.7); T.run(40, () => j.state === "done"); if (j.state !== "done") { j.state = "pull"; J._done(j); window.forced = (window.forced || 0) + 1; } } T.run(4); });
  await page.waitForSelector("#sheet dl.result", { timeout: 8000 }).catch(() => 0);
  const z = await page.evaluate(() => ({ text: document.getElementById("sheet").textContent, save: __rh.save.jobs && __rh.save.jobs.t22, total: __rh.game.jobs.total, best: __rh.save.best.t22, forced: window.forced || 0 }));
  ok(/Every rig is out/.test(z.text) && z.save && z.save.score === z.total, "the results add it up and the best score is kept (" + z.total + ")"); ok(!z.best, "a jobs run is not a trail time"); ok(!z.forced, "every rig on this trail could be pulled out");
  await shot(page, "results"); await page.context().close();
}
await b.close(); s.close(); console.log(bad ? bad + " failed." : "Recovery jobs check passed."); process.exit(bad ? 1 : 0);
