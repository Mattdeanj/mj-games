// node tests/one-sitting.mjs [rounds] : a long evening in one page. Every mode one after another on a phone, without opening the game again:
// drive a little, pause, start over, leave. After each the menu is back and takes a touch, nothing of the drive is still on the screen, and
// nothing keeps piling up from one round to the next (listeners on the page, clocks that tick, elements, pictures being drawn to).
// Ends "One sitting check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve();
const ROUND = [["crawl", "", "t34", "jeep-wrangler-jl"], ["race", "race", "k5", "porsche-gt3-rs"], ["derby", "derby", "k4", "tamarack"], ["heist", "chase", "k20", "aston-db5"], ["crawl", "hunted", "k98", "ford-bronco"], ["crawl", "jobs", "t22", "jeep-wrangler-jl"], ["crawl", "", "p3", "princess"], ["race", "", "k50", "audi-quattro-s1"], ["heist", "", "k21", "kestrel"], ["crawl", "", "p2", "t-rex"], ["derby", "", "k4", "grave-digger"], ["race", "race", "k12", "meridian"]];
const rounds = +process.argv[2] || 2, bad = [], browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })).newPage(); let at = "opening";
page.on("pageerror", e => bad.push(at + ": " + e.message + " " + (e.stack || "").split("\n")[1])); page.on("console", m => { if (m.type() === "error" && !/GL Driver/.test(m.text())) bad.push(at + ": " + m.text().slice(0, 220)); });
await page.addInitScript(() => {
  localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: "low" } })); const C = window.__count = { on: 0, every: 0, by: {} }, live = new Map();
  for (const T of [window, document]) { const add = T.addEventListener, off = T.removeEventListener, key = (t, f, o) => t + "|" + !!(o && typeof o === "object" ? o.capture : o); const mine = new Map(); live.set(T, mine);
    T.addEventListener = function (t, f, o) { if (f && !(o && o.once)) { const k = key(t, f, o); if (!mine.has(k)) mine.set(k, new Set()); if (!mine.get(k).has(f)) { mine.get(k).add(f); C.on++; C.by[t] = (C.by[t] || 0) + 1; if (o && o.signal) o.signal.addEventListener("abort", () => { if (mine.get(k).delete(f)) { C.on--; C.by[t]--; } }); } } return add.call(this, t, f, o); };
    T.removeEventListener = function (t, f, o) { const k = key(t, f, o); if (mine.has(k) && mine.get(k).delete(f)) { C.on--; C.by[t]--; } return off.call(this, t, f, o); }; }
  const I = window.setInterval, X = window.clearInterval, ticking = new Set(); window.setInterval = (...a) => { const id = I(...a); ticking.add(id); C.every = ticking.size; return id; }; window.clearInterval = id => { ticking.delete(id); C.every = ticking.size; X(id); };
  const g = HTMLCanvasElement.prototype.getContext, gl = window.__gl = []; HTMLCanvasElement.prototype.getContext = function (t, ...a) { const c = g.call(this, t, ...a); if (/webgl/.test(t) && c && !gl.includes(c)) gl.push(c); return c; };
});
await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 60000 }); await page.evaluate(() => { if (window.RH_OPENING) RH_OPENING.end(); });
const go = n => page.evaluate(n => { const g = window.__rh.game; g.running = false; window.__rh.hooks = { input: () => ({ drive: 0.5, brake: 0, steer: 0.1, reverse: false, handbrake: false }) }; for (let i = 0; i < n; i++) { g.tick(1 / 60); g._camera(1 / 60); } g.render(); return g.paused; }, n);
const ready = () => page.waitForFunction(() => { const g = window.__rh.game; return g && g.hud && g.veh && window.__rh.state === "drive" && g.busy <= 0; }, null, { timeout: 120000 }).then(() => true, () => { bad.push(at + ": never came up"); return false; });
const seen = [];
for (let r = 0; r < rounds; r++) {
  for (const [place, mode, trail, rig] of ROUND) {
    at = `round ${r + 1}, ${mode || "drive"} ${trail} ${rig}`; await page.evaluate(([place, mode, trail, rig]) => { const a = window.__rh; if (a.place !== place) a.goTo(place); a.mode = mode; a.save.rig = rig; a.drive(trail); }, [place, mode, trail, rig]);
    if (!await ready()) continue; await go(300); at += ", paused"; await page.evaluate(() => window.__rh.game.togglePause());
    const again = await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet button")].find(b => b.offsetParent && /^(Start over|Restart trail|Restart stage|Restart race|Restart)$/.test(b.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : ""; }); if (!again) bad.push(at + ": no key to start over");
    await page.waitForTimeout(300); if (!await ready()) continue; at += ", started over"; await go(200); const st = await page.evaluate(() => { const g = window.__rh.game, p = g.veh.p; return { clock: g.clock, ok: [...p].every(Number.isFinite), paused: g.paused, sheet: !window.__rh.sheet.hidden }; }); if (!st.ok || st.paused || st.sheet || st.clock > 30) bad.push(at + ": " + JSON.stringify(st));
    at += ", left"; await page.evaluate(() => { const g = window.__rh.game; g.togglePause(); window.__rh.hooks = null; }); const out = await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet button")].filter(b => b.offsetParent && /^(Quit|Leave|Main menu|Change the|Back to the hideout)/.test(b.textContent.trim())).pop(); if (b) { b.click(); return b.textContent.trim(); } return ""; });
    if (!out) bad.push(at + ": no key to leave"); if (/^Quit to/.test(out)) { const to = await page.evaluate(() => window.__rh.place); if (out !== "Quit to " + { crawl: "trails", race: "racing", derby: "demolition", heist: "heists" }[to]) bad.push(at + ": \"" + out + "\" opens " + to); } await page.waitForTimeout(700);
    const m = await page.evaluate(() => { const a = window.__rh, H = a.hudEl, shown = e => !!e && !e.hidden && e.getClientRects().length > 0, b = [...document.querySelectorAll("#menu button")].find(b => b.offsetParent && /^(Back|Crawling)$/.test(b.textContent.trim())), R = b && b.getBoundingClientRect(), t = b && document.elementFromPoint(R.x + R.width / 2, R.y + R.height / 2);
      return { game: !!a.game, state: a.state, menu: shown(a.menu), hud: shown(H), sheet: shown(a.sheet), hit: !!t && !!b && b.contains(t), body: document.body.className, el: document.querySelectorAll("*").length }; });
    if (m.game || m.state !== "menu" || !m.menu || m.hud || m.sheet || !m.hit) bad.push(at + " (" + out + "): " + JSON.stringify(m));
  }
  at = "round " + (r + 1) + " over"; await page.evaluate(() => window.__rh.goTo("crawl")); await page.waitForTimeout(1500);
  seen.push(await page.evaluate(() => ({ on: window.__count.on, every: window.__count.every, el: document.querySelectorAll("*").length, gl: window.__gl.filter(c => !c.isContextLost()).length, by: { ...window.__count.by }, body: document.body.className })));
  console.log("after round " + (r + 1), JSON.stringify(seen[r]));
}
await browser.close(); s.close(); for (const b of new Set(bad)) console.log("  " + b.slice(0, 400)); const a = seen[0], z = seen[seen.length - 1];
if (rounds > 1) { assert.ok(z.on <= a.on + 2, "listeners pile up: " + a.on + " to " + z.on); assert.ok(z.every <= a.every, "clocks pile up"); assert.ok(z.el <= a.el * 1.1 + 20, "elements pile up"); assert.ok(z.gl <= a.gl + 1, "pictures pile up: " + a.gl + " to " + z.gl); }
assert.equal(bad.length, 0, bad.length + " wrong"); console.log("One sitting check passed.");
