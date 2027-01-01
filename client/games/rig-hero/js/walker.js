// The walker's footfalls (js/legs.js keeps a list of every hoof set down): the thud, and what it knocks loose. The game hands over the driver's
// walker and everybody else's once a frame, after they have moved.
import { SURFACES, SNOW, PACKED, MUD } from "./surfaces.js";
import { paw } from "./beast-sound.js";
const R = Math.random;
export function footfalls(g, veh, dt, far = 0) {
  if (veh.tracks && veh.tracks.wash) return veh.tracks.wash(g, dt, far);      // (a helicopter: the air it pushes down)
  const L = veh.tracks; if (!L || !L.falls) return; const c = g.view.pal.cls;
  for (const f of L.falls) {
    { const k = 1 / (1 + far * far / 500), rig = veh.rig; if (rig.beast) paw(g.sound, rig.id, Math.min(1.4, f.hard), f.surf, L.feet[f.s].wet, k); else if (g.sound.step) g.sound.step(Math.min(1.4, f.hard) * k); if (rig.bot && g.forms) g.forms._clank(0.45 * k, 0.5, 88); }      // (an animal has no hydraulics; a horse's hooves are js/beast-ui.js)
    if (far > 80) continue; const wet = L.feet[f.s].wet > 0.08, col = c[f.surf === PACKED ? SNOW : f.surf] || [0.4, 0.35, 0.3], sd = SURFACES[f.surf] || {}, q = i => Math.pow(col[i], 0.45), n = Math.round((wet ? 16 : sd.dust > 0.05 ? 9 : 4) * f.hard * g.q);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.283, s = (0.8 + R() * 1.6) * f.hard, x = f.x + Math.cos(a) * 0.4, z = f.z + Math.sin(a) * 0.45;
      if (wet) g.parts.emit(x, f.y + L.feet[f.s].wet, z, Math.cos(a) * s * 1.6, 1.6 + R() * 2.4, Math.sin(a) * s * 1.6, 0.88, 0.93, 0.96, 0.6, 0.1 + R() * 0.16, 0.8, 9.8, 0.2);
      else if (f.surf === MUD) g.parts.emit(x, f.y + 0.08, z, Math.cos(a) * s, 1.2 + R() * 2, Math.sin(a) * s, q(0) * 0.42, q(1) * 0.42, q(2) * 0.42, 1, 0.04 + R() * 0.06, 1, 9.8, 0);
      else g.parts.emit(x, f.y + 0.08, z, Math.cos(a) * s, 0.25 + R() * 0.5, Math.sin(a) * s, q(0) * 1.02, q(1) * 1.02, q(2) * 1.02, 0.1 + 0.2 * (sd.dust || 0), 0.4 + R() * 0.4, 1.1 + R(), -0.1, 1);
    }
  }
  L.falls.length = 0;
}
