// node tests/ambience.mjs [out folder]      ("Map sounds check passed.")
// The soft sounds of the maps (js/ambience.js): every place has some and fetches only what it needs, night, rain and the setting do
// what they say, they are soft beside an idling engine, and a long wait is never the same minute twice. The first half renders three
// minutes of each kind of place without playing them; give it a folder and it writes a minute of each there as WAV.
import assert from "node:assert/strict";
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const DATA = new URL("../data/", import.meta.url), metas = fs.readdirSync(DATA).filter(d => fs.existsSync(new URL(d + "/meta.json", DATA))).map(d => JSON.parse(fs.readFileSync(new URL(d + "/meta.json", DATA))));

// ---- rendered, no picture: the real mix, three minutes, the scheduler run every quarter of a second
const page = await browser.newPage(); page.on("pageerror", e => { console.error(e); process.exit(1); }); await page.goto(s.url + "css/camp.css");
const render = (o, on = page) => on.evaluate(async o => {
  const { Ambience, sceneOf } = await import(o.base + "js/ambience.js"), { Sound } = await import(o.base + "js/audio.js"), sr = 24000, c = new OfflineAudioContext(2, sr * o.secs, sr), Real = window.AudioContext;
  window.AudioContext = function () { return c; }; const snd = new Sound(); snd.start({ id: "plain", lay: "i4", air: "na", fuel: "petrol", idle: 750, red: 6000 }); window.AudioContext = Real; await snd.metal.ready;
  if (o.engine) { snd.voice.stop(); snd.start({ id: "other", lay: o.engine, air: "na", fuel: "petrol", idle: 700, red: 6000 }); }
  const w = { meta: o.meta, waters: o.meta.water, ground: () => 0 }, veh = { p: [o.x || 0, o.y || 0, o.z || 0], fwdSpeed: o.speed || 0 }; w.ground = () => o.y || 0;
  const g = { world: w, veh, settings: { ambience: o.set || "on" }, night: { on: !!o.night }, rain: !!o.rain, sky: { weather: {} } }, A = new Ambience(g), files = new Set(), real = window.fetch, starts = [];
  if (!sceneOf(o.meta)) return { none: A.beds.length === 0 };
  const get = A._get.bind(A); A._get = f => { files.add(f); return get(f); }; const play = A._play.bind(A); A._play = (f, k, at, ...r) => { starts.push([f, +at.toFixed(1), +r[0].toFixed(1)]); play(f, k, at, ...r); };
  // everything there could be, decoded beforehand: this clock runs faster than a file loads
  for (const L of [...A.beds, ...A.calls]) get(L.file); while ([...A.bufs.values()].some(b => b === 1)) await new Promise(r => setTimeout(r, 20));
  const idle = { rpm: 0.12, load: 0.05, stalled: o.engine ? 0 : 1, fwdSpeed: 0, gearNo: 1, airborne: 0, air: 0, rig: {}, wheels: [] };
  if (o.engine) A.beds = [];
  for (let k = 0; k < o.secs * 4; k++) c.suspend(k / 4).then(() => { snd.heldAt = -9; snd.update(idle, false); A.frame(snd, false); c.resume(); });
  if (!o.engine) { snd.voice.stop(); }
  const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1); let bad = 0, peak = 0; const sec = [];
  // loudness as the ear weighs it: close to A-weighting, by way of a second pass
  const f = new OfflineAudioContext(2, L.length, sr), n = f.createBufferSource(), hp = f.createBiquadFilter(); n.buffer = b; hp.type = "highpass"; hp.frequency.value = 280; hp.Q.value = -3; n.connect(hp); hp.connect(f.destination); n.start(); const e = await f.startRendering(), l = e.getChannelData(0), r = e.getChannelData(1);
  for (let i = 0; i < L.length; i++) { if (L[i] !== L[i]) bad++; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  for (let q = 0; q + sr <= l.length; q += sr) { let a = 0; for (let i = q; i < q + sr; i++) a += l[i] * l[i] + r[i] * r[i]; sec.push(+(10 * Math.log10(a / sr / 2 + 1e-12)).toFixed(1)); }
  const all = sec.slice(20), mean = 10 * Math.log10(all.reduce((a, d) => a + 10 ** (d / 10), 0) / all.length), sorted = all.slice().sort((a, b) => a - b);
  let wav = null; if (o.wav) { const m = Math.min(L.length, sr * 60), q = new Int16Array(m * 2); for (let i = 0; i < m; i++) { q[i * 2] = Math.max(-1, Math.min(1, L[i] * o.wav)) * 32767; q[i * 2 + 1] = Math.max(-1, Math.min(1, R[i] * o.wav)) * 32767; } let t = ""; const u = new Uint8Array(q.buffer); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); wav = btoa(t); }
  return { mean: +mean.toFixed(1), low: sorted[Math.floor(sorted.length * 0.05)], high: sorted[Math.floor(sorted.length * 0.99)], peak: +peak.toFixed(3), bad, files: [...files], starts, wav };
}, { base: s.url, ...o });
const by = id => { const m = metas.find(x => x.id === id); return { id: m.id, biome: m.biome, arena: m.arena, water: m.water, jungle: m.jungle ? { river: m.jungle.river } : 0 }; };
for (const m of metas) if (m.arena) assert.ok((await render({ meta: by(m.id), secs: 1 })).none, "the arena has its crowd");
const eng = await render({ meta: by("t8"), secs: 26, engine: "v8" }), four = await render({ meta: by("t8"), secs: 26, engine: "i4" }); console.log("     an idling V8: " + eng.mean + " dB, a four-cylinder " + four.mean);
const out = process.argv[2], secs = 180, W = (o, n) => { if (!out || !o.wav) return; const d = Buffer.from(o.wav, "base64"), h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + d.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(96000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(d.length, 40); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + "/" + n + ".wav", Buffer.concat([h, d])); };
const CASES = [["forest", { meta: by("t38"), x: 9999 }], ["mountains", { meta: by("t8"), x: 99999 }], ["creek", { meta: by("t8"), x: by("t8").water[0].x, z: by("t8").water[0].z }], ["desert", { meta: by("t3") }], ["dunes", { meta: by("k8") }], ["city", { meta: by("k20") }], ["Boston harbour", { meta: by("k21"), x: 600, z: -1880 }], ["Monaco", { meta: by("k5"), x: 295, z: -150 }], ["jungle", { meta: by("k10"), x: 99999 }], ["Antarctica", { meta: by("k9") }], ["meadow", { meta: by("k2") }], ["forest at night", { meta: by("t38"), x: 9999, night: 1 }], ["jungle at night", { meta: by("k10"), x: 99999, night: 1 }], ["forest in rain", { meta: by("t38"), x: 9999, rain: 1 }]];
const got = {}, CALL = ["owl", "raven", "hawk"], todo = CASES.slice();
await Promise.all([1, 2, 3, 4].map(async () => { const pg = await browser.newPage(); await pg.goto(s.url + "css/camp.css"); for (let c; (c = todo.shift());) got[c[0]] = await render({ ...c[1], secs, wav: out ? 1 : 0 }, pg); await pg.close(); }));
for (const [n] of CASES) {
  const r = got[n]; W(r, n.replace(/ /g, "-")); console.log("     " + n.padEnd(17) + " mean " + r.mean + " dB, quiet " + r.low + ", loudest second " + r.high + ", " + r.starts.length + " stretches, " + r.files.join(" "));
  assert.equal(r.bad, 0); assert.ok(r.mean < eng.mean - 3, n + ": softer than an idling engine"); assert.ok(r.mean > eng.mean - 22, n + ": but there"); assert.ok(r.low > eng.mean - 34, n + ": never silent"); assert.ok(r.high - r.mean < 9, n + ": nothing jumps out");
  const last = {}; let same = 0, all = 0; for (const [f, , from] of r.starts) if (!CALL.includes(f)) { all++; if (last[f] !== undefined && Math.abs(last[f] - from) < 1) same++; last[f] = from; } assert.ok(same <= all * 0.12, n + ": the same stretch hardly ever follows itself: " + same + " of " + all);
}
const has = (n, f) => got[n].files.includes(f); assert.ok(has("forest at night", "crickets") && !has("forest at night", "birds-1") && !has("forest", "crickets") && !has("forest", "rain") && has("forest in rain", "rain") && has("creek", "river") && !has("mountains", "river") && !has("desert", "river") && !has("dunes", "birds-3")); console.log("ok   every kind of place, by day, by night, in rain");
{ const fast = await render({ ...CASES[0][1], secs: 60, speed: 30 }), soft = await render({ ...CASES[0][1], secs: 60, set: "quiet" }); assert.ok(fast.mean < got.forest.mean - 3 && soft.mean < got.forest.mean - 3, "less at speed and on Quiet"); }

// ---- in the game itself
const p = await browser.newPage({ viewport: { width: 393, height: 660 } }), errs = [], sent = []; p.on("pageerror", e => errs.push(e.message)); p.on("request", r => { if (/sounds\/map-/.test(r.url())) sent.push(r.url().replace(/.*map-|\.m4a/g, "")); });
await p.goto(s.url + "?trail=t8&rig=jeep-wrangler-jl&hook=1"); await p.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 }); await p.evaluate(() => { __rh.game.render = () => {}; }); await p.mouse.click(200, 5);
const loud = () => p.evaluate(() => { const A = __rh.game.amb; return A.out ? +A.out.gain.value.toFixed(3) : 0; });
await p.waitForFunction(() => __rh.game.amb.live.size > 1 && __rh.game.amb.out.gain.value > 0.4, null, { timeout: 30000 }); assert.ok(!sent.includes("rain") && !sent.includes("crickets"), "only what is needed: " + sent);
await p.evaluate(() => { __rh.game.togglePause(); }); await p.waitForTimeout(1200); assert.ok(await loud() < 0.01, "quiet in the pause menu"); await p.evaluate(() => { __rh.game.togglePause(); __rh.closeSheet(); }); await p.waitForFunction(() => __rh.game.amb.out.gain.value > 0.3);
await p.evaluate(() => { __rh.game.setNight(true); }); await p.waitForFunction(() => __rh.game.amb.bus.bird.gain.value < 0.05 && __rh.game.amb.bus.night.gain.value > 0.8, null, { timeout: 30000 }); assert.ok(sent.includes("crickets"));
await p.evaluate(() => { __rh.settings.ambience = "off"; }); await p.waitForFunction(() => __rh.game.amb.out.gain.value < 0.01); await p.evaluate(() => { __rh.settings.ambience = "on"; });
await p.evaluate(() => { window.old = __rh.game.amb; __rh.quit(); }); assert.ok(await p.evaluate(() => old.gone && !old.bufs.size && !__rh.sound.amb), "gone with the drive"); assert.deepEqual(errs, []); console.log("ok   in a drive: the pause menu, night, the setting, leaving");
await browser.close(); s.close && s.close(); console.log("Map sounds check passed."); process.exit(0);
