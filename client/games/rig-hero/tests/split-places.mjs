// node tests/split-places.mjs [trail ids]      split screen on each kind of place: both rigs start clear of each other and drive.
// Then, by the kind of place: Regroup in the Playground, Start asking the other driver on the drag strip, and on a trail a
// race and a Regroup with Kid controls on for player 2 (a child is never asked, and never left behind).
// (About 30 s a place. Two runs side by side with different ids finish sooner.) SHOTS=dir saves a picture of each.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")); const { chromium } = pw.default || pw;
const web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"] });
const ids = process.argv.slice(2); let bad = 0;
for (const t of ids.length ? ids : ["k4", "p1", "k3", "k5", "k20", "k30", "k7", "k6"]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 760 } }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  try {
  await page.addInitScript(() => { if (window.parent === window) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, split: { layout: "side", quality: "low" }, settings: { quality: "low", sound: false } })); });
  await page.goto(web.url + "?hook=1"); await page.waitForFunction(() => window.__rh); await page.waitForSelector("#menu .tile");
  await page.evaluate(t => { __rh.splitScreen(); __rh.drive(t); }, t);
  await page.waitForFunction(() => { const f = [...document.querySelectorAll(".split iframe")]; return f.length === 2 && f.every(x => x.contentWindow.__rh && x.contentWindow.__rh.seat && x.contentWindow.document.querySelector("#menu button")); }, null, { timeout: 60000 });
  await page.evaluate(() => { for (const f of document.querySelectorAll(".split iframe")) f.contentWindow.__rh.seatReady(); });
  await page.waitForFunction(() => [...document.querySelectorAll(".split iframe")].every(f => { const w = f.contentWindow; return w.__rh.game && w.__rh.game.running; }), null, { timeout: 150000 });
  const a0 = await page.evaluate(() => [...document.querySelectorAll('.split iframe')].map(f => [...f.contentWindow.__rh.game.veh.p])); await page.waitForFunction(() => [...document.querySelectorAll('.split iframe')].every(f => [...f.contentWindow.__rh.game.remotes.values()].some(r => r && r.seen)), null, { timeout: 60000 }); await page.waitForTimeout(2000);
  const st = () => page.evaluate(() => [...document.querySelectorAll(".split iframe")].map(f => { const v = f.contentWindow.__rh.game.veh; return { p: [...v.p] }; }));
  const a = await st(); await page.evaluate(() => { for (const f of document.querySelectorAll(".split iframe")) f.contentWindow.__rh.hooks = { input: () => ({ drive: 0.5, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });
  await page.waitForTimeout(6000); const c = await st(), d = (x, y) => Math.hypot(...x.map((v, i) => v - y[i])).toFixed(1);
  const gap = +d(a0[0], a0[1]), go = [0, 1].map(i => +d(a[i].p, c[i].p)), ok = gap > 5 && gap < 25 && go[0] > 0.5 && go[1] > 0.5 && !errs.length; if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", t, "start " + gap + " m apart, drove " + go.join(" and ") + " m", errs.join("; "));
  const H = (n, fn, arg) => page.frames().find(f => f.url().includes("seat=" + n)).evaluate(fn, arg), say = (ok, what) => { if (!ok) bad++; console.log((ok ? "ok  " : "FAIL") + "   " + what); }, both = async () => { const q = await st(); return +d(q[0].p, q[1].p); }, rest = () => page.evaluate(() => { for (const f of document.querySelectorAll(".split iframe")) f.contentWindow.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });
  const kind = await H(1, () => { const g = window.__rh.game; return g.play ? "play" : g.drag ? "drag" : g.race && !g.world.meta.paved ? "trail" : ""; }); await rest();
  if (kind === "play") { await H(2, () => { const g = window.__rh.game; g.play._put(g.veh.p[0] + 150, g.veh.p[2], 0); }); await page.waitForTimeout(1500); const far = await both(); await H(1, () => window.__rh.game.regroup.press()); await page.waitForTimeout(2500); const near = await both(); say(far > 100 && near > 4 && near < 20, "Regroup brings player 2 over: " + far + " m, then " + near + " m"); }
  if (kind === "drag") { await H(2, () => { const D = window.__rh.game.drag; if (D.state !== "staged") D.press(); }); await H(1, () => { const D = window.__rh.game.drag; D.state = "off"; D.press(); D.press(); }); await page.waitForTimeout(800); const s0 = await H(1, () => window.__rh.game.drag.state), ask = await H(2, () => window.__rh.game.check.open); await H(2, () => window.__rh.game.drag.press()); await page.waitForTimeout(700); const on = [await H(1, () => window.__rh.game.drag.state), await H(2, () => window.__rh.game.drag.state)]; say(s0 === "staged" && ask && on.every(x => x === "tree" || x === "run"), "Start asks, and the lights run when both are set: " + [s0, ask, ...on]); }
  if (kind === "trail") {
    await H(2, () => { const a = window.__rh; a.settings.kid = true; a.game.setKid(true); a.hooks = {}; }); await H(1, () => window.__rh.game._spawn(500, true)); await page.waitForTimeout(1500); await H(1, () => window.__rh.game.regroup.press()); await page.waitForTimeout(2500); const near = await both(); say(near > 4 && near < 45, "Regroup brings the child along: " + near + " m");
    await H(1, () => window.__rh.game.race.press()); let on = false; for (let i = 0; i < 20 && !on; i++) { await page.waitForTimeout(200); on = await H(1, () => window.__rh.game.race.state) === "lights" && await H(2, () => window.__rh.game.race.state) === "lights"; } say(on && await H(2, () => !document.querySelector(".readycard")), "a race with a child starts at once, with nothing for them to answer");
  }
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/" + t + ".png" });
  if (errs.length && ok) { bad++; console.log("FAIL   " + errs.join("; ")); }
  } catch (e) { bad++; console.log("FAIL", t, e.message.slice(0, 200), errs.join("; ")); }
  await ctx.close();
}
await b.close(); web.close();
if (bad) { console.log(bad + " place(s) failed."); process.exit(1); } console.log("Split screen places passed.");
