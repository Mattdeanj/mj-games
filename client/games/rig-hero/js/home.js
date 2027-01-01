// The home screen (the owner, 2026-12-28): your rig at camp, and the things in the camp are the menu. This is its words and
// keys; the picture is js/camp.js. openHome(app) is called by App.home.
//
// The keys are there at once and never wait for the picture. Behind them stands, in this order: the camp as it was last time
// (a small JPEG kept with the saved copy of this screen, see index.html), or the rig's own print; then the live camp, faded in.
// Low graphics draws the camp once, keeps that as its picture and lets the 3D go. Otherwise the camp is kept while the other
// screens are up (App.show), and coming home is that same picture again, at once.
import { CampView } from "./camp.js";
import { lightNow } from "./hour.js";
import { loadLand } from "./land.js";
import { RIG } from "./rigs.js";
import { trailAhead } from "./game.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
const miles = m => (m / 1609.34).toFixed(1) + " mi", KEPT = "rig-hero-home", LOOK = 5;      // LOOK: one more each time the camp is drawn differently, or Low keeps showing the old picture
const ICON = {
  trails: "M2 20 9 7l4 7 3-4 6 10z M9 7v0",
  tracks: "M5 21V3 M5 4h13l-3 4 3 4H5",
  garage: "M3 21V10l9-6 9 6v11 M7 21v-7h10v7 M7 17h10",
  friends: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 11a3 3 0 1 0 0-6 M2 20c0-3 3-5 6-5s6 2 6 5 M16 15c3 0 6 2 6 5",
  logbook: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M9 9h6 M9 13h6",
  race: "M5 21V3 M5 4h4v4h4V4h4v4h-4v4h4v-4 M9 8v4H5 M9 12h4",
  derby: "M2 16h7l-2-5H2 M22 16h-7l2-5h5 M12 4v4 M8.5 5.5l1.5 3 M15.5 5.5l-1.5 3 M5 18.5a1.5 1.5 0 1 0 0-.01 M19 18.5a1.5 1.5 0 1 0 0-.01",
  chase: "M3 17v-4l3-1 2-4h8l2 4 3 1v4z M7 17.5a1.5 1.5 0 1 0 0-.01 M17 17.5a1.5 1.5 0 1 0 0-.01 M10 5h4v3 M10 5v3 M6 4 4 2 M18 4l2-2",
  jobs: "M3 15h6l2-5h6l3 5h1v3H3z M7 18.5a1.5 1.5 0 1 0 0-.01 M17 18.5a1.5 1.5 0 1 0 0-.01 M9 10l3-6 M12 4l2 2",
  split: "M3 5h18v14H3z M12 5v14 M6 12h3 M15 12h3",
  settings: "M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4"
};
const NS = "http://www.w3.org/2000/svg";
const tile = (id, title, sub, go, cls) => { const b = el("button", "tile" + (cls ? " " + cls : "")), svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path"), t = el("div"); b.type = "button"; b.onclick = go; svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", ICON[id]); svg.append(path); t.append(el("b", null, title), el("span", null, sub)); b.append(svg, t); return b; };
// The picture kept from last time: { key, rig, src }
const kept = app => { if (app._still) return app._still; try { const t = document.createElement("template"); t.innerHTML = localStorage.getItem(KEPT) || ""; const i = t.content.querySelector(".camp-still"); if (i && i.dataset.key) return app._still = { key: i.dataset.key, rig: i.dataset.rig, src: i.getAttribute("src") }; } catch (e) { /* private mode */ } return null; };

// Where the labels stood last time on a screen of this shape, in percent: they start there. Put somewhere by the style sheet and
// moved when the picture came, they jumped from under a thumb already on its way, and the tap went to another one.
const stood = (app, shape) => { if (!app._stood) { app._stood = {}; try { const t = document.createElement("template"); t.innerHTML = localStorage.getItem(KEPT) || ""; const m = t.content.querySelector(".camp-marks"), S = m && m.dataset.shape; if (S) { const P = app._stood[S] = {}; for (const b of m.querySelectorAll(".spot")) P[b.dataset.id] = [b.style.left, b.style.top]; } } catch (e) { /* private mode */ } } return app._stood[shape]; };

// The other ways to play, one key deep.
function waysToPlay(app, places, states) {
  const go = fn => () => { app.closeSheet(); fn(); }, grid = el("div", "ways");
  grid.append(tile("race", "Race", "Beat one to three rivals to the finish", go(() => app.raceScreen())),
    ...(app.derbyScreen ? [tile("derby", "Demolition derby", "Last rig running wins", go(() => app.derbyScreen()))] : []),
    tile("chase", "Police chase", "Grab the gold, lose the cops", go(() => app.heistScreen())),
    tile("jobs", "Recovery jobs", "Pull stuck rigs out for a score", go(() => { app.mode = "jobs"; app.pickTrail(states()); })),
    ...(app.canSplit() ? [tile("split", "Split screen", "Two drivers on one screen", go(() => app.splitScreen()))] : []),
    ...(places ? [tile("tracks", "Tracks and places", "Race circuits, the drag strip, cities and more", go(() => app.pickTrail("TRK", true)))] : []));
  const nodes = [el("h2", null, "Ways to play"), grid];
  if (!window.RH_STANDALONE) {      // the other MJ Games
    const nav = el("nav", "mj-switch home-foot"); nav.setAttribute("aria-label", "MJ Games"); nav.append(el("span", null, "MJ Games")); const tabs = el("div", "mj-tabs");
    [["../../../", "Naval Warfare"], ["../mud-steel-glory/", "Mud, Steel & Glory"], ["./", "Rig Hero"]].forEach(([h, n], i) => { const a = el("a", "mj-tab", n); a.href = h; if (i === 2) a.setAttribute("aria-current", "page"); tabs.append(a); }); nav.append(tabs); nodes.push(nav);
  }
  app.openSheet(...nodes, btn("Close", "", () => app.closeSheet())).classList.add("ways-box");
}

export function openHome(app, warm) {
  const S = app.save, rig = RIG[S.rig], built = app.catalog.trails.filter(t => t.built), trails = built.filter(t => t.state !== "TRK"), done = Object.keys(S.best).length, low = app.settings.quality === "low";
  const states = () => app.pickedState === "TRK" ? [...new Set(trails.map(t => t.state))].sort((a, b) => app.stateName(a).localeCompare(app.stateName(b)))[0] : undefined;
  // one big key for the thing done most: carry on with the last trail, or start the first one not yet finished
  const next = built.find(t => t.id === S.last) || built.find(t => !S.best[t.id]) || built[0];
  const pic = el("div", "camp-pic"), img = el("img", "camp-still"), top = el("header", "camp-top"), h1 = el("h1"), dock = [], marks = el("div", "camp-marks"); marks.setAttribute("role", "group"); marks.setAttribute("aria-label", "Around the camp");
  h1.append("Rig ", el("span", null, "Hero")); top.append(h1); img.alt = "";
  const was = kept(app), mine = was && was.rig === rig.id; img.src = mine ? was.src : app.rigArt(rig); img.classList.toggle("print", !mine); if (mine) { img.dataset.key = was.key; img.dataset.rig = was.rig; } pic.append(img);
  if (app.canSplit()) {      // two controllers here: say so, and offer two players
    const two = app._two = el("button", "panel split-two"); two.type = "button"; two.append(el("b", null, "Two controllers connected"), el("span", null, "Play split screen: two drivers, a rig each")); two.onclick = () => app.splitScreen(); two.hidden = true; dock.push(two); app._pads2();
    if (!app._padWatch) { app._padWatch = true; for (const ev of ["gamepadconnected", "gamepaddisconnected"]) addEventListener(ev, () => app._pads2()); }
  }
  if (next) {
    const p = el("button", "home-drive"), i = el("img"), mid = el("div", "mid"); p.type = "button"; p.onclick = () => app.drive(next.id); i.src = app.trailSrc(next); i.alt = "";
    mid.append(el("p", "kicker", S.best[next.id] ? "Run it again" : S.last === next.id ? "Pick up where you left off" : "Start here"), el("h3", null, next.name), el("div", "sub", app.stateName(next.state) + " · difficulty\u00a0" + next.difficulty + " · " + miles(next.built.length).replace(" ", "\u00a0"))); p.append(i, mid, el("span", "go", "Drive")); dock.push(p);
  }
  const row = el("div", "camp-row"); row.append(btn("Ways to play", "ways-key", () => waysToPlay(app, built.length > trails.length, states))); if (!S.last && !done) row.append(btn("How to drive", "", () => app.how())); dock.push(row);

  let view = null, riding = false, room = null; const shape = () => app.menu.clientWidth + "x" + app.menu.clientHeight;
  // the garage is up the road, and the camera goes there first
  const ride = async () => { if (riding) return; if (low || !view || view.dead || !view.settled()) return app.garage(); riding = true; app.menu.classList.add("riding"); const v = view, from = await v.ride(); if (app.campView === v && pic.isConnected) app.garage(false, null, from); };
  const gear = S.gear.length, spots = [
    tile("trails", "Trails", trails.length + " to drive", () => { if (!riding) app.pickTrail(states()); }, "spot"),
    tile("garage", "Garage", rig.name + (gear ? " · " + gear + " gear" : ""), ride, "spot"),
    tile("friends", "Friends", "Drive with friends", () => app.onlineSheet(), "spot"),
    tile("logbook", "Logbook", done ? done + " of " + built.length + " finished" : "Nothing in it yet", () => app.logbook(), "spot"),
    tile("settings", "Settings", "The radio", () => app.settingsSheet(), "spot")];
  ["trails", "garage", "friends", "logbook", "settings"].forEach((id, i) => { spots[i].dataset.id = id; });
  const stems = spots.map(() => el("i", "stem")); marks.append(...stems, ...spots);
  const sheet = app.show(...dock); sheet.classList.add("camp-dock"); app.menu.classList.add("camp"); app.menu.prepend(pic, top); app.menu.append(marks);
  { const P = stood(app, shape()); if (P) for (const b of spots) { const q = P[b.dataset.id]; if (q && q[0].endsWith("%")) [b.style.left, b.style.top] = q; } }

  // The part of the picture the title and the keys leave free: between them on an upright screen, beside them on a wide one.
  const clear = () => { if (room) return room; const m = app.menu.getBoundingClientRect(), t = top.getBoundingClientRect(), d = sheet.getBoundingClientRect(); if (!m.width) return [0, 0, 1, 1]; const side = d.width < m.width * 0.6; return room = side ? [d.right - m.left, 0, m.width - (d.right - m.left), m.height] : [0, t.bottom - m.top, m.width, Math.max(60, d.top - t.bottom)]; };
  // Each label just over its own thing, moved aside where two would touch, and always whole and on the screen.
  let sizes = null; const place = () => {
    if (!sizes) sizes = spots.map(b => [b.offsetWidth, b.offsetHeight]); const [fx, fy, fw, fh] = clear(), P = spots.map((b, i) => { const [x, y] = view.toScreen(view.marks[b.dataset.id]), [w, h] = sizes[i]; return { ax: x, ay: y, x, y: y - h / 2 - 16, w, h }; });
    const keep = p => { p.x = Math.max(fx + 6 + p.w / 2, Math.min(fx + fw - 6 - p.w / 2, p.x)); p.y = Math.max(fy + 6 + p.h / 2, Math.min(fy + fh - 6 - p.h / 2, p.y)); };
    for (let k = 0; k < 40; k++) { let hit = false; P.forEach(keep); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j], ox = (a.w + b.w) / 2 + 6 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 6 - Math.abs(a.y - b.y); if (ox <= 0.2 || oy <= 0.2) continue; hit = true; if (oy < ox) { const s = (a.y <= b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; } else { const s = (a.x <= b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; } } if (!hit) break; } P.forEach(keep);
    P.forEach((p, i) => { const b = spots[i], x = p.x.toFixed(1) + "px", y = p.y.toFixed(1) + "px"; if (b.style.left !== x) b.style.left = x; if (b.style.top !== y) b.style.top = y;
      const dx = p.ax - p.x, dy = p.ay - p.y, L = Math.hypot(dx, dy), s = stems[i], inX = fx < p.ax && p.ax < fx + fw, on = L > p.h / 2 + 3 && inX && p.ay > fy && p.ay < fy + fh; s.style.opacity = on ? 1 : 0; if (on) { s.style.left = x; s.style.top = y; s.style.width = L.toFixed(1) + "px"; s.style.transform = "rotate(" + Math.atan2(dy, dx).toFixed(3) + "rad)"; } });
    app.menu.classList.add("placed");
    const W = view.w, H = view.h, Q = (app._stood || (app._stood = {}))[W + "x" + H] = {}; P.forEach((p, i) => { Q[spots[i].dataset.id] = [(p.x / W * 100).toFixed(2) + "%", (p.y / H * 100).toFixed(2) + "%"]; });      // (for coming back, however soon)
  };
  const tap = (x, y) => { if (riding) return; let best = null, d = 74; for (const b of spots) { const [a, c] = view.toScreen(view.marks[b.dataset.id]), e = Math.hypot(a - x, c - y); if (e < d) { d = e; best = b; } } if (best) best.click(); };

  // The next opening shows this screen at once, before any of the game is there (index.html). A key tapped on it is pressed then.
  const keepCopy = () => { try { const m = app.menu.getBoundingClientRect(), copy = app.menu.cloneNode(true); for (const q of copy.querySelectorAll(".split-two, .stem, canvas")) q.remove(); if (m.width) for (const b of copy.querySelectorAll(".spot")) if (b.style.left.endsWith("px")) { b.style.left = (parseFloat(b.style.left) / m.width * 100).toFixed(2) + "%"; b.style.top = (parseFloat(b.style.top) / m.height * 100).toFixed(2) + "%"; }
    if (app.menu.classList.contains("placed")) { const S = shape(), P = {}; for (const b of copy.querySelectorAll(".spot")) P[b.dataset.id] = [b.style.left, b.style.top]; app._stood = Object.assign(app._stood || {}, { [S]: P }); copy.querySelector(".camp-marks").dataset.shape = S; } else if (stood(app, shape())) copy.querySelector(".camp-marks").dataset.shape = shape();
    copy.classList.remove("riding"); try { localStorage.setItem(KEPT, copy.innerHTML); } catch (e) { copy.querySelector(".camp-still").removeAttribute("src"); localStorage.setItem(KEPT, copy.innerHTML); } } catch (e) { /* private mode, or no room for it */ } };
  keepCopy();

  // ---- the picture
  const mud = S.mud && S.mud[rig.id], ids = app.build(), light = lightNow(), scene = [rig.id, ids.join("+"), next && next.id, light, mud ? Math.round(mud.m * 9) + "." + Math.round(mud.d * 9) : ""], keyOf = () => [...scene, low ? "low" : "", shape(), LOOK].join("|").replace(/["<>&]/g, "");
  const here = () => pic.isConnected && app.menu.classList.contains("camp"); let run = 0;
  const keepStill = async v => { const key = keyOf(), src = await v.still(); if (!src || !here()) return false; app._still = { key, rig: rig.id, src }; const n = el("img", "camp-still"); n.alt = ""; n.src = src; n.dataset.key = key; n.dataset.rig = rig.id; try { await n.decode(); } catch (e) { /* shown all the same */ } if (!here()) return false; pic.querySelector(".camp-still").replaceWith(n); keepCopy(); return true; };
  const wait = (test, ms) => new Promise(done => { const t0 = performance.now(), look = () => { if (test()) return done(true); if (!here() || performance.now() - t0 > ms) return done(false); setTimeout(look, 60); }; look(); });
  // the opening (index.html) stands in front until there is a camp to show; with none to be had, it goes too
  const opening = window.RH_OPENING, shown = () => { if (opening) requestAnimationFrame(() => requestAnimationFrame(opening.ready)); };
  const calls = { clear, onmarks: () => { if (view && app.campView === view) place(); }, ontap: tap }, mine2 = v => { view = app.campView = v; v.q = app.settings.quality; v.shows = scene.join("|"); v.held = () => !app.sheet.hidden || !!opening && !opening.left; v.hold = opening ? () => !opening.left || performance.now() - opening.left < 480 : null; };      // (the friend drives up when the opening has let go of the view, not behind it)
  // The camp has been standing here a moment: the garage is got ready up the road, so that the ride there ends in it.
  const later = v => setTimeout(() => { if (here() && view === v && app.campView === v && !riding) app._shopReady(); }, 900);
  const start = async () => {
    const mineRun = ++run; if (low && img.isConnected && was && was.key === keyOf()) return;      // Low: the picture is there already
    await warm; const biome = next ? await loadLand(next.id).then(d => d.biome, () => "forest") : "forest"; if (!here() || mineRun !== run || app.campView) return;
    let v = app._take("camp"), rigged; if (v) { mine2(v); rigged = v.wake(pic, { ...calls, set: { biome, light }, mud, rig, ids }); }
    else try { v = new CampView(pic, { quality: app.settings.quality, set: { biome, light }, mud, ...calls }); mine2(v); rigged = v.setRig(rig, ids); } catch (e) { console.error(e); return; }      // no second picture to be had: the print stays
    const pal = navigator.connection?.saveData ? Promise.resolve() : rigged.then(() => v.friend());
    if (!await wait(() => v.dead || v.settled(), 60000) || v.dead || view !== v) return;
    if (!low || opening && window.RH_OPENING) { v.canvas.classList.add("up"); shown(); }      // (Low, at the first opening: seen while it is drawn, until its still takes its place)
    await Promise.race([pal, new Promise(r => setTimeout(r, 8000))]);
    if (opening && !opening.left) { if (here() && view === v && !v.dead) { app._shopReady(); const save = navigator.connection?.saveData; if (next && !save) wait(() => opening.left || !app.kept.shop || app.kept.shop.made, 20000).then(() => opening.left || trailAhead(next.id).catch(() => {})); } await wait(() => v.dead || opening.left, 1e9); }      // the start button waits to be pressed: time to have the garage ready too, then the files of the trail on the Drive button
    await wait(() => v.dead || v.move || !v.pal || v.pull === 1, 12000); if (v.dead || v.move || !here() || view !== v) return;
    await new Promise(r => setTimeout(r, 120)); if (v.dead || v.move || !here()) return; const ok = app._still && app._still.key === keyOf() && pic.querySelector(".camp-still").dataset.key === app._still.key || await keepStill(v); later(v); if (low && ok && app.campView === v) { app.campView = view = null; v.dispose(); }
  };
  if (window.ResizeObserver) { let first = true, due = 0; const ro = new ResizeObserver(() => { if (!here()) return ro.disconnect(); room = sizes = null; if (first) { first = false; return; } if (view && !view.dead) view.dirty = true; else if (low) { clearTimeout(due); due = setTimeout(() => { if (here() && !app.campView && !(app._still && app._still.key === keyOf())) start(); }, 400); } }); ro.observe(app.menu); ro.observe(sheet); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { room = sizes = null; if (view) view.dirty = true; });
  const kept0 = low ? null : app._take("camp");
  if (kept0 && kept0.shows === scene.join("|") && kept0.camp && kept0.stood) {      // the camp as it was left: here at once
    mine2(kept0); if (kept0.wake(pic, { ...calls, same: true })) app.menu.classList.add("back"); if (!kept0.pal && !navigator.connection?.saveData) kept0.friend(); later(kept0);
  } else { app.kept.camp = kept0; requestAnimationFrame(() => setTimeout(() => start().finally(shown), 30)); }      // the keys first, then the picture
  if (opening) opening.home();
  if (document.body.classList.contains("pad")) { const f = sheet.querySelector(".home-drive"); if (f) f.focus({ preventScroll: true }); }
}
