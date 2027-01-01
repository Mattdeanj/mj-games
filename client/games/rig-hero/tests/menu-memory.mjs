// What going round the main menus holds in memory, with the music on: a phone closes a page that holds too much, which looks like the
// game jumping back to its start (the owner, 2027-01-01: "I was just in the menu going between the different tabs listening to
// different theme music, and it crashed on me twice").
//   node client/games/rig-hero/tests/menu-memory.mjs [quality]      ("Menu memory check passed.")      ROUNDS=2
import { METER } from "./meter.mjs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const quality = process.argv[2] || "medium", ROUNDS = +(process.env.ROUNDS || 2), MB = n => Math.round(n / 1048576), nap = ms => new Promise(r => setTimeout(r, ms));
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await p.addInitScript(METER); await p.addInitScript(q => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: q, look: 2, sound: true, music: "on" } })); }, quality);
const cdp = await ctx.newCDPSession(p), rows = [];
const look = async at => {
  const peak = await p.evaluate(() => { const M = window.__mem, t = M.peak; M.peak = 0; return t; }); await cdp.send("HeapProfiler.collectGarbage"); await nap(200); await cdp.send("HeapProfiler.collectGarbage"); const h = await cdp.send("Runtime.getHeapUsage");
  const m = await p.evaluate(() => { const M = window.__mem; return { g: M.buf + M.tex + M.rb, s: M.screens(), views: M.views(), held: M.held(), made: M.made, snd: M.sounds(), tune: window.__rh.music.now && window.__rh.music.now.file, canvases: document.querySelectorAll("canvas").length }; });
  const r = { at, graphics: MB(m.g), screens: MB(m.s), "most graphics": MB(peak), sound: MB(m.snd), objects: MB(h.usedSize), arrays: MB(h.backingStorageSize || 0), pictures: m.views, held: m.held, made: m.made, tune: m.tune }; r.total = r.graphics + r.screens + r.sound + r.objects + r.arrays; rows.push(r); console.log(JSON.stringify(r)); return r;
};
await p.goto(s.url + "?hook=1"); await p.waitForFunction(() => window.__rh && window.__rh.state, null, { timeout: 90000 }); await p.touchscreen.tap(200, 20);
const there = place => p.waitForFunction(q => { const a = window.__rh, v = q === "crawl" ? a.campView : a.eventView; return a.place === q && v && v.settled() && a.kept.shop && a.kept.shop.made && a.music.now && a.music.now.place === q; }, place, { timeout: 240000, polling: 300 });
const go = place => p.evaluate(q => { const a = window.__rh; if (a._in) a._in(q); else a.place = q; a.home(); }, place);
if (quality !== "low") await there("crawl"); await nap(3000); await look("crawl, first");
const ends = []; for (let i = 1; i <= ROUNDS; i++) { for (const q of ["race", "derby", "heist", "crawl"]) { await go(q); if (quality !== "low") await there(q).catch(e => errs.push(q + " never came")); await nap(800); await look(q + " " + i); } ends.push(rows[rows.length - 1]); }
// quick as a thumb: eight taps, none waited for
for (let i = 0; i < 2; i++) for (const q of ["race", "derby", "heist", "crawl"]) { await go(q); await nap(450); } if (quality !== "low") await there("crawl").catch(() => errs.push("crawl never came")); await nap(2500); const fast = await look("after eight quick taps");
console.table(rows); await b.close(); s.close();
const bad = []; if (errs.length) bad.push("errors: " + errs.slice(0, 3).join(" | "));
const A = ends[0], Z = fast; for (const r of [A, Z]) r["graphics and screens"] = r.graphics + r.screens;      // (a picture being warmed up out of sight has its screen for a moment, and less on it)
for (const k of ["graphics and screens", "sound", "objects", "arrays"]) { const was = k === "graphics" ? Math.max(...rows.filter(r => r !== Z).map(r => r[k])) : A[k]; if (Z[k] - was > 15) bad.push(k + " grew from " + was + " to " + Z[k] + " MB"); }      // (graphics go up and down with whose garage stands ready)
if (Z.made > A.made) bad.push("new drawing surfaces were made, " + Z.made + " after " + A.made + ": the menus must use js/easel.js again and again");
 if (Z.pictures > 3) bad.push(Z.pictures + " 3D pictures open at once");
if (bad.length) { console.error(bad.join("; ")); process.exit(1); } console.log("Menu memory check passed.");
