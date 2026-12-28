// node tests/rock-marks-shot.mjs <out dir> [trail] [obstacle index] [gear,gear] : drives the test driver over one obstacle with the trail
// score on, checks marks were laid and a score was given, and saves two pictures: the marks up close, and the phone screen at the score. SIZE=852x393 for another screen, DPR=2 for a sharper one.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, [out = "/tmp", trail = "t34", at = "0", gear = ""] = process.argv.slice(2);
const [W, H] = (process.env.SIZE || "393x760").split("x").map(Number), s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +process.env.DPR || 1, isMobile: W < 1000, hasTouch: W < 1000 }), page = await ctx.newPage(), errs = [];
page.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 600)); }); page.on("pageerror", e => errs.push(e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
await page.goto(s.url + "?trail=" + trail + "&hook=1" + (gear ? "&gear=" + gear : ""));
await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
const info = await page.evaluate(async at => {
  const rh = window.__rh, g = rh.game, A = g.app; g.running = false; A.settings.score = true;
  const { Autopilot } = await import("./tests/driver.mjs"); g.skipTo(at); const ob = g.world.obstacles[at];
  for (let i = 0; i < 40; i++) { await g.world.want(g.s); await new Promise(r => setTimeout(r, 25)); g.tick(1 / 30); }
  const ap = new Autopilot(g.world, g.veh, { phase: 0 }); ap.i = Math.round(g.s / g.world.meta.pathStep); rh.hooks = { input: (gm, dt) => ap.input(dt) }; let n = 0;
  while (g.obNext === at && n < 30 * 150) { g.tick(1 / 30); n++; if (n % 20 === 0) { g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); await new Promise(r => setTimeout(r, 0)); } }
  for (let k = 0; k < 6; k++) g.tick(1 / 30); g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); g.render(); await new Promise(r => setTimeout(r, 900));
  return { ob: ob.name, t: n / 30, strips: g.marks.n, banner: g.hud.banner.innerText, hint: g.hud.hint.textContent, scores: g.card.scores, bonus: g.card.bonus, total: g.card.total() };
}, +at);
console.log(JSON.stringify(info)); await page.waitForTimeout(700); await page.evaluate(() => { for (const a of document.getAnimations()) a.pause(); const h = document.querySelector("#hud .hint"); h.style.transition = "none"; h.style.opacity = 1; for (const a of document.getAnimations()) a.currentTime = 1200; }); await page.waitForTimeout(100); await page.screenshot({ path: out + "/score.png" });
await page.setViewportSize({ width: 1200, height: 760 });
await page.evaluate(() => { const g = window.__rh.game, c = g.camera, P = g.marks.pos.array, n = g.marks.n; g.model.root.visible = false; document.getElementById("hud").style.visibility = "hidden";
  // look at the spot with the most strips round it
  let bi = 0, bn = -1; for (let i = 0; i < n; i += 7) { let k = 0; for (let j = 0; j < n; j += 3) if (Math.hypot(P[i * 12] - P[j * 12], P[i * 12 + 2] - P[j * 12 + 2]) < 1.5) k++; if (k > bn) { bn = k; bi = i; } }
  const x = P[bi * 12], y = P[bi * 12 + 1], z = P[bi * 12 + 2]; g.renderer.setSize(1200, 760, false); c.aspect = 1200 / 760; c.updateProjectionMatrix(); c.position.set(x + 1.7, y + 1.7, z + 1.7); c.lookAt(x, y, z); c.updateMatrixWorld(); g.view.update(x, z, 20, g.q); const cp = c.position.clone(), cq = c.quaternion.clone(); g.render(); c.position.copy(cp); c.quaternion.copy(cq); c.fov = 55; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.parts.mesh && (g.parts.mesh.visible = false); if (g.post) g.post.render(g.scene, c); else g.renderer.render(g.scene, c); });
await page.screenshot({ path: out + "/marks.png" });
const bad = errs.length || !info.strips || !info.scores.length; console.log(errs.join("\n") || "no console errors"); await b.close(); s.close(); if (bad) { console.log("Rock marks check FAILED."); process.exit(1); } console.log("Rock marks check passed.");
