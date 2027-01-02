// Settings changed in the middle of a drive: node tests/same-spot.mjs [out-dir for pictures]   ("Same spot check passed.")
// Time of day and weather picked in the pause menu look exactly as if the trail had been loaded with them, by day and at night.
// Another Graphics setting loads the trail again and puts the drive back as it was: the rig, its switches, the ground, the run.
import fs from "node:fs";
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, OUT = process.argv[2], ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (q, settings = {}) => {
  const ctx = await b.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  // the settings are the player's own, saved, not a link's
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [await key(), JSON.stringify({ settings: Object.assign({ look: 3, quality: "medium" }, settings) })]);
  await page.goto(s.url + q + "&hook=1&high=1"); await ready(page); return { ctx, page, errs };
};
const key = () => "rig-hero-v1";
const ready = page => page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running && !window.__rh._loading, null, { timeout: 240000 });
const press = (page, set, i) => page.evaluate(([set, i]) => { const g = window.__rh.game; if (!g.paused) g.togglePause(); document.querySelector('#sheet [data-set="' + set + '"]').querySelectorAll("button")[i].click(); }, [set, i]);
// everything the time of day and the weather reach, as numbers
const look = page => page.evaluate(() => {
  const g = window.__rh.game, hx = c => c.getHex(), n = x => Math.round(x * 1e4) / 1e4, U = g.sky.dome.material.uniforms, L = g.view.light, hemi = g.scene.children.find(o => o.isHemisphereLight), P = g.post && g.post.final.uniforms;
  const o = { S: g.sky.S, sunK: g.sky.sunK, W: g.sky.weather, dir: g.sky.sunDir.toArray().map(n), sky: [hx(U.uZ.value), hx(U.uH.value), hx(U.uS.value), hx(U.uW.value), U.uCloud.value], fog: [hx(g.scene.fog.color), n(g.scene.fog.density)],
    sun: [hx(g.sky.sun.color), n(g.sky.sunFull)], hemi: [hx(hemi.color), hx(hemi.groundColor), n(hemi.intensity)], ground: [L.rain.value, L.snow.value, L.sun.value.toArray().map(n), hx(L.sunCol.value), hx(L.sky.value)], post: P && [P.sunDir.value.toArray().map(n), hx(P.sunCol.value), hx(P.hazeCol.value)],
    dust: g.parts.mat.uniforms.uTint.value.toArray().map(n), fall: g.fall ? g.fall.kind : "", rain: g._rigs().map(v => !!v.rain), night: g.night.on, casc: g.cascade && [g.cascade.z, g.cascade.r, g.cascade.u].map(v => v.toArray().map(n)), clouds: g.clouds && [g.clouds.mm.uniforms.uGrey.value, g.clouds.mm.uniforms.uCover.value], signs: g.markers.signs && [!!g.markers.signs.rain, !!g.markers.signs.snow] };
  if (g.city) o.city = [g.city.night, ...g.city.mats.filter(m => m.userData.night).map(m => m.userData.night.value), g.city.globe && hx(g.city.globe.color)];
  if (g.arena) o.arena = [g.arena.night, g.arena.fill.visible, ...g.arena.mats.map(m => [n(m.emissiveIntensity || 0), n(m.opacity), n(m.size || 0)])];
  // the reflection picture itself
  const env = g.scene.environment, pm = g.renderer, w = 64, px = new Uint16Array(w * w * 4), rt = pm.properties.get(env).__webglTexture; o.env = !!rt; return JSON.stringify(o);
});
const TIMES = ["trail", "morning", "noon", "golden", "dusk"], WX = ["clear", "overcast", "rain", "snow"];
const shot = async (p, name) => { const u = await p.evaluate(() => { const g = window.__rh.game; g.running = false; for (let i = 0; i < 12; i++) g.render(); return g.app.canvas.toDataURL("image/jpeg", 0.85); }); fs.writeFileSync(OUT + "/" + name.replace(/[^a-z0-9-]/gi, "") + ".jpg", Buffer.from(u.split(",")[1], "base64")); };
const same = async (q, quality, time, weather, night) => {
  const name = q + " " + quality + " " + time + " " + weather + (night ? " night" : ""), a = await open(q, { quality });
  if (night) await press(a.page, "night", 1);
  await press(a.page, "time", TIMES.indexOf("dusk")); await press(a.page, "weather", WX.indexOf("snow"));      // through another one first: nothing of it may stay
  await press(a.page, "weather", WX.indexOf(weather)); await press(a.page, "time", TIMES.indexOf(time)); await a.page.waitForTimeout(800);
  const f = await open(q, { quality, time, weather }); if (night) await press(f.page, "night", 1); else await f.page.evaluate(() => window.__rh.game.togglePause()); await f.page.waitForTimeout(800);
  const [x, y] = [JSON.parse(await look(a.page)), JSON.parse(await look(f.page))]; for (const k of Object.keys(y)) assert.deepEqual(x[k], y[k], name + ": " + k);
  if (OUT) for (const [p, w] of [[a.page, "picked"], [f.page, "loaded"]]) await shot(p, q + "-" + quality + "-" + time + "-" + weather + (night ? "-night" : "") + "-" + w);
  assert.deepEqual([...a.errs, ...f.errs], [], name); await a.ctx.close(); await f.ctx.close(); console.log("  as loaded: " + name);
};
const state = page => page.evaluate(() => { const g = window.__rh.game, v = g.veh, r = a => Array.from(a, x => Math.round(x * 1e6) / 1e6); return { p: r(v.p), q: r(v.q), v: r(v.v), w: r(v.w), sw: [v.tc, v.frontLock, v.rearLock, v.sway, v.pressure, v.mode, v.fwdSpeed], c: r(v.wheels.map(w => w.c)), damage: v.damage, clock: g.clock, s: g.s, ob: [g.obNext, g.obState], uses: g.uses, res: g.resets, pen: g.penalty, night: g.night.on, cam: [g.cam, g.zoom, g.orbit], ruts: [g.world.ruts.size, g.world.rutN], dug: g.world.works ? g.world.works.at(v.p[0], v.p[2]) : 0, mud: g.grime.mud, skipped: !!g.skipped, paused: g.paused, gear: [...g.gear], rig: g.rig.id, man: v.man ? { hover: v.man.hover, alt: v.man.alt } : null }; });
const spot = async (q, from, to, drive, still) => {
  const a = await open(q, { quality: from }), name = q + " " + from + " to " + to;
  await a.page.evaluate(async src => { const g = window.__rh.game; g.running = false; await new Promise(r => setTimeout(r, 100)); await new Function("g", "return (" + src + ")(g)")(g); g.running = true; g.last = performance.now(); g.togglePause(); requestAnimationFrame(g._frame); }, drive.toString());
  const was = await state(a.page); await a.page.evaluate(() => { window.__old = window.__rh.game; }); await press(a.page, "quality", ["low", "medium", "high"].indexOf(to));
  await a.page.waitForFunction(() => window.__rh.game && window.__rh.game !== window.__old && !window.__rh._loading && window.__rh.game.paused, null, { timeout: 240000 }); await a.page.waitForTimeout(500);
  const now = await state(a.page); for (const k of Object.keys(was)) assert.deepEqual(now[k], was[k], name + ": " + k);
  const ui = await a.page.evaluate(() => { const g = window.__rh.game, k = document.querySelector('#sheet [data-set="quality"] [aria-pressed="true"]'), r = k.getBoundingClientRect(); return { drawn: g.drawn, key: k.textContent.toLowerCase(), seen: r.top >= 0 && r.bottom <= innerHeight, post: !!g.post, casc: !!g.cascade }; });
  assert.deepEqual(ui, { drawn: to, key: to, seen: true, post: to !== "low", casc: to === "high" }, name);
  // and it drives on from there
  const on = await a.page.evaluate(() => { const g = window.__rh.game, p = g.veh.p.slice(); g.togglePause(); g.running = false; for (let i = 0; i < 60; i++) g.tick(1 / 60); g.render(); return { d: Math.hypot(g.veh.p[0] - p[0], g.veh.p[2] - p[2]), dy: g.veh.p[1] - p[1], up: g.veh.upY, ok: isFinite(g.veh.p[1]) }; });
  assert.ok(on.ok && on.d < Math.max(30, 1.2 * Math.hypot(...was.v)) && Math.abs(on.dy) < 6, name + ": drives on " + JSON.stringify(on));
  if (still) assert.ok(await a.page.evaluate("(" + still + ")(window.__rh.game)"), name + ": still " + still);
  if (OUT) await shot(a.page, "spot-" + name);
  assert.deepEqual(a.errs, [], name); await a.ctx.close(); console.log("  same spot: " + name);
};
const drove = async g => { const v = g.veh; g._spawn(g.world.obstacles[1] ? g.world.obstacles[1].s0 - 6 : 120); g.obNext = 1; g.obState = [true]; g.uses["traction-boards"] = 1; g.resets = 2; g.penalty = 10; v.setTC("4L"); v.rearLock = true; v.pressure = 2; g.setCamera(4); g.zoom = 1.4; g.setNight(true);
  await g.world.want(g.s); g.app.hooks = { input: () => ({ drive: 0.5, brake: 0, steer: 0.1, reverse: false, handbrake: false }) }; for (let i = 0; i < 200; i++) g.tick(1 / 60); g.world.press(v.p[0] + 3, v.p[2], 0.1); g.app.hooks = null; g.grime.mud = 0.5; };
const roamed = async g => { const v = g.veh; g.app.hooks = { input: () => ({ drive: 0.6, brake: 0, steer: 0.4, reverse: false, handbrake: false }) }; for (let i = 0; i < 300; i++) g.tick(1 / 60); g.app.hooks = null; };
const flown = async g => { g.app.hooks = { input: () => ({ drive: 0.4, brake: 0, steer: 0, reverse: false, handbrake: false }) }; g.gadgets.toggle ? 0 : 0; const k = g.gadgets; k._key ? 0 : 0; document.querySelectorAll("button").forEach(b => { if (/^fly/i.test(b.textContent)) b.click(); }); for (let i = 0; i < 200; i++) g.tick(1 / 60); g.app.hooks = null; if (!g.gadgets.flying) throw new Error("did not take off"); };
// The space ranger in the air, going forward: still flying afterwards.
const jetted = async g => { const K = g.input.keys, s = g.veh.tracks, go = (n, ...k) => { k.forEach(c => K.add(c)); for (let i = 0; i < n; i++) g.tick(1 / 60); k.forEach(c => K.delete(c)); }; go(60); go(6, "Space"); go(6); go(90, "Space"); go(40, "KeyW"); if (!s.fly) throw new Error("not flying"); };
// Kestrel in a city holds on to buildings: in the middle of a swing, and half way up a wall, where he must still be afterwards.
const swung = async g => { g.input.keys.add("KeyW"); g.sling.touch.left = true; for (let i = 0; i < 45; i++) g.tick(1 / 60); if (!g.veh.tracks.web.some(Boolean)) throw new Error("no web"); g.input.keys.delete("KeyW"); g.sling.touch.left = false; };
const climbed = async g => { const v = g.veh, s = v.tracks, S = s.sites; S.refresh(v.p); let best, far = 1e9;
  for (const b of S.blocks) for (const e of b.edges) { const x = e.x + e.dx / 2 + e.nx * 0.5, z = e.z + e.dz / 2 + e.nz * 0.5, d = Math.hypot(x - v.p[0], z - v.p[2]); if (e.L > 6 && b.top - v.p[1] > 9 && d < far && !S.filled(x, z, v.p[1], v.p[1] + 8)) { far = d; best = { b, e, x, z }; } }
  const { e, x, z } = best; v.p[0] = x; v.p[2] = z; v.p[1] = g.world.height(x, z) + 4; S.refresh(v.p); s.wall = { e, k: 0.5, nx: e.nx, nz: e.nz }; g.input.keys.add("KeyW"); for (let i = 0; i < 20; i++) g.tick(1 / 60); g.input.keys.delete("KeyW"); g.tick(1 / 60); if (!s.wall) throw new Error("not on the wall"); };
const jobs = {
  trail: () => same("?trail=t34", "medium", "golden", "rain"), low: () => same("?trail=t34", "low", "noon", "overcast"), high: () => same("?trail=t34", "high", "morning", "clear"),
  night: () => same("?trail=t34&gear=trail-lights", "medium", "noon", "snow", true), city: () => same("?trail=k20", "medium", "dusk", "clear"), arena: () => same("?trail=k4", "medium", "trail", "clear"), arenaday: () => same("?trail=k4", "medium", "noon", "rain"),
  spot: () => spot("?trail=t34&gear=traction-boards", "medium", "low", drove), spothigh: () => spot("?trail=t34&gear=traction-boards&convoy=ford-bronco", "low", "high", drove), town: () => spot("?trail=p1", "medium", "low", roamed), fly: () => spot("?trail=t34&rig=delorean", "low", "medium", flown), tank: () => spot("?trail=t34&rig=m1-abrams", "medium", "low", roamed),
  ranger: () => spot("?trail=k20&rig=meridian", "low", "medium", jetted, g => g.veh.tracks.fly),
  kestrel: () => spot("?trail=k20&rig=kestrel", "low", "medium", swung), kestrelwall: () => spot("?trail=k21&rig=kestrel", "medium", "low", climbed, g => !!g.veh.tracks.wall)
};
// what cannot stop to be loaded again keeps its picture, says so, and is left alone
jobs.held = async () => { const a = await open("?trail=k4", {}), r = await a.page.evaluate(() => { const g = window.__rh.game; g.arena.state = "run"; g.togglePause(); document.querySelector('#sheet [data-set="quality"]').querySelectorAll("button")[0].click(); return { same: window.__rh.game === g && !window.__rh._loading, note: /next drive/.test(document.getElementById("sheet").textContent) }; }); assert.deepEqual(r, { same: true, note: true }); await a.ctx.close(); console.log("  held: a run in the arena"); };
try { for (const k of Object.keys(jobs)) if (!ONLY.length || ONLY.includes(k)) await jobs[k](); console.log("Same spot check passed."); } finally { await b.close(); s.close(); }
