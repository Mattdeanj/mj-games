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
    // Read the actual sign shader, isolated from moving trees, sky and vehicles.
    // Use the game's headlamp so both the spotlight and the reflective term move.
    const T = await import("./vendor/three.module.min.js");
    const kit = g.markers.signs, a = kit.items.find(x => x.kind === "grade") || kit.items.find(x => x.kind === "obstacle");
    const cell = kit.root.children.find(c => c.parts.includes(a));
    const target = new T.WebGLRenderTarget(96, 24), pixels = new Uint8Array(96 * 24 * 4);
    const center = new T.Vector3(a.x, a.y, a.z), normal = new T.Vector3(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    const camera = new T.OrthographicCamera(-a.w*.39, a.w*.39, a.h*.32, -a.h*.32, .1, 20);
    camera.position.copy(center).addScaledVector(normal, 8); camera.lookAt(center);
    const sample = mode => {
      const renderer = g.renderer, prev = renderer.getRenderTarget(), scene = new T.Scene();
      camera.updateMatrixWorld(); cell.update(camera);
      const panel = new T.Mesh(cell.geo, kit.material); panel.position.copy(cell.position);
      scene.add(panel, hemi.clone());
      const sun = g.sky.sun.clone(); sun.castShadow = false; scene.add(sun);
      const head = g.night.lights?.head;
      if (mode !== "day") {
        head.position.copy(camera.position);
        head.target.position.copy(center).addScaledVector(normal, mode === "away" ? 16 : 0);
        const spot = head.clone(); scene.add(spot, spot.target);
      }
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, 96, 24, pixels);
      renderer.setRenderTarget(prev);
      return Array.from(pixels).filter((_, i) => i % 4 !== 3);
    };
    const mean = a => a.reduce((x,y) => x+y,0) / a.length;
    const dayPixels = sample("day");
    const out = { startsDay: !g.night.on, day: look() }, row = n => document.querySelector('#sheet [data-set="night"]')?.querySelectorAll("button")[n],
      flip = n => { g.togglePause(); const b = row(n); if (b) b.click(); const lit = !!b && b.getAttribute("aria-pressed") === "true"; g.togglePause(); return lit; };      // Night, Off and On, in the pause menu
    out.lensDay = lens(); out.lit = flip(1); g.render(); out.on = g.night.on; out.night = look(); out.lamps = lamps(); out.lensNight = lens();
    const head = g.night.lights.head, pos = head.position.clone(), aim = head.target.position.clone();
    out.print = [mean(dayPixels), mean(sample("away")), mean(sample("beam"))];
    head.position.copy(pos); head.target.position.copy(aim); head.target.updateMatrixWorld();
    if (swapTo) {
      target.dispose();      // fetching the card at night: the same trail, still night, now with the lamps
      const a = window.__rh; a.swap(); a.save.gear = [swapTo]; await a.swapDone(); const n = a.game; n.running = false; n.render();
      const K = n.night.lights || {}; out.swapped = n !== g && n.night.on; out.swapLamps = Object.keys(K).filter(k => K[k] && K[k].visible).sort().join(); return out;
    }
    flip(0); g.render(); out.off = !g.night.on; out.back = look(); out.lampsDay = lamps();
    out.restored = sample("day").every((v,i) => v === dayPixels[i]);
    target.dispose();
    return out;
  }, swapTo);
  await ctx.close(); assert.deepEqual(errs, [], q); return r;
};
try {
  const [kit, bare, play, swap] = await Promise.all([run("?trail=t34&hook=1&gear=trail-lights"), run("?trail=t34&hook=1&gear=winch"), run("?trail=p1&hook=1&gear=trail-lights"), run("?trail=t34&hook=1&gear=winch", "trail-lights")]);
  for (const [n, r] of Object.entries({ kit, bare, play })) {
    const [day, dark, beam] = r.print;
    assert.ok(dark < day * .55 && beam > dark * 1.5, n + " sign brightness " + r.print);
    assert.ok(r.restored, n + ": exact day sign pixels restored");
    assert.ok(r.startsDay && r.lit && r.on && r.off, n + ": day first, night by the menu, day by the menu");
    assert.notEqual(r.night, r.day, n + ": night looks different"); assert.equal(r.back, r.day, n + ": day comes back exactly"); assert.equal(r.lampsDay, "", n + ": no lamps by day");
  }
  assert.equal(kit.lamps, "bar,ditch,head,rock"); assert.equal(play.lamps, "bar,ditch,head,rock"); assert.equal(bare.lamps, "head");
  assert.ok(kit.lensNight > kit.lensDay && kit.lensDay > 0, "the lenses light up"); assert.equal(bare.lensNight, 0, "no kit, no lamps on the rig");
  assert.ok(swap.swapped, "a change of gear on the trail keeps the night"); assert.equal(swap.swapLamps, "bar,ditch,head,rock");
  console.log("Night check passed.");
} finally { await b.close(); s.close(); }
