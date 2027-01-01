// Pictures of the demolition derby's arenas and ways to win, for looking at.
//   node client/games/rig-hero/tests/arenas-shot.mjs OUT [arena:way,arena:way,...] [seconds into the heat] [width height] [quality] [time of day]
import fs from "node:fs";
import { serve } from "./serve.mjs";
import { ARENAS } from "../js/derby-picks.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [out = "/tmp/arenas", list = "", secs = "6", W = "1000", H = "560", q = "medium", time = "noon"] = process.argv.slice(2), jobs = (list ? list.split(",") : ARENAS.map(a => a.id)).map(x => x.split(":")), s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }); fs.mkdirSync(out, { recursive: true }); let bad = 0;
await Promise.all(Array.from({ length: 3 }, async () => { while (jobs.length) {
  const [id, way = "last"] = jobs.shift(), c = await b.newContext({ viewport: { width: +W, height: +H }, isMobile: +W < 900, hasTouch: +W < 900, deviceScaleFactor: 1 }), p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 300)); });
  try {
    await p.goto(s.url + "?hook=1&mode=derby&trail=k4&rig=chevy-k5&q=" + q + "&time=" + time + "&arena=" + id + "&way=" + way); await p.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
    const info = await p.evaluate(secs => { const g = window.__rh.game; g.running = false; window.__rh.hooks = { input: () => ({ drive: 0.5, brake: 0, steer: 0.1, reverse: false, handbrake: false }) }; for (let t = 0; t < 3.5 + secs; t += 1 / 60) { g.tick(1 / 60); g._camera(1 / 60); if (t % 3 < 1 / 60) { g._lr = performance.now() - 16; g.render(); } } g.render(); return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, t: g.derby.heat.t.toFixed(1), dead: g.derby.cars.map(c => c.dmg.dead || "ok").join() }; }, +secs);
    await p.screenshot({ path: `${out}/${id}-${way}.png` });
    await p.evaluate(() => { const g = window.__rh.game, C = g.camera, D = g.derby; C.position.set(-44, D.y0 + 34, 46); C.lookAt(4, D.y0 - 2, -4); C.updateMatrixWorld(); g.hud.root.style.visibility = "hidden"; const far = C.far; C.far = Math.max(far, 1500); C.updateProjectionMatrix(); g.renderer.render(g.scene, C); });
    await p.screenshot({ path: `${out}/${id}-${way}-top.png` }); console.log(id, way, JSON.stringify(info), errs.slice(0, 3)); if (errs.length) bad++;
  } catch (e) { bad++; console.log(id, way, "FAILED", e.message.slice(0, 400), errs.slice(0, 4)); } await c.close();
} })); await b.close(); s.close && s.close(); process.exit(bad ? 1 : 0);
