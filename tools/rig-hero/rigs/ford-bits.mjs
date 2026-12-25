// Parts several rig files share: block letters and numbers, and the open bed of a pickup.
// Letters are laid out to read correctly from outside: `dir` -1 on the nose (seen from the front), +1 on the tail.
const GLYPH = {
  // each stroke: [x, y, w, h] in a cell 1 high and 0.72 wide, origin at the cell's bottom left
  F: [[0, 0, 0.2, 1], [0, 0.8, 0.72, 0.2], [0, 0.42, 0.58, 0.18]],
  O: [[0, 0, 0.2, 1], [0.52, 0, 0.2, 1], [0, 0, 0.72, 0.2], [0, 0.8, 0.72, 0.2]],
  R: [[0, 0, 0.2, 1], [0, 0.8, 0.72, 0.2], [0, 0.4, 0.72, 0.18], [0.52, 0.4, 0.2, 0.6], [0.44, 0, 0.24, 0.42]],
  D: [[0, 0, 0.2, 1], [0, 0, 0.6, 0.2], [0, 0.8, 0.6, 0.2], [0.52, 0.12, 0.2, 0.76]],
  A: [[0, 0, 0.2, 1], [0.52, 0, 0.2, 1], [0, 0.8, 0.72, 0.2], [0, 0.36, 0.72, 0.18]],
  P: [[0, 0, 0.2, 1], [0, 0.8, 0.72, 0.2], [0, 0.4, 0.72, 0.18], [0.52, 0.4, 0.2, 0.6]],
  T: [[0.26, 0, 0.2, 1], [0, 0.8, 0.72, 0.2]],
  N: [[0, 0, 0.2, 1], [0.52, 0, 0.2, 1], [0.1, 0.62, 0.3, 0.38], [0.32, 0, 0.3, 0.38], [0.22, 0.3, 0.28, 0.4]],
  G: [[0, 0, 0.2, 1], [0, 0, 0.72, 0.2], [0, 0.8, 0.72, 0.2], [0.52, 0, 0.2, 0.5], [0.36, 0.36, 0.36, 0.16]],
  C: [[0, 0, 0.2, 1], [0, 0, 0.72, 0.2], [0, 0.8, 0.72, 0.2]],
  H: [[0, 0, 0.2, 1], [0.52, 0, 0.2, 1], [0, 0.41, 0.72, 0.18]],
  Y: [[0, 0.5, 0.2, 0.5], [0.52, 0.5, 0.2, 0.5], [0, 0.41, 0.72, 0.18], [0.26, 0, 0.2, 0.5]],
  B: [[0, 0, 0.2, 1], [0, 0, 0.62, 0.2], [0, 0.8, 0.62, 0.2], [0, 0.41, 0.62, 0.18], [0.52, 0.1, 0.2, 0.8]],
  M: [[0, 0, 0.2, 1], [0.52, 0, 0.2, 1], [0, 0.8, 0.72, 0.2], [0.26, 0.4, 0.2, 0.6]],
  7: [[0, 0.8, 0.72, 0.2], [0.48, 0.42, 0.22, 0.4], [0.3, 0, 0.22, 0.44]],
  E: [[0, 0, 0.2, 1], [0, 0.8, 0.72, 0.2], [0, 0.41, 0.56, 0.18], [0, 0, 0.72, 0.2]],
};
// word centred on x = cx, its foot at y, on the plane z; h letter height, gap between letters as a share of h
export function letters(S, m, word, cx, y, z, h, { dir = 1, gap = 0.32, depth = 0.012, rx = 0, side = 0 } = {}) {
  const cw = 0.72 * h,
    step = cw + gap * h,
    total = word.length * step - gap * h;
  [...word].forEach((ch, i) => {
    const x0 = -total / 2 + i * step;
    for (const [gx, gy, gw, gh] of GLYPH[ch] || []) {
      const lx = x0 + (gx + gw / 2) * h; // across the word, left to right as read
      if (side) S.box(m, cx, y + (gy + gh / 2) * h, z - side * lx, depth, gh * h, gw * h); // on a flank: cx is the flank's x, z the word's middle
      else S.box(m, cx + dir * lx, y + (gy + gh / 2) * h, z, gw * h, gh * h, depth, { rx });
    }
  });
}
// the open bed: liner floor, inner walls, wheel boxes, and the bulkhead behind the cab. s0..s1 is the opening.
export function bed(c, s0, s1, { floor, m, lip = 0.07 }) {
  const { S, zs, B, aR, r } = c,
    len = s1 - s0,
    mid = zs((s0 + s1) / 2),
    hw = Math.min(B.plan(s0 + 0.1), B.plan(s1 - 0.1)) - lip,
    top = Math.min(B.shoulder(s0 + 0.1), B.shoulder(s1 - 0.1)) - 0.012,
    wall = top - floor;
  S.box(m, 0, floor - 0.02, mid, hw * 2 + 0.02, 0.04, len + 0.04);
  for (let i = 0; i < 9; i++) S.box(m, mixx(-hw + 0.12, hw - 0.12, i / 8), floor + 0.004, mid, 0.07, 0.012, len - 0.06, { b: 0.004 }); // the ribs of the liner
  for (const sx of [-1, 1]) {
    S.box(m, sx * (hw + 0.006), floor + wall / 2, mid, 0.02, wall, len + 0.04);
    S.box(m, sx * (hw - 0.1), floor + 0.13, zs(aR), 0.22, 0.26, 2 * r + 0.1, { b: 0.03 });
  }
  S.box(m, 0, floor + wall / 2, zs(s0) - 0.004, hw * 2, wall, 0.02);
  S.box(m, 0, floor + wall / 2, zs(s1) + 0.004, hw * 2, wall, 0.02);
}
const mixx = (a, b, t) => a + (b - a) * t;
