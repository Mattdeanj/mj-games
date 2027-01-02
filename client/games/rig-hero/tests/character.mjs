// node tests/character.mjs [rig ...] : somebody who is not a car is never spoken to as one: the dash, the damage picture, and the words of a fight and of getting better. In the real game, on a phone.
// Prints "Character check passed."
import { serve } from "./serve.mjs";
import fs from "node:fs";
import { afoot, alive, tell, who, figure } from "../js/character.js";
import { advise } from "../js/coach.js";
import { RIG, BOT } from "../js/rigs.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
let bad = 0; const check = (n, ok, d = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (d ? "  (" + d + ")" : "")); if (!ok) bad++; }, CAR = /engine|wheel|\btires?\b|gear|drivable|steering|radiator|\brepair\b|\bhp\b|lb-ft|\brig\b|4H|AWD|rpm|systems/i, only = process.argv.slice(2);
// every word the damage rules can say
const SAID = ["Repair", "Getting out", "Getting back in", "All systems good", "Scuffed", "Still running", "Still fighting", "Hurt", "Badly hurt", "Limping", "Engine dead", "Beaten", "Wounds", "Left leg", "Right front leg", "Nothing to fix.", "Stop first, then hold Repair.", "All fixed. Good as new.", "Drivable now.", "Drivable now. Let go to drive off, or keep holding to fix the rest.", "No repairs in a demolition.", "It has to be on its wheels first. Back to trail does that.", "It has to be on its wheels first. Flip it upright.", "Leg out. It limps on the other one.", "Beaten. Hold Repair to get out and fix it.", "Engine dead. Hold Repair to get out and fix it.", "Beaten. Repair it first.", "Damage to your rig", "Stop, then hold: you get out and fix what is broken, the worst first"];
// what is said of every place on every map, and to somebody who is getting nowhere (it was "bring 37s or bigger" to a T-Rex, and "without a winch" to somebody on a web)
{ const notes = new Set(), D = new URL("../data/", import.meta.url), walk = o => { if (o && typeof o === "object") { if (typeof o.note === "string" && o.note) notes.add(o.note); Object.values(o).forEach(walk); } };
  for (const d of fs.readdirSync(D)) for (const f of fs.statSync(new URL(d, D)).isDirectory() ? fs.readdirSync(new URL(d + "/", D)).filter(f => f.endsWith(".json")) : []) walk(JSON.parse(fs.readFileSync(new URL(d + "/" + f, D), "utf8")));
  const wrong = [...notes].map(n => afoot(RIG["t-rex"], n)).filter(t => !t || /\b(rigs?|tires?|tyres|wheels|diffs?|lockers|winch|snorkel|\d\ds)\b/.test(t.replace("Leaning Tower of Tires", ""))); check("what is at each of " + notes.size + " places", notes.size > 200 && !wrong.length, wrong.slice(0, 3).join(" / "));
  check("a car still hears all of it", [...notes].every(n => afoot(RIG["ford-bronco"], n) === n));
  const stuck = Object.values(RIG).filter(alive).map(rig => advise({ rig, wheels: [], kit: {} }, { stuckT: 6, has: () => false, tried: () => 0 }).text); check("getting nowhere", stuck.every(t => t && !CAR.test(t)), [...new Set(stuck)].join(" / ")); }
const STEEL = ["Gearbox slipping", "Radiator leaking", "Steering bent", "Engine misfiring", "Weapons out", "Gearbox dead", "No wheels left", "Front left wheel", "Rear right tire", "Front left hoof", "1 flat tire", "2 flat tires", "Engine", "Radiator", "Gearbox", "Steering", "Front left tire is gone.", "Front right wheel came off.", "Front bumper", "Radiator holed. Go easy on the gas or the engine cooks.", "Steering bent. It pulls to one side now.", "Overheating. The engine will not last."];
for (const r of [RIG["t-rex"], RIG.cowboy, RIG.kestrel, BOT]) { const k = who(r), L = SAID.concat(k === "robot" ? STEEL : []).filter(t => k !== "robot" || t !== "Engine").map(t => [t, tell(r, t)]), no = L.filter(q => (k === "robot" ? /engine|wheel|\btires?\b|gearbox|drivable|steering|radiator|flat/i : CAR).test(q[1])); check("the words for " + k, !no.length, no.map(q => q[0] + " -> " + q[1]).join("; ") || L.length + " of them"); }
check("a car is spoken to as ever", SAID.every(t => tell(RIG["ford-bronco"], t) === t) && !figure(RIG["ford-bronco"]));
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const id of only.length ? only : ["t-rex", "crocodile", "undertow", "cowboy", "coppersmith"]) {
  const c = await b.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true }), p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message)); await p.goto(s.url + "?hook=1&trail=t34&rig=" + id); await p.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 120000 });
  const q = await p.evaluate(() => {
    const a = window.__rh, g = a.game, out = {}; g.running = false; g.setDamage(true); a.hooks = { input: null }; const go = (t, y = 0) => { g.input.touch.wayY = y; for (let i = 0; i < t * 60; i++) g.tick(1 / 60); }, seen = e => [...e.querySelectorAll("*")].filter(x => !x.children.length && x.textContent && x.getClientRects().length).map(x => x.textContent).join(" | ");
    go(0.5); if (g.rig.morph) { g.forms.press(); go(3); } out.still = seen(g.hud.tele); go(2.5, 1); out.run = seen(g.hud.tele); out.prints = document.querySelectorAll(".vit-steps .on").length;
    const D = g.harm.me.dmg; go(2); D.engine = 30; D.taken = 70; D.side.front = 20; D._apply(); go(0.5); out.hurt = seen(g.harm.bar) + " | " + g.hud.tele.querySelector(".vit-life b").textContent; out.key = seen(g.harm.key);
    const B = g.harm.bar.getBoundingClientRect(), T = g.hud.tele.getBoundingClientRect(); out.side = Math.abs(B.top - T.top) < 30 && B.right <= T.left; g.harm.hold(true); const on = new Set(); for (let i = 0; i < 60 && (g.harm.fix || i < 2); i++) { go(0.5); on.add(g.harm.word.textContent); if (g.veh.tool.rest) out.lay = true; } out.words = [...on].join(" | "); g.harm.hold(false); go(2); out.end = g.harm.me.dmg.health; out.mechanic = !!(g.mechanic && g.mechanic.on); return out;
  });
  const CARS = id === "coppersmith" ? /engine|wheel|\btires?\b|gearbox|\bhp\b|lb-ft|AWD|\bft\b.*\bft\b/i : CAR, all = Object.entries(q).filter(e => typeof e[1] === "string"), no = all.filter(e => CARS.test(e[1]));
  check(id + " has a dash of its own", !no.length && /mph/.test(q.run) && q.prints >= 4 && !errs.length, q.still + " ... " + q.run + ", " + q.prints + " prints" + (no.length ? " NO: " + JSON.stringify(no) : "") + errs.join()); check(id + " says how hurt it is, beside the dash", q.side, q.hurt + "; key " + q.key); check(id + " gets better, with nobody out with a spanner", q.end > 98 && !q.mechanic && (id === "coppersmith" || q.lay), q.words + ", " + q.end); await c.close();
}
// the pause menu of a drive: nothing that is only about a car for somebody alive, all of it for a rig
for (const id of only.length ? [] : ["t-rex", "kestrel", "ford-bronco"]) {
  const c = await b.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true }), p = await c.newPage(); await p.goto(s.url + "?hook=1&trail=t34&rig=" + id); await p.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 120000 });
  const t = await p.evaluate(() => { window.__rh.game.togglePause(); return document.getElementById("sheet").textContent; }), CARS = /traction control|launch control|brake help|engine|radiator|gearbox|\btires\b/gi, got = t.match(CARS) || [];
  check(id + "'s pause menu", id === "ford-bronco" ? got.length > 5 : !got.length && /Damage/.test(t), got.join()); await c.close();
}
await b.close(); s.close && s.close(); console.log(bad ? bad + " failed" : "Character check passed."); process.exit(bad ? 1 : 0);
