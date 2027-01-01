// What the biggest demolition derby holds in memory, from the home screen into the pit. A phone closes and reopens a page that
// asks for too much at once, which looks like the game jumping back to its start screen.
//   node client/games/rig-hero/tests/memory.mjs [quality]      ("Memory check passed.")      RIGS=a,b,c names the rivals, ROUNDS=2 goes again, MENU=0 goes straight in
// Counted here, not read from the browser: every buffer, picture and drawing surface handed to the graphics chip, on every canvas,
// and what the page's own arrays hold. Sizes are what was asked for; a real chip rounds up.
import { METER } from "./meter.mjs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const quality = process.argv[2] || "medium", RIGS = (process.env.RIGS || "tumbler,aston-db5,m1-abrams,ibex-walker,apache").split(","), ROUNDS = +(process.env.ROUNDS || 2), ME = process.env.ME || "jeep-wrangler-jl";
const RACE = process.env.RACE || "", GRID = +(process.env.GRID || 7);      // RACE=t17 GRID=7: a race with that many rivals on that trail instead of the pit
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await p.addInitScript(METER); await p.addInitScript(([q, me, rigs]) => {
  localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: me, settings: { quality: q, look: 2, sound: false }, derby: { n: rigs.length, level: "medium", weapons: true, who: "pick", cars: rigs.map(rig => ({ rig, gear: ["stock"], fit: {} })) } }));
}, [quality, ME, RIGS]);
const cdp = await ctx.newCDPSession(p), MB = n => Math.round(n / 1048576), rows = [];
const look = async (name, gc = true) => { if (gc) await cdp.send("HeapProfiler.collectGarbage"); const h = await cdp.send("Runtime.getHeapUsage"), m = await p.evaluate(() => { const M = window.__mem, r = { buf: M.buf, tex: M.tex, rb: M.rb, peak: M.peak }; M.peak = M.buf + M.tex + M.rb; return r; }); const r = { at: name, "graphics MB": MB(m.buf + m.tex + m.rb), shapes: MB(m.buf), pictures: MB(m.tex), surfaces: MB(m.rb), "most since": MB(m.peak), "objects MB": MB(h.usedSize), "arrays MB": MB(h.backingStorageSize || 0) }; r.total = r["graphics MB"] + r["objects MB"] + r["arrays MB"]; rows.push(r); console.log(JSON.stringify(r)); return r; };
await p.goto(s.url + "?hook=1"); await p.waitForFunction(() => window.__rh && window.__rh.state, null, { timeout: 90000 });
if (process.env.MENU !== "0") { await p.waitForTimeout(+(process.env.WAIT || 25000)); await look("home, garage made ready"); }
const enter = async n => { let top = 0, on = true; const watch = (async () => { while (on) { const h = await cdp.send("Runtime.getHeapUsage").catch(() => null); if (h) top = Math.max(top, h.usedSize + (h.backingStorageSize || 0)); await new Promise(r => setTimeout(r, 60)); } })();
  await p.evaluate(([race, n]) => { const a = window.__rh; if (a.game) a.quit(); if (race) { a.raceScreen(); a.save.race.n = n; a.mode = "race"; return void a.drive(race); } a.derbyScreen(); a.mode = "derby"; a.drive("k4"); }, [RACE, GRID]); await p.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 240000 }); on = false; await watch; const raw = await look("pit " + n + ", before tidying", false); raw.loading = MB(top); console.log("most the page held while loading, MB: " + MB(top)); await p.waitForTimeout(8000); await p.evaluate(() => { window.__rh.game.running = false; }); return look("pit " + n); };
for (let i = 1; i <= ROUNDS; i++) await enter(i);
const list = async () => { if (process.env.LIST) console.log(await p.evaluate(() => { const by = {}; for (const o of window.__mem.live) for (const v of o.t.values()) { const e = by[v.note] || (by[v.note] = { k: 0, n: 0 }); e.k++; e.n += v.n; } for (const o of window.__mem.live) for (const v of o.r.values()) { const e = by["rb " + v.note] || (by["rb " + v.note] = { k: 0, n: 0 }); e.k++; e.n += v.n; } return Object.entries(by).sort((a, c) => c[1].n - a[1].n).slice(0, 24).map(([k, e]) => k + " x" + e.k + ": " + (e.n / 1048576).toFixed(1)).join("\n"); })); };
await list(); await p.evaluate(() => window.__rh.quit()); await p.waitForTimeout(1500); const base = await look("back out"); await list();
// Every kind of place gives back what it took: the leftovers after a drive do not grow with the drives.
const TRAILS = (process.env.TRAILS ?? "k4,t34,k20,p1,k1,k4,t34,k20").split(",").filter(Boolean); let was = base; const grew = [];
for (const id of TRAILS) { await p.evaluate(id => { const a = window.__rh; a.mode = ""; a.drive(id); }, id); await p.waitForFunction(() => window.__rh.game && window.__rh.game.running, null, { timeout: 240000 }); await p.waitForTimeout(4000); await p.evaluate(() => { window.__rh.game.running = false; }); await look(id); await p.evaluate(() => { const a = window.__rh; a.game.dispose(); a.game = null; a.renderer.clear(); a.state = "menu"; }); await p.waitForTimeout(500); const now = await look("after " + id); await list(); grew.push([id, now["graphics MB"] - was["graphics MB"], now["arrays MB"] - was["arrays MB"]]); was = now; }
console.table(rows); console.log("left behind by each drive, MB (graphics, arrays):", JSON.stringify(grew), errs.slice(0, 5)); await b.close(); s.close();
// before 2026-12-28 every drive left 137 MB of graphics memory behind, and the second pit in a row held 417
// High keeps some pictures from the first visit to a place on purpose, so there only a place driven a second time is judged.
// Among them are the two painted leaf sheets of js/trees-high.js, 2048 px and 21 MB each: with the second one (jungle and rally pines) the pit leaves 194 MB, so High may keep 205.
const pits = rows.filter(r => /^pit \d+$/.test(r.at)), bad = []; if (errs.length) bad.push("errors on the page"); if (grew.some((g, i) => (quality !== "high" || grew.slice(0, i).some(q => q[0] === g[0])) && (g[1] > 6 || g[2] > 8))) bad.push("a drive did not give its memory back");
if (quality !== "high" && pits.some(r => r["graphics MB"] > 260)) bad.push("the pit holds more than 260 MB of graphics memory"); if (base["graphics MB"] > (quality === "high" ? 205 : 60)) bad.push("leaving the pit left " + base["graphics MB"] + " MB behind");
if (bad.length) { console.error(bad.join("; ")); process.exit(1); } console.log("Memory check passed.");
