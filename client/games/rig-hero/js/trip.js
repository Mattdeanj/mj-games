// The trail menu as planning a trip (the owner, 2026-12-28): the paper map on your rig's hood, the real land of the trail
// you tap, and the board at its trailhead. This is the menu's side of it, the words and the keys; the picture is
// js/trip-view.js. The plain list of trails (App.trails) is one tap away and is remembered once it is chosen.
//
// openTrip(app) is called by App.pickTrail in place of the list. It works for a plain run, a race, recovery jobs and a
// split screen (app.mode), each with the places it can be driven in.
import { mapsOf } from "./menu-parts.js";
import { CampView } from "./camp.js";
import { TripView, LEVELS, PLACE, levelOf } from "./trip-view.js";
import { RATED, loadLand, readyLands } from "./land.js";
import { fmtTime } from "./hud.js";
import { serverBase } from "./net.js";
import { place } from "./race-core.js";
import { LEVELS as RIVALS } from "./race.js";
import { RIG } from "./rigs.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const miles = m => (m / 1609.34).toFixed(1) + " mi", feet = m => Math.round(m * 3.281).toLocaleString("en-US") + " ft";
const NO_RACE = t => t.drag || t.arena || t.free || t.rally || t.ferry || t.id === "p1";
// what the drive is for: a split screen has its own choice of race or jobs (js/split.js `play`), and does not race in the town
const purpose = app => app.mode === "split" ? app.split.play : app.mode;
export const drivable = (app, t) => t.built && !(purpose(app) === "jobs" && t.state === "TRK") && !(purpose(app) === "race" && (NO_RACE(t) || app.mode === "split" && t.id === "k30"));

export function openTrip(app, want, places) {
  if (app.place === "race") places = true;      // places: only the circuits, cities and the like
  if (app._raceOnce) { app._raceOnce = false; if (app.mode === "race") app.mode = ""; }      // a race asked for on one trailhead's board was for that drive
  const mode = app.mode, jobs = mode === "jobs", race = mode === "race", split = mode === "split", list = mapsOf(app, app.catalog.trails.filter(t => drivable(app, t) && (!places || t.state === "TRK"))), by = id => list.find(t => t.id === id), done = t => !!(app.save.best[t.id] && app.save.best[t.id].time);
  const here = () => !!view && !view.dead && app.tripView === view;      // still this screen's picture: the next screen may have it by now
  let step = "map", trail = null, view = null, room = null, shown = "", stop = -1, tags = [], stops = [];
  const title = split ? "Split screen: pick a trail" + (app.split.play === "jobs" ? " for the jobs" : app.split.play === "race" ? " to race" : "") : jobs ? "Recovery jobs: pick a trail" : race ? places ? "Pick a track" : "Race: pick a trail" : places ? app.place === "race" ? "Pick a track" : "Pick a place" : "Pick a trail";
  const pic = el("div", "trip-pic"), over = el("div", "trip-over"), bar = el("div", "bar trip-bar"), head = el("h2", null, title), board = el("div", "trip-board"), info = el("div", "trip-info"); board.hidden = true;
  const whole = btn("Whole map", "key-small trip-whole", () => { view.lookAt(); }), toList = btn("List", "key-small trip-list", () => { app.save.tripList = true; app.persist(); app.trails(trail ? trail.state : places ? "TRK" : app.pickedState); }); whole.hidden = true;
  const back = btn("Back", "key-small", () => step === "board" ? toLand() : step === "land" ? toMap() : race && app._viaRivals ? app.raceScreen() : split ? app.split.lobby() : app.trailsBack()); bar.append(back, head, whole, toList);
  const camp = app.takeCamp();      // the home screen's picture, if it is up: the camera only has to lean in (js/camp.js)
  const sheet = app.show(info); sheet.classList.add("trip-sheet"); app.menu.classList.add("trip"); app.menu.dataset.depth = race && app._viaRivals || split || app._viaGarage ? 2 : 1; app.menu.prepend(pic, over, bar, board);
  const go = (s, focus) => { step = s; app.menu.dataset.step = s; room = null; board.hidden = true; over.innerHTML = ""; tags = []; stops = []; head.textContent = s === "map" ? title : trail.name; whole.hidden = true; if (focus && document.body.classList.contains("pad")) { const f = focus(); if (f) f.focus({ preventScroll: true }); } };
  // the part of the picture the menu leaves free
  const clear = () => { if (room) return room; const m = app.menu.getBoundingClientRect(), b = bar.getBoundingClientRect(), s = sheet.getBoundingClientRect(), top = b.bottom - m.top; if (!m.width) return [0, 0, 1, 1]; const side = s.height && s.width < m.width * 0.8, foot = s.height && !side ? s.top - m.top : m.height; const w = side ? s.left - m.left : m.width; return room = [0, top, Math.max(40, w), Math.max(40, foot - top)]; };

  // ---------------------------------------------------------------- the map
  const card = t => { const c = el("button", "trip-card"), lv = levelOf(t); c.type = "button"; c.dataset.id = t.id; const a = el("span", "art"); const n = el("i", "num", String(t.difficulty)); n.style.background = lv.color; n.style.color = lv.ink; a.append(n); if (done(t)) a.append(el("i", "flag", "⚑")); c.append(a, el("b", null, t.name), el("small", null, (t.state === "TRK" ? "" : app.stateName(t.state) + " · ") + miles(t.built.length))); c.setAttribute("aria-label", t.name + ", " + app.stateName(t.state) + ", difficulty " + t.difficulty + (done(t) ? ", finished" : "")); c.onclick = () => toLand(t); return c; };
  const rail = el("div", "trip-rail"), key = el("div", "trip-key"); { for (const l of [...(places ? [] : LEVELS), ...(purpose(app) === "jobs" ? [] : [PLACE])]) { const s = el("span", null, l.name), d = el("i"); d.style.background = l.color; s.prepend(d); key.append(s); } key.append(el("span", null, "⚑ Finished")); }
  // west to east, as the pins lie on the map (the owner, 2026-12-28); the circuits, cities and other places after the trails
  const last = by(app.save.last), order = list.slice().sort((a, b) => (a.state === "TRK") - (b.state === "TRK") || a.built.lon - b.built.lon), cards = order.map(card); rail.append(...cards);
  // The map and the rig come first. Then the pictures of the cards about to be seen, and the lands of the trails in view, before
  // they are asked for: a tap then waits for neither.
  let up = false; const paint = c => { c.firstChild.style.backgroundImage = app.trailArt(by(c.dataset.id)); }, seen = window.IntersectionObserver ? new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); paint(e.target); } }, { root: rail, rootMargin: "300px" }) : null;
  const ahead = () => { if (up) readyLands([...(last ? [last] : []), ...order.filter((t, i) => !cards[i].hidden), ...order].map(t => t.id)); }, mapUp = () => { if (up || !sheet.isConnected) return; up = true; for (const c of cards) if (seen) seen.observe(c); else paint(c); ahead(); };
  const sift = () => { const V = view && view.view, close = V && V.w < 1000, [, , fw, fh] = clear(), high = close ? V.w * fh / fw / 1.6 : 0; let n = 0; cards.forEach((c, i) => { const t = order[i], p = close && view.spotAt(t.id), out = p && (Math.abs(p[0] - V.x) > V.w * 0.52 || Math.abs(p[1] - V.y) > high); c.hidden = !!out; if (!out) n++; }); if (!n) cards.forEach(c => { c.hidden = false; }); ahead(); whole.hidden = step !== "map" || !close; };
  const onpins = groups => { if (step !== "map") return; const was = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.key; over.innerHTML = ""; tags = groups.map(g => {
    const many = g.list.length > 1, t = by(g.ids[0]), b = el("button", "pin" + (many ? " many" : ""), String(many ? g.list.length : t.difficulty)), states = [...new Set(g.list.map(q => app.stateName(q.state)))]; b.type = "button"; b.dataset.key = g.key; if (!many) { b.dataset.id = t.id; b.style.color = levelOf(t).ink; }
    b.setAttribute("aria-label", many ? g.list.length + " trails" + (states.length === 1 && states[0] !== "More" ? " in " + states[0] : "") + ". Look closer" : t.name + ", difficulty " + t.difficulty + (done(t) ? ", finished" : "")); b.onclick = () => many ? view.lookAt(g.ids) : toLand(t); const name = el("span", "pin-name", many ? "" : t.name); name.setAttribute("aria-hidden", "true"); over.append(b, name); const q = { g, b, name, side: 0, wide: 0 }; if (g.key === was) b.focus({ preventScroll: true }); return q; });
    for (const q of tags) q.wide = q.name.textContent ? q.name.offsetWidth : 0; sift(); };
  // each frame: the keys over their pins, and near to, a name beside each one that has room for it
  const placePins = () => { const near = view.view.w <= 420, [fx, fy, fw, fh] = clear(), taken = tags.map(q => { const [x, y] = view.toScreen(q.g.head); q.x = x; q.y = y; q.b.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; q.b.style.visibility = x < fx || x > fx + fw || y < fy || y > fy + fh ? "hidden" : ""; return [x - 16, y - 16, x + 16, y + 16]; });
    for (const q of tags) { let at = -1; if (near && q.wide && q.b.style.visibility !== "hidden") for (const k of [q.side, 0, 1, 2, 3]) { const w = q.wide, x = k === 0 ? q.x + 18 : k === 1 ? q.x - 18 - w : q.x - w / 2, y = k < 2 ? q.y - 11 : k === 2 ? q.y + 16 : q.y - 40; if (x < 4 || x + w > fw - 4 || y < fy || y + 22 > fy + fh || taken.some(r => x < r[2] && x + w > r[0] && y < r[3] && y + 22 > r[1] && !(r[0] === q.x - 16 && r[1] === q.y - 16))) continue; at = k; taken.push([x, y, x + w, y + 22]); q.name.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; break; } q.side = Math.max(0, at); q.name.style.visibility = at < 0 ? "hidden" : "visible"; } };
  const toMap = () => { const was = trail, far = step === "board"; go("map"); info.replaceChildren(key, rail); if (view) { if (far) view.toMap(HOME); else view.back(); view._gkey = ""; view._group(true); } sift(); const c = was && cards.find(c => c.dataset.id === was.id); trail = null; if (c) { c.scrollIntoView({ block: "nearest", inline: "center" }); if (document.body.classList.contains("pad")) c.focus({ preventScroll: true }); } };

  // ---------------------------------------------------------------- one trail's land
  const best = t => { const b = app.save.best[t.id], jb = app.save.jobs && app.save.jobs[t.id], rb = app.save.raceBest && app.save.raceBest[t.id], fs = Object.values(app.save.freestyle || {}).map(f => f.score); if (jobs) return jb ? "Best " + jb.score.toLocaleString("en-US") + " points" : "No jobs done here yet"; if (race) return rb ? "Best: " + place(rb.pos) + " of " + rb.of + " on " + RIVALS[rb.level].name : "Not raced yet"; if (t.arena) return fs.length ? "Best freestyle " + Math.max(...fs).toLocaleString("en-US") : "Not driven yet"; return b && b.time ? "Best run " + fmtTime(b.time) : "Not driven yet"; };
  const toLand = t => {
    const from = step; if (t) trail = t; t = trail; app.pickedState = t.state; const more = el("p", "trip-stop"), acts = el("div", "trip-acts"), lv = levelOf(t), n = el("i", "num", String(t.difficulty)), line = el("div", "trip-facts"); stop = -1; more.setAttribute("role", "status"); n.style.background = lv.color; n.style.color = lv.ink; n.title = "Difficulty " + t.difficulty;
    line.append(n); for (const s of [app.stateName(t.state) === "More" ? "" : app.stateName(t.state), t.arena ? "" : miles(t.built.length), t.arena || t.built.gain < 5 ? "" : feet(t.built.gain) + " of climbing", best(t)]) if (s) line.append(el("span", null, s));
    const log = app.save.log[t.id], clean = log ? (log.names || []).filter(q => log.clean[q]).length : 0, drive = btn(jobs ? "Take the call" : race ? "Race now" : "Drive now", "trip-go", () => start(t));
    acts.append(drive, btn("To the trailhead", "key-amber", () => toBoard(t))); go("land", () => acts.lastChild); info.replaceChildren(line, more, acts); more.textContent = t.blurb || "Bringing up the land…";
    if (!view) return; if (from === "board") view.toMap(HOME);
    const show = () => view.pick(t.id).then(L => { if (!L || step !== "land" || trail !== t) return; const N = L.stops.length, rated = L.stops.some(s => s.rating); if (!t.blurb || N) more.textContent = N ? (rated ? N + (N === 1 ? " obstacle" : " obstacles") + (clean ? ", " + clean + " driven clean" : "") + ". Tap one, or turn the land with your finger." : N + " places along the way. Tap one, or turn the land with your finger.") : t.blurb || "Turn the land with your finger."; if (jobs) more.prepend("Rigs are stuck beside this trail: pull each one clear with your strap or winch. "); if (t.built.approx) more.append(" This trail isn't named on the open map, so you drive a run of the park's mapped tracks.");
      over.innerHTML = ""; stops = L.stops.map((s, i) => { const b = el("button", "stop"); b.type = "button"; b.setAttribute("aria-label", s.name + (s.rating ? ", rated " + s.rating + " of 5" : "")); b.onclick = () => mark(i); b.append(Object.assign(el("i", null, s.rating ? String(s.rating) : ""), { style: "background:" + (s.rating ? RATED[s.rating] : "#f1e8d6") + (s.rating === 5 ? ";color:#fff" : "") })); over.append(b); return b; }); over.classList.toggle("plain", !rated); over.classList.toggle("tight", N > 8); view.dirty = true; }).catch(e => { console.error(e); if (step === "land" && trail === t) more.textContent = "The land didn't load. You can still drive it."; });
    if (from === "board") setTimeout(() => { if (step === "land" && trail === t && here()) show(); }, 190); else show();
    const mark = i => { const s = view.land && view.land.stops[i]; if (!s) return; stop = i; view.land.mark(i); view.dirty = true; const b = el("b", null, s.name); more.replaceChildren(b); if (s.rating) { const d = el("span", "diamonds", "◆".repeat(s.rating) + "◇".repeat(5 - s.rating)); d.style.color = RATED[s.rating]; d.setAttribute("aria-label", "rated " + s.rating + " of 5"); more.append(d); if (log && log.clean[s.name]) more.append(el("span", "ok", "✓ driven clean")); } if (s.note) more.append(el("span", "note", s.note)); stops.forEach((q, k) => q.setAttribute("aria-pressed", k === i)); }; pickStop = mark;
  };
  let pickStop = () => {};
  const placeStops = () => { const L = view.land; if (!L) return; stops.forEach((b, i) => { const [x, y] = view.toScreen(view.headOf(i)); b.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; }); if (stop >= 0 && stops[stop]) { const [x, y] = view.toScreen(view.headOf(stop)); if (!flag.isConnected) over.append(flag); flag.textContent = L.stops[stop].name; const w = flag.offsetWidth, m = clear()[2]; flag.style.transform = "translate(" + Math.max(4, Math.min(m - w - 4, x - w / 2)).toFixed(1) + "px," + (y - 42).toFixed(1) + "px)"; } };
  const flag = el("span", "pin-name stop-name"); flag.setAttribute("aria-hidden", "true");

  // ---------------------------------------------------------------- the board at the trailhead
  const plan = { night: false, friends: false, rivals: race || app.place === "race" && !split ? app._raceSave().n : 0 }, S = app.settings;
  const sky = t => ({ time: S.time, weather: S.weather, night: plan.night && !t.arena });
  const toBoard = t => {
    go("board"); board.innerHTML = ""; const rows = el("div", "board-rows"), foot = el("div", "board-foot"), online = !split && !jobs && !race && !!serverBase(app.params), racing = !split && !jobs && !NO_RACE(t); if (!racing) plan.rivals = 0; if (!online) plan.friends = false;
    const draw = () => { const f = document.activeElement && board.contains(document.activeElement) ? document.activeElement.dataset.opt : ""; rows.replaceChildren(); foot.replaceChildren();
      const row = (name, opts, cur, set, note) => { const r = el("div", "board-row"), ks = el("div", "board-keys"); r.dataset.n = opts.length; ks.setAttribute("role", "radiogroup"); ks.setAttribute("aria-label", name); for (const [v, label] of opts) { const k = el("button", "plank", label); k.type = "button"; k.dataset.opt = name + ":" + v; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", v === cur ? "true" : "false"); k.onclick = () => { set(v); app.persist(); draw(); if (view) view.setting(sky(t)); }; ks.append(k); } r.append(el("h3", null, name), ks); if (note) { const p = el("p", name === "Race" ? "extra" : null, note[0]); if (note[1]) p.append(el("span", null, " " + note[1])); r.append(p); } rows.append(r); };
      row("Weather", [["clear", "Clear"], ["overcast", "Overcast"], ["rain", "Rain"], ["snow", "Snow"]], S.weather, v => { S.weather = v; });
      row("Time of day", [["trail", "Usual"], ["morning", "Morning"], ["noon", "Noon"], ["golden", "Golden hour"], ["dusk", "Dusk"], ...(split || t.arena ? [] : [["night", "Night"]])], plan.night ? "night" : S.time, v => { plan.night = v === "night"; if (!plan.night) S.time = v; });
      if (online) row("Who's coming", [[false, "Just me"], [true, "With friends"]], plan.friends, v => { plan.friends = v; if (v) plan.rivals = 0; }, plan.friends ? ["Next you open a room and give your friends its code.", racing ? "The Race key on the trail starts a race between you." : ""] : null);
      if (racing && !plan.friends) { const R = app.save.race; row("Race", [...(race ? [] : [[0, "No race"]]), ...[...new Set([1, 3, 5, 7, app.maxRivals(), ...(app.save.race.n ? [app.save.race.n] : [])])].filter(n => n <= app.maxRivals()).sort((a, b) => a - b).map(n => [n, n + (n > 1 ? " opponents" : " opponent")])], plan.rivals, v => { plan.rivals = v; if (v) R.n = v; }, plan.rivals ? [plan.rivals > 3 ? "A grid of " + (plan.rivals + 1) + ", and you start in the middle of it." : "Against " + R.cars.slice(0, plan.rivals).map(c => RIG[c.rig].name).join(", ") + ".", "Set them up under Opponents in the racing menu."] : null); if (plan.rivals) row("How good", Object.values(RIVALS).map(l => [l.id, l.name]), R.level, v => { R.level = v; }); }
      foot.append(btn(plan.friends ? "Open a room" : plan.rivals ? "Race" : jobs ? "Take the call" : "Drive", "key-amber board-go", () => start(t, true))); if (f) { const k = board.querySelector('[data-opt="' + f + '"]'); if (k) k.focus({ preventScroll: true }); } };
    board.append(rows, foot); const full = () => { const was = plan.rivals, vis = board.style.cssText; if (racing && !plan.friends) plan.rivals = 3; draw(); board.hidden = false; board.style.cssText = "visibility:hidden;left:0;top:0;width:" + clear()[2] * (clear()[2] > 700 ? 0.84 : 0.94) + "px"; const h = board.offsetHeight; board.hidden = true; board.style.cssText = vis; plan.rivals = was; draw(); return h; }, need = full();      // as high as it gets with every row out
    board.classList.toggle("flat", !view); const id = t.id; if (!view) { board.hidden = false; return; }
    const ready = (biome, dunes = false) => { if (step !== "board" || trail.id !== id || !here()) return; view.toBoard(t.name, t.state === "TRK" ? miles(t.built.length) : app.stateName(t.state) + "  ·  " + miles(t.built.length), need, Object.assign({ biome, dunes }, sky(t))); };
    loadLand(id).then(d => ready(d.biome, d.dunes), () => ready("forest"));
  };
  const placeBoard = () => { if (!view._board) return; const [x, y, w, h] = view.faceBox(); board.style.left = x.toFixed(1) + "px"; board.style.top = y.toFixed(1) + "px"; board.style.width = w.toFixed(1) + "px"; board.style.height = h.toFixed(1) + "px"; if (board.hidden && view.at === "board") { board.hidden = false; if (document.body.classList.contains("pad")) { const f = board.querySelector(".board-go"); if (f) f.focus({ preventScroll: true }); } } };

  // ---------------------------------------------------------------- off it goes
  const start = (t, planned) => {
    app.trip = planned ? { id: t.id, night: plan.night && !t.arena && !split } : null; if (planned && plan.friends) { app.hostPick = t.id; return app.onlineSheet(); }
    if (planned && !race && plan.rivals) { app.mode = "race"; app._raceOnce = true; } app.drive(t.id);
  };

  // the map stands in the kind of country the last trail driven was in, always by day
  const HOME = { biome: "slickrock", dunes: false, time: "trail", weather: "clear", night: false };
  toMap();
  try {
    // (onframe: the cards follow the part of the map in view, however it was moved)
    const how = { quality: S.quality, clear, onpins, onframe: () => { if (step === "map" && view.at === "map") placePins(); else if (step === "land") placeStops(); else if (step === "board") placeBoard(); const { x, y, w } = view.view; if (step === "map" && (!shown || Math.abs(w - shown.w) > 1 || Math.hypot(x - shown.x, y - shown.y) > w * 0.05)) { shown = { x, y, w }; sift(); } }, ontap: (x, y) => {
      if (step === "map") { let q = null, d = 34; for (const p of tags) { const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; q = p; } } if (q) q.b.click(); } else if (step === "land" && view.land) { let k = -1, d = 40; stops.forEach((b, i) => { const [a, c] = view.toScreen(view.headOf(i)), e = Math.hypot(a - x, c - y); if (e < d) { d = e; k = i; } }); if (k >= 0) pickStop(k); } } };
    if (camp) { view = app.tripView = camp; if (!camp.camp) camp.setting(HOME); camp.lean(pic, how); } else view = app.tripView = S.quality === "low" ? new TripView(pic, how) : new CampView(pic, how); view.q = S.quality;      // (a CampView, so that going home from here does not begin from nothing)
    const rig = RIG[app.save.rig], ids = app.build(), fresh = !camp || camp.rigKey !== rig.id + "|" + ids.join(); if (camp && fresh) { camp.mud = app.save.mud && app.save.mud[rig.id]; camp.canvas.classList.add("dark"); }      // another rig since: the one that has gone is not shown
    view.setTrails(list.map(t => ({ id: t.id, state: t.state, difficulty: t.difficulty, arena: t.arena, built: t.built, done: done(t) })));
    if (fresh) view.setRig(rig, ids).then(() => { if (camp && here()) requestAnimationFrame(() => camp.canvas.classList.remove("dark")); }); view.ready.then(mapUp, e => { console.error(e); if (view && view.canvas.isConnected) app.trails(want); });      // no map to be had: the list
  } catch (e) { console.error(e); view = null; return app.trails(want); }      // this browser gives no second picture: the list
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!sheet.isConnected) return ro.disconnect(); room = null; }); ro.observe(app.menu); ro.observe(sheet); ro.observe(bar); }
  if (document.body.classList.contains("pad")) cards[0].focus({ preventScroll: true });
}
