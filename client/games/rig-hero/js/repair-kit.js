// What the driver mends the rig with (owner, 2027-01-01: "improve the repair animation? Probably actually have some tools and such?"): the tools, which
// of them each job takes, and how each is held and worked. js/mechanic.js has the figure and asks for a job's tool every
// frame; js/harm.js has the jobs and their times, which nothing here changes. It only shows.
//
// A tool is drawn with its working end at 0, its handle towards whoever holds it (+z) and up as +y. `MOVES` puts it in
// place in the figure's own axes (facing -z, from the hips) and says where each fist goes: [the spot, which way the thumb points].
import * as THREE from "../vendor/three.module.min.js";
import { Bits } from "./bits.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const STEEL = "#b9bec4", DARK = "#24262a", RED = "#a3201a", AMBER = "#e0951f", RUBBER = "#17181a", CYL = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), ALONG = Math.PI / 2;      // (ALONG: a cylinder laid along z)

// ---------------------------------------------------------------------------------------------------- the tools
// Each is drawn into two lots, bare metal and everything else, so a tool is two draw calls at most.
const DRAW = {
  toolbox(m, p) { for (const k of [-1, 1]) { p.box(0.008, 0.15, 0.42, RED, k * 0.096, 0.085, 0); p.box(0.2, 0.15, 0.008, RED, 0, 0.085, k * 0.206); m.box(0.012, 0.006, 0.424, STEEL, k * 0.096, 0.162, 0); m.box(0.204, 0.006, 0.012, STEEL, 0, 0.162, k * 0.206); } p.box(0.206, 0.018, 0.426, DARK, 0, 0.012, 0); for (const z of [-0.12, 0.12]) m.box(0.012, 0.04, 0.03, STEEL, 0.104, 0.15, z); },
  lid(m, p) { p.box(0.2, 0.05, 0.42, RED, 0.1, 0.025, 0); for (const z of [-0.09, 0.09]) m.box(0.014, 0.05, 0.014, STEEL, 0.1, 0.07, z); p.add(CYL(0.013, 0.013, 0.2), DARK, 0.1, 0.095, 0, ALONG); },      // (hinged at x = 0)
  tray(m, p) { p.box(0.184, 0.01, 0.4, DARK, 0, 0.118, 0); for (let i = 0; i < 5; i++) m.add(CYL(0.009 + i * 0.0015, 0.009 + i * 0.0015, 0.03, 8), STEEL, -0.055, 0.15, -0.14 + i * 0.045); m.add(CYL(0.007, 0.007, 0.26, 8), STEEL, 0.01, 0.145, 0.02, ALONG, 0.1); p.add(CYL(0.014, 0.014, 0.1, 8), AMBER, 0.05, 0.148, -0.1, ALONG); m.add(CYL(0.005, 0.005, 0.14, 8), STEEL, 0.05, 0.148, 0.01, ALONG); },
  ratchet(m, p) { m.add(CYL(0.017, 0.015, 0.04), STEEL, 0, 0.02, 0); m.add(CYL(0.008, 0.008, 0.08, 8), STEEL, 0, 0.07, 0); m.add(CYL(0.024, 0.024, 0.026, 18), STEEL, 0, 0.115, 0); m.add(CYL(0.0085, 0.0085, 0.13, 10), STEEL, 0, 0.115, 0.08, ALONG); p.add(CYL(0.016, 0.014, 0.13, 12), DARK, 0, 0.115, 0.205, ALONG); p.add(CYL(0.0165, 0.0165, 0.012, 12), RED, 0, 0.115, 0.145, ALONG); },
  wrench(m) { m.box(0.05, 0.016, 0.05, STEEL, 0, 0, 0.045); m.box(0.016, 0.016, 0.045, STEEL, -0.021, 0, 0.005); m.box(0.016, 0.016, 0.045, STEEL, 0.021, 0, 0.005); m.add(CYL(0.012, 0.012, 0.018, 10), DARK, 0.018, 0, 0.055); m.box(0.026, 0.011, 0.27, STEEL, 0, 0, 0.2); m.add(CYL(0.019, 0.019, 0.011, 16), STEEL, 0, 0, 0.335); },
  driver(m, p) { m.add(CYL(0.005, 0.005, 0.07, 6), STEEL, 0, 0, 0.035, ALONG); m.add(CYL(0.018, 0.011, 0.03, 12), DARK, 0, 0, 0.08, ALONG); p.add(CYL(0.033, 0.027, 0.06, 16), DARK, 0, 0, 0.12, ALONG); p.add(CYL(0.034, 0.034, 0.09, 16), AMBER, 0, 0, 0.19, ALONG); p.add(CYL(0.026, 0.033, 0.016, 16), DARK, 0, 0, 0.242, ALONG); p.box(0.034, 0.12, 0.046, DARK, 0, -0.082, 0.2, 0.12); p.box(0.012, 0.03, 0.014, RED, 0, -0.045, 0.17); p.box(0.066, 0.045, 0.1, AMBER, 0, -0.155, 0.2); p.box(0.068, 0.014, 0.102, DARK, 0, -0.176, 0.2); },
  screwdriver(m, p) { m.add(CYL(0.0045, 0.0045, 0.15, 8), STEEL, 0, 0, 0.075, ALONG); p.add(CYL(0.016, 0.013, 0.1, 8), RED, 0, 0, 0.2, ALONG); p.add(CYL(0.017, 0.017, 0.014, 8), DARK, 0, 0, 0.15, ALONG); },
  hammer(m, p) { m.add(CYL(0.019, 0.019, 0.03, 14), STEEL, 0, 0, 0.015, ALONG); m.add(CYL(0.011, 0.011, 0.07, 10), STEEL, 0, 0, 0.06, ALONG); m.add(CYL(0.008, 0.019, 0.045, 10), STEEL, 0, 0, 0.115, ALONG); p.add(CYL(0.011, 0.014, 0.28, 10), "#9a6a3c", 0, -0.135, 0.06); p.add(CYL(0.0155, 0.0155, 0.1, 10), DARK, 0, -0.23, 0.06); },
  dolly(m) { m.box(0.07, 0.045, 0.05, STEEL, 0, 0, 0); },
  cross(m) { m.add(CYL(0.009, 0.009, 0.4, 10), STEEL, 0, 0, 0.2); m.add(CYL(0.009, 0.009, 0.4, 10), STEEL, 0, 0, 0.2, 0, 0, ALONG); m.add(CYL(0.009, 0.009, 0.2, 10), STEEL, 0, 0, 0.1, ALONG); m.add(CYL(0.016, 0.016, 0.04, 12), DARK, 0, 0, 0.02, ALONG); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m.add(CYL(0.015, 0.015, 0.035, 12), DARK, x * 0.2, y * 0.2, 0.2, 0, 0, x ? ALONG : 0); },
  oil(m, p) { jug(p, "#1d2024", AMBER); }, coolant(m, p) { jug(p, "#dfe4e2", "#2f9a58"); },
  bottle(m, p) { p.add(CYL(0.062, 0.062, 0.36, 20), "#c01d17", 0, 0, 0); p.add(new THREE.SphereGeometry(0.062, 20, 10, 0, Math.PI * 2, 0, ALONG).scale(1, 0.7, 1), "#c01d17", 0, 0.18, 0); p.add(CYL(0.0625, 0.0625, 0.1, 20), "#e8e4d8", 0, 0.02, 0); m.add(CYL(0.018, 0.018, 0.05, 10), STEEL, 0, 0.24, 0); p.box(0.022, 0.014, 0.14, DARK, 0, 0.272, 0.02); p.box(0.02, 0.01, 0.12, DARK, 0, 0.298, 0.015, -0.12); },
  horn(m, p) { p.add(CYL(0.014, 0.034, 0.13, 14), RUBBER, 0, 0, 0.065, ALONG); p.add(CYL(0.012, 0.012, 0.1, 10), RUBBER, 0, 0, 0.175, ALONG); },
  rag(m, p) { p.add(new THREE.SphereGeometry(0.075, 14, 8).scale(1.1, 0.95, 0.26), "#c9584a", 0, 0, 0.018); p.box(0.07, 0.07, 0.012, "#d4695a", 0.045, -0.07, 0.022, 0.2, 0.1, 0.5); p.box(0.06, 0.06, 0.012, "#b94b3f", -0.05, -0.065, 0.024, 0.25, -0.1, -0.3); },
  gauge(m, p) { m.add(CYL(0.008, 0.008, 0.06, 8), STEEL, 0, 0, 0.03, ALONG); p.add(CYL(0.016, 0.016, 0.12, 10), RUBBER, 0, 0, 0.12, ALONG); p.add(CYL(0.032, 0.032, 0.022, 20), DARK, 0, 0.05, 0.1, ALONG); p.add(CYL(0.027, 0.027, 0.004, 20), "#f0ead8", 0, 0.05, 0.1125, ALONG); p.box(0.003, 0.022, 0.003, RED, 0.005, 0.056, 0.1155, 0, 0, -0.5); },
  pump(m, p) { p.box(0.2, 0.13, 0.3, AMBER, 0, 0.085, 0); p.box(0.21, 0.03, 0.31, DARK, 0, 0.03, 0); m.add(CYL(0.045, 0.045, 0.24, 16), STEEL, 0, 0.195, 0, ALONG); for (const z of [-0.1, 0.1]) p.add(CYL(0.008, 0.008, 0.09, 8), DARK, 0, 0.27, z); p.add(CYL(0.012, 0.012, 0.22, 10), DARK, 0, 0.315, 0, ALONG); p.add(CYL(0.025, 0.025, 0.01, 16), "#f0ead8", 0.103, 0.1, 0.06, 0, 0, ALONG); },
  foot(m, p) { p.box(0.19, 0.02, 0.13, RED, 0, 0.01, 0); p.box(0.07, 0.05, 0.05, RED, 0, 0.04, 0); },
  post(m, p) { p.box(0.018, 1, 0.042, "#3a3d42", 0, 0.5, 0); for (let i = 1; i < 20; i++) m.box(0.0195, 0.012, 0.016, "#0b0c0d", 0, i * 0.05, 0); },      // (a metre of it; stretched to what the rig needs)
  carriage(m, p) { p.box(0.05, 0.13, 0.075, RED, 0, 0, 0); p.box(0.06, 0.028, 0.15, RED, 0, 0.03, -0.1); m.add(CYL(0.009, 0.009, 0.07, 10), STEEL, 0, 0, 0.03, 0, 0, ALONG); },      // its nose goes under the rig (-z)
  lever(m, p) { m.add(CYL(0.014, 0.014, 0.62, 12), STEEL, 0, 0, 0.31, ALONG); p.add(CYL(0.018, 0.018, 0.13, 12), RUBBER, 0, 0, 0.57, ALONG); },
};
function jug(p, body, cap) { p.box(0.1, 0.19, 0.15, body, 0, -0.165, 0.03); p.add(CYL(0.018, 0.05, 0.05, 12), body, 0, -0.05, 0); p.add(CYL(0.02, 0.02, 0.022, 12), cap, 0, -0.012, 0); p.box(0.104, 0.09, 0.1, cap, 0, -0.18, 0.03); for (const [y, z, h, d] of [[-0.095, 0.145, 0.018, 0.07], [-0.2, 0.145, 0.018, 0.07], [-0.148, 0.175, 0.12, 0.022]]) p.box(0.026, h, d, body, 0, y, z); }

// ---------------------------------------------------------------------------------------------------- what each job takes
// [until how far through the job, which tool]
export function plan(id, { burning = false, ev = false, tracks = false } = {}) {
  if (id === "engine") { const o = ev ? [[0.6, "driver"], [1, "screwdriver"]] : [[0.66, "ratchet"], [1, "oil"]]; return burning ? [[0.28, "spray"], [ev ? 0.7 : 0.72, o[0][1]], o[1]] : o; }
  if (id === "wheel") return tracks ? [[1, "hammer"]] : [[0.32, "jack"], [0.62, "mount"], [1, "cross"]];
  return { radiator: [[0.3, "screwdriver"], [1, "coolant"]], gearbox: [[1, "under"]], steering: [[1, "wrench"]], tire: tracks ? [[1, "driver"]] : [[1, "gauge"]], weapons: [[0.45, "screwdriver"], [1, "driver"]], panel: [[1, "driver"]], body: [[0.78, "hammer"], [1, "rag"]] }[id] || [[1, "ratchet"]];
}
export const stepOf = (steps, p) => { let a = 0; for (const [b, tool] of steps) { if (p < b || b >= 1) return { tool, u: clamp((p - a) / (b - a), 0, 1) }; a = b; } return { tool: "ratchet", u: 0 }; };

// ---------------------------------------------------------------------------------------------------- how each is worked
// k: the kit · T: what is being worked on, [x, y, z] · u: how far through this tool's part · t: seconds. Gives back { R, L: where the fists go, far: how
// much nearer the hands are than T, up: and higher }. `beat(n, sound)` is told where a move is, and makes its sound once each time n goes up by one.
const F = [0, 0, -1], UP = [0, 1, 0], IN = [1, 0, 0], ARC = { ratchet: { far: 0.2, up: 0.11 }, under: { far: 0.14, up: 0 }, wrench: { far: 0.3, up: 0 }, driver: { far: 0.2, up: -0.06 }, screwdriver: { far: 0.2, up: 0 }, hammer: { far: 0.06, up: -0.2 }, cross: { far: 0.2, up: 0 }, oil: { far: 0.12, up: 0.2 }, coolant: { far: 0.12, up: 0.2 }, spray: { far: 0.62, up: 0.1 }, gauge: { far: 0.12, up: 0 }, rag: { far: 0.03, up: 0 }, mount: { far: 0.2, up: 0 }, jack: { far: 0, up: 0 } };
export const reachOf = tool => ARC[tool];
const pour = name => (k, T, u, t, beat) => {
  const o = k.show(name), tip = smooth(u / 0.18) * (1 - smooth((u - 0.88) / 0.12)), a = -2.05 * tip - 0.06 * Math.sin(t * 7) * tip; o.position.set(T[0] + 0.02, T[1] + 0.13 + 0.1 * (1 - tip), T[2] + 0.04 + 0.1 * (1 - tip)); o.rotation.set(a, 0, 0);
  const flows = tip > 0.85; k.stream(flows, name, o.position, T); if (flows) beat(t * 5, "glug"); return { R: [o, [0, -0.148, 0.175], UP], L: [o, [-0.05, -0.2, 0.03], [0, 0, -1]] };
};
const MOVES = {
  ratchet(k, T, u, t, beat) { const o = k.show("ratchet"), s = t * 8.5; o.position.set(...T); o.rotation.set(0, 0.25 + 0.5 * Math.sin(s), 0); if (Math.cos(s) > 0) beat(t * 22, "click"); return { R: [o, [0, 0.115, 0.205], F], L: [o, [-0.01, 0.125, 0.0], IN] }; },
  under(k, T, u, t, beat) { const o = k.show("ratchet"), s = t * 8.5; o.position.set(...T); o.rotation.set(ALONG, 0, 0); o.rotateY(0.75 + 0.45 * Math.sin(s)); if (Math.cos(s) > 0) beat(t * 22, "click"); return { R: [o, [0, 0.115, 0.205], F], L: [o, [-0.01, 0.13, 0.0], IN] }; },
  wrench(k, T, u, t, beat) { const o = k.show("wrench"), s = t * 5, pull = Math.sin(s) > 0 ? 1 : 0; o.position.set(...T); o.rotation.set(0.1 + 0.3 * Math.sin(s), 0, ALONG); if (pull) beat(s / 6.28 + 0.5, "creak"); return { R: [o, [0, 0, 0.29], F], L: [o, [0, 0, 0.17], F] }; },
  driver(k, T, u, t, beat) { const o = k.show("driver"), on = t * 1.9 % 1 < 0.68, z = on ? Math.sin(t * 190) * 0.0015 : 0.035 * Math.sin(((t * 1.9 % 1) - 0.68) / 0.32 * Math.PI), spot = Math.floor(t * 1.9) % 3 - 1; o.position.set(T[0] + spot * 0.07 + 0.05, T[1], T[2] + z); o.rotation.set(0, 0, 0); if (on) beat(Math.floor(t * 1.9), "whirr"); if (on) k.spark(o.position, 0.05); return { R: [o, [0, -0.085, 0.2], UP], L: [null, [T[0] - 0.2, T[1] - 0.02, T[2] + 0.05], UP] }; },
  screwdriver(k, T, u, t, beat) { const o = k.show("screwdriver"); o.position.set(T[0] + 0.03, T[1], T[2]); o.rotation.set(0.12, 0.1, 1.1 * Math.sin(t * 7)); beat(t * 7 / 6.28, "click"); return { R: [o, [0, 0, 0.2], F], L: [null, [T[0] - 0.13, T[1] - 0.03, T[2] + 0.06], UP] }; },
  hammer(k, T, u, t, beat) {      // drawn back slowly, and down fast; the other hand holds a block to the metal
    const o = k.show("hammer"), n = t * 2.9, s = n % 1, back = s < 0.62 ? smooth(s / 0.62) : 1 - smooth((s - 0.62) / 0.2), x = T[0] + 0.1 * Math.sin(Math.floor(n) * 2.1) + 0.04, y = T[1] + 0.05 * Math.sin(Math.floor(n) * 3.7), a = back * 0.95, gy = -0.23, gz = 0.06;
    o.rotation.set(a, 0, 0); o.position.set(x, y + gy - (gy * Math.cos(a) - gz * Math.sin(a)), T[2] + gz - (gy * Math.sin(a) + gz * Math.cos(a)) + back * 0.07); if (beat(n + 0.2, "tink")) k.spark([x, y, T[2] + 0.02], 1);
    const d = k.show("dolly"); d.position.set(T[0] - 0.17, T[1] + 0.03, T[2] + 0.03); d.rotation.set(0, 0.1, 0); return { R: [o, [0, -0.23, 0.06], UP], L: [d, [0, 0, 0.03], IN] }; },
  // A cross wrench looks the same every quarter turn: the hands pull it a quarter round, then take the next two arms.
  cross(k, T, u, t, beat) { const o = k.show("cross"), n = t * 2.3, s = n % 1, q = smooth(s / 0.72), a = 0.78 - 1.57 * (s < 0.72 ? q : 1 - smooth((s - 0.72) / 0.28)); o.position.set(...T); o.rotation.set(0, 0, -(Math.floor(n) + q) * ALONG + 0.78); beat(n, "click"); beat(n + 0.5, "creak"); const c = Math.cos(a) * 0.15, h = Math.sin(a) * 0.15; return { R: [null, [T[0] + c, T[1] + h, T[2] + 0.2], [-c, -h, 0.02]], L: [null, [T[0] - c, T[1] - h, T[2] + 0.2], [c, h, 0.02]] }; },
  oil: pour("oil"), coolant: pour("coolant"),
  spray(k, T, u, t, beat) {      // the fire first
    const b = k.show("bottle"), o = k.show("horn"), a = 0.16 * Math.sin(t * 6); b.position.set(0.2, -0.02, -0.27); b.rotation.set(0.06, 0, 0.05); o.position.set(-0.07, 0.2, -0.56); o.rotation.set(Math.atan2(T[1] - 0.2, Math.max(0.2, -T[2] - 0.56)) * 0.8, a, 0); k.hose(o, [0, 0, 0.22], b, [0, 0.24, 0]); k.spray(o, T); beat(t * 6, "hiss"); return { R: [b, [0, 0.285, 0.03], F], L: [o, [0, 0, 0.17], F] }; },
  gauge(k, T, u, t, beat) { const o = k.show("gauge"); o.position.set(...T); o.rotation.set(0.15, 0.12, 0); beat(t * 9, "pump"); return { R: [o, [0, 0, 0.12], F], L: [null, [T[0] - 0.13, T[1] + 0.13, T[2] + 0.05], UP] }; },
  rag(k, T, u, t) { const o = k.show("rag"), a = t * 9; o.position.set(T[0] + 0.05 + 0.11 * Math.cos(a), T[1] + 0.09 * Math.sin(a), T[2]); o.rotation.set(0, 0, 0.3 * Math.sin(a)); return { R: [o, [0, 0, 0.035], UP], L: [null, [T[0] - 0.24, T[1] - 0.05, T[2] + 0.05], UP] }; },
};
export const work = (k, tool, T, u, t, beat) => MOVES[tool](k, T, u, t, beat);

// ---------------------------------------------------------------------------------------------------- the kit itself
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
export class Kit {
  // held: what is in the figure's hands hangs here. ground: and here what stands on the ground.
  constructor(held, ground, { sound = null, parts = null, shadow = true } = {}) {
    this.g = new THREE.Group(); this.g.name = "Tools"; held.add(this.g); this.w = new THREE.Group(); this.w.name = "Tools on the ground"; ground.add(this.w); this.sound = sound; this.parts = parts; this.shadow = shadow; this.made = {}; this.used = new Set(); this.beats = {};
    this.steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.72 }); this.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }); this.steel.name = "Tool steel"; this.paint.name = "Tool";
  }
  make(name, parent) {
    const o = new THREE.Group(), m = new Bits(), p = new Bits(); DRAW[name](m, p); o.name = name; for (const [b, mat] of [[m, this.steel], [p, this.paint]]) if (b.p.length) { const q = b.mesh(mat); q.castShadow = q.receiveShadow = this.shadow; o.add(q); } parent.add(o); return this.made[name] = o;
  }
  show(name, parent = this.g) { const o = this.made[name] || this.make(name, parent); this.used.add(name); o.visible = true; return o; }
  // Around each frame's work: what was not asked for in it is put away.
  begin() { this.used.clear(); this.flow = false; this.hosed = false; }
  end() { for (const n in this.made) if (!this.used.has(n)) this.made[n].visible = false; if (this.water) this.water.visible = this.flow; if (this.pipe) this.pipe.visible = this.hosed; }
  beat(n, what) { const i = Math.floor(n), was = this.beats[what]; if (was === i) return false; this.beats[what] = i; if (was !== undefined && this.sound) this.sound(what); return was !== undefined; }
  stream(on, name, from, T) {
    if (!on) return; this.flow = true; if (!this.water) { this.water = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0035, 1, 8), new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0 })); this.g.add(this.water); }
    this.water.material.color.set(name === "oil" ? "#9a5a12" : "#3fd17c"); const h = Math.max(0.03, from.y - T[1]); this.water.scale.set(1, h, 1); this.water.position.set(from.x, from.y - h / 2, from.z - 0.012);
  }
  // A hose between a spot on one thing and a spot on another, sagging; drawn again only when an end has moved.
  hose(a, pa, b, pb, parent = this.g, sag = 0.12) {
    a.updateMatrix(); b.updateMatrix(); A.set(...pa).applyMatrix4(a.matrix); B.set(...pb).applyMatrix4(b.matrix); this.line(A, B, parent, sag);
  }
  line(a, b, parent, sag, floor = -Infinity) {
    this.hosed = true; const w = this._ends ||= [V(9, 9, 9), V(9, 9, 9)]; if (this.pipe && this.pipe.parent === parent && w[0].distanceTo(a) + w[1].distanceTo(b) < 0.012) return; w[0].copy(a); w[1].copy(b);
    const at = (x, q) => { C.lerpVectors(a, b, x); return q.set(C.x, Math.max(floor, C.y - sag * 4 * x * (1 - x)), C.z); }, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.2, 0.4, 0.6, 0.8, 1].map(x => at(x, V(0, 0, 0)))), 16, 0.008, 6);
    if (!this.pipe) { this.pipe = new THREE.Mesh(g, this.rubber = new THREE.MeshStandardMaterial({ color: RUBBER, roughness: 0.8 })); this.pipe.castShadow = this.shadow; this.pipe.frustumCulled = false; } else { this.pipe.geometry.dispose(); this.pipe.geometry = g; } parent.add(this.pipe);
  }
  spark(at, k) { if (!this.parts || Math.random() > k) return; A.set(at.x ?? at[0], at.y ?? at[1], at.z ?? at[2]).applyMatrix4(this.g.matrixWorld); for (let i = 0; i < (k > 0.5 ? 3 : 1); i++) { const R = () => Math.random() - 0.5; this.parts.emit(A.x, A.y, A.z, R() * 3, 0.6 + Math.random() * 1.6, R() * 3, 1, 0.75, 0.35, 1, 0.02 + Math.random() * 0.02, 0.18 + Math.random() * 0.2, 9.8, 0); } }
  spray(horn, T) { if (!this.parts) return; this.g.updateWorldMatrix(true, false); horn.updateMatrixWorld(); A.setFromMatrixPosition(horn.matrixWorld); B.set(...T).applyMatrix4(this.g.matrixWorld).sub(A).normalize(); for (let i = 0; i < 2; i++) { const s = 2.2 + Math.random() * 1.6, R = () => (Math.random() - 0.5) * 0.7; this.parts.emit(A.x, A.y, A.z, B.x * s + R(), B.y * s + R() + 0.3, B.z * s + R(), 0.9, 0.92, 0.94, 0.5, 0.09, 0.55 + Math.random() * 0.4, 0.3, 0.9); } }

  // ---- what stands on the ground. `at`: world [x, y, z]; yaw: which way its -z points
  box(x, y, z, yaw, open) { const o = this.show("toolbox", this.w), l = this.lidOn(o); o.position.set(x, y, z); o.rotation.set(0, yaw, 0); l.rotation.z = open * 1.9; return o; }
  lidOn(o) { if (!this.lid) { this.make("tray", o); this.lid = this.make("lid", o); this.lid.position.set(-0.1, 0.165, 0); } this.show("tray"); return this.show("lid"); }
  compressor(x, y, z, yaw) { const o = this.show("pump", this.w); o.position.set(x, y + 0.002 * Math.sin(performance.now() * 0.09), z); o.rotation.set(0, yaw, 0); return o; }
  // A farm jack beside the rig: its foot on the ground, its nose under the sill (`high` over the ground), pumped by its lever at `a`.
  jack(x, y, z, yaw, high, a) {
    const long = Math.max(1.05, high + 0.5), f = this.show("foot", this.w), p = this.show("post", this.w), c = this.show("carriage", this.w), l = this.show("lever", this.w); for (const o of [f, p, c, l]) { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); } p.position.y += 0.02; p.scale.y = long; c.position.y += high - 0.045; l.position.y += high - 0.045; l.position.x += Math.sin(yaw) * 0.03; l.position.z += Math.cos(yaw) * 0.03; l.rotateX(-a); l.updateMatrix(); return l;
  }
  dispose() { for (const n in this.made) this.made[n].traverse(o => o.geometry && o.geometry.dispose()); for (const o of [this.water, this.pipe]) if (o) { o.geometry.dispose(); o.material.dispose(); } this.steel.dispose(); this.paint.dispose(); this.g.removeFromParent(); this.w.removeFromParent(); }
}

// ---------------------------------------------------------------------------------------------------- what they sound like
// Small sounds made on the spot from the game's own noise, a little quieter than the knocks the repair had before.
const NOTE = { click: [["tone", 2100, 1500, 0.018, 0.035]], tink: [["tone", 1850, 1700, 0.16, 0.07], ["tone", 3120, 2900, 0.1, 0.035], ["noise", 1400, 2, 0.05, 0.12]], creak: [["noise", 620, 9, 0.16, 0.09]], glug: [["tone", 190, 330, 0.07, 0.05]], hiss: [["noise", 4200, 0.6, 0.24, 0.07]], pump: [["tone", 92, 78, 0.06, 0.07], ["noise", 900, 1.5, 0.05, 0.03]], clank: [["noise", 1100, 2.5, 0.09, 0.2], ["tone", 260, 170, 0.1, 0.09]] };
export function toolSound(s, what) {
  const c = s && s.ctx; if (!c || !s.master || !s.buf || c.state !== "running" || s.on === false) return; const t = c.currentTime;
  const out = (src, len, v) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0006, t + len); src.connect(g); g.connect(s.master); };
  if (what === "whirr") { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), m = c.createOscillator(), mg = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(330, t + 0.07); f.type = "bandpass"; f.frequency.value = 1300; f.Q.value = 0.8; m.type = "square"; m.frequency.value = 42; mg.gain.value = 0.035; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.03); g.gain.setValueAtTime(0.06, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + 0.36); m.connect(mg); mg.connect(g.gain); o.connect(f); f.connect(g); g.connect(s.master); o.start(t); m.start(t); o.stop(t + 0.37); m.stop(t + 0.3); return; }
  for (const [kind, a, b, len, v] of NOTE[what] || []) { const d = 0.94 + Math.random() * 0.12; if (kind === "tone") { const o = c.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(a * d, t); o.frequency.exponentialRampToValueAtTime(b * d, t + len); out(o, len, v); o.start(t); o.stop(t + len + 0.02); } else { const n = c.createBufferSource(), f = c.createBiquadFilter(); n.buffer = s.buf; f.type = "bandpass"; f.frequency.value = a * d; f.Q.value = b; n.connect(f); out(f, len, v); n.start(t, Math.random() * 0.8); n.stop(t + len + 0.02); } }
}
