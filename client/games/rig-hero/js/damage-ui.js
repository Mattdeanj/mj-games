// What a damaged rig looks and sounds like on the screen, the same in the demolition derby (js/derby.js) and with the Damage
// switch on anywhere else (js/harm.js): the little picture of the rig, the smoke, the crunch, and how finely a body is taken apart.
import * as THREE from "../vendor/three.module.min.js";
import { Wreck, Hull } from "./wreck.js";
import { TEAMS } from "./derby-core.js";

const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const SAY = { radiator: "Radiator holed. Go easy on the gas or the engine cooks.", steering: "Steering bent. It pulls to one side now.", weapons: "Your weapons are knocked out.", heat: "Overheating. The engine will not last." };
export const CORNERS = ["Front left", "Front right", "Rear left", "Rear right"];
const FULL = { front: 100, rear: 115, left: 90, right: 90, top: 100 };

// triangles for a body and for each wheel: [yours, somebody else's]; and the longest edge of the metal
const BUDGET = { low: [[14000, 2400], [7000, 1100]], medium: [[70000, 20000], [24000, 8000]], high: [[70000, 20000], [24000, 8000]] }, FOLD = { low: [0.3, 0.42], medium: [0.14, 0.22], high: [0.14, 0.22] };
// The body of a rig, taken apart so it can be wrecked. mine: 1 for the one the driver looks at, 0 for another.
export function takeApart(c, scrap, quality, mine, env) {
  if (c.rig.tracks || c.rig.pod || c.rig.morph) return new Hull(c.rig, c.veh, c.model, scrap); const i = mine ? 0 : 1, [triangles, wheel] = (BUDGET[quality] || BUDGET.medium)[i];
  return new Wreck(c.rig, c.veh, c.model, scrap, { triangles, wheel, merged: !mine || quality === "low", fold: (FOLD[quality] || FOLD.medium)[i], env, engine: c.dmg.eng });
}

// The rig from above: its sides, its wheels, and a dot where the engine is. Returns the parts by name, to be coloured.
export function diagram(bar, eng, beast) {
  if (beast) { bar.innerHTML = '<svg class="d-rig" viewBox="0 0 44 66" aria-hidden="true">' + (beast.bends ? '<rect data-w="0" x="5" y="18" width="7" height="10" rx="3"/><rect data-w="1" x="32" y="18" width="7" height="10" rx="3"/><rect data-w="2" x="5" y="39" width="7" height="10" rx="3"/><rect data-w="3" x="32" y="39" width="7" height="10" rx="3"/>' : '<rect data-w="0" x="5" y="28" width="7" height="14" rx="3"/><rect data-w="1" x="32" y="28" width="7" height="14" rx="3"/><rect data-w="2" x="0" y="0" width="0" height="0"/><rect data-w="3" x="0" y="0" width="0" height="0"/>') + '<path data-s="front" d="M22 1q7 1 6 10l-2 8h-8l-2-8Q15 2 22 1z"/><path data-s="rear" d="M16 47h12l-4 11-2 8-2-8z"/><path data-s="left" d="M17 20q-5 12-2 26h4V20z"/><path data-s="right" d="M27 20q5 12 2 26h-4V20z"/><rect data-s="top" x="20" y="20" width="4" height="26"/><circle data-e="1" cx="22" cy="31" r="3.6"/></svg>'; }
  else
  bar.innerHTML = '<svg class="d-rig" viewBox="0 0 44 66" aria-hidden="true"><rect data-w="0" x="1" y="9" width="6" height="14" rx="2"/><rect data-w="1" x="37" y="9" width="6" height="14" rx="2"/><rect data-w="2" x="1" y="44" width="6" height="14" rx="2"/><rect data-w="3" x="37" y="44" width="6" height="14" rx="2"/><path data-s="front" d="M10 6q12-7 24 0v9H10z"/><path data-s="rear" d="M10 51h24v9q-12 5-24 0z"/><rect data-s="left" x="9" y="17" width="6" height="32"/><rect data-s="right" x="29" y="17" width="6" height="32"/><rect data-s="top" x="17" y="24" width="10" height="25" rx="2"/><circle data-e="1" cx="22" cy="' + (eng === "rear" ? 55 : eng === "floor" ? 37 : 11) + '" r="3.6"/></svg>';
  const svg = {}; for (const e of bar.querySelectorAll("[data-s],[data-w],[data-e]")) svg[e.dataset.s || (e.dataset.w != null ? "w" + e.dataset.w : "engine")] = e; return svg;
}
export const shade = x => x > 0.72 ? "var(--d-ok)" : x > 0.4 ? "var(--d-warn)" : x > 0 ? "var(--d-bad)" : "var(--d-out)";
export function paint(svg, D) {
  for (const s in FULL) svg[s].style.fill = shade(D.side[s] / FULL[s]); for (let i = 0; i < 4; i++) { const w = D.wheels[i], e = svg["w" + i].style; e.fill = w <= 50 ? w <= 0 ? "var(--d-out)" : "var(--d-bad)" : shade(w / 100); e.opacity = w <= 0 ? 0.35 : 1; }
  svg.engine.style.fill = D.dead ? "var(--d-out)" : shade(D.health / 100);
}
// Changes when the picture has to be drawn again.
export const looks = D => Object.values(D.side).map(x => Math.round(x / 6)).join() + "|" + D.wheels.map(x => Math.round(x / 10)).join() + "|" + Math.round(D.health) + "|" + D.faults.join();

// Somebody else's rig: the name over it, with its engine's health under that. c: { name, dmg, veh, said: they are talking, team: the side
// it is on, whose colour the name and the edge then have }
export function plate(c) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 80; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 20; c.cv = cv; drawPlate(c, t); return s;
}
function drawPlate(c, t = c.tag.material.map) {
  const x = c.cv.getContext("2d"), h = c.dmg.health / 100; x.clearRect(0, 0, 256, 80); x.font = "600 34px 'Barlow Condensed', 'Arial Narrow', sans-serif"; const w = Math.min(248, x.measureText(c.name).width + 28), l = 128 - w / 2; x.fillStyle = c.said ? "rgba(255,190,84,.96)" : "rgba(20,18,15,.82)"; x.beginPath(); x.roundRect(l, 2, w, 74, 12); x.fill(); if (c.team) { x.strokeStyle = TEAMS[c.team].css; x.lineWidth = 5; x.beginPath(); x.roundRect(l + 2.5, 4.5, w - 5, 69, 10); x.stroke(); } x.fillStyle = c.said ? "#1b1408" : c.dmg.dead ? "#a59c8c" : c.team ? TEAMS[c.team].css : "#f1e8d6"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(c.dmg.dead ? "OUT" : c.name, 128, 30, 228); x.fillStyle = "rgba(255,255,255,.16)"; x.fillRect(l + 12, 54, w - 24, 11); x.fillStyle = h > 0.72 ? "#8fd07a" : h > 0.4 ? "#ffc65c" : "#ff7a5c"; x.fillRect(l + 12, 54, (w - 24) * h, 11); t.needsUpdate = true; c.shown = Math.round(h * 20);
}
export function setPlate(c, cam) {
  const v = c.veh, h = v.rig.roof - v.cgH + 0.75 + (v.ridden ? 1.8 : 0); c.tag.position.set(v.p[0], v.p[1] + h, v.p[2]); const d = cam.position.distanceTo(c.tag.position), s = Math.max(0.62, Math.min(4, d * 0.052)); c.tag.scale.set(s * 3.2, s, 1); c.tag.material.opacity = Math.min(1, Math.max(0, (d - 3.5) / 3)) * (c.dmg.dead ? 0.55 : 1);
  if (Math.round(c.dmg.health / 5) !== c.shown || !!c.dmg.dead !== !!c.drawn || c.r && !!c.r.talking !== !!c.said) { c.said = !!(c.r && c.r.talking); c.drawn = !!c.dmg.dead; drawPlate(c); }
}

// Steam from a holed radiator, grey smoke from a hurt engine, black smoke and a little fire from a dead one. age: seconds since it died.
export function smoke(g, c, dt, age) {
  const D = c.dmg, P = g.parts; if (!P || c.rig.beast) return; const v = c.veh, r = c.rig, z = D.eng === "rear" ? v.L * 0.36 : -v.L * 0.36, q = g.settings.quality === "low" ? 0.45 : 1; if (D.dead && c.wreck) c.wreck.burn(dt * (age < 14 ? 1 : 0));
  const rate = (D.dead ? age < 16 ? 11 : 2.5 : D.engine < 45 ? 3 + (45 - D.engine) * 0.12 : D.rad <= 0 ? 3 + D.heat * 5 : 0) * q; c.puff = (c.puff || 0) + rate * dt; if (c.puff < 1) return; c.puff -= 1; if (c.puff > 2) c.puff = 0; const a = v.toWorld((Math.random() - 0.5) * r.w * 0.5, r.hood - v.cgH, z + (Math.random() - 0.5) * 0.7, [0, 0, 0]), s = D.dead ? 0.07 : D.rad <= 0 && D.engine > 45 ? 0.82 : 0.34;
  P.emit(a[0], a[1], a[2], v.v[0] * 0.4 + (Math.random() - 0.5) * 0.5, 1.2 + Math.random() * 0.8, v.v[2] * 0.4 + (Math.random() - 0.5) * 0.5, s, s, s * 1.02, D.dead ? 0.55 : 0.4, 0.45 + Math.random() * 0.4, D.dead ? 3 : 1.8, -0.5, 1.1);
  if (D.dead && age < 9 && !CALM) for (let i = 0; i < 2; i++) P.emit(a[0], a[1] - 0.1, a[2], (Math.random() - 0.5) * 0.6, 1 + Math.random(), (Math.random() - 0.5) * 0.6, 1, 0.42 + Math.random() * 0.3, 0.08, 0.8, 0.2 + Math.random() * 0.25, 0.4, -1, 0.4);
}

// Sheet metal folding: a thud and a handful of short bright scrapes, no two alike. k: how hard, 0 to 1. far: metres away.
let last = 0;
export function crunch(s, k, far = 0) {
  const c = s.ctx; if (!c || !s.master || !s.buf || c.state !== "running" || s.on === false) return; const now = c.currentTime; if (now - last < 0.05) return; last = now; const vol = (0.12 + k * 0.6) / (1 + far * 0.09); if (vol < 0.03) return;
  if (k > 0.6) {      // a heavy one is felt under it: a low note that falls away
    const o = c.createOscillator(), g = c.createGain(), v = vol * (k - 0.35) * 1.5; o.frequency.setValueAtTime(92, now); o.frequency.exponentialRampToValueAtTime(34, now + 0.34); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(v, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, now + 0.5); o.connect(g); g.connect(s.master); o.start(now); o.stop(now + 0.55); }
  const n = 2 + Math.round(k * 5); for (let i = 0; i <= n; i++) { const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = now + (i ? Math.random() * (0.08 + k * 0.28) : 0), len = i ? 0.05 + Math.random() * 0.16 : 0.18 + k * 0.2; src.buffer = s.buf; src.playbackRate.value = 0.7 + Math.random() * 0.7; f.type = i ? "bandpass" : "lowpass"; f.frequency.value = i ? 480 + Math.random() * 2600 : 130 + k * 60; f.Q.value = i ? 2 + Math.random() * 5 : 0.7; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (i ? 0.55 : 1.4), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len); src.connect(f); f.connect(g); g.connect(s.master); src.start(t, Math.random() * 0.8); src.stop(t + len + 0.03); }
  }
// Two rigs caught on each other, pulling: metal under strain. k: how hard.
let groaned = 0;
export function groan(s, k, far = 0) {
  const c = s.ctx; if (!c || !s.master || !s.buf || c.state !== "running" || s.on === false) return; const now = c.currentTime; if (now - groaned < 0.28) return; groaned = now; const vol = 0.16 * k / (1 + far * 0.1); if (vol < 0.02) return;
  const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), a = 130 + Math.random() * 120, len = 0.22 + Math.random() * 0.25; o.type = "sawtooth"; o.frequency.setValueAtTime(a, now); o.frequency.linearRampToValueAtTime(a * (0.75 + Math.random() * 0.6), now + len); f.type = "bandpass"; f.frequency.value = 700 + Math.random() * 900; f.Q.value = 7; g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + 0.05); g.gain.exponentialRampToValueAtTime(0.0008, now + len); o.connect(f); f.connect(g); g.connect(s.master); o.start(now); o.stop(now + len + 0.02);
}
