// Tow Mater's face, as surfaces: shared by the model's generator (tools/rig-hero/rigs/hitch.mjs) and the face
// that moves (js/alive.js), so the mouth and eyelids lie on the panels as built.
// The front panel where a grille would be: z at (x, y), bowed across and rolled a little top to bottom.
export function noseZ(z, x, y) {
  const u = x / 0.95, h = (y - 0.86) / 0.3;
  return z + 0.076 * u * u + 0.123 * u ** 6 + 0.03 * h * h;
}
// The windscreen: how far it falls away from its middle, along the inward normal, and its slope across.
export const screenDepth = x => 0.11 * x * x;
export const screenSlope = x => 0.22 * x;

// Positive X is on the viewer's left. The cheek lifts most at that corner,
// while the middle of the upper lip arches over the roots of the teeth.
export function lipY(y, u, smile, open, tilt) {
  const q = u * u, lift = Math.min(1, Math.max(0, smile / 0.075));
  return y + smile * (1.50 * q - 0.24) + tilt * u
    + lift * (0.062 * u * q + 0.033 * Math.exp(-9 * q) - 0.023 * u)
    + 0.012 * Math.sqrt(Math.max(0, 1 - q)) + 0.035 * open * (1 - q * q);
}

export function chinY(upper, u, open) {
  const q = Math.max(0, 1 - u * u);
  return upper - 0.024 * Math.sqrt(q) - open * 0.174 * q * (1 + 0.21 * u);
}

// Crown centres relative to the mouth. Their roots sit just behind the lip.
export const incisors = [
  { x: -0.138, width: 0.201, height: 0.183, lean: 0.006 },
  { x: 0.122, width: 0.238, height: 0.206, lean: -0.027 },
];
