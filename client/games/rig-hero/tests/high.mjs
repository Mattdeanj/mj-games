// node tests/high.mjs [trail] — High graphics: the sun's three shadow pictures and the shade pass draw with no shader error,
// far trees throw shadows, and Medium still has one sun picture and none of it. (?high=1 opens High until js/quality.js does.)
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, id = process.argv[2] || "t34";
let bad = 0; const check = (ok, what, more = "") => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more !== "" ? "  (" + more + ")" : "")); if (!ok) bad++; };
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const look = async (quality, q) => {
  const c = await b.newContext({ viewport: { width: 640, height: 360 } }), p = await c.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 600)); });
  await p.addInitScript(v => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, settings: { quality: v, look: 2, sound: false } })), quality);
  await p.goto(s.url + "?trail=" + id + "&hook=1" + q); await p.waitForFunction(() => window.__rh && __rh.game && __rh.game.running, null, { timeout: 120000 });
  const r = await p.evaluate(() => {
    const g = __rh.game, R = g.renderer, I = R.info; g.running = false; for (let i = 0; i < 4; i++) { g.tick(1 / 60); g.render(); }
    // over ten frames: the wide shadow pictures are not drawn in every one
    I.autoReset = false; I.reset(); for (let i = 0; i < 10; i++) { g.tick(1 / 60); g.render(); } const calls = I.render.calls / 10, tris = I.render.triangles / 10; I.autoReset = true;
    let suns = 0, far = 0; g.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) suns++; if (o.isInstancedMesh && (o.userData.kind === 1 || o.userData.kind === 3) && o.castShadow) far++; });
    g.night.set(true); g.render(); g.render(); g.night.set(false); g.render();
    return { q: g.settings.quality, suns, far, shade: !!(g.post && g.post.shade), calls: Math.round(calls), tris: Math.round(tris) };
  }); await c.close(); return { ...r, errs };
};
try {
  const [h, m] = await Promise.all([look("high", "&high=1"), look("medium", "")]);
  check(h.q === "high" && h.suns === 3 && h.shade, "High: three sun pictures and the shade pass", JSON.stringify(h.suns)); check(h.far > 0, "High: far trees throw shadows", h.far);
  check(!h.errs.length, "High: no errors, by day or by night", h.errs[0] || "");
  check(m.q === "medium" && m.suns === 1 && !m.shade && !m.far, "Medium: as it was", [m.suns, m.far].join()); check(!m.errs.length, "Medium: no errors", m.errs[0] || "");
  console.log("  a frame: High " + h.calls + " calls, " + (h.tris / 1e6).toFixed(2) + " M triangles; Medium " + m.calls + ", " + (m.tris / 1e6).toFixed(2) + " M");
} catch (e) { check(false, "crashed: " + (e.stack || e)); }
await b.close(); s.close(); console.log(bad ? bad + " check(s) failed." : "High graphics check passed."); process.exit(bad ? 1 : 0);
