// The heist menu's screens (the owner, 2027-01-01: "I really like the idea of the heist. I could see it becoming its own menu if we're
// able to beef it up enough", and of the nine ways to do that: "Go ahead and build all of those"). The hideout itself is
// js/hideout-set.js with js/menus.js; here are the job board, the planning table, the wanted posters and how a job ended.
// What a job is: js/heist-jobs.js. Where its places are: layout() in js/heist-ways.js, the same here as in the city.
import { btn, el, icon } from "./menu-parts.js";
import { fmtTime } from "./hud.js";
import { GADGETS, jobOf, JOBS, learned, LEVEL_PAY, mostOf, QUILL, remember, TRICKS } from "./heist-jobs.js";
import { AWAY_JOBS, bail, bailOf, cash, crewCut, crewSave, cutOf, hire, member, nerve, ofRole, PEOPLE, record, ROLES, SEATS_N, settle, skill, TIERS } from "./heist-crew.js";
import { DOORS, layout } from "./heist-ways.js";
import { townRoads } from "./heist-core.js";
import { CITIES, money } from "./heist.js";
import { sign } from "./heist-props.js";
import { POLICE_LEVELS } from "./police.js";
import { RIG, RIGS } from "./rigs.js";
import { tinyTown } from "./model-city.js";
import { openTable, vanDoors } from "./heist-table.js";

export const LEVEL_NOTE = { easy: "Few cars, slow to close in. They lose you quickly.", medium: "They work together and do not give up at the first corner.", hard: "Quick, rough and sharp-eyed. They start angry, and pay is best." };
export const fresh = () => 1 + Math.floor(Math.random() * 899999);

// ---------------------------------------------------------------- what is kept
export function heistSave(app) {
  const H = app.save.heist && typeof app.save.heist === "object" ? app.save.heist : app.save.heist = {}, D = { level: "medium", city: "k20", job: "bank", gadget: "smoke", crew: [], total: 0, jobs: 0 }; for (const k in D) if (H[k] === undefined) H[k] = D[k];      // (always the same object: a screen asks for it more than once)
  const obj = k => { if (!H[k] || typeof H[k] !== "object" || Array.isArray(H[k])) H[k] = {}; };
  if (!POLICE_LEVELS[H.level]) H.level = "medium"; if (!CITIES[H.city]) H.city = "k20"; if (!JOBS[H.job]) H.job = "bank"; if (!GADGETS[H.gadget]) H.gadget = "smoke"; crewSave(H); obj("best"); obj("habits"); obj("plan"); if (!(H.seed > 0)) H.seed = fresh(); if (!(H.total >= 0)) H.total = 0;
  for (const c of Object.keys(CITIES)) if (H.best[c]) { H.best[c + ":bank"] = H.best[c]; delete H.best[c]; }      // (kept by city alone, before there were jobs)
  const P = H.plan; if (!(P.door >= 0 && P.door < 3)) P.door = 1; if (!(P.exit >= 0 && P.exit < 3)) P.exit = 0; if (!(P.swap >= 0 && P.swap < 4)) P.swap = -1; if (!RIG[P.second] || RIG[P.second].off) P.second = ""; return H;
}
export function heistSetup(app) { const H = heistSave(app), back = app._heistBack || null; app._heistBack = null; return { level: H.level, cops: H.room === "cops", job: H.job, gadget: H.gadget, crew: H.crew.map(id => member(H, id)), plan: { ...H.plan, second: back && back.second || (H.plan.swap >= 0 ? H.plan.second : "") }, seed: H.seed, habits: H.habits, back }; }
// Changing rigs in the middle of it: the city again with the other rig, and the job goes on where it was
export function heistSwap(app, rig, back) { app._heistBack = back; app.mode = "chase"; app.drive(app.game.trailId, rig); }
export function start(app) { const H = heistSave(app); app._heistBack = null; app.mode = "chase"; if (app.seat) return app.drive(H.city); vanDoors(() => app.drive(H.city)); }

// ---------------------------------------------------------------- pieces
const head = (app, title, sub, back) => { const b = el("div", "bar"); b.append(btn("Back", "key-small", back), el("h2", null, title), Object.assign(el("p", "sub", sub), { style: "flex-basis:100%;margin:0" })); return b; };
function choose(title, note, opts, cur, set, cls = "") {
  const box = el("div", "panel fit race-row"), row = el("div", "fit-row"), keys = el("div", "fit-keys " + cls), h = el("div", "fit-head"); keys.setAttribute("role", "radiogroup"); keys.setAttribute("aria-label", title);
  for (const [v, big, small] of opts) { const k = el("button", "fit-key"); k.type = "button"; k.setAttribute("role", "radio"); k.setAttribute("aria-checked", String(v === cur)); k.append(el("b", null, big), el("small", null, small)); k.onclick = () => set(v); keys.append(k); } h.append(el("h3", null, title), el("span", "sub", note)); row.append(h, keys); box.append(row); return box;
}
const again = (app, show) => { app.persist(); const y = app.menu.scrollTop, w = scrollY, f = document.activeElement, at = f && f.closest(".fit-keys"), name = at && at.getAttribute("aria-label"); show(); app.menu.scrollTop = y; scrollTo(0, w); if (name) { const q = [...app.menu.querySelectorAll('[role="radiogroup"]')].find(e => e.getAttribute("aria-label") === name), k = q && q.querySelector('[aria-checked="true"]'); if (k) k.focus({ preventScroll: true }); } };
export const into = app => { app._editOff(); app.state = "menu"; app._raceOnce = false; app.mode = "chase"; app._in("heist"); };
const home = app => { app.mode = ""; app.home(); };
const foot = (app, ...more) => { const f = el("div", "garage-foot"); f.append(...more, btn("Start the job", "key-amber", () => start(app))); return f; };
export const posterLine = b => b ? money(b.gold) + " on " + (POLICE_LEVELS[b.level] || POLICE_LEVELS.medium).name : "Nobody has done it yet";

// ---------------------------------------------------------------- round the model (js/heist-table.js), or as plain lists once those were asked for
export const jobs = (app, step) => heistSave(app).list ? jobScreen(app) : openTable(app, step);
export const plan = app => heistSave(app).list ? planScreen(app) : openTable(app, "plan");
const toTable = (app, step) => { const k = btn("Model", "key-small to-table", () => { heistSave(app).list = false; app.persist(); openTable(app, step); }); k.setAttribute("aria-label", "Show it on the model of the city"); return k; }, withTable = (bar, app, step) => { bar.querySelector("h2").after(toTable(app, step)); return bar; };

// ---------------------------------------------------------------- the job board
export function jobScreen(app) {
  into(app); const H = heistSave(app), show = () => jobScreen(app), cards = el("div", "job-cards"); cards.setAttribute("role", "radiogroup"); cards.setAttribute("aria-label", "The job");
  for (const j of Object.values(JOBS)) { const c = el("button", "job-card"), t = el("div", "txt"); c.type = "button"; c.dataset.id = j.id; c.setAttribute("role", "radio"); c.setAttribute("aria-checked", String(j.id === H.job)); t.append(el("b", null, j.name), el("i", null, j.small), el("span", null, j.note), el("em", null, "Up to " + money(mostOf(j.id, H.level)) + " · " + posterLine(H.best[H.city + ":" + j.id]))); c.append(icon(j.icon), t); c.onclick = () => { if (H.job !== j.id) { H.job = j.id; H.seed = fresh(); } again(app, show); const q = app.menu.querySelector('.job-card[data-id="' + j.id + '"]'); if (q) q.focus({ preventScroll: true }); }; cards.append(c); }
  app.show(withTable(head(app, "Pick the job", "Get there, take what you can carry, and lose the police. Any rig goes.", () => home(app)), app, "town"), cards,
    choose("City", CITIES[H.city].name + ": " + CITIES[H.city].sub + ".", Object.entries(CITIES).map(([id, c]) => [id, c.name, c.short]), H.city, v => { if (v !== H.city) { H.city = v; H.seed = fresh(); } again(app, show); }),
    choose("Police", LEVEL_NOTE[H.level], Object.values(POLICE_LEVELS).map(l => [l.id, l.name, LEVEL_PAY[l.id] === 1 ? "the usual pay" : LEVEL_PAY[l.id] > 1 ? "+" + Math.round((LEVEL_PAY[l.id] - 1) * 100) + "% pay" : Math.round((1 - LEVEL_PAY[l.id]) * 100) + "% less pay"]), H.level, v => { H.level = v; again(app, show); }),
    foot(app, btn("Plan it", "", () => planScreen(app, () => jobScreen(app))))).classList.add("heist-screen");
}

// ---------------------------------------------------------------- the planning table
const towns = new Map(), HERE = new URL("../data/", import.meta.url);
export function town(id) { let p = towns.get(id); if (!p) { p = fetch(new URL(id + "/city.json", HERE).href).then(r => { if (!r.ok) throw new Error("city " + r.status); return r.json(); }).then(d => ({ d, roads: townRoads(d), sights: d.sights.map(s => ({ name: s[0], x: s[1], z: s[2] })) })); towns.set(id, p); p.catch(() => towns.delete(id)); } return p; }
// the town's map fetched ahead while the hideout is up, and the model of it stood on the table there
export const warmTown = app => { if (navigator.connection && navigator.connection.saveData) return; const id = heistSave(app).city, v = app.eventView; town(id).then(T => { if (!v || v.dead || app.eventView !== v || !v.set.model || v.shownTown === id) return; v.shownTown = id; const M = v.set.model; for (const c of M.children.splice(0)) { c.parent = null; c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); } const m = tinyTown(T, 1.3); M.add(m.group); v.set.paper.scale.set(1.12, 1, 1.25); v.shade = v.dirty = true; }).catch(() => {}); };
// the way between two places by the streets, for the dotted line
export function way(R, a, b) { const q = R.near(a.x, a.z); if (!q) return []; R.field(b.x, b.z, 4000); let k = R.D[q.e.a] < R.D[q.e.b] ? q.e.a : q.e.b; const P = [[a.x, a.z]]; for (let n = 0; n < 500 && k >= 0; n++) { P.push([R.x[k], R.z[k]]); k = R.to[k]; } P.push([b.x, b.z]); return P; }

export function planScreen(app, back) {
  into(app); const H = heistSave(app), P = H.plan, j = jobOf(H.job), goBack = back || (() => home(app)), at = ["door", "exit", "swap"].includes(app._planAt) ? app._planAt : "door", show = () => planScreen(app, back);
  const map = el("div", "plan-map"), cv = el("canvas"), pins = el("div", "pins"), cap = el("p", "sub plan-say", "Rolling out the map…"); cv.setAttribute("aria-hidden", "true"); map.append(cv, pins);
  const tabs = choose("On the table", "Pick one here or on the map.", [["door", "Way in", DOORS[P.door].name], ["exit", "Getaway", "safe house " + "ABC"[P.exit]], ["swap", "Second rig", P.swap >= 0 && P.second ? RIG[P.second].name : "none"]], at, v => { app._planAt = v; again(app, show); }, "fit-plan");
  const opts = el("div", "plan-opts"), N = learned(H.habits), book = el("div", "panel notebook"); book.append(el("h3", null, QUILL + "'s notebook"), el("p", "sub", N.length ? "She has worked out that you like " + list(N.slice(0, 3).map(k => TRICKS[k].name)) + ". When the heat is up she will be ready for it, so try something else. What you stop doing, she forgets." : "Nothing about you in it yet. She writes down how you get away, and has an answer to what you do most."));
  const gad = choose("Gadget", GADGETS[H.gadget].note, Object.values(GADGETS).map(g => [g.id, g.id === "jammer" ? "Jammer" : g.name, g.small]), H.gadget, v => { H.gadget = v; again(app, show); }, "fit-many"), crew = seats(app, role => crewScreen(app, role, () => planScreen(app, back)));
  app.show(withTable(head(app, "Planning table", j.name + ", " + CITIES[H.city].name + ".", goBack), app, "plan"), (() => { const w = el("div", "plan"), side = el("div"); side.append(tabs, opts); w.append(map, side); return w; })(), cap, crew, gad, book, foot(app, btn("Change the job", "", () => jobScreen(app)))).classList.add("heist-screen");
  town(H.city).then(T => { if (!map.isConnected) return; const L = layout(T.roads, T.sights, H.job, H.seed); draw(app, L, T, { map, cv, pins, cap, opts, at, H, P, again: () => again(app, show) }); }).catch(e => { console.error(e); cap.textContent = "The map did not load. You can still start the job."; });
}
export const list = L => L.length < 2 ? L.join("") : L.slice(0, -1).join(", ") + " and " + L[L.length - 1];
export const miles = m => m > 480 ? (m / 1609.34).toFixed(1) + " mi" : Math.round(m * 3.281 / 50) * 50 + " ft", far = P => { let d = 0; for (let i = 1; i < P.length; i++) d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return d; };

function draw(app, L, T, { map, cv, pins, cap, opts, at, H, P, again }) {
  const R = T.roads, door = L.doors[P.door] || L.doors[0], exit = L.exits[P.exit] || L.exits[0], swap = P.swap >= 0 && P.second ? L.swaps[P.swap] : null, sets = { door: L.doors, exit: L.exits, swap: L.swaps }, all = [L.target, ...L.doors, ...L.exits, ...L.swaps];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of all) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } const w = map.clientWidth, h = map.clientHeight, pad = 30, k = Math.min((w - 2 * pad) / Math.max(200, x1 - x0), (h - 2 * pad) / Math.max(200, z1 - z0)), ox = w / 2 - (x0 + x1) / 2 * k, oz = h / 2 - (z0 + z1) / 2 * k, X = x => ox + x * k, Z = z => oz + z * k, dpr = Math.min(3, devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); const c = cv.getContext("2d"); c.scale(dpr, dpr); c.fillStyle = "#16323f"; c.fillRect(0, 0, w, h);      // a blueprint
  c.strokeStyle = "rgba(190,225,235,.09)"; c.lineWidth = 1; c.beginPath(); for (let q = 0; q < Math.max(w, h); q += 22) { c.moveTo(q + 0.5, 0); c.lineTo(q + 0.5, h); c.moveTo(0, q + 0.5); c.lineTo(w, q + 0.5); } c.stroke();
  c.lineCap = "round"; for (const e of R.edges) { c.strokeStyle = e.w >= 12 ? "rgba(206,232,240,.62)" : "rgba(190,222,232,.36)"; c.lineWidth = Math.max(1, e.w * k * 0.8); c.beginPath(); c.moveTo(X(R.x[e.a]), Z(R.z[e.a])); c.lineTo(X(R.x[e.b]), Z(R.z[e.b])); c.stroke(); }
  const IN = door ? way(R, door, L.target) : [], OUT = swap ? [...way(R, L.target, swap), ...way(R, swap, exit)] : exit ? way(R, L.target, exit) : [], line = (Q, color, dash) => { if (Q.length < 2) return; c.lineJoin = "round"; for (const [s, W] of [["rgba(8,20,27,.85)", 8], [color, 4]]) { c.strokeStyle = s; c.lineWidth = W; c.setLineDash(W < 5 ? dash : []); c.beginPath(); Q.forEach(([a, b], i) => i ? c.lineTo(X(a), Z(b)) : c.moveTo(X(a), Z(b))); c.stroke(); } c.setLineDash([]); };
  line(OUT, "#8fe3a6", [8, 7]); line(IN, "#ffc24d", []); const inside = (x, z) => x > 9 && z > 9 && x < w - 9 && z < h - 9, put = (kind, s, on = true) => { const a = X(s.x), b = Z(s.z); if (inside(a, b)) sign(c, kind, a, b, 8, on); };
  for (const s of L.paint) put("paint", s); for (const g of L.garages) for (const s of g) put("garage", s); for (const s of L.scaffolds) put("scaffold", s); for (const s of L.leaps) put("leap", s); if (L.round.length > 1 && (H.job === "truck" || H.job === "tram")) { c.globalAlpha = 0.8; line([...L.round, L.round[0]].flatMap((q, i, A) => i ? way(R, A[i - 1], q).slice(1) : [[q.x, q.z]]), "#ffb02e", [2, 7]); c.globalAlpha = 1; }
  const star = el("span", "plan-pin goal"); star.append(icon(jobOf(H.job).icon)); star.style.left = X(L.target.x) + "px"; star.style.top = Z(L.target.z) + "px"; pins.append(star);
  const cur = at === "door" ? P.door : at === "exit" ? P.exit : P.swap, pickIt = i => { if (at === "swap") { if (i < 0) { P.swap = -1; return again(); } P.swap = i; if (!P.second) return secondRig(app, again); } else P[at] = i; again(); }, names = [], LAB = at === "door" ? "123" : at === "exit" ? "ABC" : "1234";
  sets[at].forEach((q, i) => { const b = el("button", "plan-pin" + (at === "exit" ? " out" : at === "swap" ? " hide" : "")), d = far(at === "door" ? way(R, q, L.target) : way(R, L.target, q)), name = at === "exit" ? "Safe house " + LAB[i] : q.name[0].toUpperCase() + q.name.slice(1); b.type = "button"; b.textContent = LAB[i]; b.style.left = X(q.x) + "px"; b.style.top = Z(q.z) + "px"; b.setAttribute("aria-pressed", String(i === cur)); b.setAttribute("aria-label", name); b.onclick = () => pickIt(i); pins.append(b); names.push([i, LAB[i] + " · " + name, at === "door" ? q.note + " " + miles(d) + " to go." : at === "exit" ? "In " + q.name + ", " + miles(d) + " away. Get there unseen for 15% more." : miles(d) + " from the job. Nobody knows that rig."]); });
  for (const [set, q, t, cls] of [["door", door, "IN", ""], ["exit", exit, "OUT", " out"], ["swap", swap, "RIG", " hide"]]) if (set !== at && q) { const s = el("span", "plan-pin far" + cls, t); s.style.left = X(q.x) + "px"; s.style.top = Z(q.z) + "px"; pins.append(s); }
  apart(pins, w, h); const box = el("div", "picks"); box.setAttribute("role", "radiogroup"); box.setAttribute("aria-label", at === "door" ? "Way in" : at === "exit" ? "Getaway" : "Second rig"); if (at === "swap") names.unshift([-1, "No second rig", "Stay in the one you start in."]);
  for (const [i, t, note] of names) { const b = el("button", "pick"), hd = el("span", "head"), on = at === "swap" ? (i < 0 ? !swap : swap && i === cur) : i === cur; b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(!!on)); hd.append(el("b", null, t)); b.append(hd, el("span", "note", note)); b.onclick = () => pickIt(i); box.append(b); } opts.replaceChildren(box);
  if (at === "swap" && swap) { const r = RIG[P.second], row = el("div", "second"), im = el("img"); im.src = app.rigArt(r); im.alt = ""; row.append(im, el("b", null, r.name), btn("Pick another", "key-small", () => secondRig(app, again))); opts.append(row); }
  cap.textContent = "Yellow is your way in, " + miles(far(IN)) + ". Green is the way out, " + miles(far(OUT)) + ". The small signs are paint shops, garages, scaffolding and jumps.";
}
// Pins that stand on top of each other are moved aside, and all of them stay on the map.
function apart(pins, w, h) { const L = [...pins.children].map(e => ({ e, x: parseFloat(e.style.left), y: parseFloat(e.style.top), r: e.matches("button") ? 22 : 15 })); for (let n = 0; n < 30; n++) { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], dx = b.x - a.x || 0.1, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.1, m = a.r + b.r; if (d < m) { const s = (m - d) / 2 / d; a.x -= dx * s; a.y -= dy * s; b.x += dx * s; b.y += dy * s; } } for (const q of L) { q.x = Math.max(q.r + 2, Math.min(w - q.r - 2, q.x)); q.y = Math.max(q.r + 2, Math.min(h - q.r - 2, q.y)); } } for (const q of L) { q.e.style.left = q.x.toFixed(1) + "px"; q.e.style.top = q.y.toFixed(1) + "px"; } }
export function secondRig(app, after) {
  const H = heistSave(app), g = el("div", "rally-cars second-rigs"); for (const r of RIGS) { if (r.off || r.id === app.save.rig) continue; const b = el("button", "rally-car"), im = el("img"); b.type = "button"; im.src = app.rigArt(r); im.alt = ""; im.loading = "lazy"; b.append(im, el("b", null, r.name)); b.onclick = () => { H.plan.second = r.id; app.persist(); app.closeSheet(); after(); }; g.append(b); }
  app.openSheet(el("h2", null, "The second rig"), el("p", "sub", "It waits under a tarp. Stop next to it while nobody sees you, and carry on in it. It comes set up as you left it in the Garage."), g, btn("Close", "", () => { if (!H.plan.second) H.plan.swap = -1; app.closeSheet(); after(); }));
}

// ---------------------------------------------------------------- the crew (js/heist-crew.js): four seats, eight jobs, and three people for each
export const faceOf = id => IDS.indexOf(id); const IDS = Object.keys(PEOPLE); export const face = id => { const e = el("span", "face"), i = IDS.indexOf(id); e.style.backgroundPosition = (i % 6) * 20 + "% " + Math.floor(i / 6) * 100 / 3 + "%"; return e; }, cheap = n => n >= 1e6 ? "$" + (n / 1e6).toFixed(1).replace(".0", "") + "M" : "$" + Math.round(n / 1000) + "k", share = x => Math.round(x * 100) + "%";
// The four seats, as they are taken. open(role): what a tap on one does.
function seats(app, open, now) {
  const H = heistSave(app), box = el("div", "panel fit race-row crewbox"), row = el("div", "seats"), h = el("div", "crewhead"); h.append(el("h3", null, "Crew"), el("span", "sub", H.crew.length ? H.crew.length + " of " + SEATS_N + " seats · they take " + share(crewCut(H.crew)) : "Nobody yet. Four seats, and everyone wants a cut.")); box.append(h, row);
  for (let i = 0; i < SEATS_N; i++) { const p = PEOPLE[H.crew[i]], b = el("button", "seat" + (p ? "" : " free")); b.type = "button"; if (p) { b.append(face(p.id), el("b", null, p.name), el("small", null, ROLES[p.role].name)); b.setAttribute("aria-pressed", String(p.role === now)); } else b.append(el("span", "face", "+"), el("b", null, "Hire"), el("small", null, "free seat")); b.onclick = () => open(p ? p.role : Object.keys(ROLES).find(r => !H.crew.some(c => PEOPLE[c].role === r))); row.append(b); } return box;
}
export function crewScreen(app, role, back) {
  into(app); const H = heistSave(app), R = ROLES[role] || ROLES.driver, show = r => crewScreen(app, r || R.id, back), goBack = back || (() => planScreen(app)), cards = el("div", "people"); cards.setAttribute("role", "radiogroup"); cards.setAttribute("aria-label", R.name);
  for (const p of ofRole(R.id)) {
    const on = H.crew.includes(p.id), q = record(H, p.id), T = TIERS[p.tier], k = skill(H, p.id), c = el("article", "person" + (on ? " on" : "") + (q.out ? " out" : "")), t = el("div", "txt"), hd = el("div", "who"), bar = el("div", "skill"), fill = el("i"); c.dataset.id = p.id; fill.style.width = share(k); bar.append(fill); bar.setAttribute("role", "img"); bar.setAttribute("aria-label", "Skill " + share(k)); hd.append(el("b", null, p.name), el("em", null, T.name)); t.append(hd, el("q", null, p.line), bar, el("span", "gives", R.gives(k, p, H.job) + "."), el("small", null, "Takes " + share(cutOf(p.id)) + (q.jobs ? " · " + q.jobs + (q.jobs === 1 ? " job" : " jobs") + " with you" : "") + (nerve(H, p.id) < 0.7 ? " · might panic" : "")));
    const full = !on && !H.crew.some(c => PEOPLE[c].role === p.role) && H.crew.length >= SEATS_N, key = q.out ? btn("Bail " + cheap(bailOf(p.id)), "key-small", () => { if (bail(H, p.id)) { app.persist(); again(app, show); } }) : btn(on ? "Hired" : full ? "No seat" : "Hire", "key-small" + (on ? " key-amber" : ""), () => { hire(H, p.id); again(app, show); const f = app.menu.querySelector('.person[data-id="' + p.id + '"] .key'); if (f) f.focus({ preventScroll: true }); }); if (q.out) { t.append(el("span", "held", "Locked up. Out in " + q.out + (q.out === 1 ? " job" : " jobs") + ", or pay.")); key.disabled = cash(H) < bailOf(p.id); } else { key.disabled = full; key.setAttribute("aria-pressed", String(on)); } const side = el("div", "who-pic"); side.append(face(p.id), key); c.append(side, t); cards.append(c);
  }
  app.show(head(app, "Hire the crew", cash(H) ? cheap(cash(H)) + " in the hideout for bail. Nobody is paid until you are away." : "Nobody is paid until you are away.", goBack), seats(app, r => again(app, () => show(r)), R.id), choose(R.name, R.does, Object.values(ROLES).map(r => { const c = H.crew.find(c => PEOPLE[c].role === r.id); return [r.id, r.name, c ? PEOPLE[c].name.split(" ").pop() : ofRole(r.id).every(p => record(H, p.id).out) ? "locked up" : "nobody"]; }), R.id, r => again(app, () => show(r)), "fit-crew"), cards, foot(app, btn("Back to the plan", "", goBack))).classList.add("heist-screen");
}

// ---------------------------------------------------------------- with friends (js/heist-net.js): how you play it, and then the room
export function friendsScreen(app) {
  into(app); app.mode = ""; const H = heistSave(app), show = () => friendsScreen(app), box = el("div", "picks"); box.setAttribute("role", "radiogroup"); box.setAttribute("aria-label", "How you play it"); const MODES = [["crew", "One crew", "2 to 4 of you", "One drives. One goes inside, then takes a second car or rides along. One keeps watch and jams radios, one blocks the police. Parts change every round. Everyone gets an even share."], ["cops", "Cops and robbers", "2 to 4 of you", "Half of you do the job, the other half are the police, and after every round you switch sides. Most money at the end wins."]];
  for (const [id, n, small, note] of MODES) { const b = el("button", "pick"), h = el("span", "head"); b.type = "button"; b.dataset.id = id; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String((H.room || "crew") === id)); h.append(el("b", null, n), el("i", null, small)); b.append(h, el("span", "note", note)); b.onclick = () => { H.room = id; again(app, show); const q = app.menu.querySelector('.picks [data-id="' + id + '"]'); if (q) q.focus({ preventScroll: true }); }; box.append(b); }
  const f = el("div", "garage-foot"); f.append(btn("Host or join a room", "key-amber", () => { app.hostPick = CITIES[H.city].room; app.onlineSheet(); }));
  app.show(head(app, "With friends", "Whoever hosts picks how it is played, the city, the first job and how sharp the computer's police are. Any rig goes, and one that flies makes a good lookout.", () => home(app)), box, choose("First job", "The others come after it, one each round.", Object.values(JOBS).map(j => [j.id, j.name, j.small]), H.job, v => { H.job = v; H.seed = fresh(); again(app, show); }, "fit-many"), choose("City", CITIES[H.city].sub + ".", Object.entries(CITIES).map(([id, c]) => [id, c.name, c.short]), H.city, v => { H.city = v; H.seed = fresh(); again(app, show); }), choose("Police", LEVEL_NOTE[H.level], Object.values(POLICE_LEVELS).map(l => [l.id, l.name, { easy: "a warm-up", medium: "a real chase", hard: "no mercy" }[l.id]]), H.level, v => { H.level = v; again(app, show); }), f).classList.add("heist-screen");
}

// ---------------------------------------------------------------- the wall: what you got away with, and what is still to do
export function wallScreen(app) {
  into(app); const H = heistSave(app), wall = el("div", "posters");
  for (const [c, C] of Object.entries(CITIES)) for (const j of Object.values(JOBS)) { const b = H.best[c + ":" + j.id], p = el("article", "poster" + (b ? "" : " blank")); p.append(el("h3", null, b ? "Wanted" : "Not yet"), icon(j.icon)); if (b) { const im = el("img"); im.src = app.rigArt(RIG[b.rig] || RIG[app.save.rig]); im.alt = app.rigName(b.rig); p.querySelector("svg").replaceWith(im); p.append(el("b", null, money(b.gold))); } p.append(el("span", null, j.name + ", " + C.name)); if (b) p.append(el("small", null, app.rigName(b.rig) + " · " + POLICE_LEVELS[b.level].name + " · heat " + b.heat + " · " + fmtTime(b.time))); else p.append(btn("Do this one", "key-small", () => { H.city = c; H.job = j.id; H.seed = fresh(); app.persist(); jobs(app, "job"); })); wall.append(p); }
  app.show(head(app, "Wanted", H.total ? money(cash(H)) + " in the hideout, from " + H.jobs + (H.jobs === 1 ? " job." : " jobs.") : "Your best escape from every job hangs here. Nothing yet.", () => home(app)), wall).classList.add("heist-screen");
}

// ---------------------------------------------------------------- how it ended. A best is the most got away with, for each job in each city.
export function heistDone(app, r, wayBack) {
  const R = r.heist, H = heistSave(app), won = R.how === "away", k = r.trail + ":" + R.job, was = H.best[k], counts = !r.kid, top = won && counts && (!was || R.gold > was.gold || R.gold === was.gold && r.time < was.time), knew = learned(H.habits);
  if (top) H.best[k] = { gold: Math.round(R.gold), level: R.level, heat: R.heat, time: Math.round(r.time), rig: r.rig }; if (won) { if (counts) { H.total += Math.round(R.gold); H.jobs++; } H.habits = remember(H.habits, R.used); H.seed = fresh(); } const news = R.crew && R.crew.length && counts ? settle(H, R.crew, won) : null; app.persist(); const now = learned(H.habits).filter(q => !knew.includes(q)), j = jobOf(R.job);
  const dl = el("dl", "result"), row = (a, b, cls) => dl.append(el("dt", cls, a), el("dd", cls, b)); row(won ? "Yours" : "Lost", money(won ? R.gold : R.had), "total"); if (won && R.cond < 0.995) row("Condition", Math.round(R.cond * 100) + "%"); if (won && R.bonus) row("Safe house", "+" + Math.round(R.bonus * 100) + "%"); if (won && R.cut) row("The crew's cut", "-" + money(R.cut)); row("Carried off", R.bars + " " + (R.bars === 1 ? j.bag[0] : j.bag[1])); row("Time", fmtTime(r.time)); row("Highest heat", R.heat + " of 5"); if (R.wrecks) row("Police cars wrecked", String(R.wrecks)); if (was && !top) row("Your best here", money(was.gold));
  const say = won ? (top ? "Your best " + "on this job so far, in the " : "Away clean in the ") + app.rigName(r.rig) + "." + (counts ? "" : " Kid controls were on, so it is not counted.") : R.had ? "They boxed you in and took it all back. Keep moving, and leave while you still can." : "They boxed you in. Keep moving.", keys = el("div", "row");
  keys.append(btn(won ? "Next job" : "Try again", "key-amber", () => { app.closeSheet(); if (won) { app.quit(); jobs(app); } else start(app); }), wayBack(btn("Back to the hideout", "", () => { app.closeSheet(); app.quit(); }), true));
  app.openSheet(el("p", "kicker", j.name + " · " + CITIES[r.trail].name + " · " + POLICE_LEVELS[R.level].name), el("h2", null, won ? "You got away" : "Busted"), el("p", "sub", say), ...(won && now.length ? [el("p", "sub quill", QUILL + " has written something down: " + list(now.map(q => TRICKS[q].name)) + ".")] : []), ...(news && (news.up.length || news.held.length || news.free.length) ? [crewNews(H, news)] : []), dl, keys);
}
// What the job did to the crew: who is better for it, who did not get out, and who is back
function crewNews(H, N) { const box = el("div", "crewnews"); for (const [L, cls, t] of [[N.held, "held", id => "Arrested. Out in " + AWAY_JOBS + " jobs, or bail of " + cheap(bailOf(id)) + "."], [N.up, "", id => "Better at it now: " + share(skill(H, id)) + "."], [N.free, "", () => "Out again, and ready to work."]]) for (const id of L) { const r = el("p", cls), s = el("span"); s.append(el("b", null, PEOPLE[id].name), " ", t(id)); r.append(face(id), s); box.append(r); } return box; }
// what the hideout's picture needs to know
export const stash = app => { const H = heistSave(app); return { total: cash(H), job: H.job, posters: Object.keys(H.best).length }; };
