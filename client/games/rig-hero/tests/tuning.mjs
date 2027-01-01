// node tests/tuning.mjs : the garage's Regear and Suspension rows (js/tuning.js) and what they do to the driving model.
import { Vehicle } from "../js/physics.js";
import { RIG, RIGS, SWAPS, fitIds } from "../js/rigs.js";
import { rigStats } from "../js/stats.js";
import { DIRT, ASPHALT } from "../js/surfaces.js";
import { AXLE, SETUPS, axleChoices, axleOf, matchedAxle, gearingOf, crawlRatio, setupOf } from "../js/tuning.js";

let bad = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "ok   " : "FAIL ") + name + (detail !== "" ? "  (" + detail + ")" : "")); if (!ok) bad++; };
const world = (surf, hf = () => 0, meta = {}) => ({ boards: [], waters: [], wl: 0, meta, height: hf,
  normal(x, z, o) { const e = 0.05, dx = (hf(x + e, z) - hf(x - e, z)) / (2 * e), dz = (hf(x, z + e) - hf(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz); o[0] = -dx / l; o[1] = 1 / l; o[2] = -dz / l; return o; },
  surface: () => surf, tread: () => 1, board: () => false, waterDepth: () => 0 });
const mk = (id, gear, w) => { const v = new Vehicle(RIG[id], gear, w || world(ASPHALT, undefined, { paved: true }), {}); v.place(0, 0, 0); return v; };
const EV_SWAP = SWAPS.find(x => x.lay === "ev").id;
const J = "jeep-wrangler-jl", near = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. the table
{ const noRow = RIGS.filter(r => !r.ev && !r.tracks && !AXLE[r.id]).map(r => r.id);
  check("every rig that burns fuel has its own axle row", !noRow.length, noRow.join(", ") || Object.keys(AXLE).length + " rows");
  const wrong = Object.keys(AXLE).filter(id => { const a = AXLE[id]; return !RIG[id] || a.opts.indexOf(a.stock) < 0 || a.opts.length < 3 || a.opts.length > 6 || a.opts.some((o, i) => i && o <= a.opts[i - 1]); });
  check("each row has three to six ratios in order, the factory one among them", !wrong.length, wrong.join(", "));
  check("electric rigs have nothing to regear", RIGS.filter(r => r.ev).every(r => axleChoices(r, []) === null && crawlRatio(r, []) === 0 && gearingOf(r, ["axle-4.88", "tire-40"]).gearing === 1));
  check("an electric rig given a petrol engine gets a row, a petrol rig given motors loses it", !!axleChoices(RIG["rivian-r1t"], ["eng-hemi-392"]) && axleChoices(RIG[J], ["eng-" + EV_SWAP]) === null, EV_SWAP); }

// 2. crawl ratios against the makers' published figures (first gear x low range x axle)
check("Bronco Raptor crawl ratio is Ford's 67.8:1", near(crawlRatio(RIG["ford-bronco"], []), 67.8, 0.15), crawlRatio(RIG["ford-bronco"], []).toFixed(2));
check("Ranger Raptor crawl ratio is Ford's 61.59:1", near(crawlRatio(RIG["ford-ranger-raptor"], []), 61.59, 0.15), crawlRatio(RIG["ford-ranger-raptor"], []).toFixed(2));
check("Wrangler 392 on 4.56 gears: 58.5:1, and 47.8:1 on the 3.73s", near(crawlRatio(RIG[J], []), 58.5, 0.1) && near(crawlRatio(RIG[J], ["axle-3.73"]), 47.8, 0.1), crawlRatio(RIG[J], []).toFixed(1));
check("the Low Range Kit card (id re-gear-kit) shows in the crawl ratio", near(crawlRatio(RIG[J], ["re-gear-kit"]) / crawlRatio(RIG[J], []), 1.35, 1e-6));
check("a swapped engine's own gearbox sets the crawl ratio", near(crawlRatio(RIG[J], ["eng-cummins"]), 5.63 * 2.72 * 4.56, 0.01));

// 3. picking and matching
check("no pick, a ratio the rig cannot have, or junk: the factory ratio", axleOf(RIG[J], []) === 4.56 && axleOf(RIG[J], ["axle-6.17"]) === 4.56 && axleOf(RIG[J], ["axle-x"]) === 4.56);
check("a pick is used, from a list or a set", axleOf(RIG[J], ["axle-5.13"]) === 5.13 && axleOf(RIG[J], new Set(["axle-5.13"])) === 5.13);
check("on its own tyres the factory ratio is the match, on every rig", RIGS.every(r => !axleChoices(r, []) || matchedAxle(r, []) === AXLE[r.id].stock));
check("Wrangler: 37s match 4.88, 40s match 5.13, 31s match 4.10", matchedAxle(RIG[J], ["tire-37"]) === 4.88 && matchedAxle(RIG[J], ["tire-40"]) === 5.13 && matchedAxle(RIG[J], ["tire-31"]) === 4.1,
  [37, 40, 31].map(t => matchedAxle(RIG[J], ["tire-" + t])).join(" "));
check("monster tyres come geared: they match like 40s", matchedAxle(RIG[J], ["tire-66"]) === matchedAxle(RIG[J], ["tire-40"]));
check("the garage carries the picks with the build", fitIds(RIG[J], { axle: 5.13, susp: "crawl" }).join() === "axle-5.13,susp-crawl" && !fitIds(RIG[J], { susp: "soft" }).length && !fitIds(RIG[J], {}).length);

// 4. a build with no pick drives exactly as before
{ const v = mk(J, []); check("stock build: gearing 1, All-round setup", v.gearing === 1 && v.setup.id === "" && v.arbK === 1 && near(v.cs, v.travel * 0.46, 1e-12) && v.tq === RIG[J].tq); }

// 5. what gearing does. Flat out from rest on pavement in high range.
const sprint = (id, gear, secs = 40) => { const v = mk(id, gear); let t15 = 0, t30 = 0, top = 0; const inp = { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false };
  for (let i = 0; i < 60 * secs; i++) { v.step(1 / 60, inp); if (!t15 && v.fwdSpeed > 6.71) t15 = i / 60; if (!t30 && v.fwdSpeed > 13.41) t30 = i / 60; top = Math.max(top, v.fwdSpeed); } return { t15, t30, top, v }; };
{ const L = "toyota-older", a = sprint(L, []), b = sprint(L, ["tire-40"]), c = sprint(L, ["tire-40", "axle-5.29"]);
  check("Land Cruiser 80 on 40s and factory gears is lazy to 30 mph", b.t30 > a.t30 * 1.15, a.t30.toFixed(2) + " s stock, " + b.t30.toFixed(2) + " s on 40s");
  check("the matched 5.29s bring it back", c.t30 < b.t30 * 0.9 && c.t30 < a.t30 * 1.1, c.t30.toFixed(2) + " s");
  check("the push at the tyres follows the ratio", near(c.v.tq / b.v.tq, 5.29 / 4.10, 1e-9) && near(c.v.gearing, 5.29 / 4.10 * 32 / 40, 1e-9)); }
{ const F = "toyota-fj40", a = sprint(F, [], 30), b = sprint(F, ["axle-5.29"], 30), c = sprint(F, ["axle-3.70"], 30);
  check("deeper gears are quicker off the line, taller ones slower (FJ40)", b.t15 < a.t15 && c.t15 > a.t15, [b.t15, a.t15, c.t15].map(x => x.toFixed(2)).join(" < ")); }
{ const C = "cherry-bomb", a = sprint(C, [], 90), b = sprint(C, ["axle-5.14"], 90);
  check("deeper gears cost top speed where top gear runs out of revs (Cherry Bomb: 5.14 against 4.11)", b.top < a.top * 0.88 && b.top > a.top * 0.7, (a.top * 2.237).toFixed(0) + " mph, " + (b.top * 2.237).toFixed(0) + " mph on 5.14s"); }
{ // the revs at a steady 20 m/s in the same gear
  const revs = gear => { const v = mk(J, gear); v.box.manual = true; v.box.shiftTo(4); for (let i = 0; i < 60 * 30; i++) v.step(1 / 60, { drive: v.fwdSpeed < 20 ? 0.8 : 0.15, brake: 0, steer: 0, reverse: false, handbrake: false }); return v.box.x; };
  const a = revs([]), b = revs(["axle-5.38"]), c = revs(["tire-40"]);
  check("deeper gears turn the engine faster at the same speed, bigger tyres slower", b > a * 1.1 && c < a * 0.95, [c, a, b].map(x => (x * 100).toFixed(0) + "%").join(" < ")); }
{ const top = gear => { const v = mk(J, gear, world(DIRT)); v.setTC("4L"); let m = 0; for (let i = 0; i < 60 * 20; i++) { v.step(1 / 60, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); m = Math.max(m, v.fwdSpeed); } return m; };
  const a = top([]), b = top(["axle-5.38"]);
  check("low range tops out sooner on deeper gears", b < a * 0.9, (a * 2.237).toFixed(0) + " mph, " + (b * 2.237).toFixed(0) + " mph");
  check("pulling force in the garage follows the gears", rigStats(RIG[J], ["axle-5.38"]).pull > rigStats(RIG[J], []).pull * 1.15 && rigStats(RIG[J], ["axle-3.73"]).pull < rigStats(RIG[J], []).pull * 0.85); }

// 6. the three suspension setups
check("three setups, All-round in the middle and the default", SETUPS.length === 3 && SETUPS[1].id === "" && setupOf(RIG[J], []).id === "" && setupOf(RIG[J], ["susp-crawl"]).id === "crawl" && setupOf(RIG[J], ["susp-nope"]).id === "");
for (const id of [J, "ford-bronco", "defender-new", "suzuki-jimny"]) {
  const a = rigStats(RIG[id], ["susp-crawl"]), b = rigStats(RIG[id], []), c = rigStats(RIG[id], ["susp-fast"]);
  check(RIG[id].name + ": Crawl flexes most, Fast least (RTI)", a.rti > b.rti && b.rti > c.rti && a.rtiOn > b.rtiOn && b.rtiOn > c.rtiOn, a.rti + " > " + b.rti + " > " + c.rti);
  check(RIG[id].name + ": the setup does not move the ride height", a.gc === b.gc && c.gc === b.gc);
}
{ const lean = gear => { const v = mk(J, gear); let roll = 0; for (let i = 0; i < 60 * 14; i++) { const t = i / 60; v.step(1 / 60, { drive: v.fwdSpeed < 20 ? 1 : 0.25, brake: 0, steer: t > 6 ? 0.35 : 0, reverse: false, handbrake: false }); if (t > 7) roll = Math.max(roll, Math.abs(v.roll)); } return roll * 57.3; };
  const a = lean(["susp-crawl"]), b = lean([]), c = lean(["susp-fast"]);
  check("in a corner at 45 mph Crawl leans most and Fast least", a > b * 1.3 && c < b * 0.85, [a, b, c].map(x => x.toFixed(1) + "\u00b0").join(" > ")); }
{ // whoops: a run of 22 cm rollers 7 m apart at 34 mph
  const hf = (x, z) => z < -30 ? 0.11 * (1 - Math.cos((z + 30) * 2 * Math.PI / 7)) : 0;
  const hits = gear => { const v = mk(J, gear, world(DIRT, hf)); let n = 0; for (let i = 0; i < 60 * 25; i++) { v.step(1 / 60, { drive: v.fwdSpeed < 15 ? 1 : 0.1, brake: 0, steer: Math.max(-0.2, Math.min(0.2, v.p[0] * 0.05)), reverse: false, handbrake: false }); if (v.p[2] < -40 && v.p[2] > -240) for (const w of v.wheels) if (w.ce > v.travel) n++; } return v.upY > 0.9 ? n : -1; };
  const a = hits(["susp-crawl"]), b = hits([]), c = hits(["susp-fast"]);
  check("over whoops Crawl hits its bump stops most and Fast least", a > b && b > c && c >= 0, a + " > " + b + " > " + c); }

// 7. Stock capability is about the rig's own off-road controls: it leaves regear and suspension alone, like every mod
{ const g = ["stock", "axle-5.38", "susp-crawl"], v = mk(J, g), f = mk(J, ["axle-5.38", "susp-crawl"]), s = mk(J, ["stock"]);
  check("Stock capability keeps the ratio and the setup that were picked", axleOf(RIG[J], g) === 5.38 && setupOf(RIG[J], g).id === "crawl" && near(v.gearing, 5.38 / 4.56, 1e-9) && v.tq === f.tq && v.cs === f.cs && v.tq > s.tq && near(crawlRatio(RIG[J], g), 69.0, 0.1));
  check("and its garage numbers move with them", rigStats(RIG[J], g).rti > rigStats(RIG[J], ["stock"]).rti && rigStats(RIG[J], g).pull > rigStats(RIG[J], ["stock"]).pull);
  const mods = ["tire-40", "lift-2", "tread-mt", "eng-cummins", "tune-2", "coilovers", "portal-axels", "re-gear-kit", "roll-cage", "skid-plates", "snorkel", "limited-slip-differential"], a = mk(J, mods), b = mk(J, mods.concat("stock"));
  check("no gear card or mod is changed by Stock capability", a.tq === b.tq && a.power === b.power && a.mass === b.mass && a.r === b.r && a.clr === b.clr && a.travel === b.travel && a.low === b.low && a.cgH === b.cgH && a.tread.id === b.tread.id && a.eng.id === b.eng.id && a.lsd && b.lsd && a.cage === b.cage && a.skid === b.skid && a.snorkel === b.snorkel);
  check("a stock rig with no low range has none in its crawl ratio", near(crawlRatio(RIG["aston-db5"], ["stock"]), 2.73 * 3.77, 0.01)); }

// 8. every rig builds and stands on every setup and its deepest and tallest gears
{ const fell = []; for (const r of RIGS) { if (r.tracks && r.tracks.rotor) continue; const c = axleChoices(r, []); for (const g of [["susp-crawl"], ["susp-fast"], c ? ["axle-" + c.opts[0]] : [], c ? ["axle-" + c.opts[c.opts.length - 1], "susp-crawl"] : []]) {
    const v = mk(r.id, g, world(DIRT)); for (let i = 0; i < 240; i++) v.step(1 / 60, { drive: i > 60 ? 0.6 : 0, brake: 0, steer: 0, reverse: false, handbrake: false });
    if (!(v.upY > 0.95) || !isFinite(v.fwdSpeed) || !(v.fwdSpeed > 0.5)) fell.push(r.id + " " + g.join("+")); } }
  check("every rig sits level and drives off on each setup and gear set", !fell.length, fell.join(", ") || RIGS.length + " rigs"); }
console.log(bad ? bad + " check(s) failed" : "Tuning check passed.");
process.exit(bad ? 1 : 0);
