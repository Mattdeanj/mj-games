// node tests/engine-sound.mjs : renders every engine's voice offline (idle, a pull through the revs, a lift) and checks it
// makes sound, does not clip, and that idle is quieter than full load. It cannot judge how the engine sounds.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch(), page = await b.newPage();
page.on("pageerror", e => console.log("pageerror", e.message));
await page.goto(s.url + "tests/blank.html").catch(() => {}); await page.goto(s.url);
const rows = await page.evaluate(async () => {
  const { EngineVoice } = await import("./js/engine-sound.js"), { ENGINES, engineOf, RIG } = await import("./js/rigs.js"), out = [];
  const ids = Object.keys(ENGINES).concat(["suzuki-jimny+swap"]);
  for (const id0 of ids) {
    const swap = id0.endsWith("+swap"), id = id0.replace("+swap", ""), e = engineOf(RIG[id], swap ? ["v8-swap"] : []);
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
let fail = 0;
for (const r of rows) { const ok = !r.bad && r.idle > 0.002 && r.pull > r.idle && r.peak < 0.98; if (!ok) fail++; console.log((ok ? "ok   " : "FAIL ") + r.id.padEnd(20) + " idle " + r.idle + " pull " + r.pull + " lift " + r.lift + " peak " + r.peak + " built in " + r.bakeMs + " ms  " + r.name); }
await b.close(); s.close && s.close();
console.log(fail ? fail + " engine voices failed." : "Engine sound check passed."); process.exit(fail ? 1 : 0);
