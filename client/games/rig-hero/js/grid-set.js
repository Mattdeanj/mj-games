// Where the racing menu stands (js/event-view.js): the starting grid of a circuit at night. Pit garages down the right, the start
// lights over the track behind your rig, a full grandstand across it, and the timing stand on the pit wall.
import * as THREE from "../vendor/three.module.min.js";
import { Bits, drawn } from "./camp.js";

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const WALL = -7.4, BAY = 5.6, BAYS = 9, Z0 = -9.5;      // the pit garages' front, how wide each is, how many, where the first begins
const GANTRY = 17, STAND = 19;      // the start lights' place along the track; the grandstand's front

export function gridSet(view) {
  const G = new THREE.Group(), own = [], lite = view.lite, r = seeded(41), tex = t => { own.push(t); return t; }, K = new Bits(), steel = new Bits(), glow = new Bits();
  const put = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); G.add(m); return m; }, lit = (map, o) => new THREE.MeshBasicMaterial({ map, ...o });
  // ---- the ground: dark asphalt, rubbered in, a little wet, with the grid painted on it
  const road = tex(drawn(1024, 1024, (c, w, h) => {
    c.fillStyle = "#3b3e45"; c.fillRect(0, 0, w, h); const R = seeded(7); for (let i = 0; i < 26000; i++) { const v = 34 + R() * 54 | 0; c.fillStyle = `rgba(${v},${v + 2},${v + 7},.55)`; c.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
    for (let i = 0; i < 26; i++) { const x = R() * w, g = c.createLinearGradient(x - 22, 0, x + 22, 0); g.addColorStop(0, "#0000"); g.addColorStop(0.5, "rgba(8,9,12,.24)"); g.addColorStop(1, "#0000"); c.fillStyle = g; c.fillRect(x - 22, 0, 44, h); }
    c.strokeStyle = "rgba(14,15,18,.6)"; c.lineWidth = 2; for (let i = 0; i < 5; i++) { let x = R() * w, y = R() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) c.lineTo(x += (R() - 0.5) * 70, y += R() * 50); c.stroke(); }
  })); road.wrapS = road.wrapT = THREE.RepeatWrapping; road.repeat.set(12, 20);
  const floor = put(new THREE.PlaneGeometry(90, 150).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: road, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.9 }), 8, 0, 45); floor.receiveShadow = !lite;
  const paint = new Bits(), line = (x, z, w, d, c = "#e9ecef") => paint.add(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), c, x, 0.012, z);
  line(WALL + 1.5, 20, 0.14, 62, "#f2c230"); line(-3.6, 20, 0.12, 62); line(15.2, 20, 0.16, 62);
  for (let i = 0; i < 6; i++) { const x = i % 2 ? 2.9 : 0, z = -2.95 + i * 4.6; line(x, z, 2.7, 0.13); for (const s of [-1, 1]) line(x + s * 1.35, z + 0.75, 0.13, 1.6); }      // the boxes, staggered as on a real grid
  for (let i = 0; i < 44; i++) line(-3.3 + (i % 22) * 0.84, GANTRY + 0.6 + (i / 22 | 0) * 0.84 + 0, 0.84, 0.84, (i % 22 + (i / 22 | 0)) % 2 ? "#eceff2" : "#14161a");      // the line
  for (let i = 0; i < 70; i++) paint.add(new THREE.BoxGeometry(0.55, 0.09, 0.9), i % 2 ? "#c8202a" : "#e8ebee", 15.7, 0.03, -12 + i * 0.9);      // the kerb
  put0(paint, { roughness: 0.55 });
  function put0(b, o) { const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, ...o })); m.castShadow = m.receiveShadow = !lite; G.add(m); return m; }
  // ---- the pit garages
  const LONG = BAY * BAYS, mid = Z0 + LONG / 2;
  const inside = tex(drawn(512, 384, (c, w, h) => {      // what is seen through an open door: a lit, tidy workshop
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#f6f8fb"); g.addColorStop(0.2, "#ccd5df"); g.addColorStop(0.74, "#8d99a6"); g.addColorStop(0.75, "#5a6470"); g.addColorStop(1, "#39414b"); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffffff"; for (const x of [60, 210, 360]) c.fillRect(x, 10, 96, 10); c.fillStyle = "#c9202c"; c.fillRect(0, 62, w, 20);
    for (let i = 0; i < 6; i++) { const x = 18 + i * 81; c.fillStyle = i % 3 === 1 ? "#a71a24" : "#272d35"; c.fillRect(x, 176, 72, 112); c.fillStyle = "#98a3ae"; for (let k = 0; k < 5; k++) c.fillRect(x + 8, 188 + k * 20, 56, 3); }
    c.fillStyle = "#12161c"; for (const x of [70, 300]) { c.fillRect(x, 98, 130, 62); } c.fillStyle = "#3cc3ff"; for (let i = 0; i < 9; i++) { c.fillRect(80, 106 + i * 5.4, 30 + (i * 37) % 76, 2); } c.strokeStyle = "#ffcf3a"; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 12; i++) c.lineTo(308 + i * 10, 146 - ((i * 29) % 38)); c.stroke();
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { c.fillStyle = "#15181d"; c.beginPath(); c.ellipse(454, 300 - k * 24, 30, 11, 0, 0, 7); c.fill(); c.strokeStyle = "#e9c02f"; c.lineWidth = 2; c.stroke(); }
  }));
  const fascia = tex(drawn(2048, 128, (c, w, h) => {
    c.fillStyle = "#b91823"; c.fillRect(0, 0, w, h); c.fillStyle = "#f1f3f5"; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 10, w, 10); c.textBaseline = "middle"; for (let i = 0; i < BAYS; i++) { const x = (i + 0.5) * w / BAYS; c.fillStyle = "#ffffff"; c.textAlign = "center"; c.font = "italic 700 78px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.fillText(i % 3 === 1 ? "RIG HERO" : "PIT " + (i + 1), x, h / 2 + 4); }
  })); own.push(inside);
  const back = new Bits(), doorH = 3.3;
  for (let i = 0; i < BAYS; i++) {
    const z = Z0 + BAY * (i + 0.5); put(new THREE.PlaneGeometry(BAY - 0.5, doorH).rotateY(PI / 2), lit(inside, { color: i % 2 ? "#d9dde2" : "#ffffff" }), WALL - 3.4, doorH / 2, z);
    for (const s of [-1, 1]) { K.box(3.4, doorH, 0.5, "#8e97a1", WALL - 1.7, doorH / 2, z + s * BAY / 2); K.box(0.24, doorH, 0.62, "#e6eaee", WALL + 0.02, doorH / 2, z + s * BAY / 2); }
    glow.box(2.6, 0.05, 0.16, "#ffffff", WALL - 1.5, doorH - 0.06, z); back.box(3.4, 0.03, BAY - 0.5, "#7b848e", WALL - 1.7, 0.016, z); back.box(3.4, 0.06, BAY - 0.5, "#dfe5ea", WALL - 1.7, doorH, z);
    steel.box(0.5, 0.95, 0.9, i % 2 ? "#b21d27" : "#20252c", WALL + 0.45, 0.5, z + 1.9); for (let k = 0; k < 4; k++) steel.box(0.02, 0.025, 0.76, "#c9ced4", WALL + 0.71, 0.24 + k * 0.2, z + 1.9);      // a tool chest at the door
  }
  G.add(back.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
  put(new THREE.PlaneGeometry(LONG, 1.15).rotateY(PI / 2), lit(fascia, { color: "#d8d8d8" }), WALL + 0.36, doorH + 0.6, mid); K.box(0.7, 1.15, LONG, "#70121a", WALL, doorH + 0.6, mid);
  K.box(4.2, 0.22, LONG, "#39404a", WALL - 1.5, doorH + 1.26, mid); glow.box(0.05, 0.07, LONG, "#fff3dc", WALL + 0.37, doorH + 1.24, mid);
  const box = tex(drawn(1024, 128, (c, w, h) => { const R = seeded(23); c.fillStyle = "#0f141b"; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { const on = R() > 0.3, x = i * 32 + 2; const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, on ? "#ffe2ad" : "#26303c"); g.addColorStop(1, on ? "#b9793a" : "#151c25"); c.fillStyle = g; c.fillRect(x, 6, 28, h - 12); if (on) { c.fillStyle = "#33241a"; for (let k = 0; k < 3; k++) { const px = x + 3 + R() * 20, ph = 40 + R() * 22; c.beginPath(); c.arc(px, h - ph, 5, 0, 7); c.fill(); c.fillRect(px - 6, h - ph + 5, 12, ph); } } } }));      // the guests upstairs
  put(new THREE.PlaneGeometry(LONG, 2.1).rotateY(PI / 2), lit(box), WALL - 0.5, doorH + 2.42, mid); K.box(5.6, 0.25, LONG + 1, "#dfe4e9", WALL - 1.9, doorH + 3.6, mid); glow.box(0.05, 0.1, LONG + 1, "#ff3b32", WALL + 0.92, doorH + 3.6, mid);
  for (let i = 0; i <= BAYS * 2; i++) steel.rod(V(WALL + 0.5, doorH + 1.36, Z0 + i * BAY / 2), V(WALL + 0.5, doorH + 2.3, Z0 + i * BAY / 2), 0.025, "#aab3bc", 5); for (const y of [1.8, 2.3]) steel.rod(V(WALL + 0.5, doorH + y, Z0), V(WALL + 0.5, doorH + y, Z0 + LONG), 0.022, "#aab3bc", 5);
  // ---- things on the apron: tires with their colored bands, a jack, the air line's arm, cones
  const tire = [[0.2, -0.13], [0.27, -0.155], [0.325, -0.13], [0.35, -0.08], [0.35, 0.08], [0.325, 0.13], [0.27, 0.155], [0.2, 0.13]].map(q => new THREE.Vector2(...q)), stack = (x, z, n, band) => { for (let k = 0; k < n; k++) K.add(new THREE.LatheGeometry(tire, 24), k % 2 ? "#24262b" : "#1e2024", x + r() * 0.05, 0.16 + k * 0.33, z); steel.add(new THREE.RingGeometry(0.235, 0.275, 26).rotateX(-PI / 2), band, x, 0.325 + (n - 1) * 0.33, z); steel.add(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 14), "#565d67", x, 0.18 + (n - 1) * 0.33, z); };
  for (const [x, z, n, c] of [[-4.9, -1.7, 4, "#e02b2b"], [-5.65, -1.55, 4, "#e02b2b"], [-5.2, -2.45, 3, "#f0c419"], [-5.1, 5, 4, "#f0c419"], [-5.85, 5.15, 3, "#f3f5f7"], [-5.2, 11.5, 4, "#e02b2b"], [3.1, 1.7, 3, "#f0c419"], [3.85, 1.9, 2, "#f0c419"]]) stack(x, z, n, c);
  steel.rod(V(WALL + 0.3, 3.05, 2.2), V(-3.9, 2.95, 2.2), 0.05, "#d6dbe0"); steel.rod(V(-3.95, 2.95, 2.2), V(-3.95, 1.1, 2.3), 0.022, "#e0271f", 6); steel.box(0.16, 0.3, 0.16, "#b9c0c7", -3.95, 1, 2.3);      // the arm with the wheel gun's air line
  K.rod(V(-4.2, 0.12, 3.6), V(-3.2, 0.2, 2.9), 0.05, "#d12029"); K.rod(V(-4.2, 0.12, 3.6), V(-4.6, 1, 3.9), 0.03, "#d12029"); for (const q of [[-3.15, 0.1, 2.75], [-3.05, 0.1, 2.98]]) K.add(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), "#17191c", q[0], q[1], q[2], PI / 2, 0, 0.9);
  const cone = (x, z) => { K.box(0.3, 0.03, 0.3, "#1a1a1a", x, 0.02, z); K.add(new THREE.ConeGeometry(0.11, 0.48, 12), "#f0561d", x, 0.27, z); K.add(new THREE.CylinderGeometry(0.055, 0.075, 0.1, 12), "#f2f2f2", x, 0.3, z); }; for (const z of [-5, 9.4, 14, 19]) cone(WALL + 1.9, z); cone(3.4, -2.6);
  // ---- over the line: a truss, its banner and the five pairs of lights, which come on one by one and go out together
  const x0 = -4.9, x1 = 16.1, top = 5.6, T = (a, b, q = 0.05) => steel.rod(a, b, q, "#c3cad1", 6);
  for (const x of [x0, x1]) for (const [a, b] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) T(V(x + a, 0, GANTRY + b), V(x + a, top + 0.9, GANTRY + b), 0.055);
  for (const y of [top, top + 0.9]) for (const d of [-0.28, 0.28]) T(V(x0, y, GANTRY + d), V(x1, y, GANTRY + d), 0.055); for (let i = 0; i < 21; i++) { const x = x0 + i; T(V(x, top, GANTRY - 0.28), V(x + 1, top + 0.9, GANTRY - 0.28), 0.028); if (i < 6) for (const q of [x0, x1]) T(V(q - 0.28, i * 0.95, GANTRY - 0.28), V(q + 0.28, i * 0.95 + 0.95, GANTRY - 0.28), 0.025); }
  const banner = tex(drawn(2048, 128, (c, w, h) => { c.fillStyle = "#0d1015"; c.fillRect(0, 0, w, h); for (let i = 0; i < 128; i++) { c.fillStyle = (i + (i >> 6)) % 2 ? "#f4f6f8" : "#0d1015"; c.fillRect((i % 64) * 32, i < 64 ? 0 : h - 16, 32, 16); } c.fillStyle = "#ffffff"; c.font = "italic 700 84px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; for (const x of [0.16, 0.5, 0.82]) c.fillText(x === 0.5 ? "RIG HERO" : "RIG HERO RACING", w * x, h / 2 + 5); }));
  put(new THREE.PlaneGeometry(x1 - x0, 1.3).rotateY(PI), lit(banner, { color: "#e6e6e6" }), (x0 + x1) / 2, top + 1.6, GANTRY - 0.34); K.box(x1 - x0, 1.3, 0.1, "#14171c", (x0 + x1) / 2, top + 1.6, GANTRY - 0.27);
  const reds = [], halo = tex(drawn(64, 64, (c, w) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(0.25, "rgba(255,255,255,.32)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, w, w); }));
  const shine = (x, y, z, w, color, k = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: k, fog: false })); s.position.set(x, y, z); s.scale.set(w, w, 1); G.add(s); return s; };
  for (let i = 0; i < 5; i++) { const x = 2 - i * 1.25; K.box(1, 1.5, 0.3, "#0d0e11", x, top - 0.55, GANTRY - 0.45); const m = new THREE.MeshBasicMaterial({ color: "#3a0a0a" }), g = []; for (const y of [top - 0.25, top - 0.9]) put(new THREE.CircleGeometry(0.25, 20).rotateY(PI), m, x, y, GANTRY - 0.62); g.push(shine(x, top - 0.57, GANTRY - 0.75, 3.4, "#ff2a1c", 0)); reds.push([m, g[0]]); }
  // ---- the pit wall with the timing stand on it, and the tower that shows who is where
  for (let i = 0; i < 16; i++) K.box(0.3, 0.95, 2.4, i % 2 ? "#dfe3e7" : "#c8202a", 9.4, 0.48, 3.5 + i * 2.45);
  const sx = 8.2, sz = 8.6, shot = tex(drawn(512, 128, (c, w, h) => { for (let i = 0; i < 4; i++) { c.fillStyle = "#07131c"; c.fillRect(i * 128 + 4, 4, 120, 120); for (let k = 0; k < 9; k++) { c.fillStyle = k ? ["#8fe3ff", "#ffd44a", "#7dff9a"][(k + i) % 3] : "#ffffff"; c.fillRect(i * 128 + 12, 14 + k * 12, 28 + (k * 31 + i * 17) % 70, 5); } } }));
  K.box(3.4, 0.14, 1.5, "#22272e", sx, 0.5, sz).box(3.4, 0.9, 0.12, "#b91823", sx, 0.95, sz - 0.7).box(3.8, 0.1, 2, "#e9edf0", sx, 2.95, sz); for (const a of [-1.65, 1.65]) for (const b of [-0.7, 0.8]) steel.rod(V(sx + a, 0, sz + b), V(sx + a, 2.95, sz + b), 0.045, "#c3cad1", 6);
  put(new THREE.PlaneGeometry(3.1, 0.75).rotateY(PI), lit(shot), sx, 2.1, sz - 0.72); K.box(3.2, 0.85, 0.06, "#0e1116", sx, 2.1, sz - 0.67); for (const a of [-0.9, 0.1, 1]) { K.add(new THREE.SphereGeometry(0.15, 10, 8), "#c8202a", sx + a, 1.66, sz - 0.1); K.add(new THREE.CylinderGeometry(0.17, 0.23, 0.55, 10), "#22262d", sx + a, 1.25, sz - 0.05); }      // the crew, headsets on
  const tx = -6.3, tz = 14.6, board = tex(drawn(256, 768, (c, w, h) => { c.fillStyle = "#07090c"; c.fillRect(0, 0, w, h); c.fillStyle = "#b91823"; c.fillRect(0, 0, w, 84); c.fillStyle = "#ffffff"; c.font = "italic 700 66px 'Barlow Condensed', sans-serif"; c.textAlign = "center"; c.fillText("LAP 1", w / 2, 64); c.font = "700 76px 'Barlow Condensed', sans-serif"; for (let i = 0; i < 7; i++) { c.fillStyle = "#ffb52e"; c.textAlign = "left"; c.fillText(String(i + 1), 24, 168 + i * 90); c.textAlign = "right"; c.fillStyle = i ? "#ffe3a1" : "#ffffff"; c.fillText(i ? String([7, 53, 11, 99, 4, 22][i - 1]) : "392", w - 22, 168 + i * 90); } }));
  put(new THREE.PlaneGeometry(1.9, 5.7).rotateY(PI), lit(board), tx, 4.6, tz - 0.42); K.box(2.1, 7.6, 0.8, "#191d23", tx, 3.8, tz); glow.box(2.1, 0.1, 0.84, "#ff3b32", tx, 7.62, tz);
  // ---- across the track: the stand, full
  const crowd = tex(drawn(1024, 512, (c, w, h) => { const R = seeded(5), C = ["#c93636", "#e9e2d2", "#3c6fb0", "#e2b13c", "#2f3a46", "#7a8794", "#d8743a", "#f3f3f3"]; c.fillStyle = "#171b22"; c.fillRect(0, 0, w, h); for (let row = 0; row < 16; row++) for (let i = 0; i < 78; i++) { if (R() < 0.08) continue; const x = i * 13.2 + R() * 4, y = row * 32 + 6 + R() * 5, k = 0.55 + R() * 0.45; c.globalAlpha = k; c.fillStyle = C[R() * C.length | 0]; c.fillRect(x, y + 9, 10, 17); c.fillStyle = ["#d9a983", "#8a5a3d", "#efc7a4"][R() * 3 | 0]; c.beginPath(); c.arc(x + 5, y + 5, 4.4, 0, 7); c.fill(); } c.globalAlpha = 1; }));
  const SL = 74, slope = Math.atan2(7, 11), stand = put(new THREE.PlaneGeometry(SL, Math.hypot(7, 11)).rotateX(-PI / 2 + slope).rotateY(-PI / 2), lit(crowd, { color: "#a3a7ad", side: THREE.DoubleSide }), STAND + 5.5, 4.9, 22); crowd.wrapS = THREE.RepeatWrapping; crowd.repeat.set(3, 1); stand.name = "crowd";
  K.box(0.3, 1.5, SL, "#b91823", STAND - 0.1, 0.75, 22).box(13, 0.35, SL, "#dce1e6", STAND + 6.4, 11.6, 22); glow.box(0.06, 0.14, SL, "#ffffff", STAND - 0.12, 11.55, 22); for (let i = 0; i < 8; i++) steel.rod(V(STAND + 11, 0, -12 + i * 10), V(STAND + 11, 11.5, -12 + i * 10), 0.14, "#8f98a2", 8);
  { const far = crowd.clone(); far.needsUpdate = true; far.repeat.set(2, 1); own.push(far); put(new THREE.PlaneGeometry(48, 11).rotateX(0.42).rotateY(PI), lit(far, { color: "#8f949b" }), 20, 6.2, 74); K.box(50, 1.6, 0.3, "#b91823", 20, 0.9, 71).box(50, 0.4, 12, "#dce1e6", 20, 13, 76); glow.box(50, 0.16, 0.06, "#ffffff", 20, 12.9, 69.9); }      // and the one at the first bend
  // ---- lamps on masts, and the woods beyond
  for (const [x, z, h] of [[-9.8, 46, 15], [17.6, 34, 15], [17.6, 4, 15], [6, 70, 17], [-14, 12, 16]]) { steel.rod(V(x, 0, z), V(x, h, z), 0.13, "#7f8892", 8); const a = Math.atan2(2 - x, 2 - z); for (let i = 0; i < 6; i++) { const o = (i % 3 - 1) * 0.72, y = h + (i / 3 | 0) * 0.62; glow.add(new THREE.PlaneGeometry(0.56, 0.46), "#ffffff", x + Math.cos(a) * o, y, z - Math.sin(a) * o, 0, a, 0); } shine(x, h + 0.3, z, lite ? 7 : 10, "#dfe9ff", 0.75); }
  const woods = []; for (let i = 0; i < 90; i++) { const x = -75 + i * 1.9, h = 5.5 + r() * 5; woods.push([x, 0, 96 + r() * 5], [x + 3.4, 0, 96], [x + 1.6, h, 97]); } K.flat(woods, "#0a0e14");
  // pools of light on the wet track
  const pool = (x, z, w, d, color, k) => { const m = put(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: halo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: k, fog: false }), x, 0.02, z); m.renderOrder = 2; return m; };
  for (let i = 0; i < BAYS; i++) pool(WALL + 1.6, Z0 + BAY * (i + 0.5), 7, 5.4, "#ffe9cf", 0.3); const redPool = pool(2, GANTRY - 3, 14, 10, "#ff2a1c", 0); pool(3, -3, 16, 16, "#cfdcff", 0.11);
  put0(K, { roughness: 0.72 }); put0(steel, { roughness: 0.34, metalness: 0.55 }); G.add(glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  const warm = new THREE.PointLight("#ffe2bd", 30, 15, 1.7); warm.position.set(-5.3, 2.8, 1.5); G.add(warm); const red = new THREE.PointLight("#ff3020", 0, 22, 1.5); red.position.set(2, 4.6, GANTRY - 5); if (!lite) G.add(red);
  return {
    group: G, own, floor, yaw: [0.25, 0.44], rival: [2.5, 5.1, 0], hold: [],
    marks: { tracks: V(-0.5, top - 0.5, GANTRY - 0.6), rivals: V(2.5, 1.9, 5.1), garage: V(WALL + 0.2, doorH * 0.62, 9.6), friends: V(WALL - 0.5, doorH + 2.3, 11.5), records: V(tx, 6.6, tz - 0.5) },
    sky: ["#070b18", "#26355c", "#1a1d23"], fog: ["#1b2540", 45, 170], sun: { color: "#e6eeff", k: 2.5, dir: [0.62, 1, -0.5] }, hemi: ["#8fa8dc", "#3a3532", 0.75],
    lamps: [[16, 3, 6, 12, -4, 8, "#e6eeff"], [3, 16, -12, 3, 3, 3.4, "#ffe4c4"], [18, 2, 18, 10, 6, 4, "#dfe8ff"], [8, 1.2, 3, 6, 18, 2.4, "#ff5a48"], [10, 2, 2, 4, -18, 1.6, "#9fb4e0"]],
    // five pairs of reds a second apart, a breath, and out
    update(t, calm) { const q = calm ? 3.2 : t % 9, n = q < 6.2 ? Math.min(5, Math.floor(q)) : 0; reds.forEach(([m, s], i) => { const on = i < n; m.color.set(on ? "#ff3b2a" : "#3a0a0a"); s.material.opacity = on ? 0.8 : 0; }); red.intensity = n * 7; redPool.material.opacity = n * 0.06; }
  };
}
