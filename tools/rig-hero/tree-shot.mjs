// Pictures of the trees on High graphics, to look at: node tools/rig-hero/tree-shot.mjs OUT [names]   (about half a minute each without a graphics chip)
// Names: aspen, aspen-near, oak, oak-near, fir, fir-near, juniper, birch, scots (pine), jungle, canopy (a jungle tree), street (Boston), snag (a dead tree), sun (looking through leaves into the sun), floor (under the oaks), wood and
// hardwood (the drive's own view). QUALITY=medium or low in front draws that level instead. For wood and hardwood it prints calls and triangles, averaged over ten frames.
import fs from "node:fs";
import { serve } from "../../client/games/rig-hero/tests/serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
// [trail, tree, metres from the camera to its trunk, camera height, where on the tree it looks (share of its height)]
const ALL = { wood: ["t9"], aspen: ["t9", "aspen", 13, 1.7, 0.55], "aspen-near": ["t9", "aspen", 3.5, 1.7, 0.3], fir: ["t9", "fir", 16, 1.7, 0.45], "fir-near": ["t9", "fir", 4, 1.7, 0.2], snag: ["t38", "snag", 9, 1.7, 0.4],
  hardwood: ["t38"], oak: ["t38", "oak", 14, 1.7, 0.5], "oak-near": ["t38", "oak", 4.5, 1.7, 0.4], sun: ["t38", "oak", 11, 1.5, 0.6, true], floor: ["t38", "oak", 4, 1.6, 0], scots: ["k50", "scots", 13, 1.7, 0.6], jungle: ["k10"], canopy: ["k10", "canopy", 10, 1.7, 0.5], birch: ["k50", "birch", 13, 1.7, 0.55], street: ["k21"], juniper: ["t34", "juniper", 8, 1.7, 0.45] };
const [out = "/tmp/trees", names = Object.keys(ALL).join(",")] = process.argv.slice(2), quality = process.env.QUALITY || "high", list = names.split(","); fs.mkdirSync(out, { recursive: true });
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function place(id, names) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } }), page = await ctx.newPage(), errs = []; page.setDefaultTimeout(150000);
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 800)); });
  await page.addInitScript(q => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, settings: { quality: q, look: 2, sound: false } })), quality);
  await page.goto(s.url + "?trail=" + id + "&hook=1&clouds=512"); await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running);
  await page.evaluate(() => { __rh.game.running = false; });      // (drawn by hand from here on)
  if (quality === "high") await page.waitForFunction(() => __rh.game.view.highOn.value === 1 && __rh.game.forest.plants, null, { polling: 250 });
  await page.evaluate(() => { const g = __rh.game, p = g.veh.p; __rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0 }), dt: 1 / 60 };
    for (let i = 0; i < 40; i++) g.view.update(p[0], p[2], 8, g.q); while (g.forest.replant) g.forest.update(0.01, p[0], p[2]);
    for (let i = 0; i < 80; i++) { g.forest.update(0.01, p[0], p[2]); g.grass && g.grass.update(p[0], p[2]); if (g.clouds && i < 17) g.clouds.update(0.1, 16); } g.tick(1 / 60); g._ownCamera = g._camera; });
  for (const name of names) {
    const r = await page.evaluate(([type, away, high, look, sun]) => {
      const g = __rh.game, w = g.world, v = g.veh.p; g._camera = g._ownCamera; g.model.root.visible = !type; if (g.markers && g.markers.line) g.markers.line.visible = !type;
      if (type) {
        // the tree of this kind nearest the rig that stands a little way off the trail, seen from the trail's side
        let best = null, S = null; g.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow && !S) S = o.position.clone().sub(o.target.position).normalize(); });
        for (const tile of g.forest.tiles.values()) for (const im of tile) if (im.userData.type === type && im.userData.kind === 0) { im.geometry.computeBoundingBox(); const a = im.instanceMatrix.array;
          for (let i = 0; i < a.length; i += 16) { const x = a[i + 12], z = a[i + 14], far = Math.hypot(x - v[0], z - v[2]); if (far > 70) continue; let d = 1e9, k = 0; for (let j = 0; j < w.px.length; j++) { const q = Math.hypot(w.px[j] - x, w.pz[j] - z); if (q < d) { d = q; k = j; } }
            if (d > 5 && d < 16 && (!best || far < best.far)) best = { x, z, far, y: a[i + 13], h: im.geometry.boundingBox.max.y * a[i + 5], ux: (w.px[k] - x) / d, uz: (w.pz[k] - z) / d }; } }
        if (!best) return { none: true };
        if (sun) { const n = Math.hypot(S.x, S.z) || 1; best.ux = -S.x / n; best.uz = -S.z / n; }
        const cx = best.x + best.ux * away, cz = best.z + best.uz * away, cy = w.height(cx, cz) + high;
        g._camera = () => { const c = g.camera; c.position.set(cx, cy, cz); c.up.set(0, 1, 0); c.lookAt(best.x, best.y + best.h * look, best.z); c.updateMatrixWorld(); };
      }
      return {};
    }, ALL[name].slice(1));
    if (r.none) { console.log(name + ": no such tree near the start"); continue; }
    // warmed up small, since a picture of High takes ten seconds without a graphics chip
    await page.setViewportSize({ width: 320, height: 180 }); const cost = await page.evaluate(count => { const g = __rh.game, I = g.renderer.info; g.render(); g.render(); if (!count) return ''; I.autoReset = false; I.reset(); for (let i = 0; i < 10; i++) { g.tick(1 / 60); g.render(); } I.autoReset = true; return Math.round(I.render.calls / 10) + ' calls, ' + (I.render.triangles / 1e7).toFixed(2) + ' M triangles'; }, !ALL[name][1]);
    await page.setViewportSize({ width: 960, height: 540 }); const url = await page.evaluate(() => { __rh.game.render(); return __rh.game.renderer.domElement.toDataURL('image/jpeg', 0.92); });
    fs.writeFileSync(out + "/" + name + ".jpg", Buffer.from(url.split(",")[1], "base64")); console.log(name + (cost ? ": " + cost : ""));
  }
  if (errs.length) console.log(id + " errors: " + errs.slice(0, 3).join("\n")); await ctx.close();
}
try { const by = {}; for (const n of list) { if (!ALL[n]) throw new Error("no picture called " + n + "; names: " + Object.keys(ALL).join(", ")); (by[ALL[n][0]] ||= []).push(n); } await Promise.all(Object.entries(by).map(a => place(...a))); } finally { await browser.close(); s.close(); }
