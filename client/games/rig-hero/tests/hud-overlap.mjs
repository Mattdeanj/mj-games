// node tests/hud-overlap.mjs [filter]      (part of a scene's name, or views by name: half,half-small)
// PART=1/3 measures every third scene: run the three parts side by side to finish sooner.
// The driving screen's controls must never sit on top of each other. This opens a drive for each kind of rig (many
// gear keys, a wide H gate, a race lever, the gadget rigs, the drag strip, the Playground), then walks every
// combination of what the driver can show or hide (rig controls, gear keys, manual shifter, gadget panel, winch keys,
// a hint and an announcement) on a phone upright and on its side, an iPad both ways and a desktop, and measures every
// pair of boxes. It also fails a control that hangs off the screen.
// SHOTS=dir saves a picture of each failing layout (and with SHOTS_ALL=1 one of every open layout).
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;

const ALL = "winch,traction-boards,shovel,rooftop-tent,drone-survey,nitrous,thrusters";
const SCENES = [
  ["many-keys", "?trail=t34&rig=jeep-wrangler-jl&gear=" + ALL + "&convoy=ford-bronco"],
  // a gear list without "stock" is the full off-road kit, the most there can be on the screen; these are as the game starts them
  ["stock-jimny", "?trail=t34&rig=suzuki-jimny&gear=winch,nitrous,thrusters,stock"],
  ["stock-supra", "?trail=t34&rig=toyota-supra-mk4&gear=winch,nitrous,thrusters,stock"],
  ["stock-g63", "?trail=t34&rig=mercedes-g-class&gear=winch,nitrous,thrusters,stock&convoy=ford-bronco"],
  ["wide-gate", "?trail=t34&rig=mercedes-g-class&gear=nitrous,thrusters,winch"],
  ["tumbler", "?trail=t34&rig=tumbler&gear=nitrous"],
  ["thr-tumbler", "?trail=t34&rig=tumbler&gear=nitrous,thrusters,winch"],
  ["thr-db5", "?trail=t34&rig=aston-db5&gear=nitrous,thrusters,winch"],
  ["db5", "?trail=t34&rig=aston-db5&gear=nitrous"],
  ["roadster", "?trail=t34&rig=tesla-roadster&gear=nitrous"],
  ["tank", "?trail=t34&rig=m1-abrams&gear=winch,shovel,drone-survey&convoy=ford-bronco"],      // its round key is Fire, and it has no rig controls to fold out
  ["walker", "?trail=t34&rig=ibex-walker&gear=winch,shovel,drone-survey&convoy=ford-bronco"],
  ["coppersmith", "?trail=t34&rig=coppersmith&gear=winch,nitrous,drone-survey&convoy=ford-bronco"],      // the truck, with its Transform key, and stood up
  ["robot", "?trail=t34&rig=coppersmith&gear=winch,nitrous,drone-survey&convoy=ford-bronco"],
  ["beast", "?trail=t34&rig=crocodile&convoy=ford-bronco"],
  ["riders", "?trail=t34&rig=cowboy&convoy=princess"],
  ["delorean", "?trail=t34&rig=delorean&gear=nitrous"],
  ["lever", "?trail=t34&rig=red-bull-rb1&gear=nitrous,thrusters"],
  ["drag", "?trail=k3&rig=porsche-gt3-rs&gear=nitrous"],
  ["playground", "?trail=p1&rig=jeep-wrangler-jl&gear=nitrous,thrusters,winch"],
  ["track", "?trail=k1&rig=porsche-gt3-rs&gear=nitrous"],
  // Monaco: a lap on your own (lap times, sector names), and a race (the start lights, your place, rivals on the bar)
  ["monaco", "?trail=k5&rig=porsche-gt3-rs&gear=nitrous,thrusters"],
  ["monaco-race", "?trail=k5&mode=race&rig=porsche-gt3-rs&gear=nitrous"],
  ["monaco-f1", "?trail=k5&mode=race&rig=red-bull-rb1&gear=nitrous,thrusters"],
  ["arena", "?trail=k4&rig=grave-digger&gear=nitrous"],
  ["derby", "?trail=k4&mode=derby&rig=tumbler&gear=nitrous"],      // the damage picture, how many are left, and the weapons
  ["kestrel", "?trail=k20&rig=kestrel&gear=tow-strap&convoy=ford-bronco"],      // his own keys stand where the pedals would
  ["kestrel-derby", "?trail=k4&mode=derby&rig=kestrel"],
  ["dragon", "?trail=k20&rig=caldera"],      // four moves, Up and Down, and a stick
  ["dragon-derby", "?trail=k4&mode=derby&rig=caldera"],
  ["ranger", "?trail=k20&rig=meridian&convoy=ford-bronco"],      // the same spots, with Jump, Down, Boost, Laser and the jetpack readout
  ["ranger-derby", "?trail=k4&mode=derby&rig=meridian"],
  ["damage", "?trail=t34&rig=jeep-wrangler-jl&gear=winch,nitrous,thrusters,tow-strap&hurt"],      // the Damage switch on, and the rig hurt: the damage picture and the Repair key
  ["damage-arena", "?trail=k4&rig=grave-digger&gear=nitrous&hurt"],
  ["raceday", "?trail=k7&rig=audi-quattro-s1&gear=nitrous"],
  ["rally", "?trail=k50&rig=audi-quattro-s1&gear=nitrous"],      // a rally stage: the pace notes with the gauges, the start count
  ["city", "?trail=k20&rig=jeep-wrangler-jl&gear=nitrous,winch"],
  ["kingdom", "?trail=p3&rig=princess"],
  ["town", "?trail=k30&rig=jeep-wrangler-jl&gear=nitrous,thrusters,winch"],
  ["dunes", "?trail=k8&rig=dune-buggy&gear=nitrous,thrusters,winch"],
  ["heist", "?trail=k20&mode=chase&rig=jeep-wrangler-jl&gear=nitrous,winch&crew"],      // a getaway: the police, the goal line, the gadget and Crew keys, and the detective on the phone
  // the same with each other kind of controls: a web slinger's keys, the ranger's, weapons with a gadget panel, sticks, a robot's row of weapons
  ["heist-kestrel", "?trail=k20&mode=chase&rig=kestrel&crew"],
  ["heist-ranger", "?trail=k20&mode=chase&rig=meridian&crew"],
  ["heist-db5", "?trail=k20&mode=chase&rig=aston-db5&gear=nitrous,winch&crew"],
  ["heist-tank", "?trail=k20&mode=chase&rig=m1-abrams&crew"],
  ["heist-walker", "?trail=k20&mode=chase&rig=ibex-walker&crew"],
  ["heist-beast", "?trail=k20&mode=chase&rig=crocodile&crew"],
  ["heist-coppersmith", "?trail=k20&mode=chase&rig=coppersmith&gear=nitrous&crew"],
  ["jobs", "?trail=t34&mode=jobs&rig=jeep-wrangler-jl&gear=winch,tow-strap,nitrous"],
  ["online", "?trail=t34&rig=jeep-wrangler-jl&gear=winch,traction-boards,nitrous,thrusters", true],      // in a room with a friend beside you: Jump, Strap, Regroup and Voice, the room line, and the card of a race that has been called (with all six cards, 3 of 1,152 layouts on the two smallest phones still touch, as they did before the Voice key)
];
// a room without a server, for the scenes marked true
const online = async page => {
  await page.evaluate(() => { const a = window.__rh, g = a.game, no = () => {}; a.drive("t34", null, null, { code: "WKHW", trail: "t34", up: true, you: "d1", drivers: [], info: { rig: g.rig.id, gear: [...g.gear] }, event: no, state: no, close: no, voice: async () => ({ ok: true, others: [] }) }); });
  await page.waitForFunction(() => { const g = window.__rh.game; return g && g.running && g.net; }, null, { timeout: 120000 });
  await page.evaluate(() => { const a = window.__rh, g = a.game; g.running = false; g.convoy = { seen: true, name: "Montgomery Bee P1", strap: false }; g.remotes.set("d2", {}); a.voice.net = g.net; a.voice.on = a.voice.deaf = true;
    g.regroup.key.hidden = false; g.regroup.show = () => {}; g.remotes.set("d3", {}); g.remotes.set("d4", {}); g.net.drivers = ["d2", "d3", "d4"].map((id, i) => ({ id, name: "Montgomery B" + i }));      // four in the room, one of them asking for a race
    g.check.c = { by: "d2", name: "Montgomery Bee P1", data: 900, me: 0, said: new Map(), at: 1e9, since: 1e9 }; g.check.draw(); g.check.beat = () => {}; });
};
// [name, width, height, touch, safe areas: top right bottom left]
const VIEWS = [
  ["phone", 393, 852, true, [0, 0, 0, 0]],
  ["phone-app", 393, 852, true, [59, 0, 34, 0]],          // a home screen app: notch and home bar
  ["phone-short", 393, 660, true, [0, 0, 0, 0]],          // inside the Claude app, under its toolbar
  ["phone-small", 375, 667, true, [0, 0, 0, 0]],
  ["phone-side", 852, 393, true, [0, 0, 0, 0]],
  ["phone-side-app", 852, 393, true, [0, 59, 21, 59]],
  ["phone-side-short", 760, 340, true, [0, 0, 0, 0]],
  ["ipad", 820, 1180, true, [24, 0, 20, 0]],
  ["ipad-side", 1180, 820, true, [24, 0, 20, 0]],
  ["ipad-mini", 744, 1133, true, [24, 0, 20, 0]],
  ["ipad-mini-side", 1133, 744, true, [24, 0, 20, 0]],
  // half of a split screen (js/split.js): it has the phone and tablet layout on a laptop, side by side or one above the other
  ["half", 767, 730, true, [0, 0, 0, 0]],
  ["half-small", 639, 620, true, [0, 0, 0, 0]],
  ["half-stack", 1536, 363, true, [0, 0, 0, 0]],
  ["half-tall", 681, 700, true, [0, 0, 0, 0]],
  ["half-stack-small", 1366, 326, true, [0, 0, 0, 0]],
  ["desktop", 1280, 720, false, [0, 0, 0, 0]],
  ["desktop-small", 1024, 640, false, [0, 0, 0, 0]],
];
const filter = process.argv[2] || "", views = VIEWS.map(v => v[0]).filter(v => filter.split(",").includes(v)), [part, parts] = (process.env.PART || "1/1").split("/").map(Number), SHOTS = process.env.SHOTS || "", NOFONT = process.env.FONTS === "off";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0, checked = 0; const seen = new Map();

// in the page: put the screen in one state and measure it
const measure = (st) => {
  const g = window.__rh.game, hud = g.hud, root = hud.root;
  root.classList.toggle("dash-off", !st.dash); hud.showActs(st.acts, true);
  if (hud.shifter.el) hud.shifter.set(st.manual, true); else root.classList.remove("manual-on");
  if (g.gadgets && g.gadgets.panel) { g.gadgets.panel.hidden = !st.panel; }
  if (hud.act.pull) hud.act.pull.hidden = hud.act.dbl.hidden = !st.extra;
  hud.act.retry.hidden = !st.extra; hud.again.hidden = !st.extra;
  hud.hint.textContent = "Manual: touch a gear on the gate, the middle for neutral."; hud.hint.style.transition = "none"; hud.hint.classList.toggle("show", !!st.say);
  hud.banner.innerHTML = "<b>Hell's Gate conquered</b><span>Clean, no reset</span>"; hud.banner.classList.toggle("show", !!st.say); hud.banner.style.animation = "none";
  for (const e of root.querySelectorAll(".dragtree")) { e.hidden = !st.extra; e.parentNode.classList.toggle("lit", !!st.extra); }      // the start lights, as during a run
  // the start lights of a race, and the freestyle arena's score bar and trick call, as during a run
  const card = root.querySelector(".readycard"); if (card) card.style.display = st.say ? "" : "none";      // a race is being called; its lights come after
  for (const e of root.querySelectorAll(".racelamps")) e.hidden = !st.extra || !!(card && st.say);
  for (const e of root.querySelectorAll(".arenabar")) e.classList.toggle("live", !!st.extra);
  for (const e of root.querySelectorAll(".arenacall")) { if (st.extra && !e.firstChild) e.innerHTML = "<b>Backflip</b><span>+2,400</span>"; e.style.animation = "none"; e.style.opacity = st.extra ? 1 : 0; }
  if (g.rally) { const n = g.rally.notes, long = q => (q.long ? 5 : 0) + (q.tightens ? 9 : 0) + (q.dir && q.crest ? 6 : 0); g.rally.next = Math.min(n.length - 3, n.reduce((b, x, k) => long(x) > long(n[b]) ? k : b, 0)); g.rally._draw(true); g.rally.count.textContent = "GO"; }      // its longest note
  for (const e of root.querySelectorAll(".qcall")) e.style.display = st.say ? "" : "none";
  hud.frame(0); hud.sync();
  if (hud.act.pull) hud.act.pull.hidden = hud.act.dbl.hidden = !st.extra; hud.act.retry.hidden = !st.extra; hud.again.hidden = !st.extra;
  hud.fit(true);      // the screen tightens itself when everything does not fit (js/hud.js)
  const W = innerWidth, H = innerHeight, boxes = [];
  const name = e => (e.className && String(e.className).split(" ").filter(c => !/^(panel|key|key-small|show|red|lim|gate|lever|bound)$/.test(c))[0]) || e.tagName.toLowerCase();
  const add = (e, as) => { const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || e.hidden) return; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    if (+cs.opacity < 0.05) return; boxes.push({ n: as || name(e), e, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, soft: cs.pointerEvents === "none" }); };
  const walk = box => { for (const e of box.children) {
    if (/^(timeflash|playlist|dragslip)$/.test(e.classList[0])) continue;      // a flash over the whole view, and a list and a time slip that open over it
    if (e.classList[0] === "web-aim") continue;      // the dot on the building Kestrel would catch: a mark in the scene, drawn behind the whole HUD
    if (/^hud-(top|msg|l|r|feet)$/.test(e.classList[0])) walk(e); else add(e);
  } };
  walk(root);
  const out = [];
  // the shifter is on screen only in manual mode (the race lever once stayed up with it off: its own display rule beat [hidden])
  if (hud.shifter.el && (getComputedStyle(hud.shifter.el).display !== "none") !== !!st.manual) out.push(st.manual ? "shifter missing in manual mode" : "shifter showing with manual off");
  // tightening may not make a key too small to hit
  for (const k of root.querySelectorAll(".actions .key, .gadgets .key")) { if (k.hidden || !k.offsetParent) continue; const h = k.getBoundingClientRect().height; if (h < 27.5) { out.push("key under 28 px tall"); break; } }
  for (const b of boxes) { if (b.x0 < -1 || b.y0 < -1 || b.x1 > W + 1 || b.y1 > H + 1) out.push(b.n + " off screen " + [b.x0, b.y0, b.x1, b.y1].map(Math.round).join(",")); }
  // a control must also take the touch at its own middle: nothing see-through may lie over it
  for (const b of boxes) { if (b.soft) continue; const t = document.elementFromPoint((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); if (!t || !(b.e === t || b.e.contains(t))) out.push(b.n + " covered by " + (t ? name(t) : "nothing")); }
  // the keys that hide and bring back the rig controls and the gear keys, and every gear and gadget key, must be in
  // sight and take a touch whatever else is shown (inside a box that slides or clips, a key can vanish without overlapping anything)
  for (const [sel, n] of [[".acts-fold", "gear keys hide key"], ...(root.querySelector(".dash.bare") || g.rig.bot ? [] : [[st.dash ? ".dash .d-hide" : ".dash-show", "rig controls hide key"]])].concat([...root.querySelectorAll(".actions .key, .gadgets .key")].filter(b => !b.hidden && getComputedStyle(b).display !== "none" && b.offsetParent && !b.classList.contains("acts-fold")).map(b => [b, "key " + b.textContent.trim().slice(0, 14)]))) {
    const e = typeof sel === "string" ? root.querySelector(sel) : sel, r = e && e.getBoundingClientRect(), t = r && document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (!e || r.width < 18 || r.height < 18) out.push(n + " missing"); else if (!t || !(e === t || e.contains(t))) out.push(n + " out of sight");
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j], w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (w > 1.5 && h > 1.5) out.push([a.n, b.n].sort().join(" × ") + " " + Math.round(w) + "x" + Math.round(h));
  }
  return out;
};

for (const touch of [true, false]) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
  for (const [scene, q, room] of SCENES.filter((x, i) => i % parts === part - 1)) {
    if (filter && !scene.includes(filter) && !VIEWS.some(v => views.includes(v[0]) && v[3] === touch)) continue;
    const page = await ctx.newPage(); const errs = [];
    if (NOFONT) await page.route(/fonts\.(googleapis|gstatic)\.com|vendor\/fonts\//, r => r.abort());      // the web fonts did not arrive: wider fallback letters
    page.on("pageerror", e => errs.push(e.message));
    if (q.includes("&crew")) await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ heist: { crew: ["teo", "dot", "wren", "ollie"], gadget: "jammer", city: "k20" } })));
    await page.goto(s.url + q + "&hook=1");
    await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 });
    if (room) await online(page);
    await page.evaluate(() => { window.__rh.game.running = false; });
    if (scene === "robot") await page.evaluate(() => { const g = window.__rh.game; g.forms.press(); for (let i = 0; i < 180; i++) g.tick(1 / 60); if (!g.rig.bot) throw new Error("the robot did not stand up"); });
    if (q.includes("&hurt")) await page.evaluate(() => { const g = window.__rh.game; g.settings.damage = true; g.setDamage(true); const D = g.harm.me.dmg; D.wheel(0, 200, null); D.rad = 0; D.taken = 60; D.engine = 40; g.harm.tick(1 / 60); });
    if (q.includes("&crew")) await page.evaluate(() => { const g = window.__rh.game, c = g.heist.chase; c.state = "chase"; c.heat = c.top = 4; c.bars = 2; c.take = 1500000; c.quill.call = { text: "You always turn left at the cathedral. I have people there tonight. Shall we save each other the trouble?", ask: true, on: false, talk: 0 }; c.tell("quillcall"); g.heist.sync(0.1); if (!g.hud.root.querySelector(".qcall") || !g.hud.root.querySelector(".crewk")) throw new Error("no call or no Crew key"); });
    const has = await page.evaluate(() => { const g = window.__rh.game; return { panel: !!(g.gadgets && g.gadgets.panel), manual: !!g.hud.shifter.el && !g.rig.bot }; });
    for (const [view, W, H, t, safe] of VIEWS) {
      if (t !== touch || (filter && !scene.includes(filter) && !views.includes(view))) continue;
      await page.setViewportSize({ width: W, height: H });
      await page.evaluate(sa => { const r = document.documentElement.style; ["t", "r", "b", "l"].forEach((k, i) => r.setProperty("--safe-" + k, sa[i] + "px")); }, safe);
      for (let m = 0; m < 64; m++) {
        const st = { dash: !!(m & 1), acts: !!(m & 2), manual: !!(m & 4), panel: !!(m & 8), extra: !!(m & 16), say: !!(m & 32) };
        if ((st.panel && !has.panel) || (st.manual && !has.manual)) continue;
        const out = await page.evaluate(measure, st); checked++;
        const tag = Object.keys(st).filter(k => st[k]).join("+") || "all hidden";
        const shot = async () => { if (SHOTS) await page.screenshot({ path: SHOTS + "/" + [scene, view, tag].join("_").replace(/[^a-z0-9_+-]/gi, "-") + ".png" }); };
        if (out.length) { bad++; for (const o of out) { const k = o.replace(/ \d+x\d+$| off screen.*/, m2 => m2.startsWith(" off") ? " off screen" : ""); if (!seen.has(k)) seen.set(k, []); seen.get(k).push(scene + " / " + view + " / " + tag + (o.match(/ \d+x\d+$/) || [""])[0]); }
          if (!process.env.SHOTS_ALL && seen.size && SHOTS && [...seen.values()].some(v => v.length === 1 && v[0].startsWith(scene + " / " + view + " / " + tag))) await shot(); }
        if (process.env.SHOTS_ALL && m === +(process.env.SHOTS_ALL)) await shot();
      }
    }
    if (errs.length) { console.log(scene + ": page errors: " + errs.slice(0, 3).join("; ")); bad++; }
    await page.close();
  }
  await ctx.close();
}
await browser.close(); s.close();
for (const [k, v] of seen) console.log(k + "  (" + v.length + " layouts)\n    " + v.slice(0, 4).join("\n    ") + (v.length > 4 ? "\n    …" : ""));
console.log(checked + " layouts measured, " + bad + " with something overlapping or off screen.");
if (bad) process.exit(1); else console.log("HUD overlap check passed.");
