// The Damage switch on a split screen (js/harm.js): the switch in one half is the switch in both, a crash into each other hurts
// both rigs and looks the same in both halves, and a repair in one half is seen in the other.
//   node client/games/rig-hero/tests/harm-split.mjs [trail]      ("Split screen damage check passed.")      SHOTS=dir keeps pictures
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [trail = "t34"] = process.argv.slice(2), shots = process.env.SHOTS || "", web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
const page = await (await b.newContext({ viewport: { width: 1280, height: 620 }, deviceScaleFactor: shots ? 2 : 1 })).newPage(); page.on("pageerror", e => check(false, "page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | "))); page.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) check(false, "console: " + m.text().slice(0, 300)); });
await page.addInitScript(q => {
  if (window.parent !== window) return;
  localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: [], gearMine: 1, split: { layout: "side", quality: q }, settings: { quality: q, sound: false, units: "mi", time: "trail", weather: "clear" } }));
  localStorage.setItem("rig-hero-split-2", JSON.stringify({ rig: "chevy-k5", gear: ["zip-ties"], gearMine: 1, settings: { hideActs: true } }));
  const mk = index => ({ id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }), pads = window.__pads = [mk(0), mk(1), null, null]; navigator.getGamepads = () => pads;
}, process.env.QUALITY || "low");
const half = async (n, fn, arg) => page.frames().find(f => f.url().includes("seat=" + n)).evaluate(fn, arg), until = async (n, fn, ms = 90000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await half(n, fn).catch(() => false)) return true; await page.waitForTimeout(100); } return false; };
const x = re => { const k = [...document.querySelectorAll("button")].find(q => q.getClientRects().length && !q.disabled && new RegExp(re, "i").test(q.textContent.trim())); if (k) k.click(); return !!k; };
const shot = async n => { if (shots) { await page.evaluate(() => { for (const q of S.g) q.render(); }); await page.screenshot({ path: shots + "/harm-split-" + n + ".jpg", type: "jpeg", quality: 88 }); } };
try {
  await page.goto(web.url + "?hook=1&post=0&seed=7"); await page.waitForSelector("#menu .tile"); await page.evaluate(() => window.__rh.splitScreen());
  for (const k of [0, 1]) { for (const v of [1, 0]) { await page.evaluate(([k, v]) => { const q = window.__pads[k].buttons[0]; q.value = v; q.pressed = !!v; }, [k, v]); await page.waitForTimeout(150); } }
  await page.evaluate(t => window.__rh.drive(t), trail); for (const n of [1, 2]) check(await until(n, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText)), "half " + n + " at its Garage"); for (const n of [1, 2]) await half(n, x, "^Ready$");
  for (const n of [1, 2]) if (!check(await until(n, () => window.__rh.game && window.__rh.game.running && [...window.__rh.game.remotes.values()].some(r => r && r.seen), 200000), "half " + n + " on the trail")) throw new Error("no game");
  await page.evaluate(() => {      // the two games stepped by hand, in turn
    const A = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh), g = A.map(a => a.game), rest = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true });
    const S = window.S = { A, g, inp: [rest(), rest()], rest, async run(t, stop) { for (let k = 0, i = 0; k < t && !(stop && stop()); k += 1 / 60) { for (const q of g) { q.tick(1 / 60); q._net(1 / 60); } await Promise.resolve(); if (i++ % 20 === 0) await new Promise(r => setTimeout(r, 0)); } }, them: h => g[h].harm.cars.find(c => c.far),
      sum: c => c && { dead: c.dmg.dead, engine: Math.round(c.dmg.engine), off: Object.keys(c.dmg.parts).filter(k => c.dmg.parts[k] <= 0).sort().join(), flat: c.veh.wheels.map(w => w.gone ? 2 : w.flat ? 1 : 0).join(""), hurt: c.dmg.taken > 0.5, wreck: !!c.wreck } };
    for (let k = 0; k < 2; k++) { g[k]._frame = () => {}; A[k].hooks = { input: () => S.inp[k] }; }
  });
  check(await page.evaluate(async () => { await S.run(1.5); return S.g.every(q => q.harm && !q.harm.on); }), "off to begin with, in both");
  const ram = () => page.evaluate(async () => { S.g[1].veh.place(...(([x, , z]) => { const f = S.g[0].veh.forward([0, 0, 0]); return [x + f[0] * 8, z + f[2] * 8, S.g[0].veh.heading() + Math.PI / 2]; })(S.g[0].veh.p)); await S.run(1); const v = S.g[0].veh, f = v.forward([0, 0, 0]); v.v[0] = f[0] * 15; v.v[2] = f[2] * 15; S.inp[0] = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }; await S.run(1.2); S.inp[0] = S.rest(); await S.run(1.5); return [0, 1].map(h => ({ own: S.sum(S.g[h].harm.me), seen: S.sum(S.them(1 - h)) })); });
  const off = await ram(); check(off.every(q => !q.own.hurt && !q.seen.hurt && !q.own.wreck), "off: a crash into the other leaves no mark");
  check(await page.evaluate(async () => { const a = S.A[0]; a.settings.damage = true; S.g[0].setDamage(true); return S.g[0].harm.on; }), "player 1 turns it on");
  if (!await page.evaluate(() => S.g[1].harm.on)) await page.evaluate(() => { const row = () => S.A[0].sheet.querySelector('.row[data-set="damage"]'); S.g[0].togglePause(); const on = [...row().querySelectorAll("button")].find(b => b.textContent === "On"), no = [...row().querySelectorAll("button")].find(b => b.textContent === "Off"); no.click(); on.click(); S.g[0].togglePause(); });
  check(await page.evaluate(() => S.g[1].harm.on && S.A[1].settings.damage), "and it is on for player 2 as well");
  const same = r => r.every(q => q.own.off === q.seen.off && q.own.flat === q.seen.flat && q.own.dead === q.seen.dead && Math.abs(q.own.engine - q.seen.engine) < 6 && q.own.hurt === q.seen.hurt && q.own.wreck === q.seen.wreck);
  const on = await ram(); check(on.every(q => q.own.hurt), "on: both rigs are hurt", on); check(same(on), "and look the same in both halves"); await shot("hit");
  const fixed = await page.evaluate(async () => { const h = S.g[1].harm; S.g[1].veh.place(S.g[1].veh.p[0] + 4, S.g[1].veh.p[2], 0); await S.run(1); h.hold(true); let saw = false; await S.run(60, () => { if (S.them(0).fix) saw = true; return saw && !h.fix && h.me.dmg.taken === 0; }); h.hold(false); await S.run(1.5); return { saw, own: S.sum(h.me), seen: S.sum(S.them(0)), one: S.sum(S.g[0].harm.me) }; });
  check(fixed.saw && !fixed.own.hurt && !fixed.seen.hurt && !fixed.seen.wreck, "player 2 repairs it all, and player 1 sees it whole again", fixed); check(fixed.one.hurt, "player 1's own rig is still as it was"); await shot("fixed");
} catch (e) { check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); if (bad) { console.log(bad + " split screen damage check(s) failed."); process.exit(1); } console.log("Split screen damage check passed."); process.exit(0);
