// node tests/metal-sound.mjs [out.wav] : renders the rig's metal on rock (js/metal-sound.js) as the game plays it, engine idling underneath, and
// checks each kind is heard, louder when it is harder, silent when it stops, duller on dirt, and that nothing clips or screeches.
// It cannot judge how any of it sounds: with a file name it writes the lot as a recording to listen to, with no engine in it.
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, out = process.argv[2], s = await serve(), b = await chromium.launch(), page = await b.newPage();
await page.goto(s.url + "blank");      // an empty page of this site: the menu would only be in the way
const r = await page.evaluate(async () => {
  const { Sound } = await import("./js/audio.js"), sr = 44100;
  // [name, part, level, speed, hardness, seconds, hits: [second, part, how hard]]
  const segs = [["idle", null, 0, 0, 1, 2, []], ["light scratch", "panel", 0.25, 0.5, 1, 1.4, []], ["gap", null, 0, 0, 1, 0.8, []], ["long scrape", "frame", 0.7, 1.4, 1, 3, []], ["gap", null, 0, 0, 1, 0.8, []], ["skid plate, gentle", "plate", 0.35, 0.8, 1, 2, []], ["skid plate, heavy", "plate", 0.95, 1.6, 1, 2.6, []], ["gap", null, 0, 0, 1, 0.8, []],
    ["knock on the diff", "x", 0, 0, 1, 1, [[0.05, "frame", 0.3]]], ["hard hit on the frame", "x", 0, 0, 1, 1.2, [[0.05, "frame", 1]]], ["hard hit on the skid plate", "x", 0, 0, 1, 1.2, [[0.05, "plate", 1]]], ["hard hit on the body", "x", 0, 0, 1, 1.2, [[0.05, "panel", 1]]], ["scrape on dirt", "frame", 0.7, 1.4, 0.25, 2, []], ["over a ledge", "frame", 0.6, 1, 1, 2.4, [[0.05, "frame", 0.8], [0.9, "panel", 0.5], [1.7, "frame", 0.9]]], ["end", null, 0, 0, 1, 1, []]];
  let T = 0; for (const g of segs) { g.t = T; T += g[5]; }
  let bankOf = {}; const render = async eng => {
    const c = new OfflineAudioContext(1, sr * T, sr), Real = window.AudioContext; window.AudioContext = function () { return c; }; const snd = new Sound(); snd.pinging = false; snd.start({ id: "plain", lay: "v8", air: "na", fuel: "petrol", idle: 650, red: 6000 }); window.AudioContext = Real;
    await snd.metal.ready; bankOf = snd.metal.B;
    const veh = { rpm: 0.12, load: 0.1, stalled: eng ? 0 : 1, fwdSpeed: 0.8, gearNo: 1, airborne: 0, air: 0, rig: {}, wheels: [0, 1, 2, 3].map(() => ({ contact: true, spin: 0, slip: 0.2, vs: 0, surf: 1, water: 0, c: 0.1 })), rub: { plate: 0, frame: 0, panel: 0, speed: 0, hard: 1, hits: [] } };
    const N = Math.floor(T * 40); for (let k = 0; k < N; k++) { const t = k / 40; c.suspend(t).then(() => { const g = segs.find(q => t >= q.t && t < q.t + q[5]), R = veh.rub; R.plate = R.frame = R.panel = 0; if (g) { if (R[g[1]] !== undefined) R[g[1]] = g[2] * (0.8 + 0.2 * Math.sin(t * 5)); R.speed = g[3]; R.hard = g[4]; for (const h of g[6]) if (Math.floor((g.t + h[0]) * 40) === k) R.hits.push({ part: h[1], k: h[2], hard: g[4] }); } snd.update(veh, false); c.resume(); }); }
    return (await c.startRendering()).getChannelData(0);
  };
  const x = await render(false), y = await render(true);
  const rows = segs.map(g => { const a = Math.round((g.t + (g[1] ? 0.02 : 0.35)) * sr), z = Math.min(x.length, Math.round((g.t + g[5]) * sr)); let q = 0, pk = 0, hi = 0, l = 0, l2 = 0, h; const k = 1 - Math.exp(-2 * Math.PI * 4000 / sr); for (let i = a; i < z; i++) { const v = x[i]; q += v * v; pk = Math.max(pk, Math.abs(v)); l += (v - l) * k; h = v - l; l2 += (h - l2) * k; hi += (h - l2) * (h - l2); } let e = 0; for (let i = a; i < z; i++) e += y[i] * y[i]; return { name: g[0], rms: Math.sqrt(q / (z - a)), peak: pk, hi: Math.sqrt(hi / (q + 1e-12)), mix: Math.sqrt(e / (z - a)) }; });
  const loaded = ["scrape-2", "scrape-3", "plate-1", "plate-3", "scratch-4", "hit-2", "hit-3"].filter(n => bankOf[n]).length;
  let pk = 0; const w = new Int16Array(y.length); for (let i = 0; i < y.length; i++) { pk = Math.max(pk, Math.abs(y[i])); w[i] = Math.max(-1, Math.min(1, x[i])) * 32767; } let bin = ""; const u = new Uint8Array(w.buffer); for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode(...u.subarray(i, i + 8192));
  return { rows, loaded, pk, wav: btoa(bin) };
});
if (out) { const d = Buffer.from(r.wav, "base64"), h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + d.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(88200, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(d.length, 40); fs.writeFileSync(out, Buffer.concat([h, d])); }
const by = n => r.rows.find(q => q.name === n), idle = by("idle").rms; let fail = 0; const ok = (t, c) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + t); };
for (const q of r.rows) if (q.name !== "gap") console.log("     " + q.name.padEnd(28) + " level " + q.rms.toFixed(3) + " peak " + q.peak.toFixed(2) + " above 4 kHz " + Math.round(q.hi * 100) + "%  with the engine " + q.mix.toFixed(3));
for (const n of ["light scratch", "long scrape", "skid plate, gentle", "skid plate, heavy", "knock on the diff", "hard hit on the frame"]) ok(n + " is heard", by(n).rms > idle * 3 && by(n).rms > 0.004);
ok("a long scrape is louder than a scratch", by("long scrape").rms > by("light scratch").rms * 1.5); ok("a heavy drag is louder than a gentle one", by("skid plate, heavy").rms > by("skid plate, gentle").rms * 1.4);
ok("a hard hit is louder than a knock", by("hard hit on the frame").peak > by("knock on the diff").peak * 1.8); ok("dirt is softer than rock", by("scrape on dirt").rms < by("long scrape").rms * 0.6);
ok("silent again at the end", by("end").rms < idle * 1.5 + 0.001); ok("no screeching", r.rows.every(q => q.rms < 0.01 || q.hi < 0.35)); ok("nothing clips (peak " + r.pk.toFixed(2) + ")", r.pk < 0.98); ok("all seven recordings load", r.loaded === 7);
await b.close(); s.close(); if (fail) process.exit(1); console.log("Metal sound check passed.");
