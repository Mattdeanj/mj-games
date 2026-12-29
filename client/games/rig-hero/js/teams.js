// Sides in a demolition (the owner, 2026-12-28: "I'd like to add the option of team battles, split however you'd like to, for demolition
// and whatever, whether it's with friends or with computers in the demolition derby or impromptu"). What a side means in a fight is in
// js/derby-core.js (`mates`, Heat); this is how the sides are picked, the same way everywhere: the derby's own screen, a split screen's,
// the room's sheet before an online derby, and the sheet for a demolition on the spot (js/brawl.js).
//
// A choice is { mode, own }. mode: "off" every rig for itself · "even" shared out · "both" the people together against the computers ·
// "own" as somebody tapped it, own: { name in the list: side }. A rig is named by its seat: p1, p2 for people, c1, c2 for computers.
import { TEAMS, split, fairSplit } from "./derby-core.js";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const LEAST = 3;      // two rigs on two sides is what they would do anyway
export const MODES = [["off", "Off", "all v all"], ["even", "Even", "shared out"], ["both", "Together", "v computers"], ["own", "Custom", "tap names"]];
export function tidy(c) { c = c && typeof c === "object" ? c : {}; if (!MODES.some(m => m[0] === c.mode)) c.mode = "off"; if (!c.own || typeof c.own !== "object" || Array.isArray(c.own)) c.own = {}; return c; }
export const seatKeys = (men, bots) => [...men.map(n => "p" + n), ...Array.from({ length: bots }, (_, k) => "c" + (k + 1))];
// The side of each rig, in the order of `keys` (the first `men` of them people): 1, 2, or 0 for all when there are no teams. What somebody
// tapped holds for as long as both sides have a rig; whoever has come since goes to the smaller side.
export function sides(c, keys, men) {
  const n = keys.length; if (c.mode === "off" || n < LEAST) return keys.map(() => 0); if (c.mode === "both" && men > 1 && n > men) return split("cpu", men, n); if (c.mode !== "own") return split("even", men, n);
  const t = keys.map(k => c.own[k] === 1 || c.own[k] === 2 ? c.own[k] : 0); for (let i = 0; i < n; i++) if (!t[i]) t[i] = t.filter(x => x === 1).length <= t.filter(x => x === 2).length ? 1 : 2; return fairSplit(t) ? t : split("even", men, n);
}
export function setMode(c, mode, keys, men) { if (mode === "own" && c.mode !== "own") { const t = sides(c.mode === "off" ? { mode: "even" } : c, keys, men); keys.forEach((k, i) => { c.own[k] = t[i]; }); } c.mode = mode; }
// Somebody over to the other side. False when that would leave a side with nobody.
export function move(c, keys, men, key) { const t = sides(c, keys, men), i = keys.indexOf(key); if (i < 0 || !t[i]) return false; t[i] = 3 - t[i]; if (!fairSplit(t)) return false; keys.forEach((k, j) => { c.own[k] = t[j]; }); c.mode = "own"; return true; }
export const modes = (men, bots) => MODES.filter(m => m[0] !== "both" || men > 1 && bots > 0);
export const noteFor = (c, n) => n < LEAST ? "Teams need three rigs or more." : c.mode === "off" ? "Every rig for itself." : "The last team with a rig running wins. Teammates can't damage each other.";
// The two sides as two lists. list: [{ key, name, you }]; onMove(key): the names are keys that move a rig over, or without it only shown.
export function roster(list, teams, onMove) {
  const box = el("div", "sides"); for (const T of TEAMS.slice(1)) {
    const col = el("div", "side t" + T.id), ul = el("ul"); col.append(el("h4", null, T.name + " team")); list.forEach((q, i) => { if (teams[i] !== T.id) return; const li = el("li"), name = q.name + (q.you && q.name !== "You" ? " (you)" : ""); if (onMove) { const b = el("button", "side-key", name); b.type = "button"; b.dataset.seat = q.key; b.setAttribute("aria-label", name + ", " + T.name + " team. Move to the " + TEAMS[3 - T.id].name + " team"); b.onclick = () => onMove(q.key); li.append(b); } else li.append(el("span", "side-key", name)); ul.append(li); }); col.append(ul); box.append(col);
  }
  return box;
}
// How many are left on each side, yours first, in the sides' colours. cars: whoever is still running.
export function tally(e, left, mine) { const a = mine === 2 ? 2 : 1, n = t => left.filter(x => x === t).length; e.textContent = ""; e.append(el("i", "t" + a, String(n(a))), " v ", el("i", "t" + (3 - a), String(n(3 - a)))); e.setAttribute("aria-label", TEAMS[a].name + " " + n(a) + ", " + TEAMS[3 - a].name + " " + n(3 - a)); }
