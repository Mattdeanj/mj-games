// High on a phone: it stays inside a phone's memory, and a phone it closed anyway reopens on Medium and says so.
//   node client/games/rig-hero/tests/phone-high.mjs [trail]      ("Phone High check passed.")
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
let bad = 0; const check = (ok, what, more = "") => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more !== "" ? "  (" + more + ")" : "")); if (!ok) bad++; };
const id = process.argv[2] || "t9", s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const save = JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, settings: { quality: "high", look: 3, sound: false } });
const open = async (touch, note) => {
  const c = await b.newContext({ viewport: { width: 393, height: 660 }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch }), p = await c.newPage(), errs = []; p.setDefaultTimeout(200000);
  p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 300)); });
  await p.addInitScript(([v, n]) => { if (sessionStorage.seen) return; sessionStorage.seen = 1; localStorage.setItem("rig-hero-v1", v); if (n) localStorage.setItem("rig-hero-high-try", "1"); }, [save, note]);
  await p.goto(s.url + "?hook=1&high=1" + (note ? "" : "&trail=" + id)); return { c, p, errs };
};
const sizes = p => p.evaluate(async () => {
  const g = __rh.game; g.running = false; for (let i = 0; i < 600 && !(g.view.highOn.value === 1 && g.forest.plants); i++) await new Promise(r => setTimeout(r, 250));
  while (g.forest.replant) g.forest.update(0.01, g.veh.p[0], g.veh.p[2]); g.render(); g.render();
  // (a swept city street may have no wild plant in sight at the start: go along the route until one is drawn)
  for (let at = 250; at <= 3000 && !g.renderer.properties.get(g.forest.mat).uniforms; at += 250) { g._spawn(at, false, 0); do g.forest.update(0.01, g.veh.p[0], g.veh.p[2]); while (g.forest.replant); g.render(); g.render(); }
  const suns = []; g.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) suns.push(o.shadow.map.width); }); const f = g.view.photo.value, tex = g.forest.mat, U = g.renderer.properties.get(tex).uniforms;
  return { suns, ground: f.image.width, kept: !!f.image.data, leaves: U.uLeaf.value.image.width, sky: g.clouds.size, sheet: U.uExtra.value.image.width, note: localStorage.getItem("rig-hero-high-try") };
});
try {
  const [a, d, n] = await Promise.all([open(true), open(false), open(true, true)]);
  await n.p.waitForFunction(() => window.__rh && __rh.settings); const back = await n.p.evaluate(() => ({ q: __rh.settings.quality, calmed: !!__rh.calmed, saved: JSON.parse(localStorage.getItem("rig-hero-v1")).settings.quality, note: localStorage.getItem("rig-hero-high-try") }));
  check(back.q === "medium" && back.calmed && back.saved === "medium" && back.note === null, "a phone that High closed opens on Medium, once", JSON.stringify(back)); await n.c.close();
  const ready = p => p.waitForFunction(() => window.__rh && __rh.game && __rh.game.running); await Promise.all([ready(a.p), ready(d.p)]); const [t, m] = await Promise.all([sizes(a.p), sizes(d.p)]);
  check(t.suns.length === 3 && t.suns.every(x => x === 2048) && t.ground === 1024 && !t.kept && t.sky === 1024, "phone: pictures half as wide, and no second copy kept", JSON.stringify(t));
  check(m.suns.length === 3 && m.suns.every(x => x === 4096) && m.ground === 2048 && m.kept && m.leaves === 4096 && m.sky === 2048 && m.sheet === 2048 && m.note === null, "computer: High as it was", JSON.stringify(m));
  await a.p.waitForFunction(() => localStorage.getItem("rig-hero-high-try") === null, null, { polling: 1000, timeout: 60000 }).then(() => check(true, "phone: the note is gone once High has run a while"), () => check(false, "phone: the note is gone once High has run a while"));
  check(!a.errs.length && !d.errs.length && !n.errs.length, "no errors", [...a.errs, ...d.errs, ...n.errs].slice(0, 2).join(" | "));
} catch (e) { check(false, "crashed: " + (e.stack || e)); }
await b.close(); s.close(); console.log(bad ? bad + " check(s) failed." : "Phone High check passed."); process.exit(bad ? 1 : 0);
