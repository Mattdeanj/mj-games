// What comes out of the coliseum's gates (WILD in js/derby-core.js): the gate it uses goes up and comes down again, it walks out from behind the wall into the pit, it goes for whoever is
// nearest, it can be beaten, and it is never counted: not among those left, not in the places, not as a winner.
//   node client/games/rig-hero/tests/derby-wild.mjs      ("Derby wild check passed.")      SHOTS=dir keeps pictures
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, shots = process.env.SHOTS || "";
const web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + JSON.stringify(more) + ")" : "")); if (!ok) bad++; return ok; };
const open = async (arena, game) => {
  const p = await (await b.newContext({ viewport: { width: 760, height: 430 } })).newPage(); p.on("pageerror", e => check(false, "page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | ")));
  await p.goto(web.url + "?hook=1&rig=chevy-k5&arena=" + arena); await p.waitForFunction(() => window.__rh && window.__rh.state);
  await p.evaluate(([arena, game]) => { const a = window.__rh, D = a._derbySave(); a.save.rig = "chevy-k5"; Object.assign(D, { n: 2, who: "pick", weapons: true, arena, game, teams: null }); ["humvee", "ford-bronco"].forEach((r, i) => { D.cars[i].rig = r; D.cars[i].cls = ""; }); Object.assign(a.save.settings = a.save.settings || {}, { quality: "low", sound: false }); a.mode = "derby"; a.drive("k4"); }, [arena, game]);
  await p.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 120000 });
  await p.evaluate(() => { const g = window.__rh.game, rest = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); g._frame = () => {}; window.__rh.hooks = { input: rest }; const D = window.D = g.derby; window.W = D.heat.wild; window.step = (s, f) => { for (let i = 0; i < s * 60; i++) { g.tick(1 / 60); if (f) f(); } }; window.still = () => { for (const c of D.cars) if (c.drv && !c.wild) { c.drv.input = rest; c.drv.trigger = () => ""; } }; });
  return p;
}, pic = async (p, n) => { if (shots) { await p.evaluate(() => window.__rh.game.render && window.__rh.game.render()); await p.waitForTimeout(200); await p.screenshot({ path: shots + "/wild-" + n + ".png" }); } };
try {
  const p = await open("coliseum", "last");
  const a = await p.evaluate(() => { still(); step(4.2); D.cars[1].veh.place(0, 8, 0); D.cars[2].veh.place(-5, -14, 0); D.cars[0].veh.place(12 * W.gate, 7, W.gate > 0 ? Math.PI / 2 : -Math.PI / 2); return { bench: W.bench, seen: W.model.root.visible, tag: W.tag.visible, left: D.heat.left.length, n: D.cars.length, word: D.leftEl.textContent }; });
  check(a.bench && !a.seen && !a.tag && a.left === 3 && a.n === 4, "it waits out of sight, and three are left", a);
  await p.evaluate(() => { for (const c of D.cars) c.idle = -99; D.heat.t = 42; step(1.7); }); await pic(p, "gate");
  const c = await p.evaluate(() => { const o = { from: 0, high: -9, low: 9, jump: 0 }; let was = null; const words = []; const call = D._call; D._call = function (t, ...r) { words.push(t); return call.call(this, t, ...r); }; step(6, () => { if (W.bench) return; const q = W.veh.p; if (!was) o.from = Math.abs(q[0]); else o.jump = Math.max(o.jump, Math.hypot(q[0] - was[0], q[2] - was[2])); was = q.slice(); const h = q[1] - W.veh.cgH - D.y0; o.high = Math.max(o.high, h); o.low = Math.min(o.low, h); window.snap = window.snap || null; }); o.words = words; o.x = +W.veh.p[0].toFixed(1); o.coming = W.coming; o.seen = W.model.root.visible; o.left = D.heat.left.length; return o; });
  check(c.from > 43 && Math.abs(c.x) < 34 && !c.coming && c.jump < 0.5 && c.high < 1 && c.low > -0.5, "it walks out from behind the wall on its own feet", c); check(c.seen && c.left === 3 && c.words.includes("The T-Rex is loose"), "it is announced, seen, and still not counted", c.words); await pic(p, "loose");
  const e = await p.evaluate(() => { let hit = 0; step(25, () => { hit = Math.max(hit, W.dmg.given); }); return { hit: +hit.toFixed(0), t: +D.heat.t.toFixed(0), shut: D.heat.t > 54 }; }); check(e.hit > 3, "it goes for somebody", e); await pic(p, "fight");
  const f = await p.evaluate(() => { for (let i = 0; i < 400 && !W.dmg.dead; i++) W.dmg.take({ dmg: 6, kind: "ram", by: D.me.dmg, at: [1, 0, 0], dir: [-1, 0, 0] }, D.heat.t); const at = D.heat.out.length; step(3); return { dead: W.dmg.dead, call: D.call.textContent, out: D.heat.out.includes(W), at, done: D.heat.done }; });
  check(f.dead === "Beaten" && /You beat the T-Rex/.test(f.call) && !f.out, "it can be beaten, and that is said", f);
  const r = await p.evaluate(() => { for (const c of D.cars.slice(1, 3)) c.dmg.dead || c.dmg.kill("Engine dead"); if (D.me.dmg.dead) D.me.dmg.reset(); step(1); const r = D.result(); return { done: D.heat.done, n: r.of, rows: r.rows.map(q => q.rig + q.pos), win: D.heat.winner.you }; });
  check(r.done && r.n === 3 && r.rows.length === 3 && !r.rows.some(q => /t-rex/.test(q)) && r.win, "the heat ends when one of the rigs is left, and it is not in the list", r); await p.close();
  const q = await open("coliseum", "hill"); check(await q.evaluate(() => !W && D.cars.length === 3), "not in the other ways to win"); await q.close();
} catch (e) { check(false, e.stack); }
await b.close(); web.close && web.close(); console.log(bad ? "Derby wild check FAILED." : "Derby wild check passed."); process.exit(bad ? 1 : 0);
