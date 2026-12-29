// node tests/gamepad.mjs [shots dir]
// Controllers, with made-up pads fed to the page: a DualSense (triggers with travel), a Switch Pro (triggers that are
// on or off) and an Xbox pad. Checks the pedal and steering feel, every button, the rig wheel, the menus, the
// Controller sheet and a window that refuses controllers. Prints "Gamepad check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const shots = process.argv[2] || "";
const s = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const fails = []; const ok = (cond, what, got) => { if (!cond) fails.push(what + (got !== undefined ? " (got " + JSON.stringify(got) + ")" : "")); };
const FAKE = () => {
  const mk = (id, index) => ({ id, index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { effects: ["dual-rumble"], calls: [], playEffect(type, o) { this.calls.push([type, o]); return Promise.resolve("complete"); } } });
  window.__fake = { pads: [null, null, null, null], mk, block: false,
    add(id) { const p = mk(id, 0); this.pads[0] = p; return p; },
    set(i, v) { const x = this.pads[0].buttons[i]; x.value = v; x.pressed = v >= 30 / 255;      // as Chrome does it: "pressed" from an eighth of the pull
      } };
  navigator.getGamepads = () => { if (window.__fake.block) throw new DOMException("no", "SecurityError"); return window.__fake.pads; };
};
// in the page: n frames of 1/60 s, the controller read and the rig stepped on the same made-up clock
const HELP = () => {
  const rh = window.__rh, F = window.__fake; let t = performance.now() + 1e6;
  window.T = {
    step(n = 1, tick = true) { const g = rh.game; for (let i = 0; i < n; i++) { t += 1000 / 60; rh.padUI.frame(t); if (tick && g && !g.paused) g.tick(1 / 60); } },
    tap(i, hold = 3) { F.set(i, 1); this.step(hold); F.set(i, 0); this.step(2); },
    mph() { return rh.game.veh.fwdSpeed * 2.237; },
    settle() { const g = rh.game; F.pads[0].axes = [0, 0, 0, 0]; for (let i = 0; i < 17; i++) F.set(i, 0); g._spawn(g.s); g.input.reverse = false; g.input.steer = 0; this.step(60); },
  };
};
async function open(q, vp, mobile) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage(); page.on("pageerror", e => fails.push("page error: " + e.message));
  await page.addInitScript(FAKE); await page.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", '{"stock":false}'); });      // the full off-road kit: every control there is to reach
  await page.goto(s.url + q);
  if (q.includes("trail=")) { await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 }); await page.evaluate(() => { window.__rh.game.running = false; }); }
  else await page.waitForFunction(() => window.__rh && document.querySelector("#menu button"), null, { timeout: 60000 });
  await page.evaluate(HELP);
  return page;
}
const shot = async (page, name) => { if (shots) { await page.evaluate(() => { const g = window.__rh.game; if (g) { for (let i = 0; i < 20; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); g.render(); } }); await page.screenshot({ path: shots + "/" + name + ".png" }); } };

// ---------------------------------------------------------------- 1. the curves on their own
{
  const m = await import("../js/gamepad.js"), ph = await import("../js/physics.js");
  ok(m.gasCurve(0) === 0 && m.gasCurve(1) === 1, "gas curve ends");
  ok(Math.abs(m.gasCurve(m.PACE_ZONE) - ph.BASE_GAS) < 1e-9, "the pace zone ends on the pedal's first touch");
  let mono = true; for (let i = 1; i <= 100; i++) if (m.gasCurve(i / 100) <= m.gasCurve((i - 1) / 100)) mono = false; ok(mono, "gas rises all the way down the trigger");
  ok(m.gasCurve(0.6, "soft") < m.gasCurve(0.6) && m.gasCurve(0.6) < m.gasCurve(0.6, "direct"), "throttle feel settings differ");
  ok(m.brakeCurve(0.5) > 0.3 && m.brakeCurve(0.5) < 0.4, "half the brake trigger is a third of the brakes", m.brakeCurve(0.5));
  ok(m.travel(0.03) === 0 && m.travel(0.97) === 1, "trigger slack at both ends");
  ok(m.pull({ value: 0.3, pressed: true }) === 0.3 && m.pull({ value: 0, pressed: true }) === 1 && m.pull({ value: 1, pressed: true }) === 1 && m.pull(undefined) === 0, "a trigger marked pressed is read by how far it is pulled");
  const deg = (d, r = 1) => m.steerAxis(r * Math.cos(d * Math.PI / 180), r * Math.sin(d * Math.PI / 180), 0.08);
  ok(deg(0) === 1 && deg(25) === 1 && deg(-25) === 1 && deg(180) === -1 && deg(30) > 0.97, "stick hard over, a bit up or down: full lock", [deg(25), deg(30)]);
  ok(Math.abs(deg(0, 0.4) - m.stickAxis(0.4, 0)) < 0.02 && m.steerAxis(0.05, 0.05, 0.08) === 0, "the middle of the stick is as it was", deg(0, 0.4));
  ok(m.gasCurve(0.5, "std", true) < 0.8 * m.gasCurve(0.5) && m.gasCurve(1, "std", true) === 1 && m.gasCurve(m.PACE_ZONE, "std", true) === m.gasCurve(m.PACE_ZONE), "low range: a finer pull, the same ends", m.gasCurve(0.5, "std", true));
  ok(m.stickAxis(0.05, 0.05) === 0 && Math.abs(m.stickAxis(1, 0) - 1) < 1e-9 && m.stickAxis(0.5, 0) > 0.4, "stick dead centre");
  const T = { "DualSense Wireless Controller Extended Gamepad": "ps", "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)": "ps", "Pro Controller Extended Gamepad": "switch", "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)": "switch", "Xbox Wireless Controller Extended Gamepad": "xbox", "Backbone One": "pad", "Joy-Con (L/R)": "switch", "DUALSHOCK 4 Wireless Controller": "ps" };
  for (const id in T) ok(m.padType(id) === T[id], "controller named " + id, m.padType(id));
  { const P = new m.Pads({ pad: { map: { crawl: 3, camera: 15 } } }), Q = new m.Pads({ pad: { map: { down: 2, winch: 4 } } }); ok(P.button("terrain") === 3 && P.button("camera") === 15 && P.cfg.map.crawl === undefined, "a saved layout: terrain takes the button trail control was given", P.cfg.map); ok(Q.button("down") === 2 && Q.button("winch") === 4 && Q.button("terrain") === 15, "other saved buttons stay", Q.cfg.map); }
  ok(m.labelsFor("ps")[7] === "R2" && m.labelsFor("switch")[7] === "ZR" && m.labelsFor("xbox")[7] === "RT", "trigger names");
}

// ---------------------------------------------------------------- 2. driving with a DualSense
{
  const page = await open("?trail=k2&hook=1", { width: 1280, height: 720 });
  const r = await page.evaluate(() => {
    const rh = window.__rh, g = rh.game, F = window.__fake, P = rh.padUI.pads, out = {};
    F.add("DualSense Wireless Controller Extended Gamepad"); T.tap(0);
    out.type = P.type; out.body = document.body.classList.contains("pad"); out.toast = rh.padUI.toast.textContent;
    g.setTC("4H"); T.settle();
    // a light pull: the pace, and no more
    F.set(7, 0.16); T.step(600); out.lightGas = P.gas; out.lightMph = T.mph();
    F.set(7, 0.5); T.step(1); out.halfGas = P.gas; T.step(360); out.halfMph = T.mph();
    F.set(7, 1); T.step(240); out.fullMph = T.mph(); out.fullGas = P.gas; out.digital = P.digital;
    // rumble while it works
    out.rumbles = F.pads[0].vibrationActuator.calls.length; out.rumbleMax = Math.max(...F.pads[0].vibrationActuator.calls.map(c => c[1].weakMagnitude));
    // brake: half a trigger slows it gently, the whole trigger stops it
    F.set(7, 0); F.set(6, 0.5); T.step(1); out.halfBrake = g.inp.brake; const v0 = T.mph(); T.step(30); out.gentle = v0 - T.mph();
    F.set(6, 1); T.step(1); out.fullBrake = g.inp.brake; for (let i = 0; i < 900 && T.mph() > 0.5; i++) T.step(1); out.stopped = Math.abs(T.mph());
    // still on the brake at a stop: reverse
    T.step(120); out.revMph = T.mph(); out.reverse = g.inp.reverse; F.set(6, 0); F.set(7, 0.6); T.step(200); out.fwdAgain = T.mph() > 0.5 && !g.inp.reverse; F.set(7, 0); T.settle();
    // every part of the pull is its own amount, for both pedals
    out.sweep = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map(k => { F.set(7, k); F.set(6, k); T.step(1); return [P.gas, P.brake]; }); T.settle();
    // turn assist: L3, the stick hard over with the thumb a little high. A smaller circle, and a word when it is too fast for it
    { g.setTC("4H"); g.veh.frontLock = g.veh.rearLock = false; if (g.veh.turnAssist) T.tap(10); T.tap(10); out.taOn = g.veh.turnAssist; F.pads[0].axes = [Math.cos(0.45), -Math.sin(0.45), 0, 0]; F.set(7, 0.2); let k = 0; for (let i = 0; i < 150; i++) { T.step(1); k = Math.max(k, g.veh.pivotK); } out.pivot = k; out.taSteer = g.input.steer;
      const said = [], say = g.hud.say; g.hud.say = (t, n) => { said.push(t); return say.call(g.hud, t, n); }; const ms = g.veh.v; for (let i = 0; i < 60; i++) { const h = g.veh.m; ms[0] = -h[6] * 8; ms[2] = -h[8] * 8; T.step(1); } g.hud.say = say; out.taSaid = said.filter(t => /Turn assist is waiting/.test(t)).length; T.tap(10); out.taOff = !g.veh.turnAssist; T.settle(); }
    // steering: the wheel follows the stick, quickly but not in one frame, and comes back faster than it went
    F.pads[0].axes[0] = 1; T.step(1); out.steer1 = g.input.steer; T.step(3); out.steer4 = g.input.steer; T.step(30); out.steerEnd = g.input.steer;
    F.pads[0].axes[0] = 0; T.step(4); out.back4 = out.steerEnd - g.input.steer; T.step(20); out.centre = g.input.steer;
    F.pads[0].axes[0] = 0.06; T.step(10); out.deadSteer = g.input.steer; F.pads[0].axes[0] = 0;
    // buttons
    const v = g.veh; out.b = {};
    T.tap(12); out.b.front = v.frontLock; T.tap(12); out.b.frontOff = !v.frontLock;
    T.tap(13); out.b.rear = v.rearLock; T.tap(13);
    T.tap(14); out.b.sway = v.sway; T.tap(14);
    T.tap(4); out.b.low = v.tc; { const it = rh.padUI._items().find(i => /(Trail|Crawl) Control/.test(i.label)); if (it) it.run(); out.b.crawl = !!v.crawl; out.b.pace = rh.padUI._items().map(i => i.label).join(); if (it) it.run(); } T.tap(4);
    { const seen = [v.mode]; for (let i = 0; i < 5; i++) { T.tap(15); seen.push(v.mode); } out.b.modes = seen; rh.padUI._tags(); out.b.tagMode = [...document.querySelectorAll(".d-mode .pad-tag")].map(t => t.textContent + (t.parentNode.getAttribute("aria-checked") === "true")).join(); } out.b.high = v.tc;
    g.setTC("2H"); T.tap(4); out.b.low2 = v.tc; T.tap(4); out.b.two = v.tc; g.setTC("4H");
    { const p0 = v.pressure; T.tap(5); T.step(400); out.b.air = v.pressure - p0; out.b.airTc = v.tc; g.setPressure(p0); T.step(400); }
    { const said = [], say = g.hud.say; g.hud.say = (t, n) => { said.push(t); return say.call(g.hud, t, n); }; F.set(7, 0.5); T.step(120); T.tap(4); g.hud.say = say; out.b.fast = [v.tc, said.some(t => /Slow to a crawl/.test(t))]; T.settle(); }
    const c0 = g.cam; T.tap(3); out.b.cam = g.cam !== c0; g.cam = 0;
    F.set(0, 1); T.step(3); out.b.hand = g.inp.handbrake; F.set(0, 0); T.step(2);
    F.set(11, 1); T.step(2); out.b.back = g.lookBack; F.set(11, 0); T.step(2); out.b.backOff = !g.lookBack;
    F.pads[0].axes[2] = 1; T.step(20); out.b.orbit = g.orbit; F.pads[0].axes[2] = 0; F.pads[0].axes[3] = -1; T.step(10); out.b.pitch = g.camPitch; out.b.noStickGas = P.gas; F.pads[0].axes[3] = 0; T.step(5);
    // prompts on the keys
    out.tags = [...document.querySelectorAll("#hud .pad-tag")].map(t => t.textContent).join(" ");
    // manual: the bumpers change gear
    if (g.hud.shifter.el) { g.hud.shifter.set(true, true); T.step(2); const g0 = v.box.g; T.tap(5); out.b.gearUp = v.box.g - g0; T.tap(4); out.b.gearDown = v.box.g - g0; g.hud.shifter.set(false, true); out.b.tcAfter = v.tc; }
    { rh.padUI._tags(); const t = s => (document.querySelector(s + " .pad-tag") || {}).textContent; out.b.tagLow = t(".d-tc"); out.b.tagAir = t(".d-psi"); if (g.hud.shifter.el) { g.hud.shifter.set(true, true); T.step(2); out.b.tagMan = [t(".d-tc") || "", t(".shifter")]; g.hud.shifter.set(false, true); T.step(2); } }
    // the rig wheel: hold, point, let go
    T.settle(); g.setTC("4H"); T.step(2);
    F.set(8, 1); T.step(30); out.wheelOpen = !!rh.padUI.wheel; out.wheelItems = rh.padUI.wheel.items.map(i => i.label);
    const n = out.wheelItems.length, at = k => { const a = k / n * Math.PI * 2; F.pads[0].axes[2] = Math.sin(a); F.pads[0].axes[3] = -Math.cos(a); };
    at(2); T.step(3); out.wheelPick = rh.padUI.wheel.items[rh.padUI.wheel.pick].label; out.wheelCam = g.orbit;
    return out;
  });
  await shot(page, "wheel-desktop");
  const r2 = await page.evaluate(() => {
    const rh = window.__rh, g = rh.game, F = window.__fake, out = {}, o0 = g.orbit;
    T.step(10); out.orbitHeld = Math.abs(g.orbit) <= Math.abs(o0) + 1e-6;
    F.set(8, 0); T.step(2); F.pads[0].axes[2] = F.pads[0].axes[3] = 0; T.step(2); out.tc = g.veh.tc; out.closed = !rh.padUI.wheel;
    // a short tap leaves it open: step with the D-pad, pick with the cross
    T.tap(8, 4); out.sticky = !!(rh.padUI.wheel && rh.padUI.wheel.sticky); T.tap(15); out.stickyPick = rh.padUI.wheel.items[rh.padUI.wheel.pick].label; const fl = g.veh.frontLock; T.tap(12); out.noLockerBehind = g.veh.frontLock === fl; T.tap(15); T.tap(0); out.stickyTc = g.veh.tc; out.stickyClosed = !rh.padUI.wheel;
    T.tap(8, 4); T.tap(1); out.cancelled = !rh.padUI.wheel && g.veh.tc === out.stickyTc;
    // pause and back
    T.tap(9); out.paused = g.paused && !rh.sheet.hidden; out.help = (document.querySelector(".pad-help") || {}).textContent || ""; T.step(5, false);
    out.quiet = F.pads[0].vibrationActuator.calls.slice(-1)[0][1].strongMagnitude;
    T.tap(13); T.tap(13); out.focus = document.activeElement && document.activeElement.textContent;
    T.tap(1); out.resumed = !g.paused && rh.sheet.hidden;
    return out;
  });
  ok(r.type === "ps" && r.body, "DualSense seen and the page switched to controller prompts", [r.type, r.body]);
  ok(/PlayStation/.test(r.toast), "connect note", r.toast);
  ok(r.lightGas > 0.05 && r.lightGas < 0.18, "a light pull stays inside the pace zone", r.lightGas);
  ok(r.lightMph > 4 && r.lightMph < 10.8, "a light pull holds a pace under 10 mph in high range", r.lightMph);
  ok(r.halfGas > 0.3 && r.halfGas < 0.62, "half the trigger is part throttle", r.halfGas);
  ok(r.halfMph > r.lightMph + 4, "half the trigger is faster than the pace", [r.lightMph, r.halfMph]);
  ok(r.fullGas === 1 && r.fullMph > r.halfMph, "the whole trigger is full throttle", [r.fullGas, r.halfMph, r.fullMph]);
  ok(!r.digital, "a DualSense trigger is read as having travel");
  ok(r.rumbles > 5 && r.rumbleMax > 0.03 && r.rumbleMax <= 1, "rumble ran while driving", [r.rumbles, r.rumbleMax]);
  ok(r.halfBrake > 0.25 && r.halfBrake < 0.45 && r.fullBrake === 1, "brake follows the trigger", [r.halfBrake, r.fullBrake]);
  ok(r.gentle > 0.2 && r.stopped < 1, "half brake slows, full brake stops", [r.gentle, r.stopped]);
  ok(r.reverse && r.revMph < -0.5, "holding the brake at a stop backs up", r.revMph); ok(r.fwdAgain, "gas goes forward again");
  ok(r.steer1 > 0.05 && r.steer1 < 0.3 && r.steer4 < 0.8 && r.steerEnd > 0.97, "the wheel follows the stick over a few frames", [r.steer1, r.steer4, r.steerEnd]);
  ok(r.back4 > 0.6 && Math.abs(r.centre) < 0.01, "the wheel centres faster than it turns", [r.back4, r.centre]);
  ok(r.sweep.every(([a, b], i) => a < 1 && b < 1 && (!i || a > r.sweep[i - 1][0] + 0.03 && b > r.sweep[i - 1][1] + 0.03)), "gas and brake grow with every bit of the pull", r.sweep);
  ok(r.taOn && r.taOff && r.taSteer > 0.97 && r.pivot > 0.95, "L3 switches turn assist and the stick reaches all of it", [r.taOn, r.taSteer, r.pivot, r.taOff]); ok(r.taSaid === 1, "too fast for turn assist: said once", r.taSaid);
  ok(r.deadSteer === 0, "stick dead centre while driving", r.deadSteer);
  const B = r.b;
  ok(B.front && B.frontOff, "D-pad up: front locker"); ok(B.rear, "D-pad down: rear locker"); ok(B.sway, "D-pad left: sway bar");
  ok(B.low === "4L" && B.crawl && /Control,Pace \u2212,Pace \+/.test(B.pace), "L1 to 4 Low; trail control on the rig wheel, beside its pace", [B.low, B.crawl, B.pace]);
  ok(new Set(B.modes).size === 5 && B.modes[0] === B.modes[5] && B.tagMode === "\u2192true", "D-pad right steps through the terrain modes, and is marked on the one in use", [B.modes, B.tagMode]); ok(B.high === "4H" && B.low2 === "4L" && B.two === "2H", "L1 again goes back to the range it came from", [B.high, B.low2, B.two]);
  ok(B.air === 1 && B.airTc === "4H", "R1 airs the tires down a step", [B.air, B.airTc]); ok(B.fast[0] === "4H" && B.fast[1], "too fast for 4 Low: it says so", B.fast);
  ok(B.tagLow === "L1" && B.tagAir === "R1" && B.tagMan && !B.tagMan[0] && B.tagMan[1] === "L1 R1", "the bumpers are marked on the keys they work, and on the shifter in manual", [B.tagLow, B.tagAir, B.tagMan]);
  ok(B.tcAfter === "4H", "in manual the bumpers leave the range alone", B.tcAfter);
  ok(B.cam, "triangle: camera"); ok(B.hand, "cross: handbrake"); ok(B.back && B.backOff, "R3: look behind");
  ok(B.orbit > 0.3 && B.pitch < -0.05 && B.noStickGas === 0, "right stick looks around and is not a pedal on a DualSense", [B.orbit, B.pitch, B.noStickGas]);
  ok(B.gearUp === 1 && B.gearDown === 0, "bumpers change gear in manual", [B.gearUp, B.gearDown]);
  ok(/Create/.test(r.tags) && /\u2191/.test(r.tags) && /\u2193/.test(r.tags), "button prompts on the keys", r.tags);
  ok(r.wheelOpen && r.wheelItems.slice(0, 3).join() === "2H,4H,4L" && r.wheelItems.length >= 6, "rig wheel opens with the ranges and the gear keys", r.wheelItems);
  ok(r.wheelPick === "4L" && r2.tc === "4L" && r2.closed, "point at 4L and let go", [r.wheelPick, r2.tc]); ok(r2.orbitHeld, "the camera holds still while the wheel has the stick");
  ok(r2.sticky && r2.stickyPick === "4H" && r2.noLockerBehind && r2.stickyTc === "4H" && r2.stickyClosed, "a tap leaves the wheel open for the D-pad", r2);
  ok(r2.cancelled, "circle closes the wheel with nothing picked");
  ok(r2.paused && /Steer/.test(r2.help) && /R2/.test(r2.help), "Options pauses and the sheet shows the layout", r2.help.slice(0, 60)); ok(r2.quiet === 0, "rumble stops when paused", r2.quiet);
  ok(r2.focus, "D-pad moves through the pause sheet", r2.focus); ok(r2.resumed, "circle resumes");
  await page.context().close();
}

// ---------------------------------------------------------------- 3. a Switch Pro on a phone
{
  const page = await open("?trail=t34&hook=1", { width: 393, height: 852 }, true);
  const r = await page.evaluate(() => {
    const rh = window.__rh, g = rh.game, F = window.__fake, P = rh.padUI.pads, out = {};
    out.touchBefore = getComputedStyle(document.querySelector(".pedals")).display;
    F.add("Pro Controller Extended Gamepad"); T.tap(2);
    out.type = P.type; out.digital = P.digital; out.sticks = P.stickPedals; out.touchAfter = getComputedStyle(document.querySelector(".pedals")).display; out.steerPad = getComputedStyle(document.querySelector(".steer")).display;
    g.setTC("4H"); T.settle();
    // ZR is a switch: a press is the pace at once, held it builds, let go it drops
    F.set(7, 1); T.step(1); out.press = P.gas; T.step(12); out.early = P.gas; T.step(80); out.held = P.gas; F.set(7, 0); T.step(30); out.released = P.gas;
    // feathering it holds a part throttle
    let sum = 0, n = 0; for (let i = 0; i < 40; i++) { F.set(7, i % 2 ? 0 : 1); for (let k = 0; k < (i % 2 ? 5 : 9); k++) { T.step(1); if (i > 10) { sum += P.gas; n++; } } } F.set(7, 0); out.feather = sum / n; T.settle();
    // the right stick is the pedal, as far as it is pushed
    F.pads[0].axes[3] = -0.2; T.step(2); out.stickLight = P.gas; F.pads[0].axes[3] = -0.6; T.step(2); out.stickHalf = P.gas; F.pads[0].axes[3] = -1; T.step(2); out.stickFull = P.gas; T.step(240); out.mph = T.mph();
    F.pads[0].axes[3] = 0.6; T.step(2); out.stickBrake = P.brake; out.noPitch = g.camPitch === 0; F.pads[0].axes[3] = 1; T.step(300); out.stopped = Math.abs(T.mph()) < 1 || g.inp.reverse; F.pads[0].axes[3] = 0; T.settle();
    out.tags = [...document.querySelectorAll("#hud .pad-tag")].map(t => t.textContent).join(" ");
    // on a Switch pad A (the right-hand button) says yes
    T.tap(9); T.step(3, false); out.paused = g.paused; T.tap(13); T.tap(1); out.afterA = [g.paused, rh.sheet.hidden]; if (g.paused) g.togglePause();
    T.settle(); F.set(8, 1); T.step(30); F.pads[0].axes[2] = 1; T.step(3);
    return out;
  });
  await shot(page, "wheel-phone");
  const r2 = await page.evaluate(() => {
    const rh = window.__rh, g = rh.game, F = window.__fake, P = rh.padUI.pads, out = {};
    out.noGasFromWheel = P.gas; F.pads[0].axes[2] = 0; T.step(1); F.set(1, 0); T.tap(0); F.set(8, 0); T.step(3); out.closed = !rh.padUI.wheel;
    // items of the wheel stay on the screen
    T.tap(8, 4); const w = rh.padUI.wheel; out.inside = [...w.root.querySelectorAll(".pw-item")].every(e => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; }); T.tap(0);
    // a touch hands the screen back
    return out;
  });
  await page.touchscreen.tap(200, 300);
  const back = await page.evaluate(() => getComputedStyle(document.querySelector(".pedals")).display);
  // the Controller sheet
  const r3 = await page.evaluate(() => {
    const rh = window.__rh, g = rh.game, F = window.__fake, P = rh.padUI.pads, out = {};
    T.tap(9); T.step(2, false); rh.padUI.sheet(); F.pads[0].axes[0] = 0.5; T.step(3, false);
    out.status = rh.padUI.status.textContent; out.meter = rh.padUI.mS.lastChild.textContent; F.pads[0].axes[0] = 0;
    // give the camera the left bumper
    const row = [...document.querySelectorAll(".pad-bind")].find(b => /^Camera/.test(b.textContent)); row.click(); for (let i = 0; i < 20; i++) T.step(1, false); T.tap(4); T.step(2, false);
    out.cam = P.button("camera"); out.down = P.button("down"); out.saved = JSON.parse(localStorage.getItem("rig-hero-v1")).settings.pad.map;
    out.fits = [...document.querySelectorAll("#sheet .pad-bind, #sheet .row, #sheet .pad-meter")].every(e => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 0.5; });
    return out;
  });
  await shot(page, "sheet-phone");
  const r4 = await page.evaluate(() => { const rh = window.__rh, P = rh.padUI.pads; [...document.querySelectorAll("#sheet button")].find(b => b.textContent === "Standard layout").click(); const out = { cam: P.button("camera") }; [...document.querySelectorAll("#sheet button")].find(b => b.textContent === "Done").click(); out.pausedSheet = /Paused/.test(rh.sheet.textContent); rh.game.togglePause(); return out; });
  ok(r.touchBefore !== "none" && r.touchAfter === "none" && r.steerPad === "none", "touch pedals and steering pad step aside for the controller", [r.touchBefore, r.touchAfter]);
  ok(back !== "none", "a touch brings the touch controls back", back);
  ok(r.type === "switch" && r.digital && r.sticks, "Switch Pro: triggers known to be on or off, right stick set as the pedal", [r.type, r.digital, r.sticks]);
  ok(Math.abs(r.press - 0.18) < 0.01, "ZR pressed: the pace at once", r.press); ok(r.early > r.press && r.early < 0.6 && r.held === 1, "ZR held: builds to full", [r.early, r.held]); ok(r.released === 0, "ZR let go: off", r.released);
  ok(r.feather > 0.15 && r.feather < 0.6, "feathering ZR holds part throttle", r.feather);
  ok(r.stickLight > 0 && r.stickLight < 0.18 && r.stickHalf > 0.3 && r.stickHalf < 0.7 && r.stickFull === 1 && r.mph > 15, "right stick forward is gas, as far as it is pushed", [r.stickLight, r.stickHalf, r.stickFull, r.mph]);
  ok(r.stickBrake > 0.2 && r.stickBrake < 0.6 && r.stopped && r.noPitch, "right stick back is brake", [r.stickBrake, r.stopped, r.noPitch]);
  ok(/ZL|ZR|\u2191/.test(r.tags) && /\u2212/.test(r.tags), "Switch names on the prompts", r.tags);
  ok(r.paused && r.afterA[0] === false, "+ pauses, A picks Resume", r.afterA);
  ok(r2.noGasFromWheel === 0 && r2.closed && r2.inside, "the wheel takes the stick from the pedals, and fits a phone", r2);
  ok(/Switch Pro/.test(r3.status) && /on or off/.test(r3.status) && r3.meter !== "0%", "Controller sheet names the pad and shows the stick live", [r3.status, r3.meter]);
  ok(r3.cam === 4 && r3.down === 3 && r3.saved.camera === 4, "a button can be given to another control, and they trade places", r3); ok(r3.fits, "Controller sheet fits a phone");
  ok(r4.cam === 3 && r4.pausedSheet, "Standard layout puts it back; Done returns to the pause sheet", r4);
  await page.context().close();
}

// ---------------------------------------------------------------- 3b. rigs with weapons: the lighter on the left bumper, the heavier on the right
for (const [rig, light, heavy] of [["tumbler", "cannons", "rocket"], ["m1-abrams", "coax", "shell"], ["aston-db5", "minis", "mine"]]) {
  const page = await open("?trail=k2&hook=1&rig=" + rig, { width: 852, height: 393 });
  const r = await page.evaluate(() => {
    const rh = window.__rh, g = rh.game, F = window.__fake, S = g.sight, out = {}, ids = S.list.map(w => w.id); F.add("Xbox Wireless Controller"); T.tap(0); T.step(5);
    const pressed = []; S.list.forEach(w => { const p = w.press; w.press = () => { pressed.push(w.id); p(); }; }); const tc = g.veh.tc, psi = g.veh.pressure;
    F.set(4, 1); T.step(60); const m = g.veh.mags[ids[1]]; out.n60 = m.n; T.step(60); out.n120 = m.n; F.set(4, 0); T.step(30); const n = m.n; T.step(60); out.stops = m.n === n; out.left = pressed.join(); pressed.length = 0;
    T.tap(5); T.step(2); out.right = pressed.join(); pressed.length = 0; out.same = g.veh.tc === tc && Math.abs(g.veh.pressure - psi) < 0.01; rh.padUI._tags(); out.tags = S.list.map(w => (w.key.querySelector(".pad-tag") || {}).textContent).join();
    out.wheel = rh.padUI._items().map(i => i.label).join(); out.help = rh.padUI.helpRows().map(q => q.join(" ")).join("; ");
    if (g.hud.shifter && g.hud.shifter.el) { g.hud.shifter.set(true, true); T.step(2); const g0 = g.veh.box.g; T.tap(5); out.gear = g.veh.box.g - g0; out.none = pressed.join(); T.tap(1); T.step(2); out.special = pressed.join(); const B = S.buttons(); out.lost = S.list.filter((w, i) => !Object.values(B).includes(i) && !rh.padUI._items().some(q => q.label === w.name)).length; g.hud.shifter.set(false, true); }
    return out;
  });
  ok(r.left === light && r.n60 > r.n120 && r.stops, rig + ": the left bumper fires the lighter weapon for as long as it is held", [r.left, r.n60, r.n120]); ok(r.right === heavy && r.same, rig + ": the right bumper the heavier, and neither touches the range or the tires", r.right); ok(r.tags === "RB,LB", rig + ": marked on their keys", r.tags);
  if (rig !== "m1-abrams") ok(/4L/.test(r.wheel) && /Tires/.test(r.wheel), rig + ": 4 Low and tire pressure are on the rig wheel", r.wheel); if (r.gear !== undefined) ok(r.gear === 1 && !r.none && r.special === heavy && !r.lost, rig + ": in manual the bumpers change gear, and both weapons can still be reached", [r.gear, r.none, r.special, r.lost]); console.log("       " + r.help);
  await page.context().close();
}

// ---------------------------------------------------------------- 4. menus with an Xbox pad, an unknown pad's triggers, and a window that refuses
{
  const page = await open("?hook=1", { width: 393, height: 852 }, true);
  const r = await page.evaluate(() => {
    const rh = window.__rh, F = window.__fake, P = rh.padUI.pads, out = {};
    F.add("Xbox Wireless Controller Extended Gamepad"); T.tap(12, 3); T.tap(13);
    // the things around the camp lie every way from the Drive key, so every key is to be got to from it, by some way of up, down, left and right
    const all = [...rh.menu.querySelectorAll("button")].filter(b => b.getClientRects().length), seen = new Set([rh.menu.querySelector(".home-drive")]); out.held = rh.menu.contains(document.activeElement);
    for (const b of seen) for (const d of [12, 13, 14, 15]) { b.focus(); T.tap(d); if (rh.menu.contains(document.activeElement)) seen.add(document.activeElement); } out.missed = all.filter(b => !seen.has(b)).map(b => b.textContent); out.reach = seen.size;
    const sc = rh.menu.scrollTop; out.scrolled = sc > 0 || rh.menu.scrollHeight <= rh.menu.clientHeight + 4;
    const fr = document.activeElement.getBoundingClientRect(); out.inView = fr.top >= -1 && fr.bottom <= innerHeight + 1;
    // held: it repeats
    rh.menu.querySelector('.ways-key').focus(); const a0 = document.activeElement; T.step(2, false); F.set(12, 1); T.step(60, false); F.set(12, 0); T.step(2, false); out.repeat = document.activeElement !== a0;
    // settings, then B backs out
    rh.settingsSheet(); T.step(2, false); T.tap(13); out.inSheet = rh.sheet.contains(document.activeElement); T.tap(1); out.sheetClosed = rh.sheet.hidden;
    // an unknown pad whose triggers only ever read 0 or 1 is taken for a switch after two presses
    F.add("Generic USB Joystick"); T.tap(0); out.before = P.digital; F.set(7, 1); T.step(5, false); F.set(7, 0); T.step(5, false); F.set(7, 1); T.step(5, false); F.set(7, 0); T.step(5, false); out.after = P.digital; out.gtype = P.type;
    // gone
    F.pads[0] = null; T.step(3, false); out.gone = !P.connected;
    // a window that refuses controllers: nothing breaks, and the sheet says so
    F.block = true; P.ok = true; T.step(3, false); rh.padUI.sheet(); T.step(2, false); out.blocked = rh.padUI.status.textContent;
    return out;
  });
  ok(r.held && !r.missed.length && r.reach >= 7 && r.inView && r.scrolled, "the D-pad walks the home screen and keeps the focus in view", r); ok(r.repeat, "a held D-pad repeats");
  ok(r.inSheet && r.sheetClosed, "B closes a sheet", [r.inSheet, r.sheetClosed]);
  ok(!r.before && r.after && r.gtype === "pad", "on-or-off triggers are found out on an unknown pad", [r.before, r.after]);
  ok(r.gone, "unplugged"); ok(/does not pass controllers/.test(r.blocked), "a refusing window is reported, not crashed on", r.blocked);
  await page.context().close();
}
// ---------------------------------------------------------------- Stock capability: the pad offers only what the rig has
{
  const look = async (rig, stock) => { const page = await open("?trail=k2&hook=1&rig=" + rig + "&gear=winch" + (stock ? ",stock" : ""), { width: 1280, height: 720 });
    const r = await page.evaluate(() => { const rh = window.__rh, g = rh.game, out = {}; window.__fake.add("DualSense Wireless Controller Extended Gamepad"); T.tap(0);
      out.items = rh.padUI._items().map(i => i.label); out.start = g.veh.tc; T.step(30); rh.padUI._drive("down"); out.down = g.veh.tc; rh.padUI._drive("down"); out.back = g.veh.tc; rh.padUI._tags(); out.lowTag = !!document.querySelector(".d-tc .pad-tag"); return out; });
    await page.context().close(); return r; };
  const has = (r, l) => r.items.indexOf(l) >= 0, full = await look("aston-db5"), db5 = await look("aston-db5", true), jeep = await look("jeep-wrangler-jl", true);
  ok(["2H", "4H", "4L", "Trail Control"].every(l => has(full, l)) && full.down === full.start && !full.lowTag, "full kit DB5: the wheel has every range, and the left bumper is its guns", full);
  ok(!["2H", "4H", "4L", "Terrain"].some(l => has(db5, l)) && has(db5, "Tires") && db5.down === "2H" && db5.back === "2H" && !db5.lowTag, "stock DB5: no ranges and no terrain modes on the wheel", db5);
  ok(!has(jeep, "2H") && has(jeep, "4H") && has(jeep, "4L") && !has(jeep, "Terrain") && jeep.down === "4L" && jeep.back === "4H", "stock Rubicon 392: 4H and 4L only", jeep);
}
await b.close(); s.close();
if (fails.length) { console.log(fails.map(f => "FAIL: " + f).join("\n")); process.exit(1); }
console.log("Gamepad check passed.");
