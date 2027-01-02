// The racing and the demolition menus (the owner, 2027-01-01: "a separate type of main menu when you go over to the racing, and then a
// different type of main menu when you go over to demolition. And then we can tailor those menus more to each"). Each is what the
// camp is to crawling (js/home.js): your rig in a place, the things in it are the choices, and one big key for what is done most.
// This is their words and keys; the pictures are js/event-view.js. openEvent(app, "race" | "derby" | "heist") is called by App.home.
//
// What stands behind the keys comes in the same order as at the camp: a still from last time, or the rig's print; then the live
// picture. Low keeps the still and lets the 3D go. Elsewhere the picture is kept between menus (App._putAway).
import { costars } from "./co-stars.js";
import { arenaOf, ARENAS, gameOf, GAMES } from "./derby-picks.js";
import { DERBY_LEVELS } from "./derby-core.js";
import { JOBS } from "./heist-jobs.js";
import { friendsScreen, heistSave, jobs, plan, planned, spendScreen, start, stash, wallScreen, warmTown } from "./heist-menu.js";
import { CITIES, money } from "./heist.js";
import { DOORS } from "./heist-ways.js";
import { lootOf } from "./hideout-set.js";
import { POLICE_LEVELS } from "./police.js";
import { eventScreen, kindOf } from "./events.js";
import { EventView } from "./event-view.js";
import { openBill } from "./bill.js";
import { stageOf } from "./bill-view.js";
import { fmtTime } from "./hud.js";
import { btn, el, menuOf, place as labels, swipes, tabs, tile } from "./menu-parts.js";
import { canHost, PIT } from "./net.js";
import { LEVELS } from "./race.js";
import { lapsOn } from "./laps.js";
import { openPit } from "./pit.js";
import { place as nth } from "./race-core.js";
import { fmtStage } from "./rally.js";
import { RIG } from "./rigs.js";
import { drivable } from "./trip.js";
import { miles } from "./units.js";

const LOOK = 3, KEPT = p => "rig-hero-still-" + p;      // LOOK: one more each time a picture is drawn differently
const many = (n, one) => n + " " + one + (n === 1 ? "" : "s");

// ---------------------------------------------------------------- what each menu offers
// spots: [[id, title, a line under it, what it does]], each over the thing of that name in the picture. more: the rest, as
// [icon, title, a line under it, what it does]: two fit as keys, and a longer list is folded into a sheet.
// the tracks and hills with a best time on them (the strip and the stage keep their own)
const timed = app => app.catalog.trails.filter(t => { const b = (app.save.best || {})[t.id]; return b && b.time && menuOf(t.id) === "race" && !t.drag && !t.rally; });
function racing(app) {
  const S = app.save, R = app._raceSave(), T = id => app.catalog.trails.find(t => t.id === id && t.built), was = app.mode; app.mode = "race"; const last = S.race.trail && T(S.race.trail), t = last && drivable(app, last) ? last : T("k5") || app.catalog.trails.find(t => drivable(app, t)); app.mode = was;
  const won = Object.values(S.raceBest || {}).filter(b => b.pos === 1).length, times = timed(app).length + Object.values(S.drag || {}).filter(b => b && b.et).length + Object.values(S.rally || {}).filter(b => b && (b.time || b.t || b.total)).length;
  return {
    drive: t && { art: app.trailSrc(t), kicker: last === t ? "Race again" : "Lights out", name: t.name, sub: many(R.n, "opponent") + " · " + LEVELS[R.level].name.toLowerCase() + " · " + (R.end !== "full" ? R.end + "\u00a0race" : kindOf(t.id) === "circuit" && lapsOn(R.laps, t.built.length) > 1 ? lapsOn(R.laps, t.built.length) + "\u00a0laps" : miles(t.built.length, { gap: "\u00a0" })), go: "Race", fn: () => { app.mode = "race"; app.drive(t.id); } },
    spots: [["tracks", "Tracks", "The maps on the pit wall", () => S.pitList ? eventScreen(app) : openPit(app)], ["rivals", "Opponents", many(R.n, "computer rig") + ", " + LEVELS[R.level].name.toLowerCase(), () => app.raceScreen()], ["garage", "Garage", RIG[S.rig].name, () => app._myRig("race", () => app.home())],
      ["friends", "Friends", "Online or split screen", () => { if (t && canHost(t.id)) app.hostPick = t.id; app.onlineSheet(); }], ["records", "Records", won ? many(won, "win") : times ? many(times, "best time") : Object.keys(S.raceBest || {}).length ? "No win yet" : "Nothing in it yet", () => records(app)]],
    more: [["free", "Free drive", "No clock, nobody to beat", () => eventScreen(app, "free")]], moreName: "More ways to race"
  };
}
function demolition(app) {
  const S = app.save, D = app._derbySave(), W = gameOf(D), waves = W.id === "waves", best = W.id === "last" && D.best[D.level], far = waves && D.waves[D.level], ride = RIG[S.rig];
  return {
    drive: { art: app.trailSrc(app.catalog.trails.find(t => t.id === "k4")), kicker: best ? "Your best here: " + nth(best.pos) + " of " + best.of : far ? "Your best: wave " + far : "Nobody goes home clean", name: W.name, sub: arenaOf(D).name + " · " + (waves ? "" : many(D.n, "opponent") + " · ") + DERBY_LEVELS[D.level].name.toLowerCase(), go: "Smash", fn: () => { app.mode = "derby"; app.drive("k4"); } },
    spots: [["arena", "Arena", arenaOf(D).name, () => S.arenaList ? app.arenaSheet(() => app.home(), true) : openBill(app)], ["ways", "Ways to win", W.name, () => app.gameSheet(() => app.home())], ["rivals", "Opponents", (waves ? "Wave after wave" : many(D.n, "computer rig")) + ", " + DERBY_LEVELS[D.level].name.toLowerCase(), () => app.derbyScreen()], ["garage", "Garage", ride.name, () => app._myRig("derby", () => app.home())],
      ["friends", "Friends", "Online or split screen", () => { app.hostPick = PIT; app.onlineSheet(); }]],
    more: [["ways", "Freestyle arena", "Ramps, tricks and points", () => { app.mode = ""; app.drive("k4"); }], ["claws", "Lost Basin", "The animals' home: hunt and wreck", () => { app.mode = ""; app.drive("p2"); }]], moreName: "More ways to wreck"
  };
}
// The heists: a warehouse, with the job on the table, the posters on the wall and what you got away with in the middle of the floor
function heists(app) {
  const S = app.save, H = heistSave(app), j = planned(H), best = j.best, n = Object.keys(H.best).filter(k => !k.endsWith(":big")).length, towns = Object.entries(CITIES).filter(([id]) => app.catalog.trails.some(t => t.id === id && t.built)), to = (id, name) => ["free", name, "No police, no clock", () => { app.mode = ""; app.cruise = true; app.trip = null; app.drive(id); }], race = (id, name) => ["race", "Race " + name, "Through the streets against the others", () => { app.mode = "race"; app.trip = null; app.drive(id); }];
  return {
    drive: { art: app.trailSrc(app.catalog.trails.find(t => t.id === H.city)), kicker: best ? "Your best: " + money(best.gold) : "Up to " + money(j.pay), name: j.name, sub: CITIES[H.city].name + " · " + POLICE_LEVELS[H.level].name.toLowerCase() + " · " + DOORS[H.plan.door].name.toLowerCase(), go: "Go", fn: () => start(app) },
    spots: [["board", "Jobs", j.name, () => jobs(app)], ["plan", "Plan it", "Ways in, ways out, gadgets, crew", () => plan(app)], ["wanted", "Wanted", n ? n + " of " + Object.keys(CITIES).length * Object.keys(JOBS).length + " jobs done" : "Nobody knows you yet", () => wallScreen(app)], ["garage", "Garage", RIG[S.rig].name, () => app._myRig("heist", () => app.home())], ["spend", "Spend it", "Things for the hideout", () => spendScreen(app)],
      ["friends", "Friends", "One crew, or cops and robbers", () => friendsScreen(app)]],
    more: [...towns.map(([id, c]) => to(id, "Cruise " + c.name)), ...towns.map(([id, c]) => race(id, c.name)),
      ["hunted", "Hunted", "Night in the Amazon, with a T-Rex after you", () => app.huntScreen()]], moreName: "More ways to play"
  };
}

// ---------------------------------------------------------------- their sheets
// One thing out of a list (js/derby-picks.js), with what each one is. The pick is kept, and after() is called with the sheet gone.
export function pickSheet(app, title, list, cur, set, after, other) {
  const box = el("div", "picks"); box.setAttribute("role", "radiogroup"); box.setAttribute("aria-label", title);
  for (const q of list) { const b = el("button", "pick"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(q.id === cur)); b.dataset.id = q.id; const h = el("span", "head"); h.append(el("b", null, q.name), el("i", null, q.small || "")); b.append(h, el("span", "note", (q.note || "") + (q.teams === "always" ? " Always in teams." : ""))); b.onclick = () => { set(q.id); app.persist(); app.closeSheet(); after && after(); }; box.append(b); }
  app.openSheet(el("h2", null, title), box, ...(other ? [other] : []), btn("Close", "", () => app.closeSheet()));
}
// (posters: on the demolition menu, where the same arenas are posters on a wall, js/bill.js)
export const arenaSheet = (app, after, posters) => { const D = app._derbySave(); pickSheet(app, "Pick the arena", ARENAS, arenaOf(D).id, id => { D.arena = id; }, after, posters && btn("Show the posters", "", () => { app.save.arenaList = false; app.persist(); app.closeSheet(); openBill(app); })); };
export const gameSheet = (app, after) => { const D = app._derbySave(); pickSheet(app, "Ways to win", GAMES, gameOf(D).id, id => { D.game = id; }, after); };

function records(app) {
  const S = app.save, name = id => (app.catalog.trails.find(t => t.id === id) || { name: id }).name, dl = el("dl", "result"), row = (a, b, why) => { dl.append(el("dt", null, a), el("dd", null, b)); if (why) dl.append(el("dd", "why", why)); };
  for (const t of timed(app)) { const b = S.best[t.id]; row(name(t.id), fmtTime(b.time), ["Best time", app.rigName(b.rig)].join(" · ")); }
  for (const [id, b] of Object.entries(S.raceBest || {})) row(name(id), nth(b.pos) + " of " + b.of, ["Best race", LEVELS[b.level] && LEVELS[b.level].name, app.rigName(b.rig), b.time ? fmtTime(b.time) : ""].filter(Boolean).join(" · "));
  for (const [k, b] of Object.entries(S.drag || {})) if (b && b.et) row("Drag strip", b.et.toFixed(2) + " s", dragKey(app, k) + Math.round(b.mph) + " mph");
  for (const [id, b] of Object.entries(S.rally || {})) { const q = b && (b.time || b.t || b.total); if (q) row(name(id), fmtStage(q), b.rig ? app.rigName(b.rig) : ""); }
  app.openSheet(el("h2", null, "Records"), dl.children.length ? dl : el("p", "sub", "Nothing here yet. Race, or put a time on a track, the drag strip or the rally stage, and it is written down."), btn("Close", "", () => app.closeSheet()));
}
const dragKey = (app, k) => { const r = Object.keys(RIG).filter(id => k.includes(id)).sort((a, b) => b.length - a.length)[0]; return r ? app.rigName(r) + " · " : ""; };

// ---------------------------------------------------------------- the menu itself
const kept = (app, place) => { const A = app._stills || (app._stills = {}); if (!(place in A)) try { A[place] = JSON.parse(localStorage.getItem(KEPT(place))); } catch (e) { A[place] = null; } return A[place] || (A[place] = { stood: {} }); };
const keep = (app, place) => { const q = app._stills[place]; try { localStorage.setItem(KEPT(place), JSON.stringify(q)); } catch (e) { /* private mode, or no room for it */ } };

export function openEvent(app, place, warm) {
  const S = app.save, rig = RIG[S.rig], low = app.settings.quality === "low", M = place === "race" ? racing(app) : place === "heist" ? heists(app) : demolition(app), was = kept(app, place), ids = app.build(), mud = S.mud && S.mud[rig.id];
  const company = costars(place, rig.id), loot = place === "heist" ? stash(app) : null;
  const pic = el("div", "camp-pic"), img = el("img", "camp-still"), top = el("header", "camp-top"), h1 = el("h1"), dock = [], marks = el("div", "camp-marks"); marks.setAttribute("role", "group"); marks.setAttribute("aria-label", place === "race" ? "Around the grid" : place === "heist" ? "Around the hideout" : "Around the yard");
  h1.append("Rig ", el("span", null, "Hero")); top.append(h1, tabs(app, place)); img.alt = ""; const mine = was.src && was.rig === rig.id; img.src = mine ? was.src : app.rigArt(rig); img.classList.toggle("print", !mine); if (mine) img.dataset.key = was.key; pic.append(img);
  if (M.drive) {
    const d = M.drive, p = el("button", "home-drive"), i = el("img"), mid = el("div", "mid"); p.type = "button"; p.onclick = d.fn; i.src = d.art; i.alt = "";
    mid.append(el("p", "kicker", d.kicker), el("h3", null, d.name), el("div", "sub", d.sub)); p.append(i, mid, el("span", "go", d.go)); dock.push(p);
  }
  const row = el("div", "camp-row"), rest = M.more.length > 2 ? M.more.slice(0, 1) : M.more; for (const [, t, , fn] of rest) row.append(btn(t, "", fn));
  if (rest !== M.more) row.append(btn("More", "", () => { const g = el("div", "ways"); for (const [icon, t, sub, fn] of M.more.slice(1)) g.append(tile(icon, t, sub, () => { app.closeSheet(); fn(); })); app.openSheet(el("h2", null, M.moreName), g, btn("Close", "", () => app.closeSheet())).classList.add("ways-box"); }));
  const set = tile("settings", "Settings", "", () => app.settingsSheet(), "set-key"); set.setAttribute("aria-label", "Settings"); row.append(set); dock.push(row);

  let view = null, room = null, sizes = null; const shape = () => app.menu.clientWidth + "x" + app.menu.clientHeight;
  const spots = M.spots.map(([id, t, sub, fn]) => { const b = tile(id, t, sub, fn, "spot"); b.dataset.id = id; return b; }), stems = spots.map(() => el("i", "stem")); marks.append(...stems, ...spots);
  const sheet = app.show(...dock); sheet.classList.add("camp-dock"); app.menu.classList.add("camp", "event"); app.menu.prepend(pic, top); app.menu.append(marks); swipes(app, top, sheet);
  { const P = was.stood[shape()]; if (P) for (const b of spots) { const q = P[b.dataset.id]; if (q) [b.style.left, b.style.top] = q; } }
  const clear = () => { if (room) return room; const m = app.menu.getBoundingClientRect(), t = top.getBoundingClientRect(), d = sheet.getBoundingClientRect(); if (!m.width) return [0, 0, 1, 1]; const side = d.width < m.width * 0.6; return room = side ? [d.right - m.left, 0, m.width - (d.right - m.left), m.height] : [0, t.bottom - m.top, m.width, Math.max(60, d.top - t.bottom)]; };
  const put = () => { if (!view || app.eventView !== view || view.stage && !view.stage.settled) return; if (!sizes) sizes = spots.map(b => [b.offsetWidth, b.offsetHeight]); const P = labels(view, spots, stems, sizes, clear()), Q = was.stood[view.w + "x" + view.h] = {}; P.forEach((p, i) => { Q[spots[i].dataset.id] = [(p.x / view.w * 100).toFixed(2) + "%", (p.y / view.h * 100).toFixed(2) + "%"]; }); app.menu.classList.add("placed"); };
  const tap = (x, y) => { let best = null, d = 74; for (const b of spots) { const [a, c] = view.toScreen(view.marks[b.dataset.id]), e = Math.hypot(a - x, c - y); if (e < d) { d = e; best = b; } } if (best) best.click(); };

  // ---- the picture
  const scene = [loot ? [lootOf(loot.total), loot.job, loot.posters, ...loot.things].join(",") : "", rig.id, ids.join("+"), company.map(c => c.rig.id).join("+"), mud ? Math.round(mud.m * 9) + "." + Math.round(mud.d * 9) : ""].join("|"), keyOf = () => [scene, low ? "low" : "", shape(), LOOK].join("|");
  const here = () => pic.isConnected && app.place === place, calls = { clear, onmarks: put, ontap: tap }; let run = 0;
  const wait = (test, ms) => new Promise(done => { const t0 = performance.now(), look = () => { if (test()) return done(true); if (!here() || performance.now() - t0 > ms) return done(false); setTimeout(look, 60); }; look(); });
  const start = async () => {
    const me = ++run; if (low && was.src && was.key === keyOf()) return; await warm; if (!here() || me !== run || app.eventView) return;
    let v = app._take(place); const same = v && v.shows === scene;
    try { if (v) v.wake(pic, calls, same); else v = new EventView(pic, place, { quality: app.settings.quality, loot, ...calls }); } catch (e) { console.error(e); return; }      // no picture to be had: the print stays
    view = app.eventView = v; if (v.stage) v.stage.go("yard"); v.q = app.settings.quality; v.held = () => !app.sheet.hidden;
    if (!same) { v.shows = ""; if (loot) v.set.stock(loot); await v.setRig(rig, ids, mud).catch(e => console.error(e)); if (v.dead || view !== v || !here()) return; await wait(() => v.dead || v.settled(), 60000); if (v.dead || app.eventView !== v) return; if (!low) v.canvas.classList.add("up"); if (!navigator.connection?.saveData) await v.cast(company); if (v.dead || !here()) return; v.shows = scene; }
    await new Promise(r => setTimeout(r, 120)); if (v.stage) await wait(() => v.dead || v.stage.settled, 5000); if (v.dead || app.eventView !== v || !here()) return; const key = keyOf();
    if (was.key !== key) { const src = await v.still(); if (!src || !here()) return; Object.assign(was, { key, rig: rig.id, src }); const n = el("img", "camp-still"); n.alt = ""; n.src = src; n.dataset.key = key; try { await n.decode(); } catch (e) { /* shown all the same */ } if (!here()) return; pic.querySelector(".camp-still").replaceWith(n); }
    keep(app, place); if (low) { app.eventView = view = null; v.dispose(); } else { if (place === "derby" && !navigator.connection?.saveData) try { await stageOf(v).ready; } catch (e) { console.warn("The posters are not ready", e); } if (here() && app.eventView === v) app._shopReady(); }
  };
  if (window.ResizeObserver) { let first = true, due = 0; const ro = new ResizeObserver(() => { if (!here()) return ro.disconnect(); room = sizes = null; if (first) { first = false; return; } if (view && !view.dead) view.dirty = true; else if (low) { clearTimeout(due); due = setTimeout(() => { if (here() && !app.eventView && was.key !== keyOf()) start(); }, 400); } }); ro.observe(app.menu); ro.observe(sheet); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { room = sizes = null; if (view) view.dirty = true; });
  if (place === "heist") setTimeout(() => { if (here()) warmTown(app); }, 1500); const k = app.kept[place]; if (k && k.shows === scene && !low) start(); else requestAnimationFrame(() => setTimeout(start, 30));      // the picture as it was left, at once; or the keys first
  if (document.body.classList.contains("pad")) { const f = sheet.querySelector(".home-drive"); if (f) f.focus({ preventScroll: true }); }
}
