// node tests/crowd-sound.mjs : renders the arena's crowd offline and checks its levels: a low murmur at rest, more with
// excitement, a small cheer over that, a big cheer over the small one, applause after it, a groan that is heard, and no
// clipping. It cannot judge how the crowd sounds.          ("Crowd sound check passed.")
import { serve } from "./serve.mjs";
import fs from "node:fs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch(), page = await b.newPage();
page.on("pageerror", e => console.log("pageerror", e.message));
await page.goto(s.url + "blank");      // an empty page of this site: the menu would only be in the way

const r = await page.evaluate(async (wantWav) => {
  const { CrowdSound } = await import("./js/crowd-sound.js");
  const sr = 44100, T = 26, c = new OfflineAudioContext(1, sr * T, sr), nb = c.createBuffer(1, sr * 2, sr), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const master = c.createGain(); master.gain.value = 0.5; master.connect(c.destination);
  const t0 = performance.now(), cs = new CrowdSound(c, master, nb), bakeMs = performance.now() - t0;
  // 0-4 s at rest; 4-7 s a jump building; 7 s a small cheer; 12 s a big one; 19 s a crash; 23 s on, the game is paused (no updates)
  const done = {};
  for (let k = 0; k < 23 * 20; k++) { const t = k * 0.05; c.suspend(t).then(() => {
    if (t >= 7 && !done.a) { done.a = 1; cs.cheer(0.25); } if (t >= 12 && !done.b) { done.b = 1; cs.cheer(1); } if (t >= 19 && !done.c) { done.c = 1; cs.groan(1); }
    cs.update(0.05, t >= 4 && t < 7 ? 0.2 + (t - 4) * 0.25 : 0); c.resume(); }); }
  const buf = await c.startRendering(), x = buf.getChannelData(0);
  const rms = (a, z) => { let q = 0; for (let i = a * sr | 0; i < (z * sr | 0); i++) q += x[i] * x[i]; return Math.sqrt(q / ((z - a) * sr)); };
  // share of the energy above 3 kHz in a stretch (a one-pole split is close enough for a check)
  const bright = (a, z) => { let lp = 0, hi = 0, all = 0; const k = 1 - Math.exp(-6.283 * 3000 / sr); for (let i = a * sr | 0; i < (z * sr | 0); i++) { lp += (x[i] - lp) * k; const h = x[i] - lp; hi += h * h; all += x[i] * x[i]; } return hi / (all || 1); };
  let pk = 0, bad = 0; for (let i = 0; i < x.length; i++) { if (!(x[i] === x[i])) bad++; pk = Math.max(pk, Math.abs(x[i])); }
  let wav = null;
  if (wantWav) { const n = x.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab), W = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    W(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); W(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); W(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    let bin = ""; const u8 = new Uint8Array(ab); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); wav = btoa(bin); }
  return { bakeMs: Math.round(bakeMs), rest: rms(1.5, 4), build: rms(6, 7), small: rms(7.3, 8.8), after: rms(10.5, 12), big: rms(12.3, 14.5), tail: rms(17, 19), groan: rms(19.2, 20.6), paused: rms(24.5, 26), peak: pk, bad, bright: bright(12.3, 14.5), wav };
}, process.argv[2] || "");
const f = v => v.toFixed(4), fails = [], check = (ok, what) => { console.log((ok ? "ok    " : "FAIL  ") + what); if (!ok) fails.push(what); };
if (r.wav) { fs.writeFileSync(process.argv[2], Buffer.from(r.wav, "base64")); console.log("wrote " + process.argv[2]); }
check(!r.bad && r.peak < 0.9, "no bad samples and no clipping (peak " + r.peak.toFixed(2) + ")");
check(r.rest > 0.01 && r.rest < 0.04, "a low murmur at rest (" + f(r.rest) + ")");
check(r.build > r.rest * 1.3, "it rises as a jump builds (" + f(r.build) + ")");
check(r.small > r.rest * 1.5, "a small cheer is over the murmur (" + f(r.small) + ")");
check(r.big > r.small * 2 && r.big > 0.07 && r.big < 0.25, "a big cheer is well over a small one, and not deafening (" + f(r.big) + ")");
check(r.after < r.small && r.tail < r.big * 0.6, "cheers die away (" + f(r.after) + " after the small one, " + f(r.tail) + " five seconds after the big one)");
check(r.groan > r.rest * 2, "a groan is heard (" + f(r.groan) + ")");
check(r.paused < r.rest * 0.2, "it fades out when the game stops updating it (" + f(r.paused) + ")");
check(r.bright < 0.25, "the big cheer is full, not hissy (" + (r.bright * 100).toFixed(0) + "% of its energy above 3 kHz)");
console.log("loops made in " + r.bakeMs + " ms");
await b.close(); s.close && s.close();
console.log(fails.length ? fails.length + " crowd sound checks failed." : "Crowd sound check passed."); process.exit(fails.length ? 1 : 0);
