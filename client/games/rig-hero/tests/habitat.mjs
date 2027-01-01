// node tests/habitat.mjs [part,part] : Lost Basin, the animals' map (js/habitat.js, tools/rig-hero/habitat.mjs). Parts: ground, t-rex, utahraptor, hippo, crocodile, visit, phone.
//   ground: every place, nest and ring stands on ground (or in water) that can be reached, and nothing solid is in a run's way.
//   each animal: a simple driver (it turns for the next ring and runs, the raptor leaps at what is higher) finishes the run made for it in the goal's time; the hunters catch a runner, the swimmers a fish.
//   visit: a truck drives there, is not stalled for good by the river, catches nothing and can go anywhere from the Go to list; night, the geyser, the roar. phone: the map opens, every place is on it, a tap goes there.
import assert from "node:assert/strict"; import { loadWorld } from "./harness.mjs"; import { serve } from "./serve.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs");
const only = process.argv[2] ? process.argv[2].split(",") : null, part = n => !only || only.includes(n); let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };

if (part("ground")) {
  const w = await loadWorld("p2"), P = w.meta.play, L = P.level, deep = (x, z) => w.waterDepth(x, z, w.height(x, z));
  for (const s of P.spots) ok(s.id === "rapids" ? deep(s.x, s.z) > 1 : deep(s.x, s.z) < 0.5 && w.height(s.x, s.z) > L, `${s.name}: ${s.id === "rapids" ? "in the river" : "on dry land"}, ${(w.height(s.x, s.z) - L).toFixed(1)} m over the water`);
  const far = P.nests.filter(n => Math.abs(w.height(n[0] + 1.5, n[1]) - w.height(n[0] - 1.5, n[1])) > 1.6); ok(P.nests.length === 8 && !far.length, "eight nests, none on a slope");
  for (const r of P.runs) { const wet = r.gates.filter(q => deep(q[0], q[1]) > 0.6).length, all = r.gates.length; ok({ rapids: wet >= all - 2, sunken: wet >= all - 1, leaps: !wet, thunder: !wet, tour: true }[r.id], `${r.name}: ${all} gates, ${wet} of them in deep water`); }
  const leaps = P.runs.find(r => r.id === "leaps").gates.slice(0, 7).map(q => [q[0], w.height(q[0], q[1]), q[1]]); let wide = 0, rise = 0; for (let i = 1; i < 7; i++) { wide = Math.max(wide, Math.hypot(leaps[i][0] - leaps[i - 1][0], leaps[i][2] - leaps[i - 1][2])); rise = Math.max(rise, leaps[i][1] - leaps[i - 1][1]); } ok(wide < 13 && rise < 2.6, `the pillars: at most ${wide.toFixed(1)} m apart and ${rise.toFixed(1)} m higher, each a leap from the last`);
}

const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function open(rig, { W = 480, H = 320, quality = "low", time = "trail" } = {}) {
  const c = await b.newContext({ viewport: { width: W, height: H }, isMobile: W < 900, hasTouch: W < 900 }), p = await c.newPage(); p.on("pageerror", e => ok(false, rig + ": page error " + e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) ok(false, rig + ": " + m.text().slice(0, 200)); });
  await p.addInitScript(([rig, quality, time]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, settings: { quality, sound: false, weather: "clear", time } })), [rig, quality, time]);
  await p.goto(s.url + "?trail=p2&hook=1&post=0&rig=" + rig); await p.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 110000 });
  await p.evaluate(() => {
    const g = window.__rh.game, P = g.play, T = window.T = {}; g.running = false;
    T.go = (sec, way) => { const read = g.input.read; if (way) g.input.read = function () { return Object.assign(read.apply(this, arguments) || {}, way); }; for (let t = 0; t < sec; t += 1 / 60) { g.running = false; g.tick(1 / 60); } g.input.read = read; };
    T.to = id => { P.goTo(P.spots.findIndex(q => q.id === id)); T.go(1); };
    const toward = (x, z, hard = 1) => { const v = g.veh, a = Math.atan2(x - v.p[0], -(z - v.p[2])); g.camYaw = a; g.orbit = 0; T.go(1 / 30, { way: { x: 0, y: hard }, yaw: a }); return Math.hypot(x - v.p[0], z - v.p[2]); };
    T.toward = toward;
    T.run = (id, max, hard, leap) => { T.to(id); let t = 0; while (P.run && t < max) { const r = P.run, v = g.veh; let q = r.R.gates[r.i]; if (r.R.smash) q = r.R.gates.filter((_, i) => !r.got.has(i)).sort((a, c) => Math.hypot(a[0] - v.p[0], a[1] - v.p[2]) - Math.hypot(c[0] - v.p[0], c[1] - v.p[2]))[0]; const d = toward(q[0], q[1], hard); if (leap && !v.tool.act && d > 5 && d < (r.i > 6 ? 16 : 12.5) && g.world.height(q[0], q[1]) > v.p[1] - v.cgH + 0.8 && Math.abs(Math.atan2(Math.sin(g.camYaw - v.heading()), Math.cos(g.camYaw - v.heading()))) < 0.25) v.tool.go("leap"); t += 1 / 30; } return { done: !P.run, at: P.run && P.run.i, best: P.bests["hab-" + id], goal: !!(g.app.save.habDone || {})[id] }; };
    T.hunt = (list, max, moves) => { const had = P.total, f0 = P.fished.length; let t = 0; while (t < max && P.total === had && P.fished.length === f0) { const v = g.veh, q = P[list].filter(r => !(r.gone > 0)).sort((a, c) => Math.hypot(a.x - v.p[0], a.z - v.p[2]) - Math.hypot(c.x - v.p[0], c.z - v.p[2]))[0]; const d = toward(q.x, q.z); for (const [m, r] of moves) if (d < r && !v.tool.act) v.tool.go(m); t += 1 / 30; } return t < max ? +t.toFixed(1) : 0; };
  }); return p;
}
const jobs = [], beast = (rig, run, name, hard, list, moves, where) => part(rig) && jobs.push((async () => {
  const p = await open(rig), r = await p.evaluate(([run, hard, leap]) => T.run(run, 75, hard, leap), [run, hard, rig === "utahraptor"]); ok(r.done && r.goal, `${rig}: ${name} ${r.done ? "in " + r.best.toFixed(1) + " s" : "stuck at gate " + r.at}${r.goal ? ", in time for the goal" : ", too slow for the goal"}`);
  const t = await p.evaluate(([where, list, moves]) => { T.to(where); return T.hunt(list, 60, moves); }, [where, list, moves]); ok(t > 0, `${rig}: catches ${list === "fish" ? "a fish" : "a runner"} in ${t} s`);
  await p.context().close();
})());
beast("t-rex", "thunder", "Thunder Road", 1, "run1", [["bite", 5]], "plains"); beast("utahraptor", "leaps", "The Leaps", 0.35, "run1", [["sprint", 30], ["pounce", 9]], "plains");
beast("hippo", "sunken", "Sunken Road", 1, "fish", [["bite", 3]], "lagoon"); beast("crocodile", "rapids", "River Run", 1, "fish", [["lunge", 4]], "lagoon");

if (part("visit")) jobs.push((async () => {
  const p = await open("jeep-wrangler-jl", { time: "night" }), r = await p.evaluate(() => {
    const g = window.__rh.game, P = g.play, out = { bad: [] }; for (const q of P.spots) { T.to(q.id); if (g.veh.upY < 0.8 || Math.hypot(g.veh.p[0] - q.x, g.veh.p[2] - q.z) > 9) out.bad.push(q.name); }
    T.to("gate"); const p0 = [...g.veh.p]; T.go(4, { drive: 1 }); out.far = Math.hypot(g.veh.p[0] - p0[0], g.veh.p[2] - p0[2]); const q = P.run1.find(r => !(r.gone > 0)); g.veh.place(q.x, q.z, 0); T.go(0.3); out.caught = P.total;
    const V = P.P.vents; T.to("vents"); let up = 0; const y = g.world.height(V.x, V.z); for (let i = 0; i < 70 && up < 3; i++) { if (i % 2 === 0) g.veh.place(V.x, V.z, 0); T.go(0.5); up = Math.max(up, g.veh.p[1] - y); } out.up = up; return out;
  });
  ok(!r.bad.length, "a Wrangler can go to every place" + (r.bad.length ? ": not " + r.bad.join(", ") : "")); ok(r.far > 5, `and drives off at night, ${r.far.toFixed(0)} m in 4 s`); ok(r.caught === 0, "it catches nothing"); ok(r.up > 3, `the geyser throws it ${r.up.toFixed(1)} m up`); await p.context().close();
})());
if (part("phone")) jobs.push((async () => {
  const p = await open("t-rex", { W: 393, H: 852, quality: "medium" }); await p.evaluate(() => { T.to("mesa"); window.__rh.game.veh.tool.go("roar"); T.go(2.5); }); ok(await p.evaluate(() => !!window.__rh.game.app.save.habDone.roar), "a roar from the mesa counts");
  await p.evaluate(() => { window.__rh.game.play.map.toggle(); }); await p.waitForTimeout(400); const at = await p.evaluate(() => { const P = window.__rh.game.play, m = P.map, r = m.canvas.getBoundingClientRect(); return P.spots.map(q => ({ n: q.name, x: r.left + r.width / 2 + (q.x - m.cx) * m.k, y: r.top + r.height / 2 + (q.z - m.cz) * m.k })); }); ok(at.every(q => q.x > 4 && q.x < 389 && q.y > 50 && q.y < 848), "the map shows every place");
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); const den = at.find(q => q.n === "Tyrant's hill"); await p.touchscreen.tap(den.x, den.y); await p.waitForTimeout(300); ok(await p.evaluate(() => { const g = window.__rh.game, q = g.play.spots.find(s => s.id === "den"); return !g.play.map.open && Math.hypot(g.veh.p[0] - q.x, g.veh.p[2] - q.z) < 5; }), "a tap on Tyrant's hill goes there"); await p.context().close();
})());
await Promise.all(jobs); await b.close(); s.close && s.close(); if (bad) { console.log(bad + " habitat checks failed"); process.exit(1); } console.log("Habitat checks passed."); process.exit(0);
