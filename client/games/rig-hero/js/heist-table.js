// Planning a heist round the model city (js/model-city.js): the words and keys over it. Three steps, and the camera goes along: the town
// with its five jobs, one job with its roof off, and the plan, with string on the streets and the crew's photographs behind. The owner,
// 2027-01-01, wanted for the other menus what the map on the hood is for the trails; as there, the plain lists (jobScreen and planScreen
// in js/heist-menu.js) are one tap away and are remembered once chosen. Everything picked here is kept where the lists keep it.
import { btn, el, icon } from "./menu-parts.js";
import { bigOf, bigSetup, have, ready } from "./heist-big.js";
import { calm, ModelCity } from "./model-city.js";
import { GADGETS, jobOf, JOBS, learned, mostBig, mostOf, QUILL, TRICKS, WAYS, waySaid } from "./heist-jobs.js";
import { crewCut, crewSave, PEOPLE, ROLES, SEATS_N } from "./heist-crew.js";
import { layout } from "./heist-ways.js";
import { bigLine, bigParts, planned, crewLine, crewScreen, freeRole, face, far, faceOf, fresh, heistSave, into, jobScreen, LEVEL_NOTE, list, made, near as miles, planScreen, posterLine, secondRig, share, start, town, way } from "./heist-menu.js";
import { CITIES, money } from "./heist.js";
import { POLICE_LEVELS } from "./police.js";
import { RIG } from "./rigs.js";
import { quillOf, watches } from "./heist-quill.js";

// ---------------------------------------------------------------- five jobs on the board at once, each somewhere else in town
// Every job has a number that says where all its places are (layout()). They are kept until one of them is done or the town is changed.
function jobsOn(H, T) {
  const at = (j, seed) => layout(T.roads, T.sights, j, seed, true).target, B = H.board; if (!B || B.city !== H.city || !B.seeds || B.seeds[H.job] !== H.seed || Object.keys(JOBS).some(j => !(B.seeds[j] > 0))) {
    const seeds = { [H.job]: H.seed }, had = [at(H.job, H.seed)]; for (const j of Object.keys(JOBS)) { if (j === H.job) continue; let best = 0, bd = -1; for (let n = 0; n < 9 && bd < 330; n++) { const s = fresh(), q = at(j, s), d = Math.min(...had.map(p => Math.hypot(p.x - q.x, p.z - q.z))); if (d > bd) { bd = d; best = s; } } seeds[j] = best; had.push(at(j, best)); } H.board = { city: H.city, seeds };
  } return Object.keys(JOBS).map(id => ({ id, seed: H.board.seeds[id], target: at(id, H.board.seeds[id]) }));
}
let sheetOf = null; const photos = () => sheetOf || (sheetOf = new Promise(done => { const im = new Image(); im.onload = () => done(im); im.onerror = () => done(null); im.src = new URL("../art/gear/crew.webp", import.meta.url).href; }));

const TABS = [["door", "Way in"], ["exit", "Getaway"], ["swap", "2nd rig"], ["crew", "Crew"], ["gadget", "Gadget"]];

// step: "town", "job" or "plan". tab: which part of the plan
export function openTable(app, step = "town", tab) {
  into(app); const H = heistSave(app), P = H.plan, over = el("div", "trip-over"), pic = el("div", "trip-pic"), bar = el("div", "bar trip-bar"), head = el("h2"), info = el("div", "trip-info table-info"); let view = null, T = null, L = null, jobs = [], pins = [], room = null, at = step, tabNow = tab || app._planAt || "door", shown = "", wantBig = !!H.big;
  const toList = () => { H.list = true; app.persist(); at === "plan" ? planScreen(app, () => jobScreen(app)) : jobScreen(app); }, gone = () => !info.isConnected;
  const back = btn("Back", "key-small", () => at === "plan" ? go("job") : at === "job" ? go("town") : (app.mode = "", app.home())), lists = btn("List", "key-small table-list", toList); lists.setAttribute("aria-label", "Show it as a plain list"); bar.append(back, head, lists);
  const sheet = app.show(info); sheet.classList.add("trip-sheet"); app.menu.classList.add("trip", "tabletop"); app.menu.prepend(pic, over, bar); over.setAttribute("role", "group"); over.setAttribute("aria-label", "On the model");
  const clear = () => { if (room) return room; const m = app.menu.getBoundingClientRect(), b = bar.getBoundingClientRect(), s = sheet.getBoundingClientRect(), top = b.bottom - m.top; if (!m.width) return [0, 0, 1, 1]; const side = s.height && s.width < m.width * 0.8; return room = [0, top, Math.max(40, side ? s.left - m.left : m.width), Math.max(40, (side ? m.height : s.top - m.top) - top)]; };
  const pad = q => { if (document.body.classList.contains("pad")) { const f = info.querySelector(q); if (f) f.focus({ preventScroll: true }); } };
  const keys = (name, opts, cur, set, cls = "") => { const g = el("div", "table-keys " + cls); g.setAttribute("role", "radiogroup"); g.setAttribute("aria-label", name); for (const [v, label] of opts) { const k = el("button", "table-key", label); k.type = "button"; k.dataset.v = v; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", String(v === cur)); k.onclick = () => set(v); g.append(k); } return g; };
  const police = after => keys("Police", Object.values(POLICE_LEVELS).map(l => [l.id, l.name]), H.level, v => { H.level = v; app.persist(); after(); again('[aria-label="Police"] [aria-checked="true"]'); });
  const again = q => { if (document.body.classList.contains("pad") || q && document.activeElement === document.body) { const f = info.querySelector(q); if (f) f.focus({ preventScroll: true }); } };
  const pick = (id, big = false) => { H.big = wantBig = big; if (H.job !== id) { H.job = id; const j = jobs.find(j => j.id === id); H.seed = j ? j.seed : fresh(); app.persist(); } };

  // ---------------------------------------------------------------- the pins: keys over the picture
  // spots: [{ el, at: () => a point in the picture, w, h }]. What lies on top of something else moves aside, all of it stays in the free part
  const setPins = list => { over.replaceChildren(...list.map(p => p.el)); pins = list; for (const p of pins) { p.w = p.el.offsetWidth || 40; p.h = p.el.offsetHeight || 40; } if (view) view.dirty = true; };
  const place = () => { if (!view) return; const [fx, fy, fw, fh] = clear(), B = pins.map(p => { const [x, y, ok] = view.toScreen(p.at()); return { p, x, y: y - (p.lift ? p.h / 2 + 5 : 0), ok: ok && x > fx - 30 && x < fx + fw + 30 && y > fy - 60 && y < fy + fh + 60 }; }); const S = B.filter(b => b.ok);
    for (let n = 0; n < 24; n++) { let hit = false; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i], b = S[j], ox = (a.p.w + b.p.w) / 2 + 3 - Math.abs(a.x - b.x), oy = (a.p.h + b.p.h) / 2 + 3 - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0) continue; hit = true; if (oy <= ox) { const s = (a.y <= b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; } else { const s = (a.x <= b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; } } for (const b of S) { b.x = Math.max(fx + b.p.w / 2 + 4, Math.min(fx + fw - b.p.w / 2 - 4, b.x)); b.y = Math.max(fy + b.p.h / 2 + 4, Math.min(fy + fh - b.p.h / 2 - 4, b.y)); } if (!hit) break; }
    for (const b of B) { b.p.el.style.visibility = b.ok ? "visible" : "hidden"; b.p.x = b.x; b.p.y = b.y; b.p.el.style.transform = "translate(" + b.x.toFixed(1) + "px," + b.y.toFixed(1) + "px) translate(-50%, -50%)"; } over.classList.add("set"); };
  const jobPins = () => setPins(jobs.map(({ id }) => { const j = JOBS[id], b = el("button", "job-pin"); b.type = "button"; b.dataset.id = id; b.append(icon(j.icon), el("span", null, j.name)); b.onclick = () => { pick(id); go("job"); }; return { el: b, lift: true, at: () => view.headOf(id) }; }));

  // ---------------------------------------------------------------- the town, and one job in it
  const townSheet = () => {
    const rail = el("div", "trip-rail job-rail"), cs = Object.entries(CITIES); for (const j of Object.values(JOBS)) { const c = el("button", "trip-card job-tile"), a = el("span", "art"), b = H.best[H.city + ":" + j.id]; c.type = "button"; c.dataset.id = j.id; a.append(icon(j.icon)); c.append(a, el("b", null, j.name), el("small", null, b ? "Your best: " + money(b.gold) : "Up to " + money(mostOf(j.id, H.level, H.city)))); c.onclick = () => { pick(j.id); go("job"); }; rail.append(c); }
    { const B = bigOf(H.city), on = ready(H), c = el("button", "trip-card job-tile big" + (on ? " ready" : "")), a = el("span", "art"); c.type = "button"; c.dataset.id = "big"; a.append(icon("gem")); c.append(a, el("b", null, B.name), el("small", null, on ? "Up to " + money(mostBig(H.level, have(H), H.city)) : "The big score. " + bigLine(H))); c.onclick = () => { pick("bank", true); go("job"); }; rail.prepend(c); }
    info.replaceChildren(keys("City", cs.map(([id, c]) => [id, c.name]), H.city, v => { if (v === H.city) return; H.big = wantBig = false; H.city = v; H.seed = fresh(); app.persist(); L = null; load(); townSheet(); again('[aria-label="City"] [aria-checked="true"]'); }, "cities" + (cs.length > 2 ? " many" : "")), rail); const c = rail.querySelector('[data-id="' + (wantBig ? "big" : H.job) + '"]'); if (c && shown) c.scrollIntoView({ block: "nearest", inline: "center" });
  };
  const jobSheet = () => {
    if (wantBig && !ready(H)) { const B = bigOf(H.city), line = el("div", "trip-facts"); line.append(el("span", "pay", "Up to " + money(mostBig(H.level, have(H), H.city))), el("span", null, bigLine(H))); return info.replaceChildren(line, el("p", "trip-stop", B.note + " Any three of these will do, and the fourth still helps."), bigParts(app, id => { pick(id); go("job"); })); }
    const j = planned(H), t = jobs.find(q => q.id === j.id), line = el("div", "trip-facts"); line.append(el("span", "pay", "Up to " + money(j.pay)), el("span", null, j.best ? "Best: " + posterLine(j.best) : j.big ? bigLine(H) : "Nobody has done it yet")); const more = el("p", "trip-stop"); if (t && t.target.name) more.append(el("b", null, "By " + t.target.name)); more.append(j.note); const acts = el("div", "trip-acts"); acts.append(btn("Plan it", "", () => go("plan")), btn("Start the job", "key-amber", () => start(app))); const cops = el("div", "table-cops"); cops.append(el("span", null, "Police"), police(jobSheet)); cops.title = LEVEL_NOTE[H.level]; info.replaceChildren(line, more, app._indexLine("heist", RIG[app.save.rig], app.build(), RIG[app.save.rig].name), cops, crewLine(app, () => openTable(app, "job")), acts);
  };

  // ---------------------------------------------------------------- the plan
  const plan = () => {
    if (!T) return; if (!L) L = layout(T.roads, T.sights, H.job, H.seed); const R = T.roads, door = L.doors[P.door] || L.doors[0], exit = L.exits[P.exit] || L.exits[0], swap = P.swap >= 0 && P.second ? L.swaps[P.swap] : null, IN = door ? way(R, door, L.target) : [], OUT = swap ? [...way(R, L.target, swap), ...way(R, swap, exit)] : exit ? way(R, L.target, exit) : []; return { door, exit, swap, IN, OUT, toDoor: q => far(way(R, q, L.target)), toOut: q => far(way(R, L.target, q)) };
  };
  const set = (k, i) => { P[k] = i; made(H); app.persist(); planSheet(true); };
  const swapTo = i => { if (i >= 0 && !P.second) { P.swap = i; made(H); return secondRig(app, () => planSheet(true)); } set("swap", i); };
  const say = t => el("p", "table-say", t);
  function planSheet(strings) {
    if (!T) { info.replaceChildren(say("Setting up the model…")); return; } const q = plan(), rail = el("div", "trip-rail plan-rail"), card = (on, title, note, fn, cls = "", lead) => { const b = el("button", "trip-card plan-card " + cls), h = el("b", null, title); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(!!on)); if (lead) b.append(lead); b.append(h, el("small", null, note)); b.onclick = fn; rail.append(b); return b; }, num = (t, cls) => el("i", "plan-pin far " + cls, t); rail.setAttribute("role", "radiogroup"); rail.setAttribute("aria-label", TABS.find(t => t[0] === tabNow)[1]); let line = "";
    const N = learned(H.habits), up = s => s[0].toUpperCase() + s.slice(1);
    if (tabNow === "door") { L.doors.forEach((d, i) => card(d === q.door, up(d.name), d.note, () => set("door", i), "", num(String(i + 1), ""))); line = waySaid(P.way, H.job); }
    else if (tabNow === "exit") { L.exits.forEach((e, i) => card(e === q.exit, "Safe house " + "ABC"[i], up(e.name) + ", " + miles(q.toOut(e)) + " away", () => set("exit", i), "", num("ABC"[i], "out"))); line = quillOf(H).rest ? QUILL + " is off the case. Nobody is ready for you." : watches(H, H.city) ? QUILL + " knows a street you keep using, and will be waiting in it." : N.length ? QUILL + " expects you to use " + list(N.slice(0, 2).map(k => TRICKS[k].name)) + "." : "Get there with nobody looking for 15% more."; }
    else if (tabNow === "swap") { card(!q.swap, "None", "Stay in the one you start in", () => swapTo(-1)); L.swaps.forEach((s, i) => card(q.swap === s, up(s.name), miles(q.toOut(s)) + " from the job", () => swapTo(i), "", num(String(i + 1), "hide"))); line = q.swap ? RIG[P.second].name + " waits there under a tarp." : "Another rig the police don't know, hidden near the job."; }
    else if (tabNow === "crew") { for (let i = 0; i < SEATS_N; i++) { const p = PEOPLE[H.crew[i]]; const c = card(!!p, p ? p.name : "Hire", p ? ROLES[p.role].name : "Free seat", () => crewScreen(app, p ? p.role : freeRole(H), () => openTable(app, "plan", "crew")), "mate", p ? face(p.id) : el("span", "face", "+")); c.removeAttribute("role"); c.removeAttribute("aria-checked"); if (!p) c.classList.add("free"); } rail.setAttribute("role", "group"); line = H.crew.length ? "They take " + share(crewCut(H.crew)) + " of it, once you are away." : "Nobody hired yet. Everyone wants a cut."; }
    else { for (const g of Object.values(GADGETS)) card(g.id === H.gadget, g.id === "jammer" ? "Jammer" : g.name, g.small, () => { H.gadget = g.id; app.persist(); planSheet(); pinUp(); }); line = GADGETS[H.gadget].note; }
    const tabs = keys("The plan", TABS.map(([v, t]) => [v, v === "crew" ? t + " " + H.crew.length + "/" + SEATS_N : t]), tabNow, v => { tabNow = app._planAt = v; planSheet(); look(); again('[aria-label="The plan"] [aria-checked="true"]'); }, "tabs"), acts = el("div", "trip-acts"); if (tabNow === "swap" && q.swap) acts.append(btn("Another rig", "", () => secondRig(app, () => planSheet(true)))); acts.append(btn("Start the job", "key-amber", () => start(app, true))); const was = info.querySelector(".plan-rail"), x = was ? was.scrollLeft : 0, y = was ? was.scrollTop : 0, same = was && was.dataset.tab === tabNow; rail.dataset.tab = tabNow; const how = tabNow === "door" ? keys("How", Object.entries(WAYS).map(([k, w]) => [k, w.name]), P.way, v => { set("way", v); again('[aria-label="How"] [aria-checked="true"]'); }, "two") : null; info.replaceChildren(...[tabs, how, say(line), rail, acts].filter(Boolean)); if (same) { rail.scrollLeft = x; rail.scrollTop = y; } else { const on = rail.querySelector('[aria-checked="true"]'); if (on && on.offsetLeft > 200) on.scrollIntoView({ block: "nearest", inline: "center" }); }
    if (!view) return; const key = [H.city, H.seed, P.door, P.exit, q.swap ? P.swap : -1].join(); if (shown !== key) { shown = key; const ways = [{ pts: q.IN, color: "#ffc24d", from: 0, to: 0.35 }, { pts: q.OUT, color: "#5fd98a", dash: true, from: 0.35, to: 1 }]; view.string(ways); } planPins(q); if (strings) look();
  }
  const planPins = q => {
    const M = [], put = (kind, s, on, label, name, fn, small) => { const i = M.length, b = el(fn ? "button" : "span", "plan-pin" + (kind === "out" ? " out" : kind === "hide" ? " hide" : kind === "goal" ? " goal" : "") + (small ? " far" : ""), label); if (fn) { b.type = "button"; b.setAttribute("aria-pressed", String(!!on)); b.setAttribute("aria-label", name); b.onclick = fn; } if (kind === "goal") b.append(icon(jobOf(H.job).icon)); M.push({ kind, x: s.x, z: s.z, on, el: b, at: () => view.heads[i] }); };
    put("goal", L.target, true, ""); for (const [k, tab, set_, cur, kind] of [["door", "door", L.doors, q.door, "in"], ["exit", "exit", L.exits, q.exit, "out"], ["swap", "swap", L.swaps, q.swap, "hide"]]) { if (tabNow === tab) set_.forEach((s, i) => put(kind, s, s === cur, kind === "out" ? "ABC"[i] : String(i + 1), kind === "out" ? "Safe house " + "ABC"[i] : s.name, () => k === "swap" ? swapTo(i) : set(k, i))); else if (cur) put(kind, cur, true, kind === "in" ? "IN" : kind === "out" ? "OUT" : "RIG", "", null, true); }
    view.pins(M); setPins(M);
  };
  const look = now => { if (!view || !T || at !== "plan") return; const q = plan(), xz = s => [s.x, s.z]; if (tabNow === "crew" || tabNow === "gadget") { setPins([]); return view.board(now); } planPins(q); view.over(tabNow === "door" ? [xz(L.target), ...L.doors.map(xz)] : tabNow === "swap" ? [xz(L.target), ...L.swaps.map(xz)] : [xz(L.target), ...L.exits.map(xz), ...q.OUT, ...(q.door ? [xz(q.door)] : [])], now); };
  const pinUp = () => { const v = view; if (!v) return; const j = planned(H); photos().then(im => { if (view !== v || v.dead) return; v.pinUp({ people: Array.from({ length: SEATS_N }, (_, i) => { const p = PEOPLE[H.crew[i]]; return p ? { name: p.name, role: ROLES[p.role].name, i: faceOf(p.id) } : null; }), title: j.name, note: CITIES[H.city].name, gadget: GADGETS[H.gadget].id === "none" ? "None" : GADGETS[H.gadget].name }, im); }); };

  // ---------------------------------------------------------------- from one step to the next
  const go = (s, now) => {
    at = s; room = null; app.menu.dataset.step = s; app.menu.dataset.depth = s === "town" ? 1 : 2; head.textContent = s === "town" ? "Pick the job" : s === "job" ? wantBig ? bigOf(H.city).name : jobOf(H.job).name : "Planning table"; if (s === "town") townSheet(); else if (s === "job") jobSheet(); else { L = null; planSheet(); }
    if (!view || !jobs.length) return; if (s !== "plan" && view.rope) { view.string([]); view.pins([]); shown = ""; } if (s === "town") { jobPins(); pinUp(); view.lift(null); view.whole(now); } else { view.lift(H.job); if (s === "job") { setPins([]); view.to(H.job, now); pinUp(); } else { pinUp(); look(now); } } pad(s === "town" ? '.job-tile[data-id="' + (wantBig ? "big" : H.job) + '"]' : s === "job" ? ".key-amber" : ".key-amber");
  };
  // the town on the table: the map first, then the houses
  const load = () => { const id = H.city; if (view) view.canvas.classList.add("dark"); setPins([]); T = null; jobs = [];
    // (the picture goes dark first, and a town passed over on the way to another is not read at all)
    new Promise(done => setTimeout(done, view && view.seen ? 170 : 0)).then(() => gone() || H.city !== id ? null : town(id)).then(t => {
    if (!t || gone() || H.city !== id || !view || view.dead) return; T = t; view.setTown(t, id); jobs = jobsOn(H, t); app.persist(); view.setJobs(jobs); view.whole(true); shown = ""; go(at, true); view.canvas.classList.remove("dark"); }).catch(e => { console.error(e); if (!gone()) { at === "plan" ? planScreen(app, () => jobScreen(app)) : jobScreen(app); } }); };
  crewSave(H); head.textContent = step === "town" ? "Pick the job" : "Planning table"; go(at);
  const how = { clear, onframe: place, ontap: (x, y) => { if (at === "town") { let b = null, d = 46; for (const p of pins) { const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; b = p; } } if (b) b.el.click(); } } };
  try { let v = app._take("model"); if (v) v.wake(pic, how); else v = new ModelCity(pic, { quality: app.settings.quality, ...how }); view = app.tableView = v; v.q = app.settings.quality; v.redo = () => { if (!gone()) load(); }; v.again = () => { room = null; if (at === "town") v.whole(true); else if (at === "job") v.to(H.job, true); else look(true); }; } catch (e) { console.error(e); view = null; return step === "plan" ? planScreen(app, () => jobScreen(app)) : jobScreen(app); }      // this browser gives no picture: the lists
  load(); if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (gone()) return ro.disconnect(); room = null; if (view) view.dirty = true; }); ro.observe(app.menu); ro.observe(sheet); ro.observe(bar); } if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { room = null; if (view && !gone()) view.dirty = true; });
}

// ---------------------------------------------------------------- the doors of the van
// They shut on the menu, the town is loaded behind them, and they open on it. then(): what is loaded, a promise.
let busy = false;
export function vanDoors(then) {
  if (busy) return; busy = true; for (const old of document.querySelectorAll(".van")) old.remove();      // (a second tap while it loads)
  const van = el("div", "van"), leaf = s => { const d = el("div", "leaf " + s); d.append(el("i", "pane"), el("i", "ribs"), el("i", "bar")); return d; }; van.setAttribute("aria-hidden", "true"); van.append(leaf("left"), leaf("right")); document.body.append(van); document.body.classList.add("in-van"); const soft = calm();
  const open = () => { if (!van.isConnected) return; document.body.classList.remove("in-van"); van.classList.remove("shut"); van.classList.add("open"); setTimeout(() => van.remove(), soft ? 350 : 1150); };
  void van.offsetWidth; van.classList.add("shut"); setTimeout(() => { Promise.resolve().then(then).catch(e => console.error(e)).then(() => { busy = false; requestAnimationFrame(() => requestAnimationFrame(open)); }); }, soft ? 200 : 430);
}
