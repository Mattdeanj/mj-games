// Surface shared by the generated bumper and all animated mouth strips.
export function noseZ(z, x, y) {
  const u = Math.abs(x) / 0.9;
  const cheek = Math.exp(-((u - 0.59) ** 2 / 0.013 + (y - 0.45) ** 2 / 0.005));
  return z + 0.255 * u ** 3.4 + (1 - u ** 3.4) * (0.058 * ((y - 0.435) / 0.29) ** 2 + 0.034 * cheek);
}
