// node tests/engine-sound.mjs : renders every engine's voice offline (idle, a pull through the revs, a lift) and checks it
// makes sound, does not clip, and that idle is quieter than full load; then the tyres on every surface. It cannot judge how
// any of it sounds.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch(), page = await b.newPage();
page.on("pageerror", e => console.log("pageerror", e.message));
await page.goto(s.url + "blank");      // an empty page of this site: the menu would only be in the way
const rows = await page.evaluate(async () => {
  const { EngineVoice } = await import("./js/engine-sound.js"), { ENGINES, SWAPS, engineOf, RIG } = await import("./js/rigs.js"), out = [];
  const ids = Object.keys(ENGINES).concat(["suzuki-jimny+sc", "jeep-wrangler-jl+t1", "jeep-wrangler-jl+t2", "jeep-wrangler-jl+t3", "jeep-wrangler-jl+t3+isc", "jeep-wrangler-jl+t3+itwin", "jeep-wrangler-jl+iturbo", "suzuki-jimny+t1", "suzuki-jimny+itwin", "ford-bronco+t3", "ford-bronco+ina", "jeep-wrangler-jl+2jz+t3+isc", "rivian-r1t+t3+isc"], SWAPS.map(s => "suzuki-jimny+" + s.id), ["rivian-r1t+2jz", "jeep-wrangler-jl+tesla-tri+sc"]);
  for (const id0 of ids) {
    const [id, ...mods] = id0.split("+"), e = engineOf(RIG[id], mods.map(m => m === "sc" ? "v8-swap" : /^t\d$/.test(m) ? "tune-" + m[1] : /^i[a-z]+$/.test(m) && ["ina", "iturbo", "isc", "itwin"].includes(m) ? "ind-" + m.slice(1) : "eng-" + m));
    const sr = 44100, c = new OfflineAudioContext(1, sr * 6, sr), nb = c.createBuffer(1, sr * 2, sr), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const master = c.createGain(); master.gain.value = 0.5; master.connect(c.destination);
    const t0 = performance.now(), v = new EngineVoice(c, master, nb, e), bakeMs = performance.now() - t0;
    // 0-1.5 s idle, 1.5-4 s full throttle through the revs, 4-6 s throttle shut at revs
    for (let k = 0; k < 120; k++) { const t = k * 0.05; c.suspend(t).then(() => { const rpm = t < 1.5 ? 0.12 : t < 4 ? 0.12 + (t - 1.5) / 2.5 * 0.85 : 0.97 - (t - 4) * 0.3, load = t < 1.5 ? 0.05 : t < 4 ? 1 : 0; v.update(rpm, load, t < 1.5 ? 0 : (t - 1.5) * 6, false, false); c.resume(); }); }
    const buf = await c.startRendering(), x = buf.getChannelData(0);
    const rms = (a, z) => { let q = 0; for (let i = a * sr | 0; i < (z * sr | 0); i++) q += x[i] * x[i]; return Math.sqrt(q / ((z - a) * sr)); };
    let pk = 0, bad = 0; for (let i = 0; i < x.length; i++) { if (!(x[i] === x[i])) bad++; pk = Math.max(pk, Math.abs(x[i])); }
    out.push({ id: id0, name: e.name, bakeMs: Math.round(bakeMs), idle: +rms(0.5, 1.5).toFixed(3), pull: +rms(2.5, 4).toFixed(3), lift: +rms(4.3, 6).toFixed(3), peak: +pk.toFixed(2), bad });
  }
  return out;
});
// The tyres (js/audio.js), engine off: a second on each surface at 27 mph, then a slide on asphalt, then a jump and the landing.
const tyres = await page.evaluate(async () => {
  const { Sound } = await import("./js/audio.js"), { SURFACES } = await import("./js/surfaces.js");
  const sr = 44100, segs = SURFACES.map((s, i) => ({ name: s.id, surf: i })).concat([{ name: "asphalt slide", surf: 8, vs: 6, slip: 1 }, { name: "asphalt wheelspin", surf: 8, spin: 6 }, { name: "in the air", surf: 8, up: 1 }, { name: "landing", surf: 8 }]);
  const c = new OfflineAudioContext(1, sr * segs.length, sr), Real = window.AudioContext; window.AudioContext = function () { return c; };
  const snd = new Sound(); snd.start({ id: "plain", lay: "i4", air: "na", fuel: "petrol", idle: 750, red: 6000 }); window.AudioContext = Real;
  const veh = { rpm: 0.1, load: 0, stalled: 1, fwdSpeed: 12, gearNo: 2, airborne: 0, air: 0, rig: {}, wheels: [0, 1, 2, 3].map(() => ({ contact: true, spin: 0, slip: 0.2, vs: 0, surf: 0, water: 0, c: 0.1 })) };
  for (let k = 0; k < segs.length * 20; k++) { const t = k * 0.05; c.suspend(t).then(() => { const g = segs[Math.floor(t)]; veh.airborne = g.up ? t % 1 : 0; for (const w of veh.wheels) { w.surf = g.surf; w.contact = !g.up; w.vs = g.vs || 0; w.slip = g.slip || 0.2; w.spin = g.spin || 0; } snd.update(veh, false); c.resume(); }); }
  const x = (await c.startRendering()).getChannelData(0);
  return segs.map((g, i) => { let q = 0, pk = 0, bad = 0; for (let j = Math.round((i + 0.3) * sr); j < (i + 1) * sr; j++) { const v = x[j]; if (!(v === v)) bad++; q += v * v; pk = Math.max(pk, Math.abs(v)); } return { name: g.name, rms: +Math.sqrt(q / (0.7 * sr)).toFixed(4), peak: +pk.toFixed(2), bad }; });
});
let fail = 0;
{ const by = Object.fromEntries(tyres.map(r => [r.name, r]));
  for (const r of tyres) { const ok = !r.bad && r.peak < 0.98 && (r.name === "in the air" ? r.rms < by.asphalt.rms * 0.5 : r.rms > 0.0015) && (r.name.startsWith("asphalt ") ? r.rms > by.asphalt.rms * 1.3 : true); if (!ok) fail++; console.log((ok ? "ok   " : "FAIL ") + ("tyres: " + r.name).padEnd(26) + " level " + r.rms + " peak " + r.peak); } }
for (const r of rows) { const ok = !r.bad && r.idle > 0.002 && r.pull > r.idle && r.peak < 0.98; if (!ok) fail++; console.log((ok ? "ok   " : "FAIL ") + r.id.padEnd(20) + " idle " + r.idle + " pull " + r.pull + " lift " + r.lift + " peak " + r.peak + " built in " + r.bakeMs + " ms  " + r.name); }
await b.close(); s.close && s.close();
console.log(fail ? fail + " engine voices failed." : "Engine sound check passed."); process.exit(fail ? 1 : 0);
