// Two computers in one online room, each with a split screen: four drivers, four made-up controllers.
// node tests/split-online.mjs [trail] [shots dir]      ("Split screen online check passed.")
// Hosting and joining from the menu, everyone seeing everyone, a rig hooked across the two computers, a race for four, a rig
// changed on the trail, a computer whose connection drops and comes back, a friend who drives alone, one computer leaving.
// START=1 (and Q=medium) stops once all four stand on the trail: for a quick look at each kind of place (k3, k4, k20 ...).
// Runs the real room code (server/rigRooms.ts) on a throwaway server; needs the repo's `npm ci`.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";
import { ROOT } from "./harness.mjs";
const repo = path.resolve(ROOT, "../../.."), require = createRequire(path.join(repo, "package.json"));
process.env.TS_NODE_TRANSPILE_ONLY = "1"; process.env.TS_NODE_PROJECT = path.join(repo, "tsconfig.json"); require("ts-node/register");
const { attachRigRooms } = require(path.join(repo, "server/rigRooms.ts")), { Server } = require("socket.io");
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const [trail = "t17", shots = ""] = process.argv.slice(2);
const web = await serve(), hs = http.createServer(), io = new Server(hs); attachRigRooms(io.of("/rig")); await new Promise(r => hs.listen(0, "127.0.0.1", r));
const server = encodeURIComponent("http://127.0.0.1:" + hs.address().port);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more != null ? "  (" + (typeof more === "string" ? more : JSON.stringify(more)) + ")" : "")); if (!ok) bad++; return ok; };
const dist = (a, c) => Math.hypot(a[0] - c[0], a[2] - c[2]);

async function computer(name, rig) {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 560 } }), page = await ctx.newPage();
  page.on("pageerror", e => check(false, name + ": page error " + e.message)); page.on("console", m => { if (m.type() === "error" && !/404|WebSocket|ERR_/.test(m.text())) check(false, name + ": console " + m.text().slice(0, 200)); });
  await page.addInitScript(([name, rig, Q]) => {
    if (window.parent !== window) return;
    localStorage.setItem("rig-hero-v1", JSON.stringify({ name, rig, gear: ["tow-strap"], gearMine: 1, split: { layout: "side", quality: Q }, settings: { quality: Q, sound: false, units: "mi", time: "trail", weather: "clear" } }));
    const pad = index => ({ id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    const pads = window.__pads = [pad(0), pad(1), null, null]; navigator.getGamepads = () => pads;
  }, [name, rig, process.env.Q || "low"]);
  await page.goto(web.url + "?hook=1&post=0&server=" + server); await page.waitForSelector("#menu .tile");
  const set = (k, i, v) => page.evaluate(([k, i, v]) => { const x = window.__pads[k].buttons[i]; x.value = v; x.pressed = v > 0.1; }, [k, i, v]);
  const c = { page, name, set, press: async (k, i) => { await set(k, i, 1); await page.waitForTimeout(150); await set(k, i, 0); await page.waitForTimeout(150); } };
  c.half = async (n, fn, arg) => page.frames().find(f => f.url().includes("seat=" + n)).evaluate(fn, arg);
  c.wait = async (n, fn, arg, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await (n ? c.half(n, fn, arg) : page.evaluate(fn, arg)).catch(() => false)) return true; await page.waitForTimeout(150); } return false; };
  c.click = (n, re) => (n ? (f, a) => c.half(n, f, a) : (f, a) => page.evaluate(f, a))(re => { const k = [...document.querySelectorAll("button")].find(x => x.getClientRects().length && !x.disabled && new RegExp(re, "i").test(x.textContent.trim())); if (k) k.click(); return !!k; }, re);
  c.see = n => c.half(n, () => { const g = window.__rh.game; return { you: g.net.you, s: g.s, p: [...g.veh.p], rig: g.rig.id, strap: !!g.veh.strap, room: g.hud.room.textContent, race: g.race ? g.race.state : "", others: [...g.remotes.values()].filter(r => r && r.seen).map(r => ({ id: r.id, name: r.name, near: r.near, rig: r.rig.id, p: [...r.veh.p] })) }; });
  await page.evaluate(() => window.__rh.splitScreen()); await c.press(0, 0); await c.press(1, 0);
  return c;
}
const go = async c => {      // both Garages ready, both halves driving
  for (const n of [1, 2]) if (!check(await c.wait(n, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText)), c.name + ", half " + n + ": at its Garage")) throw new Error("no Garage");
  for (const n of [1, 2]) await c.click(n, "^Ready$");
  for (const n of [1, 2]) if (!check(await c.wait(n, () => window.__rh.game && window.__rh.game.running, null, 200000), c.name + ", half " + n + ": on the trail")) throw new Error("no drive");
  for (const n of [1, 2]) await c.half(n, () => { const g = window.__rh.game, draw = g.render.bind(g); let k = 0; g.render = () => { if (k++ % 40 === 0) draw(); }; window.__rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; });
};
const all = async () => { const o = []; for (const c of [A, B]) for (const n of [1, 2]) o.push(await c.see(n)); return o; };
const full = async (ms = 60000) => { let ok = true; for (const c of [A, B]) for (const n of [1, 2]) ok = await c.wait(n, () => [...window.__rh.game.remotes.values()].filter(r => r && r.seen).length === 3 && window.__rh.game.remotes.size === 3, null, ms) && ok; return ok; };
const shot = async (c, name) => { if (shots) { await c.page.waitForTimeout(1500); await c.page.screenshot({ path: shots + "/" + name + ".png" }); } };
let A, B;
try {
  [A, B] = await Promise.all([computer("Ann", "jeep-wrangler-jl"), computer("Bo", "toyota-4runner")]);
  // ---- hosting
  check(await A.click(0, "^Host a room$"), "the menu can host a room"); await A.click(0, "^Pick a trail$"); await A.page.evaluate(t => window.__rh.drive(t), trail);
  await go(A); const code = await A.page.evaluate(() => window.__rh.split.room.code);
  check(/^[A-Z]{4}$/.test(code), "the pair is in a room with a four-letter code", code); check((await A.see(1)).room === "Room " + code + " · waiting for a friend", "the drive shows the code and that it waits for a friend", (await A.see(1)).room);
  // ---- joining, the code put in key by key
  await B.click(0, "^Join a room$"); check(!(await B.click(0, "^Join the room$")), "no joining before the code is in"); for (const ch of code) await B.click(0, "^" + ch + "$"); await shot(B, "o1-join");
  check(await B.click(0, "^Join the room$"), "the code can be put in with keys on the screen"); await B.wait(0, () => document.querySelectorAll(".split iframe").length === 2);
  await B.wait(1, () => window.__rh && /pick your rig/i.test(document.getElementById("menu").innerText)); await shot(B, "o2-garage");
  await go(B); check(await B.half(1, () => window.__rh.game.trailId) === trail, "they land on the host's trail");
  check(await full(), "all four see the three others"); await A.page.waitForTimeout(3000); let S = await all();
  check(new Set(S.map(x => x.you)).size === 4, "four seats in the room", S.map(x => x.you)); check(S.every(x => x.room.startsWith("Room " + code + " · ") && /4 drivers$|lagging$|no signal$|is slow$/.test(x.room)), "each screen counts four drivers, or names one whose connection is poor (four halves drawn in software are slow to report)", S.map(x => x.room));
  check(S.every(x => x.others.filter(o => o.near).length === 1), "each has one mate on its own computer"); check([...S[0].others.map(o => o.name)].sort().join() === "Ann P2,Bo P1,Bo P2", "names say who is who", S[0].others.map(o => o.name));
  const gaps = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) gaps.push(+dist(S[i].p, S[j].p).toFixed(1)); check(Math.min(...gaps) > 4, "all four set down clear of each other", gaps);
  const off = () => Math.max(...S.flatMap(x => x.others.map(o => dist(o.p, S.find(y => y.you === o.id).p)))); check(off() < 0.5, "every screen has every rig in its place", off().toFixed(2) + " m at most");
  await shot(A, "o3-four"); await shot(B, "o4-four");
  if (process.env.START) {      // what a frame costs in each half, both halves of the host counted together
    const cost = await A.page.evaluate(() => { let c = 0, t = 0; for (const f of document.querySelectorAll(".split iframe")) { const g = f.contentWindow.__rh.game, I = g.renderer.info; I.autoReset = false; I.reset(); for (let i = 0; i < 40; i++) g.render(); c += I.render.calls; t += I.render.triangles; } return Math.round(c) + " draw calls, " + Math.round(t / 1000) + "k triangles"; });
    console.log("  a frame on the host: " + cost); throw null;
  }
  // ---- a strap from one computer to the other
  for (const [c, n, s] of [[A, 2, 60], [B, 1, 51], [A, 1, 80], [B, 2, 35]]) await c.half(n, s => window.__rh.game._spawn(s, true), s); await A.page.waitForTimeout(4000);
  await B.half(1, () => window.__rh.game.toggleStrap()); check(await A.wait(2, () => !!window.__rh.game.veh.strap, null, 8000), "Bo's player 1 straps Ann's player 2", await B.half(1, () => window.__rh.game.hud.hint.textContent));
  S = await all(); check(S[1].strap && S[2].strap && !S[0].strap && !S[3].strap, "and nobody else is on it"); await A.half(2, () => window.__rh.game.convoy.strap && window.__rh.game.toggleStrap()); check(await B.wait(1, () => !window.__rh.game.veh.strap, null, 8000), "either end takes it off");
  // ---- a race called on one half lines up all four
  await B.half(2, () => window.__rh.game.race.press()); for (const [c, n] of [[A, 1], [A, 2], [B, 1]]) check(await c.wait(n, () => window.__rh.game.check.open, null, 8000), c.name + "'s player " + n + " is asked");
  await A.half(1, () => window.__rh.game.check.answer(1)); await B.half(1, () => window.__rh.game.check.answer(1)); await A.page.waitForTimeout(2500); check((await all()).every(x => x.race === "idle"), "with three of four set nothing starts"); await shot(A, "o5-ready"); await A.half(2, () => window.__rh.game.check.answer(1));
  let on = true; for (const c of [A, B]) for (const n of [1, 2]) on = await c.wait(n, () => window.__rh.game.race.state !== "idle", null, 8000) && on; check(on, "the fourth is set: it starts for all four");
  { const at = []; for (const c of [A, B]) for (const n of [1, 2]) at.push(await c.half(n, () => Date.now() + window.__rh.game.race.zero - performance.now())); check(Math.max(...at) - Math.min(...at) < 90, "with the green at one moment", (Math.max(...at) - Math.min(...at)).toFixed(0) + " ms apart at most"); }
  await A.page.waitForTimeout(2500); S = await all(); { const g = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) g.push(+dist(S[i].p, S[j].p).toFixed(1)); check(Math.min(...g) > 2.2, "each on a grid place of their own", g); }
  // ---- a computer drops off the network and comes back
  const was = S.map(x => x.you); await B.page.evaluate(() => { for (const n of window.__rh.split.room.nets) n.sock.io.engine.close(); });
  check(await B.wait(1, was => window.__rh.game.net.you !== was, was[2], 40000) && await B.wait(2, was => window.__rh.game.net.you !== was, was[3], 40000), "a dropped connection takes its two seats again"); check(await full(), "and all four are back, with nobody there twice"); S = await all(); check(new Set(S.map(x => x.you)).size === 4 && S.every(x => x.others.every(o => S.some(y => y.you === o.id))), "under the seats they have now", S.map(x => x.you));
  // ---- a rig changed on the trail
  await B.half(2, () => { const a = window.__rh, g = a.game; g.race && g.race.cancel && g.race.cancel(); return a.seat.net._seat("join", {}, { name: a.seat.callsign, rig: "suzuki-jimny", gear: [] }); });
  check(await A.wait(1, () => [...window.__rh.game.remotes.values()].some(r => r && r.name === "Bo P2" && r.rig.id === "suzuki-jimny"), null, 20000) && await B.wait(1, () => [...window.__rh.game.remotes.values()].some(r => r && r.near && r.rig.id === "suzuki-jimny"), null, 20000), "a new rig shows on both computers");
  // ---- everyone to the lead rig, across the two computers
  for (const c of [A, B]) for (const n of [1, 2]) await c.half(n, () => { const g = window.__rh.game; g.race.state = "idle"; }); await full(); await A.half(1, () => window.__rh.game._spawn(600, true)); await A.page.waitForTimeout(2500); console.log("  " + JSON.stringify(await B.half(1, () => { const g = window.__rh.game, R = g.regroup; const o = { hidden: R.key.hidden, state: g.race.state, done: g.done, busy: g.busy, all: R._all().map(q => [q.id, Math.round(q.s)]), paused: g.paused }; R.press(); return o; }))); await A.page.waitForTimeout(3000); S = await all();
  { const g = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) g.push(+dist(S[i].p, S[j].p).toFixed(1)); check(Math.min(...g) > 4 && Math.max(...g) < 60, "Regroup from the computer that is behind brings all four together, clear of each other", g); }
  // ---- the host's pair picks the next trail (on the half whose seat is not the host's own)
  check(!(await B.half(2, () => window.__rh.game.net.isHost)) && await A.half(2, () => window.__rh.game.net.isHost), "either driver at the host's computer may pick, nobody at the other"); const seats = S.map(x => x.you); await A.half(2, () => window.__rh.goNext("t5"));
  { let ok = true; for (const c of [A, B]) for (const n of [1, 2]) ok = await c.wait(n, () => window.__rh.game && window.__rh.game.trailId === "t5" && window.__rh.game.running, null, 240000) && ok; check(ok, "all four are on the next trail"); }
  for (const c of [A, B]) for (const n of [1, 2]) await c.half(n, () => { const g = window.__rh.game, draw = g.render.bind(g); let k = 0; g.render = () => { if (k++ % 40 === 0) draw(); }; }); check(await full(), "and see each other"); await A.page.waitForTimeout(3000); S = await all(); check(S.map(x => x.you).join() === seats.join(), "in the seats they had"); { const g = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) g.push(+dist(S[i].p, S[j].p).toFixed(1)); check(Math.min(...g) > 4, "clear of each other", g); } await shot(A, "o6-next");
  // ---- one computer leaves; a third cannot take a split screen into a room with one seat
  await B.half(1, () => { window.__rh.leave(); window.__rh.leave(); }); check(await A.wait(1, () => window.__rh.game.remotes.size === 1, null, 10000) && await A.wait(2, () => window.__rh.game.remotes.size === 1, null, 10000), "a computer that ends its split screen leaves the room"); check(/waiting for a friend/.test((await A.see(1)).room), "and the room waits for a friend again");
  check(await B.wait(0, () => !document.querySelector(".split") && /Split screen$/i.test(document.querySelector("#menu h2").textContent), null, 8000), "it is back at the split screen menu");
  await B.page.evaluate(async ([code]) => { const { Net } = await import("./js/net.js"), n = window.__solo = new Net(decodeURIComponent(new URLSearchParams(location.search).get("server"))); await n.open(); await n.join(code, { name: "Cy", rig: "ford-bronco", gear: [] }); }, [code]);
  check(await A.wait(1, () => window.__rh.game.net.drivers.some(d => d.name === "Cy"), null, 10000), "a friend who drives alone can join too"); await B.click(0, "^Join the room$");
  check(await B.wait(0, () => /one seat left/.test(document.getElementById("sheet").innerText), null, 10000), "a split screen is told when only one seat is left");
} catch (e) { if (e) check(false, "ran to the end: " + e.message); }
await b.close(); web.close(); io.close(); hs.close(); if (bad) { console.log(bad + " split screen online check(s) failed."); process.exit(1); } console.log("Split screen online check passed."); process.exit(0);
