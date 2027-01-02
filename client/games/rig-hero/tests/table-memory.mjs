// What flipping through the cities on the heist's planning table holds in memory (the owner, 2027-01-01: "I had the app crash again while
// flipping through different cities in the heist menu"). Each city is a whole town; only the one on the table may be held.
//   node client/games/rig-hero/tests/table-memory.mjs [quality]      ("Table memory check passed.")      ROUNDS=2
import { METER } from "./meter.mjs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const quality = process.argv[2] || "medium", ROUNDS = +(process.env.ROUNDS || 2), MB = n => Math.round(n / 1048576), nap = ms => new Promise(r => setTimeout(r, ms));
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await p.addInitScript(METER); await p.addInitScript(q => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", settings: { quality: q, look: 2, sound: false } })), quality);
// canvases a picture was painted on count too: their pixels are in the page, whoever still holds them
await p.addInitScript(() => { const all = window.__sheets = [], make = document.createElement.bind(document); document.createElement = (t, ...a) => { const e = make(t, ...a); if (/^canvas$/i.test(t)) all.push(new WeakRef(e)); return e; }; window.__sheetMB = () => { let n = 0; for (const r of all) { const c = r.deref(); if (c) n += c.width * c.height * 4; } return n; }; });
const cdp = await ctx.newCDPSession(p), rows = [];
const look = async at => {
  const peak = await p.evaluate(() => { const M = window.__mem, t = M.peak; M.peak = 0; return t; }); for (let i = 0; i < 2; i++) { await cdp.send("HeapProfiler.collectGarbage"); await nap(150); } const h = await cdp.send("Runtime.getHeapUsage");
  const m = await p.evaluate(() => { const M = window.__mem; return { g: M.buf + M.tex + M.rb, c: window.__sheetMB() }; }), r = { at, graphics: MB(m.g), "most graphics": MB(peak), painted: MB(m.c), objects: MB(h.usedSize), arrays: MB(h.backingStorageSize || 0) }; r.total = r.graphics + r.painted + r.objects + r.arrays; rows.push(r); return r;
};
await p.goto(s.url + "?hook=1"); await p.waitForFunction(() => window.__rh && window.__rh.state, null, { timeout: 90000 }); await p.touchscreen.tap(200, 4); await nap(500);
await p.evaluate(async () => { const a = window.__rh; a._in("heist"); a.mode = "chase"; (await import("./js/heist-table.js")).openTable(a, "town"); });
const ready = id => p.waitForFunction(id => { const v = window.__rh.tableView; return v && v.town === id && v.seen && !v.canvas.classList.contains("dark"); }, id, { timeout: 60000, polling: 100 });
const first = await p.evaluate(() => window.__rh.save.heist.city), ids = await p.evaluate(() => [...document.querySelectorAll('[aria-label="City"] button')].map(b => b.dataset.v)); await ready(first); await look("opened, " + first);
const ends = []; for (let i = 1; i <= ROUNDS; i++) { for (const id of [...ids.filter(x => x !== first), first]) { await p.evaluate(id => document.querySelector('[aria-label="City"] [data-v="' + id + '"]').click(), id); await ready(id).catch(() => errs.push(id + " never came")); await nap(250); await look(id + " " + i); } ends.push(rows[rows.length - 1]); }
// as fast as a thumb goes: none waited for
for (let i = 0; i < 2; i++) for (const id of ids) { await p.evaluate(id => document.querySelector('[aria-label="City"] [data-v="' + id + '"]').click(), id); await nap(120); } await p.evaluate(id => document.querySelector('[aria-label="City"] [data-v="' + id + '"]').click(), first); await ready(first); await nap(400); ends.push(await look("after quick taps"));
console.table(rows); await b.close(); s.close();
const bad = errs.length ? ["errors: " + errs.slice(0, 3).join(" | ")] : []; for (const r of ends) if (r.total - rows[0].total > 25) bad.push(r.at + ": " + r.total + " MB, and " + rows[0].total + " when the table was opened on the same city");
if (bad.length) { console.error(bad.join("; ")); process.exit(1); } console.log("Table memory check passed.");
