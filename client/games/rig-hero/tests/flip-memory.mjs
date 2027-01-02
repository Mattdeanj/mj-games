// What flipping through the other menus that show one thing after another holds in memory: the trail map's lands, the pit wall's tracks
// and the fight posters' arenas. Each is opened, everything in it brought up twice, and the second time round may not hold more than the first.
//   node client/games/rig-hero/tests/flip-memory.mjs [quality]      ("Flip memory check passed.")      MENU=trails|pit|bill for one
import { METER } from "./meter.mjs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const quality = process.argv[2] || "medium", MB = n => Math.round(n / 1048576), nap = ms => new Promise(r => setTimeout(r, ms)), rows = [], bad = [];
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const menu of process.env.MENU ? [process.env.MENU] : ["trails", "pit", "bill"]) {
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" }), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.addInitScript(METER); await p.addInitScript(q => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: q, look: 2, sound: false } })), quality);
  await p.addInitScript(() => { const all = [], make = document.createElement.bind(document); document.createElement = (t, ...a) => { const e = make(t, ...a); if (/^canvas$/i.test(t)) all.push(new WeakRef(e)); return e; }; window.__sheetMB = () => { let n = 0; for (const r of all) { const c = r.deref(); if (c) n += c.width * c.height * 4; } return n; }; });
  const cdp = await ctx.newCDPSession(p), look = async at => {
    for (let i = 0; i < 2; i++) { await cdp.send("HeapProfiler.collectGarbage"); await nap(150); } const h = await cdp.send("Runtime.getHeapUsage"), m = await p.evaluate(() => { const M = window.__mem; return { g: M.buf + M.tex + M.rb, c: window.__sheetMB() }; });
    const r = { at: menu + ": " + at, graphics: MB(m.g), painted: MB(m.c), objects: MB(h.usedSize), arrays: MB(h.backingStorageSize || 0) }; r.total = r.graphics + r.painted + r.objects + r.arrays; rows.push(r); return r;
  };
  await p.goto(s.url + "?hook=1"); await p.waitForFunction(() => window.__rh && window.__rh.state === "menu", null, { timeout: 90000 }); await p.touchscreen.tap(200, 4);
  const ids = await p.evaluate(async menu => {
    const a = window.__rh;
    if (menu === "trails") { (await import("./js/trip.js")).openTrip(a); window.__view = () => a.tripView; }
    if (menu === "pit") { (await import("./js/pit.js")).openPit(a); window.__view = () => a.eventView && a.eventView.guest; }
    if (menu === "bill") { (await import("./js/bill.js")).openBill(a); const { ARENAS } = await import("./js/derby-picks.js"); window.__view = () => a.eventView && a.eventView.stage; return ARENAS.map(q => q.id); }
    return null;
  }, menu);
  await p.waitForFunction(() => { const v = window.__view(); return v && v.pick && (v.trails || v.maps || v.stand); }, null, { timeout: 60000, polling: 100 }); await nap(2500);
  const all = ids || await p.evaluate(() => { const v = window.__view(); return (v.trails || v.maps).map(t => t.id); }), ends = [], errors = async id => { await p.evaluate(async id => { await window.__view().pick(id, []); }, id).catch(e => errs.push(id + ": " + e.message.split("\n")[0])); await nap(120); };
  await look("opened"); for (let i = 1; i <= 3; i++) { for (const id of all) await errors(id); await nap(600); ends.push(await look(all.length + " seen, round " + i)); }
  if (ends[2].total - ends[0].total > 12) bad.push(menu + ": " + ends[2].total + " MB after three rounds, and " + ends[0].total + " after one"); if (ends[2].total - rows.find(r => r.at === menu + ": opened").total > 60) bad.push(menu + ": holds far more than when it was opened"); if (errs.length) bad.push(menu + " errors: " + errs.slice(0, 3).join(" | ")); await ctx.close();
}
console.table(rows); await b.close(); s.close();
if (bad.length) { console.error(bad.join("; ")); process.exit(1); } console.log("Flip memory check passed.");
