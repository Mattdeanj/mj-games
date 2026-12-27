// node tests/hitch.mjs [folder for screenshots] : Hitch the tow truck, in a real browser at phone size.
// He is under More in the Garage with his own picture, comes with a winch and a tow strap that take no gear slot, his
// face and his wrecker parts load, a strap hooked at his back is on the hook of his boom, his beacons come on, and he
// pulls a stuck rig out on a recovery job. Prints "Hitch check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, out = process.argv[2];
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
async function open(q, save) {
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: out ? 2 : 1, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  page.on("pageerror", e => ok(false, "page error: " + e.message));
  await page.addInitScript(v => localStorage.setItem("rig-hero-v1", JSON.stringify(v)), save);
  await page.goto(s.url + q); return page;
}
const shot = (page, n) => out ? page.screenshot({ path: out + "/" + n + ".png" }) : null;
// ---- the Garage: under More, with his picture, and his winch and strap fitted without a slot
{
  const page = await open("?hook=1", { rig: "hitch", gear: [], gearMine: true, settings: { quality: "low" } }); await page.waitForSelector(".tile");
  await page.evaluate(() => __rh.garage());
  await page.waitForSelector('.card-pick[data-id="hitch"]');
  const g = await page.evaluate(async () => {
    const c = document.querySelector('.card-pick[data-id="hitch"]'), img = c.querySelector("img"); c.scrollIntoView(); await new Promise(r => { if (img.complete) r(); else { img.onload = img.onerror = r; } });
    const fitted = [...document.querySelectorAll("[data-id]")].filter(e => e.getAttribute("aria-pressed") === "true" && ["winch", "tow-strap"].includes(e.dataset.id)).map(e => e.dataset.id);
    const head = [...document.querySelectorAll("h3, h4, .sub, p")].map(e => e.textContent).find(t => /^Gear: /.test(t)) || "";
    return { shown: !c.hidden, name: c.textContent, pic: img.naturalWidth, more: __rh.constructor && !!document.querySelector(".more-rigs"), fitted, head, save: __rh.save.gear.length };
  });
  ok(g.shown && /Hitch/.test(g.name) && g.pic === 960, "he is in the Garage's More list, shown because he is the rig in use, with his own picture");
  ok(g.fitted.includes("winch") && g.fitted.includes("tow-strap") && /Gear: 0 of/.test(g.head) && g.save === 0, "his winch and tow strap show as fitted and take no slot (" + g.head + ")");
  await shot(page, "garage"); await page.context().close();
}
// ---- on a recovery job
{
  const page = await open("?trail=t22&rig=hitch&mode=jobs&hook=1&seed=7&stuck=jeep-wrangler-jl&gear=", { rig: "hitch", gear: [], gearMine: true, settings: { quality: "low" } });
  await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running, null, { timeout: 120000 });
  const r = await page.evaluate(async () => {
    const g = __rh.game, sleep = ms => new Promise(r => setTimeout(r, ms)); g.running = false;
    let inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; __rh.hooks = { input: () => inp };
    const run = (t, until) => { let k = 0; for (; k < t && !(until && until()); k += 1 / 60) g.tick(1 / 60); return k; };
    const R = { gear: [...g.gear].sort().join(), winchKey: !!g.hud.act.winch, alive: !!(g.alive && g.alive.ok), wrecker: !!(g.wrecker && g.wrecker.ok) };
    const J = g.jobs, j = J.job; g.skipAhead(); for (let i = 0; i < 300 && !j.state; i++) { run(0.1); await sleep(25); } R.near = !!j.state; if (!R.near) return R;
    // at rest: the hook hangs under the boom
    g.render(); const W = g.wrecker, P = W.hook.position.clone(); R.hang = W.tip.y - P.y; R.calm = g.alive.mood;
    // park on the trail past the stuck rig, nose away from it, and hook the strap
    const c = J.c, o = g.world.pathAt(j.s + 9, {}); g.veh.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); g.veh.setTC("4L"); g.veh.rearLock = g.veh.frontLock = true; g.veh.pressure = 2; run(1.5);
    g.toggleStrap(); R.strap = c.strap; R.end = g.veh.strap && g.veh.strap.end; run(0.2); g.render();
    const st = g.veh.strap, h = W.hook.getWorldPosition(P.clone()); R.onHook = Math.hypot(h.x - st.hx, h.y - st.hy, h.z - st.hz);
    const a = W.beacon.emissiveIntensity; run(0.25); g.render(); R.flash = W.beacon.emissiveIntensity !== a || a > W.glow * 0.31;
    inp = { drive: 0.7, brake: 0, steer: 0, reverse: false, handbrake: false }; let strain = false; R.t = run(40, () => { if (g.alive.mood === "launch") strain = true; g.alive.update(1 / 60, g.camera, false); return j.state === "done"; }); R.strain = strain;
    R.done = j.state; R.how = j.how; R.total = J.total;
    g._camera(1, true); for (let i = 0; i < 40; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); g.render();
    return R;
  });
  ok(r.gear === "tow-strap,winch" && r.winchKey, "with no gear cards picked he still has his winch and tow strap (" + r.gear + ")");
  ok(r.alive && r.wrecker, "his face and his wrecker parts are in the model"); ok(r.near, "Skip sets him down by the stuck rig");
  ok(Math.abs(r.hang - 1.02) < 0.06 && r.calm === "calm", "at rest the hook hangs from the boom (" + (r.hang || 0).toFixed(2) + " m of line)");
  ok(r.strap && r.end === -1 && r.onHook < 0.03, "the strap goes on at his back, on the hook of his boom (" + (r.onHook * 100).toFixed(1) + " cm off)");
  ok(r.flash, "his beacons come on with a line hooked up"); ok(r.strain, "he grits his teeth while the strap pulls");
  ok(r.done === "done" && r.how === "strap" && r.total > 0, "he pulls the stuck rig out in " + (r.t || 0).toFixed(1) + " s for " + r.total);
  await shot(page, "job"); await page.context().close();
}
await b.close(); s.close(); console.log(bad ? bad + " failed." : "Hitch check passed."); process.exit(bad ? 1 : 0);
