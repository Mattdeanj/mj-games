// node tests/indexes.mjs            PART=scores or screens for one half, SHOT=dir for pictures, LIST=1 prints every rig's three scores
// The Race Index and the Battle Index (js/indexes.js). Every rig has both; the Race Index agrees with the lap times of the computer's best driver
// and the Battle Index with who wins at demolition; gear moves them the way it should; each menu's garage, and the race and derby
// screens, show that menu's own. Prints "Indexes check passed."
import assert from "node:assert/strict";
import fs from "node:fs";
import { RIGS, RIG, fitIds } from "../js/rigs.js";
import { INDEX } from "../js/indexes.js";
import { bestFirst } from "../js/rig-ranks.js";

// Measured 2027-01-01, rigs as they come. LAP: seconds for the first 5 km of the Nordschleife, driven by Racer at Hard (js/race-core.js). WINS: strength
// (Bradley-Terry, log) out of 358 heats of six rigs drawn by lot, at Hard with weapons on (tests/derby-sim.mjs). Measure again after a change to
// how rigs drive or what hurts them.
const LAP = { "red-bull-rb1": 138, "corvette-zr1x": 156, "porsche-gt3-rs": 160, "tesla-roadster": 165, "cherry-bomb": 165, "lancia-delta-s4": 168, "audi-quattro-s1": 171, "toyota-supra-mk4": 172, "chevy-c10": 181, tumbler: 187, delorean: 195, "defender-new": 200, "ford-ranger-raptor": 200, "ford-f150-raptor-r": 201, "mercedes-g-class": 203, "ford-bronco": 203, "aston-db5": 203, cybertruck: 203, "lexus-gx": 205, "rivian-r1t": 205, "gmc-hummer-ev": 206, "jeep-wrangler-jl": 206, "toyota-trd-pro": 208, "ineos-grenadier": 214, "grave-digger": 215, "toyota-older": 217, "chevy-k5": 220, "suzuki-jimny": 222, "defender-classic": 225, coppersmith: 225, hitch: 227, "dune-buggy": 228, "toyota-fj40": 228, humvee: 239, "willys-mb": 243, unimog: 271, utahraptor: 355, "m1-abrams": 376, "ibex-walker": 439, "t-rex": 473, bulldozer: 507, excavator: 534, hippo: 685 };
const WINS = { "ibex-walker": 4.89, excavator: 4.72, bulldozer: 4.2, "m1-abrams": 4.1, "t-rex": 4.06, hippo: 2.87, coppersmith: 2.33, tumbler: 1.97, apache: 1.73, "aston-db5": 0.55, crocodile: 0.28, utahraptor: 0.27, unimog: 0.24, "grave-digger": 0.15, cybertruck: 0.13, humvee: 0.01, "gmc-hummer-ev": -0.02, hitch: -0.41, "mercedes-g-class": -0.9, "jeep-wrangler-jl": -1.08, "defender-classic": -1.14, "rivian-r1t": -1.49, "defender-new": -1.78, "ineos-grenadier": -1.84, "lexus-gx": -1.85, "toyota-trd-pro": -1.87, "cherry-bomb": -1.91, "toyota-fj40": -1.94, "ford-f150-raptor-r": -2.01, "tesla-roadster": -2.04, "chevy-c10": -2.09, "chevy-k5": -2.1, "corvette-zr1x": -2.14, "ford-bronco": -2.15, "willys-mb": -2.24, "ford-ranger-raptor": -2.25, "porsche-gt3-rs": -2.28, "toyota-supra-mk4": -2.34, "suzuki-jimny": -2.34, "toyota-older": -2.35, delorean: -2.61, "dune-buggy": -2.84, "audi-quattro-s1": -2.85, "lancia-delta-s4": -3.22, "red-bull-rb1": -3.66 };
const rank = a => a.map(x => a.filter(y => y < x).length + a.filter(y => y === x).length / 2), agree = (a, b) => { const p = rank(a), q = rank(b), m = p.reduce((s, x) => s + x, 0) / p.length, dot = (u, v) => u.reduce((s, x, i) => s + (x - m) * (v[i] - m), 0); return dot(p, q) / Math.sqrt(dot(p, p) * dot(q, q)); };
const score = (kind, id, gear = []) => INDEX[kind].stats(RIG[id], gear).score;

async function scores() {
  const live = RIGS.filter(r => !r.off);
  for (const r of live) for (const k of ["race", "derby"]) { const s = INDEX[k].stats(r, []); assert.ok(Number.isInteger(s.score) && s.score > 0 && s.score <= 1150, r.name + ", " + INDEX[k].name + ": " + s.score); for (const q of INDEX[k].rows) assert.ok(s[q[0]] === undefined || Number.isFinite(s[q[0]]), r.name + " " + q[0] + " " + s[q[0]]); }
  if (process.env.LIST) for (const r of live.sort((a, b) => score("race", b.id) - score("race", a.id))) console.log(r.name.padEnd(30), ["crawl", "race", "derby"].map(k => String(score(k, r.id)).padStart(5)).join(""));
  const L = Object.keys(LAP).filter(id => RIG[id]), W = Object.keys(WINS).filter(id => RIG[id]), a = agree(L.map(id => score("race", id)), L.map(id => -LAP[id])), b = agree(W.map(id => score("derby", id)), W.map(id => WINS[id]));
  console.log("Race Index against lap times: " + a.toFixed(3) + " · Battle Index against wins: " + b.toFixed(3) + " (1 is the same order)"); assert.ok(a > 0.95, "race " + a); assert.ok(b > 0.93, "battle " + b);
  // gear: [index, rig, its gear, 1 better or -1 worse]
  for (const [k, id, gear, way] of [["race", "jeep-wrangler-jl", ["tread-slick"], 1], ["race", "jeep-wrangler-jl", ["tread-sand"], -1], ["race", "jeep-wrangler-jl", ["afterburner"], 1], ["race", "toyota-older", ["nitrous"], 1], ["derby", "jeep-wrangler-jl", ["roll-cage", "skid-plates"], 1], ["derby", "ford-bronco", ["beadlock-wheels"], 1]]) { const d = score(k, id, gear) - score(k, id); console.log("  " + INDEX[k].name + ", " + RIG[id].name + " with " + gear.join(" and ") + ": " + (d > 0 ? "+" : "") + d); assert.ok(d * way > 0, k + " " + id + " " + gear + " " + d); }
  // the order the garage's tabs stand in, written down ahead (js/rig-ranks.js), is still the order of the scores; a few points either way is let go
  for (const k of ["race", "derby", "crawl"]) { const l = bestFirst(live, k).map(r => [r.name, INDEX[k].stats(r, fitIds(r).concat("stock")).score]); for (let i = 1; i < l.length; i++) assert.ok(l[i][1] <= l[i - 1][1] + 10, INDEX[k].name + ": " + l[i].join(" ") + " stands after " + l[i - 1].join(" ") + ". Run node tools/rig-hero/rank.mjs"); }
  // worked out ahead, a piece at a time, it comes to the same, and stops when told to
  const g = ["tire-35"]; let n = 0; assert.equal(await INDEX.race.ahead(RIG["ford-bronco"], g, async () => false), false); assert.equal(await INDEX.race.ahead(RIG["ford-bronco"], g, async () => { n++; return true; }), true); assert.ok(n > 2, "in pieces: " + n);
  assert.equal(await INDEX.crawl.ahead(RIG["ford-bronco"], [], async () => true), true); assert.ok(INDEX.crawl.stats(RIG["ford-bronco"], []).score > 300);
}

async function screens() {
  const { serve } = await import("./serve.mjs"), pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    for (const [w, h] of [[393, 660], [852, 393]]) {
      const page = await (await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOT ? 2 : 1, reducedMotion: "reduce" })).newPage(), errs = [], shot = n => SHOT && page.screenshot({ path: SHOT + "/" + w + "-" + n + ".png" }); page.on("pageerror", e => errs.push(e.stack)); page.setDefaultTimeout(60000);
      await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, last: "t34", settings: { quality: "low", sound: false } })));
      await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.state === "menu");
      for (const k of ["crawl", "race", "derby"]) {
        await page.evaluate(k => { __rh.goTo(k); k === "crawl" ? __rh.garage() : __rh._myRig(k, () => __rh.home()); }, k); const X = INDEX[k];
        for (const t of ["offroad", "heavy", "hero", "street"]) assert.deepEqual(await page.evaluate(t => { document.querySelector('.lot-tab[data-show="' + t + '"]').click(); return [...document.querySelectorAll(".rig-grid .card-pick")].filter(c => !c.hidden).map(c => c.dataset.id); }, t), bestFirst(RIGS.filter(r => r.tab === t), k).map(r => r.id), k + ", " + t + ": best first");
        if (SHOT) { for (const t of ["offroad", "heavy"]) { await page.evaluate(t => document.querySelector('.lot-tab[data-show="' + t + '"]').click(), t); await page.evaluate(() => { document.querySelector(".rig-grid").scrollLeft = 0; }); await page.waitForTimeout(400); await shot(k + "-tab-" + t); } } await page.evaluate(() => document.querySelector('.lot-tab[data-show="offroad"]').click());
        for (const id of ["ford-bronco", "m1-abrams", "t-rex", "kestrel", "meridian", "coppersmith", "apache"].filter(id => RIG[id])) {
          const r = await page.evaluate(id => { document.querySelector('.rig-grid .card-pick[data-id="' + id + '"]').click(); const f = [...document.querySelectorAll(".lot-figs div")].pop(); return { fig: [f.children[1].textContent, +f.children[0].textContent], name: document.querySelector(".ci-lab").textContent, big: +document.querySelector(".ci b").textContent, rows: [...document.querySelectorAll(".rig-detail .stat > span")].map(e => e.textContent), text: document.querySelector(".rig-detail").textContent }; }, id);
          assert.equal(r.name, X.name); assert.deepEqual(r.fig, [X.name, r.big], k + " " + id); assert.ok(r.big > 0); assert.ok(!/NaN|undefined/.test(r.text), r.text); if (k !== "crawl") assert.ok(r.rows.length >= 3 && r.rows.every(t => X.rows.some(q => q[1] === t)) && !/Articulation/.test(r.text), k + " " + id + " " + r.rows);
        }
        await page.evaluate(() => document.querySelector('.rig-grid .card-pick[data-id="ford-bronco"]').click()); await shot(k + "-lot");
        await page.evaluate(() => { __rh.garagePlace("shop"); document.querySelector(".ci").scrollIntoView({ block: "start" }); }); await page.waitForTimeout(300);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".rig-detail .stat > *, .ci > *, .lot-figs *")].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map(e => e.textContent)), [], k + ": words cut off"); await shot(k + "-shop");
      }
      for (const [k, go] of [["race", "raceScreen"], ["derby", "derbyScreen"]]) {
        await page.evaluate(([k, go]) => { __rh.goTo(k); if (k === "derby") { __rh._derbySave().who = "pick"; } __rh[go](); }, [k, go]); await page.waitForFunction(() => { const L = [...document.querySelectorAll(".rig-index b")]; return L.length > 1 && L.every(b => +b.textContent > 0); });
        assert.ok((await page.locator(".rig-index").first().textContent()).startsWith(INDEX[k].name + " ")); await page.evaluate(() => document.querySelector(".rig-index").scrollIntoView({ block: "center" })); await shot(k + "-screen");
      }
      // crossing a finish line: racing's maps are kept by Race Index, the trails by Crawl Index, and neither in the other's place
      const end = await page.evaluate(() => { const done = (trail, ci) => { __rh.finished({ trail, rig: "ford-bronco", ci, time: 100, resets: 0, length: 3000, obstacles: 0, conquered: 0, splits: [] }); const t = document.querySelector("#sheet").textContent; __rh.closeSheet(); return t; }; const a = done("k5", 452), b = done("t34", 471), L = id => { const l = __rh._log(id); return [l.flex && l.flex.ci, l.flexR && l.flexR.ci]; }; return { a, b, k5: L("k5"), t34: L("t34") }; });
      assert.match(end.a, /Race Index 452/); assert.match(end.b, /Crawl Index 471/); assert.equal(end.k5[1], 452); assert.equal(end.t34[0], 471); assert.ok(!end.k5[0] && !end.t34[1]);
      assert.deepEqual(errs, []); console.log(w + "x" + h + " ok"); await page.context().close();
    }
  } finally { await browser.close(); s.close(); }
}
const PART = process.env.PART; if (PART !== "screens") await scores(); if (PART !== "scores") await screens(); console.log("Indexes check passed.");
