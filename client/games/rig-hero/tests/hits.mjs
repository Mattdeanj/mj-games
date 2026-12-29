// What a gun shows when it fires, and what the crosshair says when a round lands: a flash at every gun's muzzle, seen from outside too; four small strokes in
// the ring for a round that lands on a rig, and nothing at all for one that does not. Every armed rig but the helicopter's own checks.
// node tests/hits.mjs [dir for pictures]      ("Hits check passed.")      ONLY=a rig's id, or derby
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, dir = process.argv[2] || "", s = await serve(), fails = [];
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
await Promise.all(["m1-abrams", "ibex-walker", "tumbler", "aston-db5"].filter(r => !process.env.ONLY || process.env.ONLY === r).map(async rig => {
  const check = (ok, what, d = "") => { console.log((ok ? "  ok   " : "  FAIL ") + rig + ": " + what + (d ? "  (" + d + ")" : "")); if (!ok) fails.push(what); };
  const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(); page.on("pageerror", e => check(false, "page error: " + e.message + (e.stack || "").split("\n")[1]));
  await page.addInitScript(([rig, Q]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, settings: { quality: Q, sound: false, weather: "clear", time: "trail" } })), [rig, dir ? "medium" : "low"]);
  await page.goto(s.url + "?hook=1&post=0&trail=p1&convoy=jeep-wrangler-jl&rig=" + rig); await page.waitForFunction(() => window.__rh?.game?.running && window.__rh.game.sight, null, { timeout: 90000 });
  await page.evaluate(() => {
    const g = window.__rh.game, still = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true, climb: 0 }; g.running = false; g.convoy.drag = () => still; window.told = []; const h = g.sight;
    window.watch = () => { const S = g.sight, f = S.hit; if (!S.seen) { S.seen = 1; S.hit = function (k, v) { told.push([k, v === g.convoy.veh]); return f.call(this, k, v); }; } };
    window.go = (secs, each) => { for (let t = 0; t < secs; t += 1 / 60) { window.__rh.hooks = { input: () => still }; g.tick(1 / 60); g._camera(1 / 60); g.camera.updateMatrixWorld(); if (g.cannon) g.cannon.draw(); if (g.gadgets) g.gadgets.draw(); if (each && each() === false) return; } };
    const v = g.veh, w = g.world; for (let i = 0; i < 4000 && !window.flat; i++) { const a = i * 2.399, q = Math.sqrt(i) * 1.6, x = v.p[0] + Math.cos(a) * q, z = v.p[2] + Math.sin(a) * q, y = w.height(x, z); let ok = true; for (let r = 4; r <= 34 && ok; r += 3) for (let k = 0; k < 8; k++) { const X = x + Math.sin(k * 0.3 - 0.9) * r, Z = z - Math.cos(k * 0.3 - 0.9) * r; if (Math.abs(w.height(X, Z) - y) > 0.5 || w.waterDepth(X, Z, y) > 0) { ok = false; break; } } if (ok) window.flat = [x, z]; }
    // the Jeep 24 m ahead; the view on it, or well to the side of it
    window.lay = miss => { const v = g.veh, c = g.convoy.veh, [x, z] = flat; v.place(x, z, 0); c.place(x, z - 24, 1.4); go(1); c.v.fill(0); g.orbit = 0; g.camPitch = 0; go(1); for (let i = 0; i < 150; i++) { go(1 / 60); const p = g.camera.position.clone().set(...c.p).project(g.camera); if (p.z < 1) g._look_by(p.x * 0.1, -(p.y - 0.24) * 0.1); } if (miss) g._look_by(-0.55, 0); go(2.2); for (const k in v.mags || {}) v.mags[k].n = 1e4; if (v.gun) v.gun.load = 0; told.length = 0; watch(); g.sight.mark.t = -1e9; };
    window.shoot = (i, secs) => { const W = g.sight.list[i]; W.touch = true; g.sight.press(i); let lit = 0, shown = 0, n = 0, opened = 0; go(secs, () => { n++; if (g.guns().sparks.some(f => f.t > 0)) lit++; const o = +g.sight.tick.style.opacity; if (o > 0) shown++; if (told.length && o < 0.3) opened++; }); W.touch = false; return { lit: lit / n, shown, n, dim: opened, told: told.slice(), strokes: g.sight.tick.dataset.k }; };
  });
  const list = await page.evaluate(() => window.__rh.game.sight.list.map(w => [w.id, !!w.mag]));
  let pod = false; if (rig === "tumbler") await page.evaluate(() => { window.husk = window.__rh.game.model.root; }); const each = async (i, id, mag) => {
    const long = mag ? 0.8 : id === "mine" ? 3 : 1.6, a = await page.evaluate(([i, t]) => { lay(false); const r = shoot(i, t); return r; }, [i, long]);
    if (id === "mine") return;      // (dropped behind, not aimed)
    if (mag) check(a.lit > 0.2, id + ": its muzzle flashes while it fires", Math.round(a.lit * 100) + "% of the pictures");
    check(a.told.some(q => q[1] && q[0] === (mag ? 1 : 2)) && a.shown > 0, id + ": a hit shows", a.told.length + " told, shown in " + a.shown + " of " + a.n);
    const m = await page.evaluate(([i, t]) => { go(6); lay(true); return shoot(i, t); }, [i, long]); check(m.told.length === 0 && m.shown === 0, id + ": a miss shows nothing", m.told.length + " told");
    if (dir) { await page.evaluate(([i, mag]) => { const g = window.__rh.game; go(6); lay(false); g.hud.root.hidden = false; if (g.pod) husk.visible = false; const W = g.sight.list[i]; W.touch = true; g.sight.press(i); go(3, () => !(told.length && (!mag || g.guns().sparks.some(f => f.t > 0.02)))); W.touch = false; g.sight.hit(1); g.sight._marks(); g.model.sync(g.inp); g.render(); g.running = false; }, [i, mag]); await page.screenshot({ path: dir + "/hit-" + rig + (pod ? "-pod-" : "-") + id + ".png" }); }
  };
  for (let i = 0; i < list.length; i++) await each(i, ...list[i]);
  if (rig === "tumbler") { pod = true; await page.evaluate(async () => { const g = window.__rh.game; g.ejectPod(); for (let i = 0; i < 200 && !g.pod; i++) await new Promise(r => setTimeout(r, 50)); }); const l = await page.evaluate(() => window.__rh.game.sight.list.map(w => [w.id, !!w.mag])); for (let i = 0; i < l.length; i++) await each(i, ...l[i]); }
  await page.context().close();
}));
// The derby: a rig the driver finishes gets the largest sign, one that somebody else finishes gets none. And with reduced motion: a still flash.
if (!process.env.ONLY || process.env.ONLY === "derby") {
  const check = (ok, what, d = "") => { console.log((ok ? "  ok   " : "  FAIL ") + "derby: " + what + (d ? "  (" + d + ")" : "")); if (!ok) fails.push(what); };
  const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce" })).newPage(); page.on("pageerror", e => check(false, "page error: " + e.message));
  await page.goto(s.url + "?hook=1&rig=m1-abrams"); await page.waitForFunction(() => window.__rh && window.__rh.state, null, { timeout: 60000 });
  await page.evaluate(() => { const a = window.__rh; a.save.rig = "m1-abrams"; a._derbySave(); Object.assign(a.save.derby, { n: 2, who: "pick", weapons: true }); a.save.derby.cars[0].rig = "humvee"; a.save.derby.cars[1].rig = "aston-db5"; a.mode = "derby"; a.drive("k4"); }); await page.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 90000 });
  const r = await page.evaluate(() => {
    const a = window.__rh, g = a.game, D = g.derby, S = g.sight, still = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }), out = {}; g.running = false; a.hooks = { input: still }; const go = (t, f) => { for (; t > 0; t -= 1 / 60) { g.tick(1 / 60); g._camera(1 / 60); g.cannon.draw(); if (f) f(); } };
    go(5); const [me, hum, db] = D.cars; for (const c of [hum, db]) { c.drv.input = still; c.drv.trigger = () => ""; }
    const put = () => { me.veh.place(-14, 0, Math.PI / 2); hum.veh.place(6, 0, 0); db.veh.place(0, 22, 0); S.mark.t = -1e9; S.mark.k = 0; }; put(); g.camYaw = g.veh.heading(); g.cannon.look = () => [...hum.veh.p, hum.veh];
    // one that a rival finishes, a moment after a round of the driver's hit it
    const told = []; const h = S.hit; S.hit = function (k, v) { told.push(k); return h.call(this, k, v); };
    db.veh.place(16, 22, 0); go(1); g.cannon.look = () => [...db.veh.p, db.veh]; go(4); S.list[1].touch = true; S.press(1); go(1); S.list[1].touch = false; go(0.3); out.first = told.slice(); db.dmg.last = hum.dmg; db.dmg.kill("Engine dead"); go(0.3); out.theirs = told.filter(k => k === 3).length; told.length = 0;
    put(); g.cannon.look = () => [...hum.veh.p, hum.veh]; go(4); hum.dmg.engine = 0.01; let flash = 0, scale = new Set(); S.list[1].touch = true; S.press(1); go(4, () => { for (const f of g.cannon.sparks) if (f.t > 0) { flash++; scale.add(f.m.material.rotation); } }); S.list[1].touch = false;
    out.dead = hum.dmg.dead; out.left = [hum.dmg.engine, hum.dmg.gearbox, told.length, me.veh.mags.coax.n]; out.mine = told.filter(k => k === 3).length; out.k = S.tick.dataset.k; out.flash = flash; out.turns = [...scale]; return out;
  });
  check(r.first.length > 0 && r.theirs === 0, "a rig that a rival finishes shows no wreck sign", r.first.length + " hits before"); check(!!r.dead && r.mine === 1, "one the driver finishes shows it, once", JSON.stringify(r)); check(r.flash > 0 && r.turns.length === 1 && r.turns[0] === 0, "with reduced motion the flash keeps still"); await page.context().close();
}
await b.close(); s.close(); console.log(fails.length ? fails.length + " failed" : "Hits check passed."); process.exit(fails.length ? 1 : 0);
