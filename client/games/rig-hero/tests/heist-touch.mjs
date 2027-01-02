// node tests/heist-touch.mjs [rigs or views, by name: kestrel,phone]
// The parts of a heist you do with your hands (js/heist-hands-ui.js, js/heist-visit.js), with every kind of driving controls there is: the pedals, two
// sticks, the web slinger's and the ranger's keys, a tank's, a robot's and a helicopter's. (Kid controls sit a heist out.) At the door (Play, Watch, Skip), at each bit of
// work, throwing bags, watching, outside again, with the crew's calls open and riding with a friend: nothing of the driving screen may lie on
// the panel or take a touch meant for it, the panel is whole on the screen, and there is always a control left to drive or walk away with.
// PART=1/3 takes every third rig. SHOTS=dir keeps a picture of every failure, SHOTS_ALL=1 of everything. ("Heist touch check passed.")
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const RIGS = [["kestrel"], ["jeep-wrangler-jl", "full"], ["meridian"], ["ibex-walker"], ["m1-abrams"], ["crocodile"], ["cowboy"], ["caldera"], ["tamarack"], ["undertow"], ["t-rex"], ["princess"], ["coppersmith"], ["coppersmith", "robot"], ["apache"], ["aston-db5", "full"], ["tumbler", "full"], ["tesla-roadster", "full"], ["excavator"], ["bulldozer"]];
const VIEWS = [["phone", 393, 852, [0, 0, 0, 0]], ["phone-app", 393, 852, [59, 0, 34, 0]], ["phone-short", 393, 660, [0, 0, 0, 0]], ["phone-small", 375, 667, [0, 0, 0, 0]], ["phone-side", 852, 393, [0, 0, 0, 0]], ["phone-side-app", 852, 393, [0, 59, 21, 59]], ["phone-side-short", 760, 340, [0, 0, 0, 0]], ["ipad", 820, 1180, [24, 0, 20, 0]], ["ipad-side", 1180, 820, [24, 0, 20, 0]], ["half", 767, 730, [0, 0, 0, 0]], ["half-small", 639, 620, [0, 0, 0, 0]], ["half-stack", 1536, 363, [0, 0, 0, 0]], ["half-stack-small", 1366, 326, [0, 0, 0, 0]]];
const STAGES = ["pick", "wires", "dial", "cut", "grab", "watch", "outside", "calls", "riding"];
const want = (process.argv[2] || "").split(",").filter(Boolean), names = VIEWS.map(v => v[0]), onlyV = want.filter(w => names.includes(w)), onlyR = want.filter(w => !names.includes(w)), SHOTS = process.env.SHOTS, [part, parts] = (process.env.PART || "1/1").split("/").map(Number);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let n = 0, bad = 0; const seen = new Map();

// in the page: bring the heist to one of its stages
const stage = st => {
  const g = window.__rh.game, h = g.heist, V = h.visit, H = V.hands, c = h.chase, p = c.job.piles[0], R = g.hud.root; if (h.calls) h.calls.hidden = true; R.classList.remove("is-riding");
  c.safe = true; c.state = "go"; c.form = null; c.credit = 0; c.job.load = 0; c.cops.forEach(q => { q.out = true; }); for (const q of c.job.piles) q.left = Math.max(q.left, 3);
  const far = st === "calls" || st === "riding"; g.veh.place(p.x - p.tx * (far ? 70 : 3), p.z - p.tz * (far ? 70 : 3), Math.atan2(p.tx, -p.tz)); g.veh.v[0] = g.veh.v[1] = g.veh.v[2] = 0;
  H.mode = ""; H.marks = []; H.list = []; H._drop(); V.still = 0; if (st !== "pick") { H.mode = st === "watch" || st === "outside" ? "watch" : "play"; H.list = ["wires", "dial", "cut"].includes(st) ? [st] : []; if (st === "grab" || st === "outside") c.form = { score: 0 }; }
  const go = k => { for (let i = 0; i < k; i++) g.tick(1 / 30); }; go(25); if (st === "pick" && !H.stage) go(40);
  if (st === "outside") { if (V.on) V.flip(); go(20); }
  if (st === "calls") h.askCrew(true); if (st === "riding") R.classList.add("is-riding");
  return H.stage || (V.on ? "inside" : V.can ? "at the door" : "driving");
};
// in the page: what lies where
const measure = ([st, sa]) => {
  const g = window.__rh.game, R = g.hud.root, root = document.documentElement.style; ["t", "r", "b", "l"].forEach((k, i) => root.setProperty("--safe-" + k, sa[i] + "px")); g.hud.frame(0.016); g.hud.sync(); g.hud.fit(true); g.heist.visit._say = ""; for (let i = 0; i < (sa.some(Boolean) ? 17 : 2); i++) { g.tick(1 / 30); g.heist.sync(0.03); }      // (a notch that comes with the same size of screen is seen at the next look, a quarter of a second on)
  const out = [], W = innerWidth, H = innerHeight, q = e => e.getBoundingClientRect(), vis = e => { const r = q(e), cs = getComputedStyle(e); if (r.width < 3 || r.height < 3 || cs.visibility === "hidden" || !e.checkVisibility()) return false; for (let p = e; p && p !== document.body; p = p.parentElement) if (+getComputedStyle(p).opacity < 0.05) return false; return true; }, name = e => (e.getAttribute("class") || e.tagName).split(" ").slice(0, 2).join(".") + (e.textContent.trim() ? " '" + e.textContent.trim().slice(0, 12) + "'" : "");
  const mine = [".in-hands", ".in-key", ".in-tip", ".crewcalls"].flatMap(k => [...document.querySelectorAll(k)]).filter(vis), need = { pick: ".in-hands", wires: ".in-hands", dial: ".in-hands", cut: ".in-hands", grab: ".in-hands", outside: ".in-key", calls: ".crewcalls" }[st]; if (need && !mine.some(e => e.matches(need))) out.push("no " + need);
  // everything of the driving screen that shows or takes a touch: a thing with a picture of its own, not the boxes that hold them
  const all = [...R.querySelectorAll("*")].filter(e => !e.closest(".crewcalls") && !e.closest("svg *") && !/^(hud-|web-aim|timeflash|gun-)/.test(e.className || "") && vis(e)).filter(e => { const c = getComputedStyle(e); return e.matches("button, .wstick, .steer, canvas, svg") || c.pointerEvents !== "none" && e.children.length === 0 || [...e.childNodes].some(x => x.nodeType === 3 && x.data.trim()) || c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent" || parseFloat(c.borderTopWidth) > 0; });
  for (const m of mine) { const a = q(m); if (a.left < -1 || a.top < -1 || a.right > W + 1 || a.bottom > H + 1) out.push(m.className + " off the screen"); const hits = all.filter(e => { const b = q(e); return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5; }); for (const e of hits) if (!hits.some(x => x !== e && x.contains(e))) out.push(name(e) + " on " + m.className);
    for (const o of mine) if (o !== m && !o.contains(m) && !m.contains(o)) { const b = q(o); if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5) out.push(o.className + " on " + m.className); }
    // and a finger anywhere on it reaches it (not in the rounded corners)
    if (!m.matches(".in-tip, .crewcalls")) for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const x = a.left + 7 + (a.width - 14) * i / 6, y = a.top + 7 + (a.height - 14) * j / 6, t = document.elementFromPoint(x, y); if (!t || !m.contains(t)) { out.push("a touch on " + m.className + " goes to " + (t ? name(t) : "nothing")); i = j = 9; } }
  }
  for (const b of document.querySelectorAll(".in-hands button, .crewcall")) if (vis(b)) { const r = q(b), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); if (!b.contains(t)) out.push(name(b) + " cannot be tapped"); }
  // a way to leave: the gas, or the stick
  if (need === ".in-hands") { const way = [...R.querySelectorAll(".pedal.gas, .wstick.go"), ...R.querySelectorAll(".kid-go, .kidpad, .kid-pad")].filter(vis).filter(e => { const r = q(e), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return t && (e === t || e.contains(t)); }); if (!way.length) out.push("nothing left to drive away with"); }
  return [...new Set(out)];
};
for (const [rig, how] of RIGS.filter((x, i) => i % parts === part - 1)) {
  const label = rig + (how ? "-" + how : ""); if (onlyR.length && !onlyR.some(f => label.includes(f))) continue;
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push((e.stack || e.message).split("\n").slice(0, 3).join(" < ")));
  await page.addInitScript(([rig]) => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gearMine: 1, heist: { crew: ["teo", "dot", "wren", "ollie"], gadget: "jammer", city: "k20", job: "bank" }, settings: { quality: "low", sound: false, hideActs: false, hideDash: false } })), [rig]);
  await page.goto(s.url + "?trail=k20&mode=chase&rig=" + rig + (how === "full" ? "&gear=winch,nitrous,thrusters,traction-boards,shovel" : "") + "&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running && window.__rh.game.heist && window.__rh.game.heist.visit && window.__rh.game.heist.visit.room, null, { timeout: 120000 }).catch(() => { throw new Error(label + " did not start"); });
  await page.evaluate(how => { const g = window.__rh.game; g._frame = () => {}; g.input.read = () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false, way: { x: 0, y: 0 } }); if (how === "robot") { g.forms.press(); for (let i = 0; i < 180; i++) g.tick(1 / 60); } if (how === "full") { if (g.gadgets && g.gadgets.panel) g.gadgets.panel.hidden = false; if (g.hud.shifter.el) g.hud.shifter.set(true, true); } }, how);
  for (const st of STAGES) { const is = await page.evaluate(stage, st); if (process.env.SAY) console.log(label, st, "->", is);
    for (const [view, W, H, sa] of VIEWS) { if (onlyV.length && !onlyV.includes(view)) continue; await page.setViewportSize({ width: W, height: H }); const out = await page.evaluate(measure, [st, sa]); n++; if (out.length) { bad++; for (const o of out) { const k = label + ": " + o; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(st + "/" + view); } } if (SHOTS && (out.length || process.env.SHOTS_ALL)) { await page.evaluate(() => { const g = window.__rh.game; g._lr = 0; g.render(); }); await page.screenshot({ path: SHOTS + "/" + label + "_" + st + "_" + view + ".png" }); } } }
  if (errs.length) { bad++; console.log(label + ": page errors " + errs.slice(0, 3).join(" | ")); } console.log(label + " looked at"); await ctx.close();
}
await browser.close(); s.close(); for (const [k, v] of seen) console.log(k + "  (" + v.length + ": " + v.slice(0, 5).join(", ") + (v.length > 5 ? " …" : "") + ")"); console.log(n + " screens looked at, " + bad + " with something in the way."); if (bad) process.exit(1); console.log("Heist touch check passed.");
