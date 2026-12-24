// Night wheeling: node tests/night.mjs   ("Night check passed.")
// Every run starts by day; the driver's key brings the night and takes it away again without a trace; the Trail Lights
// card adds its lamps, and only at night; a new rig or gear on the trail keeps the hour.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const run = async (q, swapTo = "", w = 393, h = 852) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(s.url + q); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
  const r = await page.evaluate(async swapTo => {
    const g = window.__rh.game; g.running = false; g.render();
    const hemi = g.scene.children.find(o => o.isHemisphereLight), U = g.sky.dome.material.uniforms;
    const look = () => { const signs = []; g.scene.traverse(o => { if (o.material && o.material.isMeshBasicMaterial && o.material.map) signs.push(o.material.color.getHex()); });
      return JSON.stringify([g.sky.sun.intensity, g.sky.sun.color.getHex(), hemi.intensity, U.uZ.value.getHex(), U.uH.value.getHex(), U.uW.value.getHex(), g.scene.fog.color.getHex(), g.scene.environment.uuid, g.view.light.sunCol.value.getHex(), g.view.light.sky.value.getHex(), g.parts.mat.uniforms.uLit.value, signs]); };
    const lamps = () => { const K = g.night.lights || {}; return Object.keys(K).filter(k => K[k] && K[k].visible).sort().join(); };
    const lens = () => { let m = 0; g.model.root.traverse(o => { if (o.material && o.material.name === "TrailLamp") m = Math.max(m, o.material.emissiveIntensity); }); return m; };
    const out = { startsDay: !g.night.on, day: look() }, key = [...document.querySelectorAll(".key")].find(k => k.textContent.startsWith("Night"));
    out.key = !!key; out.lensDay = lens(); key.click(); g.render(); out.on = g.night.on; out.label = key.firstChild.textContent; out.night = look(); out.lamps = lamps(); out.lensNight = lens();
    if (swapTo) {      // fetching the card at night: the same trail, still night, now with the lamps
      const a = window.__rh; a.save.gear = [swapTo]; a.params.delete("gear"); a.swap(); await a.swapDone(); const n = a.game; n.running = false; n.render();
      const K = n.night.lights || {}; out.swapped = n !== g && n.night.on; out.swapLamps = Object.keys(K).filter(k => K[k] && K[k].visible).sort().join(); return out;
    }
    key.click(); g.render(); out.off = !g.night.on; out.back = look(); out.lampsDay = lamps();
    return out;
  }, swapTo);
  await ctx.close(); assert.deepEqual(errs, [], q); return r;
};
try {
  const [kit, bare, play, swap] = await Promise.all([run("?trail=t34&hook=1&gear=trail-lights"), run("?trail=t34&hook=1&gear=winch"), run("?trail=p1&hook=1&gear=trail-lights"), run("?trail=t34&hook=1&gear=winch", "trail-lights")]);
  for (const [n, r] of Object.entries({ kit, bare, play })) {
    assert.ok(r.startsDay && r.key && r.on && r.off, n + ": day first, night by the key, day by the key"); assert.equal(r.label, "Day");
    assert.notEqual(r.night, r.day, n + ": night looks different"); assert.equal(r.back, r.day, n + ": day comes back exactly"); assert.equal(r.lampsDay, "", n + ": no lamps by day");
  }
  assert.equal(kit.lamps, "bar,ditch,head,rock"); assert.equal(play.lamps, "bar,ditch,head,rock"); assert.equal(bare.lamps, "head");
  assert.ok(kit.lensNight > kit.lensDay && kit.lensDay > 0, "the lenses light up"); assert.equal(bare.lensNight, 0, "no kit, no lamps on the rig");
  assert.ok(swap.swapped, "a change of gear on the trail keeps the night"); assert.equal(swap.swapLamps, "bar,ditch,head,rock");
  console.log("Night check passed.");
} finally { await b.close(); s.close(); }
