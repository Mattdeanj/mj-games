// node tests/split.mjs [trail] [dir for screenshots]      ("Split screen check passed.")
// Two drivers on one page with made-up controllers: joining, the trail and rig pickers, both halves driving at once each
// from its own controller, touching, the strap, a controller dropping out and coming back, kid controls for one player,
// one half pausing and finishing alone, a race, ending it, and that a one-driver game is left as it was.
// VIEW=1536x730 LAYOUT=stack for other shapes.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const [trail = "t17", shots = ""] = process.argv.slice(2), [VW, VH] = (process.env.VIEW || "1280x620").split("x").map(Number), STACK = process.env.LAYOUT === "stack";
const web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const fails = [], check = (ok, what, got) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (got !== undefined ? "  (" + (typeof got === "string" ? got : JSON.stringify(got)) + ")" : "")); if (!ok) fails.push(what); };
const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 }), page = await ctx.newPage();
page.on("pageerror", e => check(false, "page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | ")));
page.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) check(false, "console: " + m.text().slice(0, 300)); });
if (STACK) await page.addInitScript(() => localStorage.setItem("layout", "stack"));      // (before the next: they run in this order)
await page.addInitScript(() => {
  if (window.parent !== window) return;
  if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "jeep-wrangler-jl", gear: ["winch", "tow-strap"], gearMine: 1, split: { layout: localStorage.getItem("layout") || "side", quality: "low" }, settings: { quality: "high", sound: false, units: "mi", time: "trail", weather: "clear" } }));
  const mk = (id, index) => ({ id, index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { effects: ["dual-rumble"], n: 0, playEffect() { this.n++; return Promise.resolve("complete"); } } });
  const F = window.__fake = { pads: [null, null, null, null], mk, set(k, i, v) { const x = this.pads[k].buttons[i]; x.value = v; x.pressed = v > 0.12; }, plug(k, id) { this.pads[k] = mk(id, k); dispatchEvent(new Event("gamepadconnected")); }, pull(k) { this.pads[k] = null; dispatchEvent(new Event("gamepaddisconnected")); } };
  navigator.getGamepads = () => F.pads;
});
await page.goto(web.url + "?hook=1&post=0"); await page.waitForSelector("#menu .tile");
const wait = (fn, arg, ms = 60000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const beat = (n = 3) => page.evaluate(n => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); }), n);
const press = async (k, i) => { await page.evaluate(([k, i]) => __fake.set(k, i, 1), [k, i]); await beat(4); await page.evaluate(([k, i]) => __fake.set(k, i, 0), [k, i]); await beat(4); };
const hold = (k, i, v) => page.evaluate(([k, i, v]) => __fake.set(k, i, v), [k, i, v]);
const half = async (n, fn, arg) => { const f = page.frames().find(f => f.url().includes("seat=" + n)); return f.evaluate(fn, arg); };
const halfWait = async (n, fn, arg, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await half(n, fn, arg).catch(() => false)) return true; await page.waitForTimeout(100); } return false; };
const shot = async name => { if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + "/" + name + ".png" }); } };
const see = n => half(n, () => { const g = window.__rh.game, o = [...g.remotes.values()].filter(Boolean)[0]; return { s: g.s, p: [...g.veh.p], v: g.veh.fwdSpeed, rig: g.rig.id, paused: g.paused, strap: !!g.veh.strap, room: g.hud.room.textContent, other: o && { p: [...o.veh.p], rig: o.rig.id, name: o.name, seen: o.seen }, sheet: document.getElementById("sheet").hidden ? "" : document.getElementById("sheet").innerText }; });
const quick = n => half(n, () => { const g = window.__rh.game, draw = g.render.bind(g); let k = 0; g.render = () => { if (k++ % 15 === 0) draw(); }; });      // drawing in software is slow: one frame in fifteen
const dist = (a, c) => Math.hypot(a[0] - c[0], a[2] - c[2]);
const PS = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)", XB = "Xbox Wireless Controller (STANDARD GAMEPAD)";
try {
  // ---- finding it, and joining
  check(await page.evaluate(() => document.querySelector(".split-two").hidden), "with no controllers the home page does not offer two players");
  await page.evaluate(PS => __fake.plug(0, PS), PS); await page.evaluate(XB => __fake.plug(1, XB), XB); await beat();
  check(await page.evaluate(() => !document.querySelector(".split-two").hidden), "two controllers connected: the home page offers split screen");
  await shot("1-home");
  await page.evaluate(() => document.querySelector(".split-two").focus()); await press(0, 0);
  check(await wait(() => document.querySelectorAll(".split-seat").length === 2, null, 4000), "a controller opens it from the menu");
  check(await page.evaluate(() => document.querySelectorAll(".split-seat.in").length) === 1, "the controller that opened it is player 1");
  await press(1, 0); await beat();
  check(await page.evaluate(() => [...document.querySelectorAll(".split-seat")].map(d => d.innerText.replace(/\s+/g, " "))).then(t => /PlayStation/.test(t[0]) && /Xbox/.test(t[1])), "and the next one pressed is player 2");
  check(await page.evaluate(() => /Split screen$/i.test(document.querySelector("#menu h2").textContent)), "the press that joins works no key");
  await shot("2-join");
  await page.evaluate(() => [...document.querySelectorAll("#menu button")].find(b => /Swap/.test(b.textContent)).click()); await beat();
  check(await page.evaluate(() => /Xbox/.test(document.querySelector(".split-seat").innerText)), "Swap sides swaps them"); await page.evaluate(() => [...document.querySelectorAll("#menu button")].find(b => /Swap/.test(b.textContent)).click()); await page.evaluate(() => [...document.querySelectorAll("#menu button")].find(b => /Pick a trail/i.test(b.textContent)).focus());
  check(await page.evaluate(() => /Pick a trail/i.test(document.activeElement.textContent)), "with both in, the way on is ready to press");
  await press(1, 0);
  check(await wait(() => /Split screen: pick a trail/i.test(document.getElementById("menu").innerText), null, 4000), "either controller works the menu: on to the trails");
  await page.evaluate(t => window.__rh.drive(t), trail);
  // ---- each half in its own Garage
  check(await wait(() => document.querySelectorAll(".split iframe").length === 2, null, 4000), "two halves open");
  for (const n of [1, 2]) check(await halfWait(n, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText)), "half " + n + " is at its own Garage");
  check(await half(1, () => window.__rh.save.rig) === "jeep-wrangler-jl" && await half(1, () => window.__rh.settings.quality) === "low", "player 1 starts from this device's rig, drawn at the split screen's own graphics setting");
  const mark = n => half(n, () => { const e = document.querySelector(".pad-at"); return e ? e.dataset.id || e.textContent.trim() : ""; }), was = [await mark(1), await mark(2)]; await press(1, 12); await beat(); const now = [await mark(1), await mark(2)];
  check(now[1] && now[1] !== was[1] && now[0] === was[0], "player 2's controller moves in player 2's half only", [was, now]);
  await shot("3-garages");
  const ready = n => half(n, () => [...document.querySelectorAll("#menu button")].find(b => b.textContent === "Ready").click());
  await ready(1); await beat(10);
  check(await half(1, () => /Waiting for Player 2/i.test(document.getElementById("menu").innerText) && !window.__rh.game), "player 1 is ready and waits for player 2");
  await ready(2);
  for (const n of [1, 2]) check(await halfWait(n, () => window.__rh.game && window.__rh.game.running, null, 240000), "half " + n + " is on the trail");
  for (const n of [1, 2]) await quick(n);
  check(await halfWait(1, () => [...window.__rh.game.remotes.values()].some(r => r && r.seen)) && await halfWait(2, () => [...window.__rh.game.remotes.values()].some(r => r && r.seen)), "each sees the other");
  await page.waitForTimeout(1500);
  let A = await see(1), B = await see(2);
  check(A.rig === "jeep-wrangler-jl" && B.rig === "ford-bronco" && A.other.rig === B.rig && B.other.name === "Player 1", "own rigs, named to the other", [A.rig, B.rig, B.other.name]);
  const gap = dist(A.p, B.p); check(gap > 4 && gap < 25, "set down clear of each other", gap.toFixed(1) + " m");
  await shot("4-start");
  // ---- each controller drives its own rig only
  const a0 = A, b0 = B; await hold(0, 0, 1);      // (this trailhead slopes: player 1 holds the handbrake)
  await page.evaluate(() => { const g = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh.game); if (g[1].s < g[0].s) g[1]._spawn(g[0].s + 12, true); }); await page.waitForTimeout(1500); Object.assign(a0, await see(1)); Object.assign(b0, await see(2));      // player 2 in front, with a clear run
  await hold(1, 7, 0.7); await page.waitForTimeout(3000); A = await see(1); B = await see(2);
  check(dist(b0.p, B.p) > 1.5 && dist(a0.p, A.p) < 0.4, "player 2's gas moves player 2's rig and not player 1's", [dist(a0.p, A.p).toFixed(2), dist(b0.p, B.p).toFixed(2)]);
  await hold(0, 0, 0); await hold(1, 7, 0); await hold(1, 6, 0.6); await page.waitForTimeout(1200); await hold(1, 6, 0);
  // (read in one go: a rig still rolls between two readings)
  const [off, sp] = await page.evaluate(() => { const g = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh.game), o = [...g[0].remotes.values()].filter(Boolean)[0]; return [Math.hypot(...[0, 1, 2].map(i => o.veh.p[i] - g[1].veh.p[i])), g[1].veh.speed]; });      // at most a frame behind, and a frame here can be a tenth of a second
  check(off < 0.1 + sp * 0.12, "player 1 sees player 2 where they are, to within a frame", off.toFixed(3) + " m off at " + sp.toFixed(1) + " m/s");
  // ---- a touch is shared out by weight: nothing gained, nothing lost
  const crash = await (async () => {
    await half(2, () => { window.__rh.hooks = { input: () => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });
    await half(1, () => { window.__rh.hooks = { input: () => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });
    return page.evaluate(async () => {
      const w = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow), g = w.map(x => x.__rh.game), v = g.map(x => x.veh), o = {};
      for (const x of g) x.running = false;
      g[0]._spawn(30, true); g[1]._spawn(36.5, true); const m = v.map(x => 1 / x.inv);
      const h = [-v[0].m[6], -v[0].m[8]]; v[0].v[0] = h[0] * 4; v[0].v[2] = h[1] * 4; v[1].v[0] = v[1].v[2] = 0;
      const mom = () => m[0] * (v[0].v[0] * h[0] + v[0].v[2] * h[1]) + m[1] * (v[1].v[0] * h[0] + v[1].v[2] * h[1]), at = k => v[k].v[0] * h[0] + v[k].v[2] * h[1];
      const G = g.map(x => x.running); const step = () => { for (const x of g) { x.running = true; } for (const x of g) x.tick(1 / 60); for (const x of g) x._net(1 / 60); for (const x of g) x.running = false; };
      let before = 0, hit = null; for (let i = 0; i < 150 && !hit; i++) { before = mom(); const u = [at(0), at(1)]; step(); if (at(1) - u[1] > 0.4) hit = { before, after: mom(), u, now: [at(0), at(1)] }; }
      for (const x of g) { x.running = true; x.last = performance.now(); x.acc = 0; } for (let k = 0; k < 2; k++) w[k].requestAnimationFrame(g[k]._frame);
      return hit;
    });
  })();
  check(crash && Math.abs(crash.after - crash.before) < 0.12 * Math.abs(crash.before) && crash.now[1] > 1, "ramming the other rig shoves it along, and the push is shared by weight", crash && { before: Math.round(crash.before), after: Math.round(crash.after), speeds: crash.now.map(x => +x.toFixed(2)) });
  // ---- the strap
  await page.evaluate(() => { const g = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh.game); const w = g[0].world, y = s => { const o = {}; w.pathAt(s, o); return w.ground(o.x, o.z); }; let at = 40, best = 9; for (let s = 20; s < 200; s += 2) { const d = Math.abs(y(s) - y(s - 4)) + Math.abs(y(s + 8) - y(s + 4)) + Math.abs(y(s + 8) - y(s)); if (d < best) { best = d; at = s; } } g[0]._spawn(at + 8, true); g[1]._spawn(at, true); }); await hold(0, 0, 1); await hold(1, 0, 1);      // (on the flattest piece near the start, handbrakes on)
  for (let i = 0; i < 40 && !(await see(1).then(a => Math.abs(a.v) < 0.5) && await see(2).then(a => Math.abs(a.v) < 0.5)); i++) await page.waitForTimeout(300); await page.waitForTimeout(600);
  await half(1, () => window.__rh.game.toggleStrap()); check(await halfWait(2, () => !!window.__rh.game.veh.strap, null, 5000), "a strap from player 1 is on player 2's rig too", await half(1, () => { const g = window.__rh.game; return g.hud.hint.textContent + " " + g.veh.speed.toFixed(2) + " " + g.convoy.veh.speed.toFixed(2) + " m/s"; }));
  await hold(0, 0, 0); await hold(1, 0, 0);
  B = await see(2); await half(1, () => { window.__rh.game.setTC("4L"); window.__rh.hooks = { input: () => ({ drive: 0.6, brake: 0, steer: 0, reverse: false, handbrake: false }) }; }); await page.waitForTimeout(7000);
  const B2 = await see(2); check(dist(B.p, B2.p) > 1.5, "player 1 pulls player 2 along", dist(B.p, B2.p).toFixed(1) + " m");
  await half(2, () => window.__rh.game.convoy.strap && window.__rh.game.toggleStrap()); await beat(5); check(!(await see(1)).strap, "and player 2 can take it off");
  for (const n of [1, 2]) await half(n, () => { window.__rh.hooks = {}; });
  // ---- one half pauses, a controller drops out
  await press(0, 9); A = await see(1); B = await see(2); check(A.paused && !B.paused, "player 1's pause stops only player 1's half");
  check(!/Graphics|Weather/i.test(A.sheet) && /Kid controls/i.test(A.sheet) && /End split screen/i.test(A.sheet), "its menu has that player's own settings, and the way to end");
  // units and sound are the screen's: set in one half's menu they reach the main Settings and the other half
  const setRow = (n, key, label) => half(n, ([key, label]) => [...document.querySelector('#sheet [data-set="' + key + '"]').querySelectorAll("button")].find(b => b.textContent === label).click(), [key, label]);
  await setRow(1, "units", "km/h"); await setRow(1, "sound", "On"); await beat();
  check(await page.evaluate(() => window.__rh.settings.units === "km" && window.__rh.settings.sound === true && JSON.parse(localStorage.getItem("rig-hero-v1")).settings.units === "km") && await half(2, () => window.__rh.game.hud.unit.textContent === "km/h" && window.__rh.sound.on === true), "units and sound changed in player 1's menu are the screen's: the main Settings and player 2's half have them");
  await setRow(1, "units", "mph"); await setRow(1, "sound", "Off"); await beat();
  check(await page.evaluate(() => window.__rh.settings.units === "mi" && window.__rh.settings.sound === false) && await half(2, () => window.__rh.game.hud.unit.textContent === "mph" && window.__rh.sound.on === false), "and back");
  const swapKey = () => half(1, () => [...document.querySelectorAll("#sheet button")].find(b => b.textContent === "Swap controllers").click()), seatPads = () => page.evaluate(() => window.__rhSplit.seats.map(s => s.pad() && s.pad().index).join());
  { const was = await seatPads(); await swapKey(); await beat(4); const now = await seatPads(), b = await see(2); check(was === "0,1" && now === "1,0" && (await see(1)).paused && !b.paused, "Swap controllers trades the two halves' controllers, and pauses nobody", [was, now]); await swapKey(); await beat(4); }
  await shot("5-paused"); await press(0, 1); check(!(await see(1)).paused, "and the controller resumes it");
  await page.evaluate(() => __fake.pull(1)); await beat(6);
  check((await see(2)).paused && await page.evaluate(() => { const l = document.querySelectorAll(".split-lost"); return l[0].hidden && !l[1].hidden; }), "a controller drops out: its half pauses and says so, the other drives on"); await shot("6-dropped");
  await page.evaluate(XB => __fake.plug(2, XB), XB); await press(2, 0); await beat(4);
  check(await page.evaluate(() => document.querySelectorAll(".split-lost")[1].hidden) && (await see(2)).paused, "back on another socket, a press takes the half again and does nothing else");
  await press(2, 1); check(!(await see(2)).paused, "and it carries on");
  // ---- kid controls for one player
  await half(2, () => { const a = window.__rh; a.settings.kid = true; a.persist(); a.game.setKid(true); }); await page.waitForTimeout(400);
  check(await half(2, () => !!window.__rh.game.kid) && !(await half(1, () => !!window.__rh.game.kid)), "kid controls on for player 2 alone");
  await hold(2, 0, 1); const k0 = await see(2), g0 = await half(2, () => window.__rh.game.clock); let k1; for (let i = 0; i < 25; i++) { await page.waitForTimeout(1000); k1 = await see(2); if (dist(k0.p, k1.p) > 3) break; } const kt = await half(2, () => window.__rh.game.clock) - g0; await hold(2, 0, 0);      // (a loaded test machine runs the game slowly)
  check(dist(k0.p, k1.p) > 3, "the child's half drives from the controller", dist(k0.p, k1.p).toFixed(1) + " m in " + kt.toFixed(1) + " s of play, player 1 " + (await see(1).then(a => dist(a.p, k0.p))).toFixed(1) + " m off"); await shot("7-kid");
  check(await page.evaluate(() => window.__rh.save.split.kid.join()) === "false,true", "remembered for player 2 on the join screen");
  await half(2, () => { const a = window.__rh; a.settings.kid = false; a.persist(); a.game.setKid(false); });
  // ---- far apart
  await half(2, () => { const g = window.__rh.game; g._spawn(Math.min(g.world.length - 60, 1200), true); }); await page.waitForTimeout(3000);
  A = await see(1); B = await see(2); check(B.s - A.s > 300 && / ahead$/.test(A.room) && / behind$/.test(B.room), "far apart, each half is where its own rig is and says how far the other is", [A.room, B.room]);
  check(await half(2, () => { const g = window.__rh.game; return g.world.groundIn(g.veh.p[0], g.veh.p[2], 18); }) && await half(1, () => { const g = window.__rh.game; return g.world.groundIn(g.veh.p[0], g.veh.p[2], 18); }), "with the ground in under both"); await shot("8-apart");
  await page.waitForTimeout(700); check(await half(1, () => { const b = window.__rh.game.regroup.key; return !b.hidden && b.firstChild.textContent; }) === "Regroup", "with the other far ahead there is a Regroup key");
  await half(1, () => window.__rh.game.regroup.key.click()); await page.waitForTimeout(1800); { const a = await see(1), c = await see(2); check(dist(a.p, c.p) > 5 && dist(a.p, c.p) < 45 && Math.abs(c.s - B.s) < 5, "Regroup brings the one behind up to the one in front", dist(a.p, c.p).toFixed(1) + " m"); }
  await half(1, () => { const g = window.__rh.game; g._spawn(40, true); }); await page.waitForTimeout(700); await half(1, () => window.__rh.game.jumpToConvoy()); await page.waitForTimeout(1500); A = await see(1); B = await see(2); check(dist(A.p, B.p) < 25, "Jump to brings them together", dist(A.p, B.p).toFixed(1) + " m");
  // ---- a race
  await half(1, () => window.__rh.game.race.key.click()); await beat(8);
  check(await half(2, () => window.__rh.game.race.state) === "idle" && await half(2, () => { const c = document.querySelector(".hud-msg .readycard"); return !!c && /Player 1 calls a race/i.test(c.innerText); }), "Race asks player 2 first"); await shot("8b-ready");
  await press(2, 8); check(await half(2, () => { const w = window.__rh.padUI.wheel; return !!w && w.items[w.pick].label; }) === "Ready", "on a controller a tap of the rig wheel button lands on Ready"); await press(2, 0); await beat(8);
  check(await half(2, () => window.__rh.game.race.state) === "lights" && await half(1, () => window.__rh.game.race.state) === "lights", "Race lines both up under the lights");
  A = await see(1); B = await see(2); check(dist(A.p, B.p) > 2.4 && dist(A.p, B.p) < 14, "beside each other", dist(A.p, B.p).toFixed(1) + " m"); await shot("9-race");
  check(await halfWait(1, () => window.__rh.game.race.state === "run", null, 20000), "green");
  await half(1, () => { const g = window.__rh.game; g._spawn(g.race.fin - 9, true); window.__rh.hooks = { input: () => ({ drive: 0.7, brake: 0, steer: 0, reverse: false, handbrake: false }) }; });
  check(await halfWait(1, () => window.__rh.game.done && !document.getElementById("sheet").hidden, null, 40000), "player 1 finishes"); A = await see(1); check(/You won/i.test(A.sheet) && /Player 2/i.test(A.sheet) && /End split screen/i.test(A.sheet), "with a result of their own", A.sheet.replace(/\s+/g, " ").slice(0, 90));
  check(!(await see(2)).paused && !(await see(2)).sheet, "while player 2 drives on"); await shot("10-result");
  // ---- the next trail, from the result
  await half(2, () => { window.__rh.game.togglePause(); }); check(await half(2, () => /Next trail/i.test(document.getElementById("sheet").innerText)), "either driver may pick the next trail"); await half(2, () => window.__rh.game.togglePause());
  await half(1, () => [...document.querySelectorAll("#sheet button")].find(b => b.textContent === "Next trail").click()); check(await half(1, () => /next trail for everyone/i.test(document.getElementById("menu").innerText)), "player 1 picks it from the result"); await shot("11-pick");
  const next = trail === "t5" ? "t17" : "t5"; await half(1, id => { window.__rh.hooks = {}; window.__rh.goNext(id); }, next);
  for (const n of [1, 2]) check(await halfWait(n, id => window.__rh.game && window.__rh.game.trailId === id && window.__rh.game.running, next, 240000), "half " + n + " is on the next trail, with no stop at the Garage"); for (const n of [1, 2]) await quick(n);
  check(await halfWait(1, () => [...window.__rh.game.remotes.values()].some(r => r && r.seen)) && await halfWait(2, () => [...window.__rh.game.remotes.values()].some(r => r && r.seen)), "they see each other there"); await page.waitForTimeout(1200); A = await see(1); B = await see(2); check(A.rig === "jeep-wrangler-jl" && B.rig === "ford-bronco" && dist(A.p, B.p) > 5 && dist(A.p, B.p) < 26, "in the rigs they had, clear of each other", dist(A.p, B.p).toFixed(1) + " m"); await half(1, () => window.__rh.game.togglePause());
  // ---- the end
  const end = () => half(1, () => [...document.querySelectorAll("#sheet button")].find(b => b.textContent === "End split screen").click());
  await end(); await beat(6); check(await page.evaluate(() => !!document.querySelector(".split")), "one press does not end it for a driver still out there");
  await end(); check(await wait(() => !document.querySelector(".split") && /pick a trail/i.test(document.getElementById("menu").innerText), null, 8000), "a second press ends it, back at the trails with both controllers still in");
  // a second drive in the same sitting
  await page.evaluate(t => window.__rh.drive(t), trail); for (const n of [1, 2]) await halfWait(n, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText)); await ready(2); await ready(1);
  check(await halfWait(1, () => window.__rh.game && window.__rh.game.running, null, 240000) && await halfWait(2, () => window.__rh.game && window.__rh.game.running, null, 240000), "a second drive starts");
  await half(1, () => window.__rh.leave()); await half(1, () => window.__rh.leave()); await wait(() => !document.querySelector(".split"));
  // ---- the one-driver game after it
  await page.evaluate(() => { window.__rh.mode = ""; window.__rh.home(); }); const own = await page.evaluate(() => ({ rig: window.__rh.save.rig, q: window.__rh.settings.quality, kid: window.__rh.settings.kid, best: Object.keys(window.__rh.save.best).length, src: window.__rh.padUI.pads.source, asleep: window.__rh.padUI.asleep }));
  check(own.rig === "jeep-wrangler-jl" && own.q === "medium" && !own.kid && !own.best && !own.src && !own.asleep, "the owner's own save and controllers are as they were", own);
} catch (e) { check(false, "crashed: " + (e.stack || e)); }
await b.close(); web.close();
if (fails.length) { console.log(fails.length + " split screen check(s) failed."); process.exit(1); }
console.log("Split screen check passed.");
