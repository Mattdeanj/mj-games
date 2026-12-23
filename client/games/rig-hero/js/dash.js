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
const GATE = { "2H": [24, 22], "4H": [60, 31], "4L": [96, 40] };
const NEEDLE = [50, 0, -42, -64];      // degrees for 35, 20, 12 and 8 psi

export function buildDash(game) {
  const v = game.veh, el = document.createElement("div");
  el.className = "dash"; el.setAttribute("role", "group"); el.setAttribute("aria-label", "Rig controls");
  // --- transfer case: a lever in a gate
  const tc = document.createElement("div"); tc.className = "d-tc plate"; tc.setAttribute("role", "radiogroup"); tc.setAttribute("aria-label", "Transfer case");
  const g = svg(120, 62, tc), slot = "M24 22H52Q60 22 60 30V32Q60 40 68 40H96";
  s("path", { d: slot, class: "tc-chamfer" }, g); s("path", { d: slot, class: "tc-slot" }, g);
  const lbl = { "2H": txt(g, 24, 53, "2H", "tc-lbl"), "4H": txt(g, 60, 12, "4H", "tc-lbl"), "4L": txt(g, 96, 22, "4L", "tc-lbl") };
  const knob = s("g", { class: "tc-knob" }, g);
  s("ellipse", { cx: 2, cy: 4, rx: 14, ry: 13, class: "tc-shadow" }, knob); s("circle", { r: 13.5, class: "tc-collar" }, knob); s("circle", { r: 10.5, class: "tc-ball" }, knob);
  const knobTxt = txt(knob, 0, 4, "4H", "tc-knob-txt");
  const tcHit = {};
  [["2H", "Two-wheel drive: rear wheels only"], ["4H", "Four-wheel drive, high range"], ["4L", "Four-wheel drive, low range: slow, with far more pulling force"]].forEach(([id, tip]) => {
    const b = btn("d-hit", id, tip); b.setAttribute("role", "radio"); b.onclick = () => game.setTC(id); tc.append(b); tcHit[id] = b;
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
  // --- lockers and sway bar: rocker switches with a lamp
  const rocker = (id, label, name, tip, fn) => {
    const b = btn("d-sw", name, tip), r = svg(56, 62, b);
    s("rect", { x: 18, y: 6, width: 20, height: 4.5, rx: 2.2, class: "sw-led" }, r);
    const lever = s("g", { class: "sw-lever" }, r);
    s("path", { d: "M9 20v14M47 20v14", class: "sw-bat" }, lever);
    if (id === "sway") { s("path", { d: "M9 27H26", class: "sw-bat sway-left" }, lever); s("path", { d: "M47 27H30", class: "sw-bat sway-right" }, lever); }
    else { s("path", { d: "M9 27H21M35 27H47", class: "sw-bat" }, lever); s("circle", { cx: 28, cy: 27, r: 7, class: "sw-pivot" }, lever); s("path", { d: "M24.5 23.5l7 7M24.5 30.5l7-7", class: "sw-pivot sw-cross" }, lever); }
    txt(r, 28, 49, label, "sw-lbl"); const st = txt(r, 28, 59, "", "sw-state");
    b.setAttribute("aria-pressed", "false"); b.onclick = fn; b._state = st;
    return b;
  };
  const fl = rocker("front", "FRONT", "Front locker", "Front locker: both front wheels turn together", () => game.toggleLock("front"));
  const rl = rocker("rear", "REAR", "Rear locker", "Rear locker: both rear wheels turn together", () => game.toggleLock("rear"));
  const sw = rocker("sway", "SWAY", "Sway bar disconnect", "Sway bar disconnect: lets the front axle flex so the tyres stay on the ground", () => game.toggleSway());
  // --- trail control: a dial like the one in a Toyota. The centre is ON/OFF; the ring turns from L through M to H.
  // Tap to switch it on or off, slide a thumb across it (or tap either end) to turn the speed ring.
  const crawlName = game.crawlName(), cw = btn("d-crawl", crawlName, crawlName + ": holds a walking pace with your feet off the pedals and brakes any wheel that slips. Needs 4L. Tap for on and off, slide across it for low, medium or high.");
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
  el.append(tc, tp, fl, rl, sw, cw, terr);

  return {
    el,
    sync() {
      const p = GATE[v.tc]; knob.setAttribute("transform", `translate(${p[0]},${p[1]})`); knob.style.transform = `translate(${p[0]}px,${p[1]}px)`; knobTxt.textContent = v.tc;
      for (const id in tcHit) { tcHit[id].setAttribute("aria-checked", v.tc === id); lbl[id].classList.toggle("cur", v.tc === id); }
      const P = PRESSURES[v.pressure]; needle.style.transform = `rotate(${NEEDLE[v.pressure]}deg)`; psi.textContent = P.psi + " PSI";
      tp.setAttribute("aria-label", `Tire pressure ${P.psi} psi, ${P.name}. Tap to change.`);
      const can = v.canLock();
      [[fl, v.frontLock, !can, "LOCKED", "OPEN"], [rl, v.rearLock, !can, "LOCKED", "OPEN"], [sw, v.sway, v.tc === "2H", "FREE", "LINKED"]].forEach(([b, on, locked, a, z]) => {
        b.setAttribute("aria-pressed", !!on); b.classList.toggle("locked", locked && !on); b._state.textContent = on ? a : z;
      });
      ring.style.transform = `rotate(${CA[v.crawlSpeed]}deg)`;
      cw.setAttribute("aria-pressed", !!v.crawl); cw.classList.toggle("locked", v.tc !== "4L");
      cst.textContent = v.crawl ? "ON" : "OFF";
      cl.forEach((t, i) => t.classList.toggle("cur", v.crawl && i === v.crawlSpeed));
      segs.forEach((g, i) => g.classList.toggle("lit", v.crawl && i <= [0, 2, 3][v.crawlSpeed]));
      cw.setAttribute("aria-label", `${crawlName} ${v.crawl ? "on, " + ["low", "medium", "high"][v.crawlSpeed] : "off"}`);
      for (const id in modes) modes[id].setAttribute("aria-checked", v.mode === id);
    }
  };
}
