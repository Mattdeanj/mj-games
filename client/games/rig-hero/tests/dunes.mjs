// node tests/dunes.mjs [rig ...] : Glamis (k8) in the real game. About a minute and a half; its parts run side by side.
//  1. Every place on the Go to list sets the rig down upright, on close-up ground, in the open; the last of two quick jumps wins.
//  2. The map opens, names its places, and a tap miles away brings the ground in and sets the rig down there.
//  3. The ground held in memory stays bounded wherever the rig has been, and there is no step at the rim of the close-up ground.
//  4. Each rig, aired down with the Sand mode on, climbs all four of the timed hills.
//  5. A driver follows the orange line from the store to the Swingset, in five legs.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const rigs = process.argv.slice(2).length ? process.argv.slice(2) : ["dune-buggy", "ford-f150-raptor-r", "ford-ranger-raptor"], LEGS = 5;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), errs = [];
const HELP = `const g = window.__rh.game, v = g.veh, w = g.world, P = g.play; g.running = false;
  const turn = (x, z) => { let e = Math.atan2(x - v.p[0], -(z - v.p[2])) - v.heading(); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return Math.max(-1, Math.min(1, e * 2.4)); };
  const pedals = to => v.fwdSpeed > to + 1.5 ? { drive: 0, brake: Math.min(0.6, (v.fwdSpeed - to) * 0.15) } : { drive: Math.max(0, Math.min(1, (to - v.fwdSpeed) * 0.6)), brake: 0 };
  const sand = () => { v.pressure = 2; v.mode = "sand"; }, wait = () => new Promise(r => setTimeout(r, 0));`;
async function run(name, rig, body, arg) {
  const page = await (await b.newContext({ viewport: { width: 393, height: 660 } })).newPage();
  page.on("pageerror", e => errs.push(name + ": " + e.message)); page.on("console", m => { if (m.type() === "error") errs.push(name + ": " + m.text()); });
  await page.goto(s.url + "?trail=k8&rig=" + rig + "&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
  const r = await page.evaluate(([h, c, a]) => new Function("arg", h + "return (async () => {" + c + "})()")(a), [HELP, body, arg]); await page.context().close(); return r;
}
const places = `const bad = [], held = [];
  for (let i = 0; i < P.spots.length; i++) { const q = P.spots[i]; await P.goTo(i); if (!w.groundIn(q.x, q.z, 60)) bad.push(q.id + " before its ground"); held.push(w.near.size); const lift = v.p[1] - v.cgH - w.height(v.p[0], v.p[2]);
    if (!(v.upY > 0.8) || !w.nearTile(q.x, q.z) || Math.hypot(v.p[0] - q.x, v.p[2] - q.z) > 5 || Math.abs(lift) > 1.2 || !P.clear(q.x, q.z)) bad.push(q.id + " up " + v.upY.toFixed(2) + " lift " + lift.toFixed(2) + " clear " + P.clear(q.x, q.z));
    for (let k = 0; k < 6; k++) { g.tick(1 / 30); await wait(); } held.push(w.near.size); }
  const at = id => P.spots.findIndex(q => q.id === id), far = P.spots[at("comp")]; P.goTo(at("swing")); await P.goTo(at("comp")); await new Promise(r => setTimeout(r, 700)); const last = Math.hypot(v.p[0] - far.x, v.p[2] - far.z) < 8;
  // the map
  P.map.toggle(); const open = P.map.open && g.paused, c = P.map.canvas.getBoundingClientRect(), dots = P.map.dots.length, k = P.map.k, tx = 200, tz = 9000; P.map._go(tx * k + P.map.ox, tz * k + P.map.oz); for (let i = 0; i < 100 && Math.hypot(v.p[0] - tx, v.p[2] - tz) > 70; i++) await new Promise(r => setTimeout(r, 50));
  const tapped = Math.hypot(v.p[0] - tx, v.p[2] - tz) < 70 && !!w.nearTile(v.p[0], v.p[2]) && !P.map.open && !g.paused;
  // the rim: the last row of close-up ground against the coarse ground that carries on from it
  let step = 0, rim = 0; const has = new Set(w.meta.near.packs.flatMap(p => p.tiles.map(t => t[0] + "," + t[1])));
  for (const t of w.near.values()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has.has((t.tx + dx) + "," + (t.tz + dz))) { rim++; for (let i = 0; i <= 128; i += 4) { const I = dx ? (dx > 0 ? 128 : 0) : i, J = dz ? (dz > 0 ? 128 : 0) : i; step = Math.max(step, Math.abs(t.h[J * 129 + I] - w.coarse(t.tx * 128 + I - dx * 0.001, t.tz * 128 + J - dz * 0.001))); } }
  return { places: P.spots.length, bad, most: Math.max(...held), last, open, dots, wide: c.width, tapped, rim, step: +step.toFixed(2) };`;
const climbs = `const out = [];
  for (const c of P.P.climbs) { let best = null;
    for (const to of [22, 17, 27]) {      // three tries at three speeds: it is a hill to be learned, not a ramp
      const ax = c.top[0] - c.foot[0], az = c.top[1] - c.foot[1], L = Math.hypot(ax, az), ux = ax / L, uz = az / L; await P.ready(c.foot[0], c.foot[1]); P.climb = null; P.off = null; P._put(c.foot[0] - ux * 40, c.foot[1] - uz * 40, Math.atan2(ux, -uz)); sand();
      let t = 0, u = 0, top = 0; window.__rh.hooks = { input: () => ({ ...pedals(to), steer: turn(c.foot[0] + ux * (u + 14), c.foot[1] + uz * (u + 14)), reverse: false, handbrake: false }) };
      while (t < 70 && u < L - 3 && v.upY > 0.2) { g.tick(1 / 30); t += 1 / 30; u = (v.p[0] - c.foot[0]) * ux + (v.p[2] - c.foot[1]) * uz; top = Math.max(top, v.p[1] - v.cgH - c.y0); if (Math.round(t * 30) % 60 === 0) await wait(); if (P.bests["climb-" + c.id]) break; }
      best = { id: c.id, ok: !!P.bests["climb-" + c.id], seconds: P.bests["climb-" + c.id] || +t.toFixed(1), rose: Math.round(top), of: Math.round(c.y1 - c.y0), at: to }; if (best.ok) break; }
    out.push(best); }
  return out;`;
const leg = `const n = w.px.length, a = Math.floor(n * arg / ${LEGS}), z = Math.min(n - 6, Math.floor(n * (arg + 1) / ${LEGS})), o = {}; await P.ready(w.px[a], w.pz[a]); w.pathAt(w.ps[a], o); P._put(o.x, o.z, Math.atan2(o.hx, -o.hz)); sand();
  let i = a, t = 0, still = 0, helped = 0, wide = 0, far = a, over = 0; const back = () => { helped++; i = Math.min(z, far + 6); w.pathAt(w.ps[i], o); P._put(o.x, o.z, Math.atan2(o.hx, -o.hz)); sand(); still = 0; };
  window.__rh.hooks = { input: () => { i = w.nearestOnPath(v.p[0], v.p[2], i, 60); w.pathAt(w.ps[i] + 7 + Math.abs(v.fwdSpeed) * 0.5, o); const e = turn(o.x, o.z); return { ...pedals(14 - 6 * Math.abs(e)), steer: e, reverse: false, handbrake: false }; } };
  while (t < 500 && i < z) { g.tick(1 / 30); t += 1 / 30; far = Math.max(far, i); wide = Math.max(wide, Math.hypot(v.p[0] - w.px[i], v.p[2] - w.pz[i])); still = v.speed < 0.6 ? still + 1 / 30 : 0; if (v.upY < 0.2) { over++; back(); } else if (still > 4) back(); if (Math.round(t * 30) % 60 === 0) await wait(); }
  return { leg: arg + 1, metres: Math.round(w.ps[i] - w.ps[a]), seconds: Math.round(t), done: i >= z, helped, over, wide: Math.round(wide), held: w.near.size };`;
const jobs = [["places", rigs[0], places], ...rigs.map(r => ["climbs " + r, r, climbs]), ...[...Array(LEGS).keys()].map(i => ["leg " + (i + 1), rigs[i % rigs.length], leg, i])], out = {}, only = process.env.ONLY; let next = 0;
await Promise.all([0, 1, 2, 3].map(async () => { while (next < jobs.length) { const j = jobs[next++]; if (only && !j[0].startsWith(only)) continue; const t0 = Date.now(); try { out[j[0]] = await run(...j); } catch (e) { errs.push(j[0] + ": " + e.message.slice(0, 300)); } console.log(j[0], j[1], JSON.stringify(out[j[0]]), Math.round((Date.now() - t0) / 1000) + " s"); } }));
const fail = [...errs], p = out.places;
if (p) { if (p.bad.length) fail.push("set down badly: " + p.bad.join("; ")); if (p.most > 480) fail.push("holds " + p.most + " squares of ground"); if (!p.last) fail.push("two quick jumps: the last one did not win"); if (!p.open || p.dots !== p.places) fail.push("the map"); if (!p.tapped) fail.push("a tap on the map"); if (p.step > 0.15) fail.push("a " + p.step + " m step at the rim"); }
for (const r of rigs) for (const c of out["climbs " + r] || []) if (!c.ok) fail.push(r + " did not climb " + c.id + ": " + c.rose + " of " + c.of + " m");
for (let i = 1; i <= LEGS; i++) { const q = out["leg " + i]; if (q && (!q.done || q.helped > 2)) fail.push("leg " + i + ": " + JSON.stringify(q)); }
console.log(fail.length ? "FAILED\n" + fail.join("\n") : "Dunes check passed."); await b.close(); s.close(); process.exit(fail.length ? 1 : 0);
