// Metres behind the tip of the nose. The animated mouth follows the same
// cheek hollows and rolled chin as the generated shell.
export function noseZ(z, x, y) {
  const u = Math.abs(x) / 0.8, h = (y - 0.418) / 0.226;
  const cheek = Math.exp(-(((u - 0.62) / 0.117) ** 2 + ((y - 0.45) / 0.078) ** 2));
  return z + 0.108 * u ** 2 + 0.083 * u ** 4 + (h < 0 ? 0.025 : 0.067) * h ** 2 + 0.027 * cheek;
}

// Windshield depth along the inward normal, relative to the central plane.
export const screenDepth = x => 0.19 * x * x;
export const screenSlope = x => 0.38 * x;
