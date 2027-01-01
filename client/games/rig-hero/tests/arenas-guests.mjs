// The newer guests in every arena: Kestrel on foot (nowhere inside a container or under the floor, and the place is as deadly to somebody on foot), bumpers that
// hook, and the last knockout shown again with the camera inside the walls and out of whatever stands there.
//   node client/games/rig-hero/tests/arenas-guests.mjs      ("Arena guests check passed.")      ONLY=lake runs one arena, SHOTS=dir keeps pictures
import { spawn } from "node:child_process";
import { serve } from "./serve.mjs";
import { ARENAS } from "../js/derby-picks.js";
const ONLY = process.env.ONLY || "", shots = process.env.SHOTS || "";
if (!ONLY) {
  const jobs = ARENAS.map(a => a.id); let code = 0;
  await Promise.all([0, 1].map(async () => { while (jobs.length) { const j = jobs.shift(); await new Promise(ok => { const p = spawn(process.execPath, [process.argv[1]], { env: { ...process.env, ONLY: j } }); let o = ""; p.stdout.on("data", d => o += d); p.stderr.on("data", d => o += d); p.on("close", c => { process.stdout.write("[" + j + "]\n" + o); if (c) code = 1; ok(); }); }); } }));
  console.log(code ? "Arena guests check FAILED." : "Arena guests check passed."); process.exit(code);
}
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
const open = async rig => {
  const ctx = await b.newContext({ viewport: { width: 760, height: 430 } }), p = await ctx.newPage(); p.on("pageerror", e => check(false, "page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | ")));
  await p.goto(web.url + "?hook=1&rig=" + rig + "&arena=" + ONLY); await p.waitForFunction(() => window.__rh && window.__rh.state);
  await p.evaluate(([rig, arena]) => { const a = window.__rh, D = a._derbySave(); a.save.rig = rig; Object.assign(D, { n: 2, who: "pick", weapons: true, arena, game: "last", teams: null }); ["chevy-k5", "ford-bronco"].forEach((r, i) => { D.cars[i].rig = r; D.cars[i].cls = ""; }); Object.assign(a.save.settings = a.save.settings || {}, { quality: "low", sound: false }); a.mode = "derby"; a.drive("k4"); }, [rig, ONLY]);
  await p.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 120000 });
  await p.evaluate(() => {
    const g = window.__rh.game, rest = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); g._frame = () => {}; window.__rh.hooks = { input: () => window.INP || (g.sling ? { ...rest(), way: { x: 0, y: 0 } } : rest()) }; window.D = g.derby;
    window.step = (s, f) => { for (let i = 0; i < s * 60; i++) { g.tick(1 / 60); if (f) f(); } }; step(4.2); for (const c of D.cars) if (c.drv) { c.drv.input = rest; c.drv.trigger = () => ""; }
  });
  return p;
};
try {
  {      // Kestrel
    const p = await open("kestrel");
    const k = await p.evaluate(() => {
      const g = window.__rh.game, v = g.veh, me = D.me, Y = D.yard, box = D.cars.filter(c => c !== me); box.forEach((c, i) => c.veh.place(c.veh.p[0], c.veh.p[2], 0)); const o = { arena: D.arenaId, dead: "", in: 0, out: 0, under: 0, far: 0, high: 0, nan: 0, stuck: 0 };
      const bad = () => { const [x, y, z] = v.p; if (!isFinite(x + y + z)) o.nan++; const f = g.world.height(x, z); o.high = Math.max(o.high, y - D.y0); if (y - v.cgH < f - 0.45) o.under++; if (Y) for (const s of Y.solids) if (s.on && !s.ram && Y._cut(s, x, z, x, z, -0.35) >= 0 && y - v.cgH < D.y0 + s.h - 0.6) o.in++; if (D.out(x, z) > 0.6 && !me.fell && !(Y && Y.gaps && Y.gap(x, z))) o.out++; };
      // a dash in every direction from the middle, and at each thing that stands there
      const S = D.heat.t, at = []; for (let i = 0; i < 8; i++) at.push([0, 3, i * Math.PI / 4]); if (Y) for (const s of Y.solids.filter(s => !s.ram).slice(0, 4)) { const l = Math.hypot(s.x, s.z) || 1, r = Math.hypot(s.hw, s.hl) + 4, x = s.x - s.x / l * r, z = s.z - s.z / l * r; at.push([x, z, Math.atan2(s.x - x, -(s.z - z))]); }
      if (Y && Y.gaps) { const q = Y.gaps[0], z = q[2] > 0 ? 1 : -1; at.push([(q[0] + q[1]) / 2, z * 10, z > 0 ? Math.PI : 0]); }
      for (const [x, z, a] of at) { if (me.dmg.dead) break; me.fell = false; v.place(x, z, a); v.v.fill(0); g.camYaw = a; g.sling.manual = 9; window.INP = { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false, way: { x: 0, y: 1 } }; const was = v.p.slice(); g.input.keys.add("ShiftLeft"); step(3.2, () => { g.camYaw = a; bad(); }); o.far = Math.max(o.far, Math.hypot(v.p[0] - was[0], v.p[2] - was[2])); if (me.dmg.dead || me.fell) { o.dead = me.dmg.dead || "fell"; o.how = [v.p.map(q => +q.toFixed(1)), at.findIndex(q => q[0] === x && q[1] === z && q[2] === a)]; me.dmg.reset(); D.heat.out.length = 0; D.heat.done = false; } }
      g.input.keys.clear(); window.INP = null; return o;
    });
    check(!k.nan && !k.in && !k.out && !k.under, "Kestrel runs every way and at every thing, and is never inside, outside or under it", k); check(k.far > 12, "he gets about", k.far.toFixed(0) + " m"); if (ONLY === "yard") check(k.high > 3, "and climbs the containers", k.high.toFixed(1) + " m");
    if (/lake|volcano|quarry/.test(ONLY)) {
      const d = await p.evaluate(async () => { const Y = D.yard, me = D.me, v = me.veh, A = await import(new URL("js/derby-arenas.js", document.baseURI)); let at = [A.POOL.a * 0, A.POOL.z]; if (Y.id === "lake") { const H = A.HOLES[0]; at = [H[0], H[1]]; D.heat.t = A.THAW.first + 3; } if (Y.id === "volcano") { D.heat.t = 150; at = [0, 21]; } step(0.1); v.place(at[0], at[1], 0); v.v.fill(0); const t = D.heat.t; let low = 0; step(12, () => { low = Math.min(low, v.p[1] - v.cgH - D.y0); }); return { dead: me.dmg.dead, low: +low.toFixed(1), t: +(D.heat.t - t).toFixed(1), y: +(v.p[1] - D.y0).toFixed(1) }; });
      check(/ice|Melted|Drowned|dead/i.test(d.dead), "and the place is as deadly to somebody on foot", d);
    }
    if (/roof|carrier/.test(ONLY)) check(/edge|fell/i.test(k.dead), "he can run off the edge", k.dead); if (shots) { await p.evaluate(() => { const g = window.__rh.game; g.veh.place(4, 6, 0); step(0.4); g.camYaw = 0; g._camera(1, true); g.render(); }); await p.screenshot({ path: shots + "/kestrel-" + ONLY + ".jpg", type: "jpeg", quality: 88 }); }
    await p.context().close();
  }
  {      // bumpers, and the last knockout
    const p = await open("toyota-older");
    const r = await p.evaluate(() => {
      const g = window.__rh.game, Y = D.yard, H = D.heat, [me, a, c] = D.cars, o = {}, spots = []; for (let x = -30; x <= 30; x += 3) for (let z = -18; z <= 18; z += 3) if (D.out(x, z) < -5 && D.out(x - 8, z) < -4 && (!Y || Y.free(x, z) && Y.free(x - 8, z) && !Y.round(x - 8, z, x, z, 1.2, D))) spots.push([x, z]);
      // the spot nearest to something solid, or to the wall: where a camera has least room
      const tight = ([x, z]) => Math.max(D.out(x, z), ...(Y ? Y.solids.filter(s => s.on && !s.ram).map(s => s.h > 1.5 ? -Math.hypot(s.x - x, s.z - z) + Math.hypot(s.hw, s.hl) : -99) : [-99])); spots.sort((p, q) => tight(q) - tight(p)); const [x, z] = spots[0]; o.at = [x, z, +tight(spots[0]).toFixed(1)];
      const meet = (p, q, sp) => { q.veh.place(x, z, -Math.PI / 2); p.veh.place(x - 7.5, z, Math.PI / 2); p.veh.v[0] = sp; step(0.7); };
      a.veh.place(x, z, -Math.PI / 2); me.veh.place(x - 5, z, Math.PI / 2); H.hooks.hook(me, a, [0, 0, -me.veh.L / 2], [0, 0, -a.veh.L / 2], 3, "bumperF", "bumperF"); o.hook = !!H.hooks.of(me); window.INP = { drive: -1, brake: 0, steer: 0, reverse: true, handbrake: false }; let n = 0; while (H.hooks.of(me) && n++ < 480) g.tick(1 / 60); window.INP = null; o.loose = !H.hooks.of(me); o.took = n / 60;
      me.dmg.reset(); a.dmg.reset(); const far = spots[spots.length - 1]; c.veh.place(far[0], far[1], 0); c.dmg.kill("Engine dead"); me.veh.place(x - 7.5, z, Math.PI / 2); a.veh.place(x, z, -Math.PI / 2); step(5); for (let i = 0; i < 14 && !a.dmg.dead; i++) { me.dmg.reset(); meet(me, a, 14); } o.dead = a.dmg.dead; n = 0; while (!g.replay.on && n++ < 200) g.tick(1 / 60); o.on = g.replay.on; if (!o.on) return o;
      const R = g.replay, C = g.camera.position; o.inside = o.below = o.outside = 0; let tip = 0; while (R.on && tip++ < 900) { R.tick(1 / 60); if (!R.on) break; R.camera(); const f = Y ? D.y0 + Y.add(C.x, C.z) : D.y0; if (Y && Y.within(C.x, C.z) > 0) o.inside++; if (C.y < f + 0.5) o.below++; if (D.out(C.x, C.z) > 0) o.outside++; if (tip === 60) { window.pic = true; break; } } return o;
    });
    check(r.hook && r.loose && r.took < 7, "bumpers hook and come loose", r.took); check(r.dead && r.on, "the last knockout is shown again", r);
    if (r.on) { if (shots) { await p.evaluate(() => { const g = window.__rh.game, R = g.replay; while (R.at < R.hit.t + 0.05) R.tick(1 / 60); R.show(); g.render(); R.back(); }); await p.screenshot({ path: shots + "/replay-" + ONLY + ".jpg", type: "jpeg", quality: 88 }); } const e = await p.evaluate(o => { const g = window.__rh.game, Y = D.yard, R = g.replay, C = g.camera.position; let n = 0; while (R.on && n++ < 900) { R.tick(1 / 60); if (!R.on) break; R.camera(); const f = Y ? D.y0 + Y.add(C.x, C.z) : D.y0; if (Y && Y.within(C.x, C.z) > 0) o.inside++; if (C.y < f + 0.5) o.below++; if (D.out(C.x, C.z) > 0) o.outside++; } step(0.6); return { ...o, over: !R.on, carded: D.carded }; }, r); check(!e.inside && !e.below && !e.outside, "its camera keeps inside the walls and out of what stands there", e); check(e.over && e.carded === "full", "and then the results"); }
    await p.context().close();
  }
} catch (e) { check(false, e.stack); }
await b.close(); web.close(); process.exit(bad ? 1 : 0);
