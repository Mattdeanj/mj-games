// Every weapon that blows up does what the tank's shell does: fire, a crater, and any rig near it thrown.
// The Tumbler's rockets and cannons, the Batpod's cannons and the DB5's mines, each used on a convoy Jeep in the game itself.
// node tests/blasts.mjs [dir for pictures]      ("Blasts check passed.")      QUALITY=high for the pictures (slower). ONLY=tumbler or aston-db5.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, dir = process.argv[2] || "", quality = process.env.QUALITY || "low", s = await serve(), fails = [];
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const check = (ok, what, detail) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (detail ? "  (" + detail + ")" : "")); if (!ok) fails.push(what); };
const CASES = { tumbler: [["rocket", 34, 1.5, 1.2], ["cannons", 24, 3.3, 1.5], ["pod", 24, 3.3, 0.8]], "aston-db5": [["mine", -3.5, 3.2, 1.2]] };
await Promise.all(Object.entries(CASES).filter(([r]) => !process.env.ONLY || process.env.ONLY === r).map(async ([rig, list]) => {
  const page = await (await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })).newPage(); page.on("pageerror", e => check(false, rig + " page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join("|")));
  await page.addInitScript(([q, rig]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, settings: { quality: q, sound: false, weather: "clear", time: "trail" } })), [quality, rig]);
  await page.goto(s.url + "?trail=p1&rig=" + rig + "&convoy=jeep-wrangler-jl&hook=1&post=" + (quality === "low" ? 0 : 1)); await page.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 90000 });
  await page.evaluate(() => { const g = window.__rh.game; g.running = false; window.go = (secs, each) => { for (let t = 0; t < secs; t += 1 / 60) { window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true, climb: 0 }) }; g.tick(1 / 60); if (each) each(t); } }; });
  await page.evaluate(() => { window.__rh.game.convoy.drag = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); });
  for (const [id, ahead, secs, least] of list) {
    if (id === "pod") { await page.evaluate(async () => { const g = window.__rh.game; g.ejectPod(); for (let i = 0; i < 200 && !g.pod; i++) await new Promise(r => setTimeout(r, 50)); }); }
    const r = await page.evaluate(({ id, ahead, secs }) => {
      const g = window.__rh.game, v = g.veh, w = g.world, c = g.convoy.veh; let at = null;      // somewhere flat, and the Jeep in the line of fire, side on
      for (let i = 0; i < 4000 && !at; i++) { const a = i * 2.399, q = Math.sqrt(i) * 1.6, x = v.p[0] + Math.cos(a) * q, z = v.p[2] + Math.sin(a) * q, y = w.height(x, z); for (let h = 0; h < 6.2 && !at; h += 0.52) { let ok = true; for (let t = -6; t <= Math.max(6, ahead) + 6 && ok; t += 1.5) for (const o of [-2, 0, 2]) { const X = x + Math.sin(h) * t + Math.cos(h) * o, Z = z - Math.cos(h) * t + Math.sin(h) * o; if (Math.abs(w.height(X, Z) - y) > 0.35 || w.waterDepth(X, Z, w.height(X, Z)) > 0) ok = false; } if (ok) at = [x, z, h]; } }
      if (!at) return { none: true }; const [x, z, h] = at; v.place(x, z, h); c.place(x + Math.sin(h) * ahead, z - Math.cos(h) * ahead, h + 1.4); go(0.8); c.v.fill(0); v.v.fill(0);
      const p0 = [...c.p], n0 = g.cannon.craters.length; let far = 0, blasts = 0; const land = g.cannon._land; g.cannon._land = function (...a) { blasts++; return land.apply(this, a); };
      g.guns().look = () => window.__bare ? [v.p[0] - v.m[6] * 24, w.height(v.p[0] - v.m[6] * 24, v.p[2] - v.m[8] * 24), v.p[2] - v.m[8] * 24, null] : [...c.p, c]; window.__bare = false; go(0.4);      // aimed at the Jeep, as a driver would
      g.gadgets.use(id === "pod" ? "cannons" : id); const see = () => { far = Math.max(far, Math.hypot(c.p[0] - p0[0], c.p[1] - p0[1], c.p[2] - p0[2])); }; let t = 0, still = 0; if (id === "mine") { go(3); still = blasts; }      // (a mine: nothing while the Jeep stands there, and then it rolls)
      while (!blasts && t < 5) { if (id === "mine") { c.v[0] = v.m[6] * 1.5; c.v[2] = v.m[8] * 1.5; for (let i = 0; i < 3; i++) p0[i] = c.p[i]; } go(1 / 60, see); t += 1 / 60; } go(0.12, see); window.__more = () => { go(secs, see); g.cannon._land = land; return { far, blasts, craters: g.cannon.craters.length - n0, t, own: Math.hypot(v.p[0] - x, v.p[2] - z), says: v.blasts && v.blasts.n, still }; }; return {};
    }, { id, ahead, secs });
    if (r.none) { check(false, rig + " " + id + ": nowhere flat to try it"); continue; }
    if (dir) { await page.evaluate(ahead => { const g = window.__rh.game, v = g.veh, c = g.convoy.veh, h = v.heading(); g.hud.root.style.visibility = "hidden"; g.render(1 / 60); const C = g.camera, s = ahead < 0 ? 1 : 0; C.position.set(v.p[0] - Math.sin(h) * (s ? -9 : 7) + Math.cos(h) * (s ? 7 : 3.4), v.p[1] + 2.6, v.p[2] + Math.cos(h) * (s ? -9 : 7) + Math.sin(h) * (s ? 7 : 3.4)); C.lookAt(...c.p); C.updateMatrixWorld(); g._camera = () => {}; g.render(1 / 60); delete g._camera; }, ahead); await page.screenshot({ path: dir + "/" + rig + "-" + id + ".png" }); }
    const o = await page.evaluate(() => window.__more()); check(o.blasts > 0 && o.far > least, rig + " " + id + ": throws the Jeep", o.far.toFixed(1) + " m, " + o.blasts + " blast" + (o.blasts > 1 ? "s" : "") + " from " + o.t.toFixed(2) + " s"); if (id === "mine") check(!o.still, rig + " mine: waits while nothing moves", o.still + " blasts in 3 s"); check(id === "mine" || o.says > 0, rig + " " + id + ": counted for friends online", String(o.says));
    // and on bare ground it digs: the same again with nobody there
    const n = await page.evaluate(id => { const g = window.__rh.game, v = g.veh, c = g.convoy.veh, dig = g.cannon._crater; let n0 = 0; g.cannon._crater = function (...a) { n0++; return dig.apply(this, a); }; window.__bare = true; c.place(v.p[0] + 60, v.p[2] + 60, 0); go(5); v.v.fill(0); g.gadgets.use(id === "pod" ? "cannons" : id); if (id === "mine") { go(0.5); for (const q of g.gadgets.mines) q.boom = true; } go(4); g.cannon._crater = dig; return n0; }, id); check(n > 0, rig + " " + id + ": leaves a crater", String(n));
  }
}));
await b.close(); s.close(); console.log(fails.length ? fails.length + " failed" : "Blasts check passed."); process.exit(fails.length ? 1 : 0);
