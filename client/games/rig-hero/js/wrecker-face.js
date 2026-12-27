// Hitch the tow truck's face, as surfaces: shared by the model's generator (tools/rig-hero/rigs/hitch.mjs) and the face
// that moves (js/alive.js), so the mouth and eyelids lie on the panels as built.
// The front panel where a grille would be: z at (x, y), bowed across and rolled a little top to bottom.
export function noseZ(z, x, y) {
  const u = x / 0.95, h = (y - 0.86) / 0.3;
  return z + 0.06 * u * u + 0.035 * u ** 4 + 0.03 * h * h;
}
// The windscreen: how far it falls away from its middle, along the inward normal, and its slope across.
export const screenDepth = x => 0.11 * x * x;
export const screenSlope = x => 0.22 * x;
