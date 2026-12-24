// node tools/rig-hero/batpod.mjs : builds client/games/rig-hero/models/batpod.glb.
// The Batpod: what is left to ride when the Tumbler is ejected from (rigs.js POD). Its two tyres are the Tumbler's
// front tyres. The driving model has four wheels, so each tyre is two half-width wheel nodes side by side.
import { T, kit, line, mat, tyre, save } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { POD as rig } from "../../client/games/rig-hero/js/rigs.js";
const { PI } = Math;
const v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  zF = -v.a,
  zR = v.b,
  r = v.r;
const M = {
  paint: mat("Paint", 0x1b1c1f, 0.55, 0.5, { clearcoat: 0.6, clearcoatRoughness: 0.55 }),
  plate: mat("Armour", 0x2a2c30, 0.7, 0.42),
  glass: mat("Glass", 0x0b1014, 0.4, 0.05, { transparent: true, opacity: 0.96 }),
  trim: mat("Trim", 0x101113, 0.2, 0.7),
  rubber: mat("Rubber", 0x1a1a1c, 0, 0.92),
  steel: mat("Gunmetal", 0x3b3e43, 0.75, 0.4),
  alloy: mat("Alloy", 0x8d9298, 0.9, 0.32),
  rim: mat("Rim", 0x232427, 0.7, 0.4),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  day: mat("Daylight", 0xeaf6ff, 0.1, 0.2, { emissive: 0xe4f3ff, emissiveIntensity: 2.4 }),
  suit: mat("Suit", 0x0d0d0f, 0.1, 0.62),
  cape: mat("Cape", 0x070708, 0, 0.9),
  skin: mat("Skin", 0x8a6a52, 0, 0.8),
};
const flatLine = line([[0, 1], [L, 1]]);
const K = kit({ F, yU: flatLine, xU: flatLine, yC: flatLine, xC: flatLine });
const { both, solid, box, rod, meshes } = K;
const HW = 0.21; // half the tyre's width: the frame runs outside this

// ---------------------------------------------------------------- frame
// Two side beams from hub to hub, dropping to a low cradle in the middle.
for (const sx of [-1, 1]) {
  const x = sx * (HW + 0.06);
  rod(M.steel, [x, r, zF], [x, 0.5, zF + 0.62], 0.035, 8);
  rod(M.steel, [x, 0.5, zF + 0.62], [x * 0.8, 0.3, -0.1], 0.035, 8);
  rod(M.steel, [x * 0.8, 0.3, -0.1], [x, 0.46, zR - 0.6], 0.035, 8);
  rod(M.steel, [x, 0.46, zR - 0.6], [x, r, zR], 0.035, 8);
  // hub caps and the guards over each tyre shoulder
  for (const z of [zF, zR]) {
    solid(M.rim, new T.CylinderGeometry(0.11, 0.13, 0.05, 16).rotateZ(PI / 2), x, r, z);
    solid(M.alloy, new T.CylinderGeometry(0.04, 0.04, 0.06, 10).rotateZ(PI / 2), x + sx * 0.01, r, z);
  }
  // Armour blades along the flank.
  const b = [[x + sx * 0.03, 0.36, zF + 0.5], [x + sx * 0.05, 0.3, 0.25], [x + sx * 0.05, 0.62, 0.3], [x + sx * 0.03, 0.66, zF + 0.7]];
  both(M.paint, sx > 0 ? b : b.slice().reverse());
  both(M.paint, (sx > 0 ? b.slice().reverse() : b).map((p) => [p[0] - sx * 0.03, p[1], p[2]]));
  const c = [[x + sx * 0.045, 0.4, zF + 0.66], [x + sx * 0.06, 0.36, 0.16], [x + sx * 0.06, 0.56, 0.2], [x + sx * 0.045, 0.6, zF + 0.78]];
  both(M.plate, sx > 0 ? c : c.slice().reverse());
  // The pods either side of the front tyre, with their barrels and a lamp.
  box(M.paint, sx * (HW + 0.17), r + 0.02, zF - 0.02, 0.15, 0.2, 0.62);
  box(M.plate, sx * (HW + 0.17), r + 0.127, zF - 0.02, 0.12, 0.012, 0.5);
  for (const dy of [-0.045, 0.045]) rod(M.steel, [sx * (HW + 0.17), r + 0.02 + dy, zF - 0.3], [sx * (HW + 0.17), r + 0.02 + dy, zF - 0.62], 0.022, 8);
  box(M.day, sx * (HW + 0.17), r + 0.02, zF - 0.335, 0.05, 0.03, 0.01);
  box(M.glass, sx * (HW + 0.17), r + 0.075, zF - 0.335, 0.09, 0.03, 0.008); // sight glass over the lamp
  // Foot pegs and the rear lamp.
  rod(M.steel, [x, 0.44, zR - 0.5], [x + sx * 0.16, 0.44, zR - 0.5], 0.018, 6);
  box(M.tail, sx * (HW + 0.07), r + 0.12, zR + 0.16, 0.03, 0.03, 0.012);
  // Arm cradles: the rider steers with the shoulders.
  rod(M.steel, [x, 0.52, zF + 0.6], [sx * 0.3, 0.78, zF + 0.52], 0.02, 6);
  box(M.trim, sx * 0.3, 0.8, zF + 0.46, 0.09, 0.06, 0.22);
}
// Engine and tank between the beams, belly plate under them.
box(M.trim, 0, 0.4, -0.05, 0.3, 0.22, 0.7);
box(M.plate, 0, 0.56, -0.02, 0.26, 0.1, 0.9);
box(M.steel, 0, 0.27, -0.05, 0.34, 0.02, 0.8);
for (const sx of [-1, 1]) rod(M.alloy, [sx * 0.16, 0.34, 0.2], [sx * 0.2, 0.42, zR - 0.35], 0.03, 8); // exhausts
for (let j = 0; j < 5; j++) box(M.steel, 0, 0.41, -0.3 + j * 0.12, 0.31, 0.16, 0.02);
box(M.trim, 0, 0.64, 0.1, 0.22, 0.05, 0.6); // seat pad

// ---------------------------------------------------------------- the rider, lying along the tank
{
  const cap = (m, a, b, rad) => {
    rod(m, a, b, rad, 10);
    for (const p of [a, b]) solid(m, new T.SphereGeometry(rad, 10, 8), p[0], p[1], p[2]);
  };
  cap(M.suit, [0, 0.82, zF + 0.72], [0, 0.76, 0.3], 0.15); // torso
  solid(M.suit, new T.SphereGeometry(0.115, 14, 10), 0, 0.99, zF + 0.56); // cowl
  box(M.skin, 0, 0.945, zF + 0.458, 0.075, 0.045, 0.02); // jaw
  for (const sx of [-1, 1]) {
    solid(M.suit, new T.ConeGeometry(0.028, 0.12, 6), sx * 0.07, 1.13, zF + 0.57); // ears
    cap(M.suit, [sx * 0.19, 0.86, zF + 0.72], [sx * 0.3, 0.84, zF + 0.5], 0.055); // arms
    cap(M.suit, [sx * 0.14, 0.72, 0.3], [sx * 0.3, 0.6, zR - 0.72], 0.075); // thighs
    cap(M.suit, [sx * 0.3, 0.6, zR - 0.72], [sx * 0.33, 0.47, zR - 0.46], 0.06); // shins
  }
  // The cape, laid back over the tail in three folds.
  const cz = [zF + 0.7, 0.25, zR - 0.45, zR + 0.05],
    cy = [0.985, 0.93, 0.86, 0.74],
    cw = [0.19, 0.3, 0.4, 0.5];
  for (let k = 0; k < 3; k++)
    for (const sx of [-1, 1]) {
      const q = [[0, cy[k] + 0.03, cz[k]], [sx * cw[k], cy[k], cz[k]], [sx * cw[k + 1], cy[k + 1], cz[k + 1]], [0, cy[k + 1] + 0.03, cz[k + 1]]];
      both(M.cape, sx > 0 ? q.slice().reverse() : q);
      both(M.cape, (sx > 0 ? q : q.slice().reverse()).map((p) => [p[0], p[1] - 0.012, p[2]]));
    }
}
const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));

// ---------------------------------------------------------------- wheels: each node is the outer half of one tyre
function half() {
  const { h } = tyre(K, M, r, 0.42, { blocks: 64, lug: 0, rimR: 0.5 });
  const lathe = (m, pts, n = 48) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  lathe(M.rim, [[0.5, 0.98], [0.53, 1.0], [0.535, 0.86], [0.47, 0.8], [0.47, -0.95], [0.53, -1.0], [0.5, -0.98], [0.43, -0.9], [0.43, 0.7], [0.5, 0.98]]);
  lathe(M.rim, [[0.47, 0.8], [0.4, 0.55], [0.2, 0.5], [0, 0.5]], 32);
  const ms = meshes("Wheel");
  for (const m of ms) m.geometry.scale(1 / 0.967, 1 / 0.967, 1 / 0.967);
  return ms;
}
{
  // The right-hand node carries the whole tyre, centred on the rig; the left-hand node only an axle stub inside it,
  // so the two never fight for the same surface.
  const full = new T.Group();
  for (const m of half()) full.add(m);
  for (const [i, wh] of v.wheels.entries()) {
    let node;
    if (wh.left) {
      solid(M.steel, new T.CylinderGeometry(r * 0.25, r * 0.25, 0.02, 16).rotateZ(PI / 2));
      node = new T.Group();
      for (const m of meshes("Wheel")) node.add(m);
      node.rotation.y = PI;
    } else {
      node = full.clone();
      for (const m of node.children) (m.geometry = m.geometry.clone()).translate(-wh.lx, 0, 0);
    }
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    root.add(node);
  }
}
await save(root, rig);
