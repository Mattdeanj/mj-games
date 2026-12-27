// node tests/altimeter.mjs : the altimeter in the gauges box reads the ground's real height above sea level, at the foot
// and the top of Pikes Peak, follows a rig that is set down elsewhere, goes to metres with the speed setting, does not
// flicker over a bump, and does not widen the box on a desktop. Prints "Altimeter check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); let bad = 0;
const ok = (c, t) => { if (!c) bad++; console.log((c ? "ok   " : "FAIL ") + t); };
page.on("pageerror", e => ok(false, e.message));
await page.goto(s.url + "?trail=k7&rig=audi-quattro-s1&hook=1");
await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  const g = window.__rh.game, h = g.hud, v = g.veh; g.running = false; g.settings.units = "mi";
  const read = () => h.altN.textContent + " " + h.altU.textContent, num = () => +h.altN.textContent.replace(/,/g, ""), at = (y, dt = 0, km = false) => { h.altitude(dt, { p: [0, y, 0], cgH: 0 }, km); return read(); };
  const out = { meta: [g.world.meta.elevMin * 3.281, g.world.meta.elevMax * 3.281] };
  h.frame(0); out.start = num(); out.ground = (v.p[1] - v.cgH) * 3.281;
  out.top = at(4300); out.km = at(4300, 0, true); out.sea = at(-1); at(4300);
  const seen = new Set(); for (let i = 0; i < 240; i++) seen.add(at(4300 + 0.1 * Math.sin(i * 0.8), 1 / 60)); out.bump = seen.size;
  for (let i = 0; i < 120; i++) at(4310, 1 / 60); out.climb = read();
  const w = () => [h.tele.offsetWidth, h.tele.offsetHeight]; h.ground.textContent = "Rock"; const w0 = w();
  out.grow = ["Loose rock · water 30 in", "Free fall · 1,250 ft"].map(t => { h.ground.textContent = t; return w().map((x, i) => x - w0[i]); }); return out;
});
ok(Math.abs(r.start - r.ground) <= 1.5 && r.start > r.meta[0] - 60 && r.start < r.meta[0] + 200, `start line ${r.start} ft, ground ${r.ground.toFixed(1)} ft`);
ok(r.top === "14,108 ft", "summit " + r.top); ok(r.km === "4,300 m", "metres " + r.km); ok(r.sea === "\u22123 ft", "below the sea " + r.sea);
ok(r.bump <= 2, "over bumps it shows " + r.bump + " figure(s)"); ok(r.climb === "14,141 ft", "climbs to " + r.climb);
ok(r.grow.every(g => g[0] <= 60 && g[1] <= 2), "desktop box with a long ground line grows by " + JSON.stringify(r.grow));
await b.close(); s.close(); console.log(bad ? bad + " failed." : "Altimeter check passed."); process.exit(bad ? 1 : 0);
