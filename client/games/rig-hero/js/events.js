// The racing menu's events (the owner, 2027-01-01, picking from a list: event cards, "choose how you want to race ... then only the
// maps that fit", track cards with "the track's outline, length, your best time and the rig you set it in"; and "we should have a free
// drive ... nothing against the clock, no rivals. It's just you driving"). One screen: the kinds of event along the top, and under
// them the maps of the one picked. Opened by the Tracks key of js/menus.js.
//
// Which map is what is in KIND. A new circuit needs only its id among racing's maps (MAPS in js/menu-parts.js).
import { fmtTime } from "./hud.js";
import { loadLand } from "./land.js";
import { btn, el, icon, menuOf } from "./menu-parts.js";
import { LEVELS } from "./race.js";
import { place as nth } from "./race-core.js";
import { fmtStage } from "./rally.js";
import { RIG } from "./rigs.js";
import { drivable } from "./trip.js";

const KIND = { k3: "drag", k50: "rally", k6: "hill", k7: "hill" }, kindOf = id => KIND[id] || "circuit";
const EVENTS = [
  { id: "circuit", name: "Circuit", icon: "tracks", note: "Lights, then wheel to wheel round a lap or through the streets.", go: "Race" },
  { id: "hill", name: "Hill climb", icon: "trails", note: "Up a mountain road against the others, all the way to the top.", go: "Race" },
  { id: "drag", name: "Drag", icon: "drag", note: "Two lanes, one tree, and the quickest to the end.", go: "Line up" },
  { id: "rally", name: "Rally", icon: "race", note: "You, a gravel stage and the clock, with pace notes.", go: "Start the stage" },
  { id: "chase", name: "Police chase", icon: "chase", note: "Grab the gold, lose the cops." },
  { id: "free", name: "Free drive", icon: "free", note: "No clock and nobody to beat. Just you and the road.", go: "Drive" }
];
const feet = m => Math.round(m * 3.28084 / 10) * 10, miles = m => (m / 1609.34).toFixed(1) + " mi";

// The line of the road, north up, as it lies: read from the small file the paper map has of every trail (js/land.js).
async function outline(box, id) {
  let L; try { L = await loadLand(id); } catch (e) { return; } const { x, z, n, loop } = L.route; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < n; i++) { a = Math.min(a, x[i]); b = Math.max(b, x[i]); c = Math.min(c, z[i]); d = Math.max(d, z[i]); }
  const S = 100, k = (S - 16) / Math.max(b - a, d - c, 1), ox = (S - (b - a) * k) / 2, oz = (S - (d - c) * k) / 2, step = Math.max(1, Math.ceil(n / 400)), P = []; for (let i = 0; i < n; i += step) P.push((ox + (x[i] - a) * k).toFixed(1) + " " + (oz + (z[i] - c) * k).toFixed(1)); P.push((ox + (x[n - 1] - a) * k).toFixed(1) + " " + (oz + (z[n - 1] - c) * k).toFixed(1));
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), put = (tag, o) => { const e = document.createElementNS(NS, tag); for (const q in o) e.setAttribute(q, o[q]); svg.append(e); }; svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("aria-hidden", "true");
  const path = "M" + P.join("L") + (loop ? "Z" : ""); put("path", { d: path, class: "edge" }); put("path", { d: path, class: "line" }); const [sx, sy] = P[0].split(" "); put("circle", { cx: sx, cy: sy, r: 3.6, class: "from" }); if (!loop) { const [ex, ey] = P[P.length - 1].split(" "); put("circle", { cx: ex, cy: ey, r: 3.6, class: "to" }); }
  if (box.isConnected) box.replaceChildren(svg);
}

// What is on the record here: [what, by what rig]
function record(app, t, kind) {
  const S = app.save, out = [];
  if (t.drag) { let q = null, by = ""; for (const [k, b] of Object.entries(S.drag || {})) if (k.endsWith(":1") && b && b.et && (!q || b.et < q.et)) { q = b; by = k.split(":")[0]; } return q ? [["Best quarter mile", q.et.toFixed(2) + " s", app.rigName(by)]] : []; }
  if (t.rally) { const b = (S.rally || {})[t.id]; return b && b.time ? [["Best time", fmtStage(b.time), b.rig ? app.rigName(b.rig) : ""]] : []; }
  const b = S.best[t.id], r = (S.raceBest || {})[t.id]; if (b && b.time) out.push(["Best time", fmtTime(b.time), app.rigName(b.rig)]);
  if (kind !== "free" && r) out.push(["Best race", nth(r.pos) + " of " + r.of, [LEVELS[r.level] && LEVELS[r.level].name, app.rigName(r.rig)].filter(Boolean).join(" · ")]);
  return out;
}

export function eventScreen(app, pick) {
  const R = app._raceSave(), chase = typeof app.heistScreen === "function", list = EVENTS.filter(e => e.id !== "chase" || chase), maps = app.catalog.trails.filter(t => t.built && menuOf(t.id) === "race");
  const of = e => e.id === "free" ? maps : maps.filter(t => kindOf(t.id) === e.id); app._editOff(); app.state = "menu"; app.mode = ""; app.cruise = false; app._in("race");
  const now = list.find(e => e.id === (pick || R.event) && e.id !== "chase") || list[0]; if (R.event !== now.id) { R.event = now.id; app.persist(); }
  const bar = el("div", "bar"); bar.append(btn("Back", "key-small", () => app.home()), el("h2", null, "Pick your event"), btn("Map", "key-small", () => { app.save.tripList = false; app.pickTrail("TRK", true); }));
  const kinds = el("div", "events"); kinds.setAttribute("role", "radiogroup"); kinds.setAttribute("aria-label", "Kind of event");
  for (const e of list) { const n = of(e).length; if (!n && e.id !== "chase") continue; const b = el("button", "event-card"); b.type = "button"; b.dataset.id = e.id; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(e === now)); b.append(icon(e.icon), el("b", null, e.name), el("small", null, e.id === "chase" ? "Salt Lake, Boston" : n + (n === 1 ? " map" : " maps")));
    b.onclick = () => { if (e.id === "chase") return app.heistScreen(); eventScreen(app, e.id); const q = app.menu.querySelector('.event-card[data-id="' + e.id + '"]'); if (q) q.focus({ preventScroll: true }); }; kinds.append(b); }
  const races = now.id === "circuit" || now.id === "hill", say = el("div", "event-say"); say.append(el("p", null, now.note)); if (races) say.append(btn(R.n + (R.n === 1 ? " opponent" : " opponents") + " · " + LEVELS[R.level].name, "key-small", () => app.raceScreen("", () => eventScreen(app, now.id))));
  const cards = el("div", "track-cards"); for (const t of of(now)) {
    const c = el("article", "panel track"), map = el("div", "outline"), body = el("div", "body"), facts = el("div", "facts"); c.dataset.id = t.id; body.append(el("h3", null, t.name)); facts.append(el("b", null, miles(t.built.length)), t.built.gain > 60 ? " · " + feet(t.built.gain).toLocaleString("en-US") + " ft of climbing" : ""); body.append(facts);
    const rec = record(app, t, now.id); for (const [what, q, by] of rec) { const p = el("p", "rec"); p.append(el("span", null, what + " "), el("b", null, q), by ? el("i", null, by) : ""); body.append(p); } if (!rec.length) body.append(el("p", "rec none", "No time here yet"));
    const ok = !races || drivable({ mode: "race" }, t), go = btn(now.go, "key-amber", () => { app.mode = races && ok ? "race" : ""; app.cruise = now.id === "free"; app.trip = null; app.drive(t.id); }); go.setAttribute("aria-label", now.go + ", " + t.name); c.append(map, body, go); cards.append(c); outline(map, t.id);
  }
  const sheet = app.show(bar, kinds, say, cards); sheet.classList.add("event-screen");
}
