// node tests/garage-stops.mjs : the row of keys over the garage's list (Stats, Tires, Suspension, Engine, Gear). For each of the rigs,
// picked one after another in the same garage: a key for every part the list has, none for a part it has not (a tank has no tires to
// swap, an animal no engine), and every key goes somewhere. And no car words on the
// page of an animal, a rider or a hero. Ends "Garage stops check passed."
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
import { RIGS } from "../js/rigs.js";
import { alive } from "../js/character.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve(), errs = [];
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await (await b.newContext({ viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true })).newPage(); p.on("pageerror", e => errs.push(e.message));
await p.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { look: 2, quality: "low" } }))); await p.goto(s.url + "?hook=1"); await p.waitForFunction(() => window.__rh && window.__rh.state === "menu"); await p.evaluate(() => { if (window.RH_OPENING) RH_OPENING.end(); });
const kinds = {};
for (const r of RIGS) {
  const q = await p.evaluate(async id => { const A = window.__rh, rest = ms => new Promise(f => setTimeout(f, ms)); A.save.rig = id; A.garage(); await rest(20); const open = [...document.querySelectorAll("#menu button")].find(k => /^mods$/i.test(k.textContent.trim())); if (open) open.click(); await rest(20);
    const keys = [...document.querySelectorAll(".bay-key")], seen = keys.filter(k => k.getClientRects().length), parts = new Set([...document.querySelectorAll(".shop-sheet [data-bay]")].map(e => ({ axle: "lift", susp: "lift" })[e.dataset.bay] || e.dataset.bay)); for (const k of seen) { k.click(); if (k.getAttribute("aria-current") !== "true") return { bad: k.textContent + " does not light up, but " + keys.filter(q => q.getAttribute("aria-current") === "true").map(q => q.textContent) + "; on the page: " + k.isConnected }; }
    return { says: document.querySelector(".shop-sheet").innerText + " " + keys.filter(k => k.getClientRects().length).map(k => k.textContent).join(" "), seen: seen.map(k => k.dataset.bay), want: keys.map(k => k.dataset.bay).filter(k => parts.has(k)) }; }, r.id);
  if (alive(r)) assert.deepEqual(q.says.match(/factory|stock|engine|suspension|\btires?\b|locker|4 ?low/gi), null, r.id + " is spoken to as a car");
  assert(!q.bad, r.id + ": " + q.bad); assert.deepEqual(q.seen, q.want, r.id); (kinds[q.seen.join(" ")] = kinds[q.seen.join(" ")] || []).push(r.id);
}
for (const k in kinds) console.log("  " + k + ": " + kinds[k].length + (kinds[k].length < 14 ? " (" + kinds[k].join(", ") + ")" : "")); assert.deepEqual([...new Set(errs)], []); await b.close(); s.close(); console.log("Garage stops check passed."); process.exit(0);
