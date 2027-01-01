// What the main menus share: crawling (js/home.js, the camp), racing, demolition and the heists (js/menus.js). The owner, 2027-01-01: "we have
// crawling, we have racing, and we have demolition ... a separate type of main menu" for each.
import { CITIES, HEISTS } from "./heist-cities.js";
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const btn = (label, cls, fn) => { const b = el("button", "key " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; };
export const ICON = {
  trails: "M2 20 9 7l4 7 3-4 6 10z M9 7v0",
  tracks: "M5 21V3 M5 4h13l-3 4 3 4H5",
  free: "M7 21 10 3 M17 21 14 3 M12 5v3 M12 11v3 M12 17v3",
  garage: "M3 21V10l9-6 9 6v11 M7 21v-7h10v7 M7 17h10",
  friends: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 11a3 3 0 1 0 0-6 M2 20c0-3 3-5 6-5s6 2 6 5 M16 15c3 0 6 2 6 5",
  logbook: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M9 9h6 M9 13h6",
  race: "M5 21V3 M5 4h4v4h4V4h4v4h-4v4h4v-4 M9 8v4H5 M9 12h4",
  derby: "M2 16h7l-2-5H2 M22 16h-7l2-5h5 M12 4v4 M8.5 5.5l1.5 3 M15.5 5.5l-1.5 3 M5 18.5a1.5 1.5 0 1 0 0-.01 M19 18.5a1.5 1.5 0 1 0 0-.01",
  jobs: "M3 15h6l2-5h6l3 5h1v3H3z M7 18.5a1.5 1.5 0 1 0 0-.01 M17 18.5a1.5 1.5 0 1 0 0-.01 M9 10l3-6 M12 4l2 2",
  split: "M3 5h18v14H3z M12 5v14 M6 12h3 M15 12h3",
  arena: "M3 9c0-2 4-4 9-4s9 2 9 4-4 4-9 4-9-2-9-4z M3 9v6c0 2 4 4 9 4s9-2 9-4V9 M8 12.7v6 M16 12.7v6",
  ways: "M8 4h8v5a4 4 0 0 1-8 0z M8 5H4c0 3 1.5 5 4 5 M16 5h4c0 3-1.5 5-4 5 M12 13v4 M8 20h8 M9.5 17h5",
  rivals: "M4 15v-3l2-4h12l2 4v3z M7 18.5a1.5 1.5 0 1 0 0-.01 M17 18.5a1.5 1.5 0 1 0 0-.01 M4 12h16 M9 4h6",
  records: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M12 13V9 M10 2h4 M12 2v3 M18.5 6.5l1.5-1.5",
  drag: "M9 3h6v18H9z M12 6v0.01 M12 10v0.01 M12 14v0.01 M12 18v0.01 M5 21h14",
  chase: "M4 17v-4l2-4h12l2 4v4z M9 9V6h6v3 M7 20v-3 M17 20v-3 M3 5l2 1 M21 5l-2 1 M12 3V1.5",
  hunted: "M12 21.5c-2.200 0-3.600-1.500-3.600-3.600 0-2.400 1.300-4 3.600-4s3.600 1.600 3.600 4c0 2.100-1.400 3.600-3.600 3.600z M12 13.900c-1.700-3.400-1.700-7.400 0-11.400 1.700 4 1.700 8 0 11.400z M8.900 15.300C5.600 13.700 3.500 10.700 3 6.700c3.400 1.900 5.700 4.300 6.800 7.400 M15.100 15.300c3.300-1.600 5.400-4.600 5.900-8.600-3.400 1.900-5.700 4.300-6.800 7.400",
  claws: "M7 3c2 6 1 11-2 17 M13 3c2 7 1 12-2 18 M19 3c2 6 1 11-2 17",
  bank: "M3 9l9-6 9 6z M5 9v9 M10 9v9 M14 9v9 M19 9v9 M3 21h18 M4 18h16",
  truck: "M2 6h12v11H2z M14 10h4l3 3v4h-7z M6 19.5a1.5 1.5 0 1 0 0-.01 M17 19.5a1.5 1.5 0 1 0 0-.01 M5 9.5h6 M8 9.500v4",
  gem: "M7 4h10l4 6-9 11L3 10z M3 10h18 M9 10l3 11 M15 10l-3 11 M7 4l2 6 M17 4l-2 6",
  vase: "M8 3h8 M9 3c0 3-4 5-4 10 0 4 3 8 5 8h4c2 0 5-4 5-8 0-5-4-7-4-10 M6 11h12",
  tram: "M5 5h14v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z M5 12h14 M12 5v7 M8 15h.01 M16 15h.01 M8 18l-2 3 M16 18l2 3 M9 2h6",
  light: "M4 9l9-6 3 5-9 6z M14.500 5.500L22 3 M16 8l6 3 M9 13l2 8 M7 21h9",
  board: "M5 4h14v17H5z M9 2h6v4H9z M8 11h8 M8 15h8 M8 18h5",
  plan: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16",
  spend: "M3 7h18v10H3z M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5 M6 10v4 M18 10v4",
  wanted: "M5 3h14v18H5z M8 6h8 M12 9a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5 M8 18c0-2 2-3 4-3s4 1 4 3",
  castle: "M3 21V9h3v3h3V9h6v3h3V9h3v12z M10 21v-4a2 2 0 0 1 4 0v4 M12 9V3l4 1.500-4 1.500",
  settings: "M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4"
};
const NS = "http://www.w3.org/2000/svg";
export const icon = id => { const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", ICON[id]); svg.append(path); return svg; };
export const tile = (id, title, sub, go, cls) => { const b = el("button", "tile" + (cls ? " " + cls : "")), t = el("div"); b.type = "button"; b.onclick = go; t.append(el("b", null, title), el("span", null, sub)); b.append(icon(id), t); return b; };

// ---- the four, and the keys at the top that go from one to the next. App.place is the one you are in, and App.home opens it.
export const PLACES = [["crawl", "Crawling"], ["race", "Racing"], ["derby", "Demolition"], ["heist", "Heist"]];
// Every map belongs to one menu (the owner, 2027-01-01: "maps I want to be unique to that menu"); any rig goes in all of them. What is not
// named here, a new trail among them, is crawling's.
const MAPS = { race: ["k1", "k2", "k3", "k5", "k6", "k7", "k11", "k12", "k50"], derby: ["k4", "p2"], heist: Object.keys(CITIES) };
export const menuOf = id => MAPS.race.includes(id) ? "race" : MAPS.derby.includes(id) ? "derby" : CITIES[id] || HEISTS[id] || id === "k98" ? "heist" : "crawl";
// Those of them that the menu you are in has. All of them where that leaves nothing (split screen opened from a menu without a map for what is played).
export const mapsOf = (app, list) => { const own = list.filter(t => menuOf(t.id) === app.place); return own.length ? own : list; };

const step = (app, by) => { const i = PLACES.findIndex(p => p[0] === app.place) + by; if (PLACES[i]) app.goTo(PLACES[i][0]); return !!PLACES[i]; };
export function tabs(app, place) {
  const nav = el("nav", "places"); nav.setAttribute("aria-label", "Main menus");
  for (const [id, name] of PLACES) { const b = el("button", "place", name); b.type = "button"; b.dataset.place = id; if (id === place) b.setAttribute("aria-current", "page"); else if (id === "crawl") b.dataset.back = "1"; b.onclick = () => { if (id !== app.place) app.goTo(id); }; nav.append(b); }      // (from the other two, Back goes to the camp)
  if (!app._steps) { app._steps = true; addEventListener("keydown", e => { const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (by && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !window.RH_OPENING && !app.menu.hidden && app.sheet.hidden && app.menu.querySelector(".places") && step(app, by)) e.preventDefault(); }); }
  return nav;
}
// A finger drawn sideways along the top or the keys goes to the next menu. Not over the picture: there it turns the camera.
export function swipes(app, ...parts) {
  let from = null, slid = -1e4; for (const e of parts) {
    e.addEventListener("pointerdown", q => { from = q.pointerType === "mouse" ? null : [q.pointerId, q.clientX, q.clientY]; });
    e.addEventListener("pointerup", q => { if (!from || q.pointerId !== from[0]) return; const dx = q.clientX - from[1], dy = q.clientY - from[2]; from = null; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 2) { slid = performance.now(); setTimeout(() => step(app, dx < 0 ? 1 : -1), 0); } });
    e.addEventListener("pointercancel", () => { from = null; }); e.addEventListener("click", q => { if (performance.now() - slid < 400) { q.stopPropagation(); q.preventDefault(); } }, true);
  }
}

// Each label just over its own thing in the picture, moved aside where two would touch, and always whole and on the screen; a stalk
// goes down to the thing where the label is not right over it. sizes: [[w, h]], the labels' own. Returns where each one is.
export function place(view, spots, stems, sizes, [fx, fy, fw, fh]) {
  const P = spots.map((b, i) => { const [x, y] = view.toScreen(view.marks[b.dataset.id]), [w, h] = sizes[i]; return { ax: x, ay: y, x, y: y - h / 2 - 16, w, h }; });
  const keep = p => { p.x = Math.max(fx + 6 + p.w / 2, Math.min(fx + fw - 6 - p.w / 2, p.x)); p.y = Math.max(fy + 6 + p.h / 2, Math.min(fy + fh - 6 - p.h / 2, p.y)); };
  for (let k = 0; k < 40; k++) { let hit = false; P.forEach(keep); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j], ox = (a.w + b.w) / 2 + 6 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 6 - Math.abs(a.y - b.y); if (ox <= 0.2 || oy <= 0.2) continue; hit = true; if (oy < ox) { const s = (a.y <= b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; } else { const s = (a.x <= b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; } } if (!hit) break; } P.forEach(keep);
  P.forEach((p, i) => { const b = spots[i], x = p.x.toFixed(1) + "px", y = p.y.toFixed(1) + "px"; if (b.style.left !== x) b.style.left = x; if (b.style.top !== y) b.style.top = y;
    const dx = p.ax - p.x, dy = p.ay - p.y, L = Math.hypot(dx, dy), s = stems[i], inX = fx < p.ax && p.ax < fx + fw, on = L > p.h / 2 + 3 && inX && p.ay > fy && p.ay < fy + fh; s.style.opacity = on ? 1 : 0; if (on) { s.style.left = x; s.style.top = y; s.style.width = L.toFixed(1) + "px"; s.style.transform = "rotate(" + Math.atan2(dy, dx).toFixed(3) + "rad)"; } });
  return P;
}
