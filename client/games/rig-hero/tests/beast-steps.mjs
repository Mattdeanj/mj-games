// node tests/beast-steps.mjs : nothing of a car is heard under an animal, a hero or the robot, and every animal's foot makes a sound on every ground. Rendered offline; it cannot judge
// how any of it sounds. Prints "Footstep sound check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch(), page = await b.newPage(); let bad = 0; page.on("pageerror", e => { bad++; console.log("pageerror", e.message); }); await page.goto(s.url + "blank");
const out = await page.evaluate(async () => {
  const { Sound } = await import("./js/audio.js"), { RIG, BOT, engineOf } = await import("./js/rigs.js"), { paw } = await import("./js/beast-sound.js"), { SURFACES } = await import("./js/surfaces.js"), sr = 22050, rows = [];
  const render = async (secs, build) => { const c = new OfflineAudioContext(1, sr * secs, sr), Real = window.AudioContext; window.AudioContext = function () { return c; }; const snd = new Sound(); build(c, snd); window.AudioContext = Real; return (await c.startRendering()).getChannelData(0); };
  const rms = (x, a, z) => { let q = 0; for (let i = a * sr | 0; i < (z * sr | 0); i++) q += x[i] * x[i]; return Math.sqrt(q / ((z - a) * sr)); }, peak = x => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v), v === v ? 0 : 99); return p; };
  // at a run on a road and on gravel, with no step taken: what goes on all the time
  const going = async (rig, surf) => { const x = await render(2, (c, snd) => { snd.start(engineOf(rig, [])); const veh = { rig, rpm: 0.7, load: 0.8, stalled: 0, fwdSpeed: 11, gearNo: 2, airborne: 0, air: 0, wheels: [0, 1, 2, 3].map(() => ({ contact: true, spin: 1, slip: 0.9, vs: 3, surf, water: 0, c: 0.1 })) }; for (let k = 0; k < 40; k++) c.suspend(k * 0.05).then(() => { snd.update(veh, false, 1); c.resume(); }); }); return rms(x, 0.8, 2); };
  for (const id of ["jeep-wrangler-jl", "t-rex", "utahraptor", "hippo", "crocodile", "tamarack", "caldera", "undertow", "cowboy", "princess", "kestrel", "meridian", "robot"]) rows.push({ id, road: await going(id === "robot" ? BOT : RIG[id], 8), gravel: await going(id === "robot" ? BOT : RIG[id], 6) });
  const feet = []; for (const id of ["t-rex", "utahraptor", "hippo", "crocodile", "tamarack", "caldera", "undertow"]) { const x = await render(SURFACES.length, (c, snd) => { snd.start(engineOf(RIG[id], [])); SURFACES.forEach((_, i) => c.suspend(i + 0.05).then(() => { paw(snd, id, 1, i, 0, 1); c.resume(); })); }); feet.push({ id, peak: peak(x), on: SURFACES.map((_, i) => rms(x, i + 0.05, i + 0.4)) }); }
  return { rows, feet, names: SURFACES.map(q => q.id) };
});
const check = (n, ok, d) => { console.log((ok ? "ok   " : "FAIL ") + n + "  (" + d + ")"); if (!ok) bad++; }, car = out.rows[0];
for (const r of out.rows.slice(1)) { const k = r.id === "robot" ? 0.6 : 0.25; check(r.id + " has no car under it", r.road < car.road * k && r.gravel < car.gravel * k, "road " + r.road.toFixed(4) + ", gravel " + r.gravel.toFixed(4) + "; a Jeep " + car.road.toFixed(4) + ", " + car.gravel.toFixed(4)); }
for (const f of out.feet) { const lo = Math.min(...f.on); check(f.id + "'s foot is heard on every ground", lo > 0.002 && f.peak < 0.98, f.on.map((v, i) => out.names[i] + " " + v.toFixed(3)).join(", ") + ", peak " + f.peak.toFixed(2)); }
await b.close(); s.close && s.close(); console.log(bad ? bad + " failed" : "Footstep sound check passed."); process.exit(bad ? 1 : 0);
