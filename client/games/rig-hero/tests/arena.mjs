// The freestyle arena (trail k4) in a real browser: it loads, a backflip off the mound lands and scores, cars crush,
// rear steering tightens the turn, a run ends with a score that is saved, and a stock rig can drive there too.
//   node client/games/rig-hero/tests/arena.mjs        ("Arena check passed.")
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errs = [], fails = [];
const check = (ok, what) => { console.log((ok ? "ok    " : "FAIL  ") + what); if (!ok) fails.push(what); };

// page.evaluate gets the body as text: wrap the function so it runs with the helpers in scope
const body = fn => "return (" + fn.toString() + ")();";
async function go(rig, fn) {
  const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage();
  page.on("pageerror", e => errs.push(rig + ": " + e.message));
  await page.goto(s.url + "?trail=k4&hook=1&rig=" + rig);
  await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
  const out = await page.evaluate(async (code) => {
    const app = window.__rh, g = app.game; g.running = false;
    const run = (secs, input, each) => { let t = 0; app.hooks = { input: () => input(t) }; for (; t < secs; t += 1 / 60) { g.tick(1 / 60); if (each) each(t); } };
    const A = g.arena, v = g.veh, log = [], award = A._award.bind(A); A._award = (n, p, big) => { log.push(n); award(n, p, big); };
    const set = (x, z) => { v.place(x, z, Math.PI / 2); for (let i = 0; i < 60; i++) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); };
    const K = (drive, brake = 0, steer = 0) => ({ drive, brake, steer, reverse: false, handbrake: false });
    const mph = () => v.fwdSpeed * 2.237, line = z => Math.max(-1, Math.min(1, (z - v.p[2]) * 0.3 - (v.heading() - Math.PI / 2) * 2));
    return await (new Function("g", "A", "v", "run", "log", "app", "set", "K", "mph", "line", code))(g, A, v, run, log, app, set, K, mph, line);
  }, body(fn));
  await page.close(); return out;
}

const gd = await go("grave-digger", () => {
  const r = {};
  // a backflip: up the mound at 30 mph, gas held in the air until the rig is nearly round, then hands off
  A.start(); let last = 0, flew = false;
  run(12, () => { const a = A.air;
    if (a) { flew = true; const rate = (a.pitch - last) * 60; last = a.pitch; return K(6.283 - a.pitch > rate / 2.4 + 0.15 ? 1 : 0); }
    last = 0; return flew ? K(0, 0.7) : K(mph() < 30 ? 1 : 0.1); });
  r.flip = log.slice(); r.flipScore = A.score; r.mult = A.mult;
  // the run ends when the clock does, and the score is kept
  A.t = 0.2; run(1.2, () => K(0, 1)); r.state = A.state; r.final = A.score;      // a last landing may still count after flipScore was noted
   r.saved = app.save.freestyle && app.save.freestyle["grave-digger"] && app.save.freestyle["grave-digger"].score; r.card = !A.card.hidden;
  // a slow drive over the row of six cars
  A.start(); log.length = 0; set(-55, -23); run(14, () => K(mph() < 8 ? 0.5 : 0, v.p[0] > 0 ? 1 : 0, line(-23)));
  r.crushed = A.cars.filter(c => c.k < 0.6).length; r.crushLog = log.filter(n => n === "Car crushed").length; r.up = v.m[4];
  // Start puts every car back
  A.start(); r.fresh = A.cars.every(c => c.k === 1);
  // full lock at a walking pace, with and without the rear wheels steering: how wide the circle is. Taken from how far
  // the rig goes for each bit it turns, on the clear floor in the second and third seconds (a full circle from here
  // runs into the cars, and where the truck then hangs up decided the old measure, not its steering).
  for (const on of [true, false]) { v.rearOn = on; set(-20, 14); let far = 0, turned = 0, px, pz, ph; run(3.3, () => K(mph() < 6 ? 0.4 : 0, 0, 1), t => { const hd = v.heading(); if (t > 2 && px !== undefined) { far += Math.hypot(v.p[0] - px, v.p[2] - pz); let d = hd - ph; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turned += d; } px = v.p[0]; pz = v.p[2]; ph = hd; }); r[on ? "circleRear" : "circle"] = 2 * far / Math.abs(turned); }
  v.rearOn = true;
  // flat out and full lock: a cyclone, and still on its wheels
  set(-20, 14); log.length = 0; run(7, () => K(1, 0, 1)); run(2, () => K(0, 1)); r.cyclone = log.slice(); r.cycloneUp = v.m[4];
  // flat out into the wall: the rig stays in the arena
  set(20, 0); let far = -99; run(8, () => K(1), () => { far = Math.max(far, A.out(v.p[0], v.p[2])); }); r.far = far; r.in = A.out(v.p[0], v.p[2]) < 0;
  // on its roof: Flip upright sets it back
  v.q = [0, 0, 1, 0]; v._basis(); run(0.2, () => K(0)); g.reset(); r.upAgain = v.m[4]; r.penalty = g.penalty;
  return r;
});
check(gd.flip.includes("Backflip") && gd.flipScore >= 2500, "Grave Digger lands a backflip off the mound and it scores (" + gd.flip.join(", ") + "; " + gd.flipScore + ")");
check(gd.mult > 1, "tricks build the multiplier (x" + gd.mult + ")");
check(gd.state === "done" && gd.saved === gd.final && gd.final >= gd.flipScore && gd.card, "the run ends with a score card and the best score is saved (" + gd.saved + ")");
check(gd.crushed >= 5 && gd.crushLog >= 5 && gd.up > 0.8, "driving over the row crushes the cars (" + gd.crushed + " of 6) and leaves the truck upright");
check(gd.fresh, "Start puts every car back in one piece");
check(gd.circleRear < gd.circle * 0.7, "rear steering tightens the turn (" + gd.circleRear.toFixed(1) + " m across against " + gd.circle.toFixed(1) + " m)");
check(gd.cyclone.some(n => /Cyclone|Donut/.test(n)) && gd.cycloneUp > 0.8, "flat out at full lock is a cyclone that stays on its wheels (" + gd.cyclone.join(", ") + ")");
check(gd.in && gd.far < 3.2, "flat out into the wall, the truck stays in the arena (got " + gd.far.toFixed(1) + " m up the bank)");
check(gd.upAgain > 0.9 && gd.penalty === 0, "Flip upright sets a truck on its roof back on its wheels at no cost");

const jl = await go("jeep-wrangler-jl", () => {
  const r = {}; r.key = !!g.hud.act.rearSteer;
  A.start(); set(-55, -23); run(10, () => K(mph() < 20 ? 0.8 : 0, v.p[0] > 5 ? 1 : 0, line(-23))); r.x = v.p[0]; r.ok = isFinite(v.p[0] + v.p[1] + v.p[2]); r.log = log.slice();
  return r;
});
check(jl.ok && !jl.key, "a stock Wrangler drives in the arena, with no rear steering key (reached x " + jl.x.toFixed(0) + "; " + (jl.log.join(", ") || "no tricks") + ")");
check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
await b.close(); s.close();
console.log(fails.length ? fails.length + " arena checks failed." : "Arena check passed.");
process.exit(fails.length ? 1 : 0);
