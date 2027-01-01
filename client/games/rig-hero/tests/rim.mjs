// node tests/rim.mjs [shots dir]
// A Logitech G920 with its pedals and lever (js/rim.js, rim-drive.js, rim-force.js, gearbox.js), made up: nobody has run this against a real one.
// The reading and the clutch in Node, then a page with a made-up wheel and a made-up motor. Ends "Steering wheel check passed."
import { serve } from "./serve.mjs";
import { rig } from "./track.mjs";
import { ASPHALT } from "../js/surfaces.js";
import { Rim, Teach, rimGas, rimBrake, rimSteer, hat, isRim } from "../js/rim.js";
import { biteOf, BASE_GAS } from "../js/bite.js";
import { padType } from "../js/gamepad.js";
import { SeatPads } from "../js/split.js";
const shots = process.argv[2] || ""; let bad = 0; const ok = (c, what, got) => { if (!c) bad++; console.log((c ? "ok   " : "FAIL ") + what + (got !== undefined ? "  " + JSON.stringify(got) : "")); };
const ID = "Logitech G920 Driving Force Racing Wheel USB (Vendor: 046d Product: c262)", DT = 1 / 60;
const mk = () => ({ id: ID, index: 0, connected: true, mapping: "", axes: [0, 1, 1, 0, 0, 1, 0, 0, 0, 1.2857], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) });
// ---- reading it
{
  const p = mk(), r = new Rim(); p.axes = Array(10).fill(0); let q = r.read(p, {}).rim; ok(q.gas === 0 && q.brake === 0 && q.clutch === 0, "pedals that have not reported count as up");
  p.axes = mk().axes; q = r.read(p, {}); ok(!q.rim.gas && !q.rim.brake && !q.rim.clutch && !q.buttons.some(b => b.pressed), "at rest nothing is pressed");
  p.axes[1] = -1; p.axes[5] = 0; q = r.read(p, {}); ok(q.rim.gas === 1 && Math.abs(q.rim.clutch - 0.5) < 0.02, "pedals over their travel", q.rim);
  p.axes[1] = 1; p.axes[0] = 0.3; ok(Math.abs(r.read(p, { turn: 540 }).axes[0] - 0.5) < 1e-6 && r.read(p, { turn: 270 }).axes[0] === 1, "full lock in the turn that was picked");
  const gears = []; for (const i of [12, 13, 14, 15, 16, 17, 11]) { p.buttons[i].pressed = true; gears.push(r.read(p, {}).rim.gear); p.buttons[i].pressed = false; } ok(gears.join() === "1,2,3,4,5,6,-1", "the lever", gears);
  p.buttons[14].pressed = true; r.read(p, {}); ok(!r.read(p, {}).rim.live && !r.read(p, {}).buttons.some(b => b.pressed), "a lever left in gear is nobody pressing anything");
  const s = new SeatPads(() => [p]); s.poll(); ok(!s.has(1), "nor does it take a seat in split screen"); p.buttons[0].pressed = true; s.poll(); ok(s.has(1), "a button does");
  ok([-1, -0.428, 0.143, 0.714].map(v => Object.keys(hat(v)).filter(k => hat(v)[k]).join()).join() === "up,right,down,left" && !hat(1.2857) && !hat(0) && !hat(undefined), "the D-pad");
  ok(isRim(p) && padType(ID) === "rim" && !isRim({ id: "Xbox 360 Controller (XInput STANDARD GAMEPAD)", mapping: "standard" }), "told from a controller");
  ok(rimGas(0.12) === BASE_GAS && rimGas(1) === 1 && rimBrake(1) === 1 && rimBrake(0.5) > 0.4 && biteOf(0) === 1 && biteOf(1) === 0, "pedal curves");
  ok(rimSteer(0.5, 1, "std") === 0.5 && rimSteer(0.1, 4, "real") === 0.4 && rimSteer(0.1, 4, "easy") === 0.1, "steering ratios");
  // teaching: another wheel, its clutch on axis 3 the other way up
  const a = mk(); a.axes[3] = -1; const T = new Teach("clutch", a); let got = null; for (let i = 0; i < 100 && !got; i++) { a.axes[3] = Math.min(1, -1 + i * 0.1); got = T.step(a, DT); } ok(got && got.a === 3 && got.rest === -1 && got.full === 1, "a pedal taught", got);
  ok(Math.abs(new Rim().read(a, { map: { clutch: got } }).rim.clutch - 1) < 1e-6, "and read"); const G = new Teach("g1", a); G.step(a, DT); a.buttons[9].pressed = true; ok(G.step(a, DT) === 9, "a gear taught");
}
// ---- the gearbox and the clutch
const IN = (d, b = 0) => ({ drive: d, brake: b, steer: 0, reverse: false, handbrake: false });
const go = (v, s, i, f) => { let out = false; for (let t = 0; t < s; t += DT) { v.step(DT, i); for (const e of v.events.splice(0)) if (e.type === "stall") out = e.why; if (f && f()) break; } return out; };
{
  const r = id => { const b = rig(id, ASPHALT, 2).box; b.manual = true; const all = b.gears, top = b.r[all - 1], vr = b.vr(1, 50); b.fit(6); const k = [b.gears, b.r.map(q => b.full.r.indexOf(q) + 1).join(" "), b.r[b.gears - 1] === top && b.vr(1, 50) === vr]; b.fit(0); return [...k, b.gears === all]; };
  const six = { "jeep-wrangler-jl": 6, "ford-bronco": 6, "unimog": 6, "suzuki-jimny": 5, "corvette-zr1x": 6 }; for (const id in six) { const q = r(id); ok(q[0] === six[id] && q[2] && q[3], id + " on a six-gear lever: its gears", q[1]); }
}
{
  const man = (id, real = true) => { const v = rig(id, ASPHALT, 2); go(v, 1, IN(0, 1)); v.launchOn = false; v.box.manual = true; v.box.fit(6); v.box.real = real; v.box.g = 1; return v; };
  let v = man("jeep-wrangler-jl"); v.box.press(1); ok(go(v, 2, IN(0.6)) === false && Math.abs(v.fwdSpeed) < 0.1 && v.box.x > 0.45, "clutch in: it revs and stays put", [v.fwdSpeed, v.box.x]);
  v.box.press(0); const why = go(v, 2, IN(0.6)); ok(!why && v.fwdSpeed > 4, "let out on the gas it goes", v.fwdSpeed);
  v = man("jeep-wrangler-jl"); v.box.press(1); go(v, 0.5, IN(0)); v.box.press(0); ok(go(v, 2, IN(0)) === "clutch" && v.stalled > 0, "dumped with no gas it stalls, and stays stalled");
  v.box.press(1); go(v, 1, IN(0)); ok(!(v.stalled > 0), "clutch in, it runs again");
  for (let c = 1; c > 0; c -= DT / 1.5) { v.box.press(c); go(v, DT, IN(0)); } ok(go(v, 2, IN(0)) === false && v.fwdSpeed > 0.5, "let out slowly on the flat it creeps off", v.fwdSpeed);
  ok(go(v, 3, IN(0, 1)) === "clutch", "braked to a stop in gear it stalls"); v = man("jeep-wrangler-jl"); v.box.press(1); go(v, 0.5, IN(0)); v.box.g = 4; v.box.press(0); ok(go(v, 2, IN(0.4)) === "clutch", "fourth gear from a stop stalls");
  v = man("jeep-wrangler-jl", false); ok(go(v, 2, IN(0)) === false && go(v, 2, IN(0, 1)) === false, "helped, it never stalls");
  v = man("jeep-wrangler-jl", false); go(v, 4, IN(1)); const s0 = v.fwdSpeed; v.box.press(1); go(v, 1, IN(0)); const roll = s0 - v.fwdSpeed; v.box.press(0); const s1 = v.fwdSpeed; go(v, 1, IN(0)); ok(roll < (s1 - v.fwdSpeed) * 0.7, "clutch in takes away the engine braking", [roll, s1 - v.fwdSpeed]);
  // a dump at high revs leaves harder than one at low
  const dump = thr => { const q = man("porsche-gt3-rs"); q.box.press(1); go(q, 1.5, IN(thr)); q.box.press(0); let most = 0; go(q, 0.6, IN(1), () => { most = Math.max(most, q._pull[2]); }); return most; }; const lo = dump(0.1), hi = dump(1); ok(hi > lo + 0.1, "the flywheel's kick", [lo, hi]);
}
// ---- the page
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); page.on("pageerror", e => ok(false, "page error: " + e.message));
await page.addInitScript(([ID, wheel]) => {
  const P = { ...JSON.parse(wheel), id: ID }; window.W = { P, on: true, sent: [], sign: -1, turns: true };
  navigator.getGamepads = () => W.on ? [P, null, null, null] : [null];
  // the motor: HID++ 2.0, feature 0x8123 at place 9, and a rim that turns the way it is pushed (this one the wrong way round)
  const L = new Set(), dev = { vendorId: 0x046d, productId: 0xc262, opened: false, collections: [{ outputReports: [{ reportId: 0x11 }] }], async open() { this.opened = true; }, async close() { this.opened = false; }, addEventListener: (t, f) => L.add(f), removeEventListener: (t, f) => L.delete(f),
    async sendReport(id, d) { d = [...d]; W.sent.push(d); const say = a => setTimeout(() => { const u = new Uint8Array(19); u.set([0xff, d[1], d[2], ...a]); for (const f of L) f({ reportId: 0x11, data: new DataView(u.buffer) }); }, 1);
      if (d[1] === 0) return say(d[3] === 0x81 && d[4] === 0x23 ? [9] : [0]); if (d[2] === 0x21) { const v = (d[9] << 8 | d[10]) << 16 >> 16; W.level = v; if (W.turns) P.axes[0] += W.sign * v / 32767 * 0.05; return say([3]); } say([]); } };
  const hid = { asked: 0, ok: false, async getDevices() { return this.ok ? [dev] : []; }, async requestDevice() { this.asked++; this.ok = true; return [dev]; } }; Object.defineProperty(navigator, "hid", { value: hid }); W.hid = hid;
}, [ID, JSON.stringify(mk())]);
await page.goto(s.url + "?trail=k2&hook=1&rig=jeep-wrangler-jl"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 60000 });
const r = await page.evaluate(async () => {
  const rh = window.__rh, g = rh.game, A = W.P.axes, B = W.P.buttons, out = {}; g.running = false; let t = performance.now() + 1e6; const real = rh.padUI.frame.bind(rh.padUI); rh.padUI.frame = () => {};
  const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 1000 / 60; real(t); if (!g.paused) g.tick(1 / 60); } }, set = (i, v) => { B[i].pressed = !!v; B[i].value = v ? 1 : 0; }, tap = i => { set(i, 1); step(3); set(i, 0); step(2); }, lever = k => { for (const i of [11, 12, 13, 14, 15, 16, 17]) set(i, 0); step(2); if (k) set(k < 0 ? 11 : 11 + k, 1); step(2); }; window.X = { step, set, tap, lever, real };
  const sh = g.hud.shifter, v = g.veh, said = []; const say = g.hud.say; g.hud.say = (q, n) => { said.push(q); return say.call(g.hud, q, n); };
  step(3); out.type = rh.padUI.pads.type; out.start = [sh.on, v.box.gears, rh.padUI.pads.lever]; tap(4); out.paddle = v.box.g; tap(5); out.paddle2 = v.box.g;
  lever(1); out.first = [v.box.g, v.box.gears, rh.padUI.pads.lever, document.querySelectorAll(".sh-slot").length, rh.settings ? 0 : 0]; out.saved = g.settings.pad.rim.shift;
  const tc = v.tc; set(5, 1); step(3); set(5, 0); step(2); out.low = [tc, v.tc, v.box.g]; tap(5); out.back = v.tc;
  A[1] = 0.4; step(90); out.moved = v.fwdSpeed; lever(2); out.second = v.box.g; lever(0); out.neutral = v.box.g; lever(-1); out.revRolling = [v.box.g, said.includes("Stop first.")]; A[1] = 1; A[2] = -1; step(150); out.revStopped = v.box.g; A[2] = 1; lever(0);
  A[0] = 0.3; step(1); out.steer = [g.input.steer, v.lockK]; step(20); out.tires = v.steer; A[0] = 0; step(20); out.centre = g.input.steer;
  g.settings.pad.rim.clutch = "real"; step(2); said.length = 0; lever(1); out.grind = [v.box.g, said.join()]; A[5] = -1; step(3); out.grindIn = v.box.g; A[5] = 1; step(60); out.stall = [v.stalled > 0, said.join()]; A[5] = -1; step(90); out.unstall = !(v.stalled > 0);
  g.settings.pad.rim.clutch = "help"; A[5] = 1; lever(0); rh.padUI._tags(); out.tags = [...document.querySelectorAll(".shifter .pad-tag")].length; out.help = rh.padUI.helpRows().map(q => q.join(" = ")); return out;
});
ok(r.type === "rim" && r.start.join() === "true,8,false", "plugged in: shifting by hand with the paddles", r.start); ok(r.paddle === 2 && r.paddle2 === 1, "paddles change gear", [r.paddle, r.paddle2]);
ok(r.first.slice(0, 4).join() === "1,6,true,8" && r.saved === "h", "the lever takes over with its six gears", r.first); ok(r.low[0] !== "4L" && r.low[1] === "4L" && r.low[2] === 1 && r.back !== "4L", "and the left paddle is 4 Low", [r.low, r.back]);
ok(r.moved > 0.5 && r.second === 2 && r.neutral === 0, "first, second, neutral", [r.moved, r.second, r.neutral]); ok(r.revRolling[0] === 0 && r.revRolling[1] && r.revStopped === -1, "reverse waits for a stop", [r.revRolling, r.revStopped]);
ok(r.steer[0] > 0.49 && r.steer[0] < 0.62 && r.tires > 0.1 && Math.abs(r.centre) < 1e-6, "steering is where the hands are, at once", [r.steer, r.tires]);
ok(r.grind[0] === 0 && /Clutch in first/.test(r.grind[1]) && r.grindIn === 1 && r.stall[0] && /Stalled/.test(r.stall[1]) && r.unstall, "the real clutch", [r.grind, r.stall]); ok(!r.tags && r.help.some(h => /^Lever = /.test(h)), "help lines"); console.log("     " + r.help.join("; "));
if (shots) { await page.evaluate(() => { const g = window.__rh.game; X.lever(3); for (let i = 0; i < 20; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.hud.shifter.frame(); g.render(); g.render(); }); await page.screenshot({ path: shots + "/wheel-drive.png" }); }
// the sheet, teaching it, the motor
await page.evaluate(() => { const rh = window.__rh; rh.game.togglePause(); rh.padUI.sheet(); W.tick = setInterval(() => X.real(performance.now() + 5e6), 16); });
await page.click('.pad-bind[data-id="brake"]'); await page.evaluate(async () => { for (let i = 0; i <= 10; i++) { W.P.axes[6] = -i / 10; await new Promise(q => setTimeout(q, 20)); } }); await page.waitForFunction(() => { const m = window.__rh.game.settings.pad.rim.map; return m && m.brake; }, null, { timeout: 8000 }).catch(() => {});
ok(await page.evaluate(() => { const m = window.__rh.game.settings.pad.rim.map; return !!m && m.brake.a === 6; }), "a pedal taught in the sheet"); await page.getByRole("button", { name: "Standard layout" }).click(); ok(await page.evaluate(() => !window.__rh.game.settings.pad.rim.map), "and put back");
await page.evaluate(() => { W.P.axes[6] = 0; W.P.axes[1] = 0; W.P.axes[0] = 0.1; }); await page.getByRole("button", { name: "Connect the motor" }).click(); await page.getByRole("button", { name: "Hands off, nudge it" }).waitFor({ timeout: 5000 });
ok(await page.evaluate(() => !W.sent.some(d => d[2] === 0x21)), "nothing is pushed before it is asked");
await page.evaluate(() => { W.turns = false; }); await page.getByRole("button", { name: "Hands off, nudge it" }).click(); await page.waitForTimeout(1900); ok(await page.evaluate(() => window.__rh.padUI.pads.force.state === "lost"), "held still, it stays off");
await page.evaluate(() => { W.turns = true; }); await page.getByRole("button", { name: "Hands off, nudge it" }).click(); await page.getByRole("button", { name: "Test again" }).waitFor({ timeout: 5000 }); ok(await page.evaluate(() => window.__rh.game.settings.pad.rim.dir === -1), "it learns which way the motor pulls");
if (shots) { await page.locator("#sheet").evaluate(e => { e.scrollTop = 0; }); await page.screenshot({ path: shots + "/wheel-sheet.png" }); }
const f = await page.evaluate(async () => {
  clearInterval(W.tick); const rh = window.__rh, g = rh.game, v = g.veh, out = {}, wait = ms => new Promise(q => setTimeout(q, ms)); W.turns = false; rh.padUI.sheetOpen = false; rh.closeSheet ? rh.closeSheet() : 0; if (g.paused) g.togglePause(); W.P.axes[1] = 1;
  const run = async (raw, n = 30) => { W.P.axes[0] = raw; for (let i = 0; i < n; i++) { const h = v.m; v.v[0] = -h[6] * 9; v.v[2] = -h[8] * 9; X.step(1); await wait(4); } return W.level; };
  out.right = await run(0.15); out.left = await run(-0.15); out.end = await run(0.75, 20); const d = W.sent.filter(q => q[2] === 0x21); out.len = d[d.length - 1][5] << 8 | d[d.length - 1][6]; out.most = Math.max(...d.map(q => Math.abs((q[9] << 8 | q[10]) << 16 >> 16))) / 32767;
  g.togglePause(); X.step(2); await wait(120); out.paused = W.level; out.stop = W.sent[W.sent.length - 1].slice(0, 5); const n = W.sent.length; X.step(20); await wait(50); out.quiet = W.sent.length - n;
  g.togglePause(); W.on = false; X.step(2); out.gone = [g.paused, v.direct]; if (g.paused) g.togglePause(); X.step(3); out.auto = [g.hud.shifter.on, v.box.gears, v.box.manual]; return out;
});
ok(f.right > 2000 && f.left < -2000, "turned right, it pulls left (this motor is the wrong way round), and the other way about", [f.right, f.left]); ok(f.end > f.right, "the end of the steering can be felt", f.end); ok(f.len === 250 && f.most <= 0.86, "each push fades by itself, and none is too strong", [f.len, f.most]);
ok(f.paused === 0 && f.stop[2] === 0x31 && f.quiet === 0, "a pause lets go", [f.paused, f.stop, f.quiet]); ok(f.auto.join() === "false,8,false", "unplugged, the gearbox is as it was", [f.gone, f.auto]);
await b.close(); await s.close?.(); if (bad) { console.log(bad + " failed"); process.exit(1); } console.log("Steering wheel check passed."); process.exit(0);
