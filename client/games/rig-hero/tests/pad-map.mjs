// node tests/pad-map.mjs [rig,rig...]   (none: one of every kind; "all": every rig, slow)
// What each controller button does on each rig (js/pad-map.js): loads the rig with an Xbox pad, prints its buttons, and checks that no button is
// left with a job the rig does not have, that the weapons are where they belong, and that pressing them fires. Prints "Pad map check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const fails = [], ok = (c, what, got) => { if (!c) { fails.push(what + (got !== undefined ? " (got " + JSON.stringify(got) + ")" : "")); console.log("FAIL: " + fails.at(-1)); } };
const KINDS = ["ibex-walker", "coppersmith", "kestrel", "t-rex", "utahraptor", "apache", "excavator", "bulldozer", "m1-abrams", "tumbler", "aston-db5", "tesla-roadster", "delorean", "grave-digger", "toyota-supra-mk4", "jeep-wrangler-jl", "suzuki-jimny"];
const arg = process.argv[2], rigs = arg === "all" ? (await import("../js/rigs.js")).RIGS.map(r => r.id) : arg ? arg.split(",") : KINDS;
// the weapons, button by button; the rest of a rig's buttons are checked against what it is fitted with
const GUNS = { "ibex-walker": { gas: "shell", brake: "lasers", up: "rocket" }, "t-rex": { gas: "bite", brake: "tail", up: "stomp", down: "roar" }, utahraptor: { gas: "bite", brake: "pounce", up: "leap", down: "sprint", handbrake: "leap" }, apache: { up: "hydra", down: "chin" }, excavator: { gas: "dig", up: "smash" }, bulldozer: { up: "raise", down: "lower" }, "m1-abrams": { up: "shell", down: "coax" }, tumbler: { up: "rocket", down: "cannons" }, "aston-db5": { up: "mine", down: "minis" } };
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true });
for (const rig of rigs) for (const where of process.env.TRAIL ? [process.env.TRAIL] : ["t34", "k2"].slice(0, rig === "toyota-supra-mk4" || rig === "tesla-roadster" ? 2 : 1)) {
  const page = await ctx.newPage(); page.on("pageerror", e => fails.push(rig + " page error: " + e.message));
  await page.addInitScript(() => { localStorage.setItem("rig-hero-v1", JSON.stringify({ gear: [], gearMine: 1, settings: { quality: "low", sound: false, weather: "clear", time: "trail", damage: true } }));
    window.__pad = { id: "Xbox Wireless Controller", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__pad]; });
  await page.goto(s.url + "?trail=" + where + "&hook=1&rig=" + rig + "&gear=stock"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 180000 });
  const r = await page.evaluate(async () => {
    const { layout } = await import("./js/pad-map.js"), rh = window.__rh, g = rh.game, P = rh.padUI, F = window.__pad; g.running = false; let t = performance.now() + 1e6; const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 1000 / 60; P.frame(t); if (!g.paused) g.tick(1 / 60); } }, set = (i, v) => { F.buttons[i] = { value: v, pressed: v > 0.1 }; };
    set(16, 1); step(2); set(16, 0); step(60); const L = layout(g), K = g.veh.kit, jobs = {}, out = { jobs, guns: {}, kit: [K.fl, K.rl && !K.rlAuto, K.sway && !K.swayAuto, K.modes, K.turn, K.ranges.includes("4L")], sticks: g.sticks, help: P.helpRows().map(q => q.join(": ")), did: {} };
    for (const a in L) { jobs[a] = P.pads.label(a) + " " + L[a].name; if (L[a].gun !== undefined) out.guns[a] = L[a].id; }
    out.ids = Object.fromEntries(Object.entries(L).map(([a, j]) => [a, j.id])); P._tags(); out.tags = [...document.querySelectorAll("#hud .pad-tag")].map(e => e.textContent).join(" ");
    if (g.sight) g.sight.list.forEach(w => { const p = w.press; w.press = () => { (out.did[w.id] = out.did[w.id] || []).push(now); p(); }; }); let now = "";
    for (const a in out.guns) { now = a; const i = P.pads.button(a); set(i, 1); step(4); const w = g.sight.list[L[a].gun]; if (!w.down) out.up = (out.up || "") + a; set(i, 0); step(2); }
    { const u = P.pads; now = ""; const said = []; g.sound.horn = on => said.push(on); const q = Object.keys(L).find(a => L[a].id === "horn"); if (q) { set(u.button(q), 1); step(3); set(u.button(q), 0); step(3); out.horn = said.join(); } }
    // every other button can be pressed and nothing breaks
    for (const a in L) if (L[a].gun === undefined && !["eject", "winch", "form"].includes(L[a].id)) { set(P.pads.button(a), 1); step(3); set(P.pads.button(a), 0); step(3); }
    if (g.sling) { const M = P.pads.cfg.map, was = {}, at = a => { set(P.pads.button(a), 1); step(2); const u = g.inp.sling; set(P.pads.button(a), 0); step(2); return u; }; out.sling = [at("handbrake").jump, at("special").dodge, at("winch").melee, at("camera").strike, at("down").cannon, at("up").bomb, at("turn").sprint, at("gas").right > 0.9, at("brake").left > 0.9]; P.pads.bind("handbrake", 1); out.moved = [at("handbrake").jump, at("special").dodge]; M.handbrake = M.special = undefined; delete M.handbrake; delete M.special; step(60); }
    set(8, 1); step(3); out.wheel = P.wheel ? P.wheel.items.map(q => q.label) : null; set(1, 1); step(2); set(1, 0); set(8, 0); step(3); return out;
  });
  // with the buttons' names on them the keys still fit, both ways up, with the gadget panel open
  for (const [W, H] of [[852, 393], [393, 660]]) { await page.setViewportSize({ width: W, height: H }); const bad = await page.evaluate(async () => { const g = window.__rh.game, G = g.gadgets; if (G && G.panel && G.panel.hidden) G.open.click(); document.body.classList.add("pad"); await new Promise(r => setTimeout(r, 350)); g.hud.sync(); if (g.hud.fit) g.hud.fit(true); await new Promise(r => setTimeout(r, 150));
      const q = [...document.querySelectorAll("#hud .key, #hud .nosb")].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").map(e => [e.textContent, e.getBoundingClientRect()]), out = []; q.forEach(([t, a], i) => { if (a.left < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1 || a.top < -1) out.push(t + " off the screen"); q.forEach(([u, c], j) => { if (j > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(t + " over " + u); }); }); return out; }); ok(!bad.length, rig + " at " + W + " by " + H + ": every key fits", bad); }
  const I = r.ids, want = GUNS[rig], name = rig + (where === "t34" ? "" : " on " + where); console.log("\n" + name + "\n  " + Object.values(r.jobs).join(" | ") + "\n  keys: " + r.tags); if (process.env.HELP) console.log("  " + r.help.join("\n  "));
  ["front", "rear", "sway", "terrain", "turn"].forEach((a, i) => ok(r.kit[i] ? I[a] === a : I[a] !== a, name + ": " + a + " only where the rig has it", I[a]));
  ok(r.sticks || r.kit[5] === Object.values(I).includes("low") || want, name + ": 4 Low only where there is one"); if (want) ok(JSON.stringify(r.guns, Object.keys(r.guns).sort()) === JSON.stringify(want, Object.keys(want).sort()) || Object.keys(want).every(a => want[a] === r.guns[a]), name + ": weapons where they belong", r.guns);
  for (const a in r.guns) ok((r.did[r.guns[a]] || []).includes(a), name + ": " + a + " fires " + r.guns[a], r.did); ok(!r.up, name + ": a weapon's button counts as held down", r.up); if (r.horn !== undefined) ok(r.horn === "true,false", name + ": the horn sounds while it is held", r.horn);
  if (r.sling) ok(r.sling.every(Boolean) && r.moved.every(Boolean), name + ": all his moves are on buttons, and follow a changed layout", [r.sling, r.moved]);
  ok(r.wheel && r.wheel.length, name + ": the rig wheel opens", r.wheel); await page.close();
}
await b.close(); s.close(); if (fails.length) { console.log("\n" + fails.length + " failed"); process.exit(1); } console.log("\nPad map check passed.");
