// node tests/split-modes.mjs [keys|jobs|race|winch ...] [SHOTS=dir]      ("Split screen modes check passed.")
// What two drivers on one computer can do besides driving a trail: one of them on the keyboard, recovery jobs together, a race
// against the computer, a winch line between them. With no names, all four (about a minute and a half each; run them side by side to finish sooner).
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const parts = process.argv.slice(2), shots = process.env.SHOTS || "", [VW, VH] = (process.env.VIEW || "1280x620").split("x").map(Number), Q = process.env.QUALITY || "low";
const web = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
// A page at the split screen's join screen. pads: how many made-up controllers there are.
async function open(pads, split = {}, more = {}) {
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: shots ? 2 : 1 }), page = await ctx.newPage();
  page.on("pageerror", e => check(false, "page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 4).join(" | "))); page.on("console", m => { if (m.type() === "error" && !/404/.test(m.text())) check(false, "console: " + m.text().slice(0, 300)); });
  await page.addInitScript(([n, split, more]) => {
    if (window.parent !== window) return;
    localStorage.setItem("rig-hero-v1", JSON.stringify(Object.assign({ rig: "jeep-wrangler-jl", gear: ["winch", "air-lockers"], gearMine: 1, split }, more, { settings: { quality: "low", sound: false, units: "mi", time: "trail", weather: "clear" } })));
    const mk = index => ({ id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    const pads = window.__pads = [0, 1, 2, 3].map(i => i < n ? mk(i) : null); window.__mk = mk; navigator.getGamepads = () => pads;
  }, [pads, Object.assign({ layout: "side", quality: Q }, split), more]);
  await page.goto(web.url + "?hook=1&post=0&seed=7"); await page.waitForSelector("#menu .tile"); await page.evaluate(() => window.__rh.splitScreen());
  const T = { page, ctx };
  T.set = (k, i, v) => page.evaluate(([k, i, v]) => { const x = window.__pads[k].buttons[i]; x.value = v; x.pressed = v > 0.1; }, [k, i, v]);
  T.press = async (k, i) => { await T.set(k, i, 1); await page.waitForTimeout(150); await T.set(k, i, 0); await page.waitForTimeout(150); };
  T.half = async (n, fn, arg) => page.frames().find(f => f.url().includes("seat=" + n)).evaluate(fn, arg);
  T.wait = async (n, fn, arg, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await (n ? T.half(n, fn, arg) : page.evaluate(fn, arg)).catch(() => false)) return true; await page.waitForTimeout(100); } return false; };
  T.click = (n, re) => (n ? (f, a) => T.half(n, f, a) : (f, a) => page.evaluate(f, a))(re => { const k = [...document.querySelectorAll("button")].find(x => x.getClientRects().length && !x.disabled && new RegExp(re, "i").test(x.textContent.trim())); if (k) k.click(); return !!k; }, re);
  T.cards = () => page.evaluate(() => [...document.querySelectorAll(".split-seat")].map(d => d.innerText.replace(/\s+/g, " ")));
  T.shot = async name => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: shots + "/" + name + ".png" }); } };
  T.go = async trail => {      // to the trail, both ready
    await page.evaluate(t => window.__rh.drive(t), trail);
    for (const n of [1, 2]) if (!check(await T.wait(n, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText)), "half " + n + " at its Garage")) throw new Error("no Garage");
    for (const n of [1, 2]) await T.click(n, "^Ready$"); await T.on();
  };
  T.on = async () => { for (const n of [1, 2]) if (!check(await T.wait(n, () => window.__rh.game && window.__rh.game.running, null, 200000), "half " + n + " on the trail")) throw new Error("no drive"); };
  // The two games stepped by hand, in turn, as fast as the machine goes: window.S on the page.
  T.hold = () => page.evaluate(() => {
    const A = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh), g = A.map(a => a.game), sleep = ms => new Promise(r => setTimeout(r, ms)), rest = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true });
    const S = window.S = { A, g, inp: [rest(), rest()], rest, sleep,
      run(t, until) { let k = 0; for (; k < t && !(until && until()); k += 1 / 60) { for (const x of g) { if (!x.paused) x.tick(1 / 60); x._net(1 / 60); } } return k; },
      async wait(t, until) { let k = 0; for (; k < t && !until(); k += 0.1) { S.run(0.1); await sleep(20); } return !!until(); },
      draw() { for (const x of g) { x._camera(1, true); for (let i = 0; i < 40; i++) x.view.update(x.veh.p[0], x.veh.p[2], 8, x.q); x.render(); x.render(); } } };
    for (let k = 0; k < 2; k++) { g[k]._frame = () => {}; A[k].hooks = { input: () => S.inp[k] }; }
  });
  return T;
}
const seen = () => S.g.every(x => [...x.remotes.values()].some(r => r && r.seen));

async function keys() {
  console.log("One player on the keyboard"); const T = await open(1), { page } = T, K = page.keyboard;
  await T.press(0, 0); let c = await T.cards(); check(/Xbox/.test(c[0]) && /Play on the keyboard/i.test(c[1]) && !/keyboard/i.test(c[0]), "with one controller in, the other player is offered the keyboard", c);
  check(await page.evaluate(() => [...document.querySelectorAll("#menu button")].find(b => /Pick a trail/i.test(b.textContent)).disabled), "not before it is taken"); await T.click(0, "^Play on the keyboard$"); c = await T.cards(); await T.shot("k1-join");
  check(/ Keyboard /.test(c[1]) && /Leave the keyboard/i.test(c[1]) && await page.evaluate(() => ![...document.querySelectorAll("#menu button")].find(b => /Pick a trail/i.test(b.textContent)).disabled), "taken, both are in", c[1]);
  await T.click(0, "^Leave the keyboard$"); check(/Press any button/.test((await T.cards())[1]), "and it can be given up"); await T.click(0, "^Play on the keyboard$");
  await page.evaluate(() => window.__rh.drive("t17")); for (const n of [1, 2]) await T.wait(n, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText));
  // the menus of that half, by keys alone; the browser's focus is on the other half all the while
  await T.half(1, () => { window.focus(); document.querySelector("#menu button").focus(); }); await page.waitForTimeout(400); await T.press(0, 13); const at1 = await T.half(1, () => (document.querySelector(".pad-at") || {}).textContent);
  await K.press("ArrowDown"); await K.press("ArrowDown"); await page.waitForTimeout(100);
  check(await T.half(2, () => !!document.querySelector(".pad-at")) && await T.half(1, () => (document.querySelector(".pad-at") || {}).textContent) === at1, "the arrow keys move in player 2's half, not where the browser's focus is", [await T.half(2, () => (document.querySelector(".pad-at") || {}).textContent), at1, await T.half(1, () => (document.querySelector(".pad-at") || {}).textContent)]);
  await T.press(0, 15); const at2 = await T.half(1, () => (document.querySelector(".pad-at") || {}).textContent); check(at2 && at2 !== at1 && at2 !== "Ready", "and player 1 carries on from where they were", at2); await T.shot("k2-garage");
  await T.half(2, () => [...document.querySelectorAll("#menu button")].find(b => b.textContent === "Ready").focus()); await K.press("Enter"); check(await T.wait(2, () => /Waiting for Player 1/i.test(document.getElementById("menu").innerText), null, 3000), "Enter presses Ready"); await T.click(1, "^Ready$"); await T.on();
  for (const n of [1, 2]) await T.half(n, () => { const g = window.__rh.game, draw = g.render.bind(g); let k = 0; g.render = () => { if (k++ % 15 === 0) draw(); }; });
  const at = n => T.half(n, () => { const g = window.__rh.game; return { p: [...g.veh.p], v: g.veh.fwdSpeed, paused: g.paused, inp: g.inp && { d: g.inp.drive, b: g.inp.brake, st: g.inp.steer } }; });
  await T.set(0, 0, 1); await page.waitForTimeout(800); await K.down("KeyW"); await K.down("KeyD"); await page.waitForTimeout(1200); let A = await at(1), B = await at(2);
  check(B.inp.d > 0.5 && B.inp.st > 0.3 && A.inp.d === 0 && A.inp.st === 0, "W and D drive player 2's rig only", { one: A.inp, two: B.inp }); await K.up("KeyD"); await K.up("KeyW"); await page.waitForTimeout(500); B = await at(2); check(!B.inp.d && !B.inp.st, "and let go when they are let go"); await T.set(0, 0, 0);
  check(await T.half(2, () => { const e = s => { const x = document.querySelector(s); return !!x && x.getClientRects().length > 0; }; return !e(".touch .steer") && !e(".touch .pedals") && !document.body.classList.contains("pad"); }) && await T.half(1, () => document.body.classList.contains("pad")), "no thumb controls on the keyboard half; the other still shows its controller"); await T.shot("k3-drive");
  await K.down("Space"); for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); if (await T.half(2, () => Math.hypot(...window.__rh.game.veh.v) < 0.15)) break; } await K.up("Space"); const tc = await T.half(2, () => window.__rh.game.veh.tc); await K.press("Digit3"); await page.waitForTimeout(300); check(tc !== "4L" && await T.half(2, () => window.__rh.game.veh.tc) === "4L" && await T.half(1, () => window.__rh.game.veh.tc) !== "4L", "3 shifts player 2 to 4L, and only player 2");
  await K.press("Escape"); await page.waitForTimeout(300); A = await at(1); B = await at(2); check(B.paused && !A.paused, "Esc pauses their half only"); await K.press("ArrowDown"); await K.press("Escape"); await page.waitForTimeout(300); check(!(await at(2)).paused, "and Esc again carries on");
  // trading places, and a controller that drops out
  await T.press(0, 9); check(await T.click(1, "^Swap controls$"), "the pause menu can swap the two"); await page.waitForTimeout(400); await K.press("Escape"); await page.waitForTimeout(300); check(!(await at(1)).paused && !(await at(2)).paused, "the keyboard now works player 1's half"); await K.down("ArrowUp"); await page.waitForTimeout(700); A = await at(1); B = await at(2); await K.up("ArrowUp"); check(A.inp.d > 0.2 && !B.inp.d, "and drives it", [A.inp.d, B.inp.d]); check(await T.half(2, () => document.body.classList.contains("pad") && !document.body.classList.contains("keys")), "player 2's half shows the controller");
  await page.evaluate(() => { window.__pads[1] = window.__mk(1); }); await T.press(1, 0); check(await page.evaluate(() => window.__rhSplit.seats[0].pad() && window.__rhSplit.seats[0].pad().index) === 1, "a second controller takes over from the keyboard with a press");
  await page.evaluate(() => { window.__pads[0] = null; }); await page.waitForTimeout(400); check((await at(2)).paused, "a controller drops out"); await T.shot("k4-dropped"); await page.locator(".split-lost button:visible").click(); await page.waitForTimeout(300);
  await K.press("Escape"); await page.waitForTimeout(300); check(!(await at(2)).paused && await page.evaluate(() => [...document.querySelectorAll(".split-lost")].every(x => x.hidden)), "and that player carries on with the keyboard");
  await T.ctx.close();
}

async function jobs() {
  console.log("Recovery jobs together"); const T = await open(2, { play: "jobs" }), { page } = T; await T.press(0, 0); await T.press(1, 0); await T.shot("j1-join");
  await T.click(0, "^Pick a trail$"); check(await page.evaluate(() => /for the jobs/i.test(document.querySelector("#menu h2").textContent) && ![...document.querySelectorAll(".chipbtn")].some(b => /^More/.test(b.textContent))), "the trail list is for jobs: real trails only");
  await T.go("t22"); await T.hold();
  const r = await page.evaluate(async () => {
    const { g } = S, [J, M] = g.map(x => x.jobs), R = {}; S.run(1); R.one = J.list === M.list && J.list.length; R.own = !J.list.some(j => g.some(x => x.rig.id === j.rig.id)); R.bar = g.map(x => x.hud.jobMarks.length);
    // player 2 goes ahead alone: the rig is set down although player 1 is at the trailhead
    g[1].skipAhead(); R.up = await S.wait(60, () => M.c && J.c); if (!R.up) return R; R.same = M.c.veh === J.c.veh; R.far = Math.round(Math.hypot(g[0].veh.p[0] - J.c.veh.p[0], g[0].veh.p[2] - J.c.veh.p[2])); S.run(1.5); const p = [...J.c.veh.p]; S.run(3); R.drift = Math.hypot(...p.map((x, i) => x - J.c.veh.p[i])); R.there = J.job.state; R.said = g[0].hud.hint.textContent;
    g[0].skipAhead(); await S.wait(20, () => M.reach && J.reach || false); await S.wait(20, () => g[0].world.groundIn(g[0].veh.p[0], g[0].veh.p[2], 12)); R.apart = Math.hypot(g[0].veh.p[0] - g[1].veh.p[0], g[0].veh.p[2] - g[1].veh.p[2]); return R;
  });
  check(r.one > 1 && r.own && r.bar.every(n => n === r.one), "the two have the same calls, neither one's own rig", r.one + " calls"); check(r.up && r.same, "player 2 can take one alone, far from player 1", r.far + " m away"); check(r.drift < 0.05, "it stays put with nobody pulling", (r.drift || 0).toFixed(3) + " m"); check(r.there === "there" && /Player 2 is at/.test(r.said), "player 1 is told", r.said); check(r.apart > 6, "Skip sets player 1 down there too, not on top of player 2", r.apart && r.apart.toFixed(1) + " m apart");
  // one, then both, on a rig that a single rig in 4H on open axles cannot move
  const pull = await page.evaluate(async () => {
    const { g } = S, [J, M] = g.map(x => x.jobs), j = J.job, R = {};
    const park = (k, m, lat, lev) => { const x = g[k], o = x.world.pathAt(J.job.s + m, {}); x.jobs.unhook(); x.veh.winch = null; x.veh.place(o.x - o.hz * lat, o.z + o.hx * lat, Math.atan2(o.hx, -o.hz)); x.veh.setTC(lev ? "4L" : "4H"); x.veh.rearLock = x.veh.frontLock = !!lev; x.veh.pressure = lev ? 2 : 0; S.inp[k] = S.rest(); };
    S.park = park; S.gas = (k, d) => { S.inp[k] = { drive: d, brake: 0, steer: 0, reverse: false, handbrake: false }; };
    j.level = 3; J.c.set(); park(0, 9, -1.5, true); park(1, 9, 1.5, true); S.run(1.5); await S.wait(3, () => g.every(x => x.convoy && x.convoy.isJob)); R.keys = g.map(x => !x.hud.act.strap.hidden); g[0].toggleStrap(); g[1].toggleStrap(); R.on = [J.c.strap, M.c.strap, !!J.c.veh.strap, !!J.c.veh.strap2]; R.hooks = j.hooks;
    // what the two lines take from the pullers the stuck rig is given, no more
    S.gas(0, 0.6); S.gas(1, 0.6); R.d = g.map(x => +Math.hypot(x.veh.p[0] - J.c.veh.p[0], x.veh.p[2] - J.c.veh.p[2]).toFixed(1)); let most = [0, 0]; R.t = S.run(25, () => { const s = J.c.veh; most = [Math.max(most[0], s.strap ? s.strap.tension : 0), Math.max(most[1], s.strap2 ? s.strap2.tension : 0)]; return j.state === "done"; }); R.most = most.map(Math.round);
    R.state = j.state; R.by = j.by; R.total = [J.total, M.total]; R.off = g.every(x => !x.veh.strap) && !J.c.veh.strap2; R.flash = g.map(x => x.hud.root.textContent.includes(j.rig.name + " is out")); S.inp = [S.rest(), S.rest()]; S.draw(); return R;
  });
  check(pull.keys.every(Boolean), "the Strap key shows for both"); check(pull.on.every(Boolean) && pull.hooks === 1, "both hook on, which counts as one try", [pull.on, pull.d]); check(pull.most.every(x => x > 1500), "it feels both lines", pull.most.join(" and ") + " N at most"); check(pull.state === "done" && pull.by === "together" && pull.total[0] === pull.total[1] && pull.total[0] > 0, "together they have it out, for one score", pull.t.toFixed(1) + " s, " + pull.total[0]); check(pull.off && pull.flash.every(Boolean), "both lines come off and both are told"); await T.shot("j2-out");
  // the next with player 1 paused: player 2 winches it out alone, in player 1's world
  const solo = await page.evaluate(async () => {
    const { g } = S, [J, M] = g.map(x => x.jobs), R = {}; S.run(4); g[0].togglePause(); g[1].skipAhead(); const j = J.job; R.up = await S.wait(60, () => j.state && M.c && M.c.job === j); if (!R.up) return R; j.level = 1; J.c.set(); S.park(1, 17, 0, true); S.run(1.5); const t0 = j.t; S.run(1); R.t = j.t - t0; R.d = [Math.hypot(g[1].veh.p[0] - J.c.veh.p[0], g[1].veh.p[2] - J.c.veh.p[2]), g[1].s, j.s, j.x, j.z, ...J.c.veh.p]; R.no = M.c.winchOn(); R.on = M.c.winched; S.inp[1] = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; S.run(45, () => j.state === "done"); R.state = j.state; R.how = j.how; R.by = j.by; R.stood = g[0].paused; S.draw(); g[0].togglePause(); return R;
  });
  check(solo.up && solo.on && solo.state === "done" && solo.how === "winch" && solo.by === "by Player 2" && solo.stood, "with player 1 paused, player 2 still gets the next one, and winches it out", solo); check(Math.abs(solo.t - 1) < 0.1, "and its clock runs once", solo.t && solo.t.toFixed(2)); await T.shot("j3-winch");
  // player 1 starts over in the middle of a job: the calls stay, the one in hand starts again
  await page.evaluate(async () => { const { g } = S; S.run(4); g[0].skipAhead(); await S.wait(60, () => g[0].jobs.job.state); S.park(1, 9, 0, true); S.run(1); await S.wait(5, () => g[1].jobs.c && g[1].jobs.reach); g[1].jobs.c.strapOn(); window.__was = { i: g[0].jobs.i, total: g[0].jobs.total }; S.A[0].drive("t22"); });
  await page.waitForTimeout(300); check(await T.half(2, () => { const g = window.__rh.game; g._net(1 / 60); g.tick(1 / 60); return !g.veh.strap && !g.jobs.c; }), "player 1 changes rig or restarts: the line on player 2's rig comes off"); await T.on(); await T.hold();
  const back = await page.evaluate(async () => { const { g } = S, [J, M] = g.map(x => x.jobs), w = window.__was; return { same: J.list === M.list && J.i === w.i && J.total === w.total, up: await S.wait(60, () => J.job.state && M.c), more: [J.job.state, !!J._ready, !!J.c, !!M.c, J.live, M.live, g[0].s, g[1].s, J.job.s, !!J.mate, !!M.mate] }; }); check(back.same && back.up, "and it is there again when player 1 is back, the score kept", back);
  // to the end
  const end = await page.evaluate(async () => { const { g } = S, J = g[0].jobs; while (J.job) { const j = J.job; for (let k = 0; k < 4 && !j.state; k++) { g[1].skipAhead(); await S.wait(20, () => j.state && g[1].jobs.c && g[1].jobs.c.job === j); } if (!j.state) return "never came"; j.state = "pull"; J._done(j); S.run(4); } return g.every(x => x.done); }); check(end === true, "the last one ends it for both", end);
  check(await T.wait(1, () => /Every rig is out/i.test(document.getElementById("sheet").innerText), null, 6000) && await T.wait(2, () => /Every rig is out/i.test(document.getElementById("sheet").innerText) && /together/.test(document.getElementById("sheet").innerText) && /by Player 2/.test(document.getElementById("sheet").innerText), null, 6000), "each has the results, with who pulled what"); await T.shot("j4-results");
  await T.click(2, "^New calls here$"); await T.wait(1, () => !window.__rh.game || !window.__rh.game.done, null, 5000); await T.on(); check(await page.evaluate(() => { const [J, M] = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh.game.jobs); return J.list === M.list && J.i === 0 && J.total === 0; }), "New calls starts both on a fresh set");
  await T.ctx.close();
}

async function race() {
  console.log("Computer rivals"); const T = await open(2, { play: "race" }, { race: { grid: 1, n: 2, level: "easy", end: "short", cars: [] } }), { page } = T; await T.press(0, 0); await T.press(1, 0);
  check(await T.click(0, "^Opponents$") && await page.evaluate(() => /Split screen: computer opponents/i.test(document.getElementById("menu").innerText)), "the join screen leads to the rivals"); await T.shot("r1-rivals"); await page.evaluate(() => [...document.querySelectorAll(".fit-key")].find(k => /^3/.test(k.textContent)).click()); await page.evaluate(() => [...document.querySelectorAll(".fit-key")].find(k => /^2/.test(k.textContent)).click());
  await T.click(0, "^Done$"); check(await page.evaluate(() => window.__rh.save.race.n === 2 && document.querySelectorAll(".split-seat.in").length === 2 && window.__rh.mode === "split"), "and back, both still in"); await T.shot("r2-join"); await T.click(0, "^Pick a trail$"); check(await page.evaluate(() => /to race/i.test(document.querySelector("#menu h2").textContent)), "the trail list is for a race");
  await T.go("t17"); await T.hold();
  const s = await page.evaluate(async () => { const { g } = S, [P, Q] = g.map(x => x.race), R = {}; R.cars = [P.cars.length, Q.cars.length]; R.same = Q.cars.every((c, i) => c.veh === P.cars[i].veh && c.model !== P.cars[i].model); R.lit = await S.wait(30, () => P.count === 1 && Q.count === 1); R.near = () => Math.min(...[g[0].veh, ...P.cars.map(c => c.veh)].map(q => Math.hypot(q.p[0] - g[1].veh.p[0], q.p[2] - g[1].veh.p[2]))); { Q._stand(P.cars[0].s, 0); R.tight = [R.near()]; P._clear(); R.tight.push(R.near()); R.near = null; } S.draw(); const v = [g[0].veh, g[1].veh, ...P.cars.map(c => c.veh)]; R.at = v.map(q => { const w = g[0].world, i = w.nearestOnPath(q.p[0], q.p[2]); return w.ns.toFixed(1) + "/" + w.nd.toFixed(1); }); R.gap = Math.min(...v.flatMap((a, i) => v.slice(i + 1).map(c => Math.hypot(a.p[0] - c.p[0], a.p[2] - c.p[2])))); return R; });
  check(s.cars.join() === "2,2" && s.same, "the same two rivals in both halves"); check(s.lit, "the lights run together"); check(s.tight[1] > 2.6 && s.tight[1] > s.tight[0], "player 2 is moved clear where the trailhead has no room for a grid", s.tight.map(x => +x.toFixed(1))); check(s.gap > 2.4, "all four stand clear on the grid", s.gap.toFixed(1) + " m; " + s.at.join(" ")); await T.shot("r3-grid");
  const go = await page.evaluate(async () => { const { g } = S, [P, Q] = g.map(x => x.race), R = {}; await S.wait(10, () => P.state === "run" && Q.state === "run"); R.state = [P.state, Q.state]; g[0]._spawn(300, true); g[1]._spawn(320, true); const s0 = P.cars.map(c => c.s); let k = 0; const step = P.cars[0].step; P.cars[0].step = function (...a) { k++; return step.apply(this, a); }; S.run(6); R.steps = k; R.moved = P.cars.map((c, i) => +(c.s - s0[i]).toFixed(1)); R.clock = [g[0].clock, g[1].clock, P.t]; R.of = [P.of, Q.of]; R.line = g.map(x => x.hud.dist.textContent);
    // player 1 pauses: the race goes on for player 2, and player 1's clock is not stopped
    g[0].togglePause(); k = 0; const c0 = P.cars[1].s, t0 = P.t; S.run(5); R.paused = { steps: k, moved: +(P.cars[1].s - c0).toFixed(1), t: +(P.t - t0).toFixed(2) }; g[0].togglePause(); S.run(0.1); R.after = [g[0].clock, g[1].clock]; S.draw(); return R; });
  check(go.state.join() === "run,run" && go.of.join() === "4,4", "off on the same green, four in the running", go.line); check(go.moved.every(m => m > 3), "the rivals drive", go.moved); check(Math.abs(go.steps - 360) < 8, "moved once a step, not twice", go.steps); check(Math.abs(go.clock[0] - go.clock[1]) < 0.05 && Math.abs(go.clock[0] - go.clock[2]) < 0.05, "one clock"); check(Math.abs(go.paused.steps - 300) < 8 && go.paused.moved > 2 && Math.abs(go.paused.t - 5) < 0.1, "with player 1 paused the race goes on", go.paused); check(Math.abs(go.after[0] - go.after[1]) < 0.05, "and the pause is not time off", go.after.map(x => +x.toFixed(2))); await T.shot("r4-race");
  // a rival runs into player 2's rig: it is stopped by it and shoves it
  const hit = await page.evaluate(() => { const { g } = S, P = g[0].race, c = P.cars[0].veh, o = {}; const y = g[1].veh; g[1]._spawn(60, true); S.run(1); const h = [-y.m[6], -y.m[8]]; c.place(y.p[0] - h[0] * 7, y.p[2] - h[1] * 7, y.heading()); S.inp[1] = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }; c.v[0] = h[0] * 5; c.v[2] = h[1] * 5; const st = P.cars[0].step; let most = 0, near = 9; P.cars[0].step = function (dt) { this.veh.step(dt, { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }); return null; }; S.run(1.5, () => { most = Math.max(most, y.v[0] * h[0] + y.v[2] * h[1]); near = Math.min(near, Math.hypot(c.p[0] - y.p[0], c.p[2] - y.p[2])); return false; }); P.cars[0].step = st; S.inp[1] = S.rest(); return { most, near }; });
  check(hit.most > 1 && hit.near > 3, "a rival that runs into player 2 shoves the rig along", { speed: +hit.most.toFixed(1), closest: +hit.near.toFixed(1) });
  // over the line: player 2 first, then a rival, then player 1
  const fin = await page.evaluate(() => { const { g } = S, [P, Q] = g.map(x => x.race), R = {}; g[1].s = 0; g[1]._spawn(Math.max(0, Q.fin - 6), true); S.gas = d => ({ drive: d, brake: 0, steer: 0, reverse: false, handbrake: false }); S.inp[1] = S.gas(0.8); S.run(25, () => Q.state === "over"); R.two = Q.state; R.pos2 = Q.posN; R.told = g[0].hud.root.textContent.includes("Player 2 wins"); const c = P.cars[0]; c.s = c.best = P.fin + 1; c.done = false; const st = c.step; c.step = function () { this.done = true; this.time = P.t; return null; }; S.run(0.1); c.step = st; { const o = g[1].world.pathAt(Q.fin - 60, {}); g[1].veh.place(o.x, o.z, 0); } S.run(1); g[0]._spawn(Math.max(0, P.fin - 6), true); S.inp = [S.gas(0.8), S.rest()]; S.run(25, () => P.state === "over"); R.one = P.state; R.pos1 = P.posN; R.s = [g[0].s, P.fin, g[0].done, g[0].busy, g[0].inp.drive]; R.rows = g[0].result && g[0].result.race.rows.map(r => [r.name, r.done]); return R; });
  check(fin.two === "over" && fin.pos2 === 1 && fin.told, "player 2 is first over the line, and player 1 is told", fin); check(fin.one === "over" && fin.pos1 === 3, "a rival is second and player 1 third", fin);
  check(await T.wait(1, () => /You finished 3rd/i.test(document.getElementById("sheet").innerText) && /Player 2/.test(document.getElementById("sheet").innerText), null, 6000) && await T.wait(2, () => /You won/i.test(document.getElementById("sheet").innerText), null, 6000), "each has their own result"); await T.shot("r5-results");
  await T.click(1, "^Race again$"); await T.wait(2, () => !window.__rh.game || !window.__rh.game.done, null, 5000); await T.on(); check(await page.evaluate(() => { const g = [...document.querySelectorAll(".split iframe")].map(f => f.contentWindow.__rh.game); return g.every(x => x.race.cars.length === 2 && x.race.state === "lights") && g[1].race.cars[0].veh === g[0].race.cars[0].veh; }), "Race again lines both up again");
  await T.ctx.close();
}
async function winch() {
  console.log("A winch line from one player to the other"); const T = await open(2), { page } = T; await T.press(0, 0); await T.press(1, 0); await T.go("t34"); await T.hold();
  const r = await page.evaluate(async () => {
    // where the other rig is goes by the clock: it runs with the steps here, or the reports would all bear the same moment
    let now = performance.now(); for (const f of document.querySelectorAll(".split iframe")) f.contentWindow.performance.now = () => now;
    S.run = (t, until) => { let k = 0; for (; k < t && !(until && until()); k += 1 / 60) { now += 1000 / 60; for (const x of S.g) { x.tick(1 / 60); x._net(1 / 60); } } return k; };
    const { g } = S, [a, b] = g, R = {}, off = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }, d = (p, q) => Math.hypot(...p.map((x, i) => x - q[i])), gap = () => d(a.veh.p, b.veh.p);
    await S.wait(20, () => g.every(x => [...x.remotes.values()].some(q => q && q.seen)));
    // level, firm ground: up out of a sandy dip the rig on its brakes slides as well, as it should
    const w = a.world; let at = 40, best = 99; for (let s = 30; s < 500; s += 2) { const h = [], sand = []; for (let k = -4; k <= 26; k += 2) { const o = w.pathAt(s + k, {}); h.push(w.height(o.x, o.z)); sand.push(w.surface(o.x, o.z) === 2 ? 1 : 0); } const q = Math.max(...h) - Math.min(...h) + sand.reduce((x, y) => x + y) * 0.4; if (q < best) { best = q; at = s; } } R.at = [at, +best.toFixed(1)];
    const set = async m => { S.inp = [S.rest(), S.rest()]; if (a.veh.winch) a.useGear("winch"); S.run(0.2); await S.sleep(20); a._spawn(at, true); b._spawn(at + m, true); await S.wait(2, () => false); };
    const hook = async () => { a.useGear("winch"); S.run(0.5); a._hookAhead(); await S.sleep(20); S.run(0.2); return [!!a.veh.winch && a.veh.winch.to === b.net.you, !!b.veh.strap2, b.hud.hint.textContent, b.hud.act.strap.textContent]; };
    const pull = async (i1, i2) => { S.inp = [i1, i2]; const p = [[...a.veh.p], [...b.veh.p]], g0 = gap(); if (!a.veh.winch.auto) a.useGear("winch-pull"); let ta = 0, tb = 0; for (let k = 0; k < 10; k++) { S.run(1); await S.sleep(5); if (a.veh.winch) ta = Math.max(ta, a.veh.winch.tension); if (b.veh.strap2) tb = Math.max(tb, b.veh.strap2.tension); } return { from: +g0.toFixed(1), to: +gap().toFixed(1), one: +d(p[0], a.veh.p).toFixed(1), two: +d(p[1], b.veh.p).toFixed(1), N: [Math.round(ta), Math.round(tb)], up: Math.min(a.veh.upY, b.veh.upY) }; };
    await set(20); R.on = await hook(); R.come = await pull(S.rest(), off); S.draw(); R.drawn = !!(b.line3 && b.line3.cable.visible);
    await set(20); R.on2 = await hook(); R.go = await pull(off, S.rest());
    await set(20); await hook(); b.toggleStrap(); await S.sleep(20); S.run(0.2); R.let = [!a.veh.winch, !b.veh.strap2];
    await set(20); await hook(); a.useGear("winch"); S.run(0.2); await S.sleep(20); S.run(0.2); R.un = [!a.veh.winch, !b.veh.strap2];
    await set(20); await hook(); b._spawn(100, true); S.run(0.3); await S.sleep(20); S.run(0.3); R.reset = [!a.veh.winch, !b.veh.strap2]; return R;
  });
  check(r.on[0] && r.on[1], "player 1's winch hooks to player 2's rig, and player 2 is told", r.on); check(/Line off/.test(r.on[3]), "player 2's Strap key says Line off"); check(r.drawn, "player 2 sees the line");
  check(r.come.two > 4 && r.come.one < r.come.two * 0.3 && r.come.up > 0.7, "player 1 on the brake: player 2 comes in", [r.at, r.come]); check(r.go.one > 4 && r.go.two < r.go.one * 0.3 && r.go.up > 0.7, "player 2 on the brake: player 1 pulls out", r.go);
  check(r.let.every(Boolean), "player 2 can let go of it"); check(r.un.every(Boolean), "Unhook takes it off both"); check(r.reset.every(Boolean), "a reset by player 2 takes it off both"); await T.shot("w1"); await T.ctx.close();
}
for (const [name, fn] of Object.entries({ keys, jobs, race, winch })) if (!parts.length || parts.includes(name)) try { await fn(); } catch (e) { check(false, name + " ran to the end: " + e.message.split("\n").slice(0, 3).join(" ")); }
await b.close(); web.close(); if (bad) { console.log(bad + " split screen mode check(s) failed."); process.exit(1); } console.log("Split screen modes check passed."); process.exit(0);
