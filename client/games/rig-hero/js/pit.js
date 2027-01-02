// The racing menu's Tracks: the pit wall (js/pit-view.js is the picture, and says whose idea it was). The crew's table with every track
// on it, one track up off the table with your times at its corners, and the board on the starting grid. This is the words and keys, as
// js/trip.js is for the trails. The plain list (js/events.js) is one tap away and is remembered once it is chosen (`save.pitList`).
import { EventView } from "./event-view.js";
import { eventScreen, kindOf, record } from "./events.js";
import { fmtTime } from "./hud.js";
import { lapsFor, lapsOn } from "./laps.js";
import { readyLands } from "./land.js";
import { btn, el, menuOf } from "./menu-parts.js";
import { canHost, serverBase } from "./net.js";
import { PitWall } from "./pit-view.js";
import { LEVELS } from "./race.js";
import { RIG } from "./rigs.js";
import { feet, miles } from "./units.js";

const part = s => s >= 60 ? Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0") : s.toFixed(1);      // a time through one corner
const SHORT = { k1: "Nürburgring", k2: "Le Mans", k12: "Top Gear", k5: "Monaco", k7: "Pikes Peak", k50: "Ouninpohja" };      // what the crew writes on the sheet
const MILE = 1609, THREE = 4828;      // m: the short races (raceEnds in js/race-core.js)
// how far a race here can go: [what the save keeps, the key's words]. A circuit is raced in laps, a climb to its top
const LAP = n => "lap" + n;
export function lengths(t) {
  const L = t.built.length, out = []; if (L - MILE > 150) out.push(["short", "1 mi", "1 mile"]); if (L - THREE > 150) out.push(["medium", "3 mi", "3 miles"]); if (kindOf(t.id) !== "circuit") return [...out, ["full", t.id === "k7" ? "To the top" : "All of it"]]; return [...out, ...lapsFor(L).map(n => [LAP(n), String(n), n + (n === 1 ? " lap" : " laps")])];
}
const lengthNow = (R, t) => { const all = lengths(t), now = R.end !== "full" ? R.end : kindOf(t.id) === "circuit" ? LAP(lapsOn(R.laps || 1, t.built.length)) : "full"; return all.some(q => q[0] === now) ? now : all[0][0]; };

export function openPit(app, want) {
  const S = app.save, R = app._raceSave(), low = app.settings.quality === "low", maps = app.catalog.trails.filter(t => t.built && menuOf(t.id) === "race"), by = id => maps.find(t => t.id === id), set = app.settings;
  app._editOff(); app.state = "menu"; app.mode = ""; app.cruise = false; app._in("race");
if (app.eventView && !app.eventView.dead) app.eventView.stood = true;      // (its picture as it stands, the rig still on its way or not)
  let view = null;
  const pic = el("div", "trip-pic"), over = el("div", "trip-over"), bar = el("div", "bar trip-bar"), head = el("h2", null, "Pick a track"), board = el("div", "trip-board pit-board"), info = el("div", "trip-info"); board.hidden = true;
  const list = btn("List", "key-small trip-list", () => { S.pitList = true; app.persist(); eventScreen(app); }), back = btn("Back", "key-small", () => step === "board" ? toLand() : step === "land" ? toTable() : app.home()); bar.append(back, head, list);
  let step = "map", trail = null, pit = null, room = null, tags = [], chosen = -1, live = -1, liveAt = null; const sheet = app.show(info); sheet.classList.add("trip-sheet"); app.menu.classList.add("trip", "pit"); app.menu.prepend(pic, over, bar, board);
  view = app._take("race");
  const here = () => !!pit && !pit.gone && pic.isConnected, pad = document.body.classList.contains("pad"), focus = b => { if (pad && b) b.focus({ preventScroll: true }); };
  const clear = () => { if (room) return room; const m = app.menu.getBoundingClientRect(), b = bar.getBoundingClientRect(), s = sheet.getBoundingClientRect(), top = b.bottom - m.top; if (!m.width) return [0, 0, 1, 1]; const side = s.height && s.width < m.width * 0.8, foot = s.height && !side ? s.top - m.top : m.height; return room = [0, top, Math.max(40, side ? s.left - m.left : m.width), Math.max(40, foot - top)]; };
  const go = s => { step = s; app.menu.dataset.step = s; room = null; board.hidden = true; over.replaceChildren(); tags = []; chosen = live = -1; head.textContent = s === "map" ? "Pick a track" : trail.name; };
  const best = t => { const q = record(app, t, "race"); return q.length ? q[0] : null; };

  // ---------------------------------------------------------------- the table
  const toTable = () => {
    const was = trail; go("map"); trail = null; info.replaceChildren(el("p", "pit-say", "The crew's table: every track, pinned down. Tap one to bring it up."));
    tags = maps.map(t => { const b = el("button", "pit-sheet"), q = best(t); b.type = "button"; b.dataset.id = t.id; b.append(el("b", null, SHORT[t.id] || t.name), el("small", null, q ? q[1] : t.drag ? "¼ mile" : miles(t.built.length))); b.setAttribute("aria-label", t.name + ", " + miles(t.built.length) + (q ? ", " + q[0].toLowerCase() + " " + q[1] : ", no time yet")); b.onclick = () => toLand(t); over.append(b); return b; });
    if (pit) pit.back(); focus(tags[was ? maps.indexOf(was) : Math.max(0, maps.findIndex(t => t.id === S.race.trail))]);
  };
  const placeSheets = () => { if (!pit.spots) return; const on = pit.at === "table" && !pit.moving && pit.group.visible; over.classList.toggle("wait", !on); if (on) tags.forEach((b, i) => { const q = pit.sheetBox(i); b.style.width = (q.w - 6).toFixed(0) + "px"; b.style.height = (q.low - q.top).toFixed(0) + "px"; b.firstChild.style.fontSize = Math.max(11, Math.min(23, q.w * 0.16, q.w * 1.95 / b.firstChild.textContent.length)).toFixed(1) + "px"; b.firstChild.style.letterSpacing = q.w * 1.95 / b.firstChild.textContent.length < 11 ? "-.045em" : ""; b.style.paddingBottom = ((q.low - q.top) * 0.055).toFixed(0) + "px"; b.style.transform = "translate(" + (q.x - q.w / 2 + 3).toFixed(1) + "px," + q.top.toFixed(1) + "px)"; }); };

  // ---------------------------------------------------------------- one track, up off the table
  // the times chalked at its corners, one for each part of the lap
  const chalk = t => { const b = S.best[t.id], g = S.sect && S.sect[t.id]; return g || b && b.splits || null; };
  const toLand = t => {
    const from = step; if (t) trail = t; t = trail; const facts = el("div", "trip-facts"), more = el("p", "trip-stop"), acts = el("div", "trip-acts"), q = best(t), kind = kindOf(t.id), races = kind === "circuit" || kind === "hill"; go("land");
    for (const s of [miles(t.built.length), t.built.gain > 60 ? feet(t.built.gain, 10) + " of climbing" : "", q ? q[0] + " " + q[1] : "No time here yet"]) if (s) facts.append(el("span", null, s));
    acts.append(btn(races ? "Race now" : kind === "drag" ? "Line up" : "Start the stage", "trip-go", () => start(t, races ? "race" : "go")), btn("To the grid", "key-amber", () => toBoard(t))); info.replaceChildren(facts, more, acts); more.textContent = t.blurb || "Bringing it up…"; focus(acts.lastChild); if (!pit) return;
    if (from === "board" && pit.land && pit.id === t.id) { pit._to("land"); return corners(t, more); }
    pit.pick(t.id).then(L => { if (L && step === "land" && trail === t) corners(t, more); }).catch(e => { console.error(e); if (step === "land" && trail === t) more.textContent = "The model didn't load. You can still race here."; });
  };
  const corners = (t, more) => {
    const L = pit.land, T = chalk(t), all = T && T.length === L.stops.length ? T : null, sum = all ? all.reduce((a, b) => a + b, 0) : 0; over.replaceChildren(); over.classList.remove("wait");
    tags = L.stops.map((s, i) => { const b = el("button", "chalk" + (all ? "" : " bare")), q = all ? part(all[i]) : ""; b.type = "button"; if (q) b.append(el("b", null, q)); b.append(el("span", null, s.name)); b.setAttribute("aria-label", s.name + (q ? ", your best " + q + " seconds" : "")); b.onclick = () => say(i); over.append(b); return Object.assign(b, { q: { side: 0, on: false, w: 0, h: 0 } }); });
    const say = i => { chosen = chosen === i ? -1 : i; live = -1; tags.forEach((b, k) => b.setAttribute("aria-pressed", k === chosen)); pit.land.mark(chosen); pit.dirty = true; if (chosen >= 0) write(chosen, true); }, write = (i, fixed) => { const s = L.stops[i]; liveAt.replaceChildren(el("b", null, s.name), all ? "your best here " + part(all[i]) + " s" : (L.stops.length > 1 ? "part " + (i + 1) + " of " + L.stops.length : ""), ...(fixed && s.note ? [el("span", "note", s.note)] : [])); };
    liveAt = el("span", "pit-live"); pickCorner = say; passing = i => { if (chosen < 0 && i !== live && i >= 0 && L.stops[i]) { live = i; write(i); } };
    const note = all ? "Best of every part, added up: " + fmtTime(sum) + "." : t.rally || t.drag ? t.blurb || "" : L.stops.length ? "No times on the corners yet. Drive " + (kindOf(t.id) === "circuit" ? "a whole lap" : "all of it") + " and the crew chalks them up." : t.blurb || ""; more.replaceChildren(liveAt, el("span", "note", note)); room = null; pit.dirty = true;
  };
  let pickCorner = () => {}, passing = () => {};
  // Beside each corner, as many as there is room for: the one picked first, then the one the car is at, then those already up
  const placeChalk = () => {
    const L = pit.land; if (!L || !tags.length) return; const up = pit.rise >= 1 && !pit.moving; over.classList.toggle("wait", !up); if (!up) return; passing(pit.part); const [fx, fy, fw, fh] = clear(); for (const b of tags) if (!b.q.w) { b.q.w = b.offsetWidth; b.q.h = b.offsetHeight; }
    const at = tags.map((b, i) => pit.headOf(i)), rank = i => (i === chosen ? -1e6 : i === pit.part ? -1e5 : 0) + (tags[i].q.on ? -1e3 : 0) + i, taken = [], order = tags.map((b, i) => i).sort((a, b) => rank(a) - rank(b));
    for (const i of order) { const b = tags[i], q = b.q, [x, y] = at[i]; let got = -1, px = 0, py = 0; for (const k of [q.side, 0, 1, 2, 3]) { px = k === 0 ? x + 8 : k === 1 ? x - 8 - q.w : x - q.w / 2; py = k < 2 ? y - q.h / 2 : k === 2 ? y - q.h - 7 : y + 7; if (px < fx + 3 || px + q.w > fx + fw - 3 || py < fy + 2 || py + q.h > fy + fh - 2 || taken.some(r => px < r[2] && px + q.w > r[0] && py < r[3] && py + q.h > r[1])) continue; got = k; break; }
      q.on = got >= 0; if (q.on) { q.side = got; taken.push([px - 2, py, px + q.w + 2, py + q.h]); b.style.transform = "translate(" + px.toFixed(1) + "px," + py.toFixed(1) + "px)"; } const show = q.on ? "visible" : "hidden"; if (b.style.visibility !== show) b.style.visibility = show; const now = i === pit.part; if (now !== q.now) { q.now = now; b.classList.toggle("now", now); } }
  };

  // ---------------------------------------------------------------- the board on the starting grid
  const plan = { go: "", night: false }, sky = () => ({ time: set.time, weather: set.weather, night: plan.night });
  const toBoard = t => {
    const kind = kindOf(t.id), races = kind === "circuit" || kind === "hill", friends = !!serverBase(app.params) && canHost(t.id), ways = [...(races ? [["race", "Race"]] : [["go", kind === "drag" ? "Line up" : "The stage"]]), ...(friends ? [["friends", "With friends"]] : []), ...(kind === "drag" ? [] : [["free", "Free drive"]])]; go("board"); if (!ways.some(w => w[0] === plan.go)) plan.go = ways[0][0]; board.replaceChildren();
    const title = el("div", "pit-title"), rows = el("div", "board-rows"), foot = el("div", "board-foot"); title.append(el("b", null, SHORT[t.id] || t.name), el("span", null, miles(t.built.length)));
    const draw = () => {
      const f = board.contains(document.activeElement) ? document.activeElement.dataset.opt : ""; rows.replaceChildren();
      const row = (name, opts, cur, pick, more) => { const r = el("div", "board-row"), ks = el("div", "board-keys"); r.dataset.n = opts.length; r.dataset.name = name; ks.setAttribute("role", "radiogroup"); ks.setAttribute("aria-label", name); for (const [v, label, say] of opts) { const k = el("button", "plank", label); k.type = "button"; k.dataset.opt = name + ":" + v; if (say) k.setAttribute("aria-label", say); k.setAttribute("role", "radio"); k.setAttribute("aria-checked", String(v === cur)); k.onclick = () => { pick(v); app.persist(); draw(); if (pit) pit.setting(sky()); }; ks.append(k); } r.append(el("h3", null, name), ks); if (more) r.append(more); rows.append(r); };
      if (ways.length > 1) row("Go", ways, plan.go, v => { plan.go = v; });
      if (plan.go === "race") {
        row("Opponents", [...new Set([1, 3, 5, 7, app.maxRivals(), R.n])].filter(n => n <= app.maxRivals()).sort((a, b) => a - b).map(n => [n, String(n), n + (n > 1 ? " opponents" : " opponent")]), R.n, v => { R.n = v; }); row("How good", Object.values(LEVELS).map(l => [l.id, l.name]), R.level, v => { R.level = v; });
        row(kind === "circuit" ? "Laps" : "How far", lengths(t), lengthNow(R, t), v => { if (v.startsWith("lap")) { R.end = "full"; R.laps = +v.slice(3); } else R.end = v; });
      }
      row("Weather", [["clear", "Clear"], ["overcast", "Cloud", "Overcast"], ["rain", "Rain"], ["snow", "Snow"]], set.weather, v => { set.weather = v; }); row("Hour", [["trail", "Usual"], ["morning", "Morning"], ["noon", "Noon"], ["golden", "Golden", "Golden hour"], ["dusk", "Dusk"], ["night", "Night"]], plan.night ? "night" : set.time, v => { plan.night = v === "night"; if (!plan.night) set.time = v; });
      foot.replaceChildren(btn(plan.go === "friends" ? "Open a room" : plan.go === "free" ? "Drive" : plan.go === "race" ? "Lights out" : kind === "drag" ? "Line up" : "Start the stage", "key-amber board-go", () => start(t, plan.go, true))); if (f) { const k = board.querySelector('[data-opt="' + f + '"]'); if (k) k.focus({ preventScroll: true }); }
    };
    board.append(title, rows, foot); const need = () => { const was = plan.go; if (races) plan.go = "race"; draw(); const [, , w, h] = clear(); board.hidden = false; board.style.cssText = "visibility:hidden;left:0;top:0;height:auto;width:" + w * (h > w ? w > 700 ? 0.8 : 0.95 : Math.max(0.5, Math.min(0.72, 600 / w))) + "px"; const q = board.offsetHeight; board.hidden = true; board.style.cssText = ""; plan.go = was; draw(); return q; };      // as high as it gets with every row out
    board.classList.toggle("flat", !pit); if (!pit) { board.hidden = false; draw(); return; } pit.board(need() + 4); pit.setting(sky());
  };
  const placeBoard = () => { if (pit.moving || !pit.pit.visible) { board.hidden = true; return; } const [x, y, w, h] = pit.faceBox(); board.style.left = x.toFixed(1) + "px"; board.style.top = y.toFixed(1) + "px"; board.style.width = w.toFixed(1) + "px"; board.style.height = h.toFixed(1) + "px"; if (board.hidden) { board.hidden = false; focus(board.querySelector(".board-go")); } };

  // ---------------------------------------------------------------- off it goes
  const start = (t, how, planned) => {
    app.trip = planned ? { id: t.id, night: plan.night } : null; if (how === "friends") { app.hostPick = t.id; return app.onlineSheet(); } R.trail = t.id; if (how === "race") { const now = lengthNow(R, t); if (!now.startsWith("lap")) R.end = now; }
    app.mode = how === "race" ? "race" : ""; app.cruise = how === "free"; app.persist(); app.drive(t.id);
  };

  // ---------------------------------------------------------------- the picture
  const calls = { clear: () => pit ? pit.rect() : clear(), onmarks: () => {}, ontap: (x, y) => {
    if (step === "map" && pit.spots && !pit.moving) { const i = tags.findIndex((b, k) => { const q = pit.sheetBox(k); return x > q.left && x < q.right && y > q.top && y < q.low; }); if (i >= 0) tags[i].click(); }
    else if (step === "land" && pit.land && pit.rise >= 1) { let k = -1, d = 40; tags.forEach((b, i) => { const [a, c] = pit.headOf(i), r = b.getBoundingClientRect(), m = app.menu.getBoundingClientRect(), on = b.q.on && x > r.left - m.left - 4 && x < r.right - m.left + 4 && y > r.top - m.top - 4 && y < r.bottom - m.top + 4, e = on ? 0 : Math.hypot(a - x, c - y); if (e < d) { d = e; k = i; } }); if (k >= 0) pickCorner(k); }
  } };
  toTable();
  try {
    const rig = RIG[S.rig]; if (view) { view.wake(pic, calls, true); view.canvas.classList.remove("dark"); } else { view = new EventView(pic, "race", { quality: set.quality, ...calls }); view.stood = true; view.shows = ""; } app.eventView = view; view.q = set.quality; view.held = () => !app.sheet.hidden; view.canvas.classList.add("up");
    pit = new PitWall(view, maps.map(t => ({ id: t.id, name: t.name })), { room: clear, onframe: () => { if (!here()) return; if (step === "map") placeSheets(); else if (step === "land") placeChalk(); else placeBoard(); } }); if (!view.coming) view.setRig(rig, app.build(), S.mud && S.mud[rig.id]).catch(e => console.error(e));
    readyLands([...(S.race.trail ? [S.race.trail] : []), ...maps.map(t => t.id)]);
  } catch (e) { console.error(e); return eventScreen(app); }      // no picture to be had here: the list
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!sheet.isConnected) return ro.disconnect(); room = null; for (const b of tags) if (b.q) b.q.w = 0; if (pit) pit.dirty = true; }); ro.observe(app.menu); ro.observe(sheet); ro.observe(bar); }
  if (want && by(want)) toLand(by(want));
}
