// node tests/feel.mjs : what the tyres sound like and what the hands feel, measured. The sounds are rendered offline:
// stones on gravel, a slide on loose ground, wheels going into water one at a time, deep and shallow. The feel is run on
// a made-up phone and controller: every surface different, bumps felt, taps never run together, the switch turns it off.
// It cannot judge whether any of it is pleasant.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
let fail = 0; const ok = (c, name, v) => { if (!c) fail++; console.log((c ? "ok   " : "FAIL ") + name + (v === undefined ? "" : "  " + JSON.stringify(v))); };
const s = await serve(), b = await chromium.launch(), page = await b.newPage();
page.on("pageerror", e => ok(false, "page error", e.message));
await page.goto(s.url + "blank");      // an empty page of this site: the menu would only be in the way


// ---- sound
const r = await page.evaluate(async () => {
  const { Sound } = await import("./js/audio.js"), sr = 44100, Real = window.AudioContext;
  const run = async (secs, set) => {
    const c = new OfflineAudioContext(2, sr * secs, sr); window.AudioContext = function () { return c; };
    const snd = new Sound(); snd.start({ id: "plain", lay: "i4", air: "na", fuel: "petrol", idle: 750, red: 6000 }); window.AudioContext = Real;
    const n = { ping: 0, splash: 0 }; for (const k in n) if (snd[k]) { const f = snd[k]; snd[k] = function (...a) { n[k]++; return f.apply(this, a); }; }
    const veh = { rpm: 0.1, load: 0, stalled: 1, fwdSpeed: 12, gearNo: 2, airborne: 0, air: 0, rig: {}, wheels: [0, 1, 2, 3].map(() => ({ contact: true, spin: 0, slip: 0.2, vs: 0, surf: 6, water: 0, c: 0.1 })) };
    for (let k = 0; k < secs * 60; k++) { const t = k / 60; c.suspend(t).then(() => { set(veh, t); snd.update(veh, false); c.resume(); }); }
    const buf = await c.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1); let q = 0, pk = 0;
    for (let i = sr * 0.3 | 0; i < L.length; i++) { q += L[i] * L[i] + R[i] * R[i]; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
    return { rms: +Math.sqrt(q / 2 / L.length).toFixed(4), peak: +pk.toFixed(2), ping: n.ping / secs, splash: n.splash };
  };
  const all = (v, o) => { for (const w of v.wheels) Object.assign(w, o); };
  const pool = d => (v, t) => { v.fwdSpeed = 5; all(v, { surf: 7 }); v.wheels.forEach((w, i) => { w.water = t > 0.5 + i * 0.3 ? d : 0; }); };
  // one stone on its own, twenty times over: how far it stands out of the rolling noise
  const stone = async () => { const c = new OfflineAudioContext(2, sr * 4, sr); window.AudioContext = function () { return c; }; const snd = new Sound(); snd.start({ id: "plain", lay: "ev", air: "na", fuel: "petrol", idle: 750, red: 6000 }); window.AudioContext = Real; if (!snd.ping) return 0;
    for (let k = 1; k < 20; k++) c.suspend(k * 0.2).then(() => { snd.ping(0.6); c.resume(); }); const x = (await c.startRendering()).getChannelData(0); let q = 0; for (let k = 1; k < 20; k++) { let p = 0; for (let i = k * 0.2 * sr | 0; i < (k + 0.4) * 0.2 * sr; i++) p = Math.max(p, Math.abs(x[i])); q += p / 19; } return +q.toFixed(3); };
  return {
    stone: await stone(), gravel: await run(8, v => all(v, { surf: 6 })), slow: await run(8, v => { v.fwdSpeed = 1.5; all(v, { surf: 6 }); }), road: await run(4, v => all(v, { surf: 8 })),
    slide: await run(4, v => all(v, { surf: 6, vs: 4, slip: 1 })), dirt: await run(4, v => all(v, { surf: 0 })), dirtSlide: await run(4, v => all(v, { surf: 0, vs: 4, slip: 1 })),
    shallow: await run(3, pool(0.06)), deep: await run(3, pool(0.5)), rough: await run(3, (v, t) => { v.fwdSpeed = 5; all(v, { surf: 7 }); v.wheels.forEach(w => { w.water = 0.03 + 0.008 * Math.sin(t * 60); }); }),
  };
});
console.log(r);
ok(r.gravel.ping > 2 && r.gravel.ping < 9, "stones on gravel at 27 mph, a second", r.gravel.ping); ok(r.slow.ping === 0 && r.road.ping === 0, "none at a crawl or on the road");
ok(r.slide.rms > r.gravel.rms * 1.25 && r.dirtSlide.rms > r.dirt.rms * 1.15, "a slide on loose ground is louder than rolling", [r.gravel.rms, r.slide.rms, r.dirt.rms, r.dirtSlide.rms]);
ok(r.shallow.splash === 4 && r.deep.splash === 4, "one splash for each wheel", [r.shallow.splash, r.deep.splash]); ok(r.deep.rms > r.shallow.rms * 1.1, "deep water is louder than a puddle", [r.shallow.rms, r.deep.rms]);
ok(r.rough.splash <= 4, "ripples do not set it off again", r.rough.splash); ok(r.stone > r.gravel.rms * 1.5 && r.stone < r.gravel.rms * 8, "a stone stands out of the rolling noise without jumping out of it", [r.stone, r.gravel.rms]);
for (const k in r) if (r[k].rms) ok(r[k].peak < 0.98, k + " does not clip", r[k].peak);

// ---- feel
if (!process.env.SOUND_ONLY) {
  const { Feel } = await import("../js/feel.js"), nav = { calls: [], vibrate(ms) { this.calls.push(ms); return true; } }, set = {};
  const veh = (surf, sp) => ({ fwdSpeed: sp, wheels: [0, 1, 2, 3].map(() => ({ contact: true, surf, c: 0.1 })) });
  const names = ["dirt", "rock", "sand", "mud", "snow", "grass", "gravel", "bed", "asphalt"], seen = names.map((n, i) => { const f = new Feel(set, nav), v = veh(i, 14); for (let k = 0; k < 60; k++) f.step(v, 1 / 60); return f.weak.toFixed(2) + "/" + f.strong.toFixed(2); });
  console.log("rumble at 31 mph, light/heavy motor:", names.map((n, i) => n + " " + seen[i]).join(", "));
  ok(new Set(seen).size >= 8 && nav.calls.length === 0, "each surface feels different, and smooth ground does not tap");
  const f = new Feel(set, nav), v = veh(0, 8); f.step(v, 1 / 60); v.wheels[0].c = 0.05; f.step(v, 1 / 60); ok(nav.calls.length === 1 && f.strong > 0.3, "a wheel hitting a ledge is felt", [nav.calls, +f.strong.toFixed(2)]);
  nav.calls.length = 0; for (let k = 0; k < 600; k++) { v.wheels[0].c = k % 2 ? 0.05 : 0.1; f.step(v, 1 / 60); }
  const on = nav.calls.reduce((a, x) => a + x, 0) / 10000; ok(nav.calls.length > 20 && on < 0.35, "ten seconds of washboard: share of the time the phone is on", +on.toFixed(2));
  nav.calls.length = 0; f.settings = { vibrate: false }; for (let k = 0; k < 60; k++) { v.wheels[0].c = k % 2 ? 0.05 : 0.1; f.step(v, 1 / 60); } f.tap(1, true); ok(nav.calls.length === 0, "the switch turns it off");
  f.settings = {}; f.reset(); f.step(v, 1 / 60); ok(nav.calls.length === 0 && !Feel.can({}), "being set down elsewhere is not a bump; a phone without vibration is left alone");
}
await b.close(); s.close && s.close();
console.log(fail ? fail + " failed." : "Feel check passed."); process.exit(fail ? 1 : 0);
