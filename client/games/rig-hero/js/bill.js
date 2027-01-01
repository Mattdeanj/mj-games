// The demolition menu's fight posters (the owner, 2027-01-01, asked what could be "similar for the other menus" to the trail menu, and said yes to:
// "A scrapyard wall is covered in torn posters, one for each arena. Tap one and a junk model of that arena drops onto an oil drum, with bottle caps
// for the rigs. Then you're at the chain-link gate with a fight card showing who you're up against, and the crowd gets louder until you drive in").
// This is the words and the keys; the picture is js/bill-view.js, the sound js/bill-sound.js. The plain list of arenas (js/menus.js, `arenaSheet`) is
// one tap away and is remembered once it is chosen (save.arenaList).
//
// openBill(app, "wall" | "gate") is called by the demolition menu's Arena. It takes the menu's own picture over, so the camera only walks across the yard.
// The steps have the trail menu's names in dataset.step (map, land, board), which js/back.js counts and css/trip.css lays out.
import { ARENAS, arenaOf, fits, gameOf, tidyPicks } from "./derby-picks.js";
import { DERBY_LEVELS } from "./derby-core.js";
import { BillSound } from "./bill-sound.js";
import { hang, SHEET, stageOf, warmPosters } from "./bill-view.js";
import { EventView } from "./event-view.js";
import { btn, el } from "./menu-parts.js";
import { PIT } from "./net.js";
import { warmRig } from "./rig-model.js";
import { RIG } from "./rigs.js";

const STEP = { wall: "map", drum: "land", gate: "board" }, many = (n, one) => n + " " + one + (n === 1 ? "" : "s");

// Who is on the card. The rigs are drawn once, five of them, so that one more opponent is one more and not five others; "Draw again" and a change of
// who may come draw afresh. What is on the card is what you fight: App.derbySetup takes app.bout.
function bout(app, again) {
  const D = app._derbySave(), W = gameOf(D), waves = W.id === "waves", key = [waves, D.who, app.save.rig, D.who === "pick" ? JSON.stringify(D.cars) : ""].join("|"), K = app._card;
  if (again || !K || K.key !== key) { const n = D.n; D.n = 5; try { app._card = { key, cars: app.derbySetup().cars }; } finally { D.n = n; } }
  const now = app.derbySetup(); return { ...now, cars: app._card.cars.slice(0, now.cars.length) };
}

export function openBill(app, first = "wall") {
  if (app.seat) return; app._editOff(); app.state = "menu"; app.mode = ""; app._in("derby"); app._gate = false; app.bout = null;
  const S = app.save, D = app._derbySave(), q = app.settings.quality, pad = () => document.body.classList.contains("pad"), sound = app.billSound || (app.billSound = new BillSound(app)); sound.ready();
  let v = app.eventView; if (v) app.eventView = null; if (v && (v.dead || v.lost || v.place !== "derby" || v.q !== q)) { if (!v.dead) v.dispose(); v = null; }      // (taken before the screen is changed, which would put it away)
  let step = "", id = arenaOf(D).id, view = null, B = null, room = null, gone = false; const at = () => ARENAS.findIndex(a => a.id === id), A = () => ARENAS[at()];
  const pic = el("div", "trip-pic"), over = el("div", "trip-over bill-over"), bar = el("div", "bar trip-bar"), head = el("h2", null, ""), info = el("div", "trip-info");
  const toList = () => { S.arenaList = true; app.persist(); app.home(); app.arenaSheet(() => app.home(), true); };
  bar.append(btn("Back", "key-small", () => step === "gate" ? toDrum() : step === "drum" ? toWall() : app.home()), head, btn("List", "key-small trip-list", toList));
  const sheet = app.show(info); sheet.classList.add("trip-sheet"); app.menu.classList.add("trip", "bill"); app.menu.prepend(pic, over, bar); const here = () => pic.isConnected;
  // the part of the picture the words leave free
  const clear = () => { if (room) return room; const m = app.menu.getBoundingClientRect(), b = bar.getBoundingClientRect(), s = sheet.getBoundingClientRect(), top = b.bottom - m.top; if (!m.width) return [0, 0, 1, 1]; const side = s.width < m.width * 0.8; return room = [0, top, Math.max(40, side ? s.left - m.left : m.width), Math.max(40, (side ? m.height : s.top - m.top) - top)]; };
  const go = s => { step = s; app.menu.dataset.step = STEP[s]; room = null; gone = false; head.textContent = s === "wall" ? "Pick your fight" : s === "drum" ? A().name : "Tonight's fight"; over.hidden = s !== "wall" && !!view; app.menu.scrollTop = 0; sound.go(s); };
  const stand = now => { if (!B) return lay(); if (B.up || step !== "wall") B.go(step, now); };

  // ---------------------------------------------------------------- the wall
  // A key over each poster. While the picture is on its way, or where there is none, the keys are the posters themselves, hung the same way.
  const posts = ARENAS.map((a, i) => { const b = el("button", "bill-post"); b.type = "button"; b.dataset.id = a.id; b.setAttribute("aria-label", a.name + ": " + a.small); b.onclick = () => toDrum(a.id); b.onfocus = () => point(i); b.onblur = () => point(-1); return b; }); over.append(...posts);
  const point = i => { if (!B) return; const h = i < 0 ? "" : ARENAS[i].id; if (B.hover !== h) { B.hover = h; view.dirty = true; } }, hit = (x, y) => posts.findIndex((_, i) => { const [a, b, w, h] = B.box(i); return x >= a && x <= a + w && y >= b && y <= b + h; });
  const put = (b, [x, y, w, h]) => { b.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;${b.dataset.art || ""}`; };
  const flat = () => !B || !B.up, lay = () => { if (!here() || !flat()) return; const [x, y, w, h] = clear(), g = hang(posts.length, w, h), s = Math.min(w / g.w, h / g.h) * 0.97, one = step !== "wall"; app.menu.classList.add("flat"); posts.forEach((b, i) => { const row = Math.floor(i / g.c), n = row === g.r - 1 ? posts.length - row * g.c : g.c, cw = g.w / g.c * s, ch = g.h / g.r * s, big = Math.min(w * 0.8, h * 0.9 * 384 / 536); b.hidden = one && ARENAS[i].id !== id; put(b, one ? [x + (w - big) / 2, y + (h - big * 536 / 384) / 2, big, big * 536 / 384] : [x + w / 2 + (i % g.c - n / 2) * cw + cw * 0.04, y + h / 2 + (row - g.r / 2) * ch + ch * 0.03, cw * 0.92, ch * 0.94]); }); };
  const toWall = () => { const from = step, was = id; go("wall"); const r = el("div", "trip-acts"); r.append(btn("Pick one for me", "key-amber", () => { const l = ARENAS.filter(a => a.id !== was && fits(gameOf(D), a)); toDrum(l[Math.random() * l.length | 0].id); })); info.replaceChildren(el("p", "bill-say", "Twelve arenas, a poster for each. Tap one to see what you are in for."), r); stand(); if (from && pad()) posts[at()].focus({ preventScroll: true }); };

  // ---------------------------------------------------------------- one arena, on the drum
  const choose = () => { D.arena = id; if (!fits(gameOf(D), A())) D.game = "last"; tidyPicks(D); app.persist(); }, rigs = () => 1 + app.derbyBots(D, 1, true);
  const toDrum = to => {
    const from = step; if (to) id = to; go("drum"); const W = gameOf(D), facts = el("div", "trip-facts bill-facts"), acts = el("div", "trip-acts"), turn = (by, say, sign) => { const b = btn(sign, "key-small bill-turn", () => toDrum(ARENAS[(at() + by + ARENAS.length) % ARENAS.length].id)); b.setAttribute("aria-label", say); return b; }, a = A();
    const what = el("p"); what.append(el("b", null, a.small), el("span", null, W.name + (W.id === "waves" ? "" : ", " + many(D.n, "opponent")))); facts.append(what, turn(-1, "The arena before", "\u2039"), turn(1, "The next arena", "\u203a")); acts.append(btn("Fight now", "trip-go", () => { choose(); fight(); }), btn("To the gate", "key-amber", () => { choose(); toGate(); })); const say = el("p", "trip-stop", a.note); say.setAttribute("role", "status"); const last = document.activeElement && document.activeElement.getAttribute("aria-label"); info.replaceChildren(facts, say, acts);
    stand(); if (B && (from !== "gate" || B.picked !== id)) B.pick(id, rigs(), () => { if (here() && step === "drum") { sound.hit("hit-2", 0.55, 0.8); sound.hit("plate-1", 0.28, 1.25); } }); if (pad()) ([...facts.querySelectorAll("button")].find(b => b.getAttribute("aria-label") === last) || acts.lastChild).focus({ preventScroll: true });
    if (!navigator.connection?.saveData) warmRig(RIG[S.rig]);
  };

  // ---------------------------------------------------------------- the gate, and the fight card
  const toGate = () => { go("gate"); card(); room = null; stand(); if (pad()) info.querySelector(".bill-go").focus({ preventScroll: true }); };
  const card = again => {
    const f = document.activeElement && info.contains(document.activeElement) ? document.activeElement.dataset.opt : "", top = info.querySelector(".bill-card")?.scrollTop || 0, M = bout(app, again), W = gameOf(M), waves = W.id === "waves", me = RIG[S.rig], best = W.id === "last" ? D.best[D.level] : null, far = waves && D.waves[D.level];
    const face = (r, cls) => { const b = el("span", cls), i = el("img"); i.src = app.rigArt(r); i.alt = ""; b.append(i, el("b", null, r.name)); return b; }, paper = el("div", "bill-card"), title = el("div", "bill-head"), vs = el("div", "bill-vs"), you = el("button", "bill-you"), foes = el("div", "bill-foes");
    title.append(el("h3", null, arenaOf(M).name), el("p", null, best ? "Your best at this level: " + best.pos + " of " + best.of : far ? "Your best at this level: wave " + far : arenaOf(M).small)); you.type = "button"; you.dataset.opt = "you"; you.append(el("small", null, "You"), face(me, "bill-rig"), el("em", null, "Change rig")); you.onclick = () => { app._gate = true; app._myRig("derby", () => openBill(app, "gate")); };
    foes.dataset.n = M.cars.length; foes.setAttribute("role", "img"); foes.setAttribute("aria-label", (waves ? "In waves: " : "Against ") + M.cars.map(c => RIG[c.rig].name).join(", ")); foes.append(...M.cars.map(c => face(RIG[c.rig], "bill-rig"))); vs.append(you, el("i", "bill-v", "vs"), foes);
    const rows = el("div", "bill-rows"), row = (name, opts, cur, set) => { const r = el("div", "bill-row"), ks = el("div", "bill-keys"); ks.setAttribute("role", "radiogroup"); ks.setAttribute("aria-label", name); for (const [x, label] of opts) { const k = el("button", "bill-key", label); k.type = "button"; k.dataset.opt = name + ":" + x; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", String(x === cur)); k.onclick = () => { set(x); app.persist(); card(); }; ks.append(k); } r.append(el("h4", null, name), ks); rows.append(r); }, press = (name, label, fn) => { const r = el("div", "bill-row"), ks = el("div", "bill-keys"), k = el("button", "bill-key bill-open", label); k.type = "button"; k.dataset.opt = name; k.setAttribute("aria-label", name + ": " + label); k.onclick = fn; ks.append(k); r.append(el("h4", null, name), ks); rows.append(r); return ks; };
    press("To win", W.name, () => app.gameSheet(() => { if (here() && step === "gate") card(); })); if (waves) rows.append(el("p", "bill-note", W.note)); else row("Opponents", [1, 2, 3, 4, 5].map(n => [n, String(n)]), D.n, n => { D.n = n; }); row("Level", Object.values(DERBY_LEVELS).map(l => [l.id, l.name]), D.level, l => { D.level = l; }); row("Weapons", [[true, "On"], [false, "Off"]], D.weapons, w => { D.weapons = w; });
    const who = press("Rigs", "More choices", () => { app._gate = true; app.derbyScreen(); }); if (D.who !== "pick") { const k = el("button", "bill-key bill-open", "Draw again"); k.type = "button"; k.dataset.opt = "again"; k.onclick = () => card(true); who.prepend(k); }
    paper.append(title, vs, rows); const acts = el("div", "trip-acts"); acts.append(btn("With friends", "", () => { app.hostPick = PIT; app.onlineSheet(); }), btn("Fight", "key-amber bill-go", fight)); info.replaceChildren(paper, acts); paper.scrollTop = top; if (f) { const k = info.querySelector('[data-opt="' + f + '"]'); if (k) k.focus({ preventScroll: true }); }
    if (!navigator.connection?.saveData && q !== "low") for (const c of M.cars.slice(0, waves ? 2 : 5)) warmRig(RIG[c.rig]);      // their models start coming down while you look at them
  };

  // ---------------------------------------------------------------- off it goes
  const fight = () => { if (gone) return; gone = true; app.bout = bout(app); sound.go("in"); const off = () => { if (!here()) return; app.mode = "derby"; app.drive("k4"); }; if (B && step === "gate") { sound.hit("plate-1", 0.3, 0.9); app.menu.classList.add("going"); B.enter(off); } else off(); };

  // ---------------------------------------------------------------- the picture
  const calls = { clear, onmarks: () => { if (!here() || step !== "wall" || flat()) return; posts.forEach((b, i) => put(b, B.box(i))); }, ontap: (x, y) => { if (step !== "wall" || flat()) return; const i = hit(x, y); if (i >= 0) toDrum(ARENAS[i].id); } };
  try {
    if (!v) v = app._take("derby"); const fresh = !v; if (v) v.wake(pic, calls, true); else v = new EventView(pic, "derby", { quality: q, ...calls }); view = app.eventView = v; v.q = q; v.held = () => !app.sheet.hidden; v.stood = true; v.canvas.classList.add("up"); B = stageOf(v); if (fresh) { v.shows = ""; B.fresh = true; }
    pic.addEventListener("pointermove", e => { if (e.pointerType !== "mouse" || step !== "wall" || flat()) return; const b = pic.getBoundingClientRect(), i = hit(e.clientX - b.left, e.clientY - b.top); point(i); v.canvas.style.cursor = i < 0 ? "" : "pointer"; });
  } catch (e) { console.error(e); view = B = null; }      // no second picture to be had: the posters as they are
  const art = ({ info }) => posts.forEach((b, i) => { const n = info.ids.indexOf(ARENAS[i].id); b.dataset.art = `background-image:url("${SHEET}");background-size:${info.cols * 100}% ${info.rows * 100}%;background-position:${n % info.cols / (info.cols - 1) * 100}% ${Math.floor(n / info.cols) / (info.rows - 1) * 100}%`; });
  const now = B && B.fresh; if (B) B.fresh = false; if (first === "gate") { toGate(); if (B && B.at !== "gate") B.go("gate", true); } else toWall(); if (B && first === "gate") B.pick(id, rigs());
  if (flat()) { warmPosters().then(p => { art(p); setTimeout(() => lay(), B ? 250 : 0); }, e => { console.error(e); if (here() && step === "wall") toList(); }); if (B) B.ready.then(() => { if (!here() || !B.up) return; const was = app.menu.classList.contains("flat"); app.menu.classList.remove("flat"); posts.forEach(b => { b.dataset.art = ""; b.hidden = false; }); if (step === "wall") B.go("wall", now || was); view.dirty = true; }, () => { B = null; lay(); }); }
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!here()) return ro.disconnect(); room = null; if (view) view.dirty = true; lay(); }); ro.observe(app.menu); ro.observe(sheet); ro.observe(bar); }
  if (pad()) (step === "gate" ? info.querySelector(".bill-go") : posts[at()]).focus({ preventScroll: true });
}
