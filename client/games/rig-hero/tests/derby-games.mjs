// The arenas and the other ways to win a demolition derby, with no browser: whole heats by computer drivers in every arena and every game.
//   node client/games/rig-hero/tests/derby-games.mjs        ("Derby games check passed.")      ONLY=arenas|hill|flag|waves runs one part, each in its own process otherwise
import { spawn } from "node:child_process";
import { pitWorld, field, heat, lay, REST } from "./derby-sim.mjs";
import { Damage, Heat, seats, grid, TEAMS } from "../js/derby-core.js";
import { ARENAS, GAMES, CLASSES, classOf, rigsIn, tidyPicks, threat } from "../js/derby-picks.js";
import { HILL, FLAG, patch } from "../js/derby-games.js";
import { Yard, RAM } from "../js/derby-arenas.js";
import { RIG, RIGS } from "../js/rigs.js";
const ONLY = process.env.ONLY, MIX = ["toyota-older", "chevy-k5", "porsche-gt3-rs", "ford-f150-raptor-r", "dune-buggy", "humvee"];
let bad = 0; const check = (ok, what) => { console.log((ok ? "ok    " : "FAIL  ") + what); if (!ok) bad++; };
if (!ONLY) {
  const jobs = ["lists", ...ARENAS.map(a => "arena:" + a.id), "hill:pit", "flag:yard", "waves:crusher", "hill:mud", "flag:squeeze", "hill:lake", "flag:roof", "flag:quarry", "hill:volcano", "waves:carrier", "flag:coliseum"], n = Math.max(1, (await import("node:os")).cpus().length); let code = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (jobs.length) { const j = jobs.shift(); await new Promise(ok => { const p = spawn(process.execPath, [process.argv[1]], { env: { ...process.env, ONLY: j } }); let o = ""; p.stdout.on("data", d => o += d); p.stderr.on("data", d => o += d); p.on("close", c => { process.stdout.write("[" + j + "]\n" + o); if (c) code = 1; ok(); }); }); } }));
  console.log(code ? "Derby games check FAILED." : "Derby games check passed."); process.exit(code);
}
const [part, arena] = ONLY.split(":"), { w, pit } = await pitWorld();
if (part === "lists") {
  const all = RIGS.filter(r => !r.off); check(all.every(r => CLASSES.some(c => c.id === classOf(r))), "every rig has a class"); for (const c of CLASSES) check(rigsIn(c.id, all).length >= 5, c.name + ": " + rigsIn(c.id, all).map(r => r.id).join(", "));
  check(classOf({ mass: 7000, roof: 4, cls: "small" }) === "small", "a rig's own class wins"); const D = tidyPicks({ arena: "gone", game: "nope" }); check(D.arena === "pit" && D.game === "last", "a choice that is gone falls back");
}
if (part === "arena") {
  lay(pit, arena); const Y = pit.yard; let worst = 99; for (let n = 2; n <= 6; n++) for (const T of [Array(n).fill(0), Array.from({ length: n }, (_, k) => k % 2 + 1)]) { const S = seats(T).map(k => grid(pit, k, n)); for (const [i, p] of S.entries()) { if (Y && !Y.free(p.x, p.z)) worst = -1; if (pit.out(p.x, p.z) > -3) worst = -2; for (const q of S.slice(i + 1)) worst = Math.min(worst, Math.hypot(p.x - q.x, p.z - q.z)); } if (T[0]) for (const [k, t] of T.entries()) if (S[k].x * (t === 1 ? -1 : 1) < -6) worst = -3; } check(worst > 5, "room for two to six rigs at the start (" + worst.toFixed(1) + " m apart at the least)");
  const WAYS = { lake: "Through the ice", roof: "Off the edge", carrier: "Off the edge", volcano: "Melted down", quarry: "Drowned" }; let took = 0, fell = 0; const inside = c => Y ? Y.solids.filter(s => s.on && !s.ram && Y._cut(s, c.veh.p[0], c.veh.p[2], c.veh.p[0], c.veh.p[2], -0.3) >= 0 && c.veh.p[1] < pit.y0 + 1.5).length : 0; let in_ = 0, rams = 0, out = 0;
  for (const seed of [1, 2]) { const cars = field(w, pit, MIX.slice(0, 5), "medium", seed), was = []; const r = heat(w, pit, cars, 300, H => { for (const c of cars) { in_ += inside(c); if (pit.out(c.veh.p[0], c.veh.p[2]) > (Y && Y.gaps ? 4 : 1.2) && !c.fell) out++; const q = was[c.k] || (was[c.k] = { x: 0, z: 0, n: 0, far: 0 }); if (Math.hypot(c.veh.p[0] - q.x, c.veh.p[2] - q.z) > 2) { q.x = c.veh.p[0]; q.z = c.veh.p[2]; q.n = 0; } else if (!c.dmg.dead) q.far = Math.max(q.far, q.n++ / 60); } return false; }, { game: "last", level: "medium", told: (e, h) => { if (h.ram) rams++; if (e === "fell") fell++; } }); took += cars.filter(c => c.dmg.dead === WAYS[arena]).length;
    check(r.H.done, "seed " + seed + ": over after " + r.t.toFixed(0) + " s, " + r.hits + " hits, " + r.ms.toFixed(2) + " ms a step, stood still at most " + Math.max(...was.map(q => q.far)).toFixed(0) + " s, won by " + (r.H.winner && r.H.winner.id) + "; " + cars.map(c => c.dmg.dead).join(", ")); }
  check(!in_ && !out, "nobody gets into a container or through the wall (" + in_ + ", " + out + ")"); if (WAYS[arena]) console.log("      the place itself took " + took); if (arena === "coliseum") check(fell > 0, "pillars came down: " + fell); if (arena === "crusher") check(rams > 0, "the rams hit somebody: " + rams); if (arena === "squeeze") check(pit.a < 30, "the walls have moved in: " + pit.a.toFixed(0) + " m");
  if (Y && arena === "yard") { const a = [-30, pit.y0 + 1, 0], b = [-10, pit.y0 + 1, 0]; check(Y.blocked(a, b) && !Y.blocked([-10, a[1], 0], [10, a[1], 0]), "a container stops a shell, open ground does not"); }
}
const play = (game, T, rigs, seed, max = 420) => { const cars = field(w, pit, rigs, "medium", seed), ev = {}; cars.forEach((c, i) => { c.team = T[i]; }); const S = seats(T); cars.forEach((c, i) => { const p = grid(pit, S[i], cars.length); c.veh.place(p.x, p.z, p.hd); }); if (game === "waves") { cars[0].man = true; } const r = heat(w, pit, cars, max, null, { game, level: "medium", told: (e, h) => { const k = e === "game" ? h.what : e; ev[k] = (ev[k] || 0) + 1; } }); return { r, cars, ev, R: r.H.rules }; };
if (part === "hill") { lay(pit, arena, true); for (const [seed, T] of [[1, [0, 0, 0, 0]], [2, [1, 2, 1, 2, 1]]]) { const { r, cars, ev, R } = play("hill", T, MIX.slice(0, T.length), seed); check(r.H.done && R.points(r.H.winner) >= (T[0] ? HILL.win - 0.1 : 12), (T[0] ? "teams" : "all for themselves") + ": won after " + r.t.toFixed(0) + " s, " + [...R.pts].map(([k, v]) => k + ": " + v.toFixed(0)).join(", ") + " " + JSON.stringify(ev)); check(!T[0] || r.H.places.slice(0, 2).every(c => c.team === r.H.winner.team), "places start with the winners"); } }
if (part === "flag") { lay(pit, arena, true); for (const [seed, T] of [[1, [1, 2]], [2, [1, 2, 1, 2, 1]]]) { const { r, cars, ev, R } = play("flag", T, MIX.slice(0, T.length), seed); check(r.H.done && (ev.scored > 0 || T.length < 3 && ev.taken > 1 && ev.out > 0), T.length + " rigs: " + R.score.slice(1).join(" to ") + " after " + r.t.toFixed(0) + " s " + JSON.stringify(ev)); } }
if (part === "waves") {
  lay(pit, arena, true); for (const [seed, me] of [[1, "chevy-k5"], [2, "tumbler"]]) { const rigs = [me, ...MIX.slice(0, 5).sort((a, b) => threat(RIG[a]) - threat(RIG[b]))], { r, cars, ev, R } = play("waves", [1, 2, 2, 2, 2, 2], rigs, seed, 260); check((r.H.done && cars[0].dmg.dead || R.wave > 1) && ev.wave >= 1, me + ": wave " + R.wave + " after " + r.t.toFixed(0) + " s " + JSON.stringify(ev)); }
  const c = field(w, pit, ["toyota-older"], "easy")[0]; for (let i = 0; i < 6; i++) c.dmg.take({ dmg: 12, kind: "ram", at: [0, 0, -2], dir: [0, 0, 1] }); c.dmg.wheel(0, 200, null); const e = c.dmg.engine; patch(c.dmg); check(c.dmg.engine > e + 20 && !c.veh.wheels[0].gone && c.dmg.lost === 0, "repairs between waves: " + e.toFixed(0) + " to " + c.dmg.engine.toFixed(0) + ", and the wheel is back on");
}
process.exit(bad ? 1 : 0);
