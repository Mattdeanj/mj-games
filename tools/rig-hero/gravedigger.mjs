// node tools/rig-hero/gravedigger.mjs : builds client/games/rig-hero/models/grave-digger.glb.
// Grave Digger, the Monster Jam truck: a 1950 Chevrolet panel van body, black, with the graveyard painted down its
// flanks (gravedigger-art.py), red headlamps, on a green tube chassis with four-link bars, two nitrogen shocks a corner,
// planetary axles and 66 by 43 inch tyres. Built on loft.mjs. Sizes are estimates from photographs.
import fs from "node:fs";
import { T, PI, car, curve, smooth, line, mat, tyre } from "./loft.mjs";
const { sin, cos, min, max, abs, floor } = Math;
const C = car("grave-digger", {
  paint: mat("Paint", 0x0b0c0e, 0.35, 0.3, { clearcoat: 0.8, clearcoatRoughness: 0.2 }),
  mural: new T.MeshPhysicalMaterial({ name: "Mural", color: 0xffffff, metalness: 0.2, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2, vertexColors: true }),
  chassis: mat("Chassis", 0x2fae3a, 0.5, 0.4),
  day: mat("Daylight", 0xff2a1a, 0.1, 0.2, { emissive: 0xff1a0c, emissiveIntensity: 2.4 }),
  shock: mat("Shock", 0xb9bec4, 0.9, 0.25),
  spring: mat("Spring", 0xd8262a, 0.5, 0.4),
});
const { rig, v, F, L, aF, aR, r, M, both, solid, box, rod, shell, finish, lathe } = C;

// ---------------------------------------------------------------- the body lines
const DY = 0.24; // how far the body sits above where it was first drawn
const FLOOR = 1.3 + DY,
  COWL = 1.62, // foot of the screen
  PEAK = 2.12; // its top
const up = (f) => (s) => f(s) + DY;
const yTop = up(curve([[0, 1.78], [0.25, 1.98], [0.8, 2.1], [COWL, 2.14], [PEAK, 2.86], [2.7, 2.95], [3.6, 2.95], [4.4, 2.88], [L - 0.12, 2.62], [L, 2.3]]));
const yDeck = up(curve([[0, 1.74], [0.3, 1.92], [0.8, 2.02], [COWL, 2.08], [2.6, 2.12], [4.2, 2.1], [L, 2.04]]));
const xDeck = curve([[0, 0.72], [0.3, 0.9], [0.8, 0.97], [COWL, 1.0], [3.6, 1.0], [4.5, 0.97], [L, 0.9]]);
const yBot = line([[0, v.hApp], [0.5, v.hApp], [0.9, FLOOR], [L - 0.9, FLOOR], [L - 0.5, v.hDep], [L, v.hDep]]);
const plan = (s) => (s < 0.45 ? 0.8 + 0.2 * sin((PI / 2) * (s / 0.45)) : L - s < 0.3 ? 0.9 + 0.1 * sin((PI / 2) * ((L - s) / 0.3)) : 1);
const RA = r + 0.1;
const S = shell({ yTop, yDeck, xDeck, yBot, plan, RA, tuck: [0.9, 0.86], waist: (s, yd) => yd - 0.42, bulge: 0.02, crown: [0.72, 0.95], archUp: 0.62 });
const { surf, normal, patch } = S;

// ---------------------------------------------------------------- body
patch(M.paint, 0, L, 5, 8, 0, [1, -1], 150, 24); // bonnet, screen surround, roof
patch(M.paint, 0, L, 1, 2, 0, [1, -1], 150, 3); // sill
patch(M.cabin, 0, L, 0, 1, 0, [1, -1], 60, 2); // floor
S.caps(M.paint, M.paint);
// The flanks carry the painting.
{
  const art = JSON.parse(fs.readFileSync(new URL("./gravedigger-art.json", import.meta.url)));
  const px = { 1: Buffer.from(art.R, "base64"), [-1]: Buffer.from(art.L, "base64") };
  const S0 = 0.0,
    S1 = L,
    Y0 = 1.34 + DY,
    Y1 = 2.1 + DY;
  const lin = (c) => Math.pow(c / 255, 2.2);
  const colour = (s, y, sx) => {
    // seen from the right the nose is to the right, so the picture's right edge is the nose on that side
    const t = (s - S0) / (S1 - S0),
      fx = max(0, min(art.w - 1.001, (sx > 0 ? 1 - t : t) * (art.w - 1))),
      fy = max(0, min(art.h - 1.001, (1 - (y - Y0) / (Y1 - Y0)) * (art.h - 1)));
    const x0 = floor(fx),
      y0 = floor(fy),
      ax = fx - x0,
      ay = fy - y0,
      b = px[sx];
    const at = (x, yy, k) => b[(yy * art.w + x) * 3 + k];
    return [0, 1, 2].map((k) => lin(at(x0, y0, k) * (1 - ax) * (1 - ay) + at(x0 + 1, y0, k) * ax * (1 - ay) + at(x0, y0 + 1, k) * (1 - ax) * ay + at(x0 + 1, y0 + 1, k) * ax * ay));
  };
  patch(M.mural, S0, S1, 2, 5, 0, [1, -1], 230, 34, colour);
}
// Glass: the split screen, the door windows and the two small panes in the back doors.
patch(M.chrome, COWL + 0.04, PEAK - 0.02, 6.02, 8, 0.004, [1, -1], 10, 10);
patch(M.glass, COWL + 0.08, PEAK - 0.06, 6.12, 7.9, 0.008, [1, -1], 10, 10);
{
  const a = surf(COWL + 0.05, 8),
    b = surf(PEAK - 0.03, 8);
  rod(M.chrome, [0, a[1] + 0.012, a[2]], [0, b[1] + 0.012, b[2]], 0.016, 8); // the bar down the middle of the split screen
}
patch(M.chrome, PEAK - 0.02, 3.02, 5.1, 6.0, 0.004, [1, -1], 16, 6);
patch(M.glass, PEAK + 0.03, 2.97, 5.2, 5.92, 0.008, [1, -1], 16, 6);
// Door shuts and handles.
for (const s of [COWL - 0.02, 3.08]) patch(M.cabin, s, s + 0.012, 2.1, 6.0, 0.003, [1, -1], 1, 16);
for (const sx of [-1, 1]) {
  const p = surf(2.95, 4.75);
  box(M.chrome, sx * (p[0] + 0.012), p[1], p[2], 0.02, 0.025, 0.13);
}
// The nose: a toothy chrome grille, the red headlamps the truck is known for, and a small bumper bar.
{
  const z = F - 0.004;
  box(M.cabin, 0, 1.6 + DY, z + 0.02, 0.84, 0.34, 0.05);
  for (let i = 0; i < 5; i++) box(M.chrome, 0, 1.47 + DY + i * 0.065, z, 0.86 - i * 0.03, 0.022, 0.05);
  for (let i = -3; i <= 3; i++) box(M.chrome, i * 0.115, 1.6 + DY, z + 0.004, 0.018, 0.3, 0.05);
  box(M.chrome, 0, 1.78 + DY, z + 0.01, 0.7, 0.03, 0.06);
  for (const sx of [-1, 1]) {
    const p = surf(0.12, 4.4);
    solid(M.chrome, new T.CylinderGeometry(0.115, 0.125, 0.07, 28).rotateX(PI / 2), sx * (p[0] - 0.16), p[1] + 0.02, p[2] - 0.05);
    solid(M.day, new T.SphereGeometry(0.1, 24, 12).scale(1, 1, 0.35), sx * (p[0] - 0.16), p[1] + 0.02, p[2] - 0.085);
  }
  box(M.chrome, 0, 1.34 + DY, F - 0.05, 1.5, 0.09, 0.06);
}
// The tail: two back doors with a pane each, round red lamps, and the chrome handle.
{
  const z = F + L + 0.004;
  box(M.cabin, 0, 2.05 + DY, z, 0.012, 1.3, 0.01);
  for (const sx of [-1, 1]) {
    box(M.chrome, sx * 0.36, 2.45 + DY, z + 0.002, 0.44, 0.3, 0.012);
    box(M.glass, sx * 0.36, 2.45 + DY, z + 0.006, 0.4, 0.26, 0.012);
    solid(M.tail, new T.CylinderGeometry(0.07, 0.07, 0.03, 20).rotateX(PI / 2), sx * 0.72, 1.62 + DY, z + 0.01);
    solid(M.chrome, new T.TorusGeometry(0.075, 0.012, 6, 20), sx * 0.72, 1.62 + DY, z + 0.02);
  }
  box(M.chrome, 0.06, 2.0 + DY, z + 0.02, 0.1, 0.025, 0.03);
}

// ---------------------------------------------------------------- chassis: green tube, belly pan, four-link bars
const AX = [F + aF, F + aR],
  CH = M.chassis;
{
  const yLo = v.hBelly + 0.03,
    yHi = FLOOR + 0.02,
    xr = 0.42;
  // the belly pan the game measures to, between the lower rails
  box(M.steel, 0, v.hBelly + 0.006, (AX[0] + AX[1]) / 2, 2 * xr, 0.012, 1.7);
  for (const sx of [-1, 1]) {
    rod(CH, [sx * xr, yLo, AX[0] + 0.75], [sx * xr, yLo, AX[1] - 0.75], 0.034, 10); // lower rail
    rod(CH, [sx * xr, yHi, AX[0] - 0.35], [sx * xr, yHi, AX[1] + 0.35], 0.034, 10); // upper rail
    rod(CH, [sx * xr, yLo, AX[0] + 0.75], [sx * xr, yHi, AX[0] - 0.35], 0.034, 10);
    rod(CH, [sx * xr, yLo, AX[1] - 0.75], [sx * xr, yHi, AX[1] + 0.35], 0.034, 10);
    for (let k = 0; k < 5; k++) {
      const z0 = AX[0] + 0.75 + (k * (AX[1] - AX[0] - 1.5)) / 4;
      rod(CH, [sx * xr, yLo, z0], [sx * xr, yHi, z0 + (k % 2 ? -0.42 : 0.42) * (k < 4 ? 1 : 0)], 0.024, 8);
    }
    // shock towers above each axle, out to where the shocks mount
    for (const az of AX) {
      rod(CH, [sx * xr, yHi, az - 0.3], [sx * 0.78, yHi + 0.42, az], 0.03, 8);
      rod(CH, [sx * xr, yHi, az + 0.3], [sx * 0.78, yHi + 0.42, az], 0.03, 8);
    }
  }
  for (const z of [AX[0] - 0.35, AX[0] + 0.75, (AX[0] + AX[1]) / 2, AX[1] - 0.75, AX[1] + 0.35]) {
    const y = abs(z - (AX[0] + AX[1]) / 2) < 1.2 ? yLo : yHi;
    rod(CH, [-xr, y, z], [xr, y, z], 0.03, 8);
  }
}
// Axles: planetary hubs, a big centre section, four-link bars to the chassis, two shocks a corner, a sway bar.
for (const [k, az] of AX.entries()) {
  const dir = k ? -1 : 1, // toward the middle of the truck
    hub = v.wheels[1].lx - 0.5;
  solid(M.steel, new T.CylinderGeometry(0.085, 0.085, 2 * hub, 16).rotateZ(PI / 2), 0, r, az);
  solid(M.steel, new T.SphereGeometry(0.27, 20, 14).scale(1, 1, 0.9), 0.0, r, az);
  solid(M.steel, new T.CylinderGeometry(0.12, 0.16, 0.3, 14).rotateX(PI / 2), 0, r, az + dir * 0.33);
  for (const sx of [-1, 1]) {
    solid(M.steel, new T.CylinderGeometry(0.2, 0.17, 0.2, 18).rotateZ(PI / 2), sx * (hub - 0.02), r, az); // planetary
    // four-link: two lower and two upper bars a side
    rod(M.shock, [sx * (hub - 0.2), r - 0.12, az], [sx * 0.42, v.hBelly + 0.05, az + dir * 1.25], 0.03, 8);
    rod(M.shock, [sx * 0.24, r + 0.22, az], [sx * 0.42, FLOOR, az + dir * 1.1], 0.026, 8);
    // two nitrogen shocks, leaning in to the towers
    for (const dz of [-0.13, 0.13]) {
      const a = [sx * (hub - 0.12), r + 0.1, az + dz],
        b = [sx * 0.78, FLOOR + 0.42, az + dz * 0.6];
      const mid = a.map((q, i) => q + (b[i] - q) * 0.5);
      rod(M.shock, a, mid, 0.026, 10);
      rod(M.spring, mid, b, 0.05, 12);
      solid(M.shock, new T.CylinderGeometry(0.04, 0.04, 0.3, 10), b[0] - sx * 0.1, b[1] - 0.12, b[2] + dz * 0.5); // reservoir
    }
    // steering ram
    rod(M.shock, [sx * 0.2, r + 0.02, az - dir * 0.2], [sx * (hub - 0.1), r + 0.02, az - dir * 0.2], 0.022, 8);
  }
  rod(M.steel, [-hub + 0.2, r + 0.3, az + dir * 0.22], [hub - 0.2, r + 0.3, az + dir * 0.22], 0.02, 8); // sway bar
}
// Propshafts from the transfer case amidships, kept clear of the line the game measures along.
{
  const zm = (AX[0] + AX[1]) / 2;
  box(M.steel, -0.14, v.hBelly + 0.2, zm, 0.3, 0.3, 0.46);
  rod(M.shock, [0, r, AX[0] + 0.48], [-0.06, v.hBelly + 0.2, zm - 0.23], 0.035, 10);
  rod(M.shock, [0, r, AX[1] - 0.48], [-0.06, v.hBelly + 0.2, zm + 0.23], 0.035, 10);
}
// The blower's scoop through the bonnet is not there on the real truck (the engine sits behind the seat): instead the
// headers come out through the floor on each side, four pipes into a collector.
for (const sx of [-1, 1])
  for (let i = 0; i < 4; i++) rod(M.chrome, [sx * 0.3, FLOOR + 0.1, F + 2.7 + i * 0.09], [sx * 0.62, FLOOR - 0.16, F + 2.95 + i * 0.03], 0.024, 8);
for (const sx of [-1, 1]) rod(M.chrome, [sx * 0.62, FLOOR - 0.16, F + 2.97], [sx * 0.74, FLOOR - 0.2, F + 3.45], 0.05, 12);

// ---------------------------------------------------------------- wheels: 66 x 43 Terra tyres on plain steel wheels
function wheel(tw) {
  const { h } = tyre(C.K, M, r, tw, { blocks: 22, lug: 2, rimR: 0.42 });
  const la = (m, pts, n = 40) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  la(M.rim, [[0.42, 0.98], [0.45, 1.0], [0.455, 0.9], [0.41, 0.84], [0.41, -0.95], [0.45, -1.0], [0.42, -0.98], [0.38, -0.9], [0.38, 0.5], [0.42, 0.98]]);
  la(M.rim, [[0.39, 0.52], [0.3, 0.3], [0.16, 0.26], [0.16, 0.2], [0, 0.2]], 32); // dished centre
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    solid(M.cabin, new T.CylinderGeometry(r * 0.045, r * 0.045, 0.012, 12).rotateZ(PI / 2), h * 0.42, r * 0.3 * cos(a), r * 0.3 * sin(a)); // lightening holes
    solid(M.chrome, new T.CylinderGeometry(0.014, 0.014, 0.03, 6).rotateZ(PI / 2), h * 0.29, r * 0.11 * cos(a + 0.4), r * 0.11 * sin(a + 0.4)); // nuts
  }
  la(M.steel, [[0.07, 0.3], [0.06, 0.36], [0, 0.36]], 16);
}
await finish(wheel, { widths: [1.09, 1.09] });
