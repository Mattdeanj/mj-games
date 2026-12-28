// The rig's controls, drawn like the dashboard in Mud, Steel, and Glory: a gated transfer-case lever on a steel plate,
// a tyre-pressure gauge with an amber needle, guarded rocker switches for the lockers and the sway bar, and the five
// terrain-response keys. Every control is always on screen, above the steering pad.
import { MODES, TERRAIN_NAMES } from "./surfaces.js";
import { PRESSURES } from "./rigs.js";

const NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
const svg = (w, h, parent) => { const e = s("svg", { viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true", focusable: "false" }); parent.append(e); return e; };
const txt = (parent, x, y, str, cls) => { const t = s("text", { x, y, class: cls, "text-anchor": "middle" }, parent); t.textContent = str; return t; };
const btn = (cls, label, title) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.setAttribute("aria-label", label); if (title) b.title = title; return b; };
// the same icons as the terrain-response keys in Mud, Steel, and Glory
const ICON = {
  auto: "M-17 7V-4L-12-6 -9-14H9L12-6 17-4V7ZM-12-6H12M-13 7v5h4V7M9 7v5h4V7M-11 1h2M9 1h2M-4-2v5M0-2v5M4-2v5",
  slippery: "M0 -16 V16 M-14 -8 L14 8 M-14 8 L14 -8 M-4 -13 L0 -9 L4 -13 M-4 13 L0 9 L4 13",
  mud: "M-16 11Q-12 0-1-10M-8 12L5-10M1 12L10-10M10 12L16-10M-14 5l4 2M-10-1l4 2M-5-7l4 2M6 7l6 2M9 0l6 1M12-6l4 1",
  sand: "M-18 2Q-10 1-2-6T18 2M-14 9h.1M-8 6h.1M-1 9h.1M5 5h.1M12 8h.1",
  rock: "M-18 11l3-9 7-2 6 6 1 5ZM-8 0l3-9 8-3 7 6-1 5M0 10l6-10 8-1 4 11Z"
};
const GATE = { "2H": [19, 12], "4H": [28, 31], "4L": [37, 50] };
const NEEDLE = [50, 0, -42, -64];      // degrees for 35, 20, 12 and 8 psi

export function buildDash(game) {
  // `kit` is what this rig can switch (js/stock.js): everything, or with Stock capability only what the real one has.
  // A control the rig lacks is not built at all, and the rest close up.
  const v = game.veh, kit = v.kit, el = document.createElement("div");
  el.className = "dash"; el.setAttribute("role", "group"); el.setAttribute("aria-label", "Rig controls");
  // --- transfer case: an upright lever in a gate, 2H at the top and 4L pulled all the way back
  const tc = document.createElement("div"); tc.className = "d-tc plate"; tc.setAttribute("role", "group"); tc.setAttribute("aria-label", "Transfer case");
  const has2H = kit.ranges.indexOf("2H") >= 0, g = svg(56, 62, tc), slot = has2H ? "M19 11V23Q19 31 26 31H30Q37 31 37 39V51" : "M22 31H30Q37 31 37 39V51";      // full-time four-wheel drive: the gate has no 2H leg
  s("path", { d: slot, class: "tc-chamfer" }, g); s("path", { d: slot, class: "tc-slot" }, g);
  const lbl = { "4H": txt(g, 47, 30, "4H", "tc-lbl"), "4L": txt(g, 15, 55, "4L", "tc-lbl") }; if (has2H) lbl["2H"] = txt(g, 41, 15, "2H", "tc-lbl");
  const knob = s("g", { class: "tc-knob" }, g);
  s("ellipse", { cx: 1.5, cy: 3, rx: 11, ry: 10, class: "tc-shadow" }, knob); s("circle", { r: 10.5, class: "tc-collar" }, knob); s("circle", { r: 8.2, class: "tc-ball" }, knob);
  const knobTxt = txt(knob, 0, 3.4, "4H", "tc-knob-txt");
  const ORDER = kit.ranges, tcHit = {};
  [["up", has2H ? "Shift toward 2H" : "Shift to 4H", -1], ["down", "Shift toward 4L (low range: slow, with far more pulling force)", 1]].forEach(([id, tip, d]) => {
    const b = btn("d-hit d-hit-" + id, tip, tip); b.onclick = () => { const k = ORDER.indexOf(v.tc) + d; if (k >= 0 && k < ORDER.length) game.setTC(ORDER[k]); }; tc.append(b); tcHit[id] = b;
  });
  // --- tyre pressure: a gauge. Tap to step down, and round again to street pressure.
  const tp = btn("d-psi plate", "Tire pressure", "Tire pressure: tap to air down a step, and again at the lowest to air back up");
  const gg = svg(84, 62, tp);
  s("rect", { x: 5, y: 4, width: 74, height: 40, rx: 7, class: "g-dial" }, gg);
  const arc = (a0, a1) => { const p = a => [42 + 31 * Math.sin(a * Math.PI / 180), 46 - 31 * Math.cos(a * Math.PI / 180)]; const A = p(a0), B = p(a1); return `M${A[0].toFixed(1)} ${A[1].toFixed(1)}A31 31 0 0 1 ${B[0].toFixed(1)} ${B[1].toFixed(1)}`; };
  s("path", { d: arc(-68, -24), class: "zone zone-l" }, gg); s("path", { d: arc(-20, 20), class: "zone zone-m" }, gg); s("path", { d: arc(24, 68), class: "zone zone-h" }, gg);
  for (let a = -60; a <= 60; a += 20) { const r = a * Math.PI / 180; s("path", { d: `M${(42 + 26 * Math.sin(r)).toFixed(1)} ${(46 - 26 * Math.cos(r)).toFixed(1)}L${(42 + 22 * Math.sin(r)).toFixed(1)} ${(46 - 22 * Math.cos(r)).toFixed(1)}`, class: "g-tick" }, gg); }
  const needle = s("path", { d: "M40.3 44L41.4 15H42.6L43.7 44Z", class: "needle" }, gg);
  s("circle", { cx: 42, cy: 43, r: 4.5, class: "g-hub" }, gg);
  const psi = txt(gg, 42, 58, "35 PSI", "g-read");
  tp.onclick = () => game.cyclePressure();
  // --- hero buttons, as on a Bronco's dash: a lamp bar, the symbol under it, and a ribbed rubber key at the bottom.
  // The lamp above the symbol is lit while that function is on.
  const AXLES = "M-7 -7H7M-7 7H7M0 -7V7", WHEELS = "M-9 -10.5V-3.5M9 -10.5V-3.5M-9 3.5V10.5M9 3.5V10.5";
  const HERO_IC = {
    sway: [["M-9 -4V4M9 -4V4", "hb-wheel"], ["M-9 0H-3M9 0H3", "hb-line"], ["M-3 -3.5V3.5M3 -3.5V3.5", "hb-line hb-mark"], ["M-1.2 -6l2.4 3M1.2 3l-2.4 3", "hb-line hb-mark"]],
    front: [[WHEELS, "hb-wheel"], [AXLES, "hb-line"], ["M-3 -10l6 6M3 -10l-6 6", "hb-line hb-mark"]],
    rear: [[WHEELS, "hb-wheel"], [AXLES, "hb-line"], ["M-3 4l6 6M3 4l-6 6", "hb-line hb-mark"]],
    turn: [[WHEELS, "hb-wheel"], [AXLES, "hb-line"], ["M-14 9A15 15 0 0 1 -5 -13M-8.5 -14.5l3.6 1.4-1.6 3.6", "hb-line hb-mark"]]
  };
  const heroes = document.createElement("div"); heroes.className = "d-heroes"; heroes.setAttribute("role", "group"); heroes.setAttribute("aria-label", "Hero buttons");
  const hero = (id, label, name, tip, fn, fitted) => {
    if (!fitted) return null;
    const b = btn("d-hero", name, tip), r = svg(40, 62, b);
    s("rect", { x: 9, y: 5, width: 22, height: 2.6, rx: 1.3, class: "hb-lamp" }, r);
    const ic = s("g", { transform: "translate(20,22) scale(.86)" }, r); HERO_IC[id].forEach(([d, cls]) => s("path", { d, class: cls }, ic));
    txt(r, 20, 40, label, "hb-lbl");
    s("path", { d: "M3 46H37L34 59H6Z", class: "hb-pad" }, r);
    for (let x = 9; x <= 29; x += 4) s("path", { d: `M${x + 3} 48.5L${x} 56.5`, class: "hb-rib" }, r);
    b.setAttribute("aria-pressed", "false"); b.onclick = fn; heroes.append(b);
    return b;
  };
  const sw = kit.swayAuto ? hero("sway", "AUTO", "Sway bars, automatic", "The suspension frees its sway bars by itself off road below 20 mph. The lamp is lit while they are free.", () => game.toggleSway(), true) : hero("sway", "SWAY", "Sway bar disconnect", "Sway bar disconnect: lets the front axle flex so the tires stay on the ground. Reconnects by itself above 45 mph.", () => game.toggleSway(), kit.sway);
  if (sw && kit.swayAuto) { sw.classList.add("auto"); sw.setAttribute("aria-disabled", "true"); }
  const fl = hero("front", "FRONT", "Front locker", "Front locker: both front wheels turn together", () => game.toggleLock("front"), kit.fl);
  const rl = kit.rlAuto ? hero("rear", "AUTO", "Rear locker, automatic", "The rear differential locks by itself when a rear wheel slips. The lamp is lit while it is locked.", () => game.toggleLock("rear"), true) : hero("rear", "REAR", "Rear locker", "Rear locker: both rear wheels turn together", () => game.toggleLock("rear"), kit.rl);
  if (rl && kit.rlAuto) { rl.classList.add("auto"); rl.setAttribute("aria-disabled", "true"); }
  const ta = hero("turn", "TURN", "Trail turn assist", "Trail turn assist: at full lock under 12 mph it brakes the inside rear wheel so the rig pivots round it. Lockers must be off.", () => game.toggleTurnAssist(), kit.turn);
  // --- trail control: a dial like the one in a Toyota. The centre is ON/OFF; the ring turns from L through M to H.
  // Tap to switch it on or off, slide a thumb across it (or tap either end) to turn the speed ring.
  const crawlName = game.crawlName(), cw = btn("d-crawl", crawlName, crawlName + ": holds a walking pace with your feet off the pedals and brakes any wheel that slips. " + (kit.crawlHigh ? "" : "Needs 4L. ") + "Tap for on and off, slide across it for low, medium or high.");
  const cg = svg(60, 62, cw), CA = [-56, 0, 56];
  s("circle", { cx: 30, cy: 31, r: 21, class: "cr-bezel" }, cg);
  const carc = (a0, a1, R) => { const p = a => [30 + R * Math.sin(a * Math.PI / 180), 31 - R * Math.cos(a * Math.PI / 180)]; const A = p(a0), B = p(a1); return `M${A[0].toFixed(1)} ${A[1].toFixed(1)}A${R} ${R} 0 0 1 ${B[0].toFixed(1)} ${B[1].toFixed(1)}`; };
  const segs = [[-46, -30], [-25, -9], [9, 25], [30, 46]].map(([a, b], i) => s("path", { d: carc(a, b, 24.5), class: "cr-seg", "stroke-width": 2.4 + i * 0.8 }, cg));
  const cl = [txt(cg, 6, 15, "L", "cr-lbl"), txt(cg, 30, 5.6, "M", "cr-lbl"), txt(cg, 54, 15, "H", "cr-lbl")];
  const ring = s("g", { class: "cr-ring" }, cg);
  s("circle", { cx: 30, cy: 31, r: 17.5, class: "cr-knurl" }, ring); s("rect", { x: 28, y: 11.5, width: 4, height: 7.5, rx: 1, class: "cr-mark" }, ring);
  s("circle", { cx: 30, cy: 31, r: 13, class: "cr-cap" }, cg);
  const cst = txt(cg, 30, 34.4, "OFF", "cr-state");
  txt(cg, 30, 60, crawlName.split(" ")[0].toUpperCase(), "cr-name");
  let cx0 = null, cs0 = 0, turned = false;
  cw.addEventListener("pointerdown", e => { cx0 = e.clientX; cs0 = v.crawlSpeed; turned = false; cw.setPointerCapture(e.pointerId); });
  cw.addEventListener("pointermove", e => { if (cx0 === null) return; const d = Math.round((e.clientX - cx0) / 22); if (d) turned = true; if (turned) game.setCrawlSpeed(cs0 + d); });
  cw.addEventListener("pointerup", e => {
    if (cx0 === null) return; cx0 = null;
    if (turned) return;
    const r = cw.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, top = (e.clientY - r.top) / r.height < 0.42;
    if (top && u < 0.3) game.setCrawlSpeed(0); else if (top && u > 0.7) game.setCrawlSpeed(2); else if (top && (e.clientY - r.top) / r.height < 0.2) game.setCrawlSpeed(1); else game.toggleCrawl();
  });
  cw.addEventListener("pointercancel", () => { cx0 = null; });
  cw.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { game.toggleCrawl(); e.preventDefault(); } else if (e.key === "ArrowLeft") game.setCrawlSpeed(v.crawlSpeed - 1); else if (e.key === "ArrowRight") game.setCrawlSpeed(v.crawlSpeed + 1); });
  // --- terrain response
  const terr = document.createElement("div"); terr.className = "d-terr"; terr.setAttribute("role", "radiogroup"); terr.setAttribute("aria-label", "Terrain response");
  const modes = {};
  MODES.forEach(m => {
    const b = btn("d-mode", m.name, m.matches.length ? "For " + m.matches.map(t => TERRAIN_NAMES[t].toLowerCase()).join(" and ") : "Let the rig decide"), k = svg(72, 46, b);
    b.setAttribute("role", "radio");
    s("circle", { cx: 36, cy: 16, r: 13, class: "terr-ring" }, k);
    s("path", { d: ICON[m.id], class: "terr-ic", transform: "translate(36,16) scale(.6)" }, k);
    txt(k, 36, 40, m.name.toUpperCase(), "terr-lbl");
    b.onclick = () => game.setMode(m.id); terr.append(b); modes[m.id] = b;
  });
  // Only what the rig has goes on the plate, and the columns are sized for what is there (a hero key is 0.68 of a unit)
  const nHero = heroes.children.length, parts = [], cols = [];
  if (kit.ranges.length > 1) { parts.push(tc); cols.push(".82fr"); }
  if (!game.rig.tracks) { parts.push(tp); cols.push("1fr"); }      // (a tank has no tires to let down)
  if (nHero) { heroes.style.gridTemplateColumns = "repeat(" + nHero + ", 1fr)"; parts.push(heroes); cols.push((nHero * 0.675).toFixed(2) + "fr"); }
  if (kit.crawl) { parts.push(cw); cols.push(".86fr"); }
  if (kit.modes) parts.push(terr);
  el.append(...parts); el.classList.toggle("bare", !parts.length);
  if (kit.stock) {
    el.classList.add("stock"); el.classList.toggle("no-terr", !kit.modes);
    el.style.gridTemplateColumns = cols.join(" ") + " 26px"; el.style.setProperty("--dash-cols", cols.length);
    const used = cols.reduce((a, c) => a + parseFloat(c), 0); el.style.setProperty("--dash-fill", Math.min(1, used / 5.38).toFixed(3));      // how much of the full plate's width is in use
  }

  return {
    el,
    sync() {
      const p = GATE[v.tc]; knob.setAttribute("transform", `translate(${p[0]},${p[1]})`); knob.style.transform = `translate(${p[0]}px,${p[1]}px)`; knobTxt.textContent = v.tc;
      for (const id in lbl) lbl[id].classList.toggle("cur", v.tc === id);
      tc.setAttribute("aria-label", "Transfer case, " + v.tc);
      const P = PRESSURES[v.pressure]; needle.style.transform = `rotate(${NEEDLE[v.pressure]}deg)`; psi.textContent = P.psi + " PSI";
      tp.setAttribute("aria-label", `Tire pressure ${P.psi} psi, ${P.name}. Tap to change.`);
      [[fl, v.frontLock, !v.canLock(true)], [rl, v.rearLock, false], [sw, v.sway, !kit.swayAuto && v.tc === "2H"], [ta, v.turnAssist, v.tc === "2H" || v.frontLock || v.rearLock]].forEach(([b, on, locked]) => {
        if (!b) return;
        b.setAttribute("aria-pressed", !!on); b.classList.toggle("locked", locked && !on);
      });
      ring.style.transform = `rotate(${CA[v.crawlSpeed]}deg)`;
      cw.setAttribute("aria-pressed", !!v.crawl); cw.classList.toggle("locked", !v.crawlOK());
      cst.textContent = v.crawl ? "ON" : "OFF";
      cl.forEach((t, i) => t.classList.toggle("cur", v.crawl && i === v.crawlSpeed));
      segs.forEach((g, i) => g.classList.toggle("lit", v.crawl && i <= [0, 2, 3][v.crawlSpeed]));
      cw.setAttribute("aria-label", `${crawlName} ${v.crawl ? "on, " + ["low", "medium", "high"][v.crawlSpeed] : "off"}`);
      for (const id in modes) modes[id].setAttribute("aria-checked", v.mode === id);
    }
  };
}
