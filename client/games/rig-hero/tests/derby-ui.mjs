// The demolition derby in a real browser: the set-up screen, the pit, metal that bends and comes off, weapons on their
// keys, the results card, and that the freestyle arena is what it was.
//   node client/games/rig-hero/tests/derby-ui.mjs        ("Derby screens check passed.")      SHOTS=dir keeps pictures
import assert from "node:assert/strict";
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), SHOTS = process.env.SHOTS || ""; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const open = async (W, H, q) => { const c = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }), p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); await p.goto(s.url + "?hook=1" + q); await p.waitForFunction(() => window.__rh && window.__rh.state, null, { timeout: 60000 }); return p; };
const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + "/derby-" + n + ".png" }) : null;
const pit = p => p.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 180000 }).then(() => p.evaluate(() => { window.__rh.game.running = false; }));
const K = "({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false })";
const run = (p, secs, inp = K) => p.evaluate(([secs, inp]) => { const a = window.__rh, g = a.game; a.hooks = { input: new Function("g", "return " + inp) }; for (let t = 0; t < secs; t += 1 / 60) g.tick(1 / 60); g.model.sync(g.inp); g.render(); }, [secs, inp]);

for (const [view, W, H] of [["phone", 393, 852], ["phone-side", 852, 393]]) {      // the set-up screen, by hand
  const p = await open(W, H, ""); const tap = t => p.locator("#menu button:visible, #sheet button:visible", { hasText: t }).first().tap();
  if (await p.locator(".ways-key:visible").count()) await p.locator(".ways-key").tap(); await tap("Demolition derby"); await p.waitForSelector(".race-car");
  await p.getByRole("radiogroup", { name: "Rivals" }).getByRole("radio").nth(2).tap(); await p.getByRole("radiogroup", { name: "Difficulty" }).getByRole("radio").nth(0).tap(); await p.getByRole("radiogroup", { name: "Who you face" }).getByRole("radio").nth(3).tap();
  assert.equal(await p.locator(".race-car").count(), 4, view + ": you and the three you picked"); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), view + ": nothing wider than the screen"); await shot(p, "setup-" + view);
  const D = await p.evaluate(() => JSON.parse(JSON.stringify(window.__rh.save.derby))); assert.deepEqual([D.n, D.level, D.who], [3, "easy", "pick"]);
  await tap("Into the pit"); await pit(p); const st = await p.evaluate(() => { const g = window.__rh.game; return { n: g.derby.cars.length, lvl: g.derby.setup.level, ids: g.derby.cars.map(c => c.rig.id) }; }); assert.equal(st.n, 4); assert.equal(st.lvl, "easy"); assert.deepEqual(st.ids.slice(1), D.cars.slice(0, 3).map(c => c.rig), view + ": the rivals picked are the rivals met");
  await run(p, 2); assert.equal(await p.evaluate(() => window.__rh.game.derby.state), "grid"); await run(p, 3); assert.equal(await p.evaluate(() => window.__rh.game.derby.state), "run"); await shot(p, "start-" + view); assert.deepEqual(p.errs, []); console.log(view.padEnd(11) + "set-up screen, rivals, the start"); await p.context().close();
}
{      // a hit, seen on the metal; then out, watching, the end
  const p = await open(393, 852, "&mode=derby&trail=k4&rig=toyota-older"); await pit(p); await run(p, 4);
  const h = await p.evaluate(() => { const g = window.__rh.game, D = g.derby, me = D.me, c = D.cars[1], at = () => { let s = 0; for (const q of c.wreck.parts) { const P = q.at.position.array; for (let i = 0; i < P.length; i++) s += Math.abs(P[i] - q.rest[i]); } return s; }; const a0 = at();
    for (let k = 0; k < 8; k++) { me.veh.place(-9, 0, Math.PI / 2); c.veh.place(-3.5, 0, 0); me.veh.v[0] = 12; for (let i = 0; i < 40; i++) g.tick(1 / 60); }
    let bad = 0; for (const q of c.wreck.parts) for (const x of q.at.position.array) if (!isFinite(x)) bad++; return { bent: at() - a0, bad, hurt: c.dmg.taken, mine: me.dmg.taken, off: Object.values(c.dmg.parts).filter(x => x <= 0).length, scrap: D.scrap.list.length, given: me.dmg.given }; });
  assert.ok(h.bent > 50 && !h.bad, "the metal moves: " + JSON.stringify(h)); assert.ok(h.hurt > h.mine, "the one hit side-on is hurt more"); assert.ok(h.off > 0 && h.scrap > 0, "panels come off and lie in the pit"); await run(p, 1); await shot(p, "hit");
  await p.evaluate(() => { const d = window.__rh.game.derby.me.dmg; for (let i = 0; i < 4; i++) d.wheel(0, 40, null); d.kill("Engine dead"); }); await run(p, 5, "({ drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false })"); await p.waitForSelector("#sheet:not([hidden])"); let t = await p.locator("#sheet").innerText(); assert.match(t, /you're out/i); assert.match(t, /keep watching/i); await shot(p, "out");
  assert.equal(await p.evaluate(() => window.__rh.game.model.wheels[0].g.visible), false, "a lost wheel is gone from the rig"); await p.locator("#sheet button", { hasText: "Keep watching" }).tap(); await p.evaluate(() => { const D = window.__rh.game.derby; for (const c of D.cars.slice(2)) c.dmg.kill("Engine dead"); }); await run(p, 5); await p.waitForSelector("#sheet:not([hidden])"); t = await p.locator("#sheet").innerText(); assert.match(t, /last one running/i); assert.equal((t.match(/\b(1st|2nd|3rd|4th|5th)\b/g) || []).length >= 5, true, "every place is listed"); await shot(p, "result");
  assert.ok(await p.evaluate(() => window.__rh.save.derby.best.medium), "the best is kept"); await p.locator("#sheet button", { hasText: "Change the derby" }).tap(); await p.waitForSelector(".race-car"); assert.deepEqual(p.errs, []); console.log("a hit, panels off, a wheel gone, out, watching, the result"); await p.context().close();
}
for (const [rig, ids] of [["tumbler", ["cannons", "rocket", "mine"]], ["aston-db5", ["minis", "mine", "slash", "oil"]]]) {      // weapons, from the keys
  const p = await open(393, 852, "&mode=derby&trail=k4&rig=" + rig); await pit(p); await run(p, 4);
  const r = await p.evaluate(ids => { const g = window.__rh.game, D = g.derby, G = g.gadgets, out = {}; for (const q of D.cars) if (q.drv) { q.drv.input = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); q.drv.trigger = () => ""; }
    for (const id of ids) { const c = D.cars[1]; for (const q of D.cars.slice(2)) q.veh.place(28, D.cars.indexOf(q) * 4 - 12, 0); g.veh.place(-14, 0, Math.PI / 2); const x = id === "mine" ? -14 - g.veh.L * 0.5 - 3 : id === "slash" ? -14 : 1; c.veh.place(x, id === "slash" ? 2.05 : 0, id === "slash" ? Math.PI / 2 : 0); const a = c.dmg.taken; G.use(id); const on = !!(D.me.ready[id] || G.on[id]); if (id === "mine") for (let i = 0; i < 150; i++) g.tick(1 / 60); if (id === "mine") c.veh.place(G.mines[0] ? G.mines[0].m.position.x : x, 0, 0); for (let i = 0; i < 150; i++) g.tick(1 / 60); out[id] = c.dmg.taken - a; if (id === "slash") { out.tires = c.dmg.flats; G.use(id); } if (!on) out[id] = "no"; else if (id !== "slash") { const n = D.me.ready[id]; G.use(id); out["wait-" + id] = D.me.ready[id] === n; } }
    G.panel.hidden = false; D.me.dmg.arms = 0; D.me.dmg.armsOut = true; D.me.ready = {}; out.out = D.arm(ids[0]); g.model.sync(g.inp); g.render(); return out; }, ids);
  for (const id of ids) { if (id !== "oil") assert.ok(r[id] > 1, rig + ": " + id + " does damage " + JSON.stringify(r)); if (id !== "slash") assert.ok(r["wait-" + id], rig + ": " + id + " has a wait"); } if (rig === "aston-db5") assert.ok(r.tires > 0, "the slashers cut a tire"); assert.equal(r.out, false, "knocked out weapons do not fire"); await shot(p, "arms-" + rig); assert.deepEqual(p.errs, []); console.log(rig + ": " + JSON.stringify(r)); await p.context().close();
}
{      // the camera stays in the pit, wherever the rig is
  const p = await open(393, 852, "&mode=derby&trail=k4&rig=jeep-wrangler-jl"); await pit(p); await run(p, 3.2);
  const r = await p.evaluate(() => { const g = window.__rh.game, D = g.derby, out = []; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; let x = Math.cos(a) * 60, z = Math.sin(a) * 60; while (D.out(x, z) > -3.5) { x *= 0.97; z *= 0.97; } g.veh.place(x, z, Math.atan2(-x, z)); g._camera(1, true); const c = g.camera.position; out.push(D.out(c.x, c.z)); } g.render(); return out; });
  assert.ok(r.every(x => x < 0), "camera out in the seats: " + r); await shot(p, "wall"); console.log("the camera stays inside the wall"); await p.context().close();
}
{      // nothing of it on the freestyle floor
  const p = await open(393, 852, "&trail=k4&rig=tumbler"); await pit(p); const r = await p.evaluate(() => { const g = window.__rh.game; return [!g.derby, g.arena.a, g.arena.cars.length, g.veh.wheels.some(w => w.gone), typeof g.strike]; }); assert.deepEqual(r, [true, 62, 20, false, "undefined"]); await run(p, 1); assert.deepEqual(p.errs, []); console.log("the freestyle arena is untouched"); await p.context().close();
}
await b.close(); s.close(); console.log("Derby screens check passed."); process.exit(0);
