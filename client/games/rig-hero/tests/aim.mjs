// Every aimed weapon goes where the view is: the tank's machine gun, the walker's lasers, the Tumbler's cannons and rockets, the Batpod's machine guns and
// the DB5's miniguns, each at a Jeep off to one side of the nose, from the keyboard, a finger and a controller button.
// node tests/aim.mjs [dir for pictures]      ("Aim check passed.")      ONLY=tumbler, aston-db5, m1-abrams or ibex-walker.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, dir = process.argv[2] || "", s = await serve(), fails = [];
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const check = (ok, what, detail) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (detail ? "  (" + detail + ")" : "")); if (!ok) fails.push(what); };
const CASES = { "m1-abrams": [["coax", "KeyR"]], "ibex-walker": [["lasers", "KeyR"], ["shell", "KeyF"]], tumbler: [["cannons", "KeyR"], ["rocket", "KeyF"], ["guns", "KeyR", true]], "aston-db5": [["minis", "KeyR"]] }, IDS = { "m1-abrams": "shell,coax", "ibex-walker": "shell,lasers,rocket", tumbler: "rocket,cannons", "aston-db5": "mine,minis" };
await Promise.all(Object.entries(CASES).filter(([r]) => !process.env.ONLY || process.env.ONLY === r).map(async ([rig, list]) => {
  const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(); page.on("pageerror", e => check(false, rig + " page error: " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join("|")));
  await page.addInitScript(rig => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, settings: { quality: "low", sound: false, weather: "clear", time: "trail" } })), rig);
  await page.goto(s.url + "?trail=p1&rig=" + rig + "&convoy=jeep-wrangler-jl&hook=1&post=0"); await page.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 90000 });
  await page.evaluate(() => {
    const g = window.__rh.game, still = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true, climb: 0 }; g.running = false; g.convoy.drag = () => still;
    window.go = (secs, each) => { for (let t = 0; t < secs; t += 1 / 60) { window.__rh.hooks = { input: () => still }; g.tick(1 / 60); g._camera(1 / 60); g.camera.updateMatrixWorld(); if (g.cannon) g.cannon.draw(); if (g.gadgets) g.gadgets.draw(); if (each) each(t); } };
    // somewhere flat all round, the Jeep `far` metres off at `side` (rad) from the nose, and the view turned to it
    window.lay = (side, far) => {
      const v = g.veh, w = g.world, c = g.convoy.veh;
      if (!window.flat) for (let i = 0; i < 4000 && !window.flat; i++) { const a = i * 2.399, q = Math.sqrt(i) * 1.6, x = v.p[0] + Math.cos(a) * q, z = v.p[2] + Math.sin(a) * q, y = w.height(x, z); let ok = true; for (let r = 4; r <= 34 && ok; r += 3) for (let k = 0; k < 8; k++) { const X = x + Math.sin(k * 0.3 - 0.6) * r, Z = z - Math.cos(k * 0.3 - 0.6) * r; if (Math.abs(w.height(X, Z) - y) > 0.5 || w.waterDepth(X, Z, w.height(X, Z)) > 0) { ok = false; break; } } if (ok) window.flat = [x, z]; }
      const [x, z] = window.flat || [v.p[0], v.p[2]]; v.place(x, z, -side); c.place(x, z - far, 1.4); go(1); c.v.fill(0); if (g.walks) g.camYaw = v.heading(); g.orbit = side; g.camPitch = 0; go(2);
      for (let i = 0; i < 150; i++) { go(1 / 60); const p = g.camera.position.clone().set(...c.p).project(g.camera); if (p.z < 1) g._look_by(p.x * 0.1, -(p.y - 0.24) * 0.1); }
      go(1.6); return !!window.flat;
    };
  });
  const ids = await page.evaluate(() => window.__rh.game.sight.list.map(w => w.id).join()); check(ids === IDS[rig], rig + ": a key for each weapon", ids);
  const pads = await page.evaluate(() => window.__rh.game.sight.buttons()); check(rig === "ibex-walker" ? pads.gas === 0 && pads.brake === 1 && pads.up === 2 : pads.up === 0 && pads.down === 1 && pads.special === undefined, rig + (rig === "ibex-walker" ? ": a weapon on each trigger, the third on the right bumper" : ": the heavier on the right bumper, the lighter on the left"), JSON.stringify(pads));
  for (const [id, code, pod] of list) {
    if (pod) await page.evaluate(async () => { const g = window.__rh.game; g.ejectPod(); for (let i = 0; i < 200 && !g.pod; i++) await new Promise(r => setTimeout(r, 50)); });
    const name = rig + " " + id, r = await page.evaluate(({ id, code }) => {
      const g = window.__rh.game, c = g.convoy.veh, out = { flat: window.lay(0.55, 26), lock: g.sight.want.classList.contains("on"), off: g.sight.want.classList.contains("off"), seen: !g.sight.want.hidden && !g.sight.lay.hidden }; const M = e => new DOMMatrix(getComputedStyle(e).transform), a = M(g.sight.want), b = M(g.sight.lay); out.apart = Math.hypot(a.e - b.e, a.f - b.f);
      let shots = 0, hits = 0, blast = 0; const C = g.cannon, round = C._round, land = C._land; C._round = function (...q) { const h = round.apply(this, q); shots++; if (h && h.veh === c) hits++; return h; }; C._land = function (s, e, k) { if (e.veh === c) blast++; return land.call(this, s, e, k); };
      const p0 = [...c.p]; g.input.keys.add(code); g._key(code); go(0.8); out.shots = shots; out.hits = hits; g.input.keys.delete(code); go(0.5); const n = shots; go(1); out.after = shots - n; out.blast = blast; out.moved = Math.hypot(c.p[0] - p0[0], c.p[2] - p0[2]);
      // and right behind it: out of a car's reach, not out of a turret's
      if (id !== "rocket" && id !== "shell") { shots = hits = 0; go(4); window.lay(2.6, 26); go(3); out.far = g.sight.want.classList.contains("off"); g.input.keys.add(code); g._key(code); go(0.8); g.input.keys.delete(code); out.behind = hits; go(0.6); } C._round = round; C._land = land; return out;
    }, { id, code });
    check(r.flat && r.lock && r.seen && !r.off && r.apart < 14, name + ": the ring is on the Jeep and the cross is in it", r.apart.toFixed(1) + " px apart");
    if ((id === "rocket" || id === "shell")) check(r.blast === 1 && r.moved > 1, name + ": hits it", r.moved.toFixed(1) + " m"); else { check(r.hits > (id === "cannons" || id === "lasers" ? 2 : 4) && r.hits > r.shots * 0.6, name + ": rounds land on it", r.hits + " of " + r.shots); check(r.after === 0, name + ": stops when the key is let go"); if ((rig === "m1-abrams" || rig === "ibex-walker")) check(r.behind > (id === "lasers" ? 2 : 4) && !r.far, name + ": all the way round", r.behind + " hits"); else check(r.far && r.behind === 0, name + ": not behind itself"); }
    if (dir) { await page.evaluate(({ id }) => { const g = window.__rh.game; window.lay(0.5, 24); const i = g.sight.list.findIndex(w => w.id === id); g.sight.list[i].touch = true; g.sight.press(i); go(0.3); g.render(); g.render(); g.sight.list[i].touch = false; }, { id }); await page.screenshot({ path: dir + "/aim-" + rig + "-" + id + ".png" }); }
  }
  // a magazine: it counts down, nothing reloads it until it is empty, then it is full again
  const m = await page.evaluate(() => {
    const g = window.__rh.game, i = g.sight.list.findIndex(q => q.mag), w = g.sight.list[i], id = w.id, num = () => w.key.children[1].textContent + " " + w.key.children[2].textContent, M = () => g.veh.mags[id === "lasers" ? "cannons" : id]; go(0.1); const out = { id, full: num() };
    w.touch = true; g.sight.press(i); go(1); w.touch = false; go(0.5); out.some = M().n; go(12); out.kept = M().n === out.some; M().n = 5; w.touch = true; g.sight.press(i); go(1); out.empty = M().n; out.fires = g.veh.firing; out.shows = num(); g.sight.press(i); go(0.2); out.still = g.veh.firing; w.touch = false; go(10); out.again = num(); w.touch = false; return out;
  });
  check(m.kept && m.some > 0 && m.empty === 0 && !m.fires && !m.still && /reload/.test(m.shows) && m.again.split(" / ")[0] === m.full.split(" / ")[1], rig + ": the magazine counts down and reloads only when empty", JSON.stringify(m));
  // a finger on the round key: down fires, up stops
  const box = await page.evaluate(() => { const g = window.__rh.game; g.hud.root.hidden = false; go(6); const w = g.sight.list.find(q => ["coax", "lasers", "cannons", "minis"].includes(q.id)), r = w.key.getBoundingClientRect(); window.w = w; return [r.left + r.width / 2, r.top + r.height / 2, r.width]; });
  const cdp = await page.context().newCDPSession(page); await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box[0], y: box[1] }] }); const down = await page.evaluate(() => { go(0.6); return [w.touch, window.__rh.game.veh.firing]; }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); const up = await page.evaluate(() => { go(0.6); return [w.touch, window.__rh.game.veh.firing]; });
  check(down[0] && down[1] > 0 && !up[0] && !up[1], rig + ": a finger on its key holds it, and lets go", JSON.stringify([down, up])); check(box[2] >= 44, rig + ": its key is big enough for a thumb", Math.round(box[2]) + " px");
}));
await b.close(); s.close(); console.log(fails.length ? fails.length + " failed" : "Aim check passed."); process.exit(fails.length ? 1 : 0);
